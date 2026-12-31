/**
 * Cinematic-only HDR view transform and optical point spread approximation.
 * UnrealBloomPass remains the primary five-scale bloom; these selective lens
 * taps add a compact warm halation rim and faint diffraction around hot light,
 * without blurring the actual rendered scene or adding a depth-of-field fake.
 */
import type { GraphicsQuality } from '../utils/renderQuality';

export interface CinematicLensProfile {
  lensQuality: 0 | 1 | 2;
  bloomScale: number;
}
const profiles: Readonly<Record<GraphicsQuality,CinematicLensProfile>> = Object.freeze({
  LOW: Object.freeze({lensQuality:0,bloomScale:.70}),
  MEDIUM:Object.freeze({lensQuality:1,bloomScale:.78}),
  HIGH:Object.freeze({lensQuality:2,bloomScale:.84}),
  ULTRA:Object.freeze({lensQuality:2,bloomScale:.88})
});
const softwareProfile:CinematicLensProfile=Object.freeze({lensQuality:0,bloomScale:.70});

/** No per-frame allocations; values augment, rather than overwrite, user bloom. */
export function cinematicLensProfile(quality:GraphicsQuality,software=false):CinematicLensProfile {
  return software?softwareProfile:(profiles[quality]??profiles.HIGH);
}

/** CPU mirror of cinema peak mapping used for monotonicity/range tests. */
export function cinematicPeakToDisplay(radiance:number):number {
  const x=Math.max(0,(Number.isFinite(radiance)?radiance:0)-.0012)*.88;
  const toe=x*(.68+.32*(1-Math.exp(-x*40)));
  const shoulder=toe<=.43?toe:.43+.57*(1-Math.exp(-(toe-.43)/.57));
  const y=Math.max(0,Math.min(1,shoulder));
  const srgb=y<=.0031308?12.92*y:1.055*Math.pow(y,1/2.4)-.055;
  // A restrained display transform intentionally keeps the minute black
  // levels and pinpoints recognizable in this already contrast-tuned engine.
  return Math.max(0,Math.min(1,y*.25+srgb*.75));
}

