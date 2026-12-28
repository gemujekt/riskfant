/**
 * @file src/measures/netto-plausibility.js
 * @module measures/netto-plausibility
 *
 * Pure, node-testable inherent/residual plausibility detector.
 * Returns DISPLAY-ONLY findings: compares the already determined inherent and
 * residual scores per threat with the measures linked to it and reports three
 * anomalies, but NEVER changes a score, an assessment or a measure status.
 *
 * Population rule: the caller passes ALL relevant, assessed threats of the
 * current assessment, including those with NO linked measure at all. Finding
 * a (netto_reduced_without_measure) covers exactly that case: residual is
 * below inherent without any documented measure (including zero measures)
 * supporting the reduction. The residual risk is the remaining risk with the
 * measures actually implemented, so a reduction that rests on planned or
 * started measures only is a finding of its own (netto_reduced_only_planned).
 * The measure basis comes from classifyMeasureBasis; the register, the PDF reports, DOCX and steps 2/3
 * read the same rule and the same population through the adapter
 * (netto-plausibility-notice.js).
 *
 * Follows the design of open-items.js: no DOM, threat-state or risk-model
 * access HERE; the catalogue is read only to recognise the same measure in both
 * places (measure-display-title.js). The shared adapter (netto-plausibility-notice.js, for the
 * register AND the PDF report) resolves scores, set flags and the panel status
 * through the status resolver (services/threat-assessment-status.js) and
 * passes only finished values per threat. This keeps the module testable
 * without any catalogue, state or model dependency.
 */

import { catalogMitigationOf, measureDisplayTitle } from './measure-display-title.js';

/**
 * Measure statuses by basis: a documented measure is implemented or still
 * planned (planned, in progress); never a rejected, deferred or risk-accepted one. `open` is the creation
 * status of a documented (not yet scheduled) measure and counts as "planned";
 * an item kept as `open` in step 2 also becomes `open` on adoption
 * (PLANNED_ITEM_STATUS_TO_MEASURE_STATUS).
 */
const REGISTER_STATUSES_IMPLEMENTED = Object.freeze(['implemented', 'verified']);
const REGISTER_STATUSES_PLANNED = Object.freeze(['open', 'planned', 'in_progress']);

/**
 * Statuses of planned items from step 2 (PlannedMitigationItem.status). An
 * item without status is a documented, planned item (older stored shape).
 * `blocked` corresponds to `deferred` in the register and supports nothing.
 */
const PLANNED_ITEM_STATUSES_IMPLEMENTED = Object.freeze(['done']);
const PLANNED_ITEM_STATUSES_PLANNED = Object.freeze(['', 'open', 'in_progress']);

/** Measure basis of a threat: implemented, planned, or no support. */
export const MEASURE_BASIS = Object.freeze({
  IMPLEMENTED: 'implemented',
  PLANNED: 'planned',
  NONE: 'none',
});

function plannedItemStatus(item) {
  if (item == null) return null;
  if (typeof item === 'string') return item.trim() ? '' : null;
  if (typeof item !== 'object') return null;
  const text = String(item.text ?? '').trim();
  if (!text) return null;
  return typeof item.status === 'string' ? item.status.trim().toLowerCase() : '';
}

/**
 * What ONE register measure supports. A measure whose last check found no
 * effect carries no reduction, whatever its status; it counts as a measure
 * that still has to work. `verification` mirrors the last check.
 * @returns {'implemented'|'planned'|'none'}
 */
export function registerMeasureBasis(measure) {
  const status = measure?.status;
  if (REGISTER_STATUSES_PLANNED.includes(status)) return MEASURE_BASIS.PLANNED;
  if (!REGISTER_STATUSES_IMPLEMENTED.includes(status)) return MEASURE_BASIS.NONE;
  return measure.verification?.result === 'ineffective'
    ? MEASURE_BASIS.PLANNED
    : MEASURE_BASIS.IMPLEMENTED;
}

const normalized = (text) =>
  String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

/**
 * Whether a register measure is the one an item of step 2 was taken over into:
 * the same catalogue or profile control, or the same title in either language.
 */
export function isTakenOverAs(item, measure) {
  const id = String(item?.controlId || '').trim();
  if (id && id === (measure?.origin?.catalogMitigationId || catalogMitigationOf(measure)?.id))
    return true;
  const text = normalized(item?.text ?? item);
  return (
    text !== '' &&
    [measure?.title, measureDisplayTitle(measure, 'de'), measureDisplayTitle(measure, 'en')].some(
      (title) => normalized(title) === text,
    )
  );
}

