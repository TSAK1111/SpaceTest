/**
 * Physical & artistic atmospheric surface profiles for every celestial body
 * powering the dedicated First-Person Planetary Surface Observatory.
 */

export type SurfaceTimePreset = 'day' | 'dusk' | 'night';

export interface CompanionMoonSpec {
  id: string;
  label: string;
  color: string;
  secondaryColor: string;
  angularSize: number; // world scale radius at sky distance
  azimuth: number;     // radians around sky
  elevation: number;   // radians above horizon
  textured: 'moon' | 'earth' | 'titan' | 'io' | 'europa' | 'charon' | 'phobos' | 'triton';
}

export interface SurfaceWorldProfile {
  id: string;
  name: string;
  atmosphereLabel: string;
  tempLabel: string;
  gravityLabel: string;
  surfaceTag: string;

  // Atmospheric scattering (0 = airless vacuum, 1 = Earth, >1.3 = thick Venus/gas deck)
  atmoDensity: number;
  rayleighZenith: [number, number, number];
  rayleighHorizon: [number, number, number];
  mieColor: [number, number, number];        // Sunset/sun-halo glow (blue on Mars!)
  miePower: number;                          // Tightness of sun scattering glow
  duskZenith: [number, number, number];
  duskHorizon: [number, number, number];
  nightZenith: [number, number, number];
  nightHorizon: [number, number, number];
  starBaseVisibility: number;                // Minimum star visibility at noon (1 = airless!)

  // Sun appearance from this world
  sunAngularScale: number;
  sunCoreColor: string;
  sunHaloColor: string;
  defaultElevation: number;                  // Initial sun elevation in degrees

  // Terrain / cloud deck
  terrainType: 'mountains' | 'craters' | 'dunes' | 'ice' | 'clouds' | 'plasma' | 'volcanic';
  terrainHeight: number;
  terrainColorDay: [number, number, number];
  terrainColorNight: [number, number, number];
  groundColorDay: [number, number, number];
  groundColorNight: [number, number, number];
  horizonFogStrength: number;

  // Cloud deck
  cloudCoverage: number;                     // 0..1
  cloudSpeed: number;
  cloudColorDay: [number, number, number];
  cloudColorDusk: [number, number, number];
  cloudColorNight: [number, number, number];
  cloudHeight: number;

  // Optional iconic features
  hasRings?: boolean;
  ringTilt?: number;
  ringColorA?: string;
  ringColorB?: string;
  ringOpacity?: number;
  hasAurora?: boolean;
  auroraColors?: [string, string];
  hasLightning?: boolean;
  hasProminences?: boolean;

  // Ambient floating particles (dust, snow, sparks, atmospheric motes)
  particleColor: string;
  particleOpacity: number;
  particleSpeed: number;
  particleSize: number;

  // Companion worlds visible in the sky
  moons: CompanionMoonSpec[];
}

export const SURFACE_WORLD_ORDER: string[] = [
  'earth',
  'moon',
  'mars',
  'venus',
  'mercury',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
  'sun'
];

