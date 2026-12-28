#!/usr/bin/env node
// Rules of the oversight block (src/oversight/): decisions with an end date, evidence, conditions and
// state of the release, reviews, and what a replaced catalogue does to them.
// Run: node tests/test-oversight-rules.mjs
import assert from 'node:assert/strict';
import { addMonths, isCalendarDate, localToday } from '../src/oversight/dates.js';
import * as S from '../src/oversight/state.js';
import * as D from '../src/oversight/decisions.js';
import * as E from '../src/oversight/evidence.js';
import * as R from '../src/oversight/release.js';
import * as V from '../src/oversight/review.js';

const now = '2026-12-27T10:00:00.000Z';
const ctx = { now, today: '2026-12-27', modelId: 'riskfant-default', version: 'v1.5' };
const level = (n) => (n >= 11 ? 'critical' : n >= 9 ? 'high' : n >= 6 ? 'medium' : 'low');
const panel = (n) => ({ status: n == null ? 'unassessed' : 'assessed', score: n, level: n == null ? null : level(n) });
const threat = (number, inh, res, relevant = true) => ({
  key: String(number), id: `T-${String(number).padStart(3, '0')}`, number, name: `Threat ${number}`,
  relevant, inherent: panel(inh), residual: panel(res), basis: 'implemented',
});
const facts = (over = {}) => ({
  ...ctx,
  threats: [threat(6, 10, 9), threat(10, 11, 9), threat(20, 11, 8), threat(47, null, null, false)],
  measures: [
    { id: 'MSR-001', status: 'implemented', threatKeys: ['10'] },
    { id: 'MSR-002', status: 'verified', verification: { result: 'effective' }, threatKeys: ['6'] },
    { id: 'MSR-003', status: 'planned', threatKeys: ['20'] },
  ],
  modules: { euAiAct: { state: 'done', done: true }, gdpr: { state: 'done', done: true } },
  ...over,
});
const ok = (name) => console.log('  ok', name);

