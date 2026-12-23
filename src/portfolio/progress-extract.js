/**
 * @file src/portfolio/progress-extract.js
 * @module portfolio/progress-extract
 *
 * Pure derivation of the portfolio overview figures from a
 * project snapshot (key -> string map).
 *
 * The portfolio overview (src/portfolio/portfolio-page.js) renders per project:
 *   - `threatsReviewed / threatsTotal`  progress bar and percentage of step 2
 *   - `eaiStatus`                       EU AI Act status
 *   - `dsgvoStatus`                     GDPR status
 *
 * These fields live in the project meta object. They are derived whenever a
 * snapshot is saved (project switch and return to the portfolio), because that
 * is the moment the complete assessment state is at hand; a live subscription
 * to save events would couple the portfolio to the assessment runtime.
 *
 * Design principles:
 * 1. Pure function: no I/O, no storage access, no DOM. Input is a project
 *    snapshot map (as `loadSnapshotFor()` returns it); output is the meta patch
 *    to merge. Unit-testable without a browser.
 * 2. Robust: every field has a fallback, JSON parse errors are swallowed and
 *    unknown shapes yield `not_started`/0, never an exception that would abort
 *    the snapshot swap.
 * 3. Conservative: when in doubt "partial" instead of "complete". A wrongly
 *    green status would mislead more than an amber one.
 *
 * Inputs: the main record is `riskfant_risk_assessment_autosave`, one JSON
 * blob with the whole assessment. Relevant shape:
 *
 *   {
 *     system: { name, phase, users, ... },
 *     assessments: { <id>: { relevant: null|true|false, s, brutto, netto, ... } },
 *     customThreats: [ { id, ... } ],    // optional
 *     threatCatalog: { threats: [...] }, // canonical catalogue base
 *     baseCatalog:  [ { id, ... } ],     // flat array view of the same catalogue
 *     euAiAct:      { classification, classificationQuestions, checklist, reasoning },
 *     euResult:     null | { ...wizard result, final risk class },
 *     gdpr:         null | { answers, sectionAnswers, section },
 *     ...
 *   }
 *
 * The GDPR module also persists its state in `riskfant.gdpr.v1` with the same
 * shape. The autosave blob is authoritative, but the GDPR cell can be ahead of
 * it while the debounced autosave is pending, so the extractor reads both:
 * `autosave.gdpr` first, `riskfant.gdpr.v1` when that source is empty.
 */

import { gpaiModelClass } from '@riskfant/domain-core/eu-ai-act';
import { openQuestionOfStoredCheck } from '../core/eu-ai-act-questionnaire-revision.js';

/* Storage keys this extractor reads from a snapshot. */
const KEY_AUTOSAVE = 'riskfant_risk_assessment_autosave';
const KEY_GDPR = 'riskfant.gdpr.v1';

/* Answer count from which the GDPR assessment counts as complete; below the
 * total question count because some questions are conditional. */
const DSGVO_COMPLETE_ANSWER_COUNT = 25;

/* Threat total used when the snapshot stores no catalogue (the usual case:
 * `baseCatalog` is only written when the user changed the catalogue). Equals
 * the active threats of the bundled core catalogue
 * (src/data/threats/catalog.json `counts.threats`).
 *
 * Kept as a literal instead of importing catalog.json: this module stays
 * light and sits on every portfolio render path, and the full
 * catalogue JSON is too heavy for one fallback number. Exported so other
 * portfolio modules (e.g. the `createProject()` seed in projects-store.js)
 * share this single value. */
export const DEFAULT_THREATS_TOTAL = 79;

/**
 * JSON.parse that returns `null` on any error.
 * @param {unknown} s
 * @returns {any}
 */
