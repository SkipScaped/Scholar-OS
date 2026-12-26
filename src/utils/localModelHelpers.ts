export type LocalComputeDevice = 'auto' | 'wasm' | 'webgpu';

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type LocalModelModality = 'text' | 'vision';
export type LocalModelTask = 'text-generation' | 'text2text-generation' | 'image-text-to-text';
export type LocalModelArchitecture = 'seq2seq' | 'causal' | 'smolvlm' | 'florence2';

export interface LocalHfModelPreset {
  id: string;
  label: string;
  modality: LocalModelModality;
  architecture: LocalModelArchitecture;
  task: LocalModelTask;
  sizeLabel: string;
  summary: string;
  wasmDtype: 'q8' | 'int8' | 'q4' | 'q4f16' | 'fp32';
  webgpuDtype: 'q4f16' | 'q4' | 'q8' | 'fp16';
  recommended?: boolean;
  chatRecommended?: boolean;
  visionRecommended?: boolean;
}

export const LOCAL_HF_PRESETS: LocalHfModelPreset[] = [
  {
    id: 'Xenova/LaMini-Flan-T5-77M',
    label: 'LaMini-Flan-T5 77M',
    modality: 'text',
    architecture: 'seq2seq',
    task: 'text2text-generation',
    sizeLabel: '~95 MB (CPU/WASM)',
    summary: 'Lightest & fastest instruction model on CPU/laptops without WebGPU. Ideal for quick summaries and definitions.',
    wasmDtype: 'q8',
    webgpuDtype: 'q8',
    recommended: true,
  },
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~390 MB (q4 CPU/GPU)',
    summary: 'Strongest compact chat model for multi-turn all-boards tutoring, math reasoning, and pseudocode on CPU (WASM) or WebGPU.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    chatRecommended: true,
  },
  {
    id: 'onnx-community/Qwen2.5-1.5B-Instruct',
    label: 'Qwen2.5 1.5B Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~1.1 GB (q4 GPU/CPU)',
    summary: 'Deep reasoning chat model for A Level, IB, and university derivations, proofs, and essay feedback on 8+ GB RAM devices.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Llama-3.2-1B-Instruct-q4f16',
    label: 'Llama 3.2 1B Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~900 MB (q4f16 WebGPU)',
    summary: 'High-speed workstation-class instruction model tuned for WebGPU laptops and desktops with ample VRAM.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/SmolLM2-135M-Instruct-ONNX',
    label: 'SmolLM2 135M Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~117 MB GPU / ~136 MB CPU',
    summary: 'ChatML instruction model by Hugging Face TB. Fast on WebGPU with streaming tokens and strong formatting.',
    wasmDtype: 'q8',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/SmolLM2-360M-Instruct-ONNX',
    label: 'SmolLM2 360M Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~272 MB GPU / ~363 MB CPU',
    summary: 'Higher accuracy for longer explanations, worked math steps, and structured study JSON across any curriculum.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/gemma-3-1b-it-ONNX',
    label: 'Gemma 3 1B Instruct',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~730 MB GPU / ~820 MB CPU',
    summary: 'Google Gemma 3 compact instruction model for sharp tutoring, writing clarity, and structured study notes offline.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Qwen2.5-Coder-1.5B-Instruct',
    label: 'Qwen2.5 Coder 1.5B',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~1.25 GB GPU / ~1.78 GB CPU',
    summary: 'Dedicated coding & algorithms model for Python, Rust, JavaScript, pseudocode, and debugging offline.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/DeepSeek-R1-Distill-Qwen-1.5B-ONNX',
    label: 'DeepSeek-R1 Distill 1.5B',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~1.28 GB GPU / ~1.83 GB CPU',
    summary: 'Large chain-of-thought reasoning model tuned for step-by-step math proofs, physics derivations, and logic puzzles.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Phi-3.5-mini-instruct-onnx-web',
    label: 'Phi-3.5 Mini (3.8B)',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~2.16 GB (q4f16 WebGPU)',
    summary: 'Large Microsoft 3.8B reasoning model for university-level essays, STEM proofs, and deep problem solving. Best on 16+ GB RAM.',
    wasmDtype: 'q4f16',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Qwen2.5-Coder-3B-Instruct',
    label: 'Qwen2.5 Coder 3B (Large)',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~2.21 GB GPU / ~2.97 GB CPU',
    summary: 'Heavyweight 3B coding model for complex software engineering, Rust/C++ architecture, and full project reviews offline.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Llama-3.2-3B-Instruct-ONNX',
    label: 'Llama 3.2 3B Instruct (Large)',
    modality: 'text',
    architecture: 'causal',
    task: 'text-generation',
    sizeLabel: '~2.24 GB GPU / ~3.17 GB CPU',
    summary: 'Flagship 3B offline workstation model for long-form tutoring, humanities essays, and multi-subject synthesis.',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
  },
  {
    id: 'onnx-community/Florence-2-base-ft',
    label: 'Florence-2 Base (OCR)',
    modality: 'vision',
    architecture: 'florence2',
    task: 'image-text-to-text',
    sizeLabel: '~280 MB (OCR & Caption)',
    summary: 'Recommended on-device Microsoft vision model for fast OCR text extraction, equation reading, and detailed diagram captions privately.',
    wasmDtype: 'q4',
    webgpuDtype: 'fp16',
    visionRecommended: true,
  },
  {
    id: 'onnx-community/Florence-2-large-ft',
    label: 'Florence-2 Large (OCR)',
    modality: 'vision',
    architecture: 'florence2',
    task: 'image-text-to-text',
    sizeLabel: '~1.0 GB (High-Accuracy OCR)',
    summary: 'Larger Microsoft Florence-2 vision model for dense scanned exam papers, fine handwriting, equations, and technical diagrams offline.',
    wasmDtype: 'q4',
    webgpuDtype: 'fp16',
  },
  {
    id: 'onnx-community/Florence-2-base',
    label: 'Florence-2 Base (General)',
    modality: 'vision',
    architecture: 'florence2',
    task: 'image-text-to-text',
    sizeLabel: '~280 MB (Vision & Caption)',
    summary: 'Public general-purpose Florence-2 ONNX vision checkpoint for diagrams, graphs, and scanned worksheet pages offline.',
    wasmDtype: 'q4',
    webgpuDtype: 'fp16',
  },
];

