/** Terrain-anchored, walkable and batched architecture for the alpine expedition. */
import * as THREE from 'three';
import {EARTH_HABITAT_X,EARTH_HABITAT_Z,EARTH_LANDMARKS} from './earthTerrain';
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
function texture(r:D[],kind:'wood'|'stone'|'metal'){
  const side=128,p=new Uint8Array(side*side*4);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const noise=((Math.imul(x+55,374761393)^Math.imul(y+8,668265263))>>>0)%171/171;
    const v=kind==='wood'?.78+.10*Math.sin(x*.68+Math.sin(y*.12)*.9)+.06*Math.sin(x*2.61+y*.07)+noise*.09:
      kind==='stone'?.77+noise*.18+.034*Math.sin(x*.19+y*.39):.88+noise*.075+.018*Math.sin(x*.15);
    const i=(y*side+x)*4,c=Math.round(Math.max(0,Math.min(1,v))*255);p[i]=p[i+1]=p[i+2]=c;p[i+3]=255;
  }
  const t=use(r,new THREE.DataTexture(p,side,side,THREE.RGBAFormat));t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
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
    for(const [mat,arr] of this.map){const m=new THREE.InstancedMesh(this.geo,mat,arr.length);m.name=prefix+'-'+mat.name;arr.forEach((x,i)=>m.setMatrixAt(i,x));m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.renderOrder=8;this.root.add(m);}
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
  const o=new THREE.Mesh(use(r,g),m);o.name=name;o.position.set(...p);o.rotation.set(...rot);o.renderOrder=8;root.add(o);return o;
}
export interface StationModels {
  update(x:number,z:number,light:number):void;isBlocked(x:number,z:number):boolean;
  walkableHeight(x:number,z:number):number|null;
  readonly stations:readonly EarthStation[];
  readonly shadowPads:readonly {x:number;z:number;rx:number;rz:number}[];
  dispose():void;
}
export function buildEarthStationModels(options:EarthWorldModelOptions,parent:THREE.Group):StationModels{
  const resources:D[]=[],records:{station:EarthStation;root:THREE.Group;interior:THREE.Group;shape:Shape;ground:number;rects:Rect[];lamps:THREE.MeshStandardMaterial[];glass:THREE.MeshStandardMaterial}[]=[];
  const boxGeo=use(resources,new THREE.BoxGeometry(1,1,1)),rodGeo=use(resources,new THREE.CylinderGeometry(1,1,1,8));
  const woodMap=texture(resources,'wood'),stoneMap=texture(resources,'stone'),metalMap=texture(resources,'metal');
  const black=material(resources,'matte-ink-hardware',0x37464b,.74,.12);
  const steel=material(resources,'weathered-steel',0xabb9ac,.62,.25);
  const white=material(resources,'ivory-plaster',0xe7d8b9,.95);
  const stone=material(resources,'stone-foundation',0x9d9b87,.98);stone.map=stoneMap;
  const blue=material(resources,'solar-cell-blue',0x426276,.48,.16);blue.map=metalMap;
  const darkWood=material(resources,'warm-dark-timber',0x735446,.91);darkWood.map=woodMap;
  const lightWood=material(resources,'oiled-deck-boards',0xc8a17b,.90);lightWood.map=woodMap;
  const matCloth=material(resources,'textile-olive',0x697f72,.97);
  const pottery=material(resources,'coral-ceramic',0xc9796f,.93);
  const cube=new THREE.BoxGeometry(1,1,1);
  use(resources,cube);
  for(const station of EARTH_STATIONS.slice(1)){
    const id=station.id as keyof typeof LAYOUTS,l=LAYOUTS[id],ground=options.sample(station.x,station.z).height,y=l.lift;
    const root=new THREE.Group();root.name='earth-station-'+id;root.position.set(station.x,ground,station.z);parent.add(root);
    const interior=new THREE.Group();interior.name=id+'-interior';root.add(interior);
    const b=new Batch(boxGeo,root),r=new Batch(rodGeo,root),ib=new Batch(boxGeo,interior),ir=new Batch(rodGeo,interior);
    const rects:Rect[]=[];
    const collision=(cx:number,cz:number,rx:number,rz:number)=>rects.push([cx,cz,rx+.075,rz+.075]);
    const wall=material(resources,id+'-wall-cladding',id==='lodge'?0xb18a63:id==='science'?0xd9d6bd:0xc9bba4,.9);
    wall.map=id==='lodge'?woodMap:stoneMap;
    const roof=material(resources,id+'-roof',id==='lodge'?0x4c4b43:id==='science'?0x496d72:0x364352,.77,.08);
    roof.map=metalMap;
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
    for(let i=0;i<steps;i++){
      const z=l.front+(i+.5)*dz,top=y+(bottom-y)*(i+1)/steps,gy=options.sample(station.x,station.z+z).height-ground;
      const h=Math.max(.065,top-gy+.03);b.box(lightWood,[0,top-h*.5,z],[1.9,h,dz+.012]);b.box(accent,[0,top+.012,z+dz*.43],[1.9,.019,.032]);
    }
    for(const side of [-1,1]){
      r.rod(black,[side*.97,y+.88,l.front],[side*.97,bottom+.88,l.end],.036);
      for(const zz of [l.front,l.front+(l.end-l.front)*.5,l.end]){
        const t=(zz-l.front)/(l.end-l.front),h=y+(bottom-y)*t;
        r.rod(black,[side*.97,h,zz],[side*.97,h+.88,zz],.031);
      }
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
    // Roofs have distinct silhouettes and standing seams.
    if(id==='lodge'){
      const rise=1.86,radius=X+.46,a=Math.atan(rise/radius),length=Math.hypot(radius,rise);
      for(const side of [-1,1]){
        b.box(roof,[side*radius*.5,y+H+rise*.5,0],[length+.16,.17,(Z+.58)*2],[0,0,-side*a]);
        for(let j=0;j<14;j++)b.box(darkWood,[side*radius*.5,y+H+rise*.5+.10,-Z-.4+j*.53],[length+.10,.038,.035],[0,0,-side*a]);
      }
      const shape=new THREE.Shape();shape.moveTo(-X,0);shape.lineTo(X,0);shape.lineTo(0,rise);shape.closePath();
      wall.side=THREE.DoubleSide;
      for(const zz of [-Z,Z])mesh(resources,root,'lodge-gable',new THREE.ShapeGeometry(shape),wall,[0,y+H,zz]);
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
      ib.box(lamp,[-2.95,y+.25,-2.00],[.61,.13,.055]);
      for(let k=0;k<4;k++)ib.box(darkWood,[-3.23+k*.18,y+.28,-1.97],[.26,.10,.12],[0,0,k*.23]);collision(-2.95,-2.38,.8,.41);
      table(.15,-1.65,2.12,.85);
      for(const xx of [-2.90,2.88]){
        ib.box(darkWood,[xx,y+.34,.55],[.82,.29,2.08]);ib.box(matCloth,[xx,y+.54,.55],[.82,.25,2.02]);ib.box(white,[xx,y+.70,-.15],[.69,.11,.42]);collision(xx,.55,.43,1.04);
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
    }else{
      table(-1.4,-1.72,2.10,.83);shelf(2.0,-2.75,2.0,.44);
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
    const captions={lodge:['CASA DO GUARDA','REFÚGIO • DESCANSO','#e9aa86'],science:['ESTAÇÃO DA LAGOA','PESQUISA • AMOSTRAS','#8ccbc3'],ridge:['OBSERVATÓRIO','CÉU • MIRANTE','#e5bc88']} as const;
    const [title,sub,tint]=captions[id],tex=sign(resources,title,sub,tint);
    b.box(black,[0,y+2.47,Z+.12],[2.68,.47,.09]);
    if(tex){const signMaterial=use(resources,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:true,depthTest:true}));mesh(resources,root,id+'-entry-sign',new THREE.PlaneGeometry(2.64,.44),signMaterial,[0,y+2.47,Z+.172]);}
    // Trailhead post stands beside the approach, never blocks the walking line.
    const signX=1.68,signZ=l.end+.14,sy=options.sample(station.x+signX,station.z+signZ).height-ground;
    r.rod(black,[signX,sy,signZ],[signX,sy+1.36,signZ],.046);b.box(roof,[signX,sy+1.17,signZ],[.94,.41,.09]);
    if(tex){const m=use(resources,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:true}));mesh(resources,root,id+'-direction-marker',new THREE.PlaneGeometry(.91,.39),m,[signX,sy+1.17,signZ+.047]);}
    collision(signX,signZ,.08,.08);
    b.flush(id+'-architecture');r.flush(id+'-metalwork');ib.flush(id+'-interior-furnishings');ir.flush(id+'-instruments');
    records.push({station,root,interior,shape:l,ground,rects,lamps:[lamp],glass});
  }
  return {
    stations:EARTH_STATIONS,shadowPads:records.map(v=>({x:v.station.x,z:v.station.z+(v.shape.front+v.shape.back)/2,rx:v.shape.deckX+.45,rz:(v.shape.front-v.shape.back)/2+.48})),
    update(x,z,light){
      for(const rec of records){
        rec.root.position.set(rec.station.x-x,rec.ground,rec.station.z-z);
        const d=Math.hypot(rec.station.x-x,rec.station.z-z);rec.root.visible=d<650;rec.interior.visible=d<63;
        for(const m of rec.lamps)m.emissiveIntensity=.38+(1-light)*.9;
        rec.glass.emissiveIntensity=.025+(1-light)*.23;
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
        if(Math.abs(dx)<=.95&&dz>l.front&&dz<=l.end){const steps=7,i=Math.min(steps-1,Math.floor((dz-l.front)/(l.end-l.front)*steps));const bottom=options.sample(rec.station.x,rec.station.z+l.end).height;return rec.ground+l.lift+(bottom-rec.ground-l.lift)*(i+1)/steps;}
      }return null;
    },
    dispose(){for(const rec of records)rec.root.removeFromParent();resources.forEach(v=>v.dispose());}
  };
}
