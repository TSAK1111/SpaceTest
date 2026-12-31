import assert from 'node:assert/strict';
import { test } from 'node:test';
import { terrainHeightAt } from './RealSurfaceHorizon';
import { SURFACE_PROFILES } from './surfaceProfiles';

test('lunar terrain is deterministic and finite',()=>{
  for(const [x,z] of [[0,0],[14,-30],[-120,80],[1500,2450]]){
    const a=terrainHeightAt(x,z,SURFACE_PROFILES.moon);
    assert.ok(Number.isFinite(a));
    assert.equal(a,terrainHeightAt(x,z,SURFACE_PROFILES.moon));
  }
});
test('lunar crater terrain is continuous across procedural grid boundaries',()=>{
  for(let x=-304;x<=304;x+=76)for(let z=-300;z<=300;z+=11){
    const a=terrainHeightAt(x-.001,z,SURFACE_PROFILES.moon);
    const b=terrainHeightAt(x+.001,z,SURFACE_PROFILES.moon);
    assert.ok(Math.abs(a-b)<0.04,`boundary ${x}, ${z}`);
  }
});
test('landing area has distinct lower relief and craters remain beyond it',()=>{
  const near=terrainHeightAt(14,-30,SURFACE_PROFILES.moon);
  let min=Infinity,max=-Infinity;
  for(let x=100;x<300;x+=4)for(let z=-250;z<-50;z+=4){
    const h=terrainHeightAt(x,z,SURFACE_PROFILES.moon);min=Math.min(min,h);max=Math.max(max,h);
  }
  assert.ok(Math.abs(near)<1 && max-min>3);
});