const RETIRED_VISION_MODEL_MAP: Record<string, string> = {
  'onnx-community/smolvlm-500m-instruct': 'onnx-community/Florence-2-base-ft',
  'onnx-community/smolvlm-256m-instruct': 'onnx-community/Florence-2-base-ft',
  'onnx-community/smolvlm2-256m-video-instruct-onnx': 'onnx-community/Florence-2-base-ft',
  'onnx-community/smolvlm2-500m-video-instruct-onnx': 'onnx-community/Florence-2-base-ft',
};

export function migrateVisionModelId(modelId: string): string {
  const trimmed = (modelId || '').trim();
  if (!trimmed) return 'onnx-community/Florence-2-base-ft';
  const mapped = RETIRED_VISION_MODEL_MAP[trimmed.toLowerCase()];
  if (mapped) return mapped;
  if (/^onnx-community\/smolvlm/i.test(trimmed)) {
    return 'onnx-community/Florence-2-base-ft';
  }
  return trimmed;
}

export const LOCAL_TEXT_PRESETS = LOCAL_HF_PRESETS.filter((p) => p.modality === 'text');
export const LOCAL_VISION_PRESETS = LOCAL_HF_PRESETS.filter((p) => p.modality === 'vision');

export function resolveModelPreset(modelId: string): LocalHfModelPreset {
  const trimmed = modelId.trim();
  const exact = LOCAL_HF_PRESETS.find((p) => p.id.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;
  if (/florence-?2/i.test(trimmed)) {
    return {
      id: trimmed,
      label: trimmed.split('/').pop() || 'Florence-2 ONNX',
      modality: 'vision',
      architecture: 'florence2',
      task: 'image-text-to-text',
      sizeLabel: 'Custom vision',
      summary: 'Custom Florence-2 ONNX repository',
      wasmDtype: 'q4',
      webgpuDtype: 'fp16',
    };
  }
  if (/smolvlm|vlm|vision|vl-?instruct/i.test(trimmed)) {
    return {
      id: trimmed,
      label: trimmed.split('/').pop() || 'Vision ONNX',
      modality: 'vision',
      architecture: 'smolvlm',
      task: 'image-text-to-text',
      sizeLabel: 'Custom vision',
      summary: 'Custom vision-language ONNX repository',
      wasmDtype: 'q4',
      webgpuDtype: 'q4f16',
    };
  }
  const looksSeq2Seq = /t5|bart|flan|pegasus/i.test(trimmed);
  return {
    id: trimmed || LOCAL_HF_PRESETS[0].id,
    label: trimmed.split('/').pop() || 'Custom HF ONNX',
    modality: 'text',
    architecture: looksSeq2Seq ? 'seq2seq' : 'causal',
    task: looksSeq2Seq ? 'text2text-generation' : 'text-generation',
    sizeLabel: 'Custom size',
    summary: 'Custom Hugging Face ONNX repository',
    wasmDtype: 'q8',
    webgpuDtype: 'q4f16',
  };
}

export function isValidModelSlug(slug: string): boolean {
  if (typeof slug !== 'string') return false;
  const trimmed = slug.trim();
  return /^[A-Za-z0-9._:/-]{2,120}$/.test(trimmed) && !trimmed.includes('..') && !trimmed.startsWith('/');
}

export interface FileDownloadEntry {
  loaded: number;
  total: number;
  done?: boolean;
}

export function aggregateDownloadProgress(
  files: Record<string, FileDownloadEntry>,
): { percent: number; loadedBytes: number; totalBytes: number } {
  const entries = Object.values(files);
  if (entries.length === 0) {
    return { percent: 0, loadedBytes: 0, totalBytes: 0 };
  }
  let loadedBytes = 0;
  let knownLoadedBytes = 0;
  let totalBytes = 0;
  let knownTotalCount = 0;
  let doneCount = 0;

  for (const entry of entries) {
    const safeLoaded = Math.max(0, Number.isFinite(entry.loaded) ? entry.loaded : 0);
    const safeTotal = Math.max(0, Number.isFinite(entry.total) ? entry.total : 0);
    if (safeTotal > 0) {
      const clamped = entry.done ? safeTotal : Math.min(safeLoaded, safeTotal);
      knownTotalCount += 1;
      totalBytes += safeTotal;
      knownLoadedBytes += clamped;
      loadedBytes += clamped;
    } else {
      loadedBytes += safeLoaded;
      if (entry.done) {
        doneCount += 1;
      }
    }
  }

  if (knownTotalCount > 0 && totalBytes > 0) {
    const rawPct = Math.round((knownLoadedBytes / totalBytes) * 100);
    return {
      percent: Math.max(0, Math.min(100, rawPct)),
      loadedBytes,
      totalBytes,
    };
  }

  return {
    percent: Math.round((doneCount / entries.length) * 100),
    loadedBytes,
    totalBytes: 0,
  };
}

export function formatMegabytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(1)} MB`;
}

export function extractJsonObject<T>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try extracting the outermost balanced JSON object
  }

  const start = cleaned.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        try {
          return JSON.parse(candidate) as T;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/**
 * Smooth cosine-wave magnification curve matching macOS Dock physics.
 */
export function computeDockItemSize(
  distanceFromCenter: number,
  baseItemSize: number,
  magnification: number,
  maxDistance: number,
): number {
  if (!Number.isFinite(distanceFromCenter) || maxDistance <= 0 || magnification <= baseItemSize) {
    return baseItemSize;
  }
  const abs = Math.abs(distanceFromCenter);
  if (abs >= maxDistance) return baseItemSize;
  const t = abs / maxDistance;
  const weight = 0.5 * (1 + Math.cos(Math.PI * t));
  return baseItemSize + (magnification - baseItemSize) * weight;
}

/**
 * Map normalized roundness [0..1] into pixel border-radius for a dock tile of given size.
 */
export function computeDockBorderRadius(size: number, roundness: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(roundness) ? roundness : 0.5));
  return Number((size * 0.5 * clamped).toFixed(2));
}

/**
 * Flatten recent multi-turn chat messages into a compact prompt for seq2seq
 * models (e.g., LaMini-Flan-T5) that do not accept a ChatML message array.
 */
export function formatChatForSeq2Seq(messages: ChatTurn[], maxTurns = 6): string {
  const usable = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0)
    .slice(-maxTurns);
  if (usable.length === 0) return '';
  if (usable.length === 1 && usable[0].role === 'user') return usable[0].content.trim();
  const lines = usable.map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content.trim()}`);
  return `${lines.join('\n')}\nTutor:`;
}

export const FEATURED_OFFLINE_MODEL_IDS = [
  'onnx-community/Qwen2.5-0.5B-Instruct',
  'onnx-community/Florence-2-base-ft',
  'onnx-community/Florence-2-base',
] as const;

export interface OfflineModelCacheEntry {
  modelId: string;
  cached: boolean;
  fileCount: number;
}
