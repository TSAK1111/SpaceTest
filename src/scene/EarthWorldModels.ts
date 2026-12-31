/** Original, terrain-anchored procedural alpine valley vegetation and habitat. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  update(walkX:number,walkZ:number,time?:number,light?:number):void;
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

function vegetationMaterial(){
  const mat=vertexMaterial();
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAlpineFoliage;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAlpineFoliage=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vAlpineFoliage;
      float alpineGrain(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      float alpineNoise(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
        return mix(mix(mix(alpineGrain(i),alpineGrain(i+vec3(1,0,0)),f.x),mix(alpineGrain(i+vec3(0,1,0)),alpineGrain(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(alpineGrain(i+vec3(0,0,1)),alpineGrain(i+vec3(1,0,1)),f.x),mix(alpineGrain(i+vec3(0,1,1)),alpineGrain(i+vec3(1,1,1)),f.x),f.y),f.z);
      }`).replace('#include <color_fragment>',`#include <color_fragment>
      float footprint=max(length(dFdx(vAlpineFoliage)),length(dFdy(vAlpineFoliage)));
      float leafGrain=alpineNoise(vAlpineFoliage*vec3(70.0,103.0,70.0));
      float coarse=alpineNoise(vAlpineFoliage*vec3(31.0,39.0,31.0));
      diffuseColor.rgb*=mix(1.0,.69+leafGrain*.42+coarse*.20,1.0-smoothstep(.016,.055,footprint));
      `);
  };
  mat.customProgramCacheKey=()=> 'alpine-needle-grain-v1';return mat;
}

function tintGeo(geometry:THREE.BufferGeometry,dark:number,light:number,seed:number,vertical=.33){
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
  geometry.setAttribute('color',new THREE.BufferAttribute(values,3));return geometry;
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
  return tintGeo(g,dark,light,seed);
}

/** Irregular skirt, shoulder and curved crown — pine bough tiers instead of flat cones. */
function needleTier(y:number,r:number,h:number,angle:number,seed:number,far:boolean){
  const random=rng(seed),n=far?10:22;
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
  return tintGeo(g,0x173d2f,0x65915b,seed,.35);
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
  return tintGeo(g,0x214d35,0x719b65,seed,.48);
}

export function createPineGeometry(seed=17,far=false) {
  const random=rng(seed),parts:THREE.BufferGeometry[]=[];
  parts.push(coloredRod([0,0,0],[.012,.94,-.01],.032,.005,0x51412e,0x9b8460,seed,far?5:9));
  const tiers=far?4:8;
  for(let i=0;i<tiers;i++){
    const t=i/tiers;
    const y=.19+t*.70,r=(.245*(1-t*.84))*(.88+random()*.21),h=.21+random()*.055;
    const angle=random()*TAU;
    parts.push(needleTier(y,r,h,angle,seed+i*13,far));
    if(!far&&i<6){
      for(let k=0;k<4;k++){
        const a=angle+k*TAU/4+random()*.32;
        parts.push(coloredRod([.008,y+.035,0],[Math.cos(a)*r*.81,y-.023,Math.sin(a)*r*.81],.008,.0018,0x594b37,0x8f7956,seed+i*7+k,5));
        parts.push(branchlet(y,r*(.88+random()*.15),h,a,seed+i*8+k));
      }
    }
  }
  return mergeParts(parts);
}

