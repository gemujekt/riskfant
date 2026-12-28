#!/usr/bin/env node
// The portfolio calls a threat analysis complete by the rule of the navigation: every active threat
// decided, every relevant one with an assessed inherent and residual risk.
import assert from 'node:assert/strict';
import * as TH from '../src/data/threats/state-shape.js';
import * as EV from '../src/data/risk-model/evaluation.js';
import { getDefaultCatalog } from '../src/data/threats/index.js';
import { RISKFANT_DEFAULT_RISK_MODEL as model } from '../src/data/risk-models/riskfant-default.js';
import { ISO_3X3_RISK_MODEL } from '../src/data/risk-models/iso-3x3.js';
import { moduleStatesOf, threatProgressOf } from '../src/ui-v2/views/portfolio-status.js';

const state = (doc, riskModel = model) =>
  moduleStatesOf(doc, { threatAnalysis: true }, riskModel).threatAnalysis;
const decide = (relevant) => TH.withRelevant(TH.blankEntry(), relevant);
const rate = (entry, axes, riskModel = model, panels = ['inherent', 'residual']) =>
  panels.reduce(
    (rated, panel) =>
      Object.entries(axes).reduce(
        (e, [key, value]) => EV.withPanelAxisValue(e, panel, key, value, riskModel),
        rated,
      ),
    entry,
  );
const numbers = getDefaultCatalog().threats.map((t) => t.number);
const all = (entry) => Object.fromEntries(numbers.map((n) => [n, entry]));

assert.equal(state({}), 'not_started');
assert.equal(state({ assessments: { 1: rate(decide(true), { s: 1, lto: 1, vf: 1 }) } }), 'partial');
assert.equal(state({ assessments: all(decide(false)) }), 'complete');
assert.equal(
  state({ assessments: { ...all(decide(false)), 1: decide(true) } }),
  'partial',
  'a relevant threat without an inherent risk is open',
);
assert.equal(
  state({
    assessments: {
      ...all(decide(false)),
      1: rate(decide(true), { s: 1, lto: 1, vf: 1 }, model, ['inherent']),
    },
  }),
  'partial',
  'a relevant threat without a residual risk is open',
);
assert.equal(
  state({
    assessments: { ...all(decide(false)), 1: rate(decide(true), { s: 1, lto: 1, vf: 1 }) },
  }),
  'complete',
);
// Counted with the risk model of the assessment itself.
const iso = {
  assessments: {
    ...all(decide(false)),
    1: rate(decide(true), { likelihood: 1, impact: 2 }, ISO_3X3_RISK_MODEL),
  },
};
assert.equal(state(iso, ISO_3X3_RISK_MODEL), 'complete');
assert.equal(state(iso), 'partial');

// Threats merged into a successor stay in an imported catalogue but need no decision.
const catalog = {
  threats: [
    { id: 'T-001', number: 1 },
    { id: 'T-002', number: 2, status: 'retired' },
  ],
};
const own = { threatCatalog: catalog, customThreats: [{ id: 101, number: 101 }] };
assert.deepEqual(threatProgressOf({ ...own, assessments: { 1: decide(false), 2: decide(true) } }), {
  reviewed: 1,
  total: 2,
});
assert.equal(state({ ...own, assessments: { 1: decide(false), 101: decide(false) } }), 'complete');
console.log('Portfolio threat state: ok');
