using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
namespace SpaceTest {
 public class SurfaceWorld : MonoBehaviour {
  NativeAssets assets; Camera cam; Transform walker,scooter; CharacterController controller; Light sun;
  bool riding; float yaw=58.44f,pitch=13.75f,gravity,timeOfDay=10.5f; float speed; float weather,wet;
  Material water,sky,ground; ParticleSystem rain,snow; List<Waypoint> surveyed=new List<Waypoint>(); List<DrawBatch> foliage=new List<DrawBatch>();
  readonly Matrix4x4[] draws=new Matrix4x4[1023];readonly Vector4[] tints=new Vector4[1023];MaterialPropertyBlock block;
  class DrawBatch {public Mesh mesh,lod;public Material mat;public Matrix4x4[] matrices;public Vector4[] tint;}
  public int Surveyed=>surveyed.Count; public int Total=>assets.Data.waypoints.Length; public bool Riding=>riding; public float Day=>timeOfDay; public float Weather=>weather;
  public string Nearby {get;private set;}="";public Vector3 PlayerPosition=>walker.position;
  public void Initialize(NativeAssets a,Camera c,Light l){
   assets=a;cam=c;sun=l;block=new MaterialPropertyBlock();
   sky=new Material(Shader.Find("SpaceTest/Sky"));RenderSettings.skybox=sky;RenderSettings.ambientMode=AmbientMode.Trilight;RenderSettings.ambientSkyColor=new Color(.46f,.62f,.74f);RenderSettings.ambientEquatorColor=new Color(.31f,.40f,.42f);RenderSettings.ambientGroundColor=new Color(.15f,.19f,.13f);RenderSettings.fog=true;RenderSettings.fogMode=FogMode.ExponentialSquared;RenderSettings.fogDensity=.0018f;
   ground=new Material(Shader.Find("SpaceTest/Terrain"));foreach(string name in new[]{"paving","meadow","forest","granite","earth"}){ground.SetTexture("_"+name,NativeAssets.Tex(name));ground.SetTexture("_"+name+"N",NativeAssets.Tex(name+"_normal__linear"));}
   foreach(var t in a.Data.terrain){var g=new GameObject("Terrain "+t.mesh);g.transform.SetParent(transform);var m=a.Mesh(t.mesh);g.AddComponent<MeshFilter>().sharedMesh=m;g.AddComponent<MeshRenderer>().sharedMaterial=ground;if(t.near)g.AddComponent<MeshCollider>().sharedMesh=m;}
   water=new Material(Shader.Find("SpaceTest/Water"));var lake=GameObject.CreatePrimitive(PrimitiveType.Quad);lake.name="Original water level";lake.transform.SetParent(transform);lake.transform.position=new Vector3(0,a.Data.water,0);lake.transform.rotation=Quaternion.Euler(90,0,0);lake.transform.localScale=new Vector3(2304,2304,1);Destroy(lake.GetComponent<Collider>());lake.GetComponent<Renderer>().sharedMaterial=water;
   var s=new GameObject("Classic mint scooter");s.transform.SetParent(transform);scooter=s.transform;scooter.position=new Vector3(-206,Height(-206,103),103);scooter.rotation=Quaternion.Euler(0,85.37f,0);
   foreach(var b in a.Data.batches){
    var mesh=a.Mesh(b.mesh);var mat=a.Mat(b.material);int count=b.transforms.Length/10;
    if(b.plant||b.kind=="road"){var batch=new DrawBatch{mesh=mesh,lod=b.lodMesh>=0?a.Mesh(b.lodMesh):null,mat=mat,matrices=new Matrix4x4[count],tint=new Vector4[count]};for(int i=0;i<count;i++){batch.matrices[i]=NativeAssets.Matrix(b,i);batch.tint[i]=NativeAssets.Tint(b,i);}foliage.Add(batch);continue;}
    for(int i=0;i<count;i++){var g=new GameObject(b.name);g.transform.SetParent(b.kind=="scooter"?scooter:transform,false);var m=NativeAssets.Matrix(b,i);g.transform.localPosition=m.GetColumn(3);g.transform.localRotation=m.rotation;g.transform.localScale=m.lossyScale;g.AddComponent<MeshFilter>().sharedMesh=mesh;var r=g.AddComponent<MeshRenderer>();r.sharedMaterial=mat;var props=new MaterialPropertyBlock();props.SetVector("_InstanceTint",NativeAssets.Tint(b,i));r.SetPropertyBlock(props);
     if(b.architecture&&!a.Data.materials[b.material].transparent&&g.transform.localScale.magnitude>.35f&&mesh.vertexCount<20000)g.AddComponent<MeshCollider>().sharedMesh=mesh;
    }
   }
   var player=new GameObject("Explorer");player.transform.SetParent(transform);walker=player.transform;var spawn=a.Data.spawn;walker.position=new Vector3(spawn[0],spawn[1]+.1f,spawn[2]);controller=player.AddComponent<CharacterController>();controller.height=1.78f;controller.radius=.32f;controller.center=new Vector3(0,.89f,0);controller.stepOffset=.38f;controller.slopeLimit=55;controller.skinWidth=.035f;
   rain=WeatherParticles(false);snow=WeatherParticles(true);cam.nearClipPlane=.06f;cam.farClipPlane=2500;cam.fieldOfView=72;cam.clearFlags=CameraClearFlags.Skybox;UpdateLight();UpdateCamera();
  }
  float Height(float x,float z){if(Physics.Raycast(new Vector3(x,600,z),Vector3.down,out var hit,1000,~0,QueryTriggerInteraction.Ignore))return hit.point.y;return 184;}
  public void SetDay(float hour){timeOfDay=Mathf.Repeat(hour,24);UpdateLight();}
  public void CycleWeather(){weather=(weather+1)%3;if(weather==1){rain.Play();snow.Stop();}else if(weather==2){snow.Play();rain.Stop();}else{rain.Stop();snow.Stop();}}
  ParticleSystem WeatherParticles(bool flakes){var g=new GameObject(flakes?"Snowfall":"Rainfall");g.transform.SetParent(transform);var p=g.AddComponent<ParticleSystem>();p.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);var main=p.main;main.loop=true;main.startLifetime=flakes?5:1.2f;main.startSpeed=flakes?1.3f:17;main.startSize=flakes?.07f:.023f;main.maxParticles=flakes?1800:3000;main.simulationSpace=ParticleSystemSimulationSpace.World;main.startColor=flakes?new Color(.94f,.96f,1,.8f):new Color(.65f,.82f,.92f,.52f);var shape=p.shape;shape.shapeType=ParticleSystemShapeType.Box;shape.scale=new Vector3(32,2,32);g.transform.rotation=Quaternion.Euler(90,0,0);var emission=p.emission;emission.rateOverTime=flakes?220:1500;var r=g.GetComponent<ParticleSystemRenderer>();r.renderMode=flakes?ParticleSystemRenderMode.Billboard:ParticleSystemRenderMode.Stretch;r.lengthScale=flakes?1:.16f;r.velocityScale=flakes?0:.10f;var m=new Material(Shader.Find("SpaceTest/ModelLit"));m.SetFloat("_Unlit",1);m.SetFloat("_VertexColor",1);m.SetFloat("_Cull",0);m.SetFloat("_SrcBlend",(int)BlendMode.SrcAlpha);m.SetFloat("_DstBlend",(int)BlendMode.OneMinusSrcAlpha);m.SetFloat("_ZWrite",0);m.renderQueue=3000;r.sharedMaterial=m;return p;}

