/**
 * Quanta (.qnt) — A clean, sandboxed, STEM-first programming language built
 * natively for Scholar OS.
 *
 * Distinctive features:
 * - Immutable `bind` and mutable `mut` bindings
 * - First-class physical quantities & unit tracking (`10 @ m / 2 @ s => 5 @ m/s`)
 * - Pipeline operator (`data |> filter(x -> x > 2) |> map(x -> x * 10) |> sum`)
 * - Inclusive/exclusive ranges (`1..5`, `1..=5`)
 * - Expression-bodied & block functions (`fn f(x) => x * x`), arrow lambdas
 * - Pattern matching with range & comparator guards (`match score { >= 90 -> "A*", ... }`)
 * - `when cond { ... } else { ... }` conditionals & `repeat x in iter { ... }`
 * - Built-in numerical calculus (`deriv`, `integrate`, `solve`), stats, vectors, constants
 * - Safe deterministic execution budget (50,000 steps, 128 call-stack frames)
 * - Structured `plot(pointsOrFn, title)` output for visual charts in Scholar Code
 */

export const QUANTA_KEYWORDS = new Set([
  'bind',
  'mut',
  'fn',
  'return',
  'when',
  'else',
  'match',
  'repeat',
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

export const QUANTA_BUILTINS = new Set([
  'emit',
  'assert',
  'plot',
  'len',
  'sum',
  'mean',
  'median',
  'stdev',
  'min',
  'max',
  'abs',
  'round',
  'floor',
  'ceil',
  'sqrt',
  'pow',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'ln',
  'log',
  'exp',
  'map',
  'filter',
  'reduce',
  'range',
  'sort',
  'reverse',
  'push',
  'keys',
  'values',
  'join',
  'split',
  'str',
  'num',
  'type',
  'deriv',
  'integrate',
  'solve',
  'vec_dot',
  'vec_mag',
  'PI',
  'E',
  'G',
  'C_LIGHT',
  'AVOGADRO',
  'PLANCK',
]);

export interface QuantaError {
  message: string;
  line: number;
  col: number;
}

export interface QuantaPlot {
  title: string;
  points: Array<{ x: number; y: number }>;
}

export interface QuantaRunResult {
  ok: boolean;
  output: string[];
  plots: QuantaPlot[];
  steps: number;
  elapsedMs: number;
  error?: QuantaError;
}

export interface QuantaCheckResult {
  ok: boolean;
  statements: number;
  error?: QuantaError;
}

export interface QuantaUnitValue {
  __qKind: 'quantity';
  value: number;
  unit: string;
}

interface QuantaFnValue {
  __qKind: 'fn';
  name: string;
  params: string[];
  body: Stmt[] | Expr;
  closure: Env;
}

interface QuantaBuiltinValue {
  __qKind: 'builtin';
  name: string;
  call: (args: QVal[], ctx: EvalCtx, line: number, col: number) => QVal;
}

type QVal =
  | number
  | string
  | boolean
  | null
  | QVal[]
  | { [k: string]: QVal }
  | QuantaUnitValue
  | QuantaFnValue
  | QuantaBuiltinValue;

class QRuntimeError extends Error {
  line: number;
  col: number;
  constructor(message: string, line: number, col: number) {
    super(message);
    this.line = line;
    this.col = col;
  }
}

class ReturnSignal {
  value: QVal;
  constructor(value: QVal) {
    this.value = value;
  }
}
class BreakSignal {}
class ContinueSignal {}

// ---------------- Lexer ----------------
type TokType =
  | 'num'
  | 'str'
  | 'ident'
  | 'op'
  | 'punc'
  | 'newline'
  | 'eof';

interface Tok {
  type: TokType;
  val: string;
  line: number;
  col: number;
}

const MULTI_OPS = ['..=', '|>', '=>', '->', '==', '!=', '<=', '>=', '..', '&&', '||', '**'];
const SINGLE_OPS = new Set(['+', '-', '*', '/', '%', '^', '=', '<', '>', '!', '@']);
const PUNCS = new Set(['(', ')', '{', '}', '[', ']', ',', ':', ';', '.']);

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = src.length;

  const advance = () => {
    const ch = src[i++];
    if (ch === '\n') {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    return ch;
  };

  while (i < n) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      advance();
      continue;
    }
    if (ch === '\n') {
      toks.push({ type: 'newline', val: '\n', line, col });
      advance();
      continue;
    }
    if (ch === '#' || (ch === '/' && src[i + 1] === '/')) {
      while (i < n && src[i] !== '\n') advance();
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      const startCol = col;
      advance();
      let buf = '';
      while (i < n && src[i] !== quote) {
        if (src[i] === '\n') {
          throw new QRuntimeError('Unterminated string literal.', startLine, startCol);
        }
        if (src[i] === '\\' && i + 1 < n) {
          advance();
          const esc = advance();
          if (esc === 'n') buf += '\n';
          else if (esc === 't') buf += '\t';
          else if (esc === 'r') buf += '\r';
          else if (esc === '\\') buf += '\\';
          else if (esc === quote) buf += quote;
          else if (esc === '{') buf += '\\{';
          else buf += esc;
        } else {
          buf += advance();
        }
      }
      if (i >= n) throw new QRuntimeError('Unterminated string literal.', startLine, startCol);
      advance();
      toks.push({ type: 'str', val: buf, line: startLine, col: startCol });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let buf = '';
      while (i < n && /[0-9_]/.test(src[i])) {
        const c = advance();
        if (c !== '_') buf += c;
      }
      if (src[i] === '.' && /[0-9]/.test(src[i + 1] || '')) {
        buf += advance();
        while (i < n && /[0-9_]/.test(src[i])) {
          const c = advance();
          if (c !== '_') buf += c;
        }
      }
      if ((src[i] === 'e' || src[i] === 'E') && /[0-9+-]/.test(src[i + 1] || '')) {
        buf += advance();
        if (src[i] === '+' || src[i] === '-') buf += advance();
        while (i < n && /[0-9]/.test(src[i])) buf += advance();
      }
      toks.push({ type: 'num', val: buf, line: startLine, col: startCol });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let buf = '';
      while (i < n && /[A-Za-z0-9_]/.test(src[i])) buf += advance();
      toks.push({ type: 'ident', val: buf, line: startLine, col: startCol });
      continue;
    }

    let matched = false;
    for (const op of MULTI_OPS) {
      if (src.startsWith(op, i)) {
        toks.push({ type: 'op', val: op, line, col });
        for (let k = 0; k < op.length; k++) advance();
        matched = true;
        break;
      }
    }
    if (matched) continue;

    if (SINGLE_OPS.has(ch)) {
      toks.push({ type: 'op', val: ch, line, col });
      advance();
      continue;
    }
    if (PUNCS.has(ch)) {
      toks.push({ type: 'punc', val: ch, line, col });
      advance();
      continue;
    }
    throw new QRuntimeError(`Unexpected character '${ch}'.`, line, col);
  }
  toks.push({ type: 'eof', val: '', line, col });
  return toks;
}

// ---------------- AST ----------------
type Stmt =
  | { kind: 'var'; mutable: boolean; name: string; init: Expr; line: number; col: number }
  | { kind: 'fn'; name: string; params: string[]; body: Stmt[] | Expr; line: number; col: number }
  | { kind: 'return'; value: Expr | null; line: number; col: number }
  | { kind: 'when'; cond: Expr; thenBranch: Stmt[]; elseBranch: Stmt[] | null; line: number; col: number }
  | { kind: 'repeat'; name: string; iter: Expr; body: Stmt[]; line: number; col: number }
  | { kind: 'while'; cond: Expr; body: Stmt[]; line: number; col: number }
  | { kind: 'break'; line: number; col: number }
  | { kind: 'continue'; line: number; col: number }
  | { kind: 'assign'; target: Expr; value: Expr; line: number; col: number }
  | { kind: 'expr'; expr: Expr; line: number; col: number };

