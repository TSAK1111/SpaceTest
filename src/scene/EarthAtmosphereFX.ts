/**
 * Terrestrial horizon renderer for the walkable Earth. One transparent draw
 * composites painted pigment washes, a correctly-sized solar disk and a
 * bounded, front-to-back cumulus volume. The distant Solar System remains
 * behind it at night. No downloaded assets or external rendering services.
 */
import * as THREE from 'three';
import type {EarthWeatherState} from './earthWeather';

export type EarthSkyQuality = 'low' | 'medium' | 'high';
export interface EarthAtmosphereFrame {
  time: number;
  sunDir: THREE.Vector3; // normalized local direction, Y is zenith
  walkX: number;
  walkZ: number;
  observerHeight?: number;
  quality?: EarthSkyQuality;
  reducedMotion?: boolean;
  weather?:EarthWeatherState;
}
export interface EarthAtmosphereLighting {
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  skyColor: THREE.Color;
  groundColor: THREE.Color;
  sunIntensity: number;
  ambientIntensity: number;
  cloudShadow: number;
}
export interface EarthAtmosphereHandle {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  lighting: EarthAtmosphereLighting;
  update(frame: EarthAtmosphereFrame): void;
  dispose(): void;
}

const clamp = (x:number,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
const smooth = (a:number,b:number,x:number) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const wrap = (x:number,n:number) => ((x%n)+n)%n;

function hashCell(x:number,y:number,z:number,seed:number) {
  let h = Math.imul(x,0x85ebca6b)^Math.imul(y,0xc2b2ae35)^Math.imul(z,0x27d4eb2f)^seed;
  h = Math.imul(h^(h>>>16),0x7feb352d);
  h = Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967295;
}
function latticeNoise(x:number,y:number,z:number,period:number,seed:number) {
  const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
  let fx=x-ix,fy=y-iy,fz=z-iz;
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);
  const x0=wrap(ix,period),x1=wrap(ix+1,period);
  const y0=wrap(iy,period),y1=wrap(iy+1,period);
  const z0=wrap(iz,period),z1=wrap(iz+1,period);
  const a=lerp(hashCell(x0,y0,z0,seed),hashCell(x1,y0,z0,seed),fx);
  const b=lerp(hashCell(x0,y1,z0,seed),hashCell(x1,y1,z0,seed),fx);
  const c=lerp(hashCell(x0,y0,z1,seed),hashCell(x1,y0,z1,seed),fx);
  const d=lerp(hashCell(x0,y1,z1,seed),hashCell(x1,y1,z1,seed),fx);
  return lerp(lerp(a,b,fy),lerp(c,d,fy),fz);
}
function tileNoise(x:number,y:number,z:number,frequency:number,seed:number) {
  return latticeNoise(x*frequency,y*frequency,z*frequency,frequency,seed);
}

const CLOUD_CELL_PERIOD=6;
const cellPoints=new Float32Array(CLOUD_CELL_PERIOD**3*3);
for(let z=0;z<CLOUD_CELL_PERIOD;z++)for(let y=0;y<CLOUD_CELL_PERIOD;y++)for(let x=0;x<CLOUD_CELL_PERIOD;x++){
  const i=((z*CLOUD_CELL_PERIOD+y)*CLOUD_CELL_PERIOD+x)*3;
  cellPoints[i]=.18+hashCell(x,y,z,0x1165)*.64;
  cellPoints[i+1]=.18+hashCell(x,y,z,0x1542)*.64;
  cellPoints[i+2]=.18+hashCell(x,y,z,0x1981)*.64;
}
function cellularCloud(x:number,y:number,z:number) {
  const n=CLOUD_CELL_PERIOD;
  const px=x*n,py=y*n,pz=z*n;
  const ix=Math.floor(px),iy=Math.floor(py),iz=Math.floor(pz);
  let best=9;
  for(let oz=-1;oz<=1;oz++)for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
    const cx=ix+ox,cy=iy+oy,cz=iz+oz;
    const i=((wrap(cz,n)*n+wrap(cy,n))*n+wrap(cx,n))*3;
    const dx=px-cx-cellPoints[i],dy=py-cy-cellPoints[i+1],dz=pz-cz-cellPoints[i+2];
    best=Math.min(best,dx*dx+dy*dy+dz*dz);
  }
  return 1-clamp(Math.sqrt(best)/1.08);
}

