import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EARTH_WATER_LEVEL,EARTH_WAYPOINTS,EARTH_HABITAT_X,EARTH_HABITAT_Z,EARTH_SPAWN_X,EARTH_SPAWN_Z,EARTH_SUMMIT_HEIGHT,earthSummitTrailCenter,earthRiverCenter,earthRiverHalfWidth,earthRiverDistance,earthTerrainHeight,earthTrailCenter,earthWaterDepth,sampleEarthTerrain} from './earthTerrain';

test('Earth terrain and all biome masks are deterministic and finite',()=>{
  for(const [x,z] of [[0,0],[14,-30],[55,-70],[-880,215],[1300,-1800]]){
    const a=sampleEarthTerrain(x,z);assert.deepEqual(a,sampleEarthTerrain(x,z));
    assert.equal(a.height,earthTerrainHeight(x,z));
    for(const key of ['forest','rockiness','snow','trailWeight','grassDensity'] as const)assert.ok(a[key]>=0&&a[key]<=1);
    assert.ok(Number.isFinite(a.height));
  }
});
test('river and lake have continuous banks and real negative bed elevations',()=>{
  for(let z=-700;z<700;z+=13){
    const mid=earthRiverCenter(z),width=earthRiverHalfWidth(z),bank=mid-width;
    assert.ok(earthTerrainHeight(mid,z)<EARTH_WATER_LEVEL);
    assert.ok(earthWaterDepth(mid,z)>0.5);
    assert.ok(Math.abs(earthTerrainHeight(bank-.001,z)-earthTerrainHeight(bank+.001,z))<.02);
    assert.ok(Math.abs(earthRiverDistance(bank,z))<1e-6);
    assert.ok(earthTerrainHeight(bank-13,z)>EARTH_WATER_LEVEL);
  }
  assert.ok(earthRiverHalfWidth(-205)>earthRiverHalfWidth(100)*4);
});
test('grass and forests do not spawn underwater or in graded trail',()=>{
  for(let z=-250;z<250;z+=5){
    const wet=sampleEarthTerrain(earthRiverCenter(z),z);assert.equal(wet.grassDensity,0);assert.equal(wet.forest,0);
    const path=sampleEarthTerrain(earthTrailCenter(z),z);assert.ok(path.trailWeight>.95);assert.ok(path.grassDensity<.01);
  }
});
test('summit habitat, deck footprint and entry spawn stay flat and dry',()=>{
  for(let x=-5;x<=9;x+=2)for(let z=-5;z<=7;z+=2){
    assert.ok(Math.abs(earthTerrainHeight(EARTH_HABITAT_X+x,EARTH_HABITAT_Z+z)-EARTH_SUMMIT_HEIGHT)<.20);
    assert.equal(earthWaterDepth(EARTH_HABITAT_X+x,EARTH_HABITAT_Z+z),0);
  }
  assert.equal(earthTerrainHeight(EARTH_SPAWN_X,EARTH_SPAWN_Z),EARTH_SUMMIT_HEIGHT);
  let highest=0,lowest=Infinity;
  for(let x=-650;x<=760;x+=12)for(let z=-480;z<=480;z+=12){const h=earthTerrainHeight(x,z);highest=Math.max(highest,h);lowest=Math.min(lowest,h);}
  assert.ok(highest>350);assert.ok(lowest<0);
});
test('the summit panorama has a clear eye-height ray to the jade lake and river',()=>{
  const eye=EARTH_SUMMIT_HEIGHT+1.75;
  for(const z of [-205,-175,-120,-65,0]){
    const x=earthRiverCenter(z),dx=x-EARTH_SPAWN_X,dz=z-EARTH_SPAWN_Z,length=Math.hypot(dx,dz);
    for(let d=1;d<length-1;d++){
      const t=d/length,rayY=eye+(EARTH_WATER_LEVEL-eye)*t;
      assert.ok(rayY>earthTerrainHeight(EARTH_SPAWN_X+dx*t,EARTH_SPAWN_Z+dz*t),`blocked at ${z} / ${d}`);
    }
  }
});
test('winding summit footpath remains walkable through the broader road crossings',async()=>{
  const {createSurfaceWalker,stepSurfaceWalker}=await import('./surfaceTraversal');
  const walker=createSurfaceWalker(-205,earthSummitTrailCenter(-205));
  const input={forward:1,strafe:0,yaw:0,sprinting:false,crouching:false,vertical:0,gravityG:1,mode:'walk' as const,realistic:true};
  const end=earthTrailCenter(-120);
  // The widened, rounded carriageway changes local crossfall at the old
  // trail junctions. Test the actual walking solver, not a hypothetical
  // derivative along the old centerline alone.
  for(let x=-203;x<=end;x+=2){
    const z=earthSummitTrailCenter(x);let frames=0;
    assert.ok(sampleEarthTerrain(x,z).trailWeight>.9);
    while(Math.hypot(x-walker.x,z-walker.z)>.55&&frames++<900){
      input.yaw=Math.atan2(x-walker.x,walker.z-z);
      stepSurfaceWalker(walker,input,1/30,earthTerrainHeight,undefined,earthWaterDepth);
    }
    assert.ok(Math.hypot(x-walker.x,z-walker.z)<.56,`summit crossing ${x} unreachable`);
  }
  assert.ok(walker.y<12&&walker.grounded);assert.equal(walker.waterDepth,0);
});
test('all recommended Earth landmarks are on traversable dry land',()=>{
  for(const p of EARTH_WAYPOINTS)assert.equal(earthWaterDepth(p.x,p.z),0,p.label);
});
test('cabin approach is cream trail mask and meadow never grows through deck or stairs',()=>{
  for(const [x,z] of [[-205,-108],[-210,-109.4],[-215,-112.75]]){
    const sample=sampleEarthTerrain(x,z);
    assert.ok(sample.trailWeight>.95);
    assert.ok(sample.grassDensity<.01);
    assert.ok(sample.height>180);
  }
  for(let x=-220;x<=-207;x++)for(let z=-123;z<=-116;z++){
    assert.equal(sampleEarthTerrain(x,z).grassDensity,0);
  }
  for(const [x,z] of [[-204,-112],[-218,-109],[-224,-124]]){
    assert.ok(sampleEarthTerrain(x,z).grassDensity>.4);
  }
});

