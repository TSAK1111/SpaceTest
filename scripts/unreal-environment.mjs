// Native UE environmental assets: original road grades and wildlife identities,
// improved geomorphology, high-detail road meshes, articulated animal parts.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {EARTH_ROAD_ROUTES,earthRoadSample,sampleEarthTerrain,EARTH_WATER_LEVEL,EARTH_HABITAT_X,EARTH_HABITAT_Z,EARTH_LANDMARKS} from '../src/scene/earthTerrain.ts';
import {buildWingGeometry,buildDragonflyGeometry} from '../src/scene/EarthFauna.ts';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,z,seed){let n=Math.imul(x+seed*37,374761393)^Math.imul(z+seed*17,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x,z,seed){let ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz;u=u*u*(3-2*u);v=v*v*(3-2*v);let a=hash(ix,iz,seed)*(1-u)+hash(ix+1,iz,seed)*u,b=hash(ix,iz+1,seed)*(1-u)+hash(ix+1,iz+1,seed)*u;return a*(1-v)+b*v;}
const sites=[[EARTH_HABITAT_X,EARTH_HABITAT_Z],...Object.values(EARTH_LANDMARKS).map(a=>[a.x,a.z])];
// Domain-warped, anisotropic ridges and eroded gullies. Protect terrain under
// settlements, shoreline, original road cut and all walkable trail junctions.
export function geologicalRelief(x,z,f){
 let site=1;for(const [sx,sz] of sites)site*=smooth(21,72,Math.hypot(x-sx,z-sz));
 const rock=smooth(.13,.62,f.rockiness),height=smooth(75,215,f.height);
 const mask=site*rock*height*(1-smooth(.025,.35,Math.max(f.roadWeight,f.trailWeight,f.roadShoulder)))*smooth(8,28,f.riverDistance);
 if(mask<.0001)return 0;
 const u=x*.014+z*.004+1.8*(noise(x*.007,z*.007,17)-.5),v=z*.009-x*.002+1.5*(noise(x*.008,z*.008,19)-.5);
 let ridge=0,amp=1,sum=0,frequency=1;
 for(let k=0;k<5;k++){const n=noise(u*frequency,v*frequency,41+k*5),r=1-Math.abs(2*n-1);ridge+=amp*(r*r-.52);sum+=amp;amp*=.49;frequency*=2.05;}
 // Fine cross-grain, discontinuous-looking but continuous rock strata and long erosion ribs.
 const canyon=Math.pow(1-Math.abs(2*noise(u*1.66,v*.54,91)-1),5);
 const strata=Math.sin((x*.043+z*.025+f.height*.09)+2.4*noise(u*2,v*2,83))*.53;
 const fractures=(noise(x*.29,z*.21,55)-.5)*1.1;
 return mask*(ridge/sum*27-canyon*8.8+strata*2.6+fractures);
}
const asphalt=new T.MeshStandardMaterial({name:'hd-road-weathered-asphalt',color:0xffffff,roughness:.91,vertexColors:true});
const gravel=new T.MeshStandardMaterial({name:'hd-road-gravel-shoulder',color:0xffffff,roughness:.98,vertexColors:true});
const paint=new T.MeshStandardMaterial({name:'hd-road-weathered-marking',color:0xc6c1a5,roughness:.88});
const reflector=new T.MeshStandardMaterial({name:'hd-road-reflector',color:0xe6c993,roughness:.45,metalness:.2});
const postMat=new T.MeshStandardMaterial({name:'hd-road-roadside-post',color:0x737570,roughness:.87});
function texturePair(side=1024){
 const a=new Uint8Array(side*side*4),b=new Uint8Array(side*side*4);
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  const k=(j*side+i)*4,u=i/side,v=j/side;
  const v0=noise(u*32,v*32,31),v1=noise(u*160,v*160,79),v2=hash(i,j,21),micro=(v2>.93?1:v2<.08?-.5:0);
  const col=clamp(.55+.17*(v0-.5)+.22*(v1-.5)+.13*micro),h=clamp(.5+.27*(v1-.5)+.35*micro);
  a.set([col*255,col*251,col*242,255],k);b.set([h*255,234-v2*24,255,255],k);
 }
 const tex=(data,srgb,n)=>{const t=new T.DataTexture(data,side,side,T.RGBAFormat);t.name='architecture-road-'+n;t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t;};
 asphalt.map=tex(a,true,'asphalt-albedo');asphalt.bumpMap=tex(b,false,'asphalt-relief');asphalt.bumpScale=.018;
 gravel.map=asphalt.map;gravel.bumpMap=asphalt.bumpMap;gravel.bumpScale=.04;
}
function roadRibbon(rows,offsets,colorFn){
 const pos=[],col=[],uv=[],idx=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i];
  for(const off of offsets){const x=r.x-r.tz*off,z=r.z+r.tx*off,f=sampleEarthTerrain(x,z),rs=earthRoadSample(x,z);
   // Surface follows original grade. 3 cm crown, approximately 2 cm mesh lift.
   const crown=.031*(1-clamp(Math.abs(off)/3.3)),y=f.height+.036+crown;
   pos.push(x,y,z);const c=colorFn(off,r.along,r.route);col.push(...c);uv.push(x*.65,z*.65);
  }
  if(i>0)for(let j=0;j<offsets.length-1;j++){const a=(i-1)*offsets.length+j,b=a+1,c=a+offsets.length,d=c+1;
   // Consecutive samples from one chosen road only. Skip competing junction branch.
   if(rows[i-1].valid&&r.valid)idx.push(a,c,b,b,c,d);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function buildRoadMeshes(){
 texturePair();const out=[],detail=[];
 for(let route=0;route<EARTH_ROAD_ROUTES.length;route++){
  const R=EARTH_ROAD_ROUTES[route],points=R.points,rows=[];let along=0;
  for(let k=0;k<points.length-1;k++){
   const a=points[k],b=points[k+1],length=Math.hypot(b.x-a.x,b.z-a.z),count=Math.max(1,Math.ceil(length/.72));if(length<.001)continue;
   for(let j=0;j<count;j++){const t=j/count,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,q=earthRoadSample(x,z);
    rows.push({x,z,tx:q.tangentX,tz:q.tangentZ,along:along+t*length,route,valid:q.route===route});}
   along+=length;
  }
  if(rows.length<2)continue;
  const asphaltColor=(o,a)=>{const track=Math.exp(-Math.pow((Math.abs(o)-1.50)/.51,2)),wear=.035*Math.sin(a*.14)+.022*Math.sin(a*.61+o*3),edge=smooth(2.3,3.20,Math.abs(o)),v=.232-track*.038+edge*.082+wear;return [v,v*.99,v*.92];};
  out.push({name:'hd-road-asphalt-'+R.id,geometry:roadRibbon(rows,[-3.25,-3.02,-2.55,-1.65,-1.15,0,1.15,1.65,2.55,3.02,3.25],asphaltColor),material:asphalt});
  for(const side of [-1,1]){
   const c=(o,a)=>{const val=.29+.07*Math.sin(a*.5)+.05*hash(Math.floor(a*3),Math.round(o*10),13);return [val,val*.93,val*.77];};
   out.push({name:'hd-road-gravel-verge-'+R.id+'-'+side,geometry:roadRibbon(rows,[side*3.25,side*3.54,side*3.86,side*4.2].sort((a,b)=>a-b),c),material:gravel});
  }
  // Thin, distressed white dashed centerline on the original main pass.
  if(route===0){const p=[],ix=[],uv=[];for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i];if(!a.valid||!b.valid||a.along%13>=4.2||b.along%13>=4.2)continue;
   const vi=p.length/3;for(const r of [a,b])for(const o of [-.053,.053]){const x=r.x-r.tz*o,z=r.z+r.tx*o;p.push(x,sampleEarthTerrain(x,z).height+.078,z);uv.push(0,0);}
   ix.push(vi,vi+2,vi+1,vi+1,vi+2,vi+3);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();out.push({name:'hd-road-dashed-marking-'+R.id,geometry:g,material:paint});}
 }
 return out.filter(x=>x.geometry.index?.count>0);
}
function combine(parts){return mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g),false);}
const animalMat=(name,color,rough=.75)=>new T.MeshStandardMaterial({name,color,roughness:rough,side:T.DoubleSide});
function sphere(x,y,z,px,py,pz,detail=18){const g=new T.SphereGeometry(1,detail,12);g.scale(x,y,z);g.translate(px,py,pz);return g;}
function tapered(a,b,r1,r2,n=12){const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p);const g=new T.CylinderGeometry(r2,r1,d.length(),n);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate(...p.add(q).multiplyScalar(.5).toArray());return g;}
function wings(side,butterfly=false,dragon=false){
 const data=dragon?buildDragonflyGeometry():buildWingGeometry(butterfly),v=[],c=[];
 for(let i=0;i<data.positions.length;i+=9){const p=[...data.positions.slice(i,i+9)];if(side*(p[0]+p[3]+p[6])<.05)continue;
  for(let k=0;k<3;k++){const x=p[k*3],z=p[k*3+2];v.push(x,p[k*3+1]+Math.abs(x)*.068,z);const a=data.tone[(i/3+k)*3]??.6;c.push(a,a*.95,a*.88);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();return g;
}
export function buildWildlife(mesh,mat){
 const bird=animalMat('wildlife-bird-feathers',0x534c3e,.84),body=animalMat('wildlife-bird-body',0x635a47,.8),beak=animalMat('wildlife-beak',0xd2a15a,.68);
 const butterfly=animalMat('wildlife-butterfly-wing',0xe69b32,.72),dragon=animalMat('wildlife-dragonfly-wing',0x8dbaba,.32);
 const ibex=animalMat('wildlife-ibex-fur',0x806845,.88),horn=animalMat('wildlife-ibex-horn',0x605544,.8),eye=animalMat('wildlife-eye',0x24231d,.22);
 const glow=animalMat('wildlife-firefly',0xbeeb58,.8);glow.emissive.setHex(0xb3ed4a);glow.emissiveIntensity=8;
 const mk=(g,m,offset=[0,0,0],role='body')=>({mesh:mesh(g),material:mat(m),offset,role});
 const birdParts=[mk(combine([sphere(.14,.13,.30,0,0,0),sphere(.095,.095,.11,0,.04,-.245),tapered([0,0,.16],[0,0,.40],.085,.04)]),body),mk(tapered([0,.03,-.31],[0,.015,-.43],.043,.007),beak),...[-1,1].map(s=>mk(wings(s),bird,[0,0,0],s<0?'wingL':'wingR'))];
 const bugParts=(m,isDragon)=>[mk(sphere(.06,.045,.38,0,0,.02),eye),...[-1,1].map(s=>mk(wings(s,!isDragon,isDragon),m,[0,0,0],s<0?'wingL':'wingR'))];
 const ibexParts=[mk(combine([sphere(.26,.35,.70,0,.84,0,24),sphere(.24,.30,.28,0,.86,.43),sphere(.19,.30,.25,0,1.05,-.42),sphere(.145,.18,.25,0,1.27,-.64),sphere(.12,.09,.18,0,1.19,-.81),sphere(.07,.09,.17,0,.94,.73)]),ibex)];
 for(const s of [-1,1]){
  const points=[new T.Vector3(s*.095,1.35,-.65),new T.Vector3(s*.13,1.59,-.58),new T.Vector3(s*.17,1.74,-.41),new T.Vector3(s*.22,1.69,-.23)];
  ibexParts.push(mk(new T.TubeGeometry(new T.CatmullRomCurve3(points),24,.033,9,false),horn));
  ibexParts.push(mk(sphere(.022,.028,.03,s*.132,1.30,-.72),eye));
  for(const z of [-.42,.42]){const g=combine([tapered([0,0,0],[s*.015,-.36,z>0?.055:-.025],.091,.05),tapered([s*.015,-.36,z>0?.055:-.025],[0,-.72,0],.051,.036),sphere(.058,.056,.085,0,-.745,-.015)]);
   ibexParts.push(mk(g,ibex,[s*.18,.77,z],(s<0?'legL':'legR')+(z<0?'F':'B')));}
 }
 const flockX=EARTH_HABITAT_X+99,flockZ=EARTH_HABITAT_Z-60,flockY=Math.max(196,sampleEarthTerrain(flockX,flockZ).height+45);
 const meadowX=EARTH_HABITAT_X+18,meadowZ=EARTH_HABITAT_Z+12;
 const anchors=(n,r)=>Array.from({length:n},(_,i)=>{const a=i*2.3999632297,s=2.6+(i%5)*1.4,x=meadowX+Math.cos(a)*s,z=meadowZ+Math.sin(a)*s;return [x,sampleEarthTerrain(x,z).height+r,-z];});
 const grazers=Array.from({length:5},(_,i)=>{let x=-182+Math.cos(i*2.4)*12,z=-138+Math.sin(i*2.4)*9;return [x,sampleEarthTerrain(x,z).height,-z];});
 return [
  {kind:'bird',count:22,parts:birdParts,anchors:[[flockX,flockY,-flockZ]],scale:1},
  {kind:'butterfly',count:18,parts:bugParts(butterfly,false),anchors:anchors(18,.75),scale:.085},
  {kind:'dragonfly',count:12,parts:bugParts(dragon,true),anchors:anchors(12,1.0),scale:.10},
  {kind:'ibex',count:5,parts:ibexParts,anchors:grazers,scale:.91},
  {kind:'firefly',count:30,parts:[mk(new T.IcosahedronGeometry(.025,1),glow)],anchors:anchors(30,.65),scale:1}
 ];
}
