/**
 * @file src/portfolio/governing-assessment.js
 * @module portfolio/governing-assessment
 *
 * Pure, import-free selection of the governing assessment of an AI inventory
 * object, and the one canonical review/freshness computation. The module has
 * no imports so that every consumer (cockpit-data.js, systems-store.js) can
 * bundle it without pulling in further modules.
 *
 * Governing rule:
 *   1. The most recent approved assessment (status 'approved') governs.
 *   2. Without an approval, 'in_review' governs before 'draft'.
 *   3. 'archived' never governs.
 *   4. Within one tier: later `updatedAt`, tie-break higher `version`.
 *   5. When no candidate carries a known status: `max(updatedAt)`, tie-break
 *      higher `version`.
 *
 * Freshness is measured from the review date `governing.lastReviewedAt` and
 * falls back to `governing.updatedAt` when no review date is set (see
 * `freshnessAnchorMs`). The computation (UTC month addition, relative
 * threshold) lives here once and is shared by
 * `systems-store.js::computeFreshness` and `cockpit-data.js::reviewDueMsOf`.
 */

/** Governing tier per status (higher governs). 'archived' is excluded. */
const STATUS_RANK = { approved: 3, in_review: 2, draft: 1 };

/** Statuses that never govern. */
const EXCLUDED_STATUS = new Set(['archived']);

/** Share of the review interval after which a review is due soon (dueSoon). */
export const REVIEW_DUE_SOON_RATIO = 0.8;

/** Default review interval in months when the system sets none. */
export const DEFAULT_REVIEW_INTERVAL_MONTHS = 12;

/** Epoch ms of `updatedAt` (NaN becomes -Infinity, so undated entries never lead). */
function updatedMs(a) {
  const t = Date.parse(String(a && a.updatedAt != null ? a.updatedAt : ''));
  return Number.isNaN(t) ? -Infinity : t;
}

/** Numeric `version` (otherwise 0) for the tie-break. */
function versionOf(a) {
  const n = Number(a && a.version);
  return Number.isFinite(n) ? n : 0;
}

/** Trimmed status string, or '' without a status. */
function statusOf(a) {
  return typeof (a && a.status) === 'string' ? a.status.trim() : '';
}

/**
 * Compares two candidates of the same tier: later `updatedAt` leads,
 * tie-break higher `version`. True when `cand` beats `best`.
 */
function beatsWithinTier(cand, best) {
  if (best == null) return true;
  const cm = updatedMs(cand);
  const bm = updatedMs(best);
  if (cm !== bm) return cm > bm;
  return versionOf(cand) > versionOf(best);
}

/**
 * Selects the governing assessment by the rule above. Pure; tolerates
 * non-arrays and null entries.
 *
 * @param {Array<{status?: string, updatedAt?: string, version?: number}>} assessments
 * @returns {{ governing: object|null, isDraftOnly: boolean, hasArchivedOnly: boolean }}
 *   - governing: the governing assessment, or null when none governs.
 *   - isDraftOnly: the governing assessment is a 'draft' and no approved or
 *     in-review assessment exists (neutral "draft" microcopy).
 *   - hasArchivedOnly: assessments exist, but all of them are archived;
 *     governing is then null ("archived assessment only" microcopy).
 */
export function pickGoverningAssessment(assessments) {
  const list = Array.isArray(assessments) ? assessments.filter((a) => a && typeof a === 'object') : [];
  if (!list.length) return { governing: null, isDraftOnly: false, hasArchivedOnly: false };

  // Candidates: every assessment that is not archived.
  const candidates = list.filter((a) => !EXCLUDED_STATUS.has(statusOf(a)));
  if (!candidates.length) {
    // Assessments exist, but all of them are archived.
    return { governing: null, isDraftOnly: false, hasArchivedOnly: true };
  }

  // No candidate carries a known status: max(updatedAt), then version.
  const anyKnownStatus = candidates.some((a) => STATUS_RANK[statusOf(a)] != null);
  if (!anyKnownStatus) {
    let best = null;
    for (const a of candidates) if (beatsWithinTier(a, best)) best = a;
    return { governing: best, isDraftOnly: false, hasArchivedOnly: false };
  }

  // Highest tier present, within it the latest/highest version. Candidates
  // without a known status rank below 'draft' (rank 0).
  const rankOf = (a) => STATUS_RANK[statusOf(a)] || 0;
  let best = null;
  let bestRank = -1;
  for (const a of candidates) {
    const rank = rankOf(a);
    if (rank > bestRank || (rank === bestRank && beatsWithinTier(a, best))) {
      best = a;
      bestRank = rank;
    }
  }
  const isDraftOnly = bestRank === STATUS_RANK.draft;
  return { governing: best, isDraftOnly, hasArchivedOnly: false };
}

/** Calendar month addition (UTC; overflow rolls into the next month). */
function addMonthsUtc(timeMs, months) {
  const d = new Date(timeMs);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.getTime();
}

