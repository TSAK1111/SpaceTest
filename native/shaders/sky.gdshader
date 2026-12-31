shader_type sky;
uniform vec4 zenith : source_color=vec4(0.13,0.39,0.69,1.0);
uniform vec4 horizon : source_color=vec4(0.72,0.84,0.86,1.0);
uniform vec3 sun_dir=vec3(0.35,0.48,-0.7);
uniform float clouds=0.38;
uniform float dark=0.0;
uniform float storm=0.0;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*0.51+noise(p*2.03+9.3)*0.26+noise(p*4.17-3.7)*0.14+noise(p*8.3+7.0)*0.06+noise(p*16.5)*0.03;}
void sky(){
 vec3 d=normalize(EYEDIR);float y=max(d.y,0.0);
 vec3 sd=normalize(sun_dir);
 vec3 col=mix(horizon.rgb,zenith.rgb,pow(y,0.37));
 float sun=max(dot(d,sd),0.0);
 col+=vec3(1.0,0.72,0.38)*pow(sun,19.0)*0.22*(1.0-dark);
 col+=vec3(1.0,0.91,0.70)*smoothstep(0.99923,0.99972,sun)*2.2*(1.0-dark);
 // Two independently drifting layers; distorted domain produces billowing cloud masses.
 vec2 p=d.xz/(max(0.035,d.y)+0.19)*3.6+vec2(TIME*0.008,TIME*0.003);
 vec2 warp=vec2(fbm(p*.56+7.1),fbm(p*.62-3.2))-.5;
 p+=warp*1.66;
 float f=fbm(p);
 float density=smoothstep(0.57-clouds*.24,0.76-clouds*.18,f)*smoothstep(0.015,0.15,y);
 float lit=clamp((f-fbm(p+sd.xz*.19))*4.2+0.58,0.18,1.0);
 vec3 shadow=mix(vec3(.43,.54,.66),vec3(.19,.23,.30),storm);
 vec3 white=mix(vec3(.99,.97,.92),vec3(.66,.70,.76),storm);
 vec3 cloud_color=mix(shadow,white,lit)*(1.0-dark*.86);
 cloud_color+=vec3(1.0,.77,.52)*pow(sun,6.0)*lit*.17*(1.0-dark);
 col=mix(col,cloud_color,clamp(density*clouds*2.85,0.0,0.98));
 vec2 star_uv=SKY_COORDS*vec2(1600,800);vec2 cell=floor(star_uv);
 float star=step(.996,hash(cell))*(1.0-smoothstep(.03,.45,length(fract(star_uv)-.5)))*dark*(1.0-density);
 COLOR=col+vec3(star);
}
