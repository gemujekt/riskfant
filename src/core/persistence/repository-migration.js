/** Bounded, resumable publication of initial documents into an empty
 * repository workspace. Staged records are NOT assessments. Only one final
 * transaction publishes all heads, protected original revisions and the
 * IndexedDB authority manifest. This primitive does not activate the app's
 * storage adapter; the caller quiesces every writer before commitMigration.
 *
 * The migration id is derived from scope and source digest. While the manifest
 * is not yet published, a changed source replaces the unpublished staging
 * (re-prepare); after publication a different source is a conflict.
 */
import { canonicalHash, canonicalStringify } from '../../export/integrity.js';
import { parseRecoveryJson, isJsonRecord } from '../recovery/validation.js';
import { PersistenceError, classifyPersistenceError } from './indexed-db.js';
import { payloadTimeoutMs, REPOSITORY_LEASE_MS } from './repository-connection.js';
import {
  REPOSITORY_DOCUMENT_LIMITS,
  parseRepositoryDocument,
  validRepositoryFormat,
  formatWritable,
  currentRepositoryFormat,
} from './repository-format.js';

export const MIGRATION_STORE = 'migration-staging';
export const MIGRATION_MAX_ENTRIES = 500;
const MAX_BYTES = 50 * 1024 * 1024;
// Staging wraps the same bounded content accepted by saveRevision. Its small
// envelope must not make an otherwise importable near-limit document fail on
// readback (or reduce the supported graph depth/node count by one).
const parseStaged = (value) =>
  parseRepositoryDocument(value, { envelopeBytes: 4096, extraDepth: 1 });
const digestPattern = /^sha256:[a-f0-9]{64}$/u;
const identifier = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 512 &&
  !/[\u0000-\u001f]/u.test(value);
const failure = (reason, phase = 'migration', details = {}) => ({
  ok: false,
  reason,
  phase,
  ...details,
});

export function manifestBody(record) {
  return {
    schema: record.schema,
    scope: record.scope,
    migrationId: record.migrationId,
    sourceDigest: record.sourceDigest,
    entries: record.entries,
  };
}

/**
 * Pending marker synchronisation of a rewritten published manifest:
 * a confirmed delete removes the entries of purged and compacted documents
 * from the manifest and replaces the source identity by a random one. Until
 * the external marker carries the new identity, the startup check accepts a
 * marker that names the identity
 * recorded here (`migrationId`, `sourceDigest`, and
 * also `manifestDigest` and `count` of that identity, checked by the startup
 * guard as a second barrier of the chain rule); the field is removed once
 * the marker is rewritten (confirmMigrationMarker). Not part of the digest.
 */
export function validMarkerSync(value) {
  return (
    isJsonRecord(value) &&
    value.schema === 1 &&
    identifier(value.migrationId) &&
    digestPattern.test(value.sourceDigest) &&
    (value.manifestDigest === undefined || digestPattern.test(value.manifestDigest)) &&
    (value.count === undefined ||
      (Number.isSafeInteger(value.count) &&
        value.count >= 0 &&
        value.count <= MIGRATION_MAX_ENTRIES))
  );
}

/** Deterministic: the same source in the same scope always resumes the same
 * migration; a different source can never reuse its identity.
 */
export async function repositoryMigrationId(scopeKey, sourceDigest) {
  return canonicalHash({ kind: 'repository-migration', scope: scopeKey, sourceDigest });
}

// Identities a published manifest had before its last rewrites (oldest first, not part of the digest).
const FORMER_MARKERS_MAX = 4;
const formerMarkers = (manifest) =>
  Array.isArray(manifest.formerMarkers) ? manifest.formerMarkers.filter(validMarkerSync) : [];

/** Former identities of the manifest that replaces `manifest`. */
export function formerMarkersAfter(manifest, replaced) {
  return [...formerMarkers(manifest), replaced].slice(-FORMER_MARKERS_MAX);
}

/**
 * Whether `marker` names an identity this published manifest had before a rewrite. The browser writes
 * localStorage to disk later than IndexedDB, so after a crash the marker can name one again although
 * the rewrite was confirmed. The first identity is derived from its source, every later one is random:
 * it is recognised as well when the rewriting version kept no list. A marker that names anything else,
 * such as an identity this database never had, does not match.
 */
