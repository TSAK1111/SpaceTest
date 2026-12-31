import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCosmicExplosionFX, evaluateCosmicExplosion, type CosmicExplosionPhase, type CosmicExplosionFrame } from './cosmicExplosionFX';

function frame(phase:CosmicExplosionPhase, progress:number, age:number, quality=1, reducedMotion=false):CosmicExplosionFrame {
  return {phase,time:progress*4,progress,totalTime:age+8.2,blastAge:age,quality,reducedMotion,pixelRatio:1};
}

test('compression, detonation, expanding shell and remnant have distinct continuous energy envelopes',()=>{
  const before=evaluateCosmicExplosion(frame('approach',0,0));
  const compressed=evaluateCosmicExplosion(frame('collapse',1,0));
  const flash=evaluateCosmicExplosion(frame('flash',0.45,0.4));
  const early=evaluateCosmicExplosion(frame('shock',0.3,3));
  const later=evaluateCosmicExplosion(frame('shock',0.9,6));
  const nebula=evaluateCosmicExplosion(frame('nebula',0.7,11));
  const remnant=evaluateCosmicExplosion(frame('remnant',0.5,16));
  const finished=evaluateCosmicExplosion(frame('complete',1,27));
  assert.ok(compressed.radius<before.radius);
  assert.equal(compressed.core,0);
  assert.ok(flash.core>0.6&&flash.flare>0.5);
  assert.ok(later.radius>early.radius&&nebula.radius>later.radius);
  assert.ok(later.radius-early.radius<early.radius-flash.radius+120);
  assert.ok(nebula.shock<early.shock);
  assert.ok(nebula.filaments>0.4);
  assert.ok(remnant.plume>0.5);
  assert.equal(remnant.core,0);
  assert.equal(finished.active,false);
  assert.equal(finished.radius,0);
});

test('reduced motion reduces flash, while preserving expansion geometry',()=>{
  const standard=evaluateCosmicExplosion(frame('flash',0.4,0.3));
  const reduced=evaluateCosmicExplosion(frame('flash',0.4,0.3,1,true));
  assert.equal(standard.radius,reduced.radius);
  assert.ok(reduced.flare<standard.flare);
  assert.ok(reduced.core<standard.core);
});

test('rebirth fades previous nebula and presents a different expanding inner shell',()=>{
  const first=evaluateCosmicExplosion(frame('rebirth',0.2,21));
  const last=evaluateCosmicExplosion(frame('rebirth',0.95,26));
  assert.ok(first.shock>0);
  assert.ok(last.innerRadius>first.innerRadius);
  assert.equal(last.filaments,0);
  assert.equal(last.dust,0);
});

test('instances are quality bounded, deterministic, pause-safe and disposed exactly once',()=>{
  const scene=new THREE.Scene();
  const fx=createCosmicExplosionFX(scene,{seed:42});
  const soft=createCosmicExplosionFX(scene,{seed:42,softwareGl:true});
  assert.equal(fx.group.visible,false);
  const filaments=fx.group.getObjectByName('nebula-curled-filaments') as THREE.Mesh;
  const dust=fx.group.getObjectByName('shimmering-ejecta-dust') as THREE.Points;
  const softFilaments=soft.group.getObjectByName('nebula-curled-filaments') as THREE.Mesh;
  const geo=filaments.geometry as THREE.InstancedBufferGeometry;
  const field=geo.getAttribute('aDirection');
  const original=Array.from(field.array);
  fx.update(frame('shock',0.5,4,1));
  const full=geo.instanceCount;
  fx.update(frame('shock',0.5,4,0));
  assert.ok(geo.instanceCount<full);
  soft.update(frame('shock',0.5,4,1));
  assert.ok((softFilaments.geometry as THREE.InstancedBufferGeometry).instanceCount<full);
  fx.update(frame('remnant',0.5,15,1));
  assert.deepEqual(Array.from(field.array),original); // no CPU particle update / writes.
  assert.ok(dust.visible);
  const firstState=fx.group.children.map(c=>c.visible);
  fx.update(frame('remnant',0.5,15,1));
  assert.deepEqual(fx.group.children.map(c=>c.visible),firstState);
  let disposals=0;
  geo.addEventListener('dispose',()=>disposals++);
  fx.reset();
  assert.equal(fx.group.visible,false);
  assert.ok(fx.group.children.every(c=>!c.visible));
  fx.dispose();fx.dispose();soft.dispose();
  assert.equal(disposals,1);
  assert.equal(fx.group.parent,null);
  assert.equal(scene.children.length,0);
});
