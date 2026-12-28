#!/usr/bin/env node
/**
 * Answers of the GDPR Check that state a gap have a consequence: risk level, checkpoint and
 * recommendation (German and English). Answers without a gap leave the result unchanged, answers
 * of hidden questions do not count, and the DPIA obligation follows the DPIA verdict.
 *
 * Usage: node tests/test-dsgvo-gap-findings.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SECTIONS } from '../src/data/dsgvo/questions.js';
import { ACTIONS, actionI18nKey } from '../src/data/dsgvo/actions.js';
import { visibleGdprAnswers } from '../src/data/dsgvo/visible-answers.js';
import { resolveGdprObligationApplicability } from '../src/data/dsgvo/obligations.js';
import { deriveGdprFindings, gdprCheckpointLabelKey } from '../src/export/gdpr-findings.js';
import { GDPR_OBLIGATIONS } from '../src/data/dsgvo/obligations.js';
import { GDPR_GAP_DUTIES } from '../src/data/dsgvo/duty-roles.js';
import { gdprRiskNoteKeys } from '../src/export/gdpr-findings.js';
import { generateScoreBreakdown, withCurrentGdprRiskLevel, withPresentGdprRiskLevel } from '../src/services/scoring.js';
import { buildRopaProjection } from '../src/services/gdpr-ropa.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

const QUESTIONS = SECTIONS.flatMap((section) => section.questions);

/** A complete assessment of a controller without any gap. */
const CLEAN = Object.freeze({
  'scope-1': 'yes',
  'scope-2': 'yes',
  'scope-3': 'no',
  'scope-industry': 'none',
  'scope-sector-type': 'non-public',
  'scope-jurisdiction-country': 'de',
  'rolle-1': 'controller',
  'rolle-2': 'yes',
  'rolle-3': 'yes',
  'daten-1': 'no',
  'daten-2': 'no',
  'daten-3': 'no',
  'daten-4': 'no',
  'daten-5': 'yes',
  'rechtsgrund-1': 'legitimate',
  'rechtsgrund-1-training': 'notApplicable',
  'rechtsgrund-1-output': 'notApplicable',
  'rechtsgrund-3': 'yes',
  'rechtsgrund-4': 'yes',
  'rechte-1': 'yes',
  'rechte-1b': 'yes',
  'rechte-2': 'yes',
  'rechte-2b': 'yes',
  'rechte-3': 'yes',
  'rechte-4': 'no',
  'rechte-4c': 'no',
  'tom-1': 'yes',
  'tom-1b': 'yes',
  'tom-2': 'yes',
  'tom-2b': 'yes',
  'tom-3': 'yes',
  'tom-4': 'yes',
  'avv-1': 'yes',
  'avv-1b': 'yes',
  'avv-2': 'no',
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`dsfa-${i + 1}`, 'no'])),
  ...Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`dsfa-muss-${i + 1}`, 'no'])),
  'meldung-1': 'yes',
  'meldung-1b': 'yes',
  'meldung-2': 'yes',
  'meldung-3': 'yes',
  'nachweis-1': 'yes',
  'nachweis-1b': 'yes',
  'nachweis-2': 'yes',
  'nachweis-3': 'yes',
});

const run = (answers) => {
  const breakdown = generateScoreBreakdown(answers);
  const findings = deriveGdprFindings(answers, breakdown, { strict: true });
  return { breakdown, findings, level: breakdown.effectiveRiskLevel, ...findings };
};
const keys = (actions) => actions.map((action) => action.tKey);

test('a complete assessment without a gap stays low, without checkpoint or recommendation', () => {
  const result = run(CLEAN);
  assert.equal(result.breakdown.dpia.status, 'not-required');
  assert.equal(result.level, 'low');
  assert.deepEqual(result.checkpoints, []);
  assert.deepEqual(result.actions, []);
  const progress = result.breakdown.sections;
  assert.ok(
    progress.every((section) => section.answered === section.total),
    'every question is answered',
  );
});

