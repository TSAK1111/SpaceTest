using System;
using UnityEngine;
using UnityEngine.Rendering;
namespace SpaceTest {
 public class OrbitWorld:MonoBehaviour {
  NativeAssets assets;Camera cam;Transform[] orbit,spin;Material sky;float elapsed;float yaw=28,pitch=23,zoom=3.5f;int selected=3;bool paused;
  public BodyRecord Selected=>assets.Data.bodies[selected];public bool Paused=>paused;public float Rate{get;private set;}=1;
  public void Initialize(NativeAssets a,Camera c){assets=a;cam=c;RenderSettings.fog=false;sky=new Material(Shader.Find("SpaceTest/Sky"));sky.SetFloat("_Space",1);RenderSettings.skybox=sky;cam.nearClipPlane=.08f;cam.farClipPlane=20000;cam.fieldOfView=54;
   int n=a.Data.bodies.Length;orbit=new Transform[n];spin=new Transform[n];
   for(int j=0;j<n;j++){var b=a.Data.bodies[j];var pivot=new GameObject(b.name);pivot.transform.SetParent(transform);orbit[j]=pivot.transform;var obj=GameObject.CreatePrimitive(PrimitiveType.Sphere);Destroy(obj.GetComponent<Collider>());obj.name=b.name+" surface";obj.transform.SetParent(pivot.transform,false);obj.transform.localScale=Vector3.one*b.radius*2;spin[j]=obj.transform;obj.GetComponent<MeshFilter>().sharedMesh=Sphere(96,64);var m=new Material(Shader.Find("SpaceTest/Planet"));m.SetFloat("_Sun",b.id=="sun"?1:0);var tex=NativeAssets.Tex(b.id);if(tex)m.SetTexture("_BaseMap",tex);else m.SetVector("_Tint",new Vector4(1,.8f,.3f,1));if(b.id=="earth"){m.SetFloat("_Earth",1);m.SetTexture("_Clouds",NativeAssets.Tex("clouds"));m.SetTexture("_Lights",NativeAssets.Tex("lights"));}m.SetFloat("_Atmosphere",b.id=="earth"||b.id=="venus"||b.id=="neptune"||b.id=="uranus"?1:0);obj.GetComponent<Renderer>().sharedMaterial=m;
    if(b.hasRings)MakeRings(pivot.transform,b);if(b.distance>0&&b.id!="moon")MakeOrbit(b);
   }
   Tick(Vector2.zero,0,0);
  }
  static Mesh sphere;
  static Mesh Sphere(int seg,int rows){if(sphere)return sphere;var m=new Mesh();var p=new Vector3[(seg+1)*(rows+1)];var uv=new Vector2[p.Length];var n=new Vector3[p.Length];var idx=new int[seg*rows*6];for(int y=0;y<=rows;y++)for(int x=0;x<=seg;x++){float a=x*Mathf.PI*2/seg,b=y*Mathf.PI/rows;int j=y*(seg+1)+x;var v=new Vector3(-Mathf.Cos(a)*Mathf.Sin(b),Mathf.Cos(b),Mathf.Sin(a)*Mathf.Sin(b));p[j]=v*.5f;n[j]=v;uv[j]=new Vector2(x/(float)seg,1-y/(float)rows);}int i=0;for(int y=0;y<rows;y++)for(int x=0;x<seg;x++){int a=y*(seg+1)+x,b=a+seg+1;idx[i++]=a;idx[i++]=a+1;idx[i++]=b;idx[i++]=a+1;idx[i++]=b+1;idx[i++]=b;}m.vertices=p;m.normals=n;m.uv=uv;m.triangles=idx;m.RecalculateBounds();return sphere=m;}
  void MakeOrbit(BodyRecord b){var g=new GameObject(b.name+" orbit");g.transform.SetParent(transform);var line=g.AddComponent<LineRenderer>();line.useWorldSpace=true;line.loop=true;line.positionCount=192;line.widthMultiplier=.12f;line.sharedMaterial=new Material(Shader.Find("SpaceTest/ModelLit"));line.sharedMaterial.SetFloat("_Unlit",1);line.sharedMaterial.SetVector("_BaseColor",new Vector4(.08f,.13f,.19f,1));for(int i=0;i<192;i++)line.SetPosition(i,Position(b, i*Mathf.PI*2/192));}
  void MakeRings(Transform p,BodyRecord b){var g=new GameObject("Ring bands");g.transform.SetParent(p,false);g.transform.localRotation=Quaternion.Euler(0,0,b.axialTilt);var m=new Mesh();const int seg=256,rows=48;var verts=new Vector3[(seg+1)*rows];var normals=new Vector3[verts.Length];var colors=new Color[verts.Length];var tris=new int[seg*(rows-1)*6];for(int j=0;j<rows;j++){float r=b.radius*Mathf.Lerp(1.23f,2.32f,j/(float)(rows-1));float v=.26f+.20f*Mathf.Sin(j*2.14f)+.13f*Mathf.Sin(j*.64f);if(j==20||j==21)v=.035f;for(int i=0;i<=seg;i++){float theta=i*Mathf.PI*2/seg;int q=j*(seg+1)+i;verts[q]=new Vector3(r*Mathf.Cos(theta),0,r*Mathf.Sin(theta));normals[q]=Vector3.up;colors[q]=new Color(v*1.25f,v*1.08f,v*.86f,1);}}
   int k=0;for(int j=0;j<rows-1;j++)for(int i=0;i<seg;i++){int a=j*(seg+1)+i,c=a+seg+1;tris[k++]=a;tris[k++]=c;tris[k++]=a+1;tris[k++]=a+1;tris[k++]=c;tris[k++]=c+1;}m.vertices=verts;m.normals=normals;m.colors=colors;m.triangles=tris;m.RecalculateBounds();g.AddComponent<MeshFilter>().sharedMesh=m;var mat=new Material(Shader.Find("SpaceTest/ModelLit"));mat.SetFloat("_VertexColor",1);mat.SetFloat("_Unlit",1);mat.SetFloat("_Cull",0);g.AddComponent<MeshRenderer>().sharedMaterial=mat;
  }
  static Vector3 Position(BodyRecord b,float a){float r=b.distance*(1-b.eccentricity*b.eccentricity)/(1+b.eccentricity*Mathf.Cos(a));return Quaternion.Euler(b.inclination,0,0)*new Vector3(r*Mathf.Cos(a),0,r*Mathf.Sin(a));}
  public void Select(int direction){selected=(selected+direction+orbit.Length)%orbit.Length;zoom=3.5f;}
  public void TogglePause()=>paused=!paused;
  public void ChangeRate(){Rate=Rate>=100?0.2f:Rate<1?1:Rate*10;}
  public void Tick(Vector2 look,float scroll,float dt){if(!paused)elapsed+=dt*Rate;for(int j=0;j<orbit.Length;j++){var b=assets.Data.bodies[j];float a=j*1.7f+(b.period>0?elapsed*6.6667f/b.period*Mathf.PI*2:0);orbit[j].position=b.id=="moon"?orbit[3].position+Position(b,a):Position(b,a);spin[j].rotation=Quaternion.Euler(0,elapsed*360/Mathf.Max(1,Mathf.Abs(b.siderealHours))*Mathf.Sign(b.siderealHours),b.axialTilt);}
   yaw+=look.x;pitch=Mathf.Clamp(pitch-look.y,-82,82);zoom=Mathf.Clamp(zoom*Mathf.Exp(-scroll*.10f),1.4f,35);var target=orbit[selected].position;var rot=Quaternion.Euler(pitch,yaw,0);cam.transform.position=target-rot*Vector3.forward*Selected.radius*zoom;cam.transform.rotation=rot;}
 }
}
