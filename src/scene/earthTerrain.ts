/**
 * Procedural alpine valley in local meters (not geographic Earth DEM).
 * Height, stream banks, meadow/forest, walking trail and habitat all share
 * this deterministic continuous field. Negative elevations are intentional.
 */
export interface EarthTerrainSample {
  height: number;
  waterLevel: number;
  waterDepth: number;
  riverDistance: number; // signed distance to bank; negative is in the channel
  trailWeight: number;
  forest: number;
  rockiness: number;
  snow: number;
  grassDensity: number;
}
export const EARTH_WATER_LEVEL = 0.8;
export const EARTH_HABITAT_X = 14;
export const EARTH_HABITAT_Z = -30;
export const EARTH_SPAWN_X = 0;
export const EARTH_SPAWN_Z = 0;

const clamp01 = (t:number) => Math.max(0,Math.min(1,t));
const smooth = (a:number,b:number,v:number) => { const t=clamp01((v-a)/(b-a));return t*t*(3-2*t); };
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
function hash(x:number,z:number,seed:number){
  let n=(Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(seed,1442695041))|0;
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x:number,z:number,seed:number){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
  const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return mix(mix(hash(ix,iz,seed),hash(ix+1,iz,seed),u),mix(hash(ix,iz+1,seed),hash(ix+1,iz+1,seed),u),v);
}
function fbm(x:number,z:number,seed:number,octaves=3){
  let out=0,amp=.57,norm=0;
  for(let i=0;i<octaves;i++){out+=noise(x,z,seed+i*37)*amp;norm+=amp;x=x*2.03+17.2;z=z*2.03-9.7;amp*=.48;}
  return out/norm;
}
export function earthRiverCenter(z:number):number {
  return 53 + Math.sin(z*.0107 + .3)*18 + Math.sin(z*.0267 - .48)*7.5;
}
export function earthRiverHalfWidth(z:number):number {
  // A slow wider alpine lake expands out of the meandering river.
  const lake = Math.exp(-Math.pow((z+205)/74,2));
  return 6.8 + 1.6*(.5+.5*Math.sin(z*.020+1.7)) + lake*36;
}
export function earthRiverDistance(x:number,z:number):number {
  return Math.abs(x-earthRiverCenter(z))-earthRiverHalfWidth(z);
}
/** Path follows the western bank, connecting spawn, refuge and lake shore. */
export function earthTrailCenter(z:number):number {
  const connector = 25*Math.exp(-Math.pow((z+2)/41,2));
  return earthRiverCenter(z)-earthRiverHalfWidth(z)-20-connector+1.8*Math.sin(z*.045);
}
/** A short graded spur joins the main trail to the refuge entrance. */
function campSpurCenter(z:number):number{
  return mix(earthTrailCenter(z),14,1-smooth(-30,-8,z));
}
function earthTrailWeight(x:number,z:number,riverDistance:number):number{
  if(riverDistance<=3)return 0;
  const primary=1-smooth(1.0,2.7,Math.abs(x-earthTrailCenter(z)));
  const spur=(1-smooth(1.0,2.5,Math.abs(x-campSpurCenter(z))))*smooth(-35,-29,z)*(1-smooth(-9,-4,z));
  return Math.max(primary,spur);
}
function habitatWeight(x:number,z:number):number {
  const dx=(x-EARTH_HABITAT_X)/9.8,dz=(z-EARTH_HABITAT_Z)/8.2;
  return 1-smooth(.86,1.7,Math.hypot(dx,dz));
}
function valleyBase(x:number,z:number):number {
  const localCenter=earthRiverCenter(z);
  const side=x-localCenter;
  const lateral=Math.abs(side);
  const valley=3.8+noise(x*.015,z*.015,391)*2.1+fbm(x*.042,z*.042,623,2)*1.3;
  // Two asymmetric chains of ridges: broad uplift, intersecting diagonal spurs,
  // finer ridged fractal peaks, with a valley opening along the river corridor.
  const shoulder=smooth(63,210,lateral);
  const broad=fbm(x*.0027 + z*.0012,z*.0038,853,3);
  const spur=1-Math.abs(fbm(x*.0064-z*.0024,z*.0068+x*.0014,1729,3)*2-1);
  const crest=Math.pow(Math.max(0,spur),2.4);
  const chain=side<0 ? 1.10 : .92;
  // Mountains reach 120–240m with a snowline; valley flanks are gentler.
  const mountain=shoulder*chain*(52 + broad*112 + crest*108);
  const escarpment=smooth(100,250,lateral)*noise(x*.024,z*.024,1129)*11;
  return valley+mountain+escarpment;
}
/** Continuous bank cross-section, exact shoreline at distance==0. */
function rawHeight(x:number,z:number,riverDistance:number,halfWidth:number):number {
  if(riverDistance<0){
    const depth=1.2+halfWidth*.105 + noise(x*.036,z*.036,2267)*.48;
    return EARTH_WATER_LEVEL-depth*smooth(0,Math.min(12,halfWidth*.72),-riverDistance);
  }
  const base=valleyBase(x,z);
  return mix(EARTH_WATER_LEVEL,base,smooth(0,10,riverDistance));
}
function computeHeight(x:number,z:number,rd:number,halfWidth:number,trail:number):number{
  let h=rawHeight(x,z,rd,halfWidth);
  if(rd>3 && trail>0.01){
    const main=earthTrailCenter(z),spur=campSpurCenter(z);
    const trailX=(z>-35&&z<-4&&Math.abs(x-spur)<Math.abs(x-main))?spur:main;
    const trailRd=earthRiverDistance(trailX,z);
    // A graded path sharing the same elevation field, not a flattened plane.
    const grade=rawHeight(trailX,z,trailRd,halfWidth);
    h=mix(h,grade,trail*.78);
  }
  if(rd>3){
    h=mix(h,5.05,habitatWeight(x,z));
    const spawnDist=Math.hypot(x,z);
    h=mix(h,5.0,1-smooth(4.0,12.0,spawnDist));
  }
  return h;
}
export function earthTerrainHeight(x:number,z:number):number {
  const width=earthRiverHalfWidth(z),rd=Math.abs(x-earthRiverCenter(z))-width;
  const trail=earthTrailWeight(x,z,rd);
  return computeHeight(x,z,rd,width,trail);
}
/** Always returns the level; wetness is determined by the signed ground height. */
export function earthWaterLevel(_x?:number,_z?:number):number { return EARTH_WATER_LEVEL; }
export function earthWaterDepth(x:number,z:number):number {
  if(earthRiverDistance(x,z)>=0)return 0;
  return Math.max(0,EARTH_WATER_LEVEL-earthTerrainHeight(x,z));
}
export function isEarthWater(x:number,z:number):boolean { return earthWaterDepth(x,z)>0.008; }

