#!/usr/bin/env node
/**
 * GDPR not applicable: one answer on the scope decides. No further question counts as open, no
 * duty and no recommendation remains beside the check of that result, and the completed assessment
 * is a regular completion. The stored answers are kept.
 *
 * Usage: node tests/test-dsgvo-out-of-scope.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { gdprAnswersFingerprint } from '../src/core/gdpr-completion.js';
import { listGdprRequirements, obligationsForRole } from '../src/data/dsgvo/obligations.js';
import { deriveGdprFindings } from '../src/export/gdpr-findings.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { getOverallCompleteness } from '../src/services/gdpr-calc.js';
import { SECTIONS } from '../src/data/dsgvo/questions.js';
import {
  docFinalState,
  finalizeAction,
  flatAnswers,
  model,
  overallProgress,
} from '../src/ui-v2/modules/dsgvo/engine.js';
import { gdprPercentOf, moduleStatesOf } from '../src/ui-v2/views/portfolio-status.js';
import { COMPLETE } from './helpers/gdpr-answers.mjs';
import { assertReport, gdprReportText } from './helpers/gdpr-report-text.mjs';

const OUTSIDE = [
  { 'scope-1': 'no' },
  { 'scope-1': 'yes', 'scope-2': 'no' },
  { 'scope-1': 'yes', 'scope-2': 'yes', 'scope-3': 'yes' },
];
/** Everything answered with gaps before the scope was denied. */
const GAPS = { ...COMPLETE, 'rolle-2': 'yes', 'avv-1': 'no', 'tom-2': 'no', 'rechte-1': 'no', 'rolle-3': 'no' };
const doc = (answers, slice = {}) => ({
  gdpr: { sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers), answers, ...slice },
});

test('no question is open once the scope is denied, with and without further answers', () => {
  for (const scope of OUTSIDE)
    for (const answers of [scope, { ...GAPS, ...scope }]) {
      const label = JSON.stringify(scope);
      const progress = overallProgress({}, answers);
      assert.equal(progress.percent, 100, label);
      assert.equal(progress.answered, Object.keys(scope).length, label);
      const { sections } = generateScoreBreakdown(answers);
      assert.equal(sections.reduce((sum, s) => sum + s.total - s.answered, 0), 0, label);
      const questions = SECTIONS.flatMap((section) => section.questions);
      assert.equal(getOverallCompleteness(answers, questions).percentage, 100, label);
      assert.equal(gdprPercentOf(doc(answers)), 100, label);
      assert.equal(finalizeAction(model(doc(answers))).primary, true, `${label}: regular completion`);
    }
});

test('no duty and no recommendation beside the check of the result', () => {
  for (const scope of OUTSIDE)
    for (const role of ['controller', 'joint', 'processor']) {
      const answers = { ...GAPS, ...scope, 'rolle-1': role };
      const breakdown = generateScoreBreakdown(answers);
      const findings = deriveGdprFindings(answers, breakdown, { strict: true });
      assert.equal(breakdown.dpia.status, 'not-applicable');
      assert.equal(breakdown.effectiveRiskLevel, 'not-evaluated');
      assert.deepEqual(findings.actions.map((action) => action.tKey), ['act1t']);
      assert.deepEqual(findings.checkpoints, []);
      assert.deepEqual(obligationsForRole(role, answers, { includeNotApplicable: false }), []);
      assert.deepEqual(listGdprRequirements(role, answers, { includeNotApplicable: false }), []);
    }
});

test('the answers come back with the scope', () => {
  const answers = { ...GAPS, 'scope-1': 'no' };
  const stored = structuredClone(answers);
  const view = model(doc(answers));
  assert.deepEqual(answers, stored);
  assert.deepEqual(flatAnswers(doc(answers).gdpr), stored);
  assert.equal(view.oblSummary.applicable, 0);
  const inside = model(doc({ ...answers, 'scope-1': 'yes' }));
  assert.equal(inside.overall.percent, model(doc(GAPS)).overall.percent);
  assert.deepEqual(inside.ev.checkpoints, model(doc(GAPS)).ev.checkpoints);
});

test('a completion of an earlier version stays unchanged although the percentage differs', () => {
  const answers = { 'scope-1': 'no' };
  const stored = {
    finalizedAt: '2026-12-24T10:00:00.000Z',
    totalScore: 2,
    finalizedFingerprint: gdprAnswersFingerprint(answers),
  };
  assert.equal(docFinalState(doc(answers, stored)), 'done');
  assert.equal(moduleStatesOf(doc(answers, stored), { dsgvo: true }).dsgvo, 'complete');
  // A changed answer still counts, and without a fingerprint the percentage decides as before.
  assert.equal(docFinalState(doc({ 'scope-1': 'yes' }, stored)), 'changed');
  const { finalizedFingerprint: _, ...without } = stored;
  assert.equal(docFinalState(doc(answers, without)), 'changed');
});

test('the report shows its own state instead of empty counters', async () => {
  const answers = { ...GAPS, 'scope-1': 'no' };
  assertReport(await gdprReportText(answers, 'de'), {
    has: [
      /DSGVO nicht anwendbar/,
      /Keine DSFA-Prüfung nach Art\. 35/,
      /Pflichtenstand nach Rolle Nicht anwendbar: Nach den Antworten zum Anwendungsbereich/,
      /1 von 1 anwendbaren Fragen/,
    ],
    not: [
      /Auftragsverarbeitungsvertrag abschließen/,
      /0 von \d+ Pflichten/,
      /0 von 0/,
      /Muss-Liste:/,
      /Kein Kriterium nach WP 248/,
      /ist im Assessment nicht bestimmt/,
    ],
  });
  assertReport(await gdprReportText(answers, 'en'), {
    has: [/GDPR not applicable/, /No DPIA review under Art\. 35/, /Not applicable: according to the answers/],
    not: [/0 of \d+ obligations/],
  });
});
