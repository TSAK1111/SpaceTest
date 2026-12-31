/** Target-relative orbital framing for exploration, independent from the
 * cinematographic director and the local first-person terrain camera. */
import * as THREE from 'three';
import { getBodySafeCameraRadius,getPlanetCameraProfile } from '../utils/astronomy';

export type OrbitalShot='DEFAULT'|'LOW_ORBIT'|'SURFACE_SKY'|'LOOK_AT_SUN'|'STRATOSPHERE'|'EARTHRISE'|'PALE_BLUE_DOT'|'CHASE'|'POLE'|'RINGS'|'DRONE'|'ECLIPSE'|'TOP'|'SIDE'|'TOUR';
export interface MonumentalContext {
  id:string;center:THREE.Vector3;aspect:number;sun?:THREE.Vector3;axis?:THREE.Vector3;moon?:THREE.Vector3;
  time?:number;progress?:number;side?:1|-1;distance?:'close'|'medium'|'wide';
  hemisphere?:'north'|'south';eclipseOffset?:-1|0|1;reducedMotion?:boolean;
}
export interface MonumentalPose {position:THREE.Vector3;target:THREE.Vector3;up:THREE.Vector3;fov:number;near:number}
const clamp=THREE.MathUtils.clamp,mix=THREE.MathUtils.lerp,rad=THREE.MathUtils.degToRad;
const worldUp=new THREE.Vector3(0,1,0);
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const ringed=new Set(['saturn','uranus','neptune','jupiter']);
const iconicRings=new Set(['saturn','uranus','neptune']);
const finite=(n:number,fallback:number)=>Number.isFinite(n)?n:fallback;
export function sphereFramingDistance(radius:number,fov:number,aspect:number,fill=.90):number{
  const tanHalf=Math.tan(rad(clamp(finite(fov,44),10,100)*.5))*Math.min(1,clamp(finite(aspect,1),.25,5));
  return Math.max(.001,radius)/Math.sin(Math.atan(tanHalf*clamp(fill,.35,.98)));
}
export function framingRadius(id:string):number{
  const p=getPlanetCameraProfile(id);
  return iconicRings.has(id)?p.outerExtent:id==='sun'?p.visualRadius*1.18:p.visualRadius*1.04;
}
export function monumentalNearPlane(id:string,clearance?:number):number{
  const r=getPlanetCameraProfile(id).visualRadius;
  return clamp(Math.min(r*.065,Math.max(.028,(clearance??r)*.16)),.025,.5);
}
function projected(vect:THREE.Vector3,axis:THREE.Vector3){
  const d=vect.clone().addScaledVector(axis,-vect.dot(axis));
  if(d.lengthSq()<1e-8){d.set(1,0,0).addScaledVector(axis,-axis.x);if(d.lengthSq()<1e-8)d.set(0,0,1).addScaledVector(axis,-axis.z);}
  return d.normalize();
}
function spherical(radial:THREE.Vector3,side:THREE.Vector3,axis:THREE.Vector3,az:number,elev:number){
  return radial.clone().multiplyScalar(Math.cos(az)*Math.cos(elev)).addScaledVector(side,Math.sin(az)*Math.cos(elev)).addScaledVector(axis,Math.sin(elev)).normalize();
}
function aimDirection(from:THREE.Vector3,direction:THREE.Vector3,length:number,out:THREE.Vector3){return out.copy(from).addScaledVector(direction,length);}
function limbTarget(pos:THREE.Vector3,center:THREE.Vector3,r:number,fov:number,skyBias:number,out:THREE.Vector3){
  const toCenter=center.clone().sub(pos).normalize();
  const up=projected(worldUp,toCenter);
  const angularRadius=Math.asin(clamp(r/pos.distanceTo(center),0,.995));
  // Tangent on the actual sphere is the horizon; aim a little above or below
  // it without moving the planetary center/using a fake flat horizon.
  const angle=angularRadius+rad(fov)*skyBias;
  const ray=toCenter.multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle)).normalize();
  return aimDirection(pos,ray,pos.distanceTo(center),out);
}
function regularPose(ctx:MonumentalContext,out?:MonumentalPose):MonumentalPose{
  const pose=out??{position:v(),target:v(),up:v(0,1,0),fov:44,near:.1};
  pose.target.copy(ctx.center);pose.up.copy(worldUp);return pose;
}
export function sampleMonumentalPose(style:OrbitalShot,ctx:MonumentalContext,out?:MonumentalPose):MonumentalPose{
  const pose=regularPose(ctx,out),p=getPlanetCameraProfile(ctx.id),r=p.visualRadius;
  const safe=getBodySafeCameraRadius(ctx.id),extent=p.outerExtent;
  const sun=ctx.sun??v(),sunward=sun.clone().sub(ctx.center);
  if(sunward.lengthSq()<1e-8)sunward.set(.707,0,.707);
  sunward.normalize();
  const radial=projected(sunward,worldUp),side=v().crossVectors(worldUp,radial).normalize();
  const axis=ctx.axis?.clone().normalize()??worldUp.clone();
  const equator=projected(sunward,axis),equatorSide=v().crossVectors(axis,equator).normalize();
  const t=ctx.reducedMotion?0:finite(ctx.time??0,0),u=clamp(ctx.progress??0,0,1);
  const aspect=clamp(finite(ctx.aspect,1),.25,5);
  let fov=44,dist=sphereFramingDistance(framingRadius(ctx.id),44,aspect,.90);
  let dir=spherical(radial,side,worldUp,rad(p.focusAzimuthDeg),Math.asin(clamp(p.focusElevationRatio,0,.8)));
  switch(style){
    case 'LOW_ORBIT':
    case 'STRATOSPHERE':
    case 'SURFACE_SKY': {
      fov=style==='SURFACE_SKY'?58:style==='STRATOSPHERE'?53:49;
      dist=Math.max(safe*1.07,r*(style==='STRATOSPHERE'?1.27:style==='SURFACE_SKY'?1.30:1.46));
      dir=spherical(radial,side,worldUp,style==='STRATOSPHERE'?.73:style==='SURFACE_SKY'?.93:1.14,.12);
      pose.position.copy(ctx.center).addScaledVector(dir,dist);
      limbTarget(pose.position,ctx.center,r,fov,style==='SURFACE_SKY'?.22:style==='STRATOSPHERE'?-.04:-.06,pose.target);
      break;
    }
    case 'LOOK_AT_SUN':
    case 'ECLIPSE': {
      fov=style==='LOOK_AT_SUN'?Math.max(p.lookAtSunFov,34):44;
      if(ctx.id==='sun'){
        dist=Math.max(safe*1.13,sphereFramingDistance(r*1.20,fov,aspect,.92));
        dir=spherical(radial,side,worldUp,.56+t*.06,.14);
        pose.position.copy(ctx.center).addScaledVector(dir,dist);
      }else{
        dist=Math.max(safe*1.15,r*1.82);
        const away=sunward.clone().negate(),lateral=v().crossVectors(worldUp,away).normalize();
        const peek=style==='LOOK_AT_SUN'?1.15:(ctx.eclipseOffset??0)*1.11;
        pose.position.copy(ctx.center).addScaledVector(away,dist).addScaledVector(lateral,r*peek).addScaledVector(worldUp,r*(style==='LOOK_AT_SUN'?.23:.035));
        const toPlanet=ctx.center.clone().sub(pose.position).normalize(),toSun=sun.clone().sub(pose.position).normalize();
        const aim=toPlanet.multiplyScalar(style==='LOOK_AT_SUN'?.54:.74).addScaledVector(toSun,style==='LOOK_AT_SUN'?.46:.26).normalize();
        aimDirection(pose.position,aim,dist,pose.target);
      }
      break;
    }
    case 'EARTHRISE': {
      fov=57;
      if(ctx.moon){
        const away=ctx.moon.clone().sub(ctx.center).normalize(),up=projected(worldUp,away);
        pose.position.copy(ctx.moon).addScaledVector(away,1.02).addScaledVector(up,.83);
        const toEarth=ctx.center.clone().sub(pose.position).normalize(),down=projected(up,toEarth).negate();
        aimDirection(pose.position,toEarth.addScaledVector(down,.12).normalize(),Math.max(3,ctx.center.distanceTo(pose.position)),pose.target);
        pose.up.copy(up);
        pose.fov=fov;pose.near=.035;return pose;
      }
      pose.position.copy(ctx.center).addScaledVector(dir,dist);
      break;
    }
    case 'PALE_BLUE_DOT':
      fov=42;dist=Math.max(165,r*30);dir=spherical(radial,side,worldUp,1.1,.24);
      pose.position.copy(ctx.center).addScaledVector(dir,dist);break;
    case 'CHASE': {
      const close=ctx.distance==='close',wide=ctx.distance==='wide';
      fov=close?48:wide?45:43;
      const sideSign=ctx.side??1;
      dist=Math.max(safe*1.12,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,close?.96:wide?.57:.82));
      if(close&&iconicRings.has(ctx.id))dist=Math.max(safe*1.2,dist*.84);
      dir=spherical(radial,side,worldUp,(.85+Math.sin(t*.18)*.12)*sideSign,mix(.11,.24,wide?1:.25)+Math.sin(t*.28)*.055);
      pose.position.copy(ctx.center).addScaledVector(dir,dist);
      pose.target.addScaledVector(side,r*.14*sideSign).addScaledVector(worldUp,r*.04);
      pose.up.applyAxisAngle(pose.target.clone().sub(pose.position).normalize(),.036*sideSign);
      break;
    }
    case 'POLE':
    case 'TOP': {
      fov=style==='TOP'?46:48;
      const hemi=style==='TOP'?1:ctx.hemisphere==='south'?-1:1;
      dist=Math.max(safe*1.1,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,style==='TOP'?.87:.94));
      const ang=style==='TOP'?.25:t*.15+.42;
      dir=spherical(equator,equatorSide,axis,ang,hemi*(style==='TOP'?1.46:1.11));
      pose.position.copy(ctx.center).addScaledVector(dir,dist);
      pose.up.copy(projected(equator,dir));
      if(style==='POLE')pose.target.addScaledVector(axis,hemi*r*.13);
      break;
    }
    case 'SIDE':
      fov=46;dist=Math.max(safe*1.1,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,.88));
      dir=spherical(equator,equatorSide,axis,1.52,.065);
      pose.position.copy(ctx.center).addScaledVector(dir,dist);pose.up.copy(axis);break;
    case 'RINGS': {
      fov=52;
      if(ringed.has(ctx.id)){
        const rOut=Math.max(safe*1.1,extent*.82);
        pose.position.copy(ctx.center).addScaledVector(equator,Math.cos(t*.15+.7)*rOut).addScaledVector(equatorSide,Math.sin(t*.15+.7)*rOut).addScaledVector(axis,r*(.37+.07*Math.sin(t*.3)));
        pose.target.addScaledVector(equatorSide,r*.19).addScaledVector(axis,r*.08);
        pose.up.copy(axis);
      }else{
        dist=Math.max(safe*1.1,r*1.57);
        dir=spherical(equator,equatorSide,axis,t*.15+.7,.14);
        pose.position.copy(ctx.center).addScaledVector(dir,dist);limbTarget(pose.position,ctx.center,r,fov,-.08,pose.target);pose.up.copy(axis);
      }
      break;
    }
    case 'DRONE':
      fov=45;dist=Math.max(safe*1.10,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,.88)*(1+Math.sin(t*.24)*.18));
      dir=spherical(radial,side,worldUp,t*.17+.72,.24+Math.sin(t*.29)*.29);
      pose.position.copy(ctx.center).addScaledVector(dir,dist);
      pose.target.addScaledVector(side,r*Math.sin(t*.17)*.12);
      pose.up.applyAxisAngle(pose.target.clone().sub(pose.position).normalize(),Math.sin(t*.19)*.055);
      break;
    case 'TOUR':
      fov=45;dist=Math.max(safe*1.13,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,mix(.73,.94,u)));
      dir=spherical(radial,side,worldUp,mix(.4,1.16,u),.19+.08*Math.sin(u*Math.PI));
      pose.position.copy(ctx.center).addScaledVector(dir,dist);break;
    default:
      fov=45;dist=Math.max(safe*1.1,sphereFramingDistance(framingRadius(ctx.id),fov,aspect,.91));
      pose.position.copy(ctx.center).addScaledVector(dir,dist);break;
  }
  pose.fov=fov;pose.near=monumentalNearPlane(ctx.id,pose.position.distanceTo(ctx.center)-r);
  return pose;
}
/** Keep a radial interpolation outside the selected sphere, even when the
 * start/end offsets point to opposite sides. */
