import React, { useMemo, useState } from 'react';
import { BookOpenCheck, CheckCircle2, ClipboardList, Printer, RotateCw, Sparkles } from 'lucide-react';
import { PAST_PAPERS_VAULT } from '../../data/scholarSeed';
import { runUnifiedJson } from '../../utils/localLlm';
import { mistakeToFlashcard, reviewFlashcardSM2, type SubjectCode } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';

interface WorkbookMistakesAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

const SUBJECTS: SubjectCode[] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];

export const WorkbookMistakesApp: React.FC<WorkbookMistakesAppProps> = ({
  state,
  updateState,
}) => {
  const [tab, setTab] = useState<'workbook' | 'mistakes' | 'flashcards' | 'past-papers'>('workbook');
  const [wbForm, setWbForm] = useState({ subject: 'Physics' as SubjectCode, topic: 'Electricity & Circuits', difficulty: 'Paper 2 Structured', count: 4 });
  const [wbBusy, setWbBusy] = useState(false);
  const [wbError, setWbError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [gradeResults, setGradeResults] = useState<Record<string, { rubricScore: number; hitsKeywordsProbability: number; category: string }>>({});
  const [gradingId, setGradingId] = useState<string | null>(null);

  // Mistake Log form
  const [mistakeForm, setMistakeForm] = useState({
    subject: 'Chemistry' as SubjectCode,
    topic: '',
    question: '',
    reason: '',
    fixRule: '',
    marksLost: 2,
  });

  // Flashcards state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cardForm, setCardForm] = useState({
    subject: 'Physics' as SubjectCode,
    topic: '',
    front: '',
    back: '',
  });

  const today = new Date().toISOString().slice(0, 10);
  const visibleWorkbook = useMemo(
    () =>
      state.studyFocusOnly
        ? state.workbook.filter((q) => state.activeSubjects.includes(q.subject))
        : state.workbook,
    [state.workbook, state.studyFocusOnly, state.activeSubjects],
  );
  const visibleMistakes = useMemo(
    () =>
      state.studyFocusOnly
        ? state.mistakes.filter((m) => state.activeSubjects.includes(m.subject))
        : state.mistakes,
    [state.mistakes, state.studyFocusOnly, state.activeSubjects],
  );
  const visibleFlashcards = useMemo(
    () =>
      state.studyFocusOnly
        ? state.flashcards.filter((c) => state.activeSubjects.includes(c.subject))
        : state.flashcards,
    [state.flashcards, state.studyFocusOnly, state.activeSubjects],
  );
  const dueCards = useMemo(() => {
    const due = visibleFlashcards.filter((c) => c.dueAt <= today);
    return due.length > 0 ? due : visibleFlashcards;
  }, [visibleFlashcards, today]);
  const activeCard = dueCards[cardIndex % Math.max(1, dueCards.length)] ?? null;

  const handleGenerateWorkbook = async (e: React.FormEvent) => {
    e.preventDefault();
    setWbBusy(true);
    setWbError(null);
    type RawWbQuestion = {
      prompt: string;
      commandWord: string;
      marks: number;
      markSchemeKeywords: string[];
      workedSolution: string;
    };
    try {
      const { data } = await runUnifiedJson<{ questions: RawWbQuestion[] }>({
        state,
        prompt: `Return JSON only: {"questions":[{"prompt":"...","commandWord":"Explain","marks":3,"markSchemeKeywords":["k1","k2"],"workedSolution":"..."}]} with ${Math.min(3, wbForm.count)} Cambridge GCE O Level ${wbForm.subject} questions on "${wbForm.topic}" (${wbForm.difficulty}).`,
        maxNewTokens: 280,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/workbook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(wbForm),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Failed to generate workbook');
          return payload as { questions: RawWbQuestion[] };
        },
        parseFallback: (rawText) => {
          const clean = rawText.trim();
          return {
            questions: [
              {
                prompt: clean || `Explain the core O Level ${wbForm.subject} principles of ${wbForm.topic}.`,
                commandWord: 'Explain',
                marks: 3,
                markSchemeKeywords: [wbForm.topic, 'units', 'key definition'],
                workedSolution: clean || 'Review mark-scheme keywords and include SI units.',
              },
            ],
          };
        },
      });
      soundFx.playSuccess();
      const created = (data.questions || []).map((q, idx) => ({
        id: `wb-${Date.now()}-${idx}`,
        subject: wbForm.subject,
        topic: wbForm.topic,
        prompt: q.prompt || `Explain ${wbForm.topic}.`,
        commandWord: q.commandWord || 'Explain',
        marks: typeof q.marks === 'number' && q.marks > 0 ? q.marks : 3,
        markSchemeKeywords: Array.isArray(q.markSchemeKeywords) && q.markSchemeKeywords.length > 0
          ? q.markSchemeKeywords
          : [wbForm.topic],
        workedSolution: q.workedSolution || '',
      }));
      updateState((prev) => ({ ...prev, workbook: [...created, ...prev.workbook] }));
    } catch (err) {
      setWbError(err instanceof Error ? err.message : 'Workbook generation failed');
    } finally {
      setWbBusy(false);
    }
  };

  const handleGradeAnswer = async (qId: string, subject: SubjectCode, prompt: string, markSchemeKeywords: string[]) => {
    const studentAnswer = answers[qId] || '';
    if (!studentAnswer.trim()) return;
    setGradingId(qId);
    setWbError(null);
    type GradePayload = { rubricScore: number; hitsKeywordsProbability: number; category: string };
    try {
      const { data } = await runUnifiedJson<GradePayload>({
        state,
        prompt: `Grade this Cambridge O Level ${subject} answer on 0-3 scale. Return JSON only: {"rubricScore":2,"hitsKeywordsProbability":0.67,"category":"partial_match"}. Question: ${prompt}. Keywords: ${markSchemeKeywords.join(', ')}. Student: ${studentAnswer}`,
        maxNewTokens: 120,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/grade-answer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subject,
              question: prompt,
              markScheme: markSchemeKeywords.join('; '),
              studentAnswer,
            }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Rubric grading failed');
          return payload as GradePayload;
        },
        parseFallback: (rawText) => {
          const lower = studentAnswer.toLowerCase();
          const matched = markSchemeKeywords.filter((k) => k && lower.includes(k.toLowerCase().split(' ')[0])).length;
          const ratio = markSchemeKeywords.length > 0 ? matched / markSchemeKeywords.length : 0.5;
          const score = Math.max(0, Math.min(3, Math.round(ratio * 3)));
          return {
            rubricScore: score,
            hitsKeywordsProbability: Number(Math.max(0.15, Math.min(0.95, ratio)).toFixed(2)),
            category: score === 3 ? 'full_mark_scheme' : score >= 1 ? (rawText.trim().slice(0, 48) || 'partial_keywords') : 'missing_keywords',
          };
        },
      });
      soundFx.playSuccess();
      setGradeResults((prev) => ({ ...prev, [qId]: data }));
    } catch (err) {
      setWbError(err instanceof Error ? err.message : 'Rubric grading failed');
    } finally {
      setGradingId(null);
    }
  };

  const handleLogMistake = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mistakeForm.topic.trim() || !mistakeForm.question.trim() || !mistakeForm.fixRule.trim()) return;
    soundFx.playSuccess();
    const entry = {
      id: `m-${Date.now()}`,
      subject: mistakeForm.subject,
      topic: mistakeForm.topic.trim(),
      question: mistakeForm.question.trim(),
      reason: mistakeForm.reason.trim() || 'Missed mark-scheme detail',
      fixRule: mistakeForm.fixRule.trim(),
      marksLost: mistakeForm.marksLost,
      resolved: false,
      createdAt: today,
    };
    updateState((prev) => ({ ...prev, mistakes: [entry, ...prev.mistakes] }));
    setMistakeForm((p) => ({ ...p, topic: '', question: '', reason: '', fixRule: '' }));
  };

  const handleConvertMistakeToCard = (mistakeId: string) => {
    const target = state.mistakes.find((m) => m.id === mistakeId);
    if (!target) return;
    soundFx.playSuccess();
    const fc = mistakeToFlashcard(target, today);
    updateState((prev) => ({
      ...prev,
      flashcards: prev.flashcards.some((c) => c.id === fc.id) ? prev.flashcards : [fc, ...prev.flashcards],
    }));
    setTab('flashcards');
  };

  const handleReviewCard = (quality: 1 | 3 | 4 | 5) => {
    if (!activeCard) return;
    if (quality >= 4) soundFx.playSuccess();
    else soundFx.playDockTap();
    const updated = reviewFlashcardSM2(activeCard, quality, today);
    updateState((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) => (c.id === updated.id ? updated : c)),
    }));
    setFlipped(false);
    setCardIndex((i) => i + 1);
  };

  const handleAddFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardForm.front.trim() || !cardForm.back.trim()) return;
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      flashcards: [
        {
          id: `fc-${Date.now()}`,
          subject: cardForm.subject,
          topic: cardForm.topic.trim() || 'General',
          front: cardForm.front.trim(),
          back: cardForm.back.trim(),
          intervalDays: 1,
          easeFactor: 250,
          reps: 0,
          dueAt: today,
        },
        ...prev.flashcards,
      ],
    }));
    setCardForm((p) => ({ ...p, topic: '', front: '', back: '' }));
    setCardIndex(0);
    setFlipped(false);
  };

  return (
    <div className="p-5 space-y-4 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">Workbooks, Mistake Log & Spaced Flashcards</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Custom problem sets · Calibrated AI rubric grader · Why I lost marks · Past-paper keyword vault
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10">
          {(
            [
              ['workbook', 'Workbook Maker'],
              ['mistakes', 'Mistake Log'],
              ['flashcards', 'Flashcards'],
              ['past-papers', 'Past Papers'],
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

      {wbError && <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{wbError}</p>}

      {tab === 'workbook' && (
        <div className="space-y-4">
          <form onSubmit={handleGenerateWorkbook} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 flex flex-wrap items-end gap-3 no-print">
            <label className="text-xs space-y-1">
              <span>Subject</span>
              <select
                value={wbForm.subject}
                onChange={(e) => setWbForm((p) => ({ ...p, subject: e.target.value as SubjectCode }))}
                className="block rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-xs space-y-1 flex-1 min-w-[180px]">
              <span>Topic</span>
              <input
                value={wbForm.topic}
                onChange={(e) => setWbForm((p) => ({ ...p, topic: e.target.value }))}
                className="block w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
              />
            </label>
            <button
              type="submit"
              disabled={wbBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {wbBusy ? 'Generating...' : 'Generate Problem Set'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Workbook
            </button>
          </form>

          <div className="space-y-3">
            {visibleWorkbook.length === 0 ? (
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-900/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No workbook questions yet. Enter a topic above and click &quot;Generate Problem Set&quot; to build an exam-ready O Level worksheet.
              </div>
            ) : (
              visibleWorkbook.map((q, idx) => {
                const grade = gradeResults[q.id];
                return (
                  <div key={q.id} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Q{idx + 1} · {q.subject} · {q.topic} · Command: {q.commandWord}</span>
                      <span className="font-mono font-semibold">[{q.marks} marks]</span>
                    </div>
                    <p className="text-sm font-medium leading-relaxed">{q.prompt}</p>
                    <textarea
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      placeholder="Write your O Level exam answer here (include units & keywords)..."
                      rows={2}
                      className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800/80 p-2.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2 no-print">
                      <button
                        type="button"
                        disabled={gradingId === q.id || !(answers[q.id] || '').trim()}
                        onClick={() => void handleGradeAnswer(q.id, q.subject, q.prompt, q.markSchemeKeywords)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                      >
                        {gradingId === q.id ? 'Grading...' : 'Grade with AI Rubric'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playFlip();
                          setRevealed((p) => ({ ...p, [q.id]: !p[q.id] }));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium cursor-pointer"
                      >
                        {revealed[q.id] ? 'Hide Mark Scheme' : 'Reveal Mark Scheme'}
                      </button>
                    </div>
                    {grade && (
                      <div className="rounded-lg bg-sky-500/10 border border-sky-500/25 p-2.5 text-xs flex flex-wrap items-center gap-4">
                        <span className="font-mono font-semibold">
                          Rubric Score: {grade.rubricScore}/{3}
                        </span>
                        <span className="font-mono">
                          Keyword Confidence: {(grade.hitsKeywordsProbability * 100).toFixed(0)}%
                        </span>
                        <span>Diagnosis: {grade.category.replace(/_/g, ' ')}</span>
                      </div>
                    )}
                    {revealed[q.id] && (
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs space-y-1">
                        <p className="font-semibold">Mark-Scheme Keywords: {q.markSchemeKeywords.join(' · ')}</p>
                        <p>{q.workedSolution}</p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'mistakes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleLogMistake} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-2.5 text-xs">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-rose-500" />
              Why I Lost Marks
            </h4>
            <select
              value={mistakeForm.subject}
              onChange={(e) => setMistakeForm((p) => ({ ...p, subject: e.target.value as SubjectCode }))}
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              value={mistakeForm.topic}
              onChange={(e) => setMistakeForm((p) => ({ ...p, topic: e.target.value }))}
              placeholder="Topic (e.g., Electrolysis)"
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
            />
            <textarea
              value={mistakeForm.question}
              onChange={(e) => setMistakeForm((p) => ({ ...p, question: e.target.value }))}
              placeholder="Question missed..."
              rows={2}
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 p-2"
            />
            <input
              value={mistakeForm.reason}
              onChange={(e) => setMistakeForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Why marks were lost (e.g., forgot cm³ -> dm³)"
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
            />
            <input
              value={mistakeForm.fixRule}
              onChange={(e) => setMistakeForm((p) => ({ ...p, fixRule: e.target.value }))}
              placeholder="Fix rule for next time..."
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-rose-600 text-white py-2 font-medium hover:bg-rose-700 cursor-pointer"
            >
              Log Mistake
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {visibleMistakes.length === 0 ? (
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-900/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No mistake entries logged yet. Log missed marks on the left to convert them into active-recall drills.
              </div>
            ) : (
              visibleMistakes.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{m.subject} · {m.topic} · -{m.marksLost} marks</span>
                    <span>{m.resolved ? 'Resolved' : 'Active Trap'}</span>
                  </div>
                  <p className="text-sm font-medium">{m.question}</p>
                  <p className="text-xs text-rose-600 dark:text-rose-400">Cause: {m.reason}</p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Fix Rule: {m.fixRule}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleConvertMistakeToCard(m.id)}
                      className="px-3 py-1 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
                    >
                      Convert to Flashcard Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        updateState((prev) => ({
                          ...prev,
                          mistakes: prev.mistakes.map((x) => (x.id === m.id ? { ...x, resolved: !x.resolved } : x)),
                        }));
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {m.resolved ? 'Reopen' : 'Mark Resolved'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'flashcards' && (
        <div className="max-w-3xl mx-auto space-y-5 py-2">
          <form onSubmit={handleAddFlashcard} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-2.5 text-xs">
            <h4 className="text-sm font-semibold">+ Create Flashcard</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={cardForm.subject}
                onChange={(e) => setCardForm((p) => ({ ...p, subject: e.target.value as SubjectCode }))}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                value={cardForm.topic}
                onChange={(e) => setCardForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="Topic (e.g., Space Physics 5054.6)"
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={cardForm.front}
                onChange={(e) => setCardForm((p) => ({ ...p, front: e.target.value }))}
                placeholder="Front question or prompt..."
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
              <input
                value={cardForm.back}
                onChange={(e) => setCardForm((p) => ({ ...p, back: e.target.value }))}
                placeholder="Back mark-scheme answer..."
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
            >
              Add Flashcard to Deck
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Deck Size: {visibleFlashcards.length} cards · Due Queue: {dueCards.length}</span>
            <span>SM-2 Spaced Repetition</span>
          </div>

          {activeCard ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-slate-900/65 p-6 space-y-5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{activeCard.subject} · {activeCard.topic}</span>
                <span className="font-mono">Interval: {activeCard.intervalDays}d</span>
              </div>

              <div className="min-h-[120px] flex flex-col justify-center">
                <p className="text-base font-semibold leading-relaxed">{activeCard.front}</p>
                {flipped && (
                  <div className="mt-4 pt-4 border-t border-slate-900/10 dark:border-white/10 text-sm text-sky-700 dark:text-sky-300 whitespace-pre-wrap">
                    {activeCard.back}
                  </div>
                )}
              </div>

              {!flipped ? (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playFlip();
                    setFlipped(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  Reveal Answer
                </button>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  <button type="button" onClick={() => handleReviewCard(1)} className="py-2 rounded-xl bg-rose-600 text-white text-xs font-medium cursor-pointer">
                    Again (1d)
                  </button>
                  <button type="button" onClick={() => handleReviewCard(3)} className="py-2 rounded-xl bg-amber-600 text-white text-xs font-medium cursor-pointer">
                    Hard
                  </button>
                  <button type="button" onClick={() => handleReviewCard(4)} className="py-2 rounded-xl bg-sky-600 text-white text-xs font-medium cursor-pointer">
                    Good
                  </button>
                  <button type="button" onClick={() => handleReviewCard(5)} className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium cursor-pointer">
                    Easy
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-center text-xs text-slate-500 py-6">
              No flashcards in deck yet. Create a card above, convert a Mistake Log item, or extract cards in STEM Shorts.
            </p>
          )}
        </div>
      )}

      {tab === 'past-papers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {PAST_PAPERS_VAULT.map((pp) => (
            <div key={pp.id} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{pp.subject}</span>
                <span className="font-mono">{pp.code}</span>
              </div>
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                <BookOpenCheck className="w-4 h-4 text-sky-500" />
                {pp.topic}
              </h4>
              <p className="text-xs font-mono text-sky-700 dark:text-sky-300">
                Mark-Scheme Keywords: {pp.keywords.join(' · ')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">{pp.examinerTip}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
