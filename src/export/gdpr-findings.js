/**
 * @file The one derivation of the GDPR privacy checkpoints and action recommendations.
 * @module src/export/gdpr-findings
 *
 * Every surface asks this module: the live report in the interface, the PDF reports, the XLSX
 * and the CSV. One derivation keeps them consistent in which impact flags count as checkpoints,
 * whether "dsfa-presumed-required" feeds the action rules and whether a documented DPIA is taken
 * into account, so a view never shows one checkpoint next to a report with two, and a report
 * never recommends "DSFA durchführen" for a DPIA it calls "liegt vor".
 *
 * The module is pure (no DOM, no state access, no i18n): callers hand in the flat answers and the
 * score breakdown they already computed and render the returned ids and catalogue actions in
 * their own layout and language.
 *
 * Rules (presentation level, the legal catalogue in src/data/dsgvo stays unchanged):
 *  - Checkpoints are the impact flags with a checkpoint label (GDPR_CHECKPOINT_LABEL_KEYS), plus
 *    "dsfa-required" when the DPIA is required.
 *  - GDPR not applicable: no checkpoints. "DSGVO nicht anwendbar" is the verdict, not a point to
 *    check, and flags from answers of the hidden questions must not survive the scope exit.
 *  - DPIA in place (all four minimum contents of Art. 35(7) answered "yes"): "DSFA erforderlich"
 *    is not a checkpoint, and the rules "DSFA durchführen" give way to one recommendation
 *    "DSFA aktuell halten" (Art. 35(11)) with low priority.
 */

import { getApplicableActions } from '../data/dsgvo/actions.js';
import { openAuthorityQuestion } from '../data/dsgvo/muss-liste.js';
import { visibleGdprAnswers } from '../data/dsgvo/visible-answers.js';

/**
 * Impact flags shown as privacy checkpoints, with their label key. Order of insertion is
 * irrelevant: checkpoints follow the order of the flags.
 */
