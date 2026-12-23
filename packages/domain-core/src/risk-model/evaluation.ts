/**
 * @file risk-model/evaluation.ts
 *
 * Model-agnostic evaluation logic: maps the per-axis values of a panel
 * (inherent/residual) to score + risk band, for additive (sum), multiplicative
 * (product) and lookup models. All functions are pure and take the model as a
 * parameter; the convenience wrappers default to the active model.
 *
 * Storage strategy (offline parity, non-negotiable):
 *  - Models with the classic s/lto/vf axes (riskfant-default, additive demos) use
 *    the classic fields (entry.s / entry.brutto / entry.netto).
 *  - Models with other axes (e.g. iso-3x3 likelihood/impact) use a separate
 *    generic store `entry.modelValues` ({ shared:{}, inherent:{}, residual:{} }).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { getActiveRiskModel } from './index.js';
import {
  readInherent,
  readResidual,
  readS,
  withInherentField,
  withResidualField,
  withS,
  withModelAxisValue,
  withPanelOrigin,
  normalizeEntry,
} from '../threats/state-shape.js';

const CLASSIC_AXIS_KEYS = ['s', 'lto', 'vf'];

/** Axis by key. */
export function axisByKey(model: any, key: string): any {
  return (model?.axes || []).find((a: any) => a.key === key) || null;
}

/** Panel-specific axis keys (shared:false). */
export function panelAxisKeys(model: any): string[] {
  return (model?.axes || []).filter((a: any) => !a.shared).map((a: any) => a.key);
}

/** Shared axis keys (shared:true). */
export function sharedAxisKeys(model: any): string[] {
  return (model?.axes || []).filter((a: any) => a.shared).map((a: any) => a.key);
}

/** Does the model use the classic storage (s/lto/vf)? */
export function usesClassicStorage(model: any): boolean {
  const keys = (model?.axes || []).map((a: any) => a.key);
  return keys.length > 0 && keys.every((k: string) => CLASSIC_AXIS_KEYS.includes(k));
}

/** Default step values of the classic axes (s 0..3, lto/vf 0..4). */
const CLASSIC_AXIS_VALUES: Record<string, string> = Object.freeze({
  s: '0,1,2,3',
  lto: '0,1,2,3,4',
  vf: '0,1,2,3,4',
});

/**
 * May the hard-wired step-2 markup be used? Only when the model uses the classic
 * storage AND every axis carries exactly the default step values.
 */
export function usesClassicMarkup(model: any): boolean {
  if (!usesClassicStorage(model)) return false;
  return (model?.axes || []).every((axis: any) => {
    const values = (axis.levels || []).map((l: any) => Number(l.value)).join(',');
    return CLASSIC_AXIS_VALUES[axis.key] === values;
  });
}

/**
 * Force a raw value onto the allowed steps of an axis ("only per the scale"):
 * clamp into [min,max] and snap to the nearest allowed step.
 */
export function clampToAxis(axis: any, value: number | string): number {
  const vals = (axis?.levels || [])
    .map((l: any) => Number(l.value))
    .filter((n: number) => Number.isFinite(n));
  if (!vals.length) return 0;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  let n = Number(value);
  if (!Number.isFinite(n)) n = min;
  n = Math.max(min, Math.min(max, n));
  return vals.reduce(
    (best: number, v: number) => (Math.abs(v - n) < Math.abs(best - n) ? v : best),
    vals[0],
  );
}

function aggregationType(model: any): string {
  return (model?.aggregation && model.aggregation.type) || 'sum';
}

/** Aggregation operator as a display sign ('+' or '×'). */
export function getAggregationOperator(model: any): string {
  return aggregationType(model) === 'product' ? '×' : '+';
}

/**
 * Axes that enter the score. Axes with `scoring: false` (e.g. a pure
 * classification protection level in a L x I model) are shown/stored/exported
 * but NOT computed.
 */
export function scoringAxes(model: any): any[] {
  return (model?.axes || []).filter((a: any) => a && a.scoring !== false);
}

function scoreFromValues(model: any, valuesByKey: Record<string, any>): number {
  const values = scoringAxes(model).map((a: any) => Number(valuesByKey[a.key]) || 0);
  if (aggregationType(model) === 'product') {
    return values.reduce((p: number, v: number) => p * v, 1);
  }
  return values.reduce((s: number, v: number) => s + v, 0);
}