test('lush green material palette and forest masks preserve the summit vista',async()=>{
 const {earthTerrainPigment,EARTH_SPAWN_X,EARTH_SPAWN_Z}=await import('./earthTerrain');
 const forest=sampleEarthTerrain(0,100);
 assert.ok(forest.forest>.6&&forest.grassDensity>.55);
 assert.ok(forest.moisture>=0&&forest.moisture<=1);
 assert.ok(forest.moss>=0&&forest.moss<=1&&forest.bareSoil>=0&&forest.bareSoil<=1);
 const vista=sampleEarthTerrain(-160,-131);
 assert.ok(vista.forest<.12&&vista.grassDensity>.55);
 const green=earthTerrainPigment(vista,.65);
 assert.ok(green.g>green.r+.1&&green.g>green.b+.1);
 const path=sampleEarthTerrain(EARTH_SPAWN_X,EARTH_SPAWN_Z);
 const dirt=earthTerrainPigment(path,.65);
 assert.ok(dirt.r>dirt.g&&dirt.g>dirt.b);
 const wet=sampleEarthTerrain(earthRiverCenter(-205),-205);
 assert.equal(wet.grassDensity,0);assert.equal(wet.forest,0);
 const shoreColor=earthTerrainPigment(wet,.45);
 assert.ok(shoreColor.g>shoreColor.r);
});

test('panoramic skyline keeps near ground low and places major mountains at a believable distance',()=>{
 const eye=EARTH_SUMMIT_HEIGHT+1.75;
 let tallestAngle=-Infinity;
 for(let bearing=0;bearing<360;bearing+=5){
   const yaw=bearing*Math.PI/180;
   for(let d=30;d<1150;d+=8){
     const height=earthTerrainHeight(EARTH_SPAWN_X+Math.sin(yaw)*d,EARTH_SPAWN_Z-Math.cos(yaw)*d);
     const angle=Math.atan2(height-eye,d)*180/Math.PI;
     tallestAngle=Math.max(tallestAngle,angle);
     if(d<120)assert.ok(angle<9,`near mountain wall: ${bearing}° ${d}m`);
   }
 }
 assert.ok(tallestAngle>7&&tallestAngle<23,`skyline angle ${tallestAngle}`);
});

