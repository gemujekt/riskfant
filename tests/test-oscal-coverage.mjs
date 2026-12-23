/**
 * OSCAL coverage — the assessment-results result must declare the
 * controls it ACTUALLY reviewed (include-controls) rather than over-claiming with
 * include-all, and must carry a coverage prop of the form `n/total` where n = the
 * number of reviewed control groups (= findings) and total = the catalog control
 * count. POA&M and component-definition are intentionally untouched by this test.
 *
 * Plain Node ESM, no test framework (matches tests/test-annex-export-engine.mjs).
 */
import assert from 'node:assert/strict';
import {
  buildOscalAssessmentResults,
  buildEuAiActCatalog,
  ANNEX_OSCAL_NS,
} from '../src/export/annex-export-engine.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n    ${err.message}`);
  }
}

// A small production-shaped model: rows reference a handful of distinct articles,
// so groupRowsByControl yields a KNOWN subset of the catalog (not all controls).
// "Art. 16(f), Art. 47" is multi-article on purpose → surfaces BOTH art-16 and art-47.
const REQUIREMENT_ROWS = [
  {
    obligationId: 'p',
    obligationTitle: 'Provider',
    article: 'Art. 9(1)',
    requirement: 'RMS',
    checked: true,
  },
  {
    obligationId: 'p',
    obligationTitle: 'Provider',
    article: 'Art. 10(2)',
    requirement: 'Data gov',
    checked: false,
  },
  {
    obligationId: 'p',
    obligationTitle: 'Provider',
    article: 'Art. 12',
    requirement: 'Logging',
    checked: true,
  },
  {
    obligationId: 'p',
    obligationTitle: 'Provider',
    article: 'Art. 16(f), Art. 47',
    requirement: 'DoC',
    checked: false,
  },
];

const MODEL = {
  schemaVersion: 'eu-ai-act-xlsx/v1',
  riskClass: 'high',
  entityType: 'provider',
  highRisk: true,
  project: { name: 'Credit Scoring', appId: 'APP-77', grcRefId: 'GRC-12' },
  requirementRows: REQUIREMENT_ROWS,
};

const META = {
  generatedAt: '2026-06-20T09:00:00.000Z',
  documentVersion: 'v1.0',
  lang: 'en',
  system: { id: 'APP-77', name: 'Credit Scoring', appId: 'APP-77', grcRefId: 'GRC-12' },
};

// Authoritative catalog total (same source the coverage denominator is derived from).
function catalogTotal(model, meta) {
  const catalog = buildEuAiActCatalog(model, meta).catalog;
  const controls = catalog.groups.flatMap((g) => g.controls || []);
  return controls.length;
}

// Reviewed control-ids the fixture is expected to produce: art-9, art-10, art-12,
// art-16 and art-47 (the multi-article row splits into both). Five distinct controls.
const EXPECTED_REVIEWED = [
  'eu-ai-act-art-9',
  'eu-ai-act-art-10',
  'eu-ai-act-art-12',
  'eu-ai-act-art-16',
  'eu-ai-act-art-47',
];

test('P3 (a): reviewed-controls uses include-controls with the reviewed ids, not include-all', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  const result = sar.results[0];
  const selections = result['reviewed-controls']['control-selections'];
  assert.ok(
    Array.isArray(selections) && selections.length === 1,
    'exactly one control-selection expected',
  );
  const sel = selections[0];
  assert.ok(!('include-all' in sel), 'must NOT declare include-all when controls were reviewed');
  assert.ok(Array.isArray(sel['include-controls']), 'include-controls must be an array');
  const ids = sel['include-controls'].map((c) => c['control-id']);
  assert.deepEqual(
    [...ids].sort(),
    [...EXPECTED_REVIEWED].sort(),
    'include-controls must list exactly the reviewed control-ids',
  );
});

test('P3 (b): a coverage prop with ns/name/value in n/total format exists on the result', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  const result = sar.results[0];
  assert.ok(Array.isArray(result.props), 'result.props must be an array');
  const cov = result.props.find((p) => p.name === 'coverage');
  assert.ok(cov, 'coverage prop must exist');
  assert.equal(cov.ns, ANNEX_OSCAL_NS, 'coverage prop ns must be the annex OSCAL namespace');
  assert.match(cov.value, /^\d+\/\d+$/, "coverage value must be 'n/total'");
});

test('P3 (c): coverage n equals the number of findings / reviewed control groups', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  const result = sar.results[0];
  const cov = result.props.find((p) => p.name === 'coverage');
  const [n, total] = cov.value.split('/').map(Number);

  const findingCount = Array.isArray(result.findings) ? result.findings.length : 0;
  const selectedCount =
    result['reviewed-controls']['control-selections'][0]['include-controls'].length;

  assert.equal(n, findingCount, 'coverage n must equal the finding count');
  assert.equal(n, selectedCount, 'coverage n must equal the number of selected controls');
  assert.equal(
    n,
    EXPECTED_REVIEWED.length,
    'coverage n must equal the expected reviewed-control count',
  );
  assert.equal(
    total,
    catalogTotal(MODEL, META),
    'coverage total must equal the catalog control count',
  );
  assert.ok(
    n < total,
    'a partial run must report fewer reviewed controls than the catalog total (no over-claim)',
  );
});

test('P3 (empty): a model with no requirement rows falls back to include-all and reports 0/total', () => {
  const emptyModel = { ...MODEL, requirementRows: [] };
  const sar = buildOscalAssessmentResults(emptyModel, META)['assessment-results'];
  const result = sar.results[0];
  const sel = result['reviewed-controls']['control-selections'][0];
  // include-controls with minItems 1 would be schema-invalid when empty → include-all.
  assert.ok(
    'include-all' in sel,
    'empty run must fall back to include-all (avoids empty include-controls)',
  );
  assert.ok(!('include-controls' in sel), 'empty run must not emit an empty include-controls');
  const cov = result.props.find((p) => p.name === 'coverage');
  assert.ok(cov, 'coverage prop must exist even for an empty run');
  const [n, total] = cov.value.split('/').map(Number);
  assert.equal(n, 0, 'empty run reviews 0 controls');
  assert.ok(total > 0, 'catalog total is still positive for an empty run');
});

test('P3 (determinism): two identical builds produce byte-identical assessment-results', () => {
  assert.equal(
    JSON.stringify(buildOscalAssessmentResults(MODEL, META)),
    JSON.stringify(buildOscalAssessmentResults(MODEL, META)),
  );
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
