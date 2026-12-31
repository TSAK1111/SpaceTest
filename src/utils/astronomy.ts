/** NASA NSSDC Planetary Fact Sheet, sidereal rotation hours (negative = retrograde).
 * https://nssdc.gsfc.nasa.gov/planetary/factsheet/
 * Reference solar period 609.1 h, not a rigid rotation (equator ~25 d, poles ~36 d).
 * https://nssdc.gsfc.nasa.gov/planetary/factsheet/ves.html
 * Earth sidereal rate uses the more precise 23.9345 h from the Mercury comparison.
 * https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html
 */
export const SIDEREAL_HOURS = Object.freeze({
  sun: 609.1, mercury: 1407.6, venus: -5832.5, earth: 23.9345,
  moon: 655.7, mars: 24.6, jupiter: 9.9, saturn: 10.7,
  uranus: -17.2, neptune: 16.1, pluto: -153.3,
});
export type AstronomyClockMode = 'DISPLAY' | 'LINKED';
/** One simulated hour per unscaled real second gives a readable ~24-second Earth day. */
export const AXIAL_HOURS_PER_SECOND = 1;
export const ORBITAL_DISPLAY_DAYS_PER_SECOND = 1 / .15;
export const LINKED_DAYS_PER_SECOND = AXIAL_HOURS_PER_SECOND / 24;
const TAU=2*Math.PI;

export function getSiderealHours(id:string):number {
  return SIDEREAL_HOURS[id as keyof typeof SIDEREAL_HOURS] ?? SIDEREAL_HOURS.earth;
}
/** Legacy nominal 60-Hz increment, derived from the reference display clock. */
function nominalSpin(id:string):number { return TAU*AXIAL_HOURS_PER_SECOND/getSiderealHours(id)/60; }
/** Positive orbital polar angle advances +X toward +Z; Three's positive Y rotation is opposite.
 * Tilt >90° already reverses the projection, so never double-invert retrograde worlds.
 */
export function getAxialRate(id:string,tiltDeg:number):number {
  return -getPhysicalAxialSpinRate(tiltDeg,TAU*AXIAL_HOURS_PER_SECOND/getSiderealHours(id));
}
export function orbitalDaysPerSecond(mode:AstronomyClockMode):number {
  return mode==='LINKED'?LINKED_DAYS_PER_SECOND:ORBITAL_DISPLAY_DAYS_PER_SECOND;
}
/** Independent from visual easing; regular software frames remain time-accurate,
 * while hidden tabs and long stalls do not skip entire rotations on return. */
export function astronomyDelta(raw:number,paused:boolean,hidden=false):number {
  return paused||hidden||!Number.isFinite(raw)?0:Math.max(0,Math.min(.5,raw));
}
export function orbitalAngleStep(periodDays:number,simulatedDays:number):number {
  return periodDays>0 && Number.isFinite(simulatedDays)?TAU*simulatedDays/periodDays:0;
}
export function wrapAstronomyAngle(angle:number):number {
  return Number.isFinite(angle)?angle%TAU:0;
}
export function effectiveAxialStep(rateRadPerSecond:number,simSpeed:number,multiplier:number,dt:number,allowed=true):number {
  if(!allowed||!Number.isFinite(rateRadPerSecond)||!Number.isFinite(simSpeed)||!Number.isFinite(multiplier)||!Number.isFinite(dt))return 0;
  return rateRadPerSecond*simSpeed*Math.max(0,multiplier)*Math.max(0,Math.min(.5,dt));
}
/** Parent orbital rotation contributes to the Moon's world spin. Compensation
 * freezes the physical Moon orientation even while its orbital position advances.
 * Upon returning to synchronous rotation, recover the lock gradually without a jump. */
