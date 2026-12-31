/**
 * Procedural alpine valley in local meters (not geographic Earth DEM).
 * Height, stream banks, meadow/forest, walking trail and habitat all share
 * this deterministic continuous field. Negative elevations are intentional.
 */
export type EarthBiomeKind = 'water'|'shore'|'wet-meadow'|'forest'|'ridge'|'meadow'|'rock'|'snow'|'trail'|'clearing';
export interface EarthTerrainSample {
  height: number;
  waterLevel: number;
  waterDepth: number;
  riverDistance: number; // signed distance to bank; negative is in the channel
  trailWeight: number;
  forest: number;
  rockiness: number;
  snow: number;
  grassDensity: number;
  moisture: number;
  moss: number;
  bareSoil: number;
  biome: EarthBiomeKind;
  wetMeadow: number;
  ridgeClearing: number;
  roadWeight: number;
  roadShoulder: number;
  roadDrainage: number;
  /** Nearest road centerline material frame, in local meters. */
  roadAlong: number;
  roadLateral: number;
  roadTangentX: number;
  roadTangentZ: number;
  roadRoute: number;
  roadMoss: number;
  rockStrata: number;
  forestFloor: number;
  bankSediment: number;
  meadowVariation: number;
}
export const EARTH_WATER_LEVEL = 0.8;
export const EARTH_HABITAT_X = -215;
export const EARTH_HABITAT_Z = -120;
export const EARTH_SPAWN_X = -205;
export const EARTH_SPAWN_Z = -108;
export const EARTH_SUMMIT_HEIGHT = 184;

/** Physical site centers, finished ground heights and safe outdoor arrival points.
 * Buildings, exploration goals and terrain share these exact local-meter coordinates.
 * All entrances face +Z. No landmark needs a water crossing. */
export const EARTH_LANDMARKS=Object.freeze({
  ranger:Object.freeze({id:'ranger',label:'Casa do guarda-florestal',x:-153,z:-68,height:143,padRadius:8,waypointX:-153,waypointZ:-59}),
  station:Object.freeze({id:'station',label:'Estação do lago',x:-17,z:-235,height:7,padRadius:6.5,waypointX:-17,waypointZ:-227}),
  observatory:Object.freeze({id:'observatory',label:'Observatório da crista',x:-244,z:-163,height:181,padRadius:8,waypointX:-244,waypointZ:-153}),
});
const LANDMARK_LIST=Object.values(EARTH_LANDMARKS);

const clamp01 = (t:number) => Math.max(0,Math.min(1,t));
const smooth = (a:number,b:number,v:number) => { const t=clamp01((v-a)/(b-a));return t*t*(3-2*t); };
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
function hash(x:number,z:number,seed:number){
  let n=(Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(seed,1442695041))|0;
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x:number,z:number,seed:number){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
  const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return mix(mix(hash(ix,iz,seed),hash(ix+1,iz,seed),u),mix(hash(ix,iz+1,seed),hash(ix+1,iz+1,seed),u),v);
}
function fbm(x:number,z:number,seed:number,octaves=3){
  let out=0,amp=.57,norm=0;
  for(let i=0;i<octaves;i++){out+=noise(x,z,seed+i*37)*amp;norm+=amp;x=x*2.03+17.2;z=z*2.03-9.7;amp*=.48;}
  return out/norm;
}
export function earthRiverCenter(z:number):number {
  return 53 + Math.sin(z*.0107 + .3)*18 + Math.sin(z*.0267 - .48)*7.5;
}
export function earthRiverHalfWidth(z:number):number {
  // A slow wider alpine lake expands out of the meandering river.
  const lake = Math.exp(-Math.pow((z+205)/74,2));
  return 6.8 + 1.6*(.5+.5*Math.sin(z*.020+1.7)) + lake*36;
}
export function earthRiverDistance(x:number,z:number):number {
  return Math.abs(x-earthRiverCenter(z))-earthRiverHalfWidth(z);
}
/** Valley footpath follows the western bank, joining the summit switchback. */
export function earthTrailCenter(z:number):number {
  // Detour west around the new lakeside building, preserving the main
  // valley path and a dry direct spur to the southern entrance.
  const stationDetour=10*(1-smooth(7,27,Math.abs(z-EARTH_LANDMARKS.station.z)));
  return earthRiverCenter(z)-earthRiverHalfWidth(z)-20+1.8*Math.sin(z*.045)-stationDetour;
}
const SUMMIT_TRAIL_START=-205;
const SUMMIT_TRAIL_END=earthTrailCenter(-120);
/** The descending footpath is wound across the broad eastern face. */
export function earthSummitTrailCenter(x:number):number {
  const t=clamp01((x-SUMMIT_TRAIL_START)/(SUMMIT_TRAIL_END-SUMMIT_TRAIL_START));
  return EARTH_HABITAT_Z+37*Math.sin(t*Math.PI*3)*Math.sin(t*Math.PI);
}
function summitTrailWeight(x:number,z:number):number {
  if(x<SUMMIT_TRAIL_START-7||x>SUMMIT_TRAIL_END+7)return 0;
  const center=earthSummitTrailCenter(x);
  const slope=(earthSummitTrailCenter(x+.5)-earthSummitTrailCenter(x-.5));
  const d=Math.abs(z-center)/Math.sqrt(1+slope*slope);
  return (1-smooth(1.5,4.0,d))*smooth(SUMMIT_TRAIL_START-7,SUMMIT_TRAIL_START,x)*(1-smooth(SUMMIT_TRAIL_END,SUMMIT_TRAIL_END+7,x));
}
function segmentDistance(x:number,z:number,ax:number,az:number,bx:number,bz:number):number{
  const dx=bx-ax,dz=bz-az,t=clamp01(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz));
  return Math.hypot(x-ax-dx*t,z-az-dz*t);
}
/** Compacted earth approach leading from the panorama spawn to the real stairs. */
function cabinApproachWeight(x:number,z:number):number{
  const d=Math.min(
    segmentDistance(x,z,EARTH_SPAWN_X,EARTH_SPAWN_Z,-210,-109.4),
    segmentDistance(x,z,-210,-109.4,-215,-112.75)
  );
  return 1-smooth(1.20,2.45,d);
}
function valleyTrailWeight(x:number,z:number):number{
  return 1-smooth(1.2,3.1,Math.abs(x-earthTrailCenter(z)));
}
function earthTrailWeight(x:number,z:number,riverDistance:number,branchWeight:number,padWeight:number):number{
  if(riverDistance<=3)return 0;
  return Math.max(valleyTrailWeight(x,z),summitTrailWeight(x,z),cabinApproachWeight(x,z),branchWeight,padWeight*.92);
}
/** Flat shelter/deck area, then softly feathered mountain shoulder. */
function habitatWeight(x:number,z:number):number {
  const dx=(x-EARTH_HABITAT_X)/15,dz=(z-EARTH_HABITAT_Z)/13;
  return 1-smooth(.92,1.40,Math.hypot(dx,dz));
}
function summitGrade(x:number):number {
  const t=clamp01((x-SUMMIT_TRAIL_START)/(SUMMIT_TRAIL_END-SUMMIT_TRAIL_START));
  const eased=t*.88+t*t*(3-2*t)*.12;
  return mix(EARTH_SUMMIT_HEIGHT,5.3,eased);
}
export interface EarthTrailPoint {x:number;z:number;height:number;}
export interface EarthBranchTrail {id:keyof typeof EARTH_LANDMARKS;points:readonly EarthTrailPoint[];}
function trailPoint(x:number,z:number,height:number):EarthTrailPoint{return {x,z,height};}
/** Outdoor trails follow graded switchbacks; no teleport links or straight
 * line paths through walls. Points are also useful for map/wayfinding UI. */
