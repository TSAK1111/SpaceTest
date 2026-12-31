/** A bounded, local-only expedition backpack. All pickups and station actions
 * are deterministic; persistence is independent from the visual graphics. */
import { EARTH_SPAWN_X, EARTH_SPAWN_Z, EARTH_WAYPOINTS } from './earthTerrain';

export const EARTH_ITEMS = {
  water:{name:'Água',description:'Garrafa de água. Recupera 32% do fôlego.',kind:'water',actionLabel:'Beber',recovery:.32},
  berries:{name:'Frutos silvestres',description:'Porção de frutos. Recupera 18% do fôlego.',kind:'food',actionLabel:'Comer',recovery:.18},
  ration:{name:'Ração de campo',description:'Suprimento energético. Recupera 48% do fôlego.',kind:'food',actionLabel:'Comer',recovery:.48},
  lantern:{name:'Lanterna',description:'Ilumina de verdade o chão e objetos próximos, sobretudo à noite.',kind:'tool',actionLabel:'Ligar',recovery:0},
  mineral:{name:'Amostra mineral',description:'Leve à estação científica para análise.',kind:'sample',actionLabel:undefined,recovery:0},
  researchNote:{name:'Relatório de campo',description:'Registro de amostra analisada na estação científica.',kind:'sample',actionLabel:undefined,recovery:0},
} as const;
export type EarthItemId=keyof typeof EARTH_ITEMS;
export type EarthItemKind=typeof EARTH_ITEMS[EarthItemId]['kind'];
export interface EarthPickup{id:string;item:EarthItemId;x:number;z:number;count:number;}
export interface EarthStation {id:string;label:string;x:number;z:number;interactX:number;interactZ:number;kind?:string;}
const waypoint=(id:string,dx:number,dz:number):{x:number;z:number}=>{
  const p=EARTH_WAYPOINTS.find(w=>w.id===id);
  return p?{x:p.x+dx,z:p.z+dz}:{x:EARTH_SPAWN_X+dx,z:EARTH_SPAWN_Z+dz};
};
export const EARTH_PICKUPS:readonly EarthPickup[]=Object.freeze([
  {id:'camp-lantern',item:'lantern',x:EARTH_SPAWN_X+1.4,z:EARTH_SPAWN_Z-.9,count:1},
  {id:'camp-water',item:'water',x:EARTH_SPAWN_X-3.5,z:EARTH_SPAWN_Z-.8,count:1},
  {id:'camp-ration',item:'ration',x:EARTH_SPAWN_X+3.1,z:EARTH_SPAWN_Z+2.2,count:1},
  {id:'vista-mineral',item:'mineral',...waypoint('vista',-1.0,2.7),count:1},
  {id:'vista-berries',item:'berries',...waypoint('vista',2.4,-2.8),count:2},
  {id:'ridge-water',item:'water',...waypoint('observatory',-2.5,1.2),count:1},
  {id:'ridge-mineral',item:'mineral',...waypoint('observatory',2.8,1.4),count:1},
  {id:'ranger-ration',item:'ration',...waypoint('ranger',-2.7,1.4),count:2},
  {id:'ranger-berries',item:'berries',...waypoint('ranger',3.0,1.0),count:2},
  {id:'highland-mineral',item:'mineral',...waypoint('highland',2.2,1.4),count:1},
  {id:'river-water',item:'water',...waypoint('river',-2.4,1.0),count:2},
  {id:'lake-berries',item:'berries',...waypoint('lake',-2.3,1.2),count:2},
  {id:'science-ration',item:'ration',...waypoint('station',-3.1,1.8),count:1},
]);
export const EARTH_INVENTORY_CAPACITY=12;
const KEY='spacetest.earth.inventory.v1';
const STATION_IDS=['camp','lodge','science','ridge'];
export interface EarthInventoryState{
  items:Partial<Record<EarthItemId,number>>;
  collected:string[];
  discovered:string[];
  lanternOn:boolean;
}
export const isEarthItemId=(v:unknown):v is EarthItemId=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(EARTH_ITEMS,v);
export const createEarthInventory=():EarthInventoryState=>({items:{water:1,ration:1},collected:[],discovered:[],lanternOn:false});
export const earthInventoryUsed=(s:EarthInventoryState)=>Object.values(s.items).reduce((sum,n)=>sum+(n??0),0);
export function parseEarthInventory(raw:string|null):EarthInventoryState{
  try{
    const value=JSON.parse(raw??'null');
    if(!value||typeof value!=='object'||!value.items||typeof value.items!=='object')return createEarthInventory();
    const items:EarthInventoryState['items']={};let remaining=EARTH_INVENTORY_CAPACITY;
    for(const [id,qty] of Object.entries(value.items)){
      if(!isEarthItemId(id)||typeof qty!=='number'||!Number.isFinite(qty)||qty<=0)continue;
      const count=Math.min(remaining,id==='lantern'?1:EARTH_INVENTORY_CAPACITY,Math.floor(qty));
      if(count>0){items[id]=count;remaining-=count;}
    }
    const validPickup=new Set(EARTH_PICKUPS.map(p=>p.id));
    const collected=Array.isArray(value.collected)?Array.from(new Set<string>(value.collected.filter((v:unknown):v is string=>typeof v==='string'&&validPickup.has(v)))):[];
    const discovered=Array.isArray(value.discovered)?Array.from(new Set<string>(value.discovered.filter((v:unknown):v is string=>typeof v==='string'&&STATION_IDS.includes(v)))):[];
    return {items,collected,discovered,lanternOn:Boolean(value.lanternOn&&items.lantern)};
  }catch{return createEarthInventory();}
}
export function readEarthInventory():EarthInventoryState{
  try{return parseEarthInventory(window.localStorage.getItem(KEY));}catch{return createEarthInventory();}
}
export function saveEarthInventory(s:EarthInventoryState):void{
  try{window.localStorage.setItem(KEY,JSON.stringify(s));}catch{/* session remains playable */}
}
export interface EarthActionResult{
  state:EarthInventoryState;ok:boolean;notice:string;stamina?:number;kind?:EarthItemKind|'rest';
}
const denied=(state:EarthInventoryState,notice:string):EarthActionResult=>({state,ok:false,notice});
export function pickupEarthItem(state:EarthInventoryState,id:string):EarthActionResult{
  const pickup=EARTH_PICKUPS.find(p=>p.id===id);
  if(!pickup||state.collected.includes(id))return denied(state,'Suprimento já recolhido.');
  if(pickup.item==='lantern'&&state.items.lantern)return denied(state,'Você já possui uma lanterna.');
  if(earthInventoryUsed(state)+pickup.count>EARTH_INVENTORY_CAPACITY)return denied(state,'Mochila cheia. Use um suprimento para liberar espaço.');
  return {state:{...state,items:{...state.items,[pickup.item]:(state.items[pickup.item]??0)+pickup.count},collected:[...state.collected,id]},
    ok:true,notice:`Recolhido: ${EARTH_ITEMS[pickup.item].name} ×${pickup.count}`,kind:EARTH_ITEMS[pickup.item].kind};
}
export function useEarthItem(state:EarthInventoryState,id:EarthItemId,stamina:number):EarthActionResult{
  if(!(state.items[id]??0))return denied(state,'Item indisponível.');
  const def=EARTH_ITEMS[id];
  if(id==='lantern'){
    const lanternOn=!state.lanternOn;
    return {state:{...state,lanternOn},ok:true,notice:lanternOn?'Lanterna ligada.':'Lanterna desligada.',kind:'tool'};
  }
  if(def.recovery<=0)return denied(state,'Este registro é utilizado na estação científica.');
  const value=Math.max(0,Math.min(1,Number.isFinite(stamina)?stamina:1));
  if(value>=.985)return denied(state,'Fôlego cheio. Guarde o suprimento para depois.');
  const items={...state.items},count=(items[id]??0)-1;
  if(count>0)items[id]=count;else delete items[id];
  const recovered=Math.min(1,value+def.recovery);
  return {ok:true,state:{...state,items},notice:`${def.name} consumido · +${Math.round((recovered-value)*100)}% fôlego`,stamina:recovered,kind:def.kind};
}
export function interactEarthStation(state:EarthInventoryState,station:EarthStation,stamina:number):EarthActionResult{
  const found=state.discovered.includes(station.id);
  const discovered=found?state.discovered:[...state.discovered,station.id];
  const prefix=found?'':`Local registrado: ${station.label}. `;
  if(station.id==='science'){
    if(state.items.mineral){
      const items={...state.items};
      const count=(items.mineral??0)-1;
      if(count>0)items.mineral=count;else delete items.mineral;
      items.researchNote=(items.researchNote??0)+1;
      return {ok:true,state:{...state,items,discovered},notice:prefix+'Amostra analisada · relatório guardado.',kind:'sample'};
    }
    return {ok:true,state:found?state:{...state,discovered},notice:prefix+'Traga uma amostra mineral para análise.',kind:'sample'};
  }
  if(station.id==='ridge')return {ok:true,state:found?state:{...state,discovered},notice:prefix+'Mirante científico: observe a serra e o vale.',kind:'sample'};
  const value=Math.max(0,Math.min(1,Number.isFinite(stamina)?stamina:1));
  return {ok:true,state:found?state:{...state,discovered},notice:prefix+(value<.99?'Descanso · fôlego restaurado.':'Ponto de apoio · fôlego cheio.'),stamina:1,kind:'rest'};
}
export type EarthInteraction =
  {kind:'pickup';id:string;label:string;detail:string;enabled:boolean;distance:number}
  |{kind:'station';id:string;label:string;detail:string;enabled:true;distance:number};
