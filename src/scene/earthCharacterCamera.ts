/** Third-person character cameras in the same local-meter coordinates as
 * Earth's first-person terrain. The world stays anchored at the player. */
export type EarthViewMode='FIRST_PERSON'|'REAR'|'FRONT';
export const EARTH_VIEW_ORDER:readonly EarthViewMode[]=['FIRST_PERSON','REAR','FRONT'];
export function cycleEarthView(mode:EarthViewMode):EarthViewMode{
  return EARTH_VIEW_ORDER[(EARTH_VIEW_ORDER.indexOf(mode)+1)%EARTH_VIEW_ORDER.length];
}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:number,fallback:number)=>Number.isFinite(n)?n:fallback;
export const wrapHeading=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));
export function dampHeading(current:number,target:number,rate:number,dt:number):number{
  return wrapHeading(current+wrapHeading(target-current)*(1-Math.exp(-Math.max(0,rate)*clamp(dt,0,.25))));
}
/** Surface walker headings increase clockwise from -Z; the avatar's Three.js
 * world Y rotation is the negative of that heading. */
export function updateCharacterHeading(current:number,vx:number,vz:number,viewYaw:number,firstPerson:boolean,dt:number){
  const speed=Math.hypot(vx,vz);
  const desired=speed>.14?Math.atan2(vx,-vz):firstPerson?viewYaw:current;
  return dampHeading(current,desired,speed>2.8?12:16,dt);
}
export function earthViewHeading(mode:EarthViewMode,yaw:number):number{
  return wrapHeading(yaw+(mode==='FRONT'?Math.PI:0));
}
type Vec3={x:number;y:number;z:number};
export interface CharacterCameraRig{
  initialized:boolean;angle:number;elevation:number;distance:number;heading:number;armFraction:number;
}
export const createCharacterCameraRig=():CharacterCameraRig=>({initialized:false,angle:0,elevation:.28,distance:4.2,heading:0,armFraction:1});
export interface CharacterCameraFrame{
  mode:Exclude<EarthViewMode,'FIRST_PERSON'>;
  yaw:number;pitch:number;dt:number;
  walkX:number;walkZ:number;
  bodyY:number;eyeY:number;
  crouching:boolean;swimming:boolean;sprinting:boolean;
  reducedMotion?:boolean;
  groundAt:(x:number,z:number)=>number;
  blockedAt?:(x:number,y:number,z:number)=>boolean;
}
export interface CharacterCameraPose{
  position:Vec3;target:Vec3;
  heading:number;avatarVisible:boolean;occluded:boolean;
}
const clearance=.24;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function cast(camera:Vec3,anchor:Vec3,frame:CharacterCameraFrame):{position:Vec3;fraction:number}{
  const dx=camera.x-anchor.x,dy=camera.y-anchor.y,dz=camera.z-anchor.z;
  const length=Math.hypot(dx,dy,dz);
  const segments=Math.max(1,Math.ceil(length/.20));
  let fraction=1;
  for(let i=1;i<=segments;i++){
    const t=i/segments;
    const x=lerp(anchor.x,camera.x,t),y=lerp(anchor.y,camera.y,t),z=lerp(anchor.z,camera.z,t);
    const wx=frame.walkX+x,wz=frame.walkZ+z;
    const ground=finite(frame.groundAt(wx,wz),-1e6);
    if(y<ground+clearance||frame.blockedAt?.(wx,y,wz)){
      fraction=Math.max(0,(i-1)/segments-.025);break;
    }
  }
  return {position:{x:lerp(anchor.x,camera.x,fraction),y:lerp(anchor.y,camera.y,fraction),z:lerp(anchor.z,camera.z,fraction)},fraction};
}
export function sampleEarthCharacterCamera(rig:CharacterCameraRig,frame:CharacterCameraFrame):CharacterCameraPose{
  const angle=wrapHeading(frame.yaw+(frame.mode==='REAR'?Math.PI:0));
  const elevation=clamp(.21-frame.pitch*.72,.035,1.02);
  const distance=frame.swimming?4.65:frame.sprinting?4.9:frame.crouching?3.75:4.35;
  const alpha=frame.reducedMotion?1:1-Math.exp(-clamp(frame.dt,0,.25)*10);
  if(!rig.initialized){rig.initialized=true;rig.angle=angle;rig.elevation=elevation;rig.distance=distance;}
  else{
    // Angular interpolation travels around the player rather than through
    // their head when the observer switches from back to front.
    rig.angle=frame.reducedMotion?angle:dampHeading(rig.angle,angle,10,frame.dt);
    rig.elevation=lerp(rig.elevation,elevation,alpha);
    rig.distance=lerp(rig.distance,distance,alpha);
  }
  const chest=frame.swimming ? .92 :frame.crouching ? .84 :1.22;
  const anchor={x:0,y:Math.max(frame.bodyY+.30,frame.eyeY-(frame.crouching ? .21 :.53)),z:0};
  // The actual avatar remains on the terrain; only camera vertical movement is
  // softened by the independently tracked eye height.
  anchor.y=lerp(frame.bodyY+chest,anchor.y,.54);
  const makeCandidate=(az:number):Vec3=>{
    const cosE=Math.cos(rig.elevation);
    const shoulder=frame.mode==='REAR' ? .50 :0;
    const heading=wrapHeading(az+(frame.mode==='REAR'?Math.PI:0));
    return {
      x:Math.sin(az)*rig.distance*cosE+Math.cos(heading)*shoulder,
      y:anchor.y+Math.sin(rig.elevation)*rig.distance,
      z:-Math.cos(az)*rig.distance*cosE+Math.sin(heading)*shoulder,
    };
  };
  let result=cast(makeCandidate(rig.angle),anchor,frame);
  if(result.fraction<.56){
    // Prefer a nearby shoulder that clears a rock/cabin wall. Keep the
    // primary view when it is already usable to avoid needless orbit flips.
    for(const offset of [-.42,.42,-.73,.73]){
      const p=cast(makeCandidate(rig.angle+offset),anchor,frame);
      if(p.fraction>result.fraction+.12){result=p;}
    }
  }
  // Retract immediately on contact, but ease expansion when an obstacle
  // passes behind us (a spring arm rather than a hard camera pop).
  const previousArm=rig.armFraction;
  rig.armFraction=result.fraction<previousArm||frame.reducedMotion?result.fraction:lerp(previousArm,result.fraction,alpha*.65);
  if(rig.armFraction<result.fraction&&result.fraction>1e-5){
    const ratio=rig.armFraction/result.fraction;
    result.position={x:lerp(anchor.x,result.position.x,ratio),y:lerp(anchor.y,result.position.y,ratio),z:lerp(anchor.z,result.position.z,ratio)};
  }
  const separation=Math.hypot(result.position.x,result.position.z);
  if(separation<.88){
    // Tight space: view from the actual eyes, hide the face/body rather than
    // letting the camera clip an avatar mesh or the shelter roof.
    const heading=earthViewHeading(frame.mode,frame.yaw);
    const cosP=Math.cos(frame.pitch);
    const position={x:0,y:frame.eyeY,z:0};
    const target={x:Math.sin(heading)*cosP*4,y:frame.eyeY+Math.sin(frame.pitch)*4,z:-Math.cos(heading)*cosP*4};
    rig.heading=heading;
    return {position,target,heading,avatarVisible:false,occluded:true};
  }
  const forward=earthViewHeading(frame.mode,frame.yaw);
  const lookLead=frame.mode==='REAR' ? .48 :0;
  const target={x:Math.sin(forward)*lookLead,y:anchor.y+.06,z:-Math.cos(forward)*lookLead};
  const heading=Math.atan2(target.x-result.position.x,-(target.z-result.position.z));
  rig.heading=wrapHeading(heading);
  return {position:result.position,target,heading:rig.heading,avatarVisible:true,occluded:result.fraction<.999};
}
