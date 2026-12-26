import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveExperienceMode } from './storage';

test('resolveExperienceMode respects explicit user selections across viewports', () => {
  assert.equal(resolveExperienceMode('os', 390), 'os');
  assert.equal(resolveExperienceMode('os', 1440), 'os');
  assert.equal(resolveExperienceMode('desktop', 390), 'desktop');
  assert.equal(resolveExperienceMode('desktop', 1280), 'desktop');
  assert.equal(resolveExperienceMode('mobile', 1440), 'mobile');
  assert.equal(resolveExperienceMode('mobile', 375), 'mobile');
});

test('resolveExperienceMode auto-switches at the 768px breakpoint', () => {
  assert.equal(resolveExperienceMode('auto', 320), 'mobile');
  assert.equal(resolveExperienceMode('auto', 390), 'mobile');
  assert.equal(resolveExperienceMode('auto', 767), 'mobile');
  assert.equal(resolveExperienceMode('auto', 768), 'os');
  assert.equal(resolveExperienceMode('auto', 1440), 'os');
});

test('resolveExperienceMode treats undefined as auto fallback', () => {
  assert.equal(resolveExperienceMode(undefined, 480), 'mobile');
  assert.equal(resolveExperienceMode(undefined, 1024), 'os');
});
