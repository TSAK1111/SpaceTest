import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {createEarthWorldModels,createDeciduousGeometry,createPineGeometry,createAlpineBoulderGeometry,sampleAlpineTreeCell} from './EarthWorldModels';
import {sampleEarthTerrain} from './earthTerrain';

test('pine and deciduous meshes are distinct detailed organic geometries with finite normals',()=>{
  const pine=createPineGeometry(33),pineFar=createPineGeometry(33,true),decid=createDeciduousGeometry(12),rock=createAlpineBoulderGeometry();
  for(const geometry of [pine,pineFar,decid,rock]){
    assert.ok(geometry.getAttribute('position').count>40);
    assert.equal(geometry.getAttribute('position').count,geometry.getAttribute('color').count);
    assert.ok(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite));
  }
  assert.ok(pine.getAttribute('position').count>pineFar.getAttribute('position').count);
  assert.notDeepEqual(pine.getAttribute('position').array,decid.getAttribute('position').array);
  [pine,pineFar,decid,rock].forEach(g=>g.dispose());
});

test('tree locations persist deterministically and never occupy the trail, water or habitat pad',()=>{
  let n=0;
  const options={sample:sampleEarthTerrain};
  for(let z=-25;z<=25;z++)for(let x=-25;x<=25;x++){
    const t=sampleAlpineTreeCell(x,z,options);
    if(!t)continue;n++;
    assert.deepEqual(t,sampleAlpineTreeCell(x,z,options));
    const s=sampleEarthTerrain(t.x,t.z);
    assert.ok(s.waterDepth<=.035&&s.riverDistance>=2.1&&s.trailWeight<=.21);
    assert.ok(Math.hypot(t.x,t.z)>=10);
    assert.ok(Math.abs(t.x-14)>=10.2||Math.abs(t.z+30)>=10.4);
  }
  assert.ok(n>80);
});

test('landmark has human-scale habitable deck and graded exterior stairs, walls and solar hardware block',()=>{
  const fx=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:true});
  const scene=new THREE.Scene();scene.add(fx.group);
  const deck=fx.walkableHeight(14,-26);
  const stairsHigh=fx.walkableHeight(14,-25.0),stairsLow=fx.walkableHeight(14,-23.0);
  assert.ok(deck!==null&&stairsHigh!==null&&stairsLow!==null);
  assert.ok(deck!>stairsHigh!&&stairsHigh!>stairsLow!);
  assert.equal(fx.walkableHeight(0,0),null);
  assert.equal(fx.isBlocked(14,-30),true);
  assert.equal(fx.isBlocked(14+6.45,-30.65),true);
  assert.equal(fx.isBlocked(14,-25),false);
  assert.equal(fx.isBlocked(0,0),false);
  const habitat=fx.group.getObjectByName('aurora-alpine-research-habitat');
  assert.ok(habitat?.getObjectByName('observatory-rotating-dome'));
  assert.ok(habitat?.getObjectByName('habitat-batched-hardware-photovoltaic-glass'));
  assert.ok(habitat?.getObjectByName('habitat-batched-hardware-solar-control-glazing'));
  const old=habitat!.position.clone();
  fx.update(12,-8,4,.2);
  assert.equal(habitat!.position.x,old.x-12);
  assert.equal(habitat!.position.z,old.z+8);
  const pine=fx.group.getObjectByName('alpine-pine-near-instanced') as THREE.InstancedMesh;
  assert.ok(pine.count>0&&pine.count<=pine.instanceMatrix.count);
  const colliders=[];for(let z=-20;z<20;z++)for(let x=-20;x<20;x++){const t=sampleAlpineTreeCell(x,z,{sample:sampleEarthTerrain});if(t&&Math.hypot(t.x-12,t.z+8)<30)colliders.push(t)}
  assert.ok(colliders.length>0&&colliders.every(t=>fx.isBlocked(t.x,t.z)));
  let disposed=0;pine.geometry.addEventListener('dispose',()=>disposed++);
  fx.dispose();fx.dispose();
  assert.equal(disposed,1);assert.equal(fx.group.parent,null);
});
