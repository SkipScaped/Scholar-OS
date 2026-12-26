import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reviewFlashcardSM2,
  formatSignificantFigures,
  convertPhysicsUnit,
  calculateMoles,
  convertNumberBase,
  evaluateGate,
  mistakeToFlashcard,
  computeSubjectAnalytics,
  formatScholarNotation,
  type Flashcard,
  type MistakeEntry,
  type TestScore,
} from './scholarLogic';
import {
  aggregateDownloadProgress,
  computeDockBorderRadius,
  computeDockItemSize,
  extractJsonObject,
  formatChatForSeq2Seq,
  formatMegabytes,
  isLoopbackUrl,
  isValidModelSlug,
  LOCAL_HF_PRESETS,
  LOCAL_TEXT_PRESETS,
  LOCAL_VISION_PRESETS,
  migrateVisionModelId,
  resolveModelPreset,
} from './localModelHelpers';
import {
  applyMagneticDeclination,
  computeBackBearing,
  computeHydrationProgress,
  computeInitialBearing,
  computeSleepAverage,
  computeWellnessStreak,
  createEmptyDayLog,
  formatDMS,
  formatEstimateMemoryLabel,
  formatQuadrantBearing,
  formatThreeFigureBearing,
  getBreathingPhase,
  haversineDistanceKm,
  headingToCardinal,
  normalizeHeading,
} from './utilityAppHelpers';
import {
  hashPasscode,
  isSafeHttpUrl,
  sanitizeShortcutUrl,
  validatePasscodeInput,
  verifyPasscode,
} from './securityHelpers';
import {
  buildGoogleDocInsertRequests,
  buildGoogleDocReplaceRequests,
  buildGoogleDocUrl,
  extractGoogleDocPlainText,
} from './googleDocsHelpers';

test('SM-2 spaced repetition advances interval and resets on lapse', () => {
  const card: Flashcard = {
    id: '1',
    subject: 'Physics',
    topic: 'Kinematics',
    front: 'Define acceleration',
    back: 'Rate of change of velocity',
    intervalDays: 1,
    easeFactor: 250,
    reps: 0,
    dueAt: '2026-12-14',
  };
  const r1 = reviewFlashcardSM2(card, 4, '2026-12-14');
  assert.equal(r1.reps, 1);
  assert.equal(r1.intervalDays, 1);
  assert.equal(r1.dueAt, '2026-12-15');

  const r2 = reviewFlashcardSM2(r1, 5, '2026-12-15');
  assert.equal(r2.reps, 2);
  assert.equal(r2.intervalDays, 6);

  const lapsed = reviewFlashcardSM2(r2, 1, '2026-12-21');
  assert.equal(lapsed.reps, 0);
  assert.equal(lapsed.intervalDays, 1);
});

test('Physics unit converter and significant figures formatter work accurately', () => {
  assert.equal(formatSignificantFigures(9.80665, 3), '9.81');
  const speed = convertPhysicsUnit(72, 'km/h', 'm/s');
  assert.ok('result' in speed);
  assert.ok(Math.abs(speed.result - 20) < 0.001);

  const bad = convertPhysicsUnit(10, 'm/s', 'J');
  assert.ok('error' in bad);
});

test('Chemistry stoichiometry molar calculations cover mass, solution, and gas', () => {
  const byMass = calculateMoles({ massGrams: 18, molarMass: 18 });
  assert.ok('moles' in byMass);
  assert.equal(byMass.moles, 1);

  const bySol = calculateMoles({ concMolDm3: 0.5, volCm3: 250 });
  assert.ok('moles' in bySol);
  assert.equal(bySol.moles, 0.125);

  const byGas = calculateMoles({ gasVolDm3: 12 });
  assert.ok('moles' in byGas);
  assert.equal(byGas.moles, 0.5);
});

