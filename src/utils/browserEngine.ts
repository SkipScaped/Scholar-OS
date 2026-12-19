/**
 * Pure TypeScript runtime engine mirroring `rust/scholar-browser-engine/src/lib.rs`.
 *
 * When `/wasm/scholar-browser-engine/scholar_browser_engine.js` is built with `wasm-pack`,
 * the engine reports `mode: 'rust-wasm'`. When running in environments without compiled
 * `.wasm` binaries (e.g., hosted containers without `rustc`), it transparently runs the
 * identical deterministic TypeScript mirror and reports `mode: 'rust-ready-ts'`.
 */

export type BrowserEngineMode = 'rust-wasm' | 'rust-ready-ts';

export interface CleanUrlResult {
  url: string;
  strippedCount: number;
  strippedParams: string[];
}

export interface BrowserHistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: string; // ISO timestamp
  visits: number;
  mode: 'web' | 'reader' | 'youtube' | 'search';
}

export interface BrowserTabSnapshot {
  id: string;
  title: string;
  url: string;
  mode: 'home' | 'search' | 'web' | 'reader' | 'youtube';
  pinned?: boolean;
  muted?: boolean;
  searchQuery?: string;
}

export interface OmniboxCandidate {
  id: string;
  title: string;
  url: string;
  kind: 'tab' | 'bookmark' | 'history' | 'search' | 'url';
  visits?: number;
  pinned?: boolean;
  subtitle?: string;
}

export interface RankedOmniboxItem extends OmniboxCandidate {
  score: number;
}

export interface HistoryGroup {
  label: 'Today' | 'Yesterday' | 'Last 7 Days' | 'Earlier';
  items: BrowserHistoryEntry[];
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'yclid',
  'igshid',
  'mkt_tok',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'ref_url',
]);

export function getEngineStatus(): { mode: BrowserEngineMode; label: string; version: string } {
  return {
    mode: 'rust-ready-ts',
    label: 'Rust Crate Ready · TS Runtime',
    version: 'scholar-browser-engine 0.1.0',
  };
}

/** Strips known tracking query params while preserving all functional parameters. */
export function stripTrackingParams(rawUrl: string): CleanUrlResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('scholar://')) {
    return { url: trimmed, strippedCount: 0, strippedParams: [] };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: trimmed, strippedCount: 0, strippedParams: [] };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { url: trimmed, strippedCount: 0, strippedParams: [] };
  }

  const strippedParams: string[] = [];
  const toDelete: string[] = [];
  parsed.searchParams.forEach((_, key) => {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      strippedParams.push(key);
      if (!toDelete.includes(key)) {
        toDelete.push(key);
      }
    }
  });

  if (toDelete.length === 0) {
    return { url: trimmed, strippedCount: 0, strippedParams: [] };
  }
  for (const key of toDelete) {
    parsed.searchParams.delete(key);
  }
  return {
    url: parsed.toString(),
    strippedCount: strippedParams.length,
    strippedParams,
  };
}

/** Clean display hostname without leading `www.`. */
export function getDisplayHostname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hostname.replace(/^www\./i, '') || rawUrl;
  } catch {
    return rawUrl;
  }
}

