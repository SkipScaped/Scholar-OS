import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_MODEL_CACHE_NAME,
  canonicalVariantKey,
  canonicalizeModelRequestUrl,
  clearAllLocalModelCaches,
  createCanonicalTransformersCache,
  inferDtypeFromFilePath,
  inspectCachedModels,
  isModelCacheBucket,
  isWeightFilePath,
  sortAttemptsByCachedDtypes,
  type CachedModelVariant,
} from './modelCache';
import {
  checkScholarScript,
  runScholarScript,
  triggerScholarScriptHandler,
} from './scholarScript';
import {
  BUILTIN_SCHOLAR_APPS,
  exportAppBundleJson,
  normalizeAppStoreApps,
  parseImportedApp,
} from './scholarAppStore';
import {
  createDefaultCodeFiles,
  detectCodeLanguage,
  executeTerminalCommand,
  tokenizeLine,
  type TerminalContext,
} from './scholarCodeLogic';
import {
  computeKinematicsTelemetry,
  computeSnellLaw,
  createDefaultLab2dScene,
  createDefaultMotionProjects,
  createPresetObstacles,
  deleteKeyframe,
  evaluateVectorField,
  exportMotionProjectJson,
  parseMotionProjectJson,
  sampleLayerAtTime,
  stepKinematics,
  upsertKeyframe,
} from './lab2dLogic';
import {
  detectVfsFileKind,
  formatHexDump,
  parseCsvRows,
  stripRtfToText,
} from './fileViewerHelpers';
import { aggregateDownloadProgress, formatMegabytes } from './localModelHelpers';
import {
  AGENT_TEMPLATES,
  createAgentFromTemplate,
  normalizeCustomAgents,
} from './aiAgents';
import {
  computeStateSyncDiff,
  normalizeScholarState,
} from './storage';
import { DEFAULT_ACADEMIC_PROFILE } from './academicProfile';

