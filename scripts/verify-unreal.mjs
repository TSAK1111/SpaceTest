import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='unreal/Generated';
const cat=JSON.parse(fs.readFileSync(root+'/catalog.json','utf8'));
assert.equal(cat.version,2);
assert.equal(cat.wildlife.length,5);
assert.equal(cat.wildlife.reduce((n,a)=>n+a.count,0),87);
for(const k of ['rain','snow']){assert(cat.weather[k].mesh>=0&&cat.weather[k].mesh<cat.meshes.length);assert(cat.weather[k].material>=0&&cat.weather[k].material<cat.materials.length);}
assert(cat.batches.some(b=>b.name.startsWith('native-road-')||b.name.includes('road-asphalt')));

assert.equal(cat.bodies.length,11);
assert(cat.terrain.length===324&&cat.pickups.length>=13);
assert(cat.batches.some(b=>b.architecture&&b.name.includes('panel')));
assert(cat.batches.some(b=>b.kind==='scooter'));
assert(cat.batches.some(b=>b.kind==='pickup'));
assert(cat.batches.some(b=>b.name.includes('horizon')&&b.visualMesh>=0));
let vCount=0,iCount=0;
for(let i=0;i<cat.meshes.length;i++){
 const mesh=cat.meshes[i],raw=fs.readFileSync(root+'/meshes/'+mesh.file+'.bytes');
 assert.equal(raw.readUInt32LE(0),0x53544d53);assert.equal(raw.length,12+mesh.vertices*80+mesh.indices*4);
 const g=fs.readFileSync(root+'/gltf/SM_'+i+'.glb');assert.equal(g.toString('ascii',0,4),'glTF');assert.equal(g.readUInt32LE(4),2);assert.equal(g.readUInt32LE(8),g.length);
 const jsonLength=g.readUInt32LE(12);assert.equal(g.toString('ascii',16,20),'JSON');const doc=JSON.parse(g.toString('utf8',20,20+jsonLength));const binStart=28+jsonLength;assert.equal(g.toString('ascii',24+jsonLength,28+jsonLength),'BIN\0');assert.equal(g.readUInt32LE(20+jsonLength),g.length-binStart);assert.equal(doc.buffers[0].byteLength,g.length-binStart);
 const pr=doc.meshes[0].primitives[0];assert.equal(doc.accessors[pr.attributes.POSITION].count,mesh.vertices);assert.equal(doc.accessors[pr.indices].count,mesh.indices);
 const pos=doc.bufferViews[doc.accessors[pr.attributes.POSITION].bufferView],ix=doc.bufferViews[doc.accessors[pr.indices].bufferView];
 for(let j=0;j<mesh.vertices;j++){const k=binStart+pos.byteOffset+j*12;assert.equal(g.readFloatLE(k),raw.readFloatLE(12+j*80));assert.equal(g.readFloatLE(k+4),raw.readFloatLE(16+j*80));assert(Math.abs(g.readFloatLE(k+8)+raw.readFloatLE(20+j*80))<1e-5);}
 for(let j=0;j<mesh.indices;j++){const k=binStart+ix.byteOffset+j*4,index=g.readUInt32LE(k);assert(index<mesh.vertices);assert.equal(index,raw.readUInt32LE(12+mesh.vertices*80+j*4));}
 vCount+=mesh.vertices;iCount+=mesh.indices;
}
let instances=0;
for(const b of cat.batches){assert(b.mesh>=0&&b.mesh<cat.meshes.length);assert(b.material>=0&&b.material<cat.materials.length);assert(b.transforms.length%10===0);assert(b.colors.length===b.transforms.length/10*3);assert(b.transforms.every(Number.isFinite));instances+=b.transforms.length/10;}
for(const m of cat.materials)for(const key of ['map','relief'])if(m[key])assert(fs.existsSync(root+'/textures/'+m[key]+'.png'));
for(const planet of ['earth','jupiter','saturn','moon']){const png=fs.readFileSync(root+'/textures/'+planet+'.png');assert.equal(png.readUInt32BE(16),4096);assert.equal(png.readUInt32BE(20),2048);}
for(const name of ['stars__linear','sun','rings','clouds','lights'])assert(fs.statSync(root+'/textures/'+name+'.png').size>100);
assert(cat.architecturalLights.length===23,'Expected the four upgraded buildings and 23 fixtures');
for(const l of cat.architecturalLights)assert([l.x,l.y,l.z,l.intensity,l.radius].every(Number.isFinite)&&l.intensity>0&&l.radius>0);
const details=cat.batches.filter(b=>b.name.startsWith('hd-detail-'));assert(details.length>=60);
assert(cat.batches.some(b=>b.name.startsWith('lodge-interior-furnishings')));
assert(cat.batches.some(b=>b.name.startsWith('science-interior-furnishings')));
assert(cat.batches.some(b=>b.name.startsWith('ridge-interior-furnishings')));
console.log(JSON.stringify({detailBatches:details.length,architecturalLights:cat.architecturalLights.length,meshes:cat.meshes.length,materials:cat.materials.length,instances,terrainTiles:cat.terrain.length,vertices:vCount,triangles:iCount/3,planets:cat.bodies.length,pickups:cat.pickups.length,verification:'PASS'},null,2));
