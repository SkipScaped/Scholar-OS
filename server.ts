import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import dns from 'dns/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createLicenseBindingIfAbsent,
  findActiveLicenseKeyHash,
  getLicenseBinding,
  getOrCreateUser,
  getScholarSnapshot,
  hasAnyActiveLicenseKeys,
  isLicenseKeyRevoked,
  mergeScholarSnapshotPatch,
  saveScholarSnapshot,
} from './src/db/repository.ts';
import {
  handleVerifyLicenseRequest,
  type LicenseBindingStore,
  type VerifyLicenseEnv,
} from './api/verify-license.ts';
import { isDisallowedNetworkHost } from './src/utils/scholarLogic.ts';
import { extractJsonObject, isLoopbackUrl, isValidModelSlug } from './src/utils/localModelHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const decisionsAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return { ai, decisionsAi };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function extractErrorStatusAndMessage(error: unknown, fallback: string): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : fallback;
  let status = 500;
  let message = raw || fallback;

  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error) {
      status = typeof parsed.error.code === 'number' ? parsed.error.code : 500;
      message = parsed.error.message || fallback;
    }
  } catch {
    if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) status = 403;
    else if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) status = 429;
    else if (raw.includes('UNAVAILABLE') || raw.includes('503')) status = 503;
  }

  if (status === 503) {
    message = 'AI service is temporarily busy. Please try again in a moment.';
  } else if (status === 429) {
    message = 'Free-tier AI rate limit reached. Please wait a few seconds and try again.';
  } else if (status === 403) {
    message = 'Please check your GEMINI_API_KEY in Settings > Secrets.';
  }

  return { status, message };
}

type CloudProvider = 'gemini' | 'groq' | 'claude' | 'openrouter' | 'openai-compat';

const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';

const PROVIDER_MODELS: Record<CloudProvider, string[]> = {
  gemini: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
  groq: [
    'llama-3.3-70b-versatile',
    GROQ_VISION_MODEL,
    'llama-3.1-8b-instant',
    'qwen/qwen3-32b',
  ],
  claude: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
  openrouter: [
    'google/gemini-2.5-flash',
    'anthropic/claude-3.5-haiku',
    'openai/gpt-4o-mini',
    'qwen/qwen2.5-vl-72b-instruct:free',
  ],
  'openai-compat': ['gpt-4o-mini', 'gpt-4o'],
};

const DEFAULT_SYSTEM_INSTRUCTION =
  'You are a concise Cambridge GCE O Level exam coach for Physics (5054), Chemistry (5070), Computer Science (2210), and Mathematics (4024). Use plain text and clean Markdown.';

function getProviderAvailability(): Record<CloudProvider, boolean> {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    claude: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    'openai-compat': Boolean(
      process.env.OPENAI_COMPAT_BASE_URL?.trim() && process.env.OPENAI_COMPAT_API_KEY?.trim(),
    ),
  };
}

function pickAllowedModel(provider: CloudProvider, requested?: string): string {
  const list = PROVIDER_MODELS[provider];
  const trimmed = requested?.trim() || '';
  if (trimmed && list.includes(trimmed)) {
    return trimmed;
  }
  if ((provider === 'openrouter' || provider === 'openai-compat') && isValidModelSlug(trimmed)) {
    return trimmed;
  }
  return list[0];
}

function resolveProviderOrder(requested?: string): CloudProvider[] {
  const norm = (requested || 'auto').trim().toLowerCase();
  if (norm === 'groq') return ['groq'];
  if (norm === 'claude' || norm === 'anthropic') return ['claude'];
  if (norm === 'gemini' || norm === 'cloud-gemini') return ['gemini'];
  if (norm === 'openrouter') return ['openrouter'];
  if (norm === 'openai-compat' || norm === 'openai') return ['openai-compat'];
  const avail = getProviderAvailability();
  const order: CloudProvider[] = ['gemini', 'openrouter', 'groq', 'claude', 'openai-compat'];
  const active = order.filter((p) => avail[p]);
  return active.length > 0 ? active : ['gemini'];
}

function parseAiJson<T>(raw: string): T {
  const trimmed = (raw || '').trim();
  if (!trimmed) return {} as T;
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const extracted = extractJsonObject<T>(unfenced);
    if (extracted !== null) return extracted;
    throw new Error('AI returned malformed JSON. Please retry.');
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  allowSearchFallback = false,
  preferredModel?: string,
): Promise<GenerateContentResponse> {
  const primary = pickAllowedModel('gemini', preferredModel);
  const secondary = primary === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  const attempts: Array<{ model: string; stripTools: boolean; delayMs: number }> = [
    { model: primary, stripTools: false, delayMs: 0 },
    { model: primary, stripTools: false, delayMs: 650 },
    { model: secondary, stripTools: allowSearchFallback, delayMs: 250 },
    { model: primary, stripTools: allowSearchFallback, delayMs: 300 },
  ];

  let lastError: unknown;
  for (const step of attempts) {
    if (step.delayMs > 0) await sleep(step.delayMs);
    try {
      const nextConfig =
        step.stripTools && params.config
          ? { ...params.config, tools: undefined }
          : params.config;
      return await ai.models.generateContent({
        ...params,
        model: step.model,
        config: nextConfig,
      });
    } catch (err) {
      lastError = err;
      const { status } = extractErrorStatusAndMessage(err, 'AI request failed');
      if (status !== 503 && status !== 429 && status !== 400) {
        throw err;
      }
    }
  }
  throw lastError;
}

interface ChatTurnMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function sanitizeChatMessages(raw: unknown): ChatTurnMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatTurnMessage[] = [];
  for (const item of raw.slice(-24)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as { role?: unknown; content?: unknown };
    if (m.role !== 'user' && m.role !== 'assistant' && m.role !== 'system') continue;
    if (typeof m.content !== 'string' || !m.content.trim()) continue;
    out.push({ role: m.role, content: m.content.trim().slice(0, 12_000) });
  }
  return out;
}

interface InboundAttachment {
  mimeType: string;
  base64: string;
  name?: string;
}

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

function sanitizeAttachments(raw: unknown): InboundAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: InboundAttachment[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const a = item as { mimeType?: unknown; base64?: unknown; name?: unknown };
    if (typeof a.mimeType !== 'string' || !ALLOWED_ATTACHMENT_MIMES.has(a.mimeType.trim().toLowerCase())) continue;
    if (typeof a.base64 !== 'string') continue;
    const cleanB64 = a.base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!cleanB64 || cleanB64.length > 10_500_000) continue;
    if (!/^[A-Za-z0-9+/=]+$/.test(cleanB64)) continue;
    out.push({
      mimeType: a.mimeType.trim().toLowerCase(),
      base64: cleanB64,
      name: typeof a.name === 'string' ? a.name.slice(0, 140) : undefined,
    });
  }
  return out;
}

