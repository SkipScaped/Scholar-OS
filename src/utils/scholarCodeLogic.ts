import { getAcademicProfileSummary, type AcademicProfile } from './academicProfile';
import type { NoteItem } from '../data/scholarSeed';
import type { HealthDayLog, HealthGoals } from './utilityAppHelpers';

import { checkScholarScript, createStarterScholarScript, runScholarScript } from './scholarScript';
import { QUANTA_BUILTINS, QUANTA_KEYWORDS, QUANTA_STARTER_TEMPLATES } from './quantaLang';

export type CodeFileLanguage =
  | 'scholarscript'
  | 'quanta'
  | 'rust'
  | 'shell'
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'pseudocode'
  | 'markdown'
  | 'json'
  | 'html'
  | 'css'
  | 'text';

export interface CodeWorkspaceFile {
  id: string;
  path: string;
  name: string;
  language: CodeFileLanguage;
  content: string;
  updatedAt: string;
}

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'number'
  | 'comment'
  | 'operator'
  | 'heading'
  | 'key';

export interface CodeToken {
  text: string;
  kind: TokenKind;
}

export function detectCodeLanguage(filename: string): CodeFileLanguage {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.ss')) return 'scholarscript';
  if (lower.endsWith('.qnt')) return 'quanta';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.sh') || lower.endsWith('.bash') || lower.endsWith('.zsh')) return 'shell';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.pseudo') || lower.endsWith('.psc')) return 'pseudocode';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.json') || lower.endsWith('.toml')) return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  return 'text';
}

export function formatLanguageLabel(lang: CodeFileLanguage): string {
  switch (lang) {
    case 'scholarscript':
      return 'ScholarScript (.ss)';
    case 'quanta':
      return 'Quanta (.qnt)';
    case 'rust':
      return 'Rust (.rs)';
    case 'shell':
      return 'Shell (.sh)';
    case 'typescript':
      return 'TypeScript';
    case 'javascript':
      return 'JavaScript';
    case 'python':
      return 'Python';
    case 'pseudocode':
      return 'Pseudocode';
    case 'markdown':
      return 'Markdown';
    case 'json':
      return 'JSON';
    case 'html':
      return 'HTML';
    case 'css':
      return 'CSS';
    default:
      return 'Plain Text';
  }
}

/**
 * Normalize a virtual workspace relative path, removing traversal segments,
 * leading/trailing slashes, backslashes, and control characters.
 */
export function sanitizeWorkspacePath(raw: string): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '/')
    .replace(/^~\/?/, '')
    .replace(/^\/workspace\/?/, '')
    .trim();

  const segments: string[] = [];
  for (const part of cleaned.split('/')) {
    const seg = part.trim();
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      segments.pop();
      continue;
    }
    if (/^[A-Za-z0-9._+\- ()]{1,80}$/.test(seg)) {
      segments.push(seg);
    }
  }
  return segments.join('/').slice(0, 180);
}

export function basenameOf(relPath: string): string {
  const parts = relPath.split('/').filter(Boolean);
  return parts[parts.length - 1] || relPath;
}

export function dirnameOf(relPath: string): string {
  const parts = relPath.split('/').filter(Boolean);
  if (parts.length <= 1) return '';
  return parts.slice(0, -1).join('/');
}

export function createDefaultCodeFiles(): CodeWorkspaceFile[] {
  const ts = '2026-01-15T09:00:00.000Z';
  return [
    {
      id: 'code-hello-ss',
      path: 'hello_app.ss',
      name: 'hello_app.ss',
      language: 'scholarscript',
      updatedAt: ts,
      content: createStarterScholarScript('Study Pulse'),
    },
    {
      id: 'code-main-py',
      path: 'main.py',
      name: 'main.py',
      language: 'python',
      updatedAt: ts,
      content: `# Projectile motion helper (2D kinematics)
import math

GRAVITY = 9.81

def flight_summary(speed_ms: float, angle_deg: float) -> dict:
    rad = math.radians(angle_deg)
    vx = speed_ms * math.cos(rad)
    vy = speed_ms * math.sin(rad)
    time_of_flight = (2 * vy) / GRAVITY
    max_height = (vy ** 2) / (2 * GRAVITY)
    horizontal_range = vx * time_of_flight
    return {
        "time_s": round(time_of_flight, 2),
        "max_height_m": round(max_height, 2),
        "range_m": round(horizontal_range, 2),
    }

if __name__ == "__main__":
    print(flight_summary(24.0, 42.0))
`,
    },
    {
      id: 'code-bsearch-pseudo',
      path: 'binary_search.pseudo',
      name: 'binary_search.pseudo',
      language: 'pseudocode',
      updatedAt: ts,
      content: `// Iterative Binary Search on a sorted 1D array
FUNCTION BinarySearch(List : ARRAY, Target : INTEGER, Size : INTEGER) RETURNS INTEGER
    DECLARE Low, High, Mid : INTEGER
    Low <- 0
    High <- Size - 1

    WHILE Low <= High DO
        Mid <- (Low + High) DIV 2
        IF List[Mid] = Target THEN
            RETURN Mid
        ELSE
            IF List[Mid] < Target THEN
                Low <- Mid + 1
            ELSE
                High <- Mid - 1
            ENDIF
        ENDIF
    ENDWHILE

    RETURN -1
ENDFUNCTION
`,
    },
    {
      id: 'code-index-ts',
      path: 'index.ts',
      name: 'index.ts',
      language: 'typescript',
      updatedAt: ts,
      content: `// Weighted grade projection utility
export interface Assessment {
  title: string;
  score: number;
  maxScore: number;
  weight: number;
}

export function weightedPercent(items: Assessment[]): number {
  const totalWeight = items.reduce((sum, a) => sum + a.weight, 0);
  if (totalWeight <= 0) return 0;
  const weighted = items.reduce(
    (sum, a) => sum + (a.score / Math.max(1, a.maxScore)) * a.weight,
    0,
  );
  return Number(((weighted / totalWeight) * 100).toFixed(1));
}
`,
    },
    {
      id: 'code-quanta-kinematics',
      path: QUANTA_STARTER_TEMPLATES[0]?.filename || 'kinematics.qnt',
      name: QUANTA_STARTER_TEMPLATES[0]?.filename || 'kinematics.qnt',
      language: 'quanta',
      updatedAt: ts,
      content: QUANTA_STARTER_TEMPLATES[0]?.code || 'bind v = 20 @ m / 4 @ s\nemit("v = {v}")\n',
    },
    {
      id: 'code-study-md',
      path: 'notes/study_plan.md',
      name: 'study_plan.md',
      language: 'markdown',
      updatedAt: ts,
      content: `# Weekly Study Checklist

- [ ] Review binary search & merge sort trace tables
- [ ] Practice 2D elastic collision momentum equations
- [ ] Test Snell's law total internal reflection in 2D & Motion Lab
- [ ] Run \`models\` and \`sync-status\` in the terminal below

Tip: Try \`ai explain binary search\` right inside the terminal.
`,
    },
  ];
}

