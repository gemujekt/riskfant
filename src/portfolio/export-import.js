/**
 * @file src/portfolio/export-import.js
 * @module portfolio/export-import
 *
 * Project export and import of the portfolio.
 *
 * Purpose: export one complete project and import it elsewhere (another
 * instance, another device, a colleague, a restore from backup) with the full
 * assessment state, not only its metadata.
 *
 * CONTENT OF AN EXPORT
 *   - Project metadata (name, pack version, progress, tags, timestamps).
 *   - The project's riskfant_* assessment cells as a projected snapshot
 *     (export/customer-json-projection.js):
 *     threat answers, GDPR fields, ISO texts, intermediate results and
 *     autosave copies (rkfAutoSave*), each without internal measure
 *     references/evidence and without the assessment evidence register.
 *   - No global UI preferences (language, dark mode); they belong to the user
 *     context and survive project switches.
 *   - No cross-project state: other portfolio keys are never exported (see the
 *     isProjectStorageKey() contract).
 *
 * INTEGRITY
 *   Every export carries a SHA-256 checksum over the canonically serialized
 *   payload (sorted keys). The import recomputes and compares it; a mismatch
 *   is rejected with a translated message, never corrected silently.
 *
 * SCHEMA VERSION
 *   `schemaVersion` is PORTFOLIO_EXPORT_SCHEMA_VERSION from
 *   ./portfolio-export-contract.js, a version axis of the export file format
 *   only. The import accepts exactly that version: a higher one is rejected
 *   with `schema-newer`, any other with `schema-unknown`. The checksum is
 *   verified against the original payload before the version decision.
 *
 * SECURITY
 *   - No code execution during import (plain data structures).
 *   - Snapshot keys are filtered through isProjectStorageKey() before they are
 *     stored, so a crafted file cannot inject a riskfant_portfolio_* key.
 *   - Blob URLs are revoked after the download.
 *   - The file input hints application/json; the real content check is
 *     JSON.parse plus the shape validation below.
 */

import {
  createProjectWithSnapshot,
  listProjects,
  captureSnapshotForSwap,
  getActiveProjectId,
  readSnapshotForMutation,
} from './projects-store.js';
import { isProjectStorageKey } from './constants.js';
import { effectiveProjectName } from './project-name.js';
import {
  PORTFOLIO_EXPORT_SCHEMA_VERSION,
  checkPortfolioReaderRequirements,
  portfolioExportReaderEnvelope,
  validatePortfolioReaderRequirementShape,
} from './portfolio-export-contract.js';
import { showModal } from '../components/modal.js';
import { pt } from './i18n-portfolio.js';
import { brand } from '../brand/brand-loader.js';
import { buildFilename, snapshotExportIdentity } from '../export/utils.js';
import { exportFileLabel } from '../export/export-file-names.js';
import { flushAnalysisStateNow } from '../core/analysis-flush-registry.js';
// Canonical hashing primitives come from the single integrity source of
// truth, src/export/integrity.js.
import { canonicalStringify, sha256Hex, utf8, INTEGRITY_HASH_PREFIX } from '../export/integrity.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  importCodeForReason,
  importErrorMessage,
} from '../core/import/import-error-taxonomy.js';

/**
 * Exporter identifier from `brand.meta.id` (the Vite define `__RKF_BRAND__`,
 * a constant object). Falls back to 'riskfant' when the define is absent
 * (unit tests).
 */
const EXPORT_BRAND_ID = (brand && brand.meta && brand.meta.id) || 'riskfant';
const EXPORT_APP_NAME = 'riskfant';
const EXPORT_MIME = 'application/json';
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_SNAPSHOT_TOTAL_BYTES = 4 * 1024 * 1024;
const MAX_SNAPSHOT_VALUE_BYTES = 512 * 1024;
const MAX_SNAPSHOT_KEYS = 500;
const MAX_PROJECT_NAME_LENGTH = 160;
const MAX_PROJECT_TEXT_LENGTH = 128;
const MAX_PROJECT_TAGS = 20;
const MAX_PROJECT_TAG_LENGTH = 64;

// ───────────────────────────────────────────────────────────────────────────
// Validation helpers (canonicalStringify and sha256Hex come from
// src/export/integrity.js)
// ───────────────────────────────────────────────────────────────────────────

function utf8Bytes(value) {
  return utf8(value).length;
}

function isShortString(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength;
}

function isOptionalShortString(value, maxLength) {
  return value == null || isShortString(value, maxLength);
}

