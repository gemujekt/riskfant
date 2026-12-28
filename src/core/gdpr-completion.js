/**
 * @file core/gdpr-completion.js
 * @module core/gdpr-completion
 * @description
 * Completion state of the GDPR Check, shared by both interfaces, the project
 * file and the report.
 *
 * When the check is completed, a fingerprint of the flat answers is stored
 * next to finalizedAt (gdpr.finalizedFingerprint). "Changed since completion"
 * compares the live answers with that fingerprint, so the state survives
 * reload and export/import of the project file. It covers the answers of asked
 * questions: removing one that does not count is no change. A completion of an
 * earlier version covers every stored answer and stays valid. A percentage that
 * differs with the same answers comes from another version of the questionnaire
 * and is no change of the assessment.
 *
 * A state without a fingerprint counts as changed only when the progress
 * percentage differs.
 */

import { visibleGdprAnswers } from '../data/dsgvo/visible-answers.js';
import { migrateGdprAnswers } from './dsgvo-state.js';

/** Version prefix of the fingerprint; a new canonical form needs a new prefix. */
export const GDPR_FINGERPRINT_PREFIX = 'a1:';
export const GDPR_FINGERPRINT_PATTERN = /^a1:[0-9a-f]{16}$/u;

const isAnswered = (value) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/** Canonical value: sorted object keys, sorted members of multi-select answers. */
function canonical(value) {
  if (Array.isArray(value)) {
    const items = value.map(canonical);
    return items.every((item) => typeof item !== 'object' || item === null)
      ? [...items].sort((a, b) => String(a).localeCompare(String(b)))
      : items;
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (isAnswered(value[key])) out[key] = canonical(value[key]);
    }
    return out;
  }
  return value;
}

/** FNV-1a 32 bit over the UTF-16 code units, with a given offset basis. */
function fnv1a(text, basis) {
  let hash = basis >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Fingerprint of the flat GDPR answers (question id to value). Empty answers
 * do not count; key order and the order of multi-select members do not matter.
 * @param {Record<string, unknown>} flat
 * @returns {string} 'a1:' followed by 16 hexadecimal digits
 */
export function gdprAnswersFingerprint(flat) {
  const text = JSON.stringify(canonical(flat && typeof flat === 'object' ? flat : {}));
  return GDPR_FINGERPRINT_PREFIX + fnv1a(text, 0x811c9dc5) + fnv1a(text, 0x050c5d1f);
}

/** True when the stored fingerprint belongs to these answers, all of them or those that count. */
const sameAnswers = (fingerprint, flat) =>
  fingerprint === gdprAnswersFingerprint(visibleGdprAnswers(flat || {})) ||
  fingerprint === gdprAnswersFingerprint(flat);

export const isGdprFingerprint = (value) =>
  typeof value === 'string' && GDPR_FINGERPRINT_PATTERN.test(value);

/**
 * Has the completed GDPR Check changed since its completion?
 * @param {object} gdprState gdpr slice (finalizedAt, totalScore, finalizedFingerprint)
 * @param {Record<string, unknown>} flat live flat answers
 * @param {number} livePercent live progress in percent
 * @returns {{completed:boolean, changed:boolean, byProgress:boolean, byAnswers:boolean}}
 */
export function gdprCompletionChange(gdprState, flat, livePercent) {
  const completed = Boolean(gdprState?.finalizedAt);
  if (!completed) return { completed, changed: false, byProgress: false, byAnswers: false };
  const otherProgress =
    Number.isFinite(Number(gdprState?.totalScore)) &&
    gdprState.totalScore !== null &&
    gdprState.totalScore !== '' &&
    Math.round(Number(livePercent)) !== Math.round(Number(gdprState.totalScore));
  const byAnswers = gdprAnswersChangedSinceCompletion(gdprState, flat);
  const changed = isGdprFingerprint(gdprState?.finalizedFingerprint) ? byAnswers : otherProgress;
  return { completed, changed, byProgress: changed && otherProgress, byAnswers };
}

/** Flat answers of a gdpr slice, as both interfaces derive them (sectionAnswers, migrated ids). */
export function gdprFlatAnswersOf(gdprState) {
  const sections =
    gdprState?.sectionAnswers && typeof gdprState.sectionAnswers === 'object'
      ? Object.values(gdprState.sectionAnswers)
      : [];
  return migrateGdprAnswers(Object.assign({}, ...sections));
}

/**
 * Completed, but answers differ from the stored fingerprint (no progress needed).
 * False without completion or without fingerprint.
 */
export function gdprAnswersChangedSinceCompletion(gdprState, flat = gdprFlatAnswersOf(gdprState)) {
  return (
    Boolean(gdprState?.finalizedAt) &&
    isGdprFingerprint(gdprState?.finalizedFingerprint) &&
    !sameAnswers(gdprState.finalizedFingerprint, flat)
  );
}
