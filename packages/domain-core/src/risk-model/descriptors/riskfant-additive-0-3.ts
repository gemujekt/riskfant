/**
 * @file risk-model/descriptors/riskfant-additive-0-3.ts
 *
 * Demo/reference descriptor: ADDITIVE model `score = LTO + VF + S` with compact
 * scales - LTO/VF 0..3, protection S 0..3. Value range 0..9. Data only;
 * src/data/risk-models/riskfant-additive-0-3.js re-exports it. Storage keys
 * s/lto/vf map to the classic storage; markup is descriptor-driven (4 options/axis).
 */

/* eslint-disable sort-keys */

import type { RiskModelDescriptor } from '../types.js';

export const RISKFANT_ADDITIVE_0_3_RISK_MODEL: RiskModelDescriptor = Object.freeze({
  id: 'riskfant-additive-0-3',
  schemaVersion: '1.0',
  kind: 'additive',

  axes: Object.freeze([
    Object.freeze({
      key: 'lto',
      // Deliberately descriptor-local: the global key lto.tooltip describes the
      // default 0-4 scale; this model uses 0-3.
      tooltip: Object.freeze({
        de: 'Eintrittswahrscheinlichkeit: Wie wahrscheinlich tritt die Bedrohung innerhalb der nächsten 12 Monate ein? (0 = nicht aufgetreten, 3 = hoch)',
        en: 'Likelihood to Occur: How likely is the threat to occur within the next 12 months? (0 = not occurred, 3 = high)',
      }),
      shared: false,
      short: Object.freeze({ de: 'EW', en: 'LTO' }),
      labelKey: 'lto.label',
      label: Object.freeze({ de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood to Occur' }),
      levels: Object.freeze([
        Object.freeze({
          value: 0,
          label: Object.freeze({ de: '0 - Nicht aufgetreten', en: '0 - Not occurred' }),
        }),
        Object.freeze({ value: 1, label: Object.freeze({ de: '1 - Niedrig', en: '1 - Low' }) }),
        Object.freeze({ value: 2, label: Object.freeze({ de: '2 - Mittel', en: '2 - Medium' }) }),
        Object.freeze({ value: 3, label: Object.freeze({ de: '3 - Hoch', en: '3 - High' }) }),
      ]),
    }),
    Object.freeze({
      key: 'vf',
      tooltip: Object.freeze({
        de: 'Ausnutzbarkeit: Wie leicht lässt sich die Bedrohung ausnutzen? (0 = nicht ausnutzbar, 3 = hoch)',
        en: 'Exploitability: How easily can the threat be exploited? (0 = not exploitable, 3 = high)',
      }),
      shared: false,
      short: Object.freeze({ de: 'AN', en: 'VF' }),
      labelKey: 'vf.label',
      label: Object.freeze({ de: 'Ausnutzbarkeit', en: 'Exploitability' }),
      levels: Object.freeze([
        Object.freeze({
          value: 0,
          label: Object.freeze({ de: '0 - Nicht ausnutzbar', en: '0 - Not exploitable' }),
        }),
        Object.freeze({ value: 1, label: Object.freeze({ de: '1 - Niedrig', en: '1 - Low' }) }),
        Object.freeze({ value: 2, label: Object.freeze({ de: '2 - Mittel', en: '2 - Medium' }) }),
        Object.freeze({ value: 3, label: Object.freeze({ de: '3 - Hoch', en: '3 - High' }) }),
      ]),
    }),
    Object.freeze({
      key: 's',
      tooltipKey: 'threat.protectionTooltip',
      shared: true,
      short: Object.freeze({ de: 'SB', en: 'S' }),
      labelKey: 'risk.protectionLevel',
      label: Object.freeze({ de: 'Schutzbedarf', en: 'Protection Level' }),
      levels: Object.freeze([
        Object.freeze({ value: 0, labelKey: 'protection.s0', fallback: 'S0 - Low / Public (0)' }),
        Object.freeze({
          value: 1,
          labelKey: 'protection.s1',
          fallback: 'S1 - Medium / Internal (1)',
        }),
        Object.freeze({
          value: 2,
          labelKey: 'protection.s2',
          fallback: 'S2 - High / Confidential (2)',
        }),
        Object.freeze({
          value: 3,
          labelKey: 'protection.s3',
          fallback: 'S3 - Critical / Strictly Confidential (3)',
        }),
      ]),
    }),
  ]),

  aggregation: Object.freeze({ type: 'sum' }),

  // Build-time bands across the reachable range 0..9.
  bands: Object.freeze([
    Object.freeze({
      id: 'low',
      max: 3,
      cssClass: 'r-low',
      labelKey: 'risk.low',
      fallback: 'Niedrig',
      label: Object.freeze({ de: 'Niedrig', en: 'Low' }),
    }),
    Object.freeze({
      id: 'medium',
      max: 5,
      cssClass: 'r-med',
      labelKey: 'risk.medium',
      fallback: 'Mittel',
      label: Object.freeze({ de: 'Mittel', en: 'Medium' }),
    }),
    Object.freeze({
      id: 'high',
      max: 7,
      cssClass: 'r-high',
      labelKey: 'risk.high',
      fallback: 'Hoch',
      label: Object.freeze({ de: 'Hoch', en: 'High' }),
    }),
    Object.freeze({
      id: 'critical',
      max: 9,
      cssClass: 'r-krit',
      labelKey: 'risk.critical',
      fallback: 'Kritisch',
      label: Object.freeze({ de: 'Kritisch', en: 'Critical' }),
    }),
  ]),

  visualization: Object.freeze({ type: 'heatmap', x: 'vf', y: 'lto' }),

  exportSchema: Object.freeze({ version: 'risk-matrix.additive-0-3.v1' }),
}) as RiskModelDescriptor;

export default RISKFANT_ADDITIVE_0_3_RISK_MODEL;