export function nextMoonLocalSpin(local:number,orbitStep:number,multiplier:number,dt:number,allowed:boolean,normalSpeed:boolean):number {
  if(!allowed)return wrapAstronomyAngle(local-orbitStep);
  if(!normalSpeed)return wrapAstronomyAngle(local+orbitStep*(multiplier-1));
  const reference=Math.PI/4;
  const diff=Math.atan2(Math.sin(reference-local),Math.cos(reference-local));
  return wrapAstronomyAngle(local+diff*(1-Math.exp(-Math.max(0,dt)*2.4)));
}
export interface CelestialBody {
  id: string;
  name: string;
  symbol: string;
  category: string;
  radius: number;
  color: number;
  thumbColor: string;
  distance: number;
  eccentricity: number;
  inclination: number;
  period: number;
  rotSpeed: number;
  axialTilt: number;
  hasRings?: boolean;
  diameter: string;
  mass: string;
  gravity: string;
  temp: string;
  periodStr: string;
  rotationStr: string;
  inclinationStr: string;
  moons: number;
  vsEarthRatio: number;
  curiosity: string;
}

export const CELESTIAL_DATA: CelestialBody[] = [
  {
    id: 'sun',
    name: 'Sol',
    symbol: '☉',
    category: 'ESTRELA G2V',
    radius: 38.0,
    color: 0xffaa00,
    thumbColor: '#ffaa00',
    distance: 0,
    eccentricity: 0,
    inclination: 0,
    period: 0,
    rotSpeed: nominalSpin('sun'),
    axialTilt: 7.25,
    diameter: '1.392.700 km',
    mass: '1.989×10³⁰ kg',
    gravity: '274 m/s²',
    temp: '5.500 °C',
    periodStr: 'Centro',
    rotationStr: '25-35 dias',
    inclinationStr: '7.25°',
    moons: 0,
    vsEarthRatio: 109.2,
    curiosity: 'Contém 99.86% da massa do sistema com potente coroa de plasma.'
  },
  {
    id: 'mercury',
    name: 'Mercúrio',
    symbol: '☿',
    category: 'TELÚRICO',
    radius: 3.0,
    color: 0xa5a5a5,
    thumbColor: '#a5a5a5',
    distance: 72,
    eccentricity: 0.2056,
    inclination: 7.0,
    period: 88.0,
    rotSpeed: nominalSpin('mercury'),
    axialTilt: 0.03,
    diameter: '4.879 km',
    mass: '3.301×10²³ kg',
    gravity: '3.7 m/s²',
    temp: '-180 a 430°C',
    periodStr: '88 dias',
    rotationStr: '58.6 dias',
    inclinationStr: '7.0°',
    moons: 0,
    vsEarthRatio: 0.38,
    curiosity: 'Núcleo de ferro maciço ocupando 85% do raio total.'
  },
  {
    id: 'venus',
    name: 'Vênus',
    symbol: '♀',
    category: 'TELÚRICO',
    radius: 5.4,
    color: 0xe3bb7b,
    thumbColor: '#e3bb7b',
    distance: 112,
    eccentricity: 0.0067,
    inclination: 3.39,
    period: 224.7,
    rotSpeed: nominalSpin('venus'),
    axialTilt: 177.3,
    diameter: '12.104 km',
    mass: '4.867×10²⁴ kg',
    gravity: '8.87 m/s²',
    temp: '465 °C',
    periodStr: '224.7 dias',
    rotationStr: '243 d (ret.)',
    inclinationStr: '3.39°',
    moons: 0,
    vsEarthRatio: 0.95,
    curiosity: 'Efeito estufa descontrolado com 93 atmosferas de pressão.'
  },
  {
    id: 'earth',
    name: 'Terra',
    symbol: '♁',
    category: 'TELÚRICO',
    radius: 6.0,
    color: 0x2277ff,
    thumbColor: '#2277ff',
    distance: 168,
    eccentricity: 0.0167,
    inclination: 0.0,
    period: 365.25,
    rotSpeed: nominalSpin('earth'),
    axialTilt: 23.44,
    diameter: '12.742 km',
    mass: '5.972×10²⁴ kg',
    gravity: '9.81 m/s²',
    temp: '15 °C',
    periodStr: '365.25 dias',
    rotationStr: '23h 56m',
    inclinationStr: '0.00°',
    moons: 1,
    vsEarthRatio: 1.0,
    curiosity: 'Oceano global, placas ativas e dispersão atmosférica Rayleigh.'
  },
  {
    id: 'mars',
    name: 'Marte',
    symbol: '♂',
    category: 'TELÚRICO',
    radius: 3.8,
    color: 0xdd5533,
    thumbColor: '#dd5533',
    distance: 235,
    eccentricity: 0.0934,
    inclination: 1.85,
    period: 687.0,
    rotSpeed: nominalSpin('mars'),
    axialTilt: 25.19,
    diameter: '6.779 km',
    mass: '6.417×10²³ kg',
    gravity: '3.72 m/s²',
    temp: '-63 °C',
    periodStr: '687 dias',
    rotationStr: '24h 37m',
    inclinationStr: '1.85°',
    moons: 2,
    vsEarthRatio: 0.53,
    curiosity: 'Vulcão Monte Olimpo com 22 km de altitude e Valles Marineris.'
  },
  {
    id: 'jupiter',
    name: 'Júpiter',
    symbol: '♃',
    category: 'GASOSO',
    radius: 18.0,
    color: 0xd4a373,
    thumbColor: '#d4a373',
    distance: 390,
    eccentricity: 0.0485,
    inclination: 1.30,
    period: 4332.6,
    rotSpeed: nominalSpin('jupiter'),
    axialTilt: 3.13,
    hasRings: true,
    diameter: '139.820 km',
    mass: '1.898×10²⁷ kg',
    gravity: '24.79 m/s²',
    temp: '-110 °C',
    periodStr: '11.86 anos',
    rotationStr: '9h 55m',
    inclinationStr: '1.30°',
    moons: 95,
    vsEarthRatio: 11.2,
    curiosity: 'Maior planeta do sistema, com tempestade ativa há séculos e tênue anel de poeira.'
  },
  {
    id: 'saturn',
    name: 'Saturno',
    symbol: '♄',
    category: 'GASOSO',
    radius: 14.5,
    color: 0xfae19c,
    thumbColor: '#fae19c',
    distance: 550,
    eccentricity: 0.0555,
    inclination: 2.49,
    period: 10759.2,
    rotSpeed: nominalSpin('saturn'),
    axialTilt: 26.73,
    hasRings: true,
    diameter: '116.460 km',
    mass: '5.683×10²⁶ kg',
    gravity: '10.44 m/s²',
    temp: '-140 °C',
    periodStr: '29.45 anos',
    rotationStr: '≈10h 42m',
    inclinationStr: '2.49°',
    moons: 146,
    vsEarthRatio: 9.45,
    curiosity: 'Anéis de partículas de gelo puro com 280.000 km de diâmetro e Divisão de Cassini.'
  },
  {
    id: 'uranus',
    name: 'Urano',
    symbol: '♅',
    category: 'GELO',
    radius: 9.5,
    color: 0x7be4e8,
    thumbColor: '#7be4e8',
    distance: 735,
    eccentricity: 0.0463,
    inclination: 0.77,
    period: 30685.4,
    rotSpeed: nominalSpin('uranus'),
    axialTilt: 97.77,
    hasRings: true,
    diameter: '50.724 km',
    mass: '8.681×10²⁵ kg',
    gravity: '8.69 m/s²',
    temp: '-195 °C',
    periodStr: '84 anos',
    rotationStr: '≈17h 12m (ret.)',
    inclinationStr: '0.77°',
    moons: 28,
    vsEarthRatio: 4.0,
    curiosity: 'Eixo inclinado em 98° e sistema de 13 anéis estreitos de gelo e rocha escura.'
  },
  {
    id: 'neptune',
    name: 'Netuno',
    symbol: '♆',
    category: 'GELO',
    radius: 9.0,
    color: 0x3355ff,
    thumbColor: '#3355ff',
    distance: 925,
    eccentricity: 0.0095,
    inclination: 1.77,
    period: 60189.0,
    rotSpeed: nominalSpin('neptune'),
    axialTilt: 28.32,
    hasRings: true,
    diameter: '49.244 km',
    mass: '1.024×10²⁶ kg',
    gravity: '11.15 m/s²',
    temp: '-201 °C',
    periodStr: '164.8 anos',
    rotationStr: '16h 06m',
    inclinationStr: '1.77°',
    moons: 16,
    vsEarthRatio: 3.88,
    curiosity: 'Ventos supersônicos e arcos de anéis azuis batizados com nomes de astrônomos.'
  },
  {
    id: 'pluto',
    name: 'Plutão',
    symbol: '♇',
    category: 'PLANETA ANÃO',
    radius: 2.6,
    color: 0xc4b29f,
    thumbColor: '#00ffaa',
    distance: 1140,
    eccentricity: 0.2488,
    inclination: 17.16,
    period: 90560.0,
    rotSpeed: nominalSpin('pluto'),
    axialTilt: 122.5,
    diameter: '2.376 km',
    mass: '1.31×10²² kg',
    gravity: '0.62 m/s²',
    temp: '-229 °C',
    periodStr: '248 anos',
    rotationStr: '6.4 d (ret.)',
    inclinationStr: '17.16°',
    moons: 5,
    vsEarthRatio: 0.19,
    curiosity: 'Órbita com 17° de inclinação que cruza temporariamente a de Netuno.'
  }
];

