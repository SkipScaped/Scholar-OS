import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  FolderPlus,
  Globe,
  Home,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { getAcademicProfileSummary } from '../../utils/academicProfile';
import { runUnifiedText } from '../../utils/localLlm';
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

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  history: string[];
  historyIdx: number;
  mode: 'home' | 'search' | 'web' | 'reader' | 'youtube';
  searchQuery?: string;
  searchResults?: SearchHit[];
  readerData?: { title: string; text: string; url: string };
  reloadNonce: number;
}

interface BookmarkEntry {
  label: string;
  url: string;
  custom?: boolean;
}

type SearchEngineId = 'scholar' | 'wikipedia' | 'arxiv' | 'gscholar' | 'mdn' | 'ddg';

const SEARCH_ENGINES: Array<{ id: SearchEngineId; label: string; buildUrl?: (q: string) => string }> = [
  { id: 'scholar', label: 'Scholar Search' },
  { id: 'wikipedia', label: 'Wikipedia', buildUrl: (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` },
  { id: 'arxiv', label: 'arXiv', buildUrl: (q) => `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=all` },
  { id: 'gscholar', label: 'Google Scholar', buildUrl: (q) => `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}` },
  { id: 'mdn', label: 'MDN Docs', buildUrl: (q) => `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}` },
  { id: 'ddg', label: 'DuckDuckGo', buildUrl: (q) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}` },
];

const CUSTOM_BOOKMARKS_KEY = 'scholar_os_browser_bookmarks_v1';
const ZOOM_LEVELS = [75, 90, 100, 110, 125, 150] as const;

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
      .slice(0, 30)
      .map((b) => ({ label: b.label.slice(0, 48), url: b.url.slice(0, 500), custom: true }));
  } catch {
    return [];
  }
}