/**
 * Short label of an axis (e.g. "LTO", "W", "A"). `short` may be a string or a
 * localizable {de,en} object; fallback is the upper-cased key.
 */
export function axisShortLabel(axis: any, lang: 'de' | 'en' = 'de'): string {
  if (!axis) return '';
  if (typeof axis.short === 'string') return axis.short;
  if (axis.short && typeof axis.short === 'object') {
    return axis.short[lang] || axis.short.de || axis.short.en || String(axis.key).toUpperCase();
  }
  return String(axis.key).toUpperCase();
}

/**
 * Human-readable calculation formula of the model, e.g. "LTO + VF + S" (sum) or
 * "Likelihood × Impact" (product).
 */
export function scoreFormulaLabel(model: any, lang: 'de' | 'en' = 'de', opts: any = {}): string {
  const axes = scoringAxes(model);
  const op = aggregationType(model) === 'product' ? ' × ' : ' + ';
  const name = (axis: any) => {
    let base;
    if (opts.long && axis.label)
      base = axis.label[lang] || axis.label.de || axis.label.en || axis.key;
    else if (axis.short || opts.short) base = axisShortLabel(axis, lang);
    else if (axis.label) base = axis.label[lang] || axis.label.de || axis.label.en || axis.key;
    else base = String(axis.key).toUpperCase();
    if (opts.withRanges) {
      const values = (axis.levels || []).map((l: any) => Number(l.value));
      if (values.length) base += ` (${Math.min(...values)}-${Math.max(...values)})`;
    }
    return base;
  };
  return axes.map(name).join(op);
}

/**
 * Bands with their score ranges (threshold models sum/product only). Returns
 * [{band, min, max}] ascending; [] for lookup models.
 */
export function bandRanges(model: any): Array<{ band: any; min: number; max: number }> {
  const type = aggregationType(model);
  if (type !== 'sum' && type !== 'product') return [];
  const axes = scoringAxes(model);
  const ranges = axes.map((axis: any) => {
    const values = (axis.levels || []).map((l: any) => Number(l.value));
    return values.length
      ? { min: Math.min(...values), max: Math.max(...values) }
      : { min: 0, max: 0 };
  });
  let lower =
    type === 'product'
      ? ranges.reduce((p: number, r: any) => p * r.min, 1)
      : ranges.reduce((s: number, r: any) => s + r.min, 0);
  return (model.bands || []).map((band: any) => {
    const entry = { band, min: lower, max: typeof band.max === 'number' ? band.max : lower };
    lower = entry.max + 1;
    return entry;
  });
}

function bandForScore(model: any, score: number): any {
  const bands = model?.bands || [];
  for (const band of bands) {
    if (typeof band.max === 'number' && score <= band.max) return band;
  }
  return bands[bands.length - 1] || null;
}

function bandForLookup(model: any, valuesByKey: Record<string, any>): any {
  const agg = model.aggregation;
  const xAxis = axisByKey(model, agg.x);
  const yAxis = axisByKey(model, agg.y);
  if (!xAxis || !yAxis) return null;
  const xIdx = xAxis.levels.findIndex((l: any) => Number(l.value) === Number(valuesByKey[agg.x]));
  const yIdx = yAxis.levels.findIndex((l: any) => Number(l.value) === Number(valuesByKey[agg.y]));
  const row = Array.isArray(agg.table) ? agg.table[yIdx] : undefined;
  const id = Array.isArray(row) ? row[xIdx] : undefined;
  return (model.bands || []).find((b: any) => b.id === id) || null;
}

/** Derive score + band from a complete value set (all contributing axes, keyed by axis key). */
export function evaluateValues(
  model: any,
  valuesByKey: Record<string, any>,
): { score: number | null; band: any; cssClass: string; label: any } {
  if (aggregationType(model) === 'lookup') {
    const band = bandForLookup(model, valuesByKey);
    return { score: null, band, cssClass: band?.cssClass || '', label: band?.label };
  }
  const score = scoreFromValues(model, valuesByKey);
  const band = bandForScore(model, score);
  return { score, band, cssClass: band?.cssClass || '', label: band?.label };
}

// -- Entry <-> values (storage mapping) --------------------------------------

