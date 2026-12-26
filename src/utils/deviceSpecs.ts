/**
 * Browser hardware profiler & adaptive local AI agent recommender.
 *
 * Reads real runtime signals (RAM via navigator.deviceMemory, CPU logical cores,
 * WebGPU adapter + buffer limits, WebGL renderer fallback, storage quota) and
 * selects a matching quantized Hugging Face ONNX model + safe CPU thread budget
 * so the desktop OS remains responsive during on-device inference.
 */

import type { LocalComputeDevice } from './localModelHelpers';

export type DeviceTierId = 'lite' | 'balanced' | 'performance' | 'workstation';

export interface DeviceHardwareSpecs {
  ramGb: number | null;
  cpuCores: number;
  hasWebGpu: boolean;
  gpuName: string | null;
  gpuMaxBufferMb: number | null;
  storageFreeGb: number | null;
  crossOriginIsolated: boolean;
  isMobile: boolean;
  tier: DeviceTierId;
}

export interface AdaptiveAgentOption {
  id: string;
  tier: DeviceTierId | 'vision';
  name: string;
  tagline: string;
  modelId: string;
  modality: 'text' | 'vision';
  downloadSizeLabel: string;
  minRamGb: number;
  preferredDevice: LocalComputeDevice;
  wasmDtype: 'q4' | 'q8' | 'int8' | 'q4f16' | 'fp32';
  webgpuDtype: 'q4f16' | 'q4' | 'q8' | 'fp16';
  maxNewTokens: number;
  idealFor: string;
}

