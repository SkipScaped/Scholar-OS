import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_5X7,
  hashStr,
  layoutGlyphLines,
  makeRng,
  SERVICE_BITMAPS,
} from '../components/landing/glyphs';
import {
  BOARD_REGIONS,
  CORE_PILLARS,
  FAQS,
  HERO_CYCLE,
  LOCAL_AI_MODELS,
  PATREON_INCLUDED,
} from '../components/landing/landingData';

test('landing glyphs: deterministic PRNG, glyph layout, and 15x15 service bitmaps', () => {
  assert.equal(hashStr('scholar-os'), hashStr('scholar-os'));
  assert.notEqual(hashStr('scholar-os'), hashStr('all-boards'));

  const rngA = makeRng(42);
  const rngB = makeRng(42);
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());

  assert.ok(FONT_5X7['S']);
  const layout = layoutGlyphLines(['SCHOLAR', 'OS'], 2);
  assert.ok(layout.cells.length > 20);
  assert.ok(layout.cols > 0 && layout.rows > 0);

  for (const [id, rows] of Object.entries(SERVICE_BITMAPS)) {
    assert.equal(rows.length, 15, `${id} should have 15 rows`);
    for (const row of rows) {
      assert.equal(row.length, 15, `${id} rows should be 15 chars wide`);
    }
  }
});

test('landingData: Patreon-only, all-boards, zero template/Stripe leftovers, and accurate model IDs', () => {
  const serialized = JSON.stringify({
    HERO_CYCLE,
    CORE_PILLARS,
    LOCAL_AI_MODELS,
    BOARD_REGIONS,
    PATREON_INCLUDED,
    FAQS,
  });
  assert.ok(!/trelvynq/i.test(serialized));
  assert.ok(!/stripe/i.test(serialized));
  assert.ok(!/launch scholar os/i.test(serialized));
  assert.ok(serialized.includes('onnx-community/SmolVLM-500M-Instruct'));
  assert.ok(serialized.includes('Muhammad Aaliyan Adnan'));
});
