import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CINEMA_SHOTS,firstCinemaShotIndex,nextCinemaShotIndex,manualCinemaShot,cinemaShotDuration,cinemaAspectValue,sampleCinemaPose } from './cinematicDirector';
import { getBodySafeCameraRadius,getPlanetCameraProfile } from '../utils/astronomy';
const ctx={center:new THREE.Vector3(140,0,90),sun:new THREE.Vector3(),earth:new THREE.Vector3(140,0,90),moon:new THREE.Vector3(152,0,95),ringNormal:new THREE.Vector3(.3,.9,.15).normalize(),aspect:2.39};
test('automatic atlas has planet-signature shots and deterministic wrap',()=>{
  assert.equal(CINEMA_SHOTS[firstCinemaShotIndex('saturn')].style,'RING_GLIDE');
  assert.equal(CINEMA_SHOTS[firstCinemaShotIndex('moon')].bodyId,'moon');
  assert.equal(nextCinemaShotIndex(0,-1),CINEMA_SHOTS.length-1);
  assert.equal(nextCinemaShotIndex(CINEMA_SHOTS.length-1,1),0);
  assert.equal(manualCinemaShot('mars','RING_GLIDE').bodyId,'saturn');
  assert.equal(manualCinemaShot('venus','EARTH_MOON').bodyId,'earth');
});
test('every shot is continuous, finite, safely above solid surfaces and has valid optics',()=>{
  for(const s of CINEMA_SHOTS){
    const c=s.bodyId==='sun'?{...ctx,center:ctx.sun}:ctx;
    let prev=sampleCinemaPose(s,0,c);
    for(let n=0;n<=100;n++){
      const pose=sampleCinemaPose(s,n/100,c);
      assert.ok([...pose.position.toArray(),...pose.target.toArray(),...pose.up.toArray(),pose.fov,pose.near].every(Number.isFinite),s.title);
      assert.ok(pose.position.distanceTo(c.center)>getBodySafeCameraRadius(s.bodyId),s.title);
      assert.ok(pose.position.distanceTo(prev.position)<Math.max(20,pose.position.distanceTo(c.center)*.08),s.title);
      assert.ok(pose.fov>=25&&pose.fov<65,s.title);
      assert.ok(pose.near>0&&pose.near<1,s.title);
      prev=pose;
    }
  }
});
test('close limb is far larger than prior exploration focus and obeys safe radius',()=>{
  const shot=CINEMA_SHOTS[0];
  const p=sampleCinemaPose(shot,.5,ctx);
  assert.ok(p.position.distanceTo(ctx.center)<getPlanetCameraProfile('earth').focusDistance*.55);
});
test('ring glide stays above tilted plane, Earth and Moon both visible',()=>{
  const ring=sampleCinemaPose(manualCinemaShot('saturn','RING_GLIDE'),.5,ctx);
  assert.ok(ring.position.clone().sub(ctx.center).dot(ctx.ringNormal)>getPlanetCameraProfile('saturn').visualRadius*.5);
  for(const aspect of [2.39,16/9,1,9/16]){
    const p=sampleCinemaPose(manualCinemaShot('earth','EARTH_MOON'),.4,{...ctx,aspect});
    const c=new THREE.PerspectiveCamera(p.fov,aspect,p.near,50000);
    c.position.copy(p.position);c.up.copy(p.up);c.lookAt(p.target);c.updateMatrixWorld();
    for(const obj of [ctx.earth,ctx.moon]){
      const ndc=obj.clone().project(c);assert.ok(Math.abs(ndc.x)<.85&&Math.abs(ndc.y)<.85);
    }
  }
});
test('reduced-motion static and pace/aspect valid',()=>{
  const a=sampleCinemaPose(CINEMA_SHOTS[0],0,{...ctx,reducedMotion:true});
  const b=sampleCinemaPose(CINEMA_SHOTS[0],1,{...ctx,reducedMotion:true});
  assert.deepEqual(a.position,b.position);
  const s=CINEMA_SHOTS[0];
  assert.ok(cinemaShotDuration(s,'slow')>cinemaShotDuration(s,'normal'));
  assert.ok(cinemaShotDuration(s,'dynamic')<cinemaShotDuration(s,'normal'));
  assert.equal(cinemaAspectValue('9:16'),9/16);
});
