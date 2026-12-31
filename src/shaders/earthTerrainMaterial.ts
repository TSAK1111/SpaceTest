/**
 * Terrain pigment and material relief expressed in metres. The far layer is
 * filtered analytically to avoid shimmering on mobile, and complex detail
 * only exists inside a small near-camera footprint. The original vColor and
 * biome weights remain authoritative, so no hard material boundaries.
 */
export const EARTH_TERRAIN_DETAIL_GLSL = /* glsl */ `
// Physically scaled, seamless procedural albedo/height and normal/roughness
// maps. Explicit derivatives make mip selection stable even in per-biome branches.
#ifdef EARTH_TEXTURES
uniform sampler2D uPavingColor; uniform sampler2D uPavingNR;
uniform sampler2D uMeadowColor; uniform sampler2D uMeadowNR;
uniform sampler2D uForestColor; uniform sampler2D uForestNR;
uniform sampler2D uGraniteColor; uniform sampler2D uGraniteNR;
uniform sampler2D uEarthColor; uniform sampler2D uEarthNR;
#endif
struct EarthGroundDetail {
  vec3 albedo;
  vec3 normal;
  float roughness;
  float wetFilm;
  float snowMask;
  float rainRipple;
};

EarthGroundDetail earthGroundDetail(vec2 uv, vec3 base, vec3 normal, vec4 biome,
                                    float footprint, float quality, vec4 surface, float wetness, float snowCover,
                                    float rainIntensity, float time) {
  EarthGroundDetail d;
  float trail = clamp(biome.w, 0., 1.);
  float rock = clamp(biome.y, 0., 1.) * (1.-trail);
  float grass = clamp(biome.x, 0., 1.) * (1.-trail) * (1.-rock*.7);
  float forestSoil = (1.-grass)*(1.-rock)*(1.-trail);
  float road = clamp(surface.x,0.,1.);
  float shoulder = clamp(surface.y,0.,1.);
  float forest = clamp(surface.z,0.,1.);
  float moss = clamp(surface.w,0.,1.);
  // Broad, directional washes break up the single green tone at mid-distance.
  // A rotated world-space coordinate keeps strokes coherent with the hillside.
  vec2 rot = mat2(.894,-.447,.447,.894)*uv;
  float wash = noise(rot*vec2(.062,.105)+vec2(13.,-11.));
  float mottling = noise(rot*vec2(.16,.27)+vec2(-31.,8.));
  float pigment = (wash-.5)*.125+(mottling-.5)*.068;
  vec3 albedo = base*(1.+pigment);
  albedo += grass*vec3(.045,.045,-.017)*(wash-.5);
  albedo=mix(albedo,albedo*vec3(.86,.93,.86)+vec3(.016,.022,.008),grass*.72);
  albedo += forestSoil*vec3(.018,.014,.006)*(mottling-.5);
  // Crag surfaces carry irregular mineral bands, not uniformly smooth triangles.
  float stratum = noise(vec2(rot.x*.23+normal.x*1.7,rot.y*.41+normal.z*.8));
  float seam = 1.-smoothstep(.025,.16,abs(stratum-.51));
  albedo = mix(albedo,albedo*vec3(.89,.91,.94)+vec3(.010,.012,.015),rock*seam*.24);
  // Tile repeats are expressed in meters; the texture's height gives worn
  // stone edges, gravel pits and coarse leaf litter real reading at foot level.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec4 materialColor=vec4(base,.6),materialNR=vec4(.5,.5,1.,.8);
  #ifdef EARTH_TEXTURES
  vec2 rotDx=dFdx(rot),rotDy=dFdy(rot);
  vec2 materialUV;
  float repeatScale;
  if(road>.30){
    repeatScale=.42; materialUV=uv*repeatScale;
    materialColor=textureGrad(uPavingColor,materialUV,dx*repeatScale,dy*repeatScale);
    materialNR=textureGrad(uPavingNR,materialUV,dx*repeatScale,dy*repeatScale);
  }else if(trail>.38||shoulder>.30){
    repeatScale=.60;materialUV=uv*repeatScale;
    materialColor=textureGrad(uEarthColor,materialUV,dx*repeatScale,dy*repeatScale);
    materialNR=textureGrad(uEarthNR,materialUV,dx*repeatScale,dy*repeatScale);
  }else if(rock>.40){
    repeatScale=.47;materialUV=rot*repeatScale;
    materialColor=textureGrad(uGraniteColor,materialUV,rotDx*repeatScale,rotDy*repeatScale);
    materialNR=textureGrad(uGraniteNR,materialUV,rotDx*repeatScale,rotDy*repeatScale);
  }else if(forest>.40||moss>.55){
    repeatScale=.65;materialUV=rot*repeatScale;
    materialColor=textureGrad(uForestColor,materialUV,rotDx*repeatScale,rotDy*repeatScale);
    materialNR=textureGrad(uForestNR,materialUV,rotDx*repeatScale,rotDy*repeatScale);
  }else{
    repeatScale=.68;materialUV=rot*repeatScale;
    materialColor=textureGrad(uMeadowColor,materialUV,rotDx*repeatScale,rotDy*repeatScale);
    materialNR=textureGrad(uMeadowNR,materialUV,rotDx*repeatScale,rotDy*repeatScale);
  }
  // sRGB texture RGB is decoded to linear by WebGL. The legacy painted terrain
  // uses display-referred pigment numerics so match that scale before mixing.
  vec3 tex=pow(max(materialColor.rgb,vec3(.001)),vec3(.4545));
  float texLum=dot(tex,vec3(.2126,.7152,.0722));
  float texContrast=clamp(.72+texLum*.62,.69,1.14);
  // Terrain beyond the near/middle distance uses continuous macro pigment.
  // Even mip-filtered material transitions can shimmer on thin far ridges;
  // fading their contribution avoids moire and preserves mountain silhouettes.
  float textureDistance=1.-smoothstep(.17,1.15,footprint);
  float terrainTextureMix=mix(.21,.43,max(max(forest,rock),trail))*textureDistance;
  if(road>.30){
    float roadBlend=smoothstep(.30,.84,road);
    albedo*=mix(1.,texContrast,roadBlend*textureDistance);
    // Distinct slate setts with physically scaled relief. Moss and warm
    // weather vary subtly across the road, not as a repeated color grid.
    vec3 paved=tex*(.81+.21*wash+.09*(mottling-.5));
    albedo=mix(albedo,paved,roadBlend*.96*mix(.40,1.,textureDistance));
  }else{
    albedo*=mix(1.,texContrast,textureDistance);
    albedo=mix(albedo,tex,terrainTextureMix);
  }
  #endif
  float nearWeight = (1.-smoothstep(.035,.27,footprint))*mix(.65,1.,quality);
  vec3 tangentN=normalize(materialNR.xyz*2.-1.);
  vec2 nudge=vec2(tangentN.x,tangentN.y)*(road>.30?.49:.28)*nearWeight;
  vec3 relN = normalize(normal+vec3(nudge.x,0.,nudge.y));

  if (nearWeight>.025) {
    float s = mix(6.5,11.,quality);
    vec2 p = rot*s;
    // Slight anisotropy in grass strokes; smooth soil underneath the canopy.
    float fine = noise(p*vec2(.72,2.2)+vec2(2.,-12.));
    float a = noise(p+vec2(.33,0.));
    float b = noise(p+vec2(0.,.33));
    float central = noise(p);
    float grit = central-.5;
    vec2 relief = vec2(a-central,b-central);
    vec2 grad = mat2(.894,.447,-.447,.894)*relief;
    relN = normalize(relN+vec3(-grad.x,0.,-grad.y)*nearWeight*(.19+.20*rock+.13*trail));
    float bladePigment=(fine-.5)*.105;
    float dust=grit*.075;
    albedo*=1.+nearWeight*(bladePigment*grass+dust*(trail+rock*.8+forestSoil*.65));
    albedo+=nearWeight*grass*max(0.,fine-.62)*vec3(.043,.053,.018);
    // Sparse fine grains give the trail a tangible underfoot scale. They fade
    // before reaching subpixel size to avoid sparkling as the player moves.
    float pebbles=noise(uv*mix(11.,17.,quality)+49.);
    float speck=(1.-smoothstep(.08,.18,pebbles))*nearWeight;
    albedo=mix(albedo,albedo*vec3(.72,.77,.80)+vec3(.018,.017,.015),speck*(.36*trail+.26*rock));
  }
  // Water collects on compacted, relatively level material, never on steep rock.
  float level=smoothstep(.66,.94,normal.y);
  // Rain soaks the diffuse surface first; a second persistent film appears
  // in coherent depressions and packed road material, ebbing as soil dries.
  float depression=noise(rot*.45+7.)*.72+noise(rot*.17-14.)*.28;
  float puddleMask=smoothstep(.32,.64,depression)*level*(trail*.96+forestSoil*.47+grass*.08);
  puddleMask=max(puddleMask,road*(1.-materialColor.a)*level*.54);
  d.wetFilm=smoothstep(.12,.94,wetness)*puddleMask;
  d.roughness=clamp(mix(.84-.19*rock-.22*trail,materialNR.a,.55)-.54*d.wetFilm-.12*wetness,.16,.96);
  // Deposition is thicker on gentle meadow slopes. Packed road tracks and
  // steep crags retain exposed browns; the edges whiten gradually.
  float drift=noise(rot*.10+vec2(18.,-4.))*.75+noise(rot*.43-8.)*.25;
  float support=smoothstep(.35,.91,normal.y);
  float accumulation=clamp(snowCover*(.66+.55*support+.32*drift)*(1.-trail*.34),0.,1.);
  float snowMask=smoothstep(.07,.58,accumulation-(1.-drift)*.12);
  d.snowMask=max(snowMask,biome.z*.22);
  // Subtle blue-grey snow shadows tie to atmospheric ice without going flat white.
  vec3 snowPigment=mix(vec3(.66,.75,.81),vec3(.93,.95,.96),.50+.30*wash);
  albedo=mix(albedo,snowPigment,d.snowMask);
  d.wetFilm*=1.-snowMask*.88;
  d.roughness=mix(d.roughness,.77,snowMask);
  d.rainRipple=0.;
  // Anti-aliased expanding raindrop rings fixed to world grid, only evaluated
  // on wet surfaces near the camera. Different phases avoid a uniform wave.
  if(d.wetFilm>.035&&rainIntensity>.025&&nearWeight>.025){
    vec2 ripUV=uv*2.7;
    vec2 cell=floor(ripUV);
    float seed=hash(cell);
    vec2 center=vec2(.18+.64*hash(cell+vec2(9.1,2.4)),.18+.64*hash(cell+vec2(4.9,16.2)));
    float age=fract(time*(.87+.56*seed)+seed);
    float r=length(fract(ripUV)-center);
    float radius=.024+age*.43;
    float ring=1.-smoothstep(.010,.045+footprint*.85,abs(r-radius));
    d.rainRipple=ring*(1.-age)*rainIntensity*nearWeight*d.wetFilm;
  }
  d.albedo=clamp(albedo,vec3(0.),vec3(1.));
  d.normal=relN;
  return d;
}
`;

/** CPU mirror of the shader's filtering budget, used by tests and diagnostics. */
export function earthMaterialDetailWeight(footprint:number,quality:number):number {
  const fp=Number.isFinite(footprint)?Math.max(0,footprint):1;
  const q=Number.isFinite(quality)?Math.min(1,Math.max(0,quality)):0;
  const t=Math.min(1,Math.max(0,(fp-.035)/(.23-.035)));
  return (1-t*t*(3-2*t))*(.65+.35*q);
}
