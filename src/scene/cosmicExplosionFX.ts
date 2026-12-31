import * as THREE from 'three';

export type CosmicExplosionPhase = 'approach' | 'collapse' | 'flash' | 'shock' | 'nebula' | 'remnant' | 'rebirth' | 'complete';
export interface CosmicExplosionFrame {
  phase: CosmicExplosionPhase;
  time: number;
  progress: number;
  totalTime: number;
  blastAge: number;
  quality: number;
  reducedMotion: boolean;
  pixelRatio: number;
}
export interface CosmicExplosionOptions { softwareGl?: boolean; seed?: number; }
export interface CosmicExplosionHandle {
  readonly group: THREE.Group;
  update(frame: CosmicExplosionFrame): void;
  reset(): void;
  dispose(): void;
}
export interface ExplosionState {
  active: boolean;
  radius: number;
  innerRadius: number;
  shock: number;
  filaments: number;
  ejecta: number;
  dust: number;
  core: number;
  coreRadius: number;
  flare: number;
  plume: number;
  rebirth: number;
  /** Expansion state: 0 = pre-impact implosion, 1 = outward, 2 = remnant. */
  mode: number;
}

const PI2 = Math.PI * 2;
const clamp = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function initialState(): ExplosionState {
  return {active:false, radius:0, innerRadius:0, shock:0, filaments:0, ejecta:0, dust:0,
    core:0, coreRadius:0, flare:0, plume:0, rebirth:0, mode:0};
}

/**
 * Analytic, deterministic FX timeline. No accumulated particle positions or
 * frame-dependent integration: pausing or scrubbing always reproduces the shot.
 * Blast age is elapsed seconds since flash. The radius grows quickly then
 * asymptotically decelerates; later shell density dissipates instead of popping.
 */
export function evaluateCosmicExplosion(frame: CosmicExplosionFrame, out: ExplosionState = initialState()): ExplosionState {
  const p = clamp(frame.progress), age = Math.max(0, Number.isFinite(frame.blastAge) ? frame.blastAge : 0);
  out.active = frame.phase !== 'complete';
  out.rebirth = 0; out.mode = 1;
  out.radius = 45 + 2260 * (1 - Math.exp(-age * 0.105));
  out.innerRadius = 42 + 1450 * (1 - Math.exp(-age * 0.14));
  out.shock = (1 - smooth(5.9, 9.8, age)) * smooth(0.05, 0.55, age);
  out.filaments = smooth(0.12, 1.5, age) * lerp(1, 0.58, smooth(10, 22, age));
  out.ejecta = smooth(0.03, 0.38, age) * lerp(1, 0.28, smooth(4.5, 13, age));
  out.dust = smooth(0.15, 1.0, age) * lerp(0.86, 0.52, smooth(13, 22, age));
  out.core = (1 - smooth(0.23, 2.0, age)) * smooth(0, 0.10, age);
  out.coreRadius = 17 + 112 * (1 - Math.exp(-age * 2.8));
  out.flare = (1 - smooth(0.06, 1.4, age)) * smooth(0, 0.06, age);
  out.plume = smooth(5.5, 14.0, age) * 0.92;
  if (frame.phase === 'approach' || frame.phase === 'collapse') {
    out.mode = 0;
    const approach = frame.phase === 'approach';
    // Inflow threads wind around the existing star during compression.
    out.radius = approach ? lerp(155, 90, p) : lerp(90, 16, p);
    out.innerRadius = out.radius * 0.65;
    out.shock = approach ? lerp(0.01, 0.11, p) : lerp(0.12, 0.45, p);
    out.filaments = approach ? lerp(0.04, 0.26, p) : lerp(0.26, 0.80, p);
    out.ejecta = approach ? lerp(0.03, 0.15, p) : lerp(0.15, 0.60, p);
    out.dust = approach ? 0.03 : lerp(0.04, 0.24, p);
    out.core = 0; // Original sun/rogue star models remain the actor.
    out.coreRadius = 0; out.flare = 0; out.plume = 0;
  } else if (frame.phase === 'remnant') {
    out.mode = 2;
    out.shock *= 0.6;
    out.ejecta *= lerp(0.8, 0.36, p);
    out.plume = lerp(0.9, 0.7, p);
    out.core = 0; out.flare = 0;
  } else if (frame.phase === 'rebirth') {
    out.mode = 2;
    out.rebirth = p;
    const fade = 1 - smooth(0, 0.85, p);
    out.shock = Math.sin(Math.PI * p) * fade * 0.64;
    out.filaments *= fade;
    out.ejecta *= fade * 0.35;
    out.dust *= fade;
    out.plume *= fade;
    out.core = Math.sin(Math.PI * p) * 0.22 * fade;
    out.coreRadius = lerp(14, 80, smooth(0, 0.45, p));
    out.flare = (1 - smooth(0.15, 0.72, p)) * Math.sin(Math.PI * p) * 0.43;
    out.innerRadius = lerp(60, 1000, smooth(0.01, 0.80, p));
  } else if (frame.phase === 'complete') {
    out.radius=out.innerRadius=out.shock=out.filaments=out.ejecta=out.dust=0;
    out.core=out.coreRadius=out.flare=out.plume=out.rebirth=out.mode=0;
  }
  if (frame.reducedMotion) {
    out.flare *= 0.42;
    out.core *= 0.80;
    out.shock *= 0.86;
  }
  return out;
}

