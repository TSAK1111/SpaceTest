// Unreal cinematic architectural upgrade. All dimensions in metres.
// Builds additional real geometry at the four original playable site anchors.
// Existing shell, deck, entry, paths and station identity remain intact.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {generateArchitectureSurface} from '../src/scene/EarthArchitectureMaterials.ts';

const cache=new Map(),sets=new Map();
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const hash=(a,b,s=0)=>{let n=Math.imul(a+11,374761393)^Math.imul(b+17,668265263)^Math.imul(s+5,2246822519);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
const surface=kind=>{if(!sets.has(kind))sets.set(kind,generateArchitectureSurface(kind,1024));return sets.get(kind);};
function material(name,hex,roughness,metalness=0,kind=null,emission=null){
  const key=name+hex;if(cache.has(key))return cache.get(key);
  const m=new T.MeshStandardMaterial({name,color:hex,roughness,metalness});
  if(kind){const s=surface(kind);m.map=s.albedo;m.bumpMap=s.relief;m.roughnessMap=s.relief;m.bumpScale=s.depth;}
  if(emission){m.emissive=new T.Color(emission);m.emissiveIntensity=2.4;}
  cache.set(key,m);return m;
}
const cedar=[0xb98959,0xc69b70,0xc09972,0x906a4d,0xc5a781,0xa87b54].map((v,i)=>material('hd-cedar-'+i,v,.62,0,'timber'));
const basalt=[0x777870,0x867e70,0x686e6c,0x94918a,0x7e7b77,0x6e6b65].map((v,i)=>material('hd-split-basalt-'+i,v,.88,0,'masonry'));
const metal=material('hd-fascia-anthracite',0x303a40,.30,.64,'metal');
const zinc=material('hd-roof-standing-seam',0x48535a,.35,.63,'metal');
const brass=material('hd-brass-hardware',0xb08c55,.29,.82,'metal');
const rubber=material('hd-shadow-joint',0x23282a,.85,0);
const fabric=material('hd-linen-natural',0xc3bca6,.92,0,'weave');
const glazed=material('hd-porcelain',0xf0e5cd,.24,.02);
const light=material('hd-recessed-warm-led',0xffddb0,.31,0,null,0xffb566);
const letter=material('hd-raised-lettering',0xe6d4ae,.35,.42,'metal');
const stoneMortar=material('hd-stone-mortar',0x4d4c46,.94,0,'plaster');
const boxCache=new Map();
function boxGeometry(w,h,d,r=.012){
 const rr=Math.min(r,w*.22,h*.22,d*.22),key=[w,h,d,rr].map(v=>v.toFixed(4)).join(',');
 if(!boxCache.has(key))boxCache.set(key,new RoundedBoxGeometry(w,h,d,2,rr));
 return boxCache.get(key).clone();
}
// Merge meshes by actual material to retain millimetre precise bevels without
// thousands of unique static-mesh components. Decorative overlay only.
function builder(root){
 const parts=new Map();
 function put(m,g,p,rot=[0,0,0]){
  const R=new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(1,1,1));
  g.applyMatrix4(R);
  if(g.index)g=g.toNonIndexed();
  if(g.attributes.color)g.deleteAttribute('color');
  let list=parts.get(m);if(!list)parts.set(m,list=[]);list.push(g);
 }
 function box(m,p,d,rot=[0,0,0],radius=.012){put(m,boxGeometry(...d,radius),p,rot);}
 function rod(m,a,b,rad=.015){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
  put(m,new T.CylinderGeometry(rad,rad,delta.length(),14,1),start.add(end).multiplyScalar(.5).toArray(),new T.Euler().setFromQuaternion(q).toArray().slice(0,3));
 }
 function flush(){
  for(const [m,geos] of parts){const g=mergeGeometries(geos,false);if(!g)throw Error('Unable to merge architecture '+m.name);
   const o=new T.Mesh(g,m);o.name='hd-detail-'+m.name;o.castShadow=true;o.receiveShadow=true;root.add(o);for(const p of geos)p.dispose();}
 }
 return {box,rod,put,flush};
}
// Staggered stone veneer, physical edges and varied depths. Correct size on site.
// Front faces +Z; side faces ±X. Stacked stones avoid openings.
function stonePanel(b,x0,x1,y0,y1,z,seed=1,axis='front'){
 const rowH=.174,rows=Math.ceil((y1-y0)/rowH);
 for(let j=0;j<rows;j++){
  const bottom=y0+j*rowH,hh=Math.min(rowH,y1-bottom)-.012;if(hh<=.035)continue;
  let left=x0,k=0;
  while(left<x1-.045){
   const length=Math.min(x1-left,.24+hash(j,k,seed)*.61),w=length-.015;
   if(w>.025){const depth=.073+.045*hash(k,j,seed+15),pos=left+length/2,mat=basalt[Math.floor(hash(j,k,seed+4)*basalt.length)%basalt.length];
    if(axis==='front')b.box(mat,[pos,bottom+hh/2,z+depth*.36],[w,hh,depth],[0,0,(hash(k,j,5)-.5)*.013],.011);
    else b.box(mat,[z+(axis==='right'?1:-1)*depth*.40,bottom+hh/2,pos],[depth,hh,w],[0,0,0],.011);
   }
   left+=length;k++;
  }
 }
}
const glyph={
 A:[[[0,0],[.5,1]],[[.5,1],[1,0]],[[.23,.47],[.77,.47]]],
 U:[[[0,1],[0,.20]],[[0,.20],[.21,0]],[[.21,0],[.79,0]],[[.79,0],[1,.2]],[[1,.2],[1,1]]],
 R:[[[0,0],[0,1]],[[0,1],[.76,1]],[[.76,1],[1,.78]],[[1,.78],[.76,.55]],[[.76,.55],[0,.55]],[[.44,.55],[1,0]]],
 O:[[[.20,0],[0,.2]],[[0,.2],[0,.8]],[[0,.8],[.2,1]],[[.2,1],[.8,1]],[[.8,1],[1,.8]],[[1,.8],[1,.2]],[[1,.2],[.8,0]],[[.8,0],[.2,0]]],
 L:[[[0,1],[0,0]],[[0,0],[1,0]]],D:[[[0,0],[0,1]],[[0,1],[.7,1]],[[.7,1],[1,.72]],[[1,.72],[1,.28]],[[1,.28],[.7,0]],[[.7,0],[0,0]]],
 G:[[[1,.82],[.8,1]],[[.8,1],[.2,1]],[[.2,1],[0,.8]],[[0,.8],[0,.2]],[[0,.2],[.2,0]],[[.2,0],[.8,0]],[[.8,0],[1,.2]],[[1,.2],[1,.48]],[[1,.48],[.55,.48]]],
 E:[[[1,1],[0,1]],[[0,1],[0,0]],[[0,0],[1,0]],[[0,.52],[.83,.52]]],
 S:[[[1,1],[.12,1]],[[.12,1],[0,.82]],[[0,.82],[.16,.53]],[[.16,.53],[.84,.47]],[[.84,.47],[1,.2]],[[1,.2],[.84,0]],[[.84,0],[0,0]]],
 C:[[[1,.85],[.78,1]],[[.78,1],[.2,1]],[[.2,1],[0,.8]],[[0,.8],[0,.2]],[[0,.2],[.2,0]],[[.2,0],[.78,0]],[[.78,0],[1,.15]]],
 I:[[[.5,0],[.5,1]]],N:[[[0,0],[0,1]],[[0,1],[1,0]],[[1,0],[1,1]]],
 V:[[[0,1],[.5,0]],[[.5,0],[1,1]]],T:[[[0,1],[1,1]],[[.5,1],[.5,0]]],B:[[[0,0],[0,1]],[[0,1],[.8,1]],[[.8,1],[1,.77]],[[1,.77],[.7,.51]],[[.7,.51],[0,.51]],[[.7,.51],[1,.25]],[[1,.25],[.78,0]],[[.78,0],[0,0]]]
};
function sign(b,label,x,y,z,width){
 const h=.28,w=Math.min(.24,width/label.length*.70),gap=w*.40,full=label.length*w+(label.length-1)*gap;
 b.box(metal,[x,y,z],[width,.56,.095],[0,0,0],.022);
 b.box(brass,[x,y-.215,z+.052],[width-.13,.014,.013],[0,0,0],.002);
 for(let i=0;i<label.length;i++)for(const [a,c] of glyph[label[i]]||[]){
  const x0=x-full/2+i*(w+gap);
  b.rod(letter,[x0+a[0]*w,y-.11+a[1]*h,z+.058],[x0+c[0]*w,y-.11+c[1]*h,z+.058],.013);
 }
}
function refreshOriginal(root){
 const seen=new Set();
 root.traverse(o=>{
  if(!o.isMesh||!o.material||Array.isArray(o.material))return;
  const m=o.material;if(seen.has(m))return;seen.add(m);
  const n=m.name;
  if(!n)return;
  const k=m.map?.name?.match(/architecture-(timber|masonry|plaster|slate|metal|weave|solar)-/i)?.[1];
  if(k){const s=surface(k);m.map=s.albedo;m.bumpMap=s.relief;m.roughnessMap=s.relief;m.bumpScale=s.depth;}
  if(/glazing|window-glass/i.test(n)){m.color.setHex(0xe0f0ed);m.opacity=.12;m.roughness=.065;m.metalness=0;m.emissiveIntensity=0;return;}
  if(/timber|deck-boards/i.test(n)){m.color.setHex(/dark|burnished/.test(n)?0x936b4a:0xc2986f);m.roughness=.64;}
  if(/ink-frame|matte-ink|roof-fine-ribs/.test(n)){m.color.setHex(0x38444b);m.roughness=.32;m.metalness=.55;}
  if(/folded-roof|lodge-roof|science-roof|ridge-roof/.test(n)){m.color.setHex(0x42484c);m.roughness=.36;m.metalness=.63;}
  if(/plaster/.test(n)){m.color.setHex(0xd5c6aa);m.roughness=.83;m.emissiveIntensity=0;}
  if(/lamps|lanterns/.test(n)){m.emissive.setHex(0xffbc79);m.emissiveIntensity=2.1;}
 });
}
function aurora(root,addLight){
 const b=builder(root),deck=.6,roofY=x=>deck+2.65+(x+4.35)*(1.7/8.7),slope=Math.atan(1.7/8.7),mid=roofY(0)+.14;
 // Physically built stacked slate walls and continuous timber soffit.
 b.box(stoneMortar,[-2.72,deck+1.17,2.877],[3.20,2.34,.035]);
 stonePanel(b,-4.28,-1.08,deck+.055,deck+2.54,2.875,14);
 for(let i=0;i<31;i++){
  const x=-4.28+i*.105,low=deck+2.53,top=roofY(x)-.12,h=top-low;
  if(h>.05)b.box(cedar[i%6],[x,low+h/2,2.909],[.088,h,.064]);
 }
 // Narrow real cedar battens on the closed western elevation and entrance lintel.
 for(let i=0;i<32;i++){const z=-2.74+i*.176,h=2.45;b.box(cedar[i%6],[-4.455,deck+.06+h/2,z],[.082,h,.138]);}
 for(let i=0;i<38;i++){
  const x=-5.10+i*.278,yy=mid+Math.tan(slope)*x-.166;
  b.box(cedar[i%6],[x,yy,0],[.250,.052,7.29],[0,0,slope],.005);
 }
 for(const z of [-3.46,3.46])for(let i=0;i<12;i++){
  const x=-4.84+i*.88,y=mid+Math.tan(slope)*x-.265;
  b.box(cedar[3],[x,y,z],[.16,.19,.55],[0,0,slope]);
 }
 // Standing seam zinc roof and fascia. One physical ridge per 38cm.
 for(let i=0;i<20;i++){const z=-3.60+i*.378;b.box(zinc,[0,mid+.134,z],[10.44,.048,.046],[0,0,slope],.007);}
 for(const z of [-3.83,3.83])b.box(metal,[0,mid-.052,z],[10.67,.22,.09],[0,0,slope]);
 // Bronze outer glazing caps, layered sills and corner end-grain details.
 for(let i=0;i<5;i++){
  const z=-2.8+i*1.4;b.box(metal,[4.45,deck+2.13,z],[.1,4.26,.11]);
  for(const y of [.4,1.75,3.40])b.box(brass,[4.505,deck+y,z],[.015,.055,.055]);
 }
 for(const y of [.18,3.67])b.box(metal,[4.46,deck+y,0],[.12,.08,5.68]);
 b.box(cedar[2],[4.49,deck+.15,0],[.27,.085,5.83]);
 for(const x of [1.035,2.65,4.29])b.box(metal,[x,deck+1.62,2.91],[.11,3.22,.10]);
 // Accurate visible end-grain/fasteners, deck skirt and shadow line.
 for(let j=0;j<39;j++){const z=-3.80+(j+.5)*8.6/39;
  for(const x of [-4.92,8.44])b.box(brass,[x,deck+.017,z],[.031,.007,.031],[0,0,0],.002);
 }
 for(const z of [-3.82,4.81])b.box(cedar[3],[1.75,deck-.16,z],[14.1,.21,.07]);
 for(const x of [-5.32,8.82])b.box(cedar[3],[x,deck-.16,.5],[.07,.21,8.58]);
 // Helical baluster hardware and larger real structural plates.
 for(const x of [-5.3,8.8])for(let i=0;i<5;i++){const z=-3.8+i*2.15;b.box(metal,[x,deck+.05,z],[.15,.09,.16]);for(const dz of [-.046,.046])b.box(brass,[x,deck+.104,z+dz],[.034,.018,.034]);}
 // Sign occupies the original blank panel. Raised lettering, not a texture mock-up.
 sign(b,'AURORA',-2.50,deck+2.12,3.05,2.57);
 // Real fixtures and lighting array: warm soffit strip, porch and interior spots.
 for(const x of [-3.85,-1.95,.05,2.05,4.15]){
  const y=mid+Math.tan(slope)*x-.233;
  b.box(metal,[x,y,3.37],[.21,.06,.21]);b.box(light,[x,y-.035,3.37],[.16,.012,.16],undefined,.007);
  addLight([x,y-.16,3.28],170,2.4);
 }
 for(const [x,z] of [[-2.4,-.7],[1.4,-1.1],[2.7,1.3]])addLight([x,roofY(x)-.43,z],470,4.6);
 // Recess the modern interior and add furniture details with actual bevels.
 for(let i=0;i<16;i++){const z=-2.70+i*.34;b.box(cedar[i%6],[0,deck+.031,z],[8.22,.037,.325],[0,0,0],.003);}
 // front planting pots and balcony seating fabric, grain on wood.
 for(const z of [-1.65,1.38]){b.box(fabric,[6.12,deck+.55,z],[.48,.095,1.42],[0,0,0],.042);b.box(fabric,[5.92,deck+.81,z],[.075,.42,1.42],[0,0,0],.028);}
 for(const [x,z] of [[-4.68,3.78],[7.84,-3.05]]){
  b.box(glazed,[x,deck+.28,z],[.69,.52,.69],[0,0,0],.045);b.box(glazed,[x,deck+.56,z],[.75,.068,.75],[0,0,0],.023);
  b.box(stoneMortar,[x,deck+.597,z],[.62,.012,.62]);
 }
 b.flush();
}
const layouts={lodge:[4.2,3.05,5.7,.44,2.58,'LODGE'],science:[3.5,2.55,4.65,.43,2.8,'SCIENCE'],ridge:[4.15,3,5.7,.48,2.55,'OBSERVA']};
function other(root,id,addLight){
 const [X,Z,DX,Y,H,label]=layouts[id],b=builder(root);
 // Basecourse stone at original timber/sill level, left/right front wings.
 for(const side of [-1,1]){
  const a=side<0?-X+.08:1.09,c=side<0?-1.09:X-.08;
  stonePanel(b,a,c,Y+.06,Y+.73,Z+.10,id.length+3);
  stonePanel(b,-Z+.07,Z-.07,Y+.05,Y+.72,side*(X+.082),side===1?7:8,side===1?'right':'left');
  b.box(cedar[2],[side*(X+.10),Y+.77,0],[.19,.14,Z*2+.13]);
  for(const z of [-Z+.11,Z-.11]){
   b.box(cedar[3],[side*(X+.11),Y+H*.5,z],[.19,H,.18]);
  }
  for(const x of [side*(1.03),side*(X-.08)])b.box(metal,[x,Y+1.44,Z+.13],[.09,1.38,.13]);
 }
 const soffit=Y+H-.10;
 for(let i=0;i<Math.ceil((2*X+.76)/.29);i++){const x=-X-.28+i*.29;if(x>X+.3)continue;
  const yy=id==='lodge'?soffit+Math.max(0,1.86*(1-Math.abs(x)/(X+.46))):soffit+(id==='science'?.105*x:0);
  for(const z of [-Z-.28,Z+.28])b.box(cedar[i%6],[x,yy,z],[.268,.055,.53],undefined,.009);
 }
 if(id==='lodge'){
  const rise=1.86,radius=X+.46,a=Math.atan(rise/radius),length=Math.hypot(radius,rise);
  for(let i=0;i<Math.ceil((Z*2+1.1)/.34);i++){const z=-Z-.48+i*.34;for(const side of [-1,1])b.box(zinc,[side*radius*.5,Y+H+rise*.5+.12,z],[length+.12,.038,.048],[0,0,-side*a]);}
  // Gable timber slats with individually cut bevelled upper ends.
  for(let i=0;i<Math.ceil(X*2/.21);i++){const x=-X+.1+i*.21,h=rise*(1-Math.abs(x)/X)-.09;if(h>.05)b.box(cedar[i%6],[x,Y+H+h/2,Z+.045],[.178,h,.078],undefined,.009);}
  stonePanel(b,-3.36,-2.53,Y+H+.2,Y+H+2.28,-1.27,19);
  b.box(metal,[-2.95,Y+H+2.42,-1.77],[1.13,.095,1.18]);b.box(metal,[-2.95,Y+H+2.56,-1.77],[.72,.18,.76]);
 }else if(id==='science'){
  for(let i=0;i<4;i++){const x=-2.2+i*1.45;b.box(metal,[x,Y+H+.45+.105*x,-.4],[1.29,.11,3.1],[0,0,.105]);
   for(let z=0;z<6;z++)for(let j=0;j<3;j++)b.box(material('hd-photovoltaic-cell',0x375b70,.23,.36,'solar'),[x-.40+j*.40,Y+H+.52+.105*(x-.4+j*.4),-1.64+z*.48],[.382,.028,.452],[0,0,.105],.004);
  }
 }else{
  // Native high-resolution dome shell replacing coarse original segment count.
  const dome=root.getObjectByName('ridge-observatory-dome');
  if(dome){dome.geometry=new T.SphereGeometry(1.97,128,64,0,Math.PI*2,0,Math.PI/2);}
  for(let i=0;i<32;i++){const a=i*Math.PI/16,r=1.99,cx=Math.cos(a),cz=Math.sin(a);
   b.rod(metal,[r*cx,Y+H+.64,r*cz-.5],[r*.89*cx,Y+H+.64+.9,r*.89*cz-.5],.018);
  }
 }
 sign(b,label,0,Y+H-.06,Z+.35,Math.min(X*1.35,2.85));
 for(const x of [-X*.72,0,X*.72]){
  b.box(metal,[x,Y+H-.19,Z+.37],[.20,.09,.21]);b.box(light,[x,Y+H-.246,Z+.37],[.15,.012,.15]);
  addLight([x,Y+H-.36,Z+.37],180,2.5);
 }
 for(const [x,z] of [[-X*.55,-Z*.32],[X*.55,Z*.30]])addLight([x,Y+H-.31,z],580,4.7);
 b.flush();
}
export function upgradeArchitecture(group,wx,wz){
 const lights=[];
 for(const root of group.children){
  const isMain=root.name==='aurora-alpine-research-habitat',id=root.name.replace('earth-station-','');
  if(!isMain&&!layouts[id])continue;
  // Force all stationed interiors to be exported; original has visibility culling at 63m.
  root.visible=true;for(const c of root.children)if(c.name.endsWith('-interior'))c.visible=true;
  refreshOriginal(root);
  const addLight=(p,intensity,radius)=>lights.push({x:root.position.x+wx+p[0],y:root.position.y+p[1],z:-(root.position.z+wz+p[2]),intensity,radius});
  if(isMain)aurora(root,addLight);else other(root,id,addLight);
 }
 return lights;
}
