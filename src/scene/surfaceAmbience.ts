/**
 * World-specific ambient motion for the surface observatory. All particles are
 * moved on the GPU; terrain-anchored vegetation is rebuilt only when a small
 * snapped region is crossed. No new scene objects are created on update.
 */
import * as THREE from 'three';
import type { SurfaceWorldProfile } from './surfaceProfiles';

export type SurfaceAmbientKind = 'pollen' | 'dust' | 'sulfur' | 'cloud' | 'ice' | 'plasma' | 'vacuum';
export interface SurfaceAmbientPreset {
  kind: SurfaceAmbientKind;
  particles: number;
  wisps: number;
  radius: number;
  speed: number;
  height: number;
  scale: number;
  opacity: number;
  additive: boolean;
  grass: boolean;
  research: boolean;
}

export function surfaceAmbientPreset(profile: Pick<SurfaceWorldProfile,'id'|'atmoDensity'|'terrainType'>): SurfaceAmbientPreset {
  if (profile.id === 'moon' || profile.id === 'mercury' || profile.atmoDensity < 0.06)
    return {kind:'vacuum', particles:0, wisps:0, radius:0, speed:0, height:0, scale:0, opacity:0, additive:false, grass:false, research:true};
  if (profile.id === 'earth')
    return {kind:'pollen', particles:180, wisps:23, radius:55, speed:1.9, height:4.0, scale:0.18, opacity:0.50, additive:false, grass:true, research:false};
  if (profile.id === 'mars')
    return {kind:'dust', particles:310, wisps:60, radius:74, speed:7.2, height:2.8, scale:0.32, opacity:0.46, additive:false, grass:false, research:false};
  if (profile.id === 'venus')
    return {kind:'sulfur', particles:240, wisps:48, radius:88, speed:4.5, height:7.0, scale:0.38, opacity:0.42, additive:false, grass:false, research:false};
  if (profile.terrainType === 'clouds')
    return {kind:'cloud', particles:240, wisps:64, radius:100, speed:9.2, height:17.0, scale:0.60, opacity:0.43, additive:false, grass:false, research:false};
  if (profile.terrainType === 'plasma')
    return {kind:'plasma', particles:180, wisps:18, radius:72, speed:5.8, height:9.0, scale:0.28, opacity:0.66, additive:true, grass:false, research:false};
  // Pluto's thin haze is intentionally sparse; there is no snowstorm in vacuum.
  return {kind:'ice', particles:38, wisps:12, radius:72, speed:0.65, height:3.5, scale:0.16, opacity:0.19, additive:false, grass:false, research:true};
}

function seeded(id: string): number {
  let n = 2166136261;
  for (let i=0;i<id.length;i++) n=Math.imul(n^id.charCodeAt(i),16777619);
  return n>>>0;
}
function hash(x: number, z: number, seed: number): number {
  let h=(Math.imul(x,374761393)+Math.imul(z,668265263)+seed)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}

/** One softly ramped distant flash per cycle, never a high-frequency strobe. */
export function surfaceStormPulse(seconds: number, worldId: string, out = { strength:0, bearing:0 }): { strength:number; bearing:number } {
  if (!Number.isFinite(seconds)) { out.strength=0; out.bearing=0;return out; }
  const seed = seeded(worldId);
  const period = 24 + hash(7,2,seed)*18;
  const t = Math.max(0,seconds) + hash(11,4,seed)*period;
  const cycle = Math.floor(t/period);
  const offset = t-cycle*period;
  const window = 1.6;
  const p = (offset-4.2)/window;
  const strength = p > 0 && p < 1 ? Math.sin(Math.PI*p)**2 * 0.62 : 0;
  out.strength=strength;out.bearing=hash(cycle,73,seed)*Math.PI*2;return out;
}

type SurfaceAmbienceHandle = {
  group: THREE.Group;
  update: (time:number, walkX:number,walkZ:number,groundY:number, light:number) => void;
  isBlocked: (wx:number,wz:number)=>boolean;
  dispose: () => void;
};

