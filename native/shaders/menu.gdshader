shader_type canvas_item;
uniform sampler2D planet_map : source_color,filter_linear_mipmap,repeat_enable;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void fragment(){
 vec2 p=(UV-vec2(.74,.44))*vec2(1.78,1.0);
 float r=length(p)/.57;
 vec3 bg=mix(vec3(.018,.035,.062),vec3(.047,.100,.137),UV.y);
 float nebula=exp(-pow((UV.y-.2-UV.x*.26)/.12,2.0))*(noise(UV*9.0)*.6+noise(UV*25.0)*.4);
 bg+=vec3(.025,.055,.080)*nebula;
 vec2 cell=floor(UV*vec2(1000,560));float spark=step(.997,hash(cell))*(1.0-smoothstep(.05,.5,length(fract(UV*vec2(1000,560))-.5)));
 bg+=vec3(.67,.82,1.0)*spark*.8;
 if(r<=1.0){
  vec3 n=vec3(p.x/.57,-p.y/.57,sqrt(max(0.0,1.0-r*r)));
  vec2 uv=vec2(atan(n.x,n.z)/6.283+.5+TIME*.002,acos(clamp(n.y,-1.0,1.0))/3.14159);
  vec3 tex=texture(planet_map,uv).rgb;
  float light=max(dot(n,normalize(vec3(-.61,.65,.52))),0.0);
  float rim=pow(1.0-n.z,3.0);
  bg=tex*(.055+light*.76)+vec3(.09,.30,.51)*rim*(.25+light*.75);
 }else{
  bg+=vec3(.07,.20,.35)*exp(-(r-1.0)*35.0)*.6;
 }
 float vignette=(1.0-smoothstep(.24,1.15,length(UV-.5)));
 COLOR=vec4(bg*mix(.58,1.0,vignette),1.0);
}
