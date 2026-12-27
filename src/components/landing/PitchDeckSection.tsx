import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { AnimatePresence, motion } from 'motion/react';
import { ThreeAmbientOrbital } from './MotionStackLayer';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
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
import {
  buildPrintableDeckHtml,
  exportPitchDeckMp4,
} from '../../utils/pitchDeckExporter';
import type { ExportProgress } from '../../utils/promoVideoExporter';
import { useLandingMotion } from './LandingMotionContext';
import {
  computeEquityDealModel,
  computeInvestorUnitEconomics,
  EQUITY_TIERS,
  formatUsdCompact,
  FOUNDER_NAME,
  FOUNDER_WHATSAPP_DISPLAY,
  FOUNDER_WHATSAPP_URL,
  PITCH_SLIDES,
  PITCH_TOTAL_DURATION_MS,
  REAL_OS_SCREENSHOTS,
  RUST_OS_ROADMAP_PHASES,
  USE_OF_FUNDS,
  type EquityTier,
  type PitchSlide,
  type PitchSlideScreenshot,
} from './pitchDeckData';

const AUDIO_OWNER = 'pitch-deck';
const EQUALIZER_BARS = [0.44, 0.88, 0.56, 0.96, 0.62, 0.82, 0.48, 0.9, 0.54, 0.72] as const;

const PARTICLE_POSITIONS = [
  { l: '6%', t: '16%' },
  { l: '19%', t: '78%' },
  { l: '38%', t: '12%' },
  { l: '53%', t: '84%' },
  { l: '69%', t: '20%' },
  { l: '84%', t: '72%' },
  { l: '92%', t: '22%' },
  { l: '29%', t: '62%' },
] as const;

