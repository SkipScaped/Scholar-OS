/**
 * ScholarScript (.ss) — Safe, sandboxed, zero-eval scripting language & runtime
 * designed for O Level Scholar OS mini-apps, study helpers, and interactive widgets.
 *
 * Syntax overview:
 *   let x = 10
 *   const PI_APPROX = 3.14
 *   fn add(a, b) { return a + b }
 *   if x > 5 { console.log("hi") } else { console.log("lo") }
 *   for i in range(0, 5) { console.log(i) }
 *   for item in ["a", "b"] { console.log(item) }
 *   while x > 0 { x -= 1 }
 *   ui.panel("Title", fn() {
 *     ui.text("Count: " + str(state.get("n", 0)))
 *     ui.button("+1", fn() { state.set("n", state.get("n", 0) + 1) })
 *   })
 */

export type SsPermission = 'notes' | 'storage' | 'canvas';

export type SsValue =
  | null
  | boolean
  | number
  | string
  | SsValue[]
  | { [key: string]: SsValue }
  | SsFunction;

export interface SsFunction {
  __ssFn: true;
  name: string;
  params: string[];
  body: Stmt[];
  closure: Env;
}

export interface SsNativeFn {
  __ssNative: true;
  name: string;
  call: (args: SsValue[], ctx: ExecContext) => SsValue;
}

type RuntimeVal = SsValue | SsNativeFn | { [key: string]: RuntimeVal };

// ============================================================================
// UI & Canvas AST Nodes produced during execution (pure JSON-safe data)
// ============================================================================

export type SsCanvasCmd =
  | { op: 'clear'; color: string }
  | { op: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lineWidth?: number; radius?: number }
  | { op: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; lineWidth?: number }
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; lineWidth?: number }
  | { op: 'text'; text: string; x: number; y: number; color?: string; size?: number; align?: 'left' | 'center' | 'right' };

