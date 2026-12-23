/**
 * Shared legal/content provenance embedded in every standalone EU AI Act
 * artifact. The snapshot is deliberately descriptive: a stale pack approval
 * is exported as blocked and is never upgraded or silently re-certified here.
 */

import { buildEuAiActContentPack } from '../core/content-assurance/eu-ai-act-pack.js';
import { evaluatePackApproval } from '../core/content-assurance/approval.js';
import { CONTENT_SOURCES } from '../data/content-sources.js';
import {
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
  createAiActLegalSourceSnapshot,
} from '../data/eu-ai-act/legal-status.js';
import { toEuAiActLegalCalendarDate } from '../data/eu-ai-act/legal-date.js';

export const EU_AI_ACT_EXPORT_PROVENANCE_SCHEMA_VERSION = 'eu-ai-act-export-provenance/v1';

// A serialized/imported object must never be able to self-assert that it is the
// canonical legal/content snapshot. Only objects built in this module during
// the current runtime are trusted at downstream export boundaries.
const trustedExportProvenance = new WeakSet();

const AI_ACT_CORE_EXPORT_SOURCE_REFS = Object.freeze([
  'eu-ai-act-2024-1689',
  'eu-ai-act-art-113',
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
]);

function trustExportProvenance(value) {
  trustedExportProvenance.add(value);
  return value;
}

function addSourceRefs(target, values) {
  for (const value of Array.isArray(values) ? values : []) {
    const sourceRef = String(value || '').trim();
    if (sourceRef) target.add(sourceRef);
  }
}

/**
 * Build the legal-source scope for a reader-facing assessment artifact.
 *
 * The global registry deliberately also contains draft/review-only sources for
 * other classifications. Those sources remain available to the structured
 * audit export, but they must not turn an unrelated Limited-Risk report into a
 * false open review. Applicable requirement and deadline projections already
 * carry their exact source refs, so the public scope can be derived without
 * guessing from localized display text.
 */
export function collectEuAiActAssessmentSourceRefs(complianceView = {}) {
  const refs = new Set(AI_ACT_CORE_EXPORT_SOURCE_REFS);
  const obligations = Array.isArray(complianceView?.obligations) ? complianceView.obligations : [];
  for (const obligation of obligations) {
    addSourceRefs(refs, obligation?.sourceRefs);
    addSourceRefs(refs, obligation?.deadlineSourceRefs);
    addSourceRefs(refs, obligation?.deadlineInfo?.sourceRefs);
    for (const item of Array.isArray(obligation?.items) ? obligation.items : []) {
      addSourceRefs(refs, item?.relevantSourceRefs);
      addSourceRefs(refs, item?.sourceRefs);
    }
  }
  return [...refs].filter((sourceRef) => {
    const source = CONTENT_SOURCES[sourceRef];
    return (
      source?.releaseUse !== 'historical-context-only' &&
      !String(source?.sourceStatus || '').startsWith('superseded-')
    );
  });
}

function toLegalAsOf(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return toEuAiActLegalCalendarDate(value);
  }
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  return toEuAiActLegalCalendarDate();
}

function projectClassificationReview(
  assessmentState = {},
  currentLegalAsOf = '',
  fallbackAssessmentAsOf = '',
) {
  const state =
    assessmentState && typeof assessmentState === 'object' && !Array.isArray(assessmentState)
      ? assessmentState
      : {};
  const review =
    state.importedClassificationReview &&
    typeof state.importedClassificationReview === 'object' &&
    !Array.isArray(state.importedClassificationReview)
      ? state.importedClassificationReview
      : {};
  const quarantinedAnswers = Array.isArray(review.quarantinedAnswers)
    ? review.quarantinedAnswers
    : [];
  const derivedFieldMismatches = Array.isArray(review.derivedFieldMismatches)
    ? review.derivedFieldMismatches
    : [];
  const legalStatusReviewReasons = [
    ...(Array.isArray(state.legalStatusReviewReasons) ? state.legalStatusReviewReasons : []),
    ...(Array.isArray(state.legalStatusVerification?.reviewReasons)
      ? state.legalStatusVerification.reviewReasons
      : []),
  ]
    .map((reason) => String(reason || '').trim())
    .filter(Boolean);
  const reasons = [
    ...new Set(
      [...(Array.isArray(review.reasons) ? review.reasons : []), ...legalStatusReviewReasons]
        .map((reason) => String(reason || '').trim())
        .filter(Boolean),
    ),
  ];
  const migrationDefaultQuestionIds = [
    ...new Set(
      quarantinedAnswers
        .filter((item) => item?.reason === 'migration-default-requires-confirmation')
        .map((item) => String(item?.questionId || '').trim())
        .filter(Boolean),
    ),
  ];
  const reviewRequired =
    review.reviewRequired === true ||
    reasons.length > 0 ||
    quarantinedAnswers.length > 0 ||
    derivedFieldMismatches.length > 0;
  return {
    schemaVersion: 'eu-ai-act-classification-review-projection/v1',
    status: reviewRequired ? 'review-required' : 'confirmed',
    reviewRequired,
    assessmentAsOf:
      state.assessmentAsOf ||
      state.legalAsOf ||
      state.productLawContext?.asOfDate ||
      fallbackAssessmentAsOf ||
      currentLegalAsOf ||
      null,
    currentLegalAsOf:
      state.legalStatusVerification?.asOfDate || state.currentLegalAsOf || currentLegalAsOf || null,
    reasons,
    legalStatusReviewReasons: [...new Set(legalStatusReviewReasons)],
    migrationDefaultQuestionIds,
    quarantinedAnswerCount: quarantinedAnswers.length,
    derivedFieldMismatchCount: derivedFieldMismatches.length,
  };
}