/**
 * Pure classification of the measure basis of ONE threat from the items in
 * step 2 (readPlannedItems()) and the register measures linked to it. An item
 * that was taken over into the register counts with the status there; its own
 * status is from before and is not kept up to date. Shared
 * rule for the register, the PDF reports, DOCX, step 2 and step 3; no
 * evaluation may keep its own copy.
 * @param {Array<object|string>} plannedItems items from step 2
 * @param {object[]} linkedMeasures register measures already filtered to the threat
 * @returns {'implemented'|'planned'|'none'}
 */
export function classifyMeasureBasis(plannedItems, linkedMeasures) {
  const linked = Array.isArray(linkedMeasures) ? linkedMeasures : [];
  const found = new Set(linked.map(registerMeasureBasis));
  for (const item of Array.isArray(plannedItems) ? plannedItems : []) {
    const status = plannedItemStatus(item);
    if (status == null || linked.some((measure) => isTakenOverAs(item, measure))) continue;
    if (PLANNED_ITEM_STATUSES_IMPLEMENTED.includes(status)) found.add(MEASURE_BASIS.IMPLEMENTED);
    if (PLANNED_ITEM_STATUSES_PLANNED.includes(status)) found.add(MEASURE_BASIS.PLANNED);
  }
  return (
    [MEASURE_BASIS.IMPLEMENTED, MEASURE_BASIS.PLANNED].find((basis) => found.has(basis)) ||
    MEASURE_BASIS.NONE
  );
}

/**
 * Is the residual risk reduced against the inherent risk? Both panels must be
 * assessed (status `assessed`; missing statuses count as assessed). The score
 * takes precedence; when the model yields no score (band-only model), the rank
 * of the bands in model order decides.
 * @param {{ inherentScore?: number|null, residualScore?: number|null, inherentBandRank?: number|null, residualBandRank?: number|null, inherentStatus?: string|null, residualStatus?: string|null, residualSet?: boolean }} entry
 * @returns {boolean}
 */
export function isResidualReduced(entry) {
  if (!entry) return false;
  if (entry.inherentStatus != null && entry.inherentStatus !== 'assessed') return false;
  if (entry.residualStatus != null && entry.residualStatus !== 'assessed') return false;
  if (entry.residualSet === false) return false;
  const inherentScore = Number.isFinite(entry.inherentScore) ? entry.inherentScore : null;
  const residualScore = Number.isFinite(entry.residualScore) ? entry.residualScore : null;
  if (inherentScore != null && residualScore != null) return residualScore < inherentScore;
  if (inherentScore != null || residualScore != null) return false;
  const inherentRank = Number.isInteger(entry.inherentBandRank) ? entry.inherentBandRank : null;
  const residualRank = Number.isInteger(entry.residualBandRank) ? entry.residualBandRank : null;
  if (inherentRank == null || residualRank == null || inherentRank < 0 || residualRank < 0) {
    return false;
  }
  return residualRank < inherentRank;
}

/**
 * Shared figure per threat: reduced? which measure basis? The reduction counts
 * as unsupported when it exists and no documented measure (planned, in
 * progress, implemented) carries it.
 * @param {object} entry entry as for detectNettoPlausibilityFindings()
 * @param {object[]} measures normalized register measures (unfiltered)
 * @returns {{ reduced: boolean, basis: 'implemented'|'planned'|'none', unsupported: boolean, plannedOnly: boolean, linked: object[] }}
 */
export function assessReductionEvidence(entry, measures) {
  const linked = linkedMeasuresForThreat(measures, entry?.threatId);
  const basis = classifyMeasureBasis(entry?.plannedItems, linked);
  const reduced = isResidualReduced(entry);
  return {
    reduced,
    basis,
    unsupported: reduced && basis === MEASURE_BASIS.NONE,
    plannedOnly: reduced && basis === MEASURE_BASIS.PLANNED,
    linked,
  };
}

/**
 * threatId comparison, numerically normalized: links from a snapshot or import
 * fallback may carry string-typed threatIds; non-numeric values (e.g. broken
 * custom IDs) never match.
 */
function isLinkedToThreat(measure, threatId) {
  const id = Number(threatId);
  if (!Number.isFinite(id)) return false;
  return (
    Array.isArray(measure?.links) &&
    measure.links.some((link) => link?.type === 'threat' && Number(link.threatId) === id)
  );
}

export function linkedMeasuresForThreat(measures, threatId) {
  return (Array.isArray(measures) ? measures : []).filter((measure) =>
    isLinkedToThreat(measure, threatId),
  );
}

