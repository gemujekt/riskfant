#!/usr/bin/env node
/**
 * A missing answer is never a negative answer: while a fact the DPIA obligation depends on is not
 * stated, the review stays open, and banner, reason of the risk level, next step, recommendation
 * and report name the missing answers. Stronger results stay.
 *
 * Usage: node tests/test-dsgvo-dpia-open-facts.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { actionI18nKey } from '../src/data/dsgvo/actions.js';
import { deriveGdprFindings, gdprRiskNoteKeys } from '../src/export/gdpr-findings.js';
import { localizedDpiaExplanationFor } from '../src/export/pdf/report-shared.js';
import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { setLanguage } from '../src/ui-v2/lib/rkf.js';
import { model, plausibilityView } from '../src/ui-v2/modules/dsgvo/engine.js';
import { COMPLETE, DPIA_IN_PLACE, HEALTH, without } from './helpers/gdpr-answers.mjs';
import { assertReport, gdprReportText } from './helpers/gdpr-report-text.mjs';

setLanguage('de');
/** Heading of the DPIA obligations in the report. */
const OBLIGATION = /Datenschutz-Folgenabschätzung \(Art\. 35\)/;

const run = (answers) => {
  const breakdown = generateScoreBreakdown(answers);
  const findings = deriveGdprFindings(answers, breakdown, { strict: true });
  return {
    ...breakdown.dpia,
    level: breakdown.effectiveRiskLevel,
    actions: findings.actions.map((action) => actionI18nKey(action, 't')),
    notes: gdprRiskNoteKeys(breakdown, answers),
  };
};
const view = (answers) =>
  model({ gdpr: { sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers), answers } });

test('every single open fact keeps the review open', () => {
  assert.equal(run(COMPLETE).status, 'not-required');
  assert.equal(run(COMPLETE).level, 'low');
  const facts = [
    ...['daten-1', 'daten-2', 'daten-3', 'daten-4', 'rechte-4', 'rechte-4c'],
    ...Array.from({ length: 9 }, (_, i) => `dsfa-${i + 1}`),
  ];
  for (const id of facts) {
    const result = run({ ...COMPLETE, [id]: undefined });
    assert.equal(result.status, 'review-required', id);
    assert.equal(result.level, 'not-evaluated', id);
    assert.ok(result.openFacts.includes(id), id);
  }
  // Follow-up questions count as soon as they are asked.
  assert.deepEqual(run({ ...COMPLETE, 'dsfa-3': 'yes', 'dsfa-10': 'no' }).openFacts, ['dsfa-3b']);
  assert.deepEqual(run({ ...COMPLETE, 'dsfa-6': 'yes' }).openFacts, ['dsfa-10']);
  // The industry only changes the weight of a criterion that is met.
  assert.equal(run({ ...COMPLETE, 'scope-industry': undefined }).status, 'not-required');
  const industry = { ...COMPLETE, 'scope-industry': undefined, 'dsfa-7': 'yes', 'dsfa-10': 'no' };
  assert.deepEqual(run(industry).openFacts, ['scope-industry']);
});

test('answers the obligation does not depend on change nothing', () => {
  for (const id of ['tom-2', 'rechte-1', 'daten-5', 'nachweis-1', 'rolle-3'])
    assert.equal(run({ ...COMPLETE, [id]: undefined }).status, 'not-required', id);
});

test('a stronger result is not replaced by an open fact', () => {
  const open = without(COMPLETE, /^dsfa-[89]$/);
  assert.equal(run({ ...open, 'dsfa-muss-11': 'yes' }).status, 'required');
  assert.equal(run({ ...open, 'dsfa-6': 'yes', 'dsfa-7': 'yes' }).status, 'presumed-required');
  assert.equal(run({ ...open, 'dsfa-2': 'yes' }).status, 'recommended');
});

test('special categories with an open scale: the reasoning does not claim a missing large scale', () => {
  const answers = { ...without(COMPLETE, /^(daten-4|dsfa-5)$/), ...HEALTH, 'dsfa-10': 'no' };
  const result = run(answers);
  assert.equal(result.status, 'recommended');
  const de = localizedDpiaExplanationFor(result, 'de');
  const en = localizedDpiaExplanationFor(result, 'en');
  assert.doesNotMatch(de, /mangels/);
  assert.doesNotMatch(en, /absent large scale/);
  assert.match(de, /Umfang fehlt/);
  assert.match(en, /scale is missing/);
  // Denied in both questions: the established reasoning.
  const denied = run({ ...COMPLETE, ...HEALTH, 'dsfa-10': 'no' });
  assert.match(localizedDpiaExplanationFor(denied, 'de'), /mangels großem Umfang/);
});

