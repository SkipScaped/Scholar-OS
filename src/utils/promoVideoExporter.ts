import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  PROMO_ATTRIBUTION_TEXT,
  PROMO_SCENES,
  TOTAL_PROMO_DURATION_MS,
  type PromoScene,
} from '../components/landing/promoScenes';
import {
  BEAT_STYLES,
  createNoiseBuffer,
  decodeBase64ToArrayBuffer,
  scheduleBeatStep,
  type BeatStyleId,
  type PromoVoiceId,
} from './promoAudio';

export interface ExportProgress {
  phase: 'voiceover' | 'audio' | 'encoding' | 'transcoding' | 'done';
  percent: number;
  label: string;
}

export interface ExportOptions {
  beatStyle: BeatStyleId;
  voice: PromoVoiceId;
  includeBeat: boolean;
  includeVoiceover: boolean;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 24;
const SAMPLE_RATE = 44100;

const PARTICLES = Array.from({ length: 24 }, (_, i) => ({
  seedX: ((i * 197 + 43) % 100) / 100,
  seedY: ((i * 131 + 17) % 100) / 100,
  speed: 0.14 + (i % 5) * 0.05,
  radius: 1.5 + (i % 3) * 1.1,
  drift: (i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 8),
}));

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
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

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawHudCorners(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  size: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // TL
  ctx.moveTo(x, y + size); ctx.lineTo(x, y); ctx.lineTo(x + size, y);
  // TR
  ctx.moveTo(x + w - size, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + size);
  // BL
  ctx.moveTo(x, y + h - size); ctx.lineTo(x, y + h); ctx.lineTo(x + size, y + h);
  // BR
  ctx.moveTo(x + w - size, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - size);
  ctx.stroke();
}

function drawSceneFrame(
  ctx: CanvasRenderingContext2D,
  scene: PromoScene,
  sceneIdx: number,
  localSec: number,
  sceneDurSec: number,
  globalSec: number,
  totalSec: number,
  beatBpm: number,
): void {
  const enter = easeOutCubic(localSec / 0.55);
  const fadeOut = localSec > sceneDurSec - 0.35 ? Math.max(0, (sceneDurSec - localSec) / 0.35) : 1;
  const alpha = Math.min(enter, fadeOut);
  const beatPhase = (globalSec * (beatBpm / 60)) % 1;
  const pulse = Math.pow(1 - beatPhase, 2.2);
  const isLight = scene.ink === '#0A0A0A';

  // Background
  ctx.fillStyle = scene.surface;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Beat-reactive radial ambient aura
  const auraX = 990 + Math.sin(globalSec * 0.45) * 45;
  const auraY = 345 + Math.cos(globalSec * 0.35) * 30;
  const grad = ctx.createRadialGradient(auraX, auraY, 30, auraX, auraY, 380 + pulse * 85);
  grad.addColorStop(0, isLight ? 'rgba(10,10,10,0.08)' : 'rgba(255,255,255,0.09)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Scrolling parallax architectural grid
  const scrollX = (globalSec * 22) % 160;
  const scrollY = (globalSec * 12) % 120;
  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.075)' : 'rgba(255,255,255,0.065)';
  ctx.lineWidth = 1;
  for (let gx = -160 + scrollX; gx < WIDTH + 160; gx += 160) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, HEIGHT);
    ctx.stroke();
  }
  for (let gy = -120 + scrollY; gy < HEIGHT + 120; gy += 120) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WIDTH, gy);
    ctx.stroke();
  }

  // Animated floating constellation particles & subtle connecting lines
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < PARTICLES.length; i++) {
    const p = PARTICLES[i];
    const px = ((p.seedX * WIDTH + Math.sin(globalSec * p.speed + i) * p.drift) + WIDTH) % WIDTH;
    const py = ((p.seedY * HEIGHT - globalSec * (14 * p.speed)) % HEIGHT + HEIGHT) % HEIGHT;
    pts.push({ x: px, y: py });
    ctx.fillStyle = i % 3 === 0 ? scene.accent : isLight ? 'rgba(10,10,10,0.22)' : 'rgba(255,255,255,0.22)';
    ctx.globalAlpha = 0.28 + pulse * 0.25;
    ctx.beginPath();
    ctx.arc(px, py, p.radius + (i % 3 === 0 ? pulse * 1.4 : 0), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.08)' : 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < 220) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Diagonal glossy light sweep across stage
  const sweepProgress = (localSec % 4.2) / 4.2;
  const sweepX = -320 + sweepProgress * (WIDTH + 640);
  const sweepGrad = ctx.createLinearGradient(sweepX - 160, 0, sweepX + 160, HEIGHT * 0.4);
  sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sweepGrad.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.055)');
  sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle HUD framing corners around canvas
  drawHudCorners(ctx, 28, 22, WIDTH - 56, HEIGHT - 44, 24, scene.accent);

  // Top frame header
  ctx.globalAlpha = 1;
  ctx.fillStyle = scene.ink;
  ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SCHOLAR OS · BETA', 72, 62);
  ctx.textAlign = 'right';
  ctx.fillStyle = scene.accentText;
  ctx.fillText(`${scene.index} / 0${PROMO_SCENES.length}  ·  ${scene.kicker}`, WIDTH - 72, 62);
  ctx.textAlign = 'left';

  ctx.strokeStyle = isLight ? 'rgba(10,10,10,0.22)' : 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(72, 82);
  ctx.lineTo(WIDTH - 72, 82);
  ctx.stroke();

  // Animated progress tick sweeping under top header
  ctx.fillStyle = scene.accent;
  ctx.fillRect(72, 80, (WIDTH - 144) * Math.min(1, localSec / sceneDurSec), 3);

  // Left Typography block
  const ySlide = (1 - enter) * 26;
  ctx.globalAlpha = alpha;

  ctx.fillStyle = scene.ink;
  ctx.font = '700 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const afterHeadline = wrapText(ctx, scene.headline, 72, 222 + ySlide, 650, 62);

  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.82)' : 'rgba(255,255,255,0.84)';
  ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const afterSubline = wrapText(ctx, scene.subline, 72, afterHeadline + 20 + ySlide, 620, 34);

  // Burned-in voiceover caption line
  ctx.fillStyle = isLight ? 'rgba(10,10,10,0.58)' : 'rgba(255,255,255,0.6)';
  ctx.font = 'italic 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  wrapText(ctx, `“${scene.voiceover}”`, 72, Math.max(afterSubline + 26, 470) + ySlide, 610, 26);

  // Right Scene Graphic
  const rx = 770;
  const ry = 175 + ySlide;
  const rw = 438;
  const rh = 340;

  if (scene.id === 'chaos') {
    const labels = ['Past Paper PDF', 'Lab Simulation', 'AI Study Chat', 'Revision Notes'];
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = rx + col * 224;
      const cy = ry + row * 150 + Math.sin(globalSec * 2 + i) * 4;
      ctx.save();
      ctx.translate(cx + 102, cy + 62);
      ctx.rotate(((i % 2 === 0 ? -1 : 1) * 3 * Math.PI) / 180);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-102, -62, 204, 124);
      ctx.strokeStyle = scene.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(-102, -62, 204, 124);
      ctx.fillStyle = 'rgba(10,10,10,0.55)';
      ctx.font = '600 14px ui-monospace, monospace';
      ctx.fillText(`0${i + 1}`, -82, -26);
      ctx.fillStyle = '#0A0A0A';
      ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText(labels[i], -82, 32);
      ctx.restore();
    }
  } else if (scene.id === 'desktop') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);
    const tiles = ['Notes', 'Finder', 'Code', 'Browser', 'AI', '3D Lab'];
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const tx = rx + 24 + col * 134;
      const ty = ry + 64 + row * 116;
      const tileScale = easeOutCubic((localSec - i * 0.08) / 0.45);
      ctx.save();
      ctx.globalAlpha = alpha * tileScale;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(tx, ty, 122, 96);
      ctx.strokeStyle = i === Math.floor(globalSec * 2) % 6 ? scene.accent : 'rgba(255,255,255,0.22)';
      ctx.strokeRect(tx, ty, 122, 96);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 18px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tiles[i], tx + 61, ty + 55);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  } else if (scene.id === 'offline' || scene.id === 'ai') {
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(rx, ry + 18, rw, 290);
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.strokeRect(rx, ry + 18, rw, 290);
    const bars =
      scene.id === 'offline'
        ? [
            { name: 'Notes & Flashcards', pct: 1.0 },
            { name: 'Universal Finder', pct: 0.94 },
            { name: 'Downloads Vault', pct: 0.88 },
          ]
        : [
            { name: 'Gemini Hydrogen', pct: 0.96 },
            { name: 'Qwen2.5-0.5B Local', pct: 0.9 },
            { name: 'Florence-2 OCR', pct: 0.86 },
          ];
    bars.forEach((b, i) => {
      const by = ry + 84 + i * 74;
      const fill = easeOutCubic((localSec - i * 0.14) / 1.2) * b.pct;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '600 18px -apple-system, sans-serif';
      ctx.fillText(b.name, rx + 28, by - 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = scene.accentText;
      ctx.font = '600 16px ui-monospace, monospace';
      ctx.fillText(`${Math.round(fill * 100)}%`, rx + rw - 28, by - 12);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(rx + 28, by, rw - 56, 16);
      ctx.fillStyle = scene.accent;
      ctx.fillRect(rx + 28, by, (rw - 56) * fill, 16);
    });
  } else if (scene.id === 'code') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(rx, ry + 10, rw, 310);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(rx, ry + 10, rw, 310);
    ctx.font = '500 18px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('Scholar Code · Terminal', rx + 28, ry + 56);
    const lines = ['$ cargo check', '$ uname -a', '$ physics --wave sine'];
    lines.forEach((ln, i) => {
      const show = localSec > i * 0.45;
      if (!show) return;
      ctx.fillStyle = scene.accent;
      ctx.fillText('$', rx + 28, ry + 102 + i * 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(ln.slice(2), rx + 48, ry + 102 + i * 36);
    });
    // Animated sine wave
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let px = 0; px <= rw - 56; px += 6) {
      const wy = ry + 258 + Math.sin(px * 0.045 + globalSec * 5) * (20 + pulse * 14);
      if (px === 0) ctx.moveTo(rx + 28 + px, wy);
      else ctx.lineTo(rx + 28 + px, wy);
    }
    ctx.stroke();
  } else if (scene.id === 'labs') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.strokeRect(rx, ry + 10, rw, 310);
    const cx = rx + rw / 2;
    const cy = ry + 165;
    for (let r = 0; r < 3; r++) {
      const rxOrbit = 128 - r * 22;
      const ryOrbit = 54 + r * 14;
      const angle = globalSec * (0.65 + r * 0.35) + r * 1.1;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = r === 0 ? scene.accent : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = r === 0 ? 3 : 1.5;
      if (r === 2) ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, rxOrbit, ryOrbit, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Orbiting electron node
      const eAngle = globalSec * (1.8 - r * 0.3) + r * 2.1;
      ctx.fillStyle = r === 0 ? scene.accent : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(Math.cos(eAngle) * rxOrbit, Math.sin(eAngle) * ryOrbit, r === 0 ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = scene.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 12 + pulse * 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.id === 'boards') {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(rx, ry + 26, rw, 270);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(rx, ry + 26, rw, 270);
    const stats = [
      { v: '103', l: 'Education Boards' },
      { v: '10k+', l: 'Universities' },
      { v: '35', l: 'Degree Programs' },
      { v: '$5', l: 'Per Month · 1 Device' },
    ];
    stats.forEach((st, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      ctx.fillStyle = scene.accent;
      ctx.font = '700 44px ui-monospace, monospace';
      ctx.fillText(st.v, rx + 34 + col * 204, ry + 112 + row * 118);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '500 15px -apple-system, sans-serif';
      ctx.fillText(st.l, rx + 34 + col * 204, ry + 142 + row * 118);
    });
  } else {
    // Outro & Attribution frame
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry + 32, rw, 260);
    ctx.fillStyle = scene.accent;
    ctx.font = '700 32px ui-monospace, monospace';
    ctx.fillText('SCHOLAR OS', rx + 34, ry + 112);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 18px -apple-system, sans-serif';
    ctx.fillText('Web Beta · Native OS in Development', rx + 34, ry + 150);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 15px ui-monospace, monospace';
    wrapText(ctx, 'Made with an agent provided by', rx + 34, ry + 206, rw - 68, 22);
    ctx.fillStyle = scene.accent;
    ctx.font = '700 19px ui-monospace, monospace';
    ctx.fillText('trelvynq.ai.studio', rx + 34, ry + 240);
  }

  // Bottom attribution + live equalizer + progress bar
  ctx.globalAlpha = 1;
  ctx.fillStyle = scene.ink === '#0A0A0A' ? 'rgba(10,10,10,0.65)' : 'rgba(255,255,255,0.62)';
  ctx.font = '500 14px ui-monospace, monospace';
  ctx.fillText(PROMO_ATTRIBUTION_TEXT, 72, HEIGHT - 42);

  // Beat-reactive equalizer bars bottom-right
  for (let i = 0; i < 12; i++) {
    const barH = 10 + Math.abs(Math.sin(globalSec * 8 + i * 0.7)) * (16 + pulse * 24);
    ctx.fillStyle = i % 2 === 0 ? scene.accent : scene.ink;
    ctx.fillRect(WIDTH - 196 + i * 10, HEIGHT - 28 - barH, 6, barH);
  }

  // Scene & total progress lines
  ctx.fillStyle = scene.ink === '#0A0A0A' ? 'rgba(10,10,10,0.16)' : 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, HEIGHT - 8, WIDTH, 8);
  ctx.fillStyle = scene.accent;
  ctx.fillRect(0, HEIGHT - 8, WIDTH * Math.min(1, globalSec / totalSec), 8);

  // Subtle chapter indicator
  void sceneIdx;
}

