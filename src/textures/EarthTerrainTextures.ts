import * as THREE from 'three';

export const EARTH_TERRAIN_MATERIALS = ['paving','meadow','forest','granite','earth'] as const;
export type EarthTerrainMaterial = typeof EARTH_TERRAIN_MATERIALS[number];
export interface EarthTerrainTextureData {
  /** sRGB albedo in RGB; normalized height in A. */
  color: Uint8Array;
  /** Linear tangent-space normal in RGB; roughness in A. */
  normalRoughness: Uint8Array;
  size: number;
}
export interface EarthTerrainTexturePair {
  color: THREE.DataTexture;
  normalRoughness: THREE.DataTexture;
}
export interface EarthTerrainTextureAtlas {
  materials: Record<EarthTerrainMaterial, EarthTerrainTexturePair>;
  dispose(): void;
}

const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(a:number,b:number,v:number)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x);};
const mod=(x:number,n:number)=>((x%n)+n)%n;
/** Integer hash: no mutable PRNG or dependence on call order. */
function hash(x:number,y:number,seed:number) {
  let h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x05491333)^Math.imul(seed,0x45d9f3b);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967295;
}
/** Periodic smooth value noise: derivatives and samples wrap horizontally and vertically. */
export function earthTileNoise(u:number,v:number,frequency:number,seed=17) {
  const x=mod(u,1)*frequency,y=mod(v,1)*frequency;
  const ix=Math.floor(x),iy=Math.floor(y),tx=x-ix,ty=y-iy;
  const sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
  const x1=(ix+1)%frequency,y1=(iy+1)%frequency;
  return lerp(lerp(hash(ix,iy,seed),hash(x1,iy,seed),sx),lerp(hash(ix,y1,seed),hash(x1,y1,seed),sx),sy);
}
function fbm(u:number,v:number,f:number,seed:number) {
  return earthTileNoise(u,v,f,seed)*.58+earthTileNoise(u,v,f*2,seed+19)*.27+earthTileNoise(u,v,f*4,seed+37)*.15;
}
type RGB=readonly [number,number,number];
type MaterialSample={r:number;g:number;b:number;h:number;rough:number};
function palette(c0:RGB,c1:RGB,v:number) {
  return [lerp(c0[0],c1[0],v),lerp(c0[1],c1[1],v),lerp(c0[2],c1[2],v)] as RGB;
}
function stoneCell(u:number,v:number,f:number,seed:number) {
  const gx=mod(u,1)*f,gy=mod(v,1)*f,ix=Math.floor(gx),iy=Math.floor(gy);
  let nearest=Infinity,second=Infinity,cell=0,dx0=0,dy0=0;
  for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) {
    const xx=ix+i,yy=iy+j,x=mod(xx,f),y=mod(yy,f);
    const px=xx+.5+(hash(x,y,seed)-.5)*.68,py=yy+.5+(hash(x,y,seed+1)-.5)*.68;
    const dx=gx-px,dy=gy-py,d=dx*dx+dy*dy;
    if(d<nearest){second=nearest;nearest=d;cell=hash(x,y,seed+2);dx0=dx;dy0=dy;}
    else if(d<second) second=d;
  }
  return {edge:Math.sqrt(second)-Math.sqrt(nearest),cell,dx:dx0,dy:dy0,d:Math.sqrt(nearest)};
}
function sample(kind:EarthTerrainMaterial,u:number,v:number):MaterialSample {
  const macro=fbm(u,v,5,21),detail=fbm(u,v,25,53),grain=earthTileNoise(u,v,88,89);
  let col:RGB, h=0, rough=.8;
  if(kind==='paving') {
    // Distorted polygons give each hand-set stone a differently rounded outline.
    const warpX=(fbm(u,v,6,71)-.5)*.055,warpY=(fbm(u,v,6,73)-.5)*.055;
    const c=stoneCell(u+warpX,v+warpY,6,119);
    const slab=smooth(.055,.205,c.edge);
    const moss=smooth(.28,.66,fbm(u,v,13,229))*(1-smooth(.09,.27,c.edge));
    const stoneTone=clamp(c.cell*.68+macro*.23+detail*.09);
    const rock=palette([87,87,77],[164,160,145],stoneTone);
    const mortar=palette([49,53,43],[91,96,73],macro);
    const mossCol=palette([43,65,38],[104,119,60],clamp(detail*.74+grain*.26));
    col=palette(palette(mortar,rock,slab),mossCol,moss*.85);
    const chips=(1-smooth(.03,.11,Math.abs(earthTileNoise(u,v,18,191)-.51)))*smooth(.60,.86,detail);
    const weathering=(grain-.5)*9+(detail-.5)*15-chips*7;
    col=[col[0]+weathering,col[1]+weathering,col[2]+weathering*.85];
    h=clamp(.13+slab*(.52+c.cell*.1)+(detail-.5)*.12+(grain-.5)*.045+moss*.08);
    rough=lerp(.95,.74,slab)+moss*.06;
  } else if(kind==='meadow') {
    const clumps=stoneCell(u,v,24,41);
    const green=clamp(macro*.57+detail*.32+grain*.11);
    const dry=smooth(.54,.8,fbm(u,v,12,231));
    col=palette([48,70,36],[123,144,79],green);
    col=palette(col,[151,130,81],dry*.52);
    // Small elongated leaf strokes, varied in orientation and shade.
    const blade=1-smooth(.05,.18,Math.abs(clumps.dx+clumps.dy*(clumps.cell-.5)*2.5));
    const tip=1-smooth(.23,.49,Math.abs(clumps.dy));
    const bladeWeight=blade*tip*smooth(.19,.61,clumps.cell);
    col=palette(col,[141,157,88],bladeWeight*.4);
    h=.32+green*.27+bladeWeight*.12+grain*.06;rough=.84+dry*.08;
  } else if(kind==='forest') {
    const leaf=stoneCell(u,v,20,271);
    const decayed=fbm(u,v,11,37);
    col=palette([49,38,28],[113,91,60],macro*.65+detail*.35);
    const leafShape=(1-smooth(.15,.34,Math.hypot(leaf.dx*1.3+leaf.dy*.6,leaf.dy*.62)))*smooth(.27,.72,leaf.cell);
    col=palette(col,palette([113,78,37],[174,127,67],leaf.cell),leafShape*.78);
    const moss=smooth(.54,.78,decayed);
    col=palette(col,[68,94,48],moss*.65);
    const n=(grain-.5)*13;col=[col[0]+n,col[1]+n,col[2]+n];
    h=.20+detail*.25+leafShape*.15+moss*.1+grain*.06;rough=.90;
  } else if(kind==='granite') {
    const veins=earthTileNoise(u+(detail-.5)*.04,v,13,117);
    const rock=palette([89,90,88],[160,159,151],macro*.56+detail*.44);
    const moss=smooth(.42,.7,fbm(u,v,7,333));
    const quartz=smooth(.72,.92,grain),mica=1-smooth(.12,.29,grain);
    col=palette(rock,[53,86,47],moss*.85);
    const fleck=quartz*23-mica*20+(detail-.5)*16;
    col=[col[0]+fleck,col[1]+fleck,col[2]+fleck];
    const crack=(1-smooth(.015,.055,Math.abs(veins-.5)))*smooth(.48,.78,detail);
    col=palette(col,[47,51,45],crack*.5);
    h=.40+macro*.22+(detail-.5)*.19+grain*.09-crack*.15+moss*.09;rough=.83+moss*.10-quartz*.07;
  } else {
    const pebble=stoneCell(u,v,31,619), speck=(1-smooth(.1,.22,pebble.d))*smooth(.49,.85,pebble.cell);
    col=palette([103,74,48],[174,144,98],macro*.66+detail*.34);
    col=palette(col,[136,131,109],speck*.57);
    const grit=(grain-.5)*21;col=[col[0]+grit,col[1]+grit,col[2]+grit*.8];
    h=.29+macro*.22+detail*.13+grain*.055+speck*.09;rough=.9;
  }
  return {r:col[0],g:col[1],b:col[2],h:clamp(h),rough:clamp(rough)};
}
function validSize(size:number) {
  if(!Number.isInteger(size)||size<32||size>512||(size&(size-1))!==0) throw new RangeError('Terrain texture size must be a power of 2 from 32 to 512.');
  return size;
}
/** Pure CPU generation, no canvas, network or browser context required.
 * Tile uses periodic texel-center samples; wrapped central differences make
 * normal slopes continuous across repeating UV boundaries. */
