import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkQuanta,
  createStarterQuanta,
  QUANTA_STARTER_TEMPLATES,
  runQuanta,
} from './quantaLang';
import {
  ADAPTIVE_AGENT_OPTIONS,
  classifyDeviceTier,
  computeSafeThreadCount,
  getRecommendedAgent,
  resolveAgentBackend,
  type DeviceHardwareSpecs,
} from './deviceSpecs';

test('Quanta: bind is immutable while mut allows reassignment', () => {
  const immutable = runQuanta('bind x = 10\nx = 20');
  assert.equal(immutable.ok, false);
  assert.ok(immutable.error?.message);

  const mutable = runQuanta('mut x = 10\nx = x + 5\nemit(x)');
  assert.equal(mutable.ok, true, mutable.error?.message);
  assert.deepEqual(mutable.output, ['15']);
});

test('Quanta: physical units arithmetic, pipelines, and ranges', () => {
  const res = runQuanta(`
bind d = 10 @ m
bind t = 2 @ s
bind v = d / t
emit(v)
bind excl = 1..5 |> sum()
bind incl = 1..=5 |> sum()
bind piped = 1..=6 |> filter(n -> n % 2 == 0) |> map(n -> n * n) |> sum()
emit(excl)
emit(incl)
emit(piped)
`);
  assert.equal(res.ok, true, res.error?.message);
  assert.ok(res.output[0].includes('5'), `expected speed 5, got ${res.output[0]}`);
  assert.ok(res.output[0].includes('m/s'), `expected m/s unit, got ${res.output[0]}`);
  assert.equal(res.output[1], '10');
  assert.equal(res.output[2], '15');
  assert.equal(res.output[3], '56');
});

test('Quanta: functions, lambdas, when/else, and match guards', () => {
  const res = runQuanta(`
fn double(n) => n * 2
bind triple = x -> x * 3
fn classify(v) => match v {
  >= 90 -> "high"
  50..=89 -> "mid"
  _ -> "low"
}
mut label = "no"
when double(4) == 8 {
  label = "yes"
} else {
  label = "no"
}
emit(double(5), triple(4), label, classify(92), classify(70), classify(12))
`);
  assert.equal(res.ok, true, res.error?.message);
  assert.equal(res.output[0], '10 12 yes high mid low');
});

test('Quanta: deriv, integrate, solve, and plot output', () => {
  const res = runQuanta(`
fn sq(x) => x ^ 2 - 4
bind d = deriv(sq, 3)
bind a = integrate(x -> sin(x), 0, PI, 200)
bind r = solve(sq, 1.5)
emit(round(d, 3))
emit(round(a, 4))
emit(round(r, 4))
plot(sq, "Parabola", -3, 3)
`);
  assert.equal(res.ok, true, res.error?.message);
  assert.ok(Math.abs(Number(res.output[0]) - 6) < 0.01);
  assert.ok(Math.abs(Number(res.output[1]) - 2) < 0.01);
  assert.ok(Math.abs(Number(res.output[2]) - 2) < 0.01);
  assert.equal(res.plots.length, 1);
  assert.equal(res.plots[0].title, 'Parabola');
  assert.ok(res.plots[0].points.length > 10);
});

test('Quanta: enforces step budget on infinite loops and blocks prototype pollution', () => {
  const inf = runQuanta('mut i = 0\nrepeat while i >= 0 {\n  i = i + 1\n}', 500);
  assert.equal(inf.ok, false);
  assert.ok(inf.error?.message);

  const proto = runQuanta('bind obj = { a: 1 }\nemit(obj.__proto__)');
  if (proto.ok) {
    assert.ok(!proto.output.join('').includes('[object Object]') || proto.output.join('') === 'null');
  }

  const badCheck = checkQuanta('fn broken( {');
  assert.equal(badCheck.ok, false);
  assert.ok(badCheck.error?.message);

  const goodCheck = checkQuanta('bind x = 42\nemit(x)');
  assert.equal(goodCheck.ok, true);
  assert.equal(goodCheck.statements, 2);
});

