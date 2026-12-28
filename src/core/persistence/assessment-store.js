/**
 * @file core/persistence/assessment-store.js
 * @module core/persistence/assessment-store
 *
 * Assessment store port: one adapter plus the working document (AD) that
 * serves every synchronous read of working-window cells. The store is the
 * only entry point; callers never reach the adapter.
 *
 * The boot installs the adapter via `openAssessmentStore({ adapter })` before
 * the first access (the portfolio working store over the IndexedDB
 * repository). The AD runs as a cache:
 * - reads stay synchronous and are answered by the AD; outside
 *   core/persistence the AD is a read-only view,
 * - `commitWorkingDocument` and `commitWorkingUpdate` always return a promise
 *   whose `ok: true` means the adapter confirmed durability (read-back or
 *   transaction complete); a skipped or refused commit is never `ok`.
 *   Commits, read-modify-writes and hydrations are serialised (FIFO), so the
 *   AD advances in start order,
 * - a commit that leaves the host state unknown (`dataPreserved: false`) or
 *   foreign (`rehydrateRequired`) turns the store `stale`: every commit and
 *   read-modify-write is refused until `hydrate` succeeded,
 * - `lifecycleProbe` reports pending commits and that state,
 * - a protected cell (`protectKey`) is never written: every
 *   commit or read-modify-write containing it is refused as a whole with the
 *   reason given at protection time and the data unchanged.
 * Without an installed adapter the store fails closed: nothing is read or
 * written.
 *
 * Adapter interface: `kind`, `durability`, `read(key)`, `capture(key)`,
 * `commit(cells, { operationId })` returning a result or a promise of one,
 * `load(keys)` for hydration. The synchronous write surface of the port
 * (`writeCell`, `removeCell`, `restoreCell`, `captureBaseline`,
 * `rollbackBaseline`) is always refused with `sync-write-unsupported`: a
 * synchronous write next to an asynchronous commit could not keep
 * read-your-writes.
 */

import { FORBIDDEN_RECORD_KEYS, AUTOSAVE_KEY } from '../../contracts.js';
import { createWorkingDocument, parseWorkingCell } from './working-document.js';
import { randomUuidV4OrNull } from '../../utils/random-uuid.js';

export const SYNC_WRITE_UNSUPPORTED = 'sync-write-unsupported';
export const ASSESSMENT_ADAPTER_UNAVAILABLE = 'assessment-adapter-unavailable';
export const REHYDRATE_REQUIRED = 'rehydrate-required';
export const UPDATE_BASE_UNPARSEABLE = 'update-base-unparseable';

let operationCounter = 0;

function createOperationId() {
  // randomUUID() or, outside a secure context (plain http), getRandomValues():
  // operation ids must stay unique across tabs of the same origin.
  const id = randomUuidV4OrNull();
  if (id) return id;
  operationCounter += 1;
  return `op-${Date.now().toString(36)}-${operationCounter.toString(36)}`;
}

function isThenable(value) {
  return Boolean(value && typeof value.then === 'function');
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const valueProto = Object.getPrototypeOf(value);
  return valueProto === Object.prototype || valueProto === null;
}

/**
 * Store-level validation, identical for every adapter: string keys other than
 * the interface keys, no repeated key, and a value that is a string or an
 * explicit `null` (remove).
 */
function validateCells(cells) {
  if (!Array.isArray(cells)) return new TypeError('Assessment commit expects a list of cells.');
  const seen = new Set();
  for (const cell of cells) {
    const key = cell?.key;
    if (typeof key !== 'string' || !key) {
      return new TypeError('Assessment commit cell requires a string key.');
    }
    if (FORBIDDEN_RECORD_KEYS.includes(key)) {
      return new TypeError(`Assessment commit cannot store the key ${key}.`);
    }
    if (seen.has(key)) return new TypeError(`Assessment commit repeats the key ${key}.`);
    seen.add(key);
    if (cell.value !== null && typeof cell.value !== 'string') {
      return new TypeError(`Assessment commit cell ${key} needs a string value or null.`);
    }
  }
  return null;
}

