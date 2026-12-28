/**
 * @file core/combined-assessment-contract.js
 * @module core/combined-assessment-contract
 *
 * Small contract boundary for full assessment JSON import/export.
 * The broad adapter still orchestrates DOM/runtime restore, but schema/type
 * validation lives here so the contract can be tested independently.
 */

import {
  COMBINED_ASSESSMENT_CAPABILITIES,
  COMBINED_ASSESSMENT_EXPORT_TYPE,
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../contracts.js';
import { parseSchemaVersion, compareSchemaVersion } from './schema-migration.js';
import {
  IMPORT_ERROR_CODES,
  APP_FILE_KINDS,
  detectAppFileKind,
  formatMegabytes,
  primaryImportErrorCode,
} from './import/import-error-taxonomy.js';
import { MODULE_STATE_JSON_TOTAL_MAX_BYTES } from './module-state-json-size-policy.js';

// The export writes any assessment that can be stored (24 MB), so the import reads it as well.
export const COMBINED_ASSESSMENT_IMPORT_MAX_BYTES = MODULE_STATE_JSON_TOTAL_MAX_BYTES;
/** The limit for messages, in MB. */
export const COMBINED_ASSESSMENT_IMPORT_MAX_MB = formatMegabytes(
  COMBINED_ASSESSMENT_IMPORT_MAX_BYTES,
);
// Version of the stored measure register slice (`measures`).
export const MEASURES_SCHEMA_VERSION = 1;

const STATE_PAYLOAD_KEYS = Object.freeze([
  'system',
  'project',
  'assessments',
  'threats',
  'summary',
  'compare',
  'gdpr',
  'fria',
  'euAiAct',
  'aiact',
  'euResult',
  'aiLifecycle',
  'evidence',
  'versioning',
  'customThreats',
  'massnTrack',
  'measures',
  'baseCatalog',
  'threatCatalog',
  'threatProfileSelection',
  'threatProfileState',
  'oversight',
]);

/**
 * Assessment-module ownership of the combined-payload state slices: which
 * module a slice belongs to, for the module manifest of a backup and the
 * module-wise restore of a recovery. Cross-module slices (`measures`,
 * `massnTrack`, `versioning`, `system`, `project`) are deliberately unlisted.
 */
export const MODULE_STATE_PAYLOAD_KEYS = Object.freeze({
  threatAnalysis: Object.freeze([
    'assessments',
    'threats',
    'summary',
    'compare',
    'customThreats',
    'baseCatalog',
    'threatCatalog',
    'threatProfileSelection',
    'threatProfileState',
    'aiLifecycle',
    'oversight',
  ]),
  euAiAct: Object.freeze([
    'euAiAct',
    'aiact',
    'euResult',
    'fria',
    'evidence',
    'euCompliance',
    'euComplianceChecks',
    'euComplianceEvidence',
    'euComplianceCheckOrphans',
    'euComplianceCheckAttestations',
  ]),
  dsgvo: Object.freeze(['gdpr']),
});

function meaningfulSlice(value) {
  const pending = [value];
  const seen = new WeakSet();
  let budget = 100_000;
  while (pending.length) {
    if (--budget < 0) return true; // malformed/excessive input is never "empty"
    const item = pending.pop();
    if (item == null || item === '') continue;
    if (typeof item !== 'object') return true; // false/zero can be real answers
    if (seen.has(item)) return true;
    seen.add(item);
    const values = Object.values(item);
    if (values.length + pending.length > budget) return true;
    for (const child of values) pending.push(child);
  }
  return false;
}

const omit = (value, keys) =>
  Object.fromEntries(Object.entries(asObject(value)).filter(([key]) => !keys.includes(key)));

/** Exclude only known mechanical metadata/defaults, not unknown user fields. */
function moduleSliceHasContent(key, value) {
  if (key === 'fria') {
    const candidate = omit(value, [
      'updatedAt',
      'dsfaComplement',
      'dataProtectionImpactAssessment',
    ]);
    return (
      value?.dsfaComplement === true ||
      meaningfulSlice(candidate) ||
      meaningfulSlice(omit(value?.dataProtectionImpactAssessment, ['schemaVersion']))
    );
  }
  if (key === 'euAiAct' || key === 'aiact') {
    const candidate = omit(value, [
      'complianceKeySchemaVersion',
      'complianceAttestationSchemaVersion',
      'complianceCheckMigration',
    ]);
    const migration = asObject(value?.complianceCheckMigration);
    return (
      meaningfulSlice(candidate) ||
      Number(migration.mappedCount || 0) !== 0 ||
      Number(migration.reviewCount || 0) !== 0 ||
      meaningfulSlice(omit(migration, ['from', 'to', 'mappedCount', 'reviewCount']))
    );
  }
  if (key === 'threatProfileSelection' || key === 'threatProfileState') {
    const candidate = omit(value, [
      'schemaVersion',
      'version',
      'source',
      'sourceCatalog',
      'updatedAt',
      'appliedAt',
      'applied',
      'selection',
    ]);
    const selection = asObject(value?.selection);
    return (
      value?.applied === true ||
      selection.applied === true ||
      selection.reviewAcknowledged === true ||
      meaningfulSlice(candidate) ||
      meaningfulSlice(omit(selection, ['applied', 'appliedAt', 'reviewAcknowledged']))
    );
  }
  return meaningfulSlice(value);
}

/** Which assessment modules have meaningful data in a combined payload. */
export function detectCombinedAssessmentModules(value) {
  const data = asObject(value);
  const detected = {};
  for (const [moduleKey, keys] of Object.entries(MODULE_STATE_PAYLOAD_KEYS)) {
    detected[moduleKey] = keys.some(
      (key) =>
        Object.prototype.hasOwnProperty.call(data, key) && moduleSliceHasContent(key, data[key]),
    );
  }
  return detected;
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function readCombinedAssessmentExportType(blob) {
  const data = asObject(blob);
  const type = data.exportType ?? asObject(data.format).exportType ?? '';
  return typeof type === 'string' ? type.trim() : '';
}

export function serializedCombinedAssessmentLength(value) {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function isCombinedAssessmentPayload(value) {
  return readCombinedAssessmentExportType(value) === COMBINED_ASSESSMENT_EXPORT_TYPE;
}

/**
 * Envelope flag of a runtime-state export written under the restart lock of
 * the portfolio: the state may mix two assessments.
 * Readers name that before the content lands in an assessment (analysis
 * import: confirmation; recovery dialog: warning).
 */
export const COMBINED_RESTART_LOCK_EXPORT_FLAG = 'restartLockExport';

/** True for a combined file exported under the restart lock. */
export function isRestartLockRuntimeExport(value) {
  return asObject(value)[COMBINED_RESTART_LOCK_EXPORT_FLAG] === true;
}

/**
 * Reader-requirement envelope of a Combined JSON file written by this build.
 * Callers spread it next to exportType/schemaVersion.
 */
export function combinedAssessmentReaderEnvelope() {
  return {
    minReaderVersion: COMBINED_ASSESSMENT_MIN_READER_VERSION,
    capabilities: [...COMBINED_ASSESSMENT_CAPABILITIES],
  };
}

/**
 * Reader envelope for a working document of this build. The interface keeps
 * `schemaVersion` of an imported file in its document but drops the file
 * envelope (`minReaderVersion`, `capabilities`). Before an export the document
 * goes through the validated restore again, which requires both for a
 * versioned payload. Adds the envelope of this build only where a document of
 * the current schema lacks it; everything else stays unchanged. Returns a new
 * object when it changes something.
 */
export function ensureWorkingDocumentReaderEnvelope(blob) {
  if (!blob || typeof blob !== 'object' || Array.isArray(blob)) return blob;
  if (String(blob.schemaVersion ?? '') !== COMBINED_ASSESSMENT_SCHEMA_VERSION) return blob;
  const has = (key) => Object.prototype.hasOwnProperty.call(blob, key);
  if (has('minReaderVersion') && has('capabilities')) return blob;
  const envelope = combinedAssessmentReaderEnvelope();
  return {
    ...blob,
    ...(has('minReaderVersion') ? {} : { minReaderVersion: envelope.minReaderVersion }),
    ...(has('capabilities') ? {} : { capabilities: envelope.capabilities }),
  };
}

// Slices that can carry threat axes (`number | null`) and therefore need a
// reader that understands threat-assessment-state.v1.
const THREAT_AXIS_CARRIER_KEYS = Object.freeze(['assessments', 'threats', 'compare']);

/**
 * Stamp an assessment storage cell (autosave blob) with the Combined reader
 * requirements. Every recovery container (full backup, raw recovery, startup
 * recovery, portfolio snapshot, analysis-version file) wraps these cells
 * byte-exact. Cells without threat slices stay unchanged; a cell that already
 * declares a newer schema is never relabelled downwards. Returns a new object.
 */
export function stampAssessmentStateReaderEnvelope(blob) {
  if (!blob || typeof blob !== 'object' || Array.isArray(blob)) return blob;
  if (!THREAT_AXIS_CARRIER_KEYS.some((key) => Object.prototype.hasOwnProperty.call(blob, key))) {
    return blob;
  }
  const declared = parseSchemaVersion(blob.schemaVersion == null ? '' : String(blob.schemaVersion));
  const current = parseSchemaVersion(COMBINED_ASSESSMENT_SCHEMA_VERSION);
  if (declared && current && compareSchemaVersion(declared, current) > 0) return blob;
  return {
    ...blob,
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    ...combinedAssessmentReaderEnvelope(),
  };
}

/**
 * Fail-closed reader-requirement check. A versioned payload must declare
 * `minReaderVersion` and `capabilities`; a declared minimum reader above this
 * build, an unknown capability or a missing required capability blocks the
 * import instead of silently reading `null` axes as 0.
 */
function validateReaderRequirements(data, schemaVersion, add) {
  const requiresDeclaration = Boolean(schemaVersion);
  const declaresMinReader = Object.prototype.hasOwnProperty.call(data, 'minReaderVersion');
  const declaresCapabilities = Object.prototype.hasOwnProperty.call(data, 'capabilities');
  if (requiresDeclaration && !declaresMinReader) {
    add(
      IMPORT_ERROR_CODES.SCHEMA_INVALID,
      'Combined assessment schema ' + schemaVersion + ' requires minReaderVersion.',
    );
  }
  if (requiresDeclaration && !declaresCapabilities) {
    add(
      IMPORT_ERROR_CODES.SCHEMA_INVALID,
      'Combined assessment schema ' + schemaVersion + ' requires capabilities.',
    );
  }
  if (declaresMinReader) {
    const minReader = parseSchemaVersion(
      typeof data.minReaderVersion === 'string' ? data.minReaderVersion : '',
    );
    const current = parseSchemaVersion(COMBINED_ASSESSMENT_SCHEMA_VERSION);
    if (!minReader) {
      add(
        IMPORT_ERROR_CODES.SCHEMA_INVALID,
        'Combined assessment minReaderVersion must be a version string.',
      );
    } else if (compareSchemaVersion(minReader, current) > 0) {
      add(
        IMPORT_ERROR_CODES.FUTURE_VERSION,
        `Combined assessment requires reader version ${data.minReaderVersion} (supported ${COMBINED_ASSESSMENT_SCHEMA_VERSION}). Update riskfant to import it.`,
        { version: String(data.minReaderVersion) },
      );
    }
  }
  if (declaresCapabilities) {
    if (!Array.isArray(data.capabilities)) {
      add(IMPORT_ERROR_CODES.SCHEMA_INVALID, 'Combined assessment capabilities must be an array.');
      return;
    }
    for (const capability of data.capabilities) {
      if (
        typeof capability !== 'string' ||
        !COMBINED_ASSESSMENT_CAPABILITIES.includes(capability)
      ) {
        // A capability this build does not know comes from a newer writer.
        add(
          IMPORT_ERROR_CODES.FUTURE_VERSION,
          `Unsupported combined assessment capability: ${String(capability)}`,
          {
            version: typeof data.schemaVersion === 'string' ? data.schemaVersion : '',
            capability: String(capability),
          },
        );
      }
    }
    if (requiresDeclaration) {
      for (const capability of COMBINED_ASSESSMENT_CAPABILITIES) {
        if (!data.capabilities.includes(capability)) {
          add(
            IMPORT_ERROR_CODES.SCHEMA_INVALID,
            `Combined assessment capabilities must declare ${capability}.`,
          );
        }
      }
    }
  }
}

const isPlainRecord = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function hasAssessmentStatePayload(value) {
  const data = asObject(value);
  return STATE_PAYLOAD_KEYS.some((key) => Object.prototype.hasOwnProperty.call(data, key));
}

export function validateCombinedAssessmentPayload(value, options = {}) {
  const allowUntyped = options.allowUntyped !== false;
  const requirePayload = options.requirePayload !== false;
  // A file that replaces an assessment must bring one: a single foreign key such as `project` or
  // `system` is no assessment.
  const requireAssessments = options.requireAssessments === true;
  // errors[] carries English diagnostic texts (tests and logs match them);
  // issues[] carries the same findings with a typed import code.
  const errors = [];
  const issues = [];
  const warnings = [];
  const add = (code, message, params) => {
    errors.push(message);
    issues.push(params ? { code, message, params } : { code, message });
  };
  const result = (extra) => {
    const primaryCode = primaryImportErrorCode(issues.map((issue) => issue.code));
    const primary = issues.find((issue) => issue.code === primaryCode);
    return {
      valid: errors.length === 0,
      errors,
      issues,
      primaryCode,
      primaryParams: primary?.params ? { ...primary.params } : {},
      warnings,
      ...extra,
    };
  };

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    add(IMPORT_ERROR_CODES.WRONG_FORMAT, 'Combined assessment import must be a JSON object.', {
      kind: detectAppFileKind(value),
    });
    return result({ exportType: '', untyped: false });
  }

  const serializedLength = Number.isFinite(options.serializedLength)
    ? Number(options.serializedLength)
    : serializedCombinedAssessmentLength(value);
  if (serializedLength > COMBINED_ASSESSMENT_IMPORT_MAX_BYTES) {
    add(
      IMPORT_ERROR_CODES.TOO_LARGE,
      `Combined assessment import exceeds the maximum supported size of ${COMBINED_ASSESSMENT_IMPORT_MAX_MB} MB.`,
      { maxMb: COMBINED_ASSESSMENT_IMPORT_MAX_MB },
    );
  }

  const exportType = readCombinedAssessmentExportType(value);
  const kind = detectAppFileKind(value);
  if (exportType && exportType !== COMBINED_ASSESSMENT_EXPORT_TYPE) {
    add(
      IMPORT_ERROR_CODES.WRONG_FORMAT,
      `Unsupported combined assessment import type: ${exportType}`,
      { kind },
    );
  } else if (!exportType && kind !== APP_FILE_KINDS.COMBINED && kind !== APP_FILE_KINDS.UNKNOWN) {
    // Another application file (project file, portfolio export, catalog,
    // recovery backup) chosen at the combined import: name the right path.
    add(
      IMPORT_ERROR_CODES.WRONG_FORMAT,
      `File is a ${kind} file, not a combined assessment export.`,
      { kind },
    );
  }
  if (requireAssessments && !isPlainRecord(value.assessments) && issues.length === 0) {
    add(
      IMPORT_ERROR_CODES.WRONG_FORMAT,
      'The file holds no threat assessments and is no full export.',
      { kind: APP_FILE_KINDS.UNKNOWN, expected: APP_FILE_KINDS.COMBINED },
    );
  }
  if (!exportType && !allowUntyped) {
    add(
      IMPORT_ERROR_CODES.WRONG_FORMAT,
      `Missing combined assessment export type: ${COMBINED_ASSESSMENT_EXPORT_TYPE}`,
      { kind },
    );
  }

  // An untyped payload is an assessment storage cell of this build; it shares
  // the schema axis of the typed export. Readers accept exactly the current
  // schema: a newer one comes from a newer writer, any other one is unsupported.
  const schemaVersion = asObject(value).schemaVersion || '';
  const isCombinedOrCell = !exportType || exportType === COMBINED_ASSESSMENT_EXPORT_TYPE;
  if (isCombinedOrCell && schemaVersion && schemaVersion !== COMBINED_ASSESSMENT_SCHEMA_VERSION) {
    const incoming = parseSchemaVersion(schemaVersion);
    const current = parseSchemaVersion(COMBINED_ASSESSMENT_SCHEMA_VERSION);
    if (incoming && current && compareSchemaVersion(incoming, current) > 0) {
      add(
        IMPORT_ERROR_CODES.FUTURE_VERSION,
        `Combined assessment was exported by a newer app version (schema ${schemaVersion}, supported ${COMBINED_ASSESSMENT_SCHEMA_VERSION}). Update riskfant to import it.`,
        { version: String(schemaVersion) },
      );
    } else {
      add(
        IMPORT_ERROR_CODES.SCHEMA_INVALID,
        `Unsupported combined assessment schema version: ${schemaVersion} (supported ${COMBINED_ASSESSMENT_SCHEMA_VERSION}).`,
      );
    }
  }

  validateReaderRequirements(asObject(value), schemaVersion, add);

  const measures = asObject(asObject(value).measures);
  if (
    Object.prototype.hasOwnProperty.call(measures, 'schemaVersion') &&
    measures.schemaVersion !== MEASURES_SCHEMA_VERSION
  ) {
    add(
      IMPORT_ERROR_CODES.SCHEMA_INVALID,
      `Unsupported measure register schema version: ${String(measures.schemaVersion)} (supported ${MEASURES_SCHEMA_VERSION}).`,
    );
  }

  const hasPayload = hasAssessmentStatePayload(value);
  if (requirePayload && !hasPayload) {
    add(
      IMPORT_ERROR_CODES.SCHEMA_INVALID,
      'Combined assessment import does not contain assessment state payload.',
    );
  }

  return result({
    exportType,
    schemaVersion,
    untyped: !exportType,
    hasPayload,
  });
}

// ─── User content of an open assessment (replace guard) ─────────────────

function nonEmptyText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function hasAnyEntries(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value).length > 0;
  return false;
}

const AXIS_KEYS = Object.freeze(['lto', 'vf', 's']);

function axisSet(value) {
  const axes = asObject(value);
  return AXIS_KEYS.some((key) => axes[key] !== null && axes[key] !== undefined && axes[key] !== '');
}

/** One threat evaluation carries a user decision or text. */
function threatEntryHasContent(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.relevant !== null && entry.relevant !== undefined) return true;
  if (entry.s !== null && entry.s !== undefined && entry.s !== '') return true;
  if (axisSet(entry.brutto) || axisSet(entry.netto)) return true;
  if (
    nonEmptyText(entry.begruendung) ||
    nonEmptyText(entry.neinBegruendung) ||
    nonEmptyText(entry.justification) ||
    nonEmptyText(entry.notes)
  ) {
    return true;
  }
  if (hasAnyEntries(entry.plannedItems)) return true;
  const modelValues = asObject(entry.modelValues);
  return Object.values(modelValues).some((slice) => meaningfulSlice(slice));
}