/** Read a panel's axis values (incl. shared) from a state entry, per the model's storage strategy. */
export function readPanelValues(
  entry: any,
  panel: 'inherent' | 'residual',
  model: any = getActiveRiskModel(),
): Record<string, number> {
  const out: Record<string, number> = {};
  if (usesClassicStorage(model)) {
    const block = panel === 'inherent' ? readInherent(entry) : readResidual(entry);
    for (const axis of model.axes) {
      out[axis.key] = Number((block as any)[axis.key]) || 0;
    }
    return out;
  }
  const store = (entry && entry.modelValues) || {};
  const shared = store.shared || {};
  const panelStore = store[panel] || {};
  for (const axis of model.axes) {
    const src = axis.shared ? shared : panelStore;
    const raw = src[axis.key];
    // An explicit `null` (unassessed) reads like a missing key.
    out[axis.key] =
      raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : clampToAxis(axis, NaN);
  }
  return out;
}

/** Fully evaluate a panel of an entry (values + score + band). */
export function evaluateEntryPanel(
  entry: any,
  panel: 'inherent' | 'residual',
  model: any = getActiveRiskModel(),
): { values: Record<string, number>; score: number | null; band: any; cssClass: string } {
  const values = readPanelValues(entry, panel, model);
  const result = evaluateValues(model, values);
  return { values, ...result };
}

/**
 * Write a single axis value (scale-clamped) into an entry and return a NEW
 * entry. Routes to the classic fields (s/lto/vf) or the generic store. `null`
 * clears the axis explicitly (never `delete`). A write to an own axis sets
 * the panel origin to `user`.
 */
export function withPanelAxisValue(
  entry: any,
  panel: 'inherent' | 'residual',
  axisKey: string,
  rawValue: number | string | null,
  model: any = getActiveRiskModel(),
): any {
  const axis = axisByKey(model, axisKey);
  if (!axis) return normalizeEntry(entry);
  const value = rawValue === null ? null : clampToAxis(axis, rawValue);

  if (usesClassicStorage(model)) {
    if (axis.shared || axisKey === 's') return withS(entry, value);
    return panel === 'inherent'
      ? withInherentField(entry, axisKey as 'lto' | 'vf', value)
      : withResidualField(entry, axisKey as 'lto' | 'vf', value);
  }

  // Generic store (e.g. iso-3x3).
  const bucket = axis.shared ? 'shared' : panel;
  return withModelAxisValue(entry, bucket, axisKey, value);
}

// -- assessment status (resolver) -----------------------------------------

export type PanelAssessmentStatus = 'unassessed' | 'partial' | 'assessed';
export type ThreatAssessmentStatus = 'undecided' | 'not_applicable' | 'open' | 'assessed';

export interface PanelAssessment {
  status: PanelAssessmentStatus;
  applicable: boolean;
  values: Record<string, number | null>;
  requiredAxes: string[];
  ownAxes: string[];
  setAxes: string[];
  missingAxes: string[];
  invalidAxes: string[];
  score: number | null;
  band: any;
  cssClass: string;
  origin: string | null;
}

/**
 * Axes that must be set for a panel to count as assessed: the scoring axes
 * plus, for lookup models, the lookup x/y axes. Under ISO 3x3 the protection
 * level S is `scoring:false` and therefore not required.
 */
