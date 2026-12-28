/**
 * Correcting an earlier answer of the EU AI Act Check: the later answers belong to the assessment they
 * were given in, survive the tab and travel with its files, and an answer that names the former role
 * is asked again.
 *
 * Usage: node tests/test-aiact-correction.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { installInterfaceLoader } from './helpers/interface-dom.mjs';

// The interface modules import catalogue data as plain JSON, as the bundler reads it.
installInterfaceLoader();

const { emptyDoc, installStoreBackend, store } = await import('../src/ui-v2/lib/store.js');
const Check = await import('../src/ui-v2/modules/kivo/runtime.js');
const { buildRkfProjectFile } = await import('../src/core/project-file.js');
const { restoreModernAiActRuntime } = await import('../src/core/eu-ai-act-runtime.js');
const { classificationState } = await import('../src/ui-v2/modules/kivo/status-model.js');
const { actions, ensureRuntime, currentQuestion, visibleOptions } = Check;

const clone = (value) => JSON.parse(JSON.stringify(value));
const NEUTRAL = { A0: 'yes', R2A: 'no', R4B: 'notObvious', R4C: 'exceptionDoesNotApply', R4A: 'no' };
/** High-risk deployer in education. */
const A = { E1: 'deployer', S1: ['establishedInEU'], HR4: ['education'], HR5: ['yes'] };
/** Provider of a chatbot. */
const B = { E1: 'provider', S1: ['placeOnMarketAI'], R4: ['interactNaturalPersons'] };

/** A tab: its own session data on a workspace that is stored as JSON. */
function openTab(workspace, session = new Map()) {
  installStoreBackend({
    loadWorkspace: () => clone(workspace),
    saveWorkspace: () => ({ ok: true }),
    resetWorkspace: () => {},
    storageBytes: () => 0,
    kv: {
      get: (key) => session.get(key) ?? null,
      set: (key, value) => session.set(key, String(value)),
      del: (key) => session.delete(key),
    },
  });
  ensureRuntime(store);
  return session;
}
const workspaceOf = (doc) => ({
  version: 1,
  activeId: 'a',
  items: [
    { id: 'a', name: 'A', doc },
    { id: 'b', name: 'B', doc: emptyDoc() },
  ],
});
const stored = () => clone(store.doc.euAiAct);
const answersOf = (slice) =>
  Object.fromEntries((slice.answerPath || []).map((entry) => [entry.questionId, entry.answer]));

function answer(values) {
  const question = currentQuestion();
  if (question.type === 'multi') {
    const selected = [Check.runtimeState().selectedAnswer].flat().filter(Boolean);
    for (const value of selected) if (!values.includes(value)) actions.toggle(store, value);
    for (const value of values) if (!selected.includes(value)) actions.toggle(store, value);
  } else actions.select(store, values);
  actions.next(store);
}
function complete(map) {
  for (let guard = 0; guard < 60 && currentQuestion(); guard += 1) {
    const { id } = currentQuestion();
    answer(map[id] ?? NEUTRAL[id] ?? ['none']);
    assert.notEqual(currentQuestion()?.id, id, `${id} is answered`);
  }
  return stored();
}
function assessed(map) {
  openTab(workspaceOf(emptyDoc()));
  return complete(map);
}
async function projectFileOf(doc) {
  const file = await buildRkfProjectFile(
    {
      docVersion: 'v1.0',
      system: { name: 'Test' },
      project: { name: 'Test', assessmentUid: 'ASMT-0123456789AB' },
      versioning: { major: 1, minor: 0, history: [] },
      assessments: {},
      customThreats: [],
      massnTrack: [],
      gdpr: {},
      fria: {},
      evidence: {},
      euAiAct: clone(doc.euAiAct),
    },
    {
      catalog: {
        id: 'test-catalog',
        version: '2026.01.01.1',
        fingerprint: 'test-fingerprint',
        threats: [{ id: 'T-001', number: 1, recommendedMitigations: [] }],
      },
      riskModel: {
        id: 'riskfant-default',
        version: '1.0',
        schemaVersion: '1.0',
        canonicalHash: `sha256:${'a'.repeat(64)}`,
      },
      appVersion: '1.0.1',
      exportedAt: '2026-12-26T10:00:00.000Z',
    },
  );
  return file.euAiAct;
}

