shader_type spatial;
render_mode unshaded,blend_add,cull_front,depth_draw_never;
uniform vec4 tint : source_color=vec4(.25,.59,.98,1.0);
varying vec3 world_pos;
varying vec3 world_normal;
void vertex(){world_pos=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);}
void fragment(){
 vec3 n=normalize(world_normal);
 vec3 v=normalize(CAMERA_POSITION_WORLD-world_pos);
 float mu=clamp(abs(dot(n,v)),0.0,1.0);
 float rim=pow(1.0-mu,2.65);
 float light=smoothstep(-.19,.45,dot(n,normalize(-world_pos)));
 ALBEDO=tint.rgb*(rim*.76+.07)*(.18+.82*light);
 ALPHA=rim*(.68+.26*light);
}
