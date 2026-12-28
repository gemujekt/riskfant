#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MEASURE_REPORT_MODULES,
  MEASURE_REPORT_SCOPE_POLICY,
  MeasureReportScopeError,
  deriveMeasureScopes,
  projectAssessmentMeasures,
  projectMeasuresForModule,
} from '../src/measures/measure-report-scope.js';

let passed = 0;
const ok = (message) => {
  console.log(`  ok ${message}`);
  passed += 1;
};

const AS_OF = '2026-07-12T12:00:00.000Z';
const base = (id, overrides = {}) => ({
  id,
  title: `Measure ${id}`,
  description: '',
  origin: { type: 'manual' },
  links: [],
  assessmentId: 'assessment-a',
  systemId: 'system-a',
  status: 'open',
  comments: [],
  history: [],
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-07-01T00:00:00.000Z',
  ...overrides,
});

const threat = base('M-THREAT', {
  origin: { type: 'threat' },
  links: [{ type: 'threat', threatId: 7 }],
});
const eu = base('M-EU', {
  origin: { type: 'euAiAct' },
  links: [{ type: 'euAiActObligation', obligationId: 'art-9', requirementKey: 'risk-system' }],
});
const gdpr = base('M-GDPR', {
  origin: { type: 'gdpr' },
  links: [{ type: 'gdprCheckpoint', flagId: 'art35-dpia' }],
});
const manualThreat = base('M-MANUAL-THREAT', {
  links: [{ type: 'threat', threatId: 8 }],
});
const cross = base('M-CROSS', {
  origin: { type: 'manual' },
  links: [
    { type: 'gdprCheckpoint', flagId: 'art32-security' },
    { type: 'threat', threatId: 9 },
    { type: 'euAiActObligation', obligationId: 'art-15', requirementKey: 'robustness' },
  ],
});
const unlinked = base('M-UNLINKED', { origin: { type: 'gdpr' } });
const mixed = [threat, eu, gdpr, manualThreat, cross, unlinked];

assert.deepEqual(MEASURE_REPORT_MODULES, ['threat', 'euAiAct', 'gdpr']);
assert.equal(MEASURE_REPORT_SCOPE_POLICY.originIsScope, false);
assert.equal(MEASURE_REPORT_SCOPE_POLICY.includeTerminalStatuses, true);
ok('policy constants codify typed-link scope and terminal inclusion');

assert.deepEqual(deriveMeasureScopes(threat).modules, ['threat']);
assert.deepEqual(deriveMeasureScopes(eu).modules, ['euAiAct']);
assert.deepEqual(deriveMeasureScopes(gdpr).modules, ['gdpr']);
assert.deepEqual(deriveMeasureScopes(cross).modules, ['threat', 'euAiAct', 'gdpr']);
assert.deepEqual(deriveMeasureScopes(unlinked).modules, []);
assert.ok(
  deriveMeasureScopes(unlinked).diagnostics.some(
    (entry) => entry.code === 'origin_without_typed_link',
  ),
  'origin-only entity must be diagnosed, not scoped',
);
ok('deriveMeasureScopes covers all modules, cross-links, and origin-only records');

const migratedLinkReview = deriveMeasureScopes({
  id: 'msr-linkreview1',
  origin: { type: 'euAiAct' },
  links: [
    {
      type: 'euAiActObligation',
      obligationId: 'handover',
      requirementKey: 'handover__2',
      linkMigrationStatus: 'review-required',
      linkMigrationReason: 'control-scope-is-narrower',
      candidateControlIds: ['handover.control.example'],
    },
  ],
});
assert.equal(migratedLinkReview.modules.includes('euAiAct'), true);
assert.equal(
  migratedLinkReview.diagnostics.some(
    (entry) => entry.code === 'eu_ai_act_link_review_required' && entry.severity === 'warning',
  ),
  true,
);
ok('review-required EU AI Act links remain scoped but surface an export diagnostic');

const threatResult = projectMeasuresForModule(mixed, { module: 'threat', asOf: AS_OF });
const euResult = projectMeasuresForModule(mixed, { module: 'euAiAct', asOf: AS_OF });
const gdprResult = projectMeasuresForModule(mixed, { module: 'gdpr', asOf: AS_OF });
assert.deepEqual(
  threatResult.items.map(({ id }) => id),
  ['M-CROSS', 'M-MANUAL-THREAT', 'M-THREAT'],
);
assert.deepEqual(
  euResult.items.map(({ id }) => id),
  ['M-CROSS', 'M-EU'],
);
assert.deepEqual(
  gdprResult.items.map(({ id }) => id),
  ['M-CROSS', 'M-GDPR'],
);
assert.equal(
  threatResult.items.some(({ id }) => id === 'M-UNLINKED'),
  false,
);
assert.equal(manualThreat.origin.type, 'manual', 'manual provenance is preserved');
ok('module matrix excludes foreign/unlinked records and includes manual/cross-linked records');

