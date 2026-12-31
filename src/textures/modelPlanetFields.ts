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
        const a=Math.atan2(dy,dx),jitter=.025*Math.sin(a*9+rayAngle)+.019*Math.cos(a*16-rayAngle);
        const rim = 0.42 * Math.exp(-(((d - 1.0+jitter) / 0.083) ** 2));
        const terrace=.13*Math.exp(-(((d-.79+jitter)/.065)**2));
        const peak=r>width*.014?.24*Math.exp(-((d/.18)**2))*(.69+.31*Math.cos(a*3+rayAngle)):0;
        relief[i] += (floor + rim + terrace+peak) * intensity;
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
  mercury: [[78, 75, 73], [128, 123, 116], [171, 165, 155]],
  moon: [[54, 54, 57], [121, 121, 123], [190, 189, 187]],
  mars: [[105, 60, 43], [175, 104, 67], [209, 155, 107]],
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

type Vortex = readonly [number,number,number,number,number,number];
const storms: Partial<Record<PlanetSurfaceId,readonly Vortex[]>>={
  jupiter:[[.68,.64,.102,.057,1.35,1],[.22,.45,.052,.026,-1.2,.32],[.48,.72,.045,.023,.85,.37],[.85,.31,.037,.021,-1.1,.27],[.07,.58,.046,.024,-.85,.35],[.39,.36,.036,.022,.90,.20]],
  saturn:[[.30,.58,.054,.024,.65,.22],[.74,.36,.046,.020,-.8,.21],[.88,.70,.026,.015,.5,.14],[.12,.75,.039,.018,-.8,.16]],
  neptune:[[.40,.43,.085,.046,-1.25,.95],[.72,.66,.050,.021,.9,.35],[.16,.28,.037,.021,-.8,.2]],
  uranus:[[.35,.34,.042,.018,.65,.15],[.84,.64,.038,.021,-.7,.09]],
  venus:[[.18,.32,.09,.067,.8,.18],[.72,.72,.08,.065,-.8,.17]],
  titan:[[.61,.31,.065,.042,.85,.13]]
};
function sampleField(field:Float32Array,width:number,rows:number,u:number,v:number){
  const px=fract(u)*width,py=clamp(v)*(rows-1),x=Math.floor(px),y=Math.floor(py);
  const x1=(x+1)%width,y1=Math.min(rows-1,y+1);
  return mix(mix(field[y*width+x],field[y*width+x1],px-x),mix(field[y1*width+x],field[y1*width+x1],px-x),py-y);
}
/** Local angular flow and advected streamlines; the strongest anticyclone is
 * embedded in the same bent latitude bands rather than pasted as a flat oval. */
