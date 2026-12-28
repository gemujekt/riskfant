/**
 * @file src/portfolio/projects-store.js
 * @module portfolio/projects-store
 *
 * Project store of the portfolio on the assessment repository
 * (portfolio-repository-store.js):
 *   - the project list (metadata only) in the registry document,
 *   - the active project pointer,
 *   - one document per project with its project-owned assessment cells.
 *
 * Contract:
 *   1. Project metadata (name, counts, pack version) lives in the registry
 *      row; content (answers, threats) lives ONLY in the project document.
 *      `listProjects()` therefore renders the overview without reading any
 *      project document.
 *   2. Registry rows, documents and the pointer commit through the portfolio
 *      repository store (one batch, mirror advanced only on success). Every
 *      mutating function returns a promise.
 *   3. The pointer never moves without the working document: opening a
 *      project is a head switch.
 */

import { PACK_STATUS, PORTFOLIO_PROJECT_DELETED_EVENT, isProjectStorageKey } from './constants.js';
import { pt } from './i18n-portfolio.js';
import { computeProjectMeta, DEFAULT_THREATS_TOTAL } from './progress-extract.js';
import { randomUuidV4 } from '../utils/random-uuid.js';
import { validateProjectEntries } from './project-metadata-contract.js';
import { documentProjectName } from './project-name.js';
import {
  captureWorkingWindow,
  createRepositoryProject,
  deleteRepositoryProject,
  persistRepositoryProjectDocument,
  readRepositoryProjectSnapshot,
  repositoryActiveProjectId,
  repositoryProjects,
  repositoryProjectsStrict,
  repositoryWorkingLockReason,
  scanRepositoryProjectTraces,
  switchActiveProject,
  updateRepositoryProjects,
  PORTFOLIO_PROJECTS_UNCHANGED as UNCHANGED_REGISTRY,
  PORTFOLIO_REMAINING_REPOSITORY_TRACES,
  PORTFOLIO_REMAINING_TRACE_SCAN_UNAVAILABLE,
  PORTFOLIO_WORKING_DOCUMENT_LOCKED,
} from './portfolio-repository-store.js';

const AUTOSAVE_KEY = 'riskfant_risk_assessment_autosave';

/** Remaining trace named in a delete result: the browser storage scan found the project. */
export const LOCAL_STORAGE_TRACES = 'local-storage-traces';
/** The browser storage scan could not run. */
export const LOCAL_STORAGE_SCAN_UNAVAILABLE = 'local-storage-scan-unavailable';

// ── Helpers ─────────────────────────────────────────────────────────────────

// UUID v4 also outside a secure context (plain http has no randomUUID):
// crypto.getRandomValues, never Math.random or a timestamp.
function makeId() {
  return randomUuidV4();
}

function nowIso() {
  return new Date().toISOString();
}

/** A project document: a plain object of project-owned keys with raw string values. */
function strictSnapshotObject(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, reason: 'project-snapshot-shape-invalid' };
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (!isProjectStorageKey(key) || typeof value !== 'string') {
      return { ok: false, reason: 'project-snapshot-entry-invalid' };
    }
  }
  try {
    return { ok: true, snapshot, raw: JSON.stringify(snapshot) };
  } catch (error) {
    return { ok: false, reason: 'project-snapshot-serialization-failed', error };
  }
}

/**
 * The pre-main bootstrap installs this synchronous capability. Keeping the
 * storage layer defensive as well means an ownership loss after boot cannot
 * turn a UI race into a cross-assessment write.
 */
export function assertSingleWriterOwnership() {
  try {
    const api = globalThis.window?.__RKF_SINGLE_WRITER__ || globalThis.__RKF_SINGLE_WRITER__;
    if (!api) {
      return globalThis.__RKF_SINGLE_WRITER_REQUIRED__ === true
        ? { ok: false, reason: 'single-writer-ownership-unavailable' }
        : { ok: true, skipped: true };
    }
    if (typeof api.assertOwnership !== 'function') {
      return api.state === 'owner' || api.owned === true
        ? { ok: true }
        : { ok: false, reason: 'single-writer-ownership-unavailable' };
    }
    const result = api.assertOwnership();
    return result?.ok === true
      ? result
      : {
          ok: false,
          reason: result?.reason || 'single-writer-ownership-lost',
          ownership: result || null,
        };
  } catch (error) {
    return { ok: false, reason: 'single-writer-ownership-check-failed', error };
  }
}

