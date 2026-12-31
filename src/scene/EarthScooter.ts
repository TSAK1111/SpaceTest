/** Original classic step-through alpine scooter. Local metres, Y up, forward -Z.
 * Steering/wheel pivots are animated by the real traversal controller. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export const EARTH_SCOOTER_SEAT=Object.freeze({x:0,y:.77,z:.19});
/** Avatar root (not pelvis) when mounted; the torso sits at front of saddle. */
export const EARTH_SCOOTER_RIDER_ROOT=Object.freeze({x:0,y:.12,z:.045});
export const EARTH_SCOOTER_WHEEL_RADIUS=.235;
export const EARTH_SCOOTER_LENGTH=1.75;
export interface EarthScooterFrame {
  dt:number;x:number;y:number;z:number;yaw:number;speed:number;
  /** Normalized steering [-1,1], left/right. */
  steer:number;occupied:boolean;visible?:boolean;pivoting?:boolean;
}
export interface EarthScooterHandle {group:THREE.Group;update(frame:EarthScooterFrame):void;dispose():void;}
type D={dispose():void};
type V=readonly[number,number,number];
type Section=readonly[number,number,number,number];
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const use=<T extends D>(r:D[],x:T):T=>{r.push(x);return x;};
/** Smooth sectional shell, along Z or Y; closed rounded ends instead of boxes. */
function shell(profile:Section[],axis:'y'|'z',segments=28){
  const p:number[]=[],idx:number[]=[],n=segments+1;
  const raw=profile,refined:Section[]=[];
  for(let j=0;j<raw.length-1;j++)for(let k=0;k<3;k++){
    const a=raw[j],b=raw[j+1],t=k/3,prev=raw[Math.max(0,j-1)],next=raw[Math.min(raw.length-1,j+2)];
    const v=(i:1|2|3)=>.5*(2*a[i]+(-prev[i]+b[i])*t+(2*prev[i]-5*a[i]+4*b[i]-next[i])*t*t+(-prev[i]+3*a[i]-3*b[i]+next[i])*t*t*t);
    refined.push([a[0]+(b[0]-a[0])*t,Math.max(.001,v(1)),Math.max(.001,v(2)),v(3)]);
  }
  refined.push(raw[raw.length-1]);profile=refined;
  for(const [a,rx,ry,center] of profile)for(let i=0;i<=segments;i++){
    const t=i/segments*Math.PI*2,x=Math.cos(t)*rx,b=center+Math.sin(t)*ry;
    p.push(...(axis==='z'?[x,b,a]:[x,a,b]));
  }
  for(let j=0;j<profile.length-1;j++)for(let k=0;k<segments;k++){
    const a=j*n+k,b=a+1,c=a+n,d=c+1;
    if(axis==='z')idx.push(a,b,c,b,d,c);else idx.push(a,c,b,b,c,d);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function batchBox(parent:THREE.Group,geometry:THREE.BufferGeometry,mat:THREE.Material,name:string,positions:ReadonlyArray<{p:V;s:V;angle?:number}>){
  const m=new THREE.InstancedMesh(geometry,mat,positions.length),o=new THREE.Object3D();m.name=name;
  positions.forEach((v,i)=>{o.position.set(...v.p);o.scale.set(...v.s);o.rotation.set(v.angle??0,0,0);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
  m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.renderOrder=8.4;parent.add(m);return m;
}
export function createEarthScooter(options:{softwareGl?:boolean}={}):EarthScooterHandle{
  const res:D[]=[],group=new THREE.Group();group.name='earth-classic-mint-scooter';group.rotation.order='YXZ';
  function material(name:string,color:number,roughness=.7,metalness=0){
    const m=use(res,new THREE.MeshStandardMaterial({color,roughness,metalness,transparent:true,depthWrite:true,depthTest:true}));m.name=name;return m;
  }
  const mint=material('seafoam-enamel',0x75b8a5,.40,.16);
  const cream=material('warm-ivory-enamel',0xf0e5c7,.45,.10);
  const mintShade=material('deep-mint-trim',0x427e73,.58,.12);
  const leather=material('cognac-saddle',0x765342,.87);
  const piping=material('saddle-edge-piping',0xb18b62,.86);
  const rubber=material('tire-and-footboard-rubber',0x282f33,.97);
  const chrome=material('brushed-chrome',0xb6c6c5,.36,.44);
  const steel=material('dark-steel-mechanics',0x5b6263,.75,.24);
  const glass=material('headlamp-glass',0xf6eacc,.29,.15);glass.emissive=new THREE.Color(0xffcf7c);glass.emissiveIntensity=.20;
  const red=material('rear-red-lamp',0x9b4141,.43,.14);red.emissive=new THREE.Color(0xf15039);red.emissiveIntensity=.12;
  const amber=material('amber-indicators',0xd99d4d,.50,.12);amber.emissive=new THREE.Color(0xe69135);amber.emissiveIntensity=.09;
  const dash=material('instrument-panel',0x263639,.82);
  const mirror=material('mirror-glass',0xc2d6d8,.26,.45);
  const sphere=use(res,new THREE.SphereGeometry(1,options.softwareGl?12:18,options.softwareGl?8:12));
  const box=use(res,new THREE.BoxGeometry(1,1,1));
  const rounded=use(res,new RoundedBoxGeometry(1,1,1,3,.10));
  const rodGeo=use(res,new THREE.CylinderGeometry(1,1,1,10));
  const smallRing=use(res,new THREE.TorusGeometry(1,.12,8,28));
  function add(parent:THREE.Object3D,name:string,g:THREE.BufferGeometry,m:THREE.Material,p:V=[0,0,0],s:V=[1,1,1],rot:V=[0,0,0]){
    const o=new THREE.Mesh(g,m);o.name=name;o.position.set(...p);o.scale.set(...s);o.rotation.set(...rot);o.renderOrder=8.4;parent.add(o);return o;
  }
  function ell(parent:THREE.Object3D,name:string,m:THREE.Material,p:V,s:V,rot:V=[0,0,0]){return add(parent,name,sphere,m,p,s,rot);}
  function round(parent:THREE.Object3D,name:string,m:THREE.Material,p:V,s:V,rot:V=[0,0,0]){return add(parent,name,rounded,m,p,s,rot);}
  function rod(parent:THREE.Object3D,name:string,m:THREE.Material,a:V,b:V,r:number){
    const o=add(parent,name,rodGeo,m);const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),v=end.clone().sub(start);
    o.position.copy(start).addScaledVector(v,.5);o.scale.set(r,v.length(),r);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return o;
  }
  // Body-fixed low backbone and step-through footboard with rubber ridges.
  add(group,'scooter-central-step-through-frame',use(res,shell([[-.59,.01,.01,.39],[-.44,.13,.09,.37],[-.22,.19,.105,.31],[.05,.22,.095,.31],[.34,.26,.13,.38],[.66,.26,.17,.43],[.84,.13,.10,.46],[.90,.006,.006,.46]],'z')),mint);
  round(group,'pressed-floorboard',mintShade,[0,.29,-.19],[.52,.071,.67]);
  round(group,'black-rubber-footboard',rubber,[0,.338,-.18],[.44,.025,.57]);
  const ribs=[];for(let i=0;i<9;i++)ribs.push({p:[0,.354,-.42+i*.062] as V,s:[.40,.012,.012] as V});
  batchBox(group,box,steel,'footboard-traction-ribs',ribs);
  // Streamlined rear pressed-steel engine housing, ivory inset side cheeks.
  add(group,'rounded-tail-body',use(res,shell([[.01,.008,.009,.52],[.11,.18,.13,.49],[.28,.28,.20,.50],[.49,.30,.205,.50],[.69,.26,.19,.50],[.80,.17,.125,.50],[.89,.04,.042,.50],[.91,.002,.003,.50]],'z')),mint);
  for(const side of [-1,1]){
    ell(group,'scooter-rounded-engine-side-cowl',mint,[side*.212,.50,.49],[.124,.178,.34],[0,side*.035,0]);
    ell(group,'cream-inset-side-panel',cream,[side*.306,.52,.47],[.032,.111,.247],[0,side*.055,0]);
    // Tiny cooling louvers molded in the cowls.
    const v=[];for(let k=0;k<5;k++)v.push({p:[side*.325,.535,.41+k*.040] as V,s:[.013,.014,.085] as V,angle:.12});
    batchBox(group,rounded,dash,'engine-cowl-vent-'+side,v);
  }
  // Rear metal luggage rail and slim taillight housing.
  for(const side of [-1,1])rod(group,'rear-grab-rail',chrome,[side*.13,.695,.48],[side*.13,.718,.79],.014);
  rod(group,'rear-grab-rail-tail',chrome,[-.13,.718,.79],[.13,.718,.79],.014);
  round(group,'rear-lamp-chrome-trim',chrome,[0,.54,.866],[.20,.101,.063]);
  round(group,'rear-lamp-lens',red,[0,.54,.906],[.158,.071,.030]);
  for(const side of [-1,1])round(group,'rear-indicator',amber,[side*.122,.52,.876],[.054,.041,.035]);
  // Comfortable two-person saddle: curved broad rear and narrow front.
  add(group,'classic-curved-cognac-saddle',use(res,shell([[-.12,.006,.006,.70],[-.02,.13,.035,.72],[.14,.17,.048,.73],[.36,.19,.049,.735],[.57,.173,.048,.738],[.68,.11,.032,.733],[.72,.003,.004,.724]],'z')),leather);
  add(group,'saddle-contrast-edge',use(res,shell([[-.10,.006,.003,.706],[.02,.137,.012,.710],[.20,.18,.013,.711],[.4,.192,.013,.713],[.58,.17,.012,.716],[.69,.007,.004,.710]],'z')),piping);
  // Distinctive broad pressed front leg shield, sculpted step-through spine.
  add(group,'mint-curved-front-leg-shield',use(res,shell([[.32,.04,.075,-.28],[.39,.19,.084,-.39],[.50,.247,.066,-.49],[.64,.271,.056,-.55],[.78,.255,.045,-.59],[.86,.194,.035,-.61],[.91,.071,.026,-.60],[.93,.008,.006,-.60]],'y')),mint);
  ell(group,'ivory-front-shield-inlay',cream,[0,.65,-.602],[.147,.208,.039],[.04,0,0]);
  rod(group,'chrome-front-shield-centre-trim',chrome,[0,.45,-.548],[0,.82,-.649],.010);
  // Front mudguard follows the steerable wheel, classic sweeping fender.
  const front=new THREE.Group();front.name='front-steering-pivot';front.position.set(0,.57,-.64);group.add(front);
  const rear=new THREE.Group();rear.name='rear-wheel-spin';rear.position.set(0,EARTH_SCOOTER_WHEEL_RADIUS,.60);group.add(rear);
  const frontWheel=new THREE.Group();frontWheel.name='front-wheel-spin';frontWheel.position.set(0,EARTH_SCOOTER_WHEEL_RADIUS-.57,0);front.add(frontWheel);
  const tire=use(res,new THREE.TorusGeometry(.177,.058,options.softwareGl?10:14,options.softwareGl?32:48));
  const rim=use(res,new THREE.TorusGeometry(.128,.021,8,36));
  const hub=use(res,new THREE.CylinderGeometry(.088,.088,.098,24));
  const disc=use(res,new THREE.CylinderGeometry(.107,.107,.022,24));
  function wheel(parent:THREE.Group){
    add(parent,'sculpted-rubber-tire',tire,rubber,[0,0,0],[1,1,1],[0,Math.PI/2,0]);
    add(parent,'alloy-rim',rim,chrome,[0,0,0],[1,1,1],[0,Math.PI/2,0]);
    add(parent,'brake-hub',hub,steel,[0,0,0],[1,1,1],[0,0,Math.PI/2]);
    const spokes=new THREE.InstancedMesh(rodGeo,chrome,10),dummy=new THREE.Object3D(),axis=new THREE.Vector3(0,1,0);spokes.name='batched-wheel-spokes';
    for(const side of [-1,1]){
      add(parent,'brake-disc',disc,chrome,[side*.060,0,0],[1,1,1],[0,0,Math.PI/2]);
      for(let k=0;k<5;k++){const a=k*Math.PI*2/5;dummy.position.set(side*.062,Math.cos(a)*.095,Math.sin(a)*.095);
        dummy.scale.set(.010,.080,.010);dummy.quaternion.setFromUnitVectors(axis,new THREE.Vector3(0,Math.cos(a),Math.sin(a)));dummy.updateMatrix();spokes.setMatrixAt((side<0?0:5)+k,dummy.matrix);}
    }spokes.instanceMatrix.needsUpdate=true;spokes.computeBoundingSphere();spokes.renderOrder=8.4;parent.add(spokes);
    const tread=[];for(let k=0;k<28;k++){
      const a=k*Math.PI*2/28;tread.push({p:[0,Math.cos(a)*.232,Math.sin(a)*.232] as V,s:[.076,.003,.017] as V,angle:a});
    }
    batchBox(parent,box,rubber,'tire-tread-grooves',tread);
  }
  wheel(frontWheel);wheel(rear);
  // Braced fork and collared suspension, nested steering frame.
  for(const side of [-1,1]){
    rod(front,'front-fork',chrome,[side*.080,.115,.02],[side*.080,-.335,0],.022);
    rod(front,'front-suspension-collar',steel,[side*.080,-.18,0],[side*.080,-.315,0],.031);
  }
  ell(front,'curved-mint-front-mudguard',mint,[0,-.125,-.021],[.119,.082,.275],[.05,0,0]);
  ell(front,'ivory-front-fender-pinstripe',cream,[0,-.083,-.083],[.085,.037,.179],[.06,0,0]);
  rod(front,'steering-column',chrome,[0,.06,.03],[0,.337,.177],.043);
  const bars=new THREE.Group();bars.name='scooter-handlebar-assembly';bars.position.z=.16;front.add(bars);
  // Handlebar assembly, headlight nacelle and circular dial.
  ell(bars,'mint-handlebar-nacelle',mint,[0,.370,.010],[.176,.085,.112]);
  rod(bars,'handlebar-chrome',chrome,[-.278,.37,.045],[.278,.37,.045],.023);
  for(const side of [-1,1]){
    rod(bars,'rubber-grip',rubber,[side*.212,.373,.045],[side*.319,.373,.045],.033);
    rod(bars,'brake-lever',chrome,[side*.185,.367,-.018],[side*.292,.354,-.035],.008);
    rod(bars,'mirror-stem',chrome,[side*.195,.407,.034],[side*.324,.589,-.005],.012);
    ell(bars,'mirror-metal-housing',chrome,[side*.341,.601,-.006],[.076,.049,.021],[0,side*.19,0]);
    ell(bars,'mirror-reflective-face',mirror,[side*.341,.601,.012],[.067,.043,.012],[0,side*.19,0]);
    round(bars,'front-amber-indicator',amber,[side*.155,.365,-.078],[.066,.043,.035]);
  }
  const head=use(res,new THREE.CylinderGeometry(.085,.090,.068,30));
  add(bars,'round-headlight-chrome-housing',head,chrome,[0,.370,-.087],[1,1,1],[Math.PI/2,0,0]);
  ell(bars,'round-headlight-glass',glass,[0,.370,-.132],[.073,.073,.024]);
  add(bars,'speedometer-bezel',use(res,new THREE.CylinderGeometry(.054,.054,.018,22)),chrome,[0,.447,.037]);
  add(bars,'speedometer-dial',use(res,new THREE.CylinderGeometry(.044,.044,.008,22)),dash,[0,.459,.037]);
  const needle=round(bars,'speedometer-needle',cream,[.005,.465,.037],[.009,.006,.055],[0,.54,0]);
  // Exhaust/muffler underneath rear cowl. Actual parked side stand folds away.
  rod(group,'exhaust-pipe',steel,[.115,.30,.20],[.18,.25,.66],.023);
  rod(group,'metal-exhaust-muffler',chrome,[.18,.26,.48],[.18,.27,.82],.046);
  rod(group,'rear-shock',chrome,[-.115,.66,.45],[-.115,.26,.59],.023);
  const kickstand=new THREE.Group();kickstand.name='folding-side-stand';kickstand.position.set(-.16,.325,.12);group.add(kickstand);
  rod(kickstand,'side-stand',steel,[0,0,0],[-.15,-.30,.03],.018);
  rod(kickstand,'side-stand-foot',steel,[-.18,-.30,.03],[-.10,-.30,.03],.025);
  // Separate sprung chassis from steering and rear wheel. Tires stay on the
  // physical controller's terrain contact plane while the shell responds to
  // actual vertical motion, throttle, braking and slow stationary pivots.
  const chassis=new THREE.Group();chassis.name='sprung-scooter-chassis';
  for(const child of [...group.children])if(child!==front&&child!==rear&&child!==kickstand)chassis.add(child);
  group.add(chassis);
  let disposed=false,spin=0,previousSpeed=0,lean=0,steering=0,heave=0,heaveVelocity=0,lastY=0,initialized=false,enginePhase=0,standFold=0,brakeGlow=.12;
  function update(frame:EarthScooterFrame){
    if(disposed)return;group.visible=frame.visible!==false;
    if(![frame.x,frame.y,frame.z,frame.yaw].every(Number.isFinite))return;
    const dt=Number.isFinite(frame.dt)?clamp(frame.dt,0,.1):0,speed=Number.isFinite(frame.speed)?frame.speed:0,steer=clamp(Number.isFinite(frame.steer)?frame.steer:0,-1,1);
    const v=Math.abs(speed),accel=dt>0?clamp((v-previousSpeed)/dt,-10,10):0;
    const slopeRate=initialized&&dt>0?clamp((frame.y-lastY)/dt,-2.5,2.5):0;
    group.position.set(frame.x,frame.y,frame.z);group.rotation.y=frame.yaw;
    const pivot=frame.occupied&&(frame.pivoting===true||(v<.25&&Math.abs(steer)>.12));
    steering+=((steer*(pivot?.72:.53))-steering)*(1-Math.exp(-dt*(pivot?15:12)));front.rotation.y=-steering;
    spin=(spin-speed*dt/EARTH_SCOOTER_WHEEL_RADIUS)%(Math.PI*2);
    frontWheel.rotation.x=rear.rotation.x=spin;
    const target=frame.occupied?-steer*(pivot?.025:Math.min(.22,v*.024)):.054;
    lean+=(target-lean)*(1-Math.exp(-dt*8));group.rotation.z=lean;
    enginePhase=(enginePhase+dt*(frame.occupied?9+Math.min(17,v*2.6):0))%(Math.PI*2);
    const vibration=frame.occupied?Math.sin(enginePhase)*(.002+Math.min(.004,v*.0005)):0;
    const targetHeave=frame.occupied?clamp(-Math.abs(slopeRate)*.009+vibration-accel*.0018,-.028,.015):-.003;
    // Damped spring substeps remain stable with uneven frame times.
    const steps=Math.max(1,Math.ceil(dt/.016)),h=dt/steps;
    for(let k=0;k<steps;k++){heaveVelocity+=(targetHeave-heave)*112*h;heaveVelocity*=Math.exp(-h*15);heave=clamp(heave+heaveVelocity*h,-.04,.026);}
    chassis.position.y=heave;chassis.rotation.x=clamp(accel*.0035,-.035,.035);bars.position.y=heave*.72;
    standFold+=((frame.occupied?1.47:0)-standFold)*(1-Math.exp(-dt*10));kickstand.rotation.x=standFold;
    glass.emissiveIntensity=frame.occupied?.87+Math.min(.10,v*.012):.20;
    const desiredBrake=frame.occupied&&accel<-.6?.90:.12;brakeGlow+=(desiredBrake-brakeGlow)*(1-Math.exp(-dt*11));red.emissiveIntensity=brakeGlow;
    needle.rotation.y=mixDial(v);
    previousSpeed=v;lastY=frame.y;initialized=true;
  }
  function mixDial(v:number){return .54-clamp(v/12,0,1)*2.05;}
  update({dt:.1,x:0,y:0,z:0,yaw:0,speed:0,steer:0,occupied:false});
  return {group,update,dispose(){if(disposed)return;disposed=true;group.removeFromParent();group.clear();for(const d of res)d.dispose();}};
}
