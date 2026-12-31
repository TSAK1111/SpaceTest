import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CosmicEventHUD, COSMIC_EVENT_PHASES, normalizeCosmicEventProgress, type CosmicEventHUDProps } from './CosmicEventHUD';

function render(props: Partial<CosmicEventHUDProps> = {}) {
  return renderToStaticMarkup(createElement(CosmicEventHUD, {
    phase: 0, progress: 0, onExit: () => {}, ...props
  }));
}

test('the default chapter sequence matches the eight cinematic phases', () => {
  assert.equal(COSMIC_EVENT_PHASES.length, 8);
  const html = render({ phase: 4, progress: .55, detail: 'Ejeção de matéria' });
  assert.match(html, /A memória das estrelas/);
  assert.match(html, /CAPÍTULO/);
  assert.match(html, /aria-current="step"/);
  assert.match(html, /aria-valuenow="55"/);
  assert.match(html, /Ejeção de matéria/);
  assert.match(html, /Ficção científica · Não representa a evolução real do Universo/);
});

test('skip is opt-in while active, exit is always present; completed sequence supports replay', () => {
  const active = render({ onSkip: () => {} });
  assert.match(active, /Pular introdução/);
  assert.match(active, /Encerrar sequência/);
  assert.doesNotMatch(render({ phase: 3 }), /Pular introdução/);
  const finished = render({ phase: 7, finished: true, onSkip: () => {}, onReplay: () => {} });
  assert.match(finished, /Repetir sequência/);
  assert.match(finished, /Voltar à exploração/);
  assert.match(finished, /aria-valuenow="100"/);
  assert.doesNotMatch(finished, /Pular introdução/);
});

test('malformed progress and phase inputs remain finite and bounded', () => {
  assert.equal(normalizeCosmicEventProgress(-.8, 2, 8), 0);
  assert.equal(normalizeCosmicEventProgress(1.5, 2, 8), 1);
  assert.equal(normalizeCosmicEventProgress(Number.NaN, 4, 8), .5);
  assert.equal(normalizeCosmicEventProgress(undefined, 100, 8), .875);
  assert.equal(normalizeCosmicEventProgress(undefined, Number.NaN, 8, true), 1);
  assert.match(render({ phase: Number.NaN, progress: Number.NaN, phases: [] }), /O último horizonte/);
});