function projectMetaFor(snapshot) {
  try {
    return { ok: true, meta: computeProjectMeta(snapshot) || {} };
  } catch (error) {
    return { ok: false, reason: 'project-meta-compute-failed', error };
  }
}

function buildProjectRecord(partial = {}, derivedMeta = null) {
  const id = partial.id || makeId();
  // The default name is resolved from i18n at creation time and stored as
  // project data. A later language switch keeps the name on purpose: a
  // project carries a proper name, not a UI translation. The fallback only
  // applies before the i18n bridge is initialised (early boot).
  return {
    id,
    name: partial.name || pt('portfolio.untitledProject', 'Neues Assessment'),
    createdAt: partial.createdAt || nowIso(),
    updatedAt: partial.updatedAt || nowIso(),
    packVersion: partial.packVersion || PACK_STATUS.CURRENT,
    threatsReviewed: Number(partial.threatsReviewed) || 0,
    // Shares progress-extract.js's single-sourced catalog-size fallback. The
    // seed is briefly visible in the portfolio list for a freshly created,
    // still-empty project until the first save writes the real count.
    threatsTotal: Number(partial.threatsTotal) || DEFAULT_THREATS_TOTAL,
    eaiStatus: partial.eaiStatus || 'not_started',
    dsgvoStatus: partial.dsgvoStatus || 'not_started',
    tags: Array.isArray(partial.tags) ? partial.tags.slice() : [],
    ...(derivedMeta && typeof derivedMeta === 'object' ? derivedMeta : {}),
    ...(partial.recoveryRestoredAt
      ? {
          recoveryRestoredAt: String(partial.recoveryRestoredAt),
          recoverySourceAppVersion: String(partial.recoverySourceAppVersion || ''),
          recoverySourceId: String(partial.recoverySourceId || ''),
          recoveryOfProjectId: String(partial.recoveryOfProjectId || ''),
        }
      : {}),
    ...(partial.snapshotRecoveryStatus
      ? {
          snapshotRecoveryStatus: String(partial.snapshotRecoveryStatus),
          snapshotRecoveryReason: String(partial.snapshotRecoveryReason || ''),
          snapshotRecoveryTransactionId: String(partial.snapshotRecoveryTransactionId || ''),
        }
      : {}),
  };
}

/** Registry row for a project built from its complete snapshot (same record
 * rules as every created project). */
export function prepareRepositoryProjectRecord(partial = {}, snapshot = {}) {
  const checked = strictSnapshotObject(snapshot);
  if (!checked.ok) return { ...checked, reason: 'project-creation-snapshot-invalid' };
  const derived = projectMetaFor(checked.snapshot);
  if (!derived.ok) return derived;
  const project = buildProjectRecord(partial, derived.meta);
  const valid = validateProjectEntries([project]);
  return valid.ok
    ? { ok: true, project }
    : { ok: false, reason: 'project-creation-project-invalid', details: valid.reason };
}

// ── Project metadata ────────────────────────────────────────────────────────

/**
 * The complete project list (metadata only, no content).
 * @returns {Array<object>}
 */
export function listProjects() {
  return repositoryProjects();
}

/**
 * Strict project-list read for mutation preflights: an unavailable
 * repository is a failure, never an empty portfolio.
 */
export function listProjectsStrict() {
  return repositoryProjectsStrict();
}

/**
 * One project metadata object (or null).
 * @param {string} id
 * @returns {object | null}
 */
export function getProject(id) {
  return listProjects().find((p) => p.id === id) || null;
}

