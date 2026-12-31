shader_type spatial;
render_mode cull_disabled;
uniform float storm = 0.0;
varying vec3 world;
void vertex(){world=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;}
void fragment(){
 vec2 p=world.xz;
 float w=sin(p.x*2.8+p.y*0.9+TIME*2.4)+sin(p.y*4.1-p.x*1.2+TIME*1.6);
 float w2=sin(p.x*5.6-p.y*2.0-TIME*3.0);
 ALBEDO=mix(vec3(0.045,0.23,0.18),vec3(0.12,0.44,0.36),0.5+w*0.08);
 NORMAL_MAP=vec3(0.5+0.075*w,0.5+0.075*w2,1.0);
 ROUGHNESS=0.12+storm*0.22;
 METALLIC=0.24;
}
