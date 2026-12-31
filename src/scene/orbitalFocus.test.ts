import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getBodySafeCameraRadius,getPlanetCameraProfile} from '../utils/astronomy';
import {orbitalFocusBlend,orbitalNearPlane,orbitalFocusTolerance} from './orbitalFocus';

test('camera focus converges in wall time even at software-rendered four FPS',()=>{
  let target=18.5, camera=23;
  const goal=2.55;
  for(let i=0;i<32;i++){
    const blend=orbitalFocusBlend(0.25,3.2);
    target+=(0-target)*blend;
    camera+=(goal-camera)*blend;
  }
  assert.ok(Math.abs(target)<orbitalFocusTolerance(0.6));
  assert.ok(Math.abs(camera-goal)<orbitalFocusTolerance(0.6));
  assert.ok(camera>2.54);
});
test('Moon close-up front hemisphere is never clipped at legal radius',()=>{
  const moon=getPlanetCameraProfile('moon');
  assert.ok(orbitalNearPlane(moon.visualRadius)<getBodySafeCameraRadius('moon')-moon.visualRadius);
  assert.equal(orbitalNearPlane(10),0.5);
});
test('camera blend never exceeds one and resumed tabs cannot accumulate huge deltas',()=>{
  assert.equal(orbitalFocusBlend(0,3),0);
  assert.equal(orbitalFocusBlend(-1,3),0);
  assert.ok(orbitalFocusBlend(99,3)<1);
  assert.equal(orbitalFocusBlend(99,3),orbitalFocusBlend(0.4,3));
});
