import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createExpeditionState,EXPEDITION_GOALS,visitExpeditionGoal,nextExpeditionGoal,expeditionVisitedCount,expeditionCompleteMask,expeditionBearing} from './surfaceExpedition';
test('waypoint progression requires real proximity and does not award skips',()=>{
 let state=createExpeditionState();
 assert.equal(visitExpeditionGoal(state,0,0),state);
 state=nextExpeditionGoal(state);assert.equal(expeditionVisitedCount(state.visited),0);
 for(let i=0;i<EXPEDITION_GOALS.length;i++){
   const target=EXPEDITION_GOALS[state.active];state=visitExpeditionGoal(state,target.x,target.z);
 }
 assert.equal(state.visited,expeditionCompleteMask);assert.equal(expeditionVisitedCount(state.visited),EXPEDITION_GOALS.length);
});
test('waypoint bearings match local north and player yaw',()=>{
 const e=expeditionBearing(0,0,10,0,0);assert.equal(e.bearing,90);assert.equal(e.relative,90);
 const f=expeditionBearing(0,0,10,0,Math.PI/2);assert.ok(Math.abs(f.relative)<1e-8);assert.equal(f.distance,10);
});

test('Earth arrival uses the shared walkable mountain spawn and panorama lens', async()=>{
 const {EARTH_SPAWN_X,EARTH_SPAWN_Z,earthTerrainHeight,earthWaterDepth}=await import('./earthTerrain');
 const {createEarthExpeditionWalker,EARTH_PANORAMA_VIEW}=await import('./surfaceExpedition');
 const {createSurfaceWalker,stepSurfaceWalker}=await import('./surfaceTraversal');
 const w=createEarthExpeditionWalker();
 assert.equal(w.x,EARTH_SPAWN_X);assert.equal(w.z,EARTH_SPAWN_Z);
 assert.equal(w.initialized,false);
 const h=earthTerrainHeight(w.x,w.z);
 stepSurfaceWalker(w,{forward:0,strafe:0,yaw:EARTH_PANORAMA_VIEW.yaw,sprinting:false,crouching:false,vertical:0,gravityG:1,mode:'walk',realistic:true},1/60,earthTerrainHeight,undefined,earthWaterDepth);
 assert.equal(w.y,h);assert.equal(w.cameraY,h);assert.equal(w.waterDepth,0);assert.equal(w.grounded,true);
 assert.ok(EARTH_PANORAMA_VIEW.yaw>Math.PI/4&&EARTH_PANORAMA_VIEW.yaw<Math.PI/2);
 assert.ok(EARTH_PANORAMA_VIEW.pitch<0);
 assert.equal(EARTH_PANORAMA_VIEW.fov,72);
 const other=createSurfaceWalker();
 assert.equal(other.x,0);assert.equal(other.z,0);assert.equal(other.y,0);
});
test('expedition goal copy stays tied to landmark IDs rather than array order',()=>{
 for(const goal of EXPEDITION_GOALS)assert.ok(goal.description.length>20);
 const camp=EXPEDITION_GOALS.find(g=>g.id==='camp');
 assert.ok(camp?.description.includes('refúgio'));
});
test('expedition progress is persisted by stable landmark ID',async()=>{
 const {parseExpeditionState}=await import('./surfaceExpedition');
 const loaded=parseExpeditionState(JSON.stringify({active:'vista',visited:['camp','not-a-real-place']}));
 assert.equal(expeditionVisitedCount(loaded.visited),1);
 assert.equal(EXPEDITION_GOALS[loaded.active].id,'vista');
});
