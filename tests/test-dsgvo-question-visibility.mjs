#!/usr/bin/env node
/**
 * tests/test-dsgvo-question-visibility.mjs
 *
 * Visibility gate for the ~30 conditionally-visible DSGVO questions
 * (src/data/dsgvo/questions.js, `condition` fields), in particular the
 * legal-basis and AVV/transfer chains. This is a data-driven, table-based
 * gate: each fixture below pins ONE conditional question's
 * `condition(answers)` result for a minimal true-case and a minimal
 * false-case.
 *
 * "Real product function, no reimplementation": `question.condition` is read
 * directly off the SECTIONS array exported by src/data/dsgvo/questions.js -
 * the SAME single source domain-core's `isQuestionVisibleForAnswers()`
 * (packages/domain-core/src/scoring/index.ts) and the GDPR module's renderer
 * both consult. There is no separate visibility evaluator to duplicate here.
 *
 * Completeness: the check at the bottom walks every SECTIONS
 * question with a `condition` function and fails if it is neither covered by
 * a fixture below NOR listed in ALREADY_COVERED_ELSEWHERE (with a pointer to
 * the existing test that covers it) - so a future conditional question added
 * without visibility coverage breaks this gate instead of silently shipping
 * untested.
 *
 * Usage: node tests/test-dsgvo-question-visibility.mjs
 * Exit: 0 on success, 1 on first failure.
 */

import assert from 'node:assert/strict';
import { SECTIONS } from '../src/data/dsgvo/questions.js';
import { MUSS_LISTE, mussListeQuestionId } from '../src/data/dsgvo/muss-liste.js';

let pass = 0;
function ok(name) {
  pass++;
  console.log(`  ✓ ${name}`);
}
function test(name, fn) {
  fn();
  ok(name);
}

console.log('DSGVO conditional-question visibility gate');

const ALL_QUESTIONS = SECTIONS.flatMap((s) => s.questions ?? []);

function questionById(id) {
  const q = ALL_QUESTIONS.find((x) => x.id === id);
  assert.ok(q, `question "${id}" must exist in SECTIONS`);
  assert.equal(typeof q.condition, 'function', `question "${id}" must carry a condition function`);
  return q;
}