function buildOpenAiMessages(
  conversation: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  systemInstruction: string,
  imageAttachments: InboundAttachment[],
): Array<Record<string, unknown>> {
  const nonSystem = conversation.filter((m) => m.role !== 'system');
  const lastUserIdx = [...nonSystem].map((m) => m.role).lastIndexOf('user');
  const mapped = nonSystem.map((m, idx) => {
    if (m.role === 'user' && idx === lastUserIdx && imageAttachments.length > 0) {
      return {
        role: 'user',
        content: [
          { type: 'text', text: m.content || 'Analyze the attached image(s).' },
          ...imageAttachments.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
          })),
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
  return [{ role: 'system', content: systemInstruction }, ...mapped];
}

async function callGroqText(params: {
  prompt: string;
  messages?: ChatTurnMessage[];
  attachments?: InboundAttachment[];
  systemInstruction?: string;
  model?: string;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{ text: string; model: string }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured in Settings > Secrets.');
  }
  const imageAtts = (params.attachments ?? []).filter((a) => a.mimeType.startsWith('image/'));
  let model = pickAllowedModel('groq', params.model);
  if (imageAtts.length > 0 && !/vision|llama-4-scout|llama-4-maverick/i.test(model)) {
    model = GROQ_VISION_MODEL;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 40_000);
  try {
    const conversation =
      params.messages && params.messages.length > 0
        ? params.messages
        : [{ role: 'user' as const, content: params.prompt }];
    const body: Record<string, unknown> = {
      model,
      messages: buildOpenAiMessages(
        conversation,
        params.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION,
        imageAtts,
      ),
      max_tokens: Math.min(Math.max(params.maxTokens ?? 1024, 64), 4096),
      temperature: params.jsonMode ? 0.2 : 0.4,
    };
    if (params.jsonMode && imageAtts.length === 0) {
      body.response_format = { type: 'json_object' };
    }
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      const msg = data?.error?.message || `Groq API returned HTTP ${res.status}`;
      throw new Error(msg);
    }
    return { text: data.choices?.[0]?.message?.content?.trim() || '', model };
  } finally {
    clearTimeout(timer);
  }
}

async function callClaudeText(params: {
  prompt: string;
  messages?: ChatTurnMessage[];
  attachments?: InboundAttachment[];
  systemInstruction?: string;
  model?: string;
  maxTokens?: number;
}): Promise<{ text: string; model: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured in Settings > Secrets.');
  }
  const model = pickAllowedModel('claude', params.model);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const conversation =
      params.messages && params.messages.length > 0
        ? params.messages.filter(
            (m): m is { role: 'user' | 'assistant'; content: string } => m.role !== 'system',
          )
        : [{ role: 'user' as const, content: params.prompt }];
    const firstUserIdx = conversation.findIndex((m) => m.role === 'user');
    const trimmed =
      firstUserIdx >= 0 ? conversation.slice(firstUserIdx) : [{ role: 'user' as const, content: params.prompt }];
    const atts = params.attachments ?? [];
    const lastUserIdx = [...trimmed].map((m) => m.role).lastIndexOf('user');

    const claudeMessages = trimmed.map((m, idx) => {
      if (m.role === 'user' && idx === lastUserIdx && atts.length > 0) {
        const blocks: Array<Record<string, unknown>> = atts.map((att) =>
          att.mimeType === 'application/pdf'
            ? {
                type: 'document',
                source: { type: 'base64', media_type: 'application/pdf', data: att.base64 },
              }
            : {
                type: 'image',
                source: { type: 'base64', media_type: att.mimeType, data: att.base64 },
              },
        );
        blocks.push({ type: 'text', text: m.content || 'Analyze the attached file(s).' });
        return { role: 'user', content: blocks };
      }
      return m;
    });

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: Math.min(Math.max(params.maxTokens ?? 1024, 64), 4096),
        system: params.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION,
        messages: claudeMessages,
      }),
    });
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      const msg = data?.error?.message || `Claude API returned HTTP ${res.status}`;
      throw new Error(msg);
    }
    const text = (data.content ?? [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim();
    return { text, model };
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenRouterOrCompatText(
  kind: 'openrouter' | 'openai-compat',
  params: {
    prompt: string;
    messages?: ChatTurnMessage[];
    attachments?: InboundAttachment[];
    systemInstruction?: string;
    model?: string;
    maxTokens?: number;
    jsonMode?: boolean;
  },
): Promise<{ text: string; model: string }> {
  let endpointUrl = 'https://openrouter.ai/api/v1/chat/completions';
  let apiKey = '';
  const extraHeaders: Record<string, string> = {};

  if (kind === 'openrouter') {
    apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
    if (!apiKey) {
      throw new Error('OPENROUTER_API_KEY is not configured in Settings > Secrets.');
    }
    if (process.env.APP_URL?.trim()) {
      extraHeaders['HTTP-Referer'] = process.env.APP_URL.trim();
    }
    extraHeaders['X-Title'] = 'O Level Scholar OS';
  } else {
    const rawBase = process.env.OPENAI_COMPAT_BASE_URL?.trim() || '';
    apiKey = process.env.OPENAI_COMPAT_API_KEY?.trim() || '';
    if (!rawBase || !apiKey) {
      throw new Error(
        'OPENAI_COMPAT_BASE_URL and OPENAI_COMPAT_API_KEY are not configured in Settings > Secrets.',
      );
    }
    const parsedBase = await assertSafePublicUrl(rawBase);
    if (parsedBase.protocol !== 'https:') {
      throw new Error('OPENAI_COMPAT_BASE_URL must use HTTPS.');
    }
    const cleanBase = parsedBase.toString().replace(/\/+$/, '');
    endpointUrl = cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;
  }

  const model = pickAllowedModel(kind, params.model);
  const imageAtts = (params.attachments ?? []).filter((a) => a.mimeType.startsWith('image/'));
  const conversation =
    params.messages && params.messages.length > 0
      ? params.messages
      : [{ role: 'user' as const, content: params.prompt }];

  const body: Record<string, unknown> = {
    model,
    messages: buildOpenAiMessages(
      conversation,
      params.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION,
      imageAtts,
    ),
    max_tokens: Math.min(Math.max(params.maxTokens ?? 1024, 64), 4096),
    temperature: params.jsonMode ? 0.2 : 0.4,
  };
  if (params.jsonMode && imageAtts.length === 0) {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      const label = kind === 'openrouter' ? 'OpenRouter' : 'OpenAI-compatible API';
      throw new Error(data?.error?.message || `${label} returned HTTP ${res.status}`);
    }
    return { text: data.choices?.[0]?.message?.content?.trim() || '', model };
  } finally {
    clearTimeout(timer);
  }
}

async function runProviderText(params: {
  provider?: string;
  model?: string;
  prompt: string;
  messages?: ChatTurnMessage[];
  attachments?: InboundAttachment[];
  systemInstruction?: string;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{ text: string; provider: CloudProvider; model: string }> {
  const order = resolveProviderOrder(params.provider);
  const atts = params.attachments ?? [];
  let lastError: unknown;

  for (const prov of order) {
    try {
      if (prov === 'groq') {
        const res = await callGroqText(params);
        return { text: res.text, provider: 'groq', model: res.model };
      }
      if (prov === 'claude') {
        const res = await callClaudeText(params);
        return { text: res.text, provider: 'claude', model: res.model };
      }
      if (prov === 'openrouter' || prov === 'openai-compat') {
        const res = await callOpenRouterOrCompatText(prov, params);
        return { text: res.text, provider: prov, model: res.model };
      }
      const clients = getAiClients();
      if (!clients) {
        throw new Error(
          'No AI provider key is configured. Add GEMINI_API_KEY, GROQ_API_KEY, ANTHROPIC_API_KEY, or OPENROUTER_API_KEY in Settings > Secrets.',
        );
      }
      const model = pickAllowedModel('gemini', params.model);
      const attachmentParts = atts.map((att) => ({
        inlineData: { mimeType: att.mimeType, data: att.base64 },
      }));

      let contents: GenerateContentParameters['contents'];
      if (params.messages && params.messages.length > 0) {
        const nonSys = params.messages.filter((m) => m.role !== 'system');
        const lastUserIdx = [...nonSys].map((m) => m.role).lastIndexOf('user');
        contents = nonSys.map((m, idx) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts:
            m.role === 'user' && idx === lastUserIdx && attachmentParts.length > 0
              ? [...attachmentParts, { text: m.content }]
              : [{ text: m.content }],
        }));
      } else if (attachmentParts.length > 0) {
        contents = {
          parts: [...attachmentParts, { text: params.prompt }],
        };
      } else {
        contents = params.prompt;
      }

      const response = await generateWithRetry(
        clients.ai,
        {
          contents,
          config: {
            systemInstruction: params.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION,
            ...(params.maxTokens ? { maxOutputTokens: Math.min(Math.max(params.maxTokens, 64), 4096) } : {}),
            ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        },
        false,
        model,
      );
      return { text: (response.text ?? '').trim(), provider: 'gemini', model };
    } catch (err) {
      lastError = err;
      if (order.length === 1) throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All configured AI providers failed.');
}

async function fetchYouTubeOEmbed(url: string): Promise<{ title?: string; author_name?: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as { title?: string; author_name?: string };
  } catch {
    return null;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function handleApiError(res: express.Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  const { status, message } = extractErrorStatusAndMessage(error, fallbackMessage);
  res.status(status).json({ error: message });
}

// Cloud SQL Workspace Sync Routes
app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : null;
    await getOrCreateUser(uid, email, name);
    const snapshot = await getScholarSnapshot(uid);
    res.json({ snapshot });
  } catch (error) {
    handleApiError(res, error, 'Failed to load workspace from Cloud SQL');
  }
});

app.put('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : null;
    const { payload } = req.body as { payload?: unknown };
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: 'Workspace payload object is required.' });
      return;
    }
    const saved = await saveScholarSnapshot(uid, email, name, payload);
    res.json({ ok: true, updatedAt: saved.updatedAt });
  } catch (error) {
    handleApiError(res, error, 'Failed to save workspace to Cloud SQL');
  }
});