{
  assert.ok(isCalendarDate('2028-02-29'));
  for (const bad of ['2027-02-29', '2027-13-01', '27-01-01', '', null, 20270101]) assert.equal(isCalendarDate(bad), false);
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2026-12-27', 12), '2027-12-27');
  assert.equal(localToday(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  ok('calendar dates');
}
const f = facts();
let b = S.normalizeOversight(undefined);
const input = { type: 'accept', decidedBy: 'Head of Finance', validUntil: '2027-06-30', reason: 'Two-person approval limits the effect.' };
{
  assert.equal(S.hasOversight(b), false);
  assert.deepEqual(D.decisionList(b, f).map((x) => [x.threat.key, x.status]), [['10', 'open'], ['6', 'open']], 'equal residual risk: the higher inherent risk first');
  assert.deepEqual(D.checkDecision(input, ctx), []);
  assert.deepEqual(D.checkDecision({ type: 'treat' }, ctx).map((x) => x.field), ['decidedBy', 'mitigationId', 'validUntil']);
  assert.deepEqual(D.checkDecision({ ...input, validUntil: '2028-01-01' }, ctx), [{ field: 'validUntil', code: 'tooLong' }]);
  assert.deepEqual(D.checkDecision({ ...input, validUntil: ctx.today }, ctx), [{ field: 'validUntil', code: 'past' }]);
  b = D.recordDecision(b, f.threats[1], input, ctx);
  assert.equal(D.decisionStatus(b, f.threats[1], f), 'accept');
  assert.equal(D.decisionStatus(b, f.threats[1], { ...f, today: '2027-07-01' }), 'expired');
  assert.equal(D.decisionStatus(b, threat(10, 11, 10), f), 'superseded');
  assert.equal(D.decisionStatus(b, f.threats[1], { ...f, modelId: 'other' }), 'superseded');
  b = D.recordDecision(b, f.threats[1], { ...input, type: 'restrict' }, ctx);
  assert.equal(b.decisionHistory.length, 1);
  assert.equal(b.decisionHistory[0].endedBy, 'replaced');
  ok('decisions end with their date, value and model');
}
{
  assert.equal(E.evidenceStatus(b, f.measures[0], f), 'open');
  assert.equal(E.evidenceStatus(b, f.measures[1], f), 'effective');
  assert.equal(E.evidenceStatus(b, f.measures[2], f), 'pending');
  const record = { result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 118', validUntil: '2027-12-20' };
  assert.deepEqual(E.checkEvidence(record, ctx), []);
  assert.deepEqual(E.checkEvidence({ ...record, checkedAt: '2026-12-28' }, ctx), [{ field: 'checkedAt', code: 'future' }]);
  const good = E.recordEvidence(b, 'MSR-001', record, ctx);
  assert.equal(E.evidenceStatus(good, f.measures[0], f), 'effective');
  assert.equal(E.evidenceStatus(good, f.measures[0], { ...f, today: '2028-01-01' }), 'expired');
  assert.equal(E.evidenceStatus(E.markForRenewal(good, ['MSR-001', 'MSR-404'], ctx), f.measures[0], f), 'renew');
  const bad = E.recordEvidence(good, 'MSR-001', { ...record, result: 'ineffective' }, ctx);
  assert.equal(E.evidenceRecords(bad, 'MSR-001').length, 2);
  // An ineffective check reopens the measure; the lower residual risk stays unsupported meanwhile.
  const withStatus = (status, more = []) => facts({ measures: [{ ...f.measures[0], status }, ...f.measures.slice(1), ...more] });
  const other = { id: 'MSR-009', status: 'implemented', threatKeys: ['10'] };
  for (const status of ['implemented', 'in_progress', 'open', 'planned']) {
    assert.equal(E.evidenceStatus(bad, withStatus(status).measures[0], f), 'ineffective', status);
    assert.deepEqual(E.unsupportedReductions(bad, withStatus(status, [other])).map((x) => x.key), ['10'], status);
  }
  assert.equal(E.evidenceStatus(bad, withStatus('rejected').measures[0], f), 'inactive');
  assert.deepEqual(E.unsupportedReductions(bad, withStatus('rejected')).map((x) => x.key), ['10']);
  assert.deepEqual(E.unsupportedReductions(bad, withStatus('rejected', [other])), []);
  ok('evidence');
  let all = D.recordDecision(b, f.threats[0], input, ctx);
  const by = (x, y = f) => Object.fromEntries(R.releaseChecks(x, y).map((c) => [c.id, c.ok]));
  assert.equal(R.releaseScope(R.releaseChecks(b, f)), 'blocked');
  assert.deepEqual(by(all), { system: true, threats: true, decisions: true, reductions: true, basis: true, evidence: false, euAiAct: true, gdpr: true, gdprFindings: true, review: true });
  assert.equal(R.releaseScope(R.releaseChecks(all, f)), 'conditional');
  all = E.recordEvidence(all, 'MSR-001', record, ctx);
  assert.equal(R.releaseScope(R.releaseChecks(all, f)), 'free');
  // A lower residual risk counts with the measures in place. Planned ones, or none, allow conditions only.
  for (const basis of ['planned', 'none']) {
    const planned = facts({ threats: f.threats.map((th) => ({ ...th, basis })) });
    assert.equal(by(all, planned).basis, false, basis);
    assert.equal(R.releaseScope(R.releaseChecks(all, planned)), 'conditional', basis);
  }
  const reset = facts({ threats: [threat(6, 9, 9), threat(10, 9, 9)].map((th) => ({ ...th, basis: 'none' })) });
  assert.equal(by(all, reset).basis, true, 'nothing is lowered');
  assert.equal(R.releaseScope(R.releaseChecks(all, facts({ modules: { ...f.modules, system: { done: false } } }))), 'blocked');
  assert.equal(R.releaseScope(R.releaseChecks(all, facts({ modules: { ...f.modules, gdpr: { state: 'attn', done: false } } }))), 'blocked');
  // Completed with open evidence, an open DPIA question or gaps of high priority: with conditions only.
  for (const gdpr of [{ open: 'evidence' }, { open: 'dpia' }, { findings: 2 }])
    assert.equal(R.releaseScope(R.releaseChecks(all, facts({ modules: { ...f.modules, gdpr: { state: 'attn', done: true, ...gdpr } } }))), 'conditional', JSON.stringify(gdpr));
  assert.deepEqual(R.checkRelease({ type: 'released', decidedBy: 'x', nextReview: '2027-06-01' }, { ...ctx, scope: 'conditional' }), [{ field: 'type', code: 'conditional' }]);
  assert.equal(R.proposeNextReview(all, f), '2027-06-27');
  all = R.recordRelease(all, f, { type: 'released', decidedBy: 'Board', nextReview: '2027-06-01' }, ctx);
  assert.equal(R.releaseStatus(all, f), 'released');
  assert.equal(R.releaseStatus(all, { ...f, today: '2027-06-01' }), 'due');
  assert.equal(R.releaseStatus(all, facts({ threats: [threat(6, 10, 8), ...f.threats.slice(1)] })), 'changed');
  // Decisions end on 2027-06-30, the evidence on 2027-12-20: a later review date does not hide that.
  const late = R.recordRelease(all, f, { type: 'released', decidedBy: 'Board', nextReview: '2028-06-01' }, ctx);
  assert.equal(R.releaseStatus(late, { ...f, today: '2027-06-30' }), 'released');
  assert.equal(R.releaseStatus(late, { ...f, today: '2027-07-01' }), 'due');
  const longer = { ...late, decisions: Object.fromEntries(Object.entries(late.decisions).map(([k, d]) => [k, { ...d, validUntil: '2028-12-31' }])) };
  const again = (type) => R.recordRelease(longer, f, { type, decidedBy: 'Board', conditions: 'x', nextReview: '2028-06-01' }, ctx);
  assert.equal(R.releaseStatus(again('released'), { ...f, today: '2027-12-21' }), 'due');
  assert.equal(R.releaseStatus(again('conditional'), { ...f, today: '2027-12-21' }), 'conditional');
  // Released with conditions: the evidence that was asked for does not outdate the release.
  const waiting = R.recordRelease(D.recordDecision(b, f.threats[0], input, ctx), f, { type: 'conditional', decidedBy: 'Board', conditions: 'Evidence by January', nextReview: '2027-06-01' }, ctx);
  const verified = facts({ measures: [{ ...f.measures[0], status: 'verified' }, ...f.measures.slice(1)] });
  assert.equal(R.releaseStatus(waiting, f), 'conditional');
  assert.equal(R.releaseStatus(E.recordEvidence(waiting, 'MSR-001', record, ctx), verified), 'conditional');
  assert.equal(R.releaseStatus(E.recordEvidence(waiting, 'MSR-001', { ...record, result: 'partial' }, ctx), f), 'conditional');
  assert.equal(R.releaseStatus(E.recordEvidence(waiting, 'MSR-001', { ...record, result: 'ineffective' }, ctx), f), 'changed');
  assert.equal(R.releaseStatus(waiting, facts({ threats: [threat(6, 10, 8), ...f.threats.slice(1)] })), 'changed');
  // Once the evidence is there, a release without conditions is possible; partial evidence is not enough.
  const next = { ...ctx, now: '2027-01-10T09:00:00.000Z', today: '2027-01-10' };
  const proven = E.recordEvidence(waiting, 'MSR-001', { ...record, checkedAt: '2027-01-09' }, next);
  assert.equal(R.conditionsMet(waiting, f), false);
  assert.equal(R.conditionsMet(proven, { ...verified, today: next.today }), true);
  assert.equal(R.conditionsMet(E.recordEvidence(waiting, 'MSR-001', { ...record, result: 'partial' }, next), { ...f, today: next.today }), false);
  // Conditions that were set although none was required stay as decided.
  assert.equal(R.conditionsMet(again('conditional'), f), false);
  // A reported change that outdates evidence outdates a release with conditions as well, also after the review.
  let after = V.startReview(proven, { kind: 'tool', items: [{ type: 'evidence', ref: 'MSR-001' }] }, next);
  after = V.completeReview(V.setReviewItem(after, 0, true, next), next);
  assert.equal(R.releaseStatus(after, { ...verified, today: next.today }), 'changed');
  assert.equal(R.releaseStatus(E.recordEvidence(after, 'MSR-001', { ...record, checkedAt: '2027-01-10' }, next), { ...verified, today: next.today }), 'changed');
  // A decision on a risk that is no longer high does not set the date.
  const soon = D.recordDecision(all, threat(20, 11, 9), { ...input, validUntil: '2027-01-31' }, ctx);
  assert.equal(R.proposeNextReview(soon, f), '2027-06-27');
  ok('release belongs to the state it was made for');
  const started = V.startReview(all, { kind: 'tool', items: [{ type: 'assessment', ref: '10', reason: 'group' }, { type: 'evidence', ref: 'MSR-001' }, { type: 'bogus', ref: 'x' }] }, ctx);
  assert.equal(started.review.items.length, 2);
  assert.equal(E.evidenceStatus(started, f.measures[0], f), 'renew');
  assert.equal(R.releaseStatus(started, f), 'changed');
  assert.equal(by(started).review, false);
  assert.equal(V.startReview(started, { kind: 'model', items: [] }, ctx), started);
  assert.equal(V.completeReview(started, ctx), started);
  const done = V.completeReview([0, 1].reduce((x, i) => V.setReviewItem(x, i, true, ctx), started), ctx);
  assert.equal(done.review.completedAt, now);
  assert.equal(by(done).review, true);
  ok('review');
  const moved = D.moveDecisions(D.recordDecision(started, threat(101, 11, 9), input, ctx), (k) => (k === '101' ? '102' : null), ctx);
  assert.deepEqual(Object.keys(moved.decisions), ['102']);
  assert.equal(moved.decisionHistory.filter((x) => x.endedBy === 'catalogue').length, 2);
  assert.deepEqual(moved.review.items.map((x) => x.type), ['evidence']);
  ok('replaced catalogue');
  assert.deepEqual(S.checkOversight(started), []);
  assert.deepEqual(S.normalizeOversight(JSON.parse(JSON.stringify(started))), started);
  ok('stored block reads back unchanged');
}
{
  const hostile = JSON.parse('{"v":1,"decisions":{"__proto__":{"type":"accept"},"10":{"type":"accept","decidedBy":"x","validUntil":"2027-02-30","score":9}},"evidence":{"MSR-001":7},"release":[],"review":{"kind":"tool","startedAt":"never"},"extra":1}');
  const clean = S.normalizeOversight(hostile);
  assert.deepEqual(clean, S.emptyOversight());
  assert.equal(S.checkOversight(hostile).length >= 5, true);
  for (const raw of [null, 5, 'x', [], { decisions: [] }]) assert.doesNotThrow(() => S.normalizeOversight(raw));
  ok('damaged blocks are cleaned on reading and refused in files');
}
console.log('Oversight rules: ok');