/** Sculpted leaf cluster, not a perfect sphere; wind-facing irregular silhouette. */
function leafCluster(cx:number,y:number,cz:number,sx:number,sy:number,sz:number,seed:number,far:boolean,
  dark=0x355932,light=0x8bad5b){
  const g=far?new THREE.IcosahedronGeometry(1,0):new THREE.SphereGeometry(1,12,9);
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),yy=p.getY(i),z=p.getZ(i);
    const w=1+.13*Math.sin(x*8+z*7+seed)+.09*Math.cos(yy*10-x*8+seed);
    p.setXYZ(i,x*sx*w+cx,yy*sy*w+y,z*sz*w+cz);
  }
  p.needsUpdate=true;g.computeVertexNormals();
  return tintGeo(g,dark,light,seed,.44);
}
export function createDeciduousGeometry(seed=83,far=false){
  const random=rng(seed),parts:THREE.BufferGeometry[]=[];
  parts.push(coloredRod([-.012,0,0],[.015,.69,.01],.045,.015,0x5c4d3e,0xa49478,seed,far?6:10));
  const n=far?4:7;
  for(let i=0;i<n;i++){
    const theta=i/n*TAU+random()*.53;
    const r=.155+random()*.10, x=Math.cos(theta)*r,z=Math.sin(theta)*r,y=.63+random()*.17;
    parts.push(coloredRod([.01,.32+i*.026,0],[x,y,z],.016,.005,0x5d5444,0x8f8067,seed+i,far?5:8));
    if(!far)parts.push(coloredRod([x*.65,y-.13,z*.65],[x*.97,y+.10,z*.97],.009,.002,0x635745,0x9a8968,seed+i+20,5));
    parts.push(leafCluster(x,y+.055,z,.16+random()*.055,.185+random()*.055,.17+random()*.055,seed+i*9,far));
    if(!far)parts.push(leafCluster(x*1.28,y+.11,z*1.14,.10,.12,.12,seed+i*9+44,false));
  }
  parts.push(leafCluster(.01,.88,-.015,.22,.17,.22,seed+92,far));
  return mergeParts(parts);
}
export function createAlpineBoulderGeometry(seed=122){
  const g=new THREE.SphereGeometry(1,15,10);
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const w=.90+.13*Math.sin(x*8+z*5+seed)+.08*Math.cos(y*11-x*7+seed)+.055*Math.sin(z*17+y*12);
    p.setXYZ(i,x*w,y*w*.65+.50,z*w*.84);
  }
  p.needsUpdate=true;g.computeVertexNormals();
  // Gray granite with dark base and lichen-colored sun-facing fissures.
  return tintGeo(g,0x575e51,0xb8b9a7,seed,.28);
}
function createShrubGeometry(seed:number){
  const parts:THREE.BufferGeometry[]=[];
  for(let k=0;k<5;k++){
    const theta=k*TAU/5;
    parts.push(leafCluster(Math.cos(theta)*.21,.34+hash(k,2,seed)*.13,Math.sin(theta)*.21,.26,.31,.23,seed+k,true,0x294e36,0x8aa662));
  }
  parts.push(leafCluster(0,.66,0,.24,.26,.24,seed+20,true,0x31563b,0xa0b96a));
  return mergeParts(parts);
}
function createFlowerGeometry(seed:number,hue:number){
  const parts:THREE.BufferGeometry[]=[];
  const random=rng(seed);
  for(let k=0;k<3;k++){
    const x=(random()-.5)*.24,z=(random()-.5)*.22,h=.18+random()*.19;
    parts.push(coloredRod([x,0,z],[x+.02,h,z-.02],.012,.007,0x315d34,0x73974d,seed+k,5));
    for(let side of [-1,1])parts.push(leafCluster(x+side*.045,h*.43,z,.058,.022,.034,seed+k*5+side,true,0x356037,0x7f9b4d));
    const center=new THREE.IcosahedronGeometry(.025,1);
    center.translate(x+.02,h,z-.02);parts.push(tintGeo(center,0xd49837,0xffe492,seed+k));
    for(let i=0;i<5;i++){
      const theta=i*TAU/5,petal=new THREE.IcosahedronGeometry(1,0);
      petal.scale(.048,.017,.028);petal.rotateY(-theta);petal.translate(x+.02+Math.cos(theta)*.043,h+.002,z-.02+Math.sin(theta)*.043);
      parts.push(tintGeo(petal,hue,hue,seed+i));
    }
  }
  return mergeParts(parts);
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
      m.computeBoundingSphere();m.renderOrder=8;this.parent.add(m);
    }
    this.groups.clear();
  }
}
function addMesh(parent:THREE.Group,name:string,geometry:THREE.BufferGeometry,material:THREE.Material,
  position:Tuple,rotation:Tuple=[0,0,0]){
  const m=new THREE.Mesh(geometry,material);m.name=name;m.position.set(...position);m.rotation.set(...rotation);m.renderOrder=8;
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
function surfaceMap(resources:Disposable[],kind:'timber'|'cladding'|'glass'){
  const w=128,h=128,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h,noise=hash(x,y,28);
    let value:number;
    if(kind==='timber')value=.78+.10*Math.sin(u*85+Math.sin(v*9)*.7)+.036*Math.sin(u*271+v*11)+noise*.085;
    else if(kind==='cladding')value=.88+noise*.095+.02*Math.sin(u*38+v*29);
    else value=.62+.28*(1-v)+.10*Math.exp(-Math.pow((u-.16-v*.21)/.035,2));
    const i=(y*w+x)*4,b=Math.round(clamp(value)*255);
    data[i]=data[i+1]=data[i+2]=b;data[i+3]=255;
  }
  const t=use(resources,new THREE.DataTexture(data,w,h,THREE.RGBAFormat));
  t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
  return t;
}