export const EARTH_BRANCH_TRAILS:readonly EarthBranchTrail[]=[
  {id:'observatory',points:[
    trailPoint(-210,-106,184),
    trailPoint(-217,-102,184),trailPoint(-232,-104,184),trailPoint(-246,-119,183.5),
    trailPoint(-250,-135,182),trailPoint(-247,-146,181.4),
    trailPoint(EARTH_LANDMARKS.observatory.waypointX,EARTH_LANDMARKS.observatory.waypointZ,EARTH_LANDMARKS.observatory.height),
  ]},
  {id:'ranger',points:[
    trailPoint(-165,earthSummitTrailCenter(-165),summitGrade(-165)),
    trailPoint(-168,-86,150),trailPoint(-167,-73,146.7),trailPoint(-163,-62,144),
    trailPoint(EARTH_LANDMARKS.ranger.waypointX,EARTH_LANDMARKS.ranger.waypointZ,EARTH_LANDMARKS.ranger.height),
  ]},
  {id:'station',points:[
    trailPoint(earthTrailCenter(-223),-223,12.72),trailPoint(-25,-225,10.0),
    trailPoint(EARTH_LANDMARKS.station.waypointX,EARTH_LANDMARKS.station.waypointZ,EARTH_LANDMARKS.station.height),
  ]},
];
interface BranchGrade {paint:number;grade:number;height:number;}
interface PadGrade {paint:number;grade:number;height:number;treeMask:number;grassMask:number;}
const branchScratch:BranchGrade={paint:0,grade:0,height:0};
const padScratch:PadGrade={paint:0,grade:0,height:0,treeMask:1,grassMask:1};
const PATH_FEATHER=9;
const BRANCH_SEGMENTS=EARTH_BRANCH_TRAILS.flatMap(route=>route.points.slice(1).map((b,i)=>{
  const a=route.points[i],dx=b.x-a.x,dz=b.z-a.z;
  return {routeId:route.id,a,b,dx,dz,ls:dx*dx+dz*dz,minX:Math.min(a.x,b.x)-PATH_FEATHER,maxX:Math.max(a.x,b.x)+PATH_FEATHER,
    minZ:Math.min(a.z,b.z)-PATH_FEATHER,maxZ:Math.max(a.z,b.z)+PATH_FEATHER};
}));
function branchGradeAt(x:number,z:number,out:BranchGrade){
  out.paint=0;out.grade=0;out.height=0;
  let bestSq=PATH_FEATHER*PATH_FEATHER;
  let bestRoute:keyof typeof EARTH_LANDMARKS|undefined;
  for(const seg of BRANCH_SEGMENTS){
    if(x<seg.minX||x>seg.maxX||z<seg.minZ||z>seg.maxZ)continue;
    if(seg.routeId==='observatory'&&x>EARTH_SPAWN_X)continue;
    const t=clamp01(((x-seg.a.x)*seg.dx+(z-seg.a.z)*seg.dz)/seg.ls);
    const qx=x-seg.a.x-seg.dx*t,qz=z-seg.a.z-seg.dz*t;
    const sq=qx*qx+qz*qz;
    if(sq>=bestSq)continue;
    bestSq=sq;bestRoute=seg.routeId;out.height=mix(seg.a.height,seg.b.height,t);
  }
  const d=Math.sqrt(bestSq);
  const vistaMask=bestRoute==='observatory'?1-smooth(EARTH_SPAWN_X-4,EARTH_SPAWN_X,x):1;
  out.paint=(1-smooth(1.35,3.35,d))*vistaMask;
  out.grade=(1-smooth(1.7,PATH_FEATHER,d))*vistaMask;
}
function padGradeAt(x:number,z:number,rd:number,out:PadGrade){
  out.paint=0;out.grade=0;out.height=0;out.treeMask=1;out.grassMask=1;
  for(const site of LANDMARK_LIST){
    const dx=x-site.x,dz=z-site.z,reach=site.padRadius+10;
    if(Math.abs(dx)>reach||Math.abs(dz)>reach)continue;
    const d=Math.hypot(dx,dz);
    const pad=(1-smooth(site.padRadius,site.padRadius+6,d))*smooth(3,7,rd);
    if(pad>out.grade){out.grade=pad;out.height=site.height;}
    out.paint=Math.max(out.paint,(1-smooth(site.padRadius*.85,site.padRadius+2,d))*smooth(3,7,rd));
    out.treeMask=Math.min(out.treeMask,smooth(site.padRadius+2,site.padRadius+9,d));
    out.grassMask=Math.min(out.grassMask,smooth(site.padRadius-.5,site.padRadius+2,d));
  }
}
/** The lambreta road is a distinct gravel cartway, 6.6 m wide, with
 * 1.4 m shoulders. Long rounded switchbacks use actual local-meter grades. */