async function fetchVoiceoverClips(
  voice: PromoVoiceId,
  signal: AbortSignal,
  onProgress: (p: ExportProgress) => void,
): Promise<Array<ArrayBuffer | null>> {
  const results: Array<ArrayBuffer | null> = [];
  for (let i = 0; i < PROMO_SCENES.length; i++) {
    if (signal.aborted) throw new Error('Export cancelled');
    const scene = PROMO_SCENES[i];
    onProgress({
      phase: 'voiceover',
      percent: Math.round((i / PROMO_SCENES.length) * 18),
      label: `Generating AI voiceover (${i + 1}/${PROMO_SCENES.length})…`,
    });
    try {
      const res = await fetch('/api/promo/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId: scene.id, text: scene.voiceover, voice }),
        signal,
      });
      if (!res.ok) {
        results.push(null);
        continue;
      }
      const data = (await res.json()) as { audioBase64?: string };
      results.push(data.audioBase64 ? decodeBase64ToArrayBuffer(data.audioBase64) : null);
    } catch {
      results.push(null);
    }
  }
  return results;
}

async function renderOfflineMix(
  beatStyle: BeatStyleId,
  includeBeat: boolean,
  voiceBuffers: Array<ArrayBuffer | null>,
): Promise<AudioBuffer> {
  const totalSec = TOTAL_PROMO_DURATION_MS / 1000;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * SAMPLE_RATE), SAMPLE_RATE);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.connect(offline.destination);

  const musicBus = offline.createGain();
  musicBus.gain.value = includeBeat ? 0.36 : 0;
  musicBus.connect(compressor);

  const voiceBus = offline.createGain();
  voiceBus.gain.value = 0.96;
  voiceBus.connect(compressor);

  // Schedule full 60s Type Beat
  if (includeBeat) {
    const style = BEAT_STYLES.find((b) => b.id === beatStyle) ?? BEAT_STYLES[0];
    const noise = createNoiseBuffer(offline);
    const stepDur = 60 / style.bpm / 4;
    const totalSteps = Math.ceil(totalSec / stepDur);
    for (let s = 0; s < totalSteps; s++) {
      scheduleBeatStep(offline, musicBus, noise, style, s, Math.floor(s / 16), s * stepDur, stepDur);
    }
  }

  // Schedule voiceover clips with clean auto-ducking on the beat
  let offsetSec = 0;
  for (let i = 0; i < PROMO_SCENES.length; i++) {
    const raw = voiceBuffers[i];
    const sceneDurSec = PROMO_SCENES[i].durationMs / 1000;
    if (raw) {
      try {
        const decoded = await offline.decodeAudioData(raw.slice(0));
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(voiceBus);
        const startAt = offsetSec + 0.35;
        src.start(startAt);
        if (includeBeat) {
          musicBus.gain.setTargetAtTime(0.16, startAt, 0.08);
          musicBus.gain.setTargetAtTime(0.36, startAt + Math.min(decoded.duration, sceneDurSec - 0.6), 0.14);
        }
      } catch {
        // skip undecodable clip
      }
    }
    offsetSec += sceneDurSec;
  }

  return offline.startRendering();
}

