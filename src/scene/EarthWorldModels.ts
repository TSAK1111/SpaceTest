/** Original, terrain-anchored procedural alpine valley vegetation and habitat. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { detailedPine,detailedDeciduous,fernGeometry,flowerClusterGeometry } from './EarthVegetationGeometry';
import { EARTH_HABITAT_X,EARTH_HABITAT_Z } from './earthTerrain';
import type { EarthDetail } from '../utils/earthGraphics';
import {createArchitectureMaterials} from './EarthArchitectureMaterials';
import {buildEarthStationModels, EARTH_STATIONS, isStationPreserve, roofWeather, type EarthStation} from './EarthStationModels';
export { EARTH_STATIONS } from './EarthStationModels';

export interface EarthModelSample {
  height: number;
  waterDepth: number;
  waterLevel: number;
  riverDistance: number;
  trailWeight: number;
  forest: number;
  rockiness: number;
  snow: number;
}
export interface EarthWorldModelOptions {
  sample: (x: number, z: number) => EarthModelSample;
  softwareGl?: boolean;
  habitatX?: number;
  habitatZ?: number;
}
export interface EarthWorldModelHandle {
  group: THREE.Group;
  readonly stations:readonly EarthStation[];
  update(walkX:number,walkZ:number,time?:number,light?:number,wind?:number,wet?:number,detail?:EarthDetail,shadows?:boolean,snowCover?:number):void;
  isBlocked(x:number,z:number):boolean;
  walkableHeight(x:number,z:number):number|null;
  dispose():void;
}
type Disposable={dispose():void};
type Tuple=readonly [number,number,number];
const TAU=Math.PI*2;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
function hash(x:number,z:number,seed:number) {
  let n=(Math.imul(x|0,374761393)+Math.imul(z|0,668265263)+Math.imul(seed|0,1442695041))|0;
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
function rng(seed:number){let t=seed>>>0;return()=>{t=(t+0x6D2B79F5)|0;let n=Math.imul(t^(t>>>15),1|t);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};}
function use<T extends Disposable>(resources:Disposable[],r:T){resources.push(r);return r;}
function shadedMaterial(color:number,roughness=.85,metalness=0){
  return new THREE.MeshStandardMaterial({color,roughness,metalness,transparent:true,depthWrite:true,depthTest:true});
}
function vertexMaterial(){return new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.88,metalness:0,vertexColors:true,transparent:true,depthWrite:true,depthTest:true});}

/** Compact repeatable procedural micro-detail map. Red = elongated bark
 * grain; green = needle/leaf pigment; blue = fine roughness. The values are
 * physical material data (not baked lighting) with filtered mipmaps. */
