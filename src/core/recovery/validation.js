/** Bounded, read-only validation shared by recovery format adapters.
 * A checksum proves neither a supported schema nor a usable assessment.
 * This module has no DOM or storage dependencies.
 */
import {
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
  FORBIDDEN_RECORD_KEYS,
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  AUTOSAVE_KEY,
} from '../../contracts.js';
import { validateCombinedAssessmentPayload } from '../combined-assessment-contract.js';
import { validateCatalog } from '../../data/threats/catalog-validate.js';
import { isOwnCatalogTextKey } from '../../data/threats/catalog-texts.js';
import { listEntries } from '../../utils/text-patterns.js';
import { canonicalStringify } from '../../export/integrity.js';

const SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;

export const RECOVERY_LIMITS = Object.freeze({
  fileBytes: 5 * 1024 * 1024,
  snapshotBytes: SNAPSHOT_MAX_BYTES,
  // The autosave is one complete assessment, not a small preference cell.
  // A filled shipped sample already exceeds 512 KiB after normal runtime
  // normalization. Bound it by the same snapshot budget; the outer encoded
  // snapshot, aggregate node count, depth and file limits still apply.
  cellBytes: SNAPSHOT_MAX_BYTES,
  keys: 500,
  depth: 32,
  nodes: 100_000,
});

// Recovery archives wrap raw JSON strings (sometimes an entire portfolio).
// Encoding can multiply their file size without increasing assessment size.
// Keep the archive envelope budget separate from every inner snapshot budget.
export const RECOVERY_ARCHIVE_LIMITS = Object.freeze({
  ...RECOVERY_LIMITS,
  fileBytes: 50 * 1024 * 1024,
  nodes: 1_000_000,
});
const FORBIDDEN_KEYS = new Set(FORBIDDEN_RECORD_KEYS);
const OBJECT_SLICES = [
  'system',
  'project',
  'gdpr',
  'fria',
  'euAiAct',
  'aiact',
  'evidence',
  'versioning',
  'customizationProfile',
  'riskModel',
  'threatProfileState',
  'threatProfileSelection',
];

// Catalogue schemas the catalogue validator reads without guessing: the shipped catalogue schema,
// the schema of a catalogue exported from the application and the wrapper shapes it converts.
const CATALOG_SCHEMAS = new Set([
  '2',
  '2.0',
  '2.0.0',
  '2.1',
  '2.1.0',
  '3',
  '3.0',
  '3.0.0',
  '3.1',
  '3.1.0',
]);
const DEFAULT_CATALOG_POINTER_KEYS = new Set([
  'catalogId',
  'name',
  'version',
  'threatCount',
  'defaultCatalog',
]);

/** The upload normalizer deliberately repairs incomplete catalogues. Recovery
 * cannot silently make the same choices for an already evaluated assessment.
 * Check every supplied basis, including the inactive base copy, but return
 * none of the normalized data: original snapshot strings remain authoritative.
 */
