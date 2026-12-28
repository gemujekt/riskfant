#!/usr/bin/env node
// The start of the application with stored assessments that cannot be opened (damaged document, damaged
// structure, unusable profile). None of them keeps the others closed: the next one opens, and when none
// opens the portfolio is shown without an open assessment. No empty assessment is created, a damaged one
// is never shown or copied as an empty one, and nothing that is stored changes. After two aborted starts
// with the same assessment the start leaves it closed (src/core/start-guard.js).
import assert from 'node:assert/strict';
import { setMaxListeners } from 'node:events';
import { installInterfaceLoader } from './helpers/interface-dom.mjs';

// The interface modules import style sheets, which only the bundler understands.
installInterfaceLoader();
const cells = new Map();
const storage = {
  get length() {
    return cells.size;
  },
  key: (index) => [...cells.keys()][index] ?? null,
  getItem: (key) => cells.get(String(key)) ?? null,
  setItem: (key, value) => void cells.set(String(key), String(value)),
  removeItem: (key) => void cells.delete(String(key)),
  clear: () => cells.clear(),
};
globalThis.localStorage = storage;
const page = new EventTarget();
setMaxListeners(0, page);
for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'])
  globalThis[name] = page[name].bind(page);
// Just enough of a document for the modules that listen to it and for a notice.
const element = () => ({
  setAttribute() {},
  addEventListener() {},
  append() {},
  replaceChildren() {},
  remove() {},
});
globalThis.document = Object.assign(new EventTarget(), {
  body: element(),
  createElement: element,
  createElementNS: element,
  createTextNode: element,
  getElementById: () => null,
  querySelectorAll: () => [],
});
console.warn = () => {};

const { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } = await import('../src/contracts.js');
const { KEY_ACTIVE_PROJECT, KEY_PROJECTS } = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const S = await import('../src/core/persistence/assessment-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Projects = await import('../src/portfolio/projects-store.js');
const { createPortfolioRepositoryDouble } = await import('./helpers/portfolio-repository-double.mjs');
const { installCustomizationRuntime } = await import('../src/controls/customization-runtime.js');
const { emptyDoc, installStoreBackend, store } = await import('../src/ui-v2/lib/store.js');
const { cellsOf, createReleaseBackend } = await import('../src/ui-v2/lib/release-backend.js');
const { createPortfolioApi } = await import('../src/ui-v2/lib/release-portfolio.js');
const { draftOf } = await import('../src/ui-v2/modules/risiko/measure-input.js');
const { nothingEntered } = await import('../src/ui-v2/views/portfolio-status.js');
const { portfolioSummary } = await import('../src/ui-v2/lib/portfolio-summary.js');
const guard = await import('../src/core/start-guard.js');

const docOf = (name, decided = 0) => ({
  ...emptyDoc(),
  project: { name, assessmentUid: 'ASMT-0123456789AB' },
  system: { name },
  assessments: Object.fromEntries(
    Array.from({ length: decided }, (_, i) => [i + 1, { relevant: false, begruendung: 'checked' }]),
  ),
});
const snapshotOf = (doc) => Object.fromEntries(cellsOf(doc).map((cell) => [cell.key, cell.value]));
const row = (id) => ({
  id,
  name: id,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

/** Stored portfolio with the assessments One (40 decisions), Two and Three; `active` was open last. */
async function portfolio({ active = 'One', documents = {} } = {}) {
  cells.clear();
  const repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
  const stored = {
    One: snapshotOf(docOf('One', 40)),
    Two: snapshotOf(docOf('Two')),
    Three: snapshotOf(docOf('Three')),
    ...documents,
  };
  await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, {
    [KEY_PROJECTS]: JSON.stringify(Object.keys(stored).map(row)),
    ...(active ? { [KEY_ACTIVE_PROJECT]: active } : {}),
  });
  for (const [id, snapshot] of Object.entries(stored)) await repository.seed(id, snapshot);
  return repository;
}

/** One start of the application on this repository, up to the store the interface reads. */
async function start(repository, { crash = false } = {}) {
  P.resetPortfolioRepositoryForTests();
  S.resetAssessmentStoreForTests();
  // A new page knows an earlier start only from its note.
  guard.startFailed();
  const working = W.openPortfolioWorkingStore({ repository });
  const installed = await P.installPortfolioRepository({
    repository,
    working,
    scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
    assertOwnership: () => ({ ok: true }),
    authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
  });
  assert.equal(installed.ok, true, JSON.stringify(installed));
  await installCustomizationRuntime();
  const api = createPortfolioApi({ getStore: () => store, cellsOf, emptyDoc });
  const ensured = await api.ensureActive();
  if (ensured.ok !== true || crash) return { ensured, api };
  installStoreBackend(createReleaseBackend({ getStore: () => store, portfolio: api, schedule() {} }));
  guard.startCompleted(ensured.id);
  return { ensured, api };
}
const listed = () => store.assessments().map(({ name }) => name);
const entry = (name) => store.assessments().find((item) => item.name === name);

let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${String(e.message).split('\n').slice(0, 8).join('\n     ')}`);
  }
};

await check('a damaged document that was open: the next assessment opens', async () => {
  const repository = await portfolio();
  repository.corruptContent('One');
  const { ensured } = await start(repository);
  assert.equal(ensured.ok, true, ensured.reason);
  assert.equal(ensured.id, 'Two');
  assert.deepEqual(listed(), ['One', 'Two', 'Three'], 'no assessment is added or lost');
  assert.equal(store.doc.project.name, 'Two');
});

await check('a damaged document is never an empty assessment', async () => {
  const repository = await portfolio({ active: 'Two' });
  repository.corruptContent('One');
  await start(repository);
  assert.equal(entry('One').doc, null);
  assert.equal(entry('One').unreadable, 'damaged');
  assert.equal(entry('Two').unreadable, undefined);
  assert.equal(nothingEntered(store.assessments()), false, 'it may hold work');
  assert.equal(store.duplicateAssessment('One'), null, 'no empty copy');
  store.renameAssessment('One', 'Other');
  assert.deepEqual(listed(), ['One', 'Two', 'Three']);
  const rows = store.assessments().map((item) => ({ state: item.unreadable ? 'unreadable' : 'new' }));
  assert.equal(
    portfolioSummary(rows, (key, { n, done, active }) => `${n}/${done}/${active}`),
    '3/0/0',
  );
});

await check('a temporary read error: the figures are missing, the assessment can be opened', async () => {
  const repository = await portfolio({ active: 'Two' });
  repository.faults.load = (id) => (id === 'One' ? 'timeout' : null);
  await start(repository);
  assert.deepEqual([entry('One').doc, entry('One').unreadable], [null, 'not-loaded']);
  repository.faults.load = null;
  assert.deepEqual(await store.openAssessmentNow('One'), { ok: true });
  assert.equal(Object.keys(store.doc.assessments).length, 40);
});

await check('damaged structure or an unusable profile: the next assessment opens', async () => {
  for (const [label, One] of Object.entries({
    'no JSON': { [AUTOSAVE_KEY]: '{"project":{"name":"One"},' },
    'no object': { [AUTOSAVE_KEY]: '[1,2]' },
    profile: { ...snapshotOf(docOf('One')), [KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]: '{"controls":[]}' },
  })) {
    const repository = await portfolio({ documents: { One } });
    const { ensured } = await start(repository);
    assert.deepEqual([ensured.ok, ensured.id], [true, 'Two'], `${label}: ${ensured.reason}`);
    assert.equal(entry('One').unreadable, label === 'profile' ? undefined : 'damaged', label);
    assert.deepEqual((await repository.load('One')).snapshot, One, `${label}: the stored bytes stay`);
  }
});

await check('no assessment can be opened: the portfolio without an open assessment', async () => {
  const repository = await portfolio();
  for (const id of ['One', 'Two', 'Three']) repository.corruptContent(id);
  const { ensured, api } = await start(repository);
  assert.deepEqual([ensured.ok, ensured.id], [true, null], ensured.reason);
  assert.equal(store.activeId, null);
  assert.deepEqual(listed(), ['One', 'Two', 'Three'], 'no empty assessment is created');
  assert.equal(store.hasPending, false);
  assert.equal((await store.flush()).ok, true);
  // A new assessment opens as usual.
  const id = store.createAssessment({ name: 'New' });
  assert.equal((await store.created(id)).ok, true);
  assert.equal(store.activeId, id);
  assert.equal(store.doc.project.name, 'New');
  assert.equal(api.activeId(), id);
});

await check('the last assessment is deleted while none is open: an empty portfolio', async () => {
  const repository = await portfolio();
  for (const id of ['One', 'Two', 'Three']) repository.corruptContent(id);
  await start(repository);
  for (const id of ['One', 'Two', 'Three']) {
    store.deleteAssessment(id);
    assert.equal(await store.confirmed(), true, `${id} can be deleted`);
  }
  assert.deepEqual([listed(), store.activeId], [[], null]);
});

await check('the open assessment is deleted: a readable one takes its place once', async () => {
  const repository = await portfolio();
  repository.corruptContent('Two');
  await start(repository);
  await store.openAssessmentNow('Three');
  draftOf('MSR-001').comment = 'Typed, not saved';
  await store.openAssessmentNow('One');
  const shown = [];
  const stop = store.subscribe((e) => {
    if (e.type === 'dataset') shown.push([store.activeId, ...listed()]);
  });
  store.deleteAssessment('One');
  assert.equal(await store.confirmed(), true);
  stop();
  assert.deepEqual(shown, [['Three', 'Two', 'Three']]);
  assert.equal(draftOf('MSR-001').comment, 'Typed, not saved');
  assert.equal((await store.created('One')).ok, false, 'a deleted assessment is not stored');
});

await check('another writer or a running commit is no damage: the start ends as before', async () => {
  for (const reason of ['writer-conflict', 'working-document-busy']) {
    const repository = await portfolio({ active: null });
    P.resetPortfolioRepositoryForTests();
    repository.faults.batch = () => ({ reason, preservation: 'verified' });
    const { ensured } = await start(repository);
    assert.equal(ensured.ok, false, reason);
    assert.equal(Projects.listProjects().length, 3, 'nothing is created');
  }
});

await check('an empty portfolio still starts with one new assessment', async () => {
  const repository = await portfolio({ active: null, documents: {} });
  await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [KEY_PROJECTS]: '[]' });
  const { ensured } = await start(repository);
  assert.equal(ensured.ok, true, ensured.reason);
  assert.equal(store.assessments().length, 1);
  assert.equal(store.activeId, ensured.id);
});

await check('after two aborted starts with the same assessment it stays closed', async () => {
  const repository = await portfolio();
  for (let i = 0; i < 2; i += 1)
    assert.equal((await start(repository, { crash: true })).ensured.id, 'One');
  for (let i = 0; i < 2; i += 1) {
    const { ensured } = await start(repository);
    assert.deepEqual([ensured.ok, ensured.id, ensured.heldBack], [true, null, 'One']);
    assert.deepEqual([entry('One').doc, entry('One').unreadable], [null, 'not-loaded']);
    assert.equal(entry('Two').unreadable, undefined);
  }
  // Opening it by hand gives it a new chance.
  assert.deepEqual(await store.openAssessmentNow('One'), { ok: true });
  assert.equal(Object.keys(store.doc.assessments).length, 40);
  assert.equal((await start(repository)).ensured.id, 'One');
  assert.equal(cells.size, 0, 'a completed start leaves no note');
});

await check('only aborted starts count, one after the other', async () => {
  const repository = await portfolio();
  await start(repository, { crash: true });
  await start(repository);
  await start(repository, { crash: true });
  assert.equal((await start(repository)).ensured.id, 'One');
  // Leaving the page during the start is no abort.
  for (let i = 0; i < 3; i += 1) {
    await start(repository, { crash: true });
    dispatchEvent(new Event('pagehide'));
  }
  assert.equal((await start(repository)).ensured.id, 'One');
  // An error the start reported is one, even when the page is left afterwards.
  for (let i = 0; i < 2; i += 1) {
    await start(repository, { crash: true });
    guard.startFailed();
    dispatchEvent(new Event('pagehide'));
  }
  assert.equal((await start(repository)).ensured.heldBack, 'One');
});

await check('the held assessment can be deleted without a trace', async () => {
  const repository = await portfolio();
  for (let i = 0; i < 2; i += 1) await start(repository, { crash: true });
  await start(repository);
  store.deleteAssessment('One');
  assert.equal(await store.confirmed(), true);
  assert.equal(cells.size, 0);
  assert.deepEqual([(await start(repository)).ensured.id, listed()], ['Two', ['Two', 'Three']]);
});

await check('the barrier of a backup holds without an open assessment', async () => {
  const { flushAnalysisStateNow } = await import('../src/core/analysis-flush-registry.js');
  await import('../src/ui-v2/lib/app-state-bridge.js');
  const repository = await portfolio();
  for (const id of ['One', 'Two', 'Three']) repository.corruptContent(id);
  await start(repository);
  assert.equal((await flushAnalysisStateNow('export-before-deletion')).ok, true);
  assert.equal(store.saveState, 'idle', 'no save is reported as failed');
  assert.equal((await store.flush()).ok, true, 'the next backup is not refused');
});

await check('the open assessment is deleted: input stays its own, one that does not open is passed over', async () => {
  const One = { ...snapshotOf(docOf('One')), [KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]: '{"controls":[]}' };
  for (const others of [{ One }, { One, Three: One }]) {
    const repository = await portfolio({ active: 'Two', documents: others });
    await start(repository);
    const saved = [];
    repository.faults.save = ({ id }) => void saved.push(id);
    store.set('project.description', 'Input');
    store.deleteAssessment('Two');
    assert.equal(store.doc.project.name, undefined, 'no other assessment is shown in its place');
    assert.equal(await store.confirmed(), true);
    assert.equal(Projects.getProject('Two'), null);
    assert.equal(JSON.parse((await repository.load('One')).snapshot[AUTOSAVE_KEY]).project.name, 'One');
    assert.equal(store.activeId === 'Three', !others.Three);
  }
});

await check('the mark of a state names stored input only', async () => {
  await start(await portfolio());
  await store.flush();
  const mark = store.editMark;
  assert.ok(mark);
  store.set('project.owner', 'Kim');
  assert.equal(store.editMark, null, 'input that is not stored yet');
  await store.flush();
  assert.ok(store.editMark && store.editMark !== mark, 'another state');
});

await check('input that could not be saved stays while other assessments change', async () => {
  const changes = {
    deleted: () => store.deleteAssessment('One'),
    renamed: () => store.renameAssessment('One', 'Uno'),
    copied: () => store.duplicateAssessment('One', 'Copy'),
    'the open one, not deleted': (repository) => {
      repository.faults.batch = () => ({ ok: false, reason: 'storage-failed' });
      store.deleteAssessment('Two');
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    const repository = await portfolio({ active: 'Two' });
    await start(repository);
    // No room for the document, and the user makes some.
    const full = { ok: false, reason: 'storage-failed', error: new DOMException('', 'QuotaExceededError') };
    repository.faults.save = ({ id }) => (id === 'Two' ? full : null);
    store.set('project.description', 'Input');
    await store.flush();
    change(repository);
    assert.equal(await store.confirmed(), false, name);
    assert.deepEqual([store.activeId, store.doc.project.description], ['Two', 'Input'], name);
    assert.equal(store.saveState, 'error', `${name}: nothing claims that the input is saved`);
    repository.faults.save = null;
    assert.equal((await store.flush()).ok, true, name);
    const { snapshot } = await repository.load('Two');
    assert.equal(JSON.parse(snapshot[AUTOSAVE_KEY]).project.description, 'Input', name);
  }
});

await check('a refused save is reported once, also when the user then opens another assessment', async () => {
  const repository = await portfolio({ active: 'Two' });
  await start(repository);
  let reported = 0;
  const off = S.subscribeWorkingCommitFailures(() => (reported += 1));
  repository.faults.save = ({ id }) => (id === 'Two' ? { ok: false, reason: 'storage-failed' } : null);
  store.set('project.description', 'Input');
  await store.flush();
  assert.equal((await store.openAssessmentNow('One')).ok, false);
  off();
  assert.deepEqual([reported, store.activeId, store.doc.project.description], [1, 'Two', 'Input']);
});

await check('a save that fails for the first time while the list is reloaded is reported', async () => {
  const repository = await portfolio({ active: 'Two' });
  await start(repository);
  let reported = 0;
  const off = S.subscribeWorkingCommitFailures(() => (reported += 1));
  repository.faults.save = ({ id }) => (id === 'Two' ? { ok: false, reason: 'storage-failed' } : null);
  store.set('project.description', 'Input');
  store.renameAssessment('One', 'Uno');
  assert.equal(await store.confirmed(), false);
  off();
  assert.deepEqual([reported, store.doc.project.description], [1, 'Input']);
});

await check('what is written while no assessment is open never looks saved', async () => {
  const repository = await portfolio();
  for (const id of ['One', 'Two', 'Three']) repository.corruptContent(id);
  await start(repository);
  store.set('project.name', 'Lost');
  assert.equal((await store.flush()).ok, false);
  assert.equal(store.storageOk, false);
  assert.deepEqual(listed(), ['One', 'Two', 'Three']);
});

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
