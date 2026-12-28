/**
 * @file src/portfolio/portfolio-repository-store.js
 * @module portfolio/portfolio-repository-store
 *
 * Portfolio on the assessment repository (the only portfolio storage).
 *
 * Two parts:
 * 1. A synchronous mirror of the reserved documents (`__registry__`,
 *    `__systems__`, `__control-library__`) and of the project heads. It is
 *    filled once from the repository and afterwards advanced ONLY from
 *    confirmed commits: a refused or failed commit never changes it.
 *    Synchronous readers (project list, active pointer, AI inventory,
 *    control-library overlay) read the mirror.
 * 2. The working document of the active project, owned by the persistence
 *    layer (core/persistence/portfolio-working-store.js; this module only
 *    uses its facade). Opening another project is a head switch (switch the
 *    working document, hydrate the AD, then commit the pointer). Rollback
 *    means the head stays: stored heads never change during a switch.
 *
 * All portfolio commits run in one FIFO queue; several documents and
 * reserved cells commit together through `repository.commitBatch` (one
 * transaction, CAS per document). Mutations of the mirror cells by the
 * synchronous stores (systems, control library) run as buffered portfolio
 * transactions: the store's own code reads and writes cells through the
 * transaction and the buffer commits once at the end.
 *
 * No Web Storage access in this module. The writer binding and lifecycle
 * interfaces are consumed only through the injected repository and
 * assessment store.
 */

import { KEY_ACTIVE_PROJECT, KEY_PROJECTS, KEY_SYSTEM_LINKS } from './constants.js';
import {
  PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID,
  PORTFOLIO_REGISTRY_DOCUMENT_ID,
  PORTFOLIO_RESERVED_DOCUMENT_IDS,
  PORTFOLIO_SYSTEMS_DOCUMENT_ID,
  portfolioDocumentForCell,
  registryActiveProjectId,
  registryProjects,
  validPortfolioProjectId,
  validatePortfolioRegistryDocument,
} from './portfolio-repository-documents.js';
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../contracts.js';
import { registerRepositoryActivePortfolioPointer } from '../core/portfolio-storage-scope.js';
import {
  PROJECT_BACKUP_STATUS_KEY,
  registerRepositoryBackupStatusCell,
} from '../core/project-backup-status.js';
import {
  PROJECT_BACKUP_METADATA_KEYS,
  portfolioProjectBackupScopeKey,
} from '../core/storage-key-policy.js';

export const PORTFOLIO_NO_ACTIVE_PROJECT = 'portfolio-no-active-project';
export const PORTFOLIO_REPOSITORY_UNAVAILABLE = 'portfolio-repository-unavailable';
/** Remaining trace named in a delete result: the external marker still names the manifest before the rewrite. */
export const PORTFOLIO_REMAINING_MIGRATION_MARKER = 'migration-marker';
/** The manifest rewrite waits for a pending marker synchronisation (chain rule). */
export const PORTFOLIO_MARKER_SYNC_PENDING = 'marker-sync-pending';
/** Remaining trace: the leak scan found the project in the repository scope. */
export const PORTFOLIO_REMAINING_REPOSITORY_TRACES = 'repository-traces';
/** The leak scan could not run: completeness is not established. */
export const PORTFOLIO_REMAINING_TRACE_SCAN_UNAVAILABLE = 'trace-scan-unavailable';
/**
 * Upper bound of the synchronous mirror (UTF-16 estimate of all cells held in
 * memory). Install and resync stop at the bound and fail closed
 * (`portfolio-mirror-limit-exceeded`); a document commit that would cross it
 * is refused before anything is written. 256 MiB is about five documents at
 * the document bound.
 */
export const PORTFOLIO_MIRROR_MAX_BYTES = 256 * 1024 * 1024;
export const PORTFOLIO_MIRROR_LIMIT_EXCEEDED = 'portfolio-mirror-limit-exceeded';
/** Meta records a verified reset may leave in the scope (logical erase). */
export const PORTFOLIO_PURGE_ALLOWED_META = ['writer', 'format', 'migration', 'erased'];

/**
 * Cells the AD always answers after a switch, present or missing. Every
 * other cell of the target document is loaded as well; with the working store
 * option `complete: true` any further key reads as missing.
 */
export const PORTFOLIO_WORKING_BASE_KEYS = [
  AUTOSAVE_KEY,
  'riskfant.gdpr.v1',
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  'riskfant_mapping.profiles.aiact.v1',
];

let installed = null;
let authority = false;
let queue = null;
let currentTransaction = null;
let operationCounter = 0;
let lastResync = null;
const reserved = new Map();
const heads = new Map();
const listeners = new Set();

function isThenable(value) {
  return Boolean(value && typeof value.then === 'function');
}

