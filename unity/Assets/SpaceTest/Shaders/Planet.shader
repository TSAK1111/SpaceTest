Shader "SpaceTest/Planet" {Properties{_BaseMap("Surface",2D)="white"{} _Clouds("Clouds",2D)="black"{} _Lights("City lights",2D)="black"{} _Tint("Tint",Vector)=(1,1,1,1) _Sun("Sun",Float)=0 _Earth("Earth",Float)=0 _Atmosphere("Atmosphere",Range(0,1))=0}
 SubShader{Tags{"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque"} Pass{Tags{"LightMode"="UniversalForward"} HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 TEXTURE2D(_BaseMap);SAMPLER(sampler_BaseMap);TEXTURE2D(_Clouds);SAMPLER(sampler_Clouds);TEXTURE2D(_Lights);SAMPLER(sampler_Lights);
 float4 _Tint;float _Sun,_Earth,_Atmosphere;
 struct A{float3 p:POSITION;float3 n:NORMAL;float2 uv:TEXCOORD0;};struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 uv:TEXCOORD2;};
 V vert(A a){V o;o.w=TransformObjectToWorld(a.p);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.uv=float2(a.uv.x,1-a.uv.y);return o;}
 float noise(float2 p){return sin(p.x+sin(p.y*1.3))*cos(p.y*.91+cos(p.x*.8));}
 half4 frag(V i):SV_Target{float3 n=normalize(i.n),v=GetWorldSpaceNormalizeViewDir(i.w);float limb=saturate(dot(n,v));if(_Sun>.5){float2 uv=i.uv*180;float g=.5+.22*noise(uv+_Time.y*.2)+.12*noise(uv*3.4)+.06*noise(uv*11);return half4(lerp(float3(2,.11,.007),float3(7,3.4,.38),g)*(.62+.38*limb),1);}
 float3 c=SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,i.uv).rgb*_Tint.rgb;float day=saturate(dot(n,normalize(-i.w))*.98+.02);float clouds=SAMPLE_TEXTURE2D(_Clouds,sampler_Clouds,i.uv+float2(_Time.y*.0007,0)).a*_Earth;float3 lights=SAMPLE_TEXTURE2D(_Lights,sampler_Lights,i.uv).rgb;float3 rgb=lerp(c,float3(.86,.91,.94),clouds*.85)*(day+.035)+lights*(1-smoothstep(.01,.17,day))*_Earth*1.8;rgb+=pow(1-limb,4)*day*_Atmosphere*float3(.09,.36,.89);return half4(rgb,1);}
 ENDHLSL}}
}
