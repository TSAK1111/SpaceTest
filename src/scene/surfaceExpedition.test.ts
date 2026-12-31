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
