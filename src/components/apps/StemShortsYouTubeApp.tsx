import React, { useState } from 'react';
import { ExternalLink, Play, Plus, RefreshCw, Search, Shuffle, Sparkles, Tv, Youtube } from 'lucide-react';
import { motion } from 'motion/react';
import { STEM_SHORTS, STRATEGY_VIDEOS, TRUSTED_EDUCATORS, type StemShort } from '../../data/scholarSeed';
import { runUnifiedJson, runUnifiedText } from '../../utils/localLlm';
import { parseYouTubeVideoId, type Flashcard, type SubjectCode } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';

interface StemShortsYouTubeAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

interface ExtractedStudyPack {
  videoTitle: string;
  summary: string;
  strategies: string[];
  flashcards: Array<{ front: string; back: string }>;
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

interface LiveShortClip {
  id: string;
  title: string;
  channel: string;
  url: string;
  embedUrl: string;
}

const ShortVisualCanvas: React.FC<{ kind: StemShort['visualKind'] }> = ({ kind }) => {
  if (kind === 'wave') {
    return (
      <svg viewBox="0 0 280 120" className="w-full h-44">
        <line x1="140" y1="10" x2="140" y2="110" stroke="rgba(148,163,184,0.5)" strokeDasharray="4 4" />
        <motion.path
          d="M 10 60 Q 35 20 60 60 T 110 60 T 140 60"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="3"
          animate={{ pathLength: [0.7, 1, 0.7] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M 140 60 Q 155 25 170 60 T 200 60 T 230 60 T 260 60"
          fill="none"
          stroke="#a855f7"
          strokeWidth="3"
          animate={{ x: [0, 6, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <text x="16" y="22" fill="#94a3b8" fontSize="10" fontFamily="monospace">Deep (faster λ)</text>
        <text x="154" y="22" fill="#94a3b8" fontSize="10" fontFamily="monospace">Shallow (slower λ)</text>
      </svg>
    );
  }
  if (kind === 'titration') {
    return (
      <svg viewBox="0 0 280 120" className="w-full h-44">
        <rect x="128" y="8" width="24" height="52" rx="4" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" strokeWidth="2" />
        <motion.circle
          cx="140"
          cy="68"
          r="4"
          fill="#38bdf8"
          animate={{ y: [0, 26], opacity: [1, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeIn' }}
        />
        <path d="M 110 110 L 170 110 L 152 80 L 128 80 Z" fill="rgba(244,114,182,0.35)" stroke="#f472b6" strokeWidth="2" />
        <text x="16" y="34" fill="#94a3b8" fontSize="10" fontFamily="monospace">Burette ±0.05 cm³</text>
        <text x="16" y="102" fill="#f472b6" fontSize="10" fontFamily="monospace">Endpoint Swirl</text>
      </svg>
    );
  }
  if (kind === 'logic') {
    return (
      <svg viewBox="0 0 280 120" className="w-full h-44">
        <line x1="28" y1="42" x2="90" y2="42" stroke="#38bdf8" strokeWidth="2.5" />
        <line x1="28" y1="78" x2="90" y2="78" stroke="#a855f7" strokeWidth="2.5" />
        <path d="M 88 26 Q 108 60 88 94 Q 145 94 172 60 Q 145 26 88 26 Z" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="2.5" />
        <line x1="172" y1="60" x2="246" y2="60" stroke="#10b981" strokeWidth="2.5" />
        <motion.circle
          cx="246"
          cy="60"
          r="7"
          fill="#10b981"
          animate={{ scale: [1, 1.35, 1] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
        <text x="14" y="46" fill="#94a3b8" fontSize="11" fontFamily="monospace">A</text>
        <text x="14" y="82" fill="#94a3b8" fontSize="11" fontFamily="monospace">B</text>
        <text x="112" y="64" fill="#e2e8f0" fontSize="11" fontFamily="monospace">XOR</text>
      </svg>
    );
  }
  if (kind === 'projectile') {
    return (
      <svg viewBox="0 0 280 120" className="w-full h-44">
        <line x1="20" y1="102" x2="260" y2="102" stroke="rgba(148,163,184,0.5)" strokeWidth="2" />
        <path d="M 30 100 Q 140 12 250 100" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 4" />
        <motion.circle
          cx="30"
          cy="100"
          r="6"
          fill="#f59e0b"
          animate={{ cx: [30, 140, 250], cy: [100, 32, 100] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <text x="92" y="22" fill="#94a3b8" fontSize="10" fontFamily="monospace">vᵧ = 0 · vₓ = const</text>
      </svg>
    );
  }
  if (kind === 'vector') {
    return (
      <svg viewBox="0 0 280 120" className="w-full h-44">
        <line x1="40" y1="95" x2="170" y2="95" stroke="#38bdf8" strokeWidth="3" />
        <line x1="170" y1="95" x2="225" y2="30" stroke="#a855f7" strokeWidth="3" />
        <motion.line
          x1="40"
          y1="95"
          x2="225"
          y2="30"
          stroke="#10b981"
          strokeWidth="3"
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
        <text x="95" y="110" fill="#38bdf8" fontSize="10" fontFamily="monospace">AB</text>
        <text x="206" y="68" fill="#a855f7" fontSize="10" fontFamily="monospace">BC</text>
        <text x="115" y="52" fill="#10b981" fontSize="10" fontFamily="monospace">AC = AB + BC</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 280 120" className="w-full h-44">
      <circle cx="95" cy="60" r="14" fill="rgba(56,189,248,0.25)" stroke="#38bdf8" strokeWidth="2" />
      <circle cx="185" cy="60" r="14" fill="rgba(244,114,182,0.25)" stroke="#f472b6" strokeWidth="2" />
      <motion.circle
        cx="95"
        cy="34"
        r="4"
        fill="#fbbf24"
        animate={{ cx: [95, 185], cy: [34, 34] }}
        transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
      />
      <text x="86" y="64" fill="#e2e8f0" fontSize="10" fontFamily="monospace">Na⁺</text>
      <text x="176" y="64" fill="#e2e8f0" fontSize="10" fontFamily="monospace">Cl⁻</text>
      <text x="115" y="106" fill="#94a3b8" fontSize="10" fontFamily="monospace">e⁻ transfer → ionic lattice</text>
    </svg>
  );
};

export const StemShortsYouTubeApp: React.FC<StemShortsYouTubeAppProps> = ({ state, updateState }) => {
  const [tab, setTab] = useState<'shorts' | 'strategies' | 'educators' | 'extractor'>('shorts');
  const [shortIdx, setShortIdx] = useState(0);
  const [showShortAnswer, setShowShortAnswer] = useState(false);
  const [playerMode, setPlayerMode] = useState<'youtube' | 'offline-sim'>('youtube');
  const [liveClip, setLiveClip] = useState<LiveShortClip | null>(null);
  const [liveResults, setLiveResults] = useState<LiveShortClip[]>([]);
  const [liveQuery, setLiveQuery] = useState('O Level Chemistry Physics quick experiment');
  const [liveBusy, setLiveBusy] = useState(false);

  // AI Educator finder state
  const [recSubject, setRecSubject] = useState<SubjectCode>('Chemistry');
  const [recEducator, setRecEducator] = useState('That Chemistry Tutor');
  const [recTopic, setRecTopic] = useState('Electrolysis & Mole Calculations');
  const [recStruggle, setRecStruggle] = useState('Confused about aqueous selective discharge and cm³ to dm³.');
  const [recOutput, setRecOutput] = useState('');
  const [recSources, setRecSources] = useState<Array<{ uri: string; title?: string }>>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // YouTube -> Quiz & Flashcards extractor state
  const [ytUrl, setYtUrl] = useState(STRATEGY_VIDEOS[0].url);
  const [ytSubject, setYtSubject] = useState<SubjectCode>('Chemistry');
  const [ytTopicHint, setYtTopicHint] = useState('High-yield active recall & mark scheme strategy');
  const [extracted, setExtracted] = useState<ExtractedStudyPack | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [cardsSavedMsg, setCardsSavedMsg] = useState<string | null>(null);

  const currentShort = STEM_SHORTS[shortIdx] ?? STEM_SHORTS[0];
  const activeYoutubeId = liveClip?.id ?? currentShort.youtubeId;
  const activeVideoUrl = liveClip?.url ?? currentShort.youtubeUrl;
  const activeVideoTitle = liveClip?.title ?? currentShort.title;
  const activeChannel = liveClip?.channel ?? currentShort.educator;

  const shuffleShort = () => {
    soundFx.playFlip();
    if (liveResults.length > 0 && Math.random() > 0.45) {
      const randLive = liveResults[Math.floor(Math.random() * liveResults.length)];
      setLiveClip(randLive);
      setPlayerMode('youtube');
      return;
    }
    setLiveClip(null);
    let next = Math.floor(Math.random() * STEM_SHORTS.length);
    if (STEM_SHORTS.length > 1 && next === shortIdx) {
      next = (shortIdx + 1) % STEM_SHORTS.length;
    }
    setShortIdx(next);
    setShowShortAnswer(false);
  };

  const fetchLiveShorts = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!liveQuery.trim()) return;
    setLiveBusy(true);
    setAiError(null);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(liveQuery.trim())}&shorts=true`);
      const data = (await res.json()) as { videos?: LiveShortClip[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not fetch YouTube Shorts');
      const vids = data.videos ?? [];
      setLiveResults(vids);
      if (vids.length > 0) {
        soundFx.playSuccess();
        setLiveClip(vids[0]);
        setPlayerMode('youtube');
      } else {
        setAiError('No Shorts returned for that query. Try another STEM topic.');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Live YouTube fetch unavailable offline');
    } finally {
      setLiveBusy(false);
    }
  };

  const addShortToDeck = () => {
    soundFx.playSuccess();
    const today = new Date().toISOString().slice(0, 10);
    const card: Flashcard = {
      id: `fc-short-${currentShort.id}-${Date.now()}`,
      subject: currentShort.subject,
      topic: currentShort.title,
      front: `${currentShort.quickQuestion} (${currentShort.equation})`,
      back: `${currentShort.quickAnswer}\n\n${currentShort.conceptSummary}`,
      intervalDays: 1,
      easeFactor: 250,
      reps: 0,
      dueAt: today,
    };
    updateState((prev) => ({ ...prev, flashcards: [card, ...prev.flashcards] }));
  };

  const handleFindVideos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTopic.trim()) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await runUnifiedText({
        state,
        prompt: `Recommend 3 trusted YouTube study search queries/concepts for Cambridge GCE O Level ${recSubject} on "${recTopic}" (preferred educator: ${recEducator}). Address this misconception briefly: ${recStruggle}.`,
        maxNewTokens: 200,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/youtube-recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subject: recSubject,
              topic: recTopic,
              struggleNote: recStruggle,
              preferredChannel: recEducator,
            }),
          });
          const data = (await res.json()) as {
            text?: string;
            sources?: Array<{ uri: string; title?: string }>;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Failed to find videos');
          return { text: data.text || '', sources: data.sources || [] };
        },
      });
      soundFx.playSuccess();
      setRecOutput(result.text || '');
      setRecSources(result.sources || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Educator search unavailable offline');
    } finally {
      setAiBusy(false);
    }
  };

  const extractFromYouTube = async (targetUrl: string, hint: string) => {
    if (!targetUrl.trim()) return;
    setAiBusy(true);
    setAiError(null);
    setCardsSavedMsg(null);
    setQuizAnswers({});
    try {
      const { data } = await runUnifiedJson<ExtractedStudyPack>({
        state,
        prompt: `Return JSON only: {"videoTitle":"...","summary":"...","strategies":["..."],"flashcards":[{"front":"...","back":"..."}],"quiz":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]}. Create an O Level ${ytSubject} revision pack for topic "${hint || targetUrl}".`,
        maxNewTokens: 280,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/youtube-to-study', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: targetUrl.trim(),
              topicHint: hint,
              subject: ytSubject,
            }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Extraction failed');
          return payload as ExtractedStudyPack;
        },
        parseFallback: (rawText) => {
          const title = hint?.trim() || `${ytSubject} Video Study Pack`;
          const summary = rawText.trim() || `Key revision takeaways for ${title} (${targetUrl.trim()}).`;
          return {
            videoTitle: title,
            summary,
            strategies: [
              'Pause after each concept and recall it aloud without notes',
              'Write down one exam mark-scheme trap from the clip',
            ],
            flashcards: [
              {
                front: `Summarize the core idea of: ${title}`,
                back: summary.slice(0, 220),
              },
            ],
            quiz: [
              {
                question: `Which revision habit gives the highest retention after watching "${title}"?`,
                options: [
                  'Re-watching at 2x without pausing',
                  'Active recall + solving a past-paper question immediately',
                  'Highlighting the transcript only',
                  'Waiting two weeks to review',
                ],
                correctIndex: 1,
                explanation: 'Immediate retrieval practice followed by mark-scheme checking strengthens recall.',
              },
            ],
          };
        },
      });
      soundFx.playSuccess();
      setExtracted({
        videoTitle: data.videoTitle || hint || 'Video Study Pack',
        summary: data.summary || '',
        strategies: Array.isArray(data.strategies) ? data.strategies : [],
        flashcards: Array.isArray(data.flashcards) ? data.flashcards : [],
        quiz: Array.isArray(data.quiz) ? data.quiz : [],
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'YouTube extractor unavailable offline');
    } finally {
      setAiBusy(false);
    }
  };

  const saveExtractedFlashcards = () => {
    if (!extracted?.flashcards?.length) return;
    soundFx.playSuccess();
    const today = new Date().toISOString().slice(0, 10);
    const created: Flashcard[] = extracted.flashcards.map((fc, i) => ({
      id: `fc-yt-${Date.now()}-${i}`,
      subject: ytSubject,
      topic: extracted.videoTitle || ytTopicHint,
      front: fc.front,
      back: fc.back,
      intervalDays: 1,
      easeFactor: 250,
      reps: 0,
      dueAt: today,
    }));
    updateState((prev) => ({
      ...prev,
      flashcards: [...created, ...prev.flashcards],
    }));
    setCardsSavedMsg(`Saved ${created.length} flashcards to your Spaced-Repetition Deck.`);
  };

  return (
    <div className="p-5 space-y-5 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">STEM Shorts & YouTube AI Tutor</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Playable YouTube Shorts & Clips · Offline Micro-Sim · That Chemistry Tutor AI Finder · YT → Quiz & Flashcards
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10 overflow-x-auto max-w-full">
          {(
            [
              ['shorts', 'STEM Shorts'],
              ['strategies', '5 Strategy Videos'],
              ['educators', 'AI Video Finder'],
              ['extractor', 'YT → Quiz & Cards'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setTab(id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {aiError && (
        <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{aiError}</p>
      )}

      {tab === 'shorts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-slate-950 text-white p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-sky-400 font-medium truncate">
                {liveClip ? 'Live YouTube Short' : currentShort.subject} · {activeChannel}
              </span>
              <div className="flex items-center gap-1 bg-white/10 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setPlayerMode('youtube')}
                  className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    playerMode === 'youtube' ? 'bg-rose-600 text-white' : 'text-slate-300'
                  }`}
                >
                  YouTube Video
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerMode('offline-sim')}
                  className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    playerMode === 'offline-sim' ? 'bg-sky-600 text-white' : 'text-slate-300'
                  }`}
                >
                  Offline Micro-Sim
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <h4 className="text-base sm:text-lg font-bold tracking-tight truncate">{activeVideoTitle}</h4>
              <a
                href={activeVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline shrink-0"
              >
                YouTube <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Real Embedded YouTube Shorts / Video Player OR Offline Interactive SVG Sim */}
            {playerMode === 'youtube' ? (
              <div className="rounded-xl overflow-hidden bg-black border border-white/15 aspect-video">
                <iframe
                  key={activeYoutubeId}
                  title={activeVideoTitle}
                  src={`https://www.youtube-nocookie.com/embed/${activeYoutubeId}?rel=0&modestbranding=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3">
                <ShortVisualCanvas kind={currentShort.visualKind} />
              </div>
            )}

            {!liveClip && (
              <>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3.5 py-2">
                  <span className="text-xs text-slate-300">Core Formula</span>
                  <span className="font-mono text-sm font-semibold text-sky-300">{currentShort.equation}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200">{currentShort.conceptSummary}</p>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={shuffleShort}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Random STEM Short
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setLiveClip(null);
                    setShortIdx((i) => (i + 1) % STEM_SHORTS.length);
                    setShowShortAnswer(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/10 text-xs font-medium hover:bg-white/20 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Next ({shortIdx + 1}/{STEM_SHORTS.length})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setYtUrl(activeVideoUrl);
                    setYtTopicHint(activeVideoTitle);
                    setTab('extractor');
                    void extractFromYouTube(activeVideoUrl, activeVideoTitle);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Quiz Me
                </button>
                {!liveClip && (
                  <button
                    type="button"
                    onClick={addShortToDeck}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save Card
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            {/* Live YouTube Shorts Fetcher */}
            <form
              onSubmit={fetchLiveShorts}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-3.5 space-y-2 text-xs"
            >
              <p className="font-semibold flex items-center gap-1.5 text-rose-500">
                <Tv className="w-3.5 h-3.5" />
                Stream Live YouTube STEM Shorts
              </p>
              <div className="flex gap-1.5">
                <input
                  value={liveQuery}
                  onChange={(e) => setLiveQuery(e.target.value)}
                  placeholder="Search Physics / Chem / Math Shorts..."
                  className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  disabled={liveBusy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {liveBusy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Fetch
                </button>
              </div>
              {liveResults.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-auto pt-1">
                  {liveResults.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        setLiveClip(v);
                        setPlayerMode('youtube');
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg truncate cursor-pointer ${
                        liveClip?.id === v.id
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 font-semibold'
                          : 'hover:bg-slate-900/5 dark:hover:bg-white/5'
                      }`}
                    >
                      ▶ {v.title} · {v.channel}
                    </button>
                  ))}
                </div>
              )}
            </form>

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
              <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">60-Second Active Recall Check</p>
              <p className="text-sm font-medium">{currentShort.quickQuestion}</p>
              {showShortAnswer ? (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                  {currentShort.quickAnswer}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playFlip();
                    setShowShortAnswer(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                >
                  Reveal Answer
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-2">
              <p className="text-xs font-semibold">Curated O Level Playlist (Embed + Offline Sim)</p>
              {STEM_SHORTS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setLiveClip(null);
                    setShortIdx(idx);
                    setShowShortAnswer(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition cursor-pointer ${
                    !liveClip && idx === shortIdx
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  {item.subject} · {item.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'strategies' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {STRATEGY_VIDEOS.map((vid) => (
            <div
              key={vid.id}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-sky-600 dark:text-sky-400 font-medium">{vid.channel}</p>
                    <h4 className="text-sm font-bold">{vid.title}</h4>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const yid = parseYouTubeVideoId(vid.url);
                        if (yid) {
                          setLiveClip({
                            id: yid,
                            title: vid.title,
                            channel: vid.channel,
                            url: vid.url,
                            embedUrl: `https://www.youtube-nocookie.com/embed/${yid}`,
                          });
                          setPlayerMode('youtube');
                          setTab('shorts');
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-medium hover:bg-rose-700 cursor-pointer"
                    >
                      Play Here
                    </button>
                    <a
                      href={vid.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg bg-slate-900/5 dark:bg-white/10 hover:bg-sky-500/15 text-sky-600 dark:text-sky-400"
                      aria-label={`Open ${vid.title} on YouTube`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{vid.focus}</p>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-200">
                  {vid.keyTakeaways.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  setYtUrl(vid.url);
                  setYtTopicHint(vid.title);
                  setTab('extractor');
                  void extractFromYouTube(vid.url, vid.title);
                }}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Extract Quiz & Flashcards
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'educators' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleFindVideos}
            className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs"
          >
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Youtube className="w-4 h-4 text-rose-500" />
              Find Concept Explainers
            </h4>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Subject</span>
              <select
                value={recSubject}
                onChange={(e) => setRecSubject(e.target.value as SubjectCode)}
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                <option value="Chemistry">Chemistry (5070)</option>
                <option value="Physics">Physics (5054)</option>
                <option value="Computer Science">Computer Science (2210)</option>
                <option value="Mathematics">Mathematics (4024)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Preferred Trusted Educator</span>
              <select
                value={recEducator}
                onChange={(e) => setRecEducator(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {TRUSTED_EDUCATORS.map((ed) => (
                  <option key={ed.name} value={ed.name}>{ed.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Topic You Struggle With</span>
              <input
                value={recTopic}
                onChange={(e) => setRecTopic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Specific Misconception</span>
              <textarea
                rows={3}
                value={recStruggle}
                onChange={(e) => setRecStruggle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 p-2.5"
              />
            </label>
            <button
              type="submit"
              disabled={aiBusy}
              className="w-full py-2 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {aiBusy ? 'Searching YouTube...' : 'Recommend Trusted Videos'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {recOutput ? (
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/65 dark:bg-slate-900/55 p-4 space-y-3 text-xs">
                <div className="whitespace-pre-wrap leading-relaxed">{recOutput}</div>
                {recSources.length > 0 && (
                  <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1">
                    <p className="font-semibold">Grounded Video Links</p>
                    {recSources.map((s, idx) => {
                      const yid = parseYouTubeVideoId(s.uri);
                      return (
                        <div key={`${s.uri}-${idx}`} className="flex items-center justify-between gap-2">
                          <a
                            href={s.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-600 dark:text-sky-400 hover:underline truncate"
                          >
                            {s.title || s.uri}
                          </a>
                          {yid && (
                            <button
                              type="button"
                              onClick={() => {
                                setLiveClip({
                                  id: yid,
                                  title: s.title || recTopic,
                                  channel: recEducator,
                                  url: s.uri,
                                  embedUrl: `https://www.youtube-nocookie.com/embed/${yid}`,
                                });
                                setPlayerMode('youtube');
                                setTab('shorts');
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] shrink-0 cursor-pointer"
                            >
                              Play in App
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-2 text-xs">
                <p className="font-semibold">Trusted Educator Directory (Available Offline)</p>
                {TRUSTED_EDUCATORS.map((ed) => (
                  <div key={ed.name} className="py-1.5 border-b border-slate-900/10 dark:border-white/10 last:border-0">
                    <p className="font-semibold">{ed.name} · {ed.subjects.join(', ')}</p>
                    <p className="text-slate-600 dark:text-slate-300">{ed.specialty}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'extractor' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs">
            <h4 className="text-sm font-semibold">YouTube Video → Quiz & Flashcards Generator</h4>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <input
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="Paste any YouTube URL..."
                className="md:col-span-6 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-3 py-2"
              />
              <select
                value={ytSubject}
                onChange={(e) => setYtSubject(e.target.value as SubjectCode)}
                className="md:col-span-3 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-2"
              >
                <option value="Chemistry">Chemistry</option>
                <option value="Physics">Physics</option>
                <option value="Computer Science">Computer Science</option>
                <option value="Mathematics">Mathematics</option>
              </select>
              <button
                type="button"
                disabled={aiBusy || !ytUrl.trim()}
                onClick={() => void extractFromYouTube(ytUrl, ytTopicHint)}
                className="md:col-span-3 rounded-lg bg-sky-600 text-white font-medium py-2 hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                {aiBusy ? 'Extracting...' : 'Generate Quiz & Cards'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {STRATEGY_VIDEOS.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setYtUrl(v.url);
                    setYtTopicHint(v.title);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15 text-xs cursor-pointer"
                >
                  Strategy #{i + 1}
                </button>
              ))}
            </div>
          </div>

          {extracted && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold">{extracted.videoTitle}</h4>
                  <button
                    type="button"
                    onClick={saveExtractedFlashcards}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer shrink-0"
                  >
                    Add {extracted.flashcards.length} Cards to Deck
                  </button>
                </div>
                {cardsSavedMsg && <p className="text-emerald-600 dark:text-emerald-400 font-medium">{cardsSavedMsg}</p>}
                <p className="leading-relaxed text-slate-700 dark:text-slate-300">{extracted.summary}</p>
                <div className="space-y-2 pt-2 border-t border-slate-900/10 dark:border-white/10">
                  <p className="font-semibold">Extracted Flashcards</p>
                  {extracted.flashcards.map((fc, idx) => (
                    <div key={idx} className="rounded-lg bg-white/70 dark:bg-slate-800/70 p-2.5 space-y-1">
                      <p className="font-semibold">Q: {fc.front}</p>
                      <p className="text-slate-600 dark:text-slate-300">A: {fc.back}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs">
                <h4 className="text-sm font-bold">Interactive Video Quiz</h4>
                {extracted.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  return (
                    <div key={qIdx} className="space-y-2 pb-3 border-b border-slate-900/10 dark:border-white/10 last:border-0">
                      <p className="font-semibold">{qIdx + 1}. {q.question}</p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {q.options.map((opt, optIdx) => {
                          const selected = chosen === optIdx;
                          const isCorrect = optIdx === q.correctIndex;
                          let cls = 'bg-white/70 dark:bg-slate-800/70 hover:bg-sky-500/10';
                          if (chosen !== undefined) {
                            if (isCorrect) cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300';
                            else if (selected) cls = 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => {
                                if (optIdx === q.correctIndex) soundFx.playSuccess();
                                else soundFx.playError();
                                setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
                              }}
                              className={`text-left px-3 py-2 rounded-lg border border-slate-200/70 dark:border-white/10 cursor-pointer ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {chosen !== undefined && (
                        <p className="text-slate-600 dark:text-slate-300">{q.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
