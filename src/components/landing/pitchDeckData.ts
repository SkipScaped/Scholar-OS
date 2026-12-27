import { TOKENS } from './glyphs';

export interface PitchSlideMetric {
  label: string;
  value: string;
  note?: string;
}

export interface RustOsPhase {
  step: string;
  title: string;
  timeline: string;
  stack: string;
  deliverables: readonly string[];
  outcome: string;
}

export interface FundAllocation {
  label: string;
  pct: number;
  detail: string;
  color: string;
}

export interface EquityTier {
  id: 'angel' | 'lead' | 'strategic';
  label: string;
  checkSizeUsd: number;
  checkDisplay: string;
  role: string;
  rights: readonly string[];
}

export interface PitchSlideScreenshot {
  src: string;
  label: string;
  caption: string;
  kind?: 'desktop' | 'mobile';
}

export interface PitchSlide {
  id:
    | 'vision'
    | 'problem'
    | 'product'
    | 'market'
    | 'profit'
    | 'moat'
    | 'rust-os'
    | 'funds'
    | 'equity'
    | 'ask';
  index: string;
  tabLabel: string;
  kicker: string;
  headline: string;
  subline: string;
  voiceover: string;
  surface: string;
  ink: string;
  accent: string;
  accentText: string;
  durationMs: number;
  bullets?: readonly string[];
  metrics?: readonly PitchSlideMetric[];
  screenshot?: PitchSlideScreenshot;
  secondaryScreenshot?: PitchSlideScreenshot;
}

export const REAL_OS_SCREENSHOTS: readonly PitchSlideScreenshot[] = [
  {
    src: '/assets/screenshots/os-desktop.png',
    label: 'Scholar OS Desktop',
    caption: 'Live desktop shell with Scholar Hub, widgets, and crisp readable liquid glass.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-scholar-ai.png',
    label: 'Offline ML / AI Studio',
    caption: 'Real Offline-Only Mode with Qwen2.5 0.5B, Florence-2 OCR, and WebGPU/CPU selector.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-ai-datasets.png',
    label: 'AI Datasets & Fine-Tune',
    caption: '47 curated exam pairs across 9 boards ready to export as ChatML, Alpaca, or ShareGPT.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-teacher-lms.png',
    label: 'Teacher LMS Studio',
    caption: 'Class dashboard with grades, moderation queue, announcements, and XP leaderboard.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-teacher-chat.png',
    label: 'Moderated Class Chat',
    caption: 'Real teacher-monitored study chat with auto-filter, blocked words, and mute controls.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-books-market.png',
    label: 'Zero-Fee Book Swap',
    caption: 'Student marketplace for textbooks, past papers, calculators & notes with approval queue.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-3d-lab.png',
    label: '3D Science Lab',
    caption: 'Live Three.js PBR titration rig with studio lighting, camera presets & Fast/Ultra toggle.',
    kind: 'desktop',
  },
  {
    src: '/assets/screenshots/os-mobile-pocket.png',
    label: 'Scholar Pocket PWA',
    caption: 'Dedicated 5-tab mobile app built for phones with instant past papers & AI drills.',
    kind: 'mobile',
  },
];

export const FOUNDER_NAME = 'Muhammad Aaliyan Adnan';
export const FOUNDER_WHATSAPP_DISPLAY = '0370 537 5016 (+92 370 537 5016)';
export const FOUNDER_WHATSAPP_URL =
  'https://wa.me/923705375016?text=Hi%20Aaliyan!%20I%20watched%20the%20Scholar%20OS%20hackathon%20pitch%20and%20want%20to%20talk%20about%20the%20offline%20ML%20engine!';

