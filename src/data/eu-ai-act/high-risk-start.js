/**
 * From which day the obligations of Chapter III apply to an assessed high-risk system. The day
 * depends on the recorded high-risk basis: Annex III or Annex I, Section A (Art. 113(c)). For
 * products under Annex I, Section B, Chapter III does not apply directly (Art. 2(2)).
 */
import { resolveClassificationContext } from './classification-context.js';
import { toEuAiActLegalCalendarDate } from './legal-date.js';
import { AI_ACT_ANNEX_I_AMENDED_BASELINE, AI_ACT_ANNEX_III_AMENDED_BASELINE } from './norm-calendar.js';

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

/** Start of the fundamental rights impact assessment (Art. 27 covers Annex III systems only). */
export function resolveFriaStart(asOfDate = toEuAiActLegalCalendarDate()) {
  return start(AI_ACT_ANNEX_III_AMENDED_BASELINE, asOfDate);
}