function syncWriteRefusal(reason = SYNC_WRITE_UNSUPPORTED) {
  const error = new Error(
    reason === ASSESSMENT_ADAPTER_UNAVAILABLE
      ? 'The configured assessment storage is not available; refusing to write.'
      : 'Synchronous assessment writes are not available for this adapter.',
  );
  error.reason = reason;
  return error;
}

export class AssessmentStoreUnavailableError extends Error {
  constructor(key = '') {
    super(
      `The configured assessment storage is not available; refusing to read ${key || 'a cell'}.`,
    );
    this.name = 'AssessmentStoreUnavailableError';
    this.reason = ASSESSMENT_ADAPTER_UNAVAILABLE;
  }
}

/**
 * Stand-in while no adapter is installed (fail closed): nothing is read or
 * written.
 */
function createUnavailableAdapter() {
  const reason = ASSESSMENT_ADAPTER_UNAVAILABLE;
  return Object.freeze({
    kind: 'unavailable',
    unavailable: true,
    durability: 'none',
    read(key) {
      throw new AssessmentStoreUnavailableError(key);
    },
    capture: () => ({ ok: false, reason }),
    commit: (_cells, { operationId = '' } = {}) => ({
      ok: false,
      reason,
      operationId,
      dataPreserved: true,
    }),
    load: async () => ({ ok: false, reason }),
  });
}

