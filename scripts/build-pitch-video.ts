import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import {
  FOUNDER_NAME,
  FOUNDER_WHATSAPP_DISPLAY,
  PITCH_SLIDES,
  RUST_OS_ROADMAP_PHASES,
  USE_OF_FUNDS,
  type PitchSlide,
} from '../src/components/landing/pitchDeckData';

const W = 1920;
const H = 1080;
const OUT_MP4 = path.resolve(process.cwd(), 'public/assets/scholar-os-bazaar-pitch.mp4');

const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf';
const FONT_MONO_REG = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf';

function wrapLines(text: string, maxChars: number, maxLines = 4): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (test.length > maxChars && current) {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
      current = word;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function escapeDrawText(s: string): string {
  // ImageMagick caption/draw single-quote escape
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function isHexLight(ink: string): boolean {
  return ink.toUpperCase() === '#0A0A0A';
}

function renderSlidePng(slide: PitchSlide, idx: number, outPath: string): void {
  const isLight = isHexLight(slide.ink);
  const cardFill = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(18,22,34,0.88)';
  const cardStroke = isLight ? 'rgba(10,10,10,0.22)' : 'rgba(255,255,255,0.20)';
  const mutedInk = isLight ? 'rgba(10,10,10,0.72)' : 'rgba(255,255,255,0.74)';
  const subBarBg = isLight ? 'rgba(10,10,10,0.92)' : 'rgba(5,7,12,0.88)';
  const headerPillBg = isLight ? 'rgba(10,10,10,0.09)' : 'rgba(255,255,255,0.10)';
  const itemBg = isLight ? 'rgba(10,10,10,0.06)' : 'rgba(255,255,255,0.06)';

  const padX = 96;
  const rx = 1030;
  const ry = 166;
  const rw = 794;
  const rh = 690;

  const args: string[] = [
    '-size', `${W}x${H}`,
    `xc:${slide.surface}`,
    '-gravity', 'NorthWest',
    // Subtle architectural grid dots/accent circles for hackathon aesthetic depth
    '-fill', isLight ? 'rgba(10,10,10,0.045)' : 'rgba(255,255,255,0.032)',
    '-draw', `circle 1480,380 1480,860`,
    '-draw', `circle 260,840 260,1200`,
    '-stroke', isLight ? 'rgba(10,10,10,0.10)' : 'rgba(255,255,255,0.06)',
    '-strokewidth', '1',
    '-fill', 'none',
    '-draw', `line 96,114 ${W - 96},114`,
    '-draw', `line 96,${H - 186} ${W - 96},${H - 186}`,
    '-stroke', 'none',
    // Crisp Neo-Swiss header badge
    '-fill', headerPillBg,
    '-stroke', cardStroke,
    '-strokewidth', '1.5',
    '-draw', `rectangle ${padX},46 ${padX + 448},92`,
    '-stroke', 'none',
    '-fill', slide.accent,
    '-draw', `rectangle ${padX + 14},62 ${padX + 28},76`,
    '-font', FONT_MONO,
    '-pointsize', '18',
    '-fill', slide.ink,
    '-annotate', `+${padX + 44}+59`, 'SCHOLAR OS  ·  HACKATHON DECK',
  ];

  // Top-right progress pills
  const pillGap = 8;
  const pillW = 34;
  const totalPillsW = PITCH_SLIDES.length * pillW + (PITCH_SLIDES.length - 1) * pillGap;
  let px = W - padX - totalPillsW - 115;
  for (let i = 0; i < PITCH_SLIDES.length; i++) {
    args.push(
      '-fill',
      i <= idx ? slide.accent : isLight ? 'rgba(10,10,10,0.16)' : 'rgba(255,255,255,0.16)',
      '-draw',
      `roundrectangle ${px},64 ${px + pillW},72 4,4`,
    );
    px += pillW + pillGap;
  }

  // Slide index label
  args.push(
    '-font', FONT_MONO,
    '-pointsize', '19',
    '-fill', slide.accentText,
    '-gravity', 'NorthEast',
    '-annotate', `+${padX}+57`, `${slide.index} / ${String(PITCH_SLIDES.length).padStart(2, '0')}`,
    '-gravity', 'NorthWest',
  );

  // Header divider line
  args.push(
    '-fill', cardStroke,
    '-draw', `rectangle ${padX},114 ${W - padX},116`,
  );

  // Kicker badge
  const kickerW = Math.min(820, slide.kicker.length * 12 + 44);
  args.push(
    '-fill', isLight ? 'rgba(10,10,10,0.09)' : 'rgba(255,255,255,0.08)',
    '-draw', `roundrectangle ${padX},166 ${padX + kickerW},208 8,8`,
    '-font', FONT_MONO,
    '-pointsize', '17',
    '-fill', slide.accentText,
    '-annotate', `+${padX + 18}+178`, escapeDrawText(slide.kicker),
  );

  // Headline
  const isLongHeadline = slide.headline.length > 56;
  const hLines = wrapLines(slide.headline, isLongHeadline ? 30 : 26, isLongHeadline ? 3 : 4);
  const hSize = isLongHeadline ? 46 : 54;
  const hStep = isLongHeadline ? 56 : 66;
  args.push('-font', FONT_BOLD, '-pointsize', String(hSize), '-fill', slide.ink);
  let hy = 230;
  for (const line of hLines) {
    args.push('-annotate', `+${padX}+${hy}`, escapeDrawText(line));
    hy += hStep;
  }

  // Subline
  const sLines = wrapLines(slide.subline, 54, 4);
  args.push('-font', FONT_REG, '-pointsize', '22', '-fill', mutedInk);
  let sy = hy + 18;
  for (const line of sLines) {
    args.push('-annotate', `+${padX}+${sy}`, escapeDrawText(line));
    sy += 31;
  }

  // Bullets
  if (slide.bullets && slide.bullets.length > 0) {
    let by = Math.max(sy + 26, 536);
    for (const bullet of slide.bullets) {
      const blines = wrapLines(bullet, 56, 2);
      args.push(
        '-fill', slide.accent,
        '-draw', `circle ${padX + 10},${by + 12} ${padX + 15},${by + 12}`,
        '-font', FONT_REG,
        '-pointsize', '20',
        '-fill', slide.ink,
      );
      for (const bl of blines) {
        args.push('-annotate', `+${padX + 28}+${by}`, escapeDrawText(bl));
        by += 26;
      }
      by += 13;
    }
  }

  // Right Frosted Card
  args.push(
    '-fill', cardFill,
    '-stroke', cardStroke,
    '-strokewidth', '2',
    '-draw', `roundrectangle ${rx},${ry} ${rx + rw},${ry + rh} 26,26`,
    '-stroke', 'none',
    '-fill', slide.accent,
    '-draw', `roundrectangle ${rx + 42},${ry} ${rx + rw - 42},${ry + 6} 3,3`,
  );

  const ix = rx + 46;
  const iw = rw - 92;

  if (slide.id === 'profit') {
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`, 'HYBRID ML ROUTING · MARGIN & EQUITY',
    );
    const items = [
      { l: 'Local WebGPU / WASM Inference', v: '$0 / query', pct: 0.96, c: '#5BE7B2' },
      { l: 'OCR & Vision (Florence-2 Local)', v: '100% On-Device', pct: 0.92, c: slide.accentText },
      { l: 'Server Proxy (Complex Reasoning)', v: 'API-Key Safe', pct: 0.72, c: '#7FB4FF' },
      { l: 'Student Access Price Forever', v: '$0 FREE', pct: 1.0, c: '#F3ACF0' },
    ];
    items.forEach((it, i) => {
      const yy = ry + 114 + i * 130;
      args.push(
        '-font', FONT_BOLD, '-pointsize', '22', '-fill', '#FFFFFF',
        '-annotate', `+${ix}+${yy + 8}`, it.l,
        '-font', FONT_MONO, '-pointsize', '30', '-fill', it.c,
        '-gravity', 'NorthEast',
        '-annotate', `+${W - (ix + iw)}+${yy + 2}`, it.v,
        '-gravity', 'NorthWest',
        '-fill', 'rgba(255,255,255,0.12)',
        '-draw', `rectangle ${ix},${yy + 54} ${ix + iw},${yy + 76}`,
        '-fill', it.c,
        '-draw', `rectangle ${ix},${yy + 54} ${ix + Math.max(24, Math.round(iw * it.pct))},${yy + 76}`,
      );
    });
  } else if (slide.id === 'rust-os') {
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`, '18-MONTH EXECUTION & MILESTONES',
    );
    RUST_OS_ROADMAP_PHASES.forEach((p, i) => {
      const py = ry + 88 + i * 142;
      args.push(
        '-fill', i === 0 ? 'rgba(255,152,112,0.14)' : itemBg,
        '-stroke', i === 0 ? slide.accent : cardStroke,
        '-strokewidth', i === 0 ? '2' : '1.5',
        '-draw', `roundrectangle ${ix},${py} ${ix + iw},${py + 124} 18,18`,
        '-stroke', 'none',
        '-font', FONT_MONO, '-pointsize', '15', '-fill', slide.accentText,
        '-annotate', `+${ix + 24}+${py + 18}`, `${p.step}  ·  ${p.timeline}`,
        '-font', FONT_BOLD, '-pointsize', '25', '-fill', '#FFFFFF',
        '-annotate', `+${ix + 24}+${py + 44}`, escapeDrawText(p.title),
        '-font', FONT_MONO_REG, '-pointsize', '15', '-fill', mutedInk,
        '-annotate', `+${ix + 24}+${py + 84}`, escapeDrawText(p.outcome),
      );
    });
  } else if (slide.id === 'funds') {
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`, 'CAPITAL ALLOCATION · 12-MONTH RUNWAY',
    );
    USE_OF_FUNDS.forEach((item, i) => {
      const yy = ry + 104 + i * 138;
      const bw = Math.round(iw * Math.min(1, item.pct / 42));
      args.push(
        '-font', FONT_BOLD, '-pointsize', '24', '-fill', '#FFFFFF',
        '-annotate', `+${ix}+${yy + 6}`, escapeDrawText(item.label),
        '-font', FONT_MONO, '-pointsize', '34', '-fill', item.color,
        '-gravity', 'NorthEast',
        '-annotate', `+${W - (ix + iw)}+${yy - 2}`, `${item.pct}%`,
        '-gravity', 'NorthWest',
        '-fill', 'rgba(255,255,255,0.12)',
        '-draw', `roundrectangle ${ix},${yy + 48} ${ix + iw},${yy + 72} 12,12`,
        '-fill', item.color,
        '-draw', `roundrectangle ${ix},${yy + 48} ${ix + bw},${yy + 72} 12,12`,
        '-font', FONT_REG, '-pointsize', '15', '-fill', mutedInk,
        '-annotate', `+${ix}+${yy + 86}`, escapeDrawText(item.detail),
      );
    });
  } else if (slide.id === 'equity') {
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`, 'CLEAN FULL-STACK & ML ARCHITECTURE',
    );
    const kpis = [
      { l: 'UI + Offline Core', v: 'React 19 + TS', c: '#5BE7B2' },
      { l: 'Server & Security', v: 'Express Proxy', c: '#FFFFFF' },
      { l: 'In-Browser ML/AI', v: 'ONNX WebGPU', c: '#F3ACF0' },
      { l: 'Persistence + 3D', v: 'IDB + Three.js', c: '#7FB4FF' },
    ];
    kpis.forEach((k, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const kx = ix + col * 362;
      const ky = ry + 140 + row * 214;
      args.push(
        '-fill', itemBg,
        '-stroke', cardStroke, '-strokewidth', '1.5',
        '-draw', `rectangle ${kx},${ky} ${kx + 340},${ky + 178}`,
        '-stroke', 'none',
        '-font', FONT_MONO, '-pointsize', '18', '-fill', mutedInk,
        '-annotate', `+${kx + 24}+${ky + 32}`, k.l,
        '-font', FONT_MONO, '-pointsize', '34', '-fill', k.c,
        '-annotate', `+${kx + 24}+${ky + 88}`, k.v,
      );
    });
  } else if (slide.metrics && slide.metrics.length > 0) {
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`, 'KEY HIGHLIGHTS',
    );
    slide.metrics.forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const mx = ix + col * 362;
      const my = ry + 96 + row * 270;
      args.push(
        '-fill', itemBg,
        '-stroke', cardStroke, '-strokewidth', '1.5',
        '-draw', `roundrectangle ${mx},${my} ${mx + 340},${my + 240} 20,20`,
        '-stroke', 'none',
        '-font', FONT_MONO, '-pointsize', '46', '-fill', slide.accentText,
        '-annotate', `+${mx + 26}+${my + 44}`, escapeDrawText(m.value),
        '-font', FONT_BOLD, '-pointsize', '24', '-fill', slide.ink,
        '-annotate', `+${mx + 26}+${my + 132}`, escapeDrawText(m.label),
      );
      if (m.note) {
        args.push(
          '-font', FONT_REG, '-pointsize', '19', '-fill', mutedInk,
          '-annotate', `+${mx + 26}+${my + 174}`, escapeDrawText(m.note),
        );
      }
    });
  } else if (slide.id === 'ask') {
    args.push(
      '-font', FONT_MONO, '-pointsize', '18', '-fill', slide.accent,
      '-annotate', `+${ix}+${ry + 44}`, 'HACKATHON SHOWCASE & SCHOOL PILOTS',
      '-font', FONT_BOLD, '-pointsize', '52', '-fill', '#FFFFFF',
      '-annotate', `+${ix}+${ry + 88}`, 'SCHOLAR OS',
      '-fill', itemBg,
      '-stroke', slide.accent, '-strokewidth', '2',
      '-draw', `rectangle ${ix},${ry + 186} ${ix + iw},${ry + 394}`,
      '-stroke', 'none',
      '-font', FONT_MONO, '-pointsize', '16', '-fill', mutedInk,
      '-annotate', `+${ix + 30}+${ry + 216}`, 'FOUNDER & ARCHITECT',
      '-font', FONT_BOLD, '-pointsize', '34', '-fill', '#FFFFFF',
      '-annotate', `+${ix + 30}+${ry + 258}`, FOUNDER_NAME,
      '-font', FONT_MONO, '-pointsize', '25', '-fill', slide.accent,
      '-annotate', `+${ix + 30}+${ry + 320}`, `WhatsApp · ${FOUNDER_WHATSAPP_DISPLAY}`,
      '-font', FONT_REG, '-pointsize', '22', '-fill', mutedInk,
      '-annotate', `+${ix}+${ry + 438}`, 'Built by students, for students & teachers.',
      '-annotate', `+${ix}+${ry + 474}`, '100% free Web OS + Scholar Pocket mobile PWA',
      '-annotate', `+${ix}+${ry + 510}`, 'with AI datasets, 3D labs & Teacher LMS.',
      '-fill', slide.accent,
      '-draw', `rectangle ${ix},${ry + 580} ${ix + 360},${ry + 634}`,
      '-font', FONT_BOLD, '-pointsize', '20', '-fill', '#0A0D12',
      '-annotate', `+${ix + 48}+${ry + 595}`, 'Live Free MVP Ready Today',
    );
  } else {
    const rows =
      slide.id === 'problem'
        ? [
            { num: '01', title: '11 PM Wi-Fi Drops', note: 'Cloud-only apps freeze the night before exams' },
            { num: '02', title: '$20/mo AI Paywalls', note: 'Locks students out of fair exam prep' },
            { num: '03', title: 'Wrong Answers', note: 'Generic chatbots ignore board marking schemes' },
            { num: '04', title: 'Noisy Cluttered Tabs', note: 'Ads & group chats break deep focus' },
          ]
        : slide.id === 'product'
        ? [
            { num: '01', title: 'Drop Past Paper', note: 'Stored locally in IndexedDB — zero upload' },
            { num: '02', title: 'Offline Vision OCR', note: 'Florence-2 reads textbook photos & equations' },
            { num: '03', title: 'Local ML Tutor', note: 'Qwen2.5 answers offline via WebGPU / WASM' },
            { num: '04', title: 'Safe Class Check-In', note: 'Teacher-moderated chat & free book swaps' },
          ]
        : [
            { num: '01', title: 'Safe Campus Chat', note: 'Auto-filter, mute & exam lock by teachers' },
            { num: '02', title: 'Free Book & Gear Swap', note: 'Zero-fee student textbook exchange' },
            { num: '03', title: 'Scholar Pocket PWA', note: '5-tab phone app that installs cleanly' },
            { num: '04', title: 'Readable Zero-Ad UX', note: 'High-contrast glass built for late-night study' },
          ];
    args.push(
      '-font', FONT_MONO, '-pointsize', '17', '-fill', slide.accentText,
      '-annotate', `+${ix}+${ry + 42}`,
      slide.id === 'problem'
        ? 'ONE REAL STUDENT PAIN POINT'
        : slide.id === 'product'
        ? 'THE 4-STEP END-TO-END DEMO'
        : 'IMPACT FOR STUDENT & COMMUNITY LIFE',
    );
    rows.forEach((r, i) => {
      const yy = ry + 94 + i * 138;
      args.push(
        '-fill', itemBg,
        '-stroke', i === 1 ? slide.accent : cardStroke,
        '-strokewidth', i === 1 ? '2' : '1.5',
        '-draw', `roundrectangle ${ix},${yy} ${ix + iw},${yy + 116} 18,18`,
        '-stroke', 'none',
        '-font', FONT_MONO, '-pointsize', '26', '-fill', slide.accentText,
        '-annotate', `+${ix + 24}+${yy + 24}`, r.num,
        '-font', FONT_BOLD, '-pointsize', '24', '-fill', slide.ink,
        '-annotate', `+${ix + 82}+${yy + 25}`, escapeDrawText(r.title),
        '-font', FONT_REG, '-pointsize', '19', '-fill', mutedInk,
        '-annotate', `+${ix + 82}+${yy + 66}`, escapeDrawText(r.note),
      );
    });
  }

  // Bottom frosted narration subtitle bar
  args.push(
    '-fill', subBarBg,
    '-stroke', 'rgba(255,255,255,0.14)',
    '-strokewidth', '1.5',
    '-draw', `roundrectangle ${padX},${H - 170} ${W - padX},${H - 54} 20,20`,
    '-stroke', 'none',
  );
  const capLines = wrapLines(slide.voiceover, 134, 3);
  args.push('-font', FONT_REG, '-pointsize', '19', '-fill', 'rgba(255,255,255,0.92)');
  let cy = capLines.length === 1 ? H - 124 : capLines.length === 2 ? H - 138 : H - 150;
  for (const cl of capLines) {
    args.push('-annotate', `+${padX + 30}+${cy}`, escapeDrawText(cl));
    cy += 28;
  }

  // Footer attribution + bottom progress bar
  args.push(
    '-font', FONT_MONO_REG, '-pointsize', '14', '-fill', mutedInk,
    '-annotate', `+${padX}+${H - 36}`,
    escapeDrawText(`${FOUNDER_NAME}  ·  ${FOUNDER_WHATSAPP_DISPLAY}  ·  Scholar OS Free Web OS & Mobile PWA`),
    '-fill', isLight ? 'rgba(10,10,10,0.2)' : 'rgba(255,255,255,0.18)',
    '-draw', `rectangle 0,${H - 8} ${W},${H}`,
    '-fill', slide.accent,
    '-draw', `rectangle 0,${H - 8} ${Math.round(((idx + 1) / PITCH_SLIDES.length) * W)},${H}`,
    outPath,
  );

  execFileSync('convert', args, { stdio: 'inherit' });
}

async function synthesizeSpeechMp3(text: string, outPath: string): Promise<boolean> {
  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata('en-US-AndrewNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('TTS timeout')), 20000);
      audioStream.on('data', (c: Buffer) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        resolve();
      });
      audioStream.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    tts.close();
    const buf = Buffer.concat(chunks);
    if (buf.length < 1000) return false;
    fs.writeFileSync(outPath, buf);
    return true;
  } catch (err) {
    console.warn('TTS fallback for slide:', (err as Error).message);
    return false;
  }
}

function getDurationSec(filePath: string): number {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' },
  ).trim();
  const n = Number(out);
  return Number.isFinite(n) && n > 0 ? n : 9.0;
}

async function main() {
  const pngsOnly = process.argv.includes('--pngs-only');
  const previewDir = path.join(os.tmpdir(), 'scholar-bazaar-preview');
  if (pngsOnly) {
    fs.mkdirSync(previewDir, { recursive: true });
    for (let i = 0; i < PITCH_SLIDES.length; i++) {
      const slide = PITCH_SLIDES[i];
      const pngPath = path.join(previewDir, `slide-${slide.index}.png`);
      renderSlidePng(slide, i, pngPath);
      console.log(`Rendered preview: ${pngPath}`);
    }
    return;
  }

  const ttsCacheDir = path.join(os.tmpdir(), 'scholar-bazaar-tts-cache');
  fs.mkdirSync(ttsCacheDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scholar-bazaar-mp4-'));
  console.log('Temp dir:', tmpDir);
  const segPaths: string[] = [];

  for (let i = 0; i < PITCH_SLIDES.length; i++) {
    const slide = PITCH_SLIDES[i];
    const pngPath = path.join(tmpDir, `slide-${slide.index}.png`);
    const hash = crypto.createHash('sha1').update(slide.voiceover).digest('hex').slice(0, 10);
    const mp3Path = path.join(ttsCacheDir, `voice-${slide.index}-${hash}.mp3`);
    const segPath = path.join(tmpDir, `seg-${slide.index}.mp4`);

    console.log(`[${slide.index}/${PITCH_SLIDES.length}] Rendering PNG + Neural Voiceover...`);
    renderSlidePng(slide, i, pngPath);
    let hasTts = fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 1000;
    if (!hasTts) {
      hasTts = await synthesizeSpeechMp3(slide.voiceover, mp3Path);
    } else {
      console.log('   -> using cached TTS audio');
    }
    const voiceDur = hasTts ? getDurationSec(mp3Path) : slide.durationMs / 1000;
    const durSec = Math.max(8.0, voiceDur + 1.25);

    const fadeOutStart = Math.max(0.5, durSec - 0.35).toFixed(2);
    const vf = `fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35,format=yuv420p`;

    if (hasTts) {
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loop', '1', '-i', pngPath,
          '-i', mp3Path,
          '-filter_complex', `[1:a]adelay=350|350,apad=whole_dur=${durSec.toFixed(2)},aresample=44100:first_pts=0[aout]`,
          '-map', '0:v', '-map', '[aout]',
          '-t', durSec.toFixed(2),
          '-vf', vf,
          '-r', '30',
          '-c:v', 'libx264', '-profile:v', 'main', '-level', '4.0', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '44100',
          '-video_track_timescale', '30000',
          segPath,
        ],
        { stdio: 'pipe' },
      );
    } else {
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loop', '1', '-i', pngPath,
          '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-t', durSec.toFixed(2),
          '-vf', vf,
          '-r', '30',
          '-c:v', 'libx264', '-profile:v', 'main', '-level', '4.0', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '44100',
          '-video_track_timescale', '30000',
          '-shortest',
          segPath,
        ],
        { stdio: 'pipe' },
      );
    }
    segPaths.push(segPath);
    console.log(`   -> segment ready (${durSec.toFixed(1)}s, tts=${hasTts})`);
  }

  // Concat all segments cleanly with monotonic audio timestamps and faststart
  const listPath = path.join(tmpDir, 'concat.txt');
  fs.writeFileSync(listPath, segPaths.map((p) => `file '${p}'`).join('\n'));
  fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });

  console.log('Joining all 10 Full HD segments into:', OUT_MP4);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f', 'concat', '-safe', '0', '-i', listPath,
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2',
      '-af', 'aresample=async=1:first_pts=0',
      '-movflags', '+faststart',
      OUT_MP4,
    ],
    { stdio: 'inherit' },
  );

  // Save crisp slide 01 as poster image
  const posterPath = path.resolve(process.cwd(), 'public/assets/bazaar-pitch-poster.jpg');
  const slide01Png = path.join(tmpDir, 'slide-01.png');
  execFileSync('convert', [slide01Png, '-quality', '90', posterPath], { stdio: 'inherit' });

  const stat = fs.statSync(OUT_MP4);
  const totalDur = getDurationSec(OUT_MP4);
  console.log(`DONE! Saved ${OUT_MP4} (${(stat.size / (1024 * 1024)).toFixed(2)} MB, ${totalDur.toFixed(1)}s)`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

void main();
