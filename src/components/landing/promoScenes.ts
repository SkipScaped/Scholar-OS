import { TOKENS } from './glyphs';

export interface PromoScene {
  id: string;
  index: string;
  title: string;
  kicker: string;
  headline: string;
  subline: string;
  voiceover: string;
  surface: string;
  ink: string;
  accent: string;
  accentText: string;
  durationMs: number;
}

export const PROMO_ATTRIBUTION_URL = 'https://trelvynq.ai.studio/';
export const PROMO_ATTRIBUTION_TEXT =
  'This video was made using an agent provided by trelvynq.ai.studio';

export const PROMO_SCENES: readonly PromoScene[] = [
  {
    id: 'chaos',
    index: '01',
    title: 'Focus',
    kicker: 'THE PROBLEM',
    headline: 'Stop juggling ten apps just to revise.',
    subline: 'Browser tabs, PDFs, notes, code, and AI chats scatter your focus every single night.',
    voiceover:
      'Stop juggling ten different apps just to revise. Scattered tabs, lost PDFs, and clunky tools kill your focus.',
    surface: TOKENS.sodium,
    ink: TOKENS.ink,
    accent: TOKENS.ink,
    accentText: TOKENS.rustText,
    durationMs: 7500,
  },
  {
    id: 'desktop',
    index: '02',
    title: 'One OS',
    kicker: 'SCHOLAR OS BETA',
    headline: 'One calm desktop built for deep study.',
    subline: 'Notes, flashcards, universal Finder, vertical browser, IDE, and labs live side by side.',
    voiceover:
      'Meet Scholar OS. One calm, fast desktop workspace where your notes, files, browser, and study tools finally belong together.',
    surface: TOKENS.ink,
    ink: TOKENS.paper,
    accent: TOKENS.sodium,
    accentText: TOKENS.sodium,
    durationMs: 7500,
  },
  {
    id: 'offline',
    index: '03',
    title: 'Offline',
    kicker: 'LOCAL-FIRST STORAGE',
    headline: 'Zero Wi-Fi? Everything still runs.',
    subline: 'Your files, code, downloads vault, and flashcards stay cached locally inside your device.',
    voiceover:
      'Internet drops before exams? No problem. Your notes, past papers, downloads vault, and flashcards stay offline on your device.',
    surface: '#0C1F1A',
    ink: TOKENS.paper,
    accent: TOKENS.mint,
    accentText: '#5BE7B2',
    durationMs: 7500,
  },
  {
    id: 'ai',
    index: '04',
    title: 'AI Suite',
    kicker: 'CLOUD + ON-DEVICE AI',
    headline: 'Gemini Hydrogen, Claude, ChatGPT — plus local AI.',
    subline: 'Switch between cloud reasoning and cached Qwen2.5 & Florence-2 models with zero re-downloads.',
    voiceover:
      'Study with Gemini Hydrogen, Claude, and ChatGPT online, or run Qwen 2.5 and Florence 2 completely offline with persistent caching.',
    surface: '#171129',
    ink: TOKENS.paper,
    accent: TOKENS.lavender,
    accentText: '#C5B0FF',
    durationMs: 7500,
  },
  {
    id: 'code',
    index: '05',
    title: 'Code',
    kicker: 'SCHOLAR CODE & TERMINAL',
    headline: 'Write code, inspect files, and run commands.',
    subline: 'Tabbed IDE with Quanta (.qnt), ScholarScript (.ss), Rust previews, and a Linux-compat terminal.',
    voiceover:
      'Build real projects inside Scholar Code, complete with an integrated Linux-style terminal, Quanta, ScholarScript, and Rust tooling.',
    surface: '#0D192E',
    ink: TOKENS.paper,
    accent: '#4F95FF',
    accentText: '#7FB4FF',
    durationMs: 7500,
  },
  {
    id: 'labs',
    index: '06',
    title: '3D Labs',
    kicker: 'INTERACTIVE STEM',
    headline: 'See physics, optics, and math come alive.',
    subline: '2D kinematics, wave simulations, graphing calculator, and lighting-rich 3D STEM labs.',
    voiceover:
      'Turn hard concepts into visual intuition with interactive 2D motion labs, graphing tools, and real-time 3D science simulations.',
    surface: '#1D1508',
    ink: TOKENS.paper,
    accent: '#F5B546',
    accentText: '#FFD17A',
    durationMs: 7500,
  },
  {
    id: 'boards',
    index: '07',
    title: 'Boards',
    kicker: 'GLOBAL ACCESS',
    headline: '103 boards. 10,000+ unis. One $5 pass.',
    subline: 'Cambridge, Edexcel, IB, AP, FBISE, BISE, CBSE, and custom degrees — locked to your device.',
    voiceover:
      'Made for students everywhere. One hundred and three boards, over ten thousand universities, and every subject for five dollars a month.',
    surface: '#1F110B',
    ink: TOKENS.paper,
    accent: TOKENS.rustBright,
    accentText: '#FF9870',
    durationMs: 7500,
  },
  {
    id: 'outro',
    index: '08',
    title: 'Credits',
    kicker: 'START TODAY · PUBLIC BETA',
    headline: 'Scholar OS — Study without limits.',
    subline: PROMO_ATTRIBUTION_TEXT,
    voiceover:
      'Scholar OS. The full native OS is still in active development. This video was made using an agent provided by trelvynq dot ai dot studio.',
    surface: TOKENS.ink,
    ink: TOKENS.paper,
    accent: TOKENS.sodium,
    accentText: TOKENS.sodium,
    durationMs: 7500,
  },
];

export const TOTAL_PROMO_DURATION_MS = PROMO_SCENES.reduce((sum, s) => sum + s.durationMs, 0);
