import {
  extractJsonObject,
  FEATURED_OFFLINE_MODEL_IDS,
  isLoopbackUrl,
  isValidModelSlug,
  LOCAL_HF_PRESETS,
  LOCAL_TEXT_PRESETS,
  LOCAL_VISION_PRESETS,
  resolveModelPreset,
  type ChatTurn,
  type LocalComputeDevice,
  type LocalModelModality,
  type LocalModelTask,
} from './localModelHelpers';
import {
  CANONICAL_MODEL_CACHE_NAME,
  checkPersistentStorage,
  clearAllLocalModelCaches,
  inspectCachedModels,
  inspectSingleCachedModel,
  requestPersistentStorage,
  type CachedModelInfo,
  type CachedModelVariant,
} from './modelCache';
import type { ScholarState } from './storage';

export {
  LOCAL_HF_PRESETS,
  LOCAL_TEXT_PRESETS,
  LOCAL_VISION_PRESETS,
  FEATURED_OFFLINE_MODEL_IDS,
  CANONICAL_MODEL_CACHE_NAME,
  resolveModelPreset,
  extractJsonObject,
  isValidModelSlug,
  inspectCachedModels,
  inspectSingleCachedModel,
  requestPersistentStorage,
  checkPersistentStorage,
};
export type {
  ChatTurn,
  LocalComputeDevice,
  LocalModelModality,
  LocalModelTask,
  CachedModelInfo,
  CachedModelVariant,
};

export type LocalModelStatus = 'idle' | 'loading' | 'ready' | 'generating' | 'error';

export interface LocalModelSnapshot {
  status: LocalModelStatus;
  modelId: string;
  modality: LocalModelModality;
  task: LocalModelTask;
  device: 'webgpu' | 'wasm' | null;
  dtype: string | null;
  cpuThreads?: number;
  memoryMb?: number;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  activeFile: string;
  statusMessage: string;
  fromCache?: boolean;
  error: string | null;
}

export interface PyTorchHealth {
  ok: boolean;
  model?: string;
  device?: string;
  via?: 'direct' | 'proxy';
  error?: string;
}

type Listener = (snap: LocalModelSnapshot) => void;

interface PendingGeneration {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
  onToken?: (token: string, accumulated: string) => void;
}

let worker: Worker | null = null;
let initWaiters: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];
const pendingGenerations = new Map<string, PendingGeneration>();
let reqSeq = 0;

let isLicenseValidFn: () => boolean = () => false;

export function setLocalAiLicenseChecker(fn: () => boolean): void {
  isLicenseValidFn = fn;
}

export function isLocalAiLicensed(): boolean {
  try {
    return Boolean(isLicenseValidFn());
  } catch {
    return false;
  }
}

function assertLicensed(): void {
  if (!isLocalAiLicensed()) {
    throw new Error('A valid Patreon license is required to download or run Local AI models.');
  }
}

let snapshot: LocalModelSnapshot = {
  status: 'idle',
  modelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
  modality: 'text',
  task: 'text-generation',
  device: null,
  dtype: null,
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  activeFile: '',
  statusMessage: 'Not loaded yet (weights cache once per model ID & quantization)',
  error: null,
};

const listeners = new Set<Listener>();

function emit(patch: Partial<LocalModelSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((fn) => fn(snapshot));
}

function rejectAllWaiters(err: Error) {
  const waiters = initWaiters;
  initWaiters = [];
  waiters.forEach((w) => w.reject(err));

  pendingGenerations.forEach((p) => p.reject(err));
  pendingGenerations.clear();
}

