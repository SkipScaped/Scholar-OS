import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEquityDealModel,
  computeInvestorUnitEconomics,
  EQUITY_TIERS,
  formatUsdCompact,
  PITCH_SLIDES,
  PITCH_TOTAL_DURATION_MS,
  RUST_OS_ROADMAP_PHASES,
  USE_OF_FUNDS,
} from '../components/landing/pitchDeckData';

test('pitchDeckData: slides are ordered, unique, and have positive durations', () => {
  assert.equal(PITCH_SLIDES.length, 10);
  const ids = new Set(PITCH_SLIDES.map((s) => s.id));
  assert.equal(ids.size, 10);
  assert.ok(ids.has('equity'));
  assert.ok(PITCH_TOTAL_DURATION_MS >= 60_000);
  for (const slide of PITCH_SLIDES) {
    assert.ok(slide.headline.trim().length > 8);
    assert.ok(slide.voiceover.trim().length > 15);
    assert.ok(slide.durationMs >= 5000);
  }
});

test('pitchDeckData: use of funds sums exactly to 100% and roadmap has 4 Rust OS phases', () => {
  const totalPct = USE_OF_FUNDS.reduce((sum, item) => sum + item.pct, 0);
  assert.equal(totalPct, 100);
  assert.equal(RUST_OS_ROADMAP_PHASES.length, 4);
  assert.ok(RUST_OS_ROADMAP_PHASES[0].stack.includes('Tauri'));
  assert.ok(RUST_OS_ROADMAP_PHASES[2].stack.includes('Wayland'));
});

test('pitchDeckData: unit economics computes MRR, ARR, and gross profit accurately', () => {
  const res = computeInvestorUnitEconomics({
    activeStudents: 5000,
    grossMarginPct: 85,
    schoolContracts: 4,
    seatsPerSchool: 250,
    schoolPricePerSeatUsd: 3,
  });
  assert.equal(res.studentMrr, 25000);
  assert.equal(res.schoolMrr, 3000);
  assert.equal(res.totalMrr, 28000);
  assert.equal(res.totalArr, 336000);
  assert.equal(res.monthlyProfit, 23800);
  assert.equal(res.annualProfit, 285600);
  assert.equal(res.monthlyInfraAndFees, 4200);

  assert.equal(formatUsdCompact(28000), '$28.0k');
  assert.equal(formatUsdCompact(1_250_000), '$1.25M');
  assert.equal(formatUsdCompact(500), '$500');
});

test('pitchDeckData: equity cap table sums to 100% and computes MOIC & ticket stake', () => {
  assert.equal(EQUITY_TIERS.length, 3);
  const deal = computeEquityDealModel({
    raiseAmountUsd: 250_000,
    preMoneyValuationUsd: 2_250_000,
    optionPoolPct: 10,
    exitMultiple: 5,
    checkSizeUsd: 100_000,
  });
  assert.equal(deal.postMoneyValuationUsd, 2_500_000);
  assert.equal(deal.investorEquityPct, 10);
  assert.equal(deal.optionPoolPct, 10);
  assert.equal(deal.founderEquityPct, 80);
  assert.equal(deal.founderEquityPct + deal.investorEquityPct + deal.optionPoolPct, 100);
  assert.equal(deal.checkEquityPct, 4);
  assert.equal(deal.exitValuationUsd, 12_500_000);
  assert.equal(deal.impliedCheckExitUsd, 500_000);
  assert.equal(deal.impliedMoic, 5);
});
