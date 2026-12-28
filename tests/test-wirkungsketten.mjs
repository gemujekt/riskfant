#!/usr/bin/env node
// Rules of the threat chains (src/oversight/chains.js): neighbours, reach and starting points from the
// "enables" relations of a catalogue, on the shipped catalogue and on artificial loops.
// Run: node tests/test-wirkungsketten.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as TH from '../src/data/threats/index.js';
import { threatRelationRationale } from '../src/data/threats/relation-rationales.js';
import { enablingRelations, threatChains } from '../src/oversight/chains.js';

const ok = (name) => console.log('  ok', name);
const panel = (score) => ({ status: score === null ? 'unassessed' : 'assessed', score });
const threat = (number, tier = 1, { score = tier < 0 ? null : tier * 3, inherent = null, ...over } = {}) => ({
  key: String(number), number, relevant: true, tier, residual: panel(score), inherent: panel(inherent), ...over,
});
const edge = (from, to, strength = 2) => ({ from: String(from), to: String(to), strength });
const keys = (rows) => rows.map((x) => x.key);

// ── Reading the relations of a catalogue ─────────────────────────────────────
{
  const catalog = {
    threats: [
      { id: 'T-001', number: 1, relations: [
        { type: 'enables', targetId: 'T-002', strength: 3 },
        { type: 'enables', targetId: 'T-002', strength: 1 }, // stored twice
        { type: 'enables', targetId: 'T-001', strength: 3 }, // itself
        { type: 'enables', targetId: 'T-099', strength: 3 }, // merged or unknown
        { type: 'overlaps', targetId: 'T-002', strength: 3 },
        null,
      ] },
      { id: 'T-002', number: 2, relations: [{ type: 'enables', targetId: 'T-001' }] },
      { id: 'T-003', number: 3 },
    ],
  };
  assert.deepEqual(enablingRelations(catalog), [
    { from: '1', to: '2', fromId: 'T-001', toId: 'T-002', strength: 3 },
    { from: '2', to: '1', fromId: 'T-002', toId: 'T-001', strength: 0 },
  ]);
  for (const none of [null, undefined, {}, { threats: null }, { threats: [{ id: 'T-001', number: 1, relations: 'x' }] }])
    assert.deepEqual(enablingRelations(none), []);
  ok('only usable enabling relations are read, each once');
}

// ── Chain: neighbours of one threat ──────────────────────────────────────────
{
  const g = threatChains(
    [threat(1, 1), threat(2, 3), threat(3, 2), threat(4, 3), threat(5, -1), threat(6, 3, { relevant: false }), threat(7, 3, { relevant: null })],
    [edge(1, 9), edge(2, 1, 2), edge(3, 1, 3), edge(4, 1, 2), edge(5, 1, 1), edge(6, 1, 3), edge(1, 7, 3), edge(1, 2, 1)],
  );
  const c = g.chain('1');
  assert.deepEqual(keys(c.before), ['3', '2', '4', '5'], 'strength, then residual risk, then number');
  assert.deepEqual(keys(c.after), ['2'], 'a target outside the assessment never appears');
  assert.deepEqual(c.hidden, { before: 1, after: 1 });
  const all = g.chain('1', { all: true });
  assert.deepEqual(keys(all.before), ['3', '2', '4', '5', '6'], 'threats that are not relevant come last');
  assert.deepEqual(keys(all.after), ['2', '7']);
  assert.deepEqual(all.hidden, { before: 0, after: 0 });
  assert.equal(all.before.at(-1).threat.relevant, false);
  assert.equal(c.before[0].strength, 3);
  assert.deepEqual(keys(g.chain('6').after), ['1'], 'a threat that is not relevant can be looked at itself');
  assert.equal(g.chain('99'), null);
  ok('neighbours of a threat');
}
{
  const c = threatChains([threat(1), threat(2, 1), threat(3, 1), threat(4, 1)], [edge(1, 2, 0), edge(1, 3, 1), edge(1, 4, 2)]).chain('1');
  assert.deepEqual(keys(c.after), ['2', '4', '3'], 'a relation without strength counts as medium, never as weak');
  ok('relations without a strength');
}

// ── Reach ────────────────────────────────────────────────────────────────────
{
  const g = threatChains(
    [1, 2, 3, 4, 5, 6].map((n) => threat(n)).concat(threat(7, 3, { relevant: false }), threat(8)),
    [edge(1, 2), edge(2, 3), edge(3, 1), edge(3, 4), edge(1, 4), edge(4, 5, 1), edge(1, 6, 1), edge(1, 7), edge(7, 8)],
  );
  assert.deepEqual(g.reach('1').map((x) => [x.key, x.path]), [['2', []], ['4', []], ['3', ['2']]]);
  assert.deepEqual(keys(g.reach('3')), ['1', '4', '2'], 'the loop ends where it started');
  assert.deepEqual(g.reach('5'), []);
  assert.deepEqual(g.reach('99'), []);
  const line = threatChains([1, 2, 3, 4, 5].map((n) => threat(n)), [edge(1, 2), edge(2, 3), edge(3, 4), edge(4, 5), edge(1, 5, 1)]);
  assert.deepEqual(line.reach('1').at(-1), { key: '5', threat: threat(5), path: ['2', '3', '4'] }, 'every threat in between is named');
  ok('reach follows medium and strong relations between relevant threats, with the shortest way');
}
{
  const n = 400;
  const all = Array.from({ length: n }, (_, i) => threat(i + 1));
  const dense = all.flatMap((a) => [1, 2, 3, 4, 5].map((d) => edge(a.number, ((a.number - 1 + d) % n) + 1)));
  const g = threatChains(all, dense);
  const at = performance.now();
  assert.equal(g.reach('1').length, n - 1);
  assert.equal(g.leverage().length, n);
  assert.ok(performance.now() - at < 3000, 'a dense loop ends in reasonable time');
  const self = threatChains([threat(1)], [edge(1, 1)]);
  assert.deepEqual([self.reach('1'), self.leverage(), self.chain('1').after], [[], [], []]);
  ok('loops of any size end');
}

