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
