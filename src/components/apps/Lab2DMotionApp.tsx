import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Diamond,
  Download,
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ScholarState, VfsFile } from '../../utils/storage';
import {
  computeKinematicsTelemetry,
  computeSnellLaw,
  createDefaultMotionProjects,
  createNewMotionLayer,
  createPresetBodies,
  createPresetObstacles,
  deleteKeyframe,
  EASING_OPTIONS,
  exportMotionProjectJson,
  formatTimecode,
  parseMotionProjectJson,
  sampleLayerAtTime,
  snapTimeToFrame,
  snapValue,
  stepKinematics,
  upsertKeyframe,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type EasingPreset,
  type MotionFps,
  type MotionLayerKind,
  type MotionProject,
  type ParticleShape,
  type Sim2dParams,
  type Sim2dPresetId,
  type SimBody,
  type SimParticle,
  type VectorFieldMode,
} from '../../utils/lab2dLogic';
import { renderMotionStageFrame, renderSim2dFrame } from '../lab2d/canvasRenderers';
import { Button } from '../ui/button';

interface Lab2DMotionAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

const PRESETS: Array<{ id: Sim2dPresetId; label: string }> = [
  { id: 'kinematics', label: 'Kinematics' },
  { id: 'waves', label: 'Waves' },
  { id: 'optics', label: 'Optics' },
  { id: 'vector-field', label: 'Vector Field' },
  { id: 'particles', label: 'Particles' },
];

const LAYER_KINDS: MotionLayerKind[] = ['rect', 'ellipse', 'triangle', 'text', 'path', 'card'];
const PARTICLE_COLORS = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#fb7185'];

