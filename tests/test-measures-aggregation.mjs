/**
 * tests/test-measures-aggregation.mjs
 *
 * Unit gate for the governance aggregation: measure figures in the
 * portfolio view.
 *
 *   - computeMeasuresSummary() (progress-extract.js): dependency-free
 *     summary of a measures slice (total/open/overdue/byStatus).
 *   - the measures block of aggregateAssessmentPortfolio(): sums over
 *     all ACTIVE assessments, null-safe without a slice, and reads both
 *     `a.measures` (projects store) and `a.summary.measures` (summary shape),
 *     like the riskClassOf/dsfaStatusOf readers.
 *
 * Both modules are pure and import-free: direct ESM import without a DOM/CSS
 * stub loader.
 */

import assert from 'node:assert/strict';
import { computeMeasuresSummary } from '../src/portfolio/progress-extract.js';
import { aggregateAssessmentPortfolio } from '../src/portfolio/governing-assessment.js';

let passed = 0;
const ok = (name) => { console.log(`  ok ${name}`); passed += 1; };

// ── computeMeasuresSummary (progress-extract.js) ────────────────────────────────
{
  const summary = computeMeasuresSummary(null);
  assert.deepEqual(summary, {
    total: 0, open: 0, overdue: 0,
    byStatus: { open: 0, planned: 0, in_progress: 0, implemented: 0, verified: 0, deferred: 0, rejected: 0, risk_accepted: 0 },
  }, 'a missing blob yields the zeroed, fully-keyed default shape (null-safe)');
  ok('computeMeasuresSummary(null) is null-safe and returns a fully-keyed zero summary');
}

{
  const nowMs = Date.parse('2026-07-15T12:00:00.000Z');
  const blob = {
    measures: {
      items: [
        { status: 'open', dueDate: '2026-08-01' },
        { status: 'open', dueDate: '2026-01-01' },
        { status: 'in_progress' },
        { status: 'verified', dueDate: '2026-01-01' },
        { status: 'rejected' },
        { status: 'risk_accepted' },
      ],
    },
  };
  const summary = computeMeasuresSummary(blob, nowMs);
  assert.equal(summary.total, 6, 'total counts every item regardless of status');
  assert.equal(summary.open, 3, 'open = non-terminal statuses (open x2, in_progress, and NOT verified/rejected/risk_accepted)');
  assert.equal(summary.overdue, 1, 'overdue = non-terminal AND past dueDate (only the open item with the 2026-01-01 due date)');
  assert.deepEqual(summary.byStatus, { open: 2, planned: 0, in_progress: 1, implemented: 0, verified: 1, deferred: 0, rejected: 1, risk_accepted: 1 }, 'byStatus is an exact distribution');
  ok('computeMeasuresSummary derives total/open/overdue/byStatus correctly, terminal statuses never count as overdue');
}

{
  const summary = computeMeasuresSummary({ measures: { items: [] } });
  assert.equal(summary.total, 0, 'an empty items array yields a zeroed summary, not a crash');
  ok('computeMeasuresSummary handles an empty measures slice');
}

{
  const summary = computeMeasuresSummary({ measures: { items: [{ status: 'not-a-real-status' }] } });
  assert.equal(summary.byStatus.open, 1, 'an unrecognized status defensively counts as open (matches normalizeMeasure\'s own default)');
  ok('computeMeasuresSummary never throws on a garbled measure item');
}

// ── aggregateAssessmentPortfolio: measures block ────────────────────────────────
const SYSTEM = { id: 'sys-1', reviewIntervalMonths: 12 };

{
  const assessments = [
    { id: 'a1', status: 'approved', summary: { riskClass: 'high' } },
    { id: 'a2', status: 'draft', summary: { riskClass: 'limited' } },
  ];
  const agg = aggregateAssessmentPortfolio(assessments, SYSTEM, Date.now());
  assert.equal(agg.measures, null, 'no assessment carries a measures slice -> the aggregate measures block is null (not zeroed/fabricated)');
  assert.equal(agg.worstRisk, 'high', 'existing fields (worstRisk) stay correct alongside the new measures field');
  ok('aggregateAssessmentPortfolio.measures is null when no linked assessment has a measures slice');
}

{
  const measuresA = { total: 3, open: 2, overdue: 1, byStatus: { open: 1, planned: 0, in_progress: 1, implemented: 0, verified: 1, deferred: 0, rejected: 0, risk_accepted: 0 } };
  const measuresB = { total: 2, open: 1, overdue: 0, byStatus: { open: 0, planned: 1, in_progress: 0, implemented: 0, verified: 0, deferred: 0, rejected: 1, risk_accepted: 0 } };
  const assessments = [
    { id: 'a1', status: 'approved', measures: measuresA },
    { id: 'a2', status: 'in_review', summary: { measures: measuresB } },
  ];
  const agg = aggregateAssessmentPortfolio(assessments, SYSTEM, Date.now());
  assert.deepEqual(agg.measures, {
    total: 5,
    open: 3,
    overdue: 1,
    byStatus: { open: 1, planned: 1, in_progress: 1, implemented: 0, verified: 1, deferred: 0, rejected: 1, risk_accepted: 0 },
    openItemsTotal: null,
    addressedOpenItems: null,
  }, 'measures sum correctly across BOTH shapes: a.measures (offline) and a.summary.measures (connected)');
  ok('aggregateAssessmentPortfolio sums measures across active assessments regardless of which shape (a.measures vs a.summary.measures) each carries');
}

{
  const measuresA = { total: 4, open: 4, overdue: 2, byStatus: { open: 4, planned: 0, in_progress: 0, implemented: 0, verified: 0, deferred: 0, rejected: 0, risk_accepted: 0 } };
  const assessments = [
    { id: 'a1', status: 'approved', measures: measuresA },
    { id: 'a2', status: 'archived', measures: { total: 99, open: 99, overdue: 99, byStatus: { open: 99, planned: 0, in_progress: 0, implemented: 0, verified: 0, deferred: 0, rejected: 0, risk_accepted: 0 } } },
  ];
  const agg = aggregateAssessmentPortfolio(assessments, SYSTEM, Date.now());
  assert.equal(agg.measures.total, 4, 'an archived assessment\'s measures are excluded from the sum, matching worstRisk/worstDsfa/freshness (active-only)');
  ok('aggregateAssessmentPortfolio excludes archived assessments from the measures sum');
}

{
  const agg = aggregateAssessmentPortfolio([], SYSTEM, Date.now());
  assert.equal(agg.measures, null, 'an empty portfolio (no assessments at all) never throws and yields measures: null');
  ok('aggregateAssessmentPortfolio tolerates an empty assessment list');
}

console.log(`\nMeasures aggregation gate: ${passed} checks passed`);
