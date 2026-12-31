// Unreal-only variant of SpaceTest's cloud generator; continuous cyclone warp.
import {createPlanetNoise,modelSeed} from '../src/textures/modelPlanetFields.ts';
const TAU=Math.PI*2,clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v)),mix=(a,b,t)=>a+(b-a)*t,fract=v=>v-Math.floor(v);
function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}
function sampleField(field,width,rows,u,v){const px=fract(u)*width,py=clamp(v)*(rows-1),x=Math.floor(px),y=Math.floor(py),x1=(x+1)%width,y1=Math.min(rows-1,y+1);return mix(mix(field[y*width+x],field[y*width+x1],px-x),mix(field[y1*width+x],field[y1*width+x1],px-x),py-y);}
function writePixel(b,i,r,g,bl,a){const p=i*4;b[p]=r;b[p+1]=g;b[p+2]=bl;b[p+3]=a;}
export function unrealClouds(width, height, seed = modelSeed('earth-clouds')) {
  const field = createPlanetNoise(width, height, seed, 10, 5, 0.57);
  const details = createPlanetNoise(width, height, seed ^ 0x52A68, 45, 3, 0.49);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const cycloneCenters=[[.18,.34,.070,.048,1],[.64,.68,.075,.052,-1],[.81,.40,.060,.046,1]];
  for (let y = 0; y < height; y++) {
    const v = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / width, i = (height-1-y) * width + x;
      const lat=(v-.5)*Math.PI;
      let uu=u,vv=v;
      let eyewall=0,eye=0;
      for(const [cx,cy,rx,ry,spin] of cycloneCenters){
        const dx=fract(u-cx+.5)-.5,dy=v-cy;
        if(Math.abs(dx)>rx*2||Math.abs(dy)>ry*2)continue;
        const sx=dx/rx,sy=dy/ry,d=Math.hypot(sx,sy),a=Math.atan2(sy,sx);
        const angle=spin*2.6*Math.exp(-d*d*.7)*(1-smooth(1.05,1.95,d));
        uu+=(Math.cos(a+angle)*d-sx)*rx;vv+=(Math.sin(a+angle)*d-sy)*ry;
        const spiral=.5+.5*Math.sin(a*3+angle*3+d*12);
        eyewall=Math.max(eyewall,Math.exp(-(((d-.46)/.23)**2))*.16+spiral*(1-smooth(.45,1.55,d))*.082);
        eye=Math.max(eye,(1-smooth(.06,.22,d))*.24);
      }
      const shear=uu+.026*Math.sin(vv*Math.PI*3)+.009*Math.sin(vv*TAU*6);
      const weather=sampleField(field,width,height,shear,vv);
      const texture=sampleField(details,width,height,uu+.012*Math.sin(vv*31),vv);
      const edge=Math.sin(v*Math.PI);
      const front=Math.sin(vv*32+weather*5+Math.sin(uu*TAU*3)*1.1*edge);
      const itcz=Math.exp(-((lat/.19)**2))*.046;
      const stormTracks=Math.exp(-(((Math.abs(lat)-.71)/.34)**2))*.05;
      const condense=weather+front*.028+(texture-.5)*.22+itcz+stormTracks+eyewall-eye;
      const cirrus=smooth(.46,.61,weather+front*.08)*smooth(.52,.73,texture)*.35;
      const opacity=clamp(smooth(.49,.73,condense)*.81+cirrus);
      const light=207+texture*36+smooth(.55,.78,condense)*12;
      writePixel(pixels, i, light, light, light, opacity * 255);
    }
  }
  return pixels;
}

