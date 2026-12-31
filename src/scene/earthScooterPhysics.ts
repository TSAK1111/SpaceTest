/** Lightweight vehicle motion in local Earth meters. It is a game scooter,
 * not a physical vehicle control system; the common terrain/collision field
 * remains authoritative. */
export const EARTH_SCOOTER_PARK=Object.freeze({x:-206,z:-103,yaw:2.85});
export interface EarthScooterState{x:number;z:number;y:number;yaw:number;speed:number;steer:number;occupied:boolean;}
export interface ScooterInput{throttle:number;steering:number;brake:boolean;wetness?:number;}
export interface ScooterTerrain{heightAt:(x:number,z:number)=>number;blockedAt?:(x:number,z:number)=>boolean;waterAt?:(x:number,z:number)=>number;roadAt?:(x:number,z:number)=>number;}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const finite=(v:number,fallback=0)=>Number.isFinite(v)?v:fallback;
const damp=(a:number,b:number,k:number,dt:number)=>b+(a-b)*Math.exp(-k*dt);
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export function createEarthScooterState():EarthScooterState{return {...EARTH_SCOOTER_PARK,y:0,speed:0,steer:0,occupied:false};}
const approach=(v:number,target:number,delta:number)=>v<target?Math.min(target,v+delta):Math.max(target,v-delta);
function passable(t:ScooterTerrain,x:number,z:number,yaw:number):boolean{
  const fX=Math.sin(yaw),fZ=-Math.cos(yaw),rX=Math.cos(yaw),rZ=Math.sin(yaw);
  // Sweep front/rear wheel contact and chassis shoulders, not just the center.
  for(const [a,b] of [[0,0],[.65,0],[-.57,0],[.20,.31],[.20,-.31],[-.37,.31],[-.37,-.31]]){
    const px=x+fX*a+rX*b,pz=z+fZ*a+rZ*b;
    if(t.blockedAt?.(px,pz)||(t.waterAt?.(px,pz)??0)>.24)return false;
  }
  return true;
}
export function canMountEarthScooter(s:EarthScooterState,x:number,z:number,y:number,terrain:ScooterTerrain):boolean{
  return !s.occupied&&Math.hypot(s.x-x,s.z-z)<=2.7&&Math.abs(y-terrain.heightAt(s.x,s.z))<1.45&&passable(terrain,s.x,s.z,s.yaw);
}
export function stepEarthScooter(s:EarthScooterState,input:ScooterInput,dt:number,terrain:ScooterTerrain):number{
  const total=clamp(finite(dt),0,.22);
  if(!s.occupied){s.speed=0;s.steer=damp(s.steer,0,8,total);s.y=terrain.heightAt(s.x,s.z);return 0;}
  const throttle=clamp(finite(input.throttle),-1,1),steering=clamp(finite(input.steering),-1,1),wet=clamp(input.wetness??0,0,1);
  const steps=Math.max(1,Math.ceil(total/.022)),step=total/steps;
  let distance=0;
  for(let i=0;i<steps;i++){
    s.steer=damp(s.steer,steering,7.0,step);
    const fX=Math.sin(s.yaw),fZ=-Math.cos(s.yaw),h=terrain.heightAt(s.x,s.z);
    const travelSign=s.speed<-.15||throttle<-.2?-1:1;
    const probe=terrain.heightAt(s.x+fX*.65*travelSign,s.z+fZ*.65*travelSign);
    const grade=(probe-h)/.65;
    const road=clamp(terrain.roadAt?.(s.x,s.z)??0,0,1);
    // Walking paths can still be explored off-road; steep rocky ascents
    // slow the scooter sharply instead of letting it launch over cliffs.
    const max=(5.6+road*2.2)*(1-wet*.19)*clamp(1-Math.max(0,Math.abs(grade)-.18)*1.4,.28,1);
    if(input.brake||throttle<-.10&&s.speed>.38)s.speed=approach(s.speed,0,step*(input.brake?9.5:7.5));
    else if(throttle>.055)s.speed=approach(s.speed,grade>.68?0:max*throttle,step*(grade>.32?2.0:3.7)*(1-wet*.18));
    else if(throttle<-.10)s.speed=approach(s.speed,-2.15*Math.abs(throttle),step*2.7);
    else s.speed=approach(s.speed,0,step*(1.5+Math.max(0,grade)*2.0));
    const steerAngle=s.steer*.49;
    const turn=clamp(s.speed*Math.tan(steerAngle)/1.35,-1.55,1.55);
    const nextYaw=wrap(s.yaw+turn*step);
    const dx=Math.sin(nextYaw)*s.speed*step,dz=-Math.cos(nextYaw)*s.speed*step;
    const nx=s.x+dx,nz=s.z+dz,nh=terrain.heightAt(nx,nz);
    const travel=Math.hypot(dx,dz);
    const gradeStep=travel>1e-5?Math.abs(nh-h)/travel:0;
    if(travel>1e-6&&(!passable(terrain,nx,nz,nextYaw)||Math.abs(nh-h)>.18||gradeStep>.84)){
      // Stop before obstacle/water rather than tunneling through. Reverse is
      // available on the next step to leave the obstruction.
      s.speed=0;break;
    }
    s.x=nx;s.z=nz;s.yaw=nextYaw;s.y=nh;distance+=travel;
  }
  return distance;
}
export function findScooterDismount(s:EarthScooterState,terrain:ScooterTerrain):{x:number;z:number;y:number}|null{
  if(!s.occupied||Math.abs(s.speed)>.8)return null;
  const fX=Math.sin(s.yaw),fZ=-Math.cos(s.yaw),rX=Math.cos(s.yaw),rZ=Math.sin(s.yaw);
  for(const [a,b] of [[0,1.12],[0,-1.12],[-1.25,.28],[-1.25,-.28],[1.25,.28]]){
    const x=s.x+fX*a+rX*b,z=s.z+fZ*a+rZ*b,y=terrain.heightAt(x,z);
    if(Math.abs(y-s.y)<.75&&!terrain.blockedAt?.(x,z)&&(terrain.waterAt?.(x,z)??0)<.30)return {x,z,y};
  }
  return null;
}
