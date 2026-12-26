import {
  INITIAL_EXAMS,
  INITIAL_FLASHCARDS,
  INITIAL_MISTAKES,
  INITIAL_NOTES,
  INITIAL_SCHEDULE,
  INITIAL_SYLLABUS,
  INITIAL_TASKS,
  INITIAL_TEST_SCORES,
  INITIAL_WORKBOOK,
  NIGHT_BEFORE_CHECKLIST,
  type ExamCountdown,
  type NoteItem,
  type ScheduleBlock,
  type StudyTask,
  type SyllabusTopic,
  type WorkbookQuestion,
} from '../data/scholarSeed';
import type { CursorStyleMode } from '../components/CustomCursor';
import { migrateVisionModelId, type LocalComputeDevice } from './localModelHelpers';
import type { Flashcard, MistakeEntry, SubjectCode, TestScore } from './scholarLogic';
import { isSafeHttpUrl } from './securityHelpers';
import {
  DEFAULT_ACADEMIC_PROFILE,
  DEFAULT_WORKSPACE_PREFS,
  normalizeAcademicProfile,
  normalizeWorkspacePrefs,
  type AcademicProfile,
  type WorkspaceTogglePrefs,
} from './academicProfile';
import {
  DEFAULT_HEALTH_GOALS,
  type HealthDayLog,
  type HealthGoals,
} from './utilityAppHelpers';
import {
  createDefaultCodeFiles,
  normalizeCodeFiles,
  type CodeWorkspaceFile,
} from './scholarCodeLogic';
import {
  createDefaultLab2dScene,
  createDefaultMotionProjects,
  normalizeLab2dScene,
  normalizeMotionProjects,
  type Lab2dSavedScene,
  type MotionProject,
} from './lab2dLogic';
import {
  createDefaultAppStoreApps,
  createDefaultInstalledAppIds,
  normalizeAppStoreApps,
  normalizeInstalledAppIds,
  type ScholarAppPackage,
} from './scholarAppStore';
import { normalizeCustomAgents, type CustomAiAgent } from './aiAgents';
import type { SsValue } from './scholarScript';

export interface VfsFolder {
  id: string;
  name: string;
  parentId: string | null;
  subject?: SubjectCode;
  createdAt: string;
}

export interface VfsFile {
  id: string;
  folderId: string;
  name: string;
  ext:
    | 'md'
    | 'txt'
    | 'pseudo'
    | 'html'
    | 'url'
    | 'image'
    | 'pdf'
    | 'docx'
    | 'doc'
    | 'pptx'
    | 'ppt'
    | 'xlsx'
    | 'csv'
    | 'json'
    | 'ss'
    | 'code'
    | 'svg'
    | 'audio'
    | 'video'
    | 'zip'
    | 'rtf'
    | 'bin';
  mimeType: string;
  content: string;
  dataUrl?: string;
  subject?: SubjectCode;
  sizeBytes: number;
  trashed: boolean;
  updatedAt: string;
}

export type ShortcutKind = 'app' | 'url' | 'note' | 'gdoc' | 'file';

export interface DesktopShortcut {
  id: string;
  label: string;
  kind: ShortcutKind;
  target: string;
  iconKey: string;
  accent: string;
}

export interface ChatAttachmentPreview {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'doc';
  previewDataUrl?: string;
  pageCount?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  engineLabel?: string;
  attachments?: ChatAttachmentPreview[];
}