function gdprHasContent(gdpr) {
  const data = asObject(gdpr);
  return (
    hasAnyEntries(data.restorePoints) ||
    [data.answers, data.a, data.sectionAnswers, data.comments, data.c].some((slice) =>
      meaningfulSlice(slice),
    )
  );
}

function euAiActHasContent(blob) {
  const data = asObject(blob);
  const aiact = asObject(data.euAiAct ?? data.aiact ?? data.euResult);
  if (
    meaningfulSlice(aiact.answers) ||
    meaningfulSlice(aiact.classificationQuestions) ||
    meaningfulSlice(asObject(aiact.flowchart).answers) ||
    hasAnyEntries(aiact.answerPath) ||
    nonEmptyText(aiact.riskClassification) ||
    nonEmptyText(aiact.classification)
  ) {
    return true;
  }
  const checks = [data.euComplianceChecks, data.euCompliance, data.complianceChecks];
  if (checks.some((slice) => Object.values(asObject(slice)).some((value) => value === true))) {
    return true;
  }
  return [data.complianceEvidence, data.euComplianceEvidence].some((slice) =>
    meaningfulSlice(slice),
  );
}

/**
 * Which parts of an assessment blob (autosave / combined payload, also a
 * partial one) hold user content. Pure; the blob is never mutated.
 * @param {object} blob
 * @returns {{ system: boolean, threats: boolean, measures: boolean, gdpr: boolean, euAiAct: boolean, fria: boolean }}
 */
