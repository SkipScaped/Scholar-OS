import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { soundFx } from '../../utils/soundFx';
import arcadeBackdrop from '../../assets/images/arcade_title_backdrop_1797269467926.jpg';

type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
type DeckMode = 'mixed' | 'chemistry' | 'physics';

interface FallingToken {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  label: string;
  kind: 'target' | 'trap' | 'seeker';
  phaseOffset: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const TARGET_BANK: Record<DeckMode, Array<{ prompt: string; targets: string[]; traps: string[] }>> = {
  mixed: [
    { prompt: 'Catch: Valid O Level Formulas', targets: ['F = ma', 'v = fλ', 'n = C·V', 'V = IR'], traps: ['F = m/a', 'v = f/λ', 'p = m+v'] },
    { prompt: 'Catch: Positive Ion Precipitates', targets: ['Cu²⁺ Blue', 'Fe²⁺ Green', 'Fe³⁺ Brown'], traps: ['Na⁺ White', 'K⁺ Green', 'Cl⁻ Blue'] },
    { prompt: 'Catch: True Logic Outputs', targets: ['1 XOR 0', '1 AND 1', 'NOT 0'], traps: ['1 XOR 1', '0 AND 1', '1 NOR 1'] },
  ],
  chemistry: [
    { prompt: 'Catch: Gas Test Positives', targets: ['H₂ Pop', 'O₂ Relights', 'CO₂ Milky'], traps: ['H₂ Milky', 'O₂ Pop', 'CO₂ Blue'] },
    { prompt: 'Catch: Transition Metal Ions', targets: ['Cu²⁺', 'Fe²⁺', 'Fe³⁺', 'Zn²⁺'], traps: ['H⁺', 'OH⁻', 'SO₄²⁻'] },
  ],
  physics: [
    { prompt: 'Catch: SI Units Only', targets: ['Newton', 'Joule', 'Watt', 'Pascal'], traps: ['kW·h', 'cm/s', 'g/cm³'] },
    { prompt: 'Catch: Wave & Optics Laws', targets: ['v = fλ', 'n = sini/sinr', 'T = 1/f'], traps: ['v = λ/f', 'n = r/i', 'T = f²'] },
  ],
};

export const ScholarArcadeApp: React.FC = () => {
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return 'playing';
    }
    return 'title';
  });
  const [deckMode, setDeckMode] = useState<DeckMode>('mixed');
  const [hud, setHud] = useState({
    score: 0,
    bestScore: 0,
    lives: 3,
    combo: 0,
    wave: 1,
    pulseCooldown: 0,
    prompt: TARGET_BANK.mixed[0].prompt,
  });
  const [muted, setMuted] = useState(() => soundFx.isMuted());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const deckModeRef = useRef<DeckMode>(deckMode);

  // Isolated mutable simulation state (never passed into React state per frame)
  const simRef = useRef({
    playerX: 400,
    playerW: 112,
    keys: { left: false, right: false },
    pointerX: null as number | null,
    tokens: [] as FallingToken[],
    nextId: 1,
    spawnTimer: 0,
    score: 0,
    bestScore: 0,
    lives: 3,
    combo: 0,
    wave: 1,
    promptIdx: 0,
    pulseCooldown: 0,
    pulseRingRadius: 0,
    hitstop: 0,
    trauma: 0,
    particles: Array.from({ length: 80 }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      color: '#38bdf8',
    })),
    floaters: [] as FloatingLabel[],
  });

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [phase]);

  useEffect(() => {
    deckModeRef.current = deckMode;
  }, [deckMode]);

  const spawnBurst = (x: number, y: number, color: string, count = 14) => {
    const pool = simRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.4;
        const speed = 75 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(angle) * speed;
        pool[i].vy = Math.sin(angle) * speed;
        pool[i].life = 0.42;
        pool[i].maxLife = 0.42;
        pool[i].color = color;
        spawned++;
      }
    }
  };

  const resetRun = useCallback(() => {
    const bank = TARGET_BANK[deckModeRef.current];
    const sim = simRef.current;
    sim.playerX = 400;
    sim.tokens = [
      {
        id: sim.nextId++,
        x: 260,
        y: 62,
        vx: 0,
        vy: 110,
        radius: 26,
        label: bank[0].targets[0],
        kind: 'target',
        phaseOffset: 0,
      },
      {
        id: sim.nextId++,
        x: 540,
        y: 120,
        vx: 55,
        vy: 108,
        radius: 26,
        label: bank[0].traps[0],
        kind: 'trap',
        phaseOffset: 1.2,
      },
    ];
    sim.spawnTimer = 0.65;
    sim.score = 0;
    sim.lives = 3;
    sim.combo = 0;
    sim.wave = 1;
    sim.promptIdx = 0;
    sim.pulseCooldown = 0;
    sim.pulseRingRadius = 0;
    sim.hitstop = 0;
    sim.trauma = 0;
    sim.floaters = [];
    setHud((prev) => ({
      ...prev,
      score: 0,
      lives: 3,
      combo: 0,
      wave: 1,
      pulseCooldown: 0,
      prompt: bank[0].prompt,
    }));
  }, []);

  const startGame = useCallback(() => {
    soundFx.playWindowOpen();
    resetRun();
    setPhase('playing');
  }, [resetRun]);

  const triggerPulse = useCallback(() => {
    const sim = simRef.current;
    if (phaseRef.current !== 'playing' || sim.pulseCooldown > 0) return;
    soundFx.playFlip();
    sim.pulseCooldown = 4.0;
    sim.pulseRingRadius = 18;
    sim.hitstop = 0.045;
    sim.trauma = Math.min(1, sim.trauma + 0.35);

    const remaining: FallingToken[] = [];
    for (const t of sim.tokens) {
      if (t.kind !== 'target') {
        spawnBurst(t.x, t.y, '#38bdf8', 10);
        sim.score += 5;
      } else {
        remaining.push(t);
      }
    }
    sim.tokens = remaining;
    sim.floaters.push({ x: sim.playerX, y: 390, text: 'STABILIZER PULSE!', color: '#38bdf8', life: 0.7 });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') simRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') simRef.current.keys.right = true;

      if (phaseRef.current === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startGame();
        return;
      }
      if (e.key === ' ' && phaseRef.current === 'playing') {
        e.preventDefault();
        triggerPulse();
        return;
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (phaseRef.current === 'playing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('playing');
      }
      if ((e.key === 'r' || e.key === 'R') && (phaseRef.current === 'gameover' || phaseRef.current === 'paused')) {
        startGame();
      }
      if (e.key === 'm' || e.key === 'M') {
        const nextMuted = !soundFx.isMuted();
        soundFx.setMuted(nextMuted);
        setMuted(nextMuted);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') simRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') simRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [startGame, triggerPulse]);

  // Main fixed-step 2D Canvas loop (zero per-frame allocations, cached background, pauses when idle/hidden)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const W = 800;
    const H = 460;

    // Pre-bake static background gradient & grid once onto an offscreen canvas (32 calls -> 1 drawImage!)
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = W;
    bgCanvas.height = H;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      const bgGrad = bgCtx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#091124');
      bgGrad.addColorStop(1, '#111b36');
      bgCtx.fillStyle = bgGrad;
      bgCtx.fillRect(0, 0, W, H);

      bgCtx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      bgCtx.lineWidth = 1;
      bgCtx.beginPath();
      for (let gx = 40; gx < W; gx += 40) {
        bgCtx.moveTo(gx, 0);
        bgCtx.lineTo(gx, H);
      }
      for (let gy = 40; gy < H; gy += 40) {
        bgCtx.moveTo(0, gy);
        bgCtx.lineTo(W, gy);
      }
      bgCtx.stroke();
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncTimer = 0;
    let lastHudKey = '';
    let renderedPausedFrame = false;

    const spawnToken = () => {
      const sim = simRef.current;
      const bank = TARGET_BANK[deckModeRef.current];
      const set = bank[sim.promptIdx % bank.length];
      const roll = Math.random();
      const kind: FallingToken['kind'] =
        roll < 0.56 ? 'target' : roll < 0.84 ? 'trap' : 'seeker';
      const label =
        kind === 'target'
          ? set.targets[Math.floor(Math.random() * set.targets.length)]
          : kind === 'trap'
          ? set.traps[Math.floor(Math.random() * set.traps.length)]
          : 'ERROR 404';
      sim.tokens.push({
        id: sim.nextId++,
        x: 60 + Math.random() * (W - 120),
        y: -26,
        vx: kind === 'trap' ? (Math.random() > 0.5 ? 65 : -65) : 0,
        vy: (105 + sim.wave * 18) * (kind === 'seeker' ? 1.15 : 1),
        radius: 26,
        label,
        kind,
        phaseOffset: Math.random() * Math.PI * 2,
      });
    };

    const drawScene = (sim: typeof simRef.current) => {
      ctx.save();
      const shakeMag = sim.trauma * sim.trauma * 10;
      if (shakeMag > 0.25) {
        ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
      }

      // Single blazing-fast blit of cached gradient + grid
      ctx.drawImage(bgCanvas, 0, 0);

      // Pulse wave
      if (sim.pulseRingRadius > 0) {
        ctx.beginPath();
        ctx.arc(sim.playerX, H - 46, sim.pulseRingRadius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Falling tokens (batched font state)
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2;
      for (let i = 0; i < sim.tokens.length; i++) {
        const t = sim.tokens[i];
        ctx.beginPath();
        ctx.roundRect(t.x - 42, t.y - 16, 84, 32, 10);
        if (t.kind === 'target') {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
          ctx.strokeStyle = '#34d399';
        } else if (t.kind === 'trap') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
          ctx.strokeStyle = '#fbbf24';
        } else {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.3)';
          ctx.strokeStyle = '#fb7185';
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(t.label, t.x, t.y);
      }

      // Catcher paddle
      const paddleY = H - 46;
      ctx.beginPath();
      ctx.roundRect(sim.playerX - sim.playerW / 2, paddleY - 8, sim.playerW, 18, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.stroke();

      // Particles
      for (let i = 0; i < sim.particles.length; i++) {
        const p = sim.particles[i];
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score text
      if (sim.floaters.length > 0) {
        ctx.font = '700 13px "Space Grotesk", "Inter", sans-serif';
        for (let i = 0; i < sim.floaters.length; i++) {
          const f = sim.floaters[i];
          ctx.globalAlpha = Math.min(1, f.life * 1.5);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, f.x, f.y);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    };

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const sim = simRef.current;
      const isPlaying = phaseRef.current === 'playing';

      // Skip continuous canvas redraws when sitting idle on title, paused, or gameover!
      if (!isPlaying) {
        lastTime = now;
        if (!renderedPausedFrame) {
          drawScene(sim);
          renderedPausedFrame = true;
        }
        return;
      }
      renderedPausedFrame = false;

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (sim.hitstop > 0) {
        sim.hitstop = Math.max(0, sim.hitstop - dt);
      } else {
        const speed = 460;
        if (sim.keys.left) sim.playerX -= speed * dt;
        if (sim.keys.right) sim.playerX += speed * dt;
        if (sim.pointerX !== null) {
          sim.playerX += (sim.pointerX - sim.playerX) * Math.min(1, dt * 14);
        }
        sim.playerX = Math.max(sim.playerW / 2 + 10, Math.min(W - sim.playerW / 2 - 10, sim.playerX));

        if (sim.pulseCooldown > 0) sim.pulseCooldown = Math.max(0, sim.pulseCooldown - dt);
        if (sim.pulseRingRadius > 0) {
          sim.pulseRingRadius += 620 * dt;
          if (sim.pulseRingRadius > 420) sim.pulseRingRadius = 0;
        }
        if (sim.trauma > 0) sim.trauma = Math.max(0, sim.trauma - dt * 2.2);

        sim.spawnTimer -= dt;
        if (sim.spawnTimer <= 0) {
          spawnToken();
          sim.spawnTimer = Math.max(0.45, 1.15 - sim.wave * 0.08);
        }

        // In-place token update & collision (zero heap allocations per frame)
        const paddleY = H - 46;
        for (let i = sim.tokens.length - 1; i >= 0; i--) {
          const t = sim.tokens[i];
          t.y += t.vy * dt;
          if (t.kind === 'trap') {
            t.x += Math.sin(now * 0.004 + t.phaseOffset) * 110 * dt;
          } else if (t.kind === 'seeker') {
            t.x += Math.sign(sim.playerX - t.x) * 72 * dt;
          }
          t.x = Math.max(30, Math.min(W - 30, t.x));

          const hitPaddle =
            t.y + t.radius >= paddleY - 8 &&
            t.y - t.radius <= paddleY + 14 &&
            Math.abs(t.x - sim.playerX) <= sim.playerW / 2 + t.radius * 0.7;

          if (hitPaddle) {
            if (t.kind === 'target') {
              soundFx.playSuccess();
              sim.combo += 1;
              const gain = 10 * Math.min(5, 1 + Math.floor(sim.combo / 3));
              sim.score += gain;
              sim.bestScore = Math.max(sim.bestScore, sim.score);
              sim.wave = 1 + Math.floor(sim.score / 100);
              if (sim.score % 80 < 15) sim.promptIdx += 1;
              spawnBurst(t.x, paddleY - 8, '#10b981', 12);
              sim.floaters.push({ x: t.x, y: paddleY - 18, text: `+${gain}`, color: '#34d399', life: 0.6 });
            } else {
              soundFx.playError();
              sim.combo = 0;
              sim.lives -= 1;
              sim.hitstop = 0.05;
              sim.trauma = 0.75;
              spawnBurst(t.x, paddleY - 8, '#f43f5e', 16);
              sim.floaters.push({ x: t.x, y: paddleY - 18, text: 'TRAP HIT!', color: '#fb7185', life: 0.7 });
              if (sim.lives <= 0) setPhase('gameover');
            }
            sim.tokens.splice(i, 1);
          } else if (t.y - t.radius > H + 20) {
            sim.tokens.splice(i, 1);
          }
        }
      }

      // In-place particle & floater updates
      for (let i = 0; i < sim.particles.length; i++) {
        const p = sim.particles[i];
        if (!p.active) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) p.active = false;
      }
      for (let i = sim.floaters.length - 1; i >= 0; i--) {
        const f = sim.floaters[i];
        f.y -= 38 * dt;
        f.life -= dt;
        if (f.life <= 0) sim.floaters.splice(i, 1);
      }

      // Throttled HUD sync only when values actually change
      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.1) {
        hudSyncTimer = 0;
        const bank = TARGET_BANK[deckModeRef.current];
        const cd = Number(sim.pulseCooldown.toFixed(1));
        const prompt = bank[sim.promptIdx % bank.length].prompt;
        const key = `${sim.score}|${sim.lives}|${sim.combo}|${sim.wave}|${cd}|${prompt}`;
        if (key !== lastHudKey) {
          lastHudKey = key;
          setHud({
            score: sim.score,
            bestScore: sim.bestScore,
            lives: Math.max(0, sim.lives),
            combo: sim.combo,
            wave: sim.wave,
            pulseCooldown: cd,
            prompt,
          });
        }
      }

      drawScene(sim);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative w-full h-full min-h-[450px] bg-slate-950 text-white flex flex-col select-none overflow-hidden">
      {/* Minimal in-game HUD */}
      {phase !== 'title' && (
        <div className="h-11 px-4 border-b border-white/10 bg-slate-900/95 flex items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-4">
            <span className="font-mono font-bold text-sky-400 tabular-nums">SCORE {hud.score}</span>
            <span className="font-mono text-emerald-400 tabular-nums">COMBO ×{hud.combo}</span>
            <span className="font-mono text-amber-400 tabular-nums">WAVE {hud.wave}</span>
            <span className="hidden md:inline font-medium text-slate-200">{hud.prompt}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-rose-400" aria-label={`Lives ${hud.lives}`}>
              {'♥'.repeat(hud.lives)}{'♡'.repeat(Math.max(0, 3 - hud.lives))}
            </span>
            <button
              type="button"
              onClick={triggerPulse}
              disabled={hud.pulseCooldown > 0 || phase !== 'playing'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 text-white disabled:opacity-40 cursor-pointer"
            >
              <Zap className="w-3 h-3" />
              {hud.pulseCooldown > 0 ? `${hud.pulseCooldown}s` : 'Pulse [Space]'}
            </button>
            <button
              type="button"
              aria-label="Toggle pause"
              onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : 'playing'))}
              className="p-1.5 rounded-md bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              aria-label="Toggle mute"
              onClick={() => {
                const next = !muted;
                soundFx.setMuted(next);
                setMuted(next);
              }}
              className="p-1.5 rounded-md bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Isolated Canvas */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-slate-950">
        <canvas
          ref={canvasRef}
          width={800}
          height={460}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            simRef.current.pointerX = ((e.clientX - rect.left) / rect.width) * 800;
          }}
          onPointerLeave={() => {
            simRef.current.pointerX = null;
          }}
          className="w-full h-full object-contain block"
        />

        {/* Title Overlay */}
        {phase === 'title' && (
          <div className="absolute inset-0 bg-slate-950 flex items-center">
            <img
              src={arcadeBackdrop}
              alt="Formula and Ion Catcher arcade backdrop"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-85"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(2,6,23,0.92) 0%, rgba(2,6,23,0.72) 48%, rgba(2,6,23,0.25) 100%)',
              }}
            />

            <div className="relative z-10 max-w-md px-8 space-y-5">
              <div className="flex items-center gap-3">
                <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
                  <polygon points="22,3 40,13 40,31 22,41 4,31 4,13" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" strokeWidth="2.2" />
                  <circle cx="22" cy="22" r="6" fill="#34d399" />
                </svg>
                <span className="text-xs font-mono uppercase tracking-widest text-sky-400">
                  O Level STEM Arcade
                </span>
              </div>

              <h3 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                Formula &amp; Ion Catcher
              </h3>

              <p className="text-xs leading-relaxed text-slate-300">
                Catch valid Physics formulas, Chemistry ion tests, and Logic outputs. Dodge wrong equations and seeking error glitches.
              </p>

              <div className="flex flex-wrap gap-2">
                {(['mixed', 'chemistry', 'physics'] as DeckMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setDeckMode(mode);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                      deckMode === mode ? 'bg-white text-slate-950' : 'bg-white/15 text-slate-200 hover:bg-white/25'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={startGame}
                  className="px-6 py-2.5 rounded-xl bg-sky-500 text-slate-950 text-sm font-bold hover:bg-sky-400 cursor-pointer"
                >
                  Start Revision Run
                </button>
              </div>

              <p className="text-[11px] font-mono text-slate-400">
                Move: A/D, ←/→ or Mouse · Pulse: Space · Pause: P/Esc · Mute: M
              </p>
            </div>
          </div>
        )}

        {/* Pause Overlay */}
        {phase === 'paused' && (
          <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4">
            <div className="w-full max-w-xs rounded-2xl bg-slate-900 border border-white/15 p-6 text-center space-y-4">
              <h4 className="text-lg font-bold">Simulation Paused</h4>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setPhase('playing')}
                  className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Resume [P]
                </button>
                <button
                  type="button"
                  onClick={startGame}
                  className="w-full py-2 rounded-lg bg-white/10 text-xs font-medium cursor-pointer"
                >
                  Restart [R]
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('title')}
                  className="w-full py-2 rounded-lg bg-white/10 text-xs font-medium cursor-pointer"
                >
                  Title Screen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {phase === 'gameover' && (
          <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center p-4">
            <div className="w-full max-w-xs rounded-2xl bg-slate-900 border border-white/15 p-6 text-center space-y-4">
              <h4 className="text-xl font-bold text-rose-400">Run Complete</h4>
              <div className="space-y-1 text-xs font-mono">
                <p>Final Score: <strong className="text-white">{hud.score}</strong></p>
                <p>Best Score: <strong className="text-sky-400">{hud.bestScore}</strong></p>
                <p>Wave Reached: <strong className="text-amber-400">{hud.wave}</strong></p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Play Again [R]
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('title')}
                  className="w-full py-2 rounded-lg bg-white/10 text-xs font-medium cursor-pointer"
                >
                  Back to Title
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
