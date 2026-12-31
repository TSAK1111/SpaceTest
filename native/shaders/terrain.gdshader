shader_type spatial;
render_mode cull_back, diffuse_burley;
uniform sampler2D paving : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D meadow : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D granite : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D paving_normal : hint_normal,filter_linear_mipmap_anisotropic,repeat_enable;
uniform float wetness = 0.0;
uniform float snow = 0.0;
uniform bool earth = true;
varying vec3 world;
varying vec3 slope_normal;
void vertex(){
 world = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
 slope_normal = normalize((MODEL_MATRIX * vec4(NORMAL,0.0)).xyz);
}
void fragment(){
 vec3 base=COLOR.rgb;
 float road=COLOR.a;
 if(earth){
  vec3 grass=texture(meadow,world.xz/2.7).rgb;
  vec3 stone=texture(paving,world.xz/2.3).rgb;
  float rock=smoothstep(0.22,0.55,1.0-slope_normal.y)*(1.0-road);
  vec3 mineral=texture(granite,world.xz/4.0).rgb;
  base=mix(mix(base,grass*1.4,0.43),mineral*1.25,rock*0.73);
  base=mix(base,stone*1.35,road);
  NORMAL_MAP=mix(vec3(0.5,0.5,1.0),texture(paving_normal,world.xz/2.3).rgb,road*0.65);
 }
 float cover=snow*smoothstep(0.45,0.95,slope_normal.y)*(1.0-road*0.45);
 ALBEDO=mix(base*(1.0-wetness*0.36),vec3(0.83,0.9,0.94),cover);
 ROUGHNESS=mix(mix(0.87,0.28,wetness),0.85,cover);
 SPECULAR=0.32+wetness*0.24;
}
