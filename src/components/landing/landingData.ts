import { TOKENS } from './glyphs';

export type PillarId =
  | 'local-ai'
  | 'scholar-code'
  | 'labs-2d3d'
  | 'finder'
  | 'app-store';

export interface HeroCycleItem {
  id: PillarId;
  desktop: string;
  mobile: readonly string[];
  caption: string;
}

export const HERO_CYCLE: readonly HeroCycleItem[] = [
  {
    id: 'local-ai',
    desktop: 'SCHOLAR OS',
    mobile: ['SCHOLAR', 'OS'],
    caption: '01 · Offline-first study desktop built for every board, curriculum, and university.',
  },
  {
    id: 'scholar-code',
    desktop: 'ALL BOARDS',
    mobile: ['ALL', 'BOARDS'],
    caption: '02 · 103 global boards, 10,000+ universities, 35 degree programs, plus any custom board.',
  },
  {
    id: 'labs-2d3d',
    desktop: 'LOCAL AI',
    mobile: ['LOCAL', 'AI'],
    caption: '03 · Qwen2.5 0.5B, Florence-2 Base (OCR), and Florence-2 Base cached once by model ID.',
  },
  {
    id: 'finder',
    desktop: 'CODE & .QNT',
    mobile: ['CODE', '& .QNT'],
    caption: '04 · Lag-free code editor, terminal, and sandboxed ScholarScript (.ss) & Quanta (.qnt) apps.',
  },
  {
    id: 'app-store',
    desktop: '2D & 3D LAB',
    mobile: ['2D & 3D', 'LAB'],
    caption: '05 · Interactive physics, optics, vectors, motion timeline, and 3D STEM labs.',
  },
];

export const TICKER_ITEMS: readonly string[] = [
  'SCHOLAR OS · 100% FREE WEB OS & MOBILE PWA',
  'BUILT BY STUDENTS, FOR STUDENTS & TEACHERS',
  '100% OFFLINE AFTER LOAD · INDEXEDDB + CACHE STORAGE',
  'ALL 9 BOARDS · O LEVEL · MATRIC · FSC · ICOM · A LEVEL · IAL · IGCSE · EDEXCEL · UNI',
  'TEACHER LMS · MONITORED CLASS CHAT · BOOKS & STATIONERY MARKET',
  'LOCAL AI · QWEN2.5 0.5B · FLORENCE-2 OCR · VISION',
  'CLOUD AI · GEMINI · CLAUDE · GROQ · OPENROUTER',
  'SCHOLAR CODE · BUILT-IN TERMINAL · SCHOLARSCRIPT (.SS) · QUANTA (.QNT)',
  'MADE BY MUHAMMAD AALIYAN ADNAN',
];

export interface CorePillar {
  id: PillarId;
  num: string;
  name: string;
  accentClass: string;
  accentBg: string;
  accentFg: string;
  heroTitle: string;
  heroSummary: string;
  cardHeading: string;
  labSubtitle: string;
  illustrationLabel: string;
  illustrationLines: readonly string[];
}

