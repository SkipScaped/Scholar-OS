export type Sim2dPresetId = 'kinematics' | 'waves' | 'optics' | 'vector-field' | 'particles';
export type VectorFieldMode = 'radial' | 'vortex' | 'dipole' | 'saddle';
export type ParticleShape = 'circle' | 'square' | 'diamond' | 'star';

export interface SimBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  color: string;
  label: string;
  trail?: Array<{ x: number; y: number }>;
}

export interface SimObstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: ParticleShape;
}

export interface Sim2dParams {
  gravity: number; // m/s^2
  restitution: number; // 0.1..1.0
  friction: number; // 0..0.15 damping
  waveFreq: number; // Hz
  waveSep: number; // world px
  waveSpeed: number; // world px/s
  n1: number; // refractive index top medium
  n2: number; // refractive index bottom medium
  incidentDeg: number; // 0..85
  fieldMode: VectorFieldMode;
  emitRate: number; // particles/s
  particleGravity: number;
  particleShape: ParticleShape;
  showGrid: boolean;
  gridSnap: boolean;
  showVectors: boolean;
  showRulers: boolean;
}

export interface Lab2dSavedScene {
  preset: Sim2dPresetId;
  params: Sim2dParams;
  bodies: SimBody[];
  updatedAt: string;
}

export const WORLD_WIDTH = 900;
export const WORLD_HEIGHT = 540;
export const GRID_STEP = 30;

export const DEFAULT_SIM2D_PARAMS: Sim2dParams = {
  gravity: 220,
  restitution: 0.92,
  friction: 0.002,
  waveFreq: 2.2,
  waveSep: 140,
  waveSpeed: 120,
  n1: 1.0,
  n2: 1.5,
  incidentDeg: 38,
  fieldMode: 'dipole',
  emitRate: 55,
  particleGravity: 180,
  particleShape: 'circle',
  showGrid: true,
  gridSnap: false,
  showVectors: true,
  showRulers: true,
};

export function createPresetBodies(): SimBody[] {
  return [
    { id: 'b1', x: 210, y: 210, vx: 210, vy: -45, radius: 26, mass: 3.0, color: '#38bdf8', label: 'A' },
    { id: 'b2', x: 540, y: 240, vx: -155, vy: 30, radius: 20, mass: 1.6, color: '#34d399', label: 'B' },
    { id: 'b3', x: 390, y: 150, vx: 80, vy: 95, radius: 32, mass: 4.8, color: '#fbbf24', label: 'C' },
    { id: 'b4', x: 690, y: 180, vx: -120, vy: -60, radius: 18, mass: 1.2, color: '#f472b6', label: 'D' },
  ];
}

export function createPresetObstacles(): SimObstacle[] {
  return [
    { id: 'obs-1', x: 375, y: 360, w: 150, h: 24 },
  ];
}

export function createDefaultLab2dScene(): Lab2dSavedScene {
  return {
    preset: 'kinematics',
    params: { ...DEFAULT_SIM2D_PARAMS },
    bodies: createPresetBodies(),
    updatedAt: new Date().toISOString(),
  };
}

export function snapValue(value: number, step = GRID_STEP): number {
  return Math.round(value / step) * step;
}

export interface KinematicsBounds {
  width: number;
  height: number;
}

/**
 * Pure 2D impulse-based kinematics & collision step with walls, static AABB obstacles,
 * and circle-circle elastic/inelastic collisions. Mutates cloned array safely.
 */
