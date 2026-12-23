/**
 * @file core/catalog-upload.js
 * @module core/catalog-upload
 *
 * Stage 6 - runtime catalogue swap.
 *
 * Responsibilities
 * ----------------
 *   • Read an uploaded JSON file (or a JSON string / plain object).
 *   • Validate against the schema (`catalog-validate.js`).
 *   • Call `setCatalog()` to make the new catalogue the active one.
 *   • Rebuild the Step-2 DOM by clearing the renderer sentinel and emitting
 *     `threats-catalog-changed` - the step re-renders on the next `enter()`.
 *
 * Public API
 * ----------
 *   importCatalogFromFile(file, opts)  - File/Blob from <input type="file">
 *   importCatalogFromJSON(json, opts)  - a JSON *string*
 *   importCatalogFromObject(obj, opts) - a parsed JS object
 *   resetCatalogToDefault()            - revert to the ship-default
 *   getCurrentCatalogMeta()            - { name, version, threatCount, ... }
 *
 * All importers return a Promise that resolves to a result:
 *   { ok: true,  catalog, warnings, report } on success
 *   { ok: false, errors,  warnings, report } on failure
 *
 * `report` is always populated so UI code can surface fine-grained feedback
 * (e.g. "3 warnings while loading 47 threats").
 */

import {
  catalogLooksLikeDefaultThreatBasis,
  displayPhaseLabel,
  EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE,
  getCatalog,
  getDefaultCatalog,
  setCatalog,
  resetCatalog,
  countThreats,
} from '../data/threats/index.js';
import { validateCatalog } from '../data/threats/catalog-validate.js';
import { isSessionOnlyCatalogActive, markSessionOnlyCatalog } from './session-only-catalog.js';
import {
  refreshCatalogView,
  resetCatalogView,
  syncThreatProgressUi,
} from '../steps/step2-threats.js';
import { toast } from '../components/toast.js';
import { confirmAssessmentReplacement } from '../components/import-replace-confirm.js';
import { emit } from './events.js';
import { getState, resetState } from './state.js';
import { assessmentContentSlices } from './combined-assessment-contract.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  detectFutureVersion,
  importErrorMessage,
} from './import/import-error-taxonomy.js';
import { runGuardedReplaceImport } from './import/guarded-import.js';
import {
  assessmentBackupAvailable,
  backupOpenAssessmentBeforeImport,
} from './import/assessment-backup.js';
import { runtimeText } from './runtime-i18n.js';
import { readAssessmentAutosaveBlob } from './assessment-persistence-port.js';
import { captureWorkingAssessmentAutosave } from './persistence/assessment-store.js';
import {
  commitAutosaveUpdate,
  isAutosaveRmwLockActive,
} from './autosave-base-notice.js';
import {
  flushAnalysisStateNow,
  hasAnalysisFlushHandler,
  hasAnalysisSaveRequestHandler,
  requestAnalysisStateSave,
} from './analysis-flush-registry.js';

// IndexedDB working window: the direct read-modify-write is a document
// commit. Declared before its first use so the define folds every branch.

// ─── Limits ───────────────────────────────────────────────────────────────────

/** Hard cap on the raw file size we will parse (2 MiB). */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Max length for a pre-parsed JSON string. */
const MAX_JSON_CHARS = 2 * 1024 * 1024;

// ─── Internal helpers ─────────────────────────────────────────────────────────

function buildReport(before, ok, cleaned, errors, warnings) {
  return {
    before: {
      name: before?.name || 'built-in',
      version: before?.version || '',
      threatCount: Array.isArray(before?.threats) ? before.threats.length : 0,
    },
    after: ok
      ? {
          name: cleaned?.name || '',
          version: cleaned?.version || '',
          threatCount: Array.isArray(cleaned?.threats) ? cleaned.threats.length : 0,
        }
      : null,
    errors: errors || [],
    warnings: warnings || [],
  };
}