function ensureWorker(): Worker {
  if (worker) return worker;
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are unavailable in this browser.');
  }
  const instance = new Worker(new URL('../workers/localLlm.worker.ts', import.meta.url), {
    type: 'module',
  });

  instance.onmessage = (event: MessageEvent) => {
    const msg = event.data as {
      type?: string;
      requestId?: string;
      modelId?: string;
      modality?: LocalModelModality;
      task?: LocalModelTask;
      device?: 'webgpu' | 'wasm';
      dtype?: string;
      cpuThreads?: number;
      memoryMb?: number;
      progress?: number;
      loadedBytes?: number;
      totalBytes?: number;
      activeFile?: string;
      statusMessage?: string;
      message?: string;
      token?: string;
      accumulated?: string;
      text?: string;
      fromCache?: boolean;
    };

    if (!msg?.type) return;

    if (msg.type === 'progress') {
      emit({
        status: 'loading',
        modelId: msg.modelId ?? snapshot.modelId,
        modality: msg.modality ?? snapshot.modality,
        task: msg.task ?? snapshot.task,
        device: msg.device ?? snapshot.device,
        dtype: msg.dtype ?? snapshot.dtype,
        cpuThreads: typeof msg.cpuThreads === 'number' ? msg.cpuThreads : snapshot.cpuThreads,
        memoryMb: typeof msg.memoryMb === 'number' ? msg.memoryMb : snapshot.memoryMb,
        progress: typeof msg.progress === 'number' ? msg.progress : snapshot.progress,
        loadedBytes: typeof msg.loadedBytes === 'number' ? msg.loadedBytes : snapshot.loadedBytes,
        totalBytes: typeof msg.totalBytes === 'number' ? msg.totalBytes : snapshot.totalBytes,
        activeFile: msg.activeFile ?? snapshot.activeFile,
        statusMessage: msg.statusMessage ?? snapshot.statusMessage,
        error: null,
      });
    } else if (msg.type === 'ready') {
      void requestPersistentStorage();
      emit({
        status: pendingGenerations.size > 0 ? 'generating' : 'ready',
        modelId: msg.modelId ?? snapshot.modelId,
        modality: msg.modality ?? snapshot.modality,
        task: msg.task ?? snapshot.task,
        device: msg.device ?? snapshot.device,
        dtype: msg.dtype ?? snapshot.dtype,
        fromCache: Boolean(msg.fromCache),
        cpuThreads: typeof msg.cpuThreads === 'number' ? msg.cpuThreads : snapshot.cpuThreads,
        memoryMb: typeof msg.memoryMb === 'number' ? msg.memoryMb : snapshot.memoryMb,
        progress: 100,
        statusMessage: pendingGenerations.size > 0 ? 'Generating reply on-device...' : msg.message || 'Ready on-device in browser',
        error: null,
      });
      const waiters = initWaiters;
      initWaiters = [];
      waiters.forEach((w) => w.resolve());
    } else if (msg.type === 'token' && msg.requestId) {
      const pending = pendingGenerations.get(msg.requestId);
      pending?.onToken?.(msg.token || '', msg.accumulated || '');
    } else if (msg.type === 'result' && msg.requestId) {
      const pending = pendingGenerations.get(msg.requestId);
      pendingGenerations.delete(msg.requestId);
      const devLabel = snapshot.device === 'webgpu' ? 'GPU (WebGPU)' : 'CPU (WASM)';
      emit({
        status: 'ready',
        memoryMb: typeof msg.memoryMb === 'number' ? msg.memoryMb : snapshot.memoryMb,
        statusMessage: `Ready on-device (${resolveModelPreset(snapshot.modelId).label} · ${devLabel})`,
      });
      pending?.resolve(msg.text || '');
    } else if (msg.type === 'unloaded') {
      emit({
        status: 'idle',
        progress: 0,
        loadedBytes: 0,
        totalBytes: 0,
        memoryMb: undefined,
        activeFile: '',
        device: null,
        dtype: null,
        statusMessage: 'Model unloaded from memory (weights remain cached for quick reload)',
        error: null,
      });
    } else if (msg.type === 'error') {
      const err = new Error(msg.message || 'Local Hugging Face model error');
      if (msg.requestId && pendingGenerations.has(msg.requestId)) {
        const pending = pendingGenerations.get(msg.requestId)!;
        pendingGenerations.delete(msg.requestId);
        emit({
          status: snapshot.progress === 100 ? 'ready' : 'error',
          error: err.message,
          statusMessage: snapshot.progress === 100 ? snapshot.statusMessage : 'Load failed',
        });
        pending.reject(err);
      } else {
        emit({
          status: 'error',
          progress: 0,
          statusMessage: 'Load failed',
          error: err.message,
        });
        rejectAllWaiters(err);
      }
    }
  };

  instance.onerror = (ev) => {
    const err = new Error(ev.message || 'Local model Web Worker crashed or ran out of memory.');
    emit({
      status: 'error',
      progress: 0,
      statusMessage: 'Worker interrupted',
      error: err.message,
    });
    rejectAllWaiters(err);
    worker = null;
  };

  worker = instance;
  return instance;
}

export function getLocalModelSnapshot(): LocalModelSnapshot {
  return snapshot;
}

export function subscribeLocalModel(fn: Listener): () => void {
  listeners.add(fn);
  fn(snapshot);
  return () => listeners.delete(fn);
}

function matchesRequestedDevice(
  current: 'webgpu' | 'wasm' | null,
  preferred: LocalComputeDevice,
): boolean {
  if (preferred === 'wasm') return current === 'wasm';
  if (preferred === 'webgpu') return current === 'webgpu';
  return current !== null;
}