export const SURFACE_PROFILES: Record<string, SurfaceWorldProfile> = {
  earth: {
    id: 'earth',
    name: 'Terra',
    atmosphereLabel: 'N₂ 78% · O₂ 21%',
    tempLabel: '15°C',
    gravityLabel: '1,00 g',
    surfaceTag: 'Serra de aquarela · refúgio, trilhas e lago de jade',
    atmoDensity: 1.0,
    rayleighZenith: [0.38, 0.68, 0.67],
    rayleighHorizon: [0.86, 0.81, 0.68],
    mieColor: [1.0, 0.62, 0.28],
    miePower: 7.5,
    duskZenith: [0.37, 0.27, 0.46],
    duskHorizon: [0.93, 0.53, 0.49],
    nightZenith: [0.004, 0.008, 0.022],
    nightHorizon: [0.015, 0.032, 0.068],
    starBaseVisibility: 0.0,
    sunAngularScale: 1.0,
    sunCoreColor: '#fff9e8',
    sunHaloColor: '#ffd48a',
    defaultElevation: 16,
    terrainType: 'mountains',
    terrainHeight: 1.0,
    terrainColorDay: [0.72, 0.44, 0.50],
    terrainColorNight: [0.02, 0.03, 0.045],
    groundColorDay: [0.56, 0.66, 0.53],
    groundColorNight: [0.012, 0.018, 0.028],
    horizonFogStrength: 0.96,
    cloudCoverage: 0.48,
    cloudSpeed: 0.018,
    cloudColorDay: [0.96, 0.98, 1.0],
    cloudColorDusk: [1.0, 0.56, 0.34],
    cloudColorNight: [0.08, 0.13, 0.22],
    cloudHeight: 1.0,
    hasAurora: true,
    auroraColors: ['#2af598', '#7c3aed'],
    particleColor: '#ffe1c9',
    particleOpacity: 0.30,
    particleSpeed: 0.55,
    particleSize: 2.0,
    moons: [
      {
        id: 'moon',
        label: 'Lua',
        color: '#d8d8d5',
        secondaryColor: '#7a7d82',
        angularSize: 15,
        azimuth: -0.78,
        elevation: 0.48,
        textured: 'moon'
      }
    ]
  },

  moon: {
    id: 'moon',
    name: 'Lua',
    atmosphereLabel: 'Exosfera (vácuo)',
    tempLabel: '-130°C / 120°C',
    gravityLabel: '0,16 g',
    surfaceTag: 'Mar da Tranquilidade · estação de pesquisa simulada',
    atmoDensity: 0.02,
    rayleighZenith: [0.0, 0.0, 0.002],
    rayleighHorizon: [0.004, 0.006, 0.012],
    mieColor: [0.95, 0.95, 1.0],
    miePower: 18.0,
    duskZenith: [0.0, 0.0, 0.002],
    duskHorizon: [0.006, 0.008, 0.014],
    nightZenith: [0.0, 0.0, 0.002],
    nightHorizon: [0.002, 0.004, 0.008],
    starBaseVisibility: 1.0,
    sunAngularScale: 1.0,
    sunCoreColor: '#ffffff',
    sunHaloColor: '#d9ebff',
    defaultElevation: 22,
    terrainType: 'craters',
    terrainHeight: 0.92,
    terrainColorDay: [0.46, 0.46, 0.48],
    terrainColorNight: [0.06, 0.065, 0.075],
    groundColorDay: [0.34, 0.34, 0.36],
    groundColorNight: [0.035, 0.038, 0.046],
    horizonFogStrength: 0.04,
    cloudCoverage: 0.0,
    cloudSpeed: 0.0,
    cloudColorDay: [1, 1, 1],
    cloudColorDusk: [1, 1, 1],
    cloudColorNight: [1, 1, 1],
    cloudHeight: 1.0,
    particleColor: '#cfe0f5',
    particleOpacity: 0.08,
    particleSpeed: 0.15,
    particleSize: 1.2,
    moons: [
      {
        id: 'earth',
        label: 'Terra',
        color: '#2e7dd1',
        secondaryColor: '#f4f9ff',
        angularSize: 42,
        azimuth: -0.35,
        elevation: 0.46,
        textured: 'earth'
      }
    ]
  },

  mars: {
    id: 'mars',
    name: 'Marte',
    atmosphereLabel: 'CO₂ 95% · Poeira fina',
    tempLabel: '-63°C',
    gravityLabel: '0,38 g',
    surfaceTag: 'Cratera Jezero',
    atmoDensity: 0.58,
    rayleighZenith: [0.36, 0.21, 0.14],
    rayleighHorizon: [0.80, 0.52, 0.34],
    // Real Martian dust creates iconic blue-cyan forward-scattering sunsets!
    mieColor: [0.46, 0.72, 0.95],
    miePower: 8.5,
    duskZenith: [0.10, 0.09, 0.15],
    duskHorizon: [0.58, 0.34, 0.26],
    nightZenith: [0.005, 0.006, 0.016],
    nightHorizon: [0.045, 0.025, 0.020],
    starBaseVisibility: 0.14,
    sunAngularScale: 0.68,
    sunCoreColor: '#fff4e0',
    sunHaloColor: '#a8d8ff',
    defaultElevation: 7,
    terrainType: 'dunes',
    terrainHeight: 1.12,
    terrainColorDay: [0.56, 0.27, 0.16],
    terrainColorNight: [0.055, 0.024, 0.016],
    groundColorDay: [0.45, 0.21, 0.12],
    groundColorNight: [0.036, 0.016, 0.012],
    horizonFogStrength: 0.78,
    cloudCoverage: 0.18,
    cloudSpeed: 0.028,
    cloudColorDay: [0.92, 0.78, 0.66],
    cloudColorDusk: [0.78, 0.62, 0.68],
    cloudColorNight: [0.08, 0.06, 0.07],
    cloudHeight: 1.18,
    particleColor: '#d99872',
    particleOpacity: 0.44,
    particleSpeed: 1.35,
    particleSize: 2.2,
    moons: [
      {
        id: 'phobos',
        label: 'Fobos',
        color: '#a89a8c',
        secondaryColor: '#5c524a',
        angularSize: 9,
        azimuth: -0.92,
        elevation: 0.56,
        textured: 'phobos'
      },
      {
        id: 'deimos',
        label: 'Deimos',
        color: '#c4b6a4',
        secondaryColor: '#6f655c',
        angularSize: 4.5,
        azimuth: 1.18,
        elevation: 0.38,
        textured: 'phobos'
      }
    ]
  },

  venus: {
    id: 'venus',
    name: 'Vênus',
    atmosphereLabel: 'CO₂ 96% · Ácido sulfúrico',
    tempLabel: '465°C',
    gravityLabel: '0,90 g',
    surfaceTag: 'Planície vulcânica',
    atmoDensity: 1.45,
    rayleighZenith: [0.58, 0.38, 0.13],
    rayleighHorizon: [0.92, 0.66, 0.24],
    mieColor: [1.0, 0.78, 0.38],
    miePower: 3.2,
    duskZenith: [0.22, 0.11, 0.04],
    duskHorizon: [0.68, 0.32, 0.09],
    nightZenith: [0.035, 0.016, 0.008],
    nightHorizon: [0.16, 0.062, 0.022],
    starBaseVisibility: 0.0,
    sunAngularScale: 1.45,
    sunCoreColor: '#fff2be',
    sunHaloColor: '#ffb84d',
    defaultElevation: 24,
    terrainType: 'volcanic',
    terrainHeight: 1.05,
    terrainColorDay: [0.42, 0.24, 0.10],
    terrainColorNight: [0.075, 0.03, 0.012],
    groundColorDay: [0.28, 0.16, 0.07],
    groundColorNight: [0.045, 0.018, 0.008],
    horizonFogStrength: 0.96,
    cloudCoverage: 0.88,
    cloudSpeed: 0.048,
    cloudColorDay: [0.96, 0.74, 0.36],
    cloudColorDusk: [0.85, 0.44, 0.18],
    cloudColorNight: [0.18, 0.09, 0.035],
    cloudHeight: 0.84,
    hasLightning: true,
    particleColor: '#f5b864',
    particleOpacity: 0.50,
    particleSpeed: 1.6,
    particleSize: 2.5,
    moons: []
  },

  mercury: {
    id: 'mercury',
    name: 'Mercúrio',
    atmosphereLabel: 'Exosfera (vácuo)',
    tempLabel: '-180°C / 430°C',
    gravityLabel: '0,38 g',
    surfaceTag: 'Bacia Caloris',
    atmoDensity: 0.015,
    rayleighZenith: [0.0, 0.0, 0.002],
    rayleighHorizon: [0.008, 0.006, 0.005],
    mieColor: [1.0, 0.94, 0.82],
    miePower: 14.0,
    duskZenith: [0.0, 0.0, 0.002],
    duskHorizon: [0.01, 0.008, 0.006],
    nightZenith: [0.0, 0.0, 0.002],
    nightHorizon: [0.003, 0.003, 0.006],
    starBaseVisibility: 0.98,
    sunAngularScale: 2.65,
    sunCoreColor: '#fffdf2',
    sunHaloColor: '#ffe0a3',
    defaultElevation: 19,
    terrainType: 'craters',
    terrainHeight: 1.15,
    terrainColorDay: [0.34, 0.31, 0.29],
    terrainColorNight: [0.04, 0.038, 0.042],
    groundColorDay: [0.24, 0.22, 0.20],
    groundColorNight: [0.025, 0.024, 0.028],
    horizonFogStrength: 0.03,
    cloudCoverage: 0.0,
    cloudSpeed: 0.0,
    cloudColorDay: [1, 1, 1],
    cloudColorDusk: [1, 1, 1],
    cloudColorNight: [1, 1, 1],
    cloudHeight: 1.0,
    particleColor: '#e8dcc8',
    particleOpacity: 0.12,
    particleSpeed: 0.22,
    particleSize: 1.2,
    moons: []
  },

  jupiter: {
    id: 'jupiter',
    name: 'Júpiter',
    atmosphereLabel: 'H₂ 90% · He 10%',
    tempLabel: '-110°C',
    gravityLabel: '2,53 g',
    surfaceTag: 'Sonda virtual · topo das tempestades',
    atmoDensity: 1.18,
    rayleighZenith: [0.09, 0.12, 0.28],
    rayleighHorizon: [0.78, 0.56, 0.36],
    mieColor: [1.0, 0.68, 0.36],
    miePower: 5.5,
    duskZenith: [0.04, 0.05, 0.16],
    duskHorizon: [0.78, 0.34, 0.18],
    nightZenith: [0.008, 0.008, 0.028],
    nightHorizon: [0.04, 0.028, 0.055],
    starBaseVisibility: 0.08,
    sunAngularScale: 0.28,
    sunCoreColor: '#fff5e2',
    sunHaloColor: '#ffd194',
    defaultElevation: 12,
    terrainType: 'clouds',
    terrainHeight: 0.95,
    terrainColorDay: [0.68, 0.45, 0.28],
    terrainColorNight: [0.06, 0.036, 0.026],
    groundColorDay: [0.56, 0.35, 0.22],
    groundColorNight: [0.038, 0.024, 0.02],
    horizonFogStrength: 0.88,
    cloudCoverage: 0.78,
    cloudSpeed: 0.065,
    cloudColorDay: [0.92, 0.78, 0.62],
    cloudColorDusk: [0.88, 0.48, 0.30],
    cloudColorNight: [0.11, 0.08, 0.14],
    cloudHeight: 0.88,
    hasAurora: true,
    auroraColors: ['#a855f7', '#38bdf8'],
    hasLightning: true,
    particleColor: '#f0cfa0',
    particleOpacity: 0.38,
    particleSpeed: 2.2,
    particleSize: 2.4,
    moons: [
      {
        id: 'io',
        label: 'Io',
        color: '#e5b84b',
        secondaryColor: '#a64d24',
        angularSize: 19,
        azimuth: -0.68,
        elevation: 0.34,
        textured: 'io'
      },
      {
        id: 'europa',
        label: 'Europa',
        color: '#d8e4ec',
        secondaryColor: '#8d725b',
        angularSize: 13,
        azimuth: 0.95,
        elevation: 0.54,
        textured: 'europa'
      }
    ]
  },

  saturn: {
    id: 'saturn',
    name: 'Saturno',
    atmosphereLabel: 'H₂ 96% · He 3%',
    tempLabel: '-140°C',
    gravityLabel: '1,07 g',
    surfaceTag: 'Nuvens superiores de Saturno',
    atmoDensity: 0.88,
    rayleighZenith: [0.10, 0.16, 0.30],
    rayleighHorizon: [0.82, 0.72, 0.48],
    mieColor: [1.0, 0.84, 0.52],
    miePower: 6.2,
    duskZenith: [0.04, 0.06, 0.18],
    duskHorizon: [0.84, 0.54, 0.28],
    nightZenith: [0.005, 0.008, 0.022],
    nightHorizon: [0.032, 0.03, 0.042],
    starBaseVisibility: 0.18,
    sunAngularScale: 0.18,
    sunCoreColor: '#fff8e8',
    sunHaloColor: '#ffe0a8',
    defaultElevation: 11,
    terrainType: 'clouds',
    terrainHeight: 0.82,
    terrainColorDay: [0.68, 0.58, 0.38],
    terrainColorNight: [0.05, 0.042, 0.03],
    groundColorDay: [0.54, 0.46, 0.28],
    groundColorNight: [0.032, 0.028, 0.022],
    horizonFogStrength: 0.82,
    cloudCoverage: 0.56,
    cloudSpeed: 0.042,
    cloudColorDay: [0.95, 0.88, 0.70],
    cloudColorDusk: [0.94, 0.68, 0.42],
    cloudColorNight: [0.10, 0.09, 0.12],
    cloudHeight: 0.96,
    hasRings: true,
    ringTilt: 0.46,
    ringColorA: '#f5e4bc',
    ringColorB: '#bfa47a',
    ringOpacity: 0.88,
    hasAurora: true,
    hasLightning: true,
    auroraColors: ['#38bdf8', '#c084fc'],
    particleColor: '#f5e6c4',
    particleOpacity: 0.32,
    particleSpeed: 1.5,
    particleSize: 2.0,
    moons: [
      {
        id: 'titan',
        label: 'Titã',
        color: '#dfa44d',
        secondaryColor: '#9e6224',
        angularSize: 16,
        azimuth: -1.12,
        elevation: 0.32,
        textured: 'titan'
      }
    ]
  },

  uranus: {
    id: 'uranus',
    name: 'Urano',
    atmosphereLabel: 'H₂ · He · Metano',
    tempLabel: '-195°C',
    gravityLabel: '0,89 g',
    surfaceTag: 'Nuvens superiores de Urano',
    atmoDensity: 0.82,
    rayleighZenith: [0.08, 0.34, 0.46],
    rayleighHorizon: [0.46, 0.82, 0.86],
    mieColor: [0.76, 0.96, 1.0],
    miePower: 8.0,
    duskZenith: [0.03, 0.12, 0.22],
    duskHorizon: [0.34, 0.62, 0.72],
    nightZenith: [0.004, 0.012, 0.025],
    nightHorizon: [0.022, 0.052, 0.072],
    starBaseVisibility: 0.22,
    sunAngularScale: 0.11,
    sunCoreColor: '#f4fdff',
    sunHaloColor: '#a8f0ff',
    defaultElevation: 14,
    terrainType: 'clouds',
    terrainHeight: 0.72,
    terrainColorDay: [0.38, 0.68, 0.74],
    terrainColorNight: [0.03, 0.058, 0.072],
    groundColorDay: [0.28, 0.56, 0.64],
    groundColorNight: [0.02, 0.04, 0.055],
    horizonFogStrength: 0.84,
    cloudCoverage: 0.36,
    cloudSpeed: 0.032,
    cloudColorDay: [0.80, 0.96, 0.98],
    cloudColorDusk: [0.64, 0.86, 0.95],
    cloudColorNight: [0.07, 0.14, 0.20],
    cloudHeight: 1.02,
    hasRings: true,
    ringTilt: 1.18,
    ringColorA: '#bcebf5',
    ringColorB: '#66a8bd',
    ringOpacity: 0.52,
    particleColor: '#ccf4ff',
    particleOpacity: 0.28,
    particleSpeed: 1.2,
    particleSize: 1.8,
    moons: []
  },

  neptune: {
    id: 'neptune',
    name: 'Netuno',
    atmosphereLabel: 'H₂ · He · Vento supersônico',
    tempLabel: '-200°C',
    gravityLabel: '1,14 g',
    surfaceTag: 'Nuvens superiores de Netuno',
    atmoDensity: 0.92,
    rayleighZenith: [0.03, 0.12, 0.48],
    rayleighHorizon: [0.20, 0.46, 0.92],
    mieColor: [0.62, 0.84, 1.0],
    miePower: 9.0,
    duskZenith: [0.015, 0.045, 0.18],
    duskHorizon: [0.16, 0.32, 0.72],
    nightZenith: [0.002, 0.006, 0.024],
    nightHorizon: [0.015, 0.032, 0.095],
    starBaseVisibility: 0.20,
    sunAngularScale: 0.085,
    sunCoreColor: '#f2faff',
    sunHaloColor: '#98ccff',
    defaultElevation: 12,
    terrainType: 'clouds',
    terrainHeight: 0.88,
    terrainColorDay: [0.14, 0.28, 0.68],
    terrainColorNight: [0.016, 0.028, 0.085],
    groundColorDay: [0.09, 0.20, 0.54],
    groundColorNight: [0.01, 0.02, 0.06],
    horizonFogStrength: 0.86,
    cloudCoverage: 0.44,
    cloudSpeed: 0.095,
    cloudColorDay: [0.72, 0.88, 1.0],
    cloudColorDusk: [0.54, 0.72, 0.98],
    cloudColorNight: [0.06, 0.12, 0.28],
    cloudHeight: 0.95,
    particleColor: '#a6d8ff',
    particleOpacity: 0.46,
    particleSpeed: 3.1,
    particleSize: 2.0,
    moons: [
      {
        id: 'triton',
        label: 'Tritão',
        color: '#d4dce6',
        secondaryColor: '#987c7c',
        angularSize: 13,
        azimuth: 0.78,
        elevation: 0.44,
        textured: 'triton'
      }
    ]
  },

  pluto: {
    id: 'pluto',
    name: 'Plutão',
    atmosphereLabel: 'N₂ tênue · Névoa azul',
    tempLabel: '-230°C',
    gravityLabel: '0,06 g',
    surfaceTag: 'Sputnik Planitia',
    atmoDensity: 0.16,
    rayleighZenith: [0.006, 0.018, 0.055],
    rayleighHorizon: [0.14, 0.34, 0.62],
    mieColor: [0.68, 0.86, 1.0],
    miePower: 14.0,
    duskZenith: [0.002, 0.006, 0.022],
    duskHorizon: [0.08, 0.20, 0.42],
    nightZenith: [0.001, 0.002, 0.008],
    nightHorizon: [0.012, 0.028, 0.062],
    starBaseVisibility: 0.88,
    sunAngularScale: 0.065,
    sunCoreColor: '#ffffff',
    sunHaloColor: '#c2e4ff',
    defaultElevation: 9,
    terrainType: 'ice',
    terrainHeight: 1.28,
    terrainColorDay: [0.68, 0.62, 0.56],
    terrainColorNight: [0.045, 0.055, 0.082],
    groundColorDay: [0.58, 0.55, 0.52],
    groundColorNight: [0.03, 0.04, 0.062],
    horizonFogStrength: 0.26,
    cloudCoverage: 0.08,
    cloudSpeed: 0.01,
    cloudColorDay: [0.62, 0.82, 0.98],
    cloudColorDusk: [0.42, 0.64, 0.88],
    cloudColorNight: [0.06, 0.10, 0.18],
    cloudHeight: 1.25,
    particleColor: '#d4eeff',
    particleOpacity: 0.26,
    particleSpeed: 0.45,
    particleSize: 1.6,
    moons: [
      {
        id: 'charon',
        label: 'Caronte',
        color: '#a89c92',
        secondaryColor: '#6c483c',
        angularSize: 48,
        azimuth: -0.48,
        elevation: 0.44,
        textured: 'charon'
      }
    ]
  },

  sun: {
    id: 'sun',
    name: 'Sol',
    atmosphereLabel: 'Plasma · Coroa solar',
    tempLabel: '5.500°C',
    gravityLabel: '28,0 g',
    surfaceTag: 'Observatório virtual · fotosfera',
    atmoDensity: 0.45,
    rayleighZenith: [0.04, 0.01, 0.0],
    rayleighHorizon: [0.98, 0.46, 0.08],
    mieColor: [1.0, 0.72, 0.18],
    miePower: 4.5,
    duskZenith: [0.03, 0.008, 0.0],
    duskHorizon: [0.85, 0.34, 0.05],
    nightZenith: [0.02, 0.004, 0.0],
    nightHorizon: [0.62, 0.20, 0.03],
    starBaseVisibility: 0.42,
    sunAngularScale: 0.0,
    sunCoreColor: '#fff6c8',
    sunHaloColor: '#ff8a1e',
    defaultElevation: 12,
    terrainType: 'plasma',
    terrainHeight: 0.85,
    terrainColorDay: [1.0, 0.46, 0.08],
    terrainColorNight: [0.88, 0.34, 0.05],
    groundColorDay: [0.92, 0.38, 0.05],
    groundColorNight: [0.76, 0.26, 0.03],
    horizonFogStrength: 0.65,
    cloudCoverage: 0.34,
    cloudSpeed: 0.075,
    cloudColorDay: [1.0, 0.76, 0.28],
    cloudColorDusk: [1.0, 0.56, 0.16],
    cloudColorNight: [0.95, 0.42, 0.10],
    cloudHeight: 0.90,
    hasProminences: true,
    particleColor: '#ffcf6b',
    particleOpacity: 0.65,
    particleSpeed: 2.6,
    particleSize: 2.8,
    moons: []
  }
};