function formatMMSS(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

interface SlideVisualProps {
  slide: PitchSlide;
  activeStudents: number;
  setActiveStudents: (v: number) => void;
  grossMarginPct: number;
  setGrossMarginPct: (v: number) => void;
  schoolContracts: number;
  setSchoolContracts: (v: number) => void;
  activePhaseIdx: number;
  setActivePhaseIdx: (i: number) => void;
  raiseAmountUsd: number;
  setRaiseAmountUsd: (v: number) => void;
  preMoneyValuationUsd: number;
  setPreMoneyValuationUsd: (v: number) => void;
  optionPoolPct: number;
  setOptionPoolPct: (v: number) => void;
  exitMultiple: number;
  setExitMultiple: (v: number) => void;
  equityInstrument: 'priced' | 'safe';
  setEquityInstrument: (m: 'priced' | 'safe') => void;
  activeTierId: EquityTier['id'];
  setActiveTierId: (id: EquityTier['id']) => void;
  beatOn: boolean;
}

function SlideRightPanel({
  slide,
  activeStudents,
  setActiveStudents,
  grossMarginPct,
  setGrossMarginPct,
  schoolContracts,
  setSchoolContracts,
  activePhaseIdx,
  setActivePhaseIdx,
  raiseAmountUsd,
  setRaiseAmountUsd,
  preMoneyValuationUsd,
  setPreMoneyValuationUsd,
  optionPoolPct,
  setOptionPoolPct,
  exitMultiple,
  setExitMultiple,
  equityInstrument,
  setEquityInstrument,
  activeTierId,
  setActiveTierId,
  beatOn,
}: SlideVisualProps) {
  const isLight = slide.ink === '#0A0A0A';
  const econ = useMemo(
    () =>
      computeInvestorUnitEconomics({
        activeStudents,
        grossMarginPct,
        schoolContracts,
      }),
    [activeStudents, grossMarginPct, schoolContracts],
  );
  const activeTier = EQUITY_TIERS.find((t) => t.id === activeTierId) ?? EQUITY_TIERS[1];
  const deal = useMemo(
    () =>
      computeEquityDealModel({
        raiseAmountUsd,
        preMoneyValuationUsd,
        optionPoolPct,
        exitMultiple,
        checkSizeUsd: activeTier.checkSizeUsd,
      }),
    [raiseAmountUsd, preMoneyValuationUsd, optionPoolPct, exitMultiple, activeTier.checkSizeUsd],
  );

  if (slide.id === 'profit') {
    const cards = [
      { label: 'Illustrative MRR', value: formatUsdCompact(econ.totalMrr), sub: `Students ${formatUsdCompact(econ.studentMrr)} · Schools ${formatUsdCompact(econ.schoolMrr)}` },
      { label: 'Illustrative ARR', value: formatUsdCompact(econ.totalArr), sub: '12× monthly run-rate' },
      { label: 'Monthly Gross Profit', value: formatUsdCompact(econ.monthlyProfit), sub: `${grossMarginPct}% gross margin` },
      { label: 'Annual Gross Profit', value: formatUsdCompact(econ.annualProfit), sub: `Est. infra/fees: ${formatUsdCompact(econ.monthlyInfraAndFees)}/mo` },
    ];
    return (
      <div
        data-pitch-panel
        className="w-full border border-white/25 bg-black/45 p-5 space-y-4 will-change-transform"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
          <span className="font-mono-tech text-[11px] font-semibold" style={{ color: slide.accentText }}>
            INTERACTIVE PROFIT MODEL
          </span>
          <span className="font-mono-tech text-[10px] uppercase px-2 py-0.5 border border-white/25 text-white/80">
            Illustrative Projection
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3" data-testid="pitch-profit-metrics">
          {cards.map((c) => (
            <div key={c.label} className="border border-white/15 bg-white/[0.04] p-3">
              <p className="font-mono-tech text-[10px] uppercase text-white/65">{c.label}</p>
              <p
                className="font-mono-tech text-2xl sm:text-[1.7rem] font-bold tabular-nums mt-0.5"
                style={{ color: slide.accentText }}
              >
                {c.value}
              </p>
              <p className="text-[11px] text-white/65 mt-0.5 leading-snug">{c.sub}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3 pt-1">
          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-mono-tech">
              <span className="text-white/85">Active Paid Students ($5/mo)</span>
              <span className="tabular-nums font-semibold" style={{ color: slide.accentText }}>
                {activeStudents.toLocaleString('en-US')}
              </span>
            </div>
            <input
              type="range"
              aria-label="Active Paid Students"
              data-testid="pitch-slider-students"
              min={100}
              max={50000}
              step={100}
              value={activeStudents}
              onChange={(e) => setActiveStudents(Number(e.target.value))}
              className="w-full accent-[#5BE7B2] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-mono-tech">
              <span className="text-white/85">Gross Margin % (Local AI Leverage)</span>
              <span className="tabular-nums font-semibold" style={{ color: slide.accentText }}>
                {grossMarginPct}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Gross Margin Percentage"
              data-testid="pitch-slider-margin"
              min={50}
              max={92}
              step={1}
              value={grossMarginPct}
              onChange={(e) => setGrossMarginPct(Number(e.target.value))}
              className="w-full accent-[#5BE7B2] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-mono-tech">
              <span className="text-white/85">School Contracts (250 seats @ $3/mo)</span>
              <span className="tabular-nums font-semibold" style={{ color: slide.accentText }}>
                {schoolContracts}
              </span>
            </div>
            <input
              type="range"
              aria-label="School Contracts"
              data-testid="pitch-slider-schools"
              min={0}
              max={40}
              step={1}
              value={schoolContracts}
              onChange={(e) => setSchoolContracts(Number(e.target.value))}
              className="w-full accent-[#5BE7B2] cursor-pointer"
            />
          </label>
        </div>

        <p className="text-[10px] font-mono-tech text-white/55 leading-relaxed">
          Scenario model only — not historical revenue. Actual margins depend on payment fees,
          cloud AI usage mix, and support costs.
        </p>
      </div>
    );
  }

  if (slide.id === 'rust-os') {
    const activePhase = RUST_OS_ROADMAP_PHASES[activePhaseIdx] ?? RUST_OS_ROADMAP_PHASES[0];
    return (
      <div
        data-pitch-panel
        className="w-full border border-white/25 bg-black/50 p-4 sm:p-5 space-y-3.5 will-change-transform"
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-2">
          <span className="font-mono-tech text-[11px] font-semibold" style={{ color: slide.accentText }}>
            CLICK A PHASE TO INSPECT
          </span>
          <span className="font-mono-tech text-[10px] text-white/60">18-MONTH PATH</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {RUST_OS_ROADMAP_PHASES.map((phase, idx) => {
            const selected = idx === activePhaseIdx;
            return (
              <button
                key={phase.step}
                type="button"
                data-pitch-tile={idx}
                onClick={() => {
                  setActivePhaseIdx(idx);
                  if (beatOn) promoAudio.playTick(540 + idx * 55);
                }}
                aria-pressed={selected}
                style={{
                  borderColor: selected ? slide.accent : 'rgba(255,255,255,0.2)',
                  backgroundColor: selected ? 'rgba(255,107,53,0.16)' : 'rgba(255,255,255,0.03)',
                }}
                className="text-left border p-2.5 cursor-pointer transition-colors hover:border-white/60 will-change-transform"
              >
                <div className="flex items-center justify-between gap-1 font-mono-tech text-[10px]">
                  <span style={{ color: selected ? slide.accentText : 'rgba(255,255,255,0.65)' }} className="font-semibold">
                    {phase.step}
                  </span>
                  <span className="text-white/55">{phase.timeline}</span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-white mt-1 leading-tight">
                  {phase.title}
                </p>
              </button>
            );
          })}
        </div>

        <div className="border border-white/20 bg-white/[0.04] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold text-sm text-white">
              {activePhase.step}: {activePhase.title}
            </p>
            <span className="font-mono-tech text-[10px]" style={{ color: slide.accentText }}>
              {activePhase.timeline}
            </span>
          </div>
          <p className="font-mono-tech text-[11px] text-white/75 border-l-2 pl-2.5" style={{ borderColor: slide.accent }}>
            {activePhase.stack}
          </p>
          <ul className="space-y-1.5 text-xs text-white/85 leading-snug">
            {activePhase.deliverables.map((item) => (
              <li key={item} className="flex gap-2">
                <span style={{ color: slide.accentText }} aria-hidden="true">▸</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] font-mono-tech pt-1.5 border-t border-white/15" style={{ color: slide.accentText }}>
            Outcome: {activePhase.outcome}
          </p>
        </div>
      </div>
    );
  }

  if (slide.id === 'funds') {
    return (
      <div
        data-pitch-panel
        className="w-full border border-white/25 bg-black/45 p-5 space-y-4 will-change-transform"
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
          <span className="font-mono-tech text-[11px] font-semibold" style={{ color: slide.accentText }}>
            USE OF FUNDS BREAKDOWN
          </span>
          <span className="font-mono-tech text-[11px] font-semibold text-white">100%</span>
        </div>
        <div className="space-y-4">
          {USE_OF_FUNDS.map((item, i) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-white">{item.label}</span>
                <span
                  className="font-mono-tech text-lg font-bold tabular-nums"
                  style={{ color: item.color }}
                >
                  {item.pct}%
                </span>
              </div>
              <div className="h-2.5 w-full bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0.04 }}
                  animate={{ scaleX: Math.min(1, item.pct / 50) }}
                  transition={{
                    duration: 0.85,
                    delay: i * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ backgroundColor: item.color }}
                  className="h-full w-full origin-left will-change-transform"
                />
              </div>
              <p className="text-[11px] text-white/70 leading-snug">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.id === 'equity') {
    return (
      <div
        data-pitch-panel
        className="w-full border border-white/25 bg-black/50 p-4 sm:p-5 space-y-3.5 will-change-transform"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
          <div className="inline-flex border border-white/25 text-[10px] font-mono-tech">
            <button
              type="button"
              onClick={() => setEquityInstrument('priced')}
              aria-pressed={equityInstrument === 'priced'}
              className={`px-2.5 py-1 cursor-pointer transition-colors ${
                equityInstrument === 'priced'
                  ? 'bg-[#5BE7B2] text-[#0A0A0A] font-semibold'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Priced Equity
            </button>
            <button
              type="button"
              onClick={() => setEquityInstrument('safe')}
              aria-pressed={equityInstrument === 'safe'}
              className={`px-2.5 py-1 cursor-pointer transition-colors ${
                equityInstrument === 'safe'
                  ? 'bg-[#5BE7B2] text-[#0A0A0A] font-semibold'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Post-Money SAFE
            </button>
          </div>
          <span className="font-mono-tech text-[10px] uppercase px-2 py-0.5 border border-white/25 text-white/80">
            Proposed Terms
          </span>
        </div>

        {/* Cap Table Stacked Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-tech">
            <span className="text-[#EDE248]">Founder {deal.founderEquityPct.toFixed(1)}%</span>
            <span className="text-[#5BE7B2]">Investors {deal.investorEquityPct.toFixed(1)}%</span>
            <span className="text-[#7FB4FF]">ESOP {deal.optionPoolPct.toFixed(1)}%</span>
          </div>
          <div className="h-3 w-full bg-white/10 flex overflow-hidden">
            <div
              style={{ width: `${deal.founderEquityPct}%` }}
              className="h-full bg-[#EDE248] transition-all duration-300"
            />
            <div
              style={{ width: `${deal.investorEquityPct}%` }}
              className="h-full bg-[#5BE7B2] transition-all duration-300"
            />
            <div
              style={{ width: `${deal.optionPoolPct}%` }}
              className="h-full bg-[#7FB4FF] transition-all duration-300"
            />
          </div>
        </div>

        {/* Live Equity Metrics */}
        <div className="grid grid-cols-2 gap-2.5" data-testid="pitch-equity-metrics">
          <div className="border border-white/15 bg-white/[0.04] p-2.5">
            <p className="font-mono-tech text-[10px] uppercase text-white/60">
              {equityInstrument === 'safe' ? 'Post-Money Cap' : 'Post-Money Val.'}
            </p>
            <p className="font-mono-tech text-xl sm:text-2xl font-bold tabular-nums text-[#5BE7B2] mt-0.5">
              {formatUsdCompact(deal.postMoneyValuationUsd)}
            </p>
          </div>
          <div className="border border-white/15 bg-white/[0.04] p-2.5">
            <p className="font-mono-tech text-[10px] uppercase text-white/60">Round Equity</p>
            <p className="font-mono-tech text-xl sm:text-2xl font-bold tabular-nums text-white mt-0.5">
              {deal.investorEquityPct.toFixed(1)}%
            </p>
          </div>
          <div className="border border-white/15 bg-white/[0.04] p-2.5">
            <p className="font-mono-tech text-[10px] uppercase text-white/60">
              {formatUsdCompact(deal.checkSizeUsd)} Ticket Stake
            </p>
            <p className="font-mono-tech text-lg font-bold tabular-nums text-[#EDE248] mt-0.5">
              {deal.checkEquityPct.toFixed(2)}%
            </p>
          </div>
          <div className="border border-white/15 bg-white/[0.04] p-2.5">
            <p className="font-mono-tech text-[10px] uppercase text-white/60">
              Est. Payout @ {deal.impliedMoic}x
            </p>
            <p className="font-mono-tech text-lg font-bold tabular-nums text-[#7FB4FF] mt-0.5">
              {formatUsdCompact(deal.impliedCheckExitUsd)}
            </p>
          </div>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-mono-tech">
              <span className="text-white/80">Raise Target</span>
              <span className="text-[#5BE7B2] tabular-nums font-semibold">
                {formatUsdCompact(raiseAmountUsd)}
              </span>
            </div>
            <input
              type="range"
              aria-label="Equity Raise Target"
              data-testid="pitch-slider-raise"
              min={50000}
              max={1000000}
              step={25000}
              value={raiseAmountUsd}
              onChange={(e) => setRaiseAmountUsd(Number(e.target.value))}
              className="w-full accent-[#5BE7B2] cursor-pointer"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-mono-tech">
              <span className="text-white/80">Pre-Money</span>
              <span className="text-[#5BE7B2] tabular-nums font-semibold">
                {formatUsdCompact(preMoneyValuationUsd)}
              </span>
            </div>
            <input
              type="range"
              aria-label="Pre-Money Valuation"
              data-testid="pitch-slider-premoney"
              min={500000}
              max={10000000}
              step={250000}
              value={preMoneyValuationUsd}
              onChange={(e) => setPreMoneyValuationUsd(Number(e.target.value))}
              className="w-full accent-[#5BE7B2] cursor-pointer"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-mono-tech">
              <span className="text-white/80">ESOP Pool</span>
              <span className="text-[#7FB4FF] tabular-nums font-semibold">{optionPoolPct}%</span>
            </div>
            <input
              type="range"
              aria-label="Employee Option Pool Percentage"
              min={0}
              max={20}
              step={1}
              value={optionPoolPct}
              onChange={(e) => setOptionPoolPct(Number(e.target.value))}
              className="w-full accent-[#7FB4FF] cursor-pointer"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-mono-tech">
              <span className="text-white/80">Exit Multiple</span>
              <span className="text-[#EDE248] tabular-nums font-semibold">
                {exitMultiple}x ({formatUsdCompact(deal.exitValuationUsd)})
              </span>
            </div>
            <input
              type="range"
              aria-label="Illustrative Exit Multiple"
              min={2}
              max={15}
              step={1}
              value={exitMultiple}
              onChange={(e) => setExitMultiple(Number(e.target.value))}
              className="w-full accent-[#EDE248] cursor-pointer"
            />
          </label>
        </div>

        {/* 3 Investor Check Tiers */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          {EQUITY_TIERS.map((tier) => {
            const sel = tier.id === activeTierId;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setActiveTierId(tier.id);
                  if (beatOn) promoAudio.playTick(560);
                }}
                aria-pressed={sel}
                className={`text-left border p-2 cursor-pointer transition-colors ${
                  sel
                    ? 'border-[#5BE7B2] bg-[#5BE7B2]/15 text-white'
                    : 'border-white/20 bg-white/[0.03] text-white/75 hover:border-white/50'
                }`}
              >
                <p className="font-mono-tech text-[10px] font-semibold leading-tight">{tier.label}</p>
                <p className="font-mono-tech text-[10px] text-[#5BE7B2] mt-0.5">{tier.checkDisplay}</p>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-white/70 leading-snug">
          <strong className="text-white">{activeTier.role}:</strong> {activeTier.rights.join(' · ')}.
          Illustrative modeling only — not a public securities offering.
        </p>
      </div>
    );
  }

  if (slide.id === 'ask') {
    return (
      <div
        data-pitch-panel
        style={{ borderColor: slide.accent }}
        className="w-full border bg-black/55 p-6 space-y-4 text-white will-change-transform"
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <span className="font-mono-tech text-lg font-bold" style={{ color: slide.accent }}>
            SCHOLAR OS
          </span>
          <span className="font-mono-tech text-[10px] uppercase text-white/65">
            Founder Direct
          </span>
        </div>
        <div className="space-y-1">
          <p className="text-[11px] font-mono-tech text-white/60 uppercase">Founder &amp; Architect</p>
          <p className="text-xl font-semibold text-white">{FOUNDER_NAME}</p>
        </div>
        <div className="space-y-1">
          <p className="text-[11px] font-mono-tech text-white/60 uppercase">Direct WhatsApp</p>
          <p className="font-mono-tech text-sm sm:text-base font-semibold" style={{ color: slide.accent }}>
            {FOUNDER_WHATSAPP_DISPLAY}
          </p>
        </div>
        <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
          Book a live walkthrough of the working MVP with the Bazaar team, discuss pre-seed
          terms, or kick off our first 5 pilot schools across Pakistan.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <a
            href={FOUNDER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{ backgroundColor: slide.accent, color: slide.surface }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <span>Message on WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (slide.metrics && slide.metrics.length > 0) {
    return (
      <div
        data-pitch-panel
        className={`w-full border p-5 grid grid-cols-2 gap-4 will-change-transform ${
          isLight ? 'border-[#0A0A0A] bg-white/80' : 'border-white/25 bg-black/40'
        }`}
      >
        {slide.metrics.map((m, i) => (
          <div
            key={m.label}
            data-pitch-tile={i}
            className={`p-3.5 border will-change-transform ${
              isLight ? 'border-[#0A0A0A]/25 bg-white' : 'border-white/15 bg-white/[0.04]'
            }`}
          >
            <p
              className="font-mono-tech text-3xl sm:text-[2.15rem] font-bold tabular-nums leading-none"
              style={{ color: slide.accentText }}
            >
              {m.value}
            </p>
            <p className="text-xs sm:text-sm font-semibold mt-2">{m.label}</p>
            {m.note && (
              <p className={`text-[11px] mt-0.5 leading-snug ${isLight ? 'text-[#0A0A0A]/65' : 'text-white/60'}`}>
                {m.note}
              </p>
            )}
          </div>
        ))}
      </div>
    );
  }

  // Schematic stack card for problem / product / moat
  const rows =
    slide.id === 'problem'
      ? [
          { num: '01', title: '4× Unaffordable Pricing', note: '$20/mo US cloud AI prices out local students' },
          { num: '02', title: 'Load-Shedding & Weak 4G', note: 'Cloud-only apps stall right before exams' },
          { num: '03', title: 'Fragmented Past Papers', note: 'PDFs buried in WhatsApp & spam websites' },
          { num: '04', title: 'Unaligned Chatbots', note: 'Generic answers ignore board marking schemes' },
        ]
      : slide.id === 'product'
      ? [
          { num: '01', title: 'Past Papers Hub', note: 'CAIE O/A Level, 29 BISE/FBISE boards & VU' },
          { num: '02', title: 'Monitored LMS & Chat', note: 'Auto-filter, exam lock, polls, timetable & CSV grades' },
          { num: '03', title: 'Books & Stationery Market', note: 'Safe campus buy/sell/swap with teacher approval' },
          { num: '04', title: 'Hybrid AI + Desktop IDE', note: 'Cloud + WebGPU AI & 33-lang VS Code Web IDE' },
        ]
      : [
          { num: '01', title: 'Board-Tuned Scholar AI', note: 'Lite, Pro & Max grounded in real mark schemes' },
          { num: '02', title: 'Campus Chat & Market', note: 'Daily student habit & organic word-of-mouth' },
          { num: '03', title: 'Teacher LMS Lock-In', note: 'Attendance, XP leaderboard, resources & reports' },
          { num: '04', title: '1-Device License Lock', note: 'Prevents key sharing & protects unit ARPU' },
        ];

  return (
    <div
      data-pitch-panel
      className={`w-full border p-5 space-y-2.5 will-change-transform ${
        isLight ? 'border-[#0A0A0A] bg-white/85' : 'border-white/25 bg-black/40'
      }`}
    >
      <p
        className="font-mono-tech text-[11px] font-semibold pb-1.5 border-b border-current/15"
        style={{ color: slide.accentText }}
      >
        {slide.id === 'problem'
          ? 'PAKISTAN STUDENT PAIN POINTS'
          : slide.id === 'product'
          ? 'SHIPPED IN MVP TODAY'
          : 'COMPOUNDING RETENTION LAYERS'}
      </p>
      {rows.map((r, i) => (
        <div
          key={r.num}
          data-pitch-tile={i}
          className={`flex items-start gap-3 p-3 border will-change-transform ${
            isLight ? 'border-[#0A0A0A]/25 bg-white' : 'border-white/15 bg-white/[0.04]'
          }`}
        >
          <span
            className="font-mono-tech text-xs font-bold shrink-0 mt-0.5"
            style={{ color: slide.accentText }}
          >
            {r.num}
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold leading-tight">{r.title}</p>
            <p className={`text-[11px] mt-0.5 leading-snug ${isLight ? 'text-[#0A0A0A]/70' : 'text-white/65'}`}>
              {r.note}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PitchDeckSection() {
  const { motionOn } = useLandingMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const deckWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const eqRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [slideIdx, setSlideIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lightboxShot, setLightboxShot] = useState<PitchSlideScreenshot | null>(null);
  const [beatOn, setBeatOn] = useState(false);
  const [beatStyle, setBeatStyle] = useState<BeatStyleId>('ambient-pulse');
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceId, setVoiceId] = useState<PromoVoiceId>('Aoede');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [inView, setInView] = useState(false);

  // Interactive Profit model state (Slide 05)
  const [activeStudents, setActiveStudents] = useState(5000);
  const [grossMarginPct, setGrossMarginPct] = useState(82);
  const [schoolContracts, setSchoolContracts] = useState(4);

  // Interactive Rust OS phase state (Slide 07)
  const [activePhaseIdx, setActivePhaseIdx] = useState(0);

  // Interactive Equity / Cap Table state (Slide 09)
  const [raiseAmountUsd, setRaiseAmountUsd] = useState(250_000);
  const [preMoneyValuationUsd, setPreMoneyValuationUsd] = useState(2_000_000);
  const [optionPoolPct, setOptionPoolPct] = useState(10);
  const [exitMultiple, setExitMultiple] = useState(5);
  const [equityInstrument, setEquityInstrument] = useState<'priced' | 'safe'>('safe');
  const [activeTierId, setActiveTierId] = useState<EquityTier['id']>('lead');

  // Export state
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const slide = PITCH_SLIDES[slideIdx];
  const elapsedBeforeSlide = PITCH_SLIDES.slice(0, slideIdx).reduce(
    (sum, s) => sum + s.durationMs,
    0,
  );

  // Track viewport visibility
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => setInView(entries.some((e) => e.isIntersecting)),
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Sync fullscreen escape from browser
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Audio owner listener for GPU equalizer
  useEffect(() => {
    if (beatOn && (playing || isFullscreen || inView)) {
      promoAudio.setBeatListener((step) => {
        eqRefs.current.forEach((bar, i) => {
          if (!bar || !motionOn) return;
          const base = EQUALIZER_BARS[i % EQUALIZER_BARS.length];
          const factor = ((step + i) % 3 === 0 ? 1 : (step + i) % 3 === 1 ? 0.45 : 0.78) * base;
          bar.style.transform = `scaleY(${factor.toFixed(2)})`;
        });
      }, AUDIO_OWNER);
    }
    return () => {
      promoAudio.setBeatListener(null, AUDIO_OWNER);
    };
  }, [motionOn, beatOn, playing, isFullscreen, inView]);

  useEffect(() => {
    promoAudio.setStyle(beatStyle, AUDIO_OWNER);
  }, [beatStyle]);

  useEffect(() => {
    promoAudio.setBeatEnabled(beatOn && (inView || isFullscreen), AUDIO_OWNER);
  }, [beatOn, inView, isFullscreen]);

  useEffect(() => {
    return () => {
      promoAudio.releaseOwner(AUDIO_OWNER);
    };
  }, []);

  // AI Voiceover (Gemini TTS with browser SpeechSynthesis fallback)
  const speakSlide = useCallback(async (idx: number, selectedVoice: PromoVoiceId) => {
    const target = PITCH_SLIDES[idx];
    if (!target) return;
    const cacheKey = `pitch::${selectedVoice}::${target.voiceover}`;
    setVoiceNote(null);

    const cached = promoAudio.getCachedVoiceBuffer(cacheKey);
    if (cached) {
      promoAudio.playVoiceBuffer(cached, undefined, AUDIO_OWNER);
      return;
    }

    try {
      const res = await fetch('/api/promo/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId: `pitch-${target.id}`,
          text: target.voiceover,
          voice: selectedVoice,
        }),
      });
      if (!res.ok) throw new Error('Fallback to browser voice');
      const data = (await res.json()) as { audioBase64?: string };
      if (data.audioBase64) {
        const decoded = await promoAudio.decodeVoiceBuffer(cacheKey, data.audioBase64);
        if (decoded) {
          promoAudio.playVoiceBuffer(decoded, undefined, AUDIO_OWNER);
          return;
        }
      }
      throw new Error('Empty audio payload');
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        promoAudio.claim(AUDIO_OWNER);
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(target.voiceover);
        utter.rate = 1.0;
        promoAudio.setDucking(true);
        utter.onend = () => promoAudio.setDucking(false);
        utter.onerror = () => promoAudio.setDucking(false);
        window.speechSynthesis.speak(utter);
        setVoiceNote('Using browser voice fallback (Gemini TTS unavailable).');
      }
    }
  }, []);

  useEffect(() => {
    if (!voiceOn || (!inView && !isFullscreen)) {
      promoAudio.stopVoice(AUDIO_OWNER);
      return;
    }
    void speakSlide(slideIdx, voiceId);
  }, [voiceOn, inView, isFullscreen, slideIdx, voiceId, speakSlide]);

  // GPU-only GSAP motion graphics (strictly guarded to prevent console warnings)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const ctx = gsap.context(() => {
      const texts = stage.querySelectorAll('[data-pitch-text]');
      const panels = stage.querySelectorAll('[data-pitch-panel]');
      const tiles = stage.querySelectorAll('[data-pitch-tile]');
      const fills = stage.querySelectorAll<HTMLElement>('[data-pitch-fill]');
      const dots = stage.querySelectorAll('[data-pitch-particle]');
      const sheen = stage.querySelector('[data-pitch-sheen]');
      const aura = stage.querySelector('[data-pitch-aura]');

      if (!motionOn) {
        const all = [...texts, ...panels, ...tiles, ...fills, ...dots];
        if (all.length > 0) gsap.set(all, { clearProps: 'all' });
        return;
      }

      if (tiles.length > 0) {
        gsap.fromTo(
          tiles,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.4, stagger: 0.045, ease: 'power2.out', force3D: true },
        );
      }
      fills.forEach((node) => {
        const target = Number(node.dataset.pitchFill || '1');
        gsap.fromTo(
          node,
          { scaleX: 0.04 },
          { scaleX: target, duration: 1.05, ease: 'power2.out', force3D: true },
        );
      });
      if (dots.length > 0) {
        dots.forEach((dot, i) => {
          gsap.fromTo(
            dot,
            { y: 0, x: 0, opacity: 0.25 },
            {
              y: -16 - (i % 3) * 10,
              x: (i % 2 === 0 ? 1 : -1) * (8 + (i % 4) * 4),
              opacity: 0.65,
              duration: 3 + (i % 4) * 0.55,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
              force3D: true,
            },
          );
        });
      }
      if (sheen) {
        gsap.fromTo(
          sheen,
          { xPercent: -120 },
          { xPercent: 220, duration: 4.5, repeat: -1, repeatDelay: 1.6, ease: 'power1.inOut', force3D: true },
        );
      }
      if (aura) {
        gsap.fromTo(
          aura,
          { scale: 0.92, opacity: 0.14 },
          { scale: 1.12, opacity: 0.28, duration: 2.6, repeat: -1, yoyo: true, ease: 'sine.inOut', force3D: true },
        );
      }

      const bar = progressBarRef.current;
      if (bar) {
        gsap.killTweensOf(bar);
        if (playing && (inView || isFullscreen)) {
          gsap.fromTo(
            bar,
            { scaleX: 0 },
            { scaleX: 1, duration: slide.durationMs / 1000, ease: 'none', force3D: true },
          );
        } else {
          gsap.set(bar, { scaleX: (slideIdx + 1) / PITCH_SLIDES.length });
        }
      }
    }, stage);

    return () => ctx.revert();
  }, [slideIdx, motionOn, playing, inView, isFullscreen, slide.durationMs]);

  // Auto-advance timer when presenting
  useEffect(() => {
    if (!playing || (!inView && !isFullscreen)) return;
    const timer = window.setTimeout(() => {
      setSlideIdx((prev) => (prev + 1) % PITCH_SLIDES.length);
    }, slide.durationMs);
    return () => window.clearTimeout(timer);
  }, [slideIdx, playing, inView, isFullscreen, slide.durationMs]);

  const goPrev = useCallback(() => {
    setSlideIdx((prev) => (prev - 1 + PITCH_SLIDES.length) % PITCH_SLIDES.length);
    if (beatOn) promoAudio.playTick(480);
  }, [beatOn]);

  const goNext = useCallback(() => {
    setSlideIdx((prev) => (prev + 1) % PITCH_SLIDES.length);
    if (beatOn) promoAudio.playTick(640);
  }, [beatOn]);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      const el = deckWrapperRef.current;
      if (next && el?.requestFullscreen) {
        void el.requestFullscreen().catch(() => {
          // Graceful CSS fixed-overlay fallback works inside sandboxed iframes
        });
      } else if (!next && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {
          // ignore
        });
      }
      return next;
    });
  }, []);

  // Presenter keyboard shortcuts in fullscreen (or when focus is inside the deck)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const inside = isFullscreen || (target && deckWrapperRef.current?.contains(target));
      if (!inside) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'Escape' && isFullscreen) {
        e.preventDefault();
        setIsFullscreen(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, goNext, goPrev, toggleFullscreen]);

  const activeTierObj = EQUITY_TIERS.find((t) => t.id === activeTierId) ?? EQUITY_TIERS[1];

  const handleDownloadMp4 = useCallback(async () => {
    if (exportProgress && exportProgress.phase !== 'done') return;
    setExportError(null);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      const { blob, filename } = await exportPitchDeckMp4({
        beatStyle,
        voice: voiceId,
        activeStudents,
        grossMarginPct,
        schoolContracts,
        raiseAmountUsd,
        preMoneyValuationUsd,
        optionPoolPct,
        exitMultiple,
        checkSizeUsd: activeTierObj.checkSizeUsd,
        equityInstrument,
        signal: controller.signal,
        onProgress: (p) => setExportProgress(p),
      });
      triggerBlobDownload(blob, filename);
      window.setTimeout(() => setExportProgress(null), 3500);
    } catch (err) {
      if (!controller.signal.aborted) {
        setExportError(err instanceof Error ? err.message : 'Pitch MP4 export failed.');
      }
      setExportProgress(null);
    } finally {
      exportAbortRef.current = null;
    }
  }, [
    beatStyle,
    voiceId,
    activeStudents,
    grossMarginPct,
    schoolContracts,
    raiseAmountUsd,
    preMoneyValuationUsd,
    optionPoolPct,
    exitMultiple,
    activeTierObj.checkSizeUsd,
    equityInstrument,
    exportProgress,
  ]);

  const handleDownloadPrintableDeck = useCallback(() => {
    const html = buildPrintableDeckHtml(
      {
        activeStudents,
        grossMarginPct,
        schoolContracts,
      },
      {
        raiseAmountUsd,
        preMoneyValuationUsd,
        optionPoolPct,
        exitMultiple,
        checkSizeUsd: activeTierObj.checkSizeUsd,
        equityInstrument,
      },
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, 'scholar-os-bazaar-pitch-deck.html');
  }, [
    activeStudents,
    grossMarginPct,
    schoolContracts,
    raiseAmountUsd,
    preMoneyValuationUsd,
    optionPoolPct,
    exitMultiple,
    activeTierObj.checkSizeUsd,
    equityInstrument,
  ]);

  return (
    <section
      id="pitch-deck"
      ref={sectionRef}
      data-surface="paper"
      data-pager="03 Pitch Deck"
      className="bg-[var(--paper)] text-[var(--ink)] sec-pad border-b border-[var(--ink)] scroll-mt-16"
    >
      <div className="swiss-container space-y-8">
        {/* Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[var(--ink)]">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
              PRE-SEED DECK · BAZAAR PRESENTATION (ADMIN ONLY)
            </p>
            <h2 className="t-h2 font-semibold text-balance">
              Focused Pakistan-first pitch deck &amp; Full HD video export.
            </h2>
          </div>
          <p className="t-small text-[var(--ink)]/75 max-w-md">
            10 razor-sharp slides built for Bazaar — live unit economics, cap table modeling,
            18-month execution roadmap, neural voiceover synced to every slide, and 1080p MP4 /
            printable PDF export.
          </p>
        </div>

        {/* Deck Wrapper (expands cleanly in Fullscreen Presenter Mode) */}
        <div
          ref={deckWrapperRef}
          tabIndex={0}
          className={`border border-[var(--ink)] overflow-hidden focus:outline-none ${
            isFullscreen
              ? 'fixed inset-0 z-[120] flex flex-col justify-between bg-[#0A0A0A] border-0'
              : 'relative bg-[var(--paper)]'
          }`}
        >
          {/* Main Stage */}
          <div
            ref={stageRef}
            style={{ backgroundColor: slide.surface, color: slide.ink }}
            className={`relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-6 items-center px-6 py-9 sm:px-10 sm:py-11 transition-colors duration-300 ${
              isFullscreen ? 'flex-1 min-h-0 overflow-y-auto' : 'min-h-[470px]'
            }`}
          >
            {/* Three.js Wireframe Orbital Centerpiece */}
            <ThreeAmbientOrbital
              accent={slide.accent}
              active={inView || isFullscreen}
              isLight={slide.ink === '#0A0A0A'}
            />
            {/* Ambient radial aura */}
            <div
              data-pitch-aura
              aria-hidden="true"
              style={{ backgroundColor: slide.accent }}
              className="pointer-events-none absolute -right-28 -top-24 w-96 h-96 rounded-full blur-3xl opacity-20 will-change-transform"
            />
            {/* Light sheen sweep */}
            <div
              data-pitch-sheen
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent skew-x-[-18deg] will-change-transform"
            />
            {/* Floating GPU particles */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {PARTICLE_POSITIONS.map((pos, i) => (
                <span
                  key={i}
                  data-pitch-particle={i}
                  style={{
                    left: pos.l,
                    top: pos.t,
                    backgroundColor: i % 2 === 0 ? slide.accent : slide.ink,
                  }}
                  className="absolute w-1.5 h-1.5 rounded-full opacity-30 will-change-transform"
                />
              ))}
            </div>
            {/* HUD Corner Brackets */}
            <span
              aria-hidden="true"
              style={{ borderColor: slide.accent }}
              className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 opacity-75"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: slide.accent }}
              className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 opacity-75"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: slide.accent }}
              className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 opacity-75"
            />
            <span
              aria-hidden="true"
              style={{ borderColor: slide.accent }}
              className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 opacity-75"
            />

            {/* Left Narrative Column (Framer Motion AnimatePresence) */}
            <div className="relative z-10 lg:col-span-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`text-${slide.id}`}
                  initial={motionOn ? { opacity: 0, y: 14 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={motionOn ? { opacity: 0, y: -8, transition: { duration: 0.12 } } : undefined}
                  transition={{ duration: motionOn ? 0.24 : 0, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4"
                >
                  <div
                    data-pitch-text
                    className="flex flex-wrap items-center gap-2 text-xs font-mono-tech font-semibold"
                  >
                    <span style={{ color: slide.accentText }}>
                      {slide.index} / {String(PITCH_SLIDES.length).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true" className="opacity-40">·</span>
                    <span className="opacity-85">{slide.kicker}</span>
                    <span aria-hidden="true" className="opacity-40">·</span>
                    <span className="tabular-nums opacity-70">
                      {formatMMSS(elapsedBeforeSlide)} / {formatMMSS(PITCH_TOTAL_DURATION_MS)}
                    </span>
                  </div>

                  <h3
                    data-pitch-text
                    className={`font-semibold tracking-tight leading-[1.07] text-balance ${
                      isFullscreen ? 'text-4xl sm:text-5xl lg:text-[3.3rem]' : 'text-3xl sm:text-4xl lg:text-[2.55rem]'
                    }`}
                  >
                    {slide.headline}
                  </h3>

                  <p
                    data-pitch-text
                    className="text-sm sm:text-base max-w-xl leading-relaxed opacity-85"
                  >
                    {slide.subline}
                  </p>

                  {slide.bullets && slide.bullets.length > 0 && (
                    <ul data-pitch-text className="space-y-2 pt-1 text-xs sm:text-sm opacity-90 max-w-xl">
                      {slide.bullets.map((b) => (
                        <li key={b} className="flex gap-2.5 leading-snug">
                          <span style={{ color: slide.accentText }} aria-hidden="true" className="font-bold shrink-0">
                            ▸
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Live italic voiceover caption */}
                  <p
                    data-pitch-text
                    className="text-xs italic opacity-65 max-w-xl border-t border-current/15 pt-2.5"
                  >
                    “{slide.voiceover}”
                  </p>

                  <div data-pitch-text className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBeatOn((b) => !b)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-current/40 cursor-pointer hover:border-current transition-colors"
                    >
                      {beatOn ? <Music className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      <span>{beatOn ? 'Beat On' : 'Play Beat'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceOn((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-current/40 cursor-pointer hover:border-current transition-colors"
                    >
                      {voiceOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{voiceOn ? 'Voice On' : 'AI Voiceover'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-current/40 cursor-pointer hover:border-current transition-colors"
                    >
                      {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      <span>{isFullscreen ? 'Exit Fullscreen' : 'Present Fullscreen'}</span>
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Right Interactive Visual Panel (Framer Motion spring glide) */}
            <div className="relative z-10 lg:col-span-6 flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`panel-${slide.id}`}
                  initial={motionOn ? { opacity: 0, scale: 0.97, y: 12 } : false}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={motionOn ? { opacity: 0, scale: 0.98, y: -6, transition: { duration: 0.12 } } : undefined}
                  transition={{ duration: motionOn ? 0.24 : 0, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full"
                >
                  <div className="space-y-3">
                    {slide.screenshot && (
                      <button
                        type="button"
                        onClick={() => setLightboxShot(slide.screenshot!)}
                        className="group relative block w-full overflow-hidden rounded-xl border border-current/25 bg-[#050810] text-left shadow-xl transition-transform hover:scale-[1.01] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#0B1120] border-b border-white/10">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#FF5F57]" />
                            <span className="w-2 h-2 rounded-full bg-[#FEBC2E]" />
                            <span className="w-2 h-2 rounded-full bg-[#28C840]" />
                            <span className="ml-2 font-mono-tech text-[10px] text-white/75 truncate">
                              LIVE CAPTURE · {slide.screenshot.label}
                            </span>
                          </div>
                          <span className="font-mono-tech text-[10px] text-white/60 group-hover:text-white shrink-0">
                            Zoom ⤢
                          </span>
                        </div>
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#050810]">
                          <img
                            src={slide.screenshot.src}
                            alt={slide.screenshot.caption}
                            className="h-full w-full object-cover object-top"
                            loading="lazy"
                          />
                          {slide.secondaryScreenshot && (
                            <div className="absolute right-3 bottom-3 w-[22%] min-w-[74px] max-w-[116px] overflow-hidden rounded-xl border-2 border-white/80 bg-[#050810] shadow-2xl">
                              <img
                                src={slide.secondaryScreenshot.src}
                                alt={slide.secondaryScreenshot.label}
                                className="w-full h-auto block"
                                loading="lazy"
                              />
                            </div>
                          )}
                        </div>
                      </button>
                    )}

                    <SlideRightPanel
                      slide={slide}
                      activeStudents={activeStudents}
                      setActiveStudents={setActiveStudents}
                      grossMarginPct={grossMarginPct}
                      setGrossMarginPct={setGrossMarginPct}
                      schoolContracts={schoolContracts}
                      setSchoolContracts={setSchoolContracts}
                      activePhaseIdx={activePhaseIdx}
                      setActivePhaseIdx={setActivePhaseIdx}
                      raiseAmountUsd={raiseAmountUsd}
                      setRaiseAmountUsd={setRaiseAmountUsd}
                      preMoneyValuationUsd={preMoneyValuationUsd}
                      setPreMoneyValuationUsd={setPreMoneyValuationUsd}
                      optionPoolPct={optionPoolPct}
                      setOptionPoolPct={setOptionPoolPct}
                      exitMultiple={exitMultiple}
                      setExitMultiple={setExitMultiple}
                      equityInstrument={equityInstrument}
                      setEquityInstrument={setEquityInstrument}
                      activeTierId={activeTierId}
                      setActiveTierId={setActiveTierId}
                      beatOn={beatOn}
                    />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Progress Line */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-current/15 overflow-hidden">
              <div
                ref={progressBarRef}
                style={{ backgroundColor: slide.accent }}
                className="h-full w-full origin-left will-change-transform"
              />
            </div>
          </div>

          {/* Controls Bar */}
          <div className="bg-[var(--paper)] text-[var(--ink)] border-t border-[var(--ink)] flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="px-2.5 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause presentation' : 'Play presentation'}
                className="px-3 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1.5 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Present'}</span>
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="px-2.5 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideIdx(0);
                  setPlaying(true);
                }}
                aria-label="Replay pitch deck"
                className="px-2.5 py-1.5 text-xs font-mono-tech font-semibold inline-flex items-center gap-1 border border-[var(--ink)] hover:bg-[var(--sodium)]/40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Replay</span>
              </button>

              <select
                aria-label="Pitch deck beat flow"
                value={beatStyle}
                onChange={(e) => setBeatStyle(e.target.value as BeatStyleId)}
                className="px-2 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] cursor-pointer"
              >
                {BEAT_STYLES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pitch deck voiceover narrator"
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value as PromoVoiceId)}
                className="px-2 py-1.5 text-xs font-mono-tech border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] cursor-pointer"
              >
                {PROMO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voice: {v.label}
                  </option>
                ))}
              </select>

              <div className="px-1.5 hidden sm:flex items-end gap-[3px] h-6" aria-hidden="true">
                {EQUALIZER_BARS.map((h, i) => (
                  <span
                    key={i}
                    ref={(el) => {
                      eqRefs.current[i] = el;
                    }}
                    style={{
                      transform: `scaleY(${beatOn ? h : 0.2})`,
                      backgroundColor: beatOn ? '#D9531E' : '#0A0A0A',
                    }}
                    className="w-[3px] h-4 origin-bottom transition-transform duration-150 ease-out will-change-transform"
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPrintableDeck}
                className="px-3 py-1.5 text-xs font-mono-tech font-semibold border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--sodium)]/40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Print / PDF Deck</span>
              </button>

              {exportProgress && exportProgress.phase !== 'done' ? (
                <>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-2 bg-[var(--ink)]/15 overflow-hidden">
                      <div
                        style={{ transform: `scaleX(${Math.max(0.04, exportProgress.percent / 100)})` }}
                        className="h-full w-full origin-left bg-[var(--rust-text)] transition-transform duration-200"
                      />
                    </div>
                    <span className="text-xs font-mono-tech tabular-nums text-[var(--rust-text)] font-semibold">
                      {exportProgress.percent}%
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
                <>
                  <a
                    href="/assets/scholar-os-bazaar-pitch.mp4"
                    download="scholar-os-bazaar-pitch-1080p.mp4"
                    className="px-3.5 py-1.5 text-xs font-mono-tech font-semibold bg-[var(--ink)] text-[var(--sodium)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Instant MP4 (1080p)</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDownloadMp4()}
                    title="Re-render video in your browser with your current custom slider numbers"
                    className="px-2.5 py-1.5 text-[11px] font-mono-tech border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--sodium)]/40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Custom Render</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 10-Slide Chapter Strip with Framer Motion layoutId active indicator */}
          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 border-t border-[var(--ink)] text-[11px] font-mono-tech bg-[var(--paper)]">
            {PITCH_SLIDES.map((item, idx) => {
              const isActive = slideIdx === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`pitch-tab-${item.id}`}
                  onClick={() => {
                    setSlideIdx(idx);
                    if (beatOn) promoAudio.playTick(500 + idx * 38);
                  }}
                  aria-pressed={isActive}
                  className={`relative px-2 py-2.5 text-center truncate cursor-pointer transition-colors border-b lg:border-b-0 border-r border-[var(--ink)] last:border-r-0 ${
                    isActive
                      ? 'text-[var(--sodium)] font-semibold'
                      : 'hover:bg-[var(--sodium)]/35 text-[var(--ink)]/80'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="pitch-chapter-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 bg-[var(--ink)]"
                    />
                  )}
                  <span className="relative z-10">
                    {item.index}. {item.tabLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Attribution / Shortcut / Status Footer */}
          <div className="bg-[var(--paper)] border-t border-[var(--ink)] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-[var(--ink)]/75">
            <span>
              Keys: ← / → navigate · Space play/pause · F fullscreen
            </span>
            {(exportError || voiceNote) && (
              <span className="text-[var(--rust-text)]">{exportError || voiceNote}</span>
            )}
          </div>
        </div>

        {/* Real Screenshots Captured Directly From the Live Scholar OS */}
        <div className="mt-8 border-2 border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
            <div>
              <p className="font-mono-tech text-[10px] tracking-[0.14em] text-[var(--sodium)] uppercase">
                Proof · Zero Mockups
              </p>
              <h4 className="text-sm sm:text-base font-semibold">
                Real screenshots captured straight from the running Scholar OS
              </h4>
            </div>
            <span className="font-mono-tech text-[11px] opacity-80">
              {REAL_OS_SCREENSHOTS.length} live captures · click to inspect
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-0 divide-y sm:divide-y-0 sm:gap-px bg-[var(--ink)]">
            {REAL_OS_SCREENSHOTS.map((shot) => (
              <button
                key={shot.src}
                type="button"
                onClick={() => setLightboxShot(shot)}
                className="group bg-[var(--paper)] p-3 text-left flex flex-col gap-2 hover:bg-[var(--sodium)]/25 transition-colors cursor-pointer"
              >
                <div className="relative w-full aspect-[16/10] overflow-hidden border border-[var(--ink)]/30 bg-[#050810]">
                  <img
                    src={shot.src}
                    alt={shot.label}
                    className={`w-full h-full transition-transform duration-300 group-hover:scale-[1.03] ${
                      shot.kind === 'mobile' ? 'object-contain bg-[#090F1D]' : 'object-cover object-top'
                    }`}
                    loading="lazy"
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold flex items-center justify-between gap-1">
                    <span>{shot.label}</span>
                    <span className="font-mono-tech text-[10px] opacity-55">
                      {shot.kind === 'mobile' ? 'PWA' : 'OS'}
                    </span>
                  </p>
                  <p className="text-[11px] leading-snug text-[var(--ink)]/70 mt-0.5 line-clamp-2">
                    {shot.caption}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox for Real OS Screenshots */}
      {lightboxShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxShot.label}
          onClick={() => setLightboxShot(null)}
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl border-2 border-white/25 bg-[#070B12] text-white overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/15">
              <div className="min-w-0">
                <p className="font-mono-tech text-[10px] text-[var(--sodium)] uppercase">
                  Live Scholar OS Capture · {lightboxShot.kind === 'mobile' ? 'Mobile PWA' : 'Desktop OS'}
                </p>
                <p className="text-sm font-semibold truncate">{lightboxShot.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxShot(null)}
                aria-label="Close screenshot preview"
                className="p-1.5 border border-white/30 hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#050810] flex items-center justify-center max-h-[74vh] overflow-auto">
              <img
                src={lightboxShot.src}
                alt={lightboxShot.caption}
                className={lightboxShot.kind === 'mobile' ? 'max-h-[72vh] w-auto' : 'w-full h-auto'}
              />
            </div>
            <div className="px-4 py-2.5 border-t border-white/15 text-xs text-white/75">
              {lightboxShot.caption}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
