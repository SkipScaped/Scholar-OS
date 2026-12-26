import {
  aggregateDownloadProgress,
  formatChatForSeq2Seq,
  formatMegabytes,
  migrateVisionModelId,
  resolveModelPreset,
  type ChatTurn,
  type FileDownloadEntry,
  type LocalComputeDevice,
  type LocalHfModelPreset,
  type LocalModelArchitecture,
  type LocalModelModality,
  type LocalModelTask,
} from '../utils/localModelHelpers';
import {
  createCanonicalTransformersCache,
  inspectSingleCachedModel,
  recordCachedModelVariant,
  sortAttemptsByCachedDtypes,
  canonicalVariantKey,
  type CachedModelInfo,
} from '../utils/modelCache';

interface WorkerScope {
  postMessage: (data: unknown) => void;
  onmessage: ((ev: MessageEvent) => void) | null;
  navigator?: Navigator & {
    onLine?: boolean;
    gpu?: { requestAdapter: () => Promise<unknown | null> };
    hardwareConcurrency?: number;
  };
  performance?: Performance & {
    memory?: { usedJSHeapSize?: number };
  };
  crossOriginIsolated?: boolean;
}

const workerScope = self as unknown as WorkerScope;
let lastCacheError: string | null = null;
const canonicalCustomCache = createCanonicalTransformersCache((err) => {
  lastCacheError = err.message;
});

type AnyPipeline = {
  (input: unknown, options?: Record<string, unknown>): Promise<unknown>;
  tokenizer?: unknown;
  dispose?: () => Promise<void>;
};

type AnyVisionProcessor = {
  (text?: unknown, images?: unknown, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  apply_chat_template?: (messages: unknown[], options?: Record<string, unknown>) => string;
  construct_prompts?: (task: string) => string[];
  post_process_generation?: (text: string, task: string, imageSize: [number, number]) => unknown;
  batch_decode?: (tokens: unknown, options?: Record<string, unknown>) => string[];
  tokenizer?: unknown;
};

type AnyVisionModel = {
  generate: (inputs: Record<string, unknown>) => Promise<unknown>;
  dispose?: () => Promise<void>;
};

type AnyTokenizer = {
  (text: unknown, options?: Record<string, unknown>): Record<string, unknown>;
  batch_decode?: (tokens: unknown, options?: Record<string, unknown>) => string[];
};

let activePipe: AnyPipeline | null = null;
let activeVisionModel: AnyVisionModel | null = null;
let activeVisionProcessor: AnyVisionProcessor | null = null;
let activeVisionTokenizer: AnyTokenizer | null = null;
let activeModelId = '';
let activeTask: LocalModelTask = 'text2text-generation';
let activeModality: LocalModelModality = 'text';
let activeArchitecture: LocalModelArchitecture = 'seq2seq';
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
let activeDtype = 'q8';
let activeCpuThreads = 1;
let lastLoadedBytes = 0;

function post(payload: Record<string, unknown>) {
  workerScope.postMessage(payload);
}

function estimateMemoryMb(): number | undefined {
  const heap = workerScope.performance?.memory?.usedJSHeapSize;
  const heapMb = typeof heap === 'number' && heap > 0 ? heap / (1024 * 1024) : 0;
  const weightMb = lastLoadedBytes > 0 ? (lastLoadedBytes / (1024 * 1024)) * 1.15 : 0;
  const combined = Math.max(heapMb, weightMb);
  return combined > 1 ? Math.round(combined) : undefined;
}

function formatDeviceLabel(device: 'webgpu' | 'wasm'): string {
  return device === 'wasm' ? 'CPU (WASM)' : 'GPU (WebGPU)';
}

async function detectPreferredDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const gpu = workerScope.navigator?.gpu;
    if (gpu && typeof gpu.requestAdapter === 'function') {
      const adapter = await gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable; continue on WASM CPU
  }
  return 'wasm';
}

function deviceMatchesPreference(
  current: 'webgpu' | 'wasm',
  preferred: LocalComputeDevice,
): boolean {
  if (preferred === 'wasm') return current === 'wasm';
  if (preferred === 'webgpu') return current === 'webgpu';
  return true;
}

async function disposeActiveModels() {
  if (activePipe?.dispose) {
    try {
      await activePipe.dispose();
    } catch {
      // ignore dispose errors
    }
  }
  if (activeVisionModel?.dispose) {
    try {
      await activeVisionModel.dispose();
    } catch {
      // ignore dispose errors
    }
  }
  activePipe = null;
  activeVisionModel = null;
  activeVisionProcessor = null;
  activeVisionTokenizer = null;
  activeModelId = '';
}

function isModelAlreadyReady(preset: LocalHfModelPreset, preferredDevice: LocalComputeDevice): boolean {
  const hasHandle = preset.modality === 'vision' ? Boolean(activeVisionModel && activeVisionProcessor) : Boolean(activePipe);
  return hasHandle && activeModelId === preset.id && deviceMatchesPreference(activeDevice, preferredDevice);
}