export const MOON_DATA: CelestialBody = {
  id: 'moon',
  name: 'Lua',
  symbol: '☾',
  category: 'SATÉLITE NATURAL',
  radius: 1.65,
  color: 0xd8d8d8,
  thumbColor: '#e0e0e0',
  distance: 18.5,
  eccentricity: 0.0549,
  inclination: 5.14,
  period: 27.32,
  rotSpeed: nominalSpin('moon'),
  axialTilt: 6.68,
  diameter: '3.474 km',
  mass: '7.342×10²² kg',
  gravity: '1.62 m/s²',
  temp: '-130 a 120 °C',
  periodStr: '27.3 dias',
  rotationStr: '27.3 d (síncrona)',
  inclinationStr: '5.14°',
  moons: 0,
  vsEarthRatio: 0.27,
  curiosity: 'Único satélite natural da Terra; rotação síncrona mantém sempre a mesma face voltada para nós.'
};

/**
 * Calculates orbital distance according to Kepler's first law (polar equation of an ellipse).
 * r = a * (1 - e^2) / (1 + e * cos(theta))
 */
export function calculateKeplerianOrbitRadius(
  semiMajorAxis: number,
  eccentricity: number,
  trueAnomaly: number
): number {
  if (semiMajorAxis <= 0) return 0;
  const denominator = 1 + eccentricity * Math.cos(trueAnomaly);
  if (Math.abs(denominator) < 1e-6) return semiMajorAxis;
  return (semiMajorAxis * (1 - eccentricity * eccentricity)) / denominator;
}

