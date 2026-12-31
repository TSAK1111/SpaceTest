import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildEarthRoadDecorPlacements,createEarthRoadDecor} from './EarthRoadDecor';
import {earthRoadSample,earthTerrainHeight,earthWaterDepth,EARTH_ROAD_HALF_WIDTH,EARTH_ROAD_SHOULDER,EARTH_LANDMARKS,EARTH_SPAWN_X,EARTH_SPAWN_Z} from './earthTerrain';

test('road verge decor is deterministic, varied, outside the cartway and site footprints',()=>{
 const a=buildEarthRoadDecorPlacements(),b=buildEarthRoadDecorPlacements();
 assert.deepEqual(a,b);assert.ok(a.length>40);
 assert.ok(a.some(p=>p.kind==='milestone'));assert.ok(a.some(p=>p.kind==='verge'));
 for(const p of a){
  const road=earthRoadSample(p.x,p.z);
  assert.ok(road.distance-Math.max(p.width,p.depth)*.5>=EARTH_ROAD_HALF_WIDTH+EARTH_ROAD_SHOULDER+.65-1e-6);
  assert.equal(p.y,earthTerrainHeight(p.x,p.z));assert.equal(earthWaterDepth(p.x,p.z),0);
  for(const site of Object.values(EARTH_LANDMARKS))assert.ok(Math.hypot(p.x-site.x,p.z-site.z)>=site.padRadius+10);
 }
});
test('instanced verge draw counts remain bounded and shift with the walker',()=>{
 const decor=createEarthRoadDecor({softwareGl:true});
 decor.update(EARTH_SPAWN_X,EARTH_SPAWN_Z,'high');
 assert.equal(decor.group.position.x,-EARTH_SPAWN_X);assert.equal(decor.group.position.z,-EARTH_SPAWN_Z);
 for(const mesh of decor.group.children as any[])assert.ok(mesh.count<=160&&mesh.count>=0);
 decor.update(-160,-120,'high');assert.equal(decor.group.position.x,160);
 decor.dispose();assert.equal(decor.group.children.length,0);
});