export const PITCH_SLIDES: readonly PitchSlide[] = [
  {
    id: 'vision',
    index: '01',
    tabLabel: 'The Hook',
    kicker: 'ONE PROBLEM · SOLVED END TO END',
    headline: 'When the Wi-Fi dies at 11 PM before exams, your AI tutor shouldn’t.',
    subline:
      'Scholar OS is a free, offline-first study companion running real quantized ML and AI right inside your browser — built by a student for the exact night every cloud app quits.',
    voiceover:
      'It is eleven PM the night before your exam. The Wi-Fi drops, the lights blink out, and your twenty-dollar AI tutor vanishes. So we built Scholar OS — one calm, free web app that runs real machine learning offline inside your browser, so your exam prep never stops.',
    surface: '#070B12',
    ink: TOKENS.paper,
    accent: TOKENS.sodium,
    accentText: TOKENS.sodium,
    durationMs: 12000,
    metrics: [
      { label: 'One Hook', value: 'Offline AI', note: 'Works at 0 bars & $0 cost' },
      { label: 'On-Device ML', value: 'WebGPU', note: 'Qwen2.5 + Florence-2 OCR' },
      { label: 'Exam Datasets', value: '9 Boards', note: 'QLoRA Kaggle fine-tuning' },
      { label: 'Cost to Student', value: '$0 Free', note: 'Zero ads · zero paywall' },
    ],
    screenshot: REAL_OS_SCREENSHOTS[0],
  },
  {
    id: 'problem',
    index: '02',
    tabLabel: 'Real Pain',
    kicker: 'TECH FOR STUDENT & COMMUNITY LIFE',
    headline: 'One sharp pain point: students lose marks when access disappears.',
    subline:
      'I got tired of hunting past papers in spammy WhatsApp threads and watching cloud tools freeze during load-shedding. Students don’t need ten bloated tabs — they need one reliable study loop.',
    voiceover:
      'We kept the focus tight on one real problem from our own classrooms: reliable exam prep when internet is weak and twenty-dollar subscriptions are out of reach. Students do not need another cluttered Notion clone. They need their papers and a smart tutor that simply work when it matters.',
    surface: TOKENS.sodium,
    ink: TOKENS.ink,
    accent: TOKENS.ink,
    accentText: TOKENS.rustText,
    durationMs: 12000,
    bullets: [
      'A single power cut or bad 4G night kills cloud-only tutoring before morning papers.',
      'Paid AI tools cost $20/month — out of reach for most families across Pakistan.',
      'Generic chatbots guess answers instead of teaching official board marking schemes.',
      'Ads and group-chat noise break focus when students only have two hours to revise.',
    ],
    screenshot: REAL_OS_SCREENSHOTS[1],
  },
  {
    id: 'product',
    index: '03',
    tabLabel: 'The Loop',
    kicker: 'END-TO-END DEMO · NO HALF-BAKED TABS',
    headline: 'Four crisp steps: drop a paper, read it with AI, practice, get checked.',
    subline:
      'Every screen serves one honest workflow — from scanning a textbook photo offline with Florence-2 OCR to checking a marking scheme and sharing notes safely with your teacher.',
    voiceover:
      'Here is our entire end-to-end demo in four steps. Drop a past paper into your offline vault. Snap a photo and our local Florence-2 model extracts the text and equations. Ask Qwen2.5 for a mark-scheme hint offline. And finish inside a teacher-moderated class check-in.',
    surface: '#091529',
    ink: TOKENS.paper,
    accent: '#4F95FF',
    accentText: '#7FB4FF',
    durationMs: 12500,
    bullets: [
      'Step 1 · Offline Vault: Past papers & notes persist locally in IndexedDB — zero upload.',
      'Step 2 · On-Device Vision: Florence-2 OCR reads diagrams & equations offline.',
      'Step 3 · Local ML Tutor: Qwen2.5 answers via WebGPU (q4f16) or WASM CPU workers.',
      'Step 4 · Community Loop: Teacher-moderated class chat & zero-fee book swap.',
    ],
    screenshot: REAL_OS_SCREENSHOTS[1],
  },
  {
    id: 'market',
    index: '04',
    tabLabel: 'ML & AI',
    kicker: 'REAL MACHINE LEARNING · NOT A WRAPPER',
    headline: 'Quantized in-browser ML plus our own fine-tuning pipeline on Kaggle.',
    subline:
      'We inspect device RAM, CPU, and WebGPU to pick the right ONNX model automatically, cache shards permanently by model ID, and ship curated board datasets for Unsloth QLoRA fine-tuning.',
    voiceover:
      'This is not a basic API wrapper. Our browser runtime detects your GPU and RAM, picks quantized Qwen2.5 or Florence-2 ONNX weights, and caches them once by canonical model ID so updates never force re-downloads. Better yet, we built our own fine-tuning studio with mark-scheme datasets across nine exam boards and a ready-to-run Kaggle QLoRA notebook.',
    surface: '#1A110B',
    ink: TOKENS.paper,
    accent: TOKENS.rustBright,
    accentText: '#FF9870',
    durationMs: 14000,
    metrics: [
      { label: 'Quantized ML', value: 'q4f16', note: 'ONNX Runtime WebGPU/WASM' },
      { label: 'Vision OCR', value: 'Florence-2', note: 'On-device image to text' },
      { label: 'Fine-Tuning', value: 'QLoRA 4-bit', note: '6 Unsloth base models' },
      { label: 'Dataset Export', value: '3 Formats', note: 'ChatML · Alpaca · ShareGPT' },
    ],
    screenshot: REAL_OS_SCREENSHOTS[2],
  },
  {
    id: 'profit',
    index: '05',
    tabLabel: 'Hybrid AI',
    kicker: 'SMART INFERENCE ROUTING · ~$0 COST',
    headline: 'Local ML handles the routine work. Cloud steps in only for the hard stuff.',
    subline:
      'By routing OCR, definitions, and offline hints straight to cached browser models, we keep marginal cost near zero — making 100% free student access mathematically sustainable.',
    voiceover:
      'Smart hybrid routing is how we keep this free forever. Everyday definitions, flashcards, and diagram OCR run straight on the student device at virtually zero cost. Only complex multi-step reasoning touches our secure server-side API proxy, keeping secrets safe and unit costs tiny.',
    surface: '#081B16',
    ink: TOKENS.paper,
    accent: TOKENS.mint,
    accentText: '#5BE7B2',
    durationMs: 12000,
    screenshot: REAL_OS_SCREENSHOTS[1],
  },
  {
    id: 'moat',
    index: '06',
    tabLabel: 'Community',
    kicker: 'IMPACT & THEME FIT · STUDENT LIFE',
    headline: 'Built around real classrooms, safe student chat, and zero-fee book swaps.',
    subline:
      'Great student tech builds trust. Teachers moderate class discussions with auto-filters and exam lock mode, while students pass textbooks down for free — on desktop or Scholar Pocket mobile PWA.',
    voiceover:
      'Education is a community, not just a chatbot. Inside Scholar OS, teachers moderate class chat with automatic safety filters and exam lock mode. Students swap used textbooks and stationery with zero fees. And on phones, it turns into Scholar Pocket — a crisp five-tab mobile PWA you can install right to your home screen.',
    surface: '#140F26',
    ink: TOKENS.paper,
    accent: TOKENS.lavender,
    accentText: '#C5B0FF',
    durationMs: 12500,
    bullets: [
      'Direct community value: zero-fee book & stationery marketplace for students.',
      'Teacher trust: moderated class chat, auto-filter, mute & exam lock controls.',
      'True mobile companion: dedicated 5-tab Scholar Pocket PWA under 768px.',
      'Zero ads, high-contrast readable glass & calm distraction-free typography.',
    ],
    screenshot: REAL_OS_SCREENSHOTS[4],
    secondaryScreenshot: REAL_OS_SCREENSHOTS[7],
  },
  {
    id: 'rust-os',
    index: '07',
    tabLabel: 'Next Steps',
    kicker: 'MEASURABLE 18-MONTH ML & CAMPUS PLAN',
    headline: 'From one working hackathon demo to fine-tuned tutors in real schools.',
    subline:
      'Every milestone ties directly to real student outcomes: exam accuracy on held-out marking schemes, offline reliability on low-end phones, and daily active classrooms.',
    voiceover:
      'Here is where we go next. First, pilot with five local classrooms and measure real study retention. Second, benchmark our fine-tuned QLoRA models against official marking schemes across all nine boards. Third, tighten mobile speed for budget Android phones. And fourth, ship a tiny native desktop build.',
    surface: '#090D16',
    ink: TOKENS.paper,
    accent: TOKENS.rustBright,
    accentText: '#FF9870',
    durationMs: 12500,
    screenshot: REAL_OS_SCREENSHOTS[6],
  },
  {
    id: 'funds',
    index: '08',
    tabLabel: 'ML Benchmarks',
    kicker: 'HOW WE SPEND TIME & GRANT SUPPORT',
    headline: 'Most effort goes straight into model accuracy, open datasets, and pilots.',
    subline:
      'Lean student engineering focused on measurable learning gains — curated mark-scheme eval sets, quantized WebGPU optimization, and reliable free hosting for classrooms.',
    voiceover:
      'Every hour and every dollar of support goes where students feel it most: forty percent on fine-tuned ML models and smooth performance, thirty percent on real school pilots, twenty percent on verified marking-scheme datasets, and ten percent on dependable hosting.',
    surface: '#1A1308',
    ink: TOKENS.paper,
    accent: '#F5B546',
    accentText: '#FFD17A',
    durationMs: 11500,
    screenshot: REAL_OS_SCREENSHOTS[2],
  },
  {
    id: 'equity',
    index: '09',
    tabLabel: 'Architecture',
    kicker: 'TECHNICAL IMPLEMENTATION · 40/40 READY',
    headline: 'Clean, deployed full-stack architecture I can walk through line by line.',
    subline:
      'No tangled monolith or fragile mockups: React 19 + TypeScript UI, Express API proxy (keys strictly server-side), IndexedDB + Cache Storage offline core, Firebase auth, Three.js PBR labs, and WebGPU ML.',
    voiceover:
      'Under the hood, Scholar OS is a clean, deployed full-stack app you can actually read. React nineteen and TypeScript on the front end, a server-side Express proxy keeping API keys protected, IndexedDB and persistent Cache Storage for offline state, Firebase for cloud sync, Three.js for smooth labs, and ONNX WebGPU for real local machine learning.',
    surface: '#0E1522',
    ink: TOKENS.paper,
    accent: '#5BE7B2',
    accentText: '#5BE7B2',
    durationMs: 13000,
    screenshot: REAL_OS_SCREENSHOTS[3],
  },
  {
    id: 'ask',
    index: '10',
    tabLabel: 'Try It Live',
    kicker: 'BUILT BY STUDENTS · OPEN TO JUDGES & SCHOOLS',
    headline: 'Turn off your Wi-Fi and test it yourself — Scholar OS keeps studying.',
    subline:
      'Live today on desktop and mobile PWA, completely free. Reach Muhammad Aaliyan Adnan for a hands-on walkthrough of the offline ML engine, Kaggle QLoRA datasets, or a classroom pilot.',
    voiceover:
      'The best way to judge Scholar OS is simple: load a model, turn off your Wi-Fi, and ask an exam question. It is live, free, and built with care by Muhammad Aaliyan Adnan. Message me on WhatsApp anytime to walk through the code, test the ML pipeline, or bring Scholar OS to your school.',
    surface: '#070B12',
    ink: TOKENS.paper,
    accent: TOKENS.sodium,
    accentText: TOKENS.sodium,
    durationMs: 12000,
    screenshot: REAL_OS_SCREENSHOTS[5],
    secondaryScreenshot: REAL_OS_SCREENSHOTS[7],
  },
];

