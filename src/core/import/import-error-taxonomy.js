/**
 * @file core/import/import-error-taxonomy.js
 * @module core/import/import-error-taxonomy
 *
 * Typed contract for import failures.
 *
 * Every file import of the application (combined assessment JSON, EU AI Act
 * state, GDPR state, threat catalog, comparison baseline, project file) maps
 * its failure onto one code of IMPORT_ERROR_CODES. The UI renders the code
 * through importErrorMessage() as a localized message plus a hint on what to
 * do next. English validation details go to the console only, never into a
 * German toast.
 *
 * Pure ESM without DOM access: testable in Node.
 */

import { compareSchemaVersion, parseSchemaVersion } from '../schema-migration.js';

export const IMPORT_ERROR_CODES = Object.freeze({
  READ_FAILED: 'read-failed',
  TOO_LARGE: 'too-large',
  NOT_JSON: 'not-json',
  WRONG_FORMAT: 'wrong-format',
  FUTURE_VERSION: 'unsupported-future-version',
  SCHEMA_INVALID: 'schema-invalid',
  INTEGRITY_FAILED: 'integrity-failed',
  INCOMPATIBLE_MODEL: 'incompatible-model',
  PERSISTENCE_FAILED: 'persistence-failed',
  RECOVERY_REQUIRED: 'recovery-required',
  CANCELLED: 'cancelled',
});

const CODE_SET = new Set(Object.values(IMPORT_ERROR_CODES));

/**
 * Fixed priority: the first code of this list that applies to a failure is
 * the one the user sees. A file from a newer version that also lacks fields
 * is reported as "newer version", not as a schema error.
 */
export const IMPORT_ERROR_PRIORITY = Object.freeze([
  IMPORT_ERROR_CODES.TOO_LARGE,
  IMPORT_ERROR_CODES.NOT_JSON,
  IMPORT_ERROR_CODES.READ_FAILED,
  IMPORT_ERROR_CODES.WRONG_FORMAT,
  IMPORT_ERROR_CODES.FUTURE_VERSION,
  IMPORT_ERROR_CODES.INTEGRITY_FAILED,
  IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
  IMPORT_ERROR_CODES.SCHEMA_INVALID,
  IMPORT_ERROR_CODES.RECOVERY_REQUIRED,
  IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  IMPORT_ERROR_CODES.CANCELLED,
]);

/** i18n key segment of each code: importError.<segment>.message / .hint */
export const IMPORT_ERROR_I18N_SEGMENTS = Object.freeze({
  'read-failed': 'readFailed',
  'too-large': 'tooLarge',
  'not-json': 'notJson',
  'wrong-format': 'wrongFormat',
  'unsupported-future-version': 'futureVersion',
  'schema-invalid': 'schemaInvalid',
  'integrity-failed': 'integrityFailed',
  'incompatible-model': 'incompatibleModel',
  'persistence-failed': 'persistenceFailed',
  'recovery-required': 'recoveryRequired',
  cancelled: 'cancelled',
});

/** Kinds of application files detectAppFileKind() recognizes. */
export const APP_FILE_KINDS = Object.freeze({
  COMBINED: 'combined',
  RKF_PROJECT: 'rkf-project',
  PORTFOLIO_EXPORT: 'portfolio-export',
  ASSESSMENT_PACKAGE: 'assessment-package',
  EU_AI_ACT_STATE: 'eu-ai-act-state',
  GDPR_STATE: 'gdpr-state',
  THREAT_CATALOG: 'threat-catalog',
  RECOVERY_BACKUP: 'recovery-backup',
  AI_PROPOSALS: 'ai-proposals',
  SBOM: 'sbom',
  VEX: 'vex',
  UNKNOWN: 'unknown',
});

/**
 * Supply-chain evidence files of the delivery package (SBOM.cdx.json,
 * VEX.cdx.json). They are recognized so the user gets "this is the SBOM of
 * the delivery package" instead of a structure error, but no import path
 * accepts them.
 */
