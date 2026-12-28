#!/usr/bin/env node
// What a reported change affects (src/oversight/review-rules.js), checked against the shipped catalogue,
// the rules of the system profile and the two example assessments.
// Run: node tests/test-ueberpruefung-rules.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../src/oversight/review-rules.js';
import * as E from '../src/oversight/evidence.js';
import * as R from '../src/oversight/release.js';
import { MEASURE_CONTENT_CHANGES, changedSince, isFormerContent } from '../src/oversight/changed-measures.js';
import { completeReview, discardReview, reviewProgress, reviewRunning, setReviewItem } from '../src/oversight/review.js';
import { REVIEW_KINDS, checkOversight, emptyOversight, isExcluded, normalizeOversight } from '../src/oversight/state.js';
import { recommendationFor, optionsFor } from '../src/threat-profiles/system-profile-model.js';
import { GROUPS } from '../src/data/threats/groups.js';
import texts from '../src/i18n/ui-v2/ueberpruefung.js';

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const catalog = read('../src/data/threats/catalog.json');
const active = catalog.threats.filter((th) => !th.status);
const keyOf = new Map(active.map((th) => [th.id, String(th.number)]));
const edges = active.flatMap((th) =>
  (th.relations || [])
    .filter((r) => r.type === 'enables' && keyOf.has(r.targetId))
    .map((r) => ({ from: String(th.number), to: keyOf.get(r.targetId), strength: r.strength })),
);
const now = '2026-12-27T10:00:00.000Z';
const ctx = { now, today: '2026-12-27' };
const done = { state: 'done', done: true };
const level = (n) => (n >= 11 ? 'critical' : n >= 9 ? 'high' : n >= 6 ? 'medium' : 'low');
const panel = (n) =>
  n == null ? { status: 'unassessed', score: null, level: null } : { status: 'assessed', score: n, level: level(n) };
const threat = (th, relevant, score = null) => ({
  key: String(th.number), id: th.id, number: th.number, name: th.id, groupId: th.groupId || '',
  custom: th.custom === true, relevant, inherent: panel(score), residual: panel(score),
});
const factsOf = (threats, over = {}) => ({
  today: ctx.today, modelId: 'riskfant-default', version: 'v1.0', threats, measures: [],
  modules: { euAiAct: done, gdpr: done }, ...over,
});
/** Every catalogue threat relevant and rated with the same value. */
const allRelevant = factsOf(active.map((th) => threat(th, true, 6)));
/** Every catalogue threat decided as not relevant. */
const noneRelevant = factsOf(active.map((th) => threat(th, false)));
const example = (name) => {
  const doc = read(`../src/data/examples/${name}.de.json`);
  const threats = active.map((th) => {
    const a = doc.assessments[th.id] || {};
    const sum = (p) => (a.relevant && p ? p.lto + p.vf + a.s : null);
    const out = threat(th, a.relevant ?? null, null);
    return { ...out, inherent: panel(sum(a.brutto)), residual: panel(sum(a.netto)) };
  });
  const measures = doc.measures.items.map((m) => ({
    id: m.id, status: m.status, verification: m.verification || null,
    threatKeys: m.links.filter((l) => l.type === 'threat').map((l) => keyOf.get(l.threatId) || String(Number(String(l.threatId).replace(/\D/g, '')))),
  }));
  return { facts: factsOf(threats, { measures }), profile: doc.project.systemProfile };
};
const preview = (facts, o) => V.previewReview(facts, { edges, ...o });
const refs = (p, type) => p.items.filter((x) => x.type === type).map((x) => x.ref);
const ids = (...n) => n.map(String);
const ok = (name) => console.log('  ok', name);

/** Every kind with every option, so that nothing is left out below. */
const cases = REVIEW_KINDS.flatMap((kind) => {
  if (kind === 'incident') return active.map((th) => ({ kind, option: String(th.number) }));
  const options = V.reviewOptions(kind, null);
  return options.length ? options.map((o) => ({ kind, option: o.id })) : [{ kind }];
});

