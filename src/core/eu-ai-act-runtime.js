/**
 * @file core/eu-ai-act-runtime.js
 * @module core/eu-ai-act-runtime
 *
 * Runtime facade for the Step-5 EU AI Act flowchart.
 *
 * The questionnaire state is owned by this ES module, built on top of
 * services/flowchart-engine.js. UI actions call this module first; the
 * renderer bridge only paints the active wizard card.
 */

import {
  createClassificationState,
  exportAnswers,
  getProgress,
  getQuestion,
  getQuestionCount,
  gpaiModelClass,
  hasArt25ProviderHandover,
  isComplete,
  processAnswer,
} from '../services/flowchart-engine.js';
import {
  AI_ACT_LEGAL_LAYERS,
  createProductLawContext,
  normalizeAiActLegalLayer,
} from '../data/eu-ai-act/classification-context.js';
import { resolveArt50Roles } from '../data/eu-ai-act/questions.js';
import { resolveAiActLegalStatus } from '../data/eu-ai-act/legal-status.js';
import * as normCalendar from '../data/eu-ai-act/norm-calendar.js';
import { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION } from '../data/eu-ai-act/compliance-controls.js';
import {
  EU_AI_ACT_QUESTIONNAIRE_REVISION,
  RULE_CHANGE_SOURCE,
  isExplainedByRuleChanges,
  isQuestionAddedToPath,
  questionToConfirmAgain,
  questionnaireRevisionOf,
} from './eu-ai-act-questionnaire-revision.js';
import { migrateEuAiActComplianceChecks } from './eu-ai-act-compliance-migration.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  normalizeEuAiActComplianceCheckAttestations,
} from './eu-ai-act-compliance-state.js';
import { getState, resetState as resetStoreState, setState } from './state.js';
import { requestStatusPillRefresh } from './status-pill-refresh.js';

export const EU_AI_ACT_RUNTIME_SCHEMA_VERSION = 'eu-ai-act-runtime/v1';

export const EU_AI_ACT_CATALOG_TOTAL = getQuestionCount();

const initialRuntimeLegalResolution = resolveRuntimeLegalContext();
let runtimeLegalContext = initialRuntimeLegalResolution.context;
let runtimeLegalReviewReasons = [...initialRuntimeLegalResolution.reviewReasons];
let runtimeLegalStatus = initialRuntimeLegalResolution.status;
let flowState = createClassificationState({ productLawContext: runtimeLegalContext });
let answerPath = [];
// Stored later answers of a path that is open at a question added to the tree since.
let retainedAnswers = [];
let selectedAnswer = null;
let runtimeTouched = false;
let complianceChecks = {};
let complianceEvidence = {};
let complianceKeySchemaVersion = EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION;
let complianceCheckOrphans = [];
let complianceCheckMigration = null;
let complianceAttestationSchemaVersion = EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION;
let complianceCheckAttestations = {};
let importedClassificationReview = createEmptyImportReview();
let assessmentAsOf = runtimeLegalStatus?.asOfDate || null;

const REPLAY_ONLY_OPTION_VALUES = Object.freeze({
  HR2R: new Set(['legacyUnspecified']),
  HR4: new Set(['essentialServices']),
});

// Status notes are not compared: they are explanatory sentences derived from the fields below, and a
// clearer wording is no reason to ask for a new review.
const DERIVED_IMPORT_FIELD_SPECS = Object.freeze([
  ['currentQuestion', 'currentQuestion'],
  ['obligations', 'obligations'],
  ['highRisk', 'highRisk'],
  ['highRiskBasis', 'highRiskBasis'],
  ['becomeProvider', 'becomeProvider'],
  ['prohibited', 'prohibited'],
  ['prohibitedPractices', 'prohibitedPractices'],
  ['transparencyFunctions', 'transparencyFunctions'],
  ['exclusions', 'exclusions'],
  ['isGPAI', 'isGPAI'],
  ['gpaiSystemicRisk', 'gpaiSystemicRisk'],
  ['annexISectionBLimited', 'annexISectionBLimited'],
  ['result', 'result'],
  ['aiActRiskClass', 'aiActRiskClass'],
  ['classificationFinalized', 'classificationFinalized'],
  ['entityProps', 'entityProps'],
  ['productLawContext', 'productLawContext'],
  ['assessmentFacts', 'assessmentFacts'],
  ['futureProhibitionPractices', 'futureProhibitionPractices'],
]);

const UNORDERED_DERIVED_ARRAY_FIELDS = new Set([
  'obligations',
  'highRiskBasis',
  'prohibitedPractices',
  'transparencyFunctions',
  'exclusions',
  'futureProhibitionPractices',
]);

const IMPORT_ONLY_LEGAL_REVIEW_REASONS = new Set([
  'historical-import-as-of-revalidated-against-current-trusted-status',
  'untrusted-imported-in-force-layer-ignored',
  'untrusted-imported-ncii-csam-applicability-ignored',
]);

const RECONFIRMABLE_IMPORT_MISMATCH_REASONS = new Set([
  'imported-derived-field-disagrees-with-validated-replay',
  'historical-import-does-not-control-operative-legal-status',
]);

const RECONFIRMABLE_IMPORT_REVIEW_REASONS = new Set([
  'imported-derived-fields-ignored',
  'historical-legal-status-revalidated',
  ...IMPORT_ONLY_LEGAL_REVIEW_REASONS,
]);

function cloneValue(value) {
  return Array.isArray(value) ? value.slice() : value;
}

function cloneRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      Array.isArray(item) ? item.slice() : item && typeof item === 'object' ? { ...item } : item,
    ]),
  );
}

function cloneAuditValue(value, depth = 0) {
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return value.slice(0, 1000);
  if (depth >= 4) return '[truncated]';
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => cloneAuditValue(item, depth + 1));
  }
  if (typeof value !== 'object') return String(value).slice(0, 1000);
  return Object.fromEntries(
    Object.entries(value)
      .slice(0, 50)
      .map(([key, item]) => [String(key).slice(0, 200), cloneAuditValue(item, depth + 1)]),
  );
}

function createEmptyImportReview() {
  return {
    schemaVersion: 'eu-ai-act-import-review/v1',
    reviewRequired: false,
    reasons: [],
    quarantinedAnswers: [],
    derivedFieldMismatches: [],
    reconfirmationQuestionIds: [],
  };
}

function cloneImportReview(review = importedClassificationReview) {
  const source = review && typeof review === 'object' && !Array.isArray(review) ? review : {};
  const quarantinedAnswers = Array.isArray(source.quarantinedAnswers)
    ? source.quarantinedAnswers.slice(0, 250).map((item) => ({
        source: String(item?.source || 'import').slice(0, 80),
        questionId: item?.questionId == null ? null : String(item.questionId).slice(0, 80),
        answer: cloneAuditValue(item?.answer),
        reason: String(item?.reason || 'invalid-or-stale-answer').slice(0, 200),
      }))
    : [];
  const derivedFieldMismatches = Array.isArray(source.derivedFieldMismatches)
    ? source.derivedFieldMismatches.slice(0, 250).map((item) => ({
        source: String(item?.source || 'import').slice(0, 80),
        field: String(item?.field || '').slice(0, 120),
        importedValue: cloneAuditValue(item?.importedValue),
        replayedValue: cloneAuditValue(item?.replayedValue),
        reason: String(
          item?.reason || 'imported-derived-field-disagrees-with-validated-replay',
        ).slice(0, 200),
      }))
    : [];
  const reconfirmationQuestionIds = [
    ...new Set(
      (Array.isArray(source.reconfirmationQuestionIds) ? source.reconfirmationQuestionIds : [])
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => value.trim().slice(0, 80)),
    ),
  ].slice(0, 250);
  const reasons = [
    ...new Set(
      (Array.isArray(source.reasons) ? source.reasons : [])
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => value.slice(0, 200)),
    ),
  ];
  if (quarantinedAnswers.length > 0) reasons.push('invalid-or-stale-imported-answer');
  if (derivedFieldMismatches.length > 0) reasons.push('imported-derived-fields-ignored');
  const uniqueReasons = [...new Set(reasons)];
  return {
    schemaVersion: 'eu-ai-act-import-review/v1',
    reviewRequired:
      uniqueReasons.length > 0 ||
      quarantinedAnswers.length > 0 ||
      derivedFieldMismatches.length > 0 ||
      reconfirmationQuestionIds.length > 0,
    reasons: uniqueReasons,
    quarantinedAnswers,
    derivedFieldMismatches,
    reconfirmationQuestionIds,
  };
}

function appendQuarantinedAnswer(entry) {
  const review = cloneImportReview(importedClassificationReview);
  review.quarantinedAnswers.push({
    source: String(entry?.source || 'runtime').slice(0, 80),
    questionId: entry?.questionId == null ? null : String(entry.questionId).slice(0, 80),
    answer: cloneAuditValue(entry?.answer),
    reason: String(entry?.reason || 'invalid-or-stale-answer').slice(0, 200),
  });
  importedClassificationReview = cloneImportReview(review);
}

