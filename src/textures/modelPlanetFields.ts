/**
 * Deterministic, longitude-periodic planetary material synthesis.
 * No network or DOM dependency: the same physical features remain aligned across
 * albedo, roughness, elevation and cloud layers, including the texture seam.
 * Noise grids are generated once per channel (not sampled per animation frame).
 */

type RGB = readonly [number, number, number];
export type PlanetSurfaceId = 'mercury' | 'venus' | 'earth' | 'moon' | 'mars' |
  'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto' | 'io' | 'europa' |
  'ganymede' | 'callisto' | 'titan' | 'cratered';
export interface PlanetSurfacePixels {
  color: Uint8ClampedArray;
  height: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  width: number;
  rows: number;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fract = (v: number) => v - Math.floor(v);

export function modelSeed(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; ++i) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2D periodic value noise, flattened toward poles to avoid longitude pinching. */
export function createPlanetNoise(width: number, height: number, seed: number, frequency: number,
  octaves: number, persistence = 0.54): Float32Array {
  const out = new Float32Array(width * height);
  let amp = 1, weight = 0;
  const random = rng(seed);
  for (let octave = 0; octave < octaves; octave++) {
    const nx = Math.max(2, Math.round(frequency * 2 ** octave));
    const ny = Math.max(2, Math.round(nx / 2));
    const grid = new Float32Array(nx * (ny + 1));
    for (let i = 0; i < grid.length; i++) grid[i] = random();
    // Guarantee a single value at each geometric pole.
    for (let gx = 1; gx < nx; gx++) {
      grid[gx] = grid[0];
      grid[ny * nx + gx] = grid[ny * nx];
    }
    const left = new Uint16Array(width), right = new Uint16Array(width), fracX = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      const p = (x / width) * nx, i = Math.floor(p);
      left[x] = i; right[x] = (i + 1) % nx;
      const f = p - i;
      fracX[x] = f * f * (3 - 2 * f);
    }
    for (let y = 0; y < height; y++) {
      const v = y / Math.max(1, height - 1) * ny;
      const iy = Math.min(ny - 1, Math.floor(v));
      const t = clamp(v - iy), fy = t * t * (3 - 2 * t);
      const a = iy * nx, b = (iy + 1) * nx, row = y * width;
      for (let x = 0; x < width; x++) {
        const i = left[x], j = right[x], f = fracX[x];
        const top = mix(grid[a + i], grid[a + j], f), bottom = mix(grid[b + i], grid[b + j], f);
        out[row + x] += mix(top, bottom, fy) * amp;
      }
    }
    weight += amp; amp *= persistence;
  }
  for (let i = 0; i < out.length; i++) out[i] /= weight;
  return out;
}

/** The x=0 meridian wraps; crater floors, walls and ejecta use one height field. */
function buildCraterRelief(width: number, height: number, seed: number, density: number, strength: number) {
  const relief = new Float32Array(width * height);
  const ray = new Float32Array(width * height);
  const random = rng(seed);
  for (let c = 0; c < density; c++) {
    const cx = random() * width, cy = (0.05 + random() * 0.90) * (height - 1);
    const r = (0.0035 + Math.pow(random(), 2.8) * 0.052) * width;
    const stretch = 1 / Math.max(0.42, Math.sin((cy / height) * Math.PI));
    const rx = r * stretch, ry = r;
    const intensity = strength * (0.50 + random() * 0.50);
    const rayAngle = random() * TAU, rayScale = r > width * 0.026 && random() < 0.36 ? random() * 0.8 + 0.2 : 0;
    const reach = rayScale ? 2.4 : 1.5;
    for (let y = Math.max(0, Math.floor(cy - ry * reach)); y <= Math.min(height - 1, Math.ceil(cy + ry * reach)); y++) {
      const dy = (y - cy) / ry;
      for (let x = Math.floor(cx - rx * reach); x <= Math.ceil(cx + rx * reach); x++) {
        const dx = (x - cx) / rx, d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2), ix = ((x % width) + width) % width, i = y * width + ix;
        const floor = -0.6 * (1 - smooth(0.58, 1.02, d));
        const rim = 0.42 * Math.exp(-(((d - 1.0) / 0.11) ** 2));
        relief[i] += (floor + rim) * intensity;
        if (rayScale && d > 0.76) {
          const angle = Math.atan2(dy, dx);
          const streak = Math.pow(Math.max(0, Math.cos(angle * 8 + rayAngle + d * 0.9)), 13);
          ray[i] += streak * (1 - smooth(0.9, reach, d)) * rayScale * 0.12;
        }
      }
    }
  }
  return { relief, ray };
}

