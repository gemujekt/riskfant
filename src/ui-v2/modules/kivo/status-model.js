// Pure status derivations of the EU-KI-VO-Check (no DOM, no i18n): one source for every place that
// shows the state of the classification (rail, phase bar, closing card, overview tile, next step) and
// for the legal-status dates (chip, staleness banner). Only pure imports, so tests can load it in Node.
import { openFacts } from '../../../services/flowchart-engine.js';
import { onlyRulesChanged } from '../../../core/eu-ai-act-questionnaire-revision.js';

// Answers that leave a fact open are marked at the option in the question tree (`leavesOpen`).
export { openFacts };

/**
 * Answer options shown with interface wording instead of the content-pack label ("<question>:<value>"
 * -> i18n key). One list for the question, the decision path and the PDF, Word and Excel exports.
 * The answer "none" of E4 (organisation and regulatory facts) is a definite answer ("none of these
 * facts is evidenced", as the option description says), while its content-pack label "Nicht
 * festgestellt / noch nicht bestimmt" reads like an open one.
 */
export const ANSWER_LABEL_OVERLAYS = Object.freeze({
  'E4:none': 'v2.kivo.answerLabel.E4.none',
});
export const answerLabelOverlayKey = (questionId, value) =>
  ANSWER_LABEL_OVERLAYS[`${questionId}:${value}`] || null;

/**
 * Single classification state for all views:
 * 'review' (imported classification must be confirmed), 'rules' (changed rules give another result,
 * which must be confirmed), 'open' (completed, but facts still open), 'done', 'running', 'none'.
 */
export function classificationState(st = {}) {
  const review = st?.importedClassificationReview;
  const rules = onlyRulesChanged(review);
  if (review?.reviewRequired && !rules) return 'review';
  if (st?.completed === true && rules) return 'rules';
  if (st?.completed === true) return openFacts(st.answerPath).length ? 'open' : 'done';
  return (st?.answerPath || []).length ? 'running' : 'none';
}

/**
 * Rail state of the classification step, derived from classificationState (one source with the
 * closing card and the overview tile). `kind` selects the text, `state` the rail marker.
 */
export function railStatus(st = {}) {
  const kind = classificationState(st);
  if (kind === 'review' || kind === 'rules') return { state: 'attn', kind };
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

/** True when the replayed answers give another class than the stored one, for example since a prohibition applies. */
export const resultChanged = (stored, runtime) =>
  runtime?.completed === true && Boolean(classOf(stored)) && classOf(stored) !== classOf(runtime);

/**
 * True when the result has to be confirmed because prohibitions started to apply after the check. The
 * review of the runtime does not tell this case from an import.
 */
export function prohibitionStarted(st) {
  const { reviewRequired, derivedFieldMismatches = [] } = st?.importedClassificationReview || {};
  const practices = st?.prohibitedPractices || [];
  return (
    reviewRequired === true &&
    derivedFieldMismatches.some((m) => m.field === 'prohibited' && m.replayedValue === true) &&
    practices.length > 0 &&
    practices.every((v) => (st.futureProhibitionPractices || []).includes(v))
  );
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
    case 'AIAC-C10':
    case 'AIAC-D4':
      return 'v2.kivo.annex.reason.sectionB';
    default:
      return 'v2.kivo.annex.reason.other';
  }
}
