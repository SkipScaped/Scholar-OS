import { checkScholarScript, type SsPermission } from './scholarScript';

export type ScholarAppCategory =
  | 'Study & Flashcards'
  | 'Math & Science'
  | 'Utilities'
  | 'Mini Games'
  | 'Notes & Productivity';

export const SCHOLAR_APP_CATEGORIES: ScholarAppCategory[] = [
  'Study & Flashcards',
  'Math & Science',
  'Utilities',
  'Mini Games',
  'Notes & Productivity',
];

export type ScholarAppIconKey =
  | 'sparkles'
  | 'calculator'
  | 'flask'
  | 'cards'
  | 'timer'
  | 'gamepad'
  | 'note'
  | 'code'
  | 'compass'
  | 'bolt';

export interface ScholarAppPackage {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  category: ScholarAppCategory;
  iconKey: ScholarAppIconKey;
  accent: string;
  tags: string[];
  permissions: SsPermission[];
  source: string;
  language?: 'scholarscript' | 'quanta';
  rating: number;
  ratingCount: number;
  userRating?: number;
  builtIn: boolean;
  updatedAt: string;
}

export interface ScholarAppBundle {
  format: 'scholar-os-app-v1';
  app: {
    name: string;
    version: string;
    author: string;
    description: string;
    category: ScholarAppCategory;
    iconKey: ScholarAppIconKey;
    accent: string;
    tags: string[];
    permissions: SsPermission[];
    source: string;
  };
}

export const APP_STORE_ACCENTS = [
  'from-sky-500 to-blue-600',
  'from-emerald-500 to-teal-600',
  'from-indigo-500 to-violet-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-sky-600',
] as const;

export const APP_STORE_ICON_OPTIONS: Array<{ key: ScholarAppIconKey; label: string }> = [
  { key: 'cards', label: 'Cards' },
  { key: 'calculator', label: 'Calc' },
  { key: 'flask', label: 'Science' },
  { key: 'timer', label: 'Timer' },
  { key: 'gamepad', label: 'Game' },
  { key: 'note', label: 'Note' },
  { key: 'code', label: 'Code' },
  { key: 'bolt', label: 'Pulse' },
  { key: 'compass', label: 'Compass' },
  { key: 'sparkles', label: 'Star' },
];

