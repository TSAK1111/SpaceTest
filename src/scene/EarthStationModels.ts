/** Terrain-anchored, walkable and batched architecture for the alpine expedition. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {EARTH_HABITAT_X,EARTH_HABITAT_Z,EARTH_LANDMARKS} from './earthTerrain';
import {createArchitectureMaterials} from './EarthArchitectureMaterials';
import type {EarthWorldModelOptions} from './EarthWorldModels';

export type EarthStationId='camp'|'lodge'|'science'|'ridge';
export interface EarthStation{
  id:EarthStationId;label:string;kind:'rest'|'research'|'view';
  x:number;z:number;interactX:number;interactZ:number;
}
export const EARTH_STATIONS:readonly EarthStation[]=[
  {id:'camp',label:'Refúgio Aurora',kind:'rest',x:EARTH_HABITAT_X,z:EARTH_HABITAT_Z,interactX:EARTH_HABITAT_X+2,interactZ:EARTH_HABITAT_Z+4.3},
  {id:'lodge',label:'Casa do Guarda',kind:'rest',x:EARTH_LANDMARKS.ranger.x,z:EARTH_LANDMARKS.ranger.z,interactX:EARTH_LANDMARKS.ranger.x,interactZ:EARTH_LANDMARKS.ranger.z+5.6},
  {id:'science',label:'Estação da Lagoa',kind:'research',x:EARTH_LANDMARKS.station.x,z:EARTH_LANDMARKS.station.z,interactX:EARTH_LANDMARKS.station.x,interactZ:EARTH_LANDMARKS.station.z+5.5},
  {id:'ridge',label:'Observatório da Serra',kind:'view',x:EARTH_LANDMARKS.observatory.x,z:EARTH_LANDMARKS.observatory.z,interactX:EARTH_LANDMARKS.observatory.x,interactZ:EARTH_LANDMARKS.observatory.z+5.6}
] as const;
type D={dispose():void};
type V=readonly[number,number,number];
type Rect=readonly[number,number,number,number];
interface Shape {halfX:number;halfZ:number;deckX:number;back:number;front:number;end:number;lift:number;wallH:number;}
const LAYOUTS:Record<'lodge'|'science'|'ridge',Shape>={
  lodge:{halfX:4.2,halfZ:3.05,deckX:5.7,back:-4.0,front:4.45,end:6.35,lift:.44,wallH:2.58},
  science:{halfX:3.5,halfZ:2.55,deckX:4.65,back:-3.15,front:3.70,end:5.55,lift:.43,wallH:2.8},
  ridge:{halfX:4.15,halfZ:3.0,deckX:5.7,back:-3.95,front:4.45,end:6.35,lift:.48,wallH:2.55},
};
export function isStationPreserve(x:number,z:number,padding=1.8){
  return EARTH_STATIONS.slice(1).some(s=>{
    const l=LAYOUTS[s.id as keyof typeof LAYOUTS];
    return Math.abs(x-s.x)<l.deckX+padding&&z-s.z>l.back-padding&&z-s.z<l.end+padding;
  });
}
const use=<T extends D>(r:D[],x:T)=>{r.push(x);return x;};
function material(r:D[],name:string,color:number,roughness=.86,metalness=0){
  const m=use(r,new THREE.MeshStandardMaterial({color,roughness,metalness,transparent:true,depthWrite:true,depthTest:true}));m.name=name;return m;
}
/** Slope-aware weathering on original roof materials. Snow collects on
 * upward-facing surfaces; vertical fascia remains visible. No extra geometry. */