/** GLSL receives the existing grading shader's sampler and uniforms. */
export const CINEMATIC_LENS_GLSL=`
const vec3 CINEMA_LUMA=vec3(.2126,.7152,.0722);
float cinemaLuma(vec3 c){return dot(c,CINEMA_LUMA);}

// View-space transfer: toe preserves dark structure, exponential shoulder
// steadily compresses several stops of highlights, rather than hard clipping.
float cinemaPeakToDisplay(float p) {
  float x=max(0.,p-.0012)*.88;
  float toe=x*(.68+.32*(1.-exp(-x*40.)));
  float shoulder=toe<=.43?toe:.43+.57*(1.-exp(-(toe-.43)/.57));
  float y=clamp(shoulder,0.,1.);
  float srgb=y<=.0031308?12.92*y:1.055*pow(y,1./2.4)-.055;
  return clamp(mix(y,srgb,.75),0.,1.);
}

vec3 cinemaOpticalSample(vec2 uv){
  return max(vec3(0.),texture2D(tDiffuse,clamp(uv,0.,1.)).rgb);
}

// Threshold in scene-linear HDR luminance; reject base midtones and cap
// optical energy so severe star/bloom output cannot paint whole frames white.
vec3 cinemaHighlight(vec2 uv,float threshold){
  vec3 c=cinemaOpticalSample(uv);
  float energy=cinemaLuma(c);
  float knee=.16;
  float above=max(0.,energy-threshold);
  float gated=smoothstep(threshold-knee,threshold+knee,energy);
  return min(c*gated*min(1.,above/max(.001,energy)),vec3(2.2));
}

vec3 cinemaLensInput(vec2 uv,vec2 texel,vec2 centered){
  vec3 c=cinemaOpticalSample(uv);
  // Subpixel residual lateral colour from the lens is limited to <0.7
  // physical pixel, even when music-reactive chroma is pushed by the user.
  if(uChroma>.00018 && uReducedMotion<.5 && uLensQuality>.5){
    vec2 px=centered/texel;
    float r=length(centered);
    vec2 shift=normalize(px+vec2(.0001))*min(.72,uChroma*max(uResolution.x,uResolution.y)*r*.72)*texel;
    c.r=cinemaOpticalSample(uv+shift).r;
    c.b=cinemaOpticalSample(uv-shift).b;
  }
  return c;
}

vec3 cinemaLensPSF(vec2 uv,vec2 texel,float localLuminance) {
  if(uGlowBoost<=.001)return vec3(0.);
  float gain=min(.65,max(0.,uGlowBoost));
  // Scale by screen height to keep diffraction widths proportionate when the
  // renderer dynamically reduces its pixel ratio.
  float radius=clamp(uResolution.y/720.,.55,2.25);
  vec2 x=vec2(texel.x*radius,0.);
  vec2 y=vec2(0.,texel.y*radius);
  vec3 nearX=cinemaHighlight(uv-x*5.,.82)+cinemaHighlight(uv+x*5.,.82);
  // Low/mobile: only the compact selective horizontal optical shoulder.
  vec3 diffraction=nearX*.055;
  vec3 halation=vec3(0.);
  if(uLensQuality>.5){
    vec3 nearY=cinemaHighlight(uv-y*4.,.90)+cinemaHighlight(uv+y*4.,.90);
    vec3 midX=cinemaHighlight(uv-x*14.,1.02)+cinemaHighlight(uv+x*14.,1.02);
    diffraction+=midX*.035;
    // Warm film halation remains a slim rim; isotropic large-scale soft bloom
    // has already been rendered by UnrealBloomPass.
    float warm=cinemaLuma(nearX+nearY)*.055;
    halation=vec3(1.,.38,.13)*warm;
    if(uLensQuality>1.5){
      vec3 farX=cinemaHighlight(uv-x*30.,1.20)+cinemaHighlight(uv+x*30.,1.20);
      vec3 diag=cinemaHighlight(uv-(x+y)*9.,1.12)+cinemaHighlight(uv+(x+y)*9.,1.12)
               +cinemaHighlight(uv-(x-y)*9.,1.12)+cinemaHighlight(uv+(x-y)*9.,1.12);
      diffraction+=farX*.019+diag*.012;
      halation+=vec3(1.,.34,.12)*cinemaLuma(diag)*.018;
    }
  }
  // Blend into the continuous halo already produced by the bloom mip chain.
  // In an otherwise black area, isolated displaced samples must not create
  // a row of visible duplicate star/sun disks.
  float haloSupport=mix(.045,1.,smoothstep(.006,.075,localLuminance));
  return min((diffraction*vec3(.84,.93,1.03)+halation)*gain*haloSupport,vec3(.22));
}

float cinemaLocalDetail(vec2 uv,vec2 texel,float center,float peak){
  // Microcontrast is deliberately gated away from tiny stars and clipped
  // solar cores. The original image stays sharp; no defocus convolution.
  if(uLensQuality<.5)return 0.;
  float mask=smoothstep(.035,.15,center)*(1.-smoothstep(.78,1.8,peak));
  if(mask<.01)return 0.;
  vec2 x=vec2(texel.x,0.)*1.5;
  vec2 y=vec2(0.,texel.y)*1.5;
  float neighbor=(cinemaLuma(cinemaOpticalSample(uv+x))+cinemaLuma(cinemaOpticalSample(uv-x))
                 +cinemaLuma(cinemaOpticalSample(uv+y))+cinemaLuma(cinemaOpticalSample(uv-y)))*.25;
  float d=(center-neighbor)*(uLensQuality>1.5?.16:.10);
  return clamp(d,-.018,.018)*mask;
}

vec3 renderCinemaGrade(vec2 uv){
  vec2 texel=1./max(uResolution,vec2(1.));
  vec2 centered=uv-.5;
  vec3 raw=cinemaLensInput(uv,texel,centered);
  float center=cinemaLuma(raw);
  float peak=max(raw.r,max(raw.g,raw.b));
  float detail=cinemaLocalDetail(uv,texel,center,peak);
  raw*=max(.0,1.+detail/max(center,.02));
  raw+=cinemaLensPSF(uv,texel,center);
  raw=max(vec3(0.),raw*max(.0,uExposure)+uBrightness);
  peak=max(raw.r,max(raw.g,raw.b));
  float luminance=cinemaLuma(raw);
  float mappedPeak=cinemaPeakToDisplay(peak);

  // Preserve hue in saturated planetary silhouettes and nebular highlights;
  // only truly overexposed highlights approach white like a film emulsion.
  vec3 chromaticity=raw/max(peak,.00001);
  float highlightDesat=smoothstep(1.35,6.5,peak)*.26*smoothstep(.26,.72,luminance/max(peak,.00001));
  chromaticity=mix(chromaticity,vec3(1.),highlightDesat);
  vec3 c=chromaticity*mappedPeak;

  float y=cinemaLuma(c);
  float contrast=clamp(uContrast,.35,2.2);
  float mappedY=clamp(y+(contrast-1.)*3.15*y*(1.-y)*(y-.48),0.,1.);
  c*=mappedY/max(y,.00001);
  y=mappedY;

  // Measured-looking cool shadow/warm shoulder balance, with a neutral middle.
  vec3 shadowTint=vec3(.962,.993,1.035);
  vec3 brightTint=vec3(1.023,1.006,.972);
  float shadowMask=(1.-smoothstep(.065,.37,y))*smoothstep(.002,.055,y);
  float highlightMask=smoothstep(.49,.88,y);
  c*=mix(vec3(1.),shadowTint,shadowMask);
  c*=mix(vec3(1.),brightTint,highlightMask);

  y=cinemaLuma(c);
  float saturation=clamp(uSaturation,0.,2.2)*(1.-smoothstep(.65,1.,y)*.12);
  c=mix(vec3(y),c,saturation);
  c=mix(c,c*uFilterColor,clamp(uFilterStrength,0.,1.));

  // Gamut compression keeps a hue's RGB ratios instead of clipping one
  // saturated channel independently.
  c=max(c,vec3(0.));
  float cPeak=max(c.r,max(c.g,c.b));
  if(cPeak>1.)c/=cPeak;

  float aspect=clamp(uResolution.x/max(1.,uResolution.y),.5,3.5);
  float radial=length(centered*vec2(sqrt(aspect/1.78),1.));
  float vig=1.-smoothstep(.25,.79,radial*max(0.,uVignette))*.21;
  c*=max(.72,vig);

  // A very small stable grain/dither only in exposed midtones; black remains
  // black, and users preferring reduced motion get a static grain pattern.
  float seed=uReducedMotion>.5?0.:floor(uTime*12.)*.75487766;
  float grain=fract(52.9829189*fract(dot(floor(uv*uResolution)+seed,vec2(.06711056,.00583715))))-.5;
  float grainMask=smoothstep(.025,.23,y)*(1.-smoothstep(.72,.98,y));
  c+=grain*grainMask*(uLensQuality>.5?.0045:.0022);

  // Existing authored impact flash is applied last and remains under the
  // director's control. This is not a new strobing effect.
  c=mix(c,uFlashColor,clamp(uFlashIntensity,0.,1.));
  return clamp(c,0.,1.);
}
`;