test('Computer Science base converter and logic gate evaluator produce valid outputs', () => {
  const conv = convertNumberBase('255', 10);
  assert.ok('hex' in conv);
  assert.equal(conv.binary8, '11111111');
  assert.equal(conv.hex, 'FF');

  assert.equal(evaluateGate('XOR', true, false), true);
  assert.equal(evaluateGate('XOR', true, true), false);
  assert.equal(evaluateGate('NAND', true, true), false);
});

test('Mistake log converts to flashcard and analytics compute projected grades', () => {
  const mistake: MistakeEntry = {
    id: 'm1',
    subject: 'Chemistry',
    topic: 'Qualitative Analysis',
    question: 'Test for sulfate ions',
    reason: 'Forgot dilute nitric acid before barium nitrate',
    fixRule: 'Always acidify with dilute HNO3 before adding Ba(NO3)2',
    marksLost: 2,
    resolved: false,
    createdAt: '2026-12-14',
  };
  const fc = mistakeToFlashcard(mistake, '2026-12-14');
  assert.ok(fc.front.includes('Qualitative Analysis'));
  assert.ok(fc.back.includes('Ba(NO3)2'));

  const scores: TestScore[] = [
    {
      id: 't1',
      subject: 'Mathematics',
      paper: 'Paper 2',
      topic: 'Vectors',
      score: 88,
      maxScore: 100,
      targetGrade: 'A*',
      takenOn: '2026-12-10',
    },
  ];
  const analytics = computeSubjectAnalytics(scores);
  const math = analytics.find((a) => a.subject === 'Mathematics');
  assert.equal(math?.averagePct, 88);
  assert.equal(math?.projectedGrade, 'A');
  assert.equal(formatScholarNotation('2H2 + O2 -> 2H2O'), '2H₂ + O₂ → 2H₂O');
});

import {
  computeTitrationPh,
  computePendulumPeriod,
  computeProjectileKinematics,
  computeSnellRefraction,
  computeIdealGasPressure,
  computeOhmsLaw,
} from './scholarLogic';

test('PhET simulation equations compute titration pH, pendulum, projectile, optics, gas, and Ohm law accurately', () => {
  const titrStart = computeTitrationPh({ baseAddedCm3: 0, acidVolCm3: 25, acidConc: 0.1, baseConc: 0.1 });
  assert.equal(titrStart.ph, 1);
  assert.equal(titrStart.equivalenceCm3, 25);

  const titrEq = computeTitrationPh({ baseAddedCm3: 25, acidVolCm3: 25, acidConc: 0.1, baseConc: 0.1 });
  assert.equal(titrEq.ph, 7);

  const period = computePendulumPeriod(1.0, 9.81);
  assert.ok(Math.abs(period - 2.006) < 0.01);

  const proj = computeProjectileKinematics(20, 45, 10);
  assert.ok(Math.abs(proj.range - 40) < 0.2);

  const snellTir = computeSnellRefraction(50, 1.5, 1.0);
  assert.equal(snellTir.totalInternalReflection, true);

  const gasPress = computeIdealGasPressure(300, 50);
  assert.equal(gasPress, 202.6);

  const ohm = computeOhmsLaw(12, 4, true);
  assert.equal(ohm.currentAmps, 3);
  assert.equal(ohm.powerWatts, 36);
});

import { evaluateMathExpression, sampleGraphPoints } from './scholarLogic';

test('Safe Desmos math evaluator parses implicit multiplication, trig, powers, and parameters', () => {
  const quad = evaluateMathExpression('y = 2x^2 - 3x + 1', { x: 2 });
  assert.ok('value' in quad);
  assert.equal(quad.value, 3);

  const trig = evaluateMathExpression('a * sin(x) + c', { a: 2, c: 1, x: Math.PI / 2 });
  assert.ok('value' in trig);
  assert.ok(Math.abs(trig.value - 3) < 0.0001);

  const bad = evaluateMathExpression('2x + (', { x: 1 });
  assert.ok('error' in bad);

  const pts = sampleGraphPoints('1/x', -1, 1, 10);
  assert.equal(pts.length, 11);
  assert.equal(pts[5].y, null); // division by zero at x=0 yields discontinuity null
});

