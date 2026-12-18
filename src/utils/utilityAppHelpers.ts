/**
 * Pure, framework-free math and analytics helpers for Compass and Health apps.
 * Decoupled from React/DOM APIs so they can be verified directly with node:test.
 */

// --- Compass & O Level Bearing Helpers ---

const CARDINAL_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const CARDINAL_16 = [
  'N', 'NNE', 'NE', 'ENE',
  'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW',
  'W', 'WNW', 'NW', 'NNW',
] as const;

export function normalizeHeading(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  const mod = degrees % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function headingToCardinal(degrees: number, points: 8 | 16 = 8): string {
  const norm = normalizeHeading(degrees);
  if (points === 16) {
    const idx = Math.round(norm / 22.5) % 16;
    return CARDINAL_16[idx];
  }
  const idx = Math.round(norm / 45) % 8;
  return CARDINAL_8[idx];
}

export function formatThreeFigureBearing(degrees: number): string {
  const rounded = Math.round(normalizeHeading(degrees)) % 360;
  return `${String(rounded).padStart(3, '0')}°`;
}

export function formatQuadrantBearing(degrees: number): string {
  const d = Math.round(normalizeHeading(degrees)) % 360;
  if (d === 0) return 'Due N';
  if (d === 90) return 'Due E';
  if (d === 180) return 'Due S';
  if (d === 270) return 'Due W';
  if (d < 90) return `N ${d}° E`;
  if (d < 180) return `S ${180 - d}° E`;
  if (d < 270) return `S ${d - 180}° W`;
  return `N ${360 - d}° W`;
}

export function computeBackBearing(degrees: number): number {
  return normalizeHeading(degrees + 180);
}

export function applyMagneticDeclination(magneticHeading: number, declinationDeg: number): number {
  const safeDecl = Number.isFinite(declinationDeg) ? Math.max(-45, Math.min(45, declinationDeg)) : 0;
  return normalizeHeading(magneticHeading + safeDecl);
}

export function formatDMS(decimalDegrees: number, axis: 'lat' | 'lng'): string {
  if (!Number.isFinite(decimalDegrees)) return '—';
  const hemi =
    axis === 'lat' ? (decimalDegrees >= 0 ? 'N' : 'S') : decimalDegrees >= 0 ? 'E' : 'W';
  const abs = Math.abs(decimalDegrees);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = Math.round((minFloat - min) * 60);
  if (sec === 60) {
    return `${deg}° ${String(min + 1).padStart(2, '0')}′ 00″ ${hemi}`;
  }
  return `${deg}° ${String(min).padStart(2, '0')}′ ${String(sec).padStart(2, '0')}″ ${hemi}`;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeInitialBearing(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return normalizeHeading(toDeg(Math.atan2(y, x)));
}

// --- Student Wellness / Health Tracker Helpers ---

export type WellnessMood = 'energized' | 'focused' | 'calm' | 'tired' | 'stressed';
export type SleepQuality = 'great' | 'good' | 'fair' | 'restless';
export type BreathingPattern = '4-7-8' | 'box';

export interface HealthDayLog {
  date: string; // YYYY-MM-DD
  waterMl: number;
  sleepHours: number;
  sleepQuality: SleepQuality;
  moveMinutes: number;
  eyeBreaks: number;
  mood: WellnessMood;
  note?: string;
}

export interface HealthGoals {
  waterMl: number;
  sleepHours: number;
  moveMinutes: number;
}

export const DEFAULT_HEALTH_GOALS: HealthGoals = {
  waterMl: 2000,
  sleepHours: 8,
  moveMinutes: 30,
};

export function createEmptyDayLog(date: string): HealthDayLog {
  return {
    date,
    waterMl: 0,
    sleepHours: 0,
    sleepQuality: 'good',
    moveMinutes: 0,
    eyeBreaks: 0,
    mood: 'focused',
    note: '',
  };
}

export function computeHydrationProgress(waterMl: number, goalMl: number): {
  percent: number;
  remainingMl: number;
  met: boolean;
} {
  const safeGoal = Math.max(250, Number.isFinite(goalMl) ? goalMl : DEFAULT_HEALTH_GOALS.waterMl);
  const safeWater = Math.max(0, Number.isFinite(waterMl) ? waterMl : 0);
  const percent = Math.min(100, Math.round((safeWater / safeGoal) * 100));
  return {
    percent,
    remainingMl: Math.max(0, safeGoal - safeWater),
    met: safeWater >= safeGoal,
  };
}

export function getRecentDateKeys(todayIso: string, days = 7): string[] {
  const base = new Date(`${todayIso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return [todayIso.slice(0, 10)];
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86_400_000);
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

export function computeSleepAverage(
  logs: Record<string, HealthDayLog>,
  todayIso: string,
  days = 7,
): number {
  const keys = getRecentDateKeys(todayIso, days);
  const values = keys
    .map((k) => logs[k]?.sleepHours ?? 0)
    .filter((h) => Number.isFinite(h) && h > 0);
  if (values.length === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Number((sum / values.length).toFixed(1));
}

export function computeWellnessStreak(
  logs: Record<string, HealthDayLog>,
  todayIso: string,
  waterGoalMl = DEFAULT_HEALTH_GOALS.waterMl,
): number {
  const base = new Date(`${todayIso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return 0;
  let streak = 0;
  const halfWater = Math.max(500, Math.round(waterGoalMl * 0.5));
  for (let i = 0; i < 60; i++) {
    const key = new Date(base.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    const entry = logs[key];
    const active = Boolean(
      entry && (entry.waterMl >= halfWater || entry.sleepHours >= 4 || entry.moveMinutes >= 15 || entry.eyeBreaks >= 1),
    );
    if (!active) {
      if (i === 0) continue; // Don't break streak before today's first check-in
      break;
    }
    streak += 1;
  }
  return streak;
}

export interface BreathingPhaseInfo {
  label: 'Inhale' | 'Hold' | 'Exhale' | 'Rest';
  secondsLeft: number;
  phaseDuration: number;
  scale: number; // visual circle scale [0.7..1.25]
}

export function getBreathingPhase(pattern: BreathingPattern, elapsedSeconds: number): BreathingPhaseInfo {
  const safe = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  const stages: Array<{ label: BreathingPhaseInfo['label']; dur: number; from: number; to: number }> =
    pattern === '4-7-8'
      ? [
          { label: 'Inhale', dur: 4, from: 0.72, to: 1.24 },
          { label: 'Hold', dur: 7, from: 1.24, to: 1.24 },
          { label: 'Exhale', dur: 8, from: 1.24, to: 0.72 },
        ]
      : [
          { label: 'Inhale', dur: 4, from: 0.72, to: 1.24 },
          { label: 'Hold', dur: 4, from: 1.24, to: 1.24 },
          { label: 'Exhale', dur: 4, from: 1.24, to: 0.72 },
          { label: 'Rest', dur: 4, from: 0.72, to: 0.72 },
        ];
  const cycle = stages.reduce((acc, s) => acc + s.dur, 0);
  let pos = safe % cycle;
  for (const s of stages) {
    if (pos < s.dur) {
      const progress = pos / s.dur;
      return {
        label: s.label,
        secondsLeft: Math.ceil(s.dur - pos),
        phaseDuration: s.dur,
        scale: Number((s.from + (s.to - s.from) * progress).toFixed(3)),
      };
    }
    pos -= s.dur;
  }
  return { label: 'Inhale', secondsLeft: stages[0].dur, phaseDuration: stages[0].dur, scale: 0.72 };
}

export function formatEstimateMemoryLabel(memoryMb?: number | null, storage?: { usageMb: number; quotaMb: number } | null): string {
  const parts: string[] = [];
  if (typeof memoryMb === 'number' && Number.isFinite(memoryMb) && memoryMb > 0) {
    parts.push(`~${Math.round(memoryMb)} MB RAM`);
  }
  if (storage && Number.isFinite(storage.usageMb) && storage.usageMb > 0) {
    parts.push(`${storage.usageMb.toFixed(storage.usageMb >= 100 ? 0 : 1)} MB cached`);
  }
  return parts.join(' · ');
}
