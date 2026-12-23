/**
 * @file services/threat-assessment-status.js
 * @module services/threat-assessment-status
 *
 * Shared read layer of the evaluations on top of the assessment status.
 * Summary, comparison, cockpit, portfolio readers and measure plausibility
 * read threat results only through the resolver
 * (`resolvePanelAssessment` / `resolveThreatAssessment`). Only a panel with
 * status `assessed` yields score and band; `unassessed` and `partial` enter
 * no score, band, average, worst case or heatmap, they are counted instead.
 *
 * The module is DOM-free and has no store access; the caller passes the risk
 * model (snapshot readers use the model pinned to the project). A static check
 * enforces that evaluation readers outside the allowlist import no numeric
 * readers (readInherent, evaluateEntryPanel, …).
 */

import {
  resolvePanelAssessment,
  resolveThreatAssessment,
  bandRanges,
} from '../data/risk-model/evaluation.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';

/** Panel status of the resolver. */
export const PANEL_STATUSES = Object.freeze([
  'unassessed',
  'partial',
  'assessed',
]);

/**
 * Status of a panel for a (raw or canonical) entry. The resolver normalizes
 * itself, so raw snapshot entries are read the same way as the store.
 * @param {object} entry
 * @param {'inherent'|'residual'} panel
 * @param {object} model risk model descriptor
 */
export function resolvePanel(entry, panel, model) {
  return resolvePanelAssessment(entry, panel, model);
}

/**
 * Threat status including both panels.
 * @param {object} entry
 * @param {object} model
 */
export function resolveThreat(entry, model) {
  return resolveThreatAssessment(entry, model);
}

/** Score of a panel, only when it is `assessed`; otherwise `null`. */
export function assessedScore(panelResult) {
  return panelResult && panelResult.status === 'assessed' && Number.isFinite(panelResult.score)
    ? panelResult.score
    : null;
}

/**
 * Band of an already stored, assessed score (e.g. comparison rows that carry only the score).
 * `null`/invalid stays `null` and is never read as 0. Mapping via the band ranges of the active
 * risk model (threshold models); models without ranges yield `null`.
 * @param {number|null} score
 * @returns {object|null} band descriptor or null
 */
export function bandForAssessedScore(score) {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) return null;
  const value = Number(score);
  const range = bandRanges(getActiveRiskModel()).find((r) => value >= r.min && value <= r.max);
  return range ? range.band : null;
}

/** Band id of a panel, only when it is `assessed`; otherwise `null`. */
export function assessedBandId(panelResult) {
  if (!panelResult || panelResult.status !== 'assessed') return null;
  const id = panelResult.band?.id;
  return typeof id === 'string' && id ? id : null;
}

/**
 * Does a resolved threat block the completion of step 2?
 * Only an applicable threat whose inherent panel is not `assessed` (open or
 * partial). An open residual
 * panel is reported but never blocks.
 * Shared rule for `completionOpen` and the check box in step 2.
 * @param {object} resolvedThreat result of `resolveThreat`
 */
export function blocksStep2Completion(resolvedThreat) {
  return Boolean(
    resolvedThreat &&
    resolvedThreat.relevant === true &&
    resolvedThreat.inherent?.status !== 'assessed',
  );
}

/**
 * Counts the assessment status of a set of applicable threats.
 * Entries that are not applicable (`relevant !== true`) do not count.
 *
 * - `inherentOpen` / `residualOpen`: applicable, panel `unassessed` or
 *   `partial`.
 * - `completionOpen`: applicable and inherent panel not `assessed`. Exactly
 *   this blocks the completion of step 2; an open residual panel is reported
 *   but does not block.
 *
 * @param {Iterable<object>} entries
 * @param {object} model
 */
export function summarizeThreatAssessments(entries, model) {
  const counts = {
    applicable: 0,
    inherentAssessed: 0,
    inherentOpen: 0,
    residualAssessed: 0,
    residualOpen: 0,
    completionOpen: 0,
  };
  for (const entry of entries || []) {
    if (!entry || typeof entry !== 'object') continue;
    const resolved = resolveThreatAssessment(entry, model);
    if (resolved.relevant !== true) continue;
    counts.applicable += 1;
    addPanel(counts, 'inherent', resolved.inherent.status);
    addPanel(counts, 'residual', resolved.residual.status);
    if (blocksStep2Completion(resolved)) counts.completionOpen += 1;
  }
  return counts;
}

function addPanel(counts, panel, status) {
  if (status === 'assessed') counts[`${panel}Assessed`] += 1;
  else counts[`${panel}Open`] += 1;
}