export interface ChatSession {
  id: string;
  title: string;
  persona: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export type AutoLockMinutes = 0 | 5 | 15 | 30;

export interface LockSecuritySettings {
  enabled: boolean;
  displayName: string;
  hint: string;
  passwordHash: string;
  passwordSalt: string;
  autoLockMinutes: AutoLockMinutes;
  requireOnWake: boolean;
}

export const INITIAL_VFS_FOLDERS: VfsFolder[] = [
  { id: 'folder-desktop', name: 'Desktop', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-docs', name: 'Documents', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-5054', name: 'Physics 5054', parentId: null, subject: 'Physics', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-5070', name: 'Chemistry 5070', parentId: null, subject: 'Chemistry', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-2210', name: 'Computer Science 2210', parentId: null, subject: 'Computer Science', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-4024', name: 'Mathematics 4024', parentId: null, subject: 'Mathematics', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-web', name: 'Saved Webpages', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-downloads', name: 'Downloads', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'folder-uploads', name: 'Uploads & Media', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
];

export type WallpaperTheme = 'liquid-blue' | 'obsidian-mesh' | 'aurora-prism' | 'minimal-slate';
export type AnimationPreset = 'smooth' | 'snappy' | 'reduced';
export type ExperienceMode = 'auto' | 'os' | 'desktop' | 'mobile';

export function resolveExperienceMode(
  mode: ExperienceMode | undefined,
  viewportWidth: number,
): 'os' | 'desktop' | 'mobile' {
  if (mode === 'os' || mode === 'desktop' || mode === 'mobile') {
    return mode;
  }
  return viewportWidth < 768 ? 'mobile' : 'os';
}
export type AiEngineMode =
  | 'auto'
  | 'cloud-gemini'
  | 'groq'
  | 'claude'
  | 'openrouter'
  | 'openai-compat'
  | 'local-hf'
  | 'pytorch-server';

export interface ScholarState {
  notes: NoteItem[];
  flashcards: Flashcard[];
  mistakes: MistakeEntry[];
  testScores: TestScore[];
  tasks: StudyTask[];
  syllabus: SyllabusTopic[];
  exams: ExamCountdown[];
  schedule: ScheduleBlock[];
  workbook: WorkbookQuestion[];
  vfsFolders: VfsFolder[];
  vfsFiles: VfsFile[];
  desktopShortcuts: DesktopShortcut[];
  chatSessions: ChatSession[];
  healthLogs: Record<string, HealthDayLog>;
  healthGoals: HealthGoals;
  compassDeclination: number;
  checklistDone: Record<string, boolean>;
  activeSubjects: SubjectCode[];
  studyingTopicIds: string[];
  studyFocusOnly: boolean;
  cursorStyle: CursorStyleMode;
  wallpaper: WallpaperTheme;
  animationSpeed: AnimationPreset;
  experienceMode: ExperienceMode;
  dockMagnify: boolean;
  dockAutoHide: boolean;
  aiEngine: AiEngineMode;
  geminiModel: string;
  groqModel: string;
  claudeModel: string;
  openrouterModel: string;
  openaiCompatModel: string;
  localHfModelId: string;
  localVisionModelId: string;
  localHfDevice: LocalComputeDevice;
  pytorchServerUrl: string;
  academicProfile: AcademicProfile;
  workspacePrefs: WorkspaceTogglePrefs;
  lockSecurity: LockSecuritySettings;
  soundMuted: boolean;
  darkMode: boolean;
  offlineOnlyMode: boolean;
  codeFiles: CodeWorkspaceFile[];
  lab2dScene: Lab2dSavedScene;
  motionProjects: MotionProject[];
  appStoreApps: ScholarAppPackage[];
  installedAppIds: string[];
  appStoreData: Record<string, Record<string, SsValue>>;
  customAgents: CustomAiAgent[];
  updatedAt: string;
}

const STORAGE_KEY = 'o_level_scholar_os_v2';
const PENDING_DIFF_KEY = 'o_level_scholar_os_pending_diff_v1';
export const DB_NAME = 'scholar_os_offline_db';
export const STORE_NAME = 'workspace';

const ALL_SUBJECTS: SubjectCode[] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];

export const DEFAULT_LOCK_SECURITY: LockSecuritySettings = {
  enabled: false,
  displayName: 'Scholar',
  hint: '',
  passwordHash: '',
  passwordSalt: '',
  autoLockMinutes: 0,
  requireOnWake: true,
};

export function createDefaultScholarState(): ScholarState {
  const checklistDone: Record<string, boolean> = {};
  NIGHT_BEFORE_CHECKLIST.forEach((_, idx) => {
    checklistDone[`night-${idx}`] = false;
  });

  return {
    notes: INITIAL_NOTES,
    flashcards: INITIAL_FLASHCARDS,
    mistakes: INITIAL_MISTAKES,
    testScores: INITIAL_TEST_SCORES,
    tasks: INITIAL_TASKS,
    syllabus: INITIAL_SYLLABUS,
    exams: INITIAL_EXAMS,
    schedule: INITIAL_SCHEDULE,
    workbook: INITIAL_WORKBOOK,
    vfsFolders: INITIAL_VFS_FOLDERS,
    vfsFiles: [],
    desktopShortcuts: [],
    chatSessions: [],
    healthLogs: {},
    healthGoals: { ...DEFAULT_HEALTH_GOALS },
    compassDeclination: 0,
    checklistDone,
    activeSubjects: ALL_SUBJECTS,
    studyingTopicIds: [],
    studyFocusOnly: false,
    cursorStyle: 'system',
    wallpaper: 'liquid-blue',
    animationSpeed: 'smooth',
    experienceMode: 'auto',
    dockMagnify: true,
    dockAutoHide: false,
    aiEngine: 'auto',
    geminiModel: 'gemini-3.5-flash-lite',
    groqModel: 'llama-3.3-70b-versatile',
    claudeModel: 'claude-sonnet-4-20250514',
    openrouterModel: 'google/gemini-helium',
    openaiCompatModel: 'gpt-4o-mini',
    localHfModelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    localVisionModelId: 'onnx-community/Florence-2-base-ft',
    localHfDevice: 'auto',
    pytorchServerUrl: 'http://localhost:8008',
    academicProfile: { ...DEFAULT_ACADEMIC_PROFILE },
    workspacePrefs: { ...DEFAULT_WORKSPACE_PREFS },
    lockSecurity: { ...DEFAULT_LOCK_SECURITY },
    soundMuted: false,
    darkMode: true,
    offlineOnlyMode: false,
    codeFiles: createDefaultCodeFiles(),
    lab2dScene: createDefaultLab2dScene(),
    motionProjects: createDefaultMotionProjects(),
    appStoreApps: createDefaultAppStoreApps(),
    installedAppIds: createDefaultInstalledAppIds(),
    appStoreData: {},
    customAgents: [],
    updatedAt: new Date().toISOString(),
  };
}

function mergeLatestSyllabus(saved?: SyllabusTopic[]): SyllabusTopic[] {
  const savedMap = new Map<string, SyllabusTopic>();
  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (item && item.code) savedMap.set(item.code, item);
    }
  }
  return INITIAL_SYLLABUS.map((official) => {
    const existing = savedMap.get(official.code);
    return existing ? { ...official, confidence: existing.confidence } : official;
  });
}

