#!/usr/bin/env node
// Decision and release: what the form records for each kind of decision, how far a release may reach,
// which decisions a release note names, and what a copy of an assessment keeps.
// Run: node tests/test-freigabe-rules.mjs
import assert from 'node:assert/strict';
import { recordDecision } from '../src/oversight/decisions.js';
import { firstEnd, recordRelease, releaseStatus } from '../src/oversight/release.js';
import { normalizeOversight } from '../src/oversight/state.js';
import * as F from '../src/ui-v2/modules/freigabe/rules.js';

const ctx = { now: '2026-12-27T10:00:00.000Z', today: '2026-12-27', modelId: 'riskfant-default', version: 'v1.5' };
const level = (n) => (n >= 11 ? 'critical' : n >= 9 ? 'high' : n >= 6 ? 'medium' : 'low');
const panel = (n) => ({ status: 'assessed', score: n, level: level(n), label: level(n) });
const threat = (number, inh, res, relevant = true) => ({
  key: String(number), number, name: `Threat ${number}`, relevant, inherent: panel(inh), residual: panel(res), basis: 'implemented',
});
const facts = (over = {}) => ({
  ...ctx,
  threats: [threat(6, 10, 9), threat(10, 11, 9), threat(20, 11, 8)],
  measures: [],
  modules: { euAiAct: { state: 'done', done: true }, gdpr: { state: 'done', done: true } },
  ...over,
});
const f = facts();
const empty = normalizeOversight(undefined);
const accept = { type: 'accept', decidedBy: 'Head of Finance', validUntil: '2027-03-31', reason: 'Limited effect' };
const ok = (name) => console.log('  ok', name);