/**
 * Calculates 2D orbital coordinates in the orbital plane.
 */
export function calculateKeplerianPosition(
  semiMajorAxis: number,
  eccentricity: number,
  trueAnomaly: number
): { x: number; z: number; r: number } {
  const r = calculateKeplerianOrbitRadius(semiMajorAxis, eccentricity, trueAnomaly);
  return {
    x: r * Math.cos(trueAnomaly),
    z: r * Math.sin(trueAnomaly),
    r
  };
}

/**
 * Calculates angular velocity (mean motion) for orbital simulation in rad/sec.
 */
export function calculateMeanMotion(periodDays: number, timeScale = 0.15): number {
  if (periodDays <= 0) return 0;
  return (Math.PI * 2) / (periodDays * timeScale);
}

/**
 * Calculates the comparison progress bar width percentage against Earth (capped at 100%).
 */
export function calculateEarthComparisonPct(ratio: number): number {
  return Math.min(100, Math.max(4, (ratio / 12) * 100));
}

/**
 * Generates formatted Julian Date string based on simulation time.
 */
export function formatJulianDate(simDays: number): string {
  return `JD ${(2480575.62 + simDays).toFixed(2)}`;
}

/**
 * Calculates the trail intensity factor [0, 1] at a given orbital vertex angle relative
 * to the planet's current position and motion direction.
 * Accounts for 0 <-> 2*PI boundary wrap-around.
 */
