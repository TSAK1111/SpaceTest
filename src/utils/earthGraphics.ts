import type { GraphicsQuality } from './renderQuality';
export type EarthDetail = 'low'|'medium'|'high';
export interface EarthGraphicsSettings {
  quality:GraphicsQuality;
  adaptive:boolean;
  vegetation:EarthDetail;
  weather:EarthDetail;
  shadows:boolean;
}
export const EARTH_GRAPHICS_DEFAULT:Readonly<EarthGraphicsSettings>=Object.freeze({
  quality:'HIGH',adaptive:true,vegetation:'high',weather:'high',shadows:true
});
const KEY='spacetest.earth-graphics.v1';
const validQuality=(v:unknown):v is GraphicsQuality=>v==='LOW'||v==='MEDIUM'||v==='HIGH'||v==='ULTRA';
const validDetail=(v:unknown):v is EarthDetail=>v==='low'||v==='medium'||v==='high';
export function parseEarthGraphics(raw:string|null):EarthGraphicsSettings {
  try{
    const value=JSON.parse(raw??'null');
    if(!value||typeof value!=='object')return {...EARTH_GRAPHICS_DEFAULT};
    return {
      quality:validQuality(value.quality)?value.quality:EARTH_GRAPHICS_DEFAULT.quality,
      adaptive:typeof value.adaptive==='boolean'?value.adaptive:EARTH_GRAPHICS_DEFAULT.adaptive,
      vegetation:validDetail(value.vegetation)?value.vegetation:EARTH_GRAPHICS_DEFAULT.vegetation,
      weather:validDetail(value.weather)?value.weather:EARTH_GRAPHICS_DEFAULT.weather,
      shadows:typeof value.shadows==='boolean'?value.shadows:EARTH_GRAPHICS_DEFAULT.shadows,
    };
  }catch{return {...EARTH_GRAPHICS_DEFAULT};}
}
export function readEarthGraphics():EarthGraphicsSettings{
  try{return parseEarthGraphics(window.localStorage.getItem(KEY));}
  catch{return {...EARTH_GRAPHICS_DEFAULT};}
}
export function saveEarthGraphics(settings:EarthGraphicsSettings){
  try{window.localStorage.setItem(KEY,JSON.stringify(settings));}catch{/* local storage may be disabled */}
}
export function withEarthGraphicsPreset(quality:GraphicsQuality,previous:EarthGraphicsSettings=EARTH_GRAPHICS_DEFAULT):EarthGraphicsSettings{
  const detail:EarthDetail=quality==='LOW'?'low':quality==='MEDIUM'?'medium':'high';
  return {quality,adaptive:previous.adaptive,vegetation:detail,weather:detail,shadows:quality!=='LOW'};
}
/** User preference is retained; only the effective detail is lowered on device caps. */
export function effectiveEarthDetail(level:EarthDetail,software:boolean,mobile=false):EarthDetail{
  return software&&level==='high'?'medium':mobile&&level==='high'?'medium':level;
}


export type EarthAntialias='none'|'fxaa'|'smaa';
export interface EarthNativeShadowProfile {
  mapSize:number;range:number;bias:number;normalBias:number;radius:number;
}
export interface EarthRenderDevice {
  width:number;height:number;dpr:number;software?:boolean;mobile?:boolean;
  memoryGB?:number;maxTextureSize?:number;maxRenderbufferSize?:number;maxAnisotropy?:number;
  halfFloatTargets?:boolean;
}
export interface EarthRenderProfile {
  quality:GraphicsQuality;
  ratio:number;
  width:number;height:number;
  antialias:EarthAntialias;
  anisotropy:number;
  shadow:EarthNativeShadowProfile;
  targetMs:number;
  minScale:number;
  constrained:boolean;
}
const EARTH_RENDER_PRESETS={
  LOW:{ratio:.85,maxRatio:.9,pixels:900_000,aa:'none',anisotropy:2,shadow:0,range:0,fps:50,min:.65},
  MEDIUM:{ratio:1.05,maxRatio:1.25,pixels:2_100_000,aa:'fxaa',anisotropy:4,shadow:0,range:0,fps:48,min:.60},
  HIGH:{ratio:1.35,maxRatio:1.70,pixels:4_400_000,aa:'smaa',anisotropy:8,shadow:2048,range:43,fps:40,min:.60},
  ULTRA:{ratio:1.90,maxRatio:2.20,pixels:8_300_000,aa:'smaa',anisotropy:16,shadow:3072,range:58,fps:32,min:.58}
} as const;
const validPositive=(n:number|undefined,fallback:number)=>typeof n==='number'&&Number.isFinite(n)&&n>0?n:fallback;
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
/** Dedicated Earth rendering budget. Supersampling is actual render resolution
 * (even on a DPR=1 monitor), rather than a preset label. Physical pixels and
 * hardware dimensions always win; low-end devices retain the contact shadows
 * and detailed materials but do not allocate an expensive native shadow map. */
export function getEarthRenderProfile(settings:EarthGraphicsSettings,device:EarthRenderDevice,adaptiveScale=1):EarthRenderProfile {
  const requested=validQuality(settings.quality)?settings.quality:EARTH_GRAPHICS_DEFAULT.quality;
  const constrained=!!device.software||!!device.mobile||validPositive(device.memoryGB,8)<=4;
  const quality:GraphicsQuality=constrained&&requested==='ULTRA'?'HIGH':requested;
  const preset=EARTH_RENDER_PRESETS[quality];
  const w=Math.max(1,Math.floor(validPositive(device.width,1))),h=Math.max(1,Math.floor(validPositive(device.height,1)));
  const limit=Math.min(validPositive(device.maxTextureSize,4096),validPositive(device.maxRenderbufferSize,4096));
  const budget=device.software?650000:constrained?Math.min(2600000,preset.pixels):preset.pixels;
  const cap=device.software ? .85 :constrained?Math.min(1.45,preset.maxRatio):preset.maxRatio;
  const preferred=device.software ? .85 :constrained?Math.min(1.18,preset.ratio):preset.ratio;
  const desired=Math.min(cap,Math.max(preferred,validPositive(device.dpr,1)));
  const scale=settings.adaptive&&!device.software?clamp(validPositive(adaptiveScale,1),preset.min,1):1;
  const ratio=Math.min(desired,Math.sqrt(budget/(w*h)),limit/Math.max(w,h))*scale;
  let antialias:EarthAntialias=preset.aa;
  if(antialias==='smaa'&&(constrained||!device.halfFloatTargets))antialias='fxaa';
  if(device.software&&quality==='LOW')antialias='none';
  const anisotropy=Math.max(1,Math.min(validPositive(device.maxAnisotropy,1),device.software?2:constrained?4:preset.anisotropy));
  const native=!!settings.shadows&&!constrained&&preset.shadow>0&&limit>=1024;
  const mapSize=native?Math.min(preset.shadow,limit,scale<.72?1536:preset.shadow):0;
  return {
    quality,ratio,width:Math.max(1,Math.floor(w*ratio)),height:Math.max(1,Math.floor(h*ratio)),
    antialias,anisotropy,
    shadow:{mapSize,range:mapSize>0?preset.range:0,bias:-.00034,normalBias:.045,radius:quality==='ULTRA'?2.9:2.15},
    targetMs:1000/(device.software?24:preset.fps),minScale:preset.min,
    constrained
  };
}