interface MatchArm {
  pattern:
    | { kind: 'wildcard' }
    | { kind: 'cmp'; op: string; rhs: Expr }
    | { kind: 'expr'; expr: Expr };
  body: Expr | Stmt[];
}

type Expr =
  | { kind: 'num'; value: number; line: number; col: number }
  | { kind: 'str'; value: string; line: number; col: number }
  | { kind: 'bool'; value: boolean; line: number; col: number }
  | { kind: 'null'; line: number; col: number }
  | { kind: 'ident'; name: string; line: number; col: number }
  | { kind: 'unit'; expr: Expr; unit: string; line: number; col: number }
  | { kind: 'unary'; op: string; expr: Expr; line: number; col: number }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; line: number; col: number }
  | { kind: 'range'; start: Expr; end: Expr; inclusive: boolean; line: number; col: number }
  | { kind: 'pipe'; left: Expr; right: Expr; line: number; col: number }
  | { kind: 'call'; callee: Expr; args: Expr[]; line: number; col: number }
  | { kind: 'member'; object: Expr; prop: string; line: number; col: number }
  | { kind: 'index'; object: Expr; index: Expr; line: number; col: number }
  | { kind: 'list'; items: Expr[]; line: number; col: number }
  | { kind: 'map'; entries: Array<{ key: string; value: Expr }>; line: number; col: number }
  | { kind: 'lambda'; params: string[]; body: Expr | Stmt[]; line: number; col: number }
  | { kind: 'match'; subject: Expr; arms: MatchArm[]; line: number; col: number };

// ---------------- Parser ----------------
class Parser {
  toks: Tok[];
  pos = 0;

  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  peek(offset = 0): Tok {
    return this.toks[Math.min(this.pos + offset, this.toks.length - 1)];
  }

  next(): Tok {
    const t = this.peek();
    if (t.type !== 'eof') this.pos += 1;
    return t;
  }

  skipSep() {
    while (
      this.peek().type === 'newline' ||
      (this.peek().type === 'punc' && this.peek().val === ';')
    ) {
      this.next();
    }
  }

  skipNewlines() {
    while (this.peek().type === 'newline') this.next();
  }

  expect(type: TokType, val?: string): Tok {
    const t = this.peek();
    if (t.type !== type || (val !== undefined && t.val !== val)) {
      throw new QRuntimeError(
        `Expected ${val ? `'${val}'` : type}, found '${t.val || t.type}'.`,
        t.line,
        t.col,
      );
    }
    return this.next();
  }

  is(type: TokType, val?: string): boolean {
    const t = this.peek();
    return t.type === type && (val === undefined || t.val === val);
  }

  parseProgram(): Stmt[] {
    const stmts: Stmt[] = [];
    this.skipSep();
    while (!this.is('eof')) {
      stmts.push(this.parseStmt());
      this.skipSep();
    }
    return stmts;
  }

  parseBlock(): Stmt[] {
    this.expect('punc', '{');
    const stmts: Stmt[] = [];
    this.skipSep();
    while (!this.is('punc', '}') && !this.is('eof')) {
      stmts.push(this.parseStmt());
      this.skipSep();
    }
    this.expect('punc', '}');
    return stmts;
  }

  parseStmt(): Stmt {
    const t = this.peek();
    if (this.is('ident', 'bind') || this.is('ident', 'mut')) {
      const mutable = t.val === 'mut';
      this.next();
      const nameTok = this.expect('ident');
      this.expect('op', '=');
      const init = this.parseExpr();
      return { kind: 'var', mutable, name: nameTok.val, init, line: t.line, col: t.col };
    }
    if (this.is('ident', 'fn')) {
      this.next();
      const nameTok = this.expect('ident');
      this.expect('punc', '(');
      const params: string[] = [];
      this.skipNewlines();
      while (!this.is('punc', ')') && !this.is('eof')) {
        params.push(this.expect('ident').val);
        this.skipNewlines();
        if (this.is('punc', ',')) {
          this.next();
          this.skipNewlines();
        } else break;
      }
      this.expect('punc', ')');
      this.skipNewlines();
      let body: Stmt[] | Expr;
      if (this.is('op', '=>') || this.is('op', '->')) {
        this.next();
        body = this.parseExpr();
      } else {
        body = this.parseBlock();
      }
      return { kind: 'fn', name: nameTok.val, params, body, line: t.line, col: t.col };
    }
    if (this.is('ident', 'return')) {
      this.next();
      if (this.is('newline') || this.is('punc', ';') || this.is('punc', '}') || this.is('eof')) {
        return { kind: 'return', value: null, line: t.line, col: t.col };
      }
      return { kind: 'return', value: this.parseExpr(), line: t.line, col: t.col };
    }
    if (this.is('ident', 'when')) {
      this.next();
      const cond = this.parseExpr();
      this.skipNewlines();
      let thenBranch: Stmt[];
      if (this.is('op', '->')) {
        this.next();
        thenBranch = [this.parseStmt()];
      } else {
        thenBranch = this.parseBlock();
      }
      const saved = this.pos;
      this.skipNewlines();
      let elseBranch: Stmt[] | null = null;
      if (this.is('ident', 'else')) {
        this.next();
        this.skipNewlines();
        if (this.is('ident', 'when')) {
          elseBranch = [this.parseStmt()];
        } else if (this.is('op', '->')) {
          this.next();
          elseBranch = [this.parseStmt()];
        } else {
          elseBranch = this.parseBlock();
        }
      } else {
        this.pos = saved;
      }
      return { kind: 'when', cond, thenBranch, elseBranch, line: t.line, col: t.col };
    }
    if (this.is('ident', 'repeat')) {
      this.next();
      const name = this.expect('ident').val;
      this.expect('ident', 'in');
      const iter = this.parseExpr();
      this.skipNewlines();
      const body = this.parseBlock();
      return { kind: 'repeat', name, iter, body, line: t.line, col: t.col };
    }
    if (this.is('ident', 'while')) {
      this.next();
      const cond = this.parseExpr();
      this.skipNewlines();
      const body = this.parseBlock();
      return { kind: 'while', cond, body, line: t.line, col: t.col };
    }
    if (this.is('ident', 'break')) {
      this.next();
      return { kind: 'break', line: t.line, col: t.col };
    }
    if (this.is('ident', 'continue')) {
      this.next();
      return { kind: 'continue', line: t.line, col: t.col };
    }

    const expr = this.parseExpr();
    if (this.is('op', '=')) {
      this.next();
      if (expr.kind !== 'ident' && expr.kind !== 'member' && expr.kind !== 'index') {
        throw new QRuntimeError('Invalid assignment target.', t.line, t.col);
      }
      const value = this.parseExpr();
      return { kind: 'assign', target: expr, value, line: t.line, col: t.col };
    }
    return { kind: 'expr', expr, line: t.line, col: t.col };
  }

  parseExpr(): Expr {
    return this.parseLambdaOrPipe();
  }

