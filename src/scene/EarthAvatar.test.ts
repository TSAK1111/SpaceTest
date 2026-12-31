import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createEarthAvatar,type EarthAvatarState} from './EarthAvatar';

const frame=(state:EarthAvatarState,velocityZ=0)=>({dt:.033,velocityX:0,velocityZ,yaw:.3,state,grounded:state!=='jump'&&state!=='fall'});

test('avatar has a human scale, original procedural fabric, full rig, and correct surface render state',()=>{
  const a=createEarthAvatar({softwareGl:true});
  for(let i=0;i<30;i++)a.update(frame('idle'));
  const box=new THREE.Box3().setFromObject(a.group);
  assert.ok(box.max.y>1.43&&box.max.y<1.68);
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

test('anatomical head is indexed and all eight flexible skin/cloth limbs/sleeves have normalized bone weights',()=>{
  const a=createEarthAvatar({softwareGl:true});
  const h=a.group.getObjectByName('sculpted-head-jaw-cheekbones') as THREE.Mesh;
  assert.ok(h.geometry.index&&h.geometry.index.count>10000);
  assert.ok(h.geometry.getAttribute('position').count>4000);
  const scan=a.group.getObjectByName('photo-derived-metric-face-shell') as THREE.Mesh;
  assert.ok(scan.geometry.getAttribute('position').count>468);
  assert.ok(scan.geometry.getAttribute('uv')&&scan.geometry.getAttribute('scanBlend'));
  assert.ok(a.group.getObjectByName('silver-ear-stud'));
  let skinned=0;
  a.group.traverse(o=>{
    if(!(o instanceof THREE.SkinnedMesh))return;
    skinned++;
    const weights=o.geometry.getAttribute('skinWeight');
    assert.equal(o.skeleton.bones.length,2);
    for(let k=0;k<weights.count;k++)assert.ok(Math.abs(weights.getX(k)+weights.getY(k)+weights.getZ(k)+weights.getW(k)-1)<1e-5);
  });
  assert.equal(skinned,8);
  a.dispose();
});

test('actual abrupt controller reversal and landing trigger bounded balance recovery poses',()=>{
  const a=createEarthAvatar({softwareGl:true});
  const spine=a.group.getObjectByName('avatar-spine')!,pelvis=a.group.getObjectByName('avatar-pelvis')!,left=a.group.getObjectByName('left-shoulder')!;
  for(let i=0;i<45;i++)a.update({...frame('walk',-2),yaw:0});
  const steady=left.rotation.z;
  a.update({...frame('walk',2),yaw:0});
  for(let i=0;i<5;i++)a.update({...frame('walk',2),yaw:0});
  assert.ok(Math.abs(left.rotation.z-steady)>.035,'reversal should cause a small corrective arm splay');
  for(let i=0;i<20;i++)a.update({...frame('fall'),grounded:false,verticalVelocity:-5,yaw:0});
  const before=pelvis.position.y;a.update({...frame('idle'),grounded:true,verticalVelocity:0,yaw:0});
  let min=pelvis.position.y;
  for(let i=0;i<12;i++){a.update({...frame('idle'),grounded:true,yaw:0});min=Math.min(min,pelvis.position.y);}
  assert.ok(min<before-.025,'landing compresses the knees/pelvis');
  for(let i=0;i<75;i++)a.update({...frame('idle'),grounded:true,yaw:0});
  assert.ok(pelvis.position.y>min+.025,'landing recovers');
  assert.ok(Math.abs(spine.rotation.z)<.15);
  a.dispose();
});

test('smaller proportion root preserves the scanned head world scale and ground contact',()=>{
  const a=createEarthAvatar({softwareGl:true});
  const body=a.group.getObjectByName('avatar-proportion-root')!;
  const head=a.group.getObjectByName('avatar-head')!;
  assert.ok(body.scale.x<.94&&body.scale.y<.94&&body.scale.z<.94);
  a.group.updateMatrixWorld(true);
  const hs=head.getWorldScale(new THREE.Vector3());
  assert.ok(Math.abs(hs.x-1)<.012&&Math.abs(hs.y-1)<.012&&Math.abs(hs.z-1)<.012);
  for(let i=0;i<25;i++)a.update({...frame('idle'),yaw:0});
  const box=new THREE.Box3().setFromObject(a.group);
  assert.ok(Math.abs(box.min.y)<.04);
  a.dispose();
});
test('mounted rider uses seated leg and handlebar IK without an airborne ground shadow',()=>{
  const a=createEarthAvatar({softwareGl:true});
  for(let i=0;i<40;i++)a.update({...frame('ride',-4),yaw:0,grounded:true});
  const spine=a.group.getObjectByName('avatar-spine')!,knee=a.group.getObjectByName('left-knee')!,shoulder=a.group.getObjectByName('left-shoulder')!;
  assert.ok(spine.rotation.x<-.35);
  assert.ok(knee.rotation.x<-.50);
  assert.ok(shoulder.rotation.x>.3);
  assert.equal(a.group.getObjectByName('avatar-soft-contact-shadow')!.visible,false);
  a.dispose();
});