export function generateEarthTerrainTextureData(kind:EarthTerrainMaterial,size=256):EarthTerrainTextureData {
  validSize(size);
  if(!EARTH_TERRAIN_MATERIALS.includes(kind))throw new RangeError('Unknown terrain material.');
  const color=new Uint8Array(size*size*4),normalRoughness=new Uint8Array(size*size*4),heights=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const pixel=y*size+x,k=pixel*4,s=sample(kind,(x+.5)/size,(y+.5)/size);
    color[k]=Math.round(Math.max(0,Math.min(255,s.r)));
    color[k+1]=Math.round(Math.max(0,Math.min(255,s.g)));
    color[k+2]=Math.round(Math.max(0,Math.min(255,s.b)));
    color[k+3]=Math.round(s.h*255);heights[pixel]=s.h;
    normalRoughness[k+3]=Math.round(s.rough*255);
  }
  const stride=size*.065;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(y*size+x)*4;
    const dx=(heights[y*size+(x+1)%size]-heights[y*size+(x+size-1)%size])*stride;
    const dy=(heights[((y+1)%size)*size+x]-heights[((y+size-1)%size)*size+x])*stride;
    const nz=1/Math.hypot(dx,dy,1);
    normalRoughness[k]=Math.round((.5-.5*dx*nz)*255);
    normalRoughness[k+1]=Math.round((.5-.5*dy*nz)*255);
    normalRoughness[k+2]=Math.round((.5+.5*nz)*255);
  }
  return {color,normalRoughness,size};
}
function texture(data:Uint8Array,size:number,space:THREE.ColorSpace,anisotropy:number,name:string) {
  const tex=new THREE.DataTexture(data,size,size,THREE.RGBAFormat,THREE.UnsignedByteType);
  tex.name=name;tex.colorSpace=space;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=Math.max(1,Math.min(16,Math.round(anisotropy)||1));tex.needsUpdate=true;
  return tex;
}
export function createEarthTerrainTextureAtlas(size=256,anisotropy=4):EarthTerrainTextureAtlas {
  validSize(size);
  const materials={} as Record<EarthTerrainMaterial,EarthTerrainTexturePair>;
  for(const kind of EARTH_TERRAIN_MATERIALS){
    const data=generateEarthTerrainTextureData(kind,size);
    materials[kind]={color:texture(data.color,size,THREE.SRGBColorSpace,anisotropy,`terrain-${kind}-color-height`),
      normalRoughness:texture(data.normalRoughness,size,THREE.NoColorSpace,anisotropy,`terrain-${kind}-normal-roughness`)};
  }
  let disposed=false;
  return {materials,dispose(){if(disposed)return;disposed=true;for(const pair of Object.values(materials)){pair.color.dispose();pair.normalRoughness.dispose();}}};
}
