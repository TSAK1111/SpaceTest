/**
 * On-demand cinema-only planet hero LOD. Original scene assets are never
 * replaced permanently: only the selected body's existing mesh/material is
 * upgraded during a close shot. No new draw calls in exploration.
 */
import * as THREE from 'three';

export interface HeroPlanetRuntime {
  mesh:THREE.Object3D;
  spinMesh?:THREE.Mesh;
  data:{radius:number};
}
export interface CinematicHeroOptions {softwareGl?:boolean;maxAnisotropy?:number;}
export interface CinematicHeroHandle {
  update(targetId:string|null,enabled:boolean,quality:number,distanceToTarget?:number,time?:number):void;
  reset():void;
  dispose():void;
}
type Disposable={dispose:()=>void};
type GeometrySwap={mesh:THREE.Mesh;base:THREE.BufferGeometry;hero:THREE.BufferGeometry;};
type MaterialSwap={mesh:THREE.Mesh;base:THREE.MeshStandardMaterial;hero:THREE.MeshStandardMaterial;uniforms:HeroMaterialUniforms;};
type RingSwap={
  mesh:THREE.Mesh;
  material:THREE.ShaderMaterial;
  baseShader:string;
  originalQuality?:THREE.IUniform;
  dust:THREE.Object3D|null;
  dustWasVisible:boolean;
  points:THREE.Points;
  pointsMaterial:THREE.ShaderMaterial;
  pointsCount:number;
};
type Entry={
  id:string;radius:number;body:HeroPlanetRuntime;
  resources:Disposable[];geometries:GeometrySwap[];
  mat:MaterialSwap|null;cloudMat:MaterialSwap|null;
  cloud:THREE.Mesh|null;limb:THREE.Mesh|null;ring:RingSwap|null;active:boolean;
  lastUsed:number;
};
type HeroMaterialUniforms={
  uHeroStrength:{value:number};uHeroFine:{value:number};uHeroMode:{value:number};
  uHeroRadius:{value:number};uHeroCloudMap:{value:THREE.Texture|null};
  uHeroCloudPresent:{value:number};uHeroCloudOffset:{value:number};
};
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
const ROCKY=new Set(['mercury','moon','mars','pluto']);
const GAS=new Set(['venus','jupiter','saturn','uranus','neptune']);
const LAYER_IDS=['earth-clouds','earth-night-lights','earth-outer-atmosphere','venus-super-clouds','sun-inner-corona','sun-outer-corona','sun-chromosphere'];
const ATMOSPHERES:Record<string,{color:number;warm:number;scale:number;strength:number}>={
  earth:{color:0x289ce8,warm:0xf4a06d,scale:1.017,strength:.34},
  venus:{color:0xf0cc85,warm:0xf7ad61,scale:1.035,strength:.24},
  mars:{color:0xc98d68,warm:0xe5b596,scale:1.013,strength:.16},
  jupiter:{color:0xddc09a,warm:0xf4b785,scale:1.015,strength:.22},
  saturn:{color:0xe2cba0,warm:0xf6c88d,scale:1.013,strength:.22},
  uranus:{color:0x8ed4d6,warm:0xcee8ca,scale:1.020,strength:.23},
  neptune:{color:0x618ee7,warm:0x9abdf2,scale:1.020,strength:.24}
};

export function heroSphereSegments(id:string,software:boolean) {
  // Film-quality silhouettes on desktop, a bounded upgrade for software/mobile.
  return software?(id==='earth'?144:92):(id==='earth'?208:id==='sun'?176:160);
}
export function shouldUseCinematicHero(radius:number,distance?:number) {
  return distance===undefined || (Number.isFinite(distance)&&distance<=Math.max(radius,0.01)*18);
}