export function calculateTrailFactor(
  currentAngle: number,
  vertexAngle: number,
  direction = 1.0,
  trailLength = Math.PI * 1.25
): number {
  const TWO_PI = Math.PI * 2;
  let diff = 0;
  if (direction >= 0) {
    diff = (currentAngle - vertexAngle) % TWO_PI;
  } else {
    diff = (vertexAngle - currentAngle) % TWO_PI;
  }
  if (diff < 0) diff += TWO_PI;

  if (diff <= trailLength && trailLength > 0) {
    const norm = diff / trailLength;
    return Math.pow(Math.max(0, 1 - norm), 1.8);
  }
  return 0;
}

/**
 * Checks whether axial rotation should occur for a given planet,
 * taking into account global pause and planet-specific axial pause state.
 */
export function shouldPlanetRotateAxially(
  planetId: string,
  isGlobalPaused: boolean,
  pausedPlanetsSet: Set<string> | string[]
): boolean {
  if (isGlobalPaused) return false;
  if (Array.isArray(pausedPlanetsSet)) {
    return !pausedPlanetsSet.includes(planetId);
  }
  return !pausedPlanetsSet.has(planetId);
}

/**
 * Calculates the delta rotation increment for a planet's axial spin.
 * If axial rotation is paused for this planet or globally, returns 0.
 */
export function calculateAxialRotationDelta(
  rotSpeed: number,
  simSpeed: number,
  isAxialPaused: boolean,
  isGlobalPaused: boolean = false
): number {
  if (isGlobalPaused || isAxialPaused) return 0;
  return rotSpeed * simSpeed;
}

/** Atmospheric super-rotation differential ratio for Earth cloud layer */
export const CLOUD_DRIFT_RATIO = 1.18;

/** Atmospheric super-rotation ratio for gas giant equatorial jetstream bands */
export const GAS_GIANT_BAND_DRIFT_RATIO = 1.16;

/** Venusian upper cloud deck super-rotates much faster than its 243-day solid core */
// NASA's Galileo images indicate a roughly four-day upper cloud circulation.
export const VENUS_CLOUD_SUPER_ROTATION = Math.abs(SIDEREAL_HOURS.venus) / (4 * 24);

/** Real polar flattening ratios (polarRadius / equatorialRadius) */
export const PLANET_OBLATENESS: Record<string, number> = {
  sun: 0.9999,
  mercury: 1.0,
  venus: 1.0,
  earth: 0.9966,
  moon: 0.9988,
  mars: 0.9935,
  jupiter: 0.9351,
  saturn: 0.902,
  uranus: 0.9771,
  neptune: 0.9829,
  pluto: 1.0
};

/** Returns polar Y-scale factor for a given body ID to render realistic rotational flattening. */
export function getPlanetOblateness(bodyId: string): number {
  return PLANET_OBLATENESS[bodyId] ?? 1.0;
}

/**
 * Subtle visual gyroscopic nutation amplitude (radians) for tilted bodies.
 * Scaled conservatively so rings and horizons never jitter.
 */
export function getPlanetaryNutationAmplitude(bodyId: string): number {
  switch (bodyId) {
    case 'earth':
      return 0.008;
    case 'mars':
      return 0.011;
    case 'saturn':
      return 0.006;
    case 'uranus':
      return 0.009;
    case 'neptune':
      return 0.008;
    case 'pluto':
      return 0.014;
    default:
      return 0;
  }
}

/**
 * Resolves the local Y-axis spin rate inside a right-handed `pTiltGroup` whose Z rotation
 * already carries the body's astronomical obliquity.
 * When obliquity > 90° (Venus 177.3°, Uranus 97.8°, Pluto 122.5°), flipping the North Pole
 * into the southern hemisphere ALREADY reverses the spin projection from ecliptic North,
 * so we use +Math.abs(rotSpeed) to avoid a double-negative back to prograde!
 */
