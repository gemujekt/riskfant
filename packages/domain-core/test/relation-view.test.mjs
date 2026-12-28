/**
 * Read-side threat relation view (2026.11.03.3): reverse reading of directed
 * relations at their target, undirected relations once per threat, retired
 * threats never shown, catalogue never mutated.
 *
 * Pure Node (node:test), no jsdom. Runs against the built core (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const view = await import('../dist/threats/relation-view.js');
const __dirname = dirname(fileURLToPath(import.meta.url));
const repo = resolve(__dirname, '../../..');
const readJson = (file) => JSON.parse(readFileSync(resolve(repo, file), 'utf8'));

const t = (id, relations = [], extra = {}) => ({
  id,
  nameKey: `threat.${id}.name`,
  relations,
  ...extra,
});

function synthetic() {
  return {
    schemaVersion: 3.1,
    threats: [
      t('T-001', [
        { type: 'see-also', targetId: 'T-002' },
        { type: 'overlaps', targetId: 'T-003' },
      ]),
      t('T-002', [
        { type: 'specializes', targetId: 'T-001', strength: 3 },
        { type: 'see-also', targetId: 'T-001' },
      ]),
      t('T-003', [{ type: 'enables', targetId: 'T-001', strength: 2 }]),
      t('T-004', [{ type: 'enables', targetId: 'T-001' }], {
        status: 'retired',
        successorThreatIds: ['T-003'],
      }),
      t('T-005', [{ type: 'split-from', targetId: 'T-004' }]),
    ],
  };
}

test('directed edges are read in reverse at their target', () => {
  const rows = view.listThreatRelationsForDisplay(synthetic(), 'T-001');
  const incoming = rows.filter((row) => row.direction === 'incoming');
  assert.deepEqual(
    incoming.map((row) => [row.labelKey, row.targetId, row.derived, row.strength]),
    [
      ['threat.relation.specializes.inverse', 'T-002', true, 3],
      ['threat.relation.enables.inverse', 'T-003', true, 2],
    ],
  );
  assert.deepEqual(incoming[0].storedEdge, {
    sourceId: 'T-002',
    type: 'specializes',
    targetId: 'T-001',
  });
});

test('undirected edges appear once, whether stored at one or both ends', () => {
  const rows = view.listThreatRelationsForDisplay(synthetic(), 'T-001');
  const mutual = rows.filter((row) => row.direction === 'mutual');
  assert.deepEqual(
    mutual.map((row) => [row.type, row.targetId, row.derived]),
    [
      ['see-also', 'T-002', false],
      ['overlaps', 'T-003', false],
    ],
  );
  // T-003 does not store the overlap back: it is still shown once there.
  const atT3 = view.listThreatRelationsForDisplay(synthetic(), 'T-003');
  assert.deepEqual(
    atT3.map((row) => [row.direction, row.type, row.targetId]),
    [
      ['outgoing', 'enables', 'T-001'],
      ['mutual', 'overlaps', 'T-001'],
    ],
  );
});

test('retired threats never appear, neither as holder nor as target', () => {
  const catalog = synthetic();
  assert.deepEqual(view.listThreatRelationsForDisplay(catalog, 'T-004'), []);
  assert.ok(
    view.listThreatRelationsForDisplay(catalog, 'T-001').every((row) => row.targetId !== 'T-004'),
  );
  assert.deepEqual(view.listThreatRelationsForDisplay(catalog, 'T-005'), []);
  assert.ok(view.deriveInverseThreatRelations(catalog).every((row) => row.holderId !== 'T-004'));
});

test('a stored reverse edge suppresses the derived one; the catalogue is not mutated', () => {
  const catalog = synthetic();
  catalog.threats[0].relations.push({ type: 'specializes', targetId: 'T-002' });
  const before = JSON.stringify(catalog);
  const derived = view.deriveInverseThreatRelations(catalog);
  assert.ok(!derived.some((row) => row.holderId === 'T-001' && row.targetId === 'T-002'));
  assert.ok(!derived.some((row) => row.holderId === 'T-002' && row.targetId === 'T-001'));
  view.listThreatRelationsForDisplay(catalog, 'T-001');
  assert.equal(JSON.stringify(catalog), before);
});

test('rationale and boundary of the stored edge are reused for the reverse reading', () => {
  const notes = {
    'T-002': {
      relations: [
        { type: 'specializes', targetId: 'T-001', rationale: { de: 'Grund', en: 'Reason' } },
      ],
    },
  };
  const row = view
    .listThreatRelationsForDisplay(synthetic(), 'T-001', notes)
    .find((item) => item.direction === 'incoming' && item.targetId === 'T-002');
  assert.deepEqual(row.rationale, { de: 'Grund', en: 'Reason' });
});

test('shipped catalogue: 129 reverse readings, samples T-001 and T-010', () => {
  const catalog = readJson('src/data/threats/catalog.json');
  const derived = view.deriveInverseThreatRelations(catalog);
  assert.equal(derived.length, 129, 'one reverse reading per directed edge between active threats');
  const active = catalog.threats.filter((threat) => threat.status !== 'retired');
  const stored = active.reduce((sum, threat) => sum + (threat.relations || []).length, 0);
  const shown = active.reduce(
    (sum, threat) => sum + view.listThreatRelationsForDisplay(catalog, threat.id).length,
    0,
  );
  // T-009 and T-012 enable each other: both threats show both directions, each with its own reason.
  assert.equal(shown, stored + 129 + 2, 'only the reverse readings are added, no duplicates');
  for (const [id, other] of [
    ['T-009', 'T-012'],
    ['T-012', 'T-009'],
  ])
    assert.deepEqual(
      view
        .listThreatRelationsForDisplay(catalog, id)
        .filter((row) => row.type === 'enables' && row.targetId === other)
        .map((row) => row.direction),
      ['outgoing', 'incoming'],
    );
  for (const [id, label, targetId] of [
    ['T-001', 'threat.relation.specializes.inverse', 'T-043'],
    ['T-010', 'threat.relation.enables.inverse', 'T-071'],
  ])
    assert.ok(
      view
        .listThreatRelationsForDisplay(catalog, id)
        .some((row) => row.labelKey === label && row.targetId === targetId),
      `${id} ${label} ${targetId}`,
    );
  const retired = new Set(
    catalog.threats.filter((threat) => threat.status === 'retired').map((threat) => threat.id),
  );
  for (const threat of active) {
    for (const row of view.listThreatRelationsForDisplay(catalog, threat.id)) {
      assert.ok(!retired.has(row.targetId), `${threat.id} shows retired ${row.targetId}`);
    }
  }
});