  parseLambdaOrPipe(): Expr {
    // Single-param lambda: x -> expr
    if (this.is('ident') && !QUANTA_KEYWORDS.has(this.peek().val) && this.peek(1).type === 'op' && this.peek(1).val === '->') {
      const p = this.next();
      this.next();
      const body = this.is('punc', '{') ? this.parseBlock() : this.parseExpr();
      return { kind: 'lambda', params: [p.val], body, line: p.line, col: p.col };
    }
    // Multi-param lambda lookahead: (a, b) -> expr
    if (this.is('punc', '(')) {
      const saved = this.pos;
      const start = this.next();
      const params: string[] = [];
      let ok = true;
      while (!this.is('punc', ')') && !this.is('eof')) {
        if (!this.is('ident') || QUANTA_KEYWORDS.has(this.peek().val)) {
          ok = false;
          break;
        }
        params.push(this.next().val);
        if (this.is('punc', ',')) this.next();
        else break;
      }
      if (ok && this.is('punc', ')')) {
        this.next();
        if (this.is('op', '->')) {
          this.next();
          const body = this.is('punc', '{') ? this.parseBlock() : this.parseExpr();
          return { kind: 'lambda', params, body, line: start.line, col: start.col };
        }
      }
      this.pos = saved;
    }

    let left = this.parseOr();
    while (true) {
      const saved = this.pos;
      this.skipNewlines();
      if (this.is('op', '|>')) {
        const op = this.next();
        this.skipNewlines();
        const right = this.parseOr();
        left = { kind: 'pipe', left, right, line: op.line, col: op.col };
      } else {
        this.pos = saved;
        break;
      }
    }
    return left;
  }

  parseOr(): Expr {
    let left = this.parseAnd();
    while (this.is('ident', 'or') || this.is('op', '||')) {
      const op = this.next();
      left = { kind: 'binary', op: 'or', left, right: this.parseAnd(), line: op.line, col: op.col };
    }
    return left;
  }

  parseAnd(): Expr {
    let left = this.parseEquality();
    while (this.is('ident', 'and') || this.is('op', '&&')) {
      const op = this.next();
      left = { kind: 'binary', op: 'and', left, right: this.parseEquality(), line: op.line, col: op.col };
    }
    return left;
  }

  parseEquality(): Expr {
    let left = this.parseComparison();
    while (this.is('op', '==') || this.is('op', '!=')) {
      const op = this.next();
      left = { kind: 'binary', op: op.val, left, right: this.parseComparison(), line: op.line, col: op.col };
    }
    return left;
  }

  parseComparison(): Expr {
    let left = this.parseRange();
    while (this.is('op', '<') || this.is('op', '<=') || this.is('op', '>') || this.is('op', '>=')) {
      const op = this.next();
      left = { kind: 'binary', op: op.val, left, right: this.parseRange(), line: op.line, col: op.col };
    }
    return left;
  }

  parseRange(): Expr {
    const left = this.parseAdd();
    if (this.is('op', '..') || this.is('op', '..=')) {
      const op = this.next();
      const right = this.parseAdd();
      return { kind: 'range', start: left, end: right, inclusive: op.val === '..=', line: op.line, col: op.col };
    }
    return left;
  }

  parseAdd(): Expr {
    let left = this.parseMul();
    while (this.is('op', '+') || this.is('op', '-')) {
      const op = this.next();
      left = { kind: 'binary', op: op.val, left, right: this.parseMul(), line: op.line, col: op.col };
    }
    return left;
  }

  parseMul(): Expr {
    let left = this.parsePow();
    while (this.is('op', '*') || this.is('op', '/') || this.is('op', '%')) {
      const op = this.next();
      left = { kind: 'binary', op: op.val, left, right: this.parsePow(), line: op.line, col: op.col };
    }
    return left;
  }

  parsePow(): Expr {
    const left = this.parseUnary();
    if (this.is('op', '^') || this.is('op', '**')) {
      const op = this.next();
      return { kind: 'binary', op: '^', left, right: this.parsePow(), line: op.line, col: op.col };
    }
    return left;
  }

  parseUnary(): Expr {
    if (this.is('op', '-') || this.is('op', '!') || this.is('ident', 'not')) {
      const op = this.next();
      return { kind: 'unary', op: op.val === 'not' ? '!' : op.val, expr: this.parseUnary(), line: op.line, col: op.col };
    }
    return this.parsePostfix();
  }

  parseUnitLabel(): string {
    // Reads unit tokens like `m`, `m/s`, `m/s^2`, `kg*m/s^2` (without crossing spaces unless glued)
    let label = this.expect('ident').val;
    while (true) {
      const cur = this.peek();
      const prev = this.toks[this.pos - 1];
      const adjacent = cur.line === prev.line && cur.col === prev.col + prev.val.length;
      if (!adjacent) break;
      if (cur.type === 'op' && (cur.val === '/' || cur.val === '*' || cur.val === '^')) {
        label += this.next().val;
        const nextTok = this.peek();
        if (nextTok.type === 'ident' || nextTok.type === 'num') {
          label += this.next().val;
        } else {
          break;
        }
      } else {
        break;
      }
    }
    return label;
  }

  parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.is('punc', '(')) {
        const lp = this.next();
        const args: Expr[] = [];
        this.skipNewlines();
        while (!this.is('punc', ')') && !this.is('eof')) {
          args.push(this.parseExpr());
          this.skipNewlines();
          if (this.is('punc', ',')) {
            this.next();
            this.skipNewlines();
          } else break;
        }
        this.expect('punc', ')');
        expr = { kind: 'call', callee: expr, args, line: lp.line, col: lp.col };
      } else if (this.is('punc', '.')) {
        const dot = this.next();
        const prop = this.expect('ident').val;
        expr = { kind: 'member', object: expr, prop, line: dot.line, col: dot.col };
      } else if (this.is('punc', '[')) {
        const lb = this.next();
        const index = this.parseExpr();
        this.expect('punc', ']');
        expr = { kind: 'index', object: expr, index, line: lb.line, col: lb.col };
      } else if (this.is('op', '@')) {
        const at = this.next();
        const unit = this.parseUnitLabel();
        expr = { kind: 'unit', expr, unit, line: at.line, col: at.col };
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimary(): Expr {
    const t = this.peek();
    if (this.is('num')) {
      this.next();
      return { kind: 'num', value: Number(t.val), line: t.line, col: t.col };
    }
    if (this.is('str')) {
      this.next();
      return { kind: 'str', value: t.val, line: t.line, col: t.col };
    }
    if (this.is('ident', 'true')) {
      this.next();
      return { kind: 'bool', value: true, line: t.line, col: t.col };
    }
    if (this.is('ident', 'false')) {
      this.next();
      return { kind: 'bool', value: false, line: t.line, col: t.col };
    }
    if (this.is('ident', 'null')) {
      this.next();
      return { kind: 'null', line: t.line, col: t.col };
    }
    if (this.is('ident', 'match')) {
      this.next();
      const subject = this.parseExpr();
      this.skipNewlines();
      this.expect('punc', '{');
      const arms: MatchArm[] = [];
      this.skipSep();
      while (!this.is('punc', '}') && !this.is('eof')) {
        let pattern: MatchArm['pattern'];
        if (this.is('ident', '_')) {
          this.next();
          pattern = { kind: 'wildcard' };
        } else if (
          this.is('op', '>=') ||
          this.is('op', '<=') ||
          this.is('op', '>') ||
          this.is('op', '<') ||
          this.is('op', '==') ||
          this.is('op', '!=')
        ) {
          const op = this.next().val;
          pattern = { kind: 'cmp', op, rhs: this.parseAdd() };
        } else {
          pattern = { kind: 'expr', expr: this.parseRange() };
        }
        this.expect('op', '->');
        const body = this.is('punc', '{') ? this.parseBlock() : this.parseExpr();
        arms.push({ pattern, body });
        this.skipNewlines();
        if (this.is('punc', ',')) this.next();
        this.skipSep();
      }
      this.expect('punc', '}');
      return { kind: 'match', subject, arms, line: t.line, col: t.col };
    }
    if (this.is('punc', '(')) {
      this.next();
      this.skipNewlines();
      const inner = this.parseExpr();
      this.skipNewlines();
      this.expect('punc', ')');
      return inner;
    }
    if (this.is('punc', '[')) {
      this.next();
      const items: Expr[] = [];
      this.skipNewlines();
      while (!this.is('punc', ']') && !this.is('eof')) {
        items.push(this.parseExpr());
        this.skipNewlines();
        if (this.is('punc', ',')) {
          this.next();
          this.skipNewlines();
        } else break;
      }
      this.expect('punc', ']');
      return { kind: 'list', items, line: t.line, col: t.col };
    }
    if (this.is('punc', '{')) {
      this.next();
      const entries: Array<{ key: string; value: Expr }> = [];
      this.skipNewlines();
      while (!this.is('punc', '}') && !this.is('eof')) {
        const keyTok = this.is('str') ? this.next() : this.expect('ident');
        this.expect('punc', ':');
        this.skipNewlines();
        const value = this.parseExpr();
        entries.push({ key: keyTok.val, value });
        this.skipNewlines();
        if (this.is('punc', ',')) {
          this.next();
          this.skipNewlines();
        } else break;
      }
      this.expect('punc', '}');
      return { kind: 'map', entries, line: t.line, col: t.col };
    }
    if (this.is('ident') && !QUANTA_KEYWORDS.has(t.val)) {
      this.next();
      return { kind: 'ident', name: t.val, line: t.line, col: t.col };
    }
    throw new QRuntimeError(`Unexpected token '${t.val || t.type}'.`, t.line, t.col);
  }
}