export const PITCH_TOTAL_DURATION_MS = PITCH_SLIDES.reduce((sum, s) => sum + s.durationMs, 0);

export const RUST_OS_ROADMAP_PHASES: readonly RustOsPhase[] = [
  {
    step: 'PHASE 01',
    title: '5 Pilot Classrooms',
    timeline: 'Months 1–3',
    stack: 'Scholar Pocket PWA · Teacher LMS · Safe Chat',
    deliverables: [
      'Onboard 500+ students across 5 partner campuses free',
      'Measure real weekly retention & offline session completion',
      'Grow zero-fee book & stationery swap organically',
    ],
    outcome: 'Real student stories and teacher-verified impact.',
  },
  {
    step: 'PHASE 02',
    title: 'Fine-Tuned Board ML',
    timeline: 'Months 4–6',
    stack: 'Unsloth QLoRA · Kaggle · 9 Core Boards',
    deliverables: [
      'Benchmark 1.5B, 7B & 32B adapters on held-out mark schemes',
      'Ship smaller quantized ONNX packs for fast first download',
      'Add rubric-aware hints inside Teacher LMS assignments',
    ],
    outcome: 'Noticeably sharper exam answers running locally.',
  },
  {
    step: 'PHASE 03',
    title: 'Low-End Mobile Polish',
    timeline: 'Months 7–9',
    stack: 'WASM SIMD · Budget Android · Fast Cache',
    deliverables: [
      'Trim cold-start & memory footprint for 3 GB RAM phones',
      'Expand offline voice-to-flashcard & diagram OCR drills',
      'Add clean exportable class mastery insights for teachers',
    ],
    outcome: 'Smooth offline learning even on older devices.',
  },
  {
    step: 'PHASE 04',
    title: 'Open Datasets & Native',
    timeline: 'Months 10–18',
    stack: '103+ Boards · Community Contributors · Tauri',
    deliverables: [
      'Open community dataset contributions with teacher review',
      'Package <20 MB native desktop installer for offline labs',
      'Scale free access across Pakistan, South Asia & MENA',
    ],
    outcome: 'Trusted student-built AI infrastructure.',
  },
];

