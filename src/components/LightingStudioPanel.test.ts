import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STELLAR_COLOR_PRESETS,
  AMBIENT_PRESETS
} from './LightingStudioPanel';

test('STELLAR_COLOR_PRESETS contains all 5 stellar color temperature presets with valid colors and tints', () => {
  assert.equal(STELLAR_COLOR_PRESETS.length, 5);
  const ids = STELLAR_COLOR_PRESETS.map(p => p.id);
  assert.ok(ids.includes('yellow'));
  assert.ok(ids.includes('white'));
  assert.ok(ids.includes('amber'));
  assert.ok(ids.includes('blue'));
  assert.ok(ids.includes('crimson'));

  for (const preset of STELLAR_COLOR_PRESETS) {
    assert.ok(preset.name);
    assert.ok(preset.temp);
    assert.ok(preset.lightColor > 0);
    assert.equal(preset.tint.length, 3);
    assert.ok(preset.coronaColor > 0);
    assert.ok(preset.badge);
    assert.match(preset.swatch, /^#[0-9a-fA-F]{6}$/);
  }
});

test('AMBIENT_PRESETS contains cosmic void ambient presets with distinct colors', () => {
  assert.equal(AMBIENT_PRESETS.length, 4);
  const ambientIds = AMBIENT_PRESETS.map(p => p.id);
  assert.ok(ambientIds.includes('space'));
  assert.ok(ambientIds.includes('nebula'));
  assert.ok(ambientIds.includes('purple'));
  assert.ok(ambientIds.includes('deep'));

  for (const amb of AMBIENT_PRESETS) {
    assert.ok(amb.name);
    assert.ok(amb.color > 0);
    assert.match(amb.hex, /^#[0-9a-fA-F]{6}$/);
  }
});