// ---------------- Environment & Evaluator ----------------
class Env {
  parent: Env | null;
  slots = new Map<string, { value: QVal; mutable: boolean }>();

  constructor(parent: Env | null = null) {
    this.parent = parent;
  }

  define(name: string, value: QVal, mutable: boolean) {
    this.slots.set(name, { value, mutable });
  }

  get(name: string, line: number, col: number): QVal {
    const entry = this.slots.get(name);
    if (entry !== undefined) return entry.value;
    if (this.parent) return this.parent.get(name, line, col);
    throw new QRuntimeError(`Undefined identifier '${name}'.`, line, col);
  }

  set(name: string, value: QVal, line: number, col: number) {
    const entry = this.slots.get(name);
    if (entry !== undefined) {
      if (!entry.mutable) {
        throw new QRuntimeError(
          `Cannot reassign immutable binding '${name}'. Declare it with 'mut ${name} = ...'.`,
          line,
          col,
        );
      }
      entry.value = value;
      return;
    }
    if (this.parent) {
      this.parent.set(name, value, line, col);
      return;
    }
    throw new QRuntimeError(`Undefined variable '${name}'.`, line, col);
  }
}

interface EvalCtx {
  steps: number;
  maxSteps: number;
  depth: number;
  maxDepth: number;
  output: string[];
  plots: QuantaPlot[];
  tick: (line: number, col: number) => void;
  invoke: (callee: QVal, args: QVal[], line: number, col: number) => QVal;
}

function isQty(v: QVal): v is QuantaUnitValue {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v) && (v as QuantaUnitValue).__qKind === 'quantity');
}

function asNum(v: QVal, line: number, col: number, label = 'number'): number {
  if (typeof v === 'number') return v;
  if (isQty(v)) return v.value;
  throw new QRuntimeError(`Expected ${label}, got ${typeOfQ(v)}.`, line, col);
}

function typeOfQ(v: QVal): string {
  if (v === null) return 'null';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'string') return 'string';
  if (typeof v === 'boolean') return 'bool';
  if (Array.isArray(v)) return 'list';
  if (isQty(v)) return `quantity<${v.unit}>`;
  if ((v as QuantaFnValue).__qKind === 'fn' || (v as QuantaBuiltinValue).__qKind === 'builtin') return 'fn';
  return 'map';
}

function isTruthy(v: QVal): boolean {
  if (v === null || v === false || v === 0 || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function formatNum(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n)) return String(n);
  return Number(n.toPrecision(10)).toString();
}

export function formatQVal(v: QVal, nested = false): string {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return formatNum(v);
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (isQty(v)) return `${formatNum(v.value)} @ ${v.unit}`;
  if (Array.isArray(v)) return `[${v.map((x) => formatQVal(x, true)).join(', ')}]`;
  if ((v as QuantaFnValue).__qKind === 'fn') return `<fn ${(v as QuantaFnValue).name}>`;
  if ((v as QuantaBuiltinValue).__qKind === 'builtin') return `<builtin ${(v as QuantaBuiltinValue).name}>`;
  const obj = v as { [k: string]: QVal };
  return `{ ${Object.entries(obj)
    .map(([k, val]) => `${k}: ${formatQVal(val, true)}`)
    .join(', ')} }`;
}

function combineUnit(op: '*' | '/', u1: string, u2: string): string {
  if (!u1) return op === '*' ? u2 : `1/${u2}`;
  if (!u2) return u1;
  if (op === '/') {
    if (u1 === u2) return '';
    return `${u1}/${u2}`;
  }
  if (u1 === u2) return `${u1}^2`;
  return `${u1}*${u2}`;
}