function operationId(prefix = 'portfolio') {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function')
      return `${prefix}-${globalThis.crypto.randomUUID()}`;
  } catch {
    // Fall through to the local counter.
  }
  operationCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${operationCounter.toString(36)}`;
}

function failure(reason, details = {}) {
  return { ok: false, reason, dataPreserved: true, ...details };
}

function emit(event) {
  for (const listener of [...listeners]) {
    try {
      listener(Object.freeze({ ...event }));
    } catch (error) {
      console.warn('[portfolio/repository] commit listener failed:', error);
    }
  }
}

/** Committed-change notifications (working document and portfolio batches). */
export function onPortfolioRepositoryCommitted(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isPortfolioRepositoryInstalled() {
  return installed !== null;
}

function setRepositoryAuthority() {
  authority = true;
  // Pointer readers of the core (export file names, backup scope) answer
  // from the repository only, "unavailable" while nothing is installed.
  if (!installed) {
    registerRepositoryActivePortfolioPointer(null);
    registerRepositoryBackupStatusCell(null);
  }
}

/** Registry route of the project-backup status cell (see its module). */
function backupStatusRegistryRoute() {
  return {
    read: () => readPortfolioCell(PROJECT_BACKUP_STATUS_KEY),
    write: (raw) =>
      transactPortfolioCells((tx) => {
        tx.write(PROJECT_BACKUP_STATUS_KEY, raw);
        return { ok: true };
      }),
  };
}

/**
 * The portfolio boot declares the repository as authority BEFORE it tries to
 * install: until the install succeeds, the core pointer readers answer
 * "unavailable".
 */
export function declarePortfolioRepositoryAuthority() {
  setRepositoryAuthority();
}

let writerLost = null;

/**
 * The writer binding lost the lease: portfolio commits are
 * refused from now on (`portfolio-writer-lost`), listeners and the page are
 * told (`rkf:portfolio-writer-lost`). The writer binding maps this to its
 * persistence error class and lifecycle at the merge.
 */
export function reportPortfolioWriterLost(details = {}) {
  if (writerLost) return;
  writerLost = Object.freeze({ reason: String(details.reason || 'writer-lost') });
  emit({ kind: 'writer-lost', ids: [], reason: writerLost.reason });
  try {
    globalThis.dispatchEvent?.(
      new CustomEvent('rkf:portfolio-writer-lost', { detail: { reason: writerLost.reason } }),
    );
  } catch {
    // No event target outside a page (tests).
  }
}

/**
 * Lock of the working document: after a failed navigation
 * whose in-process rehydrate touched the runtime, the runtime may hold a mix
 * of two projects. Until the selection is released (or the runtime restored)
 * every commit of the working document is refused (`working-document-locked`,
 * verified, nothing written), whichever document is selected. A lock with
 * `untilRestart` (neither pointer nor selection could be moved away) never
 * lifts in this process.
 */
export const PORTFOLIO_WORKING_DOCUMENT_LOCKED = 'working-document-locked';
let workingLock = null;

export function lockRepositoryWorkingDocument(reason = 'runtime-uncertain', options = {}) {
  if (workingLock?.untilRestart) return workingLock;
  workingLock = Object.freeze({
    reason: String(reason),
    untilRestart: options.untilRestart === true,
  });
  return workingLock;
}

/** Reason of the current working-document lock, or null. */
export function repositoryWorkingLockReason() {
  return workingLock ? workingLock.reason : null;
}

/**
 * True while the restart lock holds: a doubly
 * failed project switch left a possibly mixed runtime that neither the
 * pointer nor the selection could be moved away from. Nothing in this
 * process lifts it; only a restart does.
 */
export function repositoryWorkingLockedUntilRestart() {
  return workingLock?.untilRestart === true;
}

/**
 * Reason of every portfolio write refused under the restart lock:
 * registry rows, project documents and the reset are refused like
 * the working document, verified, nothing written.
 */
export const PORTFOLIO_RESTART_REQUIRED = 'restart-required';

/** Refusal while the restart lock holds (default deny), else null. */
function restartLockRefusal() {
  if (!workingLock?.untilRestart) return null;
  return failure(PORTFOLIO_RESTART_REQUIRED, {
    lockReason: workingLock.reason,
    preservation: 'verified',
  });
}

/**
 * Lift a lock that does not wait for a restart; true when no lock remains.
 * With `reason`, only a lock set for that reason is lifted (a later, other
 * lock stays).
 */
export function unlockRepositoryWorkingDocument({ reason } = {}) {
  if (workingLock?.untilRestart) return false;
  if (workingLock && reason !== undefined && workingLock.reason !== String(reason)) return false;
  workingLock = null;
  return true;
}

/** Document the working store has selected (null: none, e.g. the overview). */
export function repositoryWorkingDocumentSelection() {
  return installed ? (installed.working.selectedDocument() ?? null) : null;
}

export function isPortfolioRepositoryUnavailable() {
  return !installed;
}

/**
 * Route of every portfolio operation: always the repository. Without an
 * installed store every operation fails with
 * `portfolio-repository-unavailable`.
 */
export function portfolioRepositoryRoute() {
  return true;
}

/** FIFO for every portfolio commit; a throwing job settles as a failure. */
function enqueue(job) {
  const run = async () => {
    if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
    try {
      return await job();
    } catch (error) {
      return failure('portfolio-operation-threw', { error, dataPreserved: false });
    }
  };
  const next = queue ? queue.then(run, run) : run();
  const tracked = next.finally(() => {
    if (queue === tracked) queue = null;
  });
  queue = tracked;
  return tracked;
}

/** Resolves once no portfolio commit is pending. */
export function whenPortfolioIdle() {
  return queue ? queue.then(() => whenPortfolioIdle()) : Promise.resolve();
}

// ── Mirror ───────────────────────────────────────────────────────────────────

function reservedSnapshot(id) {
  return reserved.get(id)?.snapshot || {};
}

function reservedRevision(id) {
  return reserved.get(id)?.revision || 0;
}

function mirrorLimit() {
  return installed?.mirrorLimitBytes ?? PORTFOLIO_MIRROR_MAX_BYTES;
}

function snapshotBytes(snapshot) {
  let bytes = 0;
  for (const [key, value] of Object.entries(snapshot || {}))
    bytes += key.length + (typeof value === 'string' ? value.length : 0);
  return bytes * 2;
}

/**
 * Read the reserved documents and the project heads. `previous` (resync):
 * a head whose listed revision equals a readable mirror head is reused
 * without reading its document again, so a resync after a conflict reads
 * only what changed (no full reload per conflict). The mirror is
 * bounded by PORTFOLIO_MIRROR_MAX_BYTES; crossing it fails closed.
 */
async function loadReserved(repository, { previous = null, limitBytes = mirrorLimit() } = {}) {
  const next = new Map();
  let bytes = 0;
  const account = (snapshot) => {
    bytes += snapshotBytes(snapshot);
    return bytes <= limitBytes;
  };
  const limit = () => failure(PORTFOLIO_MIRROR_LIMIT_EXCEEDED, { limitBytes, atLeastBytes: bytes });
  for (const id of PORTFOLIO_RESERVED_DOCUMENT_IDS) {
    const loaded = await repository.load(id);
    if (loaded?.ok) {
      next.set(id, { revision: loaded.revision, snapshot: Object.freeze({ ...loaded.snapshot }) });
      if (!account(loaded.snapshot)) return limit();
    } else if (loaded?.reason === 'missing') {
      next.set(id, { revision: 0, snapshot: Object.freeze({}) });
    } else {
      return failure(loaded?.reason || 'reserved-load-failed', { id, phase: loaded?.phase });
    }
  }
  const listed = await repository.list();
  if (!listed?.ok) return failure(listed?.reason || 'heads-list-failed');
  // Confirmed project documents: synchronous readers (overview, inventory,
  // exports) read them from the mirror. Ids that are no valid project id
  // (e.g. reserved `__name__` documents) are not projects.
  const nextHeads = new Map();
  let reused = 0;
  let read = 0;
  for (const entry of listed.assessments) {
    if (!validPortfolioProjectId(entry.id)) continue;
    if (entry.corrupt) {
      // The head itself cannot be read: no revision exists to compare with.
      nextHeads.set(entry.id, {
        corrupt: true,
        headCorrupt: true,
        revision: null,
        snapshot: null,
        reason: 'head-corrupt',
      });
      continue;
    }
    const known = previous?.get(entry.id);
    if (
      known?.snapshot &&
      !known.corrupt &&
      !known.unreadable &&
      Number.isSafeInteger(entry.revision) &&
      known.revision === entry.revision &&
      typeof known.digest === 'string' &&
      known.digest === entry.digest
    ) {
      nextHeads.set(entry.id, known);
      reused += 1;
      if (!account(known.snapshot)) return limit();
      continue;
    }
    const document = await repository.load(entry.id);
    read += 1;
    if (document?.ok) {
      nextHeads.set(entry.id, headFromDocument(document));
      if (!account(document.snapshot)) return limit();
    } else if (document?.reason !== 'missing') {
      // A valid head keeps its listed revision (delete CAS). Only a
      // content check failure is `corrupt`; anything else (timeout, abort,
      // blocked) is transient and re-read on demand, never shown as corrupt.
      const corrupt = document?.reason === 'corrupt';
      nextHeads.set(entry.id, {
        ...(corrupt ? { corrupt: true } : { unreadable: true }),
        revision: Number.isSafeInteger(entry.revision) ? entry.revision : null,
        snapshot: null,
        reason: document?.reason || 'load-failed',
      });
    }
  }
  return { ok: true, reserved: next, heads: nextHeads, bytes, reused, read };
}

function headFromDocument(document) {
  return {
    revision: document.revision,
    ...(typeof document.digest === 'string' ? { digest: document.digest } : {}),
    snapshot: Object.freeze({ ...document.snapshot }),
  };
}

function mirrorBytes() {
  let bytes = 0;
  for (const value of reserved.values()) bytes += snapshotBytes(value.snapshot);
  for (const value of heads.values()) bytes += snapshotBytes(value.snapshot);
  return bytes;
}

function adoptMirror(loaded) {
  reserved.clear();
  for (const [id, value] of loaded.reserved) reserved.set(id, value);
  heads.clear();
  for (const [id, value] of loaded.heads) heads.set(id, value);
}

/**
 * Confirmed document of one project, synchronously: the AD for the active
 * project, the mirror otherwise. `{ ok, present, snapshot }`; a document that
 * cannot be read is a failure, never an empty project.
 */
export function readRepositoryProjectSnapshot(id) {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  if (!validPortfolioProjectId(id)) return failure('no-id');
  if (id === installed.working.selectedDocument()) {
    // Between selecting a document and its confirmed hydration the AD holds
    // nothing yet: never report that window as an empty project.
    if (!workingReady()) return failure('working-document-not-ready', { projectId: id });
    const snapshot = installed.working.confirmedCells();
    return { ok: true, present: true, snapshot, raw: JSON.stringify(snapshot), active: true };
  }
  const head = heads.get(id);
  if (!head) return { ok: true, present: false, raw: null, snapshot: {} };
  if (head.unreadable)
    return failure('snapshot-read-failed', { cause: head.reason, retryable: true });
  if (head.corrupt || !head.snapshot) return failure('snapshot-corrupt', { cause: head.reason });
  const snapshot = { ...head.snapshot };
  return {
    ok: true,
    present: true,
    snapshot,
    raw: JSON.stringify(snapshot),
    revision: head.revision,
  };
}

/** The AD holds the confirmed cells of the selected document. */
function workingReady() {
  return typeof installed?.working.documentReady === 'function'
    ? installed.working.documentReady() === true
    : true;
}

/** Re-read the mirror from the repository (after a conflict or unknown outcome). */
async function resyncMirror() {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  const loaded = await loadReserved(installed.repository, { previous: heads });
  if (!loaded.ok) return loaded;
  adoptMirror(loaded);
  lastResync = { read: loaded.read, reused: loaded.reused };
  return { ok: true, read: loaded.read, reused: loaded.reused };
}

/** Synchronous read of one portfolio cell from the mirror (raw or null). */
export function readPortfolioCell(key) {
  const id = portfolioDocumentForCell(key);
  if (!id) return null;
  if (currentTransaction?.buffer.has(key)) return currentTransaction.buffer.get(key);
  const snapshot = reservedSnapshot(id);
  return Object.hasOwn(snapshot, key) ? snapshot[key] : null;
}

/** Like readPortfolioCell, but distinguishes an unknown cell from a missing one. */
export function capturePortfolioCell(key) {
  if (!installed) return { ok: false, reason: PORTFOLIO_REPOSITORY_UNAVAILABLE };
  if (!portfolioDocumentForCell(key)) return { ok: false, reason: 'portfolio-cell-unknown' };
  return { ok: true, raw: readPortfolioCell(key) };
}

export function repositoryProjects() {
  return registryProjects(reservedSnapshot(PORTFOLIO_REGISTRY_DOCUMENT_ID)).map((project) => ({
    ...project,
  }));
}

/** Strict project list with the raw registry cell (mutation preflights). */
export function repositoryProjectsStrict() {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  const raw = readPortfolioCell(KEY_PROJECTS);
  return { ok: true, raw, projects: repositoryProjects() };
}

/**
 * Pointer the boot holds on the overview for this session only:
 * the stored pointer names a project whose document could not be
 * loaded for a transient reason (not `corrupt`). The stored pointer is not
 * rewritten, so a passing read error never changes the persisted state; the
 * next start tries the project again. This session reads the overview until
 * a commit sets the pointer (open, return to the overview, delete).
 */
let bootPointerHeld = null;

export function repositoryActiveProjectId() {
  if (currentTransaction?.buffer.has(KEY_ACTIVE_PROJECT))
    return currentTransaction.buffer.get(KEY_ACTIVE_PROJECT) || null;
  const persisted = persistedActiveProjectId();
  return bootPointerHeld !== null && persisted === bootPointerHeld ? null : persisted;
}

/** Pointer as the registry document stores it (without the boot hold). */
function persistedActiveProjectId() {
  return registryActiveProjectId(reservedSnapshot(PORTFOLIO_REGISTRY_DOCUMENT_ID));
}

/**
 * Confirmed cells of the active project's working document. `{}` on the
 * overview.
 */
export function captureWorkingWindow() {
  if (!installed) return { ok: false, reason: PORTFOLIO_REPOSITORY_UNAVAILABLE };
  if (!workingReady()) return { ok: false, reason: 'working-document-not-ready' };
  const snapshot = installed.working.confirmedCells();
  return {
    ok: true,
    snapshot,
    raw: JSON.stringify(snapshot),
    projectId: installed.working.selectedDocument(),
  };
}

/**
 * Functions a boot must wire on `authorityMarker` (state: marker state for
 * the manifest rewrite, sync: marker follows a rewritten manifest, identity:
 * the identity the marker names now, reset liveness).
 */
export const PORTFOLIO_AUTHORITY_MARKER_CONTRACT = ['state', 'sync', 'identity'];

/**
 * Revision of every document in the mirror (reserved documents and every
 * project head, registered or not), sorted by id: the source state a full
 * backup is checked against before and after hashing.
 */
export function repositoryDocumentRevisions() {
  const revisions = PORTFOLIO_RESERVED_DOCUMENT_IDS.map((id) => [id, reservedRevision(id)]);
  for (const [id, head] of heads) revisions.push([id, head.revision ?? null]);
  return revisions.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
}

export function describePortfolioRepository() {
  return Object.freeze({
    installed: Boolean(installed),
    authority,
    activeProjectId: repositoryActiveProjectId(),
    projects: repositoryProjects().length,
    heads: heads.size,
    // UTF-16 estimate of the mirror held in memory
    // and its bound (fail closed above it).
    mirrorBytes: mirrorBytes(),
    mirrorLimitBytes: mirrorLimit(),
    lastResync,
    writerLost,
    workingLock,
    // Wiring of the external marker (contract of every boot variant):
    // the manifest rewrite needs `state` and `sync`, the reset liveness
    // `identity`.
    authorityMarker: Object.freeze(
      Object.fromEntries(
        PORTFOLIO_AUTHORITY_MARKER_CONTRACT.map((name) => [
          name,
          typeof installed?.authorityMarker?.[name] === 'function',
        ]),
      ),
    ),
    reserved: Object.fromEntries(
      PORTFOLIO_RESERVED_DOCUMENT_IDS.map((id) => [id, reservedRevision(id)]),
    ),
  });
}

// ── Commits ──────────────────────────────────────────────────────────────────

function applyCells(snapshot, cells) {
  const next = { ...snapshot };
  for (const { key, value } of cells) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}

/**
 * Commit reserved cells and project documents as one batch (inside the
 * queue). `documents`: `{ id, snapshot, metadata }` or `{ id, delete: true }`.
 * The active project's document is never written here (the AD owns it).
 */
async function commitInternal({
  cells = [],
  documents = [],
  operationId: requested,
  scrub = false,
  contentChanged = documents.length > 0 || cells.some((cell) => cell.key !== KEY_ACTIVE_PROJECT),
} = {}) {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  if (writerLost) return failure('portfolio-writer-lost', { cause: writerLost.reason });
  // Restart lock (default deny): while the runtime may mix
  // two projects, no commit of any kind lands (registry rows and metadata
  // derived from that runtime included); only a restart lifts it. Nothing
  // needs an exception: the lock is entered after the last pointer attempt.
  const locked = restartLockRefusal();
  if (locked) return locked;
  const owner = installed.assertOwnership();
  if (owner?.ok === false) return failure(owner.reason || 'single-writer-ownership-lost');
  const grouped = new Map();
  for (const cell of cells) {
    const id = portfolioDocumentForCell(cell?.key);
    if (!id || (cell.value !== null && typeof cell.value !== 'string'))
      return failure('portfolio-cell-invalid', { key: cell?.key });
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push({ key: cell.key, value: cell.value });
  }
  const entries = [];
  const nextReserved = new Map();
  for (const [id, changes] of grouped) {
    const snapshot = applyCells(reservedSnapshot(id), changes);
    nextReserved.set(id, snapshot);
    entries.push({ id, expectedRevision: reservedRevision(id), snapshot, metadata: {} });
  }
  const active = installed.working.selectedDocument();
  for (const document of documents) {
    if (!validPortfolioProjectId(document?.id))
      return failure('portfolio-document-id-invalid', { id: document?.id });
    if (document.id === active)
      return failure('portfolio-active-document-owned-by-working-store', { id: document.id });
    const head = heads.get(document.id);
    if (head?.corrupt && !document.delete)
      return failure('portfolio-document-corrupt', { id: document.id });
    if (head?.unreadable && !document.delete)
      return failure('portfolio-document-unreadable', { id: document.id, cause: head.reason });
    const expectedRevision = head?.revision || 0;
    if (document.delete) {
      // A project without a stored document (never opened) has nothing to
      // purge; its registry row goes with the reserved cells.
      if (!head) continue;
      // Only a head that cannot be read has no revision; the user confirmed
      // the purge of exactly this document. A valid head with unreadable
      // content keeps the CAS on its listed revision.
      const headCorrupt = head.headCorrupt === true || !Number.isSafeInteger(head.revision);
      entries.push({
        id: document.id,
        expectedRevision: headCorrupt ? 1 : expectedRevision,
        delete: true,
        allowCorrupt: headCorrupt,
      });
      continue;
    }
    entries.push({
      id: document.id,
      expectedRevision,
      snapshot: document.snapshot,
      metadata: document.metadata || {},
    });
  }
  if (!entries.length) return { ok: true, results: [], skipped: true };
  // The mirror stays within its bound: a commit that would cross it is
  // refused before anything is written (verified, nothing changed).
  let growth = 0;
  for (const entry of entries) {
    const before = PORTFOLIO_RESERVED_DOCUMENT_IDS.includes(entry.id)
      ? reservedSnapshot(entry.id)
      : heads.get(entry.id)?.snapshot;
    growth += (entry.delete ? 0 : snapshotBytes(entry.snapshot)) - snapshotBytes(before);
  }
  if (growth > 0 && mirrorBytes() + growth > mirrorLimit())
    return failure(PORTFOLIO_MIRROR_LIMIT_EXCEEDED, { limitBytes: mirrorLimit() });
  const opId = requested || operationId('portfolio-batch');
  // Complete removal: a batch that removes the traces
  // of a deleted project compacts the reserved documents it writes (their
  // older revisions named the project) and drops the purged and compacted
  // documents from the published manifest. Only with a confirmed marker;
  // otherwise the history stays and the leak scan reports it (never a silent
  // "complete").
  // Chain rule: the manifest is rewritten only when no earlier
  // marker synchronisation is pending; that one is finished first. If it
  // cannot be finished, the batch runs without redaction (history and
  // manifest entry stay, the leak scan reports them, the marker is named).
  let redact = scrub === true && markerAllowsRewrite();
  let markerPending = false;
  if (redact) {
    const settled = await settleMarkerSyncInQueue();
    if (!settled.ok || settled.pending) {
      redact = false;
      markerPending = true;
    }
  }
  const commitWith = (withRedaction) =>
    installed.repository.commitBatch(entries, {
      operationId: opId,
      ...(withRedaction ? { compact: [...nextReserved.keys()] } : {}),
      redactMigration: withRedaction,
    });
  let result = await commitWith(redact);
  if (!result?.ok && redact && result?.reason === PORTFOLIO_MARKER_SYNC_PENDING) {
    // Refused verified before anything was written: same batch, no rewrite.
    redact = false;
    markerPending = true;
    result = await commitWith(false);
  }
  if (!result?.ok && result?.preservation !== 'verified' && result?.phase !== 'prepare') {
    // Unknown outcome: the batch receipt decides; never assume either way.
    const receipt = await installed.repository.loadBatch?.(opId);
    if (receipt?.ok && receipt.receipt) {
      // The receipt carries no manifest summary: the marker step below
      // reads the manifest status instead.
      result = { ok: true, operationId: opId, results: receipt.receipt.results, reconciled: true };
    } else {
      const resynced = await resyncMirror();
      return failure(result?.reason || 'portfolio-commit-failed', {
        cause: result?.reason,
        phase: result?.phase,
        dataPreserved: false,
        outcome: receipt?.ok ? 'not-landed-or-unknown' : 'unknown',
        mirrorResynced: resynced.ok,
      });
    }
  }
  if (!result?.ok) {
    if (result?.reason === 'conflict' || result?.reason === 'corrupt') await resyncMirror();
    return failure(result?.reason || 'portfolio-commit-failed', {
      id: result?.id,
      phase: result?.phase,
      error: result?.error || null,
    });
  }
  // A landed pointer ends the boot hold (the stored pointer is current).
  if (cells.some((cell) => cell.key === KEY_ACTIVE_PROJECT)) bootPointerHeld = null;
  for (const [id, snapshot] of nextReserved) {
    const saved = result.results.find((entry) => entry.id === id);
    reserved.set(id, {
      revision: saved?.revision ?? reservedRevision(id) + 1,
      snapshot: Object.freeze(snapshot),
    });
  }
  for (const saved of result.results) {
    if (PORTFOLIO_RESERVED_DOCUMENT_IDS.includes(saved.id)) continue;
    if (saved.deleted) {
      heads.delete(saved.id);
      continue;
    }
    const written = documents.find((document) => document.id === saved.id);
    heads.set(saved.id, {
      revision: saved.revision,
      ...(typeof saved.digest === 'string' ? { digest: saved.digest } : {}),
      snapshot: Object.freeze({ ...(written?.snapshot || {}) }),
    });
  }
  // Documents of a registry row without a stored head (never written) that
  // were "deleted" leave nothing behind either.
  for (const document of documents) if (document.delete) heads.delete(document.id);
  emit({
    kind: 'batch',
    ids: result.results.map((entry) => entry.id).filter(Boolean),
    operationId: opId,
    contentChanged,
  });
  // The external marker follows the rewritten manifest. The step reads
  // the manifest status, so it also runs after a batch reconciled from its
  // receipt (no `migration` summary there). A failure leaves the marker on
  // the previous identity (accepted by the startup check through
  // `markerSync`) and is reported, never hidden.
  let markerSynced;
  if (redact || result.migration) {
    const settled = await settleMarkerSyncInQueue();
    markerSynced = settled.ok === true && settled.pending !== true;
  } else if (markerPending) markerSynced = false;
  return {
    ok: true,
    operationId: opId,
    results: result.results,
    ...(result.reconciled ? { reconciled: true } : {}),
    ...(Array.isArray(result.retained) ? { retained: result.retained.slice() } : {}),
    ...(Array.isArray(result.compacted) ? { compacted: result.compacted.slice() } : {}),
    ...(markerSynced !== undefined ? { markerSynced } : {}),
  };
}

/**
 * Identity the external marker names right now (`authorityMarker.identity`,
 * storage-authority.js readOfflineStorageMarkerIdentity), or null when it
 * cannot be read, is not confirmed, or the binding is missing.
 */
function readMarkerIdentity() {
  let identity;
  try {
    identity = installed?.authorityMarker?.identity?.();
  } catch {
    return null;
  }
  if (
    !identity ||
    typeof identity.migrationId !== 'string' ||
    typeof identity.sourceDigest !== 'string' ||
    !['indexeddb', 'erased'].includes(identity.state)
  )
    return null;
  return {
    migrationId: identity.migrationId,
    sourceDigest: identity.sourceDigest,
    manifestDigest: identity.manifestDigest,
    count: identity.count,
  };
}

/** Two identities of readMarkerIdentity name the same marker state. */
function sameMarkerIdentity(left, right) {
  if (!left || !right) return false;
  return (
    left.migrationId === right.migrationId &&
    left.sourceDigest === right.sourceDigest &&
    left.manifestDigest === right.manifestDigest &&
    left.count === right.count
  );
}

/** Marker state allows a manifest rewrite: confirmed (`indexeddb`, `erased`). */
function markerAllowsRewrite() {
  const state = installed?.authorityMarker?.state?.();
  return state === 'indexeddb' || state === 'erased';
}

/** Rewrite the marker, then drop the manifest's pending `markerSync`. */
async function syncMarker(migration) {
  const marker = installed?.authorityMarker;
  if (typeof marker?.sync !== 'function') return { ok: false, reason: 'marker-binding-missing' };
  let synced;
  try {
    synced = await marker.sync(migration);
  } catch (error) {
    synced = { ok: false, reason: 'marker-sync-threw', error };
  }
  if (!synced?.ok) return synced || { ok: false, reason: 'marker-sync-failed' };
  if (typeof installed.repository.confirmMigrationMarker !== 'function') return { ok: true };
  const confirmed = await installed.repository.confirmMigrationMarker({ digest: migration.digest });
  return confirmed?.ok ? { ok: true } : confirmed || { ok: false, reason: 'marker-confirm-failed' };
}

/**
 * Finish a pending marker synchronisation from the manifest status (inside
 * the queue): the marker takes the identity of the current manifest, then
 * the manifest drops `markerSync`. `{ ok, pending }`; `pending: false` also
 * when nothing was pending.
 */
async function settleMarkerSyncInQueue() {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  if (typeof installed.repository.getMigrationStatus !== 'function')
    return { ok: true, pending: false };
  let status;
  try {
    status = await installed.repository.getMigrationStatus({ marker: readMarkerIdentity() });
  } catch (error) {
    status = { ok: false, reason: 'migration-status-threw', error };
  }
  if (!status?.ok) return { ok: false, pending: true, reason: status?.reason };
  if (!status.markerSync) return { ok: true, pending: false };
  const synced = await syncMarker({
    migrationId: status.migrationId,
    sourceDigest: status.sourceDigest,
    digest: status.digest,
    count: status.count,
    previous: status.markerSync,
  });
  return { ok: synced.ok === true, pending: synced.ok !== true, reason: synced.reason };
}

/**
 * Boot step: a marker sync interrupted by a crash or a failed write
 * (manifest still carries `markerSync`) is finished now. `{ ok, pending }`.
 */
export function settlePortfolioMarkerSync() {
  if (!installed) return Promise.resolve(failure(PORTFOLIO_REPOSITORY_UNAVAILABLE));
  return enqueue(() => settleMarkerSyncInQueue());
}

/** Names and tags of the projects the registry lists now (the survivors). */
function survivorMaskValues() {
  const values = new Set();
  for (const project of repositoryProjects()) {
    if (typeof project?.name === 'string' && project.name.trim()) values.add(project.name);
    for (const tag of Array.isArray(project?.tags) ? project.tags : [])
      if (typeof tag === 'string' && tag.trim()) values.add(tag);
  }
  return [...values];
}

/**
 * Leak scan over every store of this scope for the id, name and tags of a
 * deleted project (repository.scanScope). `{ ok, clean, traces, shared }`.
 */
export async function scanRepositoryProjectTraces({ id, name = '', tags = [] } = {}) {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  if (typeof installed.repository.scanScope !== 'function')
    return failure('trace-scan-unavailable');
  await whenPortfolioIdle();
  // Exact strings of the surviving registry rows share a name or tag; any
  // other reserved document holds no project's data. Only the project-list
  // cell of the registry is the surviving projects' data (row level): its
  // other cells are checked like `__systems__`.
  // Names and tags of the surviving projects that contain a term ('X (Kopie)'
  // for 'X') mask it wherever they occur: that occurrence is the survivor's
  // name, not a trace of the deleted project (the id is never masked).
  // The mask applies only to survivor data (the project list
  // of the registry and the surviving projects' documents); a survivor name
  // anywhere else stays a (possible) trace.
  const maskValues = survivorMaskValues();
  const maskDocuments = repositoryProjects()
    .map((project) => project?.id)
    .filter((projectId) => typeof projectId === 'string' && projectId && projectId !== id);
  const scanned = await installed.repository.scanScope({
    id,
    name,
    tags,
    mask: maskValues,
    maskDocuments,
    shareFrom: [PORTFOLIO_REGISTRY_DOCUMENT_ID],
    shareCells: { [PORTFOLIO_REGISTRY_DOCUMENT_ID]: [KEY_PROJECTS] },
  });
  return scanned?.ok
    ? {
        ok: true,
        clean: scanned.clean === true,
        traces: scanned.traces || [],
        shared: scanned.shared || [],
        // Exact name/tag values of surviving projects (browser storage scan).
        sharedValues: Array.isArray(scanned.sharedValues) ? scanned.sharedValues : [],
        // The same mask for the browser storage scan (symmetric rule), with
        // the surviving projects whose cells it may cover.
        maskValues,
        maskDocuments,
        ...(Number.isFinite(scanned.records) ? { records: scanned.records } : {}),
        ...(Number.isFinite(scanned.durationMs) ? { durationMs: scanned.durationMs } : {}),
      }
    : failure(scanned?.reason || 'trace-scan-failed');
}

/** Commit reserved cells and project documents (FIFO, one transaction). */
export function commitPortfolio(change = {}) {
  return enqueue(() => commitInternal(change));
}

export function inPortfolioTransaction() {
  return currentTransaction !== null;
}

/**
 * Buffered transaction for the synchronous portfolio stores. `fn(tx)` runs
 * synchronously inside the queue; reads see the mirror plus the buffer,
 * writes go to the buffer (`tx.write(key, raw | null)`), `tx.afterCommit(cb)`
 * defers notifications until the commit is confirmed. A result with
 * `ok: false` (or no write) commits nothing; a failed commit replaces the
 * result with the failure, the mirror stays unchanged.
 */
export function transactPortfolioCells(fn, { operationId: requested } = {}) {
  if (!installed) return Promise.resolve(failure(PORTFOLIO_REPOSITORY_UNAVAILABLE));
  return enqueue(async () => {
    const tx = {
      buffer: new Map(),
      callbacks: [],
      write(key, raw) {
        if (!portfolioDocumentForCell(key)) throw new TypeError(`Unknown portfolio cell ${key}.`);
        tx.buffer.set(key, raw == null ? null : String(raw));
      },
      afterCommit(callback) {
        if (typeof callback === 'function') tx.callbacks.push(callback);
      },
    };
    let result;
    currentTransaction = tx;
    try {
      result = fn(tx);
    } finally {
      currentTransaction = null;
    }
    if (isThenable(result)) {
      void Promise.resolve(result).catch(() => {});
      return failure('portfolio-transaction-async-callback');
    }
    if (result?.ok === false || tx.buffer.size === 0) return result;
    const committed = await commitInternal({
      cells: [...tx.buffer].map(([key, value]) => ({ key, value })),
      operationId: requested,
    });
    if (!committed.ok) {
      return {
        ok: false,
        reason:
          committed.reason === 'conflict' ? 'portfolio-storage-conflict' : 'storage-write-failed',
        cause: committed.reason,
        dataPreserved: committed.dataPreserved !== false,
        error: committed.error || null,
      };
    }
    for (const callback of tx.callbacks) {
      try {
        callback();
      } catch (error) {
        console.warn('[portfolio/repository] after-commit callback failed:', error);
      }
    }
    return result;
  });
}

/** The buffered transaction running right now (synchronous part), or null. */
export function currentPortfolioTransaction() {
  return currentTransaction;
}

// ── Project operations ───────────────────────────────────────────────────────

function registryCells(projects, activeId) {
  const cells = [{ key: KEY_PROJECTS, value: JSON.stringify(projects) }];
  if (activeId !== undefined) cells.push({ key: KEY_ACTIVE_PROJECT, value: activeId || null });
  return cells;
}

function checkRegistry(projects, activeId) {
  const snapshot = applyCells(
    reservedSnapshot(PORTFOLIO_REGISTRY_DOCUMENT_ID),
    registryCells(projects, activeId),
  );
  return validatePortfolioRegistryDocument(snapshot);
}

/** Read one project document: the AD for the active project, else the repository. */
export async function readRepositoryProjectDocument(id) {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  if (!validPortfolioProjectId(id)) return failure('no-id');
  if (id === installed.working.selectedDocument()) {
    await installed.working.store.whenIdle();
    if (!workingReady()) return failure('working-document-not-ready', { projectId: id });
    const snapshot = installed.working.confirmedCells();
    return { ok: true, present: true, snapshot, raw: JSON.stringify(snapshot), active: true };
  }
  const loaded = await installed.repository.load(id);
  if (loaded?.reason === 'missing') return { ok: true, present: false, raw: null, snapshot: {} };
  if (!loaded?.ok)
    return failure(loaded?.reason === 'corrupt' ? 'snapshot-corrupt' : 'snapshot-read-failed', {
      cause: loaded?.reason,
    });
  // A transient read error of the boot is healed by a later successful read
  // of the same stored revision (the mirror never moves past a commit).
  const known = heads.get(id);
  if (known?.unreadable && known.revision === loaded.revision)
    heads.set(id, headFromDocument(loaded));
  return {
    ok: true,
    present: true,
    snapshot: { ...loaded.snapshot },
    raw: JSON.stringify(loaded.snapshot),
    revision: loaded.revision,
  };
}

/** Create a project with its complete document; registry row last in the same batch. */
export function createRepositoryProject({ project, snapshot }) {
  return enqueue(async () => {
    const projects = repositoryProjects();
    if (!validPortfolioProjectId(project?.id)) return failure('project-creation-project-invalid');
    if (projects.some((entry) => entry.id === project.id) || heads.has(project.id))
      return failure('project-creation-duplicate-id', { projectId: project.id });
    const next = [...projects, project];
    const checked = checkRegistry(next);
    if (!checked.ok)
      return failure('project-creation-registry-invalid', { details: checked.reason });
    const committed = await commitInternal({
      cells: registryCells(next),
      documents: [{ id: project.id, snapshot, metadata: { name: project.name || '' } }],
    });
    if (!committed.ok) return committed;
    return {
      ok: true,
      project: { ...project },
      snapshotRaw: JSON.stringify(snapshot),
      exactReadbackVerified: true,
      registryCommittedLast: true,
    };
  });
}

/** Updater answer for "nothing to change" (no commit, no new revision). */
export const PORTFOLIO_PROJECTS_UNCHANGED = 'portfolio-projects-unchanged';

/**
 * Patch registry rows (metadata only).
 * `updater(projects) => projects | null | PORTFOLIO_PROJECTS_UNCHANGED`. `contentChanged: false`:
 * bookkeeping that leaves nothing new to back up.
 */
export function updateRepositoryProjects(updater, { contentChanged } = {}) {
  return enqueue(async () => {
    const next = updater(repositoryProjects());
    if (next === PORTFOLIO_PROJECTS_UNCHANGED) return { ok: true, skipped: true };
    if (!Array.isArray(next)) return failure('project-not-found');
    const checked = checkRegistry(next);
    if (!checked.ok) return failure('projects-registry-invalid', { details: checked.reason });
    return commitInternal({ cells: registryCells(next), contentChanged });
  });
}

/**
 * Keys the AD answers after a switch even when the target lacks them: the
 * base keys plus every key of any confirmed project document. With the
 * store option `complete` every other key reads as missing too.
 */
function knownWorkingKeys() {
  const keys = new Set(PORTFOLIO_WORKING_BASE_KEYS);
  for (const head of heads.values())
    for (const key of Object.keys(head.snapshot || {})) keys.add(key);
  if (installed) for (const key of Object.keys(installed.working.confirmedCells())) keys.add(key);
  return [...keys];
}

async function selectAndHydrate(id) {
  return installed.working.switchDocument(id ?? null, knownWorkingKeys());
}

/** Return the working document to `previous`; the overview if that fails. */
async function restoreSelection(previous) {
  const restored = await selectAndHydrate(previous);
  if (restored?.ok) return { ok: true, activeProjectId: previous };
  await selectAndHydrate(null);
  return { ok: false, needsOverview: true, reason: restored?.reason || 'rollback-load-failed' };
}

/**
 * The working document gives up its selection without moving the pointer:
 * after a failed navigation whose runtime could not be
 * restored, no autosave may write the half-loaded state into any document.
 */
export function releaseRepositoryWorkingDocument() {
  if (!installed) return Promise.resolve(failure(PORTFOLIO_REPOSITORY_UNAVAILABLE));
  return enqueue(async () => {
    const released = await selectAndHydrate(null);
    return released?.ok ? { ok: true } : failure(released?.reason || 'working-release-failed');
  });
}

/**
 * Delete one project completely: document purge and registry row in
 * one transaction; the pointer is cleared when it named the project.
 * `untouched`: nobody entered anything in it, so the history of the registry
 * holds nothing to remove and the published manifest stays as it is. The next
 * start then still recognizes its first publication when localStorage was
 * lost (portfolio-first-start.js), as in a crash in the first seconds.
 */
export function deleteRepositoryProject(id, { untouched = false } = {}) {
  return enqueue(async () => {
    if (!validPortfolioProjectId(id)) return failure('no-id');
    const { store } = installed.working;
    const active = installed.working.selectedDocument() === id;
    if (active) {
      await store.whenIdle();
      if (store.lifecycleProbe().pending) return failure('working-document-busy');
    }
    const projects = repositoryProjects();
    const next = projects.filter((project) => project.id !== id);
    // The stored pointer decides: a pointer the boot holds
    // on the overview still names the project in the registry and goes with
    // it.
    const activeId = persistedActiveProjectId();
    const nextActive = activeId === id ? null : undefined;
    const checked = checkRegistry(next, nextActive);
    if (!checked.ok) return failure('projects-registry-invalid', { details: checked.reason });
    if (active) {
      // The AD gives up the document first; the purge then runs as a batch.
      const released = await selectAndHydrate(null);
      if (!released?.ok) {
        await restoreSelection(id);
        return failure('working-document-release-failed');
      }
    }
    const project = projects.find((entry) => entry.id === id) || null;
    const cells = registryCells(next, nextActive);
    cells.push(...projectReferenceScrub(id));
    const committed = await commitInternal({
      cells,
      documents: [{ id, delete: true }],
      scrub: !untouched,
    });
    if (!committed.ok && active) {
      // Re-select the document only when it provably still exists: a verified
      // refusal, or a resynced mirror that still lists head and row. After an
      // unknown outcome the deleted document is never re-selected as empty
      // (a later autosave would recreate an orphaned head); the overview
      // stays and the resync or the batch receipt decides.
      const stillThere = heads.has(id) && repositoryProjects().some((project) => project.id === id);
      const verified = committed.dataPreserved !== false;
      if ((verified || committed.mirrorResynced === true) && stillThere) {
        const restored = await restoreSelection(id);
        return restored.ok ? committed : { ...committed, needsOverview: true };
      }
      return { ...committed, needsOverview: true };
    }
    if (!committed.ok) return committed;
    const remainingCopies = [];
    // The marker still names the identity of the manifest before the rewrite
    // (whole-source digests); the next boot finishes it (settlePortfolioMarkerSync).
    if (committed.markerSynced === false)
      remainingCopies.push(PORTFOLIO_REMAINING_MIGRATION_MARKER);
    return {
      ok: true,
      deleted: true,
      wasActive: active,
      remainingCopies,
      // Terms of the leak scan that decides `complete` (projects-store).
      traceTerms: {
        id,
        name: typeof project?.name === 'string' ? project.name : '',
        tags: Array.isArray(project?.tags)
          ? project.tags.filter((tag) => typeof tag === 'string')
          : [],
      },
    };
  });
}

/**
 * Cells of the other reserved documents that still name a deleted project:
 * its AI-inventory link and a backup status recorded for it. Written
 * in the delete batch; the documents are compacted with it.
 */
function projectReferenceScrub(id) {
  const cells = [];
  const linksRaw = readPortfolioCell(KEY_SYSTEM_LINKS);
  if (linksRaw != null) {
    let links = null;
    try {
      links = JSON.parse(linksRaw);
    } catch {
      links = null;
    }
    if (links && typeof links === 'object' && !Array.isArray(links) && Object.hasOwn(links, id)) {
      const next = { ...links };
      delete next[id];
      cells.push({ key: KEY_SYSTEM_LINKS, value: JSON.stringify(next) });
    }
  }
  for (const key of PROJECT_BACKUP_METADATA_KEYS) {
    const raw = readPortfolioCell(key);
    if (raw == null) continue;
    let status = null;
    try {
      status = JSON.parse(raw);
    } catch {
      status = null;
    }
    // The backup status describes the last export of one project; it goes
    // with that project (a later export records a new one). Same scope key
    // as the writer (project-file-ui.js).
    if (
      status &&
      typeof status === 'object' &&
      status.scopeKey === portfolioProjectBackupScopeKey(id)
    )
      cells.push({ key, value: null });
  }
  return cells;
}

/**
 * After a pointer commit with unknown outcome: align the AD with the pointer
 * the repository holds. Resynced mirror: select exactly the document the
 * pointer names (it is already selected when the switch landed). Mirror not
 * resynced: the overview (`needsOverview`), never a guess.
 */
async function reconcileSwitch(committed, { targetId, previous }) {
  if (committed.mirrorResynced !== true) {
    await selectAndHydrate(null);
    return { ...committed, rolledBack: false, needsOverview: true, outcome: 'unknown' };
  }
  const pointer = repositoryActiveProjectId();
  if (pointer === targetId && installed.working.selectedDocument() === targetId && workingReady()) {
    // The pointer (and the source metadata patch of the same batch) landed.
    return {
      ok: true,
      activeProjectId: targetId,
      previousProjectId: previous,
      reconciled: true,
    };
  }
  const aligned = await selectAndHydrate(pointer);
  if (aligned?.ok) {
    return {
      ...committed,
      activeProjectId: pointer,
      rolledBack: pointer === previous,
      needsOverview: pointer === null,
      reconciled: true,
    };
  }
  await selectAndHydrate(null);
  return { ...committed, rolledBack: false, needsOverview: true };
}

/**
 * Head switch: open `targetId` (or the overview with null). Steps: wait for
 * the AD, select and hydrate the target, then commit the pointer together
 * with the source metadata patch (`sourceProjects`, optional). Any failure
 * restores the previous selection; stored heads never changed.
 */
export function switchActiveProject(targetId, { projectsUpdater = null } = {}) {
  return enqueue(async () => {
    if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
    const { store } = installed.working;
    if (targetId != null && !repositoryProjects().some((project) => project.id === targetId))
      return failure('unknown-project');
    await store.whenIdle();
    const probe = store.lifecycleProbe();
    if (probe.state === 'stale') return failure('rehydrate-required');
    if (probe.pending) return failure('working-document-busy');
    const previous = installed.working.selectedDocument();
    const hydrated = await selectAndHydrate(targetId ?? null);
    if (!hydrated?.ok) {
      const rollback = await restoreSelection(previous);
      return failure('target-load-failed', {
        details: hydrated?.reason,
        rolledBack: rollback.ok,
        needsOverview: rollback.needsOverview === true,
      });
    }
    let projects = repositoryProjects();
    if (typeof projectsUpdater === 'function') {
      const updated = projectsUpdater(projects);
      if (Array.isArray(updated)) projects = updated;
    }
    const checked = checkRegistry(projects, targetId ?? null);
    if (!checked.ok) {
      const rollback = await restoreSelection(previous);
      return failure('projects-registry-invalid', {
        details: checked.reason,
        rolledBack: rollback.ok,
      });
    }
    const committed = await commitInternal({ cells: registryCells(projects, targetId ?? null) });
    if (!committed.ok) {
      if (committed.dataPreserved === false) {
        // Unknown outcome: the pointer may have landed. Never
        // restore the previous selection blindly; the AD follows exactly the
        // pointer the resynced mirror names, otherwise the overview.
        return reconcileSwitch(committed, { targetId: targetId ?? null, previous });
      }
      // Verified refusal: nothing changed, the previous selection returns.
      const rollback = await restoreSelection(previous);
      return {
        ...committed,
        rolledBack: rollback.ok,
        needsOverview: rollback.needsOverview === true,
      };
    }
    return { ok: true, activeProjectId: targetId ?? null, previousProjectId: previous };
  });
}

/**
 * Replace a project's document. For the active project the AD commits the
 * difference (the AD owns that document); otherwise the document and the
 * registry patch commit together.
 */
export function persistRepositoryProjectDocument(id, snapshot, { projectsUpdater = null } = {}) {
  return enqueue(async () => {
    if (!validPortfolioProjectId(id)) return failure('no-id');
    const { store } = installed.working;
    let projects = repositoryProjects();
    if (!projects.some((project) => project.id === id)) return failure('project-meta-missing');
    if (typeof projectsUpdater === 'function') {
      const updated = projectsUpdater(projects);
      if (Array.isArray(updated)) projects = updated;
    }
    const checked = checkRegistry(projects);
    if (!checked.ok) return failure('projects-registry-invalid', { details: checked.reason });
    if (installed.working.selectedDocument() === id) {
      await store.whenIdle();
      const current = installed.working.confirmedCells();
      const cells = [
        ...Object.entries(snapshot).map(([key, value]) => ({ key, value })),
        ...Object.keys(current)
          .filter((key) => !Object.hasOwn(snapshot, key))
          .map((key) => ({ key, value: null })),
      ].filter((cell) => current[cell.key] !== (cell.value ?? undefined));
      if (cells.length) {
        // Bound to this project's document: refused if the AD
        // selected another document in the meantime.
        const written = await installed.working.commit(cells, { documentId: id });
        if (!written?.ok)
          return failure(written?.reason || 'working-document-commit-failed', {
            dataPreserved: written?.dataPreserved !== false,
          });
      }
      // Two commits, because the working store offers no batch hook:
      // the document is stored; a failed registry patch
      // leaves derived metadata behind and is reported as exactly that.
      const meta = await commitInternal({ cells: registryCells(projects) });
      if (meta.ok) return { ...meta, documentCommitted: true, metaCommitted: true };
      return {
        ok: true,
        complete: false,
        reason: 'project-meta-commit-failed',
        documentCommitted: true,
        metaCommitted: false,
        metaFailure: { reason: meta.reason, dataPreserved: meta.dataPreserved },
      };
    }
    const committed = await commitInternal({
      cells: registryCells(projects),
      documents: [
        {
          id,
          snapshot,
          metadata: { name: projects.find((p) => p.id === id)?.name || '' },
        },
      ],
    });
    return committed.ok
      ? { ...committed, documentCommitted: true, metaCommitted: true }
      : committed;
  });
}

/**
 * User-confirmed reset of the whole portfolio: purge the repository
 * scope, then the mirror and the working document start empty. The caller
 * records the marker state `erased`.
 */
export function purgePortfolioRepository() {
  return enqueue(async () => {
    if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
    // Restart lock: the reset waits for the restart too.
    const locked = restartLockRefusal();
    if (locked) return locked;
    const { repository } = installed;
    const { store } = installed.working;
    // Chain rule: a pending marker synchronisation is finished first.
    // Reset liveness: when that fails (e.g. the marker
    // write hits a full Web Storage quota on every try), the user-confirmed
    // reset still runs. The purge keeps the identity the external marker
    // names right now in `markerSync`, so the startup guard accepts the
    // marker; the caller rewrites the marker afterwards.
    // Refused verified (nothing changed) only when that identity cannot be
    // read or names neither the pending nor the current manifest identity.
    const settled = await settleMarkerSyncInQueue();
    let markerIdentity = null;
    if (!settled.ok || settled.pending) {
      markerIdentity = readMarkerIdentity();
      if (!markerIdentity)
        return failure(PORTFOLIO_MARKER_SYNC_PENDING, {
          cause: settled.reason,
          dataPreserved: true,
          preservation: 'verified',
        });
    }
    await store.whenIdle();
    const previousSelection = installed.working.selectedDocument();
    const released = await selectAndHydrate(null);
    if (!released?.ok) {
      const restored = await restoreSelection(previousSelection);
      return failure('working-document-release-failed', {
        needsOverview: restored.ok !== true,
      });
    }
    // TOCTOU: the marker may have changed while the
    // queue and the release awaited (a late marker write, another tab). The
    // purge carries only the identity the marker names right now; a
    // different one refuses verified and the selection comes back.
    if (markerIdentity) {
      const current = readMarkerIdentity();
      if (!current || !sameMarkerIdentity(current, markerIdentity)) {
        const restored = await restoreSelection(previousSelection);
        return failure(PORTFOLIO_MARKER_SYNC_PENDING, {
          cause: 'marker-identity-changed',
          dataPreserved: true,
          preservation: 'verified',
          needsOverview: restored.ok !== true,
        });
      }
    }
    const purged = await repository.purgeScope({
      operationId: operationId('portfolio-purge'),
      ...(markerIdentity ? { markerIdentity } : {}),
    });
    if (!purged?.ok) {
      const resynced = await resyncMirror();
      // A refused purge changed nothing: the AD returns to the project the
      // pointer still names. Unknown outcome or failed resync: the overview,
      // and the deletion console asks for a restart.
      const verified = purged?.preservation === 'verified';
      const pointer = repositoryActiveProjectId();
      const restored =
        verified && resynced.ok && pointer === previousSelection
          ? await restoreSelection(previousSelection)
          : { ok: false };
      return failure(purged?.reason || 'purge-failed', {
        dataPreserved: verified,
        needsOverview: restored.ok !== true,
        restartRequired: restored.ok !== true,
      });
    }
    // Residual window: between the identity check above
    // and the purge transaction an await remains (opening the transaction);
    // localStorage and IndexedDB cannot be written atomically together. The
    // identity is read once more after the commit: a change in that window
    // is reported (`markerIdentityChanged`), never a plain success.
    const markerIdentityChanged = markerIdentity
      ? !sameMarkerIdentity(readMarkerIdentity(), markerIdentity)
      : false;
    reserved.clear();
    for (const id of PORTFOLIO_RESERVED_DOCUMENT_IDS)
      reserved.set(id, { revision: 0, snapshot: Object.freeze({}) });
    heads.clear();
    emit({ kind: 'purge', ids: [] });
    // Runtime verification of the logical erase (not only in the E2E): no
    // head, revision, receipt or staging record and no meta record besides
    // writer lease, format, published manifest and the erased record.
    const census =
      typeof repository.inspectScope === 'function' ? await repository.inspectScope() : null;
    const verified = verifyPurgeCensus(census);
    if (!verified.ok)
      return failure('purge-verification-failed', {
        census,
        details: verified.reason,
        dataPreserved: false,
        // The purge transaction itself landed: the caller still records the
        // marker state `erased` with the rewritten identity.
        purged: true,
        ...(purged.migration ? { migration: { ...purged.migration } } : {}),
      });
    return {
      ok: true,
      purged: true,
      verified: true,
      census,
      // The marker synchronisation was pending; the purge carried the
      // identity the marker names (the caller rewrites the marker, the next
      // start settles a failure).
      ...(markerIdentity ? { markerSyncCarried: true } : {}),
      ...(markerIdentityChanged ? { markerIdentityChanged: true } : {}),
      // Rewritten manifest (no entries, random identity) for the marker.
      ...(purged.migration ? { migration: { ...purged.migration } } : {}),
    };
  });
}

/**
 * After the reset the caller rewrote the marker with the purge's manifest
 * identity (markOfflineStorageErased); the manifest drops its pending
 * `markerSync`.
 */
export function confirmPortfolioMigrationMarker(migration) {
  return enqueue(async () => {
    if (typeof installed.repository.confirmMigrationMarker !== 'function') return { ok: true };
    if (!migration?.digest) return failure('migration-contract-required');
    return installed.repository.confirmMigrationMarker({ digest: migration.digest });
  });
}

/** Census of purgeScope/inspectScope: logically empty scope. */
export function verifyPurgeCensus(census) {
  if (!census?.ok) return { ok: false, reason: 'census-unavailable' };
  for (const name of ['heads', 'revisions', 'operations', 'staging'])
    if (census[name] !== 0) return { ok: false, reason: `${name}-left` };
  if (!Array.isArray(census.metaKeys)) return { ok: false, reason: 'meta-unknown' };
  const extra = census.metaKeys.filter((key) => !PORTFOLIO_PURGE_ALLOWED_META.includes(key));
  if (extra.length) return { ok: false, reason: 'meta-left', keys: extra };
  if (census.erased !== true) return { ok: false, reason: 'erased-record-missing' };
  // The manifest that stays names no document.
  if (Number.isSafeInteger(census.manifestEntries) && census.manifestEntries !== 0)
    return { ok: false, reason: 'manifest-entries-left' };
  return { ok: true };
}

/** Build scope the repository was bound with (reset records `erased` there). */
export function portfolioRepositoryScope() {
  return installed?.scope || null;
}

/**
 * Export barrier: wait until no portfolio commit and no working-document
 * commit is pending. The caller flushes the autosave chain first. A stale or
 * unavailable working document means the export would miss confirmed state:
 * `ok: false` lets the caller mark the export as an emergency export.
 */
export async function settlePortfolioRepositoryForExport() {
  if (!installed) return failure(PORTFOLIO_REPOSITORY_UNAVAILABLE);
  await whenPortfolioIdle();
  await installed.working.store.whenIdle();
  await whenPortfolioIdle();
  const probe = installed.working.store.lifecycleProbe();
  if (probe.state === 'stale') return failure('working-document-stale');
  if (probe.pending) return failure('working-document-busy');
  if (!workingReady()) return failure('working-document-not-ready');
  return { ok: true };
}

function jsonSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

/**
 * Confirmed repository documents as export entries (`storage: 'indexeddb'`):
 * reserved documents and every project document; the active project's
 * document is its confirmed working document. Before the export a head the
 * mirror holds as `unreadable` (transient boot read error) is read again.
 * A document that still cannot be read is exported with its
 * raw stored records (`raw`: head and revision records, no checks) instead of
 * `null`, and named in `incomplete`: the caller marks the export as an
 * emergency export, which never counts as a valid backup by itself.
 * `{ entries, incomplete: [{ id, reason }] }`.
 */
export async function exportPortfolioRepositoryDocumentsVerified() {
  if (!installed)
    return { entries: [], incomplete: [{ id: '*', reason: PORTFOLIO_REPOSITORY_UNAVAILABLE }] };
  const entries = [];
  const incomplete = [];
  for (const id of PORTFOLIO_RESERVED_DOCUMENT_IDS) {
    const snapshot = reservedSnapshot(id);
    if (!Object.keys(snapshot).length) continue;
    entries.push({ key: id, category: 'assessment', storage: 'indexeddb', value: { ...snapshot } });
  }
  const ids = new Set([...heads.keys(), ...repositoryProjects().map((project) => project.id)]);
  for (const id of ids) {
    let read = readRepositoryProjectSnapshot(id);
    if (!read.ok && heads.get(id)?.unreadable) read = await readRepositoryProjectDocument(id);
    if (read.ok) {
      entries.push({
        key: id,
        category: 'assessment',
        storage: 'indexeddb',
        value: read.present === false ? null : read.snapshot,
        ...(read.present === false ? { absent: true } : {}),
      });
      continue;
    }
    let raw = null;
    if (typeof installed.repository.loadRaw === 'function') {
      const loaded = await installed.repository.loadRaw(id);
      if (loaded?.ok) raw = jsonSafe({ head: loaded.head, revisions: loaded.revisions });
    }
    incomplete.push({ id, reason: read.reason || 'snapshot-read-failed' });
    entries.push({
      key: id,
      category: 'assessment',
      storage: 'indexeddb',
      value: null,
      unreadable: read.reason || 'snapshot-read-failed',
      ...(raw ? { raw } : {}),
    });
  }
  return { entries, incomplete };
}

// ── Install ──────────────────────────────────────────────────────────────────

/**
 * Bind the portfolio to the repository (boot, after the scope guard and the
 * writer lease). Loads the mirror and hydrates the AD with the active
 * project. `working` is the facade of openPortfolioWorkingStore
 * (core/persistence/portfolio-working-store.js) over the same repository:
 * the portfolio layer never reaches the store's adapter.
 */
export async function installPortfolioRepository({
  repository,
  working,
  scope = null,
  mirrorLimitBytes = PORTFOLIO_MIRROR_MAX_BYTES,
  // Fail closed: without the single-writer check no portfolio commit runs
  // (the lease/fence check in the transaction stays the second line).
  assertOwnership = () =>
    globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.() || {
      ok: false,
      reason: 'single-writer-ownership-unavailable',
    },
  // External authority marker of this scope (marker sync after a
  // manifest rewrite): `{ state() => 'indexeddb' | 'erased' | 'prepared' |
  // null, sync(migration) => { ok }, identity() => { migrationId,
  // sourceDigest, manifestDigest, count, state } | null }`. Without it a
  // delete keeps the history of the registry and the leak scan reports it;
  // without `identity` a reset waits for a pending marker synchronisation.
  authorityMarker = null,
} = {}) {
  if (installed) return failure('portfolio-repository-already-installed');
  bootPointerHeld = null;
  setRepositoryAuthority();
  if (
    !repository ||
    typeof repository.commitBatch !== 'function' ||
    !working ||
    typeof working.switchDocument !== 'function' ||
    typeof working.store?.hydrate !== 'function'
  )
    return failure('portfolio-repository-contract-required');
  const loaded = await loadReserved(repository, { limitBytes: mirrorLimitBytes });
  if (!loaded.ok) return loaded;
  adoptMirror(loaded);
  installed = { repository, working, assertOwnership, scope, mirrorLimitBytes, authorityMarker };
  // Every commit path of the working document (autosave, document replace)
  // passes the mirror bound and the writer state before anything is written.
  working.setCommitGuard?.(workingCommitGuard);
  // Confirmed working-document commits advance the mirror of that project.
  installed.unsubscribe = working.onCommitted(({ id, revision, digest, cells }) => {
    heads.set(id, {
      revision,
      ...(typeof digest === 'string' ? { digest } : {}),
      snapshot: Object.freeze({ ...cells }),
    });
    emit({ kind: 'working', ids: [id], revision });
  });
  registerRepositoryActivePortfolioPointer(() => repositoryActiveProjectId());
  registerRepositoryBackupStatusCell(backupStatusRegistryRoute());
  let activeId = repositoryActiveProjectId();
  let hydrated = await selectAndHydrate(activeId);
  let activePointerResolved = null;
  if (!hydrated?.ok && activeId !== null) {
    // The pointer names a project whose document cannot be loaded:
    // the boot resolves it to the overview instead
    // of stopping. Its stored bytes and registry row stay untouched (the
    // overview offers the open recovery); only the pointer is committed to
    // the overview, verified. If that fails too, the boot stops.
    const resolved = await resolveUnloadableActivePointer(activeId, hydrated);
    if (resolved.ok && resolved.retried) hydrated = { ok: true };
    else if (resolved.ok) {
      activePointerResolved = Object.freeze({
        projectId: activeId,
        cause: String(hydrated?.reason || 'load-failed'),
        // false: a transient read error; the stored pointer stays and only
        // this session shows the overview.
        persisted: resolved.persisted === true,
      });
      activeId = null;
      hydrated = { ok: true };
    }
  }
  if (!hydrated?.ok) {
    // The active document cannot be read: never show it as empty. The boot
    // stops on the storage-authority screen (rescue) with this failure.
    bootPointerHeld = null;
    installed.unsubscribe?.();
    working.setCommitGuard?.(null);
    installed = null;
    setRepositoryAuthority();
    return failure('portfolio-active-document-unreadable', {
      projectId: activeId,
      cause: hydrated?.reason,
      dataPreserved: true,
    });
  }
  return {
    ok: true,
    activeProjectId: activeId,
    projects: repositoryProjects().length,
    ...(activePointerResolved ? { activePointerResolved } : {}),
  };
}