export const CORE_PILLARS: readonly CorePillar[] = [
  {
    id: 'local-ai',
    num: '01',
    name: 'Local AI',
    accentClass: 'accent-local-ai',
    accentBg: TOKENS.rust,
    accentFg: TOKENS.paper,
    heroTitle: 'On-device AI weights cached once, reused across updates.',
    heroSummary:
      'Run Qwen2.5 0.5B, Florence-2 Base (OCR), and Florence-2 Base directly on WebGPU (q4f16/fp16) or CPU (WASM). Model shards are keyed by canonical model ID and quantization — never tied to the OS version.',
    cardHeading: 'WebGPU & CPU models with persistent cache',
    labSubtitle: 'Inspect canonical cache lanes and offline-only locks (interactive preview).',
    illustrationLabel: 'CACHED ON DEVICE',
    illustrationLines: [
      'onnx-community/Qwen2.5-0.5B-Instruct',
      'onnx-community/Florence-2-base-ft',
      'onnx-community/Florence-2-base',
    ],
  },
  {
    id: 'scholar-code',
    num: '02',
    name: 'Scholar Code',
    accentClass: 'accent-scholar-code',
    accentBg: TOKENS.blue,
    accentFg: TOKENS.paper,
    heroTitle: 'Fast 60fps editor, terminal, and ScholarScript (.ss).',
    heroSummary:
      'Write notes, scripts, and interactive study widgets in a tabbed editor backed by your local virtual workspace, complete with a sandboxed .ss interpreter and step-limit protection.',
    cardHeading: 'Tabbed editor, terminal & .ss runtime',
    labSubtitle: 'Step through editing, checking, running, and publishing a .ss widget.',
    illustrationLabel: 'TERMINAL COMMANDS',
    illustrationLines: [
      'ss check pendulum.ss  -> syntax ok',
      'ss run pendulum.ss    -> sandbox ready',
      'ai summarize notes.md -> local model',
    ],
  },
  {
    id: 'labs-2d3d',
    num: '03',
    name: '2D & 3D Labs',
    accentClass: 'accent-labs-2d3d',
    accentBg: TOKENS.pink,
    accentFg: TOKENS.ink,
    heroTitle: 'Simulate physics, optics, vectors, and motion offline.',
    heroSummary:
      'Test projectile kinematics, wave interference, Snell’s law optics, and vector fields on an interactive canvas, animate keyframed motion graphics, and explore 3D STEM labs.',
    cardHeading: 'Kinematics, waves, optics & 3D STEM',
    labSubtitle: 'Switch physics presets and toggle a live wave perturbation (simulated).',
    illustrationLabel: 'LAB MODULES',
    illustrationLines: [
      '2D Motion Lab · canvas physics & timeline',
      'PhET 3D Science & CS interactive labs',
      'Desmos Graphing & scientific tools',
    ],
  },
  {
    id: 'finder',
    num: '04',
    name: 'Universal Finder',
    accentClass: 'accent-finder',
    accentBg: TOKENS.lavender,
    accentFg: TOKENS.ink,
    heroTitle: 'Open every study file type offline — zero uploads.',
    heroSummary:
      'Preview PDFs, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), CSV, Markdown, code, images, audio, video, ZIP archives, and binary files right inside Finder.',
    cardHeading: 'PDF, Word, PPT, Excel, ZIP & media',
    labSubtitle: 'Inspect how Scholar OS renders each file type directly inside your browser.',
    illustrationLabel: 'ZERO-UPLOAD VIEWERS',
    illustrationLines: [
      'PDF · DOCX · PPTX · XLSX · CSV',
      'PNG · JPG · SVG · MP3 · MP4 · WEBM',
      'ZIP · JSON · TS · PY · .SS · HEX',
    ],
  },
  {
    id: 'app-store',
    num: '05',
    name: 'Study Workflow',
    accentClass: 'accent-app-store',
    accentBg: TOKENS.green,
    accentFg: TOKENS.ink,
    heroTitle: 'Built-in App Store, notes vault, and cross-board flow.',
    heroSummary:
      'Pick your board or university once, organize notes and flashcards locally, install or publish community .ss study apps, and turn on optional cloud sync only when you want it.',
    cardHeading: 'Notes vault, .ss App Store & optional sync',
    labSubtitle: 'Trace a five-stage study session tailored to any board or degree (illustrative).',
    illustrationLabel: 'WORKSPACE APPS',
    illustrationLines: [
      'Scholar Hub · Notes Vault · Workbook',
      'Scholar App Store (.ss upload & launch)',
      'Optional Firebase & Google Workspace sync',
    ],
  },
];

export interface LocalAiModelCard {
  id: string;
  label: string;
  repo: string;
  runtime: string;
  detail: string;
}