function validateProjectMeta(project) {
  if (!project || typeof project !== 'object' || Array.isArray(project)) return false;
  if (!isShortString(project.name, MAX_PROJECT_NAME_LENGTH) || !project.name.trim()) return false;
  if (!isOptionalShortString(project.createdAt, MAX_PROJECT_TEXT_LENGTH)) return false;
  if (!isOptionalShortString(project.updatedAt, MAX_PROJECT_TEXT_LENGTH)) return false;
  if (!isOptionalShortString(project.packVersion, MAX_PROJECT_TEXT_LENGTH)) return false;
  if (!isOptionalShortString(project.eaiStatus, MAX_PROJECT_TEXT_LENGTH)) return false;
  if (!isOptionalShortString(project.dsgvoStatus, MAX_PROJECT_TEXT_LENGTH)) return false;
  if (project.threatsReviewed != null && !Number.isFinite(Number(project.threatsReviewed)))
    return false;
  if (project.threatsTotal != null && !Number.isFinite(Number(project.threatsTotal))) return false;
  if (project.tags != null) {
    if (!Array.isArray(project.tags) || project.tags.length > MAX_PROJECT_TAGS) return false;
    if (!project.tags.every((tag) => isShortString(tag, MAX_PROJECT_TAG_LENGTH))) return false;
  }
  return true;
}

function validateSnapshotShape(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  const entries = Object.entries(snapshot);
  if (entries.length > MAX_SNAPSHOT_KEYS) {
    return { ok: false, reason: 'size-limit', details: { maxKeys: MAX_SNAPSHOT_KEYS } };
  }
  let totalBytes = 0;
  for (const [key, value] of entries) {
    if (!isProjectStorageKey(key)) continue;
    if (typeof value !== 'string') return { ok: false, reason: 'invalid-shape' };
    const valueBytes = utf8Bytes(value);
    if (valueBytes > MAX_SNAPSHOT_VALUE_BYTES) {
      return {
        ok: false,
        reason: 'size-limit',
        details: { key, maxValueBytes: MAX_SNAPSHOT_VALUE_BYTES },
      };
    }
    totalBytes += utf8Bytes(key) + valueBytes;
    if (totalBytes > MAX_SNAPSHOT_TOTAL_BYTES) {
      return {
        ok: false,
        reason: 'size-limit',
        details: { maxSnapshotBytes: MAX_SNAPSHOT_TOTAL_BYTES },
      };
    }
  }
  return { ok: true };
}

/**
 * Builds the part of the payload the checksum covers. The checksum itself is
 * not part of it.
 *
 * `minReaderVersion` and `capabilities` are not part of the checksum input:
 * the signed `schemaVersion` already decides which reader may read the file,
 * and tampering with the unsigned fields can only make a reader reject the
 * file (unknown capability, missing declaration), never accept content it does
 * not understand. The recovery router (core/recovery/format-router.js) uses the
 * same key list.
 *
 * @param {object} meta
 * @returns {object}
 */
function buildSignedPayload(meta) {
  return {
    app: meta.app,
    brand: meta.brand,
    exportedAt: meta.exportedAt,
    project: meta.project,
    schemaVersion: meta.schemaVersion,
    snapshot: meta.snapshot,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Export
// ───────────────────────────────────────────────────────────────────────────

/**
 * Flushes pending analysis state of the open project before its snapshot is
 * read, so unsaved edits are part of the export.
 */
async function flushActiveAssessmentBeforeSnapshot(projectId, reason) {
  const activeId = getActiveProjectId();
  if (!activeId || activeId !== projectId) return { ok: true, active: false };
  try {
    const result = await flushAnalysisStateNow(reason);
    if (!result || result.ok !== true) {
      return { ok: false, reason: 'active-snapshot-flush-not-confirmed', result };
    }
    return { ok: true, active: true };
  } catch (err) {
    return { ok: false, reason: 'active-snapshot-flush-threw', error: err };
  }
}

/**
 * Returns a project's snapshot as a flat record. The open project is captured
 * live after a flush so unsaved changes are not lost; other projects return
 * their stored snapshot.
 *
 * @param {string} projectId
 * @returns {Promise<{ok:true, snapshot:Record<string,string>} | {ok:false, reason:string}>}
 */
async function readSnapshotForExport(projectId) {
  const activeId = getActiveProjectId();
  if (activeId && activeId === projectId) {
    // Inspect the persisted cell before a flush can overwrite it. A malformed
    // outer snapshot is recovery evidence, not an empty assessment; exporting
    // must preserve those bytes and fail closed.
    const storedBeforeFlush = readSnapshotForMutation(projectId);
    if (!storedBeforeFlush.ok) return storedBeforeFlush;
    const flushed = await flushActiveAssessmentBeforeSnapshot(
      projectId,
      'portfolio-project-export',
    );
    if (!flushed.ok) return flushed;
    if (getActiveProjectId() !== projectId) {
      return { ok: false, reason: 'active-project-changed-during-export' };
    }
    // Open project: a fresh capture contains the latest edits.
    const captured = captureSnapshotForSwap();
    if (!captured.ok) {
      return { ok: false, reason: captured.reason || 'active-snapshot-capture-failed' };
    }
    return validateSnapshotForExport(captured.snapshot);
  }
  const stored = readSnapshotForMutation(projectId);
  if (!stored.ok) return stored;
  return validateSnapshotForExport(stored.snapshot);
}

function validateSnapshotForExport(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, reason: 'snapshot-shape-invalid' };
  }
  const rawAutosave = snapshot.riskfant_risk_assessment_autosave;
  if (rawAutosave != null) {
    if (typeof rawAutosave !== 'string' || rawAutosave === '') {
      return { ok: false, reason: 'autosave-raw-invalid' };
    }
    let autosave;
    try {
      autosave = JSON.parse(rawAutosave);
    } catch (error) {
      return { ok: false, reason: 'autosave-json-invalid', error };
    }
    if (!autosave || typeof autosave !== 'object' || Array.isArray(autosave)) {
      return { ok: false, reason: 'autosave-shape-invalid' };
    }
  }
  return { ok: true, snapshot };
}

