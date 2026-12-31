/**
 * World-specific ambient motion for the surface observatory. All particles are
 * moved on the GPU; terrain-anchored vegetation is rebuilt only when a small
 * snapped region is crossed. No new scene objects are created on update.
 */
import * as THREE from 'three';
import type { SurfaceWorldProfile } from './surfaceProfiles';
import type { EarthDetail } from '../utils/earthGraphics';
import {createEarthFauna} from './EarthFauna';
import { EARTH_HABITAT_X, EARTH_HABITAT_Z, EARTH_SPAWN_X, EARTH_SPAWN_Z } from './earthTerrain';

export type SurfaceAmbientKind = 'pollen' | 'dust' | 'sulfur' | 'cloud' | 'ice' | 'plasma' | 'vacuum';
export interface SurfaceAmbientPreset {
  kind: SurfaceAmbientKind;
  particles: number;
  wisps: number;
  radius: number;
  speed: number;
  height: number;
  scale: number;
  opacity: number;
  additive: boolean;
  grass: boolean;
  research: boolean;
}

export function surfaceAmbientPreset(profile: Pick<SurfaceWorldProfile,'id'|'atmoDensity'|'terrainType'>): SurfaceAmbientPreset {
  if (profile.id === 'moon' || profile.id === 'mercury' || profile.atmoDensity < 0.06)
    return {kind:'vacuum', particles:0, wisps:0, radius:0, speed:0, height:0, scale:0, opacity:0, additive:false, grass:false, research:true};
  if (profile.id === 'earth')
    return {kind:'pollen', particles:96, wisps:12, radius:35, speed:1.1, height:2.8, scale:0.16, opacity:0.49, additive:false, grass:true, research:false};
  if (profile.id === 'mars')
    return {kind:'dust', particles:310, wisps:60, radius:74, speed:7.2, height:2.8, scale:0.32, opacity:0.46, additive:false, grass:false, research:false};
  if (profile.id === 'venus')
    return {kind:'sulfur', particles:240, wisps:48, radius:88, speed:4.5, height:7.0, scale:0.38, opacity:0.42, additive:false, grass:false, research:false};
  if (profile.terrainType === 'clouds')
    return {kind:'cloud', particles:240, wisps:64, radius:100, speed:9.2, height:17.0, scale:0.60, opacity:0.43, additive:false, grass:false, research:false};
  if (profile.terrainType === 'plasma')
    return {kind:'plasma', particles:180, wisps:18, radius:72, speed:5.8, height:9.0, scale:0.28, opacity:0.66, additive:true, grass:false, research:false};
  // Pluto's thin haze is intentionally sparse; there is no snowstorm in vacuum.
  return {kind:'ice', particles:38, wisps:12, radius:72, speed:0.65, height:3.5, scale:0.16, opacity:0.19, additive:false, grass:false, research:true};
}

function seeded(id: string): number {
  let n = 2166136261;
  for (let i=0;i<id.length;i++) n=Math.imul(n^id.charCodeAt(i),16777619);
  return n>>>0;
}
function hash(x: number, z: number, seed: number): number {
  let h=(Math.imul(x,374761393)+Math.imul(z,668265263)+seed)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}

/** One softly ramped distant flash per cycle, never a high-frequency strobe. */
export function surfaceStormPulse(seconds: number, worldId: string, out = { strength:0, bearing:0 }): { strength:number; bearing:number } {
  if (!Number.isFinite(seconds)) { out.strength=0; out.bearing=0;return out; }
  const seed = seeded(worldId);
  const period = 24 + hash(7,2,seed)*18;
  const t = Math.max(0,seconds) + hash(11,4,seed)*period;
  const cycle = Math.floor(t/period);
  const offset = t-cycle*period;
  const window = 1.6;
  const p = (offset-4.2)/window;
  const strength = p > 0 && p < 1 ? Math.sin(Math.PI*p)**2 * 0.62 : 0;
  out.strength=strength;out.bearing=hash(cycle,73,seed)*Math.PI*2;return out;
}

type SurfaceAmbienceHandle = {
  group: THREE.Group;
  update: (time:number, walkX:number,walkZ:number,groundY:number, light:number,wind?:number,wet?:number,detail?:EarthDetail,snow?:number,snowCover?:number) => void;
  isBlocked: (wx:number,wz:number)=>boolean;
  dispose: () => void;
};