export const LOCAL_AI_MODELS: readonly LocalAiModelCard[] = [
  {
    id: 'qwen',
    label: 'TEXT & REASONING',
    repo: 'Qwen2.5-0.5B-Instruct',
    runtime: 'WebGPU (q4f16) or CPU (WASM)',
    detail:
      'Fast on-device tutoring, summaries, code help, and ScholarScript drafting with zero internet after the initial cache.',
  },
  {
    id: 'florence-ft',
    label: 'OCR & DIAGRAMS',
    repo: 'Florence-2-base-ft',
    runtime: 'WebGPU (fp16) or CPU (q4)',
    detail:
      'Extract text, equations, and structured descriptions from slides, textbook pages, and study figures locally.',
  },
  {
    id: 'florence',
    label: 'VISION + CAPTION',
    repo: 'Florence-2-base',
    runtime: 'Multimodal image & prompt',
    detail:
      'Analyze diagrams, graphs, worksheets, and lab screenshots directly on your own machine offline.',
  },
];

export interface BoardRegionPoster {
  id: string;
  label: string;
  accent: string;
  posterSeed: string;
  catalogMode: 'boards' | 'universities' | 'degrees';
  boardGroups?: readonly string[];
  summary: string;
  sampleTitle: string;
  sampleHighlights: readonly string[];
  routedTrack: string;
}

export const BOARD_REGIONS: readonly BoardRegionPoster[] = [
  {
    id: 'intl-uk',
    label: 'International & UK',
    accent: TOKENS.blue,
    posterSeed: 'region-intl-uk',
    catalogMode: 'boards',
    boardGroups: ['International & UK-Aligned'],
    summary:
      'Cambridge (IGCSE / O Level / AS & A Level), Pearson Edexcel, AQA, OCR, WJEC, Scottish SQA, OxfordAQA, IB (MYP / DP / CP), and AP.',
    sampleTitle: 'Multi-curriculum workspace presets',
    sampleHighlights: [
      'Cambridge CAIE · Pearson Edexcel · IB DP',
      'AQA · OCR · WJEC · Scottish SQA · AP',
      'Custom subject filters & local flashcards',
    ],
    routedTrack: 'High School / Pre-University',
  },
  {
    id: 'pakistan',
    label: 'Pakistan Boards',
    accent: TOKENS.green,
    posterSeed: 'region-pakistan',
    catalogMode: 'boards',
    boardGroups: ['Pakistan'],
    summary:
      'Full coverage for FBISE (Federal Board), AKU-EB, and regional BISE boards across Punjab, Sindh, KP, Balochistan, and AJK.',
    sampleTitle: 'Matric, FSc, ICS & O/A-Level ready',
    sampleHighlights: [
      'FBISE · BISE Lahore · BISE Rawalpindi',
      'BISE Karachi (BIEK) · AKU-EB · BISE Peshawar',
      'SSC / HSSC past-paper notes & offline AI',
    ],
    routedTrack: 'High School / Pre-University',
  },
  {
    id: 'south-asia',
    label: 'India & South Asia',
    accent: TOKENS.rust,
    posterSeed: 'region-south-asia',
    catalogMode: 'boards',
    boardGroups: ['India & South Asia'],
    summary:
      'CBSE, CISCE (ICSE / ISC), NIOS, state boards, Bangladesh NCTB, Sri Lanka GCE, and Nepal NEB in one calm workspace.',
    sampleTitle: 'National & state board flexibility',
    sampleHighlights: [
      'CBSE · ICSE / ISC · NIOS · State Boards',
      'Bangladesh HSC/SSC · Sri Lanka · Nepal NEB',
      'Works cleanly when home internet drops',
    ],
    routedTrack: 'High School / Pre-University',
  },
  {
    id: 'americas-europe',
    label: 'Americas & Europe',
    accent: TOKENS.pink,
    posterSeed: 'region-americas-europe',
    catalogMode: 'boards',
    boardGroups: ['North America & Europe', 'Latin America'],
    summary:
      'US state diplomas, Canadian provincial systems (OSSD, BC, Alberta), French Baccalauréat, German Abitur, European Baccalaureate, ENEM, and more.',
    sampleTitle: 'Regional diplomas & dual-credit courses',
    sampleHighlights: [
      'OSSD · US High School · Abitur · Baccalauréat',
      'Irish Leaving Cert · Selectividad · Matura',
      'ENEM · UNAM · Latin American national tracks',
    ],
    routedTrack: 'High School / Pre-University',
  },
  {
    id: 'mena-africa-apac',
    label: 'MENA, Africa & APAC',
    accent: TOKENS.lavender,
    posterSeed: 'region-mena-africa-apac',
    catalogMode: 'boards',
    boardGroups: ['Middle East & North Africa', 'Africa', 'Asia-Pacific'],
    summary:
      'Tawjihi, Thanaweya Amma, UAE MoE, WAEC, KCSE, South African NSC, ATAR / VCE / HSC, HKDSE, Singapore-Cambridge, SPM, and NCEA.',
    sampleTitle: 'Global secondary coverage',
    sampleHighlights: [
      'WAEC · KCSE · NSC · Tawjihi · UAE MoE',
      'VCE · NSW HSC · HKDSE · SPM · NCEA',
      'Offline-first for low-bandwidth study days',
    ],
    routedTrack: 'High School / Pre-University',
  },
  {
    id: 'universities',
    label: 'Universities & Custom',
    accent: TOKENS.coral,
    posterSeed: 'region-universities',
    catalogMode: 'universities',
    summary:
      'Choose from 10,000+ indexed world universities and 35 degree programs — or type any school, board, university, or self-learner track directly.',
    sampleTitle: 'Higher education & self-learners',
    sampleHighlights: [
      '10,000+ universities · 35 degree programs',
      'Other / Custom Board fallback on Sign Up',
      'Switch track anytime in Settings > Profile',
    ],
    routedTrack: 'University / Self-Learner',
  },
];

