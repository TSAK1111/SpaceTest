/** Fit a pose-normalized face scan to an anatomical skull/back/neck avatar.
 * The front surface is actual measured metric geometry, not a generic face
 * texture projected over unmodified facial features. Only border vertices
 * smoothly conform to the preexisting head. */
import * as THREE from 'three';
import {FACE_VERTICES,FACE_TRIANGLES,FACE_REFLECTANCE,FACE_UV} from './AvatarFaceScanData';
type P=readonly[number,number,number];
const OVAL=[356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10,338,297,332,284,251,389];
export const SCAN_EYES=[
  [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],
  [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]
] as const;
export const SCAN_MOUTH=[78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191] as const;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(t:number)=>{const v=clamp(t);return v*v*(3-2*v);};
function inside(x:number,y:number,vertices:readonly P[],poly:readonly number[]){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=vertices[poly[i]],b=vertices[poly[j]];
    if(((a[1]>y)!==(b[1]>y))&&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]))hit=!hit;
  }
  return hit;
}
function borderDistance(x:number,y:number,vertices:readonly P[],poly:readonly number[]){
  let d=Infinity;
  for(let i=0;i<poly.length;i++){
    const a=vertices[poly[i]],b=vertices[poly[(i+1)%poly.length]],dx=b[0]-a[0],dy=b[1]-a[1];
    const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/Math.max(1e-10,dx*dx+dy*dy));
    d=Math.min(d,Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t));
  }
  return d;
}
function bary(x:number,y:number,a:P,b:P,c:P){
  const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
  if(Math.abs(den)<1e-11)return null;
  const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den;
  const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,w=1-u-v;
  return u>=-.001&&v>=-.001&&w>=-.001?[u,v,w]:null;
}
export interface FittedAvatarFace {
  shell:THREE.BufferGeometry;
  skull:THREE.BufferGeometry;
  probe:THREE.BufferGeometry;
  points:P[];
  eyes:{position:[number,number,number];scale:[number,number,number]}[];
}
/** Called once per avatar. Deform skull dimensions to measured facial outline,
 * remove obscured generic face triangles, and retain fitted scan vertices. */
