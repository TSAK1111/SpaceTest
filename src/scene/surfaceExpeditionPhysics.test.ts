import assert from 'node:assert/strict';
import { test } from 'node:test';
import {createSurfaceWalker, stepSurfaceWalker,updateSurfaceLook,SurfaceMovementInput} from './surfaceTraversal';
const flat=()=>0;
const base:SurfaceMovementInput={forward:1,strafe:0,yaw:0,gravityG:1,sprinting:false,crouching:false,vertical:0,mode:'walk',realistic:true};
test('human-paced first-person movement remains frame-rate independent',()=>{
  const a=createSurfaceWalker(),b=createSurfaceWalker();
  for(let i=0;i<240;i++)stepSurfaceWalker(a,base,1/120,flat);
  for(let i=0;i<40;i++)stepSurfaceWalker(b,base,1/20,flat);
  assert.ok(Math.abs(a.distance-b.distance)<.10);assert.ok(a.distance>3.2&&a.distance<3.7);
});
test('sprint uses recoverable stamina and cannot sprint when crouched',()=>{
  const a=createSurfaceWalker();
  for(let i=0;i<60*14;i++)stepSurfaceWalker(a,{...base,sprinting:true},1/60,flat);
  assert.ok(a.stamina<.30);
  for(let i=0;i<60*8;i++)stepSurfaceWalker(a,{...base,forward:0},1/60,flat);
  assert.ok(a.stamina>.90);
  stepSurfaceWalker(a,{...base,sprinting:true,crouching:true},1/60,flat);
  assert.equal(a.crouching,true);assert.equal(a.sprinting,false);
});
test('jump is buffered just before ground contact and does not tunnel',()=>{
 const a=createSurfaceWalker(); stepSurfaceWalker(a,{...base,forward:0,jumpRequested:true},1/60,flat);
 assert.ok(a.justJumped&&!a.grounded);
 for(let i=0;i<120&&!a.grounded;i++)stepSurfaceWalker(a,{...base,forward:0},1/60,flat);
 assert.ok(a.grounded);assert.ok(a.y>=0);
});
test('wading slows walking, deep water buoyancy holds camera above water',()=>{
 const dry=createSurfaceWalker(),wet=createSurfaceWalker(),swim=createSurfaceWalker();
 for(let i=0;i<120;i++){
   stepSurfaceWalker(dry,base,1/60,flat,undefined,()=>0);
   stepSurfaceWalker(wet,base,1/60,flat,undefined,()=>.6);
   stepSurfaceWalker(swim,{...base,jumpRequested:i===20},1/60,()=>-3,undefined,()=>3.8);
 }
 assert.ok(wet.distance<dry.distance*.8&&wet.distance>dry.distance*.5);
 assert.equal(swim.swimming,true);assert.equal(swim.justJumped,false);
 assert.ok(swim.cameraY+swim.eyeHeight>.8&&swim.cameraY+swim.eyeHeight<1.70);
});
test('pointer direction consistent, pitch clamped, sensitivity scales look',()=>{
 const a=updateSurfaceLook(0,0,30,-20,1,'mouse'), b=updateSurfaceLook(0,0,30,-20,2,'mouse');
 assert.ok(a.yaw>0&&a.pitch>0);assert.ok(b.yaw>a.yaw*1.9);
 const c=updateSurfaceLook(Math.PI*100,1.48,1000,-1000,2,'touch');
 assert.ok(c.yaw>=-Math.PI&&c.yaw<=Math.PI&&c.pitch<=1.49);
});
