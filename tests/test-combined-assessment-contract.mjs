#!/usr/bin/env node

import assert from 'node:assert/strict';
import { WORKING_DOCUMENT_MAX_BYTES } from '../src/core/persistence/indexeddb-assessment-adapter.js';

import { COMBINED_ASSESSMENT_SCHEMA_VERSION } from '../src/contracts.js';
import {
  COMBINED_ASSESSMENT_IMPORT_MAX_BYTES,
  assessmentHasUserContent,
  combinedAssessmentReaderEnvelope,
  hasAssessmentStatePayload,
  isCombinedAssessmentPayload,
  readCombinedAssessmentExportType,
  validateCombinedAssessmentPayload,
} from '../src/core/combined-assessment-contract.js';
import { importErrorMessage } from '../src/core/import/import-error-taxonomy.js';

console.log('Combined assessment contract');

{
  const payload = {
    exportType: 'riskfant-combined-assessment',
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    ...combinedAssessmentReaderEnvelope(),
    system: { name: 'Contract Test' },
    assessments: {},
  };
  assert.equal(readCombinedAssessmentExportType(payload), 'riskfant-combined-assessment');
  assert.equal(isCombinedAssessmentPayload(payload), true);
  assert.equal(hasAssessmentStatePayload(payload), true);
  const validation = validateCombinedAssessmentPayload(payload);
  assert.equal(validation.valid, true, JSON.stringify(validation));
  assert.equal(validation.untyped, false);
  console.log('  ok current combined JSON envelope is accepted');
}

{
  const cellPayload = {
    versioning: { major: 1, minor: 0, history: [] },
    assessments: {},
  };
  assert.equal(validateCombinedAssessmentPayload(cellPayload).valid, true);
  assert.equal(validateCombinedAssessmentPayload(cellPayload).untyped, true);
  assert.equal(
    validateCombinedAssessmentPayload(cellPayload, { allowUntyped: false }).valid,
    false,
  );
  console.log('  ok untyped storage-cell payloads are accepted only by explicit policy');
}

{
  const invalid = validateCombinedAssessmentPayload({
    exportType: 'other-format',
    assessments: {},
  });
  assert.equal(invalid.valid, false);
  assert.match(invalid.errors.join('\n'), /Unsupported combined assessment import type/);
  console.log('  ok unsupported import types fail before runtime restore');
}

{
  assert.equal(validateCombinedAssessmentPayload(null).valid, false);
  assert.equal(
    validateCombinedAssessmentPayload({ exportType: 'riskfant-combined-assessment' }).valid,
    false,
  );
  const tooLarge = validateCombinedAssessmentPayload(
    { exportType: 'riskfant-combined-assessment', assessments: {} },
    { serializedLength: COMBINED_ASSESSMENT_IMPORT_MAX_BYTES + 1 },
  );
  assert.equal(tooLarge.valid, false);
  assert.match(tooLarge.errors.join('\n'), /32 MB/);
  console.log('  ok malformed and oversized imports are rejected');
  // The same check runs before every backup and report of an open assessment: what can be stored passes.
  const largest = { assessments: {}, system: { description: 'x'.repeat(WORKING_DOCUMENT_MAX_BYTES) } };
  assert.equal(validateCombinedAssessmentPayload(largest, { allowUntyped: true }).valid, true);
  console.log('  ok the largest assessment that can be stored is accepted');
}

{
  // The adapter exports the FRIA slice,
  // the contract must declare it as a known state block. A payload
  // that carries only the envelope and fria is a valid state payload.
  const friaOnly = {
    exportType: 'riskfant-combined-assessment',
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    ...combinedAssessmentReaderEnvelope(),
    fria: { r1: 'yes' },
  };
  assert.equal(hasAssessmentStatePayload(friaOnly), true);
  const validation = validateCombinedAssessmentPayload(friaOnly);
  assert.equal(validation.valid, true, JSON.stringify(validation));
  console.log('  ok fria is a declared combined-state payload block');
}

