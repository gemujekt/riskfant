/**
 * @file Threat Risk Scoring
 * @module src/data/threats/scoring
 * @description
 * Thin facade over the active risk model (`src/data/risk-model/`).
 * The thresholds and bands come from the active
 * risk-model descriptor so that a build can ship an alternative model
 * (e.g. a 3×3 likelihood×impact matrix) without forking source. With the
 * default descriptor (`riskfant-default`) the additive formula below applies.
 *
 * Default model:   score = LTO + VF + S
 *    LTO - Likelihood To Occur (0 – 4)
 *    VF  - Vulnerability Factor (0 – 4)
 *    S   - Protection Need (0 – 3)   ·  shared per threat, not per panel
 *
 * Bands (inclusive upper bounds):  ≤5 low · ≤8 medium · ≤10 high · else critical
 *
 * The public API (`RISK_BANDS`, `SCORE_MIN/MAX`, `calcScore`, `riskBand`,
 * `riskLabel`, `riskCssClass`) is kept stable for all existing importers.
 */

import {
  additiveScore,
  bandForScore,
  getRiskBands,
  getScoreBounds,
  resolveBandLabel,
} from "../risk-model/index.js";

const SCORE_BOUNDS = getScoreBounds();

export const SCORE_MIN = SCORE_BOUNDS.min;
export const SCORE_MAX = SCORE_BOUNDS.max;

/**
 * Risk bands of the active model (ascending, inclusive upper bounds).
 * @type {ReadonlyArray<{id: string, max: number, cssClass: string, labelKey: string, fallback: string}>}
 */
export const RISK_BANDS = getRiskBands();

/**
 * Compute the integer risk score for the default additive model.
 * Missing / non-numeric inputs are coerced to 0 (defensive).
 *
 * @param {number|string} lto
 * @param {number|string} vf
 * @param {number|string} s
 * @returns {number} integer score
 */
export function calcScore(lto, vf, s) {
  return additiveScore([lto, vf, s]);
}

/**
 * Map a score to its risk band record.
 * @param {number} score
 * @returns {{id: string, cssClass: string, labelKey: string, fallback: string}}
 */
export function riskBand(score) {
  return bandForScore(score);
}

/**
 * Resolve the risk band label, optionally translated.
 * @param {number} score
 * @param {Function} [i18nFn]
 * @returns {string}
 */
export function riskLabel(score, i18nFn) {
  return resolveBandLabel(bandForScore(score), i18nFn);
}

/**
 * CSS class matching the current risk band (for pills / chips).
 * @param {number} score
 * @returns {string}
 */
export function riskCssClass(score) {
  return bandForScore(score).cssClass;
}