/**
 * Build a deterministic plain-data provenance block.
 *
 * Callers may inject `contentPack`, `releaseApproval` or `sourceSnapshot` for
 * tests/isolated builders. This keeps low-level export engines cycle-free while
 * preserving one canonical schema at their public boundary.
 */
export function buildEuAiActExportProvenance(options = {}) {
  const legalAsOf = toLegalAsOf(
    options.legalAsOf ?? options.asOfDate ?? options.asOf ?? options.now,
  );
  const contentPack = options.contentPack || buildEuAiActContentPack();
  const releaseApproval =
    options.releaseApproval || evaluatePackApproval(contentPack, options.approvalManifest);
  const assessmentSourceRefs =
    options.complianceView && !Array.isArray(options.legalStatusOptions?.sourceRefs)
      ? collectEuAiActAssessmentSourceRefs(options.complianceView)
      : null;
  const sourceSnapshot =
    options.sourceSnapshot ||
    createAiActLegalSourceSnapshot({
      asOfDate: legalAsOf,
      ...(options.legalStatusOptions || {}),
      ...(assessmentSourceRefs ? { sourceRefs: assessmentSourceRefs } : {}),
    });
  const legalStatus = sourceSnapshot.legalStatus || {};
  const sourceReviewRequired =
    legalStatus.reviewRequired === true || sourceSnapshot.releaseGate?.reviewRequired === true;
  const sourceReviewFailures = Array.isArray(sourceSnapshot.releaseGate?.findings)
    ? sourceSnapshot.releaseGate.findings.map(
        (finding) =>
          `legal-source:${finding.sourceRef || 'source'}:${finding.reason || 'review-required'}`,
      )
    : [];

  const contentAssurance = {
    packId: contentPack.packId || 'eu-ai-act',
    packSchemaVersion: contentPack.schemaVersion || '',
    packVersion: contentPack.packVersion || '',
    sourceRegistryVersion: contentPack.sourceRegistryVersion || '',
    fingerprint: releaseApproval.coverageFingerprint || '',
    // Keep the actual content-pack approval separate from the combined
    // release-readiness status. A legal-source review must never be rendered
    // as the value of a reader-facing "Content approval" row.
    contentApprovalStatus: releaseApproval.status || 'approval-blocked',
    approvalStatus: sourceReviewRequired
      ? 'legal-source-review-required'
      : releaseApproval.status || 'approval-blocked',
    approved: releaseApproval.approved === true && !sourceReviewRequired,
    bindingValid: releaseApproval.bindingValid === true,
    approvalId: releaseApproval.approvalId || '',
    manifestId: releaseApproval.manifestId || '',
    manifestVersion: releaseApproval.manifestVersion || '',
    failures: [
      ...(Array.isArray(releaseApproval.failures) ? releaseApproval.failures : []),
      ...sourceReviewFailures,
    ],
  };
  const classificationReview = projectClassificationReview(
    options.assessmentState,
    legalAsOf,
    toLegalAsOf(options.assessmentAsOf ?? legalAsOf),
  );

  return trustExportProvenance({
    schemaVersion: EU_AI_ACT_EXPORT_PROVENANCE_SCHEMA_VERSION,
    legalAsOf,
    // Kept top-level as a first-class export field so tabular and native OSCAL
    // consumers do not have to infer the assessment cut-off from a review block.
    assessmentAsOf: classificationReview.assessmentAsOf,
    legalStatus: {
      schemaVersion: legalStatus.schemaVersion || sourceSnapshot.schemaVersion || '',
      status: legalStatus.legalStatus || '',
      operativeLayer: legalStatus.operativeLayer || '',
      bindingLevel: legalStatus.bindingLevel || '',
      verifiedAt: legalStatus.verifiedAt || sourceSnapshot.verifiedAt || '',
      ojPublicationDate: legalStatus.ojPublicationDate ?? null,
      entryIntoForce: legalStatus.entryIntoForce ?? null,
      applicableFrom: legalStatus.applicableFrom ?? null,
      reviewRequired: sourceReviewRequired,
      reviewReasons: [
        ...(Array.isArray(legalStatus.reviewReasons) ? legalStatus.reviewReasons : []),
        ...(Array.isArray(sourceSnapshot.releaseGate?.findings)
          ? sourceSnapshot.releaseGate.findings.map(
              (finding) =>
                `${finding.sourceRef || 'source'}:${finding.reason || 'review-required'}`,
            )
          : []),
      ],
    },
    sourceSnapshot,
    contentAssurance,
    classificationReview,
    contentPackFingerprint: contentAssurance.fingerprint,
    approvalStatus: contentAssurance.approvalStatus,
  });
}

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function isCompleteExportProvenance(value) {
  if (!isObject(value)) return false;
  const assessmentAsOf = value.assessmentAsOf || value.classificationReview?.assessmentAsOf || '';
  const fingerprint = value.contentPackFingerprint || value.contentAssurance?.fingerprint || '';
  return Boolean(
    value.schemaVersion === EU_AI_ACT_EXPORT_PROVENANCE_SCHEMA_VERSION &&
    value.legalAsOf &&
    assessmentAsOf &&
    isObject(value.legalStatus) &&
    value.legalStatus.schemaVersion &&
    value.legalStatus.status &&
    value.legalStatus.operativeLayer &&
    value.legalStatus.bindingLevel &&
    value.legalStatus.verifiedAt &&
    Object.hasOwn(value.legalStatus, 'ojPublicationDate') &&
    Object.hasOwn(value.legalStatus, 'entryIntoForce') &&
    Object.hasOwn(value.legalStatus, 'applicableFrom') &&
    Object.hasOwn(value.legalStatus, 'reviewRequired') &&
    isObject(value.sourceSnapshot) &&
    value.sourceSnapshot.schemaVersion &&
    value.sourceSnapshot.snapshotType &&
    value.sourceSnapshot.verifiedAt &&
    isObject(value.sourceSnapshot.legalStatus) &&
    isObject(value.sourceSnapshot.releaseGate) &&
    Array.isArray(value.sourceSnapshot.sources) &&
    value.sourceSnapshot.sources.length > 0 &&
    /^fnv1a64:[0-9a-f]{16}$/i.test(fingerprint) &&
    isObject(value.contentAssurance) &&
    value.contentAssurance.fingerprint === fingerprint &&
    (value.approvalStatus || value.contentAssurance?.approvalStatus),
  );
}