export async function namesFormerIdentity(manifest, marker) {
  if (manifest.state !== 'indexeddb' || !marker || marker.migrationId === manifest.migrationId)
    return false;
  if (
    formerMarkers(manifest).some((former) =>
      ['migrationId', 'sourceDigest', 'manifestDigest', 'count'].every(
        (field) => former[field] === marker[field],
      ),
    )
  )
    return true;
  return marker.migrationId === (await repositoryMigrationId(manifest.scope, marker.sourceDigest));
}

export function validMigrationRecord(record, scope) {
  return (
    isJsonRecord(record) &&
    record.schema === 1 &&
    record.scope === scope &&
    identifier(record.migrationId) &&
    digestPattern.test(record.sourceDigest) &&
    digestPattern.test(record.digest) &&
    ['staging', 'indexeddb'].includes(record.state) &&
    Array.isArray(record.entries) &&
    record.entries.length <= MIGRATION_MAX_ENTRIES &&
    record.entries.every(
      (entry) =>
        isJsonRecord(entry) &&
        Object.keys(entry).length === 2 &&
        identifier(entry.id) &&
        digestPattern.test(entry.digest),
    ) &&
    new Set(record.entries.map((entry) => entry.id)).size === record.entries.length
  );
}

export function createRepositoryMigration({
  connection,
  scopeKey,
  writerId,
  getFence,
  validatorFor,
  now,
  load,
}) {
  const migrationKey = [scopeKey, 'migration'];
  const leaseKey = [scopeKey, 'writer'];
  const formatKey = [scopeKey, 'format'];
  const plans = new WeakMap();
  const stageKey = (migrationId, id) => [scopeKey, migrationId, id];
  const stagedRange = (migrationId) =>
    IDBKeyRange.bound([scopeKey, migrationId], [scopeKey, migrationId, []]);

  async function safely(action) {
    try {
      return await action();
    } catch (error) {
      return failure(classifyPersistenceError(error), 'migration', { error });
    }
  }

  function checkLease(lease) {
    if (
      !lease ||
      getFence() === null ||
      lease.owner !== writerId ||
      lease.fence !== getFence() ||
      !Number.isSafeInteger(lease.fence) ||
      lease.fence < 1 ||
      !Number.isFinite(lease.expiresAt) ||
      lease.expiresAt <= now()
    )
      throw new PersistenceError('writer-conflict');
  }

  // The callbacks below enqueue IDB requests only. Exceptions in request
  // handlers must abort the entire transaction, never allow a partial commit.
  async function guardedTransaction(stores, enqueue, options) {
    let rejected;
    try {
      return await connection.transaction(
        stores,
        'readwrite',
        (tx, done) => {
          const guard = (action) => () => {
            try {
              action();
            } catch (error) {
              rejected = error;
              tx.abort();
            }
          };
          enqueue(tx, done, guard);
        },
        options,
      );
    } catch (error) {
      throw rejected || error;
    }
  }

  async function readRecord() {
    const record = await connection.transaction('meta', 'readonly', (tx, done) => {
      const request = tx.objectStore('meta').get(migrationKey);
      request.onsuccess = () => done(request.result);
    });
    if (record === undefined) return { ok: true, state: 'none' };
    if (
      !validMigrationRecord(record, scopeKey) ||
      (await canonicalHash(manifestBody(record))) !== record.digest
    )
      return failure('migration-corrupt');
    return { ok: true, record, state: record.state };
  }

  /** `marker`: the identity the external marker names now (to recognise one that fell back). */
  async function getMigrationStatus({ marker = null } = {}) {
    return safely(async () => {
      const result = await readRecord();
      if (!result.ok || result.state === 'none') return result;
      const { record } = result;
      const markerSync = validMarkerSync(record.markerSync)
        ? record.markerSync
        : (await namesFormerIdentity(record, marker))
          ? marker
          : null;
      return {
        ok: true,
        state: record.state,
        migrationId: record.migrationId,
        sourceDigest: record.sourceDigest,
        digest: record.digest,
        count: record.entries.length,
        // Identity the external marker still names after a rewrite.
        markerSync: markerSync
          ? {
              migrationId: markerSync.migrationId,
              sourceDigest: markerSync.sourceDigest,
              ...(markerSync.manifestDigest !== undefined
                ? { manifestDigest: markerSync.manifestDigest }
                : {}),
              ...(markerSync.count !== undefined ? { count: markerSync.count } : {}),
            }
          : null,
      };
    });
  }

  async function prepareMigration({ migrationId, sourceDigest, entries } = {}) {
    return safely(async () => {
      // Detach the whole input before the first await; enforce a total budget
      // as well as the per-document repository limits.
      const bounded = parseRecoveryJson(
        { sourceDigest, entries },
        {
          maxBytes: MAX_BYTES,
          limits: {
            ...REPOSITORY_DOCUMENT_LIMITS,
            depth: REPOSITORY_DOCUMENT_LIMITS.depth + 3,
            nodes: 1_000_000,
          },
        },
      );
      if (!bounded.ok) return bounded;
      const input = bounded.value;
      if (
        // The identity is derived, never chosen by the caller.
        migrationId !== undefined ||
        !digestPattern.test(input.sourceDigest) ||
        !Array.isArray(input.entries) ||
        input.entries.length > MIGRATION_MAX_ENTRIES
      )
        return failure('migration-contract-required', 'prepare');
      const ids = new Set();
      const documents = [];
      for (const entry of input.entries) {
        if (!isJsonRecord(entry) || !identifier(entry.id) || ids.has(entry.id))
          return failure('migration-entry-invalid', 'prepare');
        ids.add(entry.id);
        const check = validatorFor(entry.id);
        if (!check)
          return failure('migration-entry-invalid', 'prepare', {
            id: entry.id,
            details: 'reserved-validator-required',
          });
        const parsed = parseRepositoryDocument({
          snapshot: entry.snapshot,
          metadata: entry.metadata ?? {},
        });
        if (
          !parsed.ok ||
          !isJsonRecord(parsed.value?.snapshot) ||
          !isJsonRecord(parsed.value?.metadata)
        )
          return failure('migration-entry-invalid', 'prepare', {
            id: entry.id,
            details: parsed.reason,
          });
        const checked = await check(parsed.value.snapshot);
        if (!checked?.ok)
          return failure('migration-entry-invalid', 'prepare', {
            id: entry.id,
            details: checked?.reason,
          });
        documents.push({
          id: entry.id,
          content: parsed.value,
          digest: await canonicalHash(parsed.value),
          bytes: parsed.bytes,
        });
      }
      documents.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const body = {
        schema: 1,
        scope: scopeKey,
        migrationId: await repositoryMigrationId(scopeKey, input.sourceDigest),
        sourceDigest: input.sourceDigest,
        entries: documents.map(({ id, digest }) => ({ id, digest })),
      };
      const digest = await canonicalHash(body);
      const bytes = documents.reduce((sum, document) => sum + document.bytes, 0);
      const plan = Object.freeze({
        migrationId: body.migrationId,
        scope: scopeKey,
        sourceDigest: input.sourceDigest,
        digest,
        count: documents.length,
        bytes,
      });
      plans.set(plan, {
        record: { ...body, digest, state: 'staging' },
        documents: documents.map(({ id, content, digest }) => ({ id, content, digest })),
        sizes: documents.map((document) => document.bytes),
        bytes,
      });
      return { ok: true, plan };
    });
  }

  function sameMigration(record, expected) {
    return (
      record.digest === expected.digest &&
      canonicalStringify(manifestBody(record)) === canonicalStringify(manifestBody(expected))
    );
  }

  function assertSameMigration(record, expected) {
    if (!validMigrationRecord(record, scopeKey)) throw new PersistenceError('migration-corrupt');
    if (!sameMigration(record, expected)) throw new PersistenceError('migration-conflict');
  }

  async function stageMigration(plan) {
    const prepared = plans.get(plan);
    if (!prepared) return failure('migration-plan-required', 'prepare');
    return safely(async () => {
      const { record, documents, sizes } = prepared;
      const reserved = await guardedTransaction(
        ['meta', 'heads', MIGRATION_STORE],
        (tx, done, guard) => {
          const meta = tx.objectStore('meta');
          const lease = meta.get(leaseKey);
          const previous = meta.get(migrationKey);
          const heads = tx.objectStore('heads').index('scope').count(scopeKey);
          let read = 0;
          const commit = guard(() => {
            if (++read !== 3) return;
            checkLease(lease.result);
            const existing = previous.result;
            if (existing !== undefined) {
              if (!validMigrationRecord(existing, scopeKey))
                throw new PersistenceError('migration-corrupt');
              if (sameMigration(existing, record)) {
                done({ ok: true, state: existing.state });
                return;
              }
              // A published migration is never replaced by another source.
              if (existing.state !== 'staging') throw new PersistenceError('migration-conflict');
              // Re-prepare: the source changed before publication. The old
              // staging is invisible and is replaced as a whole.
              if (heads.result !== 0) throw new PersistenceError('migration-target-not-empty');
              tx.objectStore(MIGRATION_STORE).delete(stagedRange(existing.migrationId));
              if (existing.migrationId !== record.migrationId)
                tx.objectStore(MIGRATION_STORE).delete(stagedRange(record.migrationId));
              meta.put(record, migrationKey);
              done({ ok: true, state: 'staging', replaced: true });
              return;
            }
            if (heads.result !== 0) throw new PersistenceError('migration-target-not-empty');
            meta.add(record, migrationKey);
            done({ ok: true, state: 'staging' });
          });
          lease.onsuccess = commit;
          previous.onsuccess = commit;
          heads.onsuccess = commit;
        },
      );
      if (reserved.state === 'indexeddb')
        return { ok: true, state: 'indexeddb', alreadyApplied: true };
      for (const [index, document] of documents.entries()) {
        await guardedTransaction(
          ['meta', MIGRATION_STORE],
          (tx, done, guard) => {
            const meta = tx.objectStore('meta');
            const store = tx.objectStore(MIGRATION_STORE);
            const lease = meta.get(leaseKey);
            const manifest = meta.get(migrationKey);
            const existing = store.get(stageKey(record.migrationId, document.id));
            let read = 0;
            const commit = guard(() => {
              if (++read !== 3) return;
              checkLease(lease.result);
              assertSameMigration(manifest.result, record);
              if (manifest.result.state !== 'staging')
                throw new PersistenceError('migration-state-changed');
              if (existing.result !== undefined) {
                const parsed = parseStaged(existing.result);
                if (!parsed.ok || canonicalStringify(parsed.value) !== canonicalStringify(document))
                  throw new PersistenceError('migration-staging-corrupt');
              } else store.add(document, stageKey(record.migrationId, document.id));
              meta.put({ ...lease.result, expiresAt: now() + REPOSITORY_LEASE_MS }, leaseKey);
              done({ ok: true });
            });
            lease.onsuccess = commit;
            manifest.onsuccess = commit;
            existing.onsuccess = commit;
          },
          { timeoutMs: payloadTimeoutMs(sizes[index]) },
        );
      }
      return {
        ok: true,
        state: 'staging',
        count: documents.length,
        visible: false,
        ...(reserved.replaced ? { replaced: true } : {}),
      };
    });
  }

  async function verifyPublished(record) {
    // Autosaves after publication must not make a retried migration restore
    // the initial source. Verify the protected initial revision, without
    // rolling back.
    for (const entry of record.entries) {
      const current = await load(entry.id);
      const original =
        current.ok && current.revision === 1 ? current : await load(entry.id, { revision: 1 });
      if (!current.ok || !original.ok || original.digest !== entry.digest)
        return failure('migration-readback-failed', 'verify', {
          committed: true,
          authority: 'indexeddb',
        });
    }
    return { ok: true, state: 'indexeddb', verified: true, count: record.entries.length };
  }

  async function commitMigration(plan, { sourceUnchanged } = {}) {
    const prepared = plans.get(plan);
    if (!prepared) return failure('migration-plan-required', 'prepare');
    if (typeof sourceUnchanged !== 'function')
      return failure('migration-source-check-required', 'prepare');
    return safely(async () => {
      const { record, documents, bytes } = prepared;
      const timeoutMs = payloadTimeoutMs(bytes);
      const status = await readRecord();
      if (!status.ok) return status;
      if (status.state === 'none') return failure('migration-not-staged');
      assertSameMigration(status.record, record);
      if (status.state === 'indexeddb')
        return { ...(await verifyPublished(record)), alreadyApplied: true };
      // Readback and domain/hash verification happen BEFORE opening the final
      // write transaction. The final transaction compares these exact records.
      const staged = await connection.transaction(
        MIGRATION_STORE,
        'readonly',
        (tx, done) => {
          const values = new Array(documents.length);
          let read = 0;
          if (!documents.length) {
            done(values);
            return;
          }
          for (const [index, document] of documents.entries()) {
            const request = tx
              .objectStore(MIGRATION_STORE)
              .get(stageKey(record.migrationId, document.id));
            request.onsuccess = () => {
              values[index] = request.result;
              if (++read === documents.length) done(values);
            };
          }
        },
        { timeoutMs },
      );
      for (let index = 0; index < staged.length; index++) {
        const expected = documents[index];
        if (staged[index] === undefined)
          return failure('migration-staging-incomplete', 'verify', { id: expected.id });
        const parsed = parseStaged(staged[index]);
        if (
          !parsed.ok ||
          canonicalStringify(parsed.value) !== canonicalStringify(expected) ||
          (await canonicalHash(parsed.value.content)) !== expected.digest ||
          !(await validatorFor(expected.id)?.(parsed.value.content.snapshot))?.ok
        )
          return failure('migration-staging-corrupt', 'verify', { id: expected.id });
      }
      const published = await guardedTransaction(
        ['meta', 'heads', 'revisions', MIGRATION_STORE],
        (tx, done, guard) => {
          const meta = tx.objectStore('meta');
          const lease = meta.get(leaseKey);
          const manifest = meta.get(migrationKey);
          const format = meta.get(formatKey);
          const heads = tx.objectStore('heads').index('scope').count(scopeKey);
          const requests = documents.map((document) =>
            tx.objectStore(MIGRATION_STORE).get(stageKey(record.migrationId, document.id)),
          );
          let read = 0;
          const commit = guard(() => {
            if (++read !== 4 + requests.length) return;
            checkLease(lease.result);
            assertSameMigration(manifest.result, record);
            if (manifest.result.state === 'indexeddb') {
              done({ alreadyApplied: true });
              return;
            }
            if (format.result !== undefined && !validRepositoryFormat(format.result))
              throw new PersistenceError('corrupt');
            if (!formatWritable(format.result)) throw new PersistenceError('format-newer');
            if (heads.result !== 0) throw new PersistenceError('migration-target-not-empty');
            for (let index = 0; index < requests.length; index++) {
              const parsed = parseStaged(requests[index].result);
              if (
                !parsed.ok ||
                canonicalStringify(parsed.value) !== canonicalStringify(documents[index])
              )
                throw new PersistenceError('migration-staging-corrupt');
            }
            // Deliberately synchronous: compare the captured source while all
            // app writers are quiescent. A Promise is not a successful check.
            const unchanged = sourceUnchanged();
            if (unchanged && typeof unchanged.then === 'function')
              void Promise.resolve(unchanged).catch(() => {});
            if (unchanged !== true) throw new PersistenceError('migration-source-changed');
            const time = now();
            for (const document of documents) {
              const { id, digest, content } = document;
              tx.objectStore('revisions').add(
                { scope: scopeKey, id, revision: 1, digest, content },
                [scopeKey, id, 1],
              );
              tx.objectStore('heads').add(
                {
                  scope: scopeKey,
                  id,
                  revision: 1,
                  digest,
                  name:
                    typeof content.metadata.name === 'string'
                      ? content.metadata.name.slice(0, 200)
                      : '',
                  updatedAt: new Date(time).toISOString(),
                  recent: [1],
                  checkpoints: [1],
                  operations: [],
                },
                [scopeKey, id],
              );
              tx.objectStore(MIGRATION_STORE).delete(stageKey(record.migrationId, id));
            }
            if (format.result === undefined) meta.put(currentRepositoryFormat(), formatKey);
            meta.put({ ...record, state: 'indexeddb' }, migrationKey);
            meta.put({ ...lease.result, expiresAt: time + REPOSITORY_LEASE_MS }, leaseKey);
            done({ alreadyApplied: false });
          });
          for (const request of [lease, manifest, format, heads, ...requests])
            request.onsuccess = commit;
        },
        { timeoutMs },
      );
      // The commit has already completed. Any subsequent read/validation error
      // is uncertain verification, NOT a rollback or permission to re-import.
      try {
        return { ...(await verifyPublished(record)), alreadyApplied: published.alreadyApplied };
      } catch (error) {
        return failure('migration-readback-failed', 'verify', {
          committed: true,
          authority: 'indexeddb',
          error,
        });
      }
    });
  }

  function inspectMigrationPlan(plan) {
    return plans.has(plan) ? { ok: true, ...plan } : failure('migration-plan-required', 'prepare');
  }

  return {
    prepareMigration,
    inspectMigrationPlan,
    stageMigration,
    commitMigration,
    getMigrationStatus,
  };
}
