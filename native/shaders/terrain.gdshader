shader_type spatial;
render_mode cull_back, diffuse_burley;
uniform sampler2D paving : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D meadow : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D granite : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D forest : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D soil : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D paving_normal : hint_normal,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D meadow_normal : hint_normal,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D granite_normal : hint_normal,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D terrain_mask : filter_linear_mipmap,repeat_disable;
uniform float wetness=0.0;
uniform float snow=0.0;
uniform bool is_earth=true;
uniform float detail_quality=1.0;
varying vec3 world;
varying vec3 geom_normal;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 triplanar_rock(vec3 p,vec3 n){
 vec3 w=pow(abs(n),vec3(5.0));w/=max(dot(w,vec3(1.0)),0.001);
 return texture(granite,p.zy/3.7).rgb*w.x+texture(granite,p.xz/3.7).rgb*w.y+texture(granite,p.xy/3.7).rgb*w.z;
}
void vertex(){
 world=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
 geom_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);
}
void fragment(){
 vec3 n=normalize(geom_normal);
 vec3 base=COLOR.rgb;
 float road=COLOR.a;
 vec2 map_uv=(world.xz-vec2(-320.0,-384.0)+vec2(0.5))/513.0;
 float in_map=step(0.0,map_uv.x)*step(map_uv.x,1.0)*step(0.0,map_uv.y)*step(map_uv.y,1.0);
 float fade=1.0-smoothstep(23.0,95.0,distance(CAMERA_POSITION_WORLD,world));
 float grain=noise(world.xz*0.08);
 vec3 detail_n=vec3(0.5,0.5,1.0);
 float rock=smoothstep(0.19,0.58,1.0-n.y);
 if(is_earth){
  vec4 mask=texture(terrain_mask,map_uv);
  road=mix(road,mask.r,in_map);
  rock=max(rock,mask.b*0.80*in_map)*(1.0-road);
  vec3 grass=texture(meadow,world.xz/2.3).rgb;
  vec3 humus=texture(forest,world.xz/2.7).rgb;
  vec3 bare=texture(soil,world.xz/2.4).rgb;
  vec3 natural=mix(grass,humus,mask.g*in_map*0.76);
  natural=mix(natural,bare,(1.0-mask.a)*in_map*0.23);
  base=mix(base,natural*1.70,0.57+fade*0.13);
  if(rock>0.035){
   vec3 mineral=triplanar_rock(world,n)*1.4;
   base=mix(base,mineral,rock*0.89);
  }
  if(road>0.006){
   vec3 stone=texture(paving,world.xz/2.25).rgb;
   // Broad patches of weathered moss remain consistent at distance.
   road=smoothstep(0.06,0.93,road);
   base=mix(base,stone*1.48*mix(0.92,1.10,grain),road);
  }
  if(detail_quality>0.1 && fade>0.001){
   detail_n=mix(texture(meadow_normal,world.xz/2.3).rgb,texture(granite_normal,world.xz/3.7).rgb,rock);
   if(road>0.01) detail_n=mix(detail_n,texture(paving_normal,world.xz/2.25).rgb,road);
  }
 }else{
  vec3 mineral=triplanar_rock(world,n);
  base*=mix(0.62,1.35,grain);
  base=mix(base,base*mineral*2.0,fade*0.6);
  detail_n=texture(granite_normal,world.xz/3.7).rgb;
 }
 float cover=snow*smoothstep(0.36,0.9,n.y)*(1.0-road*0.42)*mix(0.68,1.0,grain);
 float puddle=wetness*smoothstep(0.57,0.86,noise(world.xz*0.4))*smoothstep(0.92,0.995,n.y);
 ALBEDO=mix(base*(1.0-wetness*0.34),vec3(0.82,0.9,0.94),cover);
 ALBEDO*=mix(1.0,0.69,puddle);
 ROUGHNESS=mix(mix(0.87,0.31,wetness),0.08,puddle);
 ROUGHNESS=mix(ROUGHNESS,0.86,cover);
 SPECULAR=0.26+wetness*0.33;
 vec3 bump=vec3((detail_n.x-0.5)*1.1,0.0,(detail_n.y-0.5)*1.1);
 n=normalize(n+bump*fade*detail_quality*(1.0-cover*0.8));
 NORMAL=normalize((VIEW_MATRIX*vec4(n,0.0)).xyz);
}