export function isOfflineBlocked(offlineOnly = false): boolean {
  if (offlineOnly) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

export async function getCachedLocalModelIds(): Promise<string[]> {
  const knownIds = LOCAL_HF_PRESETS.map((p) => p.id);
  const map = await inspectCachedModels(knownIds);
  const out = new Set<string>();
  for (const info of Object.values(map)) {
    if (info.cached) out.add(info.modelId);
  }
  return Array.from(out);
}

export async function isModelCachedInBrowser(modelId: string): Promise<boolean> {
  const preset = resolveModelPreset(modelId);
  const info = await inspectSingleCachedModel(preset.id);
  return info.cached;
}

export async function initLocalModel(
  modelId = snapshot.modelId,
  dtype = 'auto',
  device: LocalComputeDevice = 'auto',
  offlineOnly = false,
  maxThreads?: number,
): Promise<void> {
  assertLicensed();
  const preset = resolveModelPreset(modelId);
  if (
    (snapshot.status === 'ready' || snapshot.status === 'generating') &&
    snapshot.modelId === preset.id &&
    matchesRequestedDevice(snapshot.device, device)
  ) {
    return;
  }
  if (snapshot.status === 'loading' && snapshot.modelId === preset.id && matchesRequestedDevice(snapshot.device, device)) {
    return new Promise((resolve, reject) => initWaiters.push({ resolve, reject }));
  }

  void requestPersistentStorage();
  const cachedInfo = await inspectSingleCachedModel(preset.id);
  const blocked = isOfflineBlocked(offlineOnly);
  if (blocked && !cachedInfo.cached) {
    const msg = `${preset.label} is not cached in this browser yet and offline mode is active. Go online briefly and disable Offline-Only Mode to cache it once.`;
    emit({
      status: 'error',
      modelId: preset.id,
      modality: preset.modality,
      task: preset.task,
      progress: 0,
      statusMessage: 'Not cached locally (offline)',
      error: msg,
    });
    throw new Error(msg);
  }

  const w = ensureWorker();
  const deviceText = device === 'wasm' ? 'on-device CPU (WASM)' : device === 'webgpu' ? 'WebGPU' : 'on-device runtime';
  emit({
    status: 'loading',
    modelId: preset.id,
    modality: preset.modality,
    task: preset.task,
    progress: 1,
    loadedBytes: 0,
    totalBytes: 0,
    activeFile: '',
    statusMessage: cachedInfo.cached
      ? `Loading cached ${preset.label} on ${deviceText}...`
      : `Starting ${preset.label} on ${deviceText}...`,
    error: null,
  });

  return new Promise((resolve, reject) => {
    initWaiters.push({ resolve, reject });
    w.postMessage({ type: 'init', modelId: preset.id, dtype, device, offlineOnly: blocked, maxThreads });
  });
}

export function unloadLocalModel(): void {
  if (!worker) {
    emit({
      status: 'idle',
      progress: 0,
      loadedBytes: 0,
      totalBytes: 0,
      activeFile: '',
      statusMessage: 'Model not loaded',
      error: null,
    });
    return;
  }
  const current = worker;
  worker = null;
  current.terminate();
  rejectAllWaiters(new Error('Model unloaded by user.'));
  emit({
    status: 'idle',
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    activeFile: '',
    device: null,
    dtype: null,
    statusMessage: 'Model worker terminated and memory released.',
    error: null,
  });
}

export async function clearLocalModelCache(): Promise<boolean> {
  return clearAllLocalModelCaches();
}

export async function getBrowserStorageEstimate(): Promise<{ usageMb: number; quotaMb: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    const usageMb = typeof est.usage === 'number' ? est.usage / (1024 * 1024) : 0;
    const quotaMb = typeof est.quota === 'number' ? est.quota / (1024 * 1024) : 0;
    return { usageMb: Number(usageMb.toFixed(1)), quotaMb: Number(quotaMb.toFixed(0)) };
  } catch {
    return null;
  }
}

export function stopLocalGeneration(): void {
  if (!worker) return;
  const current = worker;
  worker = null;
  current.terminate();
  const err = new Error('Generation stopped by user.');
  err.name = 'AbortError';
  rejectAllWaiters(err);
  emit({
    status: 'idle',
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    activeFile: '',
    device: null,
    dtype: null,
    statusMessage: 'Stopped. Weights stay cached locally for fast reload.',
    error: null,
  });
}

