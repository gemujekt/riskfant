/**
 * Bridge test: the SPA module src/data/threats/state-shape.js re-exports the
 * core threats/state-shape surface. We import BOTH and assert deep equality of
 * every exported function across a battery of canonical/alias/mixed/edge
 * inputs, so the bridge can never drift from the core.
 *
 * Pure Node (node:test), no jsdom.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

const core = await import('../dist/threats/state-shape.js');
const bridge = await import(resolve(repoRoot, 'src/data/threats/state-shape.js'));

// ── Input battery covering both shapes, mixed, governance fields, edge cases ──
const ENTRIES = [
  undefined,
  null,
  {},
  { relevant: true },
  { relevant: false },
  { relevant: null },
  { relevant: 'yes' }, // non-boolean → null
  { s: 2, brutto: { lto: 4, vf: 3 }, netto: { lto: 1, vf: 1 }, begruendung: 'canonical text' },
  {
    inherent: { lto: 3, vf: 2, s: 1 },
    residual: { lto: 1, vf: 0, s: 1 },
    justification: 'alias text',
    mitigations: ['m1', 'm2', ''],
  },
  { s: 3, residual: { s: 2 }, inherent: { s: 1 } }, // s precedence
  { brutto: { lto: 4 }, inherent: { lto: 9, vf: 5 } }, // brutto wins lto, inherent fills vf
  { neinBegruendung: 'not relevant', nonRelevanceJustification: 'should-be-ignored' },
  {
    plannedItems: [
      {
        source: 'recommended',
        text: 'do x',
        status: 'In Progress',
        owner: 'Alice',
        dueDate: '2026-01-01',
        evidence: ['e1', 'e2'],
        controlId: 'C-1',
      },
    ],
  },
  {
    plannedItems: [
      { name: 'fallback name only' },
      { title: 'title fallback' },
      { text: '' },
      'bare string',
    ],
  },
  { plannedMitigations: [{ text: 'pm' }] },
  { mitigations: ['mod1', '', 'mod2'] },
  { massnahmen: 'plain note', comment: 'a comment' },
  { modelValues: { shared: { s: 2 }, inherent: { likelihood: 3 }, residual: { likelihood: 1 } } },
  { modelValues: 'not-an-object' },
  {
    relevant: true,
    s: 1,
    brutto: { lto: 2, vf: 2 },
    netto: { lto: 1, vf: 1 },
    begruendung: 'b',
    neinBegruendung: 'nb',
    plannedItems: [{ text: 'p', source: 'custom' }],
    massnahmen: 'm',
    modelValues: { shared: {}, inherent: {}, residual: {} },
  },
  { status: 'BLOCKED', evidence: 'single-evidence' },
  {
    plannedItems: [
      {
        text: 't',
        status: 'umsetzung',
        faellig: '2026-02-02',
        verantwortlich: 'Bob',
        nachweis: 'n',
        kontrollId: 'K-9',
      },
    ],
  },
];

const IDS = [
  '',
  null,
  undefined,
  0,
  1,
  5,
  50,
  999,
  '1',
  'T-001',
  'T-050',
  't-007',
  'T-1',
  'abc',
  '  T-003  ',
];

test('version constants match', () => {
  assert.equal(core.CANONICAL_STATE_VERSION, bridge.CANONICAL_STATE_VERSION);
  assert.equal(core.CANONICAL_STATE_VERSION, 1);
});

test('id conversion helpers match across the id battery', () => {
  for (const id of IDS) {
    assert.deepEqual(
      core.stableThreatIdFromNumber(id),
      bridge.stableThreatIdFromNumber(id),
      `stableThreatIdFromNumber(${JSON.stringify(id)})`,
    );
    assert.deepEqual(
      core.numberFromStableThreatId(id),
      bridge.numberFromStableThreatId(id),
      `numberFromStableThreatId(${JSON.stringify(id)})`,
    );
    assert.deepEqual(
      core.threatStateKeys(id),
      bridge.threatStateKeys(id),
      `threatStateKeys(${JSON.stringify(id)})`,
    );
  }
});

test('normalizeEntry is byte-identical across the entry battery', () => {
  for (const e of ENTRIES) {
    assert.deepEqual(
      core.normalizeEntry(e),
      bridge.normalizeEntry(e),
      `normalizeEntry(${JSON.stringify(e)})`,
    );
  }
});

test('predicates + read helpers are byte-identical across the entry battery', () => {
  for (const e of ENTRIES) {
    assert.equal(
      core.isAliasShape(e),
      bridge.isAliasShape(e),
      `isAliasShape(${JSON.stringify(e)})`,
    );
    assert.equal(
      core.isCanonicalShape(e),
      bridge.isCanonicalShape(e),
      `isCanonicalShape(${JSON.stringify(e)})`,
    );
    assert.equal(
      core.readRelevant(e),
      bridge.readRelevant(e),
      `readRelevant(${JSON.stringify(e)})`,
    );
    assert.equal(core.readS(e), bridge.readS(e), `readS(${JSON.stringify(e)})`);
    assert.deepEqual(
      core.readInherent(e),
      bridge.readInherent(e),
      `readInherent(${JSON.stringify(e)})`,
    );
    assert.deepEqual(
      core.readResidual(e),
      bridge.readResidual(e),
      `readResidual(${JSON.stringify(e)})`,
    );
    assert.equal(
      core.readJustification(e),
      bridge.readJustification(e),
      `readJustification(${JSON.stringify(e)})`,
    );
    assert.equal(
      core.readNonRelevanceJustification(e),
      bridge.readNonRelevanceJustification(e),
      `readNonRelevanceJustification(${JSON.stringify(e)})`,
    );
    assert.deepEqual(
      core.readPlannedItems(e),
      bridge.readPlannedItems(e),
      `readPlannedItems(${JSON.stringify(e)})`,
    );
    assert.deepEqual(
      core.readMitigationTexts(e),
      bridge.readMitigationTexts(e),
      `readMitigationTexts(${JSON.stringify(e)})`,
    );
    assert.equal(
      core.hasThreatAssessmentData(e),
      bridge.hasThreatAssessmentData(e),
      `hasThreatAssessmentData(${JSON.stringify(e)})`,
    );
  }
});

test('write helpers are byte-identical across the entry battery', () => {
  for (const e of ENTRIES) {
    assert.deepEqual(core.withRelevant(e, true), bridge.withRelevant(e, true));
    assert.deepEqual(core.withRelevant(e, null), bridge.withRelevant(e, null));
    assert.deepEqual(core.withS(e, 5), bridge.withS(e, 5)); // clamp to 3
    assert.deepEqual(core.withS(e, -2), bridge.withS(e, -2)); // clamp to 0
    assert.deepEqual(core.withInherentField(e, 'lto', 4), bridge.withInherentField(e, 'lto', 4));
    assert.deepEqual(
      core.withInherentField(e, 'bogus', 4),
      bridge.withInherentField(e, 'bogus', 4),
    );
    assert.deepEqual(core.withResidualField(e, 'vf', 2), bridge.withResidualField(e, 'vf', 2));
    assert.deepEqual(core.withJustification(e, 'jt'), bridge.withJustification(e, 'jt'));
    assert.deepEqual(
      core.withNonRelevanceJustification(e, 'nrt'),
      bridge.withNonRelevanceJustification(e, 'nrt'),
    );
    assert.deepEqual(
      core.withPlannedItems(e, [{ text: 'x' }]),
      bridge.withPlannedItems(e, [{ text: 'x' }]),
    );
  }
});

test('slice + entry-key helpers are byte-identical', () => {
  const slices = [
    undefined,
    {},
    {
      1: { relevant: true, s: 2 },
      'T-002': { inherent: { lto: 1, vf: 1, s: 1 } },
      evaluatedCount: 3,
      meta: 'x',
    },
    { 50: { begruendung: 'b' }, foo: [1, 2], bar: null },
  ];
  for (const slice of slices) {
    assert.deepEqual(
      core.normalizeThreatsSlice(slice),
      bridge.normalizeThreatsSlice(slice),
      `normalizeThreatsSlice(${JSON.stringify(slice)})`,
    );
    for (const id of IDS) {
      assert.deepEqual(
        core.readThreatEntry(slice, id),
        bridge.readThreatEntry(slice, id),
        `readThreatEntry(${JSON.stringify(slice)}, ${JSON.stringify(id)})`,
      );
      assert.deepEqual(
        core.withThreatEntry(slice, id, { relevant: true }),
        bridge.withThreatEntry(slice, id, { relevant: true }),
        `withThreatEntry(...,${JSON.stringify(id)})`,
      );
    }
  }
});

test('normalizePlannedItem is byte-identical', () => {
  const items = [
    'bare',
    { text: 'x', source: 'recommended' },
    { name: 'n' },
    { text: '', name: 'fallback' },
    { text: '' },
    null,
    { title: 't', status: 'done', owner: 'O', evidence: ['a', '', 'b'] },
  ];
  for (const it of items) {
    assert.deepEqual(
      core.normalizePlannedItem(it),
      bridge.normalizePlannedItem(it),
      `normalizePlannedItem(${JSON.stringify(it)})`,
    );
    assert.deepEqual(
      core.normalizePlannedItem(it, 'recommended', { dropEmpty: true }),
      bridge.normalizePlannedItem(it, 'recommended', { dropEmpty: true }),
    );
  }
});
