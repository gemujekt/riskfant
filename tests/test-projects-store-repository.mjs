#!/usr/bin/env node
/**
 * Project store on the portfolio repository: creation commits document and
 * registry row together, metadata patches and document writes go through the
 * repository, the pointer switch hydrates the working document, and a delete
 * reports complete only when no trace scan finds the project.
 */
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = {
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
globalThis.sessionStorage = {
  get length() {
    return 0;
  },
  key: () => null,
  getItem: () => null,
  setItem() {},
  removeItem() {},
  clear() {},
};

const store = await import('../src/portfolio/projects-store.js');
const { readWorkingCell } = await import('../src/core/persistence/assessment-store.js');
const { installPortfolioRepositoryDouble } = await import(
  './helpers/portfolio-repository-double.mjs'
);
const AUTOSAVE = 'riskfant_risk_assessment_autosave';

const warn = console.warn;
console.warn = () => {};
try {
  const { repository } = await installPortfolioRepositoryDouble();
  assert.deepEqual(store.listProjects(), []);
  assert.equal(store.getActiveProjectId(), null);

  // Creation: document and registry row in one batch.
  const created = await store.createProjectWithSnapshot(
    { id: 'project-a', name: 'Alpha', tags: ['team-a'] },
    { [AUTOSAVE]: '{"system":{"desc":"alpha"}}' },
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  assert.equal(store.getProject('project-a').name, 'Alpha');
  assert.deepEqual(store.loadSnapshotFor('project-a'), {
    [AUTOSAVE]: '{"system":{"desc":"alpha"}}',
  });
  const invalid = await store.createProjectWithSnapshot({ name: 'Bad' }, { foreign_key: 'x' });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, 'project-creation-snapshot-invalid');
  assert.equal(store.listProjects().length, 1, 'a refused creation adds no row');

  // A refused commit adds nothing.
  repository.faults.batch = () => ({ reason: 'quota', preservation: 'verified' });
  const refused = await store.createProjectWithSnapshot({ id: 'project-x', name: 'X' }, {});
  assert.equal(refused.ok, false);
  assert.equal(store.getProject('project-x'), null);
  assert.equal(await store.updateProject('project-a', { name: 'Not stored' }), null);
  assert.equal(store.getProject('project-a').name, 'Alpha');
  repository.faults.batch = null;

  // Metadata patch.
  const patched = await store.updateProject('project-a', { name: 'Alpha 2' });
  assert.equal(patched.name, 'Alpha 2');
  assert.equal(store.getProject('project-a').name, 'Alpha 2');
  assert.equal(await store.updateProject('missing', { name: 'none' }), null);

  // Document write of a non-active project with metadata sync.
  const persisted = await store.persistSnapshotObjectAndSyncMeta('project-a', {
    [AUTOSAVE]: '{"system":{"desc":"alpha v2"}}',
  });
  assert.equal(persisted.ok, true, JSON.stringify(persisted));
  assert.deepEqual(store.readSnapshotForMutation('project-a').snapshot, {
    [AUTOSAVE]: '{"system":{"desc":"alpha v2"}}',
  });
  assert.equal(
    (await store.persistSnapshotObjectAndSyncMeta('project-a', { foreign_key: 'x' })).ok,
    false,
    'only project-owned cells enter a document',
  );

  // Opening a project is a head switch of the working document.
  const opened = await store.setActiveProjectId('project-a');
  assert.equal(opened.ok, true, JSON.stringify(opened));
  assert.equal(store.getActiveProjectId(), 'project-a');
  assert.equal(readWorkingCell(AUTOSAVE), '{"system":{"desc":"alpha v2"}}');
  assert.equal(store.captureSnapshotForSwap().ok, true);
  assert.equal(store.persistSnapshotAndSyncMeta('').ok, false);
  assert.equal((await store.persistSnapshotAndSyncMeta('project-a')).ok, true);
  assert.equal(store.getProject('project-a').name, 'Alpha 2', 'a document without a name keeps it');

  // The registry name follows the name the document carries.
  await store.persistSnapshotObjectAndSyncMeta('project-a', {
    [AUTOSAVE]: '{"project":{"name":"Alpha 3"},"system":{"name":"Alpha 3"}}',
  });
  assert.equal((await store.persistSnapshotAndSyncMeta('project-a')).ok, true);
  assert.equal(store.getProject('project-a').name, 'Alpha 3');
  await store.updateProject('project-a', { name: 'Alpha' });

  // Delete: row and document go; the scans find no trace.
  await store.createProjectWithSnapshot({ id: 'project-b', name: 'Beta' }, {});
  const deleted = await store.deleteProject('project-a');
  assert.equal(deleted.ok, true, JSON.stringify(deleted));
  assert.equal(deleted.wasActive, true);
  assert.deepEqual(deleted.remainingCopies, [], JSON.stringify(deleted));
  assert.equal(deleted.complete, true);
  assert.equal(store.getProject('project-a'), null);
  assert.deepEqual(store.loadSnapshotFor('project-a'), {});
  assert.equal(store.getActiveProjectId(), null, 'deleting the open project returns to the overview');
  assert.equal((await store.deleteProject('project-a')).reason, 'project-not-found');

  // A browser-profile cell that still names the project is reported.
  values.set('riskfant.gdpr.v1.backup', '[{"project":"Beta"}]');
  const traced = await store.deleteProject('project-b');
  assert.equal(traced.ok, true);
  assert.equal(traced.complete, false);
  assert.deepEqual(traced.remainingCopies, [store.LOCAL_STORAGE_TRACES]);
  console.log(
    'projects-store repository: creation, patch, document write, head switch and delete traces passed',
  );
} finally {
  console.warn = warn;
}