function confirmImportedAnswerForQuestion(questionId) {
  const normalizedQuestionId = String(questionId || '').trim();
  if (!normalizedQuestionId || importedClassificationReview.reviewRequired !== true) return;

  const review = cloneImportReview(importedClassificationReview);
  const quarantinedAnswers = review.quarantinedAnswers.filter(
    (item) => item.questionId !== normalizedQuestionId,
  );
  const reconfirmationQuestionIds = review.reconfirmationQuestionIds.filter(
    (item) => item !== normalizedQuestionId,
  );
  if (
    quarantinedAnswers.length === review.quarantinedAnswers.length &&
    reconfirmationQuestionIds.length === review.reconfirmationQuestionIds.length
  )
    return;

  const completedReconfirmation =
    review.reconfirmationQuestionIds.length > 0 && reconfirmationQuestionIds.length === 0;
  const derivedFieldMismatches = completedReconfirmation
    ? review.derivedFieldMismatches.filter(
        (item) => !RECONFIRMABLE_IMPORT_MISMATCH_REASONS.has(item.reason),
      )
    : review.derivedFieldMismatches;

  importedClassificationReview = cloneImportReview({
    ...review,
    reasons: review.reasons.filter(
      (reason) =>
        (reason !== 'invalid-or-stale-imported-answer' || quarantinedAnswers.length > 0) &&
        (reason !== 'imported-derived-fields-ignored' || derivedFieldMismatches.length > 0) &&
        (!completedReconfirmation || !RECONFIRMABLE_IMPORT_REVIEW_REASONS.has(reason)),
    ),
    quarantinedAnswers,
    derivedFieldMismatches,
    reconfirmationQuestionIds,
  });
}

const isRuleChange = (item) => item?.source === RULE_CHANGE_SOURCE;

/** The changed result counts as confirmed; every other finding of the review stays. */
function settleRuleChange() {
  const review = importedClassificationReview;
  const others = review.derivedFieldMismatches.filter((item) => !isRuleChange(item));
  if (others.length === review.derivedFieldMismatches.length) return;
  importedClassificationReview = cloneImportReview({
    ...review,
    // Named again by cloneImportReview for the differences that remain.
    reasons: review.reasons.filter((reason) => reason !== 'imported-derived-fields-ignored'),
    derivedFieldMismatches: others,
  });
}

function nciiCsamApplicableForStatus(status) {
  if (status?.operativeLayer !== AI_ACT_LEGAL_LAYERS.IN_FORCE) return false;
  const asOfDate = String(status?.asOfDate || '');
  const entryIntoForce = String(status?.entryIntoForce || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate) || !/^\d{4}-\d{2}-\d{2}$/.test(entryIntoForce)) {
    return false;
  }
  const applicableFrom = entryIntoForce > '2026-12-02' ? entryIntoForce : '2026-12-02';
  return asOfDate >= applicableFrom;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Every legal date the norm calendar names: publication, entry into force and application dates.
// The days its sources were retrieved or verified are maintenance data and do not count.
const SOURCE_CHECK_FIELDS = new Set(['retrievedAt', 'verifiedAt']);
const LEGAL_CALENDAR_DATES = (() => {
  const dates = new Set();
  const walk = (value) => {
    if (typeof value === 'string') {
      if (ISO_DATE.test(value)) dates.add(value);
    } else if (value && typeof value === 'object') {
      Object.entries(value).forEach(([key, entry]) => {
        if (!SOURCE_CHECK_FIELDS.has(key)) walk(entry);
      });
    }
  };
  Object.values(normCalendar).forEach((value) => {
    if (value && typeof value === 'object') walk(value);
  });
  return Object.freeze([...dates].sort());
})();

/**
 * Does the legal status of a restored assessment need a new review?
 * A later day or a later check of unchanged sources changes nothing. A review is due when the
 * operative law itself changed (another amending act or entry into force) or when the as-of date
 * is not a date. For an imported assessment it is also due when its as-of date lies in the future or
 * a date of the norm calendar lies after it and on or before today.
 * @param {string|null} importedAsOf ISO date of the restored assessment
 * @param {object} importedLaw ojPublicationDate and entryIntoForce the assessment was made under
 * @param {object|null} status operative legal status
 * @param {{imported?: boolean}} [options] imported: first restore of an imported assessment
 * @returns {boolean}
 */
function restoredLegalStatusNeedsReview(
  importedAsOf,
  importedLaw,
  status,
  { imported = false } = {},
) {
  const lawChanged = ['ojPublicationDate', 'entryIntoForce'].some(
    (field) => importedLaw[field] && status?.[field] && importedLaw[field] !== status[field],
  );
  if (lawChanged) return true;
  const today = status?.asOfDate ?? null;
  if (!importedAsOf || importedAsOf === today) return false;
  if (!ISO_DATE.test(importedAsOf) || !today) return true;
  if (!imported) return false;
  if (importedAsOf > today) return true;
  return LEGAL_CALENDAR_DATES.some((date) => date > importedAsOf && date <= today);
}

function resolveRuntimeLegalContext(options = {}, { allowSimulation = false } = {}) {
  const safeOptions =
    options && typeof options === 'object' && !Array.isArray(options) ? { ...options } : {};
  if (!allowSimulation) safeOptions.simulation = false;
  const status = resolveAiActLegalStatus(safeOptions);
  return {
    context: {
      legalLayer: normalizeAiActLegalLayer(status.operativeLayer),
      nciiCsamApplicable: nciiCsamApplicableForStatus(status),
      legalStatus: status.legalStatus,
      legalStatusVerifiedAt: status.verifiedAt,
      ojPublicationDate: status.ojPublicationDate,
      entryIntoForce: status.entryIntoForce,
      asOfDate: status.asOfDate,
    },
    reviewReasons: [...(status.reviewReasons ?? [])],
    status,
  };
}

function applyProspectiveArt25ProviderRole(state) {
  if (!hasArt25ProviderHandover(state) || state?.becomeProvider === true) return state;
  return { ...state, becomeProvider: true };
}

function processRuntimeAnswer(state, questionId, answer) {
  return applyProspectiveArt25ProviderRole(processAnswer(state, questionId, answer));
}

function recomputeFromPath(path = answerPath) {
  let nextState = createClassificationState({ productLawContext: runtimeLegalContext });
  for (const entry of path) {
    const question = getQuestion(entry.questionId);
    nextState = processRuntimeAnswer(
      nextState,
      entry.questionId,
      normalizeAnswerForQuestion(question, entry.answer),
    );
  }
  return nextState;
}

function withoutValue(answer, value) {
  return (Array.isArray(answer) ? answer : answer == null ? [] : [answer]).filter(
    (item) => item !== 'none' && item !== value,
  );
}

function withValue(answer, value) {
  return [...new Set([...withoutValue(answer, value), value])];
}

/** Move the machinery answer to the question representing its selected layer. */
function migrateMachineryAnswers(rawAnswers = {}, legalLayer = runtimeLegalContext.legalLayer) {
  const answers = { ...(rawAnswers ?? {}) };
  const layer = normalizeAiActLegalLayer(legalLayer);
  const futureLayer = layer !== AI_ACT_LEGAL_LAYERS.CURRENT_LAW;
  const sourceId = futureLayer ? 'HR2' : 'HR1';
  const targetId = futureLayer ? 'HR1' : 'HR2';
  const sourceValues = Array.isArray(answers[sourceId]) ? answers[sourceId] : [];
  if (!sourceValues.includes('machinery')) return answers;
  const remaining = withoutValue(sourceValues, 'machinery');
  answers[sourceId] = remaining.length > 0 ? remaining : ['none'];
  answers[targetId] = withValue(answers[targetId], 'machinery');
  return answers;
}

function migrateMachineryAnswerPath(
  rawPath = [],
  legalLayer = runtimeLegalContext.legalLayer,
  answerFallback = {},
) {
  const path = (Array.isArray(rawPath) ? rawPath : []).map((entry) => ({
    ...entry,
    ...(Object.prototype.hasOwnProperty.call(entry ?? {}, 'answer')
      ? { answer: cloneValue(entry.answer) }
      : Object.prototype.hasOwnProperty.call(answerFallback ?? {}, entry?.questionId)
        ? { answer: cloneValue(answerFallback[entry.questionId]) }
        : {}),
  }));
  const byId = new Map(path.map((entry) => [entry?.questionId, entry]));
  const migrated = migrateMachineryAnswers(
    Object.fromEntries(
      path.filter((entry) => entry?.questionId).map((entry) => [entry.questionId, entry.answer]),
    ),
    legalLayer,
  );
  for (const id of ['HR1', 'HR2']) {
    if (byId.has(id) && Object.prototype.hasOwnProperty.call(migrated, id)) {
      byId.get(id).answer = cloneValue(migrated[id]);
    }
  }
  return path;
}

function valuesEqual(left, right) {
  const stable = (value) => {
    if (Array.isArray(value)) return value.map(stable);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, stable(value[key])]),
    );
  };
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

