/**
 * @file export/eu-ai-act-state-export.js
 * @module export/eu-ai-act-state-export
 *
 * EU AI Act assessment state export (JSON).
 */

import { exportFileLabel } from './export-file-names.js';
import { t } from '../core/i18n.js';
import { getState } from '../core/state.js';
import { readEuAiActExportState } from '../core/eu-ai-act-state.js';
import { buildFilename, downloadBlob, safeToast, flushExportState } from './utils.js';
import { withActionErrorGuard } from '../core/action-error-guard.js';
import {
  assertModuleStateJsonExportSize,
  EU_AI_ACT_IMPORTED_STATE_MAX_BYTES,
} from '../core/module-state-json-size-policy.js';
import { normalizeFriaSlice } from '../data/eu-ai-act/fria.js';
import { buildEuAiActExportProvenance } from './eu-ai-act-provenance.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  normalizeEuAiActComplianceCheckAttestations,
} from '../core/eu-ai-act-compliance-state.js';

export const EU_AI_ACT_STATE_EXPORT_TYPE = 'eu-ai-act-state';
export const EU_AI_ACT_STATE_SCHEMA_VERSION = '1.0';
export const EU_AI_ACT_STATE_SCHEMA_ID = 'eu-ai-act-state/v1';

function hasData(value) {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

function hasEuAiActAssessmentData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const nonEmptyObjectKeys = [
    'answers',
    'classificationQuestions',
    'complianceChecks',
    'euComplianceChecks',
    'complianceEvidence',
    'complianceCheckAttestations',
  ];
  if (
    nonEmptyObjectKeys.some(
      (key) =>
        value[key] &&
        typeof value[key] === 'object' &&
        !Array.isArray(value[key]) &&
        Object.keys(value[key]).length > 0,
    )
  ) {
    return true;
  }
  const nonEmptyArrayKeys = [
    'answerPath',
    'history',
    'highRiskBasis',
    'statusNotes',
    'obligations',
    'decisionPath',
  ];
  if (nonEmptyArrayKeys.some((key) => Array.isArray(value[key]) && value[key].length > 0)) {
    return true;
  }
  if (value.highRisk === true || value.isHighRisk === true || value.prohibited === true) {
    return true;
  }
  return ['aiActRiskClass', 'riskClassification', 'classification'].some(
    (key) => typeof value[key] === 'string' && value[key].trim().length > 0,
  );
}

/**
 * A module export is useful when it contains domain/project state OR at least
 * one canonically linked measure. Measure collection deliberately happens
 * before this decision in the interactive path.
 *
 * @param {object} payload
 * @returns {boolean}
 */
export function hasEuAiActStateExportData(payload) {
  return (
    hasData(payload?.project) ||
    hasEuAiActAssessmentData(payload?.aiact) ||
    (Array.isArray(payload?.measures?.items) && payload.measures.items.length > 0)
  );
}

function tr(key, fallback) {
  const value = t(key);
  return value && value !== key ? value : fallback;
}

/**
 * Build the serializable EU AI Act state export payload.
 *
 * @param {object} [opts]
 * @param {Date} [opts.now]
 * @param {Window|object} [opts.win]
 * @returns {{timestamp: string, schemaVersion: string, schemaId: string, exportType: string, module: string, format: object, project: object, aiact: object, euAiAct: object, sources: {modern: object}}}
 */