export async function generateLocalReply(
  prompt: string,
  systemInstruction = 'You are a concise, accurate tutor. Keep explanations clear, structured, and exam-focused.',
  modelId = snapshot.modelId,
  maxNewTokens = 160,
  onToken?: (token: string, accumulated: string) => void,
  temperature = 0,
  device: LocalComputeDevice = 'auto',
  offlineOnly = false,
  _profileSummary?: string,
): Promise<string> {
  assertLicensed();
  const preset = resolveModelPreset(modelId);
  const blocked = isOfflineBlocked(offlineOnly);
  const isAlreadyLoaded =
    snapshot.modelId === preset.id &&
    snapshot.status === 'ready' &&
    matchesRequestedDevice(snapshot.device, device);

  if (blocked && !isAlreadyLoaded) {
    const cached = await isModelCachedInBrowser(preset.id);
    if (!cached) {
      const msg = `${preset.label} is not downloaded yet and the browser is offline (or Offline-Only Mode is active). Reconnect briefly and download the model once.`;
      emit({
        status: 'error',
        modelId: preset.id,
        modality: 'text',
        task: preset.task,
        progress: 0,
        statusMessage: 'Model not cached locally',
        error: msg,
      });
      throw new Error(msg);
    }
  }

  const w = ensureWorker();
  const requestId = `gen-${Date.now()}-${++reqSeq}`;

  emit({
    status: isAlreadyLoaded ? 'generating' : 'loading',
    modelId: preset.id,
    task: preset.task,
    error: null,
  });

  return new Promise<string>((resolve, reject) => {
    pendingGenerations.set(requestId, { resolve, reject, onToken });
    w.postMessage({
      type: 'generate',
      requestId,
      modelId: preset.id,
      device,
      prompt,
      systemInstruction,
      maxNewTokens,
      temperature,
      offlineOnly: blocked,
    });
  });
}

export async function generateLocalChat(opts: {
  messages: ChatTurn[];
  systemInstruction?: string;
  modelId?: string;
  device?: LocalComputeDevice;
  maxNewTokens?: number;
  temperature?: number;
  offlineOnly?: boolean;
  profileSummary?: string;
  onToken?: (token: string, accumulated: string) => void;
}): Promise<string> {
  assertLicensed();
  const modelId = opts.modelId || snapshot.modelId;
  const device = opts.device || 'auto';
  const preset = resolveModelPreset(modelId);
  const blocked = isOfflineBlocked(Boolean(opts.offlineOnly));
  const lastUser = [...opts.messages].reverse().find((m) => m.role === 'user')?.content || '';
  const isAlreadyLoaded =
    snapshot.modelId === preset.id &&
    snapshot.status === 'ready' &&
    matchesRequestedDevice(snapshot.device, device);

  if (blocked && !isAlreadyLoaded) {
    const cached = await isModelCachedInBrowser(preset.id);
    if (!cached) {
      const msg = `${preset.label} is not downloaded yet and the browser is offline (or Offline-Only Mode is active). Go online briefly, disable Offline-Only Mode, and click Load Text once.`;
      emit({
        status: 'error',
        modelId: preset.id,
        modality: 'text',
        task: preset.task,
        progress: 0,
        statusMessage: 'Model not cached locally',
        error: msg,
      });
      throw new Error(msg);
    }
  }

  const w = ensureWorker();
  const requestId = `chat-${Date.now()}-${++reqSeq}`;

  emit({
    status: isAlreadyLoaded ? 'generating' : 'loading',
    modelId: preset.id,
    task: preset.task,
    error: null,
  });

  return new Promise<string>((resolve, reject) => {
    pendingGenerations.set(requestId, { resolve, reject, onToken: opts.onToken });
    w.postMessage({
      type: 'generate',
      requestId,
      modelId: preset.id,
      device,
      prompt: lastUser,
      messages: opts.messages.slice(-14),
      systemInstruction:
        opts.systemInstruction ||
        'You are a concise, accurate tutor. Keep explanations clear, structured, and exam-focused.',
      maxNewTokens: opts.maxNewTokens ?? 256,
      temperature: opts.temperature ?? 0.3,
      offlineOnly: blocked,
    });
  });
}

