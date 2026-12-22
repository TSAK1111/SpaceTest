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
    cameraPos?: THREE.Vector3
  ) => void;
  setStarsVisible: (v: boolean) => void;
  setNebulaVisible: (v: boolean) => void;
  setNebulaIntensity: (val: number) => void;
  setLensFlareVisible: (v: boolean) => void;
  setZodiacalVisible: (v: boolean) => void;
  setCometsVisible: (v: boolean) => void;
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
  ringMode = false
): THREE.CanvasTexture {
  const size = 256;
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

        const density = Math.max(0, (base * 0.65 + Math.pow(ridge, 2.2) * 0.58 - 0.18)) * envelope;
        const rift = dust > 0.58 ? Math.max(0.28, 1.0 - (dust - 0.58) * 2.1) : 1.0;
        const lum = Math.min(1, density * rift * 1.35);

        const mix = Math.min(1, Math.max(0, (base - 0.25) * 1.6 + (ridge - 0.5) * 0.6));
        const r = (primaryRgb[0] * (1 - mix) + secondaryRgb[0] * mix) * lum;
        const g = (primaryRgb[1] * (1 - mix) + secondaryRgb[1] * mix) * lum;
        const b = (primaryRgb[2] * (1 - mix) + secondaryRgb[2] * mix) * lum;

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

    ctx.save();
    ctx.translate(cx, cy);
    for (let arm = 0; arm < arms; arm++) {
      const baseAngle = (arm * Math.PI * 2) / arms;
      for (let i = 0; i < 320; i++) {
        const t = i / 320;
        const twist = t * Math.PI * (arms === 2 ? 3.25 : 2.35);
        const angle = baseAngle + twist;
        const radius = 5 + Math.pow(t, 0.92) * 104;
        const scatter = 7 + t * 26;
        const x = Math.cos(angle) * radius + (rng() - 0.5) * scatter;
        const y = Math.sin(angle) * radius + (rng() - 0.5) * scatter;
        const alpha = (1 - t * 0.88) * (0.14 + rng() * 0.3);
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
  uniforms: {
    uTime: { value: 0 },
    uBass: { value: 0 },
    uEnergy: { value: 0 },
    uIntensity: { value: 1.0 },
    uAccentColor: { value: new THREE.Color(0x3a6fd8) }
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
    uniform float uBass;
    uniform float uEnergy;
    uniform float uIntensity;
    uniform vec3 uAccentColor;
    varying vec3 vDir;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    float fbm(vec3 p) {
      float v = 0.0;
      float a = 0.52;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.09;
        a *= 0.49;
      }
      return v;
    }

    // Fine unresolved background star-dust veil embedded directly into the sky dome
    float starDustLayer(vec3 d, float scale, float threshold) {
      vec3 p = d * scale;
      vec3 cell = floor(p);
      float r = hash(cell);
      if (r < threshold) return 0.0;
      vec3 local = fract(p) - 0.5;
      float jitter = (r - threshold) / (1.0 - threshold);
      vec3 center = (vec3(hash(cell + 1.3), hash(cell + 2.7), hash(cell + 4.1)) - 0.5) * 0.55;
      float dist = length(local - center);
      return smoothstep(0.26, 0.02, dist) * (0.35 + jitter * 0.9);
    }

    void main() {
      vec3 d = normalize(vDir);

      // Authentic ~60° galactic plane inclination relative to the ecliptic
      float ct = cos(1.04);
      float st = sin(1.04);
      vec3 g = vec3(
        d.x * 0.90 - d.y * 0.435,
        d.x * 0.435 * ct + d.y * 0.90 * ct - d.z * st,
        d.x * 0.435 * st + d.y * 0.90 * st + d.z * ct
      );

      float band = exp(-pow(abs(g.y) * 4.35, 1.8));
      float innerBand = exp(-pow(abs(g.y) * 9.0, 1.65));
      float wideBand = exp(-pow(abs(g.y) * 1.75, 1.5));

      float drift = uTime * 0.0055;
      vec3 warp = vec3(
        fbm(g * 2.5 + vec3(1.4, 0.0, 0.0)),
        fbm(g * 2.5 + vec3(0.0, 2.7, 0.0)),
        fbm(g * 2.5 + vec3(0.0, 0.0, 3.3))
      ) - 0.5;

      float nLarge = fbm(g * 3.4 + warp * 0.65 + vec3(drift, 0.0, -drift * 0.4));
      float nMid = fbm(g * 7.8 + warp * 0.42 - vec3(0.0, drift * 0.5, drift));
      float nFine = fbm(g * 16.0 - warp * 0.25);

      // Deep velvety cosmic void for breathtaking contrast
      vec3 deepVoid = vec3(0.0012, 0.0024, 0.0068);
      // Subtle high-latitude galactic cirrus haze
      float cirrus = smoothstep(0.45, 0.85, nLarge) * (1.0 - wideBand) * 0.018;
      deepVoid += vec3(0.012, 0.024, 0.052) * cirrus;

      // Sagittarius Galactic Core Bulge
      vec3 coreAxis = normalize(vec3(0.76, 0.02, -0.65));
      float coreDot = max(0.0, dot(normalize(g), coreAxis));
      float bulge = pow(coreDot, 4.5) * exp(-pow(abs(g.y) * 2.9, 1.6));
      float coreGlow = pow(coreDot, 11.0) * exp(-pow(abs(g.y) * 4.8, 1.8));

      // Great Rift: dramatic dark molecular dust silhouettes bisecting the Milky Way
      float riftNoise = fbm(g * 6.4 + vec3(warp.x * 0.8, 0.0, warp.z * 0.8));
      float greatRift = smoothstep(0.40, 0.72, riftNoise) * innerBand;
      float fineDust = smoothstep(0.46, 0.78, nFine) * band * 0.52;
      float dustMask = clamp(1.0 - greatRift * 0.84 - fineDust * 0.45, 0.14, 1.0);

      // Multi-spectral galactic palette (cool O/B spiral arms, warm golden core, H-II knots)
      vec3 outerArm = vec3(0.032, 0.072, 0.165);
      vec3 midArm = vec3(0.068, 0.125, 0.235);
      vec3 warmCore = vec3(0.32, 0.205, 0.115);
      vec3 radiantCore = vec3(0.54, 0.37, 0.21);
      vec3 h2Rose = vec3(0.24, 0.055, 0.145);
      vec3 nebTeal = vec3(0.032, 0.155, 0.235);

      vec3 milkBase = mix(outerArm, midArm, smoothstep(0.3, 0.75, nLarge));
      milkBase = mix(milkBase, warmCore, clamp(bulge * 1.35, 0.0, 1.0));
      vec3 milk = milkBase * band * (0.42 + nLarge * 0.85 + nMid * 0.36);
      milk += radiantCore * coreGlow * (0.65 + nMid * 0.45);
      milk *= dustMask;

      // Star-forming emission ribbons along the plane
      float h2Knots = pow(max(0.0, nMid - 0.50) * 2.0, 1.8) * band;
      float tealWisps = pow(max(0.0, nLarge - 0.42) * 1.6, 1.5) * wideBand;
      vec3 emissions = h2Rose * h2Knots * 0.75 + nebTeal * tealWisps * 0.52;

      // Large & Small Magellanic Clouds (extragalactic dwarf companions off the plane)
      float lmcDist = length(d - normalize(vec3(-0.62, -0.58, 0.52)));
      float smcDist = length(d - normalize(vec3(-0.42, -0.72, 0.55)));
      float lmc = exp(-lmcDist * lmcDist * 38.0) * (0.45 + nMid * 0.85);
      float smc = exp(-smcDist * smcDist * 105.0) * (0.40 + nFine * 0.75);
      vec3 magellanic = vec3(0.11, 0.14, 0.24) * lmc * 0.55 + vec3(0.14, 0.16, 0.25) * smc * 0.45;
      magellanic += vec3(0.22, 0.08, 0.16) * exp(-lmcDist * lmcDist * 95.0) * max(0.0, nFine - 0.45) * 0.7;

      // Deep pinpoint background starfield baked inside the dome (billions-of-stars illusion)
      float microA = starDustLayer(d, 175.0, 0.942) * (0.28 + band * 0.72);
      float microB = starDustLayer(d, 96.0, 0.968) * (0.42 + band * 0.58);
      vec3 microTintA = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.90, 0.72), hash(floor(d * 175.0) + 9.1));
      vec3 microTintB = mix(vec3(0.68, 0.82, 1.0), vec3(1.0, 0.82, 0.65), hash(floor(d * 96.0) + 5.7));
      vec3 microStars = (microTintA * microA * 0.58 + microTintB * microB * 0.72) * dustMask;

      float musicGlow = 1.0 + uBass * 0.45 + uEnergy * 0.28;
      vec3 accentWash = uAccentColor * (uEnergy * 0.055 * wideBand);

      vec3 col = deepVoid + (milk + emissions + magellanic) * uIntensity * musicGlow + microStars + accentWash;
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

const ZodiacalLightShader = {
  uniforms: {
    uOpacity: { value: 0.24 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0x9ac8ff) }
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vLocalPos;
    void main() {
      vUv = uv;
      vLocalPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    uniform float uTime;
    uniform vec3 uColor;
    varying vec2 vUv;
    varying vec3 vLocalPos;

    void main() {
      float r = length(vLocalPos.xy);
      float ang = atan(vLocalPos.y, vLocalPos.x);
      float normR = clamp((r - 110.0) / 1780.0, 0.0, 1.0);
      float innerFade = smoothstep(0.0, 0.09, normR);
      float outerFade = 1.0 - smoothstep(0.32, 1.0, normR);
      float radialFalloff = pow(1.0 - normR, 1.65);

      // Subtle interplanetary dust arcs / spiral resonance waves
      float wisp = 0.78 + 0.22 * sin(ang * 3.0 + normR * 12.0 - uTime * 0.06);
      float fineBand = 0.88 + 0.12 * cos(normR * 28.0);
      vec3 warmCore = vec3(1.0, 0.86, 0.64);
      vec3 col = mix(warmCore, uColor, smoothstep(0.0, 0.58, normR));
      float alpha = innerFade * outerFade * radialFalloff * wisp * fineBand * uOpacity;
      gl_FragColor = vec4(col, alpha);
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
    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uTreble;
    uniform float uBass;
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vBright;

    void main() {
      vColor = color;
      float speed = 1.1 + uTreble * 3.4;
      float tw = 0.68 + 0.32 * sin(uTime * speed + aPhase);
      vTwinkle = tw * (1.0 + uTreble * 0.48);
      vBright = smoothstep(4.8, 9.2, aSize);

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      float distScale = 3400.0 / max(320.0, -mvPosition.z);
      gl_PointSize = clamp(
        aSize * uPixelRatio * (0.85 + 0.18 * uBass + 0.22 * uTreble) * distScale * 0.27,
        1.1,
        13.5
      );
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

      float core = smoothstep(0.5, 0.015, d);
      float halo = pow(core, 2.15);

      // Subtle 4-point optical diffraction glint only on the brightest supergiant stars
      float spikeX = exp(-abs(uv.y) * 26.0) * smoothstep(0.5, 0.04, abs(uv.x));
      float spikeY = exp(-abs(uv.x) * 26.0) * smoothstep(0.5, 0.04, abs(uv.y));
      float spikes = (spikeX + spikeY) * 0.42 * vBright;

      float alpha = clamp((halo + spikes) * vTwinkle * uOpacity, 0.0, 1.0);
      gl_FragColor = vec4(vColor * (1.08 + halo * 0.85 + spikes * 0.65), alpha);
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
  const skyGeo = new THREE.SphereGeometry(28000, 56, 36);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: MilkyWayDomeShader.uniforms,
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
  disposables.push(skyGeo, skyMat);

  // 2. Multi-Tier Spectral Twinkling Starfield (astronomical magnitude curve + supergiant glints)
  const starCount = isSoftwareGl ? 15000 : 25000;
  const starGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(starCount * 3);
  const sCols = new Float32Array(starCount * 3);
  const sSizes = new Float32Array(starCount);
  const sPhases = new Float32Array(starCount);

  const spectralPalette = [
    new THREE.Color(0x96c2ff), // O/B blue-white supergiant
    new THREE.Color(0xf4f8ff), // A crisp white
    new THREE.Color(0xfff1c4), // F/G solar yellow-white
    new THREE.Color(0xffbe7b), // K warm amber
    new THREE.Color(0xff8c72), // M soft crimson
    new THREE.Color(0xcde2ff)  // B pale sapphire
  ];

  for (let i = 0; i < starCount; i++) {
    let x = 0;
    let y = 0;
    let z = 0;
    // Steep astronomical magnitude curve: most stars delicate pinpoints, rare bright beacons
    const mag = Math.pow(Math.random(), 3.4);
    let sz = 1.6 + mag * 7.8;

    if (i < starCount * 0.52) {
      // Galactic disk band aligned with the sky dome
      const diskR = THREE.MathUtils.randFloat(6200, 19800);
      const diskAngle = Math.random() * Math.PI * 2;
      const thick = THREE.MathUtils.randFloatSpread(1250) * (Math.random() * 0.65 + 0.35);
      const gx = Math.cos(diskAngle) * diskR;
      const gy = thick;
      const gz = Math.sin(diskAngle) * diskR;
      const tiltX = 1.04;
      const tiltZ = 0.435;
      const y1 = gy * Math.cos(tiltX) - gz * Math.sin(tiltX);
      const z1 = gy * Math.sin(tiltX) + gz * Math.cos(tiltX);
      x = gx * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
      y = gx * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
      z = z1;
      sz = 1.8 + mag * 8.4;
    } else {
      // Deep isotropic halo shell
      const r = THREE.MathUtils.randFloat(7200, 22500);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(THREE.MathUtils.randFloatSpread(2));
      x = r * Math.sin(phi) * Math.cos(theta);
      y = r * Math.sin(phi) * Math.sin(theta);
      z = r * Math.cos(phi);
      if (Math.random() < 0.015) sz = THREE.MathUtils.randFloat(7.2, 10.6);
    }

    sPos[i * 3] = x;
    sPos[i * 3 + 1] = y;
    sPos[i * 3 + 2] = z;

    const c = spectralPalette[Math.floor(Math.random() * spectralPalette.length)];
    sCols[i * 3] = c.r;
    sCols[i * 3 + 1] = c.g;
    sCols[i * 3 + 2] = c.b;
    sSizes[i] = sz;
    sPhases[i] = Math.random() * Math.PI * 2;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sCols, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhases, 1));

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
      opacity: g.op,
      rotation: g.rot,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(g.pos[0], g.pos[1], g.pos[2]);
    spr.scale.set(g.sx, g.sy, 1);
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
  const makeVolumetricPlumeMaterial = (colorHex: number, opacity: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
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
          float streak = 0.84 + 0.16 * sin(vUv.y * 18.0 - uTime * 4.5 + vUv.x * 12.56);
          float a = lengthFade * edge * streak * uOpacity;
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
    { pos: [-8600, 1400, 5200], scale: 8200, sy: 0.72, rot: 0.25, p: [22, 168, 215], s: [248, 178, 92], opacity: 0.42, seed: 3 },
    // Orion-style Rose & Violet nebula
    { pos: [7900, 1900, -5600], scale: 7600, sy: 0.78, rot: -0.42, p: [224, 68, 148], s: [115, 92, 238], opacity: 0.36, seed: 17 },
    // Deep-field Indigo reflection cloud
    { pos: [2100, -4200, -10200], scale: 9600, sy: 0.68, rot: 0.55, p: [62, 118, 245], s: [32, 175, 220], opacity: 0.38, seed: 29 },
    // Eagle-style Amber dust pillars
    { pos: [-4400, -2400, 9400], scale: 7400, sy: 0.76, rot: -0.18, p: [242, 148, 68], s: [188, 68, 118], opacity: 0.32, seed: 41 },
    // Helix-style subtle glowing planetary ring nebula
    { pos: [9200, -3200, 6200], scale: 3600, sy: 0.92, rot: 0.7, p: [52, 218, 228], s: [240, 110, 95], opacity: 0.34, seed: 67, ring: true },
    // Veil-style delicate blue filaments high overhead
    { pos: [-1800, 6800, -3200], scale: 8800, sy: 0.56, rot: 1.05, p: [78, 165, 255], s: [195, 88, 215], opacity: 0.28, seed: 83 },
    // Rosette-style coral emission nursery
    { pos: [-11200, -900, -4800], scale: 6800, sy: 0.85, rot: -0.82, p: [232, 92, 108], s: [120, 62, 180], opacity: 0.30, seed: 109, ring: true }
  ];
  const nebulaMats: THREE.SpriteMaterial[] = [];
  for (const ns of nebulaSpecs) {
    const tex = createFilamentNebulaTexture(ns.p, ns.s, ns.seed, Boolean(ns.ring));
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: ns.opacity,
      rotation: ns.rot,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    mat.userData.baseOpacity = ns.opacity;
    const spr = new THREE.Sprite(mat);
    spr.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
    spr.scale.set(ns.scale, ns.scale * ns.sy, 1);
    nebulaCloudsGroup.add(spr);
    nebulaMats.push(mat);
    disposables.push(tex, mat);
  }
  scene.add(nebulaCloudsGroup);

  // 3c. Upgraded Ecliptic Zodiacal Light Interplanetary Dust Disk
  const zodGeo = new THREE.RingGeometry(110, 1920, 112);
  const zodMat = new THREE.ShaderMaterial({
    uniforms: ZodiacalLightShader.uniforms,
    vertexShader: ZodiacalLightShader.vertexShader,
    fragmentShader: ZodiacalLightShader.fragmentShader,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const zodiacalBand = new THREE.Mesh(zodGeo, zodMat);
  zodiacalBand.name = 'zodiacal-light-band';
  zodiacalBand.rotation.x = Math.PI / 2;
  scene.add(zodiacalBand);
  disposables.push(zodGeo, zodMat);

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
    uniforms: HeliopauseShader.uniforms,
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
  windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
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

    const tailGeo = new THREE.ConeGeometry(6.8, 112, 16, 1, true);
    tailGeo.translate(0, 56, 0);
    const tailMat = makeVolumetricPlumeMaterial(cfg.color, 0.44);
    const tail = new THREE.Mesh(tailGeo, tailMat);
    cg.add(tail);

    const dustTailGeo = new THREE.ConeGeometry(10.5, 86, 16, 1, true);
    dustTailGeo.translate(0, 43, 0);
    const dustTailMat = makeVolumetricPlumeMaterial(0xffdfb0, 0.25);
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
  const dustA = new THREE.Color(0x8ed2ff);
  const dustB = new THREE.Color(0xffd2a6);
  const dustMix = new THREE.Color();
  for (let i = 0; i < dustCount; i++) {
    const isOuter = i > dustCount * 0.62;
    const r = isOuter ? THREE.MathUtils.randFloat(1800, 4400) : THREE.MathUtils.randFloat(150, 1850);
    const th = Math.random() * Math.PI * 2;
    dPos[i * 3] = Math.cos(th) * r;
    dPos[i * 3 + 1] = THREE.MathUtils.randFloatSpread(isOuter ? 1600 : 480);
    dPos[i * 3 + 2] = Math.sin(th) * r;
    dustMix.lerpColors(dustA, dustB, Math.random());
    dCol[i * 3] = dustMix.r;
    dCol[i * 3 + 1] = dustMix.g;
    dCol[i * 3 + 2] = dustMix.b;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const dustMat = new THREE.PointsMaterial({
    map: softCircleTexture,
    vertexColors: true,
    size: 3.1,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false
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
    mGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const mMat = new THREE.LineBasicMaterial({
      color: i % 2 === 1 ? 0xffe4b8 : 0xa6e8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const line = new THREE.Line(mGeo, mMat);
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
    update(time, dt, audio, syncStrength, sunTintHex, isCutsceneActive, triggerExplosion = false, cameraPos) {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const b = audio.bass * syncStrength;
      const m = audio.mid * syncStrength;
      const tr = audio.treble * syncStrength;
      const en = audio.energy * syncStrength;
      const bs = audio.beatStrength * syncStrength;

      // Keep the Milky Way sky dome infinitely centered on the camera
      if (cameraPos) {
        skyDome.position.copy(cameraPos);
      }

      skyMat.uniforms.uTime.value = time;
      skyMat.uniforms.uBass.value = Math.min(1.6, b);
      skyMat.uniforms.uEnergy.value = Math.min(1.6, en);
      skyMat.uniforms.uIntensity.value = nebulaIntensityVal;
      skyMat.uniforms.uAccentColor.value.setHex(sunTintHex);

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
      for (let i = 0; i < nebulaMats.length; i++) {
        nebulaMats[i].opacity = Math.min(0.75, nebulaMats[i].userData.baseOpacity * nebScale);
      }

      // Zodiacal band subtle pulse & wave motion
      zodMat.uniforms.uTime.value = time;
      zodMat.uniforms.uOpacity.value = Math.min(0.38, (0.17 + en * 0.08) * Math.max(0.4, nebulaIntensityVal * 0.7));

      starMat.uniforms.uTime.value = time;
      starMat.uniforms.uTreble.value = Math.min(1.6, tr);
      starMat.uniforms.uBass.value = Math.min(1.6, b);

      // Solar wind drift
      const windAttr = windGeo.attributes.position as THREE.BufferAttribute;
      const wArr = windAttr.array as Float32Array;
      const windMult = 1.0 + en * 3.2 + bs * 2.0;
      for (let i = 0; i < windCount; i++) {
        let r = windRad[i] + windSpeed[i] * windMult * safeDt;
        if (r > 1520) r = 52;
        windRad[i] = r;
        wArr[i * 3] = windDir[i * 3] * r;
        wArr[i * 3 + 1] = windDir[i * 3 + 1] * r;
        wArr[i * 3 + 2] = windDir[i * 3 + 2] * r;
      }
      windAttr.needsUpdate = true;
      windMat.opacity = Math.min(0.68, 0.18 + en * 0.32 + tr * 0.15);
      windMat.color.setHex(sunTintHex);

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
        } else if (audio.isBeat && bs > 0.38) {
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
      dustMat.opacity = Math.min(0.65, 0.28 + en * 0.24);

      for (let i = 0; i < meteors.length; i++) {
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
      clustersGroup.visible = v;
      galaxiesGroup.visible = v;
      meteorsGroup.visible = v;
      oortCloud.visible = v;
    },
    setNebulaVisible(v) {
      skyDome.visible = v;
      nebulaCloudsGroup.visible = v;
      solarWind.visible = v;
      dustMotes.visible = v;
      heliopauseShell.visible = v;
    },
    setNebulaIntensity(val) {
      nebulaIntensityVal = val;
    },
    setLensFlareVisible(v) {
      lensFlareEnabled = v;
      anamorphicFlareSprite.visible = v;
    },
    setZodiacalVisible(v) {
      zodiacalBand.visible = v;
    },
    setCometsVisible(v) {
      cometsGroup.visible = v;
    },
    dispose() {
      scene.remove(
        skyDome,
        starField,
        clustersGroup,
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
      for (const d of disposables) d.dispose();
    }
  };
}