export function roofWeather(mat:THREE.MeshStandardMaterial,snow:{value:number},wet:{value:number}){
  const previous=mat.onBeforeCompile,previousKey=mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile=(shader,renderer)=>{
    previous.call(mat,shader,renderer);
    shader.uniforms.uRoofSnow=snow;shader.uniforms.uRoofWet=wet;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float vRoofUp; varying vec3 vRoofLocal;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vRoofLocal=position;vec3 rn=normal;
        #ifdef USE_INSTANCING
          rn=normalize(mat3(instanceMatrix)*rn);
        #endif
        vRoofUp=normalize(mat3(modelMatrix)*rn).y;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vRoofUp; varying vec3 vRoofLocal; uniform float uRoofSnow; uniform float uRoofWet;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float grain=.5+.5*sin(vRoofLocal.x*34.0+sin(vRoofLocal.z*23.0)*1.7)*cos(vRoofLocal.z*29.0);
        float layer=smoothstep(.2,.8,vRoofUp)*smoothstep(.10,.83,uRoofSnow+grain*.23)*smoothstep(.01,.20,uRoofSnow);
        diffuseColor.rgb*=mix(1.0,.72,uRoofWet*(1.0-layer));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.87,.86),layer*.88);`);
  };
  mat.customProgramCacheKey=()=> previousKey()+'-earth-roof-weather-v1';return mat;
}
class Batch {
  readonly map=new Map<THREE.Material,THREE.Matrix4[]>();
  readonly o=new THREE.Object3D();
  constructor(readonly geo:THREE.BufferGeometry,readonly root:THREE.Group){}
  box(m:THREE.Material,p:V,s:V,rot:V=[0,0,0]){
    this.o.position.set(...p);this.o.scale.set(...s);this.o.rotation.set(...rot);this.o.updateMatrix();this.put(m);
  }
  rod(m:THREE.Material,a:V,b:V,r:number){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),d=end.clone().sub(start);
    this.o.position.copy(start).addScaledVector(d,.5);this.o.scale.set(r,d.length(),r);
    this.o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());this.o.updateMatrix();this.put(m);
  }
  private put(m:THREE.Material){let a=this.map.get(m);if(!a)this.map.set(m,a=[]);a.push(this.o.matrix.clone());}
  flush(prefix:string){
    for(const [mat,arr] of this.map){const m=new THREE.InstancedMesh(this.geo,mat,arr.length);m.name=prefix+'-'+mat.name;arr.forEach((x,i)=>m.setMatrixAt(i,x));m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.renderOrder=8;m.castShadow=true;m.receiveShadow=true;this.root.add(m);}
  }
}
function sign(r:D[],title:string,sub:string,color:string){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');c.width=512;c.height=176;const ctx=c.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#263b40';ctx.fillRect(0,0,512,176);
  ctx.fillStyle=color;ctx.fillRect(0,0,12,176);ctx.fillRect(25,139,111,4);
  ctx.fillStyle='#f1ebdc';ctx.font='bold 32px Arial';ctx.textBaseline='middle';ctx.fillText(title,24,55);
  ctx.fillStyle=color;ctx.font='23px Arial';ctx.fillText(sub,24,105);
  const t=use(r,new THREE.CanvasTexture(c));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function mesh(r:D[],root:THREE.Group,name:string,g:THREE.BufferGeometry,m:THREE.Material,p:V,rot:V=[0,0,0]){
  const o=new THREE.Mesh(use(r,g),m);o.name=name;o.position.set(...p);o.rotation.set(...rot);o.renderOrder=8;o.castShadow=m instanceof THREE.MeshStandardMaterial&&m.opacity>.98;o.receiveShadow=o.castShadow;root.add(o);return o;
}
export interface StationModels {
  update(x:number,z:number,light:number,time?:number,wind?:number,snowCover?:number,wet?:number):void;isBlocked(x:number,z:number):boolean;
  walkableHeight(x:number,z:number):number|null;
  readonly stations:readonly EarthStation[];
  readonly shadowPads:readonly {x:number;z:number;rx:number;rz:number}[];
  dispose():void;
}
export function buildEarthStationModels(options:EarthWorldModelOptions,parent:THREE.Group):StationModels{
  const resources:D[]=[],records:{station:EarthStation;root:THREE.Group;interior:THREE.Group;shape:Shape;ground:number;rects:Rect[];lamps:THREE.MeshStandardMaterial[];glass:THREE.MeshStandardMaterial;banner:THREE.Mesh;bannerTime:{value:number};bannerWind:{value:number};flame?:THREE.Group}[]=[];
  const boxGeo=use(resources,new THREE.BoxGeometry(1,1,1)),rodGeo=use(resources,new THREE.CylinderGeometry(1,1,1,8));
  const stationSnow={value:0},stationWet={value:0};
  const surfaces=use(resources,createArchitectureMaterials(options.softwareGl));
  const black=material(resources,'matte-ink-hardware',0x37464b,.74,.12);
  const steel=material(resources,'weathered-steel',0xabb9ac,.62,.25);
  const white=material(resources,'ivory-plaster',0xe7d8b9,.95);
  const stone=surfaces.apply(material(resources,'stone-foundation',0xb9b6a6,.98),'masonry');
  const blue=surfaces.apply(material(resources,'solar-cell-blue',0x426276,.60,.16),'solar');
  const darkWood=surfaces.apply(material(resources,'warm-dark-timber',0x8b6650,.91),'timber');
  const lightWood=surfaces.apply(material(resources,'oiled-deck-boards',0xd9b590,.90),'timber');
  const matCloth=surfaces.apply(material(resources,'textile-olive',0x829987,.97),'weave');
  surfaces.apply(white,'plaster');surfaces.apply(steel,'metal');surfaces.apply(black,'metal');
  const metalTrim=material(resources,'brass-millwork',0xd6b988,.58,.3);
  const pottery=material(resources,'coral-ceramic',0xc9796f,.93);
  const foliage=material(resources,'planter-leaf-sage',0x56815f,.93),blossom=material(resources,'planter-alpine-blooms',0xd9968a,.95);
  const screen=material(resources,'instrument-screen',0x274b58,.45);screen.emissive=new THREE.Color(0x4fa1a2);screen.emissiveIntensity=.28;
  const leafGeo=use(resources,new THREE.IcosahedronGeometry(1,0));
  const roundedGeo=use(resources,options.softwareGl?new THREE.BoxGeometry(1,1,1):new RoundedBoxGeometry(1,1,1,1,.09));
  const cube=new THREE.BoxGeometry(1,1,1);
  use(resources,cube);
  for(const station of EARTH_STATIONS.slice(1)){
    const id=station.id as keyof typeof LAYOUTS,l=LAYOUTS[id],ground=options.sample(station.x,station.z).height,y=l.lift;
    const root=new THREE.Group();root.name='earth-station-'+id;root.position.set(station.x,ground,station.z);parent.add(root);
    const interior=new THREE.Group();interior.name=id+'-interior';root.add(interior);
    const b=new Batch(boxGeo,root),r=new Batch(rodGeo,root),ib=new Batch(boxGeo,interior),ir=new Batch(rodGeo,interior),plants=new Batch(leafGeo,root),soft=new Batch(roundedGeo,interior);
    const rects:Rect[]=[];
    const collision=(cx:number,cz:number,rx:number,rz:number)=>rects.push([cx,cz,rx+.075,rz+.075]);
    const wall=material(resources,id+'-wall-cladding',id==='lodge'?0xb18a63:id==='science'?0xd9d6bd:0xc9bba4,.9);
    surfaces.apply(wall,id==='lodge'?'timber':id==='science'?'plaster':'masonry');
    const roof=material(resources,id+'-roof',id==='lodge'?0x4c4b43:id==='science'?0x496d72:0x364352,.77,.08);
    surfaces.apply(roof,id==='lodge'?'slate':'metal');roofWeather(roof,stationSnow,stationWet);
    const accent=material(resources,id+'-enamel',id==='lodge'?0xc76c55:id==='science'?0x529d9d:0xa78d71,.72);
    const lamp=material(resources,id+'-warm-lanterns',0xffe8ad,.67);lamp.emissive=new THREE.Color(0xffbf79);lamp.emissiveIntensity=.48;
    const glass=material(resources,id+'-window-glass',0x9ec6be,.29,.07);glass.opacity=.19;glass.depthWrite=false;glass.side=THREE.DoubleSide;glass.emissive=new THREE.Color(0xffc38a);glass.emissiveIntensity=.025;
    function pane(p:V,s:V){
      const o=new THREE.Mesh(cube,glass);o.name=id+'-transparent-window';o.position.set(...p);o.scale.set(...s);o.renderOrder=8.2;root.add(o);
    }
    // Piers fitted to actual terrain; full plank deck, front steps and cable railing.
    for(const xx of [-l.deckX+.42,0,l.deckX-.42])for(const zz of [l.back+.45,0,l.front-.45]){
      const gy=options.sample(station.x+xx,station.z+zz).height-ground,h=Math.max(.15,y-.10-gy);
      b.box(stone,[xx,gy+h*.5,zz],[.40,h,.40]);b.box(black,[xx,y-.13,zz],[.54,.14,.54]);
    }
    const depth=l.front-l.back;
    b.box(darkWood,[0,y-.085,(l.front+l.back)*.5],[l.deckX*2,.16,depth]);
    const plankCount=Math.ceil(depth/.245);
    for(let j=0;j<plankCount;j++){
      const dz=depth/plankCount;b.box(j%8===0?darkWood:lightWood,[0,y-.018,l.back+(j+.5)*dz],[l.deckX*2,.046,dz-.012]);
    }
    const steps=7,dz=(l.end-l.front)/steps,bottom=options.sample(station.x,station.z+l.end).height-ground;
    if(id==='science'){
      // True sloped accessible ramp instead of visually sloped but discrete
      // physics steps. The top surface matches walkableHeight exactly.
      const run=l.end-l.front,slope=Math.atan2(bottom-y,run),length=Math.hypot(run,bottom-y);
      b.box(darkWood,[0,(y+bottom)*.5-.075,(l.front+l.end)*.5],[1.90,.15,length],[-slope,0,0]);
      b.box(lightWood,[0,(y+bottom)*.5-.019,(l.front+l.end)*.5],[1.87,.04,length],[-slope,0,0]);
      for(let j=0;j<9;j++){const t=(j+.5)/9,zz=l.front+run*t,yy=y+(bottom-y)*t;b.box(black,[0,yy+.012,zz],[1.84,.022,.026],[-slope,0,0]);}
    }else for(let i=0;i<steps;i++){
      const z=l.front+(i+.5)*dz,top=y+(bottom-y)*(i+1)/steps,gy=options.sample(station.x,station.z+z).height-ground;
      const h=Math.max(.065,top-gy+.03);b.box(lightWood,[0,top-h*.5,z],[1.9,h,dz+.012]);b.box(accent,[0,top+.012,z+dz*.43],[1.9,.019,.032]);
      // Contrasting stair nosing delineates real tread edges at dusk.
      b.box(steel,[0,top-.013,z+dz*.46],[1.89,.032,.041]);
    }
    for(const side of [-1,1]){
      r.rod(black,[side*.97,y+.88,l.front],[side*.97,bottom+.88,l.end],.036);
      for(const zz of [l.front,l.front+(l.end-l.front)*.5,l.end]){
        const t=(zz-l.front)/(l.end-l.front),h=y+(bottom-y)*t;
        r.rod(black,[side*.97,h,zz],[side*.97,h+.88,zz],.031);
      }
      collision(side*.99,(l.front+l.end)*.5,.035,(l.end-l.front)*.5);
    }
    const rail=(ax:number,az:number,bx:number,bz:number)=>{
      const d=Math.hypot(bx-ax,bz-az),n=Math.ceil(d/1.8);
      for(let j=0;j<=n;j++){const t=j/n,xx=ax+(bx-ax)*t,zz=az+(bz-az)*t;r.rod(black,[xx,y,zz],[xx,y+.92,zz],.032);}
      for(const h of [.25,.49,.92])r.rod(black,[ax,y+h,az],[bx,y+h,bz],h===.92?.034:.014);
      collision((ax+bx)*.5,(az+bz)*.5,Math.abs(bx-ax)*.5+.04,Math.abs(bz-az)*.5+.04);
    };
    rail(-l.deckX,l.back,-l.deckX,l.front);rail(l.deckX,l.back,l.deckX,l.front);
    rail(-l.deckX,l.back,l.deckX,l.back);rail(-l.deckX,l.front,-1.0,l.front);rail(1.0,l.front,l.deckX,l.front);
    // Envelope with front open central doorway, recessed windows and continuous jambs.
    const X=l.halfX,Z=l.halfZ,H=l.wallH;const sill=.86,windowH=1.25,door=1.0;
    b.box(wall,[0,y+H*.5,-Z],[X*2,H,.16]);collision(0,-Z,X,.09);
    for(const side of [-1,1]){
      b.box(wall,[side*X,y+sill*.5,0],[.16,sill,Z*2]);
      b.box(wall,[side*X,y+(H+sill+windowH)*.5,0],[.16,H-sill-windowH,Z*2]);
      for(const zz of [-Z,-Z/3,Z/3,Z])b.box(black,[side*X,y+sill+windowH*.5,zz],[.19,windowH,.10]);
      for(const zz of [-Z*2/3,0,Z*2/3])pane([side*X,y+sill+windowH*.5,zz],[.031,windowH,Z*2/3-.13]);
      collision(side*X,0,.09,Z);
      const wing=(X-door)/2,xx=side*(door+wing);
      b.box(wall,[xx,y+sill*.5,Z],[X-door,sill,.16]);
      b.box(wall,[xx,y+(H+sill+windowH)*.5,Z],[X-door,H-sill-windowH,.16]);
      for(const xx of [side*door,side*X,side*(door+wing)])b.box(black,[xx,y+sill+windowH*.5,Z],[.11,windowH,.19]);
      for(const offset of [-wing*.5,wing*.5])pane([xx+offset*side,y+sill+windowH*.5,Z],[wing-.12,windowH,.033]);
      collision(xx,Z,wing,.09);
      b.box(black,[side*door,y+1.11,Z],[.14,2.22,.19]);
    }
    b.box(wall,[0,y+(H+2.22)*.5,Z],[2*door,H-2.22,.16]);b.box(black,[0,y+2.22,Z],[2.15,.12,.22]);
    // Fully open sliding door leaves visible in their parked positions.
    // The entrance remains 1.8m clear; panels rest flush against the existing
    // collidable wall and cannot create an invisible barrier in the opening.
    const doorMat=id==='lodge'?darkWood:id==='science'?white:accent;
    b.box(black,[0,y+2.29,Z+.23],[4.05,.075,.095]);
    for(const side of [-1,1]){
      const dx=side*1.49;
      for(const edge of [-.44,.44])b.box(black,[dx+edge,y+1.065,Z+.187],[.07,2.12,.082]);
      for(const edge of [.04,1.06,2.09])b.box(black,[dx,y+edge,Z+.187],[.92,.08,.082]);
      b.box(doorMat,[dx,y+.56,Z+.237],[.79,1.0,.045]);
      if(id==='lodge'){
        for(let j=0;j<5;j++)b.box(lightWood,[dx-.31+j*.155,y+1.56,Z+.238],[.139,.91,.045]);
      }else pane([dx,y+1.57,Z+.239],[.79,.93,.026]);
      b.box(steel,[dx-side*.31,y+1.20,Z+.294],[.052,.26,.048]);
      b.box(steel,[dx,y+2.17,Z+.25],[.20,.078,.076]);
    }
    b.box(steel,[0,y+.013,Z+.045],[1.85,.026,.31]);
    b.box(matCloth,[0,y+.023,Z+.68],[1.42,.027,.64]);
    for(let j=0;j<6;j++)b.box(darkWood,[-.57+j*.228,y+.039,Z+.68],[.028,.010,.56]);
    b.box(black,[0,y+2.24,Z+.31],[.84,.082,.20]);b.box(lamp,[0,y+2.215,Z+.30],[.68,.038,.15]);
    // Millwork: deep exterior sills, painted reveal strips and lintels.
    // All are shallow wall attachments; the doorway and collision stay clear.
    for(const side of [-1,1]){
      b.box(darkWood,[side*(X+.08),y+sill-.035,0],[.24,.11,Z*2+.025]);
      b.box(white,[side*(X+.075),y+sill+windowH+.06,0],[.22,.095,Z*2]);
      b.box(darkWood,[side*(X+0.075),y+.13,0],[.11,.20,Z*2]);
      const cx=side*(door+(X-door)*.5);
      b.box(darkWood,[cx,y+sill-.035,Z+.11],[X-door-.12,.105,.24]);
      b.box(white,[cx,y+sill+windowH+.06,Z+.08],[X-door-.08,.10,.21]);
      for(const zz of [-Z+.09,Z-.09])b.box(accent,[side*(X+.04),y+H*.5,zz],[.15,H,.13]);
      for(const h of [y+.22,y+H-.19])b.box(steel,[side*(X+.10),h,Z-.12],[.035,.12,.12]);
      for(const edge of [side*(X-.14),side*(door+.14)]){
        b.box(darkWood,[edge,y+1.46,Z-.08],[.075,1.34,.06]);
        b.box(metalTrim,[edge,y+1.46,Z-.119],[.025,.90,.023]);
      }
      // Downspouts and elbow joinery stay flush to the front corners.
      r.rod(steel,[side*(X+.18),y+.08,Z+.15],[side*(X+.18),y+H+.05,Z+.15],.038);
      r.rod(steel,[side*(X+.18),y+H+.05,Z+.15],[side*(X+.18),y+H+.17,Z+.36],.043);
    }
    // Rafters beneath the overhang and visible timber ceiling ribs.
    for(let j=0;j<7;j++){
      const zz=-Z+j*Z/3;
      ib.box(darkWood,[0,y+H-.06,zz],[X*2-.14,.14,.12]);
    }
    // Roofs have distinct silhouettes and standing seams.
    if(id==='lodge'){
      for(const side of [-1,1])for(let j=1;j<5;j++){const yy=y+.14+j*.14;b.box(darkWood,[side*X,yy,0],[.025,.022,Z*2-.10]);b.box(darkWood,[side*(door+(X-door)/2),yy,Z+.091],[X-door-.10,.022,.022]);}
      const rise=1.86,radius=X+.46,a=Math.atan(rise/radius),length=Math.hypot(radius,rise);
      for(const side of [-1,1]){
        b.box(roof,[side*radius*.5,y+H+rise*.5,0],[length+.16,.17,(Z+.58)*2],[0,0,-side*a]);
        for(let j=0;j<14;j++)b.box(darkWood,[side*radius*.5,y+H+rise*.5+.10,-Z-.4+j*.53],[length+.10,.038,.035],[0,0,-side*a]);
      }
      const shape=new THREE.Shape();shape.moveTo(-X,0);shape.lineTo(X,0);shape.lineTo(0,rise);shape.closePath();
      wall.side=THREE.DoubleSide;
      for(const zz of [-Z,Z])mesh(resources,root,'lodge-gable',new THREE.ShapeGeometry(shape),wall,[0,y+H,zz]);
      for(const zz of [-Z-.01,Z+.01]){
        for(const side of [-1,1])r.rod(darkWood,[side*X,y+H+.015,zz],[0,y+H+rise,zz],.085);
        r.rod(darkWood,[-X,y+H+.05,zz],[X,y+H+.05,zz],.074);
        r.rod(darkWood,[0,y+H+.06,zz],[0,y+H+rise-.07,zz],.062);
      }
      r.rod(steel,[0,y+H+rise+.12,-Z-.65],[0,y+H+rise+.12,Z+.65],.075);
      for(const side of [-1,1])r.rod(steel,[side*(X+.48),y+H-.04,-Z-.64],[side*(X+.48),y+H-.04,Z+.64],.074);
      // Masonry chimney with warm glowing firebox inside. Compact and not climbable.
      b.box(stone,[-2.95,y+H+1.0,-1.77],[.87,2.65,.94]);b.box(black,[-2.95,y+H+2.35,-1.77],[1.05,.13,1.12]);
    }else if(id==='science'){
      const slope=.105;
      b.box(roof,[0,y+H+.27,0],[(X+.55)*2,.18,(Z+.55)*2],[0,0,slope]);
      b.box(white,[0,y+H+.04,0],[(X+.48)*2,.22,(Z+.52)*2],[0,0,slope]);
      for(let i=0;i<12;i++)b.box(black,[0,y+H+.39,-Z-.42+i*.54],[(X+.49)*2,.025,.032],[0,0,slope]);
    }else{
      b.box(roof,[0,y+H+.08,0],[(X+.45)*2,.20,(Z+.50)*2]);
      // Circular astronomical dome with contrasting rotating slit, dish and telescope.
      const domeR=1.97,domeCenter=y+H+.64;
      mesh(resources,root,'ridge-dome-base',new THREE.CylinderGeometry(domeR*1.04,domeR*1.04,.53,32),stone,[0,y+H+.36,-.5]);
      mesh(resources,root,'ridge-observatory-dome',new THREE.SphereGeometry(domeR,32,20,0,Math.PI*2,0,Math.PI/2),roof,[0,domeCenter,-.5]);
      mesh(resources,root,'ridge-observatory-slit',new THREE.SphereGeometry(domeR+.025,8,16,Math.PI*.30,Math.PI*.18,0,Math.PI/2),black,[0,domeCenter,-.5]);
      for(let i=0;i<12;i++){const a=i*Math.PI/6;r.rod(steel,[Math.cos(a)*1.98,domeCenter,Math.sin(a)*1.98-.5],[Math.cos(a)*1.92,domeCenter+.34,Math.sin(a)*1.92-.5],.015);}
      mesh(resources,root,'ridge-telescope-optics',new THREE.CylinderGeometry(.29,.34,1.65,18),steel,[.10,domeCenter+1.10,.24],[.58,0,.18]);
    }
    // Interior useable circulation and distinctive furniture.
    ib.box(matCloth,[0,y+.009,0],[Math.min(X*1.3,5.2),.018,Z*1.2]);
    const table=(x:number,z:number,w:number,d:number)=>{
      ib.box(lightWood,[x,y+.79,z],[w,.11,d]);for(const dx of [-w/2+.12,w/2-.12])for(const dz of [-d/2+.11,d/2-.11])ib.box(black,[x+dx,y+.37,z+dz],[.067,.74,.067]);
      collision(x,z,w*.5,d*.5);
    };
    const shelf=(x:number,z:number,w:number,depth:number)=>{
      ib.box(darkWood,[x,y+1.0,z],[w,2.05,.09]);for(let k=0;k<4;k++)ib.box(lightWood,[x,y+.34+k*.49,z+.12],[w,.055,depth]);
      for(const xx of [x-w*.5+.04,x+w*.5-.04])ib.box(darkWood,[xx,y+1.02,z+.12],[.085,2.04,depth]);collision(x,z+.12,w*.5,depth*.55);
      for(let k=0;k<4;k++)for(let j=0;j<4;j++)ib.box(j%3===0?accent:j%3===1?white:black,[x-w*.40+j*w*.22,y+.48+k*.49,z+.18],[w*.13,.21+(j%2)*.07,.19]);
    };
    if(id==='lodge'){
      ib.box(stone,[-2.95,y+.74,-2.42],[1.48,1.48,.66]);ib.box(black,[-2.95,y+.46,-2.05],[.92,.66,.06]);
      ib.box(steel,[-2.95,y+.89,-2.015],[1.24,.085,.11]);
      ib.box(lightWood,[-2.95,y+1.48,-2.31],[1.60,.11,.82]);
      for(const xx of [-3.46,-2.44])ib.box(darkWood,[xx,y+.46,-2.005],[.065,.70,.08]);
      ib.box(lamp,[-2.95,y+.25,-2.00],[.61,.13,.055]);
      for(let k=0;k<4;k++)ib.box(darkWood,[-3.23+k*.18,y+.28,-1.97],[.26,.10,.12],[0,0,k*.23]);collision(-2.95,-2.38,.8,.41);
      table(.15,-1.65,2.12,.85);
      // Cups, notebook, kettle and folded blanket make the lodge lived-in.
      for(const xx of [-.52,.65]){
        mesh(resources,interior,'lodge-ceramic-mug',new THREE.CylinderGeometry(.058,.050,.105,10),pottery,[xx,y+.90,-1.62]);
        mesh(resources,interior,'lodge-mug-handle',new THREE.TorusGeometry(.036,.010,6,10),white,[xx+.057,y+.90,-1.62],[0,Math.PI/2,0]);
      }
      ib.box(white,[.07,y+.852,-1.73],[.40,.027,.28],[0,.2,0]);ib.box(accent,[.07,y+.871,-1.73],[.35,.014,.23],[0,.2,0]);
      mesh(resources,interior,'lodge-kettle',new THREE.SphereGeometry(.13,12,9),darkWood,[.67,y+.96,-1.72]);
      for(const zz of [-.08,1.32]){ib.box(accent,[-2.9,y+.68,zz],[.80,.10,.52]);ib.box(white,[-2.90,y+.76,zz-.06],[.65,.07,.35]);}

      for(const xx of [-2.90,2.88]){
        ib.box(darkWood,[xx,y+.34,.55],[.82,.29,2.08]);soft.box(matCloth,[xx,y+.54,.55],[.82,.25,2.02]);soft.box(white,[xx,y+.70,-.15],[.69,.11,.42]);soft.box(accent,[xx,y+.686,.93],[.84,.10,1.06]);for(let j=0;j<5;j++)ib.box(matCloth,[xx,y+.741,.53+j*.19],[.78,.018,.058]);collision(xx,.55,.43,1.04);
      }
      shelf(2.5,-2.72,1.68,.44);
      // Porch woodpile and camp bench.
      for(let k=0;k<3;k++)for(let j=0;j<5;j++)r.rod(lightWood,[-5.12+j*.19,y+.10+k*.19,-2.5],[-5.12+j*.19,y+.10+k*.19,-1.93],.091);
      collision(-4.74,-2.2,.51,.39);
    }else if(id==='science'){
      table(-1.6,-1.52,2.3,.75);table(2.35,-.4,.84,2.30);
      // Workbench instruments, labeled sample tubes and microscope optics.
      ib.box(black,[-2.0,y+.94,-1.52],[.46,.21,.34]);ib.box(steel,[-2.0,y+1.26,-1.58],[.085,.68,.073]);
      ir.rod(black,[-2.0,y+1.42,-1.58],[-1.78,y+1.20,-1.48],.048);
      for(let j=0;j<6;j++){ib.box(white,[-1.12+j*.14,y+.91,-1.54],[.085,.14,.08]);ib.box(accent,[-1.12+j*.14,y+.99,-1.54],[.09,.035,.085]);}
      for(let j=0;j<3;j++){ib.box(black,[2.36,y+.93,-1.22+j*.80],[.63,.17,.49]);ib.box(accent,[2.32,y+1.06,-1.22+j*.80],[.45,.07,.24]);}
      shelf(0,-2.35,1.7,.36);
      // Live dashboard screens with original colored telemetry bars and
      // tiered sample racks, no text/brand assets.
      ib.box(black,[-1.61,y+1.19,-1.77],[.68,.49,.065]);ib.box(screen,[-1.61,y+1.19,-1.724],[.60,.42,.025]);
      for(let j=0;j<5;j++)ib.box(j%2===0?accent:white,[-1.84+j*.12,y+1.06+j*.018,-1.705],[.075,.035+j*.019,.012]);
      for(let j=0;j<4;j++)ir.rod(pottery,[-.72+j*.12,y+.84,-1.45],[-.72+j*.12,y+.98,-1.45],.036);
      ib.box(matCloth,[2.35,y+1.11,.52],[.55,.15,.45]);

    }else{
      table(-1.4,-1.72,2.10,.83);shelf(2.0,-2.75,2.0,.44);
      ib.box(black,[-1.4,y+.87,-1.70],[.83,.027,.53]);ib.box(white,[-1.4,y+.892,-1.70],[.73,.012,.43]);
      // Original constellation plotting board; dark field and pale stars.
      ib.box(darkWood,[-1.34,y+1.65,-2.88],[1.52,.87,.09]);ib.box(blue,[-1.34,y+1.65,-2.823],[1.43,.78,.024]);
      for(let i=0;i<15;i++){const xx=-1.97+((i*37)%126)*.010,yy=y+1.31+((i*23)%67)*.010;ib.box(white,[xx,yy,-2.80],[.023,.023,.012]);}
      for(let i=0;i<3;i++)ib.box(black,[-.44+i*.31,y+.88,-1.62],[.27,.18,.28]);

      // A telescope with actual tripod legs, articulated tube and ocular ring.
      const telescope=new THREE.Group();telescope.name='interior-observatory-telescope';interior.add(telescope);
      const tx=2.56,tz=.30;
      for(let k=0;k<3;k++){const a=k*Math.PI*2/3;ir.rod(black,[tx,y+1.04,tz],[tx+Math.cos(a)*.48,y+.04,tz+Math.sin(a)*.48],.037);}
      ir.rod(steel,[tx-.38,y+1.18,tz+.12],[tx+.42,y+1.77,tz-.20],.135);
      ir.rod(black,[tx+.30,y+1.68,tz-.16],[tx+.47,y+1.81,tz-.22],.159);collision(tx,tz,.56,.56);
    }
    // Interior pendants, porcelain mugs and visible warm porch lanterns.
    for(const xx of [-1.35,1.35]){
      ir.rod(black,[xx,y+H-.08,-.18],[xx,y+H-.53,-.18],.016);
      mesh(resources,interior,id+'-pendant-shade',new THREE.ConeGeometry(.23,.28,8,1,true),lamp,[xx,y+H-.59,-.18],[Math.PI,0,0]);
      b.box(black,[xx,y+2.09,Z+.17],[.21,.32,.22]);b.box(lamp,[xx,y+2.06,Z+.30],[.12,.19,.04]);
    }
    // Exterior bench — actually collidable only at its seat footprint.
    b.box(lightWood,[l.deckX-.65,y+.46,-.45],[.53,.13,1.75]);b.box(darkWood,[l.deckX-.91,y+.78,-.45],[.09,.53,1.75]);
    for(const zz of [-1.06,.16])b.box(black,[l.deckX-.65,y+.22,zz],[.34,.44,.075]);collision(l.deckX-.65,-.45,.32,.93);
    // Independent compact solar panel / meteorology fixture, grounded on pad.
    const solarX=-l.deckX+.62,solarZ=-l.back*.36;
    for(const zz of [-.55,.55])r.rod(black,[solarX,y,solarZ+zz],[solarX,y+1.15,solarZ+zz],.042);
    const tilt=-.45;b.box(black,[solarX,y+1.37,solarZ],[1.02,.095,1.33],[tilt,0,0]);
    for(let a=0;a<4;a++)for(let j=0;j<5;j++){
      const z=(j-2)*.247;b.box(blue,[solarX+(a-1.5)*.241,y+1.37+Math.cos(tilt)*.060-Math.sin(tilt)*z,solarZ+Math.cos(tilt)*z+Math.sin(tilt)*.060],[.225,.022,.230],[tilt,0,0]);
    }collision(solarX,solarZ,.61,.75);
    const mastX=l.deckX-.5,mastZ=l.back+.58;
    r.rod(black,[mastX,y,mastZ],[mastX,y+2.9,mastZ],.035);r.rod(steel,[mastX-.26,y+2.73,mastZ],[mastX+.26,y+2.73,mastZ],.02);
    mesh(resources,root,id+'-weather-sensor',new THREE.IcosahedronGeometry(.12,0),accent,[mastX,y+2.92,mastZ]);collision(mastX,mastZ,.09,.09);
    // Living entrance décor: planted troughs and an original fabric pennant
    // flutters on the facade corner, far from the central walking corridor.
    for(const side of [-1,1]){
      const xx=side*(l.deckX-1.27),zz=l.front-.52;
      b.box(pottery,[xx,y+.24,zz],[1.05,.47,.52]);b.box(darkWood,[xx,y+.48,zz],[.94,.07,.43]);collision(xx,zz,.53,.27);
      for(let k=0;k<5;k++){
        const px=xx-.39+k*.19,py=y+.51;
        plants.box(foliage,[px,py+.14,zz],[.15,.22,.16],[0,k*.62,k*.14]);
        plants.box(blossom,[px+.025,py+.31,zz+.04],[.064,.075,.065]);
      }
    }
    const bannerTime={value:0},bannerWind={value:.2};
    const fabric=material(resources,id+'-woven-station-banner',id==='lodge'?0xb85f4f:id==='science'?0x4d9294:0xc79a61,.92);
    fabric.side=THREE.DoubleSide;
    fabric.onBeforeCompile=shader=>{
      shader.uniforms.uStationTime=bannerTime;shader.uniforms.uStationWind=bannerWind;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uStationTime; uniform float uStationWind;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfloat fold=pow(clamp(uv.x,0.,1.),1.35);transformed.z+=fold*(.018+.098*uStationWind)*sin(uv.x*12.-uStationTime*3.1+uv.y*2.7);');
    };fabric.customProgramCacheKey=()=> 'station-banner-v1';
    const flagGeometry=use(resources,new THREE.PlaneGeometry(.82,.39,15,5));flagGeometry.translate(.41,0,0);
    const banner=new THREE.Mesh(flagGeometry,fabric);banner.name=id+'-wind-banner';banner.position.set(-l.deckX+.48,y+2.17,l.front-.62);banner.renderOrder=8;root.add(banner);
    r.rod(black,[-l.deckX+.48,y+.03,l.front-.62],[-l.deckX+.48,y+2.43,l.front-.62],.035);
    collision(-l.deckX+.48,l.front-.62,.06,.06);
    // Soft amber floor-level runway markers, physically flush with planks.
    for(const side of [-1,1])for(const zz of [l.front-.14,l.front-.80,Z+.12])b.box(lamp,[side*.83,y+.039,zz],[.10,.045,.18]);
    let flame:THREE.Group|undefined;
    if(id==='lodge'){
      flame=new THREE.Group();flame.name='lodge-hearth-flame';flame.position.set(-2.95,y+.40,-1.98);interior.add(flame);
      const ember=material(resources,'hearth-ember',0xf4a761,.95);ember.emissive=new THREE.Color(0xf79345);ember.emissiveIntensity=.75;
      for(let j=0;j<4;j++)mesh(resources,flame,'hearth-small-flame',new THREE.IcosahedronGeometry(.07,0),ember,[-.22+j*.145,.045+(j%2)*.055,.005+j*.015]);
    }
    const captions={lodge:['CASA DO GUARDA','REFÚGIO • DESCANSO','#e9aa86'],science:['ESTAÇÃO DA LAGOA','PESQUISA • AMOSTRAS','#8ccbc3'],ridge:['OBSERVATÓRIO','CÉU • MIRANTE','#e5bc88']} as const;
    const [title,sub,tint]=captions[id],tex=sign(resources,title,sub,tint);
    const signY=id==='lodge'?y+2.47:y+H+(id==='science'?.23:.10),signFront=id==='lodge'?Z+.12:Z+.63;
    b.box(black,[0,signY,signFront],[2.68,.47,.09]);
    if(tex){const signMaterial=use(resources,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:true,depthTest:true}));mesh(resources,root,id+'-entry-sign',new THREE.PlaneGeometry(2.64,.44),signMaterial,[0,signY,signFront+.052]);}
    // Trailhead post stands beside the approach, never blocks the walking line.
    const signX=1.68,signZ=l.end+.14,sy=options.sample(station.x+signX,station.z+signZ).height-ground;
    r.rod(black,[signX,sy,signZ],[signX,sy+1.36,signZ],.046);b.box(roof,[signX,sy+1.17,signZ],[.94,.41,.09]);
    if(tex){const m=use(resources,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:true}));mesh(resources,root,id+'-direction-marker',new THREE.PlaneGeometry(.91,.39),m,[signX,sy+1.17,signZ+.047]);}
    collision(signX,signZ,.08,.08);
    soft.flush(id+'-soft-furnishings');plants.flush(id+'-planter-batches');b.flush(id+'-architecture');r.flush(id+'-metalwork');ib.flush(id+'-interior-furnishings');ir.flush(id+'-instruments');
    records.push({station,root,interior,shape:l,ground,rects,lamps:[lamp],glass,banner,bannerTime,bannerWind,flame});
  }
  return {
    stations:EARTH_STATIONS,shadowPads:records.map(v=>({x:v.station.x,z:v.station.z+(v.shape.front+v.shape.back)/2,rx:v.shape.deckX+.45,rz:(v.shape.front-v.shape.back)/2+.48})),
    update(x,z,light,time=0,wind=0,snowCover=0,wet=0){
      stationSnow.value=Math.max(0,Math.min(1,snowCover));stationWet.value=Math.max(0,Math.min(1,wet));
      for(const rec of records){
        rec.root.position.set(rec.station.x-x,rec.ground,rec.station.z-z);
        const d=Math.hypot(rec.station.x-x,rec.station.z-z);rec.root.visible=d<650;rec.interior.visible=d<63;
        for(const m of rec.lamps)m.emissiveIntensity=.38+(1-light)*.9;
        rec.glass.emissiveIntensity=.025+(1-light)*.23;
        rec.bannerTime.value=time;rec.bannerWind.value=Math.max(.1,Math.min(1,wind));
        if(rec.flame&&rec.interior.visible){rec.flame.scale.y=.80+.22*Math.sin(time*6.4)+.10*Math.sin(time*11.2);rec.flame.rotation.z=Math.sin(time*4.2)*.045;}
      }
    },
    isBlocked(x,z){
      for(const rec of records){const dx=x-rec.station.x,dz=z-rec.station.z;
        if(Math.abs(dx)>rec.shape.deckX+3||dz<rec.shape.back-2||dz>rec.shape.end+2)continue;
        for(const [cx,cz,rx,rz] of rec.rects)if(Math.abs(dx-cx)<rx&&Math.abs(dz-cz)<rz)return true;
      }return false;
    },
    walkableHeight(x,z){
      for(const rec of records){const l=rec.shape,dx=x-rec.station.x,dz=z-rec.station.z;
        if(Math.abs(dx)<=l.deckX&&dz>=l.back&&dz<=l.front)return rec.ground+l.lift;
        if(Math.abs(dx)<=.95&&dz>l.front&&dz<=l.end){const steps=7,i=Math.min(steps-1,Math.floor((dz-l.front)/(l.end-l.front)*steps));const bottom=options.sample(rec.station.x,rec.station.z+l.end).height;const t=rec.station.id==='science'?(dz-l.front)/(l.end-l.front):(i+1)/steps;return rec.ground+l.lift+(bottom-rec.ground-l.lift)*t;}
      }return null;
    },
    dispose(){for(const rec of records)rec.root.removeFromParent();resources.forEach(v=>v.dispose());}
  };
}
