/** Canonical asynchronous assessment storage. No DOM, localStorage fallback,
 * network, authentication or build profile state. Scope is supplied by the owning
 * storage adapter; scope separation is NOT an authorization boundary.
 *
 * Data, hashes and domain validation are prepared before opening a transaction.
 * Heads, revisions, checkpoints and operation receipts commit together. The
 * browser transaction completion is the only successful-write boundary.
 *
 * Only the first-start publication may create or upgrade the database
 * (allowUpgrade, portfolio-first-start.js). Every
 * other open is read-only with respect to the schema, so an evicted or older
 * database is never recreated as an apparently empty authority.
 */
import { PersistenceError, classifyPersistenceError } from './indexed-db.js';
import {
  createRepositoryConnection,
  payloadTimeoutMs,
  REPOSITORY_LEASE_MS as LEASE_MS,
} from './repository-connection.js';
import { canonicalHash, canonicalStringify } from '../../export/integrity.js';
import { isJsonRecord } from '../recovery/validation.js';
import { REPOSITORY_IDENTITY_KEY, validRepositoryIdentity } from './repository-identity.js';
import { randomUuidV4OrNull } from '../../utils/random-uuid.js';
import {
  createRepositoryMigration,
  validMigrationRecord,
  MIGRATION_STORE,
} from './repository-migration.js';
import {
  RESERVED_DOCUMENT_IDS,
  isReservedDocumentId,
  formatReadable,
  formatWritable,
  validRepositoryFormat,
  currentRepositoryFormat,
  parseRepositoryDocument,
} from './repository-format.js';
import { RISKFANT_STORAGE_PARTITION_ID, storagePartitionName } from '../storage-partition.js';
import { createRepositoryBatch } from './repository-batch.js';

export {
  REPOSITORY_FORMAT_VERSION,
  REPOSITORY_MIN_READER_VERSION,
  REPOSITORY_DOCUMENT_LIMITS,
  RESERVED_DOCUMENT_IDS,
  isReservedDocumentId,
  parseRepositoryDocument,
} from './repository-format.js';

// The storage partition owns its own database (core/storage-partition.js).
export const CANONICAL_ASSESSMENT_DATABASE_NAME = 'riskfant-assessments';
export const ASSESSMENT_DATABASE_NAME = storagePartitionName(
  CANONICAL_ASSESSMENT_DATABASE_NAME,
  RISKFANT_STORAGE_PARTITION_ID,
);
export const ASSESSMENT_DATABASE_VERSION = 1;
const STORES = ['heads', 'revisions', 'meta', 'operations'];
const RECENT_REVISIONS = 3;
const MAX_CHECKPOINTS = 16;
const RECENT_OPERATIONS = 64;
/** Receipts of an operation are kept until this many later operations of the
 * same document were committed; older receipts are pruned. */
export const REPOSITORY_RECENT_OPERATIONS = RECENT_OPERATIONS;
// Revision 1 of a migrated document is the migration original: it is pinned
// as a checkpoint, is the evidence verified by a repeated migration and is
// never pruned. A document created by its first saveRevision has no such
// original; its revision 1 is an ordinary rolling revision.
const PROTECTED_REVISION = 1;
// Explicit, atomic denials leave the previous state untouched.
const VERIFIED_FAILURES = ['quota', 'conflict', 'writer-conflict', 'aborted', 'invalid-data'];

function identifier(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 512 &&
    !/[\u0000-\u001f]/u.test(value)
  );
}

/** Stable across application versions. Workspace ids are explicit (not a
 * pathname). No token or credential belongs in this object or any database
 * record.
 */
export function assessmentScopeKey(scope) {
  if (
    !isJsonRecord(scope) ||
    scope.mode !== 'offline' ||
    !identifier(scope.product) ||
    !identifier(scope.workspace)
  ) {
    throw new PersistenceError('scope-required');
  }
  return JSON.stringify(['offline', scope.product, scope.workspace]);
}

function fail(reason, phase, details = {}) {
  return { ok: false, reason, phase, ...details };
}

function denial(reason) {
  const error = new PersistenceError(reason);
  error.explicit = true;
  return error;
}

