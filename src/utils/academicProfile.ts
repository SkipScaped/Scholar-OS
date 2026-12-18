import {
  CUSTOM_OPTION_ID,
  DEFAULT_BOARD_ID,
  DEGREE_PROGRAMS,
  EDUCATION_BOARDS,
  UNIVERSITIES,
  type CatalogOption,
} from '../data/academicCatalog';
import type { SubjectCode } from './scholarLogic';

export type StudentTrack = 'high-school' | 'university' | 'self-learner';

export interface AcademicProfile {
  track: StudentTrack;
  boardId: string;
  customBoard: string;
  gradeLevel: string;
  universityId: string;
  customUniversity: string;
  degreeId: string;
  customDegree: string;
  customFocus: string;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export interface WorkspaceTogglePrefs {
  drive: boolean;
  docs: boolean;
  calendar: boolean;
}

export interface AcademicProfileSummary {
  trackLabel: string;
  trackShortLabel: string;
  primaryLabel: string;
  secondaryLabel: string;
  compactLabel: string;
  isCambridgeDefault: boolean;
  isUniversity: boolean;
  isSelfLearner: boolean;
  boardLabel: string;
  universityLabel: string;
  degreeLabel: string;
  degreeGroup: string;
}

export interface TailoredStarterPrompt {
  tag: string;
  title: string;
  prompt: string;
}

export interface TailoredHubCopy {
  heading: string;
  subtitle: string;
  syllabusTabLabel: string;
  defaultExamPaper: string;
  defaultTargetGrade: string;
  emptySyllabusHint: string;
  emptyExamsHint: string;
  subjectsHeading: string;
  windowTitle: string;
}

export const TRACK_OPTIONS: Array<{
  id: StudentTrack;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'high-school',
    label: 'High School / Secondary / Pre-University',
    shortLabel: 'High School / Secondary',
    description: 'School boards, O/A Levels, IB, AP, Matric & FSc',
  },
  {
    id: 'university',
    label: 'University / Higher Education',
    shortLabel: 'University / Higher Ed',
    description: 'Undergraduate, graduate & professional degrees',
  },
  {
    id: 'self-learner',
    label: 'Self-Learner / Other / Custom',
    shortLabel: 'Self-Learner / Custom',
    description: 'Independent study, certifications & custom goals',
  },
];

export const DEFAULT_ACADEMIC_PROFILE: AcademicProfile = {
  track: 'high-school',
  boardId: DEFAULT_BOARD_ID,
  customBoard: '',
  gradeLevel: '',
  universityId: '',
  customUniversity: '',
  degreeId: '',
  customDegree: '',
  customFocus: '',
  onboardingCompleted: false,
  updatedAt: '',
};

export const DEFAULT_WORKSPACE_PREFS: WorkspaceTogglePrefs = {
  drive: false,
  docs: false,
  calendar: false,
};

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export function normalizeAcademicProfile(raw: unknown): AcademicProfile {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ACADEMIC_PROFILE };
  }
  const r = raw as Partial<AcademicProfile>;
  const track: StudentTrack =
    r.track === 'university' || r.track === 'self-learner' || r.track === 'high-school'
      ? r.track
      : 'high-school';

  const boardId = cleanText(r.boardId, 80);
  const customBoard = cleanText(r.customBoard, 120);
  const universityId = cleanText(r.universityId, 80);
  const customUniversity = cleanText(r.customUniversity, 140);
  const degreeId = cleanText(r.degreeId, 80);
  const customDegree = cleanText(r.customDegree, 120);
  const gradeLevel = cleanText(r.gradeLevel, 60);
  const customFocus = cleanText(r.customFocus, 160);

  return {
    track,
    boardId: boardId || (track === 'high-school' && !customBoard ? DEFAULT_BOARD_ID : ''),
    customBoard,
    gradeLevel,
    universityId,
    customUniversity,
    degreeId,
    customDegree,
    customFocus,
    onboardingCompleted: Boolean(r.onboardingCompleted),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt.slice(0, 64) : '',
  };
}

