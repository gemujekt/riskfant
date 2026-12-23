/**
 * @file export/risk-axis-text.js
 * Rating dimensions of the risk model as the generated documents name them:
 * always the written-out label ("Eintrittswahrscheinlichkeit",
 * "Ausnutzbarkeit", "Schutzbedarf"), never the short code ("EW", "AN", "SB",
 * "LTO", "VF", "S"). The interface shows the full labels as well; the PDF,
 * Word and SVG exporters derive theirs from here instead of from
 * `axisShortLabel()`.
 * @module export/risk-axis-text
 */

import { resolveAxisLabel } from '../data/risk-model/axis-label.js';
import {
  axisShortLabel,
  getAggregationOperator,
  scoringAxes,
} from '../data/risk-model/evaluation.js';

/** Written-out name of a rating dimension in the export language. */
export function axisExportLabel(axis, lang) {
  if (!axis) return '';
  const language = lang === 'en' ? 'en' : 'de';
  return resolveAxisLabel(axis, language) || axisShortLabel(axis, language) || '';
}

/** Value range of an axis in words ("0 bis 4" / "0 to 4"); '' without levels. */
export function axisRangeText(axis, lang) {
  const values = (axis?.levels || []).map((level) => Number(level.value)).filter(Number.isFinite);
  if (!values.length) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? String(min) : `${min} ${lang === 'en' ? 'to' : 'bis'} ${max}`;
}

/**
 * Score formula with written-out dimension names, e.g.
 * "Eintrittswahrscheinlichkeit (0 bis 4) + Ausnutzbarkeit (0 bis 4) + Schutzbedarf (0 bis 3)".
 */
export function scoreFormulaExportText(model, lang, { withRanges = false } = {}) {
  const op = ` ${getAggregationOperator(model)} `;
  return scoringAxes(model)
    .map((axis) => {
      const name = axisExportLabel(axis, lang);
      const range = withRanges ? axisRangeText(axis, lang) : '';
      return range ? `${name} (${range})` : name;
    })
    .join(op);
}

/**
 * Derivation of one score with written-out names, e.g.
 * "Eintrittswahrscheinlichkeit 4 + Ausnutzbarkeit 4 + Schutzbedarf 3".
 * @param {object} model active risk model
 * @param {Record<string, unknown>} values panel values by axis key
 * @param {'de'|'en'} lang
 * @param {string} [missing] text for a missing value
 */
export function scoreBreakdownExportText(model, values, lang, missing = '?') {
  const op = ` ${getAggregationOperator(model)} `;
  return scoringAxes(model)
    .map((axis) => {
      const value = values?.[axis.key];
      return `${axisExportLabel(axis, lang)} ${value ?? missing}`;
    })
    .join(op);
}