function comparableDerivedValue(field, value) {
  if (field === 'productLawContext') {
    const context = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return {
      selectedLawIds: [
        ...new Set(
          (Array.isArray(context.selectedLawIds) ? context.selectedLawIds : [])
            .filter((item) => typeof item === 'string' && item.trim())
            .map((item) => item.trim()),
        ),
      ].sort(),
      relationship: typeof context.relationship === 'string' ? context.relationship : null,
      safetyFunction: typeof context.safetyFunction === 'string' ? context.safetyFunction : null,
      failureEndangersHealthSafety:
        typeof context.failureEndangersHealthSafety === 'string'
          ? context.failureEndangersHealthSafety
          : null,
      thirdPartyAssessmentReason:
        typeof context.thirdPartyAssessmentReason === 'string'
          ? context.thirdPartyAssessmentReason
          : null,
    };
  }
  if (UNORDERED_DERIVED_ARRAY_FIELDS.has(field) && Array.isArray(value)) {
    return value
      .map((item) => cloneAuditValue(item))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (field === 'entityProps') {
    const props = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    // Do not promote the former mixed placement/putting-into-service fact to
    // the narrower Article 111(4) market-placement fact. Imported assessments
    // must confirm market placement explicitly before receiving the grace
    // period introduced by Regulation (EU) 2026/1744.
    return cloneAuditValue(props);
  }
  return cloneAuditValue(value);
}

function addQuarantine(target, entry) {
  target.push({
    source: String(entry?.source || 'import').slice(0, 80),
    questionId: entry?.questionId == null ? null : String(entry.questionId).slice(0, 80),
    answer: cloneAuditValue(entry?.answer),
    reason: String(entry?.reason || 'invalid-or-stale-answer').slice(0, 200),
  });
}

/** Valid { questionId, answer } entries, one per question, first one wins. */
function normalizeRetainedAnswers(...lists) {
  const entries = new Map();
  for (const entry of lists.flat()) {
    const questionId = typeof entry?.questionId === 'string' ? entry.questionId : '';
    if (!getQuestion(questionId) || entry.answer == null || entries.has(questionId)) continue;
    entries.set(questionId, { questionId, answer: cloneValue(entry.answer) });
  }
  return [...entries.values()];
}

function quarantineUnusedAnswers(answers, consumedAnswerIds, quarantine) {
  for (const [questionId, answer] of Object.entries(answers ?? {})) {
    if (consumedAnswerIds.has(questionId)) continue;
    addQuarantine(quarantine, {
      source: 'answers',
      questionId,
      answer,
      reason: getQuestion(questionId) ? 'unreachable-or-stale-answer' : 'unknown-question',
    });
  }
}

function bridgeReplayMigrationDefaults(
  state,
  targetQuestionId,
  path,
  answers,
  consumed,
  quarantine,
) {
  let nextState = state;
  const visited = new Set();
  while (
    nextState.currentQuestion &&
    nextState.currentQuestion !== targetQuestionId &&
    !visited.has(nextState.currentQuestion)
  ) {
    const questionId = nextState.currentQuestion;
    const question = getQuestion(questionId);
    if (!question || !Object.prototype.hasOwnProperty.call(question, 'migrationDefault')) break;
    visited.add(questionId);
    const hasImportedAnswer = Object.prototype.hasOwnProperty.call(answers, questionId);
    const rawAnswer = hasImportedAnswer
      ? answers[questionId]
      : cloneValue(question.migrationDefault);
    const validation = validateAnswerForState(question, rawAnswer, nextState, {
      allowReplayOnlyOptions: true,
      allowMigrationDefault: !hasImportedAnswer,
    });
    if (!validation.valid) {
      addQuarantine(quarantine, {
        source: hasImportedAnswer ? 'answers' : 'migration-default',
        questionId,
        answer: rawAnswer,
        reason: validation.reason,
      });
      if (hasImportedAnswer) consumed.add(questionId);
      break;
    }
    if (hasImportedAnswer) consumed.add(questionId);
    else {
      addQuarantine(quarantine, {
        source: 'migration-default',
        questionId,
        answer: validation.answer,
        reason: 'migration-default-requires-confirmation',
      });
    }
    path.push({ questionId, answer: cloneValue(validation.answer) });
    nextState = processRuntimeAnswer(nextState, questionId, validation.answer);
  }
  return nextState;
}

function replayImportedPath(rawPath = [], answers = {}) {
  const path = [];
  const quarantine = [];
  const retained = [];
  const consumedAnswerIds = new Set();
  const candidates = Array.isArray(rawPath) ? rawPath.map((entry) => ({ ...(entry ?? {}) })) : [];
  if (candidates.length > 0 && candidates[0]?.questionId !== 'A0') {
    candidates.unshift({
      questionId: 'A0',
      answer: Object.prototype.hasOwnProperty.call(answers, 'A0') ? answers.A0 : 'yes',
      __migrationSource: 'pre-gate-default',
    });
  }

  let state = createClassificationState({ productLawContext: runtimeLegalContext });
  let blocked = false;
  for (const entry of candidates) {
    const questionId = typeof entry?.questionId === 'string' ? entry.questionId : null;
    if (blocked || state.currentQuestion === null) {
      addQuarantine(quarantine, {
        source: 'answerPath',
        questionId,
        answer: entry?.answer,
        reason:
          state.currentQuestion === null
            ? 'answer-after-terminal-classification'
            : 'stale-after-invalid-answer',
      });
      continue;
    }
    const question = questionId ? getQuestion(questionId) : null;
    if (!question) {
      addQuarantine(quarantine, {
        source: 'answerPath',
        questionId,
        answer: entry?.answer,
        reason: 'unknown-question',
      });
      blocked = true;
      continue;
    }

    state = bridgeReplayMigrationDefaults(
      state,
      questionId,
      path,
      answers,
      consumedAnswerIds,
      quarantine,
    );
    if (state.currentQuestion !== questionId && isQuestionAddedToPath(state)) {
      retained.push(
        ...candidates.slice(candidates.indexOf(entry)).map((item) => ({
          questionId: item.questionId,
          answer: item.answer ?? answers[item.questionId],
        })),
      );
      retained.forEach((item) => consumedAnswerIds.add(item.questionId));
      break;
    }
    if (state.currentQuestion !== questionId) {
      addQuarantine(quarantine, {
        source: 'answerPath',
        questionId,
        answer: entry?.answer,
        reason: 'question-not-current-or-visible-in-replay-path',
      });
      blocked = true;
      continue;
    }

    const hasPathAnswer = Object.prototype.hasOwnProperty.call(entry, 'answer');
    const hasMappedAnswer = Object.prototype.hasOwnProperty.call(answers, questionId);
    if (!hasPathAnswer && !hasMappedAnswer) {
      addQuarantine(quarantine, {
        source: 'answerPath',
        questionId,
        answer: null,
        reason: 'missing-answer',
      });
      blocked = true;
      continue;
    }
    const rawAnswer = hasPathAnswer ? entry.answer : answers[questionId];
    const validation = validateAnswerForState(question, rawAnswer, state, {
      allowReplayOnlyOptions: true,
      allowMigrationDefault: entry.__migrationSource === 'pre-gate-default',
    });
    if (!validation.valid) {
      addQuarantine(quarantine, {
        source: entry.__migrationSource || (hasPathAnswer ? 'answerPath' : 'answers'),
        questionId,
        answer: rawAnswer,
        reason: validation.reason,
      });
      if (hasMappedAnswer) consumedAnswerIds.add(questionId);
      blocked = true;
      continue;
    }

    if (hasMappedAnswer) {
      consumedAnswerIds.add(questionId);
      if (hasPathAnswer) {
        const mappedValidation = validateAnswerForState(question, answers[questionId], state, {
          allowReplayOnlyOptions: true,
        });
        if (!mappedValidation.valid) {
          addQuarantine(quarantine, {
            source: 'answers',
            questionId,
            answer: answers[questionId],
            reason: mappedValidation.reason,
          });
        } else if (!valuesEqual(mappedValidation.answer, validation.answer)) {
          addQuarantine(quarantine, {
            source: 'answers',
            questionId,
            answer: answers[questionId],
            reason: 'answer-conflicts-with-answer-path',
          });
        }
      }
    }

    path.push({ questionId, answer: cloneValue(validation.answer) });
    if (entry.__migrationSource) {
      addQuarantine(quarantine, {
        source: entry.__migrationSource,
        questionId,
        answer: validation.answer,
        reason: 'migration-default-requires-confirmation',
      });
    }
    state = processRuntimeAnswer(state, questionId, validation.answer);
  }
  quarantineUnusedAnswers(answers, consumedAnswerIds, quarantine);
  return { path, state, quarantine, retained };
}

function inferValidatedReplayFromAnswers(answers = {}, confirmAgain = null) {
  const available =
    answers && typeof answers === 'object' && !Array.isArray(answers) ? { ...answers } : {};
  const path = [];
  const quarantine = [];
  const consumedAnswerIds = new Set();
  let state = createClassificationState({ productLawContext: runtimeLegalContext });
  const insertedScopeDefault =
    !Object.prototype.hasOwnProperty.call(available, 'A0') && Object.keys(available).length > 0;
  if (insertedScopeDefault) {
    available.A0 = 'yes';
  }

  const visited = new Set();
  while (state.currentQuestion && !visited.has(state.currentQuestion)) {
    const questionId = state.currentQuestion;
    const question = getQuestion(questionId);
    visited.add(questionId);
    // Its answer was taken out to be confirmed: the default never stands in for it.
    if (questionId === confirmAgain) break;
    const hasImportedAnswer = Object.prototype.hasOwnProperty.call(available, questionId);
    if (
      !hasImportedAnswer &&
      !Object.prototype.hasOwnProperty.call(question ?? {}, 'migrationDefault')
    ) {
      break;
    }
    const rawAnswer = hasImportedAnswer
      ? available[questionId]
      : cloneValue(question.migrationDefault);
    const validation = validateAnswerForState(question, rawAnswer, state, {
      allowReplayOnlyOptions: true,
      allowMigrationDefault: !hasImportedAnswer,
    });
    if (hasImportedAnswer) consumedAnswerIds.add(questionId);
    if (!validation.valid) {
      addQuarantine(quarantine, {
        source: hasImportedAnswer ? 'answers' : 'migration-default',
        questionId,
        answer: rawAnswer,
        reason: validation.reason,
      });
      break;
    }
    if (!hasImportedAnswer || (insertedScopeDefault && questionId === 'A0')) {
      addQuarantine(quarantine, {
        source: 'migration-default',
        questionId,
        answer: validation.answer,
        reason: 'migration-default-requires-confirmation',
      });
    }
    path.push({ questionId, answer: cloneValue(validation.answer) });
    state = processRuntimeAnswer(state, questionId, validation.answer);
  }
  const retained = [];
  if (state.currentQuestion) {
    const treeChanged =
      isQuestionAddedToPath(state) || (confirmAgain && state.currentQuestion === confirmAgain);
    for (const [questionId, answer] of Object.entries(available)) {
      if (consumedAnswerIds.has(questionId) || !getQuestion(questionId)) continue;
      retained.push({ questionId, answer });
      // Behind any other gap the answers also stay in the review: each one counts once it is confirmed.
      if (treeChanged) consumedAnswerIds.add(questionId);
    }
  }
  quarantineUnusedAnswers(available, consumedAnswerIds, quarantine);
  return { path, state, quarantine, retained };
}

function buildImportedClassificationReview(
  data,
  source,
  replayState,
  replayPath,
  quarantinedAnswers,
  { withoutResult = false, earlierRevision = null } = {},
) {
  // An assessment without a review of its own starts with none, never with that of the last one.
  const prior = cloneImportReview(
    data?.importedClassificationReview ?? source?.importedClassificationReview ?? {},
  );
  const replayed = exportAnswers(replayState);
  const completed = isComplete(replayState);
  const differences = [];
  // `readEuAiActExportState()` deliberately enriches the top-level runtime
  // projection for reports (for example, obligation IDs become full catalogue
  // records). Those report fields are not classification inputs and therefore
  // must not be compared with the lean flowchart replay. When a canonical
  // flowchart snapshot exists, compare that snapshot only. A root-shaped
  // import without `flowchart` still has its derived claims audited below.
  const containers = withoutResult
    ? []
    : [
        {
          label: source === data ? 'runtime' : 'flowchart',
          value: source,
        },
      ];

  for (const { label, value } of containers) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    for (const [importedField, replayedField] of DERIVED_IMPORT_FIELD_SPECS) {
      if (!Object.prototype.hasOwnProperty.call(value, importedField)) continue;
      const importedValue = comparableDerivedValue(
        replayedField,
        importedField === 'aiActRiskClass'
          ? gpaiModelClass(value[importedField], replayed)
          : value[importedField],
      );
      const replayedValue = comparableDerivedValue(replayedField, replayed[replayedField]);
      if (!valuesEqual(importedValue, replayedValue)) {
        differences.push({
          source: label,
          field: importedField,
          importedValue,
          replayedValue,
          reason: 'imported-derived-field-disagrees-with-validated-replay',
        });
      }
    }
    for (const alias of ['classification', 'riskClassification']) {
      if (!Object.prototype.hasOwnProperty.call(value, alias)) continue;
      if (!valuesEqual(gpaiModelClass(value[alias], replayed), replayed.aiActRiskClass)) {
        differences.push({
          source: label,
          field: alias,
          importedValue: cloneAuditValue(value[alias]),
          replayedValue: cloneAuditValue(replayed.aiActRiskClass),
          reason: 'imported-derived-field-disagrees-with-validated-replay',
        });
      }
    }
    if (
      Object.prototype.hasOwnProperty.call(value, 'completed') &&
      Boolean(value.completed) !== completed
    ) {
      differences.push({
        source: label,
        field: 'completed',
        importedValue: Boolean(value.completed),
        replayedValue: completed,
        reason: 'imported-derived-field-disagrees-with-validated-replay',
      });
    }
  }

  // The answers are as good as before when only the rules changed: the new result is confirmed once.
  const rulesChanged =
    earlierRevision !== null && isExplainedByRuleChanges(differences, earlierRevision);
  const mismatches = [
    ...prior.derivedFieldMismatches,
    ...differences.map((item) => (rulesChanged ? { ...item, source: RULE_CHANGE_SOURCE } : item)),
  ];
  const requiresDerivedReconfirmation = mismatches.some(
    (item) =>
      !isRuleChange(item) &&
      item.reason === 'imported-derived-field-disagrees-with-validated-replay',
  );
  const reconfirmationQuestionIds = requiresDerivedReconfirmation
    ? [
        ...new Set([
          ...prior.reconfirmationQuestionIds,
          ...(Array.isArray(replayPath)
            ? replayPath.map((entry) => String(entry?.questionId || '').trim()).filter(Boolean)
            : []),
        ]),
      ]
    : prior.reconfirmationQuestionIds;

  return cloneImportReview({
    ...prior,
    quarantinedAnswers: [
      ...prior.quarantinedAnswers,
      ...(Array.isArray(quarantinedAnswers) ? quarantinedAnswers : []),
    ],
    derivedFieldMismatches: mismatches,
    reconfirmationQuestionIds,
  });
}