export function fitAvatarFace(base:THREE.BufferGeometry,skin:THREE.Color):FittedAvatarFace{
  const skull=base.clone(),p=skull.getAttribute('position');
  // Match measured narrower face width and longer eye-to-chin proportion.
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const headWeight=smooth((y+.177)/.064);
    x*=mix(1,.955,headWeight);
    if(y<-.006)y=-.006+(y+.006)*mix(1,1.070,headWeight);
    if(y>.046)y=.046+(y-.046)*.83;
    p.setXYZ(i,x,y,z);
  }
  p.needsUpdate=true;skull.computeVertexNormals();skull.computeBoundingSphere();
  const probe=skull.clone();
  const probeMaterial=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(probe,probeMaterial),ray=new THREE.Raycaster(),dir=new THREE.Vector3(0,0,1);
  mesh.updateMatrixWorld(true);
  function skullZ(x:number,y:number){
    ray.set(new THREE.Vector3(x,y,-.25),dir);
    const h=ray.intersectObject(mesh,false)[0];return h?.point.z;
  }
  const points:P[]=[],rgb:number[]=[],blendValues:number[]=[];
  for(let i=0;i<FACE_VERTICES.length;i++){
    const [x,y,z]=FACE_VERTICES[i];
    const dist=borderDistance(x,y,FACE_VERTICES,OVAL);
    // Near boundary, land on anatomical back/side scalp. Interior landmarks
    // use the actual recovered geometry and retain measured asymmetries.
    const w=smooth(dist/.019);
    const baseZ=skullZ(x,y)??skullZ(x*.97,y*.97)??z;
    const noseDepthRegularize=.0022*Math.exp(-((x/.016)**2)-(((y+.034)/.022)**2));
    const newZ=mix(baseZ-.00045,z+noseDepthRegularize,w);
    points.push([x,y,newZ]);blendValues.push(smooth(dist/.014));
    const actual=new THREE.Color().setRGB(...FACE_REFLECTANCE[i],THREE.SRGBColorSpace);
    actual.lerp(skin,1-w);
    rgb.push(actual.r,actual.g,actual.b);
  }
  probeMaterial.dispose();
  // Remove canonical face triangles inside actual eye openings and lip slit.
  const triangles:number[]=[];
  let signed=0;
  for(const [a,b,c] of FACE_TRIANGLES){
    signed+=(points[b][0]-points[a][0])*(points[c][1]-points[a][1])-(points[b][1]-points[a][1])*(points[c][0]-points[a][0]);
  }
  for(const [a,b,c] of FACE_TRIANGLES){
    const vv=[points[a],points[b],points[c]],x=(vv[0][0]+vv[1][0]+vv[2][0])/3,y=(vv[0][1]+vv[1][1]+vv[2][1])/3;
    // Keep the measured eyelid/iris and closed-lip surfaces; their multi-view reflectance retains actual features.
    if(signed>0)triangles.push(a,c,b);else triangles.push(a,b,c);
  }
  // Subdivide once using interpolated reflectance, preserving metric vertices.
  const outPos=points.flatMap(v=>[...v]),outColor=[...rgb],outBlend=[...blendValues],outUV=FACE_UV.flatMap(v=>[...v]),outIndices:number[]=[],edge=new Map<number,number>();
  const midpoint=(a:number,b:number)=>{
    const k=Math.min(a,b)*1024+Math.max(a,b),old=edge.get(k);if(old!==undefined)return old;
    const i=outPos.length/3;edge.set(k,i);
    for(let c=0;c<3;c++){outPos.push((outPos[a*3+c]+outPos[b*3+c])*.5);outColor.push((outColor[a*3+c]+outColor[b*3+c])*.5);}
    for(let c=0;c<2;c++)outUV.push((outUV[a*2+c]+outUV[b*2+c])*.5);outBlend.push((outBlend[a]+outBlend[b])*.5);
    return i;
  };
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2],ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    outIndices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  }
  const shell=new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(outPos,3));shell.setAttribute('color',new THREE.Float32BufferAttribute(outColor,3));shell.setAttribute('uv',new THREE.Float32BufferAttribute(outUV,2));shell.setAttribute('scanBlend',new THREE.Float32BufferAttribute(outBlend,1));shell.setIndex(outIndices);shell.computeVertexNormals();shell.computeBoundingSphere();
  // Generic front of head is cut away well inside the scan boundary. The
  // narrow overlap is recessed slightly to prevent old features poking through.
  const oldIndex=skull.index!,retained:number[]=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(z>.035||!inside(x,y,points,OVAL))continue;
    const d=borderDistance(x,y,points,OVAL);
    
    for(let j=0;j<triangles.length;j+=3){
      const a=points[triangles[j]],b=points[triangles[j+1]],c=points[triangles[j+2]],w=bary(x,y,a,b,c);
      if(!w)continue;
      const zz=w[0]*a[2]+w[1]*b[2]+w[2]*c[2];
      if(z<zz+.0024)p.setZ(i,mix(z,zz+.0024,smooth(d/.007)));
      break;
    }
  }
  for(let i=0;i<oldIndex.count;i+=3){
    const a=oldIndex.getX(i),b=oldIndex.getX(i+1),c=oldIndex.getX(i+2);
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    if(z<.037&&inside(x,y,points,OVAL)&&borderDistance(x,y,points,OVAL)>.019)continue;
    retained.push(a,b,c);
  }
  skull.setIndex(retained);p.needsUpdate=true;skull.computeVertexNormals();skull.computeBoundingSphere();
  const eyes=SCAN_EYES.map((poly,i)=>{
    const a=points[poly[0]],b=points[poly[8]],upper=points[i===0?159:386],lower=points[i===0?145:374];
    const width=Math.abs(a[0]-b[0]),x=(a[0]+b[0])*.5,y=(upper[1]+lower[1])*.5,z=(a[2]+b[2]+upper[2]+lower[2])/4;
    const r=width*.56;
    return {position:[x,y,z+r-.0027] as [number,number,number],scale:[r,r*.93,r] as [number,number,number]};
  });
  return {shell,skull,probe,points,eyes};
}
/** A tiny recessed oral surface, visible only if the actual measured lips are
 * slightly parted. It follows the measured lip contour rather than a generic slit. */
export function scanMouthGeometry(points:readonly P[]){
  const p:number[]=[],idx:number[]=[];
  let x=0,y=0,z=0;for(const i of SCAN_MOUTH){const v=points[i];x+=v[0];y+=v[1];z+=v[2];p.push(v[0],v[1],v[2]+.0016);}
  const n=SCAN_MOUTH.length;p.push(x/n,y/n,z/n+.003);
  for(let j=0;j<n;j++)idx.push(n,(j+1)%n,j);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
