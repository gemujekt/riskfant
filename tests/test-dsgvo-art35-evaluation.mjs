#!/usr/bin/env node
/**
 * Art. 35(3)(a) GDPR: a systematic and extensive evaluation on which decisions with legal or
 * similarly significant effects are based requires a DPIA, also when a person takes the decision.
 * Unlike Art. 22 the provision does not ask for a decision based solely on automated processing.
 *
 * Usage: node tests/test-dsgvo-art35-evaluation.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SECTIONS } from '../src/data/dsgvo/questions.js';
import { localizedDpiaExplanationFor } from '../src/export/pdf/report-shared.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { registerTranslations } from '../src/core/i18n.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { dsfaBannerModel } from '../src/steps/dsfa-presentation.js';

registerTranslations('de', de);
registerTranslations('en', en);

const base = {
  'scope-1': 'yes',
  'scope-2': 'yes',
  'scope-3': 'no',
  'scope-sector-type': 'non-public',
  'scope-jurisdiction-country': 'de',
  'scope-industry': 'none',
  ...Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`daten-${i + 1}`, 'no'])),
  'rechte-4': 'no',
  'rechte-4c': 'no',
  // Asked as soon as one criterion is met.
  'dsfa-10': 'no',
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`dsfa-${i + 1}`, 'no'])),
  ...Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`dsfa-muss-${i + 1}`, 'no'])),
};
const dpia = (answers) => generateScoreBreakdown({ ...base, ...answers }).dpia;

test('evaluation as the basis for a decision taken by a person: DPIA required', () => {
  const result = dpia({ 'dsfa-1': 'yes', 'dsfa-1b': 'yes' });
  assert.equal(result.status, 'required');
  assert.equal(result.trigger, 'art35-3-a');
});

test('evaluation without such decisions: no listed case', () => {
  const result = dpia({ 'dsfa-1': 'yes', 'dsfa-1b': 'no' });
  assert.equal(result.status, 'not-required');
  assert.equal(result.trigger, null);
});

test('open or "not applicable" follow-up: review open instead of a negative result', () => {
  // The first case is every assessment stored before the question existed.
  for (const answers of [{}, { 'dsfa-1b': '' }, { 'dsfa-1b': 'na' }]) {
    const result = dpia({ 'dsfa-1': 'yes', ...answers });
    assert.equal(result.status, 'review-required', JSON.stringify(answers));
    assert.equal(result.reason, 'art35-3-evaluation-open');
    const banner = dsfaBannerModel({ dpia: result }, (key) => key);
    assert.equal(banner.status, 'review-required');
    assert.equal(banner.label, 'gdpr.dsfaEvaluationReviewBadge');
    for (const lang of ['de', 'en']) {
      const text = localizedDpiaExplanationFor(result, lang);
      assert.match(text, lang === 'de' ? /Art\. 35 Abs\. 3 lit\. a/ : /Art\. 35\(3\)\(a\)/);
    }
  }
});

test('an open must-list stays visible next to the open follow-up', () => {
  const result = dpia({ 'dsfa-1': 'yes', 'dsfa-muss-11': 'unclear' });
  assert.equal(result.reason, 'art35-3-evaluation-open');
  assert.equal(result.mussListeReview.complete, false);
  assert.match(localizedDpiaExplanationFor(result, 'de'), /Muss-Liste/);
});

test('a stronger result is not replaced by the open follow-up', () => {
  assert.equal(dpia({ 'dsfa-1': 'yes', 'dsfa-7': 'yes' }).status, 'presumed-required');
  assert.equal(dpia({ 'dsfa-1': 'yes', 'dsfa-muss-11': 'yes' }).status, 'required');
});

test('the follow-up stands directly after its question, the other ids are unchanged', () => {
  const ids = SECTIONS.find((section) => section.key === 'dsfa').questions.map((q) => q.id);
  assert.deepEqual(ids.slice(0, 4), ['dsfa-1', 'dsfa-1b', 'dsfa-2', 'dsfa-3']);
  assert.equal(new Set(ids).size, ids.length);
});

test('evaluation with an automated decision stays a listed case', () => {
  assert.equal(dpia({ 'dsfa-1': 'yes', 'dsfa-2': 'yes' }).trigger, 'art35-3-a');
  assert.equal(dpia({ 'dsfa-1': 'yes', 'rechte-4c': 'yes' }).trigger, 'art35-3-a');
});

test('a stored answer counts only while its question is asked', () => {
  assert.equal(dpia({ 'dsfa-1': 'no', 'dsfa-1b': 'yes' }).status, 'not-required');
});
