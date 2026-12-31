import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createEarthAtmosphereFX, sampleEarthCloudNoise, buildEarthCloudVolume, earthCloudWeather, earthSkyLightFactors, earthCloudShadowAt} from './EarthAtmosphereFX';

test('cloud volume is deterministic, tileable, and independently eroded',()=>{
  const a=new Float32Array(3),b=new Float32Array(3);
  sampleEarthCloudNoise(.23,.52,.75,a);
  sampleEarthCloudNoise(1.23,-.48,1.75,b);
  for(let i=0;i<3;i++)assert.ok(Math.abs(a[i]-b[i])<.0001);
  assert.notEqual(a[0],a[1]);
  const volume=buildEarthCloudVolume(16);
  assert.equal(volume.length,16**3*4);
  assert.equal(buildEarthCloudVolume(16),volume);
  let min=255,max=0;
  for(let i=0;i<volume.length;i+=4){min=Math.min(min,volume[i]);max=Math.max(max,volume[i]);}
  assert.ok(max-min>75);
  assert.throws(()=>buildEarthCloudVolume(2));
});

test('world-pinned weather repeats without a seam',()=>{
  assert.ok(Math.abs(earthCloudWeather(12,35)-earthCloudWeather(9612,-9565))<.0001);
  const cloud=earthCloudShadowAt(200,-400,2,.8);
  assert.ok(cloud>=.64&&cloud<=1);
});

test('sunlight and sky exposure follow elevation',()=>{
  const day=earthSkyLightFactors(.8),dusk=earthSkyLightFactors(.01),night=earthSkyLightFactors(-.6);
  assert.ok(day.direct>.99&&day.daylight>.99&&day.night<.01);
  assert.ok(dusk.twilight>.95&&dusk.direct<.1);
  assert.ok(night.direct===0&&night.night===1);
});

test('Earth sky handle follows local sun, obeys quality/motion, disposes once',()=>{
  const group=new THREE.Group();
  const fx=createEarthAtmosphereFX(group,{quality:'low'});
  assert.equal(group.children.length,1);
  const base={sunDir:new THREE.Vector3(0,.8,-.6),walkX:12,walkZ:-35,observerHeight:20};
  fx.update({...base,time:0});
  fx.update({...base,time:.05,quality:'high'});
  const uniforms=fx.mesh.material.uniforms;
  assert.equal(uniforms.uQuality.value,2);
  assert.ok(uniforms.uTime.value>.04);
  const t=uniforms.uTime.value;
  fx.update({...base,time:.1,reducedMotion:true});
  assert.equal(uniforms.uTime.value,t);
  const daylight=fx.lighting.sunIntensity;
  fx.update({...base,time:.15,sunDir:new THREE.Vector3(0,-.6,-.8)});
  assert.ok(fx.lighting.sunIntensity<daylight*.1);
  fx.dispose();fx.dispose();
  assert.equal(group.children.length,0);
});

test('illustrated sky lighting transitions mint to rose to lavender night at the summit',()=>{
  const group=new THREE.Group();
  const fx=createEarthAtmosphereFX(group,{quality:'low'});
  const frame={time:0,walkX:-215,walkZ:-120,observerHeight:184};
  fx.update({...frame,sunDir:new THREE.Vector3(0,.8,-.6)});
  const day=fx.lighting.fogColor.clone();
  assert.ok(fx.lighting.skyColor.g>fx.lighting.skyColor.r);
  assert.ok(day.b>=day.r);
  assert.equal(fx.mesh.material.uniforms.uObserverHeight.value,184);
  fx.update({...frame,sunDir:new THREE.Vector3(0,.01,-1)});
  const dusk=fx.lighting.fogColor.clone();
  assert.ok(dusk.r>dusk.g);
  fx.update({...frame,sunDir:new THREE.Vector3(0,-.7,-.7)});
  const night=fx.lighting.fogColor.clone();
  assert.ok(night.b>night.r&&night.r<dusk.r*.2);
  assert.ok(fx.lighting.sunIntensity<.03);
  fx.dispose();
});

