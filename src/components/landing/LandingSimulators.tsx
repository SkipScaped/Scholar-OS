import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  DEGREE_PROGRAMS,
  EDUCATION_BOARDS,
  UNIVERSITIES,
} from '../../data/academicCatalog';
import { filterCatalogItems } from '../../utils/academicProfile';
import { hashStr, makeRng, TOKENS } from './glyphs';
import { BOARD_REGIONS, FINDER_FORMATS } from './landingData';
import { useLandingMotion } from './LandingMotionContext';
import { PixelIcon } from './PixelGraphics';

// 1. 2D & 3D Lab Interactive Waveform Preview
const LAB_PRESETS = [
  {
    id: 'waves',
    name: 'Wave Interference',
    metrics: [
      { label: 'Frequency', base: '2.0 Hz', perturbed: '3.2 Hz' },
      { label: 'Phase offset', base: '0 rad', perturbed: 'π / 2 rad' },
      { label: 'Superposition', base: 'Constructive', perturbed: 'Beat envelope' },
    ],
    summary: 'Two coherent waves overlap cleanly. Adjust phase offset to inspect constructive and destructive nodes.',
  },
  {
    id: 'kinematics',
    name: 'Projectile Motion',
    metrics: [
      { label: 'Launch angle', base: '45°', perturbed: '62°' },
      { label: 'Air drag', base: 'Ideal (0)', perturbed: 'Active drag' },
      { label: 'Peak height', base: '12.7 m', perturbed: '15.4 m' },
    ],
    summary: 'Compare an ideal parabolic trajectory against velocity-dependent drag directly on canvas.',
  },
  {
    id: 'optics',
    name: 'Snell’s Law Optics',
    metrics: [
      { label: 'Index n₁ -> n₂', base: '1.00 -> 1.50', perturbed: '1.50 -> 1.00' },
      { label: 'Incidence θ₁', base: '30°', perturbed: '44°' },
      { label: 'Ray path', base: 'Refracted', perturbed: 'Total internal' },
    ],
    summary: 'Trace refracted rays across glass, water, and air boundaries and verify the critical angle.',
  },
  {
    id: 'vectors',
    name: 'Vector Field',
    metrics: [
      { label: 'Field type', base: 'Uniform E', perturbed: 'Dipole pair' },
      { label: 'Grid resolution', base: '16 × 10', perturbed: '16 × 10' },
      { label: 'Test particle', base: 'Steady drift', perturbed: 'Curved orbit' },
    ],
    summary: 'Inspect resultant vectors and field lines with interactive magnitude arrows offline.',
  },
] as const;

