#!/usr/bin/env node
/**
 * tests/test-fria-bridge.mjs
 *
 * The FRIA bridge of the GDPR module (renderFriaBridgeNote in
 * src/steps/dsfa-presentation.js) must fire on the SAME predicate that gates
 * the FRIA form of the EU AI Act module (resolveFriaApplicabilityFromSlice in
 * src/data/eu-ai-act/fria.js), not on the broader "high-risk AI" signal -
 * which also matches Providers and Annex III point 2-only deployers, for whom
 * the EU AI Act module correctly shows no form.
 *
 * This drives the real resolver end-to-end with representative `aiact` slices
 * (mirroring the join in model() of src/ui-v2/modules/dsgvo/engine.js) so a
 * change to the resolver's shape or the bridge's gating condition cannot
 * silently make the two diverge.
 */

import assert from 'node:assert/strict';
import { resolveFriaApplicabilityFromSlice } from '../src/data/eu-ai-act/fria.js';
import { renderFriaBridgeNote } from '../src/steps/dsfa-presentation.js';

let pass = 0;
function test(name, fn) {
  fn();
  pass++;
  console.log(`  ✓ ${name}`);
}

console.log('FRIA bridge (Step 6) — single-predicate consistency with Step 5 (F1)');

/** Mirrors the join in model() of src/ui-v2/modules/dsgvo/engine.js. */
function bridgeBreakdown(aiactSlice, dpiaStatus = 'required') {
  const { applicable, pending } = resolveFriaApplicabilityFromSlice(aiactSlice);
  return {
    dpia: { status: dpiaStatus },
    aiActFriaApplicable: applicable,
    aiActFriaPending: pending,
  };
}

// Slices use `answers.HR4` (not a bare `annexIII` property) - the only shape
// sliceToClassification() actually receives from a real, persisted `aiact`
// state slice in production (see fria.js's sliceToClassification() doc
// comment: the domain-core engine's exportAnswers() drops the derived
// `annexIII` convenience field, so `answers.HR4` is the sole reliable source).

test('Provider high-risk AI: FRIA never applies to Providers - no note', () => {
  const slice = {
    obligations: ['providerHighRisk'],
    answers: { E1: 'provider', HR4: ['essentialCredit'] }, // even with an eligible/5(b) area, role gates it out
    highRisk: true,
  };
  const breakdown = bridgeBreakdown(slice);
  assert.equal(breakdown.aiActFriaApplicable, false);
  assert.equal(renderFriaBridgeNote(breakdown), '');
});

test('Deployer Annex III 5(b) credit trigger: FRIA applies by operation of law - note shown', () => {
  const slice = {
    obligations: ['deployerHighRisk', 'fundamentalRightsImpactAssessment'],
    answers: { E1: 'deployer', R5: ['none'], HR4: ['essentialCredit'] },
    highRisk: true,
  };
  const breakdown = bridgeBreakdown(slice);
  assert.equal(breakdown.aiActFriaApplicable, true);
  assert.match(renderFriaBridgeNote(breakdown), /FRIA|Art\. 27/);
});

test('Deployer, Annex III point 2 (critical infrastructure) only: excluded from FRIA - no note', () => {
  const slice = {
    obligations: ['deployerHighRisk'],
    answers: { E1: 'deployer', R5: ['none'], HR4: ['criticalInfrastructure'] },
    highRisk: true,
  };
  const breakdown = bridgeBreakdown(slice);
  assert.equal(breakdown.aiActFriaApplicable, false);
  assert.equal(renderFriaBridgeNote(breakdown), '');
});

test('DPIA not required: no note regardless of FRIA applicability', () => {
  const slice = {
    obligations: ['fundamentalRightsImpactAssessment'],
    answers: { E1: 'deployer' },
    highRisk: true,
  };
  const breakdown = bridgeBreakdown(slice, 'not-required');
  assert.equal(breakdown.aiActFriaApplicable, true);
  assert.equal(renderFriaBridgeNote(breakdown), '');
});

test('Consistency invariant: Step-5-form-visible predicate === Step-6-note-possible predicate', () => {
  // Same resolver call feeds both surfaces - assert
  // there is exactly one source of truth, not two independently-gated checks.
  const scenarios = [
    { answers: { E1: 'deployer', R5: ['publicBodyOrService'], HR4: ['justice'] }, highRisk: true },
    { answers: { E1: 'deployer', R5: ['none'], HR4: ['essentialInsurance'] }, highRisk: true },
    { answers: { E1: 'provider', HR4: ['essentialCredit'] }, highRisk: true },
    { answers: { E1: 'deployer', HR4: ['employment'] }, highRisk: true }, // R5 unanswered -> pending
  ];
  for (const slice of scenarios) {
    const step5Applicable = resolveFriaApplicabilityFromSlice(slice).applicable;
    const breakdown = bridgeBreakdown(slice);
    const step6NoteFires = renderFriaBridgeNote(breakdown) !== '';
    assert.equal(
      step6NoteFires,
      step5Applicable || breakdown.aiActFriaPending,
      `mismatch for ${JSON.stringify(slice)}`,
    );
  }
});

test('naming Annex III 5(b)/5(c) in R5 counts although HR4 does not contain the area', () => {
  const deployer = (answers, facts = {}) => ({
    answers: { E1: 'deployer', HR4: ['employment'], HR5: ['yes'], ...answers },
    highRisk: true,
    ...facts,
  });
  const sectionBOnly = {
    annexISectionBLimited: true,
    productLawContext: { selectedLawIds: ['eu:regulation:2018/858'] },
    highRiskBasis: ['Annex I, Section B (third-party conformity assessment required)'],
  };
  const exception = [
    'narrowProceduralTask',
    'noSignificantRisk',
    'noProfiling',
    'documentedAssessment',
  ];
  for (const [trigger, area] of [
    ['annexIII5bCredit', 'essentialCredit'],
    ['annexIII5cInsurance', 'essentialInsurance'],
  ]) {
    const R5 = [trigger];
    for (const [expected, slice, name] of [
      [true, deployer({ R5 }), 'another Annex III area'],
      [true, deployer({ R5, HR4: ['criticalInfrastructure'] }), 'point 2 only'],
      [true, deployer({ R5, HR4: ['none'], HR2: ['lifts'] }), 'high-risk under Annex I, Section A'],
      [false, deployer({ R5, E1: 'provider' }), 'no deployer'],
      [false, deployer({ R5 }, { prohibited: true }), 'prohibited practice'],
      [false, deployer({ R5, HR4: [area], HR5: exception }), 'exception under Art. 6(3) for the area'],
      [true, deployer({ R5, HR5: exception }), 'exception under Art. 6(3) for another area only'],
      [false, deployer({ R5, HR4: ['none'] }, sectionBOnly), 'only Annex I, Section B'],
      [true, deployer({ R5 }, { ...sectionBOnly, highRiskBasis: ['Annex III'] }), 'also Annex III'],
    ]) {
      const breakdown = bridgeBreakdown(slice);
      assert.equal(breakdown.aiActFriaApplicable, expected, `${trigger}: ${name}`);
      assert.equal(renderFriaBridgeNote(breakdown) !== '', expected);
    }
  }
});

console.log(`\n${pass} FRIA bridge assertions passed.`);
