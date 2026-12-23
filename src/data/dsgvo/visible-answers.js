/**
 * @file Answers of the GDPR questions that are asked for the given state.
 * @module src/data/dsgvo/visible-answers
 *
 * An answer stays stored when its question gets hidden, so it is back once the question is asked
 * again. Every evaluation reads the answers through this function and ignores the hidden ones.
 */

import { visibleAnswers } from '@riskfant/domain-core/scoring';
import { SECTIONS } from './questions.js';

/**
 * @param {Record<string, any>} answers flat answers (question id to value); not changed
 * @returns {Record<string, any>} the answers whose questions are asked; unknown ids are kept
 */
export const visibleGdprAnswers = (answers) => visibleAnswers(answers, SECTIONS);
