/** Original small wildlife silhouettes, two instanced draws and no per-frame
 * allocations. World-anchored paths remain stable as the terrain recentres. */
import * as THREE from 'three';
import { EARTH_HABITAT_X, EARTH_HABITAT_Z } from './earthTerrain';
import type { EarthDetail } from '../utils/earthGraphics';

const TAU=Math.PI*2;
export function buildWingGeometry(butterfly=false){
  const p:number[]=[],bend:number[]=[],tone:number[]=[];
  const add=(v:number[],b:number[],t:number)=>{p.push(...v);bend.push(...b);tone.push(t,t,t);};
  for(const s of [-1,1]){
    if(butterfly){
      // Folded leaf-shaped upper and lower wings, rounded through planar facets.
      add([0,0,0,s*.43,0,-.42,s*.74,0,-.28],[0,.43,.74],.92);
      add([0,0,0,s*.74,0,-.28,s*.86,0,-.08],[0,.74,.86],.82);
      add([0,0,0,s*.86,0,-.08,s*.54,0,.35],[0,.86,.54],.65);
      add([0,0,0,s*.54,0,.35,s*.32,0,.46],[0,.54,.32],.55);
      add([0,0,0,s*.32,0,.46,s*.16,0,.38],[0,.32,.16],.43);
    }else{
      add([0,0,-.12,s*.43,0,-.08,s*.91,0,.04],[0,.43,.91],.94);
      add([0,0,-.12,s*.91,0,.04,s*.78,0,.19],[0,.91,.78],.68);
      add([0,0,-.12,s*.78,0,.19,s*.44,0,.29],[0,.78,.44],.63);
      add([0,0,-.12,s*.44,0,.29,0,0,.22],[0,.44,0],.78);
    }
  }
  add([-.052,0,-.25,.052,0,-.25,0,0,.31],[0,0,0],.35);
  if(!butterfly){
    add([-.04,0,.17,-.16,0,.42,0,0,.32],[0,0,0],.55);
    add([.04,0,.17,.16,0,.42,0,0,.32],[0,0,0],.55);
  }
  return {positions:new Float32Array(p),bend:new Float32Array(bend),tone:new Float32Array(tone)};
}
/** Two narrow wing pairs and a tapered body, original faceted dragonfly. */
export function buildDragonflyGeometry(){
 const p:number[]=[],bend:number[]=[],tone:number[]=[];
 const tri=(a:number[],b:number[],c:number[],t:number)=>{p.push(...a,...b,...c);bend.push(Math.abs(a[0]),Math.abs(b[0]),Math.abs(c[0]));tone.push(t,t,t);};
 for(const side of [-1,1]){
   for(const shift of [-.13,.13]){
     const root=[0,0,shift],tip=[side*.88,0,shift-.14],edge=[side*.60,0,shift+.06];
     tri(root,[side*.44,0,shift-.18],tip,.92);tri(root,tip,edge,.70);
   }
 }
 tri([-.06,0,-.28],[.06,0,-.28],[0,0,.63],.18);
 tri([-.07,0,-.12],[.07,0,-.12],[0,0,-.40],.25);
 return {positions:new Float32Array(p),bend:new Float32Array(bend),tone:new Float32Array(tone)};
}
export interface EarthFaunaHandle {
 group:THREE.Group;
 update(time:number,walkX:number,walkZ:number,light:number,wind:number,wet:number,detail:EarthDetail,snow?:number,snowCover?:number):void;
 dispose():void;
}
export function createEarthFauna(heightAt:(x:number,z:number)=>number):EarthFaunaHandle{
  const group=new THREE.Group();group.name='earth-living-wildlife';
  const time={value:0},light={value:1},wind={value:0};
  const make=(butterfly:boolean,count:number,dragonfly=false)=>{
    const data=dragonfly?buildDragonflyGeometry():buildWingGeometry(butterfly),geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
    geometry.setAttribute('aBend',new THREE.BufferAttribute(data.bend,1));
    geometry.setAttribute('aTone',new THREE.BufferAttribute(data.tone,1));
    const seeds=Float32Array.from({length:count},(_,i)=>(i*.61803398875)%1);
    geometry.setAttribute('aPhase',new THREE.InstancedBufferAttribute(seeds,1));
    const material=new THREE.ShaderMaterial({
      uniforms:{uTime:time,uLight:light,uWind:wind,uButterfly:{value:butterfly?1:0},uDragonfly:{value:dragonfly?1:0}},
      vertexShader:`
        attribute float aBend;attribute float aTone;attribute float aPhase;
        uniform float uTime;uniform float uWind;uniform float uButterfly;uniform float uDragonfly;
        varying float vTone;varying float vPhase;
        void main(){
          vec3 p=position;float phase=uTime*mix(mix(4.5,16.,uButterfly),31.,uDragonfly)+aPhase*6.283;
          // Birds alternate two/two-and-a-half flap beats with broad glides.
          float glide=mix(smoothstep(-.24,.45,sin(uTime*.83+aPhase*5.)),1.,max(uButterfly,uDragonfly));
          float flap=(sin(phase)+.15*sin(phase*2.0))*glide;
          flap+=sin(uTime*1.2+aPhase*9.)*uWind*.11*(1.-uButterfly);
          p.y+=aBend*flap*mix(mix(.60,1.2,uButterfly),.48,uDragonfly);
          p.x*=1.0-abs(flap)*.22;
          vTone=aTone;vPhase=aPhase;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float uLight;uniform float uButterfly;uniform float uDragonfly;varying float vTone;varying float vPhase;
        void main(){
          vec3 bird=mix(vec3(.11,.12,.16),vec3(.28,.29,.29),vTone*.7);
          vec3 petal=mix(vec3(.62,.24,.39),vec3(.95,.73,.27),smoothstep(.10,.58,vPhase));
          petal=mix(petal,vec3(.70,.56,.86),smoothstep(.63,.9,vPhase));
          vec3 dragon=mix(vec3(.055,.18,.19),vec3(.67,.84,.90),smoothstep(.23,.78,vTone));
          vec3 c=mix(mix(bird,petal*(.55+.45*vTone),uButterfly),dragon,uDragonfly)*(.40+.60*uLight);
          float alpha=mix(1.,mix(1.,.55,smoothstep(.35,.85,vTone)),uDragonfly);
          gl_FragColor=vec4(c,alpha);
        }`,side:THREE.DoubleSide,transparent:true,depthTest:true,depthWrite:true,fog:false
    });
    const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=dragonfly?'meadow-dragonflies':butterfly?'meadow-butterflies':'valley-bird-flock';mesh.frustumCulled=false;mesh.renderOrder=9;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);return mesh;
  };
  const birds=make(false,22),butterflies=make(true,18),dragonflies=make(false,12,true);
  // A restrained dusk firefly layer, visible only on calm dry evenings.
  // Points drift around fixed meadow anchors rather than following the player.
  const glowGeo=new THREE.BufferGeometry(),glowPositions=new Float32Array(30*3);
  const glowSeeds=new Float32Array(30);
  for(let i=0;i<30;i++)glowSeeds[i]=(i*.61803398875)%1;
  glowGeo.setAttribute('position',new THREE.BufferAttribute(glowPositions,3));
  glowGeo.setAttribute('aSeed',new THREE.BufferAttribute(glowSeeds,1));
  const glowMat=new THREE.ShaderMaterial({uniforms:{uTime:time,uLight:light,uWind:wind},vertexShader:`
    attribute float aSeed;uniform float uTime;uniform float uLight;uniform float uWind;
    varying float vLight;
    void main(){
      vec3 p=position+vec3(sin(uTime*.58+aSeed*31.)*.45,sin(uTime*.89+aSeed*41.)*.23,cos(uTime*.47+aSeed*42.)*.43);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      float glow=.28+.72*pow(.5+.5*sin(uTime*.75+aSeed*29.),2.);
      vLight=glow*(1.-uLight*.85)*(1.-uWind*.45)*(1.-smoothstep(13.,30.,-mv.z));
      gl_PointSize=clamp(6.3*10./max(8.,-mv.z),1.8,7.);
    }`,fragmentShader:`
    varying float vLight;
    void main(){
      vec2 q=gl_PointCoord-.5;float r=dot(q,q);
      float a=(exp(-r*35.)*.7+exp(-r*10.)*.20)*vLight*(1.-smoothstep(.2,.25,r));
      gl_FragColor=vec4(.83,.94,.55,a);
    }`,transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,fog:false,toneMapped:false});
  const fireflies=new THREE.Points(glowGeo,glowMat);fireflies.name='calm-evening-fireflies';fireflies.frustumCulled=false;fireflies.renderOrder=9.2;group.add(fireflies);
  const dummy=new THREE.Object3D();
  const flockX=EARTH_HABITAT_X+99,flockZ=EARTH_HABITAT_Z-60;
  const flockY=Math.max(196,heightAt(flockX,flockZ)+45);
  const meadowX=EARTH_HABITAT_X+18,meadowZ=EARTH_HABITAT_Z+12;
  const flowerAnchors=Array.from({length:18},(_,i)=>{
    const a=i*2.3999632297,r=2.6+(i%5)*1.4,x=meadowX+Math.cos(a)*r,z=meadowZ+Math.sin(a)*r;
    return {x,z,y:heightAt(x,z)};
  });
  for(let i=0;i<30;i++){
    const a=i*2.3999632297,r=2.5+(i%9)*1.45,x=meadowX+Math.cos(a)*r,z=meadowZ+Math.sin(a)*r;
    glowPositions[i*3]=x-meadowX;glowPositions[i*3+1]=heightAt(x,z)+.6+(i%4)*.24;glowPositions[i*3+2]=z-meadowZ;
  }
  return {group,update(t,walkX,walkZ,day,gust,wet,detail,snow=0,snowCover=0){
    time.value=t;light.value=day;wind.value=gust;
    const birdBudget=detail==='low'?9:detail==='medium'?15:22;
    birds.count=Math.max(2,Math.round(birdBudget*(1-snowCover*.50)));
    butterflies.count=detail==='low'?5:detail==='medium'?10:18;
    dragonflies.count=detail==='low'?3:detail==='medium'?7:12;
    birds.visible=day>.32&&wet<.58&&gust<.73&&snow<.18&&Math.hypot(walkX-flockX,walkZ-flockZ)<360;
    butterflies.visible=day>.50&&wet<.25&&gust<.54&&snow<.08&&snowCover<.18&&Math.hypot(walkX-meadowX,walkZ-meadowZ)<32;
    fireflies.visible=day<.45&&wet<.28&&gust<.40&&snow<.04&&snowCover<.10&&Math.hypot(walkX-meadowX,walkZ-meadowZ)<35;
    dragonflies.visible=day>.62&&wet<.45&&gust<.48&&snow<.06&&snowCover<.12&&Math.hypot(walkX-meadowX,walkZ-meadowZ)<29;
    if(fireflies.visible){fireflies.position.set(meadowX-walkX,0,meadowZ-walkZ);glowGeo.setDrawRange(0,detail==='low'?8:detail==='medium'?16:30);}
    if(birds.visible)for(let i=0;i<birds.count;i++){
      const a=t*.065+i*.052,rx=36,rz=26;
      const row=Math.floor((i+1)/2),side=i%2?1:-1,spacing=row*1.02*side;
      const windDrift=Math.sin(t*.20)*gust*3;
      dummy.position.set(flockX+Math.cos(a)*(rx+spacing)-walkX+windDrift,flockY+Math.sin(a*1.7)*3.2+(i%4)*.72,flockZ+Math.sin(a)*(rz+spacing*.65)-walkZ);
      dummy.rotation.set(.08*Math.sin(t*.81+i),Math.atan2(Math.sin(a)*rx,Math.cos(a)*rz),.14*Math.sin(t*.52+i*.12)+gust*.08*Math.sin(t*1.4+i));
      const s=.47+(i%4)*.045;dummy.scale.set(s,s,s);dummy.updateMatrix();birds.setMatrixAt(i,dummy.matrix);
    }
    if(butterflies.visible)for(let i=0;i<butterflies.count;i++){
      const a=flowerAnchors[i],q=t*.74+i*2.39;
      dummy.position.set(a.x+Math.sin(q)*.72-walkX+gust*Math.sin(q*.62)*.45,a.y+.5+Math.sin(q*1.45)*.28,a.z+Math.cos(q*.88)*.61-walkZ);
      dummy.rotation.set(.12*Math.sin(q),q*.65,.24*Math.sin(q*1.7));
      const s=.07+(i%3)*.012;dummy.scale.set(s,s,s);dummy.updateMatrix();butterflies.setMatrixAt(i,dummy.matrix);
    }
    if(dragonflies.visible)for(let i=0;i<dragonflies.count;i++){
      const a=flowerAnchors[(i*5+3)%flowerAnchors.length],q=t*.85+i*1.89;
      // Alternating hover and short darts, with banks into their direction.
      const dart=Math.sin(q)+.36*Math.sin(q*2.7);
      dummy.position.set(a.x+dart*.91-walkX+gust*.22*Math.sin(q),a.y+.83+Math.sin(q*1.31)*.31,a.z+Math.cos(q*.83)*.92-walkZ);
      dummy.rotation.set(.16*Math.sin(q),Math.atan2(Math.cos(q)*.91,Math.sin(q*.83)),.30*Math.sin(q*1.6));
      dummy.scale.setScalar(.073+(i%3)*.012);dummy.updateMatrix();dragonflies.setMatrixAt(i,dummy.matrix);
    }
    if(dragonflies.visible)dragonflies.instanceMatrix.needsUpdate=true;
    if(birds.visible)birds.instanceMatrix.needsUpdate=true;if(butterflies.visible)butterflies.instanceMatrix.needsUpdate=true;
  },dispose(){for(const mesh of [birds,butterflies,dragonflies]){mesh.geometry.dispose();mesh.material.dispose();}glowGeo.dispose();glowMat.dispose();group.removeFromParent();group.clear();}};
}