async function resolveOfflineCustomizationProjection(snapshot) {
  const { verifyAssessmentCustomizationSnapshot } =
    await import('../controls/assessment-customization-contract.js');
  const verified = verifyAssessmentCustomizationSnapshot(snapshot, { includeAutosave: true });
  if (!verified.ok) {
    const reason =
      verified.reason === 'customization-controls-outside-profile'
        ? 'customization-control-outside-profile'
        : verified.reason;
    return {
      ok: false,
      reason,
      details: { contractReason: verified.reason, ...(verified.details || {}) },
    };
  }
  const normalizedSnapshot = verified.snapshot;
  return { ok: true, snapshot: normalizedSnapshot };
}

/**
 * Builds the complete portfolio export file (envelope, reader requirements,
 * checksum) from project metadata and the complete snapshot.
 * Pure function without DOM or storage, so round-trip tests use the real
 * exporter layout instead of rebuilding it.
 *
 * @param {object} project registry entry of the project
 * @param {Record<string, string>} snapshot complete snapshot
 * @param {{exportedAt?: string}} [options]
 * @returns {Promise<object>}
 */
export async function buildPortfolioExportPayload(
  project,
  snapshot,
  { exportedAt = new Date().toISOString() } = {},
) {
  // Metadata without `id`: the id is installation-specific and the import
  // assigns a new one to avoid collisions in the receiving store.
  // `createdAt` / `updatedAt` stay so the receiver sees the original dates.
  const projectMeta = {
    name: String(project.name || ''),
    createdAt: project.createdAt || null,
    updatedAt: project.updatedAt || null,
    packVersion: project.packVersion || 'current',
    threatsReviewed: Number(project.threatsReviewed) || 0,
    threatsTotal: Number(project.threatsTotal) || 50,
    eaiStatus: project.eaiStatus || 'not_started',
    dsgvoStatus: project.dsgvoStatus || 'not_started',
    tags: Array.isArray(project.tags) ? project.tags.slice() : [],
  };

  const payloadBase = {
    schemaVersion: PORTFOLIO_EXPORT_SCHEMA_VERSION,
    ...portfolioExportReaderEnvelope(),
    app: EXPORT_APP_NAME,
    brand: EXPORT_BRAND_ID,
    exportedAt,
    project: projectMeta,
    snapshot,
  };

  const canonical = canonicalStringify(buildSignedPayload(payloadBase));
  const checksum = INTEGRITY_HASH_PREFIX + (await sha256Hex(canonical));
  return { ...payloadBase, checksum };
}

/**
 * Exports a project as a JSON download with metadata, snapshot and SHA-256
 * checksum.
 *
 * @param {string} projectId
 * @returns {Promise<{ok:true, filename:string} | {ok:false, reason:string}>}
 */
export async function exportProject(projectId) {
  const listed = listProjects().find((p) => p.id === projectId);
  if (!listed) return { ok: false, reason: 'unknown-project' };

  const snapshotRead = await readSnapshotForExport(projectId);
  if (!snapshotRead.ok) return snapshotRead;
  const rawSnapshot = snapshotRead.snapshot;
  // Named as the portfolio lists it.
  const project = {
    ...listed,
    name: effectiveProjectName(listed.name, snapshotExportIdentity(rawSnapshot).systemName),
  };
  const customizationProjection = await resolveOfflineCustomizationProjection(rawSnapshot);
  // The stage tells the caller that the customisation profile, not the
  // stored data, blocks the export (user notice names the right cause).
  if (!customizationProjection.ok) return { ...customizationProjection, stage: 'customization' };
  const snapshot = customizationProjection.snapshot || rawSnapshot;

  const fullPayload = await buildPortfolioExportPayload(project, snapshot);
  const serialized = JSON.stringify(fullPayload, null, 2);

  // Same Assessment-ID as the assessment's own reports.
  const filename = buildFilename(
    exportFileLabel(null, 'portfolioProject'),
    'json',
    snapshotExportIdentity(snapshot, { projectName: project.name, projectId }),
  );

  try {
    triggerDownload(serialized, filename);
    return { ok: true, filename };
  } catch (err) {
    console.error('[portfolio/export] download failed:', err);
    return { ok: false, reason: 'download-failed' };
  }
}