export function requiredAxes(model: any): string[] {
  const keys = scoringAxes(model).map((a: any) => a.key);
  if (aggregationType(model) === 'lookup') {
    for (const key of [model?.aggregation?.x, model?.aggregation?.y]) {
      if (typeof key === 'string' && key && !keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function finiteOrNull(value: any): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Raw (number | null) axis values of a normalized entry's active storage. */
function storedPanelValues(
  n: any,
  panel: 'inherent' | 'residual',
  model: any,
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  if (usesClassicStorage(model)) {
    const src = panel === 'inherent' ? n.brutto : n.netto;
    for (const axis of model.axes) {
      out[axis.key] =
        axis.shared || axis.key === 's' ? finiteOrNull(n.s) : finiteOrNull(src?.[axis.key]);
    }
    return out;
  }
  const store = n.modelValues || {};
  for (const axis of model.axes) {
    const src = axis.shared ? store.shared : store[panel];
    out[axis.key] = finiteOrNull(src?.[axis.key]);
  }
  return out;
}

function isAxisLevel(axis: any, value: number | null): boolean {
  if (value === null) return false;
  return (axis?.levels || []).some((l: any) => Number(l.value) === value);
}

/**
 * The single status resolver for one panel. Normalizes the entry itself,
 * so raw restore data, baselines and foreign writes resolve exactly like
 * canonical state.
 *
 *  - unassessed: no own axis is set (a shared S does not count).
 *  - partial: not every required axis is set.
 *  - assessed: every required axis holds a valid level.
 */
export function resolvePanelAssessment(
  entry: any,
  panel: 'inherent' | 'residual',
  model: any = getActiveRiskModel(),
): PanelAssessment {
  const n = normalizeEntry(entry);
  const required = requiredAxes(model);
  const own = required.filter((key) => !axisByKey(model, key)?.shared);
  const values = storedPanelValues(n, panel, model);
  const setAxes: string[] = [];
  const invalidAxes: string[] = [];
  for (const axis of model?.axes || []) {
    const v = values[axis.key];
    if (v === null || v === undefined) continue;
    if (isAxisLevel(axis, v)) setAxes.push(axis.key);
    else invalidAxes.push(axis.key);
  }
  const missingAxes = required.filter((key) => values[key] === null || values[key] === undefined);
  const panelState = n.assessmentState[panel];
  const ownSet = own.some((key) => setAxes.includes(key));
  const allRequiredSet = required.every((key) => setAxes.includes(key));

  let status: PanelAssessmentStatus;
  if (!ownSet) status = 'unassessed';
  else if (!allRequiredSet) status = 'partial';
  else status = 'assessed';

  let score: number | null = null;
  let band: any = null;
  if (status === 'assessed') {
    const evaluated = evaluateValues(model, values);
    score = evaluated.score;
    band = evaluated.band;
  }

  return {
    status,
    applicable: n.relevant === true,
    values,
    requiredAxes: required,
    ownAxes: own,
    setAxes,
    missingAxes,
    invalidAxes,
    score,
    band,
    cssClass: band?.cssClass || '',
    origin: panelState.origin,
  };
}

/**
 * Threat-level status: undecided (no relevance decision), not_applicable
 * (relevant:false), open (applicable and a panel is not assessed) or assessed.
 * Both panel results are returned so consumers can apply their own completion
 * rule. `status === 'assessed'` is NOT the Step-2 completion criterion: Step 2
 * is complete when every threat is decided and every applicable threat has
 * `inherent.status === 'assessed'`; an open residual panel is reported but does
 * not block.
 */
export function resolveThreatAssessment(
  entry: any,
  model: any = getActiveRiskModel(),
): {
  status: ThreatAssessmentStatus;
  relevant: boolean | null;
  inherent: PanelAssessment;
  residual: PanelAssessment;
} {
  const n = normalizeEntry(entry);
  const inherent = resolvePanelAssessment(n, 'inherent', model);
  const residual = resolvePanelAssessment(n, 'residual', model);
  let status: ThreatAssessmentStatus;
  if (n.relevant === null) status = 'undecided';
  else if (n.relevant === false) status = 'not_applicable';
  else
    status = inherent.status === 'assessed' && residual.status === 'assessed' ? 'assessed' : 'open';
  return { status, relevant: n.relevant, inherent, residual };
}

/**
 * Copy the assessed inherent own-axis values of the active storage into the
 * residual panel (origin `inherent-copy`). Only when inherent is `assessed`.
 */
export function copyInherentToResidual(
  entry: any,
  model: any = getActiveRiskModel(),
): { ok: boolean; reason: string; entry: any } {
  const n = normalizeEntry(entry);
  const inherent = resolvePanelAssessment(n, 'inherent', model);
  if (inherent.status !== 'assessed')
    return { ok: false, reason: 'inherent-not-assessed', entry: n };
  let next = n;
  for (const key of panelAxisKeys(model)) {
    next = withPanelAxisValue(next, 'residual', key, inherent.values[key], model);
  }
  return { ok: true, reason: '', entry: withPanelOrigin(next, 'residual', 'inherent-copy') };
}

/**
 * Clear one panel: every own axis of the active storage is written as explicit
 * `null` and the origin is reset.
 */
export function clearPanel(
  entry: any,
  panel: 'inherent' | 'residual',
  model: any = getActiveRiskModel(),
): any {
  let next = normalizeEntry(entry);
  for (const key of panelAxisKeys(model)) {
    next = withPanelAxisValue(next, panel, key, null, model);
  }
  return withPanelOrigin(next, panel, null);
}