import {
  parseYouTubeVideoId,
  normalizeBrowserInput,
  isDisallowedNetworkHost,
  formatFileSize,
} from './scholarLogic';

test('YouTube ID parser, Browser URL normalizer, SSRF guard, and file size formatter behave safely', () => {
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=1DFAy8MXkMA'), '1DFAy8MXkMA');
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/shorts/Xd515c8jqvY'), 'Xd515c8jqvY');
  assert.equal(parseYouTubeVideoId('https://youtu.be/7Cfq0ilw7ps'), '7Cfq0ilw7ps');
  assert.equal(parseYouTubeVideoId('not-a-valid-url'), null);

  assert.deepEqual(normalizeBrowserInput('physics 5054 waves'), { kind: 'search', query: 'physics 5054 waves' });
  assert.deepEqual(normalizeBrowserInput('en.wikipedia.org/wiki/Mole'), {
    kind: 'url',
    url: 'https://en.wikipedia.org/wiki/Mole',
  });

  assert.equal(isDisallowedNetworkHost('localhost'), true);
  assert.equal(isDisallowedNetworkHost('127.0.0.1'), true);
  assert.equal(isDisallowedNetworkHost('192.168.1.10'), true);
  assert.equal(isDisallowedNetworkHost('169.254.169.254'), true);
  assert.equal(isDisallowedNetworkHost('en.wikipedia.org'), false);

  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
});

test('Dock cosine magnification and roundness math match expected boundaries and monotonicity', () => {
  assert.equal(computeDockItemSize(0, 50, 70, 200), 70);
  assert.equal(computeDockItemSize(200, 50, 70, 200), 50);
  assert.equal(computeDockItemSize(350, 50, 70, 200), 50);
  assert.equal(computeDockItemSize(Infinity, 50, 70, 200), 50);
  assert.ok(Math.abs(computeDockItemSize(100, 50, 70, 200) - 60) < 0.001);
  assert.ok(Math.abs(computeDockItemSize(-100, 50, 70, 200) - 60) < 0.001);
  assert.ok(computeDockItemSize(40, 50, 70, 200) > computeDockItemSize(120, 50, 70, 200));

  assert.equal(computeDockBorderRadius(50, 0), 0);
  assert.equal(computeDockBorderRadius(50, 0.5), 12.5);
  assert.equal(computeDockBorderRadius(50, 1), 25);
  assert.equal(computeDockBorderRadius(50, 2), 25);
  assert.equal(computeDockBorderRadius(50, -0.5), 0);
});

