import { useEffect, useRef, useState } from 'react';
import { Apple, Backpack, Droplets, FlaskConical, Hand, Leaf, Map, Package, Wrench, X } from 'lucide-react';

export type ExpeditionItemIcon = 'food'|'water'|'tool'|'material'|'med'|'quest'|'misc';
export interface ExpeditionInventoryItem {
  id: string;
  name: string;
  description: string;
  count: number;
  icon?: ExpeditionItemIcon;
  actionLabel?: string;
  active?: boolean;
}
export interface ExpeditionInventoryState {
  items: readonly ExpeditionInventoryItem[];
  quickbar?: readonly string[];
  selectedId?: string;
  onSelect?: (id:string)=>void;
  onUse?: (id:string)=>void;
  open?: boolean;
  onOpenChange?: (open:boolean)=>void;
  interaction?: {label:string;detail?:string;enabled?:boolean};
  onInteract?: ()=>void;
  objective?: string;
  notice?: string;
  capacity?: number;
  used?: number;
  discovered?: number;
  totalDiscoveries?: number;
}

const ICONS = {food:Apple,water:Droplets,tool:Wrench,material:Leaf,med:FlaskConical,quest:Map,misc:Package};
function ItemIcon({item,size=17}:{item:ExpeditionInventoryItem;size?:number}) {
  const Icon = ICONS[item.icon ?? 'misc'] ?? Package;
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true"/>;
}
export function inventoryContents(items: readonly ExpeditionInventoryItem[]) {
  return items.filter(item => Number.isFinite(item.count) && item.count > 0);
}
export function inventoryQuickbar(items: readonly ExpeditionInventoryItem[], ids?: readonly string[]) {
  const available = inventoryContents(items);
  const ordered = ids ? ids.map(id => available.find(item => item.id===id)).filter((item):item is ExpeditionInventoryItem => !!item) :
    available.filter(item=>!!item.actionLabel);
  return ordered.filter((item,index)=>ordered.findIndex(other=>other.id===item.id)===index).slice(0,4);
}

