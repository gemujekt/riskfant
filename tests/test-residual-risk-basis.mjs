#!/usr/bin/env node
// The residual risk is the remaining risk with the measures actually implemented. A reduction that rests
// on planned measures only gets its own note; the ratings themselves never change.
import assert from 'node:assert/strict';
import {
  assessReductionEvidence,
  countReductionOnlyPlanned,
  countReductionWithoutMeasure,
  detectNettoPlausibilityFindings,
} from '../src/measures/netto-plausibility.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { store } from '../src/ui-v2/lib/store.js';
import { evalThreat, threatByKey } from '../src/ui-v2/modules/risiko/model.js';

const entry = (extra = {}) => ({
  threatId: 7,
  inherentStatus: 'assessed',
  residualStatus: 'assessed',
  inherentScore: 9,
  residualScore: 5,
  plannedItems: [],
  ...extra,
});
const measure = (status) => ({ id: 'M', status, links: [{ type: 'threat', threatId: 7 }] });
const types = (e, ms) => detectNettoPlausibilityFindings([e], ms).map((f) => f.type);

assert.deepEqual(types(entry(), []), ['netto_reduced_without_measure']);
for (const status of ['open', 'planned', 'in_progress'])
  assert.deepEqual(types(entry(), [measure(status)]), ['netto_reduced_only_planned'], status);
for (const status of ['implemented', 'verified'])
  assert.deepEqual(types(entry(), [measure(status)]), [], status);
for (const status of ['rejected', 'deferred', 'risk_accepted'])
  assert.deepEqual(types(entry(), [measure(status)]), ['netto_reduced_without_measure'], status);
assert.deepEqual(types(entry({ plannedItems: [{ text: 'x', status: 'open' }] }), []), [
  'netto_reduced_only_planned',
]);
assert.deepEqual(types(entry(), [measure('planned'), measure('implemented')]), []);
assert.deepEqual(types(entry({ residualScore: 9 }), [measure('planned')]), []);

const input = entry();
const before = JSON.stringify(input);
const findings = detectNettoPlausibilityFindings([input], [measure('planned')]);
assert.equal(JSON.stringify(input), before, 'no rating is changed');
assert.equal(countReductionOnlyPlanned(findings), 1);
assert.equal(countReductionWithoutMeasure(findings), 0);
assert.equal(assessReductionEvidence(input, [measure('planned')]).plannedOnly, true);

// The threat list (filter "Measures") shows the basis of the same rule.
const basis = (plannedItems, status) => {
  store.set('assessments', { 7: { relevant: true, plannedItems } });
  store.set('measures.items', status ? [measure(status)] : []);
  return evalThreat(threatByKey(7)).basis;
};
assert.equal(basis([], null), 'none');
for (const status of ['rejected', 'deferred', 'risk_accepted'])
  assert.equal(basis([], status), 'none', status);
for (const status of ['open', 'planned', 'in_progress'])
  assert.equal(basis([], status), 'planned', status);
for (const status of ['implemented', 'verified'])
  assert.equal(basis([], status), 'implemented', status);
assert.equal(basis([{ source: 'custom', text: 'x', status: 'done' }], null), 'implemented');
assert.equal(basis([{ source: 'custom', text: 'x', status: 'blocked' }], null), 'none');

// One definition in every text that explains the term.
const DEFINITION = {
  de: /mit den tatsächlich umgesetzten Maßnahmen/,
  en: /with the measures actually implemented/,
};
const OTHER = /erwartete verbleibende|Als Beleg gelten geplante|expected risk level remaining|count as evidence/;
for (const [lang, dict] of [
  ['de', { ...de, ...UI_V2_MESSAGES.de }],
  ['en', { ...en, ...UI_V2_MESSAGES.en }],
]) {
  assert.match(dict['risk.riskAfterMitigations'], DEFINITION[lang]);
  for (const [key, value] of Object.entries(dict)) assert.doesNotMatch(String(value), OTHER, key);
}
console.log('Residual risk: one definition, planned measures count once implemented.');