export const EARTH_ROAD_HALF_WIDTH=3.3;
export const EARTH_ROAD_SHOULDER=1.4;
export const EARTH_ROAD_MAX_GRADE=.27;
export interface EarthRoadRoute {id:string;points:readonly EarthTrailPoint[];width:number;}
export interface EarthRoadSample {
  distance:number;weight:number;shoulder:number;drainage:number;grade:number;
  height:number;gradeWeight:number;
  /** Distance along the chosen route and signed lateral offset. (+ means
   * left of its XZ tangent). Route is a stable index into EARTH_ROAD_ROUTES. */
  along:number;lateral:number;tangentX:number;tangentZ:number;route:number;
}
const ROAD_GRADE_FEATHER=15.2;
const makeRoadSample=():EarthRoadSample=>({distance:Infinity,weight:0,shoulder:0,drainage:0,grade:0,height:0,gradeWeight:0,along:0,lateral:0,tangentX:1,tangentZ:0,route:-1});
const roadScratch=makeRoadSample();

function roundedRoad(id:string,controls:readonly EarthTrailPoint[]):EarthRoadRoute {
  const points:EarthTrailPoint[]=[{...controls[0]}];
  const pushLine=(b:EarthTrailPoint)=>{
    const a=points[points.length-1],d=Math.hypot(b.x-a.x,b.z-a.z);
    const n=Math.max(1,Math.ceil(d/3));
    for(let i=1;i<=n;i++){const t=i/n;points.push(trailPoint(mix(a.x,b.x,t),mix(a.z,b.z,t),mix(a.height,b.height,t)));}
  };
  for(let i=1;i<controls.length-1;i++){
    const a=controls[i-1],b=controls[i],c=controls[i+1];
    const d1=Math.hypot(b.x-a.x,b.z-a.z),d2=Math.hypot(c.x-b.x,c.z-b.z);
    const ux=(b.x-a.x)/d1,uz=(b.z-a.z)/d1,vx=(c.x-b.x)/d2,vz=(c.z-b.z)/d2;
    const turn=Math.acos(Math.max(-.9999,Math.min(.9999,ux*vx+uz*vz)));
    const cross=ux*vz-uz*vx;
    if(turn<.08||Math.abs(cross)<.0001){pushLine(b);continue;}
    // True tangent circular fillet rather than a sharp polyline cusp.
    // The longer road runs can support 6–7 m centerline radius.
    const tangent=Math.tan(turn*.5);
    const cut=Math.min(7*tangent,d1*.43,d2*.43);
    const radius=cut/tangent,side=Math.sign(cross);
    const p=trailPoint(b.x-ux*cut,b.z-uz*cut,mix(b.height,a.height,cut/d1));
    const q=trailPoint(b.x+vx*cut,b.z+vz*cut,mix(b.height,c.height,cut/d2));
    const cx=p.x-uz*side*radius,cz=p.z+ux*side*radius;
    const theta=Math.atan2(p.z-cz,p.x-cx);
    pushLine(p);
    const n=Math.max(3,Math.ceil(turn*radius/1.1));
    for(let j=1;j<=n;j++){
      const t=j/n,ang=theta+turn*side*t;
      points.push(j===n?q:trailPoint(cx+Math.cos(ang)*radius,cz+Math.sin(ang)*radius,mix(p.height,q.height,t)));
    }
  }
  pushLine(controls[controls.length-1]);
  // At a compact hairpin the curved path is shorter than the original
  // corner. Regrade elevations along its actual arc so no steep spike is
  // introduced. Endpoints remain fixed, allowing road branches to join.
  const endHeight=controls[controls.length-1].height,startHeight=controls[0].height;
  for(let pass=0;pass<3;pass++){
    points[0].height=startHeight;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],limit=EARTH_ROAD_MAX_GRADE*Math.hypot(b.x-a.x,b.z-a.z);
      b.height=Math.max(a.height-limit,Math.min(a.height+limit,b.height));
    }
    points[points.length-1].height=endHeight;
    for(let i=points.length-2;i>=0;i--){
      const a=points[i],b=points[i+1],limit=EARTH_ROAD_MAX_GRADE*Math.hypot(b.x-a.x,b.z-a.z);
      a.height=Math.max(b.height-limit,Math.min(b.height+limit,a.height));
    }
  }
  return {id,points,width:EARTH_ROAD_HALF_WIDTH*2};
}
/** Local grade is set by each contour-intersection point. The distance
 * field naturally rounds the cartway at each hairpin; elevation stays linear
 * along the runs instead of being distorted by a geometric spline. */