export const NON_IMPORTABLE_FILE_KINDS = Object.freeze(
  new Set([APP_FILE_KINDS.SBOM, APP_FILE_KINDS.VEX]),
);

/** i18n key segment of each kind: importError.kind.<segment> / importError.route.<segment> */
export const APP_FILE_KIND_I18N_SEGMENTS = Object.freeze({
  combined: 'combined',
  'rkf-project': 'rkfProject',
  'portfolio-export': 'portfolioExport',
  'assessment-package': 'assessmentPackage',
  'eu-ai-act-state': 'euAiActState',
  'gdpr-state': 'gdprState',
  'threat-catalog': 'threatCatalog',
  'recovery-backup': 'recoveryBackup',
  'ai-proposals': 'aiProposals',
  sbom: 'sbom',
  vex: 'vex',
  unknown: 'unknown',
});

const COMBINED_EXPORT_TYPE = 'riskfant-combined-assessment';
const RKF_PROJECT_FORMAT = 'rkf-project';
const AI_PROPOSALS_FORMAT = 'riskfant-proposals';
const EU_AI_ACT_STATE_EXPORT_TYPE = 'eu-ai-act-state';
const GDPR_STATE_EXPORT_TYPE = 'dsgvo-state';
const ASSESSMENT_PACKAGE_EXPORT_TYPES = Object.freeze([
  'riskfant-assessment-package',
  'riskfant-assessment-vault',
]);
const ASSESSMENT_PACKAGE_FORMAT_PREFIXES = Object.freeze([
  'riskfant.assessment-package.',
  'riskfant.vault.',
]);
// Rescue format of the IndexedDB repository; its name is a storage-boundary
// marker (scripts/assessment-storage-markers.mjs).
const REPOSITORY_RECOVERY_FORMATS = ['riskfant.offline-repository-recovery.v1'];
const RECOVERY_BACKUP_FORMATS = Object.freeze([
  'riskfant-assessment-backup',
  ...REPOSITORY_RECOVERY_FORMATS,
]);
// Same list as STATE_PAYLOAD_KEYS in combined-assessment-contract.js, kept
// local so this module stays free of contract imports (no cycle).
const ASSESSMENT_STATE_KEYS = Object.freeze([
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
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringField(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function looksLikeCatalogThreat(entry) {
  return (
    isPlainObject(entry) &&
    (typeof entry.id === 'string' || Number.isFinite(entry.number)) &&
    (typeof entry.phaseId === 'string' ||
      typeof entry.phase === 'string' ||
      typeof entry.nameKey === 'string' ||
      typeof entry.name === 'string')
  );
}

/**
 * Recognize the kind of an application file from its envelope, independent
 * of the import path the user chose. Used to say "this is a project file,
 * import it via ..." instead of a schema error.
 * @param {unknown} value parsed JSON
 * @returns {string} one of APP_FILE_KINDS
 */
export function detectAppFileKind(value) {
  if (Array.isArray(value)) {
    return value.length > 0 && value.every(looksLikeCatalogThreat)
      ? APP_FILE_KINDS.THREAT_CATALOG
      : APP_FILE_KINDS.UNKNOWN;
  }
  if (!isPlainObject(value)) return APP_FILE_KINDS.UNKNOWN;
  if (stringField(value.bomFormat).toLowerCase() === 'cyclonedx') {
    return Array.isArray(value.vulnerabilities) && value.vulnerabilities.length > 0
      ? APP_FILE_KINDS.VEX
      : APP_FILE_KINDS.SBOM;
  }
  if (stringField(value.spdxVersion).startsWith('SPDX-')) return APP_FILE_KINDS.SBOM;
  const nestedFormat = isPlainObject(value.format) ? value.format : {};
  const exportType = stringField(value.exportType) || stringField(nestedFormat.exportType);
  const format = stringField(value.format);

  if (exportType === COMBINED_EXPORT_TYPE) return APP_FILE_KINDS.COMBINED;
  if (format === RKF_PROJECT_FORMAT) return APP_FILE_KINDS.RKF_PROJECT;
  if (format === AI_PROPOSALS_FORMAT) return APP_FILE_KINDS.AI_PROPOSALS;
  if (exportType === EU_AI_ACT_STATE_EXPORT_TYPE) return APP_FILE_KINDS.EU_AI_ACT_STATE;
  if (exportType === GDPR_STATE_EXPORT_TYPE) return APP_FILE_KINDS.GDPR_STATE;
  if (
    ASSESSMENT_PACKAGE_EXPORT_TYPES.includes(exportType) ||
    ASSESSMENT_PACKAGE_FORMAT_PREFIXES.some((prefix) => format.startsWith(prefix))
  ) {
    return APP_FILE_KINDS.ASSESSMENT_PACKAGE;
  }
  if (RECOVERY_BACKUP_FORMATS.includes(format)) return APP_FILE_KINDS.RECOVERY_BACKUP;
  if (
    typeof value.schemaVersion === 'number' &&
    typeof value.checksum === 'string' &&
    isPlainObject(value.project) &&
    isPlainObject(value.snapshot)
  ) {
    return APP_FILE_KINDS.PORTFOLIO_EXPORT;
  }
  if (
    Array.isArray(value.threats) &&
    !Object.prototype.hasOwnProperty.call(value, 'assessments') &&
    !Object.prototype.hasOwnProperty.call(value, 'system')
  ) {
    return APP_FILE_KINDS.THREAT_CATALOG;
  }
  if (ASSESSMENT_STATE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(value, key))) {
    // Combined/autosave working document shape without exportType.
    return APP_FILE_KINDS.COMBINED;
  }
  return APP_FILE_KINDS.UNKNOWN;
}

/**
 * Kind of a state file (full export, EU AI Act state, GDPR state) as the file itself declares it.
 * Every state file of the application carries its export type; a file that merely shares a field
 * such as `gdpr` or `answers` with them is UNKNOWN.
 * @param {unknown} value parsed JSON
 * @returns {string} one of APP_FILE_KINDS
 */
export function declaredAppFileKind(value) {
  const kind = detectAppFileKind(value);
  const declared = stringField(value?.exportType) || stringField(value?.format?.exportType);
  return kind === APP_FILE_KINDS.COMBINED && declared !== COMBINED_EXPORT_TYPE
    ? APP_FILE_KINDS.UNKNOWN
    : kind;
}

/**
 * Is the file from a newer application version than this build can read?
 * Independent of exportType: a file without exportType that declares schema
 * 99.0 is a newer file, not a schema error.
 * @param {unknown} value parsed JSON
 * @param {{ supportedSchema: string, supportedReader?: string }} options
 * @returns {{ future: boolean, schemaVersion: string, minReaderVersion: string, supported: string }}
 */
export function detectFutureVersion(value, { supportedSchema, supportedReader } = {}) {
  const data = isPlainObject(value) ? value : {};
  const schemaVersion = data.schemaVersion == null ? '' : String(data.schemaVersion);
  const minReaderVersion = typeof data.minReaderVersion === 'string' ? data.minReaderVersion : '';
  const supported = parseSchemaVersion(supportedSchema);
  const supportedReaderVersion = parseSchemaVersion(supportedReader || supportedSchema);
  const incoming = parseSchemaVersion(schemaVersion);
  const minReader = parseSchemaVersion(minReaderVersion);
  const newerMajor = Boolean(incoming && supported && incoming.major > supported.major);
  const newerReader = Boolean(
    minReader &&
    supportedReaderVersion &&
    compareSchemaVersion(minReader, supportedReaderVersion) > 0,
  );
  return {
    future: newerMajor || newerReader,
    schemaVersion,
    minReaderVersion,
    supported: String(supportedSchema || ''),
  };
}

function utf8ByteLength(text) {
  const value = String(text ?? '');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).length;
  return value.length;
}

/**
 * Parse import text. Never throws.
 * @param {string} text
 * @param {{ maxBytes?: number }} [options]
 * @returns {{ ok: true, value: unknown } | { ok: false, code: string, detail: string }}
 */
export function parseImportText(text, { maxBytes } = {}) {
  if (typeof text !== 'string') {
    return { ok: false, code: IMPORT_ERROR_CODES.READ_FAILED, detail: 'File content is not text.' };
  }
  if (Number.isFinite(maxBytes) && utf8ByteLength(text) > maxBytes) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.TOO_LARGE,
      detail: `File exceeds ${maxBytes} bytes.`,
      params: { maxMb: formatMegabytes(maxBytes) },
    };
  }
  const trimmed = text.replace(/^﻿/, '');
  if (!trimmed.trim()) {
    return { ok: false, code: IMPORT_ERROR_CODES.NOT_JSON, detail: 'File is empty.' };
  }
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch (error) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.NOT_JSON,
      detail: `Invalid JSON: ${error?.message || String(error)}`,
    };
  }
}

