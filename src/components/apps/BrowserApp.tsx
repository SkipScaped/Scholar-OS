import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Clock,
  Compass,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Globe,
  History,
  Home,
  LayoutPanelLeft,
  Lock,
  LogOut,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  initAuthState,
  logOut,
  signInWithGoogle,
  signInWithMicrosoft,
} from '../../lib/firebase';
import { getAcademicProfileSummary } from '../../utils/academicProfile';
import {
  detectUiAuthProvider,
  formatFirebaseAuthError,
  isUserEmailVerified,
} from '../../utils/authHelpers';
import {
  estimateReadingMinutes,
  formatVisitedTime,
  getDisplayHostname,
  getEngineStatus,
  getFaviconUrl,
  groupHistoryByDate,
  rankOmniboxCandidates,
  recordHistoryVisit,
  stripTrackingParams,
  type BrowserHistoryEntry,
  type BrowserTabSnapshot,
  type OmniboxCandidate,
} from '../../utils/browserEngine';
import { runUnifiedText } from '../../utils/localLlm';
import {
  classifyDownload,
  formatBytesCompact,
  isDownloadableUrl,
  mapExtToVfsExt,
} from '../../utils/osRuntime';
import { normalizeBrowserInput, parseYouTubeVideoId } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState, VfsFile } from '../../utils/storage';

interface BrowserAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  externalUrlRequest?: { url: string; nonce: number } | null;
}

interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

type ReaderBlock =
  | { kind: 'h1' | 'h2' | 'h3' | 'p' | 'quote' | 'code'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'image'; src: string; alt: string };

interface ReaderData {
  title: string;
  text: string;
  url: string;
  description?: string;
  siteName?: string;
  byline?: string;
  wordCount?: number;
  readingMinutes?: number;
  blocks?: ReaderBlock[];
}

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  history: string[];
  historyIdx: number;
  mode: 'home' | 'search' | 'web' | 'reader' | 'youtube';
  pinned?: boolean;
  searchQuery?: string;
  searchResults?: SearchHit[];
  readerData?: ReaderData;
  reloadNonce: number;
  strippedOnLoad?: number;
}

interface BookmarkEntry {
  label: string;
  url: string;
  custom?: boolean;
}

interface BrowserPrefs {
  tabLayout: 'vertical' | 'horizontal';
  sidebarCollapsed: boolean;
  privacyShield: boolean;
  readerTheme: 'auto' | 'light' | 'sepia' | 'dark';
  readerFont: 'sans' | 'serif';
  trackersBlockedTotal: number;
}

type SearchEngineId = 'scholar' | 'wikipedia' | 'arxiv' | 'gscholar' | 'mdn' | 'ddg';
type SidebarPane = 'tabs' | 'history' | 'bookmarks' | 'downloads' | 'shield';

const SEARCH_ENGINES: Array<{ id: SearchEngineId; label: string; buildUrl?: (q: string) => string }> = [
  { id: 'scholar', label: 'Scholar Search' },
  { id: 'wikipedia', label: 'Wikipedia', buildUrl: (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` },
  { id: 'arxiv', label: 'arXiv', buildUrl: (q) => `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=all` },
  { id: 'gscholar', label: 'Google Scholar', buildUrl: (q) => `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}` },
  { id: 'mdn', label: 'MDN Docs', buildUrl: (q) => `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}` },
  { id: 'ddg', label: 'DuckDuckGo', buildUrl: (q) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}` },
];

const CUSTOM_BOOKMARKS_KEY = 'scholar_os_browser_bookmarks_v1';
const HISTORY_STORAGE_KEY = 'scholar_os_browser_history_v1';
const TABS_SESSION_KEY = 'scholar_os_browser_tabs_v2';
const PREFS_STORAGE_KEY = 'scholar_os_browser_prefs_v2';
const ZOOM_LEVELS = [75, 90, 100, 110, 125, 150] as const;

const DEFAULT_PREFS: BrowserPrefs = {
  tabLayout: 'vertical',
  sidebarCollapsed: false,
  privacyShield: true,
  readerTheme: 'auto',
  readerFont: 'serif',
  trackersBlockedTotal: 0,
};

const BOOKMARKS: BookmarkEntry[] = [
  { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
  { label: 'Khan Academy', url: 'https://www.khanacademy.org/' },
  { label: 'arXiv Papers', url: 'https://arxiv.org/' },
  { label: 'OpenStax Textbooks', url: 'https://openstax.org/' },
  { label: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu/' },
  { label: 'Desmos Graphing', url: 'https://www.desmos.com/calculator' },
  { label: 'PhET Simulations', url: 'https://phet.colorado.edu/en/simulations/filter?subjects=physics,chemistry,math' },
  { label: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/' },
  { label: 'BBC Bitesize', url: 'https://www.bbc.co.uk/bitesize' },
  { label: 'Wolfram|Alpha', url: 'https://www.wolframalpha.com/' },
];

function loadCustomBookmarks(): BookmarkEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is { label: string; url: string } =>
          Boolean(b) &&
          typeof b === 'object' &&
          typeof (b as { label?: unknown }).label === 'string' &&
          typeof (b as { url?: unknown }).url === 'string' &&
          /^https?:\/\//i.test((b as { url: string }).url),
      )
      .slice(0, 60)
      .map((b) => ({ label: b.label.slice(0, 60), url: b.url.slice(0, 600), custom: true }));
  } catch {
    return [];
  }
}

function loadHistory(): BrowserHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (h): h is BrowserHistoryEntry =>
          Boolean(h) &&
          typeof h === 'object' &&
          typeof (h as BrowserHistoryEntry).url === 'string' &&
          typeof (h as BrowserHistoryEntry).title === 'string' &&
          typeof (h as BrowserHistoryEntry).visitedAt === 'string',
      )
      .slice(0, 300);
  } catch {
    return [];
  }
}

function loadPrefs(): BrowserPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<BrowserPrefs>;
    return {
      tabLayout: parsed.tabLayout === 'horizontal' ? 'horizontal' : 'vertical',
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      privacyShield: parsed.privacyShield !== false,
      readerTheme:
        parsed.readerTheme === 'light' || parsed.readerTheme === 'sepia' || parsed.readerTheme === 'dark'
          ? parsed.readerTheme
          : 'auto',
      readerFont: parsed.readerFont === 'sans' ? 'sans' : 'serif',
      trackersBlockedTotal:
        typeof parsed.trackersBlockedTotal === 'number' && Number.isFinite(parsed.trackersBlockedTotal)
          ? Math.max(0, Math.floor(parsed.trackersBlockedTotal))
          : 0,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function createHomeTab(id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`): BrowserTab {
  return {
    id,
    title: 'Scholar Start',
    url: 'scholar://home',
    history: ['scholar://home'],
    historyIdx: 0,
    mode: 'home',
    reloadNonce: 0,
  };
}

function loadInitialTabs(): { tabs: BrowserTab[]; activeId: string } {
  if (typeof window === 'undefined') {
    const first = createHomeTab('tab-1');
    return { tabs: [first], activeId: first.id };
  }
  try {
    const raw = window.localStorage.getItem(TABS_SESSION_KEY);
    if (!raw) {
      const first = createHomeTab('tab-1');
      return { tabs: [first], activeId: first.id };
    }
    const parsed = JSON.parse(raw) as { tabs?: BrowserTabSnapshot[]; activeId?: string };
    const list = Array.isArray(parsed.tabs) ? parsed.tabs : [];
    const restored: BrowserTab[] = list
      .filter((s) => s && typeof s.id === 'string' && typeof s.url === 'string')
      .slice(0, 24)
      .map((s) => {
        const mode =
          s.mode === 'web' || s.mode === 'youtube' || s.mode === 'reader' || s.mode === 'search'
            ? s.mode === 'reader'
              ? 'web'
              : s.mode === 'search'
              ? 'home'
              : s.mode
            : 'home';
        const safeUrl = mode === 'home' ? 'scholar://home' : s.url;
        return {
          id: s.id,
          title: (s.title || 'Tab').slice(0, 80),
          url: safeUrl,
          history: [safeUrl],
          historyIdx: 0,
          mode,
          pinned: Boolean(s.pinned),
          searchQuery: s.searchQuery,
          reloadNonce: 0,
        };
      });
    if (restored.length === 0) {
      const first = createHomeTab('tab-1');
      return { tabs: [first], activeId: first.id };
    }
    const activeId = restored.some((t) => t.id === parsed.activeId) ? parsed.activeId! : restored[0].id;
    return { tabs: restored, activeId };
  } catch {
    const first = createHomeTab('tab-1');
    return { tabs: [first], activeId: first.id };
  }
}

const TabFavicon: React.FC<{ url: string; mode: BrowserTab['mode']; className?: string }> = ({
  url,
  mode,
  className = 'w-3.5 h-3.5',
}) => {
  const [failed, setFailed] = useState(false);
  const src = mode === 'home' || mode === 'search' ? null : getFaviconUrl(url);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!src || failed) {
    if (mode === 'home') return <Home className={`${className} text-sky-500 shrink-0`} />;
    if (mode === 'search') return <Search className={`${className} text-indigo-500 shrink-0`} />;
    if (mode === 'reader') return <BookOpen className={`${className} text-amber-500 shrink-0`} />;
    return <Globe className={`${className} text-sky-500 shrink-0`} />;
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} rounded-sm shrink-0 object-contain`}
    />
  );
};

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.38l4.01-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.1C6.22 6.87 8.87 4.76 12 4.76Z"
    />
  </svg>
);

const MicrosoftIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
    <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
    <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
    <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
  </svg>
);

export const BrowserApp: React.FC<BrowserAppProps> = ({
  state,
  updateState,
  externalUrlRequest,
}) => {
  const initialSession = useMemo(() => loadInitialTabs(), []);
  const [tabs, setTabs] = useState<BrowserTab[]>(initialSession.tabs);
  const [activeTabId, setActiveTabId] = useState(initialSession.activeId);
  const [closedTabs, setClosedTabs] = useState<BrowserTab[]>([]);
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const [prefs, setPrefs] = useState<BrowserPrefs>(() => loadPrefs());
  const [sidebarPane, setSidebarPane] = useState<SidebarPane>('tabs');
  const [tabFilter, setTabFilter] = useState('');
  const [history, setHistory] = useState<BrowserHistoryEntry[]>(() => loadHistory());
  const [historySearch, setHistorySearch] = useState('');
  const [bookmarkSearch, setBookmarkSearch] = useState('');
  const [customBookmarks, setCustomBookmarks] = useState<BookmarkEntry[]>(() => loadCustomBookmarks());

  const [omnibox, setOmnibox] = useState(activeTab.url === 'scholar://home' ? '' : activeTab.url);
  const [omniboxFocused, setOmniboxFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>('scholar');
  const [zoomIdx, setZoomIdx] = useState<number>(2); // 100%
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [aiDigest, setAiDigest] = useState<string | null>(null);
  const [aiDigestEngine, setAiDigestEngine] = useState<string | null>(null);
  const [readerFind, setReaderFind] = useState('');

  // Account auth state (Google / Microsoft / Email via Firebase Auth)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState<'google' | 'microsoft' | 'logout' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const proxyIframeRef = useRef<HTMLIFrameElement | null>(null);
  const omniboxRef = useRef<HTMLInputElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const engineInfo = useMemo(() => getEngineStatus(), []);

  const zoomPercent = ZOOM_LEVELS[zoomIdx] ?? 100;
  const allBookmarks = useMemo(() => [...customBookmarks, ...BOOKMARKS], [customBookmarks]);
  const isCurrentBookmarked =
    activeTab.url.startsWith('http') && allBookmarks.some((b) => b.url === activeTab.url);

  const pinnedTabs = useMemo(() => tabs.filter((t) => t.pinned), [tabs]);
  const regularTabs = useMemo(() => tabs.filter((t) => !t.pinned), [tabs]);
  const filteredRegularTabs = useMemo(() => {
    const q = tabFilter.trim().toLowerCase();
    if (!q) return regularTabs;
    return regularTabs.filter(
      (t) => t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q),
    );
  }, [regularTabs, tabFilter]);

  const groupedHistory = useMemo(
    () => groupHistoryByDate(history, historySearch),
    [history, historySearch],
  );
  const downloadsFiles = useMemo(
    () =>
      state.vfsFiles
        .filter((f) => f.folderId === 'folder-downloads' && !f.trashed)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [state.vfsFiles],
  );

  const filteredBookmarks = useMemo(() => {
    const q = bookmarkSearch.trim().toLowerCase();
    if (!q) return allBookmarks;
    return allBookmarks.filter(
      (b) => b.label.toLowerCase().includes(q) || b.url.toLowerCase().includes(q),
    );
  }, [allBookmarks, bookmarkSearch]);

  const omniboxSuggestions = useMemo(() => {
    const candidates: OmniboxCandidate[] = [];
    for (const t of tabs) {
      if (t.url === 'scholar://home') continue;
      candidates.push({
        id: `tab:${t.id}`,
        title: t.title,
        url: t.url,
        kind: 'tab',
        pinned: t.pinned,
        subtitle: 'Open tab',
      });
    }
    for (const b of allBookmarks) {
      candidates.push({
        id: `bm:${b.url}`,
        title: b.label,
        url: b.url,
        kind: 'bookmark',
        subtitle: b.custom ? 'Saved bookmark' : 'Study bookmark',
      });
    }
    for (const h of history.slice(0, 80)) {
      candidates.push({
        id: `hist:${h.id}`,
        title: h.title,
        url: h.url,
        kind: 'history',
        visits: h.visits,
        subtitle: `Visited ${h.visits}×`,
      });
    }
    return rankOmniboxCandidates(omnibox, candidates, 7);
  }, [tabs, allBookmarks, history, omnibox]);

  // Listen to Firebase Auth state for the browser account menu
  useEffect(() => {
    const unsub = initAuthState((u) => {
      setAuthUser(u);
    });
    return () => unsub();
  }, []);

  // Close account popover when clicking outside
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [accountMenuOpen]);

  // Persist prefs locally
  const updatePrefs = useCallback((updater: (prev: BrowserPrefs) => BrowserPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  // Persist tab session locally
  useEffect(() => {
    try {
      const snapshots: BrowserTabSnapshot[] = tabs.map((t) => ({
        id: t.id,
        title: t.title,
        url: t.url,
        mode: t.mode,
        pinned: t.pinned,
        searchQuery: t.searchQuery,
      }));
      window.localStorage.setItem(
        TABS_SESSION_KEY,
        JSON.stringify({ tabs: snapshots, activeId: activeTabId }),
      );
    } catch {
      // ignore quota errors
    }
  }, [tabs, activeTabId]);

  const persistHistory = useCallback((next: BrowserHistoryEntry[]) => {
    setHistory(next);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const pushHistoryEntry = useCallback(
    (url: string, title: string, mode: BrowserHistoryEntry['mode']) => {
      setHistory((prev) => {
        const next = recordHistoryVisit(prev, { url, title, mode });
        try {
          window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    [],
  );

  const persistCustomBookmarks = useCallback((next: BookmarkEntry[]) => {
    setCustomBookmarks(next);
    try {
      window.localStorage.setItem(
        CUSTOM_BOOKMARKS_KEY,
        JSON.stringify(next.map(({ label, url }) => ({ label, url }))),
      );
    } catch {
      // ignore quota errors
    }
  }, []);

  const patchTab = useCallback((tabId: string, updater: (t: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const toggleCurrentBookmark = () => {
    if (!activeTab.url.startsWith('http')) return;
    soundFx.playDockTap();
    const existsCustom = customBookmarks.some((b) => b.url === activeTab.url);
    if (existsCustom) {
      persistCustomBookmarks(customBookmarks.filter((b) => b.url !== activeTab.url));
      setNotice('Removed bookmark.');
      return;
    }
    const label = (activeTab.readerData?.title || activeTab.title || activeTab.url).slice(0, 60);
    persistCustomBookmarks([{ label, url: activeTab.url, custom: true }, ...customBookmarks].slice(0, 60));
    setNotice(`Bookmarked "${label}".`);
  };

  const removeCustomBookmark = (url: string) => {
    soundFx.playDockTap();
    persistCustomBookmarks(customBookmarks.filter((b) => b.url !== url));
  };

  const handleCopyUrl = async () => {
    if (!activeTab.url.startsWith('http')) return;
    try {
      await navigator.clipboard.writeText(activeTab.url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      setNotice('Could not copy URL to clipboard.');
    }
  };

  useEffect(() => {
    setOmnibox(
      activeTab.mode === 'home'
        ? ''
        : activeTab.mode === 'search'
        ? activeTab.searchQuery || ''
        : activeTab.url,
    );
    setReaderFind('');
  }, [activeTab.id, activeTab.url, activeTab.mode, activeTab.searchQuery]);

  const downloadUrlToOs = useCallback(
    async (rawUrl: string, preferredFilename?: string) => {
      const targetUrl = rawUrl.trim();
      if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
        setNotice('Only http:// and https:// URLs can be downloaded into Scholar OS.');
        return;
      }
      setBusy(true);
      setNotice(`Downloading into OS /Downloads…`);
      try {
        const res = await fetch('/api/browser/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl, filename: preferredFilename }),
        });
        const data = (await res.json()) as {
          url?: string;
          filename?: string;
          mimeType?: string;
          sizeBytes?: number;
          sha256?: string;
          isText?: boolean;
          textContent?: string | null;
          base64?: string | null;
          peHeader?: {
            isValidPe: boolean;
            format: string;
            architecture: string;
            subsystem: string;
            sections: string[];
          } | null;
          error?: string;
        };
        if (!res.ok || !data.filename) {
          throw new Error(data.error || 'Download failed');
        }
        const safeName = data.filename;
        const mimeType = data.mimeType || 'application/octet-stream';
        const sizeBytes = data.sizeBytes || 0;
        const nowIso = new Date().toISOString();
        const shaShort = (data.sha256 || '').slice(0, 16);
        const contentLines: string[] = [];

        let content: string;
        let dataUrl: string | undefined;

        if (data.isText && typeof data.textContent === 'string') {
          content = data.textContent;
        } else {
          contentLines.push(`Downloaded into Scholar OS /Downloads`);
          contentLines.push(`Filename: ${safeName}`);
          contentLines.push(`Source: ${data.url || targetUrl}`);
          contentLines.push(`MIME: ${mimeType}`);
          contentLines.push(`Size: ${formatBytesCompact(sizeBytes)} (${sizeBytes} bytes)`);
          if (data.sha256) contentLines.push(`SHA-256: ${data.sha256}`);
          if (data.peHeader && data.peHeader.isValidPe) {
            contentLines.push(`PE Format: ${data.peHeader.format}`);
            contentLines.push(`Architecture: ${data.peHeader.architecture}`);
            contentLines.push(`Subsystem: ${data.peHeader.subsystem}`);
            if (data.peHeader.sections.length > 0) {
              contentLines.push(`Sections: ${data.peHeader.sections.join(', ')}`);
            }
            contentLines.push(`Wine command: wine ~/Downloads/${safeName}`);
          }
          content = contentLines.join('\n');
          if (data.base64) {
            dataUrl = `data:${mimeType};base64,${data.base64}`;
          }
        }

        const newFile: VfsFile = {
          id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          folderId: 'folder-downloads',
          name: safeName,
          ext: mapExtToVfsExt(safeName),
          mimeType,
          content,
          dataUrl,
          sizeBytes,
          trashed: false,
          updatedAt: nowIso,
        };

        updateState((prev) => ({
          ...prev,
          vfsFolders: prev.vfsFolders.some((f) => f.id === 'folder-downloads')
            ? prev.vfsFolders
            : [
                ...prev.vfsFolders,
                {
                  id: 'folder-downloads',
                  name: 'Downloads',
                  parentId: null,
                  createdAt: nowIso,
                },
              ],
          vfsFiles: [newFile, ...prev.vfsFiles],
        }));

        setSidebarPane('downloads');
        updatePrefs((p) => ({ ...p, sidebarCollapsed: false }));
        soundFx.playSuccess();
        if (data.peHeader && data.peHeader.isValidPe) {
          setNotice(
            `Saved "${safeName}" (${formatBytesCompact(sizeBytes)}) in OS /Downloads — ${data.peHeader.format} (${data.peHeader.architecture}). Inspect in Scholar Code.`,
          );
        } else {
          setNotice(
            `Saved "${safeName}" (${formatBytesCompact(sizeBytes)}${shaShort ? `, SHA256 ${shaShort}…` : ''}) inside OS /Downloads.`,
          );
        }
      } catch (err) {
        soundFx.playError();
        setNotice(err instanceof Error ? err.message : 'Download into OS failed.');
      } finally {
        setBusy(false);
      }
    },
    [updateState, updatePrefs],
  );

  const navigateTabTo = useCallback(
    async (tabId: string, rawInput: string, preferMode?: 'web' | 'reader', pushHistory = true) => {
      setNotice(null);
      setAiDigest(null);
      setOmniboxFocused(false);

      if (rawInput === 'scholar://home') {
        patchTab(tabId, (t) => ({
          ...t,
          title: 'Scholar Start',
          url: 'scholar://home',
          mode: 'home',
          strippedOnLoad: 0,
          history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), 'scholar://home'] : t.history,
          historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
        }));
        return;
      }

      const parsed = normalizeBrowserInput(rawInput);

      if (parsed.kind === 'search') {
        const engine = SEARCH_ENGINES.find((e) => e.id === searchEngine);
        if (engine && engine.buildUrl) {
          const engineUrl = engine.buildUrl(parsed.query);
          patchTab(tabId, (t) => ({
            ...t,
            title: `${engine.label}: ${parsed.query}`,
            url: engineUrl,
            mode: 'web',
            strippedOnLoad: 0,
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), engineUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
            reloadNonce: t.reloadNonce + 1,
          }));
          if (pushHistory) {
            pushHistoryEntry(engineUrl, `${engine.label}: ${parsed.query}`, 'web');
          }
          soundFx.playDockTap();
          return;
        }
        setBusy(true);
        try {
          const res = await fetch(`/api/browser/search?q=${encodeURIComponent(parsed.query)}`);
          const data = (await res.json()) as { results?: SearchHit[]; error?: string };
          if (!res.ok) throw new Error(data.error || 'Search failed');
          const searchUrl = `scholar://search?q=${encodeURIComponent(parsed.query)}`;
          patchTab(tabId, (t) => ({
            ...t,
            title: `Search: ${parsed.query}`,
            url: searchUrl,
            mode: 'search',
            searchQuery: parsed.query,
            searchResults: data.results ?? [],
            strippedOnLoad: 0,
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), searchUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
          }));
          if (pushHistory) {
            pushHistoryEntry(searchUrl, `Search: ${parsed.query}`, 'search');
          }
          soundFx.playDockTap();
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Search failed offline');
        } finally {
          setBusy(false);
        }
        return;
      }

      let targetUrl = parsed.url;
      let strippedCount = 0;
      if (prefs.privacyShield) {
        const cleaned = stripTrackingParams(targetUrl);
        targetUrl = cleaned.url;
        strippedCount = cleaned.strippedCount;
        if (strippedCount > 0) {
          updatePrefs((p) => ({ ...p, trackersBlockedTotal: p.trackersBlockedTotal + strippedCount }));
        }
      }

      if (isDownloadableUrl(targetUrl) && preferMode !== 'reader') {
        void downloadUrlToOs(targetUrl);
        return;
      }

      const ytId = parseYouTubeVideoId(targetUrl);
      if (ytId && preferMode !== 'reader') {
        patchTab(tabId, (t) => ({
          ...t,
          title: `YouTube (${ytId})`,
          url: targetUrl,
          mode: 'youtube',
          strippedOnLoad: strippedCount,
          history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), targetUrl] : t.history,
          historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
        }));
        if (pushHistory) {
          pushHistoryEntry(targetUrl, `YouTube (${ytId})`, 'youtube');
        }
        soundFx.playSuccess();
        return;
      }

      const label = getDisplayHostname(targetUrl);

      if (preferMode === 'reader') {
        setBusy(true);
        try {
          const res = await fetch('/api/browser/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl }),
          });
          const data = (await res.json()) as Partial<ReaderData> & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Reader extract failed');
          const nextTitle = data.title || label;
          const finalUrl = data.url || targetUrl;
          patchTab(tabId, (t) => ({
            ...t,
            title: nextTitle,
            url: finalUrl,
            mode: 'reader',
            strippedOnLoad: strippedCount,
            readerData: {
              title: nextTitle,
              text: data.text || '',
              url: finalUrl,
              description: data.description,
              siteName: data.siteName || label,
              byline: data.byline,
              wordCount: data.wordCount,
              readingMinutes: data.readingMinutes,
              blocks: Array.isArray(data.blocks) ? data.blocks : undefined,
            },
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), finalUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
          }));
          if (pushHistory) {
            pushHistoryEntry(finalUrl, nextTitle, 'reader');
          }
          soundFx.playSuccess();
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Could not extract page');
        } finally {
          setBusy(false);
        }
        return;
      }

      patchTab(tabId, (t) => ({
        ...t,
        title: label,
        url: targetUrl,
        mode: 'web',
        strippedOnLoad: strippedCount,
        history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), targetUrl] : t.history,
        historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
        reloadNonce: t.reloadNonce + 1,
      }));
      if (pushHistory) {
        pushHistoryEntry(targetUrl, label, 'web');
      }
      soundFx.playDockTap();
    },
    [patchTab, searchEngine, prefs.privacyShield, updatePrefs, pushHistoryEntry, downloadUrlToOs],
  );

  const openInNewTab = useCallback(
    (url?: string, preferMode?: 'web' | 'reader') => {
      soundFx.playDockTap();
      const next = createHomeTab();
      setTabs((prev) => [...prev, next]);
      setActiveTabId(next.id);
      if (url && url !== 'scholar://home') {
        window.setTimeout(() => {
          void navigateTabTo(next.id, url, preferMode);
        }, 0);
      }
    },
    [navigateTabTo],
  );

  const closeTab = useCallback(
    (id: string) => {
      soundFx.playDockTap();
      setTabs((prev) => {
        const target = prev.find((t) => t.id === id);
        if (target && target.url !== 'scholar://home') {
          setClosedTabs((old) => [target, ...old].slice(0, 12));
        }
        if (prev.length === 1) {
          const fresh = createHomeTab('tab-1');
          setActiveTabId(fresh.id);
          return [fresh];
        }
        const nextList = prev.filter((t) => t.id !== id);
        if (activeTabId === id) {
          setActiveTabId(nextList[Math.max(0, nextList.length - 1)].id);
        }
        return nextList;
      });
    },
    [activeTabId],
  );

  const reopenClosedTab = useCallback(() => {
    setClosedTabs((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      const revived: BrowserTab = { ...latest, id: `tab-${Date.now()}` };
      setTabs((tList) => [...tList, revived]);
      setActiveTabId(revived.id);
      soundFx.playDockTap();
      return rest;
    });
  }, []);

  const togglePinTab = (id: string) => {
    soundFx.playDockTap();
    patchTab(id, (t) => ({ ...t, pinned: !t.pinned }));
  };

  const duplicateTab = (tab: BrowserTab) => {
    soundFx.playDockTap();
    const copy: BrowserTab = {
      ...tab,
      id: `tab-${Date.now()}`,
      pinned: false,
      reloadNonce: tab.reloadNonce + 1,
    };
    setTabs((prev) => [...prev, copy]);
    setActiveTabId(copy.id);
  };

  // Open URLs clicked inside File Explorer (.url bookmarks)
  useEffect(() => {
    if (externalUrlRequest?.url) {
      void navigateTabTo(activeTab.id, externalUrlRequest.url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalUrlRequest?.nonce]);

  // Listen for link clicks & page titles inside the sandboxed browser proxy iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin && event.origin !== 'null') return;
      if (proxyIframeRef.current && event.source !== proxyIframeRef.current.contentWindow) return;
      const payload = event.data as { type?: string; url?: string; title?: string; filename?: string } | null;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'scholar-browser-download') {
        const dlUrl = String(payload.url || '');
        if (dlUrl.startsWith('http://') || dlUrl.startsWith('https://')) {
          void downloadUrlToOs(dlUrl, String(payload.filename || '') || undefined);
        }
      } else if (payload.type === 'scholar-browser-navigate') {
        const nextUrl = String(payload.url || '');
        if (nextUrl.startsWith('http://') || nextUrl.startsWith('https://')) {
          void navigateTabTo(activeTab.id, nextUrl);
        }
      } else if (payload.type === 'scholar-browser-meta') {
        const cleanTitle = String(payload.title || '').trim().slice(0, 120);
        const pageUrl = String(payload.url || '').trim();
        if (cleanTitle) {
          patchTab(activeTab.id, (t) => ({ ...t, title: cleanTitle }));
          if (pageUrl.startsWith('http')) {
            setHistory((prev) => {
              const idx = prev.findIndex((h) => h.url === pageUrl);
              if (idx < 0 || prev[idx].title === cleanTitle) return prev;
              const next = [...prev];
              next[idx] = { ...next[idx], title: cleanTitle };
              try {
                window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeTab.id, navigateTabTo, patchTab, downloadUrlToOs]);

  // Keyboard shortcuts scoped to the browser window when focused
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!containerRef.current || !containerRef.current.contains(document.activeElement)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'l') {
        e.preventDefault();
        omniboxRef.current?.focus();
        omniboxRef.current?.select();
      } else if (key === 't' && !e.shiftKey) {
        e.preventDefault();
        openInNewTab();
      } else if (key === 't' && e.shiftKey) {
        e.preventDefault();
        reopenClosedTab();
      } else if (key === 'h') {
        e.preventDefault();
        setSidebarPane('history');
        updatePrefs((p) => ({ ...p, tabLayout: 'vertical', sidebarCollapsed: false }));
      } else if (key === 'b') {
        e.preventDefault();
        setSidebarPane('bookmarks');
        updatePrefs((p) => ({ ...p, tabLayout: 'vertical', sidebarCollapsed: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openInNewTab, reopenClosedTab, updatePrefs]);

  const goBack = () => {
    if (activeTab.historyIdx <= 0) return;
    const prevIdx = activeTab.historyIdx - 1;
    const prevUrl = activeTab.history[prevIdx];
    patchTab(activeTab.id, (t) => ({ ...t, historyIdx: prevIdx }));
    if (prevUrl.startsWith('scholar://search?q=')) {
      const q = decodeURIComponent(prevUrl.split('q=')[1] || '');
      void navigateTabTo(activeTab.id, q, undefined, false);
    } else {
      void navigateTabTo(activeTab.id, prevUrl, undefined, false);
    }
  };

  const goForward = () => {
    if (activeTab.historyIdx >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIdx + 1;
    const nextUrl = activeTab.history[nextIdx];
    patchTab(activeTab.id, (t) => ({ ...t, historyIdx: nextIdx }));
    if (nextUrl.startsWith('scholar://search?q=')) {
      const q = decodeURIComponent(nextUrl.split('q=')[1] || '');
      void navigateTabTo(activeTab.id, q, undefined, false);
    } else {
      void navigateTabTo(activeTab.id, nextUrl, undefined, false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthBusy('google');
    try {
      await signInWithGoogle(state.workspacePrefs);
      soundFx.playSuccess();
      setNotice('Signed in with Google account.');
      setAccountMenuOpen(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Google sign-in failed.'));
    } finally {
      setAuthBusy(null);
    }
  };

  const handleMicrosoftLogin = async () => {
    setAuthError(null);
    setAuthBusy('microsoft');
    try {
      await signInWithMicrosoft();
      soundFx.playSuccess();
      setNotice('Signed in with Microsoft account.');
      setAccountMenuOpen(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Microsoft sign-in failed.'));
    } finally {
      setAuthBusy(null);
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    setAuthBusy('logout');
    try {
      await logOut();
      setNotice('Signed out from account.');
      setAccountMenuOpen(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not sign out.'));
    } finally {
      setAuthBusy(null);
    }
  };

  const savePageToFinder = async (alsoCreateNote: boolean) => {
    if (activeTab.mode === 'home' || activeTab.url.startsWith('scholar://')) {
      setNotice('Navigate to a webpage first to save it.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      let title = activeTab.readerData?.title || activeTab.title;
      let text = activeTab.readerData?.text || '';
      if (!text) {
        const res = await fetch('/api/browser/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: activeTab.url }),
        });
        const data = (await res.json()) as { title?: string; text?: string };
        title = data.title || title;
        text = data.text || `Saved reference URL: ${activeTab.url}`;
      }
      const safeSlug = title.replace(/[^a-z0-9-_ ]/gi, '').trim().slice(0, 40) || 'webpage';
      const now = new Date().toISOString();
      const mdContent = `# ${title}\nSource: ${activeTab.url}\nSaved: ${now.slice(0, 10)}\n\n${text}`;
      const newFile: VfsFile = {
        id: `vfs-web-${Date.now()}`,
        folderId: 'folder-web',
        name: `${safeSlug}.md`,
        ext: 'md',
        mimeType: 'text/markdown',
        content: mdContent,
        sizeBytes: new Blob([mdContent]).size,
        trashed: false,
        updatedAt: now,
      };
      updateState((prev) => ({
        ...prev,
        vfsFiles: [newFile, ...prev.vfsFiles],
        notes: alsoCreateNote
          ? [
              {
                id: `note-web-${Date.now()}`,
                title,
                subject: prev.activeSubjects[0] ?? 'Physics',
                topic: 'Web Research Clip',
                content: mdContent,
                isCheatSheet: false,
                updatedAt: now,
              },
              ...prev.notes,
            ]
          : prev.notes,
      }));
      soundFx.playSuccess();
      setNotice(
        alsoCreateNote
          ? `Saved "${safeSlug}.md" to Finder (Saved Webpages) AND Notes Vault.`
          : `Saved "${safeSlug}.md" to Finder → Saved Webpages.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save webpage');
    } finally {
      setBusy(false);
    }
  };

  const handleSummarizePage = async () => {
    if (activeTab.mode === 'home') return;
    setBusy(true);
    setAiDigest(null);
    setAiDigestEngine(null);
    setNotice(null);
    try {
      let text = activeTab.readerData?.text || '';
      if (!text && activeTab.url.startsWith('http')) {
        const ex = await fetch('/api/browser/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: activeTab.url }),
        });
        const exData = (await ex.json()) as { text?: string };
        text = exData.text || activeTab.title;
      }
      const snippet = text.slice(0, 3200);
      const profileLabel = getAcademicProfileSummary(state.academicProfile).primaryLabel;
      const result = await runUnifiedText({
        state,
        prompt: `Summarize this webpage into concise ${profileLabel} revision bullet points for "${activeTab.title}":\n\n${snippet.slice(0, 1400)}`,
        maxNewTokens: 200,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: activeTab.title,
              subject: state.activeSubjects[0] ?? 'Physics',
              content: snippet,
              mode: 'summary',
            }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Summary failed');
          return { text: data.text || '' };
        },
      });
      setAiDigest(result.text);
      setAiDigestEngine(result.engine);
      soundFx.playSuccess();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'AI summary failed');
    } finally {
      setBusy(false);
    }
  };

  const ytId = activeTab.mode === 'youtube' ? parseYouTubeVideoId(activeTab.url) : null;
  const authProvider = detectUiAuthProvider(authUser);
  const authProviderLabel =
    authProvider === 'google.com'
      ? 'Google'
      : authProvider === 'microsoft.com'
      ? 'Microsoft'
      : authProvider === 'password'
      ? 'Email'
      : 'Account';
  const recentSites = history.filter((h) => h.url.startsWith('http')).slice(0, 6);

  const readerThemeClass =
    prefs.readerTheme === 'light'
      ? 'bg-white text-slate-900'
      : prefs.readerTheme === 'sepia'
      ? 'bg-[#f6efe2] text-[#3a2f22]'
      : prefs.readerTheme === 'dark'
      ? 'bg-[#0f1420] text-slate-100'
      : 'bg-white/90 dark:bg-slate-950/90 text-slate-900 dark:text-slate-100';

  const readerTextSizeClass =
    zoomPercent === 75
      ? 'text-[13px]'
      : zoomPercent === 90
      ? 'text-[14px]'
      : zoomPercent === 110
      ? 'text-[17px]'
      : zoomPercent === 125
      ? 'text-[19px]'
      : zoomPercent === 150
      ? 'text-[21px]'
      : 'text-[15.5px]';

  const renderReaderHighlighted = (text: string) => {
    const q = readerFind.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-amber-300/80 text-slate-950 rounded px-0.5">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      ),
    );
  };

  const renderTabRow = (t: BrowserTab) => {
    const isActive = t.id === activeTab.id;
    return (
      <div
        key={t.id}
        className={`group flex items-center gap-1 rounded-xl text-xs transition ${
          isActive
            ? 'bg-white dark:bg-slate-800 shadow-sm text-slate-900 dark:text-white font-semibold ring-1 ring-slate-900/10 dark:ring-white/10'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isActive}
          title={`${t.title}\n${t.url}`}
          onClick={() => setActiveTabId(t.id)}
          className="flex items-center gap-2 pl-2.5 pr-1 py-2 min-w-0 flex-1 text-left cursor-pointer"
        >
          <TabFavicon url={t.url} mode={t.mode} />
          <div className="min-w-0 flex-1">
            <div className="truncate leading-tight">{t.title}</div>
            {t.url.startsWith('http') && (
              <div className="truncate text-[10px] font-normal text-slate-400 dark:text-slate-500">
                {getDisplayHostname(t.url)}
              </div>
            )}
          </div>
        </button>
        <div className="flex items-center pr-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition shrink-0">
          <button
            type="button"
            onClick={() => togglePinTab(t.id)}
            title={t.pinned ? 'Unpin tab' : 'Pin tab'}
            aria-label={t.pinned ? `Unpin ${t.title}` : `Pin ${t.title}`}
            className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/15 cursor-pointer"
          >
            {t.pinned ? <PinOff className="w-3 h-3 text-amber-500" /> : <Pin className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => duplicateTab(t)}
            title="Duplicate tab"
            aria-label={`Duplicate ${t.title}`}
            className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/15 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => closeTab(t.id)}
            title="Close tab"
            aria-label={`Close tab ${t.title}`}
            className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-500 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  const showVerticalSidebar = prefs.tabLayout === 'vertical';
  const sidebarWidth = prefs.sidebarCollapsed ? 'w-12' : 'w-60';

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="h-full flex flex-col text-slate-900 dark:text-slate-100 bg-slate-50/80 dark:bg-slate-950/75 outline-none"
    >
      {/* Horizontal Tab Bar (when switched to Horizontal mode) */}
      {!showVerticalSidebar && (
        <div
          role="tablist"
          aria-label="Browser tabs"
          className="flex items-center gap-1 px-2.5 pt-2 pb-1.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/5 dark:bg-slate-950/50 overflow-x-auto"
        >
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`group flex items-center rounded-xl text-xs max-w-[210px] transition shrink-0 ${
                t.id === activeTab.id
                  ? 'bg-white dark:bg-slate-800 font-semibold shadow-sm ring-1 ring-slate-900/10 dark:ring-white/10'
                  : 'hover:bg-white/50 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={t.id === activeTab.id}
                onClick={() => setActiveTabId(t.id)}
                className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 min-w-0 cursor-pointer"
              >
                {t.pinned && <Pin className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                <TabFavicon url={t.url} mode={t.mode} />
                <span className="truncate">{t.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Close tab ${t.title}`}
                onClick={() => closeTab(t.id)}
                className="mr-1.5 p-0.5 rounded hover:bg-rose-500/20 opacity-60 group-hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => openInNewTab()}
            aria-label="New browser tab"
            className="p-1.5 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {closedTabs.length > 0 && (
            <button
              type="button"
              onClick={reopenClosedTab}
              title="Reopen closed tab (Ctrl+Shift+T)"
              aria-label="Reopen closed tab"
              className="p-1.5 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 text-slate-500 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main Navigation & Omnibox Toolbar */}
      <div className="relative flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-b border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-slate-900/65 text-xs">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() =>
              updatePrefs((p) => ({
                ...p,
                tabLayout: p.tabLayout === 'vertical' ? 'horizontal' : 'vertical',
                sidebarCollapsed: false,
              }))
            }
            title={showVerticalSidebar ? 'Switch to horizontal tabs' : 'Switch to vertical tabs'}
            aria-label={showVerticalSidebar ? 'Switch to horizontal tabs' : 'Switch to vertical tabs'}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              showVerticalSidebar
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                : 'hover:bg-slate-900/10 dark:hover:bg-white/10'
            }`}
          >
            <LayoutPanelLeft className="w-3.5 h-3.5" />
          </button>
          {showVerticalSidebar && (
            <button
              type="button"
              onClick={() => updatePrefs((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed }))}
              title={prefs.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={prefs.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
            >
              {prefs.sidebarCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            disabled={activeTab.historyIdx <= 0}
            onClick={goBack}
            aria-label="Back"
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={activeTab.historyIdx >= activeTab.history.length - 1}
            onClick={goForward}
            aria-label="Forward"
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => patchTab(activeTab.id, (t) => ({ ...t, reloadNonce: t.reloadNonce + 1 }))}
            aria-label="Reload page"
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin text-sky-500' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void navigateTabTo(activeTab.id, 'scholar://home')}
            aria-label="Browser Home"
            className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
        </div>

        <select
          value={searchEngine}
          onChange={(e) => setSearchEngine(e.target.value as SearchEngineId)}
          aria-label="Search engine"
          className="rounded-xl border border-slate-300/70 dark:border-white/15 bg-white dark:bg-slate-950/70 px-2 py-1.5 text-[11px] font-medium outline-none cursor-pointer"
        >
          {SEARCH_ENGINES.map((eng) => (
            <option key={eng.id} value={eng.id}>
              {eng.label}
            </option>
          ))}
        </select>

        {/* Omnibox with Fuzzy Suggestions */}
        <div className="relative flex-1 min-w-[200px]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void navigateTabTo(activeTab.id, omnibox);
            }}
            className={`flex items-center gap-1.5 rounded-xl border bg-white dark:bg-slate-950/75 px-2.5 py-1.5 transition ${
              omniboxFocused
                ? 'border-sky-500 ring-2 ring-sky-500/20'
                : 'border-slate-300/70 dark:border-white/15'
            }`}
          >
            {activeTab.url.startsWith('https://') ? (
              <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <input
              ref={omniboxRef}
              value={omnibox}
              onFocus={() => {
                setOmniboxFocused(true);
                setActiveSuggestionIdx(0);
              }}
              onBlur={() => window.setTimeout(() => setOmniboxFocused(false), 160)}
              onChange={(e) => {
                setOmnibox(e.target.value);
                setActiveSuggestionIdx(0);
              }}
              onKeyDown={(e) => {
                if (!omniboxFocused || omniboxSuggestions.length === 0) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveSuggestionIdx((i) => (i + 1) % omniboxSuggestions.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveSuggestionIdx((i) => (i - 1 + omniboxSuggestions.length) % omniboxSuggestions.length);
                } else if (e.key === 'Escape') {
                  setOmniboxFocused(false);
                }
              }}
              placeholder="Search or enter URL (Ctrl+L)..."
              aria-label="Browser address and search bar"
              className="flex-1 bg-transparent outline-none text-xs min-w-0"
            />
            {(activeTab.strippedOnLoad ?? 0) > 0 && (
              <span
                title={`Privacy Shield stripped ${activeTab.strippedOnLoad} tracking parameter(s)`}
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0"
              >
                -{activeTab.strippedOnLoad}
              </span>
            )}
            {activeTab.url.startsWith('http') && (
              <>
                <button
                  type="button"
                  onClick={toggleCurrentBookmark}
                  aria-label={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                  title={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                  className="p-0.5 rounded hover:bg-amber-500/15 cursor-pointer"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      isCurrentBookmarked ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  aria-label="Copy page URL"
                  title="Copy URL"
                  className="p-0.5 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
              </>
            )}
            <button
              type="submit"
              className="px-2.5 py-0.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer shrink-0"
            >
              Go
            </button>
          </form>

          {omniboxFocused && omniboxSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              {omniboxSuggestions.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (s.kind === 'tab') {
                      const targetId = s.id.slice(4);
                      setActiveTabId(targetId);
                      setOmniboxFocused(false);
                    } else {
                      void navigateTabTo(activeTab.id, s.url);
                    }
                  }}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition cursor-pointer ${
                    idx === activeSuggestionIdx
                      ? 'bg-sky-500/15 text-sky-900 dark:text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  <TabFavicon
                    url={s.url}
                    mode={s.url.startsWith('scholar://search') ? 'search' : 'web'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{s.title}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {s.url}
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 text-slate-500 shrink-0 capitalize">
                    {s.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Zoom Control */}
        <div className="hidden xl:flex items-center gap-0.5 rounded-lg border border-slate-300/60 dark:border-white/15 bg-white/60 dark:bg-slate-950/40 px-1 py-0.5 text-[11px]">
          <button
            type="button"
            disabled={zoomIdx <= 0}
            onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
            aria-label="Zoom out"
            className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoomIdx(2)}
            aria-label="Reset zoom to 100%"
            className="px-1 font-mono text-[10px] tabular-nums cursor-pointer"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            disabled={zoomIdx >= ZOOM_LEVELS.length - 1}
            onClick={() => setZoomIdx((i) => Math.min(ZOOM_LEVELS.length - 1, i + 1))}
            aria-label="Zoom in"
            className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* History Shortcut Button */}
        <button
          type="button"
          onClick={() => {
            setSidebarPane('history');
            updatePrefs((p) => ({ ...p, tabLayout: 'vertical', sidebarCollapsed: false }));
          }}
          title="History (Ctrl+H)"
          aria-label="Open browsing history"
          className={`p-1.5 rounded-lg transition cursor-pointer ${
            showVerticalSidebar && sidebarPane === 'history' && !prefs.sidebarCollapsed
              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              : 'hover:bg-slate-900/10 dark:hover:bg-white/10'
          }`}
        >
          <History className="w-3.5 h-3.5" />
        </button>

        {/* Privacy Shield Button */}
        <button
          type="button"
          onClick={() => {
            setSidebarPane('shield');
            updatePrefs((p) => ({ ...p, tabLayout: 'vertical', sidebarCollapsed: false }));
          }}
          title="Privacy Shield & Engine"
          aria-label="Open Privacy Shield and engine info"
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
            prefs.privacyShield
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
              : 'bg-slate-900/5 dark:bg-white/10 text-slate-500'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="hidden md:inline tabular-nums">{prefs.trackersBlockedTotal}</span>
        </button>

        {/* Google / Microsoft Account Menu */}
        <div ref={accountMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAuthError(null);
              setAccountMenuOpen((v) => !v);
            }}
            aria-label="Browser account menu"
            className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
              authUser
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-slate-300/80 dark:border-white/15 bg-white dark:bg-slate-800 hover:border-sky-500'
            }`}
          >
            {authUser ? (
              <>
                <span className="w-5 h-5 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-[10px] font-bold flex items-center justify-center uppercase">
                  {(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                </span>
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {authUser.displayName || authProviderLabel}
                </span>
              </>
            ) : (
              <>
                <UserCheck className="w-3.5 h-3.5 text-sky-500" />
                <span className="hidden sm:inline">Sign in</span>
              </>
            )}
          </button>

          {accountMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 shadow-2xl p-3.5 space-y-3 text-xs">
              {authUser ? (
                <>
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-bold flex items-center justify-center uppercase shrink-0">
                      {(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">
                        {authUser.displayName || 'Scholar Account'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {authUser.email}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10">
                          {authProvider === 'google.com' && <GoogleIcon className="w-3 h-3" />}
                          {authProvider === 'microsoft.com' && <MicrosoftIcon className="w-3 h-3" />}
                          {authProviderLabel}
                        </span>
                        {isUserEmailVerified(authUser) && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Verified
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-white/10 pt-2">
                    History, tabs, and bookmarks stay stored locally on this device. Your account is used only for identity and optional cloud sync.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy === 'logout'}
                    onClick={() => void handleLogout()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium hover:bg-rose-500/20 cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {authBusy === 'logout' ? 'Signing out...' : 'Sign out'}
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">Sign in to Scholar Browser</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Connect your Google or Microsoft account. Browsing history and tabs remain private on this device.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={authBusy !== null}
                      onClick={() => void handleGoogleLogin()}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 hover:border-sky-500 font-medium cursor-pointer disabled:opacity-50"
                    >
                      <GoogleIcon className="w-4 h-4" />
                      {authBusy === 'google' ? 'Connecting Google...' : 'Continue with Google'}
                    </button>
                    <button
                      type="button"
                      disabled={authBusy !== null}
                      onClick={() => void handleMicrosoftLogin()}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 hover:border-sky-500 font-medium cursor-pointer disabled:opacity-50"
                    >
                      <MicrosoftIcon className="w-4 h-4" />
                      {authBusy === 'microsoft' ? 'Connecting Microsoft...' : 'Continue with Microsoft'}
                    </button>
                  </div>
                  {authError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-lg p-2 leading-snug">
                      {authError}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Loading Progress Bar */}
        {busy && (
          <div className="absolute left-0 right-0 bottom-0 h-0.5 bg-sky-500/20 overflow-hidden">
            <div className="h-full w-1/3 bg-sky-500 animate-pulse" />
          </div>
        )}
      </div>

      {/* Contextual Page Action Strip (only on HTTP pages) */}
      {activeTab.url.startsWith('http') && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-slate-950/35 text-[11px]">
          <button
            type="button"
            onClick={() =>
              void navigateTabTo(
                activeTab.id,
                activeTab.url,
                activeTab.mode === 'reader' ? 'web' : 'reader',
                false,
              )
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
              activeTab.mode === 'reader'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            {activeTab.mode === 'reader' ? 'Web View' : 'Reader View'}
          </button>
          <button
            type="button"
            onClick={() => void savePageToFinder(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer"
          >
            <FolderPlus className="w-3 h-3" />
            Save File
          </button>
          <button
            type="button"
            onClick={() => void downloadUrlToOs(activeTab.url)}
            title="Download directly into Scholar OS /Downloads"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 text-white font-medium hover:bg-cyan-700 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Download
          </button>
          <button
            type="button"
            onClick={() => void savePageToFinder(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 cursor-pointer"
          >
            <FileText className="w-3 h-3" />
            + Note
          </button>
          <button
            type="button"
            onClick={() => void handleSummarizePage()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            AI Digest
          </button>

          {activeTab.mode === 'reader' && (
            <div className="flex items-center gap-1.5 ml-auto">
              <div className="relative flex items-center">
                <Search className="w-3 h-3 text-slate-400 absolute left-2 pointer-events-none" />
                <input
                  value={readerFind}
                  onChange={(e) => setReaderFind(e.target.value)}
                  placeholder="Find in page..."
                  aria-label="Find text in reader view"
                  className="w-32 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white dark:bg-slate-900 pl-6 pr-2 py-0.5 text-[11px] outline-none"
                />
              </div>
              <div className="flex items-center rounded-lg border border-slate-300/70 dark:border-white/15 overflow-hidden">
                {(['auto', 'light', 'sepia', 'dark'] as const).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => updatePrefs((p) => ({ ...p, readerTheme: theme }))}
                    className={`px-1.5 py-0.5 text-[10px] capitalize cursor-pointer ${
                      prefs.readerTheme === theme
                        ? 'bg-sky-600 text-white font-semibold'
                        : 'bg-white/70 dark:bg-slate-900/60 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  updatePrefs((p) => ({ ...p, readerFont: p.readerFont === 'serif' ? 'sans' : 'serif' }))
                }
                className="px-2 py-0.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-[10px] font-medium cursor-pointer"
              >
                {prefs.readerFont === 'serif' ? 'Serif' : 'Sans'}
              </button>
            </div>
          )}

          <a
            href={activeTab.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open original page in external tab"
            className={`p-1 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20 ${
              activeTab.mode === 'reader' ? '' : 'ml-auto'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Bookmarks Strip (only shown in Horizontal mode to avoid duplicating the vertical sidebar) */}
      {!showVerticalSidebar && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/5 dark:bg-slate-950/20 overflow-x-auto text-[11px]">
          <Bookmark className="w-3 h-3 text-sky-500 shrink-0" />
          {allBookmarks.map((bm) => (
            <div
              key={`${bm.custom ? 'c' : 'd'}-${bm.url}`}
              className="inline-flex items-center rounded-lg bg-white/55 dark:bg-white/10 hover:bg-sky-500/20 shrink-0"
            >
              <button
                type="button"
                onClick={() => void navigateTabTo(activeTab.id, bm.url)}
                className="px-2 py-0.5 whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
              >
                {bm.custom && <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />}
                {bm.label}
              </button>
              {bm.custom && (
                <button
                  type="button"
                  aria-label={`Remove bookmark ${bm.label}`}
                  onClick={() => removeCustomBookmark(bm.url)}
                  className="pr-1.5 py-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {(notice || aiDigest) && (
        <div className="px-4 py-2 border-b border-slate-900/10 dark:border-white/10 bg-sky-500/10 text-xs space-y-2">
          {notice && (
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-sky-700 dark:text-sky-300">{notice}</p>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {aiDigest && (
            <div className="rounded-xl bg-slate-950/85 text-slate-100 p-3 space-y-1 max-h-40 overflow-auto">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-300">
                  AI Study Digest{aiDigestEngine ? ` · ${aiDigestEngine}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAiDigest(null);
                    setAiDigestEngine(null);
                  }}
                  className="text-xs underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">{aiDigest}</div>
            </div>
          )}
        </div>
      )}

      {/* Body: Optional Vertical Sidebar + Main Viewport */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {showVerticalSidebar && (
          <aside
            aria-label="Vertical tabs sidebar"
            className={`${sidebarWidth} shrink-0 border-r border-slate-900/10 dark:border-white/10 bg-slate-100/85 dark:bg-slate-950/60 flex flex-col transition-all duration-150`}
          >
            {prefs.sidebarCollapsed ? (
              /* Collapsed Icon Rail */
              <div className="flex flex-col items-center gap-1.5 py-2 flex-1 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => openInNewTab()}
                  title="New tab (Ctrl+T)"
                  aria-label="New browser tab"
                  className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center hover:bg-sky-700 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <div className="w-6 h-px bg-slate-300 dark:bg-white/15 my-0.5" />
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.title}
                    onClick={() => setActiveTabId(t.id)}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                      t.id === activeTab.id
                        ? 'bg-white dark:bg-slate-800 shadow-sm ring-1 ring-sky-500/50'
                        : 'hover:bg-slate-900/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <TabFavicon url={t.url} mode={t.mode} className="w-4 h-4" />
                  </button>
                ))}
                <div className="mt-auto flex flex-col items-center gap-1 pt-2 border-t border-slate-200 dark:border-white/10 w-full">
                  <button
                    type="button"
                    title="History"
                    onClick={() => {
                      setSidebarPane('history');
                      updatePrefs((p) => ({ ...p, sidebarCollapsed: false }));
                    }}
                    className="p-2 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  >
                    <History className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Bookmarks"
                    onClick={() => {
                      setSidebarPane('bookmarks');
                      updatePrefs((p) => ({ ...p, sidebarCollapsed: false }));
                    }}
                    className="p-2 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="OS Downloads"
                    onClick={() => {
                      setSidebarPane('downloads');
                      updatePrefs((p) => ({ ...p, sidebarCollapsed: false }));
                    }}
                    className="p-2 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              /* Expanded Vertical Tabs & Drawer */
              <>
                <div className="flex items-center gap-0.5 p-1.5 border-b border-slate-900/10 dark:border-white/10">
                  {(
                    [
                      { id: 'tabs', label: 'Tabs', Icon: LayoutPanelLeft },
                      { id: 'history', label: 'Hist', Icon: History },
                      { id: 'bookmarks', label: 'Saved', Icon: Bookmark },
                      { id: 'downloads', label: downloadsFiles.length > 0 ? `${downloadsFiles.length}` : 'Files', Icon: Download },
                      { id: 'shield', label: 'Core', Icon: Shield },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSidebarPane(id)}
                      className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium transition cursor-pointer ${
                        sidebarPane === id
                          ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm'
                          : 'text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {sidebarPane === 'tabs' && (
                  <div className="flex-1 min-h-0 flex flex-col p-2 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openInNewTab()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New Tab
                      </button>
                      {closedTabs.length > 0 && (
                        <button
                          type="button"
                          onClick={reopenClosedTab}
                          title={`Reopen "${closedTabs[0].title}"`}
                          aria-label="Reopen closed tab"
                          className="p-1.5 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/15 dark:hover:bg-white/20 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {tabs.length >= 4 && (
                      <input
                        value={tabFilter}
                        onChange={(e) => setTabFilter(e.target.value)}
                        placeholder="Filter open tabs..."
                        className="w-full rounded-lg border border-slate-300/70 dark:border-white/10 bg-white/80 dark:bg-slate-900 px-2.5 py-1 text-[11px] outline-none"
                      />
                    )}

                    {pinnedTabs.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                          Pinned
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                          {pinnedTabs.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              title={t.title}
                              onClick={() => setActiveTabId(t.id)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                togglePinTab(t.id);
                              }}
                              className={`h-9 rounded-xl flex items-center justify-center relative transition cursor-pointer ${
                                t.id === activeTab.id
                                  ? 'bg-white dark:bg-slate-800 shadow-sm ring-1 ring-sky-500/50'
                                  : 'bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/10 dark:hover:bg-white/15'
                              }`}
                            >
                              <TabFavicon url={t.url} mode={t.mode} className="w-4 h-4" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div
                      role="tablist"
                      aria-label="Browser tabs"
                      className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5"
                    >
                      {filteredRegularTabs.map(renderTabRow)}
                      {filteredRegularTabs.length === 0 && regularTabs.length > 0 && (
                        <p className="text-[11px] text-slate-400 text-center py-4">
                          No tabs match "{tabFilter}".
                        </p>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-slate-900/10 dark:border-white/10 text-[10px] text-slate-400 flex items-center justify-between px-1">
                      <span>{tabs.length} open tab{tabs.length === 1 ? '' : 's'}</span>
                      <span>Ctrl+T · Ctrl+H</span>
                    </div>
                  </div>
                )}

                {sidebarPane === 'history' && (
                  <div className="flex-1 min-h-0 flex flex-col p-2 gap-2">
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          value={historySearch}
                          onChange={(e) => setHistorySearch(e.target.value)}
                          placeholder="Search history..."
                          className="w-full rounded-lg border border-slate-300/70 dark:border-white/10 bg-white/85 dark:bg-slate-900 pl-6 pr-2 py-1 text-[11px] outline-none"
                        />
                      </div>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={() => persistHistory([])}
                          title="Clear all history"
                          aria-label="Clear all history"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
                      {groupedHistory.length === 0 ? (
                        <div className="text-center py-8 space-y-1.5 text-slate-400">
                          <Clock className="w-6 h-6 mx-auto opacity-50" />
                          <p className="text-[11px]">No browsing history yet.</p>
                        </div>
                      ) : (
                        groupedHistory.map((group) => (
                          <div key={group.label} className="space-y-1">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                              {group.label}
                            </p>
                            {group.items.map((entry) => (
                              <div
                                key={entry.id}
                                className="group flex items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-white/80 dark:hover:bg-white/10 transition text-[11px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (entry.url.startsWith('scholar://search?q=')) {
                                      const q = decodeURIComponent(entry.url.split('q=')[1] || '');
                                      void navigateTabTo(activeTab.id, q);
                                    } else {
                                      void navigateTabTo(activeTab.id, entry.url);
                                    }
                                  }}
                                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <TabFavicon
                                    url={entry.url}
                                    mode={entry.mode === 'search' ? 'search' : entry.mode}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{entry.title}</div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {formatVisitedTime(entry.visitedAt)} · {getDisplayHostname(entry.url)}
                                    </div>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openInNewTab(entry.url)}
                                  title="Open in new tab"
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-sky-500/15 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => persistHistory(history.filter((h) => h.id !== entry.id))}
                                  title="Delete entry"
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {sidebarPane === 'bookmarks' && (
                  <div className="flex-1 min-h-0 flex flex-col p-2 gap-2">
                    <input
                      value={bookmarkSearch}
                      onChange={(e) => setBookmarkSearch(e.target.value)}
                      placeholder="Filter bookmarks..."
                      className="w-full rounded-lg border border-slate-300/70 dark:border-white/10 bg-white/85 dark:bg-slate-900 px-2.5 py-1 text-[11px] outline-none"
                    />
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
                      {filteredBookmarks.map((bm) => (
                        <div
                          key={`${bm.custom ? 'c' : 'd'}-${bm.url}`}
                          className="group flex items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-white/80 dark:hover:bg-white/10 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => void navigateTabTo(activeTab.id, bm.url)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <TabFavicon url={bm.url} mode="web" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium flex items-center gap-1">
                                {bm.custom && <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400 shrink-0" />}
                                <span className="truncate">{bm.label}</span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {getDisplayHostname(bm.url)}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => openInNewTab(bm.url)}
                            title="Open in new tab"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-sky-500/15 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          {bm.custom && (
                            <button
                              type="button"
                              onClick={() => removeCustomBookmark(bm.url)}
                              title="Remove bookmark"
                              className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {sidebarPane === 'downloads' && (
                  <div className="flex-1 min-h-0 flex flex-col p-2 gap-2 text-[11px]">
                    <div className="px-2 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-[10px] text-slate-600 dark:text-slate-300 leading-snug">
                      All browser &amp; terminal downloads stay inside OS <code className="font-mono">/Downloads</code> (visible in Finder &amp; Scholar Code).
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                      {downloadsFiles.length === 0 ? (
                        <div className="py-8 text-center text-slate-400 space-y-1">
                          <Download className="w-5 h-5 mx-auto opacity-50" />
                          <p className="text-[11px]">No downloads yet</p>
                          <p className="text-[10px]">Click Download or any .exe/.zip/.rs/.pdf link</p>
                        </div>
                      ) : (
                        downloadsFiles.map((file) => {
                          const cat = classifyDownload(file.name);
                          const badgeTone =
                            cat === 'exe'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : cat === 'linux'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : cat === 'code'
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                              : cat === 'archive'
                              ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300'
                              : 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
                          const firstMeta = file.content
                            .split('\n')
                            .find((l) => l.startsWith('PE Format:') || l.startsWith('SHA-256:'));
                          return (
                            <div
                              key={file.id}
                              className="group p-2 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 space-y-1"
                            >
                              <div className="flex items-start justify-between gap-1.5">
                                <div className="min-w-0 flex items-center gap-1.5">
                                  {cat === 'exe' ? (
                                    <Cpu className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                                  )}
                                  <span className="truncate font-medium" title={file.name}>
                                    {file.name}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  title="Delete from OS /Downloads"
                                  onClick={() => {
                                    soundFx.playDockTap();
                                    updateState((prev) => ({
                                      ...prev,
                                      vfsFiles: prev.vfsFiles.map((item) =>
                                        item.id === file.id ? { ...item, trashed: true } : item,
                                      ),
                                    }));
                                  }}
                                  className="opacity-60 hover:opacity-100 p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                                <span className={`px-1.5 py-0.5 rounded font-semibold uppercase ${badgeTone}`}>
                                  {cat}
                                </span>
                                <span>{formatBytesCompact(file.sizeBytes)}</span>
                              </div>
                              {firstMeta && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono">
                                  {firstMeta}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {sidebarPane === 'shield' && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-[11px]">
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          Privacy Shield
                        </span>
                        <button
                          type="button"
                          onClick={() => updatePrefs((p) => ({ ...p, privacyShield: !p.privacyShield }))}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                            prefs.privacyShield
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {prefs.privacyShield ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Automatically strips tracking query parameters (<code className="font-mono">utm_*</code>, <code className="font-mono">fbclid</code>, <code className="font-mono">gclid</code>, <code className="font-mono">msclkid</code>) before navigation.
                      </p>
                      <p className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {prefs.trackersBlockedTotal} trackers stripped
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-3 space-y-1.5">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        Browser Core Engine
                      </p>
                      <p className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                        {engineInfo.version}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Status: <strong>{engineInfo.label}</strong>. The Rust/WASM crate lives at{' '}
                        <code className="font-mono">rust/scholar-browser-engine</code> and compiles via{' '}
                        <code className="font-mono">wasm-pack</code>. This web preview runs its identical deterministic TypeScript runtime until compiled.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-3 space-y-2">
                      <p className="font-semibold">Tab Layout</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updatePrefs((p) => ({ ...p, tabLayout: 'vertical' }))}
                          className={`py-1.5 rounded-lg text-[10px] font-medium cursor-pointer ${
                            prefs.tabLayout === 'vertical'
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-900/5 dark:bg-white/10'
                          }`}
                        >
                          Vertical
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePrefs((p) => ({ ...p, tabLayout: 'horizontal' }))}
                          className={`py-1.5 rounded-lg text-[10px] font-medium cursor-pointer ${
                            prefs.tabLayout === 'horizontal'
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-900/5 dark:bg-white/10'
                          }`}
                        >
                          Horizontal
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        )}

        {/* Main Browser Viewport */}
        <div className="flex-1 min-w-0 min-h-0 overflow-auto bg-white/60 dark:bg-slate-950/60">
          {activeTab.mode === 'home' && (
            <div className="max-w-3xl mx-auto p-6 space-y-6">
              <div className="text-center space-y-2 pt-2">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white mx-auto flex items-center justify-center shadow-lg">
                  <Compass className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold tracking-tight">Scholar Browser</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vertical tabs, local history, Privacy Shield, structured Reader View, and Google / Microsoft account sign-in.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void navigateTabTo(activeTab.id, omnibox || 'Newton laws of motion');
                }}
                className="flex gap-2"
              >
                <input
                  value={omnibox}
                  onChange={(e) => setOmnibox(e.target.value)}
                  placeholder="Search Wikipedia, arXiv, Google Scholar, MDN, or enter any URL..."
                  className="flex-1 rounded-xl border border-slate-300/70 dark:border-white/15 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 cursor-pointer shrink-0"
                >
                  Open
                </button>
              </form>

              {/* Quick Engine Chips */}
              <div className="flex flex-wrap justify-center gap-1.5">
                {SEARCH_ENGINES.map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => setSearchEngine(eng.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      searchEngine === eng.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-sky-500/15'
                    }`}
                  >
                    {eng.label}
                  </button>
                ))}
              </div>

              {/* Account Connect Strip */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/65 p-3.5 flex flex-wrap items-center justify-between gap-3">
                {authUser ? (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-bold text-xs flex items-center justify-center uppercase shrink-0">
                        {(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          Signed in as {authUser.displayName || authUser.email}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {authProviderLabel} · Data stays local on this device
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-[11px] font-medium hover:bg-rose-500/15 hover:text-rose-600 cursor-pointer"
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">Connect your Google or Microsoft account</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Sign in cleanly inside Scholar Browser — tabs & history remain private on-device.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={authBusy !== null}
                        onClick={() => void handleGoogleLogin()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 hover:border-sky-500 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <GoogleIcon className="w-3.5 h-3.5" />
                        Google
                      </button>
                      <button
                        type="button"
                        disabled={authBusy !== null}
                        onClick={() => void handleMicrosoftLogin()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 hover:border-sky-500 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <MicrosoftIcon className="w-3.5 h-3.5" />
                        Microsoft
                      </button>
                    </div>
                    {authError && (
                      <p className="w-full text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-lg px-2.5 py-1.5">
                        {authError}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Recent History */}
              {recentSites.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recently Visited
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarPane('history');
                        updatePrefs((p) => ({ ...p, tabLayout: 'vertical', sidebarCollapsed: false }));
                      }}
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      View all history
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {recentSites.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void navigateTabTo(activeTab.id, item.url)}
                        className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-2.5 text-left hover:border-sky-500 transition cursor-pointer flex items-center gap-2 min-w-0"
                      >
                        <TabFavicon url={item.url} mode={item.mode === 'search' ? 'search' : item.mode} />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold truncate">{item.title}</p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {formatVisitedTime(item.visitedAt)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Study Bookmarks */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Study Speed Dial
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {allBookmarks.slice(0, 10).map((bm) => (
                    <button
                      key={`${bm.custom ? 'c' : 'd'}-${bm.url}`}
                      type="button"
                      onClick={() => void navigateTabTo(activeTab.id, bm.url)}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-3 text-left hover:border-sky-500 transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TabFavicon url={bm.url} mode="web" className="w-4 h-4" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{bm.label}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {getDisplayHostname(bm.url)}
                          </p>
                        </div>
                      </div>
                      {bm.custom ? (
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab.mode === 'search' && (
            <div className="max-w-3xl mx-auto p-5 space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Results for <strong className="text-slate-900 dark:text-white">{activeTab.searchQuery}</strong>
              </p>
              {(activeTab.searchResults ?? []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6">
                  No web search hits found. Try a shorter query or enter a full URL.
                </p>
              ) : (
                (activeTab.searchResults ?? []).map((hit, idx) => (
                  <div
                    key={`${hit.url}-${idx}`}
                    className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-slate-900/65 p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void navigateTabTo(activeTab.id, hit.url)}
                        className="text-left text-sm font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        {hit.title}
                      </button>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 shrink-0">
                        {hit.source}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                      {hit.url}
                    </p>
                    {hit.snippet && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {hit.snippet}
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => void navigateTabTo(activeTab.id, hit.url, 'web')}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                      >
                        Open Page
                      </button>
                      <button
                        type="button"
                        onClick={() => void navigateTabTo(activeTab.id, hit.url, 'reader')}
                        className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15 cursor-pointer"
                      >
                        Reader View
                      </button>
                      <button
                        type="button"
                        onClick={() => openInNewTab(hit.url)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/15 dark:hover:bg-white/15 cursor-pointer"
                      >
                        New Tab
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab.mode === 'youtube' && ytId && (
            <div className="h-full p-4 flex flex-col gap-3">
              <div className="flex-1 min-h-[320px] rounded-2xl overflow-hidden bg-black border border-white/15">
                <iframe
                  key={`${ytId}-${activeTab.reloadNonce}`}
                  title={activeTab.title}
                  src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          )}

          {activeTab.mode === 'web' && (
            <div className="flex flex-col h-full">
              <iframe
                ref={proxyIframeRef}
                key={`${activeTab.url}-${activeTab.reloadNonce}`}
                title={activeTab.title}
                src={`/api/browser/proxy?url=${encodeURIComponent(activeTab.url)}`}
                sandbox="allow-scripts allow-forms allow-popups"
                className="w-full flex-1 border-0 bg-white"
              />
              <div className="px-3 py-1 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                <span className="truncate">
                  Safe proxy strips trackers & blocking headers. If a JavaScript-heavy site looks incomplete, switch to Reader View.
                </span>
                <button
                  type="button"
                  onClick={() => void navigateTabTo(activeTab.id, activeTab.url, 'reader', false)}
                  className="text-sky-600 dark:text-sky-400 font-medium hover:underline shrink-0 cursor-pointer"
                >
                  Open Reader View
                </button>
              </div>
            </div>
          )}

          {activeTab.mode === 'reader' && activeTab.readerData && (
            <div className={`min-h-full transition-colors ${readerThemeClass}`}>
              <article
                className={`max-w-2xl mx-auto px-6 py-8 space-y-5 leading-relaxed ${
                  prefs.readerFont === 'serif' ? 'font-serif' : 'font-sans'
                } ${readerTextSizeClass}`}
              >
                <header className="space-y-2 pb-4 border-b border-current/10">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] opacity-65 font-sans">
                    <span>{activeTab.readerData.siteName || getDisplayHostname(activeTab.readerData.url)}</span>
                    {activeTab.readerData.byline && <span>· {activeTab.readerData.byline}</span>}
                    <span>
                      · {activeTab.readerData.readingMinutes ?? estimateReadingMinutes(activeTab.readerData.text)} min read
                    </span>
                    {activeTab.readerData.wordCount ? (
                      <span>· {activeTab.readerData.wordCount.toLocaleString()} words</span>
                    ) : null}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                    {renderReaderHighlighted(activeTab.readerData.title)}
                  </h1>
                  {activeTab.readerData.description && (
                    <p className="text-sm opacity-75 leading-relaxed font-sans">
                      {renderReaderHighlighted(activeTab.readerData.description)}
                    </p>
                  )}
                  <p className="text-[11px] font-mono opacity-55 break-all">
                    {activeTab.readerData.url}
                  </p>
                </header>

                {activeTab.readerData.blocks && activeTab.readerData.blocks.length > 0 ? (
                  <div className="space-y-4">
                    {activeTab.readerData.blocks.map((block, idx) => {
                      if (block.kind === 'h1' || block.kind === 'h2') {
                        return (
                          <h2 key={idx} className="text-xl font-bold tracking-tight pt-3">
                            {renderReaderHighlighted(block.text)}
                          </h2>
                        );
                      }
                      if (block.kind === 'h3') {
                        return (
                          <h3 key={idx} className="text-lg font-semibold pt-2">
                            {renderReaderHighlighted(block.text)}
                          </h3>
                        );
                      }
                      if (block.kind === 'quote') {
                        return (
                          <blockquote
                            key={idx}
                            className="border-l-4 border-sky-500 pl-4 italic opacity-85"
                          >
                            {renderReaderHighlighted(block.text)}
                          </blockquote>
                        );
                      }
                      if (block.kind === 'code') {
                        return (
                          <pre
                            key={idx}
                            className="rounded-xl bg-slate-900 text-slate-100 p-4 overflow-x-auto text-xs font-mono leading-relaxed"
                          >
                            <code>{block.text}</code>
                          </pre>
                        );
                      }
                      if (block.kind === 'list') {
                        return (
                          <ul key={idx} className="list-disc pl-6 space-y-1.5">
                            {block.items.map((item, j) => (
                              <li key={j}>{renderReaderHighlighted(item)}</li>
                            ))}
                          </ul>
                        );
                      }
                      if (block.kind === 'image') {
                        return (
                          <figure key={idx} className="my-4 space-y-1">
                            <img
                              src={block.src}
                              alt={block.alt}
                              loading="lazy"
                              className="rounded-xl max-w-full h-auto mx-auto shadow-sm"
                            />
                            {block.alt && (
                              <figcaption className="text-center text-xs opacity-60 font-sans">
                                {block.alt}
                              </figcaption>
                            )}
                          </figure>
                        );
                      }
                      return <p key={idx}>{renderReaderHighlighted(block.text)}</p>;
                    })}
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap">{renderReaderHighlighted(activeTab.readerData.text)}</div>
                )}
              </article>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
