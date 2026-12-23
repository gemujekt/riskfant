#!/usr/bin/env node
import assert from 'node:assert/strict';

const storage = new Map();

globalThis.localStorage = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
  removeItem(key) {
    storage.delete(key);
  },
  clear() {
    storage.clear();
  },
};

// The GDPR mirror is written as a commit of the assessment store, here the working document of
// the active project on the repository double. Assertions read through the working document.
const { openAssessmentStore, readWorkingCell } = await import(
  '../src/core/persistence/assessment-store.js'
);
const { installPortfolioRepositoryDouble } = await import('./helpers/portfolio-repository-double.mjs');
const { GDPR_STORAGE_KEY: GDPR_KEY } = await import('../src/core/dsgvo-state.js');
await installPortfolioRepositoryDouble({
  projects: [{ id: 'p1', name: 'GDPR fixture' }],
  activeProjectId: 'p1',
  documents: { p1: { [GDPR_KEY]: '{"answers":{"scope-1":"yes"}}' } },
});

const { setState, resetState } = await import('../src/core/state.js');
const {
  GDPR_STORAGE_KEY,
} = await import('../src/core/dsgvo-state.js');
const {
  clearPersistedGdprRuntimeState,
  persistGdprRuntimeState,
  teardownGdprPersistence,
} = await import('../src/core/dsgvo-persistence.js');

async function settleCommits() {
  await new Promise((resolve) => queueMicrotask(resolve));
  await openAssessmentStore().whenIdle();
}

const readMirror = () => JSON.parse(readWorkingCell(GDPR_STORAGE_KEY));

console.log('DSGVO modern persistence');

await settleCommits();
assert.equal(
  readWorkingCell(GDPR_STORAGE_KEY),
  '{"answers":{"scope-1":"yes"}}',
  'booting the persistence module must not overwrite existing snapshots',
);

resetState('gdpr');
setState('gdpr', {
  sectionAnswers: {
    scope: {
      'scope-1': 'yes',
    },
  },
  comments: {
    'scope-1': 'comment retained',
  },
  section: 'scope',
});
await settleCommits();

const persisted = readMirror();
assert.equal(persisted.answers['scope-1'], 'yes');
assert.equal(persisted.sectionAnswers.scope['scope-1'], 'yes');
assert.equal(persisted.comments['scope-1'], 'comment retained');
assert.equal(persisted.section, 'scope');

assert.equal(clearPersistedGdprRuntimeState(), true);
await settleCommits();
assert.equal(readWorkingCell(GDPR_STORAGE_KEY), null);

assert.equal(
  persistGdprRuntimeState({
    answers: { 'rechtsgrund-2': 'none' },
    comments: { 'rechtsgrund-2': 'comment kept' },
    sec: 'rechtsgrund',
  }),
  true,
);
await settleCommits();
const explicitPersisted = readMirror();
assert.equal(explicitPersisted.answers['rechtsgrund-2'], 'none');
assert.equal(explicitPersisted.sectionAnswers.rechtsgrund['rechtsgrund-2'], 'none');
assert.equal(explicitPersisted.section, 'rechtsgrund');

assert.equal(teardownGdprPersistence(), true);

console.log('DSGVO modern persistence tests passed');