export function stepKinematics(
  bodies: SimBody[],
  obstacles: SimObstacle[],
  params: Pick<Sim2dParams, 'gravity' | 'restitution' | 'friction'>,
  bounds: KinematicsBounds,
  dt: number,
): SimBody[] {
  const safeDt = Math.max(0.001, Math.min(0.05, dt));
  const e = Math.max(0.05, Math.min(1, params.restitution));
  const damping = Math.max(0, 1 - params.friction * safeDt * 60);
  const next = bodies.map((b) => ({ ...b }));

  // Integrate velocity & position
  for (const b of next) {
    b.vy += params.gravity * safeDt;
    b.vx *= damping;
    b.vy *= damping;
    b.x += b.vx * safeDt;
    b.y += b.vy * safeDt;

    // Wall collisions
    if (b.x - b.radius < 0) {
      b.x = b.radius;
      if (b.vx < 0) b.vx = -b.vx * e;
    } else if (b.x + b.radius > bounds.width) {
      b.x = bounds.width - b.radius;
      if (b.vx > 0) b.vx = -b.vx * e;
    }
    if (b.y - b.radius < 0) {
      b.y = b.radius;
      if (b.vy < 0) b.vy = -b.vy * e;
    } else if (b.y + b.radius > bounds.height) {
      b.y = bounds.height - b.radius;
      if (b.vy > 0) b.vy = -b.vy * e;
      if (Math.abs(b.vy) < 4 && params.gravity > 0) b.vy = 0;
    }

    // Static AABB obstacle collisions
    for (const obs of obstacles) {
      const closestX = Math.max(obs.x, Math.min(b.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(b.y, obs.y + obs.h));
      const dx = b.x - closestX;
      const dy = b.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < b.radius * b.radius) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let ny = -1;
        let penetration = b.radius - dist;
        if (dist > 0.0001) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          // Center inside rect — push out along shallowest axis
          const left = b.x - obs.x;
          const right = obs.x + obs.w - b.x;
          const top = b.y - obs.y;
          const bottom = obs.y + obs.h - b.y;
          const minSide = Math.min(left, right, top, bottom);
          if (minSide === top) { nx = 0; ny = -1; penetration = b.radius + top; }
          else if (minSide === bottom) { nx = 0; ny = 1; penetration = b.radius + bottom; }
          else if (minSide === left) { nx = -1; ny = 0; penetration = b.radius + left; }
          else { nx = 1; ny = 0; penetration = b.radius + right; }
        }
        b.x += nx * penetration;
        b.y += ny * penetration;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + e) * vn * nx;
          b.vy -= (1 + e) * vn * ny;
        }
      }
    }
  }

  // Pairwise circle-circle impulse resolution
  for (let i = 0; i < next.length; i++) {
    for (let j = i + 1; j < next.length; j++) {
      const a = next[i];
      const b = next[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) continue;
      const dist = Math.sqrt(distSq) || 0.0001;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      const invA = 1 / Math.max(0.01, a.mass);
      const invB = 1 / Math.max(0.01, b.mass);
      const invSum = invA + invB;

      // Positional correction
      a.x -= nx * overlap * (invA / invSum);
      a.y -= ny * overlap * (invA / invSum);
      b.x += nx * overlap * (invB / invSum);
      b.y += ny * overlap * (invB / invSum);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const impulse = (-(1 + e) * velAlongNormal) / invSum;
      const ix = impulse * nx;
      const iy = impulse * ny;
      a.vx -= ix * invA;
      a.vy -= iy * invA;
      b.vx += ix * invB;
      b.vy += iy * invB;
    }
  }

  return next;
}

export interface KinematicsTelemetry {
  kineticEnergy: number;
  momentumX: number;
  momentumY: number;
  momentumMag: number;
  maxSpeed: number;
  count: number;
}

export function computeKinematicsTelemetry(bodies: SimBody[]): KinematicsTelemetry {
  let ke = 0;
  let px = 0;
  let py = 0;
  let maxSpeed = 0;
  for (const b of bodies) {
    const speedSq = b.vx * b.vx + b.vy * b.vy;
    const speed = Math.sqrt(speedSq);
    ke += 0.5 * b.mass * speedSq * 0.001; // scaled J-equivalent for readable display
    px += b.mass * b.vx * 0.01;
    py += b.mass * b.vy * 0.01;
    if (speed > maxSpeed) maxSpeed = speed;
  }
  return {
    kineticEnergy: ke,
    momentumX: px,
    momentumY: py,
    momentumMag: Math.hypot(px, py),
    maxSpeed,
    count: bodies.length,
  };
}