export function normalizeCodeFiles(raw: unknown): CodeWorkspaceFile[] {
  if (!Array.isArray(raw) || raw.length === 0) return createDefaultCodeFiles();
  const seen = new Set<string>();
  const out: CodeWorkspaceFile[] = [];
  for (const item of raw.slice(0, 120)) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Partial<CodeWorkspaceFile>;
    const rel = sanitizeWorkspacePath(typeof f.path === 'string' ? f.path : typeof f.name === 'string' ? f.name : '');
    if (!rel || seen.has(rel)) continue;
    seen.add(rel);
    const name = basenameOf(rel);
    out.push({
      id: typeof f.id === 'string' && f.id.trim() ? f.id.slice(0, 80) : `code-${rel.replace(/[^a-zA-Z0-9]/g, '-')}`,
      path: rel,
      name,
      language: detectCodeLanguage(name),
      content: typeof f.content === 'string' ? f.content.slice(0, 120_000) : '',
      updatedAt: typeof f.updatedAt === 'string' ? f.updatedAt : new Date().toISOString(),
    });
  }
  return out.length > 0 ? out : createDefaultCodeFiles();
}

const JS_TS_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'function', 'return', 'const', 'let', 'var',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'try',
  'catch', 'finally', 'throw', 'new', 'class', 'extends', 'implements', 'interface',
  'type', 'enum', 'async', 'await', 'of', 'in', 'as', 'typeof', 'void', 'true', 'false',
  'null', 'undefined', 'this',
]);

const PY_KEYWORDS = new Set([
  'import', 'from', 'as', 'def', 'return', 'class', 'if', 'elif', 'else', 'for', 'while',
  'break', 'continue', 'pass', 'in', 'not', 'and', 'or', 'is', 'try', 'except', 'finally',
  'raise', 'with', 'lambda', 'yield', 'True', 'False', 'None', 'async', 'await', 'print',
]);

const PSEUDO_KEYWORDS = new Set([
  'FUNCTION', 'ENDFUNCTION', 'PROCEDURE', 'ENDPROCEDURE', 'DECLARE', 'CONSTANT', 'ARRAY',
  'OF', 'RETURNS', 'RETURN', 'CALL', 'INPUT', 'OUTPUT', 'IF', 'THEN', 'ELSE', 'ENDIF',
  'CASE', 'OTHERWISE', 'ENDCASE', 'FOR', 'TO', 'STEP', 'NEXT', 'WHILE', 'DO', 'ENDWHILE',
  'REPEAT', 'UNTIL', 'AND', 'OR', 'NOT', 'DIV', 'MOD', 'TRUE', 'FALSE', 'TYPE', 'ENDTYPE',
  'BYREF', 'BYVAL', 'OPENFILE', 'CLOSEFILE', 'READFILE', 'WRITEFILE',
]);

const SS_KEYWORDS = new Set([
  'let', 'const', 'fn', 'return', 'if', 'else', 'for', 'in', 'while',
  'break', 'continue', 'true', 'false', 'null', 'and', 'or', 'not',
]);

const RS_KEYWORDS = new Set([
  'fn', 'let', 'mut', 'const', 'pub', 'struct', 'enum', 'impl', 'trait', 'for', 'in',
  'while', 'loop', 'if', 'else', 'match', 'return', 'break', 'continue', 'use', 'mod',
  'crate', 'super', 'self', 'Self', 'where', 'as', 'ref', 'move', 'async', 'await',
  'unsafe', 'extern', 'type', 'true', 'false', 'Some', 'None', 'Ok', 'Err', 'println',
]);

const SH_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case',
  'esac', 'export', 'source', 'echo', 'cd', 'ls', 'cat', 'mkdir', 'rm', 'cp', 'mv',
  'grep', 'curl', 'wget', 'cargo', 'rustc', 'wine', 'chmod', 'exit',
]);

const TYPE_WORDS = new Set([
  'string', 'number', 'boolean', 'unknown', 'any', 'never', 'Promise', 'Record', 'Array',
  'Map', 'Set', 'Math', 'Number', 'String', 'Boolean', 'Object', 'Date', 'int', 'float',
  'str', 'bool', 'dict', 'list', 'tuple', 'INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN',
  'ui', 'state', 'math', 'notes', 'console', 'window', 'text', 'ctx', 'num', 'len', 'range', 'round', 'fixed',
]);

/**
 * Fast, single-line, zero-dependency syntax tokenizer returning safe React-ready
 * token spans (never produces HTML strings).
 */