for (const [name, replace] of [
  ['import', (doc) => store.replaceDoc(doc)],
  ['deleted state', () => store.resetActiveToEmpty()],
  // The other window took over, changed the assessment and gave it back: this page reloads.
  ['reload after a change in another window', (doc, session) => openTab(workspaceOf(doc), session)],
]) {
  test(`an open correction does not pass to the assessment that replaces it: ${name}`, () => {
    const docB = { ...emptyDoc(), euAiAct: assessed(B) };
    const session = openTab(workspaceOf(emptyDoc()));
    complete(A);
    actions.revisit(store, { qid: 'HR4' });
    assert.equal(Check.canCancelRevisit(store), true);

    replace(docB, session);
    ensureRuntime(store);
    const before = stored();
    assert.deepEqual(Check.replayTail(store), []);
    assert.equal(Check.canCancelRevisit(store), false);
    if (name === 'deleted state') return;

    // Leaving a correction in B brings back B.
    actions.revisit(store, { qid: 'S1' });
    actions.cancelRevisit(store);
    assert.deepEqual(answersOf(stored()), answersOf(before));
    assert.equal(stored().aiActRiskClass, 'limited');

    // A new area in Annex III: the exception under Art. 6(3) is asked, not taken from A.
    actions.revisit(store, { qid: 'HR4' });
    answer(['employment']);
    assert.equal(currentQuestion().id, 'HR5');
  });
}

test('deleting an assessment removes the answers its correction kept in the tab', () => {
  const session = openTab(workspaceOf(emptyDoc()));
  complete(A);
  actions.revisit(store, { qid: 'HR4' });
  assert.ok([...session.values()].some((value) => value.includes('education')));
  store.deleteAssessment('a');
  assert.ok(![...session.values()].some((value) => value.includes('education')));
});

test('an earlier answer was only opened: a new tab and the project file have every answer', async () => {
  const done = assessed(A);
  actions.revisit(store, { qid: 'E1' });
  const open = clone(store.doc);

  const file = await projectFileOf(open);
  assert.deepEqual(file.answers, done.answers);
  const imported = restoreModernAiActRuntime(clone(file), { imported: true });
  assert.equal(imported.aiActRiskClass, 'high');

  openTab(workspaceOf(open));
  assert.equal(currentQuestion().id, 'E1');
  assert.equal(Check.replayTail(store).length, done.answerPath.length - 1);
  actions.next(store);
  assert.deepEqual(answersOf(stored()), answersOf(done));
  assert.deepEqual(stored().obligations, done.obligations);
  assert.deepEqual(stored().retainedAnswers, []);
});

test('going further back in a correction keeps the answers in between', () => {
  const done = assessed(A);
  actions.revisit(store, { qid: 'HR5' });
  actions.back(store);
  actions.back(store);
  openTab(workspaceOf(clone(store.doc)));
  assert.equal(currentQuestion().id, 'HR2');
  actions.next(store);
  assert.deepEqual(answersOf(stored()), answersOf(done));
});

test('a changed answer opens a new question: the later answers of the file are kept for confirmation', async () => {
  assessed(B);
  actions.revisit(store, { qid: 'HR4' });
  answer(['employment']);
  assert.equal(currentQuestion().id, 'HR5');
  const file = await projectFileOf(store.doc);
  assert.deepEqual(file.answers.R4, B.R4);

  store.replaceDoc({ ...emptyDoc(), euAiAct: file });
  ensureRuntime(store);
  assert.equal(currentQuestion().id, 'HR5');
  answer(['yes']);
  // Nothing of a file counts unseen behind a gap: the answer is preselected and has to be confirmed.
  assert.equal(currentQuestion().id, 'S1');
  assert.deepEqual(Check.runtimeState().selectedAnswer, B.S1);
  for (let guard = 0; guard < 20 && currentQuestion(); guard += 1) actions.next(store);
  const result = stored();
  assert.equal(result.completed, true);
  assert.deepEqual(answersOf(result).R4, B.R4);
  assert.equal(result.importedClassificationReview.reviewRequired, false);
});

test('the review of an imported classification keeps the later answers preselected', () => {
  const done = assessed(A);
  const { answers } = done;
  store.replaceDoc({ ...emptyDoc(), euAiAct: { answers, assessmentAsOf: '2026-01-01' } });
  ensureRuntime(store);
  assert.equal(stored().importedClassificationReview.reviewRequired, true);
  actions.revisit(store, { section: 'gate' });
  for (let guard = 0; guard < 20 && currentQuestion(); guard += 1) actions.next(store);
  assert.deepEqual(answersOf(stored()), answersOf(done));
  assert.equal(stored().importedClassificationReview.reviewRequired, false);
});

