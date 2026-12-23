/**
 * @file portfolio/portfolio-export-contract.js
 * Reader contract of the portfolio project export file.
 *
 * Import-free apart from src/contracts.js, so the import dialog
 * (portfolio/export-import.js) and the recovery router
 * (core/recovery/format-router.js) apply the same decision without pulling
 * DOM, storage or brand modules.
 *
 * Schema 1: snapshot cells carry the sealed block `assessmentState` and
 * `null` axes (threat-assessment-state.v1). The file declares
 * `minReaderVersion` and `capabilities`.
 *
 * `minReaderVersion` names the export schema a reader must implement, not the
 * app version. It only ever narrows acceptance: a reader accepts exactly the
 * schema version it knows, so a later schema with minReaderVersion 1 is still
 * rejected by this build.
 */
import { THREAT_ASSESSMENT_STATE_CAPABILITY } from '../contracts.js';

export const PORTFOLIO_EXPORT_SCHEMA_VERSION = 1;
export const PORTFOLIO_EXPORT_MIN_READER_VERSION = 1;
const PORTFOLIO_EXPORT_CAPABILITIES = Object.freeze([THREAT_ASSESSMENT_STATE_CAPABILITY]);
const MAX_CAPABILITIES = 32;
const MAX_CAPABILITY_LENGTH = 128;

/** Reader-requirement fields a file written by this build declares. */
export function portfolioExportReaderEnvelope() {
  return {
    minReaderVersion: PORTFOLIO_EXPORT_MIN_READER_VERSION,
    capabilities: [...PORTFOLIO_EXPORT_CAPABILITIES],
  };
}

/**
 * Shape check of the reader requirements of a file of the current schema:
 * both fields are mandatory. Files of any other schema version pass this
 * check and are rejected by the schema decision, which names the cause.
 * @returns {boolean}
 */
export function validatePortfolioReaderRequirementShape(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  if (parsed.schemaVersion !== PORTFOLIO_EXPORT_SCHEMA_VERSION) return true;
  return (
    Number.isInteger(parsed.minReaderVersion) &&
    parsed.minReaderVersion > 0 &&
    Array.isArray(parsed.capabilities) &&
    parsed.capabilities.length <= MAX_CAPABILITIES &&
    parsed.capabilities.every(
      (capability) =>
        typeof capability === 'string' &&
        capability.length > 0 &&
        capability.length <= MAX_CAPABILITY_LENGTH,
    )
  );
}

/**
 * Reader decision for a shape-valid file of the current schema (the import
 * dialog calls it after the checksum and the schema decision). Distinct
 * reasons so the dialog names the actual cause:
 * - `reader-newer`: the file needs a newer reader (details.have/want);
 * - `capability-unsupported`: the file declares a capability this build does
 *   not understand (details.unknown);
 * - `invalid-shape`: the file omits the mandatory state capability.
 * Returns null for other schema versions; the schema decision rejects them.
 * @returns {null | {ok:false, reason:string, details?:object}}
 */
export function checkPortfolioReaderRequirements(parsed) {
  if (parsed?.schemaVersion !== PORTFOLIO_EXPORT_SCHEMA_VERSION) return null;
  if (parsed.minReaderVersion > PORTFOLIO_EXPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: 'reader-newer',
      details: { have: parsed.minReaderVersion, want: PORTFOLIO_EXPORT_SCHEMA_VERSION },
    };
  }
  const unknown = parsed.capabilities.filter(
    (capability) => !PORTFOLIO_EXPORT_CAPABILITIES.includes(capability),
  );
  if (unknown.length) {
    return { ok: false, reason: 'capability-unsupported', details: { unknown } };
  }
  if (
    !PORTFOLIO_EXPORT_CAPABILITIES.every((capability) => parsed.capabilities.includes(capability))
  ) {
    return { ok: false, reason: 'invalid-shape' };
  }
  return null;
}

/**
 * Combined decision for callers without a separate checksum step order
 * (recovery router): true when the file is of the current schema and may be
 * read by this build.
 * @returns {boolean}
 */
export function portfolioReaderRequirementsMet(parsed) {
  return (
    parsed?.schemaVersion === PORTFOLIO_EXPORT_SCHEMA_VERSION &&
    validatePortfolioReaderRequirementShape(parsed) &&
    checkPortfolioReaderRequirements(parsed) === null
  );
}
