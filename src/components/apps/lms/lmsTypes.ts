export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface LmsStudent {
  id: string;
  name: string;
  rollNo: string;
  attendance: Record<string, AttendanceStatus>;
  scores: Record<string, number>;
  xp?: number;
  muted?: boolean;
}

export interface LmsAssignment {
  id: string;
  title: string;
  dueDate: string;
  maxMarks: number;
  rubric: string;
  submissionsCount?: number;
}

export interface LmsAnnouncement {
  id: string;
  text: string;
  date: string;
}

export type ModerationStatus = 'approved' | 'flagged' | 'hidden';

export interface LmsChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'teacher' | 'student';
  text: string;
  createdAt: string;
  status: ModerationStatus;
  flaggedReason?: string;
  pinned?: boolean;
  reportedBy?: string[];
  likes?: string[];
}

export interface LmsChatSettings {
  locked: boolean;
  autoModerate: boolean;
  requireApproval: boolean;
  blockedWords: string[];
}

export type MarketCategory =
  | 'Books'
  | 'Past Papers'
  | 'Stationery'
  | 'Calculators'
  | 'Lab Gear'
  | 'Notes';

export type MarketCondition = 'New' | 'Like New' | 'Used' | 'Fair';

export interface MarketListing {
  id: string;
  title: string;
  description: string;
  category: MarketCategory;
  condition: MarketCondition;
  pricePkr: number;
  allowSwap: boolean;
  sellerId: string;
  sellerName: string;
  sellerClass: string;
  pickupSpot: string;
  status: 'pending' | 'approved' | 'reserved' | 'sold' | 'rejected';
  interestedBuyers: string[];
  createdAt: string;
}

export interface LmsTimetableSlot {
  id: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  time: string;
  subject: string;
  room: string;
}

export interface LmsResource {
  id: string;
  title: string;
  type: 'PDF' | 'Video' | 'Link' | 'Worksheet';
  url: string;
  topic: string;
  addedAt: string;
  bookmarked?: boolean;
}

export interface LmsPollOption {
  id: string;
  label: string;
  votes: string[];
}

export interface LmsPoll {
  id: string;
  question: string;
  options: LmsPollOption[];
  active: boolean;
  createdAt: string;
}

export interface LmsClass {
  id: string;
  name: string;
  board: string;
  subject: string;
  students: LmsStudent[];
  assignments: LmsAssignment[];
  announcements: LmsAnnouncement[];
  chatMessages: LmsChatMessage[];
  chatSettings: LmsChatSettings;
  timetable: LmsTimetableSlot[];
  resources: LmsResource[];
  polls: LmsPoll[];
}

export const LMS_STORAGE_KEY = 'scholar_os_teacher_lms_v1';
export const MARKET_STORAGE_KEY = 'scholar_os_campus_market_v1';

export const DEFAULT_BLOCKED_WORDS = [
  'cheat',
  'leak',
  'answer key',
  'paper leak',
  'spam',
  'scam',
  'abuse',
  'idiot',
  'stupid',
  'whatsapp.com',
  't.me/',
];

export const DEFAULT_CHAT_SETTINGS: LmsChatSettings = {
  locked: false,
  autoModerate: true,
  requireApproval: false,
  blockedWords: DEFAULT_BLOCKED_WORDS,
};

export function checkMessageModeration(
  text: string,
  settings: LmsChatSettings,
): { status: ModerationStatus; reason?: string } {
  if (!settings.autoModerate && !settings.requireApproval) {
    return { status: 'approved' };
  }
  const lower = text.toLowerCase();
  if (settings.autoModerate) {
    for (const word of settings.blockedWords) {
      const clean = word.trim().toLowerCase();
      if (clean && lower.includes(clean)) {
        return {
          status: 'flagged',
          reason: `Matched safety filter: "${word.trim()}"`,
        };
      }
    }
    if (/(?:\+92|03\d{2})[\s-]?\d{7}/.test(text)) {
      return {
        status: 'flagged',
        reason: 'Contains a personal phone number (held for teacher review).',
      };
    }
  }
  if (settings.requireApproval) {
    return { status: 'flagged', reason: 'Manual teacher pre-approval enabled.' };
  }
  return { status: 'approved' };
}