const WORKSPACE_PATCH_ALLOWED_KEYS = new Set<string>([
  'notes',
  'flashcards',
  'mistakes',
  'testScores',
  'tasks',
  'syllabus',
  'exams',
  'schedule',
  'workbook',
  'vfsFolders',
  'vfsFiles',
  'desktopShortcuts',
  'chatSessions',
  'healthLogs',
  'healthGoals',
  'compassDeclination',
  'checklistDone',
  'activeSubjects',
  'studyingTopicIds',
  'studyFocusOnly',
  'cursorStyle',
  'wallpaper',
  'animationSpeed',
  'dockMagnify',
  'dockAutoHide',
  'aiEngine',
  'geminiModel',
  'groqModel',
  'claudeModel',
  'openrouterModel',
  'openaiCompatModel',
  'localHfModelId',
  'localVisionModelId',
  'localHfDevice',
  'pytorchServerUrl',
  'academicProfile',
  'workspacePrefs',
  'lockSecurity',
  'soundMuted',
  'darkMode',
  'offlineOnlyMode',
  'codeFiles',
  'lab2dScene',
  'motionProjects',
  'appStoreApps',
  'installedAppIds',
  'appStoreData',
  'customAgents',
  'updatedAt',
]);

app.patch('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : null;
    const { patch } = req.body as { patch?: unknown };
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      res.status(400).json({ error: 'Workspace patch object is required.' });
      return;
    }
    const sanitizedPatch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (!WORKSPACE_PATCH_ALLOWED_KEYS.has(key)) continue;
      if (key === 'lockSecurity' && value && typeof value === 'object' && !Array.isArray(value)) {
        const ls = value as Record<string, unknown>;
        sanitizedPatch[key] = {
          displayName: typeof ls.displayName === 'string' ? ls.displayName.slice(0, 40) : 'Scholar',
          autoLockMinutes: ls.autoLockMinutes ?? 0,
          requireOnWake: typeof ls.requireOnWake === 'boolean' ? ls.requireOnWake : true,
          enabled: false,
          passwordHash: '',
          passwordSalt: '',
          hint: '',
        };
      } else {
        sanitizedPatch[key] = value;
      }
    }
    const saved = await mergeScholarSnapshotPatch(uid, email, name, sanitizedPatch);
    res.json({ ok: true, updatedAt: saved.updatedAt, appliedKeys: Object.keys(sanitizedPatch) });
  } catch (error) {
    handleApiError(res, error, 'Failed to sync workspace diff to Cloud SQL');
  }
});

// 0. AI Provider Status (booleans only — never expose secret values) & Unified Chat
app.get('/api/ai/providers', (_req, res) => {
  const avail = getProviderAvailability();
  res.json({
    gemini: avail.gemini,
    groq: avail.groq,
    claude: avail.claude,
    openrouter: avail.openrouter,
    openaiCompat: avail['openai-compat'],
    models: PROVIDER_MODELS,
  });
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { provider, model, prompt, messages, attachments, systemInstruction, maxTokens, jsonMode } =
      req.body as {
        provider?: string;
        model?: string;
        prompt?: string;
        messages?: unknown;
        attachments?: unknown;
        systemInstruction?: string;
        maxTokens?: number;
        jsonMode?: boolean;
      };
    const sanitizedMessages = sanitizeChatMessages(messages);
    const sanitizedAttachments = sanitizeAttachments(attachments);
    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 20_000) : '';
    const lastUserMessage = [...sanitizedMessages].reverse().find((m) => m.role === 'user')?.content || '';
    const effectivePrompt =
      trimmedPrompt ||
      lastUserMessage ||
      (sanitizedAttachments.length > 0 ? 'Analyze the attached image or document carefully for a Cambridge O Level student.' : '');
    if (!effectivePrompt) {
      res.status(400).json({ error: 'Prompt, chat messages, or an attachment is required.' });
      return;
    }
    const result = await runProviderText({
      provider,
      model,
      prompt: effectivePrompt,
      messages: sanitizedMessages.length > 0 ? sanitizedMessages : undefined,
      attachments: sanitizedAttachments.length > 0 ? sanitizedAttachments : undefined,
      systemInstruction:
        typeof systemInstruction === 'string' ? systemInstruction.slice(0, 4000) : undefined,
      maxTokens,
      jsonMode: Boolean(jsonMode),
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'AI provider request failed';
    if (msg.includes('not configured') || msg.includes('No AI provider key')) {
      res.status(503).json({ error: msg });
      return;
    }
    handleApiError(res, error, 'AI chat request failed');
  }
});

// 1. Automated Summary & Cheat Sheet Generator
app.post('/api/ai/summarize', async (req, res) => {
  try {
    const { title, subject, content, mode, provider, model } = req.body as {
      title?: string;
      subject?: string;
      content?: string;
      mode?: 'summary' | 'cheatsheet';
      provider?: string;
      model?: string;
    };
    if (!content || content.trim().length < 10) {
      res.status(400).json({ error: 'Please provide at least 10 characters of note content.' });
      return;
    }
    const prompt =
      mode === 'cheatsheet'
        ? `Create a crisp, high-yield single-page Cambridge GCE O Level ${subject || 'STEM'} last-minute cheat sheet from these notes titled "${title || 'Study Note'}". Include: 1) Core Formulas & Units, 2) Key Definitions (mark-scheme keywords in bold), 3) Common Examiner Traps, 4) 3 Quick Rapid-Recall Checks.\n\nNotes:\n${content}`
        : `Summarize these Cambridge GCE O Level ${subject || 'STEM'} notes titled "${title || 'Study Note'}" into clear, scannable revision bullets with key equations and mark-scheme keywords.\n\nNotes:\n${content}`;

    const result = await runProviderText({
      provider,
      model,
      prompt,
      systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      maxTokens: mode === 'cheatsheet' ? 1400 : 800,
    });
    res.json({ text: result.text, provider: result.provider, model: result.model });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('not configured') || msg.includes('No AI provider key')) {
      res.status(503).json({ error: msg });
      return;
    }
    handleApiError(res, error, 'Failed to generate note summary');
  }
});

