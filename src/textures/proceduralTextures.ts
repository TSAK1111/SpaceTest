import * as THREE from 'three';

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
            .then((s) => { result.specular = s; })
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
 * Procedural Canvas Texture Generator.
 * Creates ultra-detailed, high-resolution procedural textures instantly without network stalls.
 */
export const TextureGen = {
  createMercury(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    ctx.fillStyle = '#6e6964';
    ctx.fillRect(0, 0, w, h);

    // Mare and basalt plains
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(40, 38, 36, 0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 80 + 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Impact craters with rim highlights
    for (let i = 0; i < 600; i++) {
      const cx = Math.random() * w;
      const cy = Math.random() * h;
      const cr = Math.random() * 16 + 2;

      ctx.fillStyle = 'rgba(25, 25, 25, 0.7)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();

      // Rim light
      ctx.strokeStyle = 'rgba(210, 205, 195, 0.4)';
      ctx.lineWidth = Math.max(1, cr * 0.2);
      ctx.beginPath();
      ctx.arc(cx + cr * 0.15, cy - cr * 0.15, cr, 0, Math.PI * 2);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createVenus(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#caa25a');
    grad.addColorStop(0.2, '#deb872');
    grad.addColorStop(0.5, '#edd198');
    grad.addColorStop(0.8, '#d9b366');
    grad.addColorStop(1, '#caa25a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sulfuric acid cloud swirls
    for (let y = 0; y < h; y += 4) {
      const alpha = 0.08 + Math.sin(y * 0.04) * 0.05;
      ctx.fillStyle = `rgba(180, 130, 60, ${alpha})`;
      ctx.fillRect(Math.sin(y * 0.05) * 40, y, w, 3);
    }

    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = 'rgba(255, 235, 180, 0.12)';
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * w,
        Math.random() * h,
        Math.random() * 90 + 30,
        Math.random() * 18 + 6,
        Math.random() * 0.4 - 0.2,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createEarth(): THREE.CanvasTexture {
    const w = 2048, h = 1024, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Ocean gradient with deep oceanic trenches
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
    oceanGrad.addColorStop(0, '#02182c');
    oceanGrad.addColorStop(0.3, '#032a52');
    oceanGrad.addColorStop(0.5, '#053d75');
    oceanGrad.addColorStop(0.7, '#032a52');
    oceanGrad.addColorStop(1, '#02182c');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, w, h);

    // Turquoise shallow continental shelves
    ctx.fillStyle = 'rgba(12, 110, 138, 0.45)';
    for (let i = 0; i < 350; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.72 + 0.14) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 85 + 25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Continents (Green biomes)
    ctx.fillStyle = '#1e5e2e';
    for (let i = 0; i < 480; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.68 + 0.16) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 65 + 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mountain ranges & arid plateaus
    ctx.fillStyle = '#826b3b';
    for (let i = 0; i < 220; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.58 + 0.21) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 32 + 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Desert regions (Sahara/Arabian/Gobi)
    ctx.fillStyle = '#bfa167';
    for (let i = 0; i < 90; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.25 + 0.38) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 45 + 15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Polar ice caps (Arctic & Antarctic)
    ctx.fillStyle = '#f0f9ff';
    ctx.fillRect(0, 0, w, h * 0.08);
    ctx.fillRect(0, h * 0.92, w, h * 0.08);

    // Jagged sea ice margins
    for (let i = 0; i < 150; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, h * 0.08 + Math.random() * 20, Math.random() * 15 + 4, 0, Math.PI * 2);
      ctx.arc(Math.random() * w, h * 0.92 - Math.random() * 20, Math.random() * 15 + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createEarthSpecular(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Oceans are brilliant white (high specular reflection / mirror sheen)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Continents are dark/black (matte, low specular reflection)
    ctx.fillStyle = '#080808';
    for (let i = 0; i < 480; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.68 + 0.16) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 65 + 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ice caps have medium reflectivity
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, w, h * 0.08);
    ctx.fillRect(0, h * 0.92, w, h * 0.08);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  },

  createEarthBump(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Ocean neutral depth
    ctx.fillStyle = '#7f7f7f';
    ctx.fillRect(0, 0, w, h);

    // Landmass plateaus
    ctx.fillStyle = '#9e9e9e';
    for (let i = 0; i < 480; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.68 + 0.16) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 65 + 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mountain ridges (Himalayas, Andes, Rockies, Alps)
    ctx.fillStyle = '#f0f0f0';
    for (let i = 0; i < 180; i++) {
      const cx = Math.random() * w, cy = (Math.random() * 0.55 + 0.22) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.random() * 22 + 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  },

  createEarthNight(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Space / ocean darkness
    ctx.fillStyle = '#010308';
    ctx.fillRect(0, 0, w, h);

    // City clusters (North America, Europe, East Asia, Latin America)
    const cityCenters = [
      { x: 0.24, y: 0.38, spread: 45, density: 120 }, // North America East Coast
      { x: 0.52, y: 0.32, spread: 40, density: 160 }, // Western Europe
      { x: 0.82, y: 0.42, spread: 50, density: 180 }, // East Asia / Tokyo / Shanghai
      { x: 0.72, y: 0.48, spread: 35, density: 110 }, // India
      { x: 0.33, y: 0.72, spread: 35, density: 70 },  // Coastal Brazil (Rio/São Paulo)
      { x: 0.88, y: 0.78, spread: 25, density: 40 },  // Australia
    ];

    cityCenters.forEach(cLoc => {
      const cx = cLoc.x * w;
      const cy = cLoc.y * h;

      for (let i = 0; i < cLoc.density; i++) {
        const ox = (Math.random() - 0.5) * cLoc.spread * 2;
        const oy = (Math.random() - 0.5) * cLoc.spread * 1.5;
        const r = Math.random() * 2.5 + 0.6;

        ctx.fillStyle = 'rgba(255, 210, 110, 0.85)';
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();

        // City halo glow
        ctx.fillStyle = 'rgba(255, 170, 50, 0.15)';
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createClouds(): THREE.CanvasTexture {
    const w = 2048, h = 1024, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, w, h);

    // Dynamic swirling cloud systems & weather fronts
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    for (let i = 0; i < 800; i++) {
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * w,
        Math.random() * h,
        Math.random() * 75 + 20,
        Math.random() * 24 + 6,
        Math.random() * 0.35 - 0.17,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Swirling storm spirals (cyclones)
    for (let i = 0; i < 6; i++) {
      const cx = Math.random() * w;
      const cy = (Math.random() * 0.6 + 0.2) * h;
      for (let r = 5; r < 60; r += 8) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 - r * 0.005})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, r, r * 0.2, r * 0.2 + Math.PI * 1.4);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createMoon(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Light grey anorthosite crust highlands
    ctx.fillStyle = '#8e9094';
    ctx.fillRect(0, 0, w, h);

    // Dark lunar basalt maria (Sea of Tranquility, Oceanus Procellarum, Sea of Serenity)
    const maria = [
      { x: 0.32, y: 0.38, rx: 110, ry: 80, a: 0.45 },
      { x: 0.44, y: 0.32, rx: 90, ry: 75, a: 0.5 },
      { x: 0.25, y: 0.52, rx: 130, ry: 95, a: 0.55 },
      { x: 0.52, y: 0.48, rx: 70, ry: 60, a: 0.42 },
      { x: 0.38, y: 0.65, rx: 85, ry: 65, a: 0.4 }
    ];

    maria.forEach(m => {
      ctx.fillStyle = `rgba(38, 40, 44, ${m.a})`;
      ctx.beginPath();
      ctx.ellipse(m.x * w, m.y * h, m.rx, m.ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Hundreds of impact craters with bright ejecta rays
    for (let i = 0; i < 450; i++) {
      const cx = Math.random() * w;
      const cy = Math.random() * h;
      const cr = Math.random() * 14 + 1.5;

      ctx.fillStyle = 'rgba(20, 20, 22, 0.65)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();

      // Rim highlight
      ctx.strokeStyle = 'rgba(230, 235, 240, 0.55)';
      ctx.lineWidth = Math.max(0.8, cr * 0.22);
      ctx.stroke();

      // Large craters have bright radial ray systems (e.g. Tycho / Copernicus)
      if (cr > 9 && i % 4 === 0) {
        ctx.strokeStyle = 'rgba(240, 245, 255, 0.22)';
        ctx.lineWidth = 1;
        for (let ray = 0; ray < 10; ray++) {
          const angle = (ray / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(
            cx + Math.cos(angle) * (cr * 4 + Math.random() * 35),
            cy + Math.sin(angle) * (cr * 4 + Math.random() * 35)
          );
          ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createMars(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Base iron-oxide red terrain
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#752613');
    baseGrad.addColorStop(0.5, '#b04a29');
    baseGrad.addColorStop(1, '#752613');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Dark volcanic basalt regions (Syrtis Major, Acidalia Planitia)
    ctx.fillStyle = 'rgba(64, 25, 14, 0.45)';
    for (let i = 0; i < 180; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, (Math.random() * 0.6 + 0.2) * h, Math.random() * 60 + 15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Valles Marineris canyon rift
    ctx.strokeStyle = 'rgba(40, 12, 6, 0.7)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.52);
    ctx.bezierCurveTo(w * 0.45, h * 0.56, w * 0.55, h * 0.48, w * 0.65, h * 0.54);
    ctx.stroke();

    // Olympus Mons caldera
    ctx.fillStyle = 'rgba(150, 60, 30, 0.8)';
    ctx.beginPath();
    ctx.arc(w * 0.28, h * 0.44, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#220803';
    ctx.beginPath();
    ctx.arc(w * 0.28, h * 0.44, 8, 0, Math.PI * 2);
    ctx.fill();

    // Polar ice caps (Dry ice & water ice)
    ctx.fillStyle = '#f0f5fa';
    ctx.fillRect(0, 0, w, h * 0.05);
    ctx.fillRect(0, h * 0.95, w, h * 0.05);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createJupiter(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Alternating dark belts and bright zones
    const bands = [
      '#4f311c', '#a87950', '#e3ceb6', '#7a4a2b',
      '#c2946c', '#ebddca', '#6d391c', '#b08259',
      '#dec7af', '#5a3116', '#a17349', '#e3d2be'
    ];
    const bh = h / bands.length;
    bands.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, idx * bh, w, bh);
    });

    // Zonal jet stream turbulence
    for (let y = 0; y < h; y += 3) {
      const alpha = 0.08 + Math.abs(Math.sin(y * 0.09)) * 0.06;
      ctx.fillStyle = `rgba(30, 15, 5, ${alpha})`;
      ctx.fillRect(Math.sin(y * 0.06) * 35, y, w, 2);
    }

    // Great Red Spot with concentric storm whorls
    const grsX = w * 0.65;
    const grsY = h * 0.64;
    ctx.fillStyle = '#b83218';
    ctx.beginPath();
    ctx.ellipse(grsX, grsY, 52, 28, 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#df5536';
    ctx.beginPath();
    ctx.ellipse(grsX, grsY, 34, 18, 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff7b57';
    ctx.beginPath();
    ctx.ellipse(grsX, grsY, 16, 9, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // White oval storms
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(w * (0.2 + i * 0.09), h * 0.76, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createSaturn(): THREE.CanvasTexture {
    const w = 1024, h = 512, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    // Warm golden-cream atmospheric banding
    const bands = [
      '#8f7c5a', '#bda984', '#dfd0b2', '#c9b48c',
      '#e8ddc7', '#d0be97', '#ab966f', '#cbb993',
      '#e0d2b4', '#998460'
    ];
    const bh = h / bands.length;
    bands.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, idx * bh, w, bh);
    });

    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = 'rgba(120, 100, 70, 0.04)';
      ctx.fillRect(Math.sin(y * 0.05) * 15, y, w, 2);
    }

    // Polar hexagon shading
    ctx.fillStyle = 'rgba(80, 95, 80, 0.35)';
    ctx.fillRect(0, 0, w, h * 0.08);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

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
    tex.needsUpdate = true;
    return tex;
  },

  createUranus(): THREE.CanvasTexture {
    const w = 512, h = 256, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#82e8eb');
    grad.addColorStop(0.3, '#62d2db');
    grad.addColorStop(0.5, '#52c6d1');
    grad.addColorStop(0.7, '#62d2db');
    grad.addColorStop(1, '#82e8eb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createNeptune(): THREE.CanvasTexture {
    const w = 512, h = 256, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1a33a8');
    grad.addColorStop(0.4, '#2449db');
    grad.addColorStop(0.6, '#1f40c7');
    grad.addColorStop(1, '#1a33a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Great Dark Spot
    ctx.fillStyle = 'rgba(12, 22, 90, 0.8)';
    ctx.beginPath();
    ctx.ellipse(w * 0.4, h * 0.42, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scooter cirrus clouds (bright methane crystals)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(w * 0.42, h * 0.48, 14, 4, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(w * 0.7, h * 0.65, 20, 5, -0.05, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createPluto(): THREE.CanvasTexture {
    const w = 512, h = 256, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    ctx.fillStyle = '#8f684c';
    ctx.fillRect(0, 0, w, h);

    // Dark tholin regions (Cthulhu Macula)
    ctx.fillStyle = '#422818';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, (Math.random() * 0.6 + 0.3) * h, Math.random() * 40 + 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright heart-shaped nitrogen ice glacier (Sputnik Planitia)
    ctx.fillStyle = '#eddac7';
    ctx.beginPath();
    const hx = w * 0.52, hy = h * 0.48;
    ctx.arc(hx - 15, hy, 22, 0, Math.PI * 2);
    ctx.arc(hx + 15, hy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 35, hy + 5);
    ctx.lineTo(hx, hy + 38);
    ctx.lineTo(hx + 35, hy + 5);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createCratered(baseCol: string, darkCol: string): THREE.CanvasTexture {
    const w = 512, h = 256, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(c);

    ctx.fillStyle = baseCol;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = darkCol;
    for (let i = 0; i < 300; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 20 + 2, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
};
