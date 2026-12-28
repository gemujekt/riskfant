/**
 * From which day the obligations of Chapter III apply to an assessed high-risk system. The day
 * depends on the recorded high-risk basis: Annex III or Annex I, Section A (Art. 113(c)). For
 * products under Annex I, Section B, Chapter III does not apply directly (Art. 2(2)).
 */
import { isSectionBOnlyHighRisk } from '@riskfant/domain-core/eu-ai-act';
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
  SCOPE_OPEN_BASIS,
  SCOPE_OPEN_GROUPS,
  SCOPE_OPEN_LABELS,
  SCOPE_OPEN_NOTE_DE,
  SCOPE_OPEN_NOTE_EN,
  SCOPE_OPEN_STATUS,
} from './section-b-scope.js';
import {
  DESIGN_CHANGE_LABELS,
  DESIGN_CHANGE_STATUS,
  PUBLIC_AUTHORITY_DATE,
  TRANSITION_BASIS,
  transitionNotes,
} from './transition-rule.js';

/** Start dates of Chapter III (Art. 113(c)). Neither binds a system under the transition rule. */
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

/** True while the system is high-risk only under Annex I, Section B (Art. 2(2)). */
export const isSectionBOnly = (aiactSlice) =>
  aiactSlice?.highRisk === true &&
  isSectionBOnlyHighRisk({ ...aiactSlice.flowchart, ...aiactSlice });

/** Groups of the slice, given as ids, catalogue entries or a set. */
const hasGroup = (aiactSlice, id) =>
  [...(aiactSlice?.obligations || aiactSlice?.flowchart?.obligations || [])].some(
    (entry) => (entry?.id ?? entry) === id,
  );

/**
 * High-risk start dates the system falls under, the earliest first. The impact assessment under
 * Art. 27 is assigned for uses under Annex III only, so its group stands for Annex III as well.
 */
function startDatesOf(aiactSlice) {
  const { annexIII, annexI } = resolveHighRiskStart(aiactSlice);
  const usedUnderAnnexIII =
    annexIII || (annexI && hasGroup(aiactSlice, 'fundamentalRightsImpactAssessment'));
  return [
    usedUnderAnnexIII ? AI_ACT_ANNEX_III_AMENDED_BASELINE.date : null,
    annexI?.date ?? null,
  ].filter(Boolean);
}

/** True when the system falls under both start dates of Chapter III. */
export const fallsUnderBothAnnexes = (aiactSlice) => startDatesOf(aiactSlice).length > 1;

/**
 * Transition rule of Art. 111(2): start date of Chapter III that does not bind the assessed system,
 * because a first unit of its type and model was placed on the market or put into service before it
 * and no significant design change is recorded. A system under both annexes is a legacy system only
 * if that unit predates the earlier date, so the earlier one counts. Null when the rule does not apply.
 * @param {object} aiactSlice - getState('aiact')
 * @returns {string|null} YYYY-MM-DD
 */
export function transitionStartDate(aiactSlice = {}) {
  const facts =
    aiactSlice?.assessmentFacts?.regulatoryContext ??
    aiactSlice?.flowchart?.assessmentFacts?.regulatoryContext;
  if (
    aiactSlice?.highRisk !== true ||
    !Array.isArray(facts) ||
    !facts.includes('article111LegacyTypeModel') ||
    facts.includes('significantDesignChange')
  ) {
    return null;
  }
  return startDatesOf(aiactSlice)[0] ?? null;
}

/** Deadline of the calendar replaced by a state that names no start date. */
const withoutStartDate = (info, state) => ({
  ...info,
  ...state,
  key: state.status,
  date: null,
  statusLabelEn: state.labelEn,
  statusLabelDe: state.labelDe,
  scope: [],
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
});

/**
 * Deadline of an obligation group for the assessed system: the entry of the norm calendar or a state
 * in its place, "only after a significant design change" under the transition rule and "applicability
 * open" for Art. 4 and Art. 50 of a system under Annex I, Section B only. The one place that applies
 * the two rules to obligations; `transition.startDate` and `scopeOpen.startDate` keep the replaced date.
 * @param {object} obligation - catalogue entry
 * @param {object} aiactSlice - getState('aiact')
 * @param {object} [options] - as for enrichAiActObligationDeadline()
 */
export function enrichAssessedObligationDeadline(obligation, aiactSlice = {}, options = {}) {
  const enriched = enrichAiActObligationDeadline(obligation, aiactSlice, options);
  const info = enriched?.deadlineInfo;
  if (SCOPE_OPEN_GROUPS.has(obligation?.id) && isSectionBOnly(aiactSlice)) {
    return withAiActDeadlineInfo(
      obligation,
      withoutStartDate(info, {
        ...SCOPE_OPEN_LABELS,
        ...SCOPE_OPEN_BASIS,
        status: SCOPE_OPEN_STATUS,
        reviewStatus: 'applicability-open',
        review: {
          reason: SCOPE_OPEN_NOTE_EN,
          reasonDe: SCOPE_OPEN_NOTE_DE,
          owner: 'legal-product-review',
        },
        scopeOpen: { startDate: resolveAiActOperativeApplicationDate(info) },
      }),
    );
  }
  const startDate = transitionStartDate(aiactSlice);
  if (!startDate || !CHAPTER_III_START_DATES.includes(resolveAiActOperativeApplicationDate(info)))
    return enriched;
  const bothAnnexes = fallsUnderBothAnnexes(aiactSlice);
  return withAiActDeadlineInfo(
    obligation,
    withoutStartDate(info, {
      ...DESIGN_CHANGE_LABELS,
      ...TRANSITION_BASIS,
      status: DESIGN_CHANGE_STATUS,
      reviewStatus: bothAnnexes ? 'case-specific-legal-review-required' : '',
      review: {
        reason: transitionNotes('en', { bothAnnexes }),
        reasonDe: transitionNotes('de', { bothAnnexes }),
        owner: bothAnnexes ? 'legal-product-review' : 'assessment-owner',
      },
      transition: {
        startDate,
        // The date of the provision itself: confirmations are stored with it.
        provisionDate: resolveAiActOperativeApplicationDate(info),
        bothAnnexes,
        publicAuthoritiesBy: PUBLIC_AUTHORITY_DATE,
      },
    }),
  );
}

/**
 * Start of the fundamental rights impact assessment (Art. 27 covers Annex III systems only).
 * `designChangeOnly`: the transition rule replaces the date for the assessed system.
 * @param {string} [asOfDate] - YYYY-MM-DD, defaults to today's Brussels calendar day
 * @param {object} [aiactSlice] - getState('aiact')
 */
export function resolveFriaStart(asOfDate = toEuAiActLegalCalendarDate(), aiactSlice = {}) {
  const entry = start(AI_ACT_ANNEX_III_AMENDED_BASELINE, asOfDate);
  const designChangeOnly = transitionStartDate(aiactSlice) !== null;
  return { ...entry, applies: entry.applies && !designChangeOnly, designChangeOnly };
}