const HABITAT_BODY_X=4.35,HABITAT_BODY_Z=2.85;
const DECK_HALF=5.25, DECK_BACK=-3.50, DECK_FRONT=4.80;
const STAIRS_HALF=1.00,STAIRS_END=7.25;
const DECK_LIFT=.82;

interface HabitatDetails {group:THREE.Group;deckY:number;windows:THREE.MeshStandardMaterial;}
/** Detailed prefab research outpost. The footprint is meters, not orbital scale. */
function buildHabitat(options:EarthWorldModelOptions,x:number,z:number,resources:Disposable[]):HabitatDetails{
  const group=new THREE.Group();group.name='aurora-alpine-research-habitat';
  const ground=options.sample(x,z).height,deckY=ground+DECK_LIFT;
  // Coordinates inside this group are relative to the center, with base at ground.
  group.position.set(x,ground,z);
  const boxes=new StaticHardware(group,use(resources,new THREE.BoxGeometry(1,1,1)));
  const rods=new StaticHardware(group,use(resources,new THREE.CylinderGeometry(1,1,1,7,1)));
  const mat=(name:string,color:number,roughness=.85,metalness=0)=>{
    const m=use(resources,shadedMaterial(color,roughness,metalness));m.name=name;return m;
  };
  const concrete=mat('concrete-piers',0x8c948d,.95);
  const timber=mat('oiled-cedar',0x9a714c,.87);
  const timberDark=mat('weathered-cedar',0x70503b,.92);
  const walls=mat('warm-fiberclad',0xc2bea5,.8);
  const slate=mat('standing-seam-roof',0x34464d,.57,.25);
  const steel=mat('matte-anthracite-frame',0x314145,.48,.48);
  const metal=mat('brushed-aluminium',0x9ba9a9,.43,.53);
  const rubber=mat('gaskets',0x1d292d,.92);
  const blue=mat('photovoltaic-glass',0x354f78,.33,.44);
  const accent=mat('safety-amber',0xecb160,.57,.05);
  const glass=mat('solar-control-glazing',0x83b1ba,.24,.16);
  timber.map=timberDark.map=surfaceMap(resources,'timber');walls.map=surfaceMap(resources,'cladding');glass.map=surfaceMap(resources,'glass');
  glass.emissive=new THREE.Color(0xf3b276);glass.emissiveIntensity=.035;
  const lamp=mat('warm-interior-lamps',0xfaffe1,.5);lamp.emissive=new THREE.Color(0xffba73);lamp.emissiveIntensity=.48;
  const slateLight=mat('roof-ribbing',0x4b6067,.58,.32);
  const deck=DECK_LIFT;
  // Terrain-specific piers and continuous bracketed deck support.
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const xx=-4.55+i*3.03,zz=-2.85+j*3.47;
    const localGround=options.sample(x+xx,z+zz).height-ground;
    const h=Math.max(.24,deck-.12-localGround+.10);
    boxes.box(concrete,[xx,localGround+h/2-.06,zz],[.37,h,.37]);
    boxes.box(steel,[xx,deck-.23,zz],[.52,.17,.52]);
  }
  for(const xx of [-4.55,0,4.55])boxes.box(steel,[xx,deck-.18,.58],[.18,.25,8.07]);
  boxes.box(timberDark,[0,deck-.11,.65],[DECK_HALF*2,.17,DECK_FRONT-DECK_BACK]);
  for(let i=0;i<37;i++){
    const zz=DECK_BACK+(i+.5)*(DECK_FRONT-DECK_BACK)/37;
    boxes.box(i%7===0?timberDark:timber,[0,deck-.015,zz],[DECK_HALF*2,.055,.215]);
  }
  // Main envelope: warm fiber-cement and vertical battens contrast a slate roof.
  const wallH=2.65,wallY=deck+wallH*.5;
  // Rear and sides; front wall divided into structural jambs around windows.
  boxes.box(walls,[0,wallY,-HABITAT_BODY_Z],[8.7,wallH,.15]);
  boxes.box(walls,[-HABITAT_BODY_X,wallY,0],[.15,wallH,5.7]);
  boxes.box(walls,[HABITAT_BODY_X,wallY,0],[.15,wallH,5.7]);
  boxes.box(walls,[0,deck+.22,HABITAT_BODY_Z],[8.7,.44,.16]);
  boxes.box(walls,[0,deck+2.39,HABITAT_BODY_Z],[8.7,.52,.16]);
  for(const xx of [-4.18,-1.55,1.60,4.18])boxes.box(walls,[xx,wallY,HABITAT_BODY_Z],[.32,wallH,.17]);
  // Warm cedar accent columns and deep battens around rear and side façades.
  for(let i=0;i<35;i++){
    const xx=-4.23+i*.249;
    boxes.box(i%7===0?timberDark:timber,[xx,wallY,-2.954],[.042,2.52,.056]);
  }
  for(const side of [-1,1])for(let i=0;i<22;i++){
    const zz=-2.62+i*.249;
    // Leave the upper ribbon window clear of cladding (lower panel battens).
    boxes.box(i%6===0?timberDark:timber,[side*4.45,deck+.53,zz],[.052,.92,.045]);
  }

  // Glazing is inset behind real deep framing, reveals and mullions.
  function frontWindow(cx:number,width:number){
    const y=deck+1.47,h=1.67,zz=HABITAT_BODY_Z-.07;
    boxes.box(rubber,[cx,y,zz],[width+.12,h+.15,.08]);
    boxes.box(glass,[cx,y,zz+.045],[width,h,.10]);
    for(const dx of [-width*.5,0,width*.5])boxes.box(steel,[cx+dx,y,zz+.13],[.067,h+.15,.14]);
    for(const dy of [-h*.5,h*.5])boxes.box(steel,[cx,y+dy,zz+.13],[width+.12,.07,.14]);
    boxes.box(metal,[cx,y-h*.5-.048,zz+.16],[width+.21,.055,.22]);
  }
  frontWindow(-2.83,2.05);frontWindow(2.87,2.10);
  // Entrance with a visible solid insulated mullion and access keypad.
  boxes.box(steel,[0,deck+1.11,2.90],[1.55,2.22,.16]);
  boxes.box(glass,[0,deck+1.22,3.007],[1.24,1.87,.09]);
  boxes.box(rubber,[0,deck+1.12,3.068],[.045,2.08,.085]);
  boxes.box(metal,[-.26,deck+1.10,3.124],[.24,.043,.08]);
  boxes.box(metal,[.26,deck+1.10,3.124],[.24,.043,.08]);
  boxes.box(accent,[.86,deck+1.38,3.04],[.17,.27,.06]);
  boxes.box(rubber,[.86,deck+1.41,3.079],[.095,.105,.018]);
  boxes.box(lamp,[0,deck+2.55,3.22],[.62,.08,.30]);
  // Side ribbon glazing, dark recessed trims.
  for(const side of [-1,1]){
    for(const zz of [-1.62,.0,1.62]){
      boxes.box(rubber,[side*4.44,deck+1.91,zz],[.085,.71,1.40]);
      boxes.box(glass,[side*4.49,deck+1.91,zz],[.085,.58,1.28]);
      boxes.box(steel,[side*4.54,deck+1.91,zz],[.10,.64,.055]);
    }
  }
  // Sloped standing-seam roof with soffit, gables, fascia and visible seam lines.
  const eave=deck+wallH,rise=1.42,ridge=eave+rise,half=4.75,angle=Math.atan(rise/half),slope=Math.hypot(half,rise);
  const gableShape=new THREE.Shape();gableShape.moveTo(-4.35,0);gableShape.lineTo(4.35,0);gableShape.lineTo(0,rise*.94);gableShape.closePath();
  const gableGeo=use(resources,new THREE.ShapeGeometry(gableShape));
  addMesh(group,'front-gable',gableGeo,walls,[0,eave,2.83]);
  addMesh(group,'rear-gable',gableGeo,walls,[0,eave,-2.83],[0,Math.PI,0]);
  for(const side of [-1,1]){
    const rot=-side*angle;
    boxes.box(slate,[side*half*.5,eave+rise*.5+.045,0],[slope+.20,.13,6.55],[0,0,rot]);
    const normal=new THREE.Vector3(-Math.sin(rot),Math.cos(rot),0);
    for(let i=0;i<19;i++){
      const zz=-3.15+i*.35;
      boxes.box(slateLight,[side*half*.5+normal.x*.095,eave+rise*.5+.045+normal.y*.095,zz],[slope+.20,.032,.038],[0,0,rot]);
    }
    boxes.box(steel,[side*half,eave+.01,0],[.108,.17,6.63]);
  }
  boxes.box(slateLight,[0,ridge+.09,0],[.24,.12,6.68]);
  // Solar installation on independent stands, frame and individually batched cells.
  for(const xx of [-6.5,6.45]){
    const zz=-.65,gy=options.sample(x+xx,z+zz).height-ground;
    for(const dz of [-.73,.73])rods.rod(metal,[xx,gy,dz+zz],[xx,gy+1.33,dz+zz],.047);
    const tilt=-.42,panelY=gy+1.42;
    boxes.box(steel,[xx,panelY,zz],[1.96,.115,1.88],[tilt,0,0]);
    for(let col=0;col<6;col++)for(let row=0;row<6;row++){
      const xCell=xx+(col-2.5)*.295,zLocal=(row-2.5)*.285;
      boxes.box(blue,[xCell,panelY+Math.cos(tilt)*.077-Math.sin(tilt)*zLocal,zz+Math.cos(tilt)*zLocal+Math.sin(tilt)*.077],[.276,.026,.263],[tilt,0,0]);
    }
  }
  // Observatory dome atop an auxiliary octagonal rear lab.
  const domeX=2.83,domeZ=-1.25,domeBase=eave+rise*.31;
  const ringGeo=use(resources,new THREE.CylinderGeometry(1.04,1.10,.44,24));
  addMesh(group,'observatory-base-ring',ringGeo,metal,[domeX,domeBase,domeZ]);
  const domeGeo=use(resources,new THREE.SphereGeometry(1.02,24,16,0,TAU,0,Math.PI/2));
  addMesh(group,'observatory-rotating-dome',domeGeo,slateLight,[domeX,domeBase+.22,domeZ]);
  const domeSlot=use(resources,new THREE.SphereGeometry(1.028,10,14,Math.PI*.46,Math.PI*.10,0,Math.PI/2));
  addMesh(group,'observatory-telescope-slit',domeSlot,rubber,[domeX,domeBase+.22,domeZ]);
  // Weather mast/anemometer and communication dish, articulated support.
  const mastX=-2.9,mastZ=-1.65,baseY=eave+rise*.42;
  rods.rod(metal,[mastX,baseY,mastZ],[mastX,baseY+1.85,mastZ],.04);
  for(const dx of [-.32,.32])rods.rod(metal,[mastX,baseY+1.60,mastZ],[mastX+dx,baseY+1.60,mastZ],.018);
  const dishPoints=Array.from({length:11},(_,i)=>{const t=i/10;return new THREE.Vector2(Math.max(.001,t*.40),t*t*.12)});
  const dishGeo=use(resources,new THREE.LatheGeometry(dishPoints,24));
  const dishMat=use(resources,new THREE.MeshStandardMaterial({color:0xa8b5b8,roughness:.43,metalness:.45,transparent:true,depthWrite:true,side:THREE.DoubleSide}));
  addMesh(group,'radio-telemetry-dish',dishGeo,dishMat,[mastX,baseY+1.11,mastZ],[.70,0,-.36]);
  // Actual door approach rails and stairs; exterior deck is walkable.
  const railY=deck+1.0;
  for(const side of [-1,1]){
    for(const xx of [side*DECK_HALF,side*3.8,side*2.45,side*1.17]){
      rods.rod(steel,[xx,deck,DECK_FRONT-.08],[xx,railY,DECK_FRONT-.08],.035);
    }
    rods.rod(steel,[side*STAIRS_HALF,railY,DECK_FRONT-.08],[side*DECK_HALF,railY,DECK_FRONT-.08],.045);
    rods.rod(steel,[side*STAIRS_HALF,deck+.50,DECK_FRONT-.08],[side*DECK_HALF,deck+.50,DECK_FRONT-.08],.025);
    for(const zz of [-2.9,-.85,1.1,3.0,4.7])rods.rod(steel,[side*DECK_HALF,deck,zz],[side*DECK_HALF,railY,zz],.038);
    rods.rod(steel,[side*DECK_HALF,railY,-3.4],[side*DECK_HALF,railY,DECK_FRONT-.08],.045);
    rods.rod(steel,[side*DECK_HALF,deck+.49,-3.4],[side*DECK_HALF,deck+.49,DECK_FRONT-.08],.027);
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
  // Benches, instrument case, vent louvers, bollard lamp and field console.
  for(const xx of [-3.55,3.48]){
    boxes.box(timber,[xx,deck+.46,4.0],[1.45,.13,.45]);
    boxes.box(timberDark,[xx,deck+.77,4.21],[1.45,.43,.072]);
    for(const dx of [-.52,.52])boxes.box(steel,[xx+dx,deck+.23,4.0],[.075,.46,.34]);
  }
  for(let i=0;i<3;i++){
    boxes.box(i===1?accent:slate,[3.6-i*.58,deck+.25,-3.15],[.50,.48,.56]);
    boxes.box(metal,[3.6-i*.58,deck+.44,-2.84],[.35,.055,.05]);
  }
  for(let i=0;i<8;i++)boxes.box(metal,[-4.49,deck+.8+i*.09,1.70],[.06,.048,.67]);
  // Sign and marker at deck approach; bitmap generated solely from original text.
  boxes.box(steel,[0,deck+2.79,3.16],[3.85,.44,.085]);
  const panel=labelTexture(resources,'AURORA / 01','OBSERVATÓRIO DE CAMPO');
  if(panel){
    const signMat=use(resources,new THREE.MeshBasicMaterial({map:panel,transparent:true,depthWrite:true,depthTest:true}));
    addMesh(group,'aurora-field-observatory-sign',use(resources,new THREE.PlaneGeometry(3.79,.43)),signMat,[0,deck+2.79,3.207]);
  }
  const siteSignX=-1.85,siteSignZ=7.72,signGround=options.sample(x+siteSignX,z+siteSignZ).height-ground;
  rods.rod(steel,[siteSignX,signGround,siteSignZ],[siteSignX,signGround+1.44,siteSignZ],.045);
  boxes.box(slate,[siteSignX,signGround+1.20,siteSignZ],[.94,.44,.08]);
  const way=labelTexture(resources,'ESTAÇÃO ↑','TRILHA ALPINA');
  if(way){const m=use(resources,new THREE.MeshBasicMaterial({map:way,transparent:true,depthWrite:true}));addMesh(group,'trail-direction-sign',use(resources,new THREE.PlaneGeometry(.89,.40)),m,[siteSignX,signGround+1.20,siteSignZ+.047]);}
  // Original small kilometer/trail marker on the path from spawn.
  const tx=(0-x)*.51+1.50,tz=(0-z)*.51,ty=options.sample(x+tx,z+tz).height-ground;
  rods.rod(metal,[tx,ty,tz],[tx,ty+1.05,tz],.034);
  boxes.box(accent,[tx,ty+.89,tz],[.28,.28,.045]);
  boxes.flush('habitat-batched-hardware');rods.flush('habitat-batched-structure');
  return {group,deckY,windows:glass};
}