test('no legal basis: high', () => {
  for (const id of ['rechtsgrund-1', 'rechtsgrund-1-training', 'rechtsgrund-1-output'])
    assert.equal(run({ ...CLEAN, [id]: 'none' }).level, 'high', id);
  assert.equal(
    run({ ...CLEAN, 'rechtsgrund-1': 'public', 'rechtsgrund-5': 'no' }).level,
    'high',
    'Art. 6(3)',
  );
  assert.equal(
    run({ ...CLEAN, 'rechtsgrund-1': 'public', 'rechtsgrund-5': 'yes' }).level,
    'low',
    'Art. 6(3) with a basis in law',
  );
});

const GAPS = [
  ['rechtsgrund-3', 'no'],
  ['rechtsgrund-4', 'no'],
  ['rechtsgrund-1-output', 'none'],
  ['rechte-1', 'no'],
  ['rechte-1b', 'no'],
  ['rechte-2', 'no'],
  ['rechte-2b', 'no'],
  ['rechte-3', 'no'],
  ['tom-1', 'no'],
  ['tom-1b', 'no'],
  ['tom-2', 'no'],
  ['tom-2b', 'no'],
  ['tom-3', 'no'],
  ['tom-4', 'no'],
  ['avv-1', 'no'],
  ['avv-1b', 'no'],
  ['meldung-1', 'no'],
  ['meldung-1b', 'no'],
  ['meldung-2', 'no'],
  ['meldung-3', 'no'],
  ['nachweis-1', 'no'],
  ['nachweis-1b', 'no'],
  ['nachweis-2', 'no'],
  ['nachweis-3', 'no'],
];

test('every stated gap raises the level and has a checkpoint and a recommendation', () => {
  for (const [id, value] of GAPS) {
    const result = run({ ...CLEAN, [id]: value });
    assert.ok(['medium', 'high'].includes(result.level), `${id}: level ${result.level}`);
    assert.ok(result.checkpoints.length >= 1, `${id}: checkpoint`);
    assert.ok(result.actions.length >= 1, `${id}: recommendation`);
    for (const flag of result.checkpoints) {
      const key = gdprCheckpointLabelKey(flag);
      assert.ok(de[key] && en[key], `${id}: ${flag} has a label in both languages`);
      assert.notEqual(de[key], en[key], flag);
    }
    for (const action of result.actions)
      for (const suffix of ['t', 'd']) {
        const key = actionI18nKey(action, suffix);
        assert.ok(de[key] && en[key], `${id}: ${key}`);
      }
  }
});

test('gaps in the follow-up questions have a checkpoint as well', () => {
  const cases = [
    { 'rolle-1': 'joint', 'rolle-1b': 'no' },
    { 'rechtsgrund-1': 'consent', 'rechtsgrund-2b': 'no' },
    { 'rechtsgrund-1-training': 'none' },
    {
      'rechtsgrund-1-training': 'contract',
      'rechtsgrund-1-training-secondary': 'yes',
      'rechtsgrund-1-art64': 'open',
    },
    { 'rechtsgrund-1-training': 'legitimate', 'rechtsgrund-1-li-check': ['necessity'] },
  ];
  for (const extra of cases) {
    const result = run({ ...CLEAN, ...extra });
    assert.notEqual(result.level, 'low', JSON.stringify(extra));
    assert.ok(result.checkpoints.length, JSON.stringify(extra));
    assert.ok(result.actions.length, JSON.stringify(extra));
  }
});

test('answers without a gap do not raise the level', () => {
  // "Not applicable" and the positive answer of every gap question.
  for (const [id] of GAPS.filter(([key]) => key !== 'rechtsgrund-1-output')) {
    const result = run({ ...CLEAN, [id]: 'na' });
    assert.equal(result.level, 'low', `${id}: not applicable`);
  }
  const complete = {
    ...CLEAN,
    'rechtsgrund-1-training': 'legitimate',
    'rechtsgrund-1-training-secondary': 'yes',
    'rechtsgrund-1-art64': 'documented',
    'rechtsgrund-1-li-check': QUESTIONS.find(
      (question) => question.id === 'rechtsgrund-1-li-check',
    ).options.map((option) => option.v),
    'rechtsgrund-1-output': 'contract',
  };
  assert.equal(run(complete).level, 'low');
  assert.equal(run({}).level, 'not-evaluated');
  // No personal data: the verdict is "not applicable", whatever else is answered.
  const outside = run({ ...CLEAN, 'scope-1': 'no', 'rechtsgrund-1': 'none', 'tom-2': 'no' });
  assert.equal(outside.level, 'not-evaluated');
  assert.deepEqual(outside.checkpoints, []);
});

