/**
 * @file core/eu-ai-act-state.js
 * @module core/eu-ai-act-state
 *
 * Reader utilities for EU AI Act assessment state. The EU AI Act runtime owns
 * the flowchart state; the central `aiact` slice holds checklist and evidence.
 */

import { getState } from './state.js';
import { readModernEuAiActRuntimeState } from './eu-ai-act-runtime.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  readEuAiActComplianceCheckAttestations,
  readEuAiActComplianceChecks,
  readEuAiActComplianceCheckOrphans,
  readEuAiActComplianceEvidence,
  readEuAiActComplianceKeySchemaVersion,
} from './eu-ai-act-compliance-state.js';
import { getQuestion, gpaiModelClass } from '../services/flowchart-engine.js';
import { OBLIGATIONS_CATALOG } from '../data/eu-ai-act/obligations.js';
import { getDecisionPathStepLabel } from '../data/eu-ai-act/decision-path-labels.js';
import { enrichAssessedObligationDeadline } from '../data/eu-ai-act/high-risk-start.js';

/**
 * Read the AI Act runtime snapshot, falling back to the central slice.
 *
 * @returns {object}
 */
function readRuntimeEuAiActState() {
  const runtimeState = readModernEuAiActRuntimeState();
  if (runtimeState && Object.keys(runtimeState).length > 0) {
    return runtimeState;
  }
  return getState('aiact') || {};
}

function cloneValue(value) {
  return Array.isArray(value) ? value.slice() : value;
}

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function answerLabel(questionId, answer) {
  const question = getQuestion(questionId);
  const values = Array.isArray(answer) ? answer : [answer];
  return values
    .map((value) => question?.options?.find((option) => option.value === value)?.label ?? value)
    .filter((value) => value !== undefined && value !== null && value !== '')
    .join(', ');
}

function buildDecisionPathFromAnswers(answerPath = [], answers = {}) {
  const entries =
    Array.isArray(answerPath) && answerPath.length > 0
      ? answerPath
      : Object.entries(answers).map(([questionId, answer]) => ({ questionId, answer }));

  return entries.map((entry, index) => {
    const questionId = entry.questionId ?? entry.nodeId ?? entry.id;
    const answer = cloneValue(entry.answer ?? answers[questionId]);
    const question = getQuestion(questionId);
    return {
      num: String(index + 1),
      nodeId: questionId,
      questionId,
      stepLabel: getDecisionPathStepLabel(questionId),
      section: question?.section ?? entry.section ?? '',
      question: question?.title ?? entry.question ?? questionId,
      answer,
      answerLabels: answerLabel(questionId, answer).split(', ').filter(Boolean),
    };
  });
}

function normalizeObligations(obligations = []) {
  if (!Array.isArray(obligations)) return [];
  return obligations
    .map((item) => {
      if (item && typeof item === 'object') return { ...item };
      const id = String(item ?? '');
      const catalogEntry = OBLIGATIONS_CATALOG[id];
      return catalogEntry ? { ...catalogEntry } : { id, title: id };
    })
    .filter((item) => item.id || item.title);
}

/**
 * Read EU AI Act data in the rich shape used by PDF, XLSX and JSON.
 *
 * @returns {object}
 */
