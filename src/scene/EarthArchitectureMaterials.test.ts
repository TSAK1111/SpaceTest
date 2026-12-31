import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createArchitectureMaterials,generateArchitectureSurface} from './EarthArchitectureMaterials';

test('original architecture texture sets are deterministic, varying and repeatable with packed roughness/height',()=>{
  for(const kind of ['timber','masonry','plaster','slate','metal','weave','solar'] as const){
    const a=generateArchitectureSurface(kind,64),b=generateArchitectureSurface(kind,64);
    const bytes=a.albedo.image.data;
    assert.deepEqual(bytes,b.albedo.image.data);
    assert.ok(new Set(bytes).size>10,kind);
    assert.ok(new Set(a.relief.image.data).size>8,kind);
    assert.equal(a.albedo.colorSpace,THREE.SRGBColorSpace);
    assert.equal(a.relief.colorSpace,THREE.NoColorSpace);
    assert.equal(a.albedo.wrapS,THREE.RepeatWrapping);
    assert.equal(a.relief.wrapT,THREE.RepeatWrapping);
    assert.ok(a.metres>0&&a.depth>0);
    a.albedo.dispose();a.relief.dispose();b.albedo.dispose();b.relief.dispose();
  }
});
test('shared metric surface leases preserve live maps until last release',()=>{
  const a=createArchitectureMaterials(true),b=createArchitectureMaterials(true);
  const x=a.apply(new THREE.MeshStandardMaterial(),'timber'),y=b.apply(new THREE.MeshStandardMaterial(),'timber');
  assert.equal(x.map,y.map);assert.equal(x.bumpMap,x.roughnessMap);assert.equal((x.map!.image as {width:number}).width,256);
  let d=0;x.map!.addEventListener('dispose',()=>d++);
  a.dispose();a.dispose();assert.equal(d,0);b.dispose();assert.equal(d,1);
  x.dispose();y.dispose();
});