function createStore(adapter) {
  const workingDocument = createWorkingDocument();
  const unavailable = adapter.unavailable === true;
  const syncRefusalReason = unavailable ? ASSESSMENT_ADAPTER_UNAVAILABLE : SYNC_WRITE_UNSUPPORTED;
  let used = false;
  let pendingCommits = 0;
  let lastCommit = null;
  let queue = null;
  let appliedSequence = 0;
  let sequenceCounter = 0;
  // Set when a commit left the host in an unknown or foreign state
  // (dataPreserved:false or rehydrateRequired), with the affected keys (null:
  // unknown). Cleared by a hydration.
  let stale = null;
  // Observers of settled commits (lifecycle: unsaved cells of refused
  // submissions end once a later commit confirmed their key).
  const settledListeners = new Set();
  // Protected cells (key -> refusal reason): every commit and read-modify-
  // write that would write such a key is refused as a whole, with the data
  // unchanged (an unreadable autosave cell whose copy is not
  // confirmed). One place for every caller (adapter, lifecycle, journal
  // replay, callers without an awaiting context).
  const protectedKeys = new Map();

  function protectionRefusal(keys) {
    const blocked = keys.filter((key) => protectedKeys.has(key));
    if (!blocked.length) return null;
    return { reason: protectedKeys.get(blocked[0]), protectedKeys: Object.freeze(blocked) };
  }

  function notifySettled(outcome, keys, submissionSequence) {
    for (const listener of settledListeners) {
      try {
        listener({
          ok: outcome.ok === true,
          keys,
          operationId: outcome.operationId,
          submissionSequence,
        });
      } catch {
        // An observer must not change the commit result.
      }
    }
  }

  function markStale(outcome, affected) {
    const keys = affected.length ? affected : null;
    const merged =
      keys === null || (stale && stale.keys === null)
        ? null
        : [...new Set([...(stale?.keys || []), ...keys])];
    stale = Object.freeze({
      reason: stale ? stale.reason : String(outcome.reason || 'commit-outcome-unknown'),
      operationId: stale ? stale.operationId : outcome.operationId,
      keys: merged ? Object.freeze(merged) : null,
    });
  }

  function touch() {
    used = true;
  }

  function readCell(key) {
    if (unavailable) throw new AssessmentStoreUnavailableError(key);
    return workingDocument.read(key);
  }

  function captureCell(key) {
    if (unavailable) return { ok: false, reason: ASSESSMENT_ADAPTER_UNAVAILABLE };
    return workingDocument.capture(key);
  }

  // Read-only view for every caller: hydration and advancing stay here.
  const documentView = Object.freeze({
    mode: workingDocument.mode,
    read: (key) => readCell(key),
    capture: (key) => captureCell(key),
    readJson: (key, options) => parseWorkingCell(readCell(key), options),
    has: (key) => readCell(key) != null,
    isHydrated: () => workingDocument.isHydrated(),
    isLoaded: (key) => workingDocument.isLoaded(key),
    isComplete: () => workingDocument.isComplete(),
    snapshot: () => workingDocument.snapshot(),
  });

  // `keys` are the commit's keys, taken before the adapter saw the batch.
  function settle(operationId, sequence, cells, result, keys = []) {
    let outcome =
      result && typeof result === 'object'
        ? { ...result, operationId: result.operationId || operationId }
        : { ok: false, reason: 'commit-result-invalid', operationId, dataPreserved: false };
    // A skipped commit wrote nothing it could confirm; it is never "saved".
    if (outcome.ok === true && outcome.skipped === true) {
      outcome = {
        ...outcome,
        ok: false,
        reason: outcome.reason || 'commit-skipped',
        dataPreserved: true,
      };
    }
    if (outcome.ok === true && sequence > appliedSequence) {
      try {
        workingDocument.applyCommitted(cells);
        appliedSequence = sequence;
      } catch (error) {
        // Durable, but the AD could not follow: it must be rehydrated before
        // the next read-modify-write.
        outcome = {
          ok: false,
          reason: 'working-document-apply-failed',
          error,
          operationId: outcome.operationId,
          dataPreserved: false,
          rehydrateRequired: true,
        };
      }
    }
    if (outcome.ok !== true && (outcome.dataPreserved === false || outcome.rehydrateRequired)) {
      outcome = { ...outcome, rehydrateRequired: true };
      markStale(outcome, keys);
    }
    lastCommit = Object.freeze({
      operationId: outcome.operationId,
      ok: outcome.ok === true,
      reason: String(outcome.reason || ''),
      skipped: outcome.skipped === true,
    });
    notifySettled(outcome, keys, sequence);
    return outcome;
  }

  function fail(operationId, sequence, error, keys = []) {
    return settle(
      operationId,
      sequence,
      [],
      {
        ok: false,
        reason: 'commit-threw',
        error,
        dataPreserved: false,
      },
      keys,
    );
  }

  function refuse(operationId, sequence, reason, extra = {}) {
    return settle(operationId, sequence, [], {
      ok: false,
      reason,
      dataPreserved: true,
      ...extra,
    });
  }

  // Document binding of a commit, taken when the caller
  // issues it. An adapter with a selectable document (portfolio working
  // store) answers `commitBinding()`; an explicit `documentId` of the caller
  // wins. Adapters without binding get exactly `{ operationId }`.
  function bindingFor(options) {
    if (options && Object.hasOwn(options, 'documentId')) return { documentId: options.documentId };
    if (typeof adapter.commitBinding === 'function') return { documentId: adapter.commitBinding() };
    return null;
  }

  function run(cells, id, sequence, flags = {}) {
    // The document must not compose a write from a state it lost.
    if (stale) return refuse(id, sequence, REHYDRATE_REQUIRED);
    const keys = cells.map((cell) => cell.key);
    const blocked = protectionRefusal(keys);
    if (blocked) {
      return refuse(id, sequence, blocked.reason, { protectedKeys: blocked.protectedKeys });
    }
    let result;
    try {
      result = adapter.commit(cells, { operationId: id, ...flags });
    } catch (error) {
      return fail(id, sequence, error, keys);
    }
    if (!isThenable(result)) return settle(id, sequence, cells, result, keys);
    return Promise.resolve(result).then(
      (value) => settle(id, sequence, cells, value, keys),
      (error) => fail(id, sequence, error, keys),
    );
  }

  /**
   * Run `job` after every queued job (FIFO). Without a pending job it starts
   * synchronously, so a synchronous adapter is durable before the caller's
   * function returns. `counted` jobs are commits (lifecycle probe). A job
   * that throws or rejects settles through `onThrow` as a result object, so
   * the queue never rejects and later jobs still run.
   */
  function schedule(job, { counted = true, onThrow }) {
    const guarded = () => {
      try {
        const result = job();
        return isThenable(result) ? Promise.resolve(result).catch(onThrow) : result;
      } catch (error) {
        return onThrow(error);
      }
    };
    const outcome = queue ? queue.then(guarded, guarded) : guarded();
    if (!isThenable(outcome)) return Promise.resolve(outcome);
    if (counted) pendingCommits += 1;
    const tracked = Promise.resolve(outcome).finally(() => {
      if (counted) pendingCommits -= 1;
      if (queue === tracked) queue = null;
    });
    queue = tracked;
    return tracked;
  }

  /**
   * Commit cells (`[{ key, value }]`, `value: null` removes) as one unit.
   * A commit issued while another one is pending waits for it (FIFO).
   * `onlyChanged` (a rollback to known values) compares with the confirmed
   * document when the commit runs and writes only the differing cells; with
   * none it resolves `ok: true, unchanged: true` without an adapter commit.
   */
  function commit(cells, options = {}) {
    const {
      operationId = '',
      lifecycle = false,
      checkpoint = false,
      onlyChanged = false,
    } = options || {};
    touch();
    const id = operationId || createOperationId();
    const binding = bindingFor(options);
    // Include immediate validation refusals in submission order. They can
    // finish before an older queued write of the same key.
    sequenceCounter += 1;
    const sequence = sequenceCounter;
    const invalid = validateCells(cells);
    if (invalid) {
      return Promise.resolve({
        ok: false,
        reason: 'invalid-commit',
        error: invalid,
        operationId: id,
        dataPreserved: true,
      });
    }
    const batch = cells.map((cell) => ({ key: cell.key, value: cell.value }));
    // Adapter flags: lifecycle hand-over and explicit checkpoints.
    // Document binding travels with the flags to the adapter.
    const flags = {
      ...(lifecycle === true ? { lifecycle: true } : {}),
      ...(checkpoint === true ? { checkpoint: true } : {}),
      ...(binding || {}),
    };
    const job = () => {
      if (!onlyChanged) return run(batch, id, sequence, flags);
      if (stale) return refuse(id, sequence, REHYDRATE_REQUIRED);
      const changed = batch.filter((cell) => readCell(cell.key) !== cell.value);
      if (!changed.length) return settle(id, sequence, [], { ok: true, unchanged: true });
      return run(changed, id, sequence, flags);
    };
    return schedule(job, {
      onThrow: (error) =>
        fail(
          id,
          sequence,
          error,
          batch.map((cell) => cell.key),
        ),
    });
  }

  /**
   * Base of a read-modify-write: the confirmed cell parsed as a JSON object,
   * `{}` only for a missing cell. A stale store, a read failure, an unloaded
   * cell or a present cell that is not a JSON object is refused: an empty
   * base would overwrite the stored (possibly repairable) state.
   */
  function updateBase(key) {
    if (stale) return { ok: false, reason: REHYDRATE_REQUIRED };
    const cell = captureCell(key);
    if (!cell.ok) return { ok: false, reason: cell.reason, error: cell.error || null };
    if (cell.raw == null) return { ok: true, base: {}, missing: true };
    const base = parseWorkingCell(cell.raw, { fallback: null, objectOnly: true });
    if (!base) return { ok: false, reason: UPDATE_BASE_UNPARSEABLE, raw: cell.raw };
    return { ok: true, base, missing: false };
  }

  /**
   * Read-modify-write of one JSON-object cell as one commit:
   * `updater(base, { missing })` runs once every earlier commit settled and
   * receives the confirmed base. It returns the next plain object, `null` to
   * remove the cell, or `undefined` for no change (reported as skipped, never
   * as saved). The updater must be synchronous; `serialize` turns the object
   * into the raw cell (default JSON.stringify). `replaceUnparseableRaw` is
   * the raw of an unparseable cell the caller has already quarantined: only
   * while the confirmed cell is still exactly that raw does the updater get
   * an empty base to replace it; any other cell keeps the normal rules.
   */
  function commitUpdate(key, updater, options = {}) {
    const { operationId = '', serialize = JSON.stringify, replaceUnparseableRaw } = options || {};
    touch();
    const id = operationId || createOperationId();
    const binding = bindingFor(options);
    const invalidKey = validateCells([{ key, value: null }]);
    if (invalidKey || typeof updater !== 'function') {
      return Promise.resolve({
        ok: false,
        reason: 'invalid-update',
        error: invalidKey || new TypeError('commitUpdate needs a key and an updater function.'),
        operationId: id,
        dataPreserved: true,
      });
    }
    sequenceCounter += 1;
    const sequence = sequenceCounter;
    const job = () => {
      const blocked = protectionRefusal([key]);
      if (blocked) {
        return refuse(id, sequence, blocked.reason, { protectedKeys: blocked.protectedKeys });
      }
      let base = updateBase(key);
      if (
        !base.ok &&
        base.reason === UPDATE_BASE_UNPARSEABLE &&
        typeof replaceUnparseableRaw === 'string' &&
        base.raw === replaceUnparseableRaw
      ) {
        base = { ok: true, base: {}, missing: false };
      }
      if (!base.ok) {
        return refuse(id, sequence, base.reason, {
          ...(base.raw !== undefined ? { raw: base.raw } : {}),
          ...(base.error ? { error: base.error } : {}),
        });
      }
      let next;
      try {
        next = updater(base.base, { missing: base.missing });
      } catch (error) {
        return refuse(id, sequence, 'update-threw', { error });
      }
      if (next === undefined) return refuse(id, sequence, 'update-skipped', { skipped: true });
      if (next !== null && !isPlainObject(next)) {
        return refuse(id, sequence, 'invalid-update', {
          error: new TypeError('commitUpdate expects a plain object, null or undefined.'),
        });
      }
      let value = null;
      if (next !== null) {
        try {
          value = serialize(next);
        } catch (error) {
          return refuse(id, sequence, 'invalid-update', { error });
        }
        if (typeof value !== 'string') {
          return refuse(id, sequence, 'invalid-update', {
            error: new TypeError('commitUpdate serialize must return a string.'),
          });
        }
      }
      return run([{ key, value }], id, sequence, binding || {});
    };
    // A read-modify-write always settles asynchronously, also on a
    // synchronous adapter, so callers cannot rely on a synchronous result.
    return schedule(() => Promise.resolve().then(job), {
      onThrow: (error) => fail(id, sequence, error, [key]),
    });
  }

  /** Resolves once no commit is pending (read-modify-write callers). */
  function whenIdle() {
    return queue ? queue.then(() => whenIdle()) : Promise.resolve();
  }

  /**
   * Pin the confirmed head as a checkpoint after every earlier commit (
   * before a new analysis, an import, a restore, a reset or a delete). An
   * adapter without checkpoints answers `unsupported`, never "saved".
   */
  function checkpoint({ reason = '' } = {}) {
    touch();
    return schedule(
      async () => {
        if (unavailable) return { ok: false, reason: ASSESSMENT_ADAPTER_UNAVAILABLE };
        if (stale) {
          return { ok: false, reason: REHYDRATE_REQUIRED, dataPreserved: true };
        }
        if (typeof adapter.checkpoint !== 'function') {
          return { ok: true, unsupported: true, reason: String(reason || '') };
        }
        const result = await adapter.checkpoint();
        return result && typeof result === 'object'
          ? { ...result, checkpointReason: String(reason || '') }
          : { ok: false, reason: 'checkpoint-result-invalid' };
      },
      { counted: false, onThrow: (error) => ({ ok: false, reason: 'checkpoint-threw', error }) },
    );
  }

  function lifecycleProbe() {
    let state = 'ready';
    if (unavailable) state = 'unavailable';
    else if (stale) state = 'stale';
    else if (!workingDocument.isHydrated()) state = 'unhydrated';
    return Object.freeze({
      mode: adapter.kind,
      state,
      durability: adapter.durability || 'asynchronous',
      pendingCommits,
      submittedSequence: sequenceCounter,
      pending: pendingCommits > 0,
      hydrated: workingDocument.isHydrated(),
      rehydrateRequired: Boolean(stale),
      staleReason: stale ? stale.reason : '',
      // Affected keys of the stale state; null when they are not known.
      staleKeys: stale ? stale.keys : Object.freeze([]),
      lastCommit,
      // Head and in-flight operation of a caching adapter (no cell data).
      adapter: typeof adapter.describe === 'function' ? adapter.describe() : null,
    });
  }

  /**
   * Load the given cells into the AD after every pending commit; the only way
   * out of the stale state.
   */
  function hydrate(keys = [], { complete = false } = {}) {
    touch();
    return schedule(
      async () => {
        let loaded;
        try {
          loaded = await adapter.load(keys, complete === true ? { complete: true } : undefined);
        } catch (error) {
          return { ok: false, reason: 'load-failed', error };
        }
        if (!loaded?.ok) return { ok: false, reason: loaded?.reason || 'load-failed', loaded };
        // Only an adapter that confirms it delivered its whole document may
        // turn every other key into "known missing".
        const result = workingDocument.hydrate(loaded.cells, {
          keys,
          complete: complete === true && loaded.complete === true,
        });
        if (result.ok) stale = null;
        return {
          ...result,
          ...(Number.isSafeInteger(loaded.revision) ? { revision: loaded.revision } : {}),
          ...(typeof loaded.digest === 'string' ? { digest: loaded.digest } : {}),
        };
      },
      { counted: false, onThrow: (error) => ({ ok: false, reason: 'hydrate-failed', error }) },
    );
  }

  // The synchronous write surface is always refused (see file header). A
  // refusal is reported like a failed write: warned and passed to `onError`,
  // which must never escape the synchronous port.
  function reportRefusal(warnPrefix, onError) {
    const error = syncWriteRefusal(syncRefusalReason);
    if (warnPrefix) console.warn(warnPrefix, error);
    if (typeof onError === 'function') {
      try {
        onError(error);
      } catch {
        // Error reporting must never replace the refusal.
      }
    }
  }

  function writeCell(
    key,
    value,
    { warnPrefix = '[RKF] Storage write failed:', onError = null } = {},
  ) {
    touch();
    reportRefusal(warnPrefix, onError);
    return false;
  }

  function removeCell() {
    touch();
    reportRefusal('[RKF] Storage remove refused:', null);
    return false;
  }

  function restoreCell() {
    touch();
    return { ok: false, reason: syncRefusalReason };
  }

  function refusedCells(entries) {
    return Object.fromEntries(
      entries.map(([name]) => [name, { ok: false, reason: syncRefusalReason }]),
    );
  }

  function captureBaseline(entries) {
    touch();
    return {
      ok: false,
      reason: syncRefusalReason,
      error: syncWriteRefusal(syncRefusalReason),
      cells: refusedCells(entries),
    };
  }

  function rollbackBaseline(entries) {
    touch();
    return { ok: false, reason: syncRefusalReason, cells: refusedCells(entries) };
  }

  return Object.freeze({
    document: documentView,
    get mode() {
      return adapter.kind;
    },
    get used() {
      return used;
    },
    read(key) {
      touch();
      return readCell(key);
    },
    capture(key) {
      touch();
      return captureCell(key);
    },
    readJson(key, options) {
      touch();
      return parseWorkingCell(readCell(key), options);
    },
    commit,
    commitUpdate,
    whenIdle,
    checkpoint,
    hydrate,
    lifecycleProbe,
    /**
     * Protect a cell: until `unprotectKey`, every commit or read-modify-write
     * that would write it is refused with `reason` (`dataPreserved: true`).
     */
    protectKey(key, reason = 'cell-protected') {
      if (typeof key !== 'string' || !key) return false;
      protectedKeys.set(key, String(reason || 'cell-protected'));
      return true;
    },
    unprotectKey(key) {
      return protectedKeys.delete(key);
    },
    isProtected(key) {
      return protectedKeys.has(key);
    },
    /** Observe settled commits (`{ ok, keys, operationId, submissionSequence }`); returns an unsubscribe. */
    subscribeSettled(listener) {
      if (typeof listener !== 'function') return () => {};
      settledListeners.add(listener);
      return () => settledListeners.delete(listener);
    },
    writeCell,
    removeCell,
    restoreCell,
    captureBaseline,
    rollbackBaseline,
  });
}