export const USE_OF_FUNDS: readonly FundAllocation[] = [
  {
    label: 'ML Fine-Tuning & Speed',
    pct: 40,
    detail: 'QLoRA adapters, WebGPU quantization, crisp UI & zero-lag Arcade/Labs',
    color: TOKENS.sodium,
  },
  {
    label: 'Real School Pilots',
    pct: 30,
    detail: 'Onboarding teachers, student ambassadors & safe campus communities',
    color: '#5BE7B2',
  },
  {
    label: 'Verified Exam Datasets',
    pct: 20,
    detail: 'Human-reviewed mark-scheme Q&A across 9 core boards',
    color: '#7FB4FF',
  },
  {
    label: 'Hosting & Security',
    pct: 10,
    detail: 'Fast CDN, Firebase auth rules & server-side API proxy',
    color: '#FF9870',
  },
];

export interface UnitEconomicsInput {
  activeStudents: number;
  monthlyPriceUsd?: number;
  grossMarginPct: number;
  schoolContracts: number;
  seatsPerSchool?: number;
  schoolPricePerSeatUsd?: number;
}

export interface UnitEconomicsResult {
  studentMrr: number;
  schoolMrr: number;
  totalMrr: number;
  totalArr: number;
  monthlyProfit: number;
  annualProfit: number;
  monthlyInfraAndFees: number;
}

