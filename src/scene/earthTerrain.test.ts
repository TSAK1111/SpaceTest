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
test('winding summit footpath descends continuously without impassable steps',()=>{
  let prev={x:-205,z:earthSummitTrailCenter(-205),h:earthTerrainHeight(-205,earthSummitTrailCenter(-205))};
  for(let x=-204;x<=earthTrailCenter(-120);x++){
    const z=earthSummitTrailCenter(x),h=earthTerrainHeight(x,z);
    assert.ok(Math.abs(h-prev.h)/Math.hypot(x-prev.x,z-prev.z)<1.05);
    assert.ok(sampleEarthTerrain(x,z).trailWeight>.90);
    prev={x,z,h};
  }
  assert.ok(prev.h<12);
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
  for(const [x,z] of [[-201,-103],[-218,-109],[-224,-124]]){
    assert.ok(sampleEarthTerrain(x,z).grassDensity>.4);
  }
});

test('lush green material palette and forest masks preserve the summit vista',async()=>{
 const {earthTerrainPigment,EARTH_SPAWN_X,EARTH_SPAWN_Z}=await import('./earthTerrain');
 const forest=sampleEarthTerrain(0,100);
 assert.ok(forest.forest>.6&&forest.grassDensity>.55);
 assert.ok(forest.moisture>=0&&forest.moisture<=1);
 assert.ok(forest.moss>=0&&forest.moss<=1&&forest.bareSoil>=0&&forest.bareSoil<=1);
 const vista=sampleEarthTerrain(-150,-130);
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
