import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  AiBrain01Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Attachment01Icon,
  BookOpen01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Copy01Icon,
  CpuIcon,
  Database01Icon,
  Delete02Icon,
  Download01Icon,
  File02Icon,
  Image01Icon,
  MagicWand01Icon,
  Note01Icon,
  Pdf01Icon,
  RefreshIcon,
  Settings01Icon,
  SidebarLeftIcon,
  SparklesIcon,
  StopIcon,
  Tick01Icon,
  Upload01Icon,
  WifiOff01Icon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import { Switch } from '@/src/components/ui/switch';
import { cn } from '@/src/lib/utils';
import type { NoteItem } from '../../data/scholarSeed';
import {
  AGENT_TEMPLATES,
  BUILTIN_PERSONA_SPRITES,
  createAgentFromTemplate,
  PIXEL_SPRITE_OPTIONS,
  type CustomAiAgent,
  type PixelSpriteId,
} from '../../utils/aiAgents';
import { parseStudyDocument, type ParsedImageAsset } from '../../utils/documentParser';
import {
  checkPersistentStorage,
  clearLocalModelCache,
  DEFAULT_PROVIDER_MODELS,
  FEATURED_OFFLINE_MODEL_IDS,
  fetchAiProviderStatus,
  formatProviderLabel,
  generateLocalChat,
  getBrowserStorageEstimate,
  getLocalModelSnapshot,
  initLocalModel,
  inspectCachedModels,
  isValidModelSlug,
  LOCAL_HF_PRESETS,
  LOCAL_TEXT_PRESETS,
  LOCAL_VISION_PRESETS,
  migrateVisionModelId,
  queryCloudProvider,
  queryPyTorchServer,
  requestPersistentStorage,
  resolveModelPreset,
  runLocalVision,
  stopLocalGeneration,
  subscribeLocalModel,
  unloadLocalModel,
  type AiProviderStatus,
  type CachedModelInfo,
  type ChatTurn,
  type CloudAttachment,
  type CloudProviderId,
  type LocalComputeDevice,
  type LocalModelSnapshot,
} from '../../utils/localLlm';
import { formatMegabytes } from '../../utils/localModelHelpers';
import {
  ADAPTIVE_AGENT_OPTIONS,
  detectDeviceSpecs,
  getRecommendedAgent,
  resolveAgentBackend,
  type AdaptiveAgentOption,
  type DeviceHardwareSpecs,
} from '../../utils/deviceSpecs';
import { PixelAgentIcon } from '../PixelAgentIcon';
import { soundFx } from '../../utils/soundFx';
import type {
  AiEngineMode,
  ChatAttachmentPreview,
  ChatMessage,
  ChatSession,
  ScholarState,
} from '../../utils/storage';
import {
  buildAcademicSystemInstruction,
  getAcademicProfileSummary,
  getTailoredPersonaLabel,
  getTailoredStarterPrompts,
} from '../../utils/academicProfile';
import { formatEstimateMemoryLabel } from '../../utils/utilityAppHelpers';

interface AiChatAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onOpenApp?: (appId: string) => void;
}

type StudioTab = 'chat' | 'vision' | 'tools';

interface PendingAttachment {
  id: string;
  name: string;
  kind: 'image' | 'pdf';
  pageCount: number;
  scannedPageCount: number;
  extractedText: string;
  images: ParsedImageAsset[];
  rawPdfBase64?: string;
}

interface PersonaOption {
  id: string;
  label: string;
  subject: NoteItem['subject'];
  systemPrompt: string;
}

const PERSONAS: PersonaOption[] = [
  {
    id: 'coach',
    label: 'O Level Coach',
    subject: 'Physics',
    systemPrompt:
      'You are an accurate, concise Cambridge GCE O Level tutor for Physics (5054), Chemistry (5070), Computer Science (2210), and Mathematics (4024). Use clear steps, SI units, and mark-scheme keywords.',
  },
  {
    id: 'physics',
    label: 'Physics 5054',
    subject: 'Physics',
    systemPrompt:
      'You are a Cambridge GCE O Level Physics (5054) tutor. State formulas first, substitute clearly with SI units, show final answers to 2-3 significant figures, and highlight examiner command-word phrasing.',
  },
  {
    id: 'chemistry',
    label: 'Chemistry 5070',
    subject: 'Chemistry',
    systemPrompt:
      'You are a Cambridge GCE O Level Chemistry (5070) tutor. Include balanced chemical or ionic equations with state symbols where relevant, clear molar steps, and exact qualitative analysis observations.',
  },
  {
    id: 'cs',
    label: 'CS 2210',
    subject: 'Computer Science',
    systemPrompt:
      'You are a Cambridge GCE O Level Computer Science (2210) tutor. Use official Cambridge pseudocode syntax (DECLARE, INPUT, OUTPUT, IF...THEN...ELSE...ENDIF, FOR...NEXT, WHILE...ENDWHILE), binary/hex conversions, and trace-table clarity.',
  },
  {
    id: 'maths',
    label: 'Maths 4024',
    subject: 'Mathematics',
    systemPrompt:
      'You are a Cambridge GCE O Level Mathematics (4024) tutor. Show clean step-by-step algebraic working, check answers, and keep rounding precise (3 s.f. or 1 d.p. for angles).',
  },
  {
    id: 'grader',
    label: 'Mark-Scheme Grader',
    subject: 'Physics',
    systemPrompt:
      'You are a strict Cambridge GCE O Level examiner. Grade student answers against likely mark-scheme points, list missing keywords, and provide a concise full-mark model answer.',
  },
];

const STARTER_PROMPTS: Array<{ tag: string; title: string; prompt: string }> = [
  {
    tag: 'Physics 5054',
    title: 'Electromagnetic induction',
    prompt: 'Explain Faraday law and Lenz law with one 3-mark O Level example of a magnet dropped into a coil.',
  },
  {
    tag: 'Chemistry 5070',
    title: 'Titration moles',
    prompt: '25.0 cm³ of 0.12 mol/dm³ NaOH is neutralized by 15.0 cm³ of H2SO4. Find the concentration of the acid step by step.',
  },
  {
    tag: 'CS 2210',
    title: 'Pseudocode array scan',
    prompt: 'Write a short Cambridge 2210 pseudocode procedure to find the highest and lowest score in an array of 10 marks.',
  },
  {
    tag: 'Maths 4024',
    title: 'Quadratic turning point',
    prompt: 'Complete the square for y = 2x^2 - 12x + 11 and state the coordinates of the minimum point.',
  },
];

const STUDY_TOOLS: Array<{
  id: string;
  tag: string;
  title: string;
  description: string;
  personaId: string;
  template: string;
}> = [
  {
    id: 'explain',
    tag: 'Concept',
    title: 'Explain Concept',
    description: 'Break down a syllabus concept with definitions, intuition, and an exam example.',
    personaId: 'coach',
    template: 'Explain this O Level concept clearly with mark-scheme keywords and 1 short example:\n\nTopic: ',
  },
  {
    id: 'equation',
    tag: 'Maths / Physics',
    title: 'Solve Equation Step-by-Step',
    description: 'Formula, unit conversion, substitution, and rounding to 3 significant figures.',
    personaId: 'maths',
    template: 'Solve the following step by step, stating the formula first and showing all units/rounding:\n\nProblem: ',
  },
  {
    id: 'flashcards',
    tag: 'Active Recall',
    title: 'Convert Notes to Flashcards',
    description: 'Turn pasted revision text into crisp Front / Back Q&A recall cards.',
    personaId: 'coach',
    template: 'Convert these study notes into 6 concise O Level flashcards (Front: question, Back: mark-scheme answer):\n\n',
  },
  {
    id: 'grade',
    tag: 'Examiner',
    title: 'Grade My Answer',
    description: 'Score your draft answer against likely Cambridge mark-scheme points and traps.',
    personaId: 'grader',
    template: 'Question (marks): \n\nMy draft answer: \n\nGrade my answer strictly, list missing keywords, and write a full-mark model answer.',
  },
  {
    id: 'cheatsheet',
    tag: 'Revision',
    title: 'Single-Page Cheat Sheet',
    description: 'Compact formulas, definitions, diagrams to remember, and common mistakes.',
    personaId: 'coach',
    template: 'Build a compact single-page O Level cheat sheet with key formulas, definitions, and 3 common examiner traps for:\n\nTopic: ',
  },
  {
    id: 'pseudocode',
    tag: 'CS 2210',
    title: 'Cambridge 2210 Pseudocode',
    description: 'Generate structured pseudocode with a quick trace table and test boundary cases.',
    personaId: 'cs',
    template: 'Write official Cambridge 2210 pseudocode (with DECLARE, INPUT/OUTPUT, and comments) plus a short trace table for:\n\nTask: ',
  },
];

const ENGINE_OPTIONS: Array<{ id: AiEngineMode; label: string }> = [
  { id: 'local-hf', label: 'On-Device Local (CPU / WebGPU)' },
  { id: 'auto', label: 'Auto (Cloud + Local)' },
  { id: 'cloud-gemini', label: 'Gemini API' },
  { id: 'groq', label: 'Groq API' },
  { id: 'claude', label: 'Claude API' },
  { id: 'openrouter', label: 'OpenRouter API' },
  { id: 'openai-compat', label: 'OpenAI-Compatible' },
  { id: 'pytorch-server', label: 'Local PyTorch Server' },
];

const DEVICE_OPTIONS: Array<{ id: LocalComputeDevice; label: string }> = [
  { id: 'wasm', label: 'CPU' },
  { id: 'auto', label: 'Auto' },
  { id: 'webgpu', label: 'WebGPU' },
];

const FLORENCE_TASKS: Array<{ id: string; label: string }> = [
  { id: '<OCR>', label: 'OCR Text Extraction (<OCR>)' },
  { id: '<MORE_DETAILED_CAPTION>', label: 'Detailed Diagram Description' },
  { id: '<DETAILED_CAPTION>', label: 'Standard Caption' },
];

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
      return (
        <code
          key={key}
          className="rounded bg-slate-900/10 dark:bg-white/15 px-1 py-0.5 font-mono text-[11px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
      return (
        <strong key={key} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={key}>{tok}</React.Fragment>;
  });
}

