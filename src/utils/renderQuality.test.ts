import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qualityPixelRatio, nextAdaptiveScale } from './renderQuality';

test('quality limits screen pixel count and software renderers', () => {
  assert.equal(qualityPixelRatio('HIGH', 3, 800, 600), 1.5);
  const ratio = qualityPixelRatio('HIGH', 3, 1920, 1080);
  assert.ok(ratio * ratio * 1920 * 1080 <= 3_500_001);
  assert.ok(qualityPixelRatio('ULTRA', 3, 1920, 1080, true) <= 0.85);
  assert.ok(Number.isFinite(qualityPixelRatio('LOW', 0, 0, 0)));
});

test('adaptive resolution recovers gradually and remains bounded', () => {
  assert.equal(nextAdaptiveScale(1, 33, 16.7), 0.9);
  assert.equal(nextAdaptiveScale(0.8, 16, 16.7), 0.8);
  assert.equal(nextAdaptiveScale(0.8, 10, 16.7), 0.85);
  assert.equal(nextAdaptiveScale(0.5, 60, 16.7), 0.5);
  assert.equal(nextAdaptiveScale(1, 8, 16.7), 1);
});
