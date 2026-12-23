#!/usr/bin/env node
/**
 * Unit tests for src/data/threats/state-shape.js
 */
import {
  CANONICAL_STATE_VERSION,
  blankEntry,
  normalizePlannedItem,
  isAliasShape,
  isCanonicalShape,
  normalizeEntry,
  normalizeThreatsSlice,
  readRelevant,
  readS,
  readInherent,
  readResidual,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  readMitigationTexts,
  hasThreatAssessmentData,
  withRelevant,
  withS,
  withInherentField,
  withResidualField,
  withJustification,
  withNonRelevanceJustification,
  withPlannedItems,
  computeAssessmentSeal,
} from '../src/data/threats/state-shape.js';

const { resolvePanelAssessment } = await import('../src/data/risk-model/evaluation.js');
const RISKFANT_DEFAULT = (await import('../src/data/risk-models/riskfant-default.js')).default;

let pass = 0,
  fail = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    fail++;
    failures.push({ name, err });
    console.log(`  ✗ ${name}\n    ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}
function assertEq(a, b, msg) {
  if (a !== b)
    throw new Error(
      `${msg || 'Not equal'}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`,
    );
}
function deepEq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function assertDeep(a, b, msg) {
  if (!deepEq(a, b))
    throw new Error(
      `${msg || 'Not deeply equal'}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`,
    );
}

/**
 * Attach a valid assessment-state block to a raw entry. `values` carries the
 * canonical scoring values the seal covers; it defaults to the entry itself
 * (canonical keys). Entries without a matching seal read as unassessed.
 */
function sealed(raw, values = raw) {
  return {
    ...raw,
    assessmentState: {
      v: 1,
      inherent: { origin: 'user' },
      residual: { origin: 'user' },
      seal: computeAssessmentSeal(values),
    },
  };
}

console.log('\n=== state-shape unit tests ===\n');

// ---------- Version & blank ----------
test('CANONICAL_STATE_VERSION is 1', () => assertEq(CANONICAL_STATE_VERSION, 1));

test('blankEntry returns canonical defaults (axes null, sealed block)', () => {
  const b = blankEntry();
  assertDeep(b, {
    relevant: null,
    s: null,
    brutto: { lto: null, vf: null },
    netto: { lto: null, vf: null },
    begruendung: '',
    neinBegruendung: '',
    plannedItems: [],
    modelValues: { shared: {}, inherent: {}, residual: {} },
    assessmentState: {
      v: 1,
      inherent: { origin: null },
      residual: { origin: null },
      seal: b.assessmentState.seal,
    },
  });
  assert(/^[0-9a-f]{8}$/.test(b.assessmentState.seal), 'seal is FNV-1a-32 hex');
});

// ---------- Predicates ----------
test('isCanonicalShape detects an entry with canonical keys', () => {
  assert(isCanonicalShape({ brutto: { lto: 1, vf: 2 } }));
  assert(isCanonicalShape({ begruendung: 'x' }));
  assert(isCanonicalShape({ plannedItems: [] }));
});

test('isAliasShape detects an entry with alias keys', () => {
  assert(isAliasShape({ inherent: { lto: 1 } }));
  assert(isAliasShape({ residual: {} }));
  assert(isAliasShape({ justification: 'x' }));
  assert(isAliasShape({ mitigations: [] }));
});

test('neither predicate matches empty object', () => {
  assert(!isCanonicalShape({}));
  assert(!isAliasShape({}));
});

// ---------- normalizeEntry ----------
test('normalizeEntry on undefined returns blank', () => {
  assertDeep(normalizeEntry(undefined), blankEntry());
});

test('normalizeEntry on null returns blank', () => {
  assertDeep(normalizeEntry(null), blankEntry());
});

test('normalizeEntry passes a sealed canonical entry through unchanged', () => {
  const entry = sealed({
    relevant: true,
    s: 2,
    brutto: { lto: 3, vf: 2 },
    netto: { lto: 2, vf: 1 },
    begruendung: 'weil',
    neinBegruendung: '',
    plannedItems: [{ source: 'custom', text: 'x' }],
  });
  const norm = normalizeEntry(entry);
  assertEq(norm.relevant, true);
  assertEq(norm.s, 2);
  assertDeep(norm.brutto, { lto: 3, vf: 2 });
  assertDeep(norm.netto, { lto: 2, vf: 1 });
  assertEq(norm.begruendung, 'weil');
  assertEq(norm.plannedItems.length, 1);
  assertEq(norm.assessmentState.seal, entry.assessmentState.seal);
});

test('normalizeEntry reads the scoring axes of an entry without a matching seal as unassessed', () => {
  const raw = {
    relevant: true,
    s: 2,
    brutto: { lto: 3, vf: 2 },
    netto: { lto: 2, vf: 1 },
    begruendung: 'weil',
    plannedItems: [{ source: 'custom', text: 'x' }],
  };
  for (const entry of [raw, { ...sealed(raw), s: 3 }]) {
    const norm = normalizeEntry(entry);
    assertEq(norm.s, null);
    assertDeep(norm.brutto, { lto: null, vf: null });
    assertDeep(norm.netto, { lto: null, vf: null });
    assertEq(norm.relevant, true, 'relevance stays');
    assertEq(norm.begruendung, 'weil', 'texts stay');
    assertEq(norm.plannedItems.length, 1, 'measures stay');
    assertDeep(norm.assessmentState.inherent, { origin: null });
  }
});

test('normalizeEntry translates alias keys to canonical keys', () => {
  const aliased = sealed(
    {
      relevant: true,
      inherent: { lto: 3, vf: 2, s: 2 },
      residual: { lto: 1, vf: 1, s: 2 },
      justification: 'why',
      mitigations: ['m1', 'm2'],
    },
    { s: 2, brutto: { lto: 3, vf: 2 }, netto: { lto: 1, vf: 1 } },
  );
  const norm = normalizeEntry(aliased);
  assertEq(norm.relevant, true);
  assertEq(norm.s, 2);
  assertDeep(norm.brutto, { lto: 3, vf: 2 });
  assertDeep(norm.netto, { lto: 1, vf: 1 });
  assertEq(norm.begruendung, 'why');
  assertEq(norm.plannedItems.length, 2);
  assertDeep(norm.plannedItems[0], { source: 'custom', text: 'm1' });
});

test('normalizeEntry on mixed keys: the canonical key wins', () => {
  const mixed = sealed(
    {
      relevant: false,
      s: 3,
      brutto: { lto: 4 }, // canonical lto
      inherent: { lto: 99, vf: 2 }, // the alias vf fills in because brutto.vf is undefined
      begruendung: 'canonical-text',
      justification: 'alias-text',
    },
    { s: 3, brutto: { lto: 4, vf: 2 } },
  );
  const norm = normalizeEntry(mixed);
  assertEq(norm.relevant, false);
  assertEq(norm.s, 3);
  assertEq(norm.brutto.lto, 4, 'canonical lto wins');
  assertEq(norm.brutto.vf, 2, 'alias vf fills in');
  assertEq(norm.begruendung, 'canonical-text', 'canonical text wins');
});

test('normalizeEntry reads non-finite numbers as unassessed (null)', () => {
  const n = normalizeEntry({ s: 'abc', brutto: { lto: NaN, vf: Infinity } });
  assertEq(n.s, null);
  assertEq(n.brutto.lto, null);
  assertEq(n.brutto.vf, null, 'Infinity reads as null');
  assertEq(readInherent(n).score, 0, 'numeric readers stay API-stable (null reads as 0)');
});

test('normalizeEntry never mutates input', () => {
  const orig = { relevant: true, plannedItems: [{ source: 'custom', text: 'x' }] };
  const snap = JSON.stringify(orig);
  normalizeEntry(orig);
  assertEq(JSON.stringify(orig), snap);
});

test('hasThreatAssessmentData protects hidden-with-data profile cases', () => {
  assert(!hasThreatAssessmentData(blankEntry()), 'blank entry has no user data');
  assert(hasThreatAssessmentData({ relevant: false }), 'explicit non-relevance is user data');
  assert(
    hasThreatAssessmentData(sealed({ brutto: { lto: 2, vf: 0 } })),
    'inherent score input is user data',
  );
  assert(
    hasThreatAssessmentData({ plannedItems: [{ source: 'custom', text: 'Control owner review' }] }),
    'planned mitigation is user data',
  );
});

// ---------- normalizeThreatsSlice ----------
test('normalizeThreatsSlice: empty input', () => {
  assertDeep(normalizeThreatsSlice(null), {});
  assertDeep(normalizeThreatsSlice(undefined), {});
  assertDeep(normalizeThreatsSlice({}), {});
});

test('normalizeThreatsSlice: mixed keys + meta passthrough', () => {
  const slice = {
    1: sealed({ relevant: true, brutto: { lto: 1, vf: 1 } }),
    2: sealed({ relevant: false, inherent: { lto: 2, vf: 1 } }, { brutto: { lto: 2, vf: 1 } }),
    evaluatedCount: 2,
  };
  const out = normalizeThreatsSlice(slice);
  assertEq(out['1'].relevant, true);
  assertEq(out['1'].brutto.lto, 1);
  assertEq(out['2'].brutto.lto, 2, 'the alias key inherent became brutto');
  assertEq(out.evaluatedCount, 2, 'meta passthrough');
});

test('normalizeThreatsSlice: does not mutate input', () => {
  const slice = { 1: { relevant: true, inherent: { lto: 3, vf: 0, s: 1 } } };
  const snap = JSON.stringify(slice);
  normalizeThreatsSlice(slice);
  assertEq(JSON.stringify(slice), snap);
});

// ---------- Read helpers ----------
test('readRelevant: returns boolean or null', () => {
  assertEq(readRelevant({ relevant: true }), true);
  assertEq(readRelevant({ relevant: false }), false);
  assertEq(readRelevant({ relevant: 'yes' }), null);
  assertEq(readRelevant({}), null);
  assertEq(readRelevant(null), null);
});

test('readS: top-level wins, fallback to residual.s, then inherent.s', () => {
  assertEq(readS({ s: 3 }), 3);
  assertEq(readS({ residual: { s: 2 } }), 2);
  assertEq(readS({ inherent: { s: 1 } }), 1);
  assertEq(readS({}), 0);
  assertEq(readS({ s: 2, residual: { s: 1 } }), 2, 'top-level wins');
});

test('readInherent: score = lto + vf + s', () => {
  const r = readInherent({ s: 1, brutto: { lto: 3, vf: 2 } });
  assertDeep(r, { lto: 3, vf: 2, s: 1, score: 6 });
});

test('readInherent: falls through to modern', () => {
  const r = readInherent({ inherent: { lto: 2, vf: 1, s: 1 } });
  assertDeep(r, { lto: 2, vf: 1, s: 1, score: 4 });
});

test('readResidual: score = lto + vf + s', () => {
  const r = readResidual({ s: 2, netto: { lto: 1, vf: 1 } });
  assertDeep(r, { lto: 1, vf: 1, s: 2, score: 4 });
});

test('readJustification: canonical key, then alias key', () => {
  assertEq(readJustification({ begruendung: 'L' }), 'L');
  assertEq(readJustification({ justification: 'M' }), 'M');
  assertEq(readJustification({ begruendung: 'L', justification: 'M' }), 'L');
  assertEq(readJustification({}), '');
});

test('readNonRelevanceJustification: canonical key, then alias key', () => {
  assertEq(readNonRelevanceJustification({ neinBegruendung: 'L' }), 'L');
  assertEq(readNonRelevanceJustification({ nonRelevanceJustification: 'M' }), 'M');
  assertEq(readNonRelevanceJustification({}), '');
});

test('readPlannedItems: plannedItems', () => {
  const items = readPlannedItems({
    plannedItems: [
      { source: 'recommended', text: 'A' },
      { source: 'custom', text: 'B' },
      null,
      { source: 'invalid', noText: 1 },
    ],
  });
  assertEq(items.length, 2);
  assertDeep(items[0], { source: 'recommended', text: 'A' });
  assertDeep(items[1], { source: 'custom', text: 'B' });
});

test('readPlannedItems: alias key mitigations → custom source', () => {
  const items = readPlannedItems({ mitigations: ['x', '', 'y'] });
  assertEq(items.length, 2);
  assertDeep(items[0], { source: 'custom', text: 'x' });
  assertDeep(items[1], { source: 'custom', text: 'y' });
});

test('readPlannedItems: future governance fields are preserved', () => {
  const items = readPlannedItems({
    plannedMitigations: [
      {
        source: 'recommended',
        text: 'Rotate API keys',
        status: 'umsetzung',
        verantwortlich: 'Security',
        faellig: '2026-06-30',
        evidence: ['ticket-123', 'runbook'],
        control_id: 'CTRL-17',
      },
    ],
  });
  assertDeep(items[0], {
    source: 'recommended',
    text: 'Rotate API keys',
    status: 'in_progress',
    owner: 'Security',
    dueDate: '2026-06-30',
    evidence: ['ticket-123', 'runbook'],
    controlId: 'CTRL-17',
  });
});

test('readMitigationTexts: strips wrapper', () => {
  const texts = readMitigationTexts({
    plannedItems: [
      { source: 'custom', text: 'A' },
      { source: 'recommended', text: 'B' },
    ],
  });
  assertDeep(texts, ['A', 'B']);
});

// ---------- Write helpers (canonical) ----------
test('withRelevant: round-trip', () => {
  const e = withRelevant(undefined, true);
  assertEq(e.relevant, true);
  const e2 = withRelevant(e, false);
  assertEq(e2.relevant, false);
  const e3 = withRelevant(e2, 'not a bool');
  assertEq(e3.relevant, null);
});

test('withS: clamps to 0..3', () => {
  assertEq(withS(undefined, 2).s, 2);
  assertEq(withS(undefined, -5).s, 0);
  assertEq(withS(undefined, 10).s, 3);
  assertEq(withS(undefined, 'abc').s, 0);
});

test('withInherentField: writes brutto', () => {
  const e = withInherentField(undefined, 'lto', 3);
  assertEq(e.brutto.lto, 3);
  const e2 = withInherentField(e, 'vf', 2);
  assertEq(e2.brutto.vf, 2);
  assertEq(e2.brutto.lto, 3, 'lto preserved');
});

test('withInherentField: rejects unknown field', () => {
  const e = withInherentField(undefined, 'xyz', 5);
  assertEq(e.brutto.lto, null, 'no write');
});

test('withResidualField: writes netto', () => {
  const e = withResidualField(undefined, 'lto', 2);
  assertEq(e.netto.lto, 2);
  const e2 = withResidualField(e, 'vf', 1);
  assertEq(e2.netto.vf, 1);
});

test('withJustification: writes canonical text', () => {
  const e = withJustification(undefined, 'hello');
  assertEq(e.begruendung, 'hello');
  const e2 = withJustification({ justification: 'modern' }, 'override');
  assertEq(e2.begruendung, 'override');
});

test('withNonRelevanceJustification: writes neinBegruendung', () => {
  const e = withNonRelevanceJustification(undefined, 'n/a');
  assertEq(e.neinBegruendung, 'n/a');
});

test('withPlannedItems: filters and normalises', () => {
  const e = withPlannedItems(undefined, [
    { source: 'custom', text: 'a' },
    { source: 'fancy', text: 'b' }, // source → custom
    { source: 'recommended', text: 'c' },
    null,
    { source: 'custom' }, // invalid
  ]);
  assertEq(e.plannedItems.length, 3);
  assertEq(e.plannedItems[1].source, 'custom', 'unknown source normalised');
  assertEq(e.plannedItems[2].source, 'recommended');
});

test('withPlannedItems: keeps planned mitigation governance metadata', () => {
  const e = withPlannedItems(undefined, [
    {
      source: 'recommended',
      text: 'Evidence collection',
      status: 'blocked',
      owner: 'Risk Office',
      due: '2026-07-15',
      nachweis: 'GRC-42',
      controlRef: 'AI-CTRL-009',
    },
  ]);
  assertDeep(e.plannedItems[0], {
    source: 'recommended',
    text: 'Evidence collection',
    status: 'blocked',
    owner: 'Risk Office',
    dueDate: '2026-07-15',
    evidence: 'GRC-42',
    controlId: 'AI-CTRL-009',
  });
});

test('normalizePlannedItem: accepts title/name fallback for imports', () => {
  const item = normalizePlannedItem({
    title: 'Fallback title',
    responsible: 'Owner',
    controlId: 'C-1',
  });
  assertDeep(item, {
    source: 'custom',
    text: 'Fallback title',
    owner: 'Owner',
    controlId: 'C-1',
  });
});

// ---------- Round-trip: alias keys → canonical → read ----------
test('round-trip: alias-key input → canonical write → read-helpers yield same values', () => {
  const aliased = sealed(
    {
      relevant: true,
      inherent: { lto: 3, vf: 2, s: 2 },
      residual: { lto: 1, vf: 1, s: 2 },
      justification: 'why',
      mitigations: ['m1'],
    },
    { s: 2, brutto: { lto: 3, vf: 2 }, netto: { lto: 1, vf: 1 } },
  );
  const canonical = normalizeEntry(aliased);
  // A write through the canonical helpers keeps the values read from alias keys.
  const step = withResidualField(canonical, 'lto', 0);
  assertEq(readInherent(step).score, 3 + 2 + 2);
  assertEq(step.netto.vf, 1, 'the other residual axis stays');
  const residual = resolvePanelAssessment(step, 'residual', RISKFANT_DEFAULT);
  assertEq(residual.status, 'assessed');
  assertEq(residual.score, 0 + 1 + 2);
  assertEq(step.s, 2, 'the shared S stays');
  assertEq(readJustification(step), 'why');
});

// ---------- Round-trip: canonical → canonical → read ----------
test('round-trip: canonical input → canonical write → read-helpers yield same values', () => {
  const entry = sealed({
    relevant: false,
    s: 1,
    brutto: { lto: 2, vf: 3 },
    netto: { lto: 0, vf: 1 },
    begruendung: 'L',
    neinBegruendung: 'X',
    plannedItems: [{ source: 'recommended', text: 'A' }],
  });
  const canonical = normalizeEntry(entry);
  assertEq(readRelevant(canonical), false);
  assertEq(readInherent(canonical).score, 2 + 3 + 1);
  assertEq(readResidual(canonical).score, 0 + 1 + 1);
  assertEq(readNonRelevanceJustification(canonical), 'X');
  assertEq(readPlannedItems(canonical).length, 1);
});

console.log(`\n${pass}/${pass + fail} passed`);
if (fail > 0) {
  console.log(`\n❌ ${fail} failure(s):`);
  for (const f of failures) console.log(`  - ${f.name}: ${f.err.message}`);
  process.exit(1);
}
process.exit(0);