export function ExpeditionInventory({state,touch}:{state:ExpeditionInventoryState;touch:boolean}) {
  const [localOpen,setLocalOpen] = useState(false);
  const [localSelected,setLocalSelected] = useState<string>();
  const open = state.open ?? localOpen;
  const contents = inventoryContents(state.items);
  const quickbar = inventoryQuickbar(state.items,state.quickbar);
  const selected = contents.find(item=>item.id===(state.selectedId ?? localSelected)) ?? contents[0];
  const closeRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const hadOpen = useRef(false);
  const changeOpen = (next:boolean) => {setLocalOpen(next);state.onOpenChange?.(next);};
  const select = (id:string) => {setLocalSelected(id);state.onSelect?.(id);};
  useEffect(()=>{
    if (open) closeRef.current?.focus();
    else if (hadOpen.current) toggleRef.current?.focus();
    hadOpen.current=open;
  },[open]);
  const interaction = state.interaction;
  const capacityText = Number.isFinite(state.used) && Number.isFinite(state.capacity) && state.capacity!>0
    ? `${state.used}/${state.capacity} unidades` : null;
  const discoveryText = Number.isFinite(state.discovered) && Number.isFinite(state.totalDiscoveries) && state.totalDiscoveries!>0
    ? `${state.discovered}/${state.totalDiscoveries} locais` : null;

  return <>
    {!open && <div className="expedition-inventory__belt" data-touch={touch} aria-label="Barra de itens da expedição">
      <button ref={toggleRef} type="button" className="expedition-inventory__toggle" aria-label="Abrir inventário" aria-expanded={open} aria-haspopup="dialog" onClick={()=>changeOpen(true)}>
        <Backpack size={19} aria-hidden="true"/>{!touch&&<kbd>I</kbd>}
      </button>
      <div className="expedition-inventory__slots" role="group" aria-label="Itens rápidos">
        {Array.from({length:4},(_,index)=>{
          const item=quickbar[index];
          return item?<button key={index} type="button" className="expedition-inventory__slot" aria-label={`Selecionar ${item.name} · ${item.count} · slot ${index+1}`} title={`${index+1} · ${item.name} · ${item.count}`} aria-pressed={item.id===selected?.id} onClick={()=>select(item.id)}>
            <kbd>{index+1}</kbd><ItemIcon item={item} size={19}/><span className="expedition-inventory__slot-count">{item.count}</span>{item.active&&<i aria-label="Ativo"/>}
          </button>:<div className="expedition-inventory__slot expedition-inventory__slot--empty" key={index} aria-label={`Slot ${index+1} vazio`}><kbd>{index+1}</kbd><span aria-hidden="true">·</span></div>;
        })}
      </div>
      {selected && <div className="expedition-inventory__selection">
        <span title={selected.name}>{selected.name}</span>
        {selected.actionLabel&&state.onUse?<button type="button" className="expedition-inventory__quick-use" aria-label={`Usar ${selected.name}: ${selected.actionLabel}`} onClick={()=>state.onUse?.(selected.id)}>{selected.actionLabel}{!touch&&<kbd>Q</kbd>}</button>:<small>Item de campo</small>}
      </div>}
      {capacityText&&<span className="expedition-inventory__capacity" title="Carga da mochila">{capacityText}</span>}
    </div>}
    {state.objective&&<p className="expedition-inventory__objective"><Map size={13} aria-hidden="true"/>{state.objective}</p>}
    {discoveryText&&<p className="expedition-inventory__objective"><span>Descobertas</span><strong>{discoveryText}</strong></p>}
    {(!open && (interaction || state.notice))&&<div className="expedition-inventory__context" data-touch={touch}>
      {state.notice&&<p className="expedition-inventory__notice" role="status">{state.notice}</p>}
      {interaction&&<button type="button" className="expedition-inventory__interact" aria-label={interaction.label} disabled={interaction.enabled===false||!state.onInteract} onClick={state.onInteract}>
        <kbd>E</kbd><Hand size={16} aria-hidden="true"/><span><strong>{interaction.label}</strong>{interaction.detail&&<small>{interaction.detail}</small>}</span>
      </button>}
    </div>}
    {open&&<div className="expedition-inventory__backdrop" onPointerDown={event=>event.stopPropagation()} onClick={event=>{if(event.target===event.currentTarget) changeOpen(false);}}>
      <div className="expedition-inventory__dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Inventário da expedição" onKeyDown={event=>{
        if(event.key==='Escape') {event.preventDefault();event.stopPropagation();changeOpen(false);}
        if(event.key==='Tab') {
          const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),[tabindex="0"]')??[])];
          const first=focusable[0], last=focusable[focusable.length-1];
          if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
          else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
        }
      }}>
        <header className="expedition-inventory__header">
          <Backpack size={24} strokeWidth={1.45} aria-hidden="true"/>
          <div><span>REGISTRO DE CAMPO / EQUIPAMENTOS</span><h2>Mochila da expedição</h2></div>
          <button type="button" ref={closeRef} onClick={()=>changeOpen(false)} aria-label="Fechar inventário"><X size={20} aria-hidden="true"/></button>
        </header>
        <div className="expedition-inventory__summary"><span>{contents.length} tipos de item</span>{capacityText&&<span>Carga {capacityText}</span>}{discoveryText&&<span>Descobertas {discoveryText}</span>}</div>
        <div className="expedition-inventory__body">
          {contents.length>0?<div className="expedition-inventory__items" role="group" aria-label="Itens na mochila">
            {contents.map(item=><button type="button" key={item.id} aria-pressed={item.id===selected?.id} onClick={()=>select(item.id)}><ItemIcon item={item} size={19}/><span>{item.name}{item.active&&<small>Ativo</small>}</span><b>{item.count}×</b></button>)}
          </div>:<p className="expedition-inventory__empty">A mochila está vazia. Explore os arredores e recolha recursos.</p>}
          {selected&&<article className="expedition-inventory__detail" aria-label="Item selecionado">
            <div className="expedition-inventory__detail-icon"><ItemIcon item={selected} size={30}/></div>
            <h3>{selected.name}</h3><small>{selected.count} {selected.count===1?'disponível':'disponíveis'}{selected.active?' · Ativo':''}</small>
            <p>{selected.description}</p>
            {selected.actionLabel&&state.onUse?<button type="button" className="expedition-inventory__use" onClick={()=>state.onUse?.(selected.id)}>{selected.actionLabel}</button>:<span className="expedition-inventory__archive">Item de campo</span>}
          </article>}
        </div>
        {state.notice&&<p className="expedition-inventory__dialog-notice" role="status">{state.notice}</p>}
        <footer>Equipamento e recursos recolhidos durante a exploração.</footer>
      </div>
    </div>}
  </>;
}
