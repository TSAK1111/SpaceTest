import * as THREE from 'three';

export type PhenomenonKind = 'binary' | 'accretion' | 'remnant';
export interface CelestialPhenomenonSpec {
  kind: PhenomenonKind;
  name: string;
  direction: [number, number, number];
  diameter: number;
  distance: number;
  phase: number;
  tilt: number;
  opacity: number;
}

// Distant, off-plane angular landmarks; they don't crowd planetary orbits.
export const PHENOMENA: readonly CelestialPhenomenonSpec[] = [
  { kind: 'binary', name: 'circumbinary-star-system', direction: [-0.48, 0.52, 0.72],
    diameter: 1720, distance: 17200, phase: 0.72, tilt: -0.38, opacity: 0.82 },
  { kind: 'accretion', name: 'compact-accretion-source', direction: [0.63, -0.54, 0.54],
    diameter: 2380, distance: 18400, phase: 2.1, tilt: 0.33, opacity: 0.76 },
  { kind: 'remnant', name: 'filamentary-supernova-remnant', direction: [-0.66, -0.44, -0.62],
    diameter: 3400, distance: 18800, phase: 1.35, tilt: -0.64, opacity: 0.64 }
];

export function phenomenonFrame(time: number, phase: number, energy: number) {
  const t = Number.isFinite(time) ? time : 0;
  const e = Number.isFinite(energy) ? Math.max(0,Math.min(1.5,energy)) : 0;
  const angle = ((t*0.31+phase) % (Math.PI*2)+Math.PI*2)%(Math.PI*2);
  // Slowly expanding/receding shocks in the displayed model are illustrative
  // of successive ejecta fronts, never abrupt repeated explosions.
  const motion = 0.93 + 0.07 * Math.sin(t*0.29+phase);
  return { angle, motion, brightness: 1+e*0.14 };
}

/** Camera-facing world-space plane; model scale is honored, perspective remains real. */
const billboardVertex = `
varying vec2 vUv;
void main() {
  vUv=uv;
  vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
  vec2 scale=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
  center.xy += position.xy * scale;
  gl_Position=projectionMatrix*center;
}
`;

// Soft point-spread halos, smooth shell profiles and compact localized shaders.
// No full-screen volume raymarch: each landmark occupies a small sky patch.
const common = `
uniform float uTime;
uniform float uOpacity;
uniform float uEnergy;
uniform float uPhase;
uniform float uTilt;
uniform float uAngle;
uniform float uMotion;
varying vec2 vUv;
const float TAU=6.28318530718;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float bell(float x,float width){float q=x/max(width,.001);return exp(-q*q);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
vec3 blackbody(float t){return mix(vec3(1.,.33,.08),vec3(.62,.84,1.5),clamp(t,0.,1.));}
`;

const binaryFragment = common + `
float psf(vec2 p,float r) {
  return exp(-dot(p,p)/(r*r)) + .25*exp(-dot(p,p)/(r*r*11.));
}
void main(){
  vec2 p=rot(uTilt)*(vUv*2.-1.);
  float radius=length(p);
  if(radius>1.) discard;
  float a=uAngle;
  vec2 orbit=vec2(cos(a),sin(a)*.46);
  vec2 p1=p-orbit*.24,p2=p+orbit*.37;
  float s1=psf(p1,.052),s2=psf(p2,.035);
  vec3 tint1=vec3(1.62,.81,.32),tint2=vec3(.47,.96,1.72);
  vec2 disk=vec2(p.x,p.y*2.2);
  float r=length(disk),theta=atan(disk.y,disk.x);
  float spiral=.5+.5*sin(theta*2.-r*20.+a*.85);
  float ring=bell(r-.63,.105)*(.34+.66*spiral);
  float plume=bell(r-.85,.09)*(.4+.6*sin(theta*3.+a)*sin(theta*3.+a));
  vec3 col=tint1*s1+tint2*s2+mix(tint1,tint2,spiral)*ring*.20+vec3(.31,.62,1.)*plume*.08;
  float fade=1.-smoothstep(.70,1.0,radius);
  gl_FragColor=vec4(col*(1.+uEnergy*.18),uOpacity*fade);
}
`;

