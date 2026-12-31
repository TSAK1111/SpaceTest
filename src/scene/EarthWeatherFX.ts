/** View-independent rain volume. Drops remain in world cells when walking;
 * their horizontal velocity follows the same wind as the atmospheric clouds.
 * One batched line draw, no per-drop meshes/CPU updates. */
import * as THREE from 'three';
import type {EarthWeatherState} from './earthWeather';
import {EARTH_HABITAT_X,EARTH_HABITAT_Z,earthTerrainHeight} from './earthTerrain';
import type {EarthSkyQuality} from './EarthAtmosphereFX';
export interface EarthWeatherFrame {
 time:number;dt:number;walkX:number;walkZ:number;observerHeight:number;
 weather:EarthWeatherState;reducedMotion?:boolean;sheltered?:boolean;quality?:EarthSkyQuality;
}
export interface EarthWeatherFXHandle {
 group:THREE.Group;rain:THREE.LineSegments<THREE.BufferGeometry,THREE.ShaderMaterial>;
 splashes:THREE.Points<THREE.BufferGeometry,THREE.ShaderMaterial>;
 update(frame:EarthWeatherFrame):void;dispose():void;
}
export const EARTH_RAIN_ROOF={x:EARTH_HABITAT_X,z:EARTH_HABITAT_Z,halfX:4.75,halfZ:3.3};
export function isEarthRainSheltered(x:number,z:number){
 return Math.abs(x-EARTH_RAIN_ROOF.x)<EARTH_RAIN_ROOF.halfX&&Math.abs(z-EARTH_RAIN_ROOF.z)<EARTH_RAIN_ROOF.halfZ;
}
function random(seed:number){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
export function buildEarthRainGeometry(count:number){
 if(!Number.isInteger(count)||count<1||count>16000)throw new RangeError('rain count');
 const rng=random(0x82451a2b),positions=new Float32Array(count*6),profiles=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  const x=rng(),y=rng(),z=rng(),size=rng();
  for(let j=0;j<2;j++){const p=(i*2+j)*3;positions[p]=x;positions[p+1]=y;positions[p+2]=z;profiles[(i*2+j)*2]=j;profiles[(i*2+j)*2+1]=size;}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('aDrop',new THREE.BufferAttribute(profiles,2));geo.setDrawRange(0,count*2);return geo;
}
const rainVertex=`
attribute vec2 aDrop;
uniform vec2 uObserver;
uniform vec2 uWind;
uniform vec2 uDrift;
uniform vec2 uRoofCenter;
uniform float uRoofHeight;
uniform float uHeight;
uniform float uFall;
uniform float uRain;
uniform float uSheltered;
uniform float uReduced;
varying float vAlpha;
varying float vEdge;
void main(){
 // Horizontal repeats are relative to the world, not to the point of view.
 // 24m nearby precipitation shell; smooth falloff masks the periodic boundary.
 float span=32.;
 vec2 worldOffset=mod(position.xz*span+uDrift-uObserver+span*.5,span)-span*.5;
 float speed=mix(7.,12.,aDrop.y);
 float y=mod(position.y*23.-uFall*speed-uHeight+10.,23.)+uHeight-10.;
 vec3 p=vec3(worldOffset.x,y,worldOffset.y);
 float eddy=sin(position.x*19.+position.z*13.+uFall*.73)*.13*uRain;
 p.xz+=uWind*eddy;
 float streakLength=mix(.25,.76,aDrop.y)*(1.-uReduced*.40);
 p+=vec3(uWind.x/speed,-1.,uWind.y/speed)*streakLength*aDrop.x;
 float distanceToEye=length(p-vec3(0.,uHeight,0.));
 float fade=smoothstep(.30,.85,distanceToEye)*(1.-smoothstep(10.,16.,distanceToEye));
 vec2 world=p.xz+uObserver;
 vec2 roof=abs(world-uRoofCenter);
 float cabin=step(roof.x,4.75)*step(roof.y,3.3)*step(p.y,uRoofHeight);
 // If the viewer is inside, no drop may appear in their immediate interior.
 float inside=uSheltered*(1.-smoothstep(2.0,3.1,distanceToEye));
 vAlpha=fade*(1.-cabin)*(1.-inside)*smoothstep(1.-uRain-.20,1.-uRain+.04,aDrop.y);
 vEdge=aDrop.x;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const rainFragment=`
uniform float uRain;uniform float uLightning;varying float vAlpha;varying float vEdge;
void main(){
 float a=vAlpha*mix(.20,.77,uRain)*mix(.48,1.,vEdge);
 if(a<.008)discard;
 gl_FragColor=vec4(mix(vec3(.72,.83,.91),vec3(.94,.97,1.),uLightning*.68),a);
}`;
export function createEarthWeatherFX(parent:THREE.Group,options:{quality?:EarthSkyQuality}={}):EarthWeatherFXHandle{
 const quality=options.quality??'high',count=quality==='low'?2800:6500;
 const group=new THREE.Group();group.name='earth-weather-precipitation';parent.add(group);
 const geometry=buildEarthRainGeometry(count);
 const material=new THREE.ShaderMaterial({uniforms:{
  uObserver:{value:new THREE.Vector2()},uWind:{value:new THREE.Vector2()},uDrift:{value:new THREE.Vector2()},
  uRoofCenter:{value:new THREE.Vector2(EARTH_RAIN_ROOF.x,EARTH_RAIN_ROOF.z)},
  uRoofHeight:{value:earthTerrainHeight(EARTH_RAIN_ROOF.x,EARTH_RAIN_ROOF.z)+5.2},
  uHeight:{value:20},uFall:{value:0},uRain:{value:0},uLightning:{value:0},uSheltered:{value:0},uReduced:{value:0}
 },vertexShader:rainVertex,fragmentShader:rainFragment,transparent:true,depthTest:true,depthWrite:false,fog:false,toneMapped:false});
 const rain=new THREE.LineSegments(geometry,material);rain.name='world-pinned-rain-streaks';rain.frustumCulled=false;rain.renderOrder=10;group.add(rain);
 // Sparse ground-contact droplets: world anchored in 4m snapped cells.
 // The terrain is sampled only on a cell crossing, never per drop/frame;
 // one small point draw adds rain impact detail without new meshes.
 const splashCount=quality==='low'?36:96, splashGeometry=new THREE.BufferGeometry();
 const splashPositions=new Float32Array(splashCount*3),splashPhase=new Float32Array(splashCount);
 const splashRng=random(0x28b3e91);
 for(let i=0;i<splashCount;i++)splashPhase[i]=splashRng();
 splashGeometry.setAttribute('position',new THREE.BufferAttribute(splashPositions,3).setUsage(THREE.DynamicDrawUsage));
 splashGeometry.setAttribute('aPhase',new THREE.BufferAttribute(splashPhase,1));
 const splashMaterial=new THREE.ShaderMaterial({
   uniforms:{uTime:{value:0},uRain:{value:0},uEye:{value:new THREE.Vector3()},uLightning:{value:0}},
   vertexShader:`
    attribute float aPhase;uniform float uTime;uniform float uRain;uniform vec3 uEye;
    varying float vLife;varying float vOpacity;
    void main(){
      float cycle=fract(uTime*(1.1+aPhase*.8)+aPhase*11.);
      vLife=cycle/.36;
      vec3 p=position; p.y+=.023+sin(min(1.,vLife)*3.14159)*.075;
      float dist=length(p-uEye);
      vOpacity=(1.-smoothstep(12.,22.,dist))*smoothstep(.7,2.,dist)*uRain;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((2.2+5.5*vLife)*9./max(4.,-mv.z),1.,10.);
    }`,
   fragmentShader:`
    uniform float uLightning;varying float vLife;varying float vOpacity;
    void main(){
      if(vLife>1.)discard;
      vec2 q=gl_PointCoord-.5;
      float r=length(q);
      float ring=exp(-pow((r-.35)/.09,2.));
      float crown=exp(-pow(q.x/.15,2.)-pow((q.y+.12)/.23,2.))*.45;
      float alpha=(ring+crown)*vOpacity*(1.-vLife)*.64;
      gl_FragColor=vec4(mix(vec3(.70,.84,.88),vec3(.97),uLightning),alpha);
    }`,
   transparent:true,depthWrite:false,depthTest:true,toneMapped:false,fog:false
 });
 const splashes=new THREE.Points(splashGeometry,splashMaterial);splashes.name='rain-impact-microdroplets';splashes.renderOrder=9.8;splashes.frustumCulled=false;splashes.visible=false;group.add(splashes);
 let splashCellX=Infinity,splashCellZ=Infinity;
 const rebuildSplashes=(x:number,z:number)=>{
   const seed=(Math.imul(x,73856093)^Math.imul(z,19349663)^0x385d2)>>>0;
   const rng=random(seed||1);
   for(let i=0;i<splashCount;i++){
     const wx=x+(rng()-.5)*36,wz=z+(rng()-.5)*36,j=i*3;
     splashPositions[j]=wx-x;splashPositions[j+1]=isEarthRainSheltered(wx,wz)?-900:earthTerrainHeight(wx,wz)+.045;splashPositions[j+2]=wz-z;
   }
   splashGeometry.attributes.position.needsUpdate=true;
 };

 // A distant single branch visible only at the crest of the soft thunder
 // illumination. No global screen flashes or repeated flickering.
 const boltGeometry=new THREE.BufferGeometry();
 const coords:number[]=[];const rng=random(0x65ac23);
 let x=0,y=165,z=0;
 for(let i=0;i<11;i++){
  const nx=x+(rng()-.5)*22,ny=y-13-rng()*4,nz=z+(rng()-.5)*10;
  coords.push(x,y,z,nx,ny,nz);
  if(i===3||i===6)coords.push(nx,ny,nz,nx+(rng()-.5)*36,ny-27,nz+8);
  x=nx;y=ny;z=nz;
 }
 boltGeometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
 const boltMat=new THREE.LineBasicMaterial({color:0xd7e8ff,transparent:true,opacity:0,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false});
 const bolt=new THREE.LineSegments(boltGeometry,boltMat);bolt.name='distant-thunder-channel';bolt.renderOrder=3;group.add(bolt);bolt.visible=false;
 let driftX=0,driftZ=0,fall=0,disposed=false;
 return {group,rain,splashes,update(frame){
  if(disposed)return;
  const w=frame.weather,u=material.uniforms;
  const dt=frame.reducedMotion?0:Math.max(0,Math.min(.1,frame.dt));
  driftX=(driftX+w.windX*dt)%32;driftZ=(driftZ+w.windZ*dt)%32;fall+=dt;
  u.uObserver.value.set(frame.walkX,frame.walkZ);u.uWind.value.set(w.windX,w.windZ);u.uDrift.value.set(driftX,driftZ);
  u.uHeight.value=frame.observerHeight;u.uFall.value=fall;u.uRain.value=w.rain;
  u.uLightning.value=frame.reducedMotion?0:w.lightning;u.uSheltered.value=frame.sheltered||isEarthRainSheltered(frame.walkX,frame.walkZ)?1:0;
  u.uReduced.value=frame.reducedMotion?1:0;
  const budget=frame.quality==='low'?2800:frame.quality==='medium'?4200:count;
  geometry.setDrawRange(0,Math.min(count,budget)*2);
  rain.visible=w.rain>.015;
  splashes.visible=w.rain>.15&&!frame.reducedMotion;
  if(splashes.visible){
    const cx=Math.round(frame.walkX/4)*4,cz=Math.round(frame.walkZ/4)*4;
    if(cx!==splashCellX||cz!==splashCellZ){splashCellX=cx;splashCellZ=cz;rebuildSplashes(cx,cz);}
    splashes.position.set(cx-frame.walkX,0,cz-frame.walkZ);
    const su=splashMaterial.uniforms;su.uTime.value=fall;su.uRain.value=w.rain;su.uLightning.value=u.uLightning.value;
    su.uEye.value.set(frame.walkX-cx,frame.observerHeight,frame.walkZ-cz);
    splashGeometry.setDrawRange(0,Math.min(splashCount,frame.quality==='low'?36:frame.quality==='medium'?64:splashCount));
  }
  bolt.visible=!frame.reducedMotion&&w.lightning>.16;
  boltMat.opacity=Math.max(0,(w.lightning-.16)*.70);
  bolt.position.set(180-frame.walkX,35,-410-frame.walkZ);
 },dispose(){
  if(disposed)return;disposed=true;group.removeFromParent();geometry.dispose();material.dispose();splashGeometry.dispose();splashMaterial.dispose();boltGeometry.dispose();boltMat.dispose();group.clear();
 }};
}
