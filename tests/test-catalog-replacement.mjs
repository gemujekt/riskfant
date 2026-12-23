#!/usr/bin/env node
// Replacing the catalogue keeps evaluations and measures at the threat they were made for: an own
// threat never shares a number with a catalogue threat, a measure never ends up at another threat.
import assert from 'node:assert/strict';
import { isSameThreat } from '../src/data/threats/threat-identity.js';
import { planCatalogReplacement } from '../src/ui-v2/modules/risiko/catalog-replacement.js';
import { blockOf, heldOf, setBlockCatalog, withHeld } from '../src/ui-v2/modules/vorschlaege/doc.js';

const threat = (number, name = `threat.T-${String(number).padStart(3, '0')}.name`, extra = {}) => ({
  id: `T-${String(number).padStart(3, '0')}`,
  number,
  nameKey: name,
  ...extra,
});
const own = (number, name) => ({ id: number, number, name, custom: true });
const measure = (id, ...threatIds) => ({
  id,
  title: `Titel ${id}`,
  status: 'open',
  links: threatIds.map((threatId) => ({ type: 'threat', threatId })),
});
const linksOf = (plan, id) =>
  plan.state.measures.find((m) => m.id === id).links.map((l) => l.threatId ?? l.type);

const shipped = { threats: [threat(1), threat(2), threat(3)], retiredThreats: [threat(4)] };