export function LabWaveformSimulator() {
  const { motionOn } = useLandingMotion();
  const [presetIdx, setPresetIdx] = useState(0);
  const [perturbed, setPerturbed] = useState(false);
  const [paused, setPaused] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const factorRef = useRef({ val: 0 });
  const phaseRef = useRef(0);

  const preset = LAB_PRESETS[presetIdx];

  useEffect(() => {
    gsap.to(factorRef.current, {
      val: perturbed ? 1 : 0,
      duration: motionOn ? 0.55 : 0.01,
      ease: 'power2.out',
    });
  }, [perturbed, motionOn]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      if (!paused && motionOn) {
        phaseRef.current += 0.04;
      }

      ctx.fillStyle = TOKENS.ink;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(243, 172, 240, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 24; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const f = factorRef.current.val;
      const midY = h * 0.52;
      const ph = phaseRef.current;
      const freqShift = 8 + presetIdx * 2.5;

      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = TOKENS.sodium;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 5) {
        const t = x / w;
        const y = midY + Math.sin(t * freqShift + ph) * 18;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = f > 0.35 ? TOKENS.pink : TOKENS.mint;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const t = x / w;
        const extra = f * (Math.sin(t * (freqShift + 10) - ph * 1.4) * 20);
        const y = midY + Math.sin(t * freqShift + ph) * 18 + extra;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    draw();
    if (!paused && motionOn) {
      gsap.ticker.add(draw);
    }
    return () => {
      gsap.ticker.remove(draw);
      ro.disconnect();
    };
  }, [paused, motionOn, presetIdx]);

  return (
    <div className="border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-[var(--ink)] bg-[var(--sodium)]">
        <div className="flex flex-wrap items-center gap-2">
          {LAB_PRESETS.map((a, idx) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setPresetIdx(idx);
                setPerturbed(false);
              }}
              aria-pressed={presetIdx === idx}
              className={`px-3 py-1.5 text-xs font-semibold border border-[var(--ink)] transition-colors cursor-pointer ${
                presetIdx === idx
                  ? 'bg-[var(--ink)] text-[var(--sodium)]'
                  : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)]'
              }`}
            >
              {a.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPerturbed((v) => !v)}
            className={`px-3 py-1.5 text-xs font-semibold border border-[var(--ink)] cursor-pointer ${
              perturbed ? 'bg-[var(--pink)] text-[var(--ink)]' : 'bg-[var(--ink)] text-[var(--paper)]'
            }`}
          >
            {perturbed ? 'Perturbation: ON' : 'Toggle perturbation'}
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="px-2.5 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] cursor-pointer"
          >
            {paused ? 'Play' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPerturbed(false);
              setPaused(false);
            }}
            className="px-2.5 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 p-4 border-b lg:border-b-0 lg:border-r border-[var(--ink)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs font-mono-tech">
            <span>{preset.name} · 2D Motion Lab (Simulated)</span>
            <span>— — Reference · ─── Active curve</span>
          </div>
          <canvas ref={canvasRef} className="w-full h-44 md:h-52 block border border-[var(--ink)]" />
        </div>
        <div className="lg:col-span-4 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <p className="t-micro font-mono-tech uppercase">Parameters (Illustrative)</p>
            {preset.metrics.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between border-b border-[var(--ink)]/20 pb-2">
                <span className="t-small">{m.label}</span>
                <span className="font-mono-tech text-sm font-semibold">
                  {perturbed ? m.perturbed : m.base}
                </span>
              </div>
            ))}
          </div>
          <div className="p-3 border border-[var(--ink)] bg-[var(--sodium)]/30">
            <p className="text-sm leading-snug">{preset.summary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// 2. ScholarScript (.ss) 4-Step Stepper
const SS_STEPS = [
  {
    step: '01 Edit .ss',
    code: 'fn period(len) {\n  return 2 * math.PI * math.sqrt(len / 9.81)\n}\nlet L = state.get("length", 1.2)\nui.panel("Pendulum Lab")\nui.metric("Period T", math.round(period(L), 2) + " s")',
    status: 'Written in Scholar Code tabbed editor · syntax highlighted offline',
  },
  {
    step: '02 Check',
    code: '$ ss check pendulum.ss\nParsed 18 tokens · 1 function · 0 syntax errors\nSandbox budget: 25,000 steps max · 0 network imports',
    status: 'Static check confirms safe sandboxed constructs before execution',
  },
  {
    step: '03 Run',
    code: '$ ss run pendulum.ss\nPanel "Pendulum Lab" rendered\nMetric "Period T" -> 2.20 s\nSaved snapshot to local workspace',
    status: 'Executed in the offline ScholarScript interpreter without blocking the UI',
  },
  {
    step: '04 Publish',
    code: 'Scholar App Store -> "Pendulum Lab" (.ss)\nInstallable across any Scholar OS desktop window\nVersion 1.0 · Offline-ready bundle',
    status: 'Published straight from Scholar Code to your in-OS App Store',
  },
] as const;

export function ScholarScriptStepper() {
  const [idx, setIdx] = useState(0);
  const cur = SS_STEPS[idx];

  return (
    <div className="border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]">
      <div className="p-4 border-b border-[var(--ink)] bg-[var(--sodium)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono-tech text-xs block">SCHOLARSCRIPT (.SS) · INTERACTIVE PREVIEW</span>
          <span className="text-sm font-semibold">From script file to sandboxed desktop mini-app</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {SS_STEPS.map((s, i) => (
            <button
              key={s.step}
              type="button"
              onClick={() => setIdx(i)}
              aria-pressed={idx === i}
              className={`px-2.5 py-1 text-xs font-mono-tech border border-[var(--ink)] cursor-pointer ${
                idx === i ? 'bg-[var(--ink)] text-[var(--paper)] font-semibold' : 'bg-[var(--paper)]'
              }`}
            >
              {s.step}
            </button>
          ))}
        </div>
      </div>
      <div className="p-5 space-y-4">
        <pre className="p-4 bg-[var(--ink)] text-[var(--paper)] font-mono-tech text-xs md:text-sm overflow-x-auto leading-relaxed">
          {cur.code}
        </pre>
        <div className="p-3 border border-[var(--ink)] bg-[var(--mint)]/25 font-mono-tech text-xs flex flex-wrap items-center justify-between gap-2">
          <span>{cur.status}</span>
          <button
            type="button"
            onClick={() => setIdx((i) => (i + 1) % SS_STEPS.length)}
            className="u-anim font-semibold"
          >
            Next step →
          </button>
        </div>
      </div>
    </div>
  );
}

// 3. Universal Finder Offline Format Matrix
export function FinderFormatMatrix() {
  const { motionOn } = useLandingMotion();
  const [selected, setSelected] = useState(0);
  const sweepRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!motionOn || !sweepRef.current) return;
    const tween = gsap.to(sweepRef.current, {
      xPercent: 420,
      duration: 3.4,
      repeat: -1,
      ease: 'none',
    });
    return () => {
      tween.kill();
    };
  }, [motionOn]);

  const item = FINDER_FORMATS[selected];

  return (
    <div className="border border-[var(--sodium)] bg-[var(--ink)] text-[var(--sodium)]">
      <div className="p-4 border-b border-[var(--sodium)] flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono-tech text-xs">UNIVERSAL FINDER · ZERO-UPLOAD PREVIEWS</span>
        <span className="font-mono-tech text-xs text-[var(--paper)]">CLICK ANY FORMAT</span>
      </div>
      <div className="relative overflow-hidden p-4 border-b border-[var(--sodium)]/40">
        <div
          ref={sweepRef}
          className="absolute inset-y-0 -left-1/4 w-1/4 bg-gradient-to-r from-transparent via-[var(--lavender)]/20 to-transparent pointer-events-none"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10">
          {FINDER_FORMATS.map((fmt, idx) => (
            <button
              key={fmt.ext}
              type="button"
              onClick={() => setSelected(idx)}
              aria-pressed={selected === idx}
              className={`p-3 text-left border transition-colors cursor-pointer ${
                selected === idx
                  ? 'border-[var(--paper)] bg-[var(--lavender)] text-[var(--ink)]'
                  : 'border-[var(--sodium)]/60 bg-[var(--ink)] text-[var(--paper)] hover:border-[var(--paper)]'
              }`}
            >
              <div className="flex items-center justify-between font-mono-tech text-xs">
                <span className="font-bold">{fmt.ext}</span>
                <span className="opacity-80">{fmt.status}</span>
              </div>
              <p className="text-xs mt-1.5 opacity-90">{fmt.category}</p>
            </button>
          ))}
        </div>
      </div>
      <div className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm text-[var(--paper)]">
        <div>
          <span className="font-mono-tech text-xs block text-[var(--sodium)]">{item.engine}</span>
          <span className="font-semibold">{item.note}</span>
        </div>
        <span className="font-mono-tech text-xs text-[var(--mint)]">Runs locally in browser</span>
      </div>
    </div>
  );
}