// 2. Document & File Analyzer (PDF, DOCX, XLSX, PPTX, Images, TXT) — Multi-provider & Multimodal
app.post('/api/ai/analyze-file', async (req, res) => {
  try {
    const {
      fileName,
      mimeType,
      base64Data,
      extractedText,
      attachments,
      mode,
      question,
      provider,
      model,
    } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      extractedText?: string;
      attachments?: unknown;
      mode?: 'extract' | 'notes' | 'cheatsheet' | 'ocr';
      question?: string;
      provider?: string;
      model?: string;
    };

    const safeName = typeof fileName === 'string' ? fileName.slice(0, 180) : 'document';
    const cleanText = typeof extractedText === 'string' ? extractedText.trim().slice(0, 45_000) : '';
    const incomingAtts = sanitizeAttachments(attachments);

    // Backwards-compatible single-file payload
    if (incomingAtts.length === 0 && base64Data && mimeType) {
      const legacy = sanitizeAttachments([{ mimeType, base64: base64Data, name: safeName }]);
      incomingAtts.push(...legacy);
    }

    if (!cleanText && incomingAtts.length === 0) {
      res.status(400).json({ error: 'Extracted document text or a supported image/PDF attachment is required.' });
      return;
    }

    const modeDirective =
      mode === 'notes'
        ? 'Convert this study file into well-structured Cambridge GCE O Level Markdown revision notes with clear headings, concise bullet points, **bold mark-scheme keywords**, formulas with SI units, and worked examples where shown.'
        : mode === 'cheatsheet'
        ? 'Create a crisp, high-yield single-page Cambridge GCE O Level last-minute cheat sheet. Include: 1) Core Formulas & Units, 2) Must-Know Definitions, 3) Common Examiner Traps, 4) 3 Rapid-Recall Checks.'
        : mode === 'ocr'
        ? 'Carefully transcribe all visible text, equations, labels, axis scales, tables, and diagram relationships from the attached page(s)/image(s). Keep math symbols and line structure clear and faithful.'
        : 'Extract: 1) Key Points & Syllabus Topics, 2) Important Equations / Definitions / Data Tables, 3) 5 Practice Exam Questions with Mark-Scheme Keywords.';

    const qBlock = question?.trim()
      ? `\n\nStudent's specific question (answer grounded strictly in the document): ${question.trim().slice(0, 1200)}`
      : '';

    const textBlock = cleanText
      ? `\n\nExtracted text from "${safeName}":\n"""\n${cleanText}\n"""`
      : `\n\nAnalyze the attached visual page(s)/image(s) of "${safeName}".`;

    const prompt = `Analyze the uploaded GCE O Level study file "${safeName}".\n${modeDirective}${qBlock}${textBlock}`;

    const result = await runProviderText({
      provider,
      model,
      prompt,
      attachments: incomingAtts.length > 0 ? incomingAtts : undefined,
      systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      maxTokens: mode === 'ocr' ? 2048 : 1800,
    });
    res.json({ text: result.text, provider: result.provider, model: result.model });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('not configured') || msg.includes('No AI provider key')) {
      res.status(503).json({ error: msg });
      return;
    }
    handleApiError(res, error, 'Failed to analyze uploaded file');
  }
});

// 3. Semantic Search & Match using gemini-embedding-2
app.post('/api/ai/semantic-search', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { query, items } = req.body as {
      query?: string;
      items?: Array<{ id: string; text: string }>;
    };
    if (!query?.trim() || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Search query and items are required.' });
      return;
    }
    const bounded = items.slice(0, 40);
    const texts = [query.trim(), ...bounded.map((item) => item.text.slice(0, 1200))];
    const result = await clients.ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: texts.map((text) => ({ parts: [{ text }] })),
    });
    const embeddings = result.embeddings ?? [];
    const queryVec = embeddings[0]?.values ?? [];
    const ranked = bounded
      .map((item, idx) => {
        const vec = embeddings[idx + 1]?.values ?? [];
        return {
          id: item.id,
          score: Number(cosineSimilarity(queryVec, vec).toFixed(4)),
        };
      })
      .sort((a, b) => b.score - a.score);

    res.json({ ranked });
  } catch (error) {
    handleApiError(res, error, 'Semantic embedding search failed');
  }
});

