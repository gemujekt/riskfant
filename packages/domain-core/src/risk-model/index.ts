/**
 * @file risk-model/index.ts
 *
 * The single runtime access point to the active risk model. All layers
 * (scoring, step 2/3 UI, exports) read bands, axes, score bounds and labels
 * exclusively from here.
 *
 * The core does not read the build-time risk-model define global (it would
 * break Node and violate DOM/DCE rules). The SPA bridge
 * (src/data/risk-model/index.js) reads the build-time define and installs it via
 * `setActiveRiskModel` once at load; the backend injects per argument through
 * `createRiskModel` (see ./create.js) instead.
 *
 * The named accessors below are written without helper indirection: each reads
 * the module-level `activeModel` directly.
 *
 * Two aggregation kinds: `sum` (additive, default: score = Σ axis values) and
 * `matrix-lookup` (2-axis matrix: bandId = table[y][x]).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { RISKFANT_DEFAULT_RISK_MODEL } from './descriptors/riskfant-default.js';
import { boundsForAxes } from './validate.js';
import type { I18nFn, RiskBand, RiskModelDescriptor } from './types.js';

export * from './types.js';
export { validateRiskModel, boundsForAxes } from './validate.js';
// Evaluation surface (re-exported so `@riskfant/domain-core/risk-model` is the one
// entry for the SPA bridges). evaluation.ts imports getActiveRiskModel from here
// lazily (default param), so this cycle is init-safe.
export {
  axisByKey,
  panelAxisKeys,
  sharedAxisKeys,
  usesClassicStorage,
  usesClassicMarkup,
  clampToAxis,
  getAggregationOperator,
  scoringAxes,
  axisShortLabel,
  scoreFormulaLabel,
  bandRanges,
  evaluateValues,
  readPanelValues,
  evaluateEntryPanel,
  withPanelAxisValue,
  requiredAxes,
  resolvePanelAssessment,
  resolveThreatAssessment,
  copyInherentToResidual,
  clearPanel,
} from './evaluation.js';
export type {
  PanelAssessment,
  PanelAssessmentStatus,
  ThreatAssessmentStatus,
} from './evaluation.js';
// ONLY the default descriptor is re-exported here, because the SPA risk-model
// bridge (in the application entry's runtime graph) pulls from this entry. The three demo
// descriptors are deliberately NOT re-exported (that would keep their frozen
// data alive in the offline bundle); they live in
// ./descriptors/index.ts, imported only by build-time tooling / non-runtime
// descriptor bridges.
export { RISKFANT_DEFAULT_RISK_MODEL } from './descriptors/riskfant-default.js';
// NOTE: the explicit-injection factory `createRiskModel` lives in ./create.ts
// and is intentionally NOT re-exported here, so it never enters the SPA runtime
// graph through this entry. Backend/tests import it from
// `@riskfant/domain-core/risk-model/create` or the top-level facade.
export type { RiskModelApi } from './create.js';

/**
 * Active descriptor. Default = riskfant-default; the SPA bridge installs the
 * build-injected descriptor via setActiveRiskModel(). The backend injects per
 * argument through createRiskModel() instead and never touches this.
 */
let activeModel: RiskModelDescriptor = RISKFANT_DEFAULT_RISK_MODEL;

/**
 * Install the active risk-model descriptor (bridge/adapter use).
 */
export function setActiveRiskModel(descriptor?: RiskModelDescriptor | null): void {
  activeModel = descriptor && typeof descriptor === 'object' ? descriptor : RISKFANT_DEFAULT_RISK_MODEL;
}

/** The full active risk-model descriptor. */
export function getActiveRiskModel(): RiskModelDescriptor {
  return activeModel;
}

/** The id of the active model (e.g. 'riskfant-default'). */
export function getRiskModelId(): string {
  return activeModel.id;
}

/** Model family (e.g. 'additive', 'matrix-lookup'). */
export function getRiskModelKind(): string {
  return activeModel.kind as string;
}

/** Aggregation kind (default 'sum'). */
export function getAggregationType(): 'sum' | 'product' | 'lookup' {
  return (activeModel.aggregation && activeModel.aggregation.type) || 'sum';
}

/** True when the model uses a numeric score with threshold bands (sum/product). */
export function hasThresholdBands(): boolean {
  const type = getAggregationType();
  return type === 'sum' || type === 'product';
}

/** The axes of the active model. */
export function getRiskAxes(): any {
  return activeModel.axes;
}

/** An axis by key. */
export function getRiskAxis(key: string): any {
  return activeModel.axes.find((axis) => axis.key === key) || null;
}

/** The risk bands (ascending). */
export function getRiskBands(): any {
  return activeModel.bands;
}

/** Visualization hint ({type, x, y}). */
export function getRiskVisualization(): any {
  return activeModel.visualization;
}

/** Score bounds of the active model. */
export function getScoreBounds(): { min: number; max: number } {
  const bounds = boundsForAxes(activeModel);
  if (bounds) return bounds;
  // lookup: no numeric score - informative index bound.
  return { min: 0, max: Math.max(0, activeModel.bands.length - 1) };
}

/** Additive score over an ordered value list (defensively 0-coerced). */
export function additiveScore(values: Array<number | string>): number {
  let sum = 0;
  for (const value of values) {
    sum += parseInt(value as string, 10) || 0;
  }
  return sum;
}

/** Numeric score over a value list per the active model's aggregation kind. */
export function computeScore(values: Array<number | string>): number {
  if (getAggregationType() === 'product') {
    let product = 1;
    for (const value of values) {
      product *= parseInt(value as string, 10) || 0;
    }
    return product;
  }
  return additiveScore(values);
}

/** Band id of a lookup cell (matrix-lookup). Indices are 0-based axis steps. */
export function bandForLookupCell(xIndex: number, yIndex: number): RiskBand | null {
  const agg = activeModel.aggregation as any;
  if (!agg || agg.type !== 'lookup' || !Array.isArray(agg.table)) return null;
  const row = agg.table[yIndex];
  const id = Array.isArray(row) ? row[xIndex] : undefined;
  return id ? bandById(id) : null;
}

/** Map an additive score to its risk band (first band with score <= band.max). */
export function bandForScore(score: number): RiskBand {
  const bands = activeModel.bands as RiskBand[];
  for (const band of bands) {
    if (typeof band.max === 'number' && score <= band.max) return band;
  }
  return bands[bands.length - 1];
}

/** Map a band by id. */
export function bandById(id: string): RiskBand | null {
  return (activeModel.bands as RiskBand[]).find((band) => band.id === id) || null;
}

/**
 * Resolve the displayed band label. Prefers global i18n (`labelKey`), falls back
 * to the descriptor-local `fallback`/`label`.
 */
export function resolveBandLabel(
  band: RiskBand,
  i18nFn?: I18nFn,
  lang: 'de' | 'en' = 'de',
): string {
  if (!band) return '';
  if (band.labelKey && typeof i18nFn === 'function') {
    const translated = i18nFn(band.labelKey);
    if (translated && translated !== band.labelKey) return translated;
  }
  // Language-aware descriptor label BEFORE the (single-language) fallback -
  // otherwise e.g. German band names appear in the English UI.
  if (band.label && (band.label as any)[lang]) return (band.label as any)[lang];
  if (band.fallback) return band.fallback;
  return band.id;
}
