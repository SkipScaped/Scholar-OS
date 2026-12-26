import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  AiBrain01Icon,
  AlertCircleIcon,
  ArrowReloadHorizontalIcon,
  BookOpen01Icon,
  Calculator01Icon,
  Calendar01Icon,
  Cancel01Icon,
  ChartLineData01Icon,
  CheckListIcon,
  CloudIcon,
  CodeIcon,
  Compass01Icon,
  CreditCardIcon,
  Database01Icon,
  Delete02Icon,
  Edit02Icon,
  Folder01Icon,
  GameController02Icon,
  GeometricShapes01Icon,
  Globe02Icon,
  HealthIcon,
  InformationCircleIcon,
  LockIcon,
  Logout01Icon,
  MapsLocation01Icon,
  Moon01Icon,
  Mortarboard01Icon,
  Note01Icon,
  Search01Icon,
  Settings01Icon,
  ShutDownIcon,
  SlidersHorizontalIcon,
  Store01Icon,
  Sun01Icon,
  TestTube01Icon,
  Video01Icon,
  VolumeHighIcon,
  VolumeOffIcon,
} from '@hugeicons/core-free-icons';
import { AnimatePresence, motion } from 'motion/react';
import liquidWallpaper from './assets/images/macos_liquid_wallpaper_1797269467027.jpg';
import { AdminUnlockPage } from './components/AdminUnlockPage';
import { AppIconTile } from './components/AppIconTile';
import { AuthModal, type AuthActionResult, type AuthModalTab } from './components/AuthModal';
import { ControlCenter } from './components/ControlCenter';
import { CustomCursor } from './components/CustomCursor';
import { DesktopWidgets } from './components/DesktopWidgets';
import Dock, { type DockEntry, type DockMenuItem } from './components/Dock';
import { LandingPricingView } from './components/LandingPricingView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QuantaRunnerPanel } from './components/QuantaRunnerPanel';
import { ScholarScriptRunner } from './components/ScholarScriptRunner';
import { ShortcutModal } from './components/ShortcutModal';
import { SpotlightSearch } from './components/SpotlightSearch';
import {
  SystemOverlays,
  type PowerConfirmKind,
  type SystemPowerState,
} from './components/SystemOverlays';
import { WindowFrame, type WindowInstance } from './components/WindowFrame';
import { DesktopAppShell } from './components/WorkspaceModeShells';
import { ScholarPocketApp } from './components/mobile/ScholarPocketApp';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import { AiChatApp } from './components/apps/AiChatApp';
import { BrowserApp } from './components/apps/BrowserApp';
import { CompassApp } from './components/apps/CompassApp';
import { DatasetStudioApp } from './components/apps/DatasetStudioApp';
import { FileExplorerApp } from './components/apps/FileExplorerApp';
import { GoogleMapsApp } from './components/apps/GoogleMapsApp';
import { GraphingCalcApp } from './components/apps/GraphingCalcApp';
import { HealthApp } from './components/apps/HealthApp';
import { Lab2DMotionApp } from './components/apps/Lab2DMotionApp';
import { Lab3DStudioApp } from './components/apps/Lab3DStudioApp';
import { NotesVaultApp } from './components/apps/NotesVaultApp';
import { PastPapersApp } from './components/apps/PastPapersApp';
import { ScholarAppStoreApp, renderStoreIcon } from './components/apps/ScholarAppStoreApp';
import { ScholarArcadeApp } from './components/apps/ScholarArcadeApp';
import { ScholarCodeApp } from './components/apps/ScholarCodeApp';
import { ScholarHubApp } from './components/apps/ScholarHubApp';
import { SettingsApp, type SettingsSection } from './components/apps/SettingsApp';
import { StemShortsYouTubeApp } from './components/apps/StemShortsYouTubeApp';
import { StemToolsApp } from './components/apps/StemToolsApp';
import { StudyMaxerApp } from './components/apps/StudyMaxerApp';
import { TeacherLmsApp } from './components/apps/TeacherLmsApp';
import { WorkbookMistakesApp } from './components/apps/WorkbookMistakesApp';
import type { NoteItem } from './data/scholarSeed';
import {
  initAuthState,
  logOut,
  reloadCurrentUser,
  requestPasswordReset,
  resendVerificationEmail,
  saveUserAccountToFirestore,
  signInWithEmailPassword,
  signInWithGoogle,
  signUpWithEmailPassword,
} from './lib/firebase';
import {
  loadWorkspaceBackupFromDrive,
  saveWorkspaceBackupToDrive,
} from './utils/googleDriveSync';
import { getTailoredHubCopy, type AcademicProfile, type WorkspaceTogglePrefs } from './utils/academicProfile';
import { formatFirebaseAuthError, isUserEmailVerified } from './utils/authHelpers';
import { startAnimatedFavicon } from './utils/animatedFavicon';
import {
  buildPatreonAuthorizeUrl,
  clearStoredLicenseReceipt,
  consumePatreonOAuthCallback,
  getOrCreateDeviceId,
  recheckStoredLicense,
  verifyLicenseKey,
  verifyPatreonOAuthCode,
  type VerifiedLicense,
} from './utils/license';
import {
  requestPersistentStorage,
  setLocalAiLicenseChecker,
} from './utils/localLlm';
import { detectCodeLanguage, type CodeWorkspaceFile } from './utils/scholarCodeLogic';
import type { SubjectCode } from './utils/scholarLogic';
import type { SsSavedNoteRequest } from './utils/scholarScript';
import { isSafeHttpUrl } from './utils/securityHelpers';
import { soundFx } from './utils/soundFx';
import {
  loadIndexedDbState,
  loadLocalState,
  loadPendingSyncKeys,
  normalizeScholarState,
  resolveExperienceMode,
  saveLocalState,
  savePendingSyncKeys,
  writeAcademicProfileIndexedDb,
  type DesktopShortcut,
  type ExperienceMode,
  type ScholarState,
  type VfsFile,
  type WallpaperTheme,
} from './utils/storage';

type HugeIconData = React.ComponentProps<typeof HugeiconsIcon>['icon'];

const glyph = (icon: HugeIconData) => (
  <HugeiconsIcon icon={icon} size="1em" strokeWidth={1.8} />
);

interface AppCatalogItem {
  id: string;
  title: string;
  shortTitle: string;
  accent: string;
  icon: HugeIconData;
  defaultSize: { width: number; height: number };
  disableBlur?: boolean;
  subjects?: SubjectCode[];
}

interface ContextMenuState {
  x: number;
  y: number;
  kind: 'desktop' | 'app-card' | 'shortcut';
  appId?: string;
  shortcutId?: string;
}

const APP_CATALOG: AppCatalogItem[] = [
  {
    id: 'scholar-hub',
    title: 'Scholar Hub · Study Command',
    shortTitle: 'Scholar Hub',
    accent: 'from-sky-400 via-blue-500 to-blue-600',
    icon: BookOpen01Icon,
    defaultSize: { width: 980, height: 610 },
  },
  {
    id: 'ai-chat',
    title: 'Scholar AI · Multimodal Studio',
    shortTitle: 'Scholar AI',
    accent: 'from-violet-500 via-indigo-500 to-sky-600',
    icon: AiBrain01Icon,
    defaultSize: { width: 1160, height: 685 },
  },
  {
    id: 'ai-datasets',
    title: 'AI Datasets & Fine-Tune Studio',
    shortTitle: 'AI Datasets',
    accent: 'from-violet-500 via-purple-600 to-indigo-700',
    icon: Database01Icon,
    defaultSize: { width: 1120, height: 680 },
  },
  {
    id: 'past-papers',
    title: 'Past Papers Hub · O Level, Matric, VU & Global',
    shortTitle: 'Past Papers',
    accent: 'from-emerald-500 via-teal-600 to-cyan-700',
    icon: Search01Icon,
    defaultSize: { width: 1120, height: 670 },
  },
  {
    id: 'teacher-lms',
    title: 'Scholar OS for Teachers · LMS Studio',
    shortTitle: 'Teacher LMS',
    accent: 'from-amber-500 via-orange-600 to-rose-600',
    icon: Mortarboard01Icon,
    defaultSize: { width: 1140, height: 680 },
  },
  {
    id: 'scholar-code',
    title: 'Scholar Code · VS Code Web (Desktop)',
    shortTitle: 'Scholar Code',
    accent: 'from-cyan-500 via-sky-600 to-indigo-700',
    icon: CodeIcon,
    defaultSize: { width: 1080, height: 660 },
    disableBlur: true,
  },
  {
    id: 'app-store',
    title: 'Scholar App Store · .ss & .qnt',
    shortTitle: 'App Store',
    accent: 'from-amber-400 via-orange-500 to-rose-600',
    icon: Store01Icon,
    defaultSize: { width: 1020, height: 650 },
  },
  {
    id: 'lab-2d',
    title: '2D & Motion Lab',
    shortTitle: '2D Motion Lab',
    accent: 'from-emerald-400 via-cyan-500 to-blue-600',
    icon: GeometricShapes01Icon,
    defaultSize: { width: 1060, height: 650 },
    disableBlur: true,
    subjects: ['Physics', 'Mathematics'],
  },
  {
    id: 'finder',
    title: 'Finder · File Explorer',
    shortTitle: 'Finder',
    accent: 'from-sky-400 via-sky-500 to-indigo-600',
    icon: Folder01Icon,
    defaultSize: { width: 980, height: 610 },
  },
  {
    id: 'browser',
    title: 'Scholar Browser · Web & Search',
    shortTitle: 'Browser',
    accent: 'from-cyan-400 via-sky-500 to-blue-700',
    icon: Globe02Icon,
    defaultSize: { width: 1020, height: 640 },
    disableBlur: true,
  },
  {
    id: 'notes',
    title: 'Notes Vault & Google Docs',
    shortTitle: 'Notes Vault',
    accent: 'from-indigo-400 via-indigo-500 to-violet-600',
    icon: Note01Icon,
    defaultSize: { width: 1000, height: 620 },
  },
  {
    id: 'workbook',
    title: 'Workbook, Mistake Log & Flashcards',
    shortTitle: 'Workbook',
    accent: 'from-emerald-400 via-teal-500 to-teal-600',
    icon: CheckListIcon,
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'graphing',
    title: 'Desmos Graphing & Scientific Calc',
    shortTitle: 'Desmos Graph',
    accent: 'from-blue-400 via-blue-500 to-cyan-600',
    icon: ChartLineData01Icon,
    defaultSize: { width: 1020, height: 630 },
    disableBlur: true,
    subjects: ['Mathematics', 'Physics'],
  },
  {
    id: 'stem-tools',
    title: 'STEM Lab Reference & Calculators',
    shortTitle: 'STEM Tools',
    accent: 'from-amber-400 via-orange-500 to-orange-600',
    icon: Calculator01Icon,
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'study-maxer',
    title: 'Study-Maxer, Pomodoro & Calendar',
    shortTitle: 'Study-Maxer',
    accent: 'from-cyan-400 via-cyan-500 to-sky-600',
    icon: Calendar01Icon,
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'stem-shorts',
    title: 'STEM Shorts & YouTube AI Tutor',
    shortTitle: 'STEM Shorts',
    accent: 'from-rose-400 via-rose-500 to-pink-600',
    icon: Video01Icon,
    defaultSize: { width: 980, height: 620 },
    disableBlur: true,
  },
  {
    id: 'lab-3d',
    title: 'PhET 3D Science & CS Lab',
    shortTitle: '3D Lab',
    accent: 'from-teal-500 via-slate-600 to-slate-800',
    icon: TestTube01Icon,
    defaultSize: { width: 980, height: 620 },
    disableBlur: true,
    subjects: ['Physics', 'Chemistry', 'Computer Science'],
  },
  {
    id: 'arcade',
    title: 'Formula & Ion Catcher Arcade',
    shortTitle: 'STEM Arcade',
    accent: 'from-fuchsia-400 via-purple-500 to-indigo-600',
    icon: GameController02Icon,
    defaultSize: { width: 880, height: 560 },
    disableBlur: true,
  },
  {
    id: 'maps',
    title: 'Google Maps · Places & Routes',
    shortTitle: 'Maps',
    accent: 'from-emerald-400 via-green-500 to-teal-600',
    icon: MapsLocation01Icon,
    defaultSize: { width: 1020, height: 640 },
    disableBlur: true,
  },
  {
    id: 'compass',
    title: 'Compass & Bearings',
    shortTitle: 'Compass',
    accent: 'from-rose-500 via-red-500 to-orange-600',
    icon: Compass01Icon,
    defaultSize: { width: 820, height: 600 },
  },
  {
    id: 'health',
    title: 'Health & Study Wellness',
    shortTitle: 'Health',
    accent: 'from-pink-500 via-rose-500 to-red-600',
    icon: HealthIcon,
    defaultSize: { width: 960, height: 630 },
  },
  {
    id: 'settings',
    title: 'System Settings & AI Studio',
    shortTitle: 'Settings',
    accent: 'from-slate-500 via-slate-600 to-slate-800',
    icon: Settings01Icon,
    defaultSize: { width: 980, height: 620 },
  },
];

