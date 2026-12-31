shader_type sky;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.50+noise(p*2.1+4.1)*.26+noise(p*4.3-2.4)*.14+noise(p*8.7)*.07+noise(p*18.3)*.03;}
void sky(){
 vec3 d=normalize(EYEDIR);
 float plane=dot(d,normalize(vec3(.31,.92,.22)));
 float band=exp(-pow(plane/.17,2.0));
 vec2 uv=SKY_COORDS*vec2(10.0,5.0);float n=fbm(uv*2.4);
 float dust=fbm(uv*6.5+vec2(n*4.0,1.0));
 vec3 gal=mix(vec3(.021,.034,.074),vec3(.20,.115,.105),n)*band*(.22+n*.92)*(1.0-smoothstep(.46,.76,dust)*.63);
 vec2 pos=SKY_COORDS*vec2(1800.0,900.0);
 float h=hash(floor(pos));
 float star=step(.993-band*.004,h)*(1.0-smoothstep(.04,.40,length(fract(pos)-.5)));
 vec3 tint=mix(vec3(.52,.73,1.0),vec3(1.0,.73,.46),hash(floor(pos)+9.6));
 COLOR=vec3(.002,.005,.013)+gal+star*tint*(.52+hash(floor(pos)+2.5)*1.4);
}
