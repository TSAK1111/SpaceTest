shader_type spatial;
render_mode unshaded;
uniform sampler2D surface_map : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
uniform sampler2D night_map : source_color,filter_linear_mipmap,repeat_enable;
uniform bool earth=false;
uniform bool gas=false;
uniform vec4 atmosphere : source_color=vec4(0.26,0.54,0.87,1.0);
uniform float atmosphere_strength=0.0;
varying vec3 world_pos;
varying vec3 world_normal;
void vertex(){
 world_pos=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
 world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);
}
void fragment(){
 vec3 n=normalize(world_normal);
 vec3 l=normalize(-world_pos);
 vec3 v=normalize(CAMERA_POSITION_WORLD-world_pos);
 vec3 col=texture(surface_map,UV).rgb;
 float diffuse=smoothstep(-.055,.135,dot(n,l));
 float day=max(dot(n,l),0.0);
 float twilight=exp(-pow((dot(n,l)+.025)/.135,2.0))*atmosphere_strength;
 vec3 lit=col*(.035+1.02*day)*diffuse+col*.024;
 if(earth){
  float ocean=smoothstep(.035,.19,col.b-col.g);
  float glint=pow(max(dot(n,normalize(l+v)),0.0),75.0)*ocean*diffuse;
  lit+=vec3(.88,.92,1.0)*glint*.74;
  lit+=texture(night_map,UV).rgb*(1.0-diffuse)*1.45;
 }
 if(gas)lit+=col*.022;
 float rim=pow(1.0-max(dot(n,v),0.0),3.6)*atmosphere_strength;
 lit+=atmosphere.rgb*rim*(.12+.62*diffuse);
 lit+=vec3(.48,.13,.015)*twilight*.19;
 ALBEDO=lit;
}
