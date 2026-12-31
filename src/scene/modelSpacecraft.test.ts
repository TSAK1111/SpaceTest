import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildJWSTModel, buildVoyagerModel, buildCassiniModel, attachSpacecraftAndMoons } from './SpacecraftModels';

test('JWST model contains exactly 18 instanced segments and five distinct sunshield layers', () => {
  const disposables: {dispose: () => void}[] = [];
  const jwst = buildJWSTModel(disposables);
  const primary = jwst.getObjectByName('18-gold-primary-mirror-segments');
  assert.ok(primary instanceof THREE.InstancedMesh);
  assert.equal(primary.count, 18);
  assert.equal(jwst.children.filter(c => c.name.startsWith('sunshield-kapton-layer-')).length, 5);
  const matrix = new THREE.Matrix4();
  const positions = new Set<string>();
  for (let i = 0; i < primary.count; ++i) {
    primary.getMatrixAt(i, matrix);
    positions.add(matrix.elements.slice(12, 15).join(','));
  }
  assert.equal(positions.size, 18);
  disposables.forEach(d => d.dispose());
});

test('Voyager and Cassini retain distinct, detailed hardware geometry', () => {
  const resources: {dispose: () => void}[] = [];
  const voyager = buildVoyagerModel(resources), cassini = buildCassiniModel(resources);
  assert.ok(voyager.getObjectByName('golden-record'));
  assert.ok(voyager.getObjectByName('rtg-3'));
  assert.ok(voyager.getObjectByName('magnetometer-terminal'));
  assert.ok(cassini.getObjectByName('huygens-entry-capsule'));
  assert.ok(cassini.getObjectByName('cassini-high-gain-antenna'));
  assert.equal(cassini.children.filter(c => c.name === 'main-propulsion-nozzle').length, 2);
  for (const model of [voyager, cassini]) {
    const box = new THREE.Box3().setFromObject(model);
    assert.ok(box.getSize(new THREE.Vector3()).length() > 1);
    assert.ok(Number.isFinite(box.min.x + box.max.x));
  }
  resources.forEach(d => d.dispose());
});

test('satellite pack updates, pauses and disposes reliably, moons remain visible separately', () => {
  const scene = new THREE.Scene();
  const planets = new Map<string, {mesh: THREE.Object3D; data: {radius: number}}>();
  for (const [name, radius] of [['earth', 3], ['jupiter', 10], ['saturn', 8]] as const) {
    const p = new THREE.Group(); scene.add(p);
    planets.set(name, {mesh: p, data: {radius}});
  }
  const pack = attachSpacecraftAndMoons(scene, planets);
  assert.equal(pack.jupiterMoonsPivot.children.length, 4);
  const io = pack.jupiterMoonsPivot.getObjectByName('io') as THREE.Mesh;
  const europa = pack.jupiterMoonsPivot.getObjectByName('europa') as THREE.Mesh;
  assert.ok(io && europa);
  const ioMat = io.material as THREE.MeshStandardMaterial;
  const europaMat = europa.material as THREE.MeshStandardMaterial;
  assert.ok(ioMat.map instanceof THREE.DataTexture && ioMat.bumpMap instanceof THREE.DataTexture);
  assert.ok(europaMat.map instanceof THREE.DataTexture);
  assert.notDeepEqual(ioMat.map.image.data, europaMat.map.image.data);
  const phase = pack.jwstPivot.rotation.y;
  pack.update(1, true);
  assert.equal(pack.jwstPivot.rotation.y, phase);
  pack.update(1, false);
  assert.ok(pack.jwstPivot.rotation.y > phase);
  pack.setSpacecraftVisible(false);
  assert.equal(pack.jwstPivot.visible, false);
  assert.equal(pack.jupiterMoonsPivot.visible, true);
  pack.dispose();
  pack.dispose(); // cleanup is idempotent.
  assert.equal(pack.jwstPivot.parent, null);
  assert.equal(pack.jupiterMoonsPivot.parent, null);
});

test('spacecraft surface detail uses mipmapped original insulation and bounded batched hardware',()=>{
  const resources:{dispose:()=>void}[]=[];
  const jwst=buildJWSTModel(resources),voyager=buildVoyagerModel(resources),cassini=buildCassiniModel(resources);
  for(const [model,name,count] of [
    [jwst,'sunshield-tension-edges',36],
    [jwst,'mirror-segment-actuator-truss',54],
    [voyager,'voyager-rtg-cooling-fins',15],
    [cassini,'cassini-rtg-cooling-fins',15]
  ] as const){
    const mesh=model.getObjectByName(name);
    assert.ok(mesh instanceof THREE.InstancedMesh);
    assert.equal(mesh.count,count);
    const m=new THREE.Matrix4();
    for(let i=0;i<count;i++){mesh.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite));}
  }
  const membrane=jwst.getObjectByName('sunshield-kapton-layer-1') as THREE.Mesh;
  const material=membrane.material as THREE.MeshStandardMaterial;
  assert.ok(membrane.geometry.hasAttribute('uv'));
  assert.ok(material.map instanceof THREE.DataTexture&&material.map.generateMipmaps);
  let disposed=0;material.map.addEventListener('dispose',()=>disposed++);
  resources.forEach(r=>r.dispose());assert.equal(disposed,1);
});