export async function exportPromoVideo(options: ExportOptions): Promise<{ blob: Blob; filename: string }> {
  const { beatStyle, voice, includeBeat, includeVoiceover, signal, onProgress } = options;
  const style = BEAT_STYLES.find((b) => b.id === beatStyle) ?? BEAT_STYLES[0];

  const voiceClips = includeVoiceover
    ? await fetchVoiceoverClips(voice, signal, onProgress)
    : PROMO_SCENES.map(() => null);

  if (signal.aborted) throw new Error('Export cancelled');
  onProgress({ phase: 'audio', percent: 22, label: 'Mixing type beat & voiceover…' });
  const mixedAudio = await renderOfflineMix(beatStyle, includeBeat, voiceClips);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const totalSec = TOTAL_PROMO_DURATION_MS / 1000;
  const totalFrames = Math.ceil(totalSec * FPS);

  // Fast path: MP4 via mp4-muxer + WebCodecs (H.264 + AAC)
  const canUseWebCodecs =
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined';

  if (canUseWebCodecs) {
    try {
      const avcCandidates = ['avc1.42001f', 'avc1.4d002a', 'avc1.640028'];
      let chosenVideoCodec: string | null = null;
      for (const codec of avcCandidates) {
        const support = await VideoEncoder.isConfigSupported({
          codec,
          width: WIDTH,
          height: HEIGHT,
          bitrate: 3_200_000,
          framerate: FPS,
        });
        if (support.supported) {
          chosenVideoCodec = codec;
          break;
        }
      }
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 128_000,
      });

      if (!chosenVideoCodec || !audioSupport.supported) {
        throw new Error('WebCodecs H.264/AAC profile unavailable in this browser.');
      }

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: { codec: 'avc', width: WIDTH, height: HEIGHT },
        audio: { codec: 'aac', sampleRate: SAMPLE_RATE, numberOfChannels: 2 },
        fastStart: 'in-memory',
      });

      let encError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encError = err instanceof Error ? err : new Error(String(err));
        },
      });
      videoEncoder.configure({
        codec: chosenVideoCodec,
        width: WIDTH,
        height: HEIGHT,
        bitrate: 3_200_000,
        framerate: FPS,
      });

      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 128_000,
      });
      if (encError) throw encError;

      // Encode planar stereo audio in 1024-sample chunks
      const left = mixedAudio.getChannelData(0);
      const right = mixedAudio.getChannelData(1);
      const chunkLen = 1024;
      for (let pos = 0; pos < mixedAudio.length; pos += chunkLen) {
        const len = Math.min(chunkLen, mixedAudio.length - pos);
        const planar = new Float32Array(len * 2);
        planar.set(left.subarray(pos, pos + len), 0);
        planar.set(right.subarray(pos, pos + len), len);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: SAMPLE_RATE,
          numberOfFrames: len,
          numberOfChannels: 2,
          timestamp: Math.round((pos / SAMPLE_RATE) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();

      // Encode video frames smoothly
      let sceneStartSec = 0;
      let sceneIdx = 0;
      for (let f = 0; f < totalFrames; f++) {
        if (signal.aborted) {
          videoEncoder.close();
          throw new Error('Export cancelled');
        }
        const globalSec = f / FPS;
        while (
          sceneIdx < PROMO_SCENES.length - 1 &&
          globalSec >= sceneStartSec + PROMO_SCENES[sceneIdx].durationMs / 1000
        ) {
          sceneStartSec += PROMO_SCENES[sceneIdx].durationMs / 1000;
          sceneIdx += 1;
        }
        const scene = PROMO_SCENES[sceneIdx];
        const localSec = globalSec - sceneStartSec;
        drawSceneFrame(
          ctx,
          scene,
          sceneIdx,
          localSec,
          scene.durationMs / 1000,
          globalSec,
          totalSec,
          style.bpm,
        );

        const frame = new VideoFrame(canvas, { timestamp: Math.round(globalSec * 1_000_000) });
        videoEncoder.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
        frame.close();

        if (f % 12 === 0 || f === totalFrames - 1) {
          onProgress({
            phase: 'encoding',
            percent: 25 + Math.round((f / totalFrames) * 73),
            label: `Encoding 720p MP4 · Scene ${scene.index}/0${PROMO_SCENES.length} (${Math.round((f / totalFrames) * 100)}%)`,
          });
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      await videoEncoder.flush();
      videoEncoder.close();
      muxer.finalize();
      onProgress({ phase: 'done', percent: 100, label: 'MP4 ready!' });
      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        filename: 'scholar-os-promo-60s.mp4',
      };
    } catch (err) {
      if (signal.aborted) throw err;
      // Fall through cleanly to MediaRecorder WebM
    }
  }

  // Fallback path: MediaRecorder WebM (video + live mixed audio stream)
  const mime =
    MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
  const dest = audioCtx.createMediaStreamDestination();
  const src = audioCtx.createBufferSource();
  src.buffer = mixedAudio;
  src.connect(dest);

  const canvasStream = canvas.captureStream(FPS);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 2_800_000 });
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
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
      const globalSec = (performance.now() - startMs) / 1000;
      if (globalSec >= totalSec) {
        recorder.stop();
        src.stop();
        resolve();
        return;
      }
      let sStart = 0;
      let idx = 0;
      while (idx < PROMO_SCENES.length - 1 && globalSec >= sStart + PROMO_SCENES[idx].durationMs / 1000) {
        sStart += PROMO_SCENES[idx].durationMs / 1000;
        idx += 1;
      }
      const sc = PROMO_SCENES[idx];
      drawSceneFrame(ctx, sc, idx, globalSec - sStart, sc.durationMs / 1000, globalSec, totalSec, style.bpm);
      onProgress({
        phase: 'encoding',
        percent: 25 + Math.round((globalSec / totalSec) * 73),
        label: `Recording WebM · Scene ${sc.index}/0${PROMO_SCENES.length} (${Math.round((globalSec / totalSec) * 100)}%)`,
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  await stopped;
  await audioCtx.close();
  const webmBlob = new Blob(chunks, { type: 'video/webm' });

  // Tier 2: Transcode WebM -> universal H.264/AAC MP4 via server ffmpeg
  try {
    onProgress({ phase: 'transcoding', percent: 94, label: 'Converting to universal MP4…' });
    const res = await fetch('/api/promo/transcode-mp4', {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm' },
      body: webmBlob,
      signal,
    });
    if (res.ok) {
      const mp4Blob = await res.blob();
      if (mp4Blob.size > 0) {
        onProgress({ phase: 'done', percent: 100, label: 'MP4 ready!' });
        return {
          blob: new Blob([mp4Blob], { type: 'video/mp4' }),
          filename: 'scholar-os-promo-60s.mp4',
        };
      }
    }
  } catch (err) {
    if (signal.aborted) throw err;
    // Graceful fallback to raw WebM if server transcode is unreachable
  }

  onProgress({ phase: 'done', percent: 100, label: 'WebM ready!' });
  return {
    blob: webmBlob,
    filename: 'scholar-os-promo-60s.webm',
  };
}