export interface WorkflowStep {
  num: string;
  title: string;
  desc: string;
  inputLabel: string;
  inputText: string;
  outputLabel: string;
  outputText: string;
}

export const FOUR_STEPS: readonly WorkflowStep[] = [
  {
    num: '01',
    title: 'Pick your board or degree',
    desc: 'Select High School, University, or Self-Learner during sign-up. Search 103 boards, 10,000+ universities, or type a custom board.',
    inputLabel: 'YOU CHOOSE',
    inputText: 'Track, board/university & subjects',
    outputLabel: 'OS ADAPTS',
    outputText: 'Tailored workspace & study profile',
  },
  {
    num: '02',
    title: 'Study offline first',
    desc: 'Every note, flashcard, PDF, PowerPoint, Word document, and code file lives inside local IndexedDB storage.',
    inputLabel: 'YOU ADD',
    inputText: 'Notes, slides, worksheets & code',
    outputLabel: 'YOU KEEP',
    outputText: 'Instant access with zero internet',
  },
  {
    num: '03',
    title: 'Cache local AI once',
    desc: 'Download Qwen2.5 and Florence-2 models into version-independent cache storage and reuse weights across updates.',
    inputLabel: 'YOU PICK',
    inputText: 'WebGPU (q4f16) or CPU (WASM)',
    outputLabel: 'YOU GET',
    outputText: 'Private, repeatable offline inference',
  },
  {
    num: '04',
    title: 'Build, simulate & sync',
    desc: 'Run 2D/3D labs, build .ss study helpers in Scholar Code, and optionally enable Firebase or Google Workspace sync.',
    inputLabel: 'OPTIONAL',
    inputText: 'Drive, Docs, Calendar toggles',
    outputLabel: 'YOUR CONTROL',
    outputText: 'Stay 100% local or sync on demand',
  },
];

export interface FinderFormatItem {
  ext: string;
  category: string;
  engine: string;
  note: string;
  status: string;
}