function makeMockCaches() {
  const buckets = new Map<string, Map<string, Response>>();
  const ensure = (name: string) => {
    let map = buckets.get(name);
    if (!map) {
      map = new Map<string, Response>();
      buckets.set(name, map);
    }
    return map;
  };
  const keyOf = (req: RequestInfo | URL) =>
    typeof req === 'string' ? req : req instanceof URL ? req.toString() : req.url;

  const storage: CacheStorage = {
    async open(name: string) {
      const map = ensure(name);
      return {
        async match(req: RequestInfo | URL) {
          const hit = map.get(keyOf(req));
          return hit ? hit.clone() : undefined;
        },
        async put(req: RequestInfo | URL, res: Response) {
          const buf = await res.arrayBuffer();
          map.set(keyOf(req), new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers }));
        },
        async delete(req: RequestInfo | URL) {
          return map.delete(keyOf(req));
        },
        async keys() {
          return Array.from(map.keys()).map((u) => new Request(u));
        },
        async add() {},
        async addAll() {},
        async matchAll() {
          return [];
        },
      } as unknown as Cache;
    },
    async has(name: string) {
      return buckets.has(name);
    },
    async delete(name: string) {
      return buckets.delete(name);
    },
    async keys() {
      return Array.from(buckets.keys());
    },
    async match(req: RequestInfo | URL) {
      for (const map of buckets.values()) {
        const hit = map.get(keyOf(req));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  return { storage, buckets };
}

test('modelCache: canonical keys strip version/revision/query params and preview origins', () => {
  assert.equal(
    canonicalVariantKey('  ONNX-Community/Qwen2.5-0.5B-Instruct ', 'Q4F16', 'WebGPU'),
    'onnx-community/qwen2.5-0.5b-instruct::q4f16::webgpu',
  );

  const a = canonicalizeModelRequestUrl(
    'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/resolve/main/onnx/model_q4.onnx?download=true',
  );
  const b = canonicalizeModelRequestUrl(
    'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/resolve/abc123def/onnx/model_q4.onnx?etag=999&v=3.2',
  );
  const c = canonicalizeModelRequestUrl(
    'https://cdn-lfs.hf.co/onnx-community/Qwen2.5-0.5B-Instruct/resolve/main/onnx/model_q4.onnx',
  );
  assert.equal(a, b);
  assert.ok(a.startsWith('https://huggingface.co/onnx-community/qwen2.5-0.5b-instruct/resolve/main/'));
  assert.ok(!a.includes('scholar-model-cache.local'));
  assert.ok(a.includes('onnx/model_q4.onnx'));
  assert.ok(!a.includes('download=true'));
  assert.ok(!a.includes('v=3.2'));
  assert.equal(typeof c, 'string');

  assert.equal(isModelCacheBucket(CANONICAL_MODEL_CACHE_NAME), true);
  assert.equal(isModelCacheBucket('transformers-cache'), true);
  assert.equal(isModelCacheBucket('hf-models-cache'), true);
  assert.equal(isModelCacheBucket('workbox-precache-v2-https://example.com/'), false);

  assert.equal(isWeightFilePath('onnx/model_q4f16.onnx'), true);
  assert.equal(isWeightFilePath('tokenizer.json'), false);
  assert.equal(isWeightFilePath('ort-wasm.wasm'), false);
  assert.equal(inferDtypeFromFilePath('onnx/model_q4f16.onnx'), 'q4f16');
  assert.equal(inferDtypeFromFilePath('onnx/model_q4.onnx'), 'q4');
  assert.equal(inferDtypeFromFilePath('onnx/model_quantized.onnx'), 'q8');
});

test('modelCache: inspects real weight byte sizes, ignores tokenizer-only/non-200, migrates legacy cache, and emits streaming put progress', async () => {
  const prevCaches = (globalThis as { caches?: CacheStorage }).caches;
  const { storage, buckets } = makeMockCaches();
  (globalThis as { caches?: CacheStorage }).caches = storage;

  try {
    const legacy = await storage.open('transformers-cache');
    await legacy.put(
      'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/resolve/main/onnx/model_q4.onnx?download=true',
      new Response('real-weight-bytes', { status: 200, headers: { 'content-length': '17' } }),
    );
    // Tokenizer-only repo must NOT be reported as cached
    await legacy.put(
      'https://huggingface.co/onnx-community/SmolVLM-500M-Instruct/resolve/main/tokenizer.json',
      new Response('{}', { status: 200, headers: { 'content-length': '2' } }),
    );
    // Error response must NOT be counted as cached
    await legacy.put(
      'https://huggingface.co/onnx-community/Florence-2-base-ft/resolve/main/onnx/model_q4.onnx',
      new Response('err', { status: 404 }),
    );
    const precache = await storage.open('workbox-precache-v1-app');
    await precache.put('https://app.local/index.html', new Response('<html/>'));

    const inspected = await inspectCachedModels([
      'onnx-community/Qwen2.5-0.5B-Instruct',
      'onnx-community/SmolVLM-500M-Instruct',
      'onnx-community/Florence-2-base-ft',
    ]);
    const qwen = inspected['onnx-community/Qwen2.5-0.5B-Instruct'];
    const smol = inspected['onnx-community/SmolVLM-500M-Instruct'];
    const flor = inspected['onnx-community/Florence-2-base-ft'];
    assert.equal(qwen?.cached, true);
    assert.equal(qwen?.totalBytes, 17);
    assert.ok(qwen?.cachedDtypes.includes('q4'));
    assert.equal(smol?.cached, false);
    assert.equal(flor?.cached, false);

    const customCache = createCanonicalTransformersCache();
    assert.ok(customCache);
    const hit = await customCache.match(
      'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/resolve/rev42/onnx/model_q4.onnx?v=new',
    );
    assert.ok(hit);
    assert.equal(await hit.text(), 'real-weight-bytes');
    assert.ok((buckets.get(CANONICAL_MODEL_CACHE_NAME)?.size ?? 0) >= 1);

    // Non-200 put must be ignored; 200 put reports progress via v4 callback
    await customCache.put(
      'https://huggingface.co/onnx-community/Florence-2-base-ft/resolve/main/onnx/model_q4.onnx',
      new Response('nope', { status: 500 }),
    );
    const progressEvents: number[] = [];
    await customCache.put(
      'https://huggingface.co/onnx-community/Florence-2-base-ft/resolve/main/onnx/model_q4.onnx',
      new Response(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), {
        status: 200,
        headers: { 'content-length': '8' },
      }),
      (ev) => progressEvents.push(ev.loaded),
    );
    assert.ok(progressEvents.some((n) => n === 8));

    const attempts: Array<{ dtype: string; device: 'webgpu' | 'wasm' }> = [
      { dtype: 'fp16', device: 'webgpu' },
      { dtype: 'q4', device: 'wasm' },
      { dtype: 'q8', device: 'wasm' },
    ];
    const variants: CachedModelVariant[] = [
      {
        variantKey: 'onnx-community/qwen2.5-0.5b-instruct::q4::wasm',
        modelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
        dtype: 'q4',
        device: 'wasm',
        modality: 'text',
        fileCount: 4,
        totalBytes: 1024,
        cachedAt: 1,
        lastUsedAt: 2,
      },
    ];
    const sorted = sortAttemptsByCachedDtypes(attempts, ['q4'], variants);
    assert.equal(sorted[0].dtype, 'q4');

    const cleared = await clearAllLocalModelCaches();
    assert.equal(cleared, true);
    assert.equal(buckets.has(CANONICAL_MODEL_CACHE_NAME), false);
    assert.equal(buckets.has('transformers-cache'), false);
    assert.equal(buckets.has('workbox-precache-v1-app'), true);
  } finally {
    (globalThis as { caches?: CacheStorage }).caches = prevCaches;
  }
});