export interface SurfaceAmbienceOptions {
  /** Biome cover density, 0 for water, paths and built surfaces. */
  grassDensityAt?: (x:number,z:number)=>number;
  /** 0 = lighter profile, 1 = full detail. */
  detail?: number;
}

/** Multi-segment tapered grass blades with consistent per-vertex tip coordinates.
 * The one clump is instanced; no per-frame mesh or texture work. */
export function buildGrassClump(bladeCount = 6) {
  const positions:number[] = [], tips:number[] = [], tones:number[] = [], folds:number[]=[];
  function push(p:number[],tip:number,tone:number,fold:number) { positions.push(...p); tips.push(tip); tones.push(tone);folds.push(fold); }
  for (let i=0;i<bladeCount;i++) {
    const angle = (i*2.3999632297) % (Math.PI*2);
    const radialX = Math.cos(angle), radialZ = Math.sin(angle);
    const ring=.018+.019*Math.sqrt(i);
    const baseX = radialX*ring, baseZ = radialZ*ring;
    const height = .19 + ((i*17)%11)*.031;
    const width = .016 + ((i*13)%7)*.0030;
    const lean = .055+((i*9)%8)*.021;
    const tone = (i*9%11)/10;
    function vertex(t:number,side:number):number[] {
      // The central crease lifts from each narrow side into a curved blade.
      // Real blades taper at the tip, widen around their lower third, and
      // bend increasingly under their own weight.
      const taper = Math.max(0,(1-t)*(.62+.68*Math.sin(t*Math.PI)));
      const bend = t*t*lean;
      const rib=(1-Math.abs(side))*.010*Math.sin(t*Math.PI);
      return [baseX+radialX*(bend+rib)-radialZ*side*width*taper,height*t-.034*t*t*t,baseZ+radialZ*(bend+rib)+radialX*side*width*taper];
    }
    for(let seg=0;seg<3;seg++){
      const lo=seg/3, hi=(seg+1)/3;
      for(const side of [-1,1]){
        const fold=side<0?.68:1;
        push(vertex(lo,0),lo,tone,1);push(vertex(lo,side),lo,tone,fold);push(vertex(hi,0),hi,tone,1);
        if(seg<2){push(vertex(lo,side),lo,tone,fold);push(vertex(hi,side),hi,tone,fold);push(vertex(hi,0),hi,tone,1);}
      }
    }
  }
  return {positions:new Float32Array(positions),tips:new Float32Array(tips),tones:new Float32Array(tones),folds:new Float32Array(folds)};
}

/** Leafy flowering stems, rounded cupped petals and seed heads share the
 * same clump instance. A stable per-instance bloom mask keeps most clumps
 * ordinary grass; no repeated giant paper triangles. */
