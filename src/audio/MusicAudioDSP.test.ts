import test from 'node:test';
import assert from 'node:assert';
import { EQ_PRESETS, EqualizerSettings } from './MusicAudioDSP';

test('EQ_PRESETS contains all key presets with correct structures', () => {
  const keys = ['flat', 'bassBoost', 'subwoofer', 'electronic', 'cinema', 'vocal'];
  keys.forEach(k => {
    const preset = EQ_PRESETS[k];
    assert.ok(preset, `Preset ${k} should exist`);
    assert.strictEqual(typeof preset.bass, 'number');
    assert.strictEqual(typeof preset.mid, 'number');
    assert.strictEqual(typeof preset.treble, 'number');
    assert.strictEqual(typeof preset.amplifier, 'number');
    assert.ok(preset.amplifier >= 1.0, 'Amplifier should be at least 1.0x');
  });
});

test('bassBoost preset has significant low-frequency enhancement', () => {
  const bassBoost = EQ_PRESETS.bassBoost;
  assert.ok(bassBoost.bass >= 10, 'Bass boost should be at least +10dB');
  assert.ok(bassBoost.amplifier > 1.0, 'Bass boost includes preamp amplification');
});

test('subwoofer preset has maximum bass boost without clipping setup', () => {
  const sub = EQ_PRESETS.subwoofer;
  assert.ok(sub.bass >= 15, 'Subwoofer preset should have extreme bass');
});
