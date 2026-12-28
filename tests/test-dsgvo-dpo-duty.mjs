#!/usr/bin/env node
/**
 * Duty to appoint a data protection officer: Art. 37(1) GDPR and, for private bodies in Germany,
 * Section 38(1), second sentence, BDSG (processing subject to a DPIA, whatever the number of
 * employees). The national rule is switched by its entry in the norm calendar.
 *
 * Usage: node tests/test-dsgvo-dpo-duty.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { nationalDpoDuty } from '../src/data/dsgvo/national-dpo-duty.js';
import { GDPR_NORM_CALENDAR, isGdprNormStatus } from '../src/data/dsgvo/norm-calendar.js';
import { deriveGdprFindings } from '../src/export/gdpr-findings.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { COMPLETE, DPIA_IN_PLACE, HEALTH } from './helpers/gdpr-answers.mjs';
import { assertReport, gdprReportText } from './helpers/gdpr-report-text.mjs';

const CHECKPOINT = 'dpo-appointment-duty-review';
/** The recommendations on the data protection officer. */
const DPO_ACTIONS = ['act5t', 'act33t', 'act55t', 'act56t'];
const run = (extra) => {
  const answers = { ...COMPLETE, 'rolle-3': 'no', ...extra };
  const breakdown = generateScoreBreakdown(answers);
  const findings = deriveGdprFindings(answers, breakdown, { strict: true });
  return {
    status: breakdown.dpia.status,
    checkpoint: findings.checkpoints.includes(CHECKPOINT),
    actions: findings.actions.map((a) => a.tKey).filter((key) => DPO_ACTIONS.includes(key)),
  };
};

test('Germany: a required DPIA brings the duty, for controllers and processors', () => {
  const cases = [
    { 'dsfa-muss-11': 'yes' },
    { 'dsfa-1': 'yes', 'dsfa-1b': 'yes' },
    { 'daten-3': 'yes', 'dsfa-10': 'yes' },
  ];
  for (const extra of cases)
    for (const role of [{}, { 'rolle-1': 'joint', 'rolle-1b': 'yes' }, { 'rolle-1': 'processor', 'rolle-1c': 'yes' }])
      assert.deepEqual(
        run({ ...DPIA_IN_PLACE, ...extra, ...role }),
        { status: 'required', checkpoint: true, actions: ['act55t'] },
        JSON.stringify([extra, role]),
      );
});

test('Germany: a DPIA that is only presumed leaves the duty to be reviewed', () => {
  assert.deepEqual(run({ ...DPIA_IN_PLACE, 'dsfa-6': 'yes', 'dsfa-7': 'yes' }), {
    status: 'presumed-required',
    checkpoint: true,
    actions: ['act56t'],
  });
});

test('no DPIA, another country or an appointed officer: no national duty', () => {
  const none = { checkpoint: false, actions: ['act5t'] };
  assert.deepEqual(run({}), { status: 'not-required', ...none });
  assert.deepEqual(run({ ...DPIA_IN_PLACE, 'dsfa-2': 'yes' }), { status: 'recommended', ...none });
  const abroad = { ...DPIA_IN_PLACE, 'scope-jurisdiction-country': 'other', 'dsfa-1': 'yes', 'dsfa-1b': 'yes' };
  assert.deepEqual(run(abroad), { status: 'required', ...none });
  assert.deepEqual(run({ ...DPIA_IN_PLACE, 'dsfa-muss-11': 'yes', 'rolle-3': 'yes' }), {
    status: 'required',
    checkpoint: false,
    actions: [],
  });
});

test('Art. 37(1) applies everywhere and reads the scale from both questions', () => {
  const abroad = { ...DPIA_IN_PLACE, 'scope-jurisdiction-country': 'other' };
  const cases = [
    { 'scope-sector-type': 'public' },
    { ...HEALTH, 'daten-4': 'yes' },
    { ...HEALTH, 'dsfa-5': 'yes' },
    { 'daten-2': 'yes', 'daten-2b': 'yes', 'daten-2c': 'union-ms-law', 'dsfa-5': 'yes' },
    { 'dsfa-3': 'yes', 'dsfa-3b': 'no', 'daten-4': 'yes' },
    { 'dsfa-3': 'yes', 'dsfa-3b': 'yes' },
  ];
  for (const extra of cases) {
    const { checkpoint, actions } = run({ ...abroad, ...extra });
    assert.deepEqual({ checkpoint, actions }, { checkpoint: true, actions: ['act33t'] }, JSON.stringify(extra));
  }
  for (const extra of [HEALTH, { 'dsfa-3': 'yes', 'dsfa-3b': 'no' }, { 'daten-4': 'yes' }])
    assert.equal(run({ ...abroad, ...extra }).checkpoint, false, JSON.stringify(extra));
  // A public body falls under Art. 37(1)(a), not under the rule for private bodies.
  assert.deepEqual(
    run({ ...DPIA_IN_PLACE, 'scope-sector-type': 'public', 'dsfa-1': 'yes', 'dsfa-1b': 'yes' }).actions,
    ['act33t'],
  );
});

test('the status of the norm calendar switches the national rule', () => {
  const answers = { 'scope-jurisdiction-country': 'de' };
  assert.equal(GDPR_NORM_CALENDAR.bdsgDpo38.sourceRef, 'bdsg-2018');
  assert.ok(isGdprNormStatus('repealed'));
  assert.equal(nationalDpoDuty(answers, 'required'), true);
  const entry = GDPR_NORM_CALENDAR.bdsgDpo38;
  const { status } = entry;
  try {
    entry.status = 'repealed';
    assert.equal(nationalDpoDuty(answers, 'required'), false);
    const result = run({ ...DPIA_IN_PLACE, 'dsfa-muss-11': 'yes' });
    assert.deepEqual(result, { status: 'required', checkpoint: false, actions: ['act5t'] });
  } finally {
    entry.status = status;
  }
});

test('the report names the provision and no longer calls the appointment merely recommended', async () => {
  const answers = { ...COMPLETE, ...DPIA_IN_PLACE, 'rolle-3': 'no', 'dsfa-muss-11': 'yes' };
  assertReport(await gdprReportText(answers, 'de'), {
    has: [/Hoch Datenschutzbeauftragten benennen .*?§ 38 Abs\. 1 BDSG/, /DSB-Pflicht prüfen/],
    not: [/stets empfohlen/],
  });
  assertReport(await gdprReportText(answers, 'en'), {
    has: [/High Appoint a data protection officer .*?Section 38\(1\) BDSG/],
    not: [/BDSG[^.]*Abs\./],
  });
});
