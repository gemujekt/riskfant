/**
 * @file src/measures/netto-plausibility-notice.js
 * @module measures/netto-plausibility-notice
 *
 * Composition-root adapter for the inherent/residual plausibility notes:
 * resolves scores and set flags per threat through the same facade as
 * src/export/threat-risk-matrix.js (no separate re-implementation of the
 * addition or the model) and delegates the actual comparison to the pure,
 * DOM- and state-free detector in netto-plausibility.js.
 *
 * Assessment status: scores and set flags come only from the status resolver
 * (services/threat-assessment-status.js); only `assessed` yields a score.
 *
 * SHARED adapter for the register AND the PDF report: both paths call
 * resolveNettoPlausibilityFindings() and therefore see the same population
 * (all relevant, assessed threats from the threats state, also those without
 * a linked measure) and the same null-preserving score semantics (unassessed
 * -> no finding, never 0-coerced substitute values).
 *
 * DELIBERATELY a module of its own instead of inline in measures-register.js:
 * that file imports '../styles/measures-register.css' at its top (resolvable
 * only through the gated Vite bundle path, see its header comment) and so
 * cannot be imported under plain Node without a CSS/SVG redirect loader. This
 * small file has NO CSS import and stays directly node-testable (without
 * --experimental-loader), which a render smoke test relies on.
 */

import { getState } from '../core/state.js';
import { t } from '../core/i18n.js';
import { readThreatEntry, readRelevant, readPlannedItems } from '../data/threats/index.js';
import { getActiveRiskModel, getRiskBands } from '../data/risk-model/index.js';
import {
  resolveThreat,
  assessedScore,
  assessedBandId,
} from '../services/threat-assessment-status.js';
import { detectNettoPlausibilityFindings } from './netto-plausibility.js';

function tf(key, fallback, params) {
  const value = t(key, params);
  return value && value !== key ? value : fallback;
}