let activeStore = null;

/**
 * Open (or return) the process-wide assessment store. Passing an adapter
 * installs it (the seam and the test hook); that is only possible before
 * the active store served its first access.
 *
 * Without an installed adapter the store fails closed: reads throw
 * `AssessmentStoreUnavailableError`, commits are refused with
 * `assessment-adapter-unavailable`, `lifecycleProbe` reports the state
 * `unavailable`. The boot installs the adapter explicitly before the first
 * access.
 */
export function openAssessmentStore({ adapter } = {}) {
  if (adapter) {
    if (activeStore?.used) {
      throw new Error('Assessment store is sealed; the adapter cannot be replaced after use.');
    }
    activeStore = createStore(adapter);
    return activeStore;
  }
  if (!activeStore) activeStore = createStore(createUnavailableAdapter());
  return activeStore;
}

export function commitWorkingDocument(cells, options) {
  return openAssessmentStore().commit(cells, options);
}

/** Pin the confirmed head as a checkpoint (see store). */
export function checkpointWorkingDocument(options) {
  return openAssessmentStore().checkpoint(options);
}

// Listeners for commits that were submitted without an awaiting caller
// (submitWorkingCells). The boot registers two: the visible
// refusal (persistence-error-ui) and the lifecycle, which keeps the refused
// cells unsaved (prompt, journal, marker). Together they make every refusal
// visible.
const commitFailureListeners = new Set();