export function formatMegabytes(bytes) {
  const mb = Number(bytes) / (1024 * 1024);
  if (!Number.isFinite(mb) || mb <= 0) return '';
  return Number.isInteger(mb) ? String(mb) : String(Math.round(mb * 10) / 10);
}

/**
 * Size and readability check before the file is read at all.
 * @param {{ size?: number } | null | undefined} file
 * @param {{ maxBytes?: number }} [options]
 * @returns {{ ok: true } | { ok: false, code: string, detail: string, params?: object }}
 */
export function preflightImportFile(file, { maxBytes } = {}) {
  if (!file || typeof file !== 'object') {
    return { ok: false, code: IMPORT_ERROR_CODES.READ_FAILED, detail: 'No file selected.' };
  }
  const size = Number(file.size);
  if (Number.isFinite(maxBytes) && Number.isFinite(size) && size > maxBytes) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.TOO_LARGE,
      detail: `File exceeds ${maxBytes} bytes (got ${size}).`,
      params: { maxMb: formatMegabytes(maxBytes) },
    };
  }
  return { ok: true };
}

/** Highest-priority code of a list (unknown codes rank last). */
export function primaryImportErrorCode(codes) {
  const list = Array.from(codes || []).filter((code) => CODE_SET.has(code));
  if (!list.length) return '';
  return list.sort(
    (a, b) => IMPORT_ERROR_PRIORITY.indexOf(a) - IMPORT_ERROR_PRIORITY.indexOf(b),
  )[0];
}