/**
 * Create one assessment from an already complete snapshot. The document and
 * the registry row commit in one batch with the row last, so the overview
 * can only observe either no assessment or the exact complete assessment.
 *
 * @param {object} partial project metadata (name/tags/etc.)
 * @param {Record<string,string>} snapshot complete project-owned snapshot
 * @returns {Promise<{ok:true, project:object, snapshotRaw:string}|{ok:false,reason:string}>}
 */
export async function createProjectWithSnapshot(partial = {}, snapshot = {}) {
  const owner = assertSingleWriterOwnership();
  if (!owner.ok) return owner;
  const checked = strictSnapshotObject(snapshot);
  if (!checked.ok) return { ...checked, reason: 'project-creation-snapshot-invalid' };
  const derived = projectMetaFor(checked.snapshot);
  if (!derived.ok) return { ...derived, reason: 'project-creation-meta-compute-failed' };
  const project = buildProjectRecord(partial, derived.meta);
  const projectCheck = validateProjectEntries([project]);
  if (!projectCheck.ok) {
    return { ok: false, reason: 'project-creation-project-invalid', details: projectCheck.reason };
  }
  return createRepositoryProject({ project, snapshot: checked.snapshot });
}

async function updateProjectInRepository(id, patch = {}, { skipUnchanged = false } = {}) {
  let next = null;
  let unchanged = false;
  const committed = await updateRepositoryProjects((projects) => {
    const index = projects.findIndex((project) => project.id === id);
    if (index < 0) return null;
    const current = projects[index];
    // Metadata sync: no new registry revision when the derived
    // metadata did not change; `updatedAt` alone is no change.
    if (
      skipUnchanged &&
      Object.entries(patch).every(
        ([key, value]) =>
          key === 'updatedAt' || JSON.stringify(current[key]) === JSON.stringify(value),
      )
    ) {
      unchanged = true;
      next = { ...current };
      return UNCHANGED_REGISTRY;
    }
    next = { ...current, ...patch, id, updatedAt: nowIso() };
    const all = projects.slice();
    all[index] = next;
    return all;
  });
  if (unchanged) return next;
  return committed.ok ? next : null;
}

/**
 * Patch a project metadata object; sets updatedAt automatically.
 * @param {string} id
 * @param {object} patch
 * @returns {Promise<object | null>} new metadata, or null for an unknown id
 *   or a refused commit
 */
export function updateProject(id, patch) {
  return updateProjectInRepository(id, patch);
}

/**
 * Delete a project's metadata AND document. Irreversible. `complete` is true
 * only when the leak scan of the repository scope and the scan of the
 * browser storage this application manages find no trace of the project;
 * every remainder is named in `remainingCopies`.
 * @param {string} id
 * @param {{ untouched?: boolean }} [options] see deleteRepositoryProject
 */
