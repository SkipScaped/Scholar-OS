// Dynamic animated canvas favicon AND animated browser tab title for Scholar OS.
// Respects prefers-reduced-motion, pauses when tab is hidden to keep CPU near zero,
// and restores both favicon and document.title cleanly on unmount.

const DEFAULT_TITLE_PHRASES = [
  'Scholar OS — Less Distraction, More Grades',
  'Scholar OS · Free Web OS & Mobile PWA',
  'Scholar OS · All Boards · Teacher LMS · AI',
  'Scholar OS · 3D STEM Labs & Scholar Code',
];

export function startAnimatedFavicon(options?: {
  darkMode?: boolean;
  offlineOnly?: boolean;
  animateTitle?: boolean;
  titlePhrases?: readonly string[];
}): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const reduced =
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  const prevHref = link.getAttribute('href');
  const prevType = link.getAttribute('type');
  const prevTitle = document.title;

  const draw = (t: number) => {
    ctx.clearRect(0, 0, size, size);

    const pulse = (Math.sin(t * 2.1) + 1) / 2;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    if (options?.offlineOnly) {
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(1, '#b45309');
    } else if (options?.darkMode === false) {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.55, '#2563eb');
      grad.addColorStop(1, '#6366f1');
    } else {
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.5 + pulse * 0.12, '#3b82f6');
      grad.addColorStop(1, '#7c3aed');
    }

    // Crisp macOS squircle tile
    const r = 16;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner specular highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dual counter-rotating orbital arcs
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 + pulse * 0.32})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 23, t * 1.4, t * 1.4 + Math.PI * 1.15);
    ctx.stroke();

    ctx.strokeStyle = `rgba(243, 172, 240, ${0.35 + (1 - pulse) * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 18.5, -t * 1.8, -t * 1.8 + Math.PI * 0.8);
    ctx.stroke();
    ctx.restore();

    // Graduation cap diamond
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(size / 2, 17);
    ctx.lineTo(47, 28.5);
    ctx.lineTo(size / 2, 40);
    ctx.lineTo(17, 28.5);
    ctx.closePath();
    ctx.fill();

    // Cap band
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(23, 34.5);
    ctx.lineTo(size / 2, 43.5);
    ctx.lineTo(41, 34.5);
    ctx.lineTo(41, 42.5);
    ctx.quadraticCurveTo(size / 2, 49, 23, 42.5);
    ctx.closePath();
    ctx.fill();

    // Glowing grade spark
    ctx.fillStyle = options?.offlineOnly ? '#fef08a' : '#fde047';
    ctx.beginPath();
    ctx.arc(47, 28.5 + Math.sin(t * 2.5) * 1.6, 3 + pulse * 0.9, 0, Math.PI * 2);
    ctx.fill();

    link!.type = 'image/png';
    link!.href = canvas.toDataURL('image/png');
  };

  draw(0);

  const restore = () => {
    if (link) {
      if (prevHref) link.setAttribute('href', prevHref);
      if (prevType) link.setAttribute('type', prevType);
    }
    document.title = prevTitle;
  };

  if (reduced) {
    return restore;
  }

  let frameCount = 0;
  // ~2.6 fps favicon animation + hidden-tab pause keeps CPU practically 0%
  const iconTimer = window.setInterval(() => {
    if (document.hidden) return;
    frameCount += 1;
    draw(frameCount * 0.28);
  }, 380);

  let titleTimer = 0;
  const shouldAnimateTitle = options?.animateTitle !== false;
  const phrases = options?.titlePhrases?.length
    ? options.titlePhrases
    : options?.offlineOnly
    ? ['Offline Ready · Scholar OS', 'Scholar OS · Local AI & Past Papers']
    : DEFAULT_TITLE_PHRASES;

  if (shouldAnimateTitle) {
    let titleIdx = 0;
    document.title = phrases[0];
    titleTimer = window.setInterval(() => {
      if (document.hidden) return;
      titleIdx = (titleIdx + 1) % phrases.length;
      document.title = phrases[titleIdx];
    }, 3600);
  }

  return () => {
    window.clearInterval(iconTimer);
    if (titleTimer) window.clearInterval(titleTimer);
    restore();
  };
}