function validateStoredCatalog(raw, field, { allowDefaultPointer = false } = {}) {
  if (raw == null) return { ok: true }; // persisted absence uses the bundled basis
  if (
    allowDefaultPointer &&
    isJsonRecord(raw) &&
    raw.defaultCatalog === true &&
    typeof raw.catalogId === 'string' &&
    raw.catalogId.length > 0 &&
    Object.keys(raw).every((key) => DEFAULT_CATALOG_POINTER_KEYS.has(key)) &&
    ['name', 'version'].every((key) => raw[key] === undefined || typeof raw[key] === 'string') &&
    (raw.threatCount === undefined || (Number.isInteger(raw.threatCount) && raw.threatCount >= 0))
  )
    return { ok: true };
  if (!Array.isArray(raw) && (!isJsonRecord(raw) || !Array.isArray(raw.threats))) {
    return failure('recovery-catalog-invalid', { field });
  }
  if (Object.hasOwn(raw, 'schemaVersion') && !CATALOG_SCHEMAS.has(String(raw.schemaVersion))) {
    return failure('recovery-catalog-schema-unsupported', { field });
  }
  const checked = validateCatalog(raw, { strict: false });
  if (!checked.ok) return failure('recovery-catalog-invalid', { field });
  // Reading the catalogue again changes nothing: there is nothing to repair, whatever the validator
  // remarks about its relations or successors.
  if (canonicalStringify(raw) === canonicalStringify(checked.value)) return { ok: true };
  // These warnings describe a supported wrapper conversion or retained extra
  // mappings, not reassigned IDs, guessed classifications or dropped entries.
  const unsafeWarnings = checked.warnings.filter(
    (warning) =>
      warning !== 'Threat catalogue array detected; normalized to schemaVersion 2.1.' &&
      !/^threats\[\d+\]\.mappings\.[^.]+ is not a recognised framework\.$/.test(warning) &&
      // A partial catalogue (own selection or a profile copy) keeps relations to threats it does
      // not contain; they are catalogue metadata, retained as stored and not shown.
      !/^threats\[\d+\] \(T-\d{3}\)\.relations\[\d+\]\.targetId 'T-\d{3}' is not a threat of this catalogue\.$/.test(
        warning,
      ),
  );
  if (unsafeWarnings.length) return failure('recovery-catalog-normalization-required', { field });
  // Normalization can also truncate text without a warning. Reject changes to
  // supplied canonical text; whitespace trimming and literal i18n-key playback
  // are deterministic normalizations, not lost content.
  const changedText = (before, after, keys) =>
    keys.some((key) => {
      if (!Object.hasOwn(before, key) || before[key] == null) return false;
      if (typeof before[key] !== 'string') return true;
      // Own texts of an older stored catalogue get their dictionary key while reading; the text itself
      // is compared under its own field.
      if (key.endsWith('Key') && isOwnCatalogTextKey(after[key])) return false;
      const text = before[key].trim();
      if (key === 'name' && text === after.nameKey) return false;
      if (['label', 'title'].includes(key) && text === after.labelKey) return false;
      return text !== String(after[key] ?? '').trim();
    });
  if (!Array.isArray(raw) && changedText(raw, checked.value, ['name', 'version', 'description'])) {
    return failure('recovery-catalog-normalization-required', { field });
  }
  const threats = Array.isArray(raw) ? raw : raw.threats;
  if (
    threats.some((threat, index) =>
      changedText(threat, checked.value.threats[index], [
        'name',
        'nameKey',
        'description',
        'desc',
        'descKey',
        'externalId',
      ]),
    )
  )
    return failure('recovery-catalog-normalization-required', { field });
  for (const [index, threat] of threats.entries()) {
    const normalized = checked.value.threats[index];
    const mitigations =
      threat.recommendedMitigations ?? threat.recommended_mitigations ?? threat.mit;
    const entries =
      typeof mitigations === 'string' ? mitigations.split(/(?:(?<!\s)\s+)?;\s*/).filter(Boolean) : mitigations;
    if (entries != null) {
      if (!Array.isArray(entries) || entries.length !== normalized.recommendedMitigations.length) {
        return failure('recovery-catalog-normalization-required', { field });
      }
      for (const [mitigationIndex, entry] of entries.entries()) {
        const target = normalized.recommendedMitigations[mitigationIndex];
        const changed =
          typeof entry === 'string'
            ? entry.trim() !== (target.label || target.labelKey)
            : !isJsonRecord(entry) ||
              changedText(entry, target, ['id', 'label', 'labelKey', 'title']);
        if (changed) return failure('recovery-catalog-normalization-required', { field });
      }
    }
    if (threat.mappings != null) {
      if (!isJsonRecord(threat.mappings)) return failure('recovery-catalog-invalid', { field });
      for (const [framework, mapping] of Object.entries(threat.mappings)) {
        const rawEntries = Array.isArray(mapping) ? mapping.flat(1) : [mapping];
        if (rawEntries.some((item) => typeof item !== 'string'))
          return failure('recovery-catalog-invalid', { field });
        const values = rawEntries.flatMap((item) =>
          listEntries(item, ';'),
        );
        if (JSON.stringify(values) !== JSON.stringify(normalized.mappings[framework] || [])) {
          return failure('recovery-catalog-normalization-required', { field });
        }
      }
    }
  }
  return { ok: true };
}

function validateStoredCatalogs(value) {
  for (const field of ['threatCatalog', 'baseCatalog']) {
    const checked = validateStoredCatalog(value[field], field);
    if (!checked.ok) return checked;
  }
  for (const field of ['threatProfileState', 'threatProfileSelection']) {
    const checked = validateStoredCatalog(value[field]?.sourceCatalog, `${field}.sourceCatalog`, {
      allowDefaultPointer: true,
    });
    if (!checked.ok) return checked;
  }
  return { ok: true };
}