export async function deleteProject(id, options) {
  const owner = assertSingleWriterOwnership();
  if (!owner.ok) return owner;
  if (!getProject(id)) return { ok: false, reason: 'project-not-found' };
  const deleted = await deleteRepositoryProject(id, options);
  if (!deleted.ok) return deleted;
  // The emergency journal of the deleted document goes with it. The
  // lifecycle listens (portfolio-working-boot.js); the event is synchronous,
  // so the trace scan below already sees the result.
  try {
    globalThis.dispatchEvent?.(
      new CustomEvent(PORTFOLIO_PROJECT_DELETED_EVENT, { detail: { id } }),
    );
  } catch (error) {
    console.warn('[portfolio] journal discard after delete failed:', error);
  }
  const remainingCopies = Array.isArray(deleted.remainingCopies)
    ? deleted.remainingCopies.slice()
    : [];
  // Complete removal: `complete` only when a scan of every store of the
  // repository scope finds neither the id nor (outside the live state of
  // other projects) the name or a tag of the project.
  const terms = deleted.traceTerms || { id };
  const scan = await scanRepositoryProjectTraces(terms);
  if (!scan.ok) remainingCopies.push(PORTFOLIO_REMAINING_TRACE_SCAN_UNAVAILABLE);
  else if (!scan.clean) remainingCopies.push(PORTFOLIO_REMAINING_REPOSITORY_TRACES);
  // ... and when no browser storage cell this application manages still
  // holds the project (backups and the emergency journal).
  let local;
  try {
    const registry = await import('./storage-registry.js');
    local = registry.scanKnownStorageForProjectTraces({
      ...terms,
      exclude: scan.ok ? scan.sharedValues : [],
      mask: scan.ok ? scan.maskValues : [],
      maskDocuments: scan.ok ? scan.maskDocuments || [] : [],
    });
  } catch (error) {
    local = { ok: false, reason: 'local-storage-scan-failed', error };
  }
  if (!local.ok) remainingCopies.push(LOCAL_STORAGE_SCAN_UNAVAILABLE);
  else if (!local.clean) remainingCopies.push(LOCAL_STORAGE_TRACES);
  return {
    ok: true,
    complete: remainingCopies.length === 0,
    wasActive: deleted.wasActive === true,
    remainingCopies,
    traceScan: scan.ok
      ? {
          clean: scan.clean,
          traces: scan.traces,
          shared: scan.shared,
          // Telemetry of the leak scan (cost measured).
          ...(Number.isFinite(scan.durationMs) ? { durationMs: scan.durationMs } : {}),
          ...(Number.isFinite(scan.records) ? { records: scan.records } : {}),
        }
      : { clean: false, reason: scan.reason },
    localStorageScan: local.ok
      ? { clean: local.clean, traces: local.traces.map(({ key, kinds }) => ({ key, kinds })) }
      : { clean: false, reason: local.reason },
  };
}

// ── Active project ──────────────────────────────────────────────────────────

export function getActiveProjectId() {
  return repositoryActiveProjectId();
}

/** Open a project (or the overview with null): a head switch of the working document. */
export function setActiveProjectId(id) {
  return switchActiveProject(id || null);
}

// ── Project documents ───────────────────────────────────────────────────────

/** Confirmed cells of the active project's working document (`{ ok, snapshot, raw, projectId }`). */
export function captureSnapshotForSwap() {
  return captureWorkingWindow();
}

/** Name the stored document carries, cut to the length the registry accepts; '' without one. */
function snapshotProjectName(snapshot) {
  try {
    return documentProjectName(JSON.parse(snapshot?.[AUTOSAVE_KEY] || 'null')).slice(0, 500);
  } catch {
    return '';
  }
}

/** Portfolio metadata of a project from its confirmed document (the AD for
 * the active project). `autosaveBlob` replaces the autosave cell for the
 * computation only; the document itself is committed by the AD. */
async function syncProjectMetaInRepository(id, { autosaveBlob = null } = {}) {
  // While the working document is locked (a runtime that may mix two
  // projects), no metadata is derived from it or from the pointer's
  // document; the registry row keeps its last confirmed state (verified,
  // nothing written). The repository refuses every commit under the restart
  // lock as well (default deny); this is the earlier, explicit refusal.
  const lockReason = repositoryWorkingLockReason();
  if (lockReason)
    return {
      ok: false,
      reason: PORTFOLIO_WORKING_DOCUMENT_LOCKED,
      lockReason,
      preservation: 'verified',
      dataPreserved: true,
    };
  const read = readRepositoryProjectSnapshot(id);
  if (!read.ok) return read;
  const snapshot = { ...read.snapshot };
  if (autosaveBlob) snapshot[AUTOSAVE_KEY] = JSON.stringify(autosaveBlob);
  const derived = projectMetaFor(snapshot);
  if (!derived.ok) return derived;
  const name = snapshotProjectName(snapshot);
  const updated = await updateProjectInRepository(
    id,
    { ...(derived.meta || {}), ...(name ? { name } : {}) },
    { skipUnchanged: true },
  );
  return updated
    ? { ok: true, meta: derived.meta }
    : { ok: false, reason: 'project-meta-write-failed' };
}

