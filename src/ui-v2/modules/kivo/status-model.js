// Pure status derivations of the EU-KI-VO-Check (no DOM, no i18n): one source for every place that
// shows the state of the classification (rail, phase bar, closing card, overview tile, next step) and
// for the legal-status dates (chip, staleness banner). Only pure imports, so tests can load it in Node.

/** Answer value the question tree uses for "Noch nicht bestimmt" / "Not yet determined". */
export const UNDETERMINED_VALUE = 'unknown';

/**
 * Domain rule: the answer "none" of E4 (organisation and
 * regulatory facts, default ['none']) counts as a definite answer ("none of these facts is evidenced",
 * as the option description says), not as an open fact. Its content-pack label "Nicht festgestellt /
 * noch nicht bestimmt" reads like an open answer, so the interface and its exports show the label of
 * ANSWER_LABEL_OVERLAYS instead. Reverting the decision means: set this to false; the E4 answer then
 * counts as open in every view.
 */
export const E4_NONE_IS_DEFINITE = true;

/**
 * Answer options shown with interface wording instead of the content-pack label ("<question>:<value>"
 * -> i18n key). One list for the question, the decision path and the PDF, Word and Excel exports.
 */
export const ANSWER_LABEL_OVERLAYS = Object.freeze({
  'E4:none': 'v2.kivo.answerLabel.E4.none',
});
export const answerLabelOverlayKey = (questionId, value) =>
  ANSWER_LABEL_OVERLAYS[`${questionId}:${value}`] || null;

const values = (answer) => (Array.isArray(answer) ? answer : answer == null ? [] : [answer]);

/**
 * Path entries whose answer leaves a fact open. Decided by the answer VALUE, never by the option label:
 * a label such as "Nicht festgestellt / noch nicht bestimmt" (value "none", the default of the
 * organisation question) is a definite answer ("no such fact") and must not mark the result as open.
 */
export function openFacts(answerPath) {
  return (Array.isArray(answerPath) ? answerPath : []).filter((e) =>
    values(e?.answer).some(
      (v) =>
        String(v) === UNDETERMINED_VALUE ||
        (!E4_NONE_IS_DEFINITE && e?.questionId === 'E4' && String(v) === 'none'),
    ),
  );
}

/**
 * Single classification state for all views:
 * 'review' (imported classification must be confirmed), 'open' (completed, but facts still open),
 * 'done', 'running', 'none'.
 */
export function classificationState(st = {}) {
  if (st?.importedClassificationReview?.reviewRequired) return 'review';
  if (st?.completed === true) return openFacts(st.answerPath).length ? 'open' : 'done';
  return (st?.answerPath || []).length ? 'running' : 'none';
}

/**
 * Rail state of the classification step, derived from classificationState (one source with the
 * closing card and the overview tile). `kind` selects the text, `state` the rail marker.
 */
export function railStatus(st = {}) {
  const kind = classificationState(st);
  if (kind === 'review') return { state: 'attn', kind };
  if (kind === 'open') return { state: 'attn', kind, open: openFacts(st.answerPath).length };
  if (kind === 'done') return { state: 'done', kind };
  if (kind === 'running') return { state: 'part', kind };
  return { state: 'none', kind };
}

const isoDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d);

/**
 * Verification dates of the evaluated legal sources: oldest and newest check. The chip and the banner
 * must say which of the two they show: a single "Quellen geprüft am" date would be wrong when the
 * sources were checked between two dates. `sources` are the entries of the
 * legal source snapshot (each with verification.verifiedAt); fallback: the date of the legal status.
 */
export function sourceReviewDates(sources, legalStatus) {
  const dates = (Array.isArray(sources) ? sources : [])
    .map((x) => x?.verification?.verifiedAt ?? x?.verifiedAt)
    .filter(isoDate)
    .map((d) => d.slice(0, 10))
    .sort();
  if (dates.length)
    return { oldest: dates[0], newest: dates[dates.length - 1], count: dates.length };
  const fb = legalStatus?.verifiedAt || legalStatus?.asOfDate || null;
  return { oldest: fb, newest: fb, count: 0 };
}

/**
 * The one legal status date of the interface: the day the operative legal layer was last checked
 * against its source (legal status `verifiedAt`). The PDF report prints the same date as "geprüft am".
 * Returns null when the legal status carries no such date.
 */
export function legalStatusDate(legalStatus) {
  const d = legalStatus?.verifiedAt;
  return isoDate(d) ? d.slice(0, 10) : null;
}

const classOf = (slice) =>
  slice?.aiActRiskClass || slice?.classification || slice?.riskClassification || null;

/**
 * True when a stored check was written by the runtime of this application: every state it writes,
 * finished or not, names the legal status it was made under. An imported project file carries the
 * answers only.
 */
export const writtenByRuntime = (stored) => Boolean(classOf(stored) || stored?.legalStatusVerification);

/**
 * True when the stored check carries no result but the runtime, after replaying its answers, has
 * completed with a class (state after a project file import, which stores the answers only). The
 * caller then writes the runtime slice to the document once.
 */
export function needsDerivedResult(stored, runtime) {
  if (!stored || typeof stored !== 'object' || !runtime || typeof runtime !== 'object')
    return false;
  if (classOf(stored)) return false;
  return runtime.completed === true && Boolean(classOf(runtime));
}

/** System-profile roles the role question (E1) offers under the same identifier. */
const PROFILE_ROLES_IN_E1 = new Set([
  'provider',
  'deployer',
  'distributor',
  'importer',
  'productManufacturer',
]);

/**
 * Role to preselect in the role question: only when the system profile names exactly one role and
 * the question offers that role. Several roles, or a role the question does not offer, give null
 * (the question is asked without a preselection). The preselection is a selection, not an answer.
 */
export function profileRoleForQuestion(profile) {
  const roles = Array.isArray(profile?.roles) ? [...new Set(profile.roles)] : [];
  if (roles.length !== 1) return null;
  return PROFILE_ROLES_IN_E1.has(roles[0]) ? roles[0] : null;
}

/**
 * Results of the question tree that are risk classes. A role result (authorised representative,
 * product manufacturer) or an exclusion ends the tree too, but is not a class.
 */
const RISK_CLASSES = new Set(['prohibited', 'high', 'limited', 'minimal']);
export const isRiskClass = (key) => RISK_CLASSES.has(String(key || ''));

// ── Annex IV / OSCAL export picker ──────────────────────────────────────────────
// Preselection from the shared module export/annex-format-choice.js (one derivation, pure module).
export { ANNEX_FORMAT_ORDER, defaultAnnexFormat } from '../../../export/annex-format-choice.js';

/** Plain-language reason (i18n key) why a format does not fit; keyed by the stable invariant id. */
export function annexReasonKey(finding) {
  switch (finding?.id) {
    case 'AIAC-C7':
    case 'AIAC-D1':
      return 'v2.kivo.annex.reason.notHighRisk';
    case 'AIAC-C6':
    case 'AIAC-D3':
      return 'v2.kivo.annex.reason.prohibited';
    case 'AIAC-C3':
      return 'v2.kivo.annex.reason.providerOnly';
    case 'AIAC-D2':
      return 'v2.kivo.annex.reason.deployerOnly';
    default:
      return 'v2.kivo.annex.reason.other';
  }
}