test('the right to object counts only for a legal basis that carries it (Art. 21(1))', () => {
  const contract = { ...CLEAN, 'rechtsgrund-1': 'contract', 'rechte-3': 'no' };
  assert.equal(run(contract).level, 'low');
  assert.deepEqual(run(contract).checkpoints, []);
  for (const extra of [
    { 'rechtsgrund-1': 'legitimate' },
    { 'rechtsgrund-1': 'public', 'rechtsgrund-5': 'yes' },
    { 'rechtsgrund-1-output': 'legitimate' },
  ])
    assert.equal(run({ ...contract, ...extra }).level, 'medium', JSON.stringify(extra));
});

test('answers of hidden questions stay stored but do not count', () => {
  const stale = {
    ...CLEAN,
    'daten-2b': 'no',
    'daten-2c': 'unclear',
    'daten-1a': 'unclear',
    'rechtsgrund-2': 'art9-2-a',
    'rechtsgrund-2c': 'no',
    'rechtsgrund-2b': 'no',
    'avv-3': 'art49',
    'avv-3b': 'no',
    'dsfa-3b': 'yes',
    'rechtsgrund-1-li-check': ['necessity'],
  };
  const before = structuredClone(stale);
  const result = run(stale);
  assert.equal(result.level, 'low');
  assert.deepEqual(result.checkpoints, []);
  assert.deepEqual(result.actions, []);
  assert.deepEqual(stale, before, 'the stored answers are not touched');
  assert.deepEqual(result.breakdown.impactFlags, []);
});

test('a chain of hidden questions is followed, an independent question keeps its answer', () => {
  // The exception (rechtsgrund-2) is hidden, so its own follow-up is hidden too.
  const visible = visibleGdprAnswers({
    'daten-1': 'no',
    'rechtsgrund-2': 'art9-2-b',
    'rechtsgrund-2c': 'no',
  });
  assert.deepEqual(visible, { 'daten-1': 'no' });
  // rechte-4c is hidden and therefore cannot hide dsfa-1b.
  assert.deepEqual(
    visibleGdprAnswers({
      'rechte-4': 'na',
      'rechte-4c': 'yes',
      'dsfa-1': 'yes',
      'dsfa-1b': 'yes',
      unknown: 'x',
    }),
    { 'rechte-4': 'na', 'dsfa-1': 'yes', 'dsfa-1b': 'yes', unknown: 'x' },
  );
});

test('the record of processing does not list a processor contract of a hidden question', () => {
  const recipients = (answers) =>
    JSON.stringify(
      buildRopaProjection(answers).fields.filter((field) => /recipient/.test(field.id)),
    );
  assert.equal(
    recipients({ ...CLEAN, 'rolle-2': 'no' }),
    recipients({ ...CLEAN, 'rolle-2': 'no', 'avv-1': undefined }),
  );
});

test('the DPIA obligation follows the DPIA verdict', () => {
  const applicability = (answers) => resolveGdprObligationApplicability('dpia', answers);
  const health = { 'daten-1': 'yes', 'daten-1a': 'healthData', 'daten-4': 'yes' };
  const required = { ...CLEAN, ...health, 'rechtsgrund-2': 'art9-2-h', 'rechtsgrund-2c': 'yes' };
  assert.equal(generateScoreBreakdown(required).dpia.status, 'required');
  assert.equal(applicability(required), 'applicable');
  assert.equal(applicability({ ...CLEAN, 'dsfa-1': 'yes', 'dsfa-1b': 'no', 'dsfa-7': 'yes' }), 'applicable');
  // The residual-risk question does not apply here and its open state changes nothing.
  assert.equal(applicability(CLEAN), 'not-applicable');
  assert.equal(applicability({ ...CLEAN, 'scope-1': 'no' }), 'not-applicable');
  assert.equal(applicability({ ...CLEAN, 'dsfa-muss-4': 'unclear' }), 'review-required');
  assert.equal(applicability({}), 'review-required');
  // Recommended without a listed case: the obligation is to be examined, not claimed.
  const recommended = { ...CLEAN, 'daten-1': 'yes' };
  assert.equal(generateScoreBreakdown(recommended).dpia.status, 'recommended');
  assert.equal(applicability(recommended), 'review-required');
});