function revalidateRuntimePathForLegalContext() {
  const answers = migrateMachineryAnswers(
    Object.fromEntries(answerPath.map((entry) => [entry.questionId, cloneValue(entry.answer)])),
    runtimeLegalContext.legalLayer,
  );
  const migratedPath = migrateMachineryAnswerPath(
    answerPath,
    runtimeLegalContext.legalLayer,
    answers,
  );
  const replay = replayImportedPath(migratedPath, answers);
  answerPath = replay.path;
  flowState = replay.state;
  retainedAnswers = normalizeRetainedAnswers(replay.retained, retainedAnswers);
  for (const item of replay.quarantine) {
    appendQuarantinedAnswer({ ...item, source: 'legal-layer-replay' });
  }
  if (selectedAnswer != null) {
    const validation = validateAnswerForState(getCurrentQuestion(), selectedAnswer, flowState);
    if (validation.valid) {
      selectedAnswer = cloneValue(validation.answer);
    } else {
      appendQuarantinedAnswer({
        source: 'legal-layer-selected-answer',
        questionId: getCurrentQuestion()?.id ?? null,
        answer: selectedAnswer,
        reason: validation.reason,
      });
      selectedAnswer = null;
    }
  }
}

function getCurrentQuestion() {
  return flowState.currentQuestion ? getQuestion(flowState.currentQuestion) : null;
}

/**
 * Read the active question from the runtime.
 *
 * @returns {object|null}
 */
export function getModernAiActCurrentQuestion() {
  return getCurrentQuestion();
}

function getEntityRolesForState(state) {
  const entityType = state?.answers?.E1 ?? state?.entityProps?.entityType ?? null;
  const effectiveEntityType =
    state?.becomeProvider === true || hasArt25ProviderHandover(state)
      ? 'provider'
      : entityType;
  // A product manufacturer that meets no criterion of E3 is offered its additional roles only.
  const outsideManufacturerRole =
    entityType === 'productManufacturer' &&
    Array.isArray(state?.answers?.E3) &&
    state.answers.E3.every((value) => value === 'none');
  return [
    ...new Set(
      [effectiveEntityType, entityType, ...resolveArt50Roles(state)].filter(
        (role) => role && !(outsideManufacturerRole && role === 'productManufacturer'),
      ),
    ),
  ];
}

function isOptionVisibleForState(option, state) {
  if (!option || option.hidden === true) return false;
  if (option.requiresHighRisk === true && state?.highRisk !== true) return false;
  if (
    option.art50Role === 'deployer' &&
    Array.isArray(state?.exclusions) &&
    state.exclusions.includes('personalUse')
  ) {
    return false;
  }
  if (Array.isArray(option.visibleFor) && option.visibleFor.length > 0) {
    if (!getEntityRolesForState(state).some((role) => option.visibleFor.includes(role))) {
      return false;
    }
  }
  if (
    Array.isArray(option.visibleForLegalLayers) &&
    option.visibleForLegalLayers.length > 0 &&
    !option.visibleForLegalLayers.includes(runtimeLegalContext.legalLayer)
  ) {
    return false;
  }
  return true;
}

/**
 * Return the options visible for the active runtime context.
 *
 * @param {object|null} [question]
 * @returns {object[]}
 */
export function getModernAiActVisibleOptions(question = getCurrentQuestion()) {
  return (question?.options ?? []).filter((option) => isOptionVisibleForState(option, flowState));
}