function createGlobalEnv(): Env {
  const env = new Env(null);
  const def = (name: string, val: QVal) => env.define(name, val, false);
  const fn = (name: string, call: QuantaBuiltinValue['call']) =>
    def(name, { __qKind: 'builtin', name, call });

  // Scientific constants
  def('PI', Math.PI);
  def('E', Math.E);
  def('G', 9.80665);
  def('C_LIGHT', 299792458);
  def('AVOGADRO', 6.02214076e23);
  def('PLANCK', 6.62607015e-34);

  fn('emit', (args, ctx) => {
    const lineText = args.map((a) => formatQVal(a)).join(' ');
    if (ctx.output.length < 400) {
      ctx.output.push(lineText);
    }
    return null;
  });

  fn('assert', (args, _ctx, l, c) => {
    if (!isTruthy(args[0] ?? null)) {
      const msg = args[1] !== undefined ? formatQVal(args[1]) : 'Assertion failed.';
      throw new QRuntimeError(msg, l, c);
    }
    return true;
  });

  fn('plot', (args, ctx, l, c) => {
    const first = args[0];
    const title = typeof args[1] === 'string' ? args[1].slice(0, 60) : 'Quanta Plot';
    const points: Array<{ x: number; y: number }> = [];
    if (Array.isArray(first)) {
      for (let i = 0; i < Math.min(first.length, 400); i++) {
        const item = first[i];
        if (typeof item === 'number' && Number.isFinite(item)) {
          points.push({ x: i, y: item });
        } else if (isQty(item) && Number.isFinite(item.value)) {
          points.push({ x: i, y: item.value });
        } else if (Array.isArray(item) && item.length >= 2) {
          points.push({ x: asNum(item[0], l, c), y: asNum(item[1], l, c) });
        }
      }
    } else if (first && typeof first === 'object' && ((first as QuantaFnValue).__qKind === 'fn' || (first as QuantaBuiltinValue).__qKind === 'builtin')) {
      const a = args[2] !== undefined ? asNum(args[2], l, c) : -5;
      const b = args[3] !== undefined ? asNum(args[3], l, c) : 5;
      const samples = 60;
      for (let i = 0; i <= samples; i++) {
        const x = a + ((b - a) * i) / samples;
        const y = asNum(ctx.invoke(first, [x], l, c), l, c);
        if (Number.isFinite(y)) points.push({ x, y });
      }
    } else {
      throw new QRuntimeError('plot() expects a list of numbers/pairs or a function.', l, c);
    }
    if (ctx.plots.length < 6) {
      ctx.plots.push({ title, points });
    }
    return points.length;
  });

  fn('len', (args, _ctx, l, c) => {
    const v = args[0];
    if (typeof v === 'string' || Array.isArray(v)) return v.length;
    if (v && typeof v === 'object' && !isQty(v)) return Object.keys(v).length;
    throw new QRuntimeError(`len() does not support ${typeOfQ(v ?? null)}.`, l, c);
  });

  fn('sum', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new QRuntimeError('sum() expects a list.', l, c);
    return arr.reduce((acc: number, x) => acc + asNum(x, l, c), 0);
  });

  fn('mean', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr) || arr.length === 0) throw new QRuntimeError('mean() expects a non-empty list.', l, c);
    return arr.reduce((acc: number, x) => acc + asNum(x, l, c), 0) / arr.length;
  });

  fn('median', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr) || arr.length === 0) throw new QRuntimeError('median() expects a non-empty list.', l, c);
    const sorted = arr.map((x) => asNum(x, l, c)).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  });

  fn('stdev', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr) || arr.length === 0) throw new QRuntimeError('stdev() expects a non-empty list.', l, c);
    const nums = arr.map((x) => asNum(x, l, c));
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, b) => a + (b - avg) ** 2, 0) / nums.length;
    return Math.sqrt(variance);
  });

  fn('min', (args, _ctx, l, c) => {
    const vals = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (vals.length === 0) throw new QRuntimeError('min() expects at least one value.', l, c);
    return Math.min(...vals.map((x) => asNum(x, l, c)));
  });

  fn('max', (args, _ctx, l, c) => {
    const vals = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (vals.length === 0) throw new QRuntimeError('max() expects at least one value.', l, c);
    return Math.max(...vals.map((x) => asNum(x, l, c)));
  });

  const math1: Array<[string, (x: number) => number]> = [
    ['abs', Math.abs],
    ['floor', Math.floor],
    ['ceil', Math.ceil],
    ['sqrt', Math.sqrt],
    ['sin', Math.sin],
    ['cos', Math.cos],
    ['tan', Math.tan],
    ['asin', Math.asin],
    ['acos', Math.acos],
    ['atan', Math.atan],
    ['ln', Math.log],
    ['log', Math.log10],
    ['exp', Math.exp],
  ];
  for (const [name, f] of math1) {
    fn(name, (args, _ctx, l, c) => f(asNum(args[0] ?? null, l, c)));
  }

  fn('round', (args, _ctx, l, c) => {
    const x = asNum(args[0] ?? null, l, c);
    const digits = args[1] !== undefined ? Math.max(0, Math.min(10, Math.floor(asNum(args[1], l, c)))) : 0;
    const factor = 10 ** digits;
    return Math.round(x * factor) / factor;
  });

  fn('pow', (args, _ctx, l, c) => Math.pow(asNum(args[0] ?? null, l, c), asNum(args[1] ?? null, l, c)));

  fn('map', (args, ctx, l, c) => {
    const arr = args[0];
    const cb = args[1];
    if (!Array.isArray(arr)) throw new QRuntimeError('map() expects a list as first argument.', l, c);
    return arr.map((item, idx) => ctx.invoke(cb ?? null, [item, idx], l, c));
  });

  fn('filter', (args, ctx, l, c) => {
    const arr = args[0];
    const cb = args[1];
    if (!Array.isArray(arr)) throw new QRuntimeError('filter() expects a list as first argument.', l, c);
    const out: QVal[] = [];
    for (let i = 0; i < arr.length; i++) {
      if (isTruthy(ctx.invoke(cb ?? null, [arr[i], i], l, c))) out.push(arr[i]);
    }
    return out;
  });

  fn('reduce', (args, ctx, l, c) => {
    const arr = args[0];
    const cb = args[1];
    let acc = args[2] ?? null;
    if (!Array.isArray(arr)) throw new QRuntimeError('reduce() expects a list as first argument.', l, c);
    for (let i = 0; i < arr.length; i++) {
      acc = ctx.invoke(cb ?? null, [acc, arr[i], i], l, c);
    }
    return acc;
  });

  fn('range', (args, _ctx, l, c) => {
    const start = args.length >= 2 ? asNum(args[0], l, c) : 0;
    const end = args.length >= 2 ? asNum(args[1], l, c) : asNum(args[0] ?? 0, l, c);
    const step = args.length >= 3 ? asNum(args[2], l, c) : start <= end ? 1 : -1;
    if (step === 0) throw new QRuntimeError('range() step cannot be 0.', l, c);
    const out: number[] = [];
    for (let x = start; step > 0 ? x < end : x > end; x += step) {
      out.push(Number(x.toPrecision(12)));
      if (out.length > 5000) throw new QRuntimeError('range() exceeded 5,000 items.', l, c);
    }
    return out;
  });

  fn('sort', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new QRuntimeError('sort() expects a list.', l, c);
    return [...arr].sort((a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      return formatQVal(a).localeCompare(formatQVal(b));
    });
  });

  fn('reverse', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new QRuntimeError('reverse() expects a list.', l, c);
    return [...arr].reverse();
  });

  fn('push', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new QRuntimeError('push() expects a list.', l, c);
    arr.push(...args.slice(1));
    return arr;
  });

  fn('keys', (args, _ctx, l, c) => {
    const v = args[0];
    if (!v || typeof v !== 'object' || Array.isArray(v) || isQty(v)) {
      throw new QRuntimeError('keys() expects a map.', l, c);
    }
    return Object.keys(v);
  });

  fn('values', (args, _ctx, l, c) => {
    const v = args[0];
    if (!v || typeof v !== 'object' || Array.isArray(v) || isQty(v)) {
      throw new QRuntimeError('values() expects a map.', l, c);
    }
    return Object.values(v as { [k: string]: QVal });
  });

  fn('join', (args, _ctx, l, c) => {
    const arr = args[0];
    if (!Array.isArray(arr)) throw new QRuntimeError('join() expects a list.', l, c);
    const sep = args[1] !== undefined ? formatQVal(args[1]) : ', ';
    return arr.map((x) => formatQVal(x)).join(sep);
  });

  fn('split', (args) => {
    const s = formatQVal(args[0] ?? '');
    const sep = args[1] !== undefined ? formatQVal(args[1]) : ' ';
    return s.split(sep);
  });

  fn('str', (args) => formatQVal(args[0] ?? null));
  fn('num', (args, _ctx, l, c) => {
    const v = args[0];
    if (typeof v === 'number') return v;
    if (isQty(v)) return v.value;
    const parsed = Number(formatQVal(v ?? null));
    if (Number.isNaN(parsed)) throw new QRuntimeError(`Cannot convert '${formatQVal(v ?? null)}' to num.`, l, c);
    return parsed;
  });
  fn('type', (args) => typeOfQ(args[0] ?? null));

  // Numerical calculus & linear algebra
  fn('deriv', (args, ctx, l, c) => {
    const f = args[0];
    const x = asNum(args[1] ?? null, l, c);
    const h = 1e-6;
    const y1 = asNum(ctx.invoke(f ?? null, [x + h], l, c), l, c);
    const y0 = asNum(ctx.invoke(f ?? null, [x - h], l, c), l, c);
    return (y1 - y0) / (2 * h);
  });

  fn('integrate', (args, ctx, l, c) => {
    const f = args[0];
    const a = asNum(args[1] ?? null, l, c);
    const b = asNum(args[2] ?? null, l, c);
    const rawN = args[3] !== undefined ? Math.floor(asNum(args[3], l, c)) : 100;
    const steps = Math.max(2, Math.min(400, rawN % 2 === 0 ? rawN : rawN + 1));
    const h = (b - a) / steps;
    let sum = asNum(ctx.invoke(f ?? null, [a], l, c), l, c) + asNum(ctx.invoke(f ?? null, [b], l, c), l, c);
    for (let i = 1; i < steps; i++) {
      const y = asNum(ctx.invoke(f ?? null, [a + i * h], l, c), l, c);
      sum += i % 2 === 0 ? 2 * y : 4 * y;
    }
    return (sum * h) / 3;
  });

  fn('solve', (args, ctx, l, c) => {
    const f = args[0];
    let x = args[1] !== undefined ? asNum(args[1], l, c) : 1;
    const h = 1e-6;
    for (let i = 0; i < 60; i++) {
      const fx = asNum(ctx.invoke(f ?? null, [x], l, c), l, c);
      if (Math.abs(fx) < 1e-9) return x;
      const dfx =
        (asNum(ctx.invoke(f ?? null, [x + h], l, c), l, c) -
          asNum(ctx.invoke(f ?? null, [x - h], l, c), l, c)) /
        (2 * h);
      if (Math.abs(dfx) < 1e-12) break;
      x -= fx / dfx;
    }
    return x;
  });

  fn('vec_dot', (args, _ctx, l, c) => {
    const a = args[0];
    const b = args[1];
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      throw new QRuntimeError('vec_dot() expects two lists of equal length.', l, c);
    }
    let total = 0;
    for (let i = 0; i < a.length; i++) total += asNum(a[i], l, c) * asNum(b[i], l, c);
    return total;
  });

  fn('vec_mag', (args, _ctx, l, c) => {
    const a = args[0];
    if (!Array.isArray(a)) throw new QRuntimeError('vec_mag() expects a list.', l, c);
    return Math.sqrt(a.reduce((acc: number, x) => acc + asNum(x, l, c) ** 2, 0));
  });

  return env;
}

