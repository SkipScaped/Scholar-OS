import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { TOKENS } from './glyphs';
import { TICKER_ITEMS } from './landingData';
import { useLandingMotion } from './LandingMotionContext';
import { PixelIcon } from './PixelGraphics';

const SWATCH_BG_CLASSES = [
  'bg-[var(--rust)]',
  'bg-[var(--pink)]',
  'bg-[var(--green)]',
  'bg-[var(--blue)]',
  'bg-[var(--lavender)]',
] as const;

// Razor-thin scroll progress bar pinned under the sticky landing header.
export function ScrollProgressBar() {
  const { scrollRef } = useLandingMotion();
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const scroller = scrollRef.current;
    const bar = barRef.current;
    if (!scroller || !bar) return;

    const update = () => {
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const ratio = Math.min(1, Math.max(0, scroller.scrollTop / maxScroll));
      gsap.set(bar, { scaleX: ratio });
    };

    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    if (scroller.firstElementChild) {
      ro.observe(scroller.firstElementChild);
    }

    return () => {
      scroller.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [scrollRef]);

  return (
    <div
      className="fixed top-[var(--header-h)] left-0 right-0 h-[3px] z-[215] pointer-events-none bg-transparent"
      aria-hidden="true"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-[var(--rust-bright)] progress-bar-fill"
      />
    </div>
  );
}

