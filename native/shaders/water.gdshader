shader_type spatial;
render_mode cull_disabled,diffuse_burley;
uniform float storm=0.0;
uniform float night=0.0;
varying vec3 world;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float wave(vec2 p){
 return sin(dot(p,vec2(.71,.34))+TIME*1.2)*.10+sin(dot(p,vec2(2.8,.95))-TIME*1.4)*.035
 +sin(dot(p,vec2(-1.3,3.6))+TIME*1.9)*.023+sin(dot(p,vec2(4.9,-2.2))-TIME*2.3)*.012;
}
void vertex(){
 world=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
 VERTEX.y+=wave(world.xz)*0.16;
}
void fragment(){
 vec2 p=world.xz;
 float h=wave(p);float dx=(wave(p+vec2(.08,0.0))-h)/.08;float dz=(wave(p+vec2(0.0,.08))-h)/.08;
 vec3 n=normalize(vec3(-dx*(.6+storm),1.0,-dz*(.6+storm)));
 float center=53.0+sin(p.y*.0107+.3)*18.0+sin(p.y*.0267-.48)*7.5;
 float width=6.8+1.6*(.5+.5*sin(p.y*.020+1.7))+exp(-pow((p.y+205.0)/74.0,2.0))*36.0;
 float bank=width-abs(p.x-center);
 float shallow=1.0-smoothstep(0.0,7.0,bank);
 vec3 view=normalize(CAMERA_POSITION_WORLD-world);
 float fresnel=pow(1.0-max(dot(view,n),0.0),4.0);
 vec3 deep=mix(vec3(.025,.17,.21),vec3(.055,.32,.29),noise(p*.07));
 vec3 coastal=vec3(.21,.43,.34);
 float foam=(1.0-smoothstep(0.02,.30,abs(bank+sin(p.y*1.4+TIME)*.19)))*noise(p*3.0)*.48;
 float ripple=pow(max(0.0,sin(length(fract(p*.7)-.5)*30.0-TIME*7.0)),7.0)*storm*.035;
 vec3 sky=mix(vec3(.38,.60,.70),vec3(.08,.12,.23),night);
 ALBEDO=mix(mix(deep,coastal,shallow*.83),sky,fresnel*.74)+foam+ripple;
 NORMAL=normalize((VIEW_MATRIX*vec4(n,0.0)).xyz);
 ROUGHNESS=0.075+storm*.25;
 METALLIC=.22;SPECULAR=.82;
}
