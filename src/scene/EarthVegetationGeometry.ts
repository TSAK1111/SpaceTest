/** Original procedural botanical geometry. Object-space mesh units are scaled
 * by the existing world instancing system; no external textures/models. */
import * as THREE from 'three';

type XYZ=readonly [number,number,number];
const TAU=Math.PI*2;
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
function seeded(seed:number){let n=seed>>>0;return()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return(n>>>0)/4294967296;};}
// 0 = bark, 1 = foliage/needle, 2 = open petal, 3 = stem/leaf.
class Builder{
  p:number[]=[];n:number[]=[];c:number[]=[];kind:number[]=[];
  constructor(readonly random:()=>number){}
  tri(a:XYZ,b:XYZ,c:XYZ,color:THREE.Color,kind:number){
    const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2],acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2];
    const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
    const len=Math.hypot(nx,ny,nz)||1;
    for(const v of [a,b,c]){this.p.push(...v);this.n.push(nx/len,ny/len,nz/len);this.c.push(color.r,color.g,color.b);this.kind.push(kind);}
  }
  mesh(g:THREE.BufferGeometry,dark:number,light:number,kind:number){
    const non=g.index?g.toNonIndexed():g;const p=non.getAttribute('position'),n=non.getAttribute('normal');
    const c0=new THREE.Color(dark),c1=new THREE.Color(light),c=new THREE.Color();
    g.computeBoundingBox();
    const y0=g.boundingBox!.min.y,dy=Math.max(.0001,g.boundingBox!.max.y-y0);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const f=clamp(.27+(y-y0)/dy*.45+.18*Math.sin(x*45+z*37+y*8));
      c.lerpColors(c0,c1,f);
      this.p.push(x,y,z);this.n.push(n.getX(i),n.getY(i),n.getZ(i));this.c.push(c.r,c.g,c.b);this.kind.push(kind);
    }
    if(g!==non)non.dispose();g.dispose();
  }
  finish(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setAttribute('aPlantSurface',new THREE.Float32BufferAttribute(this.kind,1));
    g.computeBoundingSphere();return g;
  }
}
function rod(b:Builder,a:XYZ,z:XYZ,r0:number,r1:number,dark:number,light:number,segments:number,kind=0){
  const v0=new THREE.Vector3(...a),v1=new THREE.Vector3(...z),delta=v1.clone().sub(v0);
  const g=new THREE.CylinderGeometry(r1,r0,Math.max(.0001,delta.length()),segments,1,true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
  g.translate((a[0]+z[0])*.5,(a[1]+z[1])*.5,(a[2]+z[2])*.5);b.mesh(g,dark,light,kind);
}
/** Continuous, flared trunk with bark ridges and no stacked-cylinder
 * seams at the close range. Rings lean coherently, with asymmetrical radius. */
function curvedTrunk(b:Builder,height:number,radius:number,lean:number,seed:number,dark:number,light:number,far:boolean,medium:boolean){
 const rings=far?5:medium?7:10,segments=far?6:medium?8:12;
 const vertices:number[]=[],indices:number[]=[];
 for(let j=0;j<=rings;j++){
   const t=j/rings,r=radius*(1-t*.85)*(1+.45*Math.exp(-t*14));
   for(let k=0;k<segments;k++){
     const angle=k*TAU/segments;
     const bark=r*(1+.065*Math.sin(angle*5+seed)+.035*Math.sin(angle*3+t*4+seed));
     vertices.push(lean*t*t+Math.cos(angle)*bark,height*t,Math.sin(t*3)*.012+Math.sin(angle)*bark);
   }
 }
 for(let j=0;j<rings;j++)for(let k=0;k<segments;k++){
   const a=j*segments+k,b0=j*segments+(k+1)%segments,c=a+segments,d=b0+segments;
   indices.push(a,c,b0,b0,c,d);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();b.mesh(g,dark,light,0);
}
/** Tiny needle fan triangle; much cheaper than a curved broadleaf surface. */
function needle(b:Builder,a:XYZ,tip:XYZ,width:number,color:THREE.Color){
 const dx=tip[0]-a[0],dz=tip[2]-a[2],len=Math.hypot(dx,dz)||1;
 const x=-dz/len*width,z=dx/len*width;
 b.tri([a[0]+x,a[1],a[2]+z],tip,[a[0]-x,a[1]-.005,a[2]-z],color,1);
}
/** Tapered folded leaf/needle tuft with a central ridge. */
function leaf(b:Builder,a:XYZ,tip:XYZ,width:number,arch:number,dark:THREE.Color,light:THREE.Color,kind=1){
  const dx=tip[0]-a[0],dz=tip[2]-a[2],len=Math.hypot(dx,dz)||1;
  const sideX=-dz/len*width,sideZ=dx/len*width;
  const mx=(a[0]+tip[0])*.5,my=(a[1]+tip[1])*.5,mz=(a[2]+tip[2])*.5;
  const mid:XYZ=[mx,my+arch,mz],l:XYZ=[mx+sideX,my,mz+sideZ],r:XYZ=[mx-sideX,my,mz-sideZ];
  b.tri(a,l,mid,dark,kind);b.tri(l,tip,mid,light,kind);
  b.tri(a,mid,r,light,kind);b.tri(mid,tip,r,dark,kind);
}
function clump(b:Builder,x:number,y:number,z:number,rx:number,ry:number,rz:number,seed:number,dark:number,light:number,detail=0,angle=0){
  const g=new THREE.IcosahedronGeometry(1,detail),p=g.getAttribute('position'),n=g.getAttribute('normal');
  const co=Math.cos(angle),si=Math.sin(angle);
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),v=p.getY(i),c=p.getZ(i);
    const wav=1+.10*Math.sin(a*8+c*7+seed)+.063*Math.cos(v*11-a*6+seed);
    const px=a*rx*wav,pz=c*rz*wav;
    p.setXYZ(i,x+px*co-pz*si,y+v*ry*wav,z+px*si+pz*co);
    // Smooth ellipsoid normals retain foliage volume between silhouettes,
    // rather than rendering each triangle like a cardboard panel.
    const nx=a/Math.max(.001,rx),ny=v/Math.max(.001,ry),nz=c/Math.max(.001,rz);
    const length=Math.hypot(nx,ny,nz)||1;
    n.setXYZ(i,(nx*co-nz*si)/length,ny/length,(nx*si+nz*co)/length);
  }
  p.needsUpdate=true;n.needsUpdate=true;b.mesh(g,dark,light,1);
}