function normalizeShortcuts(raw: unknown): DesktopShortcut[] {
  if (!Array.isArray(raw)) return [];
  const validKinds = new Set<ShortcutKind>(['app', 'url', 'note', 'gdoc', 'file']);
  const out: DesktopShortcut[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<DesktopShortcut>;
    if (!s.id || !s.label || !s.target || !s.kind || !validKinds.has(s.kind)) continue;
    if ((s.kind === 'url' || s.kind === 'gdoc') && !isSafeHttpUrl(s.target)) continue;
    out.push({
      id: String(s.id).slice(0, 80),
      label: String(s.label).trim().slice(0, 48) || 'Shortcut',
      kind: s.kind,
      target: String(s.target).slice(0, 1024),
      iconKey: typeof s.iconKey === 'string' && s.iconKey ? s.iconKey : 'link',
      accent: typeof s.accent === 'string' && s.accent ? s.accent : 'from-sky-500 to-blue-600',
    });
  }
  return out;
}

function normalizeChatSessions(raw: unknown): ChatSession[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatSession[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<ChatSession>;
    if (!s.id || typeof s.id !== 'string') continue;
    const rawMsgs = Array.isArray(s.messages) ? s.messages : [];
    const messages: ChatMessage[] = [];
    for (const m of rawMsgs.slice(-80)) {
      if (!m || typeof m !== 'object') continue;
      const cm = m as Partial<ChatMessage>;
      if ((cm.role !== 'user' && cm.role !== 'assistant') || typeof cm.content !== 'string') continue;
      const rawAtt = Array.isArray(cm.attachments) ? cm.attachments : [];
      const attachments: ChatAttachmentPreview[] = rawAtt
        .slice(0, 6)
        .filter((a): a is ChatAttachmentPreview => Boolean(a && typeof a === 'object' && typeof a.name === 'string'))
        .map((a, idx) => ({
          id: typeof a.id === 'string' && a.id ? a.id.slice(0, 64) : `att-${idx}`,
          name: a.name.slice(0, 120),
          kind: a.kind === 'image' || a.kind === 'pdf' ? a.kind : 'doc',
          previewDataUrl:
            typeof a.previewDataUrl === 'string' &&
            a.previewDataUrl.startsWith('data:image/') &&
            a.previewDataUrl.length <= 24_000
              ? a.previewDataUrl
              : undefined,
          pageCount: typeof a.pageCount === 'number' && a.pageCount > 0 ? Math.min(999, Math.round(a.pageCount)) : undefined,
        }));
      messages.push({
        id: typeof cm.id === 'string' && cm.id ? cm.id : `msg-${messages.length}`,
        role: cm.role,
        content: cm.content.slice(0, 24_000),
        createdAt: typeof cm.createdAt === 'string' ? cm.createdAt : new Date().toISOString(),
        engineLabel: typeof cm.engineLabel === 'string' ? cm.engineLabel.slice(0, 80) : undefined,
        ...(attachments.length > 0 ? { attachments } : {}),
      });
    }
    out.push({
      id: s.id.slice(0, 80),
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 80) : 'New Study Chat',
      persona: typeof s.persona === 'string' && s.persona ? s.persona.slice(0, 40) : 'coach',
      messages,
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
    });
  }
  return out;
}