/**
 * Update the portfolio metadata fields (threat progress, EU AI Act status,
 * GDPR status) of the active project from its confirmed working document.
 * The document itself is already stored by the working document.
 *
 * @param {string} id  id of the active project
 * @returns {Promise<{ ok: boolean, meta?: object, reason?: string }> | { ok: false, reason: 'no-id' }}
 */
export function persistSnapshotAndSyncMeta(id) {
  if (!id) return { ok: false, reason: 'no-id' };
  return syncProjectMetaInRepository(id);
}

/**
 * Persist a fully built snapshot map for `id` and sync its metadata. The
 * caller supplies the exact map to write (e.g. the bulk-import upsert, which
 * writes the target project's own document, never the active project's).
 * For the active project the AD commits the difference; otherwise document
 * and registry row commit together. `options.syncMeta: false` keeps the
 * registry row; `options.projectPatch` adds metadata fields.
 * @param {string} id
 * @param {Record<string,string>} snap  full snapshot map to persist verbatim
 * @returns {Promise<{ ok: boolean, meta?: object, reason?: string }>}
 */
export async function persistSnapshotObjectAndSyncMeta(id, snap, options = {}) {
  if (!id) return { ok: false, reason: 'no-id' };
  const checked = strictSnapshotObject(snap);
  if (!checked.ok) return checked;
  const syncMeta = options.syncMeta !== false;
  const derived = syncMeta ? projectMetaFor(checked.snapshot) : { ok: true, meta: null };
  if (!derived.ok) return { ...derived, preservation: 'verified' };
  const projectPatch =
    options.projectPatch &&
    typeof options.projectPatch === 'object' &&
    !Array.isArray(options.projectPatch)
      ? options.projectPatch
      : {};
  const committed = await persistRepositoryProjectDocument(id, checked.snapshot, {
    projectsUpdater: syncMeta
      ? (projects) =>
          projects.map((project) =>
            project.id === id
              ? { ...project, ...(derived.meta || {}), ...projectPatch, id, updatedAt: nowIso() }
              : project,
          )
      : null,
  });
  if (!committed.ok) return committed;
  // The document is stored; derived metadata may lag behind (two commits for
  // the active project because the working store offers no batch hook).
  return committed.metaCommitted === false
    ? {
        ok: true,
        meta: derived.meta,
        complete: false,
        reason: committed.reason,
        documentCommitted: true,
        metaCommitted: false,
      }
    : { ok: true, meta: derived.meta, documentCommitted: true, metaCommitted: true };
}

/**
 * Sync the active project's metadata from an already built autosave blob.
 * The autosave already lives in the active project's document (AD); only the
 * portfolio metadata follows it.
 *
 * @param {string} id id of the active project
 * @param {object} autosaveBlob complete autosave blob
 * @returns {Promise<{ ok: boolean, meta?: object, reason?: string }> | { ok: false, reason: 'no-id' }}
 */
export function persistSnapshotBlobAndSyncMeta(id, autosaveBlob) {
  if (!id) return { ok: false, reason: 'no-id' };
  if (!autosaveBlob || typeof autosaveBlob !== 'object')
    return Promise.resolve({ ok: false, reason: 'invalid-autosave-blob' });
  return syncProjectMetaInRepository(id, { autosaveBlob });
}

/**
 * The stored document of a project. `{}` when the project has no document
 * yet (a new, empty project) or the document cannot be read.
 * @param {string} id
 */
export function loadSnapshotFor(id) {
  if (!id) return {};
  const read = readRepositoryProjectSnapshot(id);
  return read.ok ? read.snapshot : {};
}

/**
 * Strict document read for mutation paths. A missing document is the valid
 * empty state of a new assessment; an unreadable document is a failure and
 * must never be overwritten as though it were empty.
 *
 * @param {string} id
 * @returns {{ok: true, present: boolean, snapshot: Record<string, string>, raw: string|null} | {ok: false, reason: string}}
 */
export function readSnapshotForMutation(id) {
  if (!id) return { ok: false, reason: 'no-id' };
  return readRepositoryProjectSnapshot(id);
}