/**
 * Starts a file download. Separate helper so tests can replace it.
 *
 * @param {string} content
 * @param {string} filename
 */
function triggerDownload(content, filename) {
  const blob = new Blob([content], { type: EXPORT_MIME });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.className = 'portfolio-download-anchor';
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    // Deferred: some browsers process the click after the current tick and
    // need the href to stay valid until then.
    setTimeout(() => {
      try {
        a.remove();
      } catch (_e) {
        /* ignore */
      }
      try {
        URL.revokeObjectURL(url);
      } catch (_e) {
        /* ignore */
      }
    }, 0);
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Import: validation
// ───────────────────────────────────────────────────────────────────────────

/**
 * Checks shape, checksum and schema version of a parsed export file, in this
 * order: (1) shape, (2) checksum against the original payload, (3) schema
 * version and reader requirements. Returns the validated payload, or a
 * structured reason code the caller translates.
 *
 * @param {unknown} parsed result of JSON.parse
 * @returns {Promise<
 *   | {ok:true, payload:object}
 *   | {ok:false, reason:'invalid-shape'|'schema-newer'|'schema-unknown'|'reader-newer'|
 *      'capability-unsupported'|'checksum-fail'|'size-limit',
 *      details?: object}
 * >}
 */
export async function validateImportPayload(parsed) {
  // a) Basic shape
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  const { schemaVersion, app, brand, exportedAt, project, snapshot, checksum } = parsed;

  if (
    typeof schemaVersion !== 'number' ||
    typeof checksum !== 'string' ||
    typeof exportedAt !== 'string' ||
    !project ||
    typeof project !== 'object' ||
    !snapshot ||
    typeof snapshot !== 'object'
  ) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (
    !isOptionalShortString(app, MAX_PROJECT_TEXT_LENGTH) ||
    !isOptionalShortString(brand, MAX_PROJECT_TEXT_LENGTH) ||
    !isShortString(exportedAt, MAX_PROJECT_TEXT_LENGTH) ||
    !isShortString(checksum, MAX_PROJECT_TEXT_LENGTH)
  ) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (!validateProjectMeta(project)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (!validatePortfolioReaderRequirementShape(parsed)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  const snapshotValidation = validateSnapshotShape(snapshot);
  if (!snapshotValidation.ok) return snapshotValidation;

  // b) Checksum against the original payload.
  const canonical = canonicalStringify(buildSignedPayload(parsed));
  const expected = INTEGRITY_HASH_PREFIX + (await sha256Hex(canonical));
  if (expected !== checksum) {
    return { ok: false, reason: 'checksum-fail' };
  }

  // c) Version decision after a verified checksum: exactly the current
  // schema is readable.
  if (schemaVersion > PORTFOLIO_EXPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: 'schema-newer',
      details: { have: schemaVersion, want: PORTFOLIO_EXPORT_SCHEMA_VERSION },
    };
  }
  if (schemaVersion !== PORTFOLIO_EXPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: 'schema-unknown',
      details: { have: schemaVersion, want: PORTFOLIO_EXPORT_SCHEMA_VERSION },
    };
  }
  const readerDecision = checkPortfolioReaderRequirements(parsed);
  if (readerDecision) return readerDecision;

  const customizationProjection = await resolveOfflineCustomizationProjection(parsed.snapshot);
  if (!customizationProjection.ok) return customizationProjection;
  const normalizedSnapshot = customizationProjection.snapshot || parsed.snapshot;
  if (normalizedSnapshot !== parsed.snapshot) {
    const normalizedPayload = { ...parsed, snapshot: normalizedSnapshot };
    const normalizedCanonical = canonicalStringify(buildSignedPayload(normalizedPayload));
    normalizedPayload.checksum = INTEGRITY_HASH_PREFIX + (await sha256Hex(normalizedCanonical));
    return { ok: true, payload: normalizedPayload };
  }
  return {
    ok: true,
    payload: parsed,
  };
}

/**
 * Reads a File as text (FileReader wrapped in a Promise).
 *
 * @param {File} file
 * @returns {Promise<string>}
 */
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read-failed'));
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Reads and validates a file. Single entry point for every import UI variant
 * (file picker, drag and drop).
 *
 * @param {File} file
 * @returns {Promise<
 *   | {ok:true, payload:object, file:File}
 *   | {ok:false, reason:string, details?:object}
 * >}
 */
export async function parseImportFile(file) {
  if (!file) return { ok: false, reason: 'no-file' };
  if (typeof file.size === 'number' && file.size > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, reason: 'size-limit', details: { maxBytes: MAX_IMPORT_FILE_BYTES } };
  }
  let text;
  try {
    text = await readFileAsText(file);
  } catch (err) {
    console.warn('[portfolio/import] readFileAsText failed:', err);
    return { ok: false, reason: 'read-failed' };
  }
  if (utf8Bytes(text) > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, reason: 'size-limit', details: { maxBytes: MAX_IMPORT_FILE_BYTES } };
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // A file that is not JSON at all is named as such; 'invalid-shape'
    // stays reserved for JSON that is not a valid portfolio export.
    return { ok: false, reason: 'not-json' };
  }

  const validation = await validateImportPayload(parsed);
  if (!validation.ok) {
    // Valid JSON of another application file type (combined assessment,
    // project file, assessment package, catalog, ...) names that type and the
    // import route instead of "not a valid export file".
    if (validation.reason === 'invalid-shape') {
      const kind = detectAppFileKind(parsed);
      if (kind !== APP_FILE_KINDS.UNKNOWN && kind !== APP_FILE_KINDS.PORTFOLIO_EXPORT)
        return { ok: false, reason: 'wrong-format', details: { kind } };
    }
    return validation;
  }
  return { ok: true, payload: validation.payload, file };
}

