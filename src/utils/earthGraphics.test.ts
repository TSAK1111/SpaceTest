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