export function normalizeWorkspacePrefs(raw: unknown): WorkspaceTogglePrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WORKSPACE_PREFS };
  }
  const r = raw as Partial<WorkspaceTogglePrefs>;
  return {
    drive: typeof r.drive === 'boolean' ? r.drive : false,
    docs: typeof r.docs === 'boolean' ? r.docs : false,
    calendar: typeof r.calendar === 'boolean' ? r.calendar : false,
  };
}

export function getRequestedWorkspaceScopes(prefs: WorkspaceTogglePrefs): string[] {
  const scopes: string[] = [];
  if (prefs.drive) {
    scopes.push(
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.readonly',
    );
  }
  if (prefs.docs) {
    scopes.push('https://www.googleapis.com/auth/documents');
  }
  if (prefs.calendar) {
    scopes.push(
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/tasks',
    );
  }
  return scopes;
}

export interface GroupedCatalogOptions {
  group: string;
  items: CatalogOption[];
}

export function filterCatalogItems(
  items: CatalogOption[],
  query: string,
): GroupedCatalogOptions[] {
  const tokens = query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const grouped = new Map<string, CatalogOption[]>();

  for (const item of items) {
    if (tokens.length > 0) {
      const haystack = [
        item.label,
        item.shortLabel ?? '',
        item.group,
        item.subtitle ?? '',
        ...(item.keywords ?? []),
      ]
        .join(' ')
        .toLowerCase();

      const allMatch = tokens.every((tok) => haystack.includes(tok));
      if (!allMatch) continue;
    }

    const bucket = grouped.get(item.group);
    if (bucket) {
      bucket.push(item);
    } else {
      grouped.set(item.group, [item]);
    }
  }

  return Array.from(grouped.entries()).map(([group, groupItems]) => ({
    group,
    items: groupItems,
  }));
}

export function resolveCatalogLabel(
  items: CatalogOption[],
  selectedId: string,
  customValue: string,
  preferShort = false,
): { label: string; group: string } {
  if (selectedId === CUSTOM_OPTION_ID) {
    const trimmed = customValue.trim();
    return { label: trimmed, group: 'Custom' };
  }
  if (selectedId) {
    const found = items.find((item) => item.id === selectedId);
    if (found) {
      return {
        label: preferShort && found.shortLabel ? found.shortLabel : found.label,
        group: found.group,
      };
    }
    if (selectedId.startsWith('uni-w-')) {
      const formatted = selectedId
        .slice('uni-w-'.length)
        .split('-')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      if (formatted) {
        return { label: formatted, group: 'Global' };
      }
    }
  }
  if (customValue.trim()) {
    return { label: customValue.trim(), group: 'Custom' };
  }
  return { label: '', group: '' };
}

export function getAcademicProfileSummary(profile: AcademicProfile): AcademicProfileSummary {
  const trackMeta = TRACK_OPTIONS.find((t) => t.id === profile.track) ?? TRACK_OPTIONS[0];

  const boardResolved = resolveCatalogLabel(EDUCATION_BOARDS, profile.boardId, profile.customBoard, true);
  const boardFull = resolveCatalogLabel(EDUCATION_BOARDS, profile.boardId, profile.customBoard, false);
  const uniResolved = resolveCatalogLabel(UNIVERSITIES, profile.universityId, profile.customUniversity, true);
  const degResolved = resolveCatalogLabel(DEGREE_PROGRAMS, profile.degreeId, profile.customDegree, false);

  const isCambridgeDefault =
    profile.track === 'high-school' &&
    profile.boardId === DEFAULT_BOARD_ID &&
    profile.customBoard.trim() === '';

  if (profile.track === 'university') {
    const parts = [degResolved.label, uniResolved.label].filter(Boolean);
    const primaryLabel = parts.join(' · ') || 'University / Higher Education';
    const secondaryLabel = [profile.gradeLevel.trim(), trackMeta.shortLabel].filter(Boolean).join(' · ');
    return {
      trackLabel: trackMeta.label,
      trackShortLabel: trackMeta.shortLabel,
      primaryLabel,
      secondaryLabel,
      compactLabel: primaryLabel,
      isCambridgeDefault: false,
      isUniversity: true,
      isSelfLearner: false,
      boardLabel: '',
      universityLabel: uniResolved.label,
      degreeLabel: degResolved.label,
      degreeGroup: degResolved.group,
    };
  }

  if (profile.track === 'self-learner') {
    const focus = profile.customFocus.trim();
    const primaryLabel = focus || 'Self-Learner · Independent Study';
    return {
      trackLabel: trackMeta.label,
      trackShortLabel: trackMeta.shortLabel,
      primaryLabel,
      secondaryLabel: focus ? trackMeta.shortLabel : 'Custom curriculum',
      compactLabel: focus ? `Self-Learner · ${focus}` : 'Self-Learner',
      isCambridgeDefault: false,
      isUniversity: false,
      isSelfLearner: true,
      boardLabel: '',
      universityLabel: '',
      degreeLabel: '',
      degreeGroup: '',
    };
  }

  const primaryLabel = boardFull.label || 'High School / Secondary';
  const compactParts = [boardResolved.label || 'High School', profile.gradeLevel.trim()].filter(Boolean);
  return {
    trackLabel: trackMeta.label,
    trackShortLabel: trackMeta.shortLabel,
    primaryLabel,
    secondaryLabel: [profile.gradeLevel.trim(), trackMeta.shortLabel].filter(Boolean).join(' · '),
    compactLabel: compactParts.join(' · '),
    isCambridgeDefault,
    isUniversity: false,
    isSelfLearner: false,
    boardLabel: boardFull.label,
    universityLabel: '',
    degreeLabel: '',
    degreeGroup: '',
  };
}

