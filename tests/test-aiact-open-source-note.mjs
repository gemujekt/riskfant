#!/usr/bin/env node
/**
 * Art. 2(12): the open-source exclusion does not cover high-risk systems or systems under Art. 5 or
 * Art. 50. The status note states what the finished classification established, never a general
 * "applies" next to a result it does not apply to.
 *
 * Usage: node tests/test-aiact-open-source-note.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createClassificationState, finalizeClassification } from '../src/services/flowchart-engine.js';
import { rc } from '../src/data/eu-ai-act/questions.js';
import { STATUS_NOTE_KEYS } from '../src/data/eu-ai-act/status-note-keys.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

function notes(facts) {
  const state = { ...createClassificationState(), ...facts };
  rc.R2.getNext(['openSource'], state);
  return finalizeClassification(state);
}
const openSource = (state) => state.statusNotes.filter((note) => /open-source/i.test(note));

for (const [name, facts, reason] of [
  ['high-risk system', { highRisk: true, highRiskBasis: ['Annex III'] }, /high-risk/],
  ['prohibited practice', { prohibited: true }, /Art\. 5\b/],
  ['transparency duty', { transparencyFunctions: ['interactNaturalPersons'] }, /Art\. 50/],
]) {
  test(`${name}: the exclusion does not apply, with the reason`, () => {
    const found = openSource(notes(facts));
    assert.equal(found.length, 1);
    assert.match(found[0], /does not apply/);
    assert.match(found[0], reason);
    const key = STATUS_NOTE_KEYS[found[0]];
    assert.ok(key, 'note has a translation key');
    assert.equal(en[key], found[0]);
    assert.match(de[key], /greift nicht/);
  });
}

test('no other trigger: the exclusion applies and ends the check', () => {
  const state = notes({});
  assert.equal(state.aiActRiskClass, 'excluded');
  assert.equal(openSource(state).length, 1);
  assert.match(openSource(state)[0], /exclusion applies/);
});
