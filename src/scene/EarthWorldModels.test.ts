import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {createEarthWorldModels,createDeciduousGeometry,createPineGeometry,createAlpineBoulderGeometry,sampleAlpineTreeCell} from './EarthWorldModels';
import {sampleEarthTerrain} from './earthTerrain';

test('pine and deciduous meshes are distinct detailed organic geometries with finite normals',()=>{
  const pine=createPineGeometry(33),pineFar=createPineGeometry(33,true),decid=createDeciduousGeometry(12),rock=createAlpineBoulderGeometry();
  for(const geometry of [pine,pineFar,decid,rock]){
    assert.ok(geometry.getAttribute('position').count>40);
    assert.equal(geometry.getAttribute('position').count,geometry.getAttribute('color').count);
    assert.ok(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite));
  }
  assert.ok(pine.getAttribute('position').count>pineFar.getAttribute('position').count);
  assert.notDeepEqual(pine.getAttribute('position').array,decid.getAttribute('position').array);
  [pine,pineFar,decid,rock].forEach(g=>g.dispose());
});

test('tree locations persist deterministically and never occupy the trail, water or habitat pad',()=>{
  let n=0;
  const options={sample:sampleEarthTerrain};
  for(let z=-25;z<=25;z++)for(let x=-25;x<=25;x++){
    const t=sampleAlpineTreeCell(x,z,options);
    if(!t)continue;n++;
    assert.deepEqual(t,sampleAlpineTreeCell(x,z,options));
    const s=sampleEarthTerrain(t.x,t.z);
    assert.ok(s.waterDepth<=.035&&s.riverDistance>=2.1&&s.trailWeight<=.21);
    assert.ok(Math.hypot(t.x+215,t.z+120)>=23);
  }
  assert.ok(n>80);
});

test('summit landmark has an accessible cabin, east viewing terrace, graded stairs and collidable perimeter',()=>{
  const hx=-215,hz=-120;
  const sample=(x:number,z:number)=>({...sampleEarthTerrain(x,z),height:184});
  const fx=createEarthWorldModels({sample,softwareGl:true});
  const scene=new THREE.Scene();scene.add(fx.group);
  const deck=fx.walkableHeight(hx+7,hz);
  const stairsHigh=fx.walkableHeight(hx,hz+5.0),stairsLow=fx.walkableHeight(hx,hz+7.0);
  assert.ok(deck!==null&&stairsHigh!==null&&stairsLow!==null);
  assert.ok(deck!>stairsHigh!&&stairsHigh!>stairsLow!);
  assert.equal(fx.walkableHeight(hx+10,hz+12),null);
  assert.equal(fx.isBlocked(hx,hz),false);
  assert.equal(fx.isBlocked(hx,hz+2.85),false);
  assert.equal(fx.isBlocked(hx+4.35,hz),true);
  assert.equal(fx.isBlocked(hx-6.65,hz-1.8),true);
  assert.equal(fx.isBlocked(hx,hz+5),false);
  assert.equal(fx.isBlocked(hx+8.8,hz),true);
  assert.equal(fx.isBlocked(hx+7.7,hz),false);
  const habitat=fx.group.getObjectByName('aurora-alpine-research-habitat');
  assert.ok(habitat?.getObjectByName('summit-weather-sensor'));
  assert.ok(habitat?.getObjectByName('habitat-batched-hardware-photovoltaic-glass'));
  const pane=habitat?.getObjectByName('panorama-east-glass') as THREE.Mesh;
  assert.ok(pane&&pane.renderOrder===8.2);
  assert.ok((pane.material as THREE.Material).transparent);
  assert.equal((pane.material as THREE.Material).depthWrite,false);
  const old=habitat!.position.clone();
  fx.update(hx+22,hz+4,4,.2);
  assert.equal(habitat!.position.x,old.x-12);
  assert.equal(habitat!.position.z,old.z+8);
  const pine=fx.group.getObjectByName('alpine-pine-near-instanced') as THREE.InstancedMesh;
  assert.ok(pine.count>0&&pine.count<=pine.instanceMatrix.count);
  let disposed=0;pine.geometry.addEventListener('dispose',()=>disposed++);
  fx.dispose();fx.dispose();
  assert.equal(disposed,1);assert.equal(fx.group.parent,null);
});

