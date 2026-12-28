#!/usr/bin/env node
/**
 * Status statements of the GDPR report: the derivation says how far the must-list is reviewed and
 * who has to review it, the must-list questions are asked only where the list applies, and every
 * obligation carries the label of its own state.
 *
 * Usage: node tests/test-dsgvo-report-status.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { setGdprControl } from '../src/core/dsgvo-compliance-state.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { COMPLETE, without } from './helpers/gdpr-answers.mjs';
import { assertReport, gdprReportText } from './helpers/gdpr-report-text.mjs';

const NO_HIT = { de: /kein Tatbestand trifft zu/, en: /no item applies/ };

test('must-list: "no item applies" only after a complete review', async () => {
  assertReport(await gdprReportText(COMPLETE, 'de'), { has: [NO_HIT.de] });
  const other = { ...COMPLETE, 'scope-jurisdiction-country': 'other', 'dsfa-muss-11': 'yes' };
  const cases = [
    [without(COMPLETE, /^dsfa-muss-/), /0 von 17 Tatbeständen sind geprüft/, /0 of 17 items are checked/],
    [without(COMPLETE, /^dsfa-muss-(3|4)$/), /15 von 17 Tatbeständen/, /15 of 17 items/],
    [other, /zuständigen Aufsichtsbehörde .*? außerhalb der Anwendung/, /competent supervisory authority/],
    [{ ...COMPLETE, 'scope-sector-type': 'public' }, /außerhalb der Anwendung/, /outside the application/],
    [without(COMPLETE, /jurisdiction/), /Welche Liste .*? gilt, ist noch offen/, /still open which list/],
  ];
  for (const [answers, de, en] of cases) {
    assertReport(await gdprReportText(answers, 'de'), {
      has: [de],
      not: [NO_HIT.de, /kein Tatbestand der Muss-Liste zu prüfen/, /0 von 0/],
    });
    assertReport(await gdprReportText(answers, 'en'), { has: [en], not: [NO_HIT.en, /0 of 0/] });
  }
});

test('must-list questions are asked only for private bodies in Germany', () => {
  const asked = (extra) => {
    const answers = { ...COMPLETE, ...extra };
    const dsfa = generateScoreBreakdown(answers).sections.find((s) => s.sectionId === 'dsfa');
    return dsfa.total;
  };
  const inGermany = asked({});
  for (const extra of [
    { 'scope-jurisdiction-country': 'other' },
    { 'scope-jurisdiction-country': 'unclear' },
    { 'scope-jurisdiction-country': undefined },
    { 'scope-sector-type': 'public' },
  ])
    assert.equal(asked(extra), inGermany - 17, JSON.stringify(extra));
});

test('every obligation carries the label of its state', async () => {
  const ids = {
    open: 'GDPR-C-ART06-01',
    'in-progress': 'GDPR-C-ART06-02',
    fulfilled: 'GDPR-C-ART05-01',
    'not-applicable': 'GDPR-C-ART06-03',
  };
  let compliance;
  for (const [status, id] of Object.entries(ids))
    compliance = setGdprControl(compliance, id, {
      status,
      evidence: status === 'open' ? '' : `Beleg ${status}`,
    });
  compliance = setGdprControl(compliance, 'GDPR-C-ART13-01', { status: 'fulfilled', evidence: '' });
  assertReport(await gdprReportText(COMPLETE, 'de', { compliance }), {
    has: [
      /In Arbeit Beleg in-progress/,
      /Erfüllt Beleg fulfilled/,
      /Nicht einschlägig Beleg not-applicable/,
      /Nachweis fehlt/,
      / Offen /,
    ],
    not: [/Offen nicht einschlägig/, /Offen in Arbeit/, /Offen offen/, /Erfüllt erfüllt/],
  });
  assertReport(await gdprReportText(COMPLETE, 'en', { compliance }), {
    has: [
      /In progress Beleg in-progress/,
      /Fulfilled Beleg fulfilled/,
      /Not applicable Beleg not-applicable/,
      /Evidence missing/,
    ],
    not: [/Open not applicable/, /Open in progress/, /Open open/],
  });
});