{
  const form = F.decisionForm(null, ctx);
  assert.equal(form.type, '');
  assert.equal(form.validUntil, '2027-06-27');
  Object.assign(form, { type: 'accept', decidedBy: 'A', reason: 'Why', conditions: 'Until June', limits: 'No export', measure: 'reg:MSR-001' });
  assert.deepEqual(F.decisionInput(form), { type: 'accept', decidedBy: 'A', role: '', validUntil: '2027-06-27', reason: 'Why', conditions: 'Until June' });
  assert.deepEqual(F.decisionInput({ ...form, type: 'restrict' }), { type: 'restrict', decidedBy: 'A', role: '', validUntil: '2027-06-27', reason: 'No export' });
  assert.deepEqual(F.decisionInput({ ...form, type: 'treat' }), { type: 'treat', decidedBy: 'A', role: '', validUntil: '2027-06-27', measureId: 'MSR-001' });
  assert.deepEqual(F.decisionInput({ ...form, type: 'treat', measure: 'cat:T-010.mit.2' }).mitigationId, 'T-010.mit.2');
  assert.deepEqual(F.decisionInput({ ...form, type: 'treat', measure: '' }), { type: 'treat', decidedBy: 'A', role: '', validUntil: '2027-06-27' });
  ok('a decision records only what belongs to its kind');
}
{
  const codes = (form) => F.decisionErrors(form, ctx).map((e) => `${e.field}.${e.code}`);
  const form = { ...F.decisionForm(null, ctx), type: 'accept', validUntil: '' };
  assert.deepEqual(codes(form), ['decidedBy.required', 'reason.required', 'validUntil.required']);
  assert.deepEqual(codes({ ...form, type: 'restrict' }), ['decidedBy.required', 'limits.required', 'validUntil.required']);
  assert.deepEqual(codes({ ...form, type: 'treat' }), ['decidedBy.required', 'measure.required', 'validUntil.required']);
  assert.deepEqual(codes({ ...form, decidedBy: 'A', reason: 'B', validUntil: '2026-12-27' }), ['validUntil.past']);
  assert.deepEqual(codes({ ...form, decidedBy: 'A', reason: 'B', validUntil: '2027-12-28' }), ['validUntil.tooLong']);
  assert.deepEqual(codes({ ...form, decidedBy: 'A', reason: 'B', validUntil: '2027-12-27' }), []);
  ok('errors point to the fields of the form');
}
{
  // The release form keeps conditions and the reason of a refusal apart; both count as input.
  const start = { type: '', decidedBy: 'Board', role: '', conditions: 'As before', nextReview: '', texts: {}, textOf: 'conditions' };
  const typed = (release, over) => F.isReleaseTyped({ release: { ...start, ...release }, releaseStart: { ...start, ...over } });
  assert.equal(F.isReleaseTyped({ release: null, releaseStart: null }), false);
  assert.equal(typed({ type: 'conditional' }), false, 'filled in from the release before');
  assert.equal(typed({ conditions: 'New' }), true);
  assert.equal(typed({ decidedBy: 'Kim' }), true);
  assert.equal(typed({ conditions: '' }, { textOf: 'reason', texts: { conditions: 'As before' } }), false);
  assert.equal(typed({ conditions: '' }, { textOf: 'reason', texts: { conditions: 'New' } }), true, 'not shown at the moment');
  assert.equal(typed({ conditions: 'As before' }, { textOf: 'conditions', texts: { reason: 'Too early' } }), true);
  ok('input of the release form');
}
{
  const now = (score) => ({ key: '10', residual: { score } });
  const other = { key: '6', residual: { score: 9 } };
  const values = F.decisionForm(null, ctx);
  const draft = { values, start: { ...values }, ratings: {} };
  const changed = (threats, model = ctx) => F.changedRatings(draft, threats, model).map((x) => [x.threat.key, x.from.score]);
  assert.deepEqual(changed([now(9)]), []);
  assert.deepEqual(changed([now(10)]), [], 'nothing was entered for the earlier rating');
  values.reason = 'Why';
  assert.deepEqual(changed([now(11)]), [['10', 10]]);
  assert.deepEqual(changed([now(11), other]), [['10', 10]], 'a risk counts from its selection');
  assert.deepEqual(changed([now(10), { ...other, residual: { score: 10 } }]), [['6', 9]]);
  assert.deepEqual(changed([now(10)]), [], 'back at the earlier rating');
  assert.deepEqual(changed([now(10)], { modelId: 'iso-3x3' }), [['10', 10]], 'another risk model');
  ok('entries stay tied to the rating they were made for');
}
{
  const stored = recordDecision(empty, f.threats[1], { ...accept, type: 'treat', measureId: 'MSR-001', role: 'Owner' }, ctx).decisions[10];
  assert.deepEqual(
    (({ type, decidedBy, role, validUntil, measure }) => ({ type, decidedBy, role, validUntil, measure }))(F.decisionForm(stored, ctx)),
    { type: 'treat', decidedBy: 'Head of Finance', role: 'Owner', validUntil: '2027-03-31', measure: 'reg:MSR-001' },
  );
  const limited = F.decisionForm({ ...accept, type: 'restrict', reason: 'No export' }, ctx);
  assert.equal(limited.limits, 'No export');
  assert.equal(limited.reason, '');
  assert.equal(F.decisionForm({ ...accept, validUntil: '2026-12-01' }, ctx).validUntil, '2027-06-27', 'a date in the past is proposed anew');
  ok('changing a decision starts from what is recorded');
}
{
  let b = recordDecision(empty, f.threats[0], { ...accept, validUntil: '2027-02-28' }, ctx);
  b = recordDecision(b, f.threats[1], accept, ctx);
  assert.deepEqual(firstEnd(b, f), { type: 'decision', date: '2027-02-28' });
  // A decision on a risk that is no longer high does not shorten the release.
  const lower = facts({ threats: [threat(6, 10, 7), threat(10, 11, 9)] });
  assert.equal(firstEnd(b, lower).date, '2027-03-31');
  assert.deepEqual(F.otherDecisions(b, lower).map((x) => x.key), ['6']);
  assert.equal(firstEnd(b, { ...lower, today: '2027-04-01' }), null, 'an ended decision sets no date');
  assert.equal(firstEnd(empty, f), null);
  ok('first end of a decision that counts');
}
{
  // A release is due once a decision it rests on has ended.
  let b = recordDecision(recordDecision(empty, f.threats[0], accept, ctx), f.threats[1], accept, ctx);
  b = recordRelease(b, f, { type: 'released', decidedBy: 'Board', nextReview: firstEnd(b, f).date }, ctx);
  assert.equal(releaseStatus(b, f), 'released');
  assert.equal(releaseStatus(b, { ...f, today: '2027-04-01' }), 'due');
  // A later review date does not make the release last longer than its decisions.
  const late = recordRelease(b, f, { type: 'released', decidedBy: 'Board', nextReview: '2027-12-01' }, ctx);
  assert.equal(releaseStatus(late, { ...f, today: '2027-03-31' }), 'released');
  assert.equal(releaseStatus(late, { ...f, today: '2027-04-01' }), 'due');
  ok('a release ends with its decisions');
}
{
  const nav = (b, x = f) => F.navStatus(b, x);
  assert.deepEqual(nav(empty), { state: 'attn', key: 'progress', params: { decided: 0, total: 2 } });
  assert.deepEqual(nav(empty, facts({ threats: [threat(20, 11, 8)] })), { state: 'none', key: 'releaseOpen' });
  assert.deepEqual(nav(empty, facts({ threats: [{ ...threat(20, 11, 8), relevant: null }] })), { state: 'none', key: 'afterRating' });
  let b = recordDecision(recordDecision(empty, f.threats[0], accept, ctx), f.threats[1], accept, ctx);
  assert.deepEqual(nav(b), { state: 'part', p: 75, key: 'releaseOpen' });
  b = recordRelease(b, f, { type: 'released', decidedBy: 'Board', nextReview: '2027-03-31' }, ctx);
  assert.deepEqual(nav(b), { state: 'done', key: 'released', params: { date: '2027-03-31' } });
  assert.equal(nav(b, { ...f, today: '2027-03-31' }).key, 'due');
  assert.equal(nav(b, facts({ modules: { euAiAct: { state: 'done', done: true, result: 'high' }, gdpr: { state: 'done', done: true } } })).key, 'changed');
  // The first end of a decision comes before a later review date.
  assert.equal(nav(recordRelease(b, f, { type: 'released', decidedBy: 'Board', nextReview: '2027-12-01' }, ctx)).params.date, '2027-04-01');
  // An ended decision is open again: this comes first.
  assert.deepEqual(nav(b, { ...f, today: '2027-04-01' }), { state: 'attn', key: 'progress', params: { decided: 0, total: 2 } });
  const no = recordRelease(b, f, { type: 'refused', decidedBy: 'Board', conditions: 'Open' }, ctx);
  assert.equal(nav(no).key, 'refused');
  ok('state in the navigation');
}
console.log('test-freigabe-rules: ok');
