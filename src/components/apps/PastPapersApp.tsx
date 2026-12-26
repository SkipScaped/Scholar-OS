import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ExternalLink,
  FileSearch,
  Globe,
  GraduationCap,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildPastPaperSearchUrl,
  OLEVEL_SUBJECT_SHORTCUTS,
  PAKISTAN_BOARDS,
  PAPER_CATEGORIES,
  PAST_PAPER_SOURCES,
  VU_COURSES,
  type PaperCategory,
} from '../../data/pastPapersCatalog';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';

interface PastPapersAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onOpenInBrowser?: (url: string) => void;
  onOpenApp?: (appId: string) => void;
}

const SAVED_PAPERS_KEY = 'scholar_os_saved_past_papers_v1';

interface SavedPaperEntry {
  id: string;
  label: string;
  url: string;
  tag: string;
}

function loadSavedPapers(): SavedPaperEntry[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PAPERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const PastPapersApp: React.FC<PastPapersAppProps> = ({
  onOpenInBrowser,
  onOpenApp,
}) => {
  const [category, setCategory] = useState<'all' | PaperCategory | 'saved'>('all');
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState<SavedPaperEntry[]>(loadSavedPapers);

  // Quick Finder state
  const [finderBoard, setFinderBoard] = useState('Cambridge O Level');
  const [finderSubject, setFinderSubject] = useState('5054 Physics');
  const [finderYear, setFinderYear] = useState('2024');
  const [finderType, setFinderType] = useState('mark scheme');
  const [finderPdfOnly, setFinderPdfOnly] = useState(true);

  // Custom saved link form
  const [customLabel, setCustomLabel] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customTag, setCustomTag] = useState('O Level');

  const persistSaved = (next: SavedPaperEntry[]) => {
    setSaved(next);
    try {
      window.localStorage.setItem(SAVED_PAPERS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const toggleSaveSource = (id: string, label: string, url: string, tag: string) => {
    soundFx.playDockTap();
    const exists = saved.some((s) => s.url === url);
    if (exists) {
      persistSaved(saved.filter((s) => s.url !== url));
    } else {
      persistSaved([{ id, label, url, tag }, ...saved]);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = customUrl.trim();
    if (!/^https?:\/\//i.test(trimmedUrl) || !customLabel.trim()) return;
    soundFx.playDockTap();
    persistSaved([
      {
        id: `custom-${Date.now()}`,
        label: customLabel.trim(),
        url: trimmedUrl,
        tag: customTag,
      },
      ...saved,
    ]);
    setCustomLabel('');
    setCustomUrl('');
    setCategory('saved');
  };

  const openUrl = (url: string, forceExternal = false) => {
    soundFx.playDockTap();
    if (!forceExternal && onOpenInBrowser) {
      onOpenInBrowser(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const q = query.trim().toLowerCase();

  const filteredSources = useMemo(() => {
    return PAST_PAPER_SOURCES.filter((s) => {
      if (category !== 'all' && category !== 'saved' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.badge.toLowerCase().includes(q) ||
        s.boardsOrScopes.some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [category, q]);

  const filteredBoards = useMemo(() => {
    if (!q) return PAKISTAN_BOARDS;
    return PAKISTAN_BOARDS.filter(
      (b) => b.name.toLowerCase().includes(q) || b.region.toLowerCase().includes(q),
    );
  }, [q]);

  const filteredOlevel = useMemo(() => {
    if (!q) return OLEVEL_SUBJECT_SHORTCUTS;
    return OLEVEL_SUBJECT_SHORTCUTS.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.level.toLowerCase().includes(q),
    );
  }, [q]);

  const filteredVu = useMemo(() => {
    if (!q) return VU_COURSES;
    return VU_COURSES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.dept.toLowerCase().includes(q),
    );
  }, [q]);

  const savedUrls = useMemo(() => new Set(saved.map((s) => s.url)), [saved]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      {/* Top Header & Search */}
      <div className="border-b border-border bg-card/80 backdrop-blur-xl px-4 sm:px-6 py-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
              <FileSearch className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">
                All Past Papers Hub
              </h1>
              <p className="text-xs text-muted-foreground">
                O Level · IGCSE · A Level · 29 Matric/Inter Boards · VU · Pak &amp; Global Universities
              </p>
            </div>
          </div>
          {onOpenApp && (
            <button
              type="button"
              onClick={() => onOpenApp('ai-chat')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ask AI to Solve Paper
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code or source: 5054, 4024, CS101, MTH202, FBISE, BISE Lahore, NUST, FAST, MIT..."
              className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {PAPER_CATEGORIES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setCategory(tab.id);
              }}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                category === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab.label}
              {tab.id === 'saved' && saved.length > 0 ? ` (${saved.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Instant PDF Paper Finder */}
        <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-primary" />
              Instant Past Paper &amp; Mark Scheme Finder
            </h2>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={finderPdfOnly}
                onChange={(e) => setFinderPdfOnly(e.target.checked)}
                className="accent-primary"
              />
              Direct PDF only
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input
              value={finderBoard}
              onChange={(e) => setFinderBoard(e.target.value)}
              placeholder="Board / Univ (e.g. FBISE, VU, NUST)"
              className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/30"
            />
            <input
              value={finderSubject}
              onChange={(e) => setFinderSubject(e.target.value)}
              placeholder="Subject / Code (e.g. 5054, CS201)"
              className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/30"
            />
            <input
              value={finderYear}
              onChange={(e) => setFinderYear(e.target.value)}
              placeholder="Year (e.g. 2024)"
              className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/30"
            />
            <select
              value={finderType}
              onChange={(e) => setFinderType(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none cursor-pointer"
            >
              <option value="mark scheme">Question + Mark Scheme</option>
              <option value="solved">Solved Past Paper</option>
              <option value="midterm">Midterm Paper</option>
              <option value="finalterm">Finalterm Paper</option>
              <option value="model paper">Model Paper</option>
              <option value="topical">Topical Questions</option>
            </select>
            <button
              type="button"
              onClick={() =>
                openUrl(
                  buildPastPaperSearchUrl({
                    boardOrUniv: finderBoard,
                    subject: finderSubject,
                    year: finderYear,
                    paperType: finderType,
                    pdfOnly: finderPdfOnly,
                  }),
                  true,
                )
              }
              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Find Paper
            </button>
          </div>
        </section>

        {/* Saved Custom Links Tab */}
        {category === 'saved' && (
          <section className="space-y-4">
            <form onSubmit={handleAddCustom} className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Paper or Drive link name"
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
              />
              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none sm:col-span-2"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Link
              </button>
            </form>

            {saved.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                No saved past papers yet. Bookmark any source below or add your own Google Drive / PDF link above.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {saved.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.label}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{item.tag} · {item.url}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openUrl(item.url, true)}
                        className="p-1.5 rounded-lg hover:bg-accent cursor-pointer"
                        aria-label="Open saved link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => persistSaved(saved.filter((s) => s.id !== item.id))}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        aria-label="Remove saved link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Primary Verified Portals Grid */}
        {category !== 'saved' && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Verified Archives &amp; Portals ({filteredSources.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredSources.map((src) => {
                const isSaved = savedUrls.has(src.url);
                return (
                  <article
                    key={src.id}
                    className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 hover:border-primary/40 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground truncate">{src.name}</h3>
                          <p className="text-[11px] font-medium text-primary">{src.badge}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSaveSource(src.id, src.name, src.url, src.badge)}
                          aria-label={isSaved ? 'Remove bookmark' : 'Bookmark source'}
                          className={`p-1.5 rounded-lg cursor-pointer transition ${
                            isSaved
                              ? 'bg-primary/15 text-primary'
                              : 'text-muted-foreground hover:bg-accent'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {src.description}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {src.hasMarkSchemes && (
                          <span className="rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 text-[10px] font-medium">
                            Mark Schemes
                          </span>
                        )}
                        {src.hasTopical && (
                          <span className="rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 px-1.5 py-0.5 text-[10px] font-medium">
                            Topical
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1 border-t border-border/60">
                      <button
                        type="button"
                        onClick={() => openUrl(src.url, true)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Site
                      </button>
                      {onOpenInBrowser && (
                        <button
                          type="button"
                          onClick={() => openUrl(src.url, false)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-border hover:bg-accent px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          In OS
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* O Level / IGCSE / A Level Subject Code Quick Grid */}
        {(category === 'all' || category === 'olevel') && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-sky-500" />
              O Level / IGCSE / A Level Subject Codes ({filteredOlevel.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredOlevel.map((subj) => (
                <div
                  key={subj.code}
                  className="rounded-xl border border-border bg-card p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">
                      <span className="font-mono text-primary mr-1.5">{subj.code}</span>
                      {subj.name}
                    </p>
                    <span className="text-[10px] text-muted-foreground">{subj.level}</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {subj.links.map((lk) => (
                      <button
                        key={lk.label}
                        type="button"
                        onClick={() => openUrl(lk.url, true)}
                        className="rounded-md border border-border bg-background hover:bg-accent px-2 py-1 text-[10px] font-medium cursor-pointer"
                      >
                        {lk.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* All 29 Pakistani Matric & Inter Boards */}
        {(category === 'all' || category === 'matric') && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-500" />
              All 29 Pakistani Matric &amp; Inter Boards ({filteredBoards.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredBoards.map((board) => (
                <div
                  key={board.id}
                  className="rounded-xl border border-border bg-card p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold text-foreground">{board.name}</p>
                    <p className="text-[11px] text-muted-foreground">{board.region}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => openUrl(board.officialUrl, true)}
                      className="rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-1 text-[10px] font-semibold cursor-pointer"
                    >
                      Official Board
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openUrl(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            `${board.name} 9th 10th matric past papers filetype:pdf`,
                          )}`,
                          true,
                        )
                      }
                      className="rounded-md border border-border bg-background hover:bg-accent px-2 py-1 text-[10px] font-medium cursor-pointer"
                    >
                      9th/10th PDFs
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openUrl(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            `${board.name} 11th 12th fsc ics past papers filetype:pdf`,
                          )}`,
                          true,
                        )
                      }
                      className="rounded-md border border-border bg-background hover:bg-accent px-2 py-1 text-[10px] font-medium cursor-pointer"
                    >
                      11th/12th PDFs
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Virtual University (VU) Course Codes */}
        {(category === 'all' || category === 'vu') && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-violet-500" />
              Virtual University (VU) Subject Past Papers ({filteredVu.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredVu.map((course) => (
                <div
                  key={course.code}
                  className="rounded-xl border border-border bg-card p-3 space-y-2"
                >
                  <div>
                    <p className="text-xs font-bold">
                      <span className="font-mono text-violet-500 mr-1.5">{course.code}</span>
                      {course.name}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        openUrl(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            `VU ${course.code} midterm past papers moaaz waqar siddhu filetype:pdf`,
                          )}`,
                          true,
                        )
                      }
                      className="rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400 px-2 py-1 text-[10px] font-semibold cursor-pointer"
                    >
                      Midterm (Moaaz/Waqar)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openUrl(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            `VU ${course.code} finalterm past papers moaaz waqar siddhu filetype:pdf`,
                          )}`,
                          true,
                        )
                      }
                      className="rounded-md border border-border bg-background hover:bg-accent px-2 py-1 text-[10px] font-medium cursor-pointer"
                    >
                      Finalterm PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openUrl(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            `site:ocw.vu.edu.pk ${course.code}`,
                          )}`,
                          true,
                        )
                      }
                      className="rounded-md border border-border bg-background hover:bg-accent px-2 py-1 text-[10px] font-medium cursor-pointer"
                    >
                      Handouts
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
