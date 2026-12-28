#!/usr/bin/env node
// The next step of the system overview (src/oversight/next-step.js): one step across all areas, chosen
// by an open ranking, and the state of the three cards below the module cards.
// Run: node tests/test-uebersicht-next-step.mjs
import assert from 'node:assert/strict';
import { recordDecision } from '../src/oversight/decisions.js';
import { recordEvidence } from '../src/oversight/evidence.js';
import { recordRelease, releaseChecks, releaseScope } from '../src/oversight/release.js';
import { completeReview, setReviewItem, startReview } from '../src/oversight/review.js';
import { emptyOversight } from '../src/oversight/state.js';
import { STAGES, nextStep, pathCards, releaseState } from '../src/oversight/next-step.js';

const now = '2026-12-27T10:00:00.000Z';
const ctx = { now, today: '2026-12-27', modelId: 'riskfant-default', version: 'v1.5' };
const ok = (name) => console.log('  ok', name);

// ── Building blocks of a state ─────────────────────────────────────────────
const LEVELS = { 11: 'critical', 10: 'high', 9: 'high', 8: 'medium', 5: 'low' };
const panel = (n) => ({ status: n == null ? 'unassessed' : 'assessed', score: n, level: n == null ? null : LEVELS[n] });
const threat = (number, inherent, residual, relevant = true) => ({
  key: String(number), id: `T-${number}`, number, name: `Threat ${number}`, relevant, inherent: panel(inherent), residual: panel(residual), basis: 'implemented',
});
const measure = (id, threatKeys, status = 'implemented') => ({ id, title: `Measure ${id}`, status, verification: null, threatKeys });
const module = (done) => ({ state: done ? 'done' : 'part', done });
const proposal = (over) => ({ module: 'euAiAct', priority: 4, text: 'Text', label: 'Label', route: 'route', ...over });
const check = (result = 'effective') => ({ result, method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', validUntil: '2027-12-20' });
const accept = { type: 'accept', decidedBy: 'Head of Finance', validUntil: '2027-06-30', reason: 'Limited effect' };
const release = { type: 'released', decidedBy: 'Board', nextReview: '2027-06-27' };

/** A state in which exactly the named stages have something open. */
function state(open = [], { releaseInput = release } = {}) {
  const has = (id) => open.includes(id);
  const facts = {
    ...ctx,
    threats: [threat(1, 10, 9), threat(2, 9, 5), threat(3, null, null, false)],
    measures: [measure('MSR-001', ['1'])],
    modules: { euAiAct: module(true), gdpr: module(true) },
  };
  const proposals = [];
  let block = recordDecision(emptyOversight(), facts.threats[0], accept, ctx);
  block = recordEvidence(block, 'MSR-001', check(), ctx);
  if (has('details')) proposals.push(proposal({ module: 'system', stage: 'details', route: 'system' }));
  if (has('assessment')) {
    facts.threats.push(threat(4, null, null, null));
    proposals.push(proposal({ module: 'threatAnalysis', stage: 'assessment', priority: 2, route: 'risiko/bedrohungen' }));
  }
  if (has('ineffective')) {
    facts.measures.push(measure('MSR-002', ['2']));
    block = recordEvidence(block, 'MSR-002', check('ineffective'), ctx);
  }
  if (has('review')) block = startReview(block, { kind: 'tool', items: [{ type: 'assessment', ref: '1' }] }, ctx);
  if (has('decision')) facts.threats.push(threat(5, 11, 9));
  if (has('overdue')) proposals.push(proposal({ module: 'threatAnalysis', stage: 'overdue', priority: 3, route: 'massnahmen' }));
  if (has('prohibited')) facts.modules.euAiAct.result = 'prohibited';
  if (has('legal')) {
    facts.modules.gdpr = module(false);
    proposals.push(proposal({ module: 'dsgvo', priority: 3, route: 'dsgvo/bewertung' }));
  }
  if (has('rating')) {
    facts.threats.push(threat(6, 11, 9));
    facts.measures.push(measure('MSR-006', ['6'], 'verified'));
    block = recordEvidence(block, 'MSR-006', check(), ctx);
    block = recordDecision(block, facts.threats.at(-1), { type: 'treat', decidedBy: 'IT', validUntil: '2027-06-30', measureId: 'MSR-006' }, ctx);
  }
  if (has('evidence')) facts.measures.push(measure('MSR-003', ['2']));
  if (has('duties')) proposals.push(proposal({ priority: 4, route: 'kivo/pflichten' }));
  if (has('baseline')) proposals.push(proposal({ module: 'threatAnalysis', stage: 'baseline', priority: 8, route: 'risiko/vergleich' }));
  if (!has('release')) block = recordRelease(block, facts, releaseInput, ctx);
  return { block, facts, proposals };
}
const step = (s) => nextStep(s.block, s.facts, s.proposals);

// ── The ranking ────────────────────────────────────────────────────────────
const RANKING = ['prohibited', 'details', 'assessment', 'ineffective', 'review', 'decision', 'overdue', 'legal', 'rating', 'release', 'evidence', 'duties', 'baseline', 'report'];
{
  assert.deepEqual(STAGES.map((x) => x.id), RANKING);
  assert.equal(step(state()).stage, 'report');
  ok('the ranking is an open table and ends with the report');
}
{
  const open = RANKING.slice(0, -1);
  for (let mask = 0; mask < 2 ** open.length; mask += 1) {
    const active = open.filter((_, i) => mask & (1 << i));
    const s = state(active);
    const got = step(s);
    assert.equal(got.stage, active[0] || 'report', `open: ${active.join(', ') || 'nothing'}`);
    assert.ok(got.route, 'every step leads somewhere');
    const checks = releaseChecks(s.block, s.facts);
    if (got.stage === 'report') assert.equal(checks.find((c) => c.id === 'decisions').ok, true);
    // The step to the release is only offered once nothing blocks it.
    if (RANKING.indexOf(got.stage) >= RANKING.indexOf('release')) assert.notEqual(releaseScope(checks), 'blocked');
  }
  ok('every combination of open stages leads to the most urgent one');
}

// ── Wording of the stages ──────────────────────────────────────────────────
const pickStep = (s) => { const { stage, code, params, route } = step(s); return { stage, code, params, route }; };
{
  assert.deepEqual(step(state(['details'])), { stage: 'details', module: 'system', text: 'Text', label: 'Label', route: 'system' });
  const s = state(['assessment']);
  assert.equal(step(s).route, 'risiko/bedrohungen');
  assert.equal(step(s).module, 'threatAnalysis');
  // Open ratings count even when the module could not name its step.
  assert.deepEqual(pickStep({ ...s, proposals: [] }), { stage: 'assessment', code: 'assessment', params: { n: 1 }, route: 'risiko/bedrohungen' });
  s.facts.threats[3] = threat(4, 9, null);
  assert.equal(step({ ...s, proposals: [] }).stage, 'assessment');
  // A legal check that was started while no threat was looked at is finished first.
  const legalOnly = state(['assessment', 'legal']);
  legalOnly.facts.threats = [threat(1, null, null, null)];
  assert.deepEqual([step(legalOnly).stage, step(legalOnly).route], ['legal', 'dsgvo/bewertung']);
  legalOnly.facts.modules.euAiAct = { state: 'none', done: false };
  legalOnly.proposals.push(proposal({ priority: 2, route: 'kivo/einstufung' }));
  assert.equal(step(legalOnly).route, 'dsgvo/bewertung');
  legalOnly.facts.modules.gdpr = module(true);
  assert.equal(step(legalOnly).stage, 'assessment');
  ok('assessment');
}
{
  const s = state(['ineffective']);
  assert.deepEqual(pickStep(s), { stage: 'ineffective', code: 'ineffective', params: { n: 1, title: 'Measure MSR-002' }, route: 'massnahmen?m=MSR-002' });
  s.facts.measures.push(measure('MSR 4&', ['1']));
  s.block = recordEvidence(s.block, 'MSR 4&', check('ineffective'), ctx);
  // The measure behind the highest residual risk comes first.
  assert.deepEqual(pickStep(s).params, { n: 2, title: 'Measure MSR 4&' });
  assert.equal(step(s).route, 'massnahmen?m=MSR%204%26');
  // Reopened, or given up without another measure in place: the residual risk still rests on it.
  for (const status of ['in_progress', 'rejected']) {
    const gone = state(['ineffective']);
    gone.facts.measures[1].status = status;
    assert.deepEqual([step(gone).stage, step(gone).route], ['ineffective', 'massnahmen?m=MSR-002'], status);
  }
  // Without a lowered residual risk nothing rests on the measure.
  const flat = state(['ineffective']);
  flat.facts.threats[1] = threat(2, 5, 5);
  assert.notEqual(step(flat).stage, 'ineffective');
  ok('ineffective measure');
}
{
  const s = state(['review']);
  assert.deepEqual(pickStep(s), { stage: 'review', code: 'review', params: { n: 1 }, route: 'ueberpruefung' });
  s.block = setReviewItem(s.block, 0, true, ctx);
  assert.deepEqual(pickStep(s), { stage: 'review', code: 'reviewComplete', params: {}, route: 'ueberpruefung' });
  s.block = completeReview(s.block, ctx);
  assert.notEqual(step(s).stage, 'review');
  ok('a review counts until it is completed');
}
{
  const s = state(['decision']);
  assert.deepEqual(pickStep(s), { stage: 'decision', code: 'decision', params: { n: 1, level: 'high' }, route: 'freigabe?t=5' });
  s.facts.threats.push(threat(6, 11, 11));
  assert.deepEqual(pickStep(s), { stage: 'decision', code: 'decision', params: { n: 2, level: 'mixed' }, route: 'freigabe?t=6' });
  s.facts.threats.splice(3, 1);
  assert.equal(pickStep(s).params.level, 'critical');
  const later = state();
  later.facts.today = '2027-07-01';
  assert.deepEqual(pickStep(later), { stage: 'decision', code: 'decisionExpired', params: { n: 1, level: 'high' }, route: 'freigabe?t=1' });
  const changed = state();
  changed.facts.threats[0] = threat(1, 11, 10);
  assert.equal(pickStep(changed).code, 'decisionSuperseded');
  const model = state();
  model.facts.modelId = 'iso-3x3';
  assert.equal(pickStep(model).code, 'decisionSuperseded');
  // Different reasons at once: the general wording.
  changed.facts.threats.push(threat(5, 11, 9));
  assert.equal(pickStep(changed).code, 'decision');
  ok('decision: new, expired and superseded');
}
{
  const s = state(['overdue', 'legal']);
  assert.equal(step(s).route, 'massnahmen');
  // Priority 1 of a module means urgent, also without a stage.
  const duty = state(['legal']);
  duty.proposals.unshift(proposal({ priority: 1, route: 'kivo/pflichten?o=x' }));
  assert.equal(step(duty).stage, 'overdue');
  assert.equal(step(duty).route, 'kivo/pflichten?o=x');
  ok('overdue measures and duties');
}
{
  const s = state();
  s.facts.modules = { euAiAct: module(false), gdpr: module(false) };
  s.block.release = null;
  assert.deepEqual(pickStep(s), { stage: 'legal', code: 'euAiAct', params: {}, route: 'kivo/einstufung' });
  s.facts.modules.euAiAct = module(true);
  assert.deepEqual(pickStep(s), { stage: 'legal', code: 'gdpr', params: {}, route: 'dsgvo/bericht' });
  // A module that is not done never sends the user to its export.
  s.proposals = [proposal({ module: 'dsgvo', priority: 9, route: 'dsgvo/bericht?exp=1' })];
  assert.equal(step(s).code, 'gdpr');
  // The more urgent module first.
  s.facts.modules.euAiAct = module(false);
  s.proposals = [proposal({ priority: 3, route: 'kivo' }), proposal({ module: 'dsgvo', priority: 2, route: 'dsgvo' })];
  assert.equal(step(s).route, 'dsgvo');
  ok('legal modules');
}
{
  const s = state(['release']);
  assert.deepEqual(pickStep(s), { stage: 'release', code: 'release', params: {}, route: 'freigabe?tab=release' });
  const partly = state(['release', 'evidence']);
  partly.facts.measures[1].threatKeys = ['1'];
  assert.equal(step(partly).code, 'releaseConditional');
  // Released with conditions: open evidence is the next step, and once it is there the release without any.
  const waiting = state(['release', 'evidence']);
  waiting.facts.measures[1].threatKeys = ['1'];
  waiting.block = recordRelease(waiting.block, waiting.facts, { ...release, type: 'conditional', conditions: 'Evidence' }, ctx);
  assert.equal(step(waiting).stage, 'evidence');
  waiting.block = recordEvidence(waiting.block, 'MSR-003', check(), { now: '2026-12-28T09:00:00.000Z' });
  waiting.facts.measures[1].status = 'verified';
  assert.deepEqual(pickStep(waiting), { stage: 'release', code: 'releaseFree', params: {}, route: 'freigabe?tab=release' });
  assert.equal(releaseState(waiting.block, waiting.facts), 'conditional');
  const changed = state();
  changed.facts.threats[1] = threat(2, 9, 8);
  assert.deepEqual(pickStep(changed), { stage: 'release', code: 'releaseChanged', params: {}, route: 'freigabe?tab=release' });
  const due = state();
  due.facts.today = '2027-06-27';
  assert.deepEqual(pickStep(due), { stage: 'release', code: 'releaseDue', params: {}, route: 'ueberpruefung' });
  // A review from before the date does not replace the one that is due.
  const early = state();
  early.block = completeReview(startReview(early.block, { kind: 'model', items: [] }, ctx), ctx);
  early.facts.today = '2027-06-27';
  assert.equal(step(early).code, 'releaseDue');
  // The review of the due date is done: only the release is left.
  due.block = completeReview(startReview(due.block, { kind: 'model', items: [] }, { now: '2027-06-28T09:00:00.000Z', today: '2027-06-28' }), { now: '2027-06-28T09:30:00.000Z' });
  due.facts.today = '2027-06-28';
  assert.deepEqual(pickStep(due), { stage: 'release', code: 'releaseReviewed', params: {}, route: 'freigabe?tab=release' });
  assert.equal(releaseState(due.block, due.facts), 'due');
  // The release can end before the review date. Head and step then name what ran out.
  const lapsed = state([], { releaseInput: { ...release, nextReview: '2027-12-01' } });
  lapsed.block.evidence['MSR-001'][0].validUntil = '2027-03-31';
  lapsed.facts.today = '2027-04-01';
  assert.deepEqual(pickStep(lapsed), { stage: 'evidence', code: 'evidenceExpired', params: { n: 1 }, route: 'massnahmen?nachweis=due' });
  assert.equal(releaseState(lapsed.block, lapsed.facts), 'evidenceEnded');
  // Decision and evidence both ran out: the decision comes first.
  lapsed.facts.today = '2027-07-01';
  assert.equal(step(lapsed).code, 'decisionExpired');
  assert.equal(releaseState(lapsed.block, lapsed.facts), 'decisionEnded');
  // On the review date itself the review is due, and an expired decision still comes before it.
  lapsed.facts.today = '2027-12-01';
  assert.equal(releaseState(lapsed.block, lapsed.facts), 'due');
  assert.equal(step(lapsed).code, 'decisionExpired');
  for (const [s2, expected] of [[state(), 'released'], [state(['release']), 'none'], [changed, 'changed']]) assert.equal(releaseState(s2.block, s2.facts), expected);
  const refused = state([], { releaseInput: { type: 'refused', decidedBy: 'Board', conditions: 'No test' } });
  assert.deepEqual(pickStep(refused), { stage: 'release', code: 'refused', params: {}, route: 'freigabe?tab=release' });
  refused.facts.threats[1] = threat(2, 9, 8);
  assert.equal(step(refused).code, 'refusedChanged');
  ok('release: missing, conditional, changed, due, reviewed and refused');
}
{
  const s = state(['evidence']);
  assert.deepEqual(pickStep(s), { stage: 'evidence', code: 'evidence', params: { n: 1 }, route: 'massnahmen?nachweis=unproven' });
  // A check from before a change, or one past its date, has to be repeated.
  const renew = state();
  renew.block = startReview(renew.block, { kind: 'tool', items: [{ type: 'evidence', ref: 'MSR-001' }] }, ctx);
  renew.block = completeReview(setReviewItem(renew.block, 0, true, ctx), ctx);
  renew.block = recordRelease(renew.block, renew.facts, release, ctx);
  assert.equal(step(renew).stage, 'evidence');
  const old = state();
  old.block.evidence['MSR-001'][0].validUntil = '2026-12-26';
  assert.equal(step(old).code, 'evidenceExpired');
  // Missing and expired evidence at once: the general wording.
  old.facts.measures.push(measure('MSR-003', ['2']));
  old.block = recordRelease(old.block, old.facts, { ...release, type: 'conditional', conditions: 'Evidence' }, ctx);
  assert.deepEqual(pickStep(old).code, 'evidence');
  // A valid check with a partial result is a check: nothing is missing.
  s.block = recordRelease(recordEvidence(s.block, 'MSR-003', check('partial'), ctx), s.facts, release, ctx);
  assert.equal(step(s).stage, 'report');
  // A measure past its date still waits for its check: the module names it, and it does not count as overdue.
  const late = state(['evidence']);
  late.proposals.push(proposal({ module: 'threatAnalysis', stage: 'evidence', priority: 4, route: 'massnahmen', text: 'Check overdue' }));
  assert.deepEqual([step(late).stage, step(late).text], ['evidence', 'Check overdue']);
  ok('missing evidence');
}
{
  // Proposals above priority 4 of a module that is done are optional: they never hold up the report.
  const s = state();
  s.proposals = [proposal({ priority: 5 }), proposal({ priority: 8, route: 'export' }), proposal({ module: 'dsgvo', priority: 9 })];
  assert.deepEqual(pickStep(s), { stage: 'report', code: 'report', params: { date: '2027-06-27' }, route: 'export' });
  assert.equal(step(state([], { releaseInput: { ...release, type: 'conditional', conditions: 'Tests' } })).code, 'reportConditional');
  assert.equal(nextStep(s.block, s.facts).stage, 'report');
  ok('report');
}

// ── The three cards ────────────────────────────────────────────────────────
const cards = (s) => Object.fromEntries(pathCards(s.block, s.facts).map((c) => [c.id, c]));
{
  const empty = { ...ctx, threats: [threat(1, null, null, null)], measures: [], modules: { euAiAct: module(false), gdpr: module(false) } };
  const c = pathCards(emptyOversight(), empty);
  assert.deepEqual(c.map((x) => x.id), ['decide', 'prove', 'keep']);
  for (const x of c) assert.deepEqual([x.code, x.tone, x.route], ['later', 'neutral', null], `${x.id} waits quietly`);
  // Barely started: a first high rating changes nothing.
  const begun = pathCards(emptyOversight(), { ...empty, threats: [threat(1, 11, 9), threat(2, null, null, null)], measures: [measure('MSR-001', ['1'])] });
  for (const x of begun) assert.equal(x.code, 'later', `${x.id} waits quietly`);
  ok('cards stay quiet until the assessment is complete');
}
{
  const s = state(['decision']);
  assert.deepEqual(cards(s).decide, { id: 'decide', code: 'open', tone: 'warn', params: { open: 1, done: 1, total: 2 }, route: 'freigabe' });
  assert.deepEqual(cards(state()).decide, { id: 'decide', code: 'done', tone: 'ok', params: { open: 0, done: 1, total: 1 }, route: 'freigabe' });
  // Records that exist stay visible when the assessment is open again, in a calm tone.
  assert.equal(cards(state(['assessment', 'decision'])).decide.code, 'open');
  assert.equal(cards(state(['assessment', 'decision'])).decide.tone, 'neutral');
  const none = state();
  none.facts.threats[0] = threat(1, 9, 8);
  assert.deepEqual([cards(none).decide.code, cards(none).decide.tone], ['none', 'ok']);
  ok('card: decide');
}
{
  const s = state(['evidence']);
  assert.deepEqual(cards(s).prove, { id: 'prove', code: 'open', tone: 'warn', params: { open: 1, done: 1, total: 2 }, route: 'massnahmen?nachweis=unproven' });
  assert.deepEqual([cards(state()).prove.code, cards(state()).prove.tone], ['done', 'ok']);
  s.block = recordEvidence(s.block, 'MSR-003', check('partial'), ctx);
  assert.deepEqual(cards(s).prove, { id: 'prove', code: 'weak', tone: 'warn', params: { open: 1, done: 1, total: 2 }, route: 'massnahmen?nachweis=gaps' });
  // A measure checked as ineffective is named first, also when it was reopened, or given up while a
  // lowered residual risk still rests on it. It never disappears behind "all proven".
  for (const status of ['implemented', 'in_progress', 'planned', 'rejected']) {
    const bad = state(['ineffective']);
    bad.facts.measures[1].status = status;
    const total = status === 'implemented' ? 2 : 1;
    assert.deepEqual(cards(bad).prove, { id: 'prove', code: 'ineffective', tone: 'warn', params: { open: 1, done: 1, total }, route: 'massnahmen?nachweis=gaps' }, status);
  }
  // The residual risk was raised again: no step any more, but the reopened measure stays visible.
  const raised = state(['ineffective']);
  raised.facts.measures[1].status = 'in_progress';
  raised.facts.threats[1] = threat(2, 9, 9);
  assert.notEqual(step(raised).stage, 'ineffective');
  assert.equal(cards(raised).prove.code, 'ineffective');
  // Improved and put in place again: it waits for its new check, in the step and on the card.
  raised.facts.measures[1].status = 'implemented';
  raised.block = recordDecision(raised.block, raised.facts.threats[1], accept, ctx);
  raised.block = recordRelease(raised.block, raised.facts, { ...release, type: 'conditional', conditions: 'New check' }, ctx);
  assert.equal(step(raised).stage, 'evidence');
  assert.equal(cards(raised).prove.code, 'open');
  const both = state(['ineffective', 'evidence']);
  assert.equal(cards(both).prove.code, 'ineffective');
  // Given up and nothing rests on it any more: the measure is closed.
  const closed = state(['ineffective']);
  closed.facts.measures[1].status = 'rejected';
  closed.facts.threats[1] = threat(2, 9, 9);
  assert.equal(cards(closed).prove.code, 'done');
  // Only implemented measures can be proven.
  const planned = state();
  planned.facts.measures = [measure('MSR-001', ['1'], 'planned'), measure('MSR-009', ['1'], 'rejected')];
  assert.deepEqual([cards(planned).prove.code, cards(planned).prove.route], ['none', 'massnahmen']);
  ok('card: prove');
}
{
  const s = state(['review']);
  assert.deepEqual(cards(s).keep, { id: 'keep', code: 'open', tone: 'warn', params: { open: 1, done: 0, total: 1 }, route: 'ueberpruefung' });
  s.block = setReviewItem(s.block, 0, true, ctx);
  assert.equal(cards(s).keep.code, 'complete');
  assert.deepEqual(cards(state()).keep, { id: 'keep', code: 'date', tone: 'neutral', params: { date: '2027-06-27' }, route: 'ueberpruefung' });
  assert.deepEqual([cards(state(['release'])).keep.code, cards(state(['release'])).keep.tone], ['none', 'neutral']);
  const due = state();
  due.facts.today = '2027-06-27';
  assert.deepEqual([cards(due).keep.code, cards(due).keep.tone], ['due', 'warn']);
  const refused = state([], { releaseInput: { type: 'refused', decidedBy: 'Board', conditions: 'No test' } });
  assert.equal(cards(refused).keep.code, 'none');
  ok('card: keep');
}
console.log('Next step of the overview: ok');
