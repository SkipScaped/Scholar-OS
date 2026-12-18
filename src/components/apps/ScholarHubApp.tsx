import React, { useMemo, useState } from 'react';
import { Award, BookmarkCheck, CalendarClock, CheckSquare, ChevronDown, ChevronUp, Plus, ShieldAlert, TrendingUp } from 'lucide-react';
import { COMMAND_WORDS, GCE_SYLLABUS_PAPERS, NIGHT_BEFORE_CHECKLIST } from '../../data/scholarSeed';
import {
  getTailoredHubCopy,
} from '../../utils/academicProfile';
import { computeSubjectAnalytics, type ConfidenceLevel, type SubjectCode } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';

interface ScholarHubAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onOpenApp: (appId: string) => void;
  onOpenAcademicProfile?: () => void;
}

const SUBJECTS: SubjectCode[] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];

export const ScholarHubApp: React.FC<ScholarHubAppProps> = ({
  state,
  updateState,
  onOpenApp,
  onOpenAcademicProfile,
}) => {
  const hubCopy = useMemo(() => getTailoredHubCopy(state.academicProfile), [state.academicProfile]);
  const [tab, setTab] = useState<'overview' | 'analytics' | 'syllabus' | 'commands' | 'checklists'>('overview');
  const [syllabusFilter, setSyllabusFilter] = useState<SubjectCode | 'All' | 'Studying'>('All');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [scoreForm, setScoreForm] = useState({
    subject: 'Physics' as SubjectCode,
    paper: 'Paper 2',
    topic: '',
    score: '',
    maxScore: '80',
    targetGrade: 'A*',
  });
  const [examForm, setExamForm] = useState({
    subject: 'Physics' as SubjectCode,
    paper: '5054/12 MCQ',
    examDate: '2027-05-20',
    targetGrade: 'A*',
  });

  const analytics = useMemo(() => computeSubjectAnalytics(state.testScores), [state.testScores]);
  const visibleAnalytics = useMemo(() => {
    if (!state.studyFocusOnly) return analytics;
    return analytics.filter((a) => state.activeSubjects.includes(a.subject));
  }, [analytics, state.studyFocusOnly, state.activeSubjects]);

  const dueCardsCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return state.flashcards.filter(
      (c) => c.dueAt <= today && (!state.studyFocusOnly || state.activeSubjects.includes(c.subject)),
    ).length;
  }, [state.flashcards, state.studyFocusOnly, state.activeSubjects]);

  const unresolvedMistakes = useMemo(
    () =>
      state.mistakes.filter(
        (m) => !m.resolved && (!state.studyFocusOnly || state.activeSubjects.includes(m.subject)),
      ).length,
    [state.mistakes, state.studyFocusOnly, state.activeSubjects],
  );

  const visibleExams = useMemo(() => {
    if (!state.studyFocusOnly) return state.exams;
    return state.exams.filter((e) => state.activeSubjects.includes(e.subject));
  }, [state.exams, state.studyFocusOnly, state.activeSubjects]);

  const visibleScores = useMemo(() => {
    if (!state.studyFocusOnly) return state.testScores;
    return state.testScores.filter((s) => state.activeSubjects.includes(s.subject));
  }, [state.testScores, state.studyFocusOnly, state.activeSubjects]);

  const studyingTopics = useMemo(
    () => state.syllabus.filter((t) => state.studyingTopicIds.includes(t.id)),
    [state.syllabus, state.studyingTopicIds],
  );

  const filteredSyllabus = useMemo(() => {
    let base = state.syllabus;
    if (state.studyFocusOnly) {
      base = base.filter((t) => state.activeSubjects.includes(t.subject));
    }
    if (syllabusFilter === 'Studying') {
      return base.filter((t) => state.studyingTopicIds.includes(t.id));
    }
    if (syllabusFilter !== 'All') {
      return base.filter((t) => t.subject === syllabusFilter);
    }
    return base;
  }, [state.syllabus, state.studyFocusOnly, state.activeSubjects, syllabusFilter, state.studyingTopicIds]);

  const daysUntil = (dateStr: string) => {
    const diff = new Date(dateStr).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  const toggleActiveSubject = (subj: SubjectCode) => {
    soundFx.playDockTap();
    updateState((prev) => {
      const exists = prev.activeSubjects.includes(subj);
      if (exists && prev.activeSubjects.length === 1) return prev;
      const next = exists
        ? prev.activeSubjects.filter((s) => s !== subj)
        : [...prev.activeSubjects, subj];
      return { ...prev, activeSubjects: next };
    });
  };

  const toggleStudyingTopic = (topicId: string) => {
    soundFx.playDockTap();
    updateState((prev) => {
      const exists = prev.studyingTopicIds.includes(topicId);
      return {
        ...prev,
        studyingTopicIds: exists
          ? prev.studyingTopicIds.filter((id) => id !== topicId)
          : [...prev.studyingTopicIds, topicId],
      };
    });
  };

  const handleCycleConfidence = (id: string) => {
    soundFx.playDockTap();
    const order: ConfidenceLevel[] = ['red', 'amber', 'green'];
    updateState((prev) => ({
      ...prev,
      syllabus: prev.syllabus.map((item) => {
        if (item.id !== id) return item;
        const nextIdx = (order.indexOf(item.confidence) + 1) % order.length;
        return { ...item, confidence: order[nextIdx] };
      }),
    }));
  };

  const handleAddScore = (e: React.FormEvent) => {
    e.preventDefault();
    const scoreNum = Number(scoreForm.score);
    const maxNum = Number(scoreForm.maxScore);
    if (!scoreForm.topic.trim() || !scoreForm.score.trim() || !Number.isFinite(scoreNum) || !Number.isFinite(maxNum) || maxNum <= 0) {
      return;
    }
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      testScores: [
        {
          id: `ts-${Date.now()}`,
          subject: scoreForm.subject,
          paper: scoreForm.paper.trim() || 'Paper 2',
          topic: scoreForm.topic.trim(),
          score: Math.max(0, Math.min(scoreNum, maxNum)),
          maxScore: maxNum,
          targetGrade: scoreForm.targetGrade,
          takenOn: new Date().toISOString().slice(0, 10),
        },
        ...prev.testScores,
      ],
    }));
    setScoreForm((prev) => ({ ...prev, topic: '', score: '' }));
  };

  const handleAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examForm.paper.trim() || !examForm.examDate) return;
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      exams: [
        ...prev.exams,
        {
          id: `ex-${Date.now()}`,
          subject: examForm.subject,
          paper: examForm.paper.trim(),
          examDate: examForm.examDate,
          targetGrade: examForm.targetGrade,
        },
      ],
    }));
  };

  const selectedPaperMeta =
    syllabusFilter !== 'All' && syllabusFilter !== 'Studying'
      ? GCE_SYLLABUS_PAPERS[syllabusFilter]
      : null;

  return (
    <div className="p-5 space-y-5 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold tracking-tight">{hubCopy.heading}</h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{hubCopy.subtitle}</span>
            {onOpenAcademicProfile && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    onOpenAcademicProfile();
                  }}
                  className="text-sky-600 dark:text-sky-400 hover:underline font-medium cursor-pointer whitespace-nowrap"
                >
                  Change profile
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10 overflow-x-auto max-w-full">
          {(
            [
              ['overview', 'Overview'],
              ['analytics', 'Scores & Grades'],
              ['syllabus', hubCopy.syllabusTabLabel],
              ['commands', 'Command Words'],
              ['checklists', 'Pre-Exam'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setTab(id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Study Focus Bar */}
      <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-700 dark:text-slate-200 mr-1">Currently Studying:</span>
          {SUBJECTS.map((subj) => {
            const active = state.activeSubjects.includes(subj);
            return (
              <button
                key={subj}
                type="button"
                onClick={() => toggleActiveSubject(subj)}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900/10 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                {subj}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={state.studyFocusOnly}
            onChange={(e) => {
              soundFx.playDockTap();
              updateState((prev) => ({ ...prev, studyFocusOnly: e.target.checked }));
            }}
          />
          <span className="font-medium">Show only what I&apos;m currently studying</span>
        </label>
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleAnalytics.map((item) => (
              <div
                key={item.subject}
                className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{item.subject}</span>
                  <span className="font-mono">{item.attempts} tests</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold tabular-nums">
                    {item.attempts > 0 ? `${item.averagePct}%` : '—'}
                  </span>
                  <span className="text-sm font-semibold text-sky-600 dark:text-sky-400">
                    Grade {item.projectedGrade}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {item.attempts > 0 ? `Focus: ${item.weakestTopic}` : 'Log a test score to track'}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold flex items-center gap-2">
                  <BookmarkCheck className="w-4 h-4 text-sky-500" />
                  Currently Studying Units ({studyingTopics.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setTab('syllabus')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  Pick Units in {hubCopy.syllabusTabLabel}
                </button>
              </div>

              {studyingTopics.length === 0 ? (
                <div className="py-5 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <p>No specific topics pinned yet.</p>
                  <button
                    type="button"
                    onClick={() => setTab('syllabus')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
                  >
                    Browse {hubCopy.syllabusTabLabel}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {studyingTopics.map((topic) => (
                    <div key={topic.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-slate-500 dark:text-slate-400">
                          {topic.subject} · {topic.code} · {topic.paperFocus}
                        </p>
                        <p className="text-sm font-semibold truncate">{topic.title}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleStudyingTopic(topic.id)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs hover:bg-rose-500/15 cursor-pointer shrink-0"
                      >
                        Done
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-semibold flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-sky-500" />
                    Exam Countdowns
                  </h5>
                  <button
                    type="button"
                    onClick={() => setTab('checklists')}
                    className="text-xs text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    + Add Exam Date
                  </button>
                </div>
                {visibleExams.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {hubCopy.emptyExamsHint}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {visibleExams.map((exam) => (
                      <div key={exam.id} className="py-2 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-medium">{exam.subject} · {exam.paper}</p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {exam.examDate} · Target {exam.targetGrade}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums shrink-0">
                          {daysUntil(exam.examDate)} days left
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                Daily Revision Queue
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/10 dark:border-white/10">
                  <span>Flashcards Due Today</span>
                  <span className="font-mono font-semibold tabular-nums">{dueCardsCount}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/10 dark:border-white/10">
                  <span>Active Mistake Logs</span>
                  <span className="font-mono font-semibold tabular-nums">{unresolvedMistakes}</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span>Saved Notes & Cheat Sheets</span>
                  <span className="font-mono font-semibold tabular-nums">{state.notes.length}</span>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenApp('workbook')}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Workbooks
                </button>
                <button
                  type="button"
                  onClick={() => onOpenApp('study-maxer')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium hover:bg-slate-900/20 dark:hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Study-Maxer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleAddScore} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-500" />
              Log Past Paper / Test Score
            </h4>
            <div className="space-y-2 text-xs">
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Subject</span>
                <select
                  value={scoreForm.subject}
                  onChange={(e) => setScoreForm((p) => ({ ...p, subject: e.target.value as SubjectCode }))}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Paper Component</span>
                <input
                  value={scoreForm.paper}
                  onChange={(e) => setScoreForm((p) => ({ ...p, paper: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Topic Tested</span>
                <input
                  value={scoreForm.topic}
                  onChange={(e) => setScoreForm((p) => ({ ...p, topic: e.target.value }))}
                  placeholder="e.g., Space Physics or Mole Calculations"
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-slate-600 dark:text-slate-300">Score</span>
                  <input
                    type="number"
                    value={scoreForm.score}
                    onChange={(e) => setScoreForm((p) => ({ ...p, score: e.target.value }))}
                    placeholder="e.g. 68"
                    className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600 dark:text-slate-300">Max Marks</span>
                  <input
                    type="number"
                    value={scoreForm.maxScore}
                    onChange={(e) => setScoreForm((p) => ({ ...p, maxScore: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 text-xs font-medium text-white hover:bg-sky-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Test Result
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
            <h4 className="text-sm font-semibold">Score History & Target Gap</h4>
            {visibleScores.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No test scores logged yet. Enter a past-paper or mock score on the left to compute projected grades.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Subject · Paper</th>
                      <th className="py-2 pr-3">Topic</th>
                      <th className="py-2 pr-3 text-right">Marks</th>
                      <th className="py-2 text-right">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {visibleScores.map((s) => {
                      const pct = Math.round((s.score / s.maxScore) * 100);
                      return (
                        <tr key={s.id}>
                          <td className="py-2 pr-3 font-mono tabular-nums text-slate-500">{s.takenOn}</td>
                          <td className="py-2 pr-3 font-medium">{s.subject} · {s.paper}</td>
                          <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{s.topic}</td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">{s.score}/{s.maxScore}</td>
                          <td className="py-2 text-right font-mono font-semibold tabular-nums">{pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'syllabus' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10">
              {(['All', 'Studying', ...SUBJECTS] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setSyllabusFilter(filter);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    syllabusFilter === filter
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {filter === 'All'
                    ? 'All GCE Syllabi'
                    : filter === 'Studying'
                    ? `Studying Now (${state.studyingTopicIds.length})`
                    : `${filter} (${GCE_SYLLABUS_PAPERS[filter].syllabusCode})`}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Pin units you are currently studying and cycle Red → Amber → Green mastery
            </span>
          </div>

          {selectedPaperMeta && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-sky-800 dark:text-sky-200">
                  {selectedPaperMeta.edition} · Code {selectedPaperMeta.syllabusCode}
                </span>
                <span className="text-slate-600 dark:text-slate-300">Official Exam Assessment Papers</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {selectedPaperMeta.papers.map((p) => (
                  <div key={p.name} className="rounded-lg bg-white/75 dark:bg-slate-900/60 p-2.5 text-xs">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 font-mono">
                      {p.duration} · {p.marks} · {p.weight}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredSyllabus.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No syllabus chapters match this filter. Pin chapters with &quot;Study Now&quot; to focus your desktop.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredSyllabus.map((topic) => {
                const isStudying = state.studyingTopicIds.includes(topic.id);
                const expanded = Boolean(expandedTopics[topic.id]);
                const badge =
                  topic.confidence === 'green'
                    ? { label: 'READY', cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15' }
                    : topic.confidence === 'amber'
                    ? { label: 'REVIEW', cls: 'text-amber-700 dark:text-amber-300 bg-amber-500/15' }
                    : { label: 'URGENT', cls: 'text-rose-700 dark:text-rose-300 bg-rose-500/15' };
                return (
                  <div
                    key={topic.id}
                    className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {topic.subject} · {topic.code} · {topic.paperFocus}
                        </p>
                        <p className="text-sm font-semibold leading-snug">{topic.title}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleStudyingTopic(topic.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                            isStudying
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-900/10 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isStudying ? 'Studying' : 'Pin Study'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCycleConfidence(topic.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap cursor-pointer ${badge.cls}`}
                        >
                          {badge.label}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTopics((prev) => ({ ...prev, [topic.id]: !prev[topic.id] }))
                      }
                      className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {expanded ? 'Hide subtopics' : `${topic.subtopics.length} official syllabus subtopics`}
                    </button>

                    {expanded && (
                      <ul className="pt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-900/10 dark:border-white/10">
                        {topic.subtopics.map((sub) => (
                          <li key={sub} className="leading-relaxed">• {sub}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'commands' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {COMMAND_WORDS.map((item) => (
            <div
              key={item.word}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-sky-700 dark:text-sky-300">{item.word}</h4>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{item.marks}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{item.meaning}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'checklists' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-sky-500" />
              Night-Before & Exam Morning Protocol
            </h4>
            <div className="space-y-2">
              {NIGHT_BEFORE_CHECKLIST.map((text, idx) => {
                const key = `night-${idx}`;
                const checked = Boolean(state.checklistDone[key]);
                return (
                  <label
                    key={key}
                    className="flex items-start gap-2.5 text-xs p-2 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        soundFx.playDockTap();
                        updateState((prev) => ({
                          ...prev,
                          checklistDone: { ...prev.checklistDone, [key]: !checked },
                        }));
                      }}
                      className="mt-0.5 rounded"
                    />
                    <span className={checked ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}>
                      {text}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleAddExam} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              Add Exam Countdown Date
            </h4>
            <div className="space-y-2 text-xs">
              <select
                value={examForm.subject}
                onChange={(e) => setExamForm((p) => ({ ...p, subject: e.target.value as SubjectCode }))}
                className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                value={examForm.paper}
                onChange={(e) => setExamForm((p) => ({ ...p, paper: e.target.value }))}
                placeholder="Paper code (e.g., 5054/12 MCQ)"
                className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
              <input
                type="date"
                value={examForm.examDate}
                onChange={(e) => setExamForm((p) => ({ ...p, examDate: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-sky-600 text-white py-2 font-medium hover:bg-sky-700 cursor-pointer"
              >
                Add Countdown
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
