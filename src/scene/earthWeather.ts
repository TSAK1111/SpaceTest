/** Continuous, deterministic terrestrial weather. All scalar intensities
 * are normalized; the horizontal wind vector is in simulated m/s. */
export const EARTH_WEATHER_MODES=['auto','clear','overcast','rain','thunder','fog','snow'] as const;
export type EarthWeatherMode=typeof EARTH_WEATHER_MODES[number];
export type EarthWeatherPreset=Exclude<EarthWeatherMode,'auto'>;
export interface EarthWeatherState {
  mode: EarthWeatherMode;
  activeMode: EarthWeatherPreset;
  rain:number;cloud:number;fog:number;windX:number;windZ:number;wet:number;lightning:number;
  snow:number; snowCover:number; // airborne precipitation and persistent settled snow
}
type Targets=Pick<EarthWeatherState,'rain'|'cloud'|'fog'|'windX'|'windZ'|'wet'|'snow'>;
const PRESETS:Readonly<Record<EarthWeatherPreset,Targets>>=Object.freeze({
  clear:{rain:0,snow:0,cloud:.07,fog:0,windX:.7,windZ:-.25,wet:0},
  overcast:{rain:0,snow:0,cloud:.84,fog:.14,windX:2.5,windZ:-1.1,wet:.12},
  rain:{rain:.72,snow:0,cloud:.91,fog:.32,windX:5.7,windZ:-2.0,wet:.93},
  thunder:{rain:1,snow:0,cloud:1,fog:.51,windX:10.0,windZ:-4.4,wet:1},
  fog:{rain:0,snow:0,cloud:.5,fog:.94,windX:.35,windZ:.55,wet:.24},
  snow:{rain:0,snow:.94,cloud:.91,fog:.44,windX:3.7,windZ:-1.5,wet:.18}
});
const AUTO_SEQUENCE:readonly [EarthWeatherPreset,number][]=[
  ['clear',42],['overcast',38],['rain',48],['overcast',25],['fog',35],['clear',54],
  ['overcast',30],['thunder',42],['rain',30],['snow',48],['clear',50]
];
const cycle=AUTO_SEQUENCE.reduce((n,[,duration])=>n+duration,0);
const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
export function isEarthWeatherMode(v:unknown):v is EarthWeatherMode{
  return typeof v==='string'&&(EARTH_WEATHER_MODES as readonly string[]).includes(v);
}
export function autoEarthWeatherAt(seconds:number):EarthWeatherPreset{
  let t=((Number.isFinite(seconds)?seconds:0)%cycle+cycle)%cycle;
  for(const [mode,duration] of AUTO_SEQUENCE){if(t<duration)return mode;t-=duration;}
  return 'clear';
}
export function earthWeatherVisibility(state:Pick<EarthWeatherState,'fog'|'rain'>&Partial<Pick<EarthWeatherState,'snow'>>){
  // Approximate meteorological optical range in meters, including rain haze.
  return 1400*Math.exp(-5.6*clamp(state.fog)-1.65*clamp(state.rain)-1.52*clamp(state.snow??0))+18;
}
export interface EarthWeatherController{
  state:EarthWeatherState;
  setMode(mode:EarthWeatherMode):void;
  update(dt:number,elapsedTime?:number,reducedMotion?:boolean):EarthWeatherState;
}
export function createEarthWeatherController(mode:EarthWeatherMode='auto'):EarthWeatherController{
  if(!isEarthWeatherMode(mode))mode='auto';
  const initial=mode==='auto'?'clear':mode;
  const state:EarthWeatherState={mode,activeMode:initial,...PRESETS[initial],lightning:0,snowCover:initial==='snow'?.25:0};
  let weatherTime=0,stormTime=0,nextFlash=7.8,flashAge=99,flashIndex=0;
  return {state,setMode(next){
    if(!isEarthWeatherMode(next)||next===state.mode)return;
    state.mode=next;
  },update(dt,_elapsedTime,reducedMotion=false){
    const step=clamp(Number.isFinite(dt)?dt:0,0,.25);
    weatherTime+=step;
    state.activeMode=state.mode==='auto'?autoEarthWeatherAt(weatherTime):state.mode;
    const target=PRESETS[state.activeMode];
    const blend=1-Math.exp(-step/1.05);
    for(const key of ['rain','cloud','fog','windX','windZ','snow'] as const)state[key]+=(target[key]-state[key])*blend;
    // Snow accumulates gradually as flakes land and melts far more slowly
    // than the sky clears; returning to rain accelerates melting.
    const coverTarget=target.snow>0 ? target.snow : 0;
    const coverTau=coverTarget>state.snowCover ? 7.2 : (target.rain>.25?20:48);
    state.snowCover+=(coverTarget-state.snowCover)*(1-Math.exp(-step/coverTau));
    const wetTarget=Math.max(target.wet,target.snow<=0?state.snowCover*.46:0);
    const moisture=1-Math.exp(-step/(wetTarget>state.wet?3.8:26));
    state.wet+=(wetTarget-state.wet)*moisture;
    // Infrequent single illumination events, softly decaying (no repeated
    // on/off flash or global white screen). Reduced motion fully suppresses.
    if(state.activeMode==='thunder'&&state.rain>.63&&!reducedMotion){
      stormTime+=step;
      if(stormTime>=nextFlash){flashAge=0;flashIndex++;nextFlash=stormTime+11+(Math.sin(flashIndex*12.9898)*.5+.5)*10;}
      flashAge+=step;
      state.lightning=flashAge<1.2?Math.min(1,flashAge/.09)*Math.exp(-flashAge*4.5)*.74:0;
    }else{
      state.lightning=0;stormTime=0;nextFlash=7.8;flashAge=99;
    }
    return state;
  }};
}