test('a processor supports the controller instead of carrying out the DPIA', () => {
  const conduct = ['act13t', 'act43t', 'act34t', 'act35t', 'act31t'];
  const support = 'act45t';
  const base = {
    ...CLEAN,
    'daten-1': 'yes',
    'daten-1a': 'healthData',
    'daten-4': 'yes',
    'rechtsgrund-2': 'art9-2-h',
    'rechtsgrund-2c': 'yes',
    'dsfa-10': 'yes',
    'dsfa-11': 'no',
    'dsfa-content-a': 'no',
  };
  const processor = keys(run({ ...base, 'rolle-1': 'processor', 'rolle-1c': 'yes' }).actions);
  assert.ok(processor.includes(support));
  for (const key of conduct) assert.ok(!processor.includes(key), key);
  for (const role of ['controller', 'joint', 'unclear']) {
    const other = keys(run({ ...base, 'rolle-1': role }).actions);
    assert.ok(!other.includes(support), role);
    for (const key of ['act13t', 'act34t', 'act35t', 'act31t']) assert.ok(other.includes(key), key);
  }
  const presumed = { ...CLEAN, 'dsfa-6': 'yes', 'dsfa-7': 'yes' };
  assert.ok(keys(run(presumed).actions).includes('act43t'));
  const presumedProcessor = keys(
    run({ ...presumed, 'rolle-1': 'processor', 'rolle-1c': 'yes' }).actions,
  );
  assert.ok(presumedProcessor.includes(support) && !presumedProcessor.includes('act43t'));
  // Without an indicated DPIA there is nothing to support.
  assert.deepEqual(run({ ...CLEAN, 'rolle-1': 'processor', 'rolle-1c': 'yes' }).actions, []);
  const action = ACTIONS.find((entry) => entry.tKey === support);
  assert.match(action.r, /Art\. 28 Abs\. 3 lit\. f/);
});

test('an open DPIA review shows no low level; an established higher level stays', () => {
  const open = [
    { 'dsfa-muss-4': 'unclear' },
    { 'dsfa-muss-4': undefined },
    { 'dsfa-1': 'yes' },
    { 'dsfa-1': 'yes', 'dsfa-1b': 'na' },
    { 'scope-sector-type': 'public' },
    { 'scope-jurisdiction-country': 'other' },
  ];
  for (const extra of open) {
    const answers = { ...CLEAN, 'rechtsgrund-1': 'contract', ...extra };
    const low = run(answers);
    assert.equal(low.breakdown.dpia.status, 'review-required', JSON.stringify(extra));
    assert.equal(low.level, 'not-evaluated', JSON.stringify(extra));
    assert.equal(low.breakdown.riskTrafficLight, 'grey');
    assert.equal(run({ ...answers, 'tom-3': 'no' }).level, 'medium', JSON.stringify(extra));
    assert.equal(run({ ...answers, 'rechtsgrund-1': 'none' }).level, 'high', JSON.stringify(extra));
  }
  assert.equal(run({ ...CLEAN, 'dsfa-1': 'yes', 'dsfa-1b': 'no', 'dsfa-10': 'no' }).level, 'low');
});