export function buildEuAiActStateExport(opts = {}) {
  const aiact = readEuAiActExportState(opts.win);
  const project = getState('project') || {};
  const now = opts.now instanceof Date ? opts.now : new Date();
  const complianceChecks =
    aiact.complianceChecks && typeof aiact.complianceChecks === 'object'
      ? aiact.complianceChecks
      : {};
  const complianceEvidence =
    aiact.complianceEvidence && typeof aiact.complianceEvidence === 'object'
      ? aiact.complianceEvidence
      : {};
  const complianceKeySchemaVersion = String(aiact.complianceKeySchemaVersion || '');
  const complianceCheckOrphans = Array.isArray(aiact.complianceCheckOrphans)
    ? aiact.complianceCheckOrphans.map((item) => ({ ...item }))
    : [];
  const sourceComplianceAttestationSchemaVersion = String(
    aiact.complianceAttestationSchemaVersion || '',
  );
  const rawComplianceCheckAttestations =
    aiact.complianceCheckAttestations &&
    typeof aiact.complianceCheckAttestations === 'object' &&
    !Array.isArray(aiact.complianceCheckAttestations)
      ? aiact.complianceCheckAttestations
      : {};
  const complianceCheckAttestations =
    sourceComplianceAttestationSchemaVersion === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? Object.fromEntries(
          Object.entries(
            normalizeEuAiActComplianceCheckAttestations(rawComplianceCheckAttestations, { now }),
          ).filter(([key]) => complianceChecks[key] === true),
        )
      : {};
  // This export always emits complianceCheckAttestations, including the
  // intentionally empty pre-attestation state. Keep every alias self-describing
  // so our strict importer can distinguish that valid empty map from an
  // unschematized/forged attestation payload. Unknown source attestations remain
  // discarded above; declaring the export schema does not promote them.
  const complianceAttestationSchemaVersion = EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION;
  const exportedAiact = {
    ...aiact,
    complianceAttestationSchemaVersion,
    complianceCheckAttestations,
  };
  const fria = normalizeFriaSlice(
    opts.fria && typeof opts.fria === 'object' ? opts.fria : getState('fria') || {},
  );
  const provenance =
    opts.provenance && typeof opts.provenance === 'object'
      ? opts.provenance
      : buildEuAiActExportProvenance({
          now,
          assessmentState: aiact,
          ...(opts.provenanceOptions || {}),
        });

  const measureExport =
    opts.measureExport && typeof opts.measureExport === 'object' ? opts.measureExport : null;
  return {
    timestamp: now.toISOString(),
    schemaVersion: EU_AI_ACT_STATE_SCHEMA_VERSION,
    schemaId: EU_AI_ACT_STATE_SCHEMA_ID,
    exportType: EU_AI_ACT_STATE_EXPORT_TYPE,
    module: 'eu-ai-act',
    format: {
      kind: 'state-json',
      mediaType: 'application/json',
      schemaId: EU_AI_ACT_STATE_SCHEMA_ID,
      exportType: EU_AI_ACT_STATE_EXPORT_TYPE,
    },
    project,
    aiact: exportedAiact,
    euAiAct: exportedAiact,
    euResult: exportedAiact,
    euCompliance: complianceChecks,
    euComplianceChecks: complianceChecks,
    complianceChecks,
    complianceKeySchemaVersion,
    complianceCheckOrphans,
    complianceAttestationSchemaVersion,
    complianceCheckAttestations,
    complianceEvidence,
    euComplianceEvidence: complianceEvidence,
    fria,
    provenance,
    sources: {
      modern: aiact.sources?.modern ?? {},
    },
    ...(measureExport || {}),
  };
}

/**
 * Export the current EU AI Act assessment as JSON.
 *
 * This is a direct `registerAction()` target
 * (the step export module). `withActionErrorGuard()` catches a
 * thrown error (e.g. from `flushExportState`, `buildEuAiActStateExport`, or
 * `downloadBlob`) that would otherwise propagate unguarded and fail silently
 * for the user (no toast; only a console error would surface, and only if it
 * happened to be [RKF-prefixed).
 *
 * @returns {Promise<object|undefined>} Export payload, or undefined when no state exists.
 */
export async function exportEuAiActStateJson() {
  return withActionErrorGuard(
    'exportEuAiActStateJson',
    async () => {
      await flushExportState('eu-ai-act-json-export');
      const now = new Date();
      let measureExport = null;
      const module = await import('./measure-export-snapshot.js');
      measureExport = await module.collectModuleMeasureExportPayload('euAiAct', {
        asOf: now,
      });
      const payload = buildEuAiActStateExport({ now, measureExport });

      if (!hasEuAiActStateExportData(payload)) {
        console.error('[RKF AI Act] No state available');
        safeToast(
          tr(
            'jsonExportError',
            'There is no EU AI Act data to export yet. Answer questions in the “EU AI Act” section first.',
          ),
          'info',
        );
        return undefined;
      }

      const data = JSON.stringify(payload, null, 2);
      assertModuleStateJsonExportSize({
        payload,
        serializedText: data,
        importedStateMaxBytes: EU_AI_ACT_IMPORTED_STATE_MAX_BYTES,
        importedSlices: [
          {
            runtimePayload: payload.aiact,
            complianceChecks: payload.complianceChecks,
            complianceKeySchemaVersion: payload.complianceKeySchemaVersion,
            complianceCheckOrphans: payload.complianceCheckOrphans,
            complianceAttestationSchemaVersion: payload.complianceAttestationSchemaVersion,
            complianceCheckAttestations: payload.complianceCheckAttestations,
            complianceEvidence: payload.complianceEvidence,
            fria: payload.fria,
          },
        ],
      });
      const blob = new Blob([data], { type: 'application/json' });
      downloadBlob(blob, buildFilename(exportFileLabel('aiact', 'statusFileShareable'), 'json'));
      safeToast(
        tr(
          'toastJsonExported',
          'EU AI Act assessment provided as a JSON file for download. You can import it again later in the “EU AI Act” section.',
        ),
        'success',
      );
      return payload;
    },
    { labelKey: 'actionErrorGuard.label.aiActJsonExport' },
  );
}
