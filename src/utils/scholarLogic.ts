export type SubjectCode = 'Physics' | 'Chemistry' | 'Computer Science' | 'Mathematics';

export type ConfidenceLevel = 'green' | 'amber' | 'red';

export interface Flashcard {
  id: string;
  subject: SubjectCode;
  topic: string;
  front: string;
  back: string;
  intervalDays: number;
  easeFactor: number; // stored * 100 (e.g. 250 = 2.50)
  reps: number;
  dueAt: string; // YYYY-MM-DD
}

export interface MistakeEntry {
  id: string;
  subject: SubjectCode;
  topic: string;
  question: string;
  reason: string;
  fixRule: string;
  marksLost: number;
  resolved: boolean;
  createdAt: string;
}

export interface TestScore {
  id: string;
  subject: SubjectCode;
  paper: string;
  topic: string;
  score: number;
  maxScore: number;
  targetGrade: string;
  takenOn: string;
}

/**
 * Pure SM-2 Spaced Repetition calculation.
 * quality: 1 (Again), 3 (Hard), 4 (Good), 5 (Easy)
 */
export function reviewFlashcardSM2(
  card: Flashcard,
  quality: 1 | 3 | 4 | 5,
  todayIso: string,
): Flashcard {
  let reps = card.reps;
  let intervalDays = card.intervalDays;
  let ef = card.easeFactor / 100;

  if (quality < 3) {
    reps = 0;
    intervalDays = 1;
  } else {
    if (reps === 0) intervalDays = 1;
    else if (reps === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * ef);
    reps += 1;
  }

  ef = ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (ef < 1.3) ef = 1.3;

  const baseDate = new Date(`${todayIso}T00:00:00Z`);
  baseDate.setUTCDate(baseDate.getUTCDate() + intervalDays);
  const dueAt = baseDate.toISOString().slice(0, 10);

  return {
    ...card,
    reps,
    intervalDays,
    easeFactor: Math.round(ef * 100),
    dueAt,
  };
}

/**
 * Format a number to N significant figures (Cambridge O Level Physics standard: 2 or 3 s.f.)
 */
export function formatSignificantFigures(value: number, sigFigs: number): string {
  if (!Number.isFinite(value)) return 'Invalid';
  if (value === 0) return '0';
  const clamped = Math.max(1, Math.min(8, Math.round(sigFigs)));
  const precision = Number(value.toPrecision(clamped));
  return precision.toString();
}

/**
 * Convert Physics quantities between common O Level SI & prefix units.
 */
export function convertPhysicsUnit(
  value: number,
  fromUnit: string,
  toUnit: string,
): { result: number; formulaNote: string } | { error: string } {
  if (!Number.isFinite(value)) return { error: 'Enter a valid number.' };
  const factorsToBase: Record<string, { group: string; factor: number }> = {
    'm/s': { group: 'speed', factor: 1 },
    'km/h': { group: 'speed', factor: 1 / 3.6 },
    'cm/s': { group: 'speed', factor: 0.01 },
    m: { group: 'length', factor: 1 },
    km: { group: 'length', factor: 1000 },
    cm: { group: 'length', factor: 0.01 },
    mm: { group: 'length', factor: 0.001 },
    J: { group: 'energy', factor: 1 },
    kJ: { group: 'energy', factor: 1000 },
    MJ: { group: 'energy', factor: 1_000_000 },
    Pa: { group: 'pressure', factor: 1 },
    kPa: { group: 'pressure', factor: 1000 },
    A: { group: 'current', factor: 1 },
    mA: { group: 'current', factor: 0.001 },
  };
  const from = factorsToBase[fromUnit];
  const to = factorsToBase[toUnit];
  if (!from || !to) return { error: 'Unsupported unit selected.' };
  if (from.group !== to.group) return { error: `Cannot convert ${fromUnit} (${from.group}) to ${toUnit} (${to.group}).` };
  const baseValue = value * from.factor;
  const result = baseValue / to.factor;
  return {
    result,
    formulaNote: `${value} ${fromUnit} × ${(from.factor / to.factor).toPrecision(4)} = ${formatSignificantFigures(result, 4)} ${toUnit}`,
  };
}

/**
 * Chemistry Stoichiometry Helpers (Moles, Concentration, Gas Volume at r.t.p. = 24 dm^3)
 */