function upgradeSphere(base:THREE.SphereGeometry,segments:number,rocky=false){
  const p=base.parameters;
  const g=new THREE.SphereGeometry(p.radius,Math.max(p.widthSegments,segments),Math.max(p.heightSegments,Math.round(segments*.75)),
    p.phiStart,p.phiLength,p.thetaStart,p.thetaLength);
  if(rocky){
    // Sub-percent contour relief: preserve the orbital radius and camera's
    // collision envelope. Fine relief is provided by the material instead.
    const positions=g.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i)/p.radius,y=positions.getY(i)/p.radius,z=positions.getZ(i)/p.radius;
      const h=.0014*Math.sin(x*19+Math.sin(z*16)*1.7)*Math.cos(y*22+z*6)+.00075*Math.sin(z*53+x*37)*Math.cos(y*42);
      const f=1+h;
      positions.setXYZ(i,positions.getX(i)*f,positions.getY(i)*f,positions.getZ(i)*f);
    }
    positions.needsUpdate=true;g.computeBoundingSphere();
  }
  return g;
}

const HERO_NOISE=`
  varying vec3 vHeroDir;
  uniform float uHeroStrength;
  uniform float uHeroFine;
  uniform float uHeroMode;
  uniform float uHeroRadius;
  uniform sampler2D uHeroCloudMap;
  uniform float uHeroCloudPresent;
  uniform float uHeroCloudOffset;
  float heroHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
  float heroNoise(vec3 p){
    vec3 v=floor(p),t=fract(p);t=t*t*(3.0-2.0*t);
    return mix(mix(mix(heroHash(v),heroHash(v+vec3(1,0,0)),t.x),mix(heroHash(v+vec3(0,1,0)),heroHash(v+vec3(1,1,0)),t.x),t.y),
      mix(mix(heroHash(v+vec3(0,0,1)),heroHash(v+vec3(1,0,1)),t.x),mix(heroHash(v+vec3(0,1,1)),heroHash(v+vec3(1,1,1)),t.x),t.y),t.z);
  }
  float heroSurfaceHeight(vec3 d){
    float footprint=max(length(dFdx(d)),length(dFdy(d)));
    float wide=heroNoise(d*49.0)-0.5;
    float fine=heroNoise(d*147.0+13.2)-0.5;
    float micro=heroNoise(d*365.0+27.4)-0.5;
    float a=1.0-smoothstep(0.36,1.45,footprint*147.0);
    float b=1.0-smoothstep(0.27,1.15,footprint*365.0);
    float rock=wide*0.61+fine*0.29*a+micro*0.10*b*uHeroFine;
    // Gas detail is stretched in latitude to form anisotropic cloud wisps.
    vec3 flow=d*vec3(27.0,135.0,27.0);
    float adv=heroNoise(d*19.0)*3.2;
    float bands=heroNoise(flow+vec3(adv,adv*0.40,-adv))-.5;
    float haze=heroNoise(flow*2.4+17.0)-.5;
    float gas=bands*.76+haze*.24*a;
    return mix(rock,gas,step(1.5,uHeroMode));
  }
  vec3 heroPerturb(vec3 eyePosition,vec3 n,float h){
    vec3 dx=dFdx(eyePosition),dy=dFdy(eyePosition);
    vec3 r1=cross(dy,n),r2=cross(n,dx);
    float det=dot(dx,r1);
    vec3 gradient=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
    if(abs(det)<1e-10)return n;
    return normalize(abs(det)*n-gradient);
  }
`;