test('new buildings have dry level pads, tree-free footprints, safe front waypoints and distinct biomes',async()=>{
 const {EARTH_LANDMARKS}=await import('./earthTerrain');
 for(const site of Object.values(EARTH_LANDMARKS)){
   assert.ok(Math.hypot(site.x-EARTH_SPAWN_X,site.z-EARTH_SPAWN_Z)<250);
   for(let dx=-site.padRadius;dx<=site.padRadius;dx+=.5)for(let dz=-site.padRadius;dz<=site.padRadius;dz+=.5){
     if(Math.hypot(dx,dz)>site.padRadius-.4)continue;
     const field=sampleEarthTerrain(site.x+dx,site.z+dz);
     assert.ok(Math.abs(field.height-site.height)<.04,site.id);
     assert.equal(field.waterDepth,0,site.id);assert.equal(field.forest,0,site.id);
     assert.ok(field.grassDensity<.035,site.id);
   }
   const wp=sampleEarthTerrain(site.waypointX,site.waypointZ);
   assert.equal(wp.waterDepth,0,site.id);assert.ok(wp.trailWeight>.80,site.id);
   assert.ok(Math.abs(wp.height-site.height)<.10,site.id);
   assert.ok(EARTH_WAYPOINTS.some(p=>p.id===site.id&&p.x===site.waypointX&&p.z===site.waypointZ));
 }
 assert.equal(sampleEarthTerrain(-153,-47).biome,'forest');
 assert.equal(sampleEarthTerrain(-235,-142).biome,'ridge');
 assert.equal(sampleEarthTerrain(-17,-215.5).biome,'wet-meadow');
});
test('each branch has a continuous walkable grade and joins the path network',async()=>{
 const {EARTH_BRANCH_TRAILS,EARTH_LANDMARKS}=await import('./earthTerrain');
 for(const route of EARTH_BRANCH_TRAILS){
   const site=EARTH_LANDMARKS[route.id];
   assert.deepEqual(route.points.at(-1),{x:site.waypointX,z:site.waypointZ,height:site.height});
   let maxGrade=0;
   for(let i=1;i<route.points.length;i++){
     const a=route.points[i-1],b=route.points[i],d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(d/.5);
     let prev=earthTerrainHeight(a.x,a.z);
     for(let j=1;j<=n;j++){
       const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
       const field=sampleEarthTerrain(x,z);
       assert.equal(field.waterDepth,0,route.id);
       assert.ok(field.trailWeight>.90,route.id);
       maxGrade=Math.max(maxGrade,Math.abs(field.height-prev)/(d/n));prev=field.height;
     }
   }
   assert.ok(maxGrade<.90,`${route.id} slope ${maxGrade}`);
 }
 let prev={x:earthTrailCenter(-270),z:-270,h:earthTerrainHeight(earthTrailCenter(-270),-270)};
 for(let z=-269;z<=-200;z++){
   const x=earthTrailCenter(z),h=earthTerrainHeight(x,z);
   assert.ok(Math.abs(h-prev.h)/Math.hypot(x-prev.x,z-prev.z)<.9,'station bypass slope');
   assert.ok(sampleEarthTerrain(x,z).trailWeight>.9);prev={x,z,h};
 }
});
test('the real surface movement solver can walk each new branch to its outdoor waypoint',async()=>{
 const {EARTH_BRANCH_TRAILS}=await import('./earthTerrain');
 const {createSurfaceWalker,stepSurfaceWalker}=await import('./surfaceTraversal');
 for(const route of EARTH_BRANCH_TRAILS){
   const first=route.points[0],walker=createSurfaceWalker(first.x,first.z);
   const input={forward:1,strafe:0,yaw:0,sprinting:false,crouching:false,vertical:0,gravityG:1,mode:'walk' as const,realistic:true};
   for(const target of route.points.slice(1)){
     let frame=0;
     while(Math.hypot(target.x-walker.x,target.z-walker.z)>.55&&frame++<1800){
       input.yaw=Math.atan2(target.x-walker.x,walker.z-target.z);
       stepSurfaceWalker(walker,input,1/30,earthTerrainHeight,undefined,earthWaterDepth);
     }
     assert.ok(Math.hypot(target.x-walker.x,target.z-walker.z)<.56,`${route.id} path is unreachable`);
   }
   assert.ok(walker.grounded);assert.equal(walker.waterDepth,0);
 }
});