function safeParse(s) {
  if (typeof s !== 'string' || s.length === 0) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/* Status values of the measures slice, duplicated instead of imported from
 * src/measures/measure-model.js so this module stays dependency-free. Must
 * match MEASURE_STATUSES / MEASURE_TERMINAL_STATUSES there. */
const MEASURE_STATUS_KEYS = Object.freeze([
  'open',
  'planned',
  'in_progress',
  'implemented',
  'verified',
  'deferred',
  'rejected',
  'risk_accepted',
]);
const MEASURE_TERMINAL_STATUS_KEYS = Object.freeze(['verified', 'rejected', 'risk_accepted']);

/**
 * Lightweight, dependency-free summary of the measures slice for the
 * governance view. `openItemsTotal`/`addressedOpenItems` are deliberately not
 * computed here: the open-items detector needs catalogue, obligation and GDPR
 * flag context this module must not load. Callers with the full state compute
 * them separately.
 *
 * @param {object|null} autosaveBlob parsed `riskfant_risk_assessment_autosave` blob
 * @param {number} [nowMs] reference time for "overdue" (injected by the caller)
 * @returns {{ total: number, open: number, overdue: number, byStatus: Record<string, number> }}
 */
export function computeMeasuresSummary(autosaveBlob, nowMs = Date.now()) {
  const byStatus = Object.fromEntries(MEASURE_STATUS_KEYS.map((key) => [key, 0]));
  const empty = { total: 0, open: 0, overdue: 0, byStatus };
  const items =
    autosaveBlob && autosaveBlob.measures && Array.isArray(autosaveBlob.measures.items)
      ? autosaveBlob.measures.items
      : [];
  if (items.length === 0) return empty;

  let open = 0;
  let overdue = 0;
  for (const item of items) {
    const status = MEASURE_STATUS_KEYS.includes(item?.status) ? item.status : 'open';
    byStatus[status] += 1;
    const isTerminal = MEASURE_TERMINAL_STATUS_KEYS.includes(status);
    if (!isTerminal) open += 1;
    if (!isTerminal && typeof item?.dueDate === 'string' && item.dueDate) {
      const dueEndOfDayMs = Date.parse(`${item.dueDate}T23:59:59.999Z`);
      if (Number.isFinite(dueEndOfDayMs) && nowMs > dueEndOfDayMs) overdue += 1;
    }
  }
  return { total: items.length, open, overdue, byStatus };
}

function stableThreatId(threat, index = 0) {
  return threat?.id || `T-${String(threat?.number || index + 1).padStart(3, '0')}`;
}

function numericIdFromStableThreatId(value) {
  const match = String(value || '')
    .trim()
    .match(/^T-(\d{1,4})$/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function stableThreatIdFromNumericId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return null;
  return `T-${String(n).padStart(3, '0')}`;
}

function threatStateKeys(id) {
  if (id == null || id === '') return [];
  const stable = numericIdFromStableThreatId(id)
    ? String(id).trim().toUpperCase()
    : stableThreatIdFromNumericId(id);
  const numericId = numericIdFromStableThreatId(id) || Number(id);
  const keys = [];
  if (stable) keys.push(stable);
  if (Number.isInteger(numericId) && numericId > 0) keys.push(String(numericId));
  const raw = String(id).trim();
  if (raw && !keys.includes(raw)) keys.push(raw);
  return keys;
}

function threatAssessmentKeys(threat, index = 0) {
  const keys = new Set([
    ...threatStateKeys(stableThreatId(threat, index)),
    ...threatStateKeys(threat?.number),
    ...threatStateKeys(threat?.id),
  ]);
  return Array.from(keys).filter(Boolean);
}

function readAssessmentEntry(assessments, threat, index = 0) {
  if (!assessments || typeof assessments !== 'object') return null;
  for (const key of threatAssessmentKeys(threat, index)) {
    const entry = assessments[key];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) return entry;
  }
  return null;
}

function isReviewedAssessment(entry) {
  return !!entry && entry.relevant !== null && entry.relevant !== undefined;
}

// A threat merged into a successor stays in the catalogue file but is not assessed.
const isActiveThreat = (threat) => threat?.status !== 'retired';

/** Catalogue base the assessment stores itself, or null when the shipped catalogue applies. */
function savedBaseThreats(blob) {
  for (const list of [blob.threatCatalog?.threats, blob.threatCatalog, blob.baseCatalog])
    if (Array.isArray(list)) return list;
  return null;
}

/**
 * Stored entries of the threats that count for the progress: every active threat of the catalogue
 * and every custom threat. Details stored on a threat the catalogue does not list (merged or
 * removed) are not decisions of this catalogue.
 *
 * @param {object|null} blob parsed autosave content
 * @returns {object[]}
 */
export function activeThreatEntries(blob) {
  const assessments =
    blob?.assessments && typeof blob.assessments === 'object' ? blob.assessments : {};
  const base = blob ? savedBaseThreats(blob) : null;
  if (base) {
    const custom = Array.isArray(blob.customThreats) ? blob.customThreats : [];
    return [base, custom].flatMap((threats) =>
      threats
        .map((threat, index) =>
          isActiveThreat(threat) ? readAssessmentEntry(assessments, threat, index) : null,
        )
        .filter(Boolean),
    );
  }
  return Object.values(assessments).filter(Boolean);
}

/**
 * Threat progress from the autosave blob.
 *
 * Rule:
 *   reviewed = number of active entries with `relevant !== null`
 *              (null = not assessed yet; true and false both count as
 *              assessed, the same metric as the step 2 progress bar).
 *   total    = active threats of the catalogue base the assessment stores
 *              itself, else DEFAULT_THREATS_TOTAL, plus the custom threats. A
 *              project with an imported smaller catalogue therefore shows its
 *              own total.
 *
 * @param {object|null} blob parsed autosave content
 * @returns {{ reviewed: number, total: number }}
 */
export function computeThreatProgress(blob) {
  if (!blob || typeof blob !== 'object') {
    return { reviewed: 0, total: DEFAULT_THREATS_TOTAL };
  }
  const base = savedBaseThreats(blob);
  const custom = Array.isArray(blob.customThreats) ? blob.customThreats.length : 0;
  const total = base
    ? Math.max(base.filter(isActiveThreat).length + custom, 1)
    : DEFAULT_THREATS_TOTAL + custom;
  const reviewed = activeThreatEntries(blob).filter(isReviewedAssessment).length;
  // reviewed never exceeds total (assessment entries can outlive deleted
  // threats).
  return { reviewed: Math.min(reviewed, total), total };
}

/**
 * EU AI Act status.
 *
 * Rule:
 *   complete     = `euResult` holds a completed result (final risk class,
 *                  out of scope / excluded, or a completion flag), or
 *                  `euAiAct` states a completed check.
 *   partial      = `euAiAct`, `euResult` or `euFlowchart` holds at least one
 *                  answer or a classification (wizard in progress).
 *   not_started  = neither.
 *
 * @param {object|null} blob
 * @returns {'not_started' | 'partial' | 'complete'}
 */
export function computeEaiStatus(blob) {
  if (!blob || typeof blob !== 'object') return 'not_started';
  if (isStoredCheckOpen(blob)) return 'partial';

  const result = blob.euResult;
  if (hasCompletedAiActResult(result)) {
    return 'complete';
  }

  const state = blob.euAiAct;
  if (state?.completed === true || state?.classificationFinalized === true) return 'complete';
  if (state && typeof state === 'object') {
    const hasClassification =
      state.classification !== null &&
      state.classification !== undefined &&
      state.classification !== '';
    const hasQuestions =
      state.classificationQuestions &&
      typeof state.classificationQuestions === 'object' &&
      Object.keys(state.classificationQuestions).length > 0;
    const hasChecklist =
      state.checklist &&
      typeof state.checklist === 'object' &&
      Object.keys(state.checklist).length > 0;
    const hasReasoning = typeof state.reasoning === 'string' && state.reasoning.trim().length > 0;

    if (
      hasClassification ||
      hasQuestions ||
      hasChecklist ||
      hasReasoning ||
      hasAiActAnswerSignal(state)
    ) {
      return 'partial';
    }
  }

  if (hasAiActAnswerSignal(result) || hasAiActAnswerSignal(blob.euFlowchart)) {
    return 'partial';
  }

  return 'not_started';
}

/**
 * True when the stored EU AI Act Check is open at a question its answers do not cover. Its stored
 * class then no longer counts as a result.
 *
 * @param {object} blob
 * @returns {boolean}
 */
export function isStoredCheckOpen(blob) {
  const check = [
    blob.euAiAct,
    blob.euResult,
    blob.euResult?.sources?.modern,
    blob.euFlowchart ? { flowchart: blob.euFlowchart } : null,
  ].find((entry) => entry && hasAiActAnswerSignal(entry));
  return Boolean(check) && openQuestionOfStoredCheck(check) !== null;
}

function objectKeyCount(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? Object.keys(value).length
    : 0;
}

function hasAiActAnswerSignal(value) {
  if (!value || typeof value !== 'object') return false;
  const flowchart = value.flowchart && typeof value.flowchart === 'object' ? value.flowchart : {};
  const answers = value.answers || value.classificationQuestions || flowchart.answers || {};
  if (objectKeyCount(answers) > 0) return true;
  if (objectKeyCount(value.checklist) > 0) return true;
  if (Array.isArray(value.answerPath) && value.answerPath.length > 0) return true;
  if (Array.isArray(value.history) && value.history.length > 0) return true;
  if (Array.isArray(flowchart.history) && flowchart.history.length > 0) return true;
  return (
    value.selectedAnswer !== null &&
    value.selectedAnswer !== undefined &&
    value.selectedAnswer !== ''
  );
}

function hasCompletedAiActResult(result) {
  if (!result || typeof result !== 'object') return false;
  const resultTag = String(result.result || result.flowchart?.result || '').trim();
  if (resultTag === 'outOfScope' || resultTag === 'excluded') return true;
  if (
    firstRiskClass(
      result.aiActRiskClass,
      result.riskClassification,
      result.classification,
      result.flowchart?.aiActRiskClass,
      result.flowchart?.riskClassification,
      result.sources?.modern?.aiActRiskClass,
      result.sources?.modern?.riskClassification,
      result.sources?.modern?.classification,
      result.sources?.modern?.flowchart?.aiActRiskClass,
    )
  )
    return true;
  return (
    result.completed === true ||
    result.classificationFinalized === true ||
    result.progress?.completed === true ||
    result.flowchart?.classificationFinalized === true ||
    result.flowchart?.completed === true
  );
}

/**
 * Counts non-empty answers of a GDPR state (`answers`, else the merged
 * `sectionAnswers` buckets).
 *
 * @param {object|null} g
 * @returns {{ answered: number, section: string|null }}
 */
function countGdprAnswers(g) {
  if (!g || typeof g !== 'object') return { answered: 0, section: null };
  const sectionAnswers =
    g.sectionAnswers && typeof g.sectionAnswers === 'object'
      ? Object.assign(
          {},
          ...Object.values(g.sectionAnswers).map((section) =>
            section && typeof section === 'object' && !Array.isArray(section) ? section : {},
          ),
        )
      : {};
  const answers = g.answers && typeof g.answers === 'object' ? g.answers : sectionAnswers;
  let n = 0;
  for (const k of Object.keys(answers)) {
    const v = answers[k];
    if (Array.isArray(v)) {
      if (v.some((item) => item !== null && item !== undefined && String(item).trim() !== ''))
        n += 1;
    } else if (v !== null && v !== undefined && String(v).trim() !== '') {
      n += 1;
    }
  }
  const section = typeof g.section === 'string' ? g.section : null;
  return { answered: n, section };
}

/**
 * GDPR status.
 *
 * Sources:
 *   1. `autosave.gdpr` (authoritative).
 *   2. `riskfant.gdpr.v1` (the GDPR module's own cell; can be ahead of the
 *      debounced autosave).
 *
 * Rule:
 *   complete     = at least DSGVO_COMPLETE_ANSWER_COUNT answers OR
 *                  section in {'nachweis', 'result', 'zusammenfassung'}.
 *   partial      = at least one answer, not complete.
 *   not_started  = no answer.
 *
 * The threshold sits below the total question count because some questions
 * are only shown conditionally (`condition` fields of the GDPR sections);
 * otherwise the status could never turn complete.
 *
 * @param {object|null} autosaveBlob
 * @param {object|null} gdprCellBlob
 * @returns {'not_started' | 'partial' | 'complete'}
 */
export function computeDsgvoStatus(autosaveBlob, gdprCellBlob) {
  const primary = (autosaveBlob && autosaveBlob.gdpr) || null;
  const fromPrim = countGdprAnswers(primary);
  const fromFb = countGdprAnswers(gdprCellBlob);

  const answered = Math.max(fromPrim.answered, fromFb.answered);
  const section = fromPrim.section || fromFb.section;

  if (answered === 0) return 'not_started';

  const completedSections = new Set(['nachweis', 'result', 'zusammenfassung']);
  if (section && completedSections.has(section)) return 'complete';

  if (answered >= DSGVO_COMPLETE_ANSWER_COUNT) return 'complete';
  return 'partial';
}

/**
 * Normalises a stored risk class value to one of the displayable classes, or
 * null. Intermediate terminal tags such as `classified` are not classes.
 *
 * @param {unknown} value
 * @returns {'minimal'|'gpaiModel'|'gpaiModelSystemicRisk'|'limited'|'manufacturerOnly'|'authorisedRepresentative'|'high'|'prohibited'|null}
 */
function normalizeRiskClass(value) {
  const risk = typeof value === 'string' ? value.trim() : '';
  if (!risk) return null;
  if (risk === 'unacceptable') return 'prohibited';
  if (
    risk === 'minimal' ||
    risk === 'gpaiModel' ||
    risk === 'gpaiModelSystemicRisk' ||
    risk === 'limited' ||
    risk === 'manufacturerOnly' ||
    risk === 'authorisedRepresentative' ||
    risk === 'high' ||
    risk === 'prohibited'
  ) {
    return risk;
  }
  return null;
}

function firstRiskClass(...values) {
  for (const value of values) {
    const normalized = normalizeRiskClass(value);
    if (normalized) return normalized;
  }
  return null;
}

/**
 * EU AI Act risk class from the autosave blob.
 *
 * Source order (final, then in progress, then nothing):
 *   1. `euResult.aiActRiskClass` / `riskClassification` / `classification`
 *      and their flowchart and `sources.modern` mirrors, set once the wizard
 *      has finished.
 *   2. `euResult.prohibited` / `isProhibited` (Art. 5 AI Act), then
 *      `euResult.highRisk` / `isHighRisk`.
 *   3. The same classes and flags from the in-progress state (`euAiAct`,
 *      `euFlowchart`): once these flags are set, enough questions are answered
 *      for the core classification to hold.
 *   4. null.
 *
 * Every candidate passes `normalizeRiskClass()`, so only displayable classes
 * are returned.
 *
 * @param {object|null} autosaveBlob
 * @returns {'minimal'|'gpaiModel'|'gpaiModelSystemicRisk'|'limited'|'manufacturerOnly'|'authorisedRepresentative'|'high'|'prohibited'|null}
 */
export function computeRiskClass(autosaveBlob) {
  if (!autosaveBlob || typeof autosaveBlob !== 'object') return null;
  if (isStoredCheckOpen(autosaveBlob)) return null;
  return gpaiModelClass(storedRiskClass(autosaveBlob), {
    isGPAI: computeIsGPAI(autosaveBlob),
    gpaiSystemicRisk: [
      autosaveBlob.euResult,
      autosaveBlob.euResult?.sources?.modern,
      autosaveBlob.euAiAct,
    ].some((entry) => entry?.gpaiSystemicRisk === true),
  });
}

function storedRiskClass(autosaveBlob) {
  const result = autosaveBlob.euResult;
  const state = autosaveBlob.euAiAct;
  const flowchart = autosaveBlob.euFlowchart;
  if (result && typeof result === 'object') {
    // 1. explicitly finalised class
    const rc = firstRiskClass(
      result.aiActRiskClass,
      result.riskClassification,
      result.classification,
      result.flowchart?.aiActRiskClass,
      result.flowchart?.riskClassification,
      result.sources?.modern?.aiActRiskClass,
      result.sources?.modern?.riskClassification,
      result.sources?.modern?.classification,
      result.sources?.modern?.flowchart?.aiActRiskClass,
    );
    if (rc) return rc;

    // 2. flag-based (results without a final class)
    if (result.prohibited === true || result.isProhibited === true) return 'prohibited';
    if (result.highRisk === true || result.isHighRisk === true) return 'high';
  }

  const inProgress = firstRiskClass(
    state?.aiActRiskClass,
    state?.riskClassification,
    state?.classification,
    state?.flowchart?.aiActRiskClass,
    flowchart?.aiActRiskClass,
    flowchart?.riskClassification,
  );
  if (inProgress) return inProgress;

  if (
    state?.prohibited === true ||
    state?.isProhibited === true ||
    flowchart?.prohibited === true ||
    flowchart?.isProhibited === true
  )
    return 'prohibited';
  if (
    state?.highRisk === true ||
    state?.isHighRisk === true ||
    flowchart?.highRisk === true ||
    flowchart?.isHighRisk === true
  )
    return 'high';

  return null;
}

/**
 * True for a general-purpose AI model (Art. 51 AI Act).
 * Source: `euResult.isGPAI` (or its `sources.modern` mirror) or
 * `euAiAct.isGPAI`; default false. The portfolio renders it as an extra
 * badge next to the risk class.
 *
 * @param {object|null} autosaveBlob
 * @returns {boolean}
 */
export function computeIsGPAI(autosaveBlob) {
  if (!autosaveBlob || typeof autosaveBlob !== 'object') return false;
  const result = autosaveBlob.euResult;
  const state = autosaveBlob.euAiAct;
  return !!(
    (result &&
      typeof result === 'object' &&
      (result.isGPAI === true || result.sources?.modern?.isGPAI === true)) ||
    (state && typeof state === 'object' && state.isGPAI === true)
  );
}

/**
 * Current document version of the assessment (e.g. "v1.2").
 * Source order: `docVersion`, then `v{major}.{minor}` from `versioning`, then
 * the default `v1.0`. The portfolio renders it as a neutral tag below the
 * assessment name.
 *
 * @param {object|null} autosaveBlob
 * @returns {string}
 */
export function computeVersionLabel(autosaveBlob) {
  if (!autosaveBlob || typeof autosaveBlob !== 'object') return 'v1.0';
  const direct = typeof autosaveBlob.docVersion === 'string' ? autosaveBlob.docVersion.trim() : '';
  if (direct) return direct;
  const v = autosaveBlob.versioning;
  if (v && typeof v === 'object' && (v.major != null || v.minor != null)) {
    return `v${Number(v.major) || 1}.${Number(v.minor) || 0}`;
  }
  return 'v1.0';
}

/**
 * Version label read directly from a stored project snapshot map (the shape
 * `loadSnapshotFor()` produces), so the overview
 * shows each assessment's current version without relying on the project
 * meta. Default "v1.0".
 *
 * @param {Record<string,string>|null|undefined} snapshot
 * @returns {string}
 */
export function computeVersionFromSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return 'v1.0';
  return computeVersionLabel(safeParse(snapshot[KEY_AUTOSAVE]));
}

