import * as THREE from 'three';
import { synthesizePlanetSurface, synthesizeClouds, synthesizeNightLights, type PlanetSurfaceId, type PlanetSurfacePixels } from './modelPlanetFields';

/**
 * URLs for real photographic planetary texture maps from NASA / Solar System Scope / Three.js.
 * Loaded asynchronously with CORS headers via jsdelivr / GitHub CDN mirrors.
 */
export interface LoadedPlanetTextures {
  map: THREE.Texture;
  normal?: THREE.Texture;
  specular?: THREE.Texture;
  clouds?: THREE.Texture;
  night?: THREE.Texture;
}

export const REAL_PLANET_MAPS: Record<
  string,
  { map: string; normal?: string; specular?: string; clouds?: string; night?: string }
> = {
  mercury: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/mercurymap.jpg'
  },
  venus: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/venusmap.jpg'
  },
  earth: {
    map: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_atmos_2048.jpg',
    normal: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_normal_2048.jpg',
    specular: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_specular_2048.jpg',
    clouds: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_clouds_1024.png',
    night: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_lights_2048.png'
  },
  moon: {
    map: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/moon_1024.jpg'
  },
  mars: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/marsmap1k.jpg'
  },
  jupiter: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/jupitermap.jpg'
  },
  saturn: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/saturnmap.jpg'
  },
  uranus: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/uranusmap.jpg'
  },
  neptune: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/neptunemap.jpg'
  },
  pluto: {
    map: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/plutomap1k.jpg'
  }
};

const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');

/**
 * Asynchronously loads real NASA texture maps. If loading succeeds, calls onSuccess.
 * If network fails or is offline, the app continues smoothly with the procedural canvas textures.
 */
export function loadRealPlanetTexture(
  planetId: string,
  onSuccess: (textures: LoadedPlanetTextures) => void
): void {
  const meta = REAL_PLANET_MAPS[planetId];
  if (!meta) return;

  const result: LoadedPlanetTextures = {} as LoadedPlanetTextures;

  const loadTex = (url: string, isSRGB = true): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      textureLoader.load(
        url,
        (tex) => {
          if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          resolve(tex);
        },
        undefined,
        reject
      );
    });

  // Load base map first, then auxiliary channels
  loadTex(meta.map, true)
    .then((map) => {
      result.map = map;
      const auxPromises: Promise<void>[] = [];

      if (meta.normal) {
        auxPromises.push(
          loadTex(meta.normal, false)
            .then((n) => { result.normal = n; })
            .catch(() => {})
        );
      }
      if (meta.specular) {
        auxPromises.push(
          loadTex(meta.specular, false)
            .then((s) => {
              // The historical public API calls this channel 'specular', but the
              // renderer consumes it as a roughness map. Invert the source map.
              const image = s.image as HTMLImageElement;
              try {
                const c = document.createElement('canvas');
                c.width = image.naturalWidth || image.width;
                c.height = image.naturalHeight || image.height;
                const ctx = c.getContext('2d', { willReadFrequently: true });
                if (!ctx || !c.width || !c.height) return;
                ctx.drawImage(image, 0, 0, c.width, c.height);
                const data = ctx.getImageData(0, 0, c.width, c.height);
                for (let i = 0; i < data.data.length; i += 4) {
                  const roughness = Math.round(38 + (1 - data.data[i + 1] / 255) * 194);
                  data.data[i] = data.data[i + 1] = data.data[i + 2] = roughness;
                }
                ctx.putImageData(data, 0, 0);
                const tex = new THREE.CanvasTexture(c);
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                result.specular = tex;
              } catch {
                // Keep the deterministic local roughness map if the image is inaccessible.
              } finally {
                s.dispose();
              }
            })
            .catch(() => {})
        );
      }
      if (meta.clouds) {
        auxPromises.push(
          loadTex(meta.clouds, true)
            .then((c) => { result.clouds = c; })
            .catch(() => {})
        );
      }
      if (meta.night) {
        auxPromises.push(
          loadTex(meta.night, true)
            .then((ni) => { result.night = ni; })
            .catch(() => {})
        );
      }

      Promise.allSettled(auxPromises).then(() => {
        onSuccess(result);
      });
    })
    .catch((err) => {
      console.warn(`[TextureLoader] Using procedural fallback for ${planetId}:`, err);
    });
}

/**
 * Panoramic texture synthesis. Power-of-two, periodic longitude maps receive
 * mip filtering and matching physical channels instead of randomly painted discs.
 * Only Earth/Moon retain correlated channel caches, because callers request all
 * three separately. Other planets generate once and are collected normally.
 */
