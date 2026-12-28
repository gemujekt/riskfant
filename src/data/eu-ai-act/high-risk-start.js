/**
 * From which day the obligations of Chapter III apply to an assessed high-risk system. The day
 * depends on the recorded high-risk basis: Annex III or Annex I, Section A (Art. 113(c)). For
 * products under Annex I, Section B, Chapter III does not apply directly (Art. 2(2)).
 */
import { resolveClassificationContext } from './classification-context.js';
import { toEuAiActLegalCalendarDate } from './legal-date.js';
import {
  AI_ACT_ANNEX_I_AMENDED_BASELINE,
  AI_ACT_ANNEX_III_AMENDED_BASELINE,
  AI_ACT_BINDING_LEVEL,
  AI_ACT_LEGAL_LAYER,
  enrichAiActObligationDeadline,
  resolveAiActOperativeApplicationDate,
  withAiActDeadlineInfo,
} from './norm-calendar.js';
import {
  DESIGN_CHANGE_LABELS,
  DESIGN_CHANGE_STATUS,
  PUBLIC_AUTHORITY_DATE,
  PUBLIC_AUTHORITY_NOTE_DE,
  PUBLIC_AUTHORITY_NOTE_EN,
  TRANSITION_BASIS,
} from './transition-rule.js';

/** Start dates of Chapter III (Art. 113(c)). None of them binds a system under the transition rule. */
const CHAPTER_III_START_DATES = [
  AI_ACT_ANNEX_III_AMENDED_BASELINE.date,
  AI_ACT_ANNEX_I_AMENDED_BASELINE.date,
];

function start(baseline, asOfDate) {
  return {
    date: baseline.date,
    labelEn: baseline.labelEn,
    labelDe: baseline.labelDe,
    applies: asOfDate >= baseline.date,
  };
}

/**
 * @param {object} aiactSlice - getState('aiact')
 * @param {string} [asOfDate] - YYYY-MM-DD, defaults to today's Brussels calendar day
 * @returns {{ annexIII: object|null, annexI: object|null, sectionBOnly: boolean }}
 */
export function resolveHighRiskStart(aiactSlice = {}, asOfDate = toEuAiActLegalCalendarDate()) {
  const recorded = aiactSlice?.highRiskBasis ?? aiactSlice?.flowchart?.highRiskBasis ?? [];
  const basis = (Array.isArray(recorded) ? recorded : []).map(String);
  const context = basis.length ? null : resolveClassificationContext(aiactSlice);
  const annexIII = context
    ? context.annexIIIAreas.length > 0
    : basis.some((entry) => /\bAnnex III\b/.test(entry));
  const sectionA = context
    ? context.annexIContext.annexISectionA.length > 0
    : basis.some((entry) => /\bAnnex I, Section A\b/.test(entry));
  const sectionB = context
    ? context.annexIContext.annexISectionB.length > 0
    : basis.some((entry) => /\bAnnex I, Section B\b/.test(entry));
  return {
    annexIII: annexIII ? start(AI_ACT_ANNEX_III_AMENDED_BASELINE, asOfDate) : null,
    annexI: sectionA ? start(AI_ACT_ANNEX_I_AMENDED_BASELINE, asOfDate) : null,
    sectionBOnly: sectionB && !sectionA && !annexIII,
  };
}

/**
 * Transition rule of Art. 111(2): start dates of Chapter III that do not bind the assessed system,
 * because a first unit of its type and model was placed on the market or put into service before
 * them and no significant design change is recorded. Empty when the rule does not apply.
 * @param {object} aiactSlice - getState('aiact')
 * @returns {string[]} YYYY-MM-DD
 */
export function transitionStartDates(aiactSlice = {}) {
  const facts =
    aiactSlice?.assessmentFacts?.regulatoryContext ??
    aiactSlice?.flowchart?.assessmentFacts?.regulatoryContext;
  if (
    aiactSlice?.highRisk !== true ||
    !Array.isArray(facts) ||
    !facts.includes('article111LegacyTypeModel') ||
    facts.includes('significantDesignChange')
  ) {
    return [];
  }
  const { annexIII, annexI } = resolveHighRiskStart(aiactSlice);
  return [annexIII, annexI].filter(Boolean).map((entry) => entry.date);
}

/**
 * Deadline of an obligation group for the assessed system: the entry of the norm calendar or, where
 * the transition rule replaces its start date, the state "only after a significant design change".
 * The one place that applies the rule to obligations; `transition.startDates` keeps the replaced
 * dates, the earliest first.
 * @param {object} obligation - catalogue entry
 * @param {object} aiactSlice - getState('aiact')
 * @param {object} [options] - as for enrichAiActObligationDeadline()
 */
export function enrichAssessedObligationDeadline(obligation, aiactSlice = {}, options = {}) {
  const enriched = enrichAiActObligationDeadline(obligation, aiactSlice, options);
  const info = enriched?.deadlineInfo;
  if (
    !transitionStartDates(aiactSlice).length ||
    !CHAPTER_III_START_DATES.includes(resolveAiActOperativeApplicationDate(info))
  ) {
    return enriched;
  }
  const dates = info.dualStatutoryBaselines.length
    ? info.dualStatutoryBaselines.map((baseline) => baseline.date)
    : [info.date];
  return withAiActDeadlineInfo(obligation, {
    ...info,
    ...DESIGN_CHANGE_LABELS,
    ...TRANSITION_BASIS,
    key: DESIGN_CHANGE_STATUS,
    date: null,
    status: DESIGN_CHANGE_STATUS,
    statusLabelEn: DESIGN_CHANGE_LABELS.labelEn,
    statusLabelDe: DESIGN_CHANGE_LABELS.labelDe,
    scope: [],
    reviewStatus: '',
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    activeLegalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    statutoryBaseline: null,
    dualStatutoryBaselines: [],
    applicableFrom: null,
    isLegallyEffective: false,
    isApplicable: false,
    operativeDeadline: null,
    operativeDeadlineDate: null,
    legalLayers: {},
    review: {
      reason: PUBLIC_AUTHORITY_NOTE_EN,
      reasonDe: PUBLIC_AUTHORITY_NOTE_DE,
      owner: 'assessment-owner',
    },
    transition: {
      startDates: dates.sort(),
      publicAuthoritiesBy: PUBLIC_AUTHORITY_DATE,
    },
  });
}

/**
 * Start of the fundamental rights impact assessment (Art. 27 covers Annex III systems only).
 * `designChangeOnly`: the transition rule replaces the date for the assessed system.
 * @param {string} [asOfDate] - YYYY-MM-DD, defaults to today's Brussels calendar day
 * @param {object} [aiactSlice] - getState('aiact')
 */
export function resolveFriaStart(asOfDate = toEuAiActLegalCalendarDate(), aiactSlice = {}) {
  const entry = start(AI_ACT_ANNEX_III_AMENDED_BASELINE, asOfDate);
  const designChangeOnly = transitionStartDates(aiactSlice).length > 0;
  return { ...entry, applies: entry.applies && !designChangeOnly, designChangeOnly };
}
