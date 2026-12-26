import React, { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  BookOpen,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Compass,
  Copy,
  Database,
  ExternalLink,
  FileSearch,
  HeartPulse,
  Home,
  Layout,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  RotateCw,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DATASET_BOARDS,
  SCHOLAR_FINE_TUNE_DATASET,
  type DatasetBoardId,
} from '../../data/aiFineTuneDataset';
import {
  buildPastPaperSearchUrl,
  OLEVEL_SUBJECT_SHORTCUTS,
  PAKISTAN_BOARDS,
  PAST_PAPER_SOURCES,
  VU_COURSES,
} from '../../data/pastPapersCatalog';
import { runUnifiedText } from '../../utils/localLlm';
import { soundFx } from '../../utils/soundFx';
import type { ExperienceMode, ScholarState } from '../../utils/storage';
import {
  LMS_STORAGE_KEY,
  loadClasses,
  loadMarketListings,
  MARKET_STORAGE_KEY,
  type LmsClass,
  type MarketListing,
} from '../apps/lms/lmsTypes';
import { ClassChatPanel } from '../apps/lms/ClassChatPanel';
import { CampusMarketPanel } from '../apps/lms/CampusMarketPanel';
import { LmsScheduleResourcesPanel } from '../apps/lms/LmsScheduleResourcesPanel';
import { PWAInstallButton } from '../PWAInstallButton';

type PocketTab = 'today' | 'papers' | 'ai' | 'campus' | 'more';
type CampusSection = 'chat' | 'market' | 'schedule';

interface PocketChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const BOARD_STORAGE_KEY = 'scholar_pocket_board_v1';
const SAVED_PAPERS_KEY = 'scholar_os_saved_past_papers_v1';

interface SavedPaper {
  id: string;
  label: string;
  url: string;
  tag: string;
}

function loadSavedPapers(): SavedPaper[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PAPERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPreferredBoard(): DatasetBoardId {
  try {
    const raw = window.localStorage.getItem(BOARD_STORAGE_KEY) as DatasetBoardId | null;
    if (raw && DATASET_BOARDS.some((b) => b.id === raw)) return raw;
  } catch {
    // ignore
  }
  return 'o-level';
}

function MiniRing({ pct, colorClass }: { pct: number; colorClass: string }) {
  const clamped = Math.max(4, Math.min(100, pct));
  const r = 14;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-border" />
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className={colorClass}
      />
    </svg>
  );
}

interface ScholarPocketAppProps {
  state: ScholarState;
  isOnline: boolean;
  user: User | null;
  activeSubAppId: string | null;
  activeSubAppTitle: string | null;
  onOpenSubApp: (appId: string) => void;
  onCloseSubApp: () => void;
  onSetExperienceMode: (mode: ExperienceMode) => void;
  onToggleDarkMode: () => void;
  onOpenAuthModal: () => void;
  onOpenLanding: () => void;
  renderAppBody: (appId: string) => React.ReactNode;
}

