Shader "SpaceTest/Water" {
 SubShader {Tags{"RenderPipeline"="UniversalPipeline" "Queue"="Transparent"} Pass{
 Tags{"LightMode"="UniversalForward"} Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
 HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #pragma multi_compile_fog
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
 struct A{float3 p:POSITION;};struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float f:TEXCOORD1;};
 V vert(A i){V o;o.w=TransformObjectToWorld(i.p);o.p=TransformWorldToHClip(o.w);o.f=ComputeFogFactor(o.p.z);return o;}
 half4 frag(V i):SV_Target{float2 p=i.w.xz;float t=_Time.y;float x=sin(dot(p,float2(1.1,.6))+t*1.2)+.38*sin(dot(p,float2(-2.1,1.4))-t*1.8);float z=cos(dot(p,float2(.3,1.5))-t)+.37*cos(dot(p,float2(1.9,-1.2))+t*1.7);float3 n=normalize(float3(.08*x,1,.08*z));float3 v=GetWorldSpaceNormalizeViewDir(i.w);float f=pow(1-saturate(dot(n,v)),4);Light l=GetMainLight();float gloss=pow(saturate(dot(n,SafeNormalize(v+l.direction))),180);float3 c=lerp(float3(.025,.19,.16),float3(.37,.60,.68),f)+l.color*gloss*2;return half4(MixFog(c,i.f),lerp(.73,.96,f));}
 ENDHLSL
 }}
}