export type SsUiNode =
  | { kind: 'panel'; title: string; subtitle?: string; children: SsUiNode[] }
  | { kind: 'row'; gap?: number; children: SsUiNode[] }
  | { kind: 'heading'; text: string; level?: 1 | 2 | 3 }
  | { kind: 'text'; text: string; tone?: 'default' | 'muted' | 'accent' | 'success' | 'danger' }
  | { kind: 'badge'; text: string; tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger' }
  | { kind: 'metric'; label: string; value: string; hint?: string }
  | { kind: 'input'; stateKey: string; label?: string; placeholder?: string; inputType?: 'text' | 'number'; value: string }
  | { kind: 'textarea'; stateKey: string; label?: string; placeholder?: string; rows?: number; value: string }
  | { kind: 'select'; stateKey: string; label?: string; options: string[]; value: string }
  | { kind: 'slider'; stateKey: string; label?: string; min: number; max: number; step: number; value: number }
  | { kind: 'button'; label: string; handlerId: string; variant?: 'primary' | 'secondary' | 'outline' | 'danger' }
  | { kind: 'progress'; value: number; max: number; label?: string }
  | { kind: 'divider' }
  | { kind: 'canvas'; width: number; height: number; commands: SsCanvasCmd[] };

export interface SsLogEntry {
  text: string;
  tone: 'log' | 'warn' | 'error' | 'system';
}

export interface SsSavedNoteRequest {
  title: string;
  content: string;
  subject: 'Physics' | 'Chemistry' | 'Computer Science' | 'Mathematics';
}

export interface SsDiagnostic {
  line: number;
  col: number;
  message: string;
}

export interface SsRunResult {
  ok: boolean;
  error?: SsDiagnostic;
  ui: SsUiNode[];
  logs: SsLogEntry[];
  state: Record<string, SsValue>;
  windowTitle?: string;
  toasts: string[];
  savedNotes: SsSavedNoteRequest[];
  stepsUsed: number;
  durationMs: number;
  /** Internal opaque handler table keyed by handlerId for interactive events. */
  handlers: Map<string, SsFunction>;
}

export interface SsRunOptions {
  initialState?: Record<string, SsValue>;
  permissions?: SsPermission[];
  maxSteps?: number;
  maxTimeMs?: number;
  notesPreview?: Array<{ title: string; subject: string; topic: string }>;
  /** When set, execute a button handler after evaluating top-level declarations, or invoke a named function. */
  invokeHandler?: SsFunction;
}

// ============================================================================
// Lexer
// ============================================================================

type TokType =
  | 'num'
  | 'str'
  | 'ident'
  | 'kw'
  | 'op'
  | 'punc'
  | 'nl'
  | 'eof';

interface Tok {
  type: TokType;
  value: string;
  line: number;
  col: number;
}

const KEYWORDS = new Set([
  'let',
  'const',
  'fn',
  'return',
  'if',
  'else',
  'for',
  'in',
  'while',
  'break',
  'continue',
  'true',
  'false',
  'null',
  'and',
  'or',
  'not',
]);

class SsError extends Error {
  line: number;
  col: number;
  constructor(message: string, line = 1, col = 1) {
    super(message);
    this.line = line;
    this.col = col;
  }
}

function tokenize(source: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const len = source.length;

  const peek = (offset = 0) => (i + offset < len ? source[i + offset] : '');
  const advance = () => {
    const ch = source[i++];
    if (ch === '\n') {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    return ch;
  };

  while (i < len) {
    const ch = peek();
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      advance();
      continue;
    }
    if (ch === '\n') {
      tokens.push({ type: 'nl', value: '\n', line, col });
      advance();
      continue;
    }
    // Line comments: // or #
    if ((ch === '/' && peek(1) === '/') || ch === '#') {
      while (i < len && peek() !== '\n') advance();
      continue;
    }
    // Block comments: /* ... */
    if (ch === '/' && peek(1) === '*') {
      const startLine = line;
      const startCol = col;
      advance();
      advance();
      let closed = false;
      while (i < len) {
        if (peek() === '*' && peek(1) === '/') {
          advance();
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) throw new SsError('Unterminated block comment.', startLine, startCol);
      continue;
    }
    // Numbers
    if (/[0-9]/.test(ch)) {
      const startCol = col;
      let raw = '';
      let seenDot = false;
      while (i < len) {
        const c = peek();
        if (/[0-9]/.test(c)) {
          raw += advance();
        } else if (c === '.' && !seenDot && /[0-9]/.test(peek(1))) {
          seenDot = true;
          raw += advance();
        } else if (c === '_') {
          advance();
        } else {
          break;
        }
      }
      tokens.push({ type: 'num', value: raw, line, col: startCol });
      continue;
    }
    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = advance();
      const startLine = line;
      const startCol = col - 1;
      let out = '';
      let closed = false;
      while (i < len) {
        const c = advance();
        if (c === quote) {
          closed = true;
          break;
        }
        if (c === '\\') {
          if (i >= len) break;
          const esc = advance();
          if (esc === 'n') out += '\n';
          else if (esc === 't') out += '\t';
          else if (esc === 'r') out += '\r';
          else out += esc;
        } else {
          out += c;
        }
      }
      if (!closed) throw new SsError('Unterminated string literal.', startLine, startCol);
      tokens.push({ type: 'str', value: out, line: startLine, col: startCol });
      continue;
    }
    // Identifiers / keywords
    if (/[A-Za-z_]/.test(ch)) {
      const startCol = col;
      let id = '';
      while (i < len && /[A-Za-z0-9_]/.test(peek())) id += advance();
      tokens.push({ type: KEYWORDS.has(id) ? 'kw' : 'ident', value: id, line, col: startCol });
      continue;
    }
    // Multi-char operators
    const startCol = col;
    const two = ch + peek(1);
    const three = two + peek(2);
    if (three === '===' || three === '!==') {
      advance();
      advance();
      advance();
      tokens.push({ type: 'op', value: three === '===' ? '==' : '!=', line, col: startCol });
      continue;
    }
    if (['==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '**', '=>'].includes(two)) {
      advance();
      advance();
      tokens.push({ type: 'op', value: two, line, col: startCol });
      continue;
    }
    if ('+-*/%=<>!'.includes(ch)) {
      advance();
      tokens.push({ type: 'op', value: ch, line, col: startCol });
      continue;
    }
    if ('(){}[],.:;'.includes(ch)) {
      advance();
      tokens.push({ type: 'punc', value: ch, line, col: startCol });
      continue;
    }
    throw new SsError(`Unexpected character "${ch}".`, line, startCol);
  }
  tokens.push({ type: 'eof', value: '', line, col });
  return tokens;
}

// ============================================================================
// AST & Recursive-Descent Parser
// ============================================================================

type Stmt =
  | { kind: 'var'; isConst: boolean; name: string; init: Expr; line: number; col: number }
  | { kind: 'fn'; name: string; params: string[]; body: Stmt[]; line: number; col: number }
  | { kind: 'if'; test: Expr; consequent: Stmt[]; alternate: Stmt[] | null; line: number; col: number }
  | { kind: 'while'; test: Expr; body: Stmt[]; line: number; col: number }
  | { kind: 'forIn'; item: string; iterable: Expr; body: Stmt[]; line: number; col: number }
  | { kind: 'forC'; init: Stmt | null; test: Expr | null; update: Expr | null; body: Stmt[]; line: number; col: number }
  | { kind: 'return'; value: Expr | null; line: number; col: number }
  | { kind: 'break'; line: number; col: number }
  | { kind: 'continue'; line: number; col: number }
  | { kind: 'expr'; expr: Expr; line: number; col: number };

type Expr =
  | { kind: 'lit'; value: null | boolean | number | string; line: number; col: number }
  | { kind: 'ident'; name: string; line: number; col: number }
  | { kind: 'array'; items: Expr[]; line: number; col: number }
  | { kind: 'object'; entries: Array<{ key: string; value: Expr }>; line: number; col: number }
  | { kind: 'fnExpr'; params: string[]; body: Stmt[]; line: number; col: number }
  | { kind: 'unary'; op: string; arg: Expr; line: number; col: number }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; line: number; col: number }
  | { kind: 'assign'; op: string; target: Expr; value: Expr; line: number; col: number }
  | { kind: 'call'; callee: Expr; args: Expr[]; line: number; col: number }
  | { kind: 'member'; object: Expr; prop: string; line: number; col: number }
  | { kind: 'index'; object: Expr; index: Expr; line: number; col: number };

class Parser {
  private tokens: Tok[];
  private pos = 0;
  private depth = 0;

  constructor(tokens: Tok[]) {
    this.tokens = tokens;
  }

  private cur(): Tok {
    return this.tokens[this.pos] ?? this.tokens[this.tokens.length - 1];
  }

  private peek(offset = 1): Tok {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private next(): Tok {
    const t = this.cur();
    if (this.pos < this.tokens.length - 1) this.pos += 1;
    return t;
  }

  private skipNl() {
    while (this.cur().type === 'nl' || (this.cur().type === 'punc' && this.cur().value === ';')) {
      this.next();
    }
  }

  private skipOnlyNl() {
    while (this.cur().type === 'nl') this.next();
  }

  private is(type: TokType, value?: string): boolean {
    const t = this.cur();
    return t.type === type && (value === undefined || t.value === value);
  }

  private expect(type: TokType, value?: string): Tok {
    const t = this.cur();
    if (!this.is(type, value)) {
      throw new SsError(
        `Expected ${value ? `"${value}"` : type} but found "${t.value || t.type}".`,
        t.line,
        t.col,
      );
    }
    return this.next();
  }

  private enterDepth() {
    this.depth += 1;
    if (this.depth > 64) {
      throw new SsError('Nesting depth limit exceeded (max 64).', this.cur().line, this.cur().col);
    }
  }

  private leaveDepth() {
    this.depth -= 1;
  }

  parseProgram(): Stmt[] {
    const stmts: Stmt[] = [];
    this.skipNl();
    while (!this.is('eof')) {
      stmts.push(this.parseStmt());
      this.skipNl();
    }
    return stmts;
  }

  private parseBlock(): Stmt[] {
    this.enterDepth();
    this.skipOnlyNl();
    this.expect('punc', '{');
    const stmts: Stmt[] = [];
    this.skipNl();
    while (!this.is('punc', '}') && !this.is('eof')) {
      stmts.push(this.parseStmt());
      this.skipNl();
    }
    this.expect('punc', '}');
    this.leaveDepth();
    return stmts;
  }

  private parseStmt(): Stmt {
    const t = this.cur();
    if (this.is('kw', 'let') || this.is('kw', 'const')) {
      return this.parseVar(t.value === 'const');
    }
    if (this.is('kw', 'fn') && this.peek().type === 'ident') {
      return this.parseFnDecl();
    }
    if (this.is('kw', 'if')) return this.parseIf();
    if (this.is('kw', 'while')) return this.parseWhile();
    if (this.is('kw', 'for')) return this.parseFor();
    if (this.is('kw', 'return')) {
      this.next();
      if (this.is('nl') || this.is('punc', ';') || this.is('punc', '}') || this.is('eof')) {
        return { kind: 'return', value: null, line: t.line, col: t.col };
      }
      return { kind: 'return', value: this.parseExpr(), line: t.line, col: t.col };
    }
    if (this.is('kw', 'break')) {
      this.next();
      return { kind: 'break', line: t.line, col: t.col };
    }
    if (this.is('kw', 'continue')) {
      this.next();
      return { kind: 'continue', line: t.line, col: t.col };
    }
    const expr = this.parseExpr();
    return { kind: 'expr', expr, line: t.line, col: t.col };
  }

  private parseVar(isConst: boolean): Stmt {
    const t = this.next();
    const name = this.expect('ident').value;
    if (this.is('op', '=')) {
      this.next();
      return { kind: 'var', isConst, name, init: this.parseExpr(), line: t.line, col: t.col };
    }
    if (isConst) {
      throw new SsError(`Constant "${name}" must be initialized.`, t.line, t.col);
    }
    return { kind: 'var', isConst: false, name, init: { kind: 'lit', value: null, line: t.line, col: t.col }, line: t.line, col: t.col };
  }

  private parseParams(): string[] {
    this.expect('punc', '(');
    const params: string[] = [];
    this.skipOnlyNl();
    while (!this.is('punc', ')') && !this.is('eof')) {
      params.push(this.expect('ident').value);
      this.skipOnlyNl();
      if (this.is('punc', ',')) {
        this.next();
        this.skipOnlyNl();
      } else {
        break;
      }
    }
    this.expect('punc', ')');
    return params;
  }

  private parseFnDecl(): Stmt {
    const t = this.next();
    const name = this.expect('ident').value;
    const params = this.parseParams();
    const body = this.parseBlock();
    return { kind: 'fn', name, params, body, line: t.line, col: t.col };
  }

  private parseIf(): Stmt {
    const t = this.next();
    const hasParen = this.is('punc', '(');
    if (hasParen) this.next();
    const test = this.parseExpr();
    if (hasParen) this.expect('punc', ')');
    const consequent = this.parseBlock();
    this.skipOnlyNl();
    let alternate: Stmt[] | null = null;
    if (this.is('kw', 'else')) {
      this.next();
      this.skipOnlyNl();
      alternate = this.is('kw', 'if') ? [this.parseIf()] : this.parseBlock();
    }
    return { kind: 'if', test, consequent, alternate, line: t.line, col: t.col };
  }

  private parseWhile(): Stmt {
    const t = this.next();
    const hasParen = this.is('punc', '(');
    if (hasParen) this.next();
    const test = this.parseExpr();
    if (hasParen) this.expect('punc', ')');
    const body = this.parseBlock();
    return { kind: 'while', test, body, line: t.line, col: t.col };
  }

  private parseFor(): Stmt {
    const t = this.next();
    if (this.is('punc', '(')) {
      this.next();
      let init: Stmt | null = null;
      if (!this.is('punc', ';')) {
        if (this.is('kw', 'let') || this.is('kw', 'const')) {
          init = this.parseVar(this.cur().value === 'const');
        } else {
          const e = this.parseExpr();
          init = { kind: 'expr', expr: e, line: e.line, col: e.col };
        }
      }
      this.expect('punc', ';');
      const test = this.is('punc', ';') ? null : this.parseExpr();
      this.expect('punc', ';');
      const update = this.is('punc', ')') ? null : this.parseExpr();
      this.expect('punc', ')');
      const body = this.parseBlock();
      return { kind: 'forC', init, test, update, body, line: t.line, col: t.col };
    }
    const item = this.expect('ident').value;
    this.expect('kw', 'in');
    const iterable = this.parseExpr();
    const body = this.parseBlock();
    return { kind: 'forIn', item, iterable, body, line: t.line, col: t.col };
  }

  private parseExpr(): Expr {
    return this.parseAssign();
  }

  private parseAssign(): Expr {
    const left = this.parseOr();
    const t = this.cur();
    if (t.type === 'op' && ['=', '+=', '-=', '*=', '/='].includes(t.value)) {
      if (left.kind !== 'ident' && left.kind !== 'member' && left.kind !== 'index') {
        throw new SsError('Invalid assignment target.', t.line, t.col);
      }
      this.next();
      const right = this.parseAssign();
      return { kind: 'assign', op: t.value, target: left, value: right, line: t.line, col: t.col };
    }
    return left;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.is('op', '||') || this.is('kw', 'or')) {
      const t = this.next();
      left = { kind: 'binary', op: '||', left, right: this.parseAnd(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseEq();
    while (this.is('op', '&&') || this.is('kw', 'and')) {
      const t = this.next();
      left = { kind: 'binary', op: '&&', left, right: this.parseEq(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseEq(): Expr {
    let left = this.parseCmp();
    while (this.is('op', '==') || this.is('op', '!=')) {
      const t = this.next();
      left = { kind: 'binary', op: t.value, left, right: this.parseCmp(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseCmp(): Expr {
    let left = this.parseAdd();
    while (this.is('op', '<') || this.is('op', '<=') || this.is('op', '>') || this.is('op', '>=')) {
      const t = this.next();
      left = { kind: 'binary', op: t.value, left, right: this.parseAdd(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (this.is('op', '+') || this.is('op', '-')) {
      const t = this.next();
      left = { kind: 'binary', op: t.value, left, right: this.parseMul(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.parsePow();
    while (this.is('op', '*') || this.is('op', '/') || this.is('op', '%')) {
      const t = this.next();
      left = { kind: 'binary', op: t.value, left, right: this.parsePow(), line: t.line, col: t.col };
    }
    return left;
  }

  private parsePow(): Expr {
    const left = this.parseUnary();
    if (this.is('op', '**')) {
      const t = this.next();
      return { kind: 'binary', op: '**', left, right: this.parsePow(), line: t.line, col: t.col };
    }
    return left;
  }

  private parseUnary(): Expr {
    const t = this.cur();
    if (this.is('op', '-') || this.is('op', '!') || this.is('kw', 'not')) {
      this.next();
      return { kind: 'unary', op: t.value === 'not' ? '!' : t.value, arg: this.parseUnary(), line: t.line, col: t.col };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.is('punc', '(')) {
        const t = this.next();
        const args: Expr[] = [];
        this.skipOnlyNl();
        while (!this.is('punc', ')') && !this.is('eof')) {
          args.push(this.parseExpr());
          this.skipOnlyNl();
          if (this.is('punc', ',')) {
            this.next();
            this.skipOnlyNl();
          } else {
            break;
          }
        }
        this.expect('punc', ')');
        expr = { kind: 'call', callee: expr, args, line: t.line, col: t.col };
      } else if (this.is('punc', '.')) {
        const t = this.next();
        const propTok = this.cur();
        if (propTok.type !== 'ident' && propTok.type !== 'kw') {
          throw new SsError(`Expected property name after ".".`, propTok.line, propTok.col);
        }
        this.next();
        expr = { kind: 'member', object: expr, prop: propTok.value, line: t.line, col: t.col };
      } else if (this.is('punc', '[')) {
        const t = this.next();
        const idx = this.parseExpr();
        this.expect('punc', ']');
        expr = { kind: 'index', object: expr, index: idx, line: t.line, col: t.col };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.cur();
    if (t.type === 'num') {
      this.next();
      return { kind: 'lit', value: Number(t.value), line: t.line, col: t.col };
    }
    if (t.type === 'str') {
      this.next();
      return { kind: 'lit', value: t.value, line: t.line, col: t.col };
    }
    if (this.is('kw', 'true')) {
      this.next();
      return { kind: 'lit', value: true, line: t.line, col: t.col };
    }
    if (this.is('kw', 'false')) {
      this.next();
      return { kind: 'lit', value: false, line: t.line, col: t.col };
    }
    if (this.is('kw', 'null')) {
      this.next();
      return { kind: 'lit', value: null, line: t.line, col: t.col };
    }
    if (this.is('kw', 'fn')) {
      this.next();
      const params = this.parseParams();
      const body = this.parseBlock();
      return { kind: 'fnExpr', params, body, line: t.line, col: t.col };
    }
    if (t.type === 'ident') {
      this.next();
      return { kind: 'ident', name: t.value, line: t.line, col: t.col };
    }
    if (this.is('punc', '(')) {
      this.next();
      this.skipOnlyNl();
      const expr = this.parseExpr();
      this.skipOnlyNl();
      this.expect('punc', ')');
      return expr;
    }
    if (this.is('punc', '[')) {
      this.enterDepth();
      this.next();
      const items: Expr[] = [];
      this.skipOnlyNl();
      while (!this.is('punc', ']') && !this.is('eof')) {
        items.push(this.parseExpr());
        this.skipOnlyNl();
        if (this.is('punc', ',')) {
          this.next();
          this.skipOnlyNl();
        } else {
          break;
        }
      }
      this.expect('punc', ']');
      this.leaveDepth();
      return { kind: 'array', items, line: t.line, col: t.col };
    }
    if (this.is('punc', '{')) {
      this.enterDepth();
      this.next();
      const entries: Array<{ key: string; value: Expr }> = [];
      this.skipOnlyNl();
      while (!this.is('punc', '}') && !this.is('eof')) {
        const keyTok = this.cur();
        let key: string;
        if (keyTok.type === 'ident' || keyTok.type === 'str' || keyTok.type === 'kw') {
          key = this.next().value;
        } else {
          throw new SsError(`Expected object key, found "${keyTok.value || keyTok.type}".`, keyTok.line, keyTok.col);
        }
        this.skipOnlyNl();
        this.expect('punc', ':');
        this.skipOnlyNl();
        const value = this.parseExpr();
        entries.push({ key, value });
        this.skipOnlyNl();
        if (this.is('punc', ',')) {
          this.next();
          this.skipOnlyNl();
        } else {
          break;
        }
      }
      this.expect('punc', '}');
      this.leaveDepth();
      return { kind: 'object', entries, line: t.line, col: t.col };
    }
    throw new SsError(`Unexpected token "${t.value || t.type}".`, t.line, t.col);
  }
}

// ============================================================================
// Environment & Signals
// ============================================================================

class Env {
  private values = new Map<string, { val: RuntimeVal; isConst: boolean }>();
  private parent: Env | null;

  constructor(parent: Env | null = null) {
    this.parent = parent;
  }

  define(name: string, val: RuntimeVal, isConst = false) {
    this.values.set(name, { val, isConst });
  }

  get(name: string, line: number, col: number): RuntimeVal {
    if (this.values.has(name)) return this.values.get(name)!.val;
    if (this.parent) return this.parent.get(name, line, col);
    throw new SsError(`Undefined variable "${name}".`, line, col);
  }

  set(name: string, val: RuntimeVal, line: number, col: number) {
    const slot = this.values.get(name);
    if (slot) {
      if (slot.isConst) throw new SsError(`Cannot reassign constant "${name}".`, line, col);
      slot.val = val;
      return;
    }
    if (this.parent) {
      this.parent.set(name, val, line, col);
      return;
    }
    throw new SsError(`Undefined variable "${name}".`, line, col);
  }
}

class ReturnSignal {
  value: RuntimeVal;
  constructor(value: RuntimeVal) {
    this.value = value;
  }
}
const BREAK_SIGNAL = { __break: true };
const CONTINUE_SIGNAL = { __continue: true };

// ============================================================================
// Execution Context & Built-ins
// ============================================================================

interface ExecContext {
  steps: number;
  maxSteps: number;
  startedAt: number;
  maxTimeMs: number;
  callDepth: number;
  uiStack: SsUiNode[][];
  uiNodeCount: number;
  logs: SsLogEntry[];
  state: Record<string, SsValue>;
  permissions: Set<SsPermission>;
  handlers: Map<string, SsFunction>;
  handlerSeq: number;
  windowTitle?: string;
  toasts: string[];
  savedNotes: SsSavedNoteRequest[];
  notesPreview: Array<{ title: string; subject: string; topic: string }>;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSsFunction(v: unknown): v is SsFunction {
  return Boolean(v && typeof v === 'object' && (v as SsFunction).__ssFn === true);
}

function isSsNative(v: unknown): v is SsNativeFn {
  return Boolean(v && typeof v === 'object' && (v as SsNativeFn).__ssNative === true);
}

function isTruthy(v: RuntimeVal): boolean {
  if (v === null || v === false || v === 0 || v === '') return false;
  if (typeof v === 'number' && Number.isNaN(v)) return false;
  return true;
}

function toNum(v: RuntimeVal, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

export function formatSsValue(v: RuntimeVal, depth = 0): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (isSsFunction(v)) return `<fn ${v.name || 'anonymous'}>`;
  if (isSsNative(v)) return `<builtin ${v.name}>`;
  if (depth > 4) return '[...]';
  if (Array.isArray(v)) return `[${v.map((item) => formatSsValue(item, depth + 1)).join(', ')}]`;
  if (typeof v === 'object') {
    const entries = Object.entries(v)
      .slice(0, 24)
      .map(([k, val]) => `${k}: ${formatSsValue(val, depth + 1)}`);
    return `{ ${entries.join(', ')} }`;
  }
  return String(v);
}

function clonePlainStateValue(v: RuntimeVal, depth = 0): SsValue {
  if (depth > 8) return null;
  if (v === null || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') {
    return typeof v === 'number' && !Number.isFinite(v) ? 0 : v;
  }
  if (Array.isArray(v)) {
    return v.slice(0, 500).map((item) => clonePlainStateValue(item, depth + 1));
  }
  if (typeof v === 'object' && !isSsFunction(v) && !isSsNative(v)) {
    const out: Record<string, SsValue> = {};
    for (const [k, val] of Object.entries(v).slice(0, 120)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = clonePlainStateValue(val, depth + 1);
    }
    return out;
  }
  return null;
}

function tick(ctx: ExecContext, line: number, col: number) {
  ctx.steps += 1;
  if (ctx.steps > ctx.maxSteps) {
    throw new SsError(
      `Execution halted: exceeded safety limit of ${ctx.maxSteps.toLocaleString()} steps (check for an infinite loop).`,
      line,
      col,
    );
  }
  if ((ctx.steps & 255) === 0 && Date.now() - ctx.startedAt > ctx.maxTimeMs) {
    throw new SsError(
      `Execution timed out after ${ctx.maxTimeMs}ms to keep Scholar OS responsive.`,
      line,
      col,
    );
  }
}

function pushUiNode(ctx: ExecContext, node: SsUiNode) {
  if (ctx.uiNodeCount >= 220) {
    throw new SsError('UI node limit reached (max 220 components per render).');
  }
  ctx.uiNodeCount += 1;
  ctx.uiStack[ctx.uiStack.length - 1].push(node);
}

function asObj(v: RuntimeVal): Record<string, RuntimeVal> {
  if (v && typeof v === 'object' && !Array.isArray(v) && !isSsFunction(v) && !isSsNative(v)) {
    return v as Record<string, RuntimeVal>;
  }
  return {};
}

function native(name: string, call: SsNativeFn['call']): SsNativeFn {
  return { __ssNative: true, name, call };
}

function invokeFn(fn: RuntimeVal, args: SsValue[], ctx: ExecContext, line = 1, col = 1): RuntimeVal {
  if (isSsNative(fn)) {
    return fn.call(args, ctx);
  }
  if (isSsFunction(fn)) {
    if (ctx.callDepth >= 48) {
      throw new SsError('Call stack limit exceeded (max 48 nested calls).', line, col);
    }
    ctx.callDepth += 1;
    const local = new Env(fn.closure);
    fn.params.forEach((p, idx) => {
      local.define(p, idx < args.length ? args[idx] : null, false);
    });
    try {
      for (const stmt of fn.body) {
        execStmt(stmt, local, ctx);
      }
      return null;
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value;
      throw sig;
    } finally {
      ctx.callDepth -= 1;
    }
  }
  throw new SsError(`Attempted to call a non-function value (${formatSsValue(fn)}).`, line, col);
}

function createGlobalEnv(ctx: ExecContext): Env {
  const env = new Env(null);

  const pushLog = (tone: SsLogEntry['tone'], args: SsValue[]) => {
    if (ctx.logs.length >= 240) return;
    ctx.logs.push({ tone, text: args.map((a) => formatSsValue(a)).join(' ') });
  };

  env.define('print', native('print', (args) => { pushLog('log', args); return null; }), true);
  env.define('console', {
    log: native('console.log', (args) => { pushLog('log', args); return null; }),
    warn: native('console.warn', (args) => { pushLog('warn', args); return null; }),
    error: native('console.error', (args) => { pushLog('error', args); return null; }),
    info: native('console.info', (args) => { pushLog('system', args); return null; }),
  }, true);

  // Core conversions & helpers
  env.define('str', native('str', (args) => formatSsValue(args[0] ?? null)), true);
  env.define('num', native('num', (args) => toNum(args[0] ?? 0)), true);
  env.define('int', native('int', (args) => Math.trunc(toNum(args[0] ?? 0))), true);
  env.define('float', native('float', (args) => toNum(args[0] ?? 0)), true);
  env.define('bool', native('bool', (args) => isTruthy(args[0] ?? false)), true);
  env.define('len', native('len', (args) => {
    const v = args[0];
    if (typeof v === 'string' || Array.isArray(v)) return v.length;
    if (v && typeof v === 'object' && !isSsFunction(v)) return Object.keys(v).length;
    return 0;
  }), true);
  env.define('range', native('range', (args) => {
    let start = 0;
    let end = 0;
    let step = 1;
    if (args.length === 1) {
      end = Math.trunc(toNum(args[0]));
    } else if (args.length >= 2) {
      start = Math.trunc(toNum(args[0]));
      end = Math.trunc(toNum(args[1]));
      if (args.length >= 3) step = Math.trunc(toNum(args[2], 1));
    }
    if (step === 0) throw new SsError('range() step cannot be 0.');
    const out: number[] = [];
    if (step > 0) {
      for (let i = start; i < end && out.length < 2000; i += step) out.push(i);
    } else {
      for (let i = start; i > end && out.length < 2000; i += step) out.push(i);
    }
    return out;
  }), true);
  env.define('round', native('round', (args) => {
    const n = toNum(args[0]);
    const dp = Math.max(0, Math.min(10, Math.trunc(toNum(args[1], 0))));
    const factor = Math.pow(10, dp);
    return Math.round(n * factor) / factor;
  }), true);
  env.define('fixed', native('fixed', (args) => {
    const n = toNum(args[0]);
    const dp = Math.max(0, Math.min(8, Math.trunc(toNum(args[1], 2))));
    return n.toFixed(dp);
  }), true);
  env.define('push', native('push', (args) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new SsError('push() expects an array as first argument.');
    if (arr.length >= 2000) throw new SsError('Array size limit reached (max 2000).');
    arr.push(args[1] ?? null);
    return arr.length;
  }), true);
  env.define('pop', native('pop', (args) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new SsError('pop() expects an array.');
    return arr.pop() ?? null;
  }), true);
  env.define('slice', native('slice', (args) => {
    const target = args[0];
    const start = Math.trunc(toNum(args[1], 0));
    const end = args[2] === undefined ? undefined : Math.trunc(toNum(args[2]));
    if (typeof target === 'string' || Array.isArray(target)) return target.slice(start, end);
    return '';
  }), true);
  env.define('keys', native('keys', (args) => {
    const obj = asObj(args[0] ?? null);
    return Object.keys(obj);
  }), true);

  // String helpers
  env.define('upper', native('upper', (a) => formatSsValue(a[0]).toUpperCase()), true);
  env.define('lower', native('lower', (a) => formatSsValue(a[0]).toLowerCase()), true);
  env.define('trim', native('trim', (a) => formatSsValue(a[0]).trim()), true);
  env.define('split', native('split', (a) => formatSsValue(a[0]).split(formatSsValue(a[1] ?? ','))), true);
  env.define('join', native('join', (a) => (Array.isArray(a[0]) ? a[0].map((x) => formatSsValue(x)).join(formatSsValue(a[1] ?? ', ')) : '')), true);
  env.define('replace', native('replace', (a) => formatSsValue(a[0]).split(formatSsValue(a[1] ?? '')).join(formatSsValue(a[2] ?? ''))), true);
  env.define('includes', native('includes', (a) => {
    if (typeof a[0] === 'string') return a[0].includes(formatSsValue(a[1]));
    if (Array.isArray(a[0])) return a[0].some((x) => x === a[1]);
    return false;
  }), true);
  env.define('text', {
    upper: native('text.upper', (a) => formatSsValue(a[0]).toUpperCase()),
    lower: native('text.lower', (a) => formatSsValue(a[0]).toLowerCase()),
    trim: native('text.trim', (a) => formatSsValue(a[0]).trim()),
    split: native('text.split', (a) => formatSsValue(a[0]).split(formatSsValue(a[1] ?? ','))),
    join: native('text.join', (a) => (Array.isArray(a[0]) ? a[0].map((x) => formatSsValue(x)).join(formatSsValue(a[1] ?? ', ')) : '')),
    replace: native('text.replace', (a) => formatSsValue(a[0]).split(formatSsValue(a[1] ?? '')).join(formatSsValue(a[2] ?? ''))),
    includes: native('text.includes', (a) => formatSsValue(a[0]).includes(formatSsValue(a[1] ?? ''))),
    len: native('text.len', (a) => formatSsValue(a[0]).length),
  }, true);

  // Math helpers
  env.define('math', {
    PI: Math.PI,
    E: Math.E,
    abs: native('math.abs', (a) => Math.abs(toNum(a[0]))),
    sqrt: native('math.sqrt', (a) => Math.sqrt(Math.max(0, toNum(a[0])))),
    pow: native('math.pow', (a) => Math.pow(toNum(a[0]), toNum(a[1], 1))),
    round: native('math.round', (a) => {
      const dp = Math.max(0, Math.min(10, Math.trunc(toNum(a[1], 0))));
      const f = Math.pow(10, dp);
      return Math.round(toNum(a[0]) * f) / f;
    }),
    floor: native('math.floor', (a) => Math.floor(toNum(a[0]))),
    ceil: native('math.ceil', (a) => Math.ceil(toNum(a[0]))),
    min: native('math.min', (a) => (a.length ? Math.min(...a.map((x) => toNum(x))) : 0)),
    max: native('math.max', (a) => (a.length ? Math.max(...a.map((x) => toNum(x))) : 0)),
    sin: native('math.sin', (a) => Math.sin(toNum(a[0]))),
    cos: native('math.cos', (a) => Math.cos(toNum(a[0]))),
    tan: native('math.tan', (a) => Math.tan(toNum(a[0]))),
    rad: native('math.rad', (a) => (toNum(a[0]) * Math.PI) / 180),
    deg: native('math.deg', (a) => (toNum(a[0]) * 180) / Math.PI),
    log: native('math.log', (a) => Math.log(Math.max(1e-12, toNum(a[0])))),
    log10: native('math.log10', (a) => Math.log10(Math.max(1e-12, toNum(a[0])))),
    exp: native('math.exp', (a) => Math.exp(Math.max(-50, Math.min(50, toNum(a[0]))))),
    clamp: native('math.clamp', (a) => Math.max(toNum(a[1], 0), Math.min(toNum(a[2], 1), toNum(a[0])))),
    random: native('math.random', () => Math.random()),
    randInt: native('math.randInt', (a) => {
      const lo = Math.trunc(toNum(a[0], 0));
      const hi = Math.trunc(toNum(a[1], 10));
      return lo + Math.floor(Math.random() * (Math.max(lo, hi) - lo + 1));
    }),
  }, true);

  // Persistent per-app reactive state
  env.define('state', {
    get: native('state.get', (args) => {
      const key = formatSsValue(args[0] ?? '').slice(0, 80);
      if (!key || FORBIDDEN_KEYS.has(key)) return args[1] ?? null;
      if (Object.prototype.hasOwnProperty.call(ctx.state, key)) {
        return clonePlainStateValue(ctx.state[key]);
      }
      return args[1] ?? null;
    }),
    set: native('state.set', (args) => {
      const key = formatSsValue(args[0] ?? '').slice(0, 80);
      if (!key || FORBIDDEN_KEYS.has(key)) return null;
      ctx.state[key] = clonePlainStateValue(args[1] ?? null);
      return ctx.state[key];
    }),
    remove: native('state.remove', (args) => {
      const key = formatSsValue(args[0] ?? '').slice(0, 80);
      if (key && !FORBIDDEN_KEYS.has(key)) delete ctx.state[key];
      return null;
    }),
    all: native('state.all', () => clonePlainStateValue(ctx.state)),
  }, true);

  // Window metadata helpers
  env.define('window', {
    title: native('window.title', (args) => {
      ctx.windowTitle = formatSsValue(args[0] ?? '').slice(0, 64);
      return null;
    }),
    toast: native('window.toast', (args) => {
      if (ctx.toasts.length < 6) {
        ctx.toasts.push(formatSsValue(args[0] ?? '').slice(0, 140));
      }
      return null;
    }),
  }, true);

  // Notes Vault integration (permission-checked)
  const VALID_SUBJECTS = new Set(['Physics', 'Chemistry', 'Computer Science', 'Mathematics']);
  env.define('notes', {
    save: native('notes.save', (args) => {
      if (!ctx.permissions.has('notes')) {
        pushLog('warn', ['notes.save blocked — grant "notes" permission to this app.']);
        return false;
      }
      const title = formatSsValue(args[0] ?? 'ScholarScript Note').trim().slice(0, 80) || 'ScholarScript Note';
      const content = formatSsValue(args[1] ?? '').slice(0, 20_000);
      const rawSub = formatSsValue(args[2] ?? 'Computer Science').trim();
      const subject = (VALID_SUBJECTS.has(rawSub) ? rawSub : 'Computer Science') as SsSavedNoteRequest['subject'];
      if (ctx.savedNotes.length < 5) {
        ctx.savedNotes.push({ title, content, subject });
      }
      pushLog('system', [`Saved note "${title}" (${subject}) to Notes Vault.`]);
      return true;
    }),
    list: native('notes.list', () => {
      if (!ctx.permissions.has('notes')) return [];
      return ctx.notesPreview.map((n) => ({ title: n.title, subject: n.subject, topic: n.topic }));
    }),
  }, true);

  // Declarative UI toolkit
  const getStateString = (key: string, fallback: string) => {
    if (key && !FORBIDDEN_KEYS.has(key) && Object.prototype.hasOwnProperty.call(ctx.state, key)) {
      return formatSsValue(ctx.state[key]);
    }
    return fallback;
  };

  env.define('ui', {
    clear: native('ui.clear', () => {
      ctx.uiStack = [[]];
      ctx.uiNodeCount = 0;
      return null;
    }),
    panel: native('ui.panel', (args, c) => {
      const title = formatSsValue(args[0] ?? '').slice(0, 100);
      const second = args[1];
      const third = args[2];
      let subtitle: string | undefined;
      let builder: RuntimeVal | undefined;
      if (isSsFunction(second)) {
        builder = second;
      } else {
        subtitle = second ? formatSsValue(second).slice(0, 160) : undefined;
        builder = third;
      }
      const children: SsUiNode[] = [];
      if (isSsFunction(builder)) {
        c.uiStack.push(children);
        try {
          invokeFn(builder, [], c);
        } finally {
          c.uiStack.pop();
        }
      }
      pushUiNode(c, { kind: 'panel', title, subtitle, children });
      return null;
    }),
    row: native('ui.row', (args, c) => {
      const builder = isSsFunction(args[0]) ? args[0] : args[1];
      const opts = !isSsFunction(args[0]) ? asObj(args[0] ?? null) : asObj(args[1] ?? null);
      const children: SsUiNode[] = [];
      if (isSsFunction(builder)) {
        c.uiStack.push(children);
        try {
          invokeFn(builder, [], c);
        } finally {
          c.uiStack.pop();
        }
      }
      pushUiNode(c, { kind: 'row', gap: Math.max(4, Math.min(24, toNum(opts.gap, 8))), children });
      return null;
    }),
    heading: native('ui.heading', (args, c) => {
      const level = toNum(args[1], 2);
      pushUiNode(c, {
        kind: 'heading',
        text: formatSsValue(args[0] ?? '').slice(0, 200),
        level: level === 1 ? 1 : level === 3 ? 3 : 2,
      });
      return null;
    }),
    text: native('ui.text', (args, c) => {
      const opts = typeof args[1] === 'string' ? { tone: args[1] } : asObj(args[1] ?? null);
      const tone = formatSsValue(opts.tone ?? 'default');
      pushUiNode(c, {
        kind: 'text',
        text: formatSsValue(args[0] ?? '').slice(0, 4000),
        tone: tone === 'muted' || tone === 'accent' || tone === 'success' || tone === 'danger' ? tone : 'default',
      });
      return null;
    }),
    badge: native('ui.badge', (args, c) => {
      const tone = formatSsValue(args[1] ?? 'default');
      pushUiNode(c, {
        kind: 'badge',
        text: formatSsValue(args[0] ?? '').slice(0, 60),
        tone: tone === 'accent' || tone === 'success' || tone === 'warning' || tone === 'danger' ? tone : 'default',
      });
      return null;
    }),
    metric: native('ui.metric', (args, c) => {
      pushUiNode(c, {
        kind: 'metric',
        label: formatSsValue(args[0] ?? '').slice(0, 60),
        value: formatSsValue(args[1] ?? '').slice(0, 60),
        hint: args[2] !== undefined ? formatSsValue(args[2]).slice(0, 80) : undefined,
      });
      return null;
    }),
    input: native('ui.input', (args, c) => {
      const stateKey = formatSsValue(args[0] ?? 'input').slice(0, 60);
      const placeholder = typeof args[1] === 'string' ? args[1] : '';
      const opts = asObj((typeof args[1] === 'object' && args[1] !== null ? args[1] : args[2]) ?? null);
      const fallback = opts.default !== undefined ? formatSsValue(opts.default) : '';
      pushUiNode(c, {
        kind: 'input',
        stateKey,
        label: opts.label ? formatSsValue(opts.label).slice(0, 80) : undefined,
        placeholder: (opts.placeholder ? formatSsValue(opts.placeholder) : placeholder).slice(0, 120),
        inputType: opts.type === 'number' ? 'number' : 'text',
        value: getStateString(stateKey, fallback),
      });
      return null;
    }),
    textarea: native('ui.textarea', (args, c) => {
      const stateKey = formatSsValue(args[0] ?? 'text').slice(0, 60);
      const placeholder = typeof args[1] === 'string' ? args[1] : '';
      const opts = asObj((typeof args[1] === 'object' && args[1] !== null ? args[1] : args[2]) ?? null);
      pushUiNode(c, {
        kind: 'textarea',
        stateKey,
        label: opts.label ? formatSsValue(opts.label).slice(0, 80) : undefined,
        placeholder: (opts.placeholder ? formatSsValue(opts.placeholder) : placeholder).slice(0, 120),
        rows: Math.max(2, Math.min(12, Math.trunc(toNum(opts.rows, 3)))),
        value: getStateString(stateKey, opts.default !== undefined ? formatSsValue(opts.default) : ''),
      });
      return null;
    }),
    select: native('ui.select', (args, c) => {
      const stateKey = formatSsValue(args[0] ?? 'choice').slice(0, 60);
      const options = Array.isArray(args[1]) ? args[1].map((o) => formatSsValue(o).slice(0, 80)).slice(0, 50) : [];
      const opts = asObj(args[2] ?? null);
      pushUiNode(c, {
        kind: 'select',
        stateKey,
        label: opts.label ? formatSsValue(opts.label).slice(0, 80) : undefined,
        options,
        value: getStateString(stateKey, options[0] ?? ''),
      });
      return null;
    }),
    slider: native('ui.slider', (args, c) => {
      const stateKey = formatSsValue(args[0] ?? 'slider').slice(0, 60);
      const min = toNum(args[1], 0);
      const max = toNum(args[2], 100);
      const opts = asObj(args[3] ?? null);
      const step = Math.max(0.01, toNum(opts.step, 1));
      const fallback = opts.default !== undefined ? toNum(opts.default, min) : min;
      const value = Object.prototype.hasOwnProperty.call(c.state, stateKey)
        ? toNum(c.state[stateKey], fallback)
        : fallback;
      pushUiNode(c, {
        kind: 'slider',
        stateKey,
        label: opts.label ? formatSsValue(opts.label).slice(0, 80) : undefined,
        min,
        max,
        step,
        value,
      });
      return null;
    }),
    button: native('ui.button', (args, c) => {
      const label = formatSsValue(args[0] ?? 'Button').slice(0, 80);
      const handler = args[1];
      const opts = typeof args[2] === 'string' ? { variant: args[2] } : asObj(args[2] ?? null);
      const handlerId = `btn-${++c.handlerSeq}`;
      if (isSsFunction(handler)) {
        c.handlers.set(handlerId, handler);
      }
      const v = formatSsValue(opts.variant ?? 'primary');
      pushUiNode(c, {
        kind: 'button',
        label,
        handlerId,
        variant: v === 'secondary' || v === 'outline' || v === 'danger' ? v : 'primary',
      });
      return null;
    }),
    progress: native('ui.progress', (args, c) => {
      pushUiNode(c, {
        kind: 'progress',
        value: toNum(args[0], 0),
        max: Math.max(1, toNum(args[1], 100)),
        label: args[2] !== undefined ? formatSsValue(args[2]).slice(0, 80) : undefined,
      });
      return null;
    }),
    divider: native('ui.divider', (_args, c) => {
      pushUiNode(c, { kind: 'divider' });
      return null;
    }),
    canvas: native('ui.canvas', (args, c) => {
      if (!c.permissions.has('canvas')) {
        pushUiNode(c, { kind: 'text', text: 'Canvas blocked — grant "canvas" permission to render graphics.', tone: 'muted' });
        return null;
      }
      const width = Math.max(120, Math.min(900, Math.trunc(toNum(args[0], 420))));
      const height = Math.max(80, Math.min(540, Math.trunc(toNum(args[1], 220))));
      const drawFn = args[2];
      const commands: SsCanvasCmd[] = [];
      const pushCmd = (cmd: SsCanvasCmd) => {
        if (commands.length < 1500) commands.push(cmd);
      };
      const canvasApi = {
        clear: native('ctx.clear', (a) => { pushCmd({ op: 'clear', color: formatSsValue(a[0] ?? '#0f172a') }); return null; }),
        rect: native('ctx.rect', (a) => {
          const opts = typeof a[4] === 'string' ? { fill: a[4] } : asObj(a[4] ?? null);
          pushCmd({
            op: 'rect',
            x: toNum(a[0]),
            y: toNum(a[1]),
            w: toNum(a[2]),
            h: toNum(a[3]),
            fill: opts.fill ? formatSsValue(opts.fill) : undefined,
            stroke: opts.stroke ? formatSsValue(opts.stroke) : undefined,
            lineWidth: opts.lineWidth ? toNum(opts.lineWidth, 1) : undefined,
            radius: opts.radius ? toNum(opts.radius, 0) : undefined,
          });
          return null;
        }),
        circle: native('ctx.circle', (a) => {
          const opts = typeof a[3] === 'string' ? { fill: a[3] } : asObj(a[3] ?? null);
          pushCmd({
            op: 'circle',
            x: toNum(a[0]),
            y: toNum(a[1]),
            r: Math.max(0.5, toNum(a[2], 4)),
            fill: opts.fill ? formatSsValue(opts.fill) : undefined,
            stroke: opts.stroke ? formatSsValue(opts.stroke) : undefined,
            lineWidth: opts.lineWidth ? toNum(opts.lineWidth, 1) : undefined,
          });
          return null;
        }),
        line: native('ctx.line', (a) => {
          pushCmd({
            op: 'line',
            x1: toNum(a[0]),
            y1: toNum(a[1]),
            x2: toNum(a[2]),
            y2: toNum(a[3]),
            stroke: formatSsValue(a[4] ?? '#38bdf8'),
            lineWidth: a[5] !== undefined ? toNum(a[5], 1.5) : 1.5,
          });
          return null;
        }),
        text: native('ctx.text', (a) => {
          const opts = typeof a[3] === 'string' ? { color: a[3] } : asObj(a[3] ?? null);
          const align = formatSsValue(opts.align ?? 'left');
          pushCmd({
            op: 'text',
            text: formatSsValue(a[0] ?? '').slice(0, 140),
            x: toNum(a[1]),
            y: toNum(a[2]),
            color: opts.color ? formatSsValue(opts.color) : '#e2e8f0',
            size: opts.size ? Math.max(8, Math.min(48, toNum(opts.size, 12))) : 12,
            align: align === 'center' || align === 'right' ? align : 'left',
          });
          return null;
        }),
      };
      if (isSsFunction(drawFn)) {
        invokeFn(drawFn, [canvasApi as unknown as SsValue], c);
      }
      pushUiNode(c, { kind: 'canvas', width, height, commands });
      return null;
    }),
  }, true);

  return env;
}

// ============================================================================
// Evaluator
// ============================================================================

function execStmt(stmt: Stmt, env: Env, ctx: ExecContext) {
  tick(ctx, stmt.line, stmt.col);
  switch (stmt.kind) {
    case 'var': {
      const val = evalExpr(stmt.init, env, ctx);
      env.define(stmt.name, val, stmt.isConst);
      return;
    }
    case 'fn': {
      const fn: SsFunction = { __ssFn: true, name: stmt.name, params: stmt.params, body: stmt.body, closure: env };
      env.define(stmt.name, fn, false);
      return;
    }
    case 'if': {
      const branch = isTruthy(evalExpr(stmt.test, env, ctx)) ? stmt.consequent : stmt.alternate;
      if (branch) {
        const scoped = new Env(env);
        for (const s of branch) execStmt(s, scoped, ctx);
      }
      return;
    }
    case 'while': {
      while (isTruthy(evalExpr(stmt.test, env, ctx))) {
        tick(ctx, stmt.line, stmt.col);
        const scoped = new Env(env);
        try {
          for (const s of stmt.body) execStmt(s, scoped, ctx);
        } catch (sig) {
          if (sig === BREAK_SIGNAL) break;
          if (sig === CONTINUE_SIGNAL) continue;
          throw sig;
        }
      }
      return;
    }
    case 'forIn': {
      const iter = evalExpr(stmt.iterable, env, ctx);
      const list: RuntimeVal[] = Array.isArray(iter)
        ? iter
        : typeof iter === 'string'
        ? iter.split('')
        : [];
      for (const item of list) {
        tick(ctx, stmt.line, stmt.col);
        const scoped = new Env(env);
        scoped.define(stmt.item, item, false);
        try {
          for (const s of stmt.body) execStmt(s, scoped, ctx);
        } catch (sig) {
          if (sig === BREAK_SIGNAL) break;
          if (sig === CONTINUE_SIGNAL) continue;
          throw sig;
        }
      }
      return;
    }
    case 'forC': {
      const loopEnv = new Env(env);
      if (stmt.init) execStmt(stmt.init, loopEnv, ctx);
      while (!stmt.test || isTruthy(evalExpr(stmt.test, loopEnv, ctx))) {
        tick(ctx, stmt.line, stmt.col);
        const scoped = new Env(loopEnv);
        try {
          for (const s of stmt.body) execStmt(s, scoped, ctx);
        } catch (sig) {
          if (sig === BREAK_SIGNAL) break;
          if (sig === CONTINUE_SIGNAL) {
            if (stmt.update) evalExpr(stmt.update, loopEnv, ctx);
            continue;
          }
          throw sig;
        }
        if (stmt.update) evalExpr(stmt.update, loopEnv, ctx);
      }
      return;
    }
    case 'return': {
      const val = stmt.value ? evalExpr(stmt.value, env, ctx) : null;
      throw new ReturnSignal(val);
    }
    case 'break':
      throw BREAK_SIGNAL;
    case 'continue':
      throw CONTINUE_SIGNAL;
    case 'expr':
      evalExpr(stmt.expr, env, ctx);
      return;
  }
}

function evalExpr(expr: Expr, env: Env, ctx: ExecContext): RuntimeVal {
  tick(ctx, expr.line, expr.col);
  switch (expr.kind) {
    case 'lit':
      return expr.value;
    case 'ident':
      return env.get(expr.name, expr.line, expr.col);
    case 'array':
      return expr.items.map((item) => evalExpr(item, env, ctx) as SsValue);
    case 'object': {
      const out: Record<string, SsValue> = {};
      for (const entry of expr.entries) {
        if (FORBIDDEN_KEYS.has(entry.key)) continue;
        out[entry.key] = evalExpr(entry.value, env, ctx) as SsValue;
      }
      return out;
    }
    case 'fnExpr':
      return { __ssFn: true, name: 'anonymous', params: expr.params, body: expr.body, closure: env };
    case 'unary': {
      const v = evalExpr(expr.arg, env, ctx);
      if (expr.op === '-') return -toNum(v);
      if (expr.op === '!') return !isTruthy(v);
      return v;
    }
    case 'binary': {
      if (expr.op === '&&') {
        const l = evalExpr(expr.left, env, ctx);
        return isTruthy(l) ? evalExpr(expr.right, env, ctx) : l;
      }
      if (expr.op === '||') {
        const l = evalExpr(expr.left, env, ctx);
        return isTruthy(l) ? l : evalExpr(expr.right, env, ctx);
      }
      const l = evalExpr(expr.left, env, ctx);
      const r = evalExpr(expr.right, env, ctx);
      switch (expr.op) {
        case '+':
          if (typeof l === 'string' || typeof r === 'string') return formatSsValue(l) + formatSsValue(r);
          return toNum(l) + toNum(r);
        case '-':
          return toNum(l) - toNum(r);
        case '*':
          return toNum(l) * toNum(r);
        case '/': {
          const denom = toNum(r);
          return denom === 0 ? 0 : toNum(l) / denom;
        }
        case '%': {
          const denom = toNum(r);
          return denom === 0 ? 0 : toNum(l) % denom;
        }
        case '**':
          return Math.pow(toNum(l), toNum(r));
        case '==':
          return l === r;
        case '!=':
          return l !== r;
        case '<':
          return typeof l === 'string' && typeof r === 'string' ? l < r : toNum(l) < toNum(r);
        case '<=':
          return typeof l === 'string' && typeof r === 'string' ? l <= r : toNum(l) <= toNum(r);
        case '>':
          return typeof l === 'string' && typeof r === 'string' ? l > r : toNum(l) > toNum(r);
        case '>=':
          return typeof l === 'string' && typeof r === 'string' ? l >= r : toNum(l) >= toNum(r);
        default:
          return null;
      }
    }
    case 'assign': {
      const rhs = evalExpr(expr.value, env, ctx);
      const applyOp = (cur: RuntimeVal): RuntimeVal => {
        if (expr.op === '=') return rhs;
        if (expr.op === '+=') {
          return typeof cur === 'string' || typeof rhs === 'string'
            ? formatSsValue(cur) + formatSsValue(rhs)
            : toNum(cur) + toNum(rhs);
        }
        if (expr.op === '-=') return toNum(cur) - toNum(rhs);
        if (expr.op === '*=') return toNum(cur) * toNum(rhs);
        if (expr.op === '/=') {
          const d = toNum(rhs);
          return d === 0 ? 0 : toNum(cur) / d;
        }
        return rhs;
      };
      if (expr.target.kind === 'ident') {
        const nextVal = expr.op === '=' ? rhs : applyOp(env.get(expr.target.name, expr.line, expr.col));
        env.set(expr.target.name, nextVal, expr.line, expr.col);
        return nextVal;
      }
      if (expr.target.kind === 'member') {
        const obj = evalExpr(expr.target.object, env, ctx);
        if (FORBIDDEN_KEYS.has(expr.target.prop)) {
          throw new SsError(`Forbidden property "${expr.target.prop}".`, expr.line, expr.col);
        }
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
          throw new SsError('Cannot set property on non-object.', expr.line, expr.col);
        }
        const rec = obj as Record<string, RuntimeVal>;
        const nextVal = applyOp(rec[expr.target.prop] ?? null);
        rec[expr.target.prop] = nextVal;
        return nextVal;
      }
      if (expr.target.kind === 'index') {
        const obj = evalExpr(expr.target.object, env, ctx);
        const idx = evalExpr(expr.target.index, env, ctx);
        if (Array.isArray(obj)) {
          const i = Math.trunc(toNum(idx, -1));
          if (i < 0 || i > 2000) throw new SsError(`Array index out of bounds: ${i}.`, expr.line, expr.col);
          const nextVal = applyOp(obj[i] ?? null);
          obj[i] = nextVal as SsValue;
          return nextVal;
        }
        if (obj && typeof obj === 'object') {
          const key = formatSsValue(idx);
          if (FORBIDDEN_KEYS.has(key)) throw new SsError(`Forbidden key "${key}".`, expr.line, expr.col);
          const rec = obj as Record<string, RuntimeVal>;
          const nextVal = applyOp(rec[key] ?? null);
          rec[key] = nextVal;
          return nextVal;
        }
      }
      return null;
    }
    case 'member': {
      const obj = evalExpr(expr.object, env, ctx);
      if (FORBIDDEN_KEYS.has(expr.prop)) return null;
      if (Array.isArray(obj) || typeof obj === 'string') {
        if (expr.prop === 'length') return obj.length;
        return null;
      }
      if (obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, expr.prop)) {
        return (obj as Record<string, RuntimeVal>)[expr.prop];
      }
      return null;
    }
    case 'index': {
      const obj = evalExpr(expr.object, env, ctx);
      const idx = evalExpr(expr.index, env, ctx);
      if (Array.isArray(obj)) {
        const i = Math.trunc(toNum(idx, -1));
        return i >= 0 && i < obj.length ? obj[i] : null;
      }
      if (typeof obj === 'string') {
        const i = Math.trunc(toNum(idx, -1));
        return i >= 0 && i < obj.length ? obj[i] : '';
      }
      if (obj && typeof obj === 'object') {
        const key = formatSsValue(idx);
        if (FORBIDDEN_KEYS.has(key)) return null;
        return Object.prototype.hasOwnProperty.call(obj, key)
          ? (obj as Record<string, RuntimeVal>)[key]
          : null;
      }
      return null;
    }
    case 'call': {
      const callee = evalExpr(expr.callee, env, ctx);
      const args = expr.args.map((a) => evalExpr(a, env, ctx) as SsValue);
      return invokeFn(callee, args, ctx, expr.line, expr.col);
    }
  }
}

// ============================================================================
// Public API
// ============================================================================

export function checkScholarScript(source: string): { ok: true; statements: number } | { ok: false; error: SsDiagnostic } {
  try {
    const tokens = tokenize(source.slice(0, 120_000));
    const parser = new Parser(tokens);
    const stmts = parser.parseProgram();
    return { ok: true, statements: stmts.length };
  } catch (err) {
    if (err instanceof SsError) {
      return { ok: false, error: { line: err.line, col: err.col, message: err.message } };
    }
    return {
      ok: false,
      error: { line: 1, col: 1, message: err instanceof Error ? err.message : 'Syntax error' },
    };
  }
}

export function runScholarScript(source: string, opts: SsRunOptions = {}): SsRunResult {
  const startedAt = Date.now();
  const initialState: Record<string, SsValue> = {};
  if (opts.initialState) {
    for (const [k, v] of Object.entries(opts.initialState)) {
      if (!FORBIDDEN_KEYS.has(k)) initialState[k] = clonePlainStateValue(v);
    }
  }

  const ctx: ExecContext = {
    steps: 0,
    maxSteps: opts.maxSteps ?? 40_000,
    startedAt,
    maxTimeMs: opts.maxTimeMs ?? 250,
    callDepth: 0,
    uiStack: [[]],
    uiNodeCount: 0,
    logs: [],
    state: initialState,
    permissions: new Set<SsPermission>(opts.permissions ?? ['storage', 'canvas', 'notes']),
    handlers: new Map(),
    handlerSeq: 0,
    toasts: [],
    savedNotes: [],
    notesPreview: opts.notesPreview ?? [],
  };

  try {
    const tokens = tokenize(source.slice(0, 120_000));
    const parser = new Parser(tokens);
    const program = parser.parseProgram();
    const env = createGlobalEnv(ctx);

    for (const stmt of program) {
      execStmt(stmt, env, ctx);
    }

    // If a button handler was invoked, run it, then re-render cleanly if UI had nodes
    if (opts.invokeHandler) {
      invokeFn(opts.invokeHandler, [], ctx);
    }

    return {
      ok: true,
      ui: ctx.uiStack[0],
      logs: ctx.logs,
      state: ctx.state,
      windowTitle: ctx.windowTitle,
      toasts: ctx.toasts,
      savedNotes: ctx.savedNotes,
      stepsUsed: ctx.steps,
      durationMs: Math.max(0, Date.now() - startedAt),
      handlers: ctx.handlers,
    };
  } catch (err) {
    const diag: SsDiagnostic =
      err instanceof SsError
        ? { line: err.line, col: err.col, message: err.message }
        : { line: 1, col: 1, message: err instanceof Error ? err.message : 'Runtime error' };
    ctx.logs.push({ tone: 'error', text: `Line ${diag.line}:${diag.col} — ${diag.message}` });
    return {
      ok: false,
      error: diag,
      ui: ctx.uiStack[0],
      logs: ctx.logs,
      state: ctx.state,
      windowTitle: ctx.windowTitle,
      toasts: ctx.toasts,
      savedNotes: ctx.savedNotes,
      stepsUsed: ctx.steps,
      durationMs: Math.max(0, Date.now() - startedAt),
      handlers: ctx.handlers,
    };
  }
}

/**
 * Trigger a button click by handlerId: runs the handler against current state,
 * then re-runs the script cleanly to rebuild the reactive UI tree & capture notes/toasts.
 */
export function triggerScholarScriptHandler(
  source: string,
  handlerId: string,
  currentState: Record<string, SsValue>,
  opts: Omit<SsRunOptions, 'initialState' | 'invokeHandler'> = {},
): SsRunResult {
  // First execute to obtain matching handler in fresh sandbox (deterministic UI tree)
  const first = runScholarScript(source, { ...opts, initialState: currentState });
  if (!first.ok) return first;
  const handler = first.handlers.get(handlerId);
  if (!handler) return first;

  const startedAt = Date.now();
  const ctx: ExecContext = {
    steps: 0,
    maxSteps: opts.maxSteps ?? 40_000,
    startedAt,
    maxTimeMs: opts.maxTimeMs ?? 250,
    callDepth: 0,
    uiStack: [[]],
    uiNodeCount: 0,
    logs: [],
    state: first.state,
    permissions: new Set<SsPermission>(opts.permissions ?? ['storage', 'canvas', 'notes']),
    handlers: new Map(),
    handlerSeq: 0,
    toasts: [],
    savedNotes: [],
    notesPreview: opts.notesPreview ?? [],
  };

  try {
    // Re-bind stateful built-ins so the handler mutates `ctx.state` directly
    // Walk up closure chain to update global env bindings or execute via fresh run with cloned handler closure.
    let root = handler.closure;
    while ((root as unknown as { parent: Env | null }).parent) {
      root = (root as unknown as { parent: Env | null }).parent!;
    }
    const freshGlobal = createGlobalEnv(ctx);
    (freshGlobal as unknown as { values: Map<string, { val: RuntimeVal; isConst: boolean }> }).values.forEach(
      (v, k) => {
        (root as unknown as { values: Map<string, { val: RuntimeVal; isConst: boolean }> }).values.set(k, v);
      },
    );
    invokeFn(handler, [], ctx);
  } catch (err) {
    const diag: SsDiagnostic =
      err instanceof SsError
        ? { line: err.line, col: err.col, message: err.message }
        : { line: 1, col: 1, message: err instanceof Error ? err.message : 'Handler error' };
    return {
      ...first,
      ok: false,
      error: diag,
      logs: [...ctx.logs, { tone: 'error', text: `Line ${diag.line}:${diag.col} — ${diag.message}` }],
    };
  }

  const rerendered = runScholarScript(source, { ...opts, initialState: ctx.state });
  return {
    ...rerendered,
    logs: [...ctx.logs, ...rerendered.logs].slice(-200),
    toasts: [...ctx.toasts, ...rerendered.toasts],
    savedNotes: [...ctx.savedNotes, ...rerendered.savedNotes],
  };
}

export function createStarterScholarScript(appTitle = 'Study Pulse'): string {
  return `// ${appTitle} — ScholarScript (.ss) Starter App
// Runs 100% offline inside Scholar OS sandbox

window.title("${appTitle}")

const count = num(state.get("count", 0))
const goal = math.max(1, num(state.get("goal", 5)))
const topic = str(state.get("topic", "Electromagnetic Induction"))
const pct = math.min(100, math.round((count / goal) * 100))

ui.panel("${appTitle}", "Track quick revision sprints offline", fn() {
  ui.input("topic", "Topic you are revising", { label: "Current topic", default: "Electromagnetic Induction" })

  ui.row(fn() {
    ui.metric("Completed", str(count) + " / " + str(goal))
    ui.metric("Progress", str(pct) + "%")
  })

  ui.progress(count, goal, "Session goal")

  ui.row(fn() {
    ui.button("+1 Sprint", fn() {
      const next = num(state.get("count", 0)) + 1
      state.set("count", next)
      console.log("Logged sprint #" + str(next) + " for " + str(state.get("topic", topic)))
    }, "primary")

    ui.button("Reset", fn() {
      state.set("count", 0)
      window.toast("Sprint counter reset")
    }, "outline")

    ui.button("Save to Notes", fn() {
      const t = str(state.get("topic", topic))
      const c = num(state.get("count", 0))
      notes.save("Sprint Log: " + t, "Completed " + str(c) + " revision sprint(s) on " + t + ".", "Physics")
      window.toast("Saved summary to Notes Vault")
    }, "secondary")
  })
})

console.log("Ready: " + topic + " (" + str(pct) + "%)")
`;
}
