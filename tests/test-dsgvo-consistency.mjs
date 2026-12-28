#!/usr/bin/env node
/**
 * The GDPR Check says the same thing everywhere: the effect line of an answer agrees with the
 * checkpoints, notes point out answers that contradict each other, the system profile or the
 * obligations status, and only answers that count decide whether a completion still holds.
 *
 * Usage: node tests/test-dsgvo-consistency.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { gdprAnswersFingerprint, gdprCompletionChange } from '../src/core/gdpr-completion.js';
import { legalAnswers } from '../src/oversight/digest.js';
import {
  DSFA_LADDER,
  FLAG_BY_ID,
  OB,
  QUESTIONS,
  activeTriggers,
  answerTone,
  askedAnswers,
  consequences,
  evaluate,
  isVisible,
  ladderIndex,
  model,
  obligationGaps,
  offeredOptions,
  ownMeasureTitles,
  plausibilityView,
} from '../src/ui-v2/modules/dsgvo/engine.js';
import base from '../src/i18n/de.js';
import texts from '../src/i18n/ui-v2/dsgvo.js';
import views from '../src/i18n/ui-v2/views.js';

const all = (ids, value) => Object.fromEntries(ids.map((id) => [id, value]));
const numbered = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
/** Every question answered by a controller, no gap, no criterion of the DPIA met. */
const COMPLETE = Object.freeze({
  'scope-1': 'yes', 'scope-2': 'yes', 'scope-3': 'no', 'scope-industry': 'none',
  'scope-sector-type': 'non-public', 'scope-jurisdiction-country': 'de',
  'rolle-1': 'controller', 'rolle-2': 'yes', 'rolle-3': 'yes',
  ...all(numbered('daten-', 4), 'no'), 'daten-5': 'yes',
  'rechtsgrund-1': 'legitimate', 'rechtsgrund-1-training': 'notApplicable', 'rechtsgrund-1-output': 'notApplicable',
  ...all(['rechtsgrund-3', 'rechtsgrund-4', 'rechte-1', 'rechte-1b', 'rechte-2', 'rechte-2b', 'rechte-3'], 'yes'),
  'rechte-4': 'no', 'rechte-4c': 'no',
  ...all(['tom-1', 'tom-1b', 'tom-2', 'tom-2b', 'tom-3', 'tom-4', 'avv-1', 'avv-1b'], 'yes'), 'avv-2': 'no',
  ...all([...numbered('dsfa-', 9), ...numbered('dsfa-muss-', 17)], 'no'),
  ...all(['meldung-1', 'meldung-1b', 'meldung-2', 'meldung-3', 'nachweis-1', 'nachweis-1b', 'nachweis-2', 'nachweis-3'], 'yes'),
});
const TRANSFER = { 'avv-2': 'yes', 'avv-3': 'scc', 'avv-4': 'yes', 'avv-5': 'yes' };
const DPIA = { 'dsfa-10': 'no', ...all(['dsfa-content-a', 'dsfa-content-b', 'dsfa-content-c', 'dsfa-content-d', 'dsfa-11'], 'yes') };
const docOf = (answers, over = {}) => ({ gdpr: { sectionAnswers: { all: answers }, ...over.gdpr }, project: over.project });
const question = (id) => QUESTIONS.find((e) => e.q.id === id);
const kept = (answers, id) => consequences(id, answers).kept;

test('an answer behind a checkpoint never reads as without effect', () => {
  const special = { 'daten-1': 'yes', 'daten-1a': 'healthData', 'rechtsgrund-2': 'art9-2-a', 'rechtsgrund-2c': 'yes', 'rechtsgrund-2b': 'yes' };
  const states = [
    COMPLETE,
    { ...COMPLETE, ...TRANSFER },
    { ...COMPLETE, ...special, ...DPIA },
    { ...COMPLETE, 'rechte-4': 'yes', 'rechte-4a': 'contract', 'rechte-4b': 'yes', ...DPIA },
    { ...COMPLETE, 'rechtsgrund-1-training': 'legitimate', 'rechtsgrund-1-training-secondary': 'no' },
    { ...COMPLETE, 'rolle-1': 'processor', 'rolle-1c': 'yes', ...TRANSFER },
  ];
  let checked = 0;
  for (const state of states)
    for (const { q } of QUESTIONS) {
      if (!isVisible(q, state)) continue;
      const values = q.type === 'yesno' ? ['yes', 'no', 'na'] : q.type === 'multi' ? q.options.map((o) => [o.v]) : offeredOptions(q, state).map((o) => o.v);
      for (const value of values) {
        const answers = { ...state, [q.id]: value };
        const raised = evaluate(answers).checkpoints.filter((f) => activeTriggers(FLAG_BY_ID.get(f), answers).some((x) => x.qid === q.id));
        if (!raised.length) continue;
        checked += 1;
        assert.equal(consequences(q.id, answers).empty, false, `${q.id} = ${value} raises ${raised}`);
      }
    }
  assert.ok(checked > 60, `${checked} answers with a checkpoint`);
});

