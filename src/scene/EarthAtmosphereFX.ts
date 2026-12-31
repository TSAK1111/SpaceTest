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
  viewYaw?:number; // local optical heading, clockwise from -Z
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
  moonDirection:THREE.Vector3; // stable local direction for current night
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
uniform vec3 uMoonDir;
uniform vec2 uObserver;
uniform float uObserverHeight;
uniform float uTime;
uniform float uCoverage;
uniform float uQuality;
uniform vec4 uWeatherFactors; // cloud, rain, fog, lightning
uniform vec2 uSnow; // airborne intensity, settled coverage
uniform vec3 uGroundFogTint; // exact CPU fog tint shared with terrain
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

// A separate local night-sky moon, unrelated to the orbital Moon entity.
// Fixed direction preserves recognizability across terrain travel.
// The direction is selected once on entry into night, then remains fixed.
float nightHash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float localStar(vec3 d,float scale,float threshold,float seed){
  vec3 p=d*scale;
  vec3 cell=floor(p);
  float h=nightHash(cell+seed);
  float pixelFootprint=length(fwidth(p));
  if(h<threshold)return 0.;
  vec3 offset=(vec3(nightHash(cell+seed+2.8),nightHash(cell+seed+7.9),nightHash(cell+seed+11.3))-.5)*.58;
  float radius=length(fract(p)-.5-offset);
  float aa=clamp(pixelFootprint*.28,.014,.16);
  float core=1.-smoothstep(.06,.12+aa,radius);
  float footprint=1.-smoothstep(.26,.64,pixelFootprint);
  return core*footprint*mix(.28,1.,pow((h-threshold)/(1.-threshold),1.4));
}
float moonCrater(vec2 p,vec2 c,float radius){
  float r=length(p-c)/radius;
  float bowl=1.-smoothstep(.35,.90,r);
  float rim=exp(-sq((r-.84)/.135));
  return -.17*bowl+.08*rim;
}
vec3 localNightCelestial(vec3 d,float night){
  vec3 moon=normalize(uMoonDir);
  float mu=clamp(dot(d,moon),-1.,1.);
  float theta=sqrt(max(0.,2.*(1.-mu)));
  // Moderately enlarged, elegant research-world moon. A fixed crater
  // pattern/near-full gibbous face is anchored in celestial directions.
  const float radius=.0215;
  float aa=max(.00045,fwidth(theta)*.72);
  float disc=1.-smoothstep(radius-aa,radius+aa,theta);
  float hideWeather=1.-smoothstep(.22,.87,uWeatherFactors.x);
  hideWeather*=1.-smoothstep(.12,.85,uWeatherFactors.z);
  hideWeather*=1.-smoothstep(.08,.74,uSnow.x);
  float starTrans=night*night*hideWeather*smoothstep(.045,.30,d.y);
  float stars=localStar(d,88.,.925,7.)*.85+localStar(d,146.,.955,13.)*.50;
  float bright=localStar(d,48.,.976,77.)*1.08;
  vec3 starColor=mix(vec3(.65,.78,1.),vec3(1.,.89,.78),nightHash(floor(d*88.)+8.));
  vec3 result=starColor*(stars+bright)*starTrans*.97*(1.-disc)*(1.-exp(-theta*theta*180.));
  if(disc>0.){
    vec3 right=normalize(cross(vec3(0.,1.,0.),moon));
    vec3 up=cross(moon,right);
    vec2 p=vec2(dot(d,right),dot(d,up))/radius;
    float z=sqrt(max(0.,1.-dot(p,p)));
    vec3 normal=vec3(p,z);
    float lit=smoothstep(-.07,.12,dot(normal,normalize(vec3(.35,.12,.94))));
    float maria=texture(uCloudVolume,fract(vec3(p*.33+.41,.42))).r;
    float dust=texture(uCloudVolume,fract(vec3(p*.80+.55,.69))).g;
    float albedo=.88-(1.-smoothstep(.34,.54,maria))*.28+(dust-.5)*.12;
    albedo+=moonCrater(p,vec2(-.35,.23),.19);
    albedo+=moonCrater(p,vec2(.39,-.34),.13);
    albedo+=moonCrater(p,vec2(.22,.42),.10);
    albedo+=moonCrater(p,vec2(-.16,-.52),.08);
    albedo+=moonCrater(p,vec2(.60,.07),.06);
    vec3 milk=vec3(1.15,1.12,.99)*clamp(albedo,.44,1.);
    result+=milk*(.10+.90*lit)*disc*night*hideWeather;
  }
  // Narrow lunar glow plus an extremely faint broad aerial halo; clouds
  // composited later cover both the stars and Moon naturally.
  result+=vec3(.36,.48,.78)*(exp(-theta*28.)*.10+exp(-theta*100.)*.19)*night*hideWeather;
  return result;
}

