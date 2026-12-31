import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhenomenaNavigator, PHENOMENON_NAMES } from './PhenomenaNavigator';

test('atlas provides all three interactive landmarks and an explicit visibility toggle', () => {
  const markup = renderToStaticMarkup(createElement(PhenomenaNavigator, {visible:true, starsVisible:true, selected:'binary', onToggle(){}, onLocate(){}}));
  for (const id of ['binary','accretion','remnant']) assert.match(markup,new RegExp(`id="phenomenon-${id}"`));
  assert.match(markup,/aria-pressed="true"/);
  assert.match(markup,/Sistema binário/);
  assert.equal(Object.keys(PHENOMENON_NAMES).length,3);
});

test('hidden sky discloses that navigation will restore visibility', () => {
  const markup = renderToStaticMarkup(createElement(PhenomenaNavigator, {visible:false, starsVisible:false, onToggle(){}, onLocate(){}}));
  assert.match(markup,/reativa o céu/);
  assert.match(markup,/aria-pressed="false"/);
});
