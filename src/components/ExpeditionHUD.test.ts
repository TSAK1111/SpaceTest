import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ExpeditionHUD, type ExpeditionHUDProps } from './ExpeditionHUD';

function render(props: Partial<ExpeditionHUDProps> = {}) {
  return renderToStaticMarkup(createElement(ExpeditionHUD, {
    location: 'Terra · Base', biome: 'Floresta temperada', touch: false,
    quality: 'HIGH', adaptive: true, sensitivity: 1, motion: .6,
    onExit: () => {}, onMotionChange: () => {}, onSensitivityChange: () => {}, ...props
  }));
}

test('expedition has location, biome and actual preferences; telemetry values are not invented', () => {
  const html = render();
  assert.match(html, /Terra · Base/);
  assert.match(html, /Floresta temperada/);
  assert.match(html, /Alta/);
  assert.match(html, /AUTO/);
  assert.match(html, /Sensibilidade/);
  assert.match(html, /60%/);
  assert.match(html, /type="range"/);
  assert.doesNotMatch(html, /Alt.*\+0\.0 m|Base 33m|N 000°/);
});

test('route shows visited count, no invented distance, and an actual next action; completed routes hide next', () => {
  const waypoint = {name: 'Mirante', description: 'Ponto de observação', count: 2, total: 4};
  const html = render({waypoint, onNextWaypoint: () => {}});
  assert.match(html, /Mirante/);
  assert.match(html, /Visitados 2\/4/);
  assert.match(html, /Selecionar próximo marco/);
  assert.doesNotMatch(html, /\d+ m<\/span>/);
  const done = render({waypoint: {...waypoint, name: 'Rota concluída', count: 4}, onNextWaypoint: () => {}});
  assert.match(done, /Expedição concluída/);
  assert.doesNotMatch(done, /Selecionar próximo marco/);
});

test('keyboard and touch hints use their corresponding controls', () => {
  assert.match(render({onPointerLock: () => {}, pointerLocked: true}), /aria-pressed="true"/);
  assert.match(render(), /WASD/);
  assert.match(render(), /Espaço/);
  const touch = render({touch: true, onPointerLock: () => {}});
  assert.match(touch, /Joystick/);
  assert.doesNotMatch(touch, /WASD|Visão FPS/);
});

test('ref-backed telemetry renders honest empty spans and optional controls appear only when provided', () => {
  const refs = {compass: createRef<HTMLSpanElement>(), stats: createRef<HTMLSpanElement>(), stamina: createRef<HTMLSpanElement>()};
  const html = render({telemetryRefs: refs, onPhoto: () => {}, onToggleClean: () => {}, children: createElement('button', {}, 'Dia')});
  assert.match(html, /Direção atual/);
  assert.match(html, /expedition-hud__telemetry-value"><\/span>/);
  assert.match(html, /Fôlego/);
  assert.match(html, /Modo foto/);
  assert.match(html, /Ocultar interface/);
  assert.match(html, />Dia<\/button>/);
  assert.doesNotMatch(render(), /Modo foto|Ocultar interface/);
});

test('field journal keeps secondary readouts accessible but initially collapsed', () => {
  const html = render({
    waypoint:{name:'Cume alpino',description:'Observe a paisagem do cume.',count:3,total:4},
    telemetryRefs:{stats:createRef<HTMLSpanElement>(),phase:createRef<HTMLSpanElement>(),stamina:createRef<HTMLSpanElement>()}
  });
  assert.match(html, /Cume alpino/);
  assert.match(html, /<details class="expedition-hud__field-details"><summary>/);
  assert.match(html, /Dados de campo/);
  assert.match(html, /Observe a paisagem do cume/);
  assert.match(html, /Altura local, velocidade e percurso/);
  assert.match(html, /Estado da caminhada/);
  assert.match(html, /<svg class="expedition-hud__field-mark"/);
});
