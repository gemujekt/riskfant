/** Storage status of the assessment repository.
 *
 * Three independent readings; assessment pressure follows the storage authority:
 *   origin        navigator.storage.estimate(): usage and quota of the whole
 *                 origin. Under file:// every local HTML file of the browser
 *                 profile shares it, so the UI labels it origin-wide.
 *   repository    byte sum of this build's scope in the assessment database:
 *                 the current head revisions and every retained record. Read
 *                 only; an absent database is never created (allowUpgrade:
 *                 false). What its absence means depends on the storage
 *                 authority marker (CUTOVER_STATE): without a marker no
 *                 repository has been published yet, which is expected; with
 *                 a confirmed marker the assessments are missing (evicted or
 *                 cleared by the browser), which is red.
 *                 The byte sum is a logical size (UTF-8 JSON of key and
 *                 value), not the bytes the engine writes to disk: engines
 *                 store structured clones, partly UTF-16 and compressed.
 *   localStorage  the write probe of core/storage-budget.js. It covers the
 *                 settings, the writer lease and the authority marker. Its
 *                 separate quota does not limit confirmed IndexedDB
 *                 assessments and remains informational.
 *
 * `unknown` is never green for an assessment-authoritative reading: a
 * missing origin/repository reading lowers the combined level to unknown
 * unless another such reading is already worse. Without a confirmed marker
 * the localStorage reading also counts towards the combined level.
 * Loaded on demand (dynamic import).
 */
import { createIndexedDbConnection, classifyPersistenceError } from './indexed-db.js';
import { PRESSURE, REFERENCE_ASSESSMENT_BYTES, assessPressure } from '../storage-budget.js';

/** Document bound (REPOSITORY_DOCUMENT_LIMITS.fileBytes, pinned by
 * A test). Repository modules are loaded on demand. */
export const REPOSITORY_DOCUMENT_BYTES = 24 * 1024 * 1024;
/** A document at the document bound can be written twice (new revision next to the
 * retained one) before the origin quota becomes the limiting factor. */
export const ORIGIN_GREEN_FREE_BYTES = 2 * REPOSITORY_DOCUMENT_BYTES;
/** Below one reference assessment only small changes still fit. */
export const ORIGIN_AMBER_FREE_BYTES = REFERENCE_ASSESSMENT_BYTES;

const MEASURE_TIMEOUT_MS = 60_000;
const SCOPE_STORES = Object.freeze([
  'heads',
  'revisions',
  'meta',
  'operations',
  'migration-staging',
]);
const SEVERITY = Object.freeze({
  [PRESSURE.GREEN]: 0,
  [PRESSURE.UNKNOWN]: 1,
  [PRESSURE.AMBER]: 2,
  [PRESSURE.RED]: 3,
});

/** State of the storage authority marker. */
export const CUTOVER_STATE = Object.freeze({
  /** No marker ('absent'): no repository has been published yet. */
  NONE: 'none',
  /** Marker with state 'indexeddb': the repository is the only authority. */
  COMMITTED: 'committed',
  /** Marker present but not confirmed ('prepared'): publication in progress. */
  PENDING: 'pending',
  /** Marker unreadable or not supplied: never treated as "before". */
  UNKNOWN: 'unknown',
});

/** Save failures for which freeing space is not a remedy (no removal offer):
 * an aborted transaction and the other-tab classes
 * (persistence-error-ui.js OTHER_TAB_REASONS: 'writer-conflict', 'superseded'). */
export const NO_REMOVAL_FAILURE_REASONS = Object.freeze([
  'aborted',
  'writer-conflict',
  'superseded',
]);

/** Why the dialog offers no removal of localStorage rows. */
export const REMOVAL_BLOCK = Object.freeze({
  FAILURE: 'failure',
  CUTOVER: 'cutover',
});

/**
 * The one removal decision of the storage dialog (the dialog's rows and the
 * status section's note derive from it):
 *   - a failure class that freeing space cannot solve: no removal;
 *   - any authority other than "no marker" (publication pending, confirmed or
 *     unreadable, also an unknown state): assessment rows in localStorage are
 *     never offered for removal (fail closed).
 * @returns {{ offered: boolean, blockedBy: string|null }}
 */