function validHead(head, scope, id) {
  return (
    isJsonRecord(head) &&
    head.scope === scope &&
    head.id === id &&
    Number.isSafeInteger(head.revision) &&
    head.revision > 0 &&
    /^sha256:[a-f0-9]{64}$/u.test(head.digest) &&
    Array.isArray(head.recent) &&
    head.recent.length <= RECENT_REVISIONS &&
    Array.isArray(head.checkpoints) &&
    head.checkpoints.length <= MAX_CHECKPOINTS &&
    [...head.recent, ...head.checkpoints].every(
      (rev) => Number.isSafeInteger(rev) && rev > 0 && rev <= head.revision,
    ) &&
    // The head revision itself must be retained; otherwise a load could not
    // tell an unreadable head from a missing document.
    [...head.recent, ...head.checkpoints].includes(head.revision) &&
    Array.isArray(head.operations) &&
    head.operations.length <= RECENT_OPERATIONS &&
    (head.protected === undefined ||
      (Number.isSafeInteger(head.protected) &&
        head.protected > 0 &&
        head.protected <= head.revision))
  );
}

/** Add a checkpoint and prune the oldest unprotected ones beyond the bound.
 * Pruning replaces a hard checkpoint limit: session checkpoints must never
 * make later saves fail. The migration original always survives; after a
 * history compaction (repository-batch.js) the compacted head is the
 * protected base instead (`head.protected`).
 */
export function addCheckpoint(checkpoints, revision, protectedRevision = PROTECTED_REVISION) {
  const next = checkpoints.includes(revision) ? checkpoints.slice() : [...checkpoints, revision];
  next.sort((a, b) => a - b);
  const pruned = [];
  while (next.length > MAX_CHECKPOINTS) {
    const index = next.findIndex((rev) => rev !== protectedRevision);
    pruned.push(...next.splice(index, 1));
  }
  return { checkpoints: next, pruned };
}

/** Protected base revision of a head (history compaction), default 1. */
export function protectedRevisionOf(head) {
  return Number.isSafeInteger(head?.protected) && head.protected > 0
    ? head.protected
    : PROTECTED_REVISION;
}

/** The `protected` field carried over to the next head record, if any. */
function protectedField(head) {
  return Number.isSafeInteger(head?.protected) && head.protected > 0
    ? { protected: head.protected }
    : {};
}