export function findEarthInteraction(state:EarthInventoryState,x:number,z:number,stations:readonly EarthStation[],
  y?:number,groundAt?:(x:number,z:number)=>number):EarthInteraction|null{
  let best:EarthInteraction|null=null;
  const close=(px:number,pz:number,limit:number)=>{
    const d=Math.hypot(x-px,z-pz);
    if(d>limit||y!==undefined&&groundAt&&Math.abs(y-groundAt(px,pz))>2.2)return Infinity;
    return d;
  };
  for(const p of EARTH_PICKUPS){
    if(state.collected.includes(p.id)||p.item==='lantern'&&state.items.lantern)continue;
    const distance=close(p.x,p.z,2.65);
    if(!Number.isFinite(distance)||best&&distance>=best.distance)continue;
    const enabled=earthInventoryUsed(state)+p.count<=EARTH_INVENTORY_CAPACITY;
    best={kind:'pickup',id:p.id,label:`Recolher ${EARTH_ITEMS[p.item].name}`,detail:enabled?`Suprimento · ×${p.count}`:'Mochila cheia',enabled,distance};
  }
  for(const station of stations){
    const distance=close(station.interactX,station.interactZ,3.1);
    if(!Number.isFinite(distance)||best&&distance>=best.distance)continue;
    const found=state.discovered.includes(station.id);
    const action=station.id==='science'?'Analisar amostra':station.id==='ridge'?'Registrar mirante':'Descansar';
    best={kind:'station',id:station.id,label:action,detail:`${station.label}${found?' · visitado':''}`,enabled:true,distance};
  }
  return best;
}