/** Review interval of a system (at least one month, otherwise the default). */
function intervalMonthsOf(system) {
  return Number.isInteger(system && system.reviewIntervalMonths) && system.reviewIntervalMonths >= 1
    ? system.reviewIntervalMonths
    : DEFAULT_REVIEW_INTERVAL_MONTHS;
}

/**
 * Freshness anchor (epoch ms) of the governing assessment: the review date
 * `lastReviewedAt` leads, `updatedAt` is the fallback. NaN when both are
 * missing or unparseable; callers read that as 'never'. The single place of
 * the anchor choice, so cockpit, inventory list and detail view use the same
 * date.
 *
 * @param {{lastReviewedAt?: string, updatedAt?: string}|null} governing
 * @returns {number} epoch ms or NaN
 */
export function freshnessAnchorMs(governing) {
  if (!governing) return NaN;
  const reviewed = Date.parse(String(governing.lastReviewedAt || ''));
  if (!Number.isNaN(reviewed)) return reviewed;
  return Date.parse(String(governing.updatedAt || ''));
}

/**
 * Review due date (epoch ms): freshness anchor (`lastReviewedAt ?? updatedAt`,
 * see freshnessAnchorMs) plus interval, or null without a governing or
 * parseable assessment. Computed in UTC, so the local time zone causes no
 * off-by-one at month ends.
 *
 * @param {object} system
 * @param {object|null} governing governing assessment (pickGoverningAssessment)
 * @returns {number|null}
 */
export function reviewDueMs(system, governing) {
  const baseMs = freshnessAnchorMs(governing);
  if (Number.isNaN(baseMs)) return null;
  return addMonthsUtc(baseMs, intervalMonthsOf(system));
}

/**
 * Canonical freshness/review state from the freshness anchor
 * (`lastReviewedAt ?? updatedAt`, see freshnessAnchorMs), shared by
 * systems-store.js::computeFreshness and cockpit-data.js::reviewDueMsOf, plus
 * the due date for the detail microcopy. 'never' without a governing
 * assessment.
 *
 * @param {object} system
 * @param {object|null} governing governing assessment (pickGoverningAssessment)
 * @param {number} nowMs time source (epoch ms)
 * @returns {{ state: 'fresh'|'dueSoon'|'overdue'|'never', dueMs: number|null }}
 */
export function computeReviewDueState(system, governing, nowMs) {
  const baseMs = freshnessAnchorMs(governing);
  if (!governing || Number.isNaN(baseMs)) return { state: 'never', dueMs: null };
  const dueMs = addMonthsUtc(baseMs, intervalMonthsOf(system));
  const dueSoonMs = baseMs + (dueMs - baseMs) * REVIEW_DUE_SOON_RATIO;
  if (nowMs >= dueMs) return { state: 'overdue', dueMs };
  if (nowMs >= dueSoonMs) return { state: 'dueSoon', dueMs };
  return { state: 'fresh', dueMs };
}

/**
 * Worst-case rank of an EU AI Act risk class (higher is riskier). An AI
 * inventory object is as risky as its riskiest non-archived use.
 * 'unacceptable' is normalised to 'prohibited'.
 */
const RISK_RANK = {
  prohibited: 8,
  high: 7,
  manufacturerOnly: 6,
  authorisedRepresentative: 5,
  gpaiModelSystemicRisk: 4,
  gpaiModel: 3,
  limited: 2,
  minimal: 1,
};

/** Normalised risk class of an assessment (summary.riskClass), or null. */
function riskClassOf(a) {
  const raw = a && a.summary && typeof a.summary === 'object' ? a.summary.riskClass
    : (a && typeof a.riskClass === 'string' ? a.riskClass : null);
  if (raw === 'unacceptable') return 'prohibited';
  return typeof raw === 'string' && raw ? raw : null;
}

/** DPIA/GDPR status of an assessment (summary.dsgvoStatus), or null. */
function dsfaStatusOf(a) {
  const raw = a && a.summary && typeof a.summary === 'object' ? a.summary.dsgvoStatus
    : (a && typeof a.dsgvoStatus === 'string' ? a.dsgvoStatus : null);
  return typeof raw === 'string' && raw ? raw : null;
}

/** Measures summary of an assessment (summary.measures or measures), or null. */
function measuresOf(a) {
  const raw = a && a.summary && typeof a.summary === 'object' ? a.summary.measures
    : (a && typeof a.measures === 'object' ? a.measures : null);
  return raw && typeof raw === 'object' ? raw : null;
}

const MEASURE_STATUS_KEYS_LOCAL = Object.freeze([
  'open', 'planned', 'in_progress', 'implemented',
  'verified', 'deferred', 'rejected', 'risk_accepted',
]);

/** Rank of a freshness state for the "any due" aggregation (higher is more urgent). */
const FRESHNESS_RANK = { overdue: 3, dueSoon: 2, fresh: 1, never: 0 };

/** Progress of a DPIA status (higher is further). The worst-case rollup takes the minimum. */
const DSFA_RANK = { not_started: 0, partial: 1, complete: 2 };