test('scholarScript: evaluates syntax, state handlers, permissions, safety limits, and all built-in apps', () => {
  const src = `
    let count = state.get("count", 0)
    const step = 2
    fn inc() {
      let cur = state.get("count", 0)
      state.set("count", cur + step)
    }
    ui.panel("Counter", [
      ui.text("Value: " + str(count)),
      ui.button("Add", inc)
    ])
    notes.save("Test", "Physics", "Body")
  `;
  const chk = checkScholarScript(src);
  assert.equal(chk.ok, true);

  const denied = runScholarScript(src, { permissions: ['storage'] });
  assert.equal(denied.ok, true);
  assert.equal(denied.savedNotes.length, 0);

  const allowed = runScholarScript(src, { permissions: ['storage', 'notes'] });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.savedNotes.length, 1);

  const handlerId = Array.from(allowed.handlers.keys())[0];
  assert.ok(handlerId);
  const after = triggerScholarScriptHandler(src, handlerId, allowed.state, {
    permissions: ['storage'],
  });
  assert.equal(after.ok, true);
  assert.equal(after.state.count, 2);

  // Infinite loop protection
  const inf = runScholarScript('let i = 0\nwhile (true) { i = i + 1 }', { maxSteps: 500 });
  assert.equal(inf.ok, false);

  // Prototype pollution blocked
  const proto = runScholarScript('let o = {}\no["__proto__"] = 1');
  assert.equal(proto.ok, false);

  // Every built-in App Store package parses & renders UI
  assert.equal(BUILTIN_SCHOLAR_APPS.length, 6);
  for (const app of BUILTIN_SCHOLAR_APPS) {
    const res = runScholarScript(app.source, { permissions: app.permissions });
    assert.equal(res.ok, true, `Built-in app "${app.name}" failed: ${res.error?.message ?? ''}`);
    assert.ok(res.ui.length > 0, `Built-in app "${app.name}" produced no UI`);
  }
});