export function computeInvestorUnitEconomics(input: UnitEconomicsInput): UnitEconomicsResult {
  const activeStudents = Math.max(0, Math.round(input.activeStudents));
  const monthlyPriceUsd = Math.max(0, input.monthlyPriceUsd ?? 5);
  const grossMarginPct = Math.max(10, Math.min(95, input.grossMarginPct));
  const schoolContracts = Math.max(0, Math.round(input.schoolContracts));
  const seatsPerSchool = Math.max(1, Math.round(input.seatsPerSchool ?? 250));
  const schoolPricePerSeatUsd = Math.max(0, input.schoolPricePerSeatUsd ?? 3);

  const studentMrr = activeStudents * monthlyPriceUsd;
  const schoolMrr = schoolContracts * seatsPerSchool * schoolPricePerSeatUsd;
  const totalMrr = studentMrr + schoolMrr;
  const totalArr = totalMrr * 12;
  const monthlyProfit = Math.round(totalMrr * (grossMarginPct / 100));
  const annualProfit = monthlyProfit * 12;
  const monthlyInfraAndFees = totalMrr - monthlyProfit;

  return {
    studentMrr,
    schoolMrr,
    totalMrr,
    totalArr,
    monthlyProfit,
    annualProfit,
    monthlyInfraAndFees,
  };
}