function makeHeroMat(base:THREE.MeshStandardMaterial,id:string,radius:number,quality:number,cloud=false){
  const hero=base.clone();
  hero.name=(base.name||'planet')+'-cinematic-hero-material';
  const mode=cloud?3:ROCKY.has(id)?0:id==='earth'?1:2;
  const uniforms:HeroMaterialUniforms={
    uHeroStrength:{value:quality},uHeroFine:{value:quality},uHeroMode:{value:mode},
    uHeroRadius:{value:radius},uHeroCloudMap:{value:null},uHeroCloudPresent:{value:0},uHeroCloudOffset:{value:0}
  };
  // An albedo-derived bump is a restrained photometric enhancement, not claimed
  // actual topography. Existing normal/elevation channels remain preferred.
  hero.bumpMap=base.bumpMap??(mode===0?base.map:null);
  hero.bumpScale=base.bumpMap?Math.min(base.bumpScale,radius*(mode===0?.035:.025)):radius*.0038;
  if(id==='earth'&&!cloud){hero.metalness=0.0;}
  hero.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vHeroDir;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHeroDir=normalize(position);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+HERO_NOISE);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 heroDirection=normalize(vHeroDir);
      float heroHeight=heroSurfaceHeight(heroDirection);
      float oceanBlue=(diffuseColor.b-diffuseColor.g)/max(.015,diffuseColor.b+diffuseColor.g);
      float earthSea=(uHeroMode>.5&&uHeroMode<1.5)?smoothstep(.025,.15,oceanBlue)*(1.0-smoothstep(.21,.58,diffuseColor.b)):0.0;
      float pigmentGain=mix(.34, .13,step(1.5,uHeroMode));
      diffuseColor.rgb*=1.0+heroHeight*pigmentGain*uHeroStrength*(1.0-earthSea*.75);
      #ifdef USE_MAP
        if(uHeroCloudPresent>.5){
          vec2 cloudUV=vMapUv;
          cloudUV.x=fract(cloudUV.x+uHeroCloudOffset);
          vec4 cloudTex=texture2D(uHeroCloudMap,cloudUV);
          float cloudShadow=cloudTex.a*dot(cloudTex.rgb,vec3(.33,.33,.34));
          diffuseColor.rgb*=1.0-cloudShadow*.19*uHeroStrength;
        }
      #endif
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float heroPhysicalHeight=heroHeight*uHeroRadius*mix(.0045,.00072,step(1.5,uHeroMode))*uHeroStrength;
      heroPhysicalHeight*=1.0-earthSea*.96;
      normal=heroPerturb(-vViewPosition,normal,heroPhysicalHeight);
    `);
  };
  hero.customProgramCacheKey=()=> 'spacetest-cinema-hero-microdetail-2';
  return {hero,uniforms};
}
function syncHeroMat(swap:MaterialSwap,id:string,radius:number,isCloud=false){
  const {base,hero}=swap;
  let changed=false;
  const keys=['map','normalMap','roughnessMap','metalnessMap','aoMap','alphaMap','emissiveMap'] as const;
  for(const key of keys) if(hero[key]!==base[key]){hero[key]=base[key];changed=true;}
  const bump=base.bumpMap??(ROCKY.has(id)&&!isCloud?base.map:null);
  if(hero.bumpMap!==bump){hero.bumpMap=bump;changed=true;}
  hero.opacity=base.opacity;hero.normalScale.copy(base.normalScale);
  hero.roughness=base.roughness;hero.color.copy(base.color);
  hero.metalness=id==='earth'&&!isCloud?0:base.metalness;
  hero.bumpScale=base.bumpMap?Math.min(base.bumpScale,radius*(ROCKY.has(id)?.035:.025)):radius*.0038;
  if(changed)hero.needsUpdate=true;
}

/** Relative ring surface density mirroring the existing ring atlas gaps. */
export function heroRingDensity(id:string,u:number):number {
  if(u<0||u>1)return 0;
  if(id==='saturn'){
    if(u<.06||u>.976||u>.935&&u<.952)return 0;
    if(u<.14)return .10;
    if(u<.345)return .35;
    if(u<=.692)return .96;
    if(u<.746)return .012; // Cassini division
    if(u<.935){
      if(u>=.843&&u<=.858||u>=.909&&u<=.916)return .018;
      return .79;
    }
    return .55; // narrow F ring
  }
  if(id==='uranus'){
    const bands=[[.14,.175],[.23,.265],[.33,.368],[.44,.485],[.55,.605],[.67,.725],[.78,.835],[.885,.965]];
    return bands.some(([a,b])=>u>=a&&u<=b)? .75:0;
  }
  if(id==='neptune')return [[.17,.24],[.41,.475],[.61,.68],[.83,.945]].some(([a,b])=>u>=a&&u<=b)?.36:0;
  return u>=.22&&u<=.88?.17:0; // faint Jovian dust
}
function upgradeRing(g:THREE.RingGeometry,software:boolean){
  const p=g.parameters;
  const next=new THREE.RingGeometry(p.innerRadius,p.outerRadius,software?384:768,software?10:18,p.thetaStart,p.thetaLength);
  const pos=next.attributes.position,uv=next.attributes.uv;
  for(let i=0;i<pos.count;i++)uv.setXY(i,(Math.hypot(pos.getX(i),pos.getY(i))-p.innerRadius)/(p.outerRadius-p.innerRadius),.5);
  return next;
}
const HERO_RING_FRAGMENT=`
  uniform sampler2D uRingTexture;
  uniform vec3 uSunPosition;
  uniform vec3 uPlanetCenter;
  uniform float uPlanetRadius;
  uniform float uRingOpacity;
  uniform vec3 uRingTint;
  uniform float uTime;
  uniform float uHeroRingQuality;
  varying vec2 vUv;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  float rHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float rNoise(vec2 p){
    vec2 i=floor(p), f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(rHash(i),rHash(i+vec2(1,0)),f.x),mix(rHash(i+vec2(0,1)),rHash(i+vec2(1,1)),f.x),f.y);
  }
  void main(){
    vec4 tex=texture2D(uRingTexture,vUv);
    if(tex.a<.015)discard;
    float az=atan(vLocalPos.y,vLocalPos.x),u=vUv.x;
    vec3 sunToPlanet=uPlanetCenter-uSunPosition,shadowDir=normalize(sunToPlanet);
    vec3 rel=vWorldPosition-uPlanetCenter;
    float proj=dot(rel,shadowDir),perp=length(rel-shadowDir*proj);
    float shadow=proj>0.0?smoothstep(uPlanetRadius*.967,uPlanetRadius*1.035,perp):1.0;
    float penumbra=proj>0.0?exp(-pow((perp-uPlanetRadius*1.002)/(uPlanetRadius*.037),2.0)):0.0;
    vec3 toSun=normalize(uSunPosition-vWorldPosition),toCam=normalize(cameraPosition-vWorldPosition);
    float ndl=abs(dot(normalize(vNormal),toSun)),phase=dot(toSun,toCam);
    float forward=pow(max(0.0,-phase),8.0)*.36;
    float backscatter=pow(max(0.0,phase),5.0)*.20;
    // Shepherd resonances and fine ringlets retain actual transparent gaps.
    // Anisotropic wake structure is filtered against the projected footprint.
    float lane=rNoise(vec2(u*760.0,0.5))-.5;
    float lanes=sin(u*138.0-az*2.0)+0.55*sin(u*359.0+az*4.0);
    float trail=rNoise(vec2(u*580.0,az*17.0+u*37.0))-.5;
    float grains=rNoise(vec2(u*1040.0,az*580.0))-.5;
    float laneVis=1.0-smoothstep(.32,1.45,fwidth(u)*760.0);
    float grainVis=1.0-smoothstep(.22,1.10,max(fwidth(u)*1040.0,fwidth(az)*580.0));
    float wake=1.0+uHeroRingQuality*(lanes*.060+lane*.24*laneVis+trail*.22*laneVis+grains*.42*grainVis);
    float sparkle=pow(max(0.0,grains*2.0+.62),9.0)*grainVis*.31;
    float glint=forward+backscatter+pow(max(0.0,cos(az*4.0+u*24.0-uTime*.10)),18.0)*.065;
    float opticalDepth=tex.a;
    float dense=(1.0-exp(-opticalDepth*3.0/max(.22,ndl+.20)));
    float light=max(.045,mix(.22,1.24,ndl)*shadow)+(glint+sparkle)*shadow*tex.a;
    float icy=smoothstep(.84,.96,uRingOpacity);
    float luma=dot(tex.rgb,vec3(.2126,.7152,.0722));
    vec3 iceTint=mix(uRingTint,vec3(1.,.985,.95),icy*.66);
    vec3 iceColor=mix(tex.rgb,vec3(luma)*vec3(1.04,1.,.96),icy*.35);
    vec3 color=iceColor*iceTint*mix(vec3(1.,.975,.93),vec3(.91,.98,1.04),smoothstep(.50,1.0,u));
    color*=light*wake;
    color+=vec3(1.,.66,.42)*penumbra*.14*tex.a;
    float opacity=clamp(tex.a*uRingOpacity*(.87+.13*dense)*wake,0.0,.98);
    gl_FragColor=vec4(color,opacity);
  }
