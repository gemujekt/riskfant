#!/usr/bin/env node
/**
 * Deletion console: the working-file links (IndexedDB
 * riskfant_assessment_file_workspace_v1:<partition> / workspace_handles), including a
 * private key kept for continuous saving of an encrypted working file, are
 * removed by the full deletion and verified by reading the store back.
 *
 * A small in-memory IndexedDB double covers the request/transaction contract
 * that createIndexedDbConnection relies on (open/upgrade, databases(),
 * readonly/readwrite transactions, count/clear/put/get). Real-engine
 * behaviour is covered by the browser lanes.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const localValues = new Map();
function webStorage(values) {
  return {
    get length() {
      return values.size;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    getItem(key) {
      return values.has(String(key)) ? values.get(String(key)) : null;
    },
    setItem(key, value) {
      values.set(String(key), String(value));
    },
    removeItem(key) {
      values.delete(String(key));
    },
    clear() {
      values.clear();
    },
  };
}
globalThis.localStorage = webStorage(localValues);
globalThis.sessionStorage = webStorage(new Map());

/** In-memory IndexedDB double: databases -> stores -> Map. */
function createIndexedDbDouble({ enumerate = true, brokenClear = false } = {}) {
  const databases = new Map();
  const later = (fn) => queueMicrotask(fn);
  function request() {
    return { result: undefined, error: null, onsuccess: null, onerror: null };
  }
  function makeDb(name) {
    const entry = databases.get(name);
    return {
      objectStoreNames: { contains: (store) => entry.stores.has(store) },
      createObjectStore(store) {
        entry.stores.set(store, new Map());
      },
      close() {},
      transaction(storeName, mode) {
        const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
        let pending = 0;
        let finished = false;
        const settle = () => {
          if (pending === 0 && !finished) {
            finished = true;
            later(() => tx.oncomplete?.());
          }
        };
        const store = entry.stores.get(storeName);
        if (!store) throw new DOMException('missing store', 'NotFoundError');
        const op = (fn) => {
          const req = request();
          pending += 1;
          later(() => {
            req.result = fn();
            req.onsuccess?.();
            pending -= 1;
            settle();
          });
          return req;
        };
        tx.objectStore = () => ({
          count: () => op(() => store.size),
          clear: () =>
            op(() => {
              if (mode !== 'readwrite') throw new Error('readonly');
              if (!brokenClear) store.clear();
            }),
          put: (value, key) => op(() => store.set(key, value)),
          get: (key) => op(() => store.get(key)),
          delete: (key) => op(() => store.delete(key)),
        });
        later(settle);
        return tx;
      },
    };
  }
  const factory = {
    open(name, version) {
      const req = request();
      later(() => {
        const exists = databases.has(name);
        if (!exists) databases.set(name, { version, stores: new Map() });
        req.result = makeDb(name);
        if (!exists) {
          req.transaction = { abort() {} };
          req.onupgradeneeded?.({ oldVersion: 0, newVersion: version });
        }
        req.onsuccess?.();
      });
      return req;
    },
    _databases: databases,
  };
  if (enumerate)
    factory.databases = async () => [...databases.keys()].map((name) => ({ name, version: 1 }));
  return factory;
}

/** Seeds records through a separate, upgrade-capable open of the double (the
 * module's shared connection stays bound to the double it first opened). */