// ───────────────────────────────────────────────────────────────────────────
// Import: commit
// ───────────────────────────────────────────────────────────────────────────

/**
 * Returns a free project name: on a conflict " (Import)" is appended, on a
 * repeated conflict " (Import 2)" and so on.
 *
 * @param {string} proposed
 * @returns {{ name:string, adjusted:boolean }}
 */
export function resolveNameConflict(proposed) {
  const existing = new Set(listProjects().map((p) => (p.name || '').toLowerCase()));
  const base = String(proposed || '').trim() || 'Import';
  if (!existing.has(base.toLowerCase())) return { name: base, adjusted: false };

  const importSuffix = ' (Import)';
  let candidate = base + importSuffix;
  if (!existing.has(candidate.toLowerCase())) return { name: candidate, adjusted: true };

  for (let i = 2; i < 1000; i++) {
    candidate = `${base} (Import ${i})`;
    if (!existing.has(candidate.toLowerCase())) return { name: candidate, adjusted: true };
  }
  // Fallback after 1000 taken names.
  return { name: `${base} (Import ${Date.now()})`, adjusted: true };
}

/**
 * Prepares the snapshot of an imported project: drops every key outside the
 * per-project assessment namespace, so a crafted export file cannot inject a
 * `riskfant_portfolio_*` key, and enforces the size limits.
 *
 * @param {Record<string,unknown>} snapshot
 * @returns {{ok:true, filtered:number, snapshot:Record<string,string>} | {ok:false, reason:string}}
 */
function prepareSnapshotForImportedProject(snapshot) {
  const clean = {};
  let filtered = 0;
  let totalBytes = 0;
  for (const [k, v] of Object.entries(snapshot || {})) {
    if (!isProjectStorageKey(k)) {
      filtered++;
      continue;
    }
    if (typeof v !== 'string') {
      filtered++;
      continue;
    }
    const valueBytes = utf8Bytes(v);
    if (valueBytes > MAX_SNAPSHOT_VALUE_BYTES) return { ok: false, reason: 'size-limit' };
    totalBytes += utf8Bytes(k) + valueBytes;
    if (totalBytes > MAX_SNAPSHOT_TOTAL_BYTES) return { ok: false, reason: 'size-limit' };
    clean[k] = v;
  }
  return { ok: true, filtered, snapshot: clean };
}

/**
 * Performs the import: creates a new project with the metadata and stores its
 * snapshot. The project id is always new, whatever the file contains.
 *
 * @param {object} payload validated export payload
 * @param {string} [nameOverride] name confirmed by the user
 * @returns {Promise<{ok:true, project:object, filteredSnapshotKeys:number} | {ok:false, reason:string}>}
 */
export async function commitImport(payload, nameOverride) {
  if (!payload || !payload.project) return { ok: false, reason: 'invalid-payload' };
  const m = payload.project;
  const desiredName = (nameOverride != null ? nameOverride : m.name) || 'Import';
  const { name } = resolveNameConflict(desiredName);

  const prepared = prepareSnapshotForImportedProject(payload.snapshot || {});
  if (!prepared.ok) return prepared;
  const created = await createProjectWithSnapshot(
    {
      name,
      // createdAt and updatedAt are new: the import is a new project and is
      // listed on top.
      packVersion: m.packVersion || 'current',
      threatsReviewed: Number(m.threatsReviewed) || 0,
      threatsTotal: Number(m.threatsTotal) || 50,
      eaiStatus: m.eaiStatus || 'not_started',
      dsgvoStatus: m.dsgvoStatus || 'not_started',
      tags: Array.isArray(m.tags) ? m.tags.slice() : [],
    },
    prepared.snapshot,
  );
  return created?.ok
    ? { ok: true, project: created.project, filteredSnapshotKeys: prepared.filtered }
    : { ...(created || {}), ok: false, reason: created?.reason || 'project-create-failed' };
}

