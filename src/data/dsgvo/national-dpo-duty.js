/**
 * @file National duty to appoint a data protection officer beside Art. 37 GDPR.
 * @module src/data/dsgvo/national-dpo-duty
 *
 * Section 38(1), second sentence, BDSG: controllers and processors of the private sector appoint a
 * data protection officer, whatever the number of employees, if their processing is subject to a
 * DPIA under Art. 35 GDPR. Public bodies fall under Art. 37(1)(a). The entry `bdsgDpo38` of the norm calendar switches the rule: with the status
 * `repealed` checkpoint, risk level and recommendations no longer refer to it.
 */

import { resolveGdprNormEntry } from './norm-calendar.js';

/** DPIA results under which the processing is, or is usually, subject to a DPIA. */
const SUBJECT_TO_DPIA = new Set(['required', 'presumed-required']);

/** The sector decides; while it is not stated, the industry does, as for Art. 37(1)(a). */
const isPublicBody = (answers) =>
  answers['scope-sector-type'] === 'public' ||
  (answers['scope-sector-type'] !== 'non-public' && answers['scope-industry'] === 'public');

/**
 * @param {Record<string, any>} answers answers of the asked questions
 * @param {string} dpiaStatus result of the DPIA review
 * @returns {boolean}
 */
export const nationalDpoDuty = (answers, dpiaStatus) =>
  resolveGdprNormEntry('bdsgDpo38')?.status === 'applicable' &&
  answers['scope-jurisdiction-country'] === 'de' &&
  !isPublicBody(answers) &&
  SUBJECT_TO_DPIA.has(dpiaStatus);
