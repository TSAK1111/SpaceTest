/** Local-meter expedition scooter. Continuous chassis sweeps, road-aware
 * traction and a foot-assisted low-speed steering mode keep controls usable
 * near a wall or hairpin without tunneling or jumping terrain. */
export const EARTH_SCOOTER_PARK=Object.freeze({x:-206,z:-103,yaw:1.49});
export interface EarthScooterState{
  x:number;z:number;y:number;yaw:number;speed:number;steer:number;occupied:boolean;
  throttle?:number;grade?:number;blockedTime?:number;slip?:number;reverseHold?:number;
}
export interface ScooterInput{throttle:number;steering:number;brake:boolean;wetness?:number;snow?:number;}
export interface ScooterTerrain{heightAt:(x:number,z:number)=>number;blockedAt?:(x:number,z:number)=>boolean;waterAt?:(x:number,z:number)=>number;roadAt?:(x:number,z:number)=>number;}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const finite=(v:number|undefined,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const damp=(a:number,b:number,k:number,dt:number)=>b+(a-b)*Math.exp(-k*dt);
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export function createEarthScooterState():EarthScooterState{return {...EARTH_SCOOTER_PARK,y:0,speed:0,steer:0,occupied:false,throttle:0,grade:0,blockedTime:0,slip:0,reverseHold:0};}
const approach=(v:number,target:number,delta:number)=>v<target?Math.min(target,v+delta):Math.max(target,v-delta);
// Chassis footprint: center, both wheels, four shoulders. Small enough to
// pass a real road, large enough to prevent a scooter crossing a wall corner.
const FOOTPRINT=[[0,0],[.68,0],[-.60,0],[.28,.31],[.28,-.31],[-.36,.31],[-.36,-.31]] as const;
function footprintMask(t:ScooterTerrain,x:number,z:number,yaw:number):number{
  const fX=Math.sin(yaw),fZ=-Math.cos(yaw),rX=Math.cos(yaw),rZ=Math.sin(yaw);
  let mask=0;
  for(let i=0;i<FOOTPRINT.length;i++){
    const [a,b]=FOOTPRINT[i],px=x+fX*a+rX*b,pz=z+fZ*a+rZ*b;
    if(t.blockedAt?.(px,pz)||(t.waterAt?.(px,pz)??0)>.24)mask|=1<<i;
  }
  return mask;
}
function bitCount(mask:number){let n=0;while(mask){mask&=mask-1;n++;}return n;}
export function canMountEarthScooter(s:EarthScooterState,x:number,z:number,y:number,t:ScooterTerrain):boolean{
  const mask=footprintMask(t,s.x,s.z,s.yaw);
  // A procedural edge touching one shoulder is not a reason to strand the
  // player. On mounting, recovery can only remove existing contacts.
  return !s.occupied&&Math.hypot(s.x-x,s.z-z)<=2.7&&Math.abs(y-t.heightAt(s.x,s.z))<1.45&&!(mask&1)&&bitCount(mask)<=1;
}
interface SweepResult{x:number;z:number;y:number;yaw:number;fraction:number;mask:number;}
function sweep(t:ScooterTerrain,s:EarthScooterState,dx:number,dz:number,turn:number,startMask:number):SweepResult{
  const length=Math.hypot(dx,dz);
  // At most ~8cm of linear movement or ~4 degrees of orientation per sample.
  const count=Math.max(1,Math.ceil(length/.08),Math.ceil(Math.abs(turn)/.07));
  let result:SweepResult={x:s.x,z:s.z,y:s.y,yaw:s.yaw,fraction:0,mask:startMask};
  let previousHeight=s.y,previousMask=startMask;
  // When already overlapping, move outwards from the blocked contact.
  // Never admit a new contact, even while escaping an old one.
  let escapeX=0,escapeZ=0;
  if(startMask){
    const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw);
    for(let i=1;i<FOOTPRINT.length;i++)if(startMask&(1<<i)){const [a,b]=FOOTPRINT[i];escapeX-=sin*a+cos*b;escapeZ-=(-cos*a+sin*b);}
  }
  for(let i=1;i<=count;i++){
    const f=i/count,x=s.x+dx*f,z=s.z+dz*f,yaw=wrap(s.yaw+turn*f);
    const y=finite(t.heightAt(x,z),previousHeight),mask=footprintMask(t,x,z,yaw);
    // Do not permit new contact points to replace old ones during escape.
    const newContact=(mask&~previousMask)!==0;
    const intoOverlap=!!(startMask&&mask===previousMask&&length>.001&&(escapeX*dx+escapeZ*dz)<-.001);
    // A small absolute tolerance allows road seams and fine-height noise.
    // Unlike a derivative divided by a tiny first step, this is stable at rest.
    const ds=length/count;
    const cliff=Math.abs(y-previousHeight)>.125+ds*.78;
    if(newContact||intoOverlap||cliff)break;
    result={x,z,y,yaw,fraction:f,mask};
    previousHeight=y;previousMask=mask;
  }
  return result;
}
function apply(s:EarthScooterState,p:SweepResult){s.x=p.x;s.z=p.z;s.y=p.y;s.yaw=p.yaw;}
export function stepEarthScooter(s:EarthScooterState,input:ScooterInput,dt:number,t:ScooterTerrain):number{
  const total=clamp(finite(dt),0,.22);
  if(!s.occupied){s.speed=0;s.steer=damp(s.steer,0,10,total);s.throttle=0;s.y=finite(t.heightAt(s.x,s.z),s.y);s.blockedTime=0;return 0;}
  const desired=clamp(finite(input.throttle),-1,1),steering=clamp(finite(input.steering),-1,1);
  const wet=clamp(finite(input.wetness),0,1),snow=clamp(finite(input.snow),0,1);
  const traction=1-wet*.16-snow*.27;
  const steps=Math.max(1,Math.ceil(total/.025)),step=total/steps;
  let distance=0;s.y=finite(t.heightAt(s.x,s.z),s.y);
  for(let i=0;i<steps;i++){
    s.steer=damp(s.steer,steering,11,step);
    s.throttle=damp(finite(s.throttle),desired,13,step);
    const throttle=finite(s.throttle);
    const travelSign=s.speed<-.16||desired<-.15?-1:1;
    const fX=Math.sin(s.yaw)*travelSign,fZ=-Math.cos(s.yaw)*travelSign;
    // Two probes over human-scale distances average the road surface rather
    // than amplifying centimeter-scale interpolation noise.
    const ahead=finite(t.heightAt(s.x+fX*.66,s.z+fZ*.66),s.y);
    const farther=finite(t.heightAt(s.x+fX*1.32,s.z+fZ*1.32),ahead);
    const gradeRaw=(ahead-s.y)/.66*.62+(farther-s.y)/1.32*.38;
    s.grade=damp(finite(s.grade,gradeRaw),gradeRaw,7,step);
    const grade=finite(s.grade),road=clamp(finite(t.roadAt?.(s.x,s.z)),0,1);
    // Gradual slope/traction limiting. On mountainside shoulders, retain a
    // crawl pace so the player can turn or reverse instead of locking.
    const slopeLimit=clamp(1-Math.max(0,Math.abs(grade)-.15)*1.05,.18,1);
    const steeringLimit=1-Math.abs(s.steer)*.29;
    const max=(5.8+road*2.0)*traction*slopeLimit*steeringLimit;
    const hardGrade=Math.abs(grade)>1.42&&road<.28;
    const braking=input.brake||(desired<-.10&&s.speed>.22)||(desired>.10&&s.speed<-.22);
    if(braking){
      s.speed=approach(s.speed,0,step*(input.brake?10:8.5)*traction);
      s.reverseHold=0;
    }else if(desired>.06){
      s.reverseHold=0;
      const target=hardGrade?0:Math.max(.58,max)*Math.max(.20,throttle);
      s.speed=approach(s.speed,target,step*(grade>.36?2.35:4.15)*traction);
    }else if(desired<-.10){
      s.reverseHold=finite(s.reverseHold)+step;
      if(s.reverseHold>.10)s.speed=approach(s.speed,-Math.min(2.35,Math.max(.65,max*.55))*Math.abs(throttle),step*3.3*traction);
    }else{
      s.reverseHold=0;
      s.speed=approach(s.speed,0,step*(1.75+Math.abs(grade)*.6));
    }
    if(Math.abs(s.speed)<.012)s.speed=0;
    const steerAngle=s.steer*.55;
    const drivingTurn=clamp(s.speed*Math.tan(steerAngle)/1.22,-1.85,1.85);
    // Riders can put a foot down and pivot at walking speed. This is also
    // available while braking and is swept like the driving movement.
    const pivot=Math.abs(s.speed)<.45&&Math.abs(steering)>.09
      ? s.steer*.80*(1-Math.abs(s.speed)/.45):0;
    const turn=(drivingTurn+pivot)*step,midYaw=wrap(s.yaw+turn*.5);
    const dx=Math.sin(midYaw)*s.speed*step,dz=-Math.cos(midYaw)*s.speed*step;
    const mask=footprintMask(t,s.x,s.z,s.yaw);
    const startX=s.x,startZ=s.z;
    let result=sweep(t,s,dx,dz,turn,mask);
    // If the straight move hits a corner, try a small steer-away recovery
    // at low speed. The sweep still forbids new contact, steep steps or water.
    if(result.fraction<.24&&Math.hypot(dx,dz)>.0001&&Math.abs(steering)>.08){
      const side=Math.sign(steering)*(s.speed<0?-1:1);
      const angle=wrap(s.yaw+side*.30);
      const recovery=sweep(t,s,Math.sin(angle)*s.speed*step*.57,-Math.cos(angle)*s.speed*step*.57,turn+side*.025,mask);
      if(recovery.fraction>result.fraction)result=recovery;
    }
    if(result.fraction<.10&&Math.abs(steering)>.08){
      const pivotResult=sweep(t,s,0,0,s.steer*.78*step,mask);
      if(pivotResult.fraction>result.fraction)result=pivotResult;
    }
    apply(s,result);
    const moved=Math.hypot(s.x-startX,s.z-startZ);
    distance+=moved;
    const requested=Math.hypot(dx,dz);
    if(requested>.0001&&moved<requested*.70){
      s.speed=approach(s.speed,Math.sign(s.speed)*moved/Math.max(step,1e-6),step*13);
      if(moved<.001||Math.abs(s.speed)<.10)s.speed=0;
    }
    const stalled=Math.abs(desired)>.18&&moved<.002&&Math.abs(s.speed)<.2;
    s.blockedTime=stalled?Math.min(6,finite(s.blockedTime)+step):Math.max(0,finite(s.blockedTime)-step*4);
    const slipTarget=clamp((1-traction)*Math.abs(s.steer)*Math.min(1,Math.abs(s.speed)/5),0,1);
    s.slip=damp(finite(s.slip),slipTarget,6,step);
  }
  return distance;
}
export function findScooterDismount(s:EarthScooterState,t:ScooterTerrain):{x:number;z:number;y:number}|null{
  if(!s.occupied||Math.abs(s.speed)>.8)return null;
  const fX=Math.sin(s.yaw),fZ=-Math.cos(s.yaw),rX=Math.cos(s.yaw),rZ=Math.sin(s.yaw);
  for(const [a,b] of [[0,1.12],[0,-1.12],[-1.25,.28],[-1.25,-.28],[1.25,.28],[0,1.55],[0,-1.55]]){
    const x=s.x+fX*a+rX*b,z=s.z+fZ*a+rZ*b,y=t.heightAt(x,z);
    if(Math.abs(y-s.y)<.75&&!t.blockedAt?.(x,z)&&(t.waterAt?.(x,z)??0)<.30)return {x,z,y};
  }
  return null;
}