test('a stored low level of an earlier version is not carried into a file', () => {
  const answers = { ...CLEAN, 'dsfa-1': 'yes' };
  const stored = { sectionAnswers: { all: answers }, riskLevel: 'low' };
  assert.equal(withCurrentGdprRiskLevel(stored).riskLevel, 'not-evaluated');
  assert.equal(stored.riskLevel, 'low', 'the passed state is not changed');
  assert.equal(
    withCurrentGdprRiskLevel({ ...stored, sectionAnswers: { all: CLEAN } }).riskLevel,
    'low',
  );
  // The level frozen at a completion travels: with it, the reader sees that the rules changed.
  const completed = { ...stored, finalizedAt: '2026-12-20T10:00:00.000Z' };
  assert.equal(withCurrentGdprRiskLevel(completed), completed);
  // A file for other tools never states the outdated level.
  assert.equal(withPresentGdprRiskLevel(completed).riskLevel, 'not-evaluated');
  assert.equal(completed.riskLevel, 'low', 'the passed state is not changed');
  // Nothing stored: nothing added.
  assert.deepEqual(withCurrentGdprRiskLevel({ sectionAnswers: {} }), { sectionAnswers: {} });
  assert.equal(withCurrentGdprRiskLevel(undefined), undefined);
});

test('a missing balancing of interests leaves the legal basis unproven: high', () => {
  assert.equal(run({ ...CLEAN, 'rechtsgrund-4': 'no' }).level, 'high');
  const training = (checked) =>
    run({
      ...CLEAN,
      'rechtsgrund-1-training': 'legitimate',
      'rechtsgrund-1-training-secondary': 'no',
      ...(checked ? { 'rechtsgrund-1-li-check': checked } : {}),
    });
  const core = ['namedInterest', 'necessity', 'balancingReasonableExpectations'];
  const other = ['transparencyObjection', 'modelAnonymityAssessment', 'unlawfulTrainingImpact'];
  for (const missing of core) {
    const result = training([...core, ...other].filter((item) => item !== missing));
    assert.equal(result.level, 'high', missing);
    assert.equal(result.actions.length, 1);
    assert.equal(result.checkpoints.length, 1);
  }
  for (const missing of other)
    assert.equal(training([...core, ...other].filter((item) => item !== missing)).level, 'medium');
  assert.equal(training(null).level, 'medium', 'not answered yet');
  assert.equal(training([...core, ...other]).level, 'low');
  assert.equal(
    run({
      ...CLEAN,
      'rechtsgrund-1-training': 'contract',
      'rechtsgrund-1-training-secondary': 'yes',
      'rechtsgrund-1-art64': 'open',
    }).level,
    'medium',
  );
});

const PROCESSOR = { ...CLEAN, 'rolle-1': 'processor', 'rolle-1c': 'yes' };
const CONTROLLER_ONLY = [
  ['rechtsgrund-1', 'none'],
  ['rechtsgrund-1-training', 'none'],
  ['rechtsgrund-1-output', 'none'],
  ['rechtsgrund-3', 'no'],
  ['rechtsgrund-4', 'no'],
  ['rechte-1', 'no'],
  ['rechte-1b', 'no'],
  ['rechte-2', 'no'],
  ['rechte-2b', 'no'],
  ['rechte-3', 'no'],
  ['tom-1', 'no'],
  ['tom-1b', 'no'],
  ['tom-3', 'no'],
  ['meldung-1', 'no'],
  ['meldung-2', 'no'],
  ['meldung-3', 'no'],
  ['nachweis-1b', 'no'],
  ['nachweis-2', 'no'],
  ['nachweis-3', 'no'],
];

test('processor: duties of the controller count neither for level, checkpoint nor action', () => {
  for (const [id, value] of CONTROLLER_ONLY) {
    const answers = { ...PROCESSOR, [id]: value };
    const result = run(answers);
    assert.equal(result.level, 'low', id);
    assert.deepEqual(result.checkpoints, [], id);
    assert.deepEqual(keys(result.actions), [], id);
    assert.deepEqual(result.breakdown.impactFlags, [], id);
    // Controller, joint controllers and an open role keep the consequence.
    for (const role of ['controller', 'joint', 'unclear', undefined]) {
      const other = run({ ...CLEAN, 'rolle-1': role, 'rolle-1b': 'yes', [id]: value });
      assert.notEqual(other.level, 'low', `${id}: ${role}`);
      assert.ok(other.checkpoints.length && other.actions.length, `${id}: ${role}`);
    }
  }
});