/**
 * Aggregate over all assessments (1..N) of one AI inventory object. Pure and
 * import-free, shared by the inventory list, the cockpit and the detail view;
 * it summarises the object without collapsing its assessments into one.
 *
 * An AI inventory object is a scope (for example a platform with several use
 * cases); its assessments are independent subjects, not competing versions.
 * `priority` is only the default entry point (highest risk or process
 * maturity), not an authority claim.
 *
 * Rules:
 *   - worstRisk: highest EU risk class over all non-archived assessments;
 *     null when none is classified.
 *   - worstDsfa: least advanced DPIA status over all active assessments with
 *     one; null when none carries a DPIA status.
 *   - assessed: at least one non-archived assessment exists.
 *   - freshness: the most urgent freshness state over all active assessments
 *     (overdue > dueSoon > fresh); 'never' without an active assessment.
 *   - byStatus: distribution for the portfolio bar.
 *   - priority: default entry point (pickGoverningAssessment), navigation
 *     only.
 *
 * @param {Array<object>} assessments every assessment of the object visible to the user
 * @param {object} system system record (for reviewIntervalMonths)
 * @param {number} nowMs time source (epoch ms)
 * @returns {{
 *   total:number, active:number, archived:number,
 *   byStatus:{draft:number, in_review:number, approved:number, archived:number},
 *   priority:object|null, isDraftOnly:boolean, hasArchivedOnly:boolean,
 *   worstRisk:string|null, worstDsfa:string|null, assessed:boolean,
 *   freshness:'fresh'|'dueSoon'|'overdue'|'never',
 *   measures: {total:number,open:number,overdue:number,byStatus:object,
 *     openItemsTotal:null,addressedOpenItems:null} | null
 * }}
 */
export function aggregateAssessmentPortfolio(assessments, system, nowMs) {
  const list = Array.isArray(assessments) ? assessments.filter((a) => a && typeof a === 'object') : [];
  const byStatus = { draft: 0, in_review: 0, approved: 0, archived: 0 };
  for (const a of list) { const s = statusOf(a); if (byStatus[s] != null) byStatus[s] += 1; }
  const active = list.filter((a) => !EXCLUDED_STATUS.has(statusOf(a)));
  // priority: default entry point (governing pick rule), not an authority claim.
  const { governing: priority, isDraftOnly, hasArchivedOnly } = pickGoverningAssessment(list);

  let worstRisk = null;
  let worstRank = 0;
  for (const a of active) {
    const rc = riskClassOf(a);
    const r = RISK_RANK[rc] || 0;
    if (r > worstRank) { worstRank = r; worstRisk = rc; }
  }

  // Worst-case DPIA: the least advanced status over active assessments with one.
  let worstDsfa = null;
  let worstDsfaRank = Infinity;
  for (const a of active) {
    const ds = dsfaStatusOf(a);
    const r = DSFA_RANK[ds];
    if (r != null && r < worstDsfaRank) { worstDsfaRank = r; worstDsfa = ds; }
  }

  let freshness = 'never';
  let freshRank = -1;
  for (const a of active) {
    const { state } = computeReviewDueState(system, a, nowMs);
    const r = FRESHNESS_RANK[state];
    if (r > freshRank) { freshRank = r; freshness = state; }
  }
  if (!active.length) freshness = 'never';

  // Measure figures summed over all active assessments (archived ones do not
  // count, as for worstRisk/worstDsfa/freshness); assessments without a
  // measures slice are skipped. openItemsTotal/addressedOpenItems stay null:
  // the open-items detector needs catalog, obligation and GDPR flag context
  // this import-free module does not load (see progress-extract.js).
  const measuresByStatus = Object.fromEntries(MEASURE_STATUS_KEYS_LOCAL.map((key) => [key, 0]));
  let measuresTotal = 0;
  let measuresOpen = 0;
  let measuresOverdue = 0;
  let anyMeasuresSlice = false;
  for (const a of active) {
    const m = measuresOf(a);
    if (!m) continue;
    anyMeasuresSlice = true;
    measuresTotal += Number(m.total) || 0;
    measuresOpen += Number(m.open) || 0;
    measuresOverdue += Number(m.overdue) || 0;
    for (const key of MEASURE_STATUS_KEYS_LOCAL) {
      measuresByStatus[key] += Number(m.byStatus?.[key]) || 0;
    }
  }
  const measures = anyMeasuresSlice
    ? {
      total: measuresTotal,
      open: measuresOpen,
      overdue: measuresOverdue,
      byStatus: measuresByStatus,
      openItemsTotal: null,
      addressedOpenItems: null,
    }
    : null;

  return {
    total: list.length,
    active: active.length,
    archived: byStatus.archived,
    byStatus,
    priority,
    isDraftOnly,
    hasArchivedOnly,
    worstRisk,
    worstDsfa,
    assessed: priority != null,
    freshness,
    measures,
  };
}
