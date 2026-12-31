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

test('calm evening fireflies are budgeted and vanish in storms',()=>{
  const fx=createEarthFauna(()=>184);
  const stars=fx.group.getObjectByName('calm-evening-fireflies') as THREE.Points;
  fx.update(1,-197,-108,.18,.1,0,'low');
  assert.ok(stars.visible);assert.equal(stars.geometry.drawRange.count,8);
  fx.update(2,-197,-108,.18,.8,.8,'high');assert.equal(stars.visible,false);
  fx.dispose();
});

test('warm weather dragonflies are budgeted and wildlife respects settled snow',()=>{
 const fx=createEarthFauna(()=>184);
 const dragon=fx.group.getObjectByName('meadow-dragonflies') as THREE.InstancedMesh;
 const butterfly=fx.group.getObjectByName('meadow-butterflies') as THREE.InstancedMesh;
 fx.update(1,-197,-108,.9,.1,0,'low',0,0);assert.ok(dragon.visible);assert.equal(dragon.count,3);
 fx.update(2,-197,-108,.9,.1,0,'high',0,.7);assert.equal(dragon.visible,false);assert.equal(butterfly.visible,false);
 fx.dispose();
});