function seeded(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type ParticleField = { direction: Float32Array; tangent: Float32Array; data: Float32Array; color: Float32Array };
/** Seed anisotropic, clustered ejecta; all time evolution occurs in shaders. */
function buildField(count: number, seed: number, jets = false): ParticleField {
  const random = seeded(seed);
  const direction = new Float32Array(count * 3), tangent = new Float32Array(count * 3);
  const data = new Float32Array(count * 4), color = new Float32Array(count * 3);
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0,1,0), right = new THREE.Vector3(1,0,0);
  const palette = [new THREE.Color(0xffba8c),new THREE.Color(0xd95882),new THREE.Color(0x9b6ad3),
    new THREE.Color(0x50b5d8),new THREE.Color(0xffd1a6),new THREE.Color(0x6f9bdf)];
  const tint = new THREE.Color();
  for (let i=0; i<count; i++) {
    const phi = random()*PI2;
    const mode = random();
    let y = random()*2-1;
    if (jets) y = (random() < 0.5 ? -1 : 1) * (0.88 + random()*0.12);
    else if (mode < 0.25) y *= 0.40; // compressed equatorial sheet
    else if (mode < 0.48) y = Math.sign(y || 1) * (0.38 + Math.abs(y)*0.61); // bipolar lobes
    const rim = Math.sqrt(Math.max(0,1-y*y));
    const whorl = 0.16*Math.sin(phi*3) + 0.12*Math.sin(phi*7 + y*8);
    dir.set(Math.cos(phi)*rim, y*(1+whorl), Math.sin(phi)*rim).normalize();
    side.crossVectors(Math.abs(dir.y) > 0.94 ? right : up, dir).normalize();
    dir.toArray(direction,i*3); side.toArray(tangent,i*3);
    // variation, bend seed, width seed, color temperature
    data.set([random(), random()*PI2, random(), random()], i*4);
    const warm = 0.5+0.5*Math.sin(phi*2+y*4);
    const polar = Math.abs(y);
    tint.copy(palette[1]).lerp(palette[0],warm).lerp(palette[3],polar*0.82);
    tint.lerp(palette[Math.floor(random()*palette.length)],0.26).toArray(color,i*3);
  }
  return {direction, tangent, data, color};
}