function renderSafeMarkdown(content: string): React.ReactNode {
  if (!content) return null;
  const segments = content.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, sIdx) => {
    if (seg.startsWith('```') && seg.endsWith('```') && seg.length >= 6) {
      const inner = seg.slice(3, -3);
      const nl = inner.indexOf('\n');
      const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
      const code = nl >= 0 ? inner.slice(nl + 1) : inner;
      return (
        <div
          key={`code-${sIdx}`}
          className="my-2 overflow-hidden rounded-lg border border-slate-700/60 bg-slate-950 text-slate-100"
        >
          {lang && (
            <div className="border-b border-slate-800 px-3 py-1 font-mono text-[10px] uppercase tracking-wide text-slate-400">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed">{code}</pre>
        </div>
      );
    }

    const lines = seg.split('\n');
    const nodes: React.ReactNode[] = [];
    let listItems: React.ReactNode[] = [];
    let listOrdered = false;

    const flushList = (idx: number) => {
      if (listItems.length === 0) return;
      if (listOrdered) {
        nodes.push(
          <ol key={`ol-${sIdx}-${idx}`} className="my-1.5 list-decimal pl-5 space-y-1">
            {listItems}
          </ol>,
        );
      } else {
        nodes.push(
          <ul key={`ul-${sIdx}-${idx}`} className="my-1.5 list-disc pl-5 space-y-1">
            {listItems}
          </ul>,
        );
      }
      listItems = [];
    };

    lines.forEach((line, lIdx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList(lIdx);
        return;
      }
      const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        flushList(lIdx);
        const level = heading[1].length;
        nodes.push(
          <p
            key={`h-${sIdx}-${lIdx}`}
            className={cn(
              'font-semibold tracking-tight mt-2.5 mb-1',
              level === 1 ? 'text-sm' : level === 2 ? 'text-[13px]' : 'text-xs',
            )}
          >
            {renderInlineMarkdown(heading[2], `hi-${sIdx}-${lIdx}`)}
          </p>,
        );
        return;
      }
      const ul = trimmed.match(/^[-*•]\s+(.*)$/);
      if (ul) {
        if (listItems.length > 0 && listOrdered) flushList(lIdx);
        listOrdered = false;
        listItems.push(
          <li key={`li-${sIdx}-${lIdx}`}>{renderInlineMarkdown(ul[1], `uli-${sIdx}-${lIdx}`)}</li>,
        );
        return;
      }
      const ol = trimmed.match(/^\d+[.)]\s+(.*)$/);
      if (ol) {
        if (listItems.length > 0 && !listOrdered) flushList(lIdx);
        listOrdered = true;
        listItems.push(
          <li key={`oli-${sIdx}-${lIdx}`}>{renderInlineMarkdown(ol[1], `oli-${sIdx}-${lIdx}`)}</li>,
        );
        return;
      }
      flushList(lIdx);
      nodes.push(
        <p key={`p-${sIdx}-${lIdx}`} className="my-1 leading-relaxed whitespace-pre-wrap">
          {renderInlineMarkdown(line, `pi-${sIdx}-${lIdx}`)}
        </p>,
      );
    });
    flushList(lines.length);
    return <React.Fragment key={`seg-${sIdx}`}>{nodes}</React.Fragment>;
  });
}

function makeSessionTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Study Chat';
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}

function isCloudEngine(engine: AiEngineMode): boolean {
  return (
    engine === 'cloud-gemini' ||
    engine === 'groq' ||
    engine === 'claude' ||
    engine === 'openrouter' ||
    engine === 'openai-compat'
  );
}

