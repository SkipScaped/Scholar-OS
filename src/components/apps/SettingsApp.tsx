import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  ExternalLink,
  Gift,
  GraduationCap,
  HardDrive,
  Info,
  Layout,
  Lock,
  MessageSquare,
  Monitor,
  MousePointer2,
  Palette,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AcademicProfileFields } from '@/src/components/AcademicProfileFields';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Switch } from '@/src/components/ui/switch';
import {
  getTailoredHubCopy,
  type AcademicProfile,
  type WorkspaceTogglePrefs,
} from '@/src/utils/academicProfile';
import { cn } from '@/src/lib/utils';
import {
  STUDENT_BENEFITS,
  STUDENT_BENEFIT_CATEGORIES,
  type BenefitCategory,
} from '@/src/data/studentBenefits';
import {
  CANONICAL_MODEL_CACHE_NAME,
  checkPyTorchServerHealth,
  clearLocalModelCache,
  DEFAULT_PROVIDER_MODELS,
  exportWorkspaceTrainingJsonl,
  fetchAiProviderStatus,
  generateLocalReply,
  getBrowserStorageEstimate,
  getLocalModelSnapshot,
  initLocalModel,
  isValidModelSlug,
  LOCAL_TEXT_PRESETS,
  LOCAL_VISION_PRESETS,
  migrateVisionModelId,
  queryPyTorchServer,
  runUnifiedText,
  subscribeLocalModel,
  unloadLocalModel,
  type AiProviderStatus,
  type LocalComputeDevice,
  type LocalModelSnapshot,
  type PyTorchHealth,
} from '../../utils/localLlm';
import { formatMegabytes } from '../../utils/localModelHelpers';
import { formatEstimateMemoryLabel } from '../../utils/utilityAppHelpers';
import type { SubjectCode } from '../../utils/scholarLogic';
import { hashPasscode, validatePasscodeInput, verifyPasscode } from '../../utils/securityHelpers';
import { soundFx } from '../../utils/soundFx';
import {
  stripSensitiveForSync,
  type AiEngineMode,
  type AnimationPreset,
  type AutoLockMinutes,
  type ExperienceMode,
  type ScholarState,
  type WallpaperTheme,
} from '../../utils/storage';

export type SettingsSection =
  | 'academic-profile'
  | 'benefits'
  | 'appearance'
  | 'cursor'
  | 'animations'
  | 'ai-ml'
  | 'security'
  | 'pwa'
  | 'subjects'
  | 'about';

interface SettingsAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onUpdateAcademicProfile?: (updater: (prev: AcademicProfile) => AcademicProfile) => void;
  onUpdateWorkspacePrefs?: (updater: (prev: WorkspaceTogglePrefs) => WorkspaceTogglePrefs) => void;
  user?: User | null;
  isOnline?: boolean;
  pendingSyncCount?: number;
  hasDriveToken?: boolean;
  onOpenAuthModal?: (tab?: 'signup' | 'login') => void;
  onSyncNow?: () => Promise<void>;
  onRestoreFromDrive?: () => Promise<{ ok: boolean; message: string }>;
  sectionRequest?: { section: SettingsSection; nonce: number } | null;
  onLockNow?: () => void;
  onOpenApp?: (appId: string) => void;
  onOpenPricing?: () => void;
}

const WALLPAPERS: Array<{ id: WallpaperTheme; label: string; preview: string }> = [
  {
    id: 'liquid-blue',
    label: 'macOS Liquid Blue',
    preview: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 55%, #020617 100%)',
  },
  {
    id: 'obsidian-mesh',
    label: 'Obsidian Mesh',
    preview: 'radial-gradient(circle at 25% 25%, #334155 0%, #0f172a 55%, #020617 100%)',
  },
  {
    id: 'aurora-prism',
    label: 'Aurora Prism',
    preview: 'linear-gradient(135deg, #06b6d4 0%, #6366f1 50%, #ec4899 100%)',
  },
  {
    id: 'minimal-slate',
    label: 'Minimal Studio Slate',
    preview: 'linear-gradient(160deg, #1e293b 0%, #0f172a 100%)',
  },
];

const SUBJECT_CODES: Array<{ subject: SubjectCode; code: string }> = [
  { subject: 'Physics', code: '5054' },
  { subject: 'Chemistry', code: '5070' },
  { subject: 'Computer Science', code: '2210' },
  { subject: 'Mathematics', code: '4024' },
];

