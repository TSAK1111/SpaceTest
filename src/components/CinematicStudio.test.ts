import {createElement, createRef} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CinematicStudio, type CinematicStudioProps} from './CinematicStudio';

const base: CinematicStudioProps = {
  bodyId:'earth',bodyName:'Terra',title:'Órbita azul',subtitle:'Planeta rochoso',
  shotIndex:3,shotCount:9, style:'AUTO',grade:'IMAX',pace:'normal',paused:false,visible:true,titleVisible:true,
  onStyle:()=>{},onGrade:()=>{},onPace:()=>{},onPause:()=>{},onNext:()=>{},onExit:()=>{}
};
function render(props:Partial<CinematicStudioProps> = {}) {
  return renderToStaticMarkup(createElement(CinematicStudio,{...base,...props}));
}

test('studio labels actual body, composed shot, chapter and playback controls', () => {
  const html = render({progress:.37});
  assert.match(html,/Terra/);
  assert.match(html,/Órbita azul/);
  assert.match(html,/Capítulo 03 \/ 09/);
  assert.match(html,/aria-valuenow="37"/);
  assert.match(html,/Tomada anterior/);
  assert.match(html,/Próxima tomada/);
  assert.match(html,/Pausar tomada/);
  assert.match(html,/Sair do modo cinematográfico/);
  assert.match(html,/Automático/);
});

test('manual/paused labels are truthful and progression metadata is bounded', () => {
  const html = render({style:'EARTH_MOON',paused:true,shotIndex:999,progress:3});
  assert.match(html,/Manual/);
  assert.match(html,/Retomar tomada/);
  assert.match(html,/Capítulo 09 \/ 09/);
  assert.match(html,/aria-valuenow="100"/);
  const noProgress = render({progress:NaN,progressRef:createRef<HTMLDivElement>()});
  assert.doesNotMatch(noProgress,/aria-valuenow/);
});

test('resolution and FPS are only shown if supplied by the renderer, not manufactured', () => {
  assert.doesNotMatch(render(),/\d{3,}×\d{3,}|\d+ FPS/);
  const html = render({quality:'STUDIO',resolution:'1920×1080',fps:27.5,adaptive:true,onQuality:()=>{}});
  assert.match(html,/1920×1080/);
  assert.match(html,/28 FPS/);
  assert.match(html,/Estúdio/);
  assert.match(html,/Resolução dinâmica/);
  assert.match(html,/Adaptativo/);
  assert.match(html,/Fidelidade/);
});

test('aspect and frame export controls appear only when callbacks are provided', () => {
  assert.doesNotMatch(render(),/Altura de saída|Capturar PNG|Enquadramento/);
  const html = render({aspect:'16:9',onAspect:()=>{},onCapture:()=>{},captureBusy:true,captureStatus:'Preparando imagem'});
  assert.match(html,/Enquadramento/);
  assert.match(html,/1080p/);
  assert.match(html,/1440p/);
  assert.match(html,/2160p/);
  assert.match(html,/limitada pelo hardware/);
  assert.match(html,/Renderizando/);
  assert.match(html,/disabled/);
  assert.match(html,/Preparando imagem/);
});

test('clean state hides main HUD while providing restore when available', () => {
  const html = render({clean:true,onToggleClean:()=>{}});
  assert.match(html,/Mostrar estúdio/);
  assert.match(html,/id="cinematic-director-bar" class="cinema-studio__director" hidden/);
  assert.match(render({visible:false}),/aria-label="Estúdio cinematográfico" hidden/);
});
