import { SurfaceWorldProfile } from './surfaceProfiles';

export type ExplorationMode = 'walk' | 'hover' | 'observatory';

export const getExplorationMode = (profile: SurfaceWorldProfile): ExplorationMode =>
  profile.terrainType === 'clouds' ? 'hover' : profile.terrainType === 'plasma' ? 'observatory' : 'walk';

export interface SurfaceWalker {
  x: number; z: number; vx: number; vz: number;
  y: number; vy: number; grounded: boolean;
  stridePhase: number; prevSinStride: number; headBob: number;
  distance: number; altitude: number; eyeHeight: number;
  initialized: boolean;
  cameraY: number; landingOffset: number; coyote: number; jumpBuffer: number;
  stamina: number; sprinting: boolean; crouching: boolean; exhausted: boolean;
  waterDepth: number; swimming: boolean; justJumped: boolean;
}

export const createSurfaceWalker = (x = 0, z = 0): SurfaceWalker => ({
  x, z, vx: 0, vz: 0, y: 0, vy: 0, grounded: true,
  stridePhase: 0, prevSinStride: 0, headBob: 0, distance: 0, altitude: 18,
  eyeHeight: 1.75, initialized: false,
  cameraY:0,landingOffset:0,coyote:0,jumpBuffer:0, stamina:1,sprinting:false,crouching:false,
  exhausted:false,waterDepth:0,swimming:false,justJumped:false
});

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const damp = (from: number, target: number, rate: number, dt: number) => target + (from - target) * Math.exp(-rate * dt);

export const getWalkingSpeed = (gravityG: number, sprinting: boolean, crouching: boolean, realistic = false) =>
  crouching ? realistic ? 0.85 : 1.45 : (sprinting ? realistic ? 4.8 : 6.8 : realistic ? 1.85 : 3.4)
    * clamp(Math.pow(Math.max(0.063, gravityG), -0.14), 0.7, 1.45);

export const getJumpImpulse = (gravityG: number, realistic = false) => {
  // A suited explorer's low gravity jump has a longer flight and lower launch velocity.
  return (realistic?3.65:4.3) * Math.pow(clamp(gravityG, 0.063, 2.6), 0.25);
};

export interface SurfaceMovementInput {
  forward: number;
  strafe: number;
  yaw: number;
  sprinting: boolean;
  crouching: boolean;
  vertical: number;
  gravityG: number;
  mode: ExplorationMode;
  /** Human-paced expedition mode; non-Earth EVA profiles retain their existing speeds. */
  realistic?: boolean;
  jumpRequested?: boolean;
  /** Earth only: normalized moisture reduces peak traction and sprint speed. */
  weatherWetness?:number;
}

export interface SurfaceTraversalSample {height:number;waterDepth:number;}
export type SurfaceSampleQuery=(x:number,z:number,out:SurfaceTraversalSample)=>void;

/** Lens-independent looking sensitivity; wrap long-running yaw to preserve numerical precision. */
export function updateSurfaceLook(yaw:number,pitch:number,dx:number,dy:number,sensitivity:number,device:'mouse'|'touch'|'drag'){
  const speed=(device==='touch'?.0048:device==='drag'?.0035:.0028)*clamp(Number.isFinite(sensitivity)?sensitivity:1,.35,2.5);
  const nextYaw=yaw+clamp(Number.isFinite(dx)?dx:0,-512,512)*speed;
  return {yaw:Math.atan2(Math.sin(nextYaw),Math.cos(nextYaw)),pitch:clamp(pitch-clamp(Number.isFinite(dy)?dy:0,-512,512)*speed,-1.49,1.49)};
}

/**
 * Frame-rate-independent physical traversal with buffered jumps, coyote time,
 * grounded slope and step limits, wall sliding, shallow wading and safe surface
 * swimming. No raycasts through scene meshes. Terrain height is authoritative.
 * Returns vertical speed on the latest touchdown for SFX/landing feedback.
 */