function contourRoad(id:string,controls:readonly EarthTrailPoint[]):EarthRoadRoute{
  const points:EarthTrailPoint[]=[{...controls[0]}];
  for(let i=1;i<controls.length;i++){
    const a=controls[i-1],b=controls[i],d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(d/2.8));
    for(let j=1;j<=n;j++){const t=j/n;points.push(trailPoint(mix(a.x,b.x,t),mix(a.z,b.z,t),mix(a.height,b.height,t)));}
  }
  return {id,points,width:EARTH_ROAD_HALF_WIDTH*2};
}
const roadMainControls=[
  trailPoint(-210,-103,184),trailPoint(-198,-94,181.0),trailPoint(-195,-198,summitGrade(-195)),
  trailPoint(-181,-39,summitGrade(-181)),trailPoint(-158,-204,summitGrade(-158)),
  trailPoint(-154,-176,summitGrade(-154)),trailPoint(-133,-39,summitGrade(-133)),
  trailPoint(-108,-204,summitGrade(-108)),trailPoint(-83,-39,summitGrade(-83)),
  trailPoint(-58,-198,summitGrade(-58)),trailPoint(-33,-48,summitGrade(-33)),
  trailPoint(-19,-145,summitGrade(-19)),trailPoint(-8,-126,summitGrade(-8)),trailPoint(earthTrailCenter(-120),-120,5.3),
];
const mainRoad=roundedRoad('summit-switchback',roadMainControls);
// Smooth the whole descent with fixed endpoints. A local forward/backward
// limiter alone can accidentally lower the summit start when it encounters
// a tightly curved hairpin. Feasible bounds preserve both ends.
function gradeMainRoad(route:EarthRoadRoute){
  const p=route.points,distances=[0];let total=0;
  for(let i=1;i<p.length;i++){total+=Math.hypot(p[i].x-p[i-1].x,p[i].z-p[i-1].z);distances.push(total);}
  const start=184,end=5.3,max=.27;
  const lower:number[]=[],upper:number[]=[];
  for(let i=0;i<p.length;i++){
    const s=distances[i],remaining=total-s;
    const lo=Math.max(start-max*s,end-max*remaining),hi=Math.min(start+max*s,end+max*remaining);
    const east=p[i].x-EARTH_SPAWN_X;
    const vista=smooth(5,16,east)*(1-smooth(195,210,east))*(1-smooth(12+east*.46,24+east*.57,Math.abs(p[i].z-EARTH_SPAWN_Z)));
    // Cut road terraces into the vista slope rather than raising an embankment
    // across the lake's line of sight. The conservative envelope anticipates
    // the downhill gain before each hairpin.
    const desired=i===0?start:i===p.length-1?end:summitGrade(p[i].x)-vista*3.4;
    const feasible=Math.max(lo,Math.min(hi,desired));
    lower[i]=upper[i]=feasible;
  }
  // Symmetric Lipschitz envelopes anticipate a descent before a tight turn
  // instead of delaying all the required elevation loss until after it.
  for(let i=1;i<p.length;i++){
    const cap=max*(distances[i]-distances[i-1]);
    lower[i]=Math.min(lower[i],lower[i-1]+cap);
    upper[i]=Math.max(upper[i],upper[i-1]-cap);
  }
  for(let i=p.length-2;i>=0;i--){
    const cap=max*(distances[i+1]-distances[i]);
    lower[i]=Math.min(lower[i],lower[i+1]+cap);
    upper[i]=Math.max(upper[i],upper[i+1]-cap);
  }
  for(let i=0;i<p.length;i++)p[i].height=lower[i];
  p[0].height=start;p[p.length-1].height=end;
}
gradeMainRoad(mainRoad);
const rangerJunction=mainRoad.points.reduce((best,p)=>
  Math.hypot(p.x+154,p.z+162.08)<Math.hypot(best.x+154,best.z+162.08)?p:best,mainRoad.points[0]);
export const EARTH_ROAD_ROUTES:readonly EarthRoadRoute[]=[
  mainRoad,
  roundedRoad('observatory-access',[
    trailPoint(-210,-103,184),trailPoint(-232,-104,184),trailPoint(-246,-119,183.5),
    trailPoint(-250,-135,182),trailPoint(-247,-146,181.4),trailPoint(-244,-153,181),
  ]),
  roundedRoad('ranger-access',[
    trailPoint(rangerJunction.x,rangerJunction.z,rangerJunction.height),trailPoint(-154,-97,143.5),
    trailPoint(-164,-82,145.2),trailPoint(-165,-69,144.6),trailPoint(-162,-59,143.4),trailPoint(-153,-59,143),
  ]),
  roundedRoad('valley-lakeside',[
    trailPoint(earthTrailCenter(-120),-120,5.3),
    trailPoint(earthTrailCenter(-136),-136,8.2),trailPoint(earthTrailCenter(-152),-152,11.7),
    trailPoint(earthTrailCenter(-170),-170,15.1),trailPoint(earthTrailCenter(-186),-186,17.5),
    trailPoint(earthTrailCenter(-202),-202,15.2),trailPoint(earthTrailCenter(-218),-218,11.8),
    trailPoint(earthTrailCenter(-223),-223,11.1),trailPoint(earthTrailCenter(-235),-235,8.1),
    trailPoint(earthTrailCenter(-248),-248,6.3),
  ]),
  roundedRoad('station-access',[
    trailPoint(earthTrailCenter(-223),-223,11.1),trailPoint(-25,-221,9.2),trailPoint(-17,-227,7),
  ]),
];
interface RoadSegment {a:EarthTrailPoint;b:EarthTrailPoint;dx:number;dz:number;ls:number;grade:number;length:number;along:number;route:number;tx:number;tz:number;}
const ROAD_CELL=32;
const roadBins=new Map<string,RoadSegment[]>();
for(let routeIndex=0;routeIndex<EARTH_ROAD_ROUTES.length;routeIndex++){
 const route=EARTH_ROAD_ROUTES[routeIndex];let along=0;
 for(let i=1;i<route.points.length;i++){
  const a=route.points[i-1],b=route.points[i],dx=b.x-a.x,dz=b.z-a.z,ls=dx*dx+dz*dz;
  if(ls<.0001)continue;
  const length=Math.sqrt(ls);
  const seg={a,b,dx,dz,ls,grade:Math.abs(b.height-a.height)/length,length,along,route:routeIndex,tx:dx/length,tz:dz/length};
  along+=length;
  const minX=Math.floor((Math.min(a.x,b.x)-ROAD_GRADE_FEATHER)/ROAD_CELL),maxX=Math.floor((Math.max(a.x,b.x)+ROAD_GRADE_FEATHER)/ROAD_CELL);
  const minZ=Math.floor((Math.min(a.z,b.z)-ROAD_GRADE_FEATHER)/ROAD_CELL),maxZ=Math.floor((Math.max(a.z,b.z)+ROAD_GRADE_FEATHER)/ROAD_CELL);
  for(let cx=minX;cx<=maxX;cx++)for(let cz=minZ;cz<=maxZ;cz++){
    const key=cx+','+cz,list=roadBins.get(key);
    if(list)list.push(seg);else roadBins.set(key,[seg]);
  }
 }
}
/** Nearest road geometry and traction masks. Use a reusable out object in
 * the frame loop; bins keep the terrain height/biome query cheap. */
