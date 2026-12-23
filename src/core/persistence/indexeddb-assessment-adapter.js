/**
 * @file core/persistence/indexeddb-assessment-adapter.js
 * @module core/persistence/indexeddb-assessment-adapter
 *
 * IndexedDB adapter behind the assessment store port.
 *
 * One repository document (the selected project, `documentId`)
 * holds the working-window cells as a snapshot map `{ [storageKey]: raw }`.
 * The adapter runs the store's working document in cache mode
 * (`readThrough: false`): `load(keys)` hydrates it, `commit(cells)` writes
 * the next revision of the whole document through `saveRevision` of the
 * repository (strict durability, fenced CAS on the revision).
 *
 * Confirmation: `ok: true` only after the write transaction completed,
 * or after a reconciliation proved that exactly this content is the stored
 * head. A commit with an indeterminate outcome (transaction timeout, unknown
 * failure, CAS conflict) reloads the head:
 * - same digest as the in-flight content: the write landed, it is adopted;
 * - revision still equal to the base: nothing landed, the commit is retried
 *   with the SAME operationId (the repository receipt makes it idempotent);
 * - otherwise another writer advanced the document. The operation receipt
 *   tells whether this write landed before it was superseded (`superseded`,
 *   `landed: true`, `userEditLost: true`) or not (`conflict`, `landed: false`).
 *   A pruned receipt, a receipt with another digest (reused operationId), a
 *   head not above the base or a replaced repository identity leave it open
 *   (`conflict`, `landed: 'unknown'`, `dataPreserved: false`).
 * A failed reload leaves the outcome unknown: `dataPreserved: false`, the
 * adapter refuses further commits until `load` ran again. Only a missing
 * head loads as an empty document; an unreadable one is `corrupt`.
 * `dataPreserved: true` means the outcome of this write is known and nothing
 * stored was torn; it never means that the user's edit is stored.
 *
 * The adapter never writes localStorage and never touches the database
 * schema; creating and leasing the repository is the caller's job (boot).
 * Nothing is synchronous: there is no write/remove/restore extension.
 */

import { FORBIDDEN_RECORD_KEYS } from '../../contracts.js';
import { canonicalHash } from '../../export/integrity.js';
import { REPOSITORY_DOCUMENT_LIMITS } from './repository-format.js';

export const INDEXEDDB_ASSESSMENT_ADAPTER_KIND = 'indexeddb';
// The repository bound of one document (snapshot plus metadata, UTF-8).
export const WORKING_DOCUMENT_MAX_BYTES = REPOSITORY_DOCUMENT_LIMITS.fileBytes;

export const ADAPTER_NOT_LOADED = 'adapter-not-loaded';
export const ADAPTER_REHYDRATE_REQUIRED = 'rehydrate-required';
export const OUTCOME_UNKNOWN = 'outcome-unknown';
export const DOCUMENT_TOO_LARGE = 'document-too-large';
export const COMMIT_SUPERSEDED = 'superseded';
export const OPERATION_ID_REUSED = 'operation-id-reused';

// The repository refuses these keys (recovery validation); refuse them before
// hashing, as the store does.
const UNSTORABLE_CELL_KEYS = FORBIDDEN_RECORD_KEYS;

// Reasons whose write may have landed although the call did not report it.
const INDETERMINATE_REASONS = Object.freeze(['transaction-timeout', 'conflict']);
// Only these outcomes are retried with the same operationId once the head
// proved that nothing landed: a deadline, a lost CAS race and engine
// errors the specification names as transient. A deterministic failure in the
// commit path (for example a throwing validator) is reported after the first
// reconciliation instead of being repeated over the whole document.
const TRANSIENT_REASONS = Object.freeze(['transaction-timeout', 'conflict']);
const TRANSIENT_ERROR_NAMES = Object.freeze(['UnknownError', 'TransactionInactiveError']);
const DEFAULT_RETRIES = 2;

function isTransient(result) {
  if (TRANSIENT_REASONS.includes(result?.reason)) return true;
  return TRANSIENT_ERROR_NAMES.includes(result?.error?.name);
}

/**
 * Repository validator of a working-window snapshot: a plain record of
 * non-empty storage keys to raw string cells. Unknown keys pass.
 */
export function validateWorkingSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, reason: 'working-snapshot-invalid' };
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (!key || UNSTORABLE_CELL_KEYS.includes(key) || typeof value !== 'string') {
      return { ok: false, reason: 'working-snapshot-invalid' };
    }
  }
  return { ok: true };
}

function ownCell(snapshot, key) {
  return Object.hasOwn(snapshot, key) ? snapshot[key] : null;
}