function interpolateString(raw: string, env: Env, ctx: EvalCtx, line: number, col: number): string {
  if (!raw.includes('{')) return raw;
  return raw.replace(/\\?\{([^{}]+)\}/g, (match, inner: string) => {
    if (match.startsWith('\\')) return `{${inner}}`;
    const trimmed = inner.trim();
    if (!trimmed) return '{}';
    const subExpr = new Parser(tokenize(trimmed)).parseExpr();
    return formatQVal(evalExpr(subExpr, env, ctx));
  });
}

function evalBlock(stmts: Stmt[], env: Env, ctx: EvalCtx): QVal {
  let last: QVal = null;
  for (const s of stmts) {
    last = evalStmt(s, env, ctx);
  }
  return last;
}

function evalStmt(stmt: Stmt, env: Env, ctx: EvalCtx): QVal {
  ctx.tick(stmt.line, stmt.col);
  switch (stmt.kind) {
    case 'var': {
      const val = evalExpr(stmt.init, env, ctx);
      env.define(stmt.name, val, stmt.mutable);
      return val;
    }
    case 'fn': {
      const fnVal: QuantaFnValue = {
        __qKind: 'fn',
        name: stmt.name,
        params: stmt.params,
        body: stmt.body,
        closure: env,
      };
      env.define(stmt.name, fnVal, false);
      return fnVal;
    }
    case 'return': {
      const val = stmt.value ? evalExpr(stmt.value, env, ctx) : null;
      throw new ReturnSignal(val);
    }
    case 'when': {
      if (isTruthy(evalExpr(stmt.cond, env, ctx))) {
        return evalBlock(stmt.thenBranch, new Env(env), ctx);
      }
      if (stmt.elseBranch) {
        return evalBlock(stmt.elseBranch, new Env(env), ctx);
      }
      return null;
    }
    case 'repeat': {
      const iter = evalExpr(stmt.iter, env, ctx);
      const items = Array.isArray(iter)
        ? iter
        : typeof iter === 'string'
        ? Array.from(iter)
        : null;
      if (!items) {
        throw new QRuntimeError(`repeat expects a list, range, or string, got ${typeOfQ(iter)}.`, stmt.line, stmt.col);
      }
      for (const item of items) {
        const scope = new Env(env);
        scope.define(stmt.name, item, false);
        try {
          evalBlock(stmt.body, scope, ctx);
        } catch (sig) {
          if (sig instanceof BreakSignal) break;
          if (sig instanceof ContinueSignal) continue;
          throw sig;
        }
      }
      return null;
    }
    case 'while': {
      while (isTruthy(evalExpr(stmt.cond, env, ctx))) {
        ctx.tick(stmt.line, stmt.col);
        try {
          evalBlock(stmt.body, new Env(env), ctx);
        } catch (sig) {
          if (sig instanceof BreakSignal) break;
          if (sig instanceof ContinueSignal) continue;
          throw sig;
        }
      }
      return null;
    }
    case 'break':
      throw new BreakSignal();
    case 'continue':
      throw new ContinueSignal();
    case 'assign': {
      const val = evalExpr(stmt.value, env, ctx);
      if (stmt.target.kind === 'ident') {
        env.set(stmt.target.name, val, stmt.line, stmt.col);
      } else if (stmt.target.kind === 'member') {
        const obj = evalExpr(stmt.target.object, env, ctx);
        if (!obj || typeof obj !== 'object' || Array.isArray(obj) || isQty(obj)) {
          throw new QRuntimeError('Cannot set property on non-map value.', stmt.line, stmt.col);
        }
        if (stmt.target.prop === '__proto__' || stmt.target.prop === 'constructor' || stmt.target.prop === 'prototype') {
          throw new QRuntimeError('Disallowed map key.', stmt.line, stmt.col);
        }
        (obj as { [k: string]: QVal })[stmt.target.prop] = val;
      } else if (stmt.target.kind === 'index') {
        const obj = evalExpr(stmt.target.object, env, ctx);
        const idx = evalExpr(stmt.target.index, env, ctx);
        if (Array.isArray(obj)) {
          obj[Math.floor(asNum(idx, stmt.line, stmt.col))] = val;
        } else if (obj && typeof obj === 'object' && !isQty(obj)) {
          const key = formatQVal(idx);
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            throw new QRuntimeError('Disallowed map key.', stmt.line, stmt.col);
          }
          (obj as { [k: string]: QVal })[key] = val;
        } else {
          throw new QRuntimeError('Cannot assign index on this value.', stmt.line, stmt.col);
        }
      }
      return val;
    }
    case 'expr':
      return evalExpr(stmt.expr, env, ctx);
  }
}

