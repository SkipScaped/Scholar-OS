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

  // Right Panel: Sleek Frosted Frame with REAL Live Scholar OS Screenshot + Key Metrics Strip
  args.push(
    '-fill', cardFill,
    '-stroke', cardStroke,
    '-strokewidth', '2',
    '-draw', `roundrectangle ${rx},${ry} ${rx + rw},${ry + rh} 24,24`,
    '-stroke', 'none',
    '-fill', slide.accent,
    '-draw', `roundrectangle ${rx + 42},${ry} ${rx + rw - 42},${ry + 6} 3,3`,
  );

  const shotPath = slide.screenshot
    ? path.resolve(process.cwd(), 'public', slide.screenshot.src.replace(/^\/+/, ''))
    : null;
  const secondaryPath = slide.secondaryScreenshot
    ? path.resolve(process.cwd(), 'public', slide.secondaryScreenshot.src.replace(/^\/+/, ''))
    : null;
  const hasShot = Boolean(shotPath && fs.existsSync(shotPath));

  const winX = rx + 26;
  const winY = ry + 26;
  const winW = rw - 52;
  const winH = 498;
  const chromeH = 38;
  const imgW = winW;
  const imgH = winH - chromeH;

  if (hasShot && slide.screenshot) {
    // Window frame chrome
    args.push(
      '-fill', '#0B1120',
      '-stroke', 'rgba(255,255,255,0.22)',
      '-strokewidth', '1.5',
      '-draw', `roundrectangle ${winX},${winY} ${winX + winW},${winY + winH} 14,14`,
      '-stroke', 'none',
      '-fill', '#FF5F57', '-draw', `circle ${winX + 20},${winY + 19} ${winX + 25},${winY + 19}`,
      '-fill', '#FEBC2E', '-draw', `circle ${winX + 38},${winY + 19} ${winX + 43},${winY + 19}`,
      '-fill', '#28C840', '-draw', `circle ${winX + 56},${winY + 19} ${winX + 61},${winY + 19}`,
      '-font', FONT_MONO, '-pointsize', '14', '-fill', 'rgba(255,255,255,0.82)',
      '-annotate', `+${winX + 76}+${winY + 11}`,
      escapeDrawText(`LIVE SCHOLAR OS  ·  ${slide.screenshot.label.toUpperCase()}`),
      '-stroke', 'rgba(255,255,255,0.12)', '-strokewidth', '1',
      '-draw', `line ${winX},${winY + chromeH} ${winX + winW},${winY + chromeH}`,
      '-stroke', 'none',
    );

    // Compact live highlights bar beneath the screenshot
    const stripY = winY + winH + 18;
    const stripTitleY = stripY + 6;
    const boxY = stripY + 36;
    const boxH = 104;

    const captionLines = wrapLines(slide.screenshot.caption, 94, 1);
    args.push(
      '-font', FONT_MONO, '-pointsize', '12', '-fill', slide.accentText,
      '-annotate', `+${winX}+${stripTitleY + 2}`,
      escapeDrawText(captionLines[0] ?? slide.screenshot.label),
    );

    const stripItems =
      slide.metrics && slide.metrics.length > 0
        ? slide.metrics.slice(0, 4).map((m) => ({ v: m.value, l: m.label }))
        : slide.id === 'profit'
        ? [
            { v: '$0 / query', l: 'Local WebGPU ML' },
            { v: 'On-Device', l: 'Florence-2 OCR' },
            { v: 'Key-Safe', l: 'Express Proxy' },
            { v: '$0 Free', l: 'Student Access' },
          ]
        : slide.id === 'rust-os'
        ? RUST_OS_ROADMAP_PHASES.slice(0, 4).map((p) => ({ v: p.timeline, l: p.title }))
        : slide.id === 'funds'
        ? USE_OF_FUNDS.slice(0, 4).map((u) => ({ v: `${u.pct}%`, l: u.label.split(' ')[0] }))
        : slide.id === 'equity'
        ? [
            { v: 'React 19', l: '+ TypeScript UI' },
            { v: 'Express', l: 'API Key Proxy' },
            { v: 'WebGPU', l: 'ONNX Runtime' },
            { v: 'Three.js', l: 'PBR 3D Labs' },
          ]
        : slide.id === 'problem'
        ? [
            { v: '11 PM', l: 'Wi-Fi Dies' },
            { v: '$20/mo', l: 'Cloud Paywall' },
            { v: '9 Boards', l: 'Mark Schemes' },
            { v: 'Zero Ads', l: 'Calm Focus' },
          ]
        : slide.id === 'product'
        ? [
            { v: 'Step 01', l: 'Offline Vault' },
            { v: 'Step 02', l: 'Florence-2 OCR' },
            { v: 'Step 03', l: 'Qwen2.5 Tutor' },
            { v: 'Step 04', l: 'Safe Class Chat' },
          ]
        : [
            { v: 'Safe Chat', l: 'Teacher Moderated' },
            { v: '0% Fee', l: 'Book & Gear Swap' },
            { v: '5-Tab PWA', l: 'Scholar Pocket' },
            { v: 'Live Now', l: 'Try Offline Free' },
          ];

    const gap = 10;
    const bw = Math.floor((winW - gap * (stripItems.length - 1)) / stripItems.length);
    stripItems.forEach((it, i) => {
      const bx = winX + i * (bw + gap);
      args.push(
        '-fill', itemBg,
        '-stroke', i === 0 ? slide.accent : cardStroke,
        '-strokewidth', i === 0 ? '2' : '1.2',
        '-draw', `roundrectangle ${bx},${boxY} ${bx + bw},${boxY + boxH} 12,12`,
        '-stroke', 'none',
        '-font', FONT_MONO, '-pointsize', '21', '-fill', slide.accentText,
        '-annotate', `+${bx + 14}+${boxY + 24}`, escapeDrawText(it.v),
        '-font', FONT_BOLD, '-pointsize', '15', '-fill', slide.ink,
        '-annotate', `+${bx + 14}+${boxY + 62}`, escapeDrawText(it.l),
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

  // Composite real Scholar OS desktop screenshot (+ optional floating Scholar Pocket mobile shot)
  if (hasShot && shotPath) {
    const compArgs: string[] = [
      outPath,
      '(',
      shotPath,
      '-resize', `${imgW}x${imgH}^`,
      '-gravity', 'North',
      '-extent', `${imgW}x${imgH}`,
      ')',
      '-gravity', 'NorthWest',
      '-geometry', `+${winX}+${winY + chromeH}`,
      '-composite',
    ];

    if (secondaryPath && fs.existsSync(secondaryPath)) {
      const pw = 148;
      const ph = 312;
      const pxPos = winX + winW - pw - 16;
      const pyPos = winY + winH - ph - 12;
      compArgs.push(
        '-fill', '#050810',
        '-stroke', '#FFFFFF',
        '-strokewidth', '3',
        '-draw', `roundrectangle ${pxPos - 5},${pyPos - 5} ${pxPos + pw + 5},${pyPos + ph + 5} 18,18`,
        '-stroke', 'none',
        '(',
        secondaryPath,
        '-resize', `${pw}x${ph}^`,
        '-gravity', 'North',
        '-extent', `${pw}x${ph}`,
        ')',
        '-gravity', 'NorthWest',
        '-geometry', `+${pxPos}+${pyPos}`,
        '-composite',
      );
    }

    compArgs.push(outPath);
    execFileSync('convert', compArgs, { stdio: 'inherit' });
  }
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
