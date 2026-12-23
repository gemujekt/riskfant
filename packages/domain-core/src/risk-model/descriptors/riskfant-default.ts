/**
 * @file risk-model/descriptors/riskfant-default.ts
 *
 * Default risk-model descriptor: the additive 3-factor model
 * `score = LTO + VF + S` (value range 0..11, 4 risk bands). Data only, no
 * logic.
 *
 * Axis/level labels reference the i18n keys (`labelKey`) with fallback
 * strings so a descriptor-driven UI works without string duplication.
 */

/* eslint-disable sort-keys */

import type { RiskModelDescriptor } from '../types.js';

export const RISKFANT_DEFAULT_RISK_MODEL: RiskModelDescriptor = Object.freeze({
  id: 'riskfant-default',
  schemaVersion: '1.0',
  kind: 'additive',

  axes: Object.freeze([
    Object.freeze({
      key: 'lto',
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

  // Inclusive upper band bounds (additive). Order = ascending.
  bands: Object.freeze([
    Object.freeze({
      id: 'low',
      max: 5,
      cssClass: 'r-low',
      labelKey: 'risk.low',
      fallback: 'Niedrig',
      label: Object.freeze({ de: 'Niedrig', en: 'Low' }),
    }),
    Object.freeze({
      id: 'medium',
      max: 8,
      cssClass: 'r-med',
      labelKey: 'risk.medium',
      fallback: 'Mittel',
      label: Object.freeze({ de: 'Mittel', en: 'Medium' }),
    }),
    Object.freeze({
      id: 'high',
      max: 10,
      cssClass: 'r-high',
      labelKey: 'risk.high',
      fallback: 'Hoch',
      label: Object.freeze({ de: 'Hoch', en: 'High' }),
    }),
    Object.freeze({
      id: 'critical',
      max: 11,
      cssClass: 'r-krit',
      labelKey: 'risk.critical',
      fallback: 'Kritisch',
      label: Object.freeze({ de: 'Kritisch', en: 'Critical' }),
    }),
  ]),

  // Heatmap projects LTO x VF; the shared S axis is folded into the score.
  visualization: Object.freeze({ type: 'heatmap', x: 'vf', y: 'lto' }),

  exportSchema: Object.freeze({ version: 'threat-risk-matrix.v3' }),
}) as RiskModelDescriptor;

export default RISKFANT_DEFAULT_RISK_MODEL;