export function radialCameraStep(from:THREE.Vector3,to:THREE.Vector3,center:THREE.Vector3,minRadius:number,alpha:number,out=v()):THREE.Vector3{
  alpha=clamp(finite(alpha,1),0,1);
  const a=from.clone().sub(center),b=to.clone().sub(center);
  const ra=Math.max(minRadius,a.length()),rb=Math.max(minRadius,b.length());
  if(a.lengthSq()<1e-8)a.copy(b.lengthSq()>1e-8?b:worldUp);
  if(b.lengthSq()<1e-8)b.copy(a);
  a.normalize();b.normalize();
  const q=new THREE.Quaternion().setFromUnitVectors(a,b);
  q.slerpQuaternions(new THREE.Quaternion(),q.clone(),alpha);
  return out.copy(a.applyQuaternion(q)).multiplyScalar(mix(ra,rb,alpha)).add(center);
}
export interface CameraObstacle{center:THREE.Vector3;radius:number}
/** A continuous segment/sphere guard for the free camera. Prevents tunneling
 * through a small moon even when a low-FPS frame proposes a very long step. */
export function collisionSafeCameraStep(from:THREE.Vector3,to:THREE.Vector3,obstacles:readonly CameraObstacle[],out=v()):THREE.Vector3{
  const step=to.clone().sub(from),lenSq=step.lengthSq();
  if(lenSq<1e-12)return out.copy(from);
  let fraction=1;
  for(const {center,radius} of obstacles){
    const m=from.clone().sub(center),c=m.lengthSq()-radius*radius,b=m.dot(step);
    if(c<0||b>=0)continue;
    const disc=b*b-lenSq*c;
    if(disc<0)continue;
    const hit=(-b-Math.sqrt(disc))/lenSq;
    if(hit>=0&&hit<fraction)fraction=Math.max(0,hit-1e-4/Math.sqrt(lenSq));
  }
  return out.copy(from).addScaledVector(step,fraction);
}
export function adaptiveFreeFlightSpeed(base:number,clearance:number,turbo=false):number{
  const nominal=clamp(finite(base,7),.2,80)*60*(turbo?3.2:1);
  const nearLimit=(1.35+Math.max(0,finite(clearance,1e6))*.95)*Math.sqrt(clamp(base/7,.15,8));
  // Turbo has full impact deep in space but cannot tunnel through a planet.
  return Math.min(nominal,nearLimit*(turbo?1.22:1));
}
export const SOLAR_SYSTEM_FRAME_RADIUS=1470;
export function sampleSystemPose(aspect:number,flat:boolean,time:number,reducedMotion=false,out?:MonumentalPose):MonumentalPose{
  const p=out??{position:v(),target:v(),up:v(0,1,0),fov:52,near:.5};
  const elev=flat?1.29:.33,t=reducedMotion ? .7 :finite(time,0)*.045+.7;
  const fov=52,view=Math.tan(rad(fov*.5)),a=clamp(finite(aspect,1),.25,5);
  const horizontal=SOLAR_SYSTEM_FRAME_RADIUS/Math.sin(Math.atan(view*a*.90));
  const vertical=SOLAR_SYSTEM_FRAME_RADIUS*Math.cos(elev)+(SOLAR_SYSTEM_FRAME_RADIUS*Math.sin(elev)+95)/(view*.90);
  const d=Math.max(horizontal,vertical);
  p.position.set(Math.cos(t)*Math.cos(elev)*d,Math.sin(elev)*d,Math.sin(t)*Math.cos(elev)*d);
  p.target.set(0,0,0);p.up.copy(worldUp);p.fov=fov;p.near=.5;return p;
}
