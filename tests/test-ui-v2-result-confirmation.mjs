/**
 * A result that no longer follows from the stored answers alone: changed rules, or a prohibition that
 * applies since. Navigation, next step, view and release name the same state, and one confirmation
 * settles a change of the rules.
 *
 * Usage: node --test tests/test-ui-v2-result-confirmation.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';
import { COMPLETE, DPIA_IN_PLACE } from './helpers/gdpr-answers.mjs';

// The interface modules import catalogue data as plain JSON and touch the page when they load.
installInterfaceLoader({
  // The small document has no HTML parser.
  'dist/purify.es.mjs': 'export default { sanitize: String, addHook() {} };',
});
installInterfaceDom();
document.createDocumentFragment = () => document.createElement('span');
document.createTreeWalker = () => ({ nextNode: () => null });
globalThis.NodeFilter = { SHOW_TEXT: 4 };
globalThis.CSS = { escape: String };
globalThis.window = new EventTarget();
globalThis.requestAnimationFrame = () => {};
globalThis.matchMedia = window.matchMedia = () => ({ matches: false, addEventListener() {} });

const { setLanguage } = await import('../src/ui-v2/lib/rkf.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { classify } = await import('./helpers/ai-act-answers.mjs');
const { gdprSectionAnswersFromFlatAnswers } = await import('../src/core/dsgvo-state.js');
const { gdprAnswersFingerprint } = await import('../src/core/gdpr-completion.js');
const { applyImport, backups, createBackup, finalize, restoreBackup } = await import(
  '../src/ui-v2/modules/dsgvo/actions.js'
);
const { DSGVO_STATE_SCHEMA_VERSION, prepareDSGVOImport } = await import(
  '../src/steps/step6-dsgvo-report.js'
);
const { finalNote } = await import('../src/ui-v2/modules/dsgvo/panels.js');
const { prohibitionStarted, classificationState } = await import(
  '../src/ui-v2/modules/kivo/status-model.js'
);
const Gdpr = await import('../src/ui-v2/modules/dsgvo/engine.js');
(await import('../src/ui-v2/modules/kivo/index.js')).register();
(await import('../src/ui-v2/modules/dsgvo/index.js')).register();
setLanguage('de');

const ctx = { store, registry, params: {}, go() {}, rerender() {}, toast() {} };
const textOf = (el) => el.textContent.replace(/\s+/g, ' ');
const status = (route) => registry.views.get(route).nav.status(ctx);
const next = (module) => registry.tiles.find((tile) => tile.module === module).next(ctx);
function view(route) {
  const page = document.createElement('div');
  registry.views.get(route).render(page, ctx);
  return page;
}

test('EU AI Act: changed rules and a prohibition that applies since are two states with one place each', () => {
  const now = structuredClone(
    classify({
      E1: 'productManufacturer',
      HR6: ['radioEquipment'],
      HR2R: 'regulatedProduct',
      HR3: 'requiredNonHealthSafetyOnly',
    }),
  );
  assert.equal(now.aiActRiskClass, 'manufacturerOnly');
  const earlier = { obligations: [], aiActRiskClass: 'minimal' };
  store.replaceDoc({
    ...emptyDoc(),
    euAiAct: {
      ...now,
      ...earlier,
      classification: 'minimal',
      riskClassification: 'minimal',
      flowchart: { ...now.flowchart, ...earlier },
      questionnaireRevision: 2,
    },
  });
  const rules = status('kivo/einstufung');
  assert.deepEqual([rules.state, rules.text, rules.result], ['attn', 'Geändertes Ergebnis bestätigen', undefined]);
  assert.match(next('euAiAct').text, /^Geändertes Ergebnis/);
  const page = view('kivo/einstufung');
  assert.match(textOf(page), /Die Regeln der Einstufung wurden geändert/);
  assert.doesNotMatch(textOf(page), /Klassifikation muss geprüft werden|gelten Verbote/);
  page
    .querySelectorAll('button')
    .find((button) => textOf(button) === 'Geändertes Ergebnis bestätigen')
    .click();
  assert.deepEqual([status('kivo/einstufung').state, status('kivo/einstufung').result], ['done', 'manufacturerOnly']);

  const review = {
    reviewRequired: true,
    derivedFieldMismatches: [{ field: 'prohibited', importedValue: false, replayedValue: true }],
  };
  const started = { importedClassificationReview: review, prohibitedPractices: ['x'], futureProhibitionPractices: ['x'] };
  assert.deepEqual([classificationState(started), prohibitionStarted(started)], ['review', true]);
});

test('GDPR: another level for the same answers is confirmed by completing the check again', () => {
  const answers = { ...COMPLETE, ...DPIA_IN_PLACE, 'dsfa-3': 'yes', 'dsfa-3b': 'yes' };
  store.replaceDoc({
    ...emptyDoc(),
    gdpr: {
      answers,
      sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
      finalizedAt: '2026-12-20T10:00:00.000Z',
      finalizedFingerprint: gdprAnswersFingerprint(answers),
      totalScore: 100,
      riskLevel: 'medium',
    },
  });
  const model = () => Gdpr.model(store.doc);
  assert.equal(model().ev.riskLevel, 'high');
  assert.deepEqual(status('dsgvo/bericht'), { state: 'attn', text: 'Geändertes Ergebnis bestätigen' });
  assert.deepEqual([Gdpr.finalizeAction(model()).show, Gdpr.finalizeAction(model()).label], [true, 'Erneut abschließen']);
  const note = textOf(finalNote(model()));
  assert.match(note, /Risiko-Ampel beim Abschluss „Mittel“, jetzt „Hoch“/);
  assert.doesNotMatch(note, /seitdem unverändert/);
  assert.doesNotMatch(textOf(view('dsgvo/bericht')), /Weiter zu Entscheidung/);

  finalize();
  assert.equal(model().g.riskLevel, 'high');
  assert.notEqual(status('dsgvo/bericht').text, 'Geändertes Ergebnis bestätigen');
  assert.match(textOf(finalNote(model())), /seitdem unverändert/);
  assert.match(textOf(view('dsgvo/bericht')), /Weiter zu Entscheidung/);
});

test('GDPR: the same notice stands after reading a completed status file or a restore point', () => {
  const answers = { ...COMPLETE, ...DPIA_IN_PLACE, 'dsfa-3': 'yes', 'dsfa-3b': 'yes' };
  const file = {
    exportType: 'dsgvo-state',
    schemaVersion: DSGVO_STATE_SCHEMA_VERSION,
    gdpr: {
      answers,
      sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
      finalizedAt: '2026-12-20T10:00:00.000Z',
      finalizedFingerprint: gdprAnswersFingerprint(answers),
      totalScore: 100,
      riskLevel: 'medium',
    },
  };
  const read = prepareDSGVOImport(file);
  assert.equal(read.ok, true, read.detail);
  const pending = () => Gdpr.finalState(Gdpr.model(store.doc)).levelThen;

  store.replaceDoc(emptyDoc());
  applyImport(read.prepared.sanitized);
  assert.equal(pending(), 'medium');
  assert.equal(status('dsgvo/bericht').text, 'Geändertes Ergebnis bestätigen');
  assert.match(textOf(finalNote(Gdpr.model(store.doc))), /beim Abschluss „Mittel“, jetzt „Hoch“/);

  createBackup();
  finalize();
  assert.equal(pending(), '');
  restoreBackup(backups().findIndex((point) => point.gdpr.riskLevel === 'medium'));
  assert.equal(pending(), 'medium');
});
