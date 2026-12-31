import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CosmicAudioEngine } from './CosmicAudioEngine';

test('cataclysm stop fades and stops only registered effects, deduplicating shared gain', () => {
  const engine = new CosmicAudioEngine();
  let fadeCount = 0;
  const fade = {
    gain: {cancelAndHoldAtTime: (at: number) => assert.equal(at, 12),
      setTargetAtTime: (value: number, at: number) => { assert.equal(value, .0001); assert.equal(at, 12); fadeCount++; }},
    disconnect() {}
  };
  const stops: number[] = [];
  const makeVoice = () => ({
    stop(at: number) { stops.push(at); },
    addEventListener() {},
    disconnect() {}
  });
  const internal = engine as unknown as {
    ctx: Pick<AudioContext, 'currentTime'>;
    registerCataclysmVoice: (source: AudioScheduledSourceNode, gain: GainNode) => void;
    cataclysmVoices: Map<unknown, unknown>;
  };
  internal.ctx = {currentTime:12};
  internal.registerCataclysmVoice(makeVoice() as unknown as AudioScheduledSourceNode, fade as unknown as GainNode);
  internal.registerCataclysmVoice(makeVoice() as unknown as AudioScheduledSourceNode, fade as unknown as GainNode);
  engine.stopCataclysmAudio();
  assert.equal(fadeCount, 1);
  assert.deepEqual(stops, [12.08, 12.08]);
  assert.equal(internal.cataclysmVoices.size, 0);
  engine.stopCataclysmAudio();
  assert.equal(stops.length, 2);
});

test('a stopped engine without an audio context never throws', () => {
  const engine = new CosmicAudioEngine();
  assert.doesNotThrow(() => engine.stopCataclysmAudio());
  assert.doesNotThrow(() => engine.playExpansionRumble());
});