function setField(geometry: THREE.BufferGeometry, f: ParticleField, instanced = false) {
  const make = (a: Float32Array, itemSize: number) => instanced ? new THREE.InstancedBufferAttribute(a,itemSize) : new THREE.BufferAttribute(a,itemSize);
  geometry.setAttribute('aDirection',make(f.direction,3));
  geometry.setAttribute('aTangent',make(f.tangent,3));
  geometry.setAttribute('aData',make(f.data,4));
  geometry.setAttribute('aColor',make(f.color,3));
}
function createStrip(segments: number) {
  const geometry = new THREE.InstancedBufferGeometry();
  const p: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i=0; i<=segments; i++) {
    const t = i/segments;
    p.push(-0.5,t,0, 0.5,t,0);
    uv.push(0,t, 1,t);
    if (i < segments) {
      const i0=2*i;
      indices.push(i0,i0+1,i0+2, i0+1,i0+3,i0+2);
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  return geometry;
}
const commonVertex = `
  attribute vec3 aDirection;
  attribute vec3 aTangent;
  attribute vec4 aData;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uAge;
  uniform float uRadius;
  uniform float uOpacity;
  uniform float uMode;
  uniform float uMotion;
  uniform float uRebirth;
  varying vec3 vColor;
  varying float vAlpha;
  vec3 rotateY(vec3 v,float a){
    float s=sin(a),c=cos(a);
    return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
  }
  vec3 lobe(vec3 d) {
    float angle=atan(d.z,d.x);
    d.y*=0.79+0.43*abs(d.y);
    float ripple=1.0+0.17*sin(angle*3.0+d.y*6.0)+0.086*cos(angle*7.0-d.y*11.0);
    return d*ripple;
  }
`;

const ribbonVertex = commonVertex + `
  varying vec2 vUV;
  varying float vSeed;
  uniform float uType;
  // Plasma strips: curved and camera-facing across their width, never a
  // billboard at the center of the entire effect.
  vec3 path(float t) {
    vec3 d=aDirection;
    vec3 tangent=aTangent;
    vec3 bitangent=normalize(cross(d,tangent));
    float progress=clamp(uAge*0.21,0.0,1.0);
    float radius;
    if(uType>1.5) {
      float ySign=sign(d.y);
      float theta=aData.y+(t*7.5+uTime*0.16*uMotion)*ySign;
      float elongate=0.15+t*(0.70+aData.x*0.32);
      float corkscrew=0.13+0.12*t+aData.z*0.06;
      return vec3(cos(theta)*corkscrew*elongate,ySign*elongate,sin(theta)*corkscrew*elongate)*uRadius;
    }
    if(uType>0.5) {
      // Ballistic short streaks have tapered tails, not screen-space bokeh.
      float trailLength=0.035+0.17*aData.z;
      radius=uRadius*(0.55+aData.x*0.91)*mix(1.0-trailLength,1.0,t);
      float bend=sin(t*1.9+aData.y+uTime*0.18*uMotion)*0.024*t;
      d=normalize(d+tangent*bend);
      return lobe(d)*radius;
    }
    // Curled outer shell filament, stretched into scalloped lobes.
    float arc=(t-0.5)*(0.25+aData.z*0.66);
    float bend=sin(t*7.0+aData.y+progress*1.5+uTime*0.12*uMotion)*0.12;
    vec3 flow=normalize(d+tangent*arc+bitangent*bend);
    float spatial=sin(aData.y*3.1+t*8.0)*0.039+cos(aData.y+t*17.0)*0.022;
    radius=uRadius*(0.63+aData.x*0.62+spatial+0.045*sin(t*3.14159265));
    if(uMode<0.5) flow=rotateY(flow,(1.0-progress)*0.4+uTime*0.30*uMotion);
    return lobe(flow)*radius;
  }
  void main(){
    vUV=uv; vSeed=aData.y;
    float t=uv.y;
    vec3 p=path(t);
    vec3 ahead=path(min(1.01,t+0.015));
    vec4 v=modelViewMatrix*vec4(p,1.0);
    vec4 next=modelViewMatrix*vec4(ahead,1.0);
    vec2 line=next.xy-v.xy;
    vec2 side=vec2(-line.y,line.x)/max(0.00001,length(line));
    float taper=pow(max(0.001,sin(t*3.14159265)),uType>0.5?0.42:0.75);
    float width=(uType>1.5?0.026:uType>0.5?0.010:0.044)*uRadius*(0.37+aData.z*0.88)*taper;
    v.xy+=side*(uv.x-0.5)*width;
    vColor=aColor;
    if(uType>0.5 && uType<1.5) vColor=mix(vColor,vec3(1.0,0.55,0.20),0.33*(1.0-smoothstep(0.0,2.5,uAge)));
    if(uType>1.5) vColor=mix(vColor,vec3(0.20,0.72,1.0),0.63);
    vColor=mix(vColor,vec3(0.95,0.69,0.21),uRebirth*0.50);
    vAlpha=uOpacity*(0.34+0.66*aData.w)*taper;
    gl_Position=projectionMatrix*v;
  }
`;
const ribbonFragment = `
  uniform float uType;
  uniform float uTime;
  uniform float uMotion;
  varying vec2 vUV;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  void main(){
    float center=abs(vUV.x-0.5)*2.0;
    float edge=pow(max(0.0,1.0-center),2.2);
    float thread=exp(-center*center*25.0);
    float wave=0.5+0.5*sin(vUV.y*37.0+vSeed*5.0+sin(vUV.y*17.0+vSeed*3.0)*1.7+uTime*0.40*uMotion);
    float striation=0.45+0.55*wave;
    float porous=smoothstep(0.08,0.38,0.55+0.35*sin(vUV.y*52.0+vSeed*4.0)+0.10*sin(vUV.y*93.0+vSeed*13.0));
    float a=clamp(vAlpha*(edge*0.58+thread*0.42)*striation*porous,0.0,0.65);
    if(uType>0.5 && uType<1.5){ a*=smoothstep(0.05,0.82,vUV.y); }
    vec3 rgb=vColor*(0.68+thread*(uType>0.5?1.28:0.75));
    gl_FragColor=vec4(rgb,a);
  }
`;

const cloudVertex=commonVertex+`
  varying vec2 vUV;
  varying float vSeed;
  void main(){
    vUV=uv; vSeed=aData.y;
    vec3 d=lobe(aDirection);
    vec3 center=d*uRadius*(0.60+aData.x*0.54);
    if(uMode<0.5) center=rotateY(center,uTime*uMotion*0.26);
    vec4 v=modelViewMatrix*vec4(center,1.0);
    vec4 along=modelViewMatrix*vec4(center+aTangent*25.0,1.0);
    vec2 axis=(along-v).xy;
    axis=axis/max(0.0001,length(axis));
    vec2 side=vec2(-axis.y,axis.x);
    float size=uRadius*(0.22+aData.z*0.27);
    // Distance-fade near camera prevents huge transparent overdraw on fly-through.
    float nearFade=smoothstep(size*0.55,size*1.8,-v.z);
    v.xy+=axis*(uv.x-0.5)*size*1.35+side*(uv.y-0.5)*size;
    vAlpha=uOpacity*(0.33+aData.w*0.66)*nearFade;
    vColor=mix(aColor,vec3(1.0,0.68,0.28),uRebirth*0.48);
    gl_Position=projectionMatrix*v;
  }
`;
const cloudFragment=`
  uniform float uTime;
  uniform float uMotion;
  varying vec2 vUV;
  varying float vSeed;
  varying vec3 vColor;
  varying float vAlpha;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float safeNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
  }
  void main(){
    vec2 p=(vUV-0.5)*2.0;
    float radius=dot(p,p);
    if(radius>1.0)discard;
    vec2 q=p*3.4+vSeed*vec2(2.0,4.0);
    vec2 warp=vec2(safeNoise(q*0.57),safeNoise(q*0.57+vec2(12.0,4.0)))-0.5;
    q+=warp*2.7;
    q.y+=uTime*uMotion*0.055;
    float density=safeNoise(q)*0.55+safeNoise(q*2.07+4.6)*0.30+safeNoise(q*4.13+1.3)*0.15;
    float web=pow(1.0-abs(density*2.0-1.0),2.0);
    float mask=smoothstep(0.34,0.70,density)*(1.0-smoothstep(0.08,1.0,radius));
    vec3 col=vColor*(0.50+web*0.48+density*0.24);
    gl_FragColor=vec4(col,vAlpha*mask*0.30);
  }
`;

const dustVertex = commonVertex + `
  uniform float uPixelRatio;
  varying float vSpark;
  void main(){
    float rad=uRadius*(0.31+aData.x*1.03);
    vec3 d=lobe(aDirection);
    float orbit=sin(aData.y+uAge*0.27+uTime*uMotion*0.14)*0.043;
    vec3 pos=(d+aTangent*orbit)*rad;
    if(uMode<0.5) pos=rotateY(pos,uTime*uMotion*0.35);
    vec4 view=modelViewMatrix*vec4(pos,1.0);
    float px=(1.1+aData.z*2.8)*(0.75+uRadius*0.0021);
    gl_PointSize=clamp(px*(480.0/max(120.0,-view.z))*uPixelRatio,0.75,5.9*uPixelRatio);
    vColor=mix(aColor,vec3(1.0,0.78,0.45),uRebirth*0.54);
    float shimmer=0.82+0.18*sin(aData.y*14.0+uTime*uMotion*(1.5+aData.w));
    vAlpha=uOpacity*(0.12+0.70*aData.w)*shimmer;
    vSpark=aData.z;
    gl_Position=projectionMatrix*view;
  }
`;
const dustFragment = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSpark;
  void main(){
    vec2 p=gl_PointCoord*2.0-1.0;
    float r=dot(p,p);
    if(r>1.0) discard;
    float point=exp(-r*4.5)*(1.0-smoothstep(0.48,1.0,r));
    float core=exp(-r*17.0);
    gl_FragColor=vec4(vColor*(0.75+core*vSpark*1.1),vAlpha*point*0.65);
  }
`;

const shellVertex = `
  uniform float uTime;
  uniform float uMotion;
  uniform float uSeed;
  varying vec3 vDir;
  varying vec3 vN;
  varying vec3 vPos;
  void main(){
    vec3 d=normalize(position);
    float phi=atan(d.z,d.x);
    float distort=1.0+0.08*sin(phi*3.0+d.y*7.0+uSeed)+0.034*cos(phi*8.0-d.y*15.0+uTime*0.23*uMotion);
    vec3 p=d*distort;
    p.y*=0.83+0.18*abs(d.y);
    vec4 mv=modelViewMatrix*vec4(p,1.0);
    vDir=d; vN=normalize(normalMatrix*normal); vPos=mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
`;
const shellFragment = `
  uniform float uTime;
  uniform float uMotion;
  uniform float uOpacity;
  uniform float uSeed;
  uniform float uVeil;
  uniform vec3 uCool;
  uniform vec3 uHot;
  uniform float uRebirth;
  varying vec3 vDir;
  varying vec3 vN;
  varying vec3 vPos;
  void main(){
    vec3 n=normalize(vN);
    float facing=1.0-abs(dot(n,normalize(-vPos)));
    float limb=pow(clamp(facing,0.0,1.0),5.5);
    // Porous, webbed shock fronts remain translucent in front of the nebula.
    float a=sin(dot(vDir,vec3(19.0,31.0,23.0))+uSeed*1.93);
    float b=sin(dot(vDir,vec3(37.0,-55.0,42.0))+a*2.7+uTime*0.10*uMotion);
    float ridge=pow(max(0.0,1.0-abs(a*b)),4.0);
    float filament=smoothstep(0.16,0.72,b*0.5+a*0.34+0.55);
    float density=pow(clamp(0.52+0.28*a+0.20*b,0.0,1.0),1.7);
    float veil=(0.15+0.65*limb)*density*(0.21+0.30*ridge);
    float front=limb*(0.15+0.40*ridge+0.33*filament);
    float opacity=clamp(uOpacity*mix(front,veil,uVeil),0.0,0.75);
    vec3 col=mix(uCool,uHot,clamp(0.50+a*0.28+b*0.15,0.0,1.0));
    col=mix(col,vec3(1.0,0.72,0.23),uRebirth*0.5);
    gl_FragColor=vec4(col*(0.80+limb*0.85),opacity);
  }
`;

const coreVertex = `
  varying vec3 vDir;
  varying vec3 vPos;
  varying vec3 vN;
  uniform float uTime;
  uniform float uMotion;
  void main(){
    vec3 d=normalize(position);
    float perturb=1.0+0.06*sin(d.x*19.0+d.y*13.0+d.z*23.0+uTime*uMotion*1.4);
    vec4 p=modelViewMatrix*vec4(d*perturb,1.0);
    vDir=d; vPos=p.xyz; vN=normalize(normalMatrix*normal);
    gl_Position=projectionMatrix*p;
  }
`;
const coreFragment = `
  uniform float uTime;
  uniform float uMotion;
  uniform float uOpacity;
  uniform float uRebirth;
  varying vec3 vDir;
  varying vec3 vPos;
  varying vec3 vN;
  void main(){
    float turbulence=sin(vDir.x*18.0+sin(vDir.y*15.0)+uTime*uMotion*1.2)*sin(vDir.z*20.0+cos(vDir.x*14.0)-uTime*uMotion*0.6);
    float detail=sin(vDir.x*43.0+cos(vDir.z*33.0))*cos(vDir.y*39.0+sin(vDir.x*24.0));
    float knot=smoothstep(-0.45,0.7,turbulence+detail*0.27);
    float edge=1.0-abs(dot(normalize(vN),normalize(-vPos)));
    vec3 plasma=mix(vec3(1.0,0.14,0.22),vec3(1.0,0.84,0.48),knot);
    plasma=mix(plasma,vec3(0.25,0.75,1.0),uRebirth*0.42);
    gl_FragColor=vec4(plasma*(1.25+0.9*knot+0.35*edge),uOpacity*(0.45+0.49*knot));
  }
`;
const flareVertex = `
  varying vec2 vUV;
  uniform float uScale;
  void main(){
    vUV=uv;
    vec4 center=modelViewMatrix*vec4(0.0,0.0,0.0,1.0);
    center.xy+=position.xy*uScale;
    gl_Position=projectionMatrix*center;
  }
`;
const flareFragment = `
  varying vec2 vUV;
  uniform float uOpacity;
  uniform float uRebirth;
  void main(){
    vec2 p=(vUV-0.5)*2.0;
    float r=length(p); if(r>1.0) discard;
    float angle=atan(p.y,p.x);
    float heart=exp(-r*r*38.0);
    float halo=exp(-r*7.0)*(1.0-r);
    float diffraction=pow(abs(cos(angle*4.0+0.15)),48.0)*pow(max(0.0,1.0-r),3.0);
    float a=uOpacity*(heart*0.70+halo*0.22+diffraction*0.35);
    vec3 col=mix(vec3(1.0,0.40,0.10),vec3(0.68,0.89,1.0),uRebirth*0.68);
    col=mix(col,vec3(1.0,0.93,0.70),heart);
    gl_FragColor=vec4(col,clamp(a,0.0,0.84));
  }
`;
function additiveMaterial(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, side: THREE.Side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side, transparent:true,
    blending:THREE.AdditiveBlending, depthWrite:false, depthTest:true, toneMapped:false, forceSinglePass:true });
}
function sharedUniforms(type?: number) {
  return {
    uTime:{value:0},uAge:{value:0},uRadius:{value:1},uOpacity:{value:0},
    uMode:{value:1},uMotion:{value:1},uRebirth:{value:0},
    uPixelRatio:{value:1},uType:{value:type ?? 0}
  };
}

/**
 * GPU-driven fictional cosmic cataclysm. Meshes allocated once; changing phase
 * only modifies uniforms and instance/draw counts, never position buffers.
 */
export function createCosmicExplosionFX(parent: THREE.Object3D, options: CosmicExplosionOptions = {}): CosmicExplosionHandle {
  const software=options.softwareGl===true, seed=options.seed??0x53A73F;
  const group=new THREE.Group();
  group.name='cosmic-cataclysm-fx';
  group.visible=false; parent.add(group);
  const resources:Array<{dispose():void}>=[];
  const track=<T extends {dispose():void}>(r:T):T=>{resources.push(r);return r;};
  const shellGeom=track(new THREE.SphereGeometry(1,software?28:48,software?18:32));
  const shells:Array<{mesh:THREE.Mesh;material:THREE.ShaderMaterial}>=[];
  const shellCount=software?2:3;
  for(let i=0;i<shellCount;i++){
    const uniforms={
      uTime:{value:0},uMotion:{value:1},uOpacity:{value:0},uSeed:{value:1.2+i*2.73},
      uCool:{value:new THREE.Color([0x287dde,0x774ddf,0x24c9e5][i])},
      uHot:{value:new THREE.Color([0xff9960,0xff427a,0xffc68a][i])},
      uRebirth:{value:0},uVeil:{value:0}
    };
    const material=track(additiveMaterial(shellVertex,shellFragment,uniforms));
    const shell=new THREE.Mesh(shellGeom,material);
    shell.name='expansion-shock-shell-'+i;shell.frustumCulled=false;shell.renderOrder=7+i;
    shell.visible=false;group.add(shell);shells.push({mesh:shell,material});
  }
  const veilUniforms={
    uTime:{value:0},uMotion:{value:1},uOpacity:{value:0},uSeed:{value:18.71},
    uCool:{value:new THREE.Color(0x3348b5)},uHot:{value:new THREE.Color(0xd34078)},
    uRebirth:{value:0},uVeil:{value:1}
  };
  const veilMaterial=track(additiveMaterial(shellVertex,shellFragment,veilUniforms));
  const veil=new THREE.Mesh(shellGeom,veilMaterial);
  veil.name='diffuse-turbulent-nebula-envelope';veil.frustumCulled=false;veil.visible=false;veil.renderOrder=6;
  group.add(veil);
  const counts={filaments:software?145:460,ejecta:software?470:1350,dust:software?1700:6200,plumes:software?48:144};
  function createRibbon(type:number,count:number,segments:number,offset:number,jets=false){
    const geometry=track(createStrip(segments));
    setField(geometry,buildField(count,seed+offset,jets),true);
    geometry.instanceCount=count;
    const uniforms=sharedUniforms(type);
    const material=track(additiveMaterial(ribbonVertex,ribbonFragment,uniforms,THREE.DoubleSide));
    const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;
    mesh.name=type>1.5?'remnant-bipolar-jet-filaments':type>0.5?'ballistic-plasma-ejecta':'nebula-curled-filaments';
    mesh.renderOrder=type>1.5?14:type>0.5?12:10;
    mesh.visible=false;group.add(mesh);
    return {geometry,mesh,uniforms,count};
  }
  const filaments=createRibbon(0,counts.filaments,software?9:15,101);
  const ejecta=createRibbon(1,counts.ejecta,software?4:6,201);
  const plumes=createRibbon(2,counts.plumes,software?8:16,301,true);
  const cloudCount=software?30:110;
  const cloudGeo=track(createStrip(1));
  setField(cloudGeo,buildField(cloudCount,seed+221),true);
  cloudGeo.instanceCount=cloudCount;
  const cloudUniforms=sharedUniforms();
  const cloudMat=track(additiveMaterial(cloudVertex,cloudFragment,cloudUniforms,THREE.DoubleSide));
  const clouds=new THREE.Mesh(cloudGeo,cloudMat);
  clouds.name='porous-anisotropic-nebula-clouds';clouds.visible=false;clouds.frustumCulled=false;clouds.renderOrder=9;group.add(clouds);
  const dustGeo=track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(counts.dust*3),3));
  setField(dustGeo,buildField(counts.dust,seed+401));
  const du=sharedUniforms();
  const dustMat=track(additiveMaterial(dustVertex,dustFragment,du));
  const dust=new THREE.Points(dustGeo,dustMat);
  dust.name='shimmering-ejecta-dust';dust.visible=false;dust.frustumCulled=false;dust.renderOrder=11;
  group.add(dust);

  const coreGeo=track(new THREE.SphereGeometry(1,software?20:40,software?12:24));
  const cu={uTime:{value:0},uMotion:{value:1},uOpacity:{value:0},uRebirth:{value:0}};
  const coreMat=track(additiveMaterial(coreVertex,coreFragment,cu));
  const core=new THREE.Mesh(coreGeo,coreMat);
  core.name='short-lived-hot-plasma-core';core.visible=false;core.frustumCulled=false;core.renderOrder=15;group.add(core);
  const flareGeo=track(new THREE.PlaneGeometry(1,1));
  const fu={uOpacity:{value:0},uScale:{value:1},uRebirth:{value:0}};
  const flareMat=track(additiveMaterial(flareVertex,flareFragment,fu,THREE.DoubleSide));
  const flare=new THREE.Mesh(flareGeo,flareMat);
  flare.name='contained-central-diffraction-flash';flare.visible=false;flare.frustumCulled=false;flare.renderOrder=16;group.add(flare);

  const state=initialState();
  let disposed=false;
  function setRibbon(obj:typeof filaments,opacity:number,radius:number,frame:CosmicExplosionFrame,budget:number){
    obj.mesh.visible=opacity>0.008&&radius>0;
    if(!obj.mesh.visible)return;
    obj.geometry.instanceCount=Math.max(1,Math.floor(obj.count*budget));
    const u=obj.uniforms;
    u.uOpacity.value=opacity;
    u.uRadius.value=Math.max(0.01,radius);
    u.uTime.value=frame.totalTime;u.uAge.value=Math.max(0,frame.blastAge);
    u.uMode.value=state.mode;u.uMotion.value=frame.reducedMotion?0:1;
    u.uRebirth.value=frame.phase==='rebirth'?Math.max(0.3,state.rebirth):0;
    u.uPixelRatio.value=Math.max(0.5,frame.pixelRatio);
  }
  function reset(){
    if(disposed)return;
    group.visible=false;
    for(const child of group.children)child.visible=false;
  }
  return {
    group,
    update(frame){
      if(disposed)return;
      evaluateCosmicExplosion(frame,state);
      group.visible=state.active;
      if(!state.active){reset();return;}
      const quality=clamp(frame.quality),budget=software?lerp(0.62,1,quality):lerp(0.43,1,quality);
      const motion=frame.reducedMotion?0:1;
      const age=Math.max(0,frame.blastAge);
      for(let i=0;i<shells.length;i++){
        const shell=shells[i];
        let radius=state.radius*(1-i*0.18);
        // Trailing fronts emerge in succession; no simultaneous flat rings.
        let envelope=state.shock;
        if(state.mode===1){
          const lag=i*0.35;
          const localAge=Math.max(0,age-lag);
          radius=45+2260*(1-Math.exp(-localAge*0.105));
          envelope*=smooth(lag+0.02,lag+0.22,age)*(1-i*0.18);
        }else if(frame.phase==='rebirth')radius=state.innerRadius*(1-i*0.18);
        shell.mesh.visible=envelope>0.009&&radius>0;
        if(!shell.mesh.visible)continue;
        shell.mesh.scale.setScalar(radius);
        shell.mesh.rotation.set(i*0.16,i*0.43,i*-0.08);
        const u=shell.material.uniforms;
        u.uOpacity.value=envelope*(software?0.87:1);
        u.uTime.value=frame.totalTime;u.uMotion.value=motion;
        u.uRebirth.value=frame.phase==='rebirth'?0.8:0;
      }
      veil.visible=state.filaments>0.02&&state.radius>0;
      if(veil.visible){
        veil.scale.setScalar(state.radius*0.86);
        veilUniforms.uTime.value=frame.totalTime;veilUniforms.uMotion.value=motion;
        veilUniforms.uOpacity.value=state.filaments*0.54;
        veilUniforms.uRebirth.value=state.rebirth;
      }
      setRibbon(filaments,state.filaments*0.81,state.radius,frame,budget);
      setRibbon(ejecta,state.ejecta*0.80,state.innerRadius*1.16,frame,budget);
      setRibbon(plumes,state.plume*0.72,Math.max(65,state.innerRadius*0.85),frame,budget);
      clouds.visible=state.mode>0.5&&state.filaments>0.025;
      if(clouds.visible){
        cloudGeo.instanceCount=Math.max(1,Math.floor(cloudCount*budget));
        cloudUniforms.uOpacity.value=state.filaments*0.96;
        cloudUniforms.uRadius.value=state.radius;
        cloudUniforms.uTime.value=frame.totalTime;cloudUniforms.uAge.value=age;
        cloudUniforms.uMode.value=state.mode;cloudUniforms.uMotion.value=motion;
        cloudUniforms.uRebirth.value=state.rebirth;
      }
      dust.visible=state.dust>0.008;
      if(dust.visible){
        dustGeo.setDrawRange(0,Math.max(1,Math.floor(counts.dust*budget)));
        du.uOpacity.value=state.dust;du.uRadius.value=state.radius;
        du.uTime.value=frame.totalTime;du.uAge.value=age;du.uMode.value=state.mode;
        du.uMotion.value=motion;du.uRebirth.value=state.rebirth;
        du.uPixelRatio.value=Math.max(0.5,frame.pixelRatio);
      }
      core.visible=state.core>0.008&&state.coreRadius>0;
      if(core.visible){core.scale.setScalar(state.coreRadius);cu.uTime.value=frame.totalTime;cu.uMotion.value=motion;cu.uOpacity.value=state.core;cu.uRebirth.value=state.rebirth;}
      flare.visible=state.flare>0.008;
      if(flare.visible){fu.uOpacity.value=state.flare;fu.uScale.value=Math.max(120,state.coreRadius*4.5);fu.uRebirth.value=state.rebirth;}
    },
    reset,
    dispose(){
      if(disposed)return;
      reset();disposed=true;group.removeFromParent();
      resources.forEach(resource=>resource.dispose());
      group.clear();
    }
  };
}
