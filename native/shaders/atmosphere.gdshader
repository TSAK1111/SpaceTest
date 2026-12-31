shader_type spatial;
render_mode unshaded,blend_add,cull_front,depth_draw_never;
uniform vec4 tint : source_color=vec4(0.18,0.55,0.95,1.0);
void fragment(){
 float rim=pow(1.0-abs(dot(normalize(NORMAL),normalize(VIEW))),2.2);
 ALBEDO=tint.rgb*rim*0.9;
 ALPHA=rim*0.75;
}