/**
 * Mark every catalogue that crosses the external import boundary as unreviewed.
 *
 * Reference evidence is bound to the shipped catalogue, not just to a threat id
 * and matching text.  The marker is forced after validation, so an uploaded
 * object cannot remove or spoof it.  It deliberately differs from `custom:true`:
 * an imported catalogue may contain standard-looking threats, but its reference
 * provenance is still external until it receives its own independent review.
 */
export function markExternalReferenceEvidenceProvenance(catalog) {
  return {
    ...catalog,
    referenceEvidenceProvenance: EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE,
    threats: (catalog?.threats || []).map((threat) => ({
      ...threat,
      referenceEvidenceProvenance: EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE,
    })),
  };
}

/**
 * Decide whether a persisted catalogue is a trusted, older snapshot of the
 * bundled product basis and should therefore be restored from the current
 * shipped catalogue.
 *
 * Older demo/profile snapshots can contain a complete or filtered copy of
 * `riskfant.default`. Keeping that stale copy active would make the semantic
 * binding of the current reference-evidence set fail closed, hiding otherwise
 * valid built-in references. Explicitly imported catalogues carry the forced
 * `external-unreviewed` marker and must never receive this upgrade.
 */
export function shouldRestoreBundledDefaultCatalog(catalog, trustedAutoSeedProof = null) {
  if (
    trustedAutoSeedProof?.kind !== 'demo-auto-seed' ||
    trustedAutoSeedProof?.markerAndIdentityVerified !== true ||
    !String(trustedAutoSeedProof?.sourceFile || '').trim()
  ) {
    return false;
  }
  if (!catalogLooksLikeDefaultThreatBasis(catalog)) return false;
  if (catalog?.referenceEvidenceProvenance === EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE) {
    return false;
  }
  return !(catalog?.threats || []).some(
    (threat) => threat?.referenceEvidenceProvenance === EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE,
  );
}

/**
 * Resolve a catalogue crossing the persisted assessment boundary.
 *
 * Generic autosaves and imported assessment files are untrusted, including an
 * exact or historical `riskfant.default` lookalike. Only a caller that has already
 * verified the demo auto-seed marker plus the complete demo identity may
 * opt into replacement by the bundled catalogue. The demo migration
 * normally removes its owned stale catalogue before this function is reached.
 */
export function resolvePersistedCatalogBasis(catalog, trustedAutoSeedProof = null) {
  return shouldRestoreBundledDefaultCatalog(catalog, trustedAutoSeedProof)
    ? getDefaultCatalog()
    : markExternalReferenceEvidenceProvenance(catalog);
}

/**
 * Resolve the catalogue reference embedded in a persisted Threat Profile state.
 *
 * A full `threats[]` payload is detached input, even when it is byte-identical
 * to the shipped catalogue, and therefore crosses the same fail-closed
 * provenance boundary as every other persisted catalogue. The compact marker
 * is different: it contains no copied catalogue content and is the explicit
 * instruction to use the catalogue bundled with this application version.
 */
export function resolvePersistedThreatProfileSourceCatalog(sourceCatalog) {
  if (!sourceCatalog || typeof sourceCatalog !== 'object') return null;
  if (Array.isArray(sourceCatalog.threats)) {
    return resolvePersistedCatalogBasis(sourceCatalog);
  }
  if (sourceCatalog.defaultCatalog === true) return getDefaultCatalog();
  return null;
}

function updateCatalogUiMeta(catalog) {
  if (typeof document === 'undefined') return;
  const count = Array.isArray(catalog?.threats) ? catalog.threats.length : 0;
  const name = catalog?.name || 'Loaded catalog';
  const title = translated('step2.title', 'Threats');
  const de = /bedroh/i.test(title);
  const plural = de
    ? count === 1
      ? 'Bedrohung'
      : 'Bedrohungen'
    : count === 1
      ? 'Threat'
      : 'Threats';

  const info = document.getElementById('catalog-info');
  if (info) {
    info.textContent = `${name} (${count} ${plural})`;
    info.title = de
      ? `${count} ${plural} für dieses Assessment geladen`
      : `${count} ${plural} loaded for this assessment`;
  }

  const stepSub = document.getElementById('sub2');
  if (stepSub) {
    stepSub.removeAttribute('data-i18n');
    stepSub.dataset.rkfDynamicCatalogCount = '1';
    stepSub.textContent = `${count} ${plural}`;
  }
}