// ───────────────────────────────────────────────────────────────────────────
// Import-UI: Dialog
// ───────────────────────────────────────────────────────────────────────────

/**
 * Opens the import dialog: file picker plus drop zone, live validation,
 * a preview with an editable name, and a commit only on an explicit click.
 *
 * @param {(created:object) => void} [onImported] callback after success
 */
export function showImportDialog(onImported, options = {}) {
  /** @type {object | null} */
  let currentPayload = null;
  /** @type {boolean} */
  let confirmed = false;
  /** @type {number} guards async parses so older reads cannot overwrite a newer selection */
  let fileReadSeq = 0;

  // ── DOM: drop zone, file input, preview ────────────────────────────────
  const body = document.createElement('div');

  const dropZone = document.createElement('label');
  dropZone.setAttribute('for', 'rkf-portfolio-import-file');
  dropZone.className = 'import-drop-zone';

  const dropIcon = document.createElement('div');
  dropIcon.setAttribute('aria-hidden', 'true');
  dropIcon.innerHTML =
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor"' +
    '     stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />' +
    '  <polyline points="17 8 12 3 7 8" />' +
    '  <line x1="12" y1="3" x2="12" y2="15" />' +
    '</svg>';

  const dropHint = document.createElement('div');
  dropHint.textContent = pt('portfolio.dlg.import.dropHint', 'Datei hier ablegen oder auswählen');

  const browseBtn = document.createElement('span');
  browseBtn.className = 'portfolio-file-browse-pill';
  browseBtn.textContent = pt('portfolio.dlg.import.browse', 'Datei wählen …');

  dropZone.appendChild(dropIcon);
  dropZone.appendChild(dropHint);
  dropZone.appendChild(browseBtn);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.id = 'rkf-portfolio-import-file';
  fileInput.accept = '.json,application/json';
  fileInput.className = 'portfolio-file-input-hidden';
  dropZone.appendChild(fileInput);

  body.appendChild(dropZone);

  // Error / status line
  const msg = document.createElement('div');
  msg.className = 'import-msg';
  msg.setAttribute('aria-live', 'polite');
  body.appendChild(msg);

  // Preview (empty until a file is valid)
  const preview = document.createElement('div');
  preview.className = 'import-preview';
  preview.hidden = true;
  body.appendChild(preview);

  // Name input (rendered in the preview, referenced here for the confirm button)
  let nameInput = null;

  // ── Handlers ────────────────────────────────────────────────────────────
  async function handleFile(file) {
    const readSeq = ++fileReadSeq;
    resetPreview();
    msg.classList.remove('is-error');
    msg.textContent = pt('portfolio.dlg.import.checking', 'Datei wird geprüft …');

    const res = await parseImportFile(file);
    if (readSeq !== fileReadSeq) return;
    if (!res.ok) {
      showError(res.reason, res.details);
      return;
    }
    currentPayload = res.payload;
    msg.textContent = '';
    renderPreview(currentPayload);
    refreshConfirmState();
  }

  function showError(reason, details) {
    currentPayload = null;
    preview.hidden = true;

    let text;
    if (reason === 'schema-newer') {
      text = pt(
        'portfolio.dlg.import.schemaNewer',
        'Diese Datei wurde mit einer neueren Version von riskfant erstellt. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut. (Dateiformat {have}, unterstützt bis {want})',
        { have: details?.have, want: details?.want },
      );
    } else if (reason === 'reader-newer') {
      text = pt(
        'portfolio.dlg.import.readerNewer',
        'Diese Datei wurde mit einer neueren Version von riskfant erstellt. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut. (Dateiformat {have}, unterstützt bis {want})',
        { have: details?.have, want: details?.want },
      );
    } else if (reason === 'capability-unsupported') {
      // Internal capability identifiers help support, not the user.
      console.warn('[portfolio/import] unsupported capabilities:', details?.unknown || []);
      text = pt(
        'portfolio.dlg.import.capabilityUnsupported',
        'Diese Datei nutzt Funktionen einer neueren Version von riskfant. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut.',
      );
    } else if (reason === 'schema-unknown') {
      text = pt(
        'portfolio.dlg.import.schemaUnknown',
        'Das Format dieser Datei ist unbekannt. Sie ist möglicherweise beschädigt oder stammt aus einer sehr alten Version. Exportieren Sie das Assessment erneut aus der Quelle.',
        { have: details?.have },
      );
    } else if (reason === 'checksum-fail') {
      text = pt(
        'portfolio.dlg.import.checksumFail',
        'Die Datei wurde nach dem Export verändert oder ist beschädigt. Verwenden Sie die Originaldatei oder exportieren Sie das Assessment erneut.',
      );
    } else if (reason === 'size-limit') {
      text = pt(
        'portfolio.dlg.import.sizeLimit',
        'Die Datei ist zu groß für den Import. Teilen Sie die Inhalte auf mehrere Assessments auf oder wenden Sie sich an die Stelle, von der Sie die Anwendung erhalten haben.',
      );
    } else if (
      [
        IMPORT_ERROR_CODES.NOT_JSON,
        IMPORT_ERROR_CODES.WRONG_FORMAT,
        IMPORT_ERROR_CODES.READ_FAILED,
      ].includes(importCodeForReason(reason))
    ) {
      // Shared import taxonomy (DE/EN message plus a hint on what to do).
      text = importErrorMessage(importCodeForReason(reason), { ...details }, pt, {
        prefix: false,
      });
    } else {
      text = pt(
        'portfolio.dlg.import.invalid',
        'Diese Datei ist keine Projektdatei von riskfant. Wählen Sie eine Datei, die Sie über „Exportieren“ im Portfolio erstellt haben.',
      );
    }
    msg.classList.add('is-error');
    msg.textContent = text;
    refreshConfirmState();
  }

  function resetPreview() {
    preview.hidden = true;
    preview.innerHTML = '';
    nameInput = null;
  }

  function renderPreview(payload) {
    preview.innerHTML = '';
    preview.hidden = false;

    const p = payload.project || {};
    const conflict = resolveNameConflict(p.name || 'Import');

    const title = document.createElement('div');
    title.textContent = pt('portfolio.dlg.import.preview', 'Vorschau');
    title.className = 'import-preview-title';
    preview.appendChild(title);

    const origin = document.createElement('div');
    const exportedDate = fmtShortDate(payload.exportedAt);
    origin.textContent = pt(
      'portfolio.dlg.import.fileOrigin',
      'Quelle: riskfant-Assessment-Export ({brand}, {date})',
      { brand: payload.brand || 'unknown', date: exportedDate },
    );
    origin.className = 'import-preview-origin';
    preview.appendChild(origin);

    // No schema version line: an internal format value.

    const meta = document.createElement('div');
    meta.className = 'import-preview-meta';
    appendMetaRow(meta, pt('portfolio.col.name', 'Name'), p.name || '-');
    appendMetaRow(
      meta,
      pt('portfolio.col.threats', 'Bedrohungen'),
      `${Number(p.threatsReviewed) || 0} / ${Number(p.threatsTotal) || 50}`,
    );
    appendMetaRow(meta, pt('portfolio.col.eaiAct', 'EU AI Act'), labelForStatus(p.eaiStatus));
    appendMetaRow(
      meta,
      pt('portfolio.col.gdpr', 'DSGVO-Bearbeitungsstand'),
      labelForStatus(p.dsgvoStatus),
    );
    appendMetaRow(meta, pt('portfolio.col.pack', 'Paket'), labelForPack(p.packVersion));
    if (Array.isArray(p.tags) && p.tags.length) {
      appendMetaRow(meta, 'Tags', p.tags.join(' · '));
    }
    preview.appendChild(meta);

    const lbl = document.createElement('label');
    lbl.setAttribute('for', 'rkf-portfolio-import-name');
    lbl.textContent = pt('portfolio.dlg.import.fieldName', 'Name für den Import');
    lbl.className = 'import-preview-label';
    preview.appendChild(lbl);

    nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'rkf-portfolio-import-name';
    nameInput.value = conflict.name;
    nameInput.autocomplete = 'off';
    nameInput.setAttribute('spellcheck', 'false');
    nameInput.className = 'import-preview-input';
    nameInput.addEventListener('input', refreshConfirmState);
    preview.appendChild(nameInput);

    if (conflict.adjusted) {
      const note = document.createElement('p');
      note.textContent = pt(
        'portfolio.dlg.import.nameConflict',
        'Ein Assessment mit diesem Namen gibt es bereits. Der Name oben wurde deshalb angepasst. Sie können ihn ändern.',
      );
      note.className = 'import-preview-note';
      preview.appendChild(note);
    }
  }

  function appendMetaRow(container, k, v) {
    const kEl = document.createElement('div');
    kEl.textContent = k;
    kEl.className = 'import-preview-meta-key';
    const vEl = document.createElement('div');
    vEl.textContent = v;
    vEl.className = 'import-preview-meta-value';
    container.appendChild(kEl);
    container.appendChild(vEl);
  }

  function labelForStatus(s) {
    const m = {
      complete: pt('portfolio.status.complete', 'Abgeschlossen'),
      partial: pt('portfolio.status.partial', 'Teilweise'),
      not_started: pt('portfolio.status.not_started', 'Nicht gestartet'),
    };
    return m[s] || s || '-';
  }
  function labelForPack(v) {
    const m = {
      current: pt('portfolio.pack.current', 'Aktuell'),
      outdated: pt('portfolio.pack.outdated', 'Veraltet'),
      incompatible: pt('portfolio.pack.incompatible', 'Inkompatibel'),
    };
    return m[v] || v || '-';
  }
  function fmtShortDate(iso) {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  }

  // One import commit at a time (double click).
  let importing = false;
  function setImportBusy(busy) {
    const btn = document.querySelector('[data-role="import-confirm"]');
    if (!btn) return;
    if (busy) {
      btn.disabled = true;
      btn.classList.add('is-disabled');
      btn.setAttribute('aria-busy', 'true');
      return;
    }
    btn.removeAttribute('aria-busy');
    refreshConfirmState();
  }

  function refreshConfirmState() {
    const btn = document.querySelector('[data-role="import-confirm"]');
    if (!btn) return;
    if (importing) return;
    const valid = !!currentPayload && !!nameInput && nameInput.value.trim().length > 0;
    btn.disabled = !valid;
    btn.classList.toggle('is-disabled', !valid);
  }

  // Drag-and-Drop
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('is-dragging');
  });
  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('is-dragging');
  });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('is-dragging');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  // File picker
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) handleFile(file);
    try {
      fileInput.value = '';
    } catch {
      /* tolerated */
    }
  });

  // ── Modal ──────────────────────────────────────────────────────────────
  // The package dialog hands over a portfolio project export
  // the user already chose; it is checked right away instead of asking for
  // the same file a second time.
  if (options?.initialFile) queueMicrotask(() => handleFile(options.initialFile));
  const controller = showModal({
    title: pt('portfolio.dlg.import.title', 'Klassischen Assessment-Export importieren'),
    content: body,
    closeable: true,
    buttons: [
      {
        label: pt('portfolio.dlg.new.cancel', 'Abbrechen'),
        class: 'secondary',
        onclick: () => {
          // A running commit cannot be cancelled; the dialog stays until its
          // result is known.
          if (importing) return;
          controller.close();
        },
      },
      {
        label: pt('portfolio.dlg.import.confirm', 'Importieren'),
        class: 'primary',
        onclick: () => {
          if (importing) return;
          if (!currentPayload || !nameInput) return;
          const desired = nameInput.value.trim();
          if (!desired) {
            nameInput.focus();
            return;
          }
          importing = true;
          setImportBusy(true);
          void commitImport(currentPayload, desired)
            .then(finishImport, (error) =>
              finishImport({ ok: false, reason: 'repository-operation-failed', error }),
            )
            .finally(() => {
              importing = false;
              setImportBusy(false);
            });
        },
      },
    ],
    onClose: () => {
      // Nothing to clean up on cancel: only commitImport() persists.
      if (!confirmed) {
        currentPayload = null;
      }
    },
  });

  function finishImport(res) {
    if (!res.ok) {
      // The file already passed validation and preview: only a payload or
      // size rejection is a file problem; anything else failed while the
      // assessment was being created (storage, repository).
      console.warn('[portfolio/import] commit failed:', res.reason, res.error || '');
      msg.classList.add('is-error');
      if (res.reason === 'size-limit') {
        msg.textContent = pt(
          'portfolio.dlg.import.sizeLimit',
          'Die Datei ist zu groß für den Import. Teilen Sie die Inhalte auf mehrere Assessments auf oder wenden Sie sich an die Stelle, von der Sie die Anwendung erhalten haben.',
        );
      } else if (res.reason === 'invalid-payload') {
        msg.textContent = pt(
          'portfolio.dlg.import.invalid',
          'Diese Datei ist keine Projektdatei von riskfant. Wählen Sie eine Datei, die Sie über „Exportieren“ im Portfolio erstellt haben.',
        );
      } else {
        msg.textContent = pt(
          'portfolio.dlg.import.commitFailed',
          'Das Assessment konnte nicht angelegt werden. Ihre bestehenden Daten bleiben unverändert. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
        );
      }
      return;
    }
    confirmed = true;
    controller.close();
    if (typeof onImported === 'function') {
      try {
        onImported(res.project);
      } catch (err) {
        console.error('[portfolio/import] onImported failed:', err);
      }
    }
  }

  // After mounting: tag the confirm button (disabled until a file is valid).
  requestAnimationFrame(() => {
    // The primary button is the second entry of the buttons array.
    const footer = controller.element.querySelector('.rkf-modal-footer');
    if (footer) {
      const primary = footer.querySelector('.rkf-modal-btn.primary');
      if (primary) primary.setAttribute('data-role', 'import-confirm');
    }
    refreshConfirmState();
  });
}
