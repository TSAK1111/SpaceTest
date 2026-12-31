/**
 * CPU-baked, deterministic equirectangular deep-sky radiance atlas.
 * Static galactic structures do not need to be noise-raymarched every frame:
 * baking the diffuse sky leaves the GPU free for planets, post-processing and
 * genuinely animated particles. RGB stores sqrt(linear radiance) for dark-sky
 * precision, A stores dust extinction; the fragment shader decodes the RGB.
 */

export const GALACTIC_TILT_X = 1.04;
export const GALACTIC_TILT_Z = Math.asin(0.435);
const cX = Math.cos(GALACTIC_TILT_X), sX = Math.sin(GALACTIC_TILT_X);
const cZ = Math.cos(GALACTIC_TILT_Z), sZ = Math.sin(GALACTIC_TILT_Z);

export function galacticToWorld(x: number, y: number, z: number): [number, number, number] {
  const y1 = cX * y + sX * z, z1 = -sX * y + cX * z;
  return [cZ * x + sZ * y1, -sZ * x + cZ * y1, z1];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// The periodic 64³ lattice is tiny (~256KB) and replaces eight procedural
// hashes per noise sample with direct indexed reads and trilinear interpolation.
const lattice = new Uint8Array(64 * 64 * 64);
let state = 0x6a09e667;
for (let i = 0; i < lattice.length; i++) {
  state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
  lattice[i] = state >>> 24;
}
function noise(x: number, y: number, z: number): number {
  let ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const i0 = ix & 63, j0 = (iy & 63) << 6, k0 = (iz & 63) << 12;
  const i1 = (ix + 1) & 63, j1 = ((iy + 1) & 63) << 6, k1 = ((iz + 1) & 63) << 12;
  return lerp(
    lerp(lerp(lattice[i0 | j0 | k0], lattice[i1 | j0 | k0], fx),
         lerp(lattice[i0 | j1 | k0], lattice[i1 | j1 | k0], fx), fy),
    lerp(lerp(lattice[i0 | j0 | k1], lattice[i1 | j0 | k1], fx),
         lerp(lattice[i0 | j1 | k1], lattice[i1 | j1 | k1], fx), fy),
    fz
  ) / 255;
}
function fbm(x: number, y: number, z: number): number {
  return noise(x, y, z) * 0.53 +
    noise(x * 2.09 + 9.3, y * 2.09 - 2.1, z * 2.09 + 4.8) * 0.28 +
    noise(x * 4.36 - 3.8, y * 4.36 + 7.1, z * 4.36 - 5.2) * 0.14 +
    noise(x * 9.03 + 1.7, y * 9.03, z * 9.03 + 3.2) * 0.05;
}

/** Direct sampler accepts normalized world directions, including both poles. */
export function sampleSkyRadiance(dx: number, dy: number, dz: number, out: Float32Array) {
  // World -> galactic, inverse of the explicit star-disk geometry orientation.
  const gx = cZ * dx - sZ * dy;
  const gy0 = sZ * dx + cZ * dy;
  const gy = cX * gy0 - sX * dz;
  const gz = sX * gy0 + cX * dz;
  const latitude = Math.abs(gy);
  const band = Math.exp(-Math.pow(latitude * 4.5, 1.72));
  const broad = Math.exp(-Math.pow(latitude * 1.8, 1.6));
  const inner = Math.exp(-Math.pow(latitude * 8.5, 1.8));

  // Correlated domain warping yields asymmetric cirrus and torn molecular clouds,
  // rather than repeating perlin islands or a uniform painted stripe.
  const wx = (fbm(gx * 2.35 + 2.1, gy * 2.35, gz * 2.35) - 0.5) * 0.82;
  const wz = (fbm(gx * 2.35 - 5.0, gy * 2.35 + 3.9, gz * 2.35 + 6.1) - 0.5) * 0.82;
  const cloud = fbm(gx * 5.2 + wx, gy * 5.2, gz * 5.2 + wz);
  const fine = fbm(gx * 17.0 - wz, gy * 17.0 + wx, gz * 17.0 + wx);
  const lane = fbm(gx * 8.4 + wx * 2.0, gy * 13.3, gz * 8.4 + wz * 2.0);
  const fineLane = 1 - Math.abs(fine * 2 - 1);
  const darkCloud = smooth(0.43, 0.72, lane) * inner;
  const extinction = clamp(1 - darkCloud * 0.84 - smooth(0.55, 0.76, fineLane) * band * 0.20, 0.14, 1);

  const coreDot = Math.max(0, gx * 0.76 + gy * 0.02 - gz * 0.649);
  const bulge = Math.pow(coreDot, 4.5) * Math.exp(-Math.pow(latitude * 2.9, 1.6));
  const centralLight = Math.pow(coreDot, 12) * Math.exp(-Math.pow(latitude * 4.8, 1.8));
  const cloudy = band * (0.37 + cloud * 0.94 + fine * 0.23);
  const cool = smooth(0.25, 0.8, cloud);
  const warm = clamp(bulge * 1.35);

  // The palette is comparatively neutral: old gold stars at the core,
  // faint blue-white outer arms, sparse rose hydrogen knots and teal OIII.
  let r = lerp(lerp(0.036, 0.087, cool), 0.34, warm) * cloudy;
  let g = lerp(lerp(0.053, 0.139, cool), 0.22, warm) * cloudy;
  let b = lerp(lerp(0.086, 0.205, cool), 0.13, warm) * cloudy;
  r += centralLight * (0.49 + fine * 0.28);
  g += centralLight * (0.35 + fine * 0.16);
  b += centralLight * (0.19 + fine * 0.07);

  const h2 = Math.pow(Math.max(0, cloud - 0.48) * 2, 1.7) * band;
  const ion = Math.pow(Math.max(0, fine - 0.51) * 2, 1.4) * broad;
  r = (r + h2 * 0.16 + ion * 0.018) * extinction;
  g = (g + h2 * 0.028 + ion * 0.075) * extinction;
  b = (b + h2 * 0.075 + ion * 0.09) * extinction;

  // Two asymmetrical companion dwarf clouds away from the galactic plane.
  const lmcDist = (dx + 0.623) ** 2 + (dy + 0.583) ** 2 + (dz - 0.523) ** 2;
  const smcDist = (dx + 0.421) ** 2 + (dy + 0.722) ** 2 + (dz - 0.551) ** 2;
  const satellites = Math.exp(-lmcDist * 38) * (0.35 + cloud * 0.7) +
                     Math.exp(-smcDist * 105) * (0.35 + fine * 0.5);
  const cirrus = smooth(0.52, 0.82, cloud) * (1 - broad);
  out[0] = clamp(r + satellites * 0.061 + cirrus * 0.005);
  out[1] = clamp(g + satellites * 0.069 + cirrus * 0.009);
  out[2] = clamp(b + satellites * 0.102 + cirrus * 0.018);
  out[3] = extinction;
}

const atlasCache = new Map<string, Uint8Array>();
export function createSkyAtlas(width: number, height: number): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2) {
    throw new RangeError('Sky atlas dimensions must be positive integers >= 2');
  }
  const key = `${width}x${height}`;
  const cached = atlasCache.get(key);
  if (cached) return cached;
  const data = new Uint8Array(width * height * 4);
  const cosLon = new Float32Array(width), sinLon = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const lon = ((x + 0.5) / width - 0.5) * Math.PI * 2;
    cosLon[x] = Math.cos(lon);
    sinLon[x] = Math.sin(lon);
  }
  const sample = new Float32Array(4);
  for (let y = 0; y < height; y++) {
    // Texture V=0 at south pole; GLSL uses asin(dir.y)/pi + 0.5.
    const lat = ((y + 0.5) / height - 0.5) * Math.PI;
    const cosLat = Math.cos(lat), sinLat = Math.sin(lat);
    for (let x = 0; x < width; x++) {
      sampleSkyRadiance(cosLat * cosLon[x], sinLat, cosLat * sinLon[x], sample);
      const o = 4 * (y * width + x);
      data[o] = Math.round(Math.sqrt(sample[0]) * 255);
      data[o + 1] = Math.round(Math.sqrt(sample[1]) * 255);
      data[o + 2] = Math.round(Math.sqrt(sample[2]) * 255);
      data[o + 3] = Math.round(sample[3] * 255);
    }
  }
  // At most two sizes (software and GPU) are kept across remounts.
  if (atlasCache.size >= 2) atlasCache.clear();
  atlasCache.set(key, data);
  return data;
}