export const ADAPTIVE_AGENT_OPTIONS: AdaptiveAgentOption[] = [
  {
    id: 'agent-ultra-lite',
    tier: 'lite',
    name: 'Spark Lite Agent',
    tagline: 'Ultra-fast · Low RAM (Phones & 4 GB laptops)',
    modelId: 'Xenova/LaMini-Flan-T5-77M',
    modality: 'text',
    downloadSizeLabel: '~95 MB',
    minRamGb: 2,
    preferredDevice: 'wasm',
    wasmDtype: 'q8',
    webgpuDtype: 'q8',
    maxNewTokens: 192,
    idealFor: 'Quick definitions, summaries, and flashcards on low-RAM CPUs without lag.',
  },
  {
    id: 'agent-compact-chat',
    tier: 'lite',
    name: 'SmolLM2 Fast Agent',
    tagline: 'Tiny Chat · Streaming CPU / WebGPU',
    modelId: 'onnx-community/SmolLM2-135M-Instruct-ONNX',
    modality: 'text',
    downloadSizeLabel: '~130 MB',
    minRamGb: 3,
    preferredDevice: 'auto',
    wasmDtype: 'q8',
    webgpuDtype: 'q4f16',
    maxNewTokens: 256,
    idealFor: 'Snappy conversational tutoring and quick Q&A on Chromebooks & phones.',
  },
  {
    id: 'agent-balanced',
    tier: 'balanced',
    name: 'Qwen2.5 0.5B Study Agent',
    tagline: 'Best All-Rounder · 4–8 GB RAM',
    modelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    modality: 'text',
    downloadSizeLabel: '~390 MB',
    minRamGb: 4,
    preferredDevice: 'auto',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 384,
    idealFor: 'Multi-turn all-boards tutoring, math steps, coding, and Quanta/pseudocode.',
  },
  {
    id: 'agent-performance',
    tier: 'performance',
    name: 'Qwen2.5 1.5B Reasoning Agent',
    tagline: 'GPU-Accelerated · 8+ GB RAM + WebGPU',
    modelId: 'onnx-community/Qwen2.5-1.5B-Instruct',
    modality: 'text',
    downloadSizeLabel: '~1.1 GB',
    minRamGb: 8,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 640,
    idealFor: 'Deep derivations, A Level / IB / university reasoning, and essay feedback.',
  },
  {
    id: 'agent-workstation',
    tier: 'workstation',
    name: 'Llama 3.2 1B Pro Agent',
    tagline: 'High-Spec GPU · 16+ GB RAM + WebGPU',
    modelId: 'onnx-community/Llama-3.2-1B-Instruct-q4f16',
    modality: 'text',
    downloadSizeLabel: '~900 MB',
    minRamGb: 12,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 768,
    idealFor: 'Desktop/laptop GPUs with ample VRAM and high-speed long responses.',
  },
  {
    id: 'agent-deepseek-r1',
    tier: 'performance',
    name: 'DeepSeek-R1 1.5B Reasoning Agent',
    tagline: 'Step-by-Step Proofs · 8–16 GB RAM',
    modelId: 'onnx-community/DeepSeek-R1-Distill-Qwen-1.5B-ONNX',
    modality: 'text',
    downloadSizeLabel: '~1.28 GB',
    minRamGb: 8,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 768,
    idealFor: 'Chain-of-thought math derivations, physics proofs, and tough logic questions offline.',
  },
  {
    id: 'agent-coder-3b',
    tier: 'workstation',
    name: 'Qwen2.5 Coder 3B Agent',
    tagline: 'Large Coding Engine · 16+ GB RAM',
    modelId: 'onnx-community/Qwen2.5-Coder-3B-Instruct',
    modality: 'text',
    downloadSizeLabel: '~2.21 GB',
    minRamGb: 16,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 896,
    idealFor: 'Large coding, Rust/Python/JS architecture, debugging, and algorithm design offline.',
  },
  {
    id: 'agent-llama-3b',
    tier: 'workstation',
    name: 'Llama 3.2 3B Flagship Agent',
    tagline: 'Large Workstation LLM · 16+ GB RAM',
    modelId: 'onnx-community/Llama-3.2-3B-Instruct-ONNX',
    modality: 'text',
    downloadSizeLabel: '~2.24 GB',
    minRamGb: 16,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'q4f16',
    maxNewTokens: 896,
    idealFor: 'Deep university essays, multi-subject synthesis, and long detailed tutoring offline.',
  },
  {
    id: 'agent-phi-35',
    tier: 'workstation',
    name: 'Phi-3.5 Mini 3.8B Agent',
    tagline: 'Max Offline Power · 16+ GB RAM + GPU',
    modelId: 'onnx-community/Phi-3.5-mini-instruct-onnx-web',
    modality: 'text',
    downloadSizeLabel: '~2.16 GB',
    minRamGb: 16,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4f16',
    webgpuDtype: 'q4f16',
    maxNewTokens: 896,
    idealFor: 'Largest offline reasoning model for advanced STEM, exams, and university research.',
  },
  {
    id: 'agent-vision',
    tier: 'vision',
    name: 'Florence-2 Base Vision Agent',
    tagline: 'Diagrams, OCR & Handwritten Notes',
    modelId: 'onnx-community/Florence-2-base-ft',
    modality: 'vision',
    downloadSizeLabel: '~280 MB',
    minRamGb: 4,
    preferredDevice: 'auto',
    wasmDtype: 'q4',
    webgpuDtype: 'fp16',
    maxNewTokens: 256,
    idealFor: 'Reads scanned past papers, physics diagrams, graphs, and handwritten notes offline.',
  },
  {
    id: 'agent-vision-large',
    tier: 'vision',
    name: 'Florence-2 Large Vision Agent',
    tagline: 'High-Accuracy OCR · 8+ GB RAM',
    modelId: 'onnx-community/Florence-2-large-ft',
    modality: 'vision',
    downloadSizeLabel: '~1.0 GB',
    minRamGb: 8,
    preferredDevice: 'webgpu',
    wasmDtype: 'q4',
    webgpuDtype: 'fp16',
    maxNewTokens: 320,
    idealFor: 'Higher-precision OCR on dense exam scans, equations, and fine handwriting offline.',
  },
];

export function classifyDeviceTier(input: {
  ramGb: number | null;
  cpuCores: number;
  hasWebGpu: boolean;
  gpuMaxBufferMb: number | null;
  isMobile: boolean;
}): DeviceTierId {
  const effectiveRam = input.ramGb ?? (input.isMobile ? 4 : 8);
  const cores = Math.max(1, input.cpuCores || 2);
  const gpuBuffer = input.gpuMaxBufferMb ?? 0;

  if (!input.isMobile && input.hasWebGpu && effectiveRam >= 12 && cores >= 8 && (gpuBuffer === 0 || gpuBuffer >= 1024)) {
    return 'workstation';
  }
  if (!input.isMobile && input.hasWebGpu && effectiveRam >= 8 && cores >= 6) {
    return 'performance';
  }
  if (effectiveRam >= 4 && cores >= 4) {
    return 'balanced';
  }
  return 'lite';
}

/**
 * Compute a safe WASM thread count leaving at least 1-2 logical cores free
 * for the UI/compositor thread so animations and typing remain smooth.
 */
