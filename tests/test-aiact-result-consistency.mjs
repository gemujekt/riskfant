#!/usr/bin/env node
// The result of the EU AI Act Check says the same everywhere: the explaining sentence of the report never
// rules out an obligation the report lists, every role with obligations is named, a result that is no
// risk class is not called one, and a requirement on an exception counts only while it can apply.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEuAiActComplianceViewState } from '../src/core/eu-ai-act-compliance-state.js';
import {
  nextModernAiActQuestion,
  getModernAiActCurrentQuestion,
  getModernAiActVisibleOptions,
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  selectModernAiActOption,
  toggleModernAiActOption,
} from '../src/core/eu-ai-act-runtime.js';
import { keySentence, resultBodyKey } from '../src/export/pdf/v3/aiact.js';
import { buildAiActModel } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { registerTranslations } from '../src/core/i18n.js';
import { uiText } from '../src/ui-v2/modules/kivo/display.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

registerTranslations('de', de);
registerTranslations('en', en);

/** Answers the question tree; a question without an answer gets "none", "no" or its last option. */
function classify(answers) {
  restartModernAiActRuntime();
  for (let q = getModernAiActCurrentQuestion(); q; q = getModernAiActCurrentQuestion()) {
    const values = getModernAiActVisibleOptions(q).map((o) => o.value);
    const fallback = ['none', 'no'].find((v) => values.includes(v)) || values.at(-1);
    for (const value of [answers[q.id] ?? fallback].flat())
      if (q.type === 'multi') toggleModernAiActOption(value);
      else selectModernAiActOption(value);
    nextModernAiActQuestion();
  }
  const state = readModernEuAiActRuntimeState();
  assert.equal(state.completed, true);
  return state;
}
const EXCEPTION = ['narrowProceduralTask', 'noSignificantRisk', 'noProfiling', 'documentedAssessment'];

test('the explaining sentence fits the listed obligation groups', () => {
  const key = (answers) => {
    const { aiActRiskClass: riskClass, obligations: groups } = classify(answers);
    return resultBodyKey({ riskClass, groups, exception: Boolean(answers.HR5) });
  };
  const provider = { A0: 'yes', E1: 'provider', S1: 'placeOnMarketAI' };
  assert.equal(key(provider), 'verdictBodyMinimal');
  assert.equal(key({ ...provider, R2A: 'unknown' }), 'verdictBodyMinimalGroups');
  assert.equal(key({ A0: 'yes', E1: 'importer', S1: 'importerInEU' }), 'verdictBodyNoGroups');
  const listed = { ...provider, HR4: 'employment', HR5: EXCEPTION };
  assert.equal(key(listed), 'verdictBodyArt63Exception');
  assert.equal(key({ ...listed, R4: 'interactNaturalPersons' }), 'verdictBodyLimitedArt63Exception');
  assert.equal(key({ ...provider, R4: 'interactNaturalPersons' }), 'verdictBodyLimited');
});

test('exports name every role that has obligations, the primary role first', () => {
  const roles = (answers) => buildAiActModel({ aiact: classify({ A0: 'yes', ...answers }) }).entityRoles;
  assert.deepEqual(roles({ E1: 'provider', S1: ['placeOnMarketAI', 'establishedInEU'] }), ['provider', 'deployer']);
  // Taking over the provider role (Art. 25) keeps the role as deployer.
  const takeover = { E2: 'rename', E2A: 'ownOrganisation', HR4: 'employment', HR5: 'yes' };
  assert.deepEqual(roles({ E1: 'deployer', S1: 'establishedInEU', ...takeover }), ['provider', 'deployer']);
  assert.deepEqual(roles({ E1: 'distributor', S1: 'distributorPlaceOnMarket' }), ['distributor']);
});

test('a result that is no risk class is not called one', () => {
  const D = { classified: true, role: 'Betreiber', riskClass: 'outOfScope', riskClassLabel: 'Nicht anwendbar', obligations: [] };
  assert.doesNotMatch(keySentence(D, 'de'), /Risikoklasse/);
  assert.doesNotMatch(keySentence(D, 'en'), /risk class/);
  assert.match(keySentence({ ...D, riskClass: 'minimal' }, 'de'), /Risikoklasse/);
});

test('a requirement on an exception that does not apply is named, but not counted', () => {
  const direct = { A0: 'yes', E1: 'provider', S1: 'placeOnMarketAI', R4: 'interactNaturalPersons' };
  const group = (answers) =>
    buildEuAiActComplianceViewState(classify({ ...direct, ...answers })).obligations.find(
      (o) => o.id === 'transparencyNaturalPersons',
    );
  const keys = (items) => items.map((it) => it.evidenceKey);
  const ruledOut = group({ R4B: 'notObvious', R4C: 'exceptionDoesNotApply' });
  assert.deepEqual(keys(ruledOut.notApplicableItems), ['naturalPersonLawEnforcementException', 'naturalPersonObviousnessException']);
  const open = group({ R4B: 'unknown', R4C: 'unknown' });
  assert.deepEqual(open.notApplicableItems, []);
  assert.equal(open.totalCount, ruledOut.totalCount + 2);
  const claimed = group({ R4B: 'notObvious', R4C: 'particularUsesOnly' });
  assert.deepEqual(keys(claimed.notApplicableItems), ['naturalPersonObviousnessException']);
  assert.match(uiText(de['euAiAct.note.art50LawEnforcementInventoriedException'], 'de'), /Die Nachweise [^.]* bleiben zugeordnet/);
});
