/**
 * Classification rules of the EU AI Act Check that follow the role instead of a single question, and
 * what they do to assessments stored under earlier rules: the difference is shown and confirmed once,
 * answers and ticks stay.
 *
 * Usage: node tests/test-aiact-changed-rules.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import * as Revision from '../src/core/eu-ai-act-questionnaire-revision.js';
import * as Runtime from '../src/core/eu-ai-act-runtime.js';
import {
  buildEuAiActComplianceViewState,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import { classificationState } from '../src/ui-v2/modules/kivo/status-model.js';
import { getState } from '../src/core/state.js';

const { isExplainedByRuleChanges, openQuestionOfStoredCheck, ruleChangeOf } = Revision;
const {
  backModernAiActQuestion,
  confirmModernAiActRuleChange,
  getModernAiActCurrentQuestion,
  nextModernAiActQuestion,
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
  selectModernAiActOption,
  toggleModernAiActOption,
} = Runtime;
const clone = (value) => JSON.parse(JSON.stringify(value));
const NEUTRAL = {
  A0: 'yes',
  E3: ['placedTogether'],
  HR2R: 'regulatedProduct',
  HR7: 'yes',
  HR8: 'yes',
  HR3: 'requiredHealthSafety',
  HR5: ['yes'],
  R2A: 'no',
  R4B: 'notObvious',
  R4C: 'exceptionDoesNotApply',
  R4A: 'no',
};
const state = () => clone(readModernEuAiActRuntimeState({ includeEmpty: true }));

function classify(map) {
  restartModernAiActRuntime();
  for (let guard = 0; guard < 60 && getModernAiActCurrentQuestion(); guard += 1) {
    const question = getModernAiActCurrentQuestion();
    const answer = map[question.id] ?? NEUTRAL[question.id] ?? ['none'];
    if (question.type === 'multi') answer.forEach((value) => toggleModernAiActOption(value));
    else selectModernAiActOption(answer);
    nextModernAiActQuestion();
    assert.notEqual(getModernAiActCurrentQuestion()?.id, question.id, `${question.id}: ${answer}`);
  }
  return state();
}

const IMPORTER_USES_ITSELF = { E1: 'importer', S1: ['importerInEU', 'establishedInEU'] };
const RADIO_MANUFACTURER = {
  E1: 'productManufacturer',
  HR6: ['radioEquipment'],
  HR3: 'requiredNonHealthSafetyOnly',
  S1: ['productManufacturerPlacesOnMarket'],
};
const SCORING_WITH_MODEL = {
  E1: 'provider',
  S1: ['placeOnMarketAI', 'placeOnMarketGPAI'],
  R1: ['commissionDecision'],
  R3: ['socialScoring'],
};

test('AI literacy follows from the provider or deployer role, whichever question states it', () => {
  for (const map of [
    IMPORTER_USES_ITSELF,
    { E1: 'distributor', S1: ['distributorPlaceOnMarket', 'establishedInEU'] },
    { E1: 'importer', S1: ['importerInEU'], R4: ['interactNaturalPersons'] },
    { E1: 'distributor', S1: ['distributorPlaceOnMarket'], R4: ['deepfake'] },
  ])
    assert.ok(classify(map).obligations.includes('aiLiteracy'), JSON.stringify(map));
  // Supply chain only, and private use.
  assert.ok(!classify({ E1: 'importer', S1: ['importerInEU'] }).obligations.includes('aiLiteracy'));
  const privateUse = { ...IMPORTER_USES_ITSELF, R2: ['personalUse'] };
  assert.ok(!classify(privateUse).obligations.includes('aiLiteracy'));
});

test('a system under Annex I, Section B only gets the literacy group from the added role as well', () => {
  const machine = classify({ ...IMPORTER_USES_ITSELF, HR1: ['machinery'] });
  assert.equal(machine.aiActRiskClass, 'high');
  assert.ok(machine.obligations.includes('annexISectionBLimited'));
  assert.ok(machine.obligations.includes('aiLiteracy'));
});

test('every combination of role answers in scope carries AI literacy for provider and deployer', () => {
  for (const E1 of ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'])
    for (const S1 of [['placeOnMarketAI'], ['establishedInEU'], ['placeOnMarketAI', 'establishedInEU']])
      for (const R4 of [['none'], ['deepfake'], ['interactNaturalPersons'], ['emotionRecognition']])
        for (const HR4 of [['none'], ['employment']]) {
          const result = classify({ E1, S1, R4, HR4 });
          assert.ok(result.entityRoles.length > 0);
          assert.ok(result.obligations.includes('aiLiteracy'), JSON.stringify({ E1, S1, R4, HR4 }));
        }
});

test('a product manufacturer keeps its group for every answer that leads to no high risk', () => {
  for (const HR3 of ['requiredNonHealthSafetyOnly', 'notRequired', 'unknown']) {
    const result = classify({ ...RADIO_MANUFACTURER, HR3 });
    assert.ok(result.obligations.includes('productManufacturer'), HR3);
    assert.equal(result.aiActRiskClass, 'manufacturerOnly');
  }
  const outside = { ...RADIO_MANUFACTURER, E3: ['none'], E4: ['additionalDeployerRole'] };
  assert.ok(!classify({ ...outside, S1: ['establishedInEU'] }).obligations.includes('productManufacturer'));
});

test('a prohibited practice leaves the obligations for a general-purpose AI model in place', () => {
  const systemic = classify(SCORING_WITH_MODEL);
  assert.equal(systemic.aiActRiskClass, 'prohibited');
  assert.deepEqual([...systemic.obligations].sort(), [
    'aiLiteracy',
    'gpaiProvider',
    'gpaiSystemicRisk',
    'prohibited',
  ]);
  const open = classify({ ...SCORING_WITH_MODEL, R1: ['none'], R2: ['openSource'] });
  assert.ok(open.obligations.includes('gpaiProviderOpenSourceNonSystemic'));
  // Without a model nothing but AI literacy stays beside it.
  const system = classify({ E1: 'provider', S1: ['placeOnMarketAI'], R3: ['socialScoring'] });
  assert.deepEqual([...system.obligations].sort(), ['aiLiteracy', 'prohibited']);
});

/** The check as version 1.0.1 stored it: same answers, the result of its rules, one tick. */
function storedEarlier(map, { drop = [], cls = null } = {}) {
  const slice = classify(map);
  const view = buildEuAiActComplianceViewState(getState('aiact'));
  const item = view.obligations.flatMap((group) => group.items)[0];
  toggleEuAiActComplianceRequirement({ key: item.key, obligationId: item.obligationId, checked: true });
  const withTick = { ...slice, ...clone(getState('aiact')) };
  const result = {
    obligations: slice.obligations.filter((id) => !drop.includes(id)),
    aiActRiskClass: cls ?? slice.aiActRiskClass,
  };
  return {
    ...withTick,
    ...result,
    classification: result.aiActRiskClass,
    riskClassification: result.aiActRiskClass,
    flowchart: { ...slice.flowchart, ...result },
    questionnaireRevision: 2,
  };
}
const STORED = [
  ['role from S1', IMPORTER_USES_ITSELF, { drop: ['aiLiteracy'] }, { groupsAdded: ['aiLiteracy'] }],
  [
    'manufacturer',
    RADIO_MANUFACTURER,
    { drop: ['productManufacturer'], cls: 'minimal' },
    {
      groupsAdded: ['productManufacturer'],
      classBefore: 'minimal',
      classAfter: 'manufacturerOnly',
    },
  ],
  [
    'prohibited practice and model',
    SCORING_WITH_MODEL,
    { drop: ['gpaiProvider', 'gpaiSystemicRisk'] },
    { groupsAdded: ['gpaiProvider', 'gpaiSystemicRisk'] },
  ],
];