// ── Starting points ──────────────────────────────────────────────────────────
{
  const threats = [threat(1, 2), threat(2, 3), threat(3, 3), threat(4, 3), threat(5, -1), threat(6, 0), threat(7, 3, { relevant: false }), threat(8, 3)];
  const relations = [
    edge(1, 6), edge(1, 5), edge(1, 2), // tier 2, enables the most
    edge(2, 6), edge(2, 5), // tier 3, two direct
    edge(3, 2), // tier 3, one direct, two over others
    edge(4, 5), // tier 3, one direct, one over another
    edge(5, 6), // not rated
    edge(7, 1), edge(8, 6, 1),
  ];
  const list = threatChains(threats, relations).leverage();
  // A long way over others never outweighs a threat enabled directly.
  assert.deepEqual(list.map((x) => [x.key, x.direct, x.indirect]), [['2', 2, 0], ['3', 1, 2], ['4', 1, 1], ['1', 3, 0], ['5', 1, 0]]);
  assert.deepEqual(list.map((x) => x.rank), [1, 2, 3, 4, 5]);
  const shuffled = threatChains([...threats].reverse(), [...relations].reverse()).leverage();
  assert.deepEqual(keys(shuffled), keys(list), 'the order does not depend on the order of the input');
  ok('starting points: tier of the residual risk, then directly, then indirectly enabled threats');
}
{
  const same = threatChains(
    [threat(9, 3), threat(2, 3), threat(5, 0), threat(11, 3, { score: 10 }), threat(12, 3, { inherent: 11 })],
    [edge(9, 5), edge(2, 5), edge(11, 5), edge(12, 5)],
  ).leverage();
  assert.deepEqual(keys(same), ['11', '12', '2', '9'], 'residual risk, inherent risk and number decide a tie, as in every list');
  ok('ties are decided the same way every time');
}

// ── Shipped catalogue ────────────────────────────────────────────────────────
{
  const raw = JSON.parse(fs.readFileSync(new URL('../src/data/threats/catalog.json', import.meta.url), 'utf8'));
  const catalog = TH.catalogRuntimeView(raw);
  const relations = enablingRelations(catalog);
  const active = new Map(catalog.threats.map((x) => [x.id, x]));
  const stored = catalog.threats.flatMap((x) => (x.relations || []).filter((r) => r.type === 'enables' && active.has(r.targetId)));
  assert.equal(relations.length, stored.length, 'no stored relation is lost');
  for (const r of relations) {
    const edgeOf = { sourceId: r.fromId, type: 'enables', targetId: r.toId };
    for (const lang of ['de', 'en']) assert.ok(threatRelationRationale(edgeOf, lang).length > 10, `${r.fromId} ${r.toId} ${lang}`);
    assert.ok([1, 2, 3].includes(r.strength));
  }
  const all = catalog.threats.map((x) => threat(x.number, x.number % 4));
  const g = threatChains(all, relations);
  for (const x of all) {
    const c = g.chain(x.key);
    // Same neighbours as the relations of the threat view.
    const rows = TH.listThreatRelationsForDisplay(catalog, [...active.values()].find((y) => y.number === x.number).id).filter((r) => r.type === 'enables');
    const of = (direction) => rows.filter((r) => r.direction === direction).map((r) => String(active.get(r.targetId).number)).sort();
    assert.deepEqual(keys(c.before).sort(), of('incoming'));
    assert.deepEqual(keys(c.after).sort(), of('outgoing'));
    const reach = g.reach(x.key);
    assert.equal(new Set(keys(reach)).size, reach.length);
    assert.ok(!keys(reach).includes(x.key));
    for (const { path } of reach.filter((r) => r.path.length))
      assert.deepEqual(reach.find((r) => r.key === path.at(-1)).path, path.slice(0, -1));
  }
  for (const x of g.leverage()) {
    assert.equal(x.direct + x.indirect, g.reach(x.key).length);
    assert.equal(x.direct, g.chain(x.key).after.filter((r) => r.strength >= 2).length);
    assert.ok(x.indirect >= 0 && x.direct > 0);
  }
  assert.deepEqual(g.chain('10').after.map((r) => r.key).sort(), stored && relations.filter((r) => r.from === '10').map((r) => r.to).sort());
  assert.deepEqual(threatChains(all.map((x) => ({ ...x, relevant: null })), relations).leverage(), []);
  ok('the shipped catalogue gives complete chains');
}
console.log('test-wirkungsketten: all checks passed');
