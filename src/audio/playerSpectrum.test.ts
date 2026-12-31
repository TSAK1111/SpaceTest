import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFrequencyBands, spectrumDisplayBands } from './MusicAudioDSP';

test('bass bands use real Hertz rather than fractions of FFT bins',()=>{
  const bins = new Uint8Array(1024);
  // At 48kHz and 2048 FFT, 2-10 bins cover bass (<250Hz).
  bins.fill(255,2,10);
  const levels = computeFrequencyBands(bins,48000);
  assert.ok(levels.bass > .75); assert.equal(levels.mid,0); assert.equal(levels.treble,0);
});
test('frequency bands work with alternate sample rate',()=>{
  const bins = new Uint8Array(1024);
  bins.fill(255,170,500); // mid/treble at 44.1kHz
  const levels=computeFrequencyBands(bins,44100);
  assert.equal(levels.bass,0); assert.ok(levels.treble>.4);
});
test('logarithmic display is full spectrum, never stale or out of bounds',()=>{
  const bins = new Uint8Array(1024);
  bins[600]=220; // ~14k
  const display=new Uint8Array(48);
  spectrumDisplayBands(bins,display);
  assert.ok(display.slice(-5).some(v=>v===220));
  assert.equal(display[0],0);
  spectrumDisplayBands(new Uint8Array(0),display);
  assert.ok(display.every(v=>v===0));
});