vec3 atmosphere(vec3 d,vec3 sun,float day,float dusk,float night){
  float y=max(0.,d.y);
  float mu=clamp(dot(d,sun),-1.,1.);
  // Watercolour atmosphere: pigment washes layered from the paper-white
  // horizon through pale celadon to a cooler mint canopy. Real solar
  // elevation still drives the wash, disk, and long twilight transition.
  float nearHorizon=exp(-y*7.4);
  float altitude=smoothstep(30.,230.,uObserverHeight);
  float wash=smoothstep(.012,.39,y);
  float warm=pow(max(0.,mu),2.2);
  vec3 cream=vec3(.94,.87,.78);
  vec3 mint=vec3(.39,.70,.79);
  vec3 lavender=vec3(.44,.64,.80);
  vec3 coral=vec3(.91,.34,.32);
  vec3 daylight=mix(cream,mint,wash);
  daylight=mix(daylight,lavender,smoothstep(.38,.98,y)*.31);
  daylight=mix(daylight,vec3(1.,.82,.65),warm*nearHorizon*.40);
  // Opposite the Sun, a soft rose/lavender fringe remains just above the
  // pale horizon. Most of the visible sky is cool, not one warm yellow wash.
  float roseFringe=exp(-sq((y-.065)/.072))*(.45+.55*pow(max(0.,-mu),1.6));
  daylight=mix(daylight,vec3(.86,.72,.79),roseFringe*.19);
  // A cooler thin layer gathers along the distant mountain silhouette at
  // altitude, while the warm illuminated layer above stays luminous.
  float valleyVeil=exp(-sq((d.y+.028)/.070));
  daylight=mix(daylight,vec3(.61,.75,.82),valleyVeil*(.20+.24*altitude)*(1.-warm*.42));

  vec3 upperDusk=vec3(.22,.33,.53);
  vec3 rose=vec3(.72,.31,.46);
  vec3 twi=mix(upperDusk,rose,nearHorizon);
  float radiantBand=exp(-sq((d.y-.115)/.18))*warm;
  twi=mix(twi,coral,radiantBand*.74);
  twi+=vec3(.18,.045,.045)*warm*nearHorizon;
  twi=mix(twi,vec3(.43,.36,.53),valleyVeil*.3*(1.-warm));
  // Purple dusk remains in the anti-solar sky, rather than applying a
  // screen-wide red filter.
  float anti=pow(max(0.,-mu),2.);
  twi=mix(twi,vec3(.56,.36,.60),exp(-sq((y-.22)/.15))*anti*.40);

  vec3 darkSky=mix(vec3(.014,.026,.079),vec3(.074,.109,.201),nearHorizon);
  // Faint broad navy-lavender upper-air veil for depth without imported
  // stars/nebulae or uniform screen-space noise.
  float blueVeil=texture(uWeather,fract(d.xz*.39+vec2(.35,d.y*.45))).r;
  darkSky+=vec3(.004,.008,.022)*smoothstep(.40,.7,blueVeil);
  float moonGlow=pow(max(0.,dot(d,normalize(uMoonDir))),16.);
  darkSky+=vec3(.017,.024,.064)*moonGlow;
  darkSky=mix(darkSky,vec3(.087,.077,.156),exp(-sq((y-.11)/.073))*.18);
  vec3 sky=mix(darkSky,twi,clamp(dusk*(1.-night*.27),0.,1.));
  sky=mix(sky,daylight,day);
  // The ink-on-paper solar disk retains its astronomical angular diameter.
  float theta=sqrt(max(0.,2.*(1.-mu)));
  float aa=max(.0006,fwidth(theta)*.68);
  float disk=1.-smoothstep(max(0.,.00465-aa),.00465+aa,theta);
  float limb=1.-.17*sq(clamp(theta/.00465,0.,1.));
  float sunVisible=smoothstep(-.013,.005,sun.y)*(1.-smoothstep(.25,.83,uWeatherFactors.x))*(1.-uWeatherFactors.z*.82);
  vec3 sunlight=mix(vec3(1.,.55,.48),vec3(1.,.96,.86),day);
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

// One bounded slab march: low/medium/high use 6/10/16 density steps.
// One directional lighting tap for low/medium, two for high.
vec4 marchClouds(vec3 d,vec3 sun,float day,float dusk,float night,vec3 sky) {
  if(d.y<.018) return vec4(0.);
  float t0=max(0.,(CLOUD_BOTTOM-uObserverHeight)/d.y);
  float t1=min(9500.,(CLOUD_TOP-uObserverHeight)/d.y);
  if(t1<=t0 || t0>9000.)return vec4(0.);
  float steps=uQuality>1.5?16.:(uQuality>.5?10.:6.);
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
  for(int i=0;i<16;i++){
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
    float lunarFacing=pow(max(0.,dot(d,normalize(uMoonDir))),8.);
    vec3 moonCloud=mix(vec3(.020,.028,.070),vec3(.16,.20,.32),lunarFacing*visibility*.72);
    lighting=mix(lighting,moonCloud,night*.93);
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
vec4 paintedCloudLayer(vec3 d,vec3 sun,float day,float dusk,float night,float altitude,float upper){
  float horizFade=smoothstep(.055,.26+upper*.10,d.y);
  vec2 p=(uObserver+d.xz/max(.13,d.y)*altitude+uCloudDrift*(.72+upper*.55))/4200.;
  vec3 projected=vec3(p.x*(.68-upper*.14)+upper*.37,.32+upper*.31,p.y*(.86+upper*.60));
  // High cloud sheet has a shallow angular projection: fewer stretched
  // stripes near the horizon and more coherent broad paint strokes.
  vec3 angular=d*vec3(1.32,2.7,1.32)+vec3((uObserver.x+uCloudDrift.x)/6500.,.44,(uObserver.y+uCloudDrift.y)/6500.);
  vec3 q=mix(projected,angular,.48+upper*.40);
  vec3 n=texture(uCloudVolume,fract(q)).rgb;
  vec3 m=texture(uCloudVolume,fract(q*1.62+vec3(.15,.4,.3))).rgb;
  // Two correlated billow scales produce scalloped edges and internal
  // velvety cavities rather than repeated circles or a single gray layer.
  float field=n.r*.82+m.r*.18+(m.b-.48)*.028;
  float threshold=.532+upper*.047-(clamp(uCoverage,.2,.85)-.46)*.31;
  float silhouette=smoothstep(threshold-.060,threshold+.060,field);
  // Broad regional openings between cloud families. This prevents a
  // repeating carpet of little silhouettes all the way to the horizon.
  float regional=texture(uWeather,fract(p*.28+vec2(.08+upper*.3,.24))).r;
  silhouette*=mix(.12,1.,smoothstep(.40,.63,regional));
  float edge=smoothstep(threshold-.04,threshold+.015,field)*(1.-smoothstep(threshold+.03,threshold+.10,field));
  float crest=texture(uCloudVolume,fract(q+vec3(sun.x*.050,.035,sun.z*.075))).r;
  float illumination=smoothstep(-.045,.047,field-crest);
  float body=smoothstep(threshold-.01,threshold+.14,field);
  vec3 shadow=mix(vec3(.57,.32,.48),vec3(.64,.70,.82),day);
  vec3 highlight=mix(vec3(.99,.60,.54),vec3(1.00,.96,.88),day);
  vec3 cloud=mix(shadow,highlight,illumination*.59+.24+body*.13);
  cloud=mix(cloud,shadow,edge*.16);
  float lunarFacing=pow(max(0.,dot(d,normalize(uMoonDir))),5.);
  vec3 moonShade=mix(vec3(.024,.039,.092),vec3(.14,.19,.30),lunarFacing*illumination*.68);
  cloud=mix(cloud,moonShade,night*.97);
  float alpha=silhouette*horizFade*(.78-upper*.32)*(.55+.45*day+.10*dusk)*(1.-night*.20);
  return vec4(cloud,alpha);
}

// Two broad cloud bank families provide stronger silhouette and a sense of
// stacked depth. They are direction-anchored and lightly advected with wind;
// smooth lobe union avoids a noisy "wallpaper" of repeated little blobs.
float cloudLobe(vec3 d,vec3 center,vec2 radius){
  center=normalize(center);
  if(dot(d,center)<.70)return 0.;
  vec3 right=normalize(cross(vec3(0.,1.,0.),center));
  vec3 up=cross(center,right);
  vec2 p=vec2(dot(d,right),dot(d,up))/radius;
  float ellipse=dot(p,p);
  return 1.-smoothstep(.69,1.15,ellipse);
}
vec4 sculptedBanks(vec3 d,vec3 sun,float day,float dusk,float night){
  float shift=sin(uCloudDrift.x*.00042)*.025;
  vec3 textureField=texture(uCloudVolume,fract(d*vec3(3.7,6.2,3.7)+vec3(.17,.28,.39))).rgb;
  vec3 warped=normalize(d+(textureField-.5)*vec3(.075,.052,.075));
  vec3 a=vec3(.79+shift,.29,-.56),b=vec3(-.61,.33,.72+shift);
  float bankA=max(cloudLobe(warped,a,vec2(.24,.072)),cloudLobe(warped,a+vec3(.035,.054,.07),vec2(.18,.075)));
  bankA=max(bankA,cloudLobe(warped,a+vec3(-.08,.033,-.10),vec2(.10,.075)));
  float bankB=max(cloudLobe(warped,b,vec2(.29,.09)),cloudLobe(warped,b+vec3(.10,.07,.09),vec2(.19,.12)));
  float body=max(bankA,bankB);
  float pigment=textureField.r;
  float contour=smoothstep(.05,.72,body+(pigment-.5)*.23);
  float edge=smoothstep(.10,.42,body)*(1.-smoothstep(.48,.85,body));
  float sunSide=.5+.5*dot(d,sun);
  vec3 shadow=mix(vec3(.64,.32,.48),vec3(.68,.73,.84),day);
  vec3 light=mix(vec3(.98,.51,.45),vec3(.99,.95,.87),day);
  vec3 color=mix(shadow,light,clamp(.22+.49*sunSide+pigment*.26-edge*.16,0.,1.));
  float moonSide=pow(max(0.,dot(d,normalize(uMoonDir))),8.);
  color=mix(color,mix(vec3(.022,.035,.080),vec3(.12,.17,.29),moonSide),night);
  float opacity=contour*body*(.20+.24*day+.12*dusk)*(1.-night*.32)*(.65+.55*pigment);
  return vec4(color,opacity);
}

vec4 paintedClouds(vec3 d,vec3 sun,float day,float dusk,float night){
  if(d.y<.025)return vec4(0.);
  vec4 highCloud=paintedCloudLayer(d,sun,day,dusk,night,2900.,1.);
  vec4 lowCloud=paintedCloudLayer(d,sun,day,dusk,night,1250.,0.);
  float alpha=lowCloud.a+highCloud.a*(1.-lowCloud.a);
  vec3 rgb=lowCloud.rgb*lowCloud.a+highCloud.rgb*highCloud.a*(1.-lowCloud.a);
  return vec4(rgb/max(alpha,.0001),alpha);
}

void main(){
  vec3 d=normalize(vDirection);
  if(d.y<-.22) discard;
  vec3 sun=normalize(uSunDir);
  float day=smoothstep(-.06,.23,sun.y);
  float dusk=exp(-sq((sun.y-.015)/.15));
  float night=1.-smoothstep(-.20,.02,sun.y);
  vec3 sky=atmosphere(d,sun,day,dusk,night);
  if(night>.002)sky+=localNightCelestial(d,night);
  // At noon stars/oversized distant planets disappear behind opaque air.
  // At astronomical night the original real-space sky is visible again.
  float horizon=exp(-max(0.,d.y)*6.);
  // The local night veil suppresses oversized orbital planets and creates
  // a dedicated terrestrial celestial view rather than showing raw space.
  float airAlpha=mix(.90+.10*horizon,1.,clamp(day+dusk*.80+night*1.05,0.,1.));
  float thinCloud=cirrus(d,day,dusk)*(1.-night*.88);
  vec3 cirrusColor=mix(vec3(.60,.37,.52),vec3(.97,.94,.89),day);
  sky=mix(sky,cirrusColor,thinCloud);
  // Directional, seam-free dry-brush washes on the sky, not a floating
  // screen-space texture. Stretched samples evoke pigment advancing through
  // damp paper. The independent fine sample gives subtle granulation.
  vec3 paperCoord=d*vec3(1.7,10.,1.7);
  float brush=texture(uCloudVolume,fract(paperCoord*.17+vec3(.28,.1,.39))).r;
  float grain=texture(uCloudVolume,fract(paperCoord*.89+vec3(.7,.3,.2))).g;
  float inkBleed=smoothstep(.45,.67,brush)*(1.-smoothstep(.52,.81,brush));
  float pigment=(brush-.48)*.026+(grain-.5)*.017;
  float pigmentLight=clamp(day+dusk*.75,0.,1.);
  sky*=1.+pigment*pigmentLight;
  sky=mix(sky,mix(vec3(.46,.31,.53),vec3(.70,.72,.75),day),inkBleed*pigmentLight*.045);
  // Distant layered wisps: highland fog appears in elongated translucent
  // strokes, counterbalanced by a separate higher cream-colored cloud wash.
  float mistWave=texture(uWeather,fract(vec2(d.x+d.z*.73,d.y*2.4)*vec2(.7,2.9)+vec2(uTime*.0018,.24))).r;
  float upperVeil=smoothstep(.43,.65,mistWave)*exp(-sq((d.y-.22)/.11));
  sky=mix(sky,mix(vec3(.74,.35,.47),vec3(.98,.95,.87),day),upperVeil*pigmentLight*.11);

  // Deep slate-lavender rain clouds with a separate low layered ceiling.
  // The fog layer follows the actual horizon and blends smoothly into the
  // same palette used by terrain, rather than a camera-space gray film.
  float overcast=smoothstep(.18,.84,uWeatherFactors.x);
  float storm=uWeatherFactors.y;
  float fog=uWeatherFactors.z;
  float snowfall=clamp(uSnow.x,0.,1.);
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
  // Snow produces an optically thick, ice-crystal ceiling, not the dark
  // teal of thunder. Softly lit billows, blue-lavender upper haze and
  // pale silver near the horizon let visible flakes retain contrast.
  vec3 winterTop=mix(vec3(.048,.067,.12),vec3(.43,.52,.65),day);
  vec3 winterHorizon=mix(vec3(.12,.14,.21),vec3(.72,.78,.83),day);
  vec3 winterSky=mix(winterTop,winterHorizon,lowHaze);
  winterSky*=mix(.84,1.055,layers);
  float snowVeil=snowfall*(.90+.10*lowHaze);
  sky=mix(sky,winterSky,snowVeil);

  vec3 fogSky=mix(vec3(.12,.14,.20),vec3(.72,.74,.76),day);
  sky=mix(sky,fogSky,fog*(.46+.53*lowHaze)*(1.-storm*.48)*(1.-snowfall*.55));
  airAlpha=mix(airAlpha,.995,max(overcast*.94,fog*.89));
  vec4 washCloud=paintedClouds(d,sun,day,dusk,night);
  sky=mix(sky,washCloud.rgb,washCloud.a*(1.-overcast*.76)*(1.-fog*.8)*(1.-snowfall*.8));
  if(overcast<.90&&fog<.82&&snowfall<.40&&d.y>.06){
    vec4 bank=sculptedBanks(d,sun,day,dusk,night);
    sky=mix(sky,bank.rgb,bank.a*(1.-overcast*.88)*(1.-fog*.95));
  }
  vec4 cloud=marchClouds(d,sun,day,dusk,night,sky);
  cloud*=.16*(1.-overcast*.72)*(1.-fog*.70)*(1.-snowfall*.82); // soft translucent volume backs the matte painted silhouettes
  // Front-to-back premultiplied cloud radiance over the atmosphere. Convert
  // back to straight-alpha for Three's NormalBlending exactly once.
  // Wet-edge pigment deposit: subtle violet rim where the body of a
  // cloud begins, rather than hard cartoon outlines or a dark halo.
  float edge=smoothstep(.03,.15,cloud.a)*(1.-smoothstep(.24,.50,cloud.a));
  cloud.rgb=mix(cloud.rgb,vec3(.48,.42,.60)*cloud.a,edge*.20*pigmentLight);
  float alpha=cloud.a+(1.-cloud.a)*airAlpha;
  vec3 premult=cloud.rgb+sky*airAlpha*(1.-cloud.a);
  float horizonMask=smoothstep(-.22,-.015,d.y);
  // In very dense fog the air and distant terrain must meet at the same
  // radiance: otherwise mountain outlines survive as flat gray cutouts.
  // The upper sky retains depth above the mist, and clear/rain/night modes
  // remain unchanged unless actual heavy fog is present.
  float denseHaze=max(smoothstep(.57,.89,fog),snowfall*.62)*(1.-smoothstep(.36,.66,d.y));
  vec3 radiance=mix(premult/max(.0001,alpha),uGroundFogTint,denseHaze);
  float opacity=mix(alpha*horizonMask,smoothstep(-.22,-.11,d.y),denseHaze);
  gl_FragColor=vec4(radiance,opacity);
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
      uMoonDir:{value:new THREE.Vector3(-.489,.367,-.815).normalize()},
      uObserver:{value:new THREE.Vector2()},
      uObserverHeight:{value:12},
      uTime:{value:0},
      uCoverage:{value:coverage},
      uQuality:{value:qualityNumber(baseQuality)},
      uWeatherFactors:{value:new THREE.Vector4()},uSnow:{value:new THREE.Vector2()},uGroundFogTint:{value:new THREE.Color(.54,.72,.78)},uCloudDrift:{value:new THREE.Vector2()},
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
  let time=0, lastInputTime=0, disposed=false,cloudX=0,cloudZ=0,moonLocked=false;
  const moonDirection=material.uniforms.uMoonDir.value as THREE.Vector3;
  const dayFog=new THREE.Color(.54,.72,.78), duskFog=new THREE.Color(.56,.39,.48), nightFog=new THREE.Color(.052,.064,.12);
  const daySky=new THREE.Color(.43,.69,.80), duskSky=new THREE.Color(.51,.33,.51), nightSky=new THREE.Color(.046,.065,.135);
  const dayGround=new THREE.Color(.29,.33,.28), duskGround=new THREE.Color(.25,.17,.23), nightGround=new THREE.Color(.038,.047,.070);
  const stormFog=new THREE.Color(),stormSky=new THREE.Color(),lightningTint=new THREE.Color(.17,.20,.28);
  return {
    mesh,lighting,moonDirection,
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
      // Eye-centred dome: no displacement of the moon due to the walker's
      // altitude above the planet rig. Direction is locked for a whole night.
      mesh.position.y=u.uObserverHeight.value;
      if(u.uSunDir.value.y>0.12)moonLocked=false;
      if(!moonLocked&&u.uSunDir.value.y<-.10){
        const yaw=frame.viewYaw;
        if(typeof yaw==='number'&&Number.isFinite(yaw)){
          const elevation=.205, heading=yaw+.105, horizontal=Math.cos(elevation);
          moonDirection.set(Math.sin(heading)*horizontal,Math.sin(elevation),-Math.cos(heading)*horizontal);
        }
        moonLocked=true;
      }
      u.uTime.value=time;
      u.uCloudDrift.value.set(cloudX,cloudZ);
      u.uWeatherFactors.value.set(w?.cloud??0,w?.rain??0,w?.fog??0,frame.reducedMotion?0:w?.lightning??0);
      u.uSnow.value.set(w?.snow??0,w?.snowCover??0);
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
        clamp(Math.exp(-.065*Math.max(0,mass-1))*1.04),
        clamp(Math.exp(-.105*Math.max(0,mass-1))*.98)
      );
      lighting.cloudShadow=earthCloudShadowAt(frame.walkX,frame.walkZ,time,coverage);
      lighting.sunIntensity=(1.85*f.direct+.025)*lighting.cloudShadow;
      lighting.ambientIntensity=.18+.72*f.daylight+.28*f.twilight;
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
        const snow=w.snow,cover=w.snowCover;
        if(snow>.001||cover>.001){
          // Ice scatters a cool, pale ambient light and settled snow bounces
          // that light softly into undersides. No falsely bright direct sun.
          stormFog.setRGB(.12+.61*f.daylight,.15+.63*f.daylight,.23+.60*f.daylight);
          stormSky.setRGB(.06+.37*f.daylight,.085+.43*f.daylight,.155+.49*f.daylight);
          lighting.fogColor.lerp(stormFog,snow*.90);
          lighting.skyColor.lerp(stormSky,snow*.80);
          stormSky.setRGB(.055+.48*f.daylight,.067+.52*f.daylight,.09+.56*f.daylight);
          lighting.groundColor.lerp(stormSky,cover*.75);
          lighting.ambientIntensity+=snow*(.08+.27*f.daylight)+cover*.10*f.daylight;
          lighting.sunIntensity*=1-snow*.42;
        }
      }
      u.uGroundFogTint.value.copy(lighting.fogColor);
    },
    dispose(){
      if(disposed)return;disposed=true;
      group.remove(mesh);geometry.dispose();material.dispose();volume.dispose();weather.dispose();
    }
  };
}