const accretionFragment = common + `
void main(){
  vec2 p=rot(uTilt)*(vUv*2.-1.);
  float r=length(p);
  if(r>1.) discard;
  float angle=atan(p.y,p.x);
  float diskR=length(vec2(p.x,p.y*3.05));
  float diskA=atan(p.y*3.05,p.x);
  float inner= smoothstep(.29,.37,diskR);
  float outer=1.-smoothstep(.66,.93,diskR);
  float speed=uTime*.43+uPhase;
  float knots=.58+.42*sin(diskA*3.-diskR*25.+speed);
  float turbulence=.58+.42*sin(diskA*9.+diskR*46.-speed*1.9);
  float beaming=.42+.58*smoothstep(-.45,.90,p.x);
  float disk=inner*outer*bell(diskR-.52,.21)*knots*turbulence*beaming;
  float lens=bell(r-.295,.038)*(.44+.56*abs(p.x/max(.001,r)));
  // Bending-inspired upper/lower photon arcs, not a ray-traced black hole.
  float upperArc=bell(length(vec2(p.x,(p.y-.18)*1.27))-.32,.027)*smoothstep(.04,.29,p.y);
  float lowerArc=bell(length(vec2(p.x,(p.y+.13)*1.4))-.33,.031)*(1.-smoothstep(-.29,-.03,p.y));
  vec3 diskCol=blackbody((1.-smoothstep(.36,.80,diskR)))*disk*1.55;
  vec3 ringCol=vec3(1.45,.80,.26)*(lens*.86+upperArc*.42+lowerArc*.27);
  float shadow=1.-smoothstep(.20,.246,r);
  // Occlude the central sky rather than add a black additive glow.
  vec3 col=(diskCol+ringCol)*(1.-shadow)*(1.+uEnergy*.12);
  float edgeFade=1.-smoothstep(.78,1.,r);
  float alpha=max(shadow*.97,clamp((disk+lens+upperArc+lowerArc)*.74,0.,.88))*edgeFade*uOpacity;
  gl_FragColor=vec4(col,alpha);
}
`;

const remnantFragment = common + `
void main(){
  vec2 p=rot(uTilt)*(vUv*2.-1.);
  p.y*=1.07;
  float r=length(p);
  if(r>1.) discard;
  float a=atan(p.y,p.x);
  float t=uTime+uPhase;
  float shape=.055*sin(a*5.+.7)+.035*sin(a*11.+1.7)+.018*sin(a*19.-.2);
  float shellRadius=.54+shape+(uMotion-.86)*.26;
  float shock=bell(r-shellRadius,.032);
  float outer=bell(r-shellRadius-.07-.015*sin(a*14.),.013);
  float knot=.5+.5*sin(a*13.+sin(a*7.)*2.2+t*.12);
  float filaments=(.5+.5*sin(a*29.+r*42.+sin(a*9.)*3.))*bell(r-.49,.16);
  #ifndef LOW_DETAIL
  filaments*=.56+.44*noise(p*22.+vec2(t*.022,0.));
  #endif
  // Disturbed material and dim interior cavity.
  float cavity=smoothstep(.08,.31,r)*(1.-smoothstep(.38,.72,r));
  float pulse=.83+.17*sin(t*.42+a*4.);
  vec3 hydrogen=vec3(1.22,.23,.13);
  vec3 oxygen=vec3(.12,.74,1.30);
  vec3 col=mix(hydrogen,oxygen,knot)*(shock*.62+filaments*.18)*pulse;
  col+=vec3(.63,.82,1.18)*outer*.42;
  col+=vec3(.28,.13,.34)*cavity*.18;
  col+=vec3(.79,1.08,1.52)*bell(r,.031)*.72;
  float edge=1.-smoothstep(.76,1.0,r);
  gl_FragColor=vec4(col*(1.+uEnergy*.18),edge*uOpacity);
}
`;