/** Weather map independent of cloud altitude, continuous in both directions. */
export function earthCloudWeather(x:number,z:number) {
  const sx=x/9600,sz=z/9600;
  const w=tileNoise(sx,0.24,sz,3,1234)*.61+
    tileNoise(sx,0.41,sz,7,0x291a)*.26+
    tileNoise(sx,0.53,sz,15,0x74ef)*.13;
  return clamp(.16+w*.72);
}

/** Return seamless base billows and smaller-scale eroding cellular detail. */
export function sampleEarthCloudNoise(x:number,y:number,z:number,out:Float32Array) {
  const coarse=tileNoise(x,y,z,4,0x3415);
  const med=tileNoise(x,y,z,8,0x5319);
  const fine=tileNoise(x,y,z,16,0x6812);
  const veryFine=tileNoise(x,y,z,32,0x4221);
  // Billowy noise differs from wispy turbulence: large rounded thermals,
  // broken by intermediate voids, with a separate fine erosion channel.
  const cell=cellularCloud(x,y,z);
  const billow=smooth(.10,.88,cell);
  out[0]=clamp(coarse*.42+med*.19+fine*.08+billow*.31);
  out[1]=clamp(fine*.53+veryFine*.47);
  out[2]=clamp(cell*.62+med*.24+veryFine*.14);
  return out;
}

const volumeCache = new Map<number,Uint8Array>();
export function buildEarthCloudVolume(size:number) {
  if(!Number.isInteger(size)||size<8||size>96)throw new RangeError('Invalid cloud volume dimensions');
  const cached=volumeCache.get(size);if(cached)return cached;
  const data=new Uint8Array(size*size*size*4);
  const sample=new Float32Array(3);
  let i=0;
  for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    sampleEarthCloudNoise((x+.5)/size,(y+.5)/size,(z+.5)/size,sample);
    data[i++]=Math.round(sample[0]*255);
    data[i++]=Math.round(sample[1]*255);
    data[i++]=Math.round(sample[2]*255);
    data[i++]=255;
  }
  if(volumeCache.size>=2)volumeCache.clear();
  volumeCache.set(size,data);
  return data;
}

function buildWeatherMap(size=128) {
  const data=new Uint8Array(size*size*4);
  let i=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const w=earthCloudWeather((x+.5)/size*9600,(y+.5)/size*9600);
    const v=Math.round(w*255);
    data[i++]=v;data[i++]=v;data[i++]=v;data[i++]=255;
  }
  return data;
}

export function earthSkyLightFactors(sunY:number) {
  const y=clamp(Number.isFinite(sunY)?sunY:0,-1,1);
  const elevation=Math.asin(y);
  const daylight=smooth(-.06,.23,y);
  const twilight=Math.exp(-Math.pow((y-.015)/.15,2));
  const direct=smooth(-.010,.14,y);
  const night=1-smooth(-.20,.02,y);
  return {elevation,daylight,twilight,direct,night};
}

/** Plain deterministic CPU analogue of coverage at the observer, used for moving ground lighting. */
export function earthCloudShadowAt(x:number,z:number,time:number,coverage:number) {
  const weather=earthCloudWeather(x+time*5.8,z-time*2.3);
  const field=tileNoise((x+time*5.8)/2100,.66,(z-time*2.3)/2100,4,0x3415)*.72+
    tileNoise((x+time*5.8)/2100,.66,(z-time*2.3)/2100,8,0x5319)*.28;
  const threshold=.89-clamp(coverage+(weather-.5)*.96,.10,.78)*.72;
  const column=smooth(.53+(0.5-coverage)*.25-.035,.53+(0.5-coverage)*.25+.09,weather);
  const shadow=smooth(threshold-.08,threshold+.18,field)*column;
  return clamp(1-shadow*.36,.64,1);
}

const skyVertex=`
varying vec3 vDirection;
void main(){
  vDirection=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;

const skyFragment=`
uniform vec3 uSunDir;
uniform vec2 uObserver;
uniform float uObserverHeight;
uniform float uTime;
uniform float uCoverage;
uniform float uQuality;
uniform vec4 uWeatherFactors; // cloud, rain, fog, lightning
uniform vec2 uCloudDrift;
uniform sampler3D uCloudVolume;
uniform sampler2D uWeather;
varying vec3 vDirection;

