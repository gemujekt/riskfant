#!/usr/bin/env node
/**
 * AI inventory on the repository document `__systems__`: every mutation is
 * one portfolio transaction. A refused commit leaves systems, links and merge
 * suggestions exactly as they were; a damaged, duplicate or invalid cell is
 * never repaired by an overwrite.
 */
import assert from 'node:assert/strict';

const store = await import('../src/portfolio/systems-store.js');
const { readPortfolioCell } = await import('../src/portfolio/portfolio-repository-store.js');
const { PORTFOLIO_SYSTEMS_DOCUMENT_ID } = await import(
  '../src/portfolio/portfolio-repository-documents.js'
);
const { KEY_SYSTEMS, KEY_SYSTEM_LINKS, KEY_SYSTEM_MERGE_SUGGESTIONS } = await import(
  '../src/portfolio/constants.js'
);
const { installPortfolioRepositoryDouble } = await import(
  './helpers/portfolio-repository-double.mjs'
);

const projects = [
  { id: 'project-a', name: 'Project A' },
  { id: 'project-b', name: 'Project B' },
];
const install = (systemsDocument = {}) =>
  installPortfolioRepositoryDouble({
    projects,
    documents: { [PORTFOLIO_SYSTEMS_DOCUMENT_ID]: systemsDocument },
  });
const rawState = () => ({
  systems: readPortfolioCell(KEY_SYSTEMS),
  links: readPortfolioCell(KEY_SYSTEM_LINKS),
  suggestions: readPortfolioCell(KEY_SYSTEM_MERGE_SUGGESTIONS),
});

const warn = console.warn;
console.warn = () => {};
try {
  let { repository } = await install();
  assert.equal((await store.createSystem({ id: 'sys-a', name: 'System A', tags: ['a'] })).ok, true);
  assert.equal((await store.createSystem({ id: 'sys-b', name: 'System B', tags: ['b'] })).ok, true);
  assert.equal((await store.linkProjectToSystem('project-b', 'sys-b')).ok, true);
  assert.deepEqual(store.projectIdsForSystem('sys-b'), ['project-b']);
  const systems = JSON.parse(readPortfolioCell(KEY_SYSTEMS));

  // A refused commit changes nothing, whichever mutation it carries.
  ({ repository } = await install({
    [KEY_SYSTEMS]: JSON.stringify(systems),
    [KEY_SYSTEM_LINKS]: JSON.stringify({ 'project-b': 'sys-b' }),
    [KEY_SYSTEM_MERGE_SUGGESTIONS]: JSON.stringify([
      { id: 'merge-ab', keepId: 'sys-a', dropId: 'sys-b', reason: 'name' },
    ]),
  }));
  const baseline = rawState();
  repository.faults.batch = () => ({ reason: 'quota', preservation: 'verified' });
  const refusedDelete = await store.deleteSystem('sys-b');
  assert.equal(refusedDelete.ok, false, 'a refused commit fails the delete');
  assert.deepEqual(rawState(), baseline, 'delete keeps systems, links and suggestions');
  const refusedMerge = await store.mergeSystems('sys-a', 'sys-b');
  assert.equal(refusedMerge.ok, false, 'a refused commit fails the merge');
  assert.deepEqual(rawState(), baseline, 'merge keeps systems, links and suggestions');
  const refusedLink = await store.linkProjectToSystem('project-a', 'sys-a');
  assert.equal(refusedLink.ok, false, 'a refused commit fails the link');
  assert.deepEqual(rawState(), baseline, 'the link cell stays exact');
  repository.faults.batch = null;

  // One commit moves every related cell together.
  const merged = await store.mergeSystems('sys-a', 'sys-b');
  assert.equal(merged.ok, true);
  assert.equal(store.getSystem('sys-b'), null);
  assert.deepEqual(store.projectIdsForSystem('sys-a'), ['project-b']);
  assert.deepEqual(JSON.parse(readPortfolioCell(KEY_SYSTEM_MERGE_SUGGESTIONS)), []);

  // A damaged cell is never overwritten.
  const corruptRaw = '{not-json';
  await install({ [KEY_SYSTEMS]: corruptRaw });
  const corruptUpdate = await store.updateSystem('sys-a', { name: 'Must not overwrite' });
  assert.equal(corruptUpdate.ok, false);
  assert.equal(corruptUpdate.error, 'storage');
  assert.equal(readPortfolioCell(KEY_SYSTEMS), corruptRaw, 'strict mutation read keeps damage');

  const duplicateRaw = JSON.stringify([systems[0], { ...systems[0] }]);
  await install({ [KEY_SYSTEMS]: duplicateRaw });
  const duplicateUpdate = await store.updateSystem('sys-a', { name: 'No repair by overwrite' });
  assert.equal(duplicateUpdate.ok, false);
  assert.match(duplicateUpdate.detail, /duplicate-id/);
  assert.equal(readPortfolioCell(KEY_SYSTEMS), duplicateRaw, 'duplicate ids stay untouched');

  const invalidRaw = JSON.stringify([systems[0], { id: 'broken' }]);
  await install({ [KEY_SYSTEMS]: invalidRaw });
  const invalidCreate = await store.createSystem({ id: 'sys-c', name: 'Must not append' });
  assert.equal(invalidCreate.ok, false);
  assert.match(invalidCreate.detail, /entry-invalid/);
  assert.equal(readPortfolioCell(KEY_SYSTEMS), invalidRaw, 'an invalid element stays untouched');
  console.log(
    'systems-store atomicity: refused commits keep every cell, merges commit together, damaged cells stay untouched',
  );
} finally {
  console.warn = warn;
}
