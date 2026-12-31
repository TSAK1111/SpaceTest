/**
 * Real-Scene Planetary Surface Horizon, Walkable Terrain & Extreme Atmosphere Rig
 * Attaches directly inside the main Solar System Three.js scene centered on the
 * explorer's position along the planet's local surface normal (+Y = zenith).
 *
 * Features:
 *  - Deterministic infinite-wrapping displaced planetary terrain (1200×1200 m)
 *    with biome-authentic geology (alpine peaks, lunar craters, Martian dunes,
 *    volcanic sulfur fissures, nitrogen-ice spires, stratospheric cloud waves,
 *    boiling solar plasma granules) lit by the REAL 3D Sun!
 *  - 280+ instanced geological props (angular rocks, ice spires, volcanic vents)
 *    deterministically pinned to world cells so landmarks persist as you hike.
 *  - Composite 9-part Telemetry Landing Beacon / Observatory Platform seated flush
 *    on the terrain near the landing zone for unmistakable human scale.
 *  - Triple parallax colossal mountain/crater/cloud horizon rings (r = 320/640/1080 m).
 *  - Massive translucent Rayleigh + Mie atmospheric dome (r = 1550 m) with Belt of
 *    Venus anti-solar twilight arch, lightning, drifting FBM clouds, dual aurora
 *    curtains, solar prominence arches, and shooting-star meteors.
 *  - Because the dome is physically translucent (depthWrite: false), the REAL Sun,
 *    REAL orbiting planets, REAL Saturn/Uranus rings, REAL Moon, Milky Way, nebulae,
 *    and deep galaxies shine directly through the planet's simulated atmosphere!
 */

import * as THREE from 'three';
import { SurfaceWorldProfile } from './surfaceProfiles';
import { getExplorationMode } from './surfaceTraversal';
import { createSurfaceAmbience, surfaceStormPulse } from './surfaceAmbience';
import { EARTH_HABITAT_X, EARTH_HABITAT_Z, EARTH_WATER_LEVEL, earthTerrainHeight, earthWaterDepth, earthGrassDensity, sampleEarthTerrain, earthTerrainPigment, type EarthTerrainSample } from './earthTerrain';
import { createEarthWorldModels } from './EarthWorldModels';
import { EARTH_TERRAIN_DETAIL_GLSL } from '../shaders/earthTerrainMaterial';
import { createEarthTerrainTextureAtlas } from '../textures/EarthTerrainTextures';
import { createEarthRoadDecor } from './EarthRoadDecor';
import { createEarthAtmosphereFX } from './EarthAtmosphereFX';
import { createEarthWeatherFX, isEarthRainSheltered } from './EarthWeatherFX';
import { createEarthWeatherController, earthWeatherVisibility, type EarthWeatherState } from './earthWeather';
import type {EarthGraphicsSettings} from '../utils/earthGraphics';

export interface RealSurfaceUpdateResult {
  sunElevDeg: number;
  phaseLabel: 'Dia' | 'Crepúsculo' | 'Noite';
  groundY: number;
  landmarkDistM: number;
  landmarkBearingRad: number;
}

export interface RealSurfaceHorizonHandle {
  group: THREE.Group;
  setWorld: (profile: SurfaceWorldProfile) => void;
  setVisible: (visible: boolean) => void;
  getGroundHeight: (wx: number, wz: number) => number;
  getWaterDepth: (wx: number, wz: number) => number;
  getTraversalSample: (wx:number,wz:number,out:{height:number;waterDepth:number})=>void;
  getWaterLevel: (wx: number, wz: number) => number | undefined;
  isBlocked: (wx: number, wz: number) => boolean;
  update: (
    dt: number,
    anchorPos: THREE.Vector3,
    localUp: THREE.Vector3,
    sunDirWorld: THREE.Vector3,
    walkX: number,
    walkZ: number,
    paused: boolean,
    observerHeight?:number,
    quality?:'low'|'medium'|'high',
    weather?:EarthWeatherState,
    graphics?:EarthGraphicsSettings,
    lantern?:boolean,viewYaw?:number,shadowProfile?:{mapSize:number;range:number;bias:number;normalBias:number;radius:number}
  ) => RealSurfaceUpdateResult;
  dispose: () => void;
}

const WORLD_GRAVITY_G: Record<string, number> = {
  earth: 1.0,
  moon: 0.165,
  mars: 0.379,
  venus: 0.904,
  mercury: 0.378,
  jupiter: 2.528,
  saturn: 1.065,
  uranus: 0.886,
  neptune: 1.137,
  pluto: 0.063,
  sun: 2.15 // Mag-boot compensated for playable solar hops!
};

export function getWorldGravityG(worldId: string): number {
  return WORLD_GRAVITY_G[worldId] ?? 1.0;
}

export function getFootstepSurfaceKind(
  profile: SurfaceWorldProfile
): 'rock' | 'sand' | 'ice' | 'soft' | 'plasma' {
  switch (profile.terrainType) {
    case 'dunes':
      return 'sand';
    case 'ice':
      return 'ice';
    case 'clouds':
      return 'soft';
    case 'plasma':
      return 'plasma';
    default:
      return 'rock';
  }
}

// Reusable scratch math helpers (zero per-frame GC)
const _worldUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _invQuat = new THREE.Quaternion();
const _localSunDir = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _tmpColorC = new THREE.Color();

function hash2(x: number, y: number, seed: number): number {
  let n =
    Math.imul(Math.floor(x), 374761393) +
    Math.imul(Math.floor(y), 668265263) +
    Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq, seed + i * 29);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function worldSeed(id: string): number {
  let s = 17;
  for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(s) % 997;
}

/**
 * Deterministic walkable terrain height at (wx, wz) in local meters.
 * Flat gentle basin near landing zone (0, 0) and lander (14, -30) so spawn is scenic & unobstructed.
 */
export function terrainHeightAt(
  wx: number,
  wz: number,
  profile: SurfaceWorldProfile
): number {
  if (profile.id === 'earth') return earthTerrainHeight(wx, wz);
  const seed = worldSeed(profile.id);
  const landingDist = Math.hypot(wx - 4, wz + 12);
  const spawnFlatten = THREE.MathUtils.smoothstep(landingDist, 14, 72);
  const landerDist = Math.hypot(wx - LANDER_X, wz - LANDER_Z);
  const landerFlatten = THREE.MathUtils.smoothstep(landerDist, 7, 26);
  const flatMask = Math.min(1, spawnFlatten * 0.8 + 0.2) * (0.2 + 0.8 * landerFlatten);

  const nx = wx * 0.011;
  const nz = wz * 0.011;
  const macro = fbm(nx + 4.1, nz - 2.3, seed, 4);
  const mid = fbm(wx * 0.036 - 1.7, wz * 0.036 + 5.2, seed + 71, 3);
  const fine = smoothNoise(wx * 0.14, wz * 0.14, seed + 131);

  let h = 0;
  switch (profile.terrainType) {
    case 'craters': {
      // Smooth crater bowls + ejecta rims sampled across adjacent cells, so no
      // discontinuities or invisible collision walls at procedural tile boundaries.
      const spacing = 76;
      const cellX = Math.floor(wx / spacing);
      const cellZ = Math.floor(wz / spacing);
      let crater = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = cellX + dx, cz = cellZ + dz;
        const centerX = (cx + 0.16 + hash2(cx, cz, seed + 11) * 0.68) * spacing;
        const centerZ = (cz + 0.16 + hash2(cx, cz, seed + 23) * 0.68) * spacing;
        const radius = 8 + Math.pow(hash2(cx, cz, seed + 37), 1.6) * 25;
        const d = Math.hypot(wx - centerX, wz - centerZ) / radius;
        if (d >= 1.5) continue;
        const bowl = -radius * 0.19 * (1 - THREE.MathUtils.smoothstep(d, 0.30, 0.96));
        const rim = radius * 0.065 * Math.exp(-Math.pow((d - 0.98) / 0.15, 2));
        crater += (bowl + rim) * (1 - THREE.MathUtils.smoothstep(d, 1.15, 1.5));
      }
      const mare = smoothNoise(wx * 0.0016, wz * 0.0016, seed + 89);
      h = (macro - 0.45) * (profile.id === 'moon' ? 9 + mare * 7 : 14)
        + (mid - 0.5) * 4.8 + crater + (fine - 0.5) * 0.7;
      break;
    }
    case 'dunes': {
      const ripple = Math.sin(wx * 0.095 + macro * 5.2 + wz * 0.042);
      const ridge = 1.0 - Math.abs(ripple);
      h = (macro - 0.42) * 15 + ridge * 4.8 + (mid - 0.5) * 3.2 + (fine - 0.5) * 0.35;
      break;
    }
    case 'ice': {
      const plate = Math.floor(macro * 5) / 5;
      const spire = Math.pow(Math.max(0, mid - 0.48) * 2.0, 2.1);
      h = (plate - 0.38) * 9 + (macro - 0.45) * 8 + spire * 13.5 + (fine - 0.5) * 0.45;
      break;
    }
    case 'clouds': {
      h =
        Math.sin(wx * 0.022 + macro * 3.4) * 3.4 +
        Math.cos(wz * 0.026 - mid * 2.8) * 2.6 +
        (macro - 0.5) * 5.2;
      break;
    }
    case 'plasma': {
      const cell = 1.0 - Math.abs(Math.sin(wx * 0.055 + macro * 4.1) * Math.cos(wz * 0.055 + mid * 3.6));
      h = (cell - 0.5) * 5.2 + (macro - 0.5) * 6.5;
      break;
    }
    case 'volcanic': {
      const plateau = Math.min(0.72, macro * 1.18);
      const crack = Math.pow(Math.max(0, 1.0 - Math.abs(mid * 2 - 1)), 5.0);
      h = (plateau - 0.36) * 16.5 - crack * 2.8 + (fine - 0.5) * 0.85;
      break;
    }
    default: {
      // Earth alpine rolling hills & sweeping distant mountains
      const peak = Math.pow(1.0 - Math.abs(macro * 2 - 1), 1.85);
      h = peak * 19.5 + (mid - 0.45) * 5.2 + (fine - 0.5) * 0.65 - 2.2;
      break;
    }
  }

  // Slight dramatic perimeter uplift at large distances so terrain always cradles the horizon
  return h * flatMask * profile.terrainHeight * 0.82;
}

const LANDER_X = 14;
const LANDER_Z = -30;