export function createSurfaceAmbience(profile: SurfaceWorldProfile, heightAt:(x:number,z:number)=>number): SurfaceAmbienceHandle {
  const group = new THREE.Group();
  group.name = 'surface-world-ambience';
  const preset=surfaceAmbientPreset(profile);
  const seed=seeded(profile.id);
  const resources: Array<{dispose:()=>void}> = [];
  const timeUniform = { value:0 };
  const localWalk = { value:new THREE.Vector2() };
  const groundUniform = {value:0};
  const lightUniform = {value:1};
  const gustUniform = {value:0};
  let grass: THREE.InstancedMesh<THREE.BufferGeometry,THREE.ShaderMaterial> | null=null;
  let grassSnapX=Number.NaN, grassSnapZ=Number.NaN;
  const grassCell = 3.2;
  const grassRadius=9;
  const dummy = new THREE.Object3D();
  let science:THREE.Group|null=null;
  let scanner:THREE.Group|null=null;
  let scanLight: THREE.MeshBasicMaterial|null=null;
  const stationX=20.5, stationZ=-34.6;
  const stationY=heightAt(stationX,stationZ);

  if (preset.particles + preset.wisps > 0) {
    const count = preset.particles+preset.wisps;
    const positions=new Float32Array(count*3), scales=new Float32Array(count), phases=new Float32Array(count), layers=new Float32Array(count);
    for(let i=0;i<count;i++){
      const wisp=i>=preset.particles;
      positions[3*i]=(hash(i,0,seed)*2-1)*preset.radius;
      positions[3*i+1]=hash(i,1,seed)*preset.height;
      positions[3*i+2]=(hash(i,2,seed)*2-1)*preset.radius;
      scales[i]=wisp? 3.5+hash(i,3,seed)*4.2:0.45+hash(i,3,seed)*1.5;
      phases[i]=hash(i,4,seed)*6.28318;
      layers[i]=wisp?1:0;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geo.setAttribute('aScale',new THREE.BufferAttribute(scales,1));
    geo.setAttribute('aPhase',new THREE.BufferAttribute(phases,1));
    geo.setAttribute('aWisp',new THREE.BufferAttribute(layers,1));
    const dustColor=new THREE.Color(profile.particleColor);
    if(preset.kind==='dust') dustColor.set('#d79466');
    else if(preset.kind==='cloud') dustColor.setRGB(...profile.cloudColorDay);
    else if(preset.kind==='pollen') dustColor.set('#d0e1b0');
    const mat=new THREE.ShaderMaterial({
      uniforms:{
        uTime:timeUniform,uWalk:localWalk,uGround:groundUniform,uLight:lightUniform,uGust:gustUniform,
        uRadius:{value:preset.radius},uSpeed:{value:preset.speed},uScale:{value:preset.scale},
        uOpacity:{value:preset.opacity},uColor:{value:dustColor},uPlasma:{value:preset.kind==='plasma'?1:0}
      },
      vertexShader:`
        attribute float aScale; attribute float aPhase; attribute float aWisp;
        uniform float uTime; uniform vec2 uWalk; uniform float uGround; uniform float uGust;
        uniform float uRadius; uniform float uSpeed; uniform float uScale; uniform float uPlasma;
        varying float vFade; varying float vWisp; varying float vPhase;
        void main(){
          float flow=uTime*uSpeed*(0.72+0.28*sin(aPhase));
          vec2 drift=vec2(flow,flow*0.34)+vec2(sin(aPhase+uTime*.71),cos(aPhase+uTime*.38))*1.1;
          vec2 xz=mod(position.xz+drift-uWalk+uRadius,vec2(2.0*uRadius))-uRadius;
          float lift=0.7+position.y+sin(uTime*.55+aPhase)*.44+aWisp*(0.7+uGust*.9);
          if(uPlasma>.5) lift+=2.2*sin(aPhase+uTime*1.25);
          vec4 mv=modelViewMatrix*vec4(xz.x,uGround+max(.2,lift),xz.y,1.0);
          float d=max(1.0,-mv.z);
          float edge=1.0-smoothstep(uRadius*.56,uRadius*.97,length(xz));
          vFade=smoothstep(1.5,5.0,d)*edge*(.55+.45*sin(aPhase+uTime*.21)*sin(aPhase+uTime*.21));
          vWisp=aWisp;vPhase=aPhase;
          gl_PointSize=clamp(aScale*uScale*530.0/d,1.3,72.0);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform vec3 uColor; uniform float uOpacity; uniform float uLight; uniform float uTime; uniform float uGust;
        varying float vFade; varying float vWisp; varying float vPhase;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float stretch=mix(1.0,3.0,vWisp);
          float r=length(vec2(p.x,p.y*stretch));
          float irregular=.8+.2*sin(p.x*19.0+p.y*13.0+uTime*.65+vPhase);
          float soft=pow(max(0.0,1.0-r*2.0),mix(2.2,1.45,vWisp));
          float alpha=soft*vFade*uOpacity*mix(.72,.20,vWisp)*irregular*(.7+uGust*.55);
          if(alpha<.008)discard;
          gl_FragColor=vec4(uColor*(.33+.67*uLight),alpha);
        }`,
      transparent:true,depthWrite:false,depthTest:true,fog:false,
      blending:preset.additive?THREE.AdditiveBlending:THREE.NormalBlending
    });
    const points=new THREE.Points(geo,mat);
    points.name='surface-wind-advection';
    points.frustumCulled=false;
    points.renderOrder=9;
    group.add(points); resources.push(geo,mat);
  }

  if(preset.grass){
    // Three narrow blades per tuft. Vertex bend is entirely GPU-side.
    const verts = new Float32Array([
      -.11,0,0,.10,0,0,-.04,.46,.07,
      .04,0,-.09,.16,0,-.01,.20,.36,-.04,
      -.14,0,.08,-.02,0,.13,-.23,.29,.23
    ]);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(verts,3));
    const mat=new THREE.ShaderMaterial({
      uniforms:{uTime:timeUniform,uLight:lightUniform,uGust:gustUniform},
      vertexShader:`
        uniform float uTime;uniform float uGust;
        varying float vTip;varying float vVariation;
        void main(){
          vec3 p=position;
          vec3 origin=instanceMatrix[3].xyz;
          vTip=clamp(p.y*2.17,0.0,1.0);
          vVariation=.5+.5*sin(origin.x*1.7+origin.z*3.1);
          float bend=sin(uTime*1.55+origin.x*.31-origin.z*.29)+.35*sin(uTime*3.1+origin.z*.89);
          p.x+=vTip*vTip*bend*(.10+.13*uGust);
          p.z+=vTip*vTip*bend*.07;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.0);
        }`,
      fragmentShader:`
        uniform float uLight;varying float vTip;varying float vVariation;
        void main(){
          vec3 c=mix(vec3(.035,.095,.035),vec3(.27,.39,.13),vTip);
          c*=mix(.65,1.15,vVariation)*(.22+.78*uLight);
          gl_FragColor=vec4(c,1.0);
        }`,side:THREE.DoubleSide,transparent:true,depthWrite:true,depthTest:true,fog:false
    });
    grass=new THREE.InstancedMesh(geo,mat,(grassRadius*2+1)**2*2);
    grass.name='surface-earth-alpine-grass';
    grass.frustumCulled=false;grass.renderOrder=8;
    grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(grass);resources.push(geo,mat);
  }

  const rebuildGrass=(sx:number,sz:number)=>{
    if(!grass)return;
    let n=0;
    for(let iz=-grassRadius;iz<=grassRadius;iz++)for(let ix=-grassRadius;ix<=grassRadius;ix++){
      const cx=sx+ix,cz=sz+iz;
      if(hash(cx,cz,seed)<.17)continue;
      for(let j=0;j<2;j++){
        const x=(cx+hash(cx*2+j,cz+3,seed)*.85+.07)*grassCell;
        const z=(cz+hash(cx+5,cz*2+j,seed)*.85+.07)*grassCell;
        if(Math.hypot(x,z)<2.5||Math.hypot(x-14,z+30)<4.0)continue;
        const h=heightAt(x,z),scale=.52+hash(cx*2+j,cz+19,seed)*.86;
        dummy.position.set(x-sx*grassCell,h-.035,z-sz*grassCell);
        dummy.rotation.set(0,hash(cx+j,cz,seed)*Math.PI*2,0);
        dummy.scale.set(scale,scale,scale);dummy.updateMatrix();
        grass.setMatrixAt(n++,dummy.matrix);
      }
    }
    grass.count=n;grass.instanceMatrix.needsUpdate=true;
  };

  if(preset.research){
    science=new THREE.Group();
    science.name='surface-research-rover';
    const alloy=new THREE.MeshStandardMaterial({color:0xb1c1d0,metalness:.52,roughness:.45,transparent:true});
    const rubber=new THREE.MeshStandardMaterial({color:0x213039,metalness:.20,roughness:.92,transparent:true});
    const solar=new THREE.MeshStandardMaterial({color:0x183e68,metalness:.35,roughness:.35,transparent:true});
    const amber=new THREE.MeshStandardMaterial({color:0xd68f35,metalness:.28,roughness:.62,transparent:true});
    scanLight=new THREE.MeshBasicMaterial({color:0x81e8fe,transparent:true,opacity:0.9});
    const bodyGeo=new THREE.BoxGeometry(1.6,.5,.95);
    const wheelGeo=new THREE.CylinderGeometry(.39,.39,.18,12);
    const hubGeo=new THREE.CylinderGeometry(.18,.18,.20,10);
    const panelGeo=new THREE.BoxGeometry(1.22,.055,.78);
    const railGeo=new THREE.BoxGeometry(.022,.018,.78);
    const mastGeo=new THREE.CylinderGeometry(.045,.065,.86,8);
    const scannerGeo=new THREE.CylinderGeometry(.19,.23,.15,12);
    const dishGeo=new THREE.SphereGeometry(.33,14,7,0,Math.PI*2,0,Math.PI*.39);
    const lightGeo=new THREE.SphereGeometry(.055,8,6);
    resources.push(alloy,rubber,solar,amber,scanLight,bodyGeo,wheelGeo,hubGeo,panelGeo,railGeo,mastGeo,scannerGeo,dishGeo,lightGeo);
    const body=new THREE.Mesh(bodyGeo,alloy);body.position.y=.66;science.add(body);
    for(const x of [-.66,0,.66])for(const z of [-.58,.58]){
      const wheel=new THREE.Mesh(wheelGeo,rubber);wheel.rotation.x=Math.PI/2;wheel.position.set(x,.39,z);science.add(wheel);
      const hub=new THREE.Mesh(hubGeo,alloy);hub.rotation.x=Math.PI/2;hub.position.set(x,.39,z);science.add(hub);
    }
    for(const side of [-1,1]){
      const panel=new THREE.Mesh(panelGeo,solar);panel.position.set(0,1.05,side*.50);panel.rotation.x=side*.34;
      for(let i=-2;i<=2;i++){const rail=new THREE.Mesh(railGeo,alloy);rail.position.set(i*.20,.038,0);panel.add(rail);}
      science.add(panel);
    }
    const mast=new THREE.Mesh(mastGeo,amber);mast.position.set(.49,1.37,0);science.add(mast);
    scanner=new THREE.Group();scanner.position.set(.49,1.88,0);science.add(scanner);
    const head=new THREE.Mesh(scannerGeo,alloy);scanner.add(head);
    const dish=new THREE.Mesh(dishGeo,alloy);dish.rotation.x=-.85;dish.position.set(0,.12,.10);scanner.add(dish);
    const eye=new THREE.Mesh(lightGeo,scanLight);eye.position.set(0,.09,.23);scanner.add(eye);
    science.rotation.y=-.58;
    science.traverse(obj=>{if((obj as THREE.Mesh).isMesh)obj.renderOrder=8;});
    group.add(science);
  }

  return {
    group,
    update(time,walkX,walkZ,groundY,light) {
      timeUniform.value=time;
      localWalk.value.set(walkX,walkZ);
      groundUniform.value=groundY;
      lightUniform.value=THREE.MathUtils.clamp(light,0.12,1.0);
      gustUniform.value=.5+.5*Math.sin(time*.42+seed*.001);
      if(grass){
        const sx=Math.floor(walkX/grassCell),sz=Math.floor(walkZ/grassCell);
        if(sx!==grassSnapX||sz!==grassSnapZ){grassSnapX=sx;grassSnapZ=sz;rebuildGrass(sx,sz);}
        grass.position.set(sx*grassCell-walkX,0,sz*grassCell-walkZ);
      }
      if(science)science.position.set(stationX-walkX,stationY,stationZ-walkZ);
      if(scanner)scanner.rotation.y=Math.sin(time*.23)*1.24;
      if(scanLight)scanLight.opacity=.78+.14*Math.sin(time*.9);
    },
    isBlocked(wx,wz){return !!science && ((wx-stationX)**2+(wz-stationZ)**2 < 1.15**2);},
    dispose(){ for(const resource of resources)resource.dispose();group.removeFromParent();group.clear(); }
  };
}
