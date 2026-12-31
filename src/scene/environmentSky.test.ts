import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSkyAtlas, sampleSkyRadiance, galacticToWorld } from './environmentSky';

test('sky atlas is deterministic, bounded and contains varying diffuse radiance', () => {
  const a = createSkyAtlas(64, 32);
  const b = createSkyAtlas(64, 32);
  assert.equal(a.length, 64 * 32 * 4);
  assert.equal(a, b);
  let lo = 255, hi = 0, extinctionLo = 255;
  for (let i = 0; i < a.length; i += 4) {
    lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]);
    extinctionLo = Math.min(extinctionLo, a[i + 3]);
  }
  assert.ok(hi - lo > 60);
  assert.ok(extinctionLo < 180);
});

test('galactic core is brighter than high-latitude cirrus', () => {
  const core = new Float32Array(4);
  const pole = new Float32Array(4);
  sampleSkyRadiance(...galacticToWorld(0.76, 0.02, -0.649), core);
  sampleSkyRadiance(...galacticToWorld(0, 1, 0), pole);
  assert.ok(core[0] > pole[0] + 0.05);
  assert.ok(core[1] > pole[1] + 0.05);
});

test('sky map directions are continuous across longitude seam and poles', () => {
  const a = new Float32Array(4), b = new Float32Array(4);
  sampleSkyRadiance(-1, 0, 0.00001, a);
  sampleSkyRadiance(-1, 0, -0.00001, b);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.002);
  sampleSkyRadiance(0, 1, 0, a);
  assert.ok(Array.from(a).every(Number.isFinite));
  assert.throws(() => createSkyAtlas(0, 12), RangeError);
});