{
  // The table names existing threats and groups only, and none twice for the same change.
  const known = new Set(active.map((th) => th.id));
  assert.deepEqual(Object.keys(V.REVIEW_LINES), [...REVIEW_KINDS]);
  assert.deepEqual(Object.keys(V.REVIEW_LEGAL), [...REVIEW_KINDS]);
  for (const [kind, lines] of Object.entries(V.REVIEW_LINES)) {
    const listed = lines.flatMap((l) => l.threats);
    for (const id of listed) assert.ok(known.has(id), `${kind}: ${id} is not an active threat`);
    assert.equal(new Set(listed).size, listed.length, `${kind}: a threat is listed twice`);
    for (const group of lines.flatMap((l) => l.groups)) {
      assert.ok(GROUPS[group], `${kind}: unknown group ${group}`);
      const members = active.filter((th) => th.groupId === group).map((th) => th.id);
      assert.ok(members.length && !members.some((id) => listed.includes(id)), `${kind}: ${group} repeats a listed threat`);
    }
  }
  ok('the table fits the shipped catalogue');
}
{
  // Every reason and every legal point has a text in both languages.
  const reasons = new Set(['evidence', 'manual']);
  for (const lines of Object.values(V.REVIEW_LINES)) for (const l of lines) reasons.add(l.reason);
  for (const facts of [allRelevant, noneRelevant])
    for (const c of cases) for (const item of preview(facts, c).items) if (item.type !== 'legal') reasons.add(item.reason);
  for (const lang of ['de', 'en']) {
    for (const reason of reasons) assert.ok(texts[lang][`v2.ueberpruefung.reason.${reason}`], `${lang}: reason ${reason}`);
    for (const ref of Object.values(V.REVIEW_LEGAL).flat()) assert.ok(texts[lang][`v2.ueberpruefung.legal.${ref}`], `${lang}: ${ref}`);
    for (const kind of REVIEW_KINDS) assert.ok(texts[lang][`v2.ueberpruefung.kind.${kind}`] && texts[lang][`v2.ueberpruefung.kind.${kind}.text`], `${lang}: ${kind}`);
  }
  ok('reasons, legal points and kinds have texts');
}
{
  for (const facts of [allRelevant, noneRelevant, example('rechnungsagent').facts, example('kundenportal').facts])
    for (const c of cases) {
      const p = preview(facts, c);
      const name = `${c.kind} ${c.option || ''}`;
      assert.equal(p.ready, true, name);
      const keys = p.items.map(V.itemKey);
      assert.equal(new Set(keys).size, keys.length, `${name}: no point twice`);
      const threats = p.items.filter((x) => ['assessment', 'relevance'].includes(x.type)).map((x) => x.ref);
      assert.equal(new Set(threats).size, threats.length, `${name}: a threat is asked once`);
      // The order depends on the assessment, not on the order the threats come in.
      const reversed = preview({ ...facts, threats: [...facts.threats].reverse() }, c);
      assert.deepEqual(reversed.items, p.items, `${name}: stable order`);
      const scores = p.items.filter((x) => x.type === 'assessment').map((x) => x.params.score);
      assert.deepEqual(scores, [...scores].sort((a, b) => b - a), `${name}: highest residual risk first`);
      const numbers = refs(p, 'relevance').map(Number);
      assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b), `${name}: relevance by number`);
      const types = p.items.map((x) => ['assessment', 'relevance', 'evidence', 'legal'].indexOf(x.type));
      assert.deepEqual(types, [...types].sort((a, b) => a - b), `${name}: groups stay together`);
    }
  ok('no duplicates and a stable order for every change');
}
{
  // Each kind against the shipped catalogue: what has to be there and what must not.
  const expectKind = (o, { all = [], relevantOnly = [], never = [] }) => {
    const rated = refs(preview(allRelevant, o), 'assessment');
    const relevance = refs(preview(noneRelevant, o), 'relevance');
    for (const n of ids(...all)) {
      assert.ok(rated.includes(n), `${o.kind}: ${n} rated`);
      assert.ok(relevance.includes(n), `${o.kind}: ${n} not relevant`);
    }
    for (const n of ids(...relevantOnly)) {
      assert.ok(rated.includes(n), `${o.kind}: ${n} rated`);
      assert.ok(!relevance.includes(n), `${o.kind}: ${n} stays not relevant`);
    }
    for (const n of ids(...never)) assert.ok(!rated.includes(n) && !relevance.includes(n), `${o.kind}: ${n} not affected`);
  };
  expectKind({ kind: 'model' }, { all: [1, 2, 6, 9, 10, 11, 12, 34, 38, 39, 56, 57, 58, 62, 66, 67, 70, 74, 77, 78, 79], relevantOnly: [8, 14, 15, 16, 22, 27, 32, 35, 53, 54, 63, 64], never: [3, 4, 5, 20, 43, 47, 48, 49, 60] });
  expectKind({ kind: 'tool' }, { all: [1, 10, 17, 18, 19, 20, 36, 41, 43, 47, 48, 51, 52, 60, 61, 66, 74, 77], relevantOnly: [14, 35, 46], never: [2, 6, 22, 37, 59] });
  expectKind({ kind: 'data' }, { all: [10, 16, 17, 37, 42, 56, 65, 66, 70, 77], relevantOnly: [3, 4, 5, 15, 34, 57, 64, 73], never: [1, 2, 20, 67] });
  expectKind({ kind: 'incident', option: '17' }, { all: [17, 1, 10, 18, 20, 41, 43, 48, 51, 76], relevantOnly: [61], never: [67, 2, 34] });
  expectKind({ kind: 'incident', option: '43' }, { all: [43], relevantOnly: [48, 10, 17, 51, 49] });
  expectKind({ kind: 'architecture', option: 'multiAgent', profile: { arch: ['toolAgent'] } }, { all: [47, 59, 71, 74, 77], relevantOnly: [20, 36, 48, 60, 61, 10, 14], never: [2, 22, 73] });
  expectKind({ kind: 'architecture', option: 'classicMl', profile: { arch: ['llmApp'] } }, { all: [3, 4, 5, 6, 8, 73], never: [20, 36, 47] });
  expectKind({ kind: 'users', option: 'minors', profile: { arch: ['llmApp'] } }, { all: [23, 24, 27, 28, 53, 54, 15, 21, 30, 16, 42, 55, 57, 69, 70], relevantOnly: [65], never: [1, 2, 48] });
  expectKind({ kind: 'users', option: 'bystanders', profile: { arch: ['perception'] } }, { all: [15, 57, 69, 70], never: [16, 42] });
  expectKind({ kind: 'users', option: 'machineClients', profile: { arch: ['llmApp'] } }, { all: [13, 14, 18, 47, 48, 69, 16, 42], never: [21, 55, 57, 65, 70] });
  expectKind({ kind: 'purpose', option: 'decisionSupport', profile: { arch: ['llmApp'] } }, { all: [21, 34, 57, 65, 66, 68, 69, 70, 74, 75, 79], never: [1, 2, 20] });
  for (const kind of REVIEW_KINDS) assert.equal(preview(allRelevant, { kind }).ready, !V.needsOption(kind), `${kind} without a choice`);
  for (const bad of [{ kind: 'other' }, { kind: 'users', option: 'llmApp' }, { kind: 'incident', option: '999' }])
    assert.deepEqual(preview(allRelevant, bad), { ready: false, items: [], open: { threats: [], modules: [] }, unassigned: [] });
  ok('every kind of change');
}
{
  // The answer for an added option is the recommendation of the system profile, no second opinion.
  const starts = [{}, { arch: ['llmApp'] }, { arch: ['toolAgent'], purpose: ['processAutomation'], users: ['employees'] }];
  for (const profile of starts)
    for (const [kind, axis] of Object.entries(V.REVIEW_AXIS))
      for (const { id } of optionsFor(axis)) {
        const before = { ...profile, [axis]: (profile[axis] || []).filter((x) => x !== id) };
        const after = { ...before, [axis]: [...before[axis], id] };
        const p = preview(noneRelevant, { kind, option: id, profile });
        const reasonOf = new Map(p.items.map((x) => [x.ref, x.reason]));
        for (const th of active) {
          const was = recommendationFor(th.id, before).level;
          const is = recommendationFor(th.id, after).level;
          const key = String(th.number);
          assert.equal(reasonOf.get(key) === 'profileNew', is === 'recommended' && was !== 'recommended', `${id} ${th.id}`);
          if (was === 'notRelevant' && is === 'optional') assert.equal(reasonOf.get(key), 'profilePossible', `${id} ${th.id}`);
        }
        // Already entered in the profile: the same points as before the entry.
        assert.deepEqual(preview(noneRelevant, { kind, option: id, profile: after }).items, p.items, `${id} entered before`);
      }
  assert.equal(V.profileHolds('architecture', 'toolAgent', { arch: ['multiAgent'] }), true);
  assert.equal(V.profileHolds('users', 'minors', { users: ['employees'] }), false);
  assert.equal(V.profileHolds('model', '', {}), true);
  assert.deepEqual(V.reviewOptions('users', { users: ['minors'] }).filter((o) => o.inProfile).map((o) => o.id), ['minors']);
  ok('same recommendation as the system profile');
}
{
  // Only answers are asked again.
  const some = factsOf([
    ...active.filter((th) => [10, 20, 43].includes(th.number)).map((th) => threat(th, null)),
    threat(active.find((th) => th.number === 18), true),
    threat(active.find((th) => th.number === 51), true, 9),
  ], { modules: { euAiAct: { state: 'none', done: false }, gdpr: { state: 'none', done: false } } });
  const p = preview(some, { kind: 'tool' });
  assert.deepEqual(p.items.map(V.itemKey), ['assessment:51']);
  assert.deepEqual(p.open, { threats: ['10', '18', '20', '43'], modules: ['gdpr'] });
  assert.equal(V.hasAnswers(some), true);
  const empty = factsOf(active.map((th) => threat(th, null)), { modules: some.modules });
  assert.equal(V.hasAnswers(empty), false);
  for (const c of cases) assert.deepEqual(preview(empty, c).items, [], c.kind);
  assert.equal(V.hasAnswers({ ...empty, modules: { ...some.modules, gdpr: { state: 'part', done: false } } }), true);
  ok('open answers stay open and are named apart');
}
{
  // Own threats and own catalogues: a known group counts, an ID alone does not.
  const own = [
    { number: 101, id: '#101', custom: true },
    { number: 102, id: '#102', custom: true },
  ].map((th, i) => threat(th, i === 0 ? true : null, i === 0 ? 7 : null));
  const p = preview(factsOf([...allRelevant.threats, ...own]), { kind: 'tool' });
  assert.deepEqual(p.unassigned, ['101']);
  // The user adds what the rules cannot know; the measures of an added threat follow.
  const proven = [{ id: 'MSR-001', status: 'verified', threatKeys: ['101'] }];
  const more = preview(factsOf([...allRelevant.threats, ...own], { measures: proven }), { kind: 'tool', added: ['101', '22', '999'] });
  assert.deepEqual(more.items.filter((x) => x.reason === 'manual'), [{ type: 'assessment', ref: '101', reason: 'manual', params: { score: 7 } }]);
  assert.deepEqual(more.items.filter((x) => x.type === 'evidence').map((x) => [x.ref, x.params.threat]), [['MSR-001', '101']]);
  assert.deepEqual(more.unassigned, ['101']);
  const foreign = factsOf([
    threat({ number: 20, id: 'T-020', groupId: '' }, true, 9),
    threat({ number: 21, id: 'T-021', groupId: 'G03-prompt-attacks' }, false),
    threat({ number: 22, id: 'T-022', groupId: 'X-own-group' }, true, 8),
  ]);
  const isStandard = () => false;
  for (const c of cases.filter((x) => !['incident', 'catalogue', 'regular'].includes(x.kind))) {
    const q = preview(foreign, { ...c, isStandard, edges: [] });
    const group = c.kind === 'model' ? ['21'] : [];
    assert.deepEqual(q.items.filter((x) => x.type !== 'legal').map((x) => x.ref), group, c.kind);
    assert.deepEqual(q.unassigned, ids(20, 21, 22).filter((k) => !group.includes(k)), c.kind);
  }
  const hit = preview(foreign, { kind: 'incident', option: '22', isStandard, edges: [{ from: '20', to: '22', strength: 2 }] });
  assert.deepEqual(hit.items.slice(0, 2).map((x) => [x.ref, x.reason]), [['20', 'incidentCause'], ['22', 'incident']]);
  // As in the threat chains: without a stated strength (0) a relation counts, a weak one does not.
  for (const [strength, found] of [[0, true], [1, false]]) {
    const { items } = preview(foreign, { kind: 'incident', option: '22', isStandard, edges: [{ from: '20', to: '22', strength }] });
    assert.equal(items.some((x) => x.reason === 'incidentCause'), found, `strength ${strength}`);
  }
  ok('own threats and own catalogues');
}
{
  const { facts } = example('rechnungsagent');
  const measure = facts.measures.find((m) => m.threatKeys.includes('10') || m.threatKeys.includes('20'));
  const ready = { ...facts, measures: facts.measures.map((m) => (m.id === measure.id ? { ...m, status: 'implemented' } : m)) };
  const proof = { result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', validUntil: '2027-12-20' };
  const block = E.recordEvidence(emptyOversight(), measure.id, proof, ctx);
  const o = { kind: 'tool', block };
  const p = preview(ready, o);
  assert.ok(refs(p, 'evidence').includes(measure.id));
  // Taking out every threat of a measure takes its evidence out as well.
  const skip = new Set(measure.threatKeys.map((k) => `assessment:${k}`));
  assert.ok(!refs(preview(ready, { ...o, skip }), 'evidence').includes(measure.id));

  const start = (excluded) => V.beginReview(block, { kind: 'tool', option: '', note: 'New tool', items: p.items, excluded }, ctx);
  const running = start({});
  assert.equal(reviewRunning(running), true);
  assert.equal(E.evidenceStatus(running, ready.measures.find((m) => m.id === measure.id), ready), 'renew');
  assert.equal(R.releaseChecks(running, ready).find((c) => c.id === 'review').ok, false);
  assert.deepEqual(running.review.items.map(V.itemKey), p.items.map(V.itemKey));

  const reason = 'The control does not depend on the tool.';
  const partly = start({ [`evidence:${measure.id}`]: reason, 'legal:gdpr.processors': reason });
  assert.equal(E.evidenceStatus(partly, ready.measures.find((m) => m.id === measure.id), ready), 'effective');
  assert.equal(partly.review.items.length, p.items.length);
  const out = partly.review.items.filter((x) => isExcluded(partly.review, x));
  assert.deepEqual(out.map((x) => x.params.excluded), [reason, reason]);
  assert.deepEqual(reviewProgress(partly.review), { total: p.items.length - 2, done: 0, open: p.items.length - 2 });
  assert.deepEqual(checkOversight(partly), []);
  assert.deepEqual(normalizeOversight(JSON.parse(JSON.stringify(partly))), partly);

  const later = { now: '2026-12-28T09:00:00.000Z', today: '2026-12-28' };
  // A point taken back in is an ordinary point again, also after it was checked.
  const index = partly.review.items.indexOf(out[0]);
  const back = V.includeItem(partly, index, later);
  assert.equal(E.evidenceStatus(back, ready.measures.find((m) => m.id === measure.id), ready), 'renew');
  assert.equal(reviewProgress(back.review).open, p.items.length - 1);
  assert.equal(isExcluded(back.review, setReviewItem(back, index, true, later).review.items[index]), false);
  let all = partly;
  partly.review.items.forEach((item, i) => { if (!item.done) all = setReviewItem(all, i, true, later); });
  const closed = completeReview(all, later);
  assert.equal(closed.review.completedAt, later.now);
  assert.equal(R.releaseChecks(closed, ready).find((c) => c.id === 'review').ok, true);
  const second = V.beginReview(closed, { kind: 'model', option: '', note: 'x', items: [{ type: 'legal', ref: 'euAiAct.role', reason: 'legal' }] }, later);
  assert.equal(second.review.kind, 'model');
  assert.deepEqual(second.reviewHistory.map((x) => x.kind), ['tool']);
  ok('start, taking out, checking off, completion and the next change');

  // A further change joins the running review: new points are added, checked ones are asked again.
  const at = (review, key) => review.items.findIndex((x) => V.itemKey(x) === key);
  const proofKey = `evidence:${measure.id}`;
  const checked = setReviewItem(setReviewItem(running, at(running.review, 'assessment:10'), true, ctx), at(running.review, proofKey), true, ctx);
  const found = preview(ready, { kind: 'incident', option: '10', block: checked, changedAt: '2026-12-28' });
  const incident = { kind: 'incident', option: '10', note: 'Forged invoice', changedAt: '2026-12-28', items: found.items };
  const taken = 'legal:gdpr.breach';
  const both = V.beginReview(checked, { ...incident, excluded: { [taken]: reason } }, later);
  assert.equal(both.review.id, running.review.id);
  assert.deepEqual(both.review.further, [{ kind: 'incident', option: '10', note: 'Forged invoice', startedAt: later.now, changedAt: '2026-12-28' }]);
  const keys = both.review.items.map(V.itemKey);
  assert.equal(new Set(keys).size, keys.length);
  for (const x of [...p.items, ...found.items]) assert.ok(keys.includes(V.itemKey(x)), V.itemKey(x));
  const again = both.review.items[at(both.review, 'assessment:10')];
  assert.deepEqual([again.done, again.reason, again.params.kind], [false, 'incident', 'incident']);
  assert.equal(isExcluded(both.review, both.review.items[at(both.review, taken)]), true);
  // A point that is still open keeps its reason.
  const still = p.items.find((x) => x.type === 'assessment' && x.ref !== '10' && found.items.some((y) => V.itemKey(y) === V.itemKey(x)));
  if (still) assert.equal(both.review.items[at(both.review, V.itemKey(still))].reason, still.reason);
  assert.deepEqual(checkOversight(both), []);
  assert.deepEqual(normalizeOversight(JSON.parse(JSON.stringify(both))), both);

  // Discarded with a reason: kept in the history, and the evidence only it outdated counts again.
  assert.equal(discardReview(both, '  ', later), both);
  const dropped = discardReview(both, 'Started by mistake', later);
  assert.equal(dropped.review, null);
  assert.deepEqual(dropped.reviewHistory.map((x) => [x.discardReason, x.discardedAt, x.completedAt]), [['Started by mistake', later.now, '']]);
  assert.deepEqual(dropped.evidence, block.evidence);
  assert.equal(E.renewalDue(dropped, measure.id), '');
  assert.deepEqual(normalizeOversight(JSON.parse(JSON.stringify(dropped))), dropped);
  // Evidence that an earlier review had outdated as well stays due.
  let first = running;
  running.review.items.forEach((item, i) => { first = setReviewItem(first, i, true, ctx); });
  const twice = V.beginReview(completeReview(first, ctx), { ...incident, items: p.items }, later);
  assert.equal(E.evidenceStatus(discardReview(twice, 'Mistake', later), ready.measures.find((m) => m.id === measure.id), ready), 'renew');
  // A discarded review does not count as the review that was due.
  const due = { ...dropped, release: { nextReview: '2026-12-28' } };
  assert.equal(V.reviewDue(due, later), true);
  ok('further change, discarded review');
}
{
  const base = factsOf([threat(active[0], true, 8), threat(active[1], false), threat(active[2], null)]);
  const state = (c) => V.catalogueState(c);
  assert.deepEqual([state({}), state({ own: true }), state({ recorded: '1', current: '1' }), state({ recorded: '1', current: '2' })], ['unknown', 'own', 'same', 'changed']);
  const look = (catalogue) => preview(base, { kind: 'catalogue', catalogue }).items.map((x) => [x.ref, x.reason]);
  assert.deepEqual(look({ recorded: '1', current: '1' }), []);
  assert.deepEqual(look({ recorded: '1', current: '2' }), [['3', 'catalogueOpen']]);
  // A merged threat points to its successor even when the recorded state already names this catalogue.
  assert.deepEqual(look({ recorded: '2', current: '2', merged: [{ from: '61', to: '2' }], measures: ['1'] }), [['1', 'catalogueMeasure'], ['2', 'catalogueMerged'], ['3', 'catalogueOpen']]);
  ok('catalogue state');
}
{
  // Measures that kept their identifier but ask for something different: a status from before is worth a look.
  const known = new Set(catalog.threats.flatMap((th) => th.recommendedMitigations.map((m) => m.id)));
  for (const { version, day, measures } of MEASURE_CONTENT_CHANGES) {
    assert.ok(measures.length && measures.every((id) => known.has(id)), version);
    assert.equal(day.replaceAll('-0', '-').replaceAll('-', '.'), version.split('.').slice(0, 3).join('.'));
  }
  const [{ measures: [id] }] = MEASURE_CONTENT_CHANGES;
  assert.deepEqual(['', '2026.12.27.1', '2027.1.2.1'].map((v) => changedSince(v).size), [0, 0, 0]);
  for (const older of ['2026.12.23.1', '2026.11.30.4', '2025.12.31.9']) assert.ok(changedSince(older).has(id), older);
  const m = (over = {}) => ({ id: 'MSR-001', status: 'implemented', origin: { catalogMitigationId: id }, history: [{ at: '2026-12-01T08:00:00Z', to: 'implemented' }], updatedAt: '2026-12-28T08:00:00Z', ...over });
  const block = emptyOversight();
  const former = (measure, evidence = []) => isFormerContent(measure, { ...block, evidence: { 'MSR-001': evidence } });
  assert.equal(former(m()), true);
  assert.equal(former(m({ status: 'open' })), false);
  assert.equal(former(m({ origin: { type: 'manual' } })), false);
  assert.equal(former(m({ history: [], updatedAt: '2026-12-26T23:00:00Z' })), true);
  assert.equal(former(m({ history: [{ at: '2026-12-27T08:00:00Z', to: 'implemented' }] })), false);
  assert.equal(former(m(), [{ checkedAt: '2026-12-10' }]), true);
  assert.equal(former(m(), [{ checkedAt: '2026-12-28' }]), false);
  const facts = factsOf([threat(active[0], true, 8), threat(active[1], true, 5)]);
  assert.deepEqual(preview(facts, { kind: 'catalogue', catalogue: { recorded: '1', current: '1', changed: ['2'] } }).items.map((x) => [x.ref, x.reason]), [['2', 'catalogueChanged']]);
  ok('measures with other content');
}
{
  // The three dates a release depends on: its next review, needed decisions, evidence it rests on.
  const at = (n, score) => threat({ number: n, id: `T-0${n}` }, true, score);
  const measure = (id, key) => ({ id, status: 'implemented', threatKeys: [key] });
  const facts = factsOf([at(10, 9), at(20, 9), at(36, 9), at(47, 9), at(51, 6)], {
    measures: [measure('MSR-010', '10'), measure('MSR-002', '10'), measure('MSR-003', '20'), measure('MSR-004', '36'), measure('MSR-005', '51')],
  });
  const until = (validUntil, score = 9) => ({ type: 'accept', decidedBy: 'x', validUntil, score, modelId: facts.modelId });
  const proof = (validUntil, over = {}) => [{ result: 'effective', checkedAt: '2026-01-01', validUntil, ...over }];
  const block = {
    ...emptyOversight(),
    release: { type: 'released', nextReview: '2026-12-27' },
    // 36 was decided for another value, 47 not at all, 51 needs no decision.
    decisions: { 10: until('2026-12-27'), 20: until('2026-12-01'), 36: until('2027-01-01', 11), 51: until('2027-01-01') },
    evidence: {
      'MSR-002': proof('2026-12-27'), 'MSR-010': proof('2026-12-27'), 'MSR-003': proof('2026-11-30'),
      'MSR-004': proof('2027-02-01', { renewSince: '2026-12-20' }), 'MSR-005': proof('2026-11-01'),
    },
  };
  const rows = V.reviewDates(block, facts);
  assert.deepEqual(rows.map((x) => [x.type, x.ref, x.due]), [
    ['evidence', 'MSR-003', true], ['decision', '20', true], ['release', '', true],
    ['decision', '10', false], ['evidence', 'MSR-002', false], ['evidence', 'MSR-010', false],
  ]);
  assert.deepEqual(V.reviewDates(emptyOversight(), facts), []);
  // Whatever makes a release fall due by time alone stands in the list as passed.
  const rated = factsOf([at(10, 9)], { measures: [measure('MSR-002', '10')] });
  const input = { type: 'released', decidedBy: 'x', nextReview: '2027-06-01' };
  const base = { ...emptyOversight(), decisions: { 10: until('2027-03-01') }, evidence: { 'MSR-002': proof('2027-02-01') } };
  const released = R.recordRelease(base, rated, input, { now, version: 'v1.0' });
  for (const [today, expired] of [['2026-12-27', []], ['2027-02-02', ['evidence']], ['2027-03-02', ['evidence', 'decision']], ['2027-06-01', ['evidence', 'decision', 'release']]]) {
    const later = { ...rated, today };
    assert.equal(R.releaseStatus(released, later) === 'due', expired.length > 0, today);
    assert.deepEqual(V.reviewDates(released, later).filter((x) => x.due).map((x) => x.type), expired, today);
  }
  ok('dates');
}
{
  // The rules stay targeted: a change never asks for the whole assessment of the examples.
  for (const name of ['rechnungsagent', 'kundenportal']) {
    const { facts, profile } = example(name);
    for (const c of cases) {
      // The architecture the profile started with is no change; removing it leaves nothing to compare with.
      if (V.reviewOptions(c.kind, profile).some((o) => o.id === c.option && o.inProfile)) continue;
      const p = preview(facts, { ...c, profile });
      const n = refs(p, 'assessment').length + refs(p, 'relevance').length;
      assert.ok(n > 0 || c.kind === 'catalogue', `${name} ${c.kind} ${c.option || ''}`);
      assert.ok(n <= active.length / 2, `${name} ${c.kind} ${c.option || ''}: ${n} threats`);
      if (process.env.SHOW && c.kind !== 'incident') console.log(name, c.kind, c.option || '', refs(p, 'assessment').length, refs(p, 'relevance').length);
    }
  }
  ok('the examples stay targeted');
}
console.log('Review rules: ok');
