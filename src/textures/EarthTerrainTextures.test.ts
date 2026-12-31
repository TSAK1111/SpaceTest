import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {EARTH_TERRAIN_MATERIALS,createEarthTerrainTextureAtlas,earthTileNoise,generateEarthTerrainTextureData} from './EarthTerrainTextures';

test('periodic noise wraps both axes exactly and remains smooth close to a seam',()=>{
  for(const f of [5,6,25,88]) {
    for(const [u,v] of [[.27,.68],[-.33,-.8],[0,0],[.95,.99]]) {
      const a=earthTileNoise(u,v,f);
      assert.ok(Math.abs(a-earthTileNoise(u+1,v-1,f))<1e-10);
      assert.ok(Math.abs(a-earthTileNoise(u,v+1,f))<1e-10);
    }
    assert.ok(Math.abs(earthTileNoise(1-.00001,.44,f)-earthTileNoise(.00001,.44,f))<.0001);
  }
});

test('all terrain materials are deterministic, distinct and have valid RGBA channels',()=>{
  const signatures=new Set<string>();
  for(const kind of EARTH_TERRAIN_MATERIALS) {
    const data=generateEarthTerrainTextureData(kind,64),repeat=generateEarthTerrainTextureData(kind,64);
    assert.equal(data.color.length,64*64*4);
    assert.equal(data.normalRoughness.length,data.color.length);
    assert.deepEqual(data.color,repeat.color);
    assert.deepEqual(data.normalRoughness,repeat.normalRoughness);
    signatures.add(data.color.slice(0,256).join(','));
    const hs:number[]=[];
    for(let i=0;i<data.color.length;i+=4){
      hs.push(data.color[i+3]);
      const n=[0,1,2].map(c=>data.normalRoughness[i+c]/255*2-1);
      assert.ok(n[2]>=0);
      assert.ok(Math.abs(Math.hypot(...n)-1)<.015);
      assert.ok(data.normalRoughness[i+3]>=128);
    }
    assert.ok(Math.max(...hs)-Math.min(...hs)>10);
  }
  assert.equal(signatures.size,5);
});

test('paving height map contains lowered green seams and raised grey stones',()=>{
 const {color}=generateEarthTerrainTextureData('paving',128);
 let seam=0,slab=0,seamGreen=0,slabGreen=0;
 for(let i=0;i<color.length;i+=4){
   if(color[i+3]<70){seam++;seamGreen+=color[i+1]-color[i];}
   else if(color[i+3]>145){slab++;slabGreen+=color[i+1]-color[i];}
 }
 assert.ok(seam>128&&slab>128);
 assert.ok(seamGreen/seam>slabGreen/slab+4);
});

test('seams have no systematic edge discontinuity compared with internal texel transitions',()=>{
 const size=128;
 for(const kind of EARTH_TERRAIN_MATERIALS){
  const {color}=generateEarthTerrainTextureData(kind,size);
  let edge=0,interior=0,edgeN=0,interiorN=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const a=(y*size+x)*4,b=(y*size+(x+1)%size)*4,c=(((y+1)%size)*size+x)*4;
   for(let k=0;k<4;k++){
    const dx=Math.abs(color[a+k]-color[b+k]),dy=Math.abs(color[a+k]-color[c+k]);
    if(x===size-1){edge+=dx;edgeN++;}else{interior+=dx;interiorN++;}
    if(y===size-1){edge+=dy;edgeN++;}else{interior+=dy;interiorN++;}
   }
  }
  assert.ok(edge/edgeN < interior/interiorN*2+3,kind);
 }
});

test('atlas uses the correct color spaces, wrapping, filtering, anisotropy and disposes once',()=>{
 assert.throws(()=>createEarthTerrainTextureAtlas(300),RangeError);
 assert.throws(()=>createEarthTerrainTextureAtlas(1024),RangeError);
 const atlas=createEarthTerrainTextureAtlas(32,20);let disposed=0;
 for(const [name,pair] of Object.entries(atlas.materials)){
  assert.equal(pair.color.image.width,32);
  assert.equal(pair.color.colorSpace,THREE.SRGBColorSpace);
  assert.equal(pair.normalRoughness.colorSpace,THREE.NoColorSpace);
  for(const t of [pair.color,pair.normalRoughness]){
    assert.ok(t.name.includes(name));assert.equal(t.wrapS,THREE.RepeatWrapping);
    assert.equal(t.wrapT,THREE.RepeatWrapping);assert.equal(t.magFilter,THREE.LinearFilter);
    assert.equal(t.minFilter,THREE.LinearMipmapLinearFilter);assert.equal(t.generateMipmaps,true);
    assert.equal(t.anisotropy,16);assert.equal(t.flipY,false);
    t.addEventListener('dispose',()=>disposed++);
  }
 }
 atlas.dispose();atlas.dispose();assert.equal(disposed,10);
});