/**
 * @param {Array<{ threatId: number|string, inherentScore?: number|null, residualScore?: number|null, inherentBandRank?: number|null, residualBandRank?: number|null, plannedItems?: Array<object|string>, inherentSet?: boolean, residualSet?: boolean, inherentStatus?: string|null, residualStatus?: string|null }>} threatEntries
 *   Relevant threats already resolved by the caller with scores and set flags
 *   (population: see module header). Contract:
 *   - Scores are passed null-preserving. When BOTH scores are missing
 *     (band-only model), the optional band ranks
 *     (`inherentBandRank`/`residualBandRank`, ascending model order) decide
 *     about a reduction; when those are missing too, the threat is skipped.
 *     An unassessed threat NEVER produces a finding. 0-coerced substitute
 *     values for unassessed panels are a caller error.
 *   - `plannedItems` (optional) are the threat's items from step 2
 *     (readPlannedItems()); they count as measure support like linked register
 *     measures (classifyMeasureBasis). Without the field the detector
 *     considers register measures only.
 *   - `residualSet`/`inherentSet` say whether the respective panel is
 *     assessed (resolver status `assessed`, see netto-plausibility-notice.js).
 *     `inherentStatus`/`residualStatus` (optional) carry the resolver status;
 *     any status other than `assessed` never produces a finding. Finding a
 *     requires an actively set residual assessment (`residualSet`); a threat
 *     with inherent set and residual untouched is "not yet fully assessed" and
 *     NOT a plausibility finding. Finding b requires BOTH panels actively set.
 *     Missing flags count as set (`!== false`), so score-only callers keep
 *     working.
 * @param {object[]} measures normalized measures (measure-model.js shape)
 * @returns {Array<{ threatId: number, type: 'netto_reduced_without_measure'|'netto_reduced_only_planned'|'measure_verified_without_netto_effect', details: object }>}
 */
export function detectNettoPlausibilityFindings(threatEntries, measures) {
  const findings = [];

  (Array.isArray(threatEntries) ? threatEntries : []).forEach((entry) => {
    if (!entry || entry.threatId == null) return;
    const threatId = Number(entry.threatId);
    if (!Number.isFinite(threatId)) return;
    // A panel with a resolver status other than `assessed` (open or
    // partial) never yields a finding, even if a
    // caller passes a score.
    if (entry.inherentStatus != null && entry.inherentStatus !== 'assessed') return;
    if (entry.residualStatus != null && entry.residualStatus !== 'assessed') return;
    const inherentScore = Number.isFinite(entry.inherentScore) ? entry.inherentScore : null;
    const residualScore = Number.isFinite(entry.residualScore) ? entry.residualScore : null;
    const inherentSet = entry.inherentSet !== false;
    const residualSet = entry.residualSet !== false;

    const evidence = assessReductionEvidence({ ...entry, threatId }, measures);

    // (a) Residual risk is below the inherent risk (actively set), but no
    // documented measure (step 2 or register; planned, in progress or
    // implemented) supports the reduction. Applies ALSO with zero linked
    // measures and with band-only models.
    if (evidence.unsupported) {
      findings.push({
        threatId,
        type: 'netto_reduced_without_measure',
        details: {
          inherentScore,
          residualScore,
          linkedCount: evidence.linked.length,
          basis: evidence.basis,
        },
      });
    }

    if (evidence.plannedOnly) {
      findings.push({
        threatId,
        type: 'netto_reduced_only_planned',
        details: { inherentScore, residualScore, linkedCount: evidence.linked.length },
      });
    }

    // (b) At least one linked measure has confirmed effectiveness, yet the
    // (actively set) residual risk still equals the (actively set) inherent
    // risk: the confirmed effectiveness does not show in the assessment (yet).
    if (
      inherentScore != null &&
      residualScore != null &&
      inherentSet &&
      residualSet &&
      residualScore === inherentScore
    ) {
      const verifiedCount = evidence.linked.filter(
        (measure) => measure?.status === 'verified',
      ).length;
      if (verifiedCount > 0) {
        findings.push({
          threatId,
          type: 'measure_verified_without_netto_effect',
          details: { inherentScore, residualScore, verifiedCount },
        });
      }
    }
  });

  return findings;
}

/**
 * Number of type-a findings (reduction without measure support): the shared
 * figure that step 3, PDF and DOCX state.
 * @param {Array<{ type: string }>} findings
 * @returns {number}
 */
export function countReductionWithoutMeasure(findings) {
  return (Array.isArray(findings) ? findings : []).filter(
    (finding) => finding?.type === 'netto_reduced_without_measure',
  ).length;
}

/** Number of reductions that rest on planned measures only (Word report, results). */
export function countReductionOnlyPlanned(findings) {
  return (Array.isArray(findings) ? findings : []).filter(
    (finding) => finding?.type === 'netto_reduced_only_planned',
  ).length;
}