/**
 * Catalogue version the assessment was last saved against
 * (`blob.contentVersion.catalog.version`, see
 * data/content-version.js::composeContentVersion, written by
 * buildAutosaveBlob() on every autosave). It is mirrored into the project meta
 * (`project.catalogVersion`) so the overview can compare it with the bundled
 * catalogue version without reading the snapshot (constants.js::derivePackStatus).
 * `null` when the blob carries no pin; never a fallback value that would read
 * as "current" or "outdated".
 *
 * @param {object|null} autosaveBlob
 * @returns {string|null}
 */
export function computeCatalogVersion(autosaveBlob) {
  if (!autosaveBlob || typeof autosaveBlob !== 'object') return null;
  const version = autosaveBlob.contentVersion?.catalog?.version;
  return typeof version === 'string' && version.trim() ? version.trim() : null;
}

/**
 * Main entry: computes the meta patch for `updateProject()` from a raw project
 * snapshot (key -> string map).
 *
 * Besides the progress and status fields it returns the derived badge fields
 * `riskClass` and `isGPAI`, which the portfolio renderer uses. The free-form
 * `tags` array of a project is not part of the patch and is never
 * overwritten by the snapshot swap.
 *
 * @param {Record<string, string> | null | undefined} snapshot
 * @returns {{ threatsReviewed: number, threatsTotal: number, eaiStatus: string, dsgvoStatus: string, riskClass: (string|null), isGPAI: boolean }}
 */
