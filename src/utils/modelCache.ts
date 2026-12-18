/**
 * Version-independent local AI model cache for Scholar OS.
 *
 * Stores and looks up real downloaded Hugging Face ONNX/Transformers.js weights
 * in CacheStorage using canonical `https://huggingface.co/<modelId>/resolve/main/<filePath>`
 * URLs — never tied to OS version numbers, Vite build hashes, or preview URL origins.
 *
 * Also reads legacy `transformers-cache` and `hf-models-cache` buckets so
 * previously downloaded weights are reused seamlessly without re-downloading.
 */

export const CANONICAL_MODEL_CACHE_NAME = 'scholar-os-ai-models';
export const MODEL_CACHE_IDB_NAME = 'scholar-os-ai-model-index';
export const MODEL_CACHE_IDB_STORE = 'variants';
export const CANONICAL_HF_ORIGIN = 'https://huggingface.co';

export interface CachedModelVariant {
  variantKey: string; // `${modelId.toLowerCase()}::${dtype}::${device}`
  modelId: string;
  dtype: string;
  device: 'webgpu' | 'wasm';
  modality: 'text' | 'vision';
  fileCount: number;
  totalBytes: number;
  cachedAt: number;
  lastUsedAt: number;
}

export interface CachedModelInfo {
  modelId: string;
  cached: boolean;
  hasWeights: boolean;
  fileCount: number;
  totalBytes: number;
  cachedDtypes: string[];
  cachedVariants: CachedModelVariant[];
}

export interface ParsedModelUrl {
  modelId: string;
  revision: string;
  filePath: string;
}

export type CacheProgressCallback = (data: {
  progress: number;
  loaded: number;
  total: number;
}) => void;

export function normalizeModelId(modelId: string): string {
  return String(modelId || '').trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

export function canonicalVariantKey(modelId: string, dtype: string, device: string): string {
  const normId = normalizeModelId(modelId);
  const normDtype = (dtype || 'auto').trim().toLowerCase().replace(/[^a-z0-9._/-]/g, '') || 'auto';
  const lowered = (device || 'auto').trim().toLowerCase();
  const normDevice = lowered === 'webgpu' ? 'webgpu' : lowered === 'wasm' ? 'wasm' : 'auto';
  return `${normId}::${normDtype}::${normDevice}`;
}

export function isModelCacheBucket(cacheName: string): boolean {
  const lower = String(cacheName || '').toLowerCase();
  return (
    lower === CANONICAL_MODEL_CACHE_NAME ||
    lower.includes('transformers') ||
    lower.includes('hf-models')
  );
}

/**
 * True only for real serialized model weight files (never JSON config/tokenizers
 * or standalone ONNX Runtime WASM binaries).
 */
export function isWeightFilePath(filePath: string): boolean {
  const clean = String(filePath || '').split('?')[0].split('#')[0].toLowerCase();
  return /\.(?:onnx|onnx_data|safetensors|bin)(?:_\d+_of_\d+)?$/.test(clean);
}

export function inferDtypeFromFilePath(filePath: string): string | null {
  const lower = String(filePath || '').toLowerCase();
  if (!isWeightFilePath(lower)) return null;
  if (lower.includes('q4f16')) return 'q4f16';
  if (lower.includes('fp16')) return 'fp16';
  if (lower.includes('bnb4')) return 'bnb4';
  if (lower.includes('uint8')) return 'uint8';
  if (lower.includes('int8')) return 'int8';
  if (lower.includes('_q4') || lower.includes('-q4')) return 'q4';
  if (lower.includes('_q8') || lower.includes('-q8') || lower.includes('quantized')) return 'q8';
  if (lower.endsWith('.onnx') || lower.endsWith('.onnx_data')) return 'fp32';
  return null;
}

/**
 * Extract canonical (modelId, revision, filePath) from a Hugging Face URL
 * or an origin-relative `/models/<org>/<repo>/<filePath>` path.
 */
export function extractModelAndFilePath(rawUrl: string): ParsedModelUrl | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let pathname = '';
  try {
    const parsed = new URL(rawUrl, CANONICAL_HF_ORIGIN);
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    pathname = rawUrl.split('?')[0].split('#')[0];
  }

  // Standard HF: /<org>/<repo>/(resolve|raw|blob)/<rev>/<filePath>
  const hfOrgMatch = pathname.match(/^\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)\/(?:resolve|raw|blob)\/([^/]+)\/(.+)$/);
  if (hfOrgMatch) {
    return {
      modelId: hfOrgMatch[1],
      revision: hfOrgMatch[2],
      filePath: hfOrgMatch[3].replace(/^\/+/, ''),
    };
  }
  const hfSingleMatch = pathname.match(/^\/([A-Za-z0-9._-]+)\/(?:resolve|raw|blob)\/([^/]+)\/(.+)$/);
  if (hfSingleMatch) {
    return {
      modelId: hfSingleMatch[1],
      revision: hfSingleMatch[2],
      filePath: hfSingleMatch[3].replace(/^\/+/, ''),
    };
  }

  // Relative path: /models/<org>/<repo>/<filePath>
  const localMatch = pathname.match(/(?:^|\/)models\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)\/(.+)$/);
  if (localMatch) {
    return {
      modelId: localMatch[1],
      revision: 'main',
      filePath: localMatch[2].replace(/^\/+/, ''),
    };
  }

  return null;
}

