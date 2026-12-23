/**
 * @file risk-model/descriptors/iso-3x3.ts
 *
 * Demo/reference descriptor for a classic 3x3 "likelihood x impact" risk matrix
 * (ISO-31000 style). Two axes with 3 levels each (1..3) and product aggregation:
 * score = likelihood (1..3) x impact (1..3) => reachable values 1,2,3,4,6,9.
 * Bands are fixed at build time and checked against the reachable range [1..9]
 * by validate.ts. Data only; src/data/risk-models/iso-3x3.js re-exports it.
 */

/* eslint-disable sort-keys */

import type { RiskModelDescriptor } from '../types.js';

export const ISO_3X3_RISK_MODEL: RiskModelDescriptor = Object.freeze({
  id: 'iso-3x3',
  schemaVersion: '1.0',
  kind: 'matrix',

  axes: Object.freeze([
    // Protection level: always shown and stored (classification), but in a pure
    // L x I matrix model it does NOT enter the score (scoring: false).
    Object.freeze({
      key: 's',
      short: Object.freeze({ de: 'SB', en: 'S' }),
      shared: true,
      scoring: false,
      labelKey: 'risk.protectionLevel',
      tooltipKey: 'threat.protectionTooltip',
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
    Object.freeze({
      key: 'likelihood',
      shared: false,
      short: Object.freeze({ de: 'W', en: 'L' }),
      label: Object.freeze({ de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood' }),
      tooltip: Object.freeze({
        de: 'Eintrittswahrscheinlichkeit: Wie wahrscheinlich tritt die Bedrohung innerhalb der nächsten 12 Monate ein? (1 = selten, 3 = wahrscheinlich)',
        en: 'Likelihood: How likely is the threat to occur within the next 12 months? (1 = rare, 3 = likely)',
      }),
      levels: Object.freeze([
        Object.freeze({ value: 1, label: Object.freeze({ de: '1 - Selten', en: '1 - Rare' }) }),
        Object.freeze({
          value: 2,
          label: Object.freeze({ de: '2 - Möglich', en: '2 - Possible' }),
        }),
        Object.freeze({
          value: 3,
          label: Object.freeze({ de: '3 - Wahrscheinlich', en: '3 - Likely' }),
        }),
      ]),
    }),
    Object.freeze({
      key: 'impact',
      shared: false,
      short: Object.freeze({ de: 'A', en: 'I' }),
      label: Object.freeze({ de: 'Auswirkung', en: 'Impact' }),
      tooltip: Object.freeze({
        de: 'Auswirkung: Wie schwerwiegend wäre der Schaden bei Eintritt? (1 = gering, 3 = schwerwiegend)',
        en: 'Impact: How severe would the damage be if the threat materialises? (1 = minor, 3 = severe)',
      }),
      levels: Object.freeze([
        Object.freeze({ value: 1, label: Object.freeze({ de: '1 - Gering', en: '1 - Minor' }) }),
        Object.freeze({
          value: 2,
          label: Object.freeze({ de: '2 - Spürbar', en: '2 - Moderate' }),
        }),
        Object.freeze({
          value: 3,
          label: Object.freeze({ de: '3 - Schwerwiegend', en: '3 - Severe' }),
        }),
      ]),
    }),
  ]),

  aggregation: Object.freeze({ type: 'product' }),

  // Build-time bands across the reachable range 1..9.
  bands: Object.freeze([
    Object.freeze({
      id: 'low',
      labelKey: 'risk.low',
      max: 2,
      cssClass: 'r-low',
      label: Object.freeze({ de: 'Niedrig', en: 'Low' }),
      fallback: 'Niedrig',
    }),
    Object.freeze({
      id: 'medium',
      labelKey: 'risk.medium',
      max: 4,
      cssClass: 'r-med',
      label: Object.freeze({ de: 'Mittel', en: 'Medium' }),
      fallback: 'Mittel',
    }),
    Object.freeze({
      id: 'high',
      labelKey: 'risk.high',
      max: 6,
      cssClass: 'r-high',
      label: Object.freeze({ de: 'Hoch', en: 'High' }),
      fallback: 'Hoch',
    }),
    Object.freeze({
      id: 'critical',
      labelKey: 'risk.critical',
      max: 9,
      cssClass: 'r-krit',
      label: Object.freeze({ de: 'Kritisch', en: 'Critical' }),
      fallback: 'Kritisch',
    }),
  ]),

  visualization: Object.freeze({ type: 'matrix', x: 'likelihood', y: 'impact' }),

  exportSchema: Object.freeze({ version: 'risk-matrix.iso-3x3.v1' }),
}) as RiskModelDescriptor;

export default ISO_3X3_RISK_MODEL;
