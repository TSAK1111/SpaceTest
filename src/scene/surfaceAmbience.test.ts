import test from 'node:test';
import assert from 'node:assert/strict';
import { surfaceAmbientPreset, surfaceStormPulse, createSurfaceAmbience } from './surfaceAmbience';
import { SURFACE_PROFILES } from './surfaceProfiles';

test('vacuum surfaces contain research instrumentation but no airborne material',()=>{
  for(const id of ['moon','mercury']){
    const p=surfaceAmbientPreset(SURFACE_PROFILES[id]);
    assert.equal(p.kind,'vacuum');
    assert.equal(p.particles+p.wisps,0);
    assert.equal(p.research,true);
  }
});
test('Earth, Mars, and cloud decks have distinct scale and wind',()=>{
  const earth=surfaceAmbientPreset(SURFACE_PROFILES.earth);
  const mars=surfaceAmbientPreset(SURFACE_PROFILES.mars);
  const jupiter=surfaceAmbientPreset(SURFACE_PROFILES.jupiter);
  assert.equal(earth.grass,true);assert.equal(mars.grass,false);
  assert.equal(mars.kind,'dust');assert.equal(jupiter.kind,'cloud');
  assert.ok(jupiter.height>mars.height && mars.speed>earth.speed);
  assert.ok(surfaceAmbientPreset(SURFACE_PROFILES.pluto).particles<mars.particles);
});
test('storm pulse bounded and infrequent, without fast strobing',()=>{
  let above=0;
  let prev=0;
  let transitions=0;
  for(let t=0;t<120;t+=.05){
    const {strength,bearing}=surfaceStormPulse(t,'jupiter');
    assert.ok(strength>=0&&strength<=.62);
    assert.ok(bearing>=0&&bearing<Math.PI*2);
    if(strength>.1){above++;if(prev<=.1)transitions++;}
    prev=strength;
  }
  assert.ok(above>0 && above<240);
  assert.ok(transitions>=1&&transitions<=6);
});
test('ambient objects are bounded and reused; disposal removes every child',()=>{
  const earth=createSurfaceAmbience(SURFACE_PROFILES.earth,()=>0);
  const original=earth.group.children.slice();
  for(let i=0;i<40;i++)earth.update(i*.1,i*3,-i*3,0,.9);
  assert.deepEqual(earth.group.children,original);
  earth.dispose();
  assert.equal(earth.group.children.length,0);
  const moon=createSurfaceAmbience(SURFACE_PROFILES.moon,()=>0);
  moon.update(2,0,0,0,.8);
  assert.equal(moon.group.children.length,1);
  assert.equal(moon.group.children[0].name,'surface-research-rover');
  moon.dispose();
});

test('grass clumps have tapered, varied multi-segment blades and aligned shader attributes', async()=>{
  const {buildGrassClump}=await import('./surfaceAmbience');
  const clump=buildGrassClump(7);
  assert.equal(clump.positions.length/3,clump.tips.length);
  assert.equal(clump.tips.length,clump.tones.length);
  assert.equal(clump.tips.length,clump.folds.length);
  assert.equal(clump.tips.length,7*10*3);
  assert.ok(clump.positions.every(Number.isFinite));
  assert.equal(Math.min(...clump.tips),0);
  assert.equal(Math.max(...clump.tips),1);
  assert.ok(new Set(clump.tones).size>3);
});

test('paper meadow contains folded blossoms in the same bounded instanced geometry',async()=>{
  const {buildPaperMeadow,buildGrassClump}=await import('./surfaceAmbience');
  const meadow=buildPaperMeadow(7),base=buildGrassClump(7);
  assert.ok(meadow.positions.length>base.positions.length);
  assert.equal(meadow.positions.length/3,meadow.tips.length);
  assert.equal(meadow.tips.length,meadow.tones.length);
  assert.equal(meadow.tips.length,meadow.folds.length);
  assert.ok(meadow.tones.some(t=>t>1.2));
  assert.ok(meadow.positions.every(Number.isFinite));
  assert.ok(Math.max(...meadow.positions.filter((_,i)=>i%3===1))>.49);
});

test('Earth vegetation detail reduces and restores the actual meadow instance budget',async()=>{
  const THREE=await import('three');
  const earth=createSurfaceAmbience(SURFACE_PROFILES.earth,()=>0);
  const mesh=earth.group.getObjectByName('surface-earth-paper-meadow') as InstanceType<typeof THREE.InstancedMesh>;
  earth.update(0,-150,-80,0,1,.2,0,'high');
  const high=mesh.count;
  earth.update(1,-150,-80,0,.5,.9,.8,'low');
  assert.ok(high>0&&mesh.count<high);
  earth.update(2,-150,-80,0,1,0,0,'high');
  assert.equal(mesh.count,high);
  earth.dispose();
});