export function subscribeWorkingCommitFailures(listener) {
  if (typeof listener !== 'function') return () => {};
  commitFailureListeners.add(listener);
  return () => commitFailureListeners.delete(listener);
}

function reportCommitFailure(result, meta) {
  if (!commitFailureListeners.size) {
    console.warn('[RKF] Assessment commit was not saved:', meta.source, result?.reason || result);
    return;
  }
  for (const listener of commitFailureListeners) {
    try {
      listener(result, meta);
    } catch {
      // A failing listener must not hide the failure from the others.
    }
  }
}

/**
 * Commit cells for a caller that cannot await. The commit joins the FIFO in call order; its result is returned as
 * a promise and every failure is reported to the commit-failure listeners
 * with its cells, so nothing is acknowledged as saved before `ok: true`. A
 * caller that awaits the result and reports it itself passes `report: false`.
 */
export function submitWorkingCells(
  cells,
  { source = 'working-cells', report = true, ...options } = {},
) {
  const pending = commitWorkingDocument(cells, options);
  const submissionSequence = openAssessmentStore().lifecycleProbe().submittedSequence;
  return pending.then((result) => {
    if (result?.ok !== true && report !== false) {
      const submitted = Array.isArray(cells)
        ? cells.map((cell) => ({ key: cell?.key, value: cell?.value ?? null }))
        : [];
      reportCommitFailure(result, { source, cells: submitted, submissionSequence });
    }
    return result;
  });
}