for (const [name, map, earlier, expected] of STORED) {
  test(`stored under earlier rules, ${name}: the difference is shown and confirmed once`, () => {
    const now = classify(map);
    const stored = storedEarlier(map, earlier);
    assert.equal(openQuestionOfStoredCheck(stored), null, 'it stays a finished check');

    const opened = restoreModernAiActRuntime(clone(stored));
    assert.deepEqual(ruleChangeOf(opened), {
      classBefore: null,
      classAfter: null,
      groupsRemoved: [],
      ...expected,
    });
    assert.equal(opened.importedClassificationReview.reviewRequired, true, 'reports say so as well');
    assert.deepEqual(opened.importedClassificationReview.reconfirmationQuestionIds, []);
    assert.equal(classificationState(opened), 'rules');

    // Saved without a confirmation it is still to be confirmed after the next start.
    const again = restoreModernAiActRuntime(clone(opened));
    assert.deepEqual(ruleChangeOf(again), ruleChangeOf(opened));

    const confirmed = clone(confirmModernAiActRuleChange());
    assert.equal(confirmed.importedClassificationReview.reviewRequired, false);
    assert.deepEqual(confirmed.answerPath, stored.answerPath);
    assert.deepEqual(confirmed.complianceChecks, stored.complianceChecks);
    assert.deepEqual(confirmed.complianceCheckAttestations, stored.complianceCheckAttestations);
    assert.deepEqual(confirmed.obligations, now.obligations);
    assert.equal(confirmed.aiActRiskClass, now.aiActRiskClass);
    const stable = restoreModernAiActRuntime(clone(confirmed));
    assert.equal(ruleChangeOf(stable), null);
    assert.equal(stable.importedClassificationReview.reviewRequired, false);
  });
}

