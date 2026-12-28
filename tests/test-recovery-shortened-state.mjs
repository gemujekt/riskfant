#!/usr/bin/env node
// Restoring the state file of an evidence package says that it is shortened, as the import dialog does.
import assert from 'node:assert/strict';
import './helpers/interface-modules.mjs';

const { projectCustomerAssessmentJson } = await import('../src/export/customer-json-projection.js');
const { inspectRecoveryFile } = await import('../src/core/recovery/format-router.js');
const { recoveryText } = await import('../src/core/recovery/recovery-copy.js');
const { combinedState } = await import('../src/ui-v2/shell/flows.js');
const { emptyDoc } = await import('../src/ui-v2/lib/store.js');

const measure = {
  id: 'MSR-001',
  title: 'Measure',
  status: 'open',
  links: [{ type: 'threat', threatId: 9 }],
  comments: [{ id: 'c1', author: 'A', body: 'Comment', createdAt: '2026-12-02' }],
};
const state = (extra = {}) =>
  combinedState({
    ...emptyDoc(),
    system: { name: 'System' },
    project: { name: 'System' },
    assessments: { 9: { relevant: true } },
    measures: { schemaVersion: 1, idCounter: 1, items: [structuredClone(measure)] },
    ...extra,
  });
async function warningsOf(value) {
  const out = await inspectRecoveryFile(JSON.stringify(value));
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.entries[0].status, 'restorable', out.entries[0].reason);
  return out.warnings.filter((code) => code.startsWith('state-file'));
}
assert.deepEqual(await warningsOf(state()), []);
assert.deepEqual(await warningsOf(projectCustomerAssessmentJson(state())), ['state-file-shortened']);
const old = state();
for (const key of ['links', 'comments']) delete old.measures.items[0][key];
assert.deepEqual(await warningsOf(old), ['state-file-without-links']);

// What the user entered for an own threat is named as missing, too.
const own = projectCustomerAssessmentJson(
  state({ customThreats: [{ id: 101, name: 'Own', owasp: 'LLM01:2026', mitre: 'N/A' }] }),
);
assert.ok(own.generator.omitted.includes('customThreats.references'));
for (const code of ['state-file-shortened', 'state-file-without-links'])
  for (const lang of ['de', 'en'])
    assert.notEqual(recoveryText(code, {}, lang), recoveryText('failed', {}, lang));
console.log('Shortened state files are named when restoring: ok');
process.exit(0);