const float CLOUD_BOTTOM=680.;
const float CLOUD_TOP=1850.;
const float PI=3.141592653589793;

float sq(float x){return x*x;}
// Normalized Henyey-Greenstein phase, stable near the Sun.
float phaseHG(float mu,float g){
  return (1.-g*g)/pow(max(.018,1.+g*g-2.*g*mu),1.5);
}
float airMass(float y){
  // Curvature-aware optical depth: finite at horizon, one at zenith.
  return 1./max(.14,y+.145*exp(-max(0.,y)*8.0));
}

vec3 solarRadiance(float sy) {
  // Longer sunlight path removes blue wavelengths at dusk and dawn.
  float mass=airMass(max(0.,sy));
  return vec3(1.15,1.10,1.04)*exp(-vec3(.035,.090,.205)*max(0.,mass-1.)*.95);
}

vec3 atmosphere(vec3 d,vec3 sun,float day,float dusk,float night){
  float y=max(0.,d.y);
  float mu=clamp(dot(d,sun),-1.,1.);
  // Watercolour atmosphere: pigment washes layered from the paper-white
  // horizon through pale celadon to a cooler mint canopy. Real solar
  // elevation still drives the wash, disk, and long twilight transition.
  float nearHorizon=exp(-y*5.5);
  float altitude=smoothstep(30.,230.,uObserverHeight);
  float wash=smoothstep(.05,.84,y);
  float warm=pow(max(0.,mu),2.2);
  vec3 cream=vec3(.91,.80,.66);
  vec3 mint=vec3(.48,.72,.68);
  vec3 lavender=vec3(.49,.53,.66);
  vec3 coral=vec3(.83,.42,.36);
  vec3 daylight=mix(cream,mint,wash);
  daylight=mix(daylight,lavender,smoothstep(.45,.98,y)*.13);
  daylight=mix(daylight,vec3(.96,.68,.51),warm*nearHorizon*.53);
  // A cooler thin layer gathers along the distant mountain silhouette at
  // altitude, while the warm illuminated layer above stays luminous.
  float valleyVeil=exp(-sq((d.y+.025)/.098));
  daylight=mix(daylight,vec3(.66,.69,.76),valleyVeil*(.14+.16*altitude)*(1.-warm*.6));

  vec3 upperDusk=vec3(.21,.32,.44);
  vec3 rose=vec3(.68,.28,.39);
  vec3 twi=mix(upperDusk,rose,nearHorizon);
  float radiantBand=exp(-sq((d.y-.085)/.20))*warm;
  twi=mix(twi,coral,radiantBand*.74);
  twi+=vec3(.20,.095,.035)*warm*nearHorizon;
  twi=mix(twi,vec3(.43,.36,.53),valleyVeil*.3*(1.-warm));
  // Purple dusk remains in the anti-solar sky, rather than applying a
  // screen-wide red filter.
  float anti=pow(max(0.,-mu),2.);
  twi=mix(twi,vec3(.55,.36,.53),exp(-sq((y-.22)/.15))*anti*.36);

  vec3 darkSky=mix(vec3(.014,.021,.049),vec3(.075,.085,.16),nearHorizon);
  vec3 sky=mix(darkSky,twi,clamp(dusk*(1.-night*.27),0.,1.));
  sky=mix(sky,daylight,day);
  // The ink-on-paper solar disk retains its astronomical angular diameter.
  float theta=sqrt(max(0.,2.*(1.-mu)));
  float aa=max(.0006,fwidth(theta)*.68);
  float disk=1.-smoothstep(max(0.,.00465-aa),.00465+aa,theta);
  float limb=1.-.17*sq(clamp(theta/.00465,0.,1.));
  float sunVisible=smoothstep(-.013,.005,sun.y)*(1.-smoothstep(.25,.83,uWeatherFactors.x))*(1.-uWeatherFactors.z*.82);
  vec3 sunlight=mix(vec3(1.,.52,.30),vec3(1.,.91,.71),day);
  float halo=exp(-theta*19.)*.16+exp(-theta*100.)*.25;
  sky+=sunlight*sunVisible*(halo+disk*limb*2.5);
  return sky;
}