const rockyPalettes: Partial<Record<PlanetSurfaceId, readonly [RGB, RGB, RGB]>> = {
  mercury: [[54, 50, 48], [128, 120, 112], [175, 166, 152]],
  moon: [[54, 54, 57], [121, 121, 123], [190, 189, 187]],
  mars: [[70, 32, 21], [183, 96, 52], [225, 170, 116]],
  pluto: [[66, 40, 36], [158, 124, 101], [217, 209, 188]],
  io: [[91, 44, 24], [218, 172, 64], [248, 232, 136]],
  europa: [[98, 71, 60], [183, 177, 162], [236, 228, 203]],
  ganymede: [[58, 53, 49], [134, 126, 115], [194, 181, 163]],
  callisto: [[40, 37, 35], [97, 91, 86], [157, 151, 141]],
  cratered: [[54, 50, 48], [128, 120, 112], [175, 166, 152]]
};

const giantPalettes: Record<string, RGB[]> = {
  jupiter: [[132, 93, 73], [224, 198, 161], [175, 124, 91], [234, 218, 192], [183, 143, 119], [205, 178, 144]],
  saturn: [[158, 145, 121], [222, 196, 143], [196, 170, 125], [235, 215, 169], [187, 162, 122]],
  uranus: [[142, 193, 192], [162, 213, 209], [174, 222, 215], [140, 198, 197]],
  neptune: [[76, 121, 165], [113, 166, 197], [91, 144, 184], [132, 175, 199]],
  venus: [[148, 115, 83], [204, 171, 119], [233, 203, 151], [218, 185, 123]],
  titan: [[130, 86, 42], [192, 130, 55], [212, 159, 80], [225, 174, 104]],
};

