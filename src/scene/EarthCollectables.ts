import * as THREE from 'three';
import { EARTH_PICKUPS, type EarthInventoryState, type EarthItemId } from './earthInventory';

export interface EarthCollectablesHandle{
  group:THREE.Group;
  update(state:EarthInventoryState,walkX:number,walkZ:number,time:number,groundAt:(x:number,z:number)=>number,reducedMotion?:boolean):void;
  dispose():void;
}
/** Actual small field supplies in the world; one group per deterministic
 * pickup ID. The gameplay inventory state is the only visibility authority. */
export function createEarthCollectables():EarthCollectablesHandle{
  const group=new THREE.Group();group.name='earth-field-supplies';
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
  const box=new THREE.BoxGeometry(1,1,1),cylinder=new THREE.CylinderGeometry(1,1,1,10),sphere=new THREE.IcosahedronGeometry(1,1),ring=new THREE.RingGeometry(.29,.315,32);
  geometries.add(box);geometries.add(cylinder);geometries.add(sphere);geometries.add(ring);
  const standard=(color:number,roughness=.65,metalness=0,emissive=0)=>{
    const m=new THREE.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:emissive?.3:0,transparent:true,depthWrite:true,depthTest:true});
    materials.add(m);return m;
  };
  const mat={water:standard(0x4d91b5,.44,.04),cap:standard(0xe5e0c3),metal:standard(0x393b3a,.3,.45),canvas:standard(0x7c5641),berry:standard(0xa52b4e,.54,0,0x561022),ration:standard(0xc6a35d,.51,.16),lantern:standard(0xf8bd60,.3,.14,0x9c4b10),stone:standard(0x7d9599,.88),stripe:standard(0xd9c78f)};
  const add=(root:THREE.Group,g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{
    const mesh=new THREE.Mesh(g,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.renderOrder=8.75;root.add(mesh);return mesh;
  };
  const models=new Map<string,{root:THREE.Group;marker:THREE.Mesh;item:EarthItemId}>();
  for(const pickup of EARTH_PICKUPS){
    const root=new THREE.Group();root.name=`earth-pickup-${pickup.id}`;group.add(root);
    if(pickup.item==='water'){
      add(root,cylinder,mat.water,0,.20,0,.105,.34,.105);
      add(root,cylinder,mat.cap,0,.385,0,.065,.075,.065);
      add(root,cylinder,mat.stripe,0,.19,0,.108,.085,.108);
    }else if(pickup.item==='berries'){
      add(root,box,mat.canvas,0,.09,0,.31,.16,.27);
      for(let i=0;i<6;i++)add(root,sphere,mat.berry,(i%3-1)*.082,.205,Math.floor(i/3)*.09-.05,.061,.064,.061);
    }else if(pickup.item==='ration'){
      add(root,box,mat.ration,0,.09,0,.32,.17,.22);
      add(root,box,mat.stripe,0,.179,0,.19,.022,.15);
      add(root,box,mat.metal,0,.08,.115,.24,.045,.018);
    }else if(pickup.item==='lantern'){
      add(root,cylinder,mat.metal,0,.058,0,.16,.11,.16);
      add(root,cylinder,mat.lantern,0,.235,0,.104,.25,.104);
      add(root,cylinder,mat.metal,0,.388,0,.15,.09,.15);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;add(root,cylinder,mat.metal,Math.cos(a)*.122,.24,Math.sin(a)*.122,.014,.28,.014);}
      add(root,box,mat.metal,0,.473,0,.17,.035,.036);
      add(root,box,mat.metal,-.075,.435,0,.026,.09,.036);
      add(root,box,mat.metal,.075,.435,0,.026,.09,.036);
    }else{
      add(root,box,mat.canvas,0,.06,0,.32,.10,.28);
      const stone=add(root,sphere,mat.stone,0,.25,0,.19,.21,.15);stone.rotation.set(.28,.5,.18);
      add(root,sphere,mat.stripe,.055,.32,.01,.082,.05,.08);
    }
    const markerMat=new THREE.MeshBasicMaterial({color:pickup.item==='lantern'?0xffc86b:pickup.item==='mineral'?0xa0e4e0:0xe8d7a6,transparent:true,opacity:.70,depthWrite:false,side:THREE.DoubleSide});
    materials.add(markerMat);
    const marker=add(root,ring,markerMat,0,.021,0,1,1,1);marker.rotation.x=-Math.PI/2;marker.renderOrder=9;
    models.set(pickup.id,{root,marker,item:pickup.item});
  }
  return {group,update(state,walkX,walkZ,time,groundAt,reducedMotion=false){
    group.position.set(-walkX,0,-walkZ);
    for(const p of EARTH_PICKUPS){
      const model=models.get(p.id)!;
      const d=Math.hypot(p.x-walkX,p.z-walkZ);
      model.root.visible=d<75&&!state.collected.includes(p.id)&&!(p.item==='lantern'&&state.items.lantern);
      if(!model.root.visible)continue;
      model.root.position.set(p.x,groundAt(p.x,p.z)+.025,p.z);
      // Ring is a small ground marker, not an intrusive billboard.
      const pulse=reducedMotion?1:1+.07*Math.sin(time*2.4+p.x*.11);
      model.marker.scale.setScalar(pulse);
    }
  },dispose(){group.removeFromParent();group.clear();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
}
