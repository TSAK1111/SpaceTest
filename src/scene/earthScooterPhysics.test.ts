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


test('stationary steering can pivot safely and reverse releases an already touching front wheel',()=>{
 const s=state();for(let i=0;i<60;i++)stepEarthScooter(s,{throttle:0,steering:1,brake:true},1/60,flat);
 assert.ok(s.yaw>.45&&Math.abs(s.speed)<.001);assert.ok(Math.hypot(s.x,s.z)<.01);
 const contact=state(),wall={...flat,blockedAt:(_x:number,z:number)=>z<-.55};
 for(let i=0;i<60;i++)stepEarthScooter(contact,{throttle:-1,steering:0,brake:false},1/60,wall);
 assert.ok(contact.z>.35&&contact.speed<0,'can back away from initial front-wheel overlap');
});
test('centimeter height seams do not lock slow throttle; snow lowers attainable speed',()=>{
 const seam={...flat,heightAt:(_x:number,z:number)=>z<-.12?.045:0};
 const s=state();
 for(let i=0;i<90;i++)stepEarthScooter(s,{throttle:.35,steering:0,brake:false},1/60,seam);
 assert.ok(s.z<-.8&&s.speed>.3&&s.y===.045);
 const dry=state(),snow=state();for(let i=0;i<240;i++){
   stepEarthScooter(dry,{throttle:1,steering:0,brake:false},1/60,flat);
   stepEarthScooter(snow,{throttle:1,steering:0,brake:false,snow:1},1/60,flat);
 }
 assert.ok(snow.speed<dry.speed*.85&&snow.speed>dry.speed*.55);
});
test('real scooter park and full summit switchback drive continuously through actual terrain and world colliders',async()=>{
 const {EARTH_ROAD_ROUTES,earthTerrainHeight,earthWaterDepth,earthRoadSample,sampleEarthTerrain}=await import('./earthTerrain');
 const {createEarthWorldModels}=await import('./EarthWorldModels');
 const route=EARTH_ROAD_ROUTES[0],pts=route.points;
 const model=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:true});
 try{
   const t={heightAt:(x:number,z:number)=>model.walkableHeight(x,z)??earthTerrainHeight(x,z),waterAt:earthWaterDepth,
     blockedAt:(x:number,z:number)=>model.isBlocked(x,z),roadAt:(x:number,z:number)=>earthRoadSample(x,z).weight};
   const s=createEarthScooterState();s.y=t.heightAt(s.x,s.z);
   assert.ok(canMountEarthScooter(s,s.x+1,s.z,t.heightAt(s.x+1,s.z),t),'park chassis is accessible on real terrain');
   s.occupied=true;
   let index=pts.slice(0,10).reduce((best,p,i)=>Math.hypot(p.x-s.x,p.z-s.z)<Math.hypot(pts[best].x-s.x,pts[best].z-s.z)?i:best,0)+1;
   let traveled=0,maxStall=0,maxOff=0,maxStep=0,px=s.x,pz=s.z;
   for(let i=0;i<24000&&index<pts.length;i++){
     while(index<pts.length-1&&Math.hypot(pts[index].x-s.x,pts[index].z-s.z)<1.7)index++;
     if(index===pts.length-1&&Math.hypot(pts[index].x-s.x,pts[index].z-s.z)<1.6){index++;break;}
     const target=pts[index],angle=Math.atan2(target.x-s.x,-(target.z-s.z))-s.yaw;
     const err=Math.atan2(Math.sin(angle),Math.cos(angle)),oldY=s.y;
     traveled+=stepEarthScooter(s,{throttle:Math.abs(err)>.9?0:.52*(1-Math.min(.67,Math.abs(err)*.55)),steering:Math.max(-1,Math.min(1,err*1.55)),brake:Math.abs(err)>.9},.06,t);
     maxStall=Math.max(maxStall,s.blockedTime??0);maxOff=Math.max(maxOff,earthRoadSample(s.x,s.z).distance);maxStep=Math.max(maxStep,Math.abs(s.y-oldY));
     if(Math.hypot(s.x-px,s.z-pz)>20){model.update(s.x,s.z,i*.06,.8,0,0,'low',false);px=s.x;pz=s.z;}
     if((s.blockedTime??0)>2)break;
   }
   assert.equal(index,pts.length,'continuous route completion, no per-segment teleport');
   assert.ok(traveled>650&&maxStall<1&&maxOff<route.width*.5+.5&&maxStep<.32,
     `distance ${traveled}, stall ${maxStall}, road deviation ${maxOff}, step ${maxStep}`);
   assert.ok(s.y<20,'arrives in the valley instead of remaining near summit');
 }finally{model.dispose();}
});