// 4. Calibrated Rubric Grading & Mistake Categorization (gemini-decision-1 + Groq/Claude JSON fallback)
app.post('/api/ai/grade-answer', async (req, res) => {
  try {
    const { subject, question, markScheme, studentAnswer, provider, model } = req.body as {
      subject?: string;
      question?: string;
      markScheme?: string;
      studentAnswer?: string;
      provider?: string;
      model?: string;
    };
    if (!question?.trim() || !studentAnswer?.trim()) {
      res.status(400).json({ error: 'Question and student answer are required.' });
      return;
    }

    const rubricCriteria = [
      '0 marks: Off-topic, missing core scientific/math principle, or blank reasoning.',
      '1 mark: Partial idea shown, but missing required command-word precision, units, or key mechanism.',
      '2 marks: Mostly accurate reasoning and calculation, minor gap in mark-scheme phrasing or sig figs.',
      '3 marks: Full O Level credit — hits all mark-scheme keywords, units, and logical steps.',
    ];

    const payloadText = JSON.stringify({
      subject: subject || 'GCE O Level STEM',
      question,
      markScheme: markScheme || 'Standard Cambridge GCE O Level mark scheme criteria',
      studentAnswer,
    });

    const requestedExternal =
      provider === 'groq' || provider === 'claude' || provider === 'openrouter' || provider === 'openai-compat';
    const clients = getAiClients();

    if (!requestedExternal && clients) {
      try {
        const decisionRes = await clients.decisionsAi.decisions.create({
          model: 'gemini-decision-1',
          input: [{ type: 'text', text: payloadText }],
          questions: {
            hits_keywords: {
              type: 'noul',
              instructions: 'Does studentAnswer include the essential O Level mark-scheme keywords and scientific logic?',
              criteria: {
                true_description: 'Core concept and required terminology are present.',
                false_description: 'Missing key scientific terms or wrong physical/chemical/math rule.',
              },
            },
            rubric_level: {
              type: 'score',
              instructions: 'Rate the studentAnswer on the O Level 0-to-3 mark rubric.',
              criteria: rubricCriteria,
            },
            error_category: {
              type: 'choice',
              instructions: 'Classify the primary weakness or outcome of studentAnswer.',
              criteria: {
                complete_answer: 'Answer is complete and earns full marks.',
                concept_gap: 'Fundamental misunderstanding of the science/math/CS concept.',
                command_word_misread: 'Answered the wrong command word (e.g., described instead of explained).',
                unit_sig_fig_error: 'Missing units, wrong significant figures, or precision slip.',
                formula_calculation_error: 'Wrong formula rearrangement, stoichiometry ratio, or arithmetic.',
              },
            },
          },
        });

        const answers = decisionRes.answers ?? {};
        const hitsKeywords = answers.hits_keywords?.type === 'noul' ? answers.hits_keywords.noul : 0.5;
        const rubricScore = answers.rubric_level?.type === 'score' ? answers.rubric_level.score : 0;
        const category = answers.error_category?.type === 'choice' ? answers.error_category.choice : 'concept_gap';

        res.json({
          hitsKeywordsProbability: Number(hitsKeywords.toFixed(2)),
          rubricScore: Number(rubricScore.toFixed(2)),
          maxRubric: 3,
          category,
          legend: rubricCriteria,
        });
        return;
      } catch (decErr) {
        if (provider === 'gemini') {
          console.warn('gemini-decision-1 unavailable, falling back to structured grading', decErr);
        }
      }
    }

    const gradePrompt = `Grade this Cambridge GCE O Level answer strictly against the 0-3 rubric.\n${payloadText}\n\nReturn ONLY a JSON object with keys:\n- "hitsKeywordsProbability": number from 0 to 1\n- "rubricScore": number from 0 to 3\n- "category": one of "complete_answer", "concept_gap", "command_word_misread", "unit_sig_fig_error", "formula_calculation_error"`;
    const out = await runProviderText({
      provider,
      model,
      prompt: gradePrompt,
      jsonMode: true,
      maxTokens: 320,
    });
    const parsed = parseAiJson<{
      hitsKeywordsProbability?: number;
      rubricScore?: number;
      category?: string;
    }>(out.text);
    res.json({
      hitsKeywordsProbability: Number(Math.max(0, Math.min(1, Number(parsed.hitsKeywordsProbability ?? 0.5))).toFixed(2)),
      rubricScore: Number(Math.max(0, Math.min(3, Number(parsed.rubricScore ?? 0))).toFixed(2)),
      maxRubric: 3,
      category: parsed.category || 'concept_gap',
      legend: rubricCriteria,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('not configured') || msg.includes('No AI provider key')) {
      res.status(503).json({ error: msg });
      return;
    }
    handleApiError(res, error, 'Answer grading failed');
  }
});

// 5. AI YouTube Educator Video Recommender (That Chemistry Tutor & trusted O Level channels)
app.post('/api/ai/youtube-recommend', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { subject, topic, struggleNote, preferredChannel } = req.body as {
      subject?: string;
      topic?: string;
      struggleNote?: string;
      preferredChannel?: string;
    };
    if (!topic?.trim()) {
      res.status(400).json({ error: 'Topic is required.' });
      return;
    }
    const response = await generateWithRetry(
      clients.ai,
      {
        contents: `A student studying Cambridge GCE O Level ${subject || 'STEM'} is struggling with "${topic}". Details: "${struggleNote || 'Needs clear step-by-step intuition and exam worked examples'}".
Recommend specific YouTube video lessons and exact search queries from ${preferredChannel || 'That Chemistry Tutor, The Organic Chemistry Tutor, Cognito, FreeScienceLessons, Physics Online, or ExamSolutions'}.
Provide: 1) Exact YouTube video titles & channel names to watch (with https://www.youtube.com/results?search_query=... clickable search URLs if exact watch IDs are unavailable), 2) What specific misconception each video fixes, 3) 2 quick active-recall check questions with answers.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      },
      true,
    );
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri));
    res.json({ text: response.text ?? '', sources });
  } catch (error) {
    handleApiError(res, error, 'YouTube recommendation search failed');
  }
});

// 6. YouTube Video -> Study Strategies, Quiz & Flashcards Extractor
app.post('/api/ai/youtube-to-study', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { url, topicHint, subject } = req.body as {
      url?: string;
      topicHint?: string;
      subject?: string;
    };
    if (!url?.trim()) {
      res.status(400).json({ error: 'YouTube URL is required.' });
      return;
    }

    const oembed = await fetchYouTubeOEmbed(url.trim());
    const metaContext = oembed?.title
      ? `Verified YouTube Title: "${oembed.title}" by Channel: "${oembed.author_name || 'YouTube Educator'}".`
      : '';

    const prompt = `Analyze this YouTube study video: ${url.trim()}
${metaContext}
Context hint: ${topicHint || subject || 'Cambridge GCE O Level study strategy & STEM'}.
Extract high-yield revision material aligned with Cambridge GCE O Level (${subject || 'STEM'}):
1) Core takeaways and study strategies or concept breakdown
2) 4 flashcards (front/back)
3) 3 multiple-choice quiz questions with 4 options, correctIndex (0-3), and explanation.`;

    const response = await generateWithRetry(
      clients.ai,
      {
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }, { urlContext: {} }],
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              videoTitle: { type: Type.STRING },
              summary: { type: Type.STRING },
              strategies: { type: Type.ARRAY, items: { type: Type.STRING } },
              flashcards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    front: { type: Type.STRING },
                    back: { type: Type.STRING },
                  },
                  required: ['front', 'back'],
                },
              },
              quiz: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['videoTitle', 'summary', 'strategies', 'flashcards', 'quiz'],
          },
        },
      },
      true,
    );
    const parsed = parseAiJson(response.text ?? '{}');
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error, 'Failed to extract quiz and flashcards from YouTube video');
  }
});

// 7. Study-Maxing + Hobby Balance Schedule Generator
app.post('/api/ai/schedule', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { concerns, weakTopics, hobbies, wakeTime, sleepTime, examCountdownDays } = req.body as {
      concerns?: string;
      weakTopics?: string;
      hobbies?: string;
      wakeTime?: string;
      sleepTime?: string;
      examCountdownDays?: number;
    };
    if (!concerns?.trim()) {
      res.status(400).json({ error: 'Please share your study concerns and goals.' });
      return;
    }

    const prompt = `Build an optimized "Study-Maxing + Hobby Balance" daily & weekly routine for a Cambridge GCE O Level student (Physics 5054, Chemistry 5070, Computer Science 2210, Mathematics 4024).
Student concerns: ${concerns}
Weakest topics: ${weakTopics || 'Not specified'}
Hobbies & non-negotiable personal time: ${hobbies || 'Exercise, music, reading'}
Wake time: ${wakeTime || '07:00'}, Sleep time: ${sleepTime || '22:30'}
Days to exams: ${examCountdownDays ?? 45}
Include active recall blocks, past-paper timed sprints, spaced repetition review, meals, breaks, and dedicated hobby blocks so burnout never happens.`;

    const response = await generateWithRetry(clients.ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            strategySummary: { type: Type.STRING },
            studyMaxPrinciples: { type: Type.ARRAY, items: { type: Type.STRING } },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeRange: { type: Type.STRING },
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  technique: { type: Type.STRING },
                },
                required: ['timeRange', 'title', 'category', 'subject', 'technique'],
              },
            },
          },
          required: ['strategySummary', 'studyMaxPrinciples', 'blocks'],
        },
      },
    });
    const parsed = parseAiJson(response.text ?? '{}');
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error, 'Failed to generate study-maxing schedule');
  }
});

// 8. Custom Workbook Problem Set Generator
app.post('/api/ai/workbook', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { subject, topic, difficulty, count } = req.body as {
      subject?: string;
      topic?: string;
      difficulty?: string;
      count?: number;
    };
    const prompt = `Generate ${Math.min(Math.max(count ?? 4, 2), 8)} authentic Cambridge GCE O Level ${subject || 'Physics'} questions on "${topic || 'General Revision'}" at "${difficulty || 'Mixed Paper 1 & 2'}" difficulty. Include marks, command word, mark-scheme keywords, and worked solution.`;

    const response = await generateWithRetry(clients.ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  commandWord: { type: Type.STRING },
                  marks: { type: Type.INTEGER },
                  markSchemeKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  workedSolution: { type: Type.STRING },
                },
                required: ['prompt', 'commandWord', 'marks', 'markSchemeKeywords', 'workedSolution'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });
    res.json(parseAiJson(response.text ?? '{}'));
  } catch (error) {
    handleApiError(res, error, 'Failed to generate workbook');
  }
});

// 9. Grounded Web Research Mode (free-tier compatible via retry/fallback)
app.post('/api/ai/research', async (req, res) => {
  try {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      return;
    }
    const { query } = req.body as { query?: string };
    if (!query?.trim()) {
      res.status(400).json({ error: 'Research query is required.' });
      return;
    }
    const response = await generateWithRetry(
      clients.ai,
      {
        contents: `Conduct thorough Cambridge GCE O Level (5054/5070/2210/4024) academic research on: "${query.trim()}". Provide latest syllabus context, examiner expectations, key formulas/mechanisms, and common pitfalls.`,
        config: {
          tools: [{ googleSearch: {} }, { urlContext: {} }],
        },
      },
      true,
    );
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri));
    res.json({ report: response.text ?? '', sources });
  } catch (error) {
    handleApiError(res, error, 'Web research request failed');
  }
});

// 10. Real YouTube STEM Shorts & Lesson Search (fetches live IDs + verified oEmbed metadata)
app.get('/api/youtube/search', async (req, res) => {
  try {
    const q = String(req.query.q || 'O Level Chemistry Physics shorts').trim();
    const isShorts = req.query.shorts !== 'false';
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      q + (isShorts ? ' #shorts' : ''),
    )}${isShorts ? '&sp=EgIYAQ%253D%253D' : ''}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const htmlRes = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!htmlRes.ok) {
      res.status(502).json({ error: `YouTube search returned HTTP ${htmlRes.status}` });
      return;
    }
    const html = await htmlRes.text();
    const matches = Array.from(html.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g));
    const uniqueIds: string[] = [];
    for (const m of matches) {
      if (!uniqueIds.includes(m[1])) {
        uniqueIds.push(m[1]);
        if (uniqueIds.length >= 6) break;
      }
    }

    const enriched = await Promise.all(
      uniqueIds.map(async (id) => {
        const watchUrl = isShorts
          ? `https://www.youtube.com/shorts/${id}`
          : `https://www.youtube.com/watch?v=${id}`;
        const meta = await fetchYouTubeOEmbed(`https://www.youtube.com/watch?v=${id}`);
        return {
          id,
          title: meta?.title || `STEM Lesson (${id})`,
          channel: meta?.author_name || 'YouTube STEM Educator',
          url: watchUrl,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
        };
      }),
    );

    res.json({ query: q, videos: enriched });
  } catch (error) {
    handleApiError(res, error, 'Live YouTube search failed');
  }
});