{
  // An own threat whose number the catalogue uses: free number, evaluation and measures go with it.
  const state = {
    customThreats: [own(101, 'Eigene A'), own(102, 'Eigene B'), own(103, 'Eigene C')],
    assessments: {
      1: { relevant: true },
      101: {
        relevant: true,
        begruendung: 'zu A',
        plannedItems: [{ source: 'recommended', text: 'M', controlId: 'custom-101-0', status: 'done' }],
      },
      102: { relevant: false },
    },
    measures: [measure('MSR-001', 101), measure('MSR-002', 102, 101), measure('MSR-003')],
    massnTrack: [{ id: 'm1', threats: [101, 1] }],
    customIdCounter: 104,
  };
  const before = JSON.stringify(state);
  const plan = planCatalogReplacement(state, shipped, {
    threats: [...shipped.threats, threat(101, 'catalog.own.x'), threat(104, 'catalog.own.y')],
  });
  assert.equal(JSON.stringify(state), before, 'the plan writes nothing');
  assert.deepEqual(plan.renumbered, [{ from: 101, to: 105, name: 'Eigene A' }]);
  assert.deepEqual(
    plan.state.customThreats.map((t) => [t.id, t.number, t.name]),
    [
      [105, 105, 'Eigene A'],
      [102, 102, 'Eigene B'],
      [103, 103, 'Eigene C'],
    ],
  );
  assert.deepEqual(Object.keys(plan.state.assessments), ['102', '105']);
  assert.equal(plan.state.assessments[105].begruendung, 'zu A');
  assert.deepEqual(plan.state.assessments[105].plannedItems, [
    { source: 'recommended', text: 'M', status: 'done' },
  ]);
  assert.deepEqual(linksOf(plan, 'MSR-001'), [105]);
  assert.deepEqual(linksOf(plan, 'MSR-002'), [102, 105]);
  assert.deepEqual(plan.state.massnTrack[0].threats, [105, 1]);
  assert.deepEqual(plan.released, []);
  assert.equal(plan.state.customIdCounter, 106);
  assert.equal(plan.resets, true);
}
{
  // A retired number of the new catalogue is taken as well; without a clash nothing changes.
  const state = { customThreats: [own(101, 'A')], assessments: { 101: { relevant: true } }, measures: [] };
  const retired = planCatalogReplacement(state, shipped, {
    threats: [threat(1), threat(101, 'k', { status: 'retired' })],
  });
  assert.deepEqual(retired.renumbered, [{ from: 101, to: 102, name: 'A' }]);
  const calm = planCatalogReplacement(state, shipped, { threats: [threat(1)] });
  assert.deepEqual(calm.renumbered, []);
  assert.equal(calm.resets, false, 'only own threats are evaluated');
  assert.deepEqual(calm.state.assessments, state.assessments);
}
{
  // Another threat under the same number, a missing one, a moved one: links follow the threat.
  const state = {
    measures: [
      measure('MSR-001', 1),
      measure('MSR-002', 2),
      { ...measure('MSR-003', 3, 2), links: [...measure('x', 3, 2).links, { type: 'gdprCheckpoint', flagId: 'f' }] },
      measure('MSR-004', 4),
      measure('MSR-005', 77),
    ],
  };
  const next = {
    threats: [threat(1, 'catalog.own.other'), threat(2), { ...threat(3), number: 9 }, threat(77, 'z')],
  };
  const plan = planCatalogReplacement(state, shipped, next);
  assert.equal(plan.state.measures.length, 5, 'no measure is lost');
  assert.deepEqual(linksOf(plan, 'MSR-001'), []);
  assert.deepEqual(linksOf(plan, 'MSR-002'), [2]);
  assert.deepEqual(linksOf(plan, 'MSR-003'), [9, 2, 'gdprCheckpoint']);
  assert.deepEqual(linksOf(plan, 'MSR-004'), []);
  assert.deepEqual(linksOf(plan, 'MSR-005'), []);
  assert.deepEqual(plan.released, [
    { id: 'MSR-001', title: 'Titel MSR-001', threats: [1] },
    { id: 'MSR-004', title: 'Titel MSR-004', threats: [4] },
    { id: 'MSR-005', title: 'Titel MSR-005', threats: [77] },
  ]);
}
{
  // Name or description decide; the short text, impact and example do not.
  const a = threat(1, 'threat.T-001.name', {
    summaryKey: 'threat.T-001.summary',
    descKey: 'threat.T-001.desc',
    descriptionKey: 'threat.T-001.description',
  });
  const other = { nameKey: 'catalog.own.n', descriptionKey: 'catalog.own.d' };
  assert.equal(isSameThreat(a, { ...a }), true);
  assert.equal(isSameThreat(a, { ...a, nameKey: 'catalog.own.n' }), true);
  assert.equal(isSameThreat(a, { ...a, descriptionKey: 'catalog.own.d' }), true);
  assert.equal(isSameThreat(a, { ...a, ...other }), false, 'the same short text is not enough');
  assert.equal(isSameThreat(a, { ...a, id: 'T-002' }), false);
  // Literal texts count only while a key is missing on one side.
  assert.equal(isSameThreat({ id: 'T-001', name: ' Ein  Name' }, { id: 'T-001', name: 'Ein Name' }), true);
  assert.equal(isSameThreat({ id: 'T-001', name: '' }, { id: 'T-001', name: '' }), false);
  assert.equal(isSameThreat({ ...a, name: 'x' }, { ...a, ...other, name: 'x' }), false);
  // A corrected wording of the shipped catalogue keeps its keys.
  assert.equal(isSameThreat({ ...a, name: 'Alt' }, { ...a, name: 'Neu' }), true);
}
{
  // Proposals follow the same rule: kept, set aside with their threat, and back with their threat.
  const proposal = (threatId) => ({
    threatId,
    relevant: true,
    justification: 'x',
    mitigations: {},
    evidence: [{ kind: 'assumption', note: 'x' }],
    confidence: 'low',
  });
  const item = (threatId, state = 'proposed') => ({
    threatId,
    proposal: proposal(threatId),
    state,
    decidedAt: null,
  });
  const block = {
    v: 1,
    source: {},
    sources: [{}],
    protectionNeed: 2,
    profile: { arch: ['llm'] },
    profileState: 'confirmed',
    items: { 1: item('T-001'), 2: item('T-002'), 3: item('T-003', 'discarded') },
  };
  const next = { threats: [threat(1, 'catalog.own.other'), threat(2)] };
  const gone = planCatalogReplacement({ aiProposals: block }, shipped, next);
  assert.deepEqual(gone.setAside, [1, 3]);
  const stored = gone.state.aiProposals;
  assert.deepEqual(Object.keys(stored.items), ['2']);
  assert.deepEqual(
    stored.aside.map((entry) => entry.item),
    [block.items[1], block.items[3]],
  );

  // Not shown, not adoptable, counted as kept, and written back by every later decision.
  setBlockCatalog(
    () => new Map([1, 2].map((n) => [`T-00${n}`, { key: String(n), mitigationIds: new Set() }])),
  );
  const doc = { aiProposals: stored };
  assert.deepEqual(Object.keys(blockOf(doc).items), ['2']);
  assert.equal(blockOf(doc).aside, undefined);
  assert.equal(heldOf(doc).count, 2);
  const withNew = withHeld(
    { ...blockOf(doc), items: { ...blockOf(doc).items, 1: item('T-001') } },
    heldOf(doc),
  );
  assert.equal(withNew.aside.length, 2, 'a new proposal under the number overwrites nothing');

  // Back to the shipped catalogue: what was set aside returns, a newer proposal keeps its place.
  const back = planCatalogReplacement({ aiProposals: stored }, next, shipped);
  assert.deepEqual(back.setAside, []);
  assert.deepEqual(back.state.aiProposals, block);
  const busy = planCatalogReplacement({ aiProposals: withNew }, next, shipped);
  assert.deepEqual(busy.setAside, [1], 'the proposal for the other threat is set aside now');
  assert.deepEqual(Object.keys(busy.state.aiProposals.items), ['1', '2', '3']);

  // Content of another version is handed back untouched.
  const unknown = { v: 9, items: { 1: {} } };
  assert.equal(planCatalogReplacement({ aiProposals: unknown }, shipped, next).state.aiProposals, unknown);
  assert.equal(planCatalogReplacement({}, shipped, next).state.aiProposals, undefined);
}
console.log('Catalogue replacement: ok');