test('processor: own duties and risks of the data count', () => {
  const own = [
    { 'rolle-1c': 'no' },
    { 'tom-2': 'no' },
    { 'tom-2b': 'no' },
    { 'tom-4': 'no' },
    { 'avv-1': 'no' },
    { 'avv-1b': 'no' },
    { 'nachweis-1': 'no' },
    { 'meldung-1b': 'no' },
    { 'avv-2': 'yes', 'avv-3': 'none' },
    { 'daten-1': 'yes', 'daten-1a': 'healthData' },
    { 'daten-2': 'yes' },
    { 'daten-4': 'yes', 'dsfa-5': 'yes' },
  ];
  for (const extra of own) {
    const result = run({ ...PROCESSOR, ...extra });
    assert.ok(['medium', 'high'].includes(result.level), JSON.stringify(extra));
    assert.ok(result.checkpoints.length, JSON.stringify(extra));
  }
  // A stated high residual risk is a fact about the processing, not a duty.
  const residual = run({ ...PROCESSOR, 'daten-3': 'yes', 'daten-1': 'no', 'dsfa-10': 'yes' });
  assert.equal(residual.level, 'high');
  assert.ok(!residual.checkpoints.includes('art36-prior-consultation-required'));
  // Health data stay high, the exception under Art. 9(2) is not the processor's to state.
  const health = run({ ...PROCESSOR, 'daten-1': 'yes', 'rechtsgrund-2': 'none' });
  assert.equal(health.level, 'high');
  assert.ok(!keys(health.actions).some((key) => ['act2t', 'act20t'].includes(key)));
  // The must-list decision is the controller's.
  const open = { 'dsfa-muss-4': 'unclear' };
  assert.ok(keys(run({ ...CLEAN, ...open }).actions).includes('act44t'));
  assert.ok(!keys(run({ ...PROCESSOR, ...open }).actions).includes('act44t'));
});

test('the assignment of gaps to roles is the one of the obligations status', () => {
  const blocks = new Map(GDPR_OBLIGATIONS.map((block) => [block.id, block]));
  for (const [flag, duties] of Object.entries(GDPR_GAP_DUTIES)) {
    assert.ok(duties.length, flag);
    for (const duty of duties) assert.ok(blocks.has(duty), `${flag}: ${duty}`);
  }
  // Every gap a question can raise is assigned; facts about the data are not.
  const raised = new Set(QUESTIONS.flatMap((q) => Object.values(q.impact || {}).flat()));
  for (const flag of raised)
    if (/gap$|missing$|no-basis$|no-exception$|invalid$|unvalidated$/i.test(flag))
      assert.ok(GDPR_GAP_DUTIES[flag], `${flag} is assigned to an obligation`);
});

test('processor: the legal basis can be left to the controller', () => {
  const options = QUESTIONS.find((question) => question.id === 'rechtsgrund-1').options;
  const option = options.find((entry) => entry.v === 'controllerDecides');
  assert.ok(de[option.labelKey] && en[option.labelKey]);
  const answers = { ...PROCESSOR, 'rechtsgrund-1': 'controllerDecides' };
  assert.equal(run(answers).level, 'low');
  assert.equal(visibleGdprAnswers(answers)['rechtsgrund-1'], 'controllerDecides');
  // After a change of the role the question is open again; the stored answer is not touched.
  for (const role of ['controller', 'joint', 'unclear']) {
    const changed = { ...answers, 'rolle-1': role, 'rolle-1b': 'yes' };
    assert.equal(visibleGdprAnswers(changed)['rechtsgrund-1'], undefined, role);
    const section = run(changed).breakdown.sections.find((entry) => entry.sectionId === 'rechtsgrund');
    assert.ok(section.answered < section.total, role);
    assert.equal(changed['rechtsgrund-1'], 'controllerDecides');
  }
});