const planetCache = new Map<PlanetSurfaceId, PlanetSurfacePixels>();
function getSurface(id: PlanetSurfaceId, width = 1024, height = 512) {
  if (id === 'earth' || id === 'moon') {
    let surface = planetCache.get(id);
    if (!surface) {
      surface = synthesizePlanetSurface(id, width, height);
      planetCache.set(id, surface);
    }
    return surface;
  }
  return synthesizePlanetSurface(id, width, height);
}

function canvasTexture(data: Uint8ClampedArray, width: number, height: number, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(width, height);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}
function surfaceTexture(id: PlanetSurfaceId) {
  const s = getSurface(id);
  return canvasTexture(s.color, s.width, s.rows);
}

/** Secondary moons/probes can use these offline PBR maps without DOM canvases. */
export function createNaturalSatelliteTextures(id: Extract<PlanetSurfaceId, 'io' | 'europa' | 'ganymede' | 'callisto' | 'titan'>,
  size = 512): { map: THREE.DataTexture; bumpMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const surface = synthesizePlanetSurface(id, size, size / 2);
  const make = (data: Uint8ClampedArray, color: boolean) => {
    const texture = new THREE.DataTexture(new Uint8Array(data.buffer), size, size / 2, THREE.RGBAFormat);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.flipY = true;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };
  return {
    map: make(surface.color, true),
    bumpMap: make(surface.height, false),
    roughnessMap: make(surface.roughness, false)
  };
}

/**
 * Generate an aligned rocky material in one pass. When a real-world map is
 * subsequently loaded, retain only subtle procedural bump/roughness; the
 * photographic albedo remains untouched. The 1024×512 channels bound GPU cost.
 */
export function createRockyPlanetTextures(id:Extract<PlanetSurfaceId,'mercury'|'mars'|'pluto'>,size=1024) {
  const s=synthesizePlanetSurface(id,size,size/2);
  return {
    map:canvasTexture(s.color,s.width,s.rows),
    bumpMap:canvasTexture(s.height,s.width,s.rows,false),
    roughnessMap:canvasTexture(s.roughness,s.width,s.rows,false)
  };
}

