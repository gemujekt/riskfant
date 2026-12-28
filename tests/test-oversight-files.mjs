#!/usr/bin/env node
// The oversight block in the project file: it travels with its capability, an assessment without it
// writes the same file as before, and a file with a damaged block is refused.
// Run: node tests/test-oversight-files.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRkfProjectFile, prepareRkfProjectImport, serializeRkfProjectFile, validateRkfProjectFile } from '../src/core/project-file.js';
import { OVERSIGHT_CAPABILITY, emptyOversight } from '../src/oversight/state.js';

const context = {
  catalog: { id: 'test-catalog', version: '2026.01.01.1', fingerprint: 'test-fingerprint', threats: [{ id: 'T-001', number: 1, recommendedMitigations: [] }] },
  riskModel: { id: 'riskfant-default', version: '1.0', schemaVersion: '1.0', canonicalHash: `sha256:${'a'.repeat(64)}` },
};
const state = {
  docVersion: 'v1.0', system: { name: 'Oversight' }, project: { name: 'Oversight', assessmentUid: 'ASMT-0123456789AB' },
  versioning: { major: 1, minor: 0, history: [] }, assessments: {}, customThreats: [], massnTrack: [], gdpr: {}, fria: {}, evidence: {},
};
const oversight = {
  ...emptyOversight(),
  decisions: { 1: { type: 'accept', decidedBy: 'Head of Finance', role: '', decidedAt: '2026-12-27T10:00:00.000Z', validUntil: '2027-06-30', reason: 'Limited effect', conditions: '', score: 9, modelId: 'riskfant-default' } },
};
const build = (extra) => buildRkfProjectFile({ ...state, ...extra }, { ...context, appVersion: '1.1.0', exportedAt: '2026-12-27T10:00:00.000Z' });

const plain = await build({});
assert.equal(plain.capabilities.includes(OVERSIGHT_CAPABILITY), false);
assert.equal('oversight' in plain, false);
assert.deepEqual(await build({ oversight: emptyOversight() }), plain);
const file = await build({ oversight });
assert.equal(file.capabilities.includes(OVERSIGHT_CAPABILITY), true);
const prepared = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
assert.equal(prepared.ok, true, JSON.stringify(prepared.errors));
assert.deepEqual(prepared.restorePayload.oversight, oversight);
assert.equal(validateRkfProjectFile({ ...file, capabilities: plain.capabilities }).valid, false);
assert.equal(validateRkfProjectFile({ ...file, oversight: { ...oversight, decisions: { 1: { type: 'accept' } } } }).valid, false);
for (const name of ['kundenportal', 'rechnungsagent'])
  for (const lang of ['de', 'en']) {
    const v = validateRkfProjectFile(JSON.parse(readFileSync(new URL(`../src/data/examples/${name}.${lang}.json`, import.meta.url), 'utf8')));
    assert.equal(v.valid, true, `${name}.${lang}: ${JSON.stringify(v.errors).slice(0, 300)}`);
  }
console.log('Oversight in files: ok');