export const FINDER_FORMATS: readonly FinderFormatItem[] = [
  { ext: 'PDF', category: 'Documents', engine: 'Built-in PDF preview', note: 'Past papers, textbooks, and syllabuses rendered locally.', status: 'Offline' },
  { ext: 'DOCX', category: 'Word', engine: 'Client-side XML parser', note: 'Readable formatted paragraphs, headings, and lists.', status: 'Offline' },
  { ext: 'PPTX', category: 'Slides', engine: 'Slide deck extractor', note: 'Step through lecture decks slide by slide in Finder.', status: 'Offline' },
  { ext: 'XLSX', category: 'Sheets', engine: 'Spreadsheet grid view', note: 'Inspect lab tables, formulas, and CSV datasets cleanly.', status: 'Offline' },
  { ext: 'CODE', category: 'Source', engine: 'Scholar Code viewer', note: 'JS, TS, Python, HTML, CSS, JSON, Markdown, and .ss files.', status: 'Offline' },
  { ext: 'IMAGE', category: 'Visuals', engine: 'Native crisp preview', note: 'PNG, JPG, WebP, GIF, and SVG diagrams.', status: 'Offline' },
  { ext: 'MEDIA', category: 'Audio / Video', engine: 'Local HTML5 player', note: 'Recorded lectures in MP3, WAV, MP4, and WebM.', status: 'Offline' },
  { ext: 'ZIP', category: 'Archives', engine: 'Archive inspector', note: 'Browse contents of study bundles without external apps.', status: 'Offline' },
];

export const PATREON_INCLUDED: readonly string[] = [
  '100% free for every student and teacher — no paywall, no license key required, zero forced lockouts',
  'Installable Web OS & Scholar Pocket mobile PWA (Android, iOS Safari, Windows, macOS, Linux, ChromeOS)',
  'Built-in Teacher LMS with attendance, assignments, rubrics, moderated class chat & campus book/stationery market',
  'All boards & curricula worldwide: O Level, Matric, FSc, ICom, AS/A Level, IAL, IGCSE, Edexcel, Pakistani & global universities',
  'AI Datasets & Fine-Tune Studio with downloadable ChatML/Alpaca/ShareGPT datasets & Kaggle QLoRA notebook',
  'On-device local AI (Qwen2.5 0.5B, Florence-2 OCR & Vision) with persistent version-independent cache',
  'Scholar Code IDE, 2D/3D STEM Labs, Universal Offline Finder, Notes Vault, Workbook & Pomodoro Study-Maxer',
];

export interface StudentImpactPillar {
  num: string;
  metric: string;
  title: string;
  detail: string;
  accent: string;
}

export const STUDENT_IMPACT_PILLARS: readonly StudentImpactPillar[] = [
  {
    num: '01',
    metric: 'ZERO ADS',
    title: 'Less Distraction, More Grades',
    detail: 'No social feeds, autoplay loops, or spam past-paper popups. One calm desk built purely for active recall, mark-scheme drills, and deep focus.',
    accent: 'var(--blue)',
  },
  {
    num: '02',
    metric: '9+103 BOARDS',
    title: 'Every Student, Every Syllabus',
    detail: 'O Level, Matric, FSc, ICom, AS/A Level, IAL, IGCSE, Edexcel, Pakistani universities, plus 103 global boards and 10,000+ universities indexed.',
    accent: 'var(--green)',
  },
  {
    num: '03',
    metric: '100% FREE',
    title: 'Equity Across Every Household',
    detail: 'No $20/month AI paywalls locking students out. Offline-first AI, Scholar Pocket mobile PWA, Teacher LMS, and VS Code Web run free everywhere.',
    accent: 'var(--rust)',
  },
  {
    num: '04',
    metric: 'SAFE CAMPUS',
    title: 'Teacher-Guided Learning',
    detail: 'Teachers moderate class chat with auto-filters, exam lockouts, timetables, rubrics, and student book/stationery swaps in one trusted hub.',
    accent: 'var(--lavender)',
  },
];

export interface FocusComparisonRow {
  area: string;
  scattered: string;
  scholarOs: string;
}

