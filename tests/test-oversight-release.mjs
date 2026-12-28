#!/usr/bin/env node
// A release holds what it rests on: which later events end it, which fulfil it, when it falls due, and
// what its note says about its day whatever is entered afterwards.
// Run: node tests/test-oversight-release.mjs
import assert from 'node:assert/strict';
import * as D from '../src/oversight/decisions.js';
import { legalAnswers } from '../src/oversight/digest.js';
import * as E from '../src/oversight/evidence.js';
import * as R from '../src/oversight/release.js';
import * as V from '../src/oversight/review.js';
import { beginReview } from '../src/oversight/review-rules.js';
import { recordedState } from '../src/oversight/recorded.js';
import { nextStep, pathCards, releaseState } from '../src/oversight/next-step.js';
import { emptyOversight } from '../src/oversight/state.js';

const ctx = { now: '2026-12-27T10:00:00.000Z', today: '2026-12-27', modelId: 'riskfant-default', version: 'v1.5', catalogue: '2026.12.23.1' };
const later = { ...ctx, now: '2027-01-10T10:00:00.000Z', today: '2027-01-10' };
const level = (n) => (n <= 5 ? 'low' : n <= 8 ? 'medium' : n <= 10 ? 'high' : 'critical');
const panel = (score) => ({ status: 'assessed', score, level: level(score), label: level(score) });
const threat = (number, inherent, residual) => ({ key: String(number), number, name: `Threat ${number}`, relevant: true, inherent: panel(inherent), residual: panel(residual), basis: 'implemented' });
const measure = (id, keys, status = 'implemented', verification = null) => ({ id, title: id, status, verification, threatKeys: keys });
const done = (over = {}) => ({ state: 'done', done: true, result: 'limited', answers: 'a', ...over });
const facts = (over = {}) => ({ ...ctx, threats: [threat(6, 10, 9), threat(10, 11, 5)], measures: [measure('M1', ['6'])], modules: { euAiAct: done(), gdpr: done({ result: '' }) }, ...over });
const accept = { type: 'accept', decidedBy: 'Head of Finance', validUntil: '2027-06-30', reason: 'Limited effect' };
const check = (result, over = {}) => ({ result, method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', validUntil: '2027-12-20', ...over });
const release = { type: 'released', decidedBy: 'Board', nextReview: '2027-06-27' };
const ok = (name) => console.log('  ok', name);

const f = facts();
const decided = D.recordDecision(emptyOversight(), f.threats[0], accept, ctx);
const proven = E.recordEvidence(decided, 'M1', check('effective'), ctx);
const free = R.recordRelease(proven, f, release, ctx);
assert.equal(R.releaseStatus(free, f), 'released');
const status = (block, over) => R.releaseStatus(block, facts(over));

{
  // The legal checks: another class or another answer ends the release, a prohibited practice bars it.
  assert.equal(status(free, { modules: { euAiAct: done({ result: 'high' }), gdpr: done({ result: '' }) } }), 'changed');
  assert.equal(status(free, { modules: { euAiAct: done(), gdpr: done({ result: '', answers: 'b' }) } }), 'changed');
  // So does another answer in the system profile: the release is for the system as it was described.
  assert.equal(status(free, { modules: { ...facts().modules, system: done({ answers: 'other users' }) } }), 'changed');
  // The day of the last evaluation moves on by itself, an answer does not.
  const doc = (over) => ({ euAiAct: { answers: { A0: 'yes', E2: ['none'] }, productLawContext: { asOfDate: '2026-12-27', legalLayer: 'x', relationship: null, ...over } }, gdpr: { answers: { 'scope-1': 'yes' } } });
  assert.deepEqual(legalAnswers(doc()), legalAnswers(doc({ asOfDate: '2027-02-09', legalLayer: 'y' })));
  assert.notDeepEqual(legalAnswers(doc()), legalAnswers(doc({ relationship: 'product' })));
  const profile = (over) => legalAnswers({ project: { systemProfile: { arch: ['rag', 'llm'], users: ['employees'], rulesVersion: '1', ...over } } }).system;
  assert.equal(profile(), profile({ arch: ['llm', 'rag'], rulesVersion: '2' }));
  assert.notEqual(profile(), profile({ users: ['employees', 'minors'] }));
  const barred = facts({ modules: { euAiAct: done({ result: 'prohibited' }), gdpr: done() } });
  assert.equal(R.releaseScope(R.releaseChecks(proven, barred)), 'blocked');
  // It comes before an overdue duty, which such a system always has.
  assert.equal(nextStep(proven, barred, [{ module: 'euAiAct', stage: 'overdue', priority: 1, text: 'x', label: 'x', route: 'x' }]).code, 'prohibited');
  const refused = R.recordRelease(proven, barred, { type: 'refused', decidedBy: 'Board', conditions: 'Prohibited' }, ctx);
  assert.equal(nextStep(refused, barred).code, 'refused');
  assert.equal(releaseState(refused, barred), 'refused');
  // Classified as prohibited after the release: it is void and not a release to renew.
  assert.equal(releaseState(free, barred), 'barred');
  assert.equal(nextStep(free, barred).code, 'prohibited');
  ok('legal checks');
}
{
  // The areas that changed since the release are named, all of them and only those.
  const areas = (block, over = {}) => R.changedAreas(block, facts(over));
  const modules = facts().modules;
  assert.deepEqual(areas(free), []);
  assert.deepEqual(areas(free, { modules: { ...modules, gdpr: done({ result: '', answers: 'b' }), system: done({ answers: 'x' }) } }), ['system', 'gdpr']);
  assert.deepEqual(areas(free, { threats: [threat(6, 10, 9), threat(10, 11, 6)] }), ['ratings']);
  assert.deepEqual(areas(free, { measures: [measure('M1', ['6'], 'in_progress')] }), ['measures']);
  assert.deepEqual(areas(E.recordEvidence(free, 'M1', check('partial'), later)), ['evidence']);
  const running = beginReview(free, { kind: 'tool', option: '', note: 'x', items: [] }, later);
  assert.deepEqual(areas(running), ['review']);
  assert.deepEqual(areas({ ...free, release: { ...free.release, basis: { ...free.release.basis, parts: {} } } }), []);
  ok('changed areas');
}
{
  // Work a completed check leaves open: only with conditions. Done later, it is no change of the release.
  const open = (over) => facts({ modules: { ...facts().modules, ...over } });
  const scope = (x) => R.releaseScope(R.releaseChecks(proven, x));
  const duties = open({ euAiAct: done({ open: 'duties' }) });
  const papers = open({ gdpr: done({ state: 'attn', result: '', open: 'evidence' }) });
  for (const x of [duties, papers]) {
    assert.equal(scope(x), 'conditional');
    const block = R.recordRelease(proven, x, { ...release, type: 'conditional', conditions: 'Finish it' }, ctx);
    assert.equal(R.releaseStatus(block, x), 'conditional');
    assert.equal(R.releaseStatus(block, f), 'conditional');
    assert.equal(R.conditionsMet(block, f), true);
  }
  // Open again after a release without conditions: a duty ends it, missing evidence of the check is a change.
  assert.equal(R.releaseStatus(free, duties), 'due');
  assert.equal(releaseState(free, duties), 'dutyOpen');
  const duty = { module: 'euAiAct', stage: 'duties', priority: 1, text: 'x', label: 'x', route: 'x' };
  assert.equal(nextStep(free, duties, [duty]).stage, 'duties');
  assert.equal(R.releaseStatus(free, papers), 'changed');
  assert.deepEqual(R.changedAreas(free, papers), ['gdpr']);
  // An applicable duty does not hide a check that was not started, nor the release.
  assert.equal(nextStep(proven, open({ euAiAct: done({ open: 'duties' }), gdpr: { state: 'none', done: false } }), [duty]).stage, 'legal');
  assert.equal(nextStep(proven, duties, [duty]).stage, 'release');
  ok('open work of a completed check');
}
{
  // Evidence that arrives or is renewed in time does not end a release; a weaker result does.
  const open = facts({ measures: [measure('M1', ['6']), measure('M2', ['10'])] });
  const early = R.recordRelease(proven, open, release, ctx);
  assert.equal(R.releaseStatus(early, open), 'released');
  assert.equal(nextStep(early, open).stage, 'evidence');
  const more = E.recordEvidence(early, 'M2', check('effective'), later);
  assert.equal(R.releaseStatus(more, { ...open, measures: [open.measures[0], measure('M2', ['10'], 'verified')] }), 'released');
  assert.equal(R.releaseStatus(E.recordEvidence(early, 'M1', check('effective', { checkedAt: '2027-01-05' }), later), open), 'released');
  for (const result of ['partial', 'ineffective']) assert.equal(R.releaseStatus(E.recordEvidence(early, 'M2', check(result), later), open), 'changed', result);
  // Progress of a further measure is none either, a measure worked on again is a change.
  const planned = facts({ measures: [measure('M1', ['6']), measure('M3', ['6'], 'open')] });
  const plan = R.recordRelease(proven, planned, release, ctx);
  assert.equal(R.releaseStatus(plan, { ...planned, measures: [planned.measures[0], measure('M3', ['6'], 'in_progress')] }), 'released');
  assert.equal(status(free, { measures: [measure('M1', ['6'], 'in_progress')] }), 'changed');
  // The planned measure is put in place: progress, not evidence that has run out.
  const built = { ...planned, measures: [planned.measures[0], measure('M3', ['6'])] };
  assert.equal(R.releaseStatus(plan, built), 'released');
  assert.equal(R.releaseDueOn(plan, built), '2027-06-27');
  assert.equal(nextStep(plan, built).stage, 'evidence');
  // A refusal waits for any progress.
  const no = R.recordRelease(decided, f, { type: 'refused', decidedBy: 'Board', conditions: 'No evidence' }, ctx);
  assert.equal(R.releaseChanged(no, f), false);
  assert.equal(R.releaseChanged(E.recordEvidence(no, 'M1', check('effective'), later), f), true);
  ok('evidence and progress after the release');
}
{
  // A measure verified before evidence records existed is due for renewal after a reported change.
  const old = facts({ measures: [measure('M1', ['6'], 'verified', { result: 'effective' })] });
  const kept = R.recordRelease(decided, old, release, ctx);
  assert.equal(R.releaseStatus(kept, old), 'released');
  const items = [{ type: 'evidence', ref: 'M1' }];
  const review = (excluded) => beginReview(kept, { kind: 'model', items, excluded }, later);
  const outdated = review({});
  assert.equal(E.evidenceStatus(outdated, old.measures[0], old), 'renew');
  assert.equal(E.renewalDue(outdated, 'M1'), '2027-01-10');
  assert.equal(E.earliestCheck(outdated, 'M1'), '2027-01-10');
  // A check between the change and its report counts.
  const known = V.startReview(proven, { kind: 'model', changedAt: '2027-01-08', items }, later);
  assert.equal(E.earliestCheck(known, 'M1'), '2027-01-08');
  // The day depends on the time zone of the reader, the fingerprint does not.
  assert.equal(E.reportedChanges(outdated).get('M1').startedAt, later.now);
  const closed = V.completeReview(V.setReviewItem(outdated, 0, true, later), later);
  assert.equal(R.releaseStatus(closed, old), 'changed');
  assert.equal(R.releaseScope(R.releaseChecks(closed, old)), 'conditional');
  // A point that was taken out keeps its evidence, and the card counts it as little as the review does.
  const out = review({ 'evidence:M1': 'Not affected' });
  assert.equal(E.evidenceStatus(out, old.measures[0], old), 'effective');
  assert.deepEqual(V.reviewProgress(out.review), { total: 0, done: 0, open: 0 });
  assert.equal(pathCards(out, old)[2].params.total, 0);
  ok('confirmation without a record');
}
{
  // Only a check from after the change or the failed check settles it.
  const renewed = E.markForRenewal(proven, ['M1'], later);
  const error = (block, checkedAt) => E.checkEvidence(check('effective', { checkedAt }), { today: '2027-02-01', earliest: E.earliestCheck(block, 'M1') });
  assert.deepEqual(error(renewed, '2026-06-01'), [{ field: 'checkedAt', code: 'outdated' }], 'before the check it replaces');
  assert.deepEqual(error(renewed, '2027-01-05'), []);
  const reported = V.startReview(proven, { kind: 'model', changedAt: '2027-01-08', items: [{ type: 'evidence', ref: 'M1' }] }, later);
  assert.deepEqual(error(reported, '2027-01-07'), [{ field: 'checkedAt', code: 'outdated' }]);
  assert.deepEqual(error(reported, '2027-01-08'), []);
  const failed = E.recordEvidence(proven, 'M1', check('ineffective', { checkedAt: '2027-01-08' }), later);
  assert.deepEqual(error(failed, '2027-01-07'), [{ field: 'checkedAt', code: 'outdated' }]);
  assert.deepEqual(error(emptyOversight(), '2025-01-01'), []);
  ok('date of a new check');
}
{
  // A new rating settles a measure without effect when another measure is in place.
  const two = (residual, status = 'in_progress') => facts({ threats: [threat(6, 11, residual)], measures: [measure('A', ['6']), measure('B', ['6'], status)] });
  const block = E.recordEvidence(E.recordEvidence(emptyOversight(), 'A', check('effective'), ctx), 'B', check('ineffective'), { ...ctx, scores: { 6: 5 } });
  assert.equal(E.unsupportedReductions(block, two(5)).length, 1);
  assert.equal(E.unsupportedReductions(block, two(8)).length, 0);
  assert.equal(E.unsupportedReductions(block, two(4)).length, 1);
  const alone = facts({ threats: [threat(6, 11, 8)], measures: [measure('B', ['6'], 'in_progress')] });
  assert.equal(E.unsupportedReductions(block, alone).length, 1, 'nothing else lowers the risk');
  // A threat linked after the failed check: its lower rating rests on the other measure.
  const linked = facts({ threats: [threat(6, 11, 11), threat(5, 12, 9)], measures: [measure('A', ['5']), measure('B', ['6', '5'], 'open')] });
  assert.equal(E.unsupportedReductions(block, linked).length, 0);
  ok('new rating after a failed check');
}
{
  // The further measure of a decision is given up or gone: the risk is open again.
  const treat = (measures) => {
    const x = facts({ measures });
    return D.decisionStatus(D.recordDecision(emptyOversight(), x.threats[0], { type: 'treat', decidedBy: 'IT', validUntil: '2027-06-30', measureId: 'M3' }, ctx), x.threats[0], x);
  };
  assert.equal(treat([measure('M3', ['6'], 'in_progress')]), 'treat');
  for (const s of ['rejected', 'deferred', 'risk_accepted']) assert.equal(treat([measure('M3', ['6'], s)]), 'abandoned', s);
  assert.equal(treat([]), 'abandoned');
  ok('further measure given up');
}
{
  // The day on which it falls due, and the proposal, follow the first end of what it rests on.
  const short = E.recordEvidence(decided, 'M1', check('effective', { validUntil: '2027-01-31' }), ctx);
  assert.deepEqual(R.firstEnd(short, f), { type: 'evidence', date: '2027-01-31' });
  assert.equal(R.proposeNextReview(short, f), '2027-01-31');
  const block = R.recordRelease(short, f, release, ctx);
  assert.equal(R.releaseDueOn(block, f), '2027-02-01');
  assert.equal(pathCards(block, f)[2].params.date, '2027-02-01');
  assert.equal(nextStep(block, f).params.date, '2027-02-01');
  assert.equal(status(block, { today: '2027-01-31' }), 'released');
  assert.equal(status(block, { today: '2027-02-01' }), 'due');
  // With conditions, missing evidence is part of it; the decision still ends it.
  const waiting = R.recordRelease(decided, f, { ...release, type: 'conditional', conditions: 'Evidence', nextReview: '2027-12-01' }, ctx);
  assert.equal(R.releaseDueOn(waiting, f), '2027-07-01');
  for (const nextReview of ['20270-01-06', '2027-02-30', '']) assert.deepEqual(R.checkRelease({ ...release, nextReview }, { today: ctx.today, scope: 'free' }), [{ field: 'nextReview', code: 'required' }], nextReview);
  ok('due date');
}
{
  // The portfolio reads the same day from the stored block, without the state of the checks.
  const short = E.recordEvidence(decided, 'M1', check('effective', { validUntil: '2027-01-31' }), ctx);
  const recorded = R.recordRelease(short, f, release, ctx);
  const stored = (block, today) => recordedState(JSON.parse(JSON.stringify(block)), today);
  assert.deepEqual(stored(recorded, '2027-01-31'), { release: { type: 'released', decidedAt: ctx.now, dueOn: '2027-02-01', due: false }, review: null });
  assert.equal(stored(recorded, '2027-02-01').release.due, true);
  assert.equal(stored(recorded, ctx.today).release.dueOn, R.releaseDueOn(recorded, f));
  // Renewed evidence moves the day, a refusal has none, and a running review is named.
  const renewed = E.recordEvidence(recorded, 'M1', check('effective', { checkedAt: '2027-01-05' }), later);
  assert.equal(stored(renewed, later.today).release.dueOn, R.releaseDueOn(renewed, f));
  const no = R.recordRelease(proven, f, { type: 'refused', decidedBy: 'Board', conditions: 'No test' }, ctx);
  assert.deepEqual(stored(no, '2030-01-01').release, { type: 'refused', decidedAt: ctx.now, dueOn: '', due: false });
  const running = beginReview(free, { kind: 'tool', option: '', note: 'x', items: [{ type: 'legal', ref: 'gdpr.processors', reason: 'legal', params: {} }] }, later);
  assert.deepEqual(stored(running, later.today).review, { open: 1 });
  assert.deepEqual(stored(null, ctx.today), { release: null, review: null });
  ok('recorded state for the portfolio');
}
{
  // Another person decides anew with the same kind, date and value: the release rests on another decision.
  const successor = D.recordDecision(free, f.threats[0], { ...accept, decidedBy: 'Successor', reason: 'Other' }, later);
  assert.equal(R.releaseStatus(successor, f), 'changed');
  assert.equal(successor.release.basis.decisions[0].decision.decidedBy, 'Head of Finance');
  assert.deepEqual(successor.release.basis.decisions.map((x) => [x.key, x.score, x.status]), [['6', 9, 'accept']]);
  assert.equal(successor.release.basis.catalogue, ctx.catalogue);
  // Conditions that nothing required are not "met" by later evidence.
  const strict = R.recordRelease(decided, facts({ measures: [measure('M1', ['6'], 'verified', { result: 'effective' })] }), { ...release, type: 'conditional', conditions: 'Quarterly report' }, ctx);
  const after = E.recordEvidence(strict, 'M1', check('effective', { checkedAt: '2027-01-09' }), later);
  assert.equal(R.conditionsMet(after, facts({ ...later, measures: [measure('M1', ['6'], 'verified', { result: 'effective' })] })), false);
  ok('what the release keeps');
}
console.log('Release and what it rests on: ok');