function getOption(question, value) {
  return question?.options?.find((option) => option.value === value) ?? null;
}

function getExclusiveValues(question) {
  return new Set(
    (question?.options ?? [])
      .filter((option) => option.exclusive === true || option.value === 'none')
      .map((option) => option.value),
  );
}

function expandMultiValues(question, answer) {
  return (Array.isArray(answer) ? answer : answer == null || answer === '' ? [] : [answer]).flatMap(
    (value) => {
      if (typeof value !== 'string') return [value];
      if (question?.id === 'HR5' && value === 'yes') return 'yes';
      if (question?.id === 'HR5' && value === 'no') {
        return ['narrowProceduralTask', 'noSignificantRisk', 'noProfiling', 'documentedAssessment'];
      }
      if (question?.id === 'R5' && value === 'yes') return 'publicBodyOrService';
      if (question?.id === 'R5' && value === 'no') return 'none';
      return value;
    },
  );
}

function applyExclusiveMultiSelection(question, values) {
  const exclusiveValues = getExclusiveValues(question);
  const lastExclusiveIndex = values.findLastIndex((value) => exclusiveValues.has(value));

  if (lastExclusiveIndex < 0) return [...new Set(values)];
  if (lastExclusiveIndex === values.length - 1) {
    return [values[lastExclusiveIndex]];
  }
  return [...new Set(values.filter((value) => !exclusiveValues.has(value)))];
}

function normalizeMultiSelection(question, answer) {
  const optionValues = new Set((question?.options ?? []).map((option) => option.value));
  const values = expandMultiValues(question, answer)
    .filter((value) => typeof value === 'string')
    .filter((value) => optionValues.size === 0 || optionValues.has(value));
  return applyExclusiveMultiSelection(question, values);
}

function normalizeAnswerForQuestion(question, answer) {
  if (!question) return answer;
  if (question.id === 'HR3') {
    if (answer === 'yes') return 'requiredHealthSafety';
    if (answer === 'no') return 'notRequired';
  }
  if (question.type === 'multi') {
    return normalizeMultiSelection(question, answer);
  }
  return Array.isArray(answer) ? answer[0] : answer;
}

function validateAnswerForState(question, answer, state, options = {}) {
  if (!question || state?.currentQuestion !== question.id) {
    return { valid: false, answer: null, reason: 'question-not-current-or-visible-in-replay-path' };
  }
  const visibleValues = new Set(
    (question.options ?? [])
      .filter((option) => isOptionVisibleForState(option, state))
      .map((option) => option.value),
  );
  const replayOnlyValues =
    options.allowReplayOnlyOptions === true
      ? (REPLAY_ONLY_OPTION_VALUES[question.id] ?? new Set())
      : new Set();

  if (question.type === 'multi') {
    if (!Array.isArray(answer) && typeof answer !== 'string') {
      return { valid: false, answer: null, reason: 'invalid-multi-answer-type' };
    }
    const expanded = expandMultiValues(question, answer);
    if (expanded.length === 0 || expanded.some((value) => typeof value !== 'string' || !value)) {
      return { valid: false, answer: null, reason: 'empty-or-invalid-multi-answer' };
    }
    const invalid = expanded.filter(
      (value) => !visibleValues.has(value) && !replayOnlyValues.has(value),
    );
    if (invalid.length > 0) {
      return {
        valid: false,
        answer: null,
        reason: 'unknown-hidden-or-inapplicable-option',
      };
    }
    const normalized = applyExclusiveMultiSelection(question, expanded);
    if (normalized.length === 0) {
      return { valid: false, answer: null, reason: 'empty-or-invalid-multi-answer' };
    }
    return { valid: true, answer: normalized, reason: null };
  }

  if (Array.isArray(answer) && answer.length !== 1) {
    return { valid: false, answer: null, reason: 'invalid-single-answer-cardinality' };
  }
  const rawValue = Array.isArray(answer) ? answer[0] : answer;
  if (typeof rawValue !== 'string' || !rawValue) {
    return { valid: false, answer: null, reason: 'invalid-single-answer-type' };
  }
  const normalized = normalizeAnswerForQuestion(question, rawValue);
  const migrationDefaultAllowed =
    options.allowMigrationDefault === true &&
    Object.prototype.hasOwnProperty.call(question, 'migrationDefault') &&
    valuesEqual(normalized, normalizeAnswerForQuestion(question, question.migrationDefault));
  if (!visibleValues.has(normalized) && !replayOnlyValues.has(normalized) && !migrationDefaultAllowed) {
    return { valid: false, answer: null, reason: 'unknown-hidden-or-inapplicable-option' };
  }
  return { valid: true, answer: normalized, reason: null };
}

function markTouched() {
  runtimeTouched = true;
}

function getCompletedPathAwareProgress(progress) {
  const answered = Math.max(
    answerPath.length,
    Number(progress?.current) || 0,
    Object.keys(flowState.answers ?? {}).length,
  );
  return {
    answered,
    total: answered,
    percentage: answered > 0 ? 100 : 0,
    pathAware: true,
    catalogAnswered: Number(progress?.current) || 0,
    catalogTotal: Number(progress?.total) || EU_AI_ACT_CATALOG_TOTAL,
  };
}

/**
 * Read the progress shape expected by the header/status bridge.
 *
 * @returns {{answered:number,total:number,percentage:number,currentQuestion:string|null,completed:boolean,pathAware:boolean,catalogAnswered:number,catalogTotal:number}}
 */
export function getModernEuAiActProgress() {
  const progress = getProgress(flowState);
  const completed = isComplete(flowState);
  const pathProgress = completed ? getCompletedPathAwareProgress(progress) : null;
  return {
    answered: pathProgress?.answered ?? progress.current ?? 0,
    total: pathProgress?.total ?? progress.total ?? EU_AI_ACT_CATALOG_TOTAL,
    percentage: pathProgress?.percentage ?? progress.percentage ?? 0,
    currentQuestion: flowState.currentQuestion ?? null,
    completed,
    pathAware: pathProgress?.pathAware === true,
    catalogAnswered: pathProgress?.catalogAnswered ?? progress.current ?? 0,
    catalogTotal: pathProgress?.catalogTotal ?? progress.total ?? EU_AI_ACT_CATALOG_TOTAL,
  };
}

function notifyProgressChanged() {
  if (typeof window === 'undefined') return;
  const progress = getModernEuAiActProgress();
  try {
    window.dispatchEvent(new CustomEvent('rkf:aiact:progress-changed', { detail: progress }));
  } catch (_) {
    // Non-browser test environments can lack CustomEvent.
  }
  requestStatusPillRefresh({ source: 'eu-ai-act-runtime', euAiActProgress: progress });
}

function broadcastInitialProgressWhenReady() {
  if (typeof window === 'undefined') return;
  const broadcast = () => notifyProgressChanged();
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        setTimeout(broadcast, 0);
      },
      { once: true },
    );
    return;
  }
  setTimeout(broadcast, 0);
}

function syncAiactStore({ preserveCentralCompliance = true } = {}) {
  const existing = getState('aiact') ?? {};
  const localCompliance = migrateEuAiActComplianceChecks({
    checks: complianceChecks,
    schemaVersion: complianceKeySchemaVersion,
    orphans: complianceCheckOrphans,
  });
  const centralCompliance = migrateEuAiActComplianceChecks({
    checks: existing.complianceChecks || {},
    schemaVersion: existing.complianceKeySchemaVersion || '',
    orphans: existing.complianceCheckOrphans || [],
  });
  const localAttestations =
    complianceAttestationSchemaVersion === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? normalizeEuAiActComplianceCheckAttestations(complianceCheckAttestations)
      : {};
  const centralHasAttestations =
    Object.prototype.hasOwnProperty.call(existing, 'complianceCheckAttestations') ||
    Object.prototype.hasOwnProperty.call(existing, 'complianceAttestationSchemaVersion');
  const centralAttestations =
    existing.complianceAttestationSchemaVersion === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? normalizeEuAiActComplianceCheckAttestations(existing.complianceCheckAttestations)
      : {};
  if (preserveCentralCompliance) {
    // Checklist and evidence controls write complete replacement snapshots to
    // the central store. Presence therefore means replace (including `{}`),
    // never merge: merging cannot represent a deletion and resurrects stale
    // runtime keys after a clear/import.
    const centralHasChecks = Object.prototype.hasOwnProperty.call(existing, 'complianceChecks');
    const centralHasEvidence = Object.prototype.hasOwnProperty.call(existing, 'complianceEvidence');
    complianceChecks = cloneRecord(
      centralHasChecks ? centralCompliance.checks : localCompliance.checks,
    );
    complianceEvidence = cloneRecord(
      centralHasEvidence ? existing.complianceEvidence : complianceEvidence,
    );
    complianceCheckOrphans = centralHasChecks ? centralCompliance.orphans : localCompliance.orphans;
    complianceCheckMigration = centralHasChecks
      ? centralCompliance.migration
      : localCompliance.migration;
    complianceCheckAttestations = centralHasAttestations
      ? centralAttestations
      : centralHasChecks
        ? {}
        : localAttestations;
  } else {
    complianceChecks = cloneRecord(localCompliance.checks);
    complianceCheckOrphans = localCompliance.orphans;
    complianceCheckMigration = localCompliance.migration;
    complianceCheckAttestations = localAttestations;
  }
  complianceCheckAttestations = Object.fromEntries(
    Object.entries(complianceCheckAttestations).filter(([key]) => complianceChecks[key] === true),
  );
  complianceKeySchemaVersion = EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION;
  complianceAttestationSchemaVersion = EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION;
  resetStoreState('aiact');
  setState('aiact', readModernEuAiActRuntimeState({ includeEmpty: true }));
  notifyProgressChanged();
}

