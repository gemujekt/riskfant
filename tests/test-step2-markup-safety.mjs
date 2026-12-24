#!/usr/bin/env node
// The row of a threat is built as HTML text. Names, texts and the number of a threat come from
// project files and imported catalogues, so none of them may open a tag or leave an attribute,
// whatever checks ran before the renderer.
import assert from 'node:assert/strict';
import { renderThreatRowHTML } from '../src/steps/step2-renderer.js';
import { getCatalog } from '../src/data/threats/index.js';

const PAYLOAD = '1"><img src=x onerror="alert(1)">';
const own = (number, text = 'Own threat') => ({
  id: 'C-101',
  number,
  custom: true,
  name: text,
  desc: text,
  phase: text,
  phaseLabel: text,
  mit: [text],
});
const hasInjectedMarkup = (html) => /<img|"\s*onerror/i.test(html);

// A number stays as it is, in every place that carries it.
const row = renderThreatRowHTML(own(101));
assert.match(row, /^<div class="threat-row custom-threat" id="tr101"/);
assert.match(row, /<span class="threat-id">#101<\/span>/);
assert.match(row, /id="rec-mit-101"/);
assert.equal(renderThreatRowHTML(own('101')), row, 'a number stored as text gives the same row');

for (const threat of getCatalog().threats) {
  const html = renderThreatRowHTML(threat);
  assert.ok(html.startsWith(`<div class="threat-row base-threat" id="tr${threat.number}"`), threat.id);
  assert.ok(html.includes(`data-id="${threat.number}"`), threat.id);
}

// Anything else than a number never reaches the markup.
for (const number of [PAYLOAD, { toString: () => PAYLOAD }, [PAYLOAD], undefined, null, NaN]) {
  const html = renderThreatRowHTML(own(number));
  assert.ok(!hasInjectedMarkup(html), `number ${String(number)} opens a tag`);
  assert.match(html, /^<div class="threat-row custom-threat" id="tr"/, `number ${String(number)}`);
}
assert.ok(!hasInjectedMarkup(renderThreatRowHTML(own(101, PAYLOAD))), 'texts are escaped');

console.log('Markup of the threat rows: ok');