/** A real branch structure: irregular trunk, tapered branch whorls, visible
 * forked woody stems, and dispersed folded needle sprays. At distance a
 * deliberately simplified branch mass retains the characteristic profile. */
export function detailedPine(seed=27,far=false,medium=false){
  const random=seeded(seed),b=new Builder(random);
  const broad=.82+random()*.25,lean=(random()-.5)*.055;
  const trunkColor=[0x493a2c,0x9a7955] as const;
  curvedTrunk(b,.95,.031,lean,seed,...trunkColor,far,medium);
  const tiers=far?4:medium?6:7,branches=far?3:medium?5:6;
  const dark=new THREE.Color(0x285738),light=new THREE.Color(0x6e9c59),tip=new THREE.Color(0x90b36b);
  for(let i=0;i<tiers;i++){
    const t=i/(tiers+.2),tierY=.18+t*.78+(random()-.5)*.026;
    const length=.265*broad*(1-t*.88)*(.92+random()*.22);
    const baseAngle=random()*TAU;
    if(!far&&i>1){
      for(let k=0;k<(medium?3:5);k++){
        const a=baseAngle+k*2.399963;
        const u=.08*(1-t*.56),py=tierY+.035+(random()-.5)*.02;
        leaf(b,[lean*py*py,py-.022,0],[lean*py*py+Math.cos(a)*u,py+.039,Math.sin(a)*u],u*.25,.013,dark,light);
      }
    }
    for(let j=0;j<branches;j++){
      const a=baseAngle+j*TAU/branches+(random()-.5)*.35;
      const y=tierY+(random()-.5)*(.045*(1-t)+.019);
      const x=Math.cos(a),z=Math.sin(a),sideX=-z,sideZ=x;
      const r=length*(.76+random()*.30),droop=(.018+.045*(1-t))*(.6+random()*.8);
      const trunkX=lean*y*y;
      const start:XYZ=[trunkX,y+.035,0],mid:XYZ=[trunkX+x*r*.55,y+.008,z*r*.55],end:XYZ=[trunkX+x*r,y-droop,z*r];
      if(!far) {
        rod(b,start,mid,.010*(1-t*.58),.0048*(1-t*.55),...trunkColor,medium?4:5);
        rod(b,mid,end,.0048*(1-t*.55),.0013,...trunkColor,4);
      }
      // A narrow rounded inner bough gives a believable shadow core rather
      // than an umbrella-like continuous skirt.
      clump(b,trunkX+x*r*.48,y+.014,z*r*.48,r*(far?.44:.32),.027*(1-t*.42),r*(far?.21:.095),seed+i*17+j,0x244a2e,0x507c42,0,a);
      if(!far){clump(b,trunkX+x*r*.76,y-droop*.66+.015,z*r*.76,r*.23,.023*(1-t*.42),r*.085,seed+i*29+j,0x2c5634,0x60874b,0,a);}
      const shoots=far?1:medium?4:5;
      for(let k=0;k<shoots;k++){
        const v=.31+k*(.62/Math.max(1,shoots-1));
        const px=trunkX+x*r*v,pz=z*r*v,py=y-droop*v+.010;
        for(const sign of [-1,1]){
          const width=r*(.24*(1-v)+.10)*(1-t*.30);
          const reach=r*(.20+.14*random());
          const a0:XYZ=[px,py,pz];
          const dst:XYZ=[px+x*reach+sideX*width*sign,py+.012+random()*.018,pz+z*reach+sideZ*width*sign];
          leaf(b,a0,dst,r*(far?.075:.075)*(1-v*.45),.009,dark,light);
          // Individual needle tufts follow the lateral twig in 3-D. Two
          // ranks of fine lance-shaped clusters cover the branch without a
          // round blob, leaving small gaps through which bark is visible.
          if(!far){
            const twigX=dst[0]-px,twigZ=dst[2]-pz,twigLen=Math.hypot(twigX,twigZ)||1;
            const nx=-twigZ/twigLen,nz=twigX/twigLen;
            const needleCount=medium?2:4;
            for(let n=0;n<needleCount;n++){
              const w=.28+n*.57/Math.max(1,needleCount-1);
              const bx=px+twigX*w,bz=pz+twigZ*w,by=py+(dst[1]-py)*w;
              const nl=r*(.095+.035*random())*(1-v*.28);
              for(const side of [-1,1]){
                const t0:XYZ=[bx,by,bz],t1:XYZ=[bx+twigX*.24+nx*nl*side,by+.016+random()*.016,bz+twigZ*.24+nz*nl*side];
                needle(b,t0,t1,nl*.37,n%2?dark:light);
              }
            }
          }
          if(!far&&!medium&&k%2===0){
            const dst2:XYZ=[px+x*reach*.72+sideX*width*sign*1.22,py-.012,pz+z*reach*.72+sideZ*width*sign*1.22];
            leaf(b,a0,dst2,r*.032,.005,light,tip);
          }
        }
      }
      leaf(b,[trunkX+x*r*.65,y+.005,z*r*.65],[end[0]+x*r*.13,end[1]+.025,end[2]+z*r*.13],r*.058,.009,light,tip);
    }
  }
  clump(b,lean*.80,.905,.01,.024,.052,.023,seed+17,0x355e39,0x719953,0);
  for(let k=0;k<(far?4:12);k++){
    const a=k*2.399963,base:XYZ=[lean*.75,.83+(k%4)*.023,0],end:XYZ=[lean*.85+Math.cos(a)*(.049-(k%4)*.006),.89+(k%4)*.027+random()*.018,Math.sin(a)*(.049-(k%4)*.006)];
    leaf(b,base,end,.010,.008,dark,light);
  }
  return b.finish();
}
/** Broadleaf crown with alternate branch growth and leaf sprays, not a
 * monolithic faceted sphere. Seed selects more upright or spreading habit. */
