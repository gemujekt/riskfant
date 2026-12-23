#!/usr/bin/env node
/**
 * Gate for src/portfolio/governing-assessment.js (governing assessment).
 * Checks the pure pickGoverningAssessment rule and the ONE canonical
 * freshness/review-due calculation (computeReviewDueState / reviewDueMs).
 * No DOM, no network: the module has no imports.
 */

import assert from 'node:assert/strict';

const {
  pickGoverningAssessment,
  aggregateAssessmentPortfolio,
  computeReviewDueState,
  reviewDueMs,
  freshnessAnchorMs,
  REVIEW_DUE_SOON_RATIO,
  DEFAULT_REVIEW_INTERVAL_MONTHS,
} = await import('../src/portfolio/governing-assessment.js');

let pass = 0;
let fail = 0;
function test(name, fn) {
  try { fn(); pass += 1; console.log(`  ok ${name}`); }
  catch (err) { fail += 1; console.log(`  x  ${name}\n     ${err?.stack || err?.message || err}`); }
}

console.log('\n=== governing-assessment Gate (Maßgeblichkeit + Frische) ===\n');

// ── pickGoverningAssessment: core cases of the rule ──────────────────────────

test('approved schlaegt neueren draft (Freigabe fuehrt, status-bewusst)', () => {
  const r = pickGoverningAssessment([
    { id: 'a-approved', status: 'approved', updatedAt: '2026-06-20T10:00:00Z', version: 3 },
    { id: 'a-draft', status: 'draft', updatedAt: '2026-06-22T10:00:00Z', version: 9 },
  ]);
  assert.equal(r.governing.id, 'a-approved', 'die freigegebene Bewertung fuehrt trotz aelterem updatedAt');
  assert.equal(r.isDraftOnly, false);
  assert.equal(r.hasArchivedOnly, false);
});

test('in_review schlaegt draft, wenn keine Freigabe vorliegt', () => {
  const r = pickGoverningAssessment([
    { id: 'a-draft', status: 'draft', updatedAt: '2026-06-25T10:00:00Z' },
    { id: 'a-review', status: 'in_review', updatedAt: '2026-06-21T10:00:00Z' },
  ]);
  assert.equal(r.governing.id, 'a-review', 'in_review fuehrt vor draft');
  assert.equal(r.isDraftOnly, false);
});

test('juengste approved gewinnt unter mehreren approved (updatedAt)', () => {
  const r = pickGoverningAssessment([
    { id: 'old', status: 'approved', updatedAt: '2026-05-01T00:00:00Z', version: 7 },
    { id: 'new', status: 'approved', updatedAt: '2026-06-01T00:00:00Z', version: 2 },
  ]);
  assert.equal(r.governing.id, 'new', 'juengere approved fuehrt; updatedAt vor version');
});

test('Tie-Break: gleiche Stufe + gleiches updatedAt -> hoehere version', () => {
  const SAME = '2026-06-10T10:00:00Z';
  const r = pickGoverningAssessment([
    { id: 'v1', status: 'approved', updatedAt: SAME, version: 1 },
    { id: 'v5', status: 'approved', updatedAt: SAME, version: 5 },
  ]);
  assert.equal(r.governing.id, 'v5', 'hoehere version bricht den Gleichstand');
});

test('alle status-los -> Fallback exakt max(updatedAt), dann version', () => {
  const r = pickGoverningAssessment([
    { id: 'old', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'new', updatedAt: '2026-06-18T00:00:00Z' },
  ]);
  assert.equal(r.governing.id, 'new', 'max(updatedAt) wie das bisherige status-blinde Verhalten');
  assert.equal(r.isDraftOnly, false, 'kein Status -> nicht als Entwurf markiert');
});

test('status-los: Tie-Break gleiche updatedAt -> hoehere version', () => {
  const SAME = '2026-06-10T10:00:00Z';
  const r = pickGoverningAssessment([
    { id: 'v2', updatedAt: SAME, version: 2 },
    { id: 'v8', updatedAt: SAME, version: 8 },
  ]);
  assert.equal(r.governing.id, 'v8', 'version bricht den Gleichstand auch im Fallback');
});