function vegetationTexture(resources:Disposable[]){
  const size=128,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const crack=Math.pow(Math.max(0,Math.sin(TAU*(u*13+Math.sin(v*TAU*2)*.22+Math.sin(v*TAU*5)*.07))),8.);
    const fine=hash(x,y,73),grain=.5+.5*Math.sin(TAU*(u*32+v*3+Math.sin(v*TAU)*.31));
    const row=Math.floor(v*13),column=Math.floor(u*17+row*.5);
    const du=((u*17+row*.5)%1)-.5,dv=(v*13%1)-.5;
    const leaf= Math.exp(-(du*du*10+dv*dv*4.3));
    const cell=hash(column%17,row%13,97);
    const needles=clamp(.27+leaf*.52+cell*.18);
    let i=(y*size+x)*4;
    data[i++]=Math.round(clamp(.72-.44*crack+.13*grain+.09*fine)*255);
    data[i++]=Math.round(clamp(.40+needles*.30+fine*.29)*255);
    data[i++]=Math.round(clamp(.45+.42*fine+.08*grain)*255);data[i]=255;
  }
  const tex=use(resources,new THREE.DataTexture(data,size,size,THREE.RGBAFormat));
  tex.colorSpace=THREE.NoColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
  tex.anisotropy=2;tex.needsUpdate=true;return tex;
}
function vegetationMaterial(wind:{value:number},time:{value:number},wet:{value:number},snow:{value:number},texture:THREE.DataTexture){
  const mat=vertexMaterial();mat.side=THREE.DoubleSide;mat.emissive.set(0x1b2817);mat.emissiveIntensity=.19;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uCanopyWind=wind;shader.uniforms.uCanopyTime=time;shader.uniforms.uCanopyWet=wet;shader.uniforms.uCanopySnow=snow;
    shader.uniforms.uBotanicalDetail={value:texture};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float aPlantSurface;
      varying vec3 vAlpineFoliage;varying float vSnowUp;varying float vBotanicalType;
      uniform float uCanopyWind;uniform float uCanopyTime;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vAlpineFoliage=position;vSnowUp=normal.y;vBotanicalType=aPlantSurface;
      float phase=position.x*2.7+position.z*3.9;
      #ifdef USE_INSTANCING
      phase+=instanceMatrix[3].x*.17+instanceMatrix[3].z*.23;
      #endif
      float foliage=step(.5,aPlantSurface);
      float bending=pow(max(0.,position.y),2.)*(.008+.027*uCanopyWind);
      float secondary=foliage*.0035*sin(uCanopyTime*3.9+phase*2.0);
      transformed.x+=bending*(sin(uCanopyTime*1.6+phase)+.22*sin(uCanopyTime*3.4+phase))+secondary*position.y;
      transformed.z+=bending*.5*cos(uCanopyTime*1.2+phase);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vAlpineFoliage;varying float vSnowUp;varying float vBotanicalType;
      uniform float uCanopyWet;uniform float uCanopySnow;uniform sampler2D uBotanicalDetail;`).replace('#include <color_fragment>',`#include <color_fragment>
      float bark=1.-step(.5,vBotanicalType);
      float petal=smoothstep(1.5,1.8,vBotanicalType)*(1.-smoothstep(2.3,2.5,vBotanicalType));
      vec2 barkUV=vec2((vAlpineFoliage.x+vAlpineFoliage.z*.83)*5.1,vAlpineFoliage.y*.86);
      vec2 leafUV=vec2(vAlpineFoliage.x+vAlpineFoliage.z*.61,vAlpineFoliage.y+vAlpineFoliage.z*.42)*4.2;
      vec3 grain=texture2D(uBotanicalDetail,mix(leafUV,barkUV,bark)).rgb;
      float pigment=mix(.65+grain.g*.52,.52+grain.r*.64,bark);
      pigment=mix(pigment,.88+grain.g*.18,petal);
      diffuseColor.rgb*=pigment*mix(1.,.76,uCanopyWet*(1.-petal*.45));
      float backlit=(1.-bark)*smoothstep(-.50,.85,vSnowUp);
      diffuseColor.rgb*=1.+backlit*.095;
      float snowMask=smoothstep(.15,.73,vSnowUp)*smoothstep(.12,.40,vAlpineFoliage.y)*smoothstep(.16,.82,uCanopySnow+grain.b*.28)*smoothstep(.01,.20,uCanopySnow);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.88,.91),snowMask*.88*(1.-petal*.25));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(.84+grain.b*.20)-uCanopyWet*.18*(1.-bark*.70),.38,1.0);`);
  };
  mat.customProgramCacheKey=()=> 'alpine-botanical-pbr-v4';return mat;
}

function tintGeo(geometry:THREE.BufferGeometry,dark:number,light:number,seed:number,vertical=.33,kind=1){
  const a=new THREE.Color(dark),b=new THREE.Color(light),p=geometry.getAttribute('position');
  const values=new Float32Array(p.count*3);
  geometry.computeBoundingBox();
  const min=geometry.boundingBox!.min.y, max=geometry.boundingBox!.max.y;
  const d=Math.max(.0001,max-min);
  for(let i=0;i<p.count;i++){
    const variation=hash(Math.floor(p.getX(i)*203),Math.floor(p.getZ(i)*198),seed);
    const t=clamp(.26+variation*.39+(p.getY(i)-min)/d*vertical);
    values[i*3]=a.r+(b.r-a.r)*t;values[i*3+1]=a.g+(b.g-a.g)*t;values[i*3+2]=a.b+(b.b-a.b)*t;
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(values,3));geometry.setAttribute('aPlantSurface',new THREE.Float32BufferAttribute(new Float32Array(p.count).fill(kind),1));return geometry;
}
function stripUV(g:THREE.BufferGeometry) {
  if(g.getAttribute('uv'))g.deleteAttribute('uv');return g.index?g.toNonIndexed():g;
}
function mergeParts(parts:THREE.BufferGeometry[]) {
  const normalized=parts.map(stripUV);
  const result=mergeGeometries(normalized,false);
  normalized.forEach((g,i)=>{if(g!==parts[i])g.dispose()});
  parts.forEach(g=>g.dispose());
  if(!result)throw new Error('Cannot merge procedural vegetation geometry');
  return result;
}
function coloredRod(start:Tuple,end:Tuple,r0:number,r1:number,dark:number,light:number,seed:number,segments=7) {
  const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end),v=b.clone().sub(a);
  const g=new THREE.CylinderGeometry(r1,r0,v.length(),segments,1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
  g.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
  return tintGeo(g,dark,light,seed,.33,0);
}

/** Irregular skirt, shoulder and curved crown — pine bough tiers instead of flat cones. */
function needleTier(y:number,r:number,h:number,angle:number,seed:number,far:boolean,medium=false){
  const random=rng(seed),n=far?10:medium?15:22;
  const positions:number[]=[],indices:number[]=[];
  for(let ring=0;ring<4;ring++){
    const rad=[r*.68,r,r*.44,r*.035][ring],level=[-.08,0,.57,1][ring]*h;
    for(let i=0;i<n;i++){
      const phi=i/n*TAU+angle;
      const wave=1+Math.sin(phi*5+seed)*.19+Math.cos(phi*3+seed)*.12+(random()-.5)*.19;
      const droop=ring<=1?Math.cos(phi*6+seed)*h*.08:0;
      positions.push(Math.cos(phi)*rad*wave,y+level+droop,Math.sin(phi)*rad*wave);
    }
  }
  for(let k=0;k<3;k++)for(let i=0;i<n;i++){
    const a=k*n+i,b=k*n+(i+1)%n,c=a+n,d=b+n;
    indices.push(a,c,b,b,c,d);
  }
  for(let i=1;i<n-1;i++)indices.push(0,i,i+1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  return tintGeo(g,0x254b32,0x708e53,seed,.35);
}
/** Long curled terminal branchlets break the perfect concentric skirt silhouette. */
function branchlet(y:number,r:number,h:number,angle:number,seed:number){
  const vertices:number[]=[],indices:number[]=[],n=7;
  for(let j=0;j<4;j++){
    const t=j/3,dist=r*(.36+t*.94),width=r*(.045+Math.sin(t*Math.PI)*.17);
    const height=h*(.06+Math.sin(t*Math.PI)*.20);
    for(let k=0;k<n;k++){
      const a=k/n*TAU,side=Math.cos(a)*width,up=Math.sin(a)*height;
      vertices.push(Math.cos(angle)*dist-Math.sin(angle)*side,y+h*(.21-t*.32)+up,Math.sin(angle)*dist+Math.cos(angle)*side);
    }
  }
  for(let j=0;j<3;j++)for(let k=0;k<n;k++){
    const a=j*n+k,b=j*n+(k+1)%n;indices.push(a,a+n,b,b,a+n,b+n);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
  return tintGeo(g,0x356044,0x90a96c,seed,.48);
}

export function createPineGeometry(seed=17,far=false,medium=false) {
  return detailedPine(seed,far,medium);
}

/** Sculpted leaf cluster, not a perfect sphere; wind-facing irregular silhouette. */
function leafCluster(cx:number,y:number,cz:number,sx:number,sy:number,sz:number,seed:number,far:boolean,
  dark=0x305b3b,light=0x8da760){
  const g=far?new THREE.IcosahedronGeometry(1,0):new THREE.IcosahedronGeometry(1,1);
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),yy=p.getY(i),z=p.getZ(i);
    const w=1+.13*Math.sin(x*8+z*7+seed)+.09*Math.cos(yy*10-x*8+seed);
    p.setXYZ(i,x*sx*w+cx,yy*sy*w+y,z*sz*w+cz);
  }
  p.needsUpdate=true;g.computeVertexNormals();
  return tintGeo(g,dark,light,seed,.44);
}
export function createDeciduousGeometry(seed=83,far=false,medium=false){
  return detailedDeciduous(seed,far,medium);
}

export function createAlpineBoulderGeometry(seed=122){
  const g=new THREE.IcosahedronGeometry(1,1);
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const w=.90+.13*Math.sin(x*8+z*5+seed)+.08*Math.cos(y*11-x*7+seed)+.055*Math.sin(z*17+y*12);
    p.setXYZ(i,x*w,y*w*.65+.50,z*w*.84);
  }
  p.needsUpdate=true;g.computeVertexNormals();
  // Gray granite with dark base and lichen-colored sun-facing fissures.
  return tintGeo(g,0x646b64,0xc5c0a6,seed,.28);
}
function createShrubGeometry(seed:number){
  const parts:THREE.BufferGeometry[]=[];
  for(let k=0;k<5;k++){
    const theta=k*TAU/5;
    parts.push(leafCluster(Math.cos(theta)*.21,.34+hash(k,2,seed)*.13,Math.sin(theta)*.21,.26,.31,.23,seed+k,true,0x2a5735,0x91a968));
  }
  parts.push(leafCluster(0,.66,0,.24,.26,.24,seed+20,true,0x3e6942,0xa5b96e));
  return mergeParts(parts);
}
function createFlowerGeometry(seed:number,hue:number,medium=false){
  return flowerClusterGeometry(seed,hue,medium);
}

class StaticHardware {
  private groups=new Map<THREE.Material,Array<THREE.Matrix4>>();
  private readonly dummy=new THREE.Object3D();
  constructor(private parent:THREE.Group,private geometry:THREE.BufferGeometry){}
  box(mat:THREE.Material,position:Tuple,scale:Tuple,rotation:Tuple=[0,0,0]){
    this.dummy.position.set(...position);this.dummy.scale.set(...scale);this.dummy.rotation.set(...rotation);
    this.dummy.updateMatrix();
    let arr=this.groups.get(mat);if(!arr){arr=[];this.groups.set(mat,arr);}arr.push(this.dummy.matrix.clone());
  }
  rod(mat:THREE.Material,start:Tuple,end:Tuple,radius:number){
    const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end),v=b.clone().sub(a);
    this.dummy.position.copy(a).addScaledVector(v,.5);this.dummy.scale.set(radius,v.length(),radius);
    this.dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());this.dummy.updateMatrix();
    let arr=this.groups.get(mat);if(!arr){arr=[];this.groups.set(mat,arr);}arr.push(this.dummy.matrix.clone());
  }
  flush(prefix:string){
    for(const [mat,transforms] of this.groups){
      const m=new THREE.InstancedMesh(this.geometry,mat,transforms.length);
      m.name=prefix+'-'+(mat.name||'material');
      transforms.forEach((t,i)=>m.setMatrixAt(i,t));m.instanceMatrix.needsUpdate=true;
      m.computeBoundingSphere();m.renderOrder=8;m.castShadow=true;m.receiveShadow=true;this.parent.add(m);
    }
    this.groups.clear();
  }
}
function addMesh(parent:THREE.Group,name:string,geometry:THREE.BufferGeometry,material:THREE.Material,
  position:Tuple,rotation:Tuple=[0,0,0]){
  const m=new THREE.Mesh(geometry,material);m.name=name;m.position.set(...position);m.rotation.set(...rotation);m.renderOrder=8;
  m.castShadow=material instanceof THREE.MeshStandardMaterial&&material.opacity>.98;m.receiveShadow=m.castShadow;
  parent.add(m);return m;
}
function labelTexture(resources:Disposable[],title:string,subtitle:string,accent='#efb66a'){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');c.width=512;c.height=192;
  const ctx=c.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#253b3e';ctx.fillRect(0,0,512,192);
  ctx.fillStyle=accent;ctx.fillRect(0,0,11,192);ctx.fillRect(25,142,62,5);
  ctx.textBaseline='middle';ctx.fillStyle='#eef5e6';ctx.font='bold 41px Arial, sans-serif';
  ctx.fillText(title,24,65);ctx.fillStyle=accent;ctx.font='23px Arial,sans-serif';ctx.fillText(subtitle,24,110);
  const tex=use(resources,new THREE.CanvasTexture(c));tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
const HABITAT_BODY_X=4.35,HABITAT_BODY_Z=2.85;
const DECK_LEFT=-5.3,DECK_RIGHT=8.8, DECK_BACK=-3.80, DECK_FRONT=4.80;
const DECK_HALF=(DECK_RIGHT-DECK_LEFT)/2,DECK_CENTER=(DECK_RIGHT+DECK_LEFT)/2;
const STAIRS_HALF=1.00,STAIRS_END=7.25;
const DECK_LIFT=.60;
const SOLAR_X=-6.65,SOLAR_Z=-1.8;

interface HabitatDetails {group:THREE.Group;deckY:number;windows:THREE.MeshStandardMaterial;panes:THREE.Mesh[];snow:{value:number};wet:{value:number};}
/** Detailed prefab research outpost. The footprint is meters, not orbital scale. */
function buildHabitat(options:EarthWorldModelOptions,x:number,z:number,resources:Disposable[]):HabitatDetails{
  const group=new THREE.Group();group.name='aurora-alpine-research-habitat';
  const ground=options.sample(x,z).height,deckY=ground+DECK_LIFT;
  // Coordinates inside this group are relative to the center, with base at ground.
  group.position.set(x,ground,z);
  const boxes=new StaticHardware(group,use(resources,new THREE.BoxGeometry(1,1,1)));
  const rods=new StaticHardware(group,use(resources,new THREE.CylinderGeometry(1,1,1,7,1)));
  const soft=new StaticHardware(group,use(resources,options.softwareGl?new THREE.BoxGeometry(1,1,1):new RoundedBoxGeometry(1,1,1,1,.09)));
  const mat=(name:string,color:number,roughness=.85,metalness=0)=>{
    const m=use(resources,shadedMaterial(color,roughness,metalness));m.name=name;return m;
  };
  const concrete=mat('rose-granite-piers',0xc5a5a1,.95);
  const timber=mat('paper-oiled-timber',0xc28a72,.93);
  const timberDark=mat('burnished-coral-timber',0x905d60,.91);
  const walls=mat('ivory-paper-plaster',0xebd5b3,.90);walls.emissive=new THREE.Color(0xc5a488);walls.emissiveIntensity=.12;
  const slate=mat('ink-folded-roof',0x27333f,.77,.02);
  const steel=mat('ink-frame',0x363c49,.7,.08);
  const metal=mat('champagne-trim',0xd6ad89,.68,.12);
  const rubber=mat('aubergine-shadow-trim',0x3d3445,.92);
  const blue=mat('photovoltaic-glass',0x48626d,.47,.14);
  const accent=mat('coral-enamel',0xd77976,.75,.02);
  const glass=mat('solar-control-glazing',0x9cbeb7,.28,.02);
  glass.opacity=.19;glass.depthWrite=false;glass.side=THREE.DoubleSide;
  const surfaces=use(resources,createArchitectureMaterials(options.softwareGl));
  surfaces.apply(timber,'timber');surfaces.apply(timberDark,'timber');surfaces.apply(walls,'plaster');
  surfaces.apply(concrete,'masonry');surfaces.apply(slate,'slate');surfaces.apply(steel,'metal');
  surfaces.apply(metal,'metal');surfaces.apply(blue,'solar');
  glass.emissive=new THREE.Color(0xf4ba8e);glass.emissiveIntensity=.03;
  const lamp=mat('amber-paper-lamps',0xffe4ad,.65);lamp.emissive=new THREE.Color(0xf8ad6c);lamp.emissiveIntensity=.8;
  const slateLight=mat('roof-fine-ribs',0x515562,.75,.03);
  const snow={value:0},wet={value:0};roofWeather(slate,snow,wet);roofWeather(slateLight,snow,wet);
  const deck=DECK_LIFT;
  // Offset viewing platform wraps the cabin, extending far toward the valley.
  for(const xx of [-4.8,-.4,4.1,8.1])for(const zz of [-3.15,.4,4.05]){
    const localGround=options.sample(x+xx,z+zz).height-ground;
    const h=Math.max(.24,deck-.12-localGround+.10);
    boxes.box(concrete,[xx,localGround+h/2-.06,zz],[.40,h,.40]);
    boxes.box(steel,[xx,deck-.20,zz],[.56,.16,.56]);
  }
  for(const xx of [-4.7,0,4.3,8.1])boxes.box(steel,[xx,deck-.16,.5],[.19,.22,8.3]);
  boxes.box(timberDark,[DECK_CENTER,deck-.10,.5],[DECK_HALF*2,.16,DECK_FRONT-DECK_BACK]);
  for(let i=0;i<39;i++){
    const zz=DECK_BACK+(i+.5)*(DECK_FRONT-DECK_BACK)/39;
    boxes.box(i%8===0?timberDark:timber,[DECK_CENTER,deck-.015,zz],[DECK_HALF*2,.054,.214]);
  }
  // Sculptural folded roof: west wall low, elevated east clerestory facing the sunrise.
  const wallLow=2.65,wallHigh=4.35,roofSlope=(wallHigh-wallLow)/(HABITAT_BODY_X*2);
  const roofY=(xx:number)=>deck+wallLow+(xx+HABITAT_BODY_X)*roofSlope;
  boxes.box(walls,[-HABITAT_BODY_X,deck+wallLow*.5,0],[.18,wallLow,5.7]);
  boxes.box(walls,[-1.4,deck+1.36,-HABITAT_BODY_Z],[5.8,2.72,.18]);
  // Rear and front tapered paper wall panels stop at window bays; genuine open entry.
  const solidPanel=(left:number,right:number,zz:number,bottom=0)=>{
    const sh=new THREE.Shape();sh.moveTo(left,bottom);sh.lineTo(right,bottom);sh.lineTo(right,roofY(right)-deck);sh.lineTo(left,roofY(left)-deck);sh.closePath();
    const geom=use(resources,new THREE.ShapeGeometry(sh));const m=addMesh(group,'folded-plaster-panel',geom,walls,[0,deck,zz]);
    m.material=walls;walls.side=THREE.DoubleSide;
  };
  solidPanel(-4.35,-1.05,2.85);solidPanel(-1.05,1.05,2.85,2.56);solidPanel(1.05,4.35,2.85,3.25);solidPanel(1.1,4.35,-2.85);
  // Panoramic east wall divided into tall hand-framed glass bays, triangular clerestory.
  const glassG=use(resources,new THREE.BoxGeometry(1,1,1));const panes:THREE.Mesh[]=[];
  const pane=(name:string,position:Tuple,scale:Tuple)=>{
    const m=addMesh(group,name,glassG,glass,position);m.scale.set(...scale);m.renderOrder=8.2;panes.push(m);return m;
  };
  for(let i=0;i<4;i++){
    const zz=-2.1+i*1.4;
    pane('panorama-east-glass',[4.35,deck+1.88,zz],[.045,3.50,1.34]);
    pane('panorama-clerestory',[4.35,deck+3.92,zz],[.042,.53,1.34]);
  }
  for(let i=0;i<5;i++)boxes.box(steel,[4.35,deck+2.15,-2.8+i*1.4],[.11,4.30,.095]);
  boxes.box(steel,[4.35,deck+3.65,0],[.12,.115,5.7]);
  boxes.box(steel,[4.35,deck+.16,0],[.14,.15,5.7]);
  // Framed glazing with copper pressure plates and substantial oak window seat.
  for(let i=0;i<5;i++){
    const zz=-2.8+i*1.4;
    boxes.box(metal,[4.415,deck+2.15,zz],[.025,4.22,.035]);
    for(const yy of [.40,1.80,3.54])boxes.box(rubber,[4.43,deck+yy,zz],[.025,.043,.055]);
  }
  boxes.box(timber,[4.16,deck+.19,0],[.35,.10,5.60]);
  boxes.box(metal,[4.43,deck+3.65,0],[.025,.045,5.67]);
  boxes.box(metal,[4.43,deck+.16,0],[.025,.045,5.67]);
  for(let i=0;i<2;i++){
    const xx=1.83+i*1.62;
    pane('panorama-south-glass',[xx,deck+1.62,2.85],[1.5,2.98,.045]);
    boxes.box(steel,[xx-.81,deck+1.70,2.85],[.092,3.4,.12]);
  }
  boxes.box(steel,[4.30,deck+1.72,2.85],[.10,3.44,.12]);
  boxes.box(steel,[2.72,deck+3.20,2.85],[3.20,.10,.12]);
  // A clear, walk-through doorway at center with two parked sliding panels.
  boxes.box(steel,[-1.04,deck+1.26,2.85],[.10,2.53,.15]);
  boxes.box(steel,[1.04,deck+1.26,2.85],[.10,2.53,.15]);
  boxes.box(steel,[0,deck+2.56,2.85],[2.18,.12,.15]);
  boxes.box(accent,[-.98,deck+1.18,3.01],[.09,.23,.10]);
  boxes.box(lamp,[0,deck+2.71,3.01],[.56,.07,.18]);
  // Actual parked sliding leaves, sill and warm recessed entrance luminaires.
  // Door opening remains unchanged, panels sit adjacent to existing walls.
  boxes.box(steel,[0,deck+2.64,3.12],[4.36,.078,.095]);
  for(const side of [-1,1]){
    const xx=side*1.57;
    for(const edge of [-.45,.45])boxes.box(steel,[xx+edge,deck+1.23,3.04],[.068,2.39,.067]);
    for(const edge of [.05,.72,2.40])boxes.box(steel,[xx,deck+edge,3.04],[.94,.085,.067]);
    boxes.box(timberDark,[xx,deck+.36,3.09],[.81,.65,.038]);
    pane('summit-open-sliding-door-glass',[xx,deck+1.52,3.10],[.80,1.57,.026]);
    boxes.box(metal,[xx-side*.34,deck+1.11,3.158],[.055,.29,.045]);
    boxes.box(steel,[xx,deck+2.48,3.13],[.20,.066,.079]);
  }
  boxes.box(metal,[0,deck+.014,2.86],[1.92,.027,.32]);
  boxes.box(timberDark,[0,deck+.027,3.53],[1.48,.023,.69]);
  for(let j=0;j<6;j++)boxes.box(timber,[-.60+j*.24,deck+.041,3.53],[.025,.012,.60]);
  boxes.box(steel,[0,deck+2.66,3.34],[.91,.083,.27]);boxes.box(lamp,[0,deck+2.625,3.35],[.76,.036,.20]);
  for(const side of [-1,1])for(const zz of [3.92,4.62])boxes.box(lamp,[side*.85,deck+.042,zz],[.10,.055,.17]);
  // Sloping roof folds, generous overhang, dark silhouette and restrained seams.
  const slopeAngle=Math.atan(roofSlope),roofSpan=10.6,roofMid=roofY(.0)+.14;
  boxes.box(slate,[0,roofMid,0],[roofSpan,.19,7.5],[0,0,slopeAngle]);
  boxes.box(steel,[0,roofMid-.02,3.76],[roofSpan,.26,.13],[0,0,slopeAngle]);
  boxes.box(accent,[0,roofMid-.155,3.83],[roofSpan,.034,.038],[0,0,slopeAngle]);
  boxes.box(steel,[0,roofMid-.02,-3.76],[roofSpan,.26,.13],[0,0,slopeAngle]);
  for(let i=0;i<14;i++){
    const zz=-3.53+i*.54;
    boxes.box(slateLight,[-.028,roofMid+.115,zz],[roofSpan-.18,.025,.035],[0,0,slopeAngle]);
  }
  // Copper gutter and drainage detail, flush with architecture.
  for(const side of [-1,1]){
    rods.rod(metal,[-5.31,roofMid-5.31*roofSlope-.15,side*3.88],[5.31,roofMid+5.31*roofSlope-.15,side*3.88],.066);
    rods.rod(metal,[-4.38,deck+.13,side*2.86],[-4.38,roofY(-4.38)-.14,side*2.86],.046);
    rods.rod(metal,[-4.38,roofY(-4.38)-.14,side*2.86],[-4.88,roofY(-4.38)-.05,side*3.72],.046);
  }
  for(let j=0;j<7;j++){
    const zz=-2.70+j*.90;
    boxes.box(timberDark,[0,roofMid-.31,zz],[8.55,.14,.14],[0,0,slopeAngle]);
  }
  // Human-scale interior: paper pendants, wrap-around lounge, dining/work surface, bookcase.
  boxes.box(timberDark,[-1.0,deck+.035,-.5],[5.65,.07,4.2]);
  boxes.box(walls,[-3.42,deck+.45,-.50],[1.24,.42,3.22]);
  boxes.box(timber,[-3.95,deck+.81,-.50],[.22,.91,3.22]);
  for(const zz of [-1.62,-.55,.52])soft.box(accent,[-3.40,deck+.70,zz],[.98,.16,.95]);
  boxes.box(timber,[.05,deck+.77,-1.55],[2.24,.12,1.03]);
  for(const xx of [-.85,.95])for(const zz of [-1.91,-1.20])boxes.box(steel,[xx,deck+.37,zz],[.078,.74,.078]);
  boxes.box(walls,[-2.23,deck+1.12,-2.62],[2.8,2.18,.42]);
  for(let row=0;row<4;row++){
    boxes.box(timberDark,[-2.23,deck+.28+row*.53,-2.37],[2.71,.055,.25]);
    for(let i=0;i<5;i++)boxes.box(i%3===0?accent:i%3===1?slateLight:metal,[-3.35+i*.41,deck+.46+row*.53,-2.38],[.17,.27+(i%2)*.1,.18]);
  }
  for(const xx of [-1.7,1.25]){
    rods.rod(steel,[xx,roofY(xx)-.10,-.7],[xx,deck+2.58,-.7],.016);
    const shade=use(resources,new THREE.ConeGeometry(.30,.36,8,1,true));
    addMesh(group,'folded-paper-pendant',shade,lamp,[xx,deck+2.52,-.7],[Math.PI,0,0]);
    const bulb=use(resources,new THREE.SphereGeometry(.095,9,6));addMesh(group,'warm-pendant-light',bulb,lamp,[xx,deck+2.38,-.7]);
  }
  // A lived-in galley and reading corner: original alpine stationery,
  // ceramic cups, enamel kettle, tactile woven floor and warm interior lights.
  const woven=mat('woven-sand-rug',0xc6ab85,.98),wovenDark=mat('woven-ink-stripe',0x5f6764,.98);
  surfaces.apply(woven,'weave');surfaces.apply(wovenDark,'weave');
  boxes.box(woven,[.52,deck+.082,.50],[2.85,.018,2.35]);
  for(const zz of [-.58,-.39,1.38,1.57])boxes.box(wovenDark,[.52,deck+.094,zz],[2.76,.012,.052]);
  for(const xx of [-.76,1.8])boxes.box(wovenDark,[xx,deck+.094,.50],[.055,.012,2.24]);
  const cushion=surfaces.apply(mat('upholstered-coral-linen',0xd58b82,.97),'weave');
  for(const zz of [-1.62,-.55,.52]){
    soft.box(cushion,[-3.52,deck+.91,zz],[.18,.45,.88],[0,0,-.12]);
    boxes.box(woven,[-3.44,deck+.797,zz],[.85,.024,.045]);
  }
  const kitchenX=2.82,kitchenZ=-2.49;
  boxes.box(timber,[kitchenX,deck+.47,kitchenZ],[2.25,.88,.62]);
  boxes.box(walls,[kitchenX,deck+.96,kitchenZ],[2.34,.10,.68]);
  for(let j=0;j<3;j++){const xx=kitchenX-.73+j*.73;boxes.box(timberDark,[xx,deck+.48,kitchenZ+.325],[.69,.78,.04]);boxes.box(metal,[xx,deck+.79,kitchenZ+.356],[.24,.036,.035]);}
  for(let j=0;j<3;j++){
    const xx=kitchenX-.73+j*.73;
    for(const side of [-1,1])boxes.box(metal,[xx+side*.305,deck+.48,kitchenZ+.351],[.025,.73,.021]);
    for(const yy of [.14,.82])boxes.box(timber,[xx,deck+yy,kitchenZ+.35],[.64,.035,.023]);
  }
  boxes.box(rubber,[kitchenX-.65,deck+1.027,kitchenZ],[.55,.032,.47]);boxes.box(metal,[kitchenX+.48,deck+1.04,kitchenZ],[.45,.044,.35]);
  rods.rod(metal,[kitchenX+.48,deck+1.055,kitchenZ-.05],[kitchenX+.48,deck+1.24,kitchenZ-.05],.027);
  rods.rod(metal,[kitchenX+.48,deck+1.24,kitchenZ-.05],[kitchenX+.48,deck+1.24,kitchenZ+.13],.027);
  const kettleGeo=use(resources,new THREE.SphereGeometry(.126,12,9));
  addMesh(group,'enamel-tea-kettle',kettleGeo,accent,[kitchenX-.66,deck+1.15,kitchenZ]);
  const kettleHandle=use(resources,new THREE.TorusGeometry(.09,.013,6,14,Math.PI));
  addMesh(group,'enamel-kettle-handle',kettleHandle,steel,[kitchenX-.66,deck+1.22,kitchenZ]);
  for(const [xx,zz] of [[-.50,-1.57],[.68,-1.38],[kitchenX+.93,kitchenZ-.04]]){
    const cupGeo=use(resources,new THREE.CylinderGeometry(.062,.050,.11,12));
    addMesh(group,'ceramic-reading-mug',cupGeo,walls,[xx,deck+(xx>1?1.07:.895),zz]);
    addMesh(group,'ceramic-mug-handle',use(resources,new THREE.TorusGeometry(.036,.009,6,10)),accent,[xx+.062,deck+(xx>1?1.07:.895),zz],[0,Math.PI/2,0]);
  }
  boxes.box(walls,[-.08,deck+.844,-1.65],[.43,.027,.30],[0,.13,0]);
  boxes.box(accent,[-.08,deck+.861,-1.65],[.37,.014,.25],[0,.13,0]);
  for(const xx of [-.16,.01,.12])boxes.box(timberDark,[xx,deck+.872,-1.65],[.012,.007,.17],[0,.13,0]);
  // Framed, original stylized mountain-relief wall art and a soft reading lamp.
  boxes.box(timberDark,[-2.50,deck+1.84,2.76],[1.4,.83,.07]);
  boxes.box(walls,[-2.50,deck+1.84,2.71],[1.29,.72,.04]);
  for(let i=0;i<4;i++)boxes.box(i%2===0?accent:slateLight,[-2.91+i*.27,deck+1.73+i*.05,2.68],[.42,.24+i*.04,.018],[0,0,.27*(i%2?1:-1)]);
  const lampStemX=-4.03,lampStemZ=1.82;
  rods.rod(steel,[lampStemX,deck+.04,lampStemZ],[lampStemX,deck+1.47,lampStemZ],.024);
  addMesh(group,'summit-reading-lantern',use(resources,new THREE.ConeGeometry(.18,.23,10,1,true)),lamp,[lampStemX,deck+1.47,lampStemZ],[Math.PI,0,0]);
  // Cushions and outdoor low side table enrich the terrace without crowding it.
  soft.box(woven,[-3.42,deck+.94,-.91],[.35,.39,.16],[0,0,.22]);
  soft.box(wovenDark,[-3.41,deck+.94,.28],[.37,.39,.15],[0,0,-.18]);
  boxes.box(timber,[7.31,deck+.46,.13],[.58,.09,.62]);
  for(const xx of [7.12,7.50])for(const zz of [-.07,.33])boxes.box(steel,[xx,deck+.22,zz],[.055,.44,.055]);
  addMesh(group,'terrace-lantern',use(resources,new THREE.CylinderGeometry(.11,.12,.25,10)),lamp,[7.31,deck+.65,.13]);
  // External cedar screens add rhythm to the closed western side.
  for(let i=0;i<19;i++)boxes.box(i%5===0?timberDark:timber,[-4.46,deck+1.35,-2.57+i*.285],[.10,2.5,.058]);
  // Solar installation on independent stands, frame and individually batched cells.
  for(const xx of [SOLAR_X]){
    const zz=SOLAR_Z,gy=options.sample(x+xx,z+zz).height-ground;
    for(const dz of [-.73,.73])rods.rod(metal,[xx,gy,dz+zz],[xx,gy+1.33,dz+zz],.047);
    const tilt=-.42,panelY=gy+1.42;
    boxes.box(steel,[xx,panelY,zz],[1.96,.115,1.88],[tilt,0,0]);
    for(let col=0;col<6;col++)for(let row=0;row<6;row++){
      const xCell=xx+(col-2.5)*.295,zLocal=(row-2.5)*.285;
      boxes.box(blue,[xCell,panelY+Math.cos(tilt)*.077-Math.sin(tilt)*zLocal,zz+Math.cos(tilt)*zLocal+Math.sin(tilt)*.077],[.276,.026,.263],[tilt,0,0]);
    }
  }
  // Small original rooftop weather instrument, integrated with the folded architecture.
  const mastX=-3.32,mastZ=-2.35,baseY=roofY(mastX)+.22;
  rods.rod(steel,[mastX,baseY,mastZ],[mastX,baseY+1.38,mastZ],.034);
  rods.rod(metal,[mastX-.32,baseY+1.14,mastZ],[mastX+.32,baseY+1.14,mastZ],.021);
  const meter=use(resources,new THREE.IcosahedronGeometry(.13,0));
  addMesh(group,'summit-weather-sensor',meter,accent,[mastX,baseY+1.39,mastZ]);
  // Actual door approach rails and stairs; exterior deck is walkable.
  const railY=deck+.92;
  // Thin dark posts and two tension cables retain an open visual horizon.
  for(const [start,end] of [
    [[DECK_LEFT,DECK_BACK],[DECK_LEFT,DECK_FRONT]],[[DECK_RIGHT,DECK_BACK],[DECK_RIGHT,DECK_FRONT]],
    [[DECK_LEFT,DECK_BACK],[DECK_RIGHT,DECK_BACK]],[[DECK_LEFT,DECK_FRONT],[-STAIRS_HALF,DECK_FRONT]],
    [[STAIRS_HALF,DECK_FRONT],[DECK_RIGHT,DECK_FRONT]]
  ]){
    const length=Math.hypot(end[0]-start[0],end[1]-start[1]),n=Math.ceil(length/2.15);
    for(let i=0;i<=n;i++){
      const t=i/n,xx=start[0]+(end[0]-start[0])*t,zz=start[1]+(end[1]-start[1])*t;
      rods.rod(steel,[xx,deck,zz],[xx,railY,zz],.032);
    }
    for(const yy of [railY,deck+.49,deck+.23]) rods.rod(steel,[start[0],yy,start[1]],[end[0],yy,end[1]],yy===railY?.035:.012);
  }
  const bottomGround=options.sample(x,z+STAIRS_END).height-ground;
  const steps=7,stepD=(STAIRS_END-DECK_FRONT)/steps;
  for(let i=0;i<steps;i++){
    const zz=DECK_FRONT+(i+.5)*stepD;
    const top=deck+(bottomGround-deck)*(i+1)/steps;
    const bottom=options.sample(x,z+zz).height-ground-.06;
    const h=Math.max(.10,top-bottom);
    boxes.box(timber,[0,top-h*.5,zz],[STAIRS_HALF*2,h,stepD+.015]);
    boxes.box(accent,[0,top+.011,zz+stepD*.43],[STAIRS_HALF*2,.022,.025]);
  }
  for(const side of [-1,1]){
    rods.rod(steel,[side*STAIRS_HALF,deck+.88,DECK_FRONT],[side*STAIRS_HALF,bottomGround+.84,STAIRS_END],.042);
    for(const t of [0,.48,1]){
      const y=deck+(bottomGround-deck)*t,zz=DECK_FRONT+(STAIRS_END-DECK_FRONT)*t;
      rods.rod(steel,[side*STAIRS_HALF,y,zz],[side*STAIRS_HALF,y+.88,zz],.036);
    }
  }
  // Valley-facing seats on the terrace, with low silhouette and unobstructed circulation.
  for(const zz of [-1.65,1.38]){
    boxes.box(timber,[6.1,deck+.46,zz],[.54,.12,1.55]);
    boxes.box(timberDark,[5.83,deck+.79,zz],[.10,.52,1.55]);
    for(const dz of [-.52,.52])boxes.box(steel,[6.13,deck+.23,zz+dz],[.35,.45,.067]);
  }
  // Two off-white stone planters with sculptured coral foliage.
  for(const [xx,zz] of [[-4.7,3.8],[7.85,-3.05]]){
    boxes.box(walls,[xx,deck+.29,zz],[.62,.58,.62]);
    const bush=use(resources,createShrubGeometry(321));
    const m=addMesh(group,'coral-terrace-planter',bush,use(resources,vertexMaterial()),[xx,deck+.48,zz]);m.scale.setScalar(.66);
  }
  // Sign and marker at deck approach; bitmap generated solely from original text.
  boxes.box(steel,[-2.50,deck+2.12,2.977],[2.64,.88,.085]);
  const panel=labelTexture(resources,'A U R O R A','REFÚGIO DO MIRANTE','#efb6a3');
  if(panel){
    const signMat=use(resources,new THREE.MeshBasicMaterial({map:panel,transparent:true,depthWrite:true,depthTest:true}));
    addMesh(group,'aurora-field-observatory-sign',use(resources,new THREE.PlaneGeometry(2.58,.83)),signMat,[-2.50,deck+2.12,3.024]);
  }
  const siteSignX=-1.85,siteSignZ=7.72,signGround=options.sample(x+siteSignX,z+siteSignZ).height-ground;
  rods.rod(steel,[siteSignX,signGround,siteSignZ],[siteSignX,signGround+1.44,siteSignZ],.045);
  boxes.box(slate,[siteSignX,signGround+1.20,siteSignZ],[.94,.44,.08]);
  const way=labelTexture(resources,'ESTAÇÃO ↑','TRILHA ALPINA');
  if(way){const m=use(resources,new THREE.MeshBasicMaterial({map:way,transparent:true,depthWrite:true}));addMesh(group,'trail-direction-sign',use(resources,new THREE.PlaneGeometry(.89,.40)),m,[siteSignX,signGround+1.20,siteSignZ+.047]);}
  // Original small kilometer/trail marker on the path from spawn.
  const tx=7.5,tz=11.8,ty=options.sample(x+tx,z+tz).height-ground;
  rods.rod(metal,[tx,ty,tz],[tx,ty+1.05,tz],.034);
  boxes.box(accent,[tx,ty+.89,tz],[.28,.28,.045]);
  soft.flush('habitat-soft-furnishings');boxes.flush('habitat-batched-hardware');rods.flush('habitat-batched-structure');
  return {group,deckY,windows:glass,panes,snow,wet};
}

interface Candidate {x:number;z:number;height:number;scale:number;rotation:number;species:number;color:number;radius:number}
const TREE_CELL=5.8,ROCK_CELL=6.2,FLOWER_CELL=2.55;
const emptyCandidate=():Candidate=>({x:0,z:0,height:0,scale:1,rotation:0,species:0,color:0,radius:0});
function inPreserve(x:number,z:number,hx:number,hz:number){
  return Math.hypot(x-hx,z-hz)<23||isStationPreserve(x,z,2.8);
}
/** Low flora may occupy the outer summit meadow, unlike tall trees, but
 * must never invade the shelter, terrace/stair or accessible approach. */
function inHabitatFootprint(x:number,z:number,hx:number,hz:number){
  const dx=x-hx,dz=z-hz;
  return isStationPreserve(x,z,.8)||(dx>DECK_LEFT-1.0&&dx<DECK_RIGHT+1.0&&dz>DECK_BACK-1.0&&dz<DECK_FRONT+1.0)||
    (Math.abs(dx)<STAIRS_HALF+1.2&&dz>DECK_FRONT-.3&&dz<STAIRS_END+1.5);
}
function horizonTreeGeometry(pine:boolean){
  const parts:THREE.BufferGeometry[]=[];
  parts.push(coloredRod([0,0,0],[0,.72,0],.034,.005,0x4e4334,0x9a8561,67,4));
  if(pine){
    for(let i=0;i<3;i++){
      const size=.22-i*.053;
      const g=new THREE.ConeGeometry(size,.40,6,1);g.translate(0,.32+i*.21,0);
      parts.push(tintGeo(g,0x234d32,0x73975e,77+i,.35));
    }
  }else{
    const g=new THREE.IcosahedronGeometry(1,0);g.scale(.28,.25,.27);g.translate(.02,.71,0);
    parts.push(tintGeo(g,0x315a34,0x9dac68,98,.5));
    const h=new THREE.IcosahedronGeometry(1,0);h.scale(.20,.18,.19);h.translate(-.13,.65,.03);
    parts.push(tintGeo(h,0x315a34,0x8da462,99,.5));
  }
  return mergeParts(parts);
}
/** Deterministically sampled placement avoids water, paths, the camp and spawn. */
export function sampleAlpineTreeCell(cx:number,cz:number,options:EarthWorldModelOptions,out:Candidate=emptyCandidate()):Candidate|null{
  const hx=options.habitatX??EARTH_HABITAT_X,hz=options.habitatZ??EARTH_HABITAT_Z;
  const x=(cx+.13+.74*hash(cx,cz,11))*TREE_CELL,z=(cz+.13+.74*hash(cx,cz,21))*TREE_CELL;
  if(inPreserve(x,z,hx,hz))return null;
  const s=options.sample(x,z);
  // Sparse meadow edges are retained even below the forest-line density cutoff.
  const density=clamp(.09+.92*s.forest-.43*s.snow-.25*s.rockiness,.015,.93);
  if(s.waterDepth>.035||s.riverDistance<2.1||s.trailWeight>.21||s.snow>.80||hash(cx,cz,28)>density)return null;
  const gy=s.height;
  const grade=Math.max(Math.abs(options.sample(x+1.0,z).height-gy),Math.abs(options.sample(x,z+1.0).height-gy));
  if(grade>.68)return null;
  const deciduous=hash(cx,cz,31)<clamp(.33-s.snow*.30-s.rockiness*.13,.08,.37);
  const scale=deciduous?4.2+hash(cx,cz,32)*4.8:5.1+hash(cx,cz,32)*6.8;
  out.x=x;out.z=z;out.height=gy-.05;out.scale=scale;out.rotation=hash(cx,cz,33)*TAU;
  out.species=deciduous?1:0;out.color=hash(cx,cz,34);out.radius=scale*(deciduous?.055:.042)+.26;return out;
}

function makePool(group:THREE.Group,resources:Disposable[],name:string,geometry:THREE.BufferGeometry,material:THREE.Material,count:number){
  use(resources,geometry);
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  mesh.name=name;mesh.count=0;mesh.renderOrder=8;mesh.frustumCulled=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);return mesh;
}
/**
 * Soft projected contact occlusion: one instanced transparent draw, positioned
 * in the tangent plane of each dry terrain patch. This is not a light shadow
 * map; it avoids hard, directionally incorrect shadows as the sun moves.
 */
function createContactOcclusion(group:THREE.Group,resources:Disposable[],capacity:number){
  const geometry=use(resources,new THREE.PlaneGeometry(2,2));
  geometry.rotateX(-Math.PI/2);
  const strengths=new Float32Array(capacity),shapes=new Float32Array(capacity);
  const strengthAttribute=new THREE.InstancedBufferAttribute(strengths,1).setUsage(THREE.DynamicDrawUsage);
  const shapeAttribute=new THREE.InstancedBufferAttribute(shapes,1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aStrength',strengthAttribute);geometry.setAttribute('aShape',shapeAttribute);
  const light={value:1};
  const material=use(resources,new THREE.ShaderMaterial({
    uniforms:{uLight:light},
    vertexShader:`
      attribute float aStrength;
      attribute float aShape;
      varying vec2 vUV;
      varying float vStrength;
      varying float vShape;
      void main(){
        vUV=uv*2.0-1.0;vStrength=aStrength;vShape=aShape;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform float uLight;
      varying vec2 vUV;
      varying float vStrength;
      varying float vShape;
      void main(){
        float roundDist=length(vUV);
        float boxDist=mix(max(abs(vUV.x),abs(vUV.y)),roundDist,0.20);
        float d=mix(roundDist,boxDist,vShape);
        float falloff=1.0-smoothstep(0.16,0.98,d);
        float core=1.0-smoothstep(0.0,0.54,d);
        float shade=falloff*(0.60+0.40*core)*vStrength*(0.56+0.44*uLight);
        if(shade<0.004)discard;
        gl_FragColor=vec4(vec3(0.024,0.035,0.028),shade);
      }`,
    transparent:true,depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-2
  }));
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);
  mesh.name='earth-soft-terrain-contact-occlusion';
  mesh.count=0;mesh.renderOrder=7.85;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);
  return {mesh,strengths,shapes,strengthAttribute,shapeAttribute,light,capacity};
}

export function createEarthWorldModels(options:EarthWorldModelOptions):EarthWorldModelHandle{
  const group=new THREE.Group();group.name='earth-alpine-valley-models';
  const resources:Disposable[]=[],software=options.softwareGl===true||(typeof window!=='undefined'&&window.innerWidth<900&&window.matchMedia?.('(pointer:coarse)').matches===true);
  const hx=options.habitatX??EARTH_HABITAT_X,hz=options.habitatZ??EARTH_HABITAT_Z;
  const habitat=buildHabitat(options,hx,hz,resources);group.add(habitat.group);
  const stations=buildEarthStationModels(options,group);
  const canopyWind={value:0},canopyTime={value:0},canopyWet={value:0},canopySnow={value:0};
  const material=use(resources,vertexMaterial()),plantTexture=vegetationTexture(resources),foliageMaterial=use(resources,vegetationMaterial(canopyWind,canopyTime,canopyWet,canopySnow,plantTexture));
  // Geometry detail only for the near field; silhouettes preserve distant forest
  // density without re-creating trees as individual objects.
  const pineNear=makePool(group,resources,'alpine-pine-near-instanced',createPineGeometry(27,false,software),foliageMaterial,software?150:260);
  const pineFar=makePool(group,resources,'alpine-pine-distant-instanced',createPineGeometry(27,true),foliageMaterial,software?510:1180);
  const decidNear=makePool(group,resources,'alpine-deciduous-near-instanced',createDeciduousGeometry(91,false,software),foliageMaterial,software?90:170);
  const decidFar=makePool(group,resources,'alpine-deciduous-distant-instanced',createDeciduousGeometry(91,true),foliageMaterial,software?290:600);
  const rock=makePool(group,resources,'terrain-granite-boulders-instanced',createAlpineBoulderGeometry(221),material,software?175:390);
  const shrub=makePool(group,resources,'terrain-alpine-shrubs-instanced',createShrubGeometry(182),foliageMaterial,software?140:320);
  const flowerA=makePool(group,resources,'meadow-yellow-wildflowers-instanced',createFlowerGeometry(12,0xf4ce56,software),foliageMaterial,software?100:220);
  const flowerB=makePool(group,resources,'meadow-lilac-wildflowers-instanced',createFlowerGeometry(29,0xb87fce,software),foliageMaterial,software?100:220);
  const flowerC=makePool(group,resources,'meadow-white-wildflowers-instanced',createFlowerGeometry(45,0xf9eecf,software),foliageMaterial,software?100:220);
  const pineHorizon=makePool(group,resources,'valley-pine-horizon-instanced',horizonTreeGeometry(true),material,software?640:1600);
  const decidHorizon=makePool(group,resources,'valley-deciduous-horizon-instanced',horizonTreeGeometry(false),material,software?420:1050);
  const pineVariant=makePool(group,resources,'alpine-pine-spreading-variant',createPineGeometry(71,false,software),foliageMaterial,software?90:160);
  const broadleafVariant=makePool(group,resources,'alpine-birch-pale-bark-variant',createDeciduousGeometry(122,false,software),foliageMaterial,software?55:105);
  const ferns=makePool(group,resources,'meadow-fern-fronds-instanced',fernGeometry(182,software),foliageMaterial,software?92:180);
  const pools=[pineNear,pineFar,decidNear,decidFar,rock,shrub,flowerA,flowerB,flowerC,pineHorizon,decidHorizon,pineVariant,broadleafVariant,ferns];
  const occlusion=createContactOcclusion(group,resources,software?180:420);
  const shadowDummy=new THREE.Object3D(),shadowNormal=new THREE.Vector3(),worldUp=new THREE.Vector3(0,1,0);
  let shadowCount=0;
  const capacities=pools.map(m=>m.instanceMatrix.count),counts=new Int32Array(pools.length);
  const dummy=new THREE.Object3D(),tint=new THREE.Color(),candidate=emptyCandidate();
  const nearRadius=software?45:68,farRadius=software?120:184;
  const horizonRadius=software?380:520,horizonCell=software?14:12.5;
  const rockRadius=software?59:91,flowerRadius=software?24:38;
  // Bounded array of collider x,z,r triples; queries allocate no objects.
  const colliders=new Float32Array((capacities.slice(0,5).reduce((a,b)=>a+b,0)+capacities[11]+capacities[12])*3);
  let nCollider=0,snapX=NaN,snapZ=NaN,disposed=false;
  let vegetationDetail:EarthDetail='high',shadowsEnabled=true;
  const snapCell=13.5;
  function addCollider(x:number,z:number,r:number){if(nCollider>=colliders.length)return;colliders[nCollider++]=x;colliders[nCollider++]=z;colliders[nCollider++]=r;}
  function addShadow(x:number,z:number,rx:number,rz:number,strength:number,shape=0) {
    if(!shadowsEnabled||shadowCount>=occlusion.capacity||Math.hypot(x-snapX,z-snapZ)>(software?43:nearRadius+12)&&shape===0)return;
    const center=options.sample(x,z);
    if(center.waterDepth>.012||center.riverDistance<.5)return;
    const clearance=Math.max(.08,center.riverDistance-.30);
    const scale=Math.min(1,clearance/Math.max(rx,rz));
    rx*=scale;rz*=scale;
    if(Math.min(rx,rz)<.06)return;
    const step=Math.max(.25,Math.min(.65,Math.min(rx,rz)*.42));
    const hX=options.sample(x+step,z).height-options.sample(x-step,z).height;
    const hZ=options.sample(x,z+step).height-options.sample(x,z-step).height;
    shadowNormal.set(-hX/(step*2),1,-hZ/(step*2)).normalize();
    shadowDummy.position.set(x-snapX,center.height+.065,z-snapZ);
    shadowDummy.scale.set(rx,1,rz);
    shadowDummy.quaternion.setFromUnitVectors(worldUp,shadowNormal);
    shadowDummy.updateMatrix();
    occlusion.mesh.setMatrixAt(shadowCount,shadowDummy.matrix);
    occlusion.strengths[shadowCount]=strength;occlusion.shapes[shadowCount]=shape;shadowCount++;
  }
  function put(idx:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,rotation:number,variation:number){
    const i=counts[idx];if(i>=capacities[idx])return false;
    dummy.position.set(x-snapX,y,z-snapZ);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,rotation,0);dummy.updateMatrix();
    const mesh=pools[idx];mesh.setMatrixAt(i,dummy.matrix);
    if(idx<4||idx===11||idx===12)tint.setRGB(.80+variation*.18,.88+variation*.13,.79+variation*.13);
    else tint.setRGB(.85+variation*.16,.89+variation*.12,.80+variation*.16);
    mesh.setColorAt(i,tint);counts[idx]++;
    if(idx<4||idx===11||idx===12){
      // Dense base occlusion below trunk; wider, faint crown footprint.
      addShadow(x,z,Math.max(.48,sx*.22),Math.max(.42,sz*.19),.37);
      if(idx===0||idx===2||idx===11||idx===12)addShadow(x,z,Math.max(.20,sx*.065),Math.max(.19,sz*.065),.34);
    }else if(idx===4)addShadow(x,z,Math.max(.16,sx*.98),Math.max(.15,sz*.88),.45);
    else if(idx===5||idx===13)addShadow(x,z,sx*.57,sz*.50,.25);
    return true;
  }
  function rebuild(cx:number,cz:number){
    counts.fill(0);nCollider=0;shadowCount=0;
    const density=vegetationDetail==='low'?.40:vegetationDetail==='medium'?.72:1;
    const distanceFactor=vegetationDetail==='low'?.63:vegetationDetail==='medium'?.85:1;
    const centerX=cx*snapCell,centerZ=cz*snapCell;
    snapX=centerX;snapZ=centerZ;
    // The raised cabin/deck remains softly grounded on its graded pad.
    if(Math.hypot(hx-snapX,hz-snapZ)<farRadius+12){
      addShadow(hx+DECK_CENTER,hz+.52,DECK_HALF+1.1,(DECK_FRONT-DECK_BACK)*.5+.85,.35,1);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        addShadow(hx-4.8+i*4.30,hz-3.15+j*3.60,.55,.51,.38);
      }
      addShadow(hx,hz+5.8,1.3,1.25,.26,1);
      addShadow(hx+SOLAR_X,hz+SOLAR_Z,1.06,.89,.25);
    }
    for(const p of stations.shadowPads){if(Math.hypot(p.x-snapX,p.z-snapZ)<farRadius+12)addShadow(p.x,p.z,p.rx,p.rz,.33,1);}
    const treeCells=Math.ceil(farRadius/TREE_CELL)+1,tx=Math.floor(centerX/TREE_CELL),tz=Math.floor(centerZ/TREE_CELL);
    // Generate near candidates first, preventing distant cells from consuming
    // a close-up instance budget. Exact cells/seed persist across LOD swaps.
    for(let pass=0;pass<2;pass++)for(let dz=-treeCells;dz<=treeCells;dz++)for(let dx=-treeCells;dx<=treeCells;dx++){
      const cellX=tx+dx,cellZ=tz+dz;
      const estimate=Math.hypot((cellX+.5)*TREE_CELL-centerX,(cellZ+.5)*TREE_CELL-centerZ);
      if(estimate>farRadius+TREE_CELL||(pass===0&&estimate>nearRadius+TREE_CELL)||(pass===1&&estimate<nearRadius-TREE_CELL))continue;
      if(hash(cellX,cellZ,317)>density)continue;
      const t=sampleAlpineTreeCell(cellX,cellZ,options,candidate);if(!t)continue;
      const dist=Math.hypot(t.x-centerX,t.z-centerZ);
      const near=dist<nearRadius;
      if((pass===0)!==near||dist>farRadius)continue;
      const idx=t.species===0?(near?(t.color>.63?11:0):1):(near?(t.color>.62?12:2):3),stretch=.89+t.color*.20;
      if(put(idx,t.x,t.height,t.z,t.scale*stretch,t.scale,t.scale*(1.06-t.color*.15),t.rotation,t.color))
        addCollider(t.x,t.z,t.radius);
    }
    // Ultra-low triangle count silhouettes give the valley a real forested
    // horizon; nearby trees use the existing deterministic high-detail grid.
    const hc=Math.ceil(horizonRadius/horizonCell),htx=Math.floor(centerX/horizonCell),htz=Math.floor(centerZ/horizonCell);
    for(let dz=-hc;dz<=hc;dz++)for(let dx=-hc;dx<=hc;dx++){
      const cx=htx+dx,cz=htz+dz;
      const x=(cx+.12+.76*hash(cx,cz,301))*horizonCell,z=(cz+.12+.76*hash(cx,cz,302))*horizonCell;
      const distance=Math.hypot(x-centerX,z-centerZ);
      if(distance<farRadius-4||distance>horizonRadius*distanceFactor||inPreserve(x,z,hx,hz)||hash(cx,cz,320)>density)continue;
      const field=options.sample(x,z);
      if(field.waterDepth>.02||field.riverDistance<3.||field.trailWeight>.2||field.snow>.68)continue;
      const chance=clamp(field.forest*.96+.033-field.rockiness*.16,0.,.86);
      const variation=hash(cx,cz,303);
      if(variation>chance)continue;
      const tall=3.6+hash(cx,cz,304)*4.6;
      const kind=hash(cx,cz,305)<.64?9:10;
      put(kind,x,field.height-.08,z,tall,tall,tall,hash(cx,cz,306)*TAU,variation);
    }
    const rockCells=Math.ceil(rockRadius/ROCK_CELL)+1,rx=Math.floor(centerX/ROCK_CELL),rz=Math.floor(centerZ/ROCK_CELL);
    for(let dz=-rockCells;dz<=rockCells;dz++)for(let dx=-rockCells;dx<=rockCells;dx++){
      const cx=rx+dx,cz=rz+dz,x=(cx+.2+hash(cx,cz,71)*.6)*ROCK_CELL,z=(cz+.2+hash(cx,cz,72)*.6)*ROCK_CELL;
      if(Math.hypot(x-centerX,z-centerZ)>rockRadius||inPreserve(x,z,hx,hz))continue;
      const s=options.sample(x,z);if(s.waterDepth>.06||s.trailWeight>.20)continue;
      const r=hash(cx,cz,73);
      if(r<.10+s.rockiness*.50){
        const scale=.16+Math.pow(hash(cx,cz,74),1.7)*(1.18+s.rockiness*1.36);
        if(put(4,x,s.height-.11*scale,z,scale,scale*(.66+hash(cx,cz,76)*.57),scale*(.78+hash(cx,cz,77)*.24),hash(cx,cz,78)*TAU,r)&&scale>.44)addCollider(x,z,scale*.72+.19);
      }else if(r>.66-s.forest*.25&&s.forest>.11&&s.snow<.40&&hash(cx,cz,83)<density){
        const scale=.65+hash(cx,cz,81)*.55;
        put(hash(cx,cz,84)>.48?13:5,x,s.height-.04,z,scale,scale,scale,hash(cx,cz,82)*TAU,r);
      }
    }
    // Small flowers only in clear, dry alpine meadow. Existing grass/particle
    // layer supplies wind movement; these are actual close-scale mesh details.
    const flowerCells=Math.ceil(flowerRadius/FLOWER_CELL)+1,fx=Math.floor(centerX/FLOWER_CELL),fz=Math.floor(centerZ/FLOWER_CELL);
    for(let dz=-flowerCells;dz<=flowerCells;dz++)for(let dx=-flowerCells;dx<=flowerCells;dx++){
      const cx=fx+dx,cz=fz+dz,x=(cx+.12+hash(cx,cz,93)*.76)*FLOWER_CELL,z=(cz+.12+hash(cx,cz,94)*.76)*FLOWER_CELL;
      if(Math.hypot(x-centerX,z-centerZ)>flowerRadius*distanceFactor||inHabitatFootprint(x,z,hx,hz)||hash(cx,cz,100)>density)continue;
      const s=options.sample(x,z),r=hash(cx,cz,95);
      if(s.waterDepth>.02||s.trailWeight>.16||s.snow>.2||s.rockiness>.68||r>.73-s.forest*.24)continue;
      const idx=6+Math.floor(hash(cx,cz,96)*3),scale=.64+hash(cx,cz,98)*.64;
      put(idx,x,s.height-.012,z,scale,scale,scale,hash(cx,cz,97)*TAU,r);
    }
    occlusion.mesh.count=shadowCount;occlusion.mesh.instanceMatrix.needsUpdate=true;
    occlusion.strengthAttribute.needsUpdate=true;occlusion.shapeAttribute.needsUpdate=true;
    for(let i=0;i<pools.length;i++){
      const mesh=pools[i];mesh.count=counts[i];mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  }
  function walkableHeight(x:number,z:number):number|null{
    const otherHeight=stations.walkableHeight(x,z);if(otherHeight!==null)return otherHeight;
    const dx=x-hx,dz=z-hz;
    if(dx>=DECK_LEFT&&dx<=DECK_RIGHT&&dz>=DECK_BACK&&dz<=DECK_FRONT)return habitat.deckY;
    if(Math.abs(dx)<=STAIRS_HALF&&dz>DECK_FRONT&&dz<=STAIRS_END){
      const steps=7,stepD=(STAIRS_END-DECK_FRONT)/steps;
      const i=Math.min(steps-1,Math.floor((dz-DECK_FRONT)/stepD));
      const bottom=options.sample(hx,hz+STAIRS_END).height;
      return habitat.deckY+(bottom-habitat.deckY)*(i+1)/steps;
    }
    return null;
  }
  function isBlocked(x:number,z:number){
    if(disposed)return false;
    if(stations.isBlocked(x,z))return true;
    const dx=x-hx,dz=z-hz;
    // Walk-through southern door, perimeter walls, actual furnishing footprints.
    const inRect=(cx:number,cz:number,rx:number,rz:number)=>Math.abs(dx-cx)<rx&&Math.abs(dz-cz)<rz;
    if(inRect(-HABITAT_BODY_X,0,.19,2.95)||inRect(HABITAT_BODY_X,0,.19,2.95)||inRect(0,-HABITAT_BODY_Z,4.45,.19))return true;
    if(Math.abs(dz-HABITAT_BODY_Z)<.19&&Math.abs(dx)>STAIRS_HALF-.10&&Math.abs(dx)<HABITAT_BODY_X+.1)return true;
    if(inRect(-3.42,-.5,.79,1.72)||inRect(.05,-1.55,1.22,.64)||inRect(-2.23,-2.62,1.5,.33)||inRect(2.82,-2.49,1.21,.39)||inRect(-4.03,1.82,.15,.15))return true;
    if(inRect(SOLAR_X,SOLAR_Z,1.16,1.17)||inRect(6.1,-1.65,.46,.87)||inRect(6.1,1.38,.46,.87)||inRect(7.31,.13,.35,.38))return true;
    if((Math.abs(dx-DECK_LEFT)<.14||Math.abs(dx-DECK_RIGHT)<.14)&&dz>DECK_BACK-.09&&dz<DECK_FRONT+.1)return true;
    if(Math.abs(dz-DECK_BACK)<.14&&dx>DECK_LEFT-.1&&dx<DECK_RIGHT+.1)return true;
    if(Math.abs(dz-DECK_FRONT)<.17&&Math.abs(dx)>STAIRS_HALF-.06&&dx>DECK_LEFT-.13&&dx<DECK_RIGHT+.13)return true;
    if(Math.abs(Math.abs(dx)-STAIRS_HALF)<.09&&dz>DECK_FRONT&&dz<STAIRS_END)return true;
    for(let i=0;i<nCollider;i+=3){
      const xx=x-colliders[i],zz=z-colliders[i+1];if(xx*xx+zz*zz<colliders[i+2]**2)return true;
    }
    return false;
  }
  function update(walkX:number,walkZ:number,time=0,light=1,wind=0,wet=0,detail:EarthDetail='high',shadows=true,snowCover=0){
    if(disposed||!Number.isFinite(walkX)||!Number.isFinite(walkZ))return;
    canopyTime.value=time;canopyWind.value=clamp(wind);canopyWet.value=clamp(wet);canopySnow.value=clamp(snowCover);habitat.snow.value=clamp(snowCover);habitat.wet.value=clamp(wet);
    const changed=detail!==vegetationDetail||shadows!==shadowsEnabled;
    vegetationDetail=detail;shadowsEnabled=shadows;
    const cx=Math.floor(walkX/snapCell+.5),cz=Math.floor(walkZ/snapCell+.5);
    if(cx*snapCell!==snapX||cz*snapCell!==snapZ||changed)rebuild(cx,cz);
    occlusion.mesh.visible=shadowsEnabled;
    // Keep geometry centered on walker while static landmark remains fixed to world.
    for(const mesh of pools)mesh.position.set(snapX-walkX,0,snapZ-walkZ);
    occlusion.mesh.position.set(snapX-walkX,0,snapZ-walkZ);occlusion.light.value=clamp(light);
    // The surface parent normalizes mesh order during construction; keep this
    // transparent depth-tested decal between water and foreground models.
    occlusion.mesh.renderOrder=7.85;
    habitat.group.position.x=hx-walkX;habitat.group.position.z=hz-walkZ;
    habitat.windows.emissiveIntensity=.035+(1-clamp(light))*.27;
    for(const pane of habitat.panes)pane.renderOrder=8.2;
    stations.update(walkX,walkZ,clamp(light),time,wind,snowCover,wet);
  }
  update(hx+10,hz+12);
  return {group,stations:EARTH_STATIONS,update,isBlocked,walkableHeight,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();
    stations.dispose();resources.forEach(r=>r.dispose());group.clear();
  }};
}