export async function runLocalVision(opts: {
  images: string[];
  prompt: string;
  taskPrompt?: string;
  modelId?: string;
  device?: LocalComputeDevice;
  maxNewTokens?: number;
  offlineOnly?: boolean;
  profileSummary?: string;
  onToken?: (token: string, accumulated: string) => void;
}): Promise<string> {
  assertLicensed();
  const rawId = opts.modelId || 'onnx-community/Florence-2-base-ft';
  const modelId = /^onnx-community\/smolvlm/i.test(rawId.trim())
    ? 'onnx-community/Florence-2-base-ft'
    : rawId.trim();
  const device = opts.device || 'auto';
  const preset = resolveModelPreset(modelId);
  const blocked = isOfflineBlocked(Boolean(opts.offlineOnly));
  const isAlreadyLoaded =
    snapshot.modelId === preset.id &&
    snapshot.status === 'ready' &&
    matchesRequestedDevice(snapshot.device, device);

  if (blocked && !isAlreadyLoaded) {
    const cached = await isModelCachedInBrowser(preset.id);
    if (!cached) {
      const msg = `${preset.label} is not downloaded yet and the browser is offline (or Offline-Only Mode is active). Go online briefly, disable Offline-Only Mode, and click Load Vision once.`;
      emit({
        status: 'error',
        modelId: preset.id,
        modality: 'vision',
        task: preset.task,
        progress: 0,
        statusMessage: 'Vision model not cached locally',
        error: msg,
      });
      throw new Error(msg);
    }
  }

  const w = ensureWorker();
  const requestId = `vis-${Date.now()}-${++reqSeq}`;

  emit({
    status: isAlreadyLoaded ? 'generating' : 'loading',
    modelId: preset.id,
    modality: 'vision',
    task: preset.task,
    error: null,
  });

  return new Promise<string>((resolve, reject) => {
    pendingGenerations.set(requestId, { resolve, reject, onToken: opts.onToken });
    w.postMessage({
      type: 'vision',
      requestId,
      modelId: preset.id,
      device,
      images: opts.images,
      prompt: opts.prompt,
      taskPrompt: opts.taskPrompt,
      maxNewTokens: opts.maxNewTokens ?? 256,
      offlineOnly: blocked,
    });
  });
}

export async function checkPyTorchServerHealth(serverUrl: string): Promise<PyTorchHealth> {
  const cleanUrl = (serverUrl || 'http://localhost:8008').trim().replace(/\/+$/, '');
  if (!cleanUrl) return { ok: false, error: 'Enter a server URL first.' };

  // When hosted remotely and pointing at localhost, reach the user's machine directly first
  const shouldTryDirect =
    isLoopbackUrl(cleanUrl) &&
    typeof window !== 'undefined' &&
    !isLoopbackUrl(window.location.origin);
  if (shouldTryDirect) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3000);
      const direct = await fetch(`${cleanUrl}/health`, { signal: controller.signal });
      window.clearTimeout(timer);
      if (direct.ok) {
        const data = (await direct.json()) as { ok?: boolean; model?: string; device?: string };
        return { ok: true, model: data.model, device: data.device, via: 'direct' };
      }
    } catch {
      // Fall through to backend proxy check
    }
  }

  try {
    const res = await fetch('/api/ai/local-pytorch/health', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverUrl: cleanUrl }),
    });
    const data = (await res.json()) as PyTorchHealth;
    if (res.ok && data.ok) {
      return { ok: true, model: data.model, device: data.device, via: 'proxy' };
    }
    return { ok: false, error: data.error || 'Server offline or unreachable.' };
  } catch {
    return { ok: false, error: 'Could not reach PyTorch health check endpoint.' };
  }
}

export async function queryPyTorchServer(
  serverUrl: string,
  prompt: string,
  systemPrompt?: string,
  maxNewTokens = 256,
): Promise<{ text: string; model?: string }> {
  assertLicensed();
  const cleanUrl = (serverUrl || 'http://localhost:8008').trim().replace(/\/+$/, '');
  const sys =
    systemPrompt ||
    'You are Scholar LLM, a concise and accurate all-boards study tutor inside Scholar OS.';

  const shouldTryDirect =
    isLoopbackUrl(cleanUrl) &&
    typeof window !== 'undefined' &&
    !isLoopbackUrl(window.location.origin);
  if (shouldTryDirect) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 40000);
      const direct = await fetch(`${cleanUrl}/generate`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          system_prompt: sys,
          max_new_tokens: maxNewTokens,
        }),
      });
      window.clearTimeout(timer);
      if (direct.ok) {
        const data = (await direct.json()) as { text?: string; model?: string };
        return { text: data.text || '', model: data.model || 'local-pytorch' };
      }
    } catch {
      // Fall through to server proxy
    }
  }

  const res = await fetch('/api/ai/local-pytorch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serverUrl: cleanUrl, prompt, systemPrompt: sys, maxNewTokens }),
  });
  const data = (await res.json()) as { text?: string; model?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Custom PyTorch inference server unreachable');
  }
  return { text: data.text || '', model: data.model };
}

export type CloudProviderId = 'gemini' | 'groq' | 'claude' | 'openrouter' | 'openai-compat';

export interface CloudAttachment {
  mimeType: string;
  base64: string;
  name?: string;
}