export const AiChatApp: React.FC<AiChatAppProps> = ({ state, updateState, onOpenApp }) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('chat');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    state.chatSessions[0]?.id ?? null,
  );
  const [draftPersona, setDraftPersona] = useState<string>('coach');
  const [input, setInput] = useState('');
  const [visionPrompt, setVisionPrompt] = useState(
    'Extract all text, formulas, and describe any diagram or graph in O Level study note format.',
  );
  const [florenceTask, setFlorenceTask] = useState<string>('<OCR>');
  const [visionResult, setVisionResult] = useState<{ text: string; engine: string } | null>(null);
  const [maxTokens, setMaxTokens] = useState<number>(256);
  const [busy, setBusy] = useState(false);
  const [parsingFiles, setParsingFiles] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVisionAction, setNeedsVisionAction] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [appendTargetMsgId, setAppendTargetMsgId] = useState<string | null>(null);
  const [appendNoteId, setAppendNoteId] = useState<string>(state.notes[0]?.id ?? '');

  const [modelSnap, setModelSnap] = useState<LocalModelSnapshot>(() => getLocalModelSnapshot());
  const [storageEst, setStorageEst] = useState<{ usageMb: number; quotaMb: number } | null>(null);
  const [cachedModels, setCachedModels] = useState<Record<string, CachedModelInfo>>({});
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [checkingCache, setCheckingCache] = useState(false);

  const [agentDialogOpen, setAgentDialogOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('');
  const [newAgentSubject, setNewAgentSubject] = useState<NoteItem['subject']>('Physics');
  const [newAgentSprite, setNewAgentSprite] = useState<PixelSpriteId>('claude');
  const [newAgentColor, setNewAgentColor] = useState('#e07a5f');
  const [newAgentPrompt, setNewAgentPrompt] = useState('');

  const [providerStatus, setProviderStatus] = useState<AiProviderStatus>({
    gemini: false,
    groq: false,
    claude: false,
    openrouter: false,
    openaiCompat: false,
    models: DEFAULT_PROVIDER_MODELS,
  });
  const [providersLoaded, setProvidersLoaded] = useState(false);
  const [deviceSpecs, setDeviceSpecs] = useState<DeviceHardwareSpecs | null>(null);
  const [showAllAgents, setShowAllAgents] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const activeRunIsLocalRef = useRef(false);
  const streamingRef = useRef('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCacheStatus = async () => {
    setCheckingCache(true);
    try {
      const ids = Array.from(
        new Set([...FEATURED_OFFLINE_MODEL_IDS, ...LOCAL_HF_PRESETS.map((p) => p.id)]),
      );
      const map = await inspectCachedModels(ids);
      const lowered: Record<string, CachedModelInfo> = {};
      for (const [k, v] of Object.entries(map)) {
        lowered[k.toLowerCase()] = v;
      }
      setCachedModels(lowered);
    } finally {
      setCheckingCache(false);
    }
  };

  useEffect(() => subscribeLocalModel(setModelSnap), []);

  useEffect(() => {
    let mounted = true;
    void requestPersistentStorage().then(() =>
      checkPersistentStorage().then((persisted) => {
        if (mounted) setStoragePersisted(persisted);
      }),
    );
    void refreshCacheStatus();
    void getBrowserStorageEstimate().then((est) => {
      if (mounted) setStorageEst(est);
    });
    void detectDeviceSpecs().then((specs) => {
      if (mounted) setDeviceSpecs(specs);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (modelSnap.status === 'ready') {
      void refreshCacheStatus();
    }
  }, [modelSnap.status, modelSnap.modelId]);

  useEffect(() => {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (state.offlineOnlyMode || state.aiEngine === 'local-hf' || !online) {
      setProvidersLoaded(true);
      return;
    }
    let mounted = true;
    void fetchAiProviderStatus(state.offlineOnlyMode).then((status) => {
      if (mounted) {
        setProviderStatus(status);
        setProvidersLoaded(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, [state.offlineOnlyMode, state.aiEngine]);

  useEffect(() => {
    if (!appendNoteId && state.notes[0]?.id) {
      setAppendNoteId(state.notes[0].id);
    }
  }, [state.notes, appendNoteId]);

  const sessions = useMemo(
    () => [...state.chatSessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [state.chatSessions],
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );

  const currentPersonaId = activeSession?.persona ?? draftPersona;

  const currentPersona = useMemo(
    () => PERSONAS.find((p) => p.id === currentPersonaId) ?? PERSONAS[0],
    [currentPersonaId],
  );

  const currentAgent = useMemo(() => {
    const custom = state.customAgents.find((a) => a.id === currentPersonaId);
    if (custom) {
      return {
        id: custom.id,
        name: custom.name,
        role: custom.role,
        subject: custom.subject,
        sprite: custom.sprite,
        color: custom.color,
        systemPrompt: custom.systemPrompt,
        isCustom: true,
      };
    }
    const visual = BUILTIN_PERSONA_SPRITES[currentPersona.id] ?? BUILTIN_PERSONA_SPRITES.coach;
    return {
      id: currentPersona.id,
      name: getTailoredPersonaLabel(currentPersona.id, state.academicProfile),
      role: visual.role,
      subject: currentPersona.subject,
      sprite: visual.sprite,
      color: visual.color,
      systemPrompt: currentPersona.systemPrompt,
      isCustom: false,
    };
  }, [state.customAgents, currentPersonaId, currentPersona, state.academicProfile]);

  const profileSummary = useMemo(
    () => getAcademicProfileSummary(state.academicProfile),
    [state.academicProfile],
  );

  const effectiveSystemPrompt = useMemo(
    () => buildAcademicSystemInstruction(currentAgent.systemPrompt, state.academicProfile),
    [currentAgent.systemPrompt, state.academicProfile],
  );

  const tailoredStarters = useMemo(
    () => getTailoredStarterPrompts(state.academicProfile),
    [state.academicProfile],
  );

  const selectedTextPreset = useMemo(
    () => resolveModelPreset(state.localHfModelId),
    [state.localHfModelId],
  );

  const effectiveVisionModelId = useMemo(
    () => migrateVisionModelId(state.localVisionModelId),
    [state.localVisionModelId],
  );

  const selectedVisionPreset = useMemo(
    () => resolveModelPreset(effectiveVisionModelId),
    [effectiveVisionModelId],
  );

  const isTextPresetMatch = useMemo(
    () => LOCAL_TEXT_PRESETS.some((p) => p.id.toLowerCase() === state.localHfModelId.trim().toLowerCase()),
    [state.localHfModelId],
  );

  const isCurrentTextLoaded =
    modelSnap.status === 'ready' &&
    modelSnap.modelId.toLowerCase() === state.localHfModelId.trim().toLowerCase() &&
    (state.localHfDevice === 'auto' || modelSnap.device === state.localHfDevice);

  const isCurrentVisionLoaded =
    modelSnap.status === 'ready' &&
    modelSnap.modelId.toLowerCase() === effectiveVisionModelId.toLowerCase() &&
    (state.localHfDevice === 'auto' || modelSnap.device === state.localHfDevice);

  const isAnyVisionLoaded = modelSnap.status === 'ready' && modelSnap.modality === 'vision';
  const isAnyTextLoaded = modelSnap.status === 'ready' && modelSnap.modality === 'text';

  const isLocalActive =
    modelSnap.status === 'loading' || modelSnap.status === 'ready' || modelSnap.status === 'generating';

  const cpuCores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : null;

  const isCrossOriginIsolated =
    typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false;

  const memoryLabel = formatEstimateMemoryLabel(modelSnap.memoryMb, storageEst);

  const activeRuntimeBadge = useMemo(() => {
    if (state.aiEngine === 'local-hf') {
      const dev =
        state.localHfDevice === 'wasm'
          ? 'CPU (WASM)'
          : state.localHfDevice === 'webgpu'
          ? 'WebGPU'
          : modelSnap.device === 'webgpu'
          ? 'WebGPU'
          : 'CPU / Auto';
      const activeLabel =
        modelSnap.status === 'ready'
          ? resolveModelPreset(modelSnap.modelId).label
          : selectedTextPreset.label;
      return `${activeLabel} · ${dev}`;
    }
    if (state.aiEngine === 'cloud-gemini') return `Gemini · ${state.geminiModel}`;
    if (state.aiEngine === 'groq') return `Groq · ${state.groqModel}`;
    if (state.aiEngine === 'claude') return `Claude · ${state.claudeModel}`;
    if (state.aiEngine === 'openrouter') return `OpenRouter · ${state.openrouterModel}`;
    if (state.aiEngine === 'openai-compat') return `OpenAI-Compat · ${state.openaiCompatModel}`;
    if (state.aiEngine === 'pytorch-server') return 'Local PyTorch Server';
    if (modelSnap.status === 'ready') {
      return `Auto · ${resolveModelPreset(modelSnap.modelId).label} (${modelSnap.device === 'webgpu' ? 'WebGPU' : 'CPU'})`;
    }
    return 'Auto · Cloud + Local';
  }, [
    state.aiEngine,
    state.localHfDevice,
    state.geminiModel,
    state.groqModel,
    state.claudeModel,
    state.openrouterModel,
    state.openaiCompatModel,
    selectedTextPreset.label,
    modelSnap.device,
    modelSnap.status,
    modelSnap.modelId,
  ]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && activeTab === 'chat') {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeSession?.messages.length, streamingText, busy, activeTab]);

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, 4);
    if (files.length === 0) return;
    setParsingFiles(true);
    setErrorMsg(null);
    setNeedsVisionAction(false);
    try {
      const parsedItems: PendingAttachment[] = [];
      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isAllowed =
          file.type.startsWith('image/') ||
          file.type === 'application/pdf' ||
          /\.(png|jpe?g|webp|pdf)$/.test(lower);
        if (!isAllowed) {
          setErrorMsg(`Skipped "${file.name}" — attach PNG, JPG, WEBP, or PDF files here.`);
          continue;
        }
        const parsed = await parseStudyDocument(file, {
          renderAllPdfPages: false,
          maxPdfTextPages: 12,
          maxRenderedPages: 4,
          maxImageEdge: 1024,
        });
        parsedItems.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: parsed.fileName,
          kind: parsed.kind === 'pdf' ? 'pdf' : 'image',
          pageCount: parsed.pageCount,
          scannedPageCount: parsed.scannedPageCount,
          extractedText: parsed.extractedText,
          images: parsed.images,
          rawPdfBase64: parsed.rawPdfBase64,
        });
      }
      if (parsedItems.length > 0) {
        soundFx.playDockTap();
        setPendingAttachments((prev) => [...prev, ...parsedItems].slice(0, 4));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse attached file.');
    } finally {
      setParsingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleNewChat = () => {
    if (busy) return;
    soundFx.playDockTap();
    setActiveSessionId(null);
    setActiveTab('chat');
    setErrorMsg(null);
    setNeedsVisionAction(false);
    setSavedNotice(null);
    setInput('');
    setPendingAttachments([]);
    textareaRef.current?.focus();
  };

  const handleDeleteSession = (id: string) => {
    soundFx.playDockTap();
    updateState((prev) => ({
      ...prev,
      chatSessions: prev.chatSessions.filter((s) => s.id !== id),
    }));
    if (activeSessionId === id) {
      const remaining = sessions.filter((s) => s.id !== id);
      setActiveSessionId(remaining[0]?.id ?? null);
    }
  };

  const handleClearActive = () => {
    if (!activeSession || busy) return;
    soundFx.playDockTap();
    updateState((prev) => ({
      ...prev,
      chatSessions: prev.chatSessions.map((s) =>
        s.id === activeSession.id
          ? { ...s, messages: [], updatedAt: new Date().toISOString() }
          : s,
      ),
    }));
    setErrorMsg(null);
  };

  const handlePersonaChange = (personaId: string) => {
    setDraftPersona(personaId);
    if (activeSession) {
      updateState((prev) => ({
        ...prev,
        chatSessions: prev.chatSessions.map((s) =>
          s.id === activeSession.id ? { ...s, persona: personaId } : s,
        ),
      }));
    }
  };

  const handleAddTemplateAgent = (tpl: (typeof AGENT_TEMPLATES)[number]) => {
    soundFx.playSuccess();
    const created = createAgentFromTemplate(tpl);
    updateState((prev) => ({
      ...prev,
      customAgents: [...prev.customAgents, created],
    }));
    handlePersonaChange(created.id);
    showNotice(`Added agent "${created.name}".`);
  };

  const handleCreateCustomAgent = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAgentName.trim();
    if (!name) return;
    soundFx.playSuccess();
    const created: CustomAiAgent = {
      id: `agent-custom-${Date.now().toString(36)}`,
      name: name.slice(0, 40),
      role: (newAgentRole.trim() || 'Custom study agent').slice(0, 48),
      subject: newAgentSubject,
      sprite: newAgentSprite,
      color: newAgentColor,
      systemPrompt:
        newAgentPrompt.trim() ||
        `You are ${name}, a concise, accurate study agent inside Scholar OS.`,
      createdAt: new Date().toISOString(),
    };
    updateState((prev) => ({
      ...prev,
      customAgents: [...prev.customAgents, created],
    }));
    handlePersonaChange(created.id);
    setAgentDialogOpen(false);
    setNewAgentName('');
    setNewAgentRole('');
    setNewAgentPrompt('');
    showNotice(`Created agent "${created.name}".`);
  };

  const handleDeleteCustomAgent = (agentId: string) => {
    soundFx.playDockTap();
    updateState((prev) => ({
      ...prev,
      customAgents: prev.customAgents.filter((a) => a.id !== agentId),
    }));
    if (currentPersonaId === agentId) {
      handlePersonaChange('coach');
    }
  };

  const handleLoadLocal = async (
    targetModelId: string,
    deviceOverride?: LocalComputeDevice,
    maxThreads?: number,
  ) => {
    soundFx.playDockTap();
    setErrorMsg(null);
    setNeedsVisionAction(false);
    const resolvedTargetId = migrateVisionModelId(targetModelId);
    if (resolvedTargetId !== targetModelId.trim() && targetModelId.trim() === state.localVisionModelId.trim()) {
      updateState((prev) => ({ ...prev, localVisionModelId: resolvedTargetId }));
    }
    try {
      await initLocalModel(
        resolvedTargetId,
        'auto',
        deviceOverride ?? state.localHfDevice,
        state.offlineOnlyMode,
        maxThreads,
      );
      soundFx.playSuccess();
      const [est] = await Promise.all([getBrowserStorageEstimate(), refreshCacheStatus()]);
      setStorageEst(est);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load on-device model.');
    }
  };

  const handleInstallAdaptiveAgent = (option: AdaptiveAgentOption) => {
    if (!deviceSpecs) {
      void handleLoadLocal(option.modelId);
      return;
    }
    const backend = resolveAgentBackend(option, deviceSpecs);
    updateState((prev) => ({
      ...prev,
      aiEngine: prev.aiEngine === 'auto' || prev.aiEngine === 'local-hf' ? prev.aiEngine : 'local-hf',
      ...(option.modality === 'vision'
        ? { localVisionModelId: option.modelId }
        : { localHfModelId: option.modelId }),
      localHfDevice: backend.device,
    }));
    void handleLoadLocal(option.modelId, backend.device, backend.threads);
  };

  const handleUnloadLocal = () => {
    soundFx.playDockTap();
    unloadLocalModel();
  };

  const handleClearCache = async () => {
    soundFx.playDockTap();
    unloadLocalModel();
    const cleared = await clearLocalModelCache();
    const [est] = await Promise.all([getBrowserStorageEstimate(), refreshCacheStatus()]);
    setStorageEst(est);
    showNotice(cleared ? 'Cleared cached local AI model weights.' : 'No cached model weights found.');
  };

  const handleStop = () => {
    soundFx.playDockTap();
    if (activeRunIsLocalRef.current) {
      stopLocalGeneration();
    } else {
      abortRef.current?.abort();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const saveTextAsNewNote = (title: string, content: string) => {
    soundFx.playSuccess();
    const newNote: NoteItem = {
      id: `note-ai-${Date.now()}`,
      title: title.slice(0, 68),
      subject: currentAgent.subject,
      topic: currentAgent.name,
      content,
      isCheatSheet: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    updateState((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
    setAppendNoteId(newNote.id);
    showNotice(`Saved "${newNote.title}" to Notes Vault.`);
  };

  const appendTextToNote = (noteId: string, content: string) => {
    const target = state.notes.find((n) => n.id === noteId);
    if (!target) return;
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              content: `${n.content.trimEnd()}\n\n---\n\n${content.trim()}`,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : n,
      ),
    }));
    setAppendTargetMsgId(null);
    showNotice(`Appended reply to "${target.title}".`);
  };

  const handleSaveTranscript = () => {
    if (!activeSession || activeSession.messages.length === 0) return;
    const transcript = activeSession.messages
      .map((m) => `### ${m.role === 'user' ? 'Student' : m.engineLabel || 'Tutor'}\n${m.content}`)
      .join('\n\n---\n\n');
    saveTextAsNewNote(`Chat: ${activeSession.title}`, transcript);
  };

  const resolveCloudProvider = (): { provider: CloudProviderId | 'auto'; model?: string } => {
    const engine = state.aiEngine;
    if (engine === 'cloud-gemini') return { provider: 'gemini', model: state.geminiModel };
    if (engine === 'groq') return { provider: 'groq', model: state.groqModel };
    if (engine === 'claude') return { provider: 'claude', model: state.claudeModel };
    if (engine === 'openrouter') return { provider: 'openrouter', model: state.openrouterModel };
    if (engine === 'openai-compat') return { provider: 'openai-compat', model: state.openaiCompatModel };
    return { provider: 'auto' };
  };

  const buildPayloadForAttachments = (atts: PendingAttachment[], basePrompt: string) => {
    const imageAssets: ParsedImageAsset[] = atts.flatMap((a) => a.images).slice(0, 4);
    const extractedBlocks = atts
      .filter((a) => a.extractedText.trim().length > 0)
      .map((a) => `[Attached ${a.kind.toUpperCase()}: ${a.name}]\n${a.extractedText.slice(0, 12_000)}`);

    const fullPrompt =
      extractedBlocks.length > 0
        ? `${basePrompt}\n\n${extractedBlocks.join('\n\n')}`
        : basePrompt;

    const cloudAttachments: CloudAttachment[] = imageAssets.map((img) => ({
      mimeType: img.mimeType,
      base64: img.base64,
      name: img.name,
    }));

    // Include raw PDF block when small and no rendered images were needed (for Gemini/Claude native PDF reading)
    if (cloudAttachments.length === 0) {
      for (const a of atts) {
        if (a.kind === 'pdf' && a.rawPdfBase64 && cloudAttachments.length < 2) {
          cloudAttachments.push({
            mimeType: 'application/pdf',
            base64: a.rawPdfBase64,
            name: a.name,
          });
        }
      }
    }

    const previews: ChatAttachmentPreview[] = atts.map((a) => {
      const thumb = a.images[0]?.thumbnailDataUrl;
      return {
        id: a.id,
        name: a.name,
        kind: a.kind,
        pageCount: a.kind === 'pdf' ? a.pageCount : undefined,
        previewDataUrl: thumb && thumb.length <= 24_000 ? thumb : undefined,
      };
    });

    return { imageAssets, fullPrompt, cloudAttachments, previews };
  };

  const handleSend = async (overrideText?: string, forcedTaskPrompt?: string) => {
    const rawText = (overrideText ?? input).trim();
    const atts = pendingAttachments;
    if ((!rawText && atts.length === 0) || busy) return;

    const text = rawText || 'Analyze the attached file(s) and explain the key study points.';

    soundFx.playDockTap();
    setErrorMsg(null);
    setNeedsVisionAction(false);
    setSavedNotice(null);
    setInput('');
    setPendingAttachments([]);
    setActiveTab('chat');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const { imageAssets, fullPrompt, cloudAttachments, previews } = buildPayloadForAttachments(atts, text);

    const nowIso = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      content: text,
      createdAt: nowIso,
      attachments: previews.length > 0 ? previews : undefined,
    };

    const targetSessionId = activeSession?.id ?? `chat-${Date.now()}`;
    const priorMessages = activeSession?.messages ?? [];
    const nextMessages = [...priorMessages, userMsg];

    if (activeSession) {
      updateState((prev) => ({
        ...prev,
        chatSessions: prev.chatSessions.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                title: s.messages.length === 0 ? makeSessionTitle(text) : s.title,
                messages: nextMessages,
                updatedAt: nowIso,
              }
            : s,
        ),
      }));
    } else {
      const created: ChatSession = {
        id: targetSessionId,
        title: makeSessionTitle(text),
        persona: draftPersona,
        messages: nextMessages,
        updatedAt: nowIso,
      };
      updateState((prev) => ({
        ...prev,
        chatSessions: [created, ...prev.chatSessions],
      }));
      setActiveSessionId(targetSessionId);
    }

    setBusy(true);
    setStreamingText('');
    streamingRef.current = '';

    const turns: ChatTurn[] = [
      ...priorMessages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: fullPrompt },
    ];
    const controller = new AbortController();
    abortRef.current = controller;

    const appendAssistant = (replyText: string, engineLabel: string) => {
      const assistantMsg: ChatMessage = {
        id: `m-${Date.now()}-a`,
        role: 'assistant',
        content: replyText.trim() || '(Empty response)',
        createdAt: new Date().toISOString(),
        engineLabel,
      };
      updateState((prev) => ({
        ...prev,
        chatSessions: prev.chatSessions.map((s) =>
          s.id === targetSessionId
            ? { ...s, messages: [...s.messages, assistantMsg], updatedAt: assistantMsg.createdAt }
            : s,
        ),
      }));
    };

    try {
      const engine = state.aiEngine;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      const hasImages = imageAssets.length > 0;
      const useLocal =
        state.offlineOnlyMode ||
        engine === 'local-hf' ||
        (engine === 'auto' &&
          (!isOnline || (hasImages ? isAnyVisionLoaded : isAnyTextLoaded)));

      if (useLocal) {
        activeRunIsLocalRef.current = true;
        if (hasImages) {
          const snapNow = getLocalModelSnapshot();
          if (snapNow.status !== 'ready' || snapNow.modality !== 'vision') {
            setPendingAttachments(atts);
            setNeedsVisionAction(true);
            throw new Error(
              state.offlineOnlyMode || !isOnline
                ? `No on-device Vision/OCR model is loaded yet and the browser is offline. Go online briefly and click "Load Vision" to cache ${resolveModelPreset(state.localVisionModelId).label}.`
                : 'No on-device Vision/OCR model is loaded yet. Click "Load Vision" in the sidebar (Florence-2) or switch to Cloud API.',
            );
          }
          const loadedPreset = resolveModelPreset(snapNow.modelId);
          const reply = await runLocalVision({
            images: imageAssets.map((i) => i.dataUrl),
            prompt: text,
            taskPrompt:
              loadedPreset.architecture === 'florence2' ? forcedTaskPrompt || florenceTask : undefined,
            modelId: snapNow.modelId,
            device: state.localHfDevice,
            maxNewTokens: maxTokens,
            offlineOnly: state.offlineOnlyMode,
            profileSummary: profileSummary.compactLabel,
            onToken: (_tok, acc) => {
              streamingRef.current = acc;
              setStreamingText(acc);
            },
          });
          const devLabel = snapNow.device === 'webgpu' ? 'WebGPU' : 'CPU (WASM)';
          appendAssistant(reply, `${currentAgent.name} · ${loadedPreset.label} · ${devLabel}`);
          soundFx.playSuccess();
        } else {
          const reply = await generateLocalChat({
            messages: turns,
            systemInstruction: effectiveSystemPrompt,
            modelId: state.localHfModelId,
            device: state.localHfDevice,
            maxNewTokens: maxTokens,
            temperature: 0.3,
            offlineOnly: state.offlineOnlyMode,
            profileSummary: profileSummary.compactLabel,
            onToken: (_tok, acc) => {
              streamingRef.current = acc;
              setStreamingText(acc);
            },
          });
          const snapNow = getLocalModelSnapshot();
          const devLabel =
            snapNow.status === 'ready'
              ? snapNow.device === 'webgpu'
                ? 'WebGPU'
                : 'CPU (WASM)'
              : 'Offline';
          appendAssistant(reply, `${currentAgent.name} · ${selectedTextPreset.label} · ${devLabel}`);
          soundFx.playSuccess();
        }
      } else if (engine === 'pytorch-server') {
        activeRunIsLocalRef.current = false;
        const promptBody =
          turns.length <= 1
            ? fullPrompt
            : turns.slice(-6).map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`).join('\n');
        const res = await queryPyTorchServer(
          state.pytorchServerUrl,
          promptBody,
          effectiveSystemPrompt,
          maxTokens,
        );
        appendAssistant(res.text, `PyTorch · ${res.model || 'local'}`);
        soundFx.playSuccess();
      } else {
        activeRunIsLocalRef.current = false;
        const { provider, model } = resolveCloudProvider();
        try {
          const res = await queryCloudProvider({
            provider,
            model,
            messages: turns,
            attachments: cloudAttachments.length > 0 ? cloudAttachments : undefined,
            systemInstruction: effectiveSystemPrompt,
            maxTokens: Math.max(maxTokens, 512),
            signal: controller.signal,
          });
          appendAssistant(res.text, formatProviderLabel(res.provider, res.model));
          soundFx.playSuccess();
        } catch (cloudErr) {
          const snap = getLocalModelSnapshot();
          if (engine === 'auto' && snap.status === 'ready') {
            activeRunIsLocalRef.current = true;
            if (hasImages && snap.modality === 'vision') {
              const reply = await runLocalVision({
                images: imageAssets.map((i) => i.dataUrl),
                prompt: text,
                taskPrompt:
                  resolveModelPreset(snap.modelId).architecture === 'florence2' ? florenceTask : undefined,
                modelId: snap.modelId,
                device: state.localHfDevice,
                maxNewTokens: maxTokens,
                onToken: (_tok, acc) => {
                  streamingRef.current = acc;
                  setStreamingText(acc);
                },
              });
              appendAssistant(reply, `${resolveModelPreset(snap.modelId).label} · Local Fallback`);
              soundFx.playSuccess();
            } else if (!hasImages && snap.modality === 'text') {
              const reply = await generateLocalChat({
                messages: turns,
                systemInstruction: effectiveSystemPrompt,
                modelId: snap.modelId,
                device: state.localHfDevice,
                maxNewTokens: maxTokens,
                onToken: (_tok, acc) => {
                  streamingRef.current = acc;
                  setStreamingText(acc);
                },
              });
              appendAssistant(reply, `${resolveModelPreset(snap.modelId).label} · Local Fallback`);
              soundFx.playSuccess();
            } else {
              throw cloudErr;
            }
          } else {
            throw cloudErr;
          }
        }
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort && streamingRef.current.trim()) {
        appendAssistant(`${streamingRef.current.trim()}\n\n*(Stopped)*`, activeRuntimeBadge);
      } else if (!isAbort) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to generate a response. Check your provider settings or switch to On-Device Local.',
        );
      }
    } finally {
      setBusy(false);
      setStreamingText('');
      streamingRef.current = '';
      abortRef.current = null;
      activeRunIsLocalRef.current = false;
    }
  };

  const handleRunVisionWorkspace = async () => {
    if (pendingAttachments.length === 0 || busy) return;
    setErrorMsg(null);
    setNeedsVisionAction(false);
    setVisionResult(null);
    const { imageAssets, fullPrompt, cloudAttachments } = buildPayloadForAttachments(
      pendingAttachments,
      visionPrompt.trim() || 'Extract text and explain this diagram.',
    );

    const engine = state.aiEngine;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    const useLocal =
      state.offlineOnlyMode ||
      engine === 'local-hf' ||
      (engine === 'auto' && (!isOnline || isAnyVisionLoaded));

    setBusy(true);
    try {
      if (useLocal) {
        const snapNow = getLocalModelSnapshot();
        if (imageAssets.length > 0 && (snapNow.status !== 'ready' || snapNow.modality !== 'vision')) {
          setNeedsVisionAction(true);
          throw new Error(
            state.offlineOnlyMode || !isOnline
              ? `No on-device Vision/OCR model is loaded yet and the browser is offline. Go online briefly and click "Load Vision" to cache ${resolveModelPreset(state.localVisionModelId).label}.`
              : 'Load an on-device Vision/OCR model (Florence-2 Base OCR) in the sidebar or click below, or switch to Cloud API.',
          );
        }
        activeRunIsLocalRef.current = true;
        if (imageAssets.length > 0) {
          const preset = resolveModelPreset(snapNow.modelId);
          const reply = await runLocalVision({
            images: imageAssets.map((i) => i.dataUrl),
            prompt: visionPrompt.trim() || 'Describe and read all text in this image.',
            taskPrompt: preset.architecture === 'florence2' ? florenceTask : undefined,
            modelId: snapNow.modelId,
            device: state.localHfDevice,
            maxNewTokens: maxTokens,
            offlineOnly: state.offlineOnlyMode,
            profileSummary: profileSummary.compactLabel,
          });
          setVisionResult({ text: reply, engine: `${preset.label} (Local)` });
        } else {
          const reply = await generateLocalChat({
            messages: [{ role: 'user', content: fullPrompt }],
            systemInstruction: effectiveSystemPrompt,
            modelId: state.localHfModelId,
            device: state.localHfDevice,
            maxNewTokens: maxTokens,
            offlineOnly: state.offlineOnlyMode,
            profileSummary: profileSummary.compactLabel,
          });
          setVisionResult({ text: reply, engine: `${selectedTextPreset.label} (Local)` });
        }
      } else {
        const { provider, model } = resolveCloudProvider();
        const res = await queryCloudProvider({
          provider,
          model,
          prompt: fullPrompt,
          attachments: cloudAttachments,
          systemInstruction: effectiveSystemPrompt,
          maxTokens: Math.max(maxTokens, 768),
        });
        setVisionResult({ text: res.text, engine: formatProviderLabel(res.provider, res.model) });
      }
      soundFx.playSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Vision/OCR analysis failed.');
    } finally {
      setBusy(false);
      activeRunIsLocalRef.current = false;
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const activeCloudReady =
    state.aiEngine === 'cloud-gemini'
      ? providerStatus.gemini
      : state.aiEngine === 'groq'
      ? providerStatus.groq
      : state.aiEngine === 'claude'
      ? providerStatus.claude
      : state.aiEngine === 'openrouter'
      ? providerStatus.openrouter
      : state.aiEngine === 'openai-compat'
      ? providerStatus.openaiCompat
      : providerStatus.gemini ||
        providerStatus.groq ||
        providerStatus.claude ||
        providerStatus.openrouter ||
        providerStatus.openaiCompat;

  const isLocalMode = state.offlineOnlyMode || state.aiEngine === 'local-hf' || state.aiEngine === 'auto';
  const showCustomSlugInput =
    state.aiEngine === 'openrouter' || state.aiEngine === 'openai-compat';
  const currentCloudModel =
    state.aiEngine === 'cloud-gemini'
      ? state.geminiModel
      : state.aiEngine === 'groq'
      ? state.groqModel
      : state.aiEngine === 'claude'
      ? state.claudeModel
      : state.aiEngine === 'openrouter'
      ? state.openrouterModel
      : state.openaiCompatModel;
  const currentCloudModelsList =
    state.aiEngine === 'cloud-gemini'
      ? providerStatus.models.gemini
      : state.aiEngine === 'groq'
      ? providerStatus.models.groq
      : state.aiEngine === 'claude'
      ? providerStatus.models.claude
      : state.aiEngine === 'openrouter'
      ? providerStatus.models.openrouter
      : providerStatus.models['openai-compat'];
  const customSlugValid = !currentCloudModel.trim() || isValidModelSlug(currentCloudModel);

  const renderAttachmentStrip = () => {
    if (pendingAttachments.length === 0 && !parsingFiles) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 pb-2">
        {parsingFiles && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <HugeiconsIcon icon={RefreshIcon} size={12} className="animate-spin" />
            Reading file...
          </span>
        )}
        {pendingAttachments.map((att) => {
          const thumb = att.images[0]?.thumbnailDataUrl;
          return (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded-xl border border-border bg-background/90 pl-1.5 pr-2 py-1 text-[11px] max-w-[220px]"
            >
              {thumb ? (
                <img
                  src={thumb}
                  alt={att.name}
                  className="w-8 h-8 rounded-lg object-cover border border-border shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <HugeiconsIcon icon={att.kind === 'pdf' ? Pdf01Icon : File02Icon} size={15} />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium truncate">{att.name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {att.kind === 'pdf'
                    ? `${att.pageCount}p${att.scannedPageCount > 0 ? ` · ${att.scannedPageCount} scanned` : ''}`
                    : 'Image'}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Remove ${att.name}`}
                onClick={() => removeAttachment(att.id)}
                className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer shrink-0"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={12} />
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="h-full flex text-slate-900 dark:text-slate-100 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.pdf"
        multiple
        className="hidden"
        aria-label="Attach image or PDF files"
        onChange={(e) => {
          if (e.target.files) void handleFilesSelected(e.target.files);
        }}
      />

      {/* Sidebar: Threads + Model & On-Device Compute Selector */}
      {sidebarOpen && (
        <aside className="w-64 sm:w-72 shrink-0 border-r border-border bg-white/45 dark:bg-slate-950/45 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-border flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={handleNewChat}
              className="flex-1 justify-center gap-1.5"
            >
              <HugeiconsIcon icon={Add01Icon} size={15} />
              New Chat
            </Button>
          </div>

          {/* Persisted Chat Threads */}
          <div className="flex-1 overflow-auto p-2 space-y-1 min-h-[64px]">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Conversations ({sessions.length})
            </p>
            {sessions.length === 0 ? (
              <p className="px-2 py-2 text-[11px] text-muted-foreground leading-relaxed">
                Saved study threads appear here. Attach diagrams, scanned PDFs, or start with a prompt.
              </p>
            ) : (
              sessions.map((sess) => {
                const selected = sess.id === activeSession?.id;
                return (
                  <div
                    key={sess.id}
                    className={cn(
                      'group flex items-center gap-1 rounded-xl border transition-colors',
                      selected
                        ? 'border-primary/50 bg-primary/12 text-foreground'
                        : 'border-transparent hover:bg-slate-900/5 dark:hover:bg-white/10',
                    )}
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        soundFx.playDockTap();
                        setActiveSessionId(sess.id);
                        setActiveTab('chat');
                        setErrorMsg(null);
                      }}
                      className="flex-1 min-w-0 text-left px-2.5 py-1.5 cursor-pointer"
                    >
                      <p className="text-xs font-medium truncate">{sess.title}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {sess.messages.length} {sess.messages.length === 1 ? 'message' : 'messages'}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete chat "${sess.title}"`}
                      onClick={() => handleDeleteSession(sess.id)}
                      className="mr-1.5 p-1 rounded-lg text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                    >
                      <HugeiconsIcon icon={Delete02Icon} size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Model & On-Device Runtime Controls */}
          <div className="border-t border-border p-2 space-y-1.5 bg-white/35 dark:bg-slate-900/45 text-xs overflow-auto max-h-[78%] shrink-0">
            <div className="space-y-1">
              <label htmlFor="chat-engine-select" className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                AI Engine
              </label>
              <select
                id="chat-engine-select"
                value={state.aiEngine}
                onChange={(e) => {
                  soundFx.playDockTap();
                  setErrorMsg(null);
                  setNeedsVisionAction(false);
                  updateState((prev) => ({ ...prev, aiEngine: e.target.value as AiEngineMode }));
                }}
                className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {isLocalMode && (
              <div className="space-y-1.5 rounded-xl border border-border bg-background/55 p-2">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/70">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold flex items-center gap-1">
                      <HugeiconsIcon icon={WifiOff01Icon} size={12} className={state.offlineOnlyMode ? 'text-amber-500' : 'text-muted-foreground'} />
                      Offline-Only Mode
                    </p>
                    <p className="text-[10px] text-muted-foreground">Zero network calls · cache only</p>
                  </div>
                  <Switch
                    aria-label="Offline-Only Mode"
                    checked={state.offlineOnlyMode}
                    onCheckedChange={(checked) => {
                      soundFx.playDockTap();
                      updateState((prev) => ({
                        ...prev,
                        offlineOnlyMode: checked,
                        aiEngine: checked ? 'local-hf' : prev.aiEngine,
                      }));
                    }}
                  />
                </div>

                {/* Device & Adaptive Agents */}
                {deviceSpecs && (() => {
                  const recommended = getRecommendedAgent(deviceSpecs);
                  const recBackend = resolveAgentBackend(recommended, deviceSpecs);
                  const recCached = Boolean(cachedModels[recommended.modelId.toLowerCase()]?.cached);
                  const tierLabels: Record<DeviceHardwareSpecs['tier'], string> = {
                    lite: 'Lite',
                    balanced: 'Balanced',
                    performance: 'Performance',
                    workstation: 'Workstation',
                  };
                  return (
                    <div
                      data-testid="adaptive-agents-card"
                      className="space-y-1.5 rounded-lg border border-border/80 bg-white/60 dark:bg-slate-900/60 p-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                          <HugeiconsIcon icon={CpuIcon} size={11} className="text-sky-500" />
                          Device &amp; Adaptive Agents
                        </p>
                        <span className="rounded px-1.5 py-0.5 text-[9px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {tierLabels[deviceSpecs.tier]}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                        <span className="rounded bg-muted/80 px-1.5 py-0.5">
                          RAM: {deviceSpecs.ramGb !== null ? `${deviceSpecs.ramGb} GB` : 'Auto'}
                        </span>
                        <span className="rounded bg-muted/80 px-1.5 py-0.5">
                          CPU: {deviceSpecs.cpuCores}c
                          {deviceSpecs.crossOriginIsolated ? ` (${recBackend.threads}t)` : ''}
                        </span>
                        <span className="rounded bg-muted/80 px-1.5 py-0.5">
                          {deviceSpecs.hasWebGpu ? 'WebGPU' : 'WASM CPU'}
                        </span>
                      </div>

                      {deviceSpecs.gpuName && (
                        <p className="truncate text-[10px] text-muted-foreground" title={deviceSpecs.gpuName}>
                          GPU: {deviceSpecs.gpuName}
                        </p>
                      )}

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={modelSnap.status === 'loading'}
                          onClick={() => handleInstallAdaptiveAgent(recommended)}
                          className="flex-1 truncate rounded-md bg-sky-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                          title={`${recommended.name} (${recommended.downloadSizeLabel} · ${recBackend.device.toUpperCase()})`}
                        >
                          {recCached ? `Load ${recommended.name}` : `Install Recommended`}
                        </button>
                        <button
                          type="button"
                          aria-expanded={showAllAgents}
                          onClick={() => {
                            soundFx.playDockTap();
                            setShowAllAgents((prev) => !prev);
                          }}
                          className="inline-flex items-center gap-0.5 rounded-md border border-border bg-background/80 px-1.5 py-1 text-[10px] font-medium hover:bg-muted cursor-pointer"
                        >
                          All ({ADAPTIVE_AGENT_OPTIONS.length})
                          <HugeiconsIcon
                            icon={showAllAgents ? ArrowUp01Icon : ArrowDown01Icon}
                            size={11}
                          />
                        </button>
                      </div>

                      <p className="text-[10px] text-muted-foreground leading-tight">
                        Best match: <span className="font-medium text-foreground">{recommended.name}</span>{' '}
                        ({recommended.downloadSizeLabel} · {recBackend.device.toUpperCase()})
                      </p>

                      {showAllAgents && (
                        <div className="space-y-1 pt-1 border-t border-border/70 max-h-48 overflow-y-auto">
                          {ADAPTIVE_AGENT_OPTIONS.map((opt) => {
                            const backend = resolveAgentBackend(opt, deviceSpecs);
                            const isCached = Boolean(cachedModels[opt.modelId.toLowerCase()]?.cached);
                            const isRec = opt.id === recommended.id;
                            const isActive =
                              modelSnap.status === 'ready' &&
                              modelSnap.modelId.toLowerCase() === opt.modelId.toLowerCase();
                            const lowRam = deviceSpecs.ramGb !== null && deviceSpecs.ramGb < opt.minRamGb;
                            return (
                              <div
                                key={opt.id}
                                className={cn(
                                  'rounded-md border p-1.5 text-[10px] space-y-0.5',
                                  isRec
                                    ? 'border-sky-500/50 bg-sky-500/5'
                                    : 'border-border/70 bg-background/60',
                                )}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-foreground truncate">
                                    {opt.name}
                                  </span>
                                  <span className="shrink-0 text-[9px] text-muted-foreground">
                                    {opt.downloadSizeLabel}
                                  </span>
                                </div>
                                <p className="text-[9px] text-muted-foreground leading-tight">
                                  {opt.tagline}
                                </p>
                                <div className="flex items-center justify-between gap-1 pt-0.5">
                                  <span className="text-[9px] text-muted-foreground">
                                    {backend.device === 'webgpu' ? 'WebGPU' : `CPU · ${backend.threads}t`}
                                    {lowRam && (
                                      <span className="ml-1 text-amber-600 dark:text-amber-400">
                                        · {opt.minRamGb} GB+ rec.
                                      </span>
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={modelSnap.status === 'loading'}
                                    onClick={() => handleInstallAdaptiveAgent(opt)}
                                    className="rounded border border-border bg-white/90 dark:bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold hover:bg-muted disabled:opacity-50 cursor-pointer"
                                  >
                                    {isActive ? 'Loaded' : isCached ? 'Load Cached' : 'Install'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-1">
                  <label htmlFor="chat-local-text-model" className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    On-Device Text Model
                  </label>
                  <select
                    id="chat-local-text-model"
                    value={isTextPresetMatch ? selectedTextPreset.id : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') return;
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, localHfModelId: e.target.value }));
                    }}
                    className="w-full rounded-lg border border-border bg-white/90 dark:bg-slate-900 px-2 py-1 text-[11px] outline-none focus:ring-2 focus:ring-ring"
                  >
                    {LOCAL_TEXT_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} · {p.sizeLabel}
                      </option>
                    ))}
                    {!isTextPresetMatch && <option value="__custom__">Custom: {state.localHfModelId}</option>}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="chat-local-vision-model" className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    On-Device Vision / OCR
                  </label>
                  <select
                    id="chat-local-vision-model"
                    value={selectedVisionPreset.id}
                    onChange={(e) => {
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, localVisionModelId: e.target.value }));
                    }}
                    className="w-full rounded-lg border border-border bg-white/90 dark:bg-slate-900 px-2 py-1 text-[11px] outline-none focus:ring-2 focus:ring-ring"
                  >
                    {LOCAL_VISION_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} · {p.sizeLabel}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Compute Device: CPU / Auto / WebGPU */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                      Compute Device
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {cpuCores ? `${cpuCores} cores` : 'Local'}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="On-device compute backend"
                    className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900/5 dark:bg-white/10 p-0.5"
                  >
                    {DEVICE_OPTIONS.map((opt) => {
                      const active = state.localHfDevice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            soundFx.playDockTap();
                            updateState((prev) => ({ ...prev, localHfDevice: opt.id }));
                          }}
                          className={cn(
                            'rounded-md py-1 text-[10px] font-medium transition cursor-pointer',
                            active
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {opt.id === 'wasm' ? 'CPU' : opt.id === 'webgpu' ? 'WebGPU' : opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug">
                    {state.localHfDevice === 'wasm'
                      ? `Runs on CPU (${isCrossOriginIsolated ? 'multi-threaded' : '1 safe thread'}).`
                      : state.localHfDevice === 'webgpu'
                      ? 'Uses local GPU via WebGPU (q4f16).'
                      : 'Prefers WebGPU (q4f16), falls back to CPU (WASM).'}
                  </p>
                </div>

                {/* Load Text / Load Vision / Unload / Clear Cache */}
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={modelSnap.status === 'loading' || modelSnap.status === 'generating'}
                    onClick={() => void handleLoadLocal(state.localHfModelId)}
                    className="h-7 px-2 text-[11px] gap-1"
                  >
                    <HugeiconsIcon
                      icon={modelSnap.status === 'loading' && modelSnap.modality !== 'vision' ? RefreshIcon : Download01Icon}
                      size={12}
                      className={modelSnap.status === 'loading' && modelSnap.modality !== 'vision' ? 'animate-spin' : undefined}
                    />
                    {isCurrentTextLoaded
                      ? 'Text Ready'
                      : cachedModels[selectedTextPreset.id.toLowerCase()]?.cached
                      ? 'Load (Cached)'
                      : 'Load Text'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={modelSnap.status === 'loading' || modelSnap.status === 'generating'}
                    onClick={() => void handleLoadLocal(state.localVisionModelId)}
                    className="h-7 px-2 text-[11px] gap-1"
                  >
                    <HugeiconsIcon
                      icon={modelSnap.status === 'loading' && modelSnap.modality === 'vision' ? RefreshIcon : Image01Icon}
                      size={12}
                      className={modelSnap.status === 'loading' && modelSnap.modality === 'vision' ? 'animate-spin' : undefined}
                    />
                    {isCurrentVisionLoaded
                      ? 'Vision Ready'
                      : cachedModels[selectedVisionPreset.id.toLowerCase()]?.cached
                      ? 'Vision (Cached)'
                      : 'Load Vision'}
                  </Button>
                </div>

                {/* Persistent Version-Independent Model Cache Status */}
                <div className="space-y-1 border-t border-border/70 pt-1.5" data-testid="model-cache-list">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <HugeiconsIcon icon={Database01Icon} size={11} />
                      Model Cache
                    </span>
                    <button
                      type="button"
                      aria-label="Refresh model cache status"
                      onClick={() => void refreshCacheStatus()}
                      className="p-0.5 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-muted-foreground cursor-pointer"
                    >
                      <HugeiconsIcon icon={RefreshIcon} size={11} className={checkingCache ? 'animate-spin' : undefined} />
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {FEATURED_OFFLINE_MODEL_IDS.map((modelId) => {
                      const preset = resolveModelPreset(modelId);
                      const info = cachedModels[modelId.toLowerCase()];
                      const isCached = Boolean(info?.cached);
                      return (
                        <div key={modelId} className="flex items-center justify-between gap-2 text-[10px] leading-tight">
                          <span className="truncate text-foreground/90">{preset.label}</span>
                          <span
                            className={cn(
                              'shrink-0 font-mono tabular-nums',
                              isCached
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-muted-foreground',
                            )}
                          >
                            {isCached
                              ? `Cached${info?.totalBytes ? ` · ${formatMegabytes(info.totalBytes)}` : ''}${info?.cachedDtypes.length ? ` · ${info.cachedDtypes[0]}` : ''}`
                              : 'Not cached'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {storagePersisted === true && (
                    <p className="text-[9px] text-emerald-600/90 dark:text-emerald-400/90">
                      Persistent storage granted · survives app updates
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  {modelSnap.status === 'loading' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        stopLocalGeneration();
                      }}
                      className="flex-1 rounded-md border border-rose-500/40 bg-rose-500/10 py-1 text-[10px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      Stop Download
                    </button>
                  )}
                  {isLocalActive && (
                    <button
                      type="button"
                      onClick={handleUnloadLocal}
                      className="flex-1 rounded-md border border-border py-1 text-[10px] font-medium hover:bg-background cursor-pointer"
                    >
                      Unload
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleClearCache()}
                    className="flex-1 rounded-md border border-border py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-background cursor-pointer"
                  >
                    Clear Cache
                  </button>
                </div>

                {(modelSnap.status === 'loading' || modelSnap.status === 'ready' || memoryLabel) && (
                  <div className="space-y-1">
                    {modelSnap.status === 'loading' && (
                      <div
                        role="progressbar"
                        aria-label="Local AI model download progress"
                        aria-valuenow={modelSnap.progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-200"
                          style={{ width: `${Math.max(3, Math.min(100, modelSnap.progress))}%` }}
                        />
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground break-words">
                      {modelSnap.status === 'loading' && modelSnap.totalBytes > 0
                        ? `${formatMegabytes(modelSnap.loadedBytes)} / ${formatMegabytes(modelSnap.totalBytes)} (${modelSnap.progress}%)`
                        : modelSnap.status === 'loading' && modelSnap.loadedBytes > 0
                        ? `${formatMegabytes(modelSnap.loadedBytes)} downloaded`
                        : modelSnap.status === 'loading' || modelSnap.status === 'ready'
                        ? modelSnap.statusMessage
                        : memoryLabel || 'No model loaded'}
                    </p>
                    {modelSnap.status === 'loading' && modelSnap.activeFile && (
                      <p className="text-[9px] font-mono text-muted-foreground truncate">
                        {modelSnap.activeFile}
                      </p>
                    )}
                    {memoryLabel && (modelSnap.status === 'loading' || modelSnap.status === 'ready') && (
                      <p className="text-[10px] font-mono text-muted-foreground tabular-nums">{memoryLabel}</p>
                    )}
                  </div>
                )}

                {(modelSnap.status === 'error' || modelSnap.error) && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-[10px] text-rose-700 dark:text-rose-300 space-y-1.5"
                  >
                    <p className="leading-snug break-words font-medium">
                      {modelSnap.error || 'Model load failed. Check network or switch Compute Device to CPU (WASM).'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleLoadLocal(modelSnap.modelId || state.localHfModelId)}
                      className="rounded border border-rose-500/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-rose-500/20 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}

            {isCloudEngine(state.aiEngine) && (
              <div className="space-y-2 rounded-xl border border-border bg-background/55 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="chat-cloud-model-select" className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Model
                  </label>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[10px] font-medium',
                      !providersLoaded
                        ? 'text-muted-foreground'
                        : activeCloudReady
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400',
                    )}
                  >
                    <HugeiconsIcon
                      icon={activeCloudReady ? CheckmarkCircle01Icon : AlertCircleIcon}
                      size={11}
                    />
                    {!providersLoaded ? 'Checking...' : activeCloudReady ? 'Ready' : 'Not configured'}
                  </span>
                </div>
                <select
                  id="chat-cloud-model-select"
                  value={currentCloudModelsList.includes(currentCloudModel) ? currentCloudModel : '__custom__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') return;
                    updateState((prev) => {
                      if (prev.aiEngine === 'cloud-gemini') return { ...prev, geminiModel: val };
                      if (prev.aiEngine === 'groq') return { ...prev, groqModel: val };
                      if (prev.aiEngine === 'claude') return { ...prev, claudeModel: val };
                      if (prev.aiEngine === 'openrouter') return { ...prev, openrouterModel: val };
                      return { ...prev, openaiCompatModel: val };
                    });
                  }}
                  className="w-full rounded-lg border border-border bg-white/90 dark:bg-slate-900 px-2 py-1.5 text-[11px] font-mono outline-none focus:ring-2 focus:ring-ring"
                >
                  {currentCloudModelsList.map((m) => (
                    <option key={m} value={m}>
                      {m === 'gemini-3.5-flash-lite'
                        ? 'Gemini 3.5 Flash Lite (Fast)'
                        : m === 'gemini-helium'
                        ? 'Gemini Helium'
                        : m === 'gemini-4-hydrogen'
                        ? 'Gemini 4 Hydrogen'
                        : m}
                    </option>
                  ))}
                  {!currentCloudModelsList.includes(currentCloudModel) && currentCloudModel && (
                    <option value="__custom__">Custom: {currentCloudModel}</option>
                  )}
                </select>
                {showCustomSlugInput && (
                  <div className="space-y-0.5">
                    <label htmlFor="chat-custom-model-slug" className="text-[10px] text-muted-foreground">
                      Custom model slug
                    </label>
                    <input
                      id="chat-custom-model-slug"
                      type="text"
                      value={currentCloudModel}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateState((prev) =>
                          prev.aiEngine === 'openrouter'
                            ? { ...prev, openrouterModel: val }
                            : { ...prev, openaiCompatModel: val },
                        );
                      }}
                      placeholder={state.aiEngine === 'openrouter' ? 'provider/model-name' : 'model-id'}
                      className={cn(
                        'w-full rounded-lg border bg-white/90 dark:bg-slate-900 px-2 py-1 font-mono text-[11px] outline-none focus:ring-1',
                        customSlugValid ? 'border-border focus:ring-ring' : 'border-rose-500 focus:ring-rose-500',
                      )}
                    />
                    {!customSlugValid && (
                      <p className="text-[10px] text-rose-500">Invalid model slug characters.</p>
                    )}
                  </div>
                )}
                {providersLoaded && !activeCloudReady && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-snug">
                    Add{' '}
                    <span className="font-mono">
                      {state.aiEngine === 'groq'
                        ? 'GROQ_API_KEY'
                        : state.aiEngine === 'claude'
                        ? 'ANTHROPIC_API_KEY'
                        : state.aiEngine === 'openrouter'
                        ? 'OPENROUTER_API_KEY'
                        : state.aiEngine === 'openai-compat'
                        ? 'OPENAI_COMPAT_BASE_URL + OPENAI_COMPAT_API_KEY'
                        : 'GEMINI_API_KEY'}
                    </span>{' '}
                    in Settings &gt; Secrets, or switch to On-Device Local.
                  </p>
                )}
              </div>
            )}

            {state.aiEngine === 'pytorch-server' && (
              <div className="rounded-xl border border-border bg-background/55 p-2.5 space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  PyTorch Endpoint
                </p>
                <p className="font-mono text-[11px] truncate">{state.pytorchServerUrl}</p>
              </div>
            )}

            {onOpenApp && (
              <button
                type="button"
                onClick={() => onOpenApp('settings')}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-background/60 transition cursor-pointer"
              >
                <HugeiconsIcon icon={Settings01Icon} size={13} />
                Open AI Settings
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main Studio Pane */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Header */}
        <div className="px-3 py-2 border-b border-border flex flex-nowrap items-center justify-between gap-2 bg-white/30 dark:bg-slate-950/30 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              aria-label={sidebarOpen ? 'Hide chat sidebar' : 'Show chat sidebar'}
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <HugeiconsIcon icon={SidebarLeftIcon} size={16} />
            </button>
            <PixelAgentIcon
              sprite={currentAgent.sprite}
              color={currentAgent.color}
              size={28}
              mood={busy ? 'thinking' : 'idle'}
              className="shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">
                {activeTab === 'chat' && activeSession ? activeSession.title : 'Scholar AI Studio'}
              </h3>
              <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1">
                <HugeiconsIcon
                  icon={state.aiEngine === 'local-hf' || state.offlineOnlyMode ? CpuIcon : SparklesIcon}
                  size={11}
                  className="shrink-0"
                />
                <span className="truncate">
                  {state.offlineOnlyMode ? 'Offline-Only · ' : ''}
                  {activeRuntimeBadge}
                </span>
              </p>
            </div>
          </div>

          {/* Mode Switcher */}
          <div className="inline-flex items-center gap-0.5 rounded-xl bg-slate-900/5 dark:bg-white/10 p-0.5 text-xs shrink-0" role="tablist" aria-label="Scholar AI mode">
            {(
              [
                ['chat', 'Chat', AiBrain01Icon],
                ['vision', 'Vision & OCR', Image01Icon],
                ['tools', 'Study Tools', MagicWand01Icon],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => {
                  soundFx.playDockTap();
                  setActiveTab(id);
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap transition cursor-pointer',
                  activeTab === id
                    ? 'bg-white dark:bg-slate-800 text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <HugeiconsIcon icon={icon} size={13} />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Select or add AI agent"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white/80 dark:bg-slate-900 px-2 py-1 text-xs font-medium hover:bg-white dark:hover:bg-slate-800 outline-none focus:ring-2 focus:ring-ring cursor-pointer max-w-[168px]"
                >
                  <PixelAgentIcon
                    sprite={currentAgent.sprite}
                    color={currentAgent.color}
                    size={16}
                    animated={false}
                  />
                  <span className="truncate">{currentAgent.name}</span>
                  <HugeiconsIcon icon={ArrowDown01Icon} size={13} className="shrink-0 opacity-70" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={6} className="w-64 max-h-96 overflow-y-auto">
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Active Agents
                </DropdownMenuLabel>
                {PERSONAS.map((p) => {
                  const vis = BUILTIN_PERSONA_SPRITES[p.id] ?? BUILTIN_PERSONA_SPRITES.coach;
                  const selected = currentAgent.id === p.id;
                  return (
                    <DropdownMenuItem
                      key={p.id}
                      onSelect={() => handlePersonaChange(p.id)}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <PixelAgentIcon sprite={vis.sprite} color={vis.color} size={18} animated={selected} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">
                          {getTailoredPersonaLabel(p.id, state.academicProfile)}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">{vis.role}</p>
                      </div>
                      {selected && <HugeiconsIcon icon={Tick01Icon} size={13} className="text-primary shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
                {state.customAgents.map((agent) => {
                  const selected = currentAgent.id === agent.id;
                  return (
                    <DropdownMenuItem
                      key={agent.id}
                      onSelect={() => handlePersonaChange(agent.id)}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <PixelAgentIcon sprite={agent.sprite} color={agent.color} size={18} animated={selected} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{agent.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{agent.role}</p>
                      </div>
                      {selected && <HugeiconsIcon icon={Tick01Icon} size={13} className="text-primary shrink-0" />}
                      <button
                        type="button"
                        aria-label={`Remove agent ${agent.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomAgent(agent.id);
                        }}
                        className="p-0.5 rounded hover:bg-rose-500/20 hover:text-rose-400 text-muted-foreground"
                      >
                        <HugeiconsIcon icon={Delete02Icon} size={12} />
                      </button>
                    </DropdownMenuItem>
                  );
                })}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Add an Agent
                </DropdownMenuLabel>
                {AGENT_TEMPLATES.map((tpl) => (
                  <DropdownMenuItem
                    key={tpl.templateId}
                    onSelect={() => handleAddTemplateAgent(tpl)}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <PixelAgentIcon sprite={tpl.sprite} color={tpl.color} size={18} animated={false} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{tpl.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{tpl.role}</p>
                    </div>
                    <HugeiconsIcon icon={Add01Icon} size={13} className="text-primary shrink-0" />
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => setAgentDialogOpen(true)}
                  className="flex items-center gap-2 font-medium text-primary cursor-pointer"
                >
                  <HugeiconsIcon icon={SparklesIcon} size={14} />
                  Create Custom Agent...
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {activeTab === 'chat' && activeSession && activeSession.messages.length > 0 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleSaveTranscript}
                  className="h-7 px-2 text-[11px]"
                >
                  <HugeiconsIcon icon={Note01Icon} size={13} />
                  <span className="hidden xl:inline">Save Chat</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={handleClearActive}
                  className="h-7 px-2 text-[11px]"
                >
                  Clear
                </Button>
              </>
            )}
          </div>
        </div>

        {savedNotice && (
          <div className="px-4 pt-2 shrink-0">
            <p className="max-w-3xl mx-auto text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-1.5">
              {savedNotice}
            </p>
          </div>
        )}

        {/* TAB 1: CHAT */}
        {activeTab === 'chat' && (
          <div ref={scrollRef} className="flex-1 overflow-auto px-4 py-4 space-y-4 min-h-0">
            {(!activeSession || activeSession.messages.length === 0) && !busy ? (
              <div className="max-w-2xl mx-auto pt-6 pb-4 space-y-5 text-center">
                <div className="space-y-2">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-900/90 border border-white/10 flex items-center justify-center shadow-lg">
                    <PixelAgentIcon
                      sprite={currentAgent.sprite}
                      color={currentAgent.color}
                      size={40}
                      mood="idle"
                    />
                  </div>
                  <h4 className="text-lg font-bold tracking-tight">{currentAgent.name}</h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                    {currentAgent.role} · Tailored for <span className="font-medium text-foreground">{profileSummary.compactLabel}</span>. Attach diagrams, handwritten notes, or PDFs directly in the composer.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  {tailoredStarters.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void handleSend(item.prompt)}
                      className="rounded-xl border border-border bg-white/55 dark:bg-slate-900/45 hover:bg-white/85 dark:hover:bg-slate-800/65 p-3 space-y-1 transition cursor-pointer"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                        {item.tag}
                      </p>
                      <p className="text-xs font-semibold">{item.title}</p>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-3.5">
                {activeSession?.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const showingAppend = appendTargetMsgId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      className={cn('flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}
                    >
                      <div
                        className={cn(
                          'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs',
                          isUser
                            ? 'bg-primary text-primary-foreground rounded-br-md'
                            : 'border border-border bg-white/75 dark:bg-slate-900/75 text-foreground rounded-bl-md',
                        )}
                      >
                        {!isUser && (
                          <div className="flex flex-wrap items-center justify-between gap-3 mb-1.5 text-[10px] text-muted-foreground">
                            <span className="font-medium truncate inline-flex items-center gap-1.5">
                              <PixelAgentIcon
                                sprite={currentAgent.sprite}
                                color={currentAgent.color}
                                size={16}
                                animated={false}
                              />
                              <span className="truncate">{msg.engineLabel || currentAgent.name}</span>
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                aria-label="Copy assistant response"
                                onClick={() => void handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                              >
                                <HugeiconsIcon icon={copiedId === msg.id ? Tick01Icon : Copy01Icon} size={11} />
                                {copiedId === msg.id ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  saveTextAsNewNote(
                                    makeSessionTitle(msg.content.split('\n')[0] || 'AI Study Note'),
                                    msg.content,
                                  )
                                }
                                className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                              >
                                <HugeiconsIcon icon={Note01Icon} size={11} />
                                New Note
                              </button>
                              {state.notes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAppendTargetMsgId((cur) => (cur === msg.id ? null : msg.id))
                                  }
                                  className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                                >
                                  Append
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {msg.attachments.map((att) => (
                              <div
                                key={att.id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2 py-1 text-[10px]"
                              >
                                {att.previewDataUrl ? (
                                  <img
                                    src={att.previewDataUrl}
                                    alt={att.name}
                                    className="w-7 h-7 rounded object-cover"
                                  />
                                ) : (
                                  <HugeiconsIcon icon={att.kind === 'pdf' ? Pdf01Icon : File02Icon} size={12} />
                                )}
                                <span className="truncate max-w-[140px]">
                                  {att.name}
                                  {att.pageCount ? ` (${att.pageCount}p)` : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {isUser ? (
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        ) : (
                          <div className="break-words">{renderSafeMarkdown(msg.content)}</div>
                        )}

                        {showingAppend && state.notes.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-border flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label="Choose note to append to"
                              value={appendNoteId}
                              onChange={(e) => setAppendNoteId(e.target.value)}
                              className="flex-1 min-w-[140px] rounded-md border border-border bg-background px-2 py-1 text-[11px]"
                            >
                              {state.notes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.title} ({n.subject})
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => appendTextToNote(appendNoteId, msg.content)}
                            >
                              Insert
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {busy && (
                  <div className="flex flex-col items-start gap-1">
                    <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-border bg-white/75 dark:bg-slate-900/75 px-3.5 py-2.5 text-xs">
                      <p className="text-[10px] font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
                        <PixelAgentIcon
                          sprite={currentAgent.sprite}
                          color={currentAgent.color}
                          size={18}
                          mood="thinking"
                        />
                        {modelSnap.status === 'loading' && activeRunIsLocalRef.current
                          ? `Loading ${resolveModelPreset(modelSnap.modelId).label} (${modelSnap.progress}%)...`
                          : `${currentAgent.name} · Thinking...`}
                      </p>
                      {streamingText ? (
                        <div className="break-words">{renderSafeMarkdown(streamingText)}</div>
                      ) : (
                        <p className="text-muted-foreground">Generating reply...</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: VISION & OCR */}
        {activeTab === 'vision' && (
          <div className="flex-1 overflow-auto p-5 min-h-0">
            <div className="max-w-3xl mx-auto space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) void handleFilesSelected(e.dataTransfer.files);
                }}
                className={cn(
                  'rounded-2xl border-2 border-dashed p-6 text-center space-y-3 transition',
                  isDragging
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-white/45 dark:bg-slate-900/45',
                )}
              >
                <div className="mx-auto w-10 h-10 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                  <HugeiconsIcon icon={Upload01Icon} size={20} />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold">Vision &amp; Scanned-Page OCR</h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Drop diagrams, physics circuits, handwritten equations, or scanned PDF pages (PNG, JPG, WEBP, PDF).
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-1.5"
                >
                  <HugeiconsIcon icon={Attachment01Icon} size={14} />
                  Choose Image or PDF
                </Button>
              </div>

              {renderAttachmentStrip()}

              <div className="rounded-2xl border border-border bg-white/55 dark:bg-slate-900/50 p-4 space-y-3 text-xs">
                {selectedVisionPreset.architecture === 'florence2' && (
                  <div className="space-y-1">
                    <label htmlFor="florence-task-select" className="text-[11px] font-semibold text-muted-foreground">
                      Florence-2 Task Mode
                    </label>
                    <select
                      id="florence-task-select"
                      value={florenceTask}
                      onChange={(e) => setFlorenceTask(e.target.value)}
                      className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    >
                      {FLORENCE_TASKS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="vision-prompt-input" className="text-[11px] font-semibold text-muted-foreground">
                    Instruction / Question
                  </label>
                  <textarea
                    id="vision-prompt-input"
                    rows={2}
                    value={visionPrompt}
                    onChange={(e) => setVisionPrompt(e.target.value)}
                    className="w-full rounded-xl border border-border bg-white/85 dark:bg-slate-900 p-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={pendingAttachments.length === 0 || busy}
                    onClick={() => void handleRunVisionWorkspace()}
                    className="gap-1.5"
                  >
                    <HugeiconsIcon icon={SparklesIcon} size={14} />
                    {busy ? 'Inspecting...' : 'Run Vision / OCR'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pendingAttachments.length === 0 || busy}
                    onClick={() => void handleSend(visionPrompt, florenceTask)}
                  >
                    Send to Chat Thread
                  </Button>
                </div>
              </div>

              {visionResult && (
                <div className="rounded-2xl border border-border bg-white/75 dark:bg-slate-900/75 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">{visionResult.engine}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => saveTextAsNewNote('Vision OCR Notes', visionResult.text)}
                      >
                        <HugeiconsIcon icon={Note01Icon} size={12} />
                        Save as New Note
                      </Button>
                      {state.notes.length > 0 && (
                        <>
                          <select
                            aria-label="Choose note to append OCR output"
                            value={appendNoteId}
                            onChange={(e) => setAppendNoteId(e.target.value)}
                            className="rounded-md border border-border bg-background px-2 py-1 text-[11px] max-w-[160px]"
                          >
                            {state.notes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.title}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => appendTextToNote(appendNoteId, visionResult.text)}
                          >
                            Append
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="break-words">{renderSafeMarkdown(visionResult.text)}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: STUDY TOOLS */}
        {activeTab === 'tools' && (
          <div className="flex-1 overflow-auto p-5 min-h-0">
            <div className="max-w-3xl mx-auto space-y-4">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-1.5">
                  <HugeiconsIcon icon={BookOpen01Icon} size={16} className="text-primary" />
                  Study Templates
                </h4>
                <p className="text-xs text-muted-foreground">
                  Pick a structured workflow to pre-fill the Scholar AI composer with examiner-focused prompts.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {STUDY_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      handlePersonaChange(tool.personaId);
                      setInput(tool.template);
                      setActiveTab('chat');
                      window.setTimeout(() => textareaRef.current?.focus(), 60);
                    }}
                    className="rounded-2xl border border-border bg-white/60 dark:bg-slate-900/55 hover:bg-white/90 dark:hover:bg-slate-800/70 p-4 text-left space-y-1.5 transition cursor-pointer"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                      {tool.tag}
                    </p>
                    <p className="text-xs font-bold">{tool.title}</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">{tool.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMsg && (
          <div className="px-4 pb-2 shrink-0">
            <div
              role="alert"
              className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <HugeiconsIcon icon={AlertCircleIcon} size={14} className="shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {needsVisionAction && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => void handleLoadLocal(state.localVisionModelId)}
                    >
                      Load Vision Model
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        updateState((prev) => ({ ...prev, aiEngine: 'auto' }));
                        setErrorMsg(null);
                        setNeedsVisionAction(false);
                      }}
                    >
                      Switch to Cloud API
                    </Button>
                  </>
                )}
                {!needsVisionAction && state.aiEngine !== 'local-hf' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      updateState((prev) => ({ ...prev, aiEngine: 'local-hf' }));
                      setErrorMsg(null);
                    }}
                  >
                    Use On-Device Local
                  </Button>
                )}
                {onOpenApp && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => onOpenApp('settings')}
                  >
                    Settings
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Composer (shown in Chat tab) */}
        {activeTab === 'chat' && (
          <div className="p-3 border-t border-border bg-white/35 dark:bg-slate-950/35 shrink-0">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) void handleFilesSelected(e.dataTransfer.files);
              }}
              className={cn(
                'max-w-3xl mx-auto rounded-2xl border bg-white/85 dark:bg-slate-900/90 p-2 focus-within:ring-2 focus-within:ring-ring transition',
                isDragging ? 'border-primary ring-2 ring-primary/40' : 'border-border',
              )}
            >
              {renderAttachmentStrip()}
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                }}
                onKeyDown={handleComposerKeyDown}
                placeholder={`Ask ${currentAgent.name} (${profileSummary.compactLabel}), or drop an image / PDF...`}
                aria-label="Chat message input"
                className="w-full resize-none bg-transparent px-2 py-1 text-xs leading-relaxed outline-none max-h-[140px]"
              />
              <div className="flex items-center justify-between gap-2 pt-1.5 px-1">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <button
                    type="button"
                    aria-label="Attach image or PDF"
                    disabled={busy || parsingFiles}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/80 hover:bg-background px-2 py-1 text-[11px] font-medium text-foreground cursor-pointer disabled:opacity-50"
                  >
                    <HugeiconsIcon icon={Attachment01Icon} size={13} />
                    <span className="hidden sm:inline">Attach</span>
                  </button>
                  <label htmlFor="chat-max-tokens" className="sr-only">
                    Maximum response length
                  </label>
                  <select
                    id="chat-max-tokens"
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    className="rounded-md border border-border bg-background/80 px-1.5 py-1 text-[11px] outline-none"
                  >
                    <option value={160}>Short (160)</option>
                    <option value={256}>Standard (256)</option>
                    <option value={512}>Detailed (512)</option>
                  </select>
                  <span className="hidden md:inline text-[10px]">Enter to send · Shift+Enter newline</span>
                </div>
                {busy ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={handleStop}
                    className="h-8 px-3 rounded-xl gap-1"
                  >
                    <HugeiconsIcon icon={StopIcon} size={13} />
                    Stop
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={(!input.trim() && pendingAttachments.length === 0) || parsingFiles}
                    onClick={() => void handleSend()}
                    aria-label="Send message"
                    className="h-8 px-3 rounded-xl gap-1"
                  >
                    <HugeiconsIcon icon={ArrowUp01Icon} size={14} strokeWidth={2.2} />
                    Send
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <Dialog open={agentDialogOpen} onOpenChange={setAgentDialogOpen}>
        <DialogContent className="sm:max-w-md bg-slate-950 text-slate-100 border-white/15">
          <DialogHeader>
            <DialogTitle className="text-slate-100">Create Custom Agent</DialogTitle>
            <DialogDescription className="text-slate-400 text-xs">
              Configure a specialized study agent with its own pixel icon and system instructions. Saved offline in IndexedDB.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomAgent} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="new-agent-name" className="text-[11px] font-medium text-slate-300">
                  Agent Name
                </label>
                <input
                  id="new-agent-name"
                  required
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="e.g. Organic Chem Coach"
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-agent-role" className="text-[11px] font-medium text-slate-300">
                  Short Role
                </label>
                <input
                  id="new-agent-role"
                  value={newAgentRole}
                  onChange={(e) => setNewAgentRole(e.target.value)}
                  placeholder="e.g. Mechanisms & isomers"
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-agent-subject" className="text-[11px] font-medium text-slate-300">
                Primary Subject
              </label>
              <select
                id="new-agent-subject"
                value={newAgentSubject}
                onChange={(e) => setNewAgentSubject(e.target.value as NoteItem['subject'])}
                className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Computer Science">Computer Science</option>
                <option value="Mathematics">Mathematics</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-300">Pixel Icon</span>
              <div className="grid grid-cols-4 gap-1.5">
                {PIXEL_SPRITE_OPTIONS.map((opt) => {
                  const selected = newAgentSprite === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setNewAgentSprite(opt.id);
                        setNewAgentColor(opt.color);
                      }}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border p-2 transition cursor-pointer',
                        selected
                          ? 'border-sky-500 bg-sky-500/15'
                          : 'border-white/10 bg-slate-900/70 hover:bg-slate-800',
                      )}
                    >
                      <PixelAgentIcon sprite={opt.id} color={selected ? newAgentColor : opt.color} size={24} mood={selected ? 'thinking' : 'idle'} animated={selected} />
                      <span className="text-[10px] text-slate-300 truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-agent-prompt" className="text-[11px] font-medium text-slate-300">
                System Instructions
              </label>
              <textarea
                id="new-agent-prompt"
                rows={3}
                value={newAgentPrompt}
                onChange={(e) => setNewAgentPrompt(e.target.value)}
                placeholder="Describe tone, step-by-step style, mark-scheme focus, or notation rules..."
                className="w-full rounded-lg border border-white/15 bg-slate-900 p-2.5 text-xs text-slate-100 outline-none focus:ring-2 focus:ring-sky-500 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setAgentDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!newAgentName.trim()}>
                Create Agent
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