// DOM-free HTML escaping (mirrors measures-register.js's local esc()).
function esc(value) {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Resolves inherent and residual score plus status for ONE raw threat-state
 * entry through the status resolver. A panel counts as set for the detector
 * exactly when the resolver reports it as `assessed`; only then is there a
 * score or a band. `unassessed` and `partial` yield `null` and therefore never
 * a finding; a 0 is a valid, deliberately chosen value and is not confused with "empty".
 * In addition: the band ranks (model order, for band-only models without a
 * score) and the items from step 2 as measure evidence.
 * @param {object} entry
 * @param {object} [model] active risk model (default: getActiveRiskModel())
 * @returns {{ inherentScore: number|null, residualScore: number|null, inherentBandRank: number|null, residualBandRank: number|null, plannedItems: object[], inherentSet: boolean, residualSet: boolean, inherentStatus: string|null, residualStatus: string|null, relevant: boolean|null }}
 */
function documentedPlannedItems(entry) {
  const items = readPlannedItems(entry);
  // Free-text shape: a measure text without status (`massnahmen`) is a
  // documented, planned measure, as in the PDF report (plannedTexts).
  const freeText = typeof entry?.massnahmen === 'string' ? entry.massnahmen.trim() : '';
  return freeText ? [...items, { source: 'custom', text: freeText }] : items;
}

function resolveThreatScorePair(entry, model = getActiveRiskModel()) {
  if (!entry) {
    return {
      inherentScore: null,
      residualScore: null,
      inherentBandRank: null,
      residualBandRank: null,
      plannedItems: [],
      inherentSet: false,
      residualSet: false,
      inherentStatus: null,
      residualStatus: null,
      relevant: null,
    };
  }
  const resolved = resolveThreat(entry, model);
  const bands = Array.isArray(model?.bands) ? model.bands : getRiskBands();
  const order = (Array.isArray(bands) ? bands : []).map((band) => band?.id);
  const rank = (panel) => {
    const id = assessedBandId(panel);
    const index = id ? order.indexOf(id) : -1;
    return index >= 0 ? index : null;
  };
  return {
    inherentScore: assessedScore(resolved.inherent),
    residualScore: assessedScore(resolved.residual),
    inherentBandRank: rank(resolved.inherent),
    residualBandRank: rank(resolved.residual),
    plannedItems: documentedPlannedItems(entry),
    inherentSet: resolved.inherent.status === 'assessed',
    residualSet: resolved.residual.status === 'assessed',
    inherentStatus: resolved.inherent.status,
    residualStatus: resolved.residual.status,
    relevant: resolved.relevant,
  };
}

/**
 * Detector entry for ONE threat: the same resolution the register/PDF adapter
 * uses for its population, for callers with their own population (PDF report
 * per record, step 3 per visible threat, step 2 per panel). Reads scores only
 * through the status resolver.
 * @param {number|string} threatId canonical number
 * @param {object} entry raw threat-state entry
 * @param {object} [model]
 * @returns {object} entry for detectNettoPlausibilityFindings()/assessReductionEvidence()
 */
export function buildPlausibilityThreatEntry(threatId, entry, model = getActiveRiskModel()) {
  return { threatId: Number(threatId), ...resolveThreatScorePair(entry, model) };
}

/**
 * Population: ALL relevant threats of the current threats state, whether or
 * not a measure links to them, with null-preserving scores and set flags.
 * State keys are threat numbers (normalizeThreatsSlice); meta and
 * counter keys are skipped.
 * @returns {Array<object>} threatEntries for detectNettoPlausibilityFindings()
 */
function collectRelevantThreatEntries() {
  const threatsState = getState('threats') || {};
  const entries = [];
  for (const key of Object.keys(threatsState)) {
    const threatId = Number(key);
    if (!Number.isInteger(threatId) || threatId <= 0) continue;
    const entry = readThreatEntry(threatsState, threatId);
    if (!entry || readRelevant(entry) !== true) continue;
    entries.push(buildPlausibilityThreatEntry(threatId, entry));
  }
  return entries;
}

let registerMeasureReader = null;

/**
 * Registers the reader for register measures. Step 2 must not import
 * measure-store.js statically (import cycle via the analysis state adapter,
 * see step2-renderer.js); step 3 registers the store reader here.
 * @param {(() => object[])|null} reader
 */
export function registerPlausibilityMeasureReader(reader) {
  registerMeasureReader = typeof reader === 'function' ? reader : null;
}

/**
 * Register measures through the registered reader; `null` while none is
 * registered (unknown, not "no measures").
 * @returns {object[]|null}
 */
export function readPlausibilityRegisterMeasures() {
  if (!registerMeasureReader) return null;
  try {
    const items = registerMeasureReader();
    return Array.isArray(items) ? items : null;
  } catch {
    return null;
  }
}

/**
 * Shared entry point for the register AND the PDF report: same population,
 * same null semantics, same detector.
 * @param {object[]} measures normalized measures (already scoped to the
 *   assessment, see scopeMeasuresToCurrentAssessment)
 * @param {object[]|null} [threatEntries] optional population already resolved
 *   via buildPlausibilityThreatEntry() (e.g. the visible population of
 *   step 3); without it, all relevant threats.
 * @returns {Array<object>} findings of detectNettoPlausibilityFindings()
 */
export function resolveNettoPlausibilityFindings(measures, threatEntries = null) {
  return detectNettoPlausibilityFindings(
    Array.isArray(threatEntries) ? threatEntries : collectRelevantThreatEntries(),
    measures,
  );
}

/**
 * Assessment scoping: only measures of the currently loaded assessment count
 * for plausibility. A measure without assessmentId stays; a measure whose
 * assessmentId does NOT match the currently loaded assessment is dropped, so
 * measures of another assessment never "explain" the loaded threats state or
 * trigger findings.
 * @param {object[]} measures
 * @param {string|null} currentAssessmentId currently bound assessment, or null
 * @returns {object[]}
 */
export function scopeMeasuresToCurrentAssessment(measures, currentAssessmentId = null) {
  return (Array.isArray(measures) ? measures : []).filter(
    (measure) => !measure?.assessmentId || measure.assessmentId === currentAssessmentId,
  );
}

/**
 * Unobtrusive notice section (follows the .measures-guard-form pattern of
 * measures-register.js's renderGovernanceNotice()); empty string when there
 * are no findings (the caller then renders nothing).
 * @param {object[]} measures
 * @param {string|null} [currentAssessmentId] currently loaded assessment;
 *   measures of other assessments are filtered out before detection.
 * @returns {string}
 */
export function renderNettoPlausibilityNotice(measures, currentAssessmentId = null) {
  const scoped = scopeMeasuresToCurrentAssessment(measures, currentAssessmentId);
  const findings = resolveNettoPlausibilityFindings(scoped);
  if (!findings.length) return '';
  const lines = findings.map((finding) => {
    const params = { threatId: finding.threatId };
    const text =
      finding.type === 'measure_verified_without_netto_effect'
        ? tf(
            'measures.plausibility.measureVerifiedWithoutNettoEffect',
            `Threat #${finding.threatId}: at least one linked measure is verified, yet the residual risk still equals the inherent risk.`,
            params,
          )
        : finding.type === 'netto_reduced_only_planned'
          ? tf(
              'measures.plausibility.nettoReducedOnlyPlanned',
              `Threat #${finding.threatId}: the residual risk is below the inherent risk, but the documented measures are not implemented yet or not effective.`,
              params,
            )
        : tf(
            'measures.plausibility.nettoReducedWithoutMeasure',
            `Threat #${finding.threatId}: the residual risk is below the inherent risk, but no measure is documented.`,
            params,
          );
    return `<div class="measures-plausibility-item">${esc(text)}</div>`;
  });
  return `
    <div class="measures-guard-form measures-plausibility-notice">
      <strong>${esc(tf('measures.plausibility.heading', 'Plausibility notes on inherent and residual risk'))}</strong>
      ${lines.join('')}
    </div>`;
}