// Reasons thrown by importCombinedAssessmentPayloadTransactional() and the
// typed reasons of the portfolio / assessment-package import paths.
const REASON_CODES = Object.freeze({
  'combined-import-persistence-failed': IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  'combined-import-baseline-save-failed': IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  'combined-import-checkpoint-failed': IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  'combined-import-baseline-invalid': IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  'combined-import-autosave-protected': IMPORT_ERROR_CODES.PERSISTENCE_FAILED,
  'combined-import-rollback-failed': IMPORT_ERROR_CODES.RECOVERY_REQUIRED,
  'combined-import-invalid': IMPORT_ERROR_CODES.SCHEMA_INVALID,
  'rollback-failed': IMPORT_ERROR_CODES.RECOVERY_REQUIRED,
  // Portfolio export / assessment package (src/portfolio/*)
  'not-json': IMPORT_ERROR_CODES.NOT_JSON,
  'wrong-format': IMPORT_ERROR_CODES.WRONG_FORMAT,
  'schema-newer': IMPORT_ERROR_CODES.FUTURE_VERSION,
  'reader-newer': IMPORT_ERROR_CODES.FUTURE_VERSION,
  'schema-unknown': IMPORT_ERROR_CODES.SCHEMA_INVALID,
  'schema-mismatch': IMPORT_ERROR_CODES.SCHEMA_INVALID,
  'capability-unsupported': IMPORT_ERROR_CODES.FUTURE_VERSION,
  'checksum-fail': IMPORT_ERROR_CODES.INTEGRITY_FAILED,
  'size-limit': IMPORT_ERROR_CODES.TOO_LARGE,
  'invalid-shape': IMPORT_ERROR_CODES.SCHEMA_INVALID,
  'read-failed': IMPORT_ERROR_CODES.READ_FAILED,
  'not-assessment-package': IMPORT_ERROR_CODES.WRONG_FORMAT,
  'not-assessment-vault': IMPORT_ERROR_CODES.WRONG_FORMAT,
  'risk-model-stamp-mismatch': IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
  cancelled: IMPORT_ERROR_CODES.CANCELLED,
});

