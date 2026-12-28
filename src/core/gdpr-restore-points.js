/**
 * @file core/gdpr-restore-points.js
 * @module core/gdpr-restore-points
 *
 * Restore points of the GDPR Check. They are part of the assessment (`gdpr.restorePoints`, newest
 * first), so they survive a reload and a change of the assessment and travel with every file that
 * can be read back in. Reports and the status file of the GDPR Check leave them out.
 *
 * Shape: `{ at, reason, gdpr }`; `gdpr` holds the answers by section, comments, current section,
 * obligation state and completion note of that moment. The flat answers are not stored twice.
 */

export const GDPR_RESTORE_POINT_MAX = 5;
/** Limit of all points together, in characters of JSON. The newest point is always kept. */
export const GDPR_RESTORE_POINTS_MAX_CHARS = 256 * 1024;

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const clone = (value) => JSON.parse(JSON.stringify(value));
const RISK_LEVELS = new Set(['low', 'medium', 'high', 'not-evaluated']);
const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));

function texts(source, accept) {
  const out = {};
  for (const [key, value] of Object.entries(isRecord(source) ? source : {}))
    if (!DANGEROUS_KEYS.has(key) && accept(value)) out[key] = clone(value);
  return out;
}
const isAnswer = (value) =>
  typeof value === 'string' ||
  (Array.isArray(value) && value.every((item) => typeof item === 'string'));

/** The content of one point, taken from a GDPR state. */
function pointState(source) {
  const g = isRecord(source) ? source : {};
  const state = {
    sectionAnswers: Object.fromEntries(
      Object.entries(texts(g.sectionAnswers, isRecord)).map(([section, answers]) => [
        section,
        texts(answers, isAnswer),
      ]),
    ),
    comments: texts(g.comments, (value) => typeof value === 'string'),
    currentSection: ['number', 'string'].includes(typeof g.currentSection) ? g.currentSection : 0,
  };
  if (isRecord(g.compliance)) state.compliance = clone(g.compliance);
  if (isTime(g.finalizedAt)) {
    state.finalizedAt = g.finalizedAt;
    if (typeof g.finalizedFingerprint === 'string')
      state.finalizedFingerprint = g.finalizedFingerprint;
    if (Number.isFinite(g.totalScore)) state.totalScore = g.totalScore;
    // The level of the completion: it shows whether changed rules give another one since.
    if (RISK_LEVELS.has(g.riskLevel)) state.riskLevel = g.riskLevel;
  }
  return state;
}

/**
 * Readable restore points of any stored or imported value, within the limits. Unreadable entries
 * are left out; a state without restore points gives an empty list.
 * @param {unknown} value
 * @returns {Array<{ at: string, reason: string, gdpr: object }>}
 */
export function normalizeGdprRestorePoints(value) {
  const out = [];
  let size = 0;
  for (const entry of Array.isArray(value) ? value : []) {
    if (out.length >= GDPR_RESTORE_POINT_MAX) break;
    if (!isRecord(entry) || !isTime(entry.at) || !isRecord(entry.gdpr)) continue;
    const point = {
      at: entry.at,
      reason: typeof entry.reason === 'string' ? entry.reason.slice(0, 40) : 'manual',
      gdpr: pointState(entry.gdpr),
    };
    size += JSON.stringify(point).length;
    if (out.length && size > GDPR_RESTORE_POINTS_MAX_CHARS) break;
    out.push(point);
  }
  return out;
}

/** Does a GDPR state hold anything a restore point could bring back? */
export function hasGdprRestoreContent(state) {
  const { sectionAnswers, comments, compliance, finalizedAt } = pointState(state);
  return (
    Object.values(sectionAnswers).some((answers) => Object.keys(answers).length > 0) ||
    Object.keys(comments).length > 0 ||
    Object.keys(isRecord(compliance?.controls) ? compliance.controls : {}).length > 0 ||
    Boolean(finalizedAt)
  );
}

/**
 * The restore points of a GDPR state with a new one for its current content in front.
 * @param {object} state GDPR state (`gdpr` slice)
 * @param {string} reason 'manual' | 'reset' | 'pre-import'
 * @param {string} [at] ISO time
 */
export function withGdprRestorePoint(state, reason, at = new Date().toISOString()) {
  const list = isRecord(state) && Array.isArray(state.restorePoints) ? state.restorePoints : [];
  return normalizeGdprRestorePoints([{ at, reason, gdpr: state || {} }, ...list]);
}

/** A copy of a GDPR state without its restore points (reports, status file). */
export function withoutGdprRestorePoints(state) {
  if (!isRecord(state) || !('restorePoints' in state)) return state;
  const copy = { ...state };
  delete copy.restorePoints;
  return copy;
}