export const SettingsApp: React.FC<SettingsAppProps> = ({
  state,
  updateState,
  onUpdateAcademicProfile,
  onUpdateWorkspacePrefs,
  user = null,
  isOnline = true,
  pendingSyncCount = 0,
  hasDriveToken = false,
  onOpenAuthModal,
  onSyncNow,
  onRestoreFromDrive,
  sectionRequest,
  onLockNow,
  onOpenApp,
  onOpenPricing,
}) => {
  const [section, setSection] = useState<SettingsSection>('academic-profile');
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [restoringDrive, setRestoringDrive] = useState(false);
  const [benefitCategory, setBenefitCategory] = useState<BenefitCategory | 'All'>('All');

  useEffect(() => {
    if (sectionRequest?.section) {
      setSection(sectionRequest.section);
    }
  }, [sectionRequest]);

  const hubCopy = getTailoredHubCopy(state.academicProfile);

  const handleProfileChange = (updater: (prev: AcademicProfile) => AcademicProfile) => {
    if (onUpdateAcademicProfile) {
      onUpdateAcademicProfile(updater);
    } else {
      updateState((prev) => ({
        ...prev,
        academicProfile: updater(prev.academicProfile),
      }));
    }
  };

  const handleWorkspacePrefsChange = (updater: (prev: WorkspaceTogglePrefs) => WorkspaceTogglePrefs) => {
    if (onUpdateWorkspacePrefs) {
      onUpdateWorkspacePrefs(updater);
    } else {
      updateState((prev) => ({
        ...prev,
        workspacePrefs: updater(prev.workspacePrefs),
      }));
    }
  };
  const [modelSnap, setModelSnap] = useState<LocalModelSnapshot>(() => getLocalModelSnapshot());
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [pytorchHealth, setPytorchHealth] = useState<PyTorchHealth | null>(null);
  const [checkingPyTorch, setCheckingPyTorch] = useState(false);

  const [providerStatus, setProviderStatus] = useState<AiProviderStatus>({
    gemini: false,
    groq: false,
    claude: false,
    openrouter: false,
    openaiCompat: false,
    models: DEFAULT_PROVIDER_MODELS,
  });
  const [checkingProviders, setCheckingProviders] = useState(false);
  const [storageEst, setStorageEst] = useState<{ usageMb: number; quotaMb: number } | null>(null);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [secBusy, setSecBusy] = useState(false);
  const [secNotice, setSecNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [testPrompt, setTestPrompt] = useState('State Lenz Law in one O Level mark-scheme sentence.');
  const [testOutput, setTestOutput] = useState('');
  const [testEngineUsed, setTestEngineUsed] = useState<string | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [swStatus, setSwStatus] = useState('Checking...');

  useEffect(() => subscribeLocalModel(setModelSnap), []);

  const refreshProviders = async () => {
    setCheckingProviders(true);
    try {
      const status = await fetchAiProviderStatus(state.offlineOnlyMode);
      setProviderStatus(status);
    } finally {
      setCheckingProviders(false);
    }
  };

  const refreshStorage = async () => {
    const est = await getBrowserStorageEstimate();
    setStorageEst(est);
  };

  useEffect(() => {
    if (section === 'ai-ml') {
      void refreshProviders();
      void refreshStorage();
    }
  }, [section]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          setSwStatus(regs.length > 0 ? `Active (${regs.length} Service Worker)` : 'Registered on reload');
        })
        .catch(() => setSwStatus('Unavailable'));
    } else {
      setSwStatus('Not supported in this browser');
    }
  }, []);

  const downloadText = (filename: string, content: string, mime = 'application/json') => {
    soundFx.playSuccess();
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleLoadLocalModel = async (overrideModelId?: string) => {
    soundFx.playDockTap();
    setTestError(null);
    setCacheNotice(null);
    const rawTargetId = overrideModelId || state.localHfModelId;
    const targetId = migrateVisionModelId(rawTargetId);
    if (targetId !== rawTargetId.trim() && rawTargetId.trim() === state.localVisionModelId.trim()) {
      updateState((prev) => ({ ...prev, localVisionModelId: targetId }));
    }
    try {
      await initLocalModel(targetId, 'auto', state.localHfDevice, state.offlineOnlyMode);
      soundFx.playSuccess();
      void refreshStorage();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Failed to load Hugging Face model');
    }
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecNotice(null);
    setSecBusy(true);
    try {
      if (state.lockSecurity.enabled) {
        const matches = await verifyPasscode(
          currentPass,
          state.lockSecurity.passwordHash,
          state.lockSecurity.passwordSalt,
        );
        if (!matches) {
          setSecNotice({ kind: 'err', text: 'Current passcode is incorrect.' });
          return;
        }
      }
      const validation = validatePasscodeInput(newPass, confirmPass);
      if (!validation.valid) {
        setSecNotice({ kind: 'err', text: validation.error || 'Invalid passcode.' });
        return;
      }
      const { hash, salt } = await hashPasscode(newPass);
      updateState((prev) => ({
        ...prev,
        lockSecurity: {
          ...prev.lockSecurity,
          enabled: true,
          passwordHash: hash,
          passwordSalt: salt,
        },
      }));
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      soundFx.playSuccess();
      setSecNotice({
        kind: 'ok',
        text: state.lockSecurity.enabled
          ? 'Lock screen passcode updated.'
          : 'Lock screen passcode enabled on this device.',
      });
    } catch (err) {
      setSecNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save passcode.',
      });
    } finally {
      setSecBusy(false);
    }
  };

  const handleRemovePasscode = async () => {
    if (!state.lockSecurity.enabled) return;
    setSecNotice(null);
    setSecBusy(true);
    try {
      const matches = await verifyPasscode(
        currentPass,
        state.lockSecurity.passwordHash,
        state.lockSecurity.passwordSalt,
      );
      if (!matches) {
        setSecNotice({ kind: 'err', text: 'Enter your current passcode to remove screen lock.' });
        return;
      }
      updateState((prev) => ({
        ...prev,
        lockSecurity: {
          ...prev.lockSecurity,
          enabled: false,
          passwordHash: '',
          passwordSalt: '',
        },
      }));
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      soundFx.playDockTap();
      setSecNotice({ kind: 'ok', text: 'Lock screen passcode removed.' });
    } finally {
      setSecBusy(false);
    }
  };

  const handleUnloadLocalModel = () => {
    soundFx.playDockTap();
    unloadLocalModel();
    setTestError(null);
  };

  const handleClearCache = async () => {
    soundFx.playDockTap();
    unloadLocalModel();
    const cleared = await clearLocalModelCache();
    setCacheNotice(cleared ? 'Cleared cached Hugging Face weights from browser storage.' : 'No cached model weights found.');
    void refreshStorage();
  };

  const handleCheckPyTorch = async () => {
    soundFx.playDockTap();
    setCheckingPyTorch(true);
    try {
      const res = await checkPyTorchServerHealth(state.pytorchServerUrl);
      setPytorchHealth(res);
      if (res.ok) soundFx.playSuccess();
    } finally {
      setCheckingPyTorch(false);
    }
  };

  const handleRunInferenceTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    setTestBusy(true);
    setTestError(null);
    setTestOutput('');
    setTestEngineUsed(null);
    try {
      if (state.aiEngine === 'pytorch-server') {
        const res = await queryPyTorchServer(state.pytorchServerUrl, testPrompt.trim());
        setTestEngineUsed(`PyTorch Server (${res.model || 'local'})`);
        setTestOutput(res.text || '(Empty model output)');
      } else if (state.aiEngine === 'local-hf' || (state.aiEngine === 'auto' && modelSnap.status === 'ready')) {
        setTestEngineUsed(`In-Browser HF (${modelSnap.status === 'ready' ? modelSnap.modelId : state.localHfModelId})`);
        const reply = await generateLocalReply(
          testPrompt.trim(),
          undefined,
          state.localHfModelId,
          160,
          (_tok, accumulated) => {
            setTestOutput(accumulated);
          },
          0,
          state.localHfDevice,
        );
        setTestOutput(reply || '(Empty model output)');
      } else {
        const res = await runUnifiedText({
          state,
          prompt: testPrompt.trim(),
          maxNewTokens: 160,
          cloudRequest: async () => {
            const r = await fetch('/api/ai/research', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ query: testPrompt.trim() }),
            });
            const data = (await r.json()) as { report?: string; text?: string; error?: string };
            if (!r.ok) throw new Error(data.error || 'Cloud tutor unavailable');
            return { text: data.report || data.text || '' };
          },
        });
        setTestEngineUsed(res.engine);
        setTestOutput(res.text || '(Empty model output)');
      }
      soundFx.playSuccess();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Inference test failed');
    } finally {
      setTestBusy(false);
    }
  };

  const toggleSubject = (sub: SubjectCode) => {
    soundFx.playDockTap();
    updateState((prev) => {
      const exists = prev.activeSubjects.includes(sub);
      if (exists && prev.activeSubjects.length === 1) return prev;
      return {
        ...prev,
        activeSubjects: exists
          ? prev.activeSubjects.filter((s) => s !== sub)
          : [...prev.activeSubjects, sub],
      };
    });
  };

  const statusVariant =
    modelSnap.status === 'ready'
      ? 'success'
      : modelSnap.status === 'loading' || modelSnap.status === 'generating'
      ? 'default'
      : modelSnap.status === 'error'
      ? 'destructive'
      : 'secondary';

  const isModelActive =
    modelSnap.status === 'loading' || modelSnap.status === 'ready' || modelSnap.status === 'generating';

  const isCurrentModelLoaded =
    modelSnap.status === 'ready' &&
    modelSnap.modelId.toLowerCase() === state.localHfModelId.trim().toLowerCase() &&
    (state.localHfDevice === 'auto' || modelSnap.device === state.localHfDevice);

  const isCurrentVisionLoaded =
    modelSnap.status === 'ready' &&
    modelSnap.modelId.toLowerCase() === state.localVisionModelId.trim().toLowerCase() &&
    (state.localHfDevice === 'auto' || modelSnap.device === state.localHfDevice);

  const memoryLabel = formatEstimateMemoryLabel(modelSnap.memoryMb, storageEst);

  return (
    <div className="h-full flex flex-col md:flex-row text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside className="w-full md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-border p-2.5 md:p-3 bg-white/35 dark:bg-slate-950/35">
        <p className="hidden md:block px-2.5 py-1 mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          System Settings
        </p>
        <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible no-scrollbar">
          {(
            [
              ['academic-profile', 'Academic Profile', GraduationCap],
              ['benefits', 'Student Benefits', Gift],
              ['appearance', 'Appearance & Wallpaper', Palette],
              ['cursor', 'Mouse & Trackpad', MousePointer2],
              ['animations', 'Animations & Sound', Sparkles],
              ['ai-ml', 'AI Providers & Local LLM', Cpu],
              ['security', 'Security & Lock Screen', ShieldCheck],
              ['pwa', 'PWA & Storage', HardDrive],
              ['subjects', 'Currently Studying', BookOpen],
              ['about', 'About & System Info', Info],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button
              key={id}
              type="button"
              variant={section === id ? 'default' : 'ghost'}
              onClick={() => {
                soundFx.playDockTap();
                setSection(id);
              }}
              className="md:w-full justify-start gap-2 px-3 py-2 h-8 md:h-9 rounded-xl shrink-0"
            >
              <Icon className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </Button>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-5 overflow-auto space-y-5">
        {section === 'academic-profile' && (
          <div className="space-y-4 max-w-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">Academic Profile</h3>
                <p className="text-xs text-muted-foreground">
                  Choose your student track, board or curriculum, university, and degree to tailor AI prompts and study presets.
                </p>
              </div>
              {onOpenAuthModal && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenAuthModal(user ? 'login' : 'signup')}
                  className="whitespace-nowrap shrink-0"
                >
                  {user ? 'Manage Account' : 'Sign Up / Log In'}
                </Button>
              )}
            </div>

            <Card>
              <CardContent className="p-4">
                <AcademicProfileFields
                  profile={state.academicProfile}
                  onChangeProfile={handleProfileChange}
                  displayName={state.lockSecurity.displayName}
                  onChangeDisplayName={(nextName) =>
                    updateState((prev) => ({
                      ...prev,
                      lockSecurity: {
                        ...prev.lockSecurity,
                        displayName: nextName.slice(0, 40),
                      },
                    }))
                  }
                  workspacePrefs={state.workspacePrefs}
                  onChangeWorkspacePrefs={handleWorkspacePrefsChange}
                  showWorkspaceToggles
                  activeSubjects={state.activeSubjects}
                  onApplyRecommendedSubjects={(subjects) => {
                    updateState((prev) => ({ ...prev, activeSubjects: subjects }));
                    soundFx.playSuccess();
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold flex items-center gap-1.5">
                    {isOnline ? (
                      <Cloud className="w-4 h-4 text-primary shrink-0" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    Local Storage &amp; Google Drive Backup
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Your notes, flashcards, and files stay strictly in IndexedDB on this device. Firebase is used only for account sign-in and optional community app uploads.
                    {hasDriveToken
                      ? ' Google Drive is connected for private backup.'
                      : ' Enable Google Drive above and reconnect to back up to your own Drive.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasDriveToken && onSyncNow ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!isOnline || syncingProfile}
                        onClick={async () => {
                          setSyncingProfile(true);
                          try {
                            await onSyncNow();
                          } finally {
                            setSyncingProfile(false);
                          }
                        }}
                        className="whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className={cn('w-3.5 h-3.5', syncingProfile && 'animate-spin')} />
                        {syncingProfile ? 'Backing up...' : 'Back up to Drive'}
                      </Button>
                      {onRestoreFromDrive && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!isOnline || restoringDrive}
                          onClick={async () => {
                            setRestoringDrive(true);
                            try {
                              await onRestoreFromDrive();
                            } finally {
                              setRestoringDrive(false);
                            }
                          }}
                          className="whitespace-nowrap shrink-0"
                        >
                          {restoringDrive ? 'Restoring...' : 'Restore from Drive'}
                        </Button>
                      )}
                    </>
                  ) : onOpenAuthModal ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onOpenAuthModal(user ? 'login' : 'signup')}
                      className="whitespace-nowrap shrink-0"
                    >
                      {user ? 'Connect Google Drive' : 'Sign Up / Log In'}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {section === 'benefits' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Student Benefits &amp; Perks</h3>
              <p className="text-xs text-muted-foreground">
                Verified global discounts and free tools available to school and university students across 200+ countries.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Benefit categories">
              {STUDENT_BENEFIT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={benefitCategory === cat}
                  onClick={() => {
                    soundFx.playDockTap();
                    setBenefitCategory(cat);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer whitespace-nowrap',
                    benefitCategory === cat
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-white/60 dark:bg-slate-900/60 border-border text-foreground hover:bg-secondary',
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {STUDENT_BENEFITS.filter(
                (b) => benefitCategory === 'All' || b.category === benefitCategory,
              ).map((benefit) => (
                <Card key={benefit.id}>
                  <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-foreground leading-snug">
                          {benefit.name}
                        </h4>
                        <span className="text-[10px] font-semibold text-muted-foreground shrink-0">
                          {benefit.category}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-primary">{benefit.perk}</p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {benefit.description}
                      </p>
                      <p className="text-[10px] text-muted-foreground/85">
                        Eligibility: {benefit.eligibility}
                      </p>
                    </div>
                    <a
                      href={benefit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline self-start"
                    >
                      Claim / Check Eligibility
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {section === 'appearance' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Appearance & Wallpaper</h3>
              <p className="text-xs text-muted-foreground">
                Customize Liquid Glass surface mode and desktop backdrop.
              </p>
            </div>

            <Card>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold">Dark Liquid Glass Theme</p>
                  <p className="text-[11px] text-muted-foreground">
                    Switch between dark frosted obsidian and bright liquid frosted glass.
                  </p>
                </div>
                <Switch
                  aria-label="Toggle dark glass theme"
                  checked={state.darkMode}
                  onCheckedChange={(checked) => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, darkMode: checked }));
                  }}
                />
              </CardContent>
            </Card>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">Workspace Experience Mode</p>
                <span className="text-[11px] text-muted-foreground">
                  Switch anytime from the Scholar OS menu
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {(
                  [
                    {
                      id: 'auto' as ExperienceMode,
                      label: 'Auto (Recommended)',
                      desc: 'Mobile App on phones, Full OS on larger screens.',
                      icon: Sparkles,
                    },
                    {
                      id: 'os' as ExperienceMode,
                      label: 'Full OS Mode',
                      desc: 'Floating windows, wallpaper, widgets, and dock.',
                      icon: Monitor,
                    },
                    {
                      id: 'desktop' as ExperienceMode,
                      label: 'Desktop App Mode',
                      desc: 'Clean single-window workspace with a slim app rail.',
                      icon: Layout,
                    },
                    {
                      id: 'mobile' as ExperienceMode,
                      label: 'Mobile App Mode',
                      desc: 'Full-screen touch shell with bottom tab bar.',
                      icon: Smartphone,
                    },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = (state.experienceMode ?? 'auto') === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        updateState((prev) => ({ ...prev, experienceMode: mode.id }));
                      }}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-all duration-150 cursor-pointer space-y-1.5',
                        active
                          ? 'border-primary ring-2 ring-primary/30 bg-primary/10'
                          : 'border-border bg-card/70 hover:bg-card',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Icon className={cn('w-4 h-4', active ? 'text-primary' : 'text-muted-foreground')} />
                        {active && (
                          <span className="text-[10px] font-semibold text-primary">Active</span>
                        )}
                      </div>
                      <p className="text-xs font-semibold leading-tight">{mode.label}</p>
                      <p className="text-[11px] text-muted-foreground leading-snug">{mode.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Desktop Wallpaper</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, wallpaper: wp.id }));
                    }}
                    className={cn(
                      'rounded-xl border p-2.5 text-left transition-all duration-150 cursor-pointer',
                      state.wallpaper === wp.id
                        ? 'border-primary ring-2 ring-primary/30 bg-primary/10'
                        : 'border-border bg-card/70 hover:bg-card',
                    )}
                  >
                    <div
                      className="h-16 rounded-lg mb-2 border border-white/15"
                      style={{ background: wp.preview }}
                    />
                    <p className="text-xs font-semibold">{wp.label}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'cursor' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Custom Mouse & Trackpad</h3>
              <p className="text-xs text-muted-foreground">
                Native system cursor gives zero-latency hardware tracking and exact click alignment. Optional styled pointers yield automatically on touch devices.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  ['system', 'Native System Cursor · Recommended', 'Zero-latency OS hardware pointer with exact hotspot accuracy everywhere.'],
                  ['macos', 'macOS Liquid Arrow', 'Crisp vector arrow pointer synced directly to pointermove with exact tip alignment.'],
                  ['ring', 'Precision Dot & Halo', 'Minimal target dot with bounded halo ring for graphing and 2D/3D lab precision.'],
                ] as const
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, cursorStyle: id }));
                  }}
                  className={cn(
                    'rounded-xl border p-4 text-left space-y-1.5 transition-all duration-150 cursor-pointer',
                    state.cursorStyle === id
                      ? 'border-primary bg-primary/12 ring-2 ring-primary/25'
                      : 'border-border bg-card/70 hover:bg-card',
                  )}
                >
                  <p className="text-xs font-bold">{title}</p>
                  <p className="text-[11px] text-muted-foreground">{desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {section === 'animations' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Window Animations, Dock & Audio</h3>
              <p className="text-xs text-muted-foreground">
                Fine-tune spring physics for open, minimize, maximize, snap tiling, and Dock magnification.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  ['smooth', 'Smooth Spring', 'Balanced macOS elastic window open & dock transitions.'],
                  ['snappy', 'Ultra Snappy', 'Tight low-latency springs for rapid multitasking.'],
                  ['reduced', 'Reduced Motion', 'Minimal fast fades for maximum battery & low motion.'],
                ] as Array<[AnimationPreset, string, string]>
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, animationSpeed: id }));
                  }}
                  className={cn(
                    'rounded-xl border p-4 text-left space-y-1.5 transition-all duration-150 cursor-pointer',
                    state.animationSpeed === id
                      ? 'border-primary bg-primary/12 ring-2 ring-primary/25'
                      : 'border-border bg-card/70 hover:bg-card',
                  )}
                >
                  <p className="text-xs font-bold">{title}</p>
                  <p className="text-[11px] text-muted-foreground">{desc}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold">Dock Hover Magnification</p>
                    <p className="text-[11px] text-muted-foreground">Spring cosine wave zoom on Dock icons.</p>
                  </div>
                  <Switch
                    aria-label="Toggle dock hover magnification"
                    checked={state.dockMagnify}
                    onCheckedChange={(checked) => {
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, dockMagnify: checked }));
                    }}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold">Auto-Hide Dock</p>
                    <p className="text-[11px] text-muted-foreground">Slide Dock away until you move to the bottom edge.</p>
                  </div>
                  <Switch
                    aria-label="Toggle auto-hide dock"
                    checked={state.dockAutoHide}
                    onCheckedChange={(checked) => {
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, dockAutoHide: checked }));
                    }}
                  />
                </CardContent>
              </Card>

              <Card className="sm:col-span-2">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Volume2 className="w-4 h-4 text-primary shrink-0" />
                    <div>
                      <p className="text-xs font-semibold">Tactile UI Sound Effects</p>
                      <p className="text-[11px] text-muted-foreground">Window chimes, flips, and quiz feedback.</p>
                    </div>
                  </div>
                  <Switch
                    aria-label="Toggle tactile UI sound effects"
                    checked={!state.soundMuted}
                    onCheckedChange={(checked) =>
                      updateState((prev) => ({ ...prev, soundMuted: !checked }))
                    }
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {section === 'ai-ml' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">AI Providers & Local LLM Studio</h3>
                <p className="text-xs text-muted-foreground">
                  Choose Gemini, Groq, Claude, OpenRouter, an OpenAI-compatible endpoint, an on-device Hugging Face ONNX model (text or vision/OCR), or your own PyTorch server.
                </p>
              </div>
              {onOpenApp && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenApp('ai-chat')}
                  className="shrink-0 gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Open Scholar AI
                </Button>
              )}
            </div>

            <Card>
              <CardHeader className="pb-2.5">
                <CardTitle>Preferred AI Inference Engine</CardTitle>
                <CardDescription>
                  Applied across Scholar Chat, Notes Vault, Workbook Maker, Study-Maxer, STEM Shorts, and Built-in Browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['auto', 'Auto (Cloud + Local)'],
                    ['local-hf', 'On-Device Local'],
                    ['cloud-gemini', 'Gemini API'],
                    ['groq', 'Groq API'],
                    ['claude', 'Claude API'],
                    ['openrouter', 'OpenRouter API'],
                    ['openai-compat', 'OpenAI-Compatible'],
                    ['pytorch-server', 'Local PyTorch API'],
                  ] as Array<[AiEngineMode, string]>
                ).map(([mode, label]) => (
                  <Button
                    key={mode}
                    type="button"
                    size="sm"
                    variant={state.aiEngine === mode ? 'default' : 'secondary'}
                    onClick={() => {
                      soundFx.playDockTap();
                      updateState((prev) => ({ ...prev, aiEngine: mode }));
                    }}
                    className="h-9 text-xs"
                  >
                    {label}
                  </Button>
                ))}
              </CardContent>
            </Card>

            {/* Cloud API Providers (Server-Side Secrets) */}
            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>Cloud API Providers (Server-Side Secrets)</CardTitle>
                    <CardDescription className="mt-1">
                      API keys stay securely on the server and are never stored in the browser. Add keys in Settings &gt; Secrets.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={checkingProviders}
                    onClick={() => void refreshProviders()}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingProviders ? 'animate-spin' : ''}`} />
                    Refresh Status
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {[
                  {
                    id: 'gemini',
                    title: 'Gemini API',
                    envKey: 'Secret: GEMINI_API_KEY',
                    ready: providerStatus.gemini,
                    models: providerStatus.models.gemini,
                    selected: state.geminiModel,
                    allowCustom: false,
                    onChange: (val: string) => updateState((p) => ({ ...p, geminiModel: val })),
                  },
                  {
                    id: 'groq',
                    title: 'Groq API',
                    envKey: 'Secret: GROQ_API_KEY',
                    ready: providerStatus.groq,
                    models: providerStatus.models.groq,
                    selected: state.groqModel,
                    allowCustom: false,
                    onChange: (val: string) => updateState((p) => ({ ...p, groqModel: val })),
                  },
                  {
                    id: 'claude',
                    title: 'Claude API',
                    envKey: 'Secret: ANTHROPIC_API_KEY',
                    ready: providerStatus.claude,
                    models: providerStatus.models.claude,
                    selected: state.claudeModel,
                    allowCustom: false,
                    onChange: (val: string) => updateState((p) => ({ ...p, claudeModel: val })),
                  },
                  {
                    id: 'openrouter',
                    title: 'OpenRouter API',
                    envKey: 'Secret: OPENROUTER_API_KEY',
                    ready: providerStatus.openrouter,
                    models: providerStatus.models.openrouter,
                    selected: state.openrouterModel,
                    allowCustom: true,
                    onChange: (val: string) => updateState((p) => ({ ...p, openrouterModel: val })),
                  },
                  {
                    id: 'openai-compat',
                    title: 'OpenAI-Compatible',
                    envKey: 'Secrets: OPENAI_COMPAT_BASE_URL + OPENAI_COMPAT_API_KEY',
                    ready: providerStatus.openaiCompat,
                    models: providerStatus.models['openai-compat'],
                    selected: state.openaiCompatModel,
                    allowCustom: true,
                    onChange: (val: string) => updateState((p) => ({ ...p, openaiCompatModel: val })),
                  },
                ].map((prov) => {
                  const inList = prov.models.includes(prov.selected);
                  const slugValid = !prov.selected.trim() || isValidModelSlug(prov.selected);
                  return (
                    <div
                      key={prov.id}
                      className="rounded-xl border border-border bg-background/55 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="font-semibold">{prov.title}</p>
                        <Badge variant={prov.ready ? 'success' : 'secondary'} className="text-[10px]">
                          {prov.ready ? 'Ready' : 'Not configured'}
                        </Badge>
                      </div>
                      <select
                        aria-label={`${prov.title} preset model`}
                        value={inList ? prov.selected : '__custom__'}
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') prov.onChange(e.target.value);
                        }}
                        className="w-full rounded-lg border border-border bg-white/90 dark:bg-slate-900 px-2 py-1.5 font-mono text-[11px] outline-none focus:ring-2 focus:ring-ring"
                      >
                        {prov.models.map((m) => (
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
                        {!inList && prov.selected && (
                          <option value="__custom__">Custom: {prov.selected}</option>
                        )}
                      </select>
                      {prov.allowCustom && (
                        <div className="space-y-0.5">
                          <input
                            type="text"
                            aria-label={`${prov.title} custom model slug`}
                            value={prov.selected}
                            onChange={(e) => prov.onChange(e.target.value)}
                            placeholder={prov.id === 'openrouter' ? 'provider/model-name' : 'model-id'}
                            className={cn(
                              'w-full rounded-lg border bg-white/85 dark:bg-slate-900/80 px-2 py-1 font-mono text-[11px] outline-none focus:ring-1',
                              slugValid
                                ? 'border-border focus:ring-ring'
                                : 'border-rose-500 focus:ring-rose-500',
                            )}
                          />
                          {!slugValid && (
                            <p className="text-[10px] text-rose-500">
                              Use letters, digits, and . _ : / - only.
                            </p>
                          )}
                        </div>
                      )}
                      <p className="text-[10px] text-muted-foreground font-mono break-all">
                        {prov.envKey}
                      </p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* In-Browser Hugging Face Transformers.js */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>1. In-Browser Hugging Face ONNX Model</CardTitle>
                    <CardDescription className="mt-1">
                      Runs inside a background Web Worker on your device CPU (WASM) or WebGPU. Cached locally for offline use.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={statusVariant} className="font-mono uppercase tabular-nums">
                      {modelSnap.status}
                      {modelSnap.status === 'loading' ? ` ${modelSnap.progress}%` : ''}
                    </Badge>
                    {modelSnap.device && (
                      <Badge variant="outline" className="font-mono uppercase">
                        {modelSnap.device === 'wasm' ? 'CPU (WASM)' : 'WebGPU'}
                      </Badge>
                    )}
                    {modelSnap.dtype && (
                      <Badge variant="outline" className="font-mono">
                        {modelSnap.dtype}
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3.5 text-xs">
                {/* Compute Device selector */}
                <div className="rounded-xl border border-border bg-background/55 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">On-Device Compute Backend</p>
                    <p className="text-[11px] text-muted-foreground">
                      Choose CPU (WASM) to force execution on your local processor (
                      {typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                        ? `${navigator.hardwareConcurrency} cores detected`
                        : 'local CPU'}
                      ).
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label="Local compute backend"
                    className="inline-flex rounded-lg bg-slate-900/5 dark:bg-white/10 p-0.5 gap-1"
                  >
                    {(
                      [
                        ['wasm', 'CPU (WASM)'],
                        ['auto', 'Auto'],
                        ['webgpu', 'WebGPU'],
                      ] as Array<[LocalComputeDevice, string]>
                    ).map(([dev, label]) => (
                      <button
                        key={dev}
                        type="button"
                        aria-pressed={state.localHfDevice === dev}
                        onClick={() => {
                          soundFx.playDockTap();
                          updateState((prev) => ({ ...prev, localHfDevice: dev }));
                        }}
                        className={cn(
                          'px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer',
                          state.localHfDevice === dev
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Text & Chat Preset Model Cards */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Text &amp; Chat Models
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LOCAL_TEXT_PRESETS.map((preset) => {
                      const selected = state.localHfModelId.trim().toLowerCase() === preset.id.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            soundFx.playDockTap();
                            updateState((prev) => ({ ...prev, localHfModelId: preset.id }));
                          }}
                          className={cn(
                            'rounded-xl border p-3 text-left space-y-1.5 transition-all duration-150 cursor-pointer flex flex-col justify-between',
                            selected
                              ? 'border-primary bg-primary/10 ring-2 ring-primary/25'
                              : 'border-border bg-background/50 hover:bg-background/80',
                          )}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-bold leading-snug">{preset.label}</p>
                              {preset.chatRecommended && (
                                <Badge variant="default" className="text-[10px] px-1.5 py-0">
                                  Best for Chat
                                </Badge>
                              )}
                              {preset.recommended && (
                                <Badge variant="success" className="text-[10px] px-1.5 py-0">
                                  Lightest CPU
                                </Badge>
                              )}
                            </div>
                            <p className="text-[10px] font-mono text-muted-foreground break-all">{preset.id}</p>
                            <p className="text-[10px] font-mono text-muted-foreground">{preset.sizeLabel}</p>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">{preset.summary}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vision & OCR Preset Model Cards */}
                <div className="space-y-2 pt-2 border-t border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Vision &amp; OCR Models (Diagrams &amp; Scanned PDFs)
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={modelSnap.status === 'loading' || modelSnap.status === 'generating'}
                      onClick={() => void handleLoadLocalModel(state.localVisionModelId)}
                      className="h-7 text-[11px]"
                    >
                      <RefreshCw className={`w-3 h-3 ${modelSnap.status === 'loading' && modelSnap.modality === 'vision' ? 'animate-spin' : ''}`} />
                      {isCurrentVisionLoaded ? 'Vision Model Loaded' : 'Load Vision Model'}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LOCAL_VISION_PRESETS.map((preset) => {
                      const selected = state.localVisionModelId.trim().toLowerCase() === preset.id.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            soundFx.playDockTap();
                            updateState((prev) => ({ ...prev, localVisionModelId: preset.id }));
                          }}
                          className={cn(
                            'rounded-xl border p-3 text-left space-y-1.5 transition-all duration-150 cursor-pointer flex flex-col justify-between',
                            selected
                              ? 'border-violet-500 bg-violet-500/10 ring-2 ring-violet-500/25'
                              : 'border-border bg-background/50 hover:bg-background/80',
                          )}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-bold leading-snug">{preset.label}</p>
                              {preset.visionRecommended && (
                                <Badge variant="default" className="text-[10px] px-1.5 py-0">
                                  Recommended VLM
                                </Badge>
                              )}
                            </div>
                            <p className="text-[10px] font-mono text-muted-foreground break-all">{preset.id}</p>
                            <p className="text-[10px] font-mono text-muted-foreground">{preset.sizeLabel}</p>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">{preset.summary}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Model repo input + actions */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={state.localHfModelId}
                    onChange={(e) => updateState((prev) => ({ ...prev, localHfModelId: e.target.value }))}
                    aria-label="Hugging Face ONNX text model repository ID"
                    className="flex-1 rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
                    placeholder="Xenova/LaMini-Flan-T5-77M"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      disabled={modelSnap.status === 'loading' || modelSnap.status === 'generating'}
                      onClick={() => void handleLoadLocalModel()}
                      size="lg"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${modelSnap.status === 'loading' && modelSnap.modality !== 'vision' ? 'animate-spin' : ''}`} />
                      {isCurrentModelLoaded
                        ? 'Loaded in Browser'
                        : modelSnap.status === 'loading'
                        ? `Downloading ${modelSnap.progress}%`
                        : 'Load Text Model'}
                    </Button>
                    {isModelActive && (
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={handleUnloadLocalModel}
                      >
                        <Square className="w-3 h-3" />
                        Unload
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="lg"
                      onClick={() => void handleClearCache()}
                      title="Delete cached model weights"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear Cache
                    </Button>
                  </div>
                </div>

                {/* Live Progress Bar & Byte Counter */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate">{modelSnap.statusMessage}</span>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      {memoryLabel && (
                        <span className="text-[10px] text-foreground/80">{memoryLabel}</span>
                      )}
                      {modelSnap.totalBytes > 0 ? (
                        <span>
                          {formatMegabytes(modelSnap.loadedBytes)} / {formatMegabytes(modelSnap.totalBytes)}
                        </span>
                      ) : modelSnap.loadedBytes > 0 && modelSnap.status === 'loading' ? (
                        <span>{formatMegabytes(modelSnap.loadedBytes)} downloaded</span>
                      ) : null}
                    </div>
                  </div>
                  {(modelSnap.status === 'loading' || modelSnap.progress > 0) && (
                    <div
                      role="progressbar"
                      aria-label="Local model download progress"
                      aria-valuenow={modelSnap.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 w-full overflow-hidden rounded-full bg-secondary"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300 ease-out',
                          modelSnap.status === 'ready' ? 'bg-emerald-500' : 'bg-primary',
                        )}
                        style={{ width: `${Math.max(2, Math.min(100, modelSnap.progress))}%` }}
                      />
                    </div>
                  )}
                  {modelSnap.activeFile && modelSnap.status === 'loading' && (
                    <p className="text-[10px] font-mono text-muted-foreground truncate">
                      File: {modelSnap.activeFile}
                    </p>
                  )}
                </div>

                {modelSnap.error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{modelSnap.error}</span>
                  </div>
                )}

                {cacheNotice && (
                  <p className="text-[11px] text-muted-foreground">{cacheNotice}</p>
                )}

                {/* Local PyTorch FastAPI Endpoint */}
                <div className="pt-3 border-t border-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      Custom Python PyTorch Inference URL (<code className="font-mono">ml/local_inference_server.py</code>)
                    </p>
                    {pytorchHealth && (
                      <Badge variant={pytorchHealth.ok ? 'success' : 'destructive'} className="gap-1">
                        {pytorchHealth.ok ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {pytorchHealth.ok
                          ? `Connected · ${pytorchHealth.model || 'PyTorch'}${pytorchHealth.device ? ` · ${pytorchHealth.device}` : ''}${pytorchHealth.via ? ` (${pytorchHealth.via})` : ''}`
                          : 'Offline'}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={state.pytorchServerUrl}
                      onChange={(e) => {
                        setPytorchHealth(null);
                        updateState((prev) => ({ ...prev, pytorchServerUrl: e.target.value }));
                      }}
                      aria-label="Local PyTorch FastAPI server URL"
                      className="flex-1 rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
                      placeholder="http://localhost:8008"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      disabled={checkingPyTorch}
                      onClick={() => void handleCheckPyTorch()}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingPyTorch ? 'animate-spin' : ''}`} />
                      {checkingPyTorch ? 'Checking...' : 'Test Connection'}
                    </Button>
                  </div>
                  {pytorchHealth && !pytorchHealth.ok && pytorchHealth.error && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{pytorchHealth.error}</p>
                  )}
                </div>

                {/* Live Streaming Prompt Tester */}
                <form onSubmit={handleRunInferenceTest} className="pt-3 border-t border-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">Test Inference Prompt (Live Streaming)</p>
                    {testEngineUsed && <Badge variant="secondary">{testEngineUsed}</Badge>}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={testPrompt}
                      onChange={(e) => setTestPrompt(e.target.value)}
                      aria-label="Test inference prompt"
                      className="flex-1 rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                    />
                    <Button type="submit" variant="success" size="lg" disabled={testBusy || !testPrompt.trim()}>
                      <Send className="w-3.5 h-3.5" />
                      {testBusy ? 'Generating...' : state.aiEngine === 'pytorch-server' ? 'Run PyTorch' : state.aiEngine === 'local-hf' ? 'Run Local HF' : 'Run Test'}
                    </Button>
                  </div>
                  {testError && (
                    <p role="alert" className="text-rose-600 dark:text-rose-400 leading-relaxed">
                      {testError}
                    </p>
                  )}
                  {testOutput && (
                    <pre className="whitespace-pre-wrap rounded-lg bg-slate-950/85 text-slate-100 p-3 font-mono text-[11px] leading-relaxed">
                      {testOutput}
                    </pre>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* PyTorch + Google Colab Training Kit */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>2. PyTorch LoRA + Google Colab Training Pipeline (/ml)</CardTitle>
                <CardDescription className="pt-1">
                  Includes <code className="font-mono">ml/build_dataset.py</code>, <code className="font-mono">ml/train_scholar_llm.py</code>, <code className="font-mono">ml/O_Level_Scholar_Colab_Trainer.ipynb</code>, and <code className="font-mono">ml/local_inference_server.py</code>. Export your flashcards, notes, mistakes, and syllabus to JSONL, train on a Colab T4 GPU with PyTorch + PEFT LoRA, then run the FastAPI server or export ONNX.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <Button
                  type="button"
                  onClick={() =>
                    downloadText(
                      'o_level_personal_train.jsonl',
                      exportWorkspaceTrainingJsonl(state),
                      'application/jsonl',
                    )
                  }
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Workspace JSONL Dataset
                </Button>
                <pre className="rounded-lg bg-slate-950 text-sky-300 p-3 font-mono text-[11px] overflow-x-auto">
{`python3 ml/build_dataset.py
python3 ml/train_scholar_llm.py --base_model HuggingFaceTB/SmolLM2-135M-Instruct --epochs 4
python3 ml/local_inference_server.py --model ml/checkpoints/scholar-smollm2-merged --port 8008`}
                </pre>
              </CardContent>
            </Card>
          </div>
        )}

        {section === 'security' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">Security & Lock Screen</h3>
                <p className="text-xs text-muted-foreground">
                  Protect this device with a local passcode (stored as a salted PBKDF2 hash and never synced to the cloud).
                </p>
              </div>
              {onLockNow && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    soundFx.playDockTap();
                    onLockNow();
                  }}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Now
                </Button>
              )}
            </div>

            <Card>
              <CardHeader className="pb-2.5">
                <CardTitle>Profile & Hint</CardTitle>
                <CardDescription>Displayed on the lock screen and restart screens.</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label htmlFor="sec-display-name" className="font-semibold">
                    Display Name
                  </label>
                  <input
                    id="sec-display-name"
                    maxLength={40}
                    value={state.lockSecurity.displayName}
                    onChange={(e) =>
                      updateState((prev) => ({
                        ...prev,
                        lockSecurity: { ...prev.lockSecurity, displayName: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sec-hint" className="font-semibold">
                    Optional Passcode Hint
                  </label>
                  <input
                    id="sec-hint"
                    maxLength={120}
                    placeholder="Never put the passcode itself here"
                    value={state.lockSecurity.hint}
                    onChange={(e) =>
                      updateState((prev) => ({
                        ...prev,
                        lockSecurity: { ...prev.lockSecurity, hint: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {state.lockSecurity.enabled ? 'Change or Remove Passcode' : 'Set a Lock Screen Passcode'}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Minimum 4 characters. Press Alt+L anytime to lock immediately.
                    </CardDescription>
                  </div>
                  <Badge variant={state.lockSecurity.enabled ? 'success' : 'secondary'}>
                    {state.lockSecurity.enabled ? 'Passcode Active' : 'No Passcode'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSavePasscode(e)} className="space-y-3 text-xs">
                  {state.lockSecurity.enabled && (
                    <div className="space-y-1">
                      <label htmlFor="sec-current-pass" className="font-semibold">
                        Current Passcode
                      </label>
                      <input
                        id="sec-current-pass"
                        type="password"
                        value={currentPass}
                        onChange={(e) => setCurrentPass(e.target.value)}
                        autoComplete="current-password"
                        className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="sec-new-pass" className="font-semibold">
                        New Passcode
                      </label>
                      <input
                        id="sec-new-pass"
                        type="password"
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        autoComplete="new-password"
                        placeholder="At least 4 characters"
                        className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="sec-confirm-pass" className="font-semibold">
                        Confirm Passcode
                      </label>
                      <input
                        id="sec-confirm-pass"
                        type="password"
                        value={confirmPass}
                        onChange={(e) => setConfirmPass(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Re-enter passcode"
                        className="w-full rounded-lg border border-border bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>
                  {secNotice && (
                    <p
                      role={secNotice.kind === 'err' ? 'alert' : 'status'}
                      className={
                        secNotice.kind === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-rose-600 dark:text-rose-400 font-medium'
                      }
                    >
                      {secNotice.text}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" size="sm" disabled={secBusy}>
                      {secBusy
                        ? 'Saving...'
                        : state.lockSecurity.enabled
                        ? 'Update Passcode'
                        : 'Enable Passcode Lock'}
                    </Button>
                    {state.lockSecurity.enabled && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={secBusy}
                        onClick={() => void handleRemovePasscode()}
                      >
                        Remove Passcode
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">Auto-Lock After Inactivity</p>
                    <p className="text-[11px] text-muted-foreground">
                      Automatically locks when a passcode is active and idle.
                    </p>
                  </div>
                  <select
                    aria-label="Auto-lock timeout"
                    value={state.lockSecurity.autoLockMinutes}
                    onChange={(e) =>
                      updateState((prev) => ({
                        ...prev,
                        lockSecurity: {
                          ...prev.lockSecurity,
                          autoLockMinutes: Number(e.target.value) as AutoLockMinutes,
                        },
                      }))
                    }
                    className="rounded-lg border border-border bg-white/85 dark:bg-slate-900 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value={0}>Off</option>
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
                  <div>
                    <p className="font-semibold">Require Passcode on Wake</p>
                    <p className="text-[11px] text-muted-foreground">
                      Show the lock screen when waking from Sleep.
                    </p>
                  </div>
                  <Switch
                    aria-label="Require passcode when waking from sleep"
                    checked={state.lockSecurity.requireOnWake}
                    onCheckedChange={(checked) =>
                      updateState((prev) => ({
                        ...prev,
                        lockSecurity: { ...prev.lockSecurity, requireOnWake: checked },
                      }))
                    }
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {section === 'pwa' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Progressive Web App & Offline Vault</h3>
              <p className="text-xs text-muted-foreground">
                Inspect Service Worker offline readiness and export your local Scholar OS data.
              </p>
            </div>

            <Card>
              <CardContent className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-primary" />
                    Service Worker Status
                  </span>
                  <Badge variant="success" className="gap-1 font-mono">
                    <CheckCircle2 className="w-3 h-3" />
                    {swStatus}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  Notes: {state.notes.length} · Flashcards: {state.flashcards.length} · Mistakes: {state.mistakes.length} · Finder Files: {state.vfsFiles.length}
                </p>
                <div className="pt-1">
                  <Button
                    type="button"
                    onClick={() =>
                      downloadText(
                        `scholar-os-backup-${new Date().toISOString().slice(0, 10)}.json`,
                        JSON.stringify(stripSensitiveForSync(state), null, 2),
                      )
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Full Backup (.json)
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {section === 'subjects' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">{hubCopy.subjectsHeading}</h3>
              <p className="text-xs text-muted-foreground">
                Toggle which subjects appear when &quot;Studying Only&quot; filter is active across apps and desktop shortcuts.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUBJECT_CODES.map((item) => {
                const active = state.activeSubjects.includes(item.subject);
                return (
                  <Card
                    key={item.code}
                    className={cn(
                      'transition-all duration-150',
                      active ? 'border-primary/60 bg-primary/8' : 'opacity-75',
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold">{item.subject}</p>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          Cambridge Syllabus {item.code}
                        </p>
                      </div>
                      <Switch
                        aria-label={`Toggle ${item.subject}`}
                        checked={active}
                        onCheckedChange={() => toggleSubject(item.subject)}
                      />
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
        {section === 'about' && (
          <div className="space-y-4 max-w-2xl">
            <div>
              <h3 className="text-base font-bold">About &amp; System Info</h3>
              <p className="text-xs text-muted-foreground">
                Offline-first desktop workspace for secondary, university, and independent learners.
              </p>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Scholar OS · All Boards</CardTitle>
                <CardDescription className="text-xs">
                  Made by Muhammad Aaliyan Adnan
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 border-t border-border pt-3">
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Creator</dt>
                    <dd className="font-medium">Made by Muhammad Aaliyan Adnan</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Scripting Runtime</dt>
                    <dd className="font-mono text-[11px]">ScholarScript (.ss) · Sandboxed</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Model Cache Bucket</dt>
                    <dd className="font-mono text-[11px]">{CANONICAL_MODEL_CACHE_NAME} (version-independent)</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Offline Storage</dt>
                    <dd className="font-mono text-[11px]">IndexedDB + Service Worker</dd>
                  </div>
                </dl>

                <div className="border-t border-border pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Local Workspace Vault
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    Notes: {state.notes.length} · Flashcards: {state.flashcards.length} · Finder Files:{' '}
                    {state.vfsFiles.filter((f) => !f.trashed).length} · Code Files:{' '}
                    {state.codeFiles.length} · Installed .ss Apps: {state.installedAppIds.length} · Custom Agents:{' '}
                    {state.customAgents.length}
                  </p>
                </div>

                {onOpenPricing && (
                  <div className="border-t border-border pt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Support ongoing development with the $5 / month Scholar OS pass.
                    </span>
                    <Button type="button" size="sm" variant="outline" onClick={onOpenPricing}>
                      Patreon &amp; License
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};
