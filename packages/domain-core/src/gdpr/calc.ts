/**
 * @file gdpr/calc.ts — GDPR compliance calculation logic.
 *
 * Stateless business logic for GDPR completeness, weighted compliance scoring,
 * risk-level determination and input validation. These functions compute the
 * metrics the live report and every export consume. Flags, checkpoints and
 * recommendations come from the scoring context and src/export/gdpr-findings.js.
 *
 * WEIGHTING MODEL — regulatory rationale:
 *   Section weighting defaults to equal weighting (1/N) — the most conservative
 *   choice; no section is systematically under-weighted. Industry-specific
 *   weighting is possible via the `sectionWeights` argument of
 *   {@link calculateComplianceScore}.
 *
 *   Compliance-score thresholds (in {@link determineRiskLevel}): no answers →
 *   'not-evaluated'; < 50 % → 'high'; < 75 % → 'medium'; ≥ 75 % → 'low'
 *   (ISO 27001 maturity orientation). Certain answer combinations escalate the
 *   risk regardless of score.
 *
 * DATA INJECTION, per the isomorphism contract: two SPA/data couplings
 *   - SEC_META (src/data/dsgvo/sections.js)
 *   - isUnsafeThirdCountryTransfer (src/data/dsgvo/questions.js)
 * stay PHYSICAL in src/data/dsgvo/. The core never imports them (that would
 * couple core → SPA data). The adapter/bridge INSTALLS them once via
 * {@link installGdprData}; the core reads the installed bundle.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { visibleAnswers } from '../scoring/index.js';
import { getGdprData } from './data.js';

type AnswerMap = Record<string, any>;

/** A DSGVO question definition (the subset this module reads). */
interface GdprQuestion {
  id: string;
  condition?: (answers: AnswerMap) => boolean;
  impact?: Record<string, any>;
}

/** Per-section completeness metrics. */
export interface SectionCompleteness {
  sectionId: string;
  total: number;
  answered: number;
  percentage: number;
  isVisible: boolean;
}

/** Aggregated completeness across all sections. */
export interface OverallCompleteness {
  totalQuestions: number;
  answeredQuestions: number;
  percentage: number;
  bySection: SectionCompleteness[];
}

// ─── Section Completeness ─────────────────────────────────────────────────────

/**
 * Calculate completeness metrics for a single DSGVO section. Filters by section
 * ID prefix and respects conditional visibility.
 */
export function getSectionCompleteness(
  sectionId: string,
  answers: AnswerMap,
  allQuestions: GdprQuestion[] = [],
): SectionCompleteness {
  answers = visibleAnswers(answers, [{ key: sectionId, questions: allQuestions }]);
  const sectionQuestions = allQuestions.filter((q) => {
    // Match by section prefix.
    if (!q.id.startsWith(sectionId + '-') && q.id !== sectionId) return false;
    // Respect conditional visibility.
    if (typeof q.condition === 'function') return q.condition(answers);
    return true;
  });

  const total = sectionQuestions.length;
  const answered = sectionQuestions.filter(
    (q) => answers[q.id] != null && answers[q.id] !== '',
  ).length;

  return {
    sectionId,
    total,
    answered,
    percentage: total > 0 ? Math.round((answered / total) * 100) : 0,
    isVisible: total > 0,
  };
}

// ─── Overall Completeness ─────────────────────────────────────────────────────

/**
 * Aggregate completeness metrics across all DSGVO sections (the installed
 * SEC_META section keys define the set).
 */
export function getOverallCompleteness(
  answers: AnswerMap,
  allSections: GdprQuestion[] = [],
): OverallCompleteness {
  const sectionIds = Object.keys(getGdprData().SEC_META);
  const bySection = sectionIds.map((sectionId) =>
    getSectionCompleteness(sectionId, answers, allSections),
  );

  const totalQuestions = bySection.reduce((sum, s) => sum + s.total, 0);
  const answeredQuestions = bySection.reduce((sum, s) => sum + s.answered, 0);

  return {
    totalQuestions,
    answeredQuestions,
    percentage: totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0,
    bySection,
  };
}

// ─── Weighted Compliance Score ────────────────────────────────────────────────

