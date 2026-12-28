#!/usr/bin/env node
// The residual risk is the remaining risk with the measures actually implemented. A reduction that rests
// on planned measures only gets its own note; the ratings themselves never change.
import assert from 'node:assert/strict';
import {
  assessReductionEvidence,
  classifyMeasureBasis,
  countReductionOnlyPlanned,
  countReductionWithoutMeasure,
  detectNettoPlausibilityFindings,
} from '../src/measures/netto-plausibility.js';
import { listThreats } from '../src/data/threats/index.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations } from '../src/core/i18n.js';
import { store } from '../src/ui-v2/lib/store.js';
import { evalThreat, threatByKey } from '../src/ui-v2/modules/risiko/model.js';

registerTranslations('de', de);
registerTranslations('en', en);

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

// An item of step 2 that was taken over into the register counts with the status there.
const taken = { source: 'recommended', controlId: 'x.mit.1', text: 'Limit payments', status: 'done' };
const own = (status, extra) => ({ ...measure(status), title: ' limit  PAYMENTS ', ...extra });
const basis = (items, ms) => classifyMeasureBasis(items, ms);
for (const [status, expected] of [
  ['open', 'planned'],
  ['in_progress', 'planned'],
  ['implemented', 'implemented'],
  ['verified', 'implemented'],
  ['rejected', 'none'],
  ['deferred', 'none'],
])
  assert.equal(basis([taken], [own(status)]), expected, `taken over, ${status}`);
const sameControl = { origin: { type: 'threat', catalogMitigationId: 'x.mit.1' } };
assert.equal(basis([taken], [{ ...measure('rejected'), title: 'Renamed', ...sameControl }]), 'none');
// Adopted proposals have no entry in the register, another measure says nothing about them.
assert.equal(basis([taken], []), 'implemented');
assert.equal(basis([taken], [{ ...measure('rejected'), title: 'Something else' }]), 'implemented');
// The title of a catalogue measure is the same measure in both languages.
const [threat] = listThreats();
const [mitigation] = threat.recommendedMitigations;
const inCatalogue = { status: 'rejected', links: [{ type: 'threat', threatId: threat.number }] };
for (const dict of [de, en])
  for (const other of [de, en])
    assert.equal(
      basis(
        [{ ...taken, controlId: '', text: dict[mitigation.labelKey] }],
        [{ ...inCatalogue, title: other[mitigation.labelKey] }],
      ),
      'none',
    );

// A measure whose last check found no effect carries nothing, whatever its status.
const checked = (result) => ({ verification: { result, method: 'test', verifiedBy: 'A', verifiedAt: '2026-12-01' } });
for (const status of ['in_progress', 'implemented', 'verified'])
  assert.deepEqual(types(entry({ plannedItems: [taken] }), [own(status, checked('ineffective'))]), ['netto_reduced_only_planned'], status);
assert.deepEqual(types(entry({ plannedItems: [taken] }), [own('verified', checked('effective'))]), []);
assert.deepEqual(types(entry(), [own('verified', checked('ineffective')), measure('implemented')]), []);

const input = entry();
const before = JSON.stringify(input);
const findings = detectNettoPlausibilityFindings([input], [measure('planned')]);
assert.equal(JSON.stringify(input), before, 'no rating is changed');
assert.equal(countReductionOnlyPlanned(findings), 1);
assert.equal(countReductionWithoutMeasure(findings), 0);
assert.equal(assessReductionEvidence(input, [measure('planned')]).plannedOnly, true);

// The note covers both: measures not implemented yet, and measures without effect.
for (const [dict, words] of [
  [de, /noch nicht umgesetzt oder nicht wirksam/],
  [en, /not implemented yet or not effective/],
])
  for (const key of ['measures.plausibility.nettoReducedOnlyPlanned', 'export.docx.section.analysisPlannedOnly'])
    assert.match(dict[key], words, key);

// The threat list (filter "Measures") shows the basis of the same rule.
const shownBasis = (plannedItems, status) => {
  store.set('assessments', { 7: { relevant: true, plannedItems } });
  store.set('measures.items', status ? [measure(status)] : []);
  return evalThreat(threatByKey(7)).basis;
};
assert.equal(shownBasis([], null), 'none');
for (const status of ['rejected', 'deferred', 'risk_accepted'])
  assert.equal(shownBasis([], status), 'none', status);
for (const status of ['open', 'planned', 'in_progress'])
  assert.equal(shownBasis([], status), 'planned', status);
for (const status of ['implemented', 'verified'])
  assert.equal(shownBasis([], status), 'implemented', status);
assert.equal(shownBasis([{ source: 'custom', text: 'x', status: 'done' }], null), 'implemented');
assert.equal(shownBasis([{ source: 'custom', text: 'x', status: 'blocked' }], null), 'none');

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