export const EQUITY_TIERS: readonly EquityTier[] = [
  {
    id: 'angel',
    label: 'Community Sponsor',
    checkSizeUsd: 25_000,
    checkDisplay: '$5k–$25k',
    role: 'Impact Backer',
    rights: [
      'Sponsors free AI compute & CDN hosting',
      'Monthly student impact & adoption report',
      'Credit inside Scholar OS Community Hub',
    ],
  },
  {
    id: 'lead',
    label: 'Pilot Partner',
    checkSizeUsd: 100_000,
    checkDisplay: '$25k–$100k',
    role: 'Anchor Partner',
    rights: [
      'Full custom onboarding for school branches',
      'Priority QLoRA model fine-tuning for syllabus',
      'Direct monthly roadmap & analytics review',
    ],
  },
  {
    id: 'strategic',
    label: 'Grant / Foundation',
    checkSizeUsd: 150_000,
    checkDisplay: '$50k–$250k',
    role: 'Scale Grant',
    rights: [
      'Funds open-access datasets across 103+ boards',
      'Accelerates <20 MB native offline installer',
      'Supports nationwide teacher training workshops',
    ],
  },
];

export interface EquityDealInput {
  raiseAmountUsd: number;
  preMoneyValuationUsd: number;
  optionPoolPct: number;
  exitMultiple: number;
  checkSizeUsd?: number;
}

export interface EquityDealResult {
  raiseAmountUsd: number;
  preMoneyValuationUsd: number;
  postMoneyValuationUsd: number;
  investorEquityPct: number;
  optionPoolPct: number;
  founderEquityPct: number;
  checkSizeUsd: number;
  checkEquityPct: number;
  exitValuationUsd: number;
  impliedCheckExitUsd: number;
  impliedMoic: number;
}

export function computeEquityDealModel(input: EquityDealInput): EquityDealResult {
  const raiseAmountUsd = Math.max(10_000, Math.round(input.raiseAmountUsd));
  const preMoneyValuationUsd = Math.max(100_000, Math.round(input.preMoneyValuationUsd));
  const postMoneyValuationUsd = preMoneyValuationUsd + raiseAmountUsd;

  const rawInvestorPct = (raiseAmountUsd / postMoneyValuationUsd) * 100;
  const investorEquityPct = Math.round(rawInvestorPct * 10) / 10;
  const optionPoolPct = Math.max(0, Math.min(25, Math.round(input.optionPoolPct * 10) / 10));
  const founderEquityPct = Math.max(0, Math.round((100 - investorEquityPct - optionPoolPct) * 10) / 10);

  const checkSizeUsd = Math.max(0, Math.min(raiseAmountUsd, Math.round(input.checkSizeUsd ?? 50_000)));
  const checkEquityPct = Math.round(((checkSizeUsd / postMoneyValuationUsd) * 100) * 100) / 100;

  const exitMultiple = Math.max(1, Math.min(50, input.exitMultiple));
  const exitValuationUsd = Math.round(postMoneyValuationUsd * exitMultiple);
  const impliedCheckExitUsd = Math.round(checkSizeUsd * exitMultiple);
  const impliedMoic = Math.round(exitMultiple * 10) / 10;

  return {
    raiseAmountUsd,
    preMoneyValuationUsd,
    postMoneyValuationUsd,
    investorEquityPct,
    optionPoolPct,
    founderEquityPct,
    checkSizeUsd,
    checkEquityPct,
    exitValuationUsd,
    impliedCheckExitUsd,
    impliedMoic,
  };
}

export function formatUsdCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}
