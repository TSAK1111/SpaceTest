import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterCameraRig,sampleEarthCharacterCamera,cycleEarthView,earthViewHeading,updateCharacterHeading,type CharacterCameraFrame} from './earthCharacterCamera';
const frame:CharacterCameraFrame={mode:'REAR',yaw:0,pitch:-.15,dt:.016,walkX:30,walkZ:50,bodyY:184,eyeY:185.75,crouching:false,swimming:false,sprinting:false,groundAt:()=>184};
test('rear and front views place camera on opposite sides of player and preserve realistic eye/body scale',()=>{
 const rear=sampleEarthCharacterCamera(createCharacterCameraRig(),frame);
 const front=sampleEarthCharacterCamera(createCharacterCameraRig(),{...frame,mode:'FRONT'});
 assert.ok(rear.position.z>3&&front.position.z< -3);
 assert.ok(rear.position.y>185&&rear.position.y<188);
 assert.ok(rear.avatarVisible&&front.avatarVisible);
 assert.ok(Math.abs(rear.heading)<.2&&Math.abs(front.heading)>3);
 assert.equal(cycleEarthView('FIRST_PERSON'),'REAR');assert.equal(cycleEarthView('REAR'),'FRONT');assert.equal(cycleEarthView('FRONT'),'FIRST_PERSON');
});
test('camera-relative input and actual velocity heading are independent of avatar viewing angle',()=>{
 assert.equal(earthViewHeading('REAR',0),0);
 assert.equal(Math.abs(earthViewHeading('FRONT',0)),Math.PI);
 let heading=0;for(let i=0;i<40;i++)heading=updateCharacterHeading(heading,2,0,0,false,.016);
 assert.ok(Math.abs(heading-Math.PI/2)<.001);
 heading=updateCharacterHeading(heading,0,0,0,false,.1);assert.ok(Math.abs(heading-Math.PI/2)<.001);
});
test('front/back transitions orbit around the head rather than passing through it',()=>{
 const rig=createCharacterCameraRig();sampleEarthCharacterCamera(rig,frame);
 for(let i=0;i<35;i++){const p=sampleEarthCharacterCamera(rig,{...frame,mode:'FRONT'});
  assert.ok(Math.hypot(p.position.x,p.position.z)>3);assert.ok(p.avatarVisible);
 }
 assert.ok(sampleEarthCharacterCamera(rig,{...frame,mode:'FRONT'}).position.z< -3);
});
test('camera avoids steep slopes and blocked cabin wall; fallback has no face clipping',()=>{
 const slope=sampleEarthCharacterCamera(createCharacterCameraRig(),{...frame,groundAt:(_,z)=>184+Math.max(0,z-51)*2.6});
 assert.ok(slope.occluded);assert.ok(slope.position.y>=184+Math.max(0,frame.walkZ+slope.position.z-51)*2.6+.15);
 const wall=sampleEarthCharacterCamera(createCharacterCameraRig(),{...frame,blockedAt:(x,y,z)=>Math.hypot(x-frame.walkX,z-frame.walkZ)>.45});
 assert.equal(wall.avatarVisible,false);assert.equal(wall.position.y,frame.eyeY);assert.equal(wall.position.x,0);
});
test('swim/crouch pose tracks actual body height and remains collision safe',()=>{
 const p=sampleEarthCharacterCamera(createCharacterCameraRig(),{...frame,bodyY:.0,eyeY:1.57,swimming:true,groundAt:()=>-2});
 assert.ok(p.position.y>0&&p.avatarVisible);
 const q=sampleEarthCharacterCamera(createCharacterCameraRig(),{...frame,bodyY:184,eyeY:185.05,crouching:true});
 assert.ok(q.target.y<185.2);
});