function evalBinary(op: string, l: QVal, r: QVal, line: number, col: number): QVal {
  if (op === '+') {
    if (typeof l === 'string' || typeof r === 'string') return formatQVal(l) + formatQVal(r);
    if (Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
    if (isQty(l) || isQty(r)) {
      const lu = isQty(l) ? l.unit : '';
      const ru = isQty(r) ? r.unit : '';
      if (lu && ru && lu !== ru) {
        throw new QRuntimeError(`Unit mismatch: cannot add '${lu}' and '${ru}'.`, line, col);
      }
      return { __qKind: 'quantity', value: asNum(l, line, col) + asNum(r, line, col), unit: lu || ru };
    }
    return asNum(l, line, col) + asNum(r, line, col);
  }
  if (op === '-') {
    if (isQty(l) || isQty(r)) {
      const lu = isQty(l) ? l.unit : '';
      const ru = isQty(r) ? r.unit : '';
      if (lu && ru && lu !== ru) {
        throw new QRuntimeError(`Unit mismatch: cannot subtract '${ru}' from '${lu}'.`, line, col);
      }
      return { __qKind: 'quantity', value: asNum(l, line, col) - asNum(r, line, col), unit: lu || ru };
    }
    return asNum(l, line, col) - asNum(r, line, col);
  }
  if (op === '*' || op === '/') {
    const a = asNum(l, line, col);
    const b = asNum(r, line, col);
    if (op === '/' && b === 0) throw new QRuntimeError('Division by zero.', line, col);
    const res = op === '*' ? a * b : a / b;
    if (isQty(l) || isQty(r)) {
      const u = combineUnit(op, isQty(l) ? l.unit : '', isQty(r) ? r.unit : '');
      return u ? { __qKind: 'quantity', value: res, unit: u } : res;
    }
    return res;
  }
  if (op === '%') {
    const b = asNum(r, line, col);
    if (b === 0) throw new QRuntimeError('Modulo by zero.', line, col);
    return asNum(l, line, col) % b;
  }
  if (op === '^') return Math.pow(asNum(l, line, col), asNum(r, line, col));
  if (op === '==') {
    if (isQty(l) && isQty(r)) return l.unit === r.unit && l.value === r.value;
    return l === r;
  }
  if (op === '!=') return !evalBinary('==', l, r, line, col);
  if (op === '<') return asNum(l, line, col) < asNum(r, line, col);
  if (op === '<=') return asNum(l, line, col) <= asNum(r, line, col);
  if (op === '>') return asNum(l, line, col) > asNum(r, line, col);
  if (op === '>=') return asNum(l, line, col) >= asNum(r, line, col);
  throw new QRuntimeError(`Unknown operator '${op}'.`, line, col);
}

function evalExpr(expr: Expr, env: Env, ctx: EvalCtx): QVal {
  ctx.tick(expr.line, expr.col);
  switch (expr.kind) {
    case 'num':
      return expr.value;
    case 'str':
      return interpolateString(expr.value, env, ctx, expr.line, expr.col);
    case 'bool':
      return expr.value;
    case 'null':
      return null;
    case 'ident':
      return env.get(expr.name, expr.line, expr.col);
    case 'unit': {
      const n = asNum(evalExpr(expr.expr, env, ctx), expr.line, expr.col);
      return { __qKind: 'quantity', value: n, unit: expr.unit };
    }
    case 'unary': {
      const v = evalExpr(expr.expr, env, ctx);
      if (expr.op === '-') {
        if (isQty(v)) return { __qKind: 'quantity', value: -v.value, unit: v.unit };
        return -asNum(v, expr.line, expr.col);
      }
      return !isTruthy(v);
    }
    case 'binary': {
      if (expr.op === 'and') {
        const l = evalExpr(expr.left, env, ctx);
        return isTruthy(l) ? evalExpr(expr.right, env, ctx) : l;
      }
      if (expr.op === 'or') {
        const l = evalExpr(expr.left, env, ctx);
        return isTruthy(l) ? l : evalExpr(expr.right, env, ctx);
      }
      return evalBinary(expr.op, evalExpr(expr.left, env, ctx), evalExpr(expr.right, env, ctx), expr.line, expr.col);
    }
    case 'range': {
      const start = Math.floor(asNum(evalExpr(expr.start, env, ctx), expr.line, expr.col));
      const end = Math.floor(asNum(evalExpr(expr.end, env, ctx), expr.line, expr.col));
      const limit = expr.inclusive ? end : end - 1;
      if (Math.abs(limit - start) > 5000) {
        throw new QRuntimeError('Range exceeded 5,000 items.', expr.line, expr.col);
      }
      const out: number[] = [];
      for (let i = start; i <= limit; i++) out.push(i);
      return out;
    }
    case 'pipe': {
      const leftVal = evalExpr(expr.left, env, ctx);
      if (expr.right.kind === 'call') {
        const callee = evalExpr(expr.right.callee, env, ctx);
        const args = [leftVal, ...expr.right.args.map((a) => evalExpr(a, env, ctx))];
        return ctx.invoke(callee, args, expr.line, expr.col);
      }
      const callee = evalExpr(expr.right, env, ctx);
      return ctx.invoke(callee, [leftVal], expr.line, expr.col);
    }
    case 'call': {
      const callee = evalExpr(expr.callee, env, ctx);
      const args = expr.args.map((a) => evalExpr(a, env, ctx));
      return ctx.invoke(callee, args, expr.line, expr.col);
    }
    case 'member': {
      const obj = evalExpr(expr.object, env, ctx);
      if (isQty(obj)) {
        if (expr.prop === 'value') return obj.value;
        if (expr.prop === 'unit') return obj.unit;
      }
      if (Array.isArray(obj) || typeof obj === 'string') {
        if (expr.prop === 'len' || expr.prop === 'length') return obj.length;
      }
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        if (expr.prop === '__proto__' || expr.prop === 'constructor' || expr.prop === 'prototype') return null;
        return Object.prototype.hasOwnProperty.call(obj, expr.prop)
          ? (obj as { [k: string]: QVal })[expr.prop]
          : null;
      }
      return null;
    }
    case 'index': {
      const obj = evalExpr(expr.object, env, ctx);
      const idx = evalExpr(expr.index, env, ctx);
      if (Array.isArray(obj)) {
        const i = Math.floor(asNum(idx, expr.line, expr.col));
        return obj[i < 0 ? obj.length + i : i] ?? null;
      }
      if (typeof obj === 'string') {
        const i = Math.floor(asNum(idx, expr.line, expr.col));
        return obj[i < 0 ? obj.length + i : i] ?? null;
      }
      if (obj && typeof obj === 'object' && !isQty(obj)) {
        const k = formatQVal(idx);
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return null;
        return Object.prototype.hasOwnProperty.call(obj, k) ? (obj as { [k: string]: QVal })[k] : null;
      }
      return null;
    }
    case 'list':
      return expr.items.map((x) => evalExpr(x, env, ctx));
    case 'map': {
      const out: { [k: string]: QVal } = {};
      for (const e of expr.entries) {
        if (e.key === '__proto__' || e.key === 'constructor' || e.key === 'prototype') continue;
        out[e.key] = evalExpr(e.value, env, ctx);
      }
      return out;
    }
    case 'lambda':
      return {
        __qKind: 'fn',
        name: 'lambda',
        params: expr.params,
        body: expr.body,
        closure: env,
      };
    case 'match': {
      const subj = evalExpr(expr.subject, env, ctx);
      for (const arm of expr.arms) {
        let hit = false;
        if (arm.pattern.kind === 'wildcard') {
          hit = true;
        } else if (arm.pattern.kind === 'cmp') {
          const rhs = evalExpr(arm.pattern.rhs, env, ctx);
          hit = Boolean(evalBinary(arm.pattern.op, subj, rhs, expr.line, expr.col));
        } else if (arm.pattern.expr.kind === 'range') {
          const start = asNum(evalExpr(arm.pattern.expr.start, env, ctx), expr.line, expr.col);
          const end = asNum(evalExpr(arm.pattern.expr.end, env, ctx), expr.line, expr.col);
          const n = asNum(subj, expr.line, expr.col);
          hit = arm.pattern.expr.inclusive ? n >= start && n <= end : n >= start && n < end;
        } else {
          const pv = evalExpr(arm.pattern.expr, env, ctx);
          hit = Boolean(evalBinary('==', subj, pv, expr.line, expr.col));
        }
        if (hit) {
          return Array.isArray(arm.body) ? evalBlock(arm.body, new Env(env), ctx) : evalExpr(arm.body, env, ctx);
        }
      }
      return null;
    }
  }
}

