// Deterministic export of the original Three.js geometry, materials and world fields.
// Run from repository root: node --import tsx scripts/bake-unreal.mjs
import * as T from 'three';
import {mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {createEarthWorldModels} from '../src/scene/EarthWorldModels.ts';
import {createEarthRoadDecor} from '../src/scene/EarthRoadDecor.ts';
import {createEarthScooter} from '../src/scene/EarthScooter.ts';
import {buildGrassClump,buildPaperMeadow} from '../src/scene/surfaceAmbience.ts';
import {createSkyAtlas} from '../src/scene/environmentSky.ts';
import {createEarthCollectables} from '../src/scene/EarthCollectables.ts';
import {createEarthInventory,EARTH_PICKUPS,EARTH_ITEMS} from '../src/scene/earthInventory.ts';
import {sampleEarthTerrain,earthTerrainPigment,EARTH_WAYPOINTS,EARTH_SPAWN_X,EARTH_SPAWN_Z,EARTH_WATER_LEVEL} from '../src/scene/earthTerrain.ts';
import {generateEarthTerrainTextureData} from '../src/textures/EarthTerrainTextures.ts';
import {geologicalRelief,buildRoadMeshes,buildWildlife} from './unreal-environment.mjs';
import {upgradeArchitecture} from './unreal-architecture.mjs';
import {unrealClouds} from './unreal-clouds.mjs';
import {CELESTIAL_DATA,MOON_DATA,SIDEREAL_HOURS} from '../src/utils/astronomy.ts';
import {synthesizePlanetSurface,synthesizeNightLights,createPlanetNoise,modelSeed} from '../src/textures/modelPlanetFields.ts';
const root='unreal/Generated';
rmSync(root,{recursive:true,force:true});
for(const sub of ['meshes','textures','gltf'])mkdirSync(root+'/'+sub,{recursive:true});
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
 const plant=!!(kind==='world'&&o.isInstancedMesh)&&/pine|deciduous|shrub|boulder|fern|wildflower|grass|horizon|juniper|heather/i.test(o.name);
 const architecture=kind==='world'&&/habitat|station/.test(top.name);
 if(kind==='world'&&!first&&!plant)return;
 const name=kind==='pickup'?top.name:o.name||top.name||'model', family=name.replace(/near|distant|medium|horizon/gi,'tree').replace(/-instanced$/,'');
 const g=mesh(o.geometry),m=mat(o.material),key=kind+'|'+name+'|'+g+'|'+m+'|'+architecture;
 let batch=byKey.get(key);if(!batch){batch={name,kind,mesh:g,material:m,plant,architecture,transforms:[],colors:[],lodMesh:-1};batches.push(batch);byKey.set(key,batch);}
 for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
  tmp.multiplyMatrices(shift,o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(j,inst);tmp.multiply(inst);}
  converted.multiplyMatrices(S,tmp).multiply(S);converted.decompose(pos,q,sc);
  if(Math.min(Math.abs(sc.x),Math.abs(sc.y),Math.abs(sc.z))<.00001)continue;
  if(plant||kind==='road'||kind==='pickup'){const k=kind+'|'+family+'|'+(kind==='pickup'?g+'|'+m+'|':'')+[pos.x,pos.y,pos.z].map(x=>Math.round(x*4)).join(',');if(seen.has(k))continue;seen.add(k);}
  batch.transforms.push(pos.x,pos.y,pos.z,q.x,q.y,q.z,q.w,sc.x,sc.y,sc.z);
  if(o.isInstancedMesh&&o.instanceColor)o.getColorAt(j,color);else color.setRGB(1,1,1);batch.colors.push(color.r,color.g,color.b);
 }
 });
}
const world=createEarthWorldModels({sample:sampleEarthTerrain}),road=createEarthRoadDecor();
let architecturalLights=[];
const viewpoints=[[EARTH_SPAWN_X,EARTH_SPAWN_Z],[-153,-59],[-17,-227],[-244,-153],[-112,-104],[-60,-60],[-70,-175],[-290,-240],[-205,-250]];
for(let i=0;i<viewpoints.length;i++){const [x,z]=viewpoints[i];world.update(x,z,0,1,0,0,'high',true,0);if(i===0)architecturalLights=upgradeArchitecture(world.group,x,z);exportGroup(world.group,x,z,'world',i===0);road.update(x,z,'high');exportGroup(road.group,x,z,'road',i===0);console.log('World snapshot',i+1,viewpoints.length);}
const pickup=createEarthCollectables();for(const [x,z] of viewpoints){pickup.update(createEarthInventory(),x,z,0,(X,Z)=>sampleEarthTerrain(X,Z).height,true);exportGroup(pickup.group,x,z,'pickup',true);}
const scooter=createEarthScooter({});scooter.update({dt:0,x:0,y:0,z:0,yaw:0,speed:0,steer:0,occupied:false,visible:true});exportGroup(scooter.group,0,0,'scooter',true);
for(const b of batches){if(!b.plant)continue;const key=/deciduous|birch/.test(b.name)?'deciduous':/pine/.test(b.name)?'pine':'';if(key){const distant=batches.find(x=>x.name.includes('alpine-'+key+'-distant'));if(distant&&meshes[distant.mesh].vertices<meshes[b.mesh].vertices)b.lodMesh=distant.mesh;const high=batches.find(x=>x.name.includes('alpine-'+key+'-near'));if(high){b.detailMesh=high.mesh;b.detailMaterial=high.material;}if(distant&&b.name.includes('horizon')){b.visualMesh=distant.mesh;b.visualMaterial=distant.material;}}}
// More meadow detail from the original multi-segment blade and flower generator.
// Stable, densely sampled field patches at the nine original exploration sites.
const grassMaterial=mat(new T.MeshStandardMaterial({name:'alpine-meadow-blades',color:0xffffff,vertexColors:true,roughness:.86,side:T.DoubleSide}));
function nativeGrass(flower){const d=flower?buildPaperMeadow(11):buildGrassClump(12),g=new T.BufferGeometry(),colors=new Float32Array(d.tips.length*3);
 g.setAttribute('position',new T.BufferAttribute(d.positions,3));for(let i=0;i<d.tips.length;i++){const h=Math.pow(d.tips[i],.65),tone=d.tones[i],f=d.folds[i];let col=[.07+.25*h,.16+.39*h,.065+.13*h];if(tone>1.2)col=tone>2?[.73,.51,.11]:[.58+.21*h,.21+.33*h,.32+.24*h];colors.set(col.map(c=>c*(.84+.16*f)),i*3);}g.setAttribute('color',new T.BufferAttribute(colors,3));g.computeVertexNormals();return mesh(g);}
