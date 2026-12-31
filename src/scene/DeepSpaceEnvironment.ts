/**
 * Procedural Deep-Space Environment & Audio-Reactive Cosmic Effects
 * Builds a multi-tier astronomical vista designed to convey cosmic scale & depth:
 *  - Camera-centered Milky Way volumetric sky dome (Sagittarius bulge, Great Rift dust lanes,
 *    H-II knots, Large & Small Magellanic Clouds, embedded deep-field micro-star veil)
 *  - Spectral twinkling starfield with astronomical magnitude distribution & subtle diffraction glints
 *  - 3 ancient 3D globular star clusters suspended in the galactic halo
 *  - 7 diverse distant galaxies (barred spirals, Sombrero edge-on dust-lane, elliptical) + pulsar
 *  - 7 procedural filamentary emission/reflection nebulae (warped wisps, dark dust channels)
 *  - Spherical Oort Cloud shell & delicate Fresnel Heliopause outer boundary
 *  - Upgraded ecliptic Zodiacal light interplanetary dust disk with wisps
 *  - Solar wind stream, twin-tail active comets, dual-layer parallax cosmic dust motes
 *  - Shooting-star meteors & reusable beat-reactive solar shockwave / plasma burst pool
 */

import * as THREE from 'three';
import { createSkyAtlas, galacticToWorld } from './environmentSky';
import { createEnvironmentPhenomena, animatedNebulaVertex, animatedNebulaFragment, PHENOMENA, type CelestialPhenomenonSpec } from './environmentPhenomena';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export interface DeepSpaceEnvironmentHandle {
  skyDome: THREE.Mesh;
  starField: THREE.Points;
  galaxiesGroup: THREE.Group;
  nebulaCloudsGroup: THREE.Group;
  zodiacalBand: THREE.Mesh;
  solarWind: THREE.Points;
  cometsGroup: THREE.Group;
  burstGroup: THREE.Group;
  solarFlareSprite: THREE.Sprite;
  anamorphicFlareSprite: THREE.Sprite;
  dustMotes: THREE.Points;
  softCircleTexture: THREE.CanvasTexture;
  update: (
    time: number,
    dt: number,
    audio: { bass: number; mid: number; treble: number; energy: number; beatStrength: number; isBeat: boolean },
    syncStrength: number,
    sunTintHex: number,
    isCutsceneActive: boolean,
    triggerExplosion?: boolean,
    cameraPos?: THREE.Vector3,
    pixelRatio?: number
  ) => void;
  setStarsVisible: (v: boolean) => void;
  setNebulaVisible: (v: boolean) => void;
  setNebulaIntensity: (val: number) => void;
  setLensFlareVisible: (v: boolean) => void;
  setZodiacalVisible: (v: boolean) => void;
  setCometsVisible: (v: boolean) => void;
  setPhenomenaVisible: (v: boolean) => void;
  phenomenaCatalog: readonly CelestialPhenomenonSpec[];
  dispose: () => void;
}