export function earthRoadSample(x:number,z:number,out:EarthRoadSample=makeRoadSample()):EarthRoadSample{
  out.distance=Infinity;out.weight=out.shoulder=out.drainage=out.grade=out.height=out.gradeWeight=0;
  out.along=out.lateral=out.tangentZ=0;out.tangentX=1;out.route=-1;
  const bin=roadBins.get(Math.floor(x/ROAD_CELL)+','+Math.floor(z/ROAD_CELL));
  if(!bin)return out;
  let best=ROAD_GRADE_FEATHER*ROAD_GRADE_FEATHER;
  let blendHeight=0,blendWeight=0;
  for(const seg of bin){
    const t=clamp01(((x-seg.a.x)*seg.dx+(z-seg.a.z)*seg.dz)/seg.ls);
    const qx=x-seg.a.x-seg.dx*t,qz=z-seg.a.z-seg.dz*t,sq=qx*qx+qz*qz;
    if(sq>=ROAD_GRADE_FEATHER*ROAD_GRADE_FEATHER)continue;
    const segHeight=mix(seg.a.height,seg.b.height,t);
    const w=Math.pow(Math.max(0,1-sq/(ROAD_GRADE_FEATHER*ROAD_GRADE_FEATHER)),2)*Math.exp(-sq/37);
    blendHeight+=segHeight*w;blendWeight+=w;
    if(sq>=best)continue;
    best=sq;out.height=segHeight;out.grade=seg.grade;
    out.along=seg.along+t*seg.length;out.lateral=-seg.tz*qx+seg.tx*qz;
    out.tangentX=seg.tx;out.tangentZ=seg.tz;out.route=seg.route;
  }
  if(best>=ROAD_GRADE_FEATHER*ROAD_GRADE_FEATHER)return out;
  const d=Math.sqrt(best),edge=EARTH_ROAD_HALF_WIDTH;
  out.distance=d;
  // Continuous height blending across junctions avoids nearest-segment
  // discontinuities. The branch geometry keeps unequal terraces separated.
  if(blendWeight>0)out.height=blendHeight/blendWeight;
  out.weight=1-smooth(edge-.18,edge+.42,d);
  out.shoulder=smooth(edge-.22,edge+.32,d)*(1-smooth(edge+EARTH_ROAD_SHOULDER-.1,edge+EARTH_ROAD_SHOULDER+.65,d));
  out.drainage=smooth(edge+.62,edge+.94,d)*(1-smooth(edge+1.05,edge+1.45,d));
  out.gradeWeight=1-smooth(edge+1.15,ROAD_GRADE_FEATHER,d);
  // Shallow road crown extends across shoulders, drainage is visual rather
  // than a sharp channel that could trap a narrow wheel.
  out.height+=.025*(1-smooth(0,edge+1.2,d))-.018*out.drainage;
  // Smoothly trim the road shoulder near the original summit arrival,
  // keeping the downhill panorama lip protected without discontinuous cuts.
  const eastLip=smooth(EARTH_SPAWN_X-1,EARTH_SPAWN_X+6,x)*(1-smooth(EARTH_SPAWN_X+12,EARTH_SPAWN_X+18,x));
  const lipBand=1-smooth(4,9,Math.abs(z-EARTH_SPAWN_Z));
  const lipMask=1-eastLip*lipBand*.65;
  out.gradeWeight*=mix(1,lipMask,smooth(edge,edge+4,d));
  // Keep material and shoulder rendering continuous through the panorama lip.
  return out;
}
// Three geographical layers: softly rounded foothills close to the river,
// wider broken granite ranges behind them, and distant higher ridges. Peaks
// are offset and differently oriented to avoid the repeated cone silhouette.
const PEAKS=[
  [226,-290,185,215,115,.24],[298,-25,195,215,136,-.32],[318,250,205,235,128,.19],
  [465,-462,220,180,235,-.40],[523,-155,205,195,265,.33],[568,146,235,215,244,-.22],
  [681,-365,185,205,391,.28],[780,-72,230,205,326,-.33],[846,246,250,205,340,.27],
  [1070,-520,285,255,442,-.28],[1110,85,270,250,405,.40],[1030,520,280,250,375,-.17],
  [-445,-295,175,230,127,-.30],[-470,167,190,235,141,.27],
  [-700,-483,220,210,278,.36],[-766,-130,205,225,332,-.26],[-730,260,235,205,294,.22],
  [-1030,-482,280,240,431,-.31],[-1045,92,250,255,391,.29],[-950,530,265,245,360,-.21],
  [-255,-640,225,205,172,.31],[-168,610,220,210,174,-.32],
  [75,-890,245,245,282,.24],[-12,880,265,255,291,-.20],
] as const;
function valleyBase(x:number,z:number):number {
  const localCenter=earthRiverCenter(z),side=x-localCenter,lateral=Math.abs(side);
  // Gradually rolling riparian meadow, not a flat strip between walls.
  const valley=3.85+noise(x*.010,z*.010,391)*2.20+fbm(x*.028,z*.028,623,2)*1.25;
  const outer=smooth(62,275,lateral);
  const roll=fbm(x*.0037+z*.0015,z*.0042,853,3);
  const folds=1-Math.abs(fbm(x*.0071-z*.0026,z*.007+x*.0017,1729,3)*2-1);
  let h=valley+outer*(12+roll*36+folds*folds*28);
  // The cabin sits on a broad, eroded summit shoulder rather than an isolated
  // spike. Its exact level pad and path are imposed below.
  const summitX=(x-(EARTH_HABITAT_X-13))/158, summitZ=(z-EARTH_HABITAT_Z)/135;
  const summitRadius=Math.hypot(summitX+.16*summitZ,summitZ);
  const summitHill=178*(1-smooth(.06,1.12,summitRadius));
  h=Math.max(h,valley+summitHill);
  // Smooth distinct mountain profiles: elliptic masses, a slanted crest
  // and asymmetric spur. Compact support keeps the nearby valley clear.
  for(const [cx,cz,sx,sz,height,skew] of PEAKS){
    const px=(x-cx)/sx,pz=(z-cz)/sz;
    if(Math.abs(px)>1.45||Math.abs(pz)>1.45)continue;
    const u=px+skew*pz,v=pz-skew*.48*px;
    const rough=fbm(x*.007+cx*.014,z*.008+cz*.013,1221,2);
    const ridge=Math.hypot(u,v*(.82+.22*rough));
    if(ridge>=1.22)continue;
    const envelope=1-smooth(.09,1.20,ridge);
    // Fluted erosion and small secondary shoulders sculpt the mass without
    // a sharp apex, cliff stripe, or repetitive pyramid seam.
    const rib=1-Math.abs(Math.sin((u*2.7+v*1.8+rough*.65)*Math.PI));
    const facet=1-Math.abs(fbm(x*.013+z*.003,z*.012-x*.0018,3367,2)*2-1);
    const irregular=(.78+.12*rough+.10*rib);
    const rise=height*envelope*irregular+envelope*facet*height*.07;
    // A small smooth maximum softens intersections of neighboring ridges.
    const candidate=valley+rise;
    const gap=Math.abs(h-candidate);
    h=Math.max(h,candidate)+(gap<4?Math.pow(4-gap,2)/16:0);
  }
  // Sculpt a continuous eastern descent from the summit. The flatter
  // valley is exposed from the lip; adjacent cliffs curve out of the vista.
  if(x< SUMMIT_TRAIL_END+24 && x>EARTH_HABITAT_X-55){
    const corridor=(1-smooth(57,122,Math.abs(z-EARTH_HABITAT_Z)))*
      smooth(EARTH_HABITAT_X-55,EARTH_HABITAT_X-23,x)*
      (1-smooth(SUMMIT_TRAIL_END-8,SUMMIT_TRAIL_END+24,x));
    const slope=summitGrade(x)+noise(x*.051,z*.051,893)*2.1*(1-habitatWeight(x,z));
    h=mix(h,slope,corridor);
  }
  return h;
}
/** Continuous bank cross-section, exact shoreline at distance==0. */
function rawHeight(x:number,z:number,riverDistance:number,halfWidth:number):number {
  if(riverDistance<0){
    const depth=1.2+halfWidth*.105 + noise(x*.036,z*.036,2267)*.48;
    return EARTH_WATER_LEVEL-depth*smooth(0,Math.min(12,halfWidth*.72),-riverDistance);
  }
  const base=valleyBase(x,z);
  return mix(EARTH_WATER_LEVEL,base,smooth(0,10,riverDistance));
}
function computeHeight(x:number,z:number,rd:number,halfWidth:number,trail:number,branch:BranchGrade,pad:PadGrade,road:EarthRoadSample):number{
  let h=rawHeight(x,z,rd,halfWidth);
  if(rd>3 && trail>0.01){
    const summit=summitTrailWeight(x,z);
    if(summit>.001) h=mix(h,summitGrade(x),summit*.78);
    else if(valleyTrailWeight(x,z)>.001) {
      const main=earthTrailCenter(z);
      const trailRd=earthRiverDistance(main,z);
      h=mix(h,rawHeight(main,z,trailRd,halfWidth),valleyTrailWeight(x,z)*.78);
    }
  }
  if(rd>3) {
    h=mix(h,EARTH_SUMMIT_HEIGHT,habitatWeight(x,z));
    // Branch trail grades are gentle and continuous, padded behind each
    // building. Keep the river's exact shoreline and existing main paths.
    h=mix(h,branch.height,branch.grade*smooth(3,7,rd));
    // Original summit switchback is authoritative at branch intersections.
    h=mix(h,summitGrade(x),summitTrailWeight(x,z));
    // Cartway grade is authoritative in its paved width. Existing hiking
    // trails keep their own grade outside the road/shoulder at crossings.
    // At a road/trail crossing the cartway center agrees with the contour
    // height; retain the footpath's lateral grade as the walker crosses it.
    const sharedValley=(1-smooth(1.5,4.5,Math.abs(x-earthTrailCenter(z))))*smooth(-258,-248,z)*(1-smooth(-120,-113,z));
    const protectWalk=trail*smooth(EARTH_ROAD_HALF_WIDTH+.5,EARTH_ROAD_HALF_WIDTH+6,road.distance)*.97*(1-sharedValley);
    const eastDistance=x-EARTH_SPAWN_X;
    const panoramaMask=smooth(0,6,eastDistance)*(1-smooth(8+eastDistance*.43,16+eastDistance*.51,Math.abs(z-EARTH_SPAWN_Z)));
    const vistaLip=0;
    const targetRoad=mix(road.height,Math.min(road.height,h),panoramaMask*smooth(EARTH_ROAD_HALF_WIDTH+1.2,EARTH_ROAD_HALF_WIDTH+8,road.distance));
    h=mix(h,targetRoad,road.gradeWeight*(1-protectWalk)*smooth(3,8,rd));
    // Existing switchback centerline and the cabin deck stay exact.
    const cabinCore=1-smooth(.3,2.6,Math.hypot(Math.max(0,Math.abs(x-(EARTH_HABITAT_X+2))-7.2),Math.max(0,Math.abs(z-EARTH_HABITAT_Z)-7.5)));
    h=mix(h,EARTH_SUMMIT_HEIGHT,cabinCore);
    // Within the cartway the graded road takes precedence. Hiking paths
    // meet it through a wide transition, not a cross-road ramp.
    h=mix(h,summitGrade(x),summitTrailWeight(x,z)*.98*smooth(EARTH_ROAD_HALF_WIDTH+1.2,EARTH_ROAD_HALF_WIDTH+9,road.distance));
    h=mix(h,pad.height,pad.grade);
    // A tiny approach pad at the player spawn, ending directly at the vista.
    const spawnPad=1-smooth(.75,2.0,Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z));
    // Short, walkable arrival strip to the field lantern. Preserve the
    // same coordinates and keep its interaction within the player's height.
    const lanternApproach=1-smooth(.5,1.65,segmentDistance(x,z,EARTH_SPAWN_X,EARTH_SPAWN_Z,-203.6,-108.9));
    h=mix(h,EARTH_SUMMIT_HEIGHT,Math.max(spawnPad,lanternApproach));
  }
  return h;
}
export function earthTerrainHeight(x:number,z:number):number {
  const width=earthRiverHalfWidth(z),rd=Math.abs(x-earthRiverCenter(z))-width;
  branchGradeAt(x,z,branchScratch);padGradeAt(x,z,rd,padScratch);earthRoadSample(x,z,roadScratch);
  const trail=earthTrailWeight(x,z,rd,branchScratch.paint,padScratch.paint);
  return computeHeight(x,z,rd,width,trail,branchScratch,padScratch,roadScratch);
}
/** Always returns the level; wetness is determined by the signed ground height. */
export function earthWaterLevel(_x?:number,_z?:number):number { return EARTH_WATER_LEVEL; }
export function earthWaterDepth(x:number,z:number):number {
  if(earthRiverDistance(x,z)>=0)return 0;
  return Math.max(0,EARTH_WATER_LEVEL-earthTerrainHeight(x,z));
}
export function isEarthWater(x:number,z:number):boolean { return earthWaterDepth(x,z)>0.008; }