/**
 * Boot step of installPortfolioRepository: the active document failed to
 * hydrate. A transient read failure gets one more try; otherwise the working
 * document selects the overview. Only a corrupt document moves the stored
 * pointer: it is committed to the overview (verified read-back through the
 * mirror). After a transient failure the stored pointer
 * stays and this session holds the overview in memory (`bootPointerHeld`),
 * so a passing read error never changes the persisted state. `{ ok,
 * persisted }`: true when the boot may continue on the overview (or the
 * retry loaded the project).
 * The commit runs through the queue like every other portfolio commit; the
 * install path is exclusive anyway (no operation is accepted before
 * `installed` is set and the boot awaits this step).
 */
async function resolveUnloadableActivePointer(activeId, failed) {
  const corrupt = failed?.reason === 'corrupt';
  if (!corrupt) {
    const retried = await selectAndHydrate(activeId);
    if (retried?.ok) return { ok: true, retried: true };
  }
  const overview = await selectAndHydrate(null);
  if (!overview?.ok || installed.working.selectedDocument() !== null)
    return { ok: false, reason: overview?.reason || 'overview-load-failed' };
  if (!corrupt) {
    bootPointerHeld = activeId;
    return repositoryActiveProjectId() === null
      ? { ok: true, persisted: false }
      : { ok: false, reason: 'pointer-not-resolved' };
  }
  const committed = await enqueue(() =>
    commitInternal({ cells: [{ key: KEY_ACTIVE_PROJECT, value: null }] }),
  );
  if (!committed?.ok || repositoryActiveProjectId() !== null)
    return { ok: false, reason: committed?.reason || 'pointer-not-resolved' };
  return { ok: true, persisted: true };
}

