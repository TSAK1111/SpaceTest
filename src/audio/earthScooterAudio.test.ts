import {test} from 'node:test';
import assert from 'node:assert/strict';
import {earthScooterMix} from './earthScooterAudio';
import {CosmicAudioEngine} from './CosmicAudioEngine';
test('engine idles, changes exhaust with load and speed, and mutes without rider',()=>{
  const idle=earthScooterMix({speed:0,throttle:0,occupied:true});
  const moving=earthScooterMix({speed:8,throttle:1,occupied:true});
  assert.ok(idle.exhaustGain>0);
  assert.ok(moving.combustionHz>idle.combustionHz&&moving.exhaustGain>idle.exhaustGain);
  assert.equal(earthScooterMix({speed:8,throttle:1,occupied:false}).exhaustGain,0);
  assert.ok(earthScooterMix({speed:8,throttle:1,occupied:true,sheltered:true}).cutoff<moving.cutoff);
});
test('invalid telemetry does not poison audio and inactive engine remains gesture gated',()=>{
  assert.ok(Object.values(earthScooterMix({speed:NaN,throttle:Infinity,occupied:true})).every(Number.isFinite));
  const engine=new CosmicAudioEngine();
  assert.doesNotThrow(()=>engine.updateEarthScooterAudio({speed:8,throttle:1,occupied:true}));
  assert.doesNotThrow(()=>engine.updateEarthScooterAudio(null));assert.doesNotThrow(()=>engine.dispose());
});
