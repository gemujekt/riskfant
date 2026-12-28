#!/usr/bin/env node
// The browser writes localStorage to disk later than IndexedDB. A crash shortly after an assessment was
// deleted, or after all data was deleted, brings an earlier authority marker back; the assessments left
// in the database must open all the same. A marker this database never had stays locked.
import assert from 'node:assert/strict';
import { createIndexedDbDouble } from './helpers/indexeddb-double.mjs';

const double = createIndexedDbDouble();
Object.assign(globalThis, { indexedDB: double.indexedDB, IDBKeyRange: double.IDBKeyRange });
const cells = new Map();
const store = {
  get length() {
    return cells.size;
  },
  key: (index) => [...cells.keys()][index] ?? null,
  getItem: (key) => cells.get(key) ?? null,
  setItem: (key, value) => void cells.set(key, String(value)),
  removeItem: (key) => void cells.delete(key),
};
globalThis.localStorage = store;

const { ensurePortfolioRepository } = await import('../src/portfolio/portfolio-first-start.js');
const { createAssessmentRepository } =
  await import('../src/core/persistence/assessment-repository.js');
const authority = await import('../src/core/persistence/storage-authority.js');
const { portfolioRepositoryContract } =
  await import('../src/portfolio/portfolio-repository-documents.js');
const { canonicalHashSync, canonicalStringify } = await import('../src/export/integrity.js');
const { ASSESSMENT_STORAGE_AUTHORITY_KEY: KEY } = await import('../src/core/storage-key-policy.js');

const scope = authority.offlineAssessmentScope();
const inspect = () => authority.inspectStorageAuthority({ scope, store });
const assertOwnership = () => ({ ok: true, vacant: true });
const started = await ensurePortfolioRepository({ scope, store, assertOwnership });
assert.equal(started.ok, true, JSON.stringify(started));
const first = store.getItem(KEY);

const repository = createAssessmentRepository({
  scope,
  writerId: 'test-writer',
  ...portfolioRepositoryContract(),
});
await repository.acquireWriter();
/** The marker follows a rewritten manifest, then the database drops the pending synchronisation. */
async function follow(migration) {
  const synced = authority.syncOfflineStorageMarker({ scope, store, manifest: migration });
  assert.equal(synced.ok, true, synced.reason);
  assert.equal((await repository.confirmMigrationMarker({ digest: migration.digest })).ok, true);
}
/** What the portfolio boot does with a marker that lags behind. */
async function settle() {
  const marker = authority.readOfflineStorageMarkerIdentity({ scope, store });
  const status = await repository.getMigrationStatus({ marker });
  assert.ok(status.markerSync, 'the lagging marker is recognised');
  await follow({ ...status, previous: status.markerSync });
  const now = await inspect();
  assert.equal(now.ok, true);
  assert.equal(now.markerSyncPending, false);
}

// The registry without the deleted assessment: written without its history, as the portfolio does it.
const removed = await repository.commitBatch(
  [{ id: '__registry__', expectedRevision: 1, snapshot: {}, metadata: {} }],
  { operationId: 'delete-1', compact: ['__registry__'], redactMigration: true },
);
assert.equal(removed.ok, true, JSON.stringify(removed));
await follow(removed.migration);
const afterDelete = store.getItem(KEY);
assert.notEqual(afterDelete, first);
assert.equal((await inspect()).ok, true, 'no crash');

store.setItem(KEY, first);
let state = await inspect();
assert.equal(state.ok, true, `crash after a deletion: ${state.reason}`);
assert.equal(state.markerSyncPending, true);
await settle();

// Deleting all data gives the manifest another identity.
const purged = await repository.purgeScope({ operationId: 'purge-1' });
assert.equal(purged.ok, true, JSON.stringify(purged));
await follow(purged.migration);
store.setItem(KEY, afterDelete);
state = await inspect();
assert.equal(state.ok, true, `crash after deleting all data: ${state.reason}`);
await settle();

// A profile that version 1.0.1 locked holds no list: the first identity is known all the same.
const meta = [...double.databases.values()][0].stores.get('meta');
const manifestRow = [...meta.values()].find((row) => row.key[1] === 'migration');
assert.ok(manifestRow.value.formerMarkers.length <= 4, 'the list stays short');
delete manifestRow.value.formerMarkers;
store.setItem(KEY, first);
assert.equal((await inspect()).ok, true, 'profile locked by version 1.0.1');

// Never accepted: an identity this database does not know (a newer copy of it wrote the marker), or
// another database.
const { checksum: _, ...record } = JSON.parse(first);
const marker = (change) => {
  const changed = { ...record, ...change };
  return canonicalStringify({ ...changed, checksum: canonicalHashSync(changed) });
};
for (const change of [
  { migrationId: `redacted-${'f'.repeat(32)}`, sourceDigest: `sha256:${'1'.repeat(64)}` },
  { sourceDigest: `sha256:${'1'.repeat(64)}` },
]) {
  store.setItem(KEY, marker(change));
  assert.equal((await inspect()).reason, 'storage-authority-conflict', JSON.stringify(change));
}
store.setItem(KEY, marker({ repositoryId: '00000000-0000-4000-8000-000000000000' }));
assert.equal((await inspect()).reason, 'storage-authority-repository-changed');
console.log('Marker after a crash: ok');