export function normalizeClass(raw: Partial<LmsClass>): LmsClass {
  return {
    id: raw.id || `cls-${Date.now()}`,
    name: raw.name || 'Untitled Class',
    board: raw.board || 'General',
    subject: raw.subject || raw.name || 'General',
    students: Array.isArray(raw.students) ? raw.students : [],
    assignments: Array.isArray(raw.assignments) ? raw.assignments : [],
    announcements: Array.isArray(raw.announcements) ? raw.announcements : [],
    chatMessages: Array.isArray(raw.chatMessages) ? raw.chatMessages : [],
    chatSettings: {
      locked: Boolean(raw.chatSettings?.locked),
      autoModerate: raw.chatSettings?.autoModerate ?? true,
      requireApproval: Boolean(raw.chatSettings?.requireApproval),
      blockedWords:
        Array.isArray(raw.chatSettings?.blockedWords) && raw.chatSettings!.blockedWords.length > 0
          ? raw.chatSettings!.blockedWords
          : DEFAULT_BLOCKED_WORDS,
    },
    timetable: Array.isArray(raw.timetable) ? raw.timetable : [],
    resources: Array.isArray(raw.resources) ? raw.resources : [],
    polls: Array.isArray(raw.polls) ? raw.polls : [],
  };
}

export const DEFAULT_CLASSES: LmsClass[] = [
  {
    id: 'cls-olevel-phy',
    name: 'O Level Physics · Section A',
    board: 'CAIE 5054',
    subject: 'Physics',
    students: [
      {
        id: 'st-1',
        name: 'Ayesha Khan',
        rollNo: 'OL-101',
        attendance: { '2026-12-22': 'present', '2026-12-23': 'present', '2026-12-24': 'present' },
        scores: { 'asg-1': 18, 'asg-2': 24 },
        xp: 340,
      },
      {
        id: 'st-2',
        name: 'Hamza Ahmed',
        rollNo: 'OL-102',
        attendance: { '2026-12-22': 'present', '2026-12-23': 'late', '2026-12-24': 'present' },
        scores: { 'asg-1': 15, 'asg-2': 20 },
        xp: 260,
      },
      {
        id: 'st-3',
        name: 'Sara Tariq',
        rollNo: 'OL-103',
        attendance: { '2026-12-22': 'absent', '2026-12-23': 'present', '2026-12-24': 'present' },
        scores: { 'asg-1': 19, 'asg-2': 23 },
        xp: 390,
      },
    ],
    assignments: [
      {
        id: 'asg-1',
        title: 'Kinematics Past Paper Quiz (P2)',
        dueDate: '2026-12-28',
        maxMarks: 20,
        rubric: 'Correct formula (5), working steps (8), SI units & sig figs (7)',
        submissionsCount: 3,
      },
      {
        id: 'asg-2',
        title: 'Dynamics & Forces Structured Set',
        dueDate: '2027-01-04',
        maxMarks: 25,
        rubric: 'Free-body diagrams (10), F=ma calculations (15)',
        submissionsCount: 2,
      },
    ],
    announcements: [
      {
        id: 'ann-1',
        text: 'Bring calculators and 5054 past paper booklet for Friday timed mock.',
        date: '2026-12-24',
      },
    ],
    chatMessages: [
      {
        id: 'msg-1',
        senderId: 'teacher',
        senderName: 'Teacher (Moderator)',
        senderRole: 'teacher',
        text: 'Welcome to the monitored Physics 5054 study chat! Ask concept questions, share worked solutions, or coordinate textbook swaps.',
        createdAt: '2026-12-24T08:15:00.000Z',
        status: 'approved',
        pinned: true,
        likes: ['st-1', 'st-3'],
      },
      {
        id: 'msg-2',
        senderId: 'st-1',
        senderName: 'Ayesha Khan',
        senderRole: 'student',
        text: 'Does anyone remember the sign convention for deceleration in v² = u² + 2as?',
        createdAt: '2026-12-24T09:05:00.000Z',
        status: 'approved',
        likes: ['st-2'],
      },
      {
        id: 'msg-3',
        senderId: 'st-3',
        senderName: 'Sara Tariq',
        senderRole: 'student',
        text: 'If you choose initial velocity direction as positive, then deceleration uses a negative value for a!',
        createdAt: '2026-12-24T09:08:00.000Z',
        status: 'approved',
        likes: ['st-1', 'teacher'],
      },
      {
        id: 'msg-4',
        senderId: 'st-2',
        senderName: 'Hamza Ahmed',
        senderRole: 'student',
        text: 'Anyone have the paper leak for Friday quiz?',
        createdAt: '2026-12-24T09:40:00.000Z',
        status: 'flagged',
        flaggedReason: 'Matched safety filter: "paper leak"',
      },
    ],
    chatSettings: DEFAULT_CHAT_SETTINGS,
    timetable: [
      { id: 'tt-1', day: 'Mon', time: '09:00 – 09:45', subject: 'Kinematics Graphs', room: 'Lab 2' },
      { id: 'tt-2', day: 'Wed', time: '10:30 – 11:15', subject: 'Forces & Momentum', room: 'Room 104' },
      { id: 'tt-3', day: 'Fri', time: '08:30 – 09:30', subject: 'Timed 5054 Past Paper Mock', room: 'Hall B' },
    ],
    resources: [
      {
        id: 'res-1',
        title: 'CAIE 5054 Physics Formula & Units Sheet',
        type: 'PDF',
        url: 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-o-level-physics-5054/',
        topic: 'Full Syllabus',
        addedAt: '2026-12-20',
        bookmarked: true,
      },
      {
        id: 'res-2',
        title: 'Past Paper Mark Scheme Technique Guide',
        type: 'Worksheet',
        url: 'https://papacambridge.com/papers/caie/o-level-physics-5054/',
        topic: 'Exam Prep',
        addedAt: '2026-12-22',
      },
    ],
    polls: [
      {
        id: 'poll-1',
        question: 'Which topic should we revise in Friday’s extra clinic?',
        options: [
          { id: 'op-1', label: 'Kinematics v–t graphs', votes: ['st-1', 'st-2'] },
          { id: 'op-2', label: 'Moments & turning effects', votes: ['st-3'] },
          { id: 'op-3', label: 'DC circuits & resistors', votes: [] },
        ],
        active: true,
        createdAt: '2026-12-24',
      },
    ],
  },
  {
    id: 'cls-matric-cs',
    name: 'Matric 10th CS · FBISE',
    board: 'FBISE SSC-II',
    subject: 'Computer Science',
    students: [
      {
        id: 'st-4',
        name: 'Bilal Raza',
        rollNo: 'FB-201',
        attendance: { '2026-12-24': 'present' },
        scores: { 'asg-3': 16 },
        xp: 210,
      },
      {
        id: 'st-5',
        name: 'Zainab Malik',
        rollNo: 'FB-202',
        attendance: { '2026-12-24': 'present' },
        scores: { 'asg-3': 19 },
        xp: 295,
      },
    ],
    assignments: [
      {
        id: 'asg-3',
        title: 'Flowcharts & Loops Lab Worksheet',
        dueDate: '2026-12-30',
        maxMarks: 20,
        rubric: 'Correct logic (10), clean symbols & dry run table (10)',
        submissionsCount: 2,
      },
    ],
    announcements: [],
    chatMessages: [
      {
        id: 'msg-cs-1',
        senderId: 'teacher',
        senderName: 'Teacher (Moderator)',
        senderRole: 'teacher',
        text: 'Post your flowchart dry-run questions here before Wednesday lab!',
        createdAt: '2026-12-24T10:00:00.000Z',
        status: 'approved',
        pinned: true,
      },
    ],
    chatSettings: DEFAULT_CHAT_SETTINGS,
    timetable: [
      { id: 'tt-cs-1', day: 'Tue', time: '11:00 – 11:45', subject: 'C Programming Loops', room: 'Computer Lab' },
      { id: 'tt-cs-2', day: 'Thu', time: '11:00 – 11:45', subject: 'Flowcharts & Debugging', room: 'Computer Lab' },
    ],
    resources: [
      {
        id: 'res-cs-1',
        title: 'FBISE SSC-II Model Question Papers',
        type: 'Link',
        url: 'https://www.fbise.edu.pk/model-paper.php',
        topic: 'Past Papers',
        addedAt: '2026-12-23',
      },
    ],
    polls: [],
  },
];