test('gravel road network is dry, wide, graded, and visually distinct from foot trails',async()=>{
 const {EARTH_ROAD_ROUTES,EARTH_ROAD_MAX_GRADE,EARTH_ROAD_HALF_WIDTH,earthRoadSample,earthTerrainPigment}=await import('./earthTerrain');
 assert.ok(EARTH_ROAD_ROUTES.length>=5);
 assert.ok(EARTH_ROAD_HALF_WIDTH*2>=5);
 for(const route of EARTH_ROAD_ROUTES){
   let maxActual=0;
   for(let i=1;i<route.points.length;i++){
     const a=route.points[i-1],b=route.points[i],d=Math.hypot(b.x-a.x,b.z-a.z);
     if(d<.001)continue;
     assert.ok(Math.abs(b.height-a.height)/d<=EARTH_ROAD_MAX_GRADE+.015,route.id);
     const n=Math.ceil(d/.5);let prev=earthTerrainHeight(a.x,a.z);
     for(let j=1;j<=n;j++){
       const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
       const q=sampleEarthTerrain(x,z);
       assert.equal(q.waterDepth,0,route.id);
       assert.ok(q.roadWeight>.89,route.id);
       assert.ok(q.grassDensity<.01&&q.forest<.01,route.id);
       maxActual=Math.max(maxActual,Math.abs(q.height-prev)/(d/n));prev=q.height;
     }
   }
   assert.ok(maxActual<.75,`${route.id} actual local grade ${maxActual}`);
 }
 const road=sampleEarthTerrain(-195,-145);
 assert.ok(road.roadWeight>.5);
 const pigment=earthTerrainPigment(road,.5);assert.ok(pigment.r>pigment.g&&pigment.g>pigment.b);
 assert.ok(earthRoadSample(-206,-103).distance<5);
});

test('lantern approach and summit arrival remain level and walkable',()=>{
 const start=earthTerrainHeight(EARTH_SPAWN_X,EARTH_SPAWN_Z);
 const lantern=earthTerrainHeight(-203.6,-108.9);
 assert.ok(Math.abs(start-lantern)<.12);
 for(let i=0;i<=10;i++){
  const t=i/10,x=EARTH_SPAWN_X+1.4*t,z=EARTH_SPAWN_Z-.9*t;
  assert.ok(Math.abs(earthTerrainHeight(x,z)-start)<.12);
 }
});

test('stone road material frame has continuous route distance, signed lateral offset and unit tangent',async()=>{
 const {EARTH_ROAD_ROUTES,earthRoadSample}=await import('./earthTerrain');
 const route=EARTH_ROAD_ROUTES[1]; // isolated observatory approach, away from shared summit junction
 const a=route.points[5],b=route.points[6],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
 const tx=dx/len,tz=dz/len,x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
 const center=earthRoadSample(x,z),left=earthRoadSample(x-tz*1.2,z+tx*1.2),right=earthRoadSample(x+tz*1.2,z-tx*1.2);
 assert.equal(center.route,1);assert.equal(left.route,1);assert.equal(right.route,1);
 assert.ok(Math.abs(center.lateral)<.001);
 assert.ok(Math.abs(left.lateral-1.2)<.05);assert.ok(Math.abs(right.lateral+1.2)<.05);
 assert.ok(Math.abs(Math.hypot(center.tangentX,center.tangentZ)-1)<1e-6);
 assert.ok(earthRoadSample(b.x,b.z).along>earthRoadSample(a.x,a.z).along);
 const field=sampleEarthTerrain(x,z);
 assert.equal(field.roadAlong,center.along);assert.equal(field.roadRoute,center.route);
 for(const key of ['roadMoss','rockStrata','forestFloor','bankSediment','meadowVariation'] as const)assert.ok(field[key]>=0&&field[key]<=1);
});