function gasPixel(id:PlanetSurfaceId,u:number,v:number,n:number,m:number,f:number,
    medium:Float32Array,fine:Float32Array,width:number,rows:number,giant:RGB[]):RGB{
  const polar=Math.abs(v-.5)*2,edge=Math.sin(v*Math.PI);
  let uu=u,vv=v,stormWeight=0,stormSwirl=0,stormTint=0;
  for(const [cx,cy,rx,ry,spin,tint] of storms[id]??[]){
    const dx=fract(u-cx+.5)-.5,dy=v-cy;
    if(Math.abs(dx)>rx*2.25||Math.abs(dy)>ry*2.25)continue;
    const ax=dx/rx,ay=dy/ry,d=Math.hypot(ax,ay);
    if(d>2.25)continue;
    const a=Math.atan2(ay,ax),angle=spin*Math.exp(-d*d*.64)*2.4;
    const wx=(Math.cos(a+angle)*d-ax)*rx,wy=(Math.sin(a+angle)*d-ay)*ry;
    uu+=wx;vv+=wy;
    const mask=(1-smooth(.78,1.32,d))*tint;
    if(mask>stormWeight){
      stormWeight=mask;stormTint=tint;
      stormSwirl=Math.sin(d*24+a*2.6+angle*4+(m-.5)*6)*.60+Math.sin(d*49-a*3+(f-.5)*4)*.4;
    }
  }
  const bands=id==='jupiter'?16:id==='saturn'?25:id==='neptune'?13:id==='uranus'?12:id==='venus'?9:8;
  const amp=id==='jupiter'?.055:id==='saturn'?.014:id==='uranus'?.007:.026;
  const jet=vv+(n-.5)*amp*edge+Math.sin(uu*TAU*3+vv*14)*amp*.12*edge;
  const flow=sampleField(medium,width,rows,uu+.08*Math.sin(jet*TAU*6),jet);
  const curl=sampleField(fine,width,rows,uu+.13*Math.sin(jet*TAU*4),jet);
  const pos=clamp(jet)*bands,band=Math.floor(pos),t=smooth(.08,.94,fract(pos));
  const a=giant[band%giant.length],c=giant[(band+1)%giant.length];
  const contrast=id==='jupiter'?1:id==='saturn'?.59:id==='uranus'?.18:id==='neptune'?.55:id==='venus'?.36:.4;
  const strand=Math.sin(jet*510+flow*19+curl*4)*5+Math.sin(jet*1110+flow*25)*2.2;
  const thin=(smooth(.56,.8,flow)*10-smooth(.24,.44,flow)*4+(curl-.5)*11+strand)*contrast*edge;
  let r=mix(a[0],c[0],t)+thin,g=mix(a[1],c[1],t)+thin,b=mix(a[2],c[2],t)+thin;
  // Narrow white cloud streaks interleave with dark atmospheric shear layers.
  const wisp=smooth(.63,.78,flow+strand*.008)*contrast*edge;
  r+=wisp*12;g+=wisp*13;b+=wisp*15;
  if(stormWeight>.001){
    const main=stormTint>.8;
    const sr=id==='jupiter'&&main?190+stormSwirl*27:id==='neptune'&&main?54+stormSwirl*13:r+stormSwirl*21;
    const sg=id==='jupiter'&&main?106+stormSwirl*22:id==='neptune'&&main?88+stormSwirl*16:g+stormSwirl*21;
    const sb=id==='jupiter'&&main?73+stormSwirl*18:id==='neptune'&&main?139+stormSwirl*20:b+stormSwirl*22;
    r=mix(r,sr,stormWeight);g=mix(g,sg,stormWeight);b=mix(b,sb,stormWeight);
  }
  if(id==='saturn'){
    const d=(v-.068-.007*Math.cos(u*TAU*6));
    const cap=(1-smooth(-.008,.009,d))*.69;
    const border=Math.exp(-((d/.0038)**2))*9;
    r=mix(r,133,cap)-border;g=mix(g,150,cap)-border;b=mix(b,137,cap)-border;
  }
  // Uranus is subdued, with pale methane haze and a distinct broad polar cap;
  // Neptune has stronger azure tones and contrasting high methane cloudlets.
  if(id==='uranus'){
    const cap=smooth(.56,.88,polar)*.42;
    r=mix(mix(160,r,.42),179,cap);g=mix(mix(208,g,.42),218,cap);b=mix(mix(204,b,.42),211,cap);
  } else if(id==='neptune'){
    const cloud=smooth(.61,.81,flow+curl*.14)*edge*.52;
    r=mix(r,202,cloud);g=mix(g,224,cloud);b=mix(b,232,cloud);
  }
  return [r,g,b];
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
    ? buildCraterRelief(width, rows, seed ^ 0x458AF3, id === 'moon' || id === 'callisto' || id === 'mercury' ? 510 : 260, id === 'mars' || id === 'pluto' ? 0.49 : 0.8)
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
        let extraRelief=0;
        if(id==='mercury'){
          const basin=1-smooth(.35,1.35,oval(u,v,.28,.34,.09,.066));
          regional=mix(regional,.38,basin*.66);
          extraRelief-=basin*.055;
        }
        if (id === 'mars') {
          const canyonY = 0.54 + 0.012 * Math.sin(u * 40) + (m - 0.5) * 0.03;
          const canyon = Math.exp(-(((v - canyonY) / 0.012) ** 2)) * (1 - smooth(0.08, 0.20, periodicDist(u, 0.48)));
          const escarpment=Math.exp(-(((Math.abs(v-canyonY)-.013)/.005)**2))*(1-smooth(.08,.20,periodicDist(u,.48)));
          const olympus=oval(u,v,.25,.44,.056,.050);
          const shield=Math.exp(-olympus*2.1);
          const caldera=1-smooth(.025,.12,olympus);
          regional=clamp(regional*(1-canyon*.67)+escarpment*.12+shield*.22-caldera*.34);
          extraRelief+=shield*.16-caldera*.055-canyon*.10+escarpment*.035;
          // A broad northern lowland, dusty southern highlands and polar etched ice.
          regional=mix(regional,regional*.73+.085,(1-smooth(.27,.48,v+(n-.5)*.12))*.75);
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
        const ridged=(.5-Math.abs(m-.5))*0.15;
        const terrain = clamp(regional + detail + relief * 0.48 + ray+ridged-.045);
        const pale = terrain > 0.52;
        const blend = pale ? (terrain - 0.52) / 0.48 : terrain / 0.52;
        const a = rocky[pale ? 1 : 0], c = rocky[pale ? 2 : 1];
        r = mix(a[0], c[0], blend); g = mix(a[1], c[1], blend); b = mix(a[2], c[2], blend);
        if (id === 'mars') {
          const ice = smooth(0.88, 0.95, polar + (m - 0.5) * 0.065);
          r = mix(r, 235, ice); g = mix(g, 225, ice); b = mix(b, 213, ice);
        }
        h = clamp(0.50 + (n - 0.5) * 0.22 + (m - 0.5) * 0.15 + (f - 0.5) * 0.04 + relief * 0.52 + extraRelief);
        rough = clamp((id === 'europa' ? 0.43 : 0.74) + (m - 0.5) * 0.22 + (f - 0.5) * 0.10);
      } else if (giant) {
        [r,g,b]=gasPixel(id,u,v,n,m,f,medium,fine,width,rows,giant);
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
  const cycloneCenters=[[.18,.34,.070,.048,1],[.64,.68,.075,.052,-1],[.81,.40,.060,.046,1]];
  for (let y = 0; y < height; y++) {
    const v = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / width, i = y * width + x;
      const lat=(v-.5)*Math.PI;
      let uu=u,vv=v;
      let eyewall=0,eye=0;
      for(const [cx,cy,rx,ry,spin] of cycloneCenters){
        const dx=fract(u-cx+.5)-.5,dy=v-cy;
        if(Math.abs(dx)>rx*2||Math.abs(dy)>ry*2)continue;
        const sx=dx/rx,sy=dy/ry,d=Math.hypot(sx,sy),a=Math.atan2(sy,sx);
        const angle=spin*2.6*Math.exp(-d*d*.7);
        uu+=(Math.cos(a+angle)*d-sx)*rx;vv+=(Math.sin(a+angle)*d-sy)*ry;
        const spiral=.5+.5*Math.sin(a*2.5+angle*3+d*12);
        eyewall=Math.max(eyewall,Math.exp(-(((d-.46)/.23)**2))*.16+spiral*(1-smooth(.45,1.55,d))*.082);
        eye=Math.max(eye,(1-smooth(.06,.22,d))*.24);
      }
      const shear=uu+.026*Math.sin(vv*Math.PI*3)+.009*Math.sin(vv*TAU*6);
      const weather=sampleField(field,width,height,shear,vv);
      const texture=sampleField(details,width,height,uu+.012*Math.sin(vv*31),vv);
      const edge=Math.sin(v*Math.PI);
      const front=Math.sin(vv*32+weather*5+Math.sin(uu*TAU*3)*1.1*edge);
      const itcz=Math.exp(-((lat/.19)**2))*.046;
      const stormTracks=Math.exp(-(((Math.abs(lat)-.71)/.34)**2))*.05;
      const condense=weather+front*.028+(texture-.5)*.22+itcz+stormTracks+eyewall-eye;
      const cirrus=smooth(.46,.61,weather+front*.08)*smooth(.52,.73,texture)*.35;
      const opacity=clamp(smooth(.48,.70,condense)*.96+cirrus);
      const light=207+texture*36+smooth(.55,.78,condense)*12;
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
