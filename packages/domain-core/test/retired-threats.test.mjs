/**
 * Retired (merged) threats in the catalogue query layer (catalogue schema 3.1): runtime view, lists and counts over active threats, ID lookups that
 * still resolve retired threats for stored assessments.
 *
 * Pure Node (node:test), no jsdom. Runs against the built core (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const core = await import('../dist/threats/catalog-queries.js');

function catalog() {
  return {
    schemaVersion: 3.1,
    catalogId: 'riskfant.default',
    threats: [
      {
        id: 'T-001',
        number: 1,
        nameKey: 'threat.T-001.name',
        phaseId: 'production',
        riskType: 'tech',
        recommendedMitigations: [
          { id: 'T-001.mit.1', labelKey: 'threat.T-001.mit.1' },
          { id: 'T-001.mit.2', labelKey: 'threat.T-001.mit.2' },
        ],
      },
      {
        id: 'T-002',
        number: 2,
        nameKey: 'threat.T-002.name',
        phaseId: 'production',
        riskType: 'tech',
        status: 'retired',
        successorThreatIds: ['T-001'],
        retiredIn: '2026.11.03.2',
        recommendedMitigations: [
          {
            id: 'T-002.mit.1',
            labelKey: 'threat.T-002.mit.1',
            status: 'retired',
            successorIds: ['T-001.mit.1'],
          },
        ],
      },
      {
        id: 'T-003',
        number: 3,
        nameKey: 'threat.T-003.name',
        phaseId: 'development',
        riskType: 'org',
        status: 'needs-review',
        recommendedMitigations: [],
      },
    ],
  };
}

test('isRetiredThreat and threatSuccessorIds read schema 3.1 fields only', () => {
  const [active, retired, underReview] = catalog().threats;
  assert.equal(core.isRetiredThreat(active), false);
  assert.equal(core.isRetiredThreat(retired), true);
  assert.equal(core.isRetiredThreat(underReview), false, 'a review status counts as active');
  assert.equal(core.isRetiredThreat(null), false);
  assert.deepEqual(core.threatSuccessorIds(retired), ['T-001']);
  assert.deepEqual(core.threatSuccessorIds(active), []);
});

test('catalogRuntimeView moves retired threats and their mitigations out of the lists', () => {
  const raw = catalog();
  const view = core.catalogRuntimeView(raw);
  assert.deepEqual(
    view.threats.map((threat) => threat.id),
    ['T-001', 'T-003'],
  );
  assert.deepEqual(
    view.retiredThreats.map((threat) => threat.id),
    ['T-002'],
  );
  assert.deepEqual(view.retiredThreats[0].recommendedMitigations, []);
  assert.deepEqual(
    view.retiredThreats[0].retiredMitigations.map((mitigation) => mitigation.id),
    ['T-002.mit.1'],
  );
  assert.equal(raw.threats.length, 3, 'the raw catalogue is not mutated');
  assert.equal(core.catalogRuntimeView(view), view, 'idempotent on a view');
  const plain = { threats: [raw.threats[0]] };
  assert.equal(core.catalogRuntimeView(plain), plain, 'unchanged without retired entries');
});

test('lists and counts cover active threats, lookups still find retired ones', () => {
  core.installThreatCatalog(catalog());
  assert.equal(core.countThreats(), 2);
  assert.deepEqual(
    core.listThreats().map((threat) => threat.id),
    ['T-001', 'T-003'],
  );
  assert.deepEqual(
    core.listRetiredThreats().map((threat) => threat.id),
    ['T-002'],
  );
  assert.equal(core.getThreat('T-002')?.id, 'T-002');
  assert.equal(core.getThreat(2)?.id, 'T-002');
  assert.equal(core.findThreatInCatalogByNumber(core.getCatalog(), 'T-002')?.id, 'T-002');
  assert.equal(
    core.resolveThreatFromCatalogs(2, [core.getCatalog()])?.status,
    'retired',
    'a stored rating on a retired ID resolves its catalogue entry',
  );
  assert.deepEqual(
    core.listRetiredThreatsOf(catalog()).map((threat) => threat.id),
    ['T-002'],
    'raw catalogues are read as well',
  );
});

test('setCatalog applies the same runtime view', () => {
  core.setCatalog(catalog());
  assert.equal(core.countThreats(), 2);
  assert.equal(core.getThreat('T-002')?.retiredMitigations?.[0]?.id, 'T-002.mit.1');
  core.resetCatalog();
});