// 4. 5-Stage Cross-Board Study Workflow Replay
const WORKFLOW_STAGES = [
  { num: '01', name: 'Pick Board', desc: 'Select from 103 boards, 10,000+ universities, or custom.', detail: 'Sign up once with FBISE, Cambridge, IB, CBSE, AP, WAEC, ATAR, any of 10,000+ world universities, or your own custom board.' },
  { num: '02', name: 'Capture', desc: 'Drop PDFs, Word, slides, and notes into Finder.', detail: 'Every file is stored locally in IndexedDB and indexed so you can preview it without leaving the OS.' },
  { num: '03', name: 'Study', desc: 'Ask local AI or launch a custom pixel study agent.', detail: 'Run Qwen2.5, SmolVLM, or Florence-2 straight from cache on CPU or WebGPU — zero internet needed.' },
  { num: '04', name: 'Practice', desc: 'Run 2D/3D labs, flashcards, and .ss mini-apps.', detail: 'Turn weak topics into flashcards, simulate waves or optics, or build quick calculators in ScholarScript.' },
  { num: '05', name: 'Sync', desc: 'Keep everything local or enable optional sync.', detail: 'Connect Firebase or Google Drive, Docs, and Calendar only when you want cross-device backup.' },
] as const;

const SESSION_TRACE = [
  { id: 't1', actor: 'Student', title: 'Selected FBISE (HSSC) · Pre-Engineering', detail: 'Track saved locally; editable anytime in Settings > Academic Profile.', tag: 'Profile' },
  { id: 't2', actor: 'Finder', title: 'Opened waves_chapter_08.pptx offline', detail: 'Rendered 24 slides directly in Finder with zero upload.', tag: 'Local viewer' },
  { id: 't3', actor: 'Local AI', title: 'Summarized 5 key exam derivations', detail: 'Answered using cached Qwen2.5-0.5B-Instruct on CPU (WASM).', tag: 'Cache hit' },
  { id: 't4', actor: 'Student', title: 'Created 12 flashcards & ran Wave Lab', detail: 'Verified constructive interference and saved mistakes to Workbook.', tag: 'IndexedDB' },
] as const;