function normalizeLockSecurity(raw: unknown, fallback: LockSecuritySettings): LockSecuritySettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const l = raw as Partial<LockSecuritySettings>;
  const autoLock =
    l.autoLockMinutes === 0 || l.autoLockMinutes === 5 || l.autoLockMinutes === 15 || l.autoLockMinutes === 30
      ? l.autoLockMinutes
      : fallback.autoLockMinutes;
  const hash = typeof l.passwordHash === 'string' ? l.passwordHash : '';
  const salt = typeof l.passwordSalt === 'string' ? l.passwordSalt : '';
  return {
    enabled: Boolean(l.enabled && hash && salt),
    displayName: typeof l.displayName === 'string' && l.displayName.trim() ? l.displayName.trim().slice(0, 40) : fallback.displayName,
    hint: typeof l.hint === 'string' ? l.hint.slice(0, 120) : '',
    passwordHash: hash,
    passwordSalt: salt,
    autoLockMinutes: autoLock,
    requireOnWake: typeof l.requireOnWake === 'boolean' ? l.requireOnWake : fallback.requireOnWake,
  };
}

const VALID_AI_ENGINES = new Set<AiEngineMode>([
  'auto',
  'cloud-gemini',
  'groq',
  'claude',
  'openrouter',
  'openai-compat',
  'local-hf',
  'pytorch-server',
]);

function normalizeAppStoreData(raw: unknown): Record<string, Record<string, SsValue>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, SsValue>> = {};
  for (const [appId, bag] of Object.entries(raw as Record<string, unknown>)) {
    if (appId === '__proto__' || appId === 'constructor' || appId === 'prototype') continue;
    if (!bag || typeof bag !== 'object' || Array.isArray(bag)) continue;
    const cleanBag: Record<string, SsValue> = {};
    for (const [k, v] of Object.entries(bag as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (
        v === null ||
        typeof v === 'boolean' ||
        typeof v === 'number' ||
        typeof v === 'string' ||
        Array.isArray(v) ||
        typeof v === 'object'
      ) {
        cleanBag[k] = v as SsValue;
      }
    }
    out[appId] = cleanBag;
  }
  return out;
}