export function computeProjectMeta(snapshot) {
  const empty = {
    threatsReviewed: 0,
    threatsTotal: DEFAULT_THREATS_TOTAL,
    eaiStatus: 'not_started',
    dsgvoStatus: 'not_started',
    riskClass: null,
    isGPAI: false,
    version: 'v1.0',
    contentVersion: null,
    catalogVersion: null,
    measures: computeMeasuresSummary(null),
  };
  if (!snapshot || typeof snapshot !== 'object') return empty;

  const autosaveBlob = safeParse(snapshot[KEY_AUTOSAVE]);
  const gdprCellBlob = safeParse(snapshot[KEY_GDPR]);

  const { reviewed, total } = computeThreatProgress(autosaveBlob);

  return {
    threatsReviewed: reviewed,
    threatsTotal: total,
    eaiStatus: computeEaiStatus(autosaveBlob),
    dsgvoStatus: computeDsgvoStatus(autosaveBlob, gdprCellBlob),
    riskClass: computeRiskClass(autosaveBlob),
    isGPAI: computeIsGPAI(autosaveBlob),
    version: computeVersionLabel(autosaveBlob),
    // Content version pin, mirrored so the AI inventory list can compute
    // content freshness without the full document; null without a pin.
    contentVersion:
      autosaveBlob && autosaveBlob.contentVersion ? autosaveBlob.contentVersion : null,
    // For the package column of the portfolio (constants.js::derivePackStatus).
    catalogVersion: computeCatalogVersion(autosaveBlob),
    // Measures governance figures from the already parsed blob.
    measures: computeMeasuresSummary(autosaveBlob),
  };
}

/* Exports for unit tests and debug tools. */
export const __TEST__ = Object.freeze({
  KEY_AUTOSAVE,
  KEY_GDPR,
  DSGVO_COMPLETE_ANSWER_COUNT,
  DEFAULT_THREATS_TOTAL,
});
