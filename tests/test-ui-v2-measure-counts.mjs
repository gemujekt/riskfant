// One counting rule, one wording and one colour for measures.
// Header, rail, next step, portfolio and register must agree: the header does not add implemented
// measures to the open ones, implemented measures with an overdue effectiveness review are not
// called "überfällige Maßnahmen", and the review state has one colour everywhere. This test pins the
// shared derivation and checks that header, rail, overview card, next step, register and portfolio
// read it instead of own copies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  countMeasures,
  measureHeadline,
  overdueTone,
  OVERDUE_TONE,
  reviewsOverdueKey,
} from '../src/ui-v2/modules/risiko/measure-counts.js';

const NOW = Date.parse('2026-11-07T12:00:00Z');
const m = (status, dueDate = '') => ({ status, dueDate });
const list = [
  m('open', '2026-11-01'), // open, overdue
  m('in_progress', '2027-01-01'), // open, in progress
  m('implemented', '2026-06-12'), // implemented, review overdue
  m('implemented', '2026-06-12'),
  m('implemented', '2027-03-01'), // implemented, review not due
  m('verified', '2026-01-01'), // terminal, never overdue
  m('rejected', '2026-01-01'),
  m('risk_accepted', ''),
];
const c = countMeasures(list, NOW);
assert.deepEqual(c, {
  total: 8,
  open: 2,
  openOverdue: 1,
  inProgress: 1,
  implemented: 3,
  reviewOverdue: 2,
  verified: 1,
  closedOther: 2,
  overdue: 3,
});
assert.equal(overdueTone(c), OVERDUE_TONE.open);
assert.equal(
  overdueTone(countMeasures([m('implemented', '2026-06-12')], NOW)),
  OVERDUE_TONE.review,
);
assert.equal(overdueTone(countMeasures([m('verified', '2026-06-12')], NOW)), '');
assert.deepEqual(OVERDUE_TONE, { open: 'bad', review: 'warn' });
assert.equal(countMeasures(null, NOW).total, 0);

// Every consumer reads the shared figures; none keeps its own overdue counting.
const W = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, W), 'utf8');
const shell = read('src/ui-v2/shell/shell.js');
// Header counter and rail entry share one headline: in the state "0 open, 29 reviews
// overdue" the header shows 29 in amber, never a coloured 0 next to the overdue reviews.
const hl = (l) => measureHeadline(countMeasures(l, NOW));
const reviewOnly = Array.from({ length: 29 }, () => m('implemented', '2026-07-04'));
assert.deepEqual(hl(reviewOnly), {
  kind: 'review',
  n: 29,
  tone: 'warn',
  key: 'v2.risiko.measures.reviewsOverdue',
  vars: { n: 29 },
});
assert.equal(hl([m('implemented', '2026-07-04')]).key, 'v2.risiko.measures.reviewsOverdueOne');
assert.equal(reviewsOverdueKey(2), 'v2.risiko.measures.reviewsOverdue');
assert.deepEqual(
  { n: hl(list).n, tone: hl(list).tone, key: hl(list).key },
  { n: 2, tone: 'bad', key: 'v2.risiko.nav.measuresOpenOverdue' },
);
assert.equal(hl([m('open', '2027-01-01'), m('implemented', '2026-06-12')]).tone, 'warn');
assert.equal(
  hl([m('open', '2027-01-01'), m('implemented', '2026-06-12')]).key,
  'v2.risiko.nav.measuresOpenReviewOverdueOne',
);
assert.equal(hl([m('implemented', '2027-03-01')]).kind, 'implemented');
assert.equal(hl([m('implemented', '2027-03-01')]).tone, '');
assert.equal(hl([m('verified', '2026-01-01')]).n, null, 'nothing waiting: no counter');
assert.equal(hl([]).n, null);
// Every headline: a figure with a tone always has its figure in the wording.
for (const l of [reviewOnly, list, [m('open', '2026-11-01')], [m('in_progress', '2027-01-01')]]) {
  const x = hl(l);
  if (x.n != null) assert.ok(Object.values(x.vars).includes(x.n), `figure ${x.n} in ${x.key}`);
}
assert.match(shell, /measureHeadline\(measureFigures\(\)\)/, 'header reads the headline');
assert.doesNotMatch(shell, /measureFigures\(\)\.open\)/, 'header no own figure');
// The header counter follows every store change like the rail, not only navigation.
assert.match(
  shell,
  /afterPress\(drawRail\);\n(?:\s*\/\/.*\n)*\s*refreshMeasureCounter\(top\);\n  \}\);/,
  'store changes refresh the header counter',
);
assert.doesNotMatch(shell, /s\.open \+ s\.impl/, 'header no longer adds implemented measures');
const index = read('src/ui-v2/modules/risiko/index.js');
assert.ok((index.match(/M\.measureFigures\(\)/g) || []).length >= 3, 'rail, card and next step');
assert.doesNotMatch(
  index,
  /filter\(M\.displayOverdue\)/,
  'no own overdue count in risiko/index.js',
);
assert.match(index, /reviewsOverdueKey\(c\.reviewOverdue\)/, 'review wording in the next step');
assert.match(index, /const hl = measureHeadline\(c\);/, 'rail reads the headline');
assert.match(index, /text: t\(hl\.key, hl\.vars\)/, 'rail wording = headline');
const register = read('src/ui-v2/modules/risiko/massnahmen.js');
assert.match(register, /const f = M\.measureFigures\(\)/, 'register figures');
const portfolio = read('src/ui-v2/views/portfolio.js');
assert.match(portfolio, /countMeasures\(meas, Date\.now\(\)\)/, 'portfolio figures');
assert.match(portfolio, /pill \$\{OVERDUE_TONE\.open\}/);
assert.match(portfolio, /pill wrap \$\{OVERDUE_TONE\.review\}/);
// No hard-coded tone for overdue pills outside OVERDUE_TONE.
assert.doesNotMatch(portfolio, /'pill bad'|'pill warn'/);

// Wording: one key family in DE and EN, the removed duplicates stay removed.
const { UI_V2_MESSAGES } = await import('../src/i18n/ui-v2.js');
for (const lang of ['de', 'en']) {
  const d = UI_V2_MESSAGES[lang];
  for (const k of [
    'v2.risiko.measures.openOverdue',
    'v2.risiko.measures.reviewsOverdue',
    'v2.risiko.measures.reviewsOverdueOne',
    'v2.risiko.nav.measuresOpenReviewOverdueOne',
    'v2.risiko.nav.measuresOpenReviewOverdueOther',
  ])
    assert.ok(d[k], `${lang}: ${k}`);
  for (const k of [
    'v2.risiko.tile.verificationDueAll',
    'v2.risiko.nav.measuresReviewOverdue',
    'v2.views.pf.reviewsOverdue',
    'v2.views.pf.measuresOverdue',
  ])
    assert.equal(d[k], undefined, `${lang}: duplicate ${k} removed`);
}
assert.equal(
  UI_V2_MESSAGES.de['v2.risiko.measures.reviewsOverdue'],
  '{n} Wirksamkeitsprüfungen überfällig',
);
console.log('test-ui-v2-measure-counts: all checks green');