function createProgressHandler(
  preset: LocalHfModelPreset,
  device: 'webgpu' | 'wasm',
  dtypeLabel: string,
  fileMap: Record<string, FileDownloadEntry>,
  readingFromCache = false,
) {
  let lastEmitAt = 0;
  return (info: {
    status?: string;
    file?: string;
    loaded?: number;
    total?: number;
    progress?: number;
  }) => {
    const key = info.file || 'weights';
    const shortName = key.split('/').pop() || key;

    if (info.status === 'initiate') {
      if (!fileMap[key]) fileMap[key] = { loaded: 0, total: 0, done: false };
    } else if (info.status === 'download' || info.status === 'progress') {
      const prev = fileMap[key] || { loaded: 0, total: 0, done: false };
      fileMap[key] = {
        loaded: typeof info.loaded === 'number' ? info.loaded : prev.loaded,
        total: typeof info.total === 'number' ? info.total : prev.total,
        done: false,
      };
    } else if (info.status === 'done') {
      const prev = fileMap[key] || { loaded: 0, total: 0, done: true };
      fileMap[key] = {
        loaded: prev.total > 0 ? prev.total : prev.loaded,
        total: prev.total,
        done: true,
      };
    }

    const now = Date.now();
    if (info.status === 'progress' && now - lastEmitAt < 140) return;
    lastEmitAt = now;

    const agg = aggregateDownloadProgress(fileMap);
    if (agg.loadedBytes > lastLoadedBytes) {
      lastLoadedBytes = agg.loadedBytes;
    }
    const pct = Math.max(2, Math.min(99, agg.percent || Math.round(info.progress || 2)));
    const sizeDetail =
      agg.totalBytes > 0
        ? `${formatMegabytes(agg.loadedBytes)} / ${formatMegabytes(agg.totalBytes)} · `
        : agg.loadedBytes > 0
        ? `${formatMegabytes(agg.loadedBytes)} downloaded · `
        : '';
    const verb =
      info.status === 'done'
        ? 'Cached'
        : readingFromCache
        ? 'Loading cached'
        : 'Downloading';
    const msg =
      info.status === 'ready'
        ? `Compiling ${preset.label} ONNX session...`
        : `${verb} ${shortName} (${sizeDetail}${pct}%)`;

    post({
      type: 'progress',
      modelId: preset.id,
      modality: preset.modality,
      task: preset.task,
      device,
      dtype: dtypeLabel,
      cpuThreads: activeCpuThreads,
      progress: pct,
      loadedBytes: agg.loadedBytes,
      totalBytes: agg.totalBytes,
      activeFile: shortName,
      memoryMb: estimateMemoryMb(),
      statusMessage: msg,
    });
  };
}

const TRANSFORMERS_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const RUNTIME_CACHE_NAME = 'onnx-runtime-cache';

interface TransformersModule {
  env: {
    allowLocalModels: boolean;
    allowRemoteModels: boolean;
    useCustomCache: boolean;
    customCache: unknown;
    useBrowserCache: boolean;
    backends: Record<string, unknown>;
  };
  pipeline: unknown;
  TextStreamer?: unknown;
  RawImage: {
    fromURL: (src: string) => Promise<{ size: [number, number]; [key: string]: unknown }>;
  };
  [key: string]: unknown;
}

let cachedTransformersModule: Promise<TransformersModule> | null = null;

async function loadTransformersModule(): Promise<TransformersModule> {
  if (cachedTransformersModule) return cachedTransformersModule;
  const loader = (async (): Promise<TransformersModule> => {
    try {
      const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN_URL)) as TransformersModule;
      // Persist the runtime bundle into CacheStorage so offline reloads work even before a service worker claims the tab.
      if (typeof caches !== 'undefined') {
        void caches
          .open(RUNTIME_CACHE_NAME)
          .then(async (cache) => {
            const existing = await cache.match(TRANSFORMERS_CDN_URL);
            if (!existing) {
              const res = await fetch(TRANSFORMERS_CDN_URL, { mode: 'cors' });
              if (res.ok && res.type !== 'opaque') {
                await cache.put(TRANSFORMERS_CDN_URL, res);
              }
            }
          })
          .catch(() => {});
      }
      return mod;
    } catch (directErr) {
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(RUNTIME_CACHE_NAME);
          const cached =
            (await cache.match(TRANSFORMERS_CDN_URL)) ||
            (await caches.match(TRANSFORMERS_CDN_URL));
          if (cached && cached.ok && cached.type !== 'opaque') {
            const blobUrl = URL.createObjectURL(
              new Blob([await cached.arrayBuffer()], { type: 'text/javascript' }),
            );
            try {
              return (await import(/* @vite-ignore */ blobUrl)) as TransformersModule;
            } finally {
              URL.revokeObjectURL(blobUrl);
            }
          }
        } catch {
          // fall through to clear error below
        }
      }
      cachedTransformersModule = null;
      const offline = workerScope.navigator?.onLine === false;
      const reason = directErr instanceof Error ? directErr.message : String(directErr);
      throw new Error(
        offline
          ? 'Offline before the Transformers.js runtime was cached. Connect once to initialize and cache Local AI.'
          : `Failed to load Transformers.js runtime from CDN: ${reason}`,
      );
    }
  })();
  cachedTransformersModule = loader;
  return loader;
}