test('a changed main role asks again for the answers that name the former role', () => {
  for (const [from, to, held] of [
    ['provider', 'deployer', ['S1', 'R4']],
    ['provider', 'distributor', ['S1', 'R4']],
    ['deployer', 'provider', []],
  ]) {
    assessed({ ...B, E1: from });
    actions.revisit(store, { qid: 'E1' });
    answer(to);
    const asked = [];
    while (currentQuestion()) {
      asked.push(currentQuestion().id);
      assert.deepEqual(Check.runtimeState().selectedAnswer, B[currentQuestion().id]);
      assert.equal(Check.formerRoleOf(store, currentQuestion().id), from);
      actions.next(store);
    }
    assert.deepEqual(asked, held, `${from} to ${to}`);
  }
});

test('an answer is asked again once, and not when the role is changed back', () => {
  assessed(B);
  actions.revisit(store, { qid: 'E1' });
  answer('deployer');
  assert.equal(currentQuestion().id, 'S1');
  answer(['establishedInEU']);
  assert.equal(currentQuestion().id, 'R4');
  assert.deepEqual(Check.runtimeState().entityRoles, ['deployer']);

  actions.revisit(store, { qid: 'S1' });
  actions.next(store);
  assert.equal(currentQuestion().id, 'R4', 'the confirmed answer is not asked a second time');

  actions.revisit(store, { qid: 'E1' });
  answer('provider');
  assert.equal(currentQuestion().id, 'S1', 'the answer given as deployer');
  answer(B.S1);
  assert.equal(currentQuestion(), null);
  assert.equal(stored().aiActRiskClass, 'limited');
});

test('a preselected answer can be cleared to choose another one', () => {
  assessed(B);
  actions.revisit(store, { qid: 'S1' });
  actions.toggle(store, 'placeOnMarketAI');
  Check.preselectFromReplay(store);
  assert.deepEqual(Check.runtimeState().selectedAnswer, []);
  assert.ok(visibleOptions(currentQuestion()).some((option) => option.value === 'establishedInEU'));
  // Left like this, the check is open and nothing about it has to be reviewed.
  openTab(workspaceOf(clone(store.doc)));
  assert.equal(currentQuestion().id, 'S1');
  assert.equal(Check.runtimeState().importedClassificationReview.reviewRequired, false);
});

test('answers a corrected path does not ask for come back with their question, after a reload as well', () => {
  const session = openTab(workspaceOf(emptyDoc()));
  const done = complete(A);
  actions.revisit(store, { qid: 'HR4' });
  answer(['none']);
  assert.equal(stored().completed, true);
  assert.deepEqual(Check.unaskedAnswers(store).map((entry) => entry.questionId), ['HR5', 'R5']);
  assert.deepEqual(stored().retainedAnswers, [], 'the finished check has no open answers');

  openTab(workspaceOf(clone(store.doc)), session);
  assert.equal(Check.unaskedAnswers(store).length, 2);
  // Leaving another correction unchanged keeps them, too.
  actions.revisit(store, { qid: 'S1' });
  actions.cancelRevisit(store);
  assert.equal(Check.unaskedAnswers(store).length, 2);

  actions.revisit(store, { qid: 'HR4' });
  answer(A.HR4);
  assert.deepEqual(answersOf(stored()), answersOf(done));
  assert.deepEqual(Check.unaskedAnswers(store), []);
});

test('an answer that names the former role is asked again also when its question returns later', () => {
  assessed(B);
  actions.revisit(store, { qid: 'E1' });
  answer('deployer');
  answer(['establishedInEU']);
  assert.equal(currentQuestion().id, 'R4');
  // The check ends before the question that waits for confirmation.
  actions.revisit(store, { qid: 'A0' });
  answer('no');
  assert.equal(stored().completed, true);
  actions.revisit(store, { qid: 'A0' });
  answer('yes');
  assert.equal(currentQuestion().id, 'R4');
  assert.equal(Check.formerRoleOf(store, 'R4'), 'provider');
});