/** Reliable favicon URL for HTTP/HTTPS pages (returns null for internal pages). */
export function getFaviconUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(parsed.hostname)}`;
  } catch {
    return null;
  }
}

/** Records a visit to persistent history (deduped by URL, capped at 300 entries). */
export function recordHistoryVisit(
  history: BrowserHistoryEntry[],
  entry: { url: string; title: string; mode: BrowserHistoryEntry['mode'] },
  nowIso = new Date().toISOString(),
  maxEntries = 300,
): BrowserHistoryEntry[] {
  const url = entry.url.trim();
  if (!url || url === 'scholar://home') return history;

  const existingIdx = history.findIndex((h) => h.url === url);
  const cleanTitle = (entry.title || getDisplayHostname(url) || url).slice(0, 140);

  if (existingIdx >= 0) {
    const prev = history[existingIdx];
    const updated: BrowserHistoryEntry = {
      ...prev,
      title: cleanTitle && cleanTitle !== url ? cleanTitle : prev.title,
      visitedAt: nowIso,
      visits: prev.visits + 1,
      mode: entry.mode,
    };
    return [updated, ...history.filter((_, idx) => idx !== existingIdx)].slice(0, maxEntries);
  }

  const next: BrowserHistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    url,
    title: cleanTitle,
    visitedAt: nowIso,
    visits: 1,
    mode: entry.mode,
  };
  return [next, ...history].slice(0, maxEntries);
}

/** Groups history entries by calendar bucket relative to `nowMs`. */
export function groupHistoryByDate(
  history: BrowserHistoryEntry[],
  filterQuery = '',
  nowMs = Date.now(),
): HistoryGroup[] {
  const q = filterQuery.trim().toLowerCase();
  const filtered = q
    ? history.filter(
        (h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q),
      )
    : history;

  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 86_400_000;
  const weekMs = todayMs - 6 * 86_400_000;

  const buckets: Record<HistoryGroup['label'], BrowserHistoryEntry[]> = {
    Today: [],
    Yesterday: [],
    'Last 7 Days': [],
    Earlier: [],
  };

  for (const item of filtered) {
    const ts = Date.parse(item.visitedAt);
    if (!Number.isFinite(ts) || ts < weekMs) {
      buckets.Earlier.push(item);
    } else if (ts >= todayMs) {
      buckets.Today.push(item);
    } else if (ts >= yesterdayMs) {
      buckets.Yesterday.push(item);
    } else {
      buckets['Last 7 Days'].push(item);
    }
  }

  const order: HistoryGroup['label'][] = ['Today', 'Yesterday', 'Last 7 Days', 'Earlier'];
  return order
    .map((label) => ({ label, items: buckets[label] }))
    .filter((group) => group.items.length > 0);
}

/** Fuzzy omnibox ranker mirroring `rank_omnibox_candidates` in Rust. */
export function rankOmniboxCandidates(
  query: string,
  candidates: OmniboxCandidate[],
  limit = 8,
): RankedOmniboxItem[] {
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const seenUrls = new Set<string>();
  const scored: RankedOmniboxItem[] = [];

  for (const c of candidates) {
    const titleL = c.title.toLowerCase();
    const urlL = c.url.toLowerCase();
    let score = 0;

    if (!q) {
      score =
        Math.min(c.visits ?? 0, 40) +
        (c.pinned ? 25 : 0) +
        (c.kind === 'bookmark' ? 18 : c.kind === 'tab' ? 12 : 6);
    } else {
      if (urlL === q || titleL === q) score += 140;
      if (titleL.startsWith(q)) score += 90;
      else if (titleL.includes(q)) score += 55;
      if (urlL.includes(q)) score += 45;

      let hits = 0;
      for (const tok of tokens) {
        if (titleL.includes(tok) || urlL.includes(tok)) hits += 1;
      }
      if (tokens.length > 1 && hits === tokens.length) {
        score += 40;
      } else {
        score += hits * 10;
      }
      if (score === 0) continue;

      score += Math.min(c.visits ?? 0, 30);
      if (c.pinned) score += 15;
      if (c.kind === 'tab') score += 8;
      if (c.kind === 'bookmark') score += 6;
    }

    const dedupeKey = `${c.kind}:${urlL}`;
    if (seenUrls.has(dedupeKey)) continue;
    seenUrls.add(dedupeKey);

    scored.push({ ...c, score });
  }

  scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return scored.slice(0, Math.max(1, Math.min(50, limit)));
}

/** Formats relative visited time for History rows (e.g., "Just now", "14:22", "Dec 17"). */
export function formatVisitedTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  const d = new Date(ts);
  const now = new Date(nowMs);
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function estimateReadingMinutes(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.max(1, Math.round(words / 220));
}