export function detailedDeciduous(seed=91,far=false,medium=false){
  const random=seeded(seed),b=new Builder(random),lean=(random()-.5)*.08;
  const paleBark=seed%2===0;
  const barkDark=paleBark?0x625d4e:0x47382b,barkLight=paleBark?0xc8be9e:0x927655;
  const foliageDark=paleBark?0x426d3a:0x315a38,foliageLight=paleBark?0xa4b970:0x8da760;
  const dark=new THREE.Color(foliageDark),light=new THREE.Color(foliageLight);
  curvedTrunk(b,.74,.045,lean,seed,barkDark,barkLight,far,medium);
  const n=far?5:medium?7:9;
  for(let i=0;i<n;i++){
    const a=i*TAU/n+(random()-.5)*.58,rx=Math.cos(a),rz=Math.sin(a);
    const r=.13+random()*.13,base=.33+random()*.21,y=.62+random()*.22;
    const root:XYZ=[lean*base,base,0],mid:XYZ=[lean*.7+rx*r*.57,base+(y-base)*.61,rz*r*.57],end:XYZ=[lean+rx*r,y,rz*r];
    rod(b,root,mid,.020,.009,barkDark,barkLight,far?4:6);
    rod(b,mid,end,.009,.0028,barkDark,barkLight,far?4:5);
    const clusters=far?2:medium?3:4;
    for(let k=0;k<clusters;k++){
      const phi=a+(k-(clusters-1)/2)*.67,xx=end[0]+Math.cos(phi)*(.04+.09*random()),zz=end[2]+Math.sin(phi)*(.04+.09*random());
      const yy=y+.045+random()*.10,sz=.065+random()*.049;
      if(!far)rod(b,end,[xx,yy,zz],.0038,.0011,barkDark,barkLight,4);
      const coreScale=far?1:medium?.67:.50;
      clump(b,xx,yy,zz,sz*coreScale,sz*(.8+random()*.4)*coreScale,sz*.90*coreScale,seed+i*19+k,foliageDark,foliageLight,far||medium?0:1);
      if(!far){
        const leaves=medium?9:19;
        for(let l=0;l<leaves;l++){
          const angle=l*2.399963+phi,v=1-2*(l+.5)/leaves,ring=Math.sqrt(Math.max(0,1-v*v));
          const rr=sz*(.78+.38*random());
          const ux=Math.cos(angle)*ring,uz=Math.sin(angle)*ring;
          const ax=xx+ux*rr*.22,az=zz+uz*rr*.22,ay=yy+v*sz*.25;
          const tx=xx+ux*rr*1.18,tz=zz+uz*rr*1.18,ty=yy+v*rr*.82+(random()-.5)*.026;
          leaf(b,[ax,ay,az],[tx,ty,tz],sz*(.24+.055*random()),.010,dark,light);
        }
      }
    }
  }
  clump(b,lean,.88,0,far?.105:.061,far?.115:.065,far?.105:.061,seed+93,foliageDark,foliageLight,far||medium?0:1);
  if(!far)for(let l=0;l<(medium?8:18);l++){
    const a=l*2.399963,yy=.84+(l%4)*.035;
    leaf(b,[lean,yy,0],[lean+Math.cos(a)*.13,yy+.04,Math.sin(a)*.13],.023,.016,dark,light);
  }
  return b.finish();
}
export function fernGeometry(seed=182,medium=false){
  const random=seeded(seed),b=new Builder(random);
  const dark=new THREE.Color(0x275735),light=new THREE.Color(0x9ebc6b);
  const n=medium?6:9;
  for(let i=0;i<n;i++){
    const phi=i*TAU/n+(random()-.5)*.30,dx=Math.cos(phi),dz=Math.sin(phi),sx=-dz,sz=dx;
    const length=.46+random()*.25,height=.30+random()*.19;
    let prev:XYZ=[0,0,0];
    const count=medium?7:11;
    for(let k=1;k<=count;k++){
      const t=k/count;
      const point:XYZ=[dx*length*t,height*Math.sin(t*2.30),dz*length*t];
      rod(b,prev,point,.012*(1-t)+.002,.009*(1-t)+.001,0x3d6939,0x8aa65b,4,3);
      if(k>1){const size=(.14+random()*.018)*Math.sin(t*Math.PI*.94);
        for(const side of [-1,1])leaf(b,point,[point[0]+sx*size*side+dx*.057,point[1]+.025,point[2]+sz*size*side+dz*.057],size*.23,.016,dark,light,3);}
      prev=point;
    }
  }
  return b.finish();
}
export function flowerClusterGeometry(seed:number,hue:number,medium=false){
  const random=seeded(seed),b=new Builder(random);
  const leafDark=new THREE.Color(0x2c5833),leafLight=new THREE.Color(0x799b54);
  const petal=new THREE.Color(hue),petalLight=petal.clone().lerp(new THREE.Color(0xfff4dc),.38),petalDark=petal.clone().multiplyScalar(.70);
  const stems=medium?3:5,petals=seed%3===0?6:5;
  for(let j=0;j<stems;j++){
    const x=(random()-.5)*.36,z=(random()-.5)*.34,h=.24+random()*.25;
    const leanX=(random()-.5)*.085,leanZ=(random()-.5)*.085;
    const base:XYZ=[x,0,z],mid:XYZ=[x+leanX*.34,h*.55,z+leanZ*.34],top:XYZ=[x+leanX,h,z+leanZ];
    rod(b,base,mid,.008,.005,0x396042,0x82a258,5,3);
    rod(b,mid,top,.005,.0035,0x396042,0x82a258,5,3);
    for(let k=0;k<3;k++){
      const a=random()*TAU,t=.22+k*.19,px=x+leanX*t,pz=z+leanZ*t,py=h*t;
      leaf(b,[px,py,pz],[px+Math.cos(a)*.11,py+.053,pz+Math.sin(a)*.11],.034,.016,leafDark,leafLight,3);
    }
    const radius=.052+random()*.026,cx=top[0],cy=top[1],cz=top[2];
    const center=new THREE.SphereGeometry(radius*.35,medium?6:9,medium?4:5);
    center.scale(1,.58,1);center.translate(cx,cy+.007,cz);b.mesh(center,0xa97927,0xffd866,2);
    // Each petal is a curved cupped surface with wider rounded shoulders,
    // fine central fold and a warm light outer edge.
    for(let i=0;i<petals;i++){
      const a=i*TAU/petals+j*.4,dx=Math.cos(a),dz=Math.sin(a),sx=-dz,sz=dx;
      const base:XYZ=[cx+dx*radius*.20,cy,cz+dz*radius*.20];
      const mid:XYZ=[cx+dx*radius*.78,cy+.017,cz+dz*radius*.78];
      const w=radius*.36;
      const l:XYZ=[mid[0]+sx*w,cy+.013,mid[2]+sz*w],r:XYZ=[mid[0]-sx*w,cy+.013,mid[2]-sz*w];
      const outer:XYZ=[cx+dx*radius*1.24,cy+.023,cz+dz*radius*1.24];
      const ol:XYZ=[cx+dx*radius*1.08+sx*w*.52,cy+.026,cz+dz*radius*1.08+sz*w*.52];
      const or:XYZ=[cx+dx*radius*1.08-sx*w*.52,cy+.026,cz+dz*radius*1.08-sz*w*.52];
      b.tri(base,l,mid,petalDark,2);b.tri(base,mid,r,petal,2);
      b.tri(l,ol,mid,petal,2);b.tri(mid,or,r,petal,2);
      b.tri(mid,ol,outer,petalLight,2);b.tri(mid,outer,or,petalLight,2);
    }
  }
  return b.finish();
}
