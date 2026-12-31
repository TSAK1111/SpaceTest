import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createEarthScooter,EARTH_SCOOTER_SEAT} from './EarthScooter';

test('classic scooter has human-scale shell, wheels, saddle, controls and steering pivot',()=>{
  const s=createEarthScooter({softwareGl:true});
  const b=new THREE.Box3().setFromObject(s.group),size=b.getSize(new THREE.Vector3());
  assert.ok(size.z>1.5&&size.z<2.1&&size.y>1&&size.y<1.4);
  assert.ok(Math.abs(b.min.y)<.045);
  assert.ok(EARTH_SCOOTER_SEAT.y>.6&&EARTH_SCOOTER_SEAT.y<.9);
  for(const name of ['front-steering-pivot','front-wheel-spin','rear-wheel-spin','classic-curved-cognac-saddle','round-headlight-glass','folding-side-stand','mint-curved-front-leg-shield'])assert.ok(s.group.getObjectByName(name));
  const scene=new THREE.Scene();scene.add(s.group);
  s.dispose();s.dispose();assert.equal(s.group.parent,null);
});
test('real traversal updates steering, wheel roll, visibility and occupied stand',()=>{
  const s=createEarthScooter();
  const steering=s.group.getObjectByName('front-steering-pivot')!,wheel=s.group.getObjectByName('front-wheel-spin')!,stand=s.group.getObjectByName('folding-side-stand')!;
  for(let i=0;i<12;i++)s.update({dt:.033,x:3,y:7,z:-5,yaw:.8,speed:5,steer:.6,occupied:true});
  assert.ok(steering.rotation.y<-.20);assert.notEqual(wheel.rotation.x,0);assert.ok(stand.rotation.x>1);
  assert.deepEqual(s.group.position.toArray(),[3,7,-5]);assert.equal(s.group.rotation.y,.8);
  s.update({dt:.1,x:3,y:7,z:-5,yaw:.8,speed:0,steer:0,occupied:false,visible:false});
  assert.equal(s.group.visible,false);
  for(let i=0;i<20;i++)s.update({dt:.033,x:3,y:7,z:-5,yaw:.8,speed:0,steer:0,occupied:false,visible:false});
  assert.ok(stand.rotation.x<.02);
  s.dispose();
});

test('suspension responds to height and speed while wheel contact remains bounded',()=>{
  const s=createEarthScooter(),chassis=s.group.getObjectByName('sprung-scooter-chassis')!,front=s.group.getObjectByName('front-steering-pivot')!;
  let min=0,max=0;for(let i=0;i<45;i++){s.update({dt:.033,x:0,y:1+Math.sin(i*.2)*.045,z:-i*.1,yaw:0,speed:4,steer:.3,occupied:true});min=Math.min(min,chassis.position.y);max=Math.max(max,chassis.position.y);}
  assert.ok(max-min>.001&&Math.abs(min)<.05&&Math.abs(max)<.05);
  assert.equal(front.position.y,.57);
  for(let i=0;i<12;i++)s.update({dt:.033,x:0,y:1,z:0,yaw:0,speed:0,steer:1,occupied:true,pivoting:true});
  assert.ok(front.rotation.y<-.55);s.dispose();
});
