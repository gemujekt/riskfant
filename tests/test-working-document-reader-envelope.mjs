#!/usr/bin/env node
// Every export after importing a project file must work. The import
// (ui-v2/shell/flows.js docFromCombined) keeps schemaVersion in the working document; the export
// bridge (ui-v2/lib/app-state-bridge.js appBlob) sends the document through the validated restore, which
// requires the reader envelope for a versioned payload.
//
// Run: node tests/test-working-document-reader-envelope.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMBINED_ASSESSMENT_SCHEMA_VERSION } from '../src/contracts.js';
import {
  combinedAssessmentReaderEnvelope,
  ensureWorkingDocumentReaderEnvelope,
  validateCombinedAssessmentPayload,
} from '../src/core/combined-assessment-contract.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('Working document reader envelope (export after import)');

// Working document as docFromCombined leaves it: current schema, envelope removed.
const imported = {
  schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
  system: { name: 'Import' },
  project: { name: 'Import' },
  assessments: { 1: { relevant: true, likelihood: null, impact: null } },
  customThreats: [],
};

{
  const before = validateCombinedAssessmentPayload(imported, { allowUntyped: true });
  assert.equal(before.valid, false, 'precondition: the bare imported document is rejected');
  assert.ok(before.errors.some((e) => /requires minReaderVersion/.test(e)));
  const fixed = ensureWorkingDocumentReaderEnvelope(imported);
  const after = validateCombinedAssessmentPayload(fixed, { allowUntyped: true });
  assert.equal(after.valid, true, JSON.stringify(after.errors));
  assert.deepEqual(
    { minReaderVersion: fixed.minReaderVersion, capabilities: fixed.capabilities },
    combinedAssessmentReaderEnvelope(),
  );
  assert.equal(imported.minReaderVersion, undefined, 'input is not mutated');
  console.log('  ok imported document passes the restore validation');
}

{
  const fresh = { system: {}, project: {}, assessments: {} };
  assert.equal(ensureWorkingDocumentReaderEnvelope(fresh), fresh, 'unversioned document unchanged');
  const declared = { ...imported, ...combinedAssessmentReaderEnvelope() };
  assert.equal(ensureWorkingDocumentReaderEnvelope(declared), declared, 'declared envelope kept');
  const custom = { ...imported, minReaderVersion: '0.1' };
  const merged = ensureWorkingDocumentReaderEnvelope(custom);
  assert.equal(merged.minReaderVersion, '0.1', 'existing minReaderVersion is never replaced');
  assert.ok(Array.isArray(merged.capabilities));
  for (const v of [null, undefined, [], 'x'])
    assert.equal(ensureWorkingDocumentReaderEnvelope(v), v);
  console.log('  ok other documents stay unchanged');
}

{
  const src = fs.readFileSync(path.join(ROOT, 'src/ui-v2/lib/app-state-bridge.js'), 'utf8');
  const body = src.slice(src.indexOf('function appBlob()'), src.indexOf('let lastError'));
  assert.match(
    body,
    /return ensureWorkingDocumentReaderEnvelope\(d\);/,
    'appBlob stamps the envelope',
  );
  console.log('  ok export bridge hands the stamped document to the restore');
}
