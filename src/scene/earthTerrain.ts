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
  moisture: number;
  moss: number;
  bareSoil: number;
}
export const EARTH_WATER_LEVEL = 0.8;
export const EARTH_HABITAT_X = -215;
export const EARTH_HABITAT_Z = -120;
export const EARTH_SPAWN_X = -205;
export const EARTH_SPAWN_Z = -108;
export const EARTH_SUMMIT_HEIGHT = 184;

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
/** Valley footpath follows the western bank, joining the summit switchback. */
export function earthTrailCenter(z:number):number {
  return earthRiverCenter(z)-earthRiverHalfWidth(z)-20+1.8*Math.sin(z*.045);
}
const SUMMIT_TRAIL_START=-205;
const SUMMIT_TRAIL_END=earthTrailCenter(-120);
/** The descending footpath is wound across the broad eastern face. */
export function earthSummitTrailCenter(x:number):number {
  const t=clamp01((x-SUMMIT_TRAIL_START)/(SUMMIT_TRAIL_END-SUMMIT_TRAIL_START));
  return EARTH_HABITAT_Z+37*Math.sin(t*Math.PI*3)*Math.sin(t*Math.PI);
}
function summitTrailWeight(x:number,z:number):number {
  if(x<SUMMIT_TRAIL_START-7||x>SUMMIT_TRAIL_END+7)return 0;
  const center=earthSummitTrailCenter(x);
  const slope=(earthSummitTrailCenter(x+.5)-earthSummitTrailCenter(x-.5));
  const d=Math.abs(z-center)/Math.sqrt(1+slope*slope);
  return (1-smooth(1.5,4.0,d))*smooth(SUMMIT_TRAIL_START-7,SUMMIT_TRAIL_START,x)*(1-smooth(SUMMIT_TRAIL_END,SUMMIT_TRAIL_END+7,x));
}
function segmentDistance(x:number,z:number,ax:number,az:number,bx:number,bz:number):number{
  const dx=bx-ax,dz=bz-az,t=clamp01(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz));
  return Math.hypot(x-ax-dx*t,z-az-dz*t);
}
/** Compacted earth approach leading from the panorama spawn to the real stairs. */
function cabinApproachWeight(x:number,z:number):number{
  const d=Math.min(
    segmentDistance(x,z,EARTH_SPAWN_X,EARTH_SPAWN_Z,-210,-109.4),
    segmentDistance(x,z,-210,-109.4,-215,-112.75)
  );
  return 1-smooth(1.20,2.45,d);
}
function valleyTrailWeight(x:number,z:number):number{
  return 1-smooth(1.2,3.1,Math.abs(x-earthTrailCenter(z)));
}
function earthTrailWeight(x:number,z:number,riverDistance:number):number{
  if(riverDistance<=3)return 0;
  return Math.max(valleyTrailWeight(x,z),summitTrailWeight(x,z),cabinApproachWeight(x,z));
}
/** Flat shelter/deck area, then softly feathered mountain shoulder. */
function habitatWeight(x:number,z:number):number {
  const dx=(x-EARTH_HABITAT_X)/15,dz=(z-EARTH_HABITAT_Z)/13;
  return 1-smooth(.92,1.40,Math.hypot(dx,dz));
}
function summitGrade(x:number):number {
  const t=clamp01((x-SUMMIT_TRAIL_START)/(SUMMIT_TRAIL_END-SUMMIT_TRAIL_START));
  const eased=t*.88+t*t*(3-2*t)*.12;
  return mix(EARTH_SUMMIT_HEIGHT,5.3,eased);
}
// Hand-placed mountain silhouettes from broad, asymmetric triangular ridges.
// The distant ranges rise beyond the gentle watercourse, not in the vista.
const PEAKS=[
  [245,-275,141,170,310],[322,-65,155,142,373],[361,146,156,181,335],
  [515,-395,235,190,455],[590,28,204,252,430],[695,345,273,265,395],
  [-385,-335,197,240,322],[-455,120,225,215,377],[-570,-160,260,240,405],
] as const;
function valleyBase(x:number,z:number):number {
  const localCenter=earthRiverCenter(z), side=x-localCenter,lateral=Math.abs(side);
  const valley=4.15+noise(x*.015,z*.015,391)*1.65+fbm(x*.042,z*.042,623,2)*.95;
  const shoulder=smooth(55,210,lateral);
  const broad=fbm(x*.0027 + z*.0012,z*.0038,853,3);
  const spur=1-Math.abs(fbm(x*.0064-z*.0024,z*.0068+x*.0014,1729,3)*2-1);
  const crest=Math.pow(Math.max(0,spur),2.4);
  const chain=side<0 ? 1.03 : .92;
  const mountain=shoulder*chain*(45 + broad*87 + crest*92);
  const escarpment=smooth(90,250,lateral)*noise(x*.024,z*.024,1129)*8;
  let h=valley+mountain+escarpment;
  for(const [cx,cz,sx,sz,height] of PEAKS){
    const px=(x-cx)/sx,pz=(z-cz)/sz;
    // Diamond-folded faces; a slight angular second ridge prevents cones.
    const d=Math.abs(px+.23*pz)+Math.abs(pz-.18*px)*.84;
    const ridge=Math.max(0,1-d*.82);
    if(ridge>0)h=Math.max(h,valley+height*ridge+6*noise(x*.039,z*.039,1221));
  }
  // Sculpt a continuous eastern descent from the summit. The flatter
  // valley is exposed from the lip; adjacent cliffs curve out of the vista.
  if(x< SUMMIT_TRAIL_END+24 && x>EARTH_HABITAT_X-55){
    const corridor=(1-smooth(57,122,Math.abs(z-EARTH_HABITAT_Z)))*
      smooth(EARTH_HABITAT_X-55,EARTH_HABITAT_X-23,x)*
      (1-smooth(SUMMIT_TRAIL_END-8,SUMMIT_TRAIL_END+24,x));
    const slope=summitGrade(x)+noise(x*.051,z*.051,893)*2.1*(1-habitatWeight(x,z));
    h=mix(h,slope,corridor);
  }
  return h;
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
    const summit=summitTrailWeight(x,z);
    if(summit>.001) h=mix(h,summitGrade(x),summit*.78);
    else if(valleyTrailWeight(x,z)>.001) {
      const main=earthTrailCenter(z);
      const trailRd=earthRiverDistance(main,z);
      h=mix(h,rawHeight(main,z,trailRd,halfWidth),valleyTrailWeight(x,z)*.78);
    }
  }
  if(rd>3) {
    h=mix(h,EARTH_SUMMIT_HEIGHT,habitatWeight(x,z));
    h=mix(h,summitGrade(x),summitTrailWeight(x,z));
    // A tiny approach pad at the player spawn, ending directly at the vista.
    h=mix(h,EARTH_SUMMIT_HEIGHT,1-smooth(.75,2.0,Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z)));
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
  const snow=smooth(290,380,height + (noise(x*.014,z*.014,8801)-.5)*30);
  // More rock at high elevations, but green shoulders on the foothills and the
  // walkable summit meadow. Coarse lithology varies continuously by location.
  const lithology=fbm(x*.019,z*.019,3361,2);
  const rockiness=clamp01(smooth(87,238,height)*(.26+.74*lithology));
  const landMask=smooth(0,9,rd);
  const moisture=landMask*clamp01(.30+.36*(1-smooth(6,125,rd))+.38*fbm(x*.009,z*.009,1969,2));
  const grove=fbm(x*.014,z*.014,2821,3);
  const habitatDistance=Math.hypot(x-EARTH_HABITAT_X,z-EARTH_HABITAT_Z);
  const baseMask=smooth(20,37,habitatDistance);
  // Keep the summit's east/northeast panorama corridor legible. Mask only
  // tall forest density in this near ridge sector; meadow cover stays lush.
  const viewDx=x-EARTH_SPAWN_X,viewDz=z-EARTH_SPAWN_Z;
  const viewAlong=viewDx*.85-viewDz*.52;
  const viewCross=Math.abs(viewDx*.52+viewDz*.85);
  const viewCorridor=smooth(0,12,viewAlong)*(1-smooth(38,110,viewAlong))*
    (1-smooth(7+viewAlong*.12,19+viewAlong*.24,viewCross));
  const treeline=1-smooth(190,290,height);
  const forest=clamp01((.24+.76*smooth(.26,.69,grove))*landMask*(.78+moisture*.3)*
    treeline*(1-rockiness*.73)*(1-trail)*baseMask*(1-viewCorridor*.96));
  // Exclude the physical deck/stairs and spawn footprint, not the entire summit.
  const deckDistance=Math.hypot(Math.max(-220.3-x,0,x+206.2),Math.max(-123.8-z,0,z+115.2));
  const stairDistance=Math.hypot(Math.max(-217.05-x,0,x+212.95),Math.max(-116-z,0,z+112.1));
  const builtMask=smooth(.35,1.65,Math.min(deckDistance,stairDistance));
  const spawnMask=smooth(1.4,2.9,Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z));
  const grassMask=builtMask*spawnMask;
  const soilNoise=fbm(x*.055,z*.055,5441,2);
  const bareSoil=clamp01(Math.max(trail,landMask*smooth(.68,.91,soilNoise)*(.46+rockiness*.42)));
  const moss=clamp01(landMask*(1-snow)*moisture*(.35+.65*noise(x*.086,z*.086,2903))*(1-trail));
  const baseGrass=smooth(1.5,8,rd)*(1-trail)*(1-snow)*(1-rockiness*.72)*grassMask*
    (.66+noise(x*.11,z*.11,871)*.34)*(1-bareSoil*.40)*(.83+moisture*.25);
  const summitPatch=(1-smooth(25,56,habitatDistance))*(.58+.30*noise(x*.18,z*.18,8393));
  const grassDensity=clamp01(Math.max(baseGrass,summitPatch*grassMask*(1-trail)));
  const value=out ?? {} as EarthTerrainSample;
  value.height=height;value.waterLevel=EARTH_WATER_LEVEL;
  value.waterDepth=rd<0 ? Math.max(0,EARTH_WATER_LEVEL-height) : 0;
  value.riverDistance=rd;value.trailWeight=trail;value.forest=forest;value.rockiness=rockiness;value.snow=snow;value.grassDensity=grassDensity;value.moisture=moisture;value.moss=moss;value.bareSoil=bareSoil;
  return value;
}
/** Terrain pigments are local material colors, not an overall color grade.
 * Preserve green vegetation even on high ground, neutral mineral faces,
 * weathered dirt trails and subtle sunlit meadow/moss variation. */