export const GDPR_CHECKPOINT_LABEL_KEYS = Object.freeze({
  'gdpr-not-applicable': 'gdpr.flag.notApplicable',
  'special-categories': 'gdpr.flag.specialCat',
  art10: 'gdpr.flag.criminal',
  vulnerable: 'gdpr.flag.vulnerable',
  'large-scale': 'gdpr.flag.largeScale',
  'large-scale-inconsistent': 'gdpr.flag.largeScaleInconsistent',
  art22: 'gdpr.flag.art22',
  'third-country': 'gdpr.flag.thirdCountry',
  'dsfa-required': 'gdpr.flag.dsfa',
  'dsfa-content-description-gap': 'gdpr.flag.dsfaContentDescriptionGap',
  'dsfa-content-necessity-gap': 'gdpr.flag.dsfaContentNecessityGap',
  'dsfa-content-risk-gap': 'gdpr.flag.dsfaContentRiskGap',
  'dsfa-content-measures-gap': 'gdpr.flag.dsfaContentMeasuresGap',
  'dsfa-reevaluation-gap': 'gdpr.flag.dsfaReevaluationGap',
  'art6-no-basis': 'gdpr.flag.art6NoBasis',
  'art6-3-basis-gap': 'gdpr.flag.art63BasisGap',
  'art10-basis-unclear': 'gdpr.flag.art10BasisUnclear',
  'art9-no-exception': 'gdpr.flag.art9NoException',
  'transfer-no-instrument': 'gdpr.flag.transferNoInstrument',
  'art9-exception-unvalidated': 'gdpr.flag.art9Unvalidated',
  'art9-category-unclear': 'gdpr.flag.art9CategoryUnclear',
  'art10-no-basis': 'gdpr.flag.art10NoBasis',
  'art22-no-exception': 'gdpr.flag.art22NoException',
  'art22-safeguards-missing': 'gdpr.flag.art22SafeguardsMissing',
  'transfer-art49-derogation': 'gdpr.flag.transferArt49',
  'transfer-art49-invalid': 'gdpr.flag.transferArt49Invalid',
  'transfer-assessment-missing': 'gdpr.flag.transferAssessmentMissing',
  'transfer-supplementary-measures-missing': 'gdpr.flag.transferSupplementaryMissing',
  'processor-role-gap': 'gdpr.flag.processorRoleGap',
  'rights-19-20-gap': 'gdpr.flag.rights1920Gap',
  'tom-32-resilience-gap': 'gdpr.flag.tom32Gap',
  'avv-minimum-clauses-missing': 'gdpr.flag.avvMinimumClauses',
  'breach-content-gap': 'gdpr.flag.breachContentGap',
  'breach-data-subject-notification-gap': 'gdpr.flag.breachDataSubjectGap',
  'public-area-monitoring': 'gdpr.flag.publicAreaMonitoring',
  'evaluation-based-decision': 'gdpr.flag.evaluationBasedDecision',
  'joint-controller-arrangement-missing': 'gdpr.flag.jointControllerGap',
  trainingLegalBasisGap: 'gdpr.flag.trainingLegalBasisGap',
  art64CompatibilityGap: 'gdpr.flag.art64CompatibilityGap',
  liAssessmentGap: 'gdpr.flag.liAssessmentGap',
  'consent-quality-gap': 'gdpr.flag.consentQualityGap',
  'information-obligations-detail-gap': 'gdpr.flag.infoObligationsGap',
  'art22-special-category-invalid': 'gdpr.flag.art22SpecialCategoryInvalid',
  'privacy-default-gap': 'gdpr.flag.privacyDefaultGap',
  'art36-prior-consultation-required': 'gdpr.flag.art36Consultation',
  'retention-deletion-gap': 'gdpr.flag.retentionDeletionGap',
  'dpo-appointment-duty-review': 'gdpr.flag.dpoDutyReview',
  'output-legal-basis-gap': 'gdpr.flag.outputLegalBasisGap',
  'purpose-limitation-gap': 'gdpr.flag.purposeLimitationGap',
  'balancing-test-gap': 'gdpr.flag.balancingTestGap',
  'training-balancing-gap': 'gdpr.flag.trainingBalancingGap',
  'information-obligations-gap': 'gdpr.flag.informationObligationsGap',
  'data-subject-rights-gap': 'gdpr.flag.dataSubjectRightsGap',
  'right-to-object-gap': 'gdpr.flag.rightToObjectGap',
  'privacy-by-design-gap': 'gdpr.flag.privacyByDesignGap',
  'security-measures-gap': 'gdpr.flag.securityMeasuresGap',
  'data-quality-gap': 'gdpr.flag.dataQualityGap',
  'tom-effectiveness-gap': 'gdpr.flag.tomEffectivenessGap',
  'processor-contract-gap': 'gdpr.flag.processorContractGap',
  'breach-process-gap': 'gdpr.flag.breachProcessGap',
  'breach-documentation-gap': 'gdpr.flag.breachDocumentationGap',
  'processing-record-gap': 'gdpr.flag.processingRecordGap',
  'accountability-gap': 'gdpr.flag.accountabilityGap',
  'regular-review-gap': 'gdpr.flag.regularReviewGap',
});

const RISK_REASON_NOTES = Object.freeze({
  'gdpr-not-applicable': 'gdpr.riskNote.notApplicable',
  'dsk-checklist-incomplete': 'gdpr.riskNote.mustListOpen',
  'art35-3-evaluation-open': 'gdpr.riskNote.evaluationOpen',
  'dpia-facts-open': 'gdpr.riskNote.factsOpen',
});

/**
 * Text keys of the sentences next to the risk level: why it is not evaluated, and for a processor
 * whose duties the level covers. Interface and reports show the same sentences.
 * @param {{effectiveRiskLevel?: string, dpia?: {reason?: string}}|null} breakdown
 * @param {Record<string, any>} answers flat GDPR answers
 * @returns {string[]}
 */
export function gdprRiskNoteKeys(breakdown, answers = {}) {
  const visible = visibleGdprAnswers(answers);
  if (!breakdown || !Object.keys(visible).length) return [];
  const reason = breakdown.dpia?.reason || '';
  const keys = [];
  if (breakdown.effectiveRiskLevel === 'not-evaluated')
    keys.push(
      RISK_REASON_NOTES[reason] ||
        (openAuthorityQuestion(visible)
          ? 'gdpr.riskNote.authorityOpen'
          : 'gdpr.riskNote.authorityList'),
    );
  if (visible['rolle-1'] === 'processor' && reason !== 'gdpr-not-applicable')
    keys.push('gdpr.riskNote.processor');
  return keys;
}

/** Label key of a checkpoint id ('' when the flag is no checkpoint). */
export function gdprCheckpointLabelKey(flagId) {
  return Object.prototype.hasOwnProperty.call(GDPR_CHECKPOINT_LABEL_KEYS, flagId)
    ? GDPR_CHECKPOINT_LABEL_KEYS[flagId]
    : '';
}

