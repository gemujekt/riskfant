/**
 * @file GDPR Calculation Logic - SPA bridge
 * @module src/services/gdpr-calc
 * @description
 * BRIDGE. The stateless GDPR compliance calculation logic
 * (completeness, weighted compliance score, risk-level determination, input validation) lives in the
 * headless, isomorphic domain core (@riskfant/domain-core/gdpr). This file is the SPA
 * ADAPTER. It:
 *
 *   1. owns the DSGVO data tables PHYSICALLY (they stay under src/data/dsgvo/)
 *      and INSTALLS them into the core once at load via installGdprData -
 *      SEC_META and isUnsafeThirdCountryTransfer (SECTIONS/WP248/ACTIONS and
 *      getApplicableActions are also installed for the shared bundle used by the
 *      graph projection);
 *   2. imports ./scoring.js for its side effect (which installs the WP248 legal
 *      tables into @riskfant/domain-core/scoring), because the gdpr core reads the
 *      visible answers from that scoring context;
 *   3. provides the texts of a recommendation in the requested language by its fixed key.
 *
 * Public functions keep their SPA signatures - no ctx/data reaches callers.
 * Numeric results match the core exactly. Checkpoints and recommendations come from
 * export/gdpr-findings.js only.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare.
 *
 * @example
 * const completeness = getSectionCompleteness('scope', answers, questions);
 * const overall = getOverallCompleteness(answers, allSections);
 * console.log(`${overall.percentage}% complete`);
 */

import { SEC_META } from '../data/dsgvo/sections.js';
import { SECTIONS, isUnsafeThirdCountryTransfer } from '../data/dsgvo/questions.js';
import { WP248 } from '../data/dsgvo/wp248-criteria.js';
import { ACTIONS, actionI18nKey, getApplicableActions } from '../data/dsgvo/actions.js';
import { localizeDsgvoArticleRef } from '../data/dsgvo/article-ref-i18n.js';
import { tFor } from '../core/i18n.js';
import deTexts from '../i18n/de.js';
import enTexts from '../i18n/en.js';
import { installGdprData } from '@riskfant/domain-core/gdpr';
// Side-effect import: scoring.js installs the WP248 legal tables into the core's
// scoring context, which the gdpr core uses.
import './scoring.js';

export {
  getSectionCompleteness,
  getOverallCompleteness,
  calculateComplianceScore,
  determineRiskLevel,
  validateCalculationInput,
  formatCompletenessSummary,
} from '@riskfant/domain-core/gdpr';

// The interface dictionary wins; the shipped texts cover callers that have not loaded it. The German
// title in the data is never returned for another language.
const ACTION_TEXTS = { de: deTexts, en: enTexts };
function actionText(action, suffix, lang) {
  const key = actionI18nKey(action, suffix);
  const text = tFor(key, lang);
  return text && text !== key ? text : ACTION_TEXTS[lang]?.[key] || '';
}

/**
 * A recommendation of deriveGdprFindings as plain data in the requested language.
 * @returns {{priority:string, title:string, description:string, reference:string}}
 */
export function localizedGdprAction(action, language) {
  const lang = language === 'en' ? 'en' : 'de';
  return {
    priority: action.p,
    title: actionText(action, 't', lang),
    description: actionText(action, 'd', lang),
    reference: localizeDsgvoArticleRef(action.r || '', lang),
  };
}

// Install the GDPR data tables + pure helpers from src/data/dsgvo/* into the
// core once; the core never imports SPA data files directly.
installGdprData({
  SEC_META,
  SECTIONS,
  WP248,
  ACTIONS,
  getApplicableActions,
  isUnsafeThirdCountryTransfer,
});