/**
 * Storage-shaped view of the working document for writers that take a
 * storage parameter (GDPR mirror and backups). Reads come from the working document, writes are submitted as
 * commits in call order (submitWorkingCells, failures reported). Until a
 * write settled the view returns the submitted value to its own caller
 * (read-your-writes), never to other readers of the document.
 */
export function createWorkingDocumentStorage({ source = 'working-document-storage' } = {}) {
  const overlay = new Map();
  const inflight = new Set();
  function submit(key, value, { report = true } = {}) {
    overlay.set(key, value);
    const pending = submitWorkingCells([{ key, value }], { source, report }).finally(() => {
      if (overlay.get(key) === value) overlay.delete(key);
      inflight.delete(pending);
    });
    inflight.add(pending);
    return pending;
  }
  return Object.freeze({
    getItem(key) {
      if (overlay.has(key)) return overlay.get(key);
      return readWorkingCell(key);
    },
    setItem(key, value) {
      void submit(String(key), String(value));
    },
    removeItem(key) {
      void submit(String(key), null);
    },
    /**
     * Submit one write and return its result promise. The caller awaits it
     * and shows the outcome itself (no commit-failure listener report).
     */
    settle(key, value) {
      return submit(String(key), value == null ? null : String(value), { report: false });
    },
    /** Results of every write still in flight: `ok` only if all confirmed. */
    async flush() {
      const results = await Promise.all([...inflight]);
      const failed = results.find((result) => result?.ok !== true);
      return failed ? { ok: false, reason: failed.reason, result: failed } : { ok: true };
    },
  });
}