export function checkQuanta(source: string): QuantaCheckResult {
  try {
    const ast = new Parser(tokenize(source)).parseProgram();
    return { ok: true, statements: ast.length };
  } catch (err) {
    if (err instanceof QRuntimeError) {
      return { ok: false, statements: 0, error: { message: err.message, line: err.line, col: err.col } };
    }
    return {
      ok: false,
      statements: 0,
      error: { message: err instanceof Error ? err.message : 'Syntax error', line: 1, col: 1 },
    };
  }
}

export function runQuanta(source: string, maxSteps = 50_000): QuantaRunResult {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const output: string[] = [];
  const plots: QuantaPlot[] = [];
  const ctx: EvalCtx = {
    steps: 0,
    maxSteps,
    depth: 0,
    maxDepth: 128,
    output,
    plots,
    tick(line, col) {
      this.steps += 1;
      if (this.steps > this.maxSteps) {
        throw new QRuntimeError(
          `Execution stopped after ${this.maxSteps.toLocaleString()} steps (possible infinite loop).`,
          line,
          col,
        );
      }
    },
    invoke(callee, args, line, col) {
      if (callee && typeof callee === 'object' && !Array.isArray(callee)) {
        if ((callee as QuantaBuiltinValue).__qKind === 'builtin') {
          return (callee as QuantaBuiltinValue).call(args, ctx, line, col);
        }
        if ((callee as QuantaFnValue).__qKind === 'fn') {
          const fnVal = callee as QuantaFnValue;
          if (ctx.depth >= ctx.maxDepth) {
            throw new QRuntimeError(`Maximum recursion depth (${ctx.maxDepth}) exceeded.`, line, col);
          }
          ctx.depth += 1;
          try {
            const scope = new Env(fnVal.closure);
            for (let i = 0; i < fnVal.params.length; i++) {
              scope.define(fnVal.params[i], args[i] ?? null, false);
            }
            if (Array.isArray(fnVal.body)) {
              try {
                return evalBlock(fnVal.body, scope, ctx);
              } catch (sig) {
                if (sig instanceof ReturnSignal) return sig.value;
                throw sig;
              }
            }
            return evalExpr(fnVal.body, scope, ctx);
          } finally {
            ctx.depth -= 1;
          }
        }
      }
      throw new QRuntimeError(`Cannot call value of type ${typeOfQ(callee)}.`, line, col);
    },
  };

  try {
    const ast = new Parser(tokenize(source)).parseProgram();
    const globalEnv = createGlobalEnv();
    evalBlock(ast, globalEnv, ctx);
    const elapsedMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started).toFixed(2));
    return { ok: true, output, plots, steps: ctx.steps, elapsedMs };
  } catch (err) {
    const elapsedMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started).toFixed(2));
    if (err instanceof QRuntimeError) {
      return {
        ok: false,
        output,
        plots,
        steps: ctx.steps,
        elapsedMs,
        error: { message: err.message, line: err.line, col: err.col },
      };
    }
    return {
      ok: false,
      output,
      plots,
      steps: ctx.steps,
      elapsedMs,
      error: { message: err instanceof Error ? err.message : 'Runtime error', line: 1, col: 1 },
    };
  }
}

export const QUANTA_STARTER_TEMPLATES: Array<{ filename: string; title: string; code: string }> = [
  {
    filename: 'kinematics.qnt',
    title: 'Physics Kinematics & Units',
    code: `# Quanta (.qnt) — First-class physical units & projectile lab
bind distance = 120 @ m
bind elapsed = 4.8 @ s
bind speed = distance / elapsed
emit("Average speed:", speed)

bind v0 = 28 @ m/s
bind angle = 42 * PI / 180
bind vy = v0.value * sin(angle)
bind vx = v0.value * cos(angle)
bind flight_time = (2 * vy) / G
bind range_m = vx * flight_time
bind peak_m = (vy ^ 2) / (2 * G)

emit("Time of flight: {round(flight_time, 2)} s")
emit("Max height:     {round(peak_m, 2)} m")
emit("Range:          {round(range_m, 2)} m")

# Plot trajectory height y(t)
fn height(t) => vy * t - 0.5 * G * t ^ 2
plot(height, "Projectile y(t)", 0, flight_time)
`,
  },
  {
    filename: 'data_pipeline.qnt',
    title: 'Pipelines & Statistics',
    code: `# Quanta (.qnt) — Pipelines, lambdas & statistics
bind scores = [62, 78, 85, 91, 94, 73, 88, 97, 54, 82]

bind honors = scores
  |> filter(s -> s >= 80)
  |> sort()
  |> reverse()

emit("Honors scores:", honors)
emit("Mean:  {round(mean(scores), 1)}")
emit("Median:{round(median(scores), 1)}")
emit("StDev: {round(stdev(scores), 2)}")

# Curve marks by +3 capped at 100
bind curved = scores |> map(s -> min(100, s + 3))
plot(curved, "Curved Exam Scores")
`,
  },
  {
    filename: 'calculus_lab.qnt',
    title: 'Numerical Calculus',
    code: `# Quanta (.qnt) — Built-in deriv(), integrate(), solve()
fn f(x) => x ^ 3 - 4 * x - 2

bind slope = deriv(f, 2)
bind area = integrate(x -> sin(x), 0, PI, 200)
bind root = solve(f, 2.0)

emit("f'(2)          = {round(slope, 5)} (exact: 8)")
emit("∫ sin(x) 0..π  = {round(area, 6)} (exact: 2)")
emit("Root of f(x)   = {round(root, 6)}")

plot(f, "f(x) = x^3 - 4x - 2", -2.5, 2.5)
`,
  },
  {
    filename: 'grade_matcher.qnt',
    title: 'Pattern Matching & Loops',
    code: `# Quanta (.qnt) — Pattern matching with ranges & comparators
fn to_grade(score) => match score {
  >= 90 -> "A* (Distinction)"
  80..=89 -> "A (Excellent)"
  70..=79 -> "B (Strong)"
  60..=69 -> "C (Pass)"
  _ -> "Needs Review"
}

bind results = [95, 84, 73, 61, 48]
repeat s in results {
  emit("Score {s} -> {to_grade(s)}")
}
`,
  },
];

export function createStarterQuanta(title = 'my_script'): string {
  return `# ${title}.qnt — Written in Quanta for Scholar OS
bind greeting = "Hello from Quanta!"
emit(greeting)

bind d = 50 @ m
bind t = 2.5 @ s
emit("Speed =", d / t)

bind total = 1..=10 |> map(x -> x * x) |> sum()
emit("Sum of squares 1..10 =", total)
`;
}