export function calculateMoles(params: {
  massGrams?: number;
  molarMass?: number;
  concMolDm3?: number;
  volCm3?: number;
  gasVolDm3?: number;
}): { moles: number; method: string } | { error: string } {
  if (params.massGrams !== undefined && params.molarMass !== undefined) {
    if (params.molarMass <= 0) return { error: 'Molar mass (Mr) must be positive.' };
    const moles = params.massGrams / params.molarMass;
    return { moles, method: `n = m / Mr = ${params.massGrams} / ${params.molarMass}` };
  }
  if (params.concMolDm3 !== undefined && params.volCm3 !== undefined) {
    if (params.volCm3 < 0 || params.concMolDm3 < 0) return { error: 'Concentration and volume must be non-negative.' };
    const moles = params.concMolDm3 * (params.volCm3 / 1000);
    return { moles, method: `n = C × (V / 1000) = ${params.concMolDm3} × (${params.volCm3} / 1000)` };
  }
  if (params.gasVolDm3 !== undefined) {
    if (params.gasVolDm3 < 0) return { error: 'Gas volume must be non-negative.' };
    const moles = params.gasVolDm3 / 24;
    return { moles, method: `n = V / 24 dm³ (r.t.p.) = ${params.gasVolDm3} / 24` };
  }
  return { error: 'Provide mass & Mr, concentration & volume, or gas volume.' };
}

/**
 * Computer Science Base Conversion (Decimal <-> 8-bit Binary <-> Hexadecimal)
 */
export function convertNumberBase(
  input: string,
  fromBase: 2 | 10 | 16,
): { decimal: number; binary8: string; hex: string } | { error: string } {
  const cleaned = input.trim().toUpperCase();
  if (!cleaned) return { error: 'Enter a number.' };
  const validators: Record<2 | 10 | 16, RegExp> = {
    2: /^[01]+$/,
    10: /^\d+$/,
    16: /^[0-9A-F]+$/,
  };
  if (!validators[fromBase].test(cleaned)) {
    return { error: `Invalid base-${fromBase} characters.` };
  }
  const decimal = parseInt(cleaned, fromBase);
  if (!Number.isSafeInteger(decimal) || decimal < 0 || decimal > 65535) {
    return { error: 'Enter a value between 0 and 65535.' };
  }
  const rawBin = decimal.toString(2);
  const padLen = rawBin.length <= 8 ? 8 : 16;
  return {
    decimal,
    binary8: rawBin.padStart(padLen, '0'),
    hex: decimal.toString(16).toUpperCase().padStart(2, '0'),
  };
}

/**
 * Logic Gate Evaluator for CS 2210 Truth Table Builder
 */
export type GateType = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR';

export function evaluateGate(gate: GateType, a: boolean, b = false): boolean {
  switch (gate) {
    case 'AND':
      return a && b;
    case 'OR':
      return a || b;
    case 'NOT':
      return !a;
    case 'NAND':
      return !(a && b);
    case 'NOR':
      return !(a || b);
    case 'XOR':
      return a !== b;
  }
}

/**
 * Convert a Mistake Log entry into a targeted Spaced-Repetition Flashcard
 */
export function mistakeToFlashcard(mistake: MistakeEntry, todayIso: string): Flashcard {
  return {
    id: `fc-mistake-${mistake.id}`,
    subject: mistake.subject,
    topic: mistake.topic,
    front: `[Mistake Drill · ${mistake.topic}] ${mistake.question}`,
    back: `Why marks were lost: ${mistake.reason}\n\nFix Rule: ${mistake.fixRule}`,
    intervalDays: 1,
    easeFactor: 250,
    reps: 0,
    dueAt: todayIso,
  };
}

/**
 * Compute O Level Subject Analytics & Projected Grade from Test Scores
 */
export function computeSubjectAnalytics(scores: TestScore[]): Array<{
  subject: SubjectCode;
  averagePct: number;
  projectedGrade: string;
  attempts: number;
  weakestTopic: string;
}> {
  const subjects: SubjectCode[] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];
  return subjects.map((subject) => {
    const subScores = scores.filter((s) => s.subject === subject && s.maxScore > 0);
    if (subScores.length === 0) {
      return {
        subject,
        averagePct: 0,
        projectedGrade: '—',
        attempts: 0,
        weakestTopic: 'No tests logged',
      };
    }
    const pcts = subScores.map((s) => (s.score / s.maxScore) * 100);
    const avg = Math.round(pcts.reduce((sum, p) => sum + p, 0) / pcts.length);
    const projectedGrade =
      avg >= 90 ? 'A*' : avg >= 80 ? 'A' : avg >= 70 ? 'B' : avg >= 60 ? 'C' : avg >= 50 ? 'D' : 'U';

    let weakest = subScores[0];
    let minPct = (weakest.score / weakest.maxScore) * 100;
    for (const s of subScores) {
      const p = (s.score / s.maxScore) * 100;
      if (p < minPct) {
        minPct = p;
        weakest = s;
      }
    }

    return {
      subject,
      averagePct: avg,
      projectedGrade,
      attempts: subScores.length,
      weakestTopic: weakest.topic,
    };
  });
}

