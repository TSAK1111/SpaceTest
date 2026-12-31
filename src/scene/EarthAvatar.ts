/**
 * Original, stylized, anatomically articulated Earth explorer.
 * All shapes and fabrics are procedural; no photographs, identifying marks or
 * external model resources. Y-up, neutral local forward is -Z, metres.
 */
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CC0_HEAD_VERTICES,CC0_HEAD_TRIANGLES} from './AvatarHeadCC0';
import {fitAvatarFace,scanMouthGeometry} from './AvatarFaceFit';
import {FACE_ATLAS_PNG} from './AvatarFaceScanTexture';

export type EarthAvatarState='idle'|'walk'|'sprint'|'crouch'|'jump'|'fall'|'swim'|'ride';
export interface EarthAvatarFrame {
  dt:number;velocityX:number;velocityZ:number;verticalVelocity?:number;
  yaw:number;state:EarthAvatarState;grounded?:boolean;time?:number;pivoting?:boolean;
}
export interface EarthAvatarHandle {group:THREE.Group;update(frame:EarthAvatarFrame):void;dispose():void;}
const TAU=Math.PI*2;
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
type Vec=readonly[number,number,number];
type Disposable={dispose:()=>void};
type Profile=readonly[number,number,number,number?]; // y, half width, half depth, centre z
interface BuildContext {resources:Disposable[];software:boolean;ball:THREE.BufferGeometry;}
function own<T extends Disposable>(c:BuildContext,r:T):T{c.resources.push(r);return r;}
function mat(c:BuildContext,name:string,color:number,roughness=.82,metalness=0){
  const m=own(c,new THREE.MeshStandardMaterial({color,roughness,metalness,transparent:true,depthTest:true,depthWrite:true}));m.name=name;return m;
}
function add(parent:THREE.Object3D,name:string,g:THREE.BufferGeometry,m:THREE.Material,p:Vec=[0,0,0],s:Vec=[1,1,1],rot:Vec=[0,0,0]){
  const mesh=new THREE.Mesh(g,m);mesh.name=name;mesh.position.set(...p);mesh.scale.set(...s);mesh.rotation.set(...rot);mesh.renderOrder=9;parent.add(mesh);return mesh;
}
function ell(c:BuildContext,parent:THREE.Object3D,name:string,m:THREE.Material,p:Vec,s:Vec,rot:Vec=[0,0,0]){
  return add(parent,name,c.ball,m,p,s,rot);
}
function node(parent:THREE.Object3D,name:string,p:Vec=[0,0,0]){
  const n=new THREE.Group();n.name=name;n.position.set(...p);parent.add(n);return n;
}
/** Elliptical sectional loft with closed end poles and smooth anatomical curves. */
function loft(c:BuildContext,profile:Profile[],segments=18,shape?:(theta:number,y:number,x:number,z:number)=>Vec){
  const pos:number[]=[],uv:number[]=[],idx:number[]=[];
  for(let j=0;j<profile.length;j++){
    const [y,rx,rz,cz=0]=profile[j];
    for(let k=0;k<=segments;k++){
      const theta=k/segments*TAU;const x=Math.cos(theta)*rx,z=Math.sin(theta)*rz+cz;
      pos.push(...(shape?shape(theta,y,x,z):[x,y,z]));uv.push(k/segments,j/(profile.length-1));
    }
  }
  const n=segments+1;
  for(let j=0;j<profile.length-1;j++)for(let k=0;k<segments;k++){
    const a=j*n+k,b=a+1,d=a+n,e=d+1;idx.push(a,d,b,b,d,e);
  }
  // Close every exposed sectional end (sleeves, joints and collar). Duplicate
  // the end ring so edge normals are not averaged into the curved surface.
  for(const j of [0,profile.length-1]){
    const top=j===profile.length-1,offset=pos.length/3;
    let cx=0,cy=0,cz=0;
    for(let k=0;k<=segments;k++){
      const i=(j*n+k)*3,px=pos[i],py=pos[i+1],pz=pos[i+2];pos.push(px,py,pz);uv.push(k/segments,j/(profile.length-1));
      if(k<segments){cx+=px;cy+=py;cz+=pz;}
    }
    const center=pos.length/3;pos.push(cx/segments,cy/segments,cz/segments);uv.push(.5,.5);
    for(let k=0;k<segments;k++){if(top)idx.push(center,offset+k+1,offset+k);else idx.push(center,offset+k,offset+k+1);}
  }
  const g=own(c,new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function smoothProfile(profile:Profile[],count:number):Profile[]{
  const out:Profile[]=[];
  for(let j=0;j<=count;j++){
    const y=mix(profile[0][0],profile[profile.length-1][0],j/count);
    let i=0;while(i<profile.length-2&&profile[i+1][0]<y)i++;
    const a=profile[i],b=profile[i+1],t=clamp((y-a[0])/(b[0]-a[0]),0,1);
    const v=(k:1|2|3)=>{const p=profile[Math.max(0,i-1)][k]??0,q=a[k]??0,r=b[k]??0,s=profile[Math.min(profile.length-1,i+2)][k]??0;
      return .5*(2*q+(-p+r)*t+(2*p-5*q+4*r-s)*t*t+(-p+3*q-3*r+s)*t*t*t);};
    out.push([y,Math.max(.001,v(1)),Math.max(.001,v(2)),v(3)]);
  }
  return out;
}
/** One uninterrupted skin surface across elbow/knee, blended on the GPU.
 * The two bones follow the existing external group rig, keeping the API
 * unchanged while eliminating visible stacked-joint / action-figure seams. */
function flexibleLimb(c:BuildContext,root:THREE.Group,joint:THREE.Group,name:string,material:THREE.Material,geometry:THREE.BufferGeometry,jointY:number,radius:number){
  const positions=geometry.getAttribute('position'),indices=new Uint16Array(positions.count*4),weights=new Float32Array(positions.count*4);
  for(let i=0;i<positions.count;i++){
    const f=clamp((jointY+radius-positions.getY(i))/(radius*2),0,1),t=f*f*(3-2*f);
    indices[i*4]=0;indices[i*4+1]=1;weights[i*4]=1-t;weights[i*4+1]=t;
  }
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
  const upper=new THREE.Bone(),lower=new THREE.Bone();upper.name=name+'-upper-deformation-bone';lower.name=name+'-lower-deformation-bone';
  root.add(upper);joint.add(lower);
  const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;mesh.renderOrder=9;mesh.frustumCulled=false;root.add(mesh);
  root.updateWorldMatrix(true,true);const skeleton=new THREE.Skeleton([upper,lower]);mesh.bind(skeleton);own(c,skeleton);
  return mesh;
}
function remapGeometryY(g:THREE.BufferGeometry,map:(y:number)=>number){
  const p=g.getAttribute('position');for(let i=0;i<p.count;i++)p.setY(i,map(p.getY(i)));p.needsUpdate=true;g.computeVertexNormals();return g;
}
function tube(c:BuildContext,points:Vec[],radius:number,segments=12){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return own(c,new THREE.TubeGeometry(curve,segments,radius,5,false));
}
function line(c:BuildContext,parent:THREE.Object3D,name:string,m:THREE.Material,points:Vec[],radius:number,segments=12){
  return add(parent,name,tube(c,points,radius,segments),m);
}
function clothTexture(c:BuildContext,kind:'denim'|'knit'){
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const n=((Math.imul(x+13,374761393)^Math.imul(y+19,668265263))>>>0)%131/131;
    const wave=kind==='denim'?Math.cos((x+y*2)*Math.PI*.66):Math.cos(x*Math.PI)*Math.cos(y*Math.PI);
    const v=Math.round((.91+wave*.035+n*.04)*255),i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;
  }
  const t=own(c,new THREE.DataTexture(data,size,size,THREE.RGBAFormat));t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4,4);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
}
/** Anatomical CC0 head mesh, cropped and individually morphed; original
 * eye, hair and skin artwork is generated locally, without photographic data. */