function createHomeTab(id = `tab-${Date.now()}`): BrowserTab {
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

export const BrowserApp: React.FC<BrowserAppProps> = ({
  state,
  updateState,
  externalUrlRequest,
}) => {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [createHomeTab('tab-1')]);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const [omnibox, setOmnibox] = useState(activeTab.url === 'scholar://home' ? '' : activeTab.url);
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>('scholar');
  const [zoomIdx, setZoomIdx] = useState<number>(2); // 100%
  const [customBookmarks, setCustomBookmarks] = useState<BookmarkEntry[]>(() => loadCustomBookmarks());
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [aiDigest, setAiDigest] = useState<string | null>(null);
  const [aiDigestEngine, setAiDigestEngine] = useState<string | null>(null);
  const proxyIframeRef = useRef<HTMLIFrameElement | null>(null);

  const zoomPercent = ZOOM_LEVELS[zoomIdx] ?? 100;
  const allBookmarks = [...customBookmarks, ...BOOKMARKS];
  const isCurrentBookmarked =
    activeTab.url.startsWith('http') &&
    allBookmarks.some((b) => b.url === activeTab.url);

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

  const toggleCurrentBookmark = () => {
    if (!activeTab.url.startsWith('http')) return;
    soundFx.playDockTap();
    const existsCustom = customBookmarks.some((b) => b.url === activeTab.url);
    if (existsCustom) {
      persistCustomBookmarks(customBookmarks.filter((b) => b.url !== activeTab.url));
      setNotice('Removed bookmark.');
      return;
    }
    const label = (activeTab.readerData?.title || activeTab.title || activeTab.url).slice(0, 48);
    persistCustomBookmarks([{ label, url: activeTab.url, custom: true }, ...customBookmarks].slice(0, 30));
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
    setOmnibox(activeTab.mode === 'home' ? '' : activeTab.mode === 'search' ? activeTab.searchQuery || '' : activeTab.url);
  }, [activeTab.id, activeTab.url, activeTab.mode, activeTab.searchQuery]);

  const patchTab = useCallback((tabId: string, updater: (t: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const navigateTabTo = useCallback(
    async (tabId: string, rawInput: string, preferMode?: 'web' | 'reader', pushHistory = true) => {
      setNotice(null);
      setAiDigest(null);

      if (rawInput === 'scholar://home') {
        patchTab(tabId, (t) => ({
          ...t,
          title: 'Scholar Start',
          url: 'scholar://home',
          mode: 'home',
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
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), engineUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
            reloadNonce: t.reloadNonce + 1,
          }));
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
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), searchUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
          }));
          soundFx.playDockTap();
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Search failed offline');
        } finally {
          setBusy(false);
        }
        return;
      }

      const targetUrl = parsed.url;
      const ytId = parseYouTubeVideoId(targetUrl);
      if (ytId && preferMode !== 'reader') {
        patchTab(tabId, (t) => ({
          ...t,
          title: `YouTube (${ytId})`,
          url: targetUrl,
          mode: 'youtube',
          history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), targetUrl] : t.history,
          historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
        }));
        soundFx.playSuccess();
        return;
      }

      let label = targetUrl;
      try {
        label = new URL(targetUrl).hostname.replace(/^www\./, '');
      } catch {
        // keep raw url
      }

      if (preferMode === 'reader') {
        setBusy(true);
        try {
          const res = await fetch('/api/browser/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl }),
          });
          const data = (await res.json()) as { title?: string; text?: string; url?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Reader extract failed');
          patchTab(tabId, (t) => ({
            ...t,
            title: data.title || label,
            url: data.url || targetUrl,
            mode: 'reader',
            readerData: {
              title: data.title || label,
              text: data.text || '',
              url: data.url || targetUrl,
            },
            history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), targetUrl] : t.history,
            historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
          }));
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
        history: pushHistory ? [...t.history.slice(0, t.historyIdx + 1), targetUrl] : t.history,
        historyIdx: pushHistory ? t.historyIdx + 1 : t.historyIdx,
        reloadNonce: t.reloadNonce + 1,
      }));
      soundFx.playDockTap();
    },
    [patchTab, searchEngine],
  );

  // Open URLs clicked inside File Explorer (.url bookmarks)
  useEffect(() => {
    if (externalUrlRequest?.url) {
      void navigateTabTo(activeTab.id, externalUrlRequest.url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalUrlRequest?.nonce]);

  // Listen for link clicks inside the sandboxed browser proxy iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin && event.origin !== 'null') return;
      if (proxyIframeRef.current && event.source !== proxyIframeRef.current.contentWindow) return;
      if (event.data && typeof event.data === 'object' && event.data.type === 'scholar-browser-navigate') {
        const nextUrl = String(event.data.url || '');
        if (nextUrl.startsWith('http://') || nextUrl.startsWith('https://')) {
          void navigateTabTo(activeTab.id, nextUrl);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeTab.id, navigateTabTo]);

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

  const addTab = () => {
    soundFx.playDockTap();
    const next = createHomeTab();
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
  };

  const closeTab = (id: string) => {
    soundFx.playDockTap();
    setTabs((prev) => {
      if (prev.length === 1) {
        const fresh = createHomeTab('tab-1');
        setActiveTabId(fresh.id);
        return [fresh];
      }
      const nextList = prev.filter((t) => t.id !== id);
      if (activeTabId === id) {
        setActiveTabId(nextList[nextList.length - 1].id);
      }
      return nextList;
    });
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

  return (
    <div className="h-full flex flex-col text-slate-900 dark:text-slate-100">
      {/* Browser Tabs */}
      <div
        role="tablist"
        aria-label="Browser tabs"
        className="flex items-center gap-1 px-3 pt-2 pb-1.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/5 dark:bg-slate-950/35 overflow-x-auto"
      >
        {tabs.map((t) => (
          <div
            key={t.id}
            className={`group flex items-center rounded-xl text-xs max-w-[200px] transition shrink-0 ${
              t.id === activeTab.id
                ? 'bg-white dark:bg-slate-800 font-semibold shadow-sm'
                : 'hover:bg-white/40 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={t.id === activeTab.id}
              onClick={() => setActiveTabId(t.id)}
              className="flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 min-w-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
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
          onClick={addTab}
          aria-label="New browser tab"
          className="p-1.5 rounded-lg hover:bg-white/40 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Navigation & Omnibox Bar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-slate-900/40 text-xs">
        <div className="flex items-center gap-1">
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
          className="rounded-xl border border-slate-300/70 dark:border-white/15 bg-white/85 dark:bg-slate-950/65 px-2 py-1.5 text-[11px] font-medium outline-none cursor-pointer"
        >
          {SEARCH_ENGINES.map((eng) => (
            <option key={eng.id} value={eng.id}>
              {eng.label}
            </option>
          ))}
        </select>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void navigateTabTo(activeTab.id, omnibox);
          }}
          className="flex-1 min-w-[190px] flex items-center gap-2 rounded-xl border border-slate-300/70 dark:border-white/15 bg-white/85 dark:bg-slate-950/65 px-3 py-1.5"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            value={omnibox}
            onChange={(e) => setOmnibox(e.target.value)}
            placeholder="Enter URL (arxiv.org, wikipedia.org) or search any study topic..."
            aria-label="Browser address and search bar"
            className="flex-1 bg-transparent outline-none text-xs"
          />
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
            className="px-2.5 py-0.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
          >
            Go
          </button>
        </form>

        <div className="flex items-center gap-0.5 rounded-lg border border-slate-300/60 dark:border-white/15 bg-white/60 dark:bg-slate-950/40 px-1 py-0.5 text-[11px]">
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

        <div className="flex items-center gap-1.5">
          {activeTab.url.startsWith('http') && (
            <>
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
                className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                  activeTab.mode === 'reader'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15'
                }`}
              >
                {activeTab.mode === 'reader' ? 'Web View' : 'Reader View'}
              </button>
              <button
                type="button"
                onClick={() => void savePageToFinder(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Save File
              </button>
              <button
                type="button"
                onClick={() => void savePageToFinder(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                + Note
              </button>
              <button
                type="button"
                onClick={() => void handleSummarizePage()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Digest
              </button>
              <a
                href={activeTab.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Open original page in external tab"
                className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          )}
        </div>
      </div>

      {/* Bookmarks Strip */}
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

      {(notice || aiDigest) && (
        <div className="px-4 py-2 border-b border-slate-900/10 dark:border-white/10 bg-sky-500/10 text-xs space-y-2">
          {notice && <p className="font-medium text-sky-700 dark:text-sky-300">{notice}</p>}
          {aiDigest && (
            <div className="rounded-xl bg-slate-950/80 text-slate-100 p-3 space-y-1 max-h-40 overflow-auto">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-300">
                  AI Study Digest{aiDigestEngine ? ` · ${aiDigestEngine}` : ''}
                </span>
                <button type="button" onClick={() => { setAiDigest(null); setAiDigestEngine(null); }} className="text-xs underline cursor-pointer">
                  Dismiss
                </button>
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">{aiDigest}</div>
            </div>
          )}
        </div>
      )}

      {/* Main Browser Viewport */}
      <div className="flex-1 min-h-0 overflow-auto bg-white/60 dark:bg-slate-950/60">
        {activeTab.mode === 'home' && (
          <div className="max-w-3xl mx-auto p-6 space-y-6">
            <div className="text-center space-y-2 pt-2">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-white mx-auto flex items-center justify-center shadow-lg">
                <Compass className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold tracking-tight">Scholar Built-in Web Browser</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Browse study references via safe frame proxy or Reader View, search the web, watch YouTube embeds, and clip articles directly into Finder & Notes Vault.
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
                className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 cursor-pointer"
              >
                Search / Open
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BOOKMARKS.map((bm) => (
                <button
                  key={bm.url}
                  type="button"
                  onClick={() => void navigateTabTo(activeTab.id, bm.url)}
                  className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-3.5 text-left hover:border-sky-500 transition cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{bm.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{bm.url}</p>
                  </div>
                  <BookOpen className="w-4 h-4 text-sky-500 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab.mode === 'search' && (
          <div className="max-w-3xl mx-auto p-5 space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Results for <strong className="text-slate-900 dark:text-white">{activeTab.searchQuery}</strong>
            </p>
            {(activeTab.searchResults ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6">No web search hits found. Try a shorter STEM query or enter a full URL.</p>
            ) : (
              (activeTab.searchResults ?? []).map((hit, idx) => (
                <div
                  key={`${hit.url}-${idx}`}
                  className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/65 p-4 space-y-1.5"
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
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">{hit.url}</p>
                  {hit.snippet && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{hit.snippet}</p>
                  )}
                  <div className="pt-1 flex gap-2 text-[11px]">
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
                Some sites block embedded frames. If a page looks blank, switch to Reader View or open externally.
              </span>
              <button
                type="button"
                onClick={() => void navigateTabTo(activeTab.id, activeTab.url, 'reader', false)}
                className="text-sky-600 dark:text-sky-400 font-medium hover:underline shrink-0 cursor-pointer"
              >
                Try Reader View
              </button>
            </div>
          </div>
        )}

        {activeTab.mode === 'reader' && activeTab.readerData && (
          <article
            className={`max-w-3xl mx-auto p-6 space-y-4 ${
              zoomPercent === 75
                ? 'text-xs'
                : zoomPercent === 90
                ? 'text-[13px]'
                : zoomPercent === 110
                ? 'text-[15px]'
                : zoomPercent === 125
                ? 'text-base'
                : zoomPercent === 150
                ? 'text-lg'
                : 'text-sm'
            }`}
          >
            <h1 className="text-xl font-bold tracking-tight">{activeTab.readerData.title}</h1>
            <p className="text-xs font-mono text-sky-600 dark:text-sky-400 break-all">
              {activeTab.readerData.url}
            </p>
            <div className="whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
              {activeTab.readerData.text}
            </div>
          </article>
        )}
      </div>
    </div>
  );
};