const unresolved = base('M-UNRESOLVED', {
  origin: { type: 'threat' },
  links: [{ type: 'gdprCheckpoint', flagId: '' }],
});
const unresolvedResult = projectMeasuresForModule([unresolved], { module: 'gdpr', asOf: AS_OF });
assert.equal(
  unresolvedResult.projectedCount,
  1,
  'supported unresolved link still grants membership',
);
assert.ok(unresolvedResult.diagnostics.some(({ code }) => code === 'unresolved_typed_link'));
assert.ok(unresolvedResult.diagnostics.some(({ code }) => code === 'origin_link_mismatch'));
assert.equal(unresolvedResult.items[0].reportScope.unresolvedLinkCount, 1);
ok('unresolved typed links remain visible and origin/link conflicts are diagnosed');

const otherAssessment = base('M-OTHER-ASSESSMENT', {
  assessmentId: 'assessment-b',
  links: [{ type: 'threat', threatId: 10 }],
});
const otherSystem = base('M-OTHER-SYSTEM', {
  systemId: 'system-b',
  links: [{ type: 'threat', threatId: 11 }],
});
const scoped = projectMeasuresForModule([otherAssessment, threat, otherSystem], {
  module: 'threat',
  assessmentId: 'assessment-a',
  systemId: 'system-a',
  asOf: AS_OF,
});
assert.deepEqual(
  scoped.items.map(({ id }) => id),
  ['M-THREAT'],
);
assert.equal(scoped.sourceCount, 3);
assert.equal(scoped.scope.scopedSourceCount, 1);
assert.equal(scoped.scope.excludedCount, 2);
ok('assessment and system scope is applied before module membership');

const statuses = [
  'open',
  'planned',
  'in_progress',
  'implemented',
  'verified',
  'deferred',
  'rejected',
  'risk_accepted',
].map((status, index) =>
  base(`M-S-${index}`, {
    title: status,
    status,
    links: [{ type: 'threat', threatId: index + 1 }],
  }),
);
const allStatuses = projectMeasuresForModule(statuses, {
  module: 'threat',
  asOf: AS_OF,
  statusFilter: ['open'],
});
assert.equal(allStatuses.projectedCount, 8, 'unknown UI filter option must not affect projection');
assert.deepEqual(Object.values(allStatuses.summary.byStatus), Array(8).fill(1));
assert.equal(allStatuses.summary.terminal, 3);
ok('all canonical statuses are included and UI-filter-shaped options are ignored');

const beforeEndOfDay = projectMeasuresForModule(
  [base('M-DUE', { dueDate: '2026-07-12', links: [{ type: 'threat', threatId: 1 }] })],
  { module: 'threat', asOf: new Date(2026, 6, 12, 23, 59, 59, 999) },
);
const afterEndOfDay = projectMeasuresForModule(
  [base('M-DUE', { dueDate: '2026-07-12', links: [{ type: 'threat', threatId: 1 }] })],
  { module: 'threat', asOf: new Date(2026, 6, 13) },
);
assert.equal(beforeEndOfDay.items[0].reportScope.isOverdue, false);
assert.equal(afterEndOfDay.items[0].reportScope.isOverdue, true);
assert.equal(afterEndOfDay.summary.overdue, 1);
const noClock = projectMeasuresForModule(afterEndOfDay.items, { module: 'threat' });
assert.equal(
  noClock.items[0].reportScope.isOverdue,
  false,
  'missing asOf never reads the wall clock',
);
assert.equal(noClock.scope.asOf, null);
ok('overdue uses the injected asOf and the exact end-of-day boundary');

const unordered = [
  base('M-B', { title: 'Beta', status: 'planned', links: [{ type: 'threat', threatId: 1 }] }),
  base('M-C', {
    title: 'Charlie',
    status: 'open',
    priority: 'low',
    links: [{ type: 'threat', threatId: 2 }],
  }),
  base('M-A', {
    title: 'Alpha',
    status: 'open',
    priority: 'high',
    links: [{ type: 'threat', threatId: 3 }],
  }),
];
const original = structuredClone(unordered);
const forward = projectMeasuresForModule(unordered, { module: 'threat', asOf: AS_OF });
const reverse = projectMeasuresForModule([...unordered].reverse(), {
  module: 'threat',
  asOf: AS_OF,
});
assert.deepEqual(forward, reverse, 'result must not depend on source array order');
assert.deepEqual(
  forward.items.map(({ id }) => id),
  ['M-A', 'M-C', 'M-B'],
);
assert.deepEqual(unordered, original, 'input entities and arrays must not be mutated');
ok('projection is deterministically sorted and does not mutate its input');

const exactDuplicate = structuredClone(threat);
const deduped = projectMeasuresForModule([threat, exactDuplicate], {
  module: 'threat',
  asOf: AS_OF,
  strict: true,
});
assert.equal(deduped.projectedCount, 1);
assert.ok(deduped.diagnostics.some(({ code }) => code === 'duplicate_measure_id_deduplicated'));