async function prepareTransformersEnv(offlineOnly = false, maxThreads?: number) {
  const tf = await loadTransformersModule();
  const blockRemote = Boolean(offlineOnly) || workerScope.navigator?.onLine === false;
  tf.env.allowLocalModels = false;
  tf.env.allowRemoteModels = !blockRemote;

  if (canonicalCustomCache) {
    tf.env.useCustomCache = true;
    tf.env.customCache = canonicalCustomCache as unknown as typeof tf.env.customCache;
    tf.env.useBrowserCache = false;
  } else {
    tf.env.useBrowserCache = true;
  }

  // Keep WASM single-threaded when crossOriginIsolated is false so ORT never stalls on SharedArrayBuffer.
  // When multi-threaded, reserve 1-2 logical cores so desktop OS animations and typing stay smooth.
  const hwCores = Math.max(1, workerScope.navigator?.hardwareConcurrency || 2);
  let computedThreads = 1;
  if (workerScope.crossOriginIsolated) {
    const reserve = hwCores >= 6 ? 2 : 1;
    const safeDefault = Math.max(1, Math.min(4, hwCores - reserve));
    computedThreads =
      typeof maxThreads === 'number' && Number.isFinite(maxThreads) && maxThreads >= 1
        ? Math.max(1, Math.min(Math.floor(maxThreads), Math.max(1, hwCores - 1), 6))
        : safeDefault;
  }
  activeCpuThreads = computedThreads;

  const onnxBackend = (
    tf.env.backends as unknown as {
      onnx?: { wasm?: { numThreads?: number; proxy?: boolean } };
    }
  )?.onnx;
  if (onnxBackend?.wasm) {
    onnxBackend.wasm.numThreads = computedThreads;
    onnxBackend.wasm.proxy = false;
  }
  return { tf, blockRemote };
}

async function recordVariantLoaded(
  preset: LocalHfModelPreset,
  dtype: string,
  device: 'webgpu' | 'wasm',
  fileMap: Record<string, FileDownloadEntry>,
) {
  const agg = aggregateDownloadProgress(fileMap);
  const info = await inspectSingleCachedModel(preset.id);
  if (!info.hasWeights) return;
  const now = Date.now();
  const prev = info.cachedVariants.find(
    (v) => v.variantKey === canonicalVariantKey(preset.id, dtype, device),
  );
  await recordCachedModelVariant({
    variantKey: canonicalVariantKey(preset.id, dtype, device),
    modelId: preset.id,
    dtype,
    device,
    modality: preset.modality,
    fileCount: Math.max(info.fileCount, Object.keys(fileMap).length),
    totalBytes: Math.max(info.totalBytes, agg.totalBytes, agg.loadedBytes, prev?.totalBytes || 0),
    cachedAt: prev?.cachedAt || now,
    lastUsedAt: now,
  });
}