export function buildPaperMeadow(bladeCount=7) {
  const grass=buildGrassClump(bladeCount);
  const positions=Array.from(grass.positions),tips=Array.from(grass.tips),tones=Array.from(grass.tones),folds=Array.from(grass.folds);
  const push=(p:number[],tip:number,tone:number,fold=1)=>{positions.push(...p);tips.push(tip);tones.push(tone);folds.push(fold);};
  const tri=(a:number[],b:number[],c:number[],tone:number,tip:number,fold=1)=>{push(a,tip,tone,fold);push(b,tip,tone,fold);push(c,tip,tone,fold);};
  for (let i=0;i<2;i++) {
    const x=i===0?-.09:.11,z=i===0?.065:-.09,h=.34+i*.14;
    const cx=x+.025*(i===0?1:-1),cz=z+.028;
    const root=[x,0,z],mid=[x+(cx-x)*.40,h*.55,z+(cz-z)*.40],top=[cx,h,cz];
    // Crossed tapered stem strips give a narrow real silhouette.
    for(const axis of [0,1]){
      const side=axis===0?[.005,0,0]:[0,0,.005];
      const at=(p:number[],s:number)=>p.map((v,j)=>v+side[j]*s);
      tri(at(root,-1),at(root,1),mid,1.10,.25,.8);
      tri(at(mid,-.72),at(mid,.72),top,1.10,.82,1);
    }
    for(const sign of [-1,1]){
      const a=[mid[0],h*.42,mid[2]],tip=[a[0]+sign*.065,a[1]+.052,a[2]-sign*.033];
      const l=[(a[0]+tip[0])*.5,a[1]+.017,(a[2]+tip[2])*.5+.025];
      const r=[l[0],l[1],l[2]-.050],ridge=[l[0],l[1]+.018,l[2]-.025];
      tri(a,l,ridge,1.11,.46,.74);tri(l,tip,ridge,1.11,.60,1);
      tri(a,ridge,r,1.11,.46,.85);tri(ridge,tip,r,1.11,.60,.76);
    }
    const radius=.046+i*.006;
    for(let petal=0;petal<5;petal++){
      const a=petal*Math.PI*2/5+.5*i,dx=Math.cos(a),dz=Math.sin(a),sx=-dz,sz=dx;
      const base=[cx+dx*radius*.12,h,cz+dz*radius*.12],m=[cx+dx*radius*.68,h+.014,cz+dz*radius*.68];
      const w=radius*.34,l=[m[0]+sx*w,h+.011,m[2]+sz*w],r=[m[0]-sx*w,h+.011,m[2]-sz*w];
      const outer=[cx+dx*radius*1.22,h+.027,cz+dz*radius*1.22];
      const ol=[cx+dx*radius*1.04+sx*w*.55,h+.024,cz+dz*radius*1.04+sz*w*.55];
      const or=[cx+dx*radius*1.04-sx*w*.55,h+.024,cz+dz*radius*1.04-sz*w*.55];
      tri(base,l,m,1.43,1,.78);tri(base,m,r,1.55,1,1);
      tri(l,ol,m,1.63,1,.86);tri(m,or,r,1.63,1,.93);
      tri(m,ol,outer,1.83,1,1);tri(m,outer,or,1.83,1,.95);
    }
    // Golden pollen disc with subtle radial segments at the core.
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3,b=(j+1)*Math.PI/3,r=radius*.27;
      tri([cx,h+.026,cz],[cx+Math.cos(a)*r,h+.014,cz+Math.sin(a)*r],[cx+Math.cos(b)*r,h+.014,cz+Math.sin(b)*r],2.1,1,.94);
    }
  }
  return {positions:new Float32Array(positions),tips:new Float32Array(tips),tones:new Float32Array(tones),folds:new Float32Array(folds)};
}