// Source of the unsaved working state (registered by the analysis adapter): `hasPending()`, `captureUnsavedCells()` and
// `flush(reason)`, in a portfolio also `documentId()`, the document its cells belong to. The lifecycle (persistence/assessment-lifecycle.js) reads
// it at visibilitychange, before the writer is released and at beforeunload.
let workingStateSource = null;

export function registerWorkingStateSource(source) {
  workingStateSource = source && typeof source === 'object' ? source : null;
  return Boolean(workingStateSource);
}

export function getWorkingStateSource() {
  return workingStateSource;
}

// Lifecycle controller installed by the boot (writer binding, journal). Callers outside persistence only query it.
let assessmentLifecycle = null;

export function installAssessmentLifecycle(controller) {
  assessmentLifecycle = controller && typeof controller === 'object' ? controller : null;
  return Boolean(assessmentLifecycle);
}

export function getAssessmentLifecycle() {
  return assessmentLifecycle;
}

/** Read-modify-write of one JSON-object cell as one commit (see store). */
export function commitWorkingUpdate(key, updater, options) {
  return openAssessmentStore().commitUpdate(key, updater, options);
}

export function lifecycleProbe() {
  return openAssessmentStore().lifecycleProbe();
}

/**
 * Synchronous raw read of one working-window cell via the AD. It throws
 * before hydration (never mistake an unloaded document for an
 * empty one).
 */
