/** Original terrain-anchored road edges. Low stones, occasional short dry
 * retaining rows, moss caps and stone milestones live outside the cartway
 * and its full shoulder. No added collider or change to the road grade. */
import * as THREE from 'three';
import { EARTH_ROAD_ROUTES, EARTH_ROAD_HALF_WIDTH, EARTH_ROAD_SHOULDER, EARTH_HABITAT_X, EARTH_HABITAT_Z,
  EARTH_SPAWN_X, EARTH_SPAWN_Z, EARTH_LANDMARKS, earthRoadSample, sampleEarthTerrain, earthTerrainHeight } from './earthTerrain';

export type EarthRoadDecorDetail='low'|'medium'|'high';
export type RoadDecorKind='verge'|'retaining'|'milestone';
export interface RoadDecorPlacement {
  kind:RoadDecorKind;x:number;z:number;y:number;yaw:number;
  width:number;height:number;depth:number;moss:number;shade:number;route:number;along:number;
}
function hash(n:number,salt:number){let v=(Math.imul(n+17,374761393)^Math.imul(salt+67,668265263))|0;v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
const keepAway=Object.values(EARTH_LANDMARKS);
const SIDE_MIN=EARTH_ROAD_HALF_WIDTH+EARTH_ROAD_SHOULDER+.65;
function safePlacement(x:number,z:number,crossHalf:number):boolean{
  if(Math.hypot(x-EARTH_HABITAT_X,z-EARTH_HABITAT_Z)<24||Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z)<17)return false;
  for(const site of keepAway)if(Math.hypot(x-site.x,z-site.z)<site.padRadius+10)return false;
  const road=earthRoadSample(x,z);
  if(road.distance-crossHalf<SIDE_MIN||road.weight>.01||road.shoulder>.02)return false;
  const sample=sampleEarthTerrain(x,z);
  if(sample.waterDepth>.01||sample.riverDistance<3||sample.trailWeight>.13||sample.snow>.60)return false;
  return Number.isFinite(sample.height);
}
/** Deterministic placement plan in absolute Earth-local coordinates. The
 * very small stones are below knee height and intentionally visual only. */