export function removalDecision(failureReason, cutoverState) {
  if (NO_REMOVAL_FAILURE_REASONS.includes(failureReason))
    return { offered: false, blockedBy: REMOVAL_BLOCK.FAILURE };
  if (cutoverState !== CUTOVER_STATE.NONE)
    return { offered: false, blockedBy: REMOVAL_BLOCK.CUTOVER };
  return { offered: true, blockedBy: null };
}

export function isRemovalOffered(failureReason, cutoverState) {
  return removalDecision(failureReason, cutoverState).offered;
}

/** Maps a readOfflineStorageAuthority() result to a CUTOVER_STATE. */
export function describeCutoverState(authority) {
  if (!authority || authority.ok !== true) return CUTOVER_STATE.UNKNOWN;
  if (authority.authority === 'absent') return CUTOVER_STATE.NONE;
  if (authority.authority !== 'repository') return CUTOVER_STATE.UNKNOWN;
  if (authority.record?.state === 'indexeddb') return CUTOVER_STATE.COMMITTED;
  if (authority.record?.state === 'prepared') return CUTOVER_STATE.PENDING;
  return CUTOVER_STATE.UNKNOWN;
}

/**
 * Traffic light of the repository reading. An absent database is green only
 * without a marker; with a confirmed marker the assessments are missing (red);
 * with an unclear authority it is unknown, never green.
 */
export function classifyRepositoryReading(repository, cutover = CUTOVER_STATE.UNKNOWN) {
  if (repository?.ok !== true) return PRESSURE.UNKNOWN;
  if (repository.present === true) return PRESSURE.GREEN;
  if (cutover === CUTOVER_STATE.NONE) return PRESSURE.GREEN;
  if (cutover === CUTOVER_STATE.COMMITTED) return PRESSURE.RED;
  return PRESSURE.UNKNOWN;
}

/** Worst level wins; unknown outranks green, never the other way round. */
export function combinePressureLevels(levels) {
  let worst = PRESSURE.GREEN;
  let seen = false;
  for (const level of levels || []) {
    const normalized = Object.prototype.hasOwnProperty.call(SEVERITY, level)
      ? level
      : PRESSURE.UNKNOWN;
    seen = true;
    if (SEVERITY[normalized] > SEVERITY[worst]) worst = normalized;
  }
  return seen ? worst : PRESSURE.UNKNOWN;
}

/** Traffic light of the origin quota from an estimate() result. */
export function classifyOriginEstimate(estimate) {
  const usage = estimate?.usage;
  const quota = estimate?.quota;
  if (!Number.isFinite(usage) || !Number.isFinite(quota) || usage < 0 || quota <= 0)
    return PRESSURE.UNKNOWN;
  const free = quota - usage;
  if (free >= ORIGIN_GREEN_FREE_BYTES) return PRESSURE.GREEN;
  if (free >= ORIGIN_AMBER_FREE_BYTES) return PRESSURE.AMBER;
  return PRESSURE.RED;
}

let encoder = null;

/** UTF-8 length of a string (the structured-clone size of ASCII content). */
export function utf8Bytes(text) {
  const value = String(text ?? '');
  try {
    encoder ||= new TextEncoder();
    return encoder.encode(value).byteLength;
  } catch {
    let bytes = 0;
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length) {
        const next = value.charCodeAt(index + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          index += 1;
        } else bytes += 3;
      } else bytes += 3;
    }
    return bytes;
  }
}

/** Serialised size of one stored record (key and value). */
export function recordBytes(key, value) {
  let serialised = '';
  try {
    serialised = JSON.stringify(value) ?? '';
  } catch {
    serialised = '';
  }
  let keyText = '';
  try {
    keyText = JSON.stringify(key) ?? '';
  } catch {
    keyText = '';
  }
  return utf8Bytes(serialised) + utf8Bytes(keyText);
}

/** Records per short readonly transaction of the byte sum. */
export const MEASURE_BATCH_RECORDS = 32;
/** Serialised bytes after which a batch ends early (large documents). */
export const MEASURE_BATCH_BYTES = 2 * 1024 * 1024;

function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Byte sum of one scope in the assessment database, read only.
 * `headBytes` covers the current revision of every document, `totalBytes`
 * every record of the scope (retained revisions, checkpoints, receipts,
 * format, migration and staging records).
 *
 * The scan never holds one long transaction: it reads one
 * store at a time in short readonly transactions of at most
 * MEASURE_BATCH_RECORDS records or MEASURE_BATCH_BYTES serialised bytes and
 * yields to the event loop between them, so a waiting readwrite transaction
 * (autosave, retry, writer lease) runs after at most one batch. Because the
 * records may change between batches, the sum is a near-point-in-time
 * logical size, which is all the display claims. `signal.aborted` ends the
 * scan between batches (`measure-aborted`).
 * @returns {Promise<{ ok: boolean, present?: boolean, headBytes?: number,
 *   totalBytes?: number, documents?: number, batches?: number, reason?: string }>}
 */