export function getPhysicalAxialSpinRate(axialTiltDeg: number, rotSpeed: number): number {
  if (axialTiltDeg > 90) {
    return Math.abs(rotSpeed);
  }
  return rotSpeed;
}

/** True if the planet visually spins clockwise (retrograde) as seen from ecliptic North (+Y). */
export function isVisualSpinRetrograde(axialTiltDeg: number, rotSpeed: number): boolean {
  return axialTiltDeg > 90 ? true : rotSpeed < 0;
}

/**
 * Computes a frame-rate-independent axial rotation step using inertial spin damping
 * so pausing/resuming planetary rotation brakes and accelerates smoothly.
 */
export function computeSmoothAxialSpinStep(
  rotSpeed: number,
  simSpeed: number,
  axialSpeedMultiplier: number,
  spinFactor: number,
  deltaSec: number
): number {
  const clampedDelta = Math.min(0.1, Math.max(0, deltaSec));
  const clampedFactor = Math.min(1, Math.max(0, spinFactor));
  if (clampedFactor <= 1e-4 || clampedDelta <= 0) return 0;
  return rotSpeed * simSpeed * axialSpeedMultiplier * clampedFactor * (clampedDelta * 60);
}

export interface PlanetCameraProfile {
  /** Actual rendered 3D sphere radius (critical for Moon = 0.60 vs display MOON_DATA.radius) */
  visualRadius: number;
  /** Ideal orbital hero framing distance from planet center */
  focusDistance: number;
  /** Vertical elevation ratio relative to focusDistance */
  focusElevationRatio: number;
  /** Horizontal offset angle in degrees from the Sun-facing vector (0°=full day, 90°=terminator) */
  focusAzimuthDeg: number;
  /** Recommended hero FOV for the default orbital framing */
  fov: number;
  /** Outer visual extent (includes rings/corona) for collision-free flybys */
  outerExtent: number;
  /** Distance multiplier (x visualRadius) for LOW_ORBIT POV */
  lowOrbitFactor: number;
  /** Elevation multiplier (x visualRadius) for LOW_ORBIT POV */
  lowOrbitElevation: number;
  /** Height multiplier (x visualRadius) for SURFACE_SKY & SURFACE modes */
  surfaceOffsetFactor: number;
  /** Distance multiplier (x visualRadius) for CHASE camera mode */
  chaseFactor: number;
  /** Telephoto FOV for LOOK_AT_SUN POV */
  lookAtSunFov: number;
  /** Distance multiplier (x visualRadius) for CINEMATIC sweep shots */
  cinematicSweepFactor: number;
}