/**
 * Return a complete standalone export provenance block even when a low-level
 * exporter receives a partial or foreign injected block. Only a canonical object
 * created by buildEuAiActExportProvenance in this runtime may pass through.
 * Serialized, imported, partial, or forged objects are rebuilt from trusted
 * inputs and explicitly downgraded to review-required; their asserted source
 * snapshot, fingerprint, dates, and approval status are never overlaid.
 */
export function ensureEuAiActExportProvenance(provenance, options = {}) {
  const supplied = isObject(provenance) ? provenance : null;
  const suppliedWasBuiltHere = supplied && trustedExportProvenance.has(supplied);
  if (suppliedWasBuiltHere && isCompleteExportProvenance(supplied)) return supplied;

  const baseline = buildEuAiActExportProvenance(options);
  if (!supplied) return baseline;

  const reason = suppliedWasBuiltHere
    ? 'incomplete-export-provenance-rebuilt'
    : 'untrusted-export-provenance-rebuilt';
  const reviewReasons = [...new Set([...(baseline.legalStatus.reviewReasons || []), reason])];
  const classificationReasons = [
    ...new Set([...(baseline.classificationReview.reasons || []), reason]),
  ];
  const failures = [...new Set([...(baseline.contentAssurance.failures || []), reason])];
  const releaseFindings = [
    ...(Array.isArray(baseline.sourceSnapshot.releaseGate?.findings)
      ? baseline.sourceSnapshot.releaseGate.findings
      : []),
    { sourceRef: 'export-provenance', reason },
  ];
  const sourceSnapshot = {
    ...baseline.sourceSnapshot,
    legalStatus: {
      ...baseline.sourceSnapshot.legalStatus,
      reviewRequired: true,
      reviewReasons,
    },
    releaseGate: {
      ...baseline.sourceSnapshot.releaseGate,
      status: 'review-required',
      reviewRequired: true,
      findings: releaseFindings,
    },
  };
  const contentAssurance = {
    ...baseline.contentAssurance,
    approvalStatus: 'approval-blocked',
    approved: false,
    bindingValid: false,
    failures,
  };
  const classificationReview = {
    ...baseline.classificationReview,
    status: 'review-required',
    reviewRequired: true,
    reasons: classificationReasons,
  };

  return trustExportProvenance({
    ...baseline,
    legalStatus: {
      ...baseline.legalStatus,
      reviewRequired: true,
      reviewReasons,
    },
    sourceSnapshot,
    contentAssurance,
    classificationReview,
    approvalStatus: contentAssurance.approvalStatus,
  });
}