export const Lab2DMotionApp: React.FC<Lab2DMotionAppProps> = ({ state, updateState }) => {
  const [mode, setMode] = useState<'sim' | 'motion'>('sim');
  const [notice, setNotice] = useState<string | null>(null);

  // ---- 2D Simulation state (refs for 60fps loop) ----
  const [preset, setPreset] = useState<Sim2dPresetId>(state.lab2dScene.preset);
  const [params, setParams] = useState<Sim2dParams>(state.lab2dScene.params);
  const [simPlaying, setSimPlaying] = useState(true);
  const [telemetry, setTelemetry] = useState({ ke: 0, mom: 0, maxV: 0, count: 0 });
  const [zoom, setZoom] = useState(1);

  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bodiesRef = useRef<SimBody[]>(
    state.lab2dScene.bodies.length > 0 ? state.lab2dScene.bodies.map((b) => ({ ...b, trail: [] })) : createPresetBodies(),
  );
  const obstaclesRef = useRef(createPresetObstacles());
  const particlesRef = useRef<SimParticle[]>([]);
  const simTimeRef = useRef(0);
  const emitAccumRef = useRef(0);
  const probeRef = useRef({ x: WORLD_WIDTH * 0.62, y: WORLD_HEIGHT * 0.36 });
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const simPlayingRef = useRef(simPlaying);
  simPlayingRef.current = simPlaying;
  const dragRef = useRef<
    | null
    | { kind: 'body'; id: string }
    | { kind: 'probe' }
    | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
  >(null);
  const selectedBodyIdRef = useRef<string | null>(null);

  // ---- Motion Graphics state ----
  const projects = state.motionProjects.length > 0 ? state.motionProjects : createDefaultMotionProjects();
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const activeProject = useMemo(
    () => projects.find((p) => p.id === projectId) || projects[0],
    [projects, projectId],
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    activeProject?.layers[0]?.id || null,
  );
  const [motionPlaying, setMotionPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [easing, setEasing] = useState<EasingPreset>('ease-out');

  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionTimeRef = useRef(0);
  const motionPlayingRef = useRef(false);
  motionPlayingRef.current = motionPlaying;
  const activeProjectRef = useRef<MotionProject>(activeProject);
  activeProjectRef.current = activeProject;
  const selectedLayerIdRef = useRef<string | null>(selectedLayerId);
  selectedLayerIdRef.current = selectedLayerId;
  const motionDragRef = useRef<{ layerId: string; offsetX: number; offsetY: number } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(id);
  }, [notice]);

  const updateProject = (updater: (p: MotionProject) => MotionProject) => {
    updateState((prev) => {
      const list = prev.motionProjects.length > 0 ? prev.motionProjects : createDefaultMotionProjects();
      const targetId = activeProject.id;
      return {
        ...prev,
        motionProjects: list.map((p) => (p.id === targetId ? { ...updater(p), updatedAt: new Date().toISOString() } : p)),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  // Persist lab2d scene preset/params debounced
  useEffect(() => {
    const id = window.setTimeout(() => {
      updateState((prev) => ({
        ...prev,
        lab2dScene: {
          preset,
          params,
          bodies: bodiesRef.current.map(({ trail: _t, ...rest }) => rest),
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      }));
    }, 600);
    return () => window.clearTimeout(id);
  }, [preset, params, updateState]);

  const spawnBurst = (wx: number, wy: number, count = 22) => {
    const list = particlesRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const speed = 60 + Math.random() * 200;
      const maxLife = 0.9 + Math.random() * 1.4;
      list.push({
        x: wx,
        y: wy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: 3 + Math.random() * 5,
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        shape: paramsRef.current.particleShape,
      });
    }
    if (list.length > 600) list.splice(0, list.length - 600);
  };

  const stepSimOnce = (dt: number) => {
    simTimeRef.current += dt;
    const p = paramsRef.current;
    if (presetRef.current === 'kinematics') {
      const dragId = dragRef.current?.kind === 'body' ? dragRef.current.id : null;
      const next = stepKinematics(
        bodiesRef.current,
        obstaclesRef.current,
        { gravity: p.gravity * 36, restitution: p.restitution, friction: p.friction },
        { width: WORLD_WIDTH, height: WORLD_HEIGHT },
        dt,
      );
      if (dragId) {
        const orig = bodiesRef.current.find((b) => b.id === dragId);
        bodiesRef.current = next.map((b) => (b.id === dragId && orig ? { ...b, x: orig.x, y: orig.y, vx: 0, vy: 0 } : b));
      } else {
        bodiesRef.current = next;
      }
      for (const b of bodiesRef.current) {
        const tr = b.trail ? [...b.trail, { x: b.x, y: b.y }] : [{ x: b.x, y: b.y }];
        if (tr.length > 36) tr.shift();
        b.trail = tr;
      }
    } else if (presetRef.current === 'particles') {
      emitAccumRef.current += p.emitRate * dt;
      while (emitAccumRef.current >= 1) {
        emitAccumRef.current -= 1;
        const maxLife = 1.2 + Math.random() * 1.4;
        particlesRef.current.push({
          x: WORLD_WIDTH / 2 + (Math.random() - 0.5) * 40,
          y: WORLD_HEIGHT * 0.25,
          vx: (Math.random() - 0.5) * 180,
          vy: -40 - Math.random() * 120,
          life: maxLife,
          maxLife,
          size: 3 + Math.random() * 4,
          color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
          shape: p.particleShape,
        });
      }
      const nextP: SimParticle[] = [];
      for (const pt of particlesRef.current) {
        pt.life -= dt;
        if (pt.life <= 0) continue;
        pt.vy += p.particleGravity * 28 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.y > WORLD_HEIGHT - pt.size) {
          pt.y = WORLD_HEIGHT - pt.size;
          pt.vy *= -0.7;
        }
        nextP.push(pt);
      }
      particlesRef.current = nextP.slice(-600);
    }
  };

  // Simulation rAF loop
  useEffect(() => {
    if (mode !== 'sim') return;
    let raf = 0;
    let last = performance.now();
    let lastTel = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (simPlayingRef.current) {
        stepSimOnce(dt);
      }
      const canvas = simCanvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(100, Math.round(rect.width * dpr));
        const h = Math.max(100, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderSim2dFrame(ctx, rect.width, rect.height, {
            preset: presetRef.current,
            params: paramsRef.current,
            bodies: bodiesRef.current,
            obstacles: obstaclesRef.current,
            particles: particlesRef.current,
            simTime: simTimeRef.current,
            probe: probeRef.current,
            pan: panRef.current,
            zoom: zoomRef.current,
            selectedBodyId: selectedBodyIdRef.current,
          });
        }
      }
      if (now - lastTel > 125) {
        lastTel = now;
        const tel = computeKinematicsTelemetry(bodiesRef.current);
        setTelemetry({
          ke: Math.round(tel.kineticEnergy / 100),
          mom: Number((tel.momentumMag / 10).toFixed(1)),
          maxV: Number((tel.maxSpeed / 10).toFixed(1)),
          count: presetRef.current === 'particles' ? particlesRef.current.length : tel.count,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // Motion rAF loop
  useEffect(() => {
    if (mode !== 'motion') return;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const proj = activeProjectRef.current;
      if (motionPlayingRef.current && proj) {
        motionTimeRef.current = (motionTimeRef.current + dt) % Math.max(1, proj.duration);
        if (now - lastUi > 40) {
          lastUi = now;
          setPlayhead(motionTimeRef.current);
        }
      }
      const canvas = motionCanvasRef.current;
      if (canvas && proj) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderMotionStageFrame(
            ctx,
            canvas.width,
            canvas.height,
            proj,
            motionTimeRef.current,
            selectedLayerIdRef.current,
          );
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const canvas = simCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const fitScale = Math.min((rect.width - 24) / WORLD_WIDTH, (rect.height - 24) / WORLD_HEIGHT);
    const scale = Math.max(0.25, fitScale * zoomRef.current);
    const ox = (rect.width - WORLD_WIDTH * scale) / 2 + panRef.current.x;
    const oy = (rect.height - WORLD_HEIGHT * scale) / 2 + panRef.current.y;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  };

  const handleSimPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const w = clientToWorld(e.clientX, e.clientY);
    if (preset === 'particles') {
      spawnBurst(w.x, w.y, 26);
      return;
    }
    if (preset === 'kinematics') {
      const hit = bodiesRef.current.find((b) => Math.hypot(b.x - w.x, b.y - w.y) <= b.radius + 8);
      if (hit) {
        selectedBodyIdRef.current = hit.id;
        dragRef.current = { kind: 'body', id: hit.id };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (preset === 'waves' || preset === 'vector-field') {
      if (Math.hypot(probeRef.current.x - w.x, probeRef.current.y - w.y) <= 22) {
        dragRef.current = { kind: 'probe' };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    dragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origX: panRef.current.x, origY: panRef.current.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSimPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      panRef.current = { x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) };
      return;
    }
    const w = clientToWorld(e.clientX, e.clientY);
    const nx = params.gridSnap ? snapValue(w.x) : w.x;
    const ny = params.gridSnap ? snapValue(w.y) : w.y;
    if (d.kind === 'probe') {
      probeRef.current = {
        x: Math.max(0, Math.min(WORLD_WIDTH, nx)),
        y: Math.max(0, Math.min(WORLD_HEIGHT, ny)),
      };
    } else if (d.kind === 'body') {
      bodiesRef.current = bodiesRef.current.map((b) =>
        b.id === d.id
          ? { ...b, x: Math.max(b.radius, Math.min(WORLD_WIDTH - b.radius, nx)), y: Math.max(b.radius, Math.min(WORLD_HEIGHT - b.radius, ny)), vx: 0, vy: 0 }
          : b,
      );
    }
  };

  const handleCaptureSnapshot = (target: 'finder' | 'notes') => {
    const canvas = mode === 'sim' ? simCanvasRef.current : motionCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `lab2d-${mode === 'sim' ? preset : 'motion'}-${stamp}.png`;
    if (target === 'finder') {
      const vfs: VfsFile = {
        id: `vfs-lab-${Date.now()}`,
        folderId: 'folder-uploads',
        name: filename,
        ext: 'image',
        mimeType: 'image/png',
        content: '',
        dataUrl,
        sizeBytes: Math.round((dataUrl.length * 3) / 4),
        trashed: false,
        updatedAt: new Date().toISOString(),
      };
      updateState((prev) => ({ ...prev, vfsFiles: [vfs, ...prev.vfsFiles], updatedAt: new Date().toISOString() }));
      setNotice(`Saved ${filename} to Finder → Uploads & Media.`);
    } else {
      updateState((prev) => ({
        ...prev,
        notes: [
          {
            id: `note-lab-${Date.now()}`,
            title: `2D Lab Snapshot: ${mode === 'sim' ? preset : activeProject.name}`,
            subject: 'Physics',
            topic: '2D & Motion Lab',
            content: `Captured ${mode === 'sim' ? `preset "${preset}"` : `frame at ${formatTimecode(playhead, activeProject.fps)}`} from 2D & Motion Lab.\n\n![${filename}](${dataUrl})`,
            isCheatSheet: false,
            updatedAt: new Date().toISOString(),
          },
          ...prev.notes,
        ],
        updatedAt: new Date().toISOString(),
      }));
      setNotice('Saved snapshot note to Notes Vault.');
    }
  };

  const selectedLayer = useMemo(
    () => activeProject?.layers.find((l) => l.id === selectedLayerId) || null,
    [activeProject, selectedLayerId],
  );
  const sampledTransform = useMemo(
    () => (selectedLayer ? sampleLayerAtTime(selectedLayer, playhead) : null),
    [selectedLayer, playhead],
  );

  const patchSelectedLayerKf = (patch: Partial<{ x: number; y: number; scale: number; rotation: number; opacity: number; color: string; easing: EasingPreset }>) => {
    if (!selectedLayer) return;
    const t = snapTimeToFrame(playhead, activeProject.fps);
    updateProject((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === selectedLayer.id ? upsertKeyframe(l, t, { easing, ...patch }) : l)),
    }));
  };

  const snell = computeSnellLaw(params.n1, params.n2, params.incidentDeg);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#060a12] text-slate-100">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-4 py-2">
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900/80 p-0.5">
          <button
            type="button"
            onClick={() => setMode('sim')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition ${
              mode === 'sim' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            2D Simulation Lab
          </button>
          <button
            type="button"
            onClick={() => setMode('motion')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition ${
              mode === 'motion' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Motion Graphics Studio
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => handleCaptureSnapshot('finder')}>
            <Camera className="h-3.5 w-3.5" />
            Save PNG to Finder
          </Button>
          <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => handleCaptureSnapshot('notes')}>
            <StickyNote className="h-3.5 w-3.5" />
            Save to Notes
          </Button>
        </div>
      </div>

      {notice && (
        <div className="border-b border-emerald-400/20 bg-emerald-500/10 px-4 py-1.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {mode === 'sim' ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <canvas
              ref={simCanvasRef}
              onPointerDown={handleSimPointerDown}
              onPointerMove={handleSimPointerMove}
              onPointerUp={() => { dragRef.current = null; }}
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) => Math.max(0.5, Math.min(2.4, Number((z - e.deltaY * 0.001).toFixed(2)))));
              }}
              className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
            />
            <div className="absolute top-3 left-3 flex flex-wrap gap-1">
              {PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setPreset(pr.id);
                    if (pr.id === 'particles' && particlesRef.current.length === 0) {
                      spawnBurst(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 32);
                    }
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium backdrop-blur-md transition ${
                    preset === pr.id
                      ? 'border-sky-400/60 bg-sky-500/25 text-white'
                      : 'border-white/10 bg-slate-950/65 text-slate-300 hover:bg-slate-900/80'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
            <div className="absolute bottom-3 left-3 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-950/75 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md tabular-nums">
              {preset === 'optics' ? (
                <span>
                  θ₁={snell.incidentDeg.toFixed(1)}° ·{' '}
                  {snell.totalInternalReflection ? 'TIR' : `θ₂=${snell.refractedDeg?.toFixed(1) ?? '—'}°`}
                  {snell.criticalDeg !== null ? ` · θc=${snell.criticalDeg.toFixed(1)}°` : ''}
                </span>
              ) : (
                <>
                  <span>Objects: {telemetry.count}</span>
                  {preset === 'kinematics' && (
                    <>
                      <span>KE: {telemetry.ke} J</span>
                      <span>|p|: {telemetry.mom}</span>
                      <span>vₘₐₓ: {telemetry.maxV}</span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <aside className="w-64 shrink-0 overflow-y-auto border-l border-white/10 bg-slate-950/70 p-4 space-y-4 text-xs">
            <div className="flex items-center gap-1.5">
              <Button size="sm" className="flex-1 gap-1" onClick={() => setSimPlaying((v) => !v)}>
                {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {simPlaying ? 'Pause' : 'Play'}
              </Button>
              <Button size="sm" variant="outline" className="w-8 p-0" onClick={() => { setSimPlaying(false); stepSimOnce(1 / 60); }} aria-label="Step frame">
                <SkipForward className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-8 p-0"
                onClick={() => {
                  bodiesRef.current = createPresetBodies();
                  particlesRef.current = [];
                  simTimeRef.current = 0;
                  panRef.current = { x: 0, y: 0 };
                  setZoom(1);
                }}
                aria-label="Reset simulation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            {preset === 'kinematics' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Gravity</span><span className="font-mono tabular-nums">{params.gravity.toFixed(1)} m/s²</span></div>
                  <input type="range" min={-15} max={25} step={0.5} value={params.gravity} onChange={(e) => setParams((p) => ({ ...p, gravity: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Restitution (e)</span><span className="font-mono tabular-nums">{params.restitution.toFixed(2)}</span></div>
                  <input type="range" min={0.1} max={1} step={0.05} value={params.restitution} onChange={(e) => setParams((p) => ({ ...p, restitution: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Damping</span><span className="font-mono tabular-nums">{params.friction.toFixed(3)}</span></div>
                  <input type="range" min={0} max={0.12} step={0.005} value={params.friction} onChange={(e) => setParams((p) => ({ ...p, friction: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
              </div>
            )}

            {preset === 'waves' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Frequency</span><span className="font-mono tabular-nums">{params.waveFreq.toFixed(1)} Hz</span></div>
                  <input type="range" min={0.5} max={5} step={0.1} value={params.waveFreq} onChange={(e) => setParams((p) => ({ ...p, waveFreq: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Source spacing</span><span className="font-mono tabular-nums">{params.waveSep} px</span></div>
                  <input type="range" min={60} max={420} step={10} value={params.waveSep} onChange={(e) => setParams((p) => ({ ...p, waveSep: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
              </div>
            )}

            {preset === 'optics' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Incident angle θ₁</span><span className="font-mono tabular-nums">{params.incidentDeg}°</span></div>
                  <input type="range" min={0} max={85} step={1} value={params.incidentDeg} onChange={(e) => setParams((p) => ({ ...p, incidentDeg: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Medium 1 (n₁)</span><span className="font-mono tabular-nums">{params.n1.toFixed(2)}</span></div>
                  <input type="range" min={1.0} max={2.42} step={0.05} value={params.n1} onChange={(e) => setParams((p) => ({ ...p, n1: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Medium 2 (n₂)</span><span className="font-mono tabular-nums">{params.n2.toFixed(2)}</span></div>
                  <input type="range" min={1.0} max={2.42} step={0.05} value={params.n2} onChange={(e) => setParams((p) => ({ ...p, n2: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
              </div>
            )}

            {preset === 'vector-field' && (
              <label className="block space-y-1">
                <span>Field pattern</span>
                <select
                  value={params.fieldMode}
                  onChange={(e) => setParams((p) => ({ ...p, fieldMode: e.target.value as VectorFieldMode }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-white"
                >
                  <option value="radial">Radial (source)</option>
                  <option value="vortex">Vortex (circulation)</option>
                  <option value="dipole">Dipole</option>
                  <option value="saddle">Saddle</option>
                </select>
              </label>
            )}

            {preset === 'particles' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Emit rate</span><span className="font-mono tabular-nums">{params.emitRate}/s</span></div>
                  <input type="range" min={0} max={120} step={5} value={params.emitRate} onChange={(e) => setParams((p) => ({ ...p, emitRate: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between"><span>Gravity</span><span className="font-mono tabular-nums">{params.particleGravity.toFixed(1)}</span></div>
                  <input type="range" min={-10} max={20} step={0.5} value={params.particleGravity} onChange={(e) => setParams((p) => ({ ...p, particleGravity: Number(e.target.value) }))} className="w-full accent-sky-400" />
                </label>
                <label className="block space-y-1">
                  <span>Shape</span>
                  <select
                    value={params.particleShape}
                    onChange={(e) => setParams((p) => ({ ...p, particleShape: e.target.value as ParticleShape }))}
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-white"
                  >
                    {(['circle', 'square', 'diamond', 'star'] as ParticleShape[]).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Viewport overlays</div>
              {([
                ['showGrid', 'Grid'],
                ['gridSnap', 'Snap to grid'],
                ['showVectors', 'Velocity vectors'],
                ['showRulers', 'Axis rulers'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-slate-300">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={params[key]}
                    onChange={(e) => setParams((p) => ({ ...p, [key]: e.target.checked }))}
                    className="accent-sky-400"
                  />
                </label>
              ))}
              <label className="block space-y-1 pt-1">
                <div className="flex justify-between"><span>Zoom</span><span className="font-mono tabular-nums">{Math.round(zoom * 100)}%</span></div>
                <input type="range" min={0.5} max={2.4} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-sky-400" />
              </label>
            </div>
          </aside>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Layers */}
            <aside className="flex w-52 shrink-0 flex-col border-r border-white/10 bg-slate-950/65 p-3 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-300">Layers</span>
                <select
                  value={activeProject.id}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                    const next = projects.find((p) => p.id === e.target.value);
                    setSelectedLayerId(next?.layers[0]?.id || null);
                  }}
                  aria-label="Select motion project"
                  className="max-w-[110px] truncate rounded border border-white/10 bg-slate-900 px-1.5 py-0.5 text-[10px] text-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-1">
                {LAYER_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      const created = createNewMotionLayer(k, activeProject.layers.length);
                      updateProject((p) => ({ ...p, layers: [...p.layers, created] }));
                      setSelectedLayerId(created.id);
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    {k}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto space-y-1">
                {activeProject.layers.map((layer) => (
                  <div
                    key={layer.id}
                    onClick={() => setSelectedLayerId(layer.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedLayerId(layer.id)}
                    className={`flex items-center justify-between rounded-md px-2 py-1.5 ${
                      layer.id === selectedLayerId ? 'bg-sky-500/20 text-white' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{layer.name}</span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          updateProject((p) => ({
                            ...p,
                            layers: p.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)),
                          }))
                        }
                        aria-label={`Toggle ${layer.name} visibility`}
                      >
                        {layer.visible ? <Eye className="h-3 w-3 text-slate-400" /> : <EyeOff className="h-3 w-3 text-slate-600" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateProject((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== layer.id) }));
                          if (selectedLayerId === layer.id) setSelectedLayerId(null);
                        }}
                        aria-label={`Delete ${layer.name}`}
                      >
                        <Trash2 className="h-3 w-3 text-slate-500 hover:text-rose-400" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-1 border-t border-white/10 pt-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 flex-1 gap-1 px-1.5 text-[10px]"
                  onClick={() => {
                    const blob = new Blob([exportMotionProjectJson(activeProject)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.motion.json`;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  <Download className="h-3 w-3" />
                  Export
                </Button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const parsed = parseMotionProjectJson(await f.text());
                    if (!parsed) {
                      setNotice('Invalid motion project JSON.');
                      return;
                    }
                    updateState((prev) => ({ ...prev, motionProjects: [parsed, ...prev.motionProjects], updatedAt: new Date().toISOString() }));
                    setProjectId(parsed.id);
                    setSelectedLayerId(parsed.layers[0]?.id || null);
                  }}
                />
                <Button size="sm" variant="ghost" className="h-7 flex-1 gap-1 px-1.5 text-[10px]" onClick={() => importRef.current?.click()}>
                  <Upload className="h-3 w-3" />
                  Import
                </Button>
              </div>
            </aside>

            {/* Stage */}
            <div className="flex min-w-0 flex-1 items-center justify-center overflow-auto bg-slate-950/90 p-4">
              <canvas
                ref={motionCanvasRef}
                width={activeProject.width}
                height={activeProject.height}
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = ((e.clientX - rect.left) / rect.width) * activeProject.width;
                  const sy = ((e.clientY - rect.top) / rect.height) * activeProject.height;
                  const hit = [...activeProject.layers].reverse().find((l) => {
                    if (!l.visible) return false;
                    const t = sampleLayerAtTime(l, playhead);
                    return Math.abs(sx - t.x) <= (l.width * t.scale) / 2 + 8 && Math.abs(sy - t.y) <= (l.height * t.scale) / 2 + 8;
                  });
                  if (hit) {
                    setSelectedLayerId(hit.id);
                    const t = sampleLayerAtTime(hit, playhead);
                    motionDragRef.current = { layerId: hit.id, offsetX: sx - t.x, offsetY: sy - t.y };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }
                }}
                onPointerMove={(e) => {
                  const d = motionDragRef.current;
                  if (!d) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = ((e.clientX - rect.left) / rect.width) * activeProject.width;
                  const sy = ((e.clientY - rect.top) / rect.height) * activeProject.height;
                  patchSelectedLayerKf({ x: Math.round(sx - d.offsetX), y: Math.round(sy - d.offsetY) });
                }}
                onPointerUp={() => { motionDragRef.current = null; }}
                className="max-h-full max-w-full rounded-lg border border-white/15 shadow-2xl"
              />
            </div>

            {/* Inspector */}
            <aside className="w-60 shrink-0 overflow-y-auto border-l border-white/10 bg-slate-950/65 p-4 space-y-3 text-xs">
              <div className="font-medium text-slate-300">Inspector</div>
              {selectedLayer && sampledTransform ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">X</span>
                      <input type="number" value={Math.round(sampledTransform.x)} onChange={(e) => patchSelectedLayerKf({ x: Number(e.target.value) })} className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Y</span>
                      <input type="number" value={Math.round(sampledTransform.y)} onChange={(e) => patchSelectedLayerKf({ y: Number(e.target.value) })} className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Scale</span>
                      <input type="number" step={0.1} min={0.1} max={4} value={Number(sampledTransform.scale.toFixed(2))} onChange={(e) => patchSelectedLayerKf({ scale: Number(e.target.value) })} className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Rotation°</span>
                      <input type="number" value={Math.round(sampledTransform.rotation)} onChange={(e) => patchSelectedLayerKf({ rotation: Number(e.target.value) })} className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white" />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400"><span>Opacity</span><span>{Math.round(sampledTransform.opacity * 100)}%</span></div>
                    <input type="range" min={0} max={1} step={0.05} value={sampledTransform.opacity} onChange={(e) => patchSelectedLayerKf({ opacity: Number(e.target.value) })} className="w-full accent-sky-400" />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Color</span>
                    <input type="color" value={sampledTransform.color} onChange={(e) => patchSelectedLayerKf({ color: e.target.value })} className="h-7 w-12 cursor-pointer rounded border border-white/15 bg-transparent" />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-400">Easing</span>
                    <select value={easing} onChange={(e) => setEasing(e.target.value as EasingPreset)} className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 text-xs text-white">
                      {EASING_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  {(selectedLayer.kind === 'text' || selectedLayer.kind === 'card') && (
                    <label className="block space-y-1">
                      <span className="text-[10px] text-slate-400">Label text</span>
                      <input
                        value={selectedLayer.text || ''}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            layers: p.layers.map((l) => (l.id === selectedLayer.id ? { ...l, text: e.target.value } : l)),
                          }))
                        }
                        className="w-full rounded border border-white/15 bg-slate-900 px-2 py-1 text-xs text-white"
                      />
                    </label>
                  )}
                  <Button size="sm" variant="secondary" className="w-full gap-1.5" onClick={() => patchSelectedLayerKf({})}>
                    <Diamond className="h-3 w-3 text-sky-400" />
                    Add / Update Keyframe
                  </Button>
                </>
              ) : (
                <p className="text-slate-500">Select a layer to inspect keyframes.</p>
              )}
            </aside>
          </div>

          {/* Timeline */}
          <div className="shrink-0 border-t border-white/10 bg-slate-950/90 px-4 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Button size="sm" className="h-7 gap-1 px-2.5 text-xs" onClick={() => setMotionPlaying((v) => !v)}>
                  {motionPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {motionPlaying ? 'Pause' : 'Play'}
                </Button>
                <span className="font-mono text-xs text-sky-300 tabular-nums">
                  {formatTimecode(playhead, activeProject.fps)} / {formatTimecode(activeProject.duration, activeProject.fps)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[11px] text-slate-400">
                  FPS
                  <select
                    value={activeProject.fps}
                    onChange={(e) => updateProject((p) => ({ ...p, fps: Number(e.target.value) as MotionFps }))}
                    className="rounded border border-white/10 bg-slate-900 px-1.5 py-0.5 text-white"
                  >
                    <option value={24}>24</option>
                    <option value={30}>30</option>
                    <option value={60}>60</option>
                  </select>
                </label>
                <label className="flex items-center gap-1 text-[11px] text-slate-400">
                  Duration
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={activeProject.duration}
                    onChange={(e) => updateProject((p) => ({ ...p, duration: Math.max(1, Math.min(20, Number(e.target.value) || 4)) }))}
                    className="w-12 rounded border border-white/10 bg-slate-900 px-1.5 py-0.5 font-mono text-white"
                  />
                  s
                </label>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={activeProject.duration}
              step={1 / activeProject.fps}
              value={playhead}
              onChange={(e) => {
                const t = Number(e.target.value);
                motionTimeRef.current = t;
                setPlayhead(t);
              }}
              aria-label="Timeline playhead"
              className="w-full accent-sky-400"
            />
            {selectedLayer && (
              <div className="relative h-6 rounded border border-white/10 bg-slate-900/70">
                {selectedLayer.keyframes.map((kf) => (
                  <button
                    key={kf.id}
                    type="button"
                    title={`Keyframe at ${kf.time.toFixed(2)}s (double-click to remove)`}
                    style={{ left: `${(kf.time / Math.max(1, activeProject.duration)) * 100}%` }}
                    onClick={() => {
                      motionTimeRef.current = kf.time;
                      setPlayhead(kf.time);
                    }}
                    onDoubleClick={() =>
                      updateProject((p) => ({
                        ...p,
                        layers: p.layers.map((l) => (l.id === selectedLayer.id ? deleteKeyframe(l, kf.id) : l)),
                      }))
                    }
                    className="absolute top-1/2 -ml-1.5 -mt-1.5 h-3 w-3 rotate-45 border border-white bg-sky-400 hover:scale-125"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