export interface SnellResult {
  incidentDeg: number;
  reflectedDeg: number;
  refractedDeg: number | null;
  criticalDeg: number | null;
  totalInternalReflection: boolean;
}

export function computeSnellLaw(n1: number, n2: number, incidentDeg: number): SnellResult {
  const safeN1 = Math.max(1.0, Math.min(3.0, n1));
  const safeN2 = Math.max(1.0, Math.min(3.0, n2));
  const theta1 = Math.max(0, Math.min(89, incidentDeg));
  const rad1 = (theta1 * Math.PI) / 180;
  const sin2 = (safeN1 / safeN2) * Math.sin(rad1);
  const criticalDeg =
    safeN1 > safeN2 ? (Math.asin(safeN2 / safeN1) * 180) / Math.PI : null;
  if (sin2 > 1) {
    return {
      incidentDeg: theta1,
      reflectedDeg: theta1,
      refractedDeg: null,
      criticalDeg,
      totalInternalReflection: true,
    };
  }
  const refractedDeg = (Math.asin(Math.max(-1, Math.min(1, sin2))) * 180) / Math.PI;
  return {
    incidentDeg: theta1,
    reflectedDeg: theta1,
    refractedDeg,
    criticalDeg,
    totalInternalReflection: false,
  };
}

export function evaluateVectorField(
  x: number,
  y: number,
  mode: VectorFieldMode,
): { vx: number; vy: number; mag: number } {
  // Normalized coordinates centered at (0, 0), roughly [-3, 3]
  const eps = 0.08;
  let vx = 0;
  let vy = 0;
  if (mode === 'radial') {
    const r2 = x * x + y * y + eps;
    vx = x / r2;
    vy = y / r2;
  } else if (mode === 'vortex') {
    const r = Math.hypot(x, y) + 0.25;
    vx = -y / r;
    vy = x / r;
  } else if (mode === 'saddle') {
    vx = x * 0.55;
    vy = -y * 0.55;
  } else {
    // Dipole: +1 at (-1.4, 0), -1 at (1.4, 0)
    const d1x = x + 1.4;
    const d1r = Math.pow(d1x * d1x + y * y + 0.22, 1.5);
    const d2x = x - 1.4;
    const d2r = Math.pow(d2x * d2x + y * y + 0.22, 1.5);
    vx = d1x / d1r - d2x / d2r;
    vy = y / d1r - y / d2r;
  }
  return { vx, vy, mag: Math.hypot(vx, vy) };
}