export interface AiProviderStatus {
  gemini: boolean;
  groq: boolean;
  claude: boolean;
  openrouter: boolean;
  openaiCompat: boolean;
  models: {
    gemini: string[];
    groq: string[];
    claude: string[];
    openrouter: string[];
    'openai-compat': string[];
  };
}

export const DEFAULT_PROVIDER_MODELS: AiProviderStatus['models'] = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
  groq: [
    'llama-3.3-70b-versatile',
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'llama-3.1-8b-instant',
    'qwen/qwen3-32b',
  ],
  claude: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
  openrouter: [
    'google/gemini-helium',
    'anthropic/claude-haiku-5.5',
    'nvidia/nemotron-3.5-lightning:free',
  ],
  'openai-compat': ['gpt-4o-mini', 'gpt-4o'],
};

export async function fetchAiProviderStatus(offlineOnly = false): Promise<AiProviderStatus> {
  if (isOfflineBlocked(offlineOnly)) {
    return {
      gemini: false,
      groq: false,
      claude: false,
      openrouter: false,
      openaiCompat: false,
      models: DEFAULT_PROVIDER_MODELS,
    };
  }
  try {
    const res = await fetch('/api/ai/providers');
    if (!res.ok) throw new Error('Provider status unavailable');
    const data = (await res.json()) as Partial<AiProviderStatus>;
    return {
      gemini: Boolean(data.gemini),
      groq: Boolean(data.groq),
      claude: Boolean(data.claude),
      openrouter: Boolean(data.openrouter),
      openaiCompat: Boolean(data.openaiCompat),
      models: {
        gemini: Array.isArray(data.models?.gemini) && data.models.gemini.length > 0 ? data.models.gemini : DEFAULT_PROVIDER_MODELS.gemini,
        groq: Array.isArray(data.models?.groq) && data.models.groq.length > 0 ? data.models.groq : DEFAULT_PROVIDER_MODELS.groq,
        claude: Array.isArray(data.models?.claude) && data.models.claude.length > 0 ? data.models.claude : DEFAULT_PROVIDER_MODELS.claude,
        openrouter:
          Array.isArray(data.models?.openrouter) && data.models.openrouter.length > 0
            ? data.models.openrouter
            : DEFAULT_PROVIDER_MODELS.openrouter,
        'openai-compat':
          Array.isArray(data.models?.['openai-compat']) && data.models['openai-compat'].length > 0
            ? data.models['openai-compat']
            : DEFAULT_PROVIDER_MODELS['openai-compat'],
      },
    };
  } catch {
    return {
      gemini: false,
      groq: false,
      claude: false,
      openrouter: false,
      openaiCompat: false,
      models: DEFAULT_PROVIDER_MODELS,
    };
  }
}

export async function queryCloudProvider(params: {
  provider: CloudProviderId | 'auto';
  model?: string;
  prompt?: string;
  messages?: ChatTurn[];
  attachments?: CloudAttachment[];
  systemInstruction?: string;
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; provider: CloudProviderId; model: string }> {
  assertLicensed();
  if (isOfflineBlocked(false)) {
    throw new Error('Browser is offline. Switch to a local on-device model or reconnect.');
  }
  const { signal, ...payload } = params;
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    text?: string;
    provider?: CloudProviderId;
    model?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Selected AI provider request failed.');
  }
  return {
    text: data.text || '',
    provider: data.provider || (params.provider === 'auto' ? 'gemini' : params.provider),
    model: data.model || params.model || '',
  };
}

export function formatProviderLabel(provider: CloudProviderId, model?: string): string {
  const base =
    provider === 'groq'
      ? 'Groq'
      : provider === 'claude'
      ? 'Claude'
      : provider === 'openrouter'
      ? 'OpenRouter'
      : provider === 'openai-compat'
      ? 'OpenAI-Compat'
      : 'Gemini';
  return model ? `${base} (${model})` : base;
}

export interface UnifiedTextOptions {
  state: Pick<ScholarState, 'aiEngine' | 'localHfModelId' | 'pytorchServerUrl'> &
    Partial<
      Pick<
        ScholarState,
        'geminiModel' | 'groqModel' | 'claudeModel' | 'openrouterModel' | 'openaiCompatModel' | 'localHfDevice' | 'offlineOnlyMode'
      >
    >;
  prompt: string;
  systemInstruction?: string;
  profileSummary?: string;
  maxNewTokens?: number;
  cloudRequest?: () => Promise<{ text: string; sources?: Array<{ uri: string; title?: string }> }>;
}