export interface EarthTerrainPigment {r:number;g:number;b:number;}
export function earthTerrainPigment(field:EarthTerrainSample,detail:number,out:EarthTerrainPigment={r:0,g:0,b:0}):EarthTerrainPigment{
  const t=smooth(.13,.86,detail);
  let r=mix(.22,.42,t),g=mix(.47,.67,t),b=mix(.16,.31,t);
  const moist=field.moisture*.4;
  r=mix(r,.18,moist);g=mix(g,.49,moist);b=mix(b,.23,moist);
  const moss=field.moss*.52;
  r=mix(r,.24,moss);g=mix(g,.42,moss);b=mix(b,.19,moss);
  const wooded=field.forest*.66;
  r=mix(r,.10,wooded);g=mix(g,.29,wooded);b=mix(b,.17,wooded);
  const rock=clamp01(field.rockiness*.88);
  const lith=mix(.43,.63,t);
  r=mix(r,lith,rock);g=mix(g,lith+.015,rock);b=mix(b,lith-.018,rock);
  const soil=field.bareSoil*.78;
  r=mix(r,mix(.42,.65,t),soil);g=mix(g,mix(.34,.53,t),soil);b=mix(b,mix(.23,.38,t),soil);
  const bank=(1-smooth(0,5,field.riverDistance))*.88;
  r=mix(r,.56,bank);g=mix(g,.49,bank);b=mix(b,.36,bank);
  r=mix(r,.92,field.snow*.87);g=mix(g,.94,field.snow*.87);b=mix(b,.95,field.snow*.87);
  const wet=clamp01(field.waterDepth*.25);
  r=mix(r,.14,wet);g=mix(g,.35,wet);b=mix(b,.29,wet);
  out.r=r;out.g=g;out.b=b;return out;
}
const grassSample={} as EarthTerrainSample;
export function earthGrassDensity(x:number,z:number):number { return sampleEarthTerrain(x,z,grassSample).grassDensity; }
export const EARTH_WAYPOINTS = [
  {id:'camp',label:'Refúgio da serra',x:EARTH_HABITAT_X+4,z:EARTH_HABITAT_Z+11},
  {id:'vista',label:'Mirante do horizonte',x:-191,z:-118},
  {id:'highland',label:'Trilha das encostas',x:-112,z:earthSummitTrailCenter(-112)},
  {id:'river',label:'Margem do rio',x:earthRiverCenter(-65)-earthRiverHalfWidth(-65)-8,z:-65},
  {id:'lake',label:'Lago de jade',x:earthRiverCenter(-205)-earthRiverHalfWidth(-205)-7,z:-205},
] as const;