export function normalizeLab2dScene(raw: unknown): Lab2dSavedScene {
  const def = createDefaultLab2dScene();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const r = raw as Partial<Lab2dSavedScene>;
  const validPresets = new Set<Sim2dPresetId>(['kinematics', 'waves', 'optics', 'vector-field', 'particles']);
  const preset = r.preset && validPresets.has(r.preset) ? r.preset : def.preset;
  const p = r.params && typeof r.params === 'object' ? (r.params as Partial<Sim2dParams>) : {};
  const clamp = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  const bodies: SimBody[] = Array.isArray(r.bodies)
    ? r.bodies
        .slice(0, 24)
        .filter((b): b is SimBody => Boolean(b && typeof b === 'object'))
        .map((b, i) => ({
          id: typeof b.id === 'string' && b.id ? b.id.slice(0, 40) : `b-${i + 1}`,
          x: clamp(b.x, 10, WORLD_WIDTH - 10, 200),
          y: clamp(b.y, 10, WORLD_HEIGHT - 10, 200),
          vx: clamp(b.vx, -1200, 1200, 100),
          vy: clamp(b.vy, -1200, 1200, 0),
          radius: clamp(b.radius, 10, 60, 22),
          mass: clamp(b.mass, 0.2, 30, 2),
          color: typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : '#38bdf8',
          label: typeof b.label === 'string' && b.label ? b.label.slice(0, 4) : String.fromCharCode(65 + (i % 26)),
        }))
    : def.bodies;

  return {
    preset,
    params: {
      gravity: clamp(p.gravity, 0, 900, def.params.gravity),
      restitution: clamp(p.restitution, 0.05, 1, def.params.restitution),
      friction: clamp(p.friction, 0, 0.15, def.params.friction),
      waveFreq: clamp(p.waveFreq, 0.5, 6, def.params.waveFreq),
      waveSep: clamp(p.waveSep, 40, 360, def.params.waveSep),
      waveSpeed: clamp(p.waveSpeed, 40, 260, def.params.waveSpeed),
      n1: clamp(p.n1, 1.0, 2.5, def.params.n1),
      n2: clamp(p.n2, 1.0, 2.5, def.params.n2),
      incidentDeg: clamp(p.incidentDeg, 0, 85, def.params.incidentDeg),
      fieldMode:
        p.fieldMode === 'radial' || p.fieldMode === 'vortex' || p.fieldMode === 'dipole' || p.fieldMode === 'saddle'
          ? p.fieldMode
          : def.params.fieldMode,
      emitRate: clamp(p.emitRate, 5, 180, def.params.emitRate),
      particleGravity: clamp(p.particleGravity, -300, 600, def.params.particleGravity),
      particleShape:
        p.particleShape === 'circle' || p.particleShape === 'square' || p.particleShape === 'diamond' || p.particleShape === 'star'
          ? p.particleShape
          : def.params.particleShape,
      showGrid: typeof p.showGrid === 'boolean' ? p.showGrid : def.params.showGrid,
      gridSnap: typeof p.gridSnap === 'boolean' ? p.gridSnap : def.params.gridSnap,
      showVectors: typeof p.showVectors === 'boolean' ? p.showVectors : def.params.showVectors,
      showRulers: typeof p.showRulers === 'boolean' ? p.showRulers : def.params.showRulers,
    },
    bodies: bodies.length > 0 ? bodies : def.bodies,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : def.updatedAt,
  };
}

// ============================================================================
// Motion Graphics & Keyframe Timeline Engine
// ============================================================================

export type EasingPreset = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'bounce' | 'spring';
export type MotionLayerKind = 'rect' | 'ellipse' | 'triangle' | 'text' | 'path' | 'card';
export type MotionFps = 24 | 30 | 60;

export interface MotionTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  color: string; // #rrggbb
}

export interface MotionKeyframe extends MotionTransform {
  id: string;
  time: number; // seconds
  easing: EasingPreset;
}

export interface MotionLayer {
  id: string;
  name: string;
  kind: MotionLayerKind;
  visible: boolean;
  width: number;
  height: number;
  text?: string;
  subtitle?: string;
  borderRadius?: number;
  keyframes: MotionKeyframe[];
}

export interface MotionProject {
  id: string;
  name: string;
  fps: MotionFps;
  duration: number; // seconds
  width: number;
  height: number;
  background: string;
  layers: MotionLayer[];
  updatedAt: string;
}

export const EASING_OPTIONS: Array<{ id: EasingPreset; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease-in', label: 'Ease In' },
  { id: 'ease-out', label: 'Ease Out' },
  { id: 'ease-in-out', label: 'Ease In-Out' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'spring', label: 'Spring' },
];

export function applyEasing(rawT: number, easing: EasingPreset): number {
  const t = Math.max(0, Math.min(1, Number.isFinite(rawT) ? rawT : 0));
  if (t === 0) return 0;
  if (t === 1) return 1;
  switch (easing) {
    case 'ease-in':
      return t * t * t;
    case 'ease-out':
      return 1 - Math.pow(1 - t, 3);
    case 'ease-in-out':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (t < 1 / d1) return n1 * t * t;
      if (t < 2 / d1) {
        const u = t - 1.5 / d1;
        return n1 * u * u + 0.75;
      }
      if (t < 2.5 / d1) {
        const u = t - 2.25 / d1;
        return n1 * u * u + 0.9375;
      }
      const u = t - 2.625 / d1;
      return n1 * u * u + 0.984375;
    }
    case 'spring': {
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    }
    default:
      return t;
  }
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [56, 189, 248];
}