export function utf8ByteLength(value) {
  return new TextEncoder().encode(value).byteLength;
}

function failure(reason, details = {}) {
  return { ok: false, reason, preservation: 'verified', phase: 'validation', ...details };
}

export function isJsonRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Check the graph before recursive canonical hashing/stringification.
 * Reject accessors/cycles/non-JSON prototypes without invoking user getters.
 */
export function inspectBoundedJson(value, limits = RECOVERY_LIMITS) {
  const pending = [{ value, depth: 0 }];
  const seen = new WeakSet();
  let nodes = 0;
  let stringUnits = 0;
  while (pending.length) {
    const entry = pending.pop();
    nodes += 1;
    if (nodes > limits.nodes) return failure('recovery-node-limit');
    if (entry.depth > limits.depth) return failure('recovery-depth-limit');
    const item = entry.value;
    if (typeof item === 'string') {
      stringUnits += item.length;
      if (stringUnits > (limits.maxBytes ?? Infinity)) return failure('recovery-size-limit');
      continue;
    }
    if (item === null || typeof item === 'boolean') continue;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) return failure('recovery-value-invalid');
      continue;
    }
    if (typeof item !== 'object') return failure('recovery-value-invalid');
    const valueProto = Object.getPrototypeOf(item);
    if (!Array.isArray(item) && valueProto !== Object.prototype && valueProto !== null) {
      return failure('recovery-value-invalid');
    }
    if (seen.has(item)) return failure('recovery-value-invalid');
    seen.add(item);
    const descriptors = Object.getOwnPropertyDescriptors(item);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      stringUnits += key.length;
      if (stringUnits > (limits.maxBytes ?? Infinity)) return failure('recovery-size-limit');
      if (FORBIDDEN_KEYS.has(key)) return failure('recovery-key-prohibited');
      if (!Object.hasOwn(descriptor, 'value')) return failure('recovery-value-invalid');
      if (Array.isArray(item) && key === 'length') continue;
      if (pending.length + nodes >= limits.nodes) return failure('recovery-node-limit');
      pending.push({ value: descriptor.value, depth: entry.depth + 1 });
    }
  }
  return { ok: true, nodes };
}

/** File inputs are bounded before JSON.parse; object callers follow identical limits. */
export function parseRecoveryJson(
  input,
  { maxBytes = RECOVERY_LIMITS.fileBytes, limits = RECOVERY_LIMITS } = {},
) {
  let value = input;
  if (typeof input === 'string') {
    if (input.length > maxBytes || utf8ByteLength(input) > maxBytes) {
      return failure('recovery-size-limit', { maxBytes });
    }
    try {
      value = JSON.parse(input);
    } catch {
      return failure('recovery-json-invalid');
    }
  }
  try {
    const bounded = inspectBoundedJson(value, { ...limits, maxBytes });
    if (!bounded.ok)
      return bounded.reason === 'recovery-size-limit' ? { ...bounded, maxBytes } : bounded;
    const serialized = typeof input === 'string' ? input : JSON.stringify(value);
    const bytes = utf8ByteLength(serialized);
    if (bytes > maxBytes) return failure('recovery-size-limit', { maxBytes });
    // Object callers receive an owned JSON graph before any async verifier
    // yields. Mutating their input cannot change already-checked recovery data.
    return {
      ok: true,
      value: typeof input === 'string' ? value : JSON.parse(serialized),
      bytes,
      nodes: bounded.nodes,
    };
  } catch {
    return failure('recovery-value-invalid');
  }
}

