#!/usr/bin/env node
import assert from 'node:assert/strict';
const { rememberWorkspaceHandle, isWorkspaceStorageAvailable } =
  await import('../src/portfolio/file-workspace-store.js');
const { getProject, listProjects } = await import('../src/portfolio/projects-store.js');
const { installPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
// The project metadata lives in the registry document of the repository.
await installPortfolioRepositoryDouble({
  projects: [{ id: 'handle-target', name: 'Handle fixture' }],
});
const registry = () => JSON.stringify(listProjects());
const before = registry();
await assert.rejects(
  rememberWorkspaceHandle('handle-target', { name: 'fixture.json' }),
  (error) => error.reason === 'unsupported',
);
assert.equal(registry(), before, 'unsupported IndexedDB must not mark project as linked');

Object.defineProperty(globalThis, 'indexedDB', {
  configurable: true,
  get() {
    throw new DOMException('Storage policy denied', 'SecurityError');
  },
});
assert.equal(
  isWorkspaceStorageAvailable(),
  false,
  'denied getter is an optional capability failure',
);
await assert.rejects(
  rememberWorkspaceHandle('handle-target', { name: 'denied.json' }),
  (error) => error.reason === 'unsupported',
);
assert.equal(registry(), before, 'denied storage must not change project metadata');
delete globalThis.indexedDB;

// Lifecycle mechanics run in real browsers separately. This deterministic
// completed-transaction stub isolates the metadata-after-handle failure boundary.
const handles = new Map();
globalThis.indexedDB = {
  open() {
    const req = {
      result: {
        close() {},
        transaction() {
          const tx = { objectStore: () => ({ put: (record, key) => handles.set(key, record) }) };
          queueMicrotask(() => tx.oncomplete());
          return tx;
        },
      },
    };
    queueMicrotask(() => req.onsuccess());
    return req;
  },
};
await assert.rejects(
  rememberWorkspaceHandle('missing-project', { name: 'keep-recoverable.json' }),
  (error) => error.reason === 'workspace-link-metadata-failed' && error.handlePreserved === true,
);
assert.equal(handles.get('missing-project').fileName, 'keep-recoverable.json');
const linked = await rememberWorkspaceHandle('handle-target', { name: 'valid.json' });
assert.equal(linked.fileName, 'valid.json');
assert.equal(getProject('handle-target').workspaceFileName, 'valid.json');
console.log(
  'Workspace handle failures: unsupported storage and metadata failure never report a successful link; successful linking retained.',
);