export function lerpHexColor(a: string, b: string, rawT: number): string {
  const t = Math.max(0, Math.min(1, rawT));
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`;
}

export function snapTimeToFrame(time: number, fps: MotionFps): number {
  return Math.round(Math.max(0, time) * fps) / fps;
}

export function sampleLayerAtTime(layer: MotionLayer, time: number): MotionTransform {
  const kfs = [...layer.keyframes].sort((a, b) => a.time - b.time);
  if (kfs.length === 0) {
    return { x: 480, y: 270, scale: 1, rotation: 0, opacity: 1, color: '#38bdf8' };
  }
  if (kfs.length === 1 || time <= kfs[0].time) {
    const k = kfs[0];
    return { x: k.x, y: k.y, scale: k.scale, rotation: k.rotation, opacity: k.opacity, color: k.color };
  }
  const last = kfs[kfs.length - 1];
  if (time >= last.time) {
    return { x: last.x, y: last.y, scale: last.scale, rotation: last.rotation, opacity: last.opacity, color: last.color };
  }
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const eased = applyEasing((time - a.time) / span, b.easing);
      return {
        x: a.x + (b.x - a.x) * eased,
        y: a.y + (b.y - a.y) * eased,
        scale: Math.max(0.05, a.scale + (b.scale - a.scale) * eased),
        rotation: a.rotation + (b.rotation - a.rotation) * eased,
        opacity: Math.max(0, Math.min(1, a.opacity + (b.opacity - a.opacity) * eased)),
        color: lerpHexColor(a.color, b.color, eased),
      };
    }
  }
  return { x: last.x, y: last.y, scale: last.scale, rotation: last.rotation, opacity: last.opacity, color: last.color };
}

export function upsertKeyframe(
  layer: MotionLayer,
  time: number,
  patch: Partial<MotionTransform> & { easing?: EasingPreset },
): MotionLayer {
  const safeTime = Number(Math.max(0, time).toFixed(3));
  const current = sampleLayerAtTime(layer, safeTime);
  const existingIdx = layer.keyframes.findIndex((k) => Math.abs(k.time - safeTime) <= 0.025);
  const nextKfs = [...layer.keyframes];
  if (existingIdx >= 0) {
    nextKfs[existingIdx] = {
      ...nextKfs[existingIdx],
      ...current,
      ...patch,
      time: nextKfs[existingIdx].time,
    };
  } else {
    nextKfs.push({
      id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: safeTime,
      x: patch.x ?? current.x,
      y: patch.y ?? current.y,
      scale: patch.scale ?? current.scale,
      rotation: patch.rotation ?? current.rotation,
      opacity: patch.opacity ?? current.opacity,
      color: patch.color ?? current.color,
      easing: patch.easing ?? 'ease-out',
    });
  }
  nextKfs.sort((a, b) => a.time - b.time);
  return { ...layer, keyframes: nextKfs };
}

export function deleteKeyframe(layer: MotionLayer, keyframeId: string): MotionLayer {
  if (layer.keyframes.length <= 1) return layer;
  return { ...layer, keyframes: layer.keyframes.filter((k) => k.id !== keyframeId) };
}

export function createDefaultMotionProjects(): MotionProject[] {
  const ts = '2026-01-15T09:00:00.000Z';
  return [
    {
      id: 'mp-kinematics-intro',
      name: 'Kinematics Intro Card',
      fps: 60,
      duration: 4,
      width: 960,
      height: 540,
      background: '#09111f',
      updatedAt: ts,
      layers: [
        {
          id: 'l-orbit-ring',
          name: 'Orbit Wave Path',
          kind: 'path',
          visible: true,
          width: 440,
          height: 180,
          keyframes: [
            { id: 'kf-o1', time: 0, x: 480, y: 290, scale: 0.72, rotation: -12, opacity: 0.15, color: '#0ea5e9', easing: 'linear' },
            { id: 'kf-o2', time: 1.6, x: 480, y: 270, scale: 1.05, rotation: 4, opacity: 0.85, color: '#38bdf8', easing: 'ease-out' },
            { id: 'kf-o3', time: 4, x: 480, y: 270, scale: 1.0, rotation: 18, opacity: 0.55, color: '#22d3ee', easing: 'ease-in-out' },
          ],
        },
        {
          id: 'l-orb',
          name: 'Vector Orb',
          kind: 'ellipse',
          visible: true,
          width: 68,
          height: 68,
          keyframes: [
            { id: 'kf-e1', time: 0, x: 200, y: 310, scale: 0.6, rotation: 0, opacity: 0, color: '#38bdf8', easing: 'linear' },
            { id: 'kf-e2', time: 1.2, x: 320, y: 205, scale: 1.0, rotation: 0, opacity: 1, color: '#34d399', easing: 'spring' },
            { id: 'kf-e3', time: 2.8, x: 740, y: 195, scale: 0.9, rotation: 0, opacity: 1, color: '#fbbf24', easing: 'ease-in-out' },
            { id: 'kf-e4', time: 4, x: 760, y: 320, scale: 0.75, rotation: 0, opacity: 0.75, color: '#38bdf8', easing: 'bounce' },
          ],
        },
        {
          id: 'l-card',
          name: 'Formula Card',
          kind: 'card',
          visible: true,
          width: 390,
          height: 112,
          borderRadius: 18,
          text: 'v² = u² + 2as',
          subtitle: 'Chapter 02 · Uniform Acceleration',
          keyframes: [
            { id: 'kf-c1', time: 0, x: 480, y: 380, scale: 0.88, rotation: 0, opacity: 0, color: '#1e293b', easing: 'linear' },
            { id: 'kf-c2', time: 0.9, x: 480, y: 300, scale: 1, rotation: 0, opacity: 1, color: '#0f172a', easing: 'spring' },
            { id: 'kf-c3', time: 4, x: 480, y: 300, scale: 1, rotation: 0, opacity: 1, color: '#0f172a', easing: 'linear' },
          ],
        },
        {
          id: 'l-title',
          name: 'Headline Caption',
          kind: 'text',
          visible: true,
          width: 560,
          height: 60,
          text: '2D Motion & Vectors',
          keyframes: [
            { id: 'kf-t1', time: 0, x: 480, y: 155, scale: 0.92, rotation: 0, opacity: 0, color: '#f8fafc', easing: 'linear' },
            { id: 'kf-t2', time: 0.75, x: 480, y: 185, scale: 1, rotation: 0, opacity: 1, color: '#f8fafc', easing: 'ease-out' },
            { id: 'kf-t3', time: 4, x: 480, y: 185, scale: 1, rotation: 0, opacity: 1, color: '#e2e8f0', easing: 'linear' },
          ],
        },
      ],
    },
    {
      id: 'mp-lower-third',
      name: 'Optics Lower Third',
      fps: 30,
      duration: 3,
      width: 960,
      height: 540,
      background: '#0b1324',
      updatedAt: ts,
      layers: [
        {
          id: 'lt-prism',
          name: 'Prism Triangle',
          kind: 'triangle',
          visible: true,
          width: 110,
          height: 110,
          keyframes: [
            { id: 'kf-p1', time: 0, x: 480, y: 230, scale: 0.5, rotation: -30, opacity: 0, color: '#22d3ee', easing: 'linear' },
            { id: 'kf-p2', time: 0.9, x: 480, y: 220, scale: 1.05, rotation: 0, opacity: 0.95, color: '#38bdf8', easing: 'bounce' },
            { id: 'kf-p3', time: 3, x: 480, y: 220, scale: 1.0, rotation: 12, opacity: 0.9, color: '#818cf8', easing: 'ease-in-out' },
          ],
        },
        {
          id: 'lt-bar',
          name: 'Lower Third Card',
          kind: 'card',
          visible: true,
          width: 440,
          height: 86,
          borderRadius: 14,
          text: 'Snell’s Law: n₁ sin θ₁ = n₂ sin θ₂',
          subtitle: 'Refraction & Critical Angle',
          keyframes: [
            { id: 'kf-b1', time: 0, x: 240, y: 420, scale: 0.95, rotation: 0, opacity: 0, color: '#0f172a', easing: 'linear' },
            { id: 'kf-b2', time: 0.7, x: 480, y: 420, scale: 1, rotation: 0, opacity: 1, color: '#0f172a', easing: 'ease-out' },
            { id: 'kf-b3', time: 3, x: 480, y: 420, scale: 1, rotation: 0, opacity: 1, color: '#0f172a', easing: 'linear' },
          ],
        },
      ],
    },
  ];
}

export function createNewMotionLayer(kind: MotionLayerKind, count: number): MotionLayer {
  const id = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const colorPalette = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185'];
  const color = kind === 'card' ? '#0f172a' : kind === 'text' ? '#f8fafc' : colorPalette[count % colorPalette.length];
  const labelMap: Record<MotionLayerKind, string> = {
    rect: 'Rectangle',
    ellipse: 'Circle',
    triangle: 'Triangle',
    text: 'Caption',
    path: 'Wave Path',
    card: 'Info Card',
  };
  return {
    id,
    name: `${labelMap[kind]} ${count + 1}`,
    kind,
    visible: true,
    width: kind === 'card' ? 300 : kind === 'path' ? 280 : kind === 'text' ? 360 : 96,
    height: kind === 'card' ? 88 : kind === 'path' ? 120 : kind === 'text' ? 48 : 96,
    borderRadius: kind === 'rect' || kind === 'card' ? 14 : undefined,
    text: kind === 'text' ? 'New Caption' : kind === 'card' ? 'Card Title' : undefined,
    subtitle: kind === 'card' ? 'Subtitle detail' : undefined,
    keyframes: [
      { id: `${id}-k0`, time: 0, x: 340, y: 270, scale: 0.9, rotation: 0, opacity: 0.2, color, easing: 'linear' },
      { id: `${id}-k1`, time: 1.5, x: 520, y: 270, scale: 1.0, rotation: 0, opacity: 1, color, easing: 'ease-out' },
    ],
  };
}

const VALID_KINDS = new Set<MotionLayerKind>(['rect', 'ellipse', 'triangle', 'text', 'path', 'card']);
const VALID_EASINGS = new Set<EasingPreset>(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'bounce', 'spring']);

export function normalizeSingleMotionProject(raw: unknown, fallbackId: string): MotionProject | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Partial<MotionProject>;
  const fps: MotionFps = p.fps === 24 || p.fps === 30 || p.fps === 60 ? p.fps : 60;
  const duration =
    typeof p.duration === 'number' && Number.isFinite(p.duration)
      ? Math.max(1, Math.min(20, Number(p.duration.toFixed(1))))
      : 4;
  const rawLayers = Array.isArray(p.layers) ? p.layers : [];
  const layers: MotionLayer[] = [];
  for (const item of rawLayers.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Partial<MotionLayer>;
    const kind = l.kind && VALID_KINDS.has(l.kind) ? l.kind : 'rect';
    const rawKfs: unknown[] = Array.isArray(l.keyframes) ? l.keyframes : [];
    const keyframes: MotionKeyframe[] = rawKfs
      .slice(0, 60)
      .filter((k): k is Partial<MotionKeyframe> => Boolean(k && typeof k === 'object'))
      .map((k, ki) => ({
        id: typeof k.id === 'string' && k.id ? k.id.slice(0, 60) : `kf-${ki}`,
        time: typeof k.time === 'number' && Number.isFinite(k.time) ? Math.max(0, Math.min(duration, k.time)) : 0,
        x: typeof k.x === 'number' && Number.isFinite(k.x) ? Math.max(-400, Math.min(1400, k.x)) : 480,
        y: typeof k.y === 'number' && Number.isFinite(k.y) ? Math.max(-400, Math.min(1000, k.y)) : 270,
        scale: typeof k.scale === 'number' && Number.isFinite(k.scale) ? Math.max(0.1, Math.min(6, k.scale)) : 1,
        rotation: typeof k.rotation === 'number' && Number.isFinite(k.rotation) ? Math.max(-1440, Math.min(1440, k.rotation)) : 0,
        opacity: typeof k.opacity === 'number' && Number.isFinite(k.opacity) ? Math.max(0, Math.min(1, k.opacity)) : 1,
        color: typeof k.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(k.color) ? k.color : '#38bdf8',
        easing: k.easing && VALID_EASINGS.has(k.easing) ? k.easing : 'ease-out',
      }))
      .sort((a, b) => a.time - b.time);

    if (keyframes.length === 0) {
      keyframes.push({ id: `kf-init`, time: 0, x: 480, y: 270, scale: 1, rotation: 0, opacity: 1, color: '#38bdf8', easing: 'linear' });
    }

    layers.push({
      id: typeof l.id === 'string' && l.id ? l.id.slice(0, 60) : `layer-${layers.length}`,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 48) : `Layer ${layers.length + 1}`,
      kind,
      visible: typeof l.visible === 'boolean' ? l.visible : true,
      width: typeof l.width === 'number' && Number.isFinite(l.width) ? Math.max(16, Math.min(900, l.width)) : 120,
      height: typeof l.height === 'number' && Number.isFinite(l.height) ? Math.max(16, Math.min(540, l.height)) : 120,
      text: typeof l.text === 'string' ? l.text.slice(0, 120) : undefined,
      subtitle: typeof l.subtitle === 'string' ? l.subtitle.slice(0, 120) : undefined,
      borderRadius: typeof l.borderRadius === 'number' && Number.isFinite(l.borderRadius) ? Math.max(0, Math.min(80, l.borderRadius)) : undefined,
      keyframes,
    });
  }
  return {
    id: typeof p.id === 'string' && p.id.trim() ? p.id.slice(0, 64) : fallbackId,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 64) : 'Untitled Motion',
    fps,
    duration,
    width: 960,
    height: 540,
    background: typeof p.background === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.background) ? p.background : '#09111f',
    layers,
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
  };
}

export function normalizeMotionProjects(raw: unknown): MotionProject[] {
  if (!Array.isArray(raw) || raw.length === 0) return createDefaultMotionProjects();
  const out: MotionProject[] = [];
  for (let i = 0; i < Math.min(raw.length, 16); i++) {
    const proj = normalizeSingleMotionProject(raw[i], `mp-${i + 1}`);
    if (proj) out.push(proj);
  }
  return out.length > 0 ? out : createDefaultMotionProjects();
}

export function exportMotionProjectJson(project: MotionProject): string {
  return JSON.stringify({ format: 'scholar-os-motion-v1', project }, null, 2);
}

export function parseMotionProjectJson(raw: string): MotionProject | null {
  try {
    const parsed = JSON.parse(raw) as { project?: unknown } | unknown;
    const candidate =
      parsed && typeof parsed === 'object' && 'project' in (parsed as Record<string, unknown>)
        ? (parsed as { project: unknown }).project
        : parsed;
    return normalizeSingleMotionProject(candidate, `mp-import-${Date.now()}`);
  } catch {
    return null;
  }
}

export function formatTimecode(time: number, fps: MotionFps): string {
  const safe = Math.max(0, time);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frame = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frame).padStart(2, '0')}`;
}
