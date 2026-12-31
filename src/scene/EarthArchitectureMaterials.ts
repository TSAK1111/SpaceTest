/** Original metre-scale architectural surface sets, generated offline in memory.
 * Color and packed relief/roughness are tileable; textures shared across four houses.
 * UVs derive from batch-space metres rather than stretched unit-box UVs. */
import * as THREE from 'three';
type Kind='timber'|'masonry'|'plaster'|'slate'|'metal'|'weave'|'solar';
type Surface={albedo:THREE.DataTexture;relief:THREE.DataTexture;metres:number;depth:number};
type Cache={refs:number;sets:Map<Kind,Surface>};
const caches=new Map<number,Cache>();
const fract=(x:number)=>x-Math.floor(x);
const sat=(x:number)=>Math.max(0,Math.min(1,x));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function hash(x:number,y:number,seed:number){
  let n=Math.imul(x+seed*23,374761393)^Math.imul(y+seed*17,668265263);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
function periodic(u:number,v:number,n:number,m:number,seed:number){
  const a=u*n,b=v*m,i=Math.floor(a),j=Math.floor(b),x=fract(a),y=fract(b);
  const sx=x*x*(3-2*x),sy=y*y*(3-2*y),ix=(i%n+n)%n,jy=(j%m+m)%m;
  return lerp(lerp(hash(ix,jy,seed),hash((ix+1)%n,jy,seed),sx),
    lerp(hash(ix,(jy+1)%m,seed),hash((ix+1)%n,(jy+1)%m,seed),sx),sy);
}
function edgeDistance(x:number){const f=fract(x);return Math.min(f,1-f);}
function smooth(a:number,b:number,v:number){const t=sat((v-a)/(b-a));return t*t*(3-2*t);}
const SPEC:Record<Kind,{metres:number;depth:number}>={timber:{metres:2,depth:.028},masonry:{metres:2.2,depth:.065},plaster:{metres:1.3,depth:.025},slate:{metres:2,depth:.045},metal:{metres:1.3,depth:.013},weave:{metres:.45,depth:.009},solar:{metres:.6,depth:.004}};
export function generateArchitectureSurface(kind:Kind,side=512){
  const color=new Uint8Array(side*side*4),data=new Uint8Array(side*side*4);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const u=x/side,v=y/side;
    const a=periodic(u,v,8,8,7),b=periodic(u,v,32,32,12),c=periodic(u,v,96,96,18),fine=hash(x,y,49);
    let value=.88,height=.6,rough=.9,r=1,g=1,bl=1;
    if(kind==='timber'){
      const flow=u+.017*Math.sin(v*2*Math.PI)+.012*(periodic(u,v,5,3,11)-.5);
      const grain=periodic(flow,v,92,5,19),grain2=periodic(flow,v,173,13,21);
      const board=hash(Math.floor(u*9),0,27),seam=smooth(.012,.042,edgeDistance(u*9));
      const knotU=fract(u*3+.36*(Math.floor(v*3)%2)),knotV=fract(v*3);
      const ku=(knotU-.52)*4,kv=(knotV-.48)*1.6,k=Math.hypot(ku,kv);
      const knot=Math.exp(-k*k*8)*(.5+.5*Math.sin(k*66));
      value=(.70+.13*board+.12*grain+.10*grain2+.06*b-.11*knot)*(.62+.38*seam);
      height=(.36+.23*grain+.14*grain2-.22*knot)*seam;rough=.78+.16*a;
      r=1;g=.96;bl=.89;
    }else if(kind==='masonry'){
      const j=Math.floor(v*8),uu=u*6+(j%2)*.5,warp=(b-.5)*.065;
      const grout=smooth(.029,.10,Math.min(edgeDistance(uu+warp),edgeDistance(v*8+(a-.5)*.07)));
      const stone=hash((Math.floor(uu)+6)%6,j,6);
      const moss=smooth(.62,.80,periodic(u,v,7,9,32)+b*.20)*(.52+.48*(1-grout));
      value=lerp(.55,.67+.18*stone+.11*b+.07*c,grout);
      height=lerp(.18,.54+.22*stone+.11*b+.07*c,grout);rough=.86+.11*c;
      r=1-.16*moss;g=.99+.04*moss;bl=.95-.21*moss;
    }else if(kind==='plaster'){
      value=.89+.07*a+.035*b+.018*fine;height=.48+.15*b+.16*c+.08*fine;rough=.91+.08*b;
      r=1;g=.986;bl=.95;
    }else if(kind==='slate'){
      const j=Math.floor(v*7),uu=u*7+(j%2)*.5;
      const seam=smooth(.013,.053,edgeDistance(uu)),lap=smooth(.02,.08,fract(v*7));
      const n=hash((Math.floor(uu)+7)%7,j,4);
      value=(.69+.19*n+.08*b+.06*c)*(.65+.35*seam)*(.75+.25*lap);
      height=(.41+.24*fract(v*7)+.11*c)*seam*lap;rough=.80+.16*a;
      r=.98;g=1;bl=1.025;
    }else if(kind==='metal'){
      const line=periodic(u,v,127,4,8),scratch=smooth(.76,.90,periodic(u,v,192,5,24));
      value=.81+.11*line+.055*b-.055*scratch;height=.53+.15*line-.12*scratch;rough=.60+.24*b;
      r=.98;g=1;bl=1;
    }else if(kind==='weave'){
      const warp=.5+.5*Math.cos(u*2*Math.PI*64),weft=.5+.5*Math.cos(v*2*Math.PI*64);
      const parity=(Math.floor(u*64)+Math.floor(v*64))%2,thread=parity?warp:weft;
      value=.75+.17*thread+.045*a;height=.28+.51*thread+.08*fine;rough=.96;
    }else{
      const grid=smooth(.008,.025,edgeDistance(u*4))*smooth(.008,.025,edgeDistance(v*4));
      const finger=smooth(.012,.052,edgeDistance(v*48));
      value=(.81+.13*a)*(.73+.27*grid)*(.83+.17*finger);height=.51+.14*grid;rough=.34+.12*b;
      r=.89;g=.96;bl=1.10;
    }
    const idx=(y*side+x)*4;
    color[idx]=Math.round(sat(value*r)*255);color[idx+1]=Math.round(sat(value*g)*255);color[idx+2]=Math.round(sat(value*bl)*255);color[idx+3]=255;
    data[idx]=Math.round(sat(height)*255);data[idx+1]=Math.round(sat(rough)*255);data[idx+2]=255;data[idx+3]=255;
  }
  const make=(bytes:Uint8Array,srgb:boolean)=>{
    const t=new THREE.DataTexture(bytes,side,side,THREE.RGBAFormat);
    t.name='architecture-'+kind+(srgb?'-albedo':'-relief-roughness');
    t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=side>=512?8:4;t.needsUpdate=true;return t;
  };
  return {albedo:make(color,true),relief:make(data,false),...SPEC[kind]};
}
/** Reference counted surface library, one GPU allocation per material type even across stations. */
export function createArchitectureMaterials(software=false){
  const side=software?256:512;
  let cache=caches.get(side);if(!cache){cache={refs:0,sets:new Map()};caches.set(side,cache);}
  const lease=cache;lease.refs++;let disposed=false;
  return {
    apply(mat:THREE.MeshStandardMaterial,kind:Kind){
      let surface=lease.sets.get(kind);if(!surface){surface=generateArchitectureSurface(kind,side);lease.sets.set(kind,surface);}
      mat.map=surface.albedo;mat.bumpMap=surface.relief;mat.roughnessMap=surface.relief;mat.bumpScale=surface.depth;
      // Metric UV projection is computed in stable batch space per vertex. No
      // movement-induced swimming, no per-frame uploads, 1 albedo + packed relief.
      const prior=mat.onBeforeCompile,priorKey=mat.customProgramCacheKey.bind(mat);
      mat.onBeforeCompile=(shader,renderer)=>{
        prior.call(mat,shader,renderer);
        shader.uniforms.uArchitectureMetres={value:surface.metres};
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uArchitectureMetres;')
          .replace('#include <uv_vertex>',`#include <uv_vertex>
            vec3 archP=position;vec3 archN=normal;
            #ifdef USE_INSTANCING
              archP=(instanceMatrix*vec4(position,1.)).xyz;
              archN=mat3(instanceMatrix)*normal;
            #endif
            vec3 an=abs(normalize(archN));
            vec2 archUV=an.y>=max(an.x,an.z)?vec2(archP.z,archP.x):(an.x>an.z?vec2(archP.z,archP.y):archP.xy);
            archUV/=uArchitectureMetres;
            #ifdef USE_MAP
              vMapUv=archUV;
            #endif
            #ifdef USE_BUMPMAP
              vBumpMapUv=archUV;
            #endif
            #ifdef USE_ROUGHNESSMAP
              vRoughnessMapUv=archUV;
            #endif`);
      };
      mat.customProgramCacheKey=()=>priorKey()+'-architecture-metric-v1';
      mat.needsUpdate=true;return mat;
    },
    dispose(){if(disposed)return;disposed=true;lease.refs--;if(lease.refs===0){for(const s of lease.sets.values()){s.albedo.dispose();s.relief.dispose();}caches.delete(side);}}
  };
}
