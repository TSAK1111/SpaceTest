shader_type spatial;
render_mode unshaded,blend_mix,cull_back,depth_draw_never;
uniform sampler2D cloud_map : source_color,filter_linear_mipmap_anisotropic,repeat_enable;
varying vec3 world_pos;
varying vec3 world_normal;
void vertex(){world_pos=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);}
void fragment(){
 vec4 c=texture(cloud_map,UV+vec2(TIME*.0004,0.0));
 float l=dot(normalize(world_normal),normalize(-world_pos));
 float lit=smoothstep(-.11,.18,l);
 ALBEDO=c.rgb*(.045+max(l,0.0)*.99)*lit+vec3(.15,.12,.10)*exp(-pow(l/.12,2.0));
 ALPHA=c.a*.85;
}