export function assessmentContentSlices(blob) {
  const data = asObject(blob);
  const system = { ...asObject(data.project), ...asObject(data.system) };
  const assessments = asObject(data.assessments);
  const threatsSlice = asObject(data.threats);
  return {
    system: nonEmptyText(system.name) || nonEmptyText(system.description),
    threats:
      Object.values(assessments).some(threatEntryHasContent) ||
      Object.values(threatsSlice).some(threatEntryHasContent) ||
      hasAnyEntries(data.customThreats),
    measures: hasAnyEntries(asObject(data.measures).items) || hasAnyEntries(data.massnTrack),
    gdpr: gdprHasContent(data.gdpr),
    euAiAct: euAiActHasContent(data),
    fria: Object.prototype.hasOwnProperty.call(data, 'fria')
      ? moduleSliceHasContent('fria', data.fria)
      : false,
  };
}

/**
 * True when the open assessment holds anything a user entered: system name or
 * description, threat evaluations or justifications, custom threats,
 * measures, GDPR or EU AI Act answers, FRIA. A fresh profile is empty, so an
 * import there replaces nothing and needs no confirmation.
 * @param {object} blob buildAutosaveBlob() or a combined payload
 * @returns {boolean}
 */
export function assessmentHasUserContent(blob) {
  return Object.values(assessmentContentSlices(blob)).some(Boolean);
}
