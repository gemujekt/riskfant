/**
 * @file contracts.ts
 *
 * Mirror of the cross-module schema-version constants that the headless core
 * needs (subset of the SPA's src/contracts.js). The core cannot import the SPA
 * source (that would re-couple the package to src/), so the values are mirrored
 * here and must be kept equal to the values in src/contracts.js.
 *
 * Keep this MINIMAL: only constants consumed by core logic belong here.
 */

/**
 * Version of the canonical threat-assessment state shape (mirrors src/contracts.js).
 * Version 1: unassessed axes are `null` and every entry carries the sealed
 * `assessmentState` block (capability threat-assessment-state.v1). The value is a
 * label of the shape; it is not written into stored entries.
 */
export const THREAT_ASSESSMENT_STATE_SCHEMA_VERSION = 1;

/** Capability advertised by file formats that carry the assessment-state block (mirrors src/contracts.js). */
export const THREAT_ASSESSMENT_STATE_CAPABILITY = 'threat-assessment-state.v1';

/** Threat catalog schema version (mirrors src/contracts.js). */
export const THREAT_CATALOG_SCHEMA_VERSION = '2.2';

/** Threat audit schema version (mirrors src/contracts.js). */
export const THREAT_AUDIT_SCHEMA_VERSION = '2026.05-audit.1';
