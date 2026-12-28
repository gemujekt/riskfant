/** Multi-document commits and user-confirmed purge of one repository scope.
 * Composed into createAssessmentRepository like the
 * migration primitive; it shares the connection, lease and validators.
 *
 * commitBatch publishes several documents (saves and deletions) in ONE
 * readwrite transaction: every head advances by CAS on its own expected
 * revision under the writer fence, or nothing changes. The batch
 * receipt (meta[scope, 'batch', operationId]) makes a retry with the same
 * operationId idempotent; a different intent under a reused id is refused.
 *
 * A deletion is a purge, not a tombstone: head, every revision and every
 * operation record of the
 * document and its migration-staging records go in the same transaction.
 * Documents that named the deleted one (the portfolio registry row, a system
 * link) are COMPACTED in the same batch: their older revisions, checkpoints
 * and operation records are discarded, the new head is the only revision and
 * the new protected checkpoint. Earlier batch receipts lose the id of a
 * purged document and the revision and digest of a compacted one; the
 * published migration manifest loses the entries of both (marker
 * synchronisation: confirmMigrationMarker). While that synchronisation is
 * pending the manifest is never rewritten again (`marker-sync-pending`), so
 * the external marker always names the pending or the current identity. The
 * one exception is the user-confirmed reset: purgeScope with the identity
 * the marker names now keeps exactly that identity in `markerSync`.
 * scanScope searches every record of the scope for what is left
 * (repository-trace-scan.js).
 *
 * purgeScope removes every document, receipt and staging record of the scope
 * and leaves only the writer lease, the format, a published manifest WITHOUT
 * entries and with a random identity, and the erased record.
 *
 * No IDBTransaction.commit(): completion is the
 * transaction's auto-commit, as for saveRevision.
 */
import { PersistenceError, classifyPersistenceError } from './indexed-db.js';
import { payloadTimeoutMs, REPOSITORY_LEASE_MS } from './repository-connection.js';
import { canonicalHash, canonicalStringify } from '../../export/integrity.js';
import { isJsonRecord } from '../recovery/validation.js';
import {
  MIGRATION_STORE,
  MIGRATION_MAX_ENTRIES,
  formerMarkersAfter,
  manifestBody,
  validMarkerSync,
  validMigrationRecord,
} from './repository-migration.js';
import {
  currentRepositoryFormat,
  formatWritable,
  parseRepositoryDocument,
  validRepositoryFormat,
} from './repository-format.js';
import { createTraceMatcher, evaluateTraceHits } from './repository-trace-scan.js';

export const BATCH_MAX_ENTRIES = MIGRATION_MAX_ENTRIES;
export const BATCH_MAX_BYTES = 50 * 1024 * 1024;
const RECENT_BATCHES = 64;
const VERIFIED_FAILURES = ['quota', 'conflict', 'writer-conflict', 'aborted', 'invalid-data'];
const STORES = ['heads', 'revisions', 'meta', 'operations', MIGRATION_STORE];
/** Intent of a receipt that named a purged or compacted document. */
const REDACTED_INTENT = 'redacted';

const identifier = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 512 &&
  !/[\u0000-\u001f]/u.test(value);

function fail(reason, phase, details = {}) {
  return { ok: false, reason, phase, ...details };
}

function denial(reason, details = {}) {
  const error = new PersistenceError(reason);
  error.explicit = true;
  error.details = details;
  return error;
}

function randomHex(bytes) {
  const values = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(values);
  return [...values].map((value) => value.toString(16).padStart(2, '0')).join('');
}

/**
 * True when the external marker identity (`{ migrationId, sourceDigest,
 * manifestDigest, count }`, read by the caller) names `sync`. Digest and
 * count are compared when `sync` records them.
 */
function markerNames(identity, sync) {
  return (
    isJsonRecord(identity) &&
    isJsonRecord(sync) &&
    identity.migrationId === sync.migrationId &&
    identity.sourceDigest === sync.sourceDigest &&
    (sync.manifestDigest === undefined || identity.manifestDigest === sync.manifestDigest) &&
    (sync.count === undefined || identity.count === sync.count)
  );
}

/**
 * Trace scan, row level: split a head or revision record of
 * a document with shared cells into those cells (`shared`) and the record
 * without them (`rest`). A head record holds no cells (nothing shared).
 */
function splitSharedCells(value, cells) {
  if (!Array.isArray(cells) || !cells.length || !isJsonRecord(value)) return null;
  const snapshot = isJsonRecord(value.content) ? value.content.snapshot : null;
  if (!isJsonRecord(snapshot)) return { shared: {}, rest: value };
  const shared = {};
  const kept = {};
  for (const [key, cell] of Object.entries(snapshot)) {
    if (cells.includes(key)) shared[key] = cell;
    else kept[key] = cell;
  }
  return { shared, rest: { ...value, content: { ...value.content, snapshot: kept } } };
}

/** Receipt entry after a purge (no id) or a compaction (no revision, digest). */
function redactedEntry(entry, deleted, compacted) {
  if (!isJsonRecord(entry)) return entry;
  if (deleted.has(entry.id) || (entry.deleted === true && entry.redacted === true))
    return { deleted: true, redacted: true };
  if (compacted.has(entry.id)) return { id: entry.id, redacted: true };
  return entry;
}