export async function runUnifiedText(
  opts: UnifiedTextOptions,
): Promise<{ text: string; engine: string; sources?: Array<{ uri: string; title?: string }> }> {
  assertLicensed();
  const { state, prompt, systemInstruction, profileSummary, maxNewTokens = 260, cloudRequest } = opts;
  const engine = state.aiEngine;
  const localDevice = state.localHfDevice ?? 'auto';
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const offlineBlocked = Boolean(state.offlineOnlyMode) || !isOnline;

  if (offlineBlocked || engine === 'local-hf') {
    const text = await generateLocalReply(
      prompt,
      systemInstruction,
      state.localHfModelId,
      maxNewTokens,
      undefined,
      0,
      localDevice,
      offlineBlocked,
      profileSummary,
    );
    return {
      text,
      engine: `${offlineBlocked ? 'Local Offline' : 'Local HF'} (${resolveModelPreset(state.localHfModelId).label})`,
    };
  }

  if (engine === 'pytorch-server') {
    const res = await queryPyTorchServer(state.pytorchServerUrl, prompt, systemInstruction, maxNewTokens);
    return { text: res.text, engine: `PyTorch (${res.model || 'local'})` };
  }

  if (engine === 'groq' || engine === 'claude' || engine === 'openrouter' || engine === 'openai-compat') {
    const model =
      engine === 'groq'
        ? state.groqModel
        : engine === 'claude'
        ? state.claudeModel
        : engine === 'openrouter'
        ? state.openrouterModel
        : state.openaiCompatModel;
    const res = await queryCloudProvider({
      provider: engine,
      model,
      prompt,
      systemInstruction,
      maxTokens: Math.max(maxNewTokens, 512),
    });
    return { text: res.text, engine: formatProviderLabel(res.provider, res.model) };
  }

  if (engine === 'cloud-gemini') {
    if (cloudRequest) {
      const res = await cloudRequest();
      return { text: res.text, engine: formatProviderLabel('gemini', state.geminiModel), sources: res.sources };
    }
    const res = await queryCloudProvider({
      provider: 'gemini',
      model: state.geminiModel,
      prompt,
      systemInstruction,
      maxTokens: Math.max(maxNewTokens, 512),
    });
    return { text: res.text, engine: formatProviderLabel(res.provider, res.model) };
  }

  // Auto mode: prefer configured cloud endpoint (Gemini -> Groq -> Claude), fall back to loaded Local HF
  if (isOnline) {
    try {
      if (cloudRequest) {
        const res = await cloudRequest();
        return { text: res.text, engine: 'Cloud Tutor', sources: res.sources };
      }
      const res = await queryCloudProvider({
        provider: 'auto',
        prompt,
        systemInstruction,
        maxTokens: Math.max(maxNewTokens, 512),
      });
      return { text: res.text, engine: formatProviderLabel(res.provider, res.model) };
    } catch (cloudErr) {
      // If specialized Gemini route failed, try multi-provider /api/ai/chat auto fallback
      if (cloudRequest) {
        try {
          const fallback = await queryCloudProvider({
            provider: 'auto',
            prompt,
            systemInstruction,
            maxTokens: Math.max(maxNewTokens, 512),
          });
          return { text: fallback.text, engine: formatProviderLabel(fallback.provider, fallback.model) };
        } catch {
          // continue to local HF fallback check
        }
      }
      if (snapshot.status === 'ready') {
        const text = await generateLocalReply(prompt, systemInstruction, snapshot.modelId, maxNewTokens);
        return { text, engine: `Local HF Fallback (${resolveModelPreset(snapshot.modelId).label})` };
      }
      const msg = cloudErr instanceof Error ? cloudErr.message : 'Cloud tutor unavailable';
      throw new Error(
        `${msg} — Select another configured AI provider or load a Local HF model in Settings.`,
      );
    }
  }

  // Offline auto mode -> run in-browser local HF model
  const text = await generateLocalReply(
    prompt,
    systemInstruction,
    state.localHfModelId,
    maxNewTokens,
    undefined,
    0,
    localDevice,
  );
  return { text, engine: `Local HF Offline (${resolveModelPreset(state.localHfModelId).label})` };
}

export interface UnifiedJsonOptions<T> {
  state: Pick<ScholarState, 'aiEngine' | 'localHfModelId' | 'pytorchServerUrl'> &
    Partial<
      Pick<
        ScholarState,
        'geminiModel' | 'groqModel' | 'claudeModel' | 'openrouterModel' | 'openaiCompatModel' | 'localHfDevice' | 'offlineOnlyMode'
      >
    >;
  prompt: string;
  systemInstruction?: string;
  profileSummary?: string;
  maxNewTokens?: number;
  cloudRequest: () => Promise<T>;
  parseFallback: (rawText: string) => T;
}