export const PLANET_CAMERA_PROFILES: Record<string, PlanetCameraProfile> = {
  sun: {
    visualRadius: 38.0,
    focusDistance: 162.0,
    focusElevationRatio: 0.28,
    focusAzimuthDeg: 42,
    fov: 46,
    outerExtent: 86.0,
    lowOrbitFactor: 2.15,
    lowOrbitElevation: 0.36,
    surfaceOffsetFactor: 1.65,
    chaseFactor: 5.4,
    lookAtSunFov: 52,
    cinematicSweepFactor: 4.1
  },
  mercury: {
    visualRadius: 3.0,
    focusDistance: 10.8,
    focusElevationRatio: 0.22,
    focusAzimuthDeg: 52,
    fov: 44,
    outerExtent: 3.6,
    lowOrbitFactor: 1.72,
    lowOrbitElevation: 0.22,
    surfaceOffsetFactor: 1.24,
    chaseFactor: 4.3,
    lookAtSunFov: 46,
    cinematicSweepFactor: 3.6
  },
  venus: {
    visualRadius: 5.4,
    focusDistance: 18.6,
    focusElevationRatio: 0.20,
    focusAzimuthDeg: 48,
    fov: 44,
    outerExtent: 6.4,
    lowOrbitFactor: 1.75,
    lowOrbitElevation: 0.24,
    surfaceOffsetFactor: 1.28,
    chaseFactor: 4.3,
    lookAtSunFov: 40,
    cinematicSweepFactor: 3.6
  },
  earth: {
    visualRadius: 6.0,
    focusDistance: 21.0,
    focusElevationRatio: 0.24,
    focusAzimuthDeg: 58,
    fov: 44,
    outerExtent: 7.0,
    lowOrbitFactor: 1.58,
    lowOrbitElevation: 0.22,
    surfaceOffsetFactor: 1.22,
    chaseFactor: 4.4,
    lookAtSunFov: 34,
    cinematicSweepFactor: 3.5
  },
  moon: {
    // Matches actual 3D sphere radius created inside earth's moonPivot (0.60)
    visualRadius: 0.6,
    focusDistance: 2.55,
    focusElevationRatio: 0.20,
    focusAzimuthDeg: 54,
    fov: 42,
    outerExtent: 0.78,
    lowOrbitFactor: 1.78,
    lowOrbitElevation: 0.24,
    surfaceOffsetFactor: 1.32,
    chaseFactor: 4.8,
    lookAtSunFov: 34,
    cinematicSweepFactor: 4.2
  },
  mars: {
    visualRadius: 3.8,
    focusDistance: 13.4,
    focusElevationRatio: 0.22,
    focusAzimuthDeg: 48,
    fov: 44,
    outerExtent: 4.4,
    lowOrbitFactor: 1.70,
    lowOrbitElevation: 0.22,
    surfaceOffsetFactor: 1.24,
    chaseFactor: 4.4,
    lookAtSunFov: 30,
    cinematicSweepFactor: 3.6
  },
  jupiter: {
    visualRadius: 18.0,
    focusDistance: 63.0,
    focusElevationRatio: 0.18,
    focusAzimuthDeg: 42,
    fov: 44,
    outerExtent: 28.0,
    lowOrbitFactor: 1.78,
    lowOrbitElevation: 0.24,
    surfaceOffsetFactor: 1.24,
    chaseFactor: 4.6,
    lookAtSunFov: 24,
    cinematicSweepFactor: 3.7
  },
  saturn: {
    visualRadius: 14.5,
    focusDistance: 92.0,
    focusElevationRatio: 0.40,
    focusAzimuthDeg: 48,
    fov: 46,
    outerExtent: 41.5,
    lowOrbitFactor: 2.28,
    lowOrbitElevation: 0.58,
    surfaceOffsetFactor: 1.26,
    chaseFactor: 6.9,
    lookAtSunFov: 22,
    cinematicSweepFactor: 5.8
  },
  uranus: {
    visualRadius: 9.5,
    focusDistance: 46.5,
    focusElevationRatio: 0.24,
    focusAzimuthDeg: 50,
    fov: 45,
    outerExtent: 21.0,
    lowOrbitFactor: 2.02,
    lowOrbitElevation: 0.36,
    surfaceOffsetFactor: 1.26,
    chaseFactor: 5.4,
    lookAtSunFov: 18,
    cinematicSweepFactor: 4.6
  },
  neptune: {
    visualRadius: 9.0,
    focusDistance: 41.5,
    focusElevationRatio: 0.28,
    focusAzimuthDeg: 44,
    fov: 45,
    outerExtent: 19.5,
    lowOrbitFactor: 1.96,
    lowOrbitElevation: 0.32,
    surfaceOffsetFactor: 1.26,
    chaseFactor: 5.2,
    lookAtSunFov: 16,
    cinematicSweepFactor: 4.4
  },
  pluto: {
    visualRadius: 2.6,
    focusDistance: 10.2,
    focusElevationRatio: 0.24,
    focusAzimuthDeg: 40,
    fov: 42,
    outerExtent: 3.0,
    lowOrbitFactor: 1.78,
    lowOrbitElevation: 0.24,
    surfaceOffsetFactor: 1.26,
    chaseFactor: 4.5,
    lookAtSunFov: 14,
    cinematicSweepFactor: 3.8
  }
};