function normalizeCells(cells) {
  if (!Array.isArray(cells)) throw new TypeError('Assessment commit expects a list of cells.');
  const seen = new Set();
  return cells.map((cell) => {
    const key = cell?.key;
    if (typeof key !== 'string' || !key) {
      throw new TypeError('Assessment commit cell requires a string key.');
    }
    if (UNSTORABLE_CELL_KEYS.includes(key)) {
      throw new TypeError(`Assessment commit cannot store the key ${key}.`);
    }
    if (seen.has(key)) throw new TypeError(`Assessment commit repeats the key ${key}.`);
    seen.add(key);
    if (cell.value !== null && typeof cell.value !== 'string') {
      throw new TypeError(`Assessment commit cell ${key} needs a string value or null.`);
    }
    return { key, value: cell.value };
  });
}

// Lower bound of the UTF-8 size: every UTF-16 unit encodes to at least one
// byte. Above the bound the document is certainly too large (cheap precheck);
// the repository checks the exact size.
function documentUnits(snapshot, metadata) {
  let units = 0;
  for (const [key, value] of Object.entries(snapshot)) units += key.length + value.length;
  try {
    units += JSON.stringify(metadata).length;
  } catch {
    // The repository rejects unserialisable metadata itself.
  }
  return units;
}

function copyRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

/**
 * @param {{
 *   repository: {
 *     load: Function,
 *     saveRevision: Function,
 *     loadOperation?: Function,
 *     getRepositoryIdentity?: Function,
 *   },
 *   documentId: string,
 *   retries?: number,
 *   sessionCheckpoint?: boolean,
 * }} options
 */
