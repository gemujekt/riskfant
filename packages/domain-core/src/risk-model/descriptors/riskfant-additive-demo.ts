/**
 * @file risk-model/descriptors/riskfant-additive-demo.ts
 *
 * Demo descriptor. An additive model with the same axis structure as the default (S/LTO/VF),
 * more conservative risk-appetite thresholds and different band naming (same CSS classes).
 */

/* eslint-disable sort-keys */

import type { RiskModelDescriptor } from '../types.js';

export const RISKFANT_ADDITIVE_DEMO_RISK_MODEL: RiskModelDescriptor = Object.freeze({
  id: 'riskfant-additive-demo',
  schemaVersion: '1.0',
  kind: 'additive',

  axes: Object.freeze([
    Object.freeze({
      key: 'lto',
      tooltipKey: 'lto.tooltip',
      short: Object.freeze({ de: 'EW', en: 'LTO' }),
      shared: false,
      labelKey: 'lto.label',
      label: Object.freeze({ de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood to Occur' }),
      levels: Object.freeze([
        Object.freeze({ value: 0, labelKey: 'lto.scale0', fallback: '0 - Not occurred' }),
        Object.freeze({ value: 1, labelKey: 'lto.scale1', fallback: '1 - Low' }),
        Object.freeze({ value: 2, labelKey: 'lto.scale2', fallback: '2 - Medium' }),
        Object.freeze({ value: 3, labelKey: 'lto.scale3', fallback: '3 - High' }),
        Object.freeze({ value: 4, labelKey: 'lto.scale4', fallback: '4 - Very High' }),
      ]),
    }),
    Object.freeze({
      key: 'vf',
      tooltipKey: 'vf.tooltip',
      short: Object.freeze({ de: 'AN', en: 'VF' }),
      shared: false,
      labelKey: 'vf.label',
      label: Object.freeze({ de: 'Ausnutzbarkeit', en: 'Exploitability' }),
      levels: Object.freeze([
        Object.freeze({ value: 0, labelKey: 'vf.scale0', fallback: '0 - Not exploitable' }),
        Object.freeze({ value: 1, labelKey: 'vf.scale1', fallback: '1 - Low' }),
        Object.freeze({ value: 2, labelKey: 'vf.scale2', fallback: '2 - Medium' }),
        Object.freeze({ value: 3, labelKey: 'vf.scale3', fallback: '3 - High' }),
        Object.freeze({ value: 4, labelKey: 'vf.scale4', fallback: '4 - Very High' }),
      ]),
    }),
    Object.freeze({
      key: 's',
      tooltipKey: 'threat.protectionTooltip',
      short: Object.freeze({ de: 'SB', en: 'S' }),
      shared: true,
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

  // More conservative appetite: same CSS classes, different thresholds + labels.
  bands: Object.freeze([
    Object.freeze({
      id: 'low',
      max: 3,
      cssClass: 'r-low',
      label: Object.freeze({ de: 'Gering', en: 'Low' }),
      fallback: 'Gering',
    }),
    Object.freeze({
      id: 'medium',
      max: 6,
      cssClass: 'r-med',
      label: Object.freeze({ de: 'Erhöht', en: 'Elevated' }),
      fallback: 'Erhöht',
    }),
    Object.freeze({
      id: 'high',
      max: 9,
      cssClass: 'r-high',
      label: Object.freeze({ de: 'Hoch', en: 'High' }),
      fallback: 'Hoch',
    }),
    Object.freeze({
      id: 'critical',
      max: 11,
      cssClass: 'r-krit',
      label: Object.freeze({ de: 'Sehr hoch', en: 'Severe' }),
      fallback: 'Sehr hoch',
    }),
  ]),

  visualization: Object.freeze({ type: 'heatmap', x: 'vf', y: 'lto' }),

  exportSchema: Object.freeze({ version: 'threat-risk-matrix.v3-demo' }),
}) as RiskModelDescriptor;

export default RISKFANT_ADDITIVE_DEMO_RISK_MODEL;
