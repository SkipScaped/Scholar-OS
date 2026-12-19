import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectAuthProvider,
  detectUiAuthProvider,
} from './authHelpers';
import {
  estimateReadingMinutes,
  getDisplayHostname,
  getEngineStatus,
  getFaviconUrl,
  groupHistoryByDate,
  rankOmniboxCandidates,
  recordHistoryVisit,
  stripTrackingParams,
} from './browserEngine';

test('browserEngine: stripTrackingParams removes known trackers and preserves functional params', () => {
  const cleaned = stripTrackingParams(
    'https://arxiv.org/abs/2401.12345?utm_source=twitter&utm_campaign=fall&v=2&fbclid=abc123&gclid=xyz',
  );
  assert.equal(cleaned.url, 'https://arxiv.org/abs/2401.12345?v=2');
  assert.equal(cleaned.strippedCount, 4);
  assert.deepEqual(cleaned.strippedParams, ['utm_source', 'utm_campaign', 'fbclid', 'gclid']);

  // Internal scholar:// URLs pass untouched
  const home = stripTrackingParams('scholar://home');
  assert.equal(home.url, 'scholar://home');
  assert.equal(home.strippedCount, 0);
});

test('browserEngine: hostname & favicon helpers handle valid and internal URLs', () => {
  assert.equal(getDisplayHostname('https://www.wikipedia.org/wiki/Rust'), 'wikipedia.org');
  assert.equal(getFaviconUrl('scholar://home'), null);
  assert.match(getFaviconUrl('https://arxiv.org') ?? '', /favicons\?sz=32&domain=arxiv\.org/);
});

test('browserEngine: recordHistoryVisit deduplicates URLs and increments visit counts', () => {
  const t1 = '2026-12-18T10:00:00.000Z';
  const t2 = '2026-12-18T12:00:00.000Z';
  const h1 = recordHistoryVisit([], { url: 'https://arxiv.org/', title: 'arXiv', mode: 'web' }, t1);
  assert.equal(h1.length, 1);
  assert.equal(h1[0].visits, 1);

  const h2 = recordHistoryVisit(
    h1,
    { url: 'https://en.wikipedia.org/wiki/Optics', title: 'Optics', mode: 'reader' },
    t1,
  );
  const h3 = recordHistoryVisit(h2, { url: 'https://arxiv.org/', title: 'arXiv e-Print archive', mode: 'web' }, t2);
  assert.equal(h3.length, 2);
  assert.equal(h3[0].url, 'https://arxiv.org/');
  assert.equal(h3[0].visits, 2);
  assert.equal(h3[0].title, 'arXiv e-Print archive');
});

test('browserEngine: groupHistoryByDate groups entries and filters by search query', () => {
  const now = new Date('2026-12-18T18:00:00.000Z').getTime();
  const entries = [
    { id: '1', url: 'https://a.com', title: 'Quantum Today', visitedAt: '2026-12-18T15:00:00.000Z', visits: 1, mode: 'web' as const },
    { id: '2', url: 'https://b.com', title: 'Optics Yesterday', visitedAt: '2026-12-17T15:00:00.000Z', visits: 1, mode: 'web' as const },
    { id: '3', url: 'https://c.com', title: 'Earlier Paper', visitedAt: '2026-11-01T15:00:00.000Z', visits: 1, mode: 'web' as const },
  ];
  const all = groupHistoryByDate(entries, '', now);
  assert.deepEqual(all.map((g) => g.label), ['Today', 'Yesterday', 'Earlier']);

  const filtered = groupHistoryByDate(entries, 'quantum', now);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].items[0].id, '1');
});

test('browserEngine: rankOmniboxCandidates prioritizes exact/prefix matches and reports honest engine mode', () => {
  const ranked = rankOmniboxCandidates('wiki', [
    { id: '1', title: 'Khan Academy', url: 'https://khanacademy.org', kind: 'bookmark', visits: 10 },
    { id: '2', title: 'Wikipedia', url: 'https://en.wikipedia.org', kind: 'bookmark', visits: 5 },
    { id: '3', title: 'Wiki Physics Notes', url: 'https://notes.example/wiki', kind: 'history', visits: 1 },
  ]);
  assert.equal(ranked[0].title, 'Wikipedia');
  assert.equal(ranked.some((r) => r.title === 'Khan Academy'), false);

  assert.equal(getEngineStatus().mode, 'rust-ready-ts');
  assert.equal(estimateReadingMinutes('word '.repeat(440)), 2);
});

test('authHelpers: Microsoft provider maps safely to UI label while preserving Firestore enum', () => {
  const msUser = { providerData: [{ providerId: 'microsoft.com' }] };
  assert.equal(detectUiAuthProvider(msUser), 'microsoft.com');
  assert.equal(detectAuthProvider(msUser), 'other');
});