test('stored under earlier rules, the rules do not concern it: nothing to confirm', () => {
  const stored = storedEarlier({ E1: 'deployer', S1: ['establishedInEU'], HR4: ['employment'] });
  const opened = restoreModernAiActRuntime(clone(stored));
  assert.equal(opened.importedClassificationReview.reviewRequired, false);
  assert.equal(classificationState(opened), 'done');
});

test('a difference the rules do not explain is still reviewed answer by answer', () => {
  for (const [map, forged] of [
    [{ E1: 'provider', S1: ['placeOnMarketAI'], HR4: ['employment'] }, { cls: 'minimal' }],
    [RADIO_MANUFACTURER, { drop: ['productManufacturer'], cls: 'prohibited' }],
    [
      { E1: 'provider', S1: ['placeOnMarketAI'], R4: ['interactNaturalPersons'] },
      { drop: ['transparencyNaturalPersons'] },
    ],
  ]) {
    const opened = restoreModernAiActRuntime(storedEarlier(map, forged));
    const review = opened.importedClassificationReview;
    assert.equal(ruleChangeOf(opened), null);
    assert.equal(review.reconfirmationQuestionIds.length, opened.answerPath.length);
    assert.equal(classificationState(opened), 'review');
  }
  // A file from elsewhere is never measured by the rules it names.
  const [, map, earlier] = STORED[0];
  const imported = restoreModernAiActRuntime(storedEarlier(map, earlier), { imported: true });
  assert.equal(ruleChangeOf(imported), null);
  assert.ok(imported.importedClassificationReview.reconfirmationQuestionIds.length > 0);
});

test('an unfinished check goes on without a review', () => {
  const running = storedEarlier(RADIO_MANUFACTURER, { drop: ['productManufacturer'], cls: 'minimal' });
  const cut = running.answerPath.findIndex((entry) => entry.questionId === 'S1');
  const path = running.answerPath.slice(0, cut);
  const answers = Object.fromEntries(path.map((entry) => [entry.questionId, entry.answer]));
  const unfinished = {
    ...running,
    completed: false,
    currentQuestion: 'S1',
    aiActRiskClass: null,
    answerPath: path,
    answers,
    classificationQuestions: answers,
    flowchart: {
      ...running.flowchart,
      answers,
      currentQuestion: 'S1',
      result: null,
      aiActRiskClass: null,
      classificationFinalized: false,
      history: path.map((entry) => entry.questionId),
    },
  };
  const opened = restoreModernAiActRuntime(clone(unfinished));
  assert.equal(opened.importedClassificationReview.reviewRequired, false);
  assert.equal(classificationState(opened), 'running');
});

test('a changed result that is still to be confirmed ends with a new answer', () => {
  const [, map, earlier] = STORED[1];
  assert.ok(ruleChangeOf(restoreModernAiActRuntime(storedEarlier(map, earlier))));
  backModernAiActQuestion();
  assert.equal(ruleChangeOf(state()), null, 'an open check has no result');
  assert.equal(classificationState(state()), 'running');
  nextModernAiActQuestion();
  assert.equal(state().completed, true);
  assert.equal(state().importedClassificationReview.reviewRequired, false);
});

test('several rule changes in a row show the first and the last result', () => {
  const difference = (importedValue, replayedValue, field = 'obligations') => ({
    source: 'classification-rules',
    field,
    importedValue,
    replayedValue,
  });
  const slice = {
    completed: true,
    importedClassificationReview: {
      derivedFieldMismatches: [
        difference(['a', 'b'], ['a', 'b', 'c']),
        difference(['a', 'b', 'c'], ['a', 'c', 'd']),
        difference('minimal', 'high', 'aiActRiskClass'),
      ],
    },
  };
  assert.deepEqual(ruleChangeOf(slice), {
    classBefore: 'minimal',
    classAfter: 'high',
    groupsAdded: ['c', 'd'],
    groupsRemoved: ['b'],
  });
  assert.equal(ruleChangeOf({ ...slice, completed: false }), null);
  assert.equal(isExplainedByRuleChanges([difference(['a'], [])], 2), false);
  assert.equal(isExplainedByRuleChanges([], 2), false);
});