test('the effect line names what an answer leaves standing', () => {
  const open = { ...COMPLETE, ...TRANSFER, 'avv-4': 'no' };
  assert.deepEqual(kept(open, 'avv-4').flags, ['transfer-assessment-missing']);
  assert.equal(kept(open, 'avv-4').actions.length, 1);
  assert.deepEqual(kept({ ...open, 'avv-4': 'na' }, 'avv-4').flags, ['transfer-assessment-missing']);
  assert.equal(kept({ ...COMPLETE, 'dsfa-1': 'yes', 'dsfa-1b': 'na', ...DPIA }, 'dsfa-1b').review, true);
  // Another answer that ends the scope or brings a new gap settles nothing.
  assert.equal(consequences('scope-2', { ...COMPLETE, 'tom-2': 'no' }).empty, true);
  assert.equal(consequences('dsfa-muss-5', { ...COMPLETE, 'dsfa-muss-3': 'unclear' }).kept?.actions.length ?? 0, 0);
  assert.equal(consequences('tom-2', COMPLETE).empty, true);
});

test('colours follow the meaning of an answer', () => {
  const tone = (id, value, answers = { ...COMPLETE, ...DPIA, 'dsfa-4': 'yes', 'dsfa-7': 'yes' }) => answerTone(question(id).q, question(id).sec, value, true, { ...answers, [id]: value });
  for (const id of ['dsfa-content-a', 'dsfa-content-d', 'dsfa-11']) {
    assert.equal(tone(id, 'yes'), 'ok', id);
    assert.equal(tone(id, 'no'), 'danger', id);
  }
  assert.equal(tone('dsfa-3', 'yes'), 'warning');
  assert.equal(tone('rechtsgrund-1-training-secondary', 'yes'), 'warning');
  assert.equal(tone('rechtsgrund-1-training-secondary', 'no'), 'ok');
  // No rule follows from this answer, so it does not look like a gap.
  assert.equal(tone('daten-5', 'no'), 'neutral');
  assert.equal(consequences('daten-5', { ...COMPLETE, 'daten-5': 'no' }).empty, true);
});

test('every stage of the verdict can be reached', () => {
  const reached = [
    { 'scope-1': 'no' },
    { ...COMPLETE, 'daten-1': 'yes', 'daten-4': 'yes' },
    { ...COMPLETE, 'dsfa-muss-11': 'yes' },
    { ...COMPLETE, 'dsfa-10': 'yes' },
    { ...COMPLETE, 'daten-1': 'yes', 'daten-3': 'yes' },
    { ...COMPLETE, 'scope-industry': 'finance', 'dsfa-2': 'yes' },
    { ...COMPLETE, 'dsfa-2': 'yes' },
    { ...COMPLETE, 'daten-1': 'yes' },
    { ...COMPLETE, 'dsfa-1': 'yes' },
    { ...COMPLETE, 'daten-4': '' },
    { ...COMPLETE, 'scope-sector-type': 'public' },
    COMPLETE,
  ].map((answers) => ladderIndex(evaluate(answers).reason, evaluate(answers).status));
  assert.deepEqual(reached, DSFA_LADDER.map((_, i) => i));
  assert.deepEqual(DSFA_LADDER.map((l) => Number(l.stage)), DSFA_LADDER.map((_, i) => i));
});

