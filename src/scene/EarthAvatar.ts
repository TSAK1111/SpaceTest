/**
 * Original, stylized, anatomically articulated Earth explorer.
 * All shapes and fabrics are procedural; no photographs, identifying marks or
 * external model resources. Y-up, neutral local forward is -Z, metres.
 */
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CC0_HEAD_VERTICES,CC0_HEAD_TRIANGLES} from './AvatarHeadCC0';

export type EarthAvatarState='idle'|'walk'|'sprint'|'crouch'|'jump'|'fall'|'swim';
export interface EarthAvatarFrame {
  dt:number;velocityX:number;velocityZ:number;verticalVelocity?:number;
  yaw:number;state:EarthAvatarState;grounded?:boolean;time?:number;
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
  const geometry=own(c,new THREE.BufferGeometry());
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const faceMat=own(c,(skin as THREE.MeshStandardMaterial).clone());faceMat.vertexColors=true;faceMat.name='natural-skin-subtle-facial-tones';
  const gauss=(v:number)=>Math.exp(-v*v),smooth=(v:number)=>{const x=clamp(v,0,1);return x*x*(3-2*x);};
  const colors=new Float32Array(positions.length);
  const lipColor=new THREE.Color(0xb17c70),baseColor=(skin as THREE.MeshStandardMaterial).color;
  for(let i=0;i<positions.length;i+=3){
    const x=positions[i],y=positions[i+1],z=positions[i+2],ax=Math.abs(x);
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
  // Ray-project brows and hair to the precise anatomical topology.
  const raycaster=new THREE.Raycaster(),probeMaterial=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const probe=new THREE.Mesh(geometry,probeMaterial);probe.updateMatrixWorld(true);
  const hit=(origin:THREE.Vector3,dir:THREE.Vector3)=>{
    raycaster.set(origin,dir);return raycaster.intersectObject(probe,false)[0]?.point??null;
  };
  const forward=new THREE.Vector3(0,0,1);
  const faceZ=(x:number,y:number)=>hit(new THREE.Vector3(x,y,-.25),forward)?.z??-.055;
  // Human-sized eyeballs positioned in the base topology's eye sockets.
  // The original anatomical lids provide the opening; procedural iris atlas.
  const eyeMat=mat(c,'natural-brown-iris',0xffffff,.38),ew=256,eh=128,edata=new Uint8Array(ew*eh*4);
  for(let y=0;y<eh;y++)for(let x=0;x<ew;x++){
    const u=x/(ew-1),v=y/(eh-1),dx=(u-.75)*TAU/.48,dy=(v-.5)*Math.PI/.48,d=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
    const fibres=.5+.5*Math.sin(a*51+d*21+Math.sin(a*7)*2.1),ring=smooth((d-.76)/.24),pupil=smooth((.43-d)/.085);
    const shade=.94+.035*Math.cos((v-.5)*Math.PI),vein=(.5+.5*Math.sin(u*164+v*78))*Math.pow(Math.min(1,Math.abs(dx)*.38),3)*4;
    let r=232*shade+vein,g=224*shade-vein,b=216*shade-vein;
    if(d<1){r=mix(69+fibres*34,31,ring);g=mix(45+fibres*23,23,ring);b=mix(30+fibres*17,19,ring);r=mix(r,17,pupil);g=mix(g,16,pupil);b=mix(b,15,pupil);}
    if(Math.hypot(dx+.27,dy-.27)<.075){r=218;g=213;b=205;}
    const i=(y*ew+x)*4;edata[i]=r;edata[i+1]=g;edata[i+2]=b;edata[i+3]=255;
  }
  const eyes=own(c,new THREE.DataTexture(edata,ew,eh,THREE.RGBAFormat));eyes.colorSpace=THREE.SRGBColorSpace;eyes.generateMipmaps=true;eyes.minFilter=THREE.LinearMipmapLinearFilter;eyes.magFilter=THREE.LinearFilter;eyes.wrapS=THREE.RepeatWrapping;eyes.needsUpdate=true;eyeMat.map=eyes;
  const eyeGeometry=own(c,new THREE.SphereGeometry(1,32,24));
  for(const side of [-1,1])add(head,'anatomical-eye-with-brown-iris',eyeGeometry,eyeMat,[side*.0292,-.00625,-.0520],[.0133,.0132,.0135]);
  // Natural tapered eyebrows hug the forehead; sparse directional fibers on
  // the projected ribbon, not a hovering dark cylinder.
  const brow=mat(c,'natural-straight-eyebrows',0x44362e,.94);brow.side=THREE.DoubleSide;
  const bp:number[]=[],bi:number[]=[],bc:number[]=[];
  for(const side of [-1,1]){
    const off=bp.length/3,nu=28,nv=5;
    for(let j=0;j<=nv;j++)for(let k=0;k<=nu;k++){
      const u=k/nu,v=j/nv,x=side*(.0148+u*.032),mid=.0097+.0021*Math.sin(u*Math.PI)-.0012*u*u;
      const width=.0058*(.30+.70*Math.sin(Math.PI*(u*.91+.06)))*(.95-.48*u),y=mid+(v-.5)*width;
      bp.push(x,y,faceZ(x,y)-.00065);
      const shade=.86+.14*(.5+.5*Math.sin(k*2.7+j*.63));bc.push(shade,shade,shade);
    }
    for(let j=0;j<nv;j++)for(let k=0;k<nu;k++){let a=off+j*(nu+1)+k,b=a+1,d=a+nu+1;if(side<0&&k===18&&j>=3)continue;bi.push(a,d,b,b,d,d+1);}
  }
  brow.vertexColors=true;
  const bg=own(c,new THREE.BufferGeometry());bg.setAttribute('position',new THREE.Float32BufferAttribute(bp,3));bg.setAttribute('color',new THREE.Float32BufferAttribute(bc,3));bg.setIndex(bi);bg.computeVertexNormals();add(head,'tapered-natural-brows',bg,brow);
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
  const dark=new THREE.Color(0x342923),mid=new THREE.Color(0x4c3c32),edge=baseColor.clone().multiplyScalar(.98);
  const centre=new THREE.Vector3(0,.028,.015),dir=new THREE.Vector3(),outside=new THREE.Vector3(),reverse=new THREE.Vector3();
  for(let j=0;j<=hr;j++){
    const t=j/hr;
    for(let k=0;k<=hn;k++){
      const a=k/hn*TAU,front=Math.max(0,-Math.sin(a)),back=Math.max(0,Math.sin(a));
      const parted=front*Math.cos(a+.67),temple=front*Math.abs(Math.cos(a))*.009;
      const hairline=.020+front*.021-back*.050+parted*.012+temple+.0038*Math.sin(a*7+.9)*front+.0014*Math.sin(a*13);
      const phiLimit=Math.acos(clamp((hairline-centre.y)/.086,-.94,.94));
      const phi=mix(.001,phiLimit,t);
      dir.set(Math.sin(phi)*Math.cos(a),Math.cos(phi),Math.sin(phi)*Math.sin(a));
      outside.copy(centre).addScaledVector(dir,.30);reverse.copy(dir).negate();
      const p=hit(outside,reverse)??centre.clone().addScaledVector(dir,.071);
      const strand=Math.sin(a*38+t*23+Math.sin(a*5)*2.1);
      const topWeight=(1-smooth((t-.37)/.53))*Math.max(0,dir.y);
      const sweep=.5+.5*Math.cos(a+.8);
      const partLine=Math.exp(-(((Math.sin(a+.54)-.34)/.085)**2))*topWeight;
      const offset=.0012+.0020*Math.sin(Math.PI*t)+topWeight*(.0031+.0060*sweep)+.00065*strand*(1-t)-partLine*.0010;
      p.addScaledVector(dir,offset);
      p.x+=topWeight*.006; p.z-=topWeight*.0025;
      hp.push(p.x,p.y,p.z);
      const fade=smooth((t-.74)/.26)*(.18+.82*(1-front))*.92;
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
const LEG_UP=.405,LEG_LOW=.410,ANKLE=.070,HIP_BASE=.873;
export function createEarthAvatar(options:{softwareGl?:boolean}={}):EarthAvatarHandle{
  const c:BuildContext={resources:[],software:options.softwareGl===true,ball:new THREE.SphereGeometry(1,options.softwareGl?12:18,options.softwareGl?8:12)};
  own(c,c.ball);
  const group=new THREE.Group();group.name='earth-hiker-avatar';
  const skin=mat(c,'warm-natural-skin',0xc38d73,.88);
  const jersey=mat(c,'forest-green-knit-polo',0x1e493b,.90);jersey.map=clothTexture(c,'knit');
  const jerseyShade=mat(c,'green-fabric-seam',0x294e41,.94);
  const white=mat(c,'ivory-collar-and-cuffs',0xe8e7dc,.83);
  const denim=mat(c,'indigo-denim-shorts',0x486682,.91);denim.map=clothTexture(c,'denim');
  const seam=mat(c,'denim-seams',0x5e758a,.94);
  const sole=mat(c,'light-practical-flip-flop-sole',0xe2d8c2,.95);
  const straps=mat(c,'sand-sandal-straps',0xd3bd9e,.9);
  const shadowSize=64,shadowData=new Uint8Array(shadowSize*shadowSize*4);
  for(let y=0;y<shadowSize;y++)for(let x=0;x<shadowSize;x++){
    const dx=(x/(shadowSize-1)*2-1),dy=(y/(shadowSize-1)*2-1),r=Math.hypot(dx,dy);
    const fade=clamp((1-r)/.75,0,1),i=(y*shadowSize+x)*4;
    shadowData[i]=shadowData[i+1]=shadowData[i+2]=255;shadowData[i+3]=Math.round(fade*fade*110);
  }
  const shadowTexture=own(c,new THREE.DataTexture(shadowData,shadowSize,shadowSize,THREE.RGBAFormat));shadowTexture.needsUpdate=true;
  const shadowMaterial=own(c,new THREE.MeshBasicMaterial({color:0x20252a,map:shadowTexture,transparent:true,opacity:.68,depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-1}));
  const contact=add(group,'avatar-soft-contact-shadow',own(c,new THREE.PlaneGeometry(.84,.75)),shadowMaterial,[0,.015,-.025],[1,1,1],[-Math.PI/2,0,0]);contact.renderOrder=8.8;
  const torso=node(group,'avatar-pelvis',[0,HIP_BASE,0]);
  const chest=node(torso,'avatar-spine');
  // Continuous cloth body with a genuine open neckline. Separate cuff and
  // collar surfaces physically follow the shirt, not floating decals.
  const shirtProfile=smoothProfile([
    [.028,.139,.087,.008],[.054,.140,.087,.008],[.14,.130,.080,.006],
    [.23,.136,.083,.004],[.32,.149,.088,0],[.394,.158,.080,.004],
    [.426,.147,.073,.004],[.448,.123,.061,.004],[.473,.068,.054,.009],[.487,.058,.051,.011],
  ],c.software?24:44);
  const sp:number[]=[],su:number[]=[],si:number[]=[],trimP:number[]=[],trimU:number[]=[],trimI:number[]=[];
  const ns=c.software?28:42;
  function shirtPoint(p:Profile,a:number):Vec{
    const [y,rx,rz,cz=0]=p,weight=1-Math.sin(y*4)*.45;
    const fold=(Math.sin(a*6+y*27)*.0020+Math.sin(a*11-y*36)*.0010)*weight;
    const side=Math.abs(Math.cos(a)),drape=Math.exp(-(((y-.096)/.065)**2))*.0028*Math.sin(a*9+y*22);
    return [Math.cos(a)*rx*(1+fold*10)+drape*side,y+.0015*Math.sin(a*4+y*5),Math.sin(a)*rz+cz+fold+drape];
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
  const head=buildHead(c,chest,skin);head.position.set(0,.620,-.018);
  // Shorts pelvis and pockets; the two legs are separately articulated.
  add(torso,'denim-waistband',loft(c,smoothProfile([[.037,.127,.074,.009],[.054,.128,.075,.008],[.063,.124,.073,.008]],6),30),denim);
  line(c,torso,'denim-waist-stitch',seam,[[-.122,.045,-.030],[-.105,.045,-.072],[0,.045,-.077],[.105,.045,-.072],[.122,.045,-.030]],.0017);
  for(const side of [-1,1]){
    line(c,torso,'front-pocket-seam',seam,[[side*.117,.026,-.052],[side*.094,-.006,-.070],[side*.052,-.026,-.076]],.0017,7);
    line(c,torso,'back-pocket-seam',seam,[[side*.042,.015,.088],[side*.112,.016,.078],[side*.111,-.052,.081],[side*.064,-.062,.089],[side*.042,.015,.088]],.0017,10);
  }
  line(c,torso,'subtle-denim-fly-seam',seam,[[.014,.044,-.076],[.017,.017,-.071],[.010,-.029,-.065]],.00085,8);
  const arms:ArmRig[]=[],legs:LegRig[]=[];
  for(const side of [-1,1]){
    const shoulder=node(chest,side<0?'left-shoulder':'right-shoulder',[side*.147,.392,.004]);
    add(shoulder,'polo-short-sleeve',loft(c,smoothProfile([[-.135,.051,.052,.002],[-.115,.053,.055,.001],[-.075,.059,.058,.001],[-.035,.065,.061,.001],[.001,.061,.060,0],[.027,.050,.051,0],[.042,.024,.023,0]],20),24,(a,y,x,z)=>[x-side*.036*clamp((y+.017)/.060,0,1)+.002*Math.sin(a*4+y*39),y+.002*Math.sin(a*5),z+.0018*Math.sin(a*7+y*25)]),jersey);
    add(shoulder,'white-sleeve-cuff',loft(c,[[-.147,.053,.053,.001],[-.139,.054,.054,.001],[-.130,.055,.055,.001]],18),white);
    const elbow=node(shoulder,side<0?'left-elbow':'right-elbow',[0,-.264,0]);
    flexibleLimb(c,shoulder,elbow,'continuous-upper-arm-and-forearm',skin,
      loft(c,smoothProfile([
        [-.499,.025,.027,-.002],[-.458,.028,.031,-.001],[-.404,.034,.036,.000],[-.345,.039,.040,.002],
        [-.289,.035,.036,.001],[-.264,.034,.037,.001],[-.232,.038,.040,.001],[-.184,.042,.046,.001],[-.130,.044,.045,.001],[-.106,.039,.041,.001]
      ],c.software?20:34),c.software?18:26),-.264,.049);
    const wrist=node(elbow,side<0?'left-wrist':'right-wrist',[0,-.232,0]);
    const handSkin=skin;
    ell(c,wrist,'hand-palm',handSkin,[0,-.032,-.001],[.029,.044,.021],[.03,0,0]);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.0127,len=[.043,.051,.052,.043][i],y0=-.063;
      line(c,wrist,'tapered-relaxed-finger',handSkin,[[x,y0,.001],[x,y0-len*.48,-.003],[x+side*.0018,y0-len,-.009]],.0068-i*.00045,7);
      ell(c,wrist,'finger-tip',handSkin,[x+side*.0018,y0-len,-.009],[.0058,.0067,.0055]);
    }
    line(c,wrist,'natural-thumb',handSkin,[[-side*.023,-.021,-.008],[-side*.032,-.040,-.013],[-side*.025,-.055,-.023]],.0105,8);
    ell(c,wrist,'thumb-tip',handSkin,[-side*.025,-.055,-.023],[.0088,.009,.0088]);
    arms.push({shoulder,elbow,wrist});
    const hip=node(torso,side<0?'left-hip':'right-hip',[side*.085,-.024,0]);
    // Two smooth connected D-section branches, fixed at waist and blended
    // into each hip bone; no rigid central crotch plate.
    const pants=loft(c,smoothProfile([[-.354,.065,.065,.001],[-.330,.070,.070,.003],[-.250,.075,.078,.003],[-.130,.077,.081,.006],[-.040,.077,.080,.006],[.060,.074,.077,.006]],c.software?22:36),c.software?22:32,(a,y,x,z)=>{
      const w=clamp((y+.11)/.16,0,1),rx=Math.cos(a);
      const outer=side*.135*Math.max(0,rx*side),legX=side*.085+x;
      return [mix(legX,outer,w)+.0015*Math.sin(a*7+y*38)*(1-w),y+.001*Math.sin(a*4+y*11),z+.0019*Math.sin(a*6+y*24)*(1-w)];
    });
    flexibleLimb(c,torso,hip,'denim-knee-length-shorts',denim,pants,-.024,.070);
    add(hip,'shorts-sewn-hem',loft(c,[[-.332,.070,.069,.001],[-.320,.072,.071,.001],[-.310,.073,.073,.001]],20),seam);
    line(c,hip,'outer-denim-stitch',seam,[[side*.072,-.318,.002],[side*.077,-.220,.003],[side*.079,-.105,.006],[side*.076,-.014,.006]],.0010,9);
    const knee=node(hip,side<0?'left-knee':'right-knee',[0,-LEG_UP,0]);
    flexibleLimb(c,hip,knee,'continuous-thigh-knee-and-calf',skin,
      loft(c,smoothProfile([
        [-.816,.023,.026,.000],[-.762,.026,.030,.001],[-.692,.032,.036,.002],[-.602,.042,.047,.009],
        [-.530,.047,.052,.011],[-.475,.044,.049,.007],[-.422,.040,.044,.002],[-.405,.042,.045,.001],
        [-.373,.046,.048,.000],[-.328,.049,.052,.002],[-.303,.049,.051,.002]
      ],c.software?24:42),c.software?20:28),-LEG_UP,.054);
    const ankle=node(knee,side<0?'left-ankle':'right-ankle',[0,-LEG_LOW,0]);
    // Flattened instep, toe volume and a separate practical sole.
    const foot=own(c,new THREE.SphereGeometry(1,24,16));const p=foot.getAttribute('position');
    for(let k=0;k<p.count;k++){const x=p.getX(k),y=p.getY(k),z=p.getZ(k),toe=(1-z)*.5;
      p.setXYZ(k,x*(.034+.012*toe)+side*.004*toe,Math.max(-.056,-.033+y*(.019+.014*(1-toe))),-.045+z*.102);
    }foot.computeVertexNormals();add(ankle,'sculpted-foot-instep-and-toes',foot,skin);
    for(let k=0;k<4;k++)ell(c,ankle,'natural-toe',skin,[(k-1.5)*.015,-.049,-.13+Math.abs(k-1)*.003],[.008,.010,.019]);
    ell(c,ankle,'light-flip-flop-sole',sole,[0,-.065,-.046],[.051,.009,.107]);
    line(c,ankle,'sandal-y-strap',straps,[[-.039,-.043,-.022],[-.024,-.004,-.056],[-.008,-.017,-.091],[.004,-.027,-.115],[.022,-.005,-.067],[.040,-.043,-.023]],.0052,14);
    legs.push({hip,knee,ankle});
  }
  // Static grouping keeps all close-up geometry affordable: no vertex skinning.
  for(const n of [head,chest,torso,...arms.flatMap(a=>[a.shoulder,a.elbow,a.wrist]),...legs.flatMap(l=>[l.hip,l.knee,l.ankle])])batchJoint(c,n);
  let phase=0,elapsed=0,disposed=false,blendSpeed=0;
  const lerpAngle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
  function solveLeg(leg:LegRig,y:number,z:number,side:number,lateral:number,blend:number){
    // Two-bone leg IK. Foot target is expressed relative to its hip and follows
    // a gait stance trajectory; ankles compensate to keep sandals level.
    const d=clamp(Math.hypot(y,z),.035,LEG_UP+LEG_LOW-.001);
    const base=Math.atan2(-z,-y);
    const hip=base+Math.acos(clamp((LEG_UP*LEG_UP+d*d-LEG_LOW*LEG_LOW)/(2*LEG_UP*d),-1,1));
    const lower=Math.acos(clamp((LEG_UP*LEG_UP+LEG_LOW*LEG_LOW-d*d)/(2*LEG_UP*LEG_LOW),-1,1))-Math.PI;
    leg.hip.rotation.x=lerpAngle(leg.hip.rotation.x,hip,blend);
    leg.hip.rotation.z=mix(leg.hip.rotation.z,side*.020+lateral*.07,blend);
    leg.knee.rotation.x=lerpAngle(leg.knee.rotation.x,lower,blend);
    leg.ankle.rotation.x=lerpAngle(leg.ankle.rotation.x,-hip-lower,blend);
    leg.ankle.rotation.z=mix(leg.ankle.rotation.z,-side*.020-lateral*.07,blend);
  }
  function update(frame:EarthAvatarFrame){
    if(disposed)return;
    const dt=Number.isFinite(frame.dt)?clamp(frame.dt,0,.10):0,blend=1-Math.exp(-dt*13);
    const time=Number.isFinite(frame.time)?frame.time!:elapsed+dt;elapsed=time;
    group.rotation.y=Number.isFinite(frame.yaw)?frame.yaw:group.rotation.y;
    const vx=Number.isFinite(frame.velocityX)?frame.velocityX:0,vz=Number.isFinite(frame.velocityZ)?frame.velocityZ:0;
    const speed=Math.hypot(vx,vz),moving=frame.state==='walk'||frame.state==='sprint'||frame.state==='crouch';
    blendSpeed=mix(blendSpeed,moving?clamp(speed/2,0,1):0,blend);
    const run=frame.state==='sprint',crouch=frame.state==='crouch',swim=frame.state==='swim',air=frame.state==='jump'||frame.state==='fall';
    contact.visible=frame.grounded!==false&&!air&&!swim;shadowMaterial.opacity=crouch?.75:.68;
    phase=(phase+dt*(swim?4.1:moving?Math.max(.4,speed*TAU/(run?1.26:.92)):0))%TAU;
    const localX=Math.cos(group.rotation.y)*vx-Math.sin(group.rotation.y)*vz;
    const localZ=Math.sin(group.rotation.y)*vx+Math.cos(group.rotation.y)*vz;
    const lateral=speed>.05?clamp(localX/speed,-1,1):0,direction=localZ>.08?-1:1;
    const gaitAmp=blendSpeed*(run?.255:crouch?.10:.185);
    const bob=moving?Math.sin(phase*2)*blendSpeed*(run?.024:.011):Math.sin(time*2)*.002;
    const hipY=swim?HIP_BASE-.24:crouch?HIP_BASE-.19:HIP_BASE+bob-(run?.018:0);
    torso.position.y=mix(torso.position.y,hipY,blend);
    chest.rotation.x=mix(chest.rotation.x,swim?-.98:crouch?.34:run?.15:air?.06:.022,blend);
    chest.rotation.z=mix(chest.rotation.z,moving?Math.sin(phase)*.028*blendSpeed+ lateral*.03:0,blend);
    chest.rotation.y=mix(chest.rotation.y,moving?Math.sin(phase)*.045*blendSpeed:0,blend);
    head.rotation.x=mix(head.rotation.x,swim?.52:crouch?-.26:run?-.11:Math.sin(time*.75)*.015,blend);
    head.rotation.y=mix(head.rotation.y,Math.sin(time*.53)*.021,blend);
    chest.scale.y=1+Math.sin(time*2.4)*.0025;
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,p=phase+i*Math.PI;
      const leg=legs[i],arm=arms[i];
      if(swim){
        leg.hip.rotation.x=lerpAngle(leg.hip.rotation.x,-1.12+Math.sin(p)*.25,blend);
        leg.knee.rotation.x=lerpAngle(leg.knee.rotation.x,-.25-Math.max(0,Math.sin(p))*.42,blend);
        leg.ankle.rotation.x=mix(leg.ankle.rotation.x,.22,blend);
        arm.shoulder.rotation.x=lerpAngle(arm.shoulder.rotation.x,Math.sin(p)*1.35+1.2,blend);
        arm.elbow.rotation.x=lerpAngle(arm.elbow.rotation.x,-.65+Math.cos(p)*.22,blend);
        arm.shoulder.rotation.z=mix(arm.shoulder.rotation.z,side*.38,blend);
      }else{
        const lift=Math.max(0,Math.cos(p))*blendSpeed*(run?.16:crouch?.045:.095);
        let y=ANKLE+lift-(torso.position.y-.024),z=Math.sin(p)*gaitAmp*direction;
        if(air){const rise=clamp((frame.verticalVelocity??0)*.06,-.08,.10);y=-.67+rise+side*.026;z=frame.state==='jump'?-side*.10:.045;}
        solveLeg(leg,y,z,side,lateral,blend);
        arm.shoulder.rotation.x=lerpAngle(arm.shoulder.rotation.x,air?(frame.state==='jump'?.60:.24):-Math.sin(p)*blendSpeed*(run?.63:.37)*direction+(crouch?.19:0),blend);
        arm.shoulder.rotation.z=mix(arm.shoulder.rotation.z,side*(crouch?.17:run?.15:.12),blend);
        arm.elbow.rotation.x=lerpAngle(arm.elbow.rotation.x,air?-.66:run?-.98:crouch?-.53:-.13-Math.max(0,Math.sin(p))*.26*blendSpeed,blend);
      }
      arm.wrist.rotation.x=mix(arm.wrist.rotation.x,swim?.12:Math.sin(p)*.045*blendSpeed,blend);
    }
  }
  // Neutral standing pose immediately, with level feet before first frame.
  update({dt:.10,velocityX:0,velocityZ:0,yaw:0,state:'idle',time:0,grounded:true});
  return {group,update,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();group.clear();c.resources.forEach(r=>r.dispose());
  }};
}