/**
 * Resolver view of one panel for matrices and reports: axis values, score and
 * band only when the panel is `assessed`, otherwise `null` (never a
 * substitute 0). Shared by the summary heatmap, the SVG/PNG matrix, the DOCX
 * matrix and the PDF matrices so all surfaces draw the same population.
 * @param {object} panelResult resolvePanel result
 * @returns {object|null}
 */
export function assessedPanelView(panelResult) {
  if (!panelResult || panelResult.status !== 'assessed') return null;
  return {
    ...panelResult.values,
    values: { ...panelResult.values },
    score: Number.isFinite(panelResult.score) ? panelResult.score : null,
    band: panelResult.band || null,
  };
}

/**
 * Matrix item for one applicable threat entry (same shape the summary
 * builds): panel status and the assessed view per panel.
 * @param {object} entry
 * @param {object} model
 * @param {object} [extra] additional fields (id, threat, …)
 */
export function buildMatrixItem(entry, model, extra = {}) {
  const resolved = resolveThreatAssessment(entry, model);
  const inherent = assessedPanelView(resolved.inherent);
  const residual = assessedPanelView(resolved.residual);
  return {
    ...extra,
    entry,
    status: resolved.status,
    inherentStatus: resolved.inherent.status,
    residualStatus: resolved.residual.status,
    inherentAssessment: resolved.inherent,
    residualAssessment: resolved.residual,
    inherent,
    residual,
    inherentScore: inherent ? inherent.score : null,
    residualScore: residual ? residual.score : null,
    inherentBand: inherent ? inherent.band : null,
    residualBand: residual ? residual.band : null,
  };
}

/**
 * Number of applicable matrix items whose panel is not `assessed` and is
 * therefore not drawn in that matrix (heatmap statement shared by UI, SVG,
 * DOCX and PDF).
 * @param {Array<{inherentStatus?: string, residualStatus?: string}>} items
 * @param {'inherent'|'residual'} kind
 */
export function matrixExcludedCount(items, kind) {
  const list = Array.isArray(items) ? items : [];
  const key = kind === 'inherent' ? 'inherentStatus' : 'residualStatus';
  return list.filter((item) => item && item[key] !== 'assessed').length;
}

const MATRIX_EXCLUDED_FALLBACKS = Object.freeze({
  inherent: Object.freeze({
    one: '1 applicable threat without an assessed inherent risk is not shown.',
    many: '{count} applicable threats without an assessed inherent risk are not shown.',
  }),
  residual: Object.freeze({
    one: '1 applicable threat without an assessed residual risk is not shown.',
    many: '{count} applicable threats without an assessed residual risk are not shown.',
  }),
});

/**
 * Legend sentence for the applicable threats a matrix does not show; empty
 * when every applicable threat is drawn. Same keys for every surface.
 * @param {'inherent'|'residual'} kind
 * @param {number} count
 * @param {(key: string, params?: object) => string} [t]
 */
export function matrixExcludedNoteText(kind, count, t) {
  const n = Number.isInteger(count) && count > 0 ? count : 0;
  if (!n) return '';
  const safeKind = kind === 'inherent' ? 'inherent' : 'residual';
  const base =
    safeKind === 'inherent' ? 'summary.matrixExcludedInherent' : 'summary.matrixExcludedResidual';
  const key = n === 1 ? `${base}One` : base;
  const fallback = MATRIX_EXCLUDED_FALLBACKS[safeKind][n === 1 ? 'one' : 'many'].replace(
    '{count}',
    String(n),
  );
  if (typeof t !== 'function') return fallback;
  const translated = t(key, { count: n });
  return translated && translated !== key ? translated : fallback;
}

/**
 * Export view of one panel: machine status, set axis values (number or
 * null), and score/band only for `assessed`. `showStatus` is false for a
 * threat that is not applicable and whose panel holds no value, so exports do
 * not print "not assessed" for threats that need no assessment.
 * @param {object} panelResult resolvePanel result
 * @param {boolean|null} relevant
 */
export function panelExportView(panelResult, relevant) {
  const status = panelResult?.status || 'unassessed';
  const values = { ...(panelResult?.values || {}) };
  const hasValue = Object.values(values).some((v) => typeof v === 'number' && Number.isFinite(v));
  return {
    status,
    assessed: status === 'assessed',
    showStatus: relevant === true || status !== 'unassessed' || hasValue,
    values,
    score: assessedScore(panelResult),
    band: status === 'assessed' ? panelResult.band || null : null,
    bandId: assessedBandId(panelResult),
  };
}