async function loadVisionModel(
  preset: LocalHfModelPreset,
  preferredDevice: LocalComputeDevice,
  tf: Awaited<ReturnType<typeof prepareTransformersEnv>>['tf'],
  detected: 'webgpu' | 'wasm',
  blockRemote: boolean,
  cachedInfo: CachedModelInfo,
) {
  const useWebGpu =
    preferredDevice === 'webgpu' ? true : preferredDevice === 'wasm' ? false : detected === 'webgpu';
  const allowWasmFallback = preferredDevice !== 'webgpu';

  const tfAny = tf as unknown as Record<string, unknown>;
  const AutoProcessor = tfAny.AutoProcessor as {
    from_pretrained: (id: string, opts?: Record<string, unknown>) => Promise<AnyVisionProcessor>;
  };
  const AutoTokenizer = tfAny.AutoTokenizer as
    | { from_pretrained: (id: string, opts?: Record<string, unknown>) => Promise<AnyTokenizer> }
    | undefined;
  const Florence2Class = tfAny.Florence2ForConditionalGeneration as
    | { from_pretrained: (id: string, opts?: Record<string, unknown>) => Promise<AnyVisionModel> }
    | undefined;
  const AutoImageTextClass = tfAny.AutoModelForImageTextToText as
    | { from_pretrained: (id: string, opts?: Record<string, unknown>) => Promise<AnyVisionModel> }
    | undefined;
  const AutoVision2SeqClass = tfAny.AutoModelForVision2Seq as
    | { from_pretrained: (id: string, opts?: Record<string, unknown>) => Promise<AnyVisionModel> }
    | undefined;

  const attempts: Array<{ device: 'webgpu' | 'wasm'; dtype: unknown; label: string }> = [];
  if (preset.architecture === 'florence2') {
    if (useWebGpu) {
      attempts.push({
        device: 'webgpu',
        dtype: {
          embed_tokens: 'fp16',
          vision_encoder: 'fp16',
          encoder_model: 'q4',
          decoder_model_merged: 'q4',
        },
        label: 'fp16/q4',
      });
      attempts.push({ device: 'webgpu', dtype: 'q4f16', label: 'q4f16' });
      attempts.push({ device: 'webgpu', dtype: 'q4', label: 'q4' });
    }
    if (allowWasmFallback) {
      attempts.push({ device: 'wasm', dtype: 'q4', label: 'q4' });
      attempts.push({ device: 'wasm', dtype: 'q8', label: 'q8' });
    }
  } else {
    if (useWebGpu) {
      attempts.push({
        device: 'webgpu',
        dtype: {
          embed_tokens: 'fp16',
          vision_encoder: 'q4',
          decoder_model_merged: 'q4',
        },
        label: 'q4f16',
      });
      attempts.push({ device: 'webgpu', dtype: 'q4f16', label: 'q4f16' });
      attempts.push({ device: 'webgpu', dtype: 'q4', label: 'q4' });
    }
    if (allowWasmFallback) {
      attempts.push({
        device: 'wasm',
        dtype: {
          embed_tokens: 'fp32',
          vision_encoder: 'q4',
          decoder_model_merged: 'q4',
        },
        label: 'q4',
      });
      attempts.push({ device: 'wasm', dtype: 'q4', label: 'q4' });
      attempts.push({ device: 'wasm', dtype: 'q8', label: 'q8' });
    }
  }

  const orderedAttempts = sortAttemptsByCachedDtypes(
    attempts,
    cachedInfo.cachedDtypes,
    cachedInfo.cachedVariants,
  );
  // Try cache-only first whenever offline OR cached weights already exist on disk
  const passes: boolean[] = blockRemote ? [true] : cachedInfo.cached ? [true, false] : [false];

  const attemptErrors: string[] = [];
  for (const localOnly of passes) {
    tf.env.allowRemoteModels = !localOnly;
    for (const attempt of orderedAttempts) {
      const fileMap: Record<string, FileDownloadEntry> = {};
      const onProgress = createProgressHandler(preset, attempt.device, attempt.label, fileMap, localOnly);
      post({
        type: 'progress',
        modelId: preset.id,
        modality: 'vision',
        task: preset.task,
        device: attempt.device,
        dtype: attempt.label,
        cpuThreads: activeCpuThreads,
        progress: 2,
        loadedBytes: 0,
        totalBytes: 0,
        activeFile: '',
        statusMessage: localOnly
          ? `Loading ${preset.label} from local browser cache (${attempt.device.toUpperCase()} · ${attempt.label})...`
          : `Connecting to Hugging Face Vision (${attempt.device.toUpperCase()} · ${attempt.label})...`,
      });

      try {
        const processor = await AutoProcessor.from_pretrained(preset.id, {
          local_files_only: localOnly,
          progress_callback: onProgress,
        });
        const tokenizer =
          preset.architecture === 'florence2' && AutoTokenizer
            ? await AutoTokenizer.from_pretrained(preset.id, {
                local_files_only: localOnly,
                progress_callback: onProgress,
              })
            : null;

        const loaders =
          preset.architecture === 'florence2'
            ? [Florence2Class, AutoImageTextClass, AutoVision2SeqClass]
            : [AutoModelForVisionFirst(AutoModelPicker(AutoImageTextClass, AutoVision2SeqClass)), AutoImageTextClass, AutoVision2SeqClass];

        let model: AnyVisionModel | null = null;
        let loadErr: unknown = null;
        const seen = new Set<unknown>();
        for (const Loader of loaders) {
          if (!Loader || seen.has(Loader)) continue;
          seen.add(Loader);
          try {
            model = await Loader.from_pretrained(preset.id, {
              device: attempt.device,
              dtype: attempt.dtype,
              local_files_only: localOnly,
              progress_callback: onProgress,
            });
            break;
          } catch (err) {
            loadErr = err;
          }
        }
        if (!model) {
          throw loadErr instanceof Error ? loadErr : new Error('No compatible vision loader found.');
        }

        activeVisionModel = model;
        activeVisionProcessor = processor;
        activeVisionTokenizer = tokenizer;
        activeModelId = preset.id;
        activeTask = preset.task;
        activeModality = 'vision';
        activeArchitecture = preset.architecture;
        activeDevice = attempt.device;
        activeDtype = attempt.label;

        await recordVariantLoaded(preset, attempt.label, attempt.device, fileMap);
        const cacheNote = lastCacheError ? ` — Note: ${lastCacheError}` : '';

        post({
          type: 'ready',
          modelId: preset.id,
          modality: 'vision',
          task: preset.task,
          device: attempt.device,
          dtype: attempt.label,
          fromCache: localOnly,
          cpuThreads: activeCpuThreads,
          memoryMb: estimateMemoryMb(),
          message: `Ready on-device${localOnly ? ' (cached)' : ''} (${preset.label} · ${formatDeviceLabel(attempt.device)} · ${attempt.label})${cacheNote}`,
        });
        return;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const tag = `${localOnly ? 'cache' : attempt.device.toUpperCase()}/${attempt.label}`;
        attemptErrors.push(`${tag}: ${reason}`);
        if (!localOnly && /unauthorized|401|gated|repository not found|404/i.test(reason)) {
          throw new Error(
            `${preset.label} is unavailable on Hugging Face (${reason}). Switch to "Florence-2 Base (OCR)" or use Cloud API (Gemini).`,
          );
        }
      }
    }
  }

  const uniqueErrors = Array.from(new Set(attemptErrors)).slice(0, 3);
  throw new Error(
    uniqueErrors.length > 0
      ? `Failed to load ${preset.label}: ${uniqueErrors.join(' | ')}`
      : `Failed to load ${preset.label} vision weights.`,
  );
}