float weatherAt(vec2 xz){
  return texture(uWeather,fract((xz+uCloudDrift)/9600.)).r;
}
float cloudDensity(vec3 p,float weather) {
  float h=clamp((p.y-CLOUD_BOTTOM)/(CLOUD_TOP-CLOUD_BOTTOM),0.,1.);
  float vertical=smoothstep(0.,.12,h)*(1.-smoothstep(.60,1.,h));
  // Height-dependent coverage makes flat bases and irregular, rounded tops.
  vec3 wind=vec3(uCloudDrift.x,0.,uCloudDrift.y);
  vec3 coord=(p+wind)/vec3(2100.,1450.,2100.);
  vec3 n=texture(uCloudVolume,fract(coord)).rgb;
  float coverage=clamp(uCoverage+(weather-.5)*.96,.10,.78);
  float columnThreshold=.53+(0.5-uCoverage)*.25;
  float column=mix(smoothstep(columnThreshold-.035,columnThreshold+.09,weather),1.,uWeatherFactors.x*.76);
  float top=.55+.44*column;
  float topShape=1.-smoothstep(max(.24,top-.24),top,h);
  float threshold=.89-coverage*.72 + .12*h;
  float shape=smoothstep(threshold-.025,threshold+.18,n.r);
  float erode=(1.-n.g)*.18*(1.-shape*.55);
  float detail=(n.b-.50)*.10;
  return clamp((shape-erode+detail)*vertical*column*topShape,0.,1.);
}

// One bounded slab march: low/medium/high use 8/14/22 density steps.
// One directional lighting tap for low/medium, two for high.
vec4 marchClouds(vec3 d,vec3 sun,float day,float dusk,float night,vec3 sky) {
  if(d.y<.018) return vec4(0.);
  float t0=max(0.,(CLOUD_BOTTOM-uObserverHeight)/d.y);
  float t1=min(9500.,(CLOUD_TOP-uObserverHeight)/d.y);
  if(t1<=t0 || t0>9000.)return vec4(0.);
  float steps=uQuality>1.5?22.:(uQuality>.5?14.:8.);
  float dt=(t1-t0)/steps;
  vec3 origin=vec3(uObserver.x,uObserverHeight,uObserver.y);
  vec2 midXZ=(origin+d*mix(t0,t1,.47)).xz;
  float weather=weatherAt(midXZ);
  // Cheap conservative skip: the lowest-coverage patches leave open blue sky.
  if(weather+uCoverage<.55&&uWeatherFactors.x<.50)return vec4(0.);
  float transmittance=1.;
  vec3 cloudLight=vec3(0.);
  float forward=phaseHG(clamp(dot(d,sun),-1.,1.),.62);
  vec3 sunColor=solarRadiance(sun.y);
  float direct=smoothstep(-.045,.075,sun.y);
  float ambient=.045+.43*day+dusk*.09;
  float mist=1.-smoothstep(2600.,8500.,t0);
  // Slowly varying direction-space stratification avoids both horizontal
  // slicing and screen-space stipple/noise, including on low quality.
  float jitter=texture(uWeather,fract(d.xz*vec2(3.7,2.8)+d.y*.7)).r;
  float stepOffset=.5+(jitter-.5)*.32;
  for(int i=0;i<22;i++){
    if(float(i)>=steps||transmittance<.025)break;
    float t=t0+(float(i)+stepOffset)*dt;
    vec3 p=origin+d*t;
    float localWeather=weatherAt(p.xz);
    if(localWeather<.45&&uWeatherFactors.x<.55)continue;
    float density=cloudDensity(p,localWeather);
    if(density<.018)continue;
    float extinction=1.-exp(-density*dt*.0068);
    vec3 probe=p+sun*185.;
    float shading=cloudDensity(probe,localWeather)*.85;
    if(uQuality>1.5)shading+=cloudDensity(p+sun*420.,localWeather)*.62;
    float visibility=exp(-shading*1.75);
    float height=clamp((p.y-CLOUD_BOTTOM)/(CLOUD_TOP-CLOUD_BOTTOM),0.,1.);
    float silver=pow(max(0.,1.-density),1.7)*min(3.2,forward)*.17;
    vec3 diffuse=mix(vec3(.53,.48,.69),vec3(.99,.91,.79),height*.77+.15);
    vec3 lighting=diffuse*(ambient+direct*(.11+.35*visibility));
    lighting+=sunColor*direct*(visibility*.19+silver*.70)*(.48+day*.52);
    float sunsetLight=dusk*direct*visibility*(.58+.42*smoothstep(-.2,.8,dot(d,sun)));
    lighting+=vec3(.94,.36,.32)*sunsetLight*(.43+.29*(1.-day));
    // Very dark cloud silhouette at night with faint blue airglow, not flat
    // gray clouds lit by a hidden Sun.
    lighting=mix(lighting,vec3(.033,.034,.079),night*.80);
    float fade=exp(-t*.000075);
    lighting=mix(sky,lighting,fade);
    cloudLight+=lighting*(extinction*transmittance);
    transmittance*=1.-extinction;
  }
  float alpha=(1.-transmittance)*mist;
  return vec4(cloudLight*mist,alpha);
}