const conflict = { ...structuredClone(threat), title: 'Conflicting title' };
const lenientConflict = projectMeasuresForModule([threat, conflict], {
  module: 'threat',
  asOf: AS_OF,
});
assert.equal(lenientConflict.projectedCount, 1);
assert.ok(lenientConflict.diagnostics.some(({ code }) => code === 'duplicate_measure_id_conflict'));
assert.throws(
  () =>
    projectMeasuresForModule([threat, conflict], {
      module: 'threat',
      asOf: AS_OF,
      strict: true,
    }),
  (error) =>
    error instanceof MeasureReportScopeError && error.code === 'duplicate_measure_id_conflict',
);
ok('same IDs deduplicate exact entities and strict mode rejects conflicting entities');

const foreignDuplicate = base('GDPR-SECRET-DUPLICATE', {
  links: [{ type: 'gdprCheckpoint', flagId: 'art32-foreign-only' }],
});
const foreignOnlyThreatResult = projectMeasuresForModule(
  [foreignDuplicate, structuredClone(foreignDuplicate)],
  {
    module: 'threat',
    asOf: AS_OF,
    strict: true,
  },
);
assert.equal(foreignOnlyThreatResult.projectedCount, 0);
assert.equal(
  foreignOnlyThreatResult.diagnostics.some(
    ({ measureId }) => measureId === 'GDPR-SECRET-DUPLICATE',
  ),
  false,
);
const foreignOnlyGdprResult = projectMeasuresForModule(
  [foreignDuplicate, structuredClone(foreignDuplicate)],
  {
    module: 'gdpr',
    asOf: AS_OF,
    strict: true,
  },
);
assert.ok(
  foreignOnlyGdprResult.diagnostics.some(
    ({ code, measureId }) =>
      code === 'duplicate_measure_id_deduplicated' && measureId === 'GDPR-SECRET-DUPLICATE',
  ),
);
const foreignConflict = { ...structuredClone(foreignDuplicate), title: 'Foreign conflict' };
const foreignConflictThreatResult = projectMeasuresForModule([foreignDuplicate, foreignConflict], {
  module: 'threat',
  asOf: AS_OF,
  strict: true,
});
assert.equal(foreignConflictThreatResult.projectedCount, 0);
assert.deepEqual(foreignConflictThreatResult.diagnostics, []);
const foreignConflictGdprResult = projectMeasuresForModule([foreignDuplicate, foreignConflict], {
  module: 'gdpr',
  asOf: AS_OF,
});
assert.ok(
  foreignConflictGdprResult.diagnostics.some(
    ({ code, measureId }) =>
      code === 'duplicate_measure_id_conflict' && measureId === 'GDPR-SECRET-DUPLICATE',
  ),
);
ok('module diagnostics and strict validation never disclose or block on foreign-only measures');

const missingId = base('', {
  title: 'Anonymous audit record',
  links: [{ type: 'threat', threatId: 99 }],
});
const lenientMissingId = projectMeasuresForModule([missingId], {
  module: 'threat',
  asOf: AS_OF,
});
assert.equal(lenientMissingId.projectedCount, 1);
assert.ok(lenientMissingId.diagnostics.some(({ code }) => code === 'missing_measure_id'));
assert.throws(
  () =>
    projectMeasuresForModule([missingId], {
      module: 'threat',
      asOf: AS_OF,
      strict: true,
    }),
  (error) => error instanceof MeasureReportScopeError && error.code === 'missing_measure_id',
);
assert.throws(
  () => projectAssessmentMeasures([missingId], { asOf: AS_OF, strict: true }),
  (error) => error instanceof MeasureReportScopeError && error.code === 'missing_measure_id',
);
ok('strict formal exports reject measures without stable audit IDs');

const assessment = projectAssessmentMeasures(mixed, {
  assessmentId: 'assessment-a',
  systemId: 'system-a',
  asOf: AS_OF,
});
assert.equal(assessment.projectedCount, 6);
assert.deepEqual(
  assessment.unscopedItems.map(({ id }) => id),
  ['M-UNLINKED'],
);
assert.deepEqual(
  assessment.byModule.threat.items.map(({ id }) => id),
  threatResult.items.map(({ id }) => id),
);
assert.deepEqual(
  assessment.byModule.euAiAct.items.map(({ id }) => id),
  euResult.items.map(({ id }) => id),
);
assert.deepEqual(
  assessment.byModule.gdpr.items.map(({ id }) => id),
  gdprResult.items.map(({ id }) => id),
);
ok('assessment projection preserves unscoped records and exposes all module projections');

assert.throws(
  () => projectMeasuresForModule([], { module: 'manual', asOf: AS_OF }),
  (error) => error instanceof MeasureReportScopeError && error.code === 'invalid_module',
);
const source = readFileSync(
  new URL('../src/measures/measure-report-scope.js', import.meta.url),
  'utf8',
);
assert.doesNotMatch(source, /Date\.now\s*\(/, 'pure scope policy must not read the clock');
ok('invalid modules fail explicitly and policy has no Date.now dependency');

console.log(`\nMeasure report scope tests passed (${passed}).\n`);
