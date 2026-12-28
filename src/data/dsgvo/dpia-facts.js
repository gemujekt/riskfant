/**
 * @file Facts the result of the DPIA review depends on.
 * @module src/data/dsgvo/dpia-facts
 *
 * "No DPIA obligation" is a statement about facts. While one of them is not stated, the review
 * stays open: a missing answer is not a negative answer. The open must-list positions are kept by
 * muss-liste.js, everything else is listed here.
 */

import { SECTIONS } from './questions.js';
import { WP248 } from './wp248-criteria.js';

const FACT_IDS = new Set([
  'scope-industry',
  'daten-1',
  'daten-2',
  'daten-3',
  'daten-4',
  'rechte-4',
  'rechte-4c',
  ...WP248.map((_, index) => `dsfa-${index + 1}`),
  'dsfa-1b',
  'dsfa-3b',
  'dsfa-10',
]);
const FACTS = SECTIONS.flatMap((section) => section.questions).filter(({ id }) => FACT_IDS.has(id));

const isStated = (value) => value !== undefined && value !== null && value !== '';

/**
 * Facts that are asked for and not stated, in the order of the questionnaire.
 * @param {Record<string, any>} answers answers of the asked questions
 * @param {Set<string>} criteria WP248 criteria that are met; the industry only changes their weight
 * @returns {string[]} question ids
 */
export function openDpiaFacts(answers, criteria) {
  return FACTS.filter(
    ({ id, condition }) =>
      !isStated(answers[id]) &&
      (!condition || condition(answers)) &&
      (id !== 'scope-industry' || criteria.size > 0),
  ).map(({ id }) => id);
}