export function sampleEarthTerrain(x:number,z:number,out?:EarthTerrainSample):EarthTerrainSample{
  const width=earthRiverHalfWidth(z),rd=Math.abs(x-earthRiverCenter(z))-width;
  const trail=earthTrailWeight(x,z,rd);
  const height=computeHeight(x,z,rd,width,trail);
  const snow=smooth(132,182,height + (noise(x*.014,z*.014,8801)-.5)*24);
  const rockiness=smooth(42,125,height)*(.43+noise(x*.036,z*.036,3361)*.57);
  const soilWet=smooth(0,16,rd);
  const grove=fbm(x*.023,z*.023,2821,3);
  const baseMask=1-habitatWeight(x,z);
  const forest=clamp01(smooth(.42,.68,grove)*soilWet*(1-snow)*(1-rockiness*.72)*(1-trail)*baseMask);
  const grassDensity=clamp01(smooth(2.6,13,rd)*(1-trail)*(1-snow)*(1-rockiness*.84)*baseMask*(.48+noise(x*.11,z*.11,871)*.52));
  const value=out ?? {} as EarthTerrainSample;
  value.height=height;value.waterLevel=EARTH_WATER_LEVEL;
  value.waterDepth=rd<0 ? Math.max(0,EARTH_WATER_LEVEL-height) : 0;
  value.riverDistance=rd;value.trailWeight=trail;value.forest=forest;value.rockiness=rockiness;value.snow=snow;value.grassDensity=grassDensity;
  return value;
}
const grassSample={} as EarthTerrainSample;
export function earthGrassDensity(x:number,z:number):number { return sampleEarthTerrain(x,z,grassSample).grassDensity; }
export const EARTH_WAYPOINTS = [
  {id:'camp',label:'Refúgio alpino',x:14,z:-21},
  {id:'river',label:'Mirante do rio',x:earthRiverCenter(-65)-earthRiverHalfWidth(-65)-8,z:-65},
  {id:'lake',label:'Margem do lago',x:earthRiverCenter(-205)-earthRiverHalfWidth(-205)-7,z:-205},
  {id:'highland',label:'Trilha das encostas',x:-92,z:-110}
] as const;