export function sampleEarthTerrain(x:number,z:number,out?:EarthTerrainSample):EarthTerrainSample{
  const width=earthRiverHalfWidth(z),rd=Math.abs(x-earthRiverCenter(z))-width;
  branchGradeAt(x,z,branchScratch);padGradeAt(x,z,rd,padScratch);earthRoadSample(x,z,roadScratch);
  const walkingTrail=earthTrailWeight(x,z,rd,branchScratch.paint,padScratch.paint);
  const roadWeight=roadScratch.weight*smooth(3,8,rd),roadShoulder=roadScratch.shoulder*smooth(3,8,rd);
  const trail=Math.max(walkingTrail,roadWeight,roadShoulder*.92);
  const height=computeHeight(x,z,rd,width,walkingTrail,branchScratch,padScratch,roadScratch);
  const snow=smooth(335,445,height + (noise(x*.011,z*.011,8801)-.5)*35);
  // More rock at high elevations, but green shoulders on the foothills and the
  // walkable summit meadow. Coarse lithology varies continuously by location.
  const lithology=fbm(x*.019,z*.019,3361,2);
  const summitShelter=1-smooth(25,68,Math.hypot(x-EARTH_HABITAT_X,z-EARTH_HABITAT_Z));
  const exposed=smooth(82,225,height)*(.42+.58*lithology)+smooth(190,330,height)*.24;
  const rockiness=clamp01(exposed*(1-.60*summitShelter));
  const landMask=smooth(0,9,rd);
  // A riparian meadow and spring-fed forest give the three sites distinct
  // ecological settings. Reeds/grass cluster on the green bank, tall trees
  // thin near the water and at the open observatory.
  const wetMeadow=smooth(2,9,rd)*(1-smooth(18,44,rd))*(1-smooth(18,55,height));
  const rangerGrove=1-smooth(17,65,Math.hypot(x-EARTH_LANDMARKS.ranger.x,z-EARTH_LANDMARKS.ranger.z));
  const ridgeClearing=1-smooth(18,47,Math.hypot(x-EARTH_LANDMARKS.observatory.x,z-EARTH_LANDMARKS.observatory.z));
  const moisture=landMask*clamp01(.30+.36*(1-smooth(6,125,rd))+.38*fbm(x*.009,z*.009,1969,2)+wetMeadow*.10+rangerGrove*.09);
  const grove=fbm(x*.014,z*.014,2821,3);
  const habitatDistance=Math.hypot(x-EARTH_HABITAT_X,z-EARTH_HABITAT_Z);
  const baseMask=smooth(20,37,habitatDistance);
  // Keep the summit's east/northeast panorama corridor legible. Mask only
  // tall forest density in this near ridge sector; meadow cover stays lush.
  const viewDx=x-EARTH_SPAWN_X,viewDz=z-EARTH_SPAWN_Z;
  const viewAlong=viewDx*.85-viewDz*.52;
  const viewCross=Math.abs(viewDx*.52+viewDz*.85);
  const viewCorridor=smooth(0,12,viewAlong)*(1-smooth(38,110,viewAlong))*
    (1-smooth(7+viewAlong*.12,19+viewAlong*.24,viewCross));
  const treeline=1-smooth(190,290,height);
  const forest=clamp01((.24+.76*smooth(.26,.69,grove)+rangerGrove*.24)*landMask*(.78+moisture*.3)*
    treeline*(1-rockiness*.73)*(1-trail)*baseMask*(1-viewCorridor*.96)*padScratch.treeMask*(1-ridgeClearing*.75)*(1-wetMeadow*.28)*(1-Math.max(roadWeight,roadShoulder)));
  // Exclude the physical deck/stairs and spawn footprint, not the entire summit.
  const deckDistance=Math.hypot(Math.max(-220.3-x,0,x+206.2),Math.max(-123.8-z,0,z+115.2));
  const stairDistance=Math.hypot(Math.max(-217.05-x,0,x+212.95),Math.max(-116-z,0,z+112.1));
  const builtMask=smooth(.35,1.65,Math.min(deckDistance,stairDistance));
  const spawnMask=smooth(1.4,2.9,Math.hypot(x-EARTH_SPAWN_X,z-EARTH_SPAWN_Z));
  const grassMask=builtMask*spawnMask*padScratch.grassMask*(1-Math.max(roadWeight,roadShoulder));
  const soilNoise=fbm(x*.031,z*.031,5441,2);
  const bareSoil=clamp01(Math.max(trail,padScratch.paint*.86,landMask*smooth(.72,.93,soilNoise)*(.30+rockiness*.34)));
  const moss=clamp01(landMask*(1-snow)*moisture*(.35+.65*noise(x*.086,z*.086,2903)+rangerGrove*.18)*(1-trail));
  const baseGrass=smooth(1.5,8,rd)*(1-trail)*(1-snow)*(1-rockiness*.72)*grassMask*
    (.66+noise(x*.11,z*.11,871)*.34)*(1-bareSoil*.40)*(.83+moisture*.25+wetMeadow*.15);
  const summitPatch=(1-smooth(25,56,habitatDistance))*(.58+.30*noise(x*.18,z*.18,8393));
  const grassDensity=clamp01(Math.max(baseGrass,summitPatch*grassMask*(1-trail)));
  const value=out ?? {} as EarthTerrainSample;
  value.height=height;value.waterLevel=EARTH_WATER_LEVEL;
  value.waterDepth=rd<0 ? Math.max(0,EARTH_WATER_LEVEL-height) : 0;
  value.riverDistance=rd;value.trailWeight=trail;value.forest=forest;value.rockiness=rockiness;value.snow=snow;value.grassDensity=grassDensity;value.moisture=moisture;value.moss=moss;value.bareSoil=bareSoil;
  value.wetMeadow=wetMeadow;value.ridgeClearing=ridgeClearing;
  value.roadWeight=roadWeight;value.roadShoulder=roadShoulder;value.roadDrainage=roadScratch.drainage*smooth(3,8,rd);
  value.roadAlong=roadScratch.along;value.roadLateral=roadScratch.lateral;
  value.roadTangentX=roadScratch.tangentX;value.roadTangentZ=roadScratch.tangentZ;value.roadRoute=roadScratch.route;
  // Mineral/organic material masks, never height or collision changes.
  const edgeMoss=smooth(EARTH_ROAD_HALF_WIDTH*.40,EARTH_ROAD_HALF_WIDTH*.98,Math.abs(roadScratch.lateral));
  const patchMoss=smooth(.46,.78,soilNoise*.58+grove*.42);
  value.roadMoss=clamp01((roadWeight+roadShoulder*.9)*(.09+moisture*.48)*(.24+edgeMoss*.66+patchMoss*.25));
  value.rockStrata=clamp01(rockiness*(.35+.65*Math.sin(height*.16+x*.014+z*.009+lithology*2.5)*.5+.325));
  value.forestFloor=clamp01(forest*.76+forest*moss*.24);
  value.bankSediment=(1-smooth(2,9,Math.max(0,rd)))*(.55+soilNoise*.45);
  value.meadowVariation=clamp01((1-forest)*(1-rockiness)*(1-trail)*(.42+grove*.36+soilNoise*.22));
  value.biome=rd<0?'water':padScratch.paint>.60?'clearing':trail>.40?'trail':rd<5?'shore':
    snow>.50?'snow':rockiness>.73?'rock':ridgeClearing>.38?'ridge':wetMeadow>.50?'wet-meadow':forest>.46?'forest':height>155?'ridge':'meadow';
  return value;
}
/** Terrain pigments are local material colors, not an overall color grade.
 * Preserve green vegetation even on high ground, neutral mineral faces,
 * weathered dirt trails and subtle sunlit meadow/moss variation. */