test('banner, reason and recommendation name the missing answers', () => {
  const answers = without(COMPLETE, /^(daten-3|dsfa-[789])$/);
  const result = run(answers);
  assert.equal(result.reason, 'dpia-facts-open');
  assert.deepEqual(result.openFacts, ['daten-3', 'dsfa-7', 'dsfa-8', 'dsfa-9']);
  assert.deepEqual(result.notes, ['gdpr.riskNote.factsOpen']);
  assert.ok(result.actions.includes('gdpr.action.57t'));
  assert.ok(!result.actions.includes('gdpr.action.44t'), 'the must-list is complete');
  const m = view(answers);
  assert.match(m.banner.label, /offenen Fragen/);
  assert.match(m.explanation, /4 Angaben/);
  assert.match(m.riskNotes[0], /Angaben fehlen/);
  assert.deepEqual(run({}).actions, [], 'nothing is recommended before the first answer');
  // An open answer on decisions based on the evaluation has a recommendation as well.
  assert.ok(run({ ...COMPLETE, 'dsfa-1': 'yes' }).actions.includes('gdpr.action.57t'));
});

test('a recommended DPIA with an open fact asks for it and never says that no trigger was found', async () => {
  const [ASK, WAIVE, KEEP] = ['gdpr.action.57t', 'gdpr.action.54t', 'gdpr.action.keepDpiaT'];
  const health = { ...COMPLETE, 'daten-1': 'yes', 'dsfa-10': 'no' };
  assert.equal(run(health).status, 'recommended');
  assert.ok(run(health).actions.includes(WAIVE) && !run(health).actions.includes(ASK));
  for (const id of ['daten-4', 'dsfa-10', 'dsfa-6', 'rechte-4']) {
    const answers = without(health, new RegExp(`^${id}$`));
    const { status, openFacts, actions, level } = run(answers);
    assert.deepEqual([status, openFacts], ['recommended', [id]], id);
    assert.ok(actions.includes(ASK) && !actions.includes(WAIVE), id);
    assert.notEqual(level, 'low', id);
    for (const [lang, denied] of [
      ['de', /Pflichttatbestand ist nicht festgestellt|[Kk]ein Pflichttatbestand|Verzicht begründen/],
      ['en', /No mandatory trigger|justify not conducting/i],
    ])
      assertReport(await gdprReportText(answers, lang), {
        has: [lang === 'de' ? /Angaben zur DSFA-Pflicht ergänzen/ : /Complete the answers on the DPIA obligation/],
        not: [denied],
      });
  }
  // A documented DPIA is kept up to date, whatever is open.
  const documented = run(without({ ...health, ...DPIA_IN_PLACE }, /^daten-4$/));
  assert.ok(documented.actions.includes(ASK) && !documented.actions.includes(WAIVE));
  assert.ok(documented.actions.includes(KEEP), documented.actions.join());
});

test('a list that is checked outside the application does not hide the open facts', () => {
  for (const extra of [{ 'scope-sector-type': 'public' }, { 'scope-jurisdiction-country': 'other' }]) {
    const answers = { ...without(COMPLETE, /^daten-4$/), ...extra };
    assert.equal(run(answers).reason, 'dpia-facts-open');
    assert.deepEqual(run(answers).notes, ['gdpr.riskNote.factsOpen']);
    assert.match(localizedDpiaExplanationFor(run(answers), 'de'), /zuständige/);
  }
});

test('the report states no negative result while facts are open', async () => {
  const answers = without(COMPLETE, /^(dsfa-\d|daten-[1-4]|rechte-4c?)$/);
  assertReport(await gdprReportText(answers, 'de'), {
    has: [
      /DSFA-Pflichtprüfung offen: Es fehlen 14 Angaben/,
      /Datenschutz-Risiko vorläufig: Nicht bewertet, weil Angaben fehlen/,
      /nicht alle Kriterien sind beantwortet/,
      /Angaben zur DSFA-Pflicht ergänzen/,
    ],
    not: [/vollständig geprüften Kriterien/, /Datenschutz-Risiko: Niedrig/, /Kein Kriterium nach WP 248/],
  });
  assertReport(await gdprReportText(answers, 'en'), {
    has: [/DPIA obligation review open: 14 answers are missing/],
  });
});