const STATUS_LABEL_FALLBACKS = Object.freeze({
  assessed: 'Assessed',
  unassessed: 'Not assessed',
  partial: 'Partially assessed',
});

/**
 * Neutral label of a panel status for export columns ("Assessed",
 * "Not assessed", …), including `assessed`.
 * @param {string} status
 * @param {(key: string) => string} [t]
 */
export function panelStatusLabel(status, t) {
  const safeStatus = STATUS_LABEL_FALLBACKS[status] ? status : 'unassessed';
  const key = `threatAssessmentStatus.label.${safeStatus}`;
  const fallback = STATUS_LABEL_FALLBACKS[safeStatus];
  if (typeof t !== 'function') return fallback;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

const STATUS_CHIP_FALLBACKS = Object.freeze({
  unassessed: 'Not assessed',
  partial: 'Incomplete',
});

/**
 * Short status label for the fixed-width risk pills in the threat lists
 * ("I: Not assessed"). The pills only have room for about 16 characters; the
 * full wording (panelStatusText) belongs into the pill's title/aria-label.
 * Returns '' for `assessed`, where the caller shows score and band.
 * @param {string} status
 * @param {(key: string) => string} [t]
 */
export function panelStatusChipLabel(status, t) {
  if (status === 'assessed') return '';
  const safeStatus = STATUS_CHIP_FALLBACKS[status] ? status : 'unassessed';
  const key = `threatAssessmentStatus.chip.${safeStatus}`;
  const fallback = STATUS_CHIP_FALLBACKS[safeStatus];
  if (typeof t !== 'function') return fallback;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

const STATUS_FALLBACKS = Object.freeze({
  inherent: Object.freeze({
    unassessed: 'Inherent risk not assessed',
    partial: 'Inherent risk partially assessed',
  }),
  residual: Object.freeze({
    unassessed: 'Residual risk not assessed',
    partial: 'Residual risk partially assessed',
  }),
});

/**
 * Display text for a panel that is not assessed ("residual risk not assessed"
 * etc.). For `assessed` the function returns an empty string; the caller then
 * shows score and band.
 * @param {'inherent'|'residual'} panel
 * @param {string} status
 * @param {(key: string) => string} [t]
 */
export function panelStatusText(panel, status, t) {
  if (status === 'assessed') return '';
  const safePanel = panel === 'inherent' ? 'inherent' : 'residual';
  const safeStatus = STATUS_FALLBACKS[safePanel][status] ? status : 'unassessed';
  const key = `threatAssessmentStatus.${safePanel}.${safeStatus}`;
  const fallback = STATUS_FALLBACKS[safePanel][safeStatus];
  if (typeof t !== 'function') return fallback;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

const OPEN_PART_FALLBACKS = Object.freeze({
  inherent: Object.freeze({
    one: '1 relevant threat without an assessed inherent risk',
    many: '{count} relevant threats without an assessed inherent risk',
    short: 'inherent risk {count}',
  }),
  residual: Object.freeze({
    one: '1 relevant threat without an assessed residual risk',
    many: '{count} relevant threats without an assessed residual risk',
    short: 'residual risk {count}',
  }),
});

/**
 * Parts of the "assessment open" sentence in the reports: only terms above 0,
 * singular and plural (same pattern as the summary notice), joined with ", ".
 * Empty when nothing is open. `short` yields the chip form ("inherent risk 2").
 * @param {number} inherentCount applicable threats without assessed inherent panel
 * @param {number} residualCount applicable threats without assessed residual panel
 * @param {(key: string, params?: object) => string} [t]
 * @param {{short?: boolean}} [options]
 */
export function assessmentOpenPartsText(inherentCount, residualCount, t, options = {}) {
  const part = (panel, raw) => {
    const count = Number.isInteger(raw) && raw > 0 ? raw : 0;
    if (!count) return '';
    const variant = options.short ? 'short' : count === 1 ? 'one' : 'many';
    const suffix = variant === 'short' ? 'Short' : variant === 'one' ? 'One' : '';
    const key = `pdf.assessmentOpen.${panel}${suffix}`;
    const fallback = OPEN_PART_FALLBACKS[panel][variant].replace('{count}', String(count));
    if (typeof t !== 'function') return fallback;
    const translated = t(key, { count });
    return translated && translated !== key ? translated : fallback;
  };
  return [part('inherent', inherentCount), part('residual', residualCount)]
    .filter(Boolean)
    .join(', ');
}
