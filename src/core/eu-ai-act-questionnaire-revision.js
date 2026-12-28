/**
 * @file core/eu-ai-act-questionnaire-revision.js
 * @module core/eu-ai-act-questionnaire-revision
 *
 * Reading of EU AI Act assessments stored under an earlier question tree or earlier rules. Stored
 * answers are never dropped: where the tree now asks a question the stored path does not answer, the
 * assessment is open at that question and the later answers stay available. Where changed rules give
 * another result for the same answers, the difference is shown and confirmed once. No I/O and no
 * module state.
 */

import { fallsUnderBothAnnexes } from '../data/eu-ai-act/high-risk-start.js';
import { createClassificationState, getQuestion, processAnswer } from '../services/flowchart-engine.js';

/**
 * Raised whenever a question gains options that an earlier answer could not consider, or a changed
 * rule gives another result for the same answers. A changed rule is entered in RULE_CHANGES.
 */
export const EU_AI_ACT_QUESTIONNAIRE_REVISION = 3;

/** Revision that added the questions and options isQuestionAddedToPath and questionToConfirmAgain name. */
const ADDED_QUESTIONS_REVISION = 2;

/** Revision since which the answer on a legacy system names the date that counts under both annexes. */
const LEGACY_DATE_REVISION = 3;

/**
 * What the changed rules of a revision can do to a result stored under an earlier one: obligation
 * groups they add or remove and changes of the class. A difference beyond that does not come from the
 * rules and is reviewed answer by answer.
 *
 * 3: AI literacy follows from every provider or deployer role; a product manufacturer keeps its group
 *    for every answer on the third-party assessment that leads to no high risk; a prohibited practice
 *    no longer removes the obligations for a general-purpose AI model; the assessment under Art. 27
 *    also follows from a use under Annex III 5(b) or 5(c) named only in its own question.
 */
const RULE_CHANGES = Object.freeze([
  {
    revision: 3,
    groupsAdded: [
      'aiLiteracy',
      'productManufacturer',
      'gpaiProvider',
      'gpaiProviderOpenSourceNonSystemic',
      'gpaiSystemicRisk',
      'fundamentalRightsImpactAssessment',
    ],
    groupsRemoved: [],
    classes: [
      ...['minimal', 'gpaiModel', 'gpaiModelSystemicRisk'].map((before) => ({
        before,
        after: 'manufacturerOnly',
      })),
      { before: 'manufacturerOnly', after: 'excluded' },
    ],
  },
]);

/** Marks a difference that comes from changed rules in the review of a classification. */
export const RULE_CHANGE_SOURCE = 'classification-rules';

const list = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Revision a stored check was answered under; checks without the field predate it. */
export function questionnaireRevisionOf(slice) {
  const revision = Number(slice?.questionnaireRevision ?? slice?.flowchart?.questionnaireRevision);
  return Number.isInteger(revision) && revision > 0 ? revision : 1;
}

/** Stored answers given to the present tree as far as they lead. */
function replayStored(path, legalLayer) {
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
  return state;
}

/**
 * Question whose stored answer has to be confirmed because its options changed since:
 * - HR6 "none" of a product manufacturer (Annex I Section B was not offered)
 * - R3B of an importer (placing on the market was not offered)
 * - E4 of a legacy system under Annex I and Annex III (the date that counts was not named)
 *
 * @param {Array<{questionId:string, answer:*}>} path
 * @param {number} revision
 * @returns {string|null}
 */
export function questionToConfirmAgain(path, revision) {
  const answerOf = (id) => list(path.find((entry) => entry?.questionId === id)?.answer);
  if (revision < ADDED_QUESTIONS_REVISION) {
    if (answerOf('HR6').includes('none')) return 'HR6';
    if (answerOf('E1').includes('importer') && answerOf('R3B').length > 0) return 'R3B';
  }
  if (
    revision < LEGACY_DATE_REVISION &&
    answerOf('E4').includes('article111LegacyTypeModel') &&
    fallsUnderBothAnnexes(replayStored(path))
  )
    return 'E4';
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

/** Differences of one field over several rule changes: value before the first, value after the last. */
function fieldChange(differences, field) {
  const entries = differences.filter((entry) => entry.field === field);
  return { before: entries.at(0)?.importedValue, after: entries.at(-1)?.replayedValue };
}

function resultChange(differences) {
  const cls = fieldChange(differences, 'aiActRiskClass');
  const groups = fieldChange(differences, 'obligations');
  const before = list(groups.before);
  const after = list(groups.after);
  return {
    classBefore: cls.before ?? null,
    classAfter: cls.after ?? null,
    groupsAdded: after.filter((id) => !before.includes(id)),
    groupsRemoved: before.filter((id) => !after.includes(id)),
  };
}

/** Fields of a stored result that follow from class and groups. */
const RESULT_FIELDS = ['obligations', 'aiActRiskClass', 'classification', 'riskClassification', 'result'];

/**
 * True when the changed rules since `revision` explain every difference between a stored result and
 * the present one.
 *
 * @param {Array<{field:string, importedValue:*, replayedValue:*}>} differences
 * @param {number} revision
 * @returns {boolean}
 */
export function isExplainedByRuleChanges(differences, revision) {
  const changes = RULE_CHANGES.filter((change) => change.revision > revision);
  const change = resultChange(differences);
  const allowed = (field) => changes.flatMap((entry) => entry[field]);
  return (
    differences.length > 0 &&
    differences.every((entry) => RESULT_FIELDS.includes(entry.field)) &&
    change.groupsAdded.length + change.groupsRemoved.length > 0 &&
    change.groupsAdded.every((id) => allowed('groupsAdded').includes(id)) &&
    // An excluded system has no obligation groups, whichever it had before.
    (change.classAfter === 'excluded' ||
      change.groupsRemoved.every((id) => allowed('groupsRemoved').includes(id))) &&
    (change.classBefore === change.classAfter ||
      allowed('classes').some(
        ({ before, after }) => before === change.classBefore && after === change.classAfter,
      ))
  );
}

/**
 * Change of a stored result by changed rules that is still to be confirmed, or null. An open check
 * has no result the change could concern.
 *
 * @param {object|null|undefined} slice `aiact` slice
 * @returns {{classBefore:string|null, classAfter:string|null, groupsAdded:string[], groupsRemoved:string[]}|null}
 */
export function ruleChangeOf(slice) {
  if (slice?.completed !== true) return null;
  const differences = list(slice.importedClassificationReview?.derivedFieldMismatches).filter(
    (entry) => entry?.source === RULE_CHANGE_SOURCE,
  );
  return differences.length > 0 ? resultChange(differences) : null;
}

/** True when changed rules are the only reason why a classification is under review. */
export function onlyRulesChanged(review) {
  const differences = list(review?.derivedFieldMismatches);
  return (
    differences.length > 0 &&
    differences.every((entry) => entry?.source === RULE_CHANGE_SOURCE) &&
    list(review.quarantinedAnswers).length === 0 &&
    list(review.reconfirmationQuestionIds).length === 0 &&
    list(review.reasons).every((reason) => reason === 'imported-derived-fields-ignored')
  );
}

/** Answers of a stored check in the order they were given: { questionId, answer }. */
export function storedAnswers(slice) {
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
  const path = storedAnswers(slice);
  const again = questionToConfirmAgain(path, revision);
  if (again) return again;
  if (revision >= ADDED_QUESTIONS_REVISION) return null;
  const state = replayStored(
    path,
    (slice.productLawContext ?? slice.flowchart?.productLawContext)?.legalLayer,
  );
  return isQuestionAddedToPath(state) ? state.currentQuestion : null;
}