export function normalizeScholarState(
  raw: Partial<ScholarState> | null | undefined,
  preserveLockFrom?: LockSecuritySettings,
): ScholarState {
  const defaults = createDefaultScholarState();
  const parsed = raw && typeof raw === 'object' ? raw : {};
  const lockBase = preserveLockFrom ?? defaults.lockSecurity;
  const normalizedApps = normalizeAppStoreApps(parsed.appStoreApps);
  const normalizedInstalled =
    parsed.installedAppIds === undefined
      ? defaults.installedAppIds
      : normalizeInstalledAppIds(parsed.installedAppIds, normalizedApps);

  return {
    ...defaults,
    ...parsed,
    notes: Array.isArray(parsed.notes) ? parsed.notes : defaults.notes,
    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : defaults.flashcards,
    mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : defaults.mistakes,
    testScores: Array.isArray(parsed.testScores) ? parsed.testScores : defaults.testScores,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
    syllabus: mergeLatestSyllabus(parsed.syllabus),
    exams: Array.isArray(parsed.exams) ? parsed.exams : defaults.exams,
    schedule: Array.isArray(parsed.schedule) ? parsed.schedule : defaults.schedule,
    workbook: Array.isArray(parsed.workbook) ? parsed.workbook : defaults.workbook,
    vfsFolders:
      Array.isArray(parsed.vfsFolders) && parsed.vfsFolders.length > 0
        ? parsed.vfsFolders.some((f) => f?.id === 'folder-downloads')
          ? parsed.vfsFolders
          : [
              ...parsed.vfsFolders,
              { id: 'folder-downloads', name: 'Downloads', parentId: null, createdAt: '2026-01-01T00:00:00.000Z' },
            ]
        : defaults.vfsFolders,
    vfsFiles: Array.isArray(parsed.vfsFiles) ? parsed.vfsFiles : [],
    desktopShortcuts: normalizeShortcuts(parsed.desktopShortcuts),
    chatSessions: normalizeChatSessions(parsed.chatSessions),
    healthLogs:
      parsed.healthLogs && typeof parsed.healthLogs === 'object' && !Array.isArray(parsed.healthLogs)
        ? parsed.healthLogs
        : {},
    healthGoals:
      parsed.healthGoals && typeof parsed.healthGoals === 'object'
        ? {
            waterMl: Math.max(500, Math.min(6000, Number(parsed.healthGoals.waterMl) || DEFAULT_HEALTH_GOALS.waterMl)),
            sleepHours: Math.max(4, Math.min(14, Number(parsed.healthGoals.sleepHours) || DEFAULT_HEALTH_GOALS.sleepHours)),
            moveMinutes: Math.max(5, Math.min(300, Number(parsed.healthGoals.moveMinutes) || DEFAULT_HEALTH_GOALS.moveMinutes)),
          }
        : { ...DEFAULT_HEALTH_GOALS },
    compassDeclination:
      typeof parsed.compassDeclination === 'number' && Number.isFinite(parsed.compassDeclination)
        ? Math.max(-45, Math.min(45, parsed.compassDeclination))
        : 0,
    checklistDone:
      parsed.checklistDone && typeof parsed.checklistDone === 'object'
        ? { ...defaults.checklistDone, ...parsed.checklistDone }
        : defaults.checklistDone,
    activeSubjects:
      Array.isArray(parsed.activeSubjects) && parsed.activeSubjects.length > 0
        ? parsed.activeSubjects
        : defaults.activeSubjects,
    studyingTopicIds: Array.isArray(parsed.studyingTopicIds) ? parsed.studyingTopicIds : [],
    studyFocusOnly: typeof parsed.studyFocusOnly === 'boolean' ? parsed.studyFocusOnly : false,
    cursorStyle:
      parsed.cursorStyle === 'macos' || parsed.cursorStyle === 'ring' || parsed.cursorStyle === 'system'
        ? parsed.cursorStyle
        : 'system',
    wallpaper:
      parsed.wallpaper === 'liquid-blue' ||
      parsed.wallpaper === 'obsidian-mesh' ||
      parsed.wallpaper === 'aurora-prism' ||
      parsed.wallpaper === 'minimal-slate'
        ? parsed.wallpaper
        : 'liquid-blue',
    animationSpeed:
      parsed.animationSpeed === 'smooth' ||
      parsed.animationSpeed === 'snappy' ||
      parsed.animationSpeed === 'reduced'
        ? parsed.animationSpeed
        : 'smooth',
    experienceMode:
      parsed.experienceMode === 'auto' ||
      parsed.experienceMode === 'os' ||
      parsed.experienceMode === 'desktop' ||
      parsed.experienceMode === 'mobile'
        ? parsed.experienceMode
        : 'auto',
    dockMagnify: typeof parsed.dockMagnify === 'boolean' ? parsed.dockMagnify : true,
    dockAutoHide: typeof parsed.dockAutoHide === 'boolean' ? parsed.dockAutoHide : false,
    aiEngine:
      parsed.aiEngine && VALID_AI_ENGINES.has(parsed.aiEngine)
        ? parsed.aiEngine
        : 'auto',
    geminiModel:
      typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
        ? parsed.geminiModel.trim().replace(/^gemini-(?:2\.5|2\.0|1\.5)-flash(?:-lite)?$/, 'gemini-3.5-flash-lite')
        : defaults.geminiModel,
    groqModel:
      typeof parsed.groqModel === 'string' && parsed.groqModel.trim()
        ? parsed.groqModel.trim()
        : defaults.groqModel,
    claudeModel:
      typeof parsed.claudeModel === 'string' && parsed.claudeModel.trim()
        ? parsed.claudeModel.trim()
        : defaults.claudeModel,
    openrouterModel:
      typeof parsed.openrouterModel === 'string' && parsed.openrouterModel.trim()
        ? (() => {
            const slug = parsed.openrouterModel.trim();
            const map: Record<string, string> = {
              'google/gemini-2.5-flash': 'google/gemini-helium',
              'google/gemini-2.5-pro': 'google/gemini-helium',
              'google/gemini-2.0-flash': 'google/gemini-helium',
              'anthropic/claude-3.5-haiku': 'anthropic/claude-haiku-5.5',
              'openai/gpt-4o-mini': 'google/gemini-helium',
              'qwen/qwen2.5-vl-72b-instruct:free': 'nvidia/nemotron-3.5-lightning:free',
            };
            return map[slug] ?? slug;
          })()
        : defaults.openrouterModel,
    openaiCompatModel:
      typeof parsed.openaiCompatModel === 'string' && parsed.openaiCompatModel.trim()
        ? parsed.openaiCompatModel.trim()
        : defaults.openaiCompatModel,
    localHfModelId:
      typeof parsed.localHfModelId === 'string' && parsed.localHfModelId.trim()
        ? parsed.localHfModelId
        : defaults.localHfModelId,
    localVisionModelId:
      typeof parsed.localVisionModelId === 'string' && parsed.localVisionModelId.trim()
        ? migrateVisionModelId(parsed.localVisionModelId)
        : defaults.localVisionModelId,
    localHfDevice:
      parsed.localHfDevice === 'auto' || parsed.localHfDevice === 'wasm' || parsed.localHfDevice === 'webgpu'
        ? parsed.localHfDevice
        : 'auto',
    pytorchServerUrl:
      typeof parsed.pytorchServerUrl === 'string' && parsed.pytorchServerUrl.trim()
        ? parsed.pytorchServerUrl
        : defaults.pytorchServerUrl,
    academicProfile: normalizeAcademicProfile(parsed.academicProfile),
    workspacePrefs: normalizeWorkspacePrefs(parsed.workspacePrefs),
    lockSecurity: preserveLockFrom
      ? {
          ...preserveLockFrom,
          displayName:
            typeof parsed.lockSecurity?.displayName === 'string' && parsed.lockSecurity.displayName.trim()
              ? parsed.lockSecurity.displayName.trim().slice(0, 40)
              : preserveLockFrom.displayName,
        }
      : normalizeLockSecurity(parsed.lockSecurity, lockBase),
    soundMuted: typeof parsed.soundMuted === 'boolean' ? parsed.soundMuted : defaults.soundMuted,
    darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : defaults.darkMode,
    offlineOnlyMode: typeof parsed.offlineOnlyMode === 'boolean' ? parsed.offlineOnlyMode : false,
    codeFiles: normalizeCodeFiles(parsed.codeFiles),
    lab2dScene: normalizeLab2dScene(parsed.lab2dScene),
    motionProjects: normalizeMotionProjects(parsed.motionProjects),
    appStoreApps: normalizedApps,
    installedAppIds: normalizedInstalled,
    appStoreData: normalizeAppStoreData(parsed.appStoreData),
    customAgents: normalizeCustomAgents(parsed.customAgents),
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
  };
}