/** Map a typed reason string of an existing import path onto an import code. */
export function importCodeForReason(reason) {
  const key = String(reason || '');
  return REASON_CODES[key] || '';
}

function issueList(value) {
  return Array.isArray(value) ? value.filter((issue) => issue && CODE_SET.has(issue.code)) : [];
}

/**
 * Classify a failure: a validation result with issues/primaryCode, an Error
 * with `code`/`reason`/`validation`, or a `{ ok:false, code|reason }` result.
 * @returns {{ code: string, detail: string, params: object }}
 */
export function classifyImportFailure(failure) {
  const source = failure && typeof failure === 'object' ? failure : {};
  const detail = String(
    source.detail || source.message || source.errors?.[0] || source.validation?.errors?.[0] || '',
  );
  const params = isPlainObject(source.params) ? { ...source.params } : {};

  if (CODE_SET.has(source.code)) {
    return {
      code: source.code,
      detail,
      params: { ...source.validation?.primaryParams, ...params },
    };
  }
  const validation = isPlainObject(source.validation) ? source.validation : source;
  const issues = issueList(validation.issues);
  // A transaction failure after a valid file (persistence/rollback) wins over
  // the validation it carries: the validation passed.
  const reasonCode = importCodeForReason(source.reason);
  if (
    reasonCode === IMPORT_ERROR_CODES.PERSISTENCE_FAILED ||
    reasonCode === IMPORT_ERROR_CODES.RECOVERY_REQUIRED
  ) {
    return { code: reasonCode, detail, params };
  }
  if (CODE_SET.has(validation.primaryCode)) {
    const primary = issues.find((issue) => issue.code === validation.primaryCode);
    return {
      code: validation.primaryCode,
      detail: primary?.message || detail,
      params: { ...validation.primaryParams, ...primary?.params, ...params },
    };
  }
  if (issues.length) {
    const code = primaryImportErrorCode(issues.map((issue) => issue.code));
    const primary = issues.find((issue) => issue.code === code);
    return { code, detail: primary?.message || detail, params: { ...primary?.params, ...params } };
  }
  if (reasonCode) return { code: reasonCode, detail, params };
  if (source instanceof SyntaxError) return { code: IMPORT_ERROR_CODES.NOT_JSON, detail, params };
  return { code: IMPORT_ERROR_CODES.SCHEMA_INVALID, detail, params };
}

