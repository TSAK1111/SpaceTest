import {test} from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {buildEarthRainGeometry,buildEarthSnowGeometry,createEarthWeatherFX,isEarthRainSheltered,EARTH_RAIN_ROOF} from './EarthWeatherFX';
import {createEarthWeatherController} from './earthWeather';
test('rain geometry is deterministic, paired and finite',()=>{
 const a=buildEarthRainGeometry(20),b=buildEarthRainGeometry(20);
 assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
 assert.equal(a.attributes.position.count,40);assert.equal(a.attributes.aDrop.getX(0),0);assert.equal(a.attributes.aDrop.getX(1),1);
 assert.throws(()=>buildEarthRainGeometry(0));a.dispose();b.dispose();
});
test('rain respects cabin, quality, motion, and disposes',()=>{
 const group=new THREE.Group(),fx=createEarthWeatherFX(group,{quality:'low'}),controller=createEarthWeatherController('rain');
 const frame={time:1,dt:.05,walkX:EARTH_RAIN_ROOF.x,walkZ:EARTH_RAIN_ROOF.z,observerHeight:185,weather:controller.state,quality:'low' as const};
 fx.update(frame);assert.ok(fx.rain.visible);assert.equal(fx.rain.material.uniforms.uSheltered.value,1);
 assert.ok(isEarthRainSheltered(frame.walkX,frame.walkZ));assert.ok(!isEarthRainSheltered(frame.walkX+10,frame.walkZ));
 const fall=fx.rain.material.uniforms.uFall.value;fx.update({...frame,reducedMotion:true});assert.equal(fx.rain.material.uniforms.uFall.value,fall);
 assert.equal(fx.rain.geometry.drawRange.count,5600);
 const clear=createEarthWeatherController('clear');fx.update({...frame,weather:clear.state});assert.ok(!fx.rain.visible);
 fx.dispose();fx.dispose();assert.equal(group.children.length,0);
});

test('ground impact particles use budgeted stable positions and hide with reduced motion',()=>{
  const group=new THREE.Group(),fx=createEarthWeatherFX(group,{quality:'low'}),controller=createEarthWeatherController('rain');
  const frame={time:1,dt:.05,walkX:EARTH_RAIN_ROOF.x+10,walkZ:EARTH_RAIN_ROOF.z,observerHeight:185,weather:controller.state,quality:'low' as const};
  fx.update(frame);assert.ok(fx.splashes.visible);assert.equal(fx.splashes.geometry.drawRange.count,36);
  const arr=fx.splashes.geometry.attributes.position.array.slice();
  fx.update({...frame,time:2,walkX:frame.walkX+.1});
  assert.deepEqual(fx.splashes.geometry.attributes.position.array,arr);
  fx.update({...frame,reducedMotion:true});assert.ok(!fx.splashes.visible);
  fx.dispose();
});

test('volumetric snow uses stable mixed-depth geometry, quality and shelter',()=>{
 const g=buildEarthSnowGeometry(12);assert.equal(g.attributes.aFlake.getX(0),1);assert.equal(g.attributes.aFlake.getX(1),0);g.dispose();
 const group=new THREE.Group(),fx=createEarthWeatherFX(group,{quality:'low'}),c=createEarthWeatherController('snow');
 const frame={time:1,dt:.05,walkX:EARTH_RAIN_ROOF.x,walkZ:EARTH_RAIN_ROOF.z,observerHeight:185,weather:c.state,quality:'low' as const};
 fx.update(frame);assert.ok(fx.snowflakes.visible&&!fx.rain.visible);assert.equal(fx.snowflakes.geometry.drawRange.count,2300);
 assert.equal(fx.snowflakes.material.uniforms.uSheltered.value,1);
 const fall=fx.snowflakes.material.uniforms.uFall.value;fx.update({...frame,reducedMotion:true});assert.equal(fx.snowflakes.material.uniforms.uFall.value,fall);
 fx.dispose();
});
