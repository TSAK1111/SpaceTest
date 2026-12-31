import { EARTH_WAYPOINTS, type EarthTerrainSample } from './earthTerrain';

export const EXPEDITION_GOALS = EARTH_WAYPOINTS.map((wp,index)=>({
  ...wp,
  description:[
    'Siga para o refúgio e estabeleça o ponto de partida da expedição.',
    'Alcance a margem oeste para observar a correnteza do vale.',
    'Siga o vale até a margem do lago e o panorama das montanhas.',
    'Suba pela encosta para observar o vale e completar a rota.'
  ][index]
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
  if(sample.rockiness>.52)return 'Encosta rochosa';
  if(sample.trailWeight>.40)return 'Trilha de cascalho';
  if(sample.forest>.34)return 'Bosque de coníferas';
  if(sample.riverDistance<10)return 'Margem fluvial';
  return 'Pradaria alpina';
}