test('Art. 35(3)(c): the question on public areas states the scale itself', () => {
  for (const scale of ['yes', 'no', 'na', undefined])
    for (const criterion of ['yes', 'no', 'na', undefined]) {
      const answers = {
        ...COMPLETE,
        ...DPIA_IN_PLACE,
        'dsfa-3': 'yes',
        'dsfa-3b': 'yes',
        'daten-4': scale,
        'dsfa-5': criterion,
      };
      const result = run(answers);
      assert.equal(result.status, 'required', `${scale} ${criterion}`);
      assert.equal(result.trigger, 'art35-3-c');
      assert.equal(result.level, 'high');
      const notes = plausibilityView(view(answers)).map((note) => note.id);
      assert.equal(notes.includes('public-area-scale'), scale === 'no', `${scale} ${criterion}`);
    }
  // Without a public area monitoring stays a single criterion.
  const other = { ...COMPLETE, 'dsfa-3': 'yes', 'dsfa-3b': 'no', 'dsfa-10': 'no' };
  assert.equal(run(other).status, 'not-required');
});

test('a stated high residual risk requires a DPIA and a prior consultation', async () => {
  const answers = { ...COMPLETE, ...DPIA_IN_PLACE, 'daten-3': 'yes', 'dsfa-10': 'yes' };
  const result = run(answers);
  assert.equal(result.status, 'required');
  assert.equal(result.reason, 'high-residual-risk');
  assert.ok(result.actions.includes('gdpr.action.31t'));
  for (const lang of ['de', 'en'])
    assert.match(localizedDpiaExplanationFor(result, lang), lang === 'de' ? /hohes Risiko/ : /high risk/);
  assertReport(await gdprReportText(answers, 'de'), {
    has: [/Datenschutz-Folgenabschätzung ist erforderlich \(Art\. 35 Abs\. 1 DSGVO\)/, OBLIGATION],
    not: [/Kein automatischer DSFA-Pflichttatbestand/],
  });
  assertReport(await gdprReportText(COMPLETE, 'de'), { not: [OBLIGATION] });
  // Also where a DPIA would only be recommended or presumed; a listed case keeps its own reason.
  for (const extra of [{ 'dsfa-2': 'yes' }, { 'dsfa-6': 'yes', 'dsfa-7': 'yes' }])
    assert.equal(run({ ...answers, ...extra }).reason, 'high-residual-risk');
  assert.equal(run({ ...answers, 'dsfa-muss-11': 'yes' }).reason, 'muss-liste');
  assert.equal(run({ ...answers, 'rolle-1': 'processor', 'rolle-1c': 'yes' }).status, 'required');
});

test('a recommended DPIA has a recommendation in interface and report', async () => {
  const answers = { ...COMPLETE, 'scope-industry': 'finance', 'dsfa-2': 'yes', 'dsfa-10': 'no' };
  assert.equal(run(answers).status, 'recommended');
  assert.deepEqual(run(answers).actions, ['gdpr.action.54t']);
  assertReport(await gdprReportText(answers, 'de'), {
    has: [/DSFA durchführen oder Verzicht begründen/],
    not: [/Aus den Antworten ergeben sich keine Handlungsempfehlungen/],
  });
  // With the DPIA in place it reads "keep it up to date", as for the other results.
  assert.deepEqual(run({ ...answers, ...DPIA_IN_PLACE }).actions, ['gdpr.action.keepDpiaT']);
  // A processor assists the controller.
  const processor = { ...COMPLETE, ...HEALTH, 'dsfa-10': 'no', 'rolle-1': 'processor', 'rolle-1c': 'yes' };
  assert.equal(run(processor).status, 'recommended');
  assert.deepEqual(run(processor).actions, ['gdpr.action.45t']);
  // One derivation: the interface lists exactly the recommendations of the reports.
  for (const state of [answers, processor, { ...COMPLETE, ...HEALTH, 'dsfa-10': 'no' }]) {
    const { recs, ev } = view(state);
    assert.ok(recs.items.length > 0);
    assert.deepEqual(recs.items.map((item) => item.raw), ev.actions);
    assert.equal(recs.fallback, undefined);
  }
});