const BUILTIN_APPS: ScholarAppPackage[] = [
  {
    id: 'ss-ohms-power',
    name: "Ohm's Law & Power Lab",
    version: '1.2.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Interactive V = IR and P = VI calculator with live current-voltage canvas chart and Notes Vault export.',
    category: 'Math & Science',
    iconKey: 'bolt',
    accent: 'from-amber-500 to-orange-600',
    tags: ['physics', 'electricity', '5054', 'circuits'],
    permissions: ['canvas', 'notes', 'storage'],
    rating: 4.9,
    ratingCount: 42,
    builtIn: true,
    updatedAt: '2026-02-01T00:00:00.000Z',
    source: `// Ohm's Law & Power Lab (.ss)
window.title("Ohm's Law & Power Lab")

const voltage = num(state.get("v", 12))
const resistance = math.max(0.5, num(state.get("r", 6)))
const current = voltage / resistance
const power = voltage * current

ui.panel("Circuit Inputs", "V = I × R  ·  P = V × I", fn() {
  ui.slider("v", 0, 24, { label: "Voltage V (volts)", step: 0.5, default: 12 })
  ui.slider("r", 1, 50, { label: "Resistance R (ohms)", step: 0.5, default: 6 })
  ui.row(fn() {
    ui.metric("Current (I)", fixed(current, 2) + " A")
    ui.metric("Power (P)", fixed(power, 2) + " W")
    ui.metric("Charge / min", fixed(current * 60, 1) + " C")
  })
})

ui.panel("I–V Characteristic (Ohmic Conductor)", fn() {
  ui.canvas(460, 180, fn(ctx) {
    ctx.clear("#0f172a")
    ctx.line(42, 150, 440, 150, "#475569", 1.5)
    ctx.line(42, 18, 42, 150, "#475569", 1.5)
    ctx.text("V (0–24 V)", 375, 168, { color: "#94a3b8", size: 11 })
    ctx.text("I (A)", 8, 28, { color: "#94a3b8", size: 11 })
    const maxI = math.max(4, 24 / resistance)
    const endY = 150 - (24 / resistance / maxI) * 120
    ctx.line(42, 150, 430, endY, "#38bdf8", 2.5)
    const px = 42 + (voltage / 24) * 388
    const py = 150 - (current / maxI) * 120
    ctx.circle(px, py, 6, { fill: "#fbbf24", stroke: "#0f172a", lineWidth: 2 })
    ctx.text("(" + fixed(voltage, 1) + "V, " + fixed(current, 2) + "A)", px - 28, math.max(26, py - 12), { color: "#fde68a", size: 11 })
  })
  ui.row(fn() {
    ui.button("Save Worked Example", fn() {
      const body = "Given V = " + fixed(voltage, 1) + " V, R = " + fixed(resistance, 1) + " ohm.\\nI = V / R = " + fixed(current, 2) + " A\\nP = V * I = " + fixed(power, 2) + " W"
      notes.save("Ohm's Law (" + fixed(voltage, 0) + "V, " + fixed(resistance, 0) + "Ω)", body, "Physics")
      window.toast("Saved to Notes Vault")
    }, "primary")
  })
})
`,
  },
  {
    id: 'ss-quick-flash',
    name: 'Rapid Recall Deck',
    version: '1.1.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Clean offline active-recall flashcard flipper with confidence scoring across Physics, Chemistry, CS, and Maths.',
    category: 'Study & Flashcards',
    iconKey: 'cards',
    accent: 'from-sky-500 to-blue-600',
    tags: ['flashcards', 'recall', 'exam', 'revision'],
    permissions: ['storage'],
    rating: 4.8,
    ratingCount: 38,
    builtIn: true,
    updatedAt: '2026-02-02T00:00:00.000Z',
    source: `// Rapid Recall Deck (.ss)
window.title("Rapid Recall Deck")

const deck = [
  { tag: "Physics", q: "State the principle of conservation of momentum.", a: "Total momentum before collision equals total momentum after collision, provided no external resultant force acts." },
  { tag: "Chemistry", q: "What is the molar volume of any gas at r.t.p.?", a: "24 dm³ (24,000 cm³) per mole." },
  { tag: "CS 2210", q: "What is the worst-case time complexity of binary search?", a: "O(log n) — the search interval halves on every comparison (list must be sorted)." },
  { tag: "Maths", q: "State the discriminant and condition for two distinct real roots.", a: "b² - 4ac > 0 gives two distinct real roots." },
  { tag: "Physics", q: "Define specific heat capacity.", a: "Thermal energy required per unit mass to raise the temperature by 1 °C (or 1 K): c = E / (m × ΔT)." }
]

const idx = num(state.get("idx", 0)) % len(deck)
const flipped = bool(state.get("flipped", false))
const known = num(state.get("known", 0))
const card = deck[idx]

ui.panel("Card " + str(idx + 1) + " of " + str(len(deck)), card.tag, fn() {
  ui.heading(card.q, 2)
  ui.divider()
  if flipped {
    ui.text(card.a, "accent")
  } else {
    ui.text("Think through the mark-scheme wording, then reveal the answer.", "muted")
  }
  ui.row(fn() {
    ui.button(flipped ? "Hide Answer" : "Reveal Answer", fn() {
      state.set("flipped", not bool(state.get("flipped", false)))
    }, "primary")
    ui.button("I Knew It", fn() {
      state.set("known", num(state.get("known", 0)) + 1)
      state.set("idx", (num(state.get("idx", 0)) + 1) % len(deck))
      state.set("flipped", false)
    }, "secondary")
    ui.button("Next", fn() {
      state.set("idx", (num(state.get("idx", 0)) + 1) % len(deck))
      state.set("flipped", false)
    }, "outline")
  })
})

ui.progress(math.min(known, len(deck)), len(deck), "Mastered this round: " + str(known))
`,
  },
  {
    id: 'ss-quadratic-solver',
    name: 'Quadratic & Vertex Solver',
    version: '1.0.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Solves ax² + bx + c = 0, computes discriminant, vertex coordinates, and sketches the parabola on canvas.',
    category: 'Math & Science',
    iconKey: 'calculator',
    accent: 'from-indigo-500 to-violet-600',
    tags: ['algebra', 'quadratic', 'maths', 'graph'],
    permissions: ['canvas', 'storage'],
    rating: 4.9,
    ratingCount: 29,
    builtIn: true,
    updatedAt: '2026-02-03T00:00:00.000Z',
    source: `// Quadratic & Vertex Solver (.ss)
window.title("Quadratic Solver")

const aRaw = num(state.get("a", "1"))
const a = aRaw == 0 ? 1 : aRaw
const b = num(state.get("b", "-5"))
const c = num(state.get("c", "6"))
const disc = b * b - 4 * a * c
const vx = -b / (2 * a)
const vy = a * vx * vx + b * vx + c

ui.panel("Coefficients for ax² + bx + c = 0", fn() {
  ui.row(fn() {
    ui.input("a", "1", { label: "a", type: "number", default: "1" })
    ui.input("b", "-5", { label: "b", type: "number", default: "-5" })
    ui.input("c", "6", { label: "c", type: "number", default: "6" })
  })
  ui.row(fn() {
    ui.metric("Discriminant", fixed(disc, 2))
    ui.metric("Vertex", "(" + fixed(vx, 2) + ", " + fixed(vy, 2) + ")")
  })
  if disc > 0 {
    const r1 = (-b - math.sqrt(disc)) / (2 * a)
    const r2 = (-b + math.sqrt(disc)) / (2 * a)
    ui.text("Two real roots: x = " + fixed(r1, 3) + "  and  x = " + fixed(r2, 3), "success")
  } else if disc == 0 {
    ui.text("One repeated real root: x = " + fixed(vx, 3), "accent")
  } else {
    ui.text("No real roots (discriminant < 0).", "danger")
  }
})

ui.canvas(460, 180, fn(ctx) {
  ctx.clear("#0f172a")
  const cx = 230
  const cy = 95
  const scale = 20
  ctx.line(16, cy, 444, cy, "#334155", 1)
  ctx.line(cx, 12, cx, 168, "#334155", 1)
  let prevX = null
  let prevY = null
  for i in range(-100, 101) {
    const x = i * 0.1
    const y = a * x * x + b * x + c
    const sx = cx + x * scale
    const sy = cy - y * scale
    if prevX != null and sy > -120 and sy < 300 and prevY > -120 and prevY < 300 {
      ctx.line(prevX, prevY, sx, sy, "#818cf8", 2)
    }
    prevX = sx
    prevY = sy
  }
  ctx.circle(cx + vx * scale, cy - vy * scale, 5, { fill: "#38bdf8" })
})
`,
  },
  {
    id: 'ss-base-converter',
    name: 'Binary & Hex Converter',
    version: '1.0.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Convert denary integers into 8/16-bit binary, hexadecimal, and octal with instant two-byte bit breakdown.',
    category: 'Utilities',
    iconKey: 'code',
    accent: 'from-cyan-500 to-sky-600',
    tags: ['binary', 'hex', 'cs', 'converter'],
    permissions: ['storage'],
    rating: 4.7,
    ratingCount: 21,
    builtIn: true,
    updatedAt: '2026-02-04T00:00:00.000Z',
    source: `// Binary & Hex Converter (.ss)
window.title("Binary & Hex Converter")

fn toBase(n, base) {
  const digits = "0123456789ABCDEF"
  if n <= 0 { return "0" }
  let val = math.floor(n)
  let out = ""
  while val > 0 {
    const rem = val % base
    out = digits[rem] + out
    val = math.floor(val / base)
  }
  return out
}

const raw = math.max(0, math.min(65535, int(state.get("dec", "42"))))
const bin = toBase(raw, 2)
let padded = bin
while len(padded) < 8 {
  padded = "0" + padded
}

ui.panel("Denary Input (0 – 65535)", fn() {
  ui.input("dec", "Enter denary integer", { label: "Denary (Base 10)", type: "number", default: "42" })
  ui.row(fn() {
    ui.button("42", fn() { state.set("dec", "42") }, "outline")
    ui.button("173", fn() { state.set("dec", "173") }, "outline")
    ui.button("255", fn() { state.set("dec", "255") }, "outline")
    ui.button("1024", fn() { state.set("dec", "1024") }, "outline")
  })
  ui.row(fn() {
    ui.metric("Binary (Base 2)", padded)
    ui.metric("Hex (Base 16)", "0x" + toBase(raw, 16))
    ui.metric("Octal (Base 8)", toBase(raw, 8))
  })
})
`,
  },
  {
    id: 'ss-number-quest',
    name: 'Binary Search Guess',
    version: '1.0.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Practice optimal O(log n) guessing between 1 and 100 in 7 tries or fewer. Tracks best score offline.',
    category: 'Mini Games',
    iconKey: 'gamepad',
    accent: 'from-rose-500 to-pink-600',
    tags: ['game', 'binary-search', 'logic'],
    permissions: ['storage'],
    rating: 4.8,
    ratingCount: 31,
    builtIn: true,
    updatedAt: '2026-02-05T00:00:00.000Z',
    source: `// Binary Search Guess (.ss)
window.title("Binary Search Guess")

let target = num(state.get("target", 0))
if target == 0 {
  target = math.randInt(1, 100)
  state.set("target", target)
}

const tries = num(state.get("tries", 0))
const status = str(state.get("status", "Pick a number between 1 and 100. Optimal strategy starts at 50."))
const best = num(state.get("best", 0))
const won = bool(state.get("won", false))

ui.panel("Guess the Secret Number (1–100)", "Can you beat 7 guesses?", fn() {
  ui.text(status, won ? "success" : "default")
  ui.row(fn() {
    ui.metric("Attempts", str(tries) + " / 7")
    ui.metric("Best", best > 0 ? str(best) + " tries" : "—")
  })
  if not won {
    ui.input("guess", "50", { label: "Your guess", type: "number", default: "50" })
  }
  ui.row(fn() {
    if not won {
      ui.button("Submit Guess", fn() {
        const g = int(state.get("guess", "50"))
        const t = num(state.get("target", target))
        const nextTries = num(state.get("tries", 0)) + 1
        state.set("tries", nextTries)
        if g == t {
          state.set("won", true)
          state.set("status", "Exact match! " + str(t) + " found in " + str(nextTries) + " guess(es).")
          const prevBest = num(state.get("best", 0))
          if prevBest == 0 or nextTries < prevBest {
            state.set("best", nextTries)
          }
          window.toast("You solved it in " + str(nextTries) + " tries!")
        } else if g < t {
          state.set("status", str(g) + " is too LOW — try higher.")
        } else {
          state.set("status", str(g) + " is too HIGH — try lower.")
        }
      }, "primary")
    }
    ui.button("New Round", fn() {
      state.set("target", math.randInt(1, 100))
      state.set("tries", 0)
      state.set("won", false)
      state.set("guess", "50")
      state.set("status", "New target picked between 1 and 100.")
    }, "outline")
  })
})
`,
  },
  {
    id: 'ss-cornell-builder',
    name: 'Cornell Note Drafter',
    version: '1.0.0',
    author: 'Muhammad Aaliyan Adnan',
    description: 'Draft structured Cue, Notes, and Summary sections and save straight into your offline Notes Vault.',
    category: 'Notes & Productivity',
    iconKey: 'note',
    accent: 'from-emerald-500 to-teal-600',
    tags: ['cornell', 'notes', 'study', 'productivity'],
    permissions: ['notes', 'storage'],
    rating: 4.8,
    ratingCount: 19,
    builtIn: true,
    updatedAt: '2026-02-06T00:00:00.000Z',
    source: `// Cornell Note Drafter (.ss)
window.title("Cornell Note Drafter")

ui.panel("Structured Cornell Page", "Export directly to Notes Vault", fn() {
  ui.row(fn() {
    ui.input("title", "e.g. Organic Alkene Reactions", { label: "Title" })
    ui.select("subject", ["Physics", "Chemistry", "Computer Science", "Mathematics"], { label: "Subject" })
  })
  ui.textarea("cues", "Key questions or cue words (one per line)...", { label: "Cues & Questions", rows: 3 })
  ui.textarea("body", "Main lecture or revision notes...", { label: "Main Notes", rows: 5 })
  ui.textarea("summary", "2-sentence summary in your own words...", { label: "Summary", rows: 2 })
  ui.row(fn() {
    ui.button("Save to Notes Vault", fn() {
      const title = trim(str(state.get("title", "")))
      if len(title) == 0 {
        window.toast("Enter a note title first")
        return
      }
      const sub = str(state.get("subject", "Chemistry"))
      const md = "## Cues\\n" + str(state.get("cues", "")) + "\\n\\n## Notes\\n" + str(state.get("body", "")) + "\\n\\n## Summary\\n" + str(state.get("summary", ""))
      notes.save("Cornell: " + title, md, sub)
      window.toast("Saved Cornell note")
    }, "primary")
    ui.button("Clear", fn() {
      state.set("title", "")
      state.set("cues", "")
      state.set("body", "")
      state.set("summary", "")
    }, "outline")
  })
})
`,
  },
];