export async function measureRepositoryUsage({
  scope,
  connectionOptions = {},
  signal = null,
  batchRecords = MEASURE_BATCH_RECORDS,
  batchBytes = MEASURE_BATCH_BYTES,
  yieldBetweenBatches = nextTask,
} = {}) {
  const { ASSESSMENT_DATABASE_NAME, ASSESSMENT_DATABASE_VERSION, assessmentScopeKey } =
    await import('./assessment-repository.js');
  let scopeKey;
  try {
    scopeKey = assessmentScopeKey(scope);
  } catch {
    return { ok: false, reason: 'scope-required' };
  }
  const connection = createIndexedDbConnection({
    timeoutMs: MEASURE_TIMEOUT_MS,
    ...connectionOptions,
    name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
    version: ASSESSMENT_DATABASE_VERSION,
    allowUpgrade: false,
    upgrade() {},
  });
  try {
    const db = await connection.open();
    const stores = SCOPE_STORES.filter((name) => db.objectStoreNames.contains(name));
    if (!stores.includes('heads') || !stores.includes('revisions'))
      return { ok: false, reason: 'schema-unsupported' };
    const heads = new Map();
    const totals = { headBytes: 0, totalBytes: 0, documents: 0 };
    const upper = [scopeKey, []];
    const recordLimit = Math.max(1, Number(batchRecords) || MEASURE_BATCH_RECORDS);
    const byteLimit = Math.max(1, Number(batchBytes) || MEASURE_BATCH_BYTES);
    let batches = 0;
    const readBatch = async (store, after) => {
      let capturedError = null;
      try {
        return await connection.transaction([store], 'readonly', (tx, done) => {
          const range =
            after === undefined
              ? IDBKeyRange.bound([scopeKey], upper)
              : IDBKeyRange.bound(after, upper, true, false);
          const request = tx.objectStore(store).openCursor(range);
          let count = 0;
          let bytesInBatch = 0;
          let last;
          request.onsuccess = () => {
            try {
              const cursor = request.result;
              if (!cursor) {
                done({ complete: true, last });
                return;
              }
              const key = cursor.primaryKey;
              const bytes = recordBytes(key, cursor.value);
              totals.totalBytes += bytes;
              if (store === 'heads' && Array.isArray(key) && typeof key[1] === 'string') {
                totals.documents += 1;
                if (Number.isSafeInteger(cursor.value?.revision))
                  heads.set(key[1], cursor.value.revision);
              } else if (
                store === 'revisions' &&
                Array.isArray(key) &&
                heads.get(key[1]) === key[2]
              ) {
                totals.headBytes += bytes;
              }
              last = key;
              count += 1;
              bytesInBatch += bytes;
              // End the transaction early; the next batch continues after
              // `last` in a new one, so writers wait for one batch at most.
              if (count >= recordLimit || bytesInBatch >= byteLimit) {
                done({ complete: false, last });
                return;
              }
              cursor.continue();
            } catch (error) {
              capturedError = error;
              tx.abort();
            }
          };
        });
      } catch (error) {
        throw capturedError || error;
      }
    };
    // Heads first: the revision scan needs the head revision of each document.
    const queue = ['heads', ...stores.filter((name) => name !== 'heads')];
    for (const store of queue) {
      let after;
      for (;;) {
        if (signal?.aborted) return { ok: false, reason: 'measure-aborted' };
        const batch = await readBatch(store, after);
        batches += 1;
        if (batch.complete) break;
        after = batch.last;
        await yieldBetweenBatches();
      }
    }
    return { ok: true, present: true, ...totals, batches };
  } catch (error) {
    const reason = classifyPersistenceError(error);
    // An absent database is reported as such; whether that is expected or
    // lost data decides classifyRepositoryReading().
    if (reason === 'database-missing')
      return { ok: true, present: false, headBytes: 0, totalBytes: 0, documents: 0 };
    return { ok: false, reason };
  } finally {
    connection.close();
  }
}

