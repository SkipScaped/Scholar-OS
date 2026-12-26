import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  computeEquityDealModel,
  computeInvestorUnitEconomics,
  formatUsdCompact,
  FOUNDER_NAME,
  FOUNDER_WHATSAPP_DISPLAY,
  PITCH_SLIDES,
  RUST_OS_ROADMAP_PHASES,
  USE_OF_FUNDS,
  type PitchSlide,
} from '../components/landing/pitchDeckData';
import {
  BEAT_STYLES,
  createNoiseBuffer,
  decodeBase64ToArrayBuffer,
  scheduleBeatStep,
  type BeatStyleId,
  type PromoVoiceId,
} from './promoAudio';
import type { ExportProgress } from './promoVideoExporter';

export interface PitchEquityExportInput {
  raiseAmountUsd: number;
  preMoneyValuationUsd: number;
  optionPoolPct: number;
  exitMultiple: number;
  checkSizeUsd: number;
  equityInstrument: 'priced' | 'safe';
}

export interface PitchExportOptions {
  beatStyle: BeatStyleId;
  voice: PromoVoiceId;
  activeStudents: number;
  grossMarginPct: number;
  schoolContracts: number;
  raiseAmountUsd?: number;
  preMoneyValuationUsd?: number;
  optionPoolPct?: number;
  exitMultiple?: number;
  checkSizeUsd?: number;
  equityInstrument?: 'priced' | 'safe';
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}

// Logical 1080p keynote canvas (auto-scales smoothly if encoder falls back to 720p)
const DESIGN_W = 1920;
const DESIGN_H = 1080;
const SAMPLE_RATE = 44100;

const FONT_DISPLAY = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, monospace';

interface AmbientNode {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
}

const AMBIENT_NODES: AmbientNode[] = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 397) % 1920),
  y: ((i * 271) % 1080),
  r: 1.5 + (i % 4) * 1.2,
  vx: (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 3.5),
  vy: (i % 3 === 0 ? -1 : 1) * (5 + (i % 4) * 2.5),
  a: 0.14 + (i % 4) * 0.06,
}));

