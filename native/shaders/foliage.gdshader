shader_type spatial;
render_mode cull_disabled,diffuse_burley;
uniform vec4 bottom_color : source_color=vec4(.12,.27,.13,1.0);
uniform vec4 top_color : source_color=vec4(.38,.51,.22,1.0);
uniform float wind=0.8;
uniform float snow=0.0;
varying float height;
varying vec3 world;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void vertex(){
 height=UV.y;
 vec3 center=(MODEL_MATRIX*vec4(0,0,0,1)).xyz;
 float gust=sin(TIME*1.6+center.x*.53+center.z*.25)+sin(TIME*.81+center.z*.17)*.35;
 VERTEX.x+=gust*height*height*.075*wind;
 VERTEX.z+=cos(TIME*1.2+center.x*.3)*height*height*.048*wind;
 world=(MODEL_MATRIX*vec4(VERTEX,1)).xyz;
}
void fragment(){
 float variation=hash(floor(world.xz*13.0));
 vec3 base=mix(bottom_color.rgb,top_color.rgb,height*.8+variation*.18);
 float sparkle=step(.94,variation)*.07;
 ALBEDO=mix(base+sparkle,vec3(.87,.91,.94),snow*smoothstep(.46,.96,height)*.83);
 ROUGHNESS=.9;
 BACKLIGHT=base*.16;
}
