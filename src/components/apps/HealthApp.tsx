import React, { useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Activity01Icon,
  BedIcon,
  DropletIcon,
  EyeIcon,
  HeartCheckIcon,
  Moon02Icon,
  Pulse01Icon,
  RefreshIcon,
  WorkoutRunIcon,
} from '@hugeicons/core-free-icons';
import { cn } from '@/src/lib/utils';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';
import {
  computeHydrationProgress,
  computeSleepAverage,
  computeWellnessStreak,
  createEmptyDayLog,
  DEFAULT_HEALTH_GOALS,
  getBreathingPhase,
  getRecentDateKeys,
  type BreathingPattern,
  type HealthDayLog,
  type HealthGoals,
  type SleepQuality,
  type WellnessMood,
} from '../../utils/utilityAppHelpers';

interface HealthAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

const SLEEP_QUALITIES: Array<{ id: SleepQuality; label: string }> = [
  { id: 'great', label: 'Great' },
  { id: 'good', label: 'Good' },
  { id: 'fair', label: 'Fair' },
  { id: 'restless', label: 'Restless' },
];

const MOOD_OPTIONS: Array<{ id: WellnessMood; label: string }> = [
  { id: 'energized', label: 'Energized' },
  { id: 'focused', label: 'Focused' },
  { id: 'calm', label: 'Calm' },
  { id: 'tired', label: 'Tired' },
  { id: 'stressed', label: 'Stressed' },
];

const EYE_FOCUS_SECONDS = 20 * 60;
const EYE_BREAK_SECONDS = 20;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shortWeekday(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate.slice(5);
  return d.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }).slice(0, 2);
}