test('Quanta: all starter templates and createStarterQuanta execute cleanly', () => {
  assert.ok(QUANTA_STARTER_TEMPLATES.length >= 4);
  for (const tpl of QUANTA_STARTER_TEMPLATES) {
    const chk = checkQuanta(tpl.code);
    assert.equal(chk.ok, true, `${tpl.filename} syntax error: ${chk.error?.message}`);
    const res = runQuanta(tpl.code);
    assert.equal(res.ok, true, `${tpl.filename} runtime error: ${res.error?.message}`);
    assert.ok(res.output.length > 0, `${tpl.filename} should emit output`);
  }
  const starter = runQuanta(createStarterQuanta('demo'));
  assert.equal(starter.ok, true, starter.error?.message);
  assert.ok(starter.output.join('\n').includes('385'));
});

test('deviceSpecs: classifies device tiers accurately', () => {
  assert.equal(
    classifyDeviceTier({ ramGb: 2, cpuCores: 2, hasWebGpu: false, gpuMaxBufferMb: null, isMobile: true }),
    'lite',
  );
  assert.equal(
    classifyDeviceTier({ ramGb: 4, cpuCores: 4, hasWebGpu: false, gpuMaxBufferMb: null, isMobile: false }),
    'balanced',
  );
  assert.equal(
    classifyDeviceTier({ ramGb: 8, cpuCores: 8, hasWebGpu: true, gpuMaxBufferMb: 512, isMobile: false }),
    'performance',
  );
  assert.equal(
    classifyDeviceTier({ ramGb: 16, cpuCores: 12, hasWebGpu: true, gpuMaxBufferMb: 2048, isMobile: false }),
    'workstation',
  );
  // Mobile with WebGPU still caps below desktop performance tier
  assert.equal(
    classifyDeviceTier({ ramGb: 8, cpuCores: 8, hasWebGpu: true, gpuMaxBufferMb: 1024, isMobile: true }),
    'balanced',
  );
});

test('deviceSpecs: computeSafeThreadCount leaves cores free for UI responsiveness', () => {
  assert.equal(computeSafeThreadCount(8, false, 'workstation'), 1);
  assert.equal(computeSafeThreadCount(2, true, 'lite'), 1);
  assert.equal(computeSafeThreadCount(4, true, 'balanced'), 3);
  assert.equal(computeSafeThreadCount(8, true, 'performance'), 4);
  assert.equal(computeSafeThreadCount(12, true, 'workstation'), 6);
  assert.equal(computeSafeThreadCount(6, true, 'performance'), 4);
});

test('deviceSpecs: recommends and resolves matching backend for each tier', () => {
  assert.ok(ADAPTIVE_AGENT_OPTIONS.length >= 11);
  assert.ok(ADAPTIVE_AGENT_OPTIONS.some((a) => a.id === 'agent-llama-3b'));
  assert.ok(ADAPTIVE_AGENT_OPTIONS.some((a) => a.id === 'agent-coder-3b'));
  assert.ok(ADAPTIVE_AGENT_OPTIONS.some((a) => a.id === 'agent-phi-35'));
  assert.ok(ADAPTIVE_AGENT_OPTIONS.some((a) => a.id === 'agent-vision-large'));

  const liteSpecs: DeviceHardwareSpecs = {
    ramGb: 4,
    cpuCores: 2,
    hasWebGpu: false,
    gpuName: null,
    gpuMaxBufferMb: null,
    storageFreeGb: 10,
    crossOriginIsolated: false,
    isMobile: true,
    tier: 'lite',
  };
  const liteAgent = getRecommendedAgent(liteSpecs);
  assert.equal(liteAgent.id, 'agent-ultra-lite');
  assert.deepEqual(resolveAgentBackend(liteAgent, liteSpecs), {
    device: 'wasm',
    dtype: 'q8',
    threads: 1,
  });

  const wsSpecs: DeviceHardwareSpecs = {
    ramGb: 16,
    cpuCores: 12,
    hasWebGpu: true,
    gpuName: 'RTX 4070',
    gpuMaxBufferMb: 4096,
    storageFreeGb: 100,
    crossOriginIsolated: true,
    isMobile: false,
    tier: 'workstation',
  };
  const wsAgent = getRecommendedAgent(wsSpecs);
  assert.equal(wsAgent.id, 'agent-workstation');
  assert.deepEqual(resolveAgentBackend(wsAgent, wsSpecs), {
    device: 'webgpu',
    dtype: 'q4f16',
    threads: 6,
  });
});