export function readEuAiActExportState() {
  const modernState = readRuntimeEuAiActState();
  // The central slice is the synchronous write target for checklist/evidence
  // controls. It wins over the runtime snapshot so an immediate export sees a
  // just-entered (or just-cleared) note without requiring another wizard
  // transition to refresh runtime-local caches.
  const centralState = getState('aiact') || {};
  const merged = { ...modernState, ...centralState };
  const flowchart =
    merged.flowchart && typeof merged.flowchart === 'object' ? merged.flowchart : {};
  const answers = firstPresent(
    merged.answers,
    merged.classificationQuestions,
    flowchart.answers,
    {},
  );
  const answerPath = Array.isArray(merged.answerPath) ? merged.answerPath : [];
  const classification = gpaiModelClass(
    firstPresent(
      merged.riskClassification,
      merged.classification,
      merged.aiActRiskClass,
      flowchart.aiActRiskClass,
      flowchart.result,
      merged.result,
      '',
    ),
    merged,
  );
  const entityType = firstPresent(
    merged.entityType,
    merged.effectiveEntityType,
    answers?.E1,
    flowchart.entityProps?.entityType,
    '',
  );
  const highRiskBasis = firstPresent(merged.highRiskBasis, flowchart.highRiskBasis, []);
  const statusNotes = firstPresent(merged.statusNotes, flowchart.statusNotes, []);
  const deadlineContext = {
    ...flowchart,
    ...merged,
    flowchart,
    answers,
    highRiskBasis: Array.isArray(highRiskBasis) ? highRiskBasis : [],
  };
  const obligations = normalizeObligations(
    firstPresent(merged.obligations, flowchart.obligations, []),
  ).map((obligation) => enrichAssessedObligationDeadline(obligation, deadlineContext));
  const centralHasComplianceChecks = Object.prototype.hasOwnProperty.call(
    centralState,
    'complianceChecks',
  );
  const complianceChecks = centralHasComplianceChecks
    ? readEuAiActComplianceChecks()
    : { ...(modernState.complianceChecks ?? {}) };
  const centralHasComplianceEvidence = Object.prototype.hasOwnProperty.call(
    centralState,
    'complianceEvidence',
  );
  const complianceEvidence = centralHasComplianceEvidence
    ? readEuAiActComplianceEvidence()
    : { ...(modernState.complianceEvidence ?? {}) };
  const complianceKeySchemaVersion = centralHasComplianceChecks
    ? readEuAiActComplianceKeySchemaVersion()
    : firstPresent(modernState.complianceKeySchemaVersion, merged.complianceKeySchemaVersion, '');
  const complianceCheckOrphans = centralHasComplianceChecks
    ? readEuAiActComplianceCheckOrphans()
    : firstPresent(modernState.complianceCheckOrphans, merged.complianceCheckOrphans, []);
  const centralHasComplianceAttestations =
    Object.prototype.hasOwnProperty.call(centralState, 'complianceCheckAttestations') ||
    Object.prototype.hasOwnProperty.call(centralState, 'complianceAttestationSchemaVersion');
  const complianceAttestationSchemaVersion = centralHasComplianceAttestations
    ? EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
    : firstPresent(
        modernState.complianceAttestationSchemaVersion,
        merged.complianceAttestationSchemaVersion,
        '',
      );
  const complianceCheckAttestations = centralHasComplianceAttestations
    ? readEuAiActComplianceCheckAttestations()
    : complianceAttestationSchemaVersion === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? firstPresent(
          modernState.complianceCheckAttestations,
          merged.complianceCheckAttestations,
          {},
        )
      : {};
  const decisionPath =
    Array.isArray(merged.decisionPath) && merged.decisionPath.length > 0
      ? merged.decisionPath
      : buildDecisionPathFromAnswers(answerPath, answers);

  return {
    ...merged,
    source: merged.source ?? 'modern-eu-ai-act-state-reader',
    answers,
    classification,
    riskClassification: classification,
    aiActRiskClass: gpaiModelClass(
      firstPresent(merged.aiActRiskClass, flowchart.aiActRiskClass, classification),
      merged,
    ),
    result: firstPresent(merged.result, flowchart.result, classification),
    entityType,
    effectiveEntityType: firstPresent(merged.effectiveEntityType, entityType),
    highRisk: merged.highRisk === true || flowchart.highRisk === true,
    isHighRisk: merged.highRisk === true || flowchart.highRisk === true,
    prohibited: merged.prohibited === true || flowchart.prohibited === true,
    highRiskBasis: Array.isArray(highRiskBasis) ? highRiskBasis : [],
    statusNotes: Array.isArray(statusNotes) ? statusNotes : [],
    obligations,
    complianceChecks,
    complianceEvidence,
    complianceKeySchemaVersion,
    complianceCheckOrphans: Array.isArray(complianceCheckOrphans)
      ? complianceCheckOrphans.map((item) => ({ ...item }))
      : [],
    complianceAttestationSchemaVersion,
    complianceCheckAttestations: Object.fromEntries(
      Object.entries(
        complianceCheckAttestations && typeof complianceCheckAttestations === 'object'
          ? complianceCheckAttestations
          : {},
      ).map(([key, value]) => [key, value && typeof value === 'object' ? { ...value } : value]),
    ),
    decisionPath,
    answerPath,
    sources: {
      modern: modernState,
    },
  };
}
