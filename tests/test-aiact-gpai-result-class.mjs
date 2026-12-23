#!/usr/bin/env node
/**
 * A general-purpose AI model gets its own result, never "Minimal risk": the risk classes of the
 * EU AI Act describe systems, the obligations of a model provider follow from Art. 53 and 55.
 * Covers the engine, assessments stored with the earlier class, the portfolio and every label map.
 *
 * Usage: node tests/test-aiact-gpai-result-class.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createClassificationState,
  exportAnswers,
  finalizeClassification,
  gpaiModelClass,
  importAnswers,
} from '../src/services/flowchart-engine.js';
import {
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
  nextModernAiActQuestion,
  getModernAiActCurrentQuestion,
  selectModernAiActOption,
  toggleModernAiActOption,
} from '../src/core/eu-ai-act-runtime.js';
import { computeRiskClass } from '../src/portfolio/progress-extract.js';
import { __PORTFOLIO_I18N__ } from '../src/portfolio/i18n-portfolio.js';
import { buildAiActModel } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { flowchartRiskClassColor } from '../src/export/diagram-svg.js';
import {
  isFinalizedNonHighRiskClass,
  evaluateAnnexConsistency,
} from '../src/export/annex-consistency.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

const GPAI = { gpaiModel: false, gpaiModelSystemicRisk: true };

function finalized(facts) {
  return finalizeClassification({ ...createClassificationState(), ...facts });
}

function answer(map) {
  restartModernAiActRuntime();
  for (let guard = 0; guard < 60; guard += 1) {
    const question = getModernAiActCurrentQuestion();
    if (!question) return readModernEuAiActRuntimeState({ includeEmpty: true });
    const values = (question.options || []).map((option) => option.value);
    const want = map[question.id] ?? (values.includes('none') ? ['none'] : [values[0]]);
    for (const value of want) {
      const selected = [readModernEuAiActRuntimeState({ includeEmpty: true }).selectedAnswer].flat();
      if (selected.includes(value)) continue;
      if (question.type === 'multi') toggleModernAiActOption(value, value === 'none');
      else selectModernAiActOption(value);
    }
    nextModernAiActQuestion();
  }
  throw new Error(`question tree stops at ${getModernAiActCurrentQuestion()?.id}`);
}

const PROVIDER = { A0: ['yes'], E1: ['provider'], S1: ['placeOnMarketGPAI'], R2A: ['no'] };

test('the engine names general-purpose AI models instead of "minimal"', () => {
  for (const [cls, systemic] of Object.entries(GPAI)) {
    const state = finalized({ isGPAI: true, gpaiSystemicRisk: systemic });
    assert.equal(state.aiActRiskClass, cls);
    assert.equal(importAnswers(exportAnswers(state)).aiActRiskClass, cls);
  }
  assert.equal(finalized({}).aiActRiskClass, 'minimal');
  // Open-source models with a partial exemption stay models (Art. 53(2)), they are not excluded.
  assert.equal(finalized({ isGPAI: true, exclusions: ['openSource'] }).aiActRiskClass, 'gpaiModel');
});

test('system classes keep precedence over the model result', () => {
  assert.equal(finalized({ isGPAI: true, highRisk: true }).aiActRiskClass, 'high');
  assert.equal(finalized({ isGPAI: true, prohibited: true }).aiActRiskClass, 'prohibited');
  assert.equal(
    finalized({ isGPAI: true, transparencyFunctions: ['interactNaturalPersons'] }).aiActRiskClass,
    'limited',
  );
});

for (const [cls, r1] of [
  ['gpaiModel', ['none']],
  ['gpaiModelSystemicRisk', ['highImpactCapabilities']],
]) {
  test(`${cls}: question path, storage with the earlier class and portfolio`, () => {
    const state = answer({ ...PROVIDER, R1: r1 });
    assert.equal(state.aiActRiskClass, cls);
    assert.equal(state.classification, cls);

    const stored = JSON.parse(JSON.stringify(state));
    for (const container of [stored, stored.flowchart].filter(Boolean)) {
      for (const field of ['aiActRiskClass', 'classification', 'riskClassification']) {
        if (field in container) container[field] = 'minimal';
      }
    }
    assert.equal(computeRiskClass({ euAiAct: stored }), cls);
    const restored = restoreModernAiActRuntime(stored);
    assert.equal(restored.aiActRiskClass, cls);
    assert.equal(restored.importedClassificationReview.reviewRequired, false);
    assert.equal(computeRiskClass({ euAiAct: restored }), cls);
    assert.equal(computeRiskClass({ euResult: restored }), cls);

    const model = buildAiActModel({ aiact: stored });
    assert.equal(model.riskClass, cls);
    assert.equal(model.highRisk, false);
    assert.doesNotMatch(model.riskClassLabel, /minimal/i);
  });
}

test('every label and format knows both results', () => {
  for (const cls of Object.keys(GPAI)) {
    for (const [lang, dict] of [
      ['de', de],
      ['en', en],
    ]) {
      const label = dict[`euAiAct.risk.${cls}`];
      assert.match(label, lang === 'de' ? /allgemeinem Verwendungszweck/ : /General-purpose AI/i);
      assert.equal(/systemisch|systemic/i.test(label), GPAI[cls]);
      const portfolio = __PORTFOLIO_I18N__[lang.toUpperCase()];
      assert.ok(portfolio[`portfolio.riskClass.${cls}`]);
    }
    assert.notDeepEqual(flowchartRiskClassColor(cls), flowchartRiskClassColor('minimal'));
    // Annex IV documents a high-risk system; a model has its own documentation under Annex XI.
    assert.equal(isFinalizedNonHighRiskClass(cls), true);
    const report = evaluateAnnexConsistency({
      documentType: 'eu-ai-act-annex-iv',
      riskClass: cls,
      entityType: 'provider',
      systemName: 'Model',
    });
    assert.ok(report.findings.some((finding) => finding.id === 'AIAC-C7'));
  }
  assert.equal(gpaiModelClass('minimal', { isGPAI: true }), 'gpaiModel');
  assert.equal(gpaiModelClass('minimal', {}), 'minimal');
  assert.equal(gpaiModelClass('high', { isGPAI: true }), 'high');
});