function AutoModelPicker<T>(a: T | undefined, b: T | undefined): T | undefined {
  return b ?? a;
}

function AutoModelForVisionFirst<T>(x: T | undefined): T | undefined {
  return x;
}

async function loadPipeline(
  modelId: string,
  preferredDtype?: string,
  preferredDevice: LocalComputeDevice = 'auto',
  offlineOnly = false,
  maxThreads?: number,
) {
  const preset = resolveModelPreset(migrateVisionModelId(modelId));
  if (isModelAlreadyReady(preset, preferredDevice)) {
    post({
      type: 'ready',
      modelId: preset.id,
      modality: activeModality,
      task: activeTask,
      device: activeDevice,
      dtype: activeDtype,
      fromCache: true,
      cpuThreads: activeCpuThreads,
      memoryMb: estimateMemoryMb(),
      message: `Ready on-device (${preset.label} · ${formatDeviceLabel(activeDevice)} · ${activeDtype})`,
    });
    return;
  }

  await disposeActiveModels();
  lastLoadedBytes = 0;
  lastCacheError = null;

  const cachedInfo = await inspectSingleCachedModel(preset.id);

  post({
    type: 'progress',
    modelId: preset.id,
    modality: preset.modality,
    task: preset.task,
    progress: 1,
    loadedBytes: 0,
    totalBytes: 0,
    activeFile: '',
    statusMessage: cachedInfo.cached
      ? `Found cached ${preset.label} locally — initializing ${preferredDevice === 'wasm' ? 'CPU (WASM)' : preferredDevice === 'webgpu' ? 'WebGPU' : 'on-device'} runtime...`
      : `Initializing ${preferredDevice === 'wasm' ? 'on-device CPU (WASM)' : preferredDevice === 'webgpu' ? 'WebGPU' : 'on-device'} runtime for ${preset.label}...`,
  });

  const { tf, blockRemote } = await prepareTransformersEnv(offlineOnly, maxThreads);
  if (blockRemote && !cachedInfo.cached) {
    throw new Error(
      `${preset.label} is not cached in this browser yet and Offline-Only Mode is active. Go online briefly to cache its weights once.`,
    );
  }

  const detected = await detectPreferredDevice();
  if (preferredDevice === 'webgpu' && detected !== 'webgpu') {
    throw new Error('WebGPU is unavailable in this browser. Switch Compute Device to CPU (WASM) or Auto.');
  }

  if (preset.modality === 'vision') {
    await loadVisionModel(preset, preferredDevice, tf, detected, blockRemote, cachedInfo);
    return;
  }

  const useWebGpu =
    preferredDevice === 'webgpu' ? true : preferredDevice === 'wasm' ? false : detected === 'webgpu';
  const allowWasmFallback = preferredDevice !== 'webgpu';

  const attempts: Array<{ device: 'webgpu' | 'wasm'; dtype: string }> = [];
  const pushUnique = (device: 'webgpu' | 'wasm', dtype: string) => {
    if (!attempts.some((a) => a.device === device && a.dtype === dtype)) {
      attempts.push({ device, dtype });
    }
  };

  if (preferredDtype && preferredDtype !== 'auto') {
    if (useWebGpu) pushUnique('webgpu', preferredDtype);
    if (allowWasmFallback) pushUnique('wasm', preferredDtype);
  } else {
    if (useWebGpu) {
      pushUnique('webgpu', preset.webgpuDtype);
      pushUnique('webgpu', 'q4');
    }
    if (allowWasmFallback) {
      pushUnique('wasm', preset.wasmDtype);
      pushUnique('wasm', 'q4');
      pushUnique('wasm', 'q8');
      pushUnique('wasm', 'int8');
      if (preset.sizeLabel === 'Custom size') {
        pushUnique('wasm', 'fp32');
      }
    }
  }

  const orderedAttempts =
    !preferredDtype || preferredDtype === 'auto'
      ? sortAttemptsByCachedDtypes(attempts, cachedInfo.cachedDtypes, cachedInfo.cachedVariants)
      : attempts;
  const passes: boolean[] = blockRemote ? [true] : cachedInfo.cached ? [true, false] : [false];

  const attemptErrors: string[] = [];

  for (const localOnly of passes) {
    tf.env.allowRemoteModels = !localOnly;
    for (const attempt of orderedAttempts) {
      const fileMap: Record<string, FileDownloadEntry> = {};
      const onProgress = createProgressHandler(preset, attempt.device, attempt.dtype, fileMap, localOnly);

      post({
        type: 'progress',
        modelId: preset.id,
        modality: 'text',
        task: preset.task,
        device: attempt.device,
        dtype: attempt.dtype,
        cpuThreads: activeCpuThreads,
        progress: 2,
        loadedBytes: 0,
        totalBytes: 0,
        activeFile: '',
        statusMessage: localOnly
          ? `Loading ${preset.label} from local browser cache (${attempt.device.toUpperCase()} · ${attempt.dtype})...`
          : `Connecting to Hugging Face (${attempt.device.toUpperCase()} · ${attempt.dtype})...`,
      });

      try {
        const pipe = (await (
          tf.pipeline as unknown as (
            task: string,
            model: string,
            opts: Record<string, unknown>,
          ) => Promise<AnyPipeline>
        )(preset.task, preset.id, {
          device: attempt.device,
          dtype: attempt.dtype,
          local_files_only: localOnly,
          progress_callback: onProgress,
        })) as AnyPipeline;

        activePipe = pipe;
        activeModelId = preset.id;
        activeTask = preset.task;
        activeModality = 'text';
        activeArchitecture = preset.architecture;
        activeDevice = attempt.device;
        activeDtype = attempt.dtype;

        await recordVariantLoaded(preset, attempt.dtype, attempt.device, fileMap);
        const cacheNote = lastCacheError ? ` — Note: ${lastCacheError}` : '';

        post({
          type: 'ready',
          modelId: preset.id,
          modality: 'text',
          task: preset.task,
          device: attempt.device,
          dtype: attempt.dtype,
          fromCache: localOnly,
          cpuThreads: activeCpuThreads,
          memoryMb: estimateMemoryMb(),
          message: `Ready on-device${localOnly ? ' (cached)' : ''} (${preset.label} · ${formatDeviceLabel(attempt.device)} · ${attempt.dtype})${cacheNote}`,
        });
        return;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const tag = `${localOnly ? 'cache' : attempt.device.toUpperCase()}/${attempt.dtype}`;
        attemptErrors.push(`${tag}: ${reason}`);
        if (!localOnly && /unauthorized|401|gated|repository not found|404/i.test(reason)) {
          throw new Error(
            `${preset.label} is unavailable on Hugging Face (${reason}). Choose another public ONNX preset or use Cloud API (Gemini).`,
          );
        }
      }
    }
  }

  const uniqueErrors = Array.from(new Set(attemptErrors)).slice(0, 3);
  throw new Error(
    uniqueErrors.length > 0
      ? `Failed to load ${preset.label}: ${uniqueErrors.join(' | ')}`
      : `Failed to load ${preset.label} ONNX model weights.`,
  );
}

