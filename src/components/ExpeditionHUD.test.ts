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

test('weather selector is an immediate native seven-mode control and displays actual active weather', () => {
  const html = render({
    weatherMode:'auto', activeWeather:'Chuva', onWeatherModeChange:()=>{},
    viewMode:'FIRST_PERSON', onViewModeChange:()=>{}, touch:true
  });
  assert.match(html, /aria-label="Configuração de clima"/);
  for (const label of ['Céu limpo','Nublado','Chuva','Temporal','Neblina','Neve','Automático']) assert.match(html,new RegExp(label));
  assert.match(html, /value="auto" selected=""/);
  assert.match(html, /title="Clima atual"/);
  assert.match(html, /expedition-hud__weather-now/);
  assert.doesNotMatch(render(), /Configuração de clima|Clima atual/);
});

test('view selector has first, rear and frontal views; external camera removes navigation reticle', () => {
  const html = render({
    weatherMode:'rain', onWeatherModeChange:()=>{}, viewMode:'REAR', onViewModeChange:()=>{}, onPointerLock:()=>{}
  });
  assert.match(html,/aria-label="Câmera da exploração"/);
  assert.match(html,/1ª pessoa/);
  assert.match(html,/Seguir \(traseira\)/);
  assert.match(html,/Frontal/);
  assert.match(html,/value="REAR" selected=""/);
  assert.match(html,/<kbd>V<\/kbd> câmera/);
  assert.match(html,/Capturar mouse/);
  assert.doesNotMatch(html,/expedition-hud__reticle/);
  assert.match(render({viewMode:'FIRST_PERSON',onViewModeChange:()=>{}}),/expedition-hud__reticle/);
});

test('secondary environment toolbar remains reachable without duplicating controls', () => {
  const html = render({
    weatherMode:'fog',onWeatherModeChange:()=>{},viewMode:'FRONT',onViewModeChange:()=>{},
    children:createElement('button',{id:'btn-test-touch'},'Touch')
  });
  assert.match(html, /<details class="expedition-hud__environment" name="expedition-options">/);
  assert.match(html, /Ambiente e controles de toque/);
  assert.equal((html.match(/id="btn-test-touch"/g)??[]).length,1);
  assert.match(html,/value="fog" selected=""/);
  assert.match(html,/value="FRONT" selected=""/);
});

test('independent Earth graphics has real preset, detail and toggle values with device cap explanation', () => {
  const html = render({
    touch:true,
    graphics:{quality:'ULTRA',adaptive:false,vegetation:'medium',weather:'low',shadows:true},
    onGraphicsChange:()=>{},onGraphicsPreset:()=>{}
  });
  assert.match(html, /aria-label="Gráficos da Terra"/);
  assert.match(html, /aria-label="Predefinição gráfica da Terra"/);
  for (const label of ['Baixo','Médio','Alto','Ultra']) assert.match(html,new RegExp(label));
  assert.match(html, /aria-pressed="true">Ultra/);
  assert.match(html, /aria-label="Detalhe da vegetação"/);
  assert.match(html, /value="medium" selected=""/);
  assert.match(html, /aria-label="Detalhe dos efeitos do clima"/);
  assert.match(html, /value="low" selected=""/);
  assert.match(html, /Sombras<\/span><input type="checkbox" checked=""/);
  assert.match(html, /Resolução adaptativa<\/span><input type="checkbox"\//);
  assert.match(html, /qualidade efetiva/);
  assert.doesNotMatch(render(), /Gráficos da Terra/);
});

test('Earth field journal supports actual wetness and inventory without losing controls',()=>{
  const html=render({telemetryRefs:{wetness:createRef<HTMLSpanElement>()},inventory:{
    items:[{id:'water',name:'Água',description:'Garrafa',count:1,actionLabel:'Beber'}],open:false,
    interaction:{label:'Investigar trilha'},onInteract:()=>{}
  },weatherMode:'rain',onWeatherModeChange:()=>{},viewMode:'REAR',onViewModeChange:()=>{}});
  assert.match(html,/Umidade da roupa/);
  assert.match(html,/Abrir inventário/);
  assert.match(html,/Investigar trilha/);
  assert.match(html,/<kbd>I<\/kbd> mochila/);
  assert.match(html,/Configuração de clima/);
  assert.match(html,/Câmera da exploração/);
});

test('scooter driving legend names the real input and preserves contextual dismount',()=>{
  const html=render({riding:true,inventory:{items:[],interaction:{label:'Desmontar lambretinha',enabled:false},onInteract:()=>{}}});
  assert.match(html,/Comandos da lambreta/);
  assert.match(html,/W\/S acelerar\/frear/);
  assert.match(html,/A\/D direção/);
  assert.match(html,/Desmontar lambretinha/);
  assert.doesNotMatch(html,/<kbd>WASD<\/kbd> andar/);
  assert.match(render({riding:true,touch:true}),/Setas: direção · Pedais: acelerar, ré e frear/);
  assert.doesNotMatch(render(),/Comandos da lambreta/);
});