// Note: Fix ternary inside built-in scripts? Our ScholarScript parser uses `if/else` instead of `?:` —
// replace those few ternaries with pure `if/else` helpers so every single starter app parses cleanly!
function sanitizeBuiltinSources(): ScholarAppPackage[] {
  return BUILTIN_APPS.map((app) => {
    if (app.id === 'ss-quick-flash') {
      return {
        ...app,
        source: app.source.replace(
          'ui.button(flipped ? "Hide Answer" : "Reveal Answer",',
          'let flipLabel = "Reveal Answer"\n    if flipped { flipLabel = "Hide Answer" }\n    ui.button(flipLabel,',
        ),
      };
    }
    if (app.id === 'ss-quadratic-solver') {
      return {
        ...app,
        source: app.source.replace(
          'const a = aRaw == 0 ? 1 : aRaw',
          'let a = aRaw\nif a == 0 { a = 1 }',
        ),
      };
    }
    if (app.id === 'ss-number-quest') {
      return {
        ...app,
        source: app.source
          .replace(
            'ui.text(status, won ? "success" : "default")',
            'let tone = "default"\n  if won { tone = "success" }\n  ui.text(status, tone)',
          )
          .replace(
            'ui.metric("Best", best > 0 ? str(best) + " tries" : "—")',
            'let bestLabel = "—"\n    if best > 0 { bestLabel = str(best) + " tries" }\n    ui.metric("Best", bestLabel)',
          ),
      };
    }
    return app;
  });
}