test('the reason for "not evaluated" is stated for every open case', () => {
  const base = { ...CLEAN, 'rechtsgrund-1': 'contract' };
  const notes = (extra) => {
    const answers = { ...base, ...extra };
    return gdprRiskNoteKeys(generateScoreBreakdown(answers), answers);
  };
  assert.deepEqual(notes({}), []);
  assert.deepEqual(notes({ 'scope-sector-type': 'public' }), ['gdpr.riskNote.authorityList']);
  assert.deepEqual(notes({ 'scope-jurisdiction-country': 'other' }), ['gdpr.riskNote.authorityList']);
  assert.deepEqual(notes({ 'scope-sector-type': 'unclear' }), ['gdpr.riskNote.authorityOpen']);
  assert.deepEqual(notes({ 'scope-jurisdiction-country': undefined }), [
    'gdpr.riskNote.authorityOpen',
  ]);
  assert.deepEqual(notes({ 'scope-jurisdiction-country': 'unclear' }), [
    'gdpr.riskNote.authorityOpen',
  ]);
  assert.deepEqual(notes({ 'dsfa-muss-4': 'unclear' }), ['gdpr.riskNote.mustListOpen']);
  assert.deepEqual(notes({ 'dsfa-1': 'yes' }), ['gdpr.riskNote.evaluationOpen']);
  assert.deepEqual(notes({ 'scope-1': 'no' }), ['gdpr.riskNote.notApplicable']);
  // An established level needs no reason; the role note stands on its own.
  assert.deepEqual(notes({ 'scope-sector-type': 'public', 'tom-2': 'no' }), []);
  assert.deepEqual(notes({ 'rolle-1': 'processor', 'rolle-1c': 'yes' }), ['gdpr.riskNote.processor']);
  assert.deepEqual(gdprRiskNoteKeys(generateScoreBreakdown({}), {}), []);
  for (const key of ['authorityList', 'authorityOpen', 'mustListOpen', 'evaluationOpen', 'notApplicable', 'processor'])
    assert.ok(de[`gdpr.riskNote.${key}`] && en[`gdpr.riskNote.${key}`], key);
});

test('no machine-readable level says "low" while the risk is not evaluated', () => {
  for (const extra of [{ 'dsfa-muss-4': 'unclear' }, { 'scope-1': 'no' }]) {
    const { breakdown } = run({ ...CLEAN, 'rechtsgrund-1': 'contract', ...extra });
    assert.equal(breakdown.effectiveRiskLevel, 'not-evaluated');
    assert.equal(breakdown.processingRiskLevel, 'not-evaluated');
  }
});

test('contents and review of a DPIA are asked for only while a DPIA is indicated', () => {
  const gaps = Object.fromEntries(
    ['a', 'b', 'c', 'd'].map((id) => [`dsfa-content-${id}`, 'no']).concat([['dsfa-11', 'no']]),
  );
  const wanted = ['act34t', 'act35t'];
  // One criterion without weight for a recommendation: the questions are shown, no DPIA is needed.
  const none = run({ ...CLEAN, 'dsfa-6': 'yes', 'dsfa-10': 'no', ...gaps });
  assert.equal(none.breakdown.dpia.status, 'not-required');
  assert.equal(none.level, 'low');
  assert.deepEqual(none.checkpoints, []);
  assert.deepEqual(keys(none.actions), []);
  const open = run({ ...CLEAN, 'dsfa-6': 'yes', 'dsfa-muss-4': 'unclear', ...gaps });
  assert.equal(open.breakdown.dpia.status, 'review-required');
  assert.ok(!keys(open.actions).some((key) => wanted.includes(key)));
  for (const [status, extra] of [
    ['required', { 'dsfa-muss-4': 'yes' }],
    ['presumed-required', { 'dsfa-6': 'yes', 'dsfa-7': 'yes' }],
    ['recommended', { 'dsfa-2': 'yes' }],
  ]) {
    const result = run({ ...CLEAN, ...extra, ...gaps });
    assert.equal(result.breakdown.dpia.status, status);
    for (const key of wanted) assert.ok(keys(result.actions).includes(key), `${status}: ${key}`);
  }
});