/**
 * Presence of the assessment database only, for proactive notices: opens
 * without upgrade and reads nothing (no byte sum, no cursor). Same meaning of
 * `present` as measureRepositoryUsage().
 * @returns {Promise<{ ok: boolean, present?: boolean, reason?: string }>}
 */
export async function probeRepositoryPresence({ scope, connectionOptions = {} } = {}) {
  const { ASSESSMENT_DATABASE_NAME, ASSESSMENT_DATABASE_VERSION, assessmentScopeKey } =
    await import('./assessment-repository.js');
  try {
    assessmentScopeKey(scope);
  } catch {
    return { ok: false, reason: 'scope-required' };
  }
  const connection = createIndexedDbConnection({
    timeoutMs: MEASURE_TIMEOUT_MS,
    ...connectionOptions,
    name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
    version: ASSESSMENT_DATABASE_VERSION,
    allowUpgrade: false,
    upgrade() {},
  });
  try {
    await connection.open();
    return { ok: true, present: true };
  } catch (error) {
    const reason = classifyPersistenceError(error);
    if (reason === 'database-missing') return { ok: true, present: false };
    return { ok: false, reason };
  } finally {
    connection.close();
  }
}

async function readEstimate(storage) {
  if (typeof storage?.estimate !== 'function') return { ok: false, reason: 'estimate-unsupported' };
  try {
    const estimate = await storage.estimate();
    const usage = estimate?.usage;
    const quota = estimate?.quota;
    const level = classifyOriginEstimate(estimate);
    return {
      ok: level !== PRESSURE.UNKNOWN,
      usage: Number.isFinite(usage) ? usage : null,
      quota: Number.isFinite(quota) ? quota : null,
      level,
      ...(level === PRESSURE.UNKNOWN ? { reason: 'estimate-invalid' } : {}),
    };
  } catch (error) {
    return { ok: false, reason: error?.name || 'estimate-failed' };
  }
}

async function readPersisted(storage) {
  if (typeof storage?.persisted !== 'function') return null;
  try {
    const value = await storage.persisted();
    return typeof value === 'boolean' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Collects the storage status.
 * @param {{ cutover?: string }} options cutover: CUTOVER_STATE of the
 *   authority marker; without it an absent database is unknown, never green.
 * @returns {Promise<{ level: string, origin: object, repository: object,
 *   localStorage: { level: string, usedBytes: number }, persisted: boolean|null,
 *   cutover: string }>}
 */
export async function collectIndexedDbStorageStatus({
  scope,
  cutover = CUTOVER_STATE.UNKNOWN,
  storage = globalThis.navigator?.storage,
  measureRepository = measureRepositoryUsage,
  localPressure = () => assessPressure({ force: true }),
} = {}) {
  const [origin, repository, persisted] = await Promise.all([
    readEstimate(storage),
    scope
      ? Promise.resolve()
          .then(() => measureRepository({ scope }))
          .catch((error) => ({ ok: false, reason: error?.name || 'measure-failed' }))
      : Promise.resolve({ ok: false, reason: 'scope-required' }),
    readPersisted(storage),
  ]);
  let local;
  try {
    local = localPressure();
  } catch {
    local = { level: PRESSURE.UNKNOWN, usedBytes: 0 };
  }
  const localStorageStatus = {
    level: local?.level || PRESSURE.UNKNOWN,
    usedBytes: Number(local?.usedBytes) || 0,
  };
  const cutoverState = Object.values(CUTOVER_STATE).includes(cutover)
    ? cutover
    : CUTOVER_STATE.UNKNOWN;
  const reading = repository || { ok: false, reason: 'measure-failed' };
  const repositoryLevel = classifyRepositoryReading(reading, cutoverState);
  return {
    level: combinePressureLevels([
      origin.level || PRESSURE.UNKNOWN,
      repositoryLevel,
      // With a confirmed marker the assessments live in IndexedDB only; the
      // separate localStorage quota must not announce that healthy
      // assessment storage is full.
      ...(cutoverState === CUTOVER_STATE.COMMITTED ? [] : [localStorageStatus.level]),
    ]),
    origin,
    repository: {
      ...reading,
      level: repositoryLevel,
      ...(reading.ok === true && reading.present !== true
        ? { missingAfterCutover: cutoverState === CUTOVER_STATE.COMMITTED }
        : {}),
    },
    localStorage: localStorageStatus,
    persisted,
    cutover: cutoverState,
  };
}