function createContactShadowTex(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function ridgeHeight(angle: number, profile: SurfaceWorldProfile, seed: number): number {
  const x = Math.cos(angle) * 4.5 + 11.7;
  const y = Math.sin(angle) * 4.5 - 6.3;
  const base = fbm(x, y, seed, 5);
  const fine = fbm(x * 3.4, y * 3.4, seed + 53, 3);

  switch (profile.terrainType) {
    case 'craters': {
      const ridge = 1.0 - Math.abs(base * 2 - 1);
      return (Math.pow(ridge, 1.5) * 0.65 + fine * 0.35) * profile.terrainHeight;
    }
    case 'dunes': {
      const wave = 0.5 + 0.5 * Math.sin(angle * 7.0 + base * 4.0);
      return (wave * 0.45 + base * 0.55) * profile.terrainHeight;
    }
    case 'ice': {
      const spire = Math.pow(1.0 - Math.abs(base * 2 - 1), 2.3);
      return (spire * 1.18 + fine * 0.38) * profile.terrainHeight;
    }
    case 'clouds':
      return (Math.sin(angle * 5.0 + base * 3.2) * 0.24 + base * 0.58) * profile.terrainHeight;
    case 'plasma':
      return (Math.sin(angle * 9.0 + base * 4.8) * 0.34 + fine * 0.48) * profile.terrainHeight;
    case 'volcanic':
      return (Math.min(0.86, base * 1.2) * 0.72 + Math.pow(fine, 1.6) * 0.45) * profile.terrainHeight;
    default: {
      const peak = Math.pow(1.0 - Math.abs(base * 2 - 1), 1.85);
      return (peak * 0.96 + fine * 0.34) * profile.terrainHeight;
    }
  }
}

/**
 * Builds a composite 9-part planetary Telemetry Landing Beacon / Observatory Platform
 * anchored near the landing site for unmistakable human-scale parallax.
 */
function buildLandingBeacon(
  profile: SurfaceWorldProfile,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; beaconTipMat: THREE.MeshBasicMaterial; disposables: Array<{ dispose: () => void }> } {
  const disposables: Array<{ dispose: () => void }> = [];
  const g = new THREE.Group();
  g.name = 'planetary-landing-beacon';

  const foilMat = new THREE.MeshStandardMaterial({
    color: profile.id === 'sun' ? 0xe8edf5 : 0xd4a448,
    metalness: 0.88,
    roughness: 0.30
  });
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    metalness: 0.52,
    roughness: 0.42
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262e3a,
    metalness: 0.78,
    roughness: 0.38
  });
  const accentHex =
    profile.terrainType === 'dunes' || profile.terrainType === 'volcanic'
      ? 0x38bdf8
      : profile.terrainType === 'plasma'
      ? 0x60f0ff
      : 0xffb347;
  const visorMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.4,
    metalness: 0.2,
    roughness: 0.18
  });
  const beaconTipMat = new THREE.MeshBasicMaterial({
    color: accentHex
  });
  disposables.push(foilMat, hullMat, darkMetalMat, visorMat, beaconTipMat);

  // Soft contact shadow decal seated on ground
  const shGeo = new THREE.CircleGeometry(5.6, 32);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false
  });
  const shMesh = new THREE.Mesh(shGeo, shMat);
  shMesh.position.y = 0.08;
  if (getExplorationMode(profile) === 'walk') g.add(shMesh);
  disposables.push(shGeo, shMat);

  // 1. Octagonal descent stage baseplate
  const baseGeo = new THREE.CylinderGeometry(2.15, 2.55, 1.05, 8);
  const base = new THREE.Mesh(baseGeo, foilMat);
  base.position.y = 1.65;
  g.add(base);
  disposables.push(baseGeo);

  // 2. Dark structural truss collar
  const collarGeo = new THREE.CylinderGeometry(1.75, 2.05, 0.32, 16);
  const collar = new THREE.Mesh(collarGeo, darkMetalMat);
  collar.position.y = 2.34;
  g.add(collar);
  disposables.push(collarGeo);

  // 3. Four angled landing struts + circular footpads grounded at y=0
  const strutGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.75, 8);
  const padGeo = new THREE.CylinderGeometry(0.55, 0.68, 0.18, 12);
  disposables.push(strutGeo, padGeo);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(strutGeo, darkMetalMat);
    strut.position.set(Math.cos(a) * 2.55, 1.05, Math.sin(a) * 2.55);
    strut.lookAt(Math.cos(a) * 1.4, 2.05, Math.sin(a) * 1.4);
    strut.rotateX(Math.PI / 2);
    g.add(strut);

    const pad = new THREE.Mesh(padGeo, hullMat);
    pad.position.set(Math.cos(a) * 3.15, 0.09, Math.sin(a) * 3.15);
    g.add(pad);
  }

  // 4. Cylindrical sensor/habitat module
  const bodyGeo = new THREE.CylinderGeometry(1.48, 1.56, 1.85, 20);
  const body = new THREE.Mesh(bodyGeo, hullMat);
  body.position.y = 3.42;
  g.add(body);
  disposables.push(bodyGeo);

  // 5. Glowing telemetry visor ring
  const visorGeo = new THREE.CylinderGeometry(1.53, 1.53, 0.24, 24);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.y = 3.72;
  g.add(visor);
  disposables.push(visorGeo);

  // 6. Upper dome cap
  const capGeo = new THREE.SphereGeometry(1.48, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, darkMetalMat);
  cap.position.y = 4.32;
  g.add(cap);
  disposables.push(capGeo);

  // 7. Parabolic communications dish + arm
  const dishGeo = new THREE.SphereGeometry(1.1, 18, 10, 0, Math.PI * 2, 0, 0.92);
  const dish = new THREE.Mesh(dishGeo, hullMat);
  dish.position.set(1.25, 5.25, 0.55);
  dish.rotation.set(0.55, 0.4, -0.45);
  g.add(dish);
  disposables.push(dishGeo);

  // 8. Tall beacon mast
  const mastGeo = new THREE.CylinderGeometry(0.055, 0.09, 4.4, 8);
  const mast = new THREE.Mesh(mastGeo, darkMetalMat);
  mast.position.set(-0.5, 6.4, -0.4);
  g.add(mast);
  disposables.push(mastGeo);

  // 9. Pulsing navigation beacon tip (subtle steady glow)
  const tipGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const tip = new THREE.Mesh(tipGeo, beaconTipMat);
  tip.position.set(-0.5, 8.65, -0.4);
  g.add(tip);
  disposables.push(tipGeo);

  return { group: g, beaconTipMat, disposables };
}

/**
 * Generates an angular sculpted rock/boulder geometry (never a smooth sphere!).
 */
