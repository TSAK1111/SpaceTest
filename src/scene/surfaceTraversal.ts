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
}

export const createSurfaceWalker = (): SurfaceWalker => ({
  x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, grounded: true,
  stridePhase: 0, prevSinStride: 0, headBob: 0, distance: 0, altitude: 18,
  eyeHeight: 1.75, initialized: false
});

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const damp = (from: number, target: number, rate: number, dt: number) => target + (from - target) * Math.exp(-rate * dt);

export const getWalkingSpeed = (gravityG: number, sprinting: boolean, crouching: boolean) =>
  crouching ? 1.45 : (sprinting ? 6.8 : 3.4) * clamp(Math.pow(Math.max(0.063, gravityG), -0.14), 0.7, 1.45);

export const getJumpImpulse = (gravityG: number) => {
  // A suited explorer's low gravity jump has a longer flight and lower launch velocity.
  return 4.3 * Math.pow(clamp(gravityG, 0.063, 2.6), 0.25);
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
}

/**
 * Frame-rate-independent world-space terrain traversal. Integrates using <=1/90s
 * substeps, honors slope resistance and ledges, and never tunnels into terrain.
 * Returns the vertical speed on the latest touchdown for sound/feedback.
 */
export function stepSurfaceWalker(
  wk: SurfaceWalker, input: SurfaceMovementInput, dt: number, groundAt: (x: number, z: number) => number,
  isBlocked?: (x: number, z: number) => boolean
): number {
  dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.08);
  const groundedMode = input.mode === 'walk';
  if (!wk.initialized) {
    wk.y = groundAt(wk.x, wk.z) + (groundedMode ? 0 : wk.altitude);
    wk.grounded = groundedMode;
    wk.initialized = true;
  }

  const magnitude = Math.hypot(input.forward, input.strafe);
  const normalize = magnitude > 1 ? 1 / magnitude : 1;
  const forward = magnitude > 0.06 ? input.forward * normalize : 0;
  const strafe = magnitude > 0.06 ? input.strafe * normalize : 0;
  const speed = groundedMode ? getWalkingSpeed(input.gravityG, input.sprinting, input.crouching) : input.sprinting ? 22 : 12;
  const sin = Math.sin(input.yaw), cos = Math.cos(input.yaw);
  let wishX = (sin * forward + cos * strafe) * speed;
  let wishZ = (-cos * forward + sin * strafe) * speed;
  const gravity = 9.81 * clamp(input.gravityG, 0.063, 2.6);
  let impact = 0;
  const steps = Math.max(1, Math.ceil(dt * 90));
  const step = dt / steps;

  // Surface slope response: distinguish uphill slowing from downhill travel.
  if (groundedMode && wk.grounded && magnitude > 0.06) {
    const len = Math.hypot(wishX, wishZ);
    const gradient = (groundAt(wk.x + wishX / len * 0.7, wk.z + wishZ / len * 0.7) - groundAt(wk.x, wk.z)) / 0.7;
    const factor = gradient > 0.75 ? clamp((1.25 - gradient) / 0.5, 0, 1) : clamp(1 - gradient * 0.45, 0.65, 1.1);
    wishX *= factor; wishZ *= factor;
  }
  for (let i = 0; i < steps; i++) {
    const accel = !groundedMode ? 5.5 : wk.grounded ? magnitude > 0.06 ? 10.5 : 15 : 1.8;
    wk.vx = damp(wk.vx, wishX, accel, step);
    wk.vz = damp(wk.vz, wishZ, accel, step);
    const startGround = groundAt(wk.x, wk.z);
    const dx = wk.vx * step, dz = wk.vz * step;
    const nextGround = groundAt(wk.x + dx, wk.z + dz);
    if (groundedMode && wk.grounded && nextGround - startGround > Math.hypot(dx, dz) * 1.3 + 0.035) {
      wk.vx *= 0.25; wk.vz *= 0.25;
    } else if (groundedMode && isBlocked?.(wk.x + dx, wk.z + dz)) {
      // Slide along a boulder rather than freezing both axes at contact.
      if (!isBlocked(wk.x + dx, wk.z)) { wk.x += dx; wk.distance += Math.abs(dx); } else wk.vx = 0;
      if (!isBlocked(wk.x, wk.z + dz)) { wk.z += dz; wk.distance += Math.abs(dz); } else wk.vz = 0;
    } else {
      wk.x += dx; wk.z += dz; wk.distance += Math.hypot(dx, dz);
    }
    const ground = groundAt(wk.x, wk.z);
    if (!groundedMode) {
      wk.altitude = clamp(wk.altitude + input.vertical * step * 12, 6, 90);
      wk.y = damp(wk.y, ground + wk.altitude, 4.2, step);
      wk.vy = 0; wk.grounded = false;
      continue;
    }

    if (wk.grounded && wk.y - ground <= 0.22) {
      wk.y = ground;
      wk.vy = 0;
    } else {
      wk.grounded = false;
      wk.vy -= gravity * step;
      wk.y += wk.vy * step;
      if (wk.y <= ground && wk.vy <= 0) {
        impact = Math.max(impact, -wk.vy);
        wk.y = ground;
        wk.vy = 0;
        wk.grounded = true;
      }
    }
  }
  wk.eyeHeight = damp(wk.eyeHeight, groundedMode && input.crouching ? 1.15 : 1.75, 8, dt);
  return impact;
}
