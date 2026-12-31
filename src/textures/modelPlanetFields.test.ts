import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanetNoise, synthesizePlanetSurface, synthesizeClouds, synthesizeNightLights, modelSeed } from './modelPlanetFields';

test('planetary noise is deterministic and both spherical poles are coherent', () => {
  const w = 128, h = 64, seed = modelSeed('planet');
  const a = createPlanetNoise(w, h, seed, 6, 3);
  const b = createPlanetNoise(w, h, seed, 6, 3);
  assert.deepEqual(a, b);
  for (const row of [0, h - 1]) {
    for (let x = 1; x < w; x++) assert.ok(Math.abs(a[row * w + x] - a[row * w]) < 1e-6);
  }
  let wrapGradient = 0, interiorGradient = 0;
  for (let y = 1; y < h - 1; y++) {
    wrapGradient += Math.abs(a[y * w] - a[y * w + w - 1]);
    interiorGradient += Math.abs(a[y * w + 32] - a[y * w + 31]);
  }
  assert.ok(wrapGradient <= interiorGradient * 2.2 + 0.1, 'periodic seam should behave like an interior neighbor');
});

test('Earth keeps physical channels aligned with its land and ocean', () => {
  const surface = synthesizePlanetSurface('earth', 192, 96);
  let lowRoughness = 0, highRoughness = 0;
  for (let i = 0; i < surface.color.length; i += 4) {
    const [r, g, b] = surface.color.subarray(i, i + 3);
    const rough = surface.roughness[i];
    if (b > g * 1.5 && r < 20) { assert.ok(rough < 80); lowRoughness++; }
    if (g > b * 1.2 && g > 50 && r < 150) { assert.ok(rough > 100); highRoughness++; }
  }
  assert.ok(lowRoughness > 500);
  assert.ok(highRoughness > 100);
  const lights = synthesizeNightLights(surface);
  for (let i = 0; i < lights.length; i += 4) {
    if (lights[i] > 0) assert.ok(surface.color[i + 1] > surface.color[i + 2] * 1.06 && surface.color[i] < 210);
  }
});

test('rocky and gas worlds have distinct deterministic color and material detail', () => {
  const mercury = synthesizePlanetSurface('mercury', 128, 64);
  const moon = synthesizePlanetSurface('moon', 128, 64);
  const jupiter = synthesizePlanetSurface('jupiter', 128, 64);
  const uranus = synthesizePlanetSurface('uranus', 128, 64);
  assert.notDeepEqual(mercury.color, moon.color);
  assert.notDeepEqual(moon.color, jupiter.color);
  assert.notDeepEqual(jupiter.color, uranus.color);
  assert.deepEqual(moon.color, synthesizePlanetSurface('moon', 128, 64).color);
  let min = 255, max = 0;
  for (let i = 0; i < moon.height.length; i += 4) { min = Math.min(min, moon.height[i]); max = Math.max(max, moon.height[i]); }
  assert.ok(max - min > 40, 'Moon has real material-channel relief');
});

test('synthesized clouds contain both clear skies and dense cloud fields', () => {
  const c = synthesizeClouds(128, 64);
  let clear = 0, dense = 0;
  for (let i = 3; i < c.length; i += 4) {
    if (c[i] < 3) clear++;
    if (c[i] > 100) dense++;
  }
  assert.ok(clear > 300 && dense > 300);
});

test('giant storm maps preserve periodic seam, exhibit distinct weather ranges and remain deterministic',()=>{
  const w=256,h=128;
  const spread=(s:ReturnType<typeof synthesizePlanetSurface>)=>{
    let delta=0;for(let y=1;y<h-1;y++)for(let x=1;x<w;x++)delta+=Math.abs(s.color[(y*w+x)*4]-s.color[((y-1)*w+x)*4]);return delta/(h*w);
  };
  const j=synthesizePlanetSurface('jupiter',w,h),u=synthesizePlanetSurface('uranus',w,h);
  assert.ok(spread(j)>spread(u)*1.7);
  for(const id of ['jupiter','saturn','uranus','neptune','venus'] as const){
    const s=synthesizePlanetSurface(id,w,h);
    assert.deepEqual(s.color,synthesizePlanetSurface(id,w,h).color);
    let seam=0,next=0;
    for(let y=2;y<h-2;y++){
      seam+=Math.abs(s.color[(y*w)*4]-s.color[(y*w+w-1)*4]);
      next+=Math.abs(s.color[(y*w+1)*4]-s.color[(y*w)*4]);
    }
    assert.ok(seam<next*3+20,id+' seam remains continuous');
  }
});