const sampledA:SurfaceTraversalSample={height:0,waterDepth:0};
const sampledB:SurfaceTraversalSample={height:0,waterDepth:0};
function queryAt(x:number,z:number,out:SurfaceTraversalSample, groundAt:(x:number,z:number)=>number, waterAt?: (x:number,z:number)=>number,sample?:SurfaceSampleQuery){
  if(sample)sample(x,z,out);
  else {out.height=groundAt(x,z);out.waterDepth=waterAt?.(x,z)||0;}
  if(!Number.isFinite(out.height))out.height=0;
  out.waterDepth=Math.max(0,Number.isFinite(out.waterDepth)?out.waterDepth:0);
}
export function stepSurfaceWalker(
  wk: SurfaceWalker, input: SurfaceMovementInput, dt: number, groundAt: (x: number, z: number) => number,
  isBlocked?: (x: number, z: number) => boolean, waterAt?: (x:number,z:number)=>number,sample?:SurfaceSampleQuery
): number {
  dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.10);
  const groundedMode = input.mode === 'walk';
  const realistic=Boolean(input.realistic);
  const wet=realistic?clamp(Number.isFinite(input.weatherWetness)?input.weatherWetness!:0,0,1):0;
  const startDistance=wk.distance;
  queryAt(wk.x,wk.z,sampledA,groundAt,waterAt,sample);
  let ground=sampledA.height,depth=groundedMode?sampledA.waterDepth:0;
  if (!wk.initialized) {
    wk.y = ground + (groundedMode ? 0 : wk.altitude);
    wk.cameraY=wk.y;
    wk.grounded = groundedMode;
    wk.initialized = true;
  }
  wk.justJumped=false;
  wk.jumpBuffer=input.jumpRequested?.15:Math.max(0,wk.jumpBuffer-dt);
  if(wk.grounded)wk.coyote=.10;else wk.coyote=Math.max(0,wk.coyote-dt);

  const magnitude = Math.hypot(input.forward, input.strafe);
  const normalize = magnitude > 1 ? 1 / magnitude : 1;
  // Analog response ramps up softly after the dead zone.
  const strength = magnitude <= .055 ? 0 : Math.min(1,(magnitude-.055)/.945);
  const analog = magnitude > .055 ? strength/Math.min(1,magnitude) : 0;
  const forward = input.forward * normalize * analog;
  const strafe = input.strafe * normalize * analog;
  wyState();
  function wyState(){
    const swimming = groundedMode && (wk.swimming ? depth > 1.05 : depth > 1.35);
    wk.swimming=swimming;
    wk.crouching=groundedMode&&!swimming&&input.crouching;
    if(realistic){
      if(wk.stamina<=.018)wk.exhausted=true;
      if(wk.stamina>.26)wk.exhausted=false;
    }
    wk.sprinting=Boolean(input.sprinting&&!wk.crouching&&!swimming&&depth<.18&&strength>.1&&(!realistic||!wk.exhausted));
  }
  let baseSpeed = groundedMode ? getWalkingSpeed(input.gravityG, wk.sprinting, wk.crouching,realistic) : input.sprinting ? 22 : 12;
  if(realistic&&groundedMode)baseSpeed*=1-wet*(wk.sprinting?.14:.065);
  const sin = Math.sin(input.yaw), cos = Math.cos(input.yaw);
  let dirX = sin*forward+cos*strafe, dirZ=-cos*forward+sin*strafe;
  const gravity = 9.81 * clamp(input.gravityG, 0.063, 2.6);
  let impact = 0;
  const steps = Math.max(1, Math.ceil(dt * 90));
  const step = dt / steps;
  if(groundedMode&&wk.jumpBuffer>0&&(wk.grounded||wk.coyote>0)&&depth<.65&&(!realistic||!wk.crouching)){
    wk.justJumped=true;wk.jumpBuffer=0;wk.coyote=0;wk.vy=getJumpImpulse(input.gravityG,realistic);wk.grounded=false;
  }else if(!groundedMode&&input.jumpRequested){wk.altitude=clamp(wk.altitude+6,6,90);wk.jumpBuffer=0;}
  // One forward slope sample per frame, not per substep.
  if (groundedMode && wk.grounded && !wk.swimming && strength > .06) {
    const len=Math.hypot(dirX,dirZ);
    if(len>.0001){
      queryAt(wk.x+dirX/len*.62,wk.z+dirZ/len*.62,sampledB,groundAt,waterAt,sample);
      const gradient=(sampledB.height-ground)/.62;
      const slopeFactor=realistic
        ? gradient>.7?clamp((1.30-gradient)/.60,0,1):gradient<-.5?clamp(1-(Math.abs(gradient)-.5)*(.45+wet*.18),.56,1):clamp(1-gradient*.44,.69,1.055)
        : gradient>.7?clamp((1.12-gradient)/.42,0,1):clamp(1-gradient*.48,.66,1.09);
      dirX*=slopeFactor;dirZ*=slopeFactor;
    }
  }
  for(let i=0;i<steps;i++){
    const swimming=groundedMode&&(wk.swimming?depth>1.05:depth>1.35);
    wk.swimming=swimming;
    // Feet stay in contact through shallows; deeper channels use buoyancy near the surface.
    const waterFactor=swimming?(1.55/baseSpeed):groundedMode?clamp(1-depth*.52,.44,1):1;
    const wishX=dirX*baseSpeed*waterFactor,wishZ=dirZ*baseSpeed*waterFactor;
    if(realistic&&groundedMode){
      // Vector acceleration bounds turn/stop transitions at the same human
      // traction regardless of input angle or frame rate. Wet ground is milder,
      // never an uncontrollable slip; water and air have their own response.
      const dxv=wishX-wk.vx,dzv=wishZ-wk.vz;
      const dv=Math.hypot(dxv,dzv);
      const traction=swimming?5.0:wk.grounded?(strength>.05?(wk.sprinting?12.6:10.5):14.8)*(1-wet*.25):3.6;
      const fraction=dv>0?Math.min(1,traction*step/dv):0;
      wk.vx+=dxv*fraction;wk.vz+=dzv*fraction;
    }else{
      const accel=!groundedMode?5.5:swimming?4.8:wk.grounded?(strength>.05?14.0:19):2.45;
      wk.vx=damp(wk.vx,wishX,accel,step);wk.vz=damp(wk.vz,wishZ,accel,step);
    }
    const dx=wk.vx*step,dz=wk.vz*step;
    if(Math.abs(dx)+Math.abs(dz)>.000001){
      const nx=wk.x+dx,nz=wk.z+dz;
      queryAt(nx,nz,sampledB,groundAt,waterAt,sample);
      // An airborne player cannot pass through a tall cliff and teleport to
      // its top on the next gravity update. Grounded Earth players can step
      // onto normal 30cm stairs while slope probing limits continuous ascents.
      const maxRise=realistic?.30:Math.hypot(dx,dz)*1.35+.04;
      const terrainBlocks=(height:number)=>{
        if(!groundedMode||swimming)return false;
        if(realistic&&!wk.grounded)return height>wk.y+.08;
        return wk.grounded&&height-ground>maxRise;
      };
      const tooSteep=terrainBlocks(sampledB.height);
      const collides=groundedMode&&isBlocked?.(nx,nz);
      if(tooSteep||collides){
        // Separate axis sweep keeps lateral progress against rock or an abrupt cliff.
        let oldX=wk.x,oldZ=wk.z;
        if(Math.abs(dx)>.000001){
          queryAt(nx,wk.z,sampledB,groundAt,waterAt,sample);
          if(!terrainBlocks(sampledB.height)&&!isBlocked?.(nx,wk.z)){wk.x=nx;ground=sampledB.height;depth=sampledB.waterDepth;}else wk.vx=0;
        }
        if(Math.abs(dz)>.000001){
          queryAt(wk.x,nz,sampledB,groundAt,waterAt,sample);
          if(!terrainBlocks(sampledB.height)&&!isBlocked?.(wk.x,nz)){wk.z=nz;ground=sampledB.height;depth=sampledB.waterDepth;}else wk.vz=0;
        }
        wk.distance+=Math.hypot(wk.x-oldX,wk.z-oldZ);
      }else{
        wk.x=nx;wk.z=nz;ground=sampledB.height;depth=groundedMode?sampledB.waterDepth:0;
        wk.distance+=Math.hypot(dx,dz);
      }
    }
    if(!groundedMode){
      wk.altitude=clamp(wk.altitude+input.vertical*step*12,6,90);
      wk.y=damp(wk.y,ground+wk.altitude,4.2,step);wk.vy=0;wk.grounded=false;continue;
    }
    const nowSwimming=wk.swimming?depth>1.05:depth>1.35;
    wk.swimming=nowSwimming;
    if(nowSwimming){
      wk.grounded=false;wk.vy=0;wk.coyote=0;wk.jumpBuffer=0;
      // Signed terrain height + water depth gives the world water plane.
      // Body root floats ~1.06m below it; eyes remain above the surface.
      const buoyancy=Math.max(ground,ground+depth-1.06);
      wk.y=Math.max(ground,damp(wk.y,buoyancy,7.0,step));
    }else if(wk.grounded&&wk.y-ground<=(realistic?.34:.28)){
      wk.y=ground;wk.vy=0;
    }else{
      wk.grounded=false;wk.vy-=gravity*step;wk.y+=wk.vy*step;
      if(wk.y<=ground&&wk.vy<=0){
        impact=Math.max(impact,-wk.vy);wk.y=ground;wk.vy=0;wk.grounded=true;
        wk.coyote=.10;
        // Buffered press just before landing launches on the next frame.
      }
    }
  }
  if(realistic&&groundedMode){
    // Sprint energy follows actual travel, not a key held against a wall.
    const moved=wk.distance-startDistance;
    const exerting=wk.sprinting&&dt>0&&moved/dt>1.2;
    wk.stamina=clamp(wk.stamina+(exerting?-.085:.14)*dt,0,1);
  }
  wk.waterDepth=groundedMode?depth:0;
  wk.eyeHeight=damp(wk.eyeHeight,wk.swimming?1.57:groundedMode&&wk.crouching?1.05:1.75,9,dt);
  if(wk.swimming)wk.cameraY=Math.max(ground+depth-1.12,damp(wk.cameraY,wk.y,12,dt));
  else wk.cameraY=Math.max(ground-(realistic?.30:.14),damp(wk.cameraY,wk.y,wk.grounded?(realistic?11:15):20,dt));
  if(impact>2.0)wk.landingOffset=-Math.min(realistic?.17:.13,impact*.018);
  else wk.landingOffset=damp(wk.landingOffset,0,realistic?11:13,dt);
  return impact;
}
