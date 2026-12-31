import test from 'node:test';
import assert from 'node:assert/strict';
import { AtmosphereShader, EarthAtmosphereShader, EarthNightShader, PlanetaryRingShadowShader, PlanetaryRingShader } from './cinematicShaders';

test('planetary atmospheric shaders retain the original material uniform contracts',()=>{
  for(const shader of [AtmosphereShader,EarthAtmosphereShader]){
    assert.ok(shader.vertexShader.includes('vWorldCenter'));
    assert.ok(shader.fragmentShader.includes('float dense'));
    assert.ok(shader.fragmentShader.includes('float rayleigh'));
    assert.ok(shader.fragmentShader.includes('uSunPosition'));
    assert.ok(shader.fragmentShader.includes('uIntensity'));
  }
  assert.ok(EarthAtmosphereShader.fragmentShader.includes('wavingOval'));
  assert.ok(EarthNightShader.fragmentShader.includes('nightFactor'));
});
test('ring shading preserves transparent gaps and filters fine radial detail',()=>{
  const glsl=PlanetaryRingShader.fragmentShader;
  assert.ok(glsl.includes('texColor.a < 0.015'));
  assert.ok(glsl.includes('shadowFactor'));
  assert.ok(glsl.includes('detailFade'));
  assert.ok(glsl.includes('fineFade'));
  assert.ok(glsl.includes('iceTint'));
});

test('ring shadow samples the same radial alpha and rejects intersections behind the sun ray',()=>{
  const glsl=PlanetaryRingShadowShader.fragmentShader;
  assert.ok(glsl.includes('if(t<=0.)discard'));
  assert.ok(glsl.includes('if(u<=0.||u>=1.)discard'));
  assert.ok(glsl.includes('uRingTexture'));
  assert.ok(glsl.includes('float density'));
});
