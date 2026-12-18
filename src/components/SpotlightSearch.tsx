import React, { useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import { FORMULA_BANK, COMMAND_WORDS } from '../data/scholarSeed';
import type { ScholarState } from '../utils/storage';

interface SpotlightSearchProps {
  open: boolean;
  onClose: () => void;
  state: ScholarState;
  onOpenApp: (appId: string) => void;
}

export const SpotlightSearch: React.FC<SpotlightSearchProps> = ({
  open,
  onClose,
  state,
  onOpenApp,
}) => {
  const [query, setQuery] = useState('');
  const [semanticMatches, setSemanticMatches] = useState<Array<{ id: string; score: number }>>([]);
  const [isSearchingSemantic, setIsSearchingSemantic] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  const localResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{ id: string; title: string; subtitle: string; appId: string }> = [];

    for (const n of state.notes) {
      if (n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.topic.toLowerCase().includes(q)) {
        items.push({ id: n.id, title: n.title, subtitle: `${n.subject} · Note`, appId: 'notes' });
      }
    }
    for (const f of state.vfsFiles) {
      if (!f.trashed && (f.name.toLowerCase().includes(q) || f.content.toLowerCase().includes(q))) {
        items.push({ id: f.id, title: f.name, subtitle: `${f.subject || 'General'} · Finder File`, appId: 'finder' });
      }
    }
    const appShortcuts = [
      { id: 'app-finder', title: 'Finder · File Explorer', keywords: 'finder file explorer folder upload', appId: 'finder' },
      { id: 'app-browser', title: 'Scholar Browser (Built-in Web Browser)', keywords: 'browser web search internet wiki', appId: 'browser' },
      { id: 'app-settings', title: 'System Settings & Local LLM / PyTorch Studio', keywords: 'settings cursor mouse wallpaper animation llm pytorch huggingface pwa', appId: 'settings' },
      { id: 'app-graph', title: 'Desmos Graphing & Scientific Calc', keywords: 'desmos graph calculator equation plot', appId: 'graphing' },
      { id: 'app-lab', title: 'PhET 3D Science & CS Lab', keywords: 'phet 3d lab simulation pendulum titration', appId: 'lab-3d' },
      { id: 'app-code', title: 'Scholar Code (Editor & Terminal)', keywords: 'code vscode editor terminal scholarscript ss script', appId: 'scholar-code' },
      { id: 'app-store', title: 'Scholar App Store', keywords: 'store app install publish scholarscript ss community', appId: 'app-store' },
      { id: 'app-lab2d', title: '2D & Motion Lab', keywords: '2d motion simulation physics kinematics waves optics animation', appId: 'lab-2d' },
      { id: 'app-shorts', title: 'STEM Shorts & YouTube AI Tutor', keywords: 'youtube stem shorts video quiz', appId: 'stem-shorts' },
    ];
    for (const a of appShortcuts) {
      if (a.title.toLowerCase().includes(q) || a.keywords.includes(q)) {
        items.push({ id: a.id, title: a.title, subtitle: 'Application', appId: a.appId });
      }
    }
    const installedSet = new Set(state.installedAppIds || []);
    for (const app of state.appStoreApps || []) {
      if (installedSet.has(app.id) && (app.name.toLowerCase().includes(q) || app.description.toLowerCase().includes(q))) {
        items.push({ id: `ss-${app.id}`, title: app.name, subtitle: `${app.category} · ScholarScript App`, appId: `ss-app:${app.id}` });
      }
    }
    for (const f of FORMULA_BANK) {
      if (f.name.toLowerCase().includes(q) || f.formula.toLowerCase().includes(q) || f.topic.toLowerCase().includes(q)) {
        items.push({ id: `form-${f.name}`, title: `${f.name}: ${f.formula}`, subtitle: `${f.subject} · Formula`, appId: 'stem-tools' });
      }
    }
    for (const c of COMMAND_WORDS) {
      if (c.word.toLowerCase().includes(q) || c.meaning.toLowerCase().includes(q)) {
        items.push({ id: `cmd-${c.word}`, title: `Command Word: ${c.word}`, subtitle: c.meaning, appId: 'scholar-hub' });
      }
    }
    for (const m of state.mistakes) {
      if (m.topic.toLowerCase().includes(q) || m.question.toLowerCase().includes(q)) {
        items.push({ id: m.id, title: `Mistake: ${m.topic}`, subtitle: m.fixRule, appId: 'workbook' });
      }
    }
    for (const t of state.syllabus) {
      if (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.subtopics.some((s) => s.toLowerCase().includes(q))
      ) {
        items.push({ id: t.id, title: `${t.code} · ${t.title}`, subtitle: `${t.subject} GCE Syllabus`, appId: 'scholar-hub' });
      }
    }
    return items.slice(0, 14);
  }, [query, state.notes, state.vfsFiles, state.mistakes, state.syllabus, state.appStoreApps, state.installedAppIds]);

  if (!open) return null;

  const runSemanticSearch = async () => {
    if (!query.trim()) return;
    setIsSearchingSemantic(true);
    setSemanticError(null);
    try {
      const candidates = [
        ...state.notes.map((n) => ({ id: `note:${n.id}`, text: `${n.subject} ${n.topic} ${n.title} ${n.content}` })),
        ...FORMULA_BANK.map((f, i) => ({ id: `formula:${i}`, text: `${f.subject} ${f.name} ${f.formula} ${f.trap}` })),
      ];
      const res = await fetch('/api/ai/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), items: candidates }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Semantic search failed');
      setSemanticMatches((data.ranked || []).slice(0, 5));
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Semantic search unavailable offline');
    } finally {
      setIsSearchingSemantic(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-start justify-center pt-20 px-4 bg-slate-950/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl liquid-glass-surface overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-900/10 dark:border-white/10">
          <Search className="w-5 h-5 text-sky-500 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Spotlight search across notes, formulas, mistakes, command words..."
            aria-label="Spotlight search query"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={() => void runSemanticSearch()}
            disabled={isSearchingSemantic || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isSearchingSemantic ? 'Matching...' : 'Smart Match'}
          </button>
          <button
            type="button"
            aria-label="Close Spotlight"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-auto p-3 space-y-2">
          {semanticError && (
            <p className="text-xs text-rose-500 px-2 py-1">{semanticError}</p>
          )}

          {semanticMatches.length > 0 && (
            <div className="space-y-1 pb-2 border-b border-slate-900/10 dark:border-white/10">
              <p className="text-xs font-medium text-sky-600 dark:text-sky-400 px-2">
                Semantic Matches (gemini-embedding-2)
              </p>
              {semanticMatches.map((m) => {
                const isNote = m.id.startsWith('note:');
                const rawId = m.id.split(':')[1];
                const note = isNote ? state.notes.find((n) => n.id === rawId) : null;
                const formula = !isNote ? FORMULA_BANK[Number(rawId)] : null;
                const label = note ? note.title : formula ? `${formula.name}: ${formula.formula}` : m.id;
                const appId = note ? 'notes' : 'stem-tools';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onOpenApp(appId);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-500/10 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span className="text-sm font-medium truncate">{label}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {(m.score * 100).toFixed(0)}% match
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {localResults.length === 0 && !query.trim() && (
            <div className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              Type any keyword (e.g., <span className="font-mono">Lenz</span>, <span className="font-mono">stoichiometry</span>, <span className="font-mono">Explain</span>) or use Smart Match for semantic search.
            </div>
          )}

          {localResults.length === 0 && query.trim() && (
            <div className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              No exact keyword hits. Try Smart Match above to search by meaning.
            </div>
          )}

          {localResults.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onOpenApp(item.appId);
                onClose();
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/10 transition flex flex-col gap-0.5 cursor-pointer"
            >
              <span className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