/**
 * Strip local device lock-screen password hash/salt and oversized binary payloads
 * before syncing to Cloud SQL so another device never receives unexpected lock
 * credentials or bloated JSONB diffs.
 */
export function stripSensitiveForSync(state: ScholarState): ScholarState {
  return {
    ...state,
    vfsFiles: state.vfsFiles.map((f) =>
      typeof f.dataUrl === 'string' && f.dataUrl.length > 1_500_000
        ? { ...f, dataUrl: undefined }
        : f,
    ),
    chatSessions: state.chatSessions.map((s) => ({
      ...s,
      messages: s.messages.map((m) =>
        m.attachments && m.attachments.length > 0
          ? { ...m, attachments: m.attachments.map(({ previewDataUrl: _drop, ...rest }) => rest) }
          : m,
      ),
    })),
    lockSecurity: {
      ...state.lockSecurity,
      enabled: false,
      passwordHash: '',
      passwordSalt: '',
      hint: '',
    },
  };
}

export const SYNCABLE_STATE_KEYS: ReadonlyArray<keyof ScholarState> = [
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
];

const SYNCABLE_KEY_SET = new Set<string>(SYNCABLE_STATE_KEYS);

export interface StateSyncDiff {
  changedKeys: string[];
  patch: Record<string, unknown>;
}

