import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Download,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BEAT_STYLES,
  PROMO_VOICES,
  promoAudio,
  type BeatStyleId,
  type PromoVoiceId,
} from '../../utils/promoAudio';
import { exportPromoVideo, type ExportProgress } from '../../utils/promoVideoExporter';
import { useLandingMotion } from './LandingMotionContext';
import {
  PROMO_ATTRIBUTION_TEXT,
  PROMO_ATTRIBUTION_URL,
  PROMO_SCENES,
  TOTAL_PROMO_DURATION_MS,
} from './promoScenes';

interface PromoReelSectionProps {
  onUnlockClick: () => void;
}

const BENEFITS = [
  {
    num: '01.',
    title: 'One workspace, zero tab chaos',
    detail: 'Keep notes, past papers, PDFs, browser tabs, and AI tutoring inside one tidy windowed desktop.',
    meta: 'Finder · Notes · Vertical Browser',
  },
  {
    num: '02.',
    title: 'Study offline when internet drops',
    detail: 'Files, code, flashcards, and cached local AI weights stay on your device via IndexedDB and Cache Storage.',
    meta: 'Offline-first · Persistent cache',
  },
  {
    num: '03.',
    title: 'Private AI with zero re-downloads',
    detail: 'Switch between Gemini Hydrogen, Claude, ChatGPT, or on-device Qwen2.5 & Florence-2 models without losing cache on updates.',
    meta: 'Cloud + Local WebGPU / CPU',
  },
  {
    num: '04.',
    title: 'Interactive STEM labs & coding built in',
    detail: 'Run 2D kinematics, 3D simulations, graphing, Quanta (.qnt), ScholarScript (.ss), and a Linux-compat terminal.',
    meta: '3D Lab · Scholar Code · Terminal',
  },
  {
    num: '05.',
    title: 'Every file opens in one Finder',
    detail: 'Preview PDF, Word, PowerPoint, Excel, CSV, code, audio, video, and ZIP archives right inside the OS.',
    meta: 'Universal viewer · Downloads vault',
  },
  {
    num: '06.',
    title: 'Tailored to every board on Earth',
    detail: 'Pre-indexed for 103 education boards, 10,000+ universities, and 35 degrees — plus custom syllabus entry.',
    meta: '$5/mo · 1-device license',
  },
] as const;

const EQUALIZER_BARS = [0.42, 0.86, 0.58, 0.95, 0.64, 0.78, 0.46, 0.92, 0.52, 0.74] as const;