test('scholarAppStore: bundle round-trip, raw .ss import, and normalization', () => {
  const sample = BUILTIN_SCHOLAR_APPS[0];
  const json = exportAppBundleJson(sample);
  const parsedJson = parseImportedApp(json, 'bundle.json', 'Test User');
  assert.equal(parsedJson.ok, true);
  if (parsedJson.ok) {
    assert.equal(parsedJson.draft.name, sample.name);
    assert.equal(parsedJson.draft.source.trim(), sample.source.trim());
  }

  const parsedSs = parseImportedApp('ui.text("Hi")', 'my_widget.ss', 'Muhammad Aaliyan Adnan');
  assert.equal(parsedSs.ok, true);
  if (parsedSs.ok) {
    assert.equal(parsedSs.draft.author, 'Muhammad Aaliyan Adnan');
  }

  const badSs = parseImportedApp('fn (broken {{{', 'bad.ss');
  assert.equal(badSs.ok, false);

  const normalized = normalizeAppStoreApps(null);
  assert.equal(normalized.length, 6);
});

test('scholarCodeLogic: .ss detection, tokenization, and terminal commands', () => {
  assert.equal(detectCodeLanguage('hello_app.ss'), 'scholarscript');
  const tokens = tokenizeLine('fn greet() { let x = 42 // note', 'scholarscript');
  assert.ok(tokens.some((t) => t.kind === 'keyword' && t.text === 'fn'));
  assert.ok(tokens.some((t) => t.kind === 'number' && t.text === '42'));
  assert.ok(tokens.some((t) => t.kind === 'comment'));

  const files = createDefaultCodeFiles();
  assert.ok(files.some((f) => f.path.endsWith('hello_app.ss')));

  const ctx: TerminalContext = {
    cwd: '',
    files,
    notes: [],
    profile: DEFAULT_ACADEMIC_PROFILE,
    displayName: 'Scholar',
    aiEngine: 'local-hf',
    localHfModelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    localVisionModelId: 'onnx-community/SmolVLM-500M-Instruct',
    localHfDevice: 'wasm',
    offlineOnlyMode: true,
    isOnline: true,
    loadedModelStatus: 'idle',
    loadedModelId: '',
    loadedDevice: null,
    cachedModelIds: ['onnx-community/Qwen2.5-0.5B-Instruct'],
    signedInEmail: null,
    pendingSyncKeys: [],
    healthGoals: {
      waterMl: 2000,
      sleepHours: 8,
      moveMinutes: 30,
    },
  };

  const chk = executeTerminalCommand('ss check hello_app.ss', ctx);
  assert.ok(chk.lines.some((l) => l.tone === 'success' || /valid|ok/i.test(l.text)));

  const run = executeTerminalCommand('ss run hello_app.ss', ctx);
  assert.ok(run.runSsPath?.endsWith('hello_app.ss'));

  const wrote = executeTerminalCommand('echo hello > demo.txt', ctx);
  assert.ok(wrote.nextFiles?.some((f) => f.path === 'demo.txt' && f.content.trim() === 'hello'));

  const appended = executeTerminalCommand('echo world >> demo.txt', {
    ...ctx,
    files: wrote.nextFiles ?? files,
  });
  const read = executeTerminalCommand('cat demo.txt', {
    ...ctx,
    files: appended.nextFiles ?? files,
  });
  assert.ok(read.lines.map((l) => l.text).join('\n').includes('world'));

  const models = executeTerminalCommand('models', ctx);
  assert.ok(models.lines.some((l) => l.text.includes('Qwen2.5')));
});

