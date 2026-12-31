/**
 * Terrain pigment and material relief expressed in metres. The far layer is
 * filtered analytically to avoid shimmering on mobile, and complex detail
 * only exists inside a small near-camera footprint. The original vColor and
 * biome weights remain authoritative, so no hard material boundaries.
 */
export const EARTH_TERRAIN_DETAIL_GLSL = /* glsl */ `
struct EarthGroundDetail {
  vec3 albedo;
  vec3 normal;
  float roughness;
  float wetFilm;
};

EarthGroundDetail earthGroundDetail(vec2 uv, vec3 base, vec3 normal, vec4 biome,
                                    float footprint, float quality, float wetness) {
  EarthGroundDetail d;
  float trail = clamp(biome.w, 0., 1.);
  float rock = clamp(biome.y, 0., 1.) * (1.-trail);
  float grass = clamp(biome.x, 0., 1.) * (1.-trail) * (1.-rock*.7);
  float forestSoil = (1.-grass)*(1.-rock)*(1.-trail);
  // Broad, directional washes break up the single green tone at mid-distance.
  // A rotated world-space coordinate keeps strokes coherent with the hillside.
  vec2 rot = mat2(.894,-.447,.447,.894)*uv;
  float wash = noise(rot*vec2(.062,.105)+vec2(13.,-11.));
  float mottling = noise(rot*vec2(.16,.27)+vec2(-31.,8.));
  float pigment = (wash-.5)*.058+(mottling-.5)*.035;
  vec3 albedo = base*(1.+pigment);
  albedo += grass*vec3(.032,.040,-.012)*(wash-.5);
  albedo += forestSoil*vec3(.018,.014,.006)*(mottling-.5);
  // Crag surfaces carry irregular mineral bands, not uniformly smooth triangles.
  float stratum = noise(vec2(rot.x*.23+normal.x*1.7,rot.y*.41+normal.z*.8));
  float seam = 1.-smoothstep(.025,.16,abs(stratum-.51));
  albedo = mix(albedo,albedo*vec3(.89,.91,.94)+vec3(.010,.012,.015),rock*seam*.24);
  float nearWeight = (1.-smoothstep(.035,.23,footprint))*mix(.65,1.,quality);
  vec3 relN = normal;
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
    relN = normalize(normal+vec3(-grad.x,0.,-grad.y)*nearWeight*(.19+.20*rock+.13*trail));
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
  float level=smoothstep(.77,.98,normal.y);
  float puddleMask=smoothstep(.58,.82,noise(rot*.21+7.))*level*(trail*.78+forestSoil*.30);
  d.wetFilm=wetness*wetness*puddleMask;
  d.roughness=clamp(.84-.19*rock-.22*trail-.30*d.wetFilm,.24,.92);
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