export const TextureGen = {
  createMercury: () => surfaceTexture('mercury'),
  createVenus: () => surfaceTexture('venus'),
  createEarth: () => surfaceTexture('earth'),
  // Legacy method name retained for the existing material binding.
  createEarthSpecular: () => {
    const s = getSurface('earth');
    return canvasTexture(s.roughness, s.width, s.rows, false);
  },
  createEarthBump: () => {
    const s = getSurface('earth');
    return canvasTexture(s.height, s.width, s.rows, false);
  },
  createEarthNight: () => {
    const s = getSurface('earth');
    return canvasTexture(synthesizeNightLights(s), s.width, s.rows);
  },
  createClouds: () => canvasTexture(synthesizeClouds(1024, 512), 1024, 512),
  createMoon: () => surfaceTexture('moon'),
  createMoonBump: () => {
    const s = getSurface('moon');
    return canvasTexture(s.height, s.width, s.rows, false);
  },
  createMoonRoughness: () => {
    const s = getSurface('moon');
    return canvasTexture(s.roughness, s.width, s.rows, false);
  },
  createMars: () => surfaceTexture('mars'),
  createJupiter: () => surfaceTexture('jupiter'),
  createSaturn: () => surfaceTexture('saturn'),
  createRings(planetId: string = 'saturn'): THREE.CanvasTexture {
    const w = 2048, h = 1, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    const img = ctx.createImageData(w, h), d = img.data;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      let a = 0.0;
      let r = 220, g = 200, b = 170;

      if (planetId === 'saturn') {
        // Saturn: Cassini-grade micro-ringlets with warm/cool ice composition variation
        const fine = Math.sin(u * 420.0) * 0.045 + Math.sin(u * 980.0) * 0.03 + Math.cos(u * 1850.0) * 0.018;
        if (u < 0.06) {
          a = 0.0; // Inner clearance
        } else if (u < 0.14) {
          // D Ring (faint gossamer inner veil)
          const t = (u - 0.06) / 0.08;
          a = (0.10 + 0.06 * Math.sin(u * 320.0)) * Math.sin(t * Math.PI * 0.9);
          r = 158; g = 144; b = 128;
        } else if (u < 0.345) {
          // C Ring (Crepe) - translucent charcoal-amber striated bands
          const wave = Math.sin(u * 210.0) * 0.10 + Math.sin(u * 610.0) * 0.04;
          a = Math.max(0.14, 0.34 + wave);
          r = 178 + wave * 90; g = 162 + wave * 82; b = 140 + wave * 70;
        } else if (u >= 0.345 && u <= 0.692) {
          // B Ring - dense multi-band crystalline water ice with subtle ivory-gold stratification
          const macroBand = Math.sin((u - 0.345) * 48.0) * 0.06;
          a = Math.min(0.98, 0.92 + fine + macroBand * 0.45);
          const warm = 0.5 + 0.5 * Math.sin((u - 0.345) * 34.0);
          r = Math.min(255, 232 + warm * 20 + fine * 120);
          g = Math.min(255, 214 + warm * 20 + fine * 112);
          b = Math.min(255, 178 + warm * 24 + fine * 100);
        } else if (u > 0.692 && u < 0.746) {
          // Cassini Division (sharp dark resonance gap with faint dusty edge)
          const edge = Math.min(u - 0.692, 0.746 - u);
          a = edge < 0.005 ? 0.16 * (1 - edge / 0.005) : 0.012;
          r = 58; g = 52; b = 46;
        } else if (u >= 0.746 && u < 0.935) {
          // A Ring - cool pale ice with crisp Encke & Keeler gaps
          if (u >= 0.843 && u <= 0.858) {
            a = 0.018;
          } else if (u >= 0.909 && u <= 0.916) {
            a = 0.03;
          } else {
            a = Math.min(0.90, 0.80 + fine * 1.15);
          }
          r = 216 + fine * 95; g = 205 + fine * 95; b = 186 + fine * 105;
        } else if (u >= 0.952 && u <= 0.976) {
          // F Ring - narrow braided shepherd ring
          const fCore = Math.sin(((u - 0.952) / 0.024) * Math.PI);
          a = Math.pow(Math.max(0, fCore), 0.7) * 0.66;
          r = 238; g = 228; b = 212;
        } else {
          a = 0.0;
        }
      } else if (planetId === 'uranus') {
        // Uranus: Sharp high-contrast cyan-silver ice ringlets
        const bands = [
          [0.14, 0.175, 0.42],
          [0.23, 0.265, 0.56],
          [0.33, 0.368, 0.62],
          [0.44, 0.485, 0.70],
          [0.55, 0.605, 0.76],
          [0.67, 0.725, 0.78],
          [0.78, 0.835, 0.84],
          [0.885, 0.965, 0.96] // Epsilon ring (brightest)
        ];
        r = 168; g = 238; b = 248;
        for (const [start, end, alpha] of bands) {
          if (u >= start && u <= end) {
            const p = Math.sin(((u - start) / (end - start)) * Math.PI);
            a = alpha * (0.62 + 0.38 * Math.pow(Math.max(0, p), 0.55));
            break;
          }
        }
      } else if (planetId === 'neptune') {
        // Neptune: Delicate azure dust rings with luminous Adams arcs
        const rings = [
          [0.17, 0.24, 0.28], // Galle ring
          [0.41, 0.475, 0.42], // Le Verrier ring
          [0.61, 0.68, 0.36], // Lassell ring
          [0.83, 0.945, 0.68]  // Adams ring
        ];
        r = 108; g = 178; b = 255;
        for (const [start, end, alpha] of rings) {
          if (u >= start && u <= end) {
            const p = Math.sin(((u - start) / (end - start)) * Math.PI);
            a = alpha * (0.55 + 0.45 * Math.pow(Math.max(0, p), 0.65));
            break;
          }
        }
      } else if (planetId === 'jupiter') {
        // Jupiter: Faint warm amber gossamer halo
        if (u >= 0.22 && u <= 0.88) {
          const fade = Math.sin(((u - 0.22) / 0.66) * Math.PI);
          const wave = 0.88 + 0.12 * Math.sin(u * 140.0);
          a = Math.pow(Math.max(0, fade), 1.15) * 0.34 * wave;
          r = 218; g = 166; b = 118;
        }
      }

      const idx = x * 4;
      d[idx] = Math.min(255, Math.max(0, Math.floor(r)));
      d[idx + 1] = Math.min(255, Math.max(0, Math.floor(g)));
      d[idx + 2] = Math.min(255, Math.max(0, Math.floor(b)));
      d[idx + 3] = Math.floor(Math.min(1.0, Math.max(0.0, a)) * 255);
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  },

  createUranus: () => surfaceTexture('uranus'),
  createNeptune: () => surfaceTexture('neptune'),
  createPluto: () => surfaceTexture('pluto'),

  createCratered(baseCol: string, darkCol: string): THREE.CanvasTexture {
    const surface = synthesizePlanetSurface('cratered', 512, 256);
    const bright = new THREE.Color(baseCol), dark = new THREE.Color(darkCol);
    // THREE.Color is linear; the texture's RGB values are sRGB encoded.
    bright.convertLinearToSRGB(); dark.convertLinearToSRGB();
    for (let i = 0; i < surface.color.length; i += 4) {
      const t = surface.color[i] / 175;
      surface.color[i] = (dark.r + (bright.r - dark.r) * t) * 255;
      surface.color[i + 1] = (dark.g + (bright.g - dark.g) * t) * 255;
      surface.color[i + 2] = (dark.b + (bright.b - dark.b) * t) * 255;
    }
    return canvasTexture(surface.color, surface.width, surface.rows);
  }
};
