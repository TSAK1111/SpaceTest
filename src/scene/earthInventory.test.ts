import {test} from 'node:test';import assert from 'node:assert/strict';
import {createEarthInventory,parseEarthInventory,pickupEarthItem,useEarthItem,interactEarthStation,findEarthInteraction,EARTH_PICKUPS,earthInventoryUsed,EARTH_INVENTORY_CAPACITY} from './earthInventory';
const station={id:'science',label:'Estação científica',x:0,z:0,interactX:1,interactZ:1};
test('persistent inventory sanitizes malformed data, invalid ids and over-capacity counts',()=>{
 assert.deepEqual(parseEarthInventory('{'),createEarthInventory());
 const s=parseEarthInventory(JSON.stringify({items:{water:999,lantern:1,fake:4},collected:['camp-water','camp-water','junk'],discovered:['science','bad'],lanternOn:true}));
 assert.equal(earthInventoryUsed(s),EARTH_INVENTORY_CAPACITY);assert.deepEqual(s.collected,['camp-water']);assert.deepEqual(s.discovered,['science']);assert.equal(s.lanternOn,false);
});
test('pickup is physical, unique and persisted; lantern toggles without consumption',()=>{
 const base=createEarthInventory(),p=EARTH_PICKUPS[0];assert.equal(p.item,'lantern');
 const near=findEarthInteraction(base,p.x,p.z,[]);assert.equal(near?.id,p.id);assert.equal(findEarthInteraction(base,p.x+4,p.z,[]),null);
 const got=pickupEarthItem(base,p.id);assert.ok(got.ok);assert.equal(got.state.items.lantern,1);
 assert.ok(!pickupEarthItem(got.state,p.id).ok);
 const on=useEarthItem(got.state,'lantern',1);assert.ok(on.state.lanternOn&&on.state.items.lantern===1);
 const loaded=parseEarthInventory(JSON.stringify(on.state));assert.deepEqual(loaded,on.state);
 assert.equal(useEarthItem(loaded,'lantern',1).state.lanternOn,false);
});
test('water/food restores stamina and does not consume supplies at full stamina',()=>{
 const s=createEarthInventory();assert.equal(useEarthItem(s,'water',1).ok,false);
 const used=useEarthItem(s,'water',.40);assert.ok(used.ok);assert.equal(used.state.items.water,undefined);assert.ok(Math.abs(used.stamina!-.72)<1e-9);
});
test('science analysis exchanges actual sample for report without changing capacity',()=>{
 const s={...createEarthInventory(),items:{water:1,mineral:2}};
 const result=interactEarthStation(s,station,.7);
 assert.equal(result.state.items.mineral,1);assert.equal(result.state.items.researchNote,1);assert.deepEqual(result.state.discovered,['science']);assert.equal(earthInventoryUsed(result.state),earthInventoryUsed(s));
 const rest=interactEarthStation(result.state,{...station,id:'lodge'},.2);assert.equal(rest.stamina,1);assert.deepEqual(rest.state.discovered,['science','lodge']);
});
test('vertical and horizontal range gates context prompts, and full bag cannot collect',()=>{
 const s=createEarthInventory(),p=EARTH_PICKUPS[0];assert.equal(findEarthInteraction(s,p.x,p.z,[],10,()=>0),null);
 const full={...s,items:{water:12}};assert.equal(findEarthInteraction(full,p.x,p.z,[])?.enabled,false);assert.equal(pickupEarthItem(full,p.id).ok,false);
 assert.equal(findEarthInteraction(s,station.interactX,station.interactZ,[station])?.kind,'station');
});