/**
 * Format scientific/mathematical inline symbols for clean offline rendering.
 */
export function formatScholarNotation(raw: string): string {
  return raw
    .replace(/->/g, '→')
    .replace(/<->/g, '⇌')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\^-1/g, '⁻¹')
    .replace(/\^-2/g, '⁻²')
    .replace(/H2O/g, 'H₂O')
    .replace(/CO2/g, 'CO₂')
    .replace(/SO4\^2-/g, 'SO₄²⁻')
    .replace(/NH3/g, 'NH₃')
    .replace(/O2/g, 'O₂')
    .replace(/H2/g, 'H₂');
}

/**
 * PhET Simulation Helpers (Titration pH, Pendulum, Projectile, Snell's Law, Gas Laws, Ohm's Law)
 */
export function computeTitrationPh(params: {
  baseAddedCm3: number;
  acidVolCm3: number;
  acidConc: number;
  baseConc: number;
}): { ph: number; equivalenceCm3: number; stateLabel: string } {
  const acidMoles = params.acidConc * (params.acidVolCm3 / 1000);
  const baseMoles = params.baseConc * (params.baseAddedCm3 / 1000);
  const totalVolDm3 = Math.max(0.001, (params.acidVolCm3 + params.baseAddedCm3) / 1000);
  const equivalenceCm3 = (acidMoles / Math.max(0.01, params.baseConc)) * 1000;
  const diff = baseMoles - acidMoles;

  let ph = 7.0;
  let stateLabel = 'Equivalence Point (Neutral)';
  if (Math.abs(diff) < 1e-6) {
    ph = 7.0;
  } else if (diff < 0) {
    const hConc = Math.abs(diff) / totalVolDm3;
    ph = Math.max(0.4, Math.min(6.95, -Math.log10(hConc)));
    stateLabel = params.baseAddedCm3 >= equivalenceCm3 - 1.0 ? 'Near Endpoint' : 'Excess Acid';
  } else {
    const ohConc = diff / totalVolDm3;
    const poh = -Math.log10(ohConc);
    ph = Math.min(13.6, Math.max(7.05, 14 - poh));
    stateLabel = params.baseAddedCm3 <= equivalenceCm3 + 1.0 ? 'Endpoint Passed' : 'Excess Alkali';
  }
  return {
    ph: Number(ph.toFixed(2)),
    equivalenceCm3: Number(equivalenceCm3.toFixed(2)),
    stateLabel,
  };
}

export function computePendulumPeriod(lengthMeters: number, gravityMs2: number): number {
  const L = Math.max(0.05, lengthMeters);
  const g = Math.max(0.1, gravityMs2);
  return Number((2 * Math.PI * Math.sqrt(L / g)).toFixed(3));
}

export function computeProjectileKinematics(
  speedMs: number,
  angleDeg: number,
  gravityMs2: number,
): { timeOfFlight: number; maxHeight: number; range: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const vx = speedMs * Math.cos(rad);
  const vy = speedMs * Math.sin(rad);
  const g = Math.max(0.1, gravityMs2);
  const timeOfFlight = (2 * vy) / g;
  const maxHeight = (vy * vy) / (2 * g);
  const range = vx * timeOfFlight;
  return {
    timeOfFlight: Number(timeOfFlight.toFixed(2)),
    maxHeight: Number(maxHeight.toFixed(2)),
    range: Number(range.toFixed(2)),
  };
}

export function computeSnellRefraction(
  incidentDeg: number,
  n1: number,
  n2: number,
): { refractedDeg: number | null; criticalDeg: number | null; totalInternalReflection: boolean } {
  const sinI = Math.sin((incidentDeg * Math.PI) / 180);
  const sinR = (n1 / n2) * sinI;
  const criticalDeg = n1 > n2 ? Number(((Math.asin(n2 / n1) * 180) / Math.PI).toFixed(1)) : null;
  if (Math.abs(sinR) > 1) {
    return { refractedDeg: null, criticalDeg, totalInternalReflection: true };
  }
  const refractedDeg = Number(((Math.asin(sinR) * 180) / Math.PI).toFixed(1));
  return { refractedDeg, criticalDeg, totalInternalReflection: false };
}

export function computeIdealGasPressure(tempKelvin: number, volumePct: number): number {
  // Normalized so 300 K at 100% volume gives standard 101.3 kPa
  const vRatio = Math.max(0.15, volumePct / 100);
  const tRatio = Math.max(50, tempKelvin) / 300;
  return Number(((101.3 * tRatio) / vRatio).toFixed(1));
}

