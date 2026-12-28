/**
 * @file DSGVO Risk Scoring (WP248) - SPA bridge
 * @module src/services/scoring
 * @description
 * BRIDGE. The stateless WP248 / DPIA obligation check business
 * logic lives in the headless, isomorphic domain core
 * (@riskfant/domain-core/scoring). This file is the SPA ADAPTER. It:
 *
 *   1. owns the legal-fact tables PHYSICALLY (they stay under src/data/dsgvo/)
 *      and INSTALLS them into the core once at load via installDsgvoScoringData;
 *   2. PRE-BINDS the runtime gate `mussListe: isDsfaMussListeEnabled()` (which
 *      reads the `__RKF_DSFA_MUSS_LISTE__` build define / global - kept out of
 *      the global-free core) and a system `clock` onto generateScoreBreakdown /
 *      determineDpiaStatus, so every existing caller keeps the SAME signature
 *      (`generateScoreBreakdown(answers, industryCode)`,
 *      `determineDpiaStatus(score, flags, criteria, answers)`).
 *
 * Numeric WP248 results stay aligned with the core. The Art. 35(4) layer also
 * carries explicit checklist-completeness and jurisdiction evidence, with the
 * gate defaulting ON.
 *
 * Pure re-export surface - the DSGVO scoring heuristic, the Art. 35
 * decision hierarchy and the threshold rationale are documented in the core
 * module. Do NOT add logic here. Fix the core, rebuild, compare.
 */

import {
  WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  ART35_HARD_TRIGGERS,
  INDUSTRY_WEIGHT_MODS,
} from '../data/dsgvo/wp248-criteria.js';
import { SEC_META } from '../data/dsgvo/sections.js';
import { SECTIONS } from '../data/dsgvo/questions.js';
import { applicableMussListe, mussListeReviewState } from '../data/dsgvo/muss-liste.js';
import { openDpiaFacts } from '../data/dsgvo/dpia-facts.js';
import { flagAppliesToRole } from '../data/dsgvo/duty-roles.js';
import { nationalDpoDuty } from '../data/dsgvo/national-dpo-duty.js';
import { isDsfaMussListeEnabled } from '../core/dsfa-muss-liste-flag.js';
import { flattenGdprSectionAnswers } from '../core/dsgvo-state.js';
import {
  installDsgvoScoringData,
  installMussListeDefault,
  generateScoreBreakdown as coreGenerateScoreBreakdown,
  determineDpiaStatus as coreDetermineDpiaStatus,
} from '@riskfant/domain-core/scoring';

// Install the legal-fact tables from src/data/dsgvo/* into the core once; the
// core never imports SPA data.
installDsgvoScoringData({
  WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  ART35_HARD_TRIGGERS,
  INDUSTRY_WEIGHT_MODS,
  SECTIONS,
  SEC_META,
  applicableMussListe,
  mussListeReviewState,
  openDpiaFacts,
  flagAppliesToRole,
  nationalDpoDuty,
});

// Bind the Art. 35(4) list runtime opt-out as the core's DEFAULT gate, so that callers
// which derive from generateScoreBreakdown WITHOUT an explicit { mussListe } option
// - notably the DSGVO information-graph - honour the
// __RKF_DSFA_MUSS_LISTE__ opt-out, not only the explicitly-bound scoring wrappers
// below. The explicit binds stay for the scoring surface.
installMussListeDefault(isDsfaMussListeEnabled);

/**
 * Generate a comprehensive GDPR assessment breakdown. SPA wrapper that pre-binds
 * the Art. 35(4) list runtime gate (`mussListe: isDsfaMussListeEnabled()`) while
 * keeping the `(answers, industryCode)` signature. An explicit `options`
 * argument (e.g. a frozen clock) is merged but the gate stays bound unless the
 * caller overrides it.
 *
 * @param {Record<string,any>} answers
 * @param {string} [industryCode='none']
 * @param {{ mussListe?: boolean, clock?: () => Date }} [options]
 */
export function generateScoreBreakdown(answers, industryCode = 'none', options = {}) {
  return coreGenerateScoreBreakdown(answers, industryCode, {
    mussListe: isDsfaMussListeEnabled(),
    ...options,
  });
}

/**
 * Determine DPIA requirement status. SPA wrapper that pre-binds the
 * Art. 35(4) list runtime gate while keeping the
 * `(wp248Score, flags, criteria, answers)` signature.
 *
 * @param {number} wp248Score
 * @param {Set<string>} [flags]
 * @param {Set<string>} [criteria]
 * @param {Record<string,any>} [answers]
 * @param {{ mussListe?: boolean }} [options]
 */
export function determineDpiaStatus(
  wp248Score,
  flags = new Set(),
  criteria = new Set(),
  answers = {},
  options = {},
) {
  return coreDetermineDpiaStatus(wp248Score, flags, criteria, answers, {
    mussListe: isDsfaMussListeEnabled(),
    ...options,
  });
}

// The remaining surface needs no runtime pre-binding - re-export it straight from
// the core so every existing importer keeps working against the same names.
export {
  resolveIndustryCode,
  calculateWP248Score,
  calculateSectionScore,
  getRiskLevel,
  getTrafficLight,
  getProcessingTrafficLight,
  getProcessingRiskLevel,
  calculateOverallScore,
  formatDpiaStatus,
  validateScoringInput,
} from '@riskfant/domain-core/scoring';

/**
 * A GDPR state for a file that other tools read (full export, status file): the risk level is always
 * the one its answers give now, so no reader takes an outdated "low" for the result.
 */
export function withPresentGdprRiskLevel(gdpr) {
  if (!gdpr?.riskLevel) return gdpr;
  const answers = flattenGdprSectionAnswers(gdpr.sectionAnswers);
  if (!Object.keys(answers).length) return gdpr;
  return { ...gdpr, riskLevel: generateScoreBreakdown(answers).effectiveRiskLevel };
}

/**
 * A GDPR state for a file the application reads back (project file, package) and for its own reports.
 * A stored risk level is replaced by the present one. The level frozen at a completion stays: compared
 * with the present one it shows that changed rules give another result, which is still to be confirmed.
 */
export function withCurrentGdprRiskLevel(gdpr) {
  return gdpr?.finalizedAt ? gdpr : withPresentGdprRiskLevel(gdpr);
}
