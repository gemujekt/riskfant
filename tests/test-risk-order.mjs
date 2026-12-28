#!/usr/bin/env node
// One order of threats by risk for the overview, the results and the decisions.
import assert from 'node:assert/strict';
import { byRisk } from '../src/oversight/risk-order.js';
import { decisionList } from '../src/oversight/decisions.js';
import { normalizeOversight } from '../src/oversight/state.js';

const panel = (score) => (score === null ? { status: 'partial', score: null } : { status: 'assessed', score, level: 'high' });
const threat = (number, residual, inherent) => ({ key: String(number), number, relevant: true, residual: panel(residual), inherent: panel(inherent) });
const threats = [
  threat(3, null, 11), threat(6, 9, 10), threat(10, 9, 11), threat(12, 10, 10), threat(5, 9, null),
  threat(2, 9, 10), threat(1, null, null), threat(8, 0, 0),
];
assert.deepEqual([...threats].sort(byRisk).map((x) => x.number), [12, 10, 2, 6, 5, 8, 3, 1]);
assert.deepEqual(
  decisionList(normalizeOversight(undefined), { threats, today: '2026-12-27', measures: [] }).map((x) => x.threat.number),
  [12, 10, 2, 6, 5, 8],
  'the decisions follow the same order',
);
console.log('Order by risk: ok');