async function runGenerate(
  requestId: string,
  modelId: string,
  prompt: string,
  systemInstruction: string,
  maxNewTokens: number,
  temperature: number,
  preferredDtype?: string,
  preferredDevice: LocalComputeDevice = 'auto',
  messages?: ChatTurn[],
  offlineOnly = false,
) {
  await loadPipeline(modelId, preferredDtype, preferredDevice, offlineOnly);
  if (!activePipe) throw new Error('Local text model pipeline is not initialized.');

  const tf = await loadTransformersModule();
  let streamed = '';
  let streamer: unknown;

  if (activePipe.tokenizer && typeof tf.TextStreamer === 'function') {
    try {
      streamer = new (tf.TextStreamer as unknown as new (
        tok: unknown,
        opts: Record<string, unknown>,
      ) => unknown)(activePipe.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          streamed += chunk;
          post({ type: 'token', requestId, token: chunk, accumulated: streamed });
        },
      });
    } catch {
      streamer = undefined;
    }
  }

  const boundedTokens = Math.max(24, Math.min(512, maxNewTokens || 220));
  const useSampling = temperature >= 0.4;
  const chatTurns = Array.isArray(messages) && messages.length > 0 ? messages : null;

  let text = '';
  if (activeTask === 'text2text-generation') {
    const cleanPrompt = chatTurns
      ? formatChatForSeq2Seq(chatTurns, 6) || prompt.trim()
      : prompt.trim();
    const out = (await activePipe(cleanPrompt, {
      max_new_tokens: boundedTokens,
      do_sample: useSampling,
      ...(useSampling ? { temperature: Math.min(1.0, temperature), top_p: 0.9 } : {}),
      repetition_penalty: 1.15,
      ...(streamer ? { streamer } : {}),
    })) as Array<{ generated_text?: string }>;
    text = (out?.[0]?.generated_text || streamed || '').trim();
  } else {
    const chatMessages: ChatTurn[] = [
      ...(systemInstruction.trim() ? [{ role: 'system' as const, content: systemInstruction.trim() }] : []),
      ...(chatTurns
        ? chatTurns.filter((m) => m.role !== 'system').slice(-12)
        : [{ role: 'user' as const, content: prompt }]),
    ];
    let out: Array<{ generated_text?: unknown }>;
    try {
      out = (await activePipe(chatMessages, {
        max_new_tokens: boundedTokens,
        do_sample: useSampling,
        ...(useSampling ? { temperature: Math.min(1.0, temperature), top_p: 0.9 } : {}),
        repetition_penalty: 1.12,
        return_full_text: false,
        ...(streamer ? { streamer } : {}),
      })) as Array<{ generated_text?: unknown }>;
    } catch {
      const plain = chatTurns
        ? `${systemInstruction ? `System: ${systemInstruction}\n` : ''}${formatChatForSeq2Seq(chatTurns, 8)}`
        : `System: ${systemInstruction}\nUser: ${prompt}\nAssistant:`;
      out = (await activePipe(plain, {
        max_new_tokens: boundedTokens,
        do_sample: useSampling,
        ...(useSampling ? { temperature: Math.min(1.0, temperature), top_p: 0.9 } : {}),
        return_full_text: false,
        ...(streamer ? { streamer } : {}),
      })) as Array<{ generated_text?: unknown }>;
    }

    const first = out?.[0]?.generated_text;
    if (Array.isArray(first)) {
      const last = first[first.length - 1] as { content?: string } | undefined;
      text = typeof last?.content === 'string' ? last.content.trim() : '';
    } else if (typeof first === 'string') {
      text = first.trim();
    }
    if (!text && streamed) text = streamed.trim();
  }

  post({
    type: 'result',
    requestId,
    text,
    modelId: activeModelId,
    modality: activeModality,
    device: activeDevice,
    dtype: activeDtype,
    cpuThreads: activeCpuThreads,
    memoryMb: estimateMemoryMb(),
  });
}