export function tokenizeLine(line: string, language: CodeFileLanguage): CodeToken[] {
  if (!line) return [{ text: ' ', kind: 'plain' }];
  if (language === 'text') return [{ text: line, kind: 'plain' }];

  if (language === 'markdown') {
    if (/^\s*#{1,6}\s/.test(line)) return [{ text: line, kind: 'heading' }];
    const tokens: CodeToken[] = [];
    const regex = /(`[^`]+`|\*\*[^*]+\*\*|^\s*-\s\[[ xX]\])/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ text: line.slice(last, m.index), kind: 'plain' });
      const val = m[0];
      tokens.push({
        text: val,
        kind: val.startsWith('`') ? 'string' : val.startsWith('**') ? 'keyword' : 'type',
      });
      last = regex.lastIndex;
    }
    if (last < line.length) tokens.push({ text: line.slice(last), kind: 'plain' });
    return tokens.length > 0 ? tokens : [{ text: line, kind: 'plain' }];
  }

  if (language === 'json') {
    const tokens: CodeToken[] = [];
    const regex = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ text: line.slice(last, m.index), kind: 'plain' });
      if (m[1]) {
        tokens.push({ text: m[1], kind: m[2] ? 'key' : 'string' });
        if (m[2]) tokens.push({ text: m[2], kind: 'operator' });
      } else if (m[3]) {
        tokens.push({ text: m[3], kind: 'keyword' });
      } else {
        tokens.push({ text: m[0], kind: 'number' });
      }
      last = regex.lastIndex;
    }
    if (last < line.length) tokens.push({ text: line.slice(last), kind: 'plain' });
    return tokens;
  }

  const isPy = language === 'python';
  const isPseudo = language === 'pseudocode';
  const isSs = language === 'scholarscript';
  const isQnt = language === 'quanta';
  const isRs = language === 'rust';
  const isSh = language === 'shell';
  const commentPattern = isPy || isSh ? '#.*$' : isSs || isQnt ? '//.*$|#.*$|/\\*.*?\\*/' : '//.*$|/\\*.*?\\*/';
  const regex = new RegExp(
    `(${commentPattern})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(\\d+(?:\\.\\d+)?)\\b|\\b([A-Za-z_][A-Za-z0-9_]*)\\b|(\\|>|\\.\\.=|\\.\\.|<-|->|<=|>=|===|!==|==|!=|=>|\\*\\*|\\+=|-=|\\*=|/=|::|@)`,
    'g',
  );
  const kwSet = isRs
    ? RS_KEYWORDS
    : isSh
    ? SH_KEYWORDS
    : isQnt
    ? QUANTA_KEYWORDS
    : isSs
    ? SS_KEYWORDS
    : isPy
    ? PY_KEYWORDS
    : isPseudo
    ? PSEUDO_KEYWORDS
    : JS_TS_KEYWORDS;

  const tokens: CodeToken[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(line)) !== null) {
    if (m.index > last) tokens.push({ text: line.slice(last, m.index), kind: 'plain' });
    if (m[1]) {
      tokens.push({ text: m[1], kind: 'comment' });
    } else if (m[2]) {
      tokens.push({ text: m[2], kind: 'string' });
    } else if (m[3]) {
      tokens.push({ text: m[3], kind: 'number' });
    } else if (m[4]) {
      const word = m[4];
      const kind: TokenKind = kwSet.has(word)
        ? 'keyword'
        : (isQnt && QUANTA_BUILTINS.has(word)) || TYPE_WORDS.has(word)
        ? 'type'
        : 'plain';
      tokens.push({ text: word, kind });
    } else if (m[5]) {
      tokens.push({ text: m[5], kind: 'operator' });
    }
    last = regex.lastIndex;
  }
  if (last < line.length) tokens.push({ text: line.slice(last), kind: 'plain' });
  return tokens;
}

export interface ParsedTerminalCommand {
  cmd: string;
  args: string[];
  rest: string;
}

export function parseTerminalCommand(raw: string): ParsedTerminalCommand {
  const trimmed = raw.trim();
  if (!trimmed) return { cmd: '', args: [], rest: '' };
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        parts.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current) parts.push(current);

  const cmd = (parts[0] || '').toLowerCase();
  const args = parts.slice(1);
  const firstSpace = trimmed.search(/\s/);
  const rest = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  return { cmd, args, rest };
}

export interface TerminalContext {
  cwd: string; // '' for /workspace, 'notes' for /workspace/notes
  files: CodeWorkspaceFile[];
  notes: NoteItem[];
  profile: AcademicProfile;
  displayName: string;
  aiEngine: string;
  localHfModelId: string;
  localVisionModelId: string;
  localHfDevice: string;
  offlineOnlyMode: boolean;
  isOnline: boolean;
  loadedModelStatus: string;
  loadedModelId: string;
  loadedDevice: string | null;
  cachedModelIds: string[];
  signedInEmail: string | null;
  pendingSyncKeys: string[];
  todayHealthLog?: HealthDayLog;
  healthGoals: HealthGoals;
  downloads?: Array<{ id: string; name: string; sizeBytes: number; content: string; mimeType: string; ext: string; dataUrl?: string }>;
  now?: Date;
}

export interface TerminalExecResult {
  lines: Array<{ text: string; tone?: 'normal' | 'muted' | 'accent' | 'success' | 'error' }>;
  clear?: boolean;
  nextCwd?: string;
  nextFiles?: CodeWorkspaceFile[];
  openFilePath?: string;
  runSsPath?: string;
  asyncAiPrompt?: string;
  asyncDownloadUrl?: string;
  inspectExeId?: string;
  openVscodePanel?: boolean;
}

function resolveRelPath(cwd: string, target: string): string {
  const raw = target.trim();
  if (!raw || raw === '.' || raw === './') return cwd;
  if (raw === '/' || raw === '~' || raw === '/workspace' || raw === '/workspace/') return '';
  if (raw.startsWith('/workspace/')) return sanitizeWorkspacePath(raw);
  if (raw.startsWith('/')) return sanitizeWorkspacePath(raw.slice(1));
  return sanitizeWorkspacePath(cwd ? `${cwd}/${raw}` : raw);
}

export const TERMINAL_COMMANDS = [
  'help',
  'clear',
  'ls',
  'cat',
  'touch',
  'mkdir',
  'cp',
  'mv',
  'grep',
  'head',
  'tail',
  'wc',
  'find',
  'echo',
  'pwd',
  'cd',
  'rm',
  'uname',
  'whoami',
  'hostname',
  'env',
  'df',
  'downloads',
  'wget',
  'curl',
  'cargo',
  'rustc',
  'exe',
  'wine',
  'code',
  'vscode',
  'ss',
  'profile',
  'models',
  'ai',
  'sync-status',
  'health',
  'date',
] as const;