/**
 * Calculate a weighted compliance score (0–100) across all sections.
 *
 * When called without `allQuestions`, every section returns 0 questions found
 * and therefore 0 % completion — the function correctly returns 0. Callers who
 * want real section scores must pass the full question list. This is deliberate:
 * the function is pure / stateless and does not import question data itself.
 */
export function calculateComplianceScore(
  answers: AnswerMap,
  sectionWeights: Record<string, number> = {},
  allQuestions: GdprQuestion[] = [],
): number {
  const sectionIds = Object.keys(getGdprData().SEC_META);
  const defaultWeight = 1 / sectionIds.length;

  let weightedSum = 0;
  let totalWeight = 0;

  sectionIds.forEach((sectionId) => {
    const completeness = getSectionCompleteness(sectionId, answers, allQuestions);
    const sectionWeight = sectionWeights[sectionId] ?? defaultWeight;

    weightedSum += completeness.percentage * sectionWeight;
    totalWeight += sectionWeight;
  });

  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
}

// ─── Risk Level ───────────────────────────────────────────────────────────────

function hasAssessmentInput(answers: AnswerMap): boolean {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return false;
  return Object.values(answers).some((value) => {
    if (Array.isArray(value)) {
      return value.some((item) => item != null && String(item).trim() !== '');
    }
    return value != null && String(value).trim() !== '';
  });
}

/**
 * Determine the overall risk level from answer patterns and compliance score.
 *
 * Score thresholds: no answers → 'not-evaluated'; < 50 % → 'high'; < 75 % →
 * 'medium'; ≥ 75 % → 'low'. Escalation overrides: Art. 9 special categories +
 * Art. 22 automated decisions → high; Art. 10 criminal data → high;
 * third-country transfer without a valid instrument → high.
 */
export function determineRiskLevel(
  answers: AnswerMap,
  complianceScore: number,
): 'not-evaluated' | 'low' | 'medium' | 'high' {
  if (!hasAssessmentInput(answers)) {
    return 'not-evaluated';
  }

  let riskLevel: 'low' | 'medium' | 'high' = 'low';

  if (complianceScore < 50) {
    riskLevel = 'high';
  } else if (complianceScore < 75) {
    riskLevel = 'medium';
  }

  // Escalation: Art. 9 special categories + Art. 22 automated decisions
  // (including the third-party-score constellation, EuGH C-634/21).
  if (answers['daten-1'] === 'yes' && (answers['rechte-4'] === 'yes' || answers['rechte-4c'] === 'yes')) {
    riskLevel = 'high';
  }
  // Escalation: criminal/offence data (Art. 10).
  if (answers['daten-2'] === 'yes') {
    riskLevel = 'high';
  }
  // Escalation: third-country transfer without a valid transfer instrument.
  // Uses the typed installed helper (NOT a naive 'yes' compare on avv-3).
  if (getGdprData().isUnsafeThirdCountryTransfer(answers)) {
    riskLevel = 'high';
  }

  return riskLevel;
}

// ─── Input Validation ─────────────────────────────────────────────────────────

/**
 * Validate that calculation inputs are well-formed. Returns `{ valid, errors }`
 * for consistency with `validateScoringInput()` in the scoring context.
 */
export function validateCalculationInput(answers: AnswerMap): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    errors.push('answers muss ein Objekt sein');
    return { valid: false, errors };
  }

  Object.entries(answers).forEach(([key, value]) => {
    if (typeof key !== 'string') {
      errors.push(`Frage-ID muss ein String sein, erhalten: ${typeof key}`);
    }
    if (value !== null && value !== undefined && typeof value !== 'string' && !Array.isArray(value)) {
      errors.push(`Antwort für "${key}" muss String, Array oder null sein`);
    }
  });

  return { valid: errors.length === 0, errors };
}

// ─── Formatting ───────────────────────────────────────────────────────────────

/**
 * Format a human-readable completeness summary string, e.g.
 * "12 von 45 Fragen beantwortet (27%)".
 */
export function formatCompletenessSummary(completeness: {
  answeredQuestions: number;
  totalQuestions: number;
  percentage: number;
}): string {
  const { answeredQuestions, totalQuestions, percentage } = completeness;
  return `${answeredQuestions} von ${totalQuestions} Fragen beantwortet (${percentage}%)`;
}
