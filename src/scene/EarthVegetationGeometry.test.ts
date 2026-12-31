import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detailedPine,detailedDeciduous,fernGeometry,flowerClusterGeometry} from './EarthVegetationGeometry';

test('original botanical geometries have finite normals and per-vertex surface classification',()=>{
  const geos=[detailedPine(27),detailedDeciduous(92),fernGeometry(14),flowerClusterGeometry(12,0xf4ce56)];
  for(const [index,g] of geos.entries()){
    const p=g.attributes.position,n=g.attributes.normal,k=g.attributes.aPlantSurface,c=g.attributes.color;
    assert.equal(p.count,n.count);assert.equal(p.count,k.count);assert.equal(p.count,c.count);
    assert.ok(Array.from(n.array).every(Number.isFinite));
    assert.ok(new Set(k.array).size>=(index===2?1:2));g.dispose();
  }
});
test('tree budget and variant geometry are deterministic and distinct',()=>{
  for(const make of [detailedPine,detailedDeciduous]){
    const high=make(27),medium=make(27,false,true),far=make(27,true),other=make(71),same=make(27);
    assert.ok(high.attributes.position.count>medium.attributes.position.count&&medium.attributes.position.count>far.attributes.position.count);
    assert.ok(high.attributes.position.count/3<10500&&far.attributes.position.count/3<650);
    assert.deepEqual(high.attributes.position.array,same.attributes.position.array);
    assert.notDeepEqual(high.attributes.position.array,other.attributes.position.array);
    [high,medium,far,other,same].forEach(g=>g.dispose());
  }
});
