Shader "SpaceTest/Sky" { Properties{_SunDir("Sun direction",Vector)=(.5,.6,.2,0) _Daylight("Day",Float)=1 _Weather("Weather",Float)=0 _Space("Space",Float)=0}
 SubShader{Tags{"Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox"} Cull Off ZWrite Off
 Pass{HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 float4 _SunDir;float _Daylight,_Weather,_Space;
 struct A{float3 pos:POSITION;};struct V{float4 pos:SV_POSITION;float3 ray:TEXCOORD0;};
 V vert(A a){V o;o.pos=TransformObjectToHClip(a.pos);o.ray=a.pos;return o;}
 float hash(float3 p){return frac(sin(dot(p,float3(127.1,311.7,74.7)))*43758.5453);}
 float noise(float3 p){float3 k=floor(p),f=frac(p);f=f*f*(3-2*f);return lerp(lerp(lerp(hash(k),hash(k+float3(1,0,0)),f.x),lerp(hash(k+float3(0,1,0)),hash(k+float3(1,1,0)),f.x),f.y),lerp(lerp(hash(k+float3(0,0,1)),hash(k+float3(1,0,1)),f.x),lerp(hash(k+float3(0,1,1)),hash(k+1),f.x),f.y),f.z);}
 float fbm(float3 p){float s=0,a=.5;[unroll]for(int j=0;j<5;j++){s+=noise(p)*a;p=p*2.03+13.1;a*=.5;}return s;}
 half4 frag(V i):SV_Target{float3 d=normalize(i.ray);float h=saturate(d.y);float s=saturate(dot(d,normalize(_SunDir.xyz)));float gal=exp(-abs(dot(d,normalize(float3(.45,.71,-.52))))*14);float3 starcell=floor(d*420);float points=step(.997,hash(starcell))*pow(saturate(1-length(frac(d*420)-.5)*1.8),2)*5;float3 stars=float3(.008,.013,.025)+gal*fbm(d*32)*float3(.12,.10,.20)+points;
 if(_Space>.5)return half4(stars,1);
 float3 day=lerp(float3(.73,.83,.88),float3(.075,.29,.48),pow(h,.55));day+=pow(s,18)*float3(.33,.20,.09);day+=pow(s,1400)*float3(6,4,2);float3 night=stars+float3(.005,.01,.025)*(1-h);
 float3 col=lerp(night,day,_Daylight);float cloud=fbm(float3(d.xz/max(.13,d.y+.24)*4+_Time.y*.008,2.0));cloud=smoothstep(lerp(.53,.33,saturate(_Weather)),.75,cloud)*smoothstep(-.01,.13,d.y);
 float3 cloudColor=lerp(float3(.22,.25,.30),float3(.91,.92,.91),_Daylight)*lerp(1,.55,saturate(_Weather));cloudColor+=pow(s,8)*float3(.22,.12,.04)*_Daylight;return half4(lerp(col,cloudColor,cloud*.92),1);}
 ENDHLSL}
 }}