// Questions already covered by a dedicated visibility assertion in
// another test (named in the value) — listed here (not re-tested) so the
// completeness check below does not flag them as uncovered.
const ALREADY_COVERED_ELSEWHERE = new Map([
  ['dsfa-10', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA10-01'],
  ['dsfa-content-a', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA-LC-01'],
  ['dsfa-content-b', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA-LC-01'],
  ['dsfa-content-c', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA-LC-01'],
  ['dsfa-content-d', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA-LC-01'],
  ['dsfa-11', 'test-dsgvo-dsfa-muss-liste.mjs — DSFA-LC-01'],
  ['rechtsgrund-5', 'test-dsgvo-dsfa-muss-liste.mjs — ART63-01'],
  ['daten-2c', 'test-dsgvo-dsfa-muss-liste.mjs — ART10-ASYM-01'],
]);

// Questions without a condition of their own.
const ASKED_WITHIN_SCOPE = [
  ...['scope-2', 'scope-3', 'scope-industry', 'scope-sector-type', 'scope-jurisdiction-country'],
  ...['rolle-1', 'rolle-2', 'rolle-3', 'daten-1', 'daten-2', 'daten-3', 'daten-4', 'daten-5'],
  ...['rechtsgrund-1', 'rechtsgrund-1-training', 'rechtsgrund-1-output', 'rechtsgrund-3'],
  ...['rechte-1', 'rechte-1b', 'rechte-2', 'rechte-2b', 'rechte-3', 'rechte-4'],
  ...['tom-1', 'tom-1b', 'tom-2', 'tom-2b', 'tom-3', 'tom-4', 'avv-2'],
  ...Array.from({ length: 9 }, (_, i) => `dsfa-${i + 1}`),
  ...['meldung-1', 'meldung-1b', 'meldung-2', 'meldung-3'],
  ...['nachweis-1', 'nachweis-1b', 'nachweis-2', 'nachweis-3'],
];

// ── Fixture table: [id, minimal true-case answers, minimal false-case answers] ──
// Each pair isolates ONLY the condition under test (verified against
// src/data/dsgvo/questions.js). New conditional questions should get a row
// here (or, if genuinely covered elsewhere, an ALREADY_COVERED_ELSEWHERE entry).
const VISIBILITY_FIXTURES = [
  // Asked for every processing within the scope of the GDPR and for none outside of it.
  ...ASKED_WITHIN_SCOPE.map((id) => [id, {}, { 'scope-1': 'no' }]),
  // All 17 DSK positions are shown only for the non-public sector in Germany. Public
  // and unresolved jurisdictions use the explicit manual-review path instead
  // of a misleading Bundesland selector backed by no complete public catalog.
  ...MUSS_LISTE.map((entry) => [
    mussListeQuestionId(entry.listNo),
    { 'scope-sector-type': 'non-public', 'scope-jurisdiction-country': 'de' },
    { 'scope-sector-type': 'non-public', 'scope-jurisdiction-country': 'other' },
  ]),
  // rolle-1c: Art. 28 AVV documentation, only for the processor role.
  ['rolle-1c', { 'rolle-1': 'processor' }, { 'rolle-1': 'controller' }],
  // rolle-1b: Art. 26 joint-controller arrangement, only for the joint role.
  ['rolle-1b', { 'rolle-1': 'joint' }, { 'rolle-1': 'controller' }],
  // daten-1a: Art. 9 special-category picker, only once daten-1 is affirmed.
  ['daten-1a', { 'daten-1': 'yes' }, { 'daten-1': 'no' }],
  // daten-2b: Art. 10 authority/legal-basis follow-up, only once daten-2 is affirmed.
  ['daten-2b', { 'daten-2': 'yes' }, { 'daten-2': 'no' }],
  // rechtsgrund-1-training-secondary: only once a (non-'none') training legal basis is picked.
  [
    'rechtsgrund-1-training-secondary',
    { 'rechtsgrund-1-training': 'legitimate' },
    { 'rechtsgrund-1-training': 'none' },
  ],
  // rechtsgrund-1-art64: EDSA 28/2024 Art. 6(4) follow-up, only once the secondary basis is confirmed.
  [
    'rechtsgrund-1-art64',
    { 'rechtsgrund-1-training-secondary': 'yes' },
    { 'rechtsgrund-1-training-secondary': 'no' },
  ],
  // rechtsgrund-1-li-check: legitimate-interest checklist, only for the 'legitimate' training basis.
  [
    'rechtsgrund-1-li-check',
    { 'rechtsgrund-1-training': 'legitimate' },
    { 'rechtsgrund-1-training': 'consent' },
  ],
  // rechtsgrund-2: Art. 9(2) exception picker, only once daten-1 (special categories) is affirmed.
  ['rechtsgrund-2', { 'daten-1': 'yes' }, { 'daten-1': 'no' }],
  // rechtsgrund-2c: follow-up once an Art. 9(2) exception other than 'none' is picked.
  ['rechtsgrund-2c', { 'rechtsgrund-2': 'art9-2-a' }, { 'rechtsgrund-2': 'none' }],
  // rechtsgrund-2b: consent basis, OR an Art. 9(2)(a)-prefixed exception.
  [
    'rechtsgrund-2b',
    { 'rechtsgrund-1': 'consent' },
    { 'rechtsgrund-1': 'legal', 'rechtsgrund-2': 'art9-2-b' },
  ],
  // rechtsgrund-4: legitimate-interest balancing-test follow-up, only for that legal basis.
  ['rechtsgrund-4', { 'rechtsgrund-1': 'legitimate' }, { 'rechtsgrund-1': 'consent' }],
  // rechte-4c: SCHUFA/EuGH C-634/21 third-party-score follow-up, only once rechte-4 was denied.
  ['rechte-4c', { 'rechte-4': 'no' }, { 'rechte-4': 'yes' }],
  // rechte-4a / rechte-4b: Art. 22 safeguard follow-ups, for either automated-decision path.
  ['rechte-4a', { 'rechte-4': 'yes' }, { 'rechte-4': 'no', 'rechte-4c': 'no' }],
  ['rechte-4b', { 'rechte-4c': 'yes' }, { 'rechte-4': 'no' }],
  // avv-1 / avv-1b: Art. 28 AVV-clause chain, only once a processor is engaged.
  ['avv-1', { 'rolle-2': 'yes' }, { 'rolle-2': 'no' }],
  ['avv-1b', { 'rolle-2': 'yes', 'avv-1': 'yes' }, { 'rolle-2': 'yes', 'avv-1': 'no' }],
  // avv-3 / avv-3b / avv-4 / avv-5: third-country transfer instrument chain.
  ['avv-3', { 'avv-2': 'yes' }, { 'avv-2': 'no' }],
  ['avv-3b', { 'avv-2': 'yes', 'avv-3': 'art49' }, { 'avv-2': 'yes', 'avv-3': 'scc' }],
  ['avv-4', { 'avv-2': 'yes', 'avv-3': 'scc' }, { 'avv-2': 'yes', 'avv-3': 'art49' }],
  ['avv-5', { 'avv-2': 'yes', 'avv-3': 'bcr' }, { 'avv-2': 'yes', 'avv-3': 'art49' }],
  // dsfa-1b: Art. 35(3)(a) follow-up on decisions a person bases on the evaluation.
  ['dsfa-1b', { 'dsfa-1': 'yes', 'dsfa-2': 'no' }, { 'dsfa-1': 'yes', 'dsfa-2': 'yes' }],
  // dsfa-3b: Art. 35(3)(c) public-area-monitoring follow-up, only once dsfa-3 (systematic monitoring) is affirmed.
  ['dsfa-3b', { 'dsfa-3': 'yes' }, { 'dsfa-3': 'no' }],
];

for (const [id, trueAnswers, falseAnswers] of VISIBILITY_FIXTURES) {
  test(`${id}: condition() is true for the minimal positive case`, () => {
    const q = questionById(id);
    assert.equal(
      !!q.condition(trueAnswers),
      true,
      `${id}.condition(${JSON.stringify(trueAnswers)}) must be visible (true)`,
    );
  });
  test(`${id}: condition() is false for the minimal negative case`, () => {
    const q = questionById(id);
    assert.equal(
      !!q.condition(falseAnswers),
      false,
      `${id}.condition(${JSON.stringify(falseAnswers)}) must be hidden (false)`,
    );
  });
}

test('outside the scope of the GDPR no question but the deciding ones is asked', () => {
  const asked = (answers) =>
    ALL_QUESTIONS.filter((q) => !q.condition || q.condition(answers)).map((q) => q.id);
  // Every follow-up condition is met, so only the scope can hide a question.
  const rich = Object.assign({}, ...VISIBILITY_FIXTURES.map(([, answers]) => answers));
  assert.deepEqual(asked({ ...rich, 'scope-1': 'no' }), ['scope-1']);
  assert.deepEqual(asked({ ...rich, 'scope-2': 'no' }), ['scope-1', 'scope-2']);
  assert.deepEqual(asked({ ...rich, 'scope-3': 'yes' }), ['scope-1', 'scope-2', 'scope-3']);
});

// ── Completeness / non-recurrence check ──
// Every conditional question must be either fixture-covered here or listed
// in ALREADY_COVERED_ELSEWHERE. A newly added conditional question that is
// neither breaks this gate immediately, instead of silently shipping without
// visibility coverage.
test('completeness: every conditional DSGVO question is covered here or documented elsewhere', () => {
  const fixtureIds = new Set(VISIBILITY_FIXTURES.map(([id]) => id));
  const conditionalIds = ALL_QUESTIONS.filter((q) => typeof q.condition === 'function').map(
    (q) => q.id,
  );
  assert.ok(conditionalIds.length > 0, 'sanity: SECTIONS must contain conditional questions');

  const missing = conditionalIds.filter(
    (id) => !fixtureIds.has(id) && !ALREADY_COVERED_ELSEWHERE.has(id),
  );
  assert.deepEqual(
    missing,
    [],
    `conditional question(s) without visibility coverage: ${missing.join(', ')} — ` +
      'add a VISIBILITY_FIXTURES row here or an ALREADY_COVERED_ELSEWHERE entry',
  );

  // Sanity in the other direction: every table/allowlist entry must still
  // refer to a real conditional question (catches stale rows after a rename).
  const coveredIds = new Set([...fixtureIds, ...ALREADY_COVERED_ELSEWHERE.keys()]);
  const conditionalIdSet = new Set(conditionalIds);
  const stale = [...coveredIds].filter((id) => !conditionalIdSet.has(id));
  assert.deepEqual(
    stale,
    [],
    `fixture/allowlist entries referencing a question that is no longer conditional: ${stale.join(', ')}`,
  );
});

console.log(`\nPassed: ${pass}`);
console.log('✅ DSGVO Question Visibility Gate: GREEN');
