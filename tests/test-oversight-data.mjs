#!/usr/bin/env node
// The oversight block on its ways through files, packages and copies: nothing changes its owner,
// nothing is lost without a word, and a foreign value never reaches the interface unread.
// Run: node tests/test-oversight-data.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRkfProjectFile, prepareRkfProjectImport, serializeRkfProjectFile } from '../src/core/project-file.js';
import { repairImportedValues } from '../src/core/import/import-value-check.js';
import { referredMeasures, scopedOversight, withoutCopiedRelease } from '../src/oversight/copies.js';
import { moveDecisions } from '../src/oversight/decisions.js';
import { recordEvidence } from '../src/oversight/evidence.js';
import { checkOversight, emptyOversight, normalizeOversight } from '../src/oversight/state.js';

const ok = (name) => console.log('  ok', name);
const now = '2026-12-27T10:00:00.000Z';
const decision = (over = {}) => ({ type: 'accept', decidedBy: 'Head of Finance', role: '', decidedAt: now, validUntil: '2027-06-30', reason: 'Limited effect', conditions: '', score: 9, modelId: 'riskfant-default', ...over });
const release = (over = {}) => ({ type: 'released', decidedBy: 'Board', role: '', decidedAt: now, conditions: '', nextReview: '2027-06-27', version: 'v1.0', fingerprint: 'abc', basis: { modelId: 'riskfant-default', catalogue: '1', decisions: [{ key: '1', name: 'One', score: 9, status: 'accept', decision: decision() }], checks: [], implemented: ['M1'] }, ...over });
const check = { result: 'ineffective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', validUntil: '2027-12-20' };
const review = { id: now, kind: 'tool', option: '', note: '', startedAt: now, completedAt: now, items: [{ type: 'assessment', ref: '1', reason: '', params: {}, done: true, doneAt: now }, { type: 'legal', ref: 'gdpr.rights', reason: '', params: {}, done: true, doneAt: now }] };
const full = normalizeOversight({
  ...emptyOversight(),
  decisions: { 1: decision(), 101: decision({ decidedBy: 'Own' }) },
  decisionHistory: [{ ...decision(), threatKey: '1', endedAt: now, endedBy: 'replaced' }],
  evidence: { M1: [{ ...check, id: 'M1.1', fileName: '', sha256: '', note: '', recordedAt: now, scores: { 1: 5 } }] },
  release: release(), releaseHistory: [release({ fingerprint: 'earlier' })], review: { ...review, completedAt: '' }, reviewHistory: [review],
});
{
  assert.deepEqual(checkOversight(full), []);
  // Values of another type that read like the right one, and entries lost inside a list.
  const list = { ...full, decisions: { 1: { ...decision(), validUntil: ['2027-06-30'] } } };
  assert.equal(checkOversight(list).length, 1);
  assert.deepEqual(normalizeOversight(list).decisions, {});
  assert.equal(checkOversight({ ...full, reviewHistory: [{ ...review, items: [review.items[0], { type: 'bogus', ref: 'x' }] }] }).length, 1);
  assert.equal(checkOversight({ ...full, release: release({ basis: { decisions: [{ key: '1' }] } }) }).length, 1);
  for (const key of ['__proto__', 'constructor', 'toString', ' ', 'x'.repeat(201)]) assert.deepEqual(normalizeOversight({ evidence: JSON.parse(`{${JSON.stringify(key)}: [${JSON.stringify(check)}]}`) }).evidence, {}, key);
  ok('strict check');
}
{
  // Measures of other systems carry any text as their id.
  const block = recordEvidence(emptyOversight(), 'Maßnahme 1 (IT)', check, { now });
  assert.deepEqual(Object.keys(normalizeOversight(block).evidence), ['Maßnahme 1 (IT)']);
  ok('ids of measures');
}
{
  // A full export names a block that can not be read completely.
  assert.deepEqual(repairImportedValues({ oversight: full }), []);
  assert.deepEqual(repairImportedValues({ oversight: { ...full, v: 7 } }), [{ kind: 'oversight', id: '' }]);
  ok('notice on import');
}
{
  // The numbers of the catalogue differ between writing and reading: everything follows its threat.
  const riskModel = { id: 'riskfant-default', version: '1.0', schemaVersion: '1.0', canonicalHash: `sha256:${'a'.repeat(64)}` };
  const context = (numbers, version) => ({ riskModel, catalog: { id: 'test-catalog', version, fingerprint: 'x', threats: Object.entries(numbers).map(([id, number]) => ({ id, number, recommendedMitigations: [] })) } });
  const state = {
    docVersion: 'v1.0', system: { name: 'Data' }, project: { name: 'Data', assessmentUid: 'ASMT-0123456789AB' }, versioning: { major: 1, minor: 0, history: [] },
    assessments: { 1: { relevant: true, s: 3, brutto: { lto: 4, vf: 3 }, netto: { lto: 3, vf: 3 }, begruendung: 'T-001' } },
    customThreats: [{ id: 101, number: 101, name: 'Own', mit: [] }], massnTrack: [], gdpr: {}, fria: {}, evidence: {}, oversight: full,
  };
  const written = context({ 'T-001': 1, 'T-002': 2 }, '2026.01.01.1');
  const file = await buildRkfProjectFile(state, { ...written, appVersion: '1.1.0', exportedAt: now });
  assert.deepEqual(Object.keys(file.oversight.decisions).sort(), ['T-001', 'custom:101']);
  const text = serializeRkfProjectFile(file);
  const same = await prepareRkfProjectImport(text, written);
  assert.equal(same.ok, true, JSON.stringify(same.errors));
  assert.deepEqual(same.restorePayload.oversight, full, 'the way there and back changes nothing');
  const moved = (await prepareRkfProjectImport(text, context({ 'T-001': 2, 'T-002': 1 }, '2026.02.01.1'))).restorePayload;
  assert.deepEqual(Object.keys(moved.assessments), ['2']);
  const o = moved.oversight;
  assert.deepEqual(Object.keys(o.decisions).sort(), ['101', '2']);
  assert.deepEqual([o.decisionHistory[0].threatKey, o.release.basis.decisions[0].key, o.review.items[0].ref, o.reviewHistory[0].items[0].ref, Object.keys(o.evidence.M1[0].scores)], ['2', '2', '2', '2', ['2']]);
  assert.equal(o.review.items[1].ref, 'gdpr.rights');
  // A decision on a threat that is gone moves to the history; an unknown threat in a file is refused.
  const gone = await buildRkfProjectFile({ ...state, customThreats: [] }, { ...written, appVersion: '1.1.0', exportedAt: now });
  assert.deepEqual(Object.keys(gone.oversight.decisions), ['T-001']);
  assert.deepEqual(gone.oversight.decisionHistory.at(-1).threatKey, '101');
  const unknown = await prepareRkfProjectImport(text, context({ 'T-002': 2 }, '2026.02.01.1'));
  assert.equal(unknown.ok, false);
  ok('threats keep their entries');
}
{
  // A replaced catalogue: the decision on a threat that starts again ends, the past stays readable.
  const next = moveDecisions(full, (key) => (key === '101' ? '102' : null), { now });
  assert.deepEqual(Object.keys(next.decisions), ['102']);
  assert.deepEqual(next.decisionHistory.map((d) => [d.threatKey, d.endedBy]), [['1', 'replaced'], ['1', 'catalogue']]);
  assert.deepEqual([next.review.items.length, next.reviewHistory[0].items.length], [1, 2]);
  // A completed review keeps its points until the next one starts; an incident follows its threat.
  const incident = { ...review, kind: 'incident', option: '101', items: [{ ...review.items[0], params: { threat: '101', name: 'x' } }] };
  const moved = moveDecisions({ ...full, review: incident }, (key) => (key === '101' ? '102' : null), { now }).review;
  assert.deepEqual([moved.option, moved.items.length, moved.items[0].params.threat, moved.items[0].ref], ['102', 1, '102', '1']);
  ok('replaced catalogue');
}
{
  // Packages with a part of the modules: evidence goes with the measures, the rest with the ratings.
  assert.equal(scopedOversight(full, { threats: true, measures: true }), full);
  const ratings = scopedOversight(full, { threats: true, measures: false });
  assert.equal('evidence' in ratings, false);
  assert.equal(Object.keys(ratings.decisions).length, 2);
  const evidence = { type: 'evidence', ref: 'M1', reason: '', params: {}, done: false, doneAt: '' };
  const outdated = { ...full, review: { ...full.review, items: [...full.review.items, evidence] } };
  const measures = scopedOversight(outdated, { threats: false, measures: true });
  assert.deepEqual([Object.keys(measures).sort(), measures.evidence], [['evidence', 'reviewHistory', 'v'], full.evidence]);
  assert.deepEqual(measures.reviewHistory.map((r) => r.items), [[evidence]], 'a reported change goes with the evidence it outdated');
  assert.deepEqual(checkOversight(measures), []);
  assert.equal(scopedOversight(full, { threats: false, measures: false }), undefined);
  // Ids that the block refers to are not given to another measure.
  const treat = { ...full, decisions: { 1: decision({ type: 'treat', measureId: 'MSR-001' }) } };
  assert.deepEqual(referredMeasures(scopedOversight(treat, { threats: true, measures: false })), ['MSR-001']);
  assert.equal(scopedOversight(undefined, { threats: true, measures: false }), undefined);
  ok('packages with a part of the modules');
}
{
  const doc = { project: { name: 'Copy' }, oversight: full };
  const copy = withoutCopiedRelease(doc, [{ oversight: JSON.parse(JSON.stringify(full)) }]);
  assert.equal(copy.oversight.release, null);
  assert.equal(copy.oversight.releaseHistory.length, 2, 'the earlier release stays readable');
  assert.deepEqual(copy.oversight.decisions, full.decisions, 'decisions belong to the ratings and stay');
  assert.ok(doc.oversight.release, 'the source is not changed');
  assert.equal(withoutCopiedRelease(doc, []), doc);
  assert.equal(withoutCopiedRelease(doc, [{}, { oversight: { release: release({ decidedAt: '2026-01-01T00:00:00.000Z' }) } }]), doc);
  assert.equal(withoutCopiedRelease({ project: {} }, [doc]).oversight, undefined);
  ok('a copy does not take the release over');
}
{
  // The next measure of an example gets an id that is free.
  for (const name of ['kundenportal', 'rechnungsagent'])
    for (const lang of ['de', 'en']) {
      const { measures } = JSON.parse(readFileSync(new URL(`../src/data/examples/${name}.${lang}.json`, import.meta.url), 'utf8'));
      const highest = Math.max(...measures.items.map((m) => Number(m.id.split('-')[1])));
      assert.ok(measures.idCounter >= highest, `${name}.${lang}`);
    }
  ok('ids of the examples');
}
console.log('Oversight data: ok');
