/**
 * @file core/assessment-uid.js
 * Stable identity of one assessment (project.assessmentUid).
 *
 * Minted once when an assessment is created, kept through autosave, project
 * file, combined JSON and recovery, and printed as the Assessment-ID of every
 * report and export file name. Without it, every export would draw a new
 * RUN-<timestamp> id, so two reports of the same assessment could
 * not be matched. Format: ASMT- plus 12 upper-case hex digits (48 random bits
 * from the cryptographic source, never Math.random()).
 */
import { randomUuidV4 } from '../utils/random-uuid.js';

export const ASSESSMENT_UID_PATTERN = /^ASMT-[0-9A-F]{12}$/;

export function isAssessmentUid(value) {
  return typeof value === 'string' && ASSESSMENT_UID_PATTERN.test(value);
}

/** A new assessment uid; throws without a cryptographic random source. */
export function createAssessmentUid(cryptoRef = globalThis.crypto) {
  const hex = randomUuidV4(cryptoRef).replaceAll('-', '').slice(-12).toUpperCase();
  return `ASMT-${hex}`;
}

/** The given uid when valid, otherwise a newly minted one. */
export function keepOrCreateAssessmentUid(value, cryptoRef = globalThis.crypto) {
  return isAssessmentUid(value) ? value : createAssessmentUid(cryptoRef);
}