export const ScholarPocketApp: React.FC<ScholarPocketAppProps> = ({
  state,
  isOnline,
  user,
  activeSubAppId,
  activeSubAppTitle,
  onOpenSubApp,
  onCloseSubApp,
  onSetExperienceMode,
  onToggleDarkMode,
  onOpenAuthModal,
  onOpenLanding,
  renderAppBody,
}) => {
  const [tab, setTab] = useState<PocketTab>('today');
  const [board, setBoard] = useState<DatasetBoardId>(loadPreferredBoard);
  const [savedPapers, setSavedPapers] = useState<SavedPaper[]>(loadSavedPapers);

  // Flashcard preview on Today
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Papers tab state
  const [paperQuery, setPaperQuery] = useState('');
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderYear, setFinderYear] = useState('2024');
  const [finderSubject, setFinderSubject] = useState('');
  const [finderType, setFinderType] = useState('mark scheme');

  // AI Tutor chat state
  const [aiMessages, setAiMessages] = useState<PocketChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Salam! I am Scholar Pocket AI. Pick your board above or ask any question from O Level, Matric, FSc, ICom, VU, A Level, IAL, IGCSE, or Edexcel.',
    },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiCopiedId, setAiCopiedId] = useState<string | null>(null);
  const aiEndRef = useRef<HTMLDivElement>(null);

  // Campus LMS / Chat / Market state synced with Teacher LMS localStorage
  const [campusSection, setCampusSection] = useState<CampusSection>('chat');
  const [scheduleMode, setScheduleMode] = useState<'schedule' | 'resources'>('schedule');
  const [classes, setClasses] = useState<LmsClass[]>(loadClasses);
  const [marketListings, setMarketListings] = useState<MarketListing[]>(loadMarketListings);
  const [viewerRole, setViewerRole] = useState<'student' | 'teacher'>('student');

  const activeBoardMeta = useMemo(
    () => DATASET_BOARDS.find((b) => b.id === board) ?? DATASET_BOARDS[0],
    [board],
  );

  const selectBoard = (next: DatasetBoardId) => {
    soundFx.playDockTap();
    setBoard(next);
    setCardIdx(0);
    setCardFlipped(false);
    try {
      window.localStorage.setItem(BOARD_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const boardExamples = useMemo(
    () => SCHOLAR_FINE_TUNE_DATASET.filter((e) => e.board === board),
    [board],
  );
  const dailyExample = boardExamples[cardIdx % Math.max(1, boardExamples.length)] ?? SCHOLAR_FINE_TUNE_DATASET[0];

  const toggleSavePaper = (entry: SavedPaper) => {
    soundFx.playDockTap();
    const exists = savedPapers.some((s) => s.url === entry.url);
    const next = exists
      ? savedPapers.filter((s) => s.url !== entry.url)
      : [entry, ...savedPapers];
    setSavedPapers(next);
    try {
      window.localStorage.setItem(SAVED_PAPERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const savedUrls = useMemo(() => new Set(savedPapers.map((s) => s.url)), [savedPapers]);

  const filteredShortcuts = useMemo(() => {
    const q = paperQuery.trim().toLowerCase();
    const levelMap: Record<DatasetBoardId, string[]> = {
      'o-level': ['O Level'],
      matric: ['Matric', 'SSC'],
      fsc: ['FSc'],
      icom: ['ICom'],
      'pak-uni': ['VU'],
      'as-a-level': ['A Level'],
      ial: ['IAL'],
      igcse: ['IGCSE'],
      edexcel: ['Edexcel'],
    };
    const levels = levelMap[board] || [];
    const base =
      board === 'pak-uni'
        ? VU_COURSES.slice(0, 20).map((c) => ({
            code: c.code,
            name: c.name,
            level: 'VU',
            links: [
              {
                label: 'Midterm',
                url: `https://www.google.com/search?q=${encodeURIComponent(`VU ${c.code} midterm past papers moaaz waqar filetype:pdf`)}`,
              },
              {
                label: 'Finalterm',
                url: `https://www.google.com/search?q=${encodeURIComponent(`VU ${c.code} finalterm past papers filetype:pdf`)}`,
              },
            ],
          }))
        : OLEVEL_SUBJECT_SHORTCUTS.filter((s) =>
            q ? true : levels.some((lvl) => s.level.toLowerCase().includes(lvl.toLowerCase())),
          );

    const list = base.filter((s) => {
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.level.toLowerCase().includes(q)
      );
    });
    return list;
  }, [board, paperQuery]);

  const filteredSources = useMemo(() => {
    const q = paperQuery.trim().toLowerCase();
    const catMap: Record<DatasetBoardId, string[]> = {
      'o-level': ['olevel'],
      matric: ['matric'],
      fsc: ['matric', 'entry-tests'],
      icom: ['matric'],
      'pak-uni': ['vu', 'pak-univ', 'entry-tests'],
      'as-a-level': ['olevel'],
      ial: ['olevel'],
      igcse: ['olevel'],
      edexcel: ['olevel'],
    };
    const allowedCats = catMap[board];
    return PAST_PAPER_SOURCES.filter((s) => {
      if (!q && !allowedCats.includes(s.category)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.boardsOrScopes.some((b) => b.toLowerCase().includes(q))
      );
    }).slice(0, 12);
  }, [board, paperQuery]);

  const updateClasses = (updater: (prev: LmsClass[]) => LmsClass[]) => {
    setClasses((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(LMS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const updateMarket = (updater: (prev: MarketListing[]) => MarketListing[]) => {
    setMarketListings((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeClass = classes[0];

  const handleSendAi = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? aiInput).trim();
    if (!prompt || aiBusy) return;
    soundFx.playDockTap();
    setAiInput('');
    const userMsg: PocketChatMsg = { id: `u-${Date.now()}`, role: 'user', text: prompt };
    setAiMessages((prev) => [...prev, userMsg]);
    setAiBusy(true);
    setTimeout(() => aiEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    try {
      const res = await runUnifiedText({
        state,
        systemInstruction: `You are Scholar Pocket AI tutoring a ${activeBoardMeta.label} (${activeBoardMeta.authority}) student on mobile. Keep answers crystal-clear, concise, step-by-step, and mark-scheme accurate.`,
        prompt,
        maxNewTokens: 450,
      });
      setAiMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: res.text },
      ]);
    } catch {
      const fallbackExample =
        SCHOLAR_FINE_TUNE_DATASET.find(
          (ex) =>
            ex.board === board &&
            prompt.toLowerCase().split(/\s+/).some((w) => w.length > 3 && (ex.instruction + ex.subject).toLowerCase().includes(w)),
        ) ?? dailyExample;
      setAiMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: isOnline
            ? `AI server is currently busy. Here is a verified ${fallbackExample.boardLabel} (${fallbackExample.code}) worked example instead:\n\nQ: ${fallbackExample.instruction}\n\n${fallbackExample.response}`
            : `Offline mode active. Saved ${fallbackExample.boardLabel} (${fallbackExample.code}) reference:\n\nQ: ${fallbackExample.instruction}\n\n${fallbackExample.response}`,
        },
      ]);
    } finally {
      setAiBusy(false);
      setTimeout(() => aiEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  const quickPrompts = [
    `Give 1 ${activeBoardMeta.shortLabel} numerical with solution`,
    `Explain a high-yield ${activeBoardMeta.shortLabel} topic`,
    `List 3 mark-scheme tips for ${activeBoardMeta.shortLabel}`,
    `Write 3 quick MCQs for ${activeBoardMeta.shortLabel}`,
  ];

  const handleOpenExternal = (url: string) => {
    soundFx.playDockTap();
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const tabTitle: Record<PocketTab, string> = {
    today: 'Scholar Pocket',
    papers: 'Past Papers',
    ai: 'Pocket AI Tutor',
    campus: 'Campus & Chat',
    more: 'More Tools',
  };

  const displayName =
    user?.displayName ||
    (state.lockSecurity.displayName && state.lockSecurity.displayName !== 'Scholar'
      ? state.lockSecurity.displayName
      : 'Student');

  return (
    <div className="relative flex flex-col h-[100dvh] w-full max-w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none">
      {/* Compact Sticky Mobile Top App Bar (52px) */}
      <header className="no-print sticky top-0 z-30 h-[52px] shrink-0 px-3 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          {activeSubAppId ? (
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                onCloseSubApp();
              }}
              aria-label="Back to Scholar Pocket"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : null}
          <h1 className="text-base font-bold tracking-tight truncate">
            {activeSubAppId ? activeSubAppTitle || 'Tool' : tabTitle[tab]}
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              onToggleDarkMode();
            }}
            aria-label={state.darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {state.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              onSetExperienceMode('os');
            }}
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Desktop OS
          </button>
        </div>
      </header>

      {/* Main Scrollable Area */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeSubAppId ? (
          <div className="h-full w-full overflow-y-auto overflow-x-hidden pb-20 select-text">
            {renderAppBody(activeSubAppId)}
          </div>
        ) : (
          <div
            className={
              tab === 'ai'
                ? 'h-full w-full overflow-hidden pb-16 select-text'
                : 'h-full w-full overflow-y-auto overflow-x-hidden pb-20 select-text'
            }
          >
            {/* ================= TAB 1: TODAY ================= */}
            {tab === 'today' && (
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-5">
                <section className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeBoardMeta.authority} · {isOnline ? 'Online' : 'Offline ready'}
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                    Ready to study, {displayName}
                  </h2>
                </section>

                {/* Horizontal Board Selector Strip (All 9 Boards) */}
                <section className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
                  {DATASET_BOARDS.map((b) => {
                    const active = board === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => selectBoard(b.id)}
                        className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {b.shortLabel}
                      </button>
                    );
                  })}
                </section>

                {/* 2-Column Stat Summary Cards with Micro SVG Progress Rings */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Saved Papers</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{savedPapers.length}</p>
                    </div>
                    <MiniRing pct={savedPapers.length * 15} colorClass="text-sky-600 dark:text-sky-400" />
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Notes Vault</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{state.notes.length}</p>
                    </div>
                    <MiniRing pct={Math.min(100, state.notes.length * 12)} colorClass="text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Flashcards</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{state.flashcards.length}</p>
                    </div>
                    <MiniRing pct={Math.min(100, state.flashcards.length * 10)} colorClass="text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">AI Examples</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{SCHOLAR_FINE_TUNE_DATASET.length}</p>
                    </div>
                    <MiniRing pct={82} colorClass="text-indigo-600 dark:text-indigo-400" />
                  </div>
                </section>

                {/* Daily Mark-Scheme Flashcard */}
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {dailyExample.boardLabel} · {dailyExample.subject} · {dailyExample.code}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        setCardIdx((i) => i + 1);
                        setCardFlipped(false);
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Next
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setCardFlipped((f) => !f);
                    }}
                    className="w-full text-left space-y-2 cursor-pointer"
                  >
                    <p className="text-sm sm:text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {cardFlipped ? 'Worked Mark-Scheme Solution' : dailyExample.instruction}
                    </p>
                    {cardFlipped ? (
                      <pre className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-3.5 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed text-slate-800 dark:text-slate-100">
                        {dailyExample.response}
                      </pre>
                    ) : (
                      <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                        Tap to reveal worked solution
                      </p>
                    )}
                  </button>
                </section>

                {/* Quick Action Tap List Rows */}
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    { label: 'Browse Past Papers', sub: 'O Level, Matric, FSc, ICom, VU, IAL, Edexcel', icon: FileSearch, tint: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300', action: () => setTab('papers') },
                    { label: 'Ask Pocket AI Tutor', sub: `Tuned for ${activeBoardMeta.label} mark schemes`, icon: Sparkles, tint: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300', action: () => setTab('ai') },
                    { label: 'AI Datasets & Fine-Tune', sub: 'Download ChatML JSONL & Kaggle QLoRA notebook', icon: Database, tint: 'bg-amber-500/12 text-amber-700 dark:text-amber-300', action: () => onOpenSubApp('ai-datasets') },
                    { label: 'Class Chat & Books Market', sub: 'Teacher-monitored chat & swap stationery/books', icon: ShoppingBag, tint: 'bg-sky-500/12 text-sky-700 dark:text-sky-300', action: () => setTab('campus') },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          soundFx.playDockTap();
                          item.action();
                        }}
                        className="w-full min-h-[64px] px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 active:scale-[0.99] transition cursor-pointer"
                      >
                        <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${item.tint}`}>
                          <Icon className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">{item.label}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.sub}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </section>

                {/* Recent Notes */}
                {state.notes.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-sm font-bold">Recent Notes</h3>
                      <button
                        type="button"
                        onClick={() => onOpenSubApp('notes')}
                        className="text-xs font-semibold text-sky-600 dark:text-sky-400 cursor-pointer"
                      >
                        Open Vault
                      </button>
                    </div>
                    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {state.notes.slice(0, 3).map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => onOpenSubApp('notes')}
                          className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{note.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {note.subject} · {note.updatedAt}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ================= TAB 2: PAPERS ================= */}
            {tab === 'papers' && (
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={paperQuery}
                      onChange={(e) => setPaperQuery(e.target.value)}
                      placeholder="Search code: 5054, WPH11, 4MA1, CS201, FBISE..."
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setFinderOpen(true);
                    }}
                    className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    PDF Finder
                  </button>
                </div>

                {/* All 9 Board Filter Strip */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
                  {DATASET_BOARDS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => selectBoard(b.id)}
                      className={`shrink-0 min-h-[38px] px-3.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        board === b.id
                          ? 'bg-sky-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {b.shortLabel}
                    </button>
                  ))}
                </div>

                {/* Subject Quick Links */}
                <section className="space-y-2">
                  <h2 className="text-sm font-bold px-1">
                    {activeBoardMeta.label} subject papers ({filteredShortcuts.length})
                  </h2>
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredShortcuts.slice(0, 18).map((s) => (
                      <div key={`${s.code}-${s.level}`} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{s.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {s.code} · {s.level}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {s.links.map((lk) => (
                            <button
                              key={lk.label}
                              type="button"
                              onClick={() => handleOpenExternal(lk.url)}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium cursor-pointer"
                            >
                              {lk.label}
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Matric / FSc / ICom Pakistani Boards Shortcut */}
                {(board === 'matric' || board === 'fsc' || board === 'icom') && (
                  <section className="space-y-2">
                    <h2 className="text-sm font-bold px-1">Pakistani BISE &amp; FBISE boards ({PAKISTAN_BOARDS.length})</h2>
                    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {PAKISTAN_BOARDS.slice(0, 12).map((b) => (
                        <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{b.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{b.region}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenExternal(b.officialUrl)}
                            className="min-h-[38px] px-3 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shrink-0 cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Portals */}
                <section className="space-y-2">
                  <h2 className="text-sm font-bold px-1">Verified archives ({filteredSources.length})</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredSources.map((src) => {
                      const saved = savedUrls.has(src.url);
                      return (
                        <article
                          key={src.id}
                          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold truncate">{src.name}</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{src.badge}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                toggleSavePaper({ id: src.id, label: src.name, url: src.url, tag: src.badge })
                              }
                              aria-label={saved ? 'Remove bookmark' : 'Save archive'}
                              className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl cursor-pointer"
                            >
                              <Bookmark
                                className={`w-4 h-4 ${saved ? 'fill-sky-600 text-sky-600' : 'text-slate-400'}`}
                              />
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {src.description}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenExternal(src.url)}
                            className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            Open Archive
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* ================= TAB 3: POCKET AI TUTOR ================= */}
            {tab === 'ai' && (
              <div className="flex flex-col h-full max-w-4xl mx-auto">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Board: <strong className="text-slate-900 dark:text-white">{activeBoardMeta.label}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setAiMessages([
                        {
                          id: `w-${Date.now()}`,
                          role: 'assistant',
                          text: `Cleared! Ask any ${activeBoardMeta.label} question.`,
                        },
                      ])
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-xs font-medium text-slate-500 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                  {aiMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                          msg.role === 'user'
                            ? 'bg-slate-900 text-white dark:bg-sky-600'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {msg.text}
                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(msg.text);
                              setAiCopiedId(msg.id);
                              setTimeout(() => setAiCopiedId(null), 1500);
                            }}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer"
                          >
                            {aiCopiedId === msg.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            {aiCopiedId === msg.id ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {aiBusy && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 px-1">
                      Thinking through the mark scheme...
                    </div>
                  )}
                  <div ref={aiEndRef} />
                </div>

                <div className="px-4 pt-2 pb-3 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 space-y-2 shrink-0">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {quickPrompts.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void handleSendAi(p)}
                        className="shrink-0 min-h-[34px] px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendAi();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      value={aiInput}
                      onChange={(e) => setAiInput(e.target.value)}
                      placeholder={`Ask ${activeBoardMeta.shortLabel} question...`}
                      className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 text-sm outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                    <button
                      type="submit"
                      disabled={aiBusy || !aiInput.trim()}
                      aria-label="Send message"
                      className="min-h-[46px] min-w-[46px] rounded-2xl bg-sky-600 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* ================= TAB 4: CAMPUS & CHAT ================= */}
            {tab === 'campus' && activeClass && (
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 flex-1 min-w-[240px]">
                    {(
                      [
                        { id: 'chat', label: 'Class Chat' },
                        { id: 'market', label: 'Books' },
                        { id: 'schedule', label: 'Schedule' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setCampusSection(s.id)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          campusSection === s.id
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewerRole((r) => (r === 'student' ? 'teacher' : 'student'))}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Role: {viewerRole === 'student' ? 'Student' : 'Teacher'}
                  </button>
                </div>

                {campusSection === 'chat' && (
                  <ClassChatPanel
                    activeClass={activeClass}
                    viewerRole={viewerRole}
                    activeStudent={activeClass.students[0] ?? null}
                    onUpdateClass={(updater) =>
                      updateClasses((prev) =>
                        prev.map((c) => (c.id === activeClass.id ? updater(c) : c)),
                      )
                    }
                  />
                )}

                {campusSection === 'market' && (
                  <CampusMarketPanel
                    listings={marketListings}
                    onSaveListings={(next) => updateMarket(() => next)}
                    activeClass={activeClass}
                    viewerRole={viewerRole}
                    activeStudent={activeClass.students[0] ?? null}
                    onInquiryToChat={(listing) => {
                      const activeStudent = activeClass.students[0] ?? null;
                      updateClasses((prev) =>
                        prev.map((c) =>
                          c.id === activeClass.id
                            ? {
                                ...c,
                                chatMessages: [
                                  ...c.chatMessages,
                                  {
                                    id: `msg-${Date.now()}`,
                                    senderId: viewerRole === 'teacher' ? 'teacher' : activeStudent?.id || 'student',
                                    senderName: viewerRole === 'teacher' ? 'Teacher (Moderator)' : activeStudent?.name || displayName,
                                    senderRole: viewerRole,
                                    text: `Hi ${listing.sellerName}, is "${listing.title}" (${listing.pricePkr === 0 ? 'Free' : `PKR ${listing.pricePkr}`}) still available?`,
                                    createdAt: new Date().toISOString(),
                                    status: 'approved',
                                    likes: [],
                                  },
                                ],
                              }
                            : c,
                        ),
                      );
                      setCampusSection('chat');
                    }}
                  />
                )}

                {campusSection === 'schedule' && (
                  <div className="space-y-3">
                    <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1 gap-1">
                      <button
                        type="button"
                        onClick={() => setScheduleMode('schedule')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          scheduleMode === 'schedule'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Timetable &amp; Polls
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleMode('resources')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          scheduleMode === 'resources'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Resources
                      </button>
                    </div>
                    <LmsScheduleResourcesPanel
                      mode={scheduleMode}
                      activeClass={activeClass}
                      viewerRole={viewerRole}
                      activeStudent={activeClass.students[0] ?? null}
                      onUpdateClass={(updater) =>
                        updateClasses((prev) =>
                          prev.map((c) => (c.id === activeClass.id ? updater(c) : c)),
                        )
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 5: MORE TOOLS ================= */}
            {tab === 'more' && (
              <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-5">
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    { id: 'ai-datasets', label: 'AI Datasets & Fine-Tune', sub: 'All 9 boards JSONL + Kaggle notebook', icon: Database },
                    { id: 'notes', label: 'Notes Vault', sub: 'Markdown notes & cheat sheets', icon: BookOpen },
                    { id: 'workbook', label: 'Workbook & Mistakes', sub: 'Mistake log & flashcards', icon: CalendarClock },
                    { id: 'study-maxer', label: 'Study-Maxer & Timer', sub: 'Pomodoro & exam calendar', icon: Timer },
                    { id: 'health', label: 'Health & Study Wellness', sub: 'Hydration, breaks & sleep', icon: HeartPulse },
                    { id: 'compass', label: 'Compass & Bearings', sub: 'Quick geometry reference', icon: Compass },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenSubApp(item.id)}
                        className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                      >
                        <Icon className="w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">{item.label}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.sub}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </section>

                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  <button
                    type="button"
                    onClick={() => onSetExperienceMode('os')}
                    className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Monitor className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                    <span className="text-sm font-medium flex-1">Switch to Full Desktop OS</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetExperienceMode('desktop')}
                    className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Layout className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                    <span className="text-sm font-medium flex-1">Switch to Desktop App Rail</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Cloud className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                    <span className="text-sm font-medium flex-1">{user ? `Account (${user.email})` : 'Sign In / Sync'}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLanding}
                    className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-sm font-medium flex-1">Free Access &amp; App Tour</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Fixed Bottom Tab Bar (64px + safe-area) */}
      <nav
        aria-label="Scholar Pocket navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 h-16 pb-[env(safe-area-inset-bottom)] border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'today', label: 'Today', icon: Home },
            { id: 'papers', label: 'Papers', icon: FileSearch },
            { id: 'ai', label: 'AI Tutor', icon: Sparkles },
            { id: 'campus', label: 'Campus', icon: MessageSquare },
            { id: 'more', label: 'More', icon: Menu },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = !activeSubAppId && tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                onCloseSubApp();
                setTab(item.id);
              }}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-1 cursor-pointer transition ${
                active
                  ? 'text-sky-600 dark:text-sky-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-none tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* PDF Finder Bottom Sheet */}
      <AnimatePresence>
        {finderOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFinderOpen(false)}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
            >
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Instant PDF Paper Finder</h3>
                <button
                  type="button"
                  onClick={() => setFinderOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl cursor-pointer"
                  aria-label="Close finder"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Board: {activeBoardMeta.label} ({activeBoardMeta.authority})
                </p>
                <input
                  value={finderSubject}
                  onChange={(e) => setFinderSubject(e.target.value)}
                  placeholder="Subject or code (e.g. 5054, WPH11, Accounting, CS301)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={finderYear}
                    onChange={(e) => setFinderYear(e.target.value)}
                    placeholder="Year (2024)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm outline-none"
                  />
                  <select
                    value={finderType}
                    onChange={(e) => setFinderType(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm outline-none"
                  >
                    <option value="mark scheme">Mark Scheme</option>
                    <option value="solved">Solved Paper</option>
                    <option value="topical">Topical Pack</option>
                    <option value="midterm">Midterm</option>
                    <option value="finalterm">Finalterm</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const url = buildPastPaperSearchUrl({
                      boardOrUniv: activeBoardMeta.label,
                      subject: finderSubject,
                      year: finderYear,
                      paperType: finderType,
                      pdfOnly: true,
                    });
                    setFinderOpen(false);
                    handleOpenExternal(url);
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  Find Direct PDFs
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