test('precipitation clouds attenuate sunlight and share weather uniforms without losing clear recovery',()=>{
  const group=new THREE.Group(),fx=createEarthAtmosphereFX(group,{quality:'low'});
  const frame={time:0,sunDir:new THREE.Vector3(0,.8,-.6),walkX:-215,walkZ:-120,observerHeight:184};
  const weather={mode:'clear' as const,activeMode:'clear' as const,rain:0,snow:0,snowCover:0,cloud:.07,fog:0,windX:1,windZ:0,wet:0,lightning:0};
  fx.update({...frame,weather});const sunlight=fx.lighting.sunIntensity;
  fx.update({...frame,time:.1,weather:{...weather,mode:'thunder',activeMode:'thunder',rain:1,cloud:1,fog:.5,lightning:.6}});
  assert.ok(fx.lighting.sunIntensity<sunlight*.3);
  assert.equal(fx.mesh.material.uniforms.uWeatherFactors.value.w,.6);
  fx.update({...frame,time:.2,reducedMotion:true,weather:{...weather,lightning:.6}});
  assert.equal(fx.mesh.material.uniforms.uWeatherFactors.value.w,0);
  assert.ok(fx.lighting.sunIntensity>sunlight*.90);
  fx.dispose();
});

test('local night palette is cool and walkable, without daylight-strength illumination',()=>{
  const group=new THREE.Group(),fx=createEarthAtmosphereFX(group,{quality:'low'});
  const frame={time:0,sunDir:new THREE.Vector3(-.4,-.8,-.4),walkX:-215,walkZ:-120,observerHeight:184};
  fx.update(frame);
  assert.ok(fx.lighting.skyColor.b>fx.lighting.skyColor.g*1.5);
  assert.ok(fx.lighting.fogColor.b>fx.lighting.fogColor.r*1.7);
  assert.ok(fx.lighting.ambientIntensity>=.15&&fx.lighting.ambientIntensity<.28);
  assert.ok(fx.lighting.sunIntensity<.03);
  fx.dispose();
});

test('dense fog horizon uses exactly the same tint as world terrain fog',()=>{
  const group=new THREE.Group(),fx=createEarthAtmosphereFX(group,{quality:'low'});
  fx.update({time:0,sunDir:new THREE.Vector3(0,.8,-.6),walkX:0,walkZ:0,observerHeight:180,
    weather:{mode:'fog',activeMode:'fog',rain:0,snow:0,snowCover:0,cloud:.5,fog:.94,wet:.24,windX:.35,windZ:.55,lightning:0}});
  assert.ok(fx.mesh.material.uniforms.uGroundFogTint.value.equals(fx.lighting.fogColor));
  fx.dispose();
});

test('artificial moon enters current vista once and stays anchored until next night',()=>{
  const group=new THREE.Group(),fx=createEarthAtmosphereFX(group,{quality:'low'});
  const frame={time:0,sunDir:new THREE.Vector3(0,-.8,-.6),walkX:0,walkZ:0,observerHeight:184,viewYaw:1.02};
  fx.update(frame);
  const moon=fx.moonDirection.clone();
  assert.ok(moon.x>.7&&moon.z<0&&moon.y>.1);
  assert.equal(fx.mesh.position.y,184);
  fx.update({...frame,time:.1,viewYaw:-2});
  assert.ok(moon.equals(fx.moonDirection));
  fx.update({...frame,time:.2,sunDir:new THREE.Vector3(0,.8,-.6),viewYaw:-2});
  fx.update({...frame,time:.3,viewYaw:-2});
  assert.ok(fx.moonDirection.x<0&&!moon.equals(fx.moonDirection));
  fx.dispose();
});

test('snow weather provides cool bright haze and subdued direct sunlight',()=>{
 const group=new THREE.Group(),fx=createEarthAtmosphereFX(group,{quality:'low'});
 const frame={time:0,sunDir:new THREE.Vector3(0,.8,-.6),walkX:0,walkZ:0,observerHeight:180,
   weather:{mode:'snow' as const,activeMode:'snow' as const,rain:0,snow:.94,snowCover:.7,cloud:.91,fog:.44,windX:3.7,windZ:-1.5,wet:.18,lightning:0}};
 fx.update(frame);assert.ok(fx.lighting.fogColor.b>fx.lighting.fogColor.r);
 assert.ok(fx.lighting.sunIntensity<.25);
 assert.equal(fx.mesh.material.uniforms.uSnow.value.x,.94);assert.equal(fx.mesh.material.uniforms.uSnow.value.y,.7);
 assert.ok(fx.mesh.material.uniforms.uGroundFogTint.value.equals(fx.lighting.fogColor));fx.dispose();
});
