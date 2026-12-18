import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Plus, Sparkles, Trash2, Volume2, VolumeX } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ScheduleBlock, StudyTask } from '../../data/scholarSeed';
import { runUnifiedJson } from '../../utils/localLlm';
import type { SubjectCode } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';
import { WorkspaceConnectCard } from '../WorkspaceConnectCard';

interface StudyMaxerAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  user: User | null;
  workspaceToken: string | null;
  onGoogleSignIn: () => void;
  isSigningIn: boolean;
}

const SUBJECTS: Array<SubjectCode | 'General'> = [
  'Physics',
  'Chemistry',
  'Computer Science',
  'Mathematics',
  'General',
];

const POMODORO_PRESETS = [
  { id: '25-5', label: '25 / 5 Sprint', focusMin: 25, breakMin: 5 },
  { id: '50-10', label: '50 / 10 Deep Work', focusMin: 50, breakMin: 10 },
  { id: '90-20', label: '90 / 20 Ultradian', focusMin: 90, breakMin: 20 },
] as const;

export const StudyMaxerApp: React.FC<StudyMaxerAppProps> = ({
  state,
  updateState,
  user,
  workspaceToken,
  onGoogleSignIn,
  isSigningIn,
}) => {
  const [tab, setTab] = useState<'schedule' | 'pomodoro' | 'tasks' | 'calendar' | 'gtasks'>('schedule');

  // AI Study-Maxing form (empty until student shares their own concerns)
  const [concerns, setConcerns] = useState('');
  const [weakTopics, setWeakTopics] = useState('');
  const [hobbies, setHobbies] = useState('');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('22:30');
  const [examDays, setExamDays] = useState('45');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [strategySummary, setStrategySummary] = useState<string | null>(null);
  const [principles, setPrinciples] = useState<string[]>([]);

  // Manual block addition
  const [manualBlock, setManualBlock] = useState({
    timeRange: '18:30 – 19:15',
    title: '',
    category: 'Past Paper' as ScheduleBlock['category'],
    subject: 'Physics',
    technique: 'Timed questions + red-pen correction',
  });

  // Pomodoro timer state
  const [presetId, setPresetId] = useState<(typeof POMODORO_PRESETS)[number]['id']>('50-10');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(50 * 60);
  const [running, setRunning] = useState(false);
  const [ambientOn, setAmbientOn] = useState(false);
  const [sessionsCompleted, setSessionsCompleted] = useState(0);

  // Local To-Do builder state
  const [taskForm, setTaskForm] = useState({
    title: '',
    subject: 'Physics' as SubjectCode | 'General',
    dueDate: new Date().toISOString().slice(0, 10),
    priority: 'high' as StudyTask['priority'],
  });

  // Google Calendar state
  const [calEvents, setCalEvents] = useState<
    Array<{ id: string; summary?: string; start?: { dateTime?: string; date?: string } }>
  >([]);
  const [calBusy, setCalBusy] = useState(false);
  const [calNotice, setCalNotice] = useState<string | null>(null);
  const [confirmPushCal, setConfirmPushCal] = useState(false);
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState<{ id: string; summary: string } | null>(null);

  // Google Tasks state
  const [taskLists, setTaskLists] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedListId, setSelectedListId] = useState('@default');
  const [gTasks, setGTasks] = useState<
    Array<{ id: string; title: string; status: 'needsAction' | 'completed'; due?: string }>
  >([]);
  const [gtBusy, setGtBusy] = useState(false);
  const [gtNotice, setGtNotice] = useState<string | null>(null);
  const [confirmPushTasks, setConfirmPushTasks] = useState(false);
  const [pendingDeleteGTask, setPendingDeleteGTask] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        soundFx.playPomodoroBell();
        const preset = POMODORO_PRESETS.find((p) => p.id === presetId) ?? POMODORO_PRESETS[1];
        if (phase === 'focus') {
          setSessionsCompleted((c) => c + 1);
          setPhase('break');
          return preset.breakMin * 60;
        }
        setPhase('focus');
        return preset.focusMin * 60;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, phase, presetId]);

  useEffect(() => {
    return () => {
      soundFx.stopAmbient();
    };
  }, []);

  const selectPreset = (id: (typeof POMODORO_PRESETS)[number]['id']) => {
    soundFx.playDockTap();
    const preset = POMODORO_PRESETS.find((p) => p.id === id) ?? POMODORO_PRESETS[1];
    setPresetId(id);
    setRunning(false);
    setPhase('focus');
    setSecondsLeft(preset.focusMin * 60);
  };

  const formatClock = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleGenerateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!concerns.trim()) return;
    setAiBusy(true);
    setAiError(null);
    type RawBlock = { timeRange?: string; title?: string; category?: string; subject?: string; technique?: string };
    type SchedulePayload = { strategySummary?: string; studyMaxPrinciples?: string[]; blocks?: RawBlock[] };
    try {
      const { data } = await runUnifiedJson<SchedulePayload>({
        state,
        prompt: `Return JSON only: {"strategySummary":"...","studyMaxPrinciples":["..."],"blocks":[{"timeRange":"16:00 - 17:00","title":"...","category":"Deep Study","subject":"Physics","technique":"..."}]}. Build a balanced O Level daily timetable between ${wakeTime} and ${sleepTime} (${Number(examDays) || 45} days to exams). Concerns: ${concerns}. Weak topics: ${weakTopics || 'General'}. Hobbies: ${hobbies || 'Short walk'}.`,
        maxNewTokens: 280,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/schedule', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              concerns,
              weakTopics,
              hobbies,
              wakeTime,
              sleepTime,
              examCountdownDays: Number(examDays) || 45,
            }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Failed to build schedule');
          return payload as SchedulePayload;
        },
        parseFallback: (rawText) => {
          const focusTopic = weakTopics.trim() || state.activeSubjects[0] || 'Core O Level Topics';
          const hobbyLabel = hobbies.trim() || 'Protected Hobby & Recharge';
          return {
            strategySummary:
              rawText.trim() ||
              `Balanced plan anchored around ${wakeTime}–${sleepTime}, targeting ${focusTopic} with protected hobby time (${hobbyLabel}).`,
            studyMaxPrinciples: [
              'Start with highest-friction weak topic while energy is fresh',
              'Use active recall + red-pen mark-scheme correction instead of passive rereading',
              `Protect daily recovery (${hobbyLabel}) to prevent burnout`,
            ],
            blocks: [
              {
                timeRange: `${wakeTime} – +50m`,
                title: `Warm-up Active Recall: ${focusTopic}`,
                category: 'Active Recall',
                subject: state.activeSubjects[0] || 'Physics',
                technique: 'Flashcards + quick blurting',
              },
              {
                timeRange: '16:30 – 17:20',
                title: `Deep Focus: ${focusTopic}`,
                category: 'Deep Study',
                subject: state.activeSubjects[0] || 'Physics',
                technique: '50/10 sprint + worked examples',
              },
              {
                timeRange: '17:30 – 18:15',
                title: hobbyLabel,
                category: 'Hobby',
                subject: 'General',
                technique: 'Screen-free recovery block',
              },
              {
                timeRange: '19:00 – 19:50',
                title: 'Timed Past-Paper Questions',
                category: 'Past Paper',
                subject: state.activeSubjects[1] || 'Chemistry',
                technique: 'Mark strictly & log lost marks',
              },
              {
                timeRange: `Before ${sleepTime}`,
                title: 'Light Mistake-Log Review & Wind Down',
                category: 'Rest',
                subject: 'General',
                technique: '10-minute recall check before sleep',
              },
            ],
          };
        },
      });
      soundFx.playSuccess();
      const blocks: ScheduleBlock[] = (data.blocks || []).map((b, idx) => {
        const validCats: ScheduleBlock['category'][] = [
          'Deep Study',
          'Active Recall',
          'Past Paper',
          'Hobby',
          'Rest',
        ];
        const matchedCat =
          validCats.find((c) => c.toLowerCase() === (b.category || '').toLowerCase()) ?? 'Deep Study';
        return {
          id: `sb-ai-${Date.now()}-${idx}`,
          timeRange: b.timeRange || '16:00 – 17:00',
          title: b.title || 'Focused Revision Block',
          category: matchedCat,
          subject: b.subject || 'General',
          technique: b.technique || 'Active recall + mark scheme check',
        };
      });
      if (blocks.length > 0) {
        updateState((prev) => ({ ...prev, schedule: blocks }));
      }
      setStrategySummary(data.strategySummary || null);
      setPrinciples(Array.isArray(data.studyMaxPrinciples) ? data.studyMaxPrinciples : []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Schedule generation unavailable offline');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddManualBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBlock.title.trim()) return;
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      schedule: [
        ...prev.schedule,
        {
          id: `sb-${Date.now()}`,
          ...manualBlock,
        },
      ],
    }));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    soundFx.playSuccess();
    updateState((prev) => ({
      ...prev,
      tasks: [
        {
          id: `task-${Date.now()}`,
          title: taskForm.title.trim(),
          subject: taskForm.subject,
          dueDate: taskForm.dueDate,
          priority: taskForm.priority,
          completed: false,
        },
        ...prev.tasks,
      ],
    }));
    setTaskForm((prev) => ({ ...prev, title: '' }));
  };

  const loadCalendarEvents = async () => {
    if (!workspaceToken) return;
    setCalBusy(true);
    setCalNotice(null);
    try {
      const timeMin = new Date().toISOString();
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
          timeMin,
        )}&maxResults=12&singleEvents=true&orderBy=startTime`,
        { headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to read Google Calendar');
      setCalEvents(data.items ?? []);
    } catch (err) {
      setCalNotice(err instanceof Error ? err.message : 'Calendar sync failed');
    } finally {
      setCalBusy(false);
    }
  };

  const pushScheduleToCalendar = async () => {
    if (!workspaceToken) return;
    setCalBusy(true);
    setCalNotice(null);
    setConfirmPushCal(false);
    try {
      const today = new Date();
      let created = 0;
      for (let i = 0; i < Math.min(state.schedule.length, 5); i++) {
        const block = state.schedule[i];
        const startHour = 9 + i * 2;
        const start = new Date(today);
        start.setHours(startHour, 0, 0, 0);
        const end = new Date(start.getTime() + 50 * 60 * 1000);
        const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${workspaceToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            summary: `[Scholar OS] ${block.title}`,
            description: `${block.subject} · ${block.category}\nTechnique: ${block.technique}`,
            start: { dateTime: start.toISOString() },
            end: { dateTime: end.toISOString() },
          }),
        });
        if (res.ok) created++;
      }
      soundFx.playSuccess();
      setCalNotice(`Created ${created} study block events on your primary Google Calendar.`);
      await loadCalendarEvents();
    } catch (err) {
      setCalNotice(err instanceof Error ? err.message : 'Failed to create calendar events');
    } finally {
      setCalBusy(false);
    }
  };

  const confirmDeleteCalendarEvent = async () => {
    if (!workspaceToken || !pendingDeleteEvent) return;
    setCalBusy(true);
    try {
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${pendingDeleteEvent.id}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      if (!res.ok) throw new Error('Delete failed');
      setCalEvents((prev) => prev.filter((ev) => ev.id !== pendingDeleteEvent.id));
      setCalNotice(`Deleted "${pendingDeleteEvent.summary}" from Google Calendar.`);
      setPendingDeleteEvent(null);
    } catch (err) {
      setCalNotice(err instanceof Error ? err.message : 'Failed to delete calendar event');
    } finally {
      setCalBusy(false);
    }
  };

  const loadGoogleTasks = async (listId = selectedListId) => {
    if (!workspaceToken) return;
    setGtBusy(true);
    setGtNotice(null);
    try {
      const listsRes = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
        headers: { Authorization: `Bearer ${workspaceToken}` },
      });
      const listsData = await listsRes.json();
      if (!listsRes.ok) throw new Error(listsData.error?.message || 'Failed to read task lists');
      const lists = (listsData.items ?? []) as Array<{ id: string; title: string }>;
      setTaskLists(lists);
      const effectiveList = lists.some((l) => l.id === listId) ? listId : lists[0]?.id ?? '@default';
      setSelectedListId(effectiveList);

      const tasksRes = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(effectiveList)}/tasks?maxResults=20`,
        { headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      const tasksData = await tasksRes.json();
      if (!tasksRes.ok) throw new Error(tasksData.error?.message || 'Failed to read Google Tasks');
      setGTasks(tasksData.items ?? []);
    } catch (err) {
      setGtNotice(err instanceof Error ? err.message : 'Google Tasks load failed');
    } finally {
      setGtBusy(false);
    }
  };

  const pushLocalTasksToGoogle = async () => {
    if (!workspaceToken) return;
    setGtBusy(true);
    setConfirmPushTasks(false);
    setGtNotice(null);
    try {
      const openTasks = state.tasks.filter((t) => !t.completed).slice(0, 6);
      let pushed = 0;
      for (const task of openTasks) {
        const res = await fetch(
          `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(selectedListId)}/tasks`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${workspaceToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: `[${task.subject}] ${task.title}`,
              notes: `Priority: ${task.priority} · Scholar OS`,
            }),
          },
        );
        if (res.ok) pushed++;
      }
      soundFx.playSuccess();
      setGtNotice(`Added ${pushed} tasks to Google Tasks.`);
      await loadGoogleTasks(selectedListId);
    } catch (err) {
      setGtNotice(err instanceof Error ? err.message : 'Failed to push tasks');
    } finally {
      setGtBusy(false);
    }
  };

  const toggleGTaskStatus = async (task: { id: string; status: 'needsAction' | 'completed' }) => {
    if (!workspaceToken) return;
    const nextStatus = task.status === 'completed' ? 'needsAction' : 'completed';
    try {
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(selectedListId)}/tasks/${task.id}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${workspaceToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      if (res.ok) {
        soundFx.playDockTap();
        setGTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
      }
    } catch {
      // ignore
    }
  };

  const confirmDeleteGTask = async () => {
    if (!workspaceToken || !pendingDeleteGTask) return;
    setGtBusy(true);
    try {
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(selectedListId)}/tasks/${pendingDeleteGTask.id}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      if (!res.ok) throw new Error('Delete failed');
      setGTasks((prev) => prev.filter((t) => t.id !== pendingDeleteGTask.id));
      setGtNotice(`Deleted "${pendingDeleteGTask.title}" from Google Tasks.`);
      setPendingDeleteGTask(null);
    } catch (err) {
      setGtNotice(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setGtBusy(false);
    }
  };

  return (
    <div className="p-5 space-y-5 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">Study-Maxer, Focus Timer & Workspace Sync</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            AI timetable balancer with hobbies · Deep-work Pomodoro · Google Calendar & Tasks
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10 overflow-x-auto max-w-full">
          {(
            [
              ['schedule', 'AI Study-Maxer'],
              ['pomodoro', 'Focus Timer'],
              ['tasks', 'To-Do List'],
              ['calendar', 'Google Calendar'],
              ['gtasks', 'Google Tasks'],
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

      {tab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGenerateSchedule}
            className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs"
          >
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-500" />
              Tell AI Your Concerns & Hobbies
            </h4>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Concerns, Energy Pattern & Study Goals</span>
              <textarea
                rows={3}
                value={concerns}
                onChange={(e) => setConcerns(e.target.value)}
                placeholder="Describe your energy dips, exam stress, or subjects you want to prioritize..."
                aria-label="Study concerns"
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 p-2.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Weakest O Level Topics</span>
              <input
                value={weakTopics}
                onChange={(e) => setWeakTopics(e.target.value)}
                placeholder="e.g., Space Physics, Mole calculations, 2210 trace tables"
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-300">Protected Hobbies & Sports</span>
              <input
                value={hobbies}
                onChange={(e) => setHobbies(e.target.value)}
                placeholder="e.g., Football 45m, Music, Gaming break"
                className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Wake</span>
                <input
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1.5 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Sleep</span>
                <input
                  value={sleepTime}
                  onChange={(e) => setSleepTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1.5 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Exam Days</span>
                <input
                  type="number"
                  value={examDays}
                  onChange={(e) => setExamDays(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1.5 font-mono tabular-nums"
                />
              </label>
            </div>
            {aiError && <p className="text-rose-500">{aiError}</p>}
            <button
              type="submit"
              disabled={aiBusy}
              className="w-full py-2 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {aiBusy ? 'Optimizing Timetable...' : 'Generate Study-Maxing Timetable'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {strategySummary && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-sky-700 dark:text-sky-300">Balanced Study Strategy</p>
                <p className="leading-relaxed">{strategySummary}</p>
                {principles.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-200">
                    {principles.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Balanced Daily Routine</h4>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playSuccess();
                    const newTasks: StudyTask[] = state.schedule
                      .filter((b) => b.category !== 'Hobby' && b.category !== 'Rest')
                      .map((b, i) => ({
                        id: `task-sb-${Date.now()}-${i}`,
                        title: `${b.title} (${b.timeRange})`,
                        subject: (SUBJECTS.find((s) => s === b.subject) ?? 'General') as SubjectCode | 'General',
                        dueDate: new Date().toISOString().slice(0, 10),
                        priority: 'medium',
                        completed: false,
                      }));
                    updateState((prev) => ({ ...prev, tasks: [...newTasks, ...prev.tasks] }));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium hover:bg-slate-900/20 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Send Study Blocks to To-Do
                </button>
              </div>

              <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                {state.schedule.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No routine blocks added yet. Generate a balanced timetable on the left or add a manual study block below.
                  </p>
                ) : (
                  state.schedule.map((block) => (
                    <div key={block.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-mono text-sky-600 dark:text-sky-400">
                          {block.timeRange} · {block.category} · {block.subject}
                        </p>
                        <p className="text-sm font-semibold">{block.title}</p>
                        <p className="text-slate-600 dark:text-slate-300">{block.technique}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${block.title}`}
                        onClick={() =>
                          updateState((prev) => ({
                            ...prev,
                            schedule: prev.schedule.filter((s) => s.id !== block.id),
                          }))
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddManualBlock} className="pt-2 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <input
                  value={manualBlock.timeRange}
                  onChange={(e) => setManualBlock((p) => ({ ...p, timeRange: e.target.value }))}
                  placeholder="18:30 – 19:15"
                  className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
                />
                <input
                  value={manualBlock.title}
                  onChange={(e) => setManualBlock((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Block title"
                  className="sm:col-span-2 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium py-1.5 cursor-pointer"
                >
                  Add Block
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'pomodoro' && (
        <div className="max-w-xl mx-auto rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-6 text-center space-y-5">
          <div className="flex flex-wrap justify-center gap-2">
            {POMODORO_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  presetId === p.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
              {phase === 'focus' ? 'Deep Focus Sprint' : 'Recovery & Hobby Break'} · {sessionsCompleted} completed
            </p>
            <div className="text-6xl font-bold font-mono tabular-nums tracking-tight py-2">
              {formatClock(secondsLeft)}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setRunning((r) => !r);
              }}
              className="px-6 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 cursor-pointer"
            >
              {running ? 'Pause Sprint' : 'Start Focus'}
            </button>
            <button
              type="button"
              onClick={() => selectPreset(presetId)}
              className="px-4 py-2.5 rounded-xl bg-slate-900/10 dark:bg-white/10 text-sm font-medium cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !ambientOn;
                setAmbientOn(next);
                soundFx.toggleAmbientFocus(next);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                ambientOn ? 'bg-indigo-600 text-white' : 'bg-slate-900/10 dark:bg-white/10'
              }`}
            >
              {ambientOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {ambientOn ? 'Brown Noise On' : 'Focus Rain Off'}
            </button>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddTask}
            className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3 text-xs"
          >
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-500" />
              Smart To-Do Builder
            </h4>
            <input
              value={taskForm.title}
              onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Complete 2024 Physics Paper 2 Q3–Q5"
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taskForm.subject}
                onChange={(e) => setTaskForm((p) => ({ ...p, subject: e.target.value as SubjectCode | 'General' }))}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm((p) => ({ ...p, priority: e.target.value as StudyTask['priority'] }))}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                <option value="high">High Priority</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <input
              type="date"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm((p) => ({ ...p, dueDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
            >
              Add Study Task
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 divide-y divide-slate-900/10 dark:divide-white/10">
            {state.tasks.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No study tasks yet. Add your next O Level past-paper or revision task on the left.
              </p>
            ) : (
              state.tasks.map((task) => (
                <div key={task.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => {
                        soundFx.playDockTap();
                        updateState((prev) => ({
                          ...prev,
                          tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t)),
                        }));
                      }}
                    />
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${task.completed ? 'line-through text-slate-400' : ''}`}>
                        {task.title}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {task.subject} · {task.priority} · Due {task.dueDate}
                      </p>
                    </div>
                  </label>
                  <button
                    type="button"
                    aria-label={`Delete task ${task.title}`}
                    onClick={() =>
                      updateState((prev) => ({
                        ...prev,
                        tasks: prev.tasks.filter((t) => t.id !== task.id),
                      }))
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="space-y-4">
          {!user || !workspaceToken ? (
            <WorkspaceConnectCard
              serviceLabel="Google Calendar"
              description="Connect your Google account to sync your Study-Maxing routine blocks and O Level exam countdowns to Google Calendar."
              onSignIn={onGoogleSignIn}
              isSigningIn={isSigningIn}
              notice={calNotice}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">Connected: {user.email}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={calBusy}
                    onClick={() => setConfirmPushCal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    Push Today&apos;s Study Blocks
                  </button>
                  <button
                    type="button"
                    disabled={calBusy}
                    onClick={() => void loadCalendarEvents()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium cursor-pointer"
                  >
                    {calBusy ? 'Loading...' : 'Load Upcoming Events'}
                  </button>
                </div>
              </div>

              {confirmPushCal && (
                <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 flex items-center justify-between gap-3 text-xs">
                  <p>
                    Create up to {Math.min(state.schedule.length, 5)} study block events on your primary Google Calendar?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmPushCal(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void pushScheduleToCalendar()}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
                    >
                      Confirm Push
                    </button>
                  </div>
                </div>
              )}

              {pendingDeleteEvent && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-3 text-xs">
                  <p>Delete event <strong>{pendingDeleteEvent.summary}</strong> from Google Calendar?</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingDeleteEvent(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmDeleteCalendarEvent()}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}

              {calNotice && <p className="text-xs text-sky-600 dark:text-sky-300">{calNotice}</p>}

              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 divide-y divide-slate-900/10 dark:divide-white/10">
                {calEvents.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    Click &quot;Load Upcoming Events&quot; to view your live Google Calendar schedule.
                  </p>
                ) : (
                  calEvents.map((ev) => (
                    <div key={ev.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Clock className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{ev.summary || '(Untitled event)'}</p>
                          <p className="text-slate-500 font-mono">
                            {ev.start?.dateTime ? ev.start.dateTime.slice(0, 16).replace('T', ' ') : ev.start?.date}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteEvent({ id: ev.id, summary: ev.summary || 'Event' })}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'gtasks' && (
        <div className="space-y-4">
          {!user || !workspaceToken ? (
            <WorkspaceConnectCard
              serviceLabel="Google Tasks"
              description="Connect your Google account to sync your O Level revision checklist with Google Tasks."
              onSignIn={onGoogleSignIn}
              isSigningIn={isSigningIn}
              notice={gtNotice}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {taskLists.length > 0 && (
                    <select
                      value={selectedListId}
                      onChange={(e) => {
                        setSelectedListId(e.target.value);
                        void loadGoogleTasks(e.target.value);
                      }}
                      className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                    >
                      {taskLists.map((l) => (
                        <option key={l.id} value={l.id}>{l.title}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={gtBusy}
                    onClick={() => setConfirmPushTasks(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Sync Local Tasks to Google
                  </button>
                  <button
                    type="button"
                    disabled={gtBusy}
                    onClick={() => void loadGoogleTasks()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium cursor-pointer"
                  >
                    {gtBusy ? 'Loading...' : 'Load Google Tasks'}
                  </button>
                </div>
              </div>

              {confirmPushTasks && (
                <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 flex items-center justify-between gap-3 text-xs">
                  <p>Push your open local study tasks to Google Tasks?</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmPushTasks(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void pushLocalTasksToGoogle()}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
                    >
                      Confirm Push
                    </button>
                  </div>
                </div>
              )}

              {pendingDeleteGTask && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-3 text-xs">
                  <p>Delete Google Task <strong>{pendingDeleteGTask.title}</strong>?</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingDeleteGTask(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmDeleteGTask()}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}

              {gtNotice && <p className="text-xs text-sky-600 dark:text-sky-300">{gtNotice}</p>}

              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 divide-y divide-slate-900/10 dark:divide-white/10">
                {gTasks.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    Click &quot;Load Google Tasks&quot; to view your live Google Tasks checklist.
                  </p>
                ) : (
                  gTasks.map((t) => (
                    <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={t.status === 'completed'}
                          onChange={() => void toggleGTaskStatus(t)}
                        />
                        <span className={t.status === 'completed' ? 'line-through text-slate-400 truncate' : 'truncate'}>
                          {t.title}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteGTask({ id: t.id, title: t.title })}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