test('lab2dLogic: kinematics, Snell law + TIR, vector field, and motion keyframes', () => {
  const scene = createDefaultLab2dScene();
  const stepped = stepKinematics(
    scene.bodies,
    createPresetObstacles(),
    scene.params,
    { width: 900, height: 540 },
    1 / 60,
  );
  const telemetry = computeKinematicsTelemetry(stepped);
  assert.ok(Number.isFinite(telemetry.kineticEnergy));

  const refracted = computeSnellLaw(1.0, 1.5, 30);
  assert.equal(refracted.totalInternalReflection, false);
  assert.ok(refracted.refractedDeg !== null && refracted.refractedDeg < 30);

  const tir = computeSnellLaw(1.5, 1.0, 60);
  assert.equal(tir.totalInternalReflection, true);

  const vec = evaluateVectorField(1.0, 0.5, 'radial');
  assert.ok(Number.isFinite(vec.vx) && Number.isFinite(vec.vy));

  const projects = createDefaultMotionProjects();
  assert.ok(projects.length > 0);
  const layer = projects[0].layers[0];
  const updated = upsertKeyframe(layer, 1.0, { x: 400, opacity: 0.5 });
  const sampled = sampleLayerAtTime(updated, 1.0);
  assert.equal(Math.round(sampled.x), 400);

  const kfId = updated.keyframes[updated.keyframes.length - 1].id;
  const removed = deleteKeyframe(updated, kfId);
  assert.equal(removed.keyframes.length, updated.keyframes.length - 1);

  const roundTrip = parseMotionProjectJson(exportMotionProjectJson(projects[0]));
  assert.equal(roundTrip?.name, projects[0].name);
});

test('fileViewerHelpers, localModelHelpers, aiAgents, and storage defaults', () => {
  assert.equal(detectVfsFileKind('notes.pdf'), 'pdf');
  assert.equal(detectVfsFileKind('essay.docx'), 'docx');
  assert.equal(detectVfsFileKind('legacy.doc'), 'doc');
  assert.equal(detectVfsFileKind('slides.pptx'), 'pptx');
  assert.equal(detectVfsFileKind('old.ppt'), 'ppt');
  assert.equal(detectVfsFileKind('sheet.xlsx'), 'xlsx');
  assert.equal(detectVfsFileKind('data.csv'), 'csv');
  assert.equal(detectVfsFileKind('clip.mp4'), 'video');
  assert.equal(detectVfsFileKind('track.mp3'), 'audio');
  assert.equal(detectVfsFileKind('bundle.zip'), 'zip');
  assert.equal(detectVfsFileKind('app.ss'), 'ss');
  assert.equal(detectVfsFileKind('icon.svg'), 'svg');
  assert.equal(detectVfsFileKind('mystery.bin'), 'bin');

  const rows = parseCsvRows('Name,Score\n"Ali, K",95\nSara,88');
  assert.deepEqual(rows[1], ['Ali, K', '95']);
  assert.ok(stripRtfToText('{\\rtf1\\ansi Hello \\b World\\b0!}').includes('Hello'));
  assert.ok(formatHexDump(new Uint8Array([0x48, 0x69])).includes('48 69'));

  const knownAgg = aggregateDownloadProgress({
    a: { loaded: 5 * 1024 * 1024, total: 10 * 1024 * 1024 },
  });
  assert.equal(knownAgg.percent, 50);
  assert.equal(formatMegabytes(knownAgg.loadedBytes), '5.0 MB');
  assert.equal(formatMegabytes(knownAgg.totalBytes), '10.0 MB');

  const unknownAgg = aggregateDownloadProgress({
    stream: { loaded: 3 * 1024 * 1024, total: 0 },
  });
  assert.equal(unknownAgg.loadedBytes, 3 * 1024 * 1024);
  assert.equal(unknownAgg.totalBytes, 0);

  const created = createAgentFromTemplate(AGENT_TEMPLATES[0]);
  const normAgents = normalizeCustomAgents([created, { bad: true }]);
  assert.equal(normAgents.length, 1);

  const state = normalizeScholarState({});
  assert.equal(state.cursorStyle, 'system');
  assert.equal(state.localHfModelId, 'onnx-community/Qwen2.5-0.5B-Instruct');
  const modified = { ...state, offlineOnlyMode: true };
  const diff = computeStateSyncDiff(state, modified, new Set());
  assert.ok(diff.changedKeys.includes('offlineOnlyMode'));
});