export function createAssessmentRepository({
  scope,
  writerId,
  validate,
  validators = {},
  now = () => Date.now(),
  allowUpgrade = false,
  connectionOptions = {},
} = {}) {
  const scopeKey = assessmentScopeKey(scope);
  if (!identifier(writerId) || typeof validate !== 'function' || !isJsonRecord(validators))
    throw new PersistenceError('repository-contract-required');
  let fence = null;
  const restorePlans = new WeakMap();
  const connection = createRepositoryConnection({
    ...connectionOptions,
    name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
    version: ASSESSMENT_DATABASE_VERSION,
    allowUpgrade: allowUpgrade === true,
    // Only the first start creates the database (version 1, every store).
    upgrade(db) {
      for (const store of STORES) {
        if (db.objectStoreNames.contains(store)) continue;
        const created = db.createObjectStore(store);
        if (store === 'heads') created.createIndex('scope', 'scope');
      }
      if (!db.objectStoreNames.contains(MIGRATION_STORE)) db.createObjectStore(MIGRATION_STORE);
    },
  });
  const leaseKey = [scopeKey, 'writer'];
  const formatKey = [scopeKey, 'format'];
  const key = (id) => [scopeKey, id];
  const revKey = (id, revision) => [scopeKey, id, revision];
  const opKey = (id, operationId) => [scopeKey, id, operationId];

  /** Validator dispatch by document id. Reserved documents (registry, systems,
   * control library) never fall back to the assessment validator.
   */
  function validatorFor(id) {
    if (!isReservedDocumentId(id)) return validate;
    return RESERVED_DOCUMENT_IDS.includes(id) && typeof validators[id] === 'function'
      ? validators[id]
      : null;
  }

  async function safely(phase, action) {
    try {
      return await action();
    } catch (error) {
      const reason = classifyPersistenceError(error);
      return fail(reason, phase, {
        error,
        // An exception after an indeterminate completion must never be called
        // a verified rollback. Explicit abort/constraint failures are atomic.
        preservation:
          error?.explicit === true || VERIFIED_FAILURES.includes(reason) ? 'verified' : 'unknown',
      });
    }
  }

  /**
   * Take the writer lease. The same owner keeps its fence while its lease is
   * valid, unless `bumpFence` asks for a new one: a page that adopted the
   * identity of the previous page must be distinguishable from it.
   */
  async function acquireWriter({ bumpFence = false, takeOver = false } = {}) {
    return safely('lease', async () => {
      // randomUUID() or, outside a secure context, getRandomValues().
      const candidateIdentity = { schema: 1, id: randomUuidV4OrNull() };
      if (!validRepositoryIdentity(candidateIdentity))
        throw new PersistenceError('repository-identity-unavailable');
      const result = await connection.transaction('meta', 'readwrite', (tx, done) => {
        const store = tx.objectStore('meta');
        const request = store.get(leaseKey);
        const identity = store.get(REPOSITORY_IDENTITY_KEY);
        let read = 0;
        const commit = () => {
          if (++read !== 2) return;
          if (identity.result !== undefined && !validRepositoryIdentity(identity.result)) {
            done(fail('repository-identity-corrupt', 'lease'));
            return;
          }
          const previous = request.result;
          const time = now();
          if (
            previous &&
            (!identifier(previous.owner) ||
              !Number.isSafeInteger(previous.fence) ||
              previous.fence < 1 ||
              !Number.isFinite(previous.expiresAt))
          ) {
            done(fail('corrupt', 'lease'));
            return;
          }
          // `takeOver`: the page of the previous holder is gone (its tab gave up the single writer),
          // only its lease is left. The new fence refuses a late commit of that page.
          if (
            previous &&
            previous.owner !== writerId &&
            previous.expiresAt > time &&
            takeOver !== true
          ) {
            done(fail('writer-conflict', 'lease', { expiresAt: previous.expiresAt }));
            return;
          }
          const nextFence =
            previous?.owner === writerId && previous.expiresAt > time && bumpFence !== true
              ? previous.fence
              : (previous?.fence || 0) + 1;
          if (identity.result === undefined) store.add(candidateIdentity, REPOSITORY_IDENTITY_KEY);
          store.put({ owner: writerId, fence: nextFence, expiresAt: time + LEASE_MS }, leaseKey);
          // The previous holder lets the caller prove writer continuity (an
          // emergency journal is only replayed when no other writer held the
          // lease in between).
          done({
            ok: true,
            fence: nextFence,
            expiresAt: time + LEASE_MS,
            previous: previous
              ? { owner: previous.owner, fence: previous.fence, expiresAt: previous.expiresAt }
              : null,
          });
        };
        request.onsuccess = commit;
        identity.onsuccess = commit;
      });
      if (result.ok) fence = result.fence;
      return result;
    });
  }

  /** Extend the lease only while this writer still holds it with the same
   * fence. Never takes a lease over: a lost or expired lease is reported as
   * `writer-conflict` and must be acquired again (acquireWriter).
   */
  async function renewWriter() {
    const held = fence;
    if (held === null) return fail('writer-conflict', 'lease', { preservation: 'verified' });
    return safely('lease', () =>
      connection.transaction('meta', 'readwrite', (tx, done) => {
        const store = tx.objectStore('meta');
        const request = store.get(leaseKey);
        request.onsuccess = () => {
          const lease = request.result;
          const time = now();
          if (
            !lease ||
            lease.owner !== writerId ||
            lease.fence !== held ||
            !Number.isFinite(lease.expiresAt) ||
            lease.expiresAt <= time
          ) {
            done(
              fail('writer-conflict', 'lease', {
                preservation: 'verified',
                expiresAt: Number.isFinite(lease?.expiresAt) ? lease.expiresAt : null,
                foreign: Boolean(lease && (lease.owner !== writerId || lease.fence !== held)),
              }),
            );
            return;
          }
          store.put({ ...lease, expiresAt: time + LEASE_MS }, leaseKey);
          done({ ok: true, fence: held, expiresAt: time + LEASE_MS });
        };
      }),
    );
  }

  async function getRepositoryIdentity() {
    return safely('identity', () =>
      connection.transaction('meta', 'readonly', (tx, done) => {
        const request = tx.objectStore('meta').get(REPOSITORY_IDENTITY_KEY);
        request.onsuccess = () =>
          done(
            validRepositoryIdentity(request.result)
              ? { ok: true, id: request.result.id }
              : fail(
                  request.result === undefined
                    ? 'repository-identity-missing'
                    : 'repository-identity-corrupt',
                  'identity',
                ),
          );
      }),
    );
  }

  async function releaseWriter() {
    const releasedFence = fence;
    fence = null;
    return safely('lease', () =>
      connection.transaction('meta', 'readwrite', (tx, done) => {
        const store = tx.objectStore('meta');
        const request = store.get(leaseKey);
        request.onsuccess = () => {
          const lease = request.result;
          if (lease?.owner === writerId && lease.fence === releasedFence) {
            // Keep the monotonically increasing fence. Deletion would allow ABA.
            store.put({ ...lease, expiresAt: 0 }, leaseKey);
          }
          done({ ok: true });
        };
      }),
    );
  }

  async function getFormat() {
    return safely('read', () =>
      connection.transaction('meta', 'readonly', (tx, done) => {
        const request = tx.objectStore('meta').get(formatKey);
        request.onsuccess = () => {
          const format = request.result;
          if (format !== undefined && !validRepositoryFormat(format)) done(fail('corrupt', 'read'));
          else
            done({
              ok: true,
              format: format === undefined ? null : { ...format },
              readable: formatReadable(format),
              writable: formatWritable(format),
            });
        };
      }),
    );
  }

  async function load(id, { revision } = {}) {
    if (!identifier(id)) return fail('invalid-id', 'read');
    const check = validatorFor(id);
    if (!check) return fail('reserved-validator-required', 'read');
    return safely('read', async () => {
      const captured = await connection.transaction(
        ['heads', 'revisions', 'meta'],
        'readonly',
        (tx, done) => {
          const formatRequest = tx.objectStore('meta').get(formatKey);
          formatRequest.onsuccess = () => {
            const format = formatRequest.result;
            if (format !== undefined && !validRepositoryFormat(format)) {
              done(fail('corrupt', 'read'));
              return;
            }
            // A newer format declares whether this reader may still read it.
            if (!formatReadable(format)) {
              done(fail('format-newer', 'read', { preservation: 'verified' }));
              return;
            }
            const request = tx.objectStore('heads').get(key(id));
            request.onsuccess = () => {
              const head = request.result;
              if (!head) {
                done(fail('missing', 'read'));
                return;
              }
              if (!validHead(head, scopeKey, id)) {
                done(fail('corrupt', 'read'));
                return;
              }
              const selected = revision ?? head.revision;
              if (![...head.recent, ...head.checkpoints].includes(selected)) {
                done(fail('missing', 'read'));
                return;
              }
              const document = tx.objectStore('revisions').get(revKey(id, selected));
              document.onsuccess = () =>
                done({ ok: true, head, document: document.result, selected });
            };
          };
        },
      );
      if (!captured.ok) return captured;
      const { head, document, selected } = captured;
      if (
        !document ||
        document.revision !== selected ||
        document.id !== id ||
        document.scope !== scopeKey
      )
        return fail('corrupt', 'read');
      const bounded = parseRepositoryDocument(document.content);
      if (
        !bounded.ok ||
        !isJsonRecord(bounded.value) ||
        !isJsonRecord(bounded.value.snapshot) ||
        !isJsonRecord(bounded.value.metadata)
      )
        return fail('corrupt', 'read');
      const digest = await canonicalHash(bounded.value);
      if (digest !== document.digest || (selected === head.revision && digest !== head.digest))
        return fail('corrupt', 'read');
      const checked = await check(bounded.value.snapshot);
      if (!checked?.ok) return fail('corrupt', 'read', { details: checked?.reason });
      return {
        ok: true,
        id,
        revision: selected,
        currentRevision: head.revision,
        digest,
        ...bounded.value,
        checkpoints: head.checkpoints.slice(),
      };
    });
  }

  /** Receipt of one operation: `{ ok, receipt: { revision, digest } | null,
   * retention }`. A missing receipt proves that the operation did not land
   * only while fewer than `retention` later operations were committed.
   */
  async function loadOperation(id, operationId) {
    if (!identifier(id) || !identifier(operationId))
      return fail('revision-contract-required', 'read');
    return safely('read', () =>
      connection.transaction('operations', 'readonly', (tx, done) => {
        const request = tx.objectStore('operations').get(opKey(id, operationId));
        request.onsuccess = () => {
          const receipt = request.result;
          if (receipt === undefined) {
            done({ ok: true, receipt: null, retention: RECENT_OPERATIONS });
            return;
          }
          if (
            !isJsonRecord(receipt) ||
            !Number.isSafeInteger(receipt.revision) ||
            receipt.revision < 1 ||
            !/^sha256:[a-f0-9]{64}$/u.test(receipt.digest)
          ) {
            done(fail('corrupt', 'read'));
            return;
          }
          done({
            ok: true,
            receipt: { revision: receipt.revision, digest: receipt.digest },
            retention: RECENT_OPERATIONS,
          });
        };
      }),
    );
  }

  /** Assessment documents of this scope. Reserved documents are not listed.
   * A damaged head is reported as corrupt instead of hiding every other one.
   */
  async function list() {
    return safely('read', () =>
      connection.transaction(['heads', 'meta'], 'readonly', (tx, done) => {
        const formatRequest = tx.objectStore('meta').get(formatKey);
        formatRequest.onsuccess = () => {
          const format = formatRequest.result;
          if (format !== undefined && !validRepositoryFormat(format)) {
            done(fail('corrupt', 'read'));
            return;
          }
          if (!formatReadable(format)) {
            done(fail('format-newer', 'read', { preservation: 'verified' }));
            return;
          }
          // The primary-key range also covers heads whose stored value lost
          // its scope field; the scope index would silently skip them.
          const range = IDBKeyRange.bound([scopeKey], [scopeKey, []]);
          const store = tx.objectStore('heads');
          const values = store.getAll(range);
          const keys = store.getAllKeys(range);
          let read = 0;
          const complete = () => {
            if (++read !== 2) return;
            const assessments = [];
            keys.result.forEach((primaryKey, index) => {
              const id = primaryKey[1];
              if (typeof id !== 'string' || isReservedDocumentId(id)) return;
              const head = values.result[index];
              if (!validHead(head, scopeKey, id)) {
                assessments.push({ id, corrupt: true });
                return;
              }
              const { revision, name, updatedAt, checkpoints } = head;
              assessments.push({
                id,
                revision,
                // Lets the portfolio mirror skip unchanged documents.
                digest: head.digest,
                name,
                updatedAt,
                checkpointCount: checkpoints.length,
              });
            });
            done({ ok: true, assessments });
          };
          values.onsuccess = complete;
          keys.onsuccess = complete;
        };
      }),
    );
  }

  async function saveRevision({
    id,
    expectedRevision,
    snapshot,
    metadata = {},
    operationId,
    checkpoint = false,
    releaseLease = false,
  } = {}) {
    if (
      !identifier(id) ||
      !identifier(operationId) ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0
    )
      return fail('revision-contract-required', 'prepare');
    const check = validatorFor(id);
    if (!check) return fail('reserved-validator-required', 'prepare');
    if (fence === null) return fail('writer-conflict', 'prepare', { preservation: 'verified' });
    return safely('commit', async () => {
      const bounded = parseRepositoryDocument({ snapshot, metadata });
      if (!bounded.ok || !isJsonRecord(metadata) || !isJsonRecord(snapshot))
        return fail('invalid-data', 'prepare', {
          details: bounded.reason,
          ...(Number.isFinite(bounded.maxBytes) ? { maxBytes: bounded.maxBytes } : {}),
        });
      // Break all caller references before the first await; later UI edits
      // cannot change the content which this operation actually commits.
      const content = JSON.parse(canonicalStringify(bounded.value));
      // Never silently overwrite an unreadable authoritative revision. The
      // revision CAS below still protects changes racing this read-only check.
      const baseline = await load(id);
      if (!baseline.ok && baseline.reason !== 'missing') return { ...baseline, phase: 'prepare' };
      const checked = await check(content.snapshot);
      if (!checked?.ok) return fail('invalid-data', 'prepare', { details: checked?.reason });
      const digest = await canonicalHash(content);
      const intent = await canonicalHash({
        digest,
        expectedRevision,
        checkpoint: checkpoint === true,
      });
      const writeFence = fence;
      let rejected;
      try {
        const result = await connection.transaction(
          STORES,
          'readwrite',
          (tx, done) => {
            const deny = (reason) => {
              rejected = denial(reason);
              tx.abort();
            };
            const meta = tx.objectStore('meta');
            const headRequest = tx.objectStore('heads').get(key(id));
            const leaseRequest = meta.get(leaseKey);
            const receiptRequest = tx.objectStore('operations').get(opKey(id, operationId));
            const migrationRequest = meta.get([scopeKey, 'migration']);
            const formatRequest = meta.get(formatKey);
            let completed = 0;
            const commit = () => {
              if (++completed < 5) return;
              try {
                const lease = leaseRequest.result;
                const time = now();
                if (
                  !lease ||
                  lease.owner !== writerId ||
                  lease.fence !== writeFence ||
                  !Number.isSafeInteger(lease.fence) ||
                  lease.fence < 1 ||
                  !Number.isFinite(lease.expiresAt) ||
                  lease.expiresAt <= time
                ) {
                  deny('writer-conflict');
                  return;
                }
                const migration = migrationRequest.result;
                // Revisions exist only after a published migration.
                if (migration === undefined) {
                  deny('migration-required');
                  return;
                }
                if (!validMigrationRecord(migration, scopeKey)) {
                  deny('migration-corrupt');
                  return;
                }
                if (migration.state !== 'indexeddb') {
                  deny('migration-pending');
                  return;
                }
                const format = formatRequest.result;
                if (format !== undefined && !validRepositoryFormat(format)) {
                  deny('corrupt');
                  return;
                }
                if (!formatWritable(format)) {
                  deny('format-newer');
                  return;
                }
                const previous = headRequest.result;
                if (previous && !validHead(previous, scopeKey, id)) {
                  deny('corrupt');
                  return;
                }
                const receipt = receiptRequest.result;
                if (receipt) {
                  if (receipt.intent !== intent) {
                    deny('operation-conflict');
                    return;
                  }
                  if (releaseLease) meta.put({ ...lease, expiresAt: 0 }, leaseKey);
                  done({
                    ok: true,
                    id,
                    revision: receipt.revision,
                    digest: receipt.digest,
                    alreadyApplied: true,
                  });
                  return;
                }
                if ((previous?.revision || 0) !== expectedRevision) {
                  deny('conflict');
                  return;
                }
                const revision = expectedRevision + 1;
                if (!Number.isSafeInteger(revision)) {
                  deny('revision-limit');
                  return;
                }
                const pinned =
                  checkpoint && previous
                    ? addCheckpoint(
                        previous.checkpoints,
                        previous.revision,
                        protectedRevisionOf(previous),
                      )
                    : { checkpoints: previous?.checkpoints.slice() || [], pruned: [] };
                const checkpoints = pinned.checkpoints;
                const recent = [...(previous?.recent || []), revision].slice(-RECENT_REVISIONS);
                const operations = [...(previous?.operations || []), operationId].slice(
                  -RECENT_OPERATIONS,
                );
                const document = { scope: scopeKey, id, revision, digest, content };
                if (format === undefined) meta.put(currentRepositoryFormat(), formatKey);
                tx.objectStore('revisions').add(document, revKey(id, revision));
                tx.objectStore('heads').put(
                  {
                    scope: scopeKey,
                    id,
                    revision,
                    digest,
                    name:
                      typeof content.metadata.name === 'string'
                        ? content.metadata.name.slice(0, 200)
                        : '',
                    updatedAt: new Date(time).toISOString(),
                    recent,
                    checkpoints,
                    operations,
                    ...protectedField(previous),
                  },
                  key(id),
                );
                tx.objectStore('operations').add(
                  { intent, revision, digest },
                  opKey(id, operationId),
                );
                // A lifecycle commit hands the lease over in the same step
                // the next page acquires it without waiting for the TTL.
                meta.put({ ...lease, expiresAt: releaseLease ? 0 : time + LEASE_MS }, leaseKey);
                // Rolling autosave revisions expire; checkpoints only through
                // the bounded prune above, never the protected original.
                const expired = new Set(pinned.pruned);
                for (const old of previous?.recent || [])
                  if (!checkpoints.includes(old)) expired.add(old);
                for (const old of expired)
                  if (!recent.includes(old) && !checkpoints.includes(old))
                    tx.objectStore('revisions').delete(revKey(id, old));
                for (const old of previous?.operations || [])
                  if (!operations.includes(old))
                    tx.objectStore('operations').delete(opKey(id, old));
                done({ ok: true, id, revision, digest, alreadyApplied: false });
              } catch (error) {
                rejected = error;
                tx.abort();
              }
            };
            headRequest.onsuccess = commit;
            leaseRequest.onsuccess = commit;
            receiptRequest.onsuccess = commit;
            migrationRequest.onsuccess = commit;
            formatRequest.onsuccess = commit;
          },
          { timeoutMs: payloadTimeoutMs(bounded.bytes), durability: 'strict' },
        );
        // A released lease ends this writer's authority in this instance.
        if (releaseLease && result?.ok && fence === writeFence) fence = null;
        return result;
      } catch (error) {
        throw rejected || error;
      }
    });
  }

  async function prepareRestore({
    id,
    expectedRevision,
    snapshot,
    metadata = {},
    operationId,
  } = {}) {
    return safely('prepare', async () => {
      const check = validatorFor(id);
      if (!check) return fail('reserved-validator-required', 'prepare');
      const parsed = parseRepositoryDocument({ snapshot, metadata });
      if (!parsed.ok) return parsed;
      const content = JSON.parse(canonicalStringify(parsed.value));
      const checked = await check(content.snapshot);
      if (!checked?.ok) return fail('invalid-data', 'prepare', { details: checked?.reason });
      if (
        !identifier(id) ||
        !identifier(operationId) ||
        !Number.isSafeInteger(expectedRevision) ||
        expectedRevision < 0
      )
        return fail('revision-contract-required', 'prepare');
      const current = await load(id);
      if (
        expectedRevision === 0
          ? current.reason !== 'missing'
          : !current.ok || current.revision !== expectedRevision
      )
        return fail(current.ok ? 'conflict' : current.reason, 'prepare');
      const plan = Object.freeze({
        id,
        expectedRevision,
        digest: await canonicalHash(content),
        target: expectedRevision === 0 ? 'copy' : 'replace',
      });
      restorePlans.set(plan, {
        id,
        expectedRevision,
        ...content,
        operationId,
        checkpoint: expectedRevision > 0,
      });
      return { ok: true, plan };
    });
  }

  async function commitRestore(plan) {
    const prepared = restorePlans.get(plan);
    if (!prepared) return fail('restore-plan-required', 'prepare');
    const result = await saveRevision(prepared);
    if (!result.ok) return result;
    const verified = await load(result.id);
    if (!verified.ok || verified.revision !== result.revision || verified.digest !== result.digest)
      return fail('restore-readback-failed', 'verify', {
        committed: true,
        id: result.id,
        preservation: 'unknown',
      });
    restorePlans.delete(plan);
    return { ...result, verified: true };
  }

  async function exportBackup(id) {
    // One read transaction captures a consistent head and document. This is
    // the repository snapshot, not a claim that runtime edits were flushed.
    return load(id);
  }

  async function createCheckpoint(id, expectedRevision) {
    if (!identifier(id) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
      return fail('revision-contract-required', 'checkpoint');
    const baseline = await load(id);
    if (!baseline.ok) return baseline;
    return safely('checkpoint', () =>
      connection.transaction(['meta', 'heads', 'revisions'], 'readwrite', (tx, done) => {
        const headRequest = tx.objectStore('heads').get(key(id));
        const leaseRequest = tx.objectStore('meta').get(leaseKey);
        const formatRequest = tx.objectStore('meta').get(formatKey);
        let read = 0;
        const commit = () => {
          if (++read < 3) return;
          const lease = leaseRequest.result;
          const head = headRequest.result;
          const format = formatRequest.result;
          if (
            !lease ||
            fence === null ||
            lease.owner !== writerId ||
            lease.fence !== fence ||
            !Number.isSafeInteger(lease.fence) ||
            lease.fence < 1 ||
            !Number.isFinite(lease.expiresAt) ||
            lease.expiresAt <= now()
          ) {
            done(fail('writer-conflict', 'checkpoint', { preservation: 'verified' }));
            return;
          }
          if (format !== undefined && !validRepositoryFormat(format)) {
            done(fail('corrupt', 'checkpoint', { preservation: 'verified' }));
            return;
          }
          if (!formatWritable(format)) {
            done(fail('format-newer', 'checkpoint', { preservation: 'verified' }));
            return;
          }
          if (!head || !validHead(head, scopeKey, id)) {
            done(fail(head ? 'corrupt' : 'missing', 'checkpoint', { preservation: 'verified' }));
            return;
          }
          if (head.revision !== expectedRevision) {
            done(fail('conflict', 'checkpoint', { preservation: 'verified' }));
            return;
          }
          if (head.checkpoints.includes(expectedRevision)) {
            done({ ok: true, id, revision: expectedRevision });
            return;
          }
          const pinned = addCheckpoint(
            head.checkpoints,
            expectedRevision,
            protectedRevisionOf(head),
          );
          tx.objectStore('heads').put({ ...head, checkpoints: pinned.checkpoints }, key(id));
          for (const old of pinned.pruned)
            if (!head.recent.includes(old)) tx.objectStore('revisions').delete(revKey(id, old));
          done({ ok: true, id, revision: expectedRevision, pruned: pinned.pruned });
        };
        headRequest.onsuccess = commit;
        leaseRequest.onsuccess = commit;
        formatRequest.onsuccess = commit;
      }),
    );
  }

  async function getStorageHealth({ requestPersistence = false } = {}) {
    return safely('health', async () => {
      await connection.open();
      const storage = globalThis.navigator?.storage;
      const estimate = typeof storage?.estimate === 'function' ? await storage.estimate() : null;
      const persisted = typeof storage?.persisted === 'function' ? await storage.persisted() : null;
      const granted =
        requestPersistence && typeof storage?.persist === 'function'
          ? await storage.persist()
          : persisted;
      const lease = await connection.transaction('meta', 'readonly', (tx, done) => {
        const request = tx.objectStore('meta').get(leaseKey);
        request.onsuccess = () => done(request.result);
      });
      return {
        ok: true,
        backend: 'indexeddb',
        usage: estimate?.usage ?? null,
        quota: estimate?.quota ?? null,
        persisted: granted,
        writer:
          fence !== null &&
          lease?.owner === writerId &&
          lease.fence === fence &&
          lease.expiresAt > now(),
      };
    });
  }

  return {
    ...createRepositoryMigration({
      connection,
      scopeKey,
      writerId,
      getFence: () => fence,
      validatorFor,
      now,
      load,
    }),
    // Multi-document commit and user-confirmed purge.
    ...createRepositoryBatch({
      connection,
      scopeKey,
      writerId,
      getFence: () => fence,
      validatorFor,
      isReservedDocumentId,
      validHead,
      addCheckpoint,
      protectedRevisionOf,
      recentRevisions: RECENT_REVISIONS,
      recentOperations: RECENT_OPERATIONS,
      now,
      load,
    }),
    acquireWriter,
    renewWriter,
    getRepositoryIdentity,
    releaseWriter,
    getFormat,
    load,
    loadOperation,
    list,
    saveRevision,
    prepareRestore,
    commitRestore,
    createCheckpoint,
    exportBackup,
    getStorageHealth,
    close: () => {
      fence = null;
      connection.close();
    },
  };
}
