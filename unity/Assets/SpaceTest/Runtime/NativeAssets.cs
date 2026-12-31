using System;
using System.IO;
using UnityEngine;
using UnityEngine.Rendering;
namespace SpaceTest {
 [Serializable] public class Catalog {
  public int version; public float[] spawn; public float water; public MeshRecord[] meshes; public MaterialRecord[] materials; public BatchRecord[] batches; public TerrainRecord[] terrain; public BodyRecord[] bodies; public Waypoint[] waypoints;
 }
 [Serializable] public class MeshRecord { public string file; public int vertices,indices; }
 [Serializable] public class MaterialRecord { public string name,map,relief; public float[] color,emission; public float roughness,metallic,bump; public bool vertexColors,transparent,unlit,doubleSided; }
 [Serializable] public class BatchRecord { public string name,kind; public int mesh,material,lodMesh; public bool plant,architecture; public float[] transforms,colors; }
 [Serializable] public class TerrainRecord {public int mesh;public bool near;}
 [Serializable] public class BodyRecord {public string id,name,category,diameter,mass,gravity,temp,periodStr,rotationStr,curiosity;public float radius,distance,eccentricity,inclination,period,rotSpeed,axialTilt,siderealHours;public int color;public bool hasRings;}
 [Serializable] public class Waypoint {public string id,label;public float x,z;}
 public sealed class NativeAssets {
  public const string Root="SpaceTest/generated/";
  public Catalog Data {get;}
  readonly Mesh[] meshes; readonly Material[] materials;
  public NativeAssets(){var a=Resources.Load<TextAsset>(Root+"catalog");if(!a)throw new Exception("Run scripts/bake-unity.mjs before building.");Data=JsonUtility.FromJson<Catalog>(a.text);if(Data.version!=1)throw new Exception("Invalid asset catalog");meshes=new Mesh[Data.meshes.Length];materials=new Material[Data.materials.Length];}
  public static Texture2D Tex(string name){return string.IsNullOrEmpty(name)?null:Resources.Load<Texture2D>(Root+"textures/"+name);}
  public Mesh Mesh(int index){
   if(meshes[index])return meshes[index];var d=Data.meshes[index];var a=Resources.Load<TextAsset>(Root+"meshes/"+d.file);
   using var reader=new BinaryReader(new MemoryStream(a.bytes));
   if(reader.ReadInt32()!=0x53544d53)throw new InvalidDataException(d.file);
   int n=reader.ReadInt32(),k=reader.ReadInt32();if(n!=d.vertices||k!=d.indices)throw new InvalidDataException(d.file);
   var p=new Vector3[n];var normal=new Vector3[n];var uv=new Vector2[n];var colors=new Color[n];var bio=new Vector4[n];var surf=new Vector4[n];
   Vector3 V3()=>new Vector3(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
   Vector4 V4()=>new Vector4(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
   for(int i=0;i<n;i++){p[i]=V3();normal[i]=V3();uv[i]=new Vector2(reader.ReadSingle(),reader.ReadSingle());var c=V4();colors[i]=new Color(c.x,c.y,c.z,c.w);bio[i]=V4();surf[i]=V4();}
   var indices=new int[k];for(int i=0;i<k;i++)indices[i]=reader.ReadInt32();
   var m=new Mesh{name=d.file,indexFormat=n>65535?IndexFormat.UInt32:IndexFormat.UInt16};m.vertices=p;m.normals=normal;m.uv=uv;m.colors=colors;m.SetUVs(1,bio);m.SetUVs(2,surf);m.SetIndices(indices,MeshTopology.Triangles,0);m.RecalculateBounds();meshes[index]=m;Resources.UnloadAsset(a);return m;
  }
  public Material Mat(int index){
   if(materials[index])return materials[index];var d=Data.materials[index];var m=new Material(Shader.Find("SpaceTest/ModelLit")){name=d.name,enableInstancing=true};
   m.SetVector("_BaseColor",new Vector4(d.color[0],d.color[1],d.color[2],d.color[3]));m.SetVector("_EmissionColor",new Vector4(d.emission[0],d.emission[1],d.emission[2],0));
   m.SetFloat("_Roughness",d.roughness);m.SetFloat("_Metallic",d.metallic);m.SetFloat("_VertexColor",d.vertexColors?1:0);m.SetFloat("_Unlit",d.unlit?1:0);
   var t=Tex(d.map);if(t){m.SetTexture("_BaseMap",t);m.SetFloat("_Metric",d.map.Contains("architecture")?1:0);}
   t=Tex(d.relief);if(t){m.SetTexture("_ReliefMap",t);m.SetFloat("_Bump",d.bump);}
   m.SetFloat("_Cull",d.doubleSided?0:2);if(d.transparent){m.SetFloat("_SrcBlend",(int)BlendMode.SrcAlpha);m.SetFloat("_DstBlend",(int)BlendMode.OneMinusSrcAlpha);m.SetFloat("_ZWrite",0);m.renderQueue=3000;}
   m.SetVector("_InstanceTint",Vector4.one);materials[index]=m;return m;
  }
  public static Matrix4x4 Matrix(BatchRecord b,int i){int j=i*10;var a=b.transforms;return Matrix4x4.TRS(new Vector3(a[j],a[j+1],a[j+2]),new Quaternion(a[j+3],a[j+4],a[j+5],a[j+6]),new Vector3(a[j+7],a[j+8],a[j+9]));}
  public static Color Tint(BatchRecord b,int i){int j=i*3;return new Color(b.colors[j],b.colors[j+1],b.colors[j+2],1);}
 }
}