test('a correction without later answers can be left, but not into another document', () => {
  const last = () => stored().answerPath.at(-1).questionId;
  const session = openTab(workspaceOf(emptyDoc()));
  const done = complete({ ...B, R4: ['none'] });
  assert.equal(last(), 'R4');
  actions.revisit(store, { qid: 'R4' });
  answer(['interactNaturalPersons']);
  assert.deepEqual(Check.replayTail(store), []);
  assert.equal(Check.canCancelRevisit(store), true);
  const open = clone(store.doc);
  const kept = new Map(session);

  openTab(workspaceOf(open), session);
  assert.equal(Check.canCancelRevisit(store), true);
  actions.cancelRevisit(store);
  assert.deepEqual(answersOf(stored()), answersOf(done));

  // Another window went on with the same check in the meantime.
  openTab(workspaceOf(open));
  answer(NEUTRAL[currentQuestion().id]);
  openTab(workspaceOf(clone(store.doc)), kept);
  assert.equal(Check.canCancelRevisit(store), false);
});

test('a result that only changed rules replace stays in the document until it is confirmed', () => {
  const now = assessed({
    E1: 'productManufacturer',
    E3: ['placedTogether'],
    HR6: ['radioEquipment'],
    HR2R: 'regulatedProduct',
    HR7: 'yes',
    HR8: 'yes',
    HR3: 'requiredNonHealthSafetyOnly',
    S1: ['productManufacturerPlacesOnMarket'],
  });
  assert.equal(now.aiActRiskClass, 'manufacturerOnly');
  const earlier = {
    obligations: now.obligations.filter((id) => id !== 'productManufacturer'),
    aiActRiskClass: 'minimal',
  };
  const docWith = (result) => ({
    ...emptyDoc(),
    euAiAct: {
      ...now,
      ...result,
      classification: result.aiActRiskClass,
      riskClassification: result.aiActRiskClass,
      flowchart: { ...now.flowchart, ...result },
      questionnaireRevision: 2,
    },
  });
  openTab(workspaceOf(docWith(earlier)));
  assert.equal(stored().aiActRiskClass, 'minimal');
  assert.equal(classificationState(Check.runtimeState()), 'rules');
  actions.confirmRuleChange(store);
  assert.equal(stored().aiActRiskClass, 'manufacturerOnly');
  assert.equal(classificationState(Check.runtimeState()), 'done');

  // Any other difference is replaced at once and reviewed: the document never keeps a class the
  // answers do not give.
  openTab(workspaceOf(docWith({ ...earlier, aiActRiskClass: 'high' })));
  assert.equal(stored().aiActRiskClass, 'manufacturerOnly');
  assert.equal(classificationState(Check.runtimeState()), 'review');
});

test('a legacy answer from an earlier file is asked again, everything it says is kept', async () => {
  const LEGACY = {
    E1: 'provider',
    E4: ['additionalDeployerRole', 'organisationSME', 'article111LegacyTypeModel'],
    HR2: ['lifts'],
    HR2R: 'regulatedProduct',
    HR7: 'yes',
    HR8: 'yes',
    HR3: 'requiredHealthSafety',
    HR4: ['employment'],
    HR5: ['yes'],
    S1: ['placeOnMarketAI'],
  };
  const done = assessed(LEGACY);
  assert.ok(done.obligations.includes('deployerHighRisk'));
  const projectFile = await projectFileOf(store.doc);
  assert.equal(projectFile.questionnaireRevision, 3);
  const { questionnaireRevision: _r, ...earlierFile } = projectFile;
  const withoutPath = ({ answerPath: _p, ...slice }) => slice;
  const revision2 = {
    ...done,
    questionnaireRevision: 2,
    flowchart: { ...done.flowchart, questionnaireRevision: 2 },
  };
  for (const [name, slice] of [
    ['project file, answers only', earlierFile],
    ['stored state with its path', revision2],
    ['stored state without a path', withoutPath(revision2)],
  ]) {
    store.replaceDoc({ ...emptyDoc(), euAiAct: clone(slice) });
    ensureRuntime(store);
    assert.equal(currentQuestion()?.id, 'E4', name);
    const kept = new Map(Check.replayTail(store).map((entry) => [entry.questionId, entry.answer]));
    assert.deepEqual(kept.get('E4'), LEGACY.E4, name);
    Check.preselectFromReplay(store);
    assert.deepEqual(Check.runtimeState().selectedAnswer, LEGACY.E4, `${name}: preselected`);
    // A file is confirmed answer by answer from there, as every import behind an open question.
    for (let guard = 0; guard < 30 && currentQuestion(); guard += 1) actions.next(store);
    const result = stored();
    assert.deepEqual(answersOf(result), answersOf(done), name);
    assert.deepEqual([...result.obligations].sort(), [...done.obligations].sort(), name);
    assert.equal(result.importedClassificationReview.reviewRequired, false, name);
  }
});