export function createEnvironmentPhenomena(software: boolean) {
  const group=new THREE.Group();
  group.name='animated-distant-phenomena';
  const geometry = new THREE.PlaneGeometry(1,1);
  const materials: THREE.ShaderMaterial[]=[];
  for(const spec of PHENOMENA) {
    const mat=new THREE.ShaderMaterial({
      uniforms:{uTime:{value:0},uOpacity:{value:spec.opacity},uEnergy:{value:0},
        uPhase:{value:spec.phase},uTilt:{value:spec.tilt},uAngle:{value:spec.phase},uMotion:{value:.93}},
      defines: software? {LOW_DETAIL:1}: {},
      vertexShader:billboardVertex,
      fragmentShader: spec.kind==='binary'?binaryFragment:spec.kind==='accretion'?accretionFragment:remnantFragment,
      transparent:true,depthWrite:false,depthTest:true,
      blending:spec.kind==='accretion'?THREE.NormalBlending:THREE.AdditiveBlending,
      side:THREE.DoubleSide,fog:false,toneMapped:false
    });
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.name=spec.name;
    mesh.position.set(...spec.direction).normalize().multiplyScalar(spec.distance);
    mesh.scale.set(spec.diameter,spec.diameter,1);
    mesh.frustumCulled=false; // vertex shader billboards independently of object rotation
    group.add(mesh);
    materials.push(mat);
  }
  let requestedVisible=true;
  return {
    group,
    setVisible(v:boolean){requestedVisible=v;group.visible=v;},
    update(time:number,energy:number,cutscene:boolean){
      group.visible=requestedVisible&&!cutscene;
      if(!group.visible)return;
      const safeTime=Number.isFinite(time)?time:0;
      for(const mat of materials){
        const frame=phenomenonFrame(safeTime,mat.uniforms.uPhase.value,energy);
        mat.uniforms.uTime.value=safeTime;
        mat.uniforms.uEnergy.value=(frame.brightness-1)/.14;
        mat.uniforms.uAngle.value=frame.angle;
        mat.uniforms.uMotion.value=frame.motion;
      }
    },
    dispose(){geometry.dispose(); materials.forEach(m=>m.dispose());}
  };
}

/** Textured nebula planes with slow differential motion and a separate cool veil. */
export const animatedNebulaVertex = billboardVertex;
export const animatedNebulaFragment = `
uniform sampler2D uMap;
uniform float uTime;
uniform float uOpacity;
uniform float uEnergy;
uniform float uSeed;
uniform float uTilt;
varying vec2 vUv;
void main(){
  vec2 p=vUv-.5;
  float c=cos(uTilt),s=sin(uTilt);
  p=mat2(c,-s,s,c)*p;
  float t=uTime*.018+uSeed;
  float radius=length(p);
  vec2 shear=vec2(sin(p.y*8.+t),cos(p.x*7.-t))*.009;
  vec2 warped=p+shear*(.65+radius);
  vec4 primary=texture2D(uMap,warped+.5);
  vec3 col=primary.rgb;
  float alpha=primary.a;
  #ifndef LOW_DETAIL
  // Thin reflective veil drifts at a different rate, so foreground and
  // background filaments reveal gentle internal depth instead of pulsing flat.
  vec2 secondaryUv=p*1.09+vec2(cos(t*.71)*.022,sin(t*.64)*.018)+.5;
  vec4 veil=texture2D(uMap,secondaryUv);
  vec3 reflection=veil.rgb*vec3(.63,.83,1.12);
  col=mix(col,reflection,.24*veil.a);
  alpha=min(1.,alpha+veil.a*.18);
  #endif
  float edge=1.-smoothstep(.39,.51,radius);
  float luminance=.96+.04*sin(t*1.7+p.x*9.+p.y*7.);
  gl_FragColor=vec4(col*luminance*(1.+uEnergy*.12),clamp(alpha*edge*uOpacity,0.,.94));
}
`;