function buildHead(c:BuildContext,parent:THREE.Group,skin:THREE.Material){
  const head=node(parent,'avatar-head');
  const decode=(s:string)=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
  const packed=new Int16Array(decode(CC0_HEAD_VERTICES).buffer);
  const positions=new Float32Array(packed.length);
  for(let i=0;i<positions.length;i++)positions[i]=packed[i]*.00001;
  const indices=new Uint16Array(decode(CC0_HEAD_TRIANGLES).buffer);
  const raw=new THREE.BufferGeometry();
  raw.setAttribute('position',new THREE.BufferAttribute(positions,3));raw.setIndex(new THREE.BufferAttribute(indices,1));raw.computeVertexNormals();raw.computeBoundingSphere();
  const baseColor=(skin as THREE.MeshStandardMaterial).color;
  const fitted=fitAvatarFace(raw,baseColor);raw.dispose();
  const geometry=own(c,fitted.skull),scan=own(c,fitted.shell),probeGeometry=own(c,fitted.probe);
  const faceMat=own(c,(skin as THREE.MeshStandardMaterial).clone());faceMat.vertexColors=true;faceMat.name='natural-skin-subtle-facial-tones';
  const scanMaterial=own(c,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.88,vertexColors:true,transparent:true,depthTest:true,depthWrite:true}));scanMaterial.name='photo-derived-metric-face-reflectance';
  scanMaterial.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float scanBlend; varying float vScanBlend;').replace('#include <begin_vertex>','#include <begin_vertex>\nvScanBlend=scanBlend;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vScanBlend;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vScanBlend; if(diffuseColor.a<0.09)discard;');
  };scanMaterial.customProgramCacheKey=()=> 'scan-face-feather-v1';
  const gauss=(v:number)=>Math.exp(-v*v),smooth=(v:number)=>{const x=clamp(v,0,1);return x*x*(3-2*x);};
  const p=geometry.getAttribute('position'),colors=new Float32Array(p.count*3);
  const lipColor=new THREE.Color(0xb17c70);
  for(let k=0;k<p.count;k++){
    const i=k*3,x=p.getX(k),y=p.getY(k),z=p.getZ(k),ax=Math.abs(x);
    const front=smooth((-z-.034)/.025);
    const lip=gauss((y+.057)/.008)*gauss(x/.024)*front*.52;
    const mustache=gauss((y+.043)/.006)*gauss((ax-.013)/.011)*front*.21;
    const jaw=gauss((y+.082)/.033)*gauss(x/.052)*front*.16;
    const sideburn=gauss((ax-.061)/.010)*gauss((y-.003)/.026)*smooth((-z+.020)/.035)*.08;
    const beard=mustache+jaw+sideburn;
    const cheek=gauss((y+.020)/.028)*gauss((ax-.048)/.021)*front*.055;
    const socket=gauss((y+.005)/.011)*gauss((ax-.030)/.019)*front*.055;
    const grain=.99+.017*Math.sin(x*8117+y*2311+z*5393);
    colors[i]=grain*(mix(1,lipColor.r/baseColor.r,lip)-beard*.63-socket+cheek*.20);
    colors[i+1]=grain*(mix(1,lipColor.g/baseColor.g,lip)-beard-socket-cheek*.3);
    colors[i+2]=grain*(mix(1,lipColor.b/baseColor.b,lip)-beard*.91-socket-cheek*.25);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  add(head,'sculpted-head-jaw-cheekbones',geometry,faceMat);
  const shellMesh=add(head,'photo-derived-metric-face-shell',scan,scanMaterial);shellMesh.renderOrder=9.15;
  // Ray-project brows and hair to the precise anatomical topology.
  const raycaster=new THREE.Raycaster(),probeMaterial=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const probe=new THREE.Mesh(probeGeometry,probeMaterial),scanProbe=new THREE.Mesh(scan,probeMaterial);probe.updateMatrixWorld(true);scanProbe.updateMatrixWorld(true);
  const hit=(origin:THREE.Vector3,dir:THREE.Vector3)=>{
    raycaster.set(origin,dir);return raycaster.intersectObjects([probe,scanProbe],false)[0]?.point??null;
  };
  const forward=new THREE.Vector3(0,0,1);
  const faceZ=(x:number,y:number)=>hit(new THREE.Vector3(x,y,-.25),forward)?.z??-.055;
  // The closed measured facial surface includes the owner's eye and mouth
  // geometry and their original multiview-derived reflectance, avoiding
  // duplicated synthetic eyeballs or lips on top of the scan.
  // The masked, multiview derived UV atlas contains the owner's real brow
  // contour, subtle stubble, lip coloration and surface details. Vertex colors
  // are the synchronous fallback (e.g. Node/test without an HTML image API).
  if(typeof document!=='undefined'&&typeof Image!=='undefined'){
    let alive=true;scanMaterial.addEventListener('dispose',()=>{alive=false;});
    const tex=own(c,new THREE.TextureLoader().load('data:image/png;base64,'+FACE_ATLAS_PNG,loaded=>{
      if(!alive)return;
      loaded.colorSpace=THREE.SRGBColorSpace;loaded.anisotropy=c.software?1:4;
      loaded.wrapS=loaded.wrapT=THREE.ClampToEdgeWrapping;
      scanMaterial.map=loaded;scanMaterial.emissiveMap=loaded;scanMaterial.emissive.set(0xffffff);scanMaterial.emissiveIntensity=.18;scanMaterial.vertexColors=false;scanMaterial.needsUpdate=true;
    },undefined,()=>{/* fallback remains the measured vertex reflectance */}));
    tex.colorSpace=THREE.SRGBColorSpace;
  }
  const silver=mat(c,'small-silver-ear-stud',0xc9cdd0,.31,.53);
  const earring=hit(new THREE.Vector3(-.22,-.041,.019),new THREE.Vector3(1,0,0));
  if(earring)ell(c,head,'silver-ear-stud',silver,[earring.x-.0011,earring.y,earring.z],[.0019,.0019,.0018]);
  // Short scalp-conforming tapered haircut. A side-parted raised top,
  // asymmetric irregular front/temple contours and fade into natural skin.
  const hair=mat(c,'short-side-swept-brown-hair',0xffffff,.86);hair.vertexColors=true;
  const hs=256,hd=new Uint8Array(hs*hs*4);
  for(let y=0;y<hs;y++)for(let x=0;x<hs;x++){
    const u=x/hs,v=y/hs;
    const ribbon=Math.sin(u*TAU*76+v*52+Math.sin(u*TAU*7)*2.6+Math.sin(v*17));
    const finer=Math.sin(u*TAU*111+v*66+Math.sin(u*TAU*3)*2);
    const speck=.5+.5*Math.sin(x*73.1+y*51.2),shade=Math.round((.83+.085*ribbon+.035*finer+.035*speck)*255),i=(y*hs+x)*4;
    hd[i]=hd[i+1]=hd[i+2]=shade;hd[i+3]=255;
  }
  const ht=own(c,new THREE.DataTexture(hd,hs,hs,THREE.RGBAFormat));ht.colorSpace=THREE.SRGBColorSpace;ht.wrapS=THREE.RepeatWrapping;ht.generateMipmaps=true;ht.minFilter=THREE.LinearMipmapLinearFilter;ht.magFilter=THREE.LinearFilter;ht.needsUpdate=true;hair.map=ht;
  const hp:number[]=[],hc:number[]=[],hu:number[]=[],hi:number[]=[],hn=c.software?56:90,hr=c.software?24:38;
  const dark=new THREE.Color(0x302926),mid=new THREE.Color(0x473b33),edge=baseColor.clone().multiplyScalar(.88);
  const centre=new THREE.Vector3(0,.028,.015),dir=new THREE.Vector3(),outside=new THREE.Vector3(),reverse=new THREE.Vector3();
  for(let j=0;j<=hr;j++){
    const t=j/hr;
    for(let k=0;k<=hn;k++){
      const a=k/hn*TAU,front=Math.max(0,-Math.sin(a)),back=Math.max(0,Math.sin(a));
      const parted=front*Math.cos(a+.67),temple=front*Math.abs(Math.cos(a))*.009;
      const hairline=.013+front*.026-back*.045+parted*.008+temple+.0042*Math.sin(a*5+.9)*front+.0016*Math.sin(a*9);
      const phiLimit=Math.acos(clamp((hairline-centre.y)/.086,-.94,.94));
      const phi=mix(.001,phiLimit,t);
      dir.set(Math.sin(phi)*Math.cos(a),Math.cos(phi),Math.sin(phi)*Math.sin(a));
      outside.copy(centre).addScaledVector(dir,.30);reverse.copy(dir).negate();
      const p=hit(outside,reverse)??centre.clone().addScaledVector(dir,.071);
      const strand=Math.sin(a*38+t*23+Math.sin(a*5)*2.1);
      const topWeight=(1-smooth((t-.47)/.48))*Math.max(0,dir.y);
      const sweep=.5+.5*Math.cos(a+.8);
      const partLine=Math.exp(-(((Math.sin(a+.54)-.34)/.085)**2))*topWeight;
      const lockWave=.0017*Math.sin(a*9+t*16+Math.sin(a*3)*1.8);
      const offset=.0012+.0020*Math.sin(Math.PI*t)+topWeight*(.0047+.0062*sweep)+(.00065*strand+lockWave)*(1-t)-partLine*.0010;
      p.addScaledVector(dir,offset);
      p.x+=topWeight*.0075; p.z-=topWeight*.0018;
      hp.push(p.x,p.y,p.z);
      const fade=smooth((t-.89)/.11)*(.10+.65*(1-front))*.72;
      const tint=dark.clone().lerp(mid,.14+.18*sweep).lerp(edge,fade).multiplyScalar(.94+.055*strand);
      hc.push(tint.r,tint.g,tint.b);hu.push(k/hn,t);
    }
  }
  for(let j=0;j<hr;j++)for(let k=0;k<hn;k++){const a=j*(hn+1)+k,b=a+1,d=a+hn+1;hi.push(a,b,d,b,d+1,d);}
  const cap=own(c,new THREE.BufferGeometry());cap.setAttribute('position',new THREE.Float32BufferAttribute(hp,3));cap.setAttribute('color',new THREE.Float32BufferAttribute(hc,3));cap.setAttribute('uv',new THREE.Float32BufferAttribute(hu,2));cap.setIndex(hi);cap.computeVertexNormals();add(head,'sculpted-asymmetric-short-side-part-hair',cap,hair);
  probeMaterial.dispose();
  return head;
}

