/**
 * @file portfolio/assessment-package-contract.js
 * Reader contract of the portable assessment package
 * (`riskfant-assessment-package`) and of the encrypted vault that wraps it
 * (`riskfant-assessment-vault`).
 *
 * Import-free apart from src/contracts.js and the version parser, so the
 * package importer (portfolio/assessment-package.js) and the recovery router
 * apply the same decision without pulling DOM or storage modules.
 *
 * Package schema 1.0: threat evaluations carry `decided` plus panel status;
 * axes, score and band are `number | null`; the compatibility cell is a
 * Combined assessment cell with reader stamp. The header declares
 * `minReaderVersion` and `capabilities` (both covered by the integrity hash).
 * A reader accepts exactly the package schema it implements.
 *
 * `minReaderVersion` names the package schema a reader must implement, not the
 * app version. It only ever narrows acceptance (see contracts/README.md).
 */
import { THREAT_ASSESSMENT_STATE_CAPABILITY } from '../contracts.js';
import { compareSchemaVersion, parseSchemaVersion } from '../core/schema-migration.js';

export const ASSESSMENT_PACKAGE_EXPORT_TYPE = 'riskfant-assessment-package';
export const ASSESSMENT_PACKAGE_SCHEMA_VERSION = '1.0';
export const ASSESSMENT_PACKAGE_MIN_READER_VERSION = ASSESSMENT_PACKAGE_SCHEMA_VERSION;
const ASSESSMENT_PACKAGE_CAPABILITIES = Object.freeze([THREAT_ASSESSMENT_STATE_CAPABILITY]);
/** Schema of the vault envelope and of its private-key file. */
export const ASSESSMENT_VAULT_SCHEMA_VERSION = '1.0';
const MAX_CAPABILITIES = 32;
const MAX_CAPABILITY_LENGTH = 128;

/** Reader-requirement header fields a package written by this build declares. */
export function assessmentPackageReaderEnvelope() {
  return {
    minReaderVersion: ASSESSMENT_PACKAGE_MIN_READER_VERSION,
    capabilities: [...ASSESSMENT_PACKAGE_CAPABILITIES],
  };
}

/**
 * Reader decision for the package header (call it before or after the
 * integrity check; both fields are covered by the hash).
 * - `schema-newer`: schema version above the version this build reads;
 * - `schema-mismatch`: any other schema version;
 * - `invalid-shape`: the reader fields or the mandatory state capability
 *   are missing or malformed;
 * - `reader-newer`: the package requires a newer reader;
 * - `capability-unsupported`: the package declares an unknown capability.
 * @returns {null | {ok:false, reason:string, details?:object}}
 */
export function checkAssessmentPackageReaderRequirements(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (parsed.schemaVersion !== ASSESSMENT_PACKAGE_SCHEMA_VERSION) {
    // A version above the readable one comes from a newer writer and is
    // reported as such ("update the application"), not as a mismatch.
    const have = parseSchemaVersion(
      parsed.schemaVersion == null ? '' : String(parsed.schemaVersion),
    );
    const readable = parseSchemaVersion(ASSESSMENT_PACKAGE_SCHEMA_VERSION);
    const newer = Boolean(have && compareSchemaVersion(have, readable) > 0);
    return {
      ok: false,
      reason: newer ? 'schema-newer' : 'schema-mismatch',
      details: { have: parsed.schemaVersion, want: ASSESSMENT_PACKAGE_SCHEMA_VERSION },
    };
  }
  if (typeof parsed.minReaderVersion !== 'string' || !Array.isArray(parsed.capabilities)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (parsed.minReaderVersion !== ASSESSMENT_PACKAGE_MIN_READER_VERSION) {
    return {
      ok: false,
      reason: 'reader-newer',
      details: { have: parsed.minReaderVersion, want: ASSESSMENT_PACKAGE_SCHEMA_VERSION },
    };
  }
  const capabilities = parsed.capabilities;
  if (
    capabilities.length > MAX_CAPABILITIES ||
    !capabilities.every(
      (capability) =>
        typeof capability === 'string' &&
        capability.length > 0 &&
        capability.length <= MAX_CAPABILITY_LENGTH,
    )
  ) {
    return { ok: false, reason: 'invalid-shape' };
  }
  const unknown = capabilities.filter(
    (capability) => !ASSESSMENT_PACKAGE_CAPABILITIES.includes(capability),
  );
  if (unknown.length) {
    return { ok: false, reason: 'capability-unsupported', details: { unknown } };
  }
  if (!ASSESSMENT_PACKAGE_CAPABILITIES.every((capability) => capabilities.includes(capability))) {
    return { ok: false, reason: 'invalid-shape' };
  }
  return null;
}
