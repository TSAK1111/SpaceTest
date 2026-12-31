import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EarthAmbientAudio, earthAmbientMix} from './earthAmbientAudio';
import {CosmicAudioEngine, footstepTimbre} from './CosmicAudioEngine';

test('biome audio follows actual forest cover and local river distance, day/night and storm',()=>{
  const base={rain:0,wind:.25,lightning:0,daylight:1,forest:1,riverDistance:0};
  const clear=earthAmbientMix(base);
  const night=earthAmbientMix({...base,daylight:0});
  const storm=earthAmbientMix({...base,rain:1,wind:1});
  const distant=earthAmbientMix({...base,forest:0,riverDistance:275,riverPan:-2});
  assert.ok(clear.birds>night.birds && night.insects>clear.insects);
  assert.ok(clear.leaves>distant.leaves && clear.river>distant.river*10);
  assert.equal(storm.birds,0);assert.equal(storm.insects,0);
  assert.ok(storm.rain>clear.rain && storm.wind>clear.wind);
  assert.equal(distant.riverPan,-1);
});

test('interior suppresses distant forest and river highs but retains roof rain patter',()=>{
  const base={rain:.7,wind:.6,lightning:0,daylight:1,forest:1,riverDistance:5};
  const outside=earthAmbientMix(base),inside=earthAmbientMix({...base,sheltered:true});
  assert.ok(inside.cutoff<outside.cutoff && inside.exteriorGain<outside.exteriorGain);
  assert.ok(inside.patter>outside.patter && inside.birds<outside.birds);
});

test('invalid or incomplete fields yield finite safe mix',()=>{
  const mix=earthAmbientMix({rain:NaN,wind:Infinity,lightning:-1,daylight:NaN,forest:-7,riverDistance:NaN,riverPan:Infinity});
  assert.ok(Object.values(mix).every(Number.isFinite));
  assert.equal(mix.rain,0);assert.equal(mix.riverPan,0);
});

test('wood and mud provide different steps; new interactions and lifecycle are silent before activation',()=>{
  assert.ok(footstepTimbre('wood').q>footstepTimbre('grass').q);
  assert.ok(footstepTimbre('mud').decay>footstepTimbre('rock').decay);
  const audio=new CosmicAudioEngine();
  assert.doesNotThrow(()=>{
    audio.setEarthAmbientVolume(.35);audio.updateEarthWeatherAudio({rain:1,wind:1,lightning:1});
    audio.playEarthPickup('tool');audio.playEarthUse('food');audio.playEarthDenied();
    audio.dispose();audio.dispose();
  });
});

test('ambient starts only five persistent layers, suppresses duplicate thunder, and stops/disconnects on exit',()=>{
  let sources=0,stops=0,ended=0;
  const time={currentTime:0};
  const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
  const node=()=>{
    const n={gain:param(),frequency:param(),Q:param(),pan:param(),playbackRate:param(),connect:(target:unknown)=>target,
      disconnect(){},start(){},stop(){stops++;},addEventListener(){ended++;}};
    return n;
  };
  const ctx={
    get currentTime(){return time.currentTime;},sampleRate:48,
    createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createBuffer:(_:number,length:number)=>({getChannelData:()=>new Float32Array(length)}),
    createBufferSource:()=>{sources++;return node();},
    createOscillator:()=>{sources++;return node();},
  } as unknown as AudioContext;
  const bed=new EarthAmbientAudio(ctx,node() as unknown as AudioNode,()=>.99);
  const state={rain:1,wind:1,lightning:1,daylight:0,forest:1};
  bed.update(state);assert.equal(sources,6);
  time.currentTime=.2;bed.update(state);assert.equal(sources,6);
  time.currentTime=1;bed.update({...state,lightning:0});
  time.currentTime=2;bed.update(state);assert.equal(sources,6);
  bed.update(null);assert.equal(stops,7);assert.ok(ended>=6);
  bed.update(null);assert.equal(stops,7);
  time.currentTime=8;bed.update({...state,lightning:0});assert.equal(sources,11);
  bed.dispose();assert.equal(stops,12);
});

test('snowfall is acoustically quieter than rain, suppresses insects and damps exterior highs',()=>{
  const neutral={rain:0,wind:.4,lightning:0,daylight:0,forest:1};
  const clear=earthAmbientMix(neutral),snow=earthAmbientMix({...neutral,snowfall:1,snowCover:1}),rain=earthAmbientMix({...neutral,rain:1});
  assert.ok(snow.cutoff<clear.cutoff);
  assert.ok(snow.wind>clear.wind);
  assert.ok(snow.leaves<clear.leaves && snow.insects<clear.insects*.1);
  assert.equal(snow.rain,0);assert.equal(snow.patter,0);
  assert.ok(rain.rain>snow.rain);
});
test('snow and wet surfaces have distinct footstep envelope from dry gravel and ice',()=>{
  assert.ok(footstepTimbre('snow').decay>footstepTimbre('ice').decay);
  assert.ok(footstepTimbre('wetGrass').frequency<footstepTimbre('grass').frequency);
  assert.ok(footstepTimbre('wetGravel').decay>footstepTimbre('gravel').decay);
});
