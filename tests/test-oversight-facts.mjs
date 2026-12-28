#!/usr/bin/env node
// Facts of the open assessment for the oversight rules (src/ui-v2/lib/oversight.js): values, both kinds
// of justification, measures and their threats, and undo of a change to the block.
// Run: node tests/test-oversight-facts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { store } from '../src/ui-v2/lib/store.js';
import { facts, nowContext, oversight, writeOversight } from '../src/ui-v2/lib/oversight.js';
import { recordDecision } from '../src/oversight/decisions.js';

const file = JSON.parse(
  readFileSync(new URL('../src/data/examples/rechnungsagent.en.json', import.meta.url), 'utf8'),
);
// The stored form of an assessment, as the import of a project file writes it.
const entry = (id) => {
  const { justification, nonRelevanceJustification, ...rest } = file.assessments[id];
  return { ...rest, begruendung: justification, neinBegruendung: nonRelevanceJustification };
};
store.set('assessments', { 10: entry('T-010'), 47: entry('T-047') });
store.set('measures', { schemaVersion: 1, idCounter: 1, items: [{ id: 'MSR-001', title: 'Sandbox', status: 'implemented', links: [{ type: 'threat', threatId: 10 }] }] });

const f = facts();
const byNumber = (n) => f.threats.find((th) => th.number === n);
assert.equal(byNumber(10).relevant, true);
assert.deepEqual([byNumber(10).inherent.score, byNumber(10).residual.score, byNumber(10).residual.level], [11, 9, 'high']);
assert.equal(byNumber(10).justification, file.assessments['T-010'].justification);
assert.ok(byNumber(10).justification.length > 20);
assert.equal(byNumber(47).relevant, false);
assert.equal(byNumber(47).nonRelevance, file.assessments['T-047'].nonRelevanceJustification);
assert.ok(byNumber(47).nonRelevance.length > 20);
assert.equal(byNumber(6).residual.score, null);
assert.deepEqual(f.measures.map((m) => [m.id, m.status, m.threatKeys]), [['MSR-001', 'implemented', ['10']]]);
assert.equal(facts(), f, 'cached until something changes');

const undo = writeOversight((b) => recordDecision(b, byNumber(10), { type: 'accept', decidedBy: 'A', reason: 'B', validUntil: '2099-01-01' }, nowContext()));
assert.equal(oversight().decisions[10].score, 9);
assert.notEqual(facts(), f);
assert.equal(undo(), true);
assert.equal(store.get('oversight'), undefined);
assert.equal(writeOversight((b) => b), null);
console.log('Oversight facts: ok');