/**
 * Guard of the working document's commits (installed with the store):
 * refused before any write when the writer was lost or when the commit would
 * grow the mirror past its bound (verified, nothing written).
 */
function workingCommitGuard({ id, cells, confirmed }) {
  if (!installed) return { ok: false, reason: PORTFOLIO_REPOSITORY_UNAVAILABLE };
  if (writerLost) return { ok: false, reason: 'portfolio-writer-lost' };
  // No cross-project write of a possibly mixed runtime.
  if (workingLock)
    return {
      ok: false,
      reason: PORTFOLIO_WORKING_DOCUMENT_LOCKED,
      lockReason: workingLock.reason,
      preservation: 'verified',
    };
  const next = applyCells(confirmed || {}, Array.isArray(cells) ? cells : []);
  const growth = snapshotBytes(next) - snapshotBytes(heads.get(id)?.snapshot);
  if (growth > 0 && mirrorBytes() + growth > mirrorLimit())
    return { ok: false, reason: PORTFOLIO_MIRROR_LIMIT_EXCEEDED, limitBytes: mirrorLimit() };
  return { ok: true };
}

/**
 * Unbind after a failed boot step: the mirror is dropped, the authority
 * stays on the repository, so every portfolio operation fails closed.
 */
export function uninstallPortfolioRepository() {
  installed?.unsubscribe?.();
  installed?.working?.setCommitGuard?.(null);
  installed = null;
  setRepositoryAuthority();
  currentTransaction = null;
  bootPointerHeld = null;
  reserved.clear();
  heads.clear();
}

/** Test hook: forget the binding (production bundles keep it). */
export function resetPortfolioRepositoryForTests() {
  if (import.meta.env?.PROD === true) return;
  installed?.unsubscribe?.();
  installed?.working?.setCommitGuard?.(null);
  installed = null;
  authority = false;
  writerLost = null;
  workingLock = null;
  bootPointerHeld = null;
  registerRepositoryActivePortfolioPointer(null, { authority: false });
  registerRepositoryBackupStatusCell(null, { authority: false });
  queue = null;
  currentTransaction = null;
  lastResync = null;
  reserved.clear();
  heads.clear();
  listeners.clear();
}

export {
  PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID,
  PORTFOLIO_REGISTRY_DOCUMENT_ID,
  PORTFOLIO_SYSTEMS_DOCUMENT_ID,
};
