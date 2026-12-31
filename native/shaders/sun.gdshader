shader_type spatial;
render_mode unshaded;
float hash(vec2 p){return fract(sin(dot(p,vec2(63.31,127.81)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void fragment(){
 vec2 p=UV*vec2(100.0,50.0);
 float n=noise(p+TIME*0.04)*0.56+noise(p*2.6-TIME*0.07)*0.28+noise(p*6.2)*0.16;
 float limb=pow(max(dot(NORMAL,VIEW),0.0),0.35);
 ALBEDO=mix(vec3(0.78,0.10,0.015),vec3(1.0,0.91,0.37),smoothstep(0.19,0.83,n))*mix(0.63,1.3,limb);
 EMISSION=ALBEDO*0.75;
}