// Deterministic fast pseudo-random for rich, repeatable procedural textures
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSoftRadialTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.35, midRgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAnamorphicFlareTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = w / 2;
    const cy = h / 2;

    const hGrad = ctx.createLinearGradient(0, cy, w, cy);
    hGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.22, 'rgba(90,185,255,0.16)');
    hGrad.addColorStop(0.45, 'rgba(255,244,210,0.48)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    hGrad.addColorStop(0.55, 'rgba(255,244,210,0.48)');
    hGrad.addColorStop(0.78, 'rgba(90,185,255,0.16)');
    hGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.08);
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 92);
    rad.addColorStop(0, 'rgba(255,255,255,0.95)');
    rad.addColorStop(0.22, 'rgba(255,232,185,0.45)');
    rad.addColorStop(0.55, 'rgba(130,200,255,0.10)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      const sp = ctx.createLinearGradient(-115, 0, 115, 0);
      sp.addColorStop(0, 'rgba(255,255,255,0)');
      sp.addColorStop(0.5, i === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(255,235,200,0.28)');
      sp.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sp;
      ctx.fillRect(-115, -1.2, 230, 2.4);
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Smooth 2D value noise for organic filamentary nebula generation
function noise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const hash = (ix: number, iy: number) => {
    let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq, seed + i * 31);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Generates an organic filamentary emission/reflection nebula using domain-warped FBM,
 * subtle dark dust rifts, and embedded newborn star sparks.
 */
function createFilamentNebulaTexture(
  primaryRgb: [number, number, number],
  secondaryRgb: [number, number, number],
  seed: number,
  ringMode = false,
  size = 256
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size - 0.5) * 2.0;
        const ny = (y / size - 0.5) * 2.0;
        const dist = Math.sqrt(nx * nx + ny * ny);
        if (dist > 1.0) continue;

        // Domain warping for wispy, gas-cloud tendrils
        const wx = fbm2D(nx * 2.4 + 3.1, ny * 2.4 - 1.7, seed, 3) - 0.5;
        const wy = fbm2D(nx * 2.4 - 2.3, ny * 2.4 + 4.5, seed + 17, 3) - 0.5;
        const base = fbm2D((nx + wx * 1.15) * 2.8, (ny + wy * 1.15) * 2.8, seed + 43, 4);
        const ridge = 1.0 - Math.abs(fbm2D((nx - wy * 0.85) * 3.9, (ny + wx * 0.85) * 3.9, seed + 91, 3) * 2.0 - 1.0);
        const dust = fbm2D((nx + wx * 0.6) * 4.5, (ny + wy * 0.6) * 4.5, seed + 137, 3);

        let envelope = Math.pow(Math.max(0, 1 - dist), 1.65);
        if (ringMode) {
          const ringProfile = Math.exp(-Math.pow((dist - 0.48) * 3.8, 2));
          envelope = Math.max(envelope * 0.28, ringProfile);
        }

        // Multi-scale shock fronts and darker molecular pillars. Narrow bright
        // rims are correlated with cavities, not unrelated white noise.
        const filament = Math.pow(Math.max(0, ridge - 0.64) / .36, 2.25);
        const front = Math.pow(Math.max(0, 1-Math.abs(dust-.48)*9.0), 3.0);
        const turbulent = fbm2D((nx+wx*.38)*20,(ny+wy*.38)*20,seed+211,2);
        const striation = Math.pow(Math.max(0, ridge - 0.22), 1.7) * 0.40 + filament*.22 + front*.14;
        const density = Math.max(0, base * 0.55 + striation - 0.14) * envelope;
        const rift = dust > 0.49 ? Math.max(0.07, 1.0 - (dust - 0.49) * 4.1) : 1.0;
        const lum = Math.min(1, density * rift * 3.10 * (.84+turbulent*.55));
        const detail = fbm2D((nx + wx * 0.65) * 10.0, (ny + wy * 0.65) * 10.0, seed + 201, 2);
        const mixed = Math.min(1, Math.max(0, (base - 0.25) * 1.6 + (ridge - 0.5) * 0.6));
        // Straight-alpha color: density controls opacity once, preserving
        // fine structures under additive blending and exposure adjustment.
        const glow = 0.56 + 0.38 * ridge + detail * 0.12 + filament * .20;
        const r = (primaryRgb[0] * (1 - mixed) + secondaryRgb[0] * mixed) * glow;
        const g = (primaryRgb[1] * (1 - mixed) + secondaryRgb[1] * mixed) * glow;
        const b = (primaryRgb[2] * (1 - mixed) + secondaryRgb[2] * mixed) * glow;

        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.round(r));
        data[idx + 1] = Math.min(255, Math.round(g));
        data[idx + 2] = Math.min(255, Math.round(b));
        data[idx + 3] = Math.min(255, Math.round(lum * 225));
      }
    }
    ctx.putImageData(img, 0, 0);

    // Embedded tiny newborn star cluster sparks inside the nebula
    const rng = mulberry32(seed * 997);
    for (let i = 0; i < 36; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.pow(rng(), 0.7) * (size * 0.36);
      const sx = size / 2 + Math.cos(ang) * rad;
      const sy = size / 2 + Math.sin(ang) * rad;
      const sr = 0.5 + rng() * 1.35;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.5);
      sg.addColorStop(0, `rgba(255, 250, 240, ${0.45 + rng() * 0.45})`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const lerpChannel=(a:number,b:number,t:number)=>a+(b-a)*t;

function createSpiralGalaxyTexture(
  coreHex: string,
  armHex: string,
  knotRgba: string,
  arms: number,
  seed: number
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(seed);
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Soft outer stellar halo
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    g.addColorStop(0, coreHex);
    g.addColorStop(0.11, 'rgba(255, 232, 192, 0.72)');
    g.addColorStop(0.24, armHex);
    g.addColorStop(0.62, 'rgba(35, 65, 118, 0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // A coherent stellar disk beneath the individual birth knots. Its
    // logarithmic arms have unequal widths, dusty leading edges and a
    // tapered outer distribution. A small 256px bake avoids live raymarching.
    const disk = ctx.createImageData(size,size);
    for(let yy=0; yy<size; yy++) for(let xx=0; xx<size; xx++){
      const x=(xx-cx)/cx, y=(yy-cy)/cy, r=Math.hypot(x,y);
      if(r>=.99)continue;
      const phi=Math.atan2(y,x);
      const turbulence=fbm2D(x*11,y*11,seed+19,3);
      const phase=phi*arms - Math.log(Math.max(.055,r))*3.7*arms*.36
          + (turbulence-.5)*1.2;
      const armWave=.5+.5*Math.cos(phase);
      const armBand=Math.pow(armWave,2.7);
      const dustLane=Math.pow(.5+.5*Math.cos(phase+.77),18.);
      const body=Math.exp(-r*2.9)*(1-Math.pow(r,4));
      const stellar=.12+armBand*.90;
      const grain=.43+turbulence*1.18;
      const cavity=1-dustLane*.47;
      const hot=Math.exp(-r*r*19.);
      const j=(yy*size+xx)*4;
      disk.data[j]=Math.round(lerpChannel(143,255,hot));
      disk.data[j+1]=Math.round(lerpChannel(187,222,hot));
      disk.data[j+2]=Math.round(lerpChannel(252,180,hot));
      disk.data[j+3]=Math.min(230,Math.round((body*stellar*grain*cavity*.85+hot*.24)*255));
    }
    const diskCanvas=document.createElement('canvas');
    diskCanvas.width=diskCanvas.height=size;
    diskCanvas.getContext('2d')?.putImageData(disk,0,0);
    ctx.drawImage(diskCanvas,0,0);

    ctx.save();
    ctx.translate(cx, cy);
    for (let arm = 0; arm < arms; arm++) {
      const baseAngle = (arm * Math.PI * 2) / arms;
      for (let i = 0; i < 320; i++) {
        const t = i / 320;
        const twist = Math.log(Math.max(.055,(5 + Math.pow(t,.92)*104)/128))*3.7*.36;
        const angle = baseAngle + twist;
        const radius = 5 + Math.pow(t, 0.92) * 104;
        const scatter = 3 + t * 17;
        const x = Math.cos(angle) * radius + (rng() - 0.5) * scatter;
        const y = Math.sin(angle) * radius + (rng() - 0.5) * scatter;
        const alpha = (1 - t * 0.88) * (0.10 + rng() * 0.24);
        const isKnot = t > 0.25 && rng() < 0.08;
        ctx.fillStyle = isKnot
          ? knotRgba
          : t < 0.24
          ? `rgba(255, 238, 200, ${alpha})`
          : `rgba(148, 202, 255, ${alpha * 0.82})`;
        const r = isKnot ? 1.8 + rng() * 2.2 : 0.7 + rng() * 1.9;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bright galactic bar / bulge core
    const bulge = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
    bulge.addColorStop(0, 'rgba(255, 252, 240, 0.95)');
    bulge.addColorStop(0.45, 'rgba(255, 224, 175, 0.42)');
    bulge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bulge;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 14, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Edge-on Sombrero-style galaxy with a luminous warm bulge bisected by a crisp dark dust lane.
 */
function createEdgeOnGalaxyTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = w / 2;
    const cy = h / 2;

    // Wide spherical bulge halo
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.0, 0.56);
    const bulge = ctx.createRadialGradient(0, 0, 2, 0, 0, 88);
    bulge.addColorStop(0, 'rgba(255, 246, 224, 0.95)');
    bulge.addColorStop(0.26, 'rgba(255, 210, 152, 0.46)');
    bulge.addColorStop(0.6, 'rgba(135, 165, 225, 0.14)');
    bulge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bulge;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Thin razor-sharp stellar disk
    const disk = ctx.createLinearGradient(0, cy, w, cy);
    disk.addColorStop(0, 'rgba(0,0,0,0)');
    disk.addColorStop(0.18, 'rgba(155, 200, 255, 0.34)');
    disk.addColorStop(0.5, 'rgba(255, 248, 228, 0.92)');
    disk.addColorStop(0.82, 'rgba(155, 200, 255, 0.34)');
    disk.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.08);
    ctx.fillStyle = disk;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle dark equatorial dust silhouette lane cutting across the lower front
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const dustGrad = ctx.createLinearGradient(cx - 102, cy, cx + 102, cy);
    dustGrad.addColorStop(0, 'rgba(0,0,0,0)');
    dustGrad.addColorStop(0.25, 'rgba(0,0,0,0.45)');
    dustGrad.addColorStop(0.5, 'rgba(0,0,0,0.68)');
    dustGrad.addColorStop(0.75, 'rgba(0,0,0,0.45)');
    dustGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dustGrad;
    ctx.fillRect(cx - 106, cy + 1, 212, 5.5);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MilkyWayDomeShader = {
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D uSkyAtlas;
    uniform float uBass;
    uniform float uEnergy;
    uniform float uIntensity;
    uniform float uStarsVisible;
    uniform float uNebulaVisible;
    uniform float uZodiacalVisible;
    uniform vec3 uZodiacalSun;
    uniform float uZodiacalStrength;
    uniform vec3 uAccentColor;
    varying vec3 vDir;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    // A single unresolved-star layer supplements the geometry stars. Texture
    // footprint filtering removes flickering moire when the camera moves.
    float microStar(vec3 d, float scale, float threshold) {
      vec3 p = d * scale;
      vec3 cell = floor(p);
      float r = hash(cell);
      float aa = max(0.035, length(fwidth(p)) * 0.42);
      if (r < threshold) return 0.0;
      vec3 center = (vec3(hash(cell + 1.3), hash(cell + 2.7), hash(cell + 4.1)) - 0.5) * 0.65;
      float dist = length(fract(p) - 0.5 - center);
      float footprint = 1.0 - smoothstep(0.12, 0.45, aa);
      return (1.0 - smoothstep(0.05, 0.13 + aa, dist)) * footprint * (0.32 + (r-threshold)*6.0);
    }

    void main() {
      vec3 d = normalize(vDir);
      vec2 uv = vec2(atan(d.z, d.x) * 0.159154943 + 0.5,
                     asin(clamp(d.y, -1.0, 1.0)) * 0.318309886 + 0.5);
      // The entire diffuse sky is precomputed once. One filtered lookup
      // replaces six five-octave FBM calls (~240 hashes) at every screen pixel.
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      // Correct implicit gradients across atan's longitude discontinuity.
      // WebGL2 textureGrad (Three aliases texture2DGradEXT) prevents a blurred
      // meridian seam when selecting mipmaps near U=0/1.
      dx.x -= floor(dx.x + 0.5);
      dy.x -= floor(dy.x + 0.5);
      vec4 atlas = texture2DGradEXT(uSkyAtlas, uv, dx, dy);
      vec3 diffuse = atlas.rgb * atlas.rgb;
      // Deep diffuse cirrus behind the main arm. The shifted atlas samples
      // reuse the deterministic dust structure at lower contrast; extinction
      // keeps the foreground molecular lanes spatially coherent.
      vec2 remoteUV=vec2(fract(uv.x+.224), uv.y);
      vec3 remote=texture2DGradEXT(uSkyAtlas,remoteUV,dx,dy).rgb;
      float cirrus=dot(remote*remote,vec3(.2126,.7152,.0722));
      float darkLane=smoothstep(.15,.85,atlas.a);
      vec3 coolCirrus=mix(vec3(.35,.60,.89),vec3(.75,.44,.53),smoothstep(.09,.29,cirrus));
      diffuse=diffuse*(1.21+.20*darkLane)+coolCirrus*cirrus*.20*mix(.26,.84,darkLane);
      // Concentrate luminosity into cloudy arms and retain broad negative
      // space outside them; the color lift is not a uniform gray overlay.
      float diffuseLuma=dot(diffuse,vec3(.2126,.7152,.0722));
      float ribbon=smoothstep(.025,.17,diffuseLuma);
      diffuse*=1.+ribbon*.48;
      // Unresolved stellar halo hugging the original tilted galactic plane.
      // This is decorrelated from the bright central knot by the atlas
      // extinction, so the Great Rift remains conspicuously dark.
      float galLat=abs(dot(d,vec3(.220,.456,-.862)));
      float broadDisk=exp(-pow(galLat*3.5,1.55));
      float farDisk=exp(-pow(galLat*6.7,1.8));
      float structured=smoothstep(.014,.12,diffuseLuma);
      vec3 haloTint=mix(vec3(.055,.092,.155),vec3(.145,.089,.079),smoothstep(.10,.28,diffuse.r));
      diffuse+=haloTint*broadDisk*(.15+.45*structured)*mix(.44,1.,darkLane);
      diffuse+=vec3(.023,.030,.045)*farDisk*structured*darkLane;
      vec3 deepVoid = vec3(0.0019, 0.0030, 0.0058);
      float musicGlow = 1.0 + uBass * 0.30 + uEnergy * 0.20;
      vec3 accent = uAccentColor * dot(diffuse, vec3(0.2126,0.7152,0.0722)) * uEnergy * 0.22;

      float star = 0.0;
      if (uStarsVisible > 0.5) {
        star = microStar(d, 154.0, 0.953) + microStar(d, 91.0, 0.975) * 0.55;
      }
      vec3 starTint = mix(vec3(0.70,0.83,1.0), vec3(1.0,0.88,0.70), hash(floor(d*154.0)+9.1));
      float extinction = mix(1.0, atlas.a, uNebulaVisible);
      float starDensity = mix(0.38, 1.0, clamp(dot(diffuse, vec3(0.2126,0.7152,0.0722))*6.0,0.0,1.0));
      // Directional zodiacal scattering is sky radiance, not a flat disk
      // through planetary centres. It stays behind every opaque body.
      float ecliptic=exp(-pow(abs(d.y)*6.2,1.6));
      float elongation=clamp(dot(d,uZodiacalSun),-1.,1.);
      float sunCone=pow(max(0.,elongation),3.2);
      float antiSun=pow(max(0.,-elongation),12.)*.13;
      float zod=ecliptic*(.08+.85*sunCone+antiSun)*uZodiacalStrength*uZodiacalVisible;
      vec3 zodiacal=vec3(.37,.29,.23)*zod;
      vec3 col = deepVoid + (diffuse * uIntensity * musicGlow + accent) * uNebulaVisible
                 + starTint * star * extinction * starDensity * 0.48+zodiacal;
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

const HeliopauseShader = {
  uniforms: {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 }
  },
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewPos;
    varying vec3 vWorldDir;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vWorldDir = normalize(position);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    varying vec3 vWorldDir;

    void main() {
      // Soft grazing Fresnel shell visible mostly when zoomed far out to cosmic scale
      float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
      float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 3.4);
      float shimmer = 0.78 + 0.22 * sin(vWorldDir.x * 7.0 + vWorldDir.z * 5.0 - uTime * 0.18);
      float equator = 0.55 + 0.45 * exp(-pow(vWorldDir.y * 3.2, 2.0));
      vec3 col = mix(vec3(0.18, 0.42, 0.88), vec3(0.38, 0.24, 0.76), vWorldDir.y * 0.5 + 0.5);
      float alpha = fresnel * shimmer * equator * 0.095 * uIntensity;
      if (alpha < 0.002) discard;
      gl_FragColor = vec4(col, alpha);
    }
  `
};

const SpectralStarShader = {
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uTreble: { value: 0 },
    uBass: { value: 0 },
    uOpacity: { value: 0.96 }
  },
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    attribute float aLuminosity;
    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uTreble;
    uniform float uBass;
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vBright;

    void main() {
      vColor = color;
      float speed = 0.28 + uTreble * 1.9;
      float tw = 0.94 + (0.035 + uTreble * 0.06) * sin(uTime * speed + aPhase);
      vTwinkle = aLuminosity * tw * (1.0 + uTreble * 0.35);
      vBright = smoothstep(2.5, 6.0, aSize);

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      // Celestial stars retain angular size independent of travel distance;
      // narrow camera FOV zooms them modestly. Pixel ratio tracks the renderer.
      float zoom = clamp(sqrt(projectionMatrix[1][1] / 1.7), 0.75, 1.65);
      float desiredPixels = aSize * uPixelRatio * zoom * (1.0 + 0.15 * uBass + 0.12 * uTreble);
      vTwinkle *= min(1.0, desiredPixels * desiredPixels);
      gl_PointSize = clamp(desiredPixels, 1.0, 12.5);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vBright;

    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;

      float core = exp(-d*d*28.0);
      float halo = exp(-d*d*9.0) * (1.0-smoothstep(0.34,0.50,d)) * 0.24;
      // Smooth PSF, compact core and faint diffraction only on rare bright stars.
      float spikeX = exp(-abs(uv.y) * 28.0) * (1.0-smoothstep(0.04,0.50,abs(uv.x)));
      float spikeY = exp(-abs(uv.x) * 28.0) * (1.0-smoothstep(0.04,0.50,abs(uv.y)));
      float spikes = (spikeX + spikeY) * 0.24 * vBright;
      float alpha = clamp((core + halo + spikes) * vTwinkle * uOpacity, 0.0, 1.0);
      vec3 tint = mix(vColor, vec3(1.0), core * vBright * 0.24);
      gl_FragColor = vec4(tint * (0.92 + core * 0.92 + spikes * 0.48), alpha);
    }
  `
};

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  speed: number;
  maxAge: number;
}

interface BurstCloud {
  points: THREE.Points;
  mat: THREE.PointsMaterial;
  velocities: Float32Array;
  basePositions: Float32Array;
  active: boolean;
  age: number;
  maxAge: number;
}

interface CometUnit {
  group: THREE.Group;
  head: THREE.Mesh;
  tail: THREE.Mesh;
  dustTail: THREE.Mesh;
  semiMajor: number;
  ecc: number;
  incX: number;
  incZ: number;
  angle: number;
  speed: number;
}

interface MeteorUnit {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  length: number;
  active: boolean;
  cooldown: number;
  age: number;
  maxAge: number;
}

export function createDeepSpaceEnvironment(
  scene: THREE.Scene,
  isSoftwareGl: boolean
): DeepSpaceEnvironmentHandle {
  const softCircleTexture = createSoftRadialTexture('rgba(255,255,255,1)', 'rgba(210,235,255,0.45)');
  const disposables: Array<{ dispose: () => void }> = [softCircleTexture];

  // 1. Camera-centered Volumetric Milky Way Sky Dome (infinite scale, never clip-through)
  const atlasWidth = isSoftwareGl ? 512 : 1024;
  const atlasHeight = atlasWidth / 2;
  const skyAtlas = new THREE.DataTexture(createSkyAtlas(atlasWidth, atlasHeight), atlasWidth, atlasHeight);
  skyAtlas.wrapS = THREE.RepeatWrapping;
  skyAtlas.wrapT = THREE.ClampToEdgeWrapping;
  skyAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  skyAtlas.magFilter = THREE.LinearFilter;
  skyAtlas.generateMipmaps = true;
  skyAtlas.colorSpace = THREE.NoColorSpace;
  skyAtlas.needsUpdate = true;
  const skyGeo = new THREE.SphereGeometry(28000, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uSkyAtlas: { value: skyAtlas },
      uBass: { value: 0 },
      uEnergy: { value: 0 },
      uIntensity: { value: 1 },
      uStarsVisible: { value: 1 },
      uNebulaVisible: { value: 1 },
      uZodiacalVisible: { value: 1 },
      uZodiacalSun: { value: new THREE.Vector3(1,0,0) },
      uZodiacalStrength: { value: .10 },
      uAccentColor: { value: new THREE.Color(0x3a6fd8) }
    },
    vertexShader: MilkyWayDomeShader.vertexShader,
    fragmentShader: MilkyWayDomeShader.fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'deep-space-milkyway-dome';
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  scene.add(skyDome);
  disposables.push(skyAtlas, skyGeo, skyMat);

  // 2. Multi-Tier Spectral Twinkling Starfield (astronomical magnitude curve + supergiant glints)
  const starCount = isSoftwareGl ? 15000 : 25000;
  const starGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(starCount * 3);
  const sCols = new Float32Array(starCount * 3);
  const sSizes = new Float32Array(starCount);
  const sPhases = new Float32Array(starCount);
  const sLuminosity = new Float32Array(starCount);
  const starRng = mulberry32(0x5a17d3);
  const randomRange = (a: number, b: number) => a + starRng() * (b - a);

  const spectralPalette = [
    new THREE.Color(0x96c2ff), // O/B blue-white supergiant
    new THREE.Color(0xf4f8ff), // A crisp white
    new THREE.Color(0xfff1c4), // F/G solar yellow-white
    new THREE.Color(0xffbe7b), // K warm amber
    new THREE.Color(0xff8c72), // M soft crimson
    new THREE.Color(0xcde2ff)  // B pale sapphire
  ];

  for (let i = 0; i < starCount; i++) {
    // Lots of tiny red/yellow-white main-sequence stars, rare vivid blue
    // and bright white supergiants. Determinism prevents scene flicker on reload.
    const mag = Math.pow(starRng(), 4.8);
    let sz = 0.74 + Math.pow(mag, 1.3) * 4.9;
    let x = 0, y = 0, z = 0;
    const diskStar = i < starCount * 0.46;
    if (diskStar) {
      const diskR = randomRange(9000, 22500);
      const diskAngle = starRng() * Math.PI * 2;
      const thick = randomRange(-1250, 1250) * (starRng() * 0.65 + 0.35);
      [x, y, z] = galacticToWorld(Math.cos(diskAngle) * diskR, thick, Math.sin(diskAngle) * diskR);
    } else {
      const r = randomRange(11000, 24500);
      const theta = starRng() * Math.PI * 2;
      const mu = randomRange(-1, 1);
      const ring = Math.sqrt(1-mu*mu);
      x = r * ring * Math.cos(theta);
      y = r * mu;
      z = r * ring * Math.sin(theta);
    }
    const beacon = starRng() < 0.004;
    if (beacon) sz = randomRange(5.0, 8.2);
    sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;

    const spectral = starRng();
    const colorIdx = spectral < 0.06 ? 0 : spectral < 0.30 ? 1 :
      spectral < 0.62 ? 2 : spectral < 0.80 ? 3 : spectral < 0.94 ? 4 : 5;
    const c = spectralPalette[colorIdx];
    sCols[i * 3] = c.r; sCols[i * 3 + 1] = c.g; sCols[i * 3 + 2] = c.b;
    sSizes[i] = sz;
    sPhases[i] = starRng() * Math.PI * 2;
    sLuminosity[i] = beacon ? 1.12 : 0.26 + Math.pow(mag, 0.65) * 0.74;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sCols, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhases, 1));
  starGeo.setAttribute('aLuminosity', new THREE.BufferAttribute(sLuminosity, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2) },
      uTreble: { value: 0 },
      uBass: { value: 0 },
      uOpacity: { value: 0.96 }
    },
    vertexShader: SpectralStarShader.vertexShader,
    fragmentShader: SpectralStarShader.fragmentShader,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.name = 'spectral-starfield';
  starField.frustumCulled = false;
  scene.add(starField);
  disposables.push(starGeo, starMat);

  // 2b. Ancient 3D Globular Star Clusters (dense spherical depth landmarks in the halo)
  const clustersGroup = new THREE.Group();
  clustersGroup.name = 'globular-star-clusters';
  const clusterSpecs = [
    { pos: [6800, 4900, -7600], radius: 420, count: isSoftwareGl ? 220 : 420, coreHex: 0xfff0c8, edgeHex: 0xffb878 },
    { pos: [-7900, -3400, -6400], radius: 340, count: isSoftwareGl ? 180 : 320, coreHex: 0xf4f8ff, edgeHex: 0x99ccff },
    { pos: [2600, -5600, 9200], radius: 380, count: isSoftwareGl ? 180 : 320, coreHex: 0xffe8bf, edgeHex: 0xd4a8ff }
  ];
  const clusterCoreC = new THREE.Color();
  const clusterEdgeC = new THREE.Color();
  const clusterMix = new THREE.Color();
  for (const cs of clusterSpecs) {
    const cg = new THREE.BufferGeometry();
    const cp = new Float32Array(cs.count * 3);
    const cc = new Float32Array(cs.count * 3);
    clusterCoreC.setHex(cs.coreHex);
    clusterEdgeC.setHex(cs.edgeHex);
    for (let i = 0; i < cs.count; i++) {
      // Strongly core-concentrated Plummer-like profile
      const u = Math.random();
      const rad = cs.radius * Math.pow(u, 2.3);
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(THREE.MathUtils.randFloatSpread(2));
      cp[i * 3] = rad * Math.sin(ph) * Math.cos(th);
      cp[i * 3 + 1] = rad * Math.sin(ph) * Math.sin(th);
      cp[i * 3 + 2] = rad * Math.cos(ph);
      clusterMix.lerpColors(clusterCoreC, clusterEdgeC, Math.min(1, rad / (cs.radius * 0.72)));
      cc[i * 3] = clusterMix.r;
      cc[i * 3 + 1] = clusterMix.g;
      cc[i * 3 + 2] = clusterMix.b;
    }
    cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
    cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const cm = new THREE.PointsMaterial({
      map: softCircleTexture,
      vertexColors: true,
      size: 28,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const pts = new THREE.Points(cg, cm);
    pts.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
    // Soft glowing unresolved cluster nucleus
    const coreMat = new THREE.SpriteMaterial({
      map: softCircleTexture,
      color: cs.coreHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const coreSpr = new THREE.Sprite(coreMat);
    coreSpr.scale.set(cs.radius * 0.95, cs.radius * 0.95, 1);
    pts.add(coreSpr);
    clustersGroup.add(pts);
    disposables.push(cg, cm, coreMat);
  }
  scene.add(clustersGroup);

  // Compact blue/white OB associations embedded in distant emission clouds.
  // One draw call for all associations; no per-star animation on the CPU.
  const nurseryGeo = new THREE.BufferGeometry();
  const perNursery = isSoftwareGl ? 100 : 230;
  const nurseryCenters = [
    [-8200, 1380, 5350], [7820, 1990, -5530], [-4400, -2400, 9450], [9000, -3200, 6350]
  ];
  const nurseryCount = perNursery * nurseryCenters.length;
  const nPos = new Float32Array(nurseryCount*3);
  const nCols = new Float32Array(nurseryCount*3);
  const nSize = new Float32Array(nurseryCount);
  const nPhase = new Float32Array(nurseryCount);
  const nLum = new Float32Array(nurseryCount);
  const nurseryRng = mulberry32(0x619f83);
  const nurseryBlue = new THREE.Color(0x83c9ff), nurseryWhite = new THREE.Color(0xfff3d2);
  const nurseryTint = new THREE.Color();
  let ni=0;
  for(const center of nurseryCenters){
    for(let j=0;j<perNursery;j++,ni++){
      const angle=nurseryRng()*Math.PI*2;
      const radius=Math.pow(nurseryRng(),1.9)*420;
      const y=(nurseryRng()-.5)*radius*.92;
      nPos[ni*3]=center[0]+Math.cos(angle)*radius;
      nPos[ni*3+1]=center[1]+y;
      nPos[ni*3+2]=center[2]+Math.sin(angle)*radius*.72;
      const mass=Math.pow(nurseryRng(),3.2);
      nurseryTint.lerpColors(nurseryWhite,nurseryBlue,nurseryRng()*.9);
      nCols[ni*3]=nurseryTint.r;
      nCols[ni*3+1]=nurseryTint.g;
      nCols[ni*3+2]=nurseryTint.b;
      nSize[ni]=.78+Math.pow(mass,1.2)*2.9;
      nLum[ni]=.31+mass*.62;
      nPhase[ni]=nurseryRng()*Math.PI*2;
    }
  }
  nurseryGeo.setAttribute('position',new THREE.BufferAttribute(nPos,3));
  nurseryGeo.setAttribute('color',new THREE.BufferAttribute(nCols,3));
  nurseryGeo.setAttribute('aSize',new THREE.BufferAttribute(nSize,1));
  nurseryGeo.setAttribute('aPhase',new THREE.BufferAttribute(nPhase,1));
  nurseryGeo.setAttribute('aLuminosity',new THREE.BufferAttribute(nLum,1));
  const nurseries=new THREE.Points(nurseryGeo,starMat);
  nurseries.name='open-star-forming-associations';
  scene.add(nurseries);
  disposables.push(nurseryGeo);

  // 3. 7 Diverse Extragalactic Landmarks (barred spirals, Sombrero edge-on, deep-field) + Pulsar
  const galaxiesGroup = new THREE.Group();
  galaxiesGroup.name = 'distant-galaxies';
  const galaxySpecs = [
    // Grand Andromeda-style barred spiral
    { pos: [-9600, 3600, -13400], sx: 4600, sy: 1950, rot: 0.36, op: 0.64, type: 'spiral', core: 'rgba(255,246,216,0.92)', arm: 'rgba(115,172,255,0.40)', knot: 'rgba(255,115,175,0.52)', arms: 2, seed: 11 },
    // Warm multi-arm spiral galaxy
    { pos: [11200, -2400, -13800], sx: 3600, sy: 2150, rot: -0.62, op: 0.56, type: 'spiral', core: 'rgba(255,228,198,0.88)', arm: 'rgba(218,148,225,0.34)', knot: 'rgba(255,165,120,0.48)', arms: 3, seed: 23 },
    // Edge-on Sombrero galaxy with crisp dark equatorial dust lane
    { pos: [-2600, -5200, 14800], sx: 4100, sy: 2050, rot: 0.18, op: 0.62, type: 'edge', core: '', arm: '', knot: '', arms: 2, seed: 37 },
    // Face-on sapphire spiral deep-field landmark
    { pos: [5200, 6800, 11800], sx: 2650, sy: 2250, rot: 0.85, op: 0.46, type: 'spiral', core: 'rgba(225,246,255,0.86)', arm: 'rgba(78,176,245,0.32)', knot: 'rgba(145,235,255,0.45)', arms: 2, seed: 53 },
    // Far faint edge-on lenticular galaxy
    { pos: [-13800, 1200, 4800], sx: 2900, sy: 1450, rot: -0.45, op: 0.42, type: 'edge', core: '', arm: '', knot: '', arms: 2, seed: 61 },
    // Ultra-distant amber spiral
    { pos: [14200, 3900, 5600], sx: 2100, sy: 1120, rot: 1.25, op: 0.36, type: 'spiral', core: 'rgba(255,235,195,0.82)', arm: 'rgba(245,175,115,0.28)', knot: 'rgba(255,135,145,0.40)', arms: 2, seed: 79 },
    // Ultra-distant violet-blue Whirlpool companion
    { pos: [-6800, 7400, -10200], sx: 2300, sy: 1480, rot: -1.1, op: 0.38, type: 'spiral', core: 'rgba(245,240,255,0.84)', arm: 'rgba(142,125,248,0.30)', knot: 'rgba(235,110,195,0.44)', arms: 2, seed: 97 }
  ];
  for (const g of galaxySpecs) {
    const tex =
      g.type === 'edge'
        ? createEdgeOnGalaxyTexture()
        : createSpiralGalaxyTexture(g.core, g.arm, g.knot, g.arms, g.seed);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: Math.min(.80,g.op*1.18),
      rotation: g.rot,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(g.pos[0], g.pos[1], g.pos[2]);
    spr.scale.set(g.sx*1.34, g.sy*1.28, 1);
    galaxiesGroup.add(spr);
    disposables.push(tex, mat);
  }

  // Distant rotating Pulsar with volumetric relativistic polar jets
  const pulsarGroup = new THREE.Group();
  pulsarGroup.position.set(10800, 4400, -8200);
  pulsarGroup.rotation.z = 0.52;
  const pulsarCoreMat = new THREE.SpriteMaterial({
    map: softCircleTexture,
    color: 0x9ef4ff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const makeVolumetricPlumeMaterial = (colorHex: number, opacity: number, bend = 0.0) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
        uBend: { value: bend }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uBend;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec3 displaced=position;
          float tailFraction=vUv.y;
          float curve=tailFraction*tailFraction*max(0.0,position.y)*uBend;
          displaced.x+=curve*(0.86+0.14*sin(uTime*.65+tailFraction*4.));
          displaced.z+=curve*.16*sin(tailFraction*3.8-uTime*.48);
          vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float lengthFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.85) * smoothstep(0.0, 0.08, vUv.y);
          float edge = pow(clamp(abs(dot(normalize(vNormal), normalize(vViewPos))), 0.0, 1.0), 1.65);
          float streak = 0.78 + 0.22*sin(vUv.y*18.0-uTime*4.5+vUv.x*12.56);
          float thread = 0.74+0.26*sin(vUv.x*31.4159 + sin(vUv.y*9.0-uTime*.9)*1.4);
          float a = lengthFade * edge * streak * thread * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor * (1.0 + (1.0 - vUv.y) * 0.45), clamp(a, 0.0, 0.88));
        }
      `,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });

  const pulsarCore = new THREE.Sprite(pulsarCoreMat);
  pulsarCore.scale.set(280, 280, 1);
  pulsarGroup.add(pulsarCore);

  const jetGeo = new THREE.ConeGeometry(52, 1850, 18, 1, true);
  jetGeo.translate(0, 925, 0);
  const jetMat = makeVolumetricPlumeMaterial(0x5ae2ff, 0.28);
  const jetTop = new THREE.Mesh(jetGeo, jetMat);
  const jetBot = new THREE.Mesh(jetGeo, jetMat);
  jetBot.rotation.x = Math.PI;
  pulsarGroup.add(jetTop, jetBot);
  // Subtle relativistic pulsar ring
  const pRingGeo = new THREE.RingGeometry(240, 275, 48);
  const pRingMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const pRing = new THREE.Mesh(pRingGeo, pRingMat);
  pRing.rotation.x = Math.PI / 2;
  pulsarGroup.add(pRing);

  galaxiesGroup.add(pulsarGroup);
  disposables.push(pulsarCoreMat, jetGeo, jetMat, pRingGeo, pRingMat);
  scene.add(galaxiesGroup);
  const phenomena = createEnvironmentPhenomena(isSoftwareGl);
  let phenomenaVisible = true;
  scene.add(phenomena.group);

  // 3b. 7 Layered Filamentary Emission & Reflection Nebulae (true cosmic nurseries)
  const nebulaCloudsGroup = new THREE.Group();
  nebulaCloudsGroup.name = 'emission-nebula-clouds';
  const nebulaSpecs: Array<{
    pos: [number, number, number];
    scale: number;
    sy: number;
    rot: number;
    p: [number, number, number];
    s: [number, number, number];
    opacity: number;
    seed: number;
    ring?: boolean;
  }> = [
    // Carina-style Teal & Golden ionization cloud
    { pos: [-8600, 1400, 5200], scale: 8200, sy: 0.72, rot: 0.25, p: [22, 168, 215], s: [248, 178, 92], opacity: 0.52, seed: 3 },
    // Orion-style Rose & Violet nebula
    { pos: [7900, 1900, -5600], scale: 7600, sy: 0.78, rot: -0.42, p: [224, 68, 148], s: [115, 92, 238], opacity: 0.45, seed: 17 },
    // Deep-field Indigo reflection cloud
    { pos: [2100, -4200, -10200], scale: 9600, sy: 0.68, rot: 0.55, p: [62, 118, 245], s: [32, 175, 220], opacity: 0.45, seed: 29 },
    // Eagle-style Amber dust pillars
    { pos: [-4400, -2400, 9400], scale: 7400, sy: 0.76, rot: -0.18, p: [242, 148, 68], s: [188, 68, 118], opacity: 0.40, seed: 41 },
    // Helix-style subtle glowing planetary ring nebula
    { pos: [9200, -3200, 6200], scale: 3600, sy: 0.92, rot: 0.7, p: [52, 218, 228], s: [240, 110, 95], opacity: 0.34, seed: 67, ring: true },
    // Veil-style delicate blue filaments high overhead
    { pos: [-1800, 6800, -3200], scale: 8800, sy: 0.56, rot: 1.05, p: [78, 165, 255], s: [195, 88, 215], opacity: 0.28, seed: 83 },
    // Rosette-style coral emission nursery
    { pos: [-11200, -900, -4800], scale: 6800, sy: 0.85, rot: -0.82, p: [232, 92, 108], s: [120, 62, 180], opacity: 0.30, seed: 109, ring: true }
  ];
  const nebulaMats: THREE.ShaderMaterial[] = [];
  const nebulaPlane = new THREE.PlaneGeometry(1,1);
  disposables.push(nebulaPlane);
  for (const ns of nebulaSpecs) {
    const tex = createFilamentNebulaTexture(ns.p, ns.s, ns.seed, Boolean(ns.ring), isSoftwareGl ? 192 : 320);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap:{value:tex},uTime:{value:0},uOpacity:{value:ns.opacity},
        uEnergy:{value:0},uSeed:{value:ns.seed*.075},uTilt:{value:ns.rot}
      },
      defines:isSoftwareGl? {LOW_DETAIL:1}: {},
      vertexShader:animatedNebulaVertex,fragmentShader:animatedNebulaFragment,
      transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,depthTest:true,fog:false,toneMapped:false,side:THREE.DoubleSide
    });
    mat.userData.baseOpacity = Math.min(.82,ns.opacity*1.14);
    const cloud = new THREE.Mesh(nebulaPlane,mat);
    cloud.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
    cloud.scale.set(ns.scale*1.20, ns.scale * ns.sy*1.16, 1);
    cloud.frustumCulled=false;
    cloud.name='layered-emission-cloud-'+ns.seed;
    nebulaCloudsGroup.add(cloud);
    nebulaMats.push(mat);
    disposables.push(tex, mat);
  }
  scene.add(nebulaCloudsGroup);

  // Visibility marker retained for the public environment handle; the
  // actual zodiacal light is directional scattering in the sky shader.
  // No geometry intersects planets or produces a rectangular ecliptic edge.
  const zodGeo=new THREE.BufferGeometry();
  const zodMat=new THREE.MeshBasicMaterial({visible:false});
  const zodiacalBand=new THREE.Mesh(zodGeo,zodMat);
  zodiacalBand.name='zodiacal-light-control';
  scene.add(zodiacalBand);
  disposables.push(zodGeo,zodMat);

  // 3d. Vast Spherical Oort Cloud & Delicate Heliopause Boundary (true Solar System frontier)
  const oortCount = isSoftwareGl ? 2000 : 3800;
  const oortGeo = new THREE.BufferGeometry();
  const oPos = new Float32Array(oortCount * 3);
  const oCol = new Float32Array(oortCount * 3);
  const oortA = new THREE.Color(0x88c8ff);
  const oortB = new THREE.Color(0xdbefff);
  const oortMix = new THREE.Color();
  for (let i = 0; i < oortCount; i++) {
    const r = THREE.MathUtils.randFloat(2150, 5600);
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(THREE.MathUtils.randFloatSpread(2));
    oPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    oPos[i * 3 + 1] = r * Math.cos(ph);
    oPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    oortMix.lerpColors(oortA, oortB, Math.random());
    oCol[i * 3] = oortMix.r;
    oCol[i * 3 + 1] = oortMix.g;
    oCol[i * 3 + 2] = oortMix.b;
  }
  oortGeo.setAttribute('position', new THREE.BufferAttribute(oPos, 3));
  oortGeo.setAttribute('color', new THREE.BufferAttribute(oCol, 3));
  const oortMat = new THREE.PointsMaterial({
    map: softCircleTexture,
    vertexColors: true,
    size: 12,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const oortCloud = new THREE.Points(oortGeo, oortMat);
  oortCloud.name = 'oort-cloud-sphere';
  scene.add(oortCloud);
  disposables.push(oortGeo, oortMat);

  const helioGeo = new THREE.SphereGeometry(2080, 48, 32);
  const helioMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(HeliopauseShader.uniforms),
    vertexShader: HeliopauseShader.vertexShader,
    fragmentShader: HeliopauseShader.fragmentShader,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const heliopauseShell = new THREE.Mesh(helioGeo, helioMat);
  heliopauseShell.name = 'heliopause-boundary';
  scene.add(heliopauseShell);
  disposables.push(helioGeo, helioMat);

  // 4. Solar Wind Outward Stream Particles
  const windCount = isSoftwareGl ? 600 : 1200;
  const windGeo = new THREE.BufferGeometry();
  const windPos = new Float32Array(windCount * 3);
  const windDir = new Float32Array(windCount * 3);
  const windRad = new Float32Array(windCount);
  const windSpeed = new Float32Array(windCount);
  for (let i = 0; i < windCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(THREE.MathUtils.randFloatSpread(0.85));
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.cos(phi) * 0.45;
    const dz = Math.sin(phi) * Math.sin(theta);
    const r = THREE.MathUtils.randFloat(60, 1450);
    windDir[i * 3] = dx;
    windDir[i * 3 + 1] = dy;
    windDir[i * 3 + 2] = dz;
    windRad[i] = r;
    windSpeed[i] = THREE.MathUtils.randFloat(42, 118);
    windPos[i * 3] = dx * r;
    windPos[i * 3 + 1] = dy * r;
    windPos[i * 3 + 2] = dz * r;
  }
  const windAttr = new THREE.BufferAttribute(windPos, 3).setUsage(THREE.DynamicDrawUsage);
  windGeo.setAttribute('position', windAttr);
  windGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1560);
  const windMat = new THREE.PointsMaterial({
    map: softCircleTexture,
    color: 0xffd59c,
    size: 4.5,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const solarWind = new THREE.Points(windGeo, windMat);
  solarWind.name = 'solar-wind-stream';
  scene.add(solarWind);
  disposables.push(windGeo, windMat);

  // 5. Active Icy Comets with Twin Tails (Cyan Ion Tail + Warm Curved Dust Tail)
  const cometsGroup = new THREE.Group();
  cometsGroup.name = 'active-comets';
  const comets: CometUnit[] = [];
  const cometConfigs = [
    { semiMajor: 620, ecc: 0.62, incX: 0.34, incZ: 0.18, angle: 0.7, speed: 0.16, color: 0x8ae9ff },
    { semiMajor: 980, ecc: 0.54, incX: -0.28, incZ: 0.42, angle: 3.4, speed: 0.10, color: 0x99d6ff },
    { semiMajor: 460, ecc: 0.68, incX: 0.18, incZ: -0.32, angle: 5.1, speed: 0.20, color: 0x7ef3e5 },
    { semiMajor: 1420, ecc: 0.58, incX: -0.46, incZ: 0.22, angle: 2.1, speed: 0.065, color: 0x99e0ff }
  ];
  for (const cfg of cometConfigs) {
    const cg = new THREE.Group();
    const headGeo = new THREE.SphereGeometry(2.2, 14, 14);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xeafbff });
    const head = new THREE.Mesh(headGeo, headMat);
    cg.add(head);

    const haloMat = new THREE.SpriteMaterial({
      map: softCircleTexture,
      color: cfg.color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(18, 18, 1);
    head.add(halo);

    const tailGeo = new THREE.CylinderGeometry(10.5, 1.4, 145, 14, isSoftwareGl?5:12, true);
    tailGeo.translate(0, 72.5, 0);
    const tailMat = makeVolumetricPlumeMaterial(cfg.color, 0.53, 0.027);
    const tail = new THREE.Mesh(tailGeo, tailMat);
    cg.add(tail);

    const dustTailGeo = new THREE.CylinderGeometry(17, 2.0, 112, 14, isSoftwareGl?5:12, true);
    dustTailGeo.translate(0, 56, 0);
    const dustTailMat = makeVolumetricPlumeMaterial(0xffdfb0, 0.34, 0.19);
    const dustTail = new THREE.Mesh(dustTailGeo, dustTailMat);
    cg.add(dustTail);

    cometsGroup.add(cg);
    comets.push({
      group: cg,
      head,
      tail,
      dustTail,
      semiMajor: cfg.semiMajor,
      ecc: cfg.ecc,
      incX: cfg.incX,
      incZ: cfg.incZ,
      angle: cfg.angle,
      speed: cfg.speed
    });
    disposables.push(headGeo, headMat, haloMat, tailGeo, tailMat, dustTailGeo, dustTailMat);
  }
  scene.add(cometsGroup);

  // 6. Reusable Audio-Reactive Explosion / Shockwave Pool
  const burstGroup = new THREE.Group();
  burstGroup.name = 'music-reactive-explosions';
  scene.add(burstGroup);

  const shockRings: ShockRing[] = [];
  const ringGeo = new THREE.RingGeometry(42, 48, 72);
  disposables.push(ringGeo);

  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffaa44,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.12 : -0.18);
    mesh.rotation.y = i * 0.4;
    mesh.visible = false;
    burstGroup.add(mesh);
    shockRings.push({ mesh, mat, active: false, age: 0, speed: 5.5, maxAge: 2.2 });
    disposables.push(mat);
  }

  const bursts: BurstCloud[] = [];
  const sparkCount = isSoftwareGl ? 220 : 420;
  for (let b = 0; b < 2; b++) {
    const bGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(sparkCount * 3);
    const bBase = new Float32Array(sparkCount * 3);
    const bVel = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(THREE.MathUtils.randFloatSpread(2));
      const spd = THREE.MathUtils.randFloat(140, 480);
      const sx = Math.sin(ph) * Math.cos(th);
      const sy = Math.sin(ph) * Math.sin(th) * 0.65;
      const sz = Math.cos(ph);
      bBase[i * 3] = sx * 42;
      bBase[i * 3 + 1] = sy * 42;
      bBase[i * 3 + 2] = sz * 42;
      bPos[i * 3] = bBase[i * 3];
      bPos[i * 3 + 1] = bBase[i * 3 + 1];
      bPos[i * 3 + 2] = bBase[i * 3 + 2];
      bVel[i * 3] = sx * spd;
      bVel[i * 3 + 1] = sy * spd;
      bVel[i * 3 + 2] = sz * spd;
    }
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    const bMat = new THREE.PointsMaterial({
      map: softCircleTexture,
      color: b === 0 ? 0xffbb55 : 0x55d8ff,
      size: 7.5,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const pts = new THREE.Points(bGeo, bMat);
    pts.visible = false;
    burstGroup.add(pts);
    bursts.push({
      points: pts,
      mat: bMat,
      velocities: bVel,
      basePositions: bBase,
      active: false,
      age: 0,
      maxAge: 1.8
    });
    disposables.push(bGeo, bMat);
  }

  let nextRingIdx = 0;
  let nextBurstIdx = 0;
  let nebulaIntensityVal = 1.0;
  let lensFlareEnabled = true;

  // 7. Volumetric Solar Flare Halo Sprite + Anamorphic Diffraction Streak
  const flareTex = createSoftRadialTexture('rgba(255,248,225,0.92)', 'rgba(255,165,70,0.28)');
  const flareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffc97a,
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const solarFlareSprite = new THREE.Sprite(flareMat);
  solarFlareSprite.name = 'solar-flare-halo';
  solarFlareSprite.scale.set(295, 295, 1);
  scene.add(solarFlareSprite);
  disposables.push(flareTex, flareMat);

  const anamorphicTex = createAnamorphicFlareTexture();
  const anamorphicMat = new THREE.SpriteMaterial({
    map: anamorphicTex,
    color: 0xffe8c2,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const anamorphicFlareSprite = new THREE.Sprite(anamorphicMat);
  anamorphicFlareSprite.name = 'solar-anamorphic-flare';
  anamorphicFlareSprite.scale.set(540, 270, 1);
  scene.add(anamorphicFlareSprite);
  disposables.push(anamorphicTex, anamorphicMat);

  // 8. Dual-Layer Parallax Cosmic Dust Motes (foreground planetary + outer interstellar haze)
  const dustCount = isSoftwareGl ? 850 : 1800;
  const dustGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(dustCount * 3);
  const dCol = new Float32Array(dustCount * 3);
  const dProfile=new Float32Array(dustCount*2);
  const dustRandom=mulberry32(0x2a81e9);
  const dustA = new THREE.Color(0x8ed2ff);
  const dustB = new THREE.Color(0xffd2a6);
  const dustMix = new THREE.Color();
  for (let i = 0; i < dustCount; i++) {
    const isOuter = i > dustCount * 0.62;
    const r = isOuter ? 1800+dustRandom()*2600 : 150+dustRandom()*1700;
    const th = dustRandom() * Math.PI * 2;
    dPos[i * 3] = Math.cos(th) * r;
    dPos[i * 3 + 1] = (dustRandom()-.5)*(isOuter ? 1600 : 480);
    dPos[i * 3 + 2] = Math.sin(th) * r;
    dustMix.lerpColors(dustA, dustB, dustRandom());
    dProfile[i*2]=dustRandom(); dProfile[i*2+1]=dustRandom()*6.283185;
    dCol[i * 3] = dustMix.r;
    dCol[i * 3 + 1] = dustMix.g;
    dCol[i * 3 + 2] = dustMix.b;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  dustGeo.setAttribute('aProfile',new THREE.BufferAttribute(dProfile,2));
  const dustMat = new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uOpacity:{value:.28},uPixelRatio:{value:1}},
    vertexShader:`
      attribute vec2 aProfile;
      uniform float uTime;uniform float uPixelRatio;
      varying vec3 vTint;varying float vAlpha;varying float vShape;
      void main(){
        vec3 p=position;
        // A localized slow drift, not an entire wallpaper sliding around.
        float t=uTime*.19+aProfile.y;
        p+=vec3(sin(t),sin(t*.71+aProfile.y),cos(t*1.12))*mix(.5,6.,aProfile.x);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float distanceToCamera=max(1.,-mv.z);
        float fade=smoothstep(8.,40.,distanceToCamera)*(1.-smoothstep(2200.,6200.,distanceToCamera));
        float size=mix(1.0,3.4,pow(aProfile.x,3.))*clamp(220./distanceToCamera,.38,1.8);
        gl_PointSize=clamp(size*uPixelRatio,1.,6.);
        vAlpha=fade*min(1.,size*size)*(.43+.57*aProfile.x);
        vTint=color;vShape=aProfile.x;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float uOpacity;varying vec3 vTint;varying float vAlpha;varying float vShape;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float core=exp(-dot(p,p)*18.);
        float halo=exp(-dot(p,p)*7.)*.23;
        float a=(core+halo)*vAlpha*uOpacity*(1.-smoothstep(.36,.5,length(p)));
        gl_FragColor=vec4(mix(vTint,vec3(1.),core*.14*vShape),a);
      }`,
    vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false
  });
  const dustMotes = new THREE.Points(dustGeo, dustMat);
  dustMotes.name = 'cosmic-dust-motes';
  scene.add(dustMotes);
  disposables.push(dustGeo, dustMat);

  // 9. Shooting Stars / Deep-Space Meteors Pool
  const meteorsGroup = new THREE.Group();
  meteorsGroup.name = 'deep-space-meteors';
  const meteors: MeteorUnit[] = [];
  for (let i = 0; i < 5; i++) {
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3).setUsage(THREE.DynamicDrawUsage));
    const meteorTint = new THREE.Color(i%2===1?0xffe4b8:0xa6e8ff);
    mGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array([
      meteorTint.r*1.5,meteorTint.g*1.5,meteorTint.b*1.5,
      meteorTint.r*.02,meteorTint.g*.02,meteorTint.b*.02
    ]),3));
    const mMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      vertexColors:true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const line = new THREE.Line(mGeo, mMat);
    line.frustumCulled=false;
    line.visible = false;
    meteorsGroup.add(line);
    meteors.push({
      line,
      mat: mMat,
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(1, -0.2, 0.3).normalize(),
      speed: 2600,
      length: 420,
      active: false,
      cooldown: 1.8 + i * 2.7,
      age: 0,
      maxAge: 1.6
    });
    disposables.push(mGeo, mMat);
  }
  scene.add(meteorsGroup);

  const spawnBeatBurst = (strength: number, accentHex: number, heavy: boolean) => {
    const ring = shockRings[nextRingIdx];
    nextRingIdx = (nextRingIdx + 1) % shockRings.length;
    ring.active = true;
    ring.age = 0;
    ring.speed = 4.5 + strength * 5.2;
    ring.maxAge = 1.7 + strength * 0.9;
    ring.mat.color.setHex(accentHex);
    ring.mesh.rotation.x = Math.PI / 2 + THREE.MathUtils.randFloatSpread(0.32);
    ring.mesh.rotation.z = THREE.MathUtils.randFloatSpread(0.32);
    ring.mesh.scale.setScalar(1);
    ring.mesh.visible = true;

    if (heavy) {
      const burst = bursts[nextBurstIdx];
      nextBurstIdx = (nextBurstIdx + 1) % bursts.length;
      burst.active = true;
      burst.age = 0;
      burst.maxAge = 1.45 + strength * 0.65;
      burst.mat.color.setHex(nextBurstIdx === 0 ? 0x66dcff : accentHex);
      const posAttr = burst.points.geometry.attributes.position as THREE.BufferAttribute;
      (posAttr.array as Float32Array).set(burst.basePositions);
      posAttr.needsUpdate = true;
      burst.points.visible = true;
    }
  };

  let lastBeatAt = -1;
  let cutsceneWasActive=false;
  return {
    skyDome,
    starField,
    galaxiesGroup,
    nebulaCloudsGroup,
    zodiacalBand,
    solarWind,
    cometsGroup,
    burstGroup,
    solarFlareSprite,
    anamorphicFlareSprite,
    dustMotes,
    softCircleTexture,
    phenomenaCatalog: PHENOMENA,
    update(time, dt, audio, syncStrength, sunTintHex, isCutsceneActive, triggerExplosion = false, cameraPos, pixelRatio) {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const b = audio.bass * syncStrength;
      const m = audio.mid * syncStrength;
      const tr = audio.treble * syncStrength;
      const en = audio.energy * syncStrength;
      const bs = audio.beatStrength * syncStrength;

      // Keep the Milky Way sky dome infinitely centered on the camera
      if (cameraPos) {
        skyDome.position.copy(cameraPos);
        starField.position.copy(cameraPos);
      }

      if (typeof pixelRatio === 'number' && Number.isFinite(pixelRatio)) {
        starMat.uniforms.uPixelRatio.value = Math.max(0.35, Math.min(2.5, pixelRatio));
      }

      skyMat.uniforms.uBass.value = Math.min(1.6, b);
      skyMat.uniforms.uEnergy.value = Math.min(1.6, en);
      skyMat.uniforms.uIntensity.value = nebulaIntensityVal;
      skyMat.uniforms.uAccentColor.value.setHex(sunTintHex);

      // Quiet ambient phenomena during the authored cosmic explosion.
      phenomena.setVisible(phenomenaVisible && starField.visible);
      phenomena.update(time,en,isCutsceneActive);
      nurseries.visible=starField.visible&&!isCutsceneActive;
      meteorsGroup.visible=starField.visible&&!isCutsceneActive;
      burstGroup.visible=!isCutsceneActive;
      if(isCutsceneActive&&!cutsceneWasActive){
        for(const ring of shockRings){ring.active=false;ring.mesh.visible=false;}
        for(const cloud of bursts){cloud.active=false;cloud.points.visible=false;}
      }
      cutsceneWasActive=isCutsceneActive;
      // Slowly spin distant pulsar jets & animate plume shaders
      pulsarGroup.rotation.y += safeDt * 1.15;
      jetMat.uniforms.uTime.value = time;

      // Subtle slow cosmic rotation on Oort cloud & globular halo landmarks
      oortCloud.rotation.y += safeDt * 0.0018;
      oortCloud.rotation.z += safeDt * 0.0005;
      clustersGroup.rotation.y += safeDt * 0.0004;

      // Heliopause shimmering boundary (gentle scale breathing)
      helioMat.uniforms.uTime.value = time;
      helioMat.uniforms.uIntensity.value = Math.max(0.35, nebulaIntensityVal * 0.9);

      // Emission nebula breathing with music
      const nebScale = nebulaIntensityVal * (1.0 + en * 0.25);
      if(nebulaCloudsGroup.visible){
        for (let i = 0; i < nebulaMats.length; i++) {
          const u=nebulaMats[i].uniforms;
          u.uTime.value=time;
          u.uEnergy.value=isCutsceneActive?0:Math.min(1.5,en);
          u.uOpacity.value=Math.min(.85,nebulaMats[i].userData.baseOpacity*nebScale);
        }
      }

      // Directional brightness: smooth in both longitude and latitude.
      const zodUniform=skyMat.uniforms.uZodiacalSun.value;
      if(cameraPos&&cameraPos.lengthSq()>1e-6)zodUniform.copy(cameraPos).negate().normalize();
      skyMat.uniforms.uZodiacalVisible.value=zodiacalBand.visible&&!isCutsceneActive?1:0;
      skyMat.uniforms.uZodiacalStrength.value=Math.min(.14,.09+en*.027);

      starMat.uniforms.uTime.value = time;
      starMat.uniforms.uTreble.value = Math.min(1.6, tr);
      starMat.uniforms.uBass.value = Math.min(1.6, b);

      // Solar wind drift
      if (solarWind.visible) {
        const windMult = 1.0 + en * 3.2 + bs * 2.0;
        for (let i = 0; i < windCount; i++) {
          let r = windRad[i] + windSpeed[i] * windMult * safeDt;
          if (r > 1520) r = 52;
          windRad[i] = r;
          windPos[i * 3] = windDir[i * 3] * r;
          windPos[i * 3 + 1] = windDir[i * 3 + 1] * r;
          windPos[i * 3 + 2] = windDir[i * 3 + 2] * r;
        }
        windAttr.needsUpdate = true;
        windMat.opacity = Math.min(0.58, 0.12 + en * 0.28 + tr * 0.12);
        windMat.color.setHex(sunTintHex);
      }

      // Twin-tail Comets orbital motion
      for (let i = 0; i < comets.length; i++) {
        const cm = comets[i];
        cm.angle += cm.speed * (1.0 + en * 0.65) * safeDt;
        const r = (cm.semiMajor * (1 - cm.ecc * cm.ecc)) / (1 + cm.ecc * Math.cos(cm.angle));
        const x0 = r * Math.cos(cm.angle);
        const z0 = r * Math.sin(cm.angle);
        const y1 = -z0 * Math.sin(cm.incX);
        const z1 = z0 * Math.cos(cm.incX);
        const x2 = x0 * Math.cos(cm.incZ) - y1 * Math.sin(cm.incZ);
        const y2 = x0 * Math.sin(cm.incZ) + y1 * Math.cos(cm.incZ);

        cm.group.position.set(x2, y2, z1);
        _vecA.set(x2, y2, z1).normalize();
        cm.tail.quaternion.setFromUnitVectors(_up, _vecA);

        _vecC.copy(_vecA).addScaledVector(_up, 0.08);
        _vecC.x += Math.sin(cm.angle) * 0.24;
        _vecC.z -= Math.cos(cm.angle) * 0.24;
        _vecC.normalize();
        cm.dustTail.quaternion.setFromUnitVectors(_up, _vecC);

        const tailScale = 0.85 + Math.min(1.4, (450 / Math.max(120, r)) * 0.7) + m * 0.45;
        cm.tail.scale.set(1 + b * 0.4, tailScale, 1 + b * 0.4);
        cm.dustTail.scale.set(1 + b * 0.3, tailScale * 0.82, 1 + b * 0.3);
        (cm.tail.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
        (cm.dustTail.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
      }

      if (!isCutsceneActive) {
        if (triggerExplosion) {
          spawnBeatBurst(1.1, 0x38bdf8, true);
        } else if (audio.isBeat && bs > 0.38 && time-lastBeatAt>0.24) {
          lastBeatAt=time;
          const isHeavyDrop = bs > 0.68;
          const burstColor = isHeavyDrop
            ? tr > 0.42
              ? 0x56d8ff
              : 0xff5a9d
            : sunTintHex;
          spawnBeatBurst(bs, burstColor, isHeavyDrop);
        }
      }

      for (let i = 0; i < shockRings.length; i++) {
        const sr = shockRings[i];
        if (!sr.active) continue;
        sr.age += safeDt;
        const p = sr.age / sr.maxAge;
        if (p >= 1) {
          sr.active = false;
          sr.mesh.visible = false;
          continue;
        }
        const scale = 1.0 + sr.age * sr.speed * (1.0 + b * 0.4);
        sr.mesh.scale.set(scale, scale, 1);
        sr.mat.opacity = Math.pow(1 - p, 1.7) * Math.min(0.85, 0.42 + bs * 0.45);
      }

      for (let i = 0; i < bursts.length; i++) {
        const bc = bursts[i];
        if (!bc.active) continue;
        bc.age += safeDt;
        const p = bc.age / bc.maxAge;
        if (p >= 1) {
          bc.active = false;
          bc.points.visible = false;
          continue;
        }
        const posAttr = bc.points.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const drag = 1 - Math.exp(-2.2 * safeDt);
        const speedMul = safeDt * (1 - p * 0.55) * (1 + b * 0.6);
        for (let k = 0; k < arr.length; k += 3) {
          _vecB.set(bc.velocities[k], bc.velocities[k + 1], bc.velocities[k + 2]);
          arr[k] += _vecB.x * speedMul;
          arr[k + 1] += _vecB.y * speedMul;
          arr[k + 2] += _vecB.z * speedMul;
          arr[k] += -arr[k + 2] * drag * 0.008;
          arr[k + 2] += arr[k] * drag * 0.008;
        }
        posAttr.needsUpdate = true;
        bc.mat.opacity = Math.pow(1 - p, 1.5) * 0.85;
      }

      const showSolarGlow = !isCutsceneActive && lensFlareEnabled;
      solarFlareSprite.visible = !isCutsceneActive;
      anamorphicFlareSprite.visible = showSolarGlow;
      if (!isCutsceneActive) {
        const flareScale = 280 + Math.sin(time * 0.9) * 14 + en * 125 + bs * 95;
        solarFlareSprite.scale.set(flareScale, flareScale, 1);
        flareMat.opacity = Math.min(0.88, 0.44 + en * 0.25 + bs * 0.22);
        flareMat.color.setHex(sunTintHex);

        if (lensFlareEnabled) {
          const aW = 540 + Math.sin(time * 0.7) * 28 + en * 210 + bs * 180;
          const aH = 260 + en * 80 + bs * 70;
          anamorphicFlareSprite.scale.set(aW, aH, 1);
          anamorphicMat.opacity = Math.min(0.76, 0.34 + en * 0.22 + bs * 0.18);
          anamorphicMat.color.setHex(sunTintHex);
        }
      }

      dustMotes.rotation.y += safeDt * (0.004 + en * 0.015);
      dustMat.uniforms.uOpacity.value=Math.min(.58,.28+en*.20);
      dustMat.uniforms.uTime.value=time;
      if(typeof pixelRatio==='number'&&Number.isFinite(pixelRatio))dustMat.uniforms.uPixelRatio.value=Math.max(.35,Math.min(2.5,pixelRatio));

      if(meteorsGroup.visible) for (let i = 0; i < meteors.length; i++) {
        const mt = meteors[i];
        if (!mt.active) {
          mt.cooldown -= safeDt;
          if (mt.cooldown <= 0) {
            mt.active = true;
            mt.age = 0;
            mt.maxAge = THREE.MathUtils.randFloat(1.1, 1.9);
            const r = THREE.MathUtils.randFloat(4200, 8200);
            const th = Math.random() * Math.PI * 2;
            const ph = THREE.MathUtils.randFloat(0.35, 2.75);
            mt.pos.set(
              r * Math.sin(ph) * Math.cos(th),
              r * Math.cos(ph),
              r * Math.sin(ph) * Math.sin(th)
            );
            mt.dir.set(
              THREE.MathUtils.randFloatSpread(2),
              THREE.MathUtils.randFloat(-0.7, 0.35),
              THREE.MathUtils.randFloatSpread(2)
            ).normalize();
            mt.speed = THREE.MathUtils.randFloat(2200, 4200);
            mt.length = THREE.MathUtils.randFloat(360, 720);
            mt.line.visible = true;
          }
          continue;
        }
        mt.age += safeDt;
        const p = mt.age / mt.maxAge;
        if (p >= 1) {
          mt.active = false;
          mt.cooldown = THREE.MathUtils.randFloat(4.2, 10.5);
          mt.line.visible = false;
          continue;
        }
        mt.pos.addScaledVector(mt.dir, mt.speed * safeDt);
        const posAttr = mt.line.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        arr[0] = mt.pos.x;
        arr[1] = mt.pos.y;
        arr[2] = mt.pos.z;
        arr[3] = mt.pos.x - mt.dir.x * mt.length;
        arr[4] = mt.pos.y - mt.dir.y * mt.length;
        arr[5] = mt.pos.z - mt.dir.z * mt.length;
        posAttr.needsUpdate = true;
        mt.mat.opacity = Math.sin(p * Math.PI) * 0.85;
      }
    },
    setStarsVisible(v) {
      starField.visible = v;
      skyMat.uniforms.uStarsVisible.value = v ? 1 : 0;
      clustersGroup.visible = v;
      nurseries.visible = v;
      phenomena.setVisible(v&&phenomenaVisible);
      galaxiesGroup.visible = v;
      meteorsGroup.visible = v;
      oortCloud.visible = v;
    },
    setNebulaVisible(v) {
      skyMat.uniforms.uNebulaVisible.value = v ? 1 : 0;
      nebulaCloudsGroup.visible = v;
      solarWind.visible = v;
      dustMotes.visible = v;
      heliopauseShell.visible = v;
    },
    setNebulaIntensity(val) {
      if (Number.isFinite(val)) nebulaIntensityVal = Math.min(3.0, Math.max(0, val));
    },
    setLensFlareVisible(v) {
      lensFlareEnabled = v;
      anamorphicFlareSprite.visible = v;
    },
    setZodiacalVisible(v) {
      zodiacalBand.visible = v;
      skyMat.uniforms.uZodiacalVisible.value=v?1:0;
    },
    setCometsVisible(v) {
      cometsGroup.visible = v;
    },
    setPhenomenaVisible(v) {
      phenomenaVisible = v;
      phenomena.setVisible(v && starField.visible && !cutsceneWasActive);
    },
    dispose() {
      scene.remove(
        skyDome,
        starField,
        clustersGroup,
        nurseries,
        phenomena.group,
        galaxiesGroup,
        nebulaCloudsGroup,
        zodiacalBand,
        oortCloud,
        heliopauseShell,
        solarWind,
        cometsGroup,
        burstGroup,
        solarFlareSprite,
        anamorphicFlareSprite,
        dustMotes,
        meteorsGroup
      );
      phenomena.dispose();
      for (const d of disposables) d.dispose();
    }
  };
}