export function readWorkingCell(key) {
  return openAssessmentStore().read(key);
}

/** Like `readWorkingCell`, but distinguishes a read failure from a missing cell. */
export function captureWorkingCell(key) {
  return openAssessmentStore().capture(key);
}

export function readWorkingJson(key, options) {
  return parseWorkingCell(openAssessmentStore().read(key), options);
}

/**
 * Assessment autosave blob as an object (`{}` when missing or
 * malformed). Display reads only: it collapses an unparseable cell into `{}`,
 * so it must never serve as the base of a read-modify-write; use
 * `captureWorkingAssessmentAutosave` or `commitWorkingUpdate` there.
 */
export function readWorkingAssessmentAutosave() {
  return readWorkingJson(AUTOSAVE_KEY, { fallback: {}, objectOnly: true });
}

export const AUTOSAVE_UNPARSEABLE = 'autosave-unparseable';

/**
 * Base of a read-modify-write on the autosave blob.
 * - `{ ok: true, blob: {}, missing: true }` only when the cell is missing,
 * - `{ ok: true, blob }` for a stored JSON object,
 * - `{ ok: false, reason }` for a read failure, an unhydrated document, or a
 *   present cell that is not a JSON object (`autosave-unparseable`, including
 *   an empty string, an array or a primitive). This result also carries the
 *   stored bytes as `raw` (diagnostics).
 * With `ok: false` the caller must not write a blob built from it: an empty
 * base would overwrite the stored (possibly repairable) state.
 */
export function captureWorkingAssessmentAutosave() {
  const cell = captureWorkingCell(AUTOSAVE_KEY);
  if (!cell.ok) return { ok: false, reason: cell.reason, error: cell.error || null };
  if (cell.raw == null) return { ok: true, blob: {}, missing: true };
  const blob = parseWorkingCell(cell.raw, { fallback: null, objectOnly: true });
  if (!blob) return { ok: false, reason: AUTOSAVE_UNPARSEABLE, error: null, raw: cell.raw };
  return { ok: true, blob };
}

// Synchronous write surface of the port (always refused, see file header).
export function writeWorkingCell(key, value, options) {
  return openAssessmentStore().writeCell(key, value, options);
}

export function removeWorkingCell(key) {
  return openAssessmentStore().removeCell(key);
}

export function restoreWorkingCell(key, raw, options) {
  return openAssessmentStore().restoreCell(key, raw, options);
}

export function captureWorkingBaseline(entries) {
  return openAssessmentStore().captureBaseline(entries);
}

export function rollbackWorkingBaseline(entries, baselineCells) {
  return openAssessmentStore().rollbackBaseline(entries, baselineCells);
}

/** Test hook: drop the active store so the next access opens a fresh one. */
export function resetAssessmentStoreForTests() {
  // Production bundles keep the installed store; Vite folds this to `true`.
  if (import.meta.env?.PROD === true) return;
  activeStore = null;
}