export function computeOhmsLaw(
  voltage: number,
  resistance: number,
  closed: boolean,
): { currentAmps: number; powerWatts: number } {
  if (!closed || resistance <= 0) return { currentAmps: 0, powerWatts: 0 };
  const currentAmps = voltage / resistance;
  const powerWatts = voltage * currentAmps;
  return {
    currentAmps: Number(currentAmps.toFixed(2)),
    powerWatts: Number(powerWatts.toFixed(2)),
  };
}

/**
 * Safe Recursive-Descent Math Expression Parser & Evaluator (for Built-in Desmos Graphing Calculator)
 */
type MathToken =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeMath(raw: string): MathToken[] {
  const s = raw.replace(/\s+/g, '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  const tokens: MathToken[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.')) {
        if (s[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Invalid decimal number');
        numStr += s[i];
        i++;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Invalid number');
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      let ident = '';
      while (i < s.length && ((s[i] >= 'a' && s[i] <= 'z') || (s[i] >= 'A' && s[i] <= 'Z'))) {
        ident += s[i].toLowerCase();
        i++;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }

  // Insert implicit multiplication tokens (e.g. 2x, 2(x+1), x(x+1), )x, )( )
  const out: MathToken[] = [];
  const fnNames = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'ln', 'log', 'exp', 'floor', 'ceil']);
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    const prev = out[out.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !fnNames.has(prev.value));
      const currStartsValue =
        curr.type === 'num' || curr.type === 'ident' || curr.type === 'lparen';
      if (prevEndsValue && currStartsValue) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(curr);
  }
  return out;
}

export function evaluateMathExpression(
  expression: string,
  vars: Record<string, number>,
): { value: number } | { error: string } {
  const trimmed = expression.trim();
  if (!trimmed) return { error: 'Enter an expression' };

  // Strip optional leading "y =" or "f(x) ="
  const rhs = trimmed.replace(/^(y|f\s*\(\s*x\s*\))\s*=\s*/i, '');
  if (!rhs) return { error: 'Missing expression after =' };

  let tokens: MathToken[];
  try {
    tokens = tokenizeMath(rhs);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Syntax error' };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op') {
      const op = (peek() as { type: 'op'; value: string }).value;
      if (op === '+' || op === '-') {
        consume();
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
    }
    return parsePower();
  };

  const parsePower = (): number => {
    const base = parsePrimary();
    if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;

      const fns: Record<string, (v: number) => number> = {
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        asin: Math.asin,
        acos: Math.acos,
        atan: Math.atan,
        sqrt: Math.sqrt,
        abs: Math.abs,
        ln: Math.log,
        log: Math.log10,
        exp: Math.exp,
        floor: Math.floor,
        ceil: Math.ceil,
      };
      if (fns[name]) {
        if (peek()?.type !== 'lparen') throw new Error(`Use ${name}(...) with parentheses`);
        consume();
        const arg = parseExpr();
        if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
        consume();
        return fns[name](arg);
      }

      if (Object.prototype.hasOwnProperty.call(vars, name)) {
        return vars[name];
      }
      throw new Error(`Unknown variable "${name}"`);
    }

    throw new Error('Invalid expression syntax');
  };

  try {
    const result = parseExpr();
    if (pos < tokens.length) {
      return { error: 'Unexpected trailing tokens' };
    }
    return { value: result };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid expression' };
  }
}

export function sampleGraphPoints(
  expression: string,
  xMin: number,
  xMax: number,
  samples: number,
  params: Record<string, number> = {},
): Array<{ x: number; y: number | null }> {
  const count = Math.max(10, Math.min(800, samples));
  const step = (xMax - xMin) / count;
  const points: Array<{ x: number; y: number | null }> = [];
  for (let i = 0; i <= count; i++) {
    const x = xMin + i * step;
    const res = evaluateMathExpression(expression, { ...params, x });
    if ('error' in res || !Number.isFinite(res.value) || Math.abs(res.value) > 1e6) {
      points.push({ x, y: null });
    } else {
      points.push({ x, y: res.value });
    }
  }
  return points;
}

/**
 * Extract 11-char YouTube video/shorts ID from standard watch, youtu.be, shorts, or embed URLs.
 */
export function parseYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      return seg && /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam;
      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normalize Built-in Browser omnibox input: detects URL/domain vs search query.
 */
export function normalizeBrowserInput(
  rawInput: string,
): { kind: 'url'; url: string } | { kind: 'search'; query: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'url', url: 'https://en.wikipedia.org/wiki/GCE_Ordinary_Level' };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return { kind: 'url', url: trimmed };
  }
  if (!trimmed.includes(' ') && /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return { kind: 'url', url: `https://${trimmed}` };
  }
  return { kind: 'search', query: trimmed };
}

/**
 * Check if a hostname or IPv4 address is a local/private/metadata network target (SSRF guard).
 */
export function isDisallowedNetworkHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}