`;

function seeded(seed:number){
  let n=seed|0;
  return ()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};
}
const ICE_VERTEX=`
  attribute float aSize;
  attribute float aSeed;
  attribute vec3 aIceColor;
  uniform float uHeroTime;
  uniform float uHeroQuality;
  uniform float uHeroPointScale;
  varying vec3 vIceColor;
  varying vec3 vIcePosition;
  varying float vSeed;
  varying float vAtten;
  void main(){
    vec3 local=position;
    // Gentle radial differential motion keeps glints physically attached to ice.
    float radius=length(local.xy);
    float phase=uHeroTime*.006/max(1.0,radius*.18);
    float c=cos(phase),s=sin(phase);
    local.xy=mat2(c,-s,s,c)*local.xy;
    vec4 wp=modelMatrix*vec4(local,1.0);
    vec4 mv=viewMatrix*wp;
    vIcePosition=wp.xyz;vIceColor=aIceColor;vSeed=aSeed;
    float depth=max(.10,-mv.z);
    float projected=aSize*uHeroPointScale/depth;
    gl_PointSize=clamp(projected,.50,3.1);
    vAtten=smoothstep(.20,1.05,projected)*uHeroQuality;
    gl_Position=projectionMatrix*mv;
  }
`;
const ICE_FRAGMENT=`
  uniform vec3 uHeroPlanetCenter;
  uniform vec3 uHeroSunPosition;
  uniform float uHeroRadius;
  uniform float uHeroTime;
  varying vec3 vIceColor;
  varying vec3 vIcePosition;
  varying float vSeed;
  varying float vAtten;
  void main(){
    vec2 p=gl_PointCoord*2.0-1.0;
    float d=dot(p,p);
    if(d>1.0)discard;
    vec3 l=normalize(uHeroSunPosition-vIcePosition),v=normalize(cameraPosition-vIcePosition);
    vec3 rel=vIcePosition-uHeroPlanetCenter;
    vec3 shadowDirection=normalize(uHeroPlanetCenter-uHeroSunPosition);
    float proj=dot(rel,shadowDirection);
    float perp=length(rel-proj*shadowDirection);
    float shadow=(proj>0.0)?smoothstep(uHeroRadius*.96,uHeroRadius*1.03,perp):1.0;
    float flare=pow(max(0.0,cos(vSeed*24.0+uHeroTime*.72)),15.0)*.22;
    float scatter=pow(max(0.0,dot(-l,v)),6.0)*.37+pow(max(0.0,dot(l,v)),5.0)*.20;
    float soft=pow(max(0.0,1.0-d),1.8);
    vec3 col=vIceColor*(.46+scatter+flare)*shadow;
    gl_FragColor=vec4(col,soft*vAtten*.53*shadow);
  }
