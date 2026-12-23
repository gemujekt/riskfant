/**
 * @file DSGVO Data Module Index
 * @module src/data/dsgvo
 * @description
 * Central export point for all DSGVO assessment data modules.
 * Provides unified access to questionnaire, legal bases, WP248 criteria,
 * article references, and compliance actions.
 *
 * Modules:
 * - sections: Section metadata (10 GDPR assessment areas)
 * - legal-bases: Art. 6 legal bases for lawful processing
 * - wp248-criteria: WP29/EDPB WP248 DPIA risk criteria
 * - questions: Full questionnaire with 62 assessment questions
 * - articles: Multilingual GDPR article reference database
 * - actions: Compliance recommendation rules
 */

import { SEC_META, secTitle, secTag } from './sections.js';
import { LEGAL_BASES, lbLabel } from './legal-bases.js';
import {
  WP248,
  WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  INDUSTRY_WEIGHT_MODS,
  ART35_HARD_TRIGGERS,
  wpLabel,
  calculateWP248Score,
  getDPIAStatus
} from './wp248-criteria.js';
import {
  SECTIONS,
  ART9_EXCEPTION_VALUES_VALID,
  hasValidArt9Exception,
  qText,
  qHelp,
  secIntro,
  optLabel
} from './questions.js';
import {
  ARTICLE_DB,
  getArticleTitle,
  getArticleDescription,
  getArticleUrl
} from './articles.js';
import {
  getDsgvoArticleInfo,
  normalizeArticleKey
} from './article-info.js';
import {
  ACTIONS,
  actTitle,
  actDesc,
  getApplicableActions
} from './actions.js';

// Export section metadata
export { SEC_META, secTitle, secTag };

// Export legal bases
export { LEGAL_BASES, lbLabel };

// Export WP248 criteria and utilities
export {
  WP248,
  WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  INDUSTRY_WEIGHT_MODS,
  ART35_HARD_TRIGGERS,
  wpLabel,
  calculateWP248Score,
  getDPIAStatus
};

// Export questionnaire sections and questions
export {
  SECTIONS,
  ART9_EXCEPTION_VALUES_VALID,
  hasValidArt9Exception,
  qText,
  qHelp,
  secIntro,
  optLabel
};

// Export article reference database
export {
  ARTICLE_DB,
  getArticleTitle,
  getArticleDescription,
  getArticleUrl
};

export {
  getDsgvoArticleInfo,
  normalizeArticleKey
};

// Export compliance actions
export {
  ACTIONS,
  actTitle,
  actDesc,
  getApplicableActions
};

/**
 * Get metadata for a specific section
 * @param {string} sectionKey - Section key (e.g., 'scope', 'daten')
 * @returns {Object|null} Section metadata object or null
 */
export function getSectionMeta(sectionKey) {
  return SECTIONS.find(s => s.key === sectionKey) || null;
}

/**
 * Get all questions for a specific section
 * @param {string} sectionKey - Section key
 * @returns {Array} Questions array or empty array
 */
export function getSectionQuestions(sectionKey) {
  const section = getSectionMeta(sectionKey);
  return section?.questions || [];
}

/**
 * Get a specific question by ID
 * @param {string} questionId - Question ID (e.g., 'scope-1')
 * @returns {Object|null} Question object or null
 */
export function getQuestion(questionId) {
  for (const section of SECTIONS) {
    const question = section.questions.find(q => q.id === questionId);
    if (question) return question;
  }
  return null;
}

/**
 * Get question by section and index
 * @param {string} sectionKey - Section key
 * @param {number} questionIndex - 0-based question index within section
 * @returns {Object|null} Question object or null
 */
export function getQuestionByIndex(sectionKey, questionIndex) {
  const questions = getSectionQuestions(sectionKey);
  return questions[questionIndex] || null;
}

/**
 * Count total questions across all sections
 * @returns {number} Total question count
 */
export function getTotalQuestionCount() {
  return SECTIONS.reduce((total, section) => total + section.questions.length, 0);
}

/**
 * Check if a legal base is available
 * @param {string} legalBaseId - Legal base ID
 * @returns {boolean} True if legal base exists
 */
export function hasLegalBase(legalBaseId) {
  return LEGAL_BASES.some(lb => lb.id === legalBaseId);
}

/**
 * Check if a WP248 criterion exists
 * @param {string} criterionId - Criterion ID (e.g., 'C1', 'C2')
 * @returns {boolean} True if criterion exists
 */
export function hasWP248Criterion(criterionId) {
  return WP248.some(c => c.id === criterionId);
}

/**
 * Get legal base by ID
 * @param {string} legalBaseId - Legal base ID
 * @returns {Object|null} Legal base object or null
 */
export function getLegalBase(legalBaseId) {
  return LEGAL_BASES.find(lb => lb.id === legalBaseId) || null;
}

/**
 * Get WP248 criterion by ID
 * @param {string} criterionId - Criterion ID
 * @returns {Object|null} Criterion object or null
 */
export function getWP248Criterion(criterionId) {
  return WP248.find(c => c.id === criterionId) || null;
}
