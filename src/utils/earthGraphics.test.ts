import test from 'node:test';
import assert from 'node:assert/strict';
import {EARTH_GRAPHICS_DEFAULT,parseEarthGraphics,withEarthGraphicsPreset,effectiveEarthDetail} from './earthGraphics';
test('Earth graphics preferences recover from malformed data without touching orbital quality',()=>{
  assert.deepEqual(parseEarthGraphics('broken'),EARTH_GRAPHICS_DEFAULT);
  assert.deepEqual(parseEarthGraphics('{"quality":"LOW","vegetation":"bad","weather":"low","shadows":false,"adaptive":false}'),{
    quality:'LOW',vegetation:'high',weather:'low',shadows:false,adaptive:false
  });
});
test('preset sets real vegetation, weather and shadow choices while retaining independent adaptive preference',()=>{
  const low=withEarthGraphicsPreset('LOW',{...EARTH_GRAPHICS_DEFAULT,adaptive:false});
  assert.deepEqual(low,{quality:'LOW',adaptive:false,vegetation:'low',weather:'low',shadows:false});
  const ultra=withEarthGraphicsPreset('ULTRA',low);
  assert.equal(ultra.weather,'high');assert.equal(ultra.vegetation,'high');assert.equal(ultra.shadows,true);
  assert.equal(ultra.adaptive,false);assert.equal(effectiveEarthDetail('high',true),'medium');
  assert.equal(effectiveEarthDetail('high',false,false),'high');
});

test('Earth desktop High and Ultra actually supersample at DPR 1 with native shadow and SMAA budgets',async()=>{
  const {getEarthRenderProfile,EARTH_GRAPHICS_DEFAULT}=await import('./earthGraphics');
  const device={width:1920,height:1080,dpr:1,maxTextureSize:8192,maxRenderbufferSize:8192,maxAnisotropy:16,halfFloatTargets:true};
  const high=getEarthRenderProfile({...EARTH_GRAPHICS_DEFAULT,quality:'HIGH'},device);
  const ultra=getEarthRenderProfile({...EARTH_GRAPHICS_DEFAULT,quality:'ULTRA'},device);
  assert.ok(high.ratio>=1.3&&ultra.ratio>=1.8);
  assert.ok(high.width*high.height<4400000&&ultra.width*ultra.height<=8300000);
  assert.equal(high.antialias,'smaa');assert.equal(ultra.shadow.mapSize,3072);
  assert.equal(high.shadow.mapSize,2048);assert.equal(ultra.anisotropy,16);
});
test('Earth mobile/software/device limits never allocate oversized buffers or unsupported native shadows',async()=>{
  const {getEarthRenderProfile,EARTH_GRAPHICS_DEFAULT}=await import('./earthGraphics');
  const settings={...EARTH_GRAPHICS_DEFAULT,quality:'ULTRA' as const};
  const huge={width:3840,height:2160,dpr:3,maxTextureSize:2048,maxRenderbufferSize:2048,maxAnisotropy:8,halfFloatTargets:true};
  for(const d of [{...huge,software:true},{...huge,mobile:true},{...huge,memoryGB:4}]){
    const r=getEarthRenderProfile(settings,d);
    assert.equal(r.shadow.mapSize,0);assert.ok(r.width<=2048&&r.height<=2048);
    assert.ok(r.width*r.height<=('software' in d&&d.software?650000:2600000));assert.notEqual(r.antialias,'smaa');
  }
  const noShadow=getEarthRenderProfile({...settings,shadows:false},huge);
  assert.equal(noShadow.shadow.mapSize,0);
});
test('Earth adaptive scale is bounded and disabled profile retains pixel budget',async()=>{
  const {getEarthRenderProfile,EARTH_GRAPHICS_DEFAULT}=await import('./earthGraphics');
  const device={width:1280,height:720,dpr:1,maxTextureSize:4096,maxRenderbufferSize:4096,halfFloatTargets:true};
  const high=getEarthRenderProfile(EARTH_GRAPHICS_DEFAULT,device,1);
  const reduced=getEarthRenderProfile(EARTH_GRAPHICS_DEFAULT,device,.1);
  const fixed=getEarthRenderProfile({...EARTH_GRAPHICS_DEFAULT,adaptive:false},device,.1);
  assert.ok(reduced.ratio<high.ratio&&Math.abs(reduced.ratio/high.ratio-high.minScale)<1e-8);
  assert.equal(fixed.ratio,high.ratio);assert.ok(reduced.shadow.mapSize<=high.shadow.mapSize);
});
