/**
 * Append-only archive of independently verified historical descriptors.
 *
 * These are independent literal snapshots: this module deliberately imports
 * no current descriptor. Never edit or remove an archived object. When a
 * reviewed descriptor changes, append its new complete snapshot so persisted
 * assessments remain addressable by canonical SHA-256 hash.
 */

const RISKFANT_DEFAULT_RISK_MODEL_3_12_11 = {
  id: 'riskfant-default',
  schemaVersion: '1.0',
  kind: 'additive',
  axes: [
    {
      key: 'lto',
      short: { de: 'EW', en: 'LTO' },
      shared: false,
      labelKey: 'lto.label',
      label: { de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood to Occur' },
      levels: [
        { value: 0, labelKey: 'lto.scale0', fallback: '0 - Not occurred' },
        { value: 1, labelKey: 'lto.scale1', fallback: '1 - Low' },
        { value: 2, labelKey: 'lto.scale2', fallback: '2 - Medium' },
        { value: 3, labelKey: 'lto.scale3', fallback: '3 - High' },
        { value: 4, labelKey: 'lto.scale4', fallback: '4 - Very High' },
      ],
    },
    {
      key: 'vf',
      short: { de: 'AN', en: 'VF' },
      shared: false,
      labelKey: 'vf.label',
      label: { de: 'Ausnutzbarkeit', en: 'Exploitability' },
      levels: [
        { value: 0, labelKey: 'vf.scale0', fallback: '0 - Not exploitable' },
        { value: 1, labelKey: 'vf.scale1', fallback: '1 - Low' },
        { value: 2, labelKey: 'vf.scale2', fallback: '2 - Medium' },
        { value: 3, labelKey: 'vf.scale3', fallback: '3 - High' },
        { value: 4, labelKey: 'vf.scale4', fallback: '4 - Very High' },
      ],
    },
    {
      key: 's',
      short: { de: 'SB', en: 'S' },
      shared: true,
      labelKey: 'risk.protectionLevel',
      label: { de: 'Schutzbedarf', en: 'Protection Level' },
      levels: [
        { value: 0, labelKey: 'protection.s0', fallback: 'S0 - Low / Public (0)' },
        { value: 1, labelKey: 'protection.s1', fallback: 'S1 - Medium / Internal (1)' },
        { value: 2, labelKey: 'protection.s2', fallback: 'S2 - High / Confidential (2)' },
        {
          value: 3,
          labelKey: 'protection.s3',
          fallback: 'S3 - Critical / Strictly Confidential (3)',
        },
      ],
    },
  ],
  aggregation: { type: 'sum' },
  bands: [
    {
      id: 'low',
      max: 5,
      cssClass: 'r-low',
      labelKey: 'risk.low',
      fallback: 'Niedrig',
      label: { de: 'Niedrig', en: 'Low' },
    },
    {
      id: 'medium',
      max: 8,
      cssClass: 'r-med',
      labelKey: 'risk.medium',
      fallback: 'Mittel',
      label: { de: 'Mittel', en: 'Medium' },
    },
    {
      id: 'high',
      max: 10,
      cssClass: 'r-high',
      labelKey: 'risk.high',
      fallback: 'Hoch',
      label: { de: 'Hoch', en: 'High' },
    },
    {
      id: 'critical',
      max: 11,
      cssClass: 'r-krit',
      labelKey: 'risk.critical',
      fallback: 'Kritisch',
      label: { de: 'Kritisch', en: 'Critical' },
    },
  ],
  visualization: { type: 'heatmap', x: 'vf', y: 'lto' },
  exportSchema: { version: 'threat-risk-matrix.v3' },
};

const ISO_3X3_RISK_MODEL_3_12_11 = {
  id: 'iso-3x3',
  schemaVersion: '1.0',
  kind: 'matrix',
  axes: [
    {
      key: 's',
      short: { de: 'SB', en: 'S' },
      shared: true,
      scoring: false,
      labelKey: 'risk.protectionLevel',
      tooltipKey: 'threat.protectionTooltip',
      label: { de: 'Schutzbedarf', en: 'Protection Level' },
      levels: [
        { value: 0, labelKey: 'protection.s0', fallback: 'S0 - Low / Public (0)' },
        { value: 1, labelKey: 'protection.s1', fallback: 'S1 - Medium / Internal (1)' },
        { value: 2, labelKey: 'protection.s2', fallback: 'S2 - High / Confidential (2)' },
        {
          value: 3,
          labelKey: 'protection.s3',
          fallback: 'S3 - Critical / Strictly Confidential (3)',
        },
      ],
    },
    {
      key: 'likelihood',
      shared: false,
      short: { de: 'W', en: 'L' },
      label: { de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood' },
      tooltip: {
        de: 'Eintrittswahrscheinlichkeit: Wie wahrscheinlich tritt die Bedrohung innerhalb der nächsten 12 Monate ein? (1 = selten, 3 = wahrscheinlich)',
        en: 'Likelihood: How likely is the threat to occur within the next 12 months? (1 = rare, 3 = likely)',
      },
      levels: [
        { value: 1, label: { de: '1 - Selten', en: '1 - Rare' } },
        { value: 2, label: { de: '2 - Möglich', en: '2 - Possible' } },
        { value: 3, label: { de: '3 - Wahrscheinlich', en: '3 - Likely' } },
      ],
    },
    {
      key: 'impact',
      shared: false,
      short: { de: 'A', en: 'I' },
      label: { de: 'Auswirkung', en: 'Impact' },
      tooltip: {
        de: 'Auswirkung: Wie schwerwiegend wäre der Schaden bei Eintritt? (1 = gering, 3 = schwerwiegend)',
        en: 'Impact: How severe would the damage be if the threat materialises? (1 = minor, 3 = severe)',
      },
      levels: [
        { value: 1, label: { de: '1 - Gering', en: '1 - Minor' } },
        { value: 2, label: { de: '2 - Spürbar', en: '2 - Moderate' } },
        { value: 3, label: { de: '3 - Schwerwiegend', en: '3 - Severe' } },
      ],
    },
  ],
  aggregation: { type: 'product' },
  bands: [
    {
      id: 'low',
      labelKey: 'risk.low',
      max: 2,
      cssClass: 'r-low',
      label: { de: 'Niedrig', en: 'Low' },
      fallback: 'Niedrig',
    },
    {
      id: 'medium',
      labelKey: 'risk.medium',
      max: 4,
      cssClass: 'r-med',
      label: { de: 'Mittel', en: 'Medium' },
      fallback: 'Mittel',
    },
    {
      id: 'high',
      labelKey: 'risk.high',
      max: 6,
      cssClass: 'r-high',
      label: { de: 'Hoch', en: 'High' },
      fallback: 'Hoch',
    },
    {
      id: 'critical',
      labelKey: 'risk.critical',
      max: 9,
      cssClass: 'r-krit',
      label: { de: 'Kritisch', en: 'Critical' },
      fallback: 'Kritisch',
    },
  ],
  visualization: { type: 'matrix', x: 'likelihood', y: 'impact' },
  exportSchema: { version: 'risk-matrix.iso-3x3.v1' },
};

const RISKFANT_ADDITIVE_0_3_RISK_MODEL_3_12_11 = {
  id: 'riskfant-additive-0-3',
  schemaVersion: '1.0',
  kind: 'additive',
  axes: [
    {
      key: 'lto',
      tooltip: {
        de: 'Eintrittswahrscheinlichkeit: Wie wahrscheinlich tritt die Bedrohung innerhalb der nächsten 12 Monate ein? (0 = nicht aufgetreten, 3 = hoch)',
        en: 'Likelihood to Occur: How likely is the threat to occur within the next 12 months? (0 = not occurred, 3 = high)',
      },
      shared: false,
      short: { de: 'EW', en: 'LTO' },
      labelKey: 'lto.label',
      label: { de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood to Occur' },
      levels: [
        { value: 0, label: { de: '0 - Nicht aufgetreten', en: '0 - Not occurred' } },
        { value: 1, label: { de: '1 - Niedrig', en: '1 - Low' } },
        { value: 2, label: { de: '2 - Mittel', en: '2 - Medium' } },
        { value: 3, label: { de: '3 - Hoch', en: '3 - High' } },
      ],
    },
    {
      key: 'vf',
      tooltip: {
        de: 'Ausnutzbarkeit: Wie leicht lässt sich die Bedrohung ausnutzen? (0 = nicht ausnutzbar, 3 = hoch)',
        en: 'Exploitability: How easily can the threat be exploited? (0 = not exploitable, 3 = high)',
      },
      shared: false,
      short: { de: 'AN', en: 'VF' },
      labelKey: 'vf.label',
      label: { de: 'Ausnutzbarkeit', en: 'Exploitability' },
      levels: [
        { value: 0, label: { de: '0 - Nicht ausnutzbar', en: '0 - Not exploitable' } },
        { value: 1, label: { de: '1 - Niedrig', en: '1 - Low' } },
        { value: 2, label: { de: '2 - Mittel', en: '2 - Medium' } },
        { value: 3, label: { de: '3 - Hoch', en: '3 - High' } },
      ],
    },
    {
      key: 's',
      tooltipKey: 'threat.protectionTooltip',
      shared: true,
      short: { de: 'SB', en: 'S' },
      labelKey: 'risk.protectionLevel',
      label: { de: 'Schutzbedarf', en: 'Protection Level' },
      levels: [
        { value: 0, labelKey: 'protection.s0', fallback: 'S0 - Low / Public (0)' },
        { value: 1, labelKey: 'protection.s1', fallback: 'S1 - Medium / Internal (1)' },
        { value: 2, labelKey: 'protection.s2', fallback: 'S2 - High / Confidential (2)' },
        {
          value: 3,
          labelKey: 'protection.s3',
          fallback: 'S3 - Critical / Strictly Confidential (3)',
        },
      ],
    },
  ],
  aggregation: { type: 'sum' },
  bands: [
    {
      id: 'low',
      max: 3,
      cssClass: 'r-low',
      labelKey: 'risk.low',
      fallback: 'Niedrig',
      label: { de: 'Niedrig', en: 'Low' },
    },
    {
      id: 'medium',
      max: 5,
      cssClass: 'r-med',
      labelKey: 'risk.medium',
      fallback: 'Mittel',
      label: { de: 'Mittel', en: 'Medium' },
    },
    {
      id: 'high',
      max: 7,
      cssClass: 'r-high',
      labelKey: 'risk.high',
      fallback: 'Hoch',
      label: { de: 'Hoch', en: 'High' },
    },
    {
      id: 'critical',
      max: 9,
      cssClass: 'r-krit',
      labelKey: 'risk.critical',
      fallback: 'Kritisch',
      label: { de: 'Kritisch', en: 'Critical' },
    },
  ],
  visualization: { type: 'heatmap', x: 'vf', y: 'lto' },
  exportSchema: { version: 'risk-matrix.additive-0-3.v1' },
};

// Descriptor literal whose exact hash occurs in saved V1-profile states; its
// tooltip texts differ from the current descriptor in two umlaut spellings.
const ISO_3X3_RISK_MODEL_2026_07_17 = {
  id: 'iso-3x3',
  schemaVersion: '1.0',
  kind: 'matrix',
  axes: [
    {
      key: 's',
      short: {
        de: 'SB',
        en: 'S',
      },
      shared: true,
      scoring: false,
      labelKey: 'risk.protectionLevel',
      tooltipKey: 'threat.protectionTooltip',
      label: {
        de: 'Schutzbedarf',
        en: 'Protection Level',
      },
      levels: [
        {
          value: 0,
          labelKey: 'protection.s0',
          fallback: 'S0 - Low / Public (0)',
        },
        {
          value: 1,
          labelKey: 'protection.s1',
          fallback: 'S1 - Medium / Internal (1)',
        },
        {
          value: 2,
          labelKey: 'protection.s2',
          fallback: 'S2 - High / Confidential (2)',
        },
        {
          value: 3,
          labelKey: 'protection.s3',
          fallback: 'S3 - Critical / Strictly Confidential (3)',
        },
      ],
    },
    {
      key: 'likelihood',
      shared: false,
      short: {
        de: 'W',
        en: 'L',
      },
      label: {
        de: 'Eintrittswahrscheinlichkeit',
        en: 'Likelihood',
      },
      tooltip: {
        de: 'Eintrittswahrscheinlichkeit: Wie wahrscheinlich tritt die Bedrohung innerhalb der naechsten 12 Monate ein? (1 = selten, 3 = wahrscheinlich)',
        en: 'Likelihood: How likely is the threat to occur within the next 12 months? (1 = rare, 3 = likely)',
      },
      levels: [
        {
          value: 1,
          label: {
            de: '1 - Selten',
            en: '1 - Rare',
          },
        },
        {
          value: 2,
          label: {
            de: '2 - Möglich',
            en: '2 - Possible',
          },
        },
        {
          value: 3,
          label: {
            de: '3 - Wahrscheinlich',
            en: '3 - Likely',
          },
        },
      ],
    },
    {
      key: 'impact',
      shared: false,
      short: {
        de: 'A',
        en: 'I',
      },
      label: {
        de: 'Auswirkung',
        en: 'Impact',
      },
      tooltip: {
        de: 'Auswirkung: Wie schwerwiegend waere der Schaden bei Eintritt? (1 = gering, 3 = schwerwiegend)',
        en: 'Impact: How severe would the damage be if the threat materialises? (1 = minor, 3 = severe)',
      },
      levels: [
        {
          value: 1,
          label: {
            de: '1 - Gering',
            en: '1 - Minor',
          },
        },
        {
          value: 2,
          label: {
            de: '2 - Spürbar',
            en: '2 - Moderate',
          },
        },
        {
          value: 3,
          label: {
            de: '3 - Schwerwiegend',
            en: '3 - Severe',
          },
        },
      ],
    },
  ],
  aggregation: {
    type: 'product',
  },
  bands: [
    {
      id: 'low',
      labelKey: 'risk.low',
      max: 2,
      cssClass: 'r-low',
      label: {
        de: 'Niedrig',
        en: 'Low',
      },
      fallback: 'Niedrig',
    },
    {
      id: 'medium',
      labelKey: 'risk.medium',
      max: 4,
      cssClass: 'r-med',
      label: {
        de: 'Mittel',
        en: 'Medium',
      },
      fallback: 'Mittel',
    },
    {
      id: 'high',
      labelKey: 'risk.high',
      max: 6,
      cssClass: 'r-high',
      label: {
        de: 'Hoch',
        en: 'High',
      },
      fallback: 'Hoch',
    },
    {
      id: 'critical',
      labelKey: 'risk.critical',
      max: 9,
      cssClass: 'r-krit',
      label: {
        de: 'Kritisch',
        en: 'Critical',
      },
      fallback: 'Kritisch',
    },
  ],
  visualization: {
    type: 'matrix',
    x: 'likelihood',
    y: 'impact',
  },
  exportSchema: {
    version: 'risk-matrix.iso-3x3.v1',
  },
};

export const HISTORICAL_RISK_MODEL_DESCRIPTORS = Object.freeze([
  RISKFANT_DEFAULT_RISK_MODEL_3_12_11,
  ISO_3X3_RISK_MODEL_3_12_11,
  RISKFANT_ADDITIVE_0_3_RISK_MODEL_3_12_11,
  ISO_3X3_RISK_MODEL_2026_07_17,
]);
