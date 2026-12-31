shader_type spatial;
render_mode unshaded;
float hash(vec2 p){return fract(sin(dot(p,vec2(63.31,127.81)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void fragment(){
 vec2 p=UV*vec2(140.0,70.0);p.x+=sin(UV.y*3.14159)*TIME*.07;
 float warp=noise(p*.14+vec2(TIME*.03,5.0));
 p+=vec2(warp,noise(p*.12-3.4))*2.5;
 float n=noise(p+TIME*.05)*.46+noise(p*2.9-TIME*.07)*.29+noise(p*7.4)*.16+noise(p*15.0)*.09;
 float spot=smoothstep(.63,.83,noise(UV*vec2(16.0,8.0)+vec2(0.3,8.0)));
 float limb=pow(max(dot(NORMAL,VIEW),0.0),.37);
 vec3 col=mix(vec3(.68,.073,.008),vec3(1.0,.91,.38),smoothstep(.16,.84,n));
 col=mix(col,col*.30,spot*.57);
 ALBEDO=col*mix(.57,1.45,limb);
 EMISSION=ALBEDO*.48;
}
