import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SurfaceTouchControls } from './SurfaceTouchControls';

const noop = () => {};
const render = (riding=false,hover=false) => renderToStaticMarkup(createElement(SurfaceTouchControls, {
  visible:true,onMoveChange:noop,onJump:noop,sprintActive:false,onToggleSprint:noop,onZoomStep:noop,onToggleCrouch:noop,riding,hover,onBrakeChange:noop,
}));
test('scooter mobile controls retain analog steering and optical zoom, replace jump with brake, hide gait buttons',()=>{
  const html=render(true);
  assert.match(html,/Acelerador e direção da lambreta/);
  assert.match(html,/Frear lambreta/);
  assert.match(html,/Afastar zoom/);
  assert.doesNotMatch(html,/touch-sprint|Agachar|Pular/);
});
test('walking and hover keep original mobile actions',()=>{
  assert.match(render(),/Controle direcional para andar/);
  assert.match(render(),/Agachar/);
  assert.match(render(),/Pular/);
  assert.match(render(true),/Frear lambreta/);
  assert.match(render(false,true),/Descer sonda/);
  assert.match(render(false,true),/Subir/);
});

test('dedicated scooter mode has five independent controls and no joystick',()=>{
 const html=renderToStaticMarkup(createElement(SurfaceTouchControls,{
   visible:true,onMoveChange:noop,onJump:noop,sprintActive:false,onToggleSprint:noop,onZoomStep:noop,riding:true,onVehicleControl:noop
 }));
 for(const control of ['left','right','throttle','reverse','brake']) assert.match(html,new RegExp(`data-vehicle-control="${control}"`));
 assert.doesNotMatch(html,/touch-joystick|touch-jump|touch-sprint/);
 assert.match(html,/aria-label="Pedais"/);
});
