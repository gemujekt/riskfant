/**
 * @file data/threats/profile-control.js
 *
 * Measures of the portfolio profile assigned to the assessment. A planned item taken from it is stored
 * as own measure with the ID of the profile measure; its title follows the language as long as the
 * profile holds it, afterwards the stored text stays.
 */

import { isValidCustomizationControlId } from '../../controls/customization-identifiers.js';

/** ID of the profile measure behind a planned item, '' for every other item. */
export function profileControlIdOf(item) {
  const id = item?.source === 'recommended' ? '' : String(item?.controlId || '').trim();
  return isValidCustomizationControlId(id) ? id : '';
}

/** Localized content of a measure of the assigned profile, null when the profile does not hold it. */
export function profileControl(controlId, language) {
  if (!isValidCustomizationControlId(controlId)) return null;
  try {
    return (
      globalThis.__rkfCustomizationRuntime?.getControlPresentation?.(controlId, language) || null
    );
  } catch {
    return null;
  }
}

/** Title of a profile measure in the language, '' when the profile does not hold it. */
export const profileControlTitle = (controlId, language) =>
  String(profileControl(controlId, language)?.title || '').trim();

/** ID of the measure of the assigned profile that carries this title in German or English, or ''. */
export function profileControlIdByTitle(title) {
  try {
    return globalThis.__rkfCustomizationRuntime?.findControlIdByTitle?.(title) || '';
  } catch {
    return '';
  }
}

/** Whether a register measure was taken over from a portfolio profile (its origin carries the ID). */
export const isProfileMeasure = (measure) =>
  measure?.origin?.profile === true ||
  isValidCustomizationControlId(String(measure?.origin?.catalogMitigationId || '').trim());