export function getRecommendedSubjectsForProfile(profile: AcademicProfile): SubjectCode[] {
  if (profile.track !== 'university') {
    return ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];
  }
  const summary = getAcademicProfileSummary(profile);
  const group = summary.degreeGroup;
  const deg = summary.degreeLabel.toLowerCase();

  if (group === 'Computing & AI') {
    return ['Computer Science', 'Mathematics'];
  }
  if (deg.includes('chemical') || deg.includes('chemistry') || deg.includes('pharmacy')) {
    return ['Chemistry', 'Mathematics', 'Physics'];
  }
  if (group === 'Engineering') {
    return ['Physics', 'Mathematics', 'Computer Science'];
  }
  if (deg.includes('biology') || deg.includes('biotech') || deg.includes('mbbs') || deg.includes('nursing')) {
    return ['Chemistry', 'Physics'];
  }
  if (deg.includes('math') || deg.includes('statistics') || group === 'Business, Economics & Social Sciences') {
    return ['Mathematics', 'Computer Science'];
  }
  return ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];
}

export function getTailoredPersonaLabel(personaId: string, profile: AcademicProfile): string {
  const summary = getAcademicProfileSummary(profile);
  if (summary.isCambridgeDefault) {
    switch (personaId) {
      case 'coach':
        return 'O Level Coach';
      case 'physics':
        return 'Physics 5054';
      case 'chemistry':
        return 'Chemistry 5070';
      case 'cs':
        return 'CS 2210';
      case 'maths':
        return 'Maths 4024';
      case 'grader':
        return 'Mark-Scheme Grader';
      default:
        return 'Study Coach';
    }
  }

  switch (personaId) {
    case 'coach':
      return summary.isUniversity ? 'Course Coach' : 'Study Coach';
    case 'physics':
      return 'Physics';
    case 'chemistry':
      return 'Chemistry';
    case 'cs':
      return 'Computer Science';
    case 'maths':
      return 'Mathematics';
    case 'grader':
      return summary.isUniversity ? 'Rubric Grader' : 'Exam Grader';
    default:
      return 'Study Coach';
  }
}