export const DISTRACTION_VS_FOCUS_ROWS: readonly FocusComparisonRow[] = [
  {
    area: 'Past Papers & Notes',
    scattered: 'Buried across WhatsApp groups & ad-heavy PDF mirrors',
    scholarOs: 'Instant offline Finder vault organized by board, year & subject',
  },
  {
    area: 'Exam Tutoring',
    scattered: '$20/mo generic chatbots that ignore board mark schemes',
    scholarOs: 'Free board-tuned AI + QLoRA fine-tuning datasets & offline WebGPU',
  },
  {
    area: 'Power / Wi-Fi Drops',
    scattered: 'Cloud tabs freeze right before morning exams',
    scholarOs: 'IndexedDB + cached local AI keeps every tool live offline',
  },
  {
    area: 'Coding & Practicals',
    scattered: 'Heavy desktop installs slow down older student laptops',
    scholarOs: 'In-browser 3D STEM labs + Scholar Code & one-click vscode.dev',
  },
  {
    area: 'Classroom & Books',
    scattered: 'Unmoderated chats & overpriced printed past-paper bundles',
    scholarOs: 'Teacher-moderated chat + zero-fee campus books & stationery swap',
  },
];

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQS: readonly FaqItem[] = [
  {
    q: 'Is Scholar OS only for O Level students?',
    a: 'No. Scholar OS is built for all boards, curricula, universities, and independent learners worldwide. During sign-up you can pick from 103 indexed boards (including Cambridge, Edexcel, IB, AP, FBISE, all major BISE boards, CBSE, ICSE, WAEC, ATAR, OSSD, Abitur, and more), 10,000+ universities, 35 degree programs, or enter any custom board.',
  },
  {
    q: 'Is Scholar OS really free for students and teachers?',
    a: 'Yes — Scholar OS is 100% free. It is a web-based OS and installable mobile PWA built by students, for students and teachers worldwide. Open the app on desktop or install Scholar Pocket on your phone with zero paywall and no license key required.',
  },
  {
    q: 'How can teachers use Scholar OS in classrooms?',
    a: 'Teachers get the built-in Teacher LMS Studio right inside Scholar OS: create classes for any exam board, track attendance and rubric grades, manage assignments, moderate student class chat with safety filters, approve student book/stationery listings, and publish timetables, polls, and resources.',
  },
  {
    q: 'Does it work on mobile phones as a real app?',
    a: 'Yes. On screens under 768px, Scholar OS automatically launches Scholar Pocket — a dedicated 5-tab mobile PWA (Today, Papers, AI Tutor, Campus, More) designed for touch screens. You can install it to your home screen on Android or iOS Safari and switch back to the full Desktop OS anytime.',
  },
  {
    q: 'How can I support, partner with, or invest in Scholar OS?',
    a: 'If you want to support server hosting, pilot Scholar OS at your school, or discuss partnerships, contact founder Muhammad Aaliyan Adnan directly on WhatsApp at 0370 537 5016 (+92 370 537 5016) or via the optional Patreon page.',
  },
  {
    q: 'Will my downloaded AI models re-download when the app updates?',
    a: 'No. Local AI weights (Qwen2.5-0.5B-Instruct, Florence-2-base-ft, and Florence-2-base) are cached by canonical model ID and quantization rather than the app version number, and the app requests persistent browser storage. Clearing cache is always an explicit manual button.',
  },
  {
    q: 'Does it really work with zero internet?',
    a: 'Yes. Notes, flashcards, Finder files, code files, Quanta (.qnt) & ScholarScript (.ss) apps, and cached local AI models all run offline using IndexedDB and browser Cache Storage. You can also flip Offline-Only Mode on inside Scholar AI to block outgoing requests.',
  },
  {
    q: 'What can I build with ScholarScript (.ss) and Quanta (.qnt)?',
    a: 'Scholar Code ships with two sandboxed languages with step protection so loops never freeze the browser: ScholarScript (.ss) for interactive mini-apps and Quanta (.qnt) with first-class physical units, pipelines, calculus helpers, pattern matching, and inline plots. Publish your creations to the Community App Store.',
  },
  {
    q: 'Who built Scholar OS?',
    a: 'Scholar OS is built by Muhammad Aaliyan Adnan — by students, for students and teachers. Your notes and files stay on your device by default, with optional Google Drive backup you control inside Settings.',
  },
];