/** The four minimum contents of a DPIA under Art. 35(7) (questions of the DPIA section). */
export const DSFA_CONTENT_IDS = Object.freeze([
  'dsfa-content-a',
  'dsfa-content-b',
  'dsfa-content-c',
  'dsfa-content-d',
]);
const DSFA_INDICATED = new Set(['required', 'presumed-required', 'recommended']);

/**
 * Whether the DPIA is in place. Only meaningful when the verdict indicates one.
 * @returns {null|{state:'present'|'partial'|'open', yes:number, total:number}}
 */
export function gdprDsfaState(status, answers = {}) {
  if (!DSFA_INDICATED.has(status)) return null;
  const a = answers || {};
  const answered = DSFA_CONTENT_IDS.filter((id) => a[id] !== undefined && a[id] !== '').length;
  const yes = DSFA_CONTENT_IDS.filter((id) => a[id] === 'yes').length;
  const state = yes === DSFA_CONTENT_IDS.length ? 'present' : answered ? 'partial' : 'open';
  return { state, yes, total: DSFA_CONTENT_IDS.length };
}

/** True when the DPIA is indicated and all four minimum contents of Art. 35(7) are "yes". */
export function gdprDsfaInPlace(status, answers = {}) {
  return gdprDsfaState(status, answers)?.state === 'present';
}

/**
 * Verdict wording once the DPIA is in place. The status keeps its legal
 * meaning ("erforderlich", "empfohlen"); only the statement changes from a gap to a settled fact.
 * Every surface (the interface, the DPIA block of the EU AI Act Check, PDF, Word, XLSX, CSV)
 * reads these keys, never a copy of its own. Texts in i18n/de.js and i18n/en.js.
 */
export const GDPR_DSFA_IN_PLACE_LABEL_KEYS = Object.freeze({
  required: 'gdpr.dsfaInPlace.required',
  'presumed-required': 'gdpr.dsfaInPlace.presumedRequired',
  recommended: 'gdpr.dsfaInPlace.recommended',
});
/** Short value for key figures and cover chips ("Vorhanden" / "In place"). */
export const GDPR_DSFA_IN_PLACE_SHORT_KEY = 'gdpr.dsfaInPlace.short';
/** Sentence placed before the legal reasoning of the obligation. */
export const GDPR_DSFA_IN_PLACE_NOTE_KEY = 'gdpr.dsfaInPlace.note';
/** Lead-in of the legal reasoning ("Grundlage" / "Basis"). */
export const GDPR_DSFA_IN_PLACE_BASIS_KEY = 'gdpr.dsfaInPlace.basis';

/**
 * Presentation of the DPIA verdict, independent of language.
 * @returns {{inPlace:boolean, labelKey:string, tone:'ok'|''}}
 */
export function gdprDsfaVerdictKeys(status, answers = {}) {
  const inPlace = gdprDsfaInPlace(status, answers);
  return {
    inPlace,
    labelKey: inPlace ? GDPR_DSFA_IN_PLACE_LABEL_KEYS[status] || '' : '',
    tone: inPlace ? 'ok' : '',
  };
}

/**
 * Explanation of the verdict when the DPIA is in place: the note first, then the legal basis of
 * the obligation, so the reasoning does not read as a gap ("DSFA zwingend erforderlich ...").
 * @param {string} explanation localized reasoning of the obligation
 * @param {(key:string)=>string} translate resolves a dictionary key in the target language
 */
export function gdprDsfaInPlaceExplanation(explanation, translate) {
  const tx = (k) => {
    const v = typeof translate === 'function' ? translate(k) : '';
    return v && v !== k ? v : '';
  };
  const note = tx(GDPR_DSFA_IN_PLACE_NOTE_KEY);
  const basis = tx(GDPR_DSFA_IN_PLACE_BASIS_KEY);
  const reason = dropDsfaVerdictLead(String(explanation || '').trim());
  return [note, reason ? (basis ? `${basis}: ${reason}` : reason) : ''].filter(Boolean).join(' ');
}

/**
 * The reasoning of the obligation opens with the verdict itself ("DSFA zwingend erforderlich: ...",
 * "DPIA mandatory under Art. 35(3)(b) GDPR: ..."). Next to "erforderlich und vorhanden" that lead
 * repeats the gap statement, so it gives way to the article it names (if any); the substance after
 * the colon stays word for word.
 */
