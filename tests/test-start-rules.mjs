#!/usr/bin/env node
// When the start view appears and which assessment may disappear once another one is opened from it.
// "Empty" allows a name; "untouched" is stricter, because an untouched assessment is removed.
// Run: node tests/test-start-rules.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstView, isEmptyAssessment, isUntouched } from '../src/ui-v2/modules/start/rules.js';

// The document of a first start as the storage completes it.
const fresh = () => ({
  docVersion: 'v1.0', schemaVersion: '1.0', minReaderVersion: '1.0', capabilities: ['threat-assessment-state.v1'],
  system: {}, project: { assessmentUid: 'ASMT-BC4D44EB6341' }, iso: {},
  versioning: { major: 1, minor: 0, current: 'v1.0', history: [] },
  assessments: {}, customThreats: [], measures: { schemaVersion: 1, items: [], idCounter: 0 },
  threatProfile: null, threatProfileState: null, compare: {}, euAiAct: {}, summary: {},
  gdpr: { sectionAnswers: {}, answers: {}, comments: {}, currentSection: 'A', section: 'A' },
});
const withDoc = (change) => {
  const doc = fresh();
  change(doc);
  return doc;
};
const named = (name) => withDoc((d) => { d.project.name = name; d.system.name = name; });

assert.equal(isEmptyAssessment(fresh()), true);
assert.equal(isEmptyAssessment({}), true);
assert.equal(isEmptyAssessment(null), true);
assert.equal(isEmptyAssessment(named('Credit check')), true, 'a name alone is no assessment work');
assert.equal(isEmptyAssessment(withDoc((d) => { d.project.owner = '  '; d.project.iso27001 = false; d.iso = { iso27001: false }; })), true, 'cleared fields count as empty');
assert.equal(isEmptyAssessment(withDoc((d) => { d.threatCatalog = { threats: [{ id: 'T-001' }] }; })), true, 'a kept catalog is no assessment work');

const work = {
  owner: (d) => (d.project.owner = 'IT'),
  'answer of the system profile': (d) => (d.project.systemProfile = { schemaVersion: 1, arch: ['rag'] }),
  standard: (d) => (d.project.iso27001 = true),
  threat: (d) => (d.assessments['T-001'] = { relevant: false }),
  'own threat': (d) => d.customThreats.push({ id: 'C-1' }),
  measure: (d) => d.measures.items.push({ id: 'msr-1' }),
  version: (d) => d.versioning.history.push({ num: 'v1.1' }),
  'EU AI Act answer': (d) => (d.euAiAct.answers = { A0: 'yes' }),
  'GDPR answer': (d) => (d.gdpr.answers = { q1: 'no' }),
  'GDPR comment': (d) => (d.gdpr.comments = { q1: 'open' }),
  proposals: (d) => (d.aiProposals = { items: { 1: { state: 'open' } } }),
  decision: (d) => (d.oversight = { v: 1, decisions: { 1: { type: 'accept' } } }),
  'comparison baseline': (d) => (d.compare.baselineData = { version: 'v1.0' }),
  'part this version does not know': (d) => (d.somethingNew = { note: 'x' }),
  'bookkeeping name inside another part': (d) => (d.somethingNew = { project: { name: 'x' }, versioning: { current: 'v2.0' } }),
};
for (const [label, change] of Object.entries(work)) {
  assert.equal(isEmptyAssessment(withDoc(change)), false, `not empty: ${label}`);
  assert.equal(isUntouched({ name: 'Neues Assessment', doc: withDoc(change) }), false, `never removed: ${label}`);
}

// Only an unnamed assessment without a catalog or profile of its own is untouched.
for (const name of ['Neues Assessment', 'New assessment', 'Neues Assessment (2)', 'New assessment (12)', ''])
  assert.equal(isUntouched({ name, doc: name ? named(name) : fresh() }), true, `untouched: "${name}"`);
assert.equal(isUntouched({ name: 'Credit check', doc: fresh() }), false, 'name in the list');
assert.equal(isUntouched({ name: 'Neues Assessment', doc: named('Credit check') }), false, 'name in the document');
assert.equal(isUntouched({ name: 'Neues Assessment', doc: withDoc((d) => (d.threatCatalog = { threats: [{ id: 'T-001' }] })) }), false, 'own catalog');
// The profile preset of the portfolio is copied into every new assessment; a profile of its own is kept.
const profile = (hash) => ({ schemaVersion: 'riskfant.customization-profile.v1', profileId: 'p', provenance: { fingerprint: hash } });
const withProfile = { name: 'Neues Assessment', doc: withDoc((d) => { d.customizationProfile = profile('sha256:a'); d.riskModel = { id: 'iso-3x3' }; }) };
assert.equal(isEmptyAssessment(withProfile.doc), true);
assert.equal(isUntouched(withProfile), false, 'a profile the portfolio does not hold');
assert.equal(isUntouched(withProfile, profile('sha256:b')), false, 'another profile than the one of the portfolio');
assert.equal(isUntouched(withProfile, profile('sha256:a')), true, 'the profile of the portfolio');
assert.equal(isUntouched({ name: 'Neues Assessment', doc: withDoc((d) => (d.riskModel = { id: 'riskfant-default' })) }), true, 'stamp of the risk model');
assert.equal(isUntouched({ name: 'Neues Assessment', doc: null }), false, 'an unreadable document is never removed');
assert.equal(isUntouched(undefined), false);

// A name of its own says that a system is waiting: the system info opens at once.
for (const name of ['', '  ', undefined, 'Neues Assessment', 'New assessment (2)']) assert.equal(firstView(name), 'start', String(name));
assert.equal(firstView('Credit check'), 'system');

const example = JSON.parse(readFileSync(new URL('../src/data/examples/kundenportal.en.json', import.meta.url), 'utf8'));
assert.equal(isEmptyAssessment(example), false);
console.log('Start view, rules: ok');