export function StudyWorkflowReplay() {
  const [activeStage, setActiveStage] = useState(0);
  const [filter, setFilter] = useState<'All' | 'Student' | 'Finder' | 'Local AI'>('All');

  const visible = SESSION_TRACE.filter((s) => filter === 'All' || s.actor === filter);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-[var(--ink)] bg-[var(--paper)]">
        {WORKFLOW_STAGES.map((st, idx) => {
          const active = idx === activeStage;
          return (
            <button
              key={st.num}
              type="button"
              onClick={() => setActiveStage(idx)}
              aria-pressed={active}
              className={`p-4 text-left border-b lg:border-b-0 lg:border-r last:border-r-0 last:border-b-0 border-[var(--ink)] transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                active
                  ? 'bg-[var(--blue)] text-[var(--paper)]'
                  : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--sodium)]/40'
              }`}
            >
              <div>
                <p className="font-mono-tech text-xs opacity-80">{st.num}</p>
                <h4 className="text-base font-semibold mt-1">{st.name}</h4>
                <p className="text-xs mt-1.5 opacity-90">{st.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="p-4 border border-[var(--ink)] bg-[var(--sodium)] text-[var(--ink)]">
        <p className="t-micro font-mono-tech uppercase">Stage {WORKFLOW_STAGES[activeStage].num} · {WORKFLOW_STAGES[activeStage].name}</p>
        <p className="t-body mt-1">{WORKFLOW_STAGES[activeStage].detail}</p>
      </div>

      <div className="border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]">
        <div className="p-4 border-b border-[var(--ink)] bg-[var(--sodium)]/40 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono-tech text-xs font-semibold">
            SAMPLE OFFLINE STUDY SESSION (ILLUSTRATIVE)
          </span>
          <div className="flex flex-wrap gap-1">
            {(['All', 'Student', 'Finder', 'Local AI'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`px-2.5 py-1 text-xs font-mono-tech border border-[var(--ink)] cursor-pointer ${
                  filter === f ? 'bg-[var(--ink)] text-[var(--sodium)] font-semibold' : 'bg-[var(--paper)]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-[var(--ink)]">
          {visible.map((step) => (
            <div key={step.id} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2 items-start">
              <div className="md:col-span-2 font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                {step.actor}
              </div>
              <div className="md:col-span-7">
                <p className="font-semibold text-sm">{step.title}</p>
                <p className="text-xs mt-1 text-[var(--ink)]/85">{step.detail}</p>
              </div>
              <div className="md:col-span-3 md:text-right font-mono-tech text-xs text-[var(--ink)]/75">
                {step.tag}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 5. All-Boards Interactive Poster Wall + Live Searchable 191-Item Catalog
function buildPosterCells(seed: string, accent: string) {
  const rng = makeRng(hashStr(seed));
  const cols = 12;
  const rows = 8;
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const pick = rng();
      const fill =
        pick < 0.45
          ? TOKENS.ink
          : pick < 0.78
          ? accent
          : pick < 0.92
          ? TOKENS.paper
          : TOKENS.sodium;
      cells.push(
        <rect key={`${c}-${r}`} data-pcell="1" x={c * 10} y={r * 10} width="10" height="10" fill={fill} />,
      );
    }
  }
  return { cols, rows, cells };
}

type CatalogFilter = 'all' | 'boards' | 'universities' | 'degrees';

export function AllBoardsPosterWall({
  onOpenAuth,
  ctaLabel = 'Choose my board on Sign Up',
  emptyCtaLabel = 'Enter custom board on Sign Up',
}: {
  onOpenAuth: (mode: 'signup' | 'login') => void;
  ctaLabel?: string;
  emptyCtaLabel?: string;
}) {
  const { motionOn } = useLandingMotion();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [regenCounts, setRegenCounts] = useState<number[]>(() => BOARD_REGIONS.map(() => 0));
  const [query, setQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('boards');
  const [showAllMatches, setShowAllMatches] = useState(false);
  const wallRef = useRef<HTMLDivElement | null>(null);

  const active = BOARD_REGIONS[selectedIdx];
  const totalCatalogCount =
    EDUCATION_BOARDS.length + UNIVERSITIES.length + DEGREE_PROGRAMS.length;

  const activeRegionCount = useMemo(() => {
    if (active.catalogMode === 'universities') {
      return `${UNIVERSITIES.length} universities · ${DEGREE_PROGRAMS.length} degrees`;
    }
    const groups = new Set(active.boardGroups ?? []);
    const count = EDUCATION_BOARDS.filter((b) => groups.has(b.group)).length;
    return `${count} indexed boards`;
  }, [active]);

  const activePool = useMemo(() => {
    if (catalogFilter === 'boards') return EDUCATION_BOARDS;
    if (catalogFilter === 'universities') return UNIVERSITIES;
    if (catalogFilter === 'degrees') return DEGREE_PROGRAMS;
    return [...EDUCATION_BOARDS, ...UNIVERSITIES, ...DEGREE_PROGRAMS];
  }, [catalogFilter]);

  const groupedResults = useMemo(() => filterCatalogItems(activePool, query), [activePool, query]);
  const flatMatches = useMemo(
    () => groupedResults.flatMap((g) => g.items),
    [groupedResults],
  );
  const visibleMatches = showAllMatches ? flatMatches : flatMatches.slice(0, 12);

  const handlePosterClick = (idx: number) => {
    setSelectedIdx(idx);
    setRegenCounts((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
    if (motionOn && wallRef.current) {
      const card = wallRef.current.querySelector(`[data-poster-idx="${idx}"]`);
      const rects = card?.querySelectorAll('rect[data-pcell]');
      if (rects && rects.length > 0) {
        gsap.fromTo(
          rects,
          { opacity: 0.25 },
          { opacity: 1, duration: 0.24, stagger: { amount: 0.18, from: 'random' }, ease: 'steps(3)' },
        );
      }
    }
  };

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div ref={wallRef} className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 border border-[var(--ink)]">
          {BOARD_REGIONS.map((region, idx) => {
            const seed = `${region.posterSeed}-${regenCounts[idx]}`;
            const { cols, rows, cells } = buildPosterCells(seed, region.accent);
            const isSel = idx === selectedIdx;
            return (
              <button
                key={region.id}
                type="button"
                data-poster-idx={idx}
                onClick={() => handlePosterClick(idx)}
                aria-pressed={isSel}
                className={`group relative text-left border-b border-r border-[var(--ink)] focus-visible:z-10 cursor-pointer ${
                  isSel ? 'ring-2 ring-inset ring-[var(--ink)]' : ''
                }`}
              >
                <svg
                  viewBox={`0 0 ${cols * 10} ${rows * 10}`}
                  className="w-full block pixel-crisp"
                  shapeRendering="crispEdges"
                  aria-hidden="true"
                >
                  {cells}
                </svg>
                <div
                  className={`px-3 py-2 flex items-center justify-between gap-2 border-t border-[var(--ink)] ${
                    isSel ? 'bg-[var(--ink)] text-[var(--sodium)]' : 'bg-[var(--paper)] text-[var(--ink)]'
                  }`}
                >
                  <span className="text-xs font-semibold truncate">{region.label}</span>
                  <span className="font-mono-tech text-[11px] shrink-0">0{idx + 1}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-5 border border-[var(--ink)] bg-[var(--paper)] p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ink)]">
              <span className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                REGION 0{selectedIdx + 1} / 06
              </span>
              <span className="font-mono-tech text-xs text-[var(--ink)]">{activeRegionCount}</span>
            </div>
            <h3 className="t-h2 mt-4">{active.label}</h3>
            <p className="t-body mt-2 text-[var(--ink)]/90">{active.summary}</p>

            <div className="mt-5 p-4 border border-[var(--ink)] bg-[var(--sodium)]/30 space-y-1.5">
              <p className="font-mono-tech text-xs uppercase text-[var(--ink)]/80">
                {active.sampleTitle}
              </p>
              {active.sampleHighlights.map((line) => (
                <p key={line} className="text-sm font-semibold text-[var(--ink)]">
                  {line}
                </p>
              ))}
              <p className="font-mono-tech text-xs pt-1 text-[var(--ink)]/80">
                Track: {active.routedTrack}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--ink)]">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="btn-swiss btn-sm t-small"
            >
              <span>{ctaLabel}</span>
              <PixelIcon name="arrow-right" size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                setCatalogFilter(active.catalogMode);
                setQuery(active.id === 'pakistan' ? 'BISE' : active.id === 'south-asia' ? 'CBSE' : '');
                setShowAllMatches(false);
              }}
              className="u-anim text-xs font-mono-tech font-semibold"
            >
              Filter below ↓
            </button>
          </div>
        </div>
      </div>

      {/* Live Searchable Directory backed by academicCatalog.ts */}
      <div className="border border-[var(--ink)] bg-[var(--paper)] p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--ink)] pb-4">
          <div className="space-y-1">
            <p className="font-mono-tech text-xs text-[var(--rust-text)] font-semibold">
              LIVE GLOBAL DIRECTORY · {totalCatalogCount} INDEXED ENTRIES + CUSTOM BOARD
            </p>
            <h3 className="t-lead font-semibold">
              Check your exact board, university, or degree program
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'boards', label: `Boards (${EDUCATION_BOARDS.length})` },
                { id: 'universities', label: `Universities (${UNIVERSITIES.length})` },
                { id: 'degrees', label: `Degrees (${DEGREE_PROGRAMS.length})` },
                { id: 'all', label: `All (${totalCatalogCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCatalogFilter(tab.id);
                  setShowAllMatches(false);
                }}
                aria-pressed={catalogFilter === tab.id}
                className="chip-toggle text-xs font-mono-tech"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <label htmlFor="landing-board-search" className="sr-only">
            Search boards, universities, or degree programs
          </label>
          <input
            id="landing-board-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAllMatches(false);
            }}
            placeholder={`Search ${totalCatalogCount} boards, universities & degrees (e.g. FBISE, CBSE, IB, WAEC, MIT, CS)...`}
            className="flex-1 min-h-[44px] px-3.5 py-2 border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] text-sm font-mono-tech placeholder:text-[var(--ink)]/55"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="btn-swiss-outline btn-sm text-xs font-mono-tech"
            >
              Clear
            </button>
          )}
          <span className="font-mono-tech text-xs text-[var(--ink)]/80 self-center whitespace-nowrap">
            {flatMatches.length} {flatMatches.length === 1 ? 'match' : 'matches'}
          </span>
        </div>

        {flatMatches.length === 0 ? (
          <div className="p-5 border border-[var(--ink)] bg-[var(--sodium)]/25 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-semibold text-sm">
                No indexed match for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-[var(--ink)]/85">
                Every learner is supported — pick &ldquo;Other / Custom Board&rdquo; or the Self-Learner track when signing up.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="btn-swiss btn-sm text-xs"
            >
              <span>{emptyCtaLabel}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleMatches.map((item) => (
                <div
                  key={`${item.group}-${item.id}`}
                  className="border border-[var(--ink)] p-3 bg-[var(--paper)] flex flex-col justify-between gap-1"
                >
                  <p className="font-semibold text-sm text-[var(--ink)] leading-snug">
                    {item.label}
                  </p>
                  <p className="font-mono-tech text-[11px] text-[var(--ink)]/75">
                    {item.group}
                    {item.subtitle ? ` · ${item.subtitle}` : ''}
                  </p>
                </div>
              ))}
            </div>
            {flatMatches.length > 12 && (
              <div className="flex items-center justify-between pt-2 border-t border-[var(--ink)]/25">
                <span className="font-mono-tech text-xs text-[var(--ink)]/75">
                  Showing {visibleMatches.length} of {flatMatches.length} entries
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllMatches((v) => !v)}
                  className="u-anim font-mono-tech text-xs font-semibold"
                >
                  {showAllMatches ? 'Show fewer ↑' : `Show all ${flatMatches.length} ↓`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
