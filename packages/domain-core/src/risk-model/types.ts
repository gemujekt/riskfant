/**
 * @file risk-model/types.ts
 *
 * Risk-model descriptor v1.0 types. Intentionally permissive (structural,
 * optional-rich) so the four shipped descriptors and any build-injected custom
 * descriptor type-check without churn. The runtime contract is enforced by
 * validate.ts, not by these types.
 */

import type { Lang } from '../ports/index.js';

/** Localized label map. */
export interface LocalizedText {
  de?: string;
  en?: string;
}

/** A single axis level (scoring step). */
export interface RiskAxisLevel {
  value: number;
  labelKey?: string;
  fallback?: string;
  label?: LocalizedText;
}

/** A risk-model axis (e.g. LTO, VF, S, likelihood, impact). */
export interface RiskAxis {
  key: string;
  short?: string | LocalizedText;
  shared?: boolean;
  /** When false, the axis is shown/stored but NOT folded into the score. */
  scoring?: boolean;
  labelKey?: string;
  label?: LocalizedText;
  tooltipKey?: string;
  tooltip?: LocalizedText;
  levels: ReadonlyArray<RiskAxisLevel>;
}

/** A risk band (low/medium/high/critical, or custom). */
export interface RiskBand {
  id: string;
  /** Inclusive upper bound for threshold (sum/product) models. */
  max?: number;
  cssClass: string;
  labelKey?: string;
  fallback?: string;
  label?: LocalizedText;
}

/** Score aggregation strategy. */
export interface RiskAggregation {
  type: 'sum' | 'product' | 'lookup';
  /** lookup only: x-axis key. */
  x?: string;
  /** lookup only: y-axis key. */
  y?: string;
  /** lookup only: 2D table of band ids [y][x]. */
  table?: ReadonlyArray<ReadonlyArray<string>>;
}

/** Visualization hint. */
export interface RiskVisualization {
  type: string;
  x?: string;
  y?: string;
}

/** The full risk-model descriptor (v1.0). */
export interface RiskModelDescriptor {
  id: string;
  schemaVersion?: string;
  kind?: string;
  axes: ReadonlyArray<RiskAxis>;
  aggregation?: RiskAggregation;
  bands: ReadonlyArray<RiskBand>;
  visualization?: RiskVisualization;
  exportSchema?: { version: string };
}

/** Optional i18n resolver function (callback signature `t(key)`). */
export type I18nFn = (key: string, lang?: Lang) => string;
