import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExplorationHUD, type ExplorationHUDProps } from './ExplorationHUD';

function render(props: Partial<ExplorationHUDProps> = {}) {
  return renderToStaticMarkup(createElement(ExplorationHUD, {
    target: 'Saturno', mode: 'ORBITAL', simulationSpeed: 1, quality: 'HIGH', adaptive: true, ...props
  }));
}

test('orbital readout displays the selected target, quality and current time multiplier', () => {
  const html = render({ simulationSpeed: -2.5, quality: 'ULTRA' });
  assert.match(html, /Saturno/);
  assert.match(html, /−2.5×/);
  assert.match(html, /Ultra/);
  assert.match(html, /Resolução adaptativa ativa/);
  assert.match(html, /Arraste para orbitar/);
});

test('time status is truthful when paused or stopped by a zero multiplier', () => {
  assert.match(render({ paused: true, simulationSpeed: 2 }), /Pausa/);
  assert.match(render({ simulationSpeed: 0, adaptive: false }), /Pausa/);
  assert.match(render({ adaptive: false }), /Resolução fixa/);
});

test('surface readout displays the site and controls without adding action buttons', () => {
  const html = render({ variant: 'surface', target: 'Lua', site: 'Mar da Tranquilidade', mode: 'SURFACE' });
  assert.match(html, /Lua · Mar da Tranquilidade/);
  assert.match(html, /WASD/);
  assert.match(html, /Espaço/);
  assert.match(html, /aria-hidden="true"/);
  assert.doesNotMatch(html, /<button/);
  assert.match(render({ variant: 'surface', mode: 'SURFACE', touch: true }), /Joystick/);
});

test('gas and solar modes communicate virtual exploration without solid surfaces', () => {
  const gas = render({ variant: 'surface', mode: 'SURFACE', target: 'Júpiter', explorationMode: 'hover' });
  assert.match(gas, /Sonda virtual · Sem solo sólido/);
  assert.match(gas, /subir/);
  assert.match(gas, /descer/);
  assert.doesNotMatch(gas, /pular/);
  const solar = render({ variant: 'surface', mode: 'SURFACE', target: 'Sol', explorationMode: 'observatory', touch: true });
  assert.match(solar, /Observatório solar virtual/);
  assert.match(solar, /Subir \/ Descer/);
});

test('selected body diameter is explicitly physical and comes from supplied data', () => {
  const html = render({mode:'ORBITAL', bodyDiameter:'116.460 km'});
  assert.match(html, /116\.460 km/);
  assert.match(html, /Diâmetro físico/);
  assert.match(html, /Órbita/);
  assert.doesNotMatch(render({target:'Nebulosa',mode:'FREE'}), /Diâmetro físico|Ø físico/);
  assert.match(render({target:'Lua',mode:'FREE',bodyDiameter:'3.474 km'}), /Voo livre/);
});

test('virtual scene framing is separate from reference size and appears only when supplied', () => {
  const html = render({
    mode:'FREE', bodyDiameter:'12.742 km', scaleTelemetry:'Disco 62° · 1,9 R do centro'
  });
  assert.match(html, /12\.742 km/);
  assert.match(html, /Disco 62° · 1,9 R do centro/);
  assert.match(html, /Medida de enquadramento da cena simulada/);
  assert.doesNotMatch(render({bodyDiameter:'12.742 km'}), /mission-hud__visual-scale/);
  assert.doesNotMatch(render({variant:'surface',bodyDiameter:'12.742 km',scaleTelemetry:'Disco 62°'}), /mission-hud__scale/);
});
