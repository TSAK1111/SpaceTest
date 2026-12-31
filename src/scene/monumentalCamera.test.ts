import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {sampleMonumentalPose,sphereFramingDistance,framingRadius,radialCameraStep,adaptiveFreeFlightSpeed,collisionSafeCameraStep,sampleSystemPose,SOLAR_SYSTEM_FRAME_RADIUS} from './monumentalCamera';
import {getBodySafeCameraRadius,getPlanetCameraProfile} from '../utils/astronomy';
const c={id:'earth',center:new THREE.Vector3(168,0,0),aspect:16/9,moon:new THREE.Vector3(186.5,0,0),axis:new THREE.Vector3(.42,.91,0).normalize()};
function projection(p:ReturnType<typeof sampleMonumentalPose>,aspect:number){
  const cam=new THREE.PerspectiveCamera(p.fov,aspect,p.near,75000);
  cam.position.copy(p.position);cam.up.copy(p.up);cam.lookAt(p.target);cam.updateMatrixWorld();return cam;
}
test('sphere fits 88–94% of limiting screen dimension regardless of orientation',()=>{
  for(const aspect of [.5625,1,16/9,2.39])for(const id of ['earth','moon','mars','saturn','sun']){
    const center=id==='sun'?new THREE.Vector3():c.center,pose=sampleMonumentalPose('DEFAULT',{...c,id,center,aspect});
    const dist=pose.position.distanceTo(center),r=framingRadius(id);
    const ndc=Math.tan(Math.asin(r/dist))/(Math.tan(THREE.MathUtils.degToRad(pose.fov/2))*Math.min(1,aspect));
    assert.ok(ndc>.80&&ndc<.93,`${id}, ${aspect}, ${ndc}`);
    assert.ok(dist>getBodySafeCameraRadius(id));
  }
});
test('close orbit targets the geometric horizon instead of the disk center',()=>{
  const p=sampleMonumentalPose('LOW_ORBIT',c),r=getPlanetCameraProfile('earth').visualRadius;
  const center=c.center.clone().sub(p.position).normalize();
  const view=p.target.clone().sub(p.position).normalize();
  const limb=Math.asin(r/p.position.distanceTo(c.center));
  assert.ok(Math.abs(center.angleTo(view)-limb)<THREE.MathUtils.degToRad(6));
  assert.ok(p.position.distanceTo(c.center)<r*1.6);
});
test('tilted polar and ring cameras stay clear and follow real tilt axis',()=>{
  const k={...c,id:'saturn',axis:new THREE.Vector3(.70,.5,.2).normalize()};
  for(let i=0;i<100;i++){
    const ring=sampleMonumentalPose('RINGS',{...k,time:i});
    assert.ok(ring.position.clone().sub(k.center).dot(k.axis)>4);
    assert.ok(ring.position.distanceTo(k.center)>getBodySafeCameraRadius('saturn'));
    const pole=sampleMonumentalPose('POLE',{...k,time:i,hemisphere:'south'});
    assert.ok(pole.position.clone().sub(k.center).normalize().dot(k.axis)<-.85);
    const drone=sampleMonumentalPose('DRONE',{...k,time:i});
    assert.ok(drone.position.distanceTo(k.center)>getBodySafeCameraRadius('saturn'));
  }
});
test('aligned eclipse targets planet with star behind; Earthrise shows foreground Moon and Earth',()=>{
  const p=sampleMonumentalPose('ECLIPSE',c);
  assert.ok(c.center.clone().sub(p.position).angleTo(p.target.clone().sub(p.position))<.02);
  const moon=sampleMonumentalPose('EARTHRISE',c),cam=projection(moon,c.aspect);
  assert.ok(moon.position.distanceTo(c.moon)>getBodySafeCameraRadius('moon'));
  const earthNdc=c.center.clone().project(cam);
  assert.ok(Math.abs(earthNdc.x)<.5&&Math.abs(earthNdc.y)<.6);
  const moonNdc=c.moon.clone().project(cam);
  assert.ok(moonNdc.y<earthNdc.y);
});
test('antipodal target-relative camera glide stays outside sphere at all intermediate times',()=>{
  const center=new THREE.Vector3(8,1,-4),from=center.clone().add(new THREE.Vector3(7,0,0)),to=center.clone().add(new THREE.Vector3(-8,0,0));
  for(let i=0;i<=100;i++)assert.ok(radialCameraStep(from,to,center,6,i/100).distanceTo(center)>=6-1e-6);
  assert.ok(radialCameraStep(from,to,center,6,1).distanceTo(to)<1e-6);
});
test('free-flight adapts to clearance and cannot tunnel through small bodies',()=>{
  assert.ok(adaptiveFreeFlightSpeed(7,.1)<3);
  assert.ok(adaptiveFreeFlightSpeed(7,100)>50);
  assert.ok(adaptiveFreeFlightSpeed(7,1e5,true)>adaptiveFreeFlightSpeed(7,1e5));
  const from=new THREE.Vector3(-50,0,0),to=new THREE.Vector3(50,0,0);
  const safe=collisionSafeCameraStep(from,to,[{center:new THREE.Vector3(),radius:.85}]);
  assert.ok(safe.x<-.85&&safe.x>-.851);
});
test('whole-system framing contains outer orbit for wide and portrait displays',()=>{
  for(const aspect of [.5625,1,16/9,2.39])for(const flat of [true,false]){
    const p=sampleSystemPose(aspect,flat,8),cam=projection(p,aspect);
    for(let i=0;i<360;i+=3){
      const a=THREE.MathUtils.degToRad(i),v=new THREE.Vector3(Math.cos(a)*SOLAR_SYSTEM_FRAME_RADIUS,0,Math.sin(a)*SOLAR_SYSTEM_FRAME_RADIUS).project(cam);
      assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1,`${aspect} ${flat}: ${v.x},${v.y}`);
    }
  }
});