float cirrus(vec3 d,float day,float dusk){
  if(d.y<.055) return 0.;
  vec2 q=(uObserver+d.xz/max(.10,d.y)*4300.+uCloudDrift*2.4)/9600.;
  float sheet=texture(uWeather,fract(q*vec2(1.9,.8))).r;
  float fine=texture(uCloudVolume,fract(vec3(q.x*.8,.13,q.y*2.7))).g;
  return smoothstep(.53,.71,sheet*.70+fine*.45)*(.055+.11*day+.08*dusk)*smoothstep(.055,.28,d.y);
}

// A second cloud language: flat broad irregular pigment silhouettes at a
// high altitude, with softened edge pooling and offset illuminated washes.
// They bridge the sky into the illustrated terrain without ray-march bands.
vec4 paintedClouds(vec3 d,vec3 sun,float day,float dusk,float night){
  if(d.y<.04)return vec4(0.);
  vec2 p=(uObserver+d.xz/max(.11,d.y)*1300.+uCloudDrift*.55)/4200.;
  vec3 q=vec3(p.x*.78,.32,p.y*1.42);
  float body=texture(uCloudVolume,fract(q)).r;
  float fringe=texture(uCloudVolume,fract(q*1.71+vec3(.15,.4,.3))).r;
  float field=body*.77+fringe*.23;
  float coverage=clamp(uCoverage,.2,.85);
  float threshold=.64-(coverage-.46)*.28;
  float silhouette=smoothstep(threshold-.06,threshold+.065,field);
  float edge=smoothstep(threshold-.035,threshold+.01,field)*(1.-smoothstep(threshold+.02,threshold+.095,field));
  float crest=texture(uCloudVolume,fract(q+vec3(sun.x*.038,.025,sun.z*.06))).r;
  float illumination=smoothstep(-.055,.05,field-crest);
  vec3 shadow=mix(vec3(.60,.36,.48),vec3(.70,.64,.76),day);
  vec3 highlight=mix(vec3(.92,.53,.44),vec3(.99,.91,.78),day);
  vec3 cloud=mix(shadow,highlight,illumination*.65+.21);
  cloud=mix(cloud,shadow,edge*.4);
  cloud=mix(cloud,vec3(.029,.033,.073),night*.94);
  float alpha=silhouette*smoothstep(.04,.22,d.y)*(.42+.15*day+.1*dusk)*(1.-night*.66);
  return vec4(cloud,alpha);
}