`;
function createIceField(ring:THREE.Mesh,base:THREE.RingGeometry,id:string,radius:number,software:boolean){
  const count=software?2600:id==='saturn'?12800:6700;
  const position=new Float32Array(count*3),colors=new Float32Array(count*3),sizes=new Float32Array(count),seeds=new Float32Array(count);
  const p=base.parameters,random=seeded(7781+id.charCodeAt(0)*13);
  const warm=new THREE.Color(0xd5c3a4),cool=new THREE.Color(0xe5eff0),blue=new THREE.Color(0x7cbedf),color=new THREE.Color();
  for(let i=0;i<count;i++){
    let u=random();
    for(let attempt=0;attempt<35;attempt++){
      u=random();if(random()<=heroRingDensity(id,u))break;
    }
    // Never introduce artificial ice in empty atlas gaps after a rare failed draw.
    if(heroRingDensity(id,u)===0)u=id==='saturn'?.55:id==='uranus'?.90:id==='neptune'?.86:.62;
    const angle=random()*Math.PI*2,r=p.innerRadius+u*(p.outerRadius-p.innerRadius);
    position[i*3]=r*Math.cos(angle);position[i*3+1]=r*Math.sin(angle);
    position[i*3+2]=(random()-.5)*radius*.006;
    color.copy(warm).lerp(cool,.25+.70*u);
    if(id!=='saturn'&&id!=='jupiter')color.lerp(blue,.56);
    color.multiplyScalar(.68+random()*.42).toArray(colors,i*3);
    sizes[i]=radius*(.00085+Math.pow(random(),3)*.0067);
    seeds[i]=random();
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
  geometry.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));
  geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
  geometry.setAttribute('aIceColor',new THREE.BufferAttribute(colors,3));
  geometry.computeBoundingSphere();
  const material=new THREE.ShaderMaterial({
    uniforms:{uHeroPlanetCenter:{value:new THREE.Vector3()},uHeroSunPosition:{value:new THREE.Vector3()},uHeroRadius:{value:radius},
      uHeroTime:{value:0},uHeroQuality:{value:1},uHeroPointScale:{value:720}},
    vertexShader:ICE_VERTEX,fragmentShader:ICE_FRAGMENT,transparent:true,depthWrite:false,depthTest:true,
    blending:THREE.AdditiveBlending,toneMapped:false
  });
  const pts=new THREE.Points(geometry,material);pts.name='cinematic-ring-ice-grains';pts.visible=false;pts.renderOrder=ring.renderOrder+1;
  ring.add(pts);return {pts,geometry,material,count};
}

function createLimb(id:string,radius:number,base:THREE.Mesh,software:boolean){
  const preset=ATMOSPHERES[id];if(!preset)return null;
  const geometry=new THREE.SphereGeometry(radius*preset.scale,software?72:120,software?52:96);
  const material=new THREE.ShaderMaterial({
    uniforms:{uLimbColor:{value:new THREE.Color(preset.color)},uWarm:{value:new THREE.Color(preset.warm)},
      uStrength:{value:preset.strength}},
    vertexShader:`
      varying vec3 vHeroWorld;
      varying vec3 vHeroNormal;
      void main(){
        vec4 wp=modelMatrix*vec4(position,1.0);
        vHeroWorld=wp.xyz;
        vHeroNormal=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:`
      uniform vec3 uLimbColor;uniform vec3 uWarm;uniform float uStrength;
      varying vec3 vHeroWorld;varying vec3 vHeroNormal;
      void main(){
        vec3 n=normalize(vHeroNormal);
        vec3 view=normalize(cameraPosition-vHeroWorld);
        vec3 light=normalize(-vHeroWorld);
        float ndl=dot(n,light);
        float limb=pow(1.0-abs(dot(n,view)),6.4);
        float sunSide=smoothstep(-.2,.24,ndl);
        float tangent=pow(1.0-clamp(abs(ndl)*2.3,0.0,1.0),3.0);
        vec3 color=mix(uLimbColor,uWarm,tangent*.63);
        gl_FragColor=vec4(color,limb*(.17+.57*sunSide+.18*tangent)*uStrength);
      }`,side:THREE.BackSide,transparent:true,depthWrite:false,depthTest:true,
    blending:THREE.AdditiveBlending,toneMapped:false
  });
  const mesh=new THREE.Mesh(geometry,material);mesh.name='cinematic-grazing-limb-scattering';mesh.visible=false;
  base.add(mesh);return mesh;
}