async function runVision(
  requestId: string,
  modelId: string,
  images: string[],
  prompt: string,
  taskPrompt: string | undefined,
  maxNewTokens: number,
  preferredDevice: LocalComputeDevice = 'auto',
  offlineOnly = false,
) {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error('At least one image is required for on-device vision analysis.');
  }
  await loadPipeline(modelId, 'auto', preferredDevice, offlineOnly);
  if (!activeVisionModel || !activeVisionProcessor) {
    throw new Error('Local vision model is not initialized.');
  }

  const tf = await loadTransformersModule();
  const boundedTokens = Math.max(32, Math.min(512, maxNewTokens || 256));
  const targetImages = images.slice(0, 4);
  const sections: string[] = [];

  for (let i = 0; i < targetImages.length; i++) {
    const rawImg = await tf.RawImage.fromURL(targetImages[i]);
    const labelPrefix = targetImages.length > 1 ? `### Image / Page ${i + 1}\n` : '';
    let pageResult = '';

    if (activeArchitecture === 'florence2') {
      const task =
        taskPrompt && taskPrompt.startsWith('<')
          ? taskPrompt
          : /ocr|text|read|transcribe|equation|extract/i.test(prompt)
          ? '<OCR>'
          : '<MORE_DETAILED_CAPTION>';

      const prompts = activeVisionProcessor.construct_prompts
        ? activeVisionProcessor.construct_prompts(task)
        : [task];
      const visionInputs = await activeVisionProcessor(rawImg);
      const textInputs = activeVisionTokenizer ? activeVisionTokenizer(prompts) : {};
      const generatedIds = await activeVisionModel.generate({
        ...textInputs,
        ...visionInputs,
        max_new_tokens: boundedTokens,
      });
      const decodedArr = activeVisionTokenizer?.batch_decode
        ? activeVisionTokenizer.batch_decode(generatedIds, { skip_special_tokens: false })
        : activeVisionProcessor.batch_decode?.(generatedIds, { skip_special_tokens: false }) ?? [];
      const decoded = decodedArr[0] || '';
      if (activeVisionProcessor.post_process_generation) {
        const processed = activeVisionProcessor.post_process_generation(decoded, task, rawImg.size) as Record<
          string,
          unknown
        >;
        const val = processed?.[task];
        pageResult = typeof val === 'string' ? val.trim() : JSON.stringify(val ?? decoded, null, 2);
      } else {
        pageResult = decoded.replace(/<[^>]+>/g, '').trim();
      }
    } else {
      // SmolVLM / standard image-text-to-text VLM
      const userQuestion =
        prompt.trim() ||
        'Describe this study image in detail, transcribing all visible text, labels, equations, and diagram relationships.';
      const vlmMessages = [
        {
          role: 'user',
          content: [{ type: 'image' }, { type: 'text', text: userQuestion }],
        },
      ];
      const formattedText = activeVisionProcessor.apply_chat_template
        ? activeVisionProcessor.apply_chat_template(vlmMessages, { add_generation_prompt: true })
        : `<image>\n${userQuestion}`;
      const inputs = await activeVisionProcessor(formattedText, [rawImg], {
        do_image_splitting: false,
      });

      let streamed = '';
      let streamer: unknown;
      if (activeVisionProcessor.tokenizer && typeof tf.TextStreamer === 'function') {
        try {
          streamer = new (tf.TextStreamer as unknown as new (
            tok: unknown,
            opts: Record<string, unknown>,
          ) => unknown)(activeVisionProcessor.tokenizer, {
            skip_prompt: true,
            skip_special_tokens: true,
            callback_function: (chunk: string) => {
              streamed += chunk;
              const prefix = sections.length > 0 ? `${sections.join('\n\n')}\n\n` : '';
              post({
                type: 'token',
                requestId,
                token: chunk,
                accumulated: `${prefix}${labelPrefix}${streamed}`,
              });
            },
          });
        } catch {
          streamer = undefined;
        }
      }

      const outputs = (await activeVisionModel.generate({
        ...inputs,
        do_sample: false,
        max_new_tokens: boundedTokens,
        ...(streamer ? { streamer } : {}),
      })) as { slice?: (a: unknown, b: unknown) => unknown };

      if (streamed.trim()) {
        pageResult = streamed.trim();
      } else if (activeVisionProcessor.batch_decode) {
        const inputIds = inputs.input_ids as { dims?: number[] } | undefined;
        const promptLen = inputIds?.dims?.[inputIds.dims.length - 1] ?? 0;
        const sliced =
          typeof outputs?.slice === 'function' && promptLen > 0
            ? outputs.slice(null, [promptLen, null])
            : outputs;
        const decoded = activeVisionProcessor.batch_decode(sliced, { skip_special_tokens: true });
        pageResult = (decoded?.[0] || '').trim();
      }
    }

    sections.push(`${labelPrefix}${pageResult || '(No visible text detected)'}`);
    post({
      type: 'token',
      requestId,
      token: '',
      accumulated: sections.join('\n\n'),
    });
  }

  post({
    type: 'result',
    requestId,
    text: sections.join('\n\n').trim(),
    modelId: activeModelId,
    modality: 'vision',
    device: activeDevice,
    dtype: activeDtype,
    cpuThreads: activeCpuThreads,
    memoryMb: estimateMemoryMb(),
  });
}

