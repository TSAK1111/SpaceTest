import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {createCinematicHeroDetail,heroRingDensity,heroSphereSegments,shouldUseCinematicHero,type HeroPlanetRuntime} from './cinematicHeroDetail';
import {PlanetaryRingShader} from '../shaders/cinematicShaders';

function makeBody(id:string,radius:number){
  const root=new THREE.Group();
  const base=new THREE.SphereGeometry(radius,36,24);
  const material=new THREE.MeshStandardMaterial({color:0x93a6b8});
  const spin=new THREE.Mesh(base,material);
  spin.name='surface-'+id;root.add(spin);
  return {root,spin,base,material,data:{radius},runtime:{mesh:root,spinMesh:spin,data:{radius}}};
}
test('cinematic detail only upgrades selected close target and restores exact scene assets',()=>{
  const mars=makeBody('mars',4),earth=makeBody('earth',6),moon=makeBody('moon',.6);
  const maps=new Map<string,HeroPlanetRuntime>([['mars',mars.runtime],['earth',earth.runtime],['moon',moon.runtime]]);
  const fx=createCinematicHeroDetail(maps,{softwareGl:true});
  fx.update('mars',false,1,10);
  assert.equal(mars.spin.geometry,mars.base);
  assert.equal(mars.spin.material,mars.material);
  fx.update('mars',true,.75,10);
  assert.notEqual(mars.spin.geometry,mars.base);
  assert.notEqual(mars.spin.material,mars.material);
  assert.equal(earth.spin.geometry,earth.base);
  const hero=mars.spin.geometry as THREE.SphereGeometry;
  assert.ok(hero.parameters.widthSegments>mars.base.parameters.widthSegments);
  fx.update('earth',true,1,25);
  assert.equal(mars.spin.geometry,mars.base);
  assert.equal(mars.spin.material,mars.material);
  assert.notEqual(earth.spin.geometry,earth.base);
  fx.update('earth',true,1,200);
  assert.equal(earth.spin.geometry,earth.base);
  fx.update('moon',true,1,1.5); // eviction of the oldest entry keeps memory bounded
  assert.notEqual(moon.spin.geometry,moon.base);
  fx.dispose();
  assert.equal(moon.spin.geometry,moon.base);
  assert.equal(moon.spin.material,moon.material);
  assert.equal(mars.spin.children.some(c=>c.name==='cinematic-grazing-limb-scattering'),false);
});

test('late-loaded maps propagate into hero without destroying original texture ownership',()=>{
  const planet=makeBody('earth',6);
  const fx=createCinematicHeroDetail(new Map([['earth',planet.runtime]]));
  fx.update('earth',true,1,20);
  const hero=planet.spin.material as THREE.MeshStandardMaterial;
  const map=new THREE.DataTexture(new Uint8Array([120,190,210,255]),1,1);
  planet.material.map=map;
  fx.update('earth',true,1,20);
  assert.equal(hero.map,map);
  let disposed=0;
  map.addEventListener('dispose',()=>disposed++);
  fx.dispose();
  assert.equal(planet.spin.material,planet.material);
  assert.equal(planet.material.map,map);
  assert.equal(disposed,0);
});

test('cinematic rings preserve artwork, Cassini gaps, normal dust state and original shader exactly',()=>{
  const saturn=makeBody('saturn',14.5);
  const ringGeo=new THREE.RingGeometry(22,35,128,4);
  const texture=new THREE.DataTexture(new Uint8Array([160,170,150,255]),1,1);
  const mat=new THREE.ShaderMaterial({uniforms:{uRingTexture:{value:texture},uSunPosition:{value:new THREE.Vector3()},
    uPlanetCenter:{value:new THREE.Vector3()},uPlanetRadius:{value:14.5},uRingOpacity:{value:.8},uRingTint:{value:new THREE.Vector3(1,1,1)},uTime:{value:0}},
    vertexShader:PlanetaryRingShader.vertexShader,fragmentShader:PlanetaryRingShader.fragmentShader,side:THREE.DoubleSide});
  const ring=new THREE.Mesh(ringGeo,mat);ring.name='saturn-ring';saturn.root.add(ring);
  const dust=new THREE.Object3D();dust.name='saturn-ring-dust';saturn.root.add(dust);
  const fx=createCinematicHeroDetail(new Map([['saturn',saturn.runtime]]),{softwareGl:true});
  const oldShader=mat.fragmentShader;
  fx.update('saturn',true,.8,45,0);
  assert.notEqual(ring.geometry,ringGeo);assert.notEqual(mat.fragmentShader,oldShader);
  assert.equal(mat.uniforms.uRingTexture.value,texture);
  assert.equal(dust.visible,false);
  const points=ring.getObjectByName('cinematic-ring-ice-grains') as THREE.Points;
  assert.ok(points.visible&&points.geometry.drawRange.count>100);
  assert.ok(heroRingDensity('saturn',.72)<.02&&heroRingDensity('saturn',.85)<.03&&heroRingDensity('saturn',.61)>.9);
  fx.reset();
  assert.equal(ring.geometry,ringGeo);assert.equal(mat.fragmentShader,oldShader);assert.equal(dust.visible,true);
  assert.equal(points.visible,false);assert.equal(mat.uniforms.uHeroRingQuality,undefined);
  fx.dispose();
  assert.equal(points.parent,null);
});

test('hero budgets are finite and software LOD is lower than desktop',()=>{
  assert.ok(heroSphereSegments('earth',true)<heroSphereSegments('earth',false));
  assert.ok(heroSphereSegments('mars',true)<heroSphereSegments('mars',false));
  assert.equal(shouldUseCinematicHero(2,1000),false);
  assert.equal(shouldUseCinematicHero(2,4),true);
  assert.equal(shouldUseCinematicHero(2,NaN),false);
});
