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

test('bounded acceleration and wet-ground traction remain controllable',()=>{
 const dry=createSurfaceWalker(),wet=createSurfaceWalker();
 const sprint={...base,sprinting:true};
 stepSurfaceWalker(dry,sprint,1/60,flat);
 assert.ok(Math.hypot(dry.vx,dry.vz)<.25);
 for(let i=0;i<119;i++){
   stepSurfaceWalker(dry,sprint,1/60,flat);
   stepSurfaceWalker(wet,{...sprint,weatherWetness:1},1/60,flat);
 }
 assert.ok(wet.distance<dry.distance*.93 && wet.distance>dry.distance*.65);
 const stop={...base,forward:0};
 for(let i=0;i<35;i++)stepSurfaceWalker(wet,stop,1/60,flat);
 assert.ok(Math.hypot(wet.vx,wet.vz)<.01);
});
test('ordinary stairs are walkable but jumping cannot teleport up cliffs',()=>{
 const stairs=(x:number,z:number)=>z<-.55?.22:0;
 const w=createSurfaceWalker();
 for(let i=0;i<120;i++)stepSurfaceWalker(w,base,1/60,stairs);
 assert.ok(w.z<-1&&w.y===.22&&w.grounded);
 const cliff=(x:number,z:number)=>z<-.42?3:0;
 const jumper=createSurfaceWalker();
 for(let i=0;i<150;i++)stepSurfaceWalker(jumper,{...base,jumpRequested:i===0},1/60,cliff);
 assert.ok(jumper.z>=-.42&&jumper.y<.8&&jumper.grounded);
 const steep=(x:number,z:number)=>Math.max(0,-z*2.1);
 const hiker=createSurfaceWalker();
 for(let i=0;i<120;i++)stepSurfaceWalker(hiker,base,1/60,steep);
 assert.ok(hiker.distance<.1);
});
test('a blocked sprint does not consume stamina; descending a grade stays grounded',()=>{
 const trapped=createSurfaceWalker();
 for(let i=0;i<240;i++)stepSurfaceWalker(trapped,{...base,sprinting:true},1/60,flat,()=>true);
 assert.equal(trapped.distance,0);assert.equal(trapped.stamina,1);
 const descender=createSurfaceWalker();
 for(let i=0;i<180;i++)stepSurfaceWalker(descender,base,1/60,(_x,z)=>z*.72);
 assert.ok(descender.grounded&&descender.y<-1);
 assert.ok(Math.abs(descender.cameraY-descender.y)<.3);
});
test('bounded catch-up keeps expedition movement responsive at software frame rates',async()=>{
 const {stepEarthExpeditionFrame}=await import('./surfaceExpedition');
 const fast=createSurfaceWalker(),slow=createSurfaceWalker();
 for(let i=0;i<120;i++)stepEarthExpeditionFrame(fast,{...base},1/60,flat);
 for(let i=0;i<10;i++)stepEarthExpeditionFrame(slow,{...base},.20,flat);
 assert.ok(Math.abs(fast.distance-slow.distance)<.12);
 const jump=createSurfaceWalker();stepEarthExpeditionFrame(jump,{...base,forward:0,jumpRequested:true},.20,flat);
 assert.ok(jump.justJumped&&!jump.grounded);
});
