import type { NoteItem } from '../data/scholarSeed';

export type PixelSpriteId =
  | 'claude'
  | 'owl'
  | 'bot'
  | 'flask'
  | 'terminal'
  | 'quill'
  | 'spark'
  | 'compass';

export const PIXEL_SPRITE_OPTIONS: Array<{ id: PixelSpriteId; label: string; color: string }> = [
  { id: 'claude', label: 'Clawd', color: '#e07a5f' },
  { id: 'spark', label: 'Asterisk', color: '#f59e0b' },
  { id: 'terminal', label: 'Coder', color: '#38bdf8' },
  { id: 'owl', label: 'Scholar', color: '#a78bfa' },
  { id: 'flask', label: 'Lab', color: '#34d399' },
  { id: 'bot', label: 'Grader', color: '#fb7185' },
  { id: 'quill', label: 'Writer', color: '#60a5fa' },
  { id: 'compass', label: 'Planner', color: '#2dd4bf' },
];

export interface CustomAiAgent {
  id: string;
  name: string;
  role: string;
  subject: NoteItem['subject'];
  sprite: PixelSpriteId;
  color: string;
  systemPrompt: string;
  createdAt: string;
}

export const BUILTIN_PERSONA_SPRITES: Record<string, { sprite: PixelSpriteId; color: string; role: string }> = {
  coach: { sprite: 'claude', color: '#e07a5f', role: 'All-subject tutor' },
  physics: { sprite: 'spark', color: '#38bdf8', role: 'Mechanics & waves' },
  chemistry: { sprite: 'flask', color: '#34d399', role: 'Equations & moles' },
  cs: { sprite: 'terminal', color: '#818cf8', role: 'Algorithms & code' },
  maths: { sprite: 'owl', color: '#fbbf24', role: 'Algebra & calculus' },
  grader: { sprite: 'bot', color: '#fb7185', role: 'Strict examiner' },
};

export interface AgentTemplate {
  templateId: string;
  name: string;
  role: string;
  subject: NoteItem['subject'];
  sprite: PixelSpriteId;
  color: string;
  systemPrompt: string;
}

export const AGENT_TEMPLATES: AgentTemplate[] = [
  {
    templateId: 'tpl-scholarscript',
    name: 'ScholarScript Builder',
    role: 'Writes .ss mini-apps',
    subject: 'Computer Science',
    sprite: 'terminal',
    color: '#38bdf8',
    systemPrompt:
      'You are an expert ScholarScript (.ss) engineer for Scholar OS. Write clean, working, sandboxed .ss code using let, const, fn, if/else, for/while, state.get/set, ui.panel, ui.row, ui.input, ui.slider, ui.button, ui.metric, ui.progress, ui.canvas, math.*, and notes.save. Avoid ternary operators; use if/else blocks.',
  },
  {
    templateId: 'tpl-flashcards',
    name: 'Flashcard Architect',
    role: 'Turns notes into Q&A',
    subject: 'Physics',
    sprite: 'spark',
    color: '#f59e0b',
    systemPrompt:
      'You convert study material into crisp, high-yield active-recall flashcards (Front: concise prompt; Back: mark-scheme accurate answer with key terms and units). Keep each card focused on one testable idea.',
  },
  {
    templateId: 'tpl-socratic',
    name: 'Socratic Mentor',
    role: 'Guides with hints first',
    subject: 'Mathematics',
    sprite: 'owl',
    color: '#a78bfa',
    systemPrompt:
      'You are a patient Socratic tutor. Instead of immediately handing over the full answer, give one crisp guiding question or hint at a time, confirm the student reasoning, and reveal the final worked check once they reach it.',
  },
  {
    templateId: 'tpl-lab',
    name: 'Lab & Optics Guide',
    role: '2D/3D STEM experiments',
    subject: 'Physics',
    sprite: 'flask',
    color: '#34d399',
    systemPrompt:
      'You are a practical science lab mentor. Help students design hypotheses, identify independent/dependent/control variables, calculate percentage uncertainty, plot graphs, and interpret 2D & 3D simulation data.',
  },
  {
    templateId: 'tpl-essay',
    name: 'Essay & Clarity Coach',
    role: 'Structure & feedback',
    subject: 'Computer Science',
    sprite: 'quill',
    color: '#60a5fa',
    systemPrompt:
      'You tighten academic writing, extended-response explanations, and lab reports. Point out logical gaps, suggest stronger structure (PEEL/claim-evidence-reasoning), and preserve the student voice.',
  },
  {
    templateId: 'tpl-planner',
    name: 'Exam Sprint Planner',
    role: 'Schedules & weak spots',
    subject: 'Mathematics',
    sprite: 'compass',
    color: '#2dd4bf',
    systemPrompt:
      'You build realistic spaced-repetition study plans and 25-minute Pomodoro sprints prioritized by exam proximity, syllabus weighting, and logged mistakes.',
  },
];

const VALID_SPRITES = new Set<string>(PIXEL_SPRITE_OPTIONS.map((s) => s.id));
const VALID_SUBJECTS = new Set<string>(['Physics', 'Chemistry', 'Computer Science', 'Mathematics']);

export function normalizeCustomAgents(raw: unknown): CustomAiAgent[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomAiAgent[] = [];
  for (const item of raw.slice(0, 32)) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Partial<CustomAiAgent>;
    if (typeof a.id !== 'string' || !a.id.trim() || seen.has(a.id)) continue;
    if (typeof a.name !== 'string' || !a.name.trim()) continue;
    seen.add(a.id);
    const sprite = typeof a.sprite === 'string' && VALID_SPRITES.has(a.sprite)
      ? (a.sprite as PixelSpriteId)
      : 'claude';
    out.push({
      id: a.id.trim().slice(0, 64),
      name: a.name.trim().slice(0, 40),
      role: typeof a.role === 'string' && a.role.trim() ? a.role.trim().slice(0, 48) : 'Custom agent',
      subject: typeof a.subject === 'string' && VALID_SUBJECTS.has(a.subject)
        ? (a.subject as NoteItem['subject'])
        : 'Physics',
      sprite,
      color: typeof a.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color)
        ? a.color
        : PIXEL_SPRITE_OPTIONS.find((s) => s.id === sprite)?.color ?? '#e07a5f',
      systemPrompt: typeof a.systemPrompt === 'string' && a.systemPrompt.trim()
        ? a.systemPrompt.trim().slice(0, 2000)
        : 'You are a helpful, concise study agent inside Scholar OS.',
      createdAt: typeof a.createdAt === 'string' ? a.createdAt : new Date().toISOString(),
    });
  }
  return out;
}

export function createAgentFromTemplate(tpl: AgentTemplate): CustomAiAgent {
  return {
    id: `agent-${tpl.templateId}-${Date.now().toString(36)}`,
    name: tpl.name,
    role: tpl.role,
    subject: tpl.subject,
    sprite: tpl.sprite,
    color: tpl.color,
    systemPrompt: tpl.systemPrompt,
    createdAt: new Date().toISOString(),
  };
}