/**
 * A tiny LRU of only two previously used hero assets avoids reallocations on
 * alternating cinematic shots without keeping upgraded geometry on every planet.
 */
export function createCinematicHeroDetail(planets:Map<string,HeroPlanetRuntime>,options:CinematicHeroOptions={}):CinematicHeroHandle{
  const software=options.softwareGl===true;
  const entries=new Map<string,Entry>();
  let tick=0,active:Entry|null=null,disposed=false;
  const store=<T extends Disposable>(entry:Entry,resource:T)=>{entry.resources.push(resource);return resource;};

  function create(id:string,body:HeroPlanetRuntime,quality:number):Entry{
    const radius=body.data.radius;
    const entry:Entry={id,radius,body,resources:[],geometries:[],mat:null,cloudMat:null,cloud:null,limb:null,ring:null,active:false,lastUsed:tick};
    const spin=body.spinMesh??(body.mesh instanceof THREE.Mesh?body.mesh:body.mesh.getObjectByName('surface-'+id) as THREE.Mesh|undefined);
    function addSphere(mesh:THREE.Mesh,seg:number,rocky=false){
      if(!(mesh.geometry instanceof THREE.SphereGeometry))return;
      const base=mesh.geometry,hero=store(entry,upgradeSphere(base,seg,rocky));
      entry.geometries.push({mesh,base,hero});
    }
    if(spin){
      const segments=heroSphereSegments(id,software);
      addSphere(spin,segments,ROCKY.has(id));
      if(spin.material instanceof THREE.MeshStandardMaterial){
        const {hero,uniforms}=makeHeroMat(spin.material,id,radius,quality);
        store(entry,hero);
        entry.mat={mesh:spin,base:spin.material,hero,uniforms};
      }
      // Only atmospheric layers on this target. Moon/probes and other child
      // objects are never traversed into competing body LOD.
      for(const name of [...LAYER_IDS,id+'-atmosphere',id+'-jetstream']){
        const layer=body.mesh.getObjectByName(name);
        if(layer instanceof THREE.Mesh && !entry.geometries.some(s=>s.mesh===layer)){
          // Earth/Moon are separate runtime targets even though they share an orbit anchor.
          if(id!=='earth'&&name.startsWith('earth-'))continue;
          if(id!=='sun'&&name.startsWith('sun-'))continue;
          if(id!=='venus'&&name==='venus-super-clouds')continue;
          addSphere(layer,software?Math.min(segments,100):Math.min(segments,144));
          if(name==='earth-clouds'&&layer.material instanceof THREE.MeshStandardMaterial){
            const {hero,uniforms}=makeHeroMat(layer.material,id,radius,quality,true);
            store(entry,hero);
            entry.cloudMat={mesh:layer,base:layer.material,hero,uniforms};
            entry.cloud=layer;
          }
        }
      }
      const limb=createLimb(id,radius,spin,software);
      if(limb){entry.limb=limb;store(entry,limb.geometry);store(entry,limb.material);}
    }
    const ring=body.mesh.getObjectByName(id+'-ring');
    if(ring instanceof THREE.Mesh && ring.material instanceof THREE.ShaderMaterial && ring.geometry instanceof THREE.RingGeometry){
      const base=ring.geometry,hero=store(entry,upgradeRing(base,software));
      entry.geometries.push({mesh:ring,base,hero});
      const field=createIceField(ring,base,id,radius,software);
      store(entry,field.geometry);store(entry,field.material);
      const dust=body.mesh.getObjectByName(id+'-ring-dust')??null;
      entry.ring={mesh:ring,material:ring.material,baseShader:ring.material.fragmentShader,originalQuality:ring.material.uniforms.uHeroRingQuality,
        dust,dustWasVisible:!!dust?.visible,points:field.pts,pointsMaterial:field.material,pointsCount:field.count};
    }
    return entry;
  }
  function restore(entry:Entry){
    if(!entry.active)return;
    for(const s of entry.geometries){if(s.mesh.geometry===s.hero)s.mesh.geometry=s.base;}
    for(const swap of [entry.mat,entry.cloudMat])if(swap&&swap.mesh.material===swap.hero)swap.mesh.material=swap.base;
    if(entry.limb)entry.limb.visible=false;
    const ring=entry.ring;
    if(ring){
      // Restore the original shader and uniforms exactly; App's ongoing
      // rotation, shadows and UI visibility remain owned by the base scene.
      ring.material.fragmentShader=ring.baseShader;
      if(ring.originalQuality)ring.material.uniforms.uHeroRingQuality=ring.originalQuality;
      else delete ring.material.uniforms.uHeroRingQuality;
      ring.material.needsUpdate=true;
      if(ring.dust)ring.dust.visible=ring.dustWasVisible;
      ring.points.visible=false;
    }
    entry.active=false;
  }
  function evict(entry:Entry){
    restore(entry);
    entry.limb?.removeFromParent();
    entry.ring?.points.removeFromParent();
    entry.resources.forEach(r=>r.dispose());entries.delete(entry.id);
  }
  function apply(entry:Entry,quality:number){
    for(const swap of entry.geometries)swap.mesh.geometry=swap.hero;
    if(entry.mat){syncHeroMat(entry.mat,entry.id,entry.radius);entry.mat.mesh.material=entry.mat.hero;}
    if(entry.cloudMat){syncHeroMat(entry.cloudMat,entry.id,entry.radius,true);entry.cloudMat.mesh.material=entry.cloudMat.hero;}
    if(entry.limb)entry.limb.visible=true;
    const ring=entry.ring;
    if(ring){
      ring.baseShader=ring.material.fragmentShader;
      ring.originalQuality=ring.material.uniforms.uHeroRingQuality;
      ring.material.uniforms.uHeroRingQuality={value:quality};
      ring.material.fragmentShader=HERO_RING_FRAGMENT;
      ring.material.needsUpdate=true;
      if(ring.dust)ring.dustWasVisible=ring.dust.visible;
      if(ring.dust)ring.dust.visible=false;
      ring.points.visible=true;
    }
    entry.active=true;
  }
  function reset(){
    if(active){restore(active);active=null;}
  }
  return {
    update(id,enabled,quality,distance,time=0){
      if(disposed)return;
      const body=id?planets.get(id):undefined;
      if(!id||!enabled||!body||!shouldUseCinematicHero(body.data.radius,distance)){reset();return;}
      const q=clamp(quality),detail=Math.max(.30,q)*(software?.76:1);
      tick++;
      if(active?.id!==id){
        reset();
        // Existing geometry/material references remain valid across repeated shots.
        let entry=entries.get(id);
        if(!entry){
          entry=create(id,body,detail);entries.set(id,entry);
          if(entries.size>2){
            let oldest:Entry|null=null;
            for(const e of entries.values())if(e!==entry&&(!oldest||e.lastUsed<oldest.lastUsed))oldest=e;
            if(oldest)evict(oldest);
          }
        }
        active=entry;apply(entry,detail);
      }
      const e=active!;
      e.lastUsed=tick;
      if(e.mat){
        syncHeroMat(e.mat,e.id,e.radius);
        const uniforms=e.mat.uniforms;
        uniforms.uHeroStrength.value=detail;
        uniforms.uHeroFine.value=software?detail*.42:detail;
        if(e.cloud&&e.cloudMat){
          uniforms.uHeroCloudMap.value=e.cloudMat.base.map;
          uniforms.uHeroCloudPresent.value=e.cloudMat.base.map?1:0;
          uniforms.uHeroCloudOffset.value=(e.cloud.rotation.y-e.mat.mesh.rotation.y)/(Math.PI*2);
        }
      }
      if(e.cloudMat){syncHeroMat(e.cloudMat,e.id,e.radius,true);e.cloudMat.uniforms.uHeroStrength.value=detail*.9;e.cloudMat.uniforms.uHeroFine.value=software?.26:detail;}
      if(e.limb){
        const material=e.limb.material as THREE.ShaderMaterial;
        material.uniforms.uStrength.value=(ATMOSPHERES[e.id]?.strength??0)*detail;
      }
      if(e.ring){
        const ring=e.ring,uniforms=ring.material.uniforms,pu=ring.pointsMaterial.uniforms;
        uniforms.uHeroRingQuality.value=detail;
        if(uniforms.uPlanetCenter)pu.uHeroPlanetCenter.value.copy(uniforms.uPlanetCenter.value);
        if(uniforms.uSunPosition)pu.uHeroSunPosition.value.copy(uniforms.uSunPosition.value);
        pu.uHeroTime.value=time;
        pu.uHeroQuality.value=detail;
        pu.uHeroPointScale.value=software?550:790;
        ring.points.geometry.setDrawRange(0,Math.max(1,Math.round(ring.pointsCount*clamp(detail+.24))));
      }
    },
    reset,
    dispose(){
      if(disposed)return;
      reset();
      for(const entry of entries.values())evict(entry);
      entries.clear();disposed=true;
    }
  };
}