function validateAutosave(value) {
  if (!isJsonRecord(value)) return failure('recovery-autosave-invalid');
  // An autosave cell may omit schemaVersion; a declared one must be exactly
  // the current Combined schema. Reader requirements (minReaderVersion,
  // capabilities) are enforced by validateCombinedAssessmentPayload below.
  if (
    Object.hasOwn(value, 'schemaVersion') &&
    value.schemaVersion !== COMBINED_ASSESSMENT_SCHEMA_VERSION
  ) {
    return failure('recovery-assessment-schema-unsupported');
  }
  // The size of the cell is already bounded (limits.cellBytes); the limit of the import file does not
  // apply to it.
  const checked = validateCombinedAssessmentPayload(value, { serializedLength: 0 });
  if (!checked.valid) return failure('recovery-autosave-invalid', { errors: checked.errors });
  for (const key of OBJECT_SLICES) {
    if (value[key] != null && !isJsonRecord(value[key])) {
      return failure('recovery-assessment-slice-invalid', { field: key });
    }
  }
  if (value.assessments != null) {
    if (!isJsonRecord(value.assessments) && !Array.isArray(value.assessments)) {
      return failure('recovery-assessment-slice-invalid', { field: 'assessments' });
    }
    if (Object.values(value.assessments).some((entry) => !isJsonRecord(entry))) {
      return failure('recovery-assessment-entry-invalid');
    }
  }
  return validateStoredCatalogs(value);
}

/** Inspect one complete cell. Shared by full validation and explicit salvage;
 * the latter must never invent a replacement JSON fragment or relax a schema.
 */
export function inspectRecoveryCell(
  key,
  cell,
  { isAssessmentKey, limits = RECOVERY_LIMITS } = {},
) {
  if (typeof isAssessmentKey !== 'function') return failure('recovery-key-policy-required');
  if (!isAssessmentKey(key) || typeof cell !== 'string')
    return failure('recovery-snapshot-entry-invalid', { key });
  if (cell.length > limits.cellBytes || utf8ByteLength(cell) > limits.cellBytes)
    return failure('recovery-cell-size-limit', { key, maxBytes: limits.cellBytes });
  const autosave = key === AUTOSAVE_KEY;
  const backup = /^rkfAutoSave/.test(key) || /^riskfant\.gdpr\..*\.backup$/.test(key);
  const gdpr = !backup && /^riskfant\.gdpr\./.test(key);
  const jsonCell =
    autosave ||
    gdpr ||
    backup ||
    key === 'riskfant_compare' ||
    key === KEY_ASSESSMENT_CUSTOMIZATION_PROFILE;
  if (!jsonCell) return { ok: true, nodes: 0, opaque: true, assessmentPresent: false };
  const inner = parseRecoveryJson(cell, { maxBytes: limits.cellBytes, limits });
  if (!inner.ok) return { ...inner, key };
  if (backup) {
    if (!isJsonRecord(inner.value) && !Array.isArray(inner.value))
      return failure('recovery-cell-shape-invalid', { key });
    return { ok: true, nodes: inner.nodes, assessmentPresent: false };
  }
  if (!isJsonRecord(inner.value)) return failure('recovery-cell-shape-invalid', { key });
  if (autosave || gdpr) {
    const checked = validateAutosave(autosave ? inner.value : { gdpr: inner.value });
    if (!checked.ok) return { ...checked, key };
  }
  return { ok: true, nodes: inner.nodes, assessmentPresent: autosave || gdpr };
}

/** Inspect known JSON cells while retaining exact source strings.
 * isAssessmentKey comes from the storage adapter, not a hardcoded portfolio scope.
 * Domain dependency verification is a subsequent (also read-only) prepare step.
 */
export function validateRecoverySnapshot(
  raw,
  { isAssessmentKey, limits = RECOVERY_LIMITS } = {},
) {
  if (typeof isAssessmentKey !== 'function') return failure('recovery-key-policy-required');
  const parsed = parseRecoveryJson(raw, { maxBytes: limits.snapshotBytes, limits });
  if (!parsed.ok) return parsed;
  const snapshot = parsed.value;
  if (!isJsonRecord(snapshot)) return failure('recovery-snapshot-shape-invalid');
  const entries = Object.entries(snapshot);
  if (!entries.length) return failure('recovery-snapshot-empty');
  if (entries.length > limits.keys) return failure('recovery-key-limit');
  let assessmentPresent = false;
  let totalNodes = parsed.nodes;
  const opaqueKeys = [];
  for (const [key, cell] of entries) {
    const checked = inspectRecoveryCell(key, cell, { isAssessmentKey, limits });
    if (!checked.ok) return checked;
    totalNodes += checked.nodes;
    if (totalNodes > limits.nodes) return failure('recovery-node-limit');
    if (checked.opaque) opaqueKeys.push(key);
    if (checked.assessmentPresent) assessmentPresent = true;
  }
  if (!assessmentPresent) return failure('recovery-assessment-missing');
  return { ok: true, snapshot, opaqueKeys, bytes: parsed.bytes };
}
