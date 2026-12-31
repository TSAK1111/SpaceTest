import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='unity/Assets/Resources/SpaceTest/generated';
const c=JSON.parse(fs.readFileSync(root+'/catalog.json','utf8'));
assert.equal(c.version,1);assert.equal(c.bodies.length,11);assert(c.terrain.length>250);assert(c.batches.some(b=>b.architecture));assert(c.batches.some(b=>b.kind==='scooter'));assert(c.batches.some(b=>b.name.includes('pine')));
for(const m of c.meshes){const b=fs.readFileSync(root+'/meshes/'+m.file+'.bytes');assert.equal(b.readInt32LE(0),0x53544d53);assert.equal(b.readInt32LE(4),m.vertices);assert.equal(b.readInt32LE(8),m.indices);assert.equal(b.length,12+m.vertices*80+m.indices*4);for(let i=12+m.vertices*80;i<b.length;i+=4)assert(b.readInt32LE(i)>=0&&b.readInt32LE(i)<m.vertices);}
for(const b of c.batches){assert(b.mesh>=0&&b.mesh<c.meshes.length);assert(b.material>=0&&b.material<c.materials.length);assert.equal(b.transforms.length%10,0);assert.equal(b.colors.length,b.transforms.length/10*3);assert(b.transforms.every(Number.isFinite));}
for(const m of c.materials)for(const k of ['map','relief'])if(m[k])assert(fs.existsSync(root+'/textures/'+m[k]+'.png'));
console.log('Verified all exported mesh layouts, indices, material references, planets, terrain and original model instances.');
