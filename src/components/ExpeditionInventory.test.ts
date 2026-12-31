import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ExpeditionInventory,inventoryContents,inventoryQuickbar,type ExpeditionInventoryState} from './ExpeditionInventory';

const items = [
  {id:'water',name:'Água',count:2,description:'Garrafa de água potável.',icon:'water' as const,actionLabel:'Beber'},
  {id:'lantern',name:'Lanterna',count:1,description:'Ilumina a trilha.',icon:'tool' as const,actionLabel:'Apagar',active:true},
  {id:'sample',name:'Amostra',count:1,description:'Material coletado.',icon:'material' as const},
  {id:'gone',name:'Esgotado',count:0,description:''},
];
const render=(props:Partial<ExpeditionInventoryState>={},touch=false)=>renderToStaticMarkup(createElement(ExpeditionInventory,{state:{items,...props},touch}));

test('quickbar only includes owned usable items and removes duplicate explicit ids',()=>{
  assert.deepEqual(inventoryContents(items).map(i=>i.id),['water','lantern','sample']);
  assert.deepEqual(inventoryQuickbar(items).map(i=>i.id),['water','lantern']);
  assert.deepEqual(inventoryQuickbar(items,['sample','gone','sample','water']).map(i=>i.id),['sample','water']);
});
test('closed belt, touch context interaction and actual discovery metrics remain accessible',()=>{
  const html=render({used:4,capacity:20,discovered:2,totalDiscoveries:5,interaction:{label:'Recolher galho',detail:'Perto da trilha'},onInteract:()=>{},notice:'Água recolhida'},true);
  assert.match(html,/aria-label="Abrir inventário"/);
  assert.match(html,/aria-label="Recolher galho"/);
  assert.match(html,/4\/20 unidades/);
  assert.match(html,/2\/5 locais/);
  assert.match(html,/Água recolhida/);
  assert.doesNotMatch(html,/role="dialog"|<kbd>I<\/kbd>|Esgotado/);
});
test('opened inventory uses selected item count, explicit use and dialog close',()=>{
  const html=render({open:true,selectedId:'lantern',onUse:()=>{},capacity:20,used:4});
  assert.match(html,/role="dialog" aria-modal="true"/);
  assert.match(html,/Fechar inventário/);
  assert.match(html,/Ilumina a trilha/);
  assert.match(html,/>Apagar<\/button>/);
  assert.match(html,/1 disponível · Ativo/);
  assert.doesNotMatch(html,/Esgotado/);
});
test('empty inventory is honest and non-action samples do not display a use button',()=>{
  assert.match(render({open:true,items:[]}),/mochila está vazia/);
  assert.doesNotMatch(render({open:true,selectedId:'sample',onUse:()=>{}}),/expedition-inventory__use/);
});

test('bottom hotbar has four numbered slots, selected item and explicit use without opening the bag',()=>{
  const html=render({selectedId:'lantern',onSelect:()=>{},onUse:()=>{}});
  assert.match(html,/Barra de itens da expedição/);
  assert.match(html,/Selecionar Lanterna/);
  assert.match(html,/Slot 3 vazio/);
  assert.match(html,/Slot 4 vazio/);
  assert.match(html,/Usar Lanterna: Apagar/);
  assert.match(html,/<kbd>Q<\/kbd>/);
  assert.doesNotMatch(html,/role="dialog"/);
});