export const HealthApp: React.FC<HealthAppProps> = ({ state, updateState }) => {
  const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const logs = state.healthLogs ?? {};
  const goals: HealthGoals = state.healthGoals ?? DEFAULT_HEALTH_GOALS;
  const todayLog: HealthDayLog = logs[todayKey] ?? createEmptyDayLog(todayKey);

  // 20-20-20 Eye-Break Timer
  const [eyePhase, setEyePhase] = useState<'focus' | 'break'>('focus');
  const [eyeSecondsLeft, setEyeSecondsLeft] = useState<number>(EYE_FOCUS_SECONDS);
  const [eyeRunning, setEyeRunning] = useState<boolean>(false);

  // Guided Breathing Timer
  const [breathPattern, setBreathPattern] = useState<BreathingPattern>('4-7-8');
  const [breathRunning, setBreathRunning] = useState<boolean>(false);
  const [breathElapsed, setBreathElapsed] = useState<number>(0);

  const patchToday = (updater: (cur: HealthDayLog) => HealthDayLog) => {
    updateState((prev) => {
      const existing = prev.healthLogs?.[todayKey] ?? createEmptyDayLog(todayKey);
      return {
        ...prev,
        healthLogs: {
          ...(prev.healthLogs ?? {}),
          [todayKey]: updater(existing),
        },
      };
    });
  };

  const patchGoals = (patch: Partial<HealthGoals>) => {
    updateState((prev) => ({
      ...prev,
      healthGoals: { ...(prev.healthGoals ?? DEFAULT_HEALTH_GOALS), ...patch },
    }));
  };

  useEffect(() => {
    if (!eyeRunning) return;
    const id = window.setInterval(() => {
      setEyeSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        soundFx.playSuccess();
        if (eyePhase === 'focus') {
          setEyePhase('break');
          return EYE_BREAK_SECONDS;
        }
        setEyePhase('focus');
        setEyeRunning(false);
        updateState((s) => {
          const cur = s.healthLogs?.[todayKey] ?? createEmptyDayLog(todayKey);
          return {
            ...s,
            healthLogs: {
              ...(s.healthLogs ?? {}),
              [todayKey]: { ...cur, eyeBreaks: cur.eyeBreaks + 1 },
            },
          };
        });
        return EYE_FOCUS_SECONDS;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [eyeRunning, eyePhase, todayKey, updateState]);

  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setBreathElapsed((prev) => Number((prev + 0.2).toFixed(2)));
    }, 200);
    return () => window.clearInterval(id);
  }, [breathRunning]);

  const hydration = useMemo(
    () => computeHydrationProgress(todayLog.waterMl, goals.waterMl),
    [todayLog.waterMl, goals.waterMl],
  );
  const sleepAvg = useMemo(() => computeSleepAverage(logs, todayKey, 7), [logs, todayKey]);
  const streak = useMemo(
    () => computeWellnessStreak(logs, todayKey, goals.waterMl),
    [logs, todayKey, goals.waterMl],
  );
  const recentKeys = useMemo(() => getRecentDateKeys(todayKey, 7), [todayKey]);
  const breathInfo = useMemo(
    () => getBreathingPhase(breathPattern, breathElapsed),
    [breathPattern, breathElapsed],
  );

  // SVG hydration ring geometry
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - hydration.percent / 100);

  // 7-day sleep chart geometry
  const chartMaxHours = Math.max(10, goals.sleepHours + 2, ...recentKeys.map((k) => logs[k]?.sleepHours ?? 0));
  const goalLineY = 108 - (goals.sleepHours / chartMaxHours) * 92;

  const movePct = Math.min(100, Math.round((todayLog.moveMinutes / Math.max(10, goals.moveMinutes)) * 100));

  return (
    <div className="h-full overflow-auto p-5 text-slate-900 dark:text-slate-100">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-white flex items-center justify-center shadow-sm">
              <HugeiconsIcon icon={HeartCheckIcon} size={19} />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Health &amp; Study Wellness</h3>
              <p className="text-xs text-muted-foreground">
                Daily hydration, sleep rhythm, 20-20-20 eye care, and calm focus breathing · {todayKey}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
            <HugeiconsIcon icon={Pulse01Icon} size={14} />
            {streak} {streak === 1 ? 'Day' : 'Days'} Streak
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-border bg-white/60 dark:bg-slate-900/55 p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Hydration</p>
            <p className="text-lg font-bold tabular-nums mt-0.5 text-sky-600 dark:text-sky-400" data-testid="health-water-total">
              {todayLog.waterMl} ml
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">{hydration.percent}% of goal</p>
          </div>
          <div className="rounded-xl border border-border bg-white/60 dark:bg-slate-900/55 p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">7-Day Avg Sleep</p>
            <p className="text-lg font-bold tabular-nums mt-0.5 text-indigo-600 dark:text-indigo-400">
              {sleepAvg > 0 ? `${sleepAvg} hrs` : '—'}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">Goal {goals.sleepHours} hrs</p>
          </div>
          <div className="rounded-xl border border-border bg-white/60 dark:bg-slate-900/55 p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Eye Breaks</p>
            <p className="text-lg font-bold tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
              {todayLog.eyeBreaks}
            </p>
            <p className="text-[11px] text-muted-foreground">20-20-20 resets today</p>
          </div>
          <div className="rounded-xl border border-border bg-white/60 dark:bg-slate-900/55 p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Move &amp; Stretch</p>
            <p className="text-lg font-bold tabular-nums mt-0.5 text-amber-600 dark:text-amber-400">
              {todayLog.moveMinutes} min
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">{movePct}% of {goals.moveMinutes}m</p>
          </div>
        </div>

        {/* Main 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Hydration Tracker */}
          <section className="lg:col-span-5 rounded-2xl border border-border bg-white/65 dark:bg-slate-900/60 p-4 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <HugeiconsIcon icon={DropletIcon} size={16} className="text-sky-500" />
                Water Intake
              </h4>
              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                {hydration.met ? 'Goal reached' : `${hydration.remainingMl} ml left`}
              </span>
            </div>

            <div className="flex items-center justify-center">
              <svg viewBox="0 0 132 132" className="w-36 h-36" role="img" aria-label={`Hydration ${hydration.percent}% of ${goals.waterMl} ml goal`}>
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth="12"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke={hydration.met ? '#10b981' : '#0ea5e9'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 66 66)"
                  className="transition-all duration-300"
                />
                <text x="66" y="62" textAnchor="middle" className="fill-slate-900 dark:fill-white font-bold text-xl tabular-nums">
                  {hydration.percent}%
                </text>
                <text x="66" y="80" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums">
                  {todayLog.waterMl} / {goals.waterMl}
                </text>
              </svg>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    patchToday((c) => ({ ...c, waterMl: Math.max(0, c.waterMl - 250) }));
                  }}
                  className="rounded-lg border border-border bg-white/75 dark:bg-slate-800/80 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  −250 ml
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playSuccess();
                    patchToday((c) => ({ ...c, waterMl: Math.min(8000, c.waterMl + 250) }));
                  }}
                  className="rounded-lg bg-sky-600 text-white py-1.5 text-xs font-semibold hover:bg-sky-700 cursor-pointer"
                >
                  +250 ml
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playSuccess();
                    patchToday((c) => ({ ...c, waterMl: Math.min(8000, c.waterMl + 500) }));
                  }}
                  className="rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-700 dark:text-sky-300 py-1.5 text-xs font-semibold hover:bg-sky-500/25 cursor-pointer"
                >
                  +500 ml
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-border">
                <label htmlFor="health-water-goal" className="text-muted-foreground">
                  Daily goal (ml)
                </label>
                <input
                  id="health-water-goal"
                  type="number"
                  min={1000}
                  max={4000}
                  step={250}
                  value={goals.waterMl}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(val)) {
                      patchGoals({ waterMl: Math.max(1000, Math.min(4000, val)) });
                    }
                  }}
                  className="w-24 rounded-md border border-border bg-white/80 dark:bg-slate-800 px-2 py-1 text-right font-mono text-xs"
                />
              </div>
            </div>
          </section>

          {/* Sleep, 7-Day Chart & Mood */}
          <section className="lg:col-span-7 rounded-2xl border border-border bg-white/65 dark:bg-slate-900/60 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <HugeiconsIcon icon={BedIcon} size={16} className="text-indigo-500" />
                Sleep, Energy &amp; Mood
              </h4>
              <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                Last night: {todayLog.sleepHours.toFixed(1)} hrs
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="health-sleep-slider" className="text-muted-foreground font-medium">
                    Hours slept
                  </label>
                  <span className="font-mono font-semibold tabular-nums">{todayLog.sleepHours.toFixed(1)} h</span>
                </div>
                <input
                  id="health-sleep-slider"
                  type="range"
                  min={0}
                  max={14}
                  step={0.5}
                  value={todayLog.sleepHours}
                  onChange={(e) =>
                    patchToday((c) => ({ ...c, sleepHours: Number.parseFloat(e.target.value) || 0 }))
                  }
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground font-medium block">Sleep quality</span>
                <div className="grid grid-cols-4 gap-1">
                  {SLEEP_QUALITIES.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        patchToday((c) => ({ ...c, sleepQuality: q.id }));
                      }}
                      className={cn(
                        'py-1 rounded-md text-[11px] font-medium transition cursor-pointer',
                        todayLog.sleepQuality === q.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-900/5 dark:bg-white/10 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 7-Day Sleep SVG Bar Chart */}
            <div className="rounded-xl border border-border bg-white/50 dark:bg-slate-950/45 p-2.5">
              <svg viewBox="0 0 350 128" className="w-full h-28" role="img" aria-label="7-day sleep hours bar chart">
                <line
                  x1="12"
                  y1={goalLineY}
                  x2="338"
                  y2={goalLineY}
                  stroke="#6366f1"
                  strokeOpacity="0.45"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text x="336" y={Math.max(12, goalLineY - 4)} textAnchor="end" fontSize="9" className="fill-indigo-500 font-mono">
                  Goal {goals.sleepHours}h
                </text>
                {recentKeys.map((key, idx) => {
                  const hrs = logs[key]?.sleepHours ?? 0;
                  const barH = Math.max(2, (hrs / chartMaxHours) * 92);
                  const x = 22 + idx * 46;
                  const y = 108 - barH;
                  const isToday = key === todayKey;
                  const met = hrs >= goals.sleepHours;
                  return (
                    <g key={key}>
                      <rect
                        x={x}
                        y={y}
                        width="28"
                        height={barH}
                        rx="6"
                        fill={hrs === 0 ? 'rgba(148,163,184,0.28)' : met ? '#6366f1' : '#94a3b8'}
                        opacity={isToday ? 1 : 0.8}
                      />
                      {hrs > 0 && (
                        <text x={x + 14} y={y - 4} textAnchor="middle" fontSize="9" className="fill-slate-600 dark:fill-slate-300 font-mono">
                          {hrs}
                        </text>
                      )}
                      <text
                        x={x + 14}
                        y="122"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isToday ? '700' : '400'}
                        className={isToday ? 'fill-indigo-600 dark:fill-indigo-300' : 'fill-slate-500 dark:fill-slate-400'}
                      >
                        {shortWeekday(key)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Mood & Movement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="space-y-1.5">
                <span className="text-muted-foreground font-medium block">Study mood check-in</span>
                <div className="flex flex-wrap gap-1.5">
                  {MOOD_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        patchToday((c) => ({ ...c, mood: m.id }));
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer',
                        todayLog.mood === m.id
                          ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                          : 'border-border bg-white/60 dark:bg-slate-800/60 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium flex items-center gap-1">
                    <HugeiconsIcon icon={WorkoutRunIcon} size={13} className="text-amber-500" />
                    Walk / stretch minutes
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {todayLog.moveMinutes} / {goals.moveMinutes}m
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSuccess();
                      patchToday((c) => ({ ...c, moveMinutes: Math.min(360, c.moveMinutes + 10) }));
                    }}
                    className="flex-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-200 py-1.5 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
                  >
                    +10 min
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSuccess();
                      patchToday((c) => ({ ...c, moveMinutes: Math.min(360, c.moveMinutes + 20) }));
                    }}
                    className="flex-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-200 py-1.5 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
                  >
                    +20 min
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 20-20-20 Eye-Break Timer */}
          <section className="lg:col-span-6 rounded-2xl border border-border bg-white/65 dark:bg-slate-900/60 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <HugeiconsIcon icon={EyeIcon} size={16} className="text-emerald-500" />
                  20-20-20 Eye-Care Timer
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Every 20 minutes, look 20 ft (6 m) away for 20 seconds.
                </p>
              </div>
              <span
                className={cn(
                  'rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                  eyePhase === 'break'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-900/8 dark:bg-white/10 text-muted-foreground',
                )}
              >
                {eyePhase === 'break' ? 'Look Away' : 'Screen Focus'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-2">
              <p className="text-3xl font-mono font-bold tabular-nums tracking-tight">
                {formatClock(eyeSecondsLeft)}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setEyeRunning((r) => !r);
                  }}
                  className="rounded-lg bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  {eyeRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setEyeRunning(false);
                    setEyePhase('break');
                    setEyeSecondsLeft(EYE_BREAK_SECONDS);
                  }}
                  className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  20s Break
                </button>
                <button
                  type="button"
                  aria-label="Reset eye timer"
                  onClick={() => {
                    soundFx.playDockTap();
                    setEyeRunning(false);
                    setEyePhase('focus');
                    setEyeSecondsLeft(EYE_FOCUS_SECONDS);
                  }}
                  className="p-1.5 rounded-lg border border-border hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={14} />
                </button>
              </div>
            </div>
          </section>

          {/* Guided Breathing */}
          <section className="lg:col-span-6 rounded-2xl border border-border bg-white/65 dark:bg-slate-900/60 p-4 flex items-center justify-between gap-4">
            <div className="space-y-2.5 flex-1">
              <div>
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <HugeiconsIcon icon={breathPattern === '4-7-8' ? Moon02Icon : Activity01Icon} size={16} className="text-violet-500" />
                  Guided Focus Breathing
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Settle exam-day nerves between revision blocks.
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-slate-900/5 dark:bg-white/10 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setBreathPattern('4-7-8');
                    setBreathElapsed(0);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-md font-medium cursor-pointer',
                    breathPattern === '4-7-8' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-muted-foreground',
                  )}
                >
                  4-7-8 Calm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setBreathPattern('box');
                    setBreathElapsed(0);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-md font-medium cursor-pointer',
                    breathPattern === 'box' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-muted-foreground',
                  )}
                >
                  Box (4-4-4-4)
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    if (breathRunning) {
                      setBreathRunning(false);
                    } else {
                      setBreathElapsed(0);
                      setBreathRunning(true);
                    }
                  }}
                  className="rounded-lg bg-violet-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-violet-700 cursor-pointer"
                >
                  {breathRunning ? 'Stop Breathing' : 'Start Breathing'}
                </button>
              </div>
            </div>

            <div className="shrink-0">
              <svg viewBox="0 0 120 120" className="w-28 h-28" role="img" aria-label={breathRunning ? `${breathInfo.label}, ${breathInfo.secondsLeft} seconds left` : 'Breathing guide idle'}>
                <circle cx="60" cy="60" r="52" fill="rgba(139,92,246,0.1)" stroke="rgba(139,92,246,0.28)" strokeWidth="1.5" />
                <circle
                  cx="60"
                  cy="60"
                  r={breathRunning ? Math.round(34 * breathInfo.scale) : 28}
                  fill="rgba(139,92,246,0.35)"
                  stroke="#8b5cf6"
                  strokeWidth="2"
                  className="transition-all duration-200 ease-linear"
                />
                <text x="60" y="57" textAnchor="middle" fontSize="12" fontWeight="700" className="fill-slate-900 dark:fill-white" data-testid="breath-phase">
                  {breathRunning ? breathInfo.label : 'Ready'}
                </text>
                <text x="60" y="72" textAnchor="middle" fontSize="11" className="fill-slate-600 dark:fill-slate-300 font-mono tabular-nums">
                  {breathRunning ? `${breathInfo.secondsLeft}s` : breathPattern}
                </text>
              </svg>
            </div>
          </section>
        </div>

        <p className="text-[11px] text-center text-muted-foreground pt-1">
          For personal study wellness tracking only — not medical advice.
        </p>
      </div>
    </div>
  );
};