function periodicDist(x: number, center: number) {
  return Math.min(Math.abs(x - center), 1 - Math.abs(x - center));
}
function oval(x: number, y: number, cx: number, cy: number, rx: number, ry: number) {
  return (periodicDist(x, cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
}
function writePixel(buffer: Uint8ClampedArray, i: number, r: number, g: number, b: number, a = 255) {
  const p = i * 4;
  buffer[p] = r; buffer[p + 1] = g; buffer[p + 2] = b; buffer[p + 3] = a;
}

/**
 * Correlated albedo/roughness/height maps. Rocky surfaces include actual
 * crater profile relief; gaseous worlds include turbulent zonal flow and storms.
 */
export function synthesizePlanetSurface(id: PlanetSurfaceId, width = 1024, rows = 512): PlanetSurfacePixels {
  const seed = modelSeed(id);
  const count = width * rows;
  const low = createPlanetNoise(width, rows, seed, 5, 4, 0.58);
  const medium = createPlanetNoise(width, rows, seed ^ 0x54C8A31, 22, 3, 0.55);
  const fine = createPlanetNoise(width, rows, seed ^ 0xA3F02D2, 90, 2, 0.48);
  const color = new Uint8ClampedArray(count * 4);
  const height = new Uint8ClampedArray(count * 4);
  const roughness = new Uint8ClampedArray(count * 4);

  const rocky = rockyPalettes[id];
  const giant = giantPalettes[id];
  const craters = rocky && id !== 'io' && id !== 'europa'
    ? buildCraterRelief(width, rows, seed ^ 0x458AF3, id === 'moon' || id === 'callisto' ? 320 : 180, id === 'mars' || id === 'pluto' ? 0.49 : 0.8)
    : null;
  for (let y = 0; y < rows; y++) {
    const v = y / Math.max(1, rows - 1), lat = (v - 0.5) * Math.PI, polar = Math.abs(v - 0.5) * 2;
    for (let x = 0; x < width; x++) {
      const u = x / width, i = y * width + x;
      const n = low[i], m = medium[i], f = fine[i];
      let r = 0, g = 0, b = 0, h = 0.5, rough = 0.8;
      if (id === 'earth') {
        // Geographical hints define continent-scale masses; FBM produces organic
        // coastlines and inland plateaus, not isolated circular blobs.
        const continent = Math.max(
          1 - oval(u, v, 0.23, 0.32, 0.18, 0.21),
          1 - oval(u, v, 0.31, 0.66, 0.115, 0.22),
          1 - oval(u, v, 0.60, 0.27, 0.28, 0.18),
          1 - oval(u, v, 0.54, 0.52, 0.13, 0.24),
          1 - oval(u, v, 0.82, 0.70, 0.13, 0.10)
        );
        const elevation = n * 0.66 + continent * 0.27 + (m - 0.5) * 0.16 - 0.44;
        const land = smooth(-0.015, 0.015, elevation);
        const high = smooth(0.12, 0.34, elevation + (m - 0.5) * 0.055);
        const desert = Math.exp(-(((Math.abs(lat) - 0.40) / 0.20) ** 2)) * smooth(0.42, 0.73, m);
        const ice = smooth(0.79, 0.91, polar + (n - 0.5) * 0.12 + high * 0.08);
        const coast = 1 - smooth(-0.13, -0.01, elevation);
        const deep = clamp(coast);
        const veg = 20 + 25 * m + 8 * f;
        const landR = mix(veg * 0.9, 171 + f * 31, desert);
        const landG = mix(veg * 1.8, 135 + f * 28, desert);
        const landB = mix(veg * 0.74, 93 + f * 20, desert);
        r = mix(mix(5 + 6 * m, 8, deep), mix(landR, 134 + f * 40, high), land);
        g = mix(mix(63 + f * 16, 22 + 13 * m, deep), mix(landG, 112 + f * 36, high), land);
        b = mix(mix(87 + f * 16, 47 + 30 * m, deep), mix(landB, 98 + f * 30, high), land);
        r = mix(r, 223, ice); g = mix(g, 238, ice); b = mix(b, 242, ice);
        h = mix(0.48, 0.52 + high * 0.34 + (m - 0.5) * 0.1, land);
        rough = mix(mix(0.18, 0.63 + f * 0.24, land), 0.72, ice);
      } else if (rocky) {
        let regional = smooth(0.26, 0.70, n + (m - 0.5) * 0.16);
        if (id === 'moon') {
          const maria = Math.max(0, 1 - Math.min(oval(u, v, 0.29, 0.42, 0.18, 0.22), oval(u, v, 0.45, 0.30, 0.12, 0.15)));
          regional *= 1 - 0.75 * smooth(0.03, 0.7, maria + (m - 0.5) * 0.4);
        }
        if (id === 'pluto') {
          const basin = Math.min(oval(u, v, 0.50, 0.42, 0.11, 0.16), oval(u, v, 0.61, 0.43, 0.10, 0.12));
          const heartTail = oval(u, v, 0.54, 0.55, 0.12, 0.19);
          regional = mix(regional, 0.97, (1 - smooth(0.55, 1.1, Math.min(basin, heartTail))) * 0.86);
        }
        if (id === 'mars') {
          const canyonY = 0.54 + 0.012 * Math.sin(u * 40) + (m - 0.5) * 0.03;
          const canyon = Math.exp(-(((v - canyonY) / 0.012) ** 2)) * (1 - smooth(0.08, 0.20, periodicDist(u, 0.48)));
          regional *= 1 - canyon * 0.72;
        }
        if (id === 'io') {
          const sulfurPatch = smooth(0.60, 0.76, m * 0.65 + n * 0.35);
          const caldera = 1 - smooth(0.06, 0.48, oval(u, v, 0.36, 0.47, 0.075, 0.09));
          regional = clamp(regional + sulfurPatch * 0.25 - caldera * 0.80);
        }
        if (id === 'europa') {
          const fissure = 1 - smooth(0.004, 0.034, Math.abs(Math.sin(u * TAU * 5 + v * 18 + n * 3)));
          const fissure2 = 1 - smooth(0.003, 0.023, Math.abs(Math.sin(u * TAU * 3 - v * 23 + m * 2)));
          regional = clamp(0.56 + regional * 0.39 - Math.max(fissure, fissure2) * 0.65);
        }
        const relief = craters?.relief[i] ?? 0, ray = craters?.ray[i] ?? 0;
        const detail = (m - 0.5) * 0.24 + (f - 0.5) * 0.19;
        const terrain = clamp(regional + detail + relief * 0.35 + ray);
        const pale = terrain > 0.52;
        const blend = pale ? (terrain - 0.52) / 0.48 : terrain / 0.52;
        const a = rocky[pale ? 1 : 0], c = rocky[pale ? 2 : 1];
        r = mix(a[0], c[0], blend); g = mix(a[1], c[1], blend); b = mix(a[2], c[2], blend);
        if (id === 'mars') {
          const ice = smooth(0.88, 0.95, polar + (m - 0.5) * 0.065);
          r = mix(r, 235, ice); g = mix(g, 225, ice); b = mix(b, 213, ice);
        }
        h = clamp(0.50 + (n - 0.5) * 0.22 + (m - 0.5) * 0.15 + (f - 0.5) * 0.04 + relief * 0.42);
        rough = clamp((id === 'europa' ? 0.43 : 0.74) + (m - 0.5) * 0.22 + (f - 0.5) * 0.10);
      } else if (giant) {
        // Wind advects fine clouds into coherent, latitudinal jet-stream bands.
        const bands = id === 'jupiter' ? 13 : id === 'saturn' ? 18 : id === 'venus' ? 12 : 9;
        const widthTurb = id === 'jupiter' ? 0.085 : id === 'saturn' ? 0.035 : 0.055;
        const warped = v + (n - 0.5) * widthTurb + (m - 0.5) * widthTurb * 0.32 + Math.sin(u * TAU * 3 + v * 15) * widthTurb * 0.12;
        const pos = clamp(warped) * bands;
        const j = Math.floor(pos), t = smooth(0.02, 0.98, fract(pos));
        const a = giant[j % giant.length], c = giant[(j + 1) % giant.length];
        const filament = Math.sin(v * 420 + n * 32 + m * 10) * 7 + (f - 0.5) * 15;
        const value = (m - 0.5) * 24 + filament;
        r = mix(a[0], c[0], t) + value; g = mix(a[1], c[1], t) + value; b = mix(a[2], c[2], t) + value;
        if (id === 'jupiter' || id === 'neptune') {
          const stormX = id === 'jupiter' ? 0.68 : 0.40, stormY = id === 'jupiter' ? 0.64 : 0.43;
          const sx = ((u - stormX + 1.5) % 1 - 0.5) / 0.09, sy = (v - stormY) / 0.058;
          const d = Math.hypot(sx, sy);
          const swirl = Math.sin(Math.atan2(sy, sx) * 2 + d * 21 + n * 3);
          const blend = (1 - smooth(0.76, 1.18, d)) * 0.93;
          const stormColor: RGB = id === 'jupiter' ? [181 + swirl * 21, 83 + swirl * 20, 55 + swirl * 12] : [44 + swirl * 10, 82 + swirl * 13, 149 + swirl * 19];
          r = mix(r, stormColor[0], blend); g = mix(g, stormColor[1], blend); b = mix(b, stormColor[2], blend);
        }
        if (id === 'saturn') {
          const poleLine = 0.075 + 0.008 * Math.cos(u * TAU * 6);
          const polarCap = 1 - smooth(poleLine - 0.006, poleLine + 0.008, v);
          r = mix(r, 126 + value * 0.5, polarCap * 0.60); g = mix(g, 146 + value * 0.5, polarCap * 0.6); b = mix(b, 131 + value * 0.5, polarCap * 0.6);
        }
        h = 0.5 + (m - 0.5) * 0.06; rough = id === 'titan' ? 0.75 : 0.58;
      }
      writePixel(color, i, r, g, b);
      writePixel(height, i, h * 255, h * 255, h * 255);
      writePixel(roughness, i, rough * 255, rough * 255, rough * 255);
    }
  }
  return { color, height, roughness, width, rows };
}

/** Transparent coherent cloud filaments and cyclones, instead of overlapping discs. */
export function synthesizeClouds(width: number, height: number, seed = modelSeed('earth-clouds')) {
  const field = createPlanetNoise(width, height, seed, 10, 5, 0.57);
  const details = createPlanetNoise(width, height, seed ^ 0x52A68, 45, 3, 0.49);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / width, i = y * width + x;
      const front = Math.sin(v * 35 + field[i] * 8 + Math.sin(u * TAU * 3) * 1.4);
      const condense = field[i] + front * 0.045 + (details[i] - 0.5) * 0.12;
      const opacity = smooth(0.47, 0.67, condense) * 0.95;
      const light = 220 + details[i] * 35;
      writePixel(pixels, i, light, light, light, opacity * 255);
    }
  }
  return pixels;
}

/** Lights only over the same procedural continents used by the orbital color map. */
export function synthesizeNightLights(surface: PlanetSurfacePixels) {
  const {width, rows, color} = surface;
  const field = createPlanetNoise(width, rows, modelSeed('earth-city-lights'), 88, 3, 0.6);
  const pixels = new Uint8ClampedArray(width * rows * 4);
  const cities = [[0.24,0.36], [0.52,0.34], [0.76,0.43], [0.84,0.39], [0.32,0.65], [0.85,0.7]];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, u = x / width, v = y / rows;
      const land = color[i * 4 + 1] > color[i * 4 + 2] * 1.06 && color[i * 4] < 210;
      let population = 0;
      if (land) for (const city of cities) population = Math.max(population, Math.exp(-oval(u, v, city[0], city[1], 0.10, 0.085) * 2));
      const sparkle = smooth(0.59, 0.78, field[i]) * population;
      writePixel(pixels, i, sparkle * 255, sparkle * 174, sparkle * 75);
    }
  }
  return pixels;
}