workerScope.onmessage = async (event: MessageEvent) => {
  const data = event.data as {
    type?: string;
    requestId?: string;
    modelId?: string;
    dtype?: string;
    device?: LocalComputeDevice;
    prompt?: string;
    taskPrompt?: string;
    messages?: ChatTurn[];
    images?: string[];
    systemInstruction?: string;
    maxNewTokens?: number;
    temperature?: number;
    offlineOnly?: boolean;
    maxThreads?: number;
  };

  if (!data?.type) return;

  try {
    if (data.type === 'init') {
      await loadPipeline(
        data.modelId || '',
        data.dtype,
        data.device ?? 'auto',
        Boolean(data.offlineOnly),
        data.maxThreads,
      );
    } else if (data.type === 'generate') {
      await runGenerate(
        data.requestId || 'req',
        data.modelId || activeModelId,
        data.prompt || '',
        data.systemInstruction || '',
        data.maxNewTokens ?? 220,
        data.temperature ?? 0.3,
        data.dtype,
        data.device ?? 'auto',
        data.messages,
        Boolean(data.offlineOnly),
      );
    } else if (data.type === 'vision') {
      await runVision(
        data.requestId || 'vis',
        data.modelId || activeModelId,
        data.images || [],
        data.prompt || '',
        data.taskPrompt,
        data.maxNewTokens ?? 256,
        data.device ?? 'auto',
        Boolean(data.offlineOnly),
      );
    } else if (data.type === 'unload') {
      await disposeActiveModels();
      lastLoadedBytes = 0;
      post({ type: 'unloaded' });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Local model execution failed';
    post({
      type: 'error',
      requestId: data.requestId,
      message,
    });
  }
};
