Shader "SpaceTest/ModelLit" {
 Properties {
 _BaseMap("Albedo",2D)="white"{} _ReliefMap("Relief",2D)="gray"{} _BaseColor("Color",Vector)=(1,1,1,1) _EmissionColor("Emission",Vector)=(0,0,0,0)
 _Roughness("Roughness",Range(0,1))=.8 _Metallic("Metallic",Range(0,1))=0 _VertexColor("Vertex color",Float)=0 _Metric("Metric projection",Float)=0 _Bump("Relief",Float)=0 _Unlit("Unlit",Float)=0
 _InstanceTint("Instance tint",Vector)=(1,1,1,1) _Cull("Cull",Float)=2 _SrcBlend("Source blend",Float)=1 _DstBlend("Destination blend",Float)=0 _ZWrite("Z write",Float)=1 _Cutoff("Cutoff",Range(0,1))=.5
 }
 SubShader { Tags {"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry"} LOD 250
 Pass { Name "Forward" Tags {"LightMode"="UniversalForward"} Cull [_Cull] Blend [_SrcBlend] [_DstBlend] ZWrite [_ZWrite]
 HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #pragma multi_compile_instancing
 #pragma multi_compile_fog
 #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
 #pragma multi_compile_fragment _ _SHADOWS_SOFT
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
 TEXTURE2D(_BaseMap);SAMPLER(sampler_BaseMap);TEXTURE2D(_ReliefMap);SAMPLER(sampler_ReliefMap);
 CBUFFER_START(UnityPerMaterial)
 float4 _BaseColor,_EmissionColor;float _Roughness,_Metallic,_Metric,_Bump,_VertexColor,_Unlit,_Cull,_SrcBlend,_DstBlend,_ZWrite,_Cutoff;
 CBUFFER_END
 UNITY_INSTANCING_BUFFER_START(Props)
 UNITY_DEFINE_INSTANCED_PROP(float4,_InstanceTint)
 UNITY_INSTANCING_BUFFER_END(Props)
 float _WorldWet,_WorldSnow;
 struct A{float3 positionOS:POSITION;float3 normalOS:NORMAL;float2 uv:TEXCOORD0;float4 color:COLOR;UNITY_VERTEX_INPUT_INSTANCE_ID};
 struct V{float4 pos:SV_POSITION;float3 world:TEXCOORD0;float3 normal:TEXCOORD1;float2 uv:TEXCOORD2;float4 color:TEXCOORD3;float fog:TEXCOORD4;UNITY_VERTEX_INPUT_INSTANCE_ID};
 V vert(A i){V o;UNITY_SETUP_INSTANCE_ID(i);UNITY_TRANSFER_INSTANCE_ID(i,o);o.world=TransformObjectToWorld(i.positionOS);o.pos=TransformWorldToHClip(o.world);o.normal=TransformObjectToWorldNormal(i.normalOS);o.uv=i.uv;o.color=i.color;o.fog=ComputeFogFactor(o.pos.z);return o;}
 half4 frag(V i):SV_Target {
 UNITY_SETUP_INSTANCE_ID(i);float3 n=normalize(i.normal);float3 blend=pow(abs(n),5);blend/=max(.001,dot(blend,1));
 float3 p=i.world*.65;float4 tex=SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,i.uv);
 if(_Metric>.5){tex=SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,p.zy)*blend.x+SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,p.xz)*blend.y+SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,p.xy)*blend.z;}
 float4 col=tex*_BaseColor*lerp(1,i.color,_VertexColor)*UNITY_ACCESS_INSTANCED_PROP(Props,_InstanceTint);
 float snow=saturate((n.y-.65)*3)*_WorldSnow;col.rgb=lerp(col.rgb*lerp(1,.68,_WorldWet),float3(.82,.88,.91),snow);
 if(_Bump>0){float h=SAMPLE_TEXTURE2D(_ReliefMap,sampler_ReliefMap,_Metric>.5?p.xz:i.uv).r;float3 t=normalize(ddx(i.world)+.0001),b=normalize(ddy(i.world)+.0001);n=normalize(n-(t*ddx(h)+b*ddy(h))*_Bump*2);}
 Light l=GetMainLight(TransformWorldToShadowCoord(i.world));float nl=saturate(dot(n,l.direction));float3 view=SafeNormalize(GetWorldSpaceViewDir(i.world));float3 h=SafeNormalize(l.direction+view);float rough=max(.08,_Roughness*(1-.55*_WorldWet));float spec=pow(saturate(dot(n,h)),lerp(160,6,rough));float3 F=lerp(.04,col.rgb,_Metallic);
 float3 lit=col.rgb*(SampleSH(n)+l.color*nl*l.shadowAttenuation*(1-_Metallic*.65))+l.color*spec*F*l.shadowAttenuation+_EmissionColor.rgb;
 return half4(MixFog(lerp(lit,col.rgb+_EmissionColor.rgb,_Unlit),i.fog),col.a);
 }
 ENDHLSL
 }
 UsePass "Universal Render Pipeline/Lit/ShadowCaster"
 }
}