export interface EarthTerrainPigment {r:number;g:number;b:number;}
export function earthTerrainPigment(field:EarthTerrainSample,detail:number,out:EarthTerrainPigment={r:0,g:0,b:0}):EarthTerrainPigment{
  // Meadow color is broad and continuous. Tiny mineral/grassy detail is
  // authored in the shader at physical centimetre scale, not chunky CPU patches.
  const t=smooth(.12,.88,detail);
  let r=mix(.34,.43,t),g=mix(.59,.68,t),b=mix(.25,.32,t);
  const moist=field.moisture*.24;
  r=mix(r,.28,moist);g=mix(g,.56,moist);b=mix(b,.29,moist);
  const moss=field.moss*.31;
  r=mix(r,.31,moss);g=mix(g,.50,moss);b=mix(b,.25,moss);
  const meadow=field.meadowVariation*.13;
  r=mix(r,.42,meadow);g=mix(g,.66,meadow);b=mix(b,.30,meadow);
  const wooded=field.forestFloor*.49;
  r=mix(r,.20,wooded);g=mix(g,.39,wooded);b=mix(b,.23,wooded);
  const riparian=field.wetMeadow*.20;
  r=mix(r,.36,riparian);g=mix(g,.64,riparian);b=mix(b,.28,riparian);
  const ridgeTint=field.ridgeClearing*.18;
  r=mix(r,.43,ridgeTint);g=mix(g,.60,ridgeTint);b=mix(b,.32,ridgeTint);
  const rock=clamp01(field.rockiness*1.08);
  const lith=mix(.46,.64,t)*(.95+.08*field.rockStrata);
  r=mix(r,lith,rock);g=mix(g,lith+.01,rock);b=mix(b,lith+.025,rock);
  const soil=field.bareSoil*.88;
  r=mix(r,mix(.53,.63,t),soil);g=mix(g,mix(.43,.53,t),soil);b=mix(b,mix(.32,.41,t),soil);
  const road=field.roadWeight;
  // Weathered warm-gray local sandstone setts with a mossy verge.
  // Fine individual blocks/mortar are shaded using the road material frame.
  const stone=mix(.58,.70,t);
  r=mix(r,stone,road*.97);g=mix(g,stone*.94,road*.97);b=mix(b,stone*.83,road*.97);
  const shoulder=field.roadShoulder*.85;
  r=mix(r,.54,shoulder);g=mix(g,.48,shoulder);b=mix(b,.37,shoulder);
  r=mix(r,.39,field.roadDrainage*.5);g=mix(g,.37,field.roadDrainage*.5);b=mix(b,.29,field.roadDrainage*.5);
  const roadMoss=field.roadMoss*.32;
  r=mix(r,.38,roadMoss);g=mix(g,.48,roadMoss);b=mix(b,.31,roadMoss);
  const bank=field.bankSediment*.84;
  r=mix(r,.63,bank);g=mix(g,.55,bank);b=mix(b,.42,bank);
  r=mix(r,.91,field.snow*.88);g=mix(g,.92,field.snow*.88);b=mix(b,.94,field.snow*.88);
  const wet=clamp01(field.waterDepth*.22);
  r=mix(r,.23,wet);g=mix(g,.44,wet);b=mix(b,.40,wet);
  out.r=r;out.g=g;out.b=b;return out;
}
const grassSample={} as EarthTerrainSample;
export function earthGrassDensity(x:number,z:number):number { return sampleEarthTerrain(x,z,grassSample).grassDensity; }
export const EARTH_WAYPOINTS = [
  {id:'camp',label:'Refúgio da serra',x:EARTH_HABITAT_X+4,z:EARTH_HABITAT_Z+11},
  {id:EARTH_LANDMARKS.observatory.id,label:EARTH_LANDMARKS.observatory.label,x:EARTH_LANDMARKS.observatory.waypointX,z:EARTH_LANDMARKS.observatory.waypointZ},
  {id:'vista',label:'Mirante do horizonte',x:-191,z:-118},
  {id:EARTH_LANDMARKS.ranger.id,label:EARTH_LANDMARKS.ranger.label,x:EARTH_LANDMARKS.ranger.waypointX,z:EARTH_LANDMARKS.ranger.waypointZ},
  {id:'highland',label:'Trilha das encostas',x:-112,z:earthSummitTrailCenter(-112)},
  {id:'river',label:'Margem do rio',x:earthRiverCenter(-65)-earthRiverHalfWidth(-65)-8,z:-65},
  {id:'lake',label:'Lago de jade',x:earthRiverCenter(-205)-earthRiverHalfWidth(-205)-7,z:-205},
  {id:EARTH_LANDMARKS.station.id,label:EARTH_LANDMARKS.station.label,x:EARTH_LANDMARKS.station.waypointX,z:EARTH_LANDMARKS.station.waypointZ},
] as const;