export const BUILTIN_SCHOLAR_APPS: ScholarAppPackage[] = sanitizeBuiltinSources();

export function createDefaultAppStoreApps(): ScholarAppPackage[] {
  return BUILTIN_SCHOLAR_APPS.map((a) => ({ ...a, tags: [...a.tags], permissions: [...a.permissions] }));
}

export function createDefaultInstalledAppIds(): string[] {
  return ['ss-ohms-power', 'ss-quick-flash'];
}

const VALID_CATEGORIES = new Set<string>(SCHOLAR_APP_CATEGORIES);
const VALID_PERMS = new Set<string>(['notes', 'storage', 'canvas']);
const VALID_ICONS = new Set<string>(APP_STORE_ICON_OPTIONS.map((i) => i.key));

export function normalizeAppStoreApps(raw: unknown): ScholarAppPackage[] {
  const builtInMap = new Map(createDefaultAppStoreApps().map((a) => [a.id, a]));
  const result = new Map<string, ScholarAppPackage>();
  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 120)) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Partial<ScholarAppPackage>;
      if (typeof p.id !== 'string' || !p.id.trim()) continue;
      const id = p.id.trim().slice(0, 80);
      const isBuiltIn = builtInMap.has(id);
      const base = builtInMap.get(id);
      const perms = Array.isArray(p.permissions)
        ? (Array.from(new Set(p.permissions.filter((x): x is SsPermission => typeof x === 'string' && VALID_PERMS.has(x)))) as SsPermission[])
        : base?.permissions ?? ['storage'];
      const tags = Array.isArray(p.tags)
        ? p.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().toLowerCase().slice(0, 24)).slice(0, 8)
        : base?.tags ?? [];
      result.set(id, {
        id,
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 60) : base?.name ?? 'Untitled App',
        version: typeof p.version === 'string' && p.version.trim() ? p.version.trim().slice(0, 20) : base?.version ?? '1.0.0',
        author: typeof p.author === 'string' && p.author.trim() ? p.author.trim().slice(0, 60) : base?.author ?? 'Muhammad Aaliyan Adnan',
        description: typeof p.description === 'string' ? p.description.trim().slice(0, 280) : base?.description ?? '',
        category: typeof p.category === 'string' && VALID_CATEGORIES.has(p.category)
          ? (p.category as ScholarAppCategory)
          : base?.category ?? 'Utilities',
        iconKey: typeof p.iconKey === 'string' && VALID_ICONS.has(p.iconKey)
          ? (p.iconKey as ScholarAppIconKey)
          : base?.iconKey ?? 'code',
        accent: typeof p.accent === 'string' && p.accent.startsWith('from-') ? p.accent.slice(0, 64) : base?.accent ?? APP_STORE_ACCENTS[0],
        tags,
        permissions: perms,
        source: isBuiltIn && base ? (typeof p.source === 'string' && p.source.trim() ? p.source.slice(0, 80_000) : base.source) : typeof p.source === 'string' ? p.source.slice(0, 80_000) : '',
        rating: typeof p.rating === 'number' && Number.isFinite(p.rating) ? Math.max(1, Math.min(5, Number(p.rating.toFixed(1)))) : base?.rating ?? 5.0,
        ratingCount: typeof p.ratingCount === 'number' && Number.isFinite(p.ratingCount) ? Math.max(0, Math.round(p.ratingCount)) : base?.ratingCount ?? 1,
        userRating: typeof p.userRating === 'number' && p.userRating >= 1 && p.userRating <= 5 ? Math.round(p.userRating) : undefined,
        builtIn: isBuiltIn,
        updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : base?.updatedAt ?? new Date().toISOString(),
      });
    }
  }
  // Ensure all built-in apps exist
  for (const [id, app] of builtInMap.entries()) {
    if (!result.has(id)) result.set(id, app);
  }
  return Array.from(result.values());
}

