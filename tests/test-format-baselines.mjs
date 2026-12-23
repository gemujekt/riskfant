#!/usr/bin/env node
// Format baselines: every riskfant-own format starts at its first version and
// readers accept exactly that version. A newer version is reported as coming
// from a newer application; any other version is refused.
//
// Run: node tests/test-format-baselines.mjs
import assert from 'node:assert/strict';

import {
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
  THREAT_ASSESSMENT_STATE_SCHEMA_VERSION,
  THREAT_EXPORT_SCHEMA_VERSION,
  THREAT_PROFILE_SELECTION_SCHEMA_VERSION,
} from '../src/contracts.js';
import {
  stampAssessmentStateReaderEnvelope,
  validateCombinedAssessmentPayload,
} from '../src/core/combined-assessment-contract.js';
import { IMPORT_ERROR_CODES } from '../src/core/import/import-error-taxonomy.js';
import {
  EU_AI_ACT_STATE_SCHEMA_ID,
  EU_AI_ACT_STATE_SCHEMA_VERSION,
} from '../src/export/eu-ai-act-state-export.js';
import {
  EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  buildEuAiActStableComplianceKey,
} from '../src/data/eu-ai-act/compliance-controls.js';
import {
  CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
  validateCustomizationProfile,
} from '../src/controls/customization-profile.js';
import { createCustomizationProfileTemplate } from '../src/data/customization-profile-template.js';
import { EVIDENCE_BUNDLE_SCHEMA_VERSION } from '../src/export/evidence-bundle.js';
import { GDPR_STORAGE_KEY } from '../src/core/dsgvo-state.js';
import { GDPR_BACKUP_STORAGE_KEY } from '../src/core/gdpr-backups.js';
import { GLOBAL_UI_PREFERENCE_KEYS } from '../src/core/storage-key-policy.js';
import { isStoragePartitionScopedKey } from '../src/core/storage-partition.js';

console.log('Format baselines');

{
  assert.equal(COMBINED_ASSESSMENT_SCHEMA_VERSION, '1.0');
  assert.equal(COMBINED_ASSESSMENT_MIN_READER_VERSION, '1.0');
  assert.equal(THREAT_ASSESSMENT_STATE_SCHEMA_VERSION, 1);
  assert.equal(THREAT_PROFILE_SELECTION_SCHEMA_VERSION, 1);
  assert.equal(THREAT_EXPORT_SCHEMA_VERSION, 'threat-risk-matrix.v1');
  assert.equal(EU_AI_ACT_STATE_SCHEMA_VERSION, '1.0');
  assert.equal(EU_AI_ACT_STATE_SCHEMA_ID, 'eu-ai-act-state/v1');
  assert.equal(EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION, 'eu-ai-act-compliance-keys/v1');
  assert.equal(buildEuAiActStableComplianceKey('art9.1'), 'euai1__art9.1');
  assert.equal(CUSTOMIZATION_PROFILE_SCHEMA_VERSION, 'riskfant.customization-profile.v1');
  assert.equal(EVIDENCE_BUNDLE_SCHEMA_VERSION, '1.0');
  console.log('  ok every format starts at its first version');
}

{
  // A storage cell stamped by this build validates; the typed export of the
  // same content validates as well.
  const cell = stampAssessmentStateReaderEnvelope({
    system: { name: 'Baseline' },
    assessments: {},
  });
  assert.equal(cell.schemaVersion, '1.0');
  assert.equal(cell.minReaderVersion, '1.0');
  const asCell = validateCombinedAssessmentPayload(cell);
  assert.equal(asCell.valid, true, JSON.stringify(asCell.errors));
  const typed = { ...cell, exportType: 'riskfant-combined-assessment' };
  const asExport = validateCombinedAssessmentPayload(typed, { allowUntyped: false });
  assert.equal(asExport.valid, true, JSON.stringify(asExport.errors));

  const newer = validateCombinedAssessmentPayload({ ...typed, schemaVersion: '2.0' });
  assert.equal(newer.valid, false);
  assert.equal(newer.primaryCode, IMPORT_ERROR_CODES.FUTURE_VERSION);
  const newerReader = validateCombinedAssessmentPayload({ ...typed, minReaderVersion: '1.1' });
  assert.equal(newerReader.primaryCode, IMPORT_ERROR_CODES.FUTURE_VERSION);
  const older = validateCombinedAssessmentPayload({ ...typed, schemaVersion: '0.9' });
  assert.equal(older.valid, false);
  assert.ok(older.errors.some((e) => /Unsupported combined assessment schema version/.test(e)));
  console.log('  ok the combined assessment reads exactly schema 1.0');
}

{
  const template = createCustomizationProfileTemplate();
  assert.equal(template.schemaVersion, CUSTOMIZATION_PROFILE_SCHEMA_VERSION);
  const ok = await validateCustomizationProfile(template);
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
  const other = await validateCustomizationProfile({
    ...template,
    schemaVersion: 'riskfant.customization-profile.v2',
  });
  assert.equal(other.ok, false);
  assert.ok(other.errors.some((e) => e.code === 'unsupported-version'));
  console.log('  ok the customization profile reads exactly v1');
}

{
  assert.equal(GDPR_STORAGE_KEY, 'riskfant.gdpr.v1');
  assert.equal(GDPR_BACKUP_STORAGE_KEY, 'riskfant.gdpr.v1.backup');
  assert.deepEqual([...GLOBAL_UI_PREFERENCE_KEYS], ['riskfant_language']);
  assert.equal(isStoragePartitionScopedKey('riskfant_language'), false);
  assert.equal(isStoragePartitionScopedKey(GDPR_STORAGE_KEY), true);
  assert.equal(isStoragePartitionScopedKey(GDPR_BACKUP_STORAGE_KEY), true);
  console.log('  ok storage keys: one language preference, GDPR cells at v1');
}

console.log('Format baseline tests passed');
