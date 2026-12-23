/**
 * Characterization test: the core threats catalogue query layer (listThreats,
 * getThreat, findThreatsByMapping, countThreats, resolveThreatFromCatalogs,
 * setCatalog, resetCatalog, getCatalog, getDefaultCatalog + the default-basis
 * predicates).
 *
 * The SPA module src/data/threats/index.js is the BRIDGE (it
 * re-exports from this very core + installs the catalogue), so a core-vs-bridge
 * diff would be a tautology. Instead we pin the logic against a representative
 * catalogue battery and assert the concrete documented contract: injection
 * semantics, filtering, id resolution (stable + numeric), framework-mapping
 * search, the three includeDefault fallback modes, the default-basis heuristic,
 * and the setCatalog/resetCatalog runtime swap.
 *
 * Pure Node (node:test), no jsdom. The core is global-free and imports no JSON.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const core = await import('../dist/threats/catalog-queries.js');

// ── Fixtures ────────────────────────────────────────────────────────────────
// A "default-basis" shaped catalogue: riskfant.default ids + threat.<id>.name keys.
function defaultBasisCatalog() {
  return {
    schemaVersion: 2.1,
    catalogId: 'riskfant.default.v2',
    threats: [
      {
        id: 'T-001',
        number: 1,
        nameKey: 'threat.T-001.name',
        phaseId: 'supply-chain',
        riskType: 'tech',
        mappings: { owasp: ['LLM05 Supply Chain Vulnerabilities'], euAiAct: ['Art. 10'] },
      },
      {
        id: 'T-002',
        number: 2,
        nameKey: 'threat.T-002.name',
        phaseId: 'development',
        riskType: 'tech',
        mappings: { nist: ['NIST AI RMF: Govern 1.7'] },
      },
      {
        id: 'T-007',
        number: 7,
        nameKey: 'threat.T-007.name',
        phaseId: 'production',
        riskType: 'org',
        mappings: { owasp: ['LLM01 Prompt Injection'] },
      },
    ],
  };
}

// A genuine customer catalogue whose numeric ids mean something else and
// whose keys are NOT default-shaped → must NOT be treated as default basis.
function customerCatalog() {
  return {
    schemaVersion: 2.1,
    catalogId: 'acme.custom',
    threats: [
      {
        id: 'C-1',
        number: 1,
        name: 'Acme Risk One',
        phaseId: 'production',
        riskType: 'tech',
        mappings: {},
      },
      {
        id: 'C-2',
        number: 2,
        name: 'Acme Risk Two',
        phaseId: 'production',
        riskType: 'org',
        mappings: {},
      },
    ],
  };
}

test('installThreatCatalog seeds both default and active; queries read active', () => {
  const cat = defaultBasisCatalog();
  core.installThreatCatalog(cat);
  assert.equal(core.getCatalog(), cat);
  assert.equal(core.getDefaultCatalog(), cat);
  assert.equal(core.countThreats(), 3);
});

test('installThreatCatalog ignores non-object input (no throw, state unchanged)', () => {
  const cat = defaultBasisCatalog();
  core.installThreatCatalog(cat);
  core.installThreatCatalog(null);
  core.installThreatCatalog(undefined);
  core.installThreatCatalog('nope');
  assert.equal(core.getCatalog(), cat);
});

test('listThreats: unfiltered, by phaseId, by riskType', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  assert.equal(core.listThreats().length, 3);
  assert.deepEqual(
    core.listThreats({ phaseId: 'production' }).map((t) => t.id),
    ['T-007'],
  );
  assert.deepEqual(
    core.listThreats({ riskType: 'tech' }).map((t) => t.id),
    ['T-001', 'T-002'],
  );
  assert.deepEqual(
    core.listThreats({ phaseId: 'production', riskType: 'org' }).map((t) => t.id),
    ['T-007'],
  );
  assert.deepEqual(core.listThreats({ phaseId: 'nope' }), []);
});

test('getThreat: stable id, numeric id, miss, null/undefined', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  assert.equal(core.getThreat('T-007').id, 'T-007');
  assert.equal(core.getThreat(7).id, 'T-007'); // numeric (stringified)
  assert.equal(core.getThreat('7').id, 'T-007');
  assert.equal(core.getThreat('T-999'), null);
  assert.equal(core.getThreat(null), null);
  assert.equal(core.getThreat(undefined), null);
});

test('findThreatsByMapping: case-insensitive substring, empty guards', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  assert.deepEqual(
    core.findThreatsByMapping('owasp', 'supply chain').map((t) => t.id),
    ['T-001'],
  );
  assert.deepEqual(
    core.findThreatsByMapping('owasp', 'LLM01').map((t) => t.id),
    ['T-007'],
  );
  assert.deepEqual(
    core.findThreatsByMapping('euAiAct', 'art. 10').map((t) => t.id),
    ['T-001'],
  );
  assert.deepEqual(core.findThreatsByMapping('nist', 'nonexistent'), []);
  assert.deepEqual(core.findThreatsByMapping('', 'x'), []);
  assert.deepEqual(core.findThreatsByMapping('owasp', ''), []);
});

test('catalogLooksLikeDefaultThreatBasis: positive on default-shaped, negative on customer', () => {
  assert.equal(core.catalogLooksLikeDefaultThreatBasis(defaultBasisCatalog()), true);
  assert.equal(core.catalogLooksLikeDefaultThreatBasis(customerCatalog()), false);
  assert.equal(core.catalogLooksLikeDefaultThreatBasis(null), false);
  assert.equal(core.catalogLooksLikeDefaultThreatBasis({}), false);
  assert.equal(core.catalogLooksLikeDefaultThreatBasis({ threats: [] }), false);
  // catalogId prefix short-circuits
  assert.equal(
    core.catalogLooksLikeDefaultThreatBasis({ catalogId: 'riskfant.default.x', threats: [] }),
    true,
  );
  // source.from short-circuits
  assert.equal(
    core.catalogLooksLikeDefaultThreatBasis({
      source: { from: 'src/data/threats/catalog.json' },
      threats: [],
    }),
    true,
  );
  assert.equal(
    core.catalogLooksLikeDefaultThreatBasis({
      ...defaultBasisCatalog(),
      referenceEvidenceProvenance: 'external-unreviewed',
    }),
    false,
  );
  assert.equal(
    core.catalogLooksLikeDefaultThreatBasis({
      ...defaultBasisCatalog(),
      threats: defaultBasisCatalog().threats.map((threat) => ({
        ...threat,
        referenceEvidenceProvenance: 'external-unreviewed',
      })),
    }),
    false,
  );
});

test('findThreatInCatalogByNumber: numeric + stable id forms, misses', () => {
  const cat = defaultBasisCatalog();
  assert.equal(core.findThreatInCatalogByNumber(cat, 2).id, 'T-002');
  assert.equal(core.findThreatInCatalogByNumber(cat, 'T-002').id, 'T-002');
  assert.equal(core.findThreatInCatalogByNumber(cat, 999), null);
  assert.equal(core.findThreatInCatalogByNumber(cat, 'abc'), null);
  assert.equal(core.findThreatInCatalogByNumber(null, 1), null);
});

test('resolveThreatFromCatalogs: found in searched catalogue (no fallback needed)', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  const customer = customerCatalog();
  // number 1 exists in customer → returns the customer threat, NOT the default
  assert.equal(core.resolveThreatFromCatalogs(1, [customer]).id, 'C-1');
});

test('resolveThreatFromCatalogs: includeDefault fallback modes', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  const profiledDefault = {
    catalogId: 'riskfant.default.profiled',
    threats: [defaultBasisCatalog().threats[0]],
  }; // only T-001
  // T-007 (number 7) is hidden in the profiled subset.
  // default OFF → not found
  assert.equal(core.resolveThreatFromCatalogs(7, [profiledDefault]), null);
  assert.equal(
    core.resolveThreatFromCatalogs(7, [profiledDefault], { includeDefault: false }),
    null,
  );
  // includeDefault true / 'always' → falls back to installed default catalogue
  assert.equal(
    core.resolveThreatFromCatalogs(7, [profiledDefault], { includeDefault: true }).id,
    'T-007',
  );
  assert.equal(
    core.resolveThreatFromCatalogs(7, [profiledDefault], { includeDefault: 'always' }).id,
    'T-007',
  );
  // 'when-default-basis' → falls back BECAUSE profiledDefault looks like default basis
  assert.equal(
    core.resolveThreatFromCatalogs(7, [profiledDefault], { includeDefault: 'when-default-basis' })
      .id,
    'T-007',
  );
  // 'when-default-basis' against a customer catalogue → NO fallback
  assert.equal(
    core.resolveThreatFromCatalogs(7, [customerCatalog()], {
      includeDefault: 'when-default-basis',
    }),
    null,
  );
  // unresolvable id short-circuits to null
  assert.equal(
    core.resolveThreatFromCatalogs('not-an-id', [profiledDefault], { includeDefault: true }),
    null,
  );
});

test('setCatalog swaps active but not default; resetCatalog restores default', () => {
  const def = defaultBasisCatalog();
  core.installThreatCatalog(def);
  const customer = customerCatalog();
  core.setCatalog(customer);
  assert.equal(core.getCatalog(), customer);
  assert.equal(core.getDefaultCatalog(), def); // default reference preserved
  assert.equal(core.countThreats(), 2);
  assert.deepEqual(
    core.listThreats().map((t) => t.id),
    ['C-1', 'C-2'],
  );
  core.resetCatalog();
  assert.equal(core.getCatalog(), def);
  assert.equal(core.countThreats(), 3);
});

test('setCatalog rejects invalid catalogue (missing threats[] array)', () => {
  core.installThreatCatalog(defaultBasisCatalog());
  assert.throws(() => core.setCatalog(null), /Invalid catalog/);
  assert.throws(() => core.setCatalog({}), /Invalid catalog/);
  assert.throws(() => core.setCatalog({ threats: 'nope' }), /Invalid catalog/);
});