export async function runUnifiedJson<T>(
  opts: UnifiedJsonOptions<T>,
): Promise<{ data: T; engine: string }> {
  assertLicensed();
  const { state, prompt, systemInstruction, profileSummary, maxNewTokens = 320, cloudRequest, parseFallback } = opts;
  const engine = state.aiEngine;
  const localDevice = state.localHfDevice ?? 'auto';
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const offlineBlocked = Boolean(state.offlineOnlyMode) || !isOnline;

  const runLocal = async (mode: 'local-hf' | 'pytorch-server') => {
    const raw =
      mode === 'local-hf'
        ? await generateLocalReply(
            prompt,
            systemInstruction,
            state.localHfModelId,
            maxNewTokens,
            undefined,
            0,
            localDevice,
            offlineBlocked,
            profileSummary,
          )
        : (await queryPyTorchServer(state.pytorchServerUrl, prompt, systemInstruction, maxNewTokens)).text;
    const parsed = extractJsonObject<T>(raw);
    const label =
      mode === 'local-hf'
        ? `Local HF (${resolveModelPreset(state.localHfModelId).label})`
        : 'PyTorch Server';
    return { data: parsed ?? parseFallback(raw), engine: label };
  };

  const runExternalCloudJson = async (provider: CloudProviderId | 'auto', model?: string) => {
    const res = await queryCloudProvider({
      provider,
      model,
      prompt: `${prompt}\n\nReturn ONLY a single valid JSON object with no markdown fences or extra prose.`,
      systemInstruction,
      maxTokens: Math.max(maxNewTokens, 1024),
      jsonMode: true,
    });
    const parsed = extractJsonObject<T>(res.text);
    return {
      data: parsed ?? parseFallback(res.text),
      engine: formatProviderLabel(res.provider, res.model),
    };
  };

  if (offlineBlocked || engine === 'local-hf') return runLocal('local-hf');
  if (engine === 'pytorch-server') return runLocal('pytorch-server');
  if (engine === 'groq') return runExternalCloudJson('groq', state.groqModel);
  if (engine === 'claude') return runExternalCloudJson('claude', state.claudeModel);
  if (engine === 'openrouter') return runExternalCloudJson('openrouter', state.openrouterModel);
  if (engine === 'openai-compat') return runExternalCloudJson('openai-compat', state.openaiCompatModel);
  if (engine === 'cloud-gemini') {
    return { data: await cloudRequest(), engine: formatProviderLabel('gemini', state.geminiModel) };
  }

  if (isOnline) {
    try {
      return { data: await cloudRequest(), engine: 'Cloud Tutor' };
    } catch (cloudErr) {
      try {
        return await runExternalCloudJson('auto');
      } catch {
        // continue to local HF fallback
      }
      if (snapshot.status === 'ready') {
        return runLocal('local-hf');
      }
      const msg = cloudErr instanceof Error ? cloudErr.message : 'Cloud request failed';
      throw new Error(
        `${msg} — Select a configured AI provider or load a Local HF model in Settings.`,
      );
    }
  }

  return runLocal('local-hf');
}

/**
 * Export user syllabus, flashcards, notes & mistakes as ChatML JSONL
 * ready for PyTorch PEFT LoRA fine-tuning in ml/train_scholar_llm.py or Google Colab.
 */
export function exportWorkspaceTrainingJsonl(state: ScholarState): string {
  const lines: string[] = [];
  const sys =
    'You are Scholar LLM, a concise and accurate study tutor trained on the student workspace notes, flashcards, and syllabus objectives inside Scholar OS.';

  for (const card of state.flashcards) {
    lines.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `[${card.subject} · ${card.topic}] ${card.front}` },
          { role: 'assistant', content: card.back },
        ],
      }),
    );
  }

  for (const m of state.mistakes) {
    lines.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `How do I avoid losing marks on ${m.subject} (${m.topic}): ${m.question}` },
          { role: 'assistant', content: `Common Trap: ${m.reason}\nMark-Scheme Fix Rule: ${m.fixRule}` },
        ],
      }),
    );
  }

  for (const n of state.notes) {
    if (!n.content.trim()) continue;
    lines.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `Summarize ${n.subject} topic "${n.topic}": ${n.title}` },
          { role: 'assistant', content: n.summary?.trim() || n.content.trim() },
        ],
      }),
    );
  }

  for (const t of state.syllabus) {
    lines.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `List the syllabus objectives for ${t.code} ${t.title} (${t.subject}).` },
          { role: 'assistant', content: `${t.paperFocus} objectives:\n- ${t.subtopics.join('\n- ')}` },
        ],
      }),
    );
  }

  return lines.join('\n') + '\n';
}