export function buildAcademicSystemInstruction(
  basePrompt: string,
  profile: AcademicProfile,
): string {
  const summary = getAcademicProfileSummary(profile);

  if (summary.isCambridgeDefault) {
    const extra = profile.gradeLevel.trim() ? ` Student stage: ${profile.gradeLevel.trim()}.` : '';
    return `${basePrompt}${extra}`;
  }

  if (summary.isUniversity) {
    const prog = [
      summary.degreeLabel ? `program: ${summary.degreeLabel}` : '',
      summary.universityLabel ? `institution: ${summary.universityLabel}` : '',
      profile.gradeLevel.trim() ? `level: ${profile.gradeLevel.trim()}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    return `You are an accurate, concise university-level academic tutor. Student profile: University / Higher Education${prog ? ` (${prog})` : ''}. Adapt explanations, derivations, formal terminology, and assessment feedback to university rigor and the student's degree program rather than Cambridge O Level school syllabus codes. Guidance: ${basePrompt}`;
  }

  if (summary.isSelfLearner) {
    const focus = profile.customFocus.trim();
    return `You are an accurate, concise personal learning coach. Student profile: Self-Learner${focus ? ` focusing on ${focus}` : ''}. Prioritize clear conceptual intuition, worked examples, and practical mastery without assuming rigid school exam board codes unless the learner asks. Guidance: ${basePrompt}`;
  }

  const board = summary.boardLabel || 'High School / Secondary';
  const stage = profile.gradeLevel.trim() ? ` (${profile.gradeLevel.trim()})` : '';
  return `You are an accurate, concise tutor tailored to the ${board} curriculum${stage}. Adapt terminology, notation, question depth, and marking expectations to ${board} rather than Cambridge O Level codes (unless the student explicitly asks for them). Guidance: ${basePrompt}`;
}

export function getTailoredStarterPrompts(profile: AcademicProfile): TailoredStarterPrompt[] {
  const summary = getAcademicProfileSummary(profile);

  if (summary.isUniversity) {
    if (summary.degreeGroup === 'Computing & AI') {
      return [
        {
          tag: 'Algorithms',
          title: 'Recurrence & Big-O',
          prompt: 'Solve T(n) = 2T(n/2) + n using the Master Theorem and explain why merge sort achieves O(n log n) time.',
        },
        {
          tag: 'Databases',
          title: 'Normal forms (3NF / BCNF)',
          prompt: 'Explain the difference between 3NF and BCNF with a concise university-level schema example showing a decomposition.',
        },
        {
          tag: 'Machine Learning',
          title: 'Bias-variance tradeoff',
          prompt: 'Derive intuition for the bias-variance decomposition and explain how L2 regularization shifts a model along that curve.',
        },
        {
          tag: 'Operating Systems',
          title: 'Deadlock conditions',
          prompt: 'State the four Coffman conditions for deadlock and show how resource ordering prevents circular wait.',
        },
      ];
    }

    if (summary.degreeGroup === 'Engineering') {
      return [
        {
          tag: 'Calculus',
          title: 'Laplace transform ODE',
          prompt: "Use Laplace transforms to solve y'' + 3y' + 2y = 0 with y(0) = 1 and y'(0) = 0, showing each step.",
        },
        {
          tag: 'Mechanics',
          title: 'Shear & bending moment',
          prompt: 'Outline how to construct shear force and bending moment diagrams for a simply supported beam with a central point load.',
        },
        {
          tag: 'Thermodynamics',
          title: 'Carnot efficiency',
          prompt: 'Explain the four reversible stages of the Carnot cycle and prove why real heat engines cannot exceed 1 - Tc/Th.',
        },
        {
          tag: 'Linear Algebra',
          title: 'Eigenvalues & stability',
          prompt: 'Find the eigenvalues and eigenvectors of A = [[4, 1], [2, 3]] and note what sign determines dynamic system stability.',
        },
      ];
    }

    if (summary.degreeGroup === 'Business, Economics & Social Sciences') {
      return [
        {
          tag: 'Microeconomics',
          title: 'Price elasticity & revenue',
          prompt: 'Explain how price elasticity of demand determines whether a price increase raises or lowers total revenue, with a quick numeric check.',
        },
        {
          tag: 'Finance',
          title: 'NPV vs IRR',
          prompt: 'Compare Net Present Value (NPV) and Internal Rate of Return (IRR) when evaluating mutually exclusive capital projects.',
        },
        {
          tag: 'Statistics',
          title: 'Hypothesis testing',
          prompt: 'Clarify p-values, Type I error (alpha), and Type II error (beta) with a concise applied example.',
        },
        {
          tag: 'Research',
          title: 'Literature review outline',
          prompt: 'Give me a structured 5-section outline for a university-level literature review and tips for synthesizing competing studies.',
        },
      ];
    }

    if (summary.degreeGroup === 'Medicine, Health & Arts') {
      return [
        {
          tag: 'Physiology',
          title: 'Oxygen dissociation curve',
          prompt: 'Explain the Bohr effect and list the key factors that shift the oxyhemoglobin dissociation curve to the right.',
        },
        {
          tag: 'Pharmacology',
          title: 'First-order vs zero-order',
          prompt: 'Contrast first-order and zero-order drug elimination kinetics and explain why half-life stays constant in first-order kinetics.',
        },
        {
          tag: 'Biochemistry',
          title: 'Enzyme inhibition',
          prompt: 'Compare competitive and non-competitive enzyme inhibition in terms of Km, Vmax, and Lineweaver-Burk plots.',
        },
        {
          tag: 'Study Strategy',
          title: 'Case-based revision',
          prompt: 'Create a high-yield checklist for turning lecture slides into active-recall clinical or design critique flashcards.',
        },
      ];
    }

    return [
      {
        tag: summary.degreeLabel || 'University',
        title: 'Proof & derivation walkthrough',
        prompt: `Walk me through a clear step-by-step framework for solving proof-based exam problems in ${summary.degreeLabel || 'my degree courses'}.`,
      },
      {
        tag: 'Quantitative',
        title: 'Differential equations review',
        prompt: 'Compare separable, first-order linear (integrating factor), and exact ODEs with one quick identification rule for each.',
      },
      {
        tag: 'Research',
        title: 'Summarize a paper',
        prompt: 'Give me a repeatable template to read, critique, and extract methodology, findings, and limitations from an academic paper.',
      },
      {
        tag: 'Exam Prep',
        title: 'Midterm study sprint',
        prompt: 'Build a focused 7-day active-recall revision schedule for a university midterm covering 6 lecture weeks.',
      },
    ];
  }

  if (summary.isSelfLearner) {
    const focus = profile.customFocus.trim() || 'a new technical topic';
    return [
      {
        tag: 'Roadmap',
        title: '4-week learning plan',
        prompt: `Design a practical 4-week self-study roadmap for ${focus}, with milestones and one mini-project per week.`,
      },
      {
        tag: 'Concept Check',
        title: 'Feynman explanation',
        prompt: `Explain the single most important foundational concept in ${focus} simply, then quiz me with 3 short questions.`,
      },
      {
        tag: 'Practice',
        title: 'Build vs memorize',
        prompt: 'Help me turn a chapter of notes into hands-on practice drills and spaced-repetition flashcards.',
      },
      {
        tag: 'Debugging',
        title: 'Spot my blind spots',
        prompt: `List the top 5 common misconceptions beginners run into when studying ${focus} and how to avoid them.`,
      },
    ];
  }

  if (!summary.isCambridgeDefault) {
    const boardShort = resolveCatalogLabel(EDUCATION_BOARDS, profile.boardId, profile.customBoard, true).label || 'Board';
    return [
      {
        tag: `${boardShort} · Physics`,
        title: 'Electromagnetic induction',
        prompt: `Explain Faraday's law and Lenz's law with a clear ${boardShort}-style worked exam example of a magnet dropped through a coil.`,
      },
      {
        tag: `${boardShort} · Chemistry`,
        title: 'Titration & stoichiometry',
        prompt: `25.0 cm³ of 0.12 mol/dm³ NaOH is neutralized by 15.0 cm³ of H2SO4. Find the concentration of the acid step by step using ${boardShort} exam style.`,
      },
      {
        tag: `${boardShort} · CS`,
        title: 'Array min/max algorithm',
        prompt: 'Write a clean algorithm/pseudocode routine to find the highest and lowest score in a list of 10 marks, and trace it briefly.',
      },
      {
        tag: `${boardShort} · Maths`,
        title: 'Quadratic turning point',
        prompt: 'Complete the square for y = 2x^2 - 12x + 11, find the minimum turning point, and sketch how to verify the axis of symmetry.',
      },
    ];
  }

  return [
    {
      tag: 'Physics 5054',
      title: 'Electromagnetic induction',
      prompt: 'Explain Faraday law and Lenz law with one 3-mark O Level example of a magnet dropped into a coil.',
    },
    {
      tag: 'Chemistry 5070',
      title: 'Titration moles',
      prompt: '25.0 cm³ of 0.12 mol/dm³ NaOH is neutralized by 15.0 cm³ of H2SO4. Find the concentration of the acid step by step.',
    },
    {
      tag: 'CS 2210',
      title: 'Pseudocode array scan',
      prompt: 'Write a short Cambridge 2210 pseudocode procedure to find the highest and lowest score in an array of 10 marks.',
    },
    {
      tag: 'Maths 4024',
      title: 'Quadratic turning point',
      prompt: 'Complete the square for y = 2x^2 - 12x + 11 and state the coordinates of the minimum point.',
    },
  ];
}

export function getTailoredHubCopy(profile: AcademicProfile): TailoredHubCopy {
  const summary = getAcademicProfileSummary(profile);

  if (summary.isUniversity) {
    return {
      heading: 'University Study Hub',
      subtitle: summary.primaryLabel + (profile.gradeLevel.trim() ? ` · ${profile.gradeLevel.trim()}` : ''),
      syllabusTabLabel: 'Course Units',
      defaultExamPaper: 'Midterm / Final',
      defaultTargetGrade: 'A / 4.0',
      emptySyllabusHint: 'Pin units in Course Units or add upcoming exam dates to track this semester.',
      emptyExamsHint: 'No exam dates added yet. Add your upcoming midterms, finals, or deadlines in Pre-Exam.',
      subjectsHeading: `Active Study Tracks (${summary.degreeLabel || 'University'})`,
      windowTitle: 'Scholar Hub · University',
    };
  }

  if (summary.isSelfLearner) {
    return {
      heading: 'Personal Learning Hub',
      subtitle: profile.customFocus.trim()
        ? `Self-Learner · ${profile.customFocus.trim()}`
        : 'Self-Learner · Custom Curriculum & Milestones',
      syllabusTabLabel: 'Topics',
      defaultExamPaper: 'Milestone / Assessment',
      defaultTargetGrade: '90%+',
      emptySyllabusHint: 'Pin reference topics or add target dates to keep your independent study on track.',
      emptyExamsHint: 'No dates added yet. Add your upcoming target milestones or assessments in Pre-Exam.',
      subjectsHeading: 'Active Study Areas (Self-Learner)',
      windowTitle: 'Scholar Hub · Personal',
    };
  }

  if (!summary.isCambridgeDefault) {
    const boardShort = resolveCatalogLabel(EDUCATION_BOARDS, profile.boardId, profile.customBoard, true).label || 'Board';
    return {
      heading: `${boardShort} Command Center`,
      subtitle: [summary.boardLabel, profile.gradeLevel.trim()].filter(Boolean).join(' · '),
      syllabusTabLabel: 'Syllabus Ref',
      defaultExamPaper: 'Board Paper 1',
      defaultTargetGrade: 'A+',
      emptySyllabusHint: `Pin chapters in Syllabus Ref or add your upcoming ${boardShort} exam dates.`,
      emptyExamsHint: `No exam dates added yet. Add your upcoming ${boardShort} exam papers in Pre-Exam.`,
      subjectsHeading: `Currently Studying Subjects (${boardShort})`,
      windowTitle: `Scholar Hub · ${boardShort}`,
    };
  }

  return {
    heading: 'O Level Command Center',
    subtitle: 'Cambridge GCE O Level (2025–2027) · 5054 Physics · 5070 Chemistry · 2210 CS · 4024 Maths',
    syllabusTabLabel: 'GCE Syllabus',
    defaultExamPaper: '5054/12 MCQ',
    defaultTargetGrade: 'A*',
    emptySyllabusHint: 'Pin chapters in GCE Syllabus to track what you are studying right now.',
    emptyExamsHint: 'No exam dates added yet. Add your upcoming O Level papers in Pre-Exam.',
    subjectsHeading: 'Currently Studying Subjects (2025–2027 GCE O Level)',
    windowTitle: 'Scholar Hub · O Level Command',
  };
}