function easeOutExpo(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 8,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let curY = y;
  let count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      count += 1;
      if (count >= maxLines) {
        const clipped = line.length > 3 ? `${line.slice(0, -1)}…` : line;
        ctx.fillText(clipped, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawPitchFrame(
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  slide: PitchSlide,
  slideIdx: number,
  localSec: number,
  slideDurSec: number,
  globalSec: number,
  totalSec: number,
  beatBpm: number,
  econInput: { activeStudents: number; grossMarginPct: number; schoolContracts: number },
  equityInput: PitchEquityExportInput,
  audioLevel: number,
): void {
  ctx.save();
  ctx.scale(outW / DESIGN_W, outH / DESIGN_H);

  const enter = easeOutExpo(localSec / 0.7);
  const fadeOut =
    localSec > slideDurSec - 0.42 ? Math.max(0, (slideDurSec - localSec) / 0.42) : 1;
  const contentAlpha = Math.min(1, enter * 1.15) * fadeOut;
  const isLight = slide.ink === '#0A0A0A';
  const beatPhase = (globalSec * (beatBpm / 60)) % 1;
  const pulse = Math.pow(1 - beatPhase, 2.4);

  // 1. Rich background gradient
  const bg = ctx.createLinearGradient(0, 0, DESIGN_W, DESIGN_H);
  bg.addColorStop(0, slide.surface);
  bg.addColorStop(
    1,
    isLight
      ? '#EDE142'
      : hexToRgba(slide.accent, 0.14).replace(/rgba\((\d+),(\d+),(\d+),[^)]+\)/, (_, r, g, b) => {
          return `rgb(${Math.round(Number(r) * 0.16)},${Math.round(Number(g) * 0.16)},${Math.round(Number(b) * 0.2)})`;
        }),
  );
  ctx.fillStyle = slide.surface;
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

  // 2. Soft keynote ambient light orbs
  const orb1 = ctx.createRadialGradient(
    1440 + Math.sin(globalSec * 0.35) * 60,
    380 + Math.cos(globalSec * 0.28) * 40,
    40,
    1440,
    380,
    620 + pulse * 80,
  );
  orb1.addColorStop(0, isLight ? 'rgba(10,10,10,0.06)' : hexToRgba(slide.accent, 0.2));
  orb1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

  const orb2 = ctx.createRadialGradient(
    260 + Math.cos(globalSec * 0.22) * 50,
    840 + Math.sin(globalSec * 0.26) * 35,
    30,
    260,
    840,
    480,
  );
  orb2.addColorStop(0, isLight ? 'rgba(200,80,30,0.08)' : 'rgba(255,255,255,0.06)');
  orb2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

  // 3. Subtle architectural dot grid & ambient nodes
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.07)' : 'rgba(255,255,255,0.06)';
  const gridGap = 80;
  const shiftX = (globalSec * 6) % gridGap;
  for (let gx = -gridGap + shiftX; gx < DESIGN_W + gridGap; gx += gridGap) {
    for (let gy = 60; gy < DESIGN_H - 120; gy += gridGap) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const node of AMBIENT_NODES) {
    const nx = ((node.x + globalSec * node.vx) % DESIGN_W + DESIGN_W) % DESIGN_W;
    const ny = ((node.y + globalSec * node.vy) % DESIGN_H + DESIGN_H) % DESIGN_H;
    ctx.fillStyle = isLight
      ? `rgba(10,10,10,${node.a * 0.45})`
      : hexToRgba(slide.accent, node.a * 0.9);
    ctx.beginPath();
    ctx.arc(nx, ny, node.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Top Executive Header Bar
  const padX = 96;
  ctx.globalAlpha = 1;
  // Brand pill
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.08)' : 'rgba(255,255,255,0.08)';
  rr(ctx, padX, 46, 370, 44, 22);
  ctx.fill();
  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.16)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Brand dot
  ctx.fillStyle = slide.accent;
  ctx.beginPath();
  ctx.arc(padX + 24, 68, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = slide.ink;
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.fillText('SCHOLAR OS  ·  BAZAAR DECK', padX + 42, 74);

  // Slide Progress Pills (top right)
  const pillGap = 8;
  const pillW = 36;
  const totalPillsW = PITCH_SLIDES.length * pillW + (PITCH_SLIDES.length - 1) * pillGap;
  let px = DESIGN_W - padX - totalPillsW - 125;
  PITCH_SLIDES.forEach((_, idx) => {
    const isActive = idx === slideIdx;
    const isDone = idx < slideIdx;
    ctx.fillStyle = isLight ? 'rgba(10,10,10,0.16)' : 'rgba(255,255,255,0.16)';
    rr(ctx, px, 64, pillW, 7, 3.5);
    ctx.fill();
    if (isDone) {
      ctx.fillStyle = slide.accent;
      rr(ctx, px, 64, pillW, 7, 3.5);
      ctx.fill();
    } else if (isActive) {
      ctx.fillStyle = slide.accent;
      const frac = Math.max(0.12, Math.min(1, localSec / slideDurSec));
      rr(ctx, px, 64, pillW * frac, 7, 3.5);
      ctx.fill();
    }
    px += pillW + pillGap;
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = slide.accentText;
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText(
    `${slide.index} / ${String(PITCH_SLIDES.length).padStart(2, '0')}`,
    DESIGN_W - padX,
    74,
  );
  ctx.textAlign = 'left';

  // Hairline divider
  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.14)' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 114);
  ctx.lineTo(DESIGN_W - padX, 114);
  ctx.stroke();

  // 5. Left Column — Keynote Copy
  const yLift = (1 - enter) * 32;
  ctx.save();
  ctx.globalAlpha = contentAlpha;

  // Kicker badge
  ctx.font = `700 17px ${FONT_MONO}`;
  const kickerW = Math.min(820, ctx.measureText(slide.kicker).width + 32);
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.08)' : hexToRgba(slide.accent, 0.14);
  rr(ctx, padX, 168 + yLift, kickerW, 38, 8);
  ctx.fill();
  ctx.fillStyle = slide.accentText;
  ctx.fillText(slide.kicker, padX + 16, 193 + yLift);

  // Headline
  ctx.fillStyle = slide.ink;
  ctx.font = `800 62px ${FONT_DISPLAY}`;
  const afterH = wrapText(ctx, slide.headline, padX, 276 + yLift, 860, 72, 4);

  // Subline
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.8)' : 'rgba(255,255,255,0.8)';
  ctx.font = `400 26px ${FONT_DISPLAY}`;
  const afterSub = wrapText(ctx, slide.subline, padX, afterH + 22 + yLift, 820, 38, 4);

  // Bullets (staggered entrance)
  if (slide.bullets && slide.bullets.length > 0) {
    let by = Math.max(afterSub + 34, 580) + yLift;
    for (let i = 0; i < slide.bullets.length; i++) {
      const bEnter = easeOutCubic((localSec - 0.18 - i * 0.11) / 0.5);
      ctx.save();
      ctx.globalAlpha = contentAlpha * bEnter;
      const bx = padX + (1 - bEnter) * 18;
      // Check circle
      ctx.fillStyle = isLight ? 'rgba(10,10,10,0.1)' : hexToRgba(slide.accent, 0.18);
      ctx.beginPath();
      ctx.arc(bx + 14, by - 7, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = slide.accentText;
      ctx.font = `800 15px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', bx + 14, by - 2);
      ctx.textAlign = 'left';

      ctx.fillStyle = slide.ink;
      ctx.font = `500 22px ${FONT_DISPLAY}`;
      by = wrapText(ctx, slide.bullets[i], bx + 42, by, 780, 31, 2) + 18;
      ctx.restore();
    }
  }
  ctx.restore();

  // 6. Right Column — Frosted Keynote Visual Card
  const rx = 1020;
  const ry = 166 + (1 - enter) * 38;
  const rw = 804;
  const rh = 696;
  const panelScale = 0.985 + enter * 0.015;

  ctx.save();
  ctx.globalAlpha = contentAlpha;
  ctx.translate(rx + rw / 2, ry + rh / 2);
  ctx.scale(panelScale, panelScale);
  ctx.translate(-(rx + rw / 2), -(ry + rh / 2));

  // Soft shadow behind card
  ctx.shadowColor = isLight ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(12,16,26,0.78)';
  rr(ctx, rx, ry, rw, rh, 28);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.2)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  rr(ctx, rx, ry, rw, rh, 28);
  ctx.stroke();

  // Accent top hairline
  ctx.fillStyle = slide.accent;
  rr(ctx, rx + 36, ry, rw - 72, 4, 2);
  ctx.fill();

  const innerX = rx + 46;
  const innerW = rw - 92;

  if (slide.id === 'profit') {
    const econ = computeInvestorUnitEconomics(econInput);
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText('UNIT ECONOMICS · ILLUSTRATIVE RUN-RATE', innerX, ry + 56);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `500 18px ${FONT_DISPLAY}`;
    ctx.fillText(
      `${econInput.activeStudents.toLocaleString()} students ($5/mo) + ${econInput.schoolContracts} schools (250 seats @ $3/mo)`,
      innerX,
      ry + 88,
    );

    const items = [
      { l: 'Monthly Revenue (MRR)', v: econ.totalMrr, f: 1.0, col: '#FFFFFF' },
      { l: 'Annual Run-Rate (ARR)', v: econ.totalArr, f: 0.94, col: slide.accentText },
      {
        l: `Monthly Gross Profit (${econInput.grossMarginPct}%)`,
        v: econ.monthlyProfit,
        f: econInput.grossMarginPct / 100,
        col: '#5BE7B2',
      },
      {
        l: 'Annual Gross Profit',
        v: econ.annualProfit,
        f: (econInput.grossMarginPct / 100) * 0.92,
        col: '#7FB4FF',
      },
    ];
    items.forEach((it, i) => {
      const yy = ry + 158 + i * 124;
      const p = easeOutExpo((localSec - 0.15 - i * 0.12) / 1.25);
      const countVal = Math.round(it.v * p);

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = `600 24px ${FONT_DISPLAY}`;
      ctx.fillText(it.l, innerX, yy);

      ctx.textAlign = 'right';
      ctx.fillStyle = it.col;
      ctx.font = `800 34px ${FONT_MONO}`;
      ctx.fillText(formatUsdCompact(countVal), innerX + innerW, yy + 2);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      rr(ctx, innerX, yy + 22, innerW, 20, 10);
      ctx.fill();
      ctx.fillStyle = it.col;
      rr(ctx, innerX, yy + 22, Math.max(20, innerW * it.f * p), 20, 10);
      ctx.fill();
    });
  } else if (slide.id === 'rust-os') {
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText('18-MONTH EXECUTION & MILESTONES', innerX, ry + 56);

    RUST_OS_ROADMAP_PHASES.forEach((p, i) => {
      const py = ry + 88 + i * 144;
      const show = easeOutExpo((localSec - 0.12 - i * 0.16) / 0.65);
      ctx.save();
      ctx.globalAlpha = contentAlpha * show;
      const highlight = i === Math.floor((localSec / slideDurSec) * 4);
      ctx.fillStyle = highlight ? hexToRgba(slide.accent, 0.14) : 'rgba(255,255,255,0.045)';
      rr(ctx, innerX, py, innerW, 124, 18);
      ctx.fill();
      ctx.strokeStyle = highlight ? slide.accent : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = highlight ? 2 : 1.5;
      ctx.stroke();

      ctx.fillStyle = slide.accentText;
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillText(`${p.step}  ·  ${p.timeline}`, innerX + 26, py + 34);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 28px ${FONT_DISPLAY}`;
      ctx.fillText(p.title, innerX + 26, py + 72);

      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = `500 17px ${FONT_MONO}`;
      wrapText(ctx, p.outcome, innerX + 26, py + 104, innerW - 52, 22, 1);
      ctx.restore();
    });
  } else if (slide.id === 'funds') {
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText('CAPITAL ALLOCATION  ·  12-MONTH RUNWAY', innerX, ry + 56);

    USE_OF_FUNDS.forEach((item, i) => {
      const yy = ry + 132 + i * 134;
      const p = easeOutExpo((localSec - 0.1 - i * 0.13) / 1.15);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 26px ${FONT_DISPLAY}`;
      ctx.fillText(item.label, innerX, yy);

      ctx.textAlign = 'right';
      ctx.fillStyle = item.color;
      ctx.font = `800 36px ${FONT_MONO}`;
      ctx.fillText(`${Math.round(item.pct * p)}%`, innerX + innerW, yy + 2);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      rr(ctx, innerX, yy + 20, innerW, 24, 12);
      ctx.fill();
      ctx.fillStyle = item.color;
      rr(ctx, innerX, yy + 20, Math.max(24, innerW * (item.pct / 45) * p), 24, 12);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = `400 18px ${FONT_DISPLAY}`;
      wrapText(ctx, item.detail, innerX, yy + 70, innerW, 24, 2);
    });
  } else if (slide.id === 'equity') {
    const deal = computeEquityDealModel(equityInput);
    const label = equityInput.equityInstrument === 'safe' ? 'POST-MONEY SAFE' : 'PRICED EQUITY';
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText(`PROPOSED PRE-SEED TERMS  ·  ${label}`, innerX, ry + 56);

    // Rounded stacked cap table bar
    const barY = ry + 96;
    const barH = 38;
    const p = easeOutExpo(localSec / 1.0);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    rr(ctx, innerX, barY, innerW, barH, 12);
    ctx.fill();
    ctx.save();
    rr(ctx, innerX, barY, innerW * p, barH, 12);
    ctx.clip();
    const fW = (deal.founderEquityPct / 100) * innerW;
    const iW = (deal.investorEquityPct / 100) * innerW;
    ctx.fillStyle = '#EDE248';
    ctx.fillRect(innerX, barY, fW, barH);
    ctx.fillStyle = '#5BE7B2';
    ctx.fillRect(innerX + fW, barY, iW, barH);
    ctx.fillStyle = '#7FB4FF';
    ctx.fillRect(innerX + fW + iW, barY, innerW - fW - iW, barH);
    ctx.restore();

    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillStyle = '#EDE248';
    ctx.fillText(`Founder ${deal.founderEquityPct.toFixed(1)}%`, innerX, barY + 68);
    ctx.fillStyle = '#5BE7B2';
    ctx.fillText(`Investors ${deal.investorEquityPct.toFixed(1)}%`, innerX + 250, barY + 68);
    ctx.fillStyle = '#7FB4FF';
    ctx.fillText(`ESOP ${deal.optionPoolPct.toFixed(1)}%`, innerX + 510, barY + 68);

    const kpis = [
      { l: 'Post-Money Cap / Val.', v: formatUsdCompact(deal.postMoneyValuationUsd), c: '#5BE7B2' },
      { l: 'Raise Target', v: formatUsdCompact(deal.raiseAmountUsd), c: '#FFFFFF' },
      { l: `${formatUsdCompact(deal.checkSizeUsd)} Ticket Stake`, v: `${deal.checkEquityPct.toFixed(2)}%`, c: '#EDE248' },
      { l: `Est. Payout @ ${deal.impliedMoic}x`, v: formatUsdCompact(deal.impliedCheckExitUsd), c: '#7FB4FF' },
    ];
    kpis.forEach((k, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const kx = innerX + col * 368;
      const ky = ry + 220 + row * 190;
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      rr(ctx, kx, ky, 344, 162, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.64)';
      ctx.font = `600 18px ${FONT_MONO}`;
      ctx.fillText(k.l, kx + 26, ky + 48);
      ctx.fillStyle = k.c;
      ctx.font = `800 50px ${FONT_MONO}`;
      ctx.fillText(k.v, kx + 26, ky + 118);
    });
  } else if (slide.metrics && slide.metrics.length > 0) {
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText('KEY HIGHLIGHTS', innerX, ry + 56);

    slide.metrics.forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const mx = innerX + col * 368;
      const my = ry + 96 + row * 276;
      const mEnter = easeOutExpo((localSec - 0.1 - i * 0.1) / 0.65);

      ctx.save();
      ctx.globalAlpha = contentAlpha * mEnter;
      ctx.fillStyle = isLight ? '#F8F9FA' : 'rgba(255,255,255,0.05)';
      rr(ctx, mx, my, 344, 244, 20);
      ctx.fill();
      ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.16)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = slide.accentText;
      ctx.font = `800 66px ${FONT_MONO}`;
      ctx.fillText(m.value, mx + 28, my + 102);

      ctx.fillStyle = slide.ink;
      ctx.font = `700 26px ${FONT_DISPLAY}`;
      ctx.fillText(m.label, mx + 28, my + 158);

      if (m.note) {
        ctx.fillStyle = isLight ? 'rgba(10,10,10,0.66)' : 'rgba(255,255,255,0.64)';
        ctx.font = `400 20px ${FONT_DISPLAY}`;
        wrapText(ctx, m.note, mx + 28, my + 198, 288, 26, 2);
      }
      ctx.restore();
    });
  } else if (slide.id === 'ask') {
    ctx.fillStyle = slide.accent;
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillText('PARTNER DEMO & PILOT ONBOARDING', innerX, ry + 62);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 54px ${FONT_DISPLAY}`;
    ctx.fillText('SCHOLAR OS', innerX, ry + 152);

    // Founder card
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, innerX, ry + 196, innerW, 210, 20);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(slide.accent, 0.45);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = `600 17px ${FONT_MONO}`;
    ctx.fillText('FOUNDER & PRODUCT ARCHITECT', innerX + 32, ry + 244);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 36px ${FONT_DISPLAY}`;
    ctx.fillText(FOUNDER_NAME, innerX + 32, ry + 298);

    ctx.fillStyle = slide.accent;
    ctx.font = `700 28px ${FONT_MONO}`;
    ctx.fillText(`WhatsApp · ${FOUNDER_WHATSAPP_DISPLAY}`, innerX + 32, ry + 360);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `400 24px ${FONT_DISPLAY}`;
    wrapText(
      ctx,
      'Thank you to the Bazaar team. Message directly on WhatsApp to test the live MVP, review pilot school economics, or schedule a partner walkthrough.',
      innerX,
      ry + 472,
      innerW,
      36,
      4,
    );

    ctx.fillStyle = slide.accent;
    rr(ctx, innerX, ry + 602, 340, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#0A0D12';
    ctx.font = `800 20px ${FONT_DISPLAY}`;
    ctx.fillText('Live MVP Ready Today →', innerX + 34, ry + 635);
  } else {
    // Sleek stacked cards for Problem / Product / Moat
    ctx.fillStyle = slide.accentText;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText(
      slide.id === 'problem'
        ? 'PAKISTAN STUDENT PAIN POINTS'
        : slide.id === 'product'
        ? 'SHIPPED INSIDE MVP TODAY'
        : 'COMPOUNDING RETENTION LAYERS',
      innerX,
      ry + 56,
    );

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
            { num: '02', title: 'Monitored LMS & Chat', note: 'Auto-filter, exam lock, polls, timetable & CSV' },
            { num: '03', title: 'Books & Stationery Market', note: 'Buy/sell/swap safely with teacher approval' },
            { num: '04', title: 'Hybrid AI + Desktop IDE', note: 'Cloud + WebGPU AI & 33-lang VS Code Web IDE' },
          ]
        : [
            { num: '01', title: 'Board-Tuned Scholar AI', note: 'Lite, Pro & Max grounded in real mark schemes' },
            { num: '02', title: 'Campus Chat & Market', note: 'Daily student habit & organic campus growth' },
            { num: '03', title: 'Teacher LMS Lock-In', note: 'Attendance, XP leaderboard, resources & reports' },
            { num: '04', title: '1-Device License Lock', note: 'Prevents key sharing & protects unit ARPU' },
          ];

    rows.forEach((r, i) => {
      const yy = ry + 96 + i * 140;
      const show = easeOutExpo((localSec - 0.1 - i * 0.14) / 0.6);
      const active = i === Math.floor((localSec / slideDurSec) * 4);
      ctx.save();
      ctx.globalAlpha = contentAlpha * show;

      ctx.fillStyle = isLight
        ? active
          ? '#0A0A0A'
          : '#F5F6F8'
        : active
        ? hexToRgba(slide.accent, 0.15)
        : 'rgba(255,255,255,0.045)';
      rr(ctx, innerX, yy, innerW, 118, 18);
      ctx.fill();
      ctx.strokeStyle = active
        ? slide.accent
        : isLight
        ? 'rgba(10,10,10,0.14)'
        : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = active ? 2 : 1.5;
      ctx.stroke();

      ctx.fillStyle = isLight && active ? '#EDE248' : slide.accentText;
      ctx.font = `800 26px ${FONT_MONO}`;
      ctx.fillText(r.num, innerX + 26, yy + 50);

      ctx.fillStyle = isLight && active ? '#FFFFFF' : slide.ink;
      ctx.font = `700 26px ${FONT_DISPLAY}`;
      ctx.fillText(r.title, innerX + 86, yy + 50);

      ctx.fillStyle =
        isLight && active
          ? 'rgba(255,255,255,0.8)'
          : isLight
          ? 'rgba(10,10,10,0.68)'
          : 'rgba(255,255,255,0.68)';
      ctx.font = `400 20px ${FONT_DISPLAY}`;
      ctx.fillText(r.note, innerX + 86, yy + 88);
      ctx.restore();
    });
  }
  ctx.restore();

  // 7. Sleek Bottom Frosted Narration Bar + Equalizer
  ctx.globalAlpha = 1;
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.9)' : 'rgba(6,8,14,0.82)';
  rr(ctx, padX, DESIGN_H - 156, DESIGN_W - padX * 2, 112, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Narration subtitle text (strictly padded left of equalizer!)
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `italic 21px ${FONT_DISPLAY}`;
  wrapText(ctx, `“${slide.voiceover}”`, padX + 30, DESIGN_H - 110, DESIGN_W - padX * 2 - 280, 28, 2);

  // Clean equalizer on bottom right inside bar
  const eqBaseX = DESIGN_W - padX - 208;
  const eqBaseY = DESIGN_H - 76;
  const dynAmp = Math.max(0.18, audioLevel * 1.45 + pulse * 0.25);
  for (let i = 0; i < 16; i++) {
    const wave = Math.abs(Math.sin(globalSec * 8.5 + i * 0.58));
    const h = 6 + wave * 42 * dynAmp;
    ctx.fillStyle = i % 3 === 0 ? slide.accent : 'rgba(255,255,255,0.75)';
    rr(ctx, eqBaseX + i * 11, eqBaseY - h, 6, h, 3);
    ctx.fill();
  }

  // Thin bottom progress line
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.22)' : 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, DESIGN_H - 8, DESIGN_W, 8);
  ctx.fillStyle = slide.accent;
  ctx.fillRect(0, DESIGN_H - 8, DESIGN_W * Math.min(1, globalSec / totalSec), 8);

  // Micro attribution line
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.58)' : 'rgba(255,255,255,0.5)';
  ctx.font = `600 14px ${FONT_MONO}`;
  ctx.fillText(
    `${FOUNDER_NAME}  ·  ${FOUNDER_WHATSAPP_DISPLAY}  ·  Confidential Pre-Seed Deck`,
    padX,
    DESIGN_H - 22,
  );

  ctx.restore();
}

export function buildPrintableDeckHtml(
  econInput: {
    activeStudents: number;
    grossMarginPct: number;
    schoolContracts: number;
  },
  equityInput: PitchEquityExportInput = {
    raiseAmountUsd: 250_000,
    preMoneyValuationUsd: 2_000_000,
    optionPoolPct: 10,
    exitMultiple: 5,
    checkSizeUsd: 100_000,
    equityInstrument: 'safe',
  },
): string {
  const econ = computeInvestorUnitEconomics(econInput);
  const deal = computeEquityDealModel(equityInput);
  const totalLabel = String(PITCH_SLIDES.length).padStart(2, '0');
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const slidePages = PITCH_SLIDES.map((s) => {
    const extra =
      s.id === 'profit'
        ? `<div class="grid">
            <div class="card"><div class="v">${esc(formatUsdCompact(econ.totalMrr))}</div><div class="l">Illustrative MRR</div><div class="n">${econInput.activeStudents.toLocaleString()} students + ${econInput.schoolContracts} schools</div></div>
            <div class="card"><div class="v">${esc(formatUsdCompact(econ.totalArr))}</div><div class="l">Illustrative ARR</div><div class="n">12× monthly run-rate</div></div>
            <div class="card"><div class="v">${esc(formatUsdCompact(econ.monthlyProfit))}</div><div class="l">Monthly Gross Profit</div><div class="n">${econInput.grossMarginPct}% target gross margin</div></div>
            <div class="card"><div class="v">${esc(formatUsdCompact(econ.annualProfit))}</div><div class="l">Annual Gross Profit</div><div class="n">Local AI keeps COGS tiny</div></div>
          </div>`
        : s.id === 'rust-os'
        ? `<div class="phases">${RUST_OS_ROADMAP_PHASES.map(
            (p) =>
              `<div class="phase"><strong>${esc(p.step)} · ${esc(p.title)} (${esc(p.timeline)})</strong><br/><span class="mono">${esc(p.stack)}</span><p>${esc(p.outcome)}</p></div>`,
          ).join('')}</div>`
        : s.id === 'funds'
        ? `<div class="phases">${USE_OF_FUNDS.map(
            (f) => `<div class="phase"><strong>${esc(f.label)} — ${f.pct}%</strong><p>${esc(f.detail)}</p></div>`,
          ).join('')}</div>`
        : s.id === 'equity'
        ? `<div class="grid">
            <div class="card"><div class="v">${esc(formatUsdCompact(deal.postMoneyValuationUsd))}</div><div class="l">${equityInput.equityInstrument === 'safe' ? 'Post-Money SAFE Cap' : 'Post-Money Valuation'}</div><div class="n">Raise: ${esc(formatUsdCompact(deal.raiseAmountUsd))}</div></div>
            <div class="card"><div class="v">${deal.investorEquityPct.toFixed(1)}%</div><div class="l">Round Investor Equity</div><div class="n">Founder ${deal.founderEquityPct.toFixed(1)}% · ESOP ${deal.optionPoolPct.toFixed(1)}%</div></div>
            <div class="card"><div class="v">${deal.checkEquityPct.toFixed(2)}%</div><div class="l">Stake for ${esc(formatUsdCompact(deal.checkSizeUsd))} Ticket</div></div>
            <div class="card"><div class="v">${esc(formatUsdCompact(deal.impliedCheckExitUsd))}</div><div class="l">Illustrative Payout @ ${deal.impliedMoic}x</div></div>
          </div>`
        : s.metrics
        ? `<div class="grid">${s.metrics
            .map(
              (m) =>
                `<div class="card"><div class="v">${esc(m.value)}</div><div class="l">${esc(m.label)}</div>${m.note ? `<div class="n">${esc(m.note)}</div>` : ''}</div>`,
            )
            .join('')}</div>`
        : s.bullets
        ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
        : '';

    return `<section class="slide" style="background:${s.surface};color:${s.ink}">
      <div class="top mono"><span>SCHOLAR OS · PRE-SEED DECK FOR BAZAAR</span><span style="color:${s.accentText}">${s.index} / ${totalLabel} · ${esc(s.tabLabel.toUpperCase())}</span></div>
      <div>
        <div class="kicker mono" style="color:${s.accentText}">${esc(s.kicker)}</div>
        <h1>${esc(s.headline)}</h1>
        <p class="sub">${esc(s.subline)}</p>
        ${extra}
      </div>
      <div class="foot mono"><span>${esc(FOUNDER_NAME)} · WhatsApp ${esc(FOUNDER_WHATSAPP_DISPLAY)}</span><span>Speaker note: ${esc(s.voiceover)}</span></div>
    </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Scholar OS — Bazaar Pre-Seed Pitch Deck</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;background:#0a0d12}
  .slide{width:100vw;min-height:100vh;padding:52px 76px;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;break-after:page}
  .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .top{display:flex;justify-content:space-between;font-size:12px;font-weight:700;letter-spacing:.06em;border-bottom:1px solid rgba(128,128,128,.3);padding-bottom:14px;opacity:.9}
  .kicker{font-size:12px;margin-top:24px;font-weight:800;letter-spacing:.08em}
  h1{font-size:48px;line-height:1.08;letter-spacing:-.025em;margin:14px 0 16px;max-width:980px}
  .sub{font-size:20px;line-height:1.5;max-width:860px;opacity:.85}
  ul{font-size:19px;line-height:1.7;max-width:920px;padding-left:22px}
  .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:24px;max-width:940px}
  .card,.phase{border:1px solid rgba(128,128,128,.35);border-radius:16px;padding:22px;background:rgba(255,255,255,.04)}
  .v{font-size:40px;font-weight:800;font-family:ui-monospace,monospace}
  .l{font-size:16px;font-weight:700;margin-top:6px}
  .n,.phase p{font-size:13px;opacity:.76;margin:6px 0 0;line-height:1.45}
  .phases{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:22px;max-width:1020px}
  .foot{display:flex;flex-direction:column;gap:6px;font-size:11px;border-top:1px solid rgba(128,128,128,.3);padding-top:12px;opacity:.72}
  @media print{@page{size:landscape;margin:0}.slide{height:100vh;min-height:auto}}
</style>
</head>
<body>
${slidePages}
</body>
</html>`;
}

function sampleAudioEnvelope(buffer: AudioBuffer, timeSec: number): number {
  const ch = buffer.getChannelData(0);
  const start = Math.max(0, Math.floor(timeSec * buffer.sampleRate));
  const win = Math.min(2048, ch.length - start);
  if (win <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < win; i += 8) {
    sum += ch[start + i] * ch[start + i];
  }
  return Math.min(1, Math.sqrt(sum / (win / 8)) * 3.8);
}

export async function exportPitchDeckMp4(
  options: PitchExportOptions,
): Promise<{ blob: Blob; filename: string }> {
  const { beatStyle, voice, activeStudents, grossMarginPct, schoolContracts, signal, onProgress } = options;
  const style = BEAT_STYLES.find((b) => b.id === beatStyle) ?? BEAT_STYLES[0];
  const econInput = { activeStudents, grossMarginPct, schoolContracts };
  const equityInput: PitchEquityExportInput = {
    raiseAmountUsd: options.raiseAmountUsd ?? 250_000,
    preMoneyValuationUsd: options.preMoneyValuationUsd ?? 2_000_000,
    optionPoolPct: options.optionPoolPct ?? 10,
    exitMultiple: options.exitMultiple ?? 5,
    checkSizeUsd: options.checkSizeUsd ?? 100_000,
    equityInstrument: options.equityInstrument ?? 'safe',
  };

  // 1. Fetch all AI voiceovers first
  const voiceClips: Array<ArrayBuffer | null> = [];
  for (let i = 0; i < PITCH_SLIDES.length; i++) {
    if (signal.aborted) throw new Error('Export cancelled');
    const s = PITCH_SLIDES[i];
    onProgress({
      phase: 'voiceover',
      percent: Math.round((i / PITCH_SLIDES.length) * 18),
      label: `Generating neural voiceover (${i + 1}/${PITCH_SLIDES.length})…`,
    });
    try {
      const res = await fetch('/api/promo/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId: `bazaar-pitch-${s.id}`, text: s.voiceover, voice }),
        signal,
      });
      if (!res.ok) {
        voiceClips.push(null);
        continue;
      }
      const data = (await res.json()) as { audioBase64?: string };
      voiceClips.push(data.audioBase64 ? decodeBase64ToArrayBuffer(data.audioBase64) : null);
    } catch {
      voiceClips.push(null);
    }
  }

  // 2. Decode clips to measure REAL duration per slide so NOTHING gets cut off
  onProgress({ phase: 'audio', percent: 20, label: 'Syncing slide timings to narration…' });
  const decodeCtx = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
  const decodedClips: Array<AudioBuffer | null> = [];
  const slideDursSec: number[] = [];

  for (let i = 0; i < PITCH_SLIDES.length; i++) {
    const raw = voiceClips[i];
    const fallbackDur = PITCH_SLIDES[i].durationMs / 1000;
    if (!raw) {
      decodedClips.push(null);
      slideDursSec.push(fallbackDur);
      continue;
    }
    try {
      const buf = await decodeCtx.decodeAudioData(raw.slice(0));
      decodedClips.push(buf);
      // 0.45s lead-in + full speech + 1.0s breathing room before transition
      slideDursSec.push(Math.max(8.0, buf.duration + 1.45));
    } catch {
      decodedClips.push(null);
      slideDursSec.push(fallbackDur);
    }
  }

  const totalSec = slideDursSec.reduce((sum, d) => sum + d, 0);

  // 3. Mix soundtrack with clean ducking under speech
  onProgress({ phase: 'audio', percent: 24, label: 'Mastering studio audio mix…' });
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * SAMPLE_RATE), SAMPLE_RATE);
  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 18;
  compressor.ratio.value = 4.5;
  compressor.connect(offline.destination);

  const musicBus = offline.createGain();
  musicBus.gain.setValueAtTime(0.18, 0);
  musicBus.connect(compressor);

  const voiceBus = offline.createGain();
  voiceBus.gain.value = 1.0;
  voiceBus.connect(compressor);

  const noise = createNoiseBuffer(offline);
  const stepDur = 60 / style.bpm / 4;
  const totalSteps = Math.ceil(totalSec / stepDur);
  for (let s = 0; s < totalSteps; s++) {
    scheduleBeatStep(offline, musicBus, noise, style, s, Math.floor(s / 16), s * stepDur, stepDur);
  }

  let offSec = 0;
  for (let i = 0; i < PITCH_SLIDES.length; i++) {
    const decoded = decodedClips[i];
    const durSec = slideDursSec[i];
    if (decoded) {
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(voiceBus);
      const startAt = offSec + 0.42;
      src.start(startAt);
      // Smooth duck down while speaking, rise gently during slide transition
      musicBus.gain.setTargetAtTime(0.055, Math.max(0, startAt - 0.12), 0.12);
      musicBus.gain.setTargetAtTime(0.18, Math.min(totalSec - 0.1, startAt + decoded.duration + 0.1), 0.25);
    }
    offSec += durSec;
  }
  const mixedAudio = await offline.startRendering();

  // 4. Encode Full HD 1080p @ 30fps (fallback to 720p @ 24fps if browser lacks 1080p H.264)
  const canvas = document.createElement('canvas');
  const canUseWebCodecs =
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined';

  if (canUseWebCodecs) {
    try {
      const profiles = [
        { width: 1920, height: 1080, fps: 30, bitrate: 6_000_000, codecs: ['avc1.640028', 'avc1.4d002a', 'avc1.42002a'] },
        { width: 1280, height: 720, fps: 24, bitrate: 3_600_000, codecs: ['avc1.4d002a', 'avc1.42001f'] },
      ];
      let chosen: { width: number; height: number; fps: number; bitrate: number; codec: string } | null = null;
      for (const prof of profiles) {
        for (const codec of prof.codecs) {
          const support = await VideoEncoder.isConfigSupported({
            codec,
            width: prof.width,
            height: prof.height,
            bitrate: prof.bitrate,
            framerate: prof.fps,
          });
          if (support.supported) {
            chosen = { width: prof.width, height: prof.height, fps: prof.fps, bitrate: prof.bitrate, codec };
            break;
          }
        }
        if (chosen) break;
      }

      const audioOk = (
        await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          sampleRate: SAMPLE_RATE,
          numberOfChannels: 2,
          bitrate: 192_000,
        })
      ).supported;
      if (!chosen || !audioOk) throw new Error('No WebCodecs H.264/AAC profile');

      canvas.width = chosen.width;
      canvas.height = chosen.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: { codec: 'avc', width: chosen.width, height: chosen.height },
        audio: { codec: 'aac', sampleRate: SAMPLE_RATE, numberOfChannels: 2 },
        fastStart: 'in-memory',
      });
      const vEnc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: () => {} });
      vEnc.configure({
        codec: chosen.codec,
        width: chosen.width,
        height: chosen.height,
        bitrate: chosen.bitrate,
        framerate: chosen.fps,
      });
      const aEnc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: () => {} });
      aEnc.configure({
        codec: 'mp4a.40.2',
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 192_000,
      });

      const left = mixedAudio.getChannelData(0);
      const right = mixedAudio.getChannelData(1);
      for (let pos = 0; pos < mixedAudio.length; pos += 1024) {
        const len = Math.min(1024, mixedAudio.length - pos);
        const planar = new Float32Array(len * 2);
        planar.set(left.subarray(pos, pos + len), 0);
        planar.set(right.subarray(pos, pos + len), len);
        const ad = new AudioData({
          format: 'f32-planar',
          sampleRate: SAMPLE_RATE,
          numberOfFrames: len,
          numberOfChannels: 2,
          timestamp: Math.round((pos / SAMPLE_RATE) * 1_000_000),
          data: planar,
        });
        aEnc.encode(ad);
        ad.close();
      }
      await aEnc.flush();
      aEnc.close();

      const totalFrames = Math.ceil(totalSec * chosen.fps);
      let sStart = 0;
      let idx = 0;
      for (let f = 0; f < totalFrames; f++) {
        if (signal.aborted) {
          vEnc.close();
          throw new Error('Export cancelled');
        }
        const gSec = f / chosen.fps;
        while (idx < PITCH_SLIDES.length - 1 && gSec >= sStart + slideDursSec[idx]) {
          sStart += slideDursSec[idx];
          idx += 1;
        }
        const sl = PITCH_SLIDES[idx];
        const env = sampleAudioEnvelope(mixedAudio, gSec);
        drawPitchFrame(
          ctx,
          chosen.width,
          chosen.height,
          sl,
          idx,
          gSec - sStart,
          slideDursSec[idx],
          gSec,
          totalSec,
          style.bpm,
          econInput,
          equityInput,
          env,
        );
        const vf = new VideoFrame(canvas, { timestamp: Math.round(gSec * 1_000_000) });
        vEnc.encode(vf, { keyFrame: f % (chosen.fps * 2) === 0 });
        vf.close();
        if (f % 18 === 0 || f === totalFrames - 1) {
          onProgress({
            phase: 'encoding',
            percent: 26 + Math.round((f / totalFrames) * 72),
            label: `Rendering ${chosen.height}p MP4 · Slide ${sl.index}/${String(PITCH_SLIDES.length).padStart(2, '0')} (${Math.round((f / totalFrames) * 100)}%)`,
          });
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }
      await vEnc.flush();
      vEnc.close();
      muxer.finalize();
      onProgress({ phase: 'done', percent: 100, label: `Full HD ${chosen.height}p MP4 ready!` });
      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        filename: `scholar-os-bazaar-pitch-${chosen.height}p.mp4`,
      };
    } catch (err) {
      if (signal.aborted) throw err;
    }
  }

  // Fallback: MediaRecorder WebM -> server ffmpeg MP4
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';
  const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
  const dest = audioCtx.createMediaStreamDestination();
  const src = audioCtx.createBufferSource();
  src.buffer = mixedAudio;
  src.connect(dest);
  const stream = new MediaStream([...canvas.captureStream(24).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_600_000 });
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<void>((r) => {
    recorder.onstop = () => r();
  });
  recorder.start(250);
  src.start(0);
  const startMs = performance.now();
  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (signal.aborted) {
        recorder.stop();
        src.stop();
        void audioCtx.close();
        reject(new Error('Export cancelled'));
        return;
      }
      const gSec = (performance.now() - startMs) / 1000;
      if (gSec >= totalSec) {
        recorder.stop();
        src.stop();
        resolve();
        return;
      }
      let sStart = 0;
      let idx = 0;
      while (idx < PITCH_SLIDES.length - 1 && gSec >= sStart + slideDursSec[idx]) {
        sStart += slideDursSec[idx];
        idx += 1;
      }
      const sl = PITCH_SLIDES[idx];
      const env = sampleAudioEnvelope(mixedAudio, gSec);
      drawPitchFrame(
        ctx,
        1280,
        720,
        sl,
        idx,
        gSec - sStart,
        slideDursSec[idx],
        gSec,
        totalSec,
        style.bpm,
        econInput,
        equityInput,
        env,
      );
      onProgress({
        phase: 'encoding',
        percent: 26 + Math.round((gSec / totalSec) * 68),
        label: `Recording Pitch Video · Slide ${sl.index}/${String(PITCH_SLIDES.length).padStart(2, '0')} (${Math.round((gSec / totalSec) * 100)}%)`,
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await stopped;
  await audioCtx.close();
  const webmBlob = new Blob(chunks, { type: 'video/webm' });

  try {
    onProgress({ phase: 'transcoding', percent: 95, label: 'Converting to universal MP4…' });
    const res = await fetch('/api/promo/transcode-mp4', {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm' },
      body: webmBlob,
      signal,
    });
    if (res.ok) {
      const mp4Blob = await res.blob();
      if (mp4Blob.size > 0) {
        onProgress({ phase: 'done', percent: 100, label: 'Pitch MP4 ready!' });
        return {
          blob: new Blob([mp4Blob], { type: 'video/mp4' }),
          filename: 'scholar-os-bazaar-pitch.mp4',
        };
      }
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  onProgress({ phase: 'done', percent: 100, label: 'Pitch WebM ready!' });
  return {
    blob: webmBlob,
    filename: 'scholar-os-bazaar-pitch.webm',
  };
}