export function executeTerminalCommand(raw: string, ctx: TerminalContext): TerminalExecResult {
  const parsed = parseTerminalCommand(raw);
  if (!parsed.cmd) return { lines: [] };
  const now = ctx.now ?? new Date();

  switch (parsed.cmd) {
    case 'help':
      return {
        lines: [
          { text: 'Scholar OS Linux/Rust Terminal — Integrated Workspace Shell', tone: 'accent' },
          { text: '  ls [dir] / cd / pwd  Browse /workspace, vault/, and ~/Downloads' },
          { text: '  cat / touch / rm     Inspect, create, or delete files' },
          { text: '  mkdir / cp / mv      Manage directories & files' },
          { text: '  grep / head / tail   Search & slice file text (wc, find supported)' },
          { text: '  echo <text> [> f]    Print text, or write/append (> / >>)' },
          { text: '  downloads            List files saved inside OS /Downloads' },
          { text: '  wget / curl <url>    Download file directly into OS /Downloads' },
          { text: '  exe / wine <file>    Inspect PE32/PE32+ .exe header + Linux Wine command' },
          { text: '  cargo new/check      Scaffold Rust crate & syntax-check .rs files' },
          { text: '  rustc --version      Show Rust/WASM runtime layer status' },
          { text: '  code <file> / vscode Open file in editor or launch VS Code Web' },
          { text: '  ss run/check/new     ScholarScript (.ss) offline runtime' },
          { text: '  uname / whoami / df  Linux layer info, user, & storage stats' },
          { text: '  models / ai <prompt> Local/cloud AI controls & quick ask' },
          { text: '  profile / sync-status / health / date / clear' },
        ],
      };

    case 'clear':
      return { lines: [], clear: true };

    case 'pwd':
      return { lines: [{ text: ctx.cwd ? `/workspace/${ctx.cwd}` : '/workspace' }] };

    case 'cd': {
      const target = parsed.args[0] || '/workspace';
      const next = resolveRelPath(ctx.cwd, target);
      if (next === '') return { lines: [], nextCwd: '' };
      if (next === 'vault') return { lines: [], nextCwd: 'vault' };
      const hasDir = ctx.files.some((f) => f.path.startsWith(`${next}/`));
      if (!hasDir) {
        return { lines: [{ text: `cd: no such directory: ${target}`, tone: 'error' }] };
      }
      return { lines: [], nextCwd: next };
    }

    case 'ls': {
      const target = parsed.args[0] ? resolveRelPath(ctx.cwd, parsed.args[0]) : ctx.cwd;
      if (target === 'vault') {
        if (ctx.notes.length === 0) {
          return { lines: [{ text: '(Notes Vault is empty)', tone: 'muted' }] };
        }
        return {
          lines: ctx.notes.map((n) => ({
            text: `${n.title}  [${n.subject}]`,
          })),
        };
      }
      const entries = new Set<string>();
      for (const f of ctx.files) {
        if (!target) {
          const first = f.path.split('/')[0];
          entries.add(f.path.includes('/') ? `${first}/` : first);
        } else if (f.path.startsWith(`${target}/`)) {
          const sub = f.path.slice(target.length + 1);
          const first = sub.split('/')[0];
          entries.add(sub.includes('/') ? `${first}/` : first);
        }
      }
      if (!target) entries.add('vault/');
      const sorted = Array.from(entries).sort((a, b) => {
        const aDir = a.endsWith('/');
        const bDir = b.endsWith('/');
        if (aDir !== bDir) return aDir ? -1 : 1;
        return a.localeCompare(b);
      });
      if (sorted.length === 0) {
        return { lines: [{ text: '(empty directory)', tone: 'muted' }] };
      }
      return {
        lines: [{ text: sorted.join('   '), tone: 'normal' }],
      };
    }

    case 'cat': {
      const targetArg = parsed.args.join(' ').trim();
      if (!targetArg) {
        return { lines: [{ text: 'usage: cat <file>', tone: 'error' }] };
      }
      const rel = resolveRelPath(ctx.cwd, targetArg);
      const file = ctx.files.find((f) => f.path === rel || f.name === targetArg);
      if (file) {
        const body = file.content.length > 0 ? file.content.split('\n') : ['(empty file)'];
        return { lines: body.map((line) => ({ text: line })) };
      }
      const note = ctx.notes.find(
        (n) =>
          n.title.toLowerCase() === targetArg.toLowerCase() ||
          `vault/${n.title}`.toLowerCase() === rel.toLowerCase(),
      );
      if (note) {
        return {
          lines: [
            { text: `# ${note.title} (${note.subject} · ${note.topic})`, tone: 'accent' },
            ...note.content.split('\n').map((line) => ({ text: line })),
          ],
        };
      }
      return { lines: [{ text: `cat: ${targetArg}: No such file or note`, tone: 'error' }] };
    }

    case 'touch': {
      const targetArg = parsed.args[0];
      if (!targetArg) {
        return { lines: [{ text: 'usage: touch <filename>', tone: 'error' }] };
      }
      const rel = resolveRelPath(ctx.cwd, targetArg);
      if (!rel || rel.startsWith('vault/') || rel === 'vault') {
        return { lines: [{ text: 'touch: invalid workspace path (vault/ is read-only)', tone: 'error' }] };
      }
      const existing = ctx.files.find((f) => f.path === rel);
      const iso = now.toISOString();
      if (existing) {
        const nextFiles = ctx.files.map((f) => (f.path === rel ? { ...f, updatedAt: iso } : f));
        return {
          lines: [{ text: `Updated timestamp: ${rel}`, tone: 'muted' }],
          nextFiles,
          openFilePath: rel,
        };
      }
      const name = basenameOf(rel);
      const created: CodeWorkspaceFile = {
        id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        path: rel,
        name,
        language: detectCodeLanguage(name),
        content: '',
        updatedAt: iso,
      };
      return {
        lines: [{ text: `Created /workspace/${rel}`, tone: 'success' }],
        nextFiles: [...ctx.files, created],
        openFilePath: rel,
      };
    }

    case 'rm': {
      const targetArg = parsed.args[0];
      if (!targetArg) return { lines: [{ text: 'usage: rm <filename>', tone: 'error' }] };
      const rel = resolveRelPath(ctx.cwd, targetArg);
      if (!ctx.files.some((f) => f.path === rel)) {
        return { lines: [{ text: `rm: ${targetArg}: No such file`, tone: 'error' }] };
      }
      return {
        lines: [{ text: `Removed /workspace/${rel}`, tone: 'muted' }],
        nextFiles: ctx.files.filter((f) => f.path !== rel),
      };
    }

    case 'echo': {
      const redirMatch = parsed.rest.match(/^(.*?)\s*(>>|>)\s*([^\s]+)$/);
      if (redirMatch) {
        let text = redirMatch[1].trim();
        if (
          (text.startsWith('"') && text.endsWith('"')) ||
          (text.startsWith("'") && text.endsWith("'"))
        ) {
          text = text.slice(1, -1);
        }
        const op = redirMatch[2];
        const rel = resolveRelPath(ctx.cwd, redirMatch[3]);
        if (!rel || rel === 'vault' || rel.startsWith('vault/')) {
          return { lines: [{ text: 'echo: invalid redirection target', tone: 'error' }] };
        }
        const iso = now.toISOString();
        const existing = ctx.files.find((f) => f.path === rel);
        let nextFiles: CodeWorkspaceFile[];
        if (existing) {
          const nextContent =
            op === '>>'
              ? existing.content
                ? `${existing.content.replace(/\n$/, '')}\n${text}\n`
                : `${text}\n`
              : `${text}\n`;
          nextFiles = ctx.files.map((f) =>
            f.path === rel ? { ...f, content: nextContent, updatedAt: iso } : f,
          );
        } else {
          const name = basenameOf(rel);
          nextFiles = [
            ...ctx.files,
            {
              id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              path: rel,
              name,
              language: detectCodeLanguage(name),
              content: `${text}\n`,
              updatedAt: iso,
            },
          ];
        }
        return {
          lines: [{ text: `${op === '>>' ? 'Appended to' : 'Wrote'} /workspace/${rel}`, tone: 'success' }],
          nextFiles,
        };
      }
      return { lines: [{ text: parsed.args.join(' ') }] };
    }

    case 'ss': {
      const sub = (parsed.args[0] || '').toLowerCase();
      const targetArg = parsed.args[1] || '';
      if (!sub || sub === 'help') {
        return {
          lines: [
            { text: 'ScholarScript (.ss) CLI — Sandboxed Offline Runtime', tone: 'accent' },
            { text: '  ss run <file.ss>    Run script and open live preview panel' },
            { text: '  ss check <file.ss>  Parse and validate syntax without executing' },
            { text: '  ss new <name.ss>    Create a starter .ss app in /workspace' },
          ],
        };
      }
      if (sub === 'new') {
        const rawName = targetArg || 'my_app.ss';
        const withExt = rawName.toLowerCase().endsWith('.ss') ? rawName : `${rawName}.ss`;
        const rel = resolveRelPath(ctx.cwd, withExt);
        if (!rel || rel === 'vault' || rel.startsWith('vault/')) {
          return { lines: [{ text: 'ss new: invalid path', tone: 'error' }] };
        }
        const title = basenameOf(rel).replace(/\.ss$/i, '').replace(/[_-]+/g, ' ');
        const prettyTitle = title.replace(/\b\w/g, (c) => c.toUpperCase());
        const iso = now.toISOString();
        const created: CodeWorkspaceFile = {
          id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          path: rel,
          name: basenameOf(rel),
          language: 'scholarscript',
          content: createStarterScholarScript(prettyTitle),
          updatedAt: iso,
        };
        const exists = ctx.files.some((f) => f.path === rel);
        return {
          lines: [{ text: `${exists ? 'Overwrote' : 'Created'} /workspace/${rel}`, tone: 'success' }],
          nextFiles: exists ? ctx.files.map((f) => (f.path === rel ? created : f)) : [...ctx.files, created],
          openFilePath: rel,
        };
      }
      if (sub === 'check' || sub === 'run') {
        if (!targetArg) {
          return { lines: [{ text: `usage: ss ${sub} <file.ss>`, tone: 'error' }] };
        }
        const rel = resolveRelPath(ctx.cwd, targetArg);
        const file = ctx.files.find((f) => f.path === rel || f.name === targetArg);
        if (!file) {
          return { lines: [{ text: `ss ${sub}: ${targetArg}: No such file`, tone: 'error' }] };
        }
        if (sub === 'check') {
          const check = checkScholarScript(file.content);
          if (check.ok) {
            return {
              lines: [
                {
                  text: `OK: ${file.path} — ${check.statements} top-level statement(s), zero syntax errors.`,
                  tone: 'success',
                },
              ],
            };
          }
          return {
            lines: [
              {
                text: `SyntaxError in ${file.path}:${check.error.line}:${check.error.col} — ${check.error.message}`,
                tone: 'error',
              },
            ],
          };
        }
        const res = runScholarScript(file.content, {
          notesPreview: ctx.notes.map((n) => ({ title: n.title, subject: n.subject, topic: n.topic })),
        });
        const outLines: TerminalExecResult['lines'] = res.logs.map((l) => ({
          text: l.text,
          tone: l.tone === 'error' ? 'error' : l.tone === 'warn' ? 'accent' : l.tone === 'system' ? 'muted' : 'normal',
        }));
        if (res.ok) {
          outLines.push({
            text: `Executed ${file.path} in ${res.durationMs}ms (${res.stepsUsed} steps, ${res.ui.length} root UI block${res.ui.length === 1 ? '' : 's'}).`,
            tone: 'success',
          });
        }
        return {
          lines: outLines,
          openFilePath: file.path,
          runSsPath: res.ui.length > 0 || res.ok ? file.path : undefined,
        };
      }
      return { lines: [{ text: `ss: unknown subcommand "${sub}". Try "ss help".`, tone: 'error' }] };
    }

    case 'profile': {
      const summary = getAcademicProfileSummary(ctx.profile);
      return {
        lines: [
          { text: `Name:    ${ctx.displayName || 'Scholar'}` },
          { text: `Track:   ${summary.trackLabel}` },
          { text: `Focus:   ${summary.primaryLabel}` },
          ...(ctx.profile.gradeLevel ? [{ text: `Stage:   ${ctx.profile.gradeLevel}` }] : []),
          { text: `Storage: Local IndexedDB (offline-first)`, tone: 'muted' },
        ],
      };
    }

    case 'models': {
      const required = [
        'onnx-community/Qwen2.5-0.5B-Instruct',
        'onnx-community/Florence-2-base-ft',
        'onnx-community/Florence-2-base',
      ];
      const cachedSet = new Set(ctx.cachedModelIds.map((m) => m.toLowerCase()));
      return {
        lines: [
          { text: `Engine:       ${ctx.aiEngine}`, tone: 'accent' },
          { text: `Offline-Only: ${ctx.offlineOnlyMode ? 'ON (zero network calls)' : 'OFF'}` },
          { text: `Device pref:  ${ctx.localHfDevice}` },
          { text: `Text model:   ${ctx.localHfModelId}` },
          { text: `Vision model: ${ctx.localVisionModelId}` },
          {
            text: `Runtime:      ${ctx.loadedModelStatus}${
              ctx.loadedModelStatus === 'ready'
                ? ` (${ctx.loadedModelId} · ${ctx.loadedDevice === 'webgpu' ? 'WebGPU' : 'CPU/WASM'})`
                : ''
            }`,
          },
          { text: 'Core Offline Models:', tone: 'muted' },
          ...required.map((id) => ({
            text: `  - ${id}  [${
              ctx.loadedModelStatus === 'ready' && ctx.loadedModelId.toLowerCase() === id.toLowerCase()
                ? 'loaded'
                : cachedSet.has(id.toLowerCase())
                ? 'cached'
                : 'not cached'
            }]`,
          })),
        ],
      };
    }

    case 'ai': {
      const prompt = parsed.rest.trim();
      if (!prompt) {
        return { lines: [{ text: 'usage: ai <prompt>', tone: 'error' }] };
      }
      return {
        lines: [{ text: `Running local AI (${ctx.offlineOnlyMode || !ctx.isOnline ? 'offline-safe' : ctx.aiEngine})...`, tone: 'muted' }],
        asyncAiPrompt: prompt,
      };
    }

    case 'sync-status': {
      const network = !ctx.isOnline
        ? 'Offline (no network)'
        : ctx.offlineOnlyMode
        ? 'Online (Offline-Only Mode ON — sync paused)'
        : 'Online';
      return {
        lines: [
          { text: `Network:      ${network}` },
          { text: `Account:      ${ctx.signedInEmail || 'Local-only (not signed in)'}` },
          { text: `Local store:  IndexedDB (scholar_os_offline_db) · ${ctx.files.length} code files, ${ctx.notes.length} notes` },
          {
            text: `Pending diff: ${ctx.pendingSyncKeys.length} ${
              ctx.pendingSyncKeys.length > 0 ? `(${ctx.pendingSyncKeys.join(', ')})` : '(up to date)'
            }`,
            tone: ctx.pendingSyncKeys.length > 0 ? 'accent' : 'success',
          },
        ],
      };
    }

    case 'health': {
      const log = ctx.todayHealthLog;
      const water = log?.waterMl ?? 0;
      const sleep = log?.sleepHours ?? 0;
      const move = log?.moveMinutes ?? 0;
      const mood = log?.mood ? ` · Mood: ${log.mood}` : '';
      return {
        lines: [
          { text: 'Today\'s Health Summary', tone: 'accent' },
          { text: `  Hydration: ${water} / ${ctx.healthGoals.waterMl} ml` },
          { text: `  Sleep:     ${sleep} / ${ctx.healthGoals.sleepHours} hrs` },
          { text: `  Movement:  ${move} / ${ctx.healthGoals.moveMinutes} min${mood}` },
        ],
      };
    }

    case 'date':
      return { lines: [{ text: now.toString() }] };

    case 'uname':
      return {
        lines: [
          {
            text: parsed.args.includes('-a')
              ? 'ScholarOS Linux-Compat 6.8.0-scholar #1 SMP wasm32/browser rust-core-0.1.0 GNU/Linux'
              : 'ScholarOS Linux-Compat',
          },
        ],
      };

    case 'whoami':
      return { lines: [{ text: 'scholar' }] };

    case 'hostname':
      return { lines: [{ text: 'scholar-os' }] };

    case 'env':
      return {
        lines: [
          { text: 'USER=scholar' },
          { text: 'HOME=/workspace' },
          { text: 'DOWNLOADS=/Downloads' },
          { text: 'SHELL=/bin/scholar-sh' },
          { text: 'OSTYPE=linux-compat-browser' },
          { text: 'RUST_CORE=scholar-os-core-0.1.0' },
          { text: 'EDITOR=scholar-code' },
        ],
      };

    case 'df': {
      const dlCount = ctx.downloads?.length ?? 0;
      const dlBytes = (ctx.downloads ?? []).reduce((s, d) => s + (d.sizeBytes || 0), 0);
      const codeBytes = ctx.files.reduce((s, f) => s + f.content.length, 0);
      return {
        lines: [
          { text: 'Filesystem          Type        Used        Items   Mount', tone: 'accent' },
          { text: `scholar_indexeddb   idb-local   ${(codeBytes / 1024).toFixed(1)} KB     ${ctx.files.length}       /workspace` },
          { text: `scholar_downloads   idb-vault   ${(dlBytes / 1024).toFixed(1)} KB     ${dlCount}       /Downloads` },
          { text: `scholar_notes       idb-local   —           ${ctx.notes.length}       /workspace/vault` },
        ],
      };
    }

    case 'mkdir': {
      const dir = parsed.args[0];
      if (!dir) return { lines: [{ text: 'usage: mkdir <directory>', tone: 'error' }] };
      const rel = resolveRelPath(ctx.cwd, dir);
      if (!rel || rel === 'vault' || rel.startsWith('vault/')) {
        return { lines: [{ text: 'mkdir: invalid path', tone: 'error' }] };
      }
      const keepPath = `${rel}/.keep`;
      if (ctx.files.some((f) => f.path.startsWith(`${rel}/`))) {
        return { lines: [{ text: `mkdir: ${dir}: already exists`, tone: 'muted' }] };
      }
      return {
        lines: [{ text: `Created directory /workspace/${rel}`, tone: 'success' }],
        nextFiles: [
          ...ctx.files,
          {
            id: `code-keep-${Date.now()}`,
            path: keepPath,
            name: '.keep',
            language: 'text',
            content: '',
            updatedAt: now.toISOString(),
          },
        ],
      };
    }

    case 'cp': {
      const [srcArg, dstArg] = parsed.args;
      if (!srcArg || !dstArg) return { lines: [{ text: 'usage: cp <source> <dest>', tone: 'error' }] };
      const srcRel = resolveRelPath(ctx.cwd, srcArg);
      const dstRel = resolveRelPath(ctx.cwd, dstArg);
      const srcFile = ctx.files.find((f) => f.path === srcRel || f.name === srcArg);
      if (!srcFile || !dstRel) return { lines: [{ text: `cp: cannot stat '${srcArg}'`, tone: 'error' }] };
      const name = basenameOf(dstRel);
      const copy: CodeWorkspaceFile = {
        id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        path: dstRel,
        name,
        language: detectCodeLanguage(name),
        content: srcFile.content,
        updatedAt: now.toISOString(),
      };
      return {
        lines: [{ text: `Copied ${srcFile.path} -> ${dstRel}`, tone: 'success' }],
        nextFiles: [...ctx.files.filter((f) => f.path !== dstRel), copy],
      };
    }

    case 'mv': {
      const [srcArg, dstArg] = parsed.args;
      if (!srcArg || !dstArg) return { lines: [{ text: 'usage: mv <source> <dest>', tone: 'error' }] };
      const srcRel = resolveRelPath(ctx.cwd, srcArg);
      const dstRel = resolveRelPath(ctx.cwd, dstArg);
      const srcFile = ctx.files.find((f) => f.path === srcRel || f.name === srcArg);
      if (!srcFile || !dstRel) return { lines: [{ text: `mv: cannot stat '${srcArg}'`, tone: 'error' }] };
      const name = basenameOf(dstRel);
      return {
        lines: [{ text: `Moved ${srcFile.path} -> ${dstRel}`, tone: 'success' }],
        nextFiles: ctx.files
          .filter((f) => f.path !== dstRel)
          .map((f) =>
            f.path === srcFile.path
              ? { ...f, path: dstRel, name, language: detectCodeLanguage(name), updatedAt: now.toISOString() }
              : f,
          ),
        openFilePath: dstRel,
      };
    }

    case 'grep': {
      const pattern = parsed.args[0];
      const targetArg = parsed.args[1];
      if (!pattern) return { lines: [{ text: 'usage: grep <text> [file]', tone: 'error' }] };
      const needle = pattern.toLowerCase();
      const targets = targetArg
        ? ctx.files.filter((f) => f.path === resolveRelPath(ctx.cwd, targetArg) || f.name === targetArg)
        : ctx.files;
      const hits: TerminalExecResult['lines'] = [];
      for (const f of targets) {
        f.content.split('\n').forEach((line, idx) => {
          if (line.toLowerCase().includes(needle)) {
            hits.push({ text: `${f.path}:${idx + 1}: ${line.trim()}` });
          }
        });
      }
      return {
        lines: hits.length > 0 ? hits.slice(0, 60) : [{ text: `No matches for "${pattern}".`, tone: 'muted' }],
      };
    }

    case 'head':
    case 'tail': {
      const targetArg = parsed.args[parsed.args.length - 1];
      if (!targetArg) return { lines: [{ text: `usage: ${parsed.cmd} <file>`, tone: 'error' }] };
      const rel = resolveRelPath(ctx.cwd, targetArg);
      const file = ctx.files.find((f) => f.path === rel || f.name === targetArg);
      if (!file) return { lines: [{ text: `${parsed.cmd}: ${targetArg}: No such file`, tone: 'error' }] };
      const rows = file.content.split('\n');
      const slice = parsed.cmd === 'head' ? rows.slice(0, 12) : rows.slice(-12);
      return { lines: slice.map((text) => ({ text })) };
    }

    case 'wc': {
      const targetArg = parsed.args[0];
      if (!targetArg) return { lines: [{ text: 'usage: wc <file>', tone: 'error' }] };
      const rel = resolveRelPath(ctx.cwd, targetArg);
      const file = ctx.files.find((f) => f.path === rel || f.name === targetArg);
      if (!file) return { lines: [{ text: `wc: ${targetArg}: No such file`, tone: 'error' }] };
      const lineCount = file.content ? file.content.split('\n').length : 0;
      const wordCount = file.content.trim() ? file.content.trim().split(/\s+/).length : 0;
      return { lines: [{ text: `${lineCount} lines  ${wordCount} words  ${file.content.length} bytes  ${file.path}` }] };
    }

    case 'find': {
      const query = (parsed.args[0] || '').toLowerCase();
      const matched = ctx.files.filter((f) => !query || f.path.toLowerCase().includes(query));
      return {
        lines:
          matched.length > 0
            ? matched.map((f) => ({ text: `/workspace/${f.path}` }))
            : [{ text: 'No matching files.', tone: 'muted' }],
      };
    }

    case 'downloads': {
      const dls = ctx.downloads ?? [];
      if (dls.length === 0) {
        return {
          lines: [
            { text: '/Downloads is empty.', tone: 'muted' },
            { text: 'Tip: Download files in Scholar Browser or run: wget <https-url>', tone: 'accent' },
          ],
        };
      }
      return {
        lines: [
          { text: `Scholar OS /Downloads (${dls.length} file${dls.length === 1 ? '' : 's'} stored locally):`, tone: 'accent' },
          ...dls.map((d) => ({
            text: `  ${d.name.padEnd(32, ' ')} ${(d.sizeBytes / 1024).toFixed(1)} KB   [${d.ext}]`,
          })),
        ],
      };
    }

    case 'wget':
    case 'curl': {
      const urlArg = parsed.args.find((a) => /^https?:\/\//i.test(a));
      if (!urlArg) {
        return { lines: [{ text: `usage: ${parsed.cmd} <https://url>`, tone: 'error' }] };
      }
      return {
        lines: [{ text: `Downloading ${urlArg} into OS /Downloads...`, tone: 'muted' }],
        asyncDownloadUrl: urlArg,
      };
    }

    case 'rustc':
      return {
        lines: [
          { text: 'scholar-os-core 0.1.0 (Rust crate ready at rust/scholar-os-core)', tone: 'accent' },
          { text: 'Native rustc binary is not shipped in this hosted web container.', tone: 'muted' },
          { text: 'Use "cargo new <name>" to scaffold .rs files or "cargo check <file.rs>" for quick syntax checks.' },
        ],
      };

    case 'cargo': {
      const sub = (parsed.args[0] || '').toLowerCase();
      if (sub === 'new') {
        const pkg = (parsed.args[1] || 'scholar_app').replace(/[^a-z0-9_-]/gi, '_');
        const cargoTomlPath = `${pkg}/Cargo.toml`;
        const mainRsPath = `${pkg}/src/main.rs`;
        const iso = now.toISOString();
        const created: CodeWorkspaceFile[] = [
          {
            id: `code-cargo-${Date.now()}`,
            path: cargoTomlPath,
            name: 'Cargo.toml',
            language: 'json',
            content: `[package]\nname = "${pkg}"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\n`,
            updatedAt: iso,
          },
          {
            id: `code-rs-${Date.now() + 1}`,
            path: mainRsPath,
            name: 'main.rs',
            language: 'rust',
            content: `fn main() {\n    println!("Hello from ${pkg} inside Scholar OS!");\n}\n`,
            updatedAt: iso,
          },
        ];
        return {
          lines: [
            { text: `Created Rust package /workspace/${pkg}`, tone: 'success' },
            { text: `  ${cargoTomlPath}` },
            { text: `  ${mainRsPath}` },
          ],
          nextFiles: [...ctx.files.filter((f) => f.path !== cargoTomlPath && f.path !== mainRsPath), ...created],
          openFilePath: mainRsPath,
        };
      }
      if (sub === 'check') {
        const target = parsed.args[1] || '';
        const rsFile = target
          ? ctx.files.find((f) => f.path === resolveRelPath(ctx.cwd, target) || f.name === target)
          : ctx.files.find((f) => f.path.endsWith('.rs'));
        if (!rsFile) {
          return { lines: [{ text: 'cargo check: no .rs file found (try: cargo new hello_rust)', tone: 'error' }] };
        }
        return {
          lines: [
            { text: `Checking ${rsFile.path} with Scholar Rust brace/literal verifier...`, tone: 'accent' },
            { text: 'Full borrow-checker compilation requires local rustc/wasm-pack.', tone: 'muted' },
          ],
          openFilePath: rsFile.path,
        };
      }
      return {
        lines: [
          { text: 'Cargo (Scholar OS Rust Helper)', tone: 'accent' },
          { text: '  cargo new <name>      Scaffold a Rust crate in /workspace' },
          { text: '  cargo check [file.rs] Open & inspect a Rust source file' },
        ],
      };
    }

    case 'exe':
    case 'wine': {
      const targetArg = parsed.args.join(' ').trim();
      if (!targetArg) {
        return {
          lines: [
            { text: `usage: ${parsed.cmd} <app.exe>`, tone: 'error' },
            { text: 'Lists & inspects Windows PE32/PE32+ executables saved in OS /Downloads.', tone: 'muted' },
          ],
        };
      }
      const dl = (ctx.downloads ?? []).find(
        (d) => d.name.toLowerCase() === targetArg.toLowerCase() || d.name.toLowerCase().includes(targetArg.toLowerCase()),
      );
      if (!dl) {
        return {
          lines: [
            { text: `${parsed.cmd}: "${targetArg}" not found in /Downloads.`, tone: 'error' },
            { text: 'Download an .exe via Scholar Browser or run "downloads" to see saved files.', tone: 'muted' },
          ],
        };
      }
      return {
        lines: [{ text: `Inspecting Windows executable "${dl.name}" inside OS /Downloads...`, tone: 'accent' }],
        inspectExeId: dl.id,
      };
    }

    case 'code': {
      const targetArg = parsed.args[0];
      if (!targetArg) return { lines: [{ text: 'Opening Scholar Code editor...', tone: 'muted' }] };
      const rel = resolveRelPath(ctx.cwd, targetArg);
      const file = ctx.files.find((f) => f.path === rel || f.name === targetArg);
      if (!file) return { lines: [{ text: `code: ${targetArg}: No such file in /workspace`, tone: 'error' }] };
      return {
        lines: [{ text: `Opened ${file.path} in Scholar Code.`, tone: 'success' }],
        openFilePath: file.path,
      };
    }

    case 'vscode':
      return {
        lines: [{ text: 'Opening VS Code Web launcher panel inside Scholar Code...', tone: 'accent' }],
        openVscodePanel: true,
      };

    default:
      return {
        lines: [{ text: `${parsed.cmd}: command not found. Type "help" for available commands.`, tone: 'error' }],
      };
  }
}
