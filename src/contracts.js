/**
 * @file contracts.js
 * @module contracts
 *
 * Central registry for cross-module data contracts. Keep this small:
 * only identifiers that are consumed by more than one bounded module belong
 * here. Feature-specific details stay with their owning module.
 */

export const CONTRACT_REGISTRY_SCHEMA_VERSION = '2026.05-contract-registry.1';

export const COMBINED_ASSESSMENT_EXPORT_TYPE = 'riskfant-combined-assessment';
// Schema of the combined assessment JSON. Threat axes are `number | null` and
// every threat entry carries the sealed block `assessmentState`. Readers accept
// exactly this schema; a newer one is rejected with a clear error.
export const COMBINED_ASSESSMENT_SCHEMA_VERSION = '1.0';
// Minimum reader version on the schema axis of the combined JSON (not the app version).
export const COMBINED_ASSESSMENT_MIN_READER_VERSION = '1.0';

export const AUTOSAVE_KEY = 'riskfant_risk_assessment_autosave';
// Assessment-scoped customization dependency. This identifier belongs to the
// portable snapshot contract, not to the customization runtime: projects and
// recovery working files must retain the exact per-assessment pin without
// importing or activating consultant-profile code.
export const KEY_ASSESSMENT_CUSTOMIZATION_PROFILE = 'riskfant_customization_profile_v1';
// Record keys that change prototypes instead of adding a field. Recovery
// validation and the assessment store refuse them as storage or JSON keys.
export const FORBIDDEN_RECORD_KEYS = Object.freeze(['__proto__', 'constructor', 'prototype']);

export const THREAT_CATALOG_SCHEMA_ID =
  'https://riskfant-dsgvo.local/schemas/threat-catalog.schema.json';
export const THREAT_CATALOG_SCHEMA_VERSION = '2.2';
// Unassessed axes are `null`, every entry carries the block `assessmentState`
// (capability `threat-assessment-state.v1`).
export const THREAT_ASSESSMENT_STATE_SCHEMA_VERSION = 1;
export const THREAT_ASSESSMENT_STATE_CAPABILITY = 'threat-assessment-state.v1';
// Capabilities that a combined JSON reader of this build understands and that
// every written file declares. Unknown capabilities fail closed.
export const COMBINED_ASSESSMENT_CAPABILITIES = Object.freeze([THREAT_ASSESSMENT_STATE_CAPABILITY]);
export const THREAT_PROFILE_SELECTION_SCHEMA_VERSION = 1;
export const THREAT_AUDIT_SCHEMA_VERSION = '2026.05-audit.1';
export const THREAT_CONTENT_QA_SCHEMA_VERSION = '2026.05-fail-closed.1';
// Threat risk matrix export (CSV/XLSX columns). Consumers read columns by
// name. Framework references may carry the atomic publication identity
// `publicationId` + `publicationLabel`. Columns
// `inherentAssessmentStatus(Label)` and `residualAssessmentStatus(Label)` carry
// the assessment status; score, level and level ID appear only for an assessed
// panel, axis values only for an assessed or partially assessed panel. An
// empty score means "not assessed", never 0.
export const THREAT_EXPORT_SCHEMA_VERSION = 'threat-risk-matrix.v1';

export const THREAT_PROFILE_STATE_KEY = 'threatProfileState';
export const THREAT_PROFILE_SELECTION_KEY = 'threatProfileSelection';

export const PROMOTION_BOUNDARY = Object.freeze({
  status: 'approved-for-product-release',
  approvedAt: '2026-06-07',
  approvalRef: 'threat-profile-audit-2026-06',
  requiresExplicitApproval: true,
});

export const RISKFANT_CONTRACTS = Object.freeze({
  schemaVersion: CONTRACT_REGISTRY_SCHEMA_VERSION,
  combinedAssessment: Object.freeze({
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    minReaderVersion: COMBINED_ASSESSMENT_MIN_READER_VERSION,
    capabilities: COMBINED_ASSESSMENT_CAPABILITIES,
  }),
  storage: Object.freeze({
    autosaveKey: AUTOSAVE_KEY,
    assessmentCustomizationProfileKey: KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  }),
  threats: Object.freeze({
    catalogSchemaId: THREAT_CATALOG_SCHEMA_ID,
    catalogSchemaVersion: THREAT_CATALOG_SCHEMA_VERSION,
    assessmentStateSchemaVersion: THREAT_ASSESSMENT_STATE_SCHEMA_VERSION,
    assessmentStateCapability: THREAT_ASSESSMENT_STATE_CAPABILITY,
    profileSelectionSchemaVersion: THREAT_PROFILE_SELECTION_SCHEMA_VERSION,
    auditSchemaVersion: THREAT_AUDIT_SCHEMA_VERSION,
    contentQaSchemaVersion: THREAT_CONTENT_QA_SCHEMA_VERSION,
    exportSchemaVersion: THREAT_EXPORT_SCHEMA_VERSION,
    panelStateKey: THREAT_PROFILE_STATE_KEY,
    selectionKey: THREAT_PROFILE_SELECTION_KEY,
  }),
  promotion: PROMOTION_BOUNDARY,
});
