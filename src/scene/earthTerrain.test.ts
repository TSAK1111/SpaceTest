import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EARTH_WATER_LEVEL,EARTH_WAYPOINTS,earthRiverCenter,earthRiverHalfWidth,earthRiverDistance,earthTerrainHeight,earthTrailCenter,earthWaterDepth,sampleEarthTerrain} from './earthTerrain';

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
test('refuge pad is flat dry, and valley reaches dramatic mountain elevations',()=>{
  for(let x=8;x<=20;x+=2)for(let z=-34;z<=-26;z+=2)assert.ok(Math.abs(earthTerrainHeight(x,z)-5.05)<.15);
  assert.ok(earthTerrainHeight(0,0)>EARTH_WATER_LEVEL+1);
  let highest=0,lowest=Infinity;
  for(let x=-450;x<=500;x+=12)for(let z=-480;z<=480;z+=12){const h=earthTerrainHeight(x,z);highest=Math.max(highest,h);lowest=Math.min(lowest,h);}
  assert.ok(highest>170);assert.ok(lowest<0);
});
test('all recommended Earth landmarks are on traversable dry land',()=>{
  for(const p of EARTH_WAYPOINTS)assert.equal(earthWaterDepth(p.x,p.z),0,p.label);
});
