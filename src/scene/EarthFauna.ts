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
      add([0,0,0,s*.45,0,-.40,s*.86,0,-.08],[0,.45,.86],.9);
      add([0,0,0,s*.86,0,-.08,s*.54,0,.35],[0,.86,.54],.65);
      add([0,0,0,s*.54,0,.35,s*.18,0,.48],[0,.54,.18],.45);
    }else{
      add([0,0,-.12,s*.43,0,-.03,s*.9,0,.12],[0,.43,.9],.94);
      add([0,0,-.12,s*.9,0,.12,s*.44,0,.29],[0,.9,.44],.63);
      add([0,0,-.12,s*.44,0,.29,0,0,.22],[0,.44,0],.78);
    }
  }
  add([-.052,0,-.25,.052,0,-.25,0,0,.31],[0,0,0],.35);
  return {positions:new Float32Array(p),bend:new Float32Array(bend),tone:new Float32Array(tone)};
}
export interface EarthFaunaHandle {
 group:THREE.Group;
 update(time:number,walkX:number,walkZ:number,light:number,wind:number,wet:number,detail:EarthDetail):void;
 dispose():void;
}
export function createEarthFauna(heightAt:(x:number,z:number)=>number):EarthFaunaHandle{
  const group=new THREE.Group();group.name='earth-living-wildlife';
  const time={value:0},light={value:1},wind={value:0};
  const make=(butterfly:boolean,count:number)=>{
    const data=buildWingGeometry(butterfly),geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
    geometry.setAttribute('aBend',new THREE.BufferAttribute(data.bend,1));
    geometry.setAttribute('aTone',new THREE.BufferAttribute(data.tone,1));
    const seeds=Float32Array.from({length:count},(_,i)=>(i*.61803398875)%1);
    geometry.setAttribute('aPhase',new THREE.InstancedBufferAttribute(seeds,1));
    const material=new THREE.ShaderMaterial({
      uniforms:{uTime:time,uLight:light,uWind:wind,uButterfly:{value:butterfly?1:0}},
      vertexShader:`
        attribute float aBend;attribute float aTone;attribute float aPhase;
        uniform float uTime;uniform float uWind;uniform float uButterfly;
        varying float vTone;varying float vPhase;
        void main(){
          vec3 p=position;float phase=uTime*mix(5.1,16.,uButterfly)+aPhase*6.283;
          float flap=sin(phase)+.17*sin(phase*2.0);
          p.y+=aBend*flap*mix(.60,1.2,uButterfly);
          p.x*=1.0-abs(flap)*.20;
          vTone=aTone;vPhase=aPhase;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float uLight;uniform float uButterfly;varying float vTone;varying float vPhase;
        void main(){
          vec3 bird=mix(vec3(.11,.12,.16),vec3(.28,.29,.29),vTone*.7);
          vec3 petal=mix(vec3(.62,.24,.39),vec3(.95,.73,.27),smoothstep(.10,.58,vPhase));
          petal=mix(petal,vec3(.70,.56,.86),smoothstep(.63,.9,vPhase));
          vec3 c=mix(bird,petal*(.55+.45*vTone),uButterfly)*(.40+.60*uLight);
          gl_FragColor=vec4(c,1.);
        }`,side:THREE.DoubleSide,transparent:true,depthTest:true,depthWrite:true,fog:false
    });
    const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=butterfly?'meadow-butterflies':'valley-bird-flock';mesh.frustumCulled=false;mesh.renderOrder=9;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);return mesh;
  };
  const birds=make(false,22),butterflies=make(true,18);
  const dummy=new THREE.Object3D();
  const flockX=EARTH_HABITAT_X+99,flockZ=EARTH_HABITAT_Z-60;
  const flockY=Math.max(196,heightAt(flockX,flockZ)+45);
  const meadowX=EARTH_HABITAT_X+18,meadowZ=EARTH_HABITAT_Z+12;
  const flowerAnchors=Array.from({length:18},(_,i)=>{
    const a=i*2.3999632297,r=2.6+(i%5)*1.4,x=meadowX+Math.cos(a)*r,z=meadowZ+Math.sin(a)*r;
    return {x,z,y:heightAt(x,z)};
  });
  return {group,update(t,walkX,walkZ,day,gust,wet,detail){
    time.value=t;light.value=day;wind.value=gust;
    birds.count=detail==='low'?9:detail==='medium'?15:22;
    butterflies.count=detail==='low'?5:detail==='medium'?10:18;
    birds.visible=day>.32&&wet<.7&&Math.hypot(walkX-flockX,walkZ-flockZ)<360;
    butterflies.visible=day>.50&&wet<.28&&Math.hypot(walkX-meadowX,walkZ-meadowZ)<32;
    if(birds.visible)for(let i=0;i<birds.count;i++){
      const a=t*.073+i*.162,rx=30+(i%4)*3.8,rz=21+(i%5)*2.6;
      dummy.position.set(flockX+Math.cos(a)*rx-walkX,flockY+Math.sin(a*2.1)*3.2+(i%5)*1.1,flockZ+Math.sin(a)*rz-walkZ);
      dummy.rotation.set(.12*Math.sin(t*.81+i),Math.atan2(Math.sin(a)*rx,Math.cos(a)*rz),.08*Math.sin(t*.7+i));
      const s=.47+(i%4)*.045;dummy.scale.set(s,s,s);dummy.updateMatrix();birds.setMatrixAt(i,dummy.matrix);
    }
    if(butterflies.visible)for(let i=0;i<butterflies.count;i++){
      const a=flowerAnchors[i],q=t*.74+i*2.39;
      dummy.position.set(a.x+Math.sin(q)*.72-walkX,a.y+.5+Math.sin(q*1.45)*.28,a.z+Math.cos(q*.88)*.61-walkZ);
      dummy.rotation.set(.12*Math.sin(q),q*.65,.24*Math.sin(q*1.7));
      const s=.07+(i%3)*.012;dummy.scale.set(s,s,s);dummy.updateMatrix();butterflies.setMatrixAt(i,dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;butterflies.instanceMatrix.needsUpdate=true;
  },dispose(){for(const mesh of [birds,butterflies]){mesh.geometry.dispose();mesh.material.dispose();}group.removeFromParent();group.clear();}};
}