test('Local model download aggregation, JSON extraction, loopback check, and preset resolution work safely', () => {
  const agg = aggregateDownloadProgress({
    'a.onnx': { loaded: 50, total: 100, done: false },
    'b.onnx': { loaded: 80, total: 100, done: true },
  });
  assert.equal(agg.loadedBytes, 150);
  assert.equal(agg.totalBytes, 200);
  assert.equal(agg.percent, 75);

  const unknown = aggregateDownloadProgress({
    'x': { loaded: 0, total: 0, done: true },
    'y': { loaded: 0, total: 0, done: false },
  });
  assert.equal(unknown.percent, 50);
  assert.equal(formatMegabytes(1024 * 1024 * 95), '95.0 MB');

  assert.deepEqual(extractJsonObject<{ ok: boolean }>('{"ok":true}'), { ok: true });
  assert.deepEqual(extractJsonObject<{ a: number }>('```json\n{"a": 42}\n```'), { a: 42 });
  assert.deepEqual(
    extractJsonObject<{ msg: string }>('Sure! Here is JSON: {"msg":"hi {there}"} hope it helps'),
    { msg: 'hi {there}' },
  );
  assert.equal(extractJsonObject('no json here'), null);

  assert.equal(isLoopbackUrl('http://localhost:8008'), true);
  assert.equal(isLoopbackUrl('http://127.0.0.1:8008/health'), true);
  assert.equal(isLoopbackUrl('http://[::1]:8008'), true);
  assert.equal(isLoopbackUrl('https://example.com'), false);
  assert.equal(isLoopbackUrl('not-a-url'), false);

  const known = resolveModelPreset(LOCAL_HF_PRESETS[0].id);
  assert.equal(known.task, 'text2text-generation');
  const qwen = resolveModelPreset('onnx-community/Qwen2.5-0.5B-Instruct');
  assert.equal(qwen.task, 'text-generation');
  assert.equal(qwen.wasmDtype, 'q4');
  assert.equal(qwen.chatRecommended, true);
  assert.equal(resolveModelPreset('ONNX-COMMUNITY/QWEN2.5-0.5B-INSTRUCT').id, 'onnx-community/Qwen2.5-0.5B-Instruct');
  const customT5 = resolveModelPreset('someone/my-flan-t5-small');
  assert.equal(customT5.task, 'text2text-generation');
  const customCausal = resolveModelPreset('someone/my-tiny-llama');
  assert.equal(customCausal.task, 'text-generation');

  assert.equal(formatChatForSeq2Seq([{ role: 'user', content: 'Define inertia.' }]), 'Define inertia.');
  const multi = formatChatForSeq2Seq([
    { role: 'system', content: 'ignored' },
    { role: 'user', content: 'What is F?' },
    { role: 'assistant', content: 'Force.' },
    { role: 'user', content: 'Unit?' },
  ]);
  assert.equal(multi, 'Student: What is F?\nTutor: Force.\nStudent: Unit?\nTutor:');
});