test('contradictions between answers, system profile and obligations are pointed out', () => {
  const notes = (answers, profile) => plausibilityView(model(docOf(answers, { project: { systemProfile: profile } })), 'en');
  const ids = (answers, profile) => notes(answers, profile).map((n) => n.id);
  assert.deepEqual(ids(COMPLETE, { users: ['employees'], purpose: ['processAutomation'] }), []);
  assert.deepEqual(ids({ ...COMPLETE, 'dsfa-2': 'yes' }), ['automated-decision-wp248']);
  assert.deepEqual(ids({ ...COMPLETE, 'dsfa-2': 'yes', 'rechte-4c': 'yes' }), []);
  assert.deepEqual(ids({ 'scope-1': 'no' }, { users: ['dataSubjectsTraining'] }), ['profile-persons']);
  assert.deepEqual(ids({ 'scope-1': 'yes' }, { users: ['dataSubjectsTraining', 'minors'] }), []);
  const [note] = notes(COMPLETE, { users: ['minors', 'vulnerable'], purpose: [] });
  assert.equal(note.text, 'Answer “No” for Section 3, question 6, entry “Minors”, “Vulnerable persons” in the system profile.');
  assert.deepEqual([note.profile, note.sections], [true, ['daten']]);
  assert.deepEqual(ids(COMPLETE, { purpose: ['biometricId'] }), ['profile-biometric']);
  for (const broken of [null, 'x', { users: 'minors' }]) assert.deepEqual(ids(COMPLETE, broken), []);

  const block = OB.GDPR_OBLIGATIONS.find((b) => b.id === 'lawfulness');
  const fulfilled = { controls: { [`gdpr__${block.requirements[0].controlId}`]: { status: 'fulfilled', evidence: 'File 1' } } };
  const gaps = (answers, compliance) => obligationGaps(model(docOf(answers, { gdpr: { compliance } })), block);
  assert.deepEqual(gaps({ ...COMPLETE, 'rechtsgrund-1': 'none' }, fulfilled), ['art6-no-basis']);
  assert.deepEqual(gaps({ ...COMPLETE, 'rechtsgrund-1': 'none' }, undefined), []);
  assert.deepEqual(gaps(COMPLETE, fulfilled), []);
});

test('a recommendation without a checkpoint can become a measure', () => {
  const recs = (over) => model(docOf({ ...COMPLETE, ...over })).recs.items;
  const [role] = recs({ 'rolle-1': 'unclear' });
  assert.equal(role.priority, 'high');
  assert.equal(new Set(ownMeasureTitles(role)).size, 2);
  assert.ok(ownMeasureTitles(recs({ 'rolle-3': 'no' })[0]));
  const named = (over, key) => ownMeasureTitles(recs(over).find((r) => r.raw.tKey === key));
  assert.equal(named({ 'daten-1': 'yes', 'dsfa-10': 'no' }, 'act54t').length, 2);
  assert.equal(named({ 'daten-4': '' }, 'act57t').length, 2);
  assert.equal(named({ 'dsfa-10': 'yes', 'rolle-3': 'no' }, 'act55t'), null);
  // Its checkpoint carries the measure.
  assert.equal(ownMeasureTitles(recs({ 'tom-2': 'no' })[0]), null);
});

test('only answers that count decide whether a completion still holds', () => {
  const answers = { ...COMPLETE, 'rolle-2': 'no' };
  const { 'avv-1': _, ...cleared } = answers;
  const changed = (fingerprint, now) => gdprCompletionChange({ finalizedAt: '2026-12-27T10:00:00Z', totalScore: 100, finalizedFingerprint: fingerprint }, now, 100).changed;
  const now = gdprAnswersFingerprint(askedAnswers(answers));
  assert.deepEqual([changed(now, answers), changed(now, cleared), changed(now, { ...answers, 'tom-2': 'no' })], [false, false, true]);
  // A completion of an earlier version covers every stored answer and stays valid.
  assert.equal(changed(gdprAnswersFingerprint(answers), answers), false);
  const release = (a) => legalAnswers({ gdpr: { answers: a } }).gdpr;
  assert.equal(release(answers), release(cleared));
  assert.notEqual(release(answers), release({ ...answers, 'tom-2': 'no' }));
});

test('interface and reports name questions alike, the examples fit their system profile', () => {
  for (const lang of ['de', 'en']) {
    assert.deepEqual(Object.keys(texts[lang]).filter((k) => /^v2\.dsgvo\.app\.gdpr\.(q|opt)\./.test(k)), [], lang);
    assert.equal(views[lang]['v2.views.pf.dpiaStatus.notRequired'], texts[lang]['v2.dsgvo.dpiaShort.notRequired'], lang);
  }
  // The purpose is about decisions; a system with it may well process personal data.
  assert.doesNotMatch(base['systemProfile.purpose.processAutomation'], /Personenbezug/);
  for (const name of ['rechnungsagent.de', 'rechnungsagent.en', 'kundenportal.de', 'kundenportal.en']) {
    const file = JSON.parse(readFileSync(new URL(`../src/data/examples/${name}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(model(file).plaus, [], name);
  }
});