export function getPlanetCameraProfile(id: string): PlanetCameraProfile {
  if (PLANET_CAMERA_PROFILES[id]) {
    return PLANET_CAMERA_PROFILES[id];
  }
  const body = CELESTIAL_DATA.find(b => b.id === id) || MOON_DATA;
  const r = Math.max(body.radius, 1.0);
  return {
    visualRadius: r,
    focusDistance: r * 3.8,
    focusElevationRatio: 0.24,
    focusAzimuthDeg: 48,
    fov: 45,
    outerExtent: r * 1.2,
    lowOrbitFactor: 1.65,
    lowOrbitElevation: 0.22,
    surfaceOffsetFactor: 1.12,
    chaseFactor: 4.5,
    lookAtSunFov: 30,
    cinematicSweepFactor: 3.6
  };
}

/**
 * Computes a sun-relative camera offset around a planet so focus transitions
 * always showcase a dramatic three-quarter sunlit hemisphere + terminator
 * instead of landing on the dark night side.
 */
export function computeSunlitCameraOffset(
  profile: PlanetCameraProfile,
  planetX: number,
  planetY: number,
  planetZ: number,
  distanceScale = 1.0,
  azimuthOverrideDeg?: number,
  elevationRatioOverride?: number
): { x: number; y: number; z: number } {
  const dist = profile.focusDistance * distanceScale;
  const elevRatio = elevationRatioOverride ?? profile.focusElevationRatio;
  const azRad = ((azimuthOverrideDeg ?? profile.focusAzimuthDeg) * Math.PI) / 180;

  // Direction from planet toward the Sun at (0, 0, 0) in XZ plane
  const horizLen = Math.hypot(planetX, planetZ);
  let toSunX = 0.70710678;
  let toSunZ = 0.70710678;
  if (horizLen > 1e-3) {
    toSunX = -planetX / horizLen;
    toSunZ = -planetZ / horizLen;
  }

  // Rotate around Y by azimuth so we capture the day/night terminator nicely
  const ca = Math.cos(azRad);
  const sa = Math.sin(azRad);
  const dirX = toSunX * ca - toSunZ * sa;
  const dirZ = toSunX * sa + toSunZ * ca;

  const y = dist * elevRatio;
  const horizDist = Math.sqrt(Math.max(0.0001, dist * dist - y * y));

  // Keep slight lift relative to ecliptic plane for dramatic perspective
  const ySign = planetY > profile.visualRadius * 2 ? -0.85 : 1.0;

  return {
    x: dirX * horizDist,
    y: y * (elevRatio === 0 ? 0 : ySign > 0 ? 1 : 0.85),
    z: dirZ * horizDist
  };
}

/**
 * Returns the minimum collision-safe distance from a celestial body's center
 * so the camera never clips into its crust, clouds, atmosphere, or solar corona.
 */
export function getBodySafeCameraRadius(bodyId: string): number {
  const profile = getPlanetCameraProfile(bodyId);
  if (bodyId === 'sun') {
    return profile.visualRadius * 1.48;
  }
  return Math.max(profile.visualRadius * 1.22, profile.visualRadius + 0.25);
}

/**
 * Pure helper that pushes a camera position radially outside a sphere if it is
 * closer than minRadius, preventing interior clipping during transitions or orbits.
 */
export function clampCameraOutsideSphere(
  camX: number,
  camY: number,
  camZ: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  minRadius: number
): { x: number; y: number; z: number; clamped: boolean } {
  const dx = camX - centerX;
  const dy = camY - centerY;
  const dz = camZ - centerZ;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= minRadius * minRadius) {
    return { x: camX, y: camY, z: camZ, clamped: false };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 1e-4) {
    return { x: centerX, y: centerY + minRadius, z: centerZ, clamped: true };
  }
  const scale = minRadius / dist;
  return {
    x: centerX + dx * scale,
    y: centerY + dy * scale,
    z: centerZ + dz * scale,
    clamped: true
  };
}