export function computeSafeThreadCount(
  cpuCores: number,
  crossOriginIsolated: boolean,
  tier: DeviceTierId,
): number {
  if (!crossOriginIsolated) return 1;
  const cores = Math.max(1, Math.floor(cpuCores || 2));
  if (cores <= 2) return 1;
  const cap = tier === 'workstation' ? 6 : tier === 'performance' ? 4 : tier === 'balanced' ? 3 : 2;
  const reserve = cores >= 6 ? 2 : 1;
  return Math.max(1, Math.min(cap, cores - reserve));
}

export function getRecommendedAgent(specs: DeviceHardwareSpecs): AdaptiveAgentOption {
  const textOptions = ADAPTIVE_AGENT_OPTIONS.filter((o) => o.modality === 'text');
  if (specs.tier === 'workstation' && specs.hasWebGpu) {
    return textOptions.find((o) => o.id === 'agent-workstation') ?? textOptions[2];
  }
  if (specs.tier === 'performance' && specs.hasWebGpu) {
    return textOptions.find((o) => o.id === 'agent-performance') ?? textOptions[2];
  }
  if (specs.tier === 'balanced') {
    return textOptions.find((o) => o.id === 'agent-balanced') ?? textOptions[0];
  }
  return textOptions.find((o) => o.id === 'agent-ultra-lite') ?? textOptions[0];
}

export function resolveAgentBackend(
  option: AdaptiveAgentOption,
  specs: DeviceHardwareSpecs,
): { device: 'webgpu' | 'wasm'; dtype: string; threads: number } {
  const useGpu =
    specs.hasWebGpu &&
    (option.preferredDevice === 'webgpu' || (option.preferredDevice === 'auto' && !specs.isMobile));
  const device: 'webgpu' | 'wasm' = useGpu ? 'webgpu' : 'wasm';
  const dtype = device === 'webgpu' ? option.webgpuDtype : option.wasmDtype;
  const threads = computeSafeThreadCount(specs.cpuCores, specs.crossOriginIsolated, specs.tier);
  return { device, dtype, threads };
}

function readWebGlRendererName(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === 'string' && renderer.trim()) {
        return renderer.trim().slice(0, 80);
      }
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' && fallback.trim() ? fallback.trim().slice(0, 80) : null;
  } catch {
    return null;
  }
}

export async function detectDeviceSpecs(): Promise<DeviceHardwareSpecs> {
  if (typeof navigator === 'undefined') {
    return {
      ramGb: null,
      cpuCores: 4,
      hasWebGpu: false,
      gpuName: null,
      gpuMaxBufferMb: null,
      storageFreeGb: null,
      crossOriginIsolated: false,
      isMobile: false,
      tier: 'balanced',
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    gpu?: {
      requestAdapter: (opts?: { powerPreference?: string }) => Promise<{
        limits?: { maxBufferSize?: number };
        info?: { description?: string; device?: string; vendor?: string };
      } | null>;
    };
  };

  const ramGb =
    typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory) && nav.deviceMemory > 0
      ? nav.deviceMemory
      : null;
  const cpuCores =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 2;
  const crossOriginIsolated = typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated);
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  let hasWebGpu = false;
  let gpuName: string | null = null;
  let gpuMaxBufferMb: number | null = null;

  if (nav.gpu?.requestAdapter) {
    try {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        hasWebGpu = true;
        const maxBuf = adapter.limits?.maxBufferSize;
        if (typeof maxBuf === 'number' && maxBuf > 0) {
          gpuMaxBufferMb = Math.round(maxBuf / (1024 * 1024));
        }
        const desc = adapter.info?.description || adapter.info?.device || adapter.info?.vendor;
        if (desc && typeof desc === 'string') {
          gpuName = desc.trim().slice(0, 80);
        }
      }
    } catch {
      hasWebGpu = false;
    }
  }

  if (!gpuName && typeof document !== 'undefined') {
    gpuName = readWebGlRendererName();
  }

  let storageFreeGb: number | null = null;
  if (nav.storage?.estimate) {
    try {
      const est = await nav.storage.estimate();
      if (typeof est.quota === 'number' && typeof est.usage === 'number') {
        storageFreeGb = Number(Math.max(0, (est.quota - est.usage) / (1024 ** 3)).toFixed(1));
      }
    } catch {
      storageFreeGb = null;
    }
  }

  const tier = classifyDeviceTier({
    ramGb,
    cpuCores,
    hasWebGpu,
    gpuMaxBufferMb,
    isMobile,
  });

  return {
    ramGb,
    cpuCores,
    hasWebGpu,
    gpuName,
    gpuMaxBufferMb,
    storageFreeGb,
    crossOriginIsolated,
    isMobile,
    tier,
  };
}
