import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createEarthAvatar,type EarthAvatarState} from './EarthAvatar';

const frame=(state:EarthAvatarState,velocityZ=0)=>({dt:.033,velocityX:0,velocityZ,yaw:.3,state,grounded:state!=='jump'&&state!=='fall'});

test('avatar has a human scale, original procedural fabric, full rig, and correct surface render state',()=>{
  const a=createEarthAvatar({softwareGl:true});
  for(let i=0;i<30;i++)a.update(frame('idle'));
  const box=new THREE.Box3().setFromObject(a.group);
  assert.ok(box.max.y>1.60&&box.max.y<1.80);
  assert.ok(Math.abs(box.min.y)<.035);
  for(const name of ['avatar-head','avatar-spine','left-shoulder','right-elbow','left-wrist','right-hip','left-knee','right-ankle'])assert.ok(a.group.getObjectByName(name));
  let meshes=0;const fabric=new Set<string>();
  a.group.traverse(o=>{
    if(o instanceof THREE.Mesh){
      meshes++;if(o.name==='avatar-soft-contact-shadow'){assert.ok(o.renderOrder>8);return;}assert.ok(o.renderOrder>=9);
      const m=o.material as THREE.MeshStandardMaterial;
      assert.ok(m.transparent&&m.depthWrite&&m.depthTest);
      if(m.map){assert.ok(m.map instanceof THREE.DataTexture);fabric.add(m.name);}
    }
  });
  assert.ok(meshes<65&&meshes>20);
  assert.ok(fabric.has('forest-green-knit-polo')&&fabric.has('indigo-denim-shorts'));
  a.dispose();
});

test('grounded gait, sprint, crouch, jumps, falls and swimming change the rig smoothly',()=>{
  const a=createEarthAvatar();
  const hip=a.group.getObjectByName('left-hip')!,pelvis=a.group.getObjectByName('avatar-pelvis')!;
  const start=hip.rotation.x;let min=Infinity,max=-Infinity;
  for(let i=0;i<55;i++){
    a.update(frame('walk',-1.8));min=Math.min(min,hip.rotation.x);max=Math.max(max,hip.rotation.x);
  }
  assert.ok(max-min>.25);
  assert.ok(Math.abs(a.group.rotation.y-.3)<1e-6);
  for(const state of ['sprint','crouch','jump','fall','swim','idle'] as const){
    for(let i=0;i<40;i++)a.update({...frame(state,state==='sprint'?-4:-1),verticalVelocity:2});
    a.group.traverse(o=>{assert.ok(o.position.toArray().every(Number.isFinite));assert.ok([o.rotation.x,o.rotation.y,o.rotation.z].every(Number.isFinite));});
    if(state==='crouch')assert.ok(pelvis.position.y<.75);
    if(state==='swim')assert.ok(Math.abs(a.group.getObjectByName('avatar-spine')!.rotation.x)>.7);
  }
  assert.ok(Math.abs(hip.rotation.x-start)<.2);
  const s=new THREE.Scene();s.add(a.group);let disposed=0;
  a.group.traverse(o=>{if(o instanceof THREE.Mesh&&o.name.includes('sculpted-head'))o.geometry.addEventListener('dispose',()=>disposed++);});
  a.dispose();a.dispose();assert.equal(a.group.parent,null);
  assert.equal(disposed,1);
});

test('anatomical head is indexed and all six flexible skin/cloth limbs have normalized bone weights',()=>{
  const a=createEarthAvatar({softwareGl:true});
  const h=a.group.getObjectByName('sculpted-head-jaw-cheekbones') as THREE.Mesh;
  assert.ok(h.geometry.index&&h.geometry.index.count>20000);
  assert.ok(h.geometry.getAttribute('position').count>4000);
  assert.ok(a.group.getObjectByName('silver-ear-stud'));
  let skinned=0;
  a.group.traverse(o=>{
    if(!(o instanceof THREE.SkinnedMesh))return;
    skinned++;
    const weights=o.geometry.getAttribute('skinWeight');
    assert.equal(o.skeleton.bones.length,2);
    for(let k=0;k<weights.count;k++)assert.ok(Math.abs(weights.getX(k)+weights.getY(k)+weights.getZ(k)+weights.getW(k)-1)<1e-5);
  });
  assert.equal(skinned,6);
  a.dispose();
});