const DEFAULT_TEXTS = Object.freeze({
  prefix: 'Import failed',
  readFailed: {
    message: 'The file could not be read.',
    hint: 'Check that the file is still available and select it again.',
  },
  tooLarge: {
    message: 'The file is larger than the supported maximum of {maxMb} MB.',
    hint: 'Select the original export file of the application.',
  },
  notJson: {
    message: 'The file is not valid JSON.',
    hint: 'Select an unchanged JSON export file of the application.',
  },
  wrongFormat: {
    message: 'The file is {kind}, not the expected file type.',
    hint: 'Import it via {route}.',
  },
  futureVersion: {
    message: 'The file was created by a newer version of the application (schema {version}).',
    hint: 'Update the application to the version that created the file, then import it again.',
  },
  // Variant of futureVersion for an unknown capability: the schema version of
  // such a file can equal this build's, so naming it would be misleading.
  futureCapability: {
    message:
      'The file uses a capability that this version of the application does not know ({capability}).',
    hint: 'Update the application to the version that created the file, then import it again.',
  },
  schemaInvalid: {
    message: 'The file content does not match the expected structure.',
    hint: 'Use an unchanged export of the application.',
  },
  integrityFailed: {
    message: 'The integrity check of the file failed.',
    hint: 'The file was changed or damaged after the export. Use the original export.',
  },
  incompatibleModel: {
    message: 'The file uses a different risk model or threat catalog than this application.',
    hint: 'Import it into an application with the same risk model.',
  },
  // Variant of incompatibleModel (mitigation-ID resolution): the file
  // references threats or mitigations of a newer version of the same catalog.
  newerCatalog: {
    message:
      'The file was created with a newer threat catalog ({catalogVersion}) and contains threats or mitigations that this application does not know yet.',
    hint: 'Update the application to a version with this catalog, then import the file again.',
  },
  persistenceFailed: {
    message: 'The import could not be saved; the previous state remains active.',
    hint: 'Check the available local storage and try again.',
  },
  recoveryRequired: {
    message: 'The import failed and automatic recovery could not be confirmed.',
    hint: 'Stop editing and restore the assessment from a verified backup.',
  },
  cancelled: {
    message: 'The import was cancelled.',
    hint: 'The open assessment remains unchanged.',
  },
});

const DEFAULT_KIND_TEXTS = Object.freeze({
  combined: {
    kind: 'a combined assessment file (JSON)',
    route: '“Project” menu, “Import full export (JSON)”',
  },
  rkfProject: {
    kind: 'a project file (.ai-risk-project.json)',
    route: 'Back up & restore, Import project file',
  },
  portfolioExport: { kind: 'a portfolio project export', route: 'Portfolio, Import project' },
  assessmentPackage: {
    kind: 'an assessment package',
    route: 'Portfolio, Import assessment package',
  },
  euAiActState: {
    kind: 'an EU AI Act state file',
    route: '“Exports & reports”, “Import status file” of the EU AI Act Check',
  },
  gdprState: { kind: 'a GDPR state file', route: '“Exports & reports”, “Import status file” of the GDPR Check' },
  threatCatalog: { kind: 'a threat catalog', route: '“System info”, “Import catalog”' },
  recoveryBackup: { kind: 'a recovery backup', route: 'Back up & restore' },
  aiProposals: { kind: 'a file with AI proposals', route: 'Project, Open AI proposals' },
  sbom: { kind: 'the software bill of materials (SBOM) of the delivery package', route: '' },
  vex: { kind: 'the vulnerability statement (VEX) of the delivery package', route: '' },
  unknown: { kind: 'a file of another type', route: 'the matching import function' },
});

// A file of no known kind, read by an importer that names what it expects (params.expected, an
// APP_FILE_KINDS value): one plain sentence instead of "a file of another type, use the matching import
// function", which pointed to an import function that does not exist.
const EXPECTED_KIND_TEXTS = Object.freeze({
  combined:
    'The file is not a full export of this application. Expected is a JSON file from “Full export (JSON)”.',
  rkfProject:
    'The file is not a project file of this application. Expected is a file ending in .ai-risk-project.json.',
});
// Hint for a file of another known kind when the interface has no such route to name
// (options.routeHint === false): what the importer expects instead.
const EXPECTED_KIND_HINTS = Object.freeze({
  rkfProject: 'Expected is a project file ending in .ai-risk-project.json.',
});

const NOT_IMPORTABLE_HINT =
  'It is supply-chain evidence for checking the delivery and is not imported into the application. Choose an export file of the application.';