interface Candidate {x:number;z:number;height:number;scale:number;rotation:number;species:number;color:number;radius:number}
const TREE_CELL=7.1,ROCK_CELL=6.2,FLOWER_CELL=3.25;
const emptyCandidate=():Candidate=>({x:0,z:0,height:0,scale:1,rotation:0,species:0,color:0,radius:0});
function inPreserve(x:number,z:number,hx:number,hz:number){
  return Math.hypot(x,z)<10.0||(Math.abs(x-hx)<10.2&&Math.abs(z-hz)<10.4);
}
/** Deterministically sampled placement avoids water, paths, the camp and spawn. */
export function sampleAlpineTreeCell(cx:number,cz:number,options:EarthWorldModelOptions,out:Candidate=emptyCandidate()):Candidate|null{
  const hx=options.habitatX??14,hz=options.habitatZ??-30;
  const x=(cx+.13+.74*hash(cx,cz,11))*TREE_CELL,z=(cz+.13+.74*hash(cx,cz,21))*TREE_CELL;
  if(inPreserve(x,z,hx,hz))return null;
  const s=options.sample(x,z);
  // Sparse meadow edges are retained even below the forest-line density cutoff.
  const density=clamp(.14+.74*s.forest-.43*s.snow-.27*s.rockiness,.03,.89);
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
  const hx=options.habitatX??14,hz=options.habitatZ??-30;
  const habitat=buildHabitat(options,hx,hz,resources);group.add(habitat.group);
  const material=use(resources,vertexMaterial()),foliageMaterial=use(resources,vegetationMaterial());
  // Geometry detail only for the near field; silhouettes preserve distant forest
  // density without re-creating trees as individual objects.
  const pineNear=makePool(group,resources,'alpine-pine-near-instanced',createPineGeometry(27,software),foliageMaterial,software?180:330);
  const pineFar=makePool(group,resources,'alpine-pine-distant-instanced',createPineGeometry(27,true),foliageMaterial,software?410:1000);
  const decidNear=makePool(group,resources,'alpine-deciduous-near-instanced',createDeciduousGeometry(91,software),foliageMaterial,software?100:200);
  const decidFar=makePool(group,resources,'alpine-deciduous-distant-instanced',createDeciduousGeometry(91,true),foliageMaterial,software?220:480);
  const rock=makePool(group,resources,'terrain-granite-boulders-instanced',createAlpineBoulderGeometry(221),material,software?175:390);
  const shrub=makePool(group,resources,'terrain-alpine-shrubs-instanced',createShrubGeometry(182),foliageMaterial,software?140:320);
  const flowerA=makePool(group,resources,'meadow-yellow-wildflowers-instanced',createFlowerGeometry(12,0xffdc7a),material,software?65:170);
  const flowerB=makePool(group,resources,'meadow-lilac-wildflowers-instanced',createFlowerGeometry(29,0xa4a2e2),material,software?65:170);
  const flowerC=makePool(group,resources,'meadow-white-wildflowers-instanced',createFlowerGeometry(45,0xeef2cf),material,software?65:170);
  const pools=[pineNear,pineFar,decidNear,decidFar,rock,shrub,flowerA,flowerB,flowerC];
  const occlusion=createContactOcclusion(group,resources,software?180:420);
  const shadowDummy=new THREE.Object3D(),shadowNormal=new THREE.Vector3(),worldUp=new THREE.Vector3(0,1,0);
  let shadowCount=0;
  const capacities=pools.map(m=>m.instanceMatrix.count),counts=new Int32Array(pools.length);
  const dummy=new THREE.Object3D(),tint=new THREE.Color(),candidate=emptyCandidate();
  const nearRadius=software?45:68,farRadius=software?105:168;
  const rockRadius=software?59:91,flowerRadius=software?22:34;
  // Bounded array of collider x,z,r triples; queries allocate no objects.
  const colliders=new Float32Array((capacities.slice(0,5).reduce((a,b)=>a+b,0))*3);
  let nCollider=0,snapX=NaN,snapZ=NaN,disposed=false;
  const snapCell=13.5;
  function addCollider(x:number,z:number,r:number){if(nCollider>=colliders.length)return;colliders[nCollider++]=x;colliders[nCollider++]=z;colliders[nCollider++]=r;}
  function addShadow(x:number,z:number,rx:number,rz:number,strength:number,shape=0) {
    if(shadowCount>=occlusion.capacity||Math.hypot(x-snapX,z-snapZ)>(software?43:nearRadius+12)&&shape===0)return;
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
    if(idx<4)tint.setRGB(.80+variation*.18,.88+variation*.13,.79+variation*.13);
    else tint.setRGB(.85+variation*.16,.89+variation*.12,.80+variation*.16);
    mesh.setColorAt(i,tint);counts[idx]++;
    if(idx<4){
      // Dense base occlusion below trunk; wider, faint crown footprint.
      addShadow(x,z,Math.max(.48,sx*.22),Math.max(.42,sz*.19),.37);
      if(idx===0||idx===2)addShadow(x,z,Math.max(.20,sx*.065),Math.max(.19,sz*.065),.34);
    }else if(idx===4)addShadow(x,z,Math.max(.16,sx*.98),Math.max(.15,sz*.88),.45);
    else if(idx===5)addShadow(x,z,sx*.57,sz*.50,.25);
    return true;
  }
  function rebuild(cx:number,cz:number){
    counts.fill(0);nCollider=0;shadowCount=0;
    const centerX=cx*snapCell,centerZ=cz*snapCell;
    snapX=centerX;snapZ=centerZ;
    // The raised cabin/deck remains softly grounded on its graded pad.
    if(Math.hypot(hx-snapX,hz-snapZ)<farRadius+12){
      addShadow(hx,hz+.52,DECK_HALF+1.1,(DECK_FRONT-DECK_BACK)*.5+.85,.35,1);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        addShadow(hx-4.55+i*3.03,hz-2.85+j*3.47,.55,.51,.38);
      }
      addShadow(hx,hz+5.8,1.3,1.25,.26,1);
      addShadow(hx-6.5,hz-.65,1.06,.89,.25);
      addShadow(hx+6.45,hz-.65,1.06,.89,.25);
    }
    const treeCells=Math.ceil(farRadius/TREE_CELL)+1,tx=Math.floor(centerX/TREE_CELL),tz=Math.floor(centerZ/TREE_CELL);
    // Generate near candidates first, preventing distant cells from consuming
    // a close-up instance budget. Exact cells/seed persist across LOD swaps.
    for(let pass=0;pass<2;pass++)for(let dz=-treeCells;dz<=treeCells;dz++)for(let dx=-treeCells;dx<=treeCells;dx++){
      const cellX=tx+dx,cellZ=tz+dz;
      const estimate=Math.hypot((cellX+.5)*TREE_CELL-centerX,(cellZ+.5)*TREE_CELL-centerZ);
      if(estimate>farRadius+TREE_CELL||(pass===0&&estimate>nearRadius+TREE_CELL)||(pass===1&&estimate<nearRadius-TREE_CELL))continue;
      const t=sampleAlpineTreeCell(cellX,cellZ,options,candidate);if(!t)continue;
      const dist=Math.hypot(t.x-centerX,t.z-centerZ);
      const near=dist<nearRadius;
      if((pass===0)!==near||dist>farRadius)continue;
      const idx=t.species===0?(near?0:1):(near?2:3),stretch=.92+t.color*.14;
      if(put(idx,t.x,t.height,t.z,t.scale*stretch,t.scale,t.scale*(1.06-t.color*.15),t.rotation,t.color))
        addCollider(t.x,t.z,t.radius);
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
      }else if(r>.72-s.forest*.18&&s.forest>.14&&s.snow<.40){
        const scale=.65+hash(cx,cz,81)*.55;
        put(5,x,s.height-.04,z,scale,scale,scale,hash(cx,cz,82)*TAU,r);
      }
    }
    // Small flowers only in clear, dry alpine meadow. Existing grass/particle
    // layer supplies wind movement; these are actual close-scale mesh details.
    const flowerCells=Math.ceil(flowerRadius/FLOWER_CELL)+1,fx=Math.floor(centerX/FLOWER_CELL),fz=Math.floor(centerZ/FLOWER_CELL);
    for(let dz=-flowerCells;dz<=flowerCells;dz++)for(let dx=-flowerCells;dx<=flowerCells;dx++){
      const cx=fx+dx,cz=fz+dz,x=(cx+.12+hash(cx,cz,93)*.76)*FLOWER_CELL,z=(cz+.12+hash(cx,cz,94)*.76)*FLOWER_CELL;
      if(Math.hypot(x-centerX,z-centerZ)>flowerRadius||(Math.abs(x-hx)<6.2&&Math.abs(z-hz)<8.8))continue;
      const s=options.sample(x,z),r=hash(cx,cz,95);
      if(s.waterDepth>.02||s.trailWeight>.16||s.snow>.2||s.rockiness>.68||r>.58-s.forest*.25)continue;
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
    const dx=x-hx,dz=z-hz;
    if(Math.abs(dx)<=DECK_HALF&&dz>=DECK_BACK&&dz<=DECK_FRONT)return habitat.deckY;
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
    const dx=x-hx,dz=z-hz;
    // Walls, independently grounded solar arrays and exterior deck railings.
    if(Math.abs(dx)<HABITAT_BODY_X+.23&&Math.abs(dz)<HABITAT_BODY_Z+.23)return true;
    if(Math.abs(Math.abs(dx)-6.45)<1.2&&Math.abs(dz+.65)<1.17)return true;
    if(Math.abs(Math.abs(dx)-DECK_HALF)<.14&&dz>DECK_BACK-.09&&dz<DECK_FRONT+.1)return true;
    if(Math.abs(dz-DECK_FRONT)<.17&&Math.abs(dx)>STAIRS_HALF+.14&&Math.abs(dx)<DECK_HALF+.13)return true;
    for(let i=0;i<nCollider;i+=3){
      const xx=x-colliders[i],zz=z-colliders[i+1];if(xx*xx+zz*zz<colliders[i+2]**2)return true;
    }
    return false;
  }
  function update(walkX:number,walkZ:number,_time=0,light=1){
    if(disposed||!Number.isFinite(walkX)||!Number.isFinite(walkZ))return;
    const cx=Math.floor(walkX/snapCell+.5),cz=Math.floor(walkZ/snapCell+.5);
    if(cx*snapCell!==snapX||cz*snapCell!==snapZ)rebuild(cx,cz);
    // Keep geometry centered on walker while static landmark remains fixed to world.
    for(const mesh of pools)mesh.position.set(snapX-walkX,0,snapZ-walkZ);
    occlusion.mesh.position.set(snapX-walkX,0,snapZ-walkZ);occlusion.light.value=clamp(light);
    // The surface parent normalizes mesh order during construction; keep this
    // transparent depth-tested decal between water and foreground models.
    occlusion.mesh.renderOrder=7.85;
    habitat.group.position.x=hx-walkX;habitat.group.position.z=hz-walkZ;
    habitat.windows.emissiveIntensity=.035+(1-clamp(light))*.62;
  }
  update(0,0);
  return {group,update,isBlocked,walkableHeight,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();
    resources.forEach(r=>r.dispose());group.clear();
  }};
}
