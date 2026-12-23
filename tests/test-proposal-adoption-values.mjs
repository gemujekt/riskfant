#!/usr/bin/env node
// Adopting a proposal replaces the values of the threat: what the proposal does not name is open
// afterwards and never keeps an earlier rating.
import assert from 'node:assert/strict';
import * as TH from '../src/data/threats/state-shape.js';
import * as EV from '../src/data/risk-model/evaluation.js';
import { RISKFANT_DEFAULT_RISK_MODEL as model } from '../src/data/risk-models/riskfant-default.js';
import { entryFromProposal, originFor, valueSnapshot } from '../src/ui-v2/modules/vorschlaege/doc.js';

const helpers = { TH, EV, model, mitLabel: (id) => id, locale: 'de', threatId: 'T-009' };
const proposal = (extra) => ({
  threatId: 'T-009',
  relevant: true,
  justification: 'Aus dem Vorschlag',
  inherent: { likelihood: 2, exploitability: 1 },
  ...extra,
});
let rated = TH.withRelevant(TH.blankEntry(), true);
for (const [panel, axis, value] of [
  ['inherent', 's', 3],
  ['inherent', 'lto', 4],
  ['inherent', 'vf', 4],
  ['residual', 'lto', 1],
  ['residual', 'vf', 1],
])
  rated = EV.withPanelAxisValue(rated, panel, axis, value, model);
rated = TH.withPlannedItems(rated, [{ source: 'custom', text: 'Eigene Maßnahme' }]);

const resolve = (entry) => EV.resolveThreatAssessment(entry, model);
assert.equal(resolve(rated).residual.score, 5);
{
  const entry = entryFromProposal(rated, proposal(), 2, helpers);
  const r = resolve(entry);
  assert.equal(r.inherent.score, 5);
  assert.equal(r.residual.status, 'unassessed');
  assert.deepEqual([r.residual.values.lto, r.residual.values.vf], [null, null]);
  assert.equal(r.residual.origin, null);
  assert.deepEqual(
    TH.readPlannedItems(entry).map((x) => x.text),
    ['Eigene Maßnahme'],
    'measures of the threat stay',
  );
  const item = { state: 'adopted', adopted: valueSnapshot(entry, TH) };
  assert.equal(originFor(item, entry, TH), 'adopted');
}
{
  // Without a protection need in the proposal and the file it is open as well.
  const r = resolve(entryFromProposal(rated, proposal(), null, helpers));
  assert.equal(r.inherent.status, 'partial');
  assert.deepEqual(r.inherent.missingAxes, ['s']);
}
{
  const r = resolve(
    entryFromProposal(rated, proposal({ residual: { likelihood: 0 } }), 2, helpers),
  );
  assert.equal(r.residual.status, 'partial');
  assert.deepEqual([r.residual.values.lto, r.residual.values.vf], [0, null]);
}
{
  // On an untouched threat the result is the same as on a rated one.
  const full = proposal({ residual: { likelihood: 1, exploitability: 1 } });
  const values = (entry) => valueSnapshot(entryFromProposal(entry, full, 2, helpers), TH);
  assert.deepEqual({ ...values(rated), controls: [] }, values(TH.blankEntry()));
}
console.log('Proposal adoption: ok');
