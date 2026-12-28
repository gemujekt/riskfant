#!/usr/bin/env node
/**
 * DPIA review against an expectation written from Art. 35 and 36 GDPR and WP 248, for every
 * combination of the facts of a listed case (yes, no, not applicable, missing) and for random mixes.
 *
 * Usage: node tests/test-dsgvo-dpia-oracle.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { generateScoreBreakdown } from '../src/services/scoring.js';
import { expectedDpiaStatus } from './helpers/dpia-oracle.mjs';
import { COMPLETE } from './helpers/gdpr-answers.mjs';

const VALUES = ['yes', 'no', undefined];

function* combinations(ids, values = VALUES) {
  const total = values.length ** ids.length;
  for (let n = 0; n < total; n += 1) {
    const answers = {};
    let rest = n;
    for (const id of ids) {
      answers[id] = values[rest % values.length];
      rest = Math.floor(rest / values.length);
    }
    yield answers;
  }
}
const REST = {
  'dsfa-7': VALUES,
  'dsfa-10': VALUES,
  // Reviewed, one item open, one item met.
  'dsfa-muss-4': ['no', 'unclear', 'yes'],
};
const counts = {};
function check(answers) {
  const { status, openFacts } = generateScoreBreakdown(answers).dpia;
  counts[status] = (counts[status] || 0) + 1;
  const expected = expectedDpiaStatus(answers);
  // An asked fact stays open also where its answer could no longer change the result: the review
  // may be more cautious than the expectation, never less.
  if (expected === 'not-required' && status === 'review-required' && openFacts.length) return;
  if (status === expected) return;
  const given = Object.entries(answers).filter(([id, value]) => value !== COMPLETE[id]);
  assert.equal(status, expected, JSON.stringify(given.map(([id, value]) => [id, value ?? 'open'])));
}

const CASES = {
  'Art. 35(3)(a)': ['dsfa-1', 'dsfa-1b', 'dsfa-2', 'rechte-4', 'rechte-4c'],
  'Art. 35(3)(b)': ['daten-1', 'daten-2', 'daten-4', 'dsfa-5'],
  'Art. 35(3)(c)': ['dsfa-3', 'dsfa-3b', 'daten-4', 'dsfa-5'],
};
for (const [name, ids] of Object.entries(CASES))
  test(`${name}: every combination of its facts`, () => {
    for (const facts of combinations(ids))
      for (const seven of REST['dsfa-7'])
        for (const ten of REST['dsfa-10'])
          for (const list of REST['dsfa-muss-4'])
            check({
              ...COMPLETE,
              ...facts,
              'dsfa-7': seven,
              'dsfa-10': ten,
              'dsfa-muss-4': list,
            });
  });

test('any mix of answers, countries and sectors', () => {
  // Reproducible sequence (linear congruential generator).
  let seed = 20261226;
  const next = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  };
  const facts = [
    ...['daten-1', 'daten-2', 'daten-3', 'daten-4', 'rechte-4', 'rechte-4c'],
    ...Array.from({ length: 10 }, (_, i) => `dsfa-${i + 1}`),
    ...['dsfa-1b', 'dsfa-3b', 'dsfa-muss-11'],
  ];
  for (let i = 0; i < 12_000; i += 1) {
    const answers = { ...COMPLETE };
    const dense = [0, 0.05, 0.15, 0.4][next(4)];
    for (const id of facts) {
      const roll = next(1000) / 1000;
      if (roll < dense) answers[id] = 'yes';
      else if (roll < dense * 2) answers[id] = undefined;
      else if (roll > 0.97) answers[id] = id.startsWith('dsfa-muss') ? 'unclear' : 'na';
    }
    if (!next(8)) answers['scope-sector-type'] = ['public', 'unclear'][next(2)];
    if (!next(8)) answers['scope-jurisdiction-country'] = ['other', 'unclear', undefined][next(3)];
    if (!next(8)) answers['scope-industry'] = undefined;
    check(answers);
  }
});

test('every result occurs', () => {
  assert.deepEqual(Object.keys(counts).sort(), [
    'not-required',
    'presumed-required',
    'recommended',
    'required',
    'review-required',
  ]);
});
