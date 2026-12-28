#!/usr/bin/env node
// What is saved belongs to the assessment it was entered in. A save that is still on its way while another
// assessment is opened never lands in that one, and an assessment the interface cannot load leaves the
// previous one open, on screen and in the storage.
import assert from 'node:assert/strict';

// The portfolio reports through toasts: an element that accepts everything is enough here.
const element = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? undefined : element),
  set: () => true,
  apply: () => element,
});
globalThis.document = {
  addEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => element,
  createElementNS: () => element,
  createTextNode: () => element,
  body: element,
};
globalThis.HTMLElement = globalThis.Node = class {};
console.error = console.warn = () => {};

const { AUTOSAVE_KEY } = await import('../src/contracts.js');
const { installPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const { getActiveProjectId, loadSnapshotFor, setActiveProjectId } =
  await import('../src/portfolio/projects-store.js');
const { cellsOf, createReleaseBackend } = await import('../src/ui-v2/lib/release-backend.js');
const { createPortfolioApi } = await import('../src/ui-v2/lib/release-portfolio.js');
const { emptyDoc, installStoreBackend, store } = await import('../src/ui-v2/lib/store.js');
const { createAssessmentLifecycle } =
  await import('../src/core/persistence/assessment-lifecycle.js');
const { openAssessmentStore } = await import('../src/core/persistence/assessment-store.js');

const doc = (name, change = {}) => ({
  ...emptyDoc(),
  system: { name },
  project: { name, description: `Inhalt ${name}`, assessmentUid: `ASMT-0000000000${name}` },
  ...change,
});
const snapshot = (value) => Object.fromEntries(cellsOf(value).map((c) => [c.key, c.value]));
await installPortfolioRepositoryDouble({
  projects: ['0a', '0b', '0c'].map((id) => ({ id, name: id })),
  documents: {
    '0a': snapshot(doc('0a')),
    '0b': snapshot(doc('0b')),
    // The interface cannot turn this document into an assessment.
    '0c': { [AUTOSAVE_KEY]: JSON.stringify({ ...doc('0c'), project: 'Projektname als Text' }) },
  },
  activeProjectId: '0a',
});
const portfolio = createPortfolioApi({ getStore: () => store, cellsOf, emptyDoc });
let writeBack = null;
installStoreBackend(
  createReleaseBackend({
    getStore: () => store,
    portfolio,
    schedule: (run) => {
      writeBack = run;
    },
  }),
);
const stored = (id) => JSON.parse(loadSnapshotFor(id)[AUTOSAVE_KEY]).project;
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

// The completed document of a new assessment is written shortly after it was opened; meanwhile another
// one is selected.
store.doc.project.assessmentUid = 'ASMT-00000000ffff';
await setActiveProjectId('0b');
writeBack();
await settled();
assert.equal(stored('0b').description, 'Inhalt 0b', 'the late save lands in the other assessment');
await setActiveProjectId('0a');

// An emergency copy written in the same moment names the document of its content.
const lifecycle = createAssessmentLifecycle({
  store: openAssessmentStore(),
  binding: { state: 'writer', writerId: 'test', fence: 1 },
  scopeKey: 'scope',
  build: 'test',
  journalScope: (id = getActiveProjectId()) => `scope#${id}`,
});
await setActiveProjectId('0b');
assert.equal(lifecycle.controller.recordScope(), 'scope#0a', 'emergency copy of the wrong assessment');
await setActiveProjectId('0a');

// Input while the switch is running stays in the assessment it was made in.
const switching = store.openAssessmentNow('0b');
store.set('project.description', 'Eingabe in 0a');
assert.equal((await switching).ok, true);
await settled();
assert.equal(store.activeId, '0b');
assert.equal(stored('0a').description, 'Eingabe in 0a');
assert.equal(stored('0b').description, 'Inhalt 0b');

// Several assessments are asked for before the first one is open, with input in between: the switches run
// one after the other, the last one stays open, and every input is stored in the assessment it was made in.
globalThis.__rkfCustomizationRuntime = {
  rehydrateCurrentAssessmentSnapshot: () => new Promise((resolve) => setTimeout(resolve, 12)),
};
const typed = {};
const type = (text) => {
  typed[store.activeId] = text;
  store.set('project.description', text);
};
const switches = [];
for (const [round, id] of ['0a', '0b', '0a', '0b', '0a', '0b'].entries()) {
  switches.push(store.openAssessmentNow(id));
  type(`Eingabe ${round}`);
  await new Promise((resolve) => setTimeout(resolve, 7 * (round % 3)));
}
assert.deepEqual((await Promise.all(switches)).map(({ ok }) => ok), switches.map(() => true));
assert.equal(store.activeId, '0b', 'the last one that was asked for');
assert.equal(getActiveProjectId(), '0b');
type('Eingabe danach');
assert.equal((await store.flush()).ok, true, 'saving still works');
for (const [id, text] of Object.entries(typed)) assert.equal(stored(id).description, text, id);
store.set('project.description', 'Inhalt 0b');
await store.flush();
delete globalThis.__rkfCustomizationRuntime;

// The next one cannot be loaded: 0b stays open and keeps receiving the input.
const failed = await store.openAssessmentNow('0c');
assert.equal(failed.ok, false, 'the failed load counts as opened');
assert.equal(store.activeId, '0b');
assert.equal(getActiveProjectId(), '0b');
store.set('project.description', 'Eingabe in 0b');
assert.equal((await store.flush()).ok, true);
assert.equal(stored('0b').description, 'Eingabe in 0b');
assert.equal(stored('0c'), 'Projektname als Text');
console.log('Switch keeps documents apart: ok');
process.exit(0);
