/**
 * Rules of the EU AI Act check that meet: free licence and product manufacturer, Annex IV without
 * high risk, start of Art. 27 beside an Annex I basis, uses named only in R5.
 *
 * Usage: node --test tests/test-aiact-combined-rules.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildEuAiActComplianceViewState } from '../src/core/eu-ai-act-compliance-state.js';
import { getState } from '../src/core/state.js';
import { previewAnnexFormats } from '../src/export/annex-export-run.js';
import { classify } from './helpers/ai-act-answers.mjs';

const RADIO = { E1: 'productManufacturer', HR6: ['radioEquipment'] };
const EXCEPTION = ['narrowProceduralTask', 'noSignificantRisk', 'noProfiling', 'documentedAssessment'];

test('a free licence excludes a product system without high risk (Art. 2(12))', () => {
  for (const HR3 of ['requiredNonHealthSafetyOnly', 'notRequired', 'unknown']) {
    const free = classify({ ...RADIO, HR3, R2: ['openSource'] });
    assert.equal(free.aiActRiskClass, 'excluded', HR3);
    assert.deepEqual([...free.obligations], []);
  }
  assert.equal(classify({ ...RADIO, R2: ['openSource'] }).aiActRiskClass, 'high');
});

test('Annex IV does not apply to a product manufacturer without a high-risk system (Art. 11)', async () => {
  assert.equal(classify({ ...RADIO, HR3: 'requiredNonHealthSafetyOnly' }).aiActRiskClass, 'manufacturerOnly');
  assert.equal((await previewAnnexFormats())['annex-iv'].applies, false);
  classify(RADIO);
  assert.equal((await previewAnnexFormats())['annex-iv'].applies, true);
});

test('Art. 27 starts with Annex III also beside an Annex I basis', () => {
  for (const map of [{ HR2: ['lifts'], R5: ['annexIII5bCredit'] }, { HR2: ['lifts'], HR4: ['essentialCredit'] }]) {
    classify({ E1: 'deployer', ...map });
    const group = buildEuAiActComplianceViewState(getState('aiact')).obligations.find(
      (item) => item.id === 'fundamentalRightsImpactAssessment',
    );
    assert.equal(group.operativeDeadlineDate || group.deadlineDate, '2027-12-02');
  }
});

test('an exception for another area does not contradict the use named in R5', () => {
  const facts = { E1: 'deployer', HR5: EXCEPTION, R4: ['emotionRecognition'], R5: ['annexIII5bCredit'] };
  const denied = (state) => state.statusNotes.some((note) => note.includes('is not used for Annex III 5(b)'));
  const other = classify({ ...facts, HR4: ['employment'] });
  assert.ok(other.obligations.includes('fundamentalRightsImpactAssessment'));
  assert.ok(!denied(other));
  const covered = classify({ ...facts, HR4: ['essentialCredit'] });
  assert.ok(!covered.obligations.includes('fundamentalRightsImpactAssessment'));
  assert.ok(!denied(covered));
});