function cloneJson(value) {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function translated(key, fallback = '') {
  return runtimeText(key, fallback);
}

function translatedMessage(key, fallback = '', params = {}) {
  return runtimeText(key, fallback, params);
}

export function toCatalogArray(catalog) {
  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  return threats.map((threat, idx) => {
    const mappings = threat.mappings && typeof threat.mappings === 'object' ? threat.mappings : {};
    const number = Number.isInteger(Number(threat.number)) ? Number(threat.number) : idx + 1;
    const recommendedMitigations = Array.isArray(threat.recommendedMitigations)
      ? threat.recommendedMitigations
      : [];

    return {
      ...cloneJson(threat),
      id: number,
      stableId: threat.id || `T-${String(number).padStart(3, '0')}`,
      number,
      name: translated(threat.nameKey, threat.name || threat.title || `Threat #${number}`),
      desc: translated(threat.descKey, threat.description || threat.desc || ''),
      description: translated(threat.descKey, threat.description || threat.desc || ''),
      phase: displayPhaseLabel(
        [threat.phaseId, threat.phaseLabel, threat.phase],
        translated,
        'production',
      ),
      type: threat.type || threat.riskTypeLabel || threat.riskType || 'Technical',
      mit: recommendedMitigations
        .map((m) => translated(m?.labelKey, m?.label || m?.title || m?.text || ''))
        .filter(Boolean),
      recommendedMitigations: recommendedMitigations.map((m) => ({
        ...cloneJson(m),
        label: translated(m?.labelKey, m?.label || m?.title || m?.text || ''),
        title: translated(m?.labelKey, m?.title || m?.label || m?.text || ''),
      })),
      mappings: cloneJson(mappings),
      owasp: (mappings.owasp || []).join('; '),
      nist: (mappings.nist || []).join('; '),
      mitre: (mappings.mitre || []).join('; '),
      eu_ai_act: (mappings.euAiAct || []).join('; '),
      iso42001: (mappings.iso42001 || []).join('; '),
      iso27001: (mappings.iso27001 || []).join('; '),
      bsi: (mappings.bsi || []).join('; '),
      biml: (mappings.biml || []).join('; '),
    };
  });
}

// Display read: a missing or unparseable blob reads as `{}`.
function readAutosaveBlob() {
  return readAssessmentAutosaveBlob();
}

// Base of the read-modify-write. A missing cell, and a runtime without Web
// Storage, give `{}`. A read failure, an unloaded working document or a
// present cell that is not a JSON object give `ok: false`: no blob may be
// rebuilt from it.
function captureAutosaveBaseForUpdate() {
  if (!isAutosaveRmwLockActive()) return { ok: true, blob: readAutosaveBlob() };
  const base = captureWorkingAssessmentAutosave();
  if (!base.ok && base.reason === 'storage-unavailable') return { ok: true, blob: {} };
  return base;
}

/**
 * Persist the catalog basis. With a registered coordinator this only requests
 * a save: the coordinator builds the snapshot from the
 * in-memory state, not from the stored blob. Only the direct
 * read-modify-write (no coordinator) refuses an unusable stored base and
 * reports it; the stored bytes then stay as they are.
 */
function writeAutosaveBlob(blob, reason = 'catalog-basis-change', _base = null, update = null) {
  if (!shouldWriteCatalogAutosaveDirectly()) return false;
  if (hasAnalysisSaveRequestHandler()) {
    return requestAnalysisStateSave(reason);
  }
  // Read-modify-write as one document commit; the base is read inside
  // the commit and an unreadable base is never overwritten.
  if (typeof update !== 'function') return false;
  void commitAutosaveUpdate(update, { source: reason });
  return true;
}


function shouldWriteCatalogAutosaveDirectly() {
  if (typeof window === 'undefined') return true;

  const hash = String(window.location?.hash || '');
  if (hash.startsWith('#/portfolio')) return false;
  if (typeof document !== 'undefined' && document.body?.classList?.contains('is-portfolio-mode'))
    return false;
  return true;
}

export function requestCatalogAutosaveFlush(reason = 'catalog-basis-change') {
  if (hasAnalysisFlushHandler()) {
    void flushAnalysisStateNow(reason).catch((err) => {
      console.warn('[RKF-Catalog] Analysis flush failed:', err);
    });
    return true;
  }
  if (typeof window === 'undefined') return false;
  const flush = window.__RKF_FLUSH_ANALYSIS_AUTOSAVE__;
  if (typeof flush !== 'function') return false;
  try {
    void Promise.resolve(flush(reason)).catch((err) => {
      console.warn('[RKF-Catalog] Analysis flush failed:', err);
    });
    return true;
  } catch (err) {
    console.warn('[RKF-Catalog] Analysis flush unavailable:', err);
    return false;
  }
}

function persistCatalogBasis(catalog) {
  const apply = (blob) => {
    blob.baseCatalog = toCatalogArray(catalog);
    blob.threatCatalog = cloneJson(catalog);
    return blob;
  };
  const base = captureAutosaveBaseForUpdate();
  const blob = base.ok ? apply(base.blob) : null;
  writeAutosaveBlob(blob, 'catalog-basis-change', base, apply);
}

function clearPersistedCatalogBasis() {
  const base = captureAutosaveBaseForUpdate();
  // An unusable cell reads as `{}`: no stored basis, so nothing is written or
  // requested. No notice is shown.
  if (!base.ok) return;
  const blob = base.blob;
  if ('baseCatalog' in blob || 'threatCatalog' in blob) {
    const apply = (current) => {
      if (!('baseCatalog' in current) && !('threatCatalog' in current)) return undefined;
      delete current.baseCatalog;
      delete current.threatCatalog;
      return current;
    };
    apply(blob);
    writeAutosaveBlob(blob, 'catalog-basis-clear', base, apply);
  }
}

function resolveCatalogPersistence(opts = {}) {
  if (opts.persist === true || opts.persist === false) return opts.persist;
  return true;
}

function markSessionOnly(catalog, sessionOnly) {
  markSessionOnlyCatalog(catalog, sessionOnly);
}

export { isSessionOnlyCatalogActive };

export function activateCatalogBasis(catalog, opts = {}) {
  setCatalog(catalog);
  markSessionOnly(catalog, opts.sessionOnly === true);
  if (opts.persist !== false) persistCatalogBasis(catalog);
  let refreshed = false;
  try {
    refreshed = refreshCatalogView();
  } catch {
    refreshed = false;
  }
  if (!refreshed) {
    try {
      resetCatalogView();
    } catch {
      /* tolerated */
    }
  }
  updateCatalogUiMeta(catalog);
  try {
    syncThreatProgressUi();
  } catch {
    /* tolerated */
  }
  return catalog;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      return reject(new Error('FileReader is not available in this environment.'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error || new Error('File read failed.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(file, 'utf-8');
  });
}

function applyCatalog(cleaned, opts) {
  // Overwrite the live catalogue. setCatalog() does its own structural check
  // so an accidental misuse from outside won't bypass the guard.
  setCatalog(cleaned);
  // A catalog imported for the session only ('transient') stays out of every stored state.
  markSessionOnly(
    cleaned,
    opts?.sessionOnly === true ||
      (opts?.persist === false && false),
  );
  if (opts?.persist !== false) persistCatalogBasis(cleaned);
  else clearPersistedCatalogBasis();
  if (opts?.resetAssessmentState === true) {
    try {
      resetState('threats');
    } catch {
      /* tolerated */
    }
  }

  // Rebuild immediately when the Step-2 DOM is present. If Step 2 has not been
  // mounted yet, fall back to clearing the sentinel so the next enter() renders
  // the newly imported assessment-local basis.
  let refreshed = false;
  try {
    refreshed = refreshCatalogView();
  } catch {
    refreshed = false;
  }
  if (!refreshed) {
    try {
      resetCatalogView();
    } catch {
      /* tolerated */
    }
  }
  updateCatalogUiMeta(cleaned);
  try {
    syncThreatProgressUi();
  } catch {
    /* tolerated */
  }
  requestCatalogAutosaveFlush(opts?.source || 'catalog-import');

  // Emit for interested subscribers (UI metadata, analytics, tests, etc.)
  emit('threats-catalog-changed', {
    source: opts?.source || 'upload',
    catalog: {
      name: cleaned.name || '',
      version: cleaned.version || '',
      threatCount: cleaned.threats.length,
    },
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Import a parsed JavaScript object as the active catalogue.
 * @param {object} obj
 * @param {{ strict?: boolean, source?: string, dryRun?: boolean }} [opts]
 * @returns {Promise<{
 *   ok: boolean,
 *   catalog?: object,
 *   errors?: string[],
 *   warnings?: string[],
 *   report: object,
 * }>}
 */
export async function importCatalogFromObject(obj, opts = {}) {
  const before = getCatalog();
  const { ok, value: cleaned, errors, warnings } = validateCatalog(obj, { strict: !!opts.strict });
  const importedCatalog = ok ? markExternalReferenceEvidenceProvenance(cleaned) : cleaned;
  const report = buildReport(before, ok, importedCatalog, errors, warnings);

  if (!ok) {
    emit('threats-catalog-rejected', { source: opts.source || 'upload', report });
    return { ok: false, errors, warnings, report };
  }

  if (opts.dryRun === true) {
    return { ok: true, catalog: importedCatalog, warnings, report };
  }

  const persist = resolveCatalogPersistence(opts);
  if (persist === null) {
    const msg = 'custom threat catalog import is not enabled in this build';
    true;
    return {
      ok: false,
      errors: [msg],
      warnings,
      report: buildReport(before, false, null, [msg], warnings),
    };
  }

  applyCatalog(importedCatalog, { ...opts, persist });
  return { ok: true, catalog: importedCatalog, warnings, report };
}

/**
 * Restore an assessment-local catalogue basis from the autosave blob.
 * Portfolio project snapshots persist that blob per project, so this is the
 * hand-off that makes imported catalogues survive project reloads.
 *
 * @returns {{ ok: boolean, restored: boolean, warnings?: string[], errors?: string[] }}
 */
export function restoreCatalogFromAutosave() {

  const blob = readAutosaveBlob();
  const raw = blob.threatCatalog || blob.baseCatalog;
  if (!raw) return { ok: true, restored: false, warnings: [] };

  const { ok, value, errors, warnings } = validateCatalog(raw, { strict: false });
  if (!ok) {
    console.warn('[RKF-Catalog] Saved catalog basis is invalid, using bundled default:', errors);
    return { ok: false, restored: false, errors, warnings };
  }

  try {
    const restoreBasis = resolvePersistedCatalogBasis(value);
    setCatalog(restoreBasis);
    persistCatalogBasis(restoreBasis);
    let refreshed = false;
    try {
      refreshed = refreshCatalogView();
    } catch {
      refreshed = false;
    }
    if (!refreshed) {
      try {
        resetCatalogView();
      } catch {
        /* tolerated */
      }
    }
    updateCatalogUiMeta(restoreBasis);
    try {
      syncThreatProgressUi();
    } catch {
      /* tolerated */
    }
    return { ok: true, restored: true, warnings };
  } catch (err) {
    const msg = err?.message || String(err);
    console.warn('[RKF-Catalog] Saved catalog basis could not be restored:', err);
    return { ok: false, restored: false, errors: [msg], warnings };
  }
}

/**
 * Import a JSON *string* as the active catalogue.
 * @param {string} json
 * @param {object} [opts]
 */
export async function importCatalogFromJSON(json, opts = {}) {
  if (typeof json !== 'string') {
    const msg = 'importCatalogFromJSON: expected a string payload.';
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  if (json.length > MAX_JSON_CHARS) {
    const msg = `JSON payload exceeds ${MAX_JSON_CHARS} bytes.`;
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    const msg = `Invalid JSON: ${err.message || String(err)}`;
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  return importCatalogFromObject(parsed, opts);
}

/**
 * Import a browser `File` / `Blob` as the active catalogue.
 * @param {File|Blob} file
 * @param {object} [opts]
 */
export async function importCatalogFromFile(file, opts = {}) {
  if (!file || typeof file !== 'object' || typeof file.size !== 'number') {
    const msg = 'importCatalogFromFile: expected a File or Blob.';
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  if (file.size > MAX_FILE_BYTES) {
    const msg = `File exceeds ${MAX_FILE_BYTES} bytes (got ${file.size}).`;
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  if (file.type && !/json|text|octet-stream/i.test(file.type)) {
    // Not fatal - just a heads up. Users often upload .json with application/json.
    console.warn(`[RKF-Catalog] Unusual mime type '${file.type}' - continuing.`);
  }

  let text;
  try {
    text = await readFileAsText(file);
  } catch (err) {
    const msg = `File read failed: ${err.message || String(err)}`;
    return {
      ok: false,
      errors: [msg],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [msg], []),
    };
  }
  return importCatalogFromJSON(text, { ...opts, source: opts.source || 'file-upload' });
}

/**
 * Prepare a catalog import without touching the active catalog: parse
 * result -> validated, provenance-marked catalog (dry run). Errors carry a
 * typed import code.
 * @param {unknown} value parsed JSON
 * @returns {Promise<{ ok: true, catalog: object, warnings: string[] } | { ok: false, code: string, params?: object, detail: string, errors: string[] }>}
 */
/**
 * Highest catalogue schema this application reads, also the reader version a catalogue may
 * require: 3.1 is the shipped format and the format of a catalogue exported from the
 * application, so an own export imports again.
 */
const CATALOG_SUPPORTED_SCHEMA_VERSION = '3.1';

/** Format version a catalog asks for when it is newer than this application reads, otherwise ''. */
export function futureCatalogVersion(raw) {
  const future = detectFutureVersion(raw, { supportedSchema: CATALOG_SUPPORTED_SCHEMA_VERSION });
  return future.future ? String(future.minReaderVersion || future.schemaVersion || '?') : '';
}

/**
 * The catalog a project file brings along, with the checks of a catalog import: newer format, schema,
 * cleaned texts and lengths, marked as external. Null when it is not usable.
 */
export function readEmbeddedCatalog(raw) {
  if (futureCatalogVersion(raw)) return null;
  const { ok, value } = validateCatalog(raw, { strict: false });
  return ok ? markExternalReferenceEvidenceProvenance(value) : null;
}

export async function prepareCatalogImport(value) {
  const kind = detectAppFileKind(value);
  if (kind !== APP_FILE_KINDS.THREAT_CATALOG && kind !== APP_FILE_KINDS.UNKNOWN) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.WRONG_FORMAT,
      params: { kind },
      detail: `File is a ${kind} file, not a threat catalog.`,
      errors: [],
    };
  }
  // Newer catalog version BEFORE the dry run: catalog-validate only warns
  // outside its supported range and would otherwise load a schema-99 catalog silently.
  const future = detectFutureVersion(value, {
    supportedSchema: CATALOG_SUPPORTED_SCHEMA_VERSION,
  });
  if (future.future) {
    const version = future.minReaderVersion || future.schemaVersion;
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version },
      detail: `Threat catalog requires schema ${version}.`,
      errors: [],
    };
  }
  const dry = await importCatalogFromObject(value, { dryRun: true, source: 'catalog-file-input' });
  if (dry.ok) return { ok: true, catalog: dry.catalog, warnings: dry.warnings || [] };
  return {
    ok: false,
    code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
    params: {},
    detail: dry.errors?.[0] || 'Invalid threat catalog.',
    errors: dry.errors || [],
  };
}

/**
 * Apply a catalog prepared by prepareCatalogImport() as the active catalog.
 * @param {object} catalog
 * @param {object} [opts] importCatalogFromObject options (persist, resetAssessmentState, source)
 */
export function applyPreparedCatalogImport(catalog, opts = {}) {
  return importCatalogFromObject(catalog, opts);
}

/** Threat evaluations that a catalog import would clear. */
function hasThreatEvaluations() {
  try {
    return assessmentContentSlices({ threats: getState('threats') || {} }).threats;
  } catch {
    return true;
  }
}

function catalogImportFailureText(code, params) {
  return importErrorMessage(code, params, runtimeText);
}

/**
 * DOM event bridge for the Step-1 catalog file input.
 *
 * The confirmation ("evaluations will be cleared") comes only AFTER
 * the file was read, parsed and validated, and only when evaluations exist;
 * a broken file is rejected with a typed message and never asks first.
 * `deps` lets tests inject the confirmation and the toast.
 * @param {Event} ev
 * @param {{ confirmReplace?: Function, notifyToast?: Function, backup?: Function, backupAvailable?: boolean }} [deps]
 */
export async function handleCatalogImportEvent(ev, deps = {}) {
  const input = ev && ev.target;
  const file = input?.files?.[0];
  if (!file) return null;
  const showToast = typeof deps.notifyToast === 'function' ? deps.notifyToast : toast;
  const resetInput = () => {
    try {
      input.value = '';
    } catch {
      /* tolerated */
    }
  };

  const persist = resolveCatalogPersistence();
  if (persist === null) {
    true;
    resetInput();
    return {
      ok: false,
      errors: ['custom threat catalog import is not enabled in this build'],
      warnings: [],
      report: buildReport(
        getCatalog(),
        false,
        null,
        ['custom threat catalog import is not enabled in this build'],
        [],
      ),
    };
  }

  let applied = null;
  try {
    const outcome = await runGuardedReplaceImport({
      file,
      maxBytes: MAX_FILE_BYTES,
      validate: async (value) => {
        const prepared = await prepareCatalogImport(value);
        return prepared.ok ? { ok: true, prepared: prepared.catalog } : prepared;
      },
      hasCurrentContent: hasThreatEvaluations,
      // Catalogs carry catalogId, rarely a name: show the id instead of an
      // empty name in the replace dialog.
      describeIncoming: (catalog) => ({
        name: catalog?.name || catalog?.catalogId || '',
        version: catalog?.version || '',
        fileName: file.name || '',
      }),
      confirmReplace: ({ incoming }) =>
        (typeof deps.confirmReplace === 'function'
          ? deps.confirmReplace
          : confirmAssessmentReplacement)({
          scope: 'catalog',
          current: {
            name: getCatalog()?.name || getCatalog()?.catalogId || '',
            version: getCatalog()?.version || '',
          },
          incoming,
          // A catalog import sets no restore point in any lane.
          recoveryMode: 'manual',
          backupAvailable:
            typeof deps.backupAvailable === 'boolean'
              ? deps.backupAvailable
              : assessmentBackupAvailable(),
        }),
      backup: typeof deps.backup === 'function' ? deps.backup : backupOpenAssessmentBeforeImport,
      commit: async (catalog) => {
        applied = await applyPreparedCatalogImport(catalog, {
          source: 'catalog-file-input',
          persist,
          resetAssessmentState: true,
        });
        return applied;
      },
      notify: (event) => {
        if (event.type === 'success') {
          const n = applied?.report?.after?.threatCount || 0;
          const key =
            persist === false ? 'toast.catalogImportedSessionCount' : 'toast.catalogImportedCount';
          const fallback =
            persist === false
              ? `Catalog imported for this session: ${n} threats loaded. After reloading, the default catalog applies again.`
              : `Catalog imported: ${n} threats loaded. Previous assessments were reset.`;
          showToast(translatedMessage(key, fallback, { count: n }), 'success');
        } else if (event.type === 'cancelled') {
          showToast(
            translated(
              'importReplace.cancelled',
              'Import cancelled. The open assessment remains unchanged.',
            ),
            'info',
          );
        } else if (event.type === 'backup-failed') {
          showToast(
            translated(
              'importReplace.backupFailed',
              'The backup could not be created. Nothing was imported; the open assessment remains unchanged.',
            ),
            'error',
          );
        } else {
          console.warn(`[RKF-Catalog] import failed (${event.code}):`, event.detail);
          showToast(catalogImportFailureText(event.code, event.params), 'error');
        }
      },
    });
    if (outcome.ok) return applied;
    return {
      ok: false,
      code: outcome.code,
      errors: [outcome.detail || outcome.code],
      warnings: [],
      report: buildReport(getCatalog(), false, null, [outcome.detail || outcome.code], []),
    };
  } catch (error) {
    // Safety net: the guarded flow reports its own failures.
    console.error('[RKF-Catalog] import failed:', error);
    showToast(catalogImportFailureText(IMPORT_ERROR_CODES.SCHEMA_INVALID, {}), 'error');
    return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID, errors: [String(error)] };
  } finally {
    resetInput();
  }
}

/**
 * Revert to the ship-default catalogue (the one bundled with the build).
 * Idempotent.
 */
export function resetCatalogToDefault({ requestAutosave = true } = {}) {
  const before = getCatalog();
  resetCatalog();
  markSessionOnly(null, false);
  clearPersistedCatalogBasis();
  try {
    resetState('threats');
  } catch {
    /* tolerated */
  }
  let refreshed = false;
  try {
    refreshed = refreshCatalogView();
  } catch {
    refreshed = false;
  }
  if (!refreshed) {
    try {
      resetCatalogView();
    } catch {
      /* tolerated */
    }
  }
  updateCatalogUiMeta(getCatalog());
  if (requestAutosave) requestCatalogAutosaveFlush('catalog-reset-default');
  emit('threats-catalog-changed', {
    source: 'reset',
    catalog: {
      name: '',
      version: '',
      threatCount: countThreats(),
    },
  });
  return {
    ok: true,
    report: buildReport(before, true, getCatalog(), [], []),
  };
}

/**
 * Quick meta summary of the currently active catalogue (for UI badges).
 * @returns {{ name: string, version: string, threatCount: number, schemaVersion: number|string }}
 */
export function getCurrentCatalogMeta() {
  const c = getCatalog();
  return {
    name: c?.name || '',
    version: c?.version || '',
    threatCount: countThreats(),
    schemaVersion: c?.schemaVersion || '',
  };
}

// ─── Window entry point ──────────────────────────────────────────────────────
//
// `window.handleCatalogImport` is installed on the next animation frame (or a
// 0-ms timer in non-DOM hosts), after the synchronous import graph has
// completed, so no module evaluated later overwrites it.

if (typeof window !== 'undefined') {
  /**
   * Signature: `(event)` from an <input type="file"> change.
   * @param {Event} ev
   */
  const modernHandleCatalogImport = handleCatalogImportEvent;

  // Install after the import graph has evaluated (see note above).
  const installCatalogImportBridge = () => {
    window.handleCatalogImport = modernHandleCatalogImport;
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(installCatalogImportBridge);
  } else {
    setTimeout(installCatalogImportBridge, 0);
  }

  // Lightweight inspect helper for DevTools.
  window.__RKF_CATALOG__ = Object.freeze({
    importFromFile: importCatalogFromFile,
    importFromJSON: importCatalogFromJSON,
    importFromObject: importCatalogFromObject,
    reset: resetCatalogToDefault,
    meta: getCurrentCatalogMeta,
  });
}