/**
 * Convert any Hugging Face model or asset URL into a stable, real HTTPS cache key
 * with zero query tokens, commit-revision churn, or preview origins.
 */
export function canonicalizeModelRequestUrl(rawUrl: string): string {
  const parsedModel = extractModelAndFilePath(rawUrl);
  if (parsedModel) {
    const encodedPath = parsedModel.filePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `${CANONICAL_HF_ORIGIN}/${normalizeModelId(parsedModel.modelId)}/resolve/main/${encodedPath}`;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.origin.toLowerCase()}${parsed.pathname}`;
    }
  } catch {
    // non-absolute URL
  }
  return rawUrl.split('?')[0].split('#')[0];
}

function isUsableCachedResponse(response: Response | undefined | null): response is Response {
  return Boolean(response && response.type !== 'opaque' && response.status === 200);
}

function readContentLength(response: Response): number {
  const raw = response.headers.get('content-length');
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

export function sortAttemptsByCachedDtypes<T extends { dtype: unknown; label?: string; device: 'webgpu' | 'wasm' }>(
  attempts: T[],
  cachedDtypes: Iterable<string>,
  cachedVariants: CachedModelVariant[],
): T[] {
  const dtypeSet = new Set(Array.from(cachedDtypes, (d) => d.toLowerCase()));
  const variantSet = new Set(
    cachedVariants.map((v) => `${v.device.toLowerCase()}::${v.dtype.toLowerCase()}`),
  );
  if (dtypeSet.size === 0 && variantSet.size === 0) return attempts;

  const score = (attempt: T): number => {
    const label = (attempt.label ?? (typeof attempt.dtype === 'string' ? attempt.dtype : '')).toLowerCase();
    if (variantSet.has(`${attempt.device}::${label}`)) return 0;
    if (label && dtypeSet.has(label)) return 1;
    if (label.includes('/')) {
      const parts = label.split('/');
      if (parts.some((p) => dtypeSet.has(p))) return 2;
    }
    if (attempt.dtype && typeof attempt.dtype === 'object') {
      const vals = Object.values(attempt.dtype as Record<string, unknown>).map((v) => String(v).toLowerCase());
      if (vals.length > 0 && vals.every((v) => dtypeSet.has(v))) return 1;
    }
    return 3;
  };

  return [...attempts].sort((a, b) => score(a) - score(b));
}

function openModelIndexDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MODEL_CACHE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MODEL_CACHE_IDB_STORE)) {
          db.createObjectStore(MODEL_CACHE_IDB_STORE, { keyPath: 'variantKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function recordCachedModelVariant(variant: CachedModelVariant): Promise<void> {
  const db = await openModelIndexDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(MODEL_CACHE_IDB_STORE, 'readwrite');
      tx.objectStore(MODEL_CACHE_IDB_STORE).put({
        ...variant,
        variantKey: canonicalVariantKey(variant.modelId, variant.dtype, variant.device),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore IDB errors
  } finally {
    db.close();
  }
}

export async function listCachedModelVariants(modelId?: string): Promise<CachedModelVariant[]> {
  const db = await openModelIndexDb();
  if (!db) return [];
  try {
    const all = await new Promise<CachedModelVariant[]>((resolve) => {
      const tx = db.transaction(MODEL_CACHE_IDB_STORE, 'readonly');
      const req = tx.objectStore(MODEL_CACHE_IDB_STORE).getAll();
      tx.oncomplete = () => resolve(Array.isArray(req.result) ? (req.result as CachedModelVariant[]) : []);
      tx.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    });
    if (!modelId) return all;
    const norm = normalizeModelId(modelId);
    return all.filter((v) => normalizeModelId(v.modelId) === norm);
  } catch {
    return [];
  } finally {
    db.close();
  }
}

async function clearModelIndexDb(): Promise<void> {
  const db = await openModelIndexDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(MODEL_CACHE_IDB_STORE, 'readwrite');
      tx.objectStore(MODEL_CACHE_IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    db.close();
  }
}

export interface TransformersCustomCache {
  match: (request: Request | string) => Promise<Response | undefined>;
  put: (
    request: Request | string,
    response: Response,
    progress_callback?: CacheProgressCallback,
  ) => Promise<void>;
  delete: (request: Request | string) => Promise<boolean>;
}

/**
 * Custom Cache adapter for `@huggingface/transformers` v4 (`env.customCache`).
 * Uses a single version-independent CacheStorage bucket (`scholar-os-ai-models`)
 * keyed by real canonical Hugging Face HTTPS URLs, supports v4 streaming
 * `progress_callback`, rejects opaque/non-200 responses, and migrates hits from
 * legacy `transformers-cache` / `hf-models-cache` buckets.
 */
export function createCanonicalTransformersCache(
  onCacheError?: (err: Error) => void,
): TransformersCustomCache | null {
  if (typeof caches === 'undefined') return null;

  let canonicalCachePromise: Promise<Cache> | null = null;
  const getCanonicalCache = () => {
    if (!canonicalCachePromise) {
      canonicalCachePromise = caches.open(CANONICAL_MODEL_CACHE_NAME).catch((err) => {
        canonicalCachePromise = null;
        throw err;
      });
    }
    return canonicalCachePromise;
  };

  return {
    async match(request: Request | string): Promise<Response | undefined> {
      const rawUrl = typeof request === 'string' ? request : request.url;
      const canonicalKey = canonicalizeModelRequestUrl(rawUrl);

      try {
        const canonical = await getCanonicalCache();
        const direct = await canonical.match(canonicalKey);
        if (isUsableCachedResponse(direct)) return direct;

        const rawDirect = await canonical.match(rawUrl, { ignoreSearch: true });
        if (isUsableCachedResponse(rawDirect)) return rawDirect;

        // Reuse weights already downloaded in legacy Transformers.js / Workbox buckets
        const bucketNames = (await caches.keys()).filter(
          (name) => name !== CANONICAL_MODEL_CACHE_NAME && isModelCacheBucket(name),
        );
        for (const name of bucketNames) {
          const legacy = await caches.open(name);
          let hit = await legacy.match(rawUrl);
          if (!isUsableCachedResponse(hit)) hit = await legacy.match(rawUrl, { ignoreSearch: true });
          if (!isUsableCachedResponse(hit)) hit = await legacy.match(canonicalKey);
          if (!isUsableCachedResponse(hit)) {
            const reqs = await legacy.keys();
            const matchedReq = reqs.find((r) => canonicalizeModelRequestUrl(r.url) === canonicalKey);
            if (matchedReq) {
              hit = await legacy.match(matchedReq);
            }
          }
          if (isUsableCachedResponse(hit)) {
            try {
              await canonical.put(canonicalKey, hit.clone());
            } catch {
              // ignore migration quota failure; still return the valid legacy hit
            }
            return hit;
          }
        }
      } catch (err) {
        const wrapped =
          err instanceof Error ? err : new Error('Browser CacheStorage lookup failed.');
        if (wrapped.name === 'SecurityError') {
          onCacheError?.(
            new Error('Browser CacheStorage is blocked in this context (e.g. restricted iframe or private mode).'),
          );
        }
      }
      return undefined;
    },

    async put(
      request: Request | string,
      response: Response,
      progress_callback?: CacheProgressCallback,
    ): Promise<void> {
      // Never cache opaque (0-byte) or non-200 HTTP responses
      if (!isUsableCachedResponse(response)) return;
      const rawUrl = typeof request === 'string' ? request : request.url;
      const canonicalKey = canonicalizeModelRequestUrl(rawUrl);
      if (!/^https?:\/\//i.test(canonicalKey)) return;

      const total = readContentLength(response);
      const headers = new Headers(response.headers);
      if (total > 0 && !headers.has('content-length')) {
        headers.set('content-length', String(total));
      }

      let responseToStore: Response;
      if (progress_callback && response.body && typeof TransformStream !== 'undefined') {
        let loaded = 0;
        const meter = new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            loaded += chunk.byteLength;
            progress_callback({
              loaded,
              total,
              progress: total > 0 ? Math.min(100, (loaded / total) * 100) : 0,
            });
            controller.enqueue(chunk);
          },
          flush() {
            progress_callback({
              loaded: total > 0 ? Math.max(loaded, total) : loaded,
              total: total > 0 ? total : loaded,
              progress: 100,
            });
          },
        });
        const meteredStream = response.body.pipeThrough(meter);
        responseToStore = new Response(meteredStream, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      } else {
        responseToStore = new Response(response.clone().body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
        if (progress_callback && total > 0) {
          progress_callback({ loaded: total, total, progress: 100 });
        }
      }

      try {
        const canonical = await getCanonicalCache();
        await canonical.put(canonicalKey, responseToStore);
      } catch (err) {
        const isQuota =
          err instanceof Error &&
          (err.name === 'QuotaExceededError' || /quota/i.test(err.message));
        const wrapped = isQuota
          ? new Error('Browser storage quota exceeded while saving model weights. Clear cache or pick a smaller model.')
          : err instanceof Error
          ? err
          : new Error('Failed to write model file to browser CacheStorage.');
        onCacheError?.(wrapped);
        if (isQuota) {
          throw wrapped;
        }
      }
    },

    async delete(request: Request | string): Promise<boolean> {
      const rawUrl = typeof request === 'string' ? request : request.url;
      const canonicalKey = canonicalizeModelRequestUrl(rawUrl);
      try {
        const canonical = await getCanonicalCache();
        const removedCanonical = await canonical.delete(canonicalKey);
        const removedRaw = await canonical.delete(rawUrl, { ignoreSearch: true });
        return removedCanonical || removedRaw;
      } catch {
        return false;
      }
    },
  };
}

/**
 * Scan all model CacheStorage buckets to determine which models are truly stored
 * locally with valid HTTP 200 non-opaque weight shards and real byte sizes.
 */
export async function inspectCachedModels(
  targetModelIds: readonly string[] = [],
): Promise<Record<string, CachedModelInfo>> {
  const result: Record<string, CachedModelInfo> = {};
  const byNorm = new Map<
    string,
    {
      modelId: string;
      fileBytes: Map<string, number>;
      hasWeights: boolean;
      dtypes: Set<string>;
      variants: CachedModelVariant[];
    }
  >();

  const ensureEntry = (modelId: string) => {
    const norm = normalizeModelId(modelId);
    let entry = byNorm.get(norm);
    if (!entry) {
      entry = { modelId, fileBytes: new Map(), hasWeights: false, dtypes: new Set(), variants: [] };
      byNorm.set(norm, entry);
    }
    return entry;
  };

  for (const id of targetModelIds) {
    ensureEntry(id);
  }

  const variants = await listCachedModelVariants();
  for (const v of variants) {
    const entry = ensureEntry(v.modelId);
    entry.variants.push(v);
  }

  if (typeof caches !== 'undefined') {
    try {
      const bucketNames = (await caches.keys()).filter(isModelCacheBucket);
      for (const name of bucketNames) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        for (const req of requests) {
          const parsed = extractModelAndFilePath(req.url);
          if (!parsed) continue;
          const resp = await cache.match(req);
          if (!isUsableCachedResponse(resp)) continue;

          const entry = ensureEntry(parsed.modelId);
          const fileKey = parsed.filePath.toLowerCase();
          const len = readContentLength(resp);
          const prevLen = entry.fileBytes.get(fileKey) ?? 0;
          entry.fileBytes.set(fileKey, Math.max(prevLen, len));

          if (isWeightFilePath(parsed.filePath)) {
            entry.hasWeights = true;
            const inferred = inferDtypeFromFilePath(parsed.filePath);
            if (inferred) entry.dtypes.add(inferred);
          }
        }
      }
    } catch {
      // ignore CacheStorage access errors
    }
  }

  for (const entry of byNorm.values()) {
    // Only trust variant metadata when real backing weight files exist in CacheStorage
    const validVariants = entry.hasWeights ? entry.variants : [];
    for (const v of validVariants) {
      if (v.dtype) entry.dtypes.add(v.dtype.toLowerCase());
    }
    let measuredBytes = 0;
    for (const size of entry.fileBytes.values()) {
      measuredBytes += size;
    }
    const cached = entry.hasWeights;
    result[entry.modelId] = {
      modelId: entry.modelId,
      cached,
      hasWeights: entry.hasWeights,
      fileCount: entry.fileBytes.size,
      totalBytes: measuredBytes,
      cachedDtypes: Array.from(entry.dtypes).sort(),
      cachedVariants: validVariants,
    };
  }

  for (const id of targetModelIds) {
    const norm = normalizeModelId(id);
    const matched = byNorm.get(norm);
    if (matched && !result[id]) {
      result[id] = { ...result[matched.modelId], modelId: id };
    }
  }

  return result;
}

export async function inspectSingleCachedModel(modelId: string): Promise<CachedModelInfo> {
  const map = await inspectCachedModels([modelId]);
  return (
    map[modelId] ?? {
      modelId,
      cached: false,
      hasWeights: false,
      fileCount: 0,
      totalBytes: 0,
      cachedDtypes: [],
      cachedVariants: [],
    }
  );
}

/**
 * Explicit user-triggered cache clear. Never invoked automatically on updates.
 */
export async function clearAllLocalModelCaches(): Promise<boolean> {
  let deleted = false;
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      for (const k of keys) {
        const lower = k.toLowerCase();
        if (isModelCacheBucket(k) || lower.includes('onnx-runtime')) {
          await caches.delete(k);
          deleted = true;
        }
      }
    } catch {
      // ignore
    }
  }
  await clearModelIndexDb();
  return deleted;
}

let persistRequested = false;

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) return false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
    }
    if (!persistRequested && typeof navigator.storage.persist === 'function') {
      persistRequested = true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore browser restrictions
  }
  return false;
}

export async function checkPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return null;
  try {
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}