function formatTimeMMSS(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function SceneVisual({ sceneId, accent, ink }: { sceneId: string; accent: string; ink: string }) {
  if (sceneId === 'chaos') {
    const cards = [
      { label: 'Past Paper PDF', r: -3 },
      { label: 'Lab Simulation', r: 2.5 },
      { label: 'AI Study Chat', r: 2 },
      { label: 'Revision Notes', r: -2.5 },
    ];
    return (
      <div className="grid grid-cols-2 gap-3.5 w-full max-w-sm py-2">
        {cards.map((card, i) => (
          <div
            key={card.label}
            data-reel-float={i}
            style={{ transform: `rotate(${card.r}deg)`, borderColor: ink }}
            className="h-24 border bg-[var(--paper)] text-[var(--ink)] p-3.5 flex flex-col justify-between will-change-transform"
          >
            <span className="font-mono-tech text-[10px] font-semibold opacity-60">0{i + 1}</span>
            <span className="text-xs sm:text-sm font-semibold leading-tight">{card.label}</span>
          </div>
        ))}
      </div>
    );
  }

  if (sceneId === 'desktop') {
    const tiles = ['Notes', 'Finder', 'Code', 'Browser', 'AI', '3D Lab'];
    return (
      <div className="w-full h-full min-h-[210px] flex items-center justify-center">
        <div
          data-reel-panel
          className="w-full max-w-sm border border-white/25 bg-white/[0.04] p-4 space-y-3 will-change-transform"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech text-white/65 border-b border-white/15 pb-2">
            <span>Scholar OS Desktop</span>
            <span style={{ color: accent }}>Beta</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {tiles.map((t, i) => (
              <div
                key={t}
                data-reel-tile={i}
                className="border border-white/20 bg-white/[0.05] px-2 py-4 text-center text-xs font-medium text-white will-change-transform"
              >
                {t}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (sceneId === 'offline' || sceneId === 'ai') {
    const rows =
      sceneId === 'offline'
        ? [
            { label: 'Notes & Flashcards', width: 1.0 },
            { label: 'Universal Finder', width: 0.94 },
            { label: 'Downloads Vault', width: 0.88 },
          ]
        : [
            { label: 'Gemini Hydrogen', width: 0.96 },
            { label: 'Qwen2.5-0.5B Local', width: 0.9 },
            { label: 'Florence-2 OCR', width: 0.86 },
          ];
    return (
      <div className="w-full h-full min-h-[210px] flex items-center justify-center">
        <div
          data-reel-panel
          className="w-full max-w-sm border border-white/25 bg-black/35 p-4 space-y-3.5 will-change-transform"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech text-white/70">
            <span>{sceneId === 'offline' ? 'On-Device Storage' : 'AI Runtime Stack'}</span>
            <span style={{ color: accent }}>{sceneId === 'offline' ? 'Offline Ready' : 'Persistent'}</span>
          </div>
          {rows.map((row, i) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex justify-between text-xs text-white/90">
                <span>{row.label}</span>
                <span className="font-mono-tech tabular-nums text-[11px] text-white/60">
                  {Math.round(row.width * 100)}%
                </span>
              </div>
              <div className="h-2 w-full bg-white/10 overflow-hidden">
                <div
                  data-reel-fill={row.width}
                  data-reel-tile={i}
                  style={{ backgroundColor: accent }}
                  className="h-full w-full origin-left will-change-transform"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (sceneId === 'code') {
    return (
      <div className="w-full h-full min-h-[210px] flex items-center justify-center">
        <div
          data-reel-panel
          className="w-full max-w-sm border border-white/25 bg-black/40 p-4 space-y-3 will-change-transform"
        >
          <div className="font-mono-tech text-[11px] space-y-1 text-white/85">
            <p className="text-white/50">Scholar Code · Terminal</p>
            <p><span style={{ color: accent }}>$</span> cargo check</p>
            <p><span style={{ color: accent }}>$</span> uname -a</p>
            <p>
              <span style={{ color: accent }}>$</span> physics --wave sine
              <span
                style={{ backgroundColor: accent }}
                className="inline-block w-1.5 h-3 ml-1 align-middle animate-pulse"
              />
            </p>
          </div>
          <svg
            viewBox="0 0 280 76"
            className="w-full h-16 border border-white/15 bg-black/30"
            aria-hidden="true"
          >
            <path
              data-reel-wave
              d="M 0 38 Q 35 6 70 38 T 140 38 T 210 38 T 280 38"
              fill="none"
              stroke={accent}
              strokeWidth="2.5"
              className="will-change-transform"
            />
          </svg>
        </div>
      </div>
    );
  }

  if (sceneId === 'labs') {
    return (
      <div className="w-full h-full min-h-[210px] flex items-center justify-center">
        <div
          data-reel-panel
          className="w-full max-w-sm border border-white/25 bg-black/35 p-4 flex items-center justify-center will-change-transform"
        >
          <svg viewBox="0 0 260 180" className="w-full h-44" aria-hidden="true">
            <g data-reel-orbit="1" style={{ transformOrigin: '130px 90px' }} className="will-change-transform">
              <ellipse
                cx="130"
                cy="90"
                rx="98"
                ry="38"
                fill="none"
                stroke={accent}
                strokeWidth="2"
                transform="rotate(-18 130 90)"
              />
              <circle cx="223" cy="60" r="5" fill={accent} />
            </g>
            <g data-reel-orbit="2" style={{ transformOrigin: '130px 90px' }} className="will-change-transform">
              <ellipse
                cx="130"
                cy="90"
                rx="86"
                ry="34"
                fill="none"
                stroke="rgba(255,255,255,0.38)"
                strokeWidth="1.5"
                transform="rotate(32 130 90)"
              />
              <circle cx="57" cy="45" r="4" fill="#ffffff" opacity="0.85" />
            </g>
            <ellipse
              cx="130"
              cy="90"
              rx="64"
              ry="58"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.25"
              strokeDasharray="6 6"
            />
            <circle cx="130" cy="90" r="10" fill={accent} data-reel-wave />
          </svg>
        </div>
      </div>
    );
  }

  if (sceneId === 'boards') {
    return (
      <div className="w-full h-full min-h-[210px] flex items-center justify-center">
        <div
          data-reel-panel
          className="w-full max-w-sm border border-white/25 bg-black/35 p-5 space-y-4 text-white will-change-transform"
        >
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="font-mono-tech text-3xl font-bold tabular-nums" style={{ color: accent }}>103</p>
              <p className="text-xs text-white/70 mt-0.5">Boards</p>
            </div>
            <div>
              <p className="font-mono-tech text-3xl font-bold tabular-nums" style={{ color: accent }}>10k+</p>
              <p className="text-xs text-white/70 mt-0.5">Universities</p>
            </div>
          </div>
          <div className="pt-3 border-t border-white/15 flex items-baseline justify-between">
            <span className="text-xs text-white/75">Full 1-Device Pass</span>
            <span className="font-mono-tech text-2xl font-bold tabular-nums">$5 / mo</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-[210px] flex items-center justify-center">
      <div
        data-reel-panel
        style={{ borderColor: accent }}
        className="w-full max-w-sm border bg-black/45 p-5 space-y-3 text-white will-change-transform"
      >
        <p className="font-mono-tech text-xl font-bold" style={{ color: accent }}>
          SCHOLAR OS
        </p>
        <p className="text-xs text-white/75">Web Beta · Native OS in Active Development</p>
        <div className="pt-3 border-t border-white/15 space-y-1">
          <p className="text-[11px] font-mono-tech text-white/60">
            Made using an agent provided by
          </p>
          <a
            href={PROMO_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: accent }}
            className="text-sm font-mono-tech font-semibold underline underline-offset-4 hover:opacity-85"
          >
            trelvynq.ai.studio
          </a>
        </div>
      </div>
    </div>
  );
}

export function PromoReelSection({ onUnlockClick }: PromoReelSectionProps) {
  const { motionOn } = useLandingMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const eqRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [sceneIdx, setSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [beatOn, setBeatOn] = useState(false);
  const [beatStyle, setBeatStyle] = useState<BeatStyleId>('lofi-trap');
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceId, setVoiceId] = useState<PromoVoiceId>('Kore');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [inView, setInView] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const scene = PROMO_SCENES[sceneIdx];
  const elapsedBeforeScene = PROMO_SCENES.slice(0, sceneIdx).reduce((sum, s) => sum + s.durationMs, 0);

  // Pause idle CPU cleanly when scrolled off-screen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => setInView(entries.some((e) => e.isIntersecting)),
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Connect beat-reactive GPU equalizer without React re-renders
  useEffect(() => {
    const owner = 'promo-reel';
    if (beatOn && playing && inView) {
      promoAudio.setBeatListener((step) => {
        eqRefs.current.forEach((bar, i) => {
          if (!bar || !motionOn) return;
          const base = EQUALIZER_BARS[i % EQUALIZER_BARS.length];
          const factor = ((step + i) % 3 === 0 ? 1 : (step + i) % 3 === 1 ? 0.48 : 0.78) * base;
          bar.style.transform = `scaleY(${factor.toFixed(2)})`;
        });
      }, owner);
    }
    return () => {
      promoAudio.setBeatListener(null, owner);
    };
  }, [motionOn, beatOn, playing, inView]);

  // Play/pause Type Beat cleanly based on user toggle, play state, and viewport visibility
  useEffect(() => {
    promoAudio.setStyle(beatStyle, 'promo-reel');
  }, [beatStyle]);

  useEffect(() => {
    promoAudio.setBeatEnabled(beatOn && playing && inView, 'promo-reel');
  }, [beatOn, playing, inView]);

  useEffect(() => {
    return () => {
      promoAudio.releaseOwner('promo-reel');
    };
  }, []);

  // Play AI Voiceover (Gemini TTS WAV via /api/promo/voiceover, fallback to Web Speech API)
  const speakScene = useCallback(
    async (idx: number, selectedVoice: PromoVoiceId) => {
      const target = PROMO_SCENES[idx];
      if (!target) return;
      const cacheKey = `${selectedVoice}::${target.voiceover}`;
      setVoiceNote(null);

      const cached = promoAudio.getCachedVoiceBuffer(cacheKey);
      if (cached) {
        promoAudio.playVoiceBuffer(cached, undefined, 'promo-reel');
        return;
      }

      try {
        const res = await fetch('/api/promo/voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sceneId: target.id, text: target.voiceover, voice: selectedVoice }),
        });
        if (!res.ok) {
          throw new Error('Fallback to browser voice');
        }
        const data = (await res.json()) as { audioBase64?: string };
        if (data.audioBase64) {
          const decoded = await promoAudio.decodeVoiceBuffer(cacheKey, data.audioBase64);
          if (decoded) {
            promoAudio.playVoiceBuffer(decoded, undefined, 'promo-reel');
            return;
          }
        }
      } catch {
        // Fallback to native Web Speech API so voiceover always works
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          promoAudio.claim('promo-reel');
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(target.voiceover);
          utter.rate = 1.02;
          promoAudio.setDucking(true);
          utter.onend = () => promoAudio.setDucking(false);
          utter.onerror = () => promoAudio.setDucking(false);
          window.speechSynthesis.speak(utter);
          setVoiceNote('Using browser voice fallback (Gemini TTS unavailable).');
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!voiceOn || !playing || !inView) {
      promoAudio.stopVoice('promo-reel');
      return;
    }
    void speakScene(sceneIdx, voiceId);
  }, [voiceOn, playing, inView, sceneIdx, voiceId, speakScene]);

  // GPU-only GSAP transitions (guarded to zero warnings)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const ctx = gsap.context(() => {
      const texts = stage.querySelectorAll('[data-reel-text]');
      const panels = stage.querySelectorAll('[data-reel-panel]');
      const floats = stage.querySelectorAll('[data-reel-float]');
      const tiles = stage.querySelectorAll('[data-reel-tile]');

      if (!motionOn) {
        const all = [...texts, ...panels, ...floats, ...tiles];
        if (all.length > 0) gsap.set(all, { clearProps: 'all' });
        return;
      }

      if (texts.length > 0) {
        gsap.fromTo(
          texts,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, stagger: 0.06, ease: 'power3.out', force3D: true },
        );
      }
      if (panels.length > 0) {
        gsap.fromTo(
          panels,
          { y: 16, scale: 0.97, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.48, ease: 'power3.out', force3D: true },
        );
      }
      if (floats.length > 0) {
        gsap.fromTo(
          floats,
          { scale: 0.92, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.45, stagger: 0.07, ease: 'power3.out', force3D: true },
        );
      }
      if (tiles.length > 0) {
        gsap.fromTo(
          tiles,
          { scaleY: 0.25, opacity: 0 },
          { scaleY: 1, opacity: 1, duration: 0.42, stagger: 0.05, ease: 'power2.out', force3D: true },
        );
      }

      const fills = stage.querySelectorAll<HTMLElement>('[data-reel-fill]');
      fills.forEach((node) => {
        const target = Number(node.dataset.reelFill || '1');
        gsap.fromTo(node, { scaleX: 0.05 }, { scaleX: target, duration: 1.2, ease: 'power2.out', force3D: true });
      });

      const wave = stage.querySelector('[data-reel-wave]');
      if (wave) {
        gsap.fromTo(
          wave,
          { scaleY: 0.45, transformOrigin: 'center center' },
          { scaleY: 1.22, duration: 0.9, repeat: -1, yoyo: true, ease: 'sine.inOut', force3D: true },
        );
      }

      const orbit1 = stage.querySelector('[data-reel-orbit="1"]');
      if (orbit1) {
        gsap.to(orbit1, { rotation: 360, duration: 11, repeat: -1, ease: 'none', transformOrigin: 'center center' });
      }
      const orbit2 = stage.querySelector('[data-reel-orbit="2"]');
      if (orbit2) {
        gsap.to(orbit2, { rotation: -360, duration: 15, repeat: -1, ease: 'none', transformOrigin: 'center center' });
      }

      const dots = stage.querySelectorAll('[data-reel-particle]');
      if (dots.length > 0) {
        dots.forEach((dot, i) => {
          gsap.fromTo(
            dot,
            { y: 0, x: 0, opacity: 0.25 },
            {
              y: -18 - (i % 3) * 10,
              x: (i % 2 === 0 ? 1 : -1) * (8 + (i % 4) * 5),
              opacity: 0.65,
              duration: 2.8 + (i % 4) * 0.6,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
              force3D: true,
            },
          );
        });
      }

      const sheen = stage.querySelector('[data-reel-sheen]');
      if (sheen) {
        gsap.fromTo(
          sheen,
          { xPercent: -120 },
          { xPercent: 220, duration: 4.2, repeat: -1, repeatDelay: 1.4, ease: 'power1.inOut', force3D: true },
        );
      }

      const aura = stage.querySelector('[data-reel-aura]');
      if (aura) {
        gsap.fromTo(
          aura,
          { scale: 0.92, opacity: 0.14 },
          { scale: 1.12, opacity: 0.28, duration: 2.2, repeat: -1, yoyo: true, ease: 'sine.inOut', force3D: true },
        );
      }

      const bar = progressBarRef.current;
      if (bar) {
        gsap.killTweensOf(bar);
        if (playing && inView) {
          gsap.fromTo(
            bar,
            { scaleX: 0 },
            { scaleX: 1, duration: scene.durationMs / 1000, ease: 'none', force3D: true },
          );
        } else {
          gsap.set(bar, { scaleX: 0 });
        }
      }
    }, stage);

    return () => ctx.revert();
  }, [sceneIdx, motionOn, playing, inView, scene.durationMs]);

  // Auto-advance through all 8 scenes (60s total)
  useEffect(() => {
    if (!playing || !inView) return;
    const timer = window.setTimeout(() => {
      setSceneIdx((prev) => (prev + 1) % PROMO_SCENES.length);
    }, scene.durationMs);
    return () => window.clearTimeout(timer);
  }, [sceneIdx, playing, inView, scene.durationMs]);

  const handleDownloadVideo = useCallback(async () => {
    if (exportProgress && exportProgress.phase !== 'done') return;
    setExportError(null);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      const { blob, filename } = await exportPromoVideo({
        beatStyle,
        voice: voiceId,
        includeBeat: true,
        includeVoiceover: true,
        signal: controller.signal,
        onProgress: (p) => setExportProgress(p),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      window.setTimeout(() => setExportProgress(null), 3500);
    } catch (err) {
      if (!controller.signal.aborted) {
        setExportError(err instanceof Error ? err.message : 'Video export failed.');
      }
      setExportProgress(null);
    } finally {
      exportAbortRef.current = null;
    }
  }, [beatStyle, voiceId, exportProgress]);

  return (
    <section
      id="showcase"
      ref={sectionRef}
      data-surface="paper"
      data-pager="02 Showcase"
      className="bg-[var(--paper)] text-[var(--ink)] sec-pad border-b border-[var(--ink)] scroll-mt-16"
    >
      <div className="swiss-container space-y-10">
        {/* Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[var(--ink)]">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
              01. 60-Second Film &amp; Benefits
            </p>
            <h2 className="t-h2 font-semibold text-balance">
              Why students switch to Scholar OS.
            </h2>
          </div>
          <p className="t-small text-[var(--ink)]/75 max-w-md">
            Full 60-second promo ad with 4 Type-Beat flows, 6 AI voices, motion graphics, and universal
            720p HD MP4 download.
          </p>
        </div>

        {/* Commercial Stage */}
        <div className="border border-[var(--ink)] overflow-hidden">
          <div
            ref={stageRef}
            style={{ backgroundColor: scene.surface, color: scene.ink }}
            className="relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-6 items-center px-6 py-10 sm:px-10 sm:py-12 min-h-[370px] transition-colors duration-300"
          >
            {/* Ambient animated aura, particle field, light sheen & HUD corners (GPU-only) */}
            <div
              data-reel-aura
              aria-hidden="true"
              style={{ backgroundColor: scene.accent }}
              className="pointer-events-none absolute -right-24 -top-20 w-80 h-80 rounded-full blur-3xl opacity-20 will-change-transform"
            />
            <div
              data-reel-sheen
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent skew-x-[-18deg] will-change-transform"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {[
                { l: '8%', t: '18%' },
                { l: '22%', t: '76%' },
                { l: '44%', t: '14%' },
                { l: '58%', t: '82%' },
                { l: '74%', t: '24%' },
                { l: '88%', t: '68%' },
                { l: '93%', t: '19%' },
                { l: '35%', t: '64%' },
              ].map((pos, i) => (
                <span
                  key={i}
                  data-reel-particle={i}
                  style={{
                    left: pos.l,
                    top: pos.t,
                    backgroundColor: i % 2 === 0 ? scene.accent : scene.ink,
                  }}
                  className="absolute w-1.5 h-1.5 rounded-full opacity-35 will-change-transform"
                />
              ))}
            </div>
            <span
              aria-hidden="true"
              style={{ borderColor: scene.accent }}
              className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 opacity-70"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: scene.accent }}
              className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 opacity-70"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: scene.accent }}
              className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 opacity-70"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: scene.accent }}
              className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 opacity-70"
            />

            <div className="relative z-10 lg:col-span-7 space-y-4">
              <div
                data-reel-text
                className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tech font-semibold"
              >
                <span style={{ color: scene.accentText }}>
                  {scene.index} / 0{PROMO_SCENES.length}
                </span>
                <span aria-hidden="true" className="opacity-40">·</span>
                <span className="opacity-85">{scene.kicker}</span>
                <span aria-hidden="true" className="opacity-40">·</span>
                <span className="tabular-nums opacity-70">
                  {formatTimeMMSS(elapsedBeforeScene)} / {formatTimeMMSS(TOTAL_PROMO_DURATION_MS)}
                </span>
              </div>

              <h3
                data-reel-text
                className="text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold tracking-tight leading-[1.08] text-balance"
              >
                {scene.headline}
              </h3>

              <p data-reel-text className="text-sm sm:text-base max-w-xl leading-relaxed opacity-85">
                {scene.id === 'outro' ? (
                  <>
                    This video was made using an agent provided by{' '}
                    <a
                      href={PROMO_ATTRIBUTION_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: scene.accentText }}
                      className="underline underline-offset-4 font-semibold"
                    >
                      trelvynq.ai.studio
                    </a>
                    .
                  </>
                ) : (
                  scene.subline
                )}
              </p>

              {/* Captions bar showing current voiceover line */}
              <p
                data-reel-text
                className="text-xs italic opacity-65 max-w-xl border-t border-current/15 pt-2.5"
              >
                “{scene.voiceover}”
              </p>

              <div data-reel-text className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (beatOn) promoAudio.playTick(700);
                    onUnlockClick();
                  }}
                  style={{ backgroundColor: scene.accent, color: scene.surface }}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                >
                  Get 1-Device Pass · $5/mo
                </button>
                <button
                  type="button"
                  onClick={() => setBeatOn((b) => !b)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-current/40 cursor-pointer hover:border-current transition-colors"
                >
                  {beatOn ? <Music className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  <span>{beatOn ? 'Beat On' : 'Play Type Beat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceOn((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-current/40 cursor-pointer hover:border-current transition-colors"
                >
                  {voiceOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{voiceOn ? 'Voice On' : 'AI Voiceover'}</span>
                </button>
              </div>
            </div>

            <div className="relative z-10 lg:col-span-5 flex items-center justify-center">
              <SceneVisual sceneId={scene.id} accent={scene.accent} ink={scene.ink} />
            </div>

            <div className="absolute bottom-0 left-0 right-0 h-1 bg-current/15 overflow-hidden">
              <div
                ref={progressBarRef}
                style={{ backgroundColor: scene.accent }}
                className="h-full w-full origin-left will-change-transform"
              />
            </div>
          </div>

          {/* Primary Controls Bar */}
          <div className="bg-[var(--paper)] text-[var(--ink)] border-t border-[var(--ink)] flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause reel' : 'Play reel'}
                className="px-3 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1.5 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneIdx(0);
                  setPlaying(true);
                }}
                aria-label="Restart reel"
                className="px-3 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1.5 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>

              <select
                aria-label="Type beat style"
                value={beatStyle}
                onChange={(e) => setBeatStyle(e.target.value as BeatStyleId)}
                className="px-2.5 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] cursor-pointer"
              >
                {BEAT_STYLES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="AI voiceover narrator"
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value as PromoVoiceId)}
                className="px-2.5 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] cursor-pointer"
              >
                {PROMO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voice: {v.label}
                  </option>
                ))}
              </select>

              <div className="px-2 flex items-end gap-[3px] h-6" aria-hidden="true">
                {EQUALIZER_BARS.map((h, i) => (
                  <span
                    key={i}
                    ref={(el) => {
                      eqRefs.current[i] = el;
                    }}
                    style={{
                      transform: `scaleY(${beatOn && playing ? h : 0.2})`,
                      backgroundColor: beatOn ? '#D9531E' : '#0A0A0A',
                    }}
                    className="w-[3px] h-4 origin-bottom transition-transform duration-150 ease-out will-change-transform"
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {exportProgress && exportProgress.phase !== 'done' ? (
                <>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-[var(--ink)]/15 overflow-hidden">
                      <div
                        style={{ transform: `scaleX(${Math.max(0.04, exportProgress.percent / 100)})` }}
                        className="h-full w-full origin-left bg-[var(--rust-text)] transition-transform duration-200"
                      />
                    </div>
                    <span className="text-xs font-mono-tech tabular-nums text-[var(--rust-text)] font-semibold">
                      {exportProgress.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportAbortRef.current?.abort()}
                    className="px-2.5 py-1.5 text-xs font-mono-tech border border-[var(--ink)] hover:bg-rose-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadVideo()}
                  className="px-3.5 py-1.5 text-xs font-mono-tech font-semibold bg-[var(--ink)] text-[var(--sodium)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportProgress?.phase === 'done' ? 'MP4 Downloaded!' : 'Download MP4 (60s)'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 8-Scene Chapter Strip */}
          <div className="grid grid-cols-4 md:grid-cols-8 border-t border-[var(--ink)] text-[11px] font-mono-tech bg-[var(--paper)]">
            {PROMO_SCENES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSceneIdx(idx);
                  if (beatOn) promoAudio.playTick(520 + idx * 45);
                }}
                aria-pressed={sceneIdx === idx}
                className={`px-2 py-2.5 text-center truncate cursor-pointer transition-colors ${
                  idx % 4 !== 3 ? 'border-r border-[var(--ink)]' : 'md:border-r border-[var(--ink)]'
                } ${idx === 7 ? 'md:border-r-0' : ''} ${
                  idx < 4 ? 'border-b md:border-b-0 border-[var(--ink)]' : ''
                } ${
                  sceneIdx === idx
                    ? 'bg-[var(--ink)] text-[var(--sodium)] font-semibold'
                    : 'hover:bg-[var(--sodium)]/35 text-[var(--ink)]/80'
                }`}
              >
                {item.index}. {item.title}
              </button>
            ))}
          </div>

          {/* Attribution & Status Footer */}
          <div className="bg-[var(--paper)] border-t border-[var(--ink)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-[var(--ink)]/75">
            <span>
              {PROMO_ATTRIBUTION_TEXT.replace('trelvynq.ai.studio', '')}
              <a
                href={PROMO_ATTRIBUTION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--rust-text)] underline underline-offset-2 hover:opacity-80"
              >
                https://trelvynq.ai.studio/
              </a>
            </span>
            {(exportError || voiceNote) && (
              <span className="text-[var(--rust-text)]">{exportError || voiceNote}</span>
            )}
          </div>
        </div>

        {/* 6-Item Benefits Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border border-[var(--ink)]">
          {BENEFITS.map((item, idx) => {
            const borderClasses =
              [
                'border-b border-[var(--ink)] md:border-r',
                'border-b border-[var(--ink)] lg:border-r',
                'border-b border-[var(--ink)] md:border-r lg:border-r-0',
                'border-b border-[var(--ink)] lg:border-b-0 lg:border-r',
                'border-b border-[var(--ink)] md:border-b-0 md:border-r',
                '',
              ][idx] ?? '';
            return (
              <div
                key={item.num}
                onMouseEnter={() => {
                  if (beatOn) promoAudio.playTick(560 + idx * 32);
                }}
                className={`swiss-card-lift p-6 space-y-2.5 transition-colors duration-200 hover:bg-[var(--sodium)]/25 ${borderClasses}`}
              >
                <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)] tabular-nums">
                  {item.num}
                </p>
                <h3 className="text-lg font-semibold leading-snug text-[var(--ink)]">{item.title}</h3>
                <p className="text-sm text-[var(--ink)]/80 leading-relaxed">{item.detail}</p>
                <p className="pt-1 text-xs font-mono-tech text-[var(--ink)]/60">{item.meta}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