// Seamless GSAP horizontal ticker strip.
export function MotionTickerStrip() {
  const { motionOn } = useLandingMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    tweenRef.current?.kill();
    tweenRef.current = null;

    if (!motionOn) {
      gsap.set(track, { xPercent: 0 });
      return;
    }

    tweenRef.current = gsap.to(track, {
      xPercent: -50,
      duration: 34,
      ease: 'none',
      repeat: -1,
    });

    return () => {
      tweenRef.current?.kill();
    };
  }, [motionOn]);

  return (
    <div
      data-surface="ink"
      onMouseEnter={() => tweenRef.current?.pause()}
      onMouseLeave={() => motionOn && tweenRef.current?.play()}
      className="border-y border-[var(--sodium)] overflow-hidden py-2.5 select-none"
    >
      <div ref={trackRef} className="flex w-max items-center">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center gap-6 pr-6 shrink-0">
            {TICKER_ITEMS.map((item, idx) => (
              <div
                key={`${dup}-${idx}`}
                className="flex items-center gap-3 font-mono-tech text-xs text-[var(--paper)] whitespace-nowrap"
              >
                <span
                  className={`w-2.5 h-2.5 inline-block border border-[var(--paper)]/40 ${
                    SWATCH_BG_CLASSES[idx % SWATCH_BG_CLASSES.length]
                  }`}
                  aria-hidden="true"
                />
                <span>{item}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const RUNTIME_PROFILES = [
  {
    id: 'cpu',
    label: 'CPU (WASM)',
    bucket: 'modelId + dtype (q4/q8)',
    cacheHit: '0 MB after cache',
    networkMode: 'Local shard reuse',
    workers: 4,
    speed: 1.0,
    desc: 'Runs cleanly on laptops and Chromebooks without a dedicated GPU using ONNX Runtime WebAssembly workers.',
  },
  {
    id: 'webgpu',
    label: 'WebGPU (q4f16)',
    bucket: 'modelId + q4f16-webgpu',
    cacheHit: '0 MB after cache',
    networkMode: 'GPU accelerated',
    workers: 8,
    speed: 1.85,
    desc: 'Uses quantized q4f16 weights on supported WebGPU adapters for brisk interactive tutoring and vision tasks.',
  },
  {
    id: 'offline',
    label: 'Offline-Only Cache',
    bucket: 'scholar-os-ai-models',
    cacheHit: '0 outgoing calls',
    networkMode: 'Network blocked',
    workers: 4,
    speed: 1.25,
    desc: 'Blocks all remote fetches and loads strictly from verified persistent browser Cache Storage buckets.',
  },
] as const;

export function LocalAiRuntimeVisualizer({
  onLaunch,
}: {
  onLaunch?: () => void;
}) {
  const { motionOn } = useLandingMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [profileIdx, setProfileIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [compareRedownload, setCompareRedownload] = useState(false);
  const [offlineLockCount, setOfflineLockCount] = useState(0);
  const [offlineLocked, setOfflineLocked] = useState(false);
  const lockTimerRef = useRef<number | null>(null);

  const profile = RUNTIME_PROFILES[profileIdx];

  useEffect(() => {
    return () => {
      if (lockTimerRef.current !== null) {
        window.clearTimeout(lockTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = 680;
    let cssH = 250;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(240, rect.width || 320);
      cssH = Math.max(210, rect.height || 240);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let phase = 0;
    const shards = Array.from({ length: 16 }).map((_, idx) => ({
      lane: idx % 5,
      x: (idx * 53) % 100,
      speed: 0.38 + (idx % 4) * 0.14,
      color: idx % 3 === 0 ? TOKENS.rustBright : idx % 3 === 1 ? TOKENS.mint : TOKENS.sodium,
    }));

    const drawFrame = () => {
      ctx.fillStyle = TOKENS.ink;
      ctx.fillRect(0, 0, cssW, cssH);
      const isCompact = cssW < 460;

      ctx.strokeStyle = 'rgba(243, 172, 240, 0.1)';
      ctx.lineWidth = 1;
      for (let x = 0; x < cssW; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
        ctx.stroke();
      }
      for (let y = 0; y < cssH; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      const splitY = Math.round(cssH * 0.56);
      ctx.fillStyle = TOKENS.paper;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        isCompact
          ? `LOCAL WORKER LANES (${profile.workers} SHARDS)`
          : `LOCAL MODEL CACHE (${profile.workers} WORKER LANES · VERSION-INDEPENDENT)`,
        12,
        18,
      );

      for (let lane = 0; lane < 5; lane++) {
        const y = 32 + lane * 19;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(12, y, cssW - 24, 12);
        ctx.fillStyle = TOKENS.sodium;
        ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`S${lane + 1}`, 16, y + 9);
      }

      const gateX = Math.round(cssW * 0.68);
      ctx.fillStyle = offlineLocked ? TOKENS.mint : TOKENS.rustBright;
      ctx.fillRect(gateX, 26, 3, splitY - 34);
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      const gateLabel = offlineLocked
        ? isCompact
          ? 'OFFLINE LOCKED'
          : 'OFFLINE LOCK · CACHE ONLY'
        : isCompact
        ? 'CACHE GATE'
        : 'CANONICAL CACHE GATE';
      ctx.fillText(gateLabel, Math.max(12, gateX - (isCompact ? 56 : 74)), splitY - 4);

      for (const s of shards) {
        if (motionOn && playing) {
          s.x = (s.x + s.speed * profile.speed) % 100;
        }
        const px = 40 + (s.x / 100) * (cssW - 62);
        const py = 34 + s.lane * 19;
        const heldAtGate = offlineLocked && px >= gateX - 10;
        ctx.fillStyle = heldAtGate ? TOKENS.mint : s.color;
        ctx.fillRect(heldAtGate ? gateX - 12 : px, py, 10, 8);
      }

      ctx.strokeStyle = 'rgba(243, 172, 240, 0.35)';
      ctx.beginPath();
      ctx.moveTo(12, splitY + 8);
      ctx.lineTo(cssW - 12, splitY + 8);
      ctx.stroke();

      ctx.fillStyle = TOKENS.paper;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        compareRedownload
          ? isCompact
            ? 'CACHED (MINT) VS RE-DOWNLOAD (CORAL)'
            : 'NETWORK TRACE (ILLUSTRATIVE): CACHE HIT (MINT) VS VERSION-HASH RE-DOWNLOAD (CORAL)'
          : isCompact
          ? 'CACHE REUSE TRACE (0 RE-DOWNLOAD)'
          : 'NETWORK TRACE (ILLUSTRATIVE): STEADY LOCAL CACHE REUSE ACROSS APP UPDATES',
        12,
        splitY + 24,
      );

      const waveBaseY = cssH - 22;
      const traceW = cssW - 24;

      if (compareRedownload) {
        ctx.strokeStyle = TOKENS.coral;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= traceW; i += 6) {
          const t = i * 0.08 + phase;
          const spike = Math.sin(t * 0.45) > 0.84 ? 40 + ((i * 7) % 12) : 10 + Math.sin(t) * 4;
          const y = waveBaseY - spike;
          if (i === 0) ctx.moveTo(12 + i, y);
          else ctx.lineTo(12 + i, y);
        }
        ctx.stroke();
      }

      ctx.strokeStyle = TOKENS.mint;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= traceW; i += 6) {
        const t = i * 0.1 + phase * 1.2;
        const ripple = Math.sin(t) * 1.8;
        const y = waveBaseY - 7 - ripple;
        if (i === 0) ctx.moveTo(12 + i, y);
        else ctx.lineTo(12 + i, y);
      }
      ctx.stroke();

      if (motionOn && playing) {
        phase += 0.055 * profile.speed;
      }
    };

    let isVisible = true;
    const tickIfVisible = () => {
      if (isVisible && !document.hidden) drawFrame();
    };
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    drawFrame();
    if (motionOn && playing) {
      gsap.ticker.add(tickIfVisible);
    }
    return () => {
      gsap.ticker.remove(tickIfVisible);
      io.disconnect();
      ro.disconnect();
    };
  }, [motionOn, playing, compareRedownload, offlineLocked, profile.speed, profile.workers]);

  const handleTestOfflineLock = () => {
    setOfflineLocked(true);
    setOfflineLockCount((c) => c + 1);
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
    }
    lockTimerRef.current = window.setTimeout(() => setOfflineLocked(false), 1800);
  };

  return (
    <div className="border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]">
      <div className="p-4 md:p-5 bg-[var(--ink)] text-[var(--paper)] border-b border-[var(--ink)] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono-tech text-xs text-[var(--sodium)]">
            ON-DEVICE AI CACHE · INTERACTIVE PREVIEW
          </p>
          <h3 className="text-lg md:text-xl font-semibold">
            Canonical model ID lookup, shard workers &amp; offline-only lock
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="px-3 py-2 text-xs font-mono-tech border border-[var(--sodium)] text-[var(--paper)] hover:bg-[var(--sodium)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PixelIcon name={playing ? 'pause' : 'play'} size={10} />
            <span>{playing ? 'Pause' : 'Resume'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCompareRedownload((c) => !c)}
            aria-pressed={compareRedownload}
            className={`px-3 py-2 text-xs font-mono-tech border transition-colors cursor-pointer ${
              compareRedownload
                ? 'bg-[var(--coral)] text-[var(--ink)] border-[var(--coral)] font-semibold'
                : 'border-[var(--sodium)] text-[var(--sodium)] hover:bg-[var(--paper)]/10'
            }`}
          >
            {compareRedownload ? 'Comparing: Re-downloads' : 'Compare re-download'}
          </button>
          <button
            type="button"
            onClick={handleTestOfflineLock}
            className="px-3 py-2 text-xs font-mono-tech border border-[var(--rust-bright)] bg-[var(--rust)] text-[var(--paper)] hover:bg-[var(--rust-bright)] font-semibold cursor-pointer"
          >
            Test offline lock ({offlineLockCount})
          </button>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-[var(--ink)] bg-[var(--sodium)]/35 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {RUNTIME_PROFILES.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setProfileIdx(idx)}
              aria-pressed={profileIdx === idx}
              className="chip-toggle text-xs font-mono-tech"
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="font-mono-tech text-xs text-[var(--ink)]">
          KEY: <strong>{profile.bucket}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 bg-[var(--ink)] border-b lg:border-b-0 lg:border-r border-[var(--ink)]">
          <canvas
            ref={canvasRef}
            className="block w-full h-[240px] md:h-[260px]"
            aria-label="Interactive visualization of local AI shard caching and offline-only lock"
          />
        </div>

        <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 bg-[var(--paper)]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-[var(--ink)] p-3 bg-[var(--sodium)]/25">
                <span className="font-mono-tech text-[11px] block text-[var(--ink)]/80">
                  ON APP UPDATE
                </span>
                <span className="font-mono-tech text-sm font-bold text-[var(--rust-text)]">
                  {profile.cacheHit}
                </span>
              </div>
              <div className="border border-[var(--ink)] p-3 bg-[var(--sodium)]/25">
                <span className="font-mono-tech text-[11px] block text-[var(--ink)]/80">
                  EXECUTION
                </span>
                <span className="font-mono-tech text-sm font-bold text-[var(--ink)]">
                  {profile.networkMode}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                WHY WEIGHTS STAY CACHED
              </p>
              <p className="text-[var(--ink)]/90">{profile.desc}</p>
              <ul className="space-y-1 text-xs font-mono-tech text-[var(--ink)] pt-1">
                <li>· Keyed by model ID + quantization</li>
                <li>· Requests persistent browser storage</li>
                <li>· Clear Cache is always an explicit click</li>
              </ul>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--ink)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
            <span className="font-semibold text-[var(--ink)]">
              {offlineLocked ? 'OFFLINE LOCK ACTIVE' : 'CACHE BUCKET PERSISTENT'}
            </span>
            {onLaunch && (
              <button type="button" onClick={onLaunch} className="u-anim font-semibold">
                Open Scholar AI →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const SIGNAL_MODES = [
  { id: 'cache', label: 'Local AI Cache', amp: 0.86, speed: 0.44 },
  { id: 'lab', label: '2D Lab Canvas', amp: 0.72, speed: 0.32 },
  { id: 'sync', label: 'Offline Sync', amp: 0.8, speed: 0.54 },
] as const;

const EQ_COLS = 32;
const EQ_ROWS = 6;

function getEqColorClass(colIdx: number): string {
  if (colIdx % 8 === 0) return 'bg-[var(--rust-bright)]';
  if (colIdx % 7 === 0) return 'bg-[var(--pink)]';
  if (colIdx % 5 === 0) return 'bg-[var(--green)]';
  if (colIdx % 3 === 0) return 'bg-[var(--blue)]';
  if (colIdx % 2 === 0) return 'bg-[var(--lavender)]';
  return 'bg-[var(--coral)]';
}

export function PixelSignalEqualizer() {
  const { motionOn } = useLandingMotion();
  const [modeIdx, setModeIdx] = useState(0);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const mode = SIGNAL_MODES[modeIdx];

  useEffect(() => {
    const container = gridRef.current;
    if (!container) return;
    const bars = Array.from(container.querySelectorAll<HTMLElement>('[data-eq-col]'));
    if (!bars.length) return;
    const barBlocks = bars.map((colEl) =>
      Array.from(colEl.querySelectorAll<HTMLElement>('[data-eq-block]')),
    );

    const renderStatic = () => {
      barBlocks.forEach((blocks, i) => {
        const activeCount = Math.max(
          1,
          Math.round(((Math.sin(i * 0.45) + 1) / 2) * EQ_ROWS * mode.amp),
        );
        blocks.forEach((b, rIdx) => {
          b.style.opacity = EQ_ROWS - 1 - rIdx < activeCount ? '1' : '0.14';
        });
      });
    };

    if (!motionOn) {
      renderStatic();
      return;
    }

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    let rafId = 0;
    const speedFactor = 0.0022 / Math.max(0.25, mode.speed);
    const freqShift = 0.42 + modeIdx * 0.14;

    const tick = (now: number) => {
      if (isVisible && !document.hidden) {
        const t = now * speedFactor;
        for (let i = 0; i < barBlocks.length; i++) {
          const wave =
            (Math.sin(i * freqShift + t) + Math.cos(i * 0.21 - t * 0.72) + 2) / 4;
          const level = wave * EQ_ROWS * mode.amp;
          const blocks = barBlocks[i];
          for (let rIdx = 0; rIdx < blocks.length; rIdx++) {
            const rowFromBottom = EQ_ROWS - 1 - rIdx;
            const op = Math.min(1, Math.max(0.14, level - rowFromBottom + 0.55));
            blocks[rIdx].style.opacity = op.toFixed(2);
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [motionOn, modeIdx, mode.amp, mode.speed]);

  return (
    <div className="border border-[var(--sodium)]/60 bg-[var(--ink)] text-[var(--sodium)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sodium)]/35 pb-3">
        <div>
          <span className="font-mono-tech text-xs block text-[var(--sodium)]">
            PIXEL ACTIVITY MATRIX · ILLUSTRATIVE
          </span>
          <span className="text-sm text-[var(--paper)] font-semibold">
            {mode.label} · {motionOn ? 'Active cadence' : 'Static snapshot'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {SIGNAL_MODES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModeIdx(idx)}
              aria-pressed={modeIdx === idx}
              className={`px-2.5 py-1 text-xs font-mono-tech border border-[var(--sodium)] cursor-pointer ${
                modeIdx === idx
                  ? 'bg-[var(--sodium)] text-[var(--ink)] font-semibold'
                  : 'text-[var(--sodium)] hover:bg-[var(--paper)]/10'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={gridRef} className="eq-grid-32" aria-hidden="true">
        {Array.from({ length: EQ_COLS }).map((_, colIdx) => {
          const colorClass = getEqColorClass(colIdx);
          return (
            <div key={colIdx} data-eq-col className="flex flex-col gap-1">
              {Array.from({ length: EQ_ROWS }).map((__, rowIdx) => (
                <div
                  key={rowIdx}
                  data-eq-block
                  className={`h-2.5 md:h-3 w-full eq-block ${colorClass}`}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Orthogonal SVG architecture diagram with GSAP-stepped travelling packets.
export function SystemArchitectureGraphic() {
  const { motionOn } = useLandingMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeLayer, setActiveLayer] = useState<'offline' | 'hybrid' | 'sync'>('offline');

  useEffect(() => {
    if (!svgRef.current) return;
    const packets = svgRef.current.querySelectorAll<SVGRectElement>('[data-bus-packet]');
    if (!motionOn) {
      gsap.set(packets, { x: 0 });
      return;
    }

    const tweens: gsap.core.Tween[] = [];
    packets.forEach((pkt, i) => {
      const startX = Number(pkt.dataset.from || 180);
      const endX = Number(pkt.dataset.to || 560);
      tweens.push(
        gsap.fromTo(
          pkt,
          { x: 0, opacity: 1 },
          {
            x: endX - startX,
            duration: 1.8 + (i % 3) * 0.4,
            delay: i * 0.24,
            repeat: -1,
            ease: 'none',
            force3D: true,
          },
        ),
      );
    });

    return () => {
      tweens.forEach((tw) => tw.kill());
    };
  }, [motionOn, activeLayer]);

  useEffect(() => {
    if (!motionOn || !svgRef.current) return;
    const core = svgRef.current.querySelector('[data-arch-core]');
    if (!core) return;
    const tw = gsap.fromTo(
      core,
      { opacity: 0.65, scale: 0.97, transformOrigin: '380px 110px' },
      { opacity: 1, scale: 1, duration: 0.34, ease: 'power2.out', clearProps: 'opacity,transform' },
    );
    return () => {
      tw.kill();
    };
  }, [activeLayer, motionOn]);

  return (
    <div className="border border-[var(--sodium)] bg-[var(--paper)] text-[var(--ink)]">
      <div className="p-4 border-b border-[var(--ink)] bg-[var(--sodium)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono-tech text-xs block">SCHOLAR OS LOCAL-FIRST ARCHITECTURE</span>
          <span className="text-sm font-semibold">
            Everything stays in your browser by default; optional sync is your toggle
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'offline', label: 'Offline' },
              { id: 'hybrid', label: 'Hybrid' },
              { id: 'sync', label: 'Cloud Sync' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setActiveLayer(mode.id)}
              aria-pressed={activeLayer === mode.id}
              className="chip-toggle text-xs font-mono-tech uppercase"
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 760 220"
          className="w-full h-auto block pixel-crisp"
          role="img"
          aria-label="Scholar OS architecture diagram: study inputs, global boards, and local AI weights feed into IndexedDB and Cache Storage, powering Scholar Code, 2D/3D labs, and optional sync."
        >
          <rect width="760" height="220" fill={TOKENS.ink} />
          {Array.from({ length: 19 }).map((_, idx) => (
            <line
              key={`v-${idx}`}
              x1={idx * 40}
              y1="0"
              x2={idx * 40}
              y2="220"
              stroke={TOKENS.sodium}
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          ))}
          {Array.from({ length: 6 }).map((_, idx) => (
            <line
              key={`h-${idx}`}
              x1="0"
              y1={idx * 40}
              x2="760"
              y2={idx * 40}
              stroke={TOKENS.sodium}
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          ))}

          <path d="M180 50 H300 V110 H460 V50 H560" fill="none" stroke={TOKENS.pink} strokeWidth="2" />
          <path d="M180 110 H560" fill="none" stroke={TOKENS.rustBright} strokeWidth="2" />
          <path d="M180 170 H300 V110 H460 V170 H560" fill="none" stroke={TOKENS.blue} strokeWidth="2" />

          <rect data-bus-packet data-from="180" data-to="300" x="180" y="46" width="8" height="8" fill={TOKENS.rustBright} />
          <rect data-bus-packet data-from="180" data-to="560" x="180" y="106" width="8" height="8" fill={TOKENS.mint} />
          <rect data-bus-packet data-from="180" data-to="300" x="180" y="166" width="8" height="8" fill={TOKENS.coral} />
          <rect data-bus-packet data-from="460" data-to="560" x="460" y="46" width="8" height="8" fill={TOKENS.pink} />
          <rect data-bus-packet data-from="460" data-to="560" x="460" y="166" width="8" height="8" fill={TOKENS.lavender} />

          {/* Column 1: Inputs */}
          <g>
            <rect x="20" y="28" width="160" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="20" y="28" width="8" height="44" fill={TOKENS.pink} />
            <text x="36" y="48" fontSize="11" fontWeight="700" fill={TOKENS.ink}>NOTES &amp; FINDER</text>
            <text x="36" y="63" fontSize="10" fill={TOKENS.ink}>PDF · DOCX · PPTX · ZIP</text>

            <rect x="20" y="88" width="160" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="20" y="88" width="8" height="44" fill={TOKENS.green} />
            <text x="36" y="108" fontSize="11" fontWeight="700" fill={TOKENS.ink}>GLOBAL BOARDS</text>
            <text x="36" y="123" fontSize="10" fill={TOKENS.ink}>103 Boards · 10k+ Unis</text>

            <rect x="20" y="148" width="160" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="20" y="148" width="8" height="44" fill={TOKENS.blue} />
            <text x="36" y="168" fontSize="11" fontWeight="700" fill={TOKENS.ink}>LOCAL AI WEIGHTS</text>
            <text x="36" y="183" fontSize="10" fill={TOKENS.ink}>Qwen · Florence-2 OCR</text>
          </g>

          {/* Column 2: Core */}
          <g data-arch-core>
            <rect x="300" y="40" width="160" height="140" fill={TOKENS.sodium} stroke={TOKENS.rustBright} strokeWidth="3" />
            <rect x="300" y="40" width="160" height="22" fill={TOKENS.rust} />
            <text x="312" y="55" fontSize="10" fontWeight="700" fill={TOKENS.paper}>LOCAL-FIRST CORE</text>
            <text x="312" y="82" fontSize="11" fontWeight="700" fill={TOKENS.ink}>
              {activeLayer === 'offline'
                ? '100% DEVICE STORAGE'
                : activeLayer === 'hybrid'
                ? 'INDEXEDDB + BACKUP'
                : 'OPTIONAL WORKSPACE'}
            </text>
            <rect x="312" y="94" width="136" height="1" fill={TOKENS.ink} />
            <text x="312" y="114" fontSize="10" fill={TOKENS.ink}>· IndexedDB vault</text>
            <text x="312" y="132" fontSize="10" fill={TOKENS.ink}>· Persistent Cache API</text>
            <text x="312" y="150" fontSize="10" fill={TOKENS.ink}>· Offline-only toggle</text>
            <text x="312" y="168" fontSize="10" fill={TOKENS.ink}>· Sandboxed .ss / .qnt</text>
          </g>

          {/* Column 3: Apps */}
          <g>
            <rect x="560" y="28" width="180" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="732" y="28" width="8" height="44" fill={TOKENS.blue} />
            <text x="574" y="48" fontSize="11" fontWeight="700" fill={TOKENS.ink}>SCHOLAR CODE &amp; .QNT</text>
            <text x="574" y="63" fontSize="10" fill={TOKENS.ink}>Editor · Terminal · Store</text>

            <rect x="560" y="88" width="180" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="732" y="88" width="8" height="44" fill={TOKENS.mint} />
            <text x="574" y="108" fontSize="11" fontWeight="700" fill={TOKENS.ink}>2D &amp; 3D LABS</text>
            <text x="574" y="123" fontSize="10" fill={TOKENS.ink}>Physics · Motion · PhET</text>

            <rect x="560" y="148" width="180" height="44" fill={TOKENS.paper} stroke={TOKENS.ink} strokeWidth="2" />
            <rect x="732" y="148" width="8" height="44" fill={TOKENS.lavender} />
            <text x="574" y="168" fontSize="11" fontWeight="700" fill={TOKENS.ink}>OPTIONAL SYNC</text>
            <text x="574" y="183" fontSize="10" fill={TOKENS.ink}>Drive · Docs · Calendar</text>
          </g>
        </svg>
      </div>
    </div>
  );
}

function HeroMatrixBackdrop() {
  const { motionOn } = useLandingMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !motionOn) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = 0;
    let cssH = 0;
    let cols = 0;
    let drops: Array<{ y: number; speed: number; len: number; accent: string }> = [];
    const glyphs = ['0', '1', '▪', '▫', '+', '·', 'λ', 'Σ', 'Δ'];
    const accents = [TOKENS.ink, TOKENS.rust, TOKENS.blue, TOKENS.green];
    const cell = 22;

    const init = () => {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(320, rect.width || window.innerWidth);
      cssH = Math.max(240, rect.height || 520);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.max(12, Math.floor(cssW / cell));
      drops = Array.from({ length: cols }, (_, i) => ({
        y: -((i * 17) % 40) - Math.random() * 18,
        speed: 0.16 + ((i * 7) % 10) * 0.028,
        len: 4 + (i % 5),
        accent: accents[i % accents.length],
      }));
    };
    init();

    const ro = new ResizeObserver(init);
    ro.observe(canvas);

    let isVisible = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((e) => e.isIntersecting);
            },
            { threshold: 0.02 },
          )
        : null;
    io?.observe(canvas);

    let rafId = 0;
    let lastDraw = 0;
    let tickNum = 0;
    const maxRows = () => Math.ceil(cssH / cell) + 2;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (!isVisible || document.hidden || now - lastDraw < 46) return;
      lastDraw = now;
      tickNum++;

      ctx.clearRect(0, 0, cssW, cssH);
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const rows = maxRows();
      for (let c = 0; c < drops.length; c++) {
        if (c % 2 === 1 && drops[c].speed < 0.25) continue;
        const d = drops[c];
        d.y += d.speed;
        if (d.y - d.len > rows) {
          d.y = -2 - (c % 7) * 2;
        }
        const px = c * cell + cell * 0.5;
        for (let t = 0; t < d.len; t++) {
          const ry = Math.floor(d.y - t);
          if (ry < 0 || ry > rows) continue;
          const py = ry * cell + cell * 0.5;
          const alpha = t === 0 ? 0.2 : Math.max(0.02, 0.11 - t * 0.022);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = t === 0 ? d.accent : TOKENS.ink;
          if (t === 0 && (c + tickNum) % 3 === 0) {
            ctx.fillRect(px - 3, py - 3, 6, 6);
          } else {
            ctx.fillText(glyphs[(c * 3 + ry + (tickNum >> 3)) % glyphs.length], px, py);
          }
        }
      }
      ctx.globalAlpha = 1;
    };
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io?.disconnect();
    };
  }, [motionOn]);

  if (!motionOn) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-75"
    />
  );
}

// Crisp geometric GSAP motion accents positioned subtly inside landing bands.
export function PixelKineticBackdrop({
  variant = 'hero',
}: {
  variant?: 'hero' | 'boards' | 'unlock';
}) {
  const { motionOn } = useLandingMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = root.querySelectorAll<HTMLElement>('[data-orb-float]');
    if (!motionOn) {
      gsap.killTweensOf(nodes);
      gsap.set(nodes, { clearProps: 'transform,opacity' });
      return;
    }

    const tweens = Array.from(nodes).map((el, i) =>
      gsap.to(el, {
        y: i % 2 === 0 ? -10 : 10,
        rotation: i % 2 === 0 ? 12 : -12,
        duration: 2.8 + i * 0.45,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      }),
    );

    return () => {
      tweens.forEach((tw) => tw.kill());
    };
  }, [motionOn]);

  if (variant === 'boards') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-6 top-8 hidden lg:flex items-center gap-3 opacity-80"
      >
        <div
          data-gsap-drift="135"
          className="w-7 h-7 border-2 border-[var(--ink)] bg-[var(--paper)]"
        />
        <div
          data-orb-float
          className="w-4 h-4 bg-[var(--rust)] border border-[var(--ink)]"
        />
        <div
          data-gsap-drift="-90"
          className="w-5 h-5 border-2 border-[var(--ink)] grid grid-cols-2"
        >
          <span className="bg-[var(--ink)]" />
          <span className="bg-transparent" />
          <span className="bg-transparent" />
          <span className="bg-[var(--ink)]" />
        </div>
      </div>
    );
  }

  if (variant === 'unlock') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-8 top-8 hidden lg:flex items-center gap-2.5 opacity-85"
      >
        <div
          data-orb-float
          className="w-6 h-6 border-2 border-[var(--ink)] bg-[var(--rust)]"
        />
        <div
          data-gsap-drift="180"
          className="w-9 h-9 border-2 border-[var(--ink)] flex items-center justify-center bg-[var(--paper)]"
        >
          <span className="w-3 h-3 bg-[var(--ink)] block" />
        </div>
      </div>
    );
  }

  return <HeroMatrixBackdrop />;
}

// Surface-aware bottom-left section jumper and bottom-right (Top) button.
export function FloatingSectionControls() {
  const { motionOn, scrollRef, scrollToSection, scrollToTop } = useLandingMotion();
  const [surface, setSurface] = useState<'sodium' | 'paper' | 'ink'>('sodium');
  const [showTop, setShowTop] = useState(false);
  const [sections, setSections] = useState<Array<{ id: string; label: string }>>([]);
  const [activeLabel, setActiveLabel] = useState('01 Overview');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const topBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!popoverOpen || !popoverRef.current || !motionOn) return;
    const tw = gsap.fromTo(
      popoverRef.current,
      { opacity: 0, y: 8, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
    return () => {
      tw.kill();
    };
  }, [popoverOpen, motionOn]);

  useEffect(() => {
    if (!showTop || !topBtnRef.current || !motionOn) return;
    const tw = gsap.fromTo(
      topBtnRef.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
    return () => {
      tw.kill();
    };
  }, [showTop, motionOn]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    const scan = () => {
      const els = Array.from(scroller.querySelectorAll<HTMLElement>('section[data-pager]'));
      setSections(
        els.map((el, idx) => ({
          id: el.id || `sec-${idx}`,
          label: el.dataset.pager || `Section ${idx + 1}`,
        })),
      );
    };

    const onScroll = () => {
      setShowTop(scroller.scrollTop > scroller.clientHeight * 0.75);
      const els = Array.from(scroller.querySelectorAll<HTMLElement>('section[data-surface]'));
      const scrollerRect = scroller.getBoundingClientRect();
      const probeY = scrollerRect.top + scrollerRect.height * 0.5;
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom >= probeY) {
          const s = el.dataset.surface as 'sodium' | 'paper' | 'ink' | undefined;
          if (s) setSurface(s);
          if (el.dataset.pager) setActiveLabel(el.dataset.pager);
          break;
        }
      }
    };

    scan();
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [scrollRef]);

  const badgeTone =
    surface === 'ink'
      ? 'bg-[var(--ink)] text-[var(--sodium)] border-[var(--sodium)]'
      : 'bg-[var(--paper)] text-[var(--ink)] border-[var(--ink)]';

  return (
    <>
      {showTop && sections.length > 1 && (
        <div className="fixed left-[var(--margin)] bottom-4 z-[210] hidden md:block">
          {popoverOpen && (
            <div
              ref={popoverRef}
              className="mb-2 border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] p-1.5 min-w-[200px]"
            >
              {sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    scrollToSection(sec.id);
                    setPopoverOpen(false);
                  }}
                  className={`block w-full text-left px-2.5 py-1.5 text-xs font-mono-tech cursor-pointer ${
                    activeLabel === sec.label
                      ? 'bg-[var(--ink)] text-[var(--sodium)] font-semibold'
                      : 'hover:bg-[var(--sodium)]/40'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setPopoverOpen((v) => !v)}
            aria-expanded={popoverOpen}
            className={`px-3 py-1.5 text-xs font-mono-tech border transition-colors cursor-pointer ${badgeTone}`}
          >
            ({activeLabel}) ↑↓
          </button>
        </div>
      )}

      {showTop && (
        <button
          ref={topBtnRef}
          type="button"
          onClick={scrollToTop}
          className={`fixed right-[var(--margin)] bottom-4 z-[210] px-3 py-1.5 text-xs font-mono-tech border transition-colors cursor-pointer ${badgeTone}`}
        >
          (Top) ↑
        </button>
      )}
    </>
  );
}
