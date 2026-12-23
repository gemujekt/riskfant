/**
 * @file core/dsgvo-state.js
 * @module core/dsgvo-state
 * @description
 * Normalization helpers for DSGVO assessment answers.
 */

import { normalizeGdprRestorePoints, withoutGdprRestorePoints } from './gdpr-restore-points.js';

export const GDPR_STORAGE_KEY = 'riskfant.gdpr.v1';

export const GDPR_SECTION_KEYS = Object.freeze([
  'scope',
  'rolle',
  'daten',
  'rechtsgrund',
  'rechte',
  'tom',
  'avv',
  'dsfa',
  'meldung',
  'nachweis',
]);

/**
 * Copy a flat DSGVO answer map keyed by question ID. Non-object input yields
 * an empty map.
 *
 * @param {Record<string, *>} answers
 * @returns {Record<string, *>}
 */
export function migrateGdprAnswers(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return {};
  return { ...answers };
}

/**
 * Copy nested `sectionAnswers` while preserving the section buckets.
 *
 * @param {Record<string, Record<string, *>>} sectionAnswers
 * @returns {Record<string, Record<string, *>>}
 */
export function migrateGdprSectionAnswers(sectionAnswers) {
  if (!sectionAnswers || typeof sectionAnswers !== 'object' || Array.isArray(sectionAnswers)) return {};

  const migrated = {};
  for (const [sectionId, answers] of Object.entries(sectionAnswers)) {
    migrated[sectionId] = migrateGdprAnswers(answers);
  }
  return migrated;
}

export function flattenGdprSectionAnswers(sectionAnswers) {
  if (!sectionAnswers || typeof sectionAnswers !== 'object' || Array.isArray(sectionAnswers)) return {};
  return migrateGdprAnswers(Object.assign({}, ...Object.values(sectionAnswers).map((section) => (
    section && typeof section === 'object' && !Array.isArray(section) ? section : {}
  ))));
}

export function gdprSectionKeyForQuestionId(questionId) {
  const id = String(questionId || '').trim();
  if (!id) return '';
  return GDPR_SECTION_KEYS.find((sectionId) => id === sectionId || id.startsWith(`${sectionId}-`)) || '';
}

export function gdprSectionAnswersFromFlatAnswers(answers) {
  const migratedAnswers = migrateGdprAnswers(answers);
  const sectionAnswers = {};
  for (const [questionId, answer] of Object.entries(migratedAnswers)) {
    const sectionId = gdprSectionKeyForQuestionId(questionId);
    if (!sectionId) continue;
    if (!sectionAnswers[sectionId]) sectionAnswers[sectionId] = {};
    sectionAnswers[sectionId][questionId] = answer;
  }
  return sectionAnswers;
}

/**
 * Extract the answer/comment bundle from a GDPR state or backup payload
 * (`answers`/`comments` or the short `a`/`c` keys of backup entries).
 *
 * @param {object} payload
 * @returns {{ answers: Record<string, *>, comments: Record<string, *> }}
 */
export function readGdprAnswerBundle(payload) {
  if (!payload || typeof payload !== 'object') {
    return { answers: {}, comments: {} };
  }

  const sectionAnswers = flattenGdprSectionAnswers(payload.sectionAnswers);
  const rawAnswers = payload.answers || payload.a || sectionAnswers;
  const comments = payload.comments || payload.c || {};
  return {
    answers: migrateGdprAnswers(rawAnswers),
    comments: comments && typeof comments === 'object' ? comments : {},
  };
}

export function normalizeGdprState(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      answers: {},
      sectionAnswers: {},
      comments: {},
      currentSection: 0,
      section: '',
    };
  }

  const migratedSectionAnswers = migrateGdprSectionAnswers(payload.sectionAnswers || {});
  const flatFromSections = flattenGdprSectionAnswers(migratedSectionAnswers);
  const rawFlatAnswers = payload.answers || payload.a || {};
  const answers = migrateGdprAnswers({
    ...flatFromSections,
    ...(rawFlatAnswers && typeof rawFlatAnswers === 'object' && !Array.isArray(rawFlatAnswers) ? rawFlatAnswers : {}),
  });
  const comments = payload.comments || payload.c || {};
  const section = payload.section || payload.sec || '';
  const currentSection = payload.currentSection ?? section ?? 0;
  const restorePoints = normalizeGdprRestorePoints(payload.restorePoints);

  return {
    ...withoutGdprRestorePoints(payload),
    ...(restorePoints.length ? { restorePoints } : {}),
    answers,
    sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
    comments: comments && typeof comments === 'object' && !Array.isArray(comments) ? comments : {},
    currentSection,
    section,
  };
}
