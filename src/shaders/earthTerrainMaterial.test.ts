import {test} from 'node:test';
import assert from 'node:assert/strict';
import {earthMaterialDetailWeight,EARTH_TERRAIN_DETAIL_GLSL} from './earthTerrainMaterial';

test('micro-relief is quality-scaled and vanishes before subpixel detail aliases',()=>{
  assert.equal(earthMaterialDetailWeight(0,1),1);
  assert.equal(earthMaterialDetailWeight(0,0),.65);
  assert.ok(earthMaterialDetailWeight(.1,1)<earthMaterialDetailWeight(.07,1));
  assert.equal(earthMaterialDetailWeight(.23,1),0);
  assert.equal(earthMaterialDetailWeight(1,1),0);
  assert.equal(earthMaterialDetailWeight(NaN,1),0);
  assert.equal(earthMaterialDetailWeight(0,Infinity),.65);
});
test('shader includes independently filtered grass, rock, trails and wet film',()=>{
  for(const symbol of ['EarthGroundDetail','nearWeight','grass','rock','trail','wetFilm','relief','roughness','puddleMask'])
    assert.ok(EARTH_TERRAIN_DETAIL_GLSL.includes(symbol));
});