export function dropDsfaVerdictLead(reason) {
  const text = String(reason || '');
  const lead = text.match(/^(?:DSFA|DPIA)\b[^:]{0,90}?:\s+/u);
  if (!lead) return text;
  const head = lead[0];
  const article = articleOfVerdictLead(head.slice(0, head.indexOf(':')));
  const rest = text.slice(head.length);
  const body = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest;
  return article ? `${article}: ${rest}` : body;
}

/** The article a verdict names: after "gemäß"/"under", otherwise in brackets at the end. */
function articleOfVerdictLead(label) {
  const named = label.search(/\b(?:gemäß|under)\s/u);
  if (named >= 0) {
    const article = label.slice(named).replace(/^\S+\s+/, '');
    if (article) return article;
  }
  if (!label.endsWith(')')) return '';
  const inner = label.slice(0, -1);
  const open = inner.indexOf('(', inner.lastIndexOf(')') + 1);
  return open < 0 ? '' : inner.slice(open + 1);
}

/** Catalogue rules that ask to carry out the DPIA (act13 required, act43 presumed, act54 recommended). */
const DSFA_CONDUCT_ACTIONS = new Set(['act13t', 'act43t', 'act54t']);

/**
 * Recommendation that replaces "DSFA durchführen" once the DPIA is in place. Same shape as a
 * catalogue entry; the texts come from the dictionaries (actionI18nKey returns these keys as is).
 */
export const GDPR_KEEP_DPIA_ACTION = Object.freeze({
  id: 'dsfa-keep-current',
  p: 'low',
  t: '',
  d: '',
  r: 'Art. 35 Abs. 11',
  tKey: 'gdpr.action.keepDpiaT',
  dKey: 'gdpr.action.keepDpiaD',
});

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/**
 * Derive checkpoints and recommendations from answers and score breakdown.
 *
 * @param {Record<string, any>} answers flat, migrated GDPR answers
 * @param {{impactFlags?: string[], dpia?: {status?: string}}|null} breakdown result of
 *   generateScoreBreakdown for the same answers
 * @param {{strict?: boolean}} [options] passed to getApplicableActions
 * @returns {{
 *   status: string,
 *   flags: Set<string>,
 *   actionFlags: Set<string>,
 *   checkpoints: string[],
 *   actions: object[],
 *   dsfa: null|{state:string, yes:number, total:number},
 * }}
 */
export function deriveGdprFindings(answers = {}, breakdown = null, options = {}) {
  const a = answers || {};
  const status = breakdown?.dpia?.status || 'not-required';
  // Flags with a colon are per-position details (e.g. "dsfa-muss-list:dsk-11"), not rule inputs.
  const flags = new Set(
    (Array.isArray(breakdown?.impactFlags) ? breakdown.impactFlags : []).filter(
      (f) => typeof f === 'string' && !f.includes(':'),
    ),
  );
  const actionFlags = new Set(flags);
  if (status === 'required') actionFlags.add('dsfa-required');
  if (status === 'presumed-required') actionFlags.add('dsfa-presumed-required');

  const dsfa = gdprDsfaState(status, a);
  const present = dsfa?.state === 'present';

  let checkpoints = [];
  if (status !== 'not-applicable') {
    checkpoints = [...flags].filter(
      (f) => f !== 'gdpr-not-applicable' && gdprCheckpointLabelKey(f),
    );
    if (status === 'required' && !checkpoints.includes('dsfa-required'))
      checkpoints.push('dsfa-required');
    if (present) checkpoints = checkpoints.filter((f) => f !== 'dsfa-required');
  }

  let actions = [];
  try {
    actions = getApplicableActions(a, actionFlags, options) || [];
  } catch (err) {
    if (options?.strict) throw err;
    console.warn('[gdpr findings] action rules failed:', err);
    actions = [];
  }
  if (present) {
    let kept = false;
    actions = actions
      .map((x) => (DSFA_CONDUCT_ACTIONS.has(x?.tKey) ? GDPR_KEEP_DPIA_ACTION : x))
      .filter((x) => {
        if (x !== GDPR_KEEP_DPIA_ACTION) return true;
        if (kept) return false;
        kept = true;
        return true;
      })
      .map((x, i) => ({ x, i }))
      .sort((l, r) => (PRIORITY_ORDER[l.x.p] ?? 99) - (PRIORITY_ORDER[r.x.p] ?? 99) || l.i - r.i)
      .map(({ x }) => x);
  }

  return { status, flags, actionFlags, checkpoints, actions, dsfa };
}