export function normalizeInstalledAppIds(raw: unknown, apps: ScholarAppPackage[]): string[] {
  const valid = new Set(apps.map((a) => a.id));
  if (!Array.isArray(raw)) return createDefaultInstalledAppIds().filter((id) => valid.has(id));
  return Array.from(new Set(raw.filter((id): id is string => typeof id === 'string' && valid.has(id))));
}

export function exportAppBundleJson(app: ScholarAppPackage): string {
  const bundle: ScholarAppBundle = {
    format: 'scholar-os-app-v1',
    app: {
      name: app.name,
      version: app.version,
      author: app.author,
      description: app.description,
      category: app.category,
      iconKey: app.iconKey,
      accent: app.accent,
      tags: app.tags,
      permissions: app.permissions,
      source: app.source,
    },
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseImportedApp(
  rawText: string,
  filename = 'imported.ss',
  defaultAuthor = 'Muhammad Aaliyan Adnan',
): { ok: true; draft: Omit<ScholarAppPackage, 'id' | 'rating' | 'ratingCount' | 'builtIn' | 'updatedAt'> } | { ok: false; error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: false, error: 'Imported file is empty.' };

  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<ScholarAppBundle> & Partial<ScholarAppBundle['app']>;
      const payload = parsed.format === 'scholar-os-app-v1' && parsed.app ? parsed.app : parsed;
      if (typeof payload.source !== 'string' || !payload.source.trim()) {
        return { ok: false, error: 'JSON bundle is missing ScholarScript "source".' };
      }
      const check = checkScholarScript(payload.source);
      if (!check.ok) {
        return { ok: false, error: `Syntax error on line ${check.error.line}: ${check.error.message}` };
      }
      return {
        ok: true,
        draft: {
          name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 60) : filename.replace(/\.[^.]+$/, ''),
          version: typeof payload.version === 'string' && payload.version.trim() ? payload.version.trim().slice(0, 20) : '1.0.0',
          author: typeof payload.author === 'string' && payload.author.trim() ? payload.author.trim().slice(0, 60) : defaultAuthor,
          description: typeof payload.description === 'string' ? payload.description.trim().slice(0, 280) : 'Imported ScholarScript app.',
          category: typeof payload.category === 'string' && VALID_CATEGORIES.has(payload.category)
            ? (payload.category as ScholarAppCategory)
            : 'Utilities',
          iconKey: typeof payload.iconKey === 'string' && VALID_ICONS.has(payload.iconKey)
            ? (payload.iconKey as ScholarAppIconKey)
            : 'code',
          accent: typeof payload.accent === 'string' && payload.accent.startsWith('from-') ? payload.accent : APP_STORE_ACCENTS[0],
          tags: Array.isArray(payload.tags) ? payload.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 8) : ['imported'],
          permissions: Array.isArray(payload.permissions)
            ? (payload.permissions.filter((x): x is SsPermission => typeof x === 'string' && VALID_PERMS.has(x)) as SsPermission[])
            : ['storage', 'canvas'],
          source: payload.source.slice(0, 80_000),
        },
      };
    } catch {
      return { ok: false, error: 'Invalid JSON app bundle.' };
    }
  }

  // Raw .ss script import
  const check = checkScholarScript(trimmed);
  if (!check.ok) {
    return { ok: false, error: `Syntax error on line ${check.error.line}: ${check.error.message}` };
  }
  const titleMatch = trimmed.match(/window\.title\(\s*["']([^"']{1,60})["']\s*\)/);
  const name = titleMatch?.[1] || filename.replace(/\.ss$/i, '').replace(/[_-]+/g, ' ').trim() || 'Imported App';
  return {
    ok: true,
    draft: {
      name: name.slice(0, 60),
      version: '1.0.0',
      author: defaultAuthor,
      description: 'Imported from a ScholarScript (.ss) source file.',
      category: 'Utilities',
      iconKey: 'code',
      accent: APP_STORE_ACCENTS[0],
      tags: ['scholarscript', 'imported'],
      permissions: ['storage', 'canvas', 'notes'],
      source: trimmed.slice(0, 80_000),
    },
  };
}