export function createRepositoryBatch({
  connection,
  scopeKey,
  writerId,
  getFence,
  validatorFor,
  isReservedDocumentId,
  validHead,
  addCheckpoint,
  protectedRevisionOf = () => 1,
  recentRevisions,
  recentOperations,
  now,
  load,
}) {
  const leaseKey = [scopeKey, 'writer'];
  const formatKey = [scopeKey, 'format'];
  const migrationKey = [scopeKey, 'migration'];
  const batchesKey = [scopeKey, 'batches'];
  const erasedKey = [scopeKey, 'erased'];
  const key = (id) => [scopeKey, id];
  const revKey = (id, revision) => [scopeKey, id, revision];
  const opKey = (id, operationId) => [scopeKey, id, operationId];
  const batchKey = (operationId) => [scopeKey, 'batch', operationId];
  const batchRange = () => IDBKeyRange.bound([scopeKey, 'batch'], [scopeKey, 'batch', []]);
  const documentRange = (id) => IDBKeyRange.bound([scopeKey, id], [scopeKey, id, []]);
  const scopeRange = () => IDBKeyRange.bound([scopeKey], [scopeKey, []]);

  async function safely(phase, action) {
    try {
      return await action();
    } catch (error) {
      const reason = classifyPersistenceError(error);
      return fail(reason, phase, {
        error,
        ...(error?.details && typeof error.details === 'object' ? error.details : {}),
        preservation:
          error?.explicit === true || VERIFIED_FAILURES.includes(reason) ? 'verified' : 'unknown',
      });
    }
  }

  function leaseValid(lease, fence) {
    return Boolean(
      lease &&
      fence !== null &&
      lease.owner === writerId &&
      lease.fence === fence &&
      Number.isSafeInteger(lease.fence) &&
      lease.fence >= 1 &&
      Number.isFinite(lease.expiresAt) &&
      lease.expiresAt > now(),
    );
  }

  /**
   * The rewritten published manifest, computed before the write
   * transaction (hashing is asynchronous) and applied there by CAS on the
   * digest. Entries of `remove` go (all entries for a purge); with
   * `dropMissing` also the entries of documents whose head does not exist
   * (a delete that could not redact the manifest earlier). The source
   * identity (migrationId, sourceDigest) is replaced by a random one: it was
   * derived from the complete published source, which contained the removed
   * documents. The identity the external marker still names is kept in
   * `markerSync` until the marker is rewritten.
   *
   * Chain rule: a manifest whose `markerSync` is still pending
   * is never rewritten again. The external marker then names either the
   * pending identity or the current one, and the startup check accepts
   * exactly these two. A second rewrite before the confirmation would leave
   * a marker that names neither (lock screen at the next start); it is
   * refused verified (`marker-sync-pending`) and the caller settles the
   * marker first (settlePortfolioMarkerSync).
   *
   * Reset liveness: a user-confirmed purge must not depend on
   * the marker write (a full Web Storage quota makes it fail on every try).
   * With `markerIdentity`, the identity the external marker names right now,
   * a purge proceeds while `markerSync` is pending: the new `markerSync` is
   * exactly that identity (the pending one, or the current one when only the
   * confirmation failed), so the startup guard still accepts the marker. Any
   * other marker identity, or none, keeps the refusal.
   * `null` when nothing changes (no published manifest, no entry removed).
   */
  async function prepareMigrationRewrite(
    remove,
    { purge = false, dropMissing = false, probe = false, markerIdentity = null } = {},
  ) {
    const read = await connection.transaction(['meta', 'heads'], 'readonly', (tx, done) => {
      const manifest = tx.objectStore('meta').get(migrationKey);
      const headKeys = tx.objectStore('heads').getAllKeys(scopeRange());
      let count = 0;
      const complete = () => {
        if (++count === 2)
          done({
            manifest: manifest.result,
            live: new Set(
              (headKeys.result || []).map((entry) => (Array.isArray(entry) ? entry[1] : null)),
            ),
          });
      };
      manifest.onsuccess = complete;
      headKeys.onsuccess = complete;
    });
    const manifest = read.manifest;
    if (
      manifest === undefined ||
      !validMigrationRecord(manifest, scopeKey) ||
      manifest.state !== 'indexeddb'
    )
      return null;
    const entries = purge
      ? []
      : manifest.entries.filter(
          (entry) => !remove.has(entry.id) && (!dropMissing || read.live.has(entry.id)),
        );
    if (entries.length === manifest.entries.length && !purge) return null;
    // The marker names exactly the identity of this (confirmed) manifest;
    // digest and count are the guard's second barrier.
    const replaced = {
      schema: 1,
      migrationId: manifest.migrationId,
      sourceDigest: manifest.sourceDigest,
      manifestDigest: manifest.digest,
      count: manifest.entries.length,
    };
    let markerSync = replaced;
    if (!probe && validMarkerSync(manifest.markerSync)) {
      if (purge && markerNames(markerIdentity, manifest.markerSync))
        markerSync = { ...manifest.markerSync };
      else if (!purge || !markerNames(markerIdentity, markerSync))
        throw denial('marker-sync-pending', { preservation: 'verified' });
    }
    const body = {
      ...manifestBody(manifest),
      migrationId: `redacted-${randomHex(16)}`,
      sourceDigest: `sha256:${randomHex(32)}`,
      entries,
    };
    const digest = await canonicalHash(body);
    return {
      expectedDigest: manifest.digest,
      // The marker synchronisation the rewrite was computed against (not part
      // of the digest): the purge transaction checks it again.
      expectedMarkerSync: JSON.stringify(manifest.markerSync ?? null),
      next: {
        ...body,
        digest,
        state: 'indexeddb',
        markerSync,
        formerMarkers: formerMarkersAfter(manifest, replaced),
      },
      summary: {
        migrationId: body.migrationId,
        sourceDigest: body.sourceDigest,
        digest,
        count: entries.length,
        // The identity the marker must name until it follows:
        // with digest and count, the startup guard's second barrier.
        previous: {
          migrationId: markerSync.migrationId,
          sourceDigest: markerSync.sourceDigest,
          ...(markerSync.manifestDigest !== undefined
            ? { manifestDigest: markerSync.manifestDigest }
            : {}),
          ...(markerSync.count !== undefined ? { count: markerSync.count } : {}),
        },
      },
    };
  }

  /** Delete the migration-staging records of the given ids (any migration). */
  function deleteStaging(tx, ids, guard) {
    if (!ids.size) return;
    const store = tx.objectStore(MIGRATION_STORE);
    const cursor = store.openKeyCursor(scopeRange());
    cursor.onsuccess = guard(() => {
      const current = cursor.result;
      if (!current) return;
      const primary = current.primaryKey;
      if (Array.isArray(primary) && ids.has(primary[2])) store.delete(primary);
      current.continue();
    });
  }

  /**
   * Receipt bookkeeping from the stored keys, not only from the `batches`
   * list: a missing or damaged list never leaves an old receipt
   * unredacted. Receipts the list does not know have no reliable age (their
   * keys sort by the random operationId): they are never pruned in the call
   * that finds them (the receipt of a younger operation with
   * an unknown outcome must survive), only the listed ones are, oldest
   * first. The rebuilt list places them before the listed ones, so later
   * operations prune them as older than themselves. Returns the retained ids
   * (oldest first, the new operation last) and the ids to remove.
   */
  function receiptRetention(listed, storedKeys, operationId) {
    const stored = (storedKeys || [])
      .map((entry) => (Array.isArray(entry) ? entry[2] : null))
      .filter(identifier);
    const storedSet = new Set(stored);
    const known = (Array.isArray(listed) ? listed.filter(identifier) : []).filter(
      (id) => storedSet.has(id) && id !== operationId,
    );
    const knownSet = new Set(known);
    const unknown = stored.filter((id) => !knownSet.has(id) && id !== operationId);
    const room = Math.max(0, RECENT_BATCHES - 1 - unknown.length);
    const keptKnown = room > 0 ? known.slice(-room) : [];
    const keep = new Set(keptKnown);
    return {
      next: [...unknown, ...keptKnown, operationId],
      expired: known.filter((id) => !keep.has(id)),
    };
  }

  /**
   * Earlier batch receipts that named a purged document lose its id
   * (`{ deleted: true, redacted: true }`); receipts that named a compacted
   * document lose its revision and digest (`{ id, redacted: true }`). The
   * intent hash (computed over ids and content digests of the batch) becomes
   * the marker `redacted`. A reused operationId never matches the marker, so
   * it is still refused (`operation-conflict`).
   */
  function redactReceipts(meta, operationIds, deleted, compacted, guard) {
    if (!deleted.size && !compacted.size) return;
    for (const old of operationIds) {
      const request = meta.get(batchKey(old));
      request.onsuccess = guard(() => {
        const stored = request.result;
        if (!isJsonRecord(stored) || !Array.isArray(stored.results)) return;
        const results = stored.results.map((entry) => redactedEntry(entry, deleted, compacted));
        if (canonicalStringify(results) === canonicalStringify(stored.results)) return;
        meta.put({ ...stored, intent: REDACTED_INTENT, redacted: true, results }, batchKey(old));
      });
    }
  }

  async function guardedTransaction(enqueue, options) {
    let rejected;
    try {
      return await connection.transaction(
        STORES,
        'readwrite',
        (tx, done) => {
          const guard = (action) => () => {
            try {
              action();
            } catch (error) {
              rejected = error;
              try {
                tx.abort();
              } catch {
                // The transaction already finished; the outer promise reports.
              }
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

  function checkWritable({ lease, migration, format, fence }) {
    if (!leaseValid(lease, fence)) throw denial('writer-conflict');
    if (migration === undefined) throw denial('migration-required');
    if (!validMigrationRecord(migration, scopeKey)) throw denial('migration-corrupt');
    if (migration.state !== 'indexeddb') throw denial('migration-pending');
    if (format !== undefined && !validRepositoryFormat(format)) throw denial('corrupt');
    if (!formatWritable(format)) throw denial('format-newer');
  }

  /**
   * Commit several documents as one unit. Entries:
   * - `{ id, expectedRevision, snapshot, metadata }` writes the next revision
   *   (expectedRevision 0 creates the document),
   * - `{ id, expectedRevision, delete: true }` purges an existing document
   *   (reserved documents are never deleted; `allowCorrupt` purges a head
   *   that cannot be read).
   * Options: `compact` names written documents whose history is discarded
   * (they named a deleted document); `redactMigration` (opt-in,
   * default false) removes purged and compacted documents
   * from the published manifest. Only a caller that settles the external
   * marker afterwards (portfolio store: syncMarker and confirmMigrationMarker)
   * asks for it; any other caller would leave `markerSync` pending for good
   * and block its own later rewrites (chain rule). A compaction of a
   * document the manifest still names needs the redaction
   * (`batch-contract-required` otherwise).
   * Result: `{ ok, operationId, results: [{ id, revision, digest } |
   * { id, deleted: true }], alreadyApplied, compacted, migration? }` or a
   * failure with `id`.
   */
  async function commitBatch(
    entries,
    { operationId, checkpoint = false, compact = [], redactMigration = false } = {},
  ) {
    if (
      !Array.isArray(entries) ||
      entries.length === 0 ||
      entries.length > BATCH_MAX_ENTRIES ||
      !identifier(operationId) ||
      !Array.isArray(compact) ||
      !compact.every(identifier)
    )
      return fail('batch-contract-required', 'prepare');
    if (getFence() === null)
      return fail('writer-conflict', 'prepare', { preservation: 'verified' });
    return safely('commit', async () => {
      const ids = new Set();
      const prepared = [];
      let bytes = 0;
      for (const entry of entries) {
        if (
          !isJsonRecord(entry) ||
          !identifier(entry.id) ||
          ids.has(entry.id) ||
          !Number.isSafeInteger(entry.expectedRevision) ||
          entry.expectedRevision < 0
        )
          return fail('batch-contract-required', 'prepare', { id: entry?.id });
        ids.add(entry.id);
        const check = validatorFor(entry.id);
        if (!check) return fail('reserved-validator-required', 'prepare', { id: entry.id });
        if (entry.delete === true) {
          if (isReservedDocumentId(entry.id))
            return fail('reserved-delete-refused', 'prepare', { id: entry.id });
          if (entry.expectedRevision < 1)
            return fail('batch-contract-required', 'prepare', { id: entry.id });
          prepared.push({
            id: entry.id,
            expectedRevision: entry.expectedRevision,
            delete: true,
            allowCorrupt: entry.allowCorrupt === true,
          });
          continue;
        }
        const metadata = entry.metadata ?? {};
        const bounded = parseRepositoryDocument({ snapshot: entry.snapshot, metadata });
        if (!bounded.ok || !isJsonRecord(entry.snapshot) || !isJsonRecord(metadata))
          return fail('invalid-data', 'prepare', {
            id: entry.id,
            details: bounded.reason,
            ...(Number.isFinite(bounded.maxBytes) ? { maxBytes: bounded.maxBytes } : {}),
          });
        // Detach before the first await, as saveRevision does.
        const content = JSON.parse(canonicalStringify(bounded.value));
        const checked = await check(content.snapshot);
        if (!checked?.ok)
          return fail('invalid-data', 'prepare', { id: entry.id, details: checked?.reason });
        bytes += bounded.bytes;
        if (bytes > BATCH_MAX_BYTES) return fail('batch-too-large', 'prepare');
        const digest = await canonicalHash(content);
        prepared.push({
          id: entry.id,
          expectedRevision: entry.expectedRevision,
          content,
          digest,
          // Operation record of THIS document: its own entry only, never the
          // digests of the other documents of the batch (no
          // record may confirm the content of a purged sibling).
          entryIntent: await canonicalHash({
            kind: 'repository-batch-entry',
            operationId,
            id: entry.id,
            expectedRevision: entry.expectedRevision,
            digest,
          }),
        });
      }
      const compacted = new Set(compact);
      for (const id of compacted)
        if (!prepared.some((entry) => entry.id === id && !entry.delete))
          return fail('batch-contract-required', 'prepare', { id, details: 'compact-not-written' });
      // Never overwrite an unreadable authoritative revision; the CAS below
      // still protects against changes racing this read-only check.
      for (const entry of prepared) {
        if (entry.delete) continue;
        const baseline = await load(entry.id);
        if (!baseline.ok && baseline.reason !== 'missing')
          return { ...baseline, phase: 'prepare', id: entry.id };
      }
      const intent = await canonicalHash({
        kind: 'repository-batch',
        checkpoint: checkpoint === true,
        entries: prepared.map((entry) =>
          entry.delete
            ? { id: entry.id, expectedRevision: entry.expectedRevision, delete: true }
            : { id: entry.id, expectedRevision: entry.expectedRevision, digest: entry.digest },
        ),
      });
      const deleted = new Set(prepared.filter((entry) => entry.delete).map((entry) => entry.id));
      const removed = new Set([...deleted, ...compacted]);
      const rewrite =
        redactMigration === true && removed.size
          ? await prepareMigrationRewrite(removed, { dropMissing: true })
          : null;
      if (redactMigration !== true && compacted.size) {
        // A compacted document loses its revision 1; a manifest entry that
        // still names it would fail every later verification.
        const kept = await prepareMigrationRewrite(compacted, { probe: true });
        if (kept)
          return fail('batch-contract-required', 'prepare', { details: 'compact-manifest' });
      }
      const fence = getFence();
      return guardedTransaction(
        (tx, done, guard) => {
          const meta = tx.objectStore('meta');
          const heads = tx.objectStore('heads');
          const lease = meta.get(leaseKey);
          const migration = meta.get(migrationKey);
          const format = meta.get(formatKey);
          const receipt = meta.get(batchKey(operationId));
          const batches = meta.get(batchesKey);
          const receiptKeys = meta.getAllKeys(batchRange());
          const headRequests = prepared.map((entry) => heads.get(key(entry.id)));
          let read = 0;
          const total = 6 + headRequests.length;
          const commit = guard(() => {
            if (++read !== total) return;
            checkWritable({
              lease: lease.result,
              migration: migration.result,
              format: format.result,
              fence,
            });
            const stored = receipt.result;
            if (stored !== undefined) {
              if (!isJsonRecord(stored) || stored.intent !== intent)
                throw denial('operation-conflict');
              done({
                ok: true,
                operationId,
                results: Array.isArray(stored.results) ? stored.results : [],
                alreadyApplied: true,
              });
              return;
            }
            if (rewrite && migration.result?.digest !== rewrite.expectedDigest)
              throw denial('migration-changed');
            const results = [];
            const time = now();
            const revisions = tx.objectStore('revisions');
            const operationsStore = tx.objectStore('operations');
            for (const [index, entry] of prepared.entries()) {
              const previous = headRequests[index].result;
              const valid = previous === undefined || validHead(previous, scopeKey, entry.id);
              if (entry.delete) {
                if (previous === undefined) throw denial('conflict', { id: entry.id });
                if (!valid && !entry.allowCorrupt) throw denial('corrupt', { id: entry.id });
                if (valid && previous.revision !== entry.expectedRevision)
                  throw denial('conflict', { id: entry.id });
                heads.delete(key(entry.id));
                revisions.delete(documentRange(entry.id));
                operationsStore.delete(documentRange(entry.id));
                results.push({ id: entry.id, deleted: true });
                continue;
              }
              if (!valid) throw denial('corrupt', { id: entry.id });
              if ((previous?.revision || 0) !== entry.expectedRevision)
                throw denial('conflict', { id: entry.id });
              const revision = entry.expectedRevision + 1;
              if (!Number.isSafeInteger(revision)) throw denial('revision-limit', { id: entry.id });
              const compactThis = compacted.has(entry.id);
              if (compactThis) {
                // The history named the deleted document. Every older
                // revision (checkpoints and the migration original included)
                // and every operation record go; the new head is the only
                // revision and the new protected checkpoint.
                revisions.delete(
                  IDBKeyRange.bound([scopeKey, entry.id], revKey(entry.id, revision), false, true),
                );
                operationsStore.delete(documentRange(entry.id));
              }
              const pinned = compactThis
                ? { checkpoints: [revision], pruned: [] }
                : checkpoint === true && previous
                  ? addCheckpoint(
                      previous.checkpoints,
                      previous.revision,
                      protectedRevisionOf(previous),
                    )
                  : { checkpoints: previous?.checkpoints.slice() || [], pruned: [] };
              const recent = compactThis
                ? [revision]
                : [...(previous?.recent || []), revision].slice(-recentRevisions);
              const operations = compactThis
                ? [operationId]
                : [...(previous?.operations || []), operationId].slice(-recentOperations);
              const protectedRevision = compactThis
                ? revision
                : Number.isSafeInteger(previous?.protected)
                  ? previous.protected
                  : null;
              revisions.add(
                {
                  scope: scopeKey,
                  id: entry.id,
                  revision,
                  digest: entry.digest,
                  content: entry.content,
                },
                revKey(entry.id, revision),
              );
              heads.put(
                {
                  scope: scopeKey,
                  id: entry.id,
                  revision,
                  digest: entry.digest,
                  name:
                    typeof entry.content.metadata.name === 'string'
                      ? entry.content.metadata.name.slice(0, 200)
                      : '',
                  updatedAt: new Date(time).toISOString(),
                  recent,
                  checkpoints: pinned.checkpoints,
                  operations,
                  ...(protectedRevision ? { protected: protectedRevision } : {}),
                },
                key(entry.id),
              );
              operationsStore.add(
                { intent: entry.entryIntent, revision, digest: entry.digest },
                opKey(entry.id, operationId),
              );
              if (!compactThis) {
                const expired = new Set(pinned.pruned);
                for (const old of previous?.recent || [])
                  if (!pinned.checkpoints.includes(old)) expired.add(old);
                for (const old of expired)
                  if (!recent.includes(old) && !pinned.checkpoints.includes(old))
                    revisions.delete(revKey(entry.id, old));
                for (const old of previous?.operations || [])
                  if (!operations.includes(old)) operationsStore.delete(opKey(entry.id, old));
              }
              results.push({ id: entry.id, revision, digest: entry.digest });
            }
            const outcome = {
              ok: true,
              operationId,
              results,
              alreadyApplied: false,
              compacted: [...compacted],
              ...(rewrite ? { migration: rewrite.summary } : {}),
            };
            deleteStaging(tx, deleted, guard);
            const { next: nextBatches, expired } = receiptRetention(
              batches.result,
              receiptKeys.result,
              operationId,
            );
            for (const old of expired) meta.delete(batchKey(old));
            redactReceipts(
              meta,
              nextBatches.filter((old) => old !== operationId),
              deleted,
              compacted,
              guard,
            );
            meta.put(nextBatches, batchesKey);
            // The receipt of a purge names no purged id and carries no
            // intent over it; a compaction receipt keeps its own new
            // revision and digest (they describe the new content only).
            meta.put(
              deleted.size
                ? {
                    intent: REDACTED_INTENT,
                    redacted: true,
                    results: results.map((entry) => redactedEntry(entry, deleted, new Set())),
                  }
                : { intent, results },
              batchKey(operationId),
            );
            if (rewrite) meta.put(rewrite.next, migrationKey);
            if (format.result === undefined) meta.put(currentRepositoryFormat(), formatKey);
            meta.put({ ...lease.result, expiresAt: time + REPOSITORY_LEASE_MS }, leaseKey);
            done(outcome);
          });
          for (const request of [
            lease,
            migration,
            format,
            receipt,
            batches,
            receiptKeys,
            ...headRequests,
          ])
            request.onsuccess = commit;
        },
        { timeoutMs: payloadTimeoutMs(bytes), durability: 'strict' },
      );
    });
  }

  /**
   * Purge one document (head, revisions, receipts, staging). The
   * manifest is rewritten only on request (`redactMigration: true`, see
   * commitBatch); by default its entry stays until a later rewrite drops
   * entries without a head.
   */
  async function deleteDocument(
    id,
    { expectedRevision, operationId, allowCorrupt = false, redactMigration = false } = {},
  ) {
    return commitBatch([{ id, expectedRevision, delete: true, allowCorrupt }], {
      operationId,
      redactMigration: redactMigration === true,
    });
  }

  /** Batch receipt lookup for reconciliation after an unknown outcome. */
  async function loadBatch(operationId) {
    if (!identifier(operationId)) return fail('batch-contract-required', 'read');
    return safely('read', () =>
      connection.transaction('meta', 'readonly', (tx, done) => {
        const request = tx.objectStore('meta').get(batchKey(operationId));
        request.onsuccess = () => {
          const stored = request.result;
          if (stored === undefined) {
            done({ ok: true, receipt: null, retention: RECENT_BATCHES });
            return;
          }
          if (!isJsonRecord(stored) || !Array.isArray(stored.results)) {
            done(fail('corrupt', 'read'));
            return;
          }
          done({ ok: true, receipt: { results: stored.results }, retention: RECENT_BATCHES });
        };
      }),
    );
  }

  /**
   * The external marker carries the identity of the rewritten manifest:
   * remove the pending `markerSync` (CAS on the manifest digest). Writer
   * lease required. `{ ok, confirmed }`; nothing to do is `ok` as well.
   */
  async function confirmMigrationMarker({ digest } = {}) {
    if (typeof digest !== 'string') return fail('migration-contract-required', 'prepare');
    if (getFence() === null)
      return fail('writer-conflict', 'prepare', { preservation: 'verified' });
    const fence = getFence();
    return safely('migration', () =>
      guardedTransaction((tx, done, guard) => {
        const meta = tx.objectStore('meta');
        const lease = meta.get(leaseKey);
        const migration = meta.get(migrationKey);
        let read = 0;
        const commit = guard(() => {
          if (++read !== 2) return;
          if (!leaseValid(lease.result, fence)) throw denial('writer-conflict');
          const manifest = migration.result;
          if (!validMigrationRecord(manifest, scopeKey)) throw denial('migration-corrupt');
          if (manifest.digest !== digest) throw denial('migration-changed');
          if (manifest.markerSync === undefined) {
            done({ ok: true, confirmed: false });
            return;
          }
          const confirmed = { ...manifest };
          delete confirmed.markerSync;
          meta.put(confirmed, migrationKey);
          done({ ok: true, confirmed: true });
        });
        lease.onsuccess = commit;
        migration.onsuccess = commit;
      }),
    );
  }

  /**
   * User-confirmed purge of the whole scope (reset). Requires the writer
   * lease and a writable format (`format-newer` is refused, verified).
   * Keeps the writer lease, the format and a PUBLISHED migration manifest
   * (the authority stays IndexedDB; writes remain possible), rewritten
   * without entries and with a random identity (`migration` in the result
   * for the marker). An unpublished staging manifest is removed with its
   * staging. Writes meta[scope, 'erased'].
   */
  async function purgeScope({ operationId, markerIdentity = null } = {}) {
    if (!identifier(operationId)) return fail('purge-contract-required', 'prepare');
    if (getFence() === null)
      return fail('writer-conflict', 'prepare', { preservation: 'verified' });
    const fence = getFence();
    return safely('purge', async () => {
      // `markerIdentity`: identity the external marker names now; lets the
      // reset run while a marker synchronisation is pending (liveness).
      const rewrite = await prepareMigrationRewrite(new Set(), { purge: true, markerIdentity });
      return guardedTransaction((tx, done, guard) => {
        const meta = tx.objectStore('meta');
        const lease = meta.get(leaseKey);
        const migration = meta.get(migrationKey);
        const format = meta.get(formatKey);
        const metaKeys = meta.getAllKeys(scopeRange());
        let read = 0;
        const commit = guard(() => {
          if (++read !== 4) return;
          if (!leaseValid(lease.result, fence)) throw denial('writer-conflict');
          // A newer format is never written, a purge included.
          if (format.result !== undefined && !validRepositoryFormat(format.result))
            throw denial('corrupt');
          if (!formatWritable(format.result)) throw denial('format-newer');
          const manifest = migration.result;
          const published =
            manifest !== undefined &&
            validMigrationRecord(manifest, scopeKey) &&
            manifest.state === 'indexeddb';
          if (
            published &&
            (!rewrite ||
              manifest.digest !== rewrite.expectedDigest ||
              JSON.stringify(manifest.markerSync ?? null) !== rewrite.expectedMarkerSync)
          )
            throw denial('migration-changed');
          for (const store of ['heads', 'revisions', 'operations', MIGRATION_STORE])
            tx.objectStore(store).delete(scopeRange());
          const keep = new Set([
            JSON.stringify(leaseKey),
            JSON.stringify(formatKey),
            ...(published ? [JSON.stringify(migrationKey)] : []),
          ]);
          let removed = 0;
          for (const metaKey of metaKeys.result || []) {
            if (keep.has(JSON.stringify(metaKey))) continue;
            meta.delete(metaKey);
            removed += 1;
          }
          if (published) meta.put(rewrite.next, migrationKey);
          const time = now();
          meta.put({ schema: 1, operationId, erasedAt: new Date(time).toISOString() }, erasedKey);
          meta.put({ ...lease.result, expiresAt: time + REPOSITORY_LEASE_MS }, leaseKey);
          done({
            ok: true,
            erased: true,
            operationId,
            migrationPublished: published,
            metaRemoved: removed,
            ...(published ? { migration: rewrite.summary } : {}),
          });
        });
        lease.onsuccess = commit;
        migration.onsuccess = commit;
        format.onsuccess = commit;
        metaKeys.onsuccess = commit;
      });
    });
  }

  /**
   * Byte census of the scope for reset verification: counts of heads,
   * revisions, receipts and staging records plus the meta keys left.
   */
  async function inspectScope() {
    return safely('read', () =>
      connection.transaction(STORES, 'readonly', (tx, done) => {
        const range = scopeRange();
        const requests = {
          heads: tx.objectStore('heads').count(range),
          revisions: tx.objectStore('revisions').count(range),
          operations: tx.objectStore('operations').count(range),
          staging: tx.objectStore(MIGRATION_STORE).count(range),
          meta: tx.objectStore('meta').getAllKeys(range),
          erased: tx.objectStore('meta').get(erasedKey),
          migration: tx.objectStore('meta').get(migrationKey),
        };
        let read = 0;
        const names = Object.keys(requests);
        for (const name of names)
          requests[name].onsuccess = () => {
            if (++read !== names.length) return;
            const manifest = requests.migration.result;
            done({
              ok: true,
              heads: requests.heads.result,
              revisions: requests.revisions.result,
              operations: requests.operations.result,
              staging: requests.staging.result,
              metaKeys: (requests.meta.result || []).map((entry) =>
                Array.isArray(entry) ? entry.slice(1).join('/') : String(entry),
              ),
              erased: isJsonRecord(requests.erased.result),
              // A manifest left after the reset names no document.
              manifestEntries: Array.isArray(manifest?.entries) ? manifest.entries.length : 0,
            });
          };
      }),
    );
  }

  /**
   * Trace scan: every record of this scope in every store (heads,
   * revisions, operation records, meta with receipts and the manifest,
   * migration staging), keys and values, against the id, name and tags of a
   * deleted document (repository-trace-scan.js). Records are read one by
   * one (cursors); only the hits are kept. `{ ok, clean, traces, shared,
   * sharedValues, records, durationMs }` (duration for the delete
   * telemetry and the cost measurement). `terms.shareFrom`: reserved
   * documents whose live exact strings share a name or tag (the registry);
   * `terms.shareCells` narrows that to cells (row level), `terms.mask`
   * lists survivor names and tags that mask a contained term
   * (repository-trace-scan.js). The mask applies only to
   * survivor data: the shared cells of a `shareFrom`
   * document and the documents in `terms.maskDocuments` (the surviving
   * projects); every other record is matched without it.
   */
  async function scanScope(terms = {}) {
    let matcher;
    try {
      matcher = createTraceMatcher(terms);
    } catch {
      return fail('trace-scan-contract-required', 'read');
    }
    const shareFrom = Array.isArray(terms.shareFrom) ? terms.shareFrom.filter(identifier) : [];
    // `terms.shareCells`: `{ [shareFrom id]: [cell key] }`.
    const sharedCells = new Map();
    for (const id of shareFrom) {
      const cells = terms.shareCells?.[id];
      if (Array.isArray(cells) && cells.length)
        sharedCells.set(
          id,
          cells.filter((cell) => typeof cell === 'string' && cell),
        );
    }
    const maskDocuments = new Set(
      (Array.isArray(terms.maskDocuments) ? terms.maskDocuments : []).filter(
        (id) => identifier(id) && id !== terms.id,
      ),
    );
    const started = performance.now();
    return safely('read', async () => {
      const captured = await connection.transaction(STORES, 'readonly', (tx, done) => {
        const hits = [];
        const live = new Map();
        let records = 0;
        let pending = STORES.length;
        const finish = () => {
          if (--pending === 0) done({ hits, live, records });
        };
        for (const name of STORES) {
          const cursor = tx.objectStore(name).openCursor(scopeRange());
          cursor.onsuccess = () => {
            const current = cursor.result;
            if (!current) {
              finish();
              return;
            }
            records += 1;
            const value = current.value;
            if (name === 'heads' && isJsonRecord(value) && typeof value.id === 'string')
              live.set(value.id, value.revision);
            const docId = Array.isArray(current.primaryKey) ? current.primaryKey[1] : null;
            const document = name === 'heads' || name === 'revisions';
            const reservedDoc =
              document && typeof docId === 'string' && isReservedDocumentId(docId);
            // Row level: in a document with shared cells
            // only those cells share a term, the rest is checked as values.
            const split = reservedDoc ? splitSharedCells(value, sharedCells.get(docId)) : null;
            // Survivor names mask a contained term only in survivor data:
            // the shared cells (project list) and the
            // documents of surviving projects; any other record unmasked.
            let found;
            if (split) {
              found = [
                ...new Set([
                  ...matcher.match(current.primaryKey, split.rest),
                  ...matcher.match(current.primaryKey, split.shared, { mask: true }),
                ]),
              ];
            } else {
              found = matcher.match(current.primaryKey, value, {
                mask: document && !reservedDoc && maskDocuments.has(docId),
              });
            }
            if (found.length) {
              hits.push({
                store: name,
                terms: found,
                id: docId,
                revision: isJsonRecord(value) ? value.revision : null,
                // Exact name/tag values (shared only when the record is live).
                exact: document ? matcher.matchExact(split ? split.shared : value) : [],
                // Name/tag terms in the string values of a reserved document
                // (keys skipped): its live trace rule.
                ...(reservedDoc && (split || !shareFrom.includes(docId))
                  ? { values: matcher.matchValues(split ? split.rest : value) }
                  : {}),
              });
            }
            current.continue();
          };
        }
      });
      // Live state: the head record of an existing document and its current
      // revision. Everything else (older revisions, receipts, operation
      // records, manifest, staging) is history.
      const hits = captured.hits.map((hit) => ({
        store: hit.store,
        terms: hit.terms,
        exact: hit.exact,
        ...(Array.isArray(hit.values) ? { values: hit.values } : {}),
        id: hit.id,
        reserved:
          (hit.store === 'heads' || hit.store === 'revisions') &&
          typeof hit.id === 'string' &&
          isReservedDocumentId(hit.id),
        live:
          hit.store === 'heads' ||
          (hit.store === 'revisions' &&
            captured.live.has(hit.id) &&
            captured.live.get(hit.id) === hit.revision),
      }));
      const evaluated = evaluateTraceHits(matcher, hits, { shareFrom });
      return {
        ok: true,
        ...evaluated,
        records: captured.records,
        durationMs: Math.round(performance.now() - started),
      };
    });
  }

  /**
   * Raw records of one document for an export of last resort:
   * the stored head and every stored revision record exactly as they are,
   * without format, digest or validator checks. Never used to restore data
   * into the application; it lets a damaged document leave the browser as
   * bytes instead of `null` before a user-confirmed reset.
   */
  async function loadRaw(id) {
    if (!identifier(id)) return fail('invalid-id', 'read');
    return safely('read', () =>
      connection.transaction(['heads', 'revisions'], 'readonly', (tx, done) => {
        const head = tx.objectStore('heads').get(key(id));
        const revisions = tx.objectStore('revisions').getAll(documentRange(id));
        let read = 0;
        const complete = () => {
          if (++read !== 2) return;
          done({
            ok: true,
            id,
            head: head.result === undefined ? null : head.result,
            revisions: Array.isArray(revisions.result) ? revisions.result : [],
          });
        };
        head.onsuccess = complete;
        revisions.onsuccess = complete;
      }),
    );
  }

  return {
    commitBatch,
    deleteDocument,
    loadBatch,
    confirmMigrationMarker,
    purgeScope,
    inspectScope,
    scanScope,
    loadRaw,
  };
}