/**
 * Compute a safe batched diff of top-level ScholarState fields (always including
 * academicProfile and workspacePrefs when modified) with sensitive local fields stripped.
 */
export function computeStateSyncDiff(
  previous: ScholarState | null,
  next: ScholarState,
  extraDirtyKeys: Iterable<string> = [],
): StateSyncDiff {
  const safeNext = stripSensitiveForSync(next);
  const safePrev = previous ? stripSensitiveForSync(previous) : null;
  const dirty = new Set<string>();

  for (const key of extraDirtyKeys) {
    if (SYNCABLE_KEY_SET.has(key) && key !== 'updatedAt') {
      dirty.add(key);
    }
  }

  for (const key of SYNCABLE_STATE_KEYS) {
    if (key === 'updatedAt') continue;
    if (!safePrev) {
      dirty.add(key);
      continue;
    }
    const prevVal = safePrev[key];
    const nextVal = safeNext[key];
    if (prevVal === nextVal) continue;
    if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
      dirty.add(key);
    }
  }

  if (dirty.size === 0) {
    return { changedKeys: [], patch: {} };
  }

  const patch: Record<string, unknown> = {};
  const changedKeys = Array.from(dirty);
  for (const key of changedKeys) {
    patch[key] = safeNext[key as keyof ScholarState];
  }
  patch.updatedAt = safeNext.updatedAt;
  return { changedKeys, patch };
}