export function createSurfaceAmbience(profile: SurfaceWorldProfile, heightAt:(x:number,z:number)=>number, options:SurfaceAmbienceOptions = {}): SurfaceAmbienceHandle {
  const group = new THREE.Group();
  group.name = 'surface-world-ambience';
  const preset=surfaceAmbientPreset(profile);
  const seed=seeded(profile.id);
  const resources: Array<{dispose:()=>void}> = [];
  const timeUniform = { value:0 };
  const localWalk = { value:new THREE.Vector2() };
  const groundUniform = {value:0};
  const lightUniform = {value:1};
  const gustUniform = {value:0};
  const wetUniform={value:0};
  const snowUniform={value:0};
  const snowCoverUniform={value:0};
  let vegetationDetail:EarthDetail='high';
  let grass: THREE.InstancedMesh<THREE.BufferGeometry,THREE.ShaderMaterial> | null=null;
  let grassSnapX=Number.NaN, grassSnapZ=Number.NaN;
  const fauna=profile.id==='earth'?createEarthFauna(heightAt):null;
  if(fauna){group.add(fauna.group);resources.push(fauna);}
  const detail = THREE.MathUtils.clamp(options.detail ?? 0.8, 0, 1);
  const grassCell = detail < .45 ? 1.27 : .96;
  const grassRadius = detail < .45 ? 11 : 16;
  const grassPerCell = detail < .45 ? 2 : 4;
  const grassOriginUniform = { value:new THREE.Vector2() };
  const dummy = new THREE.Object3D();
  let science:THREE.Group|null=null;
  let scanner:THREE.Group|null=null;
  let scanLight: THREE.MeshBasicMaterial|null=null;
  const stationX=20.5, stationZ=-34.6;
  const stationY=heightAt(stationX,stationZ);

  if (preset.particles + preset.wisps > 0) {
    const count = preset.particles+preset.wisps;
    const positions=new Float32Array(count*3), scales=new Float32Array(count), phases=new Float32Array(count), layers=new Float32Array(count);
    for(let i=0;i<count;i++){
      const wisp=i>=preset.particles;
      positions[3*i]=(hash(i,0,seed)*2-1)*preset.radius;
      positions[3*i+1]=hash(i,1,seed)*preset.height;
      positions[3*i+2]=(hash(i,2,seed)*2-1)*preset.radius;
      scales[i]=wisp? 3.5+hash(i,3,seed)*4.2:0.45+hash(i,3,seed)*1.5;
      phases[i]=hash(i,4,seed)*6.28318;
      layers[i]=wisp?1:0;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geo.setAttribute('aScale',new THREE.BufferAttribute(scales,1));
    geo.setAttribute('aPhase',new THREE.BufferAttribute(phases,1));
    geo.setAttribute('aWisp',new THREE.BufferAttribute(layers,1));
    const dustColor=new THREE.Color(profile.particleColor);
    if(preset.kind==='dust') dustColor.set('#d79466');
    else if(preset.kind==='cloud') dustColor.setRGB(...profile.cloudColorDay);
    else if(preset.kind==='pollen') dustColor.set('#e9aaab');
    const mat=new THREE.ShaderMaterial({
      uniforms:{
        uTime:timeUniform,uWalk:localWalk,uGround:groundUniform,uLight:lightUniform,uGust:gustUniform,uWet:wetUniform,uSnow:snowUniform,
        uRadius:{value:preset.radius},uSpeed:{value:preset.speed},uScale:{value:preset.scale},
        uOpacity:{value:preset.opacity},uColor:{value:dustColor},uPlasma:{value:preset.kind==='plasma'?1:0},uPaperPetals:{value:profile.id==='earth'?1:0}
      },
      vertexShader:`
        attribute float aScale; attribute float aPhase; attribute float aWisp;
        uniform float uTime; uniform vec2 uWalk; uniform float uGround; uniform float uGust;
        uniform float uRadius; uniform float uSpeed; uniform float uScale; uniform float uPlasma;
        varying float vFade; varying float vWisp; varying float vPhase;
        void main(){
          float flow=uTime*uSpeed*(0.72+0.28*sin(aPhase));
          vec2 drift=vec2(flow,flow*0.34)+vec2(sin(aPhase+uTime*.71),cos(aPhase+uTime*.38))*1.1;
          vec2 xz=mod(position.xz+drift-uWalk+uRadius,vec2(2.0*uRadius))-uRadius;
          float lift=0.7+position.y+sin(uTime*.55+aPhase)*.44+aWisp*(0.7+uGust*.9);
          if(uPlasma>.5) lift+=2.2*sin(aPhase+uTime*1.25);
          vec4 mv=modelViewMatrix*vec4(xz.x,uGround+max(.2,lift),xz.y,1.0);
          float d=max(1.0,-mv.z);
          float edge=1.0-smoothstep(uRadius*.56,uRadius*.97,length(xz));
          vFade=smoothstep(1.5,5.0,d)*edge*(.55+.45*sin(aPhase+uTime*.21)*sin(aPhase+uTime*.21));
          vWisp=aWisp;vPhase=aPhase;
          gl_PointSize=clamp(aScale*uScale*530.0/d,1.3,72.0);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform vec3 uColor; uniform float uOpacity; uniform float uLight; uniform float uTime; uniform float uGust; uniform float uPaperPetals; uniform float uWet; uniform float uSnow;
        varying float vFade; varying float vWisp; varying float vPhase;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float stretch=mix(1.0,3.0,vWisp);
          float r=length(vec2(p.x,p.y*stretch));
          float irregular=.8+.2*sin(p.x*19.0+p.y*13.0+uTime*.65+vPhase);
          float soft=pow(max(0.0,1.0-r*2.0),mix(2.2,1.45,vWisp));
          float alpha=soft*vFade*uOpacity*mix(.72,.20,vWisp)*irregular*(.7+uGust*.55);
          vec3 color=uColor;
          if(uPaperPetals>.5 && vWisp<.5){
            // Rounded corners from the pigment wash; asymmetrical folded paper petals.
            float t=vPhase+uTime*.24;
            vec2 q=mat2(cos(t),-sin(t),sin(t),cos(t))*p;
            float d=max(abs(q.x)*.88+q.y*.49,-q.y*.85);
            float edge=1.0-smoothstep(.20,.29,d);
            float pigment=.75+.25*sin(q.x*8.0+vPhase);
            alpha=edge*vFade*uOpacity*.67*pigment;
            color=mix(vec3(.89,.45,.49),vec3(.94,.89,.76),smoothstep(.0,.7,sin(vPhase)));
            color*=q.x>.04?.78:1.0;
          }
          alpha*=mix(1.,.18,uPaperPetals*uWet)*mix(1.,.06,uPaperPetals*uSnow);
          if(alpha<.008)discard;
          gl_FragColor=vec4(color*(.33+.67*uLight),alpha);
        }`,
      transparent:true,depthWrite:false,depthTest:true,fog:false,
      blending:preset.additive?THREE.AdditiveBlending:THREE.NormalBlending
    });
    const points=new THREE.Points(geo,mat);
    points.name='surface-wind-advection';
    points.frustumCulled=false;
    points.renderOrder=9;
    group.add(points); resources.push(geo,mat);
  }

  if(preset.grass){
    const clump=buildPaperMeadow(detail < .45 ? 5 : 8);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(clump.positions,3));
    geo.setAttribute('aTip',new THREE.BufferAttribute(clump.tips,1));
    geo.setAttribute('aTone',new THREE.BufferAttribute(clump.tones,1));
    geo.setAttribute('aFold',new THREE.BufferAttribute(clump.folds,1));
    const mat=new THREE.ShaderMaterial({
      uniforms:{uTime:timeUniform,uLight:lightUniform,uGust:gustUniform,uGrassOrigin:grassOriginUniform,uWet:wetUniform,uSnowCover:snowCoverUniform},
      vertexShader:`
        uniform float uTime;uniform float uGust;uniform float uSnowCover;uniform vec2 uGrassOrigin;
        attribute float aTip;attribute float aTone;attribute float aFold;
        varying float vTip;varying float vVariation;varying float vTone;varying float vDistance;varying float vBloom;varying float vFold;
        void main(){
          vec3 p=position;
          vec2 origin=instanceMatrix[3].xz+uGrassOrigin;
          vTip=aTip;vTone=aTone;vFold=aFold;
          vVariation=.5+.5*sin(origin.x*1.7+origin.y*3.1);
          vBloom=fract(sin(dot(origin,vec2(12.9898,78.233)))*43758.5453);
          float bend=sin(uTime*1.25+origin.x*.22-origin.y*.24)+.30*sin(uTime*2.8+origin.y*.71);
          float sway=aTip*aTip*bend*(.052+.14*uGust);
          p.x+=sway*.78;p.z+=sway*.42;
          p.y*=1.-uSnowCover*(.25+.26*vBloom);
          vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.0);
          vDistance=max(0.,-mv.z);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform float uLight;uniform float uWet;uniform float uSnowCover;varying float vTip;varying float vVariation;varying float vTone;varying float vDistance;varying float vBloom;varying float vFold;
        void main(){
          vec3 ink=vec3(.09,.22,.11);
          vec3 green=mix(ink,vec3(.40,.64,.25),pow(vTip,.65));
          vec3 sage=mix(vec3(.11,.25,.15),vec3(.56,.72,.40),pow(vTip,.78));
          vec3 c=mix(green,sage,smoothstep(.59,.92,vTone)*.90);
          if(vTone>1.02){
            if(vBloom>.16||uSnowCover>.66&&vBloom>.035) discard;
            c=vTone<1.2 ? ink : mix(vec3(.59,.19,.31),vec3(.95,.70,.74),smoothstep(1.4,1.8,vTone));
            if(vBloom<.055 && vTone>1.2)c=mix(vec3(.73,.48,.12),vec3(1.,.91,.58),smoothstep(1.4,1.8,vTone));
            else if(vBloom<.105&&vTone>1.2)c=mix(vec3(.44,.36,.63),vec3(.86,.77,.97),smoothstep(1.4,1.8,vTone));
            if(vTone>2.0)c=vec3(.90,.69,.24);
          }
          // Fold-defined light and delicate lengthwise tissue fibers read
          // even at close range; distance filtering avoids thin aliasing.
          float fiber=.5+.5*sin(vTip*48.+vVariation*5.);
          c*=mix(.82,1.12,vVariation)*(.23+.77*uLight)*mix(1.,.73,uWet)*mix(.80,1.10,vFold);
          c*=1.+fiber*.035*(1.-smoothstep(5.,15.,vDistance));
          c+=vec3(.10,.13,.075)*pow(vTip,4.)*uLight*uWet*.17;
          float frost=smoothstep(.20,.88,uSnowCover*(.66+.55*vBloom))*smoothstep(.15,.95,vTip);
          c=mix(c,vec3(.76,.85,.88)*(.32+.68*uLight),frost*.93);
          vec3 distanceTint=mix(vec3(.23,.37,.24),vec3(.70,.78,.82),uSnowCover);
          c=mix(c,distanceTint*(.35+.65*uLight),smoothstep(15.,26.,vDistance)*.31);
          gl_FragColor=vec4(c,1.0);
        }`,side:THREE.DoubleSide,transparent:true,depthWrite:true,depthTest:true,fog:false
    });
    grass=new THREE.InstancedMesh(geo,mat,(grassRadius*2+1)**2*grassPerCell);
    grass.name='surface-earth-paper-meadow';
    // Surface horizon clears the depth buffer between the sky and terrain;
    // keep these opaque-looking blades in its later transparent render queue.
    grass.frustumCulled=false;grass.renderOrder=8;
    grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(grass);resources.push(geo,mat);
  }

  const rebuildGrass=(sx:number,sz:number)=>{
    if(!grass)return;
    let n=0;
    const density=vegetationDetail==='low'?.42:vegetationDetail==='medium'?.72:1;
    for(let iz=-grassRadius;iz<=grassRadius;iz++)for(let ix=-grassRadius;ix<=grassRadius;ix++){
      const cx=sx+ix,cz=sz+iz;
      const distance=Math.hypot(ix,iz);
      const edgeDensity=1-THREE.MathUtils.smoothstep(distance,grassRadius*.65,grassRadius*1.35)*.65;
      if(hash(cx,cz,seed)>edgeDensity*density)continue;
      for(let j=0;j<grassPerCell;j++){
        const x=(cx+hash(cx*2+j,cz+3,seed)*.85+.07)*grassCell;
        const z=(cz+hash(cx+5,cz*2+j,seed)*.85+.07)*grassCell;
        const cover=THREE.MathUtils.clamp(options.grassDensityAt?.(x,z) ?? 1, 0, 1);
        if(Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z)<.55||Math.hypot(x-EARTH_HABITAT_X,z-EARTH_HABITAT_Z)<5.5||hash(cx*3+j,cz+71,seed)>cover)continue;
        const h=heightAt(x,z),scale=.72+hash(cx*3+j,cz+19,seed)*.64;
        if(!Number.isFinite(h))continue;
        dummy.position.set(x-sx*grassCell,h-.035,z-sz*grassCell);
        dummy.rotation.set(0,hash(cx+j,cz,seed)*Math.PI*2,0);
        dummy.scale.set(scale,scale,scale);dummy.updateMatrix();
        grass.setMatrixAt(n++,dummy.matrix);
      }
    }
    grass.count=n;grass.instanceMatrix.needsUpdate=true;
  };

  if(preset.research){
    science=new THREE.Group();
    science.name='surface-research-rover';
    const alloy=new THREE.MeshStandardMaterial({color:0xb1c1d0,metalness:.52,roughness:.45,transparent:true});
    const rubber=new THREE.MeshStandardMaterial({color:0x213039,metalness:.20,roughness:.92,transparent:true});
    const solar=new THREE.MeshStandardMaterial({color:0x183e68,metalness:.35,roughness:.35,transparent:true});
    const amber=new THREE.MeshStandardMaterial({color:0xd68f35,metalness:.28,roughness:.62,transparent:true});
    scanLight=new THREE.MeshBasicMaterial({color:0x81e8fe,transparent:true,opacity:0.9});
    const bodyGeo=new THREE.BoxGeometry(1.6,.5,.95);
    const wheelGeo=new THREE.CylinderGeometry(.39,.39,.18,12);
    const hubGeo=new THREE.CylinderGeometry(.18,.18,.20,10);
    const panelGeo=new THREE.BoxGeometry(1.22,.055,.78);
    const railGeo=new THREE.BoxGeometry(.022,.018,.78);
    const mastGeo=new THREE.CylinderGeometry(.045,.065,.86,8);
    const scannerGeo=new THREE.CylinderGeometry(.19,.23,.15,12);
    const dishGeo=new THREE.SphereGeometry(.33,14,7,0,Math.PI*2,0,Math.PI*.39);
    const lightGeo=new THREE.SphereGeometry(.055,8,6);
    resources.push(alloy,rubber,solar,amber,scanLight,bodyGeo,wheelGeo,hubGeo,panelGeo,railGeo,mastGeo,scannerGeo,dishGeo,lightGeo);
    const body=new THREE.Mesh(bodyGeo,alloy);body.position.y=.66;science.add(body);
    for(const x of [-.66,0,.66])for(const z of [-.58,.58]){
      const wheel=new THREE.Mesh(wheelGeo,rubber);wheel.rotation.x=Math.PI/2;wheel.position.set(x,.39,z);science.add(wheel);
      const hub=new THREE.Mesh(hubGeo,alloy);hub.rotation.x=Math.PI/2;hub.position.set(x,.39,z);science.add(hub);
    }
    for(const side of [-1,1]){
      const panel=new THREE.Mesh(panelGeo,solar);panel.position.set(0,1.05,side*.50);panel.rotation.x=side*.34;
      for(let i=-2;i<=2;i++){const rail=new THREE.Mesh(railGeo,alloy);rail.position.set(i*.20,.038,0);panel.add(rail);}
      science.add(panel);
    }
    const mast=new THREE.Mesh(mastGeo,amber);mast.position.set(.49,1.37,0);science.add(mast);
    scanner=new THREE.Group();scanner.position.set(.49,1.88,0);science.add(scanner);
    const head=new THREE.Mesh(scannerGeo,alloy);scanner.add(head);
    const dish=new THREE.Mesh(dishGeo,alloy);dish.rotation.x=-.85;dish.position.set(0,.12,.10);scanner.add(dish);
    const eye=new THREE.Mesh(lightGeo,scanLight);eye.position.set(0,.09,.23);scanner.add(eye);
    science.rotation.y=-.58;
    science.traverse(obj=>{if((obj as THREE.Mesh).isMesh)obj.renderOrder=8;});
    group.add(science);
  }

  return {
    group,
    update(time,walkX,walkZ,groundY,light,wind=0,wet=0,nextDetail='high',snow=0,snowCover=0) {
      timeUniform.value=time;
      localWalk.value.set(walkX,walkZ);
      groundUniform.value=groundY;
      lightUniform.value=THREE.MathUtils.clamp(light,0.12,1.0);
      wetUniform.value=THREE.MathUtils.clamp(wet,0,1);
      snowUniform.value=THREE.MathUtils.clamp(snow,0,1);
      snowCoverUniform.value=THREE.MathUtils.clamp(snowCover,0,1);
      gustUniform.value=THREE.MathUtils.clamp(.3+.3*Math.sin(time*.42+seed*.001)+wind*.68,0,1);
      const changed=nextDetail!==vegetationDetail;vegetationDetail=nextDetail;
      fauna?.update(time,walkX,walkZ,light,wind,wet,nextDetail,snow,snowCover);
      if(grass){
        const sx=Math.floor(walkX/grassCell),sz=Math.floor(walkZ/grassCell);
        if(sx!==grassSnapX||sz!==grassSnapZ||changed){grassSnapX=sx;grassSnapZ=sz;rebuildGrass(sx,sz);}
        grassOriginUniform.value.set(sx*grassCell,sz*grassCell);
        grass.position.set(sx*grassCell-walkX,0,sz*grassCell-walkZ);
      }
      if(science)science.position.set(stationX-walkX,stationY,stationZ-walkZ);
      if(scanner)scanner.rotation.y=Math.sin(time*.23)*1.24;
      if(scanLight)scanLight.opacity=.78+.14*Math.sin(time*.9);
    },
    isBlocked(wx,wz){return !!science && ((wx-stationX)**2+(wz-stationZ)**2 < 1.15**2);},
    dispose(){ for(const resource of resources)resource.dispose();group.removeFromParent();group.clear(); }
  };
}
