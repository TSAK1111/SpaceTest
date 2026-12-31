import {test} from 'node:test';
import assert from 'node:assert/strict';
import {footstepTimbre,CosmicAudioEngine} from './CosmicAudioEngine';

test('water, grass, gravel and regolith use distinct procedural step envelopes',()=>{
  const grass=footstepTimbre('grass'), water=footstepTimbre('water'), gravel=footstepTimbre('gravel'), rock=footstepTimbre('rock');
  assert.ok(water.decay>grass.decay&&grass.decay>rock.decay);
  assert.ok(grass.frequency>rock.frequency);
  assert.ok(gravel.noiseGain>rock.noiseGain);
});
test('new step kinds can be safely called with audio disabled',()=>{
  const engine=new CosmicAudioEngine();
  assert.doesNotThrow(()=>engine.playFootstep('water'));
  assert.doesNotThrow(()=>engine.playJumpLand(0.8,'grass'));
});

test('weather audio is safe before audio context initialization and when muted',()=>{
  const engine=new CosmicAudioEngine();
  assert.doesNotThrow(()=>engine.updateEarthWeatherAudio({rain:1,wind:.8,lightning:.8}));
  assert.doesNotThrow(()=>engine.updateEarthWeatherAudio(null));
});
