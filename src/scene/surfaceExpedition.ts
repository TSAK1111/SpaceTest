import { EARTH_WAYPOINTS, EARTH_SPAWN_X, EARTH_SPAWN_Z, type EarthTerrainSample } from './earthTerrain';
import { createSurfaceWalker } from './surfaceTraversal';

/** The mountain arrival is a real walkable location, not a detached camera cutscene. */
export const EARTH_PANORAMA_VIEW = Object.freeze({ yaw: 1.02, pitch: -.16, fov: 72 });
export function createEarthExpeditionWalker() {
  return createSurfaceWalker(EARTH_SPAWN_X, EARTH_SPAWN_Z);
}

const GOAL_DESCRIPTIONS: Record<string,string> = {
  camp: 'Conheça o refúgio no alto da montanha e o seu ponto de partida.',
  vista: 'Siga ao mirante do cume para contemplar o vale e o lago entre as cordilheiras.',
  river: 'Desça pela trilha até a margem oeste e observe a correnteza do vale.',
  lake: 'Caminhe até a margem do lago e contemple os reflexos das montanhas.',
  highland: 'Explore o caminho da encosta entre o refúgio e o vale.',
};
export const EXPEDITION_GOALS = EARTH_WAYPOINTS.map(wp=>({
  ...wp, description: GOAL_DESCRIPTIONS[wp.id] ?? 'Explore este marco da expedição.'
}));
export interface ExpeditionState { active:number; visited:number; }
export const createExpeditionState=():ExpeditionState=>({active:0,visited:0});
export const expeditionCompleteMask=(1<<EXPEDITION_GOALS.length)-1;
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
