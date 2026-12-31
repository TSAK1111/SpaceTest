Shader "SpaceTest/Terrain" {
 Properties {
 _paving("Paving",2D)="white"{} _pavingN("Paving detail",2D)="gray"{}
 _meadow("Meadow",2D)="white"{} _meadowN("Meadow detail",2D)="gray"{}
 _forest("Forest",2D)="white"{} _forestN("Forest detail",2D)="gray"{}
 _granite("Granite",2D)="white"{} _graniteN("Granite detail",2D)="gray"{}
 _earth("Soil",2D)="white"{} _earthN("Soil detail",2D)="gray"{}
 }
 SubShader { Tags {"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque"} Pass {
 Tags {"LightMode"="UniversalForward"}
 HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #pragma multi_compile_fog
 #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
 #pragma multi_compile_fragment _ _SHADOWS_SOFT
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
 TEXTURE2D(_paving);SAMPLER(sampler_paving);TEXTURE2D(_pavingN);
 TEXTURE2D(_meadow);TEXTURE2D(_meadowN);TEXTURE2D(_forest);TEXTURE2D(_forestN);TEXTURE2D(_granite);TEXTURE2D(_graniteN);TEXTURE2D(_earth);TEXTURE2D(_earthN);
 float _WorldWet,_WorldSnow;
 struct A{float3 positionOS:POSITION;float3 normalOS:NORMAL;float4 color:COLOR;float4 bio:TEXCOORD1;float4 surface:TEXCOORD2;};
 struct V{float4 pos:SV_POSITION;float3 world:TEXCOORD0;float3 n:TEXCOORD1;float4 color:TEXCOORD2;float4 bio:TEXCOORD3;float4 s:TEXCOORD4;float fog:TEXCOORD5;};
 V vert(A a){V o;o.world=TransformObjectToWorld(a.positionOS);o.pos=TransformWorldToHClip(o.world);o.n=TransformObjectToWorldNormal(a.normalOS);o.color=a.color;o.bio=a.bio;o.s=a.surface;o.fog=ComputeFogFactor(o.pos.z);return o;}
 #define T(TEX,UV) SAMPLE_TEXTURE2D(TEX,sampler_paving,UV)
 half4 frag(V i):SV_Target{
 float3 n=normalize(i.n);float2 uv=i.world.xz;float road=smoothstep(.06,.96,i.s.x),forest=saturate(i.s.z),rock=saturate(i.bio.y),meadow=saturate(i.bio.x),soil=saturate(i.bio.w*.8+i.s.y*.3);
 float4 a=T(_meadow,uv*.65),b=T(_forest,uv*.74),c=T(_granite,uv*.30),d=T(_earth,uv*.8),e=T(_paving,uv*.85);
 float4 normA=T(_meadowN,uv*.65),normB=T(_forestN,uv*.74),normC=T(_graniteN,uv*.30),normD=T(_earthN,uv*.8),normE=T(_pavingN,uv*.85);
 float3 detail=lerp(lerp(lerp(lerp(a.rgb,b.rgb,forest),c.rgb,rock),d.rgb,soil),e.rgb,road);
 float4 map=lerp(lerp(lerp(lerp(normA,normB,forest),normC,rock),normD,soil),normE,road);
 float fade=1-smoothstep(95,350,distance(_WorldSpaceCameraPos,i.world));float3 tangent=normalize(float3(1,0,0)-n*n.x);float3 bitan=normalize(cross(tangent,n));float3 tn=map.rgb*2-1;n=normalize(n+(tangent*tn.x+bitan*tn.y)*fade*.65);
 float3 col=i.color.rgb*lerp(1,detail*2.25,fade*.85);col=lerp(col,e.rgb*.9,road*.48*fade);col*=lerp(1,.64,_WorldWet);col=lerp(col,float3(.83,.89,.94),saturate(i.bio.z+_WorldSnow*(1-road)));
 Light l=GetMainLight(TransformWorldToShadowCoord(i.world));float nl=max(0,dot(n,l.direction));float3 h=SafeNormalize(l.direction+GetWorldSpaceNormalizeViewDir(i.world));float spec=pow(saturate(dot(n,h)),lerp(12,90,_WorldWet))*.08*_WorldWet;
 return half4(MixFog(col*(SampleSH(n)+l.color*nl*l.shadowAttenuation)+spec*l.color*l.shadowAttenuation,i.fog),1);
 }
 ENDHLSL
 } UsePass "Universal Render Pipeline/Lit/ShadowCaster" }
}