test('nur draft -> isDraftOnly true, governing ist der draft', () => {
  const r = pickGoverningAssessment([
    { id: 'd1', status: 'draft', updatedAt: '2026-06-01T00:00:00Z' },
    { id: 'd2', status: 'draft', updatedAt: '2026-06-09T00:00:00Z' },
  ]);
  assert.equal(r.governing.id, 'd2', 'juengster draft fuehrt');
  assert.equal(r.isDraftOnly, true, 'nur Entwuerfe -> isDraftOnly');
  assert.equal(r.hasArchivedOnly, false);
});

test('nur archived -> governing null + hasArchivedOnly true', () => {
  const r = pickGoverningAssessment([
    { id: 'arch1', status: 'archived', updatedAt: '2026-06-01T00:00:00Z' },
    { id: 'arch2', status: 'archived', updatedAt: '2026-06-09T00:00:00Z' },
  ]);
  assert.equal(r.governing, null, 'archivierte sind von der Maßgeblichkeit ausgeschlossen');
  assert.equal(r.hasArchivedOnly, true);
  assert.equal(r.isDraftOnly, false);
});

test('archived wird ignoriert, der draft daneben fuehrt', () => {
  const r = pickGoverningAssessment([
    { id: 'arch', status: 'archived', updatedAt: '2026-06-30T00:00:00Z', version: 99 },
    { id: 'draft', status: 'draft', updatedAt: '2026-06-02T00:00:00Z' },
  ]);
  assert.equal(r.governing.id, 'draft', 'archived (auch wenn juenger) zaehlt nicht');
  assert.equal(r.isDraftOnly, true);
  assert.equal(r.hasArchivedOnly, false);
});

test('approved schlaegt archived UND draft (volle Rangfolge)', () => {
  const r = pickGoverningAssessment([
    { id: 'arch', status: 'archived', updatedAt: '2026-06-30T00:00:00Z' },
    { id: 'app', status: 'approved', updatedAt: '2026-06-05T00:00:00Z' },
    { id: 'draft', status: 'draft', updatedAt: '2026-06-25T00:00:00Z' },
  ]);
  assert.equal(r.governing.id, 'app');
  assert.equal(r.isDraftOnly, false);
});

test('leere Liste / kein Array -> governing null, keine Flags, kein Throw', () => {
  for (const input of [[], null, undefined, 'x', 42]) {
    const r = pickGoverningAssessment(input);
    assert.equal(r.governing, null);
    assert.equal(r.isDraftOnly, false);
    assert.equal(r.hasArchivedOnly, false);
  }
});

test('null/kaputte Eintraege werden defensiv uebersprungen', () => {
  const r = pickGoverningAssessment([null, undefined, { id: 'ok', status: 'approved', updatedAt: '2026-06-01T00:00:00Z' }]);
  assert.equal(r.governing.id, 'ok');
});

// ── computeReviewDueState / reviewDueMs: ONE canonical freshness calculation ──

test('Konstanten exportiert (kein Drift in den Listen)', () => {
  assert.equal(REVIEW_DUE_SOON_RATIO, 0.8);
  assert.equal(DEFAULT_REVIEW_INTERVAL_MONTHS, 12);
});

test('Frische: never ohne governing', () => {
  const r = computeReviewDueState({ reviewIntervalMonths: 12 }, null, Date.now());
  assert.equal(r.state, 'never');
  assert.equal(r.dueMs, null);
});

test('Frische: fresh / dueSoon / overdue an den 80%- und 100%-Schwellen', () => {
  const base = Date.parse('2026-01-01T00:00:00Z');
  const sys = { reviewIntervalMonths: 12 };
  const gov = { updatedAt: '2026-01-01T00:00:00Z' };
  const due = reviewDueMs(sys, gov); // 2027-01-01
  assert.equal(due, Date.parse('2027-01-01T00:00:00Z'), 'UTC-Monatsaddition');
  const span = due - base;
  // just below 80% -> fresh
  assert.equal(computeReviewDueState(sys, gov, base + span * 0.79).state, 'fresh');
  // from 80% -> dueSoon
  assert.equal(computeReviewDueState(sys, gov, base + span * 0.81).state, 'dueSoon');
  // from 100% -> overdue
  assert.equal(computeReviewDueState(sys, gov, due + 1).state, 'overdue');
});