test('Security helpers validate passcodes, hash/verify with PBKDF2 salt, and reject unsafe shortcut URLs', async () => {
  assert.equal(validatePasscodeInput('123').valid, false);
  assert.equal(validatePasscodeInput('1234', '5678').valid, false);
  assert.equal(validatePasscodeInput('1234', '1234').valid, true);

  const hashedA = await hashPasscode('scholar2026');
  const hashedB = await hashPasscode('scholar2026');
  assert.notEqual(hashedA.salt, hashedB.salt);
  assert.notEqual(hashedA.hash, hashedB.hash);
  assert.equal(await verifyPasscode('scholar2026', hashedA.hash, hashedA.salt), true);
  assert.equal(await verifyPasscode('wrongpass', hashedA.hash, hashedA.salt), false);

  assert.equal(isSafeHttpUrl('https://docs.google.com/document/d/abc/edit'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>'), false);

  assert.equal(sanitizeShortcutUrl('phet.colorado.edu'), 'https://phet.colorado.edu/');
  assert.equal(sanitizeShortcutUrl('javascript:void(0)'), null);
  assert.equal(sanitizeShortcutUrl('data:text/plain,hi'), null);
  assert.equal(sanitizeShortcutUrl('not a url with spaces'), null);
});

test('Google Docs helpers extract headings, paragraphs, tables, and build safe batchUpdate payloads', () => {
  const extracted = extractGoogleDocPlainText({
    documentId: 'doc-123',
    title: '  Physics 5054 Waves  ',
    body: {
      content: [
        { endIndex: 1 },
        {
          startIndex: 1,
          endIndex: 12,
          paragraph: {
            paragraphStyle: { namedStyleType: 'HEADING_1' },
            elements: [{ textRun: { content: 'Wave Speed\n' } }],
          },
        },
        {
          startIndex: 12,
          endIndex: 28,
          paragraph: {
            elements: [{ textRun: { content: 'v = f × lambda\n' } }],
          },
        },
        {
          startIndex: 28,
          endIndex: 50,
          table: {
            tableRows: [
              {
                tableCells: [
                  { content: [{ paragraph: { elements: [{ textRun: { content: 'v\n' } }] } }] },
                  { content: [{ paragraph: { elements: [{ textRun: { content: 'm/s\n' } }] } }] },
                ],
              },
            ],
          },
        },
      ],
    },
  });

  assert.equal(extracted.title, 'Physics 5054 Waves');
  assert.equal(extracted.endIndex, 50);
  assert.ok(extracted.text.includes('# Wave Speed'));
  assert.ok(extracted.text.includes('v = f × lambda'));
  assert.ok(extracted.text.includes('| v | m/s |'));

  assert.deepEqual(buildGoogleDocInsertRequests('Hello\r\nWorld'), [
    { insertText: { location: { index: 1 }, text: 'Hello\nWorld' } },
  ]);

  // Empty doc (endIndex <= 2) must NOT emit deleteContentRange
  assert.equal(buildGoogleDocReplaceRequests(2, 'Fresh').length, 1);
  // Populated doc deletes 1..endIndex-1 (preserving trailing newline) then inserts
  const replaceReqs = buildGoogleDocReplaceRequests(50, 'Updated');
  assert.deepEqual(replaceReqs, [
    { deleteContentRange: { range: { startIndex: 1, endIndex: 49 } } },
    { insertText: { location: { index: 1 }, text: 'Updated' } },
  ]);

  assert.equal(buildGoogleDocUrl('doc/123'), 'https://docs.google.com/document/d/doc%2F123/edit');
});

test('Vision presets, custom model slug validator, and memory label formatting work safely', () => {
  assert.ok(LOCAL_TEXT_PRESETS.length >= 10);
  assert.ok(LOCAL_VISION_PRESETS.length >= 3);

  const florFt = resolveModelPreset('onnx-community/Florence-2-base-ft');
  assert.equal(florFt.modality, 'vision');
  assert.equal(florFt.architecture, 'florence2');
  assert.equal(florFt.visionRecommended, true);

  const florLarge = resolveModelPreset('onnx-community/Florence-2-large-ft');
  assert.equal(florLarge.modality, 'vision');
  assert.equal(florLarge.architecture, 'florence2');

  const llama3b = resolveModelPreset('onnx-community/Llama-3.2-3B-Instruct-ONNX');
  assert.equal(llama3b.modality, 'text');
  assert.equal(llama3b.architecture, 'causal');

  const phi35 = resolveModelPreset('onnx-community/Phi-3.5-mini-instruct-onnx-web');
  assert.equal(phi35.wasmDtype, 'q4f16');
  assert.equal(phi35.webgpuDtype, 'q4f16');

  const florBase = resolveModelPreset('onnx-community/Florence-2-base');
  assert.equal(florBase.modality, 'vision');
  assert.equal(florBase.architecture, 'florence2');

  assert.equal(resolveModelPreset('org/custom-florence-2-large').architecture, 'florence2');
  assert.equal(resolveModelPreset('org/my-vlm-2b').architecture, 'smolvlm');

  assert.equal(migrateVisionModelId('onnx-community/SmolVLM-500M-Instruct'), 'onnx-community/Florence-2-base-ft');
  assert.equal(migrateVisionModelId('onnx-community/smolvlm-256m-instruct'), 'onnx-community/Florence-2-base-ft');
  assert.equal(
    migrateVisionModelId('onnx-community/SmolVLM2-500M-Video-Instruct-ONNX'),
    'onnx-community/Florence-2-base-ft',
  );
  assert.equal(migrateVisionModelId('onnx-community/SmolVLM-Future-ONNX'), 'onnx-community/Florence-2-base-ft');
  assert.equal(migrateVisionModelId(''), 'onnx-community/Florence-2-base-ft');
  assert.equal(migrateVisionModelId('onnx-community/Florence-2-base'), 'onnx-community/Florence-2-base');

  assert.equal(isValidModelSlug('google/gemini-2.5-flash'), true);
  assert.equal(isValidModelSlug('qwen/qwen2.5-vl-72b-instruct:free'), true);
  assert.equal(isValidModelSlug('gpt-4o-mini'), true);
  assert.equal(isValidModelSlug('../etc/passwd'), false);
  assert.equal(isValidModelSlug('/leading-slash'), false);
  assert.equal(isValidModelSlug('has spaces'), false);
  assert.equal(isValidModelSlug('a'), false);

  assert.equal(
    formatEstimateMemoryLabel(412.6, { usageMb: 128.4, quotaMb: 4096 }),
    '~413 MB RAM · 128 MB cached',
  );
  assert.equal(formatEstimateMemoryLabel(null, { usageMb: 12.3, quotaMb: 1000 }), '12.3 MB cached');
});

test('Compass bearing, declination, DMS, and Haversine helpers compute accurate values', () => {
  assert.equal(normalizeHeading(-10), 350);
  assert.equal(normalizeHeading(370), 10);
  assert.equal(headingToCardinal(45, 8), 'NE');
  assert.equal(headingToCardinal(22.5, 16), 'NNE');
  assert.equal(formatThreeFigureBearing(5), '005°');
  assert.equal(formatThreeFigureBearing(359.8), '000°');
  assert.equal(formatQuadrantBearing(0), 'Due N');
  assert.equal(formatQuadrantBearing(45), 'N 45° E');
  assert.equal(formatQuadrantBearing(210), 'S 30° W');
  assert.equal(formatQuadrantBearing(315), 'N 45° W');
  assert.equal(computeBackBearing(45), 225);
  assert.equal(computeBackBearing(300), 120);
  assert.equal(applyMagneticDeclination(355, 10), 5);
  assert.equal(applyMagneticDeclination(5, -10), 355);
  assert.equal(formatDMS(51.5074, 'lat'), '51° 30′ 27″ N');
  assert.equal(formatDMS(-0.1278, 'lng'), '0° 07′ 40″ W');

  // Equator 1 degree longitude ≈ 111.195 km, bearing due East (090°)
  const dist = haversineDistanceKm(0, 0, 0, 1);
  assert.ok(Math.abs(dist - 111.195) < 0.2);
  const brg = computeInitialBearing(0, 0, 0, 1);
  assert.ok(Math.abs(brg - 90) < 0.01);
});

test('Health wellness hydration, sleep average, streak, and breathing phases work accurately', () => {
  assert.deepEqual(computeHydrationProgress(1000, 2000), { percent: 50, remainingMl: 1000, met: false });
  assert.deepEqual(computeHydrationProgress(2500, 2000), { percent: 100, remainingMl: 0, met: true });

  const today = '2026-12-17';
  const logs = {
    '2026-12-15': { ...createEmptyDayLog('2026-12-15'), sleepHours: 7, waterMl: 1200 },
    '2026-12-16': { ...createEmptyDayLog('2026-12-16'), sleepHours: 8, waterMl: 1500 },
    '2026-12-17': { ...createEmptyDayLog('2026-12-17'), sleepHours: 0, waterMl: 0 },
  };
  assert.equal(computeSleepAverage(logs, today, 7), 7.5);
  // Streak skips empty today and counts 16th & 15th
  assert.equal(computeWellnessStreak(logs, today, 2000), 2);

  logs['2026-12-17'].eyeBreaks = 1;
  assert.equal(computeWellnessStreak(logs, today, 2000), 3);

  assert.equal(getBreathingPhase('4-7-8', 1).label, 'Inhale');
  assert.equal(getBreathingPhase('4-7-8', 5).label, 'Hold');
  assert.equal(getBreathingPhase('4-7-8', 12).label, 'Exhale');
  assert.equal(getBreathingPhase('box', 13).label, 'Rest');
});