void main(){
  vec3 d=normalize(vDirection);
  if(d.y<-.22) discard;
  vec3 sun=normalize(uSunDir);
  float day=smoothstep(-.06,.23,sun.y);
  float dusk=exp(-sq((sun.y-.015)/.15));
  float night=1.-smoothstep(-.20,.02,sun.y);
  vec3 sky=atmosphere(d,sun,day,dusk,night);
  // At noon stars/oversized distant planets disappear behind opaque air.
  // At astronomical night the original real-space sky is visible again.
  float horizon=exp(-max(0.,d.y)*6.);
  float airAlpha=mix(.05+.35*horizon,.985,clamp(day+dusk*.80,0.,1.));
  float thinCloud=cirrus(d,day,dusk)*(1.-night*.88);
  vec3 cirrusColor=mix(vec3(.55,.32,.48),vec3(.93,.87,.77),day);
  sky=mix(sky,cirrusColor,thinCloud);
  // Directional, seam-free dry-brush washes on the sky, not a floating
  // screen-space texture. Stretched samples evoke pigment advancing through
  // damp paper. The independent fine sample gives subtle granulation.
  vec3 paperCoord=d*vec3(1.7,10.,1.7);
  float brush=texture(uCloudVolume,fract(paperCoord*.17+vec3(.28,.1,.39))).r;
  float grain=texture(uCloudVolume,fract(paperCoord*.89+vec3(.7,.3,.2))).g;
  float inkBleed=smoothstep(.45,.67,brush)*(1.-smoothstep(.52,.81,brush));
  float pigment=(brush-.48)*.05+(grain-.5)*.022;
  float pigmentLight=clamp(day+dusk*.75,0.,1.);
  sky*=1.+pigment*pigmentLight;
  sky=mix(sky,mix(vec3(.46,.31,.53),vec3(.70,.72,.75),day),inkBleed*pigmentLight*.045);
  // Distant layered wisps: highland fog appears in elongated translucent
  // strokes, counterbalanced by a separate higher cream-colored cloud wash.
  float mistWave=texture(uWeather,fract(vec2(d.x+d.z*.73,d.y*2.4)*vec2(.7,2.9)+vec2(uTime*.0018,.24))).r;
  float upperVeil=smoothstep(.43,.65,mistWave)*exp(-sq((d.y-.22)/.11));
  sky=mix(sky,mix(vec3(.67,.35,.48),vec3(.98,.90,.75),day),upperVeil*pigmentLight*.11);

  // Deep slate-lavender rain clouds with a separate low layered ceiling.
  // The fog layer follows the actual horizon and blends smoothly into the
  // same palette used by terrain, rather than a camera-space gray film.
  float overcast=smoothstep(.18,.84,uWeatherFactors.x);
  float storm=uWeatherFactors.y;
  float fog=uWeatherFactors.z;
  vec3 stormZenith=mix(vec3(.031,.040,.075),vec3(.17,.20,.28),day);
  vec3 stormHorizon=mix(vec3(.07,.084,.13),vec3(.34,.40,.46),day);
  float lowHaze=exp(-max(0.,d.y)*3.5);
  vec3 stormSky=mix(stormZenith,stormHorizon,lowHaze);
  vec2 drift=uCloudDrift/9600.;
  vec2 stormCoord=(uObserver+d.xz/max(.14,d.y)*1650.+uCloudDrift)/6400.;
  float billow=texture(uCloudVolume,fract(vec3(stormCoord.x*.83,.36,stormCoord.y*.89))).r;
  float sheet=texture(uWeather,fract(stormCoord*.49+vec2(.18,.37))).r;
  float darkVein=texture(uCloudVolume,fract(vec3(stormCoord.x*.47+.3,.19,stormCoord.y*.62))).g;
  float layers=smoothstep(.27,.72,billow*.57+sheet*.27+darkVein*.16);
  stormSky*=mix(.91,mix(.62,1.18,layers),smoothstep(.015,.23,d.y))*(1.-storm*.31);
  stormSky+=vec3(.17,.20,.28)*uWeatherFactors.w*(.7+.3*layers);
  sky=mix(sky,stormSky,max(overcast*.98,storm*.94));
  vec3 fogSky=mix(vec3(.12,.14,.20),vec3(.72,.74,.76),day);
  sky=mix(sky,fogSky,fog*(.46+.53*lowHaze)*(1.-storm*.48));
  airAlpha=mix(airAlpha,.995,max(overcast*.94,fog*.89));
  vec4 washCloud=paintedClouds(d,sun,day,dusk,night);
  sky=mix(sky,washCloud.rgb,washCloud.a*(1.-overcast*.76)*(1.-fog*.8));
  vec4 cloud=marchClouds(d,sun,day,dusk,night,sky);
  cloud*=.40*(1.-overcast*.72)*(1.-fog*.70); // soft translucent volume backs the matte painted silhouettes
  // Front-to-back premultiplied cloud radiance over the atmosphere. Convert
  // back to straight-alpha for Three's NormalBlending exactly once.
  // Wet-edge pigment deposit: subtle violet rim where the body of a
  // cloud begins, rather than hard cartoon outlines or a dark halo.
  float edge=smoothstep(.03,.15,cloud.a)*(1.-smoothstep(.24,.50,cloud.a));
  cloud.rgb=mix(cloud.rgb,vec3(.48,.42,.60)*cloud.a,edge*.20*pigmentLight);
  float alpha=cloud.a+(1.-cloud.a)*airAlpha;
  vec3 premult=cloud.rgb+sky*airAlpha*(1.-cloud.a);
  float horizonMask=smoothstep(-.22,-.015,d.y);
  gl_FragColor=vec4(premult/max(.0001,alpha),alpha*horizonMask);
}
`;

function defaultQuality():EarthSkyQuality {
  if(typeof navigator==='undefined')return 'medium';
  const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  if((navigator.hardwareConcurrency||4)<=4||(memory!==undefined&&memory<=4)||/Android|iPhone|iPad/i.test(navigator.userAgent))return 'low';
  return 'medium';
}
function qualityNumber(q:EarthSkyQuality){return q==='high'?2:q==='medium'?1:0;}

export function createEarthAtmosphereFX(
  group:THREE.Group,
  options:{quality?:EarthSkyQuality;coverage?:number}={}
):EarthAtmosphereHandle {
  const baseQuality=options.quality??defaultQuality();
  const coverage=clamp(options.coverage??.46,.10,.90);
  const size=baseQuality==='low'?32:56;
  const volume=new THREE.Data3DTexture(buildEarthCloudVolume(size),size,size,size);
  volume.format=THREE.RGBAFormat;
  volume.type=THREE.UnsignedByteType;
  volume.minFilter=THREE.LinearFilter;
  volume.magFilter=THREE.LinearFilter;
  volume.wrapS=volume.wrapT=volume.wrapR=THREE.RepeatWrapping;
  volume.unpackAlignment=1;
  volume.needsUpdate=true;
  const weather=new THREE.DataTexture(buildWeatherMap(),128,128);
  weather.format=THREE.RGBAFormat;
  weather.type=THREE.UnsignedByteType;
  weather.minFilter=weather.magFilter=THREE.LinearFilter;
  weather.wrapS=weather.wrapT=THREE.RepeatWrapping;
  weather.needsUpdate=true;
  const geometry=new THREE.SphereGeometry(1550,48,32);
  const material=new THREE.ShaderMaterial({
    uniforms:{
      uSunDir:{value:new THREE.Vector3(.0,.55,-.84).normalize()},
      uObserver:{value:new THREE.Vector2()},
      uObserverHeight:{value:12},
      uTime:{value:0},
      uCoverage:{value:coverage},
      uQuality:{value:qualityNumber(baseQuality)},
      uWeatherFactors:{value:new THREE.Vector4()},uCloudDrift:{value:new THREE.Vector2()},
      uCloudVolume:{value:volume},
      uWeather:{value:weather}
    },
    vertexShader:skyVertex,
    fragmentShader:skyFragment,
    side:THREE.BackSide,
    transparent:true,depthWrite:false,depthTest:false,
    fog:false,toneMapped:false
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='earth-watercolour-sky-and-cumulus';
  mesh.frustumCulled=false;
  mesh.renderOrder=2;
  group.add(mesh);
  const lighting:EarthAtmosphereLighting={
    fogColor:new THREE.Color(.66,.69,.76),sunColor:new THREE.Color(1.0,.94,.82),
    skyColor:new THREE.Color(.48,.72,.68),groundColor:new THREE.Color(.28,.26,.24),
    sunIntensity:2.1,ambientIntensity:.86,cloudShadow:1
  };
  let time=0, lastInputTime=0, disposed=false,cloudX=0,cloudZ=0;
  const dayFog=new THREE.Color(.66,.69,.76), duskFog=new THREE.Color(.53,.32,.43), nightFog=new THREE.Color(.038,.045,.09);
  const daySky=new THREE.Color(.48,.72,.68), duskSky=new THREE.Color(.48,.30,.46), nightSky=new THREE.Color(.032,.045,.095);
  const dayGround=new THREE.Color(.34,.30,.27), duskGround=new THREE.Color(.25,.14,.20), nightGround=new THREE.Color(.032,.035,.055);
  const stormFog=new THREE.Color(),stormSky=new THREE.Color(),lightningTint=new THREE.Color(.17,.20,.28);
  return {
    mesh,lighting,
    update(frame){
      if(disposed)return;
      const input=Number.isFinite(frame.time)?frame.time:lastInputTime;
      // No animation during reduced motion, resume continuously after changes.
      const step=frame.reducedMotion?0:Math.max(0,Math.min(.1,input-lastInputTime));
      time+=step;
      const w=frame.weather;
      cloudX+=(w?w.windX:5.8)*step;cloudZ+=(w?w.windZ:-2.3)*step;
      lastInputTime=input;
      const u=material.uniforms;
      u.uSunDir.value.copy(frame.sunDir).normalize();
      u.uObserver.value.set(Number.isFinite(frame.walkX)?frame.walkX:0,Number.isFinite(frame.walkZ)?frame.walkZ:0);
      u.uObserverHeight.value=clamp(frame.observerHeight??12,-100,2500);
      u.uTime.value=time;
      u.uCloudDrift.value.set(cloudX,cloudZ);
      u.uWeatherFactors.value.set(w?.cloud??0,w?.rain??0,w?.fog??0,frame.reducedMotion?0:w?.lightning??0);
      u.uCoverage.value=clamp(coverage+(w?.cloud??0)*.36-(w?.activeMode==='clear' ? .12 : 0),.10,.88);
      u.uQuality.value=qualityNumber(frame.quality??baseQuality);
      const y=u.uSunDir.value.y;
      const f=earthSkyLightFactors(y);
      lighting.fogColor.copy(nightFog).lerp(duskFog,f.twilight).lerp(dayFog,f.daylight);
      lighting.skyColor.copy(nightSky).lerp(duskSky,f.twilight).lerp(daySky,f.daylight);
      lighting.groundColor.copy(nightGround).lerp(duskGround,f.twilight).lerp(dayGround,f.daylight);
      const mass=1/Math.max(.14,Math.max(0,y)+.145*Math.exp(-Math.max(0,y)*8));
      lighting.sunColor.setRGB(
        clamp(Math.exp(-.035*Math.max(0,mass-1))*1.10),
        clamp(Math.exp(-.090*Math.max(0,mass-1))*1.07),
        clamp(Math.exp(-.13*Math.max(0,mass-1))*.92)
      );
      lighting.cloudShadow=earthCloudShadowAt(frame.walkX,frame.walkZ,time,coverage);
      lighting.sunIntensity=(1.85*f.direct+.025)*lighting.cloudShadow;
      lighting.ambientIntensity=.12+.78*f.daylight+.28*f.twilight;
      if(w){
        const overcast=smooth(.18,.84,w.cloud),storm=Math.max(overcast*.93,w.rain*.93),fog=w.fog;
        const lightning=frame.reducedMotion?0:w.lightning;
        stormFog.setRGB(.085+.26*f.daylight,.10+.30*f.daylight,.15+.31*f.daylight);
        stormSky.setRGB(.040+.13*f.daylight,.05+.15*f.daylight,.095+.19*f.daylight);
        lighting.fogColor.lerp(stormFog,Math.max(storm,fog*.72));
        const mist=fog*(1-w.rain*.82);
        lighting.fogColor.r+=(.72*f.daylight+.12*(1-f.daylight)-lighting.fogColor.r)*mist;
        lighting.fogColor.g+=(.74*f.daylight+.14*(1-f.daylight)-lighting.fogColor.g)*mist;
        lighting.fogColor.b+=(.76*f.daylight+.20*(1-f.daylight)-lighting.fogColor.b)*mist;
        lighting.skyColor.lerp(stormSky,Math.max(storm,fog*.65));
        lighting.fogColor.r+=lightningTint.r*lightning;lighting.fogColor.g+=lightningTint.g*lightning;lighting.fogColor.b+=lightningTint.b*lightning;
        lighting.sunIntensity*=1-Math.max(storm*.96,fog*.85);
        lighting.ambientIntensity=lighting.ambientIntensity*(1-storm*.58)+lightning*.25;
      }
    },
    dispose(){
      if(disposed)return;disposed=true;
      group.remove(mesh);geometry.dispose();material.dispose();volume.dispose();weather.dispose();
    }
  };
}