function advanceWithAnswer(answer) {
  const question = getCurrentQuestion();
  if (!question) return readModernEuAiActRuntimeState({ includeEmpty: true });

  const validation = validateAnswerForState(question, answer, flowState);
  if (!validation.valid) {
    appendQuarantinedAnswer({
      source: 'live-next',
      questionId: question.id,
      answer,
      reason: validation.reason,
    });
    selectedAnswer = null;
    markTouched();
    syncAiactStore();
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  const normalizedAnswer = validation.answer;
  // A valid user answer confirms this question only. Unresolved defaults,
  // quarantined answers on other questions and imported legal-status findings
  // remain review-required until their own explicit reassessment.
  confirmImportedAnswerForQuestion(question.id);
  assessmentAsOf = runtimeLegalStatus?.asOfDate || assessmentAsOf;
  answerPath = [...answerPath, { questionId: question.id, answer: cloneValue(normalizedAnswer) }];
  flowState = recomputeFromPath(answerPath);
  // Completing the check anew gives a result under the present rules.
  if (isComplete(flowState)) settleRuleChange();
  retainedAnswers = isComplete(flowState)
    ? []
    : retainedAnswers.filter((entry) => entry.questionId !== question.id);
  selectedAnswer = null;
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Read the runtime state in an exporter-friendly shape.
 *
 * @param {{includeEmpty?: boolean}} [options]
 * @returns {object}
 */
export function readModernEuAiActRuntimeState(options = {}) {
  if (!runtimeTouched && options.includeEmpty !== true) {
    return {};
  }

  const exported = exportAnswers(flowState);
  const answers = { ...(exported.answers ?? {}) };
  const progress = getProgress(flowState);
  const obligations = exported.obligations ?? [];
  const classification = exported.aiActRiskClass ?? exported.result ?? null;

  return {
    schemaVersion: EU_AI_ACT_RUNTIME_SCHEMA_VERSION,
    source: 'modern-flowchart-engine',
    currentQuestion: exported.currentQuestion,
    selectedAnswer: cloneValue(selectedAnswer),
    answers,
    classificationQuestions: answers,
    flowchart: exported,
    progress,
    completed: isComplete(flowState),
    result: exported.result,
    classification,
    riskClassification: classification,
    aiActRiskClass: exported.aiActRiskClass,
    highRisk: exported.highRisk === true,
    highRiskBasis: exported.highRiskBasis ?? [],
    prohibited: exported.prohibited === true,
    prohibitedPractices: exported.prohibitedPractices ?? [],
    transparencyFunctions: exported.transparencyFunctions ?? [],
    art50Roles: resolveArt50Roles(flowState),
    entityRoles: resolveArt50Roles(flowState),
    exclusions: exported.exclusions ?? [],
    entityType: answers.E1 ?? exported.entityProps?.entityType ?? null,
    entityProps: cloneRecord(exported.entityProps),
    effectiveEntityType:
      exported.becomeProvider === true || hasArt25ProviderHandover(flowState)
        ? 'provider'
        : (answers.E1 ?? exported.entityProps?.entityType ?? null),
    becomeProvider: exported.becomeProvider === true,
    prospectiveArt25Provider: hasArt25ProviderHandover(flowState),
    isGPAI: exported.isGPAI === true,
    gpaiSystemicRisk: exported.gpaiSystemicRisk === true,
    obligations,
    statusNotes: exported.statusNotes ?? [],
    productLawContext: exported.productLawContext ?? createProductLawContext(runtimeLegalContext),
    legalStatusVerification: {
      schemaVersion: runtimeLegalStatus?.schemaVersion || '',
      asOfDate: runtimeLegalStatus?.asOfDate || '',
      legalStatus: runtimeLegalStatus?.legalStatus || '',
      operativeLayer: runtimeLegalStatus?.operativeLayer || AI_ACT_LEGAL_LAYERS.CURRENT_LAW,
      bindingLevel: runtimeLegalStatus?.bindingLevel || '',
      verifiedAt: runtimeLegalStatus?.verifiedAt || '',
      ojPublicationDate: runtimeLegalStatus?.ojPublicationDate ?? null,
      entryIntoForce: runtimeLegalStatus?.entryIntoForce ?? null,
      applicableFrom: runtimeLegalStatus?.applicableFrom ?? null,
      reviewRequired: runtimeLegalStatus?.reviewRequired === true,
      reviewReasons: [...runtimeLegalReviewReasons],
    },
    assessmentAsOf,
    assessmentFacts: cloneRecord(exported.assessmentFacts),
    futureProhibitionPractices: exported.futureProhibitionPractices ?? [],
    legalStatusReviewReasons: [...runtimeLegalReviewReasons],
    complianceChecks: cloneRecord(complianceChecks),
    complianceEvidence: cloneRecord(complianceEvidence),
    complianceKeySchemaVersion,
    complianceCheckOrphans: complianceCheckOrphans.map((item) => ({
      ...item,
      candidateControlIds: [...(item.candidateControlIds || [])],
    })),
    complianceCheckMigration: complianceCheckMigration
      ? {
          ...complianceCheckMigration,
          mappings: (complianceCheckMigration.mappings || []).map((item) => ({ ...item })),
        }
      : null,
    complianceAttestationSchemaVersion,
    complianceCheckAttestations: normalizeEuAiActComplianceCheckAttestations(
      complianceCheckAttestations,
    ),
    importedClassificationReview: cloneImportReview(),
    answerPath: answerPath.map((entry) => ({
      questionId: entry.questionId,
      answer: cloneValue(entry.answer),
    })),
    retainedAnswers: normalizeRetainedAnswers(retainedAnswers),
    questionnaireRevision: EU_AI_ACT_QUESTIONNAIRE_REVISION,
    classificationFinalized: exported.classificationFinalized === true,
  };
}

/**
 * Set a single-choice answer for the active question.
 *
 * @param {string} value
 * @returns {object}
 */
export function selectModernAiActOption(value) {
  if (value == null || value === '') {
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  const question = getCurrentQuestion();
  const validation = validateAnswerForState(question, String(value), flowState);
  if (!validation.valid) {
    appendQuarantinedAnswer({
      source: 'live-select',
      questionId: question?.id ?? null,
      answer: value,
      reason: validation.reason,
    });
    selectedAnswer = null;
    markTouched();
    syncAiactStore();
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  selectedAnswer = cloneValue(validation.answer);
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Toggle a multi-choice answer for the active question.
 *
 * @param {string} value
 * @param {boolean} [exclusive]
 * @returns {object}
 */
export function toggleModernAiActOption(value, exclusive = false) {
  if (value == null || value === '') {
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }

  const question = getCurrentQuestion();
  if (!question || question.type !== 'multi') {
    appendQuarantinedAnswer({
      source: 'live-toggle',
      questionId: question?.id ?? null,
      answer: value,
      reason: 'multi-toggle-used-for-non-multi-question',
    });
    markTouched();
    syncAiactStore();
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  const normalizedValue = String(value);
  const optionValidation = validateAnswerForState(question, normalizedValue, flowState);
  if (!optionValidation.valid) {
    appendQuarantinedAnswer({
      source: 'live-toggle',
      questionId: question.id,
      answer: value,
      reason: optionValidation.reason,
    });
    markTouched();
    syncAiactStore();
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  const option = getOption(question, normalizedValue);
  const exclusiveValues = getExclusiveValues(question);
  const isExclusive =
    exclusive === true || option?.exclusive === true || exclusiveValues.has(normalizedValue);
  const current = normalizeMultiSelection(question, selectedAnswer);

  if (current.includes(normalizedValue)) {
    selectedAnswer = current.filter((item) => item !== normalizedValue);
  } else if (isExclusive) {
    selectedAnswer = [normalizedValue];
  } else {
    selectedAnswer = current.filter((item) => !exclusiveValues.has(item)).concat(normalizedValue);
  }

  if (selectedAnswer.length > 0) {
    const selectionValidation = validateAnswerForState(question, selectedAnswer, flowState);
    if (!selectionValidation.valid) {
      appendQuarantinedAnswer({
        source: 'live-toggle',
        questionId: question.id,
        answer: selectedAnswer,
        reason: selectionValidation.reason,
      });
      selectedAnswer = null;
    } else {
      selectedAnswer = cloneValue(selectionValidation.answer);
    }
  }

  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Advance the wizard using the currently selected answer.
 *
 * @returns {object}
 */
export function nextModernAiActQuestion() {
  const question = getCurrentQuestion();
  if (!question || selectedAnswer == null) {
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }
  return advanceWithAnswer(selectedAnswer);
}

/**
 * Confirm the result that changed rules give for the stored answers. Answers and ticks stay as they are.
 *
 * @returns {object}
 */
export function confirmModernAiActRuleChange() {
  settleRuleChange();
  assessmentAsOf = runtimeLegalStatus?.asOfDate || assessmentAsOf;
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Move back one question and restore the answer as the pending selection.
 *
 * @returns {object}
 */
export function backModernAiActQuestion() {
  if (answerPath.length === 0) {
    return readModernEuAiActRuntimeState({ includeEmpty: true });
  }

  const previous = answerPath[answerPath.length - 1];
  answerPath = answerPath.slice(0, -1);
  flowState = recomputeFromPath(answerPath);
  selectedAnswer = cloneValue(previous.answer);
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Re-open the first answered question in a completed progress section.
 *
 * @param {string} section
 * @returns {object}
 */
export function jumpModernAiActToSection(section) {
  const targetSection = String(section || '').trim();
  if (!targetSection) return readModernEuAiActRuntimeState({ includeEmpty: true });

  const index = answerPath.findIndex(
    (entry) => getQuestion(entry.questionId)?.section === targetSection,
  );
  if (index < 0) return readModernEuAiActRuntimeState({ includeEmpty: true });

  const target = answerPath[index];
  answerPath = answerPath.slice(0, index);
  flowState = recomputeFromPath(answerPath);
  selectedAnswer = cloneValue(target.answer);
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Restart the runtime.
 *
 * @returns {object}
 */
export function restartModernAiActRuntime(verificationOptions = {}) {
  const resolvedLegal = resolveRuntimeLegalContext(verificationOptions);
  runtimeLegalContext = resolvedLegal.context;
  runtimeLegalReviewReasons = [...resolvedLegal.reviewReasons];
  runtimeLegalStatus = resolvedLegal.status;
  flowState = createClassificationState({ productLawContext: runtimeLegalContext });
  answerPath = [];
  retainedAnswers = [];
  selectedAnswer = null;
  complianceChecks = {};
  complianceEvidence = {};
  complianceKeySchemaVersion = EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION;
  complianceCheckOrphans = [];
  complianceCheckMigration = null;
  complianceAttestationSchemaVersion = EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION;
  complianceCheckAttestations = {};
  importedClassificationReview = createEmptyImportReview();
  assessmentAsOf = runtimeLegalStatus?.asOfDate || null;
  markTouched();
  syncAiactStore({ preserveCentralCompliance: false });
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Restore a runtime snapshot from persisted data.
 *
 * @param {object} data
 * @param {{imported?: boolean}} [options] imported: the data comes from a file, not from this
 *   application's own storage
 * @returns {object}
 */
export function restoreModernAiActRuntime(data, { imported = false } = {}) {
  const source = data?.flowchart ?? data ?? {};
  const importedProductLawContext = source?.productLawContext ?? data?.productLawContext ?? {};
  const importedVerification =
    data?.legalStatusVerification ??
    source?.legalStatusVerification ??
    data?.legalSourceSnapshot?.legalStatus ??
    null;
  const verificationOptions =
    importedVerification && typeof importedVerification === 'object'
      ? {
          asOfDate: importedVerification.asOfDate ?? data?.assessmentAsOf,
          verifiedAt: importedVerification.verifiedAt,
          ojPublicationDate: importedVerification.ojPublicationDate,
          ojPublicationVerified: importedVerification.ojPublicationVerified === true,
        }
      : { asOfDate: data?.assessmentAsOf };
  Object.keys(verificationOptions).forEach((key) => {
    if (verificationOptions[key] == null || verificationOptions[key] === '')
      delete verificationOptions[key];
  });
  // Imported timestamps describe the historical assessment. They never move
  // the operative runtime clock or legal layer; those are resolved afresh from
  // the trusted current source registry.
  const importedLegalAsOfDate = verificationOptions.asOfDate ?? null;
  const resolvedLegal = resolveRuntimeLegalContext();
  runtimeLegalContext = resolvedLegal.context;
  runtimeLegalReviewReasons = [...resolvedLegal.reviewReasons];
  runtimeLegalStatus = resolvedLegal.status;
  const importedLegalNeedsReview = restoredLegalStatusNeedsReview(
    importedLegalAsOfDate,
    {
      ojPublicationDate: importedVerification?.ojPublicationDate,
      entryIntoForce: importedVerification?.entryIntoForce,
    },
    runtimeLegalStatus,
    { imported },
  );
  assessmentAsOf =
    data?.assessmentAsOf ??
    source?.assessmentAsOf ??
    importedLegalAsOfDate ??
    importedProductLawContext?.asOfDate ??
    runtimeLegalStatus?.asOfDate ??
    null;
  if (importedLegalNeedsReview) {
    runtimeLegalReviewReasons.push(
      'historical-import-as-of-revalidated-against-current-trusted-status',
    );
  }
  if (
    normalizeAiActLegalLayer(importedProductLawContext.legalLayer ?? data?.legalLayer) ===
      AI_ACT_LEGAL_LAYERS.IN_FORCE &&
    runtimeLegalContext.legalLayer !== AI_ACT_LEGAL_LAYERS.IN_FORCE
  ) {
    runtimeLegalReviewReasons.push('untrusted-imported-in-force-layer-ignored');
  }
  if (
    importedProductLawContext.nciiCsamApplicable === true &&
    runtimeLegalContext.nciiCsamApplicable !== true
  ) {
    runtimeLegalReviewReasons.push('untrusted-imported-ncii-csam-applicability-ignored');
  }
  const importedCompliance = migrateEuAiActComplianceChecks({
    checks: source?.complianceChecks ?? data?.complianceChecks ?? {},
    schemaVersion: source?.complianceKeySchemaVersion ?? data?.complianceKeySchemaVersion ?? '',
    orphans: source?.complianceCheckOrphans ?? data?.complianceCheckOrphans ?? [],
  });
  complianceChecks = cloneRecord(importedCompliance.checks);
  complianceKeySchemaVersion = importedCompliance.schemaVersion;
  complianceCheckOrphans = importedCompliance.orphans;
  complianceCheckMigration = importedCompliance.migration;
  const importedAttestationSchema =
    source?.complianceAttestationSchemaVersion ?? data?.complianceAttestationSchemaVersion ?? '';
  complianceAttestationSchemaVersion = EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION;
  complianceCheckAttestations =
    importedAttestationSchema === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? Object.fromEntries(
          Object.entries(
            normalizeEuAiActComplianceCheckAttestations(
              source?.complianceCheckAttestations ?? data?.complianceCheckAttestations ?? {},
            ),
          ).filter(([key]) => complianceChecks[key] === true),
        )
      : {};
  complianceEvidence = cloneRecord(source?.complianceEvidence ?? data?.complianceEvidence);
  const sourceAnswers =
    source?.answers && typeof source.answers === 'object' && !Array.isArray(source.answers)
      ? source.answers
      : null;
  const rootAnswers =
    data?.answers && typeof data.answers === 'object' && !Array.isArray(data.answers)
      ? data.answers
      : null;
  const classificationAnswers =
    data?.classificationQuestions &&
    typeof data.classificationQuestions === 'object' &&
    !Array.isArray(data.classificationQuestions)
      ? data.classificationQuestions
      : null;
  let answers = migrateMachineryAnswers(
    sourceAnswers ?? rootAnswers ?? classificationAnswers ?? {},
    runtimeLegalContext.legalLayer,
  );
  const preReplayQuarantine = [];
  for (const [alias, candidate] of [
    ['runtime.answers', rootAnswers],
    ['runtime.classificationQuestions', classificationAnswers],
  ]) {
    if (!sourceAnswers || !candidate || candidate === sourceAnswers) continue;
    for (const [questionId, answer] of Object.entries(candidate)) {
      if (!Object.prototype.hasOwnProperty.call(sourceAnswers, questionId)) {
        addQuarantine(preReplayQuarantine, {
          source: alias,
          questionId,
          answer,
          reason: 'non-canonical-answer-alias',
        });
      } else if (!valuesEqual(sourceAnswers[questionId], answer)) {
        addQuarantine(preReplayQuarantine, {
          source: alias,
          questionId,
          answer,
          reason: 'answer-alias-conflict',
        });
      }
    }
  }

  const hasRootAnswerPath = Array.isArray(data?.answerPath);
  const hasSourceAnswerPath = Array.isArray(source?.answerPath);
  const hasHistory = Array.isArray(source?.history);
  const storedPath = hasRootAnswerPath
    ? data.answerPath
    : hasSourceAnswerPath
      ? source.answerPath
      : hasHistory
        ? source.history.map((questionId) => ({ questionId, answer: answers[questionId] }))
        : null;
  // An answer given before the question gained options is asked again together with what follows.
  const confirmAgain = questionToConfirmAgain(
    storedPath ?? Object.entries(answers).map(([questionId, answer]) => ({ questionId, answer })),
    questionnaireRevisionOf(data),
  );
  const reopened = [];
  if (confirmAgain) {
    const later = storedPath
      ? storedPath.slice(storedPath.findIndex((entry) => entry?.questionId === confirmAgain))
      : [{ questionId: confirmAgain }];
    const laterIds = new Set(later.map((entry) => entry?.questionId));
    for (const entry of later) {
      reopened.push({
        questionId: entry?.questionId,
        answer: entry?.answer ?? answers[entry?.questionId],
      });
    }
    answers = Object.fromEntries(Object.entries(answers).filter(([id]) => !laterIds.has(id)));
  }
  const beforeReopened = (path) =>
    confirmAgain ? path.slice(0, path.length - reopened.length) : path;
  let replay;
  if (hasRootAnswerPath || hasSourceAnswerPath) {
    const rawPath = beforeReopened(storedPath);
    const migratedPath = migrateMachineryAnswerPath(
      rawPath,
      runtimeLegalContext.legalLayer,
      answers,
    );
    replay = replayImportedPath(migratedPath, answers);
  } else if (hasHistory) {
    const historyPath = beforeReopened(source.history).map((questionId) => ({ questionId }));
    replay = replayImportedPath(
      migrateMachineryAnswerPath(historyPath, runtimeLegalContext.legalLayer, answers),
      answers,
    );
  } else {
    replay = inferValidatedReplayFromAnswers(answers, confirmAgain);
  }

  answerPath = replay.path;
  flowState = replay.state;
  const openAtAddedQuestion =
    isQuestionAddedToPath(flowState) ||
    (confirmAgain !== null && flowState.currentQuestion === confirmAgain);
  retainedAnswers = isComplete(flowState)
    ? []
    : normalizeRetainedAnswers(reopened, replay.retained, data?.retainedAnswers ?? []);
  const quarantined = [...preReplayQuarantine, ...replay.quarantine];
  const storedRevision = questionnaireRevisionOf(data);
  // Only an intact check of this application is measured by the rules it was made under.
  const earlierRevision =
    !imported && quarantined.length === 0 && storedRevision < EU_AI_ACT_QUESTIONNAIRE_REVISION
      ? storedRevision
      : null;
  const unfinished =
    !isComplete(flowState) && data?.completed !== true && source?.classificationFinalized !== true;
  importedClassificationReview = buildImportedClassificationReview(
    data,
    source,
    flowState,
    replay.path,
    quarantined,
    {
      // Open at a question added since, or left unfinished before the rules changed.
      withoutResult: openAtAddedQuestion || (earlierRevision !== null && unfinished),
      earlierRevision,
    },
  );
  if (importedLegalNeedsReview) {
    importedClassificationReview = cloneImportReview({
      ...importedClassificationReview,
      reasons: [...importedClassificationReview.reasons, 'historical-legal-status-revalidated'],
      derivedFieldMismatches: [
        ...importedClassificationReview.derivedFieldMismatches,
        {
          source: 'legalStatusVerification',
          field: 'asOfDate',
          importedValue: importedLegalAsOfDate,
          replayedValue: runtimeLegalStatus?.asOfDate ?? null,
          reason: 'historical-import-does-not-control-operative-legal-status',
        },
      ],
    });
  }
  const importLegalReviewReasons = runtimeLegalReviewReasons.filter((reason) =>
    IMPORT_ONLY_LEGAL_REVIEW_REASONS.has(reason),
  );
  if (importLegalReviewReasons.length > 0) {
    // Rejected imported legal-layer/applicability claims are audit-relevant even
    // though they never control the operative replay. Fold them into the one
    // canonical review object consumed by Step 5 and every export projection so
    // a fail-closed correction cannot be presented as "confirmed" silently.
    importedClassificationReview = cloneImportReview({
      ...importedClassificationReview,
      reasons: [...importedClassificationReview.reasons, ...importLegalReviewReasons],
    });
  }
  const { derivedFieldMismatches: findings, reasons } = importedClassificationReview;
  const onlyRuleChanges = findings.length > 0 && findings.every(isRuleChange);
  if (
    answerPath.length > 0 &&
    (findings.some(
      (item) => !isRuleChange(item) && RECONFIRMABLE_IMPORT_MISMATCH_REASONS.has(item.reason),
    ) ||
      reasons.some(
        (reason) =>
          RECONFIRMABLE_IMPORT_REVIEW_REASONS.has(reason) &&
          !(onlyRuleChanges && reason === 'imported-derived-fields-ignored'),
      ))
  ) {
    importedClassificationReview = cloneImportReview({
      ...importedClassificationReview,
      reconfirmationQuestionIds: [
        ...new Set([
          ...importedClassificationReview.reconfirmationQuestionIds,
          ...answerPath.map((entry) => entry.questionId).filter(Boolean),
        ]),
      ],
    });
  }

  selectedAnswer = null;
  const hasSelectedAnswer =
    Object.prototype.hasOwnProperty.call(data ?? {}, 'selectedAnswer') ||
    Object.prototype.hasOwnProperty.call(source ?? {}, 'selectedAnswer');
  const importedSelectedAnswer = Object.prototype.hasOwnProperty.call(data ?? {}, 'selectedAnswer')
    ? data.selectedAnswer
    : source?.selectedAnswer;
  const nothingSelected = importedSelectedAnswer == null || importedSelectedAnswer.length === 0;
  if (hasSelectedAnswer && !nothingSelected) {
    const question = getCurrentQuestion();
    const validation = validateAnswerForState(question, importedSelectedAnswer, flowState);
    if (validation.valid) {
      selectedAnswer = cloneValue(validation.answer);
    } else {
      appendQuarantinedAnswer({
        source: 'selectedAnswer',
        questionId: question?.id ?? null,
        answer: importedSelectedAnswer,
        reason: validation.reason,
      });
    }
  }
  markTouched();
  syncAiactStore({ preserveCentralCompliance: false });
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Backward-compatible view selector. A string can select only current law or
 * the non-binding adopted-future planning view. A bare `in-force` string and
 * caller-supplied applicability flags always fail closed to current law.
 */
export function configureModernAiActLegalLayer(legalLayer, options = {}) {
  const requested = normalizeAiActLegalLayer(legalLayer);
  if (requested === AI_ACT_LEGAL_LAYERS.ADOPTED_FUTURE) {
    const pending = resolveRuntimeLegalContext({ asOfDate: options?.asOfDate });
    runtimeLegalContext = {
      ...pending.context,
      legalLayer: AI_ACT_LEGAL_LAYERS.ADOPTED_FUTURE,
      nciiCsamApplicable: false,
    };
    runtimeLegalReviewReasons = [...pending.reviewReasons];
    runtimeLegalStatus = pending.status;
  } else if (requested === AI_ACT_LEGAL_LAYERS.IN_FORCE) {
    const resolved = resolveRuntimeLegalContext(options);
    runtimeLegalContext = resolved.context;
    runtimeLegalReviewReasons = [...resolved.reviewReasons];
    runtimeLegalStatus = resolved.status;
    if (runtimeLegalContext.legalLayer !== requested) {
      runtimeLegalReviewReasons.push('unverified-in-force-layer-request-ignored');
    }
  } else {
    const baseline = resolveRuntimeLegalContext({ asOfDate: options?.asOfDate });
    runtimeLegalContext = {
      ...baseline.context,
      legalLayer: AI_ACT_LEGAL_LAYERS.CURRENT_LAW,
      nciiCsamApplicable: false,
    };
    runtimeLegalReviewReasons = [...baseline.reviewReasons];
    runtimeLegalStatus = baseline.status;
  }
  revalidateRuntimePathForLegalContext();
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

/**
 * Configure operative law from verifiable inputs. This is intentionally not
 * exposed on the browser global. `resolveAiActLegalStatus()` derives entry into
 * force and fails closed for an unverified OJ publication date.
 */
export function configureModernAiActLegalStatus(verificationOptions = {}) {
  const resolved = resolveRuntimeLegalContext(verificationOptions);
  runtimeLegalContext = resolved.context;
  runtimeLegalReviewReasons = [...resolved.reviewReasons];
  runtimeLegalStatus = resolved.status;
  revalidateRuntimePathForLegalContext();
  markTouched();
  syncAiactStore();
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}

export function hasModernEuAiActRuntimeData() {
  return runtimeTouched === true;
}

if (typeof window !== 'undefined') {
  // Consumers use the namespaced reader below; the status pill receives fresh
  // progress through the `rkf:status-pill-refresh`
  // event detail emitted by notifyProgressChanged() and the boot broadcast.
  window.__RKF_MODERN_EU_AI_ACT_PROGRESS__ = getModernEuAiActProgress;
  window.__RKF_MODERN_EU_AI_ACT_STATE__ = () => readModernEuAiActRuntimeState();
  window.__RKF_MODERN_EU_FLOW_ENGINE__ = {
    back: backModernAiActQuestion,
    next: nextModernAiActQuestion,
    readState: readModernEuAiActRuntimeState,
    restart: restartModernAiActRuntime,
    restore: restoreModernAiActRuntime,
    select: selectModernAiActOption,
    toggle: toggleModernAiActOption,
    goToSection: jumpModernAiActToSection,
    getCurrentQuestion: getModernAiActCurrentQuestion,
    getVisibleOptions: getModernAiActVisibleOptions,
  };
  window.__RKF_MODERN_EU_GO_TO_SECTION__ = jumpModernAiActToSection;
  broadcastInitialProgressWhenReady();
}
