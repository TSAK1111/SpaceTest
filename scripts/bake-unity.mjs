// Deterministic export of the original Three.js geometry, materials and world fields.
// Run from repository root: node --import tsx scripts/bake-unity.mjs
import * as T from 'three';
import {mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {createEarthWorldModels} from '../src/scene/EarthWorldModels.ts';
import {createEarthRoadDecor} from '../src/scene/EarthRoadDecor.ts';
import {createEarthScooter} from '../src/scene/EarthScooter.ts';
import {sampleEarthTerrain,earthTerrainPigment,EARTH_WAYPOINTS,EARTH_SPAWN_X,EARTH_SPAWN_Z,EARTH_WATER_LEVEL} from '../src/scene/earthTerrain.ts';
import {generateEarthTerrainTextureData} from '../src/textures/EarthTerrainTextures.ts';
import {CELESTIAL_DATA,MOON_DATA,SIDEREAL_HOURS} from '../src/utils/astronomy.ts';
import {synthesizePlanetSurface,synthesizeClouds,synthesizeNightLights} from '../src/textures/modelPlanetFields.ts';
const root='unity/Assets/Resources/SpaceTest/generated';
rmSync(root,{recursive:true,force:true});
for(const sub of ['meshes','textures'])mkdirSync(root+'/'+sub,{recursive:true});
const crc=Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
function chunk(t,b){const name=Buffer.from(t),len=Buffer.alloc(4),tail=Buffer.alloc(4);len.writeUInt32BE(b.length);let c=0xffffffff;for(const x of Buffer.concat([name,b]))c=crc[(c^x)&255]^(c>>>8);tail.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([len,name,b,tail]);}
function png(name,w,h,data){const b=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)b.set(data.subarray(y*w*4,(y+1)*w*4),1+y*(w*4+1));const hd=Buffer.alloc(13);hd.writeUInt32BE(w);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=6;writeFileSync(root+'/textures/'+name+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hd),chunk('IDAT',deflateSync(b)),chunk('IEND',Buffer.alloc(0))]));return name;}
const meshes=[],materials=[],batches=[],terrain=[],geoIds=new Map(),matIds=new Map(),texIds=new Map();
function texture(t){if(!t?.image?.data||!t.image.width||!t.image.height)return '';if(texIds.has(t))return texIds.get(t);let id='map_'+texIds.size+'_'+(t.name||'surface').replace(/[^a-z0-9_-]/gi,'_');if(t.colorSpace!==T.SRGBColorSpace)id+='__linear';const {width,height,data}=t.image;if(data.length!==width*height*4||!(data instanceof Uint8Array||data instanceof Uint8ClampedArray))return '';png(id,width,height,data);texIds.set(t,id);return id;}
function mat(m){if(matIds.has(m))return matIds.get(m);const id=materials.length;matIds.set(m,id);const c=m.color??new T.Color(1,1,1),e=m.emissive??new T.Color(0,0,0);materials.push({name:m.name||m.type,color:[c.r,c.g,c.b,m.opacity??1],emission:[e.r*(m.emissiveIntensity??1),e.g*(m.emissiveIntensity??1),e.b*(m.emissiveIntensity??1)],roughness:m.roughness??.8,metallic:m.metalness??0,map:texture(m.map),relief:texture(m.bumpMap),bump:m.bumpScale??0,vertexColors:!!m.vertexColors,transparent:(m.opacity??1)<.99,unlit:!!m.isMeshBasicMaterial,doubleSided:m.side===T.DoubleSide});return id;}
function mesh(g){if(geoIds.has(g))return geoIds.get(g);const id=meshes.length;geoIds.set(g,id);const p=g.getAttribute('position');if(!p)throw Error('Missing position');if(!g.getAttribute('normal'))g.computeVertexNormals();const n=g.getAttribute('normal'),u=g.getAttribute('uv'),c=g.getAttribute('color'),a=g.getAttribute('biome'),s=g.getAttribute('earthSurface'),ix=g.getIndex(),count=p.count,ic=ix?.count??count;const buf=Buffer.alloc(12+count*20*4+ic*4);let o=0;const int=v=>{buf.writeInt32LE(v,o);o+=4;},f=v=>{if(!Number.isFinite(v))throw Error('Nonfinite mesh');buf.writeFloatLE(v,o);o+=4;};int(0x53544d53);int(count);int(ic);
 for(let i=0;i<count;i++){[p.getX(i),p.getY(i),-p.getZ(i),n.getX(i),n.getY(i),-n.getZ(i),u?.getX(i)??0,u?.getY(i)??0,c?.getX(i)??1,c?.getY(i)??1,c?.getZ(i)??1,c?.itemSize===4?c.getW(i):1,a?.getX(i)??0,a?.getY(i)??0,a?.getZ(i)??0,a?.itemSize===4?a.getW(i):0,s?.getX(i)??0,s?.getY(i)??0,s?.getZ(i)??0,s?.itemSize===4?s.getW(i):0].forEach(f);}
 for(let i=0;i<ic;i++)int(ix?ix.getX(i):i);
 writeFileSync(root+'/meshes/m'+id+'.bytes',buf);meshes.push({file:'m'+id,vertices:count,indices:ic});return id;
}
const S=new T.Matrix4().makeScale(1,1,-1),pos=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3(),inst=new T.Matrix4(),tmp=new T.Matrix4(),converted=new T.Matrix4(),color=new T.Color();
const seen=new Set(),byKey=new Map();
function exportGroup(group,wx,wz,kind,first){group.updateMatrixWorld(true);const shift=new T.Matrix4().makeTranslation(wx,0,wz);
 group.traverseVisible(o=>{if(!o.isMesh||!o.geometry||Array.isArray(o.material)||o.material.isShaderMaterial||!o.geometry.attributes.position)return;
 let top=o;while(top.parent&&top.parent!==group)top=top.parent;
 const plant=kind==='world'&&o.isInstancedMesh&&/pine|deciduous|shrub|boulder|fern|wildflower|grass|horizon|juniper|heather/i.test(o.name);
 const architecture=kind==='world'&&/habitat|station/.test(top.name);
 if(kind==='world'&&!first&&!plant)return;
 const name=o.name||top.name||'model', family=name.replace(/near|distant|medium|horizon/gi,'tree').replace(/-instanced$/,'');
 const g=mesh(o.geometry),m=mat(o.material),key=kind+'|'+name+'|'+g+'|'+m+'|'+architecture;
 let batch=byKey.get(key);if(!batch){batch={name,kind,mesh:g,material:m,plant,architecture,transforms:[],colors:[],lodMesh:-1};batches.push(batch);byKey.set(key,batch);}
 for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
  tmp.multiplyMatrices(shift,o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(j,inst);tmp.multiply(inst);}
  converted.multiplyMatrices(S,tmp).multiply(S);converted.decompose(pos,q,sc);
  if(Math.min(Math.abs(sc.x),Math.abs(sc.y),Math.abs(sc.z))<.00001)continue;
  if(plant||kind==='road'){const k=kind+'|'+family+'|'+[pos.x,pos.y,pos.z].map(x=>Math.round(x*4)).join(',');if(seen.has(k))continue;seen.add(k);}
  batch.transforms.push(pos.x,pos.y,pos.z,q.x,q.y,q.z,q.w,sc.x,sc.y,sc.z);
  if(o.isInstancedMesh&&o.instanceColor)o.getColorAt(j,color);else color.setRGB(1,1,1);batch.colors.push(color.r,color.g,color.b);
 }
 });
}
const world=createEarthWorldModels({sample:sampleEarthTerrain}),road=createEarthRoadDecor();
const viewpoints=[[EARTH_SPAWN_X,EARTH_SPAWN_Z],[-153,-59],[-17,-227],[-244,-153],[-112,-104],[-60,-60],[-70,-175],[-290,-240],[-205,-250]];
for(let i=0;i<viewpoints.length;i++){const [x,z]=viewpoints[i];world.update(x,z,0,1,0,0,i===0?'high':'medium',true,0);exportGroup(world.group,x,z,'world',i===0);road.update(x,z,'high');exportGroup(road.group,x,z,'road',i===0);console.log('World snapshot',i+1,viewpoints.length);}
const scooter=createEarthScooter({});scooter.update({dt:0,x:0,y:0,z:0,yaw:0,speed:0,steer:0,occupied:false,visible:true});exportGroup(scooter.group,0,0,'scooter',true);
for(const b of batches){if(!b.plant)continue;const key=/deciduous|birch/.test(b.name)?'deciduous':/pine/.test(b.name)?'pine':'';if(key){const distant=batches.find(x=>x.name.includes('alpine-'+key+'-distant'));if(distant&&meshes[distant.mesh].vertices<meshes[b.mesh].vertices)b.lodMesh=distant.mesh;}}
for(const name of ['paving','meadow','forest','granite','earth']){const t=generateEarthTerrainTextureData(name,512);png(name,t.size,t.size,t.color);png(name+'_normal__linear',t.size,t.size,t.normalRoughness);}
const bodies=[...CELESTIAL_DATA,MOON_DATA].map(b=>({...b,siderealHours:SIDEREAL_HOURS[b.id]}));
for(const b of bodies)if(b.id!=='sun'){const t=synthesizePlanetSurface(b.id,2048,1024);png(b.id,t.width,t.rows,t.color);if(b.id==='earth'){png('clouds',t.width,t.rows,synthesizeClouds(t.width,t.rows));png('lights',t.width,t.rows,synthesizeNightLights(t));}}
function terrainTile(x,z,size,step){let n=size/step+1;const p=[],norm=[],uv=[],colors=[],biome=[],surf=[],indices=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++){const X=x+i*step,Z=z+j*step,f=sampleEarthTerrain(X,Z),pig=earthTerrainPigment(f,.5+.35*Math.sin(X*.023)*Math.cos(Z*.032));p.push(X,f.height,Z);const nx=sampleEarthTerrain(X-.5,Z).height-sampleEarthTerrain(X+.5,Z).height,nz=sampleEarthTerrain(X,Z-.5).height-sampleEarthTerrain(X,Z+.5).height,d=Math.hypot(nx,1,nz);norm.push(nx/d,1/d,nz/d);uv.push(X,Z);colors.push(pig.r,pig.g,pig.b);biome.push(f.grassDensity,f.rockiness,f.snow,f.trailWeight);surf.push(f.roadWeight,f.roadShoulder,f.forestFloor,f.roadMoss);}
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+1,c=a+n,d=c+1;indices.push(a,c,b,b,c,d);}
 const g=new T.BufferGeometry();for(const [name,data,width] of [['position',p,3],['normal',norm,3],['uv',uv,2],['color',colors,3],['biome',biome,4],['earthSurface',surf,4]])g.setAttribute(name,new T.Float32BufferAttribute(data,width));g.setIndex(indices);terrain.push({mesh:mesh(g),near:step<=2});
}
for(let z=-1152;z<1152;z+=128)for(let x=-1152;x<1152;x+=128){const close=x>=-384&&x<256&&z>=-384&&z<128;terrainTile(x,z,128,close?2:16);}
const catalog={version:1,source:'SpaceTest original Three.js',spawn:[EARTH_SPAWN_X,sampleEarthTerrain(EARTH_SPAWN_X,EARTH_SPAWN_Z).height,-EARTH_SPAWN_Z],water:EARTH_WATER_LEVEL,meshes,materials,batches:batches.filter(b=>b.transforms.length),terrain,bodies,waypoints:EARTH_WAYPOINTS};
writeFileSync(root+'/catalog.json',JSON.stringify(catalog));
console.log('Export validated:',meshes.length,'meshes;',materials.length,'materials;',catalog.batches.reduce((s,b)=>s+b.transforms.length/10,0),'instances;',terrain.length,'terrain tiles');
