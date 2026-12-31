shader_type sky;
uniform vec4 zenith : source_color = vec4(0.12,0.35,0.53,1.0);
uniform vec4 horizon : source_color = vec4(0.78,0.83,0.73,1.0);
uniform vec3 sun_dir = vec3(0.35,0.48,-0.7);
uniform float clouds = 0.38;
uniform float dark = 0.0;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
void sky(){
 vec3 d=normalize(EYEDIR);float y=max(d.y,0.0);
 vec3 col=mix(horizon.rgb,zenith.rgb,pow(y,0.42));
 float sun=max(dot(d,normalize(sun_dir)),0.0);
 col+=vec3(1.0,0.68,0.32)*pow(sun,25.0)*0.22;
 col+=vec3(1.0,0.87,0.57)*smoothstep(0.9991,0.9996,sun)*2.5;
 vec2 p=d.xz/(max(0.12,d.y)+0.25)*3.0+vec2(TIME*0.007,0.0);
 float n=noise(p)*0.55+noise(p*2.1)*0.25+noise(p*4.2)*0.13+noise(p*9.1)*0.07;
 float cloud=smoothstep(0.52-clouds*0.19,0.74-clouds*0.21,n)*smoothstep(0.02,0.28,y);
 col=mix(col,vec3(0.92,0.94,0.91)*(1.0-dark*0.83),cloud*clouds*1.8);
 float star=step(0.997,hash(floor(SKY_COORDS*vec2(1500,750))))*dark*0.85;
 COLOR=col+vec3(star);
}
