/**
 * @file risk-model/create.ts
 *
 * Explicit-injection risk-model factory for headless callers (backend, tests):
 * a `RiskModelApi` bound to ONE descriptor, with no global and no shared active
 * model. Kept SEPARATE from index.ts so it is never pulled into the SPA runtime
 * graph (which only needs the active-model accessors).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { RISKFANT_DEFAULT_RISK_MODEL } from './descriptors/riskfant-default.js';
import { boundsForAxes } from './validate.js';
import type { I18nFn, RiskBand, RiskModelDescriptor } from './types.js';

/** A risk-model API bound to one descriptor (explicit injection). */
export interface RiskModelApi {
  id: string;
  kind: string;
  aggregationType: 'sum' | 'product' | 'lookup';
  descriptor: RiskModelDescriptor;
  computeScore(values: Array<number | string>): number;
  additiveScore(values: Array<number | string>): number;
  bandForScore(score: number): RiskBand;
  bandForLookupCell(xIndex: number, yIndex: number): RiskBand | null;
  bandById(id: string): RiskBand | null;
  getScoreBounds(): { min: number; max: number };
  resolveBandLabel(band: RiskBand, i18n?: I18nFn, lang?: 'de' | 'en'): string;
}

function aggregationTypeOf(model: RiskModelDescriptor): 'sum' | 'product' | 'lookup' {
  return (model.aggregation && model.aggregation.type) || 'sum';
}

function additiveScoreOf(values: Array<number | string>): number {
  let sum = 0;
  for (const value of values) {
    sum += parseInt(value as string, 10) || 0;
  }
  return sum;
}

function computeScoreOf(model: RiskModelDescriptor, values: Array<number | string>): number {
  if (aggregationTypeOf(model) === 'product') {
    let product = 1;
    for (const value of values) {
      product *= parseInt(value as string, 10) || 0;
    }
    return product;
  }
  return additiveScoreOf(values);
}

function bandByIdOf(model: RiskModelDescriptor, id: string): RiskBand | null {
  return (model.bands as RiskBand[]).find((band) => band.id === id) || null;
}

function bandForLookupCellOf(model: RiskModelDescriptor, xIndex: number, yIndex: number): RiskBand | null {
  const agg = model.aggregation as any;
  if (!agg || agg.type !== 'lookup' || !Array.isArray(agg.table)) return null;
  const row = agg.table[yIndex];
  const id = Array.isArray(row) ? row[xIndex] : undefined;
  return id ? bandByIdOf(model, id) : null;
}

function bandForScoreOf(model: RiskModelDescriptor, score: number): RiskBand {
  const bands = model.bands as RiskBand[];
  for (const band of bands) {
    if (typeof band.max === 'number' && score <= band.max) return band;
  }
  return bands[bands.length - 1];
}

function scoreBoundsOf(model: RiskModelDescriptor): { min: number; max: number } {
  const bounds = boundsForAxes(model);
  if (bounds) return bounds;
  return { min: 0, max: Math.max(0, model.bands.length - 1) };
}

function resolveBandLabelOf(band: RiskBand, i18nFn?: I18nFn, lang: 'de' | 'en' = 'de'): string {
  if (!band) return '';
  if (band.labelKey && typeof i18nFn === 'function') {
    const translated = i18nFn(band.labelKey);
    if (translated && translated !== band.labelKey) return translated;
  }
  if (band.label && (band.label as any)[lang]) return (band.label as any)[lang];
  if (band.fallback) return band.fallback;
  return band.id;
}

/**
 * Build a risk-model API bound to an explicit descriptor (no global, no active
 * model). The descriptor schema (v1.0) is unchanged; pass a validated descriptor.
 */
export function createRiskModel(descriptor: RiskModelDescriptor = RISKFANT_DEFAULT_RISK_MODEL): RiskModelApi {
  const model = (descriptor && typeof descriptor === 'object') ? descriptor : RISKFANT_DEFAULT_RISK_MODEL;
  return {
    id: model.id,
    kind: model.kind as string,
    aggregationType: aggregationTypeOf(model),
    descriptor: model,
    computeScore: (values) => computeScoreOf(model, values),
    additiveScore: (values) => additiveScoreOf(values),
    bandForScore: (score) => bandForScoreOf(model, score),
    bandForLookupCell: (x, y) => bandForLookupCellOf(model, x, y),
    bandById: (id) => bandByIdOf(model, id),
    getScoreBounds: () => scoreBoundsOf(model),
    resolveBandLabel: (band, i18n, lang) => resolveBandLabelOf(band, i18n, lang),
  };
}
