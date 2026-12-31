import { EARTH_WAYPOINTS, EARTH_SPAWN_X, EARTH_SPAWN_Z, type EarthTerrainSample } from './earthTerrain';
import { createSurfaceWalker,stepSurfaceWalker,type SurfaceWalker,type SurfaceMovementInput,type SurfaceSampleQuery } from './surfaceTraversal';

/** The mountain arrival is a real walkable location, not a detached camera cutscene. */
export const EARTH_PANORAMA_VIEW = Object.freeze({ yaw: 1.02, pitch: -.24, fov: 72 });
export function createEarthExpeditionWalker() {
  return createSurfaceWalker(EARTH_SPAWN_X, EARTH_SPAWN_Z);
}

const GOAL_DESCRIPTIONS: Record<string,string> = {
  camp: 'Conheça o refúgio no alto da montanha e o seu ponto de partida.',
  vista: 'Siga ao mirante do cume para contemplar o vale e o lago entre as cordilheiras.',
  river: 'Desça pela trilha até a margem oeste e observe a correnteza do vale.',
  lake: 'Caminhe até a margem do lago e contemple os reflexos das montanhas.',
  highland: 'Explore o caminho da encosta entre o refúgio e o vale.',
  ranger: 'Visite o abrigo dos guarda-parques para descansar e recolher suprimentos.',
  station: 'Encontre a estação científica na margem do lago e analise amostras minerais.',
  observatory: 'Suba ao observatório da serra e registre o mirante científico.',
};
export const EXPEDITION_GOALS = EARTH_WAYPOINTS.map(wp=>({
  ...wp, description: GOAL_DESCRIPTIONS[wp.id] ?? 'Explore este marco da expedição.'
}));
export interface ExpeditionState { active:number; visited:number; }
export const createExpeditionState=():ExpeditionState=>({active:0,visited:0});
export const expeditionCompleteMask=(1<<EXPEDITION_GOALS.length)-1;
const EXPEDITION_KEY='spacetest.earth.expedition.v1';
/** Save IDs rather than array indices so future route expansion preserves prior visits. */
export function parseExpeditionState(raw:string|null):ExpeditionState{
  try{
    const value=JSON.parse(raw??'null');
    if(!value||!Array.isArray(value.visited))return createExpeditionState();
    let mask=0;for(let i=0;i<EXPEDITION_GOALS.length;i++)if(value.visited.includes(EXPEDITION_GOALS[i].id))mask|=1<<i;
    let active=EXPEDITION_GOALS.findIndex(w=>w.id===value.active);
    if(active<0||mask&(1<<active)){active=EXPEDITION_GOALS.findIndex((_,i)=>!(mask&(1<<i)));if(active<0)active=0;}
    return {active,visited:mask};
  }catch{return createExpeditionState();}
}
export function readExpeditionState():ExpeditionState{
  try{return parseExpeditionState(window.localStorage.getItem(EXPEDITION_KEY));}catch{return createExpeditionState();}
}
export function saveExpeditionState(state:ExpeditionState){
  try{window.localStorage.setItem(EXPEDITION_KEY,JSON.stringify({active:EXPEDITION_GOALS[state.active]?.id,visited:EXPEDITION_GOALS.filter((_,i)=>state.visited&(1<<i)).map(w=>w.id)}));}catch{/* playable session */}
}
export function expeditionVisitedCount(mask:number):number{
  let count=0;for(let i=0;i<EXPEDITION_GOALS.length;i++)if(mask&(1<<i))count++;return count;
}
export function nextExpeditionGoal(state:ExpeditionState):ExpeditionState {
  if(state.visited===expeditionCompleteMask)return state;
  for(let i=1;i<=EXPEDITION_GOALS.length;i++){
    const next=(state.active+i)%EXPEDITION_GOALS.length;
    if(!(state.visited&(1<<next)))return {...state,active:next};
  }
  return state;
}
export function visitExpeditionGoal(state:ExpeditionState,x:number,z:number):ExpeditionState{
  if(state.visited===expeditionCompleteMask)return state;
  const waypoint=EXPEDITION_GOALS[state.active];
  if(!waypoint||Math.hypot(x-waypoint.x,z-waypoint.z)>8)return state;
  return nextExpeditionGoal({...state,visited:state.visited|(1<<state.active)});
}
export function expeditionBearing(x:number,z:number,targetX:number,targetZ:number,yaw:number,out={distance:0,bearing:0,relative:0}){
  const dx=targetX-x,dz=targetZ-z;
  out.distance=Math.hypot(dx,dz);
  const rad=Math.atan2(dx,-dz);
  out.bearing=(rad*180/Math.PI+360)%360;
  out.relative=Math.atan2(Math.sin(rad-yaw),Math.cos(rad-yaw))*180/Math.PI;
  return out;
}
export function expeditionBiome(sample:EarthTerrainSample):string {
  if(sample.waterDepth>1.15)return 'Lago / canal profundo';
  if(sample.waterDepth>.065)return 'Vau · margem submersa';
  if(sample.snow>.44)return 'Encosta nevada';
  if(sample.height>145)return sample.trailWeight>.40?'Trilha do cume':'Pradaria de altitude';
  if(sample.rockiness>.52)return 'Encosta rochosa';
  if(sample.trailWeight>.40)return 'Trilha de cascalho';
  if(sample.forest>.34)return 'Bosque de coníferas';
  if(sample.riverDistance<10)return 'Margem fluvial';
  return 'Pradaria alpina';
}

/** Slow GPUs still advance bounded walking time with safe small substeps. */
export function stepEarthExpeditionFrame(walker:SurfaceWalker,input:SurfaceMovementInput,dt:number,
  ground:(x:number,z:number)=>number,blocked?:(x:number,z:number)=>boolean,water?:(x:number,z:number)=>number,sample?:SurfaceSampleQuery):number{
  const total=Math.max(0,Math.min(.22,Number.isFinite(dt)?dt:0));
  const steps=Math.max(1,Math.ceil(total/.075));
  const initialJump=!!input.jumpRequested;let impact=0,jumped=false;
  for(let i=0;i<steps;i++){
    input.jumpRequested=i===0&&initialJump;
    impact=Math.max(impact,stepSurfaceWalker(walker,input,total/steps,ground,blocked,water,sample));
    jumped||=walker.justJumped;
  }
  input.jumpRequested=initialJump;walker.justJumped=jumped;
  return impact;
}
