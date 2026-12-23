/**
 * @file core/eu-ai-act-questionnaire-revision.js
 * @module core/eu-ai-act-questionnaire-revision
 *
 * Reading of EU AI Act assessments stored under an earlier question tree. Stored answers are never
 * dropped: where the tree now asks a question the stored path does not answer, the assessment is
 * open at that question and the later answers stay available. No I/O and no module state.
 */

import { createClassificationState, getQuestion, processAnswer } from '../services/flowchart-engine.js';

/** Raised whenever a question gains options that an earlier answer could not consider. */
export const EU_AI_ACT_QUESTIONNAIRE_REVISION = 2;

const list = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Revision a stored check was answered under; checks without the field predate it. */
export function questionnaireRevisionOf(slice) {
  const revision = Number(slice?.questionnaireRevision ?? slice?.flowchart?.questionnaireRevision);
  return Number.isInteger(revision) && revision > 0 ? revision : 1;
}

/**
 * Question whose stored answer has to be confirmed because options were added since:
 * - HR6 "none" of a product manufacturer (Annex I Section B was not offered)
 * - R3B of an importer (placing on the market was not offered)
 *
 * @param {Array<{questionId:string, answer:*}>} path
 * @param {number} revision
 * @returns {string|null}
 */
export function questionToConfirmAgain(path, revision) {
  if (revision >= 2) return null;
  const answerOf = (id) => list(path.find((entry) => entry?.questionId === id)?.answer);
  if (answerOf('HR6').includes('none')) return 'HR6';
  if (answerOf('E1').includes('importer') && answerOf('R3B').length > 0) return 'R3B';
  return null;
}

/**
 * True when the open question was added to the tree, or is now asked after answers that used to
 * end or skip the path.
 *
 * @param {object} state flowchart engine state
 * @returns {boolean}
 */
export function isQuestionAddedToPath(state) {
  const current = state?.currentQuestion;
  if (['E1A', 'E1B', 'E2A'].includes(current)) return true;
  if (state?.answers?.E1 !== 'productManufacturer') return false;
  const previous = state.history?.at(-1);
  if (current === 'HR4') return previous === 'HR6' || previous === 'HR8';
  return current === 'E2' && previous === 'E3';
}

function storedAnswers(slice) {
  if (Array.isArray(slice.answerPath) && slice.answerPath.length > 0) return slice.answerPath;
  const answers = [
    slice.answers,
    slice.classificationQuestions,
    slice.flowchart?.answers,
  ].find((entry) => isObject(entry) && Object.keys(entry).length > 0);
  return Object.entries(answers ?? {}).map(([questionId, answer]) => ({ questionId, answer }));
}

/**
 * Question at which a check stored as completed is open under the present tree, or null. Readers of
 * stored documents (portfolio) use it so they do not show a result the check no longer confirms.
 *
 * @param {object|null|undefined} slice stored `aiact` slice
 * @returns {string|null}
 */
export function openQuestionOfStoredCheck(slice) {
  if (!isObject(slice)) return null;
  const revision = questionnaireRevisionOf(slice);
  if (revision >= EU_AI_ACT_QUESTIONNAIRE_REVISION) return null;
  const path = storedAnswers(slice);
  const again = questionToConfirmAgain(path, revision);
  if (again) return again;
  const legalLayer = (slice.productLawContext ?? slice.flowchart?.productLawContext)?.legalLayer;
  let state = createClassificationState({ legalLayer });
  for (let guard = 0; state.currentQuestion && guard < 80; guard += 1) {
    const questionId = state.currentQuestion;
    const stored = path.find((entry) => entry?.questionId === questionId);
    const answer = stored ? stored.answer : getQuestion(questionId)?.migrationDefault;
    if (answer === undefined) break;
    const next = processAnswer(state, questionId, answer);
    if (next === state) break;
    state = next;
  }
  return isQuestionAddedToPath(state) ? state.currentQuestion : null;
}