export const DEFAULT_MARKET_LISTINGS: MarketListing[] = [
  {
    id: 'mk-1',
    title: 'O Level Physics 5054 Topical Past Papers (2015–2025)',
    description: 'Clean binding, only first 10 pages solved in light pencil. Great for May/June prep.',
    category: 'Past Papers',
    condition: 'Like New',
    pricePkr: 950,
    allowSwap: true,
    sellerId: 'st-1',
    sellerName: 'Ayesha Khan',
    sellerClass: 'O Level Physics · Section A',
    pickupSpot: 'School Library Counter',
    status: 'approved',
    interestedBuyers: ['st-2'],
    createdAt: '2026-12-24',
  },
  {
    id: 'mk-2',
    title: 'Casio fx-991EX ClassWiz Scientific Calculator',
    description: 'Original with slide cover, battery replaced last month. Ideal for CAIE & Matric.',
    category: 'Calculators',
    condition: 'Like New',
    pricePkr: 4200,
    allowSwap: false,
    sellerId: 'st-3',
    sellerName: 'Sara Tariq',
    sellerClass: 'O Level Physics · Section A',
    pickupSpot: 'Physics Lab 2 Break Time',
    status: 'approved',
    interestedBuyers: [],
    createdAt: '2026-12-23',
  },
  {
    id: 'mk-3',
    title: 'Helix Oxford Maths Set + A4 Graph Pad Bundle',
    description: 'Unopened geometry box with 2 fresh graph notebooks and 0.5mm gel pens.',
    category: 'Stationery',
    condition: 'New',
    pricePkr: 850,
    allowSwap: true,
    sellerId: 'st-5',
    sellerName: 'Zainab Malik',
    sellerClass: 'Matric 10th CS · FBISE',
    pickupSpot: 'Main Canteen Notice Board',
    status: 'approved',
    interestedBuyers: ['st-1', 'st-4'],
    createdAt: '2026-12-22',
  },
  {
    id: 'mk-4',
    title: 'Complete Handwritten Chemistry 5070 Revision Notes',
    description: 'Spiral-bound color-coded notes covering Electrolysis, Moles & Organic Chemistry.',
    category: 'Notes',
    condition: 'Used',
    pricePkr: 500,
    allowSwap: true,
    sellerId: 'st-2',
    sellerName: 'Hamza Ahmed',
    sellerClass: 'O Level Physics · Section A',
    pickupSpot: 'Room 104 After 2nd Period',
    status: 'pending',
    interestedBuyers: [],
    createdAt: '2026-12-25',
  },
];

export function loadClasses(): LmsClass[] {
  try {
    const raw = window.localStorage.getItem(LMS_STORAGE_KEY);
    if (!raw) return DEFAULT_CLASSES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CLASSES;
    return parsed.map((c) => normalizeClass(c as Partial<LmsClass>));
  } catch {
    return DEFAULT_CLASSES;
  }
}

export function loadMarketListings(): MarketListing[] {
  try {
    const raw = window.localStorage.getItem(MARKET_STORAGE_KEY);
    if (!raw) return DEFAULT_MARKET_LISTINGS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MARKET_LISTINGS;
  } catch {
    return DEFAULT_MARKET_LISTINGS;
  }
}

export function computeGradeLetter(pct: number): string {
  if (pct >= 90) return 'A*';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  return 'U';
}

export function computeAttendanceRate(student: LmsStudent): number {
  const entries = Object.values(student.attendance);
  if (entries.length === 0) return 0;
  const attended = entries.filter((s) => s === 'present' || s === 'late').length;
  return Math.round((attended / entries.length) * 100);
}