test('Frische: Default-Intervall 12 Monate, wenn keines am System', () => {
  const gov = { updatedAt: '2026-01-01T00:00:00Z' };
  const due = reviewDueMs({}, gov);
  assert.equal(due, Date.parse('2027-01-01T00:00:00Z'), 'ohne reviewIntervalMonths -> 12 Monate');
});

test('Frische: unparsebares updatedAt -> never', () => {
  const r = computeReviewDueState({ reviewIntervalMonths: 6 }, { updatedAt: 'not-a-date' }, Date.now());
  assert.equal(r.state, 'never');
  assert.equal(r.dueMs, null);
  assert.equal(reviewDueMs({ reviewIntervalMonths: 6 }, { updatedAt: 'not-a-date' }), null);
});

// ── Freshness ANCHOR = lastReviewedAt ?? updatedAt (reference date, fallback) ─

test('Anker: lastReviewedAt FUEHRT vor updatedAt (epoch ms)', () => {
  const reviewed = '2026-05-01T00:00:00Z';
  const updated = '2026-06-20T00:00:00Z';
  assert.equal(
    freshnessAnchorMs({ lastReviewedAt: reviewed, updatedAt: updated }),
    Date.parse(reviewed),
    'der fachliche Review-Stichtag fuehrt, nicht updatedAt',
  );
});

test('Anker: Fallback auf updatedAt, wenn lastReviewedAt fehlt/null (Altbestand)', () => {
  const updated = '2026-06-20T00:00:00Z';
  assert.equal(freshnessAnchorMs({ updatedAt: updated }), Date.parse(updated), 'kein Stichtag -> updatedAt');
  assert.equal(freshnessAnchorMs({ lastReviewedAt: null, updatedAt: updated }), Date.parse(updated), 'null-Stichtag -> updatedAt');
  assert.equal(freshnessAnchorMs({ lastReviewedAt: '', updatedAt: updated }), Date.parse(updated), 'leerer Stichtag -> updatedAt');
});

test('Anker: unparsbares lastReviewedAt faellt auf updatedAt zurueck', () => {
  const updated = '2026-06-20T00:00:00Z';
  assert.equal(freshnessAnchorMs({ lastReviewedAt: 'not-a-date', updatedAt: updated }), Date.parse(updated));
});

test('Anker: null/ohne beides -> NaN (Aufrufer werten never)', () => {
  assert.ok(Number.isNaN(freshnessAnchorMs(null)));
  assert.ok(Number.isNaN(freshnessAnchorMs({})));
});

