#!/usr/bin/env node
/**
 * "Import status file" of the EU AI Act Check and the GDPR Check reads the files of the application
 * and nothing else: a foreign JSON file that merely shares a field, a file of another check, of a
 * newer version or a project file leaves the assessment as it is. The state an import replaces can
 * be brought back.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';

installInterfaceLoader();
const body = installInterfaceDom();

const { default: de } = await import('../src/i18n/de.js');
const { registerTranslations, setLanguage } = await import('../src/core/i18n.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { registerKivoExports } = await import('../src/ui-v2/modules/kivo/exports.js');
const { importFile: importGdprFile } = await import('../src/ui-v2/modules/dsgvo/exports.js');
const { restartModernAiActRuntime } = await import('../src/core/eu-ai-act-runtime.js');
const { actions, ensureRuntime } = await import('../src/ui-v2/modules/kivo/runtime.js');
const { combinedState, buildProjectFileText } = await import('../src/ui-v2/shell/flows.js');
const { buildEuAiActStateExport } = await import('../src/export/eu-ai-act-state-export.js');
const { SECTIONS } = await import('../src/data/dsgvo/questions.js');
registerTranslations('de', de);
setLanguage('de');
registerKivoExports();
const card = registry.exports.find((entry) => entry.id === 'kivo-import');

const clone = (value) => JSON.parse(JSON.stringify(value));
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
/** Services of the shell: messages are recorded, dialogs answered with their last action. */
function context() {
  const messages = [];
  const ctx = {
    store,
    messages,
    dialogs: [],
    toast: (text, options = {}) => messages.push({ text, kind: options.kind || 'info' }),
    go() {},
    confirm: ({ onConfirm }) => onConfirm(),
    dialog(options) {
      ctx.dialogs.push(options);
      options.actions.at(-1).run();
      return { close() {} };
    },
  };
  return ctx;
}
const fileOf = (value, name = 'file.json') => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return { name, size: text.length, text: async () => text };
};
async function importEuFile(value, name) {
  const ctx = context();
  card.actions[0].run(ctx);
  const input = body.querySelectorAll('input').at(-1);
  input.files = [fileOf(value, name)];
  await input.emit('change');
  await settled();
  return ctx;
}
/** An assessment whose EU AI Act Check has answers and a fundamental rights impact assessment. */
function openAssessment({ role = 'provider', process = 'Own process' } = {}) {
  store.replaceDoc({ ...emptyDoc(), project: { name: 'Open' }, fria: { fields: { processes: process } } });
  ensureRuntime(store);
  for (const answer of ['yes', role]) {
    actions.select(store, answer);
    actions.next(store);
  }
  actions.friaField(store, 'processes', process);
}
const roleOf = (doc) => doc.euAiAct.answerPath.find((entry) => entry.questionId === 'E1')?.answer;

test('foreign, newer and other files leave the EU AI Act Check as it is', async () => {
  openAssessment();
  const own = buildEuAiActStateExport({});
  const files = {
    quiz: { title: 'Quiz', answers: ['a', 'c', 'b'] },
    drawing: { flowchart: { nodes: [1, 2], edges: [] }, app: 'Drawing' },
    newer: { ...own, schemaVersion: '99.0', minReaderVersion: '99.0' },
    'without export type': { euAiAct: own.euAiAct },
    'GDPR status file': { exportType: 'dsgvo-state', schemaVersion: '1.0', gdpr: {}, answers: {} },
    'project file': JSON.parse(await buildProjectFileText()),
  };
  for (const [name, file] of Object.entries(files)) {
    const before = clone(store.doc);
    const ctx = await importEuFile(file);
    assert.equal(ctx.dialogs.length, 0, `${name}: no question before a refused import`);
    assert.equal(ctx.messages.at(-1)?.kind, 'error', name);
    assert.deepEqual(clone(store.doc.euAiAct), before.euAiAct, name);
    assert.deepEqual(clone(store.doc.fria), before.fria, name);
  }
});

