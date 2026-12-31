import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildWingGeometry,createEarthFauna} from './EarthFauna';
test('wildlife uses finite folded wing geometry and updates without new meshes',()=>{
  for(const butterfly of [true,false]){const g=buildWingGeometry(butterfly);assert.equal(g.positions.length/3,g.bend.length);assert.equal(g.bend.length,g.tone.length);assert.ok(g.positions.every(Number.isFinite));}
  const fx=createEarthFauna(()=>184),original=fx.group.children.slice();
  const birds=fx.group.getObjectByName('valley-bird-flock') as THREE.InstancedMesh;
  fx.update(1,-205,-108,1,.2,0,'high');assert.equal(birds.count,22);assert.equal(birds.visible,true);
  fx.update(2,-205,-108,1,.8,.95,'low');assert.equal(birds.count,9);assert.equal(birds.visible,false);
  assert.deepEqual(fx.group.children,original);
  fx.dispose();assert.equal(fx.group.children.length,0);
});
