import { createEarthScooter } from './scene/EarthScooter';
import { createEarthScooterState,stepEarthScooter,canMountEarthScooter,findScooterDismount,type ScooterTerrain } from './scene/earthScooterPhysics';
import { EARTH_ITEMS, EARTH_INVENTORY_CAPACITY, readEarthInventory, saveEarthInventory, earthInventoryUsed, isEarthItemId, pickupEarthItem, useEarthItem, interactEarthStation, findEarthInteraction, type EarthActionResult, type EarthInteraction } from './scene/earthInventory';
import { createEarthCollectables } from './scene/EarthCollectables';
import { EARTH_STATIONS } from './scene/EarthStationModels';
import { readEarthGraphics, saveEarthGraphics, withEarthGraphicsPreset, getEarthRenderProfile, type EarthGraphicsSettings, type EarthRenderProfile } from './utils/earthGraphics';
import { createEarthAvatar, type EarthAvatarState } from './scene/EarthAvatar';
import { createEarthWeatherController, type EarthWeatherMode, type EarthWeatherPreset } from './scene/earthWeather';
import { isEarthRainSheltered } from './scene/EarthWeatherFX';
import { createCharacterCameraRig, sampleEarthCharacterCamera, cycleEarthView, earthViewHeading, updateCharacterHeading, type EarthViewMode } from './scene/earthCharacterCamera';
import { sampleMonumentalPose, sampleSystemPose, radialCameraStep, adaptiveFreeFlightSpeed, collisionSafeCameraStep, monumentalNearPlane, type MonumentalPose, type OrbitalShot, type MonumentalContext, type CameraObstacle } from './scene/monumentalCamera';
import { createCinematicHeroDetail } from './scene/cinematicHeroDetail';
import { cinematicLensProfile } from './shaders/cinematicLens';
import { CINEMA_SHOTS, firstCinemaShotIndex, nextCinemaShotIndex, manualCinemaShot, cinemaShotDuration, cinemaAspectValue, sampleCinemaPose, type CinemaShot, type CinemaShotStyle, type CinemaAspect } from './cinematography/cinematicDirector';
import { getCinematicQualityProfile, nextCinematicAdaptiveScale, type CinematicQuality } from './utils/cinematicQuality';
import { captureCinemaFrame, downloadCinemaFrame, type CinemaCaptureHeight } from './utils/cinematicCapture';
import { CinematicStudio } from './components/CinematicStudio';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import {
  CELESTIAL_DATA,
  MOON_DATA,
  CelestialBody,
  calculateEarthComparisonPct,
  formatJulianDate,
  shouldPlanetRotateAxially,
  CLOUD_DRIFT_RATIO,
  GAS_GIANT_BAND_DRIFT_RATIO,
  VENUS_CLOUD_SUPER_ROTATION,
  getPlanetOblateness,
  getPlanetaryNutationAmplitude,
  getAxialRate, getSiderealHours, astronomyDelta, orbitalDaysPerSecond, orbitalAngleStep, wrapAstronomyAngle, effectiveAxialStep, nextMoonLocalSpin, type AstronomyClockMode,
  isVisualSpinRetrograde,
  getPlanetCameraProfile,
  getBodySafeCameraRadius,
  clampCameraOutsideSphere
} from './utils/astronomy';
import { CosmicAudioEngine } from './audio/CosmicAudioEngine';
import { universeSyncState } from './audio/UniverseSyncBridge';
import {
  createDeepSpaceEnvironment,
  DeepSpaceEnvironmentHandle
} from './scene/DeepSpaceEnvironment';
import {
  attachSpacecraftAndMoons,
  SpacecraftPackHandle
} from './scene/SpacecraftModels';
import {
  CinematicColorGradingShader,
  SunShader,
  SunChromosphereShader,
  SunCoronaShader,
  SolarProminenceShader,
  EarthNightShader,
  OrbitTrailShader,
  OrbitBeamRibbonShader,
  AtmosphereShader,
  EarthAtmosphereShader,
  PlanetaryRingShader,
  PlanetaryRingShadowShader,
  BlackHoleAccretionShader,
  FILTER_PRESETS
} from './shaders/cinematicShaders';
import { ExplorationHUD } from './components/ExplorationHUD';
import { PhenomenaNavigator, PHENOMENON_NAMES } from './components/PhenomenaNavigator';
import type { PhenomenonKind } from './scene/environmentPhenomena';
import { findPhenomenonVantage } from './scene/phenomenaFocus';
import { qualityPixelRatio, nextAdaptiveScale, readRenderPreferences, saveRenderPreferences, QUALITY_POSTFX, type GraphicsQuality } from './utils/renderQuality';
import { TextureGen, loadRealPlanetTexture, createRockyPlanetTextures } from './textures/proceduralTextures';
import { PlanetIcon } from './components/PlanetIcon';
import { SpotifyPlayerModal } from './components/SpotifyPlayerModal';
import { FloatingLyricsOverlay } from './components/FloatingLyricsOverlay';
import { SurfaceTouchControls, type VehicleControl } from './components/SurfaceTouchControls';
import { createSurfaceWalker, getExplorationMode, stepSurfaceWalker, updateSurfaceLook, type SurfaceMovementInput, type SurfaceTraversalSample } from './scene/surfaceTraversal';
import { sampleEarthTerrain, EARTH_SPAWN_X, EARTH_SPAWN_Z, earthRiverCenter, earthRoadSample } from './scene/earthTerrain';
import { EARTH_PANORAMA_VIEW, createEarthExpeditionWalker, EXPEDITION_GOALS, createExpeditionState, visitExpeditionGoal, nextExpeditionGoal, expeditionVisitedCount, expeditionCompleteMask, expeditionBearing, expeditionBiome, readExpeditionState, saveExpeditionState, stepEarthExpeditionFrame } from './scene/surfaceExpedition';
import { ExpeditionHUD, type ExpeditionWeatherMode } from './components/ExpeditionHUD';
import { CATACLYSM_PHASES, CATACLYSM_IMPACT_TIME, CATACLYSM_TOTAL, advanceCataclysm, cataclysmFrameAt, cataclysmCameraPose, ease, impactFlash, planetBlastScale } from './scene/cosmicCataclysm';
import { createCosmicExplosionFX } from './scene/cosmicExplosionFX';
import { CosmicEventHUD } from './components/CosmicEventHUD';
import { orbitalFocusBlend, orbitalFocusTolerance } from './scene/orbitalFocus';
import {
  LightingStudioPanel,
  STELLAR_COLOR_PRESETS,
  AMBIENT_PRESETS
} from './components/LightingStudioPanel';
import {
  createRealSurfaceHorizon,
  RealSurfaceHorizonHandle,
  getWorldGravityG,
  getFootstepSurfaceKind
} from './scene/RealSurfaceHorizon';
import {
  SURFACE_PROFILES,
  SURFACE_WORLD_ORDER
} from './scene/surfaceProfiles';

type CameraMode = 'ORBITAL' | 'FREE' | 'CHASE' | 'SURFACE' | 'TOP' | 'SIDE' | 'ECLIPSE' | 'POLE' | 'RINGS' | 'DRONE' | 'SYSTEM' | 'TOUR' | 'CINEMATIC' | 'CUTSCENE';
type CinematicShotStyle = CinemaShotStyle;
type CinemaGradePreset = 'IMAX' | 'NOIR' | 'GOLDEN' | 'SCIFI';
type CinemaPace = 'slow' | 'normal' | 'dynamic';
type PhotoAspectRatio = '16:9' | '2.39:1' | '1:1' | '9:16';
type LeftTab = 'SYSTEM' | 'LIGHTING' | 'FILTERS';
type PlanetPOV = 'DEFAULT' | 'LOW_ORBIT' | 'SURFACE_SKY' | 'LOOK_AT_SUN';
type PovTransitionSpeed = 'fast' | 'smooth' | 'cinematic';

type CataclysmObjectState = { object: THREE.Object3D; position: THREE.Vector3; scale: THREE.Vector3; quaternion: THREE.Quaternion; visible: boolean; worldDistance: number };
type CataclysmSnapshot = {
  objects: Map<THREE.Object3D, CataclysmObjectState>;
  bodies: Map<string, CataclysmObjectState>;
  cameraPosition: THREE.Vector3; cameraQuaternion: THREE.Quaternion; cameraUp: THREE.Vector3;
  cameraFov: number; cameraNear: number; cameraFar: number;
  controlsTarget: THREE.Vector3; controlsEnabled: boolean; controlsPan: boolean;
  cameraOffset: THREE.Vector3; cameraMode: CameraMode; wasAnamorphic: boolean; wasPhoto: boolean;
  cameraTransition: boolean; transitionOffset: THREE.Vector3;
  sunTint?: THREE.Vector3; sunFlare?: number; sunTurbulence?: number; sunLight?: number;
  bloom?: number; grading: Record<string, number | THREE.Vector3>;
};

const PLANET_POV_ORDER: PlanetPOV[] = ['DEFAULT', 'LOW_ORBIT', 'SURFACE_SKY', 'LOOK_AT_SUN'];

const PLANET_POV_META: Record<PlanetPOV, { label: string; desc: string; icon: string }> = {
  DEFAULT: { label: 'Órbita 3D', desc: 'Visão panorâmica livre do astro', icon: '🔄' },
  LOW_ORBIT: { label: 'Órbita Baixa', desc: 'Voo rasante sobre a atmosfera e horizonte', icon: '🚀' },
  SURFACE_SKY: { label: 'Céu da Superfície', desc: 'Perspectiva estelar a partir da crosta', icon: '🪐' },
  LOOK_AT_SUN: { label: 'Visão do Sol', desc: 'Escala aparente solar deste ponto orbital', icon: '☀️' }
};

const POV_SPEED_CONFIG: Record<PovTransitionSpeed, { label: string; dampRate: number; durationMs: number; autoMs: number }> = {
  fast: { label: 'Ráp.', dampRate: 7.5, durationMs: 650, autoMs: 3200 },
  smooth: { label: 'Suave', dampRate: 3.2, durationMs: 1300, autoMs: 4800 },
  cinematic: { label: 'Cinema', dampRate: 1.45, durationMs: 2400, autoMs: 6600 }
};

interface PlanetRuntime {
  mesh: THREE.Mesh | THREE.Group;
  spinMesh?: THREE.Mesh;
  tiltGroup?: THREE.Group;
  pivot?: THREE.Group;
  data: CelestialBody;
  orbitAngle: number;
  currentSpinFactor?: number;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // UI State
  const [selectedBody, setSelectedBody] = useState<CelestialBody>(CELESTIAL_DATA[3]); // Terra default for immediate inspection
  const [uiVisible, setUiVisible] = useState<boolean>(true);
  const [isIdleHidden, setIsIdleHidden] = useState<boolean>(false);
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(false);
  const [infoPanelExpanded, setInfoPanelExpanded] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('ORBITAL');
  const [isAudioEnabled, setIsAudioEnabled] = useState<boolean>(false);
  const [isMusicModalOpen, setIsMusicModalOpen] = useState<boolean>(false);
  const [surfaceTimeMode, setSurfaceTimeMode] = useState<'day' | 'dusk' | 'night' | 'auto'>('dusk');
  const [surfaceGazeUp, setSurfaceGazeUp] = useState<boolean>(false);
  const [musicInitialTab, setMusicInitialTab] = useState<'queue' | 'lyrics'>('queue');
  const [showLyrics, setShowLyrics] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.7);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [pausedAxialPlanets, setPausedAxialPlanets] = useState<string[]>([]);
  const [axialSpinSpeed, setAxialSpinSpeed] = useState<number>(1.0);
  const [showAxisGuides, setShowAxisGuides] = useState<boolean>(false);
  const [simulationSpeed, setSimulationSpeed] = useState<number>(1.0);
  const [speedSliderVal, setSpeedSliderVal] = useState<number>(20);
  const [simulationDirection, setSimulationDirection] = useState<1|-1>(1);
  const [astronomyClockMode,setAstronomyClockMode]=useState<AstronomyClockMode>('DISPLAY');
  const [nebulaBrightness, setNebulaBrightness] = useState<number>(1.0);
  const [trailLength, setTrailLength] = useState<number>(1.35);
  const [activeFilter, setActiveFilter] = useState<string>('default');
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isAnamorphic, setIsAnamorphic] = useState<boolean>(false);

  // Dedicated Lighting Tab / Studio State
  const [activeTab, setActiveTab] = useState<LeftTab>('SYSTEM');
  const [sunIntensity, setSunIntensity] = useState<number>(3.1);
  const [sunColorPreset, setSunColorPreset] = useState<string>('yellow');
  const [sunDistance, setSunDistance] = useState<number>(25000);
  const [sunDecay, setSunDecay] = useState<number>(0.0);
  const [ambientIntensity, setAmbientIntensity] = useState<number>(0.10);
  const [ambientColorPreset, setAmbientColorPreset] = useState<string>('space');
  const [rimIntensity, setRimIntensity] = useState<number>(0.06);
  const [hemiIntensity, setHemiIntensity] = useState<number>(0.06);
  const [coronaGlow, setCoronaGlow] = useState<number>(1.0);
  const [toneMappingExp, setToneMappingExp] = useState<number>(1.0);

  // Photo Mode State
  const [isPhotoMode, setIsPhotoMode] = useState<boolean>(false);
  const [photoFov, setPhotoFov] = useState<number>(48);
  const [photoRoll, setPhotoRoll] = useState<number>(0);
  const [photoGrid, setPhotoGrid] = useState<boolean>(true);
  const [photoCrosshair, setPhotoCrosshair] = useState<boolean>(true);
  const [photoAspect, setPhotoAspect] = useState<PhotoAspectRatio>('16:9');
  const [photoWatermark, setPhotoWatermark] = useState<boolean>(true);
  const [photoFlash, setPhotoFlash] = useState<boolean>(false);
  const [lastCapturedPhoto, setLastCapturedPhoto] = useState<{ url: string; title: string } | null>(null);

  // Cinematic Mode State
  const [cinematicShotStyle, setCinematicShotStyle] = useState<CinematicShotStyle>('AUTO');
  const [cinemaShot, setCinemaShot] = useState<CinemaShot>(CINEMA_SHOTS[0]);
  const [cinemaIndex, setCinemaIndex] = useState(0);
  const [cinemaQuality, setCinemaQuality] = useState<CinematicQuality>('STUDIO');
  const [cinemaAspect, setCinemaAspect] = useState<CinemaAspect>('2.39:1');
  const [cinemaClean,setCinemaClean]=useState(false);
  const [cinemaCaptureBusy,setCinemaCaptureBusy]=useState(false);
  const [cinemaCaptureStatus,setCinemaCaptureStatus]=useState('');
  const cinemaTelemetryRef=useRef<HTMLSpanElement|null>(null);
  const cinemaBloomBufferScaleRef=useRef(1);
  const [cinemaGrade, setCinemaGrade] = useState<CinemaGradePreset>('IMAX');
  const [cinemaPace, setCinemaPace] = useState<CinemaPace>('normal');
  const [cinemaAutoPaused, setCinemaAutoPaused] = useState<boolean>(false);
  const [cinemaCutFlash, setCinemaCutFlash] = useState<boolean>(false);
  const [cinemaTitleVisible, setCinemaTitleVisible] = useState<boolean>(false);
  const [cinemaTitleKey, setCinemaTitleKey] = useState<number>(0);
  const cinemaProgressBarRef = useRef<HTMLDivElement | null>(null);
  const cinemaTitleTimerRef = useRef<number | null>(null);

  // Untethered Free Camera Speed & Telemetry
  const [freeFlySpeedUi, setFreeFlySpeedUi] = useState<number>(7.0);
  const freeCoordsRef = useRef<HTMLSpanElement | null>(null);

  // Enhanced Camera Mode Controls (Chase, Surface, Eclipse, Pole, Drone, System, Tour)
  const [chaseDistance, setChaseDistance] = useState<'close' | 'medium' | 'wide'>('medium');
  const [chaseSide, setChaseSide] = useState<1 | -1>(1);
  const [surfacePanPaused, setSurfacePanPaused] = useState<boolean>(false);
  const [earthViewMode,setEarthViewMode]=useState<EarthViewMode>('FIRST_PERSON');
  const earthViewModeRef=useRef<EarthViewMode>('FIRST_PERSON');
  const characterCameraRigRef=useRef(createCharacterCameraRig());
  const characterHeadingRef=useRef(0);
  const [earthWeatherMode,setEarthWeatherMode]=useState<ExpeditionWeatherMode>('auto');
  const [earthGraphics,setEarthGraphics]=useState<EarthGraphicsSettings>(readEarthGraphics);
  const earthGraphicsRef=useRef(earthGraphics);
  const [earthActiveWeather,setEarthActiveWeather]=useState('Céu limpo');
  const activeWeatherLabelRef=useRef('Céu limpo');
  const earthWeatherControllerRef=useRef<ReturnType<typeof createEarthWeatherController>|null>(null);
  if(!earthWeatherControllerRef.current)earthWeatherControllerRef.current=createEarthWeatherController('auto');

  const [tourPaused, setTourPaused] = useState<boolean>(false);
  const [eclipseOffset, setEclipseOffset] = useState<-1 | 0 | 1>(0);
  const [poleHemisphere, setPoleHemisphere] = useState<'north' | 'south'>('north');
  const [dronePace, setDronePace] = useState<'slow' | 'normal' | 'agile'>('normal');
  const [systemAngle, setSystemAngle] = useState<'tilted' | 'flat'>('tilted');
  const [showPlanetFact, setShowPlanetFact] = useState<boolean>(false);
  const chaseDistanceRef = useRef<'close' | 'medium' | 'wide'>('medium');
  const chaseSideRef = useRef<1 | -1>(1);
  const surfacePanPausedRef = useRef<boolean>(false);
  const surfaceAzimuthRef = useRef<number>(0);
  const surfaceTimeModeRef = useRef<'day' | 'dusk' | 'night' | 'auto'>('dusk');
  const realSurfaceRef = useRef<RealSurfaceHorizonHandle | null>(null);
  const surfaceYawRef = useRef<number>(0);
  const surfacePitchRef = useRef<number>(0.18);
  const surfaceFovRef = useRef<number>(74);
  const surfaceLonOffsetRef = useRef<number>(0);
  const surfaceWalkRef = useRef(createSurfaceWalker());
  const readSurfaceSetting = (key: string, fallback: number, lo: number, hi: number) => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === null) return fallback;
      const value = Number(saved);
      return Number.isFinite(value) ? Math.max(lo, Math.min(hi,value)) : fallback;
    } catch { return fallback; }
  };
  const [surfaceSensitivity,setSurfaceSensitivity] = useState(()=>readSurfaceSetting('spacetest.surface.sensitivity',1,.5,2));
  const [surfaceMotion,setSurfaceMotion] = useState(()=>readSurfaceSetting('spacetest.surface.motion',.65,0,1));
  const surfaceSensitivityRef=useRef(surfaceSensitivity);
  const surfaceMotionRef=useRef(surfaceMotion);
  const nonEarthSurfaceTimeRef=useRef<'day'|'dusk'|'night'|'auto'>('dusk');
  const [earthOrbitOverlay,setEarthOrbitOverlay]=useState(false);
  const earthOrbitOverlayRef=useRef(false);
  const [expedition,setExpedition]=useState(readExpeditionState);
  const expeditionRef=useRef(expedition);
  const [earthInventory,setEarthInventory]=useState(readEarthInventory);
  const earthInventoryRef=useRef(earthInventory);
  const [earthInventoryOpen,setEarthInventoryOpen]=useState(false);
  const earthInventoryOpenRef=useRef(false);
  const [earthInventorySelected,setEarthInventorySelected]=useState<string>('water');
  const earthInventorySelectedRef=useRef('water');
  const selectEarthInventoryItem=useCallback((id:string)=>{earthInventorySelectedRef.current=id;setEarthInventorySelected(id);},[]);
  type EarthGameInteraction=EarthInteraction|{kind:'scooter';id:'scooter';label:string;detail:string;enabled:boolean;distance:number};
  const [earthInteraction,setEarthInteraction]=useState<EarthGameInteraction|null>(null);
  const earthInteractionRef=useRef<EarthGameInteraction|null>(null);
  const scooterRef=useRef(createEarthScooterState());
  const scooterBrakeRef=useRef(false);
  const scooterControlsRef=useRef<Record<VehicleControl,boolean>>({throttle:false,reverse:false,left:false,right:false,brake:false});
  const clearScooterControls=useCallback(()=>{scooterBrakeRef.current=false;scooterControlsRef.current={throttle:false,reverse:false,left:false,right:false,brake:false};},[]);
  const handleScooterControl=useCallback((control:VehicleControl,pressed:boolean)=>{scooterControlsRef.current[control]=pressed;},[]);
  const [earthRiding,setEarthRiding]=useState(false);
  useEffect(()=>{if(!earthRiding)clearScooterControls();},[earthRiding,clearScooterControls]);
  const [earthNotice,setEarthNotice]=useState('');
  const earthNoticeTimer=useRef<number|null>(null);
  const surfaceWetnessTextRef=useRef<HTMLSpanElement|null>(null);

  const [surfaceBiome,setSurfaceBiome]=useState('Pradaria alpina');
  const surfaceBiomeRef=useRef('Pradaria alpina');
  const surfaceSampleRef=useRef(sampleEarthTerrain(EARTH_SPAWN_X,EARTH_SPAWN_Z));
  const lastSurfaceSampleRef=useRef({x:Infinity,z:Infinity});
  const expeditionBearingRef=useRef({distance:0,bearing:0,relative:0});
  const surfaceMovementRef=useRef<SurfaceMovementInput>({forward:0,strafe:0,yaw:0,sprinting:false,crouching:false,vertical:0,gravityG:1,mode:'walk'});
  const surfaceWaypointDistanceRef=useRef<HTMLSpanElement|null>(null);
  const surfaceWaypointBearingRef=useRef<HTMLSpanElement|null>(null);
  const surfaceWaypointProgressRef=useRef<HTMLSpanElement|null>(null);
  const surfaceWaterTextRef=useRef<HTMLSpanElement|null>(null);
  const surfaceStaminaTextRef=useRef<HTMLSpanElement|null>(null);
  const surfaceStanceTextRef=useRef<HTMLSpanElement|null>(null);
  const earthOverlayWasActiveRef=useRef(false);

  const surfaceCrouchRef = useRef(false);
  const [surfaceCrouchActive, setSurfaceCrouchActive] = useState(false);
  const [surfacePointerLocked, setSurfacePointerLocked] = useState(false);
  const surfaceLockReleasedAtRef=useRef(-Infinity);
  const surfaceJumpQueuedRef = useRef(false);
  const surfaceGroundAtRef = useRef((x: number, z: number) => realSurfaceRef.current?.getGroundHeight(x, z) ?? 0);
  const surfaceCollisionRef = useRef((x: number, z: number) => realSurfaceRef.current?.isBlocked(x, z) ?? false);
  const surfaceWaterAtRef=useRef((x:number,z:number)=>realSurfaceRef.current?.getWaterDepth?.(x,z)??0);
  const surfaceTraversalSampleRef=useRef((x:number,z:number,out:SurfaceTraversalSample)=>{
    const handle=realSurfaceRef.current;
    if(handle?.getTraversalSample)handle.getTraversalSample(x,z,out);
    else{out.height=handle?.getGroundHeight(x,z)??0;out.waterDepth=handle?.getWaterDepth?.(x,z)??0;}
  });
  const surfaceDragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const surfacePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const surfacePinchDistRef = useRef<number | null>(null);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints ?? 0) > 0
    );
  });
  const [touchSprintActive, setTouchSprintActive] = useState<boolean>(false);
  const touchMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchSprintRef = useRef<boolean>(false);
  const surfacePhaseTextRef = useRef<HTMLSpanElement | null>(null);
  const surfaceElevTextRef = useRef<HTMLSpanElement | null>(null);
  const surfaceCompassRef = useRef<HTMLSpanElement | null>(null);
  const surfaceWalkerStatsRef = useRef<HTMLSpanElement | null>(null);
  const surfaceNearestPlanetRef = useRef<HTMLSpanElement | null>(null);
  const surfaceBaseDistRef = useRef<HTMLSpanElement | null>(null);
  const surfaceLastUiUpdateRef = useRef<number>(0);
  const hiddenSurfaceMeshesRef = useRef<THREE.Object3D[]>([]);
  const hiddenSurfaceBodyIdRef = useRef<string | null>(null);
  const tourPausedRef = useRef<boolean>(false);
  const tourProgressBarRef = useRef<HTMLDivElement | null>(null);
  const eclipseOffsetRef = useRef<-1 | 0 | 1>(0);
  const poleHemisphereRef = useRef<'north' | 'south'>('north');
  const dronePaceRef = useRef<'slow' | 'normal' | 'agile'>('normal');
  const systemAngleRef = useRef<'tilted' | 'flat'>('tilted');
  const camTransitionActiveRef = useRef<boolean>(false);
  const camTransitionOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // Layers Visibility
  const [showOrbits, setShowOrbits] = useState<boolean>(true);
  const [showBelts, setShowBelts] = useState<boolean>(true);
  const [showNebula, setShowNebula] = useState<boolean>(true);
  const [showStars, setShowStars] = useState<boolean>(true);
  const [showPhenomena, setShowPhenomena] = useState(true);
  const [selectedPhenomenon, setSelectedPhenomenon] = useState<PhenomenonKind | null>(null);

  // Image Adjustment & Advanced Graphics Options
  const [initialRenderPrefs] = useState(readRenderPreferences);
  const initialPostFX = QUALITY_POSTFX[initialRenderPrefs.quality];
  const [brightness, setBrightness] = useState<number>(0.0);
  const [contrast, setContrast] = useState<number>(1.08);
  const [exposure, setExposure] = useState<number>(0.96);
  const [saturation, setSaturation] = useState<number>(1.12);
  const [anamorphicStreak, setAnamorphicStreak] = useState<number>(initialPostFX.streak);
  const [chromaBase, setChromaBase] = useState<number>(initialPostFX.chroma);
  const [vignetteVal, setVignetteVal] = useState<number>(0.72);
  const [bloom, setBloom] = useState<number>(initialPostFX.bloom);
  const [bloomRadius, setBloomRadius] = useState<number>(initialPostFX.radius);
  const [bloomThreshold, setBloomThreshold] = useState<number>(initialPostFX.threshold);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(initialRenderPrefs.quality);
  const [adaptiveResolution, setAdaptiveResolution] = useState(initialRenderPrefs.adaptive);
  const graphicsQualityRef = useRef<GraphicsQuality>(initialRenderPrefs.quality);
  const adaptiveResolutionRef = useRef(initialRenderPrefs.adaptive);
  useEffect(() => saveRenderPreferences({quality: graphicsQuality, adaptive: adaptiveResolution}), [graphicsQuality, adaptiveResolution]);
  const applyResolutionRef = useRef<(() => void) | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const [showLensFlare, setShowLensFlare] = useState<boolean>(true);
  const [showZodiacal, setShowZodiacal] = useState<boolean>(true);
  const [showComets, setShowComets] = useState<boolean>(true);
  const [showSpacecraft, setShowSpacecraft] = useState<boolean>(true);
  const surfaceLayerPreferencesRef=useRef({orbits:showOrbits,belts:showBelts,spacecraft:showSpacecraft});
  useEffect(()=>{surfaceLayerPreferencesRef.current={orbits:showOrbits,belts:showBelts,spacecraft:showSpacecraft};},[showOrbits,showBelts,showSpacecraft]);

  // Cutscene state
  const [cutsceneActive, setCutsceneActive] = useState<boolean>(false);
  const [cutsceneText, setCutsceneText] = useState<string>('');
  const [cutsceneFinished, setCutsceneFinished] = useState<boolean>(false);
  const [cutscenePhase, setCutscenePhase] = useState(0);
  const [cutsceneProgress, setCutsceneProgress] = useState(0);

  // Earth Immensity & Scale Perspectives
  const [earthPerspective, setEarthPerspective] = useState<'DEFAULT' | 'STRATOSPHERE' | 'EARTHRISE' | 'PALE_BLUE_DOT'>('DEFAULT');
  const [planetPOV, setPlanetPOV] = useState<PlanetPOV>('DEFAULT');
  const [povSpeed, setPovSpeed] = useState<PovTransitionSpeed>('smooth');
  const [povTransitioning, setPovTransitioning] = useState<boolean>(false);
  const [povTransitionKey, setPovTransitionKey] = useState<number>(0);
  const [isPovAutoCycle, setIsPovAutoCycle] = useState<boolean>(false);
  const [isScaleExplorationOpen, setIsScaleExplorationOpen] = useState<boolean>(true);
  const earthPerspectiveRef = useRef<'DEFAULT' | 'STRATOSPHERE' | 'EARTHRISE' | 'PALE_BLUE_DOT'>('DEFAULT');
  const planetPOVRef = useRef<PlanetPOV>('DEFAULT');
  const povSpeedRef = useRef<PovTransitionSpeed>('smooth');
  const povTransitionTimerRef = useRef<number | null>(null);
  const moonPivotRef = useRef<THREE.Group | null>(null);
  const moonMeshRef = useRef<THREE.Mesh | null>(null);
  const issPivotRef = useRef<THREE.Group | null>(null);

  // Direct DOM references for high-frequency telemetry (no laggy 60Hz re-renders)
  const julianDateRef = useRef<HTMLSpanElement | null>(null);

  // Mutable engine references
  const audioRef = useRef<CosmicAudioEngine | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);
  const gradingPassRef = useRef<ShaderPass | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sunLightRef = useRef<THREE.PointLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const sunUniformsRef = useRef<{
    time: { value: number };
    uSolarShear: { value: number };
    sunTint: { value: THREE.Vector3 };
    uCoreColor: { value: THREE.Vector3 };
    uRimColor: { value: THREE.Vector3 };
    uGranuleScale: { value: number };
    uTurbulenceSpeed: { value: number };
    uSpotCoverage: { value: number };
    uFlareActivity: { value: number };
    uAudioBoost: { value: number };
  } | null>(null);
  const sunMeshRef = useRef<THREE.Mesh | null>(null);
  const coronaMeshRef = useRef<THREE.Mesh | null>(null);
  const outerCoronaMeshRef = useRef<THREE.Mesh | null>(null);
  const sunChromosphereMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const sunHaloSpriteRef = useRef<THREE.Sprite | null>(null);
  const sunProminencesRef = useRef<THREE.Group | null>(null);
  const sunProminenceMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const sunPresetScaleRef = useRef<number>(1.0);
  const sunProminenceOpacityRef = useRef<number>(0.48);

  const planetsMapRef = useRef<Map<string, PlanetRuntime>>(new Map());
  const orbitLinesMapRef = useRef<Map<string, THREE.LineLoop>>(new Map());
  const orbitBeamsMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const nebulaMaterialsRef = useRef<THREE.SpriteMaterial[]>([]);
  const asteroidBeltRef = useRef<THREE.Points | null>(null);
  const asteroidRocksRef = useRef<THREE.InstancedMesh | null>(null);
  const kuiperBeltRef = useRef<THREE.Points | null>(null);
  const nebulaGroupRef = useRef<THREE.Group | null>(null);
  const starFieldRef = useRef<THREE.Points | null>(null);
  const deepSpaceEnvRef = useRef<DeepSpaceEnvironmentHandle | null>(null);
  const spacecraftPackRef = useRef<SpacecraftPackHandle | null>(null);

  // Supernova & Black Hole Singularity specific meshes
  const cosmicFxRef = useRef<ReturnType<typeof createCosmicExplosionFX> | null>(null);
  const cutsceneSnapshotRef = useRef<CataclysmSnapshot | null>(null);
  const rogueColliderRef = useRef<THREE.Mesh | null>(null);
  const blackHoleGroupRef = useRef<THREE.Group | null>(null);
  const accretionMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const lastChimeIdxRef = useRef<number>(0);

  // Camera and animation states
  const cameraTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const cameraOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 60, 160));
  const simTimeRef = useRef<number>(0);
  const simulatedDaysRef=useRef(0);
  const astronomyClockModeRef=useRef<AstronomyClockMode>('DISPLAY');
  const isPausedRef = useRef<boolean>(false);
  const pausedAxialPlanetsRef = useRef<Set<string>>(new Set());
  const axialSpinSpeedRef = useRef<number>(1.0);
  const currentAxialSpeedRef = useRef<number>(1.0);
  const showAxisGuidesRef = useRef<boolean>(false);
  const axisGuideRef = useRef<{
    group: THREE.Group;
    arcGroup: THREE.Group;
    lineMat: THREE.LineBasicMaterial;
    accentMat: THREE.MeshBasicMaterial;
    attachedBodyId: string;
  } | null>(null);
  const sunSpinFactorRef = useRef<number>(1.0);
  const simSpeedRef = useRef<number>(1.0);
  const sunIntensityRef = useRef<number>(3.1);
  const ambientIntensityRef = useRef<number>(0.10);
  const rimIntensityRef = useRef<number>(0.06);
  const coronaGlowRef = useRef<number>(1.0);
  const bloomBaseRef = useRef<number>(0.46);
  const exposureBaseRef = useRef<number>(0.96);
  const cinematicAutoDimRef = useRef<number>(1.0);
  const chromaBaseRef = useRef<number>(0.0004);
  const anamorphicStreakRef = useRef<number>(0.14);
  const sunColorHexRef = useRef<number>(0xffaa33);
  const cameraRollRef = useRef<number>(0);
  const selectedBodyIdRef = useRef<string>(CELESTIAL_DATA[3].id);
  const cameraModeRef = useRef<CameraMode>('ORBITAL');
  const isPhotoModeRef = useRef<boolean>(false);
  const uiVisibleRef = useRef<boolean>(true);
  const isMusicModalOpenRef = useRef<boolean>(false);
  const isIdleHiddenRef = useRef<boolean>(false);
  const idleTimerRef = useRef<number | null>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const photoRollRef = useRef<number>(0);
  const cinematicStyleRef = useRef<CinematicShotStyle>('AUTO');
  const cinemaGradeRef = useRef<CinemaGradePreset>('IMAX');
  const cinemaPaceRef = useRef<CinemaPace>('normal');
  const cinemaAutoPausedRef = useRef<boolean>(false);
  const cinematicTimerRef = useRef<number>(0);
  const cinematicSubShotRef = useRef<number>(0);
  const activeCinemaShotRef=useRef<CinemaShot>(CINEMA_SHOTS[0]);
  const cinemaQualityRef=useRef<CinematicQuality>('STUDIO');
  const cinemaAspectRef=useRef<CinemaAspect>('2.39:1');
  const cinemaSoftwareRef=useRef(false);
  const cinemaPendingRef=useRef<{shot:CinemaShot;index:number;remaining:number}|null>(null);
  const cinemaReturnRef=useRef<{
    mode:CameraMode;selectedId:string;position:THREE.Vector3;quaternion:THREE.Quaternion;up:THREE.Vector3;
    target:THREE.Vector3;center:THREE.Vector3|null;fov:number;near:number;far:number;anamorphic:boolean;photo:boolean;
    grading:{[key:string]:number|THREE.Vector3};controlsEnabled:boolean;controlsPan:boolean;
    pov:typeof planetPOVRef.current;earthPov:typeof earthPerspectiveRef.current;
    walker:typeof surfaceWalkRef.current;surfaceYaw:number;surfacePitch:number;surfaceAzimuth:number;surfaceLon:number;
    surfaceTime:typeof surfaceTimeModeRef.current;surfaceFov:number;
  }|null>(null);
  const tourTimerRef = useRef<number>(0);
  const tourIndexRef = useRef<number>(3);

  // Free Fly State (100% untethered from any planet, inertial velocity damping)
  const scaleTelemetryRef=useRef<HTMLSpanElement|null>(null);
  const freeFlyRef = useRef({
    position: new THREE.Vector3(0, 260, 850),
    velocity: new THREE.Vector3(0, 0, 0),
    pitch: -0.22,
    yaw: 0,
    speed: 7.0,
    keys: {} as Record<string, boolean>
  });

  // Cutscene Runtime State
  const cutsceneRef = useRef({
    active: false,
    elapsed: 0,
    lastPhase: -1,
    lastProgressUpdate: -1
  });

  // Initialize Audio Engine once
  if (!audioRef.current) {
    audioRef.current = new CosmicAudioEngine(0.7);
  }

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    pausedAxialPlanetsRef.current = new Set(pausedAxialPlanets);
  }, [pausedAxialPlanets]);

  useEffect(() => {
    axialSpinSpeedRef.current = axialSpinSpeed;
  }, [axialSpinSpeed]);

  useEffect(() => {
    showAxisGuidesRef.current = showAxisGuides;
  }, [showAxisGuides]);

  useEffect(() => {
    simSpeedRef.current = simulationSpeed;
  }, [simulationSpeed]);

  useEffect(() => { sunIntensityRef.current = sunIntensity; }, [sunIntensity]);
  useEffect(() => { ambientIntensityRef.current = ambientIntensity; }, [ambientIntensity]);
  useEffect(() => { rimIntensityRef.current = rimIntensity; }, [rimIntensity]);
  useEffect(() => { coronaGlowRef.current = coronaGlow; }, [coronaGlow]);
  useEffect(() => { bloomBaseRef.current = bloom; }, [bloom]);
  useEffect(() => { exposureBaseRef.current = exposure; }, [exposure]);
  useEffect(() => { chromaBaseRef.current = chromaBase; }, [chromaBase]);
  useEffect(() => { anamorphicStreakRef.current = anamorphicStreak; }, [anamorphicStreak]);
  useEffect(() => { povSpeedRef.current = povSpeed; }, [povSpeed]);
  useEffect(() => {
    return () => {
      if (povTransitionTimerRef.current !== null) {
        window.clearTimeout(povTransitionTimerRef.current);
      }
    };
  }, []);
  useEffect(() => {
    const preset = STELLAR_COLOR_PRESETS.find(p => p.id === sunColorPreset);
    if (preset) sunColorHexRef.current = preset.coronaColor;
  }, [sunColorPreset]);

  const handleToggleAxialRotation = (bodyId?: string) => {
    const id = bodyId || selectedBody.id;
    setPausedAxialPlanets(prev => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter(x => x !== id) : [...prev, id];
      pausedAxialPlanetsRef.current = new Set(next);
      return next;
    });
    audioRef.current?.playHoloClick();
  };

  const trailLengthRef = useRef<number>(1.35);
  useEffect(() => {
    trailLengthRef.current = trailLength;
  }, [trailLength]);

  useEffect(() => {
    selectedBodyIdRef.current = selectedBody.id;
  }, [selectedBody.id]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    isPhotoModeRef.current = isPhotoMode;
  }, [isPhotoMode]);

  useEffect(() => {
    uiVisibleRef.current = uiVisible;
  }, [uiVisible]);

  useEffect(() => {
    isMusicModalOpenRef.current = isMusicModalOpen;
  }, [isMusicModalOpen]);

  useEffect(() => {
    surfaceTimeModeRef.current = surfaceTimeMode;
  }, [surfaceTimeMode]);

  useEffect(() => {
    isIdleHiddenRef.current = isIdleHidden;
  }, [isIdleHidden]);

  // Auto-hide UI after 10s of inactivity; restore immediately on activity
  const scheduleIdleHide = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (
      !uiVisibleRef.current ||
      isMusicModalOpenRef.current ||
      isPhotoModeRef.current ||
      cutsceneRef.current.active
    ) {
      return;
    }
    idleTimerRef.current = window.setTimeout(() => {
      if (
        uiVisibleRef.current &&
        !isMusicModalOpenRef.current &&
        !isPhotoModeRef.current &&
        !cutsceneRef.current.active
      ) {
        isIdleHiddenRef.current = true;
        setIsIdleHidden(true);
      }
    }, 10000);
  }, []);

  const handleUserActivity = useCallback(() => {
    if (isIdleHiddenRef.current) {
      isIdleHiddenRef.current = false;
      setIsIdleHidden(false);
    }
    scheduleIdleHide();
  }, [scheduleIdleHide]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const last = lastPointerPosRef.current;
      if (last && Math.abs(e.clientX - last.x) <= 1 && Math.abs(e.clientY - last.y) <= 1) {
        return;
      }
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
      handleUserActivity();
    };
    const onImmediateActivity = () => handleUserActivity();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onImmediateActivity, { passive: true });
    window.addEventListener('touchstart', onImmediateActivity, { passive: true });
    window.addEventListener('wheel', onImmediateActivity, { passive: true });
    window.addEventListener('keydown', onImmediateActivity, { passive: true });

    scheduleIdleHide();

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onImmediateActivity);
      window.removeEventListener('touchstart', onImmediateActivity);
      window.removeEventListener('wheel', onImmediateActivity);
      window.removeEventListener('keydown', onImmediateActivity);
    };
  }, [handleUserActivity, scheduleIdleHide]);

  // Keep UI visible while modals, photo mode, or cutscenes are active; restart timer when they close
  useEffect(() => {
    if (!uiVisible || isMusicModalOpen || isPhotoMode || cutsceneActive) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      if (isIdleHiddenRef.current) {
        isIdleHiddenRef.current = false;
        setIsIdleHidden(false);
      }
    } else {
      scheduleIdleHide();
    }
  }, [uiVisible, isMusicModalOpen, isPhotoMode, cutsceneActive, scheduleIdleHide]);

  const changeSurfaceSensitivity=useCallback((value:number)=>{
    const next=THREE.MathUtils.clamp(value,.5,2);
    surfaceSensitivityRef.current=next;setSurfaceSensitivity(next);
    try{window.localStorage.setItem('spacetest.surface.sensitivity',String(next));}catch{/* settings remain in session */}
  },[]);
  const changeSurfaceMotion=useCallback((value:number)=>{
    const next=THREE.MathUtils.clamp(value,0,1);
    surfaceMotionRef.current=next;setSurfaceMotion(next);
    try{window.localStorage.setItem('spacetest.surface.motion',String(next));}catch{/* settings remain in session */}
  },[]);
  const advanceExpedition=useCallback(()=>{
    const next=nextExpeditionGoal(expeditionRef.current);
    expeditionRef.current=next;setExpedition(next);saveExpeditionState(next);
  },[]);
  const recenterEarthPanorama=useCallback(()=>{
    surfaceAzimuthRef.current=0;
    surfaceYawRef.current=EARTH_PANORAMA_VIEW.yaw;
    surfacePitchRef.current=EARTH_PANORAMA_VIEW.pitch;
    surfaceFovRef.current=EARTH_PANORAMA_VIEW.fov;
    characterHeadingRef.current=EARTH_PANORAMA_VIEW.yaw;
    characterCameraRigRef.current=createCharacterCameraRig();
    setSurfaceGazeUp(false);
  },[]);
  const changeEarthView=useCallback((mode:EarthViewMode)=>{
    if(selectedBodyIdRef.current!=='earth'||cameraModeRef.current!=='SURFACE')return;
    const previous=earthViewModeRef.current;
    if(previous===mode)return;
    if(previous==='FIRST_PERSON'){
      characterHeadingRef.current=surfaceYawRef.current+surfaceAzimuthRef.current;
      characterCameraRigRef.current=createCharacterCameraRig();
    }else if(mode==='FIRST_PERSON'){
      // Look in the same direction the walker faces on return to eye view.
      surfaceYawRef.current=characterHeadingRef.current-surfaceAzimuthRef.current;
      characterCameraRigRef.current=createCharacterCameraRig();
    }
    earthViewModeRef.current=mode;setEarthViewMode(mode);
    setSurfaceGazeUp(false);
    audioRef.current?.playHoloClick();
  },[]);
  const changeEarthGraphics=useCallback((settings:EarthGraphicsSettings)=>{
    earthGraphicsRef.current=settings;setEarthGraphics(settings);saveEarthGraphics(settings);
  },[]);
  const changeEarthGraphicsPreset=useCallback((quality:GraphicsQuality)=>{
    changeEarthGraphics(withEarthGraphicsPreset(quality,earthGraphicsRef.current));audioRef.current?.playHoloClick();
  },[changeEarthGraphics]);
  const changeEarthWeather=useCallback((mode:ExpeditionWeatherMode)=>{
    const actual:EarthWeatherMode=mode==='cloudy'?'overcast':mode==='storm'?'thunder':mode;
    earthWeatherControllerRef.current?.setMode(actual);
    setEarthWeatherMode(mode);
    audioRef.current?.playHoloClick();
  },[]);
  const changeInventoryOpen=useCallback((open:boolean)=>{
    if(open&&(selectedBodyIdRef.current!=='earth'||cameraModeRef.current!=='SURFACE'))return;
    earthInventoryOpenRef.current=open;setEarthInventoryOpen(open);
    if(open){
      clearScooterControls();
      if(document.pointerLockElement===canvasRef.current)document.exitPointerLock?.();
      freeFlyRef.current.keys={};touchMoveRef.current.x=touchMoveRef.current.y=0;
      surfaceJumpQueuedRef.current=false;touchSprintRef.current=false;setTouchSprintActive(false);
      surfacePointersRef.current.clear();surfaceDragRef.current.active=false;surfacePinchDistRef.current=null;
    }
  },[]);
  const showEarthNotice=useCallback((text:string)=>{
    setEarthNotice(text);
    if(earthNoticeTimer.current!==null)window.clearTimeout(earthNoticeTimer.current);
    earthNoticeTimer.current=window.setTimeout(()=>{setEarthNotice('');earthNoticeTimer.current=null;},4400);
  },[]);
  useEffect(()=>()=>{if(earthNoticeTimer.current!==null)window.clearTimeout(earthNoticeTimer.current);},[]);
  const applyEarthAction=useCallback((result:EarthActionResult,source:'pickup'|'use'|'station')=>{
    if(result.state!==earthInventoryRef.current){
      earthInventoryRef.current=result.state;setEarthInventory(result.state);saveEarthInventory(result.state);
      const selected=earthInventorySelectedRef.current;
      if(!isEarthItemId(selected)||!(result.state.items[selected]??0)){
        const next=['water','ration','berries','lantern'].find(id=>isEarthItemId(id)&&(result.state.items[id]??0)>0)??Object.keys(result.state.items)[0];
        if(next)selectEarthInventoryItem(next);
      }
    }
    if(result.stamina!==undefined){
      surfaceWalkRef.current.stamina=result.stamina;
      if(result.stamina>.26)surfaceWalkRef.current.exhausted=false;
    }
    showEarthNotice(result.notice);
    if(!result.ok)audioRef.current?.playEarthDenied();
    else if(result.kind==='sample')audioRef.current?.playEarthPickup('sample');
    else if(source==='pickup'&&result.kind&&result.kind!=='rest')audioRef.current?.playEarthPickup(result.kind);
    else if(result.kind)audioRef.current?.playEarthUse(result.kind);
  },[showEarthNotice,selectEarthInventoryItem]);
  const useInventoryItem=useCallback((id:string)=>{
    if(selectedBodyIdRef.current!=='earth'||cameraModeRef.current!=='SURFACE'||!isEarthItemId(id))return;
    applyEarthAction(useEarthItem(earthInventoryRef.current,id,surfaceWalkRef.current.stamina),'use');
  },[applyEarthAction]);
  const scooterTerrain=useCallback(():ScooterTerrain=>({heightAt:surfaceGroundAtRef.current,blockedAt:surfaceCollisionRef.current,waterAt:surfaceWaterAtRef.current,roadAt:(x,z)=>earthRoadSample(x,z).weight}),[]);
  const findGameInteraction=useCallback(():EarthGameInteraction|null=>{
    const w=surfaceWalkRef.current,scooter=scooterRef.current;
    if(scooter.occupied)return {kind:'scooter',id:'scooter',label:'Desmontar lambretinha',detail:Math.abs(scooter.speed)>.8?'Freie antes de desmontar':'Parada segura · E',enabled:Math.abs(scooter.speed)<=.8,distance:0};
    const near=findEarthInteraction(earthInventoryRef.current,w.x,w.z,EARTH_STATIONS,w.initialized?w.y:undefined,surfaceGroundAtRef.current);
    const distance=Math.hypot(w.x-scooter.x,w.z-scooter.z);
    if(distance<=2.7&&(!near||distance<near.distance)){
      const enabled=canMountEarthScooter(scooter,w.x,w.z,w.initialized?w.y:surfaceGroundAtRef.current(w.x,w.z),scooterTerrain());
      return {kind:'scooter',id:'scooter',label:'Montar lambretinha',detail:enabled?'W/S acelerar/frear · A/D direção':'Aproxime-se pelo lado livre',enabled,distance};
    }
    return near;
  },[scooterTerrain]);
  const interactEarth=useCallback(()=>{
    if(selectedBodyIdRef.current!=='earth'||cameraModeRef.current!=='SURFACE'||earthInventoryOpenRef.current)return;
    const w=surfaceWalkRef.current,near=findGameInteraction();
    if(!near){showEarthNotice('Aproxime-se de um suprimento ou ponto de apoio.');audioRef.current?.playEarthDenied();return;}
    if(near.kind==='scooter'){
      const scooter=scooterRef.current,t=scooterTerrain();
      if(scooter.occupied){
        const spot=findScooterDismount(scooter,t);
        if(!spot){showEarthNotice('Freie e pare em uma área livre antes de desmontar.');audioRef.current?.playEarthDenied();return;}
        scooter.occupied=false;scooter.speed=0;scooter.throttle=0;scooter.reverseHold=0;clearScooterControls();setEarthRiding(false);
        w.x=spot.x;w.z=spot.z;w.y=spot.y;w.cameraY=spot.y;w.vx=w.vz=w.vy=0;w.grounded=true;w.initialized=true;
        showEarthNotice('Lambretinha estacionada.');audioRef.current?.playEarthUse('tool');
      }else{
        if(!near.enabled){showEarthNotice('Não há espaço seguro para montar aqui.');audioRef.current?.playEarthDenied();return;}
        scooter.occupied=true;scooter.speed=0;scooter.throttle=0;scooter.reverseHold=0;scooter.blockedTime=0;scooter.steer=0;clearScooterControls();touchMoveRef.current.x=touchMoveRef.current.y=0;scooter.y=t.heightAt(scooter.x,scooter.z);setEarthRiding(true);
        w.x=scooter.x;w.z=scooter.z;w.y=scooter.y;w.cameraY=scooter.y;w.eyeHeight=1.43;w.vx=w.vz=w.vy=0;w.grounded=true;w.initialized=true;
        changeEarthView('REAR');surfaceAzimuthRef.current=0;surfaceYawRef.current=scooter.yaw;characterHeadingRef.current=scooter.yaw;
        characterCameraRigRef.current=createCharacterCameraRig();
        showEarthNotice('Na lambretinha: W/S acelera/freia · A/D dirige.');audioRef.current?.playEarthUse('tool');
      }
      earthInteractionRef.current=null;setEarthInteraction(null);
      return;
    }
    const result=near.kind==='pickup'?pickupEarthItem(earthInventoryRef.current,near.id)
      :interactEarthStation(earthInventoryRef.current,EARTH_STATIONS.find(s=>s.id===near.id)!,w.stamina);
    applyEarthAction(result,near.kind==='pickup'?'pickup':'station');
    if(result.ok&&near.kind==='pickup'){earthInteractionRef.current=null;setEarthInteraction(null);}
  },[applyEarthAction,showEarthNotice,findGameInteraction,scooterTerrain,changeEarthView,clearScooterControls]);
  const resetSurfaceWalker=useCallback(()=>{
    surfaceWalkRef.current=selectedBodyIdRef.current==='earth'?createEarthExpeditionWalker():createSurfaceWalker();
    surfaceJumpQueuedRef.current=false;
    surfaceCrouchRef.current=false;setSurfaceCrouchActive(false);
    touchSprintRef.current=false;setTouchSprintActive(false);
    touchMoveRef.current.x=touchMoveRef.current.y=0;
    if(selectedBodyIdRef.current==='earth'){
      scooterRef.current=createEarthScooterState();setEarthRiding(false);
      recenterEarthPanorama();
      lastSurfaceSampleRef.current.x=lastSurfaceSampleRef.current.z=Infinity;
    }
    audioRef.current?.playWhoosh();
  },[recenterEarthPanorama]);
  const configureSurfaceWorld=(id:string, previous?:string)=>{
    if(id==='earth'){
      if(previous!=='earth')nonEarthSurfaceTimeRef.current=surfaceTimeModeRef.current;
      surfaceTimeModeRef.current='day';setSurfaceTimeMode('day');
      surfaceWalkRef.current=createEarthExpeditionWalker();
      recenterEarthPanorama();
      lastSurfaceSampleRef.current.x=lastSurfaceSampleRef.current.z=Infinity;
      const next=readExpeditionState();expeditionRef.current=next;setExpedition(next);
      earthInteractionRef.current=null;setEarthInteraction(null);
      const biome=expeditionBiome(surfaceSampleRef.current=sampleEarthTerrain(EARTH_SPAWN_X,EARTH_SPAWN_Z,surfaceSampleRef.current));surfaceBiomeRef.current=biome;setSurfaceBiome(biome);
      earthOrbitOverlayRef.current=false;setEarthOrbitOverlay(false);
    }else{
      surfaceFovRef.current=74;
      if(previous==='earth'){surfaceTimeModeRef.current=nonEarthSurfaceTimeRef.current;setSurfaceTimeMode(nonEarthSurfaceTimeRef.current);}
    }
    surfaceLastUiUpdateRef.current=0;
  };

  const triggerSurfaceJump = useCallback(() => {
    surfaceJumpQueuedRef.current = true;
  }, []);

  const toggleSurfacePointerLock = useCallback(() => {
    try {
      if (document.pointerLockElement === canvasRef.current) document.exitPointerLock?.();
      else if (canvasRef.current?.requestPointerLock) {
        void Promise.resolve(canvasRef.current.requestPointerLock()).catch(() => {});
      }
    } catch {
      // Mouse drag remains available when Pointer Lock is unsupported or denied.
    }
  }, []);

  useEffect(()=>{
    if(cameraMode!=='SURFACE'||(!isMusicModalOpen&&!isPhotoMode))return;
    if(document.pointerLockElement===canvasRef.current)document.exitPointerLock?.();
    freeFlyRef.current.keys={};
    touchMoveRef.current.x=touchMoveRef.current.y=0;
    touchSprintRef.current=false;setTouchSprintActive(false);
    surfaceJumpQueuedRef.current=false;
  },[cameraMode,isMusicModalOpen,isPhotoMode]);

  const toggleSurfaceCrouch = useCallback(() => {
    setSurfaceCrouchActive(prev => {
      surfaceCrouchRef.current = !prev;
      return !prev;
    });
  }, []);

  const handleTouchMoveChange = useCallback((x: number, y: number) => {
    touchMoveRef.current.x = x;
    touchMoveRef.current.y = y;
  }, []);

  const handleToggleTouchSprint = useCallback(() => {
    setTouchSprintActive(prev => {
      const next = !prev;
      touchSprintRef.current = next;
      return next;
    });
    audioRef.current?.playHoloClick();
  }, []);

  const handleTouchZoomStep = useCallback((deltaFov: number) => {
    surfaceFovRef.current = THREE.MathUtils.clamp(surfaceFovRef.current + deltaFov, 18, 95);
    audioRef.current?.playHoloClick();
  }, []);

  useEffect(() => {
    photoRollRef.current = photoRoll;
  }, [photoRoll]);

  useEffect(() => {
    cinematicStyleRef.current = cinematicShotStyle;
  }, [cinematicShotStyle]);

  useEffect(() => {
    cinemaGradeRef.current = cinemaGrade;
  }, [cinemaGrade]);

  useEffect(() => {
    cinemaPaceRef.current = cinemaPace;
  }, [cinemaPace]);

  useEffect(() => {
    cinemaAutoPausedRef.current = cinemaAutoPaused;
  }, [cinemaAutoPaused]);

  const commitCinemaShot = (shot:CinemaShot,index:number) => {
    activeCinemaShotRef.current=shot; cinematicSubShotRef.current=index;
    cinematicTimerRef.current=0;
    setCinemaIndex(index);setCinemaShot(shot);
    const selected=CELESTIAL_DATA.find(b=>b.id===shot.bodyId)??MOON_DATA;
    selectedBodyIdRef.current=shot.bodyId;setSelectedBody(selected);
    triggerCinemaTitleAndCut();
  };
  const requestCinemaShot=(shot:CinemaShot,index:number,immediate=false)=>{
    if(immediate){cinemaPendingRef.current=null;commitCinemaShot(shot,index);return;}
    // Fade fully out before changing worlds; no interplanetary interpolation.
    cinemaPendingRef.current={shot,index,remaining:.32};
    setCinemaCutFlash(true);
  };
  const nextCinemaShot=(direction:1|-1)=>{
    const index=nextCinemaShotIndex(cinemaPendingRef.current?.index??cinematicSubShotRef.current,direction);
    const next=CINEMA_SHOTS[index];
    const style=cinematicStyleRef.current;
    if(style==='AUTO')requestCinemaShot(next,index);
    else {
      // Manual shot style remains selected while traversing the atlas.
      const bodies=[...CELESTIAL_DATA,MOON_DATA];
      const current=bodies.findIndex(b=>b.id===activeCinemaShotRef.current.bodyId);
      if(style==='EARTH_MOON'||style==='SOLAR_PANORAMA')requestCinemaShot(manualCinemaShot(activeCinemaShotRef.current.bodyId,style),index);
      else if(style==='RING_GLIDE'){
        const rings=bodies.filter(b=>b.hasRings);const j=rings.findIndex(b=>b.id===activeCinemaShotRef.current.bodyId);
        const b=rings[(j+direction+rings.length)%rings.length];requestCinemaShot(manualCinemaShot(b.id,style),index);
      } else {
        const b=bodies[(current+direction+bodies.length)%bodies.length];requestCinemaShot(manualCinemaShot(b.id,style),index);
      }
    }
    audioRef.current?.playWhoosh();
  };
  const setCinemaStyle=(style:CinemaShotStyle)=>{
    cinematicStyleRef.current=style;setCinematicShotStyle(style);
    const index=firstCinemaShotIndex(activeCinemaShotRef.current.bodyId);
    requestCinemaShot(style==='AUTO'?CINEMA_SHOTS[index]:manualCinemaShot(activeCinemaShotRef.current.bodyId,style),index);
  };
  const setCinemaPaused=(value:boolean)=>{
    if(!value&&cinematicTimerRef.current>=cinemaShotDuration(activeCinemaShotRef.current,cinemaPaceRef.current))cinematicTimerRef.current=0;
    cinemaAutoPausedRef.current=value;setCinemaAutoPaused(value);
  };
  const handleCinemaCapture=async(height:CinemaCaptureHeight)=>{
    const renderer=rendererRef.current,composer=composerRef.current,camera=cameraRef.current;
    if(!renderer||!composer||!camera||cinemaCaptureBusy)return;
    setCinemaCaptureBusy(true);setCinemaCaptureStatus('Renderizando…');
    try{
      const aspect=cinemaAspectValue(cinemaAspectRef.current);
      const fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.max(1,aspect/camera.aspect)));
      const scale=cinemaBloomBufferScaleRef.current;
      const result=await captureCinemaFrame({renderer,composer,camera,requestedHeight:height,aspect,fov,software:cinemaSoftwareRef.current,
        afterRestore:(w,h)=>bloomPassRef.current?.setSize(Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale)))});
      downloadCinemaFrame(result);
      setCinemaCaptureStatus(`${result.width} × ${result.height} · PNG`);
    }catch(e){setCinemaCaptureStatus(e instanceof Error?e.message:'Não foi possível exportar.');}
    finally{setCinemaCaptureBusy(false);}
  };
  const triggerCinemaTitleAndCut = () => {
    setCinemaTitleKey(k=>k+1);setCinemaTitleVisible(true);
    if(cinemaTitleTimerRef.current!==null)window.clearTimeout(cinemaTitleTimerRef.current);
    cinemaTitleTimerRef.current=window.setTimeout(()=>{setCinemaTitleVisible(false);cinemaTitleTimerRef.current=null;},3400);
  };
  useEffect(()=>()=>{if(cinemaTitleTimerRef.current!==null)window.clearTimeout(cinemaTitleTimerRef.current);},[]);

  // Audio volume change handler
  const handleVolumeChange = (newVal: number) => {
    setVolume(newVal);
    audioRef.current?.setVolume(newVal);
  };

  // Audio toggle handler
  const handleAudioToggle = () => {
    if (!audioRef.current) return;
    const active = audioRef.current.toggle();
    setIsAudioEnabled(active);
    if (active) audioRef.current.playHoloClick();
  };

  // Toggle UI visibility
  const toggleUi = () => {
    isIdleHiddenRef.current = false;
    setIsIdleHidden(false);
    setUiVisible(prev => !prev);
    audioRef.current?.playHoloClick();
  };

  // Select body
  const handleSelectPlanet = (id: string, animate = true) => {
    if (cutsceneRef.current.active) return;
    let data = CELESTIAL_DATA.find(x => x.id === id);
    if (!data && id === 'moon') data = MOON_DATA;
    if (!data) return;
    if(cameraModeRef.current==='CINEMATIC'){const idx=firstCinemaShotIndex(id);const style=cinematicStyleRef.current;requestCinemaShot(style==='AUTO'?CINEMA_SHOTS[idx]:manualCinemaShot(id,style),idx);return;}
    setSelectedPhenomenon(null);
    setSelectedBody(data);
    const previousBodyId=selectedBodyIdRef.current;
    if(id!=='earth'){changeInventoryOpen(false);scooterRef.current.occupied=false;scooterRef.current.speed=0;setEarthRiding(false);}
    selectedBodyIdRef.current = id;
    setPlanetPOV('DEFAULT');
    planetPOVRef.current = 'DEFAULT';
    setIsPovAutoCycle(false);
    setPovTransitionKey(k => k + 1);
    setPovTransitioning(false);
    if (povTransitionTimerRef.current !== null) {
      window.clearTimeout(povTransitionTimerRef.current);
      povTransitionTimerRef.current = null;
    }

    // Reset Earth special perspective if selecting another planet
    if (earthPerspectiveRef.current !== 'DEFAULT') {
      earthPerspectiveRef.current = 'DEFAULT';
      setEarthPerspective('DEFAULT');
    }
    if(cameraModeRef.current==='ORBITAL'&&controlsRef.current)controlsRef.current.enabled=true;

    // Highlight orbit line, volumetric light beam ribbon, and trail
    orbitLinesMapRef.current.forEach((line, pid) => {
      if (line.material instanceof THREE.ShaderMaterial) {
        line.material.uniforms.uSelected.value = pid === id ? 1.0 : 0.0;
      }
    });
    orbitBeamsMapRef.current.forEach((beam, pid) => {
      if (beam.material instanceof THREE.ShaderMaterial) {
        beam.material.uniforms.uSelected.value = pid === id ? 1.0 : 0.0;
      }
    });
    if (controlsRef.current) {
      controlsRef.current.minDistance = cameraModeRef.current==='FREE'?.1:getBodySafeCameraRadius(id);
    }

    // Never yank camera if in untethered FREE mode
    if (animate && cameraModeRef.current !== 'FREE') {
      const m = cameraModeRef.current;
      if (m === 'TOP' || m === 'SIDE') {
        const off = getTopOrSideOffset(m, id);
        camTransitionOffsetRef.current.copy(off);
        camTransitionActiveRef.current = true;
      } else if (m === 'TOUR') {
        tourTimerRef.current = 0;
        const foundIdx = CELESTIAL_DATA.findIndex(b => b.id === id);
        if (foundIdx >= 0) tourIndexRef.current = foundIdx;
        focusOnSelected(id);
      } else if (m === 'SURFACE') {
        surfaceAzimuthRef.current = 0;
        surfaceYawRef.current = 0;
        surfacePitchRef.current = 0.18;
        surfaceLonOffsetRef.current = 0;
        surfaceWalkRef.current = createSurfaceWalker();
        surfaceJumpQueuedRef.current = false;
        surfaceCrouchRef.current = false;
        setSurfaceCrouchActive(false);
        touchMoveRef.current = { x: 0, y: 0 };
        touchSprintRef.current = false;
        setTouchSprintActive(false);
        surfacePointersRef.current.clear();
        surfacePinchDistRef.current = null;
        setSurfaceGazeUp(false);
        configureSurfaceWorld(id,previousBodyId);
        if(cameraRef.current){cameraRef.current.fov=surfaceFovRef.current;cameraRef.current.updateProjectionMatrix();}
      } else {
        focusOnSelected(id);
      }
      audioRef.current?.playWhoosh();
    }
  };

  // Planet Spatial POV simulator for ANY planet (smooth damped camera transition + fade-in indicator)
  const handleSetPlanetPOV = (pov: PlanetPOV, options?: { fromAuto?: boolean; speedOverride?: PovTransitionSpeed }) => {
    if (!options?.fromAuto && isPovAutoCycle) {
      setIsPovAutoCycle(false);
    }

    const activeSpeed = options?.speedOverride ?? povSpeedRef.current;
    const speedCfg = POV_SPEED_CONFIG[activeSpeed];

    setPlanetPOV(pov);
    planetPOVRef.current = pov;
    setPovTransitionKey(k => k + 1);
    setPovTransitioning(true);

    if (povTransitionTimerRef.current !== null) {
      window.clearTimeout(povTransitionTimerRef.current);
    }
    povTransitionTimerRef.current = window.setTimeout(() => {
      setPovTransitioning(false);
      povTransitionTimerRef.current = null;
    }, speedCfg.durationMs);

    if (cameraModeRef.current !== 'ORBITAL') {
      handleChangeCameraMode('ORBITAL');
    }

    const activeId=selectedBodyIdRef.current;
    if(earthPerspectiveRef.current!=='DEFAULT'){
      earthPerspectiveRef.current='DEFAULT';setEarthPerspective('DEFAULT');
    }
    if(controlsRef.current)controlsRef.current.enabled=pov==='DEFAULT';
    if(pov==='DEFAULT')focusOnSelected(activeId);else cameraOffsetRef.current.set(0,0,0);

    audioRef.current?.playWhoosh();
  };

  const handleCyclePlanetPOV = (direction: 1 | -1, fromAuto = false) => {
    const currentIdx = PLANET_POV_ORDER.indexOf(planetPOVRef.current);
    const nextIdx = (currentIdx + direction + PLANET_POV_ORDER.length) % PLANET_POV_ORDER.length;
    handleSetPlanetPOV(PLANET_POV_ORDER[nextIdx], { fromAuto });
  };

  useEffect(() => {
    if (!isPovAutoCycle) return;
    const delayMs = POV_SPEED_CONFIG[povSpeed].autoMs;
    const timer = window.setInterval(() => {
      handleCyclePlanetPOV(1, true);
    }, delayMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPovAutoCycle, povSpeed]);

  // Earth views use the same collision-safe target-relative director.
  const handleSetEarthPerspective = (persp: 'DEFAULT' | 'STRATOSPHERE' | 'EARTHRISE' | 'PALE_BLUE_DOT') => {
    if(selectedBodyIdRef.current!=='earth')handleSelectPlanet('earth',false);
    planetPOVRef.current='DEFAULT';setPlanetPOV('DEFAULT');
    setIsPovAutoCycle(false);
    earthPerspectiveRef.current=persp;setEarthPerspective(persp);
    if(cameraModeRef.current!=='ORBITAL')handleChangeCameraMode('ORBITAL');
    if(controlsRef.current)controlsRef.current.enabled=persp==='DEFAULT';
    if(persp==='DEFAULT')focusOnSelected('earth');else cameraOffsetRef.current.set(0,0,0);
    audioRef.current?.playWhoosh();
  };

  const getExplorationContext=(id:string,aspect:number):MonumentalContext|null=>{
    const body=planetsMapRef.current.get(id);
    if(!body)return null;
    const center=body.mesh.getWorldPosition(new THREE.Vector3());
    const axis=body.tiltGroup?new THREE.Vector3(0,1,0).applyQuaternion(body.tiltGroup.getWorldQuaternion(new THREE.Quaternion())):undefined;
    return {id,center,axis,aspect,sun:planetsMapRef.current.get('sun')?.mesh.getWorldPosition(new THREE.Vector3()),moon:id==='earth'?planetsMapRef.current.get('moon')?.mesh.getWorldPosition(new THREE.Vector3()):undefined};
  };
  // Default framing occupies ~91% of the limiting viewport dimension
  // while preserving the complete disk (or prominent rings) in portrait.
  const focusOnSelected = (id = selectedBodyIdRef.current) => {
    const context=getExplorationContext(id,cameraRef.current?.aspect??window.innerWidth/Math.max(1,window.innerHeight));
    if(!context)return;
    const pose=sampleMonumentalPose('DEFAULT',context);
    cameraTargetRef.current.copy(context.center);
    cameraOffsetRef.current.copy(pose.position).sub(context.center);
  };
  const getTopOrSideOffset = (mode: 'TOP' | 'SIDE', id = selectedBodyIdRef.current) => {
    const aspect=cameraRef.current?.aspect??window.innerWidth/Math.max(1,window.innerHeight);
    if(id==='sun')return sampleSystemPose(aspect,mode==='TOP',0,true).position;
    const context=getExplorationContext(id,aspect);
    if(!context)return new THREE.Vector3(0,25,0);
    return sampleMonumentalPose(mode,context).position.sub(context.center);
  };

  // Sync camera mode option refs
  useEffect(() => {
    chaseDistanceRef.current = chaseDistance;
  }, [chaseDistance]);
  useEffect(() => {
    chaseSideRef.current = chaseSide;
  }, [chaseSide]);
  useEffect(() => {
    surfacePanPausedRef.current = surfacePanPaused;
  }, [surfacePanPaused]);
  useEffect(() => {
    tourPausedRef.current = tourPaused;
  }, [tourPaused]);
  useEffect(() => {
    eclipseOffsetRef.current = eclipseOffset;
  }, [eclipseOffset]);
  useEffect(() => {
    poleHemisphereRef.current = poleHemisphere;
  }, [poleHemisphere]);
  useEffect(() => {
    dronePaceRef.current = dronePace;
  }, [dronePace]);
  useEffect(() => {
    systemAngleRef.current = systemAngle;
  }, [systemAngle]);

  // Change camera mode
  const handleChangeCameraMode = (mode: CameraMode) => {
    if (mode !== 'FREE' && mode !== 'CUTSCENE') setSelectedPhenomenon(null);
    if (cutsceneRef.current.active && mode !== 'CUTSCENE') return;
    if (mode !== 'SURFACE' && document.pointerLockElement === canvasRef.current) document.exitPointerLock?.();
    surfaceJumpQueuedRef.current = false;
    surfaceCrouchRef.current = false;
    setSurfaceCrouchActive(false);

    const prevMode = cameraModeRef.current;
    const liveCam=cameraRef.current,liveControls=controlsRef.current;
    if(mode==='CINEMATIC'&&prevMode!=='CINEMATIC'&&liveCam&&liveControls){
      const grading:{[key:string]:number|THREE.Vector3}={};
      const uniforms=gradingPassRef.current?.uniforms;
      for(const key of ['uContrast','uSaturation','uVignette','uFilterStrength','uFilterColor','uCinematicBars','uCinemaAspect']){const value=uniforms?.[key]?.value;if(typeof value==='number')grading[key]=value;else if(value instanceof THREE.Vector3)grading[key]=value.clone();}
      cinemaReturnRef.current={mode:prevMode,selectedId:selectedBodyIdRef.current,position:liveCam.position.clone(),quaternion:liveCam.quaternion.clone(),up:liveCam.up.clone(),
        target:liveControls.target.clone(),center:planetsMapRef.current.get(selectedBodyIdRef.current)?.mesh.getWorldPosition(new THREE.Vector3())??null,grading,controlsEnabled:liveControls.enabled,controlsPan:liveControls.enablePan,fov:liveCam.fov,near:liveCam.near,far:liveCam.far,anamorphic:!!gradingPassRef.current?.uniforms.uCinematicBars?.value,photo:isPhotoModeRef.current,
        pov:planetPOVRef.current,earthPov:earthPerspectiveRef.current,walker:{...surfaceWalkRef.current},surfaceYaw:surfaceYawRef.current,
        surfacePitch:surfacePitchRef.current,surfaceAzimuth:surfaceAzimuthRef.current,surfaceLon:surfaceLonOffsetRef.current,surfaceTime:surfaceTimeModeRef.current,surfaceFov:surfaceFovRef.current};
      setIsPhotoMode(false);isPhotoModeRef.current=false;
    }
    if(prevMode==='CINEMATIC'&&mode!=='CINEMATIC'){
      cinemaPendingRef.current=null;setCinemaCutFlash(false);setCinemaTitleVisible(false);setCinemaClean(false);
    }
    if(prevMode==='SURFACE' && mode!=='SURFACE' && selectedBodyIdRef.current==='earth'){
      changeInventoryOpen(false);scooterRef.current.occupied=false;scooterRef.current.speed=0;setEarthRiding(false);
      surfaceTimeModeRef.current=nonEarthSurfaceTimeRef.current;setSurfaceTimeMode(nonEarthSurfaceTimeRef.current);
    }
    setCameraMode(mode);
    cameraModeRef.current = mode;
    audioRef.current?.playWhoosh();

    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;

    camTransitionActiveRef.current = false;

    // Reset FOV and color grading overrides when leaving cinematic mode (unless photo mode is open)
    if (mode !== 'CINEMATIC' && !isPhotoModeRef.current) {
      if (isAnamorphic) {
        setIsAnamorphic(false);
        if (gradingPassRef.current) gradingPassRef.current.uniforms.uCinematicBars.value = 0.0;
      }
      if (prevMode === 'CINEMATIC' && gradingPassRef.current) {
        const gp = gradingPassRef.current.uniforms;
        const preset = FILTER_PRESETS[activeFilter] || FILTER_PRESETS.default;
        gp.uContrast.value = contrast;
        gp.uSaturation.value = saturation;
        gp.uVignette.value = vignetteVal;
        gp.uFilterColor.value.set(preset.color[0], preset.color[1], preset.color[2]);
        gp.uFilterStrength.value = preset.strength;
      }
    }

    if (mode === 'ORBITAL') {
      if(prevMode==='ORBITAL'){
        planetPOVRef.current='DEFAULT';setPlanetPOV('DEFAULT');earthPerspectiveRef.current='DEFAULT';setEarthPerspective('DEFAULT');
      }
      controls.enabled=planetPOVRef.current==='DEFAULT'&&earthPerspectiveRef.current==='DEFAULT';
      controls.enablePan = true;
      controls.minDistance=getBodySafeCameraRadius(selectedBodyIdRef.current);
      if(controls.enabled)focusOnSelected();else cameraOffsetRef.current.set(0,0,0);
    } else if (mode === 'FREE') {
      // Untethered Free Camera with smooth inertial flight
      const forwardDir = new THREE.Vector3();
      camera.getWorldDirection(forwardDir);
      camera.up.set(0,1,0);
      freeFlyRef.current.position.copy(camera.position);
      freeFlyRef.current.velocity.set(0, 0, 0);
      freeFlyRef.current.yaw = Math.atan2(-forwardDir.x, -forwardDir.z);
      freeFlyRef.current.pitch = Math.asin(THREE.MathUtils.clamp(forwardDir.y, -0.98, 0.98));

      cameraOffsetRef.current.set(0, 0, 0);
      controls.enabled = true;
      controls.enablePan = true;
      controls.minDistance=.10;
      controls.screenSpacePanning = true;
      controls.target.copy(camera.position).addScaledVector(forwardDir, 120);
      controls.update();
    } else if (mode === 'CINEMATIC') {
      controls.enabled = false;
      cinematicTimerRef.current = 0;
      setCinemaPaused(false);setCinemaClean(false);setCinemaCaptureStatus('');
      const idx=firstCinemaShotIndex(selectedBodyIdRef.current);
      const style=cinematicStyleRef.current;
      requestCinemaShot(style==='AUTO'?CINEMA_SHOTS[idx]:manualCinemaShot(selectedBodyIdRef.current,style),idx,true);
      setIsAnamorphic(true);
      if (gradingPassRef.current) {
        gradingPassRef.current.uniforms.uCinematicBars.value = 1.0;
      }
      triggerCinemaTitleAndCut();
    } else if (mode === 'CHASE') {
      controls.enabled = false;
      cameraOffsetRef.current.set(0, 0, 0);
    } else if (mode === 'SURFACE') {
      controls.enabled = false;
      surfaceAzimuthRef.current = 0;
      surfaceYawRef.current = 0;
      surfacePitchRef.current = 0.18;
      surfaceFovRef.current = 74;
      surfaceLonOffsetRef.current = 0;
      surfaceWalkRef.current = createSurfaceWalker();
      touchMoveRef.current = { x: 0, y: 0 };
      touchSprintRef.current = false;
      setTouchSprintActive(false);
      surfacePointersRef.current.clear();
      surfacePinchDistRef.current = null;
      setSurfaceGazeUp(false);
      setSurfacePanPaused(false);
      surfacePanPausedRef.current = false;
      configureSurfaceWorld(selectedBodyIdRef.current);
      camera.fov = surfaceFovRef.current;
      camera.near = selectedBodyIdRef.current==='earth'?.08:.12;
      camera.far = 75000;
      camera.updateProjectionMatrix();
      cameraOffsetRef.current.set(0, 0, 0);
      canvasRef.current?.focus({preventScroll:true});
    } else if (mode === 'ECLIPSE' || mode === 'POLE' || mode === 'RINGS' || mode === 'DRONE' || mode === 'SYSTEM') {
      controls.enabled = false;
      cameraOffsetRef.current.set(0, 0, 0);
    } else if (mode === 'TOUR') {
      controls.enabled = false;
      controls.enablePan = false;
      tourTimerRef.current = 0;
      setTourPaused(false);
      tourPausedRef.current = false;
      const foundIdx = CELESTIAL_DATA.findIndex(b => b.id === selectedBodyIdRef.current);
      if (foundIdx >= 0) tourIndexRef.current = foundIdx;
      focusOnSelected(selectedBodyIdRef.current);
    } else if (mode === 'TOP' || mode === 'SIDE') {
      controls.enabled = true;
      controls.enablePan = true;
      cameraOffsetRef.current.set(0, 0, 0);
      camTransitionOffsetRef.current.copy(getTopOrSideOffset(mode, selectedBodyIdRef.current));
      camTransitionActiveRef.current = true;
    }
  };

  const exitCinema=()=>{
    const saved=cinemaReturnRef.current;cinemaReturnRef.current=null;
    if(!saved){handleChangeCameraMode('ORBITAL');return;}
    const body=CELESTIAL_DATA.find(b=>b.id===saved.selectedId)??MOON_DATA;
    setSelectedBody(body);selectedBodyIdRef.current=saved.selectedId;
    handleChangeCameraMode(saved.mode);
    setPlanetPOV(saved.pov);planetPOVRef.current=saved.pov;
    setEarthPerspective(saved.earthPov);earthPerspectiveRef.current=saved.earthPov;
    const cam=cameraRef.current,controls=controlsRef.current;
    const translation=new THREE.Vector3();
    if(saved.center&&saved.mode!=='FREE'&&saved.mode!=='SYSTEM') { const actual=planetsMapRef.current.get(saved.selectedId)?.mesh.getWorldPosition(new THREE.Vector3());if(actual)translation.subVectors(actual,saved.center); }
    if(cam){cam.position.copy(saved.position).add(translation);cam.quaternion.copy(saved.quaternion);cam.up.copy(saved.up);cam.fov=saved.fov;cam.near=saved.near;cam.far=saved.far;cam.updateProjectionMatrix();}
    if(controls){controls.target.copy(saved.target).add(translation);controls.minDistance=getBodySafeCameraRadius(saved.selectedId);controls.enabled=saved.controlsEnabled;controls.enablePan=saved.controlsPan;}
    if(saved.mode==='FREE'&&cam){const dir=new THREE.Vector3();cam.getWorldDirection(dir);freeFlyRef.current.position.copy(cam.position);freeFlyRef.current.velocity.set(0,0,0);freeFlyRef.current.yaw=Math.atan2(-dir.x,-dir.z);freeFlyRef.current.pitch=Math.asin(THREE.MathUtils.clamp(dir.y,-.98,.98));}
    camTransitionActiveRef.current=false;
    if(saved.mode==='SURFACE'){
      surfaceWalkRef.current=saved.walker;surfaceYawRef.current=saved.surfaceYaw;surfacePitchRef.current=saved.surfacePitch;
      surfaceAzimuthRef.current=saved.surfaceAzimuth;surfaceLonOffsetRef.current=saved.surfaceLon;surfaceFovRef.current=saved.surfaceFov;
      surfaceTimeModeRef.current=saved.surfaceTime;setSurfaceTimeMode(saved.surfaceTime);
    }
    setIsAnamorphic(saved.anamorphic);
    setIsPhotoMode(saved.photo);isPhotoModeRef.current=saved.photo;
    if(gradingPassRef.current){const u=gradingPassRef.current.uniforms;for(const [key,val] of Object.entries(saved.grading)){if(!u[key])continue;if(val instanceof THREE.Vector3)u[key].value.copy(val);else u[key].value=val;}u.uCinematicBars.value=saved.anamorphic?1:0;}
  };

  // Aim the existing free camera at a real scene landmark (not a fake
  // overlay or teleported observer). A short control target avoids OrbitControls
  // clamping a multi-thousand-unit distant target and moving the camera.
  const handleLocatePhenomenon = (kind: PhenomenonKind) => {
    if (cutsceneRef.current.active) return;
    const environment = deepSpaceEnvRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const spec = environment?.phenomenaCatalog.find(item => item.kind === kind);
    if (!environment || !camera || !controls || !spec) return;
    if (!showStars) { setShowStars(true); environment.setStarsVisible(true); }
    if (!showPhenomena) { setShowPhenomena(true); environment.setPhenomenaVisible(true); }
    handleChangeCameraMode('FREE');
    const target = new THREE.Vector3(...spec.direction).normalize().multiplyScalar(spec.distance);
    const obstacles = Array.from(planetsMapRef.current.values(), body => ({
      center: body.mesh.getWorldPosition(new THREE.Vector3()),
      radius: getPlanetCameraProfile(body.data.id).outerExtent
    }));
    // A nearby planet can eclipse an otherwise centered target. Move to the
    // closest clear vantage instead of showing an unexplained obstructed sky.
    camera.position.copy(findPhenomenonVantage(camera.position, target, obstacles));
    const direction = target.sub(camera.position).normalize();
    camera.up.set(0, 1, 0);
    freeFlyRef.current.velocity.set(0, 0, 0);
    freeFlyRef.current.keys = {};
    freeFlyRef.current.position.copy(camera.position);
    freeFlyRef.current.yaw = Math.atan2(-direction.x, -direction.z);
    freeFlyRef.current.pitch = Math.asin(THREE.MathUtils.clamp(direction.y, -0.98, 0.98));
    camera.fov = 48;
    camera.updateProjectionMatrix();
    controls.target.copy(camera.position).addScaledVector(direction, 120);
    camera.lookAt(controls.target);
    controls.update();
    setSelectedPhenomenon(kind);
    setLeftPanelOpen(false);
  };

  // Toggle Photo Mode Studio
  const handleTogglePhotoMode = () => {
    const next = !isPhotoMode;
    setIsPhotoMode(next);
    isPhotoModeRef.current = next;
    audioRef.current?.playHoloClick();

    const camera = cameraRef.current;
    const controls = controlsRef.current;

    if (next) {
      if(document.pointerLockElement===canvasRef.current)document.exitPointerLock?.();
      // Freeze orbital movement by default so the user can frame their shot cleanly
      setIsPaused(true);
      isPausedRef.current = true;
      cameraOffsetRef.current.set(0, 0, 0);
      if (controls && cameraModeRef.current!=='SURFACE') {
        controls.enabled = true;
        controls.enablePan = true;
        controls.screenSpacePanning = true;
      }
    } else {
      setPhotoRoll(0);
      photoRollRef.current = 0;
      setPhotoFov(48);
      if (camera) {
        camera.fov = 48;
        camera.rotation.z = 0;
        camera.updateProjectionMatrix();
      }
    }
  };

  // Capture High-Resolution Photo (PNG)
  const handleCapturePhoto = () => {
    const canvas = canvasRef.current;
    const composer = composerRef.current;
    if (!canvas || !composer) return;

    audioRef.current?.playHoloClick();
    setPhotoFlash(true);
    setTimeout(() => setPhotoFlash(false), 260);

    // Ensure latest frame is rendered
    composer.render();

    const outCanvas = document.createElement('canvas');
    outCanvas.width = canvas.width;
    outCanvas.height = canvas.height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    // Fill background and draw WebGL frame with optional lens roll
    ctx.fillStyle = '#000205';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    ctx.save();
    if (Math.abs(photoRoll) > 0.1) {
      ctx.translate(outCanvas.width / 2, outCanvas.height / 2);
      ctx.rotate(THREE.MathUtils.degToRad(photoRoll));
      ctx.scale(1.06, 1.06);
      ctx.drawImage(canvas, -outCanvas.width / 2, -outCanvas.height / 2);
    } else {
      ctx.drawImage(canvas, 0, 0);
    }
    ctx.restore();

    // Apply aspect ratio matte bars if selected
    const w = outCanvas.width;
    const h = outCanvas.height;
    const currentAspect = w / h;
    let targetAspect = currentAspect;
    if (photoAspect === '2.39:1') targetAspect = 2.39;
    else if (photoAspect === '16:9') targetAspect = 16 / 9;
    else if (photoAspect === '1:1') targetAspect = 1.0;
    else if (photoAspect === '9:16') targetAspect = 9 / 16;

    ctx.fillStyle = '#000000';
    if (targetAspect > currentAspect + 0.02) {
      const activeH = w / targetAspect;
      const barH = Math.max(0, (h - activeH) / 2);
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    } else if (targetAspect < currentAspect - 0.02) {
      const activeW = h * targetAspect;
      const barW = Math.max(0, (w - activeW) / 2);
      ctx.fillRect(0, 0, barW, h);
      ctx.fillRect(w - barW, 0, barW, h);
    }

    // Optional Astronomical Telemetry Watermark
    if (photoWatermark) {
      const padX = Math.max(24, Math.round(w * 0.025));
      const padY = Math.max(24, Math.round(h * 0.035));
      ctx.save();
      ctx.font = `bold ${Math.max(13, Math.round(w * 0.011))}px "Orbitron", monospace`;
      ctx.fillStyle = 'rgba(0, 243, 255, 0.88)';
      ctx.shadowColor = 'rgba(0, 243, 255, 0.5)';
      ctx.shadowBlur = 8;
      const stampTitle = `SOLAR OBSERVER DEFINITIVE PRO  •  ${selectedBody.name.toUpperCase()} (${selectedBody.category})`;
      ctx.fillText(stampTitle, padX, h - padY - 18);

      ctx.font = `${Math.max(11, Math.round(w * 0.0085))}px "Share Tech Mono", monospace`;
      ctx.fillStyle = 'rgba(235, 247, 255, 0.72)';
      const jdText = formatJulianDate(simulatedDaysRef.current);
      const opticsText = `${jdText}  |  FOV ${photoFov}°  |  LUT: ${activeFilter.toUpperCase()}  |  CÂMERA: ${cameraMode}`;
      ctx.fillText(opticsText, padX, h - padY);
      ctx.restore();
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    const fileName = `solar-observer-${selectedBody.id}-${Date.now()}.png`;
    setLastCapturedPhoto({
      url: dataUrl,
      title: `${selectedBody.name} (${photoAspect})`
    });

    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Set LUT Filter preset
  const handleSetFilter = (name: string) => {
    setActiveFilter(name);
    const preset = FILTER_PRESETS[name] || FILTER_PRESETS.default;
    if (gradingPassRef.current) {
      gradingPassRef.current.uniforms.uFilterColor.value.set(
        preset.color[0],
        preset.color[1],
        preset.color[2]
      );
      gradingPassRef.current.uniforms.uFilterStrength.value = preset.strength;
    }
    audioRef.current?.playHoloClick();
  };

  // Reset filters & advanced graphics
  const handleResetFilters = () => {
    handleSetFilter('default');
    setBrightness(0.0);
    setContrast(1.08);
    setExposure(0.96);
    setSaturation(1.12);
    setAnamorphicStreak(0.14);
    setChromaBase(0.0004);
    setVignetteVal(0.72);
    setBloom(0.46);
    setBloomRadius(0.42);
    setBloomThreshold(0.78);

    if (gradingPassRef.current) {
      gradingPassRef.current.uniforms.uBrightness.value = 0.0;
      gradingPassRef.current.uniforms.uContrast.value = 1.08;
      gradingPassRef.current.uniforms.uExposure.value = 0.96;
      gradingPassRef.current.uniforms.uSaturation.value = 1.12;
      gradingPassRef.current.uniforms.uGlowBoost.value = 0.14;
      gradingPassRef.current.uniforms.uChroma.value = 0.0004;
      gradingPassRef.current.uniforms.uVignette.value = 0.72;
    }
    if (bloomPassRef.current) {
      bloomPassRef.current.strength = 0.46;
      bloomPassRef.current.radius = 0.42;
      bloomPassRef.current.threshold = 0.78;
    }
    audioRef.current?.playHoloClick();
  };

  // Apply Graphics Quality Preset (calibrated selective bloom so highlights never blow out)
  const handleApplyGraphicsQuality = (preset: GraphicsQuality) => {
    setGraphicsQuality(preset);
    graphicsQualityRef.current = preset;
    applyResolutionRef.current?.();
    const bloomPass = bloomPassRef.current;
    const gradingPass = gradingPassRef.current;

    const settings = QUALITY_POSTFX[preset];
    setBloom(settings.bloom);
    setBloomRadius(settings.radius);
    setBloomThreshold(settings.threshold);
    setAnamorphicStreak(settings.streak);
    setChromaBase(settings.chroma);
    if (bloomPass) { bloomPass.strength = settings.bloom; bloomPass.radius = settings.radius; bloomPass.threshold = settings.threshold; }
    if (gradingPass) { gradingPass.uniforms.uGlowBoost.value = settings.streak; gradingPass.uniforms.uChroma.value = settings.chroma; }
    audioRef.current?.playHoloClick();
  };

  // Individual Sun & Atmospheric Lighting Handlers
  const handleUpdateSunIntensity = (val: number) => {
    setSunIntensity(val);
    if (sunLightRef.current) {
      sunLightRef.current.intensity = val;
    }
    if (coronaMeshRef.current) {
      const factor = THREE.MathUtils.clamp(val / 3.5, 0.5, 2.0);
      const scaleVal = 1.0 + (factor - 1.0) * 0.08 * (coronaGlow / 1.2);
      coronaMeshRef.current.scale.setScalar(scaleVal);
    }
  };

  const handleUpdateSunColor = (presetId: string) => {
    setSunColorPreset(presetId);
    const preset = STELLAR_COLOR_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    sunPresetScaleRef.current = preset.coronaScale;
    sunProminenceOpacityRef.current = preset.prominenceOpacity;
    if (sunLightRef.current) {
      sunLightRef.current.color.setHex(preset.lightColor);
    }
    if (sunUniformsRef.current) {
      sunUniformsRef.current.sunTint.value.set(...preset.tint);
      sunUniformsRef.current.uCoreColor.value.set(...preset.coreColor);
      sunUniformsRef.current.uRimColor.value.set(...preset.rimColor);
      sunUniformsRef.current.uGranuleScale.value = preset.granuleScale;
      sunUniformsRef.current.uTurbulenceSpeed.value = preset.turbulenceSpeed;
      sunUniformsRef.current.uSpotCoverage.value = preset.spotCoverage;
      sunUniformsRef.current.uFlareActivity.value = preset.flareActivity;
    }
    if (coronaMeshRef.current && coronaMeshRef.current.material instanceof THREE.ShaderMaterial) {
      const u = coronaMeshRef.current.material.uniforms;
      u.coronaColor.value.setHex(preset.coronaColor);
      if (u.uStreamerContrast) u.uStreamerContrast.value = preset.streamerContrast;
    }
    if (outerCoronaMeshRef.current && outerCoronaMeshRef.current.material instanceof THREE.ShaderMaterial) {
      const u = outerCoronaMeshRef.current.material.uniforms;
      u.coronaColor.value.setHex(preset.coronaColor);
      if (u.uStreamerContrast) u.uStreamerContrast.value = preset.streamerContrast * 0.85;
    }
    if (sunProminenceMatRef.current) {
      sunProminenceMatRef.current.uniforms.uColor.value.setHex(preset.coronaColor);
      sunProminenceMatRef.current.uniforms.uHotColor.value.set(...preset.coreColor);
      sunProminenceMatRef.current.uniforms.uOpacity.value = preset.prominenceOpacity;
      sunProminenceMatRef.current.uniforms.uSpeed.value = preset.turbulenceSpeed;
    }
    if (sunChromosphereMatRef.current) {
      sunChromosphereMatRef.current.uniforms.uRimColor.value.set(...preset.rimColor);
      sunChromosphereMatRef.current.uniforms.uCoreColor.value.set(...preset.coreColor);
      sunChromosphereMatRef.current.uniforms.uFlareActivity.value = preset.flareActivity;
      sunChromosphereMatRef.current.uniforms.uTurbulenceSpeed.value = preset.turbulenceSpeed;
    }
    if (sunHaloSpriteRef.current) {
      sunHaloSpriteRef.current.material.color.setHex(preset.coronaColor);
    }
    audioRef.current?.playHoloClick();
  };

  const handleUpdateSunDistance = (val: number) => {
    setSunDistance(val);
    if (sunLightRef.current) {
      sunLightRef.current.distance = val;
    }
  };

  const handleUpdateSunDecay = (val: number) => {
    setSunDecay(val);
    if (sunLightRef.current) {
      sunLightRef.current.decay = val;
    }
  };

  const handleUpdateCoronaGlow = (val: number) => {
    setCoronaGlow(val);
    if (coronaMeshRef.current) {
      const scaleVal = THREE.MathUtils.clamp(1.0 + (val - 1.2) * 0.1, 0.85, 1.35);
      coronaMeshRef.current.scale.setScalar(scaleVal);
    }
  };

  const handleUpdateAmbientIntensity = (val: number) => {
    setAmbientIntensity(val);
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = val;
    }
  };

  const handleUpdateAmbientColor = (presetId: string) => {
    setAmbientColorPreset(presetId);
    const preset = AMBIENT_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    if (ambientLightRef.current) {
      ambientLightRef.current.color.setHex(preset.color);
    }
    audioRef.current?.playHoloClick();
  };

  const handleUpdateRimIntensity = (val: number) => {
    setRimIntensity(val);
    if (rimLightRef.current) {
      rimLightRef.current.intensity = val;
    }
  };

  const handleUpdateHemiIntensity = (val: number) => {
    setHemiIntensity(val);
    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = val;
    }
  };

  const handleUpdateToneMappingExposure = (val: number) => {
    setToneMappingExp(val);
    if (rendererRef.current) {
      rendererRef.current.toneMappingExposure = val;
    }
  };

  const handleResetLighting = () => {
    handleUpdateSunIntensity(3.1);
    handleUpdateSunColor('yellow');
    handleUpdateSunDistance(25000);
    handleUpdateSunDecay(0.0);
    handleUpdateCoronaGlow(1.0);
    handleUpdateAmbientIntensity(0.14);
    handleUpdateAmbientColor('space');
    handleUpdateRimIntensity(0.08);
    handleUpdateHemiIntensity(0.08);
    handleUpdateToneMappingExposure(1.0);
    if (coronaMeshRef.current) {
      coronaMeshRef.current.scale.set(1, 1, 1);
    }
    audioRef.current?.playHoloClick();
  };

  // Toggle Anamorphic
  const handleToggleAnamorphic = () => {
    const nextVal = !isAnamorphic;
    setIsAnamorphic(nextVal);
    if (gradingPassRef.current) {
      gradingPassRef.current.uniforms.uCinematicBars.value = nextVal ? 1.0 : 0.0;
    }
    audioRef.current?.playHoloClick();
  };

  // Capture the real scene and display settings exactly once, so abort, replay
  // and automatic completion never lose the user's camera/visibility choices.
  const captureCataclysm = (): CataclysmSnapshot | null => {
    const camera = cameraRef.current, controls = controlsRef.current;
    if (!camera || !controls) return null;
    const objects = new Map<THREE.Object3D, CataclysmObjectState>();
    const bodies = new Map<string, CataclysmObjectState>();
    const worldPosition = new THREE.Vector3();
    const saveObject = (object?: THREE.Object3D | null) => {
      if (!object) return undefined;
      const existing = objects.get(object);
      if (existing) return existing;
      object.getWorldPosition(worldPosition);
      const state: CataclysmObjectState = {
        object, position: object.position.clone(), scale: object.scale.clone(), quaternion: object.quaternion.clone(),
        visible: object.visible || hiddenSurfaceMeshesRef.current.includes(object), worldDistance: worldPosition.length()
      };
      objects.set(object, state);
      return state;
    };
    planetsMapRef.current.forEach((body, id) => {
      const snapshot = saveObject(body.mesh);
      if (snapshot) bodies.set(id, snapshot);
    });
    orbitLinesMapRef.current.forEach(saveObject);
    orbitBeamsMapRef.current.forEach(saveObject);
    [asteroidBeltRef.current, asteroidRocksRef.current, kuiperBeltRef.current, coronaMeshRef.current,
      outerCoronaMeshRef.current, sunProminencesRef.current, sunHaloSpriteRef.current, axisGuideRef.current?.group].forEach(saveObject);
    const pack = spacecraftPackRef.current;
    if (pack) [pack.jwstPivot, pack.voyagerPivot, pack.cassiniPivot, pack.jupiterMoonsPivot, pack.saturnTitanPivot].forEach(saveObject);
    const grading: CataclysmSnapshot['grading'] = {};
    const uniforms = gradingPassRef.current?.uniforms;
    if (uniforms) ['uCinematicBars','uFlashIntensity','uFlashColor','uChroma','uExposure','uGlowBoost','uSaturation','uContrast','uVignette'].forEach(key => {
      const value = uniforms[key]?.value;
      if (typeof value === 'number') grading[key] = value;
      else if (value instanceof THREE.Vector3) grading[key] = value.clone();
    });
    return { objects, bodies, cameraPosition:camera.position.clone(), cameraQuaternion:camera.quaternion.clone(),
      cameraUp:camera.up.clone(), cameraFov:camera.fov, cameraNear:camera.near, cameraFar:camera.far,
      controlsTarget:controls.target.clone(), controlsEnabled:controls.enabled, controlsPan:controls.enablePan,
      cameraOffset:cameraOffsetRef.current.clone(), cameraMode:cameraModeRef.current, wasAnamorphic:isAnamorphic,
      wasPhoto:isPhotoModeRef.current, cameraTransition:camTransitionActiveRef.current,
      transitionOffset:camTransitionOffsetRef.current.clone(), sunTint:sunUniformsRef.current?.sunTint.value.clone(),
      sunFlare:sunUniformsRef.current?.uFlareActivity.value, sunTurbulence:sunUniformsRef.current?.uTurbulenceSpeed.value,
      sunLight:sunLightRef.current?.intensity, bloom:bloomPassRef.current?.strength, grading };
  };

  const restoreCataclysmObjects = (snap:CataclysmSnapshot) => {
    snap.objects.forEach(state => {
      state.object.position.copy(state.position);
      state.object.scale.copy(state.scale);
      state.object.quaternion.copy(state.quaternion);
      state.object.visible = state.visible;
    });
    if (sunUniformsRef.current) {
      if (snap.sunTint) sunUniformsRef.current.sunTint.value.copy(snap.sunTint);
      if (snap.sunFlare !== undefined) sunUniformsRef.current.uFlareActivity.value = snap.sunFlare;
      if (snap.sunTurbulence !== undefined) sunUniformsRef.current.uTurbulenceSpeed.value = snap.sunTurbulence;
    }
    if (sunLightRef.current && snap.sunLight !== undefined) sunLightRef.current.intensity = snap.sunLight;
    if (bloomPassRef.current && snap.bloom !== undefined) bloomPassRef.current.strength = snap.bloom;
    const uniforms = gradingPassRef.current?.uniforms;
    if (uniforms) Object.entries(snap.grading).forEach(([key,value]) => {
      if (!uniforms[key]) return;
      if (typeof value === 'number') uniforms[key].value = value;
      else uniforms[key].value.copy(value);
    });
  };

  const resetCataclysmRuntime = (elapsed = 0) => {
    const cs = cutsceneRef.current;
    audioRef.current?.stopCataclysmAudio();
    cs.elapsed = elapsed;
    cs.lastPhase = -1;
    cs.lastProgressUpdate = -1;
    lastChimeIdxRef.current = 0;
    cosmicFxRef.current?.reset();
    if (rogueColliderRef.current) rogueColliderRef.current.visible = false;
    if (blackHoleGroupRef.current) blackHoleGroupRef.current.visible = false;
    if (accretionMatRef.current) accretionMatRef.current.uniforms.uIntensity.value = 0;
    const frame = cataclysmFrameAt(elapsed);
    setCutscenePhase(frame.index);
    setCutsceneProgress(frame.overallProgress);
    setCutsceneText(CATACLYSM_PHASES[frame.index].detail);
    setCutsceneFinished(false);
  };

  const seekCataclysmCamera = (elapsed:number) => {
    const camera = cameraRef.current;
    if (!camera) return;
    const pose = {x:0,y:0,z:0,fov:48};
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    cataclysmCameraPose(cataclysmFrameAt(elapsed),reducedMotion,pose);
    camera.position.set(pose.x,pose.y,pose.z);
    camera.up.set(0,1,0);
    camera.fov = pose.fov;
    camera.near = 0.5;
    camera.lookAt(0,0,0);
    camera.updateProjectionMatrix();
  };

  // Start cinematic cataclysm
  const startSupernovaCutscene = () => {
    if (cutsceneRef.current.active) return;
    const snap = captureCataclysm();
    if (!snap) return;
    cutsceneSnapshotRef.current = snap;
    resetCataclysmRuntime();
    cutsceneRef.current.active = true;
    setCutsceneActive(true);
    setIsPhotoMode(false);
    isPhotoModeRef.current = false;
    setIsMusicModalOpen(false);
    freeFlyRef.current.keys = {};
    handleChangeCameraMode('CUTSCENE');
    if (controlsRef.current) controlsRef.current.enabled = false;
    seekCataclysmCamera(0);
    setIsAnamorphic(true);
    if (gradingPassRef.current) gradingPassRef.current.uniforms.uCinematicBars.value = 1;
  };

  const replayCataclysm = () => {
    if (!cutsceneRef.current.active || !cutsceneSnapshotRef.current) return;
    restoreCataclysmObjects(cutsceneSnapshotRef.current);
    resetCataclysmRuntime();
    seekCataclysmCamera(0);
  };

  // Skip is legal only before impact; seek deterministically instead of replaying audio.
  const jumpToImpact = () => {
    if (!cutsceneRef.current.active || cutsceneRef.current.elapsed >= CATACLYSM_IMPACT_TIME) return;
    const snap = cutsceneSnapshotRef.current;
    if (snap) restoreCataclysmObjects(snap);
    resetCataclysmRuntime(CATACLYSM_IMPACT_TIME);
    seekCataclysmCamera(CATACLYSM_IMPACT_TIME);
  };

  // Restore exact transforms and camera. Never overwrite user settings with defaults.
  const handleRestoreSystem = () => {
    if (!cutsceneRef.current.active) return;
    const snap = cutsceneSnapshotRef.current;
    cutsceneRef.current.active = false;
    resetCataclysmRuntime();
    cutsceneSnapshotRef.current = null;
    setCutsceneActive(false);
    if (!snap) return;
    restoreCataclysmObjects(snap);
    setIsAnamorphic(snap.wasAnamorphic);
    setIsPhotoMode(snap.wasPhoto);
    isPhotoModeRef.current = snap.wasPhoto;
    setCameraMode(snap.cameraMode);
    cameraModeRef.current = snap.cameraMode;
    cameraOffsetRef.current.copy(snap.cameraOffset);
    camTransitionActiveRef.current = snap.cameraTransition;
    camTransitionOffsetRef.current.copy(snap.transitionOffset);
    const camera = cameraRef.current, controls = controlsRef.current;
    if (camera) {
      camera.position.copy(snap.cameraPosition); camera.quaternion.copy(snap.cameraQuaternion); camera.up.copy(snap.cameraUp);
      camera.fov = snap.cameraFov; camera.near = snap.cameraNear; camera.far = snap.cameraFar;
      camera.updateProjectionMatrix();
    }
    if (controls) {
      controls.target.copy(snap.controlsTarget); controls.enabled = snap.controlsEnabled; controls.enablePan = snap.controlsPan;
    }
  };

  // Keyboard listeners for H (UI toggle), P (Photo Mode), WASD + Arrows (Free fly)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore shortcuts if typing in an input
      if (cutsceneRef.current.active) {
        if (e.code === 'Escape') { e.preventDefault(); handleRestoreSystem(); }
        return;
      }
      const element = e.target as HTMLElement | null;
      if (element?.closest?.('input,textarea,select,[contenteditable=true]')) return;
      if(element?.closest?.('button,a')&&(e.code==='Space'||e.code==='Enter'))return;
      if(isMusicModalOpenRef.current && cameraModeRef.current==='SURFACE')return;

      if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
      if (cameraModeRef.current === 'SURFACE' && e.code.startsWith('Arrow')) e.preventDefault();
      if(cameraModeRef.current==='CINEMATIC'&&['Space','ArrowRight','BracketRight','ArrowLeft','BracketLeft','Escape'].includes(e.code)){
        e.preventDefault();if(e.code==='Space')setCinemaPaused(!cinemaAutoPausedRef.current);else if(e.code==='Escape')exitCinema();else nextCinemaShot(e.code==='ArrowRight'||e.code==='BracketRight'?1:-1);return;
      }
      if(cameraModeRef.current==='SURFACE'&&selectedBodyIdRef.current==='earth'){
        if(e.code==='KeyI'){e.preventDefault();if(!e.repeat)changeInventoryOpen(!earthInventoryOpenRef.current);return;}
        if(/^Digit[1-4]$/.test(e.code)||/^Numpad[1-4]$/.test(e.code)){
          e.preventDefault();if(!e.repeat){
            const slot=Number(e.code.slice(-1))-1;
            const owned=['water','ration','berries','lantern'].filter(id=>isEarthItemId(id)&&(earthInventoryRef.current.items[id]??0)>0);
            const id=owned[slot];if(id){selectEarthInventoryItem(id);audioRef.current?.playHoloClick();}
          }return;
        }
        if(e.code==='KeyQ'){
          e.preventDefault();if(!e.repeat){
            const state=earthInventoryRef.current;
            const selected=earthInventorySelectedRef.current;
            const id=isEarthItemId(selected)&&(state.items[selected]??0)>0?selected:['water','ration','berries','lantern'].find(key=>isEarthItemId(key)&&(state.items[key]??0)>0);
            if(id)useInventoryItem(id);else{showEarthNotice('Nenhum suprimento utilizável.');audioRef.current?.playEarthDenied();}
          }return;
        }
        if(earthInventoryOpenRef.current){if(e.code==='Escape'){e.preventDefault();changeInventoryOpen(false);}return;}
        if(e.code==='KeyE'){e.preventDefault();if(!e.repeat)interactEarth();return;}
      }
      if (e.code === 'KeyH') {
        toggleUi();
      } else if (e.code === 'KeyP') {
        setIsPhotoMode(prev => {
          const next = !prev;
          isPhotoModeRef.current = next;
          return next;
        });
      } else if (e.code === 'KeyL') {
        setActiveTab(prev => (prev === 'LIGHTING' ? 'SYSTEM' : 'LIGHTING'));
        audioRef.current?.playHoloClick();
      } else if (e.code === 'KeyC' && cameraModeRef.current !== 'FREE' && cameraModeRef.current !== 'SURFACE') {
        setShowLyrics(prev => !prev);
      } else if (e.code === 'KeyV' && cameraModeRef.current === 'SURFACE') {
        e.preventDefault();
        if(selectedBodyIdRef.current==='earth')changeEarthView(cycleEarthView(earthViewModeRef.current));
        else toggleSurfacePointerLock();
      } else if(e.code==='KeyF'&&cameraModeRef.current==='SURFACE'&&selectedBodyIdRef.current==='earth'){
        e.preventDefault();toggleSurfacePointerLock();
      } else if (e.code === 'Space' && cameraModeRef.current === 'SURFACE') {
        e.preventDefault();
        triggerSurfaceJump();
      } else if (e.code === 'Space' && cameraModeRef.current !== 'FREE') {
        e.preventDefault();
        setIsPaused(prev => !prev);
        audioRef.current?.playHoloClick();
      } else if ((e.code === 'ArrowRight' || e.code === 'BracketRight') && cameraModeRef.current !== 'FREE' && cameraModeRef.current !== 'SURFACE' && !cutsceneRef.current.active) {
        const idx = CELESTIAL_DATA.findIndex(b => b.id === selectedBodyIdRef.current);
        const next = CELESTIAL_DATA[(idx + 1 + CELESTIAL_DATA.length) % CELESTIAL_DATA.length];
        handleSelectPlanet(next.id, true);
        audioRef.current?.playHoloClick();
      } else if ((e.code === 'ArrowLeft' || e.code === 'BracketLeft') && cameraModeRef.current !== 'FREE' && cameraModeRef.current !== 'SURFACE' && !cutsceneRef.current.active) {
        const idx = CELESTIAL_DATA.findIndex(b => b.id === selectedBodyIdRef.current);
        const prev = CELESTIAL_DATA[(idx - 1 + CELESTIAL_DATA.length) % CELESTIAL_DATA.length];
        handleSelectPlanet(prev.id, true);
        audioRef.current?.playHoloClick();
      } else if (e.code === 'KeyR' && cameraModeRef.current === 'SURFACE') {
        resetSurfaceWalker();
      } else if (e.code === 'Escape') {
        if (document.pointerLockElement === canvasRef.current) {
          document.exitPointerLock?.();
          return;
        }
        if(cameraModeRef.current==='SURFACE'&&performance.now()-surfaceLockReleasedAtRef.current<250)return;
        if (isPhotoModeRef.current) {
          setIsPhotoMode(false);
          isPhotoModeRef.current = false;
        } else if (cameraModeRef.current !== 'ORBITAL' && cameraModeRef.current !== 'CUTSCENE') {
          handleChangeCameraMode('ORBITAL');
        }
      }
      freeFlyRef.current.keys[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      freeFlyRef.current.keys[e.code] = false;
    };

    const releaseMovement = () => {
      clearScooterControls();
      freeFlyRef.current.keys = {};
      touchMoveRef.current = { x: 0, y: 0 };
      touchSprintRef.current = false;
      setTouchSprintActive(false);
      surfaceCrouchRef.current = false;
      setSurfaceCrouchActive(false);
      surfaceJumpQueuedRef.current = false;
      surfacePointersRef.current.clear();
      surfacePinchDistRef.current = null;
      surfaceDragRef.current.active=false;
    };
    window.addEventListener('blur', releaseMovement);
    document.addEventListener('visibilitychange', releaseMovement);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('blur', releaseMovement);
      document.removeEventListener('visibilitychange', releaseMovement);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Three.js Mount & Animation Loop
  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;

    // Scene & subtle cosmic depth fog (calibrated so deep galaxies/nebulae stay vivid)
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000103, 0.000024);
    sceneRef.current = scene;

    // Camera (extended far clip 75000 for deep-space clarity from planetary surfaces)
    const camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.5,
      75000
    );
    camera.position.set(0, 450, 1400);
    cameraRef.current = camera;

    // Construct the real WebGL2 context first: a probe on this canvas would lock
    // context attributes before Three.js can select them. Photo capture renders
    // synchronously before copying the canvas, so no permanent buffer is needed.
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });
    const gl = renderer.getContext();
    const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererStr = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glRendererStr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Only Earth enables a bounded shadow map. Orbit, cinema and other worlds
    // keep their existing lighting and GPU budget.
    renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.shadowMap.enabled=false;renderer.shadowMap.autoUpdate=true;
    renderer.setSize(window.innerWidth, window.innerHeight);
    let qualityScale = 1;
    let earthScale=1;
    let cinemaScale=1;let lastResolutionKey='';
    renderer.setPixelRatio(qualityPixelRatio(graphicsQualityRef.current, window.devicePixelRatio, window.innerWidth, window.innerHeight, isSoftwareGl));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = toneMappingExp;
    rendererRef.current = renderer;

    // Subtle procedural PMREM environment reflections for realistic planetary surfaces & rings
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.22;
    pmremGenerator.dispose();

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.maxDistance = 11500;
    controls.minDistance = getBodySafeCameraRadius(selectedBodyIdRef.current);
    // Cancel scripted camera glides immediately when the user takes manual control
    controls.addEventListener('start', () => {
      cameraOffsetRef.current.set(0, 0, 0);
      camTransitionActiveRef.current = false;
    });
    controlsRef.current = controls;

    // Calibrated Solar Lighting
    const sunLight = new THREE.PointLight(0xfff8eb, sunIntensity, sunDistance, sunDecay);
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    const ambientLight = new THREE.AmbientLight(0x0e1728, ambientIntensity);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const rimLight = new THREE.DirectionalLight(0x3868aa, rimIntensity);
    rimLight.position.set(0, 1000, 500);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const hemiLight = new THREE.HemisphereLight(0x1a2639, 0x050a12, hemiIntensity);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    // Rich Deep-Space Environment: Milky Way shader dome, twinkling spectral starfield,
    // distant spiral galaxies, solar wind stream, icy comets, and reusable beat-reactive explosions
    const deepSpaceEnv = createDeepSpaceEnvironment(scene, isSoftwareGl);
    deepSpaceEnvRef.current = deepSpaceEnv;
    starFieldRef.current = deepSpaceEnv.starField;
    nebulaMaterialsRef.current = [];

    // Real-scene translucent atmospheric horizon rig for true 1st-person surface mode
    const realSurface = createRealSurfaceHorizon(scene, SURFACE_PROFILES.earth,{softwareGl:isSoftwareGl});
    realSurfaceRef.current = realSurface;
    let earthAvatar:ReturnType<typeof createEarthAvatar>|null=null;
    let earthCollectables:ReturnType<typeof createEarthCollectables>|null=null;
    let earthScooter:ReturnType<typeof createEarthScooter>|null=null;

    // Belts (Asteroid & Kuiper) with soft circular sprites & natural rock/ice color variation
    const makeBelt = (
      count: number,
      rIn: number,
      rOut: number,
      baseHex: number,
      altHex: number,
      sz: number,
      spreadY: number
    ) => {
      const geo = new THREE.BufferGeometry();
      const bPos = new Float32Array(count * 3);
      const bCol = new Float32Array(count * 3);
      const cA = new THREE.Color(baseHex);
      const cB = new THREE.Color(altHex);
      const cMix = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const r = THREE.MathUtils.randFloat(rIn, rOut);
        const a = Math.random() * Math.PI * 2;
        bPos[i * 3] = Math.cos(a) * r;
        bPos[i * 3 + 1] = THREE.MathUtils.randFloatSpread(spreadY);
        bPos[i * 3 + 2] = Math.sin(a) * r;
        cMix.lerpColors(cA, cB, Math.random());
        bCol[i * 3] = cMix.r;
        bCol[i * 3 + 1] = cMix.g;
        bCol[i * 3 + 2] = cMix.b;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
      return new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          map: deepSpaceEnv.softCircleTexture,
          vertexColors: true,
          size: sz,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        })
      );
    };

    const asteroidBelt = makeBelt(isSoftwareGl ? 2200 : 4200, 285, 345, 0x8b7e72, 0xc2b29f, 3.2, 16);
    scene.add(asteroidBelt);
    asteroidBeltRef.current = asteroidBelt;

    // 3D Faceted Rocky Asteroids (InstancedMesh) for tangible mid-belt depth
    const rockCount = isSoftwareGl ? 140 : 320;
    const rockGeo = new THREE.IcosahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true
    });
    const asteroidRocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    asteroidRocks.name = 'asteroid-belt-rocks';
    const rockDummy = new THREE.Object3D();
    const rockColor = new THREE.Color();
    for (let i = 0; i < rockCount; i++) {
      const r = THREE.MathUtils.randFloat(288, 342);
      const a = Math.random() * Math.PI * 2;
      rockDummy.position.set(
        Math.cos(a) * r,
        THREE.MathUtils.randFloatSpread(12),
        Math.sin(a) * r
      );
      rockDummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const baseS = THREE.MathUtils.randFloat(0.55, 2.1);
      rockDummy.scale.set(
        baseS * THREE.MathUtils.randFloat(0.75, 1.35),
        baseS * THREE.MathUtils.randFloat(0.65, 1.2),
        baseS * THREE.MathUtils.randFloat(0.75, 1.35)
      );
      rockDummy.updateMatrix();
      asteroidRocks.setMatrixAt(i, rockDummy.matrix);
      rockColor.setHSL(
        THREE.MathUtils.randFloat(0.06, 0.11),
        THREE.MathUtils.randFloat(0.08, 0.24),
        THREE.MathUtils.randFloat(0.32, 0.62)
      );
      asteroidRocks.setColorAt(i, rockColor);
    }
    asteroidRocks.instanceMatrix.needsUpdate = true;
    if (asteroidRocks.instanceColor) asteroidRocks.instanceColor.needsUpdate = true;
    asteroidRocks.computeBoundingSphere();
    scene.add(asteroidRocks);
    asteroidRocksRef.current = asteroidRocks;

    const kuiperBelt = makeBelt(isSoftwareGl ? 2600 : 5200, 1050, 1290, 0x5caed4, 0xbfe8fa, 3.8, 28);
    scene.add(kuiperBelt);
    kuiperBeltRef.current = kuiperBelt;

    // Supernova FX Group
    const supernovaGroup = new THREE.Group();
    scene.add(supernovaGroup);

    // Rogue Collider (hyperdense dark star with glowing plasma corona & accretion ring)
    const colGeo = new THREE.SphereGeometry(18, 32, 32);
    const colMat = new THREE.MeshBasicMaterial({ color: 0x090014 });
    const rogueCollider = new THREE.Mesh(colGeo, colMat);
    const colHalo = new THREE.Mesh(
      new THREE.SphereGeometry(26, 24, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff2288,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const colRing = new THREE.Mesh(
      new THREE.RingGeometry(24, 46, 64),
      new THREE.MeshBasicMaterial({
        color: 0xff88dd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    colRing.rotation.x = Math.PI / 2.4;
    rogueCollider.add(colHalo);
    rogueCollider.add(colRing);
    rogueCollider.visible = false;
    supernovaGroup.add(rogueCollider);
    rogueColliderRef.current = rogueCollider;

    // Black Hole Singularity Group (Event Horizon + Einstein Photon Ring + Relativistic Accretion Disk)
    const bhGroup = new THREE.Group();
    bhGroup.name = 'black-hole-singularity';
    bhGroup.visible = false;
    const bhHorizon = new THREE.Mesh(
      new THREE.SphereGeometry(23, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    const bhPhotonRing = new THREE.Mesh(
      new THREE.RingGeometry(23.5, 28.5, 96),
      new THREE.MeshBasicMaterial({
        color: 0x9ceeff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    bhPhotonRing.rotation.x = Math.PI * 0.08;
    const accretionMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uIntensity: { value: 0.0 }
      },
      vertexShader: BlackHoleAccretionShader.vertexShader,
      fragmentShader: BlackHoleAccretionShader.fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const accretionDisk = new THREE.Mesh(new THREE.RingGeometry(22, 190, 128, 8), accretionMat);
    accretionDisk.rotation.x = Math.PI / 2.25;
    bhGroup.add(bhHorizon);
    bhGroup.add(bhPhotonRing);
    bhGroup.add(accretionDisk);
    supernovaGroup.add(bhGroup);
    blackHoleGroupRef.current = bhGroup;
    accretionMatRef.current = accretionMat;

    // Cataclysm particle fields, shell filaments, hot ejecta and nebula are
    // created once and GPU-animated by the independent cinematic FX module.
    const cosmicFx = createCosmicExplosionFX(supernovaGroup, { softwareGl: isSoftwareGl });
    cosmicFxRef.current = cosmicFx;

    // Sun with Dual-Scale Domain-Warped Convection, 3D Prominence Loops & Multi-Layer Volumetric Corona
    const sunData = CELESTIAL_DATA[0];
    const initialPreset = STELLAR_COLOR_PRESETS[0];
    sunPresetScaleRef.current = initialPreset.coronaScale;
    sunProminenceOpacityRef.current = initialPreset.prominenceOpacity;
    const sunUniforms = {
      time: { value: 0 },
      uSolarShear: { value: 0 },
      sunTint: { value: new THREE.Vector3(...initialPreset.tint) },
      uCoreColor: { value: new THREE.Vector3(...initialPreset.coreColor) },
      uRimColor: { value: new THREE.Vector3(...initialPreset.rimColor) },
      uGranuleScale: { value: initialPreset.granuleScale },
      uTurbulenceSpeed: { value: initialPreset.turbulenceSpeed },
      uSpotCoverage: { value: initialPreset.spotCoverage },
      uFlareActivity: { value: initialPreset.flareActivity },
      uAudioBoost: { value: 0 }
    };
    sunUniformsRef.current = sunUniforms;

    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(sunData.radius, 72, 72),
      new THREE.ShaderMaterial({
        uniforms: sunUniforms,
        vertexShader: SunShader.vertexShader,
        fragmentShader: SunShader.fragmentShader
      })
    );
    sunMesh.name = 'sun-photosphere';
    sunMesh.rotation.order='ZYX';
    sunMesh.rotation.z=THREE.MathUtils.degToRad(sunData.axialTilt);
    scene.add(sunMesh);
    sunMeshRef.current = sunMesh;

    const coronaMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        coronaColor: { value: new THREE.Color(initialPreset.coronaColor) },
        uStreamerContrast: { value: initialPreset.streamerContrast },
        uOpacityScale: { value: 0.92 },
        uAudioBoost: { value: 0 }
      },
      vertexShader: SunCoronaShader.vertexShader,
      fragmentShader: SunCoronaShader.fragmentShader,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });
    const coronaMesh = new THREE.Mesh(
      new THREE.SphereGeometry(sunData.radius * 1.38, 56, 56),
      coronaMat
    );
    coronaMesh.name = 'sun-inner-corona';
    sunMesh.add(coronaMesh);
    coronaMeshRef.current = coronaMesh;

    // Outer volumetric corona veil for layered atmospheric depth without blowing out exposure
    const outerCoronaMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        coronaColor: { value: new THREE.Color(initialPreset.coronaColor) },
        uStreamerContrast: { value: initialPreset.streamerContrast * 0.85 },
        uOpacityScale: { value: 0.34 },
        uAudioBoost: { value: 0 }
      },
      vertexShader: SunCoronaShader.vertexShader,
      fragmentShader: SunCoronaShader.fragmentShader,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });
    const outerCoronaMesh = new THREE.Mesh(
      new THREE.SphereGeometry(sunData.radius * 2.15, 48, 48),
      outerCoronaMat
    );
    outerCoronaMesh.name = 'sun-outer-corona';
    sunMesh.add(outerCoronaMesh);
    outerCoronaMeshRef.current = outerCoronaMesh;

    // Animated boiling chromosphere spicule limb shell (breaks up smooth spherical edge!)
    const chromoMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTurbulenceSpeed: { value: initialPreset.turbulenceSpeed },
        uRimColor: { value: new THREE.Color(...initialPreset.rimColor) },
        uCoreColor: { value: new THREE.Color(...initialPreset.coreColor) },
        uFlareActivity: { value: initialPreset.flareActivity },
        uAudioBoost: { value: 0 }
      },
      vertexShader: SunChromosphereShader.vertexShader,
      fragmentShader: SunChromosphereShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const chromoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(sunData.radius * 1.012, isSoftwareGl ? 48 : 72, isSoftwareGl ? 48 : 72),
      chromoMat
    );
    chromoMesh.name = 'sun-chromosphere';
    sunMesh.add(chromoMesh);
    sunChromosphereMatRef.current = chromoMat;

    // Silky infinite radial glow sprite (exponential falloff to zero so there is never a hard halo edge)
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 256;
    haloCanvas.height = 256;
    const hCtx = haloCanvas.getContext('2d');
    if (hCtx) {
      const grad = hCtx.createRadialGradient(128, 128, 10, 128, 128, 128);
      grad.addColorStop(0.0, 'rgba(255, 252, 240, 0.58)');
      grad.addColorStop(0.22, 'rgba(255, 224, 168, 0.30)');
      grad.addColorStop(0.48, 'rgba(255, 168, 86, 0.11)');
      grad.addColorStop(0.75, 'rgba(255, 120, 48, 0.03)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      hCtx.fillStyle = grad;
      hCtx.fillRect(0, 0, 256, 256);
    }
    const haloTex = new THREE.CanvasTexture(haloCanvas);
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: new THREE.Color(initialPreset.coronaColor),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.name = 'sun-radial-halo';
    haloSprite.scale.setScalar(sunData.radius * 5.2);
    sunMesh.add(haloSprite);
    sunHaloSpriteRef.current = haloSprite;

    // 3D Magnetic Solar Prominence Arch Loops anchored to active solar latitudes
    const promGroup = new THREE.Group();
    promGroup.name = 'sun-prominence-loops';
    const promMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(initialPreset.coronaColor) },
        uHotColor: { value: new THREE.Color(...initialPreset.coreColor) },
        uOpacity: { value: initialPreset.prominenceOpacity },
        uSpeed: { value: initialPreset.turbulenceSpeed }
      },
      vertexShader: SolarProminenceShader.vertexShader,
      fragmentShader: SolarProminenceShader.fragmentShader,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });
    sunProminenceMatRef.current = promMat;

    const loopCount = isSoftwareGl ? 6 : 9;
    const baseR = sunData.radius * 0.96;
    for (let li = 0; li < loopCount; li++) {
      const lon = (li / loopCount) * Math.PI * 2 + (li % 2) * 0.25;
      const lat = ((li % 3) - 1) * 0.28 + (li % 2 === 0 ? 0.14 : -0.14);
      const span = 0.22 + (li % 3) * 0.08;
      const archH = sunData.radius * (0.19 + (li % 4) * 0.065);
      const tilt = ((li % 2 === 0 ? 1 : -1) * 0.25);

      const dir = (phiOffset: number, height: number) => {
        const th = lon + phiOffset;
        const la = lat + Math.sin(phiOffset * 2.0) * tilt;
        const r = baseR + height;
        return new THREE.Vector3(
          r * Math.cos(la) * Math.cos(th),
          r * Math.sin(la),
          r * Math.cos(la) * Math.sin(th)
        );
      };

      const curve = new THREE.CatmullRomCurve3([
        dir(-span, -0.9),
        dir(-span * 0.58, archH * 0.76),
        dir(0, archH),
        dir(span * 0.58, archH * 0.76),
        dir(span, -0.9)
      ]);
      const primaryRadius = 0.58 + (li % 3) * 0.22;
      const tubeGeo = new THREE.TubeGeometry(curve, 28, primaryRadius, 8, false);
      const loopMesh = new THREE.Mesh(tubeGeo, promMat);
      promGroup.add(loopMesh);

      // Twisted sibling flux-rope strand for authentic braided magnetic prominence anatomy
      const subSpan = span * 0.82;
      const subH = archH * (0.68 + (li % 2) * 0.18);
      const subCurve = new THREE.CatmullRomCurve3([
        dir(-subSpan, -0.9),
        dir(-subSpan * 0.52, subH * 0.82),
        dir(0.03, subH),
        dir(subSpan * 0.52, subH * 0.72),
        dir(subSpan, -0.9)
      ]);
      const subTube = new THREE.TubeGeometry(subCurve, 22, primaryRadius * 0.52, 6, false);
      promGroup.add(new THREE.Mesh(subTube, promMat));
    }
    sunMesh.add(promGroup);
    sunProminencesRef.current = promGroup;

    planetsMapRef.current.set('sun', { mesh: sunMesh, data: sunData, orbitAngle: 0 });

    // Planets
    for (let i = 1; i < CELESTIAL_DATA.length; i++) {
      const p = CELESTIAL_DATA[i];
      const pivot = new THREE.Group();
      scene.add(pivot);
      pivot.rotation.x = THREE.MathUtils.degToRad(p.inclination);

      let pMat: THREE.MeshStandardMaterial;
      if (p.id === 'mercury') {
        const rocky=createRockyPlanetTextures('mercury');
        pMat = new THREE.MeshStandardMaterial({...rocky,bumpScale:p.radius*.0055,roughness:.88,metalness:0});
      } else if (p.id === 'venus') {
        pMat = new THREE.MeshStandardMaterial({ map: TextureGen.createVenus(), roughness: 0.35 });
      } else if (p.id === 'earth') {
        pMat = new THREE.MeshStandardMaterial({
          map: TextureGen.createEarth(),
          roughnessMap: TextureGen.createEarthSpecular(),
          bumpMap: TextureGen.createEarthBump(),
          bumpScale: 0.65,
          roughness: 0.42,
          metalness: 0.12
        });
      } else if (p.id === 'mars') {
        const rocky=createRockyPlanetTextures('mars');
        pMat = new THREE.MeshStandardMaterial({...rocky,bumpScale:p.radius*.0055,roughness:.88,metalness:0});
      } else if (p.id === 'jupiter') {
        pMat = new THREE.MeshStandardMaterial({ map: TextureGen.createJupiter(), roughness: 0.6 });
      } else if (p.id === 'saturn') {
        pMat = new THREE.MeshStandardMaterial({ map: TextureGen.createSaturn(), roughness: 0.65 });
      } else if (p.id === 'uranus') {
        pMat = new THREE.MeshStandardMaterial({ map: TextureGen.createUranus(), roughness: 0.3 });
      } else if (p.id === 'neptune') {
        pMat = new THREE.MeshStandardMaterial({ map: TextureGen.createNeptune(), roughness: 0.3 });
      } else if (p.id === 'pluto') {
        const rocky=createRockyPlanetTextures('pluto');
        pMat = new THREE.MeshStandardMaterial({...rocky,bumpScale:p.radius*.0055,roughness:.88,metalness:0});
      } else {
        pMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85 });
      }

      // Hierarchy eliminates Euler wobble and decouples satellites/probes from planet spin:
      // pRoot (orbital anchor, no rotation) -> pTiltGroup (fixed obliquity on Z) -> pMesh (pure Y axial spin)
      const pRoot = new THREE.Group();
      pRoot.name = `planet-${p.id}`;
      const pTiltGroup = new THREE.Group();
      pTiltGroup.name = `tilt-${p.id}`;
      pTiltGroup.rotation.z = THREE.MathUtils.degToRad(p.axialTilt);
      pRoot.add(pTiltGroup);

      // Stream in real photographic NASA texture maps asynchronously with max anisotropy
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      if(pMat.map)pMat.map.anisotropy=maxAniso;
      if(pMat.bumpMap)pMat.bumpMap.anisotropy=maxAniso;
      if(pMat.roughnessMap)pMat.roughnessMap.anisotropy=maxAniso;
      loadRealPlanetTexture(p.id, ({ map, normal, specular, clouds, night }) => {
        map.anisotropy = maxAniso;
        pMat.map = map;
        if(['mercury','mars','pluto'].includes(p.id))pMat.bumpScale=p.radius*.0025;
        if (normal) {
          normal.anisotropy = maxAniso;
          pMat.normalMap = normal;
          pMat.normalScale = new THREE.Vector2(0.95, 0.95);
        }
        if (specular) {
          specular.anisotropy = maxAniso;
          pMat.roughnessMap = specular;
        }
        pMat.needsUpdate = true;

        if (p.id === 'earth') {
          if (clouds) {
            clouds.anisotropy = maxAniso;
            const cldMesh = pRoot.getObjectByName('earth-clouds') as THREE.Mesh;
            if (cldMesh && cldMesh.material instanceof THREE.MeshStandardMaterial) {
              cldMesh.material.map = clouds;
              cldMesh.material.transparent = true;
              cldMesh.material.blending = THREE.NormalBlending;
              cldMesh.material.opacity = 0.88;
              cldMesh.material.needsUpdate = true;
            }
          }
          if (night) {
            const nightMesh = pRoot.getObjectByName('earth-night-lights') as THREE.Mesh;
            if (nightMesh && nightMesh.material instanceof THREE.ShaderMaterial) {
              nightMesh.material.uniforms.tNightLights.value = night;
            }
          }
        }
      });

      // Earth has ultra-high tessellation (128x128) for razor-sharp horizon curvature, coastlines and terrain
      const sphereSegments = p.id === 'earth' ? 128 : 48;
      const pOblate = getPlanetOblateness(p.id);
      const pMesh = new THREE.Mesh(new THREE.SphereGeometry(p.radius, sphereSegments, sphereSegments), pMat);
      pMesh.scale.set(1, pOblate, 1);
      pMesh.name = `surface-${p.id}`;
      pTiltGroup.add(pMesh);

      // Differential atmospheric super-rotation shells (Venus 4-day cloud deck + gas-giant equatorial jetstreams)
      if (p.id === 'venus' || p.id === 'jupiter' || p.id === 'saturn' || p.id === 'neptune') {
        const bandCanvas = document.createElement('canvas');
        bandCanvas.width = 512;
        bandCanvas.height = 256;
        const bCtx = bandCanvas.getContext('2d');
        if (bCtx) {
          bCtx.clearRect(0, 0, 512, 256);
          const streakCount = p.id === 'venus' ? 46 : p.id === 'jupiter' ? 38 : 28;
          for (let s = 0; s < streakCount; s++) {
            const seed = (s * 73.13 + p.radius * 19.7) % 1;
            const y = 26 + ((s / streakCount) * 204);
            const eqWeight = Math.sin((y / 256) * Math.PI);
            const h = (p.id === 'venus' ? 10 : 5) + (seed * 12);
            const alpha = (p.id === 'venus' ? 0.16 : 0.085) * (0.35 + eqWeight * 0.65);
            const tint =
              p.id === 'venus'
                ? `rgba(255, 224, 152, ${alpha.toFixed(3)})`
                : p.id === 'jupiter'
                ? s % 2 === 0
                  ? `rgba(246, 214, 178, ${alpha.toFixed(3)})`
                  : `rgba(196, 128, 76, ${alpha.toFixed(3)})`
                : p.id === 'saturn'
                ? `rgba(248, 228, 172, ${alpha.toFixed(3)})`
                : `rgba(130, 195, 255, ${alpha.toFixed(3)})`;
            const grad = bCtx.createLinearGradient(0, y, 512, y);
            const startX = (s * 97) % 512;
            const p1 = (startX % 512) / 512;
            grad.addColorStop(0, 'rgba(0,0,0,0)');
            grad.addColorStop(Math.max(0.05, Math.min(0.45, p1)), tint);
            grad.addColorStop(Math.max(0.55, Math.min(0.95, (p1 + 0.38) % 1)), tint);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            bCtx.fillStyle = grad;
            bCtx.fillRect(0, y - h * 0.5, 512, h);
          }
          // Seamless wispy curls so rotation speed is immediately readable up close
          for (let w = 0; w < 18; w++) {
            const wx = ((w * 137) % 512);
            const wy = 48 + ((w * 43) % 160);
            const rw = 26 + (w % 4) * 14;
            const rh = 4 + (w % 3) * 2.5;
            const rGrad = bCtx.createRadialGradient(wx, wy, 1, wx, wy, rw);
            const wCol = p.id === 'neptune' ? '185, 225, 255' : '255, 240, 205';
            rGrad.addColorStop(0, `rgba(${wCol}, ${p.id === 'venus' ? 0.22 : 0.14})`);
            rGrad.addColorStop(1, `rgba(${wCol}, 0)`);
            bCtx.fillStyle = rGrad;
            bCtx.beginPath();
            bCtx.ellipse(wx, wy, rw, rh, 0, 0, Math.PI * 2);
            bCtx.fill();
          }
        }
        const bandTex = new THREE.CanvasTexture(bandCanvas);
        bandTex.wrapS = THREE.RepeatWrapping;
        bandTex.anisotropy = maxAniso;
        const bandScale = p.id === 'venus' ? 1.012 : 1.008;
        const bandMesh = new THREE.Mesh(
          new THREE.SphereGeometry(p.radius * bandScale, 48, 32),
          new THREE.MeshStandardMaterial({
            map: bandTex,
            transparent: true,
            opacity: p.id === 'venus' ? 0.85 : 0.72,
            roughness: 0.9,
            metalness: 0.0,
            depthWrite: false
          })
        );
        bandMesh.scale.set(1, pOblate, 1);
        bandMesh.name = p.id === 'venus' ? 'venus-super-clouds' : `${p.id}-jetstream`;
        pTiltGroup.add(bandMesh);
      }

      // Atmospheric Scattering Fresnel Glow (Rayleigh/Mie approximation)
      const atmosphereConfig: Record<string, { color: number; coef: number; power: number; intensity: number; scale: number }> = {
        venus: { color: 0xffcc55, coef: 0.82, power: 2.2, intensity: 1.1, scale: 1.16 },
        mars: { color: 0xdd6644, coef: 0.65, power: 3.2, intensity: 0.65, scale: 1.09 },
        jupiter: { color: 0xd99557, coef: 0.78, power: 2.5, intensity: 0.85, scale: 1.10 },
        saturn: { color: 0xd4ba7a, coef: 0.75, power: 2.6, intensity: 0.8, scale: 1.09 },
        uranus: { color: 0x5ce6ea, coef: 0.85, power: 2.4, intensity: 1.0, scale: 1.14 },
        neptune: { color: 0x2455ff, coef: 0.88, power: 2.3, intensity: 1.15, scale: 1.15 }
      };

      const atmo = atmosphereConfig[p.id];
      if (atmo) {
        const atmoMat = new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color(atmo.color) },
            uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
            uCoefficient: { value: atmo.coef },
            uPower: { value: atmo.power },
            uIntensity: { value: atmo.intensity }
          },
          vertexShader: AtmosphereShader.vertexShader,
          fragmentShader: AtmosphereShader.fragmentShader,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false
        });
        const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(p.radius * atmo.scale, 40, 40), atmoMat);
        atmoMesh.scale.set(1, pOblate, 1);
        atmoMesh.name = `${p.id}-atmosphere`;
        pTiltGroup.add(atmoMesh);
      }

      // Earth Enhanced 3D Model: Cloud System & Seamless Rayleigh Limb Glow (ZERO ring around Earth)
      if (p.id === 'earth') {
        // Atmospheric cloud sphere with independent rotation, realistic NormalBlending and surface-hugging radius
        const cld = new THREE.Mesh(
          new THREE.SphereGeometry(p.radius * 1.006, 128, 128),
          new THREE.MeshStandardMaterial({
            map: TextureGen.createClouds(),
            transparent: true,
            opacity: 0.88,
            roughness: 0.95,
            metalness: 0.0,
            blending: THREE.NormalBlending,
            depthWrite: false
          })
        );
        cld.name = 'earth-clouds';
        pTiltGroup.add(cld);

        // Seamless Single-Layer Rayleigh Scattering Limb Glow (hugs horizon at 1.045x, fades to 0 at edge)
        const earthAtmoMat = new THREE.ShaderMaterial({
          uniforms: {
            uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
            uAtmoColor: { value: new THREE.Color(0x2898ff) },
            uTwilightColor: { value: new THREE.Color(0xeb6a38) },
            uIntensity: { value: 1.08 },
            uPower: { value: 2.15 },
            uTime: { value: 0 }
          },
          vertexShader: EarthAtmosphereShader.vertexShader,
          fragmentShader: EarthAtmosphereShader.fragmentShader,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false
        });
        const outerAtmoMesh = new THREE.Mesh(
          new THREE.SphereGeometry(p.radius * 1.045, 128, 128),
          earthAtmoMat
        );
        outerAtmoMesh.name = 'earth-outer-atmosphere';
        pTiltGroup.add(outerAtmoMesh);

        // Earth Night Lights (illuminates golden metropolis clusters exclusively on the night hemisphere)
        const nightLightsMat = new THREE.ShaderMaterial({
          uniforms: {
            tNightLights: { value: TextureGen.createEarthNight() },
            uSunPosition: { value: new THREE.Vector3(0, 0, 0) }
          },
          vertexShader: EarthNightShader.vertexShader,
          fragmentShader: EarthNightShader.fragmentShader,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false
        });
        const nightLightsMesh = new THREE.Mesh(
          new THREE.SphereGeometry(p.radius * 1.002, 128, 128),
          nightLightsMat
        );
        nightLightsMesh.name = 'earth-night-lights';
        pMesh.add(nightLightsMesh);

        // Moon (Lua) - Real photographic NASA crater texture, natural satellite demonstration of cosmic scale
        const moonPivot = new THREE.Group();
        moonPivot.name = 'moon-pivot';
        pRoot.add(moonPivot);
        moonPivotRef.current = moonPivot;

        // In astronomical reality, Moon is ~30 Earth diameters away (60 Earth radii).
        // For visual cosmos immersion, distance 18.5 (~8.4 Earth radii) perfectly shows the vast emptiness of space.
        const moonDist = 18.5;
        const moonRadius = 0.60; // Real physical ratio: ~27% of Earth's radius
        const moonGeo = new THREE.SphereGeometry(moonRadius, 64, 64);
        const moonMat = new THREE.MeshStandardMaterial({
          map: TextureGen.createMoon(),
          roughnessMap: TextureGen.createMoonRoughness(),
          roughness: 0.92,
          bumpMap: TextureGen.createMoonBump(),
          bumpScale: 0.16
        });
        const moonMesh = new THREE.Mesh(moonGeo, moonMat);
        moonMesh.name = 'earth-moon';
        moonMesh.position.set(moonDist, 0, 0);
        moonMesh.rotation.y = Math.PI / 4;
        moonPivot.add(moonMesh);
        moonMeshRef.current = moonMesh;

        // Register Moon as an interactive celestial body in planetsMapRef
        planetsMapRef.current.set('moon', {
          mesh: moonMesh,
          pivot: moonPivot,
          data: MOON_DATA,
          orbitAngle: 0
        });

        // Asynchronously load real NASA photographic Lunar map (Apollo / LRO 1024)
        loadRealPlanetTexture('moon', ({ map }) => {
          map.anisotropy = renderer.capabilities.getMaxAnisotropy();
          moonMat.map = map;
          moonMat.needsUpdate = true;
        });

        // Faint Moon Orbit Line around Earth
        const moonOrbitPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 128; k++) {
          const a = (k / 128) * Math.PI * 2;
          moonOrbitPts.push(new THREE.Vector3(moonDist * Math.cos(a), 0, moonDist * Math.sin(a)));
        }
        const moonOrbitGeo = new THREE.BufferGeometry().setFromPoints(moonOrbitPts);
        const moonOrbitMat = new THREE.LineBasicMaterial({
          color: 0x88ccff,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending
        });
        const moonOrbitLine = new THREE.LineLoop(moonOrbitGeo, moonOrbitMat);
        moonOrbitLine.name = 'moon-orbit-line';
        pRoot.add(moonOrbitLine);

        // International Space Station (ISS / EEI)
        // Orbits at 400 km altitude (barely 1.038x Earth radius), with 51.6° real orbital inclination
        const issPivot = new THREE.Group();
        issPivot.name = 'iss-pivot';
        issPivot.rotation.z = THREE.MathUtils.degToRad(51.6);
        pRoot.add(issPivot);
        issPivotRef.current = issPivot;

        const issDist = p.radius * 1.038;
        const issOrbitPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 96; k++) {
          const a = (k / 96) * Math.PI * 2;
          issOrbitPts.push(new THREE.Vector3(issDist * Math.cos(a), 0, issDist * Math.sin(a)));
        }
        const issOrbitGeo = new THREE.BufferGeometry().setFromPoints(issOrbitPts);
        const issOrbitMat = new THREE.LineBasicMaterial({
          color: 0x00f3ff,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending
        });
        const issOrbitLine = new THREE.LineLoop(issOrbitGeo, issOrbitMat);
        issOrbitLine.name = 'iss-orbit-line';
        issPivot.add(issOrbitLine);

        // Composite Multi-Part ISS Satellite model (truss, pressurized modules, solar wings, radiators)
        const issGroup = new THREE.Group();
        issGroup.name = 'iss-satellite';
        issGroup.position.set(issDist, 0, 0);

        const issWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.35 });
        const issMetalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
        const issSolarMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.75 });

        const issTruss = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.008, 0.01), issMetalMat);
        const issCore = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), issWhiteMat);
        issCore.rotation.x = Math.PI / 2;
        const issNode = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 8), issWhiteMat);
        issNode.rotation.z = Math.PI / 2;
        const wingL1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.003, 0.068), issSolarMat);
        wingL1.position.set(-0.065, 0, 0);
        const wingR1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.003, 0.068), issSolarMat);
        wingR1.position.set(0.065, 0, 0);
        const wingL2 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.003, 0.055), issSolarMat);
        wingL2.position.set(-0.036, 0, 0);
        const wingR2 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.003, 0.055), issSolarMat);
        wingR2.position.set(0.036, 0, 0);

        issGroup.add(issTruss, issCore, issNode, wingL1, wingR1, wingL2, wingR2);
        issPivot.add(issGroup);
      }

      // Planetary Rings (Saturn, Uranus, Neptune, Jupiter) with real physical planet shadow and solar scattering
      if (p.hasRings && p.id !== 'earth') {
        let rIn = p.radius * 1.25;
        let rOut = p.radius * 2.85;
        let ringTint = new THREE.Vector3(1.0, 0.95, 0.82);
        let ringOpacity = 0.96;

        if (p.id === 'uranus') {
          rIn = p.radius * 1.35;
          rOut = p.radius * 2.20;
          ringTint = new THREE.Vector3(0.65, 0.95, 1.0);
          ringOpacity = 0.85;
        } else if (p.id === 'neptune') {
          rIn = p.radius * 1.30;
          rOut = p.radius * 2.15;
          ringTint = new THREE.Vector3(0.45, 0.75, 1.0);
          ringOpacity = 0.75;
        } else if (p.id === 'jupiter') {
          rIn = p.radius * 1.22;
          rOut = p.radius * 1.55;
          ringTint = new THREE.Vector3(0.85, 0.70, 0.50);
          ringOpacity = 0.40;
        }

        const ringGeo = new THREE.RingGeometry(rIn, rOut, 256, 8);
        const ringPos = ringGeo.attributes.position;
        const ringUv = ringGeo.attributes.uv;
        for (let k = 0; k < ringPos.count; k++) {
          const vx = ringPos.getX(k);
          const vy = ringPos.getY(k);
          ringUv.setXY(k, (Math.sqrt(vx * vx + vy * vy) - rIn) / (rOut - rIn), 0.5);
        }
        const ringTex = TextureGen.createRings(p.id);
        ringTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const ringMat = new THREE.ShaderMaterial({
          uniforms: {
            uRingTexture: { value: ringTex },
            uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
            uPlanetCenter: { value: new THREE.Vector3() },
            uPlanetRadius: { value: p.radius },
            uRingOpacity: { value: ringOpacity },
            uRingTint: { value: ringTint },
            uTime: { value: 0 }
          },
          vertexShader: PlanetaryRingShader.vertexShader,
          fragmentShader: PlanetaryRingShader.fragmentShader,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.name = `${p.id}-ring`;
        ringMesh.rotation.x = Math.PI / 2;
        pTiltGroup.add(ringMesh);

        // Rings cast their radial optical-depth pattern back onto the upper
        // cloud deck. Exact same ring alpha texture; no added shadow map.
        if(p.id==='saturn'||p.id==='uranus'||p.id==='neptune'){
          const shadowMaterial=new THREE.ShaderMaterial({
            uniforms:{uRingTexture:{value:ringTex},uSunPosition:{value:new THREE.Vector3()},uInnerRadius:{value:rIn},uOuterRadius:{value:rOut},
              uShadowStrength:{value:p.id==='saturn'?.70:.26}},
            vertexShader:PlanetaryRingShadowShader.vertexShader,fragmentShader:PlanetaryRingShadowShader.fragmentShader,
            side:THREE.FrontSide,transparent:true,depthWrite:false,depthTest:true,toneMapped:false
          });
          const shadowReceiver=new THREE.Mesh(new THREE.SphereGeometry(p.radius*1.013,isSoftwareGl?48:80,isSoftwareGl?32:60),shadowMaterial);
          shadowReceiver.scale.set(1,pOblate,1);shadowReceiver.name=p.id+'-ring-shadow';
          shadowReceiver.renderOrder=1;ringMesh.renderOrder=2;pTiltGroup.add(shadowReceiver);
        }

        // 3D shimmering ice-crystal micro-particle ring halo (Saturn, Uranus, Neptune)
        if (p.id === 'saturn' || p.id === 'uranus' || p.id === 'neptune') {
          const iceCount = p.id === 'saturn' ? (isSoftwareGl ? 650 : 1300) : (isSoftwareGl ? 240 : 480);
          const iceGeo = new THREE.BufferGeometry();
          const iPos = new Float32Array(iceCount * 3);
          const iCol = new Float32Array(iceCount * 3);
          const cBase = new THREE.Color().setRGB(ringTint.x, ringTint.y, ringTint.z);
          for (let k = 0; k < iceCount; k++) {
            const ang = Math.random() * Math.PI * 2;
            let u = Math.random();
            // Avoid Saturn's Cassini division so 3D dust respects physical gaps
            if (p.id === 'saturn' && u > 0.692 && u < 0.746) {
              u = Math.random() < 0.5 ? 0.4 + Math.random() * 0.28 : 0.76 + Math.random() * 0.16;
            }
            const rr = rIn + u * (rOut - rIn);
            iPos[k * 3] = Math.cos(ang) * rr;
            iPos[k * 3 + 1] = THREE.MathUtils.randFloatSpread(p.id === 'saturn' ? 0.22 : 0.14);
            iPos[k * 3 + 2] = Math.sin(ang) * rr;
            const shade = 0.72 + Math.random() * 0.28;
            iCol[k * 3] = cBase.r * shade;
            iCol[k * 3 + 1] = cBase.g * shade;
            iCol[k * 3 + 2] = cBase.b * shade;
          }
          iceGeo.setAttribute('position', new THREE.BufferAttribute(iPos, 3));
          iceGeo.setAttribute('color', new THREE.BufferAttribute(iCol, 3));
          const iceMat = new THREE.PointsMaterial({
            map: deepSpaceEnv.softCircleTexture,
            vertexColors: true,
            size: p.id === 'saturn' ? 0.52 : 0.36,
            transparent: true,
            opacity: p.id === 'saturn' ? 0.34 : 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const icePoints = new THREE.Points(iceGeo, iceMat);
          icePoints.name = `${p.id}-ring-dust`;
          pTiltGroup.add(icePoints);
        }
      }

      pivot.add(pRoot);

      // Keplerian Orbit Line + Volumetric Circulating Light-Beam Ribbon
      const segs = 360;
      const pts: THREE.Vector3[] = [];
      const angles: number[] = [];
      const a = p.distance;
      const e = p.eccentricity;
      for (let k = 0; k <= segs; k++) {
        const t = (k / segs) * Math.PI * 2;
        const r = (a * (1 - e * e)) / (1 + e * Math.cos(t));
        pts.push(new THREE.Vector3(r * Math.cos(t), 0, r * Math.sin(t)));
        angles.push(t);
      }

      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
      orbitGeo.setAttribute('aAngle', new THREE.BufferAttribute(new Float32Array(angles), 1));

      const planetColor = new THREE.Color(p.color);
      const headColor = new THREE.Color(0xffffff);

      const orbitMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uCurrentAngle: { value: 0.0 },
          uTrailLength: { value: trailLengthRef.current * Math.PI },
          uDirection: { value: 1.0 },
          uTime: { value: 0.0 },
          uBaseColor: { value: new THREE.Vector3(planetColor.r, planetColor.g, planetColor.b) },
          uHeadColor: { value: new THREE.Vector3(headColor.r, headColor.g, headColor.b) },
          uSelected: { value: p.id === 'earth' ? 1.0 : 0.0 },
          uBaseOpacity: { value: 0.11 },
          uTrailOpacity: { value: 0.92 }
        },
        vertexShader: OrbitTrailShader.vertexShader,
        fragmentShader: OrbitTrailShader.fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      const orbitLine = new THREE.LineLoop(orbitGeo, orbitMaterial);
      pivot.add(orbitLine);
      orbitLinesMapRef.current.set(p.id, orbitLine);

      // Volumetric flat light-beam ribbon tracing the exact Keplerian ellipse (eliminates 1px WebGL line cap)
      const halfWidth = THREE.MathUtils.clamp(p.distance * 0.0085, 1.4, 7.2);
      const ribPositions = new Float32Array((segs + 1) * 2 * 3);
      const ribAngles = new Float32Array((segs + 1) * 2);
      const ribSides = new Float32Array((segs + 1) * 2);
      const ribIndices: number[] = [];
      for (let k = 0; k <= segs; k++) {
        const t = (k / segs) * Math.PI * 2;
        const r = (a * (1 - e * e)) / (1 + e * Math.cos(t));
        const rInRib = Math.max(0.1, r - halfWidth);
        const rOutRib = r + halfWidth;
        const cosT = Math.cos(t);
        const sinT = Math.sin(t);
        const vIdx = k * 2;
        ribPositions[vIdx * 3] = rInRib * cosT;
        ribPositions[vIdx * 3 + 1] = 0;
        ribPositions[vIdx * 3 + 2] = rInRib * sinT;
        ribAngles[vIdx] = t;
        ribSides[vIdx] = 0;
        ribPositions[(vIdx + 1) * 3] = rOutRib * cosT;
        ribPositions[(vIdx + 1) * 3 + 1] = 0;
        ribPositions[(vIdx + 1) * 3 + 2] = rOutRib * sinT;
        ribAngles[vIdx + 1] = t;
        ribSides[vIdx + 1] = 1;
        if (k < segs) {
          ribIndices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 1, vIdx + 3, vIdx + 2);
        }
      }
      const ribGeo = new THREE.BufferGeometry();
      ribGeo.setAttribute('position', new THREE.BufferAttribute(ribPositions, 3));
      ribGeo.setAttribute('aAngle', new THREE.BufferAttribute(ribAngles, 1));
      ribGeo.setAttribute('aSide', new THREE.BufferAttribute(ribSides, 1));
      ribGeo.setIndex(ribIndices);
      const ribMat = new THREE.ShaderMaterial({
        uniforms: {
          uCurrentAngle: { value: 0.0 },
          uTrailLength: { value: trailLengthRef.current * Math.PI },
          uDirection: { value: 1.0 },
          uTime: { value: 0.0 },
          uBaseColor: { value: new THREE.Vector3(planetColor.r, planetColor.g, planetColor.b) },
          uHeadColor: { value: new THREE.Vector3(headColor.r, headColor.g, headColor.b) },
          uSelected: { value: p.id === 'earth' ? 1.0 : 0.0 },
          uBaseOpacity: { value: 0.16 },
          uTrailOpacity: { value: 0.88 }
        },
        vertexShader: OrbitBeamRibbonShader.vertexShader,
        fragmentShader: OrbitBeamRibbonShader.fragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const orbitBeam = new THREE.Mesh(ribGeo, ribMat);
      orbitBeam.name = `orbit-beam-${p.id}`;
      pivot.add(orbitBeam);
      orbitBeamsMapRef.current.set(p.id, orbitBeam);

      planetsMapRef.current.set(p.id, {
        mesh: pRoot,
        spinMesh: pMesh,
        tiltGroup: pTiltGroup,
        pivot,
        data: p,
        orbitAngle: Math.random() * Math.PI * 2,
        currentSpinFactor: 1.0
      });
    }

    // Shared 3D Rotation Axis & Equatorial Spin-Direction Indicator (re-parented on demand)
    {
      const g = new THREE.Group();
      g.name = 'selected-axis-guide';
      g.visible = false;
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const accentMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      // Polar axis line (-1.52 -> +1.52 in unit radius)
      const axisGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -1.52, 0),
        new THREE.Vector3(0, 1.52, 0)
      ]);
      g.add(new THREE.Line(axisGeo, lineMat));
      // North pole diamond/cone beacon & South pole subtle cap
      const northCap = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 12), accentMat);
      northCap.position.set(0, 1.56, 0);
      g.add(northCap);
      const southCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), accentMat);
      southCap.position.set(0, -1.52, 0);
      g.add(southCap);

      // Equatorial spin-direction arc ring with twin arrowheads
      const arcGroup = new THREE.Group();
      for (const baseAng of [0, Math.PI]) {
        const arcPts: THREE.Vector3[] = [];
        const arcR = 1.24;
        const arcSpan = Math.PI * 0.62;
        for (let k = 0; k <= 24; k++) {
          const a = baseAng + (k / 24) * arcSpan;
          arcPts.push(new THREE.Vector3(Math.cos(a) * arcR, 0, Math.sin(a) * arcR));
        }
        const aGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
        arcGroup.add(new THREE.Line(aGeo, lineMat));
        // Arrowhead placed at end of arc pointing tangent to CCW (+Y right-hand spin -> angle decreasing visually in XZ)
        const endA = baseAng;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 10), accentMat);
        cone.position.set(Math.cos(endA) * arcR, 0, Math.sin(endA) * arcR);
        cone.rotation.x = -Math.PI / 2;
        cone.rotation.z = -endA;
        arcGroup.add(cone);
      }
      g.add(arcGroup);
      scene.add(g);
      axisGuideRef.current = { group: g, arcGroup, lineMat, accentMat, attachedBodyId: '' };
    }

    // Attach composite 3D spacecraft (JWST, Voyager 1, Cassini) & major moons (Galilean moons, Titan)
    const cinemaHero=createCinematicHeroDetail(planetsMapRef.current,{softwareGl:isSoftwareGl,maxAnisotropy:renderer.capabilities.getMaxAnisotropy()});
    const spacecraftPack = attachSpacecraftAndMoons(scene, planetsMapRef.current);
    spacecraftPackRef.current = spacecraftPack;

    // Post-Processing (calibrated selective bloom for jewel stars & solar brilliance)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      bloom,
      bloomRadius,
      bloomThreshold
    );
    composer.addPass(bloomPass);
    bloomPassRef.current = bloomPass;

    const gradingPass = new ShaderPass(CinematicColorGradingShader);
    gradingPass.uniforms.uGlowBoost.value = anamorphicStreak;
    gradingPass.uniforms.uChroma.value = chromaBase;
    composer.addPass(gradingPass);
    const antialiasPass = new ShaderPass(FXAAShader);
    composer.addPass(antialiasPass);
    let earthSmaaPass:SMAAPass|null=null;
    composerRef.current = composer;
    gradingPassRef.current = gradingPass;

    // A single resolution path keeps renderer, composer and shader pixel sizes
    // synchronized. Changing only the renderer previously left bloom buffers stale.
    const cinemaCaps=()=>({width:window.innerWidth,height:window.innerHeight,dpr:window.devicePixelRatio,software:isSoftwareGl,mobile:window.matchMedia('(pointer: coarse)').matches,maxTextureSize:renderer.capabilities.maxTextureSize,maxRenderbufferSize:Number(renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE))});
    cinemaSoftwareRef.current=isSoftwareGl;
    let lastCinemaActive=false,lastCinemaQuality=cinemaQualityRef.current;
    let lastEarthActive=false,lastEarthQuality=earthGraphicsRef.current.quality,lastEarthAdaptive=earthGraphicsRef.current.adaptive,lastEarthShadows=earthGraphicsRef.current.shadows;
    const earthIsActive=()=>cameraModeRef.current==='SURFACE'&&selectedBodyIdRef.current==='earth'&&!cutsceneRef.current.active;
    const halfFloatTargets=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    const getEarthCaps=()=>({...cinemaCaps(),memoryGB:(navigator as Navigator & {deviceMemory?:number}).deviceMemory,
      maxAnisotropy:renderer.capabilities.getMaxAnisotropy(),halfFloatTargets});
    let earthRenderProfile:EarthRenderProfile=getEarthRenderProfile(earthGraphicsRef.current,getEarthCaps(),earthScale);
    const effectiveEarthQuality=():GraphicsQuality=>earthRenderProfile.quality;
    const syncResolution = () => {
      const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);
      const cinema=cameraModeRef.current==='CINEMATIC'&&!cutsceneRef.current.active;
      const profile=cinema?getCinematicQualityProfile(cinemaQualityRef.current,cinemaCaps(),cinemaScale):null;
      const earth=earthIsActive();
      if(earth)earthRenderProfile=getEarthRenderProfile(earthGraphicsRef.current,getEarthCaps(),earthScale);
      const quality=earth?earthRenderProfile.quality:graphicsQualityRef.current;
      const ratio=earth?earthRenderProfile.ratio:profile?.ratio??qualityPixelRatio(quality,window.devicePixelRatio,w,h,isSoftwareGl)*qualityScale;
      const shadowEnabled=earth&&earthRenderProfile.shadow.mapSize>0;
      const wantSmaa=earth&&earthRenderProfile.antialias==='smaa';
      const key=[w,h,ratio,cinema,earth,profile?.bloomSizeScale,quality,shadowEnabled,earth?earthRenderProfile.shadow.mapSize:0,wantSmaa].join(':');
      if(key===lastResolutionKey)return;
      lastResolutionKey=key;
      renderer.shadowMap.enabled=shadowEnabled;
      if(shadowEnabled)renderer.shadowMap.needsUpdate=true;
      // SMAA processes linear HDR before the Earth grade, avoiding the blur
      // of a single low-quality post-grade FXAA sample. Free its render
      // targets when returning to the astronomical scene.
      if(wantSmaa&&!earthSmaaPass){earthSmaaPass=new SMAAPass();composer.insertPass(earthSmaaPass,2);}
      if(!wantSmaa&&earthSmaaPass){composer.removePass(earthSmaaPass);earthSmaaPass.dispose();earthSmaaPass=null;}
      renderer.setPixelRatio(ratio);renderer.setSize(w,h);
      composer.setPixelRatio(ratio);composer.setSize(w,h);
      gradingPass.uniforms.uResolution.value.set(canvas.width,canvas.height);
      antialiasPass.uniforms.resolution.value.set(1/Math.max(1,canvas.width),1/Math.max(1,canvas.height));
      antialiasPass.enabled=earth?earthRenderProfile.antialias==='fxaa':profile?profile.antialias:quality!=='LOW'&&!isSoftwareGl;
      const bloomScale=profile?.bloomSizeScale??(earth&&isSoftwareGl?.68:1);
      cinemaBloomBufferScaleRef.current=bloomScale;
      if(profile&&cinemaTelemetryRef.current)cinemaTelemetryRef.current.textContent=`${canvas.width} × ${canvas.height}`;
      bloomPass.setSize(Math.max(1,Math.floor(canvas.width*bloomScale)),Math.max(1,Math.floor(canvas.height*bloomScale)));
    };
    applyResolutionRef.current = () => { qualityScale = 1; syncResolution(); };
    const handleResize = () => {
      const previousAspect=camera.aspect;
      camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      camera.updateProjectionMatrix();
      if(cameraModeRef.current==='ORBITAL'&&planetPOVRef.current==='DEFAULT'&&earthPerspectiveRef.current==='DEFAULT'&&!isPhotoModeRef.current&&Math.abs(camera.aspect-previousAspect)>.18)focusOnSelected();
      if(cameraModeRef.current==='TOP'||cameraModeRef.current==='SIDE')camTransitionActiveRef.current=true;
      syncResolution();
    };
    syncResolution();
    window.addEventListener('resize', handleResize);

    // Mouse Raycasting (detects drag vs click so free camera dragging never accidentally selects a planet)
    let downX = 0;
    let downY = 0;

    const handleMouseDown = (e: MouseEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();

    const handleCanvasClick = (e: MouseEvent) => {
      if (cutsceneRef.current.active || cameraModeRef.current === 'SURFACE') return;
      // Ignore if user was dragging the camera
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;

      mouseVec.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseVec.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);

      const meshes: THREE.Object3D[] = [];
      planetsMapRef.current.forEach(item => meshes.push(item.mesh));
      const hits = raycaster.intersectObjects(meshes, true);

      if (hits.length > 0) {
        let hit: THREE.Object3D | null = hits[0].object;
        while (hit && hit.type !== 'Scene') {
          let matchedKey: string | null = null;
          planetsMapRef.current.forEach((val, key) => {
            if (val.mesh === hit) {
              matchedKey = key;
            }
          });
          if (matchedKey) {
            // In FREE mode, update telemetry card without yanking camera position
            const shouldAnimate = cameraModeRef.current !== 'FREE';
            handleSelectPlanet(matchedKey, shouldAnimate);
            audioRef.current?.playHoloClick();
            break;
          }
          hit = hit.parent;
        }
      }
    };

    // Real-scene 1st-person surface multi-touch free-look, pinch-to-zoom & scroll optical FOV zoom
    const handleSurfacePointerDown = (e: PointerEvent) => {
      if (cameraModeRef.current !== 'SURFACE') return;
      if (document.pointerLockElement === canvas || isMusicModalOpenRef.current||earthInventoryOpenRef.current) return;
      canvas.focus({preventScroll:true});
      if(e.pointerType==='mouse'&&e.button!==0)return;
      const ptrs = surfacePointersRef.current;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      surfaceDragRef.current.active = true;
      surfaceDragRef.current.x = e.clientX;
      surfaceDragRef.current.y = e.clientY;
      if (ptrs.size === 2) {
        const pts = Array.from(ptrs.values());
        surfacePinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    };
    const handleSurfacePointerMove = (e: PointerEvent) => {
      if (cameraModeRef.current !== 'SURFACE') return;
      if(isMusicModalOpenRef.current||earthInventoryOpenRef.current)return;
      if (document.pointerLockElement === canvas && e.pointerType === 'mouse') {
        const next=updateSurfaceLook(surfaceYawRef.current,surfacePitchRef.current,e.movementX,e.movementY,surfaceSensitivityRef.current,'mouse');
        surfaceYawRef.current=next.yaw;surfacePitchRef.current=next.pitch;
        return;
      }
      const ptrs = surfacePointersRef.current;
      if (!ptrs.has(e.pointerId)) return;

      const prevPt = ptrs.get(e.pointerId)!;
      const dx = e.clientX - prevPt.x;
      const dy = e.clientY - prevPt.y;
      prevPt.x=e.clientX;prevPt.y=e.clientY;

      if (ptrs.size >= 2) {
        const pts = Array.from(ptrs.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (surfacePinchDistRef.current !== null) {
          const pinchDelta = surfacePinchDistRef.current - dist;
          surfaceFovRef.current = THREE.MathUtils.clamp(
            surfaceFovRef.current + pinchDelta * 0.16,
            18,
            95
          );
        }
        surfacePinchDistRef.current = dist;
        return;
      }

      const next=updateSurfaceLook(surfaceYawRef.current,surfacePitchRef.current,dx,dy,surfaceSensitivityRef.current,e.pointerType==='touch'?'touch':'drag');
      surfaceYawRef.current=next.yaw;surfacePitchRef.current=next.pitch;
    };
    const handleSurfacePointerUp = (e: PointerEvent) => {
      const ptrs = surfacePointersRef.current;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) {
        surfacePinchDistRef.current = null;
      }
      if (ptrs.size === 0) {
        surfaceDragRef.current.active = false;
      }
    };
    const handleSurfaceWheel = (e: WheelEvent) => {
      if (cameraModeRef.current !== 'SURFACE') return;
      e.preventDefault();
      surfaceFovRef.current = THREE.MathUtils.clamp(
        surfaceFovRef.current + e.deltaY * 0.048,
        18,
        95
      );
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('click', handleCanvasClick);
    const handleSurfacePointerLock = () => {
      const locked=document.pointerLockElement===canvas;
      setSurfacePointerLocked(locked);
      if(!locked && cameraModeRef.current==='SURFACE'){surfaceLockReleasedAtRef.current=performance.now();freeFlyRef.current.keys={};surfaceJumpQueuedRef.current=false;}
      surfacePointersRef.current.clear();
      surfacePinchDistRef.current = null;
    };
    document.addEventListener('pointerlockchange', handleSurfacePointerLock);
    canvas.addEventListener('pointerdown', handleSurfacePointerDown);
    window.addEventListener('pointermove', handleSurfacePointerMove);
    window.addEventListener('pointerup', handleSurfacePointerUp);
    window.addEventListener('pointercancel', handleSurfacePointerUp);
    canvas.addEventListener('wheel', handleSurfaceWheel, { passive: false });

    // Initial focus on Earth
    focusOnSelected('earth');

    // Main Render Loop (clamped delta clock + pre-allocated scratch vectors + software-GL pacing)
    const clock = new THREE.Clock();
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const _scratchA = new THREE.Vector3();
    const _scratchB = new THREE.Vector3();
    const _scratchC = new THREE.Vector3();
    const _scratchD = new THREE.Vector3();
    const _prevSelectedPos = new THREE.Vector3();
    let _prevSelectedId = '';
    const _scratchOrigin = new THREE.Vector3(0, 0, 0);
    const _surfU3 = new THREE.Vector3();
    const _surfLocalUp = new THREE.Vector3();
    const _surfRight = new THREE.Vector3();
    const _surfLookDir = new THREE.Vector3();
    let animId = 0;
    let isDisposed = false;
    let elapsedReal = 0;
    let frameSampleMs = 0;
    let frameCount = 0;
    let lastFrameAt = 0;
    let sampleStartedAt = performance.now();
    let lastTelemetryAt = 0;

    const afterDraw = (done: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          setTimeout(() => { if (!isDisposed) done(); }, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (isDisposed) { gl.deleteSync(sync); return; }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED || status === gl.WAIT_FAILED) {
            gl.deleteSync(sync);
            setTimeout(() => { if (!isDisposed) done(); }, 80);
          } else {
            setTimeout(poll, 16);
          }
        };
        setTimeout(poll, 16);
      } else {
        setTimeout(() => { if (!isDisposed) done(); }, 80);
      }
    };

    const scheduleNext = () => {
      if (isDisposed) return;
      if (isSoftwareGl) {
        afterDraw(() => {
          animId = requestAnimationFrame(animate);
        });
      } else {
        animId = requestAnimationFrame(animate);
      }
    };

    let earthGradeSnapshot:null|{
      contrast:number;saturation:number;vignette:number;brightness:number;filterStrength:number;
      filterColor:THREE.Vector3;bloomRadius:number;bloomThreshold:number
    }=null;
    let earthTextureStamp='';
    const applyEarthTextureQuality=(root:THREE.Object3D)=>{
      const seen=new Set<THREE.Texture>();const anisotropy=earthRenderProfile.anisotropy;
      root.traverse(object=>{
        const mesh=object as THREE.Mesh;
        if(!mesh.isMesh)return;
        const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
        for(const material of materials){
          if(!(material instanceof THREE.MeshStandardMaterial))continue;
          for(const texture of [material.map,material.normalMap,material.roughnessMap,material.bumpMap,material.metalnessMap,material.aoMap]){
            if(!texture||seen.has(texture)||!texture.generateMipmaps)continue;
            seen.add(texture);
            if(texture.anisotropy!==anisotropy){texture.anisotropy=anisotropy;texture.needsUpdate=true;}
          }
        }
      });
    };
    const cataclysmPose = { x:0,y:0,z:0,fov:48 };
    const animate = () => {
      if (isDisposed) return;
      const rawDelta = clock.getDelta();
      const delta = Math.min(rawDelta, 0.05);
      elapsedReal += delta;
      const now = performance.now();
      const cinemaActive=cameraModeRef.current==='CINEMATIC'&&!cutsceneRef.current.active;
      const earthActive=earthIsActive();
      if(!earthActive)earthTextureStamp='';
      const simulationPaused=isPausedRef.current||(cinemaActive&&cinemaAutoPausedRef.current);
      if(earthActive!==lastEarthActive||earthGraphicsRef.current.quality!==lastEarthQuality||earthGraphicsRef.current.adaptive!==lastEarthAdaptive||earthGraphicsRef.current.shadows!==lastEarthShadows){
        if(earthGraphicsRef.current.quality!==lastEarthQuality||earthGraphicsRef.current.adaptive!==lastEarthAdaptive)earthScale=1;
        lastEarthActive=earthActive;lastEarthQuality=earthGraphicsRef.current.quality;lastEarthAdaptive=earthGraphicsRef.current.adaptive;lastEarthShadows=earthGraphicsRef.current.shadows;syncResolution();
      }
      if(cinemaActive!==lastCinemaActive||cinemaQualityRef.current!==lastCinemaQuality){lastCinemaActive=cinemaActive;lastCinemaQuality=cinemaQualityRef.current;cinemaScale=1;syncResolution();}
      if (!document.hidden && lastFrameAt > 0 && now - lastFrameAt < 1000) {
        frameSampleMs += now - lastFrameAt;
        frameCount++;
      }
      lastFrameAt = now;
      if (now - sampleStartedAt >= 1500) {
        if (frameCount > 3) {
          const avg = frameSampleMs / frameCount;
          if (fpsRef.current) fpsRef.current.textContent = `${Math.round(1000 / avg)} FPS · ${Math.round((earthActive?earthScale:qualityScale) * 100)}%`;
          if(cinemaActive){
            const profile=getCinematicQualityProfile(cinemaQualityRef.current,cinemaCaps(),cinemaScale);
            if(cinemaTelemetryRef.current)cinemaTelemetryRef.current.textContent=`${canvas.width} × ${canvas.height} · ${Math.round(1000/avg)} FPS`;
            if(profile.adaptive&&!document.hidden){const next=nextCinematicAdaptiveScale(cinemaScale,avg,profile.targetMs,profile.minScale);if(next!==cinemaScale){cinemaScale=next;syncResolution();}}
          } else if(earthActive){
            if(earthGraphicsRef.current.adaptive&&!isPhotoModeRef.current&&!isSoftwareGl&&!document.hidden){
              const next=Math.max(earthRenderProfile.minScale,nextAdaptiveScale(earthScale,avg,earthRenderProfile.targetMs));if(next!==earthScale){earthScale=next;syncResolution();}
            }
          } else if (adaptiveResolutionRef.current && !isPhotoModeRef.current && !isSoftwareGl && !document.hidden) {
            const next = nextAdaptiveScale(qualityScale, avg, 1000 / 50);
            if (next !== qualityScale) { qualityScale = next; syncResolution(); }
          }
        }
        frameCount = 0;
        frameSampleMs = 0;
        sampleStartedAt = now;
      }

      const astroPaused=simulationPaused||cutsceneRef.current.active;
      const astroDt=astronomyDelta(rawDelta,astroPaused,document.hidden);
      const simSpeed=simSpeedRef.current;
      const orbitDays=astroDt*simSpeed*orbitalDaysPerSecond(astronomyClockModeRef.current);
      if(astroDt>0){
        simulatedDaysRef.current+=orbitDays;
        // Artistic shader/convection timing remains separate from the Julian orbital clock.
        simTimeRef.current+=delta*simSpeed;
      }

      // Live Audio Sync Values
      const musicActive = !cutsceneRef.current.active && universeSyncState.syncEnabled;
      const mAudio = universeSyncState.audio;
      const mStrength = musicActive ? universeSyncState.syncIntensity : 0;
      const mBass = mAudio.bass * mStrength;
      const mMid = mAudio.mid * mStrength;
      const mTreble = mAudio.treble * mStrength;
      const mEnergy = mAudio.energy * mStrength;
      const mBeat = mAudio.beatStrength * mStrength;

      // Consume any manual explosion trigger from the Music Hub
      let manualBurst = false;
      if (universeSyncState.manualExplosionQueue > 0) {
        universeSyncState.manualExplosionQueue = 0;
        manualBurst = true;
      }

      // Update Deep-Space Environment (Milky Way dome, twinkling stars, solar wind, comets, beat explosions)
      deepSpaceEnv.update(
        elapsedReal,
        delta,
        mAudio,
        mStrength,
        sunColorHexRef.current,
        cutsceneRef.current.active,
        manualBurst,
        camera.position,
        renderer.getPixelRatio()
      );

      // Gentle asteroid & Kuiper belt orbital drift
      if (!simulationPaused && !cutsceneRef.current.active) {
        const beltSpin = -astroDt * 0.008 * simSpeed * (astronomyClockModeRef.current==='LINKED'?.00625:1) * (1 + mEnergy * .45);
        if (asteroidBeltRef.current) asteroidBeltRef.current.rotation.y += beltSpin;
        if (asteroidRocksRef.current) asteroidRocksRef.current.rotation.y += beltSpin;
        if (kuiperBeltRef.current) kuiperBeltRef.current.rotation.y += beltSpin * 0.45;
      }

      // Animate spacecraft (JWST, Voyager 1, Cassini) & major moons (Galilean, Titan)
      if (!cutsceneRef.current.active) {
        spacecraftPack.update(astroDt * simSpeed, simulationPaused);
      }

      // Smooth auto-exposure trim in CINEMATIC mode or when gazing straight into the Sun
      let targetAutoDim = 1.0;
      if (cameraModeRef.current === 'CINEMATIC' && !cutsceneRef.current.active) {
        const grade = cinemaGradeRef.current;
        targetAutoDim *=
          grade === 'NOIR' ? 0.90 : grade === 'SCIFI' ? 0.93 : grade === 'GOLDEN' ? 0.96 : 0.98;
      }
      if(earthActive){
        targetAutoDim=1;
      }else if (selectedBodyIdRef.current === 'sun') {
        targetAutoDim *= 0.86;
      } else {
        camera.getWorldDirection(_scratchA);
        _scratchB.copy(camera.position).negate().normalize();
        const sunDot = Math.max(0, _scratchA.dot(_scratchB));
        targetAutoDim *= 1.0 - sunDot * 0.16;
      }
      cinematicAutoDimRef.current = THREE.MathUtils.damp(cinematicAutoDimRef.current, targetAutoDim, 3.0, delta);
      const autoDim = cinematicAutoDimRef.current;

      // Dynamic post-processing film grain time, restrained anamorphic streak, cinema grade & beat-reactive chroma
      if (gradingPassRef.current) {
        const gp=gradingPassRef.current.uniforms;
        const earthGrade=earthActive&&!isPhotoModeRef.current;
        if(earthGrade&&!earthGradeSnapshot){
          earthGradeSnapshot={contrast:gp.uContrast.value,saturation:gp.uSaturation.value,vignette:gp.uVignette.value,
            brightness:gp.uBrightness.value,filterStrength:gp.uFilterStrength.value,filterColor:gp.uFilterColor.value.clone(),
            bloomRadius:bloomPass.radius,bloomThreshold:bloomPass.threshold};
        }else if(!earthGrade&&earthGradeSnapshot){
          const old=earthGradeSnapshot;earthGradeSnapshot=null;
          gp.uContrast.value=old.contrast;gp.uSaturation.value=old.saturation;gp.uVignette.value=old.vignette;
          gp.uBrightness.value=old.brightness;gp.uFilterStrength.value=old.filterStrength;gp.uFilterColor.value.copy(old.filterColor);
          bloomPass.radius=old.bloomRadius;bloomPass.threshold=old.bloomThreshold;
        }
        gp.uTime.value = elapsedReal;
        if(gp.uCinematicAmount)gp.uCinematicAmount.value=cinemaActive?1:0;
        if(gp.uEarthPaper)gp.uEarthPaper.value=0;
        if(gp.uLensQuality)gp.uLensQuality.value=cinematicLensProfile(cinemaQualityRef.current==='FIDELITY'?'ULTRA':cinemaQualityRef.current==='STUDIO'?'HIGH':'MEDIUM',isSoftwareGl).lensQuality;
        if(gp.uReducedMotion)gp.uReducedMotion.value=prefersReducedMotion?1:0;
        if(gp.uCinemaAspect)gp.uCinemaAspect.value=cinemaActive?cinemaAspectValue(cinemaAspectRef.current):2.39;
        if(cinemaActive)gp.uCinematicBars.value=1;
        if (!cutsceneRef.current.active) {
          gp.uExposure.value = exposureBaseRef.current * autoDim;
          gp.uChroma.value = chromaBaseRef.current + Math.min(0.0022, mBeat * 0.0014);
          const streakTrim = cameraModeRef.current === 'CINEMATIC' ? 0.72 : 1.0;
          gp.uGlowBoost.value =
            (anamorphicStreakRef.current + Math.min(0.24, mEnergy * 0.12 + mBeat * 0.10)) * streakTrim;

          if(earthGrade){
            // Neutral terrestrial grade: retain the authored sun/sky and
            // natural shadow detail, without astronomical lens streaks,
            // chromatic fringes or a heavy decorative vignette.
            gp.uBrightness.value=0;gp.uContrast.value=1.025;
            gp.uExposure.value=THREE.MathUtils.clamp(exposureBaseRef.current,.86,1.08);
            gp.uSaturation.value=1.055;gp.uVignette.value=.24;
            gp.uFilterColor.value.set(1,1,1);gp.uFilterStrength.value=0;
            gp.uGlowBoost.value=0;gp.uChroma.value=0;
            bloomPass.radius=.40;bloomPass.threshold=.90;
          }else if (cinemaActive) {
            const grade = cinemaGradeRef.current;
            let targetContrast = 1.14;
            let targetSat = 1.16;
            let targetVig = 0.40;
            let targetFr = 0.98;
            let targetFg = 0.99;
            let targetFb = 1.02;
            let targetFStr = 0.08;
            if (grade === 'GOLDEN') {
              targetContrast = 1.16;
              targetSat = 1.18;
              targetVig = 0.48;
              targetFr = 1.06;
              targetFg = 0.95;
              targetFb = 0.80;
              targetFStr = 0.26;
            } else if (grade === 'SCIFI') {
              targetContrast = 1.18;
              targetSat = 1.14;
              targetVig = 0.50;
              targetFr = 0.84;
              targetFg = 0.97;
              targetFb = 1.09;
              targetFStr = 0.28;
            } else if (grade === 'NOIR') {
              targetContrast = 1.28;
              targetSat = 0.06;
              targetVig = 0.60;
              targetFr = 0.96;
              targetFg = 0.98;
              targetFb = 1.02;
              targetFStr = 0.14;
            }
            gp.uContrast.value = THREE.MathUtils.damp(gp.uContrast.value, targetContrast, 4.0, delta);
            gp.uSaturation.value = THREE.MathUtils.damp(gp.uSaturation.value, targetSat, 4.0, delta);
            gp.uVignette.value = THREE.MathUtils.damp(gp.uVignette.value, targetVig, 4.0, delta);
            gp.uFilterStrength.value = THREE.MathUtils.damp(gp.uFilterStrength.value, targetFStr, 4.0, delta);
            gp.uFilterColor.value.set(
              THREE.MathUtils.damp(gp.uFilterColor.value.x, targetFr, 4.0, delta),
              THREE.MathUtils.damp(gp.uFilterColor.value.y, targetFg, 4.0, delta),
              THREE.MathUtils.damp(gp.uFilterColor.value.z, targetFb, 4.0, delta)
            );
          }
        }
      }

      if (sunUniformsRef.current) {
        sunUniformsRef.current.time.value = simTimeRef.current + (musicActive ? mEnergy * 0.35 : 0);
        sunUniformsRef.current.uAudioBoost.value = musicActive ? Math.min(0.45, mBass * 0.24 + mBeat * 0.20) : 0;
      }
      if (coronaMeshRef.current && coronaMeshRef.current.material instanceof THREE.ShaderMaterial) {
        const cu = coronaMeshRef.current.material.uniforms;
        cu.time.value = simTimeRef.current + elapsedReal * mEnergy * 1.4;
        if (cu.uAudioBoost) cu.uAudioBoost.value = musicActive ? Math.min(0.45, mEnergy * 0.22 + mBeat * 0.18) : 0;
      }
      if (outerCoronaMeshRef.current && outerCoronaMeshRef.current.material instanceof THREE.ShaderMaterial) {
        const ocu = outerCoronaMeshRef.current.material.uniforms;
        ocu.time.value = simTimeRef.current * 0.65 + elapsedReal * mEnergy * 0.8;
        if (ocu.uAudioBoost) ocu.uAudioBoost.value = musicActive ? Math.min(0.32, mEnergy * 0.16 + mBeat * 0.14) : 0;
      }
      if (sunProminenceMatRef.current) {
        sunProminenceMatRef.current.uniforms.uTime.value = elapsedReal;
        sunProminenceMatRef.current.uniforms.uOpacity.value =
          sunProminenceOpacityRef.current * (cutsceneRef.current.active ? 0.35 : 1.0) +
          (musicActive ? Math.min(0.18, mBeat * 0.12) : 0);
      }
      if (sunChromosphereMatRef.current) {
        sunChromosphereMatRef.current.uniforms.uTime.value = elapsedReal;
        sunChromosphereMatRef.current.uniforms.uAudioBoost.value = musicActive
          ? Math.min(0.42, mBass * 0.22 + mBeat * 0.16)
          : 0;
      }
      if (sunHaloSpriteRef.current) {
        const haloPulse = 1.0 + Math.sin(elapsedReal * 0.55) * 0.025 + (musicActive ? Math.min(0.10, mBass * 0.06) : 0);
        sunHaloSpriteRef.current.scale.setScalar(CELESTIAL_DATA[0].radius * 5.2 * haloPulse);
        sunHaloSpriteRef.current.material.opacity = cutsceneRef.current.active ? 0.25 : 0.68;
      }
      // Axial speed is proportional to the NASA sidereal periods, not frame increments.
      // Brakes stop immediately; resuming accelerates gently from the same angle.
      currentAxialSpeedRef.current=axialSpinSpeedRef.current===0?0:THREE.MathUtils.damp(
        currentAxialSpeedRef.current,axialSpinSpeedRef.current,5.5,astroDt);
      const smoothAxialMul=currentAxialSpeedRef.current;
      const isSunAxialAllowed=shouldPlanetRotateAxially('sun',astroPaused,pausedAxialPlanetsRef.current);
      sunSpinFactorRef.current=isSunAxialAllowed?THREE.MathUtils.damp(sunSpinFactorRef.current,1,6.5,astroDt):0;
      if(sunMeshRef.current){
        const step=effectiveAxialStep(getAxialRate('sun',CELESTIAL_DATA[0].axialTilt),simSpeed,
          smoothAxialMul*sunSpinFactorRef.current,astroDt,isSunAxialAllowed);
        if(step!==0){
          sunMeshRef.current.rotation.y=wrapAstronomyAngle(sunMeshRef.current.rotation.y+step);
          // Local prograde Y is negative; shear adds the latitude-dependent polar lag.
          if(sunUniformsRef.current)sunUniformsRef.current.uSolarShear.value-=step*.30;
        }
      }

      // Full Universe Audio Sync: restrained dynamic range so highlights never wash out
      if (!cutsceneRef.current.active) {
        if (sunMeshRef.current) {
          const sunSc = 1.0 + Math.min(0.12, mBass * 0.06 + mBeat * 0.03);
          sunMeshRef.current.scale.setScalar(sunSc);
        }
        if (coronaMeshRef.current) {
          const baseCorona = THREE.MathUtils.clamp(
            sunPresetScaleRef.current + (coronaGlowRef.current - 1.0) * 0.08,
            0.85,
            1.28
          );
          coronaMeshRef.current.scale.setScalar(baseCorona + Math.min(0.18, mEnergy * 0.09 + mBeat * 0.06));
        }
        if (outerCoronaMeshRef.current) {
          const outerBase = THREE.MathUtils.clamp(
            sunPresetScaleRef.current * 1.04 + (coronaGlowRef.current - 1.0) * 0.10,
            0.88,
            1.34
          );
          outerCoronaMeshRef.current.scale.setScalar(outerBase + Math.min(0.20, mEnergy * 0.10 + mBeat * 0.07));
        }
        if (sunLightRef.current) {
          sunLightRef.current.intensity = sunIntensityRef.current + Math.min(1.1, mBass * 0.58 + mBeat * 0.42);
        }
        if (ambientLightRef.current) {
          ambientLightRef.current.intensity = ambientIntensityRef.current + mMid * 0.06;
        }
        if (rimLightRef.current) {
          rimLightRef.current.intensity = rimIntensityRef.current + mTreble * 0.10;
        }
        if (bloomPassRef.current) {
          const cinemaBloomScale = cinemaActive ? cinematicLensProfile(cinemaQualityRef.current==='FIDELITY'?'ULTRA':cinemaQualityRef.current==='STUDIO'?'HIGH':'MEDIUM',isSoftwareGl).bloomScale : 1.0;
          bloomPassRef.current.strength=earthActive&&!isPhotoModeRef.current
            ? (earthRenderProfile.quality==='ULTRA'?.24:earthRenderProfile.quality==='LOW'?.13:.19)
            : (bloomBaseRef.current + Math.min(0.22, mBeat * 0.14 + mEnergy * 0.06)) * cinemaBloomScale * (0.7 + autoDim * 0.3);
        }
      }

      // Scripted 8-stage cataclysm: wall-clock sequencing, deterministic
      // transforms, GPU-evolved ejecta, controlled highlights and one-shot sounds.
      if (cutsceneRef.current.active) {
        const cs = cutsceneRef.current;
        const snap = cutsceneSnapshotRef.current;
        const motionDt = document.hidden ? 0 : Math.min(0.4, Math.max(0, rawDelta));
        cs.elapsed = advanceCataclysm(cs.elapsed, motionDt);
        const frame = cataclysmFrameAt(cs.elapsed);
        const phase = frame.phase;
        const p = frame.progress;
        const beforeImpact = frame.index < 2;
        const expansion = frame.index >= 2 && frame.index <= 5;
        const rebuilding = frame.index >= 6;
        if (axisGuideRef.current) axisGuideRef.current.group.visible = false;

        if (cs.lastPhase !== frame.index) {
          cs.lastPhase = frame.index;
          setCutscenePhase(frame.index);
          setCutsceneText(CATACLYSM_PHASES[frame.index].detail);
          if (phase === 'approach') audioRef.current?.playWarningPulse();
          else if (phase === 'collapse') audioRef.current?.playSupernovaRiser(3.4);
          else if (phase === 'flash') { audioRef.current?.stopCataclysmAudio(); audioRef.current?.playSupernovaExplosion(); }
          else if (phase === 'shock') audioRef.current?.playExpansionRumble(5.8);
          else if (phase === 'remnant') audioRef.current?.playBlackHoleCollapse();
          else if (phase === 'rebirth') { lastChimeIdxRef.current = 0; audioRef.current?.playBigBounce(); }
          else if (phase === 'complete') setCutsceneFinished(true);
        }
        if (cs.elapsed - cs.lastProgressUpdate > 0.12 || cs.elapsed >= CATACLYSM_TOTAL) {
          cs.lastProgressUpdate = cs.elapsed;
          setCutsceneProgress(frame.overallProgress);
        }

        // Approach and contraction: coherent stellar motion and displaced orbiting
        // bodies. World transforms are sampled from the snapshot, never accumulated.
        const tension = phase === 'approach' ? 0.18 + ease(p) * 0.44 : phase === 'collapse' ? 0.62 + ease(p) * 0.38 : 1;
        if (rogueColliderRef.current) {
          const collider = rogueColliderRef.current;
          collider.visible = beforeImpact;
          if (beforeImpact) {
            const inbound = phase === 'approach' ? ease(p) * 0.58 : 0.58 + ease(p) * 0.42;
            const radius = 1050 * (1-inbound) + 27;
            collider.position.set(-radius * 0.72, radius * 0.28, radius * 0.64);
            collider.rotation.set(frame.totalTime*0.22, frame.totalTime*0.40, frame.totalTime*0.16);
            collider.scale.setScalar(0.8 + tension*0.22);
          }
        }
        if (sunMeshRef.current) {
          const sun = sunMeshRef.current;
          const baseScale = snap?.bodies.get('sun')?.scale.x ?? 1;
          sun.visible = beforeImpact || rebuilding || phase === 'flash' && p < 0.20;
          const sc = phase === 'approach' ? 1 + 0.12 * Math.sin(p * Math.PI) :
            phase === 'collapse' ? 1.12 - ease(p) * 0.88 :
            phase === 'flash' ? 0.24 + ease(p) * 0.50 :
            rebuilding ? 0.10 + 0.90 * ease(phase === 'complete' ? 1 : frame.time / 2.4) : 0.15;
          sun.scale.setScalar(Math.max(0.05,baseScale * sc));
        }
        if (sunUniformsRef.current) {
          const uniform = sunUniformsRef.current;
          uniform.time.value = simTimeRef.current + frame.totalTime * (beforeImpact ? 1 + tension*2.0 : 1);
          if (beforeImpact) uniform.sunTint.value.set(1.0, 0.72 - tension * 0.23, 0.32 + tension * 0.35);
          else if (rebuilding && snap?.sunTint) uniform.sunTint.value.set(1,0.85,0.46).lerp(snap.sunTint,phase === 'complete' ? 1 : ease(frame.time/2));
          uniform.uFlareActivity.value = beforeImpact ? (snap?.sunFlare ?? 0.5) + tension*1.3 : (snap?.sunFlare ?? 0.5);
          uniform.uTurbulenceSpeed.value = beforeImpact ? (snap?.sunTurbulence ?? 1) * (1 + tension*1.5) : (snap?.sunTurbulence ?? 1);
        }
        if (sunLightRef.current) {
          const base = snap?.sunLight ?? sunIntensityRef.current;
          sunLightRef.current.intensity = beforeImpact ? base*(1+tension*0.6) :
            expansion ? base * (phase === 'flash' ? 1.8*(1-p) : 0.10) :
            base * (0.30 + 0.70*ease(phase === 'complete' ? 1 : frame.time/2.8));
        }

        // A blast front reaches bodies in radial order, with a short ejection
        // trajectory before disappearance. Rebirth reconstructs their saved state.
        if (snap) {
          let order = 0;
          const count = Math.max(1,snap.bodies.size - 1);
          snap.bodies.forEach((state,id) => {
            if (id === 'sun') return;
            const obj = state.object;
            const i = order++;
            obj.position.copy(state.position);
            let scale = 1;
            if (beforeImpact) {
              const magnitude = tension * tension * Math.min(16,state.worldDistance*0.012);
              const w = frame.totalTime*1.55 + i*1.31;
              obj.position.x += Math.cos(w)*magnitude;
              obj.position.y += Math.sin(w*0.86)*magnitude*0.65;
              obj.position.z += Math.sin(w)*magnitude;
            } else if (expansion) {
              scale = planetBlastScale(state.worldDistance,frame.blastAge);
              const push = 1 + (1-scale)*0.24;
              obj.position.multiplyScalar(push);
              obj.position.y += (1-scale) * Math.sin(i*2.4)* Math.min(70,state.worldDistance*0.055);
            } else {
              const local = phase === 'complete' ? 1 : ease((frame.time - 0.7 - i/count*4.7)/0.95);
              scale = local;
              if (local > 0.65 && i+1 > lastChimeIdxRef.current && phase === 'rebirth') {
                lastChimeIdxRef.current = i+1;
                audioRef.current?.playReconstructionChime(i);
              }
            }
            obj.visible = state.visible && scale > 0.015;
            obj.scale.copy(state.scale).multiplyScalar(Math.max(0.015,scale));
            obj.quaternion.copy(state.quaternion);
          });
          orbitLinesMapRef.current.forEach((line,id) => {
            const original = snap.objects.get(line);
            line.visible = Boolean(original?.visible && (beforeImpact || rebuilding && (snap.bodies.get(id)?.object.visible ?? true)
              || expansion && planetBlastScale(snap.bodies.get(id)?.worldDistance ?? 0,frame.blastAge) > 0.3));
          });
          orbitBeamsMapRef.current.forEach((beam,id) => {
            const original = snap.objects.get(beam);
            beam.visible = Boolean(original?.visible && (beforeImpact || rebuilding && (snap.bodies.get(id)?.object.visible ?? true)
              || expansion && planetBlastScale(snap.bodies.get(id)?.worldDistance ?? 0,frame.blastAge) > 0.3));
          });
          const pack = spacecraftPackRef.current;
          // The objects list here is a fixed, small set; their original transforms
          // and visibility are restored atomically on exit/replay.
          for (const obj of [asteroidBeltRef.current, asteroidRocksRef.current, kuiperBeltRef.current,
            pack?.jwstPivot, pack?.voyagerPivot, pack?.cassiniPivot, pack?.jupiterMoonsPivot, pack?.saturnTitanPivot]) {
            if (obj) obj.visible = Boolean(snap.objects.get(obj)?.visible && (beforeImpact || phase === 'complete' || phase === 'rebirth' && p > 0.75));
          }
        }

        if (blackHoleGroupRef.current) {
          const hole = blackHoleGroupRef.current;
          hole.visible = phase === 'remnant';
          if (hole.visible) {
            hole.scale.setScalar(0.64 + 0.60 * ease(p));
            hole.rotation.set(0.12, frame.time * 0.23, 0.12);
          }
        }
        if (accretionMatRef.current) {
          accretionMatRef.current.uniforms.uTime.value = frame.time;
          accretionMatRef.current.uniforms.uIntensity.value = phase === 'remnant' ? ease(p*2) : 0;
        }

        const quality = isSoftwareGl ? 0.35 : { LOW:0.35, MEDIUM:0.60, HIGH:0.85, ULTRA:1 }[graphicsQualityRef.current] ?? 0.85;
        cosmicFx.update({ phase, time:frame.time, progress:p, totalTime:frame.totalTime, blastAge:frame.blastAge,
          reducedMotion:prefersReducedMotion, quality, pixelRatio:renderer.getPixelRatio() });

        // Preserve readability: no repeated white strobes, no rapid hue flashes.
        if (gradingPassRef.current) {
          const gp = gradingPassRef.current.uniforms;
          gp.uCinematicBars.value = 1;
          gp.uFlashIntensity.value = impactFlash(frame,prefersReducedMotion);
          gp.uFlashColor.value.set(phase === 'flash' ? 1 : 0.94, phase === 'flash' ? 0.79 : 0.89, 0.70);
          gp.uChroma.value = prefersReducedMotion ? 0 : beforeImpact ? 0.0004 + tension * 0.001 : phase === 'flash' ? 0.003*(1-p) : 0.00065;
          gp.uExposure.value = phase === 'flash' ? 0.78 : phase === 'shock' ? 0.85 : phase === 'nebula' ? 0.92 : exposureBaseRef.current;
          gp.uGlowBoost.value = beforeImpact ? 0.20 + tension*0.14 : phase === 'flash' ? 0.60 : phase === 'shock' ? 0.35 : 0.16;
        }
        if (bloomPassRef.current) {
          bloomPassRef.current.strength = beforeImpact ? 0.85 + 0.38*tension :
            phase === 'flash' ? 1.55 - p*0.35 : phase === 'shock' ? 1.15 - p*0.20 :
            phase === 'nebula' ? 0.92 : phase === 'remnant' ? 1.10 : 0.70;
        }

        cataclysmCameraPose(frame,prefersReducedMotion,cataclysmPose);
        const camBlend = 1-Math.exp(-motionDt*(phase === 'flash' ? 4.5 : 2.6));
        _scratchA.set(cataclysmPose.x,cataclysmPose.y,cataclysmPose.z);
        camera.position.lerp(_scratchA,camBlend);
        camera.fov = THREE.MathUtils.lerp(camera.fov,cataclysmPose.fov,camBlend);
        camera.updateProjectionMatrix();
        camera.up.set(0,1,0);
        camera.lookAt(_scratchOrigin);
        if (cs.elapsed >= CATACLYSM_TOTAL) handleRestoreSystem();
      } else {
        // Normal planetary orbital animation
        for (let i = 1; i < CELESTIAL_DATA.length; i++) {
          const p = CELESTIAL_DATA[i];
          const item = planetsMapRef.current.get(p.id);
          if (!item) continue;

          if(orbitDays!==0&&p.period>0)item.orbitAngle=wrapAstronomyAngle(item.orbitAngle+orbitalAngleStep(p.period,orbitDays));

          const a = p.distance;
          const e = p.eccentricity;
          const theta = item.orbitAngle;
          const r = (a * (1 - e * e)) / (1 + e * Math.cos(theta));

          item.mesh.position.set(r * Math.cos(theta), 0, r * Math.sin(theta));
          const isAxialAllowed=shouldPlanetRotateAxially(p.id,astroPaused,pausedAxialPlanetsRef.current);
          const nextSpinFactor=isAxialAllowed?THREE.MathUtils.damp(item.currentSpinFactor??1,1,6.5,astroDt):0;
          item.currentSpinFactor=nextSpinFactor;
          const spinTarget=item.spinMesh||item.mesh;
          const physRotRate=getAxialRate(p.id,p.axialTilt);
          const axialStep=effectiveAxialStep(physRotRate,simSpeed,smoothAxialMul*nextSpinFactor,astroDt,isAxialAllowed);
          if(axialStep!==0)spinTarget.rotation.y=wrapAstronomyAngle(spinTarget.rotation.y+axialStep);

          // Decorative nutation remains subtle and freezes with the selected body's spin.
          const nutAmp=getPlanetaryNutationAmplitude(p.id);
          if(item.tiltGroup&&nutAmp>0&&axialStep!==0){
            const phase=(item.tiltGroup.userData.axialNutationPhase??i*1.7)+astroDt*simSpeed*smoothAxialMul*nextSpinFactor*.42;
            item.tiltGroup.userData.axialNutationPhase=wrapAstronomyAngle(phase);
            item.tiltGroup.rotation.x=Math.sin(phase)*nutAmp;
          }

          // Differential atmospheric super-rotation for Venus & gas giants
          if (p.id === 'venus') {
            const vClouds = item.mesh.getObjectByName('venus-super-clouds');
            if (vClouds && axialStep !== 0) {
              vClouds.rotation.y = wrapAstronomyAngle(vClouds.rotation.y + axialStep * VENUS_CLOUD_SUPER_ROTATION);
            }
          } else if (p.id === 'jupiter' || p.id === 'saturn' || p.id === 'neptune') {
            const jet = item.mesh.getObjectByName(`${p.id}-jetstream`);
            if (jet && axialStep !== 0) {
              jet.rotation.y = wrapAstronomyAngle(jet.rotation.y + axialStep * GAS_GIANT_BAND_DRIFT_RATIO);
            }
          }

          // Update orbit line + volumetric circulating light-beam ribbon + subtle music bass pulse
          const orbitLine = orbitLinesMapRef.current.get(p.id);
          const trailOpacityVal = Math.min(0.98, 0.72 + mBass * 0.24);
          const dirVal = simSpeedRef.current >= 0 ? 1.0 : -1.0;
          const isSelVal = p.id === selectedBodyIdRef.current ? 1.0 : 0.0;
          if (orbitLine && orbitLine.material instanceof THREE.ShaderMaterial) {
            orbitLine.material.uniforms.uCurrentAngle.value = item.orbitAngle;
            orbitLine.material.uniforms.uDirection.value = dirVal;
            orbitLine.material.uniforms.uSelected.value = isSelVal;
            if (orbitLine.material.uniforms.uTime) {
              orbitLine.material.uniforms.uTime.value = elapsedReal;
            }
            if (orbitLine.material.uniforms.uTrailOpacity) {
              orbitLine.material.uniforms.uTrailOpacity.value = trailOpacityVal;
            }
          }
          const orbitBeam = orbitBeamsMapRef.current.get(p.id);
          if (orbitBeam && orbitBeam.material instanceof THREE.ShaderMaterial) {
            orbitBeam.material.uniforms.uCurrentAngle.value = item.orbitAngle;
            orbitBeam.material.uniforms.uDirection.value = dirVal;
            orbitBeam.material.uniforms.uSelected.value = isSelVal;
            orbitBeam.material.uniforms.uTime.value = elapsedReal;
            orbitBeam.material.uniforms.uTrailOpacity.value = Math.min(0.95, 0.68 + mBass * 0.22);
          }

          // Update planetary ring shader planet center for real shadow casting (zero GC) + subtle icy drift & caustic time
          if (p.hasRings) {
            const ring = item.mesh.getObjectByName(`${p.id}-ring`) as THREE.Mesh;
            const ringDrift=effectiveAxialStep(Math.sign(physRotRate)*.027,simSpeed,smoothAxialMul*nextSpinFactor,astroDt,isAxialAllowed);
            if (ring) {
              if (ringDrift !== 0) ring.rotation.z += ringDrift;
              if (ring.material instanceof THREE.ShaderMaterial) {
                item.mesh.getWorldPosition(_scratchA);
                ring.material.uniforms.uPlanetCenter.value.copy(_scratchA);
                if (ring.material.uniforms.uTime) {
                  ring.material.uniforms.uTime.value = elapsedReal;
                }
              }
            }
            const ringDust = item.mesh.getObjectByName(`${p.id}-ring-dust`);
            if (ringDust && ringDrift !== 0) {
              ringDust.rotation.y += ringDrift * 1.15;
            }
          }

          if (p.id === 'earth') {
            // Atmospheric super-rotation differential drift around Earth's tilted polar axis
            const clouds = item.mesh.getObjectByName('earth-clouds');
            if (clouds) {
              if(axialStep!==0)clouds.rotation.y=wrapAstronomyAngle(clouds.rotation.y+axialStep*CLOUD_DRIFT_RATIO);
            }

            const outerAtmo = item.mesh.getObjectByName('earth-outer-atmosphere') as THREE.Mesh;
            if (outerAtmo && outerAtmo.material instanceof THREE.ShaderMaterial) {
              outerAtmo.material.uniforms.uSunPosition.value.set(0, 0, 0);
              if (outerAtmo.material.uniforms.uTime) {
                outerAtmo.material.uniforms.uTime.value = elapsedReal;
              }
            }

            const nightLights = item.mesh.getObjectByName('earth-night-lights') as THREE.Mesh;
            if (nightLights && nightLights.material instanceof THREE.ShaderMaterial) {
              nightLights.material.uniforms.uSunPosition.value.set(0, 0, 0);
            }

            // Lunar orbit uses the axial clock in both modes, preserving the sidereal
            // ratio and synchronous rotation. The parent tilt is independent of Earth spin.
            const moonPivot=item.mesh.getObjectByName('moon-pivot') as THREE.Group;
            const moonOrbitStep=effectiveAxialStep(getAxialRate('moon',MOON_DATA.axialTilt),simSpeed,1,astroDt);
            if(moonPivot&&moonOrbitStep!==0)moonPivot.rotation.y=wrapAstronomyAngle(moonPivot.rotation.y+moonOrbitStep);
            const isMoonAxialAllowed=shouldPlanetRotateAxially('moon',astroPaused,pausedAxialPlanetsRef.current)&&axialSpinSpeedRef.current>0&&simSpeed!==0;
            if(moonMeshRef.current&&astroDt>0){
              moonMeshRef.current.rotation.y=nextMoonLocalSpin(moonMeshRef.current.rotation.y,moonOrbitStep,smoothAxialMul,astroDt,isMoonAxialAllowed,
                Math.abs(axialSpinSpeedRef.current-1)<.0001&&Math.abs(smoothAxialMul-1)<.01);
            }

            // ISS keeps its visual orbit, synchronized with signed simulation speed.
            const issPivot=item.mesh.getObjectByName('iss-pivot') as THREE.Group;
            if(issPivot&&astroDt>0)issPivot.rotation.y=wrapAstronomyAngle(issPivot.rotation.y-effectiveAxialStep(2.28,simSpeed,1,astroDt));
          }
        }

        // Update optional 3D polar axis & equatorial spin-direction guide on selected body
        const ag = axisGuideRef.current;
        if (ag) {
          const shouldShow = showAxisGuidesRef.current && !cutsceneRef.current.active;
          ag.group.visible = shouldShow;
          if (shouldShow) {
            const selId = selectedBodyIdRef.current;
            const selEntry = planetsMapRef.current.get(selId);
            if (selEntry) {
              const parentObj = selEntry.tiltGroup || selEntry.mesh;
              if (ag.attachedBodyId !== selId || ag.group.parent !== parentObj) {
                parentObj.add(ag.group);
                ag.attachedBodyId = selId;
                const prof = getPlanetCameraProfile(selId);
                ag.group.scale.setScalar(prof.visualRadius);
                const isRetro = isVisualSpinRetrograde(selEntry.data.axialTilt, selEntry.data.rotSpeed);
                const col = isRetro ? 0xf59e0b : 0x38bdf8;
                ag.lineMat.color.setHex(col);
                ag.accentMat.color.setHex(col);
                // Invert arc orientation when local spin is negative so arrowheads match spin direction
                ag.arcGroup.scale.x = getAxialRate(selId,selEntry.data.axialTilt) < 0 ? -1 : 1;
              }
              const spinRate = getAxialRate(selId,selEntry.data.axialTilt);
              const isSelAllowed=shouldPlanetRotateAxially(selId,astroPaused,pausedAxialPlanetsRef.current);
              const guideStep=effectiveAxialStep(spinRate,simSpeed,smoothAxialMul*.55,astroDt,isSelAllowed);
              if(guideStep!==0)ag.arcGroup.rotation.y=wrapAstronomyAngle(ag.arcGroup.rotation.y+guideStep);
            }
          }
        }
      }

      const selectedObj = planetsMapRef.current.get(selectedBodyIdRef.current);

      // Camera Mode Handlers (zero-GC scratch vectors + frame-rate-independent exponential damping)
      const cMode = cameraModeRef.current;
      const isEarthSurface=cMode==='SURFACE'&&selectedBodyIdRef.current==='earth';
      if(!isEarthSurface||document.hidden||cutsceneRef.current.active){audioRef.current?.updateEarthWeatherAudio(null);audioRef.current?.updateEarthScooterAudio(null);}
      const inCinema=cMode==='CINEMATIC';
      const suppressOverlays=isEarthSurface||inCinema;
      if(!cutsceneRef.current.active&&(suppressOverlays || earthOverlayWasActiveRef.current)){
        const prefs=surfaceLayerPreferencesRef.current;
        const showTrail=inCinema?false:isEarthSurface?earthOrbitOverlayRef.current:prefs.orbits;
        orbitLinesMapRef.current.forEach(l=>{l.visible=showTrail;});
        orbitBeamsMapRef.current.forEach(l=>{l.visible=showTrail;});
        if(asteroidBeltRef.current)asteroidBeltRef.current.visible=!suppressOverlays&&prefs.belts;
        if(asteroidRocksRef.current)asteroidRocksRef.current.visible=!suppressOverlays&&prefs.belts;
        if(kuiperBeltRef.current)kuiperBeltRef.current.visible=!suppressOverlays&&prefs.belts;
        if(axisGuideRef.current)axisGuideRef.current.group.visible=!suppressOverlays&&showAxisGuidesRef.current;
        if(suppressOverlays!==earthOverlayWasActiveRef.current)spacecraftPackRef.current?.setSpacecraftVisible(!suppressOverlays&&prefs.spacecraft);
        const earthMesh=planetsMapRef.current.get('earth')?.mesh;
        const localOrbit=earthMesh?.getObjectByName('moon-orbit-line');if(localOrbit)localOrbit.visible=showTrail;
        if(issPivotRef.current)issPivotRef.current.visible=!suppressOverlays;
        earthOverlayWasActiveRef.current=suppressOverlays;
      }
      const damp = (rate: number) => 1 - Math.exp(-rate * delta);
      const smoothFov = (targetFov: number, rate = 4.5) => {
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, rate, delta);
          camera.updateProjectionMatrix();
        }
      };

      const cameraDt=document.hidden?0:Math.min(.40,Math.max(0,rawDelta));
      const setExplorationOptics=(pose:MonumentalPose,rate:number)=>{
        const alpha=prefersReducedMotion?1:orbitalFocusBlend(cameraDt,rate);
        const nextFov=THREE.MathUtils.lerp(camera.fov,pose.fov,alpha);
        if(Math.abs(nextFov-camera.fov)>.005||Math.abs(camera.near-pose.near)>.004){camera.fov=nextFov;camera.near=pose.near;camera.updateProjectionMatrix();}
      };
      const getPose=(style:OrbitalShot,body:PlanetRuntime,extras:Partial<MonumentalContext>={})=>{
        const ctx=getExplorationContext(body.data.id,camera.aspect)!;
        return {ctx,pose:sampleMonumentalPose(style,{...ctx,time:elapsedReal,reducedMotion:prefersReducedMotion,...extras})};
      };
      const applyExplorationPose=(pose:MonumentalPose,ctx:MonumentalContext,rate=3.5,moonAnchor=false)=>{
        const alpha=prefersReducedMotion?1:orbitalFocusBlend(cameraDt,rate);
        const center=ctx.center;
        // Translate in the moving reference frame, then interpolate radial
        // position, not a chord through the selected body.
        if(_prevSelectedId===ctx.id){
          const shift=_scratchD.subVectors(center,_prevSelectedPos);
          if(shift.lengthSq()<2500){camera.position.add(shift);controls.target.add(shift);}
        }
        const anchor=moonAnchor&&ctx.moon?ctx.moon:center;
        const safe=moonAnchor&&ctx.moon?getBodySafeCameraRadius('moon'):getBodySafeCameraRadius(ctx.id);
        radialCameraStep(camera.position,pose.position,anchor,safe,alpha,_scratchA);
        camera.position.copy(_scratchA);controls.target.lerp(pose.target,alpha);
        camera.up.lerp(pose.up,alpha).normalize();
        if(camera.up.lengthSq()<.01)camera.up.set(0,1,0);
        camera.lookAt(controls.target);setExplorationOptics(pose,rate);
        cameraRollRef.current=0;
        _prevSelectedPos.copy(center);_prevSelectedId=ctx.id;
      };

      // Restore opaque planet sphere & near plane whenever leaving real-scene 1st-person mode
      if (cMode !== 'SURFACE') {
        if(earthAvatar)earthAvatar.group.visible=false;
        if(earthCollectables)earthCollectables.group.visible=false;
        if(earthScooter)earthScooter.group.visible=false;
        if (realSurfaceRef.current?.group.visible) {
          realSurfaceRef.current.setVisible(false);
        }
        if (hiddenSurfaceMeshesRef.current.length > 0) {
          for (const obj of hiddenSurfaceMeshesRef.current) {
            obj.visible = true;
          }
          hiddenSurfaceMeshesRef.current = [];
          hiddenSurfaceBodyIdRef.current = null;
        }
        if (scene.fog instanceof THREE.FogExp2 && Math.abs(scene.fog.density - 0.000024) > 0.000002) {
          scene.fog.density = 0.000024;
        }
      }

      if (cMode === 'FREE') {
        const f=freeFlyRef.current;
        const isTurbo=Boolean(f.keys['ShiftLeft']||f.keys['ShiftRight']);
        const dt=document.hidden?0:Math.min(.15,Math.max(0,rawDelta));
        const obstacles:CameraObstacle[]=[];
        let clearance=Infinity;
        planetsMapRef.current.forEach((body,id)=>{
          const center=body.mesh.getWorldPosition(new THREE.Vector3()),radius=getBodySafeCameraRadius(id);
          obstacles.push({center,radius});clearance=Math.min(clearance,camera.position.distanceTo(center)-radius);
        });
        const moveSpeed=adaptiveFreeFlightSpeed(f.speed,clearance,isTurbo);
        camera.getWorldDirection(_scratchA).normalize();
        _scratchB.crossVectors(_scratchA,camera.up).normalize();_scratchC.set(0,0,0);
        if(f.keys['KeyW']||f.keys['ArrowUp'])_scratchC.add(_scratchA);
        if(f.keys['KeyS']||f.keys['ArrowDown'])_scratchC.sub(_scratchA);
        if(f.keys['KeyA']||f.keys['ArrowLeft'])_scratchC.sub(_scratchB);
        if(f.keys['KeyD']||f.keys['ArrowRight'])_scratchC.add(_scratchB);
        if(f.keys['Space']||f.keys['KeyE'])_scratchC.y++;
        if(f.keys['KeyC']||f.keys['KeyQ'])_scratchC.y--;
        if(_scratchC.lengthSq()>0)_scratchC.normalize().multiplyScalar(moveSpeed);
        f.velocity.lerp(_scratchC,orbitalFocusBlend(dt,_scratchC.lengthSq()>0?7.5:5.2));
        if(f.velocity.length()>moveSpeed)f.velocity.setLength(moveSpeed);
        if(f.velocity.lengthSq()>.00001&&dt>0){
          _scratchA.copy(camera.position).addScaledVector(f.velocity,dt);
          collisionSafeCameraStep(camera.position,_scratchA,obstacles,_scratchB);
          _scratchD.subVectors(_scratchB,camera.position);
          if(_scratchD.length()<f.velocity.length()*dt*.5)f.velocity.set(0,0,0);
          camera.position.copy(_scratchB);controls.target.add(_scratchD);
        }
        const fov=isTurbo&&f.velocity.length()>40?55:48;
        const near=THREE.MathUtils.clamp(clearance*.14,.035,.5);
        setExplorationOptics({position:camera.position,target:controls.target,up:camera.up,fov,near},4.2);
        controls.minDistance=.1;controls.update();f.position.copy(camera.position);
        if(freeCoordsRef.current)freeCoordsRef.current.innerText=`${Math.round(camera.position.x)}, ${Math.round(camera.position.y)}, ${Math.round(camera.position.z)}`;
      } else if (cMode === 'CINEMATIC' && !cutsceneRef.current.active) {
        const motionDt=document.hidden?0:Math.min(.40,Math.max(0,rawDelta));
        const pending=cinemaPendingRef.current;
        if(pending){
          pending.remaining-=motionDt;
          if(pending.remaining<=0){cinemaPendingRef.current=null;commitCinemaShot(pending.shot,pending.index);setCinemaCutFlash(false);}
        }
        const shot=activeCinemaShotRef.current;
        const duration=cinemaShotDuration(shot,cinemaPaceRef.current);
        if(!cinemaAutoPausedRef.current&&!pending)cinematicTimerRef.current+=motionDt;
        let progress=Math.min(1,cinematicTimerRef.current/duration);
        if(progress>=1&&!pending&&!cinemaAutoPausedRef.current){
          if(cinematicStyleRef.current==='AUTO')nextCinemaShot(1);
          else {cinematicTimerRef.current=duration;setCinemaPaused(true);}
        }
        if(cinemaProgressBarRef.current)cinemaProgressBarRef.current.style.width=`${(progress*100).toFixed(1)}%`;
        const targetObj=planetsMapRef.current.get(shot.bodyId);
        if(targetObj){
          targetObj.mesh.getWorldPosition(_scratchB);
          const sunObj=planetsMapRef.current.get('sun');
          sunObj?.mesh.getWorldPosition(_scratchOrigin);
          const moon=planetsMapRef.current.get('moon')?.mesh.getWorldPosition(new THREE.Vector3());
          const earth=planetsMapRef.current.get('earth')?.mesh.getWorldPosition(new THREE.Vector3());
          const axis=targetObj.tiltGroup?new THREE.Vector3(0,1,0).applyQuaternion(targetObj.tiltGroup.getWorldQuaternion(new THREE.Quaternion())):undefined;
          const framing=cinemaAspectValue(cinemaAspectRef.current);
          const pose=sampleCinemaPose(shot,progress,{center:_scratchB,sun:_scratchOrigin,moon,earth,ringNormal:axis,aspect:framing,reducedMotion:prefersReducedMotion});
          // Match visible crop rather than stretching the scene. The physical
          // projection remains the viewport aspect; shader supplies the mask.
          camera.position.copy(pose.position);camera.up.copy(pose.up);camera.lookAt(pose.target);
          camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(pose.fov/2))*Math.max(1,framing/camera.aspect)));
          camera.near=pose.near;camera.updateProjectionMatrix();
          controls.target.copy(pose.target);
        }
      } else if (cMode === 'CHASE' && selectedObj) {
        const {ctx,pose}=getPose('CHASE',selectedObj,{distance:chaseDistanceRef.current,side:chaseSideRef.current});
        applyExplorationPose(pose,ctx,4.0);
      } else if (cMode === 'SURFACE' && selectedObj) {
        // TRUE Walkable 1st-person planetary exploration inside the REAL Solar System!
        const activeId = selectedObj.data.id;
        const surfProfile = SURFACE_PROFILES[activeId] || SURFACE_PROFILES.earth;
        const camProfile = getPlanetCameraProfile(activeId);
        const rad = camProfile.visualRadius;

        // Crisp depth precision for 1.5km planetary horizon + crystal-clear 75km deep space
        const surfaceNear=activeId==='earth'?.08:.12;
        if (Math.abs(camera.near - surfaceNear) > 0.005) {
          camera.near = surfaceNear;
          camera.updateProjectionMatrix();
        }
        if (scene.fog instanceof THREE.FogExp2 && Math.abs(scene.fog.density - 0.000005) > 0.000001) {
          scene.fog.density = 0.000005;
        }

        // Hide ONLY the opaque sphere/shell of the stood-on body while keeping its REAL 3D rings & moons visible!
        if (hiddenSurfaceBodyIdRef.current !== activeId) {
          for (const obj of hiddenSurfaceMeshesRef.current) {
            obj.visible = true;
          }
          hiddenSurfaceMeshesRef.current = [];
          hiddenSurfaceBodyIdRef.current = activeId;

          const hideObj = (o: THREE.Object3D | null | undefined) => {
            if (o && o.visible) {
              o.visible = false;
              hiddenSurfaceMeshesRef.current.push(o);
            }
          };

          if (activeId === 'sun') {
            hideObj(sunMeshRef.current);
            hideObj(outerCoronaMeshRef.current);
            hideObj(sunHaloSpriteRef.current);
            hideObj(sunProminencesRef.current);
          } else if (activeId === 'moon') {
            hideObj(selectedObj.mesh);
          } else {
            hideObj(selectedObj.spinMesh);
            if (selectedObj.tiltGroup) {
              for (const child of selectedObj.tiltGroup.children) {
                const nm = child.name || '';
                if (
                  nm.endsWith('-atmosphere') || nm.endsWith('-ring-shadow') ||
                  nm === 'earth-clouds' ||
                  nm === 'earth-outer-atmosphere'
                ) {
                  hideObj(child);
                }
              }
            }
          }
        }

        // Stable player input and short physics substeps, independent of orbit playback speed.
        const ks=freeFlyRef.current.keys,wk=surfaceWalkRef.current,tm=touchMoveRef.current;
        const isEarth=activeId==='earth';
        const riding=isEarth&&scooterRef.current.occupied;
        const inputSuspended=isMusicModalOpenRef.current || isPhotoModeRef.current || (isEarth&&earthInventoryOpenRef.current);
        const stepDelta=document.hidden?0:Math.min(Math.max(0,rawDelta),isEarth?.22:.10);
        const gravG=getWorldGravityG(activeId);
        const explorationMode=getExplorationMode(surfProfile);
        const isWalk=explorationMode==='walk';
        if(!inputSuspended){
          if(!isEarth&&ks['KeyQ'])surfaceYawRef.current-=stepDelta*1.55*surfaceSensitivityRef.current;
          if(!isEarth&&ks['KeyE'])surfaceYawRef.current+=stepDelta*1.55*surfaceSensitivityRef.current;
        }
        let yaw=surfaceYawRef.current+surfaceAzimuthRef.current;
        const viewMode=isEarth?earthViewModeRef.current:'FIRST_PERSON';
        const external=isEarth&&viewMode!=='FIRST_PERSON';
        const weather=isEarth?earthWeatherControllerRef.current?.update(document.hidden?0:Math.min(.25,Math.max(0,rawDelta)),elapsedReal,prefersReducedMotion):undefined;
        let movementYaw=external
          ? (characterCameraRigRef.current.initialized?characterCameraRigRef.current.heading:earthViewHeading(viewMode,yaw))
          : yaw;
        const kbFwd=(ks['KeyW']||ks['ArrowUp']?1:0)-(ks['KeyS']||ks['ArrowDown']?1:0);
        const kbStrafe=(ks['KeyD']||ks['ArrowRight']?1:0)-(ks['KeyA']||ks['ArrowLeft']?1:0);
        const input=surfaceMovementRef.current;
        input.forward=inputSuspended?0:kbFwd+tm.y;input.strafe=inputSuspended?0:kbStrafe+tm.x;input.yaw=movementYaw;
        input.weatherWetness=Math.max(weather?.wet??0,(weather?.snowCover??0)*.72);
        input.sprinting=!inputSuspended&&Boolean(ks['ShiftLeft']||ks['ShiftRight']||touchSprintRef.current);
        input.crouching=!inputSuspended&&Boolean(ks['ControlLeft']||ks['ControlRight']||ks['KeyC']||surfaceCrouchRef.current);
        input.gravityG=gravG;input.mode=explorationMode;input.realistic=isEarth;input.jumpRequested=!inputSuspended&&surfaceJumpQueuedRef.current;
        input.vertical=inputSuspended?0:(ks['Space']?1:0)-(input.crouching?1:0);
        surfaceJumpQueuedRef.current=false;
        realSurfaceRef.current?.setWorld(surfProfile);
        const previousDistance=wk.distance;
        const bagStaminaBefore=wk.stamina;
        let impact=0;
        if(riding){
          const scooter=scooterRef.current,oldYaw=scooter.yaw;
          const held=scooterControlsRef.current;
          const throttle=inputSuspended?0:THREE.MathUtils.clamp(input.forward+(held.throttle?1:0)-(held.reverse?1:0),-1,1);
          const steering=inputSuspended?0:THREE.MathUtils.clamp(input.strafe+(held.right?1:0)-(held.left?1:0),-1,1);
          const brake=inputSuspended||input.jumpRequested||Boolean(ks['Space'])||scooterBrakeRef.current||held.brake;
          const moved=stepEarthScooter(scooter,{throttle,steering,brake,wetness:weather?.wet,snow:Math.max(weather?.snow??0,weather?.snowCover??0)},stepDelta,scooterTerrain());
          wk.x=scooter.x;wk.z=scooter.z;wk.y=scooter.y;
          wk.cameraY=THREE.MathUtils.damp(wk.cameraY,wk.y,10,stepDelta);wk.eyeHeight=THREE.MathUtils.damp(wk.eyeHeight,1.43,10,stepDelta);
          wk.vx=Math.sin(scooter.yaw)*scooter.speed;wk.vz=-Math.cos(scooter.yaw)*scooter.speed;wk.vy=0;
          wk.grounded=true;wk.swimming=false;wk.sprinting=false;wk.crouching=false;wk.waterDepth=0;wk.justJumped=false;wk.distance+=moved;wk.stamina=Math.min(1,wk.stamina+stepDelta*.08);
          const turn=Math.atan2(Math.sin(scooter.yaw-oldYaw),Math.cos(scooter.yaw-oldYaw));surfaceYawRef.current+=turn;yaw+=turn;movementYaw+=turn;
          characterHeadingRef.current=scooter.yaw;
          if(!document.hidden&&!inputSuspended)audioRef.current?.updateEarthScooterAudio({speed:scooter.speed,throttle,occupied:true,sheltered:isEarthRainSheltered(wk.x,wk.z),wetness:Math.max(weather?.wet??0,(weather?.snowCover??0)*.7),brake,slip:scooter.slip??0});
          else audioRef.current?.updateEarthScooterAudio(null);
        }else{
          if(isEarth)audioRef.current?.updateEarthScooterAudio(null);
          impact=isEarth?stepEarthExpeditionFrame(wk,input,stepDelta,surfaceGroundAtRef.current,surfaceCollisionRef.current,surfaceWaterAtRef.current,surfaceTraversalSampleRef.current)
            :stepSurfaceWalker(wk,input,stepDelta,surfaceGroundAtRef.current,surfaceCollisionRef.current);
        }
        if(isEarth&&earthInventoryOpenRef.current)wk.stamina=bagStaminaBefore;
        let footKind:Parameters<CosmicAudioEngine['playFootstep']>[0]=getFootstepSurfaceKind(surfProfile);
        if(isEarth){
          const last=lastSurfaceSampleRef.current;
          if(Math.hypot(wk.x-last.x,wk.z-last.z)>.45){sampleEarthTerrain(wk.x,wk.z,surfaceSampleRef.current);last.x=wk.x;last.z=wk.z;}
          const sample=surfaceSampleRef.current;
          const deckHeight=surfaceGroundAtRef.current(wk.x,wk.z)-sample.height;
          footKind=wk.waterDepth>.075?'water':deckHeight>.12||isEarthRainSheltered(wk.x,wk.z)?'wood':(weather?.snowCover??0)>.25||sample.snow>.55?'snow':(weather?.wet??0)>.52&&sample.bareSoil>.27?'mud':sample.trailWeight>.40?(weather?.wet??0)>.32?'wetGravel':'gravel':sample.rockiness>.5?'rock':(weather?.wet??0)>.32?'wetGrass':'grass';
        }
        if(wk.justJumped)audioRef.current?.playFootstep(footKind,false);
        if(impact>2.0)audioRef.current?.playJumpLand(Math.min(1,impact/10),footKind);

        // Foot contact, roll and bob are tied to actual traversed distance, not key presses.
        const horizSpeed=Math.hypot(wk.vx,wk.vz),isSprint=wk.sprinting,crouching=wk.crouching;
        if(isEarth&&!riding)characterHeadingRef.current=updateCharacterHeading(characterHeadingRef.current,wk.vx,wk.vz,yaw,!external,stepDelta);
        const travelled=Math.max(0,wk.distance-previousDistance);
        const motionAmount=prefersReducedMotion?0:isEarth?surfaceMotionRef.current:1;
        let lateralSway=0,viewRoll=0;
        if(!riding&&isWalk&&wk.grounded&&travelled>.0001&&horizSpeed>.24){
          const strideLength=isEarth?(wk.waterDepth>.075?.84:crouching?.44:isSprint?1.08:.72):(crouching?.64:isSprint?1.8:1.25);
          const prevCycle=Math.floor(wk.stridePhase/(Math.PI*2));
          wk.stridePhase+=travelled/strideLength*Math.PI*2;
          const cycle=Math.floor(wk.stridePhase/(Math.PI*2));
          if(cycle>prevCycle)audioRef.current?.playFootstep(footKind,isSprint);
          const gait=Math.sin(wk.stridePhase);
          const bobAmp=(crouching?.022:isSprint?.055:.037)*motionAmount;
          wk.headBob=THREE.MathUtils.damp(wk.headBob,(1-Math.cos(wk.stridePhase))*bobAmp*.5,15,stepDelta);
          lateralSway=gait*(crouching?.012:isSprint?.033:.021)*motionAmount;
          viewRoll=gait*(isSprint?.009:.005)*motionAmount;
        }else if(isEarth&&wk.swimming){
          wk.headBob=THREE.MathUtils.damp(wk.headBob,Math.sin(elapsedReal*2.0)*.018*motionAmount,5,stepDelta);
          lateralSway=Math.sin(elapsedReal*1.0)*.014*motionAmount;
        }else{
          wk.headBob=THREE.MathUtils.damp(wk.headBob,0,14,stepDelta);
        }
        // Compact yaw values after hours of keyboard exploration.
        if(Math.abs(wk.stridePhase)>Math.PI*20000)wk.stridePhase%=Math.PI*2;
        const fovBoost=!external&&isSprint&&horizSpeed>3.2?3.3*motionAmount:0;
        const viewFovScale=external?(viewMode==='FRONT'?.78:.92):1;
        const targetFov=THREE.MathUtils.clamp(surfaceFovRef.current*viewFovScale+fovBoost,external?28:18,98);
        smoothFov(targetFov,7.5);

        selectedObj.mesh.getWorldPosition(_scratchB);

        // Compute REAL 3D Sun direction from the observer's planet
        const sunDir = _scratchD;
        if (activeId === 'sun') {
          sunDir.set(1, 0.22, -0.25).normalize();
        } else {
          sunDir.copy(_scratchOrigin).sub(_scratchB);
          if (sunDir.lengthSq() < 1e-4) sunDir.set(1, 0, 0);
          else sunDir.normalize();
        }

        // Build orthonormal basis around real Sun vector so Day / Dusk / Night match actual solar elevation
        const wUp = _scratchA.set(0, 1, 0);
        const u2 = _scratchC.copy(wUp).addScaledVector(sunDir, -wUp.dot(sunDir));
        if (u2.lengthSq() < 1e-4) u2.set(0, 0, 1);
        else u2.normalize();
        const u3 = _surfU3.crossVectors(u2, sunDir).normalize();

        const modeT = surfaceTimeModeRef.current;
        // Walking far actually rotates your planet position subtly beneath the real stars & Sun!
        const hikeTiltLon=isEarth?wk.z*-1.57e-7:THREE.MathUtils.clamp(wk.z*-0.00055,-1.2,1.2);
        const hikeTiltLat=isEarth?wk.x*1.57e-7:THREE.MathUtils.clamp(wk.x*.00045,-.8,.8);
        let elevRad = THREE.MathUtils.degToRad(5.5);
        if (modeT === 'day') elevRad = THREE.MathUtils.degToRad(isEarth?41:32) + hikeTiltLon;
        else if (modeT === 'dusk') elevRad = THREE.MathUtils.degToRad(5.5) + hikeTiltLon;
        else if (modeT === 'night') elevRad = THREE.MathUtils.degToRad(-28) + hikeTiltLon;
        else {
          if (!surfacePanPausedRef.current) {
            surfaceLonOffsetRef.current += delta * 0.14;
          }
          elevRad = Math.sin(surfaceLonOffsetRef.current) * 0.72 + hikeTiltLon * 0.5;
        }

        if(isEarth&&weather&&!document.hidden){
          const sample=surfaceSampleRef.current;
          const riverSide=Math.sign(earthRiverCenter(wk.z)-wk.x);
          audioRef.current?.updateEarthWeatherAudio({rain:weather.rain,wind:Math.min(1,Math.hypot(weather.windX,weather.windZ)/11),lightning:weather.lightning,
            sheltered:isEarthRainSheltered(wk.x,wk.z),daylight:THREE.MathUtils.smoothstep(THREE.MathUtils.radToDeg(elevRad),-7,16),
            forest:sample.forest,riverDistance:sample.riverDistance,riverPan:riverSide*Math.cos(movementYaw),waterDepth:wk.waterDepth,snowfall:weather.snow,snowCover:weather.snowCover});
        }

        // Stand at elevated latitude on ringed giants so their real 3D rings arch overhead across the sky
        const latAng = (activeId === 'saturn' || activeId === 'uranus' ? 0.52 : 0.22) + hikeTiltLat;
        const localUp = _surfLocalUp
          .copy(sunDir).multiplyScalar(Math.sin(elevRad))
          .addScaledVector(u2, Math.cos(elevRad) * Math.cos(latAng))
          .addScaledVector(u3, Math.cos(elevRad) * Math.sin(latAng))
          .normalize();

        const surfaceR = activeId === 'sun' ? rad * 1.15 : rad * 1.045;
        // Anchor horizon rig directly on planet surface; raise camera eyes above ground height + jump + bob!
        camera.position.copy(_scratchB).addScaledVector(localUp, surfaceR);
        const eyeOffset=(isEarth?wk.cameraY:wk.y)+wk.eyeHeight+(external?0:wk.headBob+wk.landingOffset*motionAmount);

        if (realSurfaceRef.current) {
          realSurfaceRef.current.setVisible(true);
          const telem = realSurfaceRef.current.update(
            delta,
            camera.position,
            localUp,
            sunDir,
            wk.x,
            wk.z,
            surfacePanPausedRef.current,
            eyeOffset,
            isSoftwareGl || (isEarth?effectiveEarthQuality():graphicsQualityRef.current)==='LOW'?'low':(isEarth?effectiveEarthQuality():graphicsQualityRef.current)==='MEDIUM'?'medium':'high',
            weather,isEarth?earthGraphicsRef.current:undefined,isEarth&&earthInventoryRef.current.lanternOn,isEarth?movementYaw:undefined,
            isEarth?earthRenderProfile.shadow:undefined
          );
          if(isEarth){const stamp=String(earthRenderProfile.anisotropy);if(stamp!==earthTextureStamp){earthTextureStamp=stamp;applyEarthTextureQuality(realSurfaceRef.current.group);}}
          if (elapsedReal - surfaceLastUiUpdateRef.current > 0.22) {
            surfaceLastUiUpdateRef.current = elapsedReal;
            if (surfacePhaseTextRef.current) {
              surfacePhaseTextRef.current.innerText = telem.phaseLabel;
            }
            if (surfaceElevTextRef.current) {
              const sign = telem.sunElevDeg >= 0 ? '+' : '';
              surfaceElevTextRef.current.innerText = `Sol ${sign}${telem.sunElevDeg.toFixed(0)}°`;
            }
            if (surfaceCompassRef.current) {
              const deg = (((movementYaw * 180) / Math.PI) % 360 + 360) % 360;
              const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
              const lbl = dirs[Math.round(deg / 45) % 8];
              surfaceCompassRef.current.innerText = `${lbl} ${Math.round(deg).toString().padStart(3, '0')}°`;
            }
            if (surfaceWalkerStatsRef.current) {
              const altitude = isWalk ? wk.y - telem.groundY : wk.altitude;
              surfaceWalkerStatsRef.current.innerText = isEarth?`Alt. local ${telem.groundY>=0?'+':''}${telem.groundY.toFixed(1)} m · ${horizSpeed.toFixed(1)} m/s · ${Math.round(wk.distance)} m`:`${isWalk ? 'Solo' : 'Alt'} +${Math.max(0, altitude).toFixed(1)} m · ${horizSpeed.toFixed(1)} m/s · ${Math.round(wk.distance)} m`;
            }
            if(isEarth){
              if(weather){
                const labels:Record<EarthWeatherPreset,string>={clear:'Céu limpo',overcast:'Nublado',rain:'Chuva',thunder:'Tempestade',fog:'Neblina',snow:'Neve'};
                const label=labels[weather.activeMode];
                if(label!==activeWeatherLabelRef.current){activeWeatherLabelRef.current=label;setEarthActiveWeather(label);}
              }
              const biome=expeditionBiome(surfaceSampleRef.current);
              if(biome!==surfaceBiomeRef.current){surfaceBiomeRef.current=biome;setSurfaceBiome(biome);}
              const updated=visitExpeditionGoal(expeditionRef.current,wk.x,wk.z);
              if(updated!==expeditionRef.current){expeditionRef.current=updated;setExpedition(updated);saveExpeditionState(updated);audioRef.current?.playHoloClick();}
              const complete=updated.visited===expeditionCompleteMask;
              const target=EXPEDITION_GOALS[updated.active];
              if(!complete&&target){
                const b=expeditionBearing(wk.x,wk.z,target.x,target.z,movementYaw,expeditionBearingRef.current);
                const dirs=['N','NE','L','SE','S','SO','O','NO'];
                const relative=Math.abs(b.relative)<22?'à frente':Math.abs(b.relative)>150?'atrás':b.relative>0?'à direita':'à esquerda';
                if(surfaceWaypointDistanceRef.current)surfaceWaypointDistanceRef.current.textContent=`${Math.round(b.distance)} m`;
                if(surfaceWaypointBearingRef.current)surfaceWaypointBearingRef.current.textContent=`${dirs[Math.round(b.bearing/45)%8]} ${Math.round(b.bearing)%360}° · ${relative}`;
              }else{
                if(surfaceWaypointDistanceRef.current)surfaceWaypointDistanceRef.current.textContent='Rota concluída';
                if(surfaceWaypointBearingRef.current)surfaceWaypointBearingRef.current.textContent='Explore livremente';
              }
              if(surfaceWaypointProgressRef.current)surfaceWaypointProgressRef.current.textContent=`${expeditionVisitedCount(updated.visited)}/${EXPEDITION_GOALS.length} locais`;
              const near=findGameInteraction();
              const previous=earthInteractionRef.current;
              if(previous?.id!==near?.id||previous?.enabled!==near?.enabled||previous?.detail!==near?.detail){
                earthInteractionRef.current=near;setEarthInteraction(near);
              }
              if(surfaceWetnessTextRef.current)surfaceWetnessTextRef.current.textContent=`${Math.round((weather?.wet??0)*100)}%`;
              if(surfaceWaterTextRef.current)surfaceWaterTextRef.current.textContent=wk.swimming?'A nado':wk.waterDepth>.075?`Vau ${wk.waterDepth.toFixed(1)} m`:'Solo seco';
              if(surfaceStaminaTextRef.current)surfaceStaminaTextRef.current.textContent=`${Math.round(wk.stamina*100)}%`;
              if(surfaceStanceTextRef.current)surfaceStanceTextRef.current.textContent=riding?(scooterRef.current.blockedTime!>.55?`Manobre ou dê ré · ${Math.round(horizSpeed*3.6)} km/h`:`Lambretinha · ${Math.round(horizSpeed*3.6)} km/h`):wk.swimming?'Nadando':!wk.grounded?'No ar':crouching?'Agachado':isSprint?'Correndo':horizSpeed>.18?'Caminhando':'Parado';
            }
            if (surfaceBaseDistRef.current) {
              surfaceBaseDistRef.current.innerText = `Base ${Math.round(telem.landmarkDistM)}m`;
            }
            if (surfaceNearestPlanetRef.current) {
              let nearName = '';
              let nearDist = Infinity;
              planetsMapRef.current.forEach((bObj, bId) => {
                if (bId === activeId) return;
                bObj.mesh.getWorldPosition(_scratchA);
                const d = _scratchA.distanceTo(_scratchB);
                if (d < nearDist) {
                  nearDist = d;
                  nearName = bObj.data.name;
                }
              });
              if (nearName) {
                const realLabel = nearDist < 45 ? `${Math.round(nearDist * 20700)} km` : `${(nearDist / 160).toFixed(2)} UA`;
                surfaceNearestPlanetRef.current.innerText = `${nearName} · ${realLabel}`;
              }
            }
          }
        }

        if(isEarth&&realSurfaceRef.current){
          earthCollectables??=createEarthCollectables();
          const surface=realSurfaceRef.current;
          if(earthCollectables.group.parent!==surface.group)surface.group.add(earthCollectables.group);
          earthCollectables.group.visible=true;
          earthCollectables.update(earthInventoryRef.current,wk.x,wk.z,elapsedReal,surfaceGroundAtRef.current,prefersReducedMotion);
          earthScooter??=createEarthScooter();
          if(earthScooter.group.parent!==surface.group)surface.group.add(earthScooter.group);
          const scooter=scooterRef.current;if(!scooter.occupied)scooter.y=surfaceGroundAtRef.current(scooter.x,scooter.z);
          earthScooter.update({dt:stepDelta,x:scooter.x-wk.x,y:scooter.y,z:scooter.z-wk.z,yaw:-scooter.yaw,speed:scooter.speed,steer:scooter.steer,occupied:scooter.occupied,visible:Math.hypot(scooter.x-wk.x,scooter.z-wk.z)<110});
        }else{if(earthCollectables)earthCollectables.group.visible=false;if(earthScooter)earthScooter.group.visible=false;}

        // The local terrain rig is anchored at the walker coordinates. The
        // avatar and camera live in that same meter-space; neither can drift
        // as the large planetary scene rotates under the walker.
        if(isEarth&&realSurfaceRef.current&&external){
          earthAvatar??=createEarthAvatar({softwareGl:isSoftwareGl});
          const surface=realSurfaceRef.current,rig=characterCameraRigRef.current;
          if(earthAvatar.group.parent!==surface.group)surface.group.add(earthAvatar.group);
          earthAvatar.group.position.set(riding?-Math.sin(scooterRef.current.yaw)*.045:0,wk.y+(riding?.12:0),riding?Math.cos(scooterRef.current.yaw)*.045:0);
          const state:EarthAvatarState=riding?'ride':wk.swimming?'swim':!wk.grounded?(wk.vy>0?'jump':'fall'):crouching?'crouch':isSprint?'sprint':horizSpeed>.15?'walk':'idle';
          earthAvatar.update({dt:stepDelta,velocityX:wk.vx,velocityZ:wk.vz,verticalVelocity:wk.vy,yaw:-characterHeadingRef.current,state,grounded:wk.grounded,time:elapsedReal});
          if(riding||!earthGraphicsRef.current.shadows){const contact=earthAvatar.group.getObjectByName('avatar-soft-contact-shadow');if(contact)contact.visible=false;}
          earthAvatar.group.visible=false;
          if(external){
            const pose=sampleEarthCharacterCamera(rig,{mode:viewMode as 'REAR'|'FRONT',yaw,pitch:surfacePitchRef.current,dt:stepDelta,
              walkX:wk.x,walkZ:wk.z,bodyY:wk.y,eyeY:eyeOffset,crouching,swimming:wk.swimming,sprinting:isSprint,reducedMotion:prefersReducedMotion,
              groundAt:surfaceGroundAtRef.current,blockedAt:(x,y,z)=>surfaceCollisionRef.current(x,z)||
                (isEarthRainSheltered(x,z)&&y>surfaceGroundAtRef.current(x,z)+2.15)});
            earthAvatar.group.visible=pose.avatarVisible;
            camera.position.set(pose.position.x,pose.position.y,pose.position.z).applyQuaternion(surface.group.quaternion).add(surface.group.position);
            _surfLookDir.set(pose.target.x,pose.target.y,pose.target.z).applyQuaternion(surface.group.quaternion).add(surface.group.position);
            camera.up.copy(localUp);cameraRollRef.current=0;camera.lookAt(_surfLookDir);
          }
        }else if(earthAvatar)earthAvatar.group.visible=false;
        if(!external){
        // Smooth grounded eye height and camera motion along planet zenith.
        camera.position.addScaledVector(localUp, eyeOffset);

        // Lock look basis directly to the terrain rig quaternion so WASD walks straight toward
        // every visible rock, ridge, crater, and surface landmarks with zero drift.
        const fwd0 = _scratchC.set(0, 0, -1);
        const right0 = _surfRight.set(1, 0, 0);
        if (realSurfaceRef.current) {
          fwd0.applyQuaternion(realSurfaceRef.current.group.quaternion).normalize();
          right0.applyQuaternion(realSurfaceRef.current.group.quaternion).normalize();
        }
        if(lateralSway!==0)camera.position.addScaledVector(right0,lateralSway);
        const pitch=surfacePitchRef.current;
        const cosP = Math.cos(pitch);
        const lookDir = _surfLookDir
          .copy(fwd0).multiplyScalar(Math.cos(yaw) * cosP)
          .addScaledVector(right0, Math.sin(yaw) * cosP)
          .addScaledVector(localUp, Math.sin(pitch))
          .normalize();

        cameraRollRef.current=0;
        camera.up.copy(localUp);
        if(viewRoll!==0)camera.up.applyAxisAngle(lookDir,viewRoll).normalize();
        camera.lookAt(
          camera.position.x + lookDir.x * 200,
          camera.position.y + lookDir.y * 200,
          camera.position.z + lookDir.z * 200
        );

        }
        _prevSelectedPos.copy(_scratchB);
        _prevSelectedId = activeId;
      } else if (cMode === 'TOUR' && !cutsceneRef.current.active) {
        let activeId=selectedBodyIdRef.current;
        let dwell=activeId==='earth'||activeId==='saturn'?12:9;
        if(!tourPausedRef.current)tourTimerRef.current+=cameraDt;
        if(!tourPausedRef.current&&tourTimerRef.current>=dwell){
          tourTimerRef.current=0;tourIndexRef.current=(tourIndexRef.current+1)%CELESTIAL_DATA.length;
          const next=CELESTIAL_DATA[tourIndexRef.current];setSelectedBody(next);selectedBodyIdRef.current=next.id;activeId=next.id;
          dwell=activeId==='earth'||activeId==='saturn'?12:9;audioRef.current?.playWhoosh();
        }
        const progress=Math.min(1,tourTimerRef.current/dwell);
        if(tourProgressBarRef.current)tourProgressBarRef.current.style.width=`${(progress*100).toFixed(1)}%`;
        const body=planetsMapRef.current.get(activeId);
        if(body){const {ctx,pose}=getPose('TOUR',body,{progress});applyExplorationPose(pose,ctx,3.5);}
      } else if (cMode === 'ORBITAL' && selectedObj && !cutsceneRef.current.active) {
        const rate=prefersReducedMotion?20:POV_SPEED_CONFIG[povSpeedRef.current].dampRate;
        if(!isPhotoModeRef.current){
          const pov=planetPOVRef.current;
          const earthView=selectedObj.data.id==='earth'?earthPerspectiveRef.current:'DEFAULT';
          const shot:OrbitalShot=pov!=='DEFAULT'?pov:earthView;
          if(shot!=='DEFAULT'){
            controls.enabled=false;
            const {ctx,pose}=getPose(shot,selectedObj);
            applyExplorationPose(pose,ctx,rate,shot==='EARTHRISE');
          }else{
            controls.enabled=true;cameraRollRef.current=0;camera.up.set(0,1,0);
            selectedObj.mesh.getWorldPosition(_scratchB);
            const id=selectedObj.data.id,r=getPlanetCameraProfile(id).visualRadius;
            const alpha=orbitalFocusBlend(cameraDt,Math.max(rate,3.2));
            controls.minDistance=getBodySafeCameraRadius(id);
            if(_prevSelectedId===id){
              _scratchD.subVectors(_scratchB,_prevSelectedPos);
              if(_scratchD.lengthSq()<2500){camera.position.add(_scratchD);controls.target.add(_scratchD);}
            }
            if(cameraOffsetRef.current.lengthSq()>0){
              if(_prevSelectedId!==id){
                const fresh=getPose('DEFAULT',selectedObj);
                cameraOffsetRef.current.copy(fresh.pose.position).sub(fresh.ctx.center);
              }
              _scratchA.copy(_scratchB).add(cameraOffsetRef.current);
              radialCameraStep(camera.position,_scratchA,_scratchB,controls.minDistance,alpha,_scratchC);
              camera.position.copy(_scratchC);controls.target.lerp(_scratchB,alpha);
              const tolerance=orbitalFocusTolerance(r);
              if(camera.position.distanceTo(_scratchA)<tolerance&&controls.target.distanceTo(_scratchB)<tolerance){
                camera.position.copy(_scratchA);controls.target.copy(_scratchB);cameraOffsetRef.current.set(0,0,0);
              }
            }else controls.target.lerp(_scratchB,alpha);
            setExplorationOptics({position:camera.position,target:controls.target,up:camera.up,fov:45,near:monumentalNearPlane(id,camera.position.distanceTo(_scratchB)-r)},rate);
            _prevSelectedPos.copy(_scratchB);_prevSelectedId=id;
            controls.update();
          }
        }else controls.update();
      } else if (['ECLIPSE','POLE','RINGS','DRONE'].includes(cMode)&&selectedObj&&!cutsceneRef.current.active) {
        const pace=dronePaceRef.current==='slow'?.55:dronePaceRef.current==='agile'?1.55:1;
        const {ctx,pose}=getPose(cMode as OrbitalShot,selectedObj,{eclipseOffset:eclipseOffsetRef.current,hemisphere:poleHemisphereRef.current,time:elapsedReal*(cMode==='DRONE'?pace:1)});
        applyExplorationPose(pose,ctx,3.9);
      } else if (cMode === 'SYSTEM' && !cutsceneRef.current.active) {
        const pose=sampleSystemPose(camera.aspect,systemAngleRef.current==='flat',elapsedReal,prefersReducedMotion);
        const ctx:MonumentalContext={id:'sun',center:new THREE.Vector3(),aspect:camera.aspect};
        applyExplorationPose(pose,ctx,2.8);
      } else if ((cMode === 'TOP' || cMode === 'SIDE') && selectedObj&&!cutsceneRef.current.active) {
        camera.up.set(0,1,0);cameraRollRef.current=0;
        selectedObj.mesh.getWorldPosition(_scratchB);
        const id=selectedObj.data.id,rad=getPlanetCameraProfile(id).visualRadius;
        const alpha=orbitalFocusBlend(cameraDt,3.9);
        controls.minDistance=getBodySafeCameraRadius(id);
        if(_prevSelectedId===id){_scratchD.subVectors(_scratchB,_prevSelectedPos);if(_scratchD.lengthSq()<2500){camera.position.add(_scratchD);controls.target.add(_scratchD);}}
        if(camTransitionActiveRef.current){
          const pose=id==='sun'?sampleSystemPose(camera.aspect,cMode==='TOP',0,true):getPose(cMode,selectedObj).pose;
          radialCameraStep(camera.position,pose.position,_scratchB,controls.minDistance,alpha,_scratchC);
          camera.position.copy(_scratchC);controls.target.lerp(pose.target,alpha);
          if(camera.position.distanceTo(pose.position)<orbitalFocusTolerance(rad)&&controls.target.distanceTo(pose.target)<orbitalFocusTolerance(rad))camTransitionActiveRef.current=false;
        }
        setExplorationOptics({position:camera.position,target:controls.target,up:camera.up,fov:id==='sun'?52:46,near:monumentalNearPlane(id,camera.position.distanceTo(_scratchB)-rad)},4);
        _prevSelectedPos.copy(_scratchB);_prevSelectedId=id;controls.update();
      }

      // Universal Anti-Clip Safety Guard: mathematically prevents entering ANY planet, Moon, or the Sun
      // across ORBITAL, FREE, CHASE, SURFACE, TOUR, and CINEMATIC modes (including mid-transition chords).
      if (!cutsceneRef.current.active) {
        planetsMapRef.current.forEach((bodyObj, bodyId) => {
          // Allow standing directly on the selected real planet in 1st-person SURFACE mode
          if (cMode === 'SURFACE' && bodyId === selectedBodyIdRef.current) return;
          bodyObj.mesh.getWorldPosition(_scratchD);
          const safeMin = getBodySafeCameraRadius(bodyId);
          const res = clampCameraOutsideSphere(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _scratchD.x,
            _scratchD.y,
            _scratchD.z,
            safeMin
          );
          if (res.clamped) {
            _scratchA.copy(camera.position);
            camera.position.set(res.x, res.y, res.z);
            if(cMode==='FREE')controls.target.add(_scratchD.subVectors(camera.position,_scratchA));
            else if(cMode!=='CINEMATIC'&&cMode!=='SURFACE')camera.lookAt(controls.target);
          }
        });
      }

      // Cinema-only close-body geometry, detail maps and ring particle budget.
      const heroTarget=cinemaActive?planetsMapRef.current.get(activeCinemaShotRef.current.bodyId):undefined;
      const heroDistance=heroTarget?heroTarget.mesh.getWorldPosition(_scratchD).distanceTo(camera.position):undefined;
      cinemaHero.update(heroTarget?.data.id??null,cinemaActive,isSoftwareGl?.35:cinemaQualityRef.current==='FIDELITY'?1:cinemaQualityRef.current==='STUDIO'?.85:.65,heroDistance,elapsedReal);

      if(scaleTelemetryRef.current&&selectedObj&&cMode!=='SYSTEM'){
        const r=getPlanetCameraProfile(selectedObj.data.id).visualRadius;
        const d=selectedObj.mesh.getWorldPosition(_scratchD).distanceTo(camera.position);
        if(d>r){const angular=THREE.MathUtils.radToDeg(2*Math.asin(Math.min(1,r/d)));
          scaleTelemetryRef.current.textContent=`disco ${angular.toFixed(0)}° · câmera ${(d/r).toFixed(1).replace('.',',')} R`;}
      }

      // Update Julian Date telemetry text without React re-render
      if (julianDateRef.current && elapsedReal - lastTelemetryAt >= 0.2) {
        lastTelemetryAt = elapsedReal;
        julianDateRef.current.textContent = formatJulianDate(simulatedDaysRef.current);
      }

      // Subtle music beat micro-impulse on camera in ORBITAL/CINEMATIC modes
      const applyBeatKick =
        musicActive &&
        !prefersReducedMotion &&
        !isPhotoModeRef.current &&
        mBeat > 0.62 &&
        cMode === 'ORBITAL';

      if (applyBeatKick) {
        _scratchC.copy(camera.position);
        const amp = (mBeat - 0.62) * 1.15;
        camera.position.x += THREE.MathUtils.randFloatSpread(amp);
        camera.position.y += THREE.MathUtils.randFloatSpread(amp);
        composer.render();
        camera.position.copy(_scratchC);
      } else {
        composer.render();
      }

      scheduleNext();
    };

    animate();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('click', handleCanvasClick);
      document.removeEventListener('pointerlockchange', handleSurfacePointerLock);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      canvas.removeEventListener('pointerdown', handleSurfacePointerDown);
      window.removeEventListener('pointermove', handleSurfacePointerMove);
      window.removeEventListener('pointerup', handleSurfacePointerUp);
      window.removeEventListener('pointercancel', handleSurfacePointerUp);
      canvas.removeEventListener('wheel', handleSurfaceWheel);
      cinemaHero.dispose();
      earthAvatar?.dispose();earthCollectables?.dispose();earthScooter?.dispose();
      realSurface.dispose();
      deepSpaceEnv.dispose();
      spacecraftPack.dispose();
      cosmicFx.dispose();
      cosmicFxRef.current = null;
      envRT.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      controls.dispose();
      composer.passes.forEach(pass => pass.dispose());
      composer.dispose();
      applyResolutionRef.current = null;
      // Deduplicate GPU resources shared by scene meshes.
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          materials.add(material);
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
          if (material instanceof THREE.ShaderMaterial) {
            for (const uniform of Object.values(material.uniforms)) if (uniform.value instanceof THREE.Texture) textures.add(uniform.value);
          }
        }
      });
      textures.forEach(texture => texture.dispose());
      materials.forEach(material => material.dispose());
      geometries.forEach(geometry => geometry.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#000205] text-[#ebf7ff] font-mono-sci select-none">
      {/* Camera Shutter Flash Effect */}
      {photoFlash && (
        <div className="fixed inset-0 z-[90] bg-white pointer-events-none animate-out fade-out duration-300" />
      )}

      {/* Anamorphic Widescreen Bars 2.39:1 */}
      <div
        className={`cinema-bar cinema-bar-top ${
          isAnamorphic && cameraMode!=='CINEMATIC' ? 'h-[9vh]' : 'h-0'
        }`}
      />
      <div
        className={`cinema-bar cinema-bar-bottom ${
          isAnamorphic && cameraMode!=='CINEMATIC' ? 'h-[9vh]' : 'h-0'
        }`}
      />

      {/* Photo Mode Viewfinder Framing Guides (Rule of Thirds, Crosshair, Aspect Mask) */}
      {isPhotoMode && (
        <div id="photo-viewfinder" className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
          {/* Aspect Ratio Framing Guides */}
          {photoAspect === '1:1' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-full aspect-square border-2 border-[rgba(0,243,255,0.45)] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]" />
            </div>
          )}
          {photoAspect === '9:16' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-full aspect-[9/16] border-2 border-[rgba(0,243,255,0.45)] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]" />
            </div>
          )}
          {photoAspect === '2.39:1' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-full aspect-[2.39/1] border-y-2 border-[rgba(0,243,255,0.45)] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]" />
            </div>
          )}

          {/* Rule of Thirds 3x3 Grid */}
          {photoGrid && (
            <div className="absolute inset-0">
              <div className="absolute top-1/3 left-0 w-full h-px bg-[rgba(0,243,255,0.22)]" />
              <div className="absolute top-2/3 left-0 w-full h-px bg-[rgba(0,243,255,0.22)]" />
              <div className="absolute top-0 left-1/3 w-px h-full bg-[rgba(0,243,255,0.22)]" />
              <div className="absolute top-0 left-2/3 w-px h-full bg-[rgba(0,243,255,0.22)]" />
            </div>
          )}

          {/* Center Optical Crosshair & Corner Brackets */}
          {photoCrosshair && (
            <>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 border border-[rgba(0,255,170,0.45)] rounded-full flex items-center justify-center">
                <div className="w-1.5 h-1.5 bg-[var(--neon-green)] rounded-full" />
              </div>
              <div className="absolute top-8 left-8 w-8 h-8 border-t-2 border-l-2 border-[var(--neon-cyan)] opacity-70" />
              <div className="absolute top-8 right-8 w-8 h-8 border-t-2 border-r-2 border-[var(--neon-cyan)] opacity-70" />
              <div className="absolute bottom-8 left-8 w-8 h-8 border-b-2 border-l-2 border-[var(--neon-cyan)] opacity-70" />
              <div className="absolute bottom-8 right-8 w-8 h-8 border-b-2 border-r-2 border-[var(--neon-cyan)] opacity-70" />
            </>
          )}
        </div>
      )}

      {/* Fixed Toggle UI Button */}
      {!cutsceneActive && <button
        onClick={toggleUi}
        id="btn-toggle-ui-mode"
        className={`fixed top-2.5 left-3 z-50 bg-[#080d18]/90 border border-white/15 text-slate-200 px-3 py-1.5 text-[10px] tracking-wide rounded-lg cursor-pointer hover:bg-white/10 hover:text-white transition-all duration-500 whitespace-nowrap ${
          uiVisible && isIdleHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        title="Atalho: [H]"
      >
        {uiVisible ? 'Ocultar UI [H]' : 'Exibir UI [H]'}
      </button>}

      {cutsceneActive && (
        <CosmicEventHUD phase={cutscenePhase} progress={cutsceneProgress} detail={cutsceneText}
          finished={cutsceneFinished} onSkip={cutscenePhase < 2 ? jumpToImpact : undefined}
          onExit={handleRestoreSystem} onReplay={cutsceneFinished ? replayCataclysm : undefined} />
      )}

      {/* WebGL 3D Canvas */}
      <canvas
        ref={canvasRef}
        tabIndex={-1}
        aria-label="Visualização tridimensional do SpaceTest"
        id="webgl-canvas"
        style={photoRoll !== 0 ? { transform: `rotate(${photoRoll}deg) scale(1.06)` } : undefined}
        className="absolute top-0 left-0 w-full h-full z-0 transition-transform duration-150 touch-none"
      />

      {/* Cinematic Cut Fade Curtain */}
      <div
        className={`fixed inset-0 z-[35] bg-black pointer-events-none transition-opacity duration-300 ${
          cinemaCutFlash && cameraMode==='CINEMATIC' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {cameraMode==='CINEMATIC'&&!cutsceneActive&&(
        <CinematicStudio
          bodyId={selectedBody.id} bodyName={selectedBody.name} title={cinemaShot.title} subtitle={cinemaShot.subtitle}
          titleVisible={cinemaTitleVisible} titleKey={cinemaTitleKey} shotIndex={cinemaIndex+1} shotCount={CINEMA_SHOTS.length}
          style={cinematicShotStyle} grade={cinemaGrade} pace={cinemaPace} paused={cinemaAutoPaused}
          visible={uiVisible&&!isIdleHidden} progressRef={cinemaProgressBarRef} onStyle={setCinemaStyle}
          onGrade={g=>{cinemaGradeRef.current=g;setCinemaGrade(g);}} onPace={pace=>{
            const old=cinemaShotDuration(activeCinemaShotRef.current,cinemaPaceRef.current);
            const next=cinemaShotDuration(activeCinemaShotRef.current,pace);cinematicTimerRef.current*=next/old;
            cinemaPaceRef.current=pace;setCinemaPace(pace);
          }}
          onPause={()=>setCinemaPaused(!cinemaAutoPausedRef.current)} onNext={nextCinemaShot} onExit={exitCinema}
          quality={cinemaQuality} onQuality={q=>{cinemaQualityRef.current=q;setCinemaQuality(q);}} aspect={cinemaAspect}
          aspectOptions={['2.39:1','16:9','1:1','9:16']} onAspect={a=>{cinemaAspectRef.current=a;setCinemaAspect(a);}} clean={cinemaClean} onToggleClean={()=>setCinemaClean(v=>!v)}
          telemetryRef={cinemaTelemetryRef} onCapture={handleCinemaCapture} captureBusy={cinemaCaptureBusy} captureStatus={cinemaCaptureStatus}
        />
      )}

      {/* Photo Mode Studio Overlay */}
      {isPhotoMode && (
        <div
          id="photo-studio-panel"
          className="fixed right-3 top-14 z-40 w-72 bg-[#040914]/96 border border-[var(--neon-cyan)] p-3.5 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.85)] flex flex-col gap-2.5 pointer-events-auto"
        >
          <div className="flex items-center justify-between border-b border-[rgba(0,243,255,0.25)] pb-2">
            <div className="flex items-center gap-2">
              <span className="text-sm">📸</span>
              <div>
                <div className="font-orbitron text-[10px] font-bold tracking-widest text-[var(--neon-cyan)] uppercase">
                  ESTÚDIO MODO FOTO
                </div>
                <div className="text-[8.5px] text-[var(--text-dim)]">
                  Arraste para orbitar • Botão direito move livre
                </div>
              </div>
            </div>
            <button
              id="btn-close-photo-mode"
              onClick={handleTogglePhotoMode}
              className="px-2 py-0.5 rounded border border-white/20 text-[9px] text-white/80 hover:bg-white/15 cursor-pointer"
            >
              ✕ FECHAR
            </button>
          </div>

          {/* Aspect Ratio Selector */}
          <div>
            <div className="text-[9px] text-slate-400 mb-1">Proporção</div>
            <div className="grid grid-cols-4 gap-1">
              {(['16:9', '2.39:1', '1:1', '9:16'] as const).map(ratio => (
                <button
                  key={ratio}
                  onClick={() => {
                    setPhotoAspect(ratio);
                    audioRef.current?.playHoloClick();
                  }}
                  className={`py-1 text-[9px] rounded-md cursor-pointer transition-colors tabular-nums ${
                    photoAspect === ratio
                      ? 'bg-white text-[#0a0f18] font-medium'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          {/* Optics Sliders: FOV & Lens Roll */}
          <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-slate-400">FOV</span>
              <span className="text-slate-100 tabular-nums">{photoFov}°</span>
            </div>
            <input
              type="range"
              id="slider-photo-fov"
              min="18"
              max="90"
              step="1"
              value={photoFov}
              onChange={e => {
                const val = parseFloat(e.target.value);
                setPhotoFov(val);
                if (cameraRef.current) {
                  cameraRef.current.fov = val;
                  cameraRef.current.updateProjectionMatrix();
                }
              }}
              className="w-full cursor-pointer"
            />

            <div className="flex items-center justify-between text-[9px] mt-0.5">
              <span className="text-slate-400">Inclinação</span>
              <span className="text-slate-100 tabular-nums">{photoRoll}°</span>
            </div>
            <input
              type="range"
              id="slider-photo-roll"
              min="-35"
              max="35"
              step="1"
              value={photoRoll}
              onChange={e => setPhotoRoll(parseFloat(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {/* Quick Color Grading LUTs inside Photo Studio */}
          <div className="border-t border-white/8 pt-2">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['default', 'Normal'],
                  ['blue', 'Frio'],
                  ['pink', 'Nebula'],
                  ['amber', 'Solar'],
                  ['emerald', 'Aurora'],
                  ['cyber', 'Cyber']
                ] as const
              ).map(([name, label]) => (
                <button
                  key={name}
                  onClick={() => handleSetFilter(name)}
                  className={`py-1 text-[9px] rounded-md cursor-pointer transition-colors ${
                    activeFilter === name
                      ? 'bg-white text-[#0a0f18] font-medium'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Guides & Time Freeze Toggles */}
          <div className="grid grid-cols-3 gap-1 text-[9px]">
            <button
              onClick={() => setPhotoGrid(prev => !prev)}
              className={`py-1 rounded-md cursor-pointer transition-colors ${
                photoGrid
                  ? 'bg-white/18 text-white font-medium'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              Grade
            </button>
            <button
              onClick={() => setPhotoWatermark(prev => !prev)}
              className={`py-1 rounded-md cursor-pointer transition-colors ${
                photoWatermark
                  ? 'bg-white/18 text-white font-medium'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              Selo
            </button>
            <button
              onClick={() => setIsPaused(prev => !prev)}
              className={`py-1 rounded-md cursor-pointer transition-colors ${
                isPaused
                  ? 'bg-white text-[#0a0f18] font-medium'
                  : 'bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
              title="Pausar ou retomar órbitas"
            >
              {isPaused ? 'Pausado' : 'Pausar'}
            </button>
          </div>

          {/* Capture High-Res PNG Button */}
          <button
            id="btn-capture-photo"
            onClick={handleCapturePhoto}
            className="w-full py-2 mt-0.5 rounded-xl text-[10px] font-medium bg-white text-[#0a0f18] hover:bg-slate-200 active:scale-[0.98] transition-all cursor-pointer"
          >
            Capturar foto
          </button>

          {/* Last Captured Thumbnail Preview */}
          {lastCapturedPhoto && (
            <div className="mt-0.5 pt-2 border-t border-white/8 flex items-center gap-2">
              <img
                src={lastCapturedPhoto.url}
                alt={lastCapturedPhoto.title}
                className="w-12 h-8 object-cover rounded-md border border-white/15"
              />
              <div className="flex-1 min-w-0 text-[9px] text-slate-300 truncate">
                {lastCapturedPhoto.title}
              </div>
              <a
                href={lastCapturedPhoto.url}
                download={`solar-observer-${Date.now()}.png`}
                className="px-2 py-1 rounded-md bg-white/14 hover:bg-white/24 text-white text-[9px] font-medium transition-colors"
              >
                Baixar
              </a>
            </div>
          )}
        </div>
      )}

      {/* HUD Overlay */}
      <div
        id="hud"
        className={`absolute top-0 left-0 w-full h-full z-10 pointer-events-none flex flex-col justify-between p-2.5 transition-all duration-500 ${
          !cutsceneActive && uiVisible && !isIdleHidden && cameraMode !== 'CINEMATIC' && cameraMode !== 'SURFACE'
            ? 'opacity-100 visible'
            : 'opacity-0 invisible pointer-events-none'
        }`}
      >
        {/* Top Bar: quiet, balanced, minimal */}
        <div className="flex justify-between items-center text-[10.5px] text-slate-300 bg-gradient-to-b from-[#04070e]/92 via-[#04070e]/65 to-transparent pt-1 pb-2.5 pl-32 pr-3 pointer-events-auto">
          <div className="flex items-center gap-2 text-[10px] text-slate-400">
            <button
              id="btn-top-play"
              onClick={() => {
                setIsPaused(prev => !prev);
                audioRef.current?.playHoloClick();
              }}
              className="w-6 h-6 rounded-lg flex items-center justify-center bg-white/[0.06] hover:bg-white/14 text-slate-100 transition-colors cursor-pointer text-[9px]"
              title={isPaused ? 'Retomar órbitas [Espaço]' : 'Pausar órbitas [Espaço]'}
              aria-label={isPaused ? 'Retomar órbitas' : 'Pausar órbitas'}
            >
              {isPaused ? '▶' : '⏸'}
            </button>
            <span
              ref={julianDateRef}
              id="hud-jd"
              className="font-mono-sci tabular-nums text-slate-300"
            >
              JD 2480575.62
            </span>
            <span aria-hidden="true" className="opacity-35">·</span>
            <span
              id="hud-cam-mode"
              className="text-slate-200"
            >
              {cameraMode === 'ORBITAL'
                ? 'Órbita'
                : cameraMode === 'FREE'
                ? 'Livre'
                : cameraMode === 'CHASE'
                ? 'Seguir'
                : cameraMode === 'SURFACE'
                ? '1ª Pessoa'
                : cameraMode === 'TOP'
                ? 'Topo'
                : cameraMode === 'SIDE'
                ? 'Perfil'
                : cameraMode === 'ECLIPSE'
                ? 'Eclipse'
                : cameraMode === 'POLE'
                ? 'Polos'
                : cameraMode === 'RINGS'
                ? 'Equador'
                : cameraMode === 'DRONE'
                ? 'Drone'
                : cameraMode === 'SYSTEM'
                ? 'Sistema'
                : cameraMode === 'TOUR'
                ? 'Tour'
                : cameraMode === 'CINEMATIC'
                ? 'Cinema'
                : cameraMode}
            </span>
            {cutsceneActive && (
              <span
                id="hud-status-badge"
                className="text-rose-300 font-semibold animate-blink"
              >
                Supernova
              </span>
            )}
          </div>

          <ExplorationHUD target={cameraMode === 'FREE' && selectedPhenomenon ? PHENOMENON_NAMES[selectedPhenomenon] : selectedBody.name} mode={cameraMode} simulationSpeed={simulationSpeed} paused={isPaused} quality={graphicsQuality} adaptive={adaptiveResolution} bodyDiameter={cameraMode==='FREE'&&selectedPhenomenon?undefined:selectedBody.diameter} scaleTelemetryRef={(cameraMode==='FREE'&&selectedPhenomenon)||cameraMode==='SYSTEM'?undefined:scaleTelemetryRef} />

          <div className="flex items-center gap-1">
            <button id="btn-quick-cataclysm" onClick={startSupernovaCutscene}
              className="hidden lg:block px-2 py-1 rounded-lg text-[10px] border border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
              title="Cataclismo cinematográfico">Supernova</button>
            <button
              onClick={() => handleChangeCameraMode('SURFACE')}
              id="btn-surface-view"
              className="px-2 py-1 text-[10px] rounded-lg border border-sky-200/25 bg-sky-300/10 text-sky-100 hover:bg-sky-300/20 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              title="Descer à superfície real do planeta com atmosfera simulada"
            >
              1ª Pessoa
            </button>

            <button
              onClick={handleTogglePhotoMode}
              id="btn-photo-mode"
              className={`px-2 py-1 text-[10px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                isPhotoMode
                  ? 'bg-white text-[#0a0f18] border-white font-medium'
                  : 'bg-[#080d18]/80 text-slate-200 border-white/12 hover:bg-white/10 hover:text-white'
              }`}
              title="Foto [P]"
            >
              Foto
            </button>

            <button
              onClick={() =>
                cameraMode === 'CINEMATIC' ? exitCinema() : handleChangeCameraMode('CINEMATIC')
              }
              id="btn-cinematic-mode"
              className={`px-2 py-1 text-[10px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                cameraMode === 'CINEMATIC'
                  ? 'bg-white text-[#0a0f18] border-white font-medium'
                  : 'bg-[#080d18]/80 text-slate-200 border-white/12 hover:bg-white/10 hover:text-white'
              }`}
              title="Cinema 2.39:1"
            >
              Cinema
            </button>

            <button
              onClick={() => {
                if (leftPanelOpen && activeTab === 'LIGHTING') {
                  setLeftPanelOpen(false);
                } else {
                  setLeftPanelOpen(true);
                  setActiveTab('LIGHTING');
                }
                audioRef.current?.playHoloClick();
              }}
              id="btn-lighting-tab"
              className={`px-2 py-1 text-[10px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                leftPanelOpen && activeTab === 'LIGHTING'
                  ? 'bg-amber-200/20 text-amber-100 border-amber-200/45 font-medium'
                  : 'bg-[#080d18]/80 text-slate-200 border-white/12 hover:bg-white/10 hover:text-white'
              }`}
              title="Sol e luz [L]"
            >
              Sol
            </button>

            <input
              type="range"
              id="slider-volume"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={e => handleVolumeChange(parseFloat(e.target.value))}
              className="w-12 mx-0.5 cursor-pointer hidden sm:inline"
              title={`Volume: ${Math.round(volume * 100)}%`}
              aria-label="Volume do áudio"
            />

            <button
              onClick={handleAudioToggle}
              id="btn-audio"
              className={`px-2 py-1 text-[10px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                isAudioEnabled
                  ? 'bg-white/16 text-white border-white/30 font-medium'
                  : 'bg-[#080d18]/80 text-slate-300 border-white/12 hover:bg-white/10 hover:text-white'
              }`}
            >
              {isAudioEnabled ? 'Som' : 'Mudo'}
            </button>

            <button
              onClick={() => setShowLyrics(prev => !prev)}
              id="btn-toggle-lyrics"
              aria-pressed={showLyrics}
              className={`px-2 py-1 text-[10px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                showLyrics
                  ? 'bg-white/14 text-white border-white/25'
                  : 'bg-[#080d18]/80 text-slate-400 border-white/10 hover:text-white'
              }`}
              title="Legendas [C]"
            >
              CC
            </button>

            <button
              onClick={() => {
                setIsMusicModalOpen(prev => !prev);
                audioRef.current?.playHoloClick();
              }}
              id="btn-music-player"
              className="px-2 py-1 text-[10px] rounded-lg border border-white/15 bg-[#080d18]/80 text-slate-100 hover:bg-white/12 transition-colors cursor-pointer whitespace-nowrap"
              title="Música e letras"
            >
              Música
            </button>

            <button
              onClick={() => {
                if (!document.fullscreenElement) {
                  document.documentElement.requestFullscreen().catch(() => {});
                } else {
                  document.exitFullscreen().catch(() => {});
                }
                audioRef.current?.playHoloClick();
              }}
              id="btn-fullscreen"
              className="w-7 h-7 flex items-center justify-center text-[11px] rounded-lg border border-white/12 bg-[#080d18]/80 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer hidden md:flex"
              title="Tela cheia"
              aria-label="Tela cheia"
            >
              ⛶
            </button>
          </div>
        </div>

        {/* Planet Selector Dock with Shaded Miniatures & Quick Arrows */}
        <div className="flex justify-center items-center gap-1 mt-0.5 overflow-x-auto no-scrollbar pointer-events-auto">
          <button
            onClick={() => {
              if (cutsceneRef.current.active) return;
              const idx = CELESTIAL_DATA.findIndex(b => b.id === selectedBody.id);
              const prev = CELESTIAL_DATA[(idx - 1 + CELESTIAL_DATA.length) % CELESTIAL_DATA.length];
              handleSelectPlanet(prev.id, cameraMode !== 'FREE');
              audioRef.current?.playHoloClick();
            }}
            className="w-7 h-7 rounded-xl bg-[#0a0f18]/85 border border-white/10 text-slate-300 hover:text-white hover:bg-white/12 transition-colors cursor-pointer shrink-0 flex items-center justify-center text-[13px]"
            title="Planeta anterior [←]"
            aria-label="Planeta anterior"
          >
            ‹
          </button>
          <div
            id="selector-bar"
            className="flex items-center gap-0.5 bg-[#0a0f18]/90 border border-white/10 p-1 rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          >
            {CELESTIAL_DATA.map(item => {
              const active = item.id === selectedBody.id;
              return (
                <React.Fragment key={item.id}>
                  <button
                    id={`btn-sel-${item.id}`}
                    onClick={() => {
                      if (cutsceneRef.current.active) return;
                      handleSelectPlanet(item.id, cameraMode !== 'FREE');
                      audioRef.current?.playHoloClick();
                    }}
                    className={`group flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl text-[10.5px] transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/14 text-white font-semibold ring-1 ring-white/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]'
                    }`}
                  >
                    <PlanetIcon
                      id={item.id}
                      size={22}
                      className={`shrink-0 transition-transform duration-150 ${
                        active ? 'scale-105' : 'group-hover:scale-110 opacity-90 group-hover:opacity-100'
                      }`}
                    />
                    <span>{item.name}</span>
                  </button>
                  {item.id === 'earth' && (
                    <button
                      id="btn-sel-moon"
                      onClick={() => {
                        if (cutsceneRef.current.active) return;
                        handleSelectPlanet('moon', cameraMode !== 'FREE');
                        audioRef.current?.playHoloClick();
                      }}
                      className={`group flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl text-[10.5px] transition-all cursor-pointer whitespace-nowrap ${
                        selectedBody.id === 'moon'
                          ? 'bg-white/14 text-white font-semibold ring-1 ring-white/25'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]'
                      }`}
                      title="Lua (Satélite Natural da Terra)"
                    >
                      <PlanetIcon
                        id="moon"
                        size={20}
                        className={`shrink-0 transition-transform duration-150 ${
                          selectedBody.id === 'moon' ? 'scale-105' : 'group-hover:scale-110 opacity-90 group-hover:opacity-100'
                        }`}
                      />
                      <span>Lua</span>
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </div>
          <button
            onClick={() => {
              if (cutsceneRef.current.active) return;
              const idx = CELESTIAL_DATA.findIndex(b => b.id === selectedBody.id);
              const next = CELESTIAL_DATA[(idx + 1 + CELESTIAL_DATA.length) % CELESTIAL_DATA.length];
              handleSelectPlanet(next.id, cameraMode !== 'FREE');
              audioRef.current?.playHoloClick();
            }}
            className="w-7 h-7 rounded-xl bg-[#0a0f18]/85 border border-white/10 text-slate-300 hover:text-white hover:bg-white/12 transition-colors cursor-pointer shrink-0 flex items-center justify-center text-[13px]"
            title="Próximo planeta [→]"
            aria-label="Próximo planeta"
          >
            ›
          </button>
        </div>

        {/* Main Workspace: Left Controls, Filter Drawer & Planetary Info */}
        <div className="flex-1 flex justify-between items-end gap-2.5 overflow-hidden pb-1 pt-2 pointer-events-none">
          {/* Left Controls & Filter Drawer Group */}
          <div className="flex items-end gap-2.5 pointer-events-auto">
            {/* Left Controls Panel with Quiet Tabs */}
            <div
              className={`left-controls flex flex-col gap-2 bg-[#080d18]/90 border border-white/10 rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.55)] max-h-[82vh] overflow-y-auto no-scrollbar transition-all duration-200 ${
                !leftPanelOpen
                  ? 'w-auto p-1'
                  : activeTab === 'LIGHTING'
                  ? 'w-64 sm:w-72 p-3'
                  : activeTab === 'FILTERS'
                  ? 'w-56 sm:w-64 p-3'
                  : 'w-52 sm:w-56 p-3'
              }`}
            >
              {/* Tab Navigation Header */}
              <div className={`flex items-center gap-1 shrink-0 ${leftPanelOpen ? 'border-b border-white/8 pb-2' : ''}`}>
                {leftPanelOpen && (
                  <div className="flex flex-1 items-center gap-0.5 bg-white/5 p-0.5 rounded-lg">
                    <button
                      id="tab-btn-system"
                      onClick={() => {
                        setActiveTab('SYSTEM');
                        audioRef.current?.playHoloClick();
                      }}
                      className={`flex-1 py-1 text-[9px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === 'SYSTEM'
                          ? 'bg-white/14 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Modos de Câmera & Sistema"
                    >
                      Câmera
                    </button>
                    <button
                      id="tab-btn-lighting"
                      onClick={() => {
                        setActiveTab('LIGHTING');
                        audioRef.current?.playHoloClick();
                      }}
                      className={`flex-1 py-1 text-[9px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === 'LIGHTING'
                          ? 'bg-amber-300/20 text-amber-100'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Aba de Iluminação do Sol e Atmosfera [Atalho: L]"
                    >
                      Sol
                    </button>
                    <button
                      id="tab-btn-filters"
                      onClick={() => {
                        setActiveTab('FILTERS');
                        audioRef.current?.playHoloClick();
                      }}
                      className={`flex-1 py-1 text-[9px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === 'FILTERS'
                          ? 'bg-white/14 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Filtros de Cor, Brilho & Bloom"
                    >
                      Filtros
                    </button>
                  </div>
                )}
                <button
                  onClick={() => {
                    setLeftPanelOpen(prev => !prev);
                    audioRef.current?.playHoloClick();
                  }}
                  className={`rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                    leftPanelOpen
                      ? 'w-6 h-6 flex items-center justify-center text-[13px] leading-none text-slate-400'
                      : 'px-3 py-1.5 text-[10px] font-medium flex items-center gap-1.5'
                  }`}
                  title={leftPanelOpen ? 'Fechar controles' : 'Abrir controles'}
                  aria-label={leftPanelOpen ? 'Fechar controles' : 'Abrir controles'}
                >
                  {leftPanelOpen ? '×' : <><span>Controles</span><span className="text-slate-500">›</span></>}
                </button>
              </div>
              <div className={leftPanelOpen ? 'contents' : 'hidden'}>

              {/* TAB 1: SYSTEM & CAMERA CONTROLS */}
              {activeTab === 'SYSTEM' && (
                <div className="flex flex-col gap-2.5 text-slate-100">
                  <div className="text-[10px] font-medium text-slate-400">
                    Câmera
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['ORBITAL', 'cam-orbit', 'Órbita'],
                        ['FREE', 'cam-free', 'Livre'],
                        ['CHASE', 'cam-chase', 'Seguir'],
                        ['SURFACE', 'cam-surf', 'Horizonte'],
                        ['TOP', 'cam-top', 'Topo'],
                        ['SIDE', 'cam-side', 'Perfil']
                      ] as const
                    ).map(([mode, btnId, label]) => (
                      <button
                        key={mode}
                        id={btnId}
                        onClick={() => handleChangeCameraMode(mode)}
                        className={`px-1 py-1.5 text-[9.5px] rounded-lg transition-colors cursor-pointer ${
                          cameraMode === mode
                            ? 'bg-white text-[#090e18] font-medium'
                            : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Cinematic, Photo & Tour */}
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      id="cam-cinematic-left"
                      onClick={() =>
                        cameraMode === 'CINEMATIC' ? exitCinema() : handleChangeCameraMode('CINEMATIC')
                      }
                      className={`py-1.5 text-[9.5px] rounded-lg transition-colors cursor-pointer ${
                        cameraMode === 'CINEMATIC'
                          ? 'bg-white text-[#090e18] font-medium'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      Cinemático
                    </button>
                    <button
                      id="btn-photo-left"
                      onClick={handleTogglePhotoMode}
                      className={`py-1.5 text-[9.5px] rounded-lg transition-colors cursor-pointer ${
                        isPhotoMode
                          ? 'bg-white text-[#090e18] font-medium'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      Modo foto
                    </button>
                  </div>

                  <button
                    id="cam-tour"
                    onClick={() => {
                      const nextMode = cameraMode === 'TOUR' ? 'ORBITAL' : 'TOUR';
                      handleChangeCameraMode(nextMode);
                    }}
                    className={`w-full py-1.5 text-[9.5px] rounded-lg transition-colors cursor-pointer ${
                      cameraMode === 'TOUR'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Tour automático
                  </button>

                  {/* Quick Actions (compact 3-up row) */}
                  <div className="grid grid-cols-3 gap-1 border-t border-white/8 pt-2">
                    <button
                      id="btn-quick-lighting"
                      onClick={() => {
                        setActiveTab('LIGHTING');
                        audioRef.current?.playHoloClick();
                      }}
                      className="py-1.5 text-[9px] font-medium rounded-lg bg-white/[0.05] hover:bg-white/12 text-slate-200 transition-colors cursor-pointer"
                    >
                      Sol
                    </button>
                    <button
                      id="btn-open-spotify-panel"
                      onClick={() => {
                        setIsMusicModalOpen(true);
                        audioRef.current?.playHoloClick();
                      }}
                      className="py-1.5 text-[9px] font-medium rounded-lg bg-white/[0.05] hover:bg-white/12 text-slate-200 transition-colors cursor-pointer"
                    >
                      Música
                    </button>
                    <button
                      id="btn-trigger-cutscene"
                      title="Iniciar cataclismo cinematográfico"
                      onClick={startSupernovaCutscene}
                      className="py-1.5 text-[9px] font-medium rounded-lg border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 transition-colors cursor-pointer"
                    >
                      Supernova
                    </button>
                  </div>

                  {/* Motion & Environment Sliders */}
                  <div className="flex flex-col gap-2 border-t border-white/8 pt-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-slate-400">Nebulosas</span>
                        <span className="text-slate-200 tabular-nums">{nebulaBrightness.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        id="slider-nebula"
                        min="0"
                        max="3.0"
                        step="0.1"
                        value={nebulaBrightness}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setNebulaBrightness(val);
                          deepSpaceEnvRef.current?.setNebulaIntensity(val);
                          nebulaMaterialsRef.current.forEach(mat => {
                            mat.opacity = mat.userData.baseOpacity * val;
                          });
                        }}
                        className="w-full cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-slate-400">Tempo da simulação</span>
                        <span className="text-slate-200 tabular-nums">{simulationSpeed.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        id="speed-slider"
                        min="0"
                        max="100"
                        value={speedSliderVal}
                        onChange={e => {
                          const raw = parseFloat(e.target.value);
                          setSpeedSliderVal(raw);
                          setSimulationSpeed(simulationDirection*raw/20);
                        }}
                        className="w-full cursor-pointer"
                        aria-label="Velocidade do tempo da simulação"
                      />
                      <div className="grid grid-cols-3 gap-1 pt-0.5">
                        <button
                          id="btn-pause"
                          onClick={() => {
                            setIsPaused(prev => !prev);
                            audioRef.current?.playHoloClick();
                          }}
                          className={`py-1 text-[9px] rounded-md transition-colors cursor-pointer ${
                            isPaused
                              ? 'bg-white text-[#090e18] font-medium'
                              : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {isPaused ? 'Retomar' : 'Pausar'}
                        </button>
                        <button
                          id="btn-reverse"
                          onClick={() => {
                            const direction=simulationDirection===1?-1:1;
                            setSimulationDirection(direction);
                            setSimulationSpeed(direction*speedSliderVal/20);
                            audioRef.current?.playHoloClick();
                          }}
                          className="py-1 text-[9px] rounded-md bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                        >
                          {simulationDirection===1?'Inverter':'Reverso'}
                        </button>
                        <button
                          id="btn-speed-reset"
                          onClick={() => {
                            setSimulationDirection(1);
                            setSimulationSpeed(1.0);
                            setSpeedSliderVal(20);
                            setIsPaused(false);
                            audioRef.current?.playHoloClick();
                          }}
                          className="py-1 text-[9px] rounded-md bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer tabular-nums"
                        >
                          1.0x
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-white/8 pt-2">
                      <div className="flex items-center justify-between text-[9px] text-slate-400">
                        <span>Relógio astronômico</span><span className="text-slate-300">{astronomyClockMode==='LINKED'?'Tempo único':'Exibição'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {(['DISPLAY','LINKED'] as const).map(mode=><button key={mode} type="button" aria-pressed={astronomyClockMode===mode}
                          onClick={()=>{astronomyClockModeRef.current=mode;setAstronomyClockMode(mode);audioRef.current?.playHoloClick();}}
                          className={`py-1 text-[9px] rounded-md transition-colors cursor-pointer ${astronomyClockMode===mode?'bg-white text-[#090e18] font-medium':'bg-white/[0.04] text-slate-300 hover:bg-white/10'}`}>
                          {mode==='DISPLAY'?'Exibição':'Tempo único'}</button>)}
                      </div>
                      <p className="text-[8.5px] leading-relaxed text-slate-400">{astronomyClockMode==='LINKED'?'1 hora simulada por segundo (1×). Órbitas planetárias e rotações compartilham o relógio a 1× axial; posições iniciais ilustrativas.':'Órbitas planetárias aceleradas (6,67 dias/s em 1×); rotações e Lua proporcionais aos períodos siderais, a 1 h/s. JD acompanha a órbita.'}</p>
                    </div>

                    {/* Axial Rotation Controls */}
                    <div className="space-y-1.5 border-t border-white/8 pt-2">
                      {(() => {
                        const isSelectedAxialPaused = pausedAxialPlanets.includes(selectedBody.id);
                        return (
                          <button
                            id="btn-toggle-axial-rotation"
                            aria-pressed={isSelectedAxialPaused}
                            onClick={() => handleToggleAxialRotation(selectedBody.id)}
                            className={`w-full py-1 px-2 text-[9px] rounded-lg transition-colors cursor-pointer flex items-center justify-between ${
                              isSelectedAxialPaused
                                ? 'bg-amber-300/18 text-amber-100'
                                : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                            }`}
                            title="Pausar rotação axial"
                          >
                            <span>Rotação</span>
                            <span className="text-[8.5px] opacity-80">{isSelectedAxialPaused ? 'Pausada' : 'Ativa'}</span>
                          </button>
                        );
                      })()}

                      <div className="flex items-center justify-between text-[8.5px] text-slate-400">
                        <span>Rotação ({axialSpinSpeed.toFixed(1)}x)</span>
                        <span className="tabular-nums text-slate-300">
                          {selectedBody.axialTilt.toFixed(1)}° ·{' '}
                          {isVisualSpinRetrograde(selectedBody.axialTilt, selectedBody.rotSpeed) ? 'Retrógrada' : 'Prógrada'}
                        </span>
                      </div>
                      <p className="text-[8.5px] leading-relaxed text-slate-400">Período sideral: {selectedBody.rotationStr}{selectedBody.id==='sun'?' · rotação diferencial':selectedBody.id==='moon'?' · síncrona em 1×':''}. Na escala padrão, {Math.abs(getSiderealHours(selectedBody.id)).toLocaleString('pt-BR',{maximumFractionDigits:1})} s por volta.</p>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="range"
                          id="slider-axial-speed"
                          min="0"
                          max="4"
                          step="0.1"
                          value={axialSpinSpeed}
                          onChange={e => setAxialSpinSpeed(parseFloat(e.target.value))}
                          className="flex-1 cursor-pointer"
                          aria-label="Multiplicador de velocidade de rotação axial"
                        />
                        <button
                          id="btn-axial-speed-reset"
                          onClick={() => {
                            setAxialSpinSpeed(1.0);
                            audioRef.current?.playHoloClick();
                          }}
                          className="px-1.5 py-0.5 text-[8.5px] rounded-md bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0 tabular-nums"
                          title="Restaurar velocidade axial para 1.0x"
                        >
                          1.0x
                        </button>
                      </div>
                      <button
                        id="btn-toggle-axis-guides"
                        aria-pressed={showAxisGuides}
                        onClick={() => {
                          setShowAxisGuides(prev => !prev);
                          audioRef.current?.playHoloClick();
                        }}
                        className={`w-full py-1 px-2 text-[9px] rounded-lg transition-colors cursor-pointer flex items-center justify-between ${
                          showAxisGuides
                            ? 'bg-white/14 text-white font-medium'
                            : 'bg-white/[0.04] text-slate-400 hover:bg-white/8 hover:text-slate-200'
                        }`}
                        title="Exibe ou oculta o eixo polar inclinado e a direção real de rotação do astro selecionado"
                      >
                        <span>Eixo e polos 3D</span>
                        <span className="text-[8.5px] opacity-75">{showAxisGuides ? 'Visível' : 'Oculto'}</span>
                      </button>
                    </div>

                    <div className="space-y-1 border-t border-white/8 pt-2">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-slate-400">Rastro orbital</span>
                        <span className="text-slate-200 tabular-nums">{trailLength.toFixed(2)}π</span>
                      </div>
                      <input
                        type="range"
                        id="slider-trail"
                        min="0.3"
                        max="2.0"
                        step="0.05"
                        value={trailLength}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setTrailLength(val);
                          orbitLinesMapRef.current.forEach(l => {
                            if (l.material instanceof THREE.ShaderMaterial) {
                              l.material.uniforms.uTrailLength.value = val * Math.PI;
                            }
                          });
                          orbitBeamsMapRef.current.forEach(b => {
                            if (b.material instanceof THREE.ShaderMaterial) {
                              b.material.uniforms.uTrailLength.value = val * Math.PI;
                            }
                          });
                        }}
                        className="w-full cursor-pointer"
                        title="Comprimento do rastro orbital"
                      />
                    </div>
                  </div>

                  {/* Visual Layers Toggle */}
                  <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                    <div className="text-[10px] font-medium text-slate-400">Camadas</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        id="toggle-orbits"
                        onClick={() => {
                          const nextVal = !showOrbits;
                          setShowOrbits(nextVal);
                          orbitLinesMapRef.current.forEach(l => {
                            l.visible = nextVal;
                          });
                          orbitBeamsMapRef.current.forEach(b => {
                            b.visible = nextVal;
                          });
                          audioRef.current?.playHoloClick();
                        }}
                        className={`py-1 text-[9px] rounded-lg transition-colors cursor-pointer ${
                          showOrbits
                            ? 'bg-white/15 text-white font-medium'
                            : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Órbitas
                      </button>
                      <button
                        id="toggle-belts"
                        onClick={() => {
                          const nextVal = !showBelts;
                          setShowBelts(nextVal);
                          if (asteroidBeltRef.current) asteroidBeltRef.current.visible = nextVal;
                          if (asteroidRocksRef.current) asteroidRocksRef.current.visible = nextVal;
                          if (kuiperBeltRef.current) kuiperBeltRef.current.visible = nextVal;
                          audioRef.current?.playHoloClick();
                        }}
                        className={`py-1 text-[9px] rounded-lg transition-colors cursor-pointer ${
                          showBelts
                            ? 'bg-white/15 text-white font-medium'
                            : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Cinturões
                      </button>
                      <button
                        id="toggle-nebula"
                        onClick={() => {
                          const nextVal = !showNebula;
                          setShowNebula(nextVal);
                          deepSpaceEnvRef.current?.setNebulaVisible(nextVal);
                          if (nebulaGroupRef.current) nebulaGroupRef.current.visible = nextVal;
                          audioRef.current?.playHoloClick();
                        }}
                        className={`py-1 text-[9px] rounded-lg transition-colors cursor-pointer ${
                          showNebula
                            ? 'bg-white/15 text-white font-medium'
                            : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Nebulosas
                      </button>
                      <button
                        id="toggle-stars"
                        onClick={() => {
                          const nextVal = !showStars;
                          setShowStars(nextVal);
                          deepSpaceEnvRef.current?.setStarsVisible(nextVal);
                          if (starFieldRef.current) starFieldRef.current.visible = nextVal;
                          audioRef.current?.playHoloClick();
                        }}
                        className={`py-1 text-[9px] rounded-lg transition-colors cursor-pointer ${
                          showStars
                            ? 'bg-white/15 text-white font-medium'
                            : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Estrelas
                      </button>
                    </div>
                  </div>
                  <PhenomenaNavigator
                    visible={showPhenomena}
                    starsVisible={showStars}
                    selected={selectedPhenomenon}
                    onToggle={() => {
                      const next = !showPhenomena;
                      setShowPhenomena(next);
                      deepSpaceEnvRef.current?.setPhenomenaVisible(next);
                      if (!next) setSelectedPhenomenon(null);
                      audioRef.current?.playHoloClick();
                    }}
                    onLocate={handleLocatePhenomenon}
                  />
                </div>
              )}

              {/* TAB 2: LIGHTING & SUN STUDIO */}
              {activeTab === 'LIGHTING' && (
                <LightingStudioPanel
                  sunIntensity={sunIntensity}
                  onUpdateSunIntensity={handleUpdateSunIntensity}
                  sunColorPreset={sunColorPreset}
                  onUpdateSunColor={handleUpdateSunColor}
                  sunDistance={sunDistance}
                  onUpdateSunDistance={handleUpdateSunDistance}
                  sunDecay={sunDecay}
                  onUpdateSunDecay={handleUpdateSunDecay}
                  coronaGlow={coronaGlow}
                  onUpdateCoronaGlow={handleUpdateCoronaGlow}
                  ambientIntensity={ambientIntensity}
                  onUpdateAmbientIntensity={handleUpdateAmbientIntensity}
                  ambientColorPreset={ambientColorPreset}
                  onUpdateAmbientColor={handleUpdateAmbientColor}
                  rimIntensity={rimIntensity}
                  onUpdateRimIntensity={handleUpdateRimIntensity}
                  hemiIntensity={hemiIntensity}
                  onUpdateHemiIntensity={handleUpdateHemiIntensity}
                  toneMappingExp={toneMappingExp}
                  onUpdateToneMappingExp={handleUpdateToneMappingExposure}
                  onResetLighting={handleResetLighting}
                  onClose={() => setActiveTab('SYSTEM')}
                />
              )}

              {/* TAB 3: FILTERS & COLOR GRADING */}
              {activeTab === 'FILTERS' && (
                <div className="flex flex-col gap-2 text-slate-100">
                  <div className="flex items-center justify-between border-b border-white/8 pb-1.5">
                    <div className="text-[10.5px] font-medium text-white">
                      Cor e imagem
                    </div>
                    <button
                      onClick={handleResetFilters}
                      className="px-2 py-0.5 rounded-md bg-white/6 hover:bg-white/12 text-slate-300 text-[9px] cursor-pointer"
                    >
                      Resetar
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['default', 'filter-tab-default', 'Padrão'],
                        ['blue', 'filter-tab-blue', 'Azul'],
                        ['pink', 'filter-tab-pink', 'Rosa'],
                        ['amber', 'filter-tab-amber', 'Âmbar'],
                        ['emerald', 'filter-tab-emerald', 'Verde'],
                        ['cyber', 'filter-tab-cyber', 'Cyber']
                      ] as const
                    ).map(([name, btnId, label]) => (
                      <button
                        key={name}
                        id={btnId}
                        onClick={() => handleSetFilter(name)}
                        className={`py-1 text-[9px] rounded-md transition-colors cursor-pointer ${
                          activeFilter === name
                            ? 'bg-white text-[#090e18] font-medium'
                            : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Brilho</span>
                      <input
                        type="range"
                        id="tab-slider-brightness"
                        min="-0.4"
                        max="0.4"
                        step="0.02"
                        value={brightness}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setBrightness(val);
                          if (gradingPassRef.current) {
                            gradingPassRef.current.uniforms.uBrightness.value = val;
                          }
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Contraste</span>
                      <input
                        type="range"
                        id="tab-slider-contrast"
                        min="0.6"
                        max="2.2"
                        step="0.05"
                        value={contrast}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setContrast(val);
                          if (gradingPassRef.current) {
                            gradingPassRef.current.uniforms.uContrast.value = val;
                          }
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Exposição</span>
                      <input
                        type="range"
                        id="tab-slider-exposure"
                        min="0.5"
                        max="2.5"
                        step="0.05"
                        value={exposure}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setExposure(val);
                          if (gradingPassRef.current) {
                            gradingPassRef.current.uniforms.uExposure.value = val;
                          }
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Bloom</span>
                      <input
                        type="range"
                        id="tab-slider-bloom"
                        min="0.0"
                        max="3.0"
                        step="0.1"
                        value={bloom}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setBloom(val);
                          if (bloomPassRef.current) {
                            bloomPassRef.current.strength = val;
                          }
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Saturação</span>
                      <input
                        type="range"
                        min="0.4"
                        max="1.8"
                        step="0.04"
                        value={saturation}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setSaturation(val);
                          if (gradingPassRef.current) gradingPassRef.current.uniforms.uSaturation.value = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Reflexo anamórfico</span>
                      <input
                        type="range"
                        min="0"
                        max="1.5"
                        step="0.05"
                        value={anamorphicStreak}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setAnamorphicStreak(val);
                          if (gradingPassRef.current) gradingPassRef.current.uniforms.uGlowBoost.value = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Aberração cromática</span>
                      <input
                        type="range"
                        min="0"
                        max="0.008"
                        step="0.0002"
                        value={chromaBase}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setChromaBase(val);
                          if (gradingPassRef.current) gradingPassRef.current.uniforms.uChroma.value = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Raio do bloom</span>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.04"
                        value={bloomRadius}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setBloomRadius(val);
                          if (bloomPassRef.current) bloomPassRef.current.radius = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Limite do bloom</span>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.02"
                        value={bloomThreshold}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setBloomThreshold(val);
                          if (bloomPassRef.current) bloomPassRef.current.threshold = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-400">Vinheta</span>
                      <input
                        type="range"
                        min="0"
                        max="1.3"
                        step="0.04"
                        value={vignetteVal}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setVignetteVal(val);
                          if (gradingPassRef.current) gradingPassRef.current.uniforms.uVignette.value = val;
                        }}
                        className="w-24 cursor-pointer"
                      />
                    </div>
                  </div>

                  <button
                    id="btn-tab-anamorphic"
                    onClick={handleToggleAnamorphic}
                    className={`py-1.5 text-[9px] rounded-lg transition-colors cursor-pointer ${
                      isAnamorphic
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Barras 2.39:1
                  </button>

                  <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                    <div className="flex items-center justify-between text-[9.5px] font-medium text-slate-400">
                      <span>Qualidade</span><span ref={fpsRef} className="tabular-nums text-cyan-300" aria-label="Desempenho de renderização">— FPS</span>
                    </div>
                    <label className="flex items-center justify-between cursor-pointer text-[9px] text-slate-300">
                      <span>Resolução adaptativa</span>
                      <input type="checkbox" checked={adaptiveResolution} onChange={e => {
                        setAdaptiveResolution(e.target.checked);
                        adaptiveResolutionRef.current = e.target.checked;
                        applyResolutionRef.current?.();
                      }} />
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {(['LOW', 'MEDIUM', 'HIGH', 'ULTRA'] as GraphicsQuality[]).map(q => (
                        <button
                          key={q}
                          onClick={() => handleApplyGraphicsQuality(q)}
                          className={`py-1 text-[8.5px] rounded-md transition-colors cursor-pointer ${
                            graphicsQuality === q
                              ? 'bg-white text-[#090e18] font-medium'
                              : 'bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {q === 'LOW' ? 'Baixa' : q === 'MEDIUM' ? 'Média' : q === 'HIGH' ? 'Alta' : 'Ultra'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                    <button
                      onClick={() => {
                        const next = !showLensFlare;
                        setShowLensFlare(next);
                        deepSpaceEnvRef.current?.setLensFlareVisible(next);
                        audioRef.current?.playHoloClick();
                      }}
                      className={`py-1 text-[8.5px] rounded-md transition-colors cursor-pointer ${
                        showLensFlare ? 'bg-white/15 text-white font-medium' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Lens flare
                    </button>
                    <button
                      onClick={() => {
                        const next = !showZodiacal;
                        setShowZodiacal(next);
                        deepSpaceEnvRef.current?.setZodiacalVisible(next);
                        audioRef.current?.playHoloClick();
                      }}
                      className={`py-1 text-[8.5px] rounded-md transition-colors cursor-pointer ${
                        showZodiacal ? 'bg-white/15 text-white font-medium' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Luz zodiacal
                    </button>
                    <button
                      onClick={() => {
                        const next = !showComets;
                        setShowComets(next);
                        deepSpaceEnvRef.current?.setCometsVisible(next);
                        audioRef.current?.playHoloClick();
                      }}
                      className={`py-1 text-[8.5px] rounded-md transition-colors cursor-pointer ${
                        showComets ? 'bg-white/15 text-white font-medium' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Cometas
                    </button>
                    <button
                      onClick={() => {
                        const next = !showSpacecraft;
                        setShowSpacecraft(next);
                        spacecraftPackRef.current?.setSpacecraftVisible(next);
                        audioRef.current?.playHoloClick();
                      }}
                      className={`py-1 text-[8.5px] rounded-md transition-colors cursor-pointer ${
                        showSpacecraft ? 'bg-white/15 text-white font-medium' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Sondas 3D
                    </button>
                  </div>
                </div>
              )}
              </div>
            </div>

            {/* Filters & Graphics Drawer */}
            {isDrawerOpen && (
              <div
                id="cinematic-drawer"
                className="pointer-events-auto flex flex-col gap-2.5 bg-[#090e18]/92 border border-white/10 p-3.5 rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.6)] w-56 max-h-[82vh] overflow-y-auto no-scrollbar text-slate-100"
              >
                <div className="text-[10.5px] font-medium text-white border-b border-white/8 pb-1.5">
                  Filtros de cor
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['default', 'filter-default', 'Padrão'],
                      ['blue', 'filter-blue', 'Azul'],
                      ['pink', 'filter-pink', 'Rosa'],
                      ['amber', 'filter-amber', 'Âmbar'],
                      ['emerald', 'filter-emerald', 'Verde'],
                      ['cyber', 'filter-cyber', 'Cyber']
                    ] as const
                  ).map(([name, btnId, label]) => (
                    <button
                      key={name}
                      id={btnId}
                      onClick={() => handleSetFilter(name)}
                      className={`py-1 text-[9px] rounded-md transition-colors cursor-pointer ${
                        activeFilter === name
                          ? 'bg-white text-[#090e18] font-medium'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="text-slate-400">Brilho</span>
                    <input
                      type="range"
                      id="slider-brightness"
                      min="-0.4"
                      max="0.4"
                      step="0.02"
                      value={brightness}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        setBrightness(val);
                        if (gradingPassRef.current) {
                          gradingPassRef.current.uniforms.uBrightness.value = val;
                        }
                      }}
                      className="w-24 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="text-slate-400">Contraste</span>
                    <input
                      type="range"
                      id="slider-contrast"
                      min="0.6"
                      max="2.2"
                      step="0.05"
                      value={contrast}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        setContrast(val);
                        if (gradingPassRef.current) {
                          gradingPassRef.current.uniforms.uContrast.value = val;
                        }
                      }}
                      className="w-24 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="text-slate-400">Exposição</span>
                    <input
                      type="range"
                      id="slider-exposure"
                      min="0.5"
                      max="2.5"
                      step="0.05"
                      value={exposure}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        setExposure(val);
                        if (gradingPassRef.current) {
                          gradingPassRef.current.uniforms.uExposure.value = val;
                        }
                      }}
                      className="w-24 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="text-slate-400">Bloom</span>
                    <input
                      type="range"
                      id="slider-bloom"
                      min="0.0"
                      max="3.0"
                      step="0.1"
                      value={bloom}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        setBloom(val);
                        if (bloomPassRef.current) {
                          bloomPassRef.current.strength = val;
                        }
                      }}
                      className="w-24 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  <button
                    id="btn-anamorphic"
                    onClick={handleToggleAnamorphic}
                    className={`py-1 text-[9px] rounded-md transition-colors cursor-pointer ${
                      isAnamorphic
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    2.39:1
                  </button>
                  <button
                    id="btn-reset-filters"
                    onClick={handleResetFilters}
                    className="py-1 text-[9px] rounded-md bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    Resetar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Planetary Telemetry Card (starts collapsed as a sleek miniature pill) */}
          <div
            id="info-panel"
            className={`info-panel pointer-events-auto flex flex-col bg-[#080d18]/90 border border-white/10 rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.55)] max-h-[82vh] overflow-y-auto no-scrollbar transition-all duration-200 ${
              infoPanelExpanded ? 'w-64 p-3.5 gap-2.5' : 'w-auto p-1'
            }`}
          >
            {!infoPanelExpanded ? (
              <button
                onClick={() => {
                  setInfoPanelExpanded(true);
                  audioRef.current?.playHoloClick();
                }}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
                title="Abrir detalhes do astro"
                aria-label="Abrir detalhes do astro"
              >
                <PlanetIcon id={selectedBody.id} size={22} className="shrink-0" />
                <span className="font-orbitron text-[10.5px] font-medium text-white tracking-wide">
                  {selectedBody.name}
                </span>
                <span className="text-[10px] text-slate-500">‹</span>
              </button>
            ) : (
            <div className="flex justify-between items-center border-b border-white/8 pb-2">
              <div className="min-w-0">
                <div id="planet-cat" className="text-[9px] text-slate-400">
                  {selectedBody.category}
                </div>
                <div
                  id="planet-name"
                  className="font-orbitron text-[15px] font-semibold text-white tracking-wide flex items-center mt-0.5"
                >
                  <PlanetIcon id={selectedBody.id} size={34} className="mr-2.5 shrink-0" />
                  <span className="truncate">{selectedBody.name}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  id="btn-focus"
                  onClick={() => {
                    if (cameraMode === 'FREE') {
                      handleChangeCameraMode('ORBITAL');
                    }
                    focusOnSelected();
                    audioRef.current?.playWhoosh();
                  }}
                  className="px-2.5 py-1 text-[9.5px] rounded-lg border border-white/15 bg-white/6 text-slate-100 hover:bg-white/15 transition-colors cursor-pointer font-medium"
                >
                  Focar
                </button>
                <button
                  onClick={() => {
                    setInfoPanelExpanded(false);
                    audioRef.current?.playHoloClick();
                  }}
                  className="w-6 h-6 flex items-center justify-center text-[13px] leading-none rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                  title="Fechar detalhes"
                  aria-label="Fechar detalhes"
                >
                  ×
                </button>
              </div>
            </div>
            )}

            <div className={infoPanelExpanded ? 'flex flex-col gap-2.5' : 'hidden'}>

            {/* 8-parameter Telemetry Grid */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[9.5px]">
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Diâmetro</span>
                <span id="val-diameter" className="text-white font-semibold">
                  {selectedBody.diameter}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Massa</span>
                <span id="val-mass" className="text-white font-semibold">
                  {selectedBody.mass}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Gravidade</span>
                <span id="val-gravity" className="text-white font-semibold">
                  {selectedBody.gravity}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Temperatura</span>
                <span id="val-temp" className="text-white font-semibold">
                  {selectedBody.temp}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Período Orb.</span>
                <span id="val-period" className="text-white font-semibold">
                  {selectedBody.periodStr}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-[var(--text-dim)] uppercase tracking-wider">Rotação</span>
                <span id="val-rotation" className="text-white font-semibold">
                  {selectedBody.rotationStr}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-slate-500">Inclinação</span>
                <span id="val-inclination" className="text-white font-medium tabular-nums">
                  {selectedBody.inclinationStr}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[8px] text-slate-500">Luas</span>
                <span id="val-moons" className="text-white font-medium tabular-nums">
                  {selectedBody.moons}
                </span>
              </div>
            </div>

            {/* Earth Comparison Bar (clean hairline) */}
            <div className="flex flex-col gap-1 pt-1.5 border-t border-white/8">
              <div className="flex justify-between items-center text-[9px]">
                <span className="text-[8.5px] text-slate-400">vs. Terra</span>
                <span id="val-vsearth" className="text-slate-100 font-medium tabular-nums">
                  {selectedBody.vsEarthRatio}×
                </span>
              </div>
              <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                <div
                  id="bar-vsearth"
                  className="h-full bg-white/75 rounded-full transition-all duration-300"
                  style={{ width: `${calculateEarthComparisonPct(selectedBody.vsEarthRatio)}%` }}
                />
              </div>
            </div>

            {/* Collapsible Curiosity Toggle */}
            <div className="border-t border-white/8 pt-1.5">
              <button
                onClick={() => setShowPlanetFact(v => !v)}
                className="w-full flex items-center justify-between text-[9px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer py-0.5"
              >
                <span>Curiosidade</span>
                <span>{showPlanetFact ? '−' : '+'}</span>
              </button>
              {showPlanetFact && (
                <div id="val-curiosity" className="text-[9.5px] text-slate-300 leading-relaxed pt-1">
                  {selectedBody.curiosity}
                </div>
              )}
            </div>

            {/* Earth Specific Perspectives (compact) */}
            {selectedBody.id === 'earth' && (
              <div
                id="earth-immensity-panel"
                className="flex flex-col gap-1.5 border-t border-white/8 pt-2"
              >
                <div className="text-[9.5px] text-slate-400">Escala</div>
                <div className="grid grid-cols-2 gap-1 text-[9px]">
                  <button
                    id="btn-persp-stratosphere"
                    onClick={() => handleSetEarthPerspective('STRATOSPHERE')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      earthPerspective === 'STRATOSPHERE'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    Estratosfera
                  </button>
                  <button
                    id="btn-persp-earthrise"
                    onClick={() => handleSetEarthPerspective('EARTHRISE')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      earthPerspective === 'EARTHRISE'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    Earthrise
                  </button>
                  <button
                    id="btn-persp-pale-blue"
                    onClick={() => handleSetEarthPerspective('PALE_BLUE_DOT')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      earthPerspective === 'PALE_BLUE_DOT'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    Ponto Azul
                  </button>
                  <button
                    id="btn-persp-default"
                    onClick={() => handleSetEarthPerspective('DEFAULT')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      earthPerspective === 'DEFAULT'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    Global
                  </button>
                </div>
              </div>
            )}

            {/* Spatial POV & Perspective Simulator for Every Planet */}
            <div
              id="planet-pov-panel"
              className="relative overflow-hidden flex flex-col gap-1.5 border-t border-white/8 pt-2.5 transition-all duration-300"
            >
              {/* Subtle luminous sweep on POV switch */}
              {povTransitioning && (
                <div
                  key={`sheen-${povTransitionKey}`}
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-sky-300/10 to-transparent animate-pov-sheen"
                />
              )}

              <div
                key={`pov-body-${selectedBody.id}`}
                className="flex flex-col gap-1.5 animate-pov-panel-switch"
              >
                <div className="flex items-center justify-between pb-0.5">
                  <span className="text-[10px] font-medium text-slate-200">
                    Ponto de vista
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {selectedBody.name}
                  </span>
                </div>

                {/* Smooth Transition Controls Bar (Cycle + Auto + Speed) */}
                <div className="flex items-center justify-between gap-1 py-0.5">
                  <div className="flex items-center gap-1">
                    <button
                      id="btn-pov-prev"
                      onClick={() => handleCyclePlanetPOV(-1)}
                      className="px-2 py-0.5 rounded-md text-[10px] bg-white/[0.05] hover:bg-white/12 text-slate-200 transition-colors cursor-pointer"
                      title="Perspectiva anterior"
                      aria-label="Perspectiva anterior"
                    >
                      ‹
                    </button>
                    <button
                      id="btn-pov-auto-cycle"
                      onClick={() => {
                        setIsPovAutoCycle(prev => {
                          const next = !prev;
                          if (next) handleCyclePlanetPOV(1, true);
                          return next;
                        });
                        audioRef.current?.playHoloClick();
                      }}
                      className={`px-2 py-0.5 rounded-md text-[8.5px] transition-colors cursor-pointer ${
                        isPovAutoCycle
                          ? 'bg-white text-[#090e18] font-medium'
                          : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                      }`}
                      title="Alternar automaticamente entre as perspectivas"
                    >
                      {isPovAutoCycle ? 'Auto ligado' : 'Auto'}
                    </button>
                    <button
                      id="btn-pov-next"
                      onClick={() => handleCyclePlanetPOV(1)}
                      className="px-2 py-0.5 rounded-md text-[10px] bg-white/[0.05] hover:bg-white/12 text-slate-200 transition-colors cursor-pointer"
                      title="Próxima perspectiva"
                      aria-label="Próxima perspectiva"
                    >
                      ›
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5" role="group" aria-label="Velocidade da transição de POV">
                    {(['fast', 'smooth', 'cinematic'] as PovTransitionSpeed[]).map(sp => (
                      <button
                        key={sp}
                        id={`btn-pov-speed-${sp}`}
                        onClick={() => {
                          setPovSpeed(sp);
                          povSpeedRef.current = sp;
                          audioRef.current?.playHoloClick();
                        }}
                        className={`px-1.5 py-0.5 rounded-md text-[8px] transition-colors cursor-pointer ${
                          povSpeed === sp
                            ? 'bg-white/15 text-white font-medium'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                        title={`Transição ${POV_SPEED_CONFIG[sp].label} (${(POV_SPEED_CONFIG[sp].durationMs / 1000).toFixed(1)}s)`}
                      >
                        {POV_SPEED_CONFIG[sp].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary POV Buttons (compact) */}
                <div className="grid grid-cols-2 gap-1 text-[9px]">
                  <button
                    id="btn-pov-low-orbit"
                    onClick={() => handleSetPlanetPOV('LOW_ORBIT')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      planetPOV === 'LOW_ORBIT'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                    title="Voo rasante em órbita baixa"
                  >
                    Órbita baixa
                  </button>

                  <button
                    id="btn-pov-surface"
                    onClick={() => {
                      handleSetPlanetPOV('SURFACE_SKY');
                      handleChangeCameraMode('SURFACE');
                    }}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      planetPOV === 'SURFACE_SKY'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                    title="Descer à superfície real deste planeta"
                  >
                    Superfície
                  </button>

                  <button
                    id="btn-pov-sun"
                    onClick={() => handleSetPlanetPOV('LOOK_AT_SUN')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      planetPOV === 'LOOK_AT_SUN'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                    title="Olhar o Sol"
                  >
                    Sol
                  </button>

                  <button
                    id="btn-pov-default"
                    onClick={() => handleSetPlanetPOV('DEFAULT')}
                    className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      planetPOV === 'DEFAULT'
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                    title="Órbita 3D padrão"
                  >
                    Órbita 3D
                  </button>
                </div>

                {/* Hairline progress indicator */}
                <div className="h-[2px] w-full rounded-full bg-white/8 overflow-hidden">
                  <div
                    key={`bar-${povTransitionKey}-${povSpeed}`}
                    className={`h-full w-full rounded-full ${
                      planetPOV === 'LOOK_AT_SUN' ? 'bg-amber-200/80' : 'bg-white/70'
                    } ${
                      povSpeed === 'fast'
                        ? 'pov-progress-fast'
                        : povSpeed === 'cinematic'
                        ? 'pov-progress-cinematic'
                        : 'pov-progress-smooth'
                    }`}
                  />
                </div>

                {selectedBody.id === 'earth' && (
                  <button
                    onClick={() => handleSelectPlanet('moon', true)}
                    className="py-1 px-2 rounded-lg bg-white/[0.05] hover:bg-white/12 text-[9px] text-slate-100 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <PlanetIcon id="moon" size={16} />
                      <span>Lua</span>
                    </span>
                    <span className="text-slate-400">→</span>
                  </button>
                )}
                {selectedBody.id === 'moon' && (
                  <button
                    onClick={() => handleSelectPlanet('earth', true)}
                    className="py-1 px-2 rounded-lg bg-white/[0.05] hover:bg-white/12 text-[9px] text-slate-100 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <PlanetIcon id="earth" size={16} />
                      <span>Terra</span>
                    </span>
                    <span className="text-slate-400">→</span>
                  </button>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* Unified Bottom Camera Mode Bar + Contextual Controls */}
        {!cutsceneActive && !isPhotoMode && cameraMode !== 'CINEMATIC' && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto max-w-[96vw]">
            {/* Contextual sub-bar for active camera mode */}
            {cameraMode === 'FREE' && (
              <div
                id="free-fly-overlay"
                className="flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
              >
                <span className="text-slate-400">
                  <span className="text-slate-100">WASD</span> mover · <span className="text-slate-100">Espaço/C</span> subir · <span className="text-slate-100">Shift</span> turbo
                </span>
                <div className="flex items-center gap-1.5 border-l border-white/10 pl-2.5">
                  <span className="text-[9.5px] text-slate-400">Vel.</span>
                  <input
                    type="range"
                    id="slider-free-speed"
                    min="1"
                    max="25"
                    step="0.5"
                    value={freeFlySpeedUi}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      setFreeFlySpeedUi(val);
                      freeFlyRef.current.speed = val;
                    }}
                    className="w-16 cursor-pointer"
                  />
                  <span className="text-[9.5px] text-white font-mono-sci tabular-nums w-6">
                    {freeFlySpeedUi.toFixed(1)}
                  </span>
                </div>
                <span
                  ref={freeCoordsRef}
                  className="text-[9.5px] text-slate-400 font-mono-sci tabular-nums border-l border-white/10 pl-2.5"
                >
                  0, 260, 850
                </span>
              </div>
            )}

            {cameraMode === 'CHASE' && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                <span className="text-slate-400 pr-1.5 border-r border-white/10">Distância</span>
                {(['close', 'medium', 'wide'] as const).map(d => (
                  <button
                    key={d}
                    onClick={() => {
                      setChaseDistance(d);
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      chaseDistance === d
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {d === 'close' ? 'Perto' : d === 'medium' ? 'Médio' : 'Aberto'}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setChaseSide(s => (s === 1 ? -1 : 1));
                    audioRef.current?.playHoloClick();
                  }}
                  className="ml-1 pl-2 border-l border-white/10 px-2 py-0.5 rounded-md text-slate-200 hover:bg-white/10 cursor-pointer transition-colors"
                >
                  Trocar lado
                </button>
              </div>
            )}

            {cameraMode === 'SURFACE' && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                <button
                  onClick={() => {
                    surfaceYawRef.current -= 0.4;
                    audioRef.current?.playHoloClick();
                  }}
                  className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/14 text-slate-100 cursor-pointer transition-colors"
                  aria-label="Olhar à esquerda"
                >
                  ‹
                </button>
                <button
                  onClick={() => {
                    setSurfacePanPaused(v => !v);
                    audioRef.current?.playHoloClick();
                  }}
                  className={`px-2.5 py-0.5 rounded-md cursor-pointer transition-colors ${
                    surfacePanPaused
                      ? 'bg-white/14 text-white font-medium'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {surfacePanPaused ? 'Retomar ciclo' : 'Pausar ciclo'}
                </button>
                <button
                  onClick={() => {
                    surfaceYawRef.current += 0.4;
                    audioRef.current?.playHoloClick();
                  }}
                  className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/14 text-slate-100 cursor-pointer transition-colors"
                  aria-label="Olhar à direita"
                >
                  ›
                </button>
              </div>
            )}

            {cameraMode === 'TOUR' && (
              <div className="overflow-hidden rounded-xl bg-[#0a0f18]/92 border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                <div className="h-[2px] w-full bg-white/8">
                  <div
                    ref={tourProgressBarRef}
                    className="h-full bg-white/80 transition-[width] duration-75"
                    style={{ width: '0%' }}
                  />
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 text-[10px] text-slate-200">
                  <button
                    onClick={() => {
                      tourIndexRef.current = (tourIndexRef.current - 1 + CELESTIAL_DATA.length) % CELESTIAL_DATA.length;
                      const prev = CELESTIAL_DATA[tourIndexRef.current];
                      handleSelectPlanet(prev.id, true);
                    }}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/14 cursor-pointer transition-colors"
                    aria-label="Astro anterior"
                  >
                    ‹
                  </button>
                  <span className="text-slate-100 font-medium tabular-nums whitespace-nowrap">
                    {selectedBody.name} · {Math.max(1, CELESTIAL_DATA.findIndex(b => b.id === selectedBody.id) + 1)}/{CELESTIAL_DATA.length}
                  </span>
                  <button
                    onClick={() => {
                      setTourPaused(v => !v);
                      audioRef.current?.playHoloClick();
                    }}
                    className="px-2 py-0.5 rounded-md bg-white/[0.08] hover:bg-white/16 text-white cursor-pointer transition-colors"
                  >
                    {tourPaused ? 'Retomar' : 'Pausar'}
                  </button>
                  <button
                    onClick={() => {
                      tourIndexRef.current = (tourIndexRef.current + 1) % CELESTIAL_DATA.length;
                      const next = CELESTIAL_DATA[tourIndexRef.current];
                      handleSelectPlanet(next.id, true);
                    }}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/14 cursor-pointer transition-colors"
                    aria-label="Próximo astro"
                  >
                    ›
                  </button>
                </div>
              </div>
            )}

            {cameraMode === 'ECLIPSE' && (
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                {([-1, 0, 1] as const).map(off => (
                  <button
                    key={off}
                    onClick={() => {
                      setEclipseOffset(off);
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      eclipseOffset === off
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {off === -1 ? 'Esq.' : off === 0 ? 'Centro' : 'Dir.'}
                  </button>
                ))}
              </div>
            )}

            {cameraMode === 'POLE' && (
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                {(['north', 'south'] as const).map(h => (
                  <button
                    key={h}
                    onClick={() => {
                      setPoleHemisphere(h);
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2.5 py-0.5 rounded-md cursor-pointer transition-colors ${
                      poleHemisphere === h
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {h === 'north' ? 'Norte' : 'Sul'}
                  </button>
                ))}
              </div>
            )}

            {cameraMode === 'DRONE' && (
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                {(['slow', 'normal', 'agile'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => {
                      setDronePace(p);
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      dronePace === p
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {p === 'slow' ? 'Lento' : p === 'normal' ? 'Normal' : 'Ágil'}
                  </button>
                ))}
              </div>
            )}

            {cameraMode === 'SYSTEM' && (
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-white/10 text-[10px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                {(['tilted', 'flat'] as const).map(a => (
                  <button
                    key={a}
                    onClick={() => {
                      setSystemAngle(a);
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2.5 py-0.5 rounded-md cursor-pointer transition-colors ${
                      systemAngle === a
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {a === 'tilted' ? 'Panorama' : 'Eclíptica'}
                  </button>
                ))}
              </div>
            )}

            {/* Main Quick Camera Mode Switcher (13 interactive modes) */}
            <div
              id="camera-mode-bar"
              className="flex items-center gap-0.5 p-1 rounded-2xl bg-[#0a0f18]/90 border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.5)] max-w-[94vw] overflow-x-auto no-scrollbar"
            >
              {(
                [
                  ['ORBITAL', 'Órbita'],
                  ['CHASE', 'Seguir'],
                  ['SURFACE', '1ª Pessoa'],
                  ['ECLIPSE', 'Eclipse'],
                  ['RINGS', 'Equador'],
                  ['POLE', 'Polos'],
                  ['DRONE', 'Drone'],
                  ['TOP', 'Topo'],
                  ['SIDE', 'Perfil'],
                  ['SYSTEM', 'Sistema'],
                  ['FREE', 'Livre'],
                  ['TOUR', 'Tour'],
                  ['CINEMATIC', 'Cinema']
                ] as const
              ).map(([mode, label]) => {
                const active = cameraMode === mode;
                return (
                  <button
                    key={mode}
                    onClick={() => handleChangeCameraMode(mode)}
                    className={`px-2.5 py-1 rounded-xl text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0a0f18] font-medium'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Environment-Reactive Floating Lyrics Overlay */}
      <FloatingLyricsOverlay
        visible={showLyrics && !cutsceneActive && !isPhotoMode}
        bodyId={selectedBody.id}
        bottomOffsetClass={
          cameraMode === 'CINEMATIC' ||
          cameraMode === 'FREE' ||
          cameraMode === 'TOUR' ||
          cameraMode === 'CHASE' ||
          cameraMode === 'SURFACE' ||
          cameraMode === 'ECLIPSE' ||
          cameraMode === 'POLE' ||
          cameraMode === 'DRONE' ||
          cameraMode === 'SYSTEM'
            ? 'bottom-28'
            : 'bottom-16'
        }
        onDismiss={() => setShowLyrics(false)}
        onExtractLyrics={() => {
          setMusicInitialTab('lyrics');
          setIsMusicModalOpen(true);
        }}
      />

      {/* Multi-Platform Cosmic Music Hub Modal */}
      <SpotifyPlayerModal
        isOpen={isMusicModalOpen}
        onClose={() => {
          setIsMusicModalOpen(false);
          setMusicInitialTab('queue');
        }}
        initialTab={musicInitialTab}
        lyricsVisible={showLyrics}
        onToggleLyrics={() => setShowLyrics(prev => !prev)}
      />
      {/* Minimal Real-Scene 1st-Person Planetary Surface HUD (keeps the live Solar System visible overhead) */}
      {cameraMode === 'SURFACE' && !cutsceneActive && !isPhotoMode && (() => {
        const activeSurf = SURFACE_PROFILES[selectedBody.id] || SURFACE_PROFILES.earth;
        const surfaceToolbar=(
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#080d18]/90 border border-white/12 pointer-events-auto shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-[10px]">
                {(
                  [
                    ['day', 'Dia'],
                    ['dusk', 'Crepúsculo'],
                    ['night', 'Noite'],
                    ['auto', 'Auto']
                  ] as const
                ).map(([tMode, label]) => (
                  <button
                    key={tMode}
                    onClick={() => {
                      setSurfaceTimeMode(tMode);
                      surfaceTimeModeRef.current = tMode;
                      audioRef.current?.playHoloClick();
                    }}
                    className={`px-2 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      surfaceTimeMode === tMode
                        ? 'bg-white text-[#090e18] font-medium'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <div className="w-px h-3.5 bg-white/12 mx-0.5" />
                <button
                  onClick={() => {
                    const nextUp = !surfaceGazeUp;
                    if(nextUp&&activeSurf.id==='earth'&&earthViewModeRef.current!=='FIRST_PERSON')changeEarthView('FIRST_PERSON');
                    setSurfaceGazeUp(nextUp);
                    surfacePitchRef.current = nextUp ? 1.12 : activeSurf.id==='earth'?EARTH_PANORAMA_VIEW.pitch:.18;
                    audioRef.current?.playHoloClick();
                  }}
                  className="px-2 py-1 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  title="Alternar entre olhar o horizonte ou o zênite"
                >
                  {surfaceGazeUp ? 'Horizonte' : 'Céu ↑'}
                </button>
                <button
                  onClick={() => {
                    surfaceFovRef.current = surfaceFovRef.current < 42 ? activeSurf.id==='earth'?EARTH_PANORAMA_VIEW.fov:74 : 28;
                    audioRef.current?.playHoloClick();
                  }}
                  className="px-2 py-1 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  title="Zoom telescópio para ver planetas e anéis em detalhe"
                >
                  Zoom
                </button>
                {activeSurf.id==='earth' && <button
                  onClick={()=>{if(earthViewModeRef.current!=='FIRST_PERSON')changeEarthView('FIRST_PERSON');recenterEarthPanorama();audioRef.current?.playHoloClick();}}
                  className="px-2 py-1 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  title="Voltar a olhar para o panorama, sem deslocar o explorador"
                  aria-label="Recentrar o panorama"
                >Panorama</button>}
                {activeSurf.id!=='earth' && <button
                  onClick={resetSurfaceWalker}
                  className="px-2 py-1 rounded-lg text-amber-200 hover:bg-amber-200/12 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  title="Voltar à Base / Sonda [R]"
                >
                  Base
                </button>}
                <button
                  onClick={() => {
                    if(activeSurf.id==='earth'){
                      const nextVal=!earthOrbitOverlayRef.current;
                      earthOrbitOverlayRef.current=nextVal;setEarthOrbitOverlay(nextVal);
                      audioRef.current?.playHoloClick();return;
                    }
                    const nextVal = !showOrbits;
                    setShowOrbits(nextVal);
                    orbitLinesMapRef.current.forEach(l => {
                      l.visible = nextVal;
                    });
                    orbitBeamsMapRef.current.forEach(b => {
                      b.visible = nextVal;
                    });
                    audioRef.current?.playHoloClick();
                  }}
                  className={`px-2 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    (activeSurf.id==='earth'?earthOrbitOverlay:showOrbits)
                      ? 'bg-white/14 text-white font-medium'
                      : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                  }`}
                >
                  {activeSurf.id==='earth'?'Trajetórias':'Órbitas'}
                </button>
                {activeSurf.id!=='earth' && <button
                  id="btn-surface-mouse"
                  onClick={toggleSurfacePointerLock}
                  className="hidden md:block px-2 py-1 rounded-lg text-slate-200 hover:bg-white/10 transition-colors"
                  title="Ativar visão FPS com mouse [V]"
                  aria-pressed={surfacePointerLocked}
                >
                  {surfacePointerLocked ? 'Soltar mouse' : 'Visão FPS'}
                </button>}
                <button
                  id="btn-surface-touch"
                  onClick={() => {
                    setShowTouchControls(prev => !prev);
                    audioRef.current?.playHoloClick();
                  }}
                  className={`px-2 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    showTouchControls
                      ? 'bg-sky-200/20 text-sky-100 font-medium'
                      : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                  }`}
                  title="Mostrar ou ocultar controles por toque"
                >
                  Touch
                </button>
                <button
                  onClick={() => {
                    setIsPaused(prev => !prev);
                    setSurfacePanPaused(prev => !prev);
                    audioRef.current?.playHoloClick();
                  }}
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-100 hover:bg-white/12 transition-colors cursor-pointer text-[9px]"
                  title={isPaused ? 'Retomar' : 'Pausar'}
                  aria-label={isPaused ? 'Retomar' : 'Pausar'}
                >
                  {isPaused ? '▶' : '⏸'}
                </button>
              </div>
        );
        return (
          <div
            id="surface-hud"
            className={`absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 transition-opacity duration-500 ${
              uiVisible && !isIdleHidden ? 'opacity-100 visible' : 'opacity-0 invisible'
            }`}
          >
            {/* Earth has a dedicated expedition visor; other worlds retain EVA/sonde HUD. */}
            {activeSurf.id==='earth'?(
              <ExpeditionHUD riding={earthRiding} location="Refúgio das montanhas" biome={surfaceBiome} touch={showTouchControls} quality={earthGraphics.quality} adaptive={earthGraphics.adaptive}
                graphics={earthGraphics} onGraphicsChange={changeEarthGraphics} onGraphicsPreset={changeEarthGraphicsPreset}
                sensitivity={surfaceSensitivity} onSensitivityChange={changeSurfaceSensitivity}
                motion={surfaceMotion} onMotionChange={changeSurfaceMotion}
                telemetryRefs={{compass:surfaceCompassRef,stats:surfaceWalkerStatsRef,base:surfaceBaseDistRef,phase:surfacePhaseTextRef,elevation:surfaceElevTextRef,
                  waypointDistance:surfaceWaypointDistanceRef,waypointBearing:surfaceWaypointBearingRef,waypointProgress:surfaceWaypointProgressRef,water:surfaceWaterTextRef,stamina:surfaceStaminaTextRef,stance:surfaceStanceTextRef,wetness:surfaceWetnessTextRef}}
                waypoint={{name:expedition.visited===expeditionCompleteMask?'Rota concluída':EXPEDITION_GOALS[expedition.active].label,
                  description:expedition.visited===expeditionCompleteMask?'Todos os locais foram visitados. Explore o vale livremente.':EXPEDITION_GOALS[expedition.active].description,
                  count:expeditionVisitedCount(expedition.visited),total:EXPEDITION_GOALS.length}}
                onNextWaypoint={advanceExpedition} onReset={resetSurfaceWalker}
                inventory={{
                  items:Object.entries(earthInventory.items).filter(([id,count])=>isEarthItemId(id)&&!!count).map(([id,count])=>{
                    const key=id as keyof typeof EARTH_ITEMS,def=EARTH_ITEMS[key];
                    return {id,name:def.name,description:def.description,count:count??0,
                      icon:def.kind==='sample'?'material':def.kind,
                      actionLabel:key==='lantern'?(earthInventory.lanternOn?'Desligar':'Ligar'):def.actionLabel,
                      active:key==='lantern'&&earthInventory.lanternOn};
                  }),
                  quickbar:['water','ration','berries','lantern'],selectedId:earthInventorySelected,onSelect:selectEarthInventoryItem,onUse:useInventoryItem,
                  open:earthInventoryOpen,onOpenChange:changeInventoryOpen,
                  interaction:earthInteraction?{label:earthInteraction.label,detail:earthInteraction.detail,enabled:earthInteraction.enabled}:undefined,
                  onInteract:interactEarth,notice:earthNotice,capacity:EARTH_INVENTORY_CAPACITY,used:earthInventoryUsed(earthInventory),
                  discovered:earthInventory.discovered.length,totalDiscoveries:EARTH_STATIONS.length,
                  objective:earthRiding?'W/S acelerar/frear · A/D direção · E desmontar':earthInventory.items.mineral?'Leve a amostra à estação científica.':earthInventory.discovered.length<EARTH_STATIONS.length?'Descubra os pontos de apoio da serra.':'Expedição registrada · explore livremente.'
                }}
                viewMode={earthViewMode} onViewModeChange={changeEarthView}
                weatherMode={earthWeatherMode} onWeatherModeChange={changeEarthWeather} activeWeather={earthActiveWeather}
                onPointerLock={toggleSurfacePointerLock} pointerLocked={surfacePointerLocked}
                onExit={()=>handleChangeCameraMode('ORBITAL')} onPhoto={handleTogglePhotoMode} onToggleClean={toggleUi}>
                {surfaceToolbar}
              </ExpeditionHUD>
            ):(
            <div className="flex flex-wrap items-start justify-between gap-2">
              {/* Top-left: Return + Planet Atmospheric & Live Explorer Readout */}
              <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
                <button
                  id="btn-surface-exit"
                  onClick={() => handleChangeCameraMode('ORBITAL')}
                  className="px-3 py-1.5 rounded-xl bg-[#080d18]/90 border border-white/14 text-[10.5px] text-slate-100 hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                >
                  ‹ Sistema Solar
                </button>
                <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#080d18]/88 border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                  <PlanetIcon id={activeSurf.id} size={22} />
                  <div className="flex flex-col leading-tight">
                    <div className="flex items-center gap-2">
                      <span className="font-orbitron text-[11px] tracking-[0.14em] text-white font-semibold uppercase">
                        {activeSurf.name}
                      </span>
                      <span ref={surfacePhaseTextRef} className="text-[9.5px] text-sky-200/90">
                        Crepúsculo
                      </span>
                      <span ref={surfaceElevTextRef} className="text-[9.5px] font-mono-sci tabular-nums text-amber-200/90">
                        Sol +6°
                      </span>
                      <span ref={surfaceCompassRef} className="text-[9.5px] font-mono-sci tabular-nums text-slate-300 border-l border-white/12 pl-2">
                        N 000°
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[9px] text-slate-400 whitespace-nowrap">
                      <span title={activeSurf.surfaceTag}>{activeSurf.atmosphereLabel} · {activeSurf.tempLabel} · {activeSurf.gravityLabel} · {getExplorationMode(activeSurf) === 'walk' ? 'EVA' : 'Sonda virtual'}</span>
                      <span aria-hidden="true" className="opacity-40">|</span>
                      <span ref={surfaceWalkerStatsRef} className="font-mono-sci tabular-nums text-slate-300">
                        Alt +0.0m · 0.0 m/s
                      </span>
                      <span aria-hidden="true" className="opacity-40">|</span>
                      <span ref={surfaceBaseDistRef} className="font-mono-sci tabular-nums text-amber-200/80">
                        Base 33m
                      </span>
                      <span aria-hidden="true" className="opacity-40">|</span>
                      <span ref={surfaceNearestPlanetRef} className="font-mono-sci tabular-nums text-sky-200/80">
                        Lua · 384 mil km
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {surfaceToolbar}
            </div>)}

            {/* Tactile Multi-Touch Analog Joystick & Action Buttons */}
            <SurfaceTouchControls
              riding={activeSurf.id==='earth'&&earthRiding}
              onBrakeChange={pressed=>{scooterBrakeRef.current=pressed;}}
              onVehicleControl={handleScooterControl}
              visible={showTouchControls}
              onMoveChange={handleTouchMoveChange}
              onJump={triggerSurfaceJump}
              sprintActive={touchSprintActive}
              onToggleSprint={handleToggleTouchSprint}
              onZoomStep={handleTouchZoomStep}
              crouchActive={surfaceCrouchActive}
              onToggleCrouch={toggleSurfaceCrouch}
              hover={getExplorationMode(activeSurf) !== 'walk'}
            />

            {/* Bottom-center: Explorer Controls Hint + Planet Teleporter Dock */}
            <div className="flex flex-col items-center gap-1.5 pointer-events-auto">
              {activeSurf.id!=='earth'&&<ExplorationHUD variant="surface" target={activeSurf.name} mode="SURFACE" site={activeSurf.surfaceTag} touch={showTouchControls} quality={graphicsQuality} adaptive={adaptiveResolution} explorationMode={getExplorationMode(activeSurf)} />}
              <div
                id="surface-world-dock"
                className="flex items-center gap-0.5 p-1 rounded-2xl bg-[#080d18]/92 border border-white/12 shadow-[0_10px_28px_rgba(0,0,0,0.5)] max-w-[95vw] overflow-x-auto no-scrollbar"
              >
                {SURFACE_WORLD_ORDER.map(wid => {
                  const prof = SURFACE_PROFILES[wid];
                  if (!prof) return null;
                  const active = selectedBody.id === wid;
                  return (
                    <button
                      key={wid}
                      onClick={() => handleSelectPlanet(wid, true)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[#090e18] font-medium'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      <PlanetIcon id={wid} size={16} />
                      <span>{prof.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