const WALLPAPER_STYLES: Record<WallpaperTheme, string> = {
  'liquid-blue': 'radial-gradient(circle at 20% 20%, #0ea5e9 0%, #1e293b 48%, #020617 100%)',
  'obsidian-mesh':
    'radial-gradient(circle at 25% 25%, #334155 0%, #0f172a 55%, #020617 100%)',
  'aurora-prism':
    'radial-gradient(circle at 18% 20%, #06b6d4 0%, transparent 45%), radial-gradient(circle at 82% 28%, #6366f1 0%, transparent 48%), linear-gradient(155deg, #0f172a 0%, #1e1b4b 60%, #020617 100%)',
  'minimal-slate': 'linear-gradient(160deg, #1e293b 0%, #0f172a 55%, #020617 100%)',
};

function buildInitialWindow(
  appId: string,
  zIndex: number,
  override?: { title?: string; width?: number; height?: number },
): WindowInstance {
  const meta = APP_CATALOG.find((a) => a.id === appId);
  const baseW = override?.width ?? meta?.defaultSize.width ?? 760;
  const baseH = override?.height ?? meta?.defaultSize.height ?? 560;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const isCompact = vw < 768;
  const width = Math.min(baseW, vw - 40);
  const height = Math.min(baseH, vh - 140);
  const x = Math.max(16, Math.round((vw - width) / 2));
  const y = Math.max(46, Math.round((vh - height - 48) / 2));

  return {
    id: `win-${appId}`,
    appId,
    title: override?.title ?? meta?.title ?? appId,
    x,
    y,
    width,
    height,
    zIndex,
    minimized: false,
    maximized: isCompact,
  };
}

