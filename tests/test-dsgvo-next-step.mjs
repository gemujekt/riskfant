#!/usr/bin/env node
/**
 * The next step the GDPR Check offers: it leads to the first missing answer while the DPIA review
 * is open for it, and out of scope to nothing but the scope itself.
 *
 * Usage: node tests/test-dsgvo-next-step.mjs
 */
import assert from 'node:assert/strict';
import { installInterfaceLoader } from './helpers/interface-dom.mjs';
import test from 'node:test';

import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { gdprAnswersFingerprint } from '../src/core/gdpr-completion.js';
import { COMPLETE, without } from './helpers/gdpr-answers.mjs';

// The interface modules import style sheets and JSON as the bundler reads them, and listen on the
// page when they load. Nothing is rendered here.
installInterfaceLoader();
globalThis.document = Object.assign(new EventTarget(), {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
});
globalThis.window = new EventTarget();
const { register } = await import('../src/ui-v2/modules/dsgvo/index.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { setLanguage } = await import('../src/ui-v2/lib/rkf.js');
setLanguage('de');
register();
const tile = registry.tiles.find((entry) => entry.module === 'dsgvo');

function nextStep(answers, slice = {}) {
  const sectionAnswers = gdprSectionAnswersFromFlatAnswers(answers);
  store.replaceDoc({ ...emptyDoc(), gdpr: { sectionAnswers, answers, comments: {}, ...slice } });
  return tile.next({});
}

test('open facts: the next step names their number and leads to the first one', () => {
  const step = nextStep(without(COMPLETE, /^(daten-3|dsfa-[789])$/));
  assert.equal(step.route, 'dsgvo/bewertung?q=daten-3');
  assert.match(step.text, /fehlen 4 Angaben/);
  const one = nextStep(without(COMPLETE, /^dsfa-9$/));
  assert.equal(one.route, 'dsgvo/bewertung?q=dsfa-9');
  assert.match(one.text, /fehlt 1 Angabe/);
});

test('a list that is checked outside the application does not hide the open facts', () => {
  for (const extra of [{ 'scope-sector-type': 'public' }, { 'scope-jurisdiction-country': 'other' }])
    assert.equal(
      nextStep({ ...without(COMPLETE, /^daten-4$/), ...extra }).route,
      'dsgvo/bewertung?q=daten-4',
    );
});

test('the competent authority is settled first, an open must-list comes last', () => {
  assert.equal(nextStep({ 'scope-1': 'yes' }).route, 'dsgvo/bewertung?q=scope-sector-type');
  assert.match(nextStep(without(COMPLETE, /^dsfa-muss-1[67]$/)).text, /2 Positionen der Muss-Liste/);
});

test('out of scope: the assessment is completed in the report, which is then done', () => {
  const answers = { ...COMPLETE, 'scope-1': 'no' };
  assert.equal(nextStep(answers).route, 'dsgvo/bericht');
  assert.equal(nextStep(answers).priority, 5);
  const completed = {
    finalizedAt: '2026-12-20T10:00:00.000Z',
    totalScore: 100,
    finalizedFingerprint: gdprAnswersFingerprint(answers),
  };
  assert.equal(nextStep(answers, completed).route, 'dsgvo/bericht');
  assert.equal(nextStep(answers, completed).priority, 9);
});