  public void Interact(){if(riding){riding=false;walker.position=scooter.position+scooter.right*.9f+Vector3.up*.1f;return;}if(Vector3.Distance(walker.position,scooter.position)<3.5f){riding=true;speed=0;yaw=scooter.eulerAngles.y;return;}foreach(var p in assets.Data.waypoints)if(Vector2.Distance(new Vector2(walker.position.x,walker.position.z),new Vector2(p.x,-p.z))<9&&!surveyed.Contains(p)){surveyed.Add(p);PlayerPrefs.SetInt("survey_"+p.id,1);PlayerPrefs.Save();}}
  public void Tick(Vector2 move,Vector2 look,bool sprint,bool jump,float dt){
   if(walker==null)return;yaw+=look.x;pitch=Mathf.Clamp(pitch-look.y,-83,83);var dir=Quaternion.Euler(0,yaw,0);var forward=dir*Vector3.forward;var right=dir*Vector3.right;
   if(riding){speed=Mathf.MoveTowards(speed,move.y*13,dt*6);yaw+=move.x*dt*80*Mathf.Clamp01(Mathf.Abs(speed)/2+.15f);var delta=Quaternion.Euler(0,yaw,0)*Vector3.forward*speed*dt;controller.Move(delta+Vector3.down*dt*3);scooter.position=walker.position;scooter.rotation=Quaternion.Euler(0,yaw,0);}
   else {gravity=controller.isGrounded?(jump?5.1f:-2):gravity-17*dt;var motion=Vector3.ClampMagnitude(forward*move.y+right*move.x,1)*(sprint?7:3.6f);controller.Move((motion+Vector3.up*gravity)*dt);}
   if(walker.position.y<-25||Mathf.Abs(walker.position.x)>1140||Mathf.Abs(walker.position.z)>1140){controller.enabled=false;var s=assets.Data.spawn;walker.position=new Vector3(s[0],s[1]+.3f,s[2]);controller.enabled=true;riding=false;}
   Nearby="";foreach(var p in assets.Data.waypoints){if(PlayerPrefs.GetInt("survey_"+p.id,0)==1&&!surveyed.Contains(p))surveyed.Add(p);if(Vector2.Distance(new Vector2(walker.position.x,walker.position.z),new Vector2(p.x,-p.z))<9)Nearby=p.label+(surveyed.Contains(p)?" • visitado":" • investigar");}
   if(!riding&&Vector3.Distance(walker.position,scooter.position)<3.5f)Nearby="Scooter • montar";
   rain.transform.position=walker.position+Vector3.up*11;snow.transform.position=walker.position+Vector3.up*9;wet=Mathf.MoveTowards(wet,weather>0?.85f:0,dt*.12f);Shader.SetGlobalFloat("_WorldWet",wet);Shader.SetGlobalFloat("_WorldSnow",weather==2?.42f:0);sky.SetFloat("_Weather",weather);UpdateCamera();
  }
  void UpdateCamera(){cam.transform.position=walker.position+Vector3.up*(riding?1.38f:1.67f);cam.transform.rotation=Quaternion.Euler(pitch,yaw,0);}
  void UpdateLight(){float angle=(timeOfDay-6)*15;sun.transform.rotation=Quaternion.Euler(angle,125,0);float daylight=Mathf.Clamp01(Mathf.Sin(angle*Mathf.Deg2Rad)*1.7f+.08f);sun.intensity=daylight*2.1f;sun.color=Color.Lerp(new Color(1,.54f,.29f),new Color(1,.95f,.83f),daylight);RenderSettings.fogColor=Color.Lerp(new Color(.022f,.033f,.068f),new Color(.62f,.75f,.80f),daylight);sky.SetVector("_SunDir",-sun.transform.forward);sky.SetFloat("_Daylight",daylight);}
  void LateUpdate(){if(!walker)return;foreach(var b in foliage){Draw(b,false);if(b.lod)Draw(b,true);} }
  void Draw(DrawBatch b,bool low){int count=0;var p=cam.transform.position;var mesh=low?b.lod:b.mesh;for(int i=0;i<b.matrices.Length;i++){Vector3 pos=b.matrices[i].GetColumn(3);float d=(pos-p).sqrMagnitude;bool high=b.lod&&d<55*55;if(b.lod&&(low==high))continue;if(d>700*700)continue;if(mesh.vertexCount>2000&&d>115*115)continue;draws[count]=b.matrices[i];tints[count]=b.tint[i];count++;if(count==1023){Flush(mesh,b.mat,count);count=0;}}if(count>0)Flush(mesh,b.mat,count);}
  void Flush(Mesh mesh,Material mat,int n){block.Clear();block.SetVectorArray("_InstanceTint",tints);Graphics.DrawMeshInstanced(mesh,0,mat,draws,n,block,ShadowCastingMode.On,true,0,cam);}
  void OnDestroy(){if(cam&&cam.transform.parent==transform)cam.transform.SetParent(null);}
 }
}