export default function App() {
  const [state, setState] = useState<ScholarState>(() => loadLocalState());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [showWidgets, setShowWidgets] = useState(true);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [mobileSubAppId, setMobileSubAppId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [licenseStatus, setLicenseStatus] = useState<'checking' | 'locked' | 'unlocked'>('unlocked');
  const [license, setLicense] = useState<VerifiedLicense | null>(() => ({
    deviceId: 'open-access',
    tier: 'Free Community Edition',
    method: 'key',
    keyHint: 'FREE-OPEN-ACCESS',
    expiresAt: '2099-12-31T23:59:59.000Z',
    verifiedOffline: true,
  }));
  const [deviceId, setDeviceId] = useState<string>('');
  const [licenseError, setLicenseError] = useState<string | null>(null);
  const [isVerifyingLicense, setIsVerifyingLicense] = useState(false);
  const licenseStatusRef = useRef<'checking' | 'locked' | 'unlocked'>('unlocked');
  licenseStatusRef.current = licenseStatus;

  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const view = new URLSearchParams(window.location.search).get('view');
    return view === 'pricing' || view === 'landing' || view === 'patreon';
  });
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return pathname === '/admin' || params.has('admin') || params.get('portal') === 'admin';
  });
  const [codeInitialPath, setCodeInitialPath] = useState<string | null>(null);
  const [pendingStoreDraft, setPendingStoreDraft] = useState<{ name: string; source: string } | null>(null);
  const [openTrashRequest, setOpenTrashRequest] = useState<{ nonce: number } | null>(null);
  const [openNoteRequest, setOpenNoteRequest] = useState<{ noteId: string; nonce: number } | null>(null);
  const [externalBrowserRequest, setExternalBrowserRequest] = useState<{
    url: string;
    nonce: number;
  } | null>(null);

  const [powerState, setPowerState] = useState<SystemPowerState>('active');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [powerConfirm, setPowerConfirm] = useState<PowerConfirmKind>(null);
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const [editingShortcut, setEditingShortcut] = useState<DesktopShortcut | null>(null);
  const powerTimersRef = useRef<number[]>([]);
  const resetWindowsOnBootRef = useRef(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('auth') === 'signup' || params.get('auth') === 'login';
  });
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>(() => {
    if (typeof window === 'undefined') return 'signup';
    return new URLSearchParams(window.location.search).get('auth') === 'login' ? 'login' : 'signup';
  });
  const [settingsSectionRequest, setSettingsSectionRequest] = useState<{
    section: SettingsSection;
    nonce: number;
  } | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => loadPendingSyncKeys().length);
  const pendingSyncKeysRef = useRef<Set<string>>(new Set(loadPendingSyncKeys()));
  const lastSyncedStateRef = useRef<ScholarState | null>(null);
  const hasRemoteSnapshotRef = useRef(false);
  const stateRef = useRef<ScholarState>(state);
  stateRef.current = state;
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsQuotaDismissed, setMapsQuotaDismissed] = useState(false);

  const zCounterRef = useRef(20);
  const [windows, setWindows] = useState<WindowInstance[]>(() => {
    const startArcade =
      typeof window !== 'undefined' && window.location.search.includes('autostart=1');
    return [buildInitialWindow(startArcade ? 'arcade' : 'scholar-hub', 20)];
  });
  const [activeWinId, setActiveWinId] = useState<string>(() => {
    const startArcade =
      typeof window !== 'undefined' && window.location.search.includes('autostart=1');
    return startArcade ? 'win-arcade' : 'win-scholar-hub';
  });

  // Sync dark mode class and sound mute preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.darkMode);
    soundFx.setMuted(state.soundMuted);
  }, [state.darkMode, state.soundMuted]);

  // Dynamic animated favicon and browser tab title matching theme and offline mode
  useEffect(() => {
    return startAnimatedFavicon({
      darkMode: state.darkMode,
      offlineOnly: state.offlineOnlyMode,
      animateTitle: true,
    });
  }, [state.darkMode, state.offlineOnlyMode]);

  // Hydrate newer offline snapshot / academic profile from IndexedDB on boot
  useEffect(() => {
    let active = true;
    void loadIndexedDbState().then((idb) => {
      if (!active || !idb) return;
      setState((prev) => {
        let next = prev;
        if (idb.snapshot && typeof idb.snapshot.updatedAt === 'string' && idb.snapshot.updatedAt > prev.updatedAt) {
          next = normalizeScholarState(idb.snapshot, prev.lockSecurity);
        }
        if (
          idb.academicProfile &&
          idb.academicProfile.updatedAt &&
          idb.academicProfile.updatedAt > (next.academicProfile.updatedAt || '')
        ) {
          next = { ...next, academicProfile: idb.academicProfile };
        }
        if (idb.workspacePrefs && !prev.academicProfile.onboardingCompleted && !idb.snapshot) {
          next = { ...next, workspacePrefs: idb.workspacePrefs };
        }
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Request persistent browser storage so downloaded local AI weights are not evicted on updates
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  // Persist offline-first locally with 350ms debounce + flush on hide/unload
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveLocalState(state);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => saveLocalState(stateRef.current);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Network status listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const onMapsQuota = () => {
      setMapsQuotaExceeded(true);
      setMapsQuotaDismissed(false);
    };
    window.addEventListener('gmp-quota-exceeded', onMapsQuota);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('gmp-quota-exceeded', onMapsQuota);
    };
  }, []);

  const openOrFocusApp = useCallback((appId: string) => {
    soundFx.playWindowOpen();
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;

    let override: { title?: string; width?: number; height?: number } | undefined;
    if (appId.startsWith('ss-app:')) {
      const pkgId = appId.slice('ss-app:'.length);
      const pkg = stateRef.current.appStoreApps.find((a) => a.id === pkgId);
      if (pkg) {
        override = { title: `${pkg.name} · v${pkg.version}`, width: 680, height: 540 };
      }
    }

    setWindows((prev) => {
      const existing = prev.find((w) => w.appId === appId);
      if (existing) {
        return prev.map((w) =>
          w.appId === appId
            ? { ...w, minimized: false, zIndex: nextZ, title: override?.title ?? w.title }
            : w,
        );
      }
      return [...prev, buildInitialWindow(appId, nextZ, override)];
    });
    setActiveWinId(`win-${appId}`);
    setContextMenu(null);
  }, []);

  // Track viewport width for Auto Experience Mode switching
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Clear pending power transition timers on unmount
  useEffect(() => {
    return () => {
      powerTimersRef.current.forEach((id) => window.clearTimeout(id));
      powerTimersRef.current = [];
    };
  }, []);

  // Idle auto-lock timer when passcode lock is enabled
  useEffect(() => {
    if (
      powerState !== 'active' ||
      !state.lockSecurity.enabled ||
      state.lockSecurity.autoLockMinutes <= 0
    ) {
      return;
    }
    const timeoutMs = state.lockSecurity.autoLockMinutes * 60_000;
    let timerId = window.setTimeout(() => setPowerState('locked'), timeoutMs);
    let lastReset = Date.now();
    const resetTimer = () => {
      const now = Date.now();
      if (now - lastReset < 1000) return;
      lastReset = now;
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setPowerState('locked'), timeoutMs);
    };
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('mousemove', resetTimer);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('mousemove', resetTimer);
    };
  }, [powerState, state.lockSecurity.enabled, state.lockSecurity.autoLockMinutes]);

  // OS Keyboard Shortcuts (Cmd/Ctrl+K Spotlight, Cmd/Ctrl+B Browser, Cmd/Ctrl+E Finder, Cmd/Ctrl+, Settings, Alt+L Lock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (powerState !== 'active') return;
      const target = e.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        soundFx.playDockTap();
        setSpotlightOpen((open) => !open);
      } else if (!isEditable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        openOrFocusApp('browser');
      } else if (!isEditable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        openOrFocusApp('finder');
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        openOrFocusApp('settings');
      } else if (
        (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'l') ||
        (e.ctrlKey && e.metaKey && e.key.toLowerCase() === 'q')
      ) {
        e.preventDefault();
        soundFx.playDockTap();
        setPowerState('locked');
      } else if (e.key === 'Escape') {
        setContextMenu(null);
        setControlCenterOpen(false);
        setSpotlightOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openOrFocusApp, powerState]);

  const queueDirtySyncKeys = useCallback((keys: Iterable<string>) => {
    let changed = false;
    for (const k of keys) {
      if (!pendingSyncKeysRef.current.has(k)) {
        pendingSyncKeysRef.current.add(k);
        changed = true;
      }
    }
    if (changed) {
      savePendingSyncKeys(pendingSyncKeysRef.current);
      setPendingSyncCount(pendingSyncKeysRef.current.size);
    }
  }, []);

  const flushBatchedSync = useCallback(async () => {
    const current = stateRef.current;
    if (!isOnline) {
      setSyncNotice('You are offline · changes stay saved locally in IndexedDB');
      return;
    }
    if (!workspaceToken) {
      setSyncNotice('Connect Google Drive in Account settings to back up your workspace.');
      return;
    }
    try {
      setSyncNotice('Backing up to Google Drive...');
      const saved = await saveWorkspaceBackupToDrive(workspaceToken, current);
      hasRemoteSnapshotRef.current = true;
      lastSyncedStateRef.current = current;
      pendingSyncKeysRef.current.clear();
      savePendingSyncKeys([]);
      setPendingSyncCount(0);
      const timeLabel = new Date(saved.modifiedTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      setSyncNotice(`Backed up to Google Drive (${timeLabel})`);
    } catch (err) {
      setSyncNotice(err instanceof Error ? err.message : 'Google Drive backup failed.');
    }
  }, [isOnline, workspaceToken]);

  const handleRestoreFromDrive = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isOnline) {
      const msg = 'You are offline. Connect to the internet to restore from Google Drive.';
      setSyncNotice(msg);
      return { ok: false, message: msg };
    }
    if (!workspaceToken) {
      const msg = 'Enable Google Drive and reconnect your Google account first.';
      setSyncNotice(msg);
      return { ok: false, message: msg };
    }
    try {
      setSyncNotice('Checking Google Drive for backup...');
      const restored = await loadWorkspaceBackupFromDrive(workspaceToken);
      if (!restored) {
        const msg = 'No Scholar OS backup file was found in your Google Drive yet.';
        setSyncNotice(msg);
        return { ok: false, message: msg };
      }
      const merged = normalizeScholarState(restored.payload, stateRef.current.lockSecurity);
      hasRemoteSnapshotRef.current = true;
      lastSyncedStateRef.current = merged;
      setState(merged);
      pendingSyncKeysRef.current.clear();
      savePendingSyncKeys([]);
      setPendingSyncCount(0);
      const msg = 'Restored workspace from your Google Drive backup.';
      setSyncNotice(msg);
      soundFx.playSuccess();
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not restore backup from Google Drive.';
      setSyncNotice(msg);
      return { ok: false, message: msg };
    }
  }, [isOnline, workspaceToken]);

  // Firebase Auth listener (Firebase is used strictly for account creation/sign-in)
  useEffect(() => {
    const unsub = initAuthState((nextUser, token) => {
      const verified = isUserEmailVerified(nextUser);
      setUser(nextUser);
      setEmailVerified(verified);
      setWorkspaceToken(token);
      setAuthReady(true);
      if (!nextUser) {
        hasRemoteSnapshotRef.current = false;
        lastSyncedStateRef.current = null;
      } else if (!verified && !stateRef.current.offlineOnlyMode) {
        setSyncNotice('Verify your email to publish apps · data stays local');
      }
    });
    return () => unsub();
  }, []);

  const authUid = user?.uid ?? null;
  const loadedUidRef = useRef<string | null>(null);

  // Store only the minimal account record in Firebase (no personal notes/study data)
  useEffect(() => {
    if (!authReady || !authUid || !user || !emailVerified || !isOnline || state.offlineOnlyMode) {
      if (!authUid) {
        loadedUidRef.current = null;
      }
      return;
    }
    if (loadedUidRef.current === authUid) return;
    loadedUidRef.current = authUid;
    void saveUserAccountToFirestore(user, stateRef.current.lockSecurity.displayName).catch(() => {
      // Non-fatal; account remains signed in and study data lives locally in IndexedDB.
    });
  }, [authReady, authUid, user, emailVerified, isOnline, state.offlineOnlyMode]);

  const updateState = useCallback((updater: (prev: ScholarState) => ScholarState) => {
    setState((prev) => {
      const next = updater(prev);
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  useEffect(() => {
    setLocalAiLicenseChecker(() => true);
    return () => {
      setLocalAiLicenseChecker(() => true);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const id = await getOrCreateDeviceId();
      if (cancelled) return;
      setDeviceId(id);

      const callback = consumePatreonOAuthCallback();
      if (callback && callback.stateValid && callback.code) {
        setIsVerifyingLicense(true);
        const res = await verifyPatreonOAuthCode(callback.code, callback.redirectUri, id);
        if (cancelled) return;
        setIsVerifyingLicense(false);
        if (res.valid && res.license) {
          setLicense(res.license);
          setLicenseStatus('unlocked');
          setLicenseError(null);
          setShowLanding(false);
        }
        return;
      }

      const checked = await recheckStoredLicense(id);
      if (cancelled) return;
      if (checked.valid && checked.license) {
        setLicense(checked.license);
      }
      setLicenseStatus('unlocked');
      setLicenseError(null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifyLicenseKey = useCallback(
    async (rawKey: string) => {
      setIsVerifyingLicense(true);
      setLicenseError(null);
      try {
        const id = deviceId || (await getOrCreateDeviceId());
        if (!deviceId) setDeviceId(id);
        const res = await verifyLicenseKey(rawKey, id);
        if (res.valid && res.license) {
          setLicense(res.license);
          setLicenseStatus('unlocked');
          setLicenseError(null);
          setShowLanding(false);
        } else {
          setLicenseError(res.error || 'Optional supporter key could not be verified.');
        }
      } finally {
        setIsVerifyingLicense(false);
      }
    },
    [deviceId],
  );

  const handleStartPatreonOAuth = useCallback(() => {
    setLicenseError(null);
    const { url, error } = buildPatreonAuthorizeUrl();
    if (!url) {
      setLicenseError(error || 'Patreon OAuth is not configured.');
      return;
    }
    window.location.assign(url);
  }, []);

  const handleClearLicense = useCallback(() => {
    void clearStoredLicenseReceipt();
    setLicense({
      deviceId: deviceId || 'open-access',
      tier: 'Free Community Edition',
      method: 'key',
      keyHint: 'FREE-OPEN-ACCESS',
      expiresAt: '2099-12-31T23:59:59.000Z',
      verifiedOffline: true,
    });
    setLicenseStatus('unlocked');
    setLicenseError(null);
    setShowLanding(false);
  }, [deviceId]);

  const handleSaveSsNote = useCallback(
    (req: SsSavedNoteRequest) => {
      const validSubjects: NoteItem['subject'][] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];
      const subject = validSubjects.includes(req.subject as NoteItem['subject'])
        ? (req.subject as NoteItem['subject'])
        : 'Physics';
      const note: NoteItem = {
        id: `note-ss-${Date.now()}`,
        title: (req.title || 'ScholarScript Note').slice(0, 72),
        subject,
        topic: 'ScholarScript App',
        content: req.content || '',
        isCheatSheet: false,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      updateState((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
    },
    [updateState],
  );

  const handleOpenInScholarCode = useCallback(
    (file: VfsFile) => {
      const relPath = file.name.replace(/^\/+/, '');
      const nowIso = new Date().toISOString();
      updateState((prev) => {
        const exists = prev.codeFiles.some((f) => f.path === relPath);
        if (exists) {
          return {
            ...prev,
            codeFiles: prev.codeFiles.map((f) =>
              f.path === relPath ? { ...f, content: file.content, updatedAt: nowIso } : f,
            ),
          };
        }
        const created: CodeWorkspaceFile = {
          id: `cf-${Date.now()}`,
          path: relPath,
          name: file.name,
          language: detectCodeLanguage(file.name),
          content: file.content,
          updatedAt: nowIso,
        };
        return { ...prev, codeFiles: [...prev.codeFiles, created] };
      });
      setCodeInitialPath(relPath);
      openOrFocusApp('scholar-code');
    },
    [updateState, openOrFocusApp],
  );

  const handlePublishDraftToStore = useCallback(
    (draft: { name: string; source: string }) => {
      setPendingStoreDraft(draft);
      openOrFocusApp('app-store');
    },
    [openOrFocusApp],
  );

  const handleUpdateAcademicProfile = useCallback(
    (updater: (prev: AcademicProfile) => AcademicProfile) => {
      const nowIso = new Date().toISOString();
      const nextProfile: AcademicProfile = {
        ...updater(stateRef.current.academicProfile),
        updatedAt: nowIso,
      };
      // Write immediately to IndexedDB upon selection for instant offline durability
      void writeAcademicProfileIndexedDb(nextProfile, stateRef.current.workspacePrefs);
      queueDirtySyncKeys(['academicProfile']);
      setState((prev) => ({
        ...prev,
        academicProfile: nextProfile,
        updatedAt: nowIso,
      }));
    },
    [queueDirtySyncKeys],
  );

  const handleUpdateWorkspacePrefs = useCallback(
    (updater: (prev: WorkspaceTogglePrefs) => WorkspaceTogglePrefs) => {
      const nowIso = new Date().toISOString();
      const nextPrefs = updater(stateRef.current.workspacePrefs);
      void writeAcademicProfileIndexedDb(stateRef.current.academicProfile, nextPrefs);
      queueDirtySyncKeys(['workspacePrefs']);
      setState((prev) => ({
        ...prev,
        workspacePrefs: nextPrefs,
        updatedAt: nowIso,
      }));
    },
    [queueDirtySyncKeys],
  );

  const openAuthModal = useCallback(
    (tab?: AuthModalTab, enablePrefs?: Partial<WorkspaceTogglePrefs>) => {
      soundFx.playDockTap();
      if (enablePrefs) {
        handleUpdateWorkspacePrefs((prev) => ({ ...prev, ...enablePrefs }));
      }
      setAuthModalTab(tab ?? (stateRef.current.academicProfile.onboardingCompleted ? 'login' : 'signup'));
      setAuthModalOpen(true);
    },
    [handleUpdateWorkspacePrefs],
  );

  const openSettingsSection = useCallback(
    (section: SettingsSection) => {
      setSettingsSectionRequest({ section, nonce: Date.now() });
      openOrFocusApp('settings');
    },
    [openOrFocusApp],
  );

  const applySignedInUser = useCallback(
    (signedUser: User, accessToken: string | null) => {
      const verified = isUserEmailVerified(signedUser);
      setUser(signedUser);
      setEmailVerified(verified);
      setWorkspaceToken(accessToken);
      handleUpdateAcademicProfile((prev) => ({ ...prev, onboardingCompleted: true }));
      if (signedUser.displayName && stateRef.current.lockSecurity.displayName === 'Scholar') {
        updateState((prev) => ({
          ...prev,
          lockSecurity: {
            ...prev.lockSecurity,
            displayName: signedUser.displayName!.slice(0, 40),
          },
        }));
      }
      return verified;
    },
    [handleUpdateAcademicProfile, updateState],
  );

  const handleGoogleSignIn = async (prefsOverride?: WorkspaceTogglePrefs): Promise<boolean> => {
    setIsSigningIn(true);
    setSyncNotice(null);
    const prefs = prefsOverride ?? stateRef.current.workspacePrefs;
    try {
      const { user: signedUser, accessToken } = await signInWithGoogle(prefs);
      applySignedInUser(signedUser, accessToken);
      soundFx.playSuccess();
      setSyncNotice(
        accessToken
          ? 'Google connected · ready for optional Drive backup'
          : 'Google signed in · data stays saved locally',
      );
      return true;
    } catch (err) {
      setSyncNotice(formatFirebaseAuthError(err, 'Sign-in cancelled'));
      return false;
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignUp = async (
    emailInput: string,
    passwordInput: string,
  ): Promise<AuthActionResult> => {
    setIsSigningIn(true);
    setSyncNotice(null);
    try {
      const currentName = stateRef.current.lockSecurity.displayName;
      const preferredName = currentName && currentName !== 'Scholar' ? currentName : undefined;
      const result = await signUpWithEmailPassword(emailInput, passwordInput, preferredName);
      const verified = applySignedInUser(result.user, null);
      soundFx.playSuccess();
      if (!result.verificationSent) {
        setSyncNotice('Account created · verification email pending');
        return {
          ok: true,
          verified,
          message:
            result.verificationError ||
            'Account created, but we could not send the verification email yet. Click Resend below.',
        };
      }
      setSyncNotice('Verification email sent · check your inbox');
      return {
        ok: true,
        verified,
        message: `Account created! We sent a verification link to ${result.user.email}. Click it, then tap "I've Verified — Refresh". Your study data stays safely on your device.`,
      };
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err, 'Could not create your account.') };
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignIn = async (
    emailInput: string,
    passwordInput: string,
  ): Promise<AuthActionResult> => {
    setIsSigningIn(true);
    setSyncNotice(null);
    try {
      const signedUser = await signInWithEmailPassword(emailInput, passwordInput);
      const verified = applySignedInUser(signedUser, null);
      soundFx.playSuccess();
      setSyncNotice(
        verified ? 'Signed in · study data stays local' : 'Signed in · verify your email to publish apps',
      );
      return { ok: true, verified };
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err, 'Could not sign in.') };
    } finally {
      setIsSigningIn(false);
    }
  };

  const handlePasswordReset = async (emailInput: string): Promise<AuthActionResult> => {
    try {
      await requestPasswordReset(emailInput);
      soundFx.playSuccess();
      return {
        ok: true,
        message: `Password reset email sent to ${emailInput.trim()}. Check your inbox and spam folder.`,
      };
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err, 'Could not send reset email.') };
    }
  };

  const handleResendVerification = async (): Promise<AuthActionResult> => {
    try {
      await resendVerificationEmail();
      soundFx.playSuccess();
      setSyncNotice('Verification email resent');
      return {
        ok: true,
        message: 'Verification email sent! Open the link in your inbox or spam folder, then tap Refresh.',
      };
    } catch (err) {
      return {
        ok: false,
        error: formatFirebaseAuthError(err, 'Could not resend verification email.'),
      };
    }
  };

  const handleRefreshVerification = async (): Promise<AuthActionResult> => {
    try {
      const refreshed = await reloadCurrentUser();
      const verified = isUserEmailVerified(refreshed);
      setUser(refreshed);
      setEmailVerified(verified);
      if (verified) {
        loadedUidRef.current = null;
        soundFx.playSuccess();
        setSyncNotice('Email verified · account ready');
        return {
          ok: true,
          verified: true,
          message: 'Email verified! You can now publish community apps and back up optionally to Google Drive.',
        };
      }
      return {
        ok: true,
        verified: false,
        message: 'Still not verified yet. Click the link in your email first, then tap Refresh again.',
      };
    } catch (err) {
      return {
        ok: false,
        error: formatFirebaseAuthError(err, 'Could not refresh verification status.'),
      };
    }
  };

  const openUrlInBrowser = useCallback(
    (url: string) => {
      setExternalBrowserRequest({ url, nonce: Date.now() });
      openOrFocusApp('browser');
    },
    [openOrFocusApp],
  );

  const focusWindow = (id: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ } : w)));
    setActiveWinId(id);
  };

  const closeWindow = (id: string) => {
    setWindows((prev) => {
      const remaining = prev.filter((w) => w.id !== id);
      const nextTop = remaining
        .filter((w) => !w.minimized)
        .sort((a, b) => b.zIndex - a.zIndex)[0];
      setActiveWinId(nextTop?.id ?? '');
      return remaining;
    });
  };

  const minimizeWindow = (id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)));
  };

  const toggleMaximizeWindow = (id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w)),
    );
  };

  const moveWindow = (id: string, x: number, y: number) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, x, y } : w)));
  };

  const resizeWindow = (id: string, width: number, height: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, width, height } : w)),
    );
  };

  const tileWindow = (id: string, side: 'left' | 'right') => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const halfW = Math.max(440, Math.floor((vw - 36) / 2));
    const fullH = Math.max(360, vh - 134);
    const x = side === 'left' ? 12 : halfW + 24;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id
          ? { ...w, minimized: false, maximized: false, x, y: 46, width: halfW, height: fullH }
          : w,
      ),
    );
  };

  const tileSplitWindows = () => {
    soundFx.playDockTap();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const halfW = Math.max(440, Math.floor((vw - 36) / 2));
    const fullH = Math.max(360, vh - 134);

    setWindows((prev) => {
      const openList = prev.filter((w) => !w.minimized);
      if (openList.length === 0) return prev;
      if (openList.length === 1) {
        return prev.map((w) =>
          w.id === openList[0].id
            ? { ...w, maximized: false, x: 12, y: 46, width: halfW, height: fullH }
            : w,
        );
      }
      const sorted = [...openList].sort((a, b) => b.zIndex - a.zIndex);
      const firstId = sorted[0].id;
      const secondId = sorted[1].id;
      return prev.map((w) => {
        if (w.id === firstId) {
          return { ...w, maximized: false, x: 12, y: 46, width: halfW, height: fullH };
        }
        if (w.id === secondId) {
          return { ...w, maximized: false, x: halfW + 24, y: 46, width: halfW, height: fullH };
        }
        return w;
      });
    });
  };

  const cascadeWindows = () => {
    soundFx.playDockTap();
    setWindows((prev) =>
      prev.map((w, idx) => ({
        ...w,
        minimized: false,
        maximized: false,
        x: 32 + idx * 28,
        y: 52 + idx * 26,
      })),
    );
  };

  const openContextMenuAt = (
    e: React.MouseEvent,
    kind: 'desktop' | 'app-card' | 'shortcut',
    targetId?: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    soundFx.playDockTap();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const menuH = kind === 'desktop' ? 400 : 180;
    const x = Math.min(e.clientX, vw - 240);
    const y = Math.min(e.clientY, vh - menuH);
    setContextMenu({
      x: Math.max(8, x),
      y: Math.max(42, y),
      kind,
      appId: kind === 'app-card' ? targetId : undefined,
      shortcutId: kind === 'shortcut' ? targetId : undefined,
    });
  };

  const handleSaveShortcut = useCallback(
    (shortcut: DesktopShortcut) => {
      updateState((prev) => {
        const exists = prev.desktopShortcuts.some((s) => s.id === shortcut.id);
        return {
          ...prev,
          desktopShortcuts: exists
            ? prev.desktopShortcuts.map((s) => (s.id === shortcut.id ? shortcut : s))
            : [...prev.desktopShortcuts, shortcut],
        };
      });
    },
    [updateState],
  );

  const handlePinShortcut = useCallback(
    (partial: { label: string; kind: 'gdoc' | 'note'; target: string; iconKey: string; accent: string }) => {
      updateState((prev) => {
        const already = prev.desktopShortcuts.some(
          (s) => s.kind === partial.kind && s.target === partial.target,
        );
        if (already) return prev;
        return {
          ...prev,
          desktopShortcuts: [
            ...prev.desktopShortcuts,
            {
              id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              ...partial,
            },
          ],
        };
      });
    },
    [updateState],
  );

  const handleRemoveShortcut = useCallback(
    (id: string) => {
      soundFx.playWindowClose();
      updateState((prev) => ({
        ...prev,
        desktopShortcuts: prev.desktopShortcuts.filter((s) => s.id !== id),
      }));
    },
    [updateState],
  );

  const handleOpenShortcut = useCallback(
    (sc: DesktopShortcut) => {
      soundFx.playDockTap();
      setContextMenu(null);
      if (sc.kind === 'app') {
        openOrFocusApp(sc.target);
      } else if (sc.kind === 'note') {
        setOpenNoteRequest({ noteId: sc.target, nonce: Date.now() });
        openOrFocusApp('notes');
      } else if (sc.kind === 'file') {
        openOrFocusApp('finder');
      } else if (sc.kind === 'gdoc') {
        const linked = state.notes.find(
          (n) => n.googleDocUrl === sc.target || (n.googleDocId && sc.target.includes(n.googleDocId)),
        );
        if (linked) {
          setOpenNoteRequest({ noteId: linked.id, nonce: Date.now() });
          openOrFocusApp('notes');
        } else if (isSafeHttpUrl(sc.target)) {
          const anchor = document.createElement('a');
          anchor.href = sc.target;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
        }
      } else if (sc.kind === 'url' && isSafeHttpUrl(sc.target)) {
        openUrlInBrowser(sc.target);
      }
    },
    [openOrFocusApp, openUrlInBrowser, state.notes],
  );

  const schedulePower = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    powerTimersRef.current.push(id);
  };

  const clearPowerTimers = () => {
    powerTimersRef.current.forEach((id) => window.clearTimeout(id));
    powerTimersRef.current = [];
  };

  const handleConfirmPower = (kind: Exclude<PowerConfirmKind, null>, reopenWindows: boolean) => {
    setPowerConfirm(null);
    setControlCenterOpen(false);
    setSpotlightOpen(false);
    setContextMenu(null);
    clearPowerTimers();

    if (kind === 'logout') {
      if (user) void logOut();
      if (!reopenWindows) {
        setWindows([buildInitialWindow('scholar-hub', 20)]);
        setActiveWinId('win-scholar-hub');
      }
      setPowerState(state.lockSecurity.enabled ? 'locked' : 'active');
      return;
    }

    if (kind === 'restart') {
      if (!reopenWindows) {
        setWindows([buildInitialWindow('scholar-hub', 20)]);
        setActiveWinId('win-scholar-hub');
      }
      setPowerState('restarting');
      schedulePower(() => setPowerState('booting'), 1000);
      schedulePower(() => {
        setPowerState(state.lockSecurity.enabled ? 'locked' : 'active');
      }, 2150);
      return;
    }

    // Shut down
    resetWindowsOnBootRef.current = !reopenWindows;
    setPowerState('shutting-down');
    schedulePower(() => setPowerState('off'), 1000);
  };

  const handlePowerOn = () => {
    clearPowerTimers();
    soundFx.playWindowOpen();
    setPowerState('booting');
    schedulePower(() => {
      if (resetWindowsOnBootRef.current) {
        resetWindowsOnBootRef.current = false;
        setWindows([buildInitialWindow('scholar-hub', 20)]);
        setActiveWinId('win-scholar-hub');
      }
      setPowerState(state.lockSecurity.enabled ? 'locked' : 'active');
    }, 1150);
  };

  const handleWake = useCallback(() => {
    soundFx.playDockTap();
    setPowerState(
      state.lockSecurity.enabled && state.lockSecurity.requireOnWake ? 'locked' : 'active',
    );
  }, [state.lockSecurity.enabled, state.lockSecurity.requireOnWake]);

  const handleResetForgottenPasscode = () => {
    updateState((prev) => ({
      ...prev,
      lockSecurity: {
        ...prev.lockSecurity,
        enabled: false,
        passwordHash: '',
        passwordSalt: '',
        hint: '',
      },
    }));
    setPowerState('active');
  };

  const openTrashInFinder = useCallback(() => {
    setOpenTrashRequest({ nonce: Date.now() });
    openOrFocusApp('finder');
  }, [openOrFocusApp]);

  const dockItems = useMemo<DockEntry[]>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const dueCards = state.flashcards.filter((c) => c.dueAt <= today).length;
    const unresolvedMistakes = state.mistakes.filter((m) => !m.resolved).length;
    const workbookBadge = dueCards + unresolvedMistakes;
    const openTasksBadge = state.tasks.filter((t) => !t.completed).length;
    const trashedCount = state.vfsFiles.filter((f) => f.trashed).length;

    const appEntries: DockEntry[] = APP_CATALOG.map((appItem) => {
      const winId = `win-${appItem.id}`;
      const existing = windows.find((w) => w.appId === appItem.id);
      const isOpen = Boolean(existing && !existing.minimized);
      const isMinimized = Boolean(existing && existing.minimized);

      let badge: number | undefined;
      if (appItem.id === 'workbook' && workbookBadge > 0) badge = workbookBadge;
      if (appItem.id === 'study-maxer' && openTasksBadge > 0) badge = openTasksBadge;

      const menu: DockMenuItem[] = [
        {
          label: isMinimized ? 'Show Window' : isOpen ? 'Focus Window' : 'New Window',
          onClick: () => openOrFocusApp(appItem.id),
        },
      ];

      if (isOpen) {
        menu.push(
          { separator: true },
          {
            label: 'Minimize',
            onClick: () => {
              soundFx.playDockTap();
              minimizeWindow(winId);
            },
          },
          {
            label: 'Tile Left',
            onClick: () => {
              soundFx.playDockTap();
              tileWindow(winId, 'left');
            },
          },
          {
            label: 'Tile Right',
            onClick: () => {
              soundFx.playDockTap();
              tileWindow(winId, 'right');
            },
          },
        );
      }

      menu.push(
        { separator: true },
        {
          label: 'Options',
          items: [
            {
              label: 'Dock Magnification',
              checked: state.dockMagnify,
              onClick: () => {
                soundFx.playDockTap();
                updateState((prev) => ({ ...prev, dockMagnify: !prev.dockMagnify }));
              },
            },
            {
              label: 'Auto-Hide Dock',
              checked: state.dockAutoHide,
              onClick: () => {
                soundFx.playDockTap();
                updateState((prev) => ({ ...prev, dockAutoHide: !prev.dockAutoHide }));
              },
            },
            { separator: true },
            {
              label: 'Show in Finder',
              onClick: () => openOrFocusApp('finder'),
            },
            {
              label: 'System Settings',
              onClick: () => openOrFocusApp('settings'),
            },
          ],
        },
      );

      if (existing) {
        menu.push(
          { separator: true },
          {
            label: 'Quit',
            destructive: true,
            onClick: () => {
              soundFx.playWindowClose();
              closeWindow(winId);
            },
          },
        );
      }

      return {
        id: appItem.id,
        icon: glyph(appItem.icon),
        label: appItem.shortTitle,
        active: isOpen,
        minimized: isMinimized,
        badge,
        tileClassName: `bg-gradient-to-br ${appItem.accent}`,
        onClick: () => openOrFocusApp(appItem.id),
        menu,
      };
    });

    appEntries.push(
      { separator: true, id: 'dock-sep-trash' },
      {
        id: 'trash',
        icon: glyph(Delete02Icon),
        label: 'Trash',
        badge: trashedCount > 0 ? trashedCount : undefined,
        tileClassName: 'bg-gradient-to-br from-slate-600 to-slate-800',
        onClick: openTrashInFinder,
        menu: [
          {
            label: 'Open Trash',
            onClick: openTrashInFinder,
          },
          { separator: true },
          {
            label: trashedCount > 0 ? `Empty Trash (${trashedCount})` : 'Empty Trash',
            destructive: true,
            disabled: trashedCount === 0,
            onClick: () => {
              soundFx.playWindowClose();
              updateState((prev) => ({
                ...prev,
                vfsFiles: prev.vfsFiles.filter((f) => !f.trashed),
              }));
            },
          },
        ],
      },
    );

    return appEntries;
  }, [
    windows,
    state.flashcards,
    state.mistakes,
    state.tasks,
    state.vfsFiles,
    state.dockMagnify,
    state.dockAutoHide,
    openOrFocusApp,
    openTrashInFinder,
    updateState,
  ]);

  // Filter desktop app shortcuts when "Show only what I'm currently studying" is active
  const desktopApps = useMemo(() => {
    if (!state.studyFocusOnly) return APP_CATALOG;
    return APP_CATALOG.filter(
      (app) => !app.subjects || app.subjects.some((s) => state.activeSubjects.includes(s)),
    );
  }, [state.studyFocusOnly, state.activeSubjects]);

  const activeWindow = windows.find((w) => w.id === activeWinId && !w.minimized);
  const effectiveMode = resolveExperienceMode(state.experienceMode, viewportWidth);
  const setExperienceMode = useCallback(
    (mode: ExperienceMode) => {
      updateState((prev) => ({ ...prev, experienceMode: mode }));
      setMobileSubAppId(null);
      setContextMenu(null);
    },
    [updateState],
  );
  const focusedAppId = activeWindow?.appId ?? null;
  const focusedAppTitle = activeWindow
    ? activeWindow.appId === 'scholar-hub'
      ? getTailoredHubCopy(state.academicProfile).windowTitle
      : activeWindow.title
    : null;

  const renderAppBody = (appId: string) => {
    switch (appId) {
      case 'scholar-hub':
        return (
          <ScholarHubApp
            state={state}
            updateState={updateState}
            onOpenApp={openOrFocusApp}
            onOpenAcademicProfile={() => openSettingsSection('academic-profile')}
          />
        );
      case 'ai-chat':
        return <AiChatApp state={state} updateState={updateState} onOpenApp={openOrFocusApp} />;
      case 'ai-datasets':
        return <DatasetStudioApp />;
      case 'past-papers':
        return (
          <PastPapersApp
            state={state}
            updateState={updateState}
            onOpenInBrowser={openUrlInBrowser}
            onOpenApp={openOrFocusApp}
          />
        );
      case 'teacher-lms':
        return <TeacherLmsApp state={state} updateState={updateState} />;
      case 'scholar-code':
        return (
          <ScholarCodeApp
            state={state}
            updateState={updateState}
            userEmail={user?.email ?? null}
            isOnline={isOnline}
            pendingSyncKeys={Array.from(pendingSyncKeysRef.current)}
            onSaveSsNote={handleSaveSsNote}
            onPublishDraftToStore={handlePublishDraftToStore}
            initialOpenPath={codeInitialPath}
            desktopOnlyBlocked={effectiveMode === 'mobile'}
            onSwitchMode={(mode) => setExperienceMode(mode)}
          />
        );
      case 'app-store':
        return (
          <ScholarAppStoreApp
            state={state}
            updateState={updateState}
            defaultAuthor={
              user?.displayName ||
              (state.lockSecurity.displayName && state.lockSecurity.displayName !== 'Scholar'
                ? state.lockSecurity.displayName
                : 'Muhammad Aaliyan Adnan')
            }
            user={user}
            emailVerified={emailVerified}
            isAdmin={Boolean(emailVerified && user?.email?.toLowerCase() === 'siarahaly@gmail.com')}
            onOpenAuthModal={(tab) => openAuthModal(tab)}
            onLaunchSsApp={(pkgId) => openOrFocusApp(`ss-app:${pkgId}`)}
            onSaveSsNote={handleSaveSsNote}
            pendingDraft={pendingStoreDraft}
            onConsumePendingDraft={() => setPendingStoreDraft(null)}
          />
        );
      case 'lab-2d':
        return <Lab2DMotionApp state={state} updateState={updateState} />;
      case 'finder':
        return (
          <FileExplorerApp
            state={state}
            updateState={updateState}
            onOpenBrowserUrl={openUrlInBrowser}
            onOpenApp={openOrFocusApp}
            onOpenInScholarCode={handleOpenInScholarCode}
            openTrashRequest={openTrashRequest}
          />
        );
      case 'browser':
        return (
          <BrowserApp
            state={state}
            updateState={updateState}
            externalUrlRequest={externalBrowserRequest}
          />
        );
      case 'notes':
        return (
          <NotesVaultApp
            state={state}
            updateState={updateState}
            user={user}
            workspaceToken={workspaceToken}
            onGoogleSignIn={() => openAuthModal('login', { drive: true, docs: true })}
            isSigningIn={isSigningIn}
            openNoteRequest={openNoteRequest}
            onPinShortcut={handlePinShortcut}
          />
        );
      case 'workbook':
        return <WorkbookMistakesApp state={state} updateState={updateState} />;
      case 'graphing':
        return <GraphingCalcApp />;
      case 'stem-tools':
        return <StemToolsApp />;
      case 'study-maxer':
        return (
          <StudyMaxerApp
            state={state}
            updateState={updateState}
            user={user}
            workspaceToken={workspaceToken}
            onGoogleSignIn={() => openAuthModal('login', { calendar: true })}
            isSigningIn={isSigningIn}
          />
        );
      case 'stem-shorts':
        return <StemShortsYouTubeApp state={state} updateState={updateState} />;
      case 'lab-3d':
        return <Lab3DStudioApp />;
      case 'arcade':
        return <ScholarArcadeApp />;
      case 'maps':
        return <GoogleMapsApp />;
      case 'compass':
        return <CompassApp state={state} updateState={updateState} />;
      case 'health':
        return <HealthApp state={state} updateState={updateState} />;
      case 'settings':
        return (
          <SettingsApp
            state={state}
            updateState={updateState}
            onUpdateAcademicProfile={handleUpdateAcademicProfile}
            onUpdateWorkspacePrefs={handleUpdateWorkspacePrefs}
            user={user}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            hasDriveToken={Boolean(workspaceToken)}
            onOpenAuthModal={(tab) => openAuthModal(tab)}
            onSyncNow={flushBatchedSync}
            onRestoreFromDrive={handleRestoreFromDrive}
            sectionRequest={settingsSectionRequest}
            onLockNow={() => setPowerState('locked')}
            onOpenApp={openOrFocusApp}
            onOpenPricing={() => setShowLanding(true)}
          />
        );
      default: {
        if (appId.startsWith('ss-app:')) {
          const pkgId = appId.slice('ss-app:'.length);
          const pkg = state.appStoreApps.find((a) => a.id === pkgId);
          if (!pkg) {
            return (
              <div className="h-full flex items-center justify-center p-6 text-xs text-slate-400">
                This ScholarScript app was uninstalled or removed.
              </div>
            );
          }
          if (pkg.language === 'quanta') {
            return <QuantaRunnerPanel source={pkg.source} title={pkg.name} />;
          }
          return (
            <ScholarScriptRunner
              source={pkg.source}
              appId={pkg.id}
              title={pkg.name}
              permissions={pkg.permissions}
              savedState={state.appStoreData[pkg.id]}
              onStateChange={(next) =>
                updateState((prev) => ({
                  ...prev,
                  appStoreData: { ...prev.appStoreData, [pkg.id]: next },
                }))
              }
              onSaveNote={handleSaveSsNote}
              notesPreview={state.notes.map((n) => ({
                title: n.title,
                subject: n.subject,
                topic: n.topic,
              }))}
            />
          );
        }
        return null;
      }
    }
  };

  if (isAdminRoute) {
    return (
      <AdminUnlockPage
        deviceId={deviceId}
        onUnlocked={(unlockedLicense, openAppId) => {
          setLicense(unlockedLicense);
          setLicenseStatus('unlocked');
          setLicenseError(null);
          setIsAdminRoute(false);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, document.title, '/');
          }
          if (openAppId) {
            openOrFocusApp(openAppId);
          }
          soundFx.playSuccess();
        }}
        onBack={() => {
          setIsAdminRoute(false);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, document.title, '/');
          }
        }}
      />
    );
  }

  if (licenseStatus !== 'unlocked') {
    return (
      <div className="fixed inset-0 z-[200] bg-[#F3ACF0] overflow-hidden" data-testid="license-gate">
        <LandingPricingView
          licenseStatus={licenseStatus}
          license={null}
          deviceId={deviceId}
          licenseError={licenseError}
          isVerifying={isVerifyingLicense}
          onVerifyKey={handleVerifyLicenseKey}
          onStartPatreonOAuth={handleStartPatreonOAuth}
        />
      </div>
    );
  }

  return (
    <div
      onMouseDown={() => {
        if (contextMenu) setContextMenu(null);
      }}
      className="relative w-full h-[100dvh] overflow-hidden select-none text-slate-900 dark:text-slate-100"
      style={
        effectiveMode === 'os'
          ? { background: WALLPAPER_STYLES[state.wallpaper] || WALLPAPER_STYLES['liquid-blue'] }
          : undefined
      }
    >
      {/* Custom GPU-Accelerated Mouse Pointer */}
      <CustomCursor mode={state.cursorStyle} />

      {effectiveMode === 'desktop' ? (
        <DesktopAppShell
          state={state}
          apps={desktopApps}
          activeAppId={focusedAppId}
          activeAppTitle={focusedAppTitle}
          isOnline={isOnline}
          user={user}
          emailVerified={emailVerified}
          controlCenterOpen={controlCenterOpen}
          onSelectApp={openOrFocusApp}
          onGoHome={() => setActiveWinId('')}
          onSetExperienceMode={setExperienceMode}
          onOpenSpotlight={() => {
            soundFx.playDockTap();
            setSpotlightOpen(true);
          }}
          onToggleControlCenter={() => {
            soundFx.playDockTap();
            setControlCenterOpen((v) => !v);
          }}
          onToggleDarkMode={() => {
            soundFx.playDockTap();
            updateState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
          }}
          onOpenAuthModal={() => openAuthModal()}
          onOpenLanding={() => {
            soundFx.playDockTap();
            setShowLanding(true);
          }}
          renderAppBody={renderAppBody}
        />
      ) : effectiveMode === 'mobile' ? (
        <ScholarPocketApp
          state={state}
          isOnline={isOnline}
          user={user}
          activeSubAppId={mobileSubAppId}
          activeSubAppTitle={
            mobileSubAppId
              ? APP_CATALOG.find((a) => a.id === mobileSubAppId)?.shortTitle ?? mobileSubAppId
              : null
          }
          onOpenSubApp={(appId) => {
            soundFx.playDockTap();
            setMobileSubAppId(appId);
          }}
          onCloseSubApp={() => setMobileSubAppId(null)}
          onSetExperienceMode={setExperienceMode}
          onToggleDarkMode={() => {
            soundFx.playDockTap();
            updateState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
          }}
          onOpenAuthModal={() => openAuthModal()}
          onOpenLanding={() => {
            soundFx.playDockTap();
            setShowLanding(true);
          }}
          renderAppBody={renderAppBody}
        />
      ) : (
        <>
          {/* Wallpaper Backdrop (shown for Liquid Blue wallpaper) */}
      {state.wallpaper === 'liquid-blue' && (
        <img
          src={liquidWallpaper}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}
      <div className="absolute inset-0 bg-slate-950/15 dark:bg-slate-950/35 pointer-events-none" />

      {/* macOS Liquid Glass Menu Bar */}
      <header className="no-print fixed top-0 left-0 right-0 z-[90] h-9 px-3 sm:px-4 liquid-glass-bar flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Scholar OS system menu"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-display font-bold tracking-tight text-slate-900 dark:text-white hover:bg-slate-900/10 dark:hover:bg-white/15 whitespace-nowrap cursor-pointer outline-none"
              >
                <HugeiconsIcon icon={Mortarboard01Icon} size={15} strokeWidth={2.1} />
                <span>Scholar OS</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-52">
              <DropdownMenuItem onSelect={() => setAboutOpen(true)}>
                <HugeiconsIcon icon={InformationCircleIcon} size={14} />
                About Scholar OS
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowLanding(true)}>
                <HugeiconsIcon icon={CreditCardIcon} size={14} />
                Free Access &amp; Tour
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => openSettingsSection('academic-profile')}>
                <HugeiconsIcon icon={Mortarboard01Icon} size={14} />
                Academic Profile...
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openAuthModal()}>
                <HugeiconsIcon icon={CloudIcon} size={14} />
                {user ? 'Account & Sync...' : 'Sign Up / Log In...'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openOrFocusApp('settings')}>
                <HugeiconsIcon icon={Settings01Icon} size={14} />
                System Settings...
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <HugeiconsIcon icon={SlidersHorizontalIcon} size={14} />
                  Workspace Mode
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={state.experienceMode ?? 'auto'}
                    onValueChange={(val) => {
                      soundFx.playDockTap();
                      setExperienceMode(val as ExperienceMode);
                    }}
                  >
                    <DropdownMenuRadioItem value="auto">Auto (Responsive)</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="os">Full OS Mode</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="desktop">Desktop App Mode</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="mobile">Mobile App Mode</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onSelect={() => openOrFocusApp('ai-chat')}>
                <HugeiconsIcon icon={AiBrain01Icon} size={14} />
                Scholar AI
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setEditingShortcut(null);
                  setShortcutModalOpen(true);
                }}
              >
                <HugeiconsIcon icon={Add01Icon} size={14} />
                Add Desktop Shortcut...
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  soundFx.playDockTap();
                  setPowerState('locked');
                }}
              >
                <HugeiconsIcon icon={LockIcon} size={14} />
                <span className="flex-1">Lock Screen</span>
                <span className="text-[10px] opacity-60 font-mono">Alt+L</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  soundFx.playDockTap();
                  setPowerState('sleeping');
                }}
              >
                <HugeiconsIcon icon={Moon01Icon} size={14} />
                Sleep
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setPowerConfirm('restart')}>
                <HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={14} />
                Restart...
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPowerConfirm('shutdown')}>
                <HugeiconsIcon icon={ShutDownIcon} size={14} />
                Shut Down...
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setPowerConfirm('logout')}>
                <HugeiconsIcon icon={Logout01Icon} size={14} />
                Log Out...
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="hidden sm:inline text-slate-600 dark:text-slate-300 truncate">
            {activeWindow
              ? activeWindow.appId === 'scholar-hub'
                ? getTailoredHubCopy(state.academicProfile).windowTitle
                : activeWindow.title
              : 'Desktop Workspace'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              updateState((prev) => ({ ...prev, studyFocusOnly: !prev.studyFocusOnly }));
            }}
            className={`hidden md:inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              state.studyFocusOnly
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/20'
            }`}
          >
            {state.studyFocusOnly ? 'Studying Only: ON' : 'All Subjects'}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              setSpotlightOpen(true);
            }}
            aria-label="Open Spotlight search"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/20 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HugeiconsIcon icon={Search01Icon} size={14} />
            <span className="hidden sm:inline">Spotlight</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              setShowLanding(true);
            }}
            className="hidden md:inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Free Tour
          </button>

          <PWAInstallButton />

          <button
            type="button"
            aria-label="Toggle Offline-Only Mode"
            aria-pressed={state.offlineOnlyMode}
            onClick={() => {
              soundFx.playDockTap();
              updateState((prev) => ({
                ...prev,
                offlineOnlyMode: !prev.offlineOnlyMode,
                aiEngine: !prev.offlineOnlyMode ? 'local-hf' : prev.aiEngine,
              }));
            }}
            className={`hidden lg:inline-flex items-center rounded-lg px-2 py-1 font-mono text-[11px] whitespace-nowrap cursor-pointer transition ${
              state.offlineOnlyMode
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
            }`}
          >
            {state.offlineOnlyMode ? 'Offline-Only' : isOnline ? 'Online' : 'Offline Mode'}
            {syncNotice && !state.offlineOnlyMode ? ` · ${syncNotice}` : ''}
          </button>

          <button
            type="button"
            aria-label="Open Quick Control Center"
            onClick={() => {
              soundFx.playDockTap();
              setControlCenterOpen((v) => !v);
            }}
            className={`p-1.5 rounded-lg cursor-pointer ${
              controlCenterOpen
                ? 'bg-sky-600 text-white'
                : 'hover:bg-slate-900/10 dark:hover:bg-white/10'
            }`}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={14} />
          </button>

          <button
            type="button"
            aria-label="Open System Settings"
            onClick={() => openOrFocusApp('settings')}
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <HugeiconsIcon icon={Settings01Icon} size={14} />
          </button>

          <button
            type="button"
            aria-label={state.soundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            onClick={() => {
              const nextMuted = !state.soundMuted;
              updateState((prev) => ({ ...prev, soundMuted: nextMuted }));
            }}
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <HugeiconsIcon icon={state.soundMuted ? VolumeOffIcon : VolumeHighIcon} size={14} />
          </button>

          <button
            type="button"
            aria-label={state.darkMode ? 'Switch to light glass' : 'Switch to dark glass'}
            onClick={() => {
              soundFx.playDockTap();
              updateState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
            }}
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <HugeiconsIcon icon={state.darkMode ? Sun01Icon : Moon01Icon} size={14} />
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              aria-label="Open account and academic profile"
              title={emailVerified ? 'Account verified · Firebase sync' : 'Verify your email to enable sync'}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900/10 dark:bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-slate-900/15 dark:hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon
                icon={CloudIcon}
                size={14}
                className={emailVerified ? 'text-emerald-500' : 'text-amber-500'}
              />
              <span className="hidden md:inline max-w-[110px] truncate">{user.displayName || user.email}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => openAuthModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-2.5 py-1 text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={CloudIcon} size={14} />
              <span>{isSigningIn ? 'Connecting...' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Google Maps Platform Quota Notice (Dismissible) */}
      {mapsQuotaExceeded && !mapsQuotaDismissed && (
        <div
          role="alert"
          className="fixed top-9 left-0 right-0 z-[88] flex items-center justify-between gap-3 border-b border-amber-400 bg-amber-100 px-4 py-1.5 text-xs text-amber-950 shadow-sm"
        >
          <p className="flex items-center gap-2 min-w-0 leading-snug">
            <HugeiconsIcon icon={AlertCircleIcon} size={14} className="shrink-0 text-amber-800" />
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </p>
          <button
            type="button"
            aria-label="Dismiss Google Maps quota notice"
            onClick={() => setMapsQuotaDismissed(true)}
            className="p-1 rounded hover:bg-amber-200 text-amber-900 shrink-0 cursor-pointer"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={14} />
          </button>
        </div>
      )}

      {/* Desktop App Grid, Pinned Shortcuts + Time / Timer / Weather / Currently Studying Widgets */}
      <main
        onContextMenu={(e) => openContextMenuAt(e, 'desktop')}
        className="relative z-10 pt-14 pb-24 px-5 h-full overflow-auto"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-2">
          <div className={`${showWidgets ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5`}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {desktopApps.map((appItem) => (
                <button
                  key={appItem.id}
                  type="button"
                  onClick={() => openOrFocusApp(appItem.id)}
                  onContextMenu={(e) => openContextMenuAt(e, 'app-card', appItem.id)}
                  className="liquid-glass-surface rounded-2xl p-3.5 text-left hover:scale-[1.02] active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer space-y-2.5"
                >
                  <AppIconTile icon={appItem.icon} accent={appItem.accent} size="md" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{appItem.shortTitle}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {appItem.id === 'scholar-hub'
                        ? getTailoredHubCopy(state.academicProfile).windowTitle
                        : appItem.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            {/* Installed ScholarScript (.ss) Apps */}
            {state.installedAppIds.length > 0 && (
              <section aria-label="Installed ScholarScript apps" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/85 drop-shadow">
                    Installed Apps ({state.installedAppIds.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => openOrFocusApp('app-store')}
                    className="text-[11px] font-medium text-white/80 hover:text-white cursor-pointer"
                  >
                    Open App Store
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                  {state.appStoreApps
                    .filter((pkg) => state.installedAppIds.includes(pkg.id))
                    .map((pkg) => (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => openOrFocusApp(`ss-app:${pkg.id}`)}
                        className="liquid-glass-surface rounded-2xl p-2.5 text-left hover:scale-[1.02] active:scale-[0.98] transition-all duration-150 cursor-pointer flex items-center gap-2.5 min-w-0"
                      >
                        <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${pkg.accent} flex items-center justify-center shrink-0`}>
                          {renderStoreIcon(pkg.iconKey, 'w-4 h-4 text-white')}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {pkg.name}
                          </p>
                          <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                            .ss · v{pkg.version}
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              </section>
            )}

            {/* Custom Desktop Shortcuts */}
            <section aria-label="Pinned desktop shortcuts" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/85 drop-shadow">
                  Pinned Shortcuts
                  {state.desktopShortcuts.length > 0 ? ` (${state.desktopShortcuts.length})` : ''}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setEditingShortcut(null);
                    setShortcutModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-950/85 hover:bg-slate-950 text-white border border-white/25 px-2.5 py-1 text-[11px] font-medium transition cursor-pointer"
                >
                  <HugeiconsIcon icon={Add01Icon} size={13} />
                  Add Shortcut
                </button>
              </div>
              {state.desktopShortcuts.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                  {state.desktopShortcuts.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleOpenShortcut(sc)}
                      onContextMenu={(e) => openContextMenuAt(e, 'shortcut', sc.id)}
                      className="liquid-glass-surface rounded-2xl p-3 text-left hover:scale-[1.02] active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer flex items-center gap-2.5 min-w-0"
                    >
                      <AppIconTile icon={sc.iconKey} accent={sc.accent} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {sc.label}
                        </p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-300 capitalize truncate">
                          {sc.kind === 'gdoc' ? 'Google Doc' : sc.kind}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {showWidgets && (
            <div className="lg:col-span-4">
              <DesktopWidgets
                state={state}
                updateState={updateState}
                onOpenApp={openOrFocusApp}
              />
            </div>
          )}
        </div>
      </main>

      {/* Active Floating Windows */}
      <AnimatePresence>
        {windows.map((win) => {
          const meta = APP_CATALOG.find((a) => a.id === win.appId);
          const displayWin =
            win.appId === 'scholar-hub'
              ? { ...win, title: getTailoredHubCopy(state.academicProfile).windowTitle }
              : win;
          return (
            <WindowFrame
              key={win.id}
              win={displayWin}
              isActive={activeWinId === win.id}
              onFocus={focusWindow}
              onClose={closeWindow}
              onMinimize={minimizeWindow}
              onToggleMaximize={toggleMaximizeWindow}
              onMove={moveWindow}
              onResize={resizeWindow}
              onTile={tileWindow}
              animationSpeed={state.animationSpeed}
              disableBlur={Boolean(meta?.disableBlur)}
            >
              {renderAppBody(win.appId)}
            </WindowFrame>
          );
        })}
      </AnimatePresence>

      {/* macOS Right-Click Context Menu (Desktop & App Shortcuts) */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            key={`${contextMenu.x}-${contextMenu.y}-${contextMenu.kind}`}
            role="menu"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -2 }}
            transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-[130] w-56 rounded-xl border border-border bg-popover text-popover-foreground backdrop-blur-2xl p-1 text-xs shadow-2xl space-y-0.5"
          >
            {contextMenu.kind === 'shortcut' && contextMenu.shortcutId ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = state.desktopShortcuts.find((s) => s.id === contextMenu.shortcutId);
                    if (target) handleOpenShortcut(target);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
                >
                  Open Shortcut
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = state.desktopShortcuts.find((s) => s.id === contextMenu.shortcutId) ?? null;
                    setEditingShortcut(target);
                    setShortcutModalOpen(true);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
                >
                  <HugeiconsIcon icon={Edit02Icon} size={13} />
                  Edit Shortcut...
                </button>
                <div className="my-1 border-t border-slate-900/10 dark:border-white/10" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleRemoveShortcut(contextMenu.shortcutId!);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 text-left px-3 py-1.5 rounded-lg hover:bg-rose-600 hover:text-white cursor-pointer"
                >
                  <HugeiconsIcon icon={Delete02Icon} size={13} />
                  Remove Shortcut
                </button>
              </>
            ) : contextMenu.kind === 'app-card' && contextMenu.appId ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp(contextMenu.appId!)}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Open / Focus App
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  minimizeWindow(`win-${contextMenu.appId!}`);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Minimize Window
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeWindow(`win-${contextMenu.appId!}`);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-rose-600 hover:text-white cursor-pointer"
              >
                Close Window
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('ai-chat')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Open Scholar AI Studio
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setEditingShortcut(null);
                  setShortcutModalOpen(true);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Add Desktop Shortcut...
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('browser')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Open Built-in Browser
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('finder')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Open Finder · File Explorer
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('notes')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                New Study Note
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('graphing')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Open Desmos Graphing Calc
              </button>
              <div className="my-1 border-t border-slate-900/10 dark:border-white/10" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowWidgets((w) => !w);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                {showWidgets ? 'Hide Desktop Widgets' : 'Show Desktop Widgets'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  tileSplitWindows();
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Tile Windows Side-by-Side
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  cascadeWindows();
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                Cascade Open Windows
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openOrFocusApp('settings')}
                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-sky-600 hover:text-white cursor-pointer"
              >
                System Settings & Local LLM
              </button>
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Desktop Beta Watermark */}
      <div
        aria-label="Beta status notice"
        className="pointer-events-none select-none fixed bottom-20 right-5 z-[1] text-right hidden sm:block"
      >
        <p className="text-[11px] font-semibold tracking-wide text-white/70 drop-shadow">
          Scholar OS · Beta
        </p>
        <p className="text-[10px] text-white/55 drop-shadow">
          Full OS still in active development
        </p>
      </div>

      {/* Floating Liquid Glass Physics Dock (shadcn + Motion + Hugeicons) */}
      <Dock
        items={dockItems}
        baseItemSize={44}
        magnification={62}
        panelHeight={62}
        accentColor="#0a84ff"
        badgeColor="#ff453a"
        position="bottom"
        distance={185}
        gap={8}
        roundness={0.5}
        bounce
        autoHide={state.dockAutoHide}
        tiles
        showLabels
        showIndicators
        showBadges
        disableMagnification={!state.dockMagnify || state.animationSpeed === 'reduced'}
        spring={
          state.animationSpeed === 'snappy'
            ? { mass: 0.08, stiffness: 320, damping: 22 }
            : { mass: 0.1, stiffness: 190, damping: 16 }
        }
        ariaLabel="Scholar OS Dock"
      />
        </>
      )}

      {/* Quick Control Center (available across OS, Desktop & Mobile modes) */}
      <ControlCenter
        open={controlCenterOpen}
        onClose={() => setControlCenterOpen(false)}
        state={state}
        updateState={updateState}
        showWidgets={showWidgets}
        onToggleWidgets={() => setShowWidgets((w) => !w)}
        onCascadeWindows={cascadeWindows}
        onTileSplit={tileSplitWindows}
        onOpenApp={openOrFocusApp}
        onLockScreen={() => setPowerState('locked')}
        onSleep={() => setPowerState('sleeping')}
      />

      {/* Offline Status Pill */}
      <OfflineIndicator />

      {/* Spotlight Search Overlay */}
      <SpotlightSearch
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        state={state}
        onOpenApp={openOrFocusApp}
      />

      {/* Desktop Shortcut Creator / Editor */}
      <ShortcutModal
        open={shortcutModalOpen}
        onClose={() => {
          setShortcutModalOpen(false);
          setEditingShortcut(null);
        }}
        editing={editingShortcut}
        apps={APP_CATALOG.map((a) => ({ id: a.id, shortTitle: a.shortTitle }))}
        notes={state.notes}
        files={state.vfsFiles}
        onSave={handleSaveShortcut}
      />

      {/* Sign Up / Log In & Academic Profile Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialTab={authModalTab}
        user={user}
        emailVerified={emailVerified}
        isOnline={isOnline}
        isSigningIn={isSigningIn}
        syncNotice={syncNotice}
        pendingSyncCount={pendingSyncCount}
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
        profile={state.academicProfile}
        onChangeProfile={handleUpdateAcademicProfile}
        workspacePrefs={state.workspacePrefs}
        onChangeWorkspacePrefs={handleUpdateWorkspacePrefs}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignUp={handleEmailSignUp}
        onEmailSignIn={handleEmailSignIn}
        onPasswordReset={handlePasswordReset}
        onResendVerification={handleResendVerification}
        onRefreshVerification={handleRefreshVerification}
        onContinueOffline={() =>
          handleUpdateAcademicProfile((prev) => ({ ...prev, onboardingCompleted: true }))
        }
        onSignOut={async () => {
          await logOut();
          setSyncNotice('Signed out · offline vault active');
        }}
        hasDriveToken={Boolean(workspaceToken)}
        onSyncNow={flushBatchedSync}
        onRestoreFromDrive={handleRestoreFromDrive}
      />

      {/* Lock Screen, Sleep, Shut Down / Restart / Boot & About Overlays */}
      <SystemOverlays
        powerState={powerState}
        wallpaper={state.wallpaper}
        wallpaperStyle={WALLPAPER_STYLES[state.wallpaper] || WALLPAPER_STYLES['liquid-blue']}
        liquidWallpaperSrc={liquidWallpaper}
        lockSecurity={state.lockSecurity}
        userEmail={user?.email ?? null}
        onUnlock={() => setPowerState('active')}
        onWake={handleWake}
        onPowerOn={handlePowerOn}
        onSleep={() => setPowerState('sleeping')}
        onRequestRestart={() => setPowerConfirm('restart')}
        onRequestShutdown={() => setPowerConfirm('shutdown')}
        onResetForgottenPasscode={handleResetForgottenPasscode}
        aboutOpen={aboutOpen}
        onCloseAbout={() => setAboutOpen(false)}
        stats={{
          notes: state.notes.length,
          flashcards: state.flashcards.length,
          files: state.vfsFiles.filter((f) => !f.trashed).length,
          shortcuts: state.desktopShortcuts.length,
          chats: state.chatSessions.length,
        }}
        powerConfirm={powerConfirm}
        onClosePowerConfirm={() => setPowerConfirm(null)}
        onConfirmPower={handleConfirmPower}
      />

      {/* Free Community Tour & Overview Overlay */}
      {showLanding && (
        <div className="fixed inset-0 z-[200] overflow-hidden bg-[#F3ACF0]">
          <LandingPricingView
            licenseStatus="unlocked"
            license={license}
            deviceId={deviceId}
            licenseError={licenseError}
            isVerifying={isVerifyingLicense}
            onVerifyKey={handleVerifyLicenseKey}
            onStartPatreonOAuth={handleStartPatreonOAuth}
            onReturnToOs={() => setShowLanding(false)}
            onClearLicense={handleClearLicense}
            onOpenAuth={(mode) => {
              setShowLanding(false);
              openAuthModal(mode);
            }}
          />
        </div>
      )}
    </div>
  );
}
