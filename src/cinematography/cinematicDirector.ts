import * as THREE from 'three';
import { getBodySafeCameraRadius, getPlanetCameraProfile } from '../utils/astronomy';

export type CinemaShotStyle = 'AUTO'|'ORBIT_SWEEP'|'LOW_CRESCENT'|'HORIZON_FLYBY'|'RING_GLIDE'|'ECLIPSE_REVEAL'|'VERTIGO_PULL'|'SOLAR_PANORAMA'|'EARTH_MOON';
export type CinemaPace = 'slow'|'normal'|'dynamic';
export type CinemaAspect = '2.39:1'|'16:9'|'1:1'|'9:16';
export interface CinemaShot {
  bodyId:string;
  style:Exclude<CinemaShotStyle,'AUTO'>;
  title:string;
  subtitle:string;
  duration:number;
}
const shot=(bodyId:string,style:CinemaShot['style'],title:string,subtitle:string,duration=11):CinemaShot=>({bodyId,style,title,subtitle,duration});
export const CINEMA_SHOTS:readonly CinemaShot[]=[
  shot('earth','HORIZON_FLYBY','A BORDA DO MUNDO','Oceanos e nuvens · horizonte monumental',12),
  shot('earth','LOW_CRESCENT','A ÚLTIMA LUZ','Crepúsculo e camada atmosférica',12),
  shot('earth','EARTH_MOON','DOIS MUNDOS','A Terra e a Lua em uma composição real',14),
  shot('moon','HORIZON_FLYBY','MARES DE BASALTO','Voo rasante pela superfície lunar',11),
  shot('mars','ORBIT_SWEEP','O PLANETA VERMELHO','Poeira marciana e relevo orbital',11),
  shot('jupiter','HORIZON_FLYBY','O COLOSSO','Nuvens e faixas do gigante gasoso',13),
  shot('jupiter','VERTIGO_PULL','ESCALA TITÂNICA','A profundidade do espaço em perspectiva',11),
  shot('saturn','RING_GLIDE','O MAR DE GELO','Travessia junto aos anéis de Saturno',14),
  shot('saturn','ORBIT_SWEEP','A COROA DO GIGANTE','A arquitetura completa dos anéis',12),
  shot('uranus','RING_GLIDE','MUNDO INCLINADO','Um mergulho pelo plano equatorial',12),
  shot('neptune','LOW_CRESCENT','O LIMITE AZUL','O último gigante no horizonte escuro',12),
  shot('pluto','ORBIT_SWEEP','A FRONTEIRA','Um pequeno mundo à distância do Sol',11),
  shot('sun','HORIZON_FLYBY','A SUPERFÍCIE DA ESTRELA','Granulação e protuberâncias solares',13),
  shot('sun','SOLAR_PANORAMA','O CORAÇÃO DO SISTEMA','A escala do sistema solar',14),
  shot('mercury','HORIZON_FLYBY','PEDRA E FOGO','O mundo mais próximo da estrela',11),
  shot('venus','LOW_CRESCENT','O VÉU DE VÊNUS','Nuvens e brilho no terminador',12),
  shot('earth','ECLIPSE_REVEAL','CONTRA A ESTRELA','Um alinhamento solar em contraluz',12),
];
const titles:Record<CinemaShot['style'],[string,string]> = {
  ORBIT_SWEEP:['DOLLY ORBITAL','A face iluminada em escala monumental'],
  LOW_CRESCENT:['O TERMINADOR','Luz rasante, atmosfera e sombras'],
  HORIZON_FLYBY:['HORIZONTE MONUMENTAL','Voo orbital junto ao limbo'],
  RING_GLIDE:['JUNTO AOS ANÉIS','Travessia pelo plano equatorial'],
  ECLIPSE_REVEAL:['CONTRALUZ','Revelação do brilho estelar'],
  VERTIGO_PULL:['PROFUNDIDADE','Dolly-zoom e perspectiva'],
  SOLAR_PANORAMA:['SISTEMA SOLAR','Panorama de escala cósmica'],
  EARTH_MOON:['DOIS MUNDOS','Composição Terra e Lua'],
};
const ringed=new Set(['saturn','uranus','neptune','jupiter']);
export function manualCinemaShot(bodyId:string,style:Exclude<CinemaShotStyle,'AUTO'>):CinemaShot {
  if(style==='RING_GLIDE'&&!ringed.has(bodyId))bodyId='saturn';
  if(style==='SOLAR_PANORAMA')bodyId='sun';
  if(style==='EARTH_MOON')bodyId='earth';
  const exact=CINEMA_SHOTS.find(s=>s.bodyId===bodyId&&s.style===style);
  if(exact)return exact;
  return shot(bodyId,style,...titles[style],12);
}
export function firstCinemaShotIndex(bodyId:string):number {return Math.max(0,CINEMA_SHOTS.findIndex(s=>s.bodyId===bodyId));}
export function nextCinemaShotIndex(index:number,direction:1|-1):number {return (index+direction+CINEMA_SHOTS.length)%CINEMA_SHOTS.length;}
export function cinemaShotDuration(s:CinemaShot,pace:CinemaPace){return s.duration*(pace==='slow'?1.42:pace==='dynamic'?.72:1);}
export function cinemaAspectValue(aspect:CinemaAspect):number {return aspect==='2.39:1'?2.39:aspect==='16:9'?16/9:aspect==='1:1'?1:9/16;}
export interface CinemaFrameContext {
  center:THREE.Vector3;
  sun:THREE.Vector3;
  moon?:THREE.Vector3;
  earth?:THREE.Vector3;
  ringNormal?:THREE.Vector3;
  aspect:number;
  reducedMotion?:boolean;
}
export interface CinemaPose { position:THREE.Vector3; target:THREE.Vector3; up:THREE.Vector3; fov:number; near:number; }
const WUP=new THREE.Vector3(0,1,0);
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const mix=THREE.MathUtils.lerp;
function directionAt(sunward:THREE.Vector3,side:THREE.Vector3,az:number,elev:number,up=WUP){
  return sunward.clone().multiplyScalar(Math.cos(az)*Math.cos(elev)).addScaledVector(side,Math.sin(az)*Math.cos(elev)).addScaledVector(up,Math.sin(elev)).normalize();
}
export function sampleCinemaPose(s:CinemaShot,progress:number,ctx:CinemaFrameContext,out?:CinemaPose):CinemaPose {
  const p=ctx.reducedMotion ? .5 :clamp(progress,0,1), u=p*p*(3-2*p);
  const profile=getPlanetCameraProfile(s.bodyId), r=profile.visualRadius;
  const extent=profile.outerExtent, safe=getBodySafeCameraRadius(s.bodyId);
  const sunward=ctx.sun.clone().sub(ctx.center);sunward.y=0;
  if(sunward.lengthSq()<1e-8)sunward.set(1,0,0);
  sunward.normalize();
  const side=v().crossVectors(WUP,sunward).normalize();
  const pos=out?.position??v(),target=out?.target??v(),up=out?.up??v();
  const aspect=Math.max(.5,ctx.aspect);
  let dir:THREE.Vector3, dist:number, fov=42, roll=0;
  target.copy(ctx.center);
  const fullDiskDistance=(radius:number, lens:number, fill=.88)=>radius/Math.sin(Math.atan(Math.tan(THREE.MathUtils.degToRad(lens*.5))*Math.min(1,aspect)*fill));
  switch(s.style){
    case 'HORIZON_FLYBY':
      fov=mix(49,45,u);
      dir=directionAt(sunward,side,mix(.66,1.55,u),mix(.11,.19,u));
      dist=Math.max(safe*1.08,r*(s.bodyId==='sun'?1.67:mix(1.52,1.38,u)));
      // Look above the planet center: the curved limb deliberately fills the lower frame.
      target.addScaledVector(WUP,r*.82).addScaledVector(side,r*.14);
      roll=mix(-.075,.045,u);
      break;
    case 'LOW_CRESCENT':
      fov=43;
      dir=directionAt(sunward,side,mix(1.52,2.18,u),.14);
      dist=Math.max(safe*1.13,r*mix(1.96,1.80,u));
      target.addScaledVector(WUP,r*.26).addScaledVector(side,r*.12);
      roll=mix(.035,-.07,u);
      break;
    case 'RING_GLIDE': {
      fov=51;
      const axis=ctx.ringNormal?.clone().normalize()??WUP.clone();
      const radial=sunward.clone().addScaledVector(axis,-sunward.dot(axis));
      if(radial.lengthSq()<1e-6)radial.set(1,0,0).addScaledVector(axis,-axis.x);
      radial.normalize();const lateral=v().crossVectors(axis,radial).normalize();
      dir=directionAt(radial,lateral,mix(.60,1.26,u),mix(.28,.39,u),axis);
      dist=Math.max(safe*1.2,extent*mix(1.10,.89,u));
      target.addScaledVector(axis,r*.08).addScaledVector(lateral,r*.24);
      up.copy(axis);roll=mix(-.04,.025,u);
      break;
    }
    case 'ECLIPSE_REVEAL':
      fov=39;
      dir=directionAt(sunward,side,mix(Math.PI-.015,Math.PI-.48,u),mix(.01,.16,u));
      dist=Math.max(safe*1.2,r*2.0);
      // Offset is local to the selected planet; never interpolate a camera target
      // toward the distant star (would turn the planet off screen).
      target.addScaledVector(side,r*.22).addScaledVector(WUP,r*.12);
      break;
    case 'VERTIGO_PULL':
      fov=mix(57,28,u);
      dir=directionAt(sunward,side,mix(.64,1.14,u),.19);
      dist=Math.max(safe*1.25,fullDiskDistance(r,fov,.94));
      break;
    case 'EARTH_MOON': {
      const earth=ctx.earth??ctx.center, moon=ctx.moon;
      if(moon){
        const line=moon.clone().sub(earth), separation=line.length();
        const along=line.normalize(), cross=v().crossVectors(WUP,along).normalize();
        if(cross.lengthSq()<.001)cross.set(1,0,0);
        if(cross.dot(sunward)<0)cross.negate();
        const midpoint=earth.clone().lerp(moon,.44);
        target.copy(midpoint);
        fov=36;
        dist=fullDiskDistance(separation*.60+r*.65,fov,.84);
        dir=cross.multiplyScalar(Math.cos(mix(.04,.21,u))).addScaledVector(WUP,Math.sin(mix(.04,.21,u))).normalize();
        pos.copy(midpoint).addScaledVector(dir,dist);
        up.copy(WUP);
        const pose=out??{position:pos,target,up,fov,near:.1};pose.fov=fov;pose.near=.12;return pose;
      }
      fov=42;dir=directionAt(sunward,side,.65,.22);dist=fullDiskDistance(r,fov,.90);
      break;
    }
    case 'SOLAR_PANORAMA':
      fov=48;
      dir=directionAt(sunward,side,mix(.3,1.04,u),mix(.20,.29,u));
      dist=mix(720,1100,u);
      target.addScaledVector(side,40).addScaledVector(WUP,20);
      break;
    default:
      fov=43;dir=directionAt(sunward,side,mix(.47,1.13,u),mix(.20,.27,u));
      dist=Math.max(safe*1.15,fullDiskDistance(ringed.has(s.bodyId)?extent:r,fov,.90));
      roll=mix(-.035,.025,u);
  }
  pos.copy(ctx.center).addScaledVector(dir,dist);
  if(s.style!=='RING_GLIDE')up.copy(WUP);
  // Roll around the actual optical axis, before producing the orientation.
  const forward=v().subVectors(target,pos).normalize();
  up.applyAxisAngle(forward,roll);
  const pose=out??{position:pos,target,up,fov,near:.1};
  pose.fov=fov;
  pose.near=clamp((dist-r)*.03,.025,.45);
  return pose;
}
