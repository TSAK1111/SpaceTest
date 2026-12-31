import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSurfaceWalker, getExplorationMode, getJumpImpulse, stepSurfaceWalker, SurfaceMovementInput } from './surfaceTraversal';
import { SURFACE_PROFILES } from './surfaceProfiles';
const flat = () => 0;
const base: SurfaceMovementInput = {forward: 1, strafe: 0, yaw: 0, sprinting: false, crouching: false, vertical:0, gravityG:1,mode:'walk'};

test('diagonal movement cannot bypass speed cap', () => {
  const a=createSurfaceWalker(), b=createSurfaceWalker();
  for(let i=0;i<120;i++){stepSurfaceWalker(a,base,1/60,flat);stepSurfaceWalker(b,{...base,strafe:1},1/60,flat);}
  assert.ok(Math.abs(a.distance-b.distance)<0.02);
});
test('walkers settle to uneven terrain immediately and do not sink',()=>{
  const wk=createSurfaceWalker(); const slope=(x:number,z:number)=>Math.sin(z*0.13)*0.4+6;
  for(let i=0;i<240;i++){stepSurfaceWalker(wk,base,1/60,slope);assert.ok(wk.y>=slope(wk.x,wk.z)-0.001);}
});
test('moon jumper remains airborne longer than Earth jumper',()=>{
  function flight(g:number){const s=createSurfaceWalker();let t=0; const input={...base,forward:0,gravityG:g};
    stepSurfaceWalker(s,input,1/90,flat);s.vy=getJumpImpulse(g);s.grounded=false;
    while(!s.grounded&&t<20){stepSurfaceWalker(s,input,1/90,flat);t+=1/90;}
    assert.equal(s.grounded,true);return t;}
  assert.ok(flight(0.165)>flight(1)*2);
});
test('gas and solar worlds are explicitly not walkable',()=>{
  assert.equal(getExplorationMode(SURFACE_PROFILES.jupiter),'hover');
  assert.equal(getExplorationMode(SURFACE_PROFILES.sun),'observatory');
  assert.equal(getExplorationMode(SURFACE_PROFILES.moon),'walk');
  const wk=createSurfaceWalker();
  for(let i=0;i<120;i++)stepSurfaceWalker(wk,{...base,mode:'hover',vertical:1},1/60,flat);
  assert.ok(wk.y>18&&!wk.grounded);
});
test('camera heading transforms movement naturally',()=>{
  const wk=createSurfaceWalker();
  for(let i=0;i<60;i++)stepSurfaceWalker(wk,{...base,yaw:Math.PI/2},1/60,flat);
  assert.ok(wk.x>1&&Math.abs(wk.z)<0.001);
});
test('movement cannot pass through nearby obstacle colliders',()=>{
  const wk=createSurfaceWalker();
  const blocked=(_x:number,z:number)=>z < -1;
  for(let i=0;i<240;i++)stepSurfaceWalker(wk,base,1/60,flat,blocked);
  assert.ok(wk.z >= -1 && wk.z < -0.8);
});