/**
 * Localized message with action hint.
 * @param {string} code IMPORT_ERROR_CODES value
 * @param {object} [params] e.g. { kind, version, maxMb }
 * @param {(key: string, fallback: string, params?: object) => string} [tr]
 * @param {{ prefix?: string|false }} [options] prefix override, false = none
 * @returns {string}
 */
export function importErrorMessage(code, params = {}, tr, options = {}) {
  const translate =
    typeof tr === 'function'
      ? tr
      : (_key, fallback, values = {}) =>
          String(fallback).replace(/\{(\w+)\}/g, (match, name) =>
            values[name] !== undefined ? String(values[name]) : match,
          );
  const values = { ...params };
  const baseSegment =
    IMPORT_ERROR_I18N_SEGMENTS[code] || IMPORT_ERROR_I18N_SEGMENTS['schema-invalid'];
  // An unknown capability names the capability, not the (possibly current)
  // schema version of the file.
  // A file of a newer catalogue version asks for an update instead of naming
  // a model mismatch.
  const segment =
    code === IMPORT_ERROR_CODES.FUTURE_VERSION && values.capability
      ? 'futureCapability'
      : code === IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL && values.reason === 'newer-catalog'
        ? 'newerCatalog'
        : baseSegment;
  const texts = DEFAULT_TEXTS[segment];
  let notImportable = false;
  if (code === IMPORT_ERROR_CODES.WRONG_FORMAT) {
    notImportable = NON_IMPORTABLE_FILE_KINDS.has(values.kind);
    const kindSegment = APP_FILE_KIND_I18N_SEGMENTS[values.kind] || 'unknown';
    const kindTexts = DEFAULT_KIND_TEXTS[kindSegment];
    values.kind = translate(`importError.kind.${kindSegment}`, kindTexts.kind);
    if (!notImportable) {
      values.route = translate(`importError.route.${kindSegment}`, kindTexts.route);
    }
  }
  const expectedSegment =
    code === IMPORT_ERROR_CODES.WRONG_FORMAT &&
    (APP_FILE_KIND_I18N_SEGMENTS[params.kind] || 'unknown') === 'unknown'
      ? APP_FILE_KIND_I18N_SEGMENTS[params.expected]
      : '';
  if (expectedSegment && EXPECTED_KIND_TEXTS[expectedSegment]) {
    const expectedPrefix =
      options.prefix === false
        ? ''
        : options.prefix || translate('importError.prefix', DEFAULT_TEXTS.prefix);
    const text = translate(
      `importError.expected.${expectedSegment}`,
      EXPECTED_KIND_TEXTS[expectedSegment],
    );
    return expectedPrefix ? `${expectedPrefix}: ${text}` : text;
  }
  if (code === IMPORT_ERROR_CODES.FUTURE_VERSION && !values.version) values.version = '?';
  if (code === IMPORT_ERROR_CODES.TOO_LARGE && !values.maxMb) values.maxMb = '?';
  if (segment === 'newerCatalog' && !values.catalogVersion) values.catalogVersion = '?';
  const message = translate(`importError.${segment}.message`, texts.message, values);
  const expectedHintSegment =
    code === IMPORT_ERROR_CODES.WRONG_FORMAT && options.routeHint === false
      ? APP_FILE_KIND_I18N_SEGMENTS[params.expected]
      : '';
  const hint =
    expectedHintSegment && EXPECTED_KIND_HINTS[expectedHintSegment] && !notImportable
      ? translate(
          `importError.expectedHint.${expectedHintSegment}`,
          EXPECTED_KIND_HINTS[expectedHintSegment],
        )
      : notImportable
        ? translate('importError.wrongFormat.notImportableHint', NOT_IMPORTABLE_HINT, values)
        : translate(`importError.${segment}.hint`, texts.hint, values);
  const prefix =
    options.prefix === false
      ? ''
      : options.prefix || translate('importError.prefix', DEFAULT_TEXTS.prefix);
  const body = [message, hint].filter(Boolean).join(' ');
  return prefix ? `${prefix}: ${body}` : body;
}