test('Frische: lastReviewedAt ist der Stichtag der Wiedervorlage-Rechnung', () => {
  const sys = { reviewIntervalMonths: 12 };
  // Content last saved on 2026-06-20, but reviewed on the SUBSTANCE on 2026-01-01.
  const gov = { lastReviewedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-06-20T00:00:00Z' };
  assert.equal(reviewDueMs(sys, gov), Date.parse('2027-01-01T00:00:00Z'), 'Faelligkeit ab Review-Stichtag, nicht ab updatedAt');
  // With the updatedAt anchor (no review date) the due date is 2027-06-20, which is later.
  const undated = { updatedAt: '2026-06-20T00:00:00Z' };
  assert.equal(reviewDueMs(sys, undated), Date.parse('2027-06-20T00:00:00Z'), 'ohne Stichtag faellig ab updatedAt');
  assert.ok(reviewDueMs(sys, gov) < reviewDueMs(sys, undated), 'der Review-Stichtag (frueher) bringt die Wiedervorlage frueher');
});

// ── Asset aggregate over the assessment portfolio (container model) ──
const NOW = Date.parse('2026-06-30T00:00:00Z');
const SYS = { reviewIntervalMonths: 12 };

test('Aggregat: worst-case Risiko = höchste EU-Klasse über aktive Bewertungen', () => {
  const agg = aggregateAssessmentPortfolio([
    { id: 'a', status: 'approved', summary: { riskClass: 'limited', dsgvoStatus: 'complete' }, lastReviewedAt: '2026-06-01T00:00:00Z' },
    { id: 'b', status: 'in_review', summary: { riskClass: 'high', dsgvoStatus: 'partial' }, lastReviewedAt: '2026-06-10T00:00:00Z' },
    { id: 'c', status: 'draft', summary: { riskClass: 'minimal', dsgvoStatus: 'not_started' }, lastReviewedAt: '2026-06-15T00:00:00Z' },
  ], SYS, NOW);
  assert.equal(agg.worstRisk, 'high', 'höchstes Risiko über alle aktiven (nicht eine einzelne führende)');
  assert.equal(agg.worstDsfa, 'not_started', 'worst-case DSFA = am wenigsten fortgeschritten');
  assert.equal(agg.total, 3);
  assert.equal(agg.active, 3);
  assert.deepEqual(agg.byStatus, { draft: 1, in_review: 1, approved: 1, archived: 0 }, 'Status-Verteilung');
  assert.equal(agg.assessed, true);
});

test('Aggregat: archivierte zählen nicht zum worst-case (ein Asset ruht nicht riskanter)', () => {
  const agg = aggregateAssessmentPortfolio([
    { id: 'a', status: 'approved', summary: { riskClass: 'limited' }, lastReviewedAt: '2026-06-01T00:00:00Z' },
    { id: 'old', status: 'archived', summary: { riskClass: 'prohibited' }, lastReviewedAt: '2026-01-01T00:00:00Z' },
  ], SYS, NOW);
  assert.equal(agg.worstRisk, 'limited', 'archivierte prohibited zieht das Objekt-Risiko NICHT hoch');
  assert.equal(agg.archived, 1);
  assert.equal(agg.active, 1);
});

test('Aggregat: priority ist Einsprung-Default (approved vor neuerer in_review), kein worst-case-Bezug', () => {
  const agg = aggregateAssessmentPortfolio([
    { id: 'app', status: 'approved', summary: { riskClass: 'minimal' }, updatedAt: '2026-06-01T00:00:00Z' },
    { id: 'rev', status: 'in_review', summary: { riskClass: 'high' }, updatedAt: '2026-06-20T00:00:00Z' },
  ], SYS, NOW);
  assert.equal(agg.priority.id, 'app', 'priority folgt der Pick-Regel (approved führt), unabhängig vom worst-case');
  assert.equal(agg.worstRisk, 'high', 'worst-case kommt aus der in_review, nicht aus der priority');
});

test('Aggregat: leeres Portfolio -> neutral, nicht bewertet', () => {
  const agg = aggregateAssessmentPortfolio([], SYS, NOW);
  assert.equal(agg.assessed, false);
  assert.equal(agg.worstRisk, null, 'EU offen');
  assert.equal(agg.worstDsfa, null);
  assert.equal(agg.freshness, 'never');
  assert.equal(agg.priority, null);
});

test('Aggregat: freshness = dringendster Zustand über aktive (any-due)', () => {
  const agg = aggregateAssessmentPortfolio([
    { id: 'fresh', status: 'approved', summary: { riskClass: 'limited' }, lastReviewedAt: '2026-06-20T00:00:00Z' },
    { id: 'stale', status: 'in_review', summary: { riskClass: 'high' }, lastReviewedAt: '2024-01-01T00:00:00Z' },
  ], SYS, NOW);
  assert.equal(agg.freshness, 'overdue', 'eine überfällige aktive Bewertung macht das Objekt überfällig');
});

console.log(`\n${fail === 0 ? 'All' : pass + '/' + (pass + fail)} governing-assessment assertions passed.`);
if (fail > 0) process.exit(1);