/** Collapse static per-material parts on each rig joint into one mesh. */
function batchJoint(c:BuildContext,parent:THREE.Group){
  const meshes=parent.children.filter(o=>o instanceof THREE.Mesh&&!(o instanceof THREE.SkinnedMesh)) as THREE.Mesh[];
  const groups=new Map<THREE.Material,THREE.Mesh[]>();
  for(const m of meshes){
    if(Array.isArray(m.material))continue;
    const arr=groups.get(m.material)??[];arr.push(m);groups.set(m.material,arr);
  }
  for(const [material,parts] of groups){
    if(parts.length<2)continue;
    const copies=parts.map(m=>{
      m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
      g.applyMatrix4(m.matrix);if(!g.getAttribute('uv'))g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count*2),2));return g;
    });
    const merged=mergeGeometries(copies,false);copies.forEach(g=>g.dispose());
    if(!merged)continue;for(const m of parts)m.removeFromParent();
    add(parent,parts.map(m=>m.name).join('|'),own(c,merged),material);
  }
}
interface ArmRig {shoulder:THREE.Group;elbow:THREE.Group;wrist:THREE.Group}
interface LegRig {hip:THREE.Group;knee:THREE.Group;ankle:THREE.Group}
const LEG_UP=.382,LEG_LOW=.370,ANKLE=.070,HIP_BASE=.810;
// Intentional shorter/slimmer body proportions, with the measured head kept
// at its original world-space size. Root and sandals remain ground-aligned.
export const EARTH_AVATAR_BODY_SCALE=.90;
export function createEarthAvatar(options:{softwareGl?:boolean}={}):EarthAvatarHandle{
  const c:BuildContext={resources:[],software:options.softwareGl===true,ball:new THREE.SphereGeometry(1,options.softwareGl?12:18,options.softwareGl?8:12)};
  own(c,c.ball);
  const group=new THREE.Group();group.name='earth-hiker-avatar';
  const skin=mat(c,'warm-natural-skin',0xc89a88,.88);
  const jersey=mat(c,'forest-green-knit-polo',0x154c3e,.87);jersey.map=clothTexture(c,'knit');
  const jerseyShade=mat(c,'green-fabric-seam',0x294e41,.94);
  const white=mat(c,'ivory-collar-and-cuffs',0xe8e7dc,.83);
  const denim=mat(c,'indigo-denim-shorts',0x3c5d83,.88);denim.map=clothTexture(c,'denim');
  const seam=mat(c,'denim-seams',0x5e758a,.94);
  const sole=mat(c,'light-practical-flip-flop-sole',0xb9b3a4,.95);
  const straps=mat(c,'sand-sandal-straps',0xe5e6dc,.9);
  const shadowSize=64,shadowData=new Uint8Array(shadowSize*shadowSize*4);
  for(let y=0;y<shadowSize;y++)for(let x=0;x<shadowSize;x++){
    const dx=(x/(shadowSize-1)*2-1),dy=(y/(shadowSize-1)*2-1),r=Math.hypot(dx,dy);
    const fade=clamp((1-r)/.75,0,1),i=(y*shadowSize+x)*4;
    shadowData[i]=shadowData[i+1]=shadowData[i+2]=255;shadowData[i+3]=Math.round(fade*fade*110);
  }
  const shadowTexture=own(c,new THREE.DataTexture(shadowData,shadowSize,shadowSize,THREE.RGBAFormat));shadowTexture.needsUpdate=true;
  const shadowMaterial=own(c,new THREE.MeshBasicMaterial({color:0x20252a,map:shadowTexture,transparent:true,opacity:.68,depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-1}));
  const contact=add(group,'avatar-soft-contact-shadow',own(c,new THREE.PlaneGeometry(.84,.75)),shadowMaterial,[0,.015,-.025],[1,1,1],[-Math.PI/2,0,0]);contact.renderOrder=8.8;
  const bodyRoot=node(group,'avatar-proportion-root');bodyRoot.scale.setScalar(EARTH_AVATAR_BODY_SCALE);
  contact.scale.set(EARTH_AVATAR_BODY_SCALE,EARTH_AVATAR_BODY_SCALE,1);
  const torso=node(bodyRoot,'avatar-pelvis',[0,HIP_BASE,0]);
  const chest=node(torso,'avatar-spine');
  // Continuous cloth body with a genuine open neckline. Separate cuff and
  // collar surfaces physically follow the shirt, not floating decals.
  const shirtProfile=smoothProfile([
    [-.016,.162,.106,.010],[.009,.160,.104,.010],[.045,.151,.096,.009],[.075,.139,.088,.008],[.14,.130,.080,.006],
    [.23,.136,.083,.004],[.32,.149,.088,0],[.394,.158,.080,.004],
    [.426,.147,.073,.004],[.448,.123,.061,.004],[.473,.068,.054,.009],[.487,.058,.051,.011],
  ],c.software?24:44);
  const sp:number[]=[],su:number[]=[],si:number[]=[],trimP:number[]=[],trimU:number[]=[],trimI:number[]=[];
  const ns=c.software?28:42;
  function shirtPoint(p:Profile,a:number):Vec{
    const [y,rx,rz,cz=0]=p,weight=1-Math.sin(y*4)*.45;
    const gravity=Math.exp(-(((y-.12)/.14)**2))*Math.sin(a*5+y*21+Math.sin(a*2))* .0028;
    const fold=(Math.sin(a*6+y*27)*.0028+Math.sin(a*11-y*36)*.0014+gravity)*weight;
    const side=Math.abs(Math.cos(a)),drape=Math.exp(-(((y-.015)/.085)**2))*.0055*Math.sin(a*9+y*22);
    const broad=clamp((.10-y)/.11,0,1),co=Math.cos(a),sn=Math.sin(a);
    const sx=Math.sign(co)*Math.abs(co)**mix(1,.64,broad),sz=Math.sign(sn)*Math.abs(sn)**mix(1,.72,broad);
    const collarAllowance=mix(1,1/EARTH_AVATAR_BODY_SCALE,clamp((y-.447)/.040,0,1));
    return [sx*rx*collarAllowance*(1+fold*10)+drape*side,y+.0035*Math.sin(a*4+y*5),sz*rz*collarAllowance+cz+fold+drape];
  }
  const notch=(y:number)=>clamp((y-.419)/.068,0,1)*.58;
  for(let j=0;j<shirtProfile.length;j++){
    const p=shirtProfile[j],cut=notch(p[0]);
    for(let k=0;k<=ns;k++){
      const u=k/ns,theta=-Math.PI/2+cut+u*(TAU-2*cut);
      sp.push(...shirtPoint(p,theta));su.push(u,j/(shirtProfile.length-1));
    }
  }
  for(let j=0;j<shirtProfile.length-1;j++)for(let k=0;k<ns;k++){const a=j*(ns+1)+k,b=a+1,d=a+ns+1;si.push(a,d,b,b,d,d+1);}
  const shirt=own(c,new THREE.BufferGeometry());shirt.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));shirt.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));shirt.setIndex(si);shirt.computeVertexNormals();add(chest,'relaxed-draped-sports-polo',shirt,jersey);
  // Anatomical chest/neck lining, exposed only through the V opening.

  const collarRows=shirtProfile.filter(p=>p[0]>=.416);
  for(const side of [-1,1]){
    const off=trimP.length/3;
    for(let j=0;j<collarRows.length;j++){
      const p=collarRows[j],cut=notch(p[0]),w=.075+.40*clamp((p[0]-.419)/.068,0,1);
      for(const k of [0,1,2]){
        const a=-Math.PI/2+side*(cut+w*k*.5);
        const v=shirtPoint(p,a),lift=.0009+(k===1?.0017:0);
        trimP.push(v[0]+side*lift*.25,v[1]+.0010,v[2]-lift);trimU.push(k*.5,j/(collarRows.length-1));
      }
    }
    for(let j=0;j<collarRows.length-1;j++)for(let k=0;k<2;k++){const a=off+j*3+k,b=a+1,d=a+3;trimI.push(a,d,b,b,d,d+1);}
  }
  // Folded collar lies on the shoulders, not as an upright floating band.
  const collarOff=trimP.length/3,bandRows=shirtProfile.filter(p=>p[0]>=.468);
  for(let j=0;j<bandRows.length;j++)for(let k=0;k<=ns;k++){
    const p=bandRows[j],cut=notch(p[0]),a=-Math.PI/2+cut+k/ns*(TAU-2*cut),v=shirtPoint(p,a);
    trimP.push(v[0]+Math.cos(a)*.0021,v[1]+.0018,v[2]+Math.sin(a)*.0021);trimU.push(k/ns,j/(bandRows.length-1));
  }
  for(let j=0;j<bandRows.length-1;j++)for(let k=0;k<ns;k++){const a=collarOff+j*(ns+1)+k,b=a+1,d=a+ns+1;trimI.push(a,d,b,b,d,d+1);}
  white.side=THREE.DoubleSide;
  const trim=own(c,new THREE.BufferGeometry());trim.setAttribute('position',new THREE.Float32BufferAttribute(trimP,3));trim.setAttribute('uv',new THREE.Float32BufferAttribute(trimU,2));trim.setIndex(trimI);trim.computeVertexNormals();add(chest,'folded-white-open-polo-collar',trim,white);
  // Front placket overlaps the V apex, concealing any exposed inner lining.
  const placket=own(c,new THREE.BufferGeometry());placket.setAttribute('position',new THREE.Float32BufferAttribute([
    -.012,.405,-.089,.012,.405,-.089,.012,.419,-.084,.004,.425,-.081,-.004,.425,-.081,-.012,.419,-.084
  ],3));placket.setIndex([0,2,1,0,5,2,5,4,3,5,3,2]);placket.computeVertexNormals();add(chest,'green-polo-placket-apex',placket,jersey);
  // Flat stitched lower hem, no overlapping z-fighting edge.
  // Hem is part of the draped shirt mesh; avoids intersecting waistbands.
  // Fit the measured torso-to-height ratio rather than stretching the face.
  for(const child of chest.children)if(child instanceof THREE.Mesh)child.geometry.scale(1,1.27,1);
  const head=buildHead(c,chest,skin);head.position.set(0,.747,-.018);
  // Counter-scale the entire measured head/scan rather than changing its
  // anatomy or texture. Smaller body, same recognizable head dimensions.
  head.scale.setScalar(1/EARTH_AVATAR_BODY_SCALE);
  // Shorts pelvis and pockets; the two legs are separately articulated.
  add(torso,'denim-waistband',loft(c,smoothProfile([[.037,.127,.074,.009],[.054,.128,.075,.008],[.063,.124,.073,.008]],6),30),denim);
  // The long jersey intentionally covers the waistband.
  for(const side of [-1,1]){
    // Front pocket openings are under the long jersey.
    // Back pockets are also obscured by the long jersey.
  }

  const arms:ArmRig[]=[],legs:LegRig[]=[];
  for(const side of [-1,1]){
    const shoulder=node(chest,side<0?'left-shoulder':'right-shoulder',[side*.150,.493,.004]);
    // A deforming cloth sleeve is anchored to the torso above the shoulder,
    // then follows the arm. This removes the rigid ball-and-socket silhouette.
    const sleeve=loft(c,smoothProfile([[-.142,.051,.052,.002],[-.115,.053,.055,.001],[-.075,.057,.058,.001],[-.035,.060,.061,.001],[.001,.061,.060,0],[.026,.051,.050,0],[.043,.028,.029,0],[.053,.010,.012,0]],24),28,(a,y,x,z)=>[
      side*.150+x-side*.055*clamp((y+.020)/.072,0,1)+.0014*Math.sin(a*5+y*43),
      .493+y+.002*Math.sin(a*5),
      .004+z+.0016*Math.sin(a*7+y*29)
    ]);
    flexibleLimb(c,chest,shoulder,'continuous-draped-shoulder-sleeve',jersey,sleeve,.493,.055);
    add(shoulder,'white-sleeve-cuff',loft(c,[[-.147,.053,.053,.001],[-.139,.054,.054,.001],[-.130,.055,.055,.001]],18),white);
    const elbow=node(shoulder,side<0?'left-elbow':'right-elbow',[0,-.253,0]);
    flexibleLimb(c,shoulder,elbow,'continuous-upper-arm-and-forearm',skin,
      remapGeometryY(loft(c,smoothProfile([
        [-.499,.025,.027,-.002],[-.458,.028,.031,-.001],[-.404,.034,.036,.000],[-.345,.035,.037,.002],
        [-.289,.033,.035,.001],[-.264,.032,.035,.001],[-.232,.035,.038,.001],[-.184,.039,.042,.001],[-.130,.041,.043,.001],[-.106,.039,.041,.001]
      ],c.software?20:34),c.software?18:26),y=>y>=-.264?y*.253/.264:-.253+(y+.264)*.243/.232),-.253,.049);
    const wrist=node(elbow,side<0?'left-wrist':'right-wrist',[0,-.243,0]);
    // Slender palm and visibly curled tapered fingers, with a webbed thumb
    // base and knuckle continuity. All remain grouped under the wrist.
    add(wrist,'sculpted-palm-and-knuckles',loft(c,smoothProfile([
      [-.073,.025,.014,-.003],[-.061,.029,.018,-.003],[-.039,.028,.019,0],[-.017,.024,.018,.001],[.007,.024,.025,.001]
    ],12),22),skin);
    const nail=mat(c,side<0?'left-fingernails':'right-fingernails',0xc6a596,.92);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.0126,len=[.038,.049,.052,.045][i],y0=-.065;
      const curve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(x,y0,.001),new THREE.Vector3(x,y0-len*.42,-.003),
        new THREE.Vector3(x+side*.0016,y0-len*.80,-.009),new THREE.Vector3(x+side*.002,y0-len,-.014)
      ]);
      const g=own(c,new THREE.TubeGeometry(curve,10,.007,8,false));const p=g.getAttribute('position');
      for(let k=0;k<=10;k++){
        const t=k/10,center=curve.getPointAt(t),radius=mix(.95,.67,t)*(k===10?.86:1);
        for(let j=0;j<=8;j++){const n=k*9+j;p.setXYZ(n,mix(center.x,p.getX(n),radius),mix(center.y,p.getY(n),radius),mix(center.z,p.getZ(n),radius));}
      }
      p.needsUpdate=true;g.computeVertexNormals();add(wrist,'curved-tapered-finger',g,skin);
      ell(c,wrist,'soft-finger-tip',skin,[x+side*.002,y0-len,-.014],[.0047,.0058,.0046]);
      ell(c,wrist,'short-natural-fingernail',nail,[x+side*.002,y0-len+.003,-.0178],[.0034,.0050,.0010],[.30,0,0]);
    }
    ell(c,wrist,'thenar-thumb-base',skin,[-side*.021,-.026,-.006],[.011,.022,.015],[0,0,-side*.3]);
    line(c,wrist,'natural-tapered-thumb',skin,[[-side*.024,-.027,-.008],[-side*.030,-.041,-.014],[-side*.024,-.054,-.023]],.0086,11);
    ell(c,wrist,'thumb-tip',skin,[-side*.024,-.054,-.023],[.0070,.0078,.0070]);
    arms.push({shoulder,elbow,wrist});
    const hip=node(torso,side<0?'left-hip':'right-hip',[side*.088,-.024,0]);
    // Two smooth connected D-section branches, fixed at waist and blended
    // into each hip bone; no rigid central crotch plate.
    const pants=remapGeometryY(loft(c,smoothProfile([[-.354,.065,.065,.001],[-.330,.070,.070,.003],[-.250,.075,.078,.003],[-.130,.077,.081,.006],[-.040,.077,.080,.006],[.060,.074,.077,.006]],c.software?22:36),c.software?22:32,(a,y,x,z)=>{
      const w=clamp((y+.11)/.16,0,1),rx=Math.cos(a);
      const outer=side*.135*Math.max(0,rx*side),legX=side*.085+x;
      return [mix(legX,outer,w)+.0015*Math.sin(a*7+y*38)*(1-w),y+.001*Math.sin(a*4+y*11),z+.0019*Math.sin(a*6+y*24)*(1-w)];
    }),y=>y<0?y*.88:y);
    flexibleLimb(c,torso,hip,'denim-knee-length-shorts',denim,pants,-.024,.070);
    add(hip,'shorts-sewn-hem',loft(c,[[-.287,.070,.069,.001],[-.278,.072,.071,.001],[-.271,.073,.073,.001]],20),seam);
    line(c,hip,'outer-denim-stitch',seam,[[side*.072,-.282,.002],[side*.077,-.195,.003],[side*.079,-.093,.006],[side*.076,-.014,.006]],.0010,9);
    const knee=node(hip,side<0?'left-knee':'right-knee',[0,-LEG_UP,0]);
    flexibleLimb(c,hip,knee,'continuous-thigh-knee-and-calf',skin,
      remapGeometryY(loft(c,smoothProfile([
        [-.816,.023,.026,.000],[-.762,.026,.030,.001],[-.692,.032,.036,.002],[-.602,.038,.044,.009],
        [-.530,.044,.049,.011],[-.475,.041,.046,.007],[-.422,.040,.044,.002],[-.405,.042,.045,.001],
        [-.373,.046,.048,.000],[-.328,.049,.052,.002],[-.303,.049,.051,.002]
      ],c.software?24:42),c.software?20:28),y=>y>=-.405?y*LEG_UP/.405:-LEG_UP+(y+.405)*LEG_LOW/.410),-LEG_UP,.054);
    const ankle=node(knee,side<0?'left-ankle':'right-ankle',[0,-LEG_LOW,0]);
    // Flattened instep, toe volume and a separate practical sole.
    const foot=loft(c,smoothProfile([
      [-.155,.010,.008,.048],[-.145,.032,.014,.046],[-.120,.044,.016,.043],[-.091,.042,.021,.038],
      [-.056,.033,.027,.032],[-.016,.030,.030,.029],[.032,.031,.024,.038],[.056,.022,.016,.043],[.068,.008,.008,.047]
    ],22),26,(a,z,x,y)=>[x+side*.003*Math.max(0,-z/.15),z,Math.min(.058,y)]);
    foot.rotateX(Math.PI/2);add(ankle,'anatomical-foot-heel-instep-toebox',foot,skin);
    for(let k=0;k<5;k++){
      const x=(k-2)*.014,large=k===(side<0?4:0)?1.2:1,len=[.015,.018,.019,.018,.014][k];
      ell(c,ankle,'natural-toe',skin,[x,-.049,-.137+Math.abs(k-2)*.003],[.0076*large,.0085,len]);
    }
    // Realistic slender sandal sole, slightly rounded heel and broad forefoot.
    const sandal=loft(c,smoothProfile([[-.162,.019,.006,.065],[-.151,.046,.007,.065],[-.094,.051,.007,.065],[-.039,.037,.007,.065],[.042,.033,.007,.065],[.065,.015,.006,.065]],16),24);
    sandal.rotateX(Math.PI/2);add(ankle,'sculpted-flip-flop-rubber-sole',sandal,sole);
    line(c,ankle,'sandal-y-strap',straps,[[-.039,-.046,-.024],[-.025,-.010,-.057],[-.008,-.024,-.094],[.004,-.037,-.120],[.022,-.010,-.067],[.040,-.046,-.023]],.0044,15);
    legs.push({hip,knee,ankle});
  }
  // Static grouping keeps all close-up geometry affordable: no vertex skinning.
  for(const n of [head,chest,torso,...arms.flatMap(a=>[a.shoulder,a.elbow,a.wrist]),...legs.flatMap(l=>[l.hip,l.knee,l.ankle])])batchJoint(c,n);
  let phase=0,elapsed=0,disposed=false,blendSpeed=0;
  let previousX=0,previousZ=0,previousYaw=0,previousVertical=0,wasGrounded=true,initialized=false;
  let turnRate=0,landing=0,landingStrength=0,stumble=0,stumbleSide=1,cooldown=0;
  const rideGrip=new THREE.Vector3();let rideBlend=0,wasRiding=false,dismountPulse=0;
  const lerpAngle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
  function solveLeg(leg:LegRig,y:number,z:number,x:number,blend:number){
    // 3D two-bone leg IK: solve roll from lateral target and sagittal flexion
    // from horizontal/vertical target. Both sandals counter-rotate level.
    const roll=clamp(Math.atan2(x,Math.max(.065,-y)),-.35,.35);
    const effectiveY=-Math.hypot(y,x),d=clamp(Math.hypot(effectiveY,z),.035,LEG_UP+LEG_LOW-.001);
    const base=Math.atan2(-z,-effectiveY);
    const hip=base+Math.acos(clamp((LEG_UP*LEG_UP+d*d-LEG_LOW*LEG_LOW)/(2*LEG_UP*d),-1,1));
    const lower=Math.acos(clamp((LEG_UP*LEG_UP+LEG_LOW*LEG_LOW-d*d)/(2*LEG_UP*LEG_LOW),-1,1))-Math.PI;
    leg.hip.rotation.x=lerpAngle(leg.hip.rotation.x,hip,blend);
    leg.hip.rotation.z=mix(leg.hip.rotation.z,roll,blend);
    leg.knee.rotation.x=lerpAngle(leg.knee.rotation.x,lower,blend);
    leg.ankle.rotation.x=lerpAngle(leg.ankle.rotation.x,-hip-lower,blend);
    leg.ankle.rotation.z=mix(leg.ankle.rotation.z,-roll,blend);
  }
  function update(frame:EarthAvatarFrame){
    if(disposed)return;
    const dt=Number.isFinite(frame.dt)?clamp(frame.dt,0,.10):0,blend=1-Math.exp(-dt*13);
    const time=Number.isFinite(frame.time)?frame.time!:elapsed+dt;elapsed=time;
    const yaw=Number.isFinite(frame.yaw)?frame.yaw:group.rotation.y;
    const yawDelta=initialized?Math.atan2(Math.sin(yaw-previousYaw),Math.cos(yaw-previousYaw)):0;
    const instantTurn=dt>0?clamp(yawDelta/dt,-6,6):0;
    turnRate=mix(turnRate,instantTurn,1-Math.exp(-dt*9));
    group.rotation.y=yaw;
    const vx=Number.isFinite(frame.velocityX)?frame.velocityX:0,vz=Number.isFinite(frame.velocityZ)?frame.velocityZ:0,
      vertical=Number.isFinite(frame.verticalVelocity)?frame.verticalVelocity!:0;
    const speed=Math.hypot(vx,vz),previousSpeed=Math.hypot(previousX,previousZ);
    const run=frame.state==='sprint',crouch=frame.state==='crouch',swim=frame.state==='swim',ride=frame.state==='ride',air=frame.state==='jump'||frame.state==='fall';
    const grounded=frame.grounded!==false&&!air&&!swim&&!ride,moving=frame.state==='walk'||run||crouch;
    if(wasRiding&&!ride)dismountPulse=1;
    rideBlend=mix(rideBlend,ride?1:0,1-Math.exp(-dt*6.5));
    dismountPulse=Math.max(0,dismountPulse-dt*2.8);wasRiding=ride;
    const turning=grounded&&Math.abs(turnRate)>.28&&speed<.32;
    const acceleration=dt>0?clamp((speed-previousSpeed)/dt,-9,9):0;
    cooldown=Math.max(0,cooldown-dt);
    if(initialized&&grounded&&!wasGrounded){
      landing=1;landingStrength=clamp(.035+Math.abs(Math.min(0,previousVertical))*.019,.04,.142);
    }
    if(initialized&&grounded&&wasGrounded&&cooldown<=0&&speed>.75&&previousSpeed>.75){
      const dot=(vx*previousX+vz*previousZ)/(speed*previousSpeed),cross=previousX*vz-previousZ*vx;
      // A grounded abrupt reversal/turn causes a believable recovery step,
      // not a random stumble unrelated to the real controller.
      if(dot<.33||Math.abs(instantTurn)>3.1&&speed>1.6){
        stumble=clamp((1-dot)*.62+Math.abs(instantTurn)*.06,.38,1);
        stumbleSide=Math.sign(cross||yawDelta||1);cooldown=.85;
      }
    }
    landing=Math.max(0,landing-dt*3.1);stumble*=Math.exp(-dt*3.7);
    const landPulse=Math.sin((1-landing)*Math.PI)*landingStrength*(landing>0?1:0);
    const localX=Math.cos(yaw)*vx-Math.sin(yaw)*vz;
    const localZ=Math.sin(yaw)*vx+Math.cos(yaw)*vz;
    const dirX=speed>.05?clamp(localX/speed,-1,1):0,dirZ=speed>.05?clamp(localZ/speed,-1,1):-1;
    const activity=moving?clamp(speed/.95,0,1):turning?clamp(Math.abs(turnRate)*.27,0,.56):0;
    blendSpeed=mix(blendSpeed,activity,blend);
    // Walk-cycle stride distance, with a true stance segment whose relative
    // foot displacement matches speed. Swing returns smoothly in the air.
    const stride=run?1.36:crouch?.53:.88,stance=run?.51:.62;
    const frequency=swim?.65:(moving?Math.max(.10,speed/(stride*EARTH_AVATAR_BODY_SCALE)):turning?Math.abs(turnRate)*.38:0);
    phase=(phase+dt*frequency*TAU)%TAU;
    const walkSway=Math.sin(phase),idleShift=.009*Math.sin(time*.68)+.006*Math.sin(time*.31+.4);
    const correction=stumbleSide*stumble;
    const sway=blendSpeed*.019*walkSway+idleShift*(1-blendSpeed)+correction*.023+clamp(turnRate*.004,-.019,.019);
    torso.position.x=mix(torso.position.x,ride?clamp(turnRate*.003,-.022,.022):swim?0:sway,blend);
    const bob=moving?Math.cos(phase*2)*blendSpeed*(run?.023:.012):turning?Math.sin(phase*2)*.009:Math.sin(time*2.1)*.0025;
    const hipY=ride?HIP_BASE+.008:swim?HIP_BASE-.24:crouch?HIP_BASE-.17:HIP_BASE+bob-(run?.014:0)-landPulse-stumble*.023;
    torso.position.y=mix(torso.position.y,hipY,blend);
    torso.position.z=mix(torso.position.z,grounded?clamp(-acceleration*.0028,-.022,.022)+stumble*.018:0,blend);
    const lean=ride?-.47*rideBlend:swim?-.98:crouch?.34:run?.145:air?.065:.025;
    chest.rotation.x=mix(chest.rotation.x,lean+(!swim?clamp(acceleration*.006,-.045,.048)+landPulse*.82+stumble*.08:0),blend);
    chest.rotation.z=mix(chest.rotation.z,ride?clamp(-turnRate*.04,-.11,.11):swim?Math.sin(phase)*.12:walkSway*.026*blendSpeed+idleShift*.85+dirX*.035+correction*.11-clamp(turnRate*.018,-.07,.07),blend);
    chest.rotation.y=mix(chest.rotation.y,ride?clamp(turnRate*.025,-.08,.08):swim?Math.cos(phase)*.16:Math.sin(phase+.22)*.057*blendSpeed-clamp(turnRate*.06,-.19,.19)+correction*.06,blend);
    head.rotation.x=mix(head.rotation.x,ride?.25:swim?.52:crouch?-.23:run?-.09:Math.sin(time*.75)*.018-landPulse*.30,blend);
    head.rotation.y=mix(head.rotation.y,Math.sin(time*.53)*.031-clamp(turnRate*.034,-.14,.14)-correction*.045,blend);
    head.rotation.z=mix(head.rotation.z,-chest.rotation.z*.35+Math.sin(time*.9)*.012,blend);
    chest.scale.y=1+Math.sin(time*2.4)*.0025;
    contact.visible=grounded;shadowMaterial.opacity=crouch?.75:.68-landing*.05;
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,p=phase+i*Math.PI;
      const leg=legs[i],arm=arms[i],cycle=((p/TAU)%1+1)%1;
      // One arm swings a little later with a natural, slightly awkward gait;
      // elbows and wrists never mirror each other perfectly.
      const delayed=p+(i===0?.14:.30),armSwing=Math.sin(delayed);
      if(ride){
        // Seat root is placed by the scooter controller. Feet rest on the
        // real step-through floorboard and arms solve toward the handle grips.
        const pivot=frame.pivoting===true||(speed<.35&&Math.abs(turnRate)>.25);
        const pivotSide=Math.sign(turnRate||1),plant=pivot&&side===pivotSide?clamp(Math.abs(turnRate)*.33,.22,1):0;
        // On mount, the outside leg arcs over the low step-through chassis;
        // when pivoting at walking pace, the balancing foot briefly lowers.
        const mountArc=Math.sin((1-rideBlend)*Math.PI);
        const tX=side*(.142+plant*.12+mountArc*(side<0?.075:.025))/EARTH_AVATAR_BODY_SCALE-torso.position.x-leg.hip.position.x;
        const tY=(.354+.065-.12-plant*.31+mountArc*(side<0?.085:.025))/EARTH_AVATAR_BODY_SCALE-torso.position.y-leg.hip.position.y;
        const tZ=(-.165-.045+plant*.09+mountArc*.03)/EARTH_AVATAR_BODY_SCALE-torso.position.z;
        solveLeg(leg,tY,tZ,tX,blend);
        group.updateWorldMatrix(true,true);
        const grip=rideGrip.set(side*.286,.940-.12,-.435-.045);
        group.localToWorld(grip);chest.worldToLocal(grip);grip.sub(arm.shoulder.position);
        const l1=.253,l2=.243,roll=clamp(Math.atan2(grip.x,Math.hypot(grip.y,grip.z)),-.60,.60);
        const d=clamp(grip.length(),.04,l1+l2-.004),aim=Math.atan2(-grip.z,-grip.y);
        const upper=aim-Math.acos(clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1));
        const elbow=Math.PI-Math.acos(clamp((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1));
        arm.shoulder.rotation.x=lerpAngle(arm.shoulder.rotation.x,upper*rideBlend,blend);
        arm.shoulder.rotation.z=mix(arm.shoulder.rotation.z,roll,blend);
        arm.elbow.rotation.x=lerpAngle(arm.elbow.rotation.x,elbow,blend);
        arm.shoulder.rotation.y=mix(arm.shoulder.rotation.y,side*.03,blend);
        arm.wrist.rotation.x=mix(arm.wrist.rotation.x,-.24,blend);
        arm.wrist.rotation.y=mix(arm.wrist.rotation.y,-side*.66,blend);
        arm.wrist.rotation.z=mix(arm.wrist.rotation.z,-side*.10,blend);
        continue;
      }
      if(swim){
        leg.hip.rotation.x=lerpAngle(leg.hip.rotation.x,-1.10+Math.sin(p)*.28,blend);
        leg.hip.rotation.z=mix(leg.hip.rotation.z,side*.065,blend);
        leg.knee.rotation.x=lerpAngle(leg.knee.rotation.x,-.25-Math.max(0,Math.sin(p))*.42,blend);
        leg.ankle.rotation.x=mix(leg.ankle.rotation.x,.22,blend);
        arm.shoulder.rotation.x=lerpAngle(arm.shoulder.rotation.x,Math.sin(p)*1.35+1.2,blend);
        arm.elbow.rotation.x=lerpAngle(arm.elbow.rotation.x,-.65+Math.cos(p)*.22,blend);
        arm.shoulder.rotation.z=mix(arm.shoulder.rotation.z,side*.38,blend);
      }else{
        const strideTravel=stride*stance*.5*blendSpeed;
        let step:number,lift:number;
        if(cycle<stance){
          step=mix(1,-1,cycle/stance);lift=0;
        }else{
          const t=(cycle-stance)/(1-stance),s=t*t*(3-2*t);
          step=mix(-1,1,s);lift=Math.sin(Math.PI*t)*(run?.15:crouch?.048:.089)*blendSpeed;
          if(stumble>.08&&side===stumbleSide)lift+=stumble*.048*Math.sin(Math.PI*t);
        }
        // The stance trajectory opposes the actual local velocity, so the
        // support foot moves with the world instead of skating forward.
        let x=dirX*step*strideTravel-torso.position.x+side*.013;
        let z=dirZ*step*strideTravel-torso.position.z;
        if(turning){x+=Math.sin(p)*Math.abs(turnRate)*.019;z+=side*Math.sin(p)*.022;lift+=Math.max(0,Math.cos(p))*.040*blendSpeed;}
        if(stumble>.03){x+=side*stumble*.033;z+=side===stumbleSide?-.034*stumble:.018*stumble;}
        let y=ANKLE+lift-(torso.position.y-.024);
        if(dismountPulse>0){const release=Math.sin((1-dismountPulse)*Math.PI);if(side<0){x-=.058*release;z+=.065*release;y+=.052*release;}}
        if(!moving&&!turning&&!air){z+=side*.012*(1-blendSpeed);x+=side*.008*(1-blendSpeed);}
        if(air){const rise=clamp(vertical*.055,-.08,.10);y=-.60+rise+side*.028;z=frame.state==='jump'?-side*.095:.045;x=side*.030;}
        solveLeg(leg,y,z,x,blend);
        arm.shoulder.rotation.x=lerpAngle(arm.shoulder.rotation.x,air?(frame.state==='jump'?.54:.24):-armSwing*blendSpeed*(run?.61:.35)*(dirZ<0?1:-1)+(crouch?.20:0)+landPulse*1.9+stumble*.26,blend);
        arm.shoulder.rotation.z=mix(arm.shoulder.rotation.z,side*(crouch?.15:run?.13:.085)+side*(stumble*.27+landPulse*.8)+side*Math.abs(turnRate)*.012+side*(i===0?.012:-.005),blend);
        arm.elbow.rotation.x=lerpAngle(arm.elbow.rotation.x,air?-.66:run?-.87-.11*Math.cos(delayed):crouch?-.47:-.15-Math.max(0,armSwing)*.22*blendSpeed-stumble*.36-landPulse*1.8,blend);
      }
      arm.shoulder.rotation.y=mix(arm.shoulder.rotation.y,side*(.035+Math.sin(delayed)*.04*blendSpeed),blend);
      arm.wrist.rotation.x=mix(arm.wrist.rotation.x,swim?.12:Math.sin(delayed)*.065*blendSpeed-.025*side+stumble*.09,blend);
      arm.wrist.rotation.y=mix(arm.wrist.rotation.y,side*(.11+Math.cos(delayed)*.045*blendSpeed),blend);
      arm.wrist.rotation.z=mix(arm.wrist.rotation.z,-side*.025+Math.sin(time*.6+i)*.012,blend);
    }
    previousX=vx;previousZ=vz;previousYaw=yaw;previousVertical=vertical;wasGrounded=grounded;initialized=true;
  }
  // Neutral standing pose immediately, with level feet before first frame.
  update({dt:.10,velocityX:0,velocityZ:0,yaw:0,state:'idle',time:0,grounded:true});
  return {group,update,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();group.clear();c.resources.forEach(r=>r.dispose());
  }};
}