// Helper: SSRF-safe public HTTP/HTTPS validator (checks all resolved DNS A/AAAA records)
async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are allowed');
  }
  if (isDisallowedNetworkHost(parsed.hostname)) {
    throw new Error('Access to local or private network addresses is blocked');
  }
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Unable to resolve hostname');
    }
    for (const rec of records) {
      if (isDisallowedNetworkHost(rec.address)) {
        throw new Error('Resolved address is inside a blocked private network');
      }
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('blocked') || err.message.includes('resolve'))) {
      throw err;
    }
    throw new Error('Unable to resolve hostname safely');
  }
  return parsed;
}

async function fetchWithSafeRedirects(
  rawUrl: string,
  headers: Record<string, string>,
  timeoutMs = 9000,
  maxHops = 5,
): Promise<{ upstream: Response; finalUrl: string }> {
  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (let hop = 0; hop <= maxHops; hop++) {
      const res = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual',
        headers,
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) return { upstream: res, finalUrl: currentUrl };
        if (hop === maxHops) throw new Error('Too many redirects');
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafePublicUrl(nextUrl)).toString();
        continue;
      }
      return { upstream: res, finalUrl: currentUrl };
    }
    throw new Error('Too many redirects');
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

// 11. Built-in Browser Web Search (DuckDuckGo HTML + Wikipedia OpenSearch fallback)
app.get('/api/browser/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const results: Array<{ title: string; url: string; snippet: string; source: string }> = [];

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ScholarOS/1.0)',
        },
      });
      clearTimeout(timer);
      if (ddgRes.ok) {
        const html = await ddgRes.text();
        const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        const snipRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
        const links = Array.from(html.matchAll(linkRegex));
        const snips = Array.from(html.matchAll(snipRegex));

        links.slice(0, 8).forEach((m, idx) => {
          let href = decodeHtmlEntities(m[1]);
          if (href.includes('uddg=')) {
            try {
              const parsedRedirect = new URL(href.startsWith('//') ? `https:${href}` : href, 'https://duckduckgo.com');
              href = parsedRedirect.searchParams.get('uddg') || href;
            } catch {
              // keep raw href
            }
          }
          if (href.startsWith('http://') || href.startsWith('https://')) {
            results.push({
              title: stripTags(m[2]) || href,
              url: href,
              snippet: snips[idx] ? stripTags(snips[idx][1]) : '',
              source: 'Web',
            });
          }
        });
      }
    } catch {
      // Fallback to Wikipedia OpenSearch below
    }

    if (results.length < 4) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const wikiRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=6&namespace=0&format=json`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': 'ScholarOS/1.0' },
          },
        );
        clearTimeout(timer);
        if (wikiRes.ok) {
          const data = (await wikiRes.json()) as [string, string[], string[], string[]];
          const titles = data[1] || [];
          const descs = data[2] || [];
          const urls = data[3] || [];
          titles.forEach((t, idx) => {
            const url = urls[idx];
            if (url && !results.some((r) => r.url === url)) {
              results.push({
                title: t,
                url,
                snippet: descs[idx] || 'Wikipedia study reference article',
                source: 'Wikipedia',
              });
            }
          });
        }
      } catch {
        // Return whatever results gathered
      }
    }

    res.json({ query: q, results });
  } catch (error) {
    handleApiError(res, error, 'Web search failed');
  }
});

// 12. Built-in Browser Safe Proxy (strips frame-blocking headers + bridges link clicks to parent BrowserApp)
app.get('/api/browser/proxy', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).send('Missing ?url= parameter');
      return;
    }
    const { upstream, finalUrl } = await fetchWithSafeRedirects(
      rawUrl,
      {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
      },
      9000,
    );

    const contentType = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
    const rawBody = await upstream.text();
    const boundedBody = rawBody.slice(0, 2_000_000);

    if (!contentType.includes('html')) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(boundedBody);
      return;
    }

    const sanitized = boundedBody
      .replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '')
      .replace(/<meta[^>]+http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '');

    const hostHeader = req.get('host');
    const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const proto = forwardedProto || req.protocol || 'https';
    const parentOrigin = hostHeader ? `${proto}://${hostHeader}` : '*';
    const safeFinalUrlForJs = JSON.stringify(finalUrl).replace(/<\//g, '<\\/');

    const bridgeInject = `<base href="${escapeHtml(finalUrl)}" />
<script>
document.addEventListener('click', function(e) {
  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
  if (!a) return;
  var href = a.getAttribute('href') || '';
  if (!href || href.startsWith('#') || /^javascript:/i.test(href)) return;
  e.preventDefault();
  try {
    var abs = new URL(href, ${safeFinalUrlForJs}).toString();
    window.parent.postMessage({ type: 'scholar-browser-navigate', url: abs }, ${JSON.stringify(parentOrigin)});
  } catch (_) {}
}, true);
</script>`;

    const injectedHtml = sanitized.match(/<head[^>]*>/i)
      ? sanitized.replace(/<head[^>]*>/i, (m) => `${m}\n${bridgeInject}`)
      : `${bridgeInject}\n${sanitized}`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(injectedHtml);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to load URL';
    res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8').send(
      `<!doctype html><html><body style="font-family:system-ui;padding:24px;background:#0f172a;color:#e2e8f0">
        <h3>Cannot render webpage inside proxy</h3>
        <p>${escapeHtml(msg)}</p>
        <p style="opacity:0.75;font-size:13px">Try Reader Mode or click Open External in the Scholar Browser toolbar.</p>
      </body></html>`,
    );
  }
});

// 13. Built-in Browser Clean Reader & Text Extractor (for Reader Mode + Save to Finder / Notes)
app.post('/api/browser/extract', async (req, res) => {
  try {
    const { url } = req.body as { url?: string };
    if (!url?.trim()) {
      res.status(400).json({ error: 'URL is required.' });
      return;
    }
    const { upstream, finalUrl } = await fetchWithSafeRedirects(
      url.trim(),
      {
        'User-Agent': 'Mozilla/5.0 (compatible; ScholarOSReader/1.0)',
      },
      8000,
    );
    const target = new URL(finalUrl);
    if (!upstream.ok) {
      res.status(502).json({ error: `Page returned HTTP ${upstream.status}` });
      return;
    }
    const html = (await upstream.text()).slice(0, 1_500_000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripTags(titleMatch[1]) : target.hostname;
    const bodyMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) || html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const rawSection = bodyMatch ? bodyMatch[1] : html;
    const blocks = rawSection
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<\/(p|h1|h2|h3|h4|li|tr|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    const cleaned = decodeHtmlEntities(blocks)
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 24)
      .slice(0, 90)
      .join('\n\n');

    res.json({
      url: finalUrl,
      title: title || target.hostname,
      text: cleaned || stripTags(rawSection).slice(0, 6000),
    });
  } catch (error) {
    handleApiError(res, error, 'Failed to extract webpage text');
  }
});

// 14. Custom Local PyTorch Inference Server Health & Proxy (for ml/local_inference_server.py)
async function parsePyTorchBaseUrl(serverUrl?: string): Promise<URL | null> {
  const base = (serverUrl || 'http://localhost:8008').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(base);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    // Allow explicit loopback for the user's local Python server; block private LAN / metadata IPs
    if (isLoopbackUrl(parsed.toString())) {
      return parsed;
    }
    return await assertSafePublicUrl(parsed.toString());
  } catch {
    return null;
  }
}