{
  const other = {
    exportType: 'riskfant-combined-assessment',
    schemaVersion: '0.9',
    ...combinedAssessmentReaderEnvelope(),
    assessments: {},
  };
  const validation = validateCombinedAssessmentPayload(other);
  assert.equal(validation.valid, false);
  assert.equal(validation.primaryCode, 'schema-invalid');
  console.log('  ok a combined payload of another schema version is rejected');
}

{
  // Typed issues next to the diagnostic texts; issues[] mirrors errors[] 1:1.
  const wrongType = validateCombinedAssessmentPayload({ exportType: 'other', system: {} });
  assert.match(wrongType.errors.join('\n'), /Unsupported combined assessment import type/);
  assert.equal(wrongType.primaryCode, 'wrong-format');
  assert.equal(wrongType.issues.length, wrongType.errors.length);
  wrongType.issues.forEach((issue, index) => assert.equal(issue.message, wrongType.errors[index]));

  const tooLarge = validateCombinedAssessmentPayload(
    { system: {} },
    { serializedLength: COMBINED_ASSESSMENT_IMPORT_MAX_BYTES + 1 },
  );
  assert.match(tooLarge.errors.join('\n'), /32 MB/);
  assert.equal(tooLarge.primaryCode, 'too-large');

  const valid = validateCombinedAssessmentPayload({ system: { name: 'x' } });
  assert.equal(valid.valid, true);
  assert.equal(valid.primaryCode, '');
  assert.deepEqual(valid.issues, []);

  // Untyped storage cell from a newer schema: newer version.
  const cellFuture = validateCombinedAssessmentPayload({ schemaVersion: '99.0', system: {} });
  assert.equal(cellFuture.valid, false);
  assert.equal(cellFuture.primaryCode, 'unsupported-future-version');
  const cellOther = validateCombinedAssessmentPayload({ schemaVersion: '0.9', system: {} });
  assert.equal(cellOther.valid, false);
  assert.equal(cellOther.primaryCode, 'schema-invalid');
  console.log('  ok issues/primaryCode are typed and mirror errors[]');
}

{
  assert.equal(assessmentHasUserContent({ system: { name: '' }, assessments: {} }), false);
  assert.equal(
    assessmentHasUserContent({ system: { name: 'Contract Test' }, assessments: {} }),
    true,
  );
  assert.equal(assessmentHasUserContent({ assessments: { 1: { relevant: true } } }), true);
  console.log('  ok assessmentHasUserContent separates an empty from a filled blob');
}


{
  // A file that replaces an assessment must hold one. Foreign JSON with a single known key and a
  // file with AI proposals are refused; the latter names its own import.
  const check = (value) => validateCombinedAssessmentPayload(value, { requireAssessments: true });
  for (const foreign of [
    { project: { key: 'X' }, issues: [] },
    { system: 'x', summary: {}, threats: [] },
    { system: { name: 'x' }, assessments: [] },
  ]) {
    const refused = check(foreign);
    assert.equal(refused.valid, false, JSON.stringify(foreign));
    assert.equal(refused.primaryCode, 'wrong-format');
  }
  const proposals = check({ format: 'riskfant-proposals', formatVersion: '1.0.0', system: {} });
  assert.equal(proposals.valid, false);
  assert.equal(proposals.primaryParams.kind, 'ai-proposals');
  assert.match(
    importErrorMessage(proposals.primaryCode, proposals.primaryParams),
    /AI proposals.*Open AI proposals/,
  );
  // Full exports without a type or without the later header fields stay readable.
  assert.equal(check({ system: { name: 'x' }, assessments: {} }).valid, true);
  assert.equal(
    check({ exportType: 'riskfant-combined-assessment', system: {}, assessments: {} }).valid,
    true,
  );
}

console.log('\nCombined assessment contract passed');