const grassGeo=nativeGrass(false),flowerGeo=nativeGrass(true),grassCells=new Set(),grassBatches=new Map();
function grassHash(a,b,c){let n=(Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(c,1442695041))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
for(const [px,pz] of viewpoints){const cell=.65,r=31;for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dz*dz>r*r)continue;const cx=Math.floor(px/cell)+dx,cz=Math.floor(pz/cell)+dz,key=cx+','+cz;if(grassCells.has(key))continue;grassCells.add(key);
 for(let k=0;k<4;k++){const x=(cx+grassHash(cx,cz,k*9+1))*cell,z=(cz+grassHash(cx,cz,k*9+2))*cell,f=sampleEarthTerrain(x,z);if(f.waterDepth>.007||f.roadWeight>.18||f.trailWeight>.25||Math.hypot(x+215,z+120)<5.8||Math.hypot(x+205,z+108)<.65||grassHash(cx,cz,k*9+3)>f.grassDensity*.92)continue;
  const flower=grassHash(cx,cz,k*9+4)<.085,g=flower?flowerGeo:grassGeo,id=(flower?'flowers':'grass')+'_'+Math.floor(x/24)+'_'+Math.floor(z/24);let b=grassBatches.get(id);if(!b){b={name:'alpine-meadow-'+id,kind:'world',mesh:g,material:grassMaterial,plant:true,architecture:false,transforms:[],colors:[],lodMesh:-1};batches.push(b);grassBatches.set(id,b);}const a=grassHash(cx,cz,k*9+5)*Math.PI*2,scale=.68+grassHash(cx,cz,k*9+6)*.75,t=.83+grassHash(cx,cz,k*9+7)*.25;
  b.transforms.push(x,f.height+.012,-z,0,Math.sin(a*.5),0,Math.cos(a*.5),scale,scale,scale);b.colors.push(t,t,t);
 }
}}
for(const name of ['paving','meadow','forest','granite','earth']){const t=generateEarthTerrainTextureData(name,512);const id=name==='earth'?'ground_earth':name;png(id,t.size,t.size,t.color);png(id+'_normal__linear',t.size,t.size,t.normalRoughness);}
const bodies=[...CELESTIAL_DATA,MOON_DATA].map(b=>({...b,siderealHours:SIDEREAL_HOURS[b.id]}));
for(const b of bodies)if(b.id!=='sun'){const wide=['earth','jupiter','saturn'].includes(b.id)?4096:2048;const t=synthesizePlanetSurface(b.id,wide,wide/2);png(b.id,t.width,t.rows,t.color);if(b.id==='earth'){png('clouds',t.width,t.rows,unrealClouds(t.width,t.rows));png('lights',t.width,t.rows,synthesizeNightLights(t));}}
const relief=geologicalRelief;
function fieldHeight(x,z){let f=sampleEarthTerrain(x,z);return f.height+relief(x,z,f);}
function terrainTile(x,z,size,step){let n=size/step+1;const p=[],norm=[],uv=[],colors=[],biome=[],surf=[],indices=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++){const X=x+i*step,Z=z+j*step,f=sampleEarthTerrain(X,Z),pig=earthTerrainPigment(f,.5+.35*Math.sin(X*.023)*Math.cos(Z*.032));p.push(X,f.height+relief(X,Z,f),Z);const nx=fieldHeight(X-.5,Z)-fieldHeight(X+.5,Z),nz=fieldHeight(X,Z-.5)-fieldHeight(X,Z+.5),d=Math.hypot(nx,1,nz);norm.push(nx/d,1/d,nz/d);uv.push(X,Z);colors.push(pig.r,pig.g,pig.b);biome.push(f.grassDensity,f.rockiness,f.snow,f.trailWeight);surf.push(f.roadWeight,f.roadShoulder,f.forestFloor,f.roadMoss);}
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+1,c=a+n,d=c+1;indices.push(a,c,b,b,c,d);}
 const g=new T.BufferGeometry();for(const [name,data,width] of [['position',p,3],['normal',norm,3],['uv',uv,2],['color',colors,3],['biome',biome,4],['earthSurface',surf,4]])g.setAttribute(name,new T.Float32BufferAttribute(data,width));g.setIndex(indices);terrain.push({mesh:mesh(g),near:step<=1});
}
for(let z=-1152;z<1152;z+=128)for(let x=-1152;x<1152;x+=128){const close=x>=-384&&x<256&&z>=-384&&z<128;terrainTile(x,z,128,close?(x===-256&&z===-128?0.5:1):2);}
const sphereMesh=mesh(new T.SphereGeometry(1,160,112));
const ringGeometry=new T.RingGeometry(1.24,2.34,384,96);ringGeometry.rotateX(-Math.PI/2);const rp=ringGeometry.getAttribute('position'),ru=ringGeometry.getAttribute('uv');for(let i=0;i<rp.count;i++)ru.setXY(i,(Math.hypot(rp.getX(i),rp.getZ(i))-1.24)/1.1,.5);
const ringMesh=mesh(ringGeometry);const waterGeometry=new T.PlaneGeometry(1,1,64,64);waterGeometry.rotateX(-Math.PI/2);const waterMesh=mesh(waterGeometry);
const wildlife=buildWildlife(mesh,mat);
const weather={rain:{mesh:mesh(new T.CylinderGeometry(.0009,.0009,.26,5,1)),material:mat(new T.MeshBasicMaterial({name:'weather-rain',color:0xd1e7f3,transparent:true,opacity:.32}))},snow:{mesh:mesh(new T.IcosahedronGeometry(.009,1)),material:mat(new T.MeshBasicMaterial({name:'weather-snow',color:0xe5f4ff}))}};
for(const r of buildRoadMeshes())batches.push({name:r.name,kind:'road',mesh:mesh(r.geometry),material:mat(r.material),plant:false,architecture:false,transforms:[0,0,0,0,0,0,1,1,1,1],colors:[1,1,1],lodMesh:-1});
const catalog={version:2,architecturalLights,wildlife,weather,sphereMesh,ringMesh,waterMesh,pickups:EARTH_PICKUPS.map(p=>({...p,height:sampleEarthTerrain(p.x,p.z).height,label:EARTH_ITEMS[p.item].name})),source:'SpaceTest original Three.js',spawn:[EARTH_SPAWN_X,sampleEarthTerrain(EARTH_SPAWN_X,EARTH_SPAWN_Z).height,-EARTH_SPAWN_Z],water:EARTH_WATER_LEVEL,meshes,materials,batches:batches.filter(b=>b.transforms.length),terrain,bodies,waypoints:EARTH_WAYPOINTS};
writeFileSync(root+'/catalog.json',JSON.stringify(catalog));
console.log('Export validated:',meshes.length,'meshes;',materials.length,'materials;',catalog.batches.reduce((s,b)=>s+b.transforms.length/10,0),'instances;',terrain.length,'terrain tiles');
// Native asset exchange: standard GLB buffers, original right-handed metres.
// Unreal Interchange converts glTF -Z forward, +X right, +Y up into Unreal centimetres.
function glb(id){
 const record=meshes[id],raw=readFileSync(root+'/meshes/'+record.file+'.bytes'),n=record.vertices,k=record.indices;
 const views=[],accessors=[],parts=[];let offset=0;
 function add(data,component,type,count,min,max,target){
  const buf=Buffer.from(data.buffer,data.byteOffset,data.byteLength);const view=views.length;views.push({buffer:0,byteOffset:offset,byteLength:buf.length,target});parts.push(buf);offset+=buf.length;
  const a={bufferView:view,componentType:component,count,type};if(min)a.min=min;if(max)a.max=max;accessors.push(a);return accessors.length-1;
 }
 const p=new Float32Array(n*3),norm=new Float32Array(n*3),uv=new Float32Array(n*2),col=new Float32Array(n*4),bio=new Float32Array(n*2),bio2=new Float32Array(n*2),surf=new Float32Array(n*2),surf2=new Float32Array(n*2);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<n;i++){const o=12+i*80,f=j=>raw.readFloatLE(o+j*4);p.set([f(0),f(1),-f(2)],i*3);norm.set([f(3),f(4),-f(5)],i*3);uv.set([f(6),1-f(7)],i*2);col.set([f(8),f(9),f(10),f(11)],i*4);bio.set([f(12),1-f(13)],i*2);bio2.set([f(14),1-f(15)],i*2);surf.set([f(16),1-f(17)],i*2);surf2.set([f(18),1-f(19)],i*2);for(let j=0;j<3;j++){min[j]=Math.min(min[j],p[i*3+j]);max[j]=Math.max(max[j],p[i*3+j]);}}
 const indices=new Uint32Array(k);for(let i=0;i<k;i++)indices[i]=raw.readUInt32LE(12+n*80+i*4);
 const attr={POSITION:add(p,5126,'VEC3',n,min,max,34962),NORMAL:add(norm,5126,'VEC3',n,null,null,34962),TEXCOORD_0:add(uv,5126,'VEC2',n,null,null,34962),COLOR_0:add(col,5126,'VEC4',n,null,null,34962)};
 if(terrain.some(t=>t.mesh===id)){attr.TEXCOORD_1=add(bio,5126,'VEC2',n,null,null,34962);attr.TEXCOORD_2=add(bio2,5126,'VEC2',n,null,null,34962);attr.TEXCOORD_3=add(surf,5126,'VEC2',n,null,null,34962);attr.TEXCOORD_4=add(surf2,5126,'VEC2',n,null,null,34962);}
 let imin=n,imax=0;for(const k of indices){imin=Math.min(imin,k);imax=Math.max(imax,k);}const index=add(indices,5125,'SCALAR',k,[imin],[imax],34963),name='SM_'+id;
 const json={asset:{version:'2.0',generator:'SpaceTest original asset port'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name}],meshes:[{name,primitives:[{attributes:attr,indices:index,mode:4}]}],buffers:[{byteLength:offset}],bufferViews:views,accessors};
 let j=Buffer.from(JSON.stringify(json)), jp=Buffer.alloc((4-j.length%4)%4,32);j=Buffer.concat([j,jp]);const bin=Buffer.concat(parts);const h=Buffer.alloc(12);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+j.length+8+bin.length,8);const jh=Buffer.alloc(8);jh.writeUInt32LE(j.length,0);jh.write('JSON',4);const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length,0);bh.write('BIN\0',4);writeFileSync(root+'/gltf/'+name+'.glb',Buffer.concat([h,jh,j,bh,bin]));
}
for(let i=0;i<meshes.length;i++)glb(i);
// Extra emissive solar surface; generated from the project's periodic noise functions.
const sw=2048,sh=1024,solar=new Uint8Array(sw*sh*4),scoarse=createPlanetNoise(sw,sh,modelSeed('unreal-sun-active'),9,6,.58),sdetail=createPlanetNoise(sw,sh,modelSeed('unreal-sun-granules'),110,5,.57);
for(let i=0;i<sw*sh;i++){const s=Math.max(0,Math.min(1,.28+scoarse[i]*.75+sdetail[i]*.42)),spot=Math.pow(Math.max(0,(.3-scoarse[i])/.3),2);solar[4*i]=Math.round(255*(1-.45*spot));solar[4*i+1]=Math.round(65+s*175-spot*55);solar[4*i+2]=Math.round(8+s*s*96);solar[4*i+3]=255;}png('sun',sw,sh,solar);
// Radial ring texture: distinct, narrow divisions and fine irregular banding.
const rings=new Uint8Array(2048*8*4);for(let x=0;x<2048;x++){const r=x/2047,division=Math.abs(r-.54)<.017||Math.abs(r-.81)<.005?0.10:1;const stripe=(.52+.18*Math.sin(r*140)+.10*Math.sin(r*531)+.08*Math.sin(r*1853))*division;for(let y=0;y<8;y++){const i=(y*2048+x)*4;rings[i]=Math.round(208*stripe);rings[i+1]=Math.round(188*stripe);rings[i+2]=Math.round(152*stripe);rings[i+3]=Math.round(255*Math.min(1,stripe*1.55));}}png('rings',2048,8,rings);
const skyW=2048,skyH=1024,sky=createSkyAtlas(skyW,skyH);
let rng=0x621abc;function random(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;}
for(let k=0;k<36000;k++){const x=Math.floor(random()*skyW),y=Math.floor(random()*skyH),brightness=Math.pow(random(),3)*.85+.09,blue=random(),i=(y*skyW+x)*4;sky[i]=Math.min(255,sky[i]+brightness*200);sky[i+1]=Math.min(255,sky[i+1]+brightness*190);sky[i+2]=Math.min(255,sky[i+2]+brightness*(blue>.5?230:150));sky[i+3]=255;}png('stars__linear',skyW,skyH,sky);
console.log('GLB export complete: '+meshes.length+' standard assets, including native sphere/ring/water primitives.');