function seed(idb, records) {
  return new Promise((resolve) => {
    const req = idb.open(WORKSPACE_DATABASE_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('workspace_handles');
    req.onsuccess = () => {
      const target = idb._databases
        .get(WORKSPACE_DATABASE_NAME)
        .stores.get('workspace_handles');
      for (const [key, value] of Object.entries(records)) target.set(key, value);
      resolve();
    };
  });
}

const store = await import('../src/portfolio/file-workspace-store.js');
const {
  DB_NAME,
  WORKSPACE_DATABASE_NAME,
  STORE_NAME,
  purgeWorkspaceHandles,
  putWorkspaceHandle,
  readWorkspaceHandle,
} = store;
assert.equal(DB_NAME, 'riskfant_assessment_file_workspace_v1');
// The build owns its links in its own storage partition (src/core/storage-partition.js).
assert.equal(WORKSPACE_DATABASE_NAME, `${DB_NAME}:partition-riskfant`);

// 1. No IndexedDB at all: nothing can have been stored; nothing to verify.
delete globalThis.indexedDB;
assert.deepEqual(await purgeWorkspaceHandles(), {
  ok: true,
  cleared: 0,
  remaining: 0,
  absent: true,
});

// 2. Database absent: verified absence, and the purge does not create it.
globalThis.indexedDB = createIndexedDbDouble();
const absent = await purgeWorkspaceHandles();
assert.equal(absent.ok, true);
assert.equal(absent.absent, true);
assert.equal(
  globalThis.indexedDB._databases.has(WORKSPACE_DATABASE_NAME),
  false,
  'purge must not create the database',
);

// 3. Stored links incl. a private key are cleared and read back as empty.
await putWorkspaceHandle('project-a', {
  kind: 'local-sync-file',
  fileName: 'a.json',
  privateKey: null,
});
await putWorkspaceHandle('project-b', {
  kind: 'local-encrypted-vault-file',
  fileName: 'b.vault',
  privateKey: { kty: 'RSA', d: 'secret' },
});
assert.equal((await readWorkspaceHandle('project-b')).privateKey.d, 'secret');
const purged = await purgeWorkspaceHandles();
assert.deepEqual(purged, { ok: true, cleared: 2, remaining: 0 });
assert.equal(globalThis.indexedDB._databases.get(WORKSPACE_DATABASE_NAME).stores.get(STORE_NAME).size, 0);
assert.equal(await readWorkspaceHandle('project-b'), null, 'private key gone after the purge');

// 4. A clear that does not take effect is caught by the read-back check.
{
  const fresh = createIndexedDbDouble({ brokenClear: true });
  globalThis.indexedDB = fresh;
  await seed(fresh, { 'project-c': { privateKey: {} } });
  const result = await purgeWorkspaceHandles();
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'workspace-handles-not-cleared');
  assert.equal(result.remaining, 1);
}

// 5. Without databases() enumeration the shared connection clears the store.
{
  const noEnum = createIndexedDbDouble({ enumerate: false });
  globalThis.indexedDB = noEnum;
  const result = await purgeWorkspaceHandles();
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.remaining, 0);
}

// 6. The full deletion transaction includes the links (independent of the
// settings option) and fails closed when they cannot be verified. The
// portfolio runs on the repository double; the assessment cells of this
// browser profile are deleted together with it.
const { clearKnownStorageDataSafely } = await import('../src/portfolio/storage-registry.js');
const { installPortfolioRepositoryDouble, writeRepositoryAuthorityMarker } =
  await import('./helpers/portfolio-repository-double.mjs');
const installRepository = async () => {
  await writeRepositoryAuthorityMarker();
  await installPortfolioRepositoryDouble({ projects: [{ id: 'project-d', name: 'Purge fixture' }] });
};
{
  const idb = createIndexedDbDouble();
  globalThis.indexedDB = idb;
  await installRepository();
  await seed(idb, { 'project-d': { kind: 'local-encrypted-vault-file', privateKey: { d: 'x' } } });
  localValues.set('riskfant_risk_assessment_autosave', '{}');
  const result = await clearKnownStorageDataSafely({ quiesceWriters: () => ({ ok: true }) });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.phase, 'verified');
  assert.deepEqual(result.workingFileLinks, { ok: true, cleared: 1, remaining: 0 });
  assert.equal(result.deletedCount, 2, 'browser-profile cell + one working-file link');
  assert.equal(idb._databases.get(WORKSPACE_DATABASE_NAME).stores.get(STORE_NAME).size, 0);
}
{
  const idb = createIndexedDbDouble({ brokenClear: true });
  globalThis.indexedDB = idb;
  await installRepository();
  await seed(idb, { 'project-e': { kind: 'local-sync-file' } });
  const result = await clearKnownStorageDataSafely({ quiesceWriters: () => ({ ok: true }) });
  assert.equal(result.ok, false);
  assert.equal(result.phase, 'verification');
  assert.equal(result.reason, 'workspace-handles-not-cleared');
  assert.ok(result.remainingEntries.some((entry) => entry.storage === 'indexeddb'));
}

// 7. The registry reaches the store only through a dynamic import, so the
// IndexedDB working-file module stays out of the registry's static graph.
const registrySource = readFileSync('src/portfolio/storage-registry.js', 'utf8');
assert.match(
  registrySource,
  /async function workingFileLinkStore\(\) \{\s*return import\('\.\/file-workspace-store\.js'\);/,
);
assert.doesNotMatch(registrySource, /^import .*file-workspace-store/m, 'no static import');

console.log(
  'Workspace handle purge: links and private keys removed and read back; fail-closed when not verified.',
);