export function applyStateSyncDiff(
  base: Partial<ScholarState> | null | undefined,
  patch: unknown,
): Record<string, unknown> {
  const merged: Record<string, unknown> =
    base && typeof base === 'object' && !Array.isArray(base) ? { ...base } : {};
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return merged;
  }
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (!SYNCABLE_KEY_SET.has(key)) continue;
    if (key === 'lockSecurity' && value && typeof value === 'object') {
      const ls = value as Partial<LockSecuritySettings>;
      merged[key] = {
        ...ls,
        enabled: false,
        passwordHash: '',
        passwordSalt: '',
        hint: '',
      };
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

export function loadPendingSyncKeys(): string[] {
  try {
    const raw = localStorage.getItem(PENDING_DIFF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((k): k is string => typeof k === 'string' && SYNCABLE_KEY_SET.has(k));
  } catch {
    return [];
  }
}

export function savePendingSyncKeys(keys: Iterable<string>): void {
  try {
    const list = Array.from(new Set(keys)).filter((k) => SYNCABLE_KEY_SET.has(k) && k !== 'updatedAt');
    if (list.length === 0) {
      localStorage.removeItem(PENDING_DIFF_KEY);
    } else {
      localStorage.setItem(PENDING_DIFF_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLocalState(): ScholarState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultScholarState();
    const parsed = JSON.parse(raw) as Partial<ScholarState>;
    return normalizeScholarState(parsed);
  } catch {
    return createDefaultScholarState();
  }
}

export function saveLocalState(state: ScholarState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded (e.g. large PDF/PPTX/DOCX uploaded): keep slim copy in localStorage;
    // full binary files are persisted in IndexedDB below.
    try {
      const slim: ScholarState = {
        ...state,
        vfsFiles: state.vfsFiles.map((f) =>
          typeof f.dataUrl === 'string' && f.dataUrl.length > 80_000 ? { ...f, dataUrl: undefined } : f,
        ),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    } catch {
      // ignore secondary quota errors
    }
  }
  void writeIndexedDb(state);
}

function openScholarDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDb(state: ScholarState): Promise<void> {
  const db = await openScholarDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(state, 'snapshot');
      store.put(state.academicProfile, 'academicProfile');
      store.put(state.workspacePrefs, 'workspacePrefs');
      store.put(state.codeFiles, 'codeFiles');
      store.put(state.lab2dScene, 'lab2dScene');
      store.put(state.motionProjects, 'motionProjects');
      store.put(state.appStoreApps, 'appStoreApps');
      store.put(state.installedAppIds, 'installedAppIds');
      store.put(state.appStoreData, 'appStoreData');
      store.put(state.customAgents, 'customAgents');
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

export async function writeAcademicProfileIndexedDb(
  profile: AcademicProfile,
  workspacePrefs?: WorkspaceTogglePrefs,
): Promise<void> {
  const db = await openScholarDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(profile, 'academicProfile');
      if (workspacePrefs) {
        store.put(workspacePrefs, 'workspacePrefs');
      }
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

export async function loadIndexedDbState(): Promise<{
  snapshot: Partial<ScholarState> | null;
  academicProfile: AcademicProfile | null;
  workspacePrefs: WorkspaceTogglePrefs | null;
} | null> {
  const db = await openScholarDb();
  if (!db) return null;
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const snapReq = store.get('snapshot');
      const profReq = store.get('academicProfile');
      const prefsReq = store.get('workspacePrefs');
      tx.oncomplete = () => {
        resolve({
          snapshot: snapReq.result && typeof snapReq.result === 'object' ? (snapReq.result as Partial<ScholarState>) : null,
          academicProfile: profReq.result && typeof profReq.result === 'object' ? normalizeAcademicProfile(profReq.result) : null,
          workspacePrefs: prefsReq.result && typeof prefsReq.result === 'object' ? normalizeWorkspacePrefs(prefsReq.result) : null,
        });
      };
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}