app.post('/api/ai/local-pytorch/health', async (req, res) => {
  const { serverUrl } = req.body as { serverUrl?: string };
  const parsed = await parsePyTorchBaseUrl(serverUrl);
  if (!parsed) {
    res.status(400).json({ ok: false, error: 'Invalid PyTorch server URL (must be localhost or a public http/https URL).' });
    return;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const pyRes = await fetch(`${parsed.toString().replace(/\/+$/, '')}/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!pyRes.ok) {
      res.status(200).json({ ok: false, error: `Server responded with HTTP ${pyRes.status}` });
      return;
    }
    const data = (await pyRes.json()) as { ok?: boolean; model?: string; device?: string };
    res.json({ ok: true, model: data.model || 'custom-pytorch', device: data.device || 'cpu' });
  } catch (error) {
    res.status(200).json({
      ok: false,
      error:
        error instanceof Error && error.name === 'AbortError'
          ? 'Health check timed out.'
          : 'Not running at that URL. Start ml/local_inference_server.py on your machine or use In-Browser HF LLM.',
    });
  }
});

app.post('/api/ai/local-pytorch', async (req, res) => {
  try {
    const { serverUrl, prompt, systemPrompt, maxNewTokens, temperature } = req.body as {
      serverUrl?: string;
      prompt?: string;
      systemPrompt?: string;
      maxNewTokens?: number;
      temperature?: number;
    };
    if (!prompt?.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const parsed = await parsePyTorchBaseUrl(serverUrl);
    if (!parsed) {
      res.status(400).json({ error: 'Invalid PyTorch server URL (must be localhost or a public http/https URL).' });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    const pyRes = await fetch(`${parsed.toString().replace(/\/+$/, '')}/generate`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt.trim(),
        system_prompt: systemPrompt || 'You are O Level Scholar LLM trained on Cambridge GCE O Level 5054, 5070, 2210, and 4024.',
        max_new_tokens: typeof maxNewTokens === 'number' ? Math.min(Math.max(32, maxNewTokens), 512) : 256,
        temperature: typeof temperature === 'number' ? Math.min(Math.max(0.05, temperature), 1.2) : 0.35,
      }),
    });
    clearTimeout(timer);
    if (!pyRes.ok) {
      const msg = await pyRes.text();
      res.status(pyRes.status).json({ error: msg || 'PyTorch server error' });
      return;
    }
    const data = (await pyRes.json()) as { text?: string; model?: string };
    res.json({ text: data.text ?? '', model: data.model ?? 'custom-pytorch' });
  } catch (error) {
    res.status(503).json({
      error:
        error instanceof Error && error.name === 'AbortError'
          ? 'Local PyTorch server timed out.'
          : 'Local PyTorch server not running at configured URL. Start ml/local_inference_server.py or use the In-Browser HF LLM.',
    });
  }
});

const ADMIN_DEVICE_ID_RE = /^[A-Za-z0-9_-]{16,128}$/;
const ADMIN_RECEIPT_TTL_SEC = 30 * 24 * 60 * 60;
const ADMIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_RATE_MAX_ATTEMPTS = 8;
const EPHEMERAL_ADMIN_SECRET = crypto.randomBytes(32);
const adminRateBuckets = new Map<string, { count: number; resetAt: number }>();
let claimedAdminRecord: { saltHex: string; hashHex: string } | null = null;
let cachedEnvAdminRecord: { raw: string; saltHex: string; hashHex: string } | null = null;

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_UNLOCK_PASSWORD || '').trim();
}

function getActiveAdminRecord(): { source: 'env' | 'claimed'; saltHex: string; hashHex: string } | null {
  const envPw = getEnvAdminPassword();
  if (envPw.length > 0) {
    if (!cachedEnvAdminRecord || cachedEnvAdminRecord.raw !== envPw) {
      const saltHex = crypto.randomBytes(16).toString('hex');
      const hashHex = crypto.scryptSync(envPw, saltHex, 64).toString('hex');
      cachedEnvAdminRecord = { raw: envPw, saltHex, hashHex };
    }
    return { source: 'env', saltHex: cachedEnvAdminRecord.saltHex, hashHex: cachedEnvAdminRecord.hashHex };
  }
  if (claimedAdminRecord) {
    return { source: 'claimed', ...claimedAdminRecord };
  }
  return null;
}

function verifyPasswordAgainstRecord(candidate: string, record: { saltHex: string; hashHex: string }): boolean {
  try {
    const derived = crypto.scryptSync(candidate, record.saltHex, 64);
    const expected = Buffer.from(record.hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getAdminSigningKey(): Buffer {
  const envSecret = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const envPw = getEnvAdminPassword();
  if (envPw.length > 0) {
    return crypto.createHmac('sha256', 'scholar-os-admin-receipt-v1').update(envPw).digest();
  }
  return EPHEMERAL_ADMIN_SECRET;
}

function signAdminReceipt(deviceId: string): { receipt: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_RECEIPT_TTL_SEC;
  const payload = {
    v: 1,
    deviceId,
    exp,
    method: 'admin' as const,
    tier: 'Owner Admin',
    keyHint: 'ADMIN',
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', getAdminSigningKey()).update(payloadB64).digest('base64url');
  return {
    receipt: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyAdminReceipt(receipt: string, deviceId: string): { exp: number; tier: string; keyHint: string } | null {
  if (typeof receipt !== 'string' || !ADMIN_DEVICE_ID_RE.test(deviceId)) return null;
  const parts = receipt.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', getAdminSigningKey()).update(parts[0]).digest();
    const providedSig = Buffer.from(parts[1], 'base64url');
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      v?: unknown;
      deviceId?: unknown;
      exp?: unknown;
      method?: unknown;
      tier?: unknown;
      keyHint?: unknown;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      parsed.v !== 1 ||
      parsed.method !== 'admin' ||
      parsed.deviceId !== deviceId ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return {
      exp: parsed.exp,
      tier: typeof parsed.tier === 'string' ? parsed.tier : 'Owner Admin',
      keyHint: typeof parsed.keyHint === 'string' ? parsed.keyHint : 'ADMIN',
    };
  } catch {
    return null;
  }
}

function checkAdminRateLimit(req: express.Request): { allowed: boolean; retryAfterSec: number } {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const now = Date.now();
  const bucket = adminRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    adminRateBuckets.set(ip, { count: 1, resetAt: now + ADMIN_RATE_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= ADMIN_RATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function setAdminNoCacheHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

app.use('/admin', (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.get('/api/admin/status', (_req, res) => {
  setAdminNoCacheHeaders(res);
  const active = getActiveAdminRecord();
  res.json({
    configured: Boolean(active),
    source: active ? active.source : 'unconfigured',
  });
});

app.post('/api/admin/claim', (req, res) => {
  setAdminNoCacheHeaders(res);
  const limit = checkAdminRateLimit(req);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ valid: false, error: 'Too many attempts. Try again later.' });
    return;
  }
  const { password, deviceId } = (req.body || {}) as { password?: unknown; deviceId?: unknown };
  if (typeof deviceId !== 'string' || !ADMIN_DEVICE_ID_RE.test(deviceId.trim())) {
    res.status(400).json({ valid: false, error: 'Valid device ID is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ valid: false, error: 'Choose an admin password between 8 and 128 characters.' });
    return;
  }
  // Atomic single-thread check-and-set; env var always takes precedence.
  if (getEnvAdminPassword().length > 0 || claimedAdminRecord !== null) {
    res.status(409).json({ valid: false, error: 'Admin password is already configured. Sign in instead.' });
    return;
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, saltHex, 64).toString('hex');
  claimedAdminRecord = { saltHex, hashHex };
  const signed = signAdminReceipt(deviceId.trim());
  res.json({
    valid: true,
    method: 'admin',
    tier: 'Owner Admin',
    keyHint: 'ADMIN',
    deviceId: deviceId.trim(),
    receipt: signed.receipt,
    expiresAt: signed.expiresAt,
  });
});

app.post('/api/admin/unlock', (req, res) => {
  setAdminNoCacheHeaders(res);
  const limit = checkAdminRateLimit(req);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ valid: false, error: 'Too many failed attempts. Please wait before trying again.' });
    return;
  }
  const { password, deviceId } = (req.body || {}) as { password?: unknown; deviceId?: unknown };
  if (typeof deviceId !== 'string' || !ADMIN_DEVICE_ID_RE.test(deviceId.trim())) {
    res.status(400).json({ valid: false, error: 'Valid device ID is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
    res.status(400).json({ valid: false, error: 'Enter the admin password.' });
    return;
  }
  const active = getActiveAdminRecord();
  if (!active) {
    res.status(409).json({ valid: false, error: 'Admin password is not configured yet. Set it up first.' });
    return;
  }
  if (!verifyPasswordAgainstRecord(password, active)) {
    res.status(401).json({ valid: false, error: 'Incorrect admin password.' });
    return;
  }
  const signed = signAdminReceipt(deviceId.trim());
  res.json({
    valid: true,
    method: 'admin',
    tier: 'Owner Admin',
    keyHint: 'ADMIN',
    deviceId: deviceId.trim(),
    receipt: signed.receipt,
    expiresAt: signed.expiresAt,
  });
});

app.post('/api/admin/verify', (req, res) => {
  setAdminNoCacheHeaders(res);
  const { receipt, deviceId } = (req.body || {}) as { receipt?: unknown; deviceId?: unknown };
  if (typeof receipt !== 'string' || typeof deviceId !== 'string') {
    res.status(400).json({ valid: false, error: 'Receipt and device ID are required.' });
    return;
  }
  const verified = verifyAdminReceipt(receipt, deviceId.trim());
  if (!verified) {
    res.status(401).json({ valid: false, code: 'INVALID_ADMIN_RECEIPT', error: 'Admin session expired or invalid.' });
    return;
  }
  res.json({
    valid: true,
    method: 'admin',
    tier: verified.tier,
    keyHint: verified.keyHint,
    deviceId: deviceId.trim(),
    receipt,
    expiresAt: new Date(verified.exp * 1000).toISOString(),
  });
});

const EPHEMERAL_LICENSE_SECRET = crypto.randomBytes(32).toString('hex');
const LICENSE_RATE_WINDOW_MS = 15 * 60 * 1000;
const LICENSE_RATE_MAX_ATTEMPTS = 25;
const licenseRateBuckets = new Map<string, { count: number; resetAt: number }>();

function getLicenseSigningSecret(): string {
  const explicit = (process.env.LICENSE_SIGNING_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  const sqlPw = (process.env.SQL_PASSWORD || '').trim();
  if (sqlPw.length > 0) {
    return crypto.createHmac('sha256', 'scholar-os-license-receipt-v1').update(sqlPw).digest('hex');
  }
  const adminPw = (process.env.ADMIN_UNLOCK_PASSWORD || '').trim();
  if (adminPw.length > 0) {
    return crypto.createHmac('sha256', 'scholar-os-license-receipt-v1').update(adminPw).digest('hex');
  }
  return EPHEMERAL_LICENSE_SECRET;
}

function checkLicenseRateLimit(req: express.Request): { allowed: boolean; retryAfterSec: number } {
  const forwarded = typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
    : '';
  const ip = forwarded || req.ip || 'unknown';
  const now = Date.now();
  const bucket = licenseRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    licenseRateBuckets.set(ip, { count: 1, resetAt: now + LICENSE_RATE_WINDOW_MS });
    if (licenseRateBuckets.size > 5000) {
      for (const [k, v] of licenseRateBuckets) {
        if (v.resetAt <= now) licenseRateBuckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= LICENSE_RATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function createPostgresLicenseStore(): LicenseBindingStore {
  return {
    async get(bindingKey: string) {
      if (bindingKey.startsWith('key:')) {
        const keyHash = bindingKey.slice(4);
        if (/^[0-9a-f]{64}$/.test(keyHash) && (await isLicenseKeyRevoked(keyHash))) {
          return null;
        }
      }
      const row = await getLicenseBinding(bindingKey);
      if (!row) return null;
      return {
        bindingKey: row.bindingKey,
        deviceId: row.deviceId,
        method: row.method === 'patreon' ? 'patreon' : 'key',
        keyHint: row.keyHint,
        boundAt: row.boundAt instanceof Date ? row.boundAt.toISOString() : String(row.boundAt),
      };
    },
    async createIfAbsent(bindingKey, binding) {
      const result = await createLicenseBindingIfAbsent({
        bindingKey,
        deviceId: binding.deviceId,
        method: binding.method,
        keyHint: binding.keyHint,
      });
      if (result.created || !result.existing) {
        return { created: result.created, existing: null };
      }
      return {
        created: false,
        existing: {
          bindingKey: result.existing.bindingKey,
          deviceId: result.existing.deviceId,
          method: result.existing.method === 'patreon' ? 'patreon' : 'key',
          keyHint: result.existing.keyHint,
          boundAt:
            result.existing.boundAt instanceof Date
              ? result.existing.boundAt.toISOString()
              : String(result.existing.boundAt),
        },
      };
    },
  };
}

app.all('/api/verify-license', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') {
    const limit = checkLicenseRateLimit(req);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        valid: false,
        code: 'RATE_LIMITED',
        error: 'Too many verification attempts. Please wait a few minutes and try again.',
      });
      return;
    }
  }

  let bodyStr: string | undefined;
  let candidateKeyHash: string | null = null;
  if (req.method === 'POST') {
    const rawBody = req.body;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      res.status(400).json({ valid: false, code: 'INVALID_JSON', error: 'Request body must be a JSON object.' });
      return;
    }
    bodyStr = JSON.stringify(rawBody);
    if (bodyStr.length > 8192) {
      res.status(413).json({ valid: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request body too large.' });
      return;
    }
    const maybeKey = (rawBody as { licenseKey?: unknown }).licenseKey;
    if (typeof maybeKey === 'string' && maybeKey.trim().length > 0 && maybeKey.trim().length <= 128) {
      candidateKeyHash = crypto.createHash('sha256').update(maybeKey.trim().toUpperCase()).digest('hex');
    }
  }

  const useSql = Boolean((process.env.SQL_HOST || '').trim());
  const useExternalSupabase = Boolean(
    (process.env.SUPABASE_URL || '').trim() && (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  );

  const hashList = String(process.env.LICENSE_KEY_HASHES || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[0-9a-f]{64}$/.test(s));

  if (useSql && req.method === 'POST') {
    try {
      if (candidateKeyHash) {
        const matched = await findActiveLicenseKeyHash(candidateKeyHash);
        if (matched && !hashList.includes(matched)) {
          hashList.push(matched);
        } else if (hashList.length === 0 && !(process.env.LICENSE_KEYS || '').trim()) {
          if (await hasAnyActiveLicenseKeys()) {
            // Distinct non-matching placeholder so verify-license returns 401 INVALID_KEY instead of 503
            hashList.push('0'.repeat(64));
          }
        }
      }
    } catch (err) {
      console.error('License key lookup failed:', err);
      res.status(503).json({
        valid: false,
        code: 'STORE_UNAVAILABLE',
        error: 'License verification service is temporarily unavailable. Please try again shortly.',
      });
      return;
    }
  }

  const forwardedProto = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0]?.trim()
    : '';
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol || 'http';
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0]?.trim()
    : '';
  const host = forwardedHost || req.headers.host || 'localhost:3000';

  const headers = new Headers();
  if (typeof req.headers.origin === 'string') headers.set('origin', req.headers.origin);
  if (req.method === 'POST') headers.set('content-type', 'application/json');

  const webReq = new Request(`${proto}://${host}/api/verify-license`, {
    method: req.method,
    headers,
    body: req.method === 'POST' ? bodyStr : undefined,
  });

  const env: VerifyLicenseEnv = {
    LICENSE_SIGNING_SECRET: getLicenseSigningSecret(),
    LICENSE_ALLOWED_ORIGIN: process.env.LICENSE_ALLOWED_ORIGIN,
    LICENSE_KEYS: process.env.LICENSE_KEYS,
    LICENSE_KEY_HASHES: hashList.join(','),
    LICENSE_TTL_SECONDS: process.env.LICENSE_TTL_SECONDS,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    PATREON_CLIENT_ID: process.env.PATREON_CLIENT_ID,
    PATREON_CLIENT_SECRET: process.env.PATREON_CLIENT_SECRET,
    PATREON_REDIRECT_URI: process.env.PATREON_REDIRECT_URI,
    PATREON_CAMPAIGN_ID: process.env.PATREON_CAMPAIGN_ID,
  };

  const injectedStore = !useExternalSupabase && useSql ? createPostgresLicenseStore() : undefined;
  const webRes = await handleVerifyLicenseRequest(webReq, env, injectedStore);
  webRes.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const text = await webRes.text();
  res.status(webRes.status).send(text);
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  let useVite = process.env.NODE_ENV !== 'production';
  if (useVite) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'))) {
        useVite = false;
      } else {
        throw err;
      }
    }
  }
  if (!useVite) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`O Level Scholar OS running at http://0.0.0.0:${port}`);
  });
}

startServer();
