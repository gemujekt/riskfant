import assert from 'node:assert/strict';
import test from 'node:test';

import * as core from '../dist/eu-ai-act/index.js';

function withoutConsole(method, fn) {
  const original = console[method];
  console[method] = () => {};
  try {
    return fn();
  } finally {
    console[method] = original;
  }
}

test('migration defaults are opt-in and cannot skip a live question', () => {
  core.installAiActQuestions({
    A0: { getNext: () => 'E4' },
    E4: { migrationDefault: ['none'], getNext: () => 'E1' },
    E1: { getNext: (_answer, state) => ((state.result = 'classified'), null) },
  });
  const afterGate = core.processAnswer(core.createClassificationState(), 'A0', 'yes');

  const liveAttempt = withoutConsole('warn', () => core.processAnswer(afterGate, 'E1', 'provider'));
  assert.equal(liveAttempt, afterGate);
  assert.equal(liveAttempt.currentQuestion, 'E4');
  assert.equal(Object.prototype.hasOwnProperty.call(liveAttempt.answers, 'E4'), false);

  const migrated = core.processAnswer(afterGate, 'E1', 'provider', {
    allowMigrationDefaults: true,
  });
  assert.deepEqual(migrated.answers.E4, ['none']);
  assert.equal(migrated.answers.E1, 'provider');
  assert.equal(migrated.classificationFinalized, true);
});

test('a throwing question transition cannot auto-finalize the assessment', () => {
  core.installAiActQuestions({
    A0: {
      getNext: () => {
        throw new Error('deliberate routing failure');
      },
    },
  });
  const initial = core.createClassificationState();
  const result = withoutConsole('error', () => core.processAnswer(initial, 'A0', 'yes'));
  assert.equal(result, initial);
  assert.equal(result.currentQuestion, 'A0');
  assert.equal(result.classificationFinalized, false);
  assert.equal(result.result, null);
  assert.deepEqual(result.answers, {});
});

test('confirmed high-risk Art. 25 facts establish the provider role before terminal classification', () => {
  core.installAiActQuestions({
    A0: { getNext: () => 'E2' },
    E2: {
      getNext: (_answer, state) => {
        state.art25ProviderHandoverCandidates = ['rename'];
        return 'HR';
      },
    },
    HR: {
      getNext: (_answer, state) => {
        state.highRisk = true;
        return 'R2B';
      },
    },
    R2B: { getNext: () => null },
  });
  let state = core.createClassificationState();
  state = core.processAnswer(state, 'A0', 'yes');
  state = core.processAnswer(state, 'E2', ['rename']);
  state = core.processAnswer(state, 'HR', 'yes');
  assert.equal(state.currentQuestion, 'R2B');
  assert.equal(state.highRisk, true);
  assert.equal(state.becomeProvider, true);
  assert.equal(state.classificationFinalized, false);
});

test('goBack preserves trusted legal provenance but re-derives product selections', () => {
  core.installAiActQuestions({
    A0: { getNext: () => 'HR1' },
    HR1: {
      getNext: (_answer, state) => {
        state.productLawContext.selectedLawIds = ['derived-product-law'];
        state.productLawContext.sectionAIds = ['derived-product-law'];
        return 'R';
      },
    },
    R: { getNext: (_answer, state) => ((state.result = 'classified'), null) },
  });
  let state = core.createClassificationState({
    productLawContext: {
      legalLayer: 'in-force',
      nciiCsamApplicable: true,
      ojPublicationDate: '2026-07-31',
      asOfDate: '2026-12-02',
    },
  });
  state = core.processAnswer(state, 'A0', 'yes');
  state = core.processAnswer(state, 'HR1', ['law']);
  state = core.processAnswer(state, 'R', ['none']);
  assert.deepEqual(state.productLawContext.selectedLawIds, ['derived-product-law']);

  state = core.goBack(state);
  state = core.goBack(state);
  assert.equal(state.currentQuestion, 'HR1');
  assert.equal(state.productLawContext.legalLayer, 'in-force');
  assert.equal(state.productLawContext.nciiCsamApplicable, true);
  assert.equal(state.productLawContext.ojPublicationDate, '2026-07-31');
  assert.deepEqual(state.productLawContext.selectedLawIds, []);
  assert.deepEqual(state.productLawContext.sectionAIds, []);
});
