// Reuse the web edition's deterministic material & terrain generators, without WebGL.
import {mkdirSync, writeFileSync, readFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {stripTypeScriptTypes} from 'node:module';
import {CELESTIAL_DATA, MOON_DATA, SIDEREAL_HOURS} from '../src/utils/astronomy.ts';
import {synthesizePlanetSurface, synthesizeClouds, synthesizeNightLights} from '../src/textures/modelPlanetFields.ts';
import {sampleEarthTerrain, earthTerrainPigment, EARTH_WAYPOINTS, EARTH_LANDMARKS, EARTH_ROAD_ROUTES, EARTH_HABITAT_X, EARTH_HABITAT_Z, EARTH_SPAWN_X, EARTH_SPAWN_Z} from '../src/scene/earthTerrain.ts';
const dest = new URL('../native/generated/', import.meta.url);
mkdirSync(dest, {recursive:true});
const write=(name,data)=>writeFileSync(new URL(name,dest),data);
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
function chunk(type,bytes) {
 const name=Buffer.from(type), len=Buffer.alloc(4), crc=Buffer.alloc(4);len.writeUInt32BE(bytes.length);
 let c=0xffffffff;for(const x of Buffer.concat([name,bytes]))c=crcTable[(c^x)&255]^(c>>>8);
 crc.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([len,name,bytes,crc]);
}
function png(name,w,h,rgba,opaque=false) {
 const b=Buffer.alloc((w*4+1)*h);
 for(let y=0;y<h;y++){const start=1+y*(w*4+1);b.set(rgba.subarray(y*w*4,(y+1)*w*4),start);if(opaque)for(let x=0;x<w;x++)b[start+x*4+3]=255;}
 const hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=6;
 write(name,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hd),chunk('IDAT',deflateSync(b)),chunk('IEND',Buffer.alloc(0))]));
}
const source=readFileSync(new URL('../src/textures/EarthTerrainTextures.ts',import.meta.url),'utf8');
const ts=source.slice(source.indexOf('export const'),source.indexOf('function texture('));
const {generateEarthTerrainTextureData}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(ts)).toString('base64'));
for (const id of ['paving','meadow','forest','granite','earth']) {
 const t=generateEarthTerrainTextureData(id,512);const filename=id==='earth'?'soil':id;png(filename+'.png',t.size,t.size,t.color,true);png(filename+'_normal.png',t.size,t.size,t.normalRoughness,true);
}
const archSource=readFileSync(new URL('../src/scene/EarthArchitectureMaterials.ts',import.meta.url),'utf8');
const archTs=archSource.slice(archSource.indexOf('type Kind='),archSource.indexOf('  const make='))+'return {color,data};\n}';
const {generateArchitectureSurface}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(archTs)).toString('base64'));
for (const id of ['timber','masonry','plaster','slate','metal','solar']) {
 const t=generateArchitectureSurface(id,512);png(id+'.png',512,512,t.color,true);
 const normal=new Uint8Array(t.data.length), side=512;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const a=(yy,xx)=>t.data[((yy+side)%side*side+(xx+side)%side)*4]/255;
  const dx=(a(y,x+1)-a(y,x-1))*5,dy=(a(y+1,x)-a(y-1,x))*5,d=Math.hypot(dx,dy,1),i=(y*side+x)*4;
  normal[i]=Math.round((.5-.5*dx/d)*255);normal[i+1]=Math.round((.5-.5*dy/d)*255);normal[i+2]=Math.round((.5+.5/d)*255);normal[i+3]=255;
 }
 png(id+'_normal.png',512,512,normal,true);
}
const bodies=[...CELESTIAL_DATA,MOON_DATA].map(b=>({...b,siderealHours:SIDEREAL_HOURS[b.id]}));
for(const b of bodies) if(b.id!=='sun'){
 const t=synthesizePlanetSurface(b.id,2048,1024);png(b.id+'.png',t.width,t.rows,t.color,true);
 if(b.id==='earth'){png('clouds.png',t.width,t.rows,synthesizeClouds(t.width,t.rows));png('lights.png',t.width,t.rows,synthesizeNightLights(t));}
}
write('bodies.json',JSON.stringify(bodies));
const regions=[{name:'near',x:-320,z:-384,n:257,step:2},{name:'far',x:-1200,z:-1200,n:151,step:16}];
for(const r of regions){
 const b=Buffer.alloc(r.n*r.n*12);
 for(let j=0;j<r.n;j++)for(let i=0;i<r.n;i++){
  const x=r.x+i*r.step,z=r.z+j*r.step,f=sampleEarthTerrain(x,z),p=earthTerrainPigment(f,.5+.35*Math.sin(x*.023)*Math.cos(z*.032)),o=(j*r.n+i)*12;
  b.writeFloatLE(f.height,o);[p.r,p.g,p.b,f.roadWeight,f.forest,f.rockiness,f.grassDensity,f.waterDepth>0?1:0].forEach((v,k)=>b[o+4+k]=Math.round(Math.max(0,Math.min(1,v))*255));
 }
 write(r.name+'.bin',b);
}
const side=513, mask=new Uint8Array(side*side*4);
for(let j=0;j<side;j++)for(let i=0;i<side;i++){
 const f=sampleEarthTerrain(-320+i,-384+j),o=(j*side+i)*4;
 [f.roadWeight,Math.max(f.forestFloor,f.forest*.58),f.rockiness,f.grassDensity].forEach((v,k)=>mask[o+k]=Math.round(Math.max(0,Math.min(1,v))*255));
}
png('terrain_mask.png',side,side,mask);
write('world.json',JSON.stringify({regions,waypoints:EARTH_WAYPOINTS,landmarks:EARTH_LANDMARKS,roads:EARTH_ROAD_ROUTES,spawn:[EARTH_SPAWN_X,EARTH_SPAWN_Z],habitat:[EARTH_HABITAT_X,EARTH_HABITAT_Z]}));
console.log('Native materials and terrain baked from SpaceTest sources.');
