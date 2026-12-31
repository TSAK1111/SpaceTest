import {test} from 'node:test';import assert from 'node:assert/strict';
import {createEarthScooterState,canMountEarthScooter,stepEarthScooter,findScooterDismount} from './earthScooterPhysics';
const flat={heightAt:()=>0,roadAt:()=>1};
const state=()=>({...createEarthScooterState(),x:0,z:0,y:0,yaw:0,occupied:true});
test('approach mounts only nearby and throttle accelerates smoothly, brake stops',()=>{
 const parked=createEarthScooterState();assert.ok(canMountEarthScooter(parked,parked.x+1,parked.z,0,flat));assert.ok(!canMountEarthScooter(parked,parked.x+5,parked.z,0,flat));
 const s=state();for(let i=0;i<120;i++)stepEarthScooter(s,{throttle:1,steering:0,brake:false},1/60,flat);
 assert.ok(s.speed>6&&s.speed<=7.8);assert.ok(s.z< -5);assert.equal(s.x,0);
 for(let i=0;i<60;i++)stepEarthScooter(s,{throttle:0,steering:0,brake:true},1/60,flat);
 assert.ok(Math.abs(s.speed)<.01);assert.ok(findScooterDismount(s,flat));
});
test('steering changes heading, reverse moves backward; wet/steep reduces speed',()=>{
 const s=state();for(let i=0;i<100;i++)stepEarthScooter(s,{throttle:1,steering:.7,brake:false},1/60,flat);assert.ok(s.x>1&&s.yaw>.4);
 const rev=state();for(let i=0;i<100;i++)stepEarthScooter(rev,{throttle:-1,steering:0,brake:false},1/60,flat);assert.ok(rev.z>0&&rev.speed<0);
 const dry=state(),wet=state();for(let i=0;i<240;i++){stepEarthScooter(dry,{throttle:1,steering:0,brake:false},1/60,flat);stepEarthScooter(wet,{throttle:1,steering:0,brake:false,wetness:1},1/60,flat);}
 assert.ok(wet.speed<dry.speed);
});
test('chassis sweep blocks cabin wall, standing water and cliff, no tunneling',()=>{
 for(const t of [{...flat,blockedAt:(_x:number,z:number)=>z< -2},{...flat,waterAt:(_x:number,z:number)=>z< -2?1:0},{heightAt:(_x:number,z:number)=>z< -2?2:0}]){
 const s=state();for(let i=0;i<100;i++)stepEarthScooter(s,{throttle:1,steering:0,brake:false},.05,t);
 assert.ok(s.z> -2.06&&s.speed<.01);
 }
});
test('dismount requires a stop and dry clear shoulder; long frames remain bounded',()=>{
 const s=state();s.speed=4;assert.equal(findScooterDismount(s,flat),null);s.speed=0;assert.equal(findScooterDismount(s,{...flat,blockedAt:()=>true}),null);
 stepEarthScooter(s,{throttle:1,steering:0,brake:false},10,flat);assert.ok(s.z> -1);
});