test('Earth vegetation and shadow settings affect real instance counts without recreating the habitat',()=>{
  const fx=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:true});
  const trees=()=>fx.group.children.filter(o=>o.name.includes('instanced')&&(o as THREE.InstancedMesh).isInstancedMesh).reduce((a,o)=>a+(o as THREE.InstancedMesh).count,0);
  const cabin=fx.group.getObjectByName('aurora-alpine-research-habitat');
  fx.update(-125,-150,2,.65,.2,.5,'high',true);
  const high=trees(),shadow=fx.group.getObjectByName('earth-soft-terrain-contact-occlusion');
  assert.ok(high>0&&shadow?.visible);
  fx.update(-125,-150,3,.65,.9,.8,'low',false);
  assert.ok(trees()<high);
  assert.equal(shadow?.visible,false);
  assert.equal(fx.group.getObjectByName('aurora-alpine-research-habitat'),cabin);
  fx.update(-125,-150,4,.65,0,0,'high',true);
  assert.equal(trees(),high);
  assert.equal(shadow?.visible,true);
  fx.dispose();
});

test('three new stations have real stairs, clear doorways, wall collisions and terrain anchored models',async()=>{
  const {EARTH_STATIONS}=await import('./EarthWorldModels');
  const {EARTH_LANDMARKS}=await import('./earthTerrain');
  assert.deepEqual(EARTH_STATIONS.map(s=>s.id),['camp','lodge','science','ridge']);
  const fx=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:true});
  for(const s of EARTH_STATIONS.slice(1)){
    fx.update(s.x,s.z+9,0,.35);
    const group=fx.group.getObjectByName('earth-station-'+s.id);
    assert.ok(group?.visible);
    assert.ok(Math.abs(group!.position.x)<1e-6&&Math.abs(group!.position.z+9)<1e-6);
    assert.ok(Math.abs(group!.position.y-sampleEarthTerrain(s.x,s.z).height)<1e-6);
    const z=s.id==='science'?2.55:s.id==='lodge'?3.05:3.0;
    assert.equal(fx.isBlocked(s.x,s.z+z),false,'central entrance remains open');
    assert.equal(fx.isBlocked(s.x+2,s.z+z),true,'visible front wall collides');
    assert.ok(fx.walkableHeight(s.x,s.z+z)!>sampleEarthTerrain(s.x,s.z+z).height);
    assert.ok(fx.walkableHeight(s.x,s.interactZ)!==null);
    assert.equal(fx.isBlocked(s.interactX,s.interactZ),false);
    assert.ok(fx.walkableHeight(s.x+25,s.z)===null);
  }
  assert.ok(EARTH_LANDMARKS.ranger.x===EARTH_STATIONS[1].x);
  fx.dispose();assert.equal(fx.group.children.length,0);
});

test('science access ramp is continuously walkable, visible, and excludes real edge handrails',async()=>{
  const {EARTH_STATIONS}=await import('./EarthWorldModels');
  const station=EARTH_STATIONS.find(s=>s.id==='science')!;
  const fx=createEarthWorldModels({sample:sampleEarthTerrain,softwareGl:true});
  fx.update(station.x,station.z+7,5,.30,.9,.5,'high',true,.8);
  const a=fx.walkableHeight(station.x,station.z+4.10)!;
  const b=fx.walkableHeight(station.x,station.z+4.14)!;
  const c=fx.walkableHeight(station.x,station.z+4.18)!;
  assert.ok(a>b&&b>c&&Math.abs((a-b)-(b-c))<.002);
  assert.equal(fx.isBlocked(station.x,station.z+4.18),false);
  assert.equal(fx.isBlocked(station.x+.99,station.z+4.18),true);
  assert.ok(fx.group.getObjectByName('science-wind-banner'));
  const roof=fx.group.getObjectByName('science-architecture-science-roof') as THREE.InstancedMesh;
  assert.match((roof.material as THREE.Material).customProgramCacheKey(),/architecture-metric-v1.*earth-roof-weather-v1/);
  fx.dispose();
});