test('the own status file and the full export are read, the replaced state can be restored', async () => {
  for (const build of [() => buildEuAiActStateExport({}), () => combinedState()]) {
    openAssessment({ role: 'deployer', process: 'From the file' });
    const file = clone(build());
    openAssessment();
    const before = clone(store.doc);
    assert.equal(card.actions[1]?.when(), false, 'nothing to restore yet');

    const ctx = await importEuFile(file);
    assert.equal(ctx.dialogs.length, 1, ctx.messages.at(-1)?.text);
    assert.equal(roleOf(store.doc), 'deployer');
    assert.equal(store.doc.fria.fields.processes, 'From the file');

    assert.equal(card.actions[1].when(), true);
    card.actions[1].run(context());
    assert.deepEqual(clone(store.doc.euAiAct), before.euAiAct);
    assert.deepEqual(store.doc.fria.fields, before.fria.fields);
    assert.equal(card.actions[1].when(), false);
  }
});

test('the question comes first even when the check was not opened since the start', async () => {
  openAssessment();
  const file = clone(buildEuAiActStateExport({}));
  const doc = clone(store.doc);
  restartModernAiActRuntime();
  store.replaceDoc(doc);
  const ctx = await importEuFile(file);
  assert.equal(ctx.dialogs.length, 1);
  assert.equal(card.actions[1].when(), true);
});

test('the kept state ends with the document it belongs to', async () => {
  for (const end of [
    () => store.replaceDoc({ ...emptyDoc(), project: { name: 'Other system' } }),
    () => store.resetActiveToEmpty(),
  ]) {
    openAssessment();
    await importEuFile(clone(buildEuAiActStateExport({})));
    assert.equal(card.actions[1].when(), true);
    end();
    assert.equal(card.actions[1].when(), false, 'never offered for another content');
  }
});

// ── GDPR Check ──────────────────────────────────────────────────────────────
const [question] = SECTIONS[0].questions;
const gdpr = () => ({
  sectionAnswers: { [SECTIONS[0].id]: { [question.id]: 'yes' } },
  answers: { [question.id]: 'yes' },
  comments: {},
});
async function importGdpr(value) {
  store.replaceDoc({ ...emptyDoc(), gdpr: gdpr() });
  const ctx = context();
  await importGdprFile(ctx, fileOf(value));
  await settled();
  return ctx;
}

test('the GDPR Check reads declared files only', async () => {
  for (const file of [
    { gdpr: { answers: {} } },
    { gdpr: { answers: { [question.id]: 'no' } } },
    { system: { name: 'Foreign' } },
    { exportType: 'survey', gdpr: { answers: {} } },
  ]) {
    const ctx = await importGdpr(file);
    assert.equal(ctx.dialogs.length, 0, JSON.stringify(file));
    assert.equal(ctx.messages.at(-1)?.kind, 'error');
    assert.equal(store.doc.gdpr.answers[question.id], 'yes');
  }
  const own = await importGdpr({
    exportType: 'dsgvo-state',
    schemaVersion: '1.0',
    project: { name: 'File' },
    gdpr: { ...gdpr(), answers: { [question.id]: 'no' }, sectionAnswers: undefined },
  });
  assert.equal(own.dialogs.length, 1, own.messages.at(-1)?.text);
  assert.equal(store.doc.gdpr.answers[question.id], 'no');
});

test('answers to unknown questions are named and left out', async () => {
  const ctx = await importGdpr({
    exportType: 'dsgvo-state',
    schemaVersion: '1.0',
    gdpr: { answers: { [question.id]: 'no', survey1: 'ja' } },
  });
  await settled();
  assert.equal(ctx.dialogs.length, 2, 'a warning, then the question');
  assert.match(ctx.dialogs[0].body.textContent, /Antworten auf unbekannte Fragen/);
  assert.match(ctx.dialogs[0].body.textContent, /survey1/);
  assert.deepEqual(clone(store.doc.gdpr.answers), { [question.id]: 'no' });
});