export function createIndexedDbAssessmentAdapter({
  repository,
  documentId,
  retries = DEFAULT_RETRIES,
  sessionCheckpoint = true,
} = {}) {
  if (
    !repository ||
    typeof repository.load !== 'function' ||
    typeof repository.saveRevision !== 'function'
  ) {
    throw new TypeError('The IndexedDB assessment adapter needs an assessment repository.');
  }
  if (typeof documentId !== 'string' || !documentId) {
    throw new TypeError('The IndexedDB assessment adapter needs a document id.');
  }

  // Confirmed state: the stored head and its content as this adapter knows it.
  let loaded = false;
  let head = { revision: 0, digest: null };
  let snapshot = {};
  let metadata = {};
  let rehydrateRequired = false;
  let checkpointPending = sessionCheckpoint === true;
  let inflight = null;
  // Repository identity at the last load; a missing receipt only proves "not
  // landed" within the same repository.
  let identity = null;

  async function readIdentity() {
    if (typeof repository.getRepositoryIdentity !== 'function') return null;
    try {
      const result = await repository.getRepositoryIdentity();
      return result?.ok && typeof result.id === 'string' && result.id ? result.id : null;
    } catch {
      return null;
    }
  }

  function adopt(next, nextMetadata, revision, digest) {
    snapshot = next;
    metadata = nextMetadata;
    head = { revision, digest };
  }

  /**
   * Load the head into the adapter. With `complete` the result carries every
   * cell of the document (`complete: true`): the store may then treat any
   * other key as known missing.
   */
  async function load(keys = [], { complete = false } = {}) {
    let result;
    try {
      result = await repository.load(documentId);
    } catch (error) {
      return { ok: false, reason: 'load-failed', error };
    }
    // Only an absent head is an empty document; a head whose revision cannot
    // be read is `corrupt` in the repository and never loads as empty.
    if (!result?.ok && result?.reason !== 'missing') {
      return { ok: false, reason: result?.reason || 'load-failed', phase: result?.phase };
    }
    if (result.ok) {
      const valid = validateWorkingSnapshot(result.snapshot);
      if (!valid.ok) return { ok: false, reason: 'corrupt', details: valid.reason };
      adopt({ ...result.snapshot }, copyRecord(result.metadata), result.revision, result.digest);
    } else {
      adopt({}, {}, 0, null);
    }
    identity = await readIdentity();
    loaded = true;
    rehydrateRequired = false;
    inflight = null;
    const cells = new Map();
    if (complete === true) {
      for (const [key, value] of Object.entries(snapshot)) cells.set(key, value);
    }
    for (const key of keys) {
      if (typeof key === 'string' && key) cells.set(key, ownCell(snapshot, key));
    }
    return {
      ok: true,
      cells,
      revision: head.revision,
      digest: head.digest,
      ...(complete === true ? { complete: true } : {}),
    };
  }

  function read(key) {
    if (!loaded) {
      const error = new Error(`IndexedDB assessment adapter has not loaded ${key || 'a cell'}.`);
      error.reason = ADAPTER_NOT_LOADED;
      throw error;
    }
    return ownCell(snapshot, key);
  }

  function capture(key) {
    if (!loaded) return { ok: false, reason: ADAPTER_NOT_LOADED };
    return { ok: true, raw: ownCell(snapshot, key) };
  }

  function refusal(reason, operationId, extra = {}) {
    return { ok: false, reason, operationId, dataPreserved: true, ...extra };
  }

  function confirmed(operationId, saved, next, nextMetadata, extra = {}) {
    adopt(next, nextMetadata, saved.revision, saved.digest);
    inflight = null;
    checkpointPending = false;
    return {
      ok: true,
      operationId,
      keys: extra.keys,
      revision: saved.revision,
      digest: saved.digest,
      durability: 'strict',
      alreadyApplied: saved.alreadyApplied === true,
      ...(extra.reconciled ? { reconciled: true } : {}),
    };
  }

  function isIndeterminate(result) {
    if (result?.phase === 'prepare') return false;
    if (INDETERMINATE_REASONS.includes(result?.reason)) return true;
    return result?.preservation !== 'verified';
  }

  /**
   * Did this operation land before a foreign head replaced it? Answered by
   * the repository receipt: `true` only for a receipt with this content's
   * digest, `false` only for a missing receipt within the retention of the
   * same repository above the base, `'unknown'` otherwise.
   */
  async function landedBefore(operationId, base, digest, currentRevision) {
    if (typeof repository.loadOperation !== 'function') return { landed: 'unknown' };
    let found;
    try {
      found = await repository.loadOperation(documentId, operationId);
    } catch {
      return { landed: 'unknown' };
    }
    if (!found?.ok) return { landed: 'unknown' };
    if (found.receipt) {
      if (found.receipt.digest !== digest) {
        return { landed: 'unknown', landedDetail: OPERATION_ID_REUSED };
      }
      return { landed: true, revision: found.receipt.revision };
    }
    const retained =
      Number.isSafeInteger(found.retention) &&
      currentRevision > base &&
      currentRevision - base <= found.retention;
    if (!retained || !identity) return { landed: 'unknown' };
    return { landed: (await readIdentity()) === identity ? false : 'unknown' };
  }

  /**
   * Reload the head after an indeterminate outcome. Returns
   * { adopt } | { retry } | { foreign, landed } | { unknown }.
   */
  async function reconcile(base, digest, operationId) {
    let current;
    try {
      current = await repository.load(documentId);
    } catch (error) {
      return { unknown: true, error };
    }
    if (current?.ok) {
      if (current.digest === digest) return { adopt: current };
      if (current.revision === base) return { retry: true };
      return {
        foreign: current,
        ...(await landedBefore(operationId, base, digest, current.revision)),
      };
    }
    // `missing` is reported only when no head exists at all.
    if (current?.reason === 'missing' && base === 0) return { retry: true };
    return { unknown: true, reason: current?.reason };
  }

  /**
   * `lifecycle: true` hands the writer lease over in the same transaction
   * (expiresAt 0); `checkpoint: true` pins the previous head even after
   * the session checkpoint was taken.
   */
  async function commit(cells, { operationId = '', lifecycle = false, checkpoint = false } = {}) {
    if (!loaded) return refusal(ADAPTER_NOT_LOADED, operationId);
    if (rehydrateRequired) {
      return refusal(ADAPTER_REHYDRATE_REQUIRED, operationId, { rehydrateRequired: true });
    }
    if (inflight) {
      // The store serialises commits; a second caller is a contract breach.
      return refusal('commit-in-flight', operationId);
    }
    let batch;
    try {
      batch = normalizeCells(cells);
    } catch (error) {
      return refusal('invalid-commit', operationId, { error });
    }
    if (typeof operationId !== 'string' || !operationId) {
      return refusal('invalid-commit', operationId, {
        error: new TypeError('IndexedDB commits need an operationId.'),
      });
    }
    const next = { ...snapshot };
    for (const { key, value } of batch) {
      if (value === null) delete next[key];
      else next[key] = value;
    }
    const nextMetadata = { ...metadata };
    if (documentUnits(next, nextMetadata) > WORKING_DOCUMENT_MAX_BYTES) {
      return refusal(DOCUMENT_TOO_LARGE, operationId, { maxBytes: WORKING_DOCUMENT_MAX_BYTES });
    }
    const base = head.revision;
    const pinPrevious = checkpointPending || checkpoint === true;
    const keys = batch.map((cell) => cell.key);
    let digest;
    try {
      digest = await canonicalHash({ snapshot: next, metadata: nextMetadata });
    } catch (error) {
      return refusal('digest-unavailable', operationId, { error });
    }
    inflight = Object.freeze({ opId: operationId, base, digest });
    const request = {
      id: documentId,
      expectedRevision: base,
      snapshot: next,
      metadata: nextMetadata,
      operationId,
      checkpoint: pinPrevious,
      ...(lifecycle === true ? { releaseLease: true } : {}),
    };
    let attempts = 0;
    let firstReason = '';
    for (;;) {
      attempts += 1;
      let result;
      try {
        result = await repository.saveRevision(request);
      } catch (error) {
        result = { ok: false, reason: 'storage-failed', error, preservation: 'unknown' };
      }
      if (result?.ok) return confirmed(operationId, result, next, nextMetadata, { keys });
      firstReason ||= result?.reason || 'storage-failed';
      if (!isIndeterminate(result)) {
        inflight = null;
        const tooLarge = result?.reason === 'invalid-data' && Number.isFinite(result?.maxBytes);
        // A writer that took the lease over in between (writer binding) may
        // have committed: the cached document must be loaded again.
        if (result?.rehydrateRequired === true) rehydrateRequired = true;
        return {
          ok: false,
          reason: tooLarge ? DOCUMENT_TOO_LARGE : result?.reason || 'storage-failed',
          ...(tooLarge ? { details: result.details } : {}),
          ...(Number.isFinite(result?.maxBytes) ? { maxBytes: result.maxBytes } : {}),
          ...(result?.foreignWriter === true ? { foreignWriter: true } : {}),
          ...(result?.rehydrateRequired === true ? { rehydrateRequired: true } : {}),
          ...(result?.writerState ? { writerState: result.writerState } : {}),
          phase: result?.phase,
          error: result?.error || null,
          operationId,
          dataPreserved: true,
        };
      }
      const outcome = await reconcile(base, digest, operationId);
      if (outcome.adopt) {
        return confirmed(
          operationId,
          { revision: outcome.adopt.revision, digest: outcome.adopt.digest },
          next,
          nextMetadata,
          { keys, reconciled: true },
        );
      }
      if (outcome.retry && attempts <= retries && isTransient(result)) continue;
      inflight = null;
      if (outcome.foreign) {
        // The stored head belongs to another writer, so the cached document no
        // longer mirrors the store. Whether this write landed in between is
        // reported as the receipt shows it, never assumed. In every case the
        // user's edit is not the stored state.
        rehydrateRequired = true;
        return {
          ok: false,
          reason: outcome.landed === true ? COMMIT_SUPERSEDED : 'conflict',
          cause: firstReason,
          landed: outcome.landed,
          ...(outcome.landed === true
            ? { landedRevision: outcome.revision, userEditLost: true }
            : {}),
          ...(outcome.landedDetail ? { landedDetail: outcome.landedDetail } : {}),
          currentRevision: outcome.foreign.revision,
          operationId,
          dataPreserved: outcome.landed !== 'unknown',
          rehydrateRequired: true,
        };
      }
      if (outcome.retry) {
        // The head proves the write did not land; it may be retried later.
        return {
          ok: false,
          reason: firstReason,
          attempts,
          landed: false,
          ...(result?.error ? { error: result.error } : {}),
          operationId,
          dataPreserved: true,
        };
      }
      rehydrateRequired = true;
      return {
        ok: false,
        reason: OUTCOME_UNKNOWN,
        cause: firstReason,
        error: outcome.error || null,
        operationId,
        dataPreserved: false,
        rehydrateRequired: true,
      };
    }
  }

  /**
   * Pin the current head as a checkpoint (before a new analysis, an import,
   * a restore or a reset). Nothing is written for an empty document.
   */
  async function checkpointHead() {
    if (!loaded) return { ok: false, reason: ADAPTER_NOT_LOADED, dataPreserved: true };
    if (rehydrateRequired) {
      return { ok: false, reason: ADAPTER_REHYDRATE_REQUIRED, dataPreserved: true };
    }
    if (head.revision === 0) return { ok: true, revision: 0, empty: true };
    if (typeof repository.createCheckpoint !== 'function') {
      return { ok: false, reason: 'checkpoint-unsupported', dataPreserved: true };
    }
    let result;
    try {
      result = await repository.createCheckpoint(documentId, head.revision);
    } catch (error) {
      return { ok: false, reason: 'checkpoint-failed', error, dataPreserved: true };
    }
    if (!result?.ok) {
      return {
        ok: false,
        reason: result?.reason || 'checkpoint-failed',
        error: result?.error || null,
        dataPreserved: true,
      };
    }
    return { ok: true, revision: head.revision };
  }

  return Object.freeze({
    kind: INDEXEDDB_ASSESSMENT_ADAPTER_KIND,
    readThrough: false,
    durability: 'asynchronous',
    supportsSyncWrite: false,
    supportsCompleteLoad: true,
    documentId,
    maxDocumentBytes: WORKING_DOCUMENT_MAX_BYTES,
    read,
    capture,
    commit,
    load,
    checkpoint: checkpointHead,
    /** Diagnostics for the lifecycle probe and the journal; no cell data. */
    describe() {
      return Object.freeze({
        loaded,
        revision: head.revision,
        digest: head.digest,
        rehydrateRequired,
        inflight: inflight
          ? { opId: inflight.opId, base: inflight.base, digest: inflight.digest }
          : null,
      });
    },
  });
}