function createRockGeometry(seed: number, spire = false): THREE.BufferGeometry {
  const geo = spire
    ? new THREE.ConeGeometry(0.85, 3.8, 6, 3)
    : new THREE.DodecahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 0.72 + fbm(vx * 2.1 + seed, vz * 2.1 - vy * 1.4, seed, 2) * 0.56;
    pos.setXYZ(i, vx * n, spire ? (vy + 1.9) * (0.85 + n * 0.25) : vy * n * 0.68, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

interface MeteorItem {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  dir: THREE.Vector3;
  speed: number;
}

export function createRealSurfaceHorizon(
  scene: THREE.Scene,
  initialProfile: SurfaceWorldProfile,
  options: {softwareGl?:boolean} = {}
): RealSurfaceHorizonHandle {
  const group = new THREE.Group();
  group.name = 'real-surface-horizon-rig';
  group.visible = false;
  scene.add(group);

  // Scoped local scene lighting for 3D rocks & landing beacon (zeroed when hidden!)
  const localSunLight = new THREE.DirectionalLight(0xfff4e0, 0);
  const localHemiLight = new THREE.HemisphereLight(0x6699dd, 0x222633, 0);
  const localLanternLight=new THREE.PointLight(0xffbe73,0,9.5,2);
  localLanternLight.visible=false;
  const localSunTarget=new THREE.Object3D();localSunTarget.name='earth-local-sun-target';
  localSunLight.target=localSunTarget;
  group.add(localSunLight,localSunTarget,localHemiLight,localLanternLight);

  const shadowTex = createContactShadowTex();

  let currentProfile = initialProfile;
  let built = false;
  let elapsed = 0;
  let disposables: Array<{ dispose: () => void }> = [];

  let atmoMat: THREE.ShaderMaterial | null = null;
  let cloudMat: THREE.ShaderMaterial | null = null;
  let auroraMat: THREE.ShaderMaterial | null = null;
  let terrainMesh: THREE.Mesh | null = null;
  let terrainMat: THREE.ShaderMaterial | null = null;
  let terrainGeo: THREE.BufferGeometry | null = null;
  let lastGridSnapX = Number.NaN;
  let lastGridSnapZ = Number.NaN;
  let ridgeMats: THREE.ShaderMaterial[] = [];
  let surfaceAmbience: ReturnType<typeof createSurfaceAmbience> | null = null;
  let earthModels: ReturnType<typeof createEarthWorldModels> | null = null;
  let earthRoadDecor: ReturnType<typeof createEarthRoadDecor> | null = null;
  let earthAtmosphere: ReturnType<typeof createEarthAtmosphereFX> | null = null;
  let earthWeatherFX: ReturnType<typeof createEarthWeatherFX> | null = null;
  const clearWeather=createEarthWeatherController('clear').state;
  const savedSceneFogColor=new THREE.Color();
  let savedSceneFogDensity:number|undefined;
  const restoreEarthFog=()=>{
    if(savedSceneFogDensity!==undefined&&scene.fog instanceof THREE.FogExp2){
      scene.fog.color.copy(savedSceneFogColor);scene.fog.density=savedSceneFogDensity;
    }
    savedSceneFogDensity=undefined;
  };
  let earthWaterMesh: THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial> | null = null;
  let earthWaterIndex: THREE.BufferAttribute | null = null;
  const earthSample = {} as EarthTerrainSample;
  const earthPigment = {r:0,g:0,b:0};
  const waterSky = new THREE.Color();
  const waterDayColor = new THREE.Color(0.48,0.73,0.74);
  const isMobileSurface=typeof window!=='undefined'&&window.matchMedia('(pointer: coarse)').matches;
  const capBudget=(budget:'low'|'medium'|'high')=>options.softwareGl?'low':isMobileSurface&&budget==='high'?'medium':budget;
  const reducedMotion = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const stormState = { strength:0, bearing:0 };
  const stormHeading = new THREE.Vector2(1,0);
  let prominenceGroup: THREE.Group | null = null;
  let propGroup: THREE.Group | null = null;
  let rockInstanced: THREE.InstancedMesh | null = null;
  let spireInstanced: THREE.InstancedMesh | null = null;
  let lastPropSnapX = Number.NaN;
  let lastPropSnapZ = Number.NaN;
  let landerGroup: THREE.Group | null = null;
  // Packed collider coordinates, radius squared; rebuilt only with the prop grid.
  const rockColliders: number[] = [];
  let beaconTipMat: THREE.MeshBasicMaterial | null = null;
  const beaconBaseColor = new THREE.Color(0xffb347);
  let meteors: MeteorItem[] = [];
  let meteorCooldown = 7.5;

  // Earth uses a deeper landscape (2.4 km across), with meter-scale
  // tessellation near the explorer and coarser deterministic distant peaks.
  let terrainSize = 1200;
  let terrainSegments = 96;
  // Rebuilding the CPU field at a 12 m snap can cause periodic frame drops
  // during fast land travel. Earth retains a denser central mesh but uses a
  // wider snap interval; other planets retain their original geometry cadence.
  const TERRAIN_STEP = 12;
  const EARTH_TERRAIN_STEP = 18;
  let terrainAxis: Float32Array<ArrayBufferLike> = new Float32Array(terrainSegments+1);
  const configureTerrain = (earth:boolean) => {
    terrainSize = earth ? 2400 : 1200;
    terrainSegments = earth ? (options.softwareGl ? 108 : 128) : 96;
    const near = earth ? 0.040 : 0.115;
    terrainAxis = Float32Array.from({length:terrainSegments+1},(_,i)=>{
      const t=i*2/terrainSegments-1;
      return terrainSize*.5 * (near*t + (1-near)*t*t*t);
    });
  };
  const PROP_CELL = 24;
  const PROP_RADIUS_CELLS = 9; // ~216 m radius populated around walker

  const dayZenith = new THREE.Color();
  const dayHorizon = new THREE.Color();
  const duskZenith = new THREE.Color();
  const duskHorizon = new THREE.Color();
  const nightZenith = new THREE.Color();
  const nightHorizon = new THREE.Color();
  const mieCol = new THREE.Color();
  const mixZenith = new THREE.Color();
  const mixHorizon = new THREE.Color();
  const cloudMix = new THREE.Color();
  const terrainMix = new THREE.Color();
  const groundMix = new THREE.Color();
  const highMix = new THREE.Color();

  const rebuildWaterIndices = () => {
    if (!terrainGeo || !earthWaterMesh || !earthWaterIndex) return;
    const src = terrainGeo.index!.array;
    const target = earthWaterIndex.array;
    const p = terrainGeo.attributes.position;
    let count=0;
    // Only draw triangles touching water; interpolated terrain depth clips the
    // exact shoreline in the fragment shader, so ground and water share topology.
    for (let i=0;i<src.length;i+=3) {
      const a=src[i],b=src[i+1],c=src[i+2];
      if (Math.min(p.getY(a),p.getY(b),p.getY(c))>=EARTH_WATER_LEVEL-0.002) continue;
      target[count++]=a;target[count++]=b;target[count++]=c;
    }
    earthWaterIndex.needsUpdate=true;
    earthWaterMesh.geometry.setDrawRange(0,count);
  };

  const rebuildTerrainGeometry = (centerSnapX: number, centerSnapZ: number) => {
    if (!terrainGeo) return;
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const profileSeed = worldSeed(currentProfile.id);
    const col = terrainGeo.attributes.color as THREE.BufferAttribute;
    const biome = terrainGeo.attributes.biome as THREE.BufferAttribute;
    const earthSurface = terrainGeo.attributes.earthSurface as THREE.BufferAttribute;
    const isEarth = currentProfile.id === 'earth';

    const baseCol = _tmpColor.setRGB(...currentProfile.groundColorDay);
    const midCol = _tmpColorB.setRGB(...currentProfile.terrainColorDay);
    const peakCol = _tmpColorC.copy(midCol);
    if (currentProfile.id === 'earth') peakCol.setRGB(0.86, 0.90, 0.95);
    else if (currentProfile.id === 'pluto') peakCol.setRGB(0.84, 0.92, 0.98);
    else if (currentProfile.id === 'mars') peakCol.setRGB(0.80, 0.44, 0.28);
    else if (currentProfile.id === 'venus') peakCol.setRGB(0.86, 0.44, 0.14);
    else if (currentProfile.id === 'sun') peakCol.setRGB(1.0, 0.88, 0.42);
    else peakCol.multiplyScalar(1.38);

    let idx = 0;
    for (let iz = 0; iz <= terrainSegments; iz++) {
      const lz = terrainAxis[iz];
      const wz = centerSnapZ + lz;
      for (let ix = 0; ix <= terrainSegments; ix++) {
        const lx = terrainAxis[ix];
        const wx = centerSnapX + lx;
        if (isEarth) {
          const field=sampleEarthTerrain(wx,wz,earthSample);
          pos.setXYZ(idx,lx,field.height,lz);
          const detail=smoothNoise(wx*.038,wz*.038,117);
          const pigment=earthTerrainPigment(field,detail,earthPigment);
          col.setXYZ(idx,pigment.r,pigment.g,pigment.b);
          biome.setXYZW(idx,field.grassDensity,field.rockiness,field.snow,field.trailWeight);
          earthSurface.setXYZW(idx,field.roadWeight,field.roadShoulder,field.forestFloor,field.roadMoss);
          idx++;
          continue;
        }
        const h = terrainHeightAt(wx, wz, currentProfile);
        // Subtle horizon bowl dip past 400m so planetary curvature feels palpable!
        const dist = Math.hypot(lx, lz);
        const curveDip = dist > 280 ? Math.pow((dist - 280) / 360, 2) * 16.0 : 0;
        pos.setXYZ(idx, lx, h - curveDip, lz);

        const normH = THREE.MathUtils.clamp((h + 4.5) / 17.5, 0, 1);
        const r =
          normH < 0.55
            ? THREE.MathUtils.lerp(baseCol.r, midCol.r, normH / 0.55)
            : THREE.MathUtils.lerp(midCol.r, peakCol.r, (normH - 0.55) / 0.45);
        const g =
          normH < 0.55
            ? THREE.MathUtils.lerp(baseCol.g, midCol.g, normH / 0.55)
            : THREE.MathUtils.lerp(midCol.g, peakCol.g, (normH - 0.55) / 0.45);
        const b =
          normH < 0.55
            ? THREE.MathUtils.lerp(baseCol.b, midCol.b, normH / 0.55)
            : THREE.MathUtils.lerp(midCol.b, peakCol.b, (normH - 0.55) / 0.45);
        const patchNoise = smoothNoise(wx * 0.019, wz * 0.019, profileSeed + 107);
        const shade = 0.84 + patchNoise * 0.32;
        col.setXYZ(idx, r * shade, g * shade, b * shade);
        biome.setXYZW(idx,0,0,0,0);
        earthSurface.setXYZW(idx,0,0,0,0);
        idx++;
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    biome.needsUpdate = true;
    earthSurface.needsUpdate=true;
    terrainGeo.computeVertexNormals();
    terrainGeo.computeBoundingSphere();
    rebuildWaterIndices();
  };

  const rebuildPropsAround = (snapCellX: number, snapCellZ: number) => {
    if (!rockInstanced || !spireInstanced) return;
    const seed = worldSeed(currentProfile.id);
    const isGas = currentProfile.terrainType === 'clouds';
    const isPlasma = currentProfile.terrainType === 'plasma';
    rockColliders.length = 0;
    const maxRocks = rockInstanced.instanceMatrix.count;
    const maxSpires = spireInstanced.instanceMatrix.count;
    let rCount = 0;
    let sCount = 0;

    const baseTint = _tmpColor.setRGB(...currentProfile.terrainColorDay);
    const altTint = _tmpColorB.setRGB(...currentProfile.groundColorDay);

    for (let cz = snapCellZ - PROP_RADIUS_CELLS; cz <= snapCellZ + PROP_RADIUS_CELLS; cz++) {
      for (let cx = snapCellX - PROP_RADIUS_CELLS; cx <= snapCellX + PROP_RADIUS_CELLS; cx++) {
        const hPick = hash2(cx, cz, seed + 201);
        if (hPick < 0.24) continue; // Keep open sightlines
        const wx = (cx + 0.12 + hash2(cx, cz, seed + 17) * 0.76) * PROP_CELL;
        const wz = (cz + 0.12 + hash2(cx, cz, seed + 31) * 0.76) * PROP_CELL;

        // Keep spawn corridor and landing beacon clear!
        if (Math.hypot(wx, wz) < 8.5) continue;
        if (Math.hypot(wx - LANDER_X, wz - LANDER_Z) < 10.5) continue;

        const gy = terrainHeightAt(wx, wz, currentProfile);
        const isSpire =
          (currentProfile.terrainType === 'ice' ||
            currentProfile.terrainType === 'volcanic' ||
            isPlasma) &&
          hPick > 0.78;

        if (isGas) {
          // Sparse atmospheric wisps, never solid collision surfaces.
          if (hPick < 0.88 || rCount >= maxRocks) continue;
          const sc = 0.8 + hash2(cx, cz, seed + 59) * 1.4;
          _dummyObj.position.set(wx, gy - 0.6, wz);
          _dummyObj.rotation.set(0, hash2(cx, cz, seed + 73) * Math.PI * 2, 0);
          _dummyObj.scale.set(sc * 2.4, sc * 0.35, sc * 1.8);
          _dummyObj.updateMatrix();
          rockInstanced.setMatrixAt(rCount, _dummyObj.matrix);
          rockInstanced.setColorAt(rCount, _tmpColorC.copy(baseTint).lerp(altTint, 0.35));
          rCount++;
          continue;
        }

        if (isSpire && sCount < maxSpires) {
          const sc = 0.65 + hash2(cx, cz, seed + 89) * 1.9;
          _dummyObj.position.set(wx, gy - 0.45 * sc, wz);
          _dummyObj.rotation.set(
            (hash2(cx, cz, seed + 41) - 0.5) * 0.28,
            hash2(cx, cz, seed + 53) * Math.PI * 2,
            (hash2(cx, cz, seed + 61) - 0.5) * 0.28
          );
          _dummyObj.scale.set(sc * (0.7 + hash2(cx, cz, seed + 71) * 0.5), sc, sc * 0.85);
          _dummyObj.updateMatrix();
          spireInstanced.setMatrixAt(sCount, _dummyObj.matrix);
          const shade = 0.78 + hash2(cx, cz, seed + 97) * 0.42;
          _tmpColorC.copy(baseTint).multiplyScalar(shade);
          if (isPlasma) _tmpColorC.setRGB(1.0, 0.56 + hash2(cx, cz, seed + 211) * 0.2, 0.14);
          spireInstanced.setColorAt(sCount, _tmpColorC);
          if (getExplorationMode(currentProfile) === 'walk') rockColliders.push(wx, wz, (sc * 0.56 + 0.30) ** 2);
          sCount++;
        } else if (rCount < maxRocks) {
          const sc = 0.42 + Math.pow(hash2(cx, cz, seed + 109), 1.9) * 3.1;
          _dummyObj.position.set(wx, gy - sc * 0.22, wz);
          _dummyObj.rotation.set(
            (hash2(cx, cz, seed + 113) - 0.5) * 0.5,
            hash2(cx, cz, seed + 127) * Math.PI * 2,
            (hash2(cx, cz, seed + 139) - 0.5) * 0.5
          );
          _dummyObj.scale.set(
            sc * (0.85 + hash2(cx, cz, seed + 149) * 0.35),
            sc * (0.65 + hash2(cx, cz, seed + 157) * 0.55),
            sc * (0.85 + hash2(cx, cz, seed + 163) * 0.35)
          );
          _dummyObj.updateMatrix();
          rockInstanced.setMatrixAt(rCount, _dummyObj.matrix);
          const t = hash2(cx, cz, seed + 173);
          const shade = 0.68 + t * 0.56;
          _tmpColorC.copy(baseTint).lerp(altTint, t * 0.5).multiplyScalar(shade);
          rockInstanced.setColorAt(rCount, _tmpColorC);
          if (sc > 0.72 && getExplorationMode(currentProfile) === 'walk') rockColliders.push(wx, wz, (sc * 0.87 + 0.28) ** 2);
          rCount++;
        }
      }
    }

    rockInstanced.count = rCount;
    rockInstanced.instanceMatrix.needsUpdate = true;
    if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
    rockInstanced.computeBoundingSphere();

    spireInstanced.count = sCount;
    spireInstanced.instanceMatrix.needsUpdate = true;
    if (spireInstanced.instanceColor) spireInstanced.instanceColor.needsUpdate = true;
    spireInstanced.computeBoundingSphere();
  };

  const clear = () => {
    earthModels?.dispose(); earthModels=null;
    earthRoadDecor?.dispose(); earthRoadDecor=null;
    localSunLight.castShadow=false;localSunLight.shadow.map?.dispose();localSunLight.shadow.map=null;
    earthAtmosphere?.dispose(); earthAtmosphere=null;
    earthWeatherFX?.dispose();earthWeatherFX=null;
    restoreEarthFog();
    earthWaterMesh=null; earthWaterIndex=null;
    surfaceAmbience?.dispose();
    surfaceAmbience=null;
    const keepLights = new Set<THREE.Object3D>([localSunLight,localSunTarget,localHemiLight,localLanternLight]);
    for (let i = group.children.length - 1; i >= 0; i--) {
      if (!keepLights.has(group.children[i])) {
        group.remove(group.children[i]);
      }
    }
    for (const d of disposables) d.dispose();
    disposables = [];
    atmoMat = null;
    cloudMat = null;
    auroraMat = null;
    terrainMesh = null;
    terrainMat = null;
    terrainGeo = null;
    rockColliders.length = 0;
    ridgeMats = [];
    prominenceGroup = null;
    propGroup = null;
    rockInstanced = null;
    spireInstanced = null;
    landerGroup = null;
    beaconTipMat = null;
    meteors = [];
    meteorCooldown = 7.5;
    lastGridSnapX = Number.NaN;
    lastGridSnapZ = Number.NaN;
    lastPropSnapX = Number.NaN;
    lastPropSnapZ = Number.NaN;
  };

  const build = (profile: SurfaceWorldProfile) => {
    clear();
    built = true;
    currentProfile = profile;
    const isEarth=profile.id==='earth';
    configureTerrain(isEarth);
    dayZenith.setRGB(...profile.rayleighZenith);
    dayHorizon.setRGB(...profile.rayleighHorizon);
    duskZenith.setRGB(...profile.duskZenith);
    duskHorizon.setRGB(...profile.duskHorizon);
    nightZenith.setRGB(...profile.nightZenith);
    nightHorizon.setRGB(...profile.nightHorizon);
    mieCol.setRGB(...profile.mieColor);

    // 1. MASSIVE TRANSLUCENT Physical Rayleigh + Mie Atmospheric Dome (r = 1550 m)
    // Includes authentic Belt of Venus anti-solar twilight arch & night airglow!
    if (isEarth) {
      earthAtmosphere=createEarthAtmosphereFX(group,{quality:options.softwareGl?'low':'high',coverage:.48});
      earthWeatherFX=createEarthWeatherFX(group,{quality:options.softwareGl?'low':'high'});
    } else {
    const atmoGeo = new THREE.SphereGeometry(1550, 64, 40);
    atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.3, -1) },
        uZenithColor: { value: dayZenith.clone() },
        uHorizonColor: { value: dayHorizon.clone() },
        uMieColor: { value: mieCol.clone() },
        uMiePower: { value: profile.miePower },
        uAtmoDensity: { value: profile.atmoDensity },
        uAtmoAlpha: { value: 0.72 },
        uDuskFactor: { value: 0.5 },
        uLightning: { value: 0 },
        uStormHeading: { value: stormHeading }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uMieColor;
        uniform float uMiePower;
        uniform float uAtmoDensity;
        uniform float uAtmoAlpha;
        uniform float uDuskFactor;
        uniform float uLightning;
        uniform vec2 uStormHeading;
        varying vec3 vDir;

        void main() {
          if (uAtmoDensity < 0.06) discard;
          vec3 d = normalize(vDir);
          if (d.y < -0.18) discard;
          float elev = max(0.0, d.y);

          // Rayleigh optical depth exponential gradient: dense atmospheric band along horizon,
          // opening cleanly at zenith so REAL Sun, Saturn rings, Moon, Milky Way & galaxies shine!
          float horizonBand = exp(-elev * 3.85);
          float softGrad = pow(1.0 - elev, 2.0);
          vec3 col = mix(uZenithColor, uHorizonColor, max(horizonBand, softGrad * 0.65));

          // Mie forward scattering around the REAL 3D Sun (blue on Mars, golden on Earth!)
          vec3 sDir = normalize(uSunDir);
          float sunDot = max(0.0, dot(d, sDir));
          float tightHalo = pow(sunDot, uMiePower * 1.9) * (0.45 + horizonBand * 0.85);
          float broadGlow = pow(sunDot, max(2.0, uMiePower * 0.55)) * horizonBand * 0.55;
          col += uMieColor * (tightHalo * 1.05 + broadGlow) * clamp(uAtmoDensity, 0.04, 1.4);

          // Belt of Venus (subtle pink-violet anti-solar arch during twilight!)
          float antiSun = max(0.0, dot(d, -sDir));
          float venusBand = exp(-pow((elev - 0.12) / 0.10, 2.0)) * pow(antiSun, 1.8) * uDuskFactor;
          col += vec3(0.58, 0.30, 0.52) * venusBand * clamp(uAtmoDensity, 0.0, 1.0) * 0.55;

          // Subtle lightning flashes inside Venus / Jupiter storm decks
          if (uLightning > 0.01) {
            vec2 horizontal = normalize(d.xz+vec2(.00001));
            float region=pow(max(0.0,dot(horizontal,uStormHeading)),20.0);
            float lowCloud=exp(-pow((elev-.21)/.23,2.0));
            col += vec3(0.75,0.87,1.0)*uLightning*region*lowCloud*.65;
          }

          float alpha = uAtmoAlpha * (0.28 + horizonBand * 0.72) * clamp(uAtmoDensity, 0.0, 1.25);
          alpha += (tightHalo * 0.34 + broadGlow * 0.18 + venusBand * 0.22);
          alpha *= smoothstep(-0.18, 0.02, d.y);
          alpha = clamp(alpha, 0.0, 0.89);
          if (alpha < 0.004) discard;

          gl_FragColor = vec4(col, alpha);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    atmoMesh.renderOrder = 2;
    atmoMesh.visible = profile.atmoDensity >= .06;
    atmoMesh.frustumCulled = false;
    group.add(atmoMesh);
    disposables.push(atmoGeo, atmoMat);
    }

    // 2. Layered Drifting Volumetric FBM Clouds (r = 1180 m)
    if (!isEarth && profile.cloudCoverage > 0.01) {
      const cGeo = new THREE.SphereGeometry(1180, 48, 22, 0, Math.PI * 2, 0, Math.PI * 0.49);
      cloudMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCoverage: { value: profile.cloudCoverage },
          uCloudColor: { value: new THREE.Color(...profile.cloudColorDay) },
          uSunDir: { value: new THREE.Vector3(0, 0.3, -1) },
          uOpacity: { value: 0.78 },
          uCloudBands: { value: profile.terrainType === 'clouds' ? 1 : 0 },
          uLightning: { value: 0 },
          uStormHeading: { value: stormHeading }
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uCoverage;
          uniform vec3 uCloudColor;
          uniform vec3 uSunDir;
          uniform float uOpacity;
          uniform float uCloudBands;
          uniform float uLightning;
          uniform vec2 uStormHeading;
          varying vec3 vDir;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise(p);
              p *= 2.08;
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec3 d = normalize(vDir);
            if (d.y < 0.035) discard;
            vec2 uv = d.xz / (d.y + 0.16) * 1.5;
            uv.x += uTime;
            uv.x+=uCloudBands*.38*sin(uv.y*2.8-uTime*.65);
            uv.y+=uCloudBands*.20*sin(uv.x*1.1+uTime*.37);
            float n = fbm(uv);
            float n2 = fbm(uv * 2.35 - vec2(uTime * 0.45, 0.22));
            float density = smoothstep(1.0 - uCoverage * 1.08, 1.0 - uCoverage * 0.22, n * 0.72 + n2 * 0.34);
            float horizonFade = smoothstep(0.035, 0.20, d.y);
            float sunRim = pow(max(0.0, dot(d, normalize(uSunDir))), 5.0) * 0.65;
            vec3 col = uCloudColor * (0.84 + sunRim + n2 * 0.24);
            float lanes=.76+.24*sin(uv.y*3.7+n*4.9);
            density*=mix(1.0,lanes,uCloudBands*.72);
            float region=pow(max(0.0,dot(normalize(d.xz+vec2(.00001)),uStormHeading)),17.0);
            float stormGlow=uLightning*region*exp(-pow((d.y-.22)/.26,2.0));
            col+=vec3(.73,.82,1.0)*stormGlow*(.22+.58*density);
            float alpha = density * horizonFade * uOpacity;
            if (alpha < 0.008) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false
      });
      const cMesh = new THREE.Mesh(cGeo, cloudMat);
      cMesh.scale.y = profile.cloudHeight * 0.58;
      cMesh.renderOrder = 3;
      cMesh.frustumCulled = false;
      group.add(cMesh);
      disposables.push(cGeo, cloudMat);
    }

    // 3. Undulating Dual Aurora Borealis Curtains (Earth, Jupiter, Saturn, Uranus, Neptune)
    const auraPalette: [string, string] | null =
      profile.hasAurora && profile.auroraColors
        ? profile.auroraColors
        : profile.id === 'uranus' || profile.id === 'neptune'
        ? ['#38bdf8', '#818cf8']
        : null;
    if (!isEarth && auraPalette) {
      const aGeo = new THREE.CylinderGeometry(920, 920, 290, 72, 1, true, Math.PI * 0.48, Math.PI * 1.04);
      auroraMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(auraPalette[0]) },
          uColorB: { value: new THREE.Color(auraPalette[1]) },
          uOpacity: { value: 0 }
        },
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float ripple=sin(uv.x*16.0+uTime*.18)*58.0+sin(uv.x*38.0-uTime*.11)*18.0;
            p.x += ripple;
            p.z += cos(uv.x*12.0-uTime*.12)*44.0;
            p.y += sin(uv.x*14.0+uTime*.21)*28.0*sin(uv.y*3.14159);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float wave = 0.5 + 0.5 * sin(vUv.x * 38.0 + uTime * 0.62 + sin(vUv.x * 14.0 - uTime * 0.28) * 2.2);
            float curtain = pow(wave, 2.0) * (0.65 + 0.35 * sin(vUv.x * 92.0 - uTime * 1.05));
            float vertFade = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.48);
            float edgeFade = sin(vUv.x * 3.14159);
            vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.85, vUv.y));
            float alpha = curtain * vertFade * edgeFade * uOpacity;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col * 1.38, alpha);
          }
        `,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        fog: false
      });
      const aurora = new THREE.Mesh(aGeo, auroraMat);
      aurora.position.y = 330;
      aurora.rotation.y = Math.PI * 0.5;
      aurora.renderOrder = 4;
      group.add(aurora);
      const secondCurtain = new THREE.Mesh(aGeo,auroraMat);
      secondCurtain.rotation.y=-Math.PI*.42;
      secondCurtain.position.y=265;
      secondCurtain.scale.set(.83,.66,.83);
      secondCurtain.renderOrder=4;
      group.add(secondCurtain);
      disposables.push(aGeo, auroraMat);
    }

    // 4. Towering Solar Prominence Arches (only on the Sun!)
    if (profile.hasProminences) {
      prominenceGroup = new THREE.Group();
      const arches = [
        { rotY: 0.22, r: 440, tube: 18, y: -45, col: 0xffa630 },
        { rotY: -1.18, r: 530, tube: 22, y: -62, col: 0xff5a12 },
        { rotY: 2.15, r: 380, tube: 14, y: -32, col: 0xffcf60 }
      ];
      for (const ac of arches) {
        const tg = new THREE.TorusGeometry(ac.r, ac.tube, 10, 48, Math.PI);
        const tm = new THREE.MeshBasicMaterial({
          color: ac.col,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          fog: false
        });
        const m = new THREE.Mesh(tg, tm);
        m.position.set(Math.sin(ac.rotY) * 580, ac.y, -Math.cos(ac.rotY) * 580);
        m.rotation.y = ac.rotY + 0.35;
        m.renderOrder = 4;
        prominenceGroup.add(m);
        disposables.push(tg, tm);
      }
      group.add(prominenceGroup);
    }

    // 5. Ambient Upper-Sky Shooting-Star Meteors (5 reusable streaks!)
    const meteorGeo = new THREE.CylinderGeometry(0.18, 2.2, 85, 6);
    meteorGeo.rotateX(Math.PI / 2);
    const meteorMat = new THREE.MeshBasicMaterial({
      color: 0xe6f4ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    disposables.push(meteorGeo, meteorMat);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(meteorGeo, meteorMat.clone());
      m.visible = false;
      m.renderOrder = 4;
      group.add(m);
      disposables.push(m.material as THREE.Material);
      meteors.push({
        mesh: m,
        active: false,
        life: 0,
        maxLife: 1.0,
        dir: new THREE.Vector3(1, -0.3, 0).normalize(),
        speed: 420
      });
    }

    // 6. HIGH-DETAIL WALKABLE DISPLACED TERRAIN (1200×1200 m, seamlessly wraps!)
    const plane = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegments, terrainSegments);
    plane.rotateX(-Math.PI / 2);
    const vertCount = plane.attributes.position.count;
    (plane.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    plane.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('biome', new THREE.BufferAttribute(new Float32Array(vertCount * 4), 4).setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('earthSurface',new THREE.BufferAttribute(new Float32Array(vertCount*4),4).setUsage(THREE.DynamicDrawUsage));
    terrainGeo = plane;

    const earthAtlas=isEarth?createEarthTerrainTextureAtlas(options.softwareGl?256:512,options.softwareGl?2:8):null;
    if(earthAtlas)disposables.push(earthAtlas);
    terrainMat = new THREE.ShaderMaterial({
      defines:isEarth?{EARTH_TEXTURES:1}:{},
      uniforms: {
        uPavingColor:{value:earthAtlas?.materials.paving.color??null},uPavingNR:{value:earthAtlas?.materials.paving.normalRoughness??null},
        uMeadowColor:{value:earthAtlas?.materials.meadow.color??null},uMeadowNR:{value:earthAtlas?.materials.meadow.normalRoughness??null},
        uForestColor:{value:earthAtlas?.materials.forest.color??null},uForestNR:{value:earthAtlas?.materials.forest.normalRoughness??null},
        uGraniteColor:{value:earthAtlas?.materials.granite.color??null},uGraniteNR:{value:earthAtlas?.materials.granite.normalRoughness??null},
        uEarthColor:{value:earthAtlas?.materials.earth.color??null},uEarthNR:{value:earthAtlas?.materials.earth.normalRoughness??null},
        uLocalSunShadowMap:{value:null},uLocalSunShadowMatrix:{value:localSunLight.shadow.matrix},
        uLocalSunShadowSize:{value:new THREE.Vector2(1,1)},
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.35, -1) },
        uFogColor: { value: dayHorizon.clone() },
        uFogStrength: { value: profile.horizonFogStrength },
        uLightFactor: { value: 1.0 },
        uAmbientTint: { value: new THREE.Color(...profile.groundColorNight) },
        uWalkOffset: { value: new THREE.Vector2(0, 0) },
        uIsPlasma: { value: profile.terrainType === 'plasma' ? 1.0 : 0.0 },
        uIsVolcanic: { value: profile.terrainType === 'volcanic' ? 1.0 : 0.0 },
        uIsIce: { value: profile.terrainType === 'ice' ? 1.0 : 0.0 },
        uIsCloud: { value: profile.terrainType === 'clouds' ? 1.0 : 0.0 },
        uAirless: { value: profile.atmoDensity < 0.06 ? 1.0 : 0.0 },
        uEarth: { value: isEarth ? 1.0 : 0.0 },
        uEarthSunColor: { value: new THREE.Color(1,.96,.87) },
        uEarthNight: { value: 0.0 },
        uEarthLantern:{value:0},uLanternHeight:{value:0},uEarthMoonDir:{value:new THREE.Vector3(-.48,.36,-.80)},
        uEarthWet:{value:0},uEarthRain:{value:0},uEarthSnowCover:{value:0},uEarthVisibility:{value:1400},uEarthWeatherFog:{value:0},uEarthDetail:{value:1},
        uObserverHeight:{value:1.75},uWalkDelta:{value:new THREE.Vector2()},
        uCloudShadow: { value: 1.0 }
      },
      vertexShader: `
        attribute vec3 color;
        attribute vec4 biome;
        attribute vec4 earthSurface;
        varying vec4 vBiome;
        varying vec4 vEarthSurface;
        #ifdef EARTH_NATIVE_SHADOW
        uniform mat4 uLocalSunShadowMatrix;
        varying vec4 vEarthShadow;
        #endif
        varying vec3 vColor;
        varying vec3 vNormalLocal;
        varying vec3 vLocalPos;
        void main() {
          vColor = color;
          vBiome = biome;
          vEarthSurface=earthSurface;
          #ifdef EARTH_NATIVE_SHADOW
          vEarthShadow=uLocalSunShadowMatrix*modelMatrix*vec4(position,1.);
          #endif
          vNormalLocal = normalize(normal);
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogStrength;
        uniform float uLightFactor;
        uniform vec3 uAmbientTint;
        uniform vec2 uWalkOffset;
        uniform float uIsPlasma;
        uniform float uIsVolcanic;
        uniform float uIsIce;
        uniform float uIsCloud;
        uniform float uAirless;
        uniform float uEarth;
        uniform vec3 uEarthSunColor;
        uniform float uEarthNight;
        uniform float uEarthLantern;uniform float uLanternHeight;uniform vec3 uEarthMoonDir;
        uniform float uEarthWet;
        uniform float uEarthRain;
        uniform float uEarthSnowCover;
        uniform float uEarthVisibility;
        uniform float uEarthWeatherFog;
        uniform float uEarthDetail;
        uniform float uObserverHeight;
        uniform vec2 uWalkDelta;
        uniform float uCloudShadow;
        varying vec4 vBiome;
        varying vec4 vEarthSurface;
        #ifdef EARTH_NATIVE_SHADOW
        uniform highp sampler2DShadow uLocalSunShadowMap;
        uniform vec2 uLocalSunShadowSize;
        varying vec4 vEarthShadow;
        float localEarthShadow(){
          vec3 p=vEarthShadow.xyz/max(.00001,vEarthShadow.w);
          if(p.x<.001||p.x>.999||p.y<.001||p.y>.999||p.z<0.||p.z>1.)return 1.;
          p.z-=.00045;
          vec2 px=1./uLocalSunShadowSize;
          return .25*(texture(uLocalSunShadowMap,vec3(p.xy+px*vec2(-.55,-.55),p.z))+
                      texture(uLocalSunShadowMap,vec3(p.xy+px*vec2(.55,-.55),p.z))+
                      texture(uLocalSunShadowMap,vec3(p.xy+px*vec2(-.55,.55),p.z))+
                      texture(uLocalSunShadowMap,vec3(p.xy+px*vec2(.55,.55),p.z)));
        }
        #endif
        varying vec3 vColor;
        varying vec3 vNormalLocal;
        varying vec3 vLocalPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        ${EARTH_TERRAIN_DETAIL_GLSL}

        void main() {
          vec2 wuv = vLocalPos.xz + uWalkOffset;
          float micro = noise(wuv * 0.42 + vec2(uTime * uIsPlasma * 0.32, 0.0));
          float grit = noise(wuv * 1.9 - vec2(0.0, uTime * uIsPlasma * 0.22));
          float footprint = max(length(dFdx(wuv)), length(dFdy(wuv)));
          float gritWeight = 1.0 - smoothstep(0.18, 0.75, footprint);
          float regolith = mix(0.5, grit, gritWeight);
          float detail = 0.78 + micro * 0.30 + regolith * 0.18;

          vec3 n = normalize(vNormalLocal);
          // Filtered micro-relief light response rather than a flat color overlay.
          float bump = (regolith - 0.5) * 0.24 * gritWeight;
          n = normalize(n + vec3(bump, 0.0, -bump));
          float pebble = noise(wuv * 4.7 + 2.0);
          detail *= 1.0 - (1.0 - smoothstep(0.07, 0.22, pebble)) * 0.18 * gritWeight;
          vec3 sDir = normalize(uSunDir);
          float ndl = max(0.0, dot(n, sDir));
          float diffuse = mix(mix(0.24, 0.045, uAirless), 1.18, ndl) * uLightFactor;

          // Subtle crisp specular glint on nitrogen ice / Earth snow
          vec3 col = vColor * detail * diffuse + uAmbientTint * (0.45 + (1.0 - uLightFactor) * 0.65);

          if (uEarth > 0.5) {
            // Smooth material gradients from the true terrain/biome mesh.
            // Near grain measures centimetres, never the large repeating
            // metre-scale value-noise blobs used by rocky alien regolith.
            float coarse=noise(wuv*.018+19.0);
            float detailWeight=1.0-smoothstep(.024,.13,footprint);
            float grain=0.0;
            if(detailWeight>.02){
              float tiny=noise(wuv*(uEarthDetail>.4?19.0:11.0)+8.3);
              grain=(tiny-.5)*.050*detailWeight;
            }
            vec3 smoothN=normalize(vNormalLocal);
            vec3 face=normalize(cross(dFdx(vLocalPos),dFdy(vLocalPos)));
            if(dot(face,smoothN)<0.0)face=-face;
            vec3 artN=normalize(mix(smoothN,face,.20*vBiome.y));
            float sunFacing=max(0.0,dot(artN,sDir));
            // Soft outdoor bounce keeps the green meadow luminous without
            // washing out the natural sunlit and shadowed slopes.
            float formLight=.64+.36*sunFacing;
            float shade=clamp(.84+.16*uCloudShadow,0.0,1.0);
            vec3 terrainAlbedo=vColor*(.97+coarse*.055+grain);
            // Exposed mineral on steep faces is neutral slate/granite,
            // not fluorescent green or purple. Walking trails keep warm soil.
            float exposed=smoothstep(.18,.62,1.0-artN.y)*vBiome.y*(1.0-vBiome.w);
            vec3 granite=vec3(.55,.57,.59)*(1.0+grain*.6);
            terrainAlbedo=mix(terrainAlbedo,granite,exposed*.55);
            float turf=vBiome.x*(1.0-vBiome.w);
            terrainAlbedo+=vec3(.015,.027,.012)*max(0.0,grain*10.0)*turf;
            // A very fine, filtered warm mineral fleck on compacted dirt.
            terrainAlbedo+=vec3(.035,.029,.024)*max(0.0,grain*12.0)*vBiome.w;
            // Layered earth pigment and material relief. All detail is derived
            // from continuous world coordinates and filtered against pixel footprint.
            EarthGroundDetail groundDetail=earthGroundDetail(wuv,terrainAlbedo,artN,vBiome,footprint,uEarthDetail,vEarthSurface,uEarthWet,uEarthSnowCover,uEarthRain,uTime);
            terrainAlbedo=groundDetail.albedo;
            artN=groundDetail.normal;
            sunFacing=max(0.0,dot(artN,sDir));
            formLight=.64+.36*sunFacing;
            // Rain-darkened soil and local water film on level compacted surfaces.
            float wet=uEarthWet*(.46+.54*(1.0-vBiome.x))*(1.-groundDetail.snowMask*.8);
            terrainAlbedo*=mix(1.0,.60,wet);
            terrainAlbedo*=1.-groundDetail.wetFilm*.23;
            #ifdef EARTH_NATIVE_SHADOW
            shade*=mix(.43,1.,localEarthShadow());
            #endif
            vec3 pigment=terrainAlbedo*formLight*shade;
            float daylight=mix(.78,1.12,smoothstep(.04,.98,uLightFactor));
            col=pigment*daylight*mix(vec3(1.0),uEarthSunColor,.16)+vec3(.022,.031,.018)*(1.0-formLight);
            vec2 localXZ=vLocalPos.xz+uWalkDelta;
            if(wet>.005){
              vec3 eyeDir=normalize(vec3(-localXZ.x,uObserverHeight-vLocalPos.y,-localXZ.y));
              float exponent=mix(66.,10.,groundDetail.roughness);
              float wetSpec=pow(max(0.0,dot(reflect(-sDir,artN),eyeDir)),exponent)*smoothstep(.76,1.0,artN.y);
              float fresnel=pow(1.-max(0.,dot(eyeDir,artN)),4.);
              col+=vec3(.21,.25,.26)*wetSpec*wet*(.26+.74*vBiome.w);
              // Sky reflection on actual road/soil water film is visible even
              // under the cloud deck, with a broad Fresnel rather than noise.
              vec3 wetSky=mix(uFogColor,vec3(.56,.65,.69),.28);
              float filmMix=groundDetail.wetFilm*(.12+.53*fresnel);
              col=mix(col,wetSky*(.70+.14*wetSpec),filmMix);
              col+=vec3(.18,.24,.28)*groundDetail.rainRipple;
              col+=vec3(.029,.045,.065)*groundDetail.wetFilm*(1.-fresnel);
            }
            // Moonlit ink-and-lavender, retaining enough contrast to navigate.
            vec3 moonDir=normalize(uEarthMoonDir);
            float moonFacing=max(0.0,dot(artN,moonDir));
            vec3 nightCol=pigment*vec3(.21,.27,.42)*(.64+.36*moonFacing);
            nightCol+=vec3(.016,.023,.048)*(.70+.30*coarse);
            col=mix(col,nightCol,uEarthNight);
            // Snow scatters sky light in both day and moonlight; preserve
            // terrain form and road traces instead of bleaching all detail.
            col+=vec3(.035,.052,.075)*groundDetail.snowMask*(1.-sunFacing)*(.28+.72*(1.-uEarthNight));
            // The collected handheld lantern illuminates real local terrain,
            // falling off with distance and surface angle, not a screen tint.
            vec3 lampVector=vec3(-localXZ.x,uLanternHeight-vLocalPos.y,-localXZ.y);
            float lampDist=length(lampVector);
            float lampFall=(1.0-smoothstep(1.0,8.5,lampDist))/(1.0+lampDist*.23);
            float lampFacing=.25+.75*max(0.0,dot(artN,normalize(lampVector)));
            col+=terrainAlbedo*vec3(1.0,.64,.30)*lampFall*lampFacing*uEarthLantern*mix(.21,1.48,uEarthNight);
          }
          if (uIsIce > 0.5) {
            float spark = pow(grit * micro, 3.0) * (0.4 + ndl * 0.9);
            col += vec3(0.75, 0.92, 1.0) * spark * 0.65;
          }
          if (uIsVolcanic > 0.5) {
            float vein = smoothstep(0.66, 0.82, micro * (1.0 - grit * 0.35));
            col += vec3(1.0, 0.34, 0.05) * vein * (0.45 + 0.25 * sin(uTime * 1.8));
          }
          if (uIsCloud > 0.5) {
            vec2 wind = wuv * 0.022 + vec2(uTime * 0.08, -uTime * 0.035);
            float turbulence = noise(wind) * 0.58 + noise(wind * 2.1 + 11.0) * 0.28 + noise(wind * 4.3 - 5.0) * 0.14;
            float bands = 0.5 + 0.5 * sin(wind.y * 3.4 + turbulence * 5.0);
            col = vColor * (0.52 + turbulence * 0.65 + bands * 0.32) * uLightFactor + uAmbientTint * 0.45;
          }
          if (uIsPlasma > 0.5) {
            col = vColor * (0.92 + micro * 0.32) + vec3(1.0, 0.72, 0.20) * pow(micro * grit, 1.15) * 1.15;
          }

          // Smooth aerial perspective fog dissolving into the Rayleigh horizon
          float dist = length(vLocalPos.xz);
          float fog = mix(smoothstep(95.0,580.0,dist),smoothstep(150.0,1250.0,dist),uEarth) * clamp(uFogStrength,0.02,0.98);
          // Fade far edge smoothly on airless worlds too so terrain ends organically
          if(uEarth>.5){
            // Aerial perspective, not a gray screen. Low river/lake
            // haze hugs the valley floor while elevated slopes remain clearer.
            // Progressive sage, blue and violet layers reveal the mountain scale.
            float viewDist=length(vec3(vLocalPos.xz+uWalkDelta,vLocalPos.y-uObserverHeight));
            float rangeMist=smoothstep(170.0,1390.0,viewDist)*.60;
            float farWash=smoothstep(890.0,1470.0,viewDist)*.22;
            float valleyDensity=exp(-max(0.0,vLocalPos.y-1.0)/72.0);
            float eyeDensity=exp(-max(0.0,uObserverHeight-1.0)/72.0);
            float valleyColumn=valleyDensity*.74+eyeDensity*.26;
            float valleyMist=(1.0-exp(-viewDist/440.0))*valleyColumn*.27;
            float farLayer=smoothstep(440.0,1180.0,viewDist);
            vec3 sageMist=mix(vec3(.69,.79,.74),uFogColor,.40);
            vec3 lilacMist=mix(vec3(.66,.71,.81),uFogColor,.43);
            vec3 mist=mix(mix(sageMist,lilacMist,farLayer),uFogColor,uEarthNight);
            float clearHaze=1.0-(1.0-rangeMist)*(1.0-valleyMist)*(1.0-farWash);
            col=mix(col,mist,clamp(clearHaze,0.0,.95));
            float depth=viewDist*1.75/max(25.0,uEarthVisibility);
            float weatherFog=(1.0-exp(-depth*depth))*uEarthWeatherFog;
            col=mix(col,uFogColor,clamp(weatherFog,0.0,.998));
          } else {
            col = mix(col, uFogColor, clamp(fog, 0.0, 0.98));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      fog: false
    });

    // Clear depth buffer right after sky/atmosphere pass so ALL real planets, rings, Moon,
    // Sun & galaxies sit cleanly behind the local mountains, terrain, rocks, and landing beacon!
    const clearGeo = new THREE.PlaneGeometry(0.1, 0.1);
    const clearMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      colorWrite: false,
      depthWrite: false,
      depthTest: false
    });
    const clearDepthBarrier = new THREE.Mesh(clearGeo, clearMat);
    clearDepthBarrier.frustumCulled = false;
    clearDepthBarrier.renderOrder = 5;
    clearDepthBarrier.onBeforeRender = rendererRef => {
      rendererRef.clearDepth();
    };
    group.add(clearDepthBarrier);
    disposables.push(clearGeo, clearMat);

    terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.renderOrder = 7;
    terrainMesh.frustumCulled = false;
    group.add(terrainMesh);
    disposables.push(terrainGeo, terrainMat);

    if (isEarth) {
      // A single level water mesh reuses the terrain's exact vertex topology.
      // Its index list contains only cells touching the channel or lake.
      const waterGeo=new THREE.BufferGeometry();
      waterGeo.setAttribute('position',terrainGeo.attributes.position);
      earthWaterIndex=new THREE.BufferAttribute(new Uint16Array(terrainGeo.index!.count),1).setUsage(THREE.DynamicDrawUsage);
      waterGeo.setIndex(earthWaterIndex);
      waterGeo.setDrawRange(0,0);
      const waterMat=new THREE.ShaderMaterial({
        uniforms:{ uLevel:{value:EARTH_WATER_LEVEL},uTime:{value:0},
          uSunDir:{value:new THREE.Vector3(0,.6,-1)},uSky:{value:waterDayColor.clone()},
          uFogColor:{value:dayHorizon.clone()},uDay:{value:1},
          uWalkOffset:{value:new THREE.Vector2()},uWalkDelta:{value:new THREE.Vector2()},
          uObserverHeight:{value:7},uRain:{value:0},uSnow:{value:0},uWeatherFog:{value:0},uVisibility:{value:1400}},
        vertexShader:`
          uniform float uLevel;
          varying vec3 vGround;
          varying float vWaterDepth;
          void main(){
            vGround=position;vWaterDepth=uLevel-position.y;
            vec3 p=vec3(position.x,uLevel+.018,position.z);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
          }
        `,
        fragmentShader:`
          uniform float uLevel;
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform vec3 uSky;
          uniform vec3 uFogColor;
          uniform float uDay;
          uniform vec2 uWalkOffset;
          uniform vec2 uWalkDelta;
          uniform float uObserverHeight;
          uniform float uRain;
          uniform float uSnow;
          uniform float uWeatherFog;
          uniform float uVisibility;
          varying vec3 vGround;
          varying float vWaterDepth;
          float rainHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
          void main(){
            if(vWaterDepth<.001)discard;
            vec2 world=vGround.xz+uWalkOffset;
            float ripple1=sin(world.x*.61+world.y*.32-uTime*1.42);
            float ripple2=cos(world.y*.92-world.x*.25+uTime*.93);
            float ripple3=sin(world.x*1.44-world.y*.78-uTime*.64);
            // Analytic multi-direction wave slopes; detail fades in the distance.
            float footprint=max(length(dFdx(world)),length(dFdy(world)));
            float rippleFade=1.0-smoothstep(.35,1.7,footprint);
            vec3 n=normalize(vec3((ripple1*.037+ripple3*.025)*rippleFade,1.0,(ripple2*.055+ripple3*.023)*rippleFade));
            vec2 walker= vGround.xz+uWalkDelta;
            vec3 viewDir=normalize(vec3(-walker.x,uObserverHeight-uLevel,-walker.y));
            float facing=abs(dot(n,viewDir));
            float fresnel=.07+.86*pow(1.0-clamp(facing,0.0,1.0),4.5);
            float depthMix=smoothstep(.12,4.0,vWaterDepth);
            vec3 shallow=vec3(.51,.77,.70);
            vec3 deep=vec3(.21,.50,.57);
            vec3 transmission=mix(shallow,deep,depthMix)*(.27+.73*uDay)*mix(1.0,.74,uWeatherFog);
            float horizonLight=clamp(1.0-facing,0.0,1.0);
            vec3 reflection=mix(uSky,vec3(.65,.78,.82),uDay*.27)*(.89+.045*ripple1)+uFogColor*horizonLight*.045;
            float brush=sin(world.x*.21+world.y*2.5-uTime*.62+ripple1*.7);
            float glint=smoothstep(.94,.995,brush)*(1.0-smoothstep(.13,.88,footprint));
            vec3 col=mix(transmission,reflection,fresnel);
            col=mix(col,col*vec3(.84,.93,1.08)+vec3(.025,.032,.05),uSnow*.68);
            // Seeded raindrop rings in fixed world cells; anti-aliased and
            // filtered away beyond the useful detail distance.
            if(uRain>.004&&rippleFade>.01){
            vec2 cell=floor(world*1.3);
            float seed=rainHash(cell);
            vec2 dropCenter=vec2(.22+.56*rainHash(cell+17.),.22+.56*rainHash(cell+31.));
            float ringAge=fract(uTime*.92+seed);
            float ringDistance=length(fract(world*1.3)-dropCenter);
            float radius=.035+ringAge*.36;
            float ring=(1.0-smoothstep(.012,.040+footprint*.025,abs(ringDistance-radius)))*(1.0-ringAge);
            col+=vec3(.18,.23,.21)*ring*rippleFade*uRain*(.4+.6*uDay);
            }
            float spec=pow(max(0.0,dot(reflect(-normalize(uSunDir),n),viewDir)),72.0);
            col+=vec3(.96,.95,.87)*(spec*.19+glint*.025)*uDay*(1.0-uWeatherFog*.85);
            float bankFoam=(1.0-smoothstep(.018,.26,vWaterDepth))*(.55+.45*sin(world.x*1.6+world.y*.34-uTime*.9));
            col=mix(col,vec3(.93,.95,.88)*(.30+.70*uDay),bankFoam*.26);
            float dist=length(vec3(walker,uObserverHeight-uLevel));
            float clearHaze=smoothstep(170.0,1390.0,dist)*.60+
              (1.0-exp(-dist/440.0))*.25;
            col=mix(col,uFogColor,clamp(clearHaze,0.0,.90));
            float haze=dist*1.75/max(25.0,uVisibility);
            col=mix(col,uFogColor,clamp((1.0-exp(-haze*haze))*uWeatherFog,0.0,.998));
            gl_FragColor=vec4(col,clamp(.73+depthMix*.20+fresnel*.12,0.72,.97));
          }
        `,transparent:true,depthTest:true,depthWrite:true,side:THREE.DoubleSide,fog:false
      });
      earthWaterMesh=new THREE.Mesh(waterGeo,waterMat);
      earthWaterMesh.name='earth-alpine-river-lake';
      earthWaterMesh.renderOrder=7.5;earthWaterMesh.frustumCulled=false;
      group.add(earthWaterMesh);disposables.push(waterGeo,waterMat);
      earthModels=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:options.softwareGl,habitatX:EARTH_HABITAT_X,habitatZ:EARTH_HABITAT_Z});
      // Local models must share the post-sky depth pass.
      earthModels.group.traverse(obj=>{
        if((obj as THREE.Mesh).isMesh){
          const mesh=obj as THREE.Mesh;mesh.renderOrder=8;
          const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
          materials.forEach(mat=>{ if(!mat.transparent){mat.transparent=true;mat.depthWrite=true;} mat.depthTest=true; });
        }
      });
      group.add(earthModels.group);
      earthRoadDecor=createEarthRoadDecor({softwareGl:options.softwareGl});group.add(earthRoadDecor.group);
    } else {
    // 7. Instanced 3D Geological Props (rocks/boulders/ice spires/vents) pinned to world grid!
    propGroup = new THREE.Group();
    const seed = worldSeed(profile.id);
    const rockGeo = createRockGeometry(seed, false);
    const spireGeo = createRockGeometry(seed + 13, true);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: profile.terrainType === 'ice' ? 0.35 : 0.86,
      metalness: profile.terrainType === 'volcanic' ? 0.22 : 0.06,
      transparent: true,
      depthWrite: true,
      depthTest: true
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: profile.terrainType === 'ice' ? 0.22 : 0.72,
      metalness: profile.terrainType === 'ice' ? 0.14 : 0.08,
      emissive: profile.terrainType === 'plasma' ? new THREE.Color(0xff5500) : new THREE.Color(0x000000),
      emissiveIntensity: profile.terrainType === 'plasma' ? 1.2 : 0,
      transparent: true,
      depthWrite: true,
      depthTest: true
    });
    rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, 260);
    spireInstanced = new THREE.InstancedMesh(spireGeo, spireMat, 96);
    rockInstanced.renderOrder = 8;
    spireInstanced.renderOrder = 8;
    rockInstanced.frustumCulled = false;
    spireInstanced.frustumCulled = false;
    propGroup.add(rockInstanced, spireInstanced);
    group.add(propGroup);
    disposables.push(rockGeo, spireGeo, rockMat, spireMat);

    // 8. Composite 9-part Telemetry Landing Beacon / Observatory Platform seated on ground
    const lander = buildLandingBeacon(profile, shadowTex);
    landerGroup = lander.group;
    beaconTipMat = lander.beaconTipMat;
    beaconBaseColor.copy(beaconTipMat.color);
    landerGroup.position.set(LANDER_X, terrainHeightAt(LANDER_X, LANDER_Z, profile), LANDER_Z);
    landerGroup.rotation.y = -0.55;
    landerGroup.traverse(obj => {
      if ((obj as THREE.Mesh).isMesh) {
        const meshObj = obj as THREE.Mesh;
        const m = meshObj.material as THREE.Material & { transparent?: boolean };
        if (m && !m.transparent) {
          m.transparent = true;
          m.depthWrite = true;
          m.depthTest = true;
        }
        meshObj.renderOrder = m && m.depthWrite === false ? 8 : 8;
      }
    });
    propGroup.add(landerGroup);
    disposables.push(...lander.disposables);

    if (profile.id === 'moon') {
      // A survey station with original geometric insignia: a static marker in
      // lunar vacuum, sample containers and two solar panels.
      const equipment = new THREE.Group();
      equipment.position.set(LANDER_X - 5.2, terrainHeightAt(LANDER_X - 5.2, LANDER_Z + 2.8, profile), LANDER_Z + 2.8);
      const silver = new THREE.MeshStandardMaterial({ color: 0xc3cbd0, roughness: 0.52, metalness: 0.48, transparent:true });
      const orange = new THREE.MeshStandardMaterial({ color: 0xdda352, roughness: 0.73, transparent:true });
      const panelMaterial = new THREE.MeshStandardMaterial({ color: 0x274a77, metalness: 0.35, roughness: 0.28, transparent: true });
      const poleGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.6, 8);
      const crateGeo = new THREE.BoxGeometry(0.68, 0.46, 0.54);
      const panelGeo = new THREE.BoxGeometry(1.6, 0.075, 0.9);
      const pole = new THREE.Mesh(poleGeo, silver);
      pole.position.y = 1.3; equipment.add(pole);
      const marker = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.50), orange);
      marker.material.side = THREE.DoubleSide;
      marker.position.set(0.43, 2.31, 0); equipment.add(marker);
      const emblem = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.145, 24), silver);
      emblem.material.side = THREE.DoubleSide;
      emblem.position.set(0.43, 2.31, 0.005); equipment.add(emblem);
      for (let i = 0; i < 3; i++) {
        const crate = new THREE.Mesh(crateGeo, i === 1 ? orange : silver);
        crate.position.set(1.65 + i * 0.75, 0.24, 0.45 + i * 0.34);
        crate.rotation.y = -0.15 * i; equipment.add(crate);
      }
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(panelGeo, panelMaterial);
        panel.position.set(0.8 + side * 1.2, 0.9, -1.4);
        panel.rotation.z = side * 0.25; equipment.add(panel);
        for (let i = -2; i <= 2; i++) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.023, 0.9), silver);
          rail.position.set(i * 0.27, 0.05, 0); panel.add(rail);
          disposables.push(rail.geometry);
        }
      }
      equipment.traverse(obj => { if ((obj as THREE.Mesh).isMesh) obj.renderOrder = 8; });
      propGroup.add(equipment);
      disposables.push(silver, orange, panelMaterial, poleGeo, crateGeo, panelGeo, marker.geometry, emblem.geometry);
    } else if (getExplorationMode(profile) !== 'walk') {
      // Remote survey spacecraft above cloud decks/photosphere — not a lander on a fictional solid surface.
      landerGroup.position.y += 12;
    }

    }

    // 9. TRIPLE Parallax Colossal Horizon Ranges (r = 320 / 640 / 1080 m)
    const rings = isEarth ? [] : [
      { radius: 320, baseH: 34, fog: 0.28, seed: 19 },
      { radius: 640, baseH: 76, fog: 0.58, seed: 47 },
      { radius: 1080, baseH: 138, fog: 0.84, seed: 83 }
    ];
    for (const rc of rings) {
      const segs = 160;
      const geo = new THREE.BufferGeometry();
      const verts = new Float32Array((segs + 1) * 2 * 3);
      const indices: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const h = ridgeHeight(ang, profile, rc.seed) * rc.baseH;
        const px = Math.cos(ang) * rc.radius;
        const pz = Math.sin(ang) * rc.radius;
        const bi = i * 6;
        verts[bi] = px;
        verts[bi + 1] = -42;
        verts[bi + 2] = pz;
        verts[bi + 3] = px;
        verts[bi + 4] = h - 18;
        verts[bi + 5] = pz;
        if (i < segs) {
          const a = i * 2;
          indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const rMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(...profile.terrainColorDay) },
          uFogColor: { value: dayHorizon.clone() },
          uFogAmount: { value: rc.fog * profile.horizonFogStrength }
        },
        vertexShader: `
          varying float vH;
          void main() {
            vH = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uFogColor;
          uniform float uFogAmount;
          varying float vH;
          void main() {
            float rim = clamp((vH + 42.0) / 140.0, 0.0, 1.0);
            vec3 shaded = uColor * (0.58 + rim * 0.62);
            vec3 col = mix(shaded, uFogColor, clamp(uFogAmount * (1.0 - rim * 0.16), 0.0, 0.96));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: true,
        depthTest: true,
        fog: false
      });
      const rMesh = new THREE.Mesh(geo, rMat);
      rMesh.renderOrder = 6;
      group.add(rMesh);
      ridgeMats.push(rMat);
      disposables.push(geo, rMat);
    }

    // 10. World-specific advection and science props. Fine particles and
    // wind wisps advance on the GPU; airless worlds have no airborne particles.
    surfaceAmbience=createSurfaceAmbience(profile,(x,z)=>terrainHeightAt(x,z,profile),isEarth ? {grassDensityAt:earthGrassDensity} : undefined);
    group.add(surfaceAmbience.group);

    // Build initial terrain & props around origin
    rebuildTerrainGeometry(0, 0);
    lastGridSnapX = 0;
    lastGridSnapZ = 0;
    rebuildPropsAround(0, 0);
    lastPropSnapX = 0;
    lastPropSnapZ = 0;
  };

  return {
    group,
    setWorld(profile) {
      if (!built || profile.id !== currentProfile.id) {
        build(profile);
      }
    },
    setVisible(visible) {
      if(!visible)restoreEarthFog();
      if (visible && !built) build(currentProfile);
      group.visible = visible;
      if (!visible) {
        localSunLight.intensity = 0;
        localHemiLight.intensity = 0;localLanternLight.intensity=0;localLanternLight.visible=false;
      }
    },
    getGroundHeight(wx, wz) {
      return currentProfile.id==='earth' ? (earthModels?.walkableHeight(wx,wz) ?? earthTerrainHeight(wx,wz)) : terrainHeightAt(wx,wz,currentProfile);
    },
    getTraversalSample(wx,wz,out){
      if(currentProfile.id==='earth'){
        const deck=earthModels?.walkableHeight(wx,wz);
        const raw=earthTerrainHeight(wx,wz);
        out.height=deck ?? raw;
        out.waterDepth=Math.max(0,EARTH_WATER_LEVEL-raw);
      }else{
        out.height=terrainHeightAt(wx,wz,currentProfile);out.waterDepth=0;
      }
    },
    getWaterDepth(wx,wz) { return currentProfile.id==='earth' ? earthWaterDepth(wx,wz) : 0; },
    getWaterLevel(wx,wz) { return currentProfile.id==='earth' && earthWaterDepth(wx,wz)>0.008 ? EARTH_WATER_LEVEL : undefined; },
    isBlocked(wx, wz) {
      if (getExplorationMode(currentProfile) !== 'walk') return false;
      if (currentProfile.id==='earth') return Boolean(earthModels?.isBlocked(wx,wz) || surfaceAmbience?.isBlocked(wx,wz));
      const lx = wx - LANDER_X, lz = wz - LANDER_Z;
      if (lx * lx + lz * lz < 2.25 * 2.25 || surfaceAmbience?.isBlocked(wx,wz)) return true;
      for (let i = 0; i < rockColliders.length; i += 3) {
        const dx = wx - rockColliders[i], dz = wz - rockColliders[i + 1];
        if (dx * dx + dz * dz < rockColliders[i + 2]) return true;
      }
      return false;
    },
    update(dt, anchorPos, localUp, sunDirWorld, walkX, walkZ, paused, observerHeight, quality, weather, graphics, lantern, viewYaw, shadowProfile) {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const motionAllowed = !paused && !reducedMotion?.matches;
      if (motionAllowed) elapsed += safeDt;

      // Anchor horizon rig at walker's base position along the planet's local Zenith normal
      group.position.copy(anchorPos);
      _quat.setFromUnitVectors(_worldUp, localUp);
      group.quaternion.copy(_quat);
      _invQuat.copy(_quat).invert();

      // Transform REAL 3D Sun direction into local horizon frame!
      _localSunDir.copy(sunDirWorld).applyQuaternion(_invQuat).normalize();
      const sunElevDeg = THREE.MathUtils.radToDeg(
        Math.asin(THREE.MathUtils.clamp(_localSunDir.y, -1, 1))
      );

      const dayF = THREE.MathUtils.smoothstep(sunElevDeg, 2, 24);
      const duskF = Math.exp(-Math.pow((sunElevDeg - 2.0) / 11.5, 2));
      const nightF = 1.0 - THREE.MathUtils.smoothstep(sunElevDeg, -10, 6);

      mixZenith.copy(nightZenith).lerp(duskZenith, duskF).lerp(dayZenith, dayF);
      mixHorizon.copy(nightHorizon).lerp(duskHorizon, duskF).lerp(dayHorizon, dayF);

      // Update scoped directional light for 3D rocks & landing beacon
      localSunLight.position.copy(_localSunDir).multiplyScalar(120);
      localSunLight.intensity = currentProfile.id === 'sun' ? 2.4 :
        currentProfile.atmoDensity < 0.06 ? 2.6 * THREE.MathUtils.smoothstep(sunElevDeg, -0.5, 5) :
        0.45 + dayF * 2.25 + duskF * 1.15;
      localSunLight.color.setRGB(
        THREE.MathUtils.lerp(1.0, 0.96, dayF),
        THREE.MathUtils.lerp(0.66, 0.94, dayF),
        THREE.MathUtils.lerp(0.42, 0.92, dayF)
      );
      localHemiLight.color.copy(mixZenith);
      localHemiLight.groundColor.copy(mixHorizon).multiplyScalar(0.5);
      localHemiLight.intensity = 0.25 + dayF * 0.65 + duskF * 0.32;

      const groundY = currentProfile.id==='earth' ? (earthModels?.walkableHeight(walkX,walkZ) ?? earthTerrainHeight(walkX,walkZ)) : terrainHeightAt(walkX,walkZ,currentProfile);
      // Target the actual local ground, not a planet-relative origin. Native
      // near-range shadows are enabled only by the independent Earth profile.
      localSunTarget.position.set(0,groundY,0);
      localSunLight.position.copy(localSunTarget.position).addScaledVector(_localSunDir,120);
      const nativeShadows=currentProfile.id==='earth'&&!!shadowProfile&&shadowProfile.mapSize>0&&sunElevDeg>4;
      localSunLight.castShadow=nativeShadows;
      if(nativeShadows&&shadowProfile){
        const shadow=localSunLight.shadow,cam=shadow.camera as THREE.OrthographicCamera;
        if(shadow.mapSize.x!==shadowProfile.mapSize){
          shadow.map?.dispose();shadow.map=null;shadow.mapSize.set(shadowProfile.mapSize,shadowProfile.mapSize);
        }
        const range=shadowProfile.range;
        if(cam.left!==-range){cam.left=-range;cam.right=range;cam.top=range;cam.bottom=-range;cam.near=.5;cam.far=260;cam.updateProjectionMatrix();}
        shadow.bias=shadowProfile.bias;shadow.normalBias=shadowProfile.normalBias;shadow.radius=shadowProfile.radius;
      }
      // A valid depth-comparison target only exists after the first native
      // shadow pass. Keep the terrain GLSL variant sampler-free until then.
      if(terrainMat&&currentProfile.id==='earth'){
        const depth=localSunLight.shadow.map?.depthTexture;
        const canSample=!!(nativeShadows&&depth?.compareFunction!=null);
        const previous=!!terrainMat.defines.EARTH_NATIVE_SHADOW;
        if(canSample!==previous){
          if(canSample)terrainMat.defines.EARTH_NATIVE_SHADOW=1;
          else delete terrainMat.defines.EARTH_NATIVE_SHADOW;
          terrainMat.needsUpdate=true;
        }
        if(canSample){
          terrainMat.uniforms.uLocalSunShadowMap.value=depth;
          terrainMat.uniforms.uLocalSunShadowSize.value.copy(localSunLight.shadow.mapSize);
        }
      }
      const lanternActive=currentProfile.id==='earth'&&!!lantern;
      const lampHeight=Math.max(groundY+.95,(observerHeight??groundY+1.75)-.35);
      localLanternLight.position.set(0,lampHeight,0);
      localLanternLight.visible=lanternActive;
      localLanternLight.intensity=lanternActive?5.8*(.36+.64*nightF):0;
      const liveWeather=weather??clearWeather;
      const visibility=earthWeatherVisibility(liveWeather);
      const weatherFog=Math.min(1,liveWeather.fog*1.16+liveWeather.rain*.67+(liveWeather.snow??0)*.24);
      if (earthAtmosphere) {
        const budget=capBudget(graphics?.weather??quality??'high');
        const eyeY=observerHeight??groundY+1.75;
        earthAtmosphere.update({time:elapsed,sunDir:_localSunDir,walkX,walkZ,observerHeight:eyeY,
          quality:budget,reducedMotion:!!reducedMotion?.matches,weather:liveWeather,viewYaw});
        earthWeatherFX?.update({time:elapsed,dt:motionAllowed?safeDt:0,walkX,walkZ,observerHeight:eyeY,
          weather:liveWeather,reducedMotion:!motionAllowed,sheltered:isEarthRainSheltered(walkX,walkZ),quality:budget});
        const lighting=earthAtmosphere.lighting;
        mixZenith.copy(lighting.skyColor);
        mixHorizon.copy(lighting.fogColor);
        localSunLight.color.copy(lighting.sunColor);
        localSunLight.intensity=lighting.sunIntensity;
        localHemiLight.color.copy(lighting.skyColor);
        localHemiLight.groundColor.copy(lighting.groundColor);
        localHemiLight.intensity=lighting.ambientIntensity;
        // MeshStandardMaterial trees/props use the same weather depth as the
        // custom terrain shader. Restore previous fog when leaving Earth.
        if(scene.fog instanceof THREE.FogExp2){
          if(savedSceneFogDensity===undefined){savedSceneFogDensity=scene.fog.density;savedSceneFogColor.copy(scene.fog.color);}
          scene.fog.color.copy(lighting.fogColor);
          scene.fog.density=THREE.MathUtils.lerp(.00052,1.45/Math.max(25,visibility),weatherFog);
        }
      }

      // Subtle aviation beacon pulse on lander preserving its accent hue
      if (beaconTipMat) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 3.8);
        beaconTipMat.color.copy(beaconBaseColor).multiplyScalar(0.65 + pulse * 0.55);
      }

      // Snap and seamlessly shift infinite terrain mesh around walker (zero visible walls or seams!)
      const terrainStep=currentProfile.id==='earth'?EARTH_TERRAIN_STEP:TERRAIN_STEP;
      const snapX = Math.round(walkX / terrainStep) * terrainStep;
      const snapZ = Math.round(walkZ / terrainStep) * terrainStep;
      if (snapX !== lastGridSnapX || snapZ !== lastGridSnapZ) {
        lastGridSnapX = snapX;
        lastGridSnapZ = snapZ;
        rebuildTerrainGeometry(snapX, snapZ);
      }
      if (terrainMesh) {
        terrainMesh.position.set(snapX - walkX, 0, snapZ - walkZ);
      }
      if(earthWaterMesh) {
        earthWaterMesh.position.set(snapX-walkX,0,snapZ-walkZ);
        const u=earthWaterMesh.material.uniforms;
        u.uTime.value=elapsed;u.uSunDir.value.copy(_localSunDir);u.uFogColor.value.copy(mixHorizon);
        waterSky.copy(nightZenith).lerp(duskHorizon,duskF*.85).lerp(waterDayColor,dayF);
        if(earthAtmosphere)waterSky.copy(earthAtmosphere.lighting.skyColor);
        u.uSky.value.copy(waterSky);u.uDay.value=Math.min(1,dayF+duskF*.55+.08);
        u.uWalkOffset.value.set(snapX,snapZ);u.uWalkDelta.value.set(snapX-walkX,snapZ-walkZ);
        u.uObserverHeight.value=observerHeight ?? groundY+1.75;
        u.uRain.value=liveWeather.rain;u.uSnow.value=liveWeather.snow??0;u.uWeatherFog.value=weatherFog;u.uVisibility.value=visibility;
      }
      const weatherWind=Math.min(1,Math.hypot(liveWeather.windX,liveWeather.windZ)/11);
      const vegetation=capBudget(graphics?.vegetation??quality??'high');
      const localShadows=graphics?.shadows??true;
      earthModels?.update(walkX,walkZ,elapsed,Math.min(1,dayF+duskF*.58+.15),weatherWind,liveWeather.wet,vegetation,localShadows,liveWeather.snowCover??0);
      earthRoadDecor?.update(walkX,walkZ,vegetation);

      // Shift instanced geological props & landing beacon smoothly opposite the walker
      if (propGroup) {
        propGroup.position.set(-walkX, 0, -walkZ);
      }
      const pCellX = Math.round(walkX / PROP_CELL);
      const pCellZ = Math.round(walkZ / PROP_CELL);
      if (pCellX !== lastPropSnapX || pCellZ !== lastPropSnapZ) {
        lastPropSnapX = pCellX;
        lastPropSnapZ = pCellZ;
        rebuildPropsAround(pCellX, pCellZ);
      }

      // Atmosphere veil opacity drops cleanly at night & on airless worlds so REAL space blazes!
      const atmoAlpha =
        currentProfile.atmoDensity < 0.06
          ? 0.0
          : Math.min(0.86, nightF * 0.08 + duskF * 0.60 + dayF * 0.74);

      let lightning = 0;
      if (currentProfile.hasLightning && motionAllowed) {
        surfaceStormPulse(elapsed,currentProfile.id,stormState);
        lightning=stormState.strength;
        stormHeading.set(Math.cos(stormState.bearing),Math.sin(stormState.bearing));
      }

      if (atmoMat) {
        atmoMat.uniforms.uTime.value = elapsed;
        atmoMat.uniforms.uSunDir.value.copy(_localSunDir);
        atmoMat.uniforms.uZenithColor.value.copy(mixZenith);
        atmoMat.uniforms.uHorizonColor.value.copy(mixHorizon);
        atmoMat.uniforms.uAtmoAlpha.value = atmoAlpha;
        atmoMat.uniforms.uDuskFactor.value = duskF;
        atmoMat.uniforms.uLightning.value = lightning;
      }

      if (cloudMat) {
        cloudMat.uniforms.uTime.value = elapsed * currentProfile.cloudSpeed;
        cloudMat.uniforms.uSunDir.value.copy(_localSunDir);
        cloudMix
          .setRGB(...currentProfile.cloudColorNight)
          .lerp(highMix.setRGB(...currentProfile.cloudColorDusk), duskF * 0.95)
          .lerp(groundMix.setRGB(...currentProfile.cloudColorDay), dayF);
        cloudMat.uniforms.uCloudColor.value.copy(cloudMix);
        cloudMat.uniforms.uLightning.value = lightning;
        cloudMat.uniforms.uOpacity.value = Math.min(0.86, 0.20 + dayF * 0.56 + duskF * 0.36);
      }

      if (auroraMat) {
        auroraMat.uniforms.uTime.value = elapsed;
        auroraMat.uniforms.uOpacity.value = Math.max(0, nightF * 0.68 + duskF * 0.22);
      }

      if (prominenceGroup && motionAllowed) {
        prominenceGroup.rotation.y += safeDt * 0.018;
      }

      // Sparse atmospheric meteors on terrestrial worlds only.
      if (motionAllowed) {
        const allowMeteors = (currentProfile.id === 'earth' || currentProfile.id === 'mars' || currentProfile.id === 'venus')
          && (nightF > 0.25 || duskF > 0.35);
        if (allowMeteors) {
          meteorCooldown -= safeDt;
          if (meteorCooldown <= 0) {
            const slot = meteors.find(m => !m.active);
            if (slot) {
              slot.active = true;
              slot.life = 0;
              slot.maxLife = 0.75 + Math.random() * 0.85;
              const az = Math.random() * Math.PI * 2;
              const dist = 620 + Math.random() * 340;
              slot.mesh.position.set(Math.cos(az) * dist, 280 + Math.random() * 320, Math.sin(az) * dist);
              slot.dir.set(-Math.sin(az) * 0.85, -0.32 - Math.random() * 0.28, Math.cos(az) * 0.85).normalize();
              slot.speed = 380 + Math.random() * 260;
              slot.mesh.lookAt(
                slot.mesh.position.x + slot.dir.x * 50,
                slot.mesh.position.y + slot.dir.y * 50,
                slot.mesh.position.z + slot.dir.z * 50
              );
              slot.mesh.visible = true;
            }
            meteorCooldown = 9.5 + Math.random() * 12.0;
          }
        }
        for (const m of meteors) {
          if (!m.active) continue;
          m.life += safeDt;
          m.mesh.position.addScaledVector(m.dir, m.speed * safeDt);
          const frac = m.life / m.maxLife;
          const mat = m.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.sin(Math.min(1, frac) * Math.PI) * 0.82;
          if (frac >= 1) {
            m.active = false;
            m.mesh.visible = false;
          }
        }
      }

      if (reducedMotion?.matches) {
        for(const m of meteors){ m.active=false;m.mesh.visible=false; }
      }

      if (terrainMat) {
        terrainMat.uniforms.uTime.value = elapsed;
        terrainMat.uniforms.uSunDir.value.copy(_localSunDir);
        terrainMat.uniforms.uFogColor.value.copy(mixHorizon);
        terrainMat.uniforms.uLightFactor.value = currentProfile.atmoDensity < 0.06
          ? 0.05 + THREE.MathUtils.smoothstep(sunElevDeg, -0.4, 8) * 1.10
          : Math.min(1.25, 0.22 + dayF * 0.92 + duskF * 0.56);
        terrainMat.uniforms.uAmbientTint.value.setRGB(...currentProfile.groundColorNight);
        terrainMat.uniforms.uWalkOffset.value.set(snapX, snapZ);
        if(earthAtmosphere) {
          const light=earthAtmosphere.lighting;
          terrainMat.uniforms.uEarthSunColor.value.copy(light.sunColor);
          terrainMat.uniforms.uEarthNight.value=1-THREE.MathUtils.smoothstep(sunElevDeg,-17,-5);
          terrainMat.uniforms.uEarthLantern.value=lanternActive?1:0;terrainMat.uniforms.uLanternHeight.value=lampHeight;
          terrainMat.uniforms.uEarthMoonDir.value.copy(earthAtmosphere.moonDirection);
          terrainMat.uniforms.uCloudShadow.value=light.cloudShadow;
          terrainMat.uniforms.uEarthWet.value=liveWeather.wet;terrainMat.uniforms.uEarthRain.value=liveWeather.rain;terrainMat.uniforms.uEarthSnowCover.value=liveWeather.snowCover??0;terrainMat.uniforms.uEarthVisibility.value=visibility;
          terrainMat.uniforms.uEarthDetail.value=quality==='low'||options.softwareGl ? .3:quality==='medium'?.65:1;
          terrainMat.uniforms.uEarthWeatherFog.value=weatherFog;
          terrainMat.uniforms.uObserverHeight.value=observerHeight??groundY+1.75;
          terrainMat.uniforms.uWalkDelta.value.set(snapX-walkX,snapZ-walkZ);
          terrainMat.uniforms.uLightFactor.value=Math.min(1.35,.12+light.sunIntensity*.32+light.ambientIntensity*.37);
          terrainMat.uniforms.uAmbientTint.value.copy(light.groundColor).multiplyScalar(.20);
        }
      }

      terrainMix
        .setRGB(...currentProfile.terrainColorNight)
        .lerp(groundMix.setRGB(...currentProfile.terrainColorDay), dayF + duskF * 0.44);
      for (const rm of ridgeMats) {
        rm.uniforms.uColor.value.copy(terrainMix);
        rm.uniforms.uFogColor.value.copy(mixHorizon);
      }

      surfaceAmbience?.update(elapsed,walkX,walkZ,groundY,Math.min(1,dayF+duskF*.54+.15),
        currentProfile.id==='earth'?weatherWind:undefined,currentProfile.id==='earth'?liveWeather.wet:undefined,
        currentProfile.id==='earth'?vegetation:undefined,
        currentProfile.id==='earth'?liveWeather.snow:undefined,currentProfile.id==='earth'?liveWeather.snowCover:undefined);
      const dxL = (currentProfile.id==='earth'?EARTH_HABITAT_X:LANDER_X) - walkX;
      const dzL = (currentProfile.id==='earth'?EARTH_HABITAT_Z:LANDER_Z) - walkZ;
      const landmarkDistM = Math.hypot(dxL, dzL);
      const landmarkBearingRad = Math.atan2(dxL, -dzL);
      const phaseLabel: 'Dia' | 'Crepúsculo' | 'Noite' =
        sunElevDeg > 9 ? 'Dia' : sunElevDeg > -5 ? 'Crepúsculo' : 'Noite';

      return { sunElevDeg, phaseLabel, groundY, landmarkDistM, landmarkBearingRad };
    },
    dispose() {
      clear();
      shadowTex.dispose();
      group.remove(localSunLight,localSunTarget,localHemiLight,localLanternLight);
      scene.remove(group);
    }
  };
}