export function buildEarthRoadDecorPlacements():RoadDecorPlacement[]{
  const placements:RoadDecorPlacement[]=[];
  const occupied=new Set<string>();
  const occupiedCell=1.25;
  const push=(p:RoadDecorPlacement)=>{
    const key=Math.floor(p.x/occupiedCell)+','+Math.floor(p.z/occupiedCell);
    if(occupied.has(key)||!safePlacement(p.x,p.z,Math.max(p.width,p.depth)*.5))return;
    occupied.add(key);placements.push(p);
  };
  for(let ri=0;ri<EARTH_ROAD_ROUTES.length;ri++){
    const route=EARTH_ROAD_ROUTES[ri];
    const arcs=[0];
    for(let i=1;i<route.points.length;i++)arcs.push(arcs[i-1]+Math.hypot(route.points[i].x-route.points[i-1].x,route.points[i].z-route.points[i-1].z));
    const length=arcs[arcs.length-1];
    let seg=1,slot=0;
    for(let along=7;along<length-6;along+=5.5,slot++){
      while(seg<arcs.length-1&&arcs[seg]<along)seg++;
      const a=route.points[seg-1],b=route.points[seg],dist=arcs[seg]-arcs[seg-1];
      if(dist<.001)continue;
      const t=(along-arcs[seg-1])/dist;
      const cx=a.x+(b.x-a.x)*t,cz=a.z+(b.z-a.z)*t;
      const tx=(b.x-a.x)/dist,tz=(b.z-a.z)/dist,nx=-tz,nz=tx;
      const yaw=Math.atan2(tx,tz),seed=ri*13001+slot*41;
      for(const side of [-1,1]){
        const key=seed+(side===1?13:0);
        // A sparse broken rhythm, not a repetitive continuous fence.
        const roll=hash(key,5);
        if(roll<.27)continue;
        const offset=SIDE_MIN+1.0+hash(key,9)*.95;
        const ox=cx+nx*side*offset,oz=cz+nz*side*offset;
        const base=sampleEarthTerrain(ox,oz);
        const sideRise=Math.abs(earthTerrainHeight(ox+nx*side*1.5,oz+nz*side*1.5)-base.height);
        const retaining=sideRise>.46&&roll>.48;
        const milestone=slot%11===5&&side===1;
        const count=milestone?1:retaining?3:roll>.70?3:2;
        for(let j=0;j<count;j++){
          const alongOffset=(j-(count-1)*.5)*1.25;
          const x=ox+tx*alongOffset+nx*side*(hash(key+j,26)-.5)*.24;
          const z=oz+tz*alongOffset+nz*side*(hash(key+j,26)-.5)*.24;
          const ground=earthTerrainHeight(x,z);
          const field=sampleEarthTerrain(x,z);
          const kind:RoadDecorKind=milestone?'milestone':retaining?'retaining':'verge';
          const width=milestone?.30:retaining?.72+hash(key+j,10)*.27:.42+hash(key+j,10)*.44;
          const depth=milestone?.28:retaining?.46+hash(key+j,11)*.16:.30+hash(key+j,11)*.34;
          const height=milestone?.54:retaining?.26+hash(key+j,12)*.15:.16+hash(key+j,12)*.18;
          push({kind,x,z,y:ground,yaw:yaw+(hash(key+j,29)-.5)*(retaining?.17:.85),width,height,depth,
            moss:Math.min(1,field.moisture*.72+field.moss*.34+hash(key+j,13)*.20),
            shade:.78+hash(key+j,14)*.35,route:ri,along:along+alongOffset});
        }
      }
    }
  }
  return placements;
}
export interface EarthRoadDecorHandle{
  group:THREE.Group;
  update(walkX:number,walkZ:number,detail?:EarthRoadDecorDetail):void;
  dispose():void;
}
export function createEarthRoadDecor(options:{softwareGl?:boolean}={}):EarthRoadDecorHandle{
  const group=new THREE.Group();group.name='earth-road-verges-and-milestones';
  const placements=buildEarthRoadDecorPlacements();
  const count=options.softwareGl?160:450;
  const stoneGeo=new THREE.DodecahedronGeometry(.5,0);
  const postGeo=new THREE.BoxGeometry(1,1,1);
  const mossGeo=new THREE.IcosahedronGeometry(.5,0);
  const stoneMat=new THREE.MeshStandardMaterial({color:0x85867a,roughness:.98,metalness:0,flatShading:true,transparent:true,depthWrite:true});
  const postMat=new THREE.MeshStandardMaterial({color:0xa5a196,roughness:.94,flatShading:true,transparent:true,depthWrite:true});
  const mossMat=new THREE.MeshStandardMaterial({color:0x748846,roughness:1,flatShading:true,transparent:true,depthWrite:true});
  const stones=new THREE.InstancedMesh(stoneGeo,stoneMat,count);
  const posts=new THREE.InstancedMesh(postGeo,postMat,Math.max(24,Math.floor(count/4)));
  const moss=new THREE.InstancedMesh(mossGeo,mossMat,count);
  stones.name='earth-road-weathered-verge-stones';posts.name='earth-road-stone-milestones';moss.name='earth-road-moss-caps';
  for(const mesh of [stones,posts,moss]){
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=8.08;group.add(mesh);
  }
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  const baseStone=new THREE.Color(0x9a998b),basePost=new THREE.Color(0xc5bd9e),baseMoss=new THREE.Color(0x7d9952);
  let snappedX=Infinity,snappedZ=Infinity,lastDetail:EarthRoadDecorDetail|undefined,disposed=false;
  const transform=(mesh:THREE.InstancedMesh,i:number,x:number,y:number,z:number,yaw:number,w:number,h:number,d:number,col:THREE.Color)=>{
    dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,col);
  };
  const rebuild=(x:number,z:number,detail:EarthRoadDecorDetail)=>{
    const radius=detail==='low'?72:detail==='medium'?126:210;
    const cap=Math.min(count,detail==='low'?90:detail==='medium'?240:count);
    let ns=0,np=0,nm=0;
    for(const p of placements){
      if(Math.hypot(p.x-x,p.z-z)>radius)continue;
      if(p.kind==='milestone'){
        if(np>=posts.instanceMatrix.count)continue;
        color.copy(basePost).multiplyScalar(p.shade);
        transform(posts,np++,p.x,p.y+p.height*.5,p.z,p.yaw,p.width,p.height,p.depth,color);
      }else{
        if(ns>=cap)continue;
        color.copy(baseStone).multiplyScalar(p.shade);
        transform(stones,ns++,p.x,p.y+p.height*.33,p.z,p.yaw,p.width,p.height,p.depth,color);
      }
      if(p.moss>.45&&nm<cap){
        color.copy(baseMoss).multiplyScalar(.72+p.moss*.46);
        transform(moss,nm++,p.x+.04,p.y+p.height*.66,p.z-.03,p.yaw,p.width*.72,.06+p.moss*.035,p.depth*.75,color);
      }
    }
    for(const [mesh,n] of [[stones,ns],[posts,np],[moss,nm]] as const){
      mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
  return {group,update(walkX,walkZ,detail='high'){
    if(disposed||!Number.isFinite(walkX)||!Number.isFinite(walkZ))return;
    const budget=options.softwareGl?'low':detail;
    const sx=Math.floor(walkX/24+.5)*24,sz=Math.floor(walkZ/24+.5)*24;
    if(sx!==snappedX||sz!==snappedZ||budget!==lastDetail){snappedX=sx;snappedZ=sz;lastDetail=budget;rebuild(sx,sz,budget);}
    group.position.set(-walkX,0,-walkZ);
  },dispose(){
    if(disposed)return;disposed=true;
    group.removeFromParent();group.clear();stoneGeo.dispose();postGeo.dispose();mossGeo.dispose();stoneMat.dispose();postMat.dispose();mossMat.dispose();
  }};
}
