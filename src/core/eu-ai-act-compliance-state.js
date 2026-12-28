/**
 * @file core/eu-ai-act-compliance-state.js
 * @module core/eu-ai-act-compliance-state
 * @description State helpers for EU AI Act compliance requirement checks.
 */

import { START_DATE_OPEN_STATUS } from '../data/eu-ai-act/annex-iii-exception-start.js';
import { enrichAssessedObligationDeadline } from '../data/eu-ai-act/high-risk-start.js';
import { SCOPE_OPEN_STATUS } from '../data/eu-ai-act/section-b-scope.js';
import { DESIGN_CHANGE_STATUS } from '../data/eu-ai-act/transition-rule.js';
import { getState, setState } from './state.js';
import {
  EU_AI_ACT_REQUIREMENT_EN_BY_CONTROL_ID,
  OBLIGATIONS_CATALOG,
} from '../data/eu-ai-act/obligations.js';
import {
  EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  buildEuAiActStableComplianceKey,
  isEuAiActStableComplianceKey,
  readEuAiActControlIdFromKey,
} from '../data/eu-ai-act/compliance-controls.js';
import { migrateEuAiActComplianceChecks } from './eu-ai-act-compliance-migration.js';
import {
  AI_ACT_LEGAL_LAYER,
  createAiActLegalSourceSnapshot,
  isAiActIsoDate,
  resolveAiActOperativeApplicationDate,
} from '../data/eu-ai-act/norm-calendar.js';

function cloneChecks(checks = {}) {
  return Object.fromEntries(
    Object.entries(checks || {}).map(([key, value]) => [key, value === true]),
  );
}

export const EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH = 20000;
export const EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION =
  'eu-ai-act-compliance-attestations/v1';
export const EU_AI_ACT_COMPLIANCE_ATTESTATION_CLOCK_SKEW_MS = 5 * 60 * 1000;

const ATTESTABLE_COMPLETION_LAYERS = new Set([
  'operative-compliance',
  'future-readiness',
  'optional-implementation-support',
]);

const ATTESTABLE_LEGAL_LAYERS = new Set(Object.values(AI_ACT_LEGAL_LAYER));

function normalizeEvidenceText(value) {
  return typeof value === 'string' ? value.slice(0, EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH) : '';
}

function cloneEvidence(evidence = {}) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return {};
  return Object.fromEntries(
    Object.entries(evidence)
      .map(([key, value]) => [String(key || '').trim(), normalizeEvidenceText(value)])
      .filter(([key, value]) => key && value.trim()),
  );
}

function normalizeIsoInstant(value) {
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(String(value || ''));
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : '';
}

function normalizeIsoDate(value) {
  const text = String(value || '').trim();
  return isAiActIsoDate(text) ? text : null;
}

function attestationMaxTimestamp(options = {}) {
  if (!Object.prototype.hasOwnProperty.call(options, 'now')) return Number.POSITIVE_INFINITY;
  const candidate =
    options.now instanceof Date ? options.now.getTime() : Date.parse(String(options.now || ''));
  const now = Number.isFinite(candidate) ? candidate : Date.now();
  const requestedSkew = Number(options.clockSkewMs);
  const clockSkewMs =
    Number.isFinite(requestedSkew) && requestedSkew >= 0
      ? requestedSkew
      : EU_AI_ACT_COMPLIANCE_ATTESTATION_CLOCK_SKEW_MS;
  return now + clockSkewMs;
}

function normalizeAttestation(key, value, options = {}) {
  if (!isEuAiActStableComplianceKey(key) || !value || typeof value !== 'object') return null;
  const controlId = readEuAiActControlIdFromKey(key);
  const attestedAt = normalizeIsoInstant(value.attestedAt);
  const attestedLegalLayer = String(value.attestedLegalLayer || '').trim();
  const attestedCompletionLayer = String(value.attestedCompletionLayer || '').trim();
  const sourceFingerprint = String(value.sourceFingerprint || '')
    .trim()
    .slice(0, 160);
  if (
    !controlId ||
    value.controlId !== controlId ||
    !attestedAt ||
    Date.parse(attestedAt) > attestationMaxTimestamp(options) ||
    !ATTESTABLE_LEGAL_LAYERS.has(attestedLegalLayer) ||
    !ATTESTABLE_COMPLETION_LAYERS.has(attestedCompletionLayer) ||
    !/^fnv1a64:[0-9a-f]{16}$/.test(sourceFingerprint)
  ) {
    return null;
  }
  const actor = String(value.actor || '')
    .trim()
    .slice(0, 256);
  return {
    controlId,
    attestedAt,
    ...(actor ? { actor } : {}),
    attestedLegalLayer,
    attestedCompletionLayer,
    attestedApplicableFrom: normalizeIsoDate(value.attestedApplicableFrom),
    sourceFingerprint,
    ...(value.carriedForwardReviewRequired === true ? { carriedForwardReviewRequired: true } : {}),
  };
}

function cloneAttestations(attestations = {}, options = {}) {
  if (!attestations || typeof attestations !== 'object' || Array.isArray(attestations)) return {};
  return Object.fromEntries(
    Object.entries(attestations)
      .map(([key, value]) => [key, normalizeAttestation(key, value, options)])
      .filter(([, value]) => value !== null),
  );
}

/**
 * Normalize a persisted attestation record without mutating application state.
 * Import/export adapters use the same fail-closed rules as the live checklist:
 * malformed entries are discarded and can never make a control complete.
 */
export function normalizeEuAiActComplianceCheckAttestations(attestations = {}, options = {}) {
  return cloneAttestations(attestations, options);
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function fnv1a64(value) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Review dates that were part of the fingerprint when the first attestations were stored. Kept only
 * so that those attestations stay valid; never extended.
 */
const STORED_FINGERPRINT_REVIEW_DATES = Object.freeze({
  'ec-ai-act-ai-literacy-faq-2025': '2027-02-01',
  'ec-ai-act-art50-guidelines-2026': '2027-02-01',
  'ec-ai-act-art50-faq-2026': '2027-02-01',
  'ec-ai-act-transparency-code-2026': '2027-02-01',
  'ec-ai-act-transparency-code-signing-faq-2026': '2027-02-01',
  'ec-ai-act-transparency-eu-icons-2026': '2027-02-01',
  'ec-ai-act-high-risk-draft-guidelines-2026': '2026-12-26',
  'ec-ai-act-article-112-review-report-2026': '2027-05-22',
});

/**
 * Registered state of a source before its current version. A confirmation given under that state
 * needs to be renewed, and the interface can name the source as the reason.
 */
const REPLACED_SOURCE_STATES = Object.freeze({
  'ec-ai-act-art50-guidelines-2026': Object.freeze({
    version: 'C(2026) 5054 final',
    publicationDate: '2026-07-20',
    sha256: '30861fc5de31205846f023068069c92fabc7271ebeac6af7bef68b97f0a33f66',
    ojPublicationDate: null,
    supersededVersions: [],
  }),
});

/** Review reason `<source>:legal-source-replaced`: the source has a newer version. */
export const SOURCE_REPLACED_REASON = 'legal-source-replaced';

/** Replaced sources that explain why the fingerprint of an attestation no longer matches. */
function replacedSourcesOf(sourceFingerprint, sourceSnapshot, sourceRefs) {
  return Object.entries(REPLACED_SOURCE_STATES)
    .filter(([ref, state]) => {
      if (!sourceRefs.includes(ref)) return false;
      const earlier = {
        ...sourceSnapshot,
        sources: (sourceSnapshot.sources || []).map((source) =>
          source.id === ref ? { ...source, ...state } : source,
        ),
      };
      return [false, true].some(
        (withStoredReviewDates) =>
          buildEuAiActComplianceSourceFingerprint(earlier, sourceRefs, {
            withStoredReviewDates,
          }) === sourceFingerprint,
      );
    })
    .map(([ref]) => ref);
}

/**
 * Stable identity of the legal source set used for an attestation. Volatile
 * values such as `asOfDate`, the review schedule and the age of the last
 * verification are excluded, so the fingerprint changes for a legal/source
 * revision only.
 */
export function buildEuAiActComplianceSourceFingerprint(
  sourceSnapshot = {},
  sourceRefs = [],
  { withStoredReviewDates = false } = {},
) {
  const legalStatus = sourceSnapshot.legalStatus || {};
  const relevantSourceRefs = new Set(
    (Array.isArray(sourceRefs) ? sourceRefs : []).map((value) => String(value || '').trim()),
  );
  const identity = {
    schemaVersion: sourceSnapshot.schemaVersion || legalStatus.schemaVersion || '',
    legalStatus: legalStatus.legalStatus || '',
    operativeLayer: legalStatus.operativeLayer || '',
    bindingLevel: legalStatus.bindingLevel || '',
    ojPublicationDate: legalStatus.ojPublicationDate ?? null,
    entryIntoForce: legalStatus.entryIntoForce ?? null,
    applicableFrom: legalStatus.applicableFrom ?? null,
    officialJournalSourceRef: legalStatus.officialJournalSourceRef ?? null,
    sources: (Array.isArray(sourceSnapshot.sources) ? sourceSnapshot.sources : [])
      .filter((source) => relevantSourceRefs.size === 0 || relevantSourceRefs.has(source.id))
      .map((source) => ({
        id: source.id || '',
        version: source.version || '',
        publicationDate: source.publicationDate ?? null,
        artifactUrl: source.artifactUrl || '',
        sha256: source.sha256 || '',
        artifacts: Array.isArray(source.artifacts)
          ? source.artifacts.map((artifact) => ({ ...artifact }))
          : [],
        sourceClass: source.sourceClass || '',
        sourceStatus: source.sourceStatus || '',
        bindingLevel: source.bindingLevel || '',
        procedure: source.procedure ?? null,
        ojPublicationDate: source.ojPublicationDate ?? null,
        entryIntoForce: source.entryIntoForce ?? null,
        applicableFrom: source.applicableFrom ?? null,
        consultationEndDate: source.consultationEndDate ?? null,
        ...(withStoredReviewDates
          ? { reviewBy: STORED_FINGERPRINT_REVIEW_DATES[source.id] ?? null }
          : {}),
        retiredAt: source.retiredAt ?? null,
        supersededBy: source.supersededBy ?? null,
        supersededVersions: Array.isArray(source.supersededVersions)
          ? source.supersededVersions.map((entry) => ({ ...entry }))
          : [],
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  };
  return `fnv1a64:${fnv1a64(stableJson(identity))}`;
}

function buildEuAiActComplianceSourceBaseline(sourceSnapshot = {}, sourceRefs = []) {
  const relevantSourceRefs = new Set(
    (Array.isArray(sourceRefs) ? sourceRefs : []).map((value) => String(value || '').trim()),
  );
  const timestamps = (Array.isArray(sourceSnapshot.sources) ? sourceSnapshot.sources : [])
    .filter((source) => relevantSourceRefs.size === 0 || relevantSourceRefs.has(source.id))
    // A later integrity/status re-check of an unchanged source must not make
    // an earlier, otherwise matching attestation chronologically impossible.
    // Prefer the source publication/revision date; use the verification date
    // only as a fail-closed fallback when no publication date exists.
    .map((source) => source.publicationDate || source.verification?.verifiedAt)
    .map((value) => Date.parse(String(value || '')))
    .filter(Number.isFinite);
  return timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;
}

function relevantLegalSourceRefs(item, legalStatus) {
  const canonicalRequirementText =
    EU_AI_ACT_REQUIREMENT_EN_BY_CONTROL_ID[item.controlId] || item.text;
  const joined = [item.article, canonicalRequirementText, item.bindingLevel, item.controlType]
    .filter(Boolean)
    .join(' ');
  const refs = new Set(['eu-ai-act-2024-1689', 'eu-ai-act-art-113']);
  if (
    item.declaredLegalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    item.legalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    item.legalLayer === AI_ACT_LEGAL_LAYER.inForce ||
    /Digital Omnibus|adopted-pending-oj/i.test(joined)
  ) {
    refs.add('eu-ai-act-digital-omnibus-signed-final-2026');
    refs.add('ep-oeil-digital-omnibus-ai-2026');
    if (legalStatus.officialJournalSourceRef) refs.add(legalStatus.officialJournalSourceRef);
  }
  if (/Art\.\s*3\(1\)|AI system/i.test(joined)) {
    refs.add('ec-ai-system-definition-guidelines-2025');
  }
  if (/Art\.\s*5(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-prohibited-practices-guidelines-2025');
  }
  if (/AI literacy|Art\.\s*4(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-ai-literacy-faq-2025');
  }
  if (/GPAI|general-purpose AI|Art\.\s*(?:53|55|56)(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-gpai-guidelines-2025');
  }
  if (/GPAI|general-purpose AI|Art\.\s*(?:55|56)(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-gpai-code-2025');
    refs.add('ec-ai-act-gpai-code-adequacy-2025');
    refs.add('ec-ai-act-gpai-code-faq-2026');
  }
  if (/GPAI|general-purpose AI|Art\.\s*53(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-gpai-training-summary-template-2025');
  }
  const transparencyCode =
    item.controlType === 'voluntary-code-evidence' ||
    /EU Code of Practice on marking and labelling|Transparency Code Section/i.test(joined);
  if (/Art\.\s*50/i.test(joined)) {
    refs.add('ec-ai-act-art50-guidelines-2026');
    refs.add('ec-ai-act-art50-faq-2026');
  }
  if (/NCII|CSAM|non-consensual intimate|child sexual abuse/i.test(joined)) {
    refs.add('ec-ai-act-article-112-review-report-2026');
  }
  if (transparencyCode) {
    refs.add('ec-ai-act-transparency-code-2026');
    refs.add('ec-ai-act-transparency-code-signing-faq-2026');
    refs.add('ec-ai-act-transparency-code-opinion-2026');
    refs.add('ai-board-transparency-code-assessment-2026');
  }
  if (/EU transparency icon/i.test(joined)) {
    refs.add('ec-ai-act-transparency-eu-icons-2026');
  }
  if (/Art\.\s*6(?!\d)/i.test(joined)) {
    refs.add('ec-ai-act-high-risk-draft-guidelines-2026');
    refs.add('ec-ai-act-article-112-review-report-2026');
  }
  return [...refs];
}

function normalizeStep(step) {
  const numeric = Number(step);
  return Number.isFinite(numeric) ? numeric : 0;
}

export { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION, buildEuAiActStableComplianceKey };

function readCentralComplianceState() {
  try {
    const state = getState('aiact') || {};
    return migrateEuAiActComplianceChecks({
      checks: state.complianceChecks || {},
      schemaVersion: state.complianceKeySchemaVersion || '',
      orphans: state.complianceCheckOrphans || [],
    });
  } catch (_) {
    return migrateEuAiActComplianceChecks();
  }
}

export function readEuAiActComplianceChecks() {
  return cloneChecks(readCentralComplianceState().checks);
}

export function readEuAiActComplianceCheckOrphans() {
  return readCentralComplianceState().orphans.map((item) => ({
    ...item,
    candidateControlIds: [...(item.candidateControlIds || [])],
  }));
}

export function readEuAiActComplianceKeySchemaVersion() {
  return readCentralComplianceState().schemaVersion;
}

export function readEuAiActComplianceCheckAttestations() {
  try {
    const state = getState('aiact') || {};
    if (
      state.complianceAttestationSchemaVersion !== EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
    ) {
      return {};
    }
    return cloneAttestations(state.complianceCheckAttestations || {});
  } catch (_) {
    return {};
  }
}

export function setEuAiActComplianceCheckAttestations(attestations = {}) {
  const normalized = cloneAttestations(attestations);
  setState('aiact', { complianceCheckAttestations: null });
  setState('aiact', {
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckAttestations: normalized,
  });
  return normalized;
}

export function setEuAiActComplianceChecks(checks = {}, options = {}) {
  const current = readCentralComplianceState();
  const normalized = migrateEuAiActComplianceChecks({
    checks,
    schemaVersion: options.schemaVersion ?? EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    orphans:
      options.replaceOrphans === true
        ? options.orphans || []
        : [...current.orphans, ...(options.orphans || [])],
  });
  const nextChecks = cloneChecks(normalized.checks);
  const sourceAttestations = Object.prototype.hasOwnProperty.call(options, 'attestations')
    ? cloneAttestations(options.attestations)
    : readEuAiActComplianceCheckAttestations();
  const nextAttestations = Object.fromEntries(
    Object.entries(sourceAttestations).filter(([key]) => nextChecks[key] === true),
  );
  // The central store deep-merges nested objects. Reset the leaf first so this
  // setter has replacement semantics and removed requirement keys do not leak
  // into migrated or reclassified assessments.
  setState('aiact', {
    complianceChecks: null,
    complianceCheckOrphans: null,
    complianceCheckMigration: null,
    complianceCheckAttestations: null,
  });
  setState('aiact', {
    complianceKeySchemaVersion: normalized.schemaVersion,
    complianceChecks: nextChecks,
    complianceCheckOrphans: normalized.orphans,
    complianceCheckMigration: normalized.migration,
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckAttestations: nextAttestations,
  });
  return nextChecks;
}

export function readEuAiActComplianceEvidence() {
  try {
    return cloneEvidence(getState('aiact').complianceEvidence || {});
  } catch (_) {
    return {};
  }
}

export function setEuAiActComplianceEvidence(evidence = {}) {
  const nextEvidence = cloneEvidence(evidence);
  // Evidence notes must be removable. A direct nested-object update would keep
  // omitted keys because the state store intentionally deep-merges objects.
  setState('aiact', { complianceEvidence: null });
  setState('aiact', { complianceEvidence: nextEvidence });
  return nextEvidence;
}

export function setEuAiActComplianceEvidenceNote({ evidenceKey = '', value = '' } = {}) {
  const key = String(evidenceKey || '').trim();
  if (!key) return readEuAiActComplianceEvidence();
  const nextEvidence = { ...readEuAiActComplianceEvidence() };
  const normalizedValue = normalizeEvidenceText(value);
  if (normalizedValue.trim()) nextEvidence[key] = normalizedValue;
  else delete nextEvidence[key];
  return setEuAiActComplianceEvidence(nextEvidence);
}

function catalogObligationIdForComplianceKey(key) {
  const controlId = readEuAiActControlIdFromKey(key);
  if (!controlId) return '';
  return (
    Object.values(OBLIGATIONS_CATALOG).find((obligation) =>
      requirementRows(obligation).some((item) => item.controlId === controlId),
    )?.id || ''
  );
}

function createComplianceAttestation(item, sourceFingerprint, options = {}) {
  if (!item || !isEuAiActStableComplianceKey(item.key)) return null;
  const attestedAt = normalizeIsoInstant(options.attestedAt || options.now || new Date());
  if (!attestedAt || !sourceFingerprint) return null;
  const actor = String(options.actor || '')
    .trim()
    .slice(0, 256);
  return normalizeAttestation(item.key, {
    controlId: item.controlId,
    attestedAt,
    ...(actor ? { actor } : {}),
    attestedLegalLayer: item.legalLayer,
    attestedCompletionLayer: item.completionLayer,
    attestedApplicableFrom: item.provisionApplicableFrom,
    sourceFingerprint,
  });
}

export function toggleEuAiActComplianceRequirement({
  obligationId,
  article = '_',
  step = 0,
  checked = false,
  key = '',
  actor = '',
  attestedAt = '',
  now,
  legalStatusOptions = {},
} = {}) {
  const normalizedKey =
    key ||
    requirementRows(OBLIGATIONS_CATALOG[obligationId]).find(
      (item) =>
        item.step === normalizeStep(step) &&
        (article === '_' || item.sectionArticle === article || item.article === article),
    )?.key ||
    '';
  if (!normalizedKey) return readEuAiActComplianceChecks();
  const currentAttestations = readEuAiActComplianceCheckAttestations();
  const nextAttestations = { ...currentAttestations };
  if (checked === true && isEuAiActStableComplianceKey(normalizedKey)) {
    const currentState = getState('aiact') || {};
    const resolvedObligationId = obligationId || catalogObligationIdForComplianceKey(normalizedKey);
    const obligationIds = resolvedObligationId
      ? [resolvedObligationId]
      : currentState.obligations || [];
    const preview = buildEuAiActComplianceViewState(
      { ...currentState, obligations: obligationIds },
      {
        legalStatusOptions: {
          ...(legalStatusOptions && typeof legalStatusOptions === 'object'
            ? legalStatusOptions
            : {}),
          ...(now !== undefined ? { now } : {}),
        },
      },
    );
    const item = preview.obligations
      .flatMap((obligation) => [...obligation.items, ...obligation.supersededItems])
      .find((candidate) => candidate.key === normalizedKey);
    const attestation = createComplianceAttestation(item, item?.sourceFingerprint, {
      actor,
      attestedAt,
      now,
    });
    if (attestation) nextAttestations[normalizedKey] = attestation;
    else delete nextAttestations[normalizedKey];
  } else {
    delete nextAttestations[normalizedKey];
  }
  const nextChecks = {
    ...readEuAiActComplianceChecks(),
    [normalizedKey]: checked === true,
  };
  return setEuAiActComplianceChecks(nextChecks, { attestations: nextAttestations });
}

/**
 * Requirements that only concern relying on an exception of Art. 50(1), by evidence key, with the answer
 * that rules the exception out. An exception that is still open keeps its requirement.
 */
const EXCEPTION_RULED_OUT = Object.freeze({
  naturalPersonLawEnforcementException: { question: 'R4C', answer: 'exceptionDoesNotApply' },
  naturalPersonObviousnessException: { question: 'R4B', answer: 'notObvious' },
});
function isExceptionRuledOut(item, answers) {
  const rule = EXCEPTION_RULED_OUT[item.evidenceKey];
  return Boolean(rule) && [answers?.[rule.question]].flat().includes(rule.answer);
}

function requirementApplicationMetadata(obligation, requirement) {
  const legalLayer =
    requirement.legalLayer || obligation.legalLayer || AI_ACT_LEGAL_LAYER.currentLaw;
  const explicitDate = requirement.provisionApplicableFrom || obligation.provisionApplicableFrom;
  if (legalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture) {
    return {
      provisionApplicableFrom:
        explicitDate ||
        obligation.deadlineInfo?.futureDeadline?.applicableFrom ||
        obligation.futureDeadline?.applicableFrom ||
        null,
      applicationBaselineReviewRequired: false,
    };
  }
  const deadlineInfo = obligation.deadlineInfo || {};
  return {
    ...(deadlineInfo.status === START_DATE_OPEN_STATUS ? { startDateOpen: true } : {}),
    ...(deadlineInfo.status === DESIGN_CHANGE_STATUS ? { designChangeOnly: true } : {}),
    ...(deadlineInfo.status === SCOPE_OPEN_STATUS ? { scopeOpen: true } : {}),
    // A state in place of the date keeps the date of the provision: confirmations are stored with it.
    provisionApplicableFrom:
      explicitDate ||
      deadlineInfo.transition?.provisionDate ||
      deadlineInfo.scopeOpen?.startDate ||
      resolveAiActOperativeApplicationDate(deadlineInfo),
    applicationBaselineReviewRequired:
      deadlineInfo.status === 'requiresLegalReview' ||
      deadlineInfo.status === 'classificationRequired' ||
      deadlineInfo.reviewStatus === 'review-required' ||
      deadlineInfo.reviewStatus === 'classification-required' ||
      (Array.isArray(deadlineInfo.dualStatutoryBaselines) &&
        deadlineInfo.dualStatutoryBaselines.length > 1),
  };
}

function requirementRows(obligation) {
  if (!obligation || typeof obligation !== 'object') return [];
  const rows = [];
  if (Array.isArray(obligation.sections)) {
    obligation.sections.forEach((section) => {
      (section.requirements || []).forEach((requirement, index) => {
        const application = requirementApplicationMetadata(obligation, requirement);
        rows.push({
          key: buildEuAiActStableComplianceKey(requirement.controlId),
          controlId: requirement.controlId,
          obligationId: obligation.id,
          article: requirement.article || section.article || obligation.article || '',
          sectionArticle: section.article || '',
          sectionTitle: section.title || '',
          step: index,
          text: requirement.text || '',
          evidence:
            requirement.evidence && typeof requirement.evidence === 'object'
              ? { ...requirement.evidence }
              : null,
          controlType: requirement.controlType || '',
          hiddenFromPublishedAssessment: requirement.hiddenFromPublishedAssessment === true,
          legalLayer: requirement.legalLayer || obligation.legalLayer || 'current-law',
          bindingLevel: requirement.bindingLevel || obligation.bindingLevel || '',
          activation: requirement.activation || obligation.futureLayer?.activation || '',
          ...application,
          supersededOnAmendmentEntryIntoForce:
            requirement.supersededOnAmendmentEntryIntoForce === true ||
            obligation.supersededOnAmendmentEntryIntoForce === true,
        });
      });
    });
  }
  if (Array.isArray(obligation.requirements)) {
    obligation.requirements.forEach((requirement, index) => {
      const application = requirementApplicationMetadata(obligation, requirement);
      rows.push({
        key: buildEuAiActStableComplianceKey(requirement.controlId),
        controlId: requirement.controlId,
        obligationId: obligation.id,
        article: requirement.article || obligation.article || '',
        sectionArticle: '_',
        sectionTitle: '',
        step: index,
        text: requirement.text || '',
        evidence:
          requirement.evidence && typeof requirement.evidence === 'object'
            ? { ...requirement.evidence }
            : null,
        controlType: requirement.controlType || '',
        hiddenFromPublishedAssessment: requirement.hiddenFromPublishedAssessment === true,
        legalLayer: requirement.legalLayer || obligation.legalLayer || 'current-law',
        bindingLevel: requirement.bindingLevel || obligation.bindingLevel || '',
        activation: requirement.activation || obligation.futureLayer?.activation || '',
        ...application,
        supersededOnAmendmentEntryIntoForce:
          requirement.supersededOnAmendmentEntryIntoForce === true ||
          obligation.supersededOnAmendmentEntryIntoForce === true,
      });
    });
  }
  return rows;
}

function normalizeObligation(obligation) {
  const id = typeof obligation === 'string' ? obligation : obligation?.id;
  if (!id) return null;
  return OBLIGATIONS_CATALOG[id] || obligation;
}

function deadlineSortValue(obligation) {
  // The displayed candidate may be a later, non-operative Omnibus date. Legal
  // work is ordered by the binding baseline first; a future candidate is only
  // a readiness fallback when no operative date exists.
  const operativeDate =
    obligation?.operativeDeadlineDate ||
    obligation?.deadlineInfo?.operativeDeadlineDate ||
    obligation?.deadlineInfo?.operativeDeadline?.date ||
    obligation?.deadlineInfo?.operativeDeadline?.applicableFrom ||
    resolveAiActOperativeApplicationDate(obligation?.deadlineInfo || {});
  if (typeof operativeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(operativeDate)) {
    const timestamp = Date.parse(`${operativeDate}T00:00:00.000Z`);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const readinessDate =
    obligation?.futureDeadlineDate ||
    obligation?.deadlineInfo?.futureDeadlineDate ||
    obligation?.deadlineInfo?.futureDeadline?.date ||
    '';
  if (typeof readinessDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(readinessDate)) {
    return Number.MAX_SAFE_INTEGER;
  }
  const timestamp = Date.parse(`${readinessDate}T00:00:00.000Z`);
  // Every operative baseline sorts before every readiness-only target.
  return Number.isFinite(timestamp) ? 4_000_000_000_000_000 + timestamp : Number.MAX_SAFE_INTEGER;
}

function buildDeadlineAwareNextItems(obligations, limit = 6) {
  const groups = obligations
    .map((obligation, order) => {
      const pendingItems = obligation.items.filter(
        (item) => item.complete !== true && item.completionRequired !== false,
      );
      return {
        obligation,
        order,
        deadlineOrder: deadlineSortValue(obligation),
        // Operative controls lead within a requirement area. Future-readiness
        // controls may still appear as planning actions, but retain their
        // explicit layer marker. Voluntary controls never enter Next Actions.
        items: [
          ...pendingItems.filter((item) => item.completionLayer !== 'future-readiness'),
          ...pendingItems.filter((item) => item.completionLayer === 'future-readiness'),
        ],
      };
    })
    .filter((group) => group.items.length > 0)
    .sort(
      (a, b) =>
        a.deadlineOrder - b.deadlineOrder ||
        a.order - b.order ||
        String(a.obligation.id).localeCompare(String(b.obligation.id)),
    );

  const selected = [];
  const offsets = new Map(groups.map((group) => [group.obligation.id, 0]));

  while (selected.length < limit) {
    let addedThisRound = false;
    for (const group of groups) {
      if (selected.length >= limit) break;
      const offset = offsets.get(group.obligation.id) ?? 0;
      const item = group.items[offset];
      if (!item) continue;
      offsets.set(group.obligation.id, offset + 1);
      addedThisRound = true;
      selected.push({
        ...item,
        obligationTitle: group.obligation.title,
        obligationDeadline: group.obligation.deadline,
        deadline: group.obligation.deadline,
        deadlineKey: group.obligation.deadlineKey,
        deadlineDate: group.obligation.deadlineDate,
        deadlineStatus: group.obligation.deadlineStatus,
        deadlineInfo: group.obligation.deadlineInfo,
      });
    }
    if (!addedThisRound) break;
  }

  return selected;
}

function laterIsoDate(left, right) {
  const values = [left, right].filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')));
  return values.length > 0 ? values.sort().at(-1) : null;
}

function buildComplianceLegalOptions(aiactState, options) {
  const explicit =
    options?.legalStatusOptions && typeof options.legalStatusOptions === 'object'
      ? options.legalStatusOptions
      : {};
  const persistedContext =
    aiactState?.productLawContext && typeof aiactState.productLawContext === 'object'
      ? aiactState.productLawContext
      : {};
  // Persisted assessment/product-law dates are historical provenance. Reusing
  // them here would freeze a project on the law that applied when it was saved
  // and hide that a provision has started to apply since.
  // Only an explicit caller option may request a historical/as-of projection;
  // otherwise createAiActLegalSourceSnapshot() resolves today's Brussels date.
  return {
    ...explicit,
    ...(explicit.asOfDate ? { asOfDate: explicit.asOfDate } : {}),
    // A persisted OJ date may be re-evaluated, because the legal-status helper
    // independently requires a matching trusted primary-source record. An
    // imported date alone therefore only creates a review finding and can never
    // activate the amendment.
    ojPublicationDate: explicit.ojPublicationDate ?? persistedContext.ojPublicationDate ?? null,
  };
}

/** A state in place of the start date: the requirement never counts as applying now. */
const isHeldBack = (item) => item.designChangeOnly === true || item.scopeOpen === true;

function resolveRequirementLegalLayer(item, legalStatus) {
  const amendmentInForce = legalStatus.operativeLayer === AI_ACT_LEGAL_LAYER.inForce;
  if (item.bindingLevel === 'voluntary-non-conclusive') {
    return {
      ...item,
      declaredLegalLayer: item.legalLayer,
      completionLayer: 'optional-implementation-support',
      completionRequired: false,
      superseded: false,
    };
  }
  if (item.supersededOnAmendmentEntryIntoForce && amendmentInForce) {
    return {
      ...item,
      declaredLegalLayer: item.legalLayer,
      completionLayer: 'superseded-history',
      completionRequired: false,
      superseded: true,
    };
  }

  const adoptedFuture =
    item.legalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    item.bindingLevel === 'adopted-pending-oj';
  if (!adoptedFuture) {
    const provisionApplicableFrom = normalizeIsoDate(item.provisionApplicableFrom);
    const provisionApplicable =
      !isHeldBack(item) &&
      provisionApplicableFrom !== null &&
      legalStatus.asOfDate >= provisionApplicableFrom;
    return {
      ...item,
      declaredLegalLayer: item.legalLayer,
      legalLayer: item.legalLayer || AI_ACT_LEGAL_LAYER.currentLaw,
      bindingLevel: item.bindingLevel || 'binding-current-law',
      completionLayer: provisionApplicable ? 'operative-compliance' : 'future-readiness',
      completionRequired: item.bindingLevel !== 'voluntary-non-conclusive',
      provisionApplicableFrom,
      isApplicable: provisionApplicable,
      instrumentInForce: true,
      applicationReviewRequired:
        item.applicationBaselineReviewRequired === true || provisionApplicableFrom === null,
      superseded: false,
    };
  }

  const provisionApplicableFrom = laterIsoDate(
    legalStatus.entryIntoForce,
    item.provisionApplicableFrom,
  );
  const provisionApplicable =
    amendmentInForce &&
    !isHeldBack(item) &&
    (!provisionApplicableFrom ||
      legalStatus.asOfDate >= provisionApplicableFrom ||
      (legalStatus.activationMode === 'static-in-force' &&
        provisionApplicableFrom === legalStatus.entryIntoForce));
  const publishedPendingEntryIntoForce =
    legalStatus.legalStatus === 'published_pending_entry_into_force';
  return {
    ...item,
    declaredLegalLayer: item.legalLayer,
    legalLayer: amendmentInForce ? AI_ACT_LEGAL_LAYER.inForce : AI_ACT_LEGAL_LAYER.adoptedFuture,
    bindingLevel: amendmentInForce
      ? 'binding-amending-law'
      : publishedPendingEntryIntoForce
        ? 'published-pending-entry-into-force'
        : 'adopted-pending-oj',
    completionLayer: provisionApplicable ? 'operative-compliance' : 'future-readiness',
    completionRequired: true,
    provisionApplicableFrom,
    isApplicable: provisionApplicable,
    instrumentInForce: amendmentInForce,
    applicationReviewRequired: provisionApplicableFrom === null,
    superseded: false,
  };
}

/**
 * The application date of an unchanged requirement has passed since it was confirmed. The passing of
 * time alone changes neither version nor content, so the confirmation stays valid.
 */
function startedToApplySince(attestation, item) {
  return (
    attestation.attestedCompletionLayer === 'future-readiness' &&
    item.completionLayer === 'operative-compliance' &&
    normalizeIsoDate(attestation.attestedApplicableFrom) !== null &&
    normalizeIsoDate(attestation.attestedApplicableFrom) ===
      normalizeIsoDate(item.provisionApplicableFrom)
  );
}

/** A requirement that is held back asks for nothing a confirmation of the duty did not cover. */
function coveredWhileHeldBack(attestation, item) {
  return isHeldBack(item) && attestation.attestedCompletionLayer === 'operative-compliance';
}

function resolveComplianceAttestation(
  item,
  attestation,
  sourceFingerprint,
  sourceReviewFindings = [],
  sourceBaselineAt = null,
) {
  if (item.checked !== true) {
    return {
      ...item,
      attestation: attestation || null,
      attestationStatus: 'not-attested',
      attestationCurrent: false,
      carriedForwardReviewRequired: false,
      attestationReviewReasons: [],
      sourceReviewRequired: sourceReviewFindings.length > 0,
      sourceReviewFindings: sourceReviewFindings.map((finding) => ({ ...finding })),
    };
  }
  const reasons = [];
  for (const finding of sourceReviewFindings) {
    reasons.push(
      `legal-source-review-required:${finding.sourceRef || 'source'}:${
        finding.reason || 'review-required'
      }`,
    );
  }
  if (!attestation) {
    reasons.push('missing-attestation-metadata');
  } else {
    if (attestation.controlId !== item.controlId) reasons.push('control-id-mismatch');
    if (attestation.attestedLegalLayer !== item.legalLayer) {
      reasons.push('legal-layer-changed');
    }
    // A requirement that became voluntary asks for nothing the confirmation did not cover.
    if (
      attestation.attestedCompletionLayer !== item.completionLayer &&
      item.completionLayer !== 'optional-implementation-support' &&
      !startedToApplySince(attestation, item) &&
      !coveredWhileHeldBack(attestation, item)
    ) {
      reasons.push('completion-layer-changed');
    }
    if (
      normalizeIsoDate(attestation.attestedApplicableFrom) !==
      normalizeIsoDate(item.provisionApplicableFrom)
    ) {
      reasons.push('application-date-changed');
    }
    if (
      attestation.sourceFingerprint !== sourceFingerprint &&
      attestation.sourceFingerprint !== item.storedSourceFingerprint
    ) {
      reasons.push('legal-source-fingerprint-changed');
      for (const ref of item.replacedSourcesOf?.(attestation.sourceFingerprint) || []) {
        reasons.push(`${ref}:${SOURCE_REPLACED_REASON}`);
      }
    }
    if (sourceBaselineAt && Date.parse(attestation.attestedAt) < Date.parse(sourceBaselineAt)) {
      reasons.push('attestation-predates-legal-source-baseline');
    }
    if (attestation.carriedForwardReviewRequired === true) {
      reasons.push('carried-forward-review-required');
    }
  }
  const attestationCurrent = reasons.length === 0;
  return {
    ...item,
    attestation: attestation || null,
    attestationStatus: attestationCurrent ? 'attested' : 'review-required',
    attestationCurrent,
    carriedForwardReviewRequired: !attestationCurrent,
    attestationReviewReasons: [...new Set(reasons)],
    sourceReviewRequired: sourceReviewFindings.length > 0,
    sourceReviewFindings: sourceReviewFindings.map((finding) => ({ ...finding })),
  };
}

export function buildEuAiActComplianceViewState(aiactState = {}, options = {}) {
  const legalStatusOptions = buildComplianceLegalOptions(aiactState, options);
  const legalSourceSnapshot = createAiActLegalSourceSnapshot(legalStatusOptions);
  const legalStatus = legalSourceSnapshot.legalStatus;
  const explicitAttestationClock =
    options.attestationNow ?? options.now ?? options.legalStatusOptions?.now;
  const attestationNow =
    explicitAttestationClock ??
    (options.legalStatusOptions?.asOfDate
      ? new Date(`${options.legalStatusOptions.asOfDate}T23:59:59.999Z`)
      : new Date());
  const attestationNormalizationOptions = { now: attestationNow };
  const sourceFingerprint = buildEuAiActComplianceSourceFingerprint(legalSourceSnapshot);
  const importedCompliance = migrateEuAiActComplianceChecks({
    checks: aiactState.complianceChecks || {},
    schemaVersion: aiactState.complianceKeySchemaVersion || '',
    orphans: aiactState.complianceCheckOrphans || [],
  });
  const centralCompliance = readCentralComplianceState();
  const checks = cloneChecks({
    ...importedCompliance.checks,
    ...centralCompliance.checks,
  });
  const complianceCheckOrphans = migrateEuAiActComplianceChecks({
    checks,
    schemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    orphans: [...importedCompliance.orphans, ...centralCompliance.orphans],
  }).orphans;
  const evidence = cloneEvidence({
    ...(aiactState.complianceEvidence || {}),
    ...readEuAiActComplianceEvidence(),
  });
  const importedAttestations =
    aiactState.complianceAttestationSchemaVersion ===
    EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? cloneAttestations(aiactState.complianceCheckAttestations || {})
      : {};
  const attestations = cloneAttestations(
    {
      ...importedAttestations,
      ...readEuAiActComplianceCheckAttestations(),
    },
    attestationNormalizationOptions,
  );
  const answers = aiactState.answers || aiactState.flowchart?.answers || {};
  const obligationSource =
    aiactState.obligations instanceof Set
      ? [...aiactState.obligations]
      : Array.isArray(aiactState.obligations)
        ? aiactState.obligations
        : [];
  const obligations = obligationSource
    .map(normalizeObligation)
    .filter(Boolean)
    .map((obligation) => enrichAssessedObligationDeadline(obligation, aiactState, legalStatusOptions))
    .map((obligation) => {
      const resolvedItems = requirementRows(obligation)
        .map((item) => ({
          ...item,
          checked: checks[item.key] === true,
          evidenceKey: item.evidence?.key || '',
          evidenceNote: item.evidence?.key ? evidence[item.evidence.key] || '' : '',
        }))
        .map((item) => resolveRequirementLegalLayer(item, legalStatus))
        .map((item) => {
          const relevantSourceRefs = relevantLegalSourceRefs(item, legalStatus);
          const relevantSourceRefSet = new Set(relevantSourceRefs);
          const sourceReviewFindings = legalSourceSnapshot.releaseGate.findings.filter((finding) =>
            relevantSourceRefSet.has(finding.sourceRef),
          );
          const sourceBaselineAt = buildEuAiActComplianceSourceBaseline(
            legalSourceSnapshot,
            relevantSourceRefs,
          );
          return {
            ...item,
            relevantSourceRefs,
            sourceFingerprint: buildEuAiActComplianceSourceFingerprint(
              legalSourceSnapshot,
              relevantSourceRefs,
            ),
            storedSourceFingerprint: buildEuAiActComplianceSourceFingerprint(
              legalSourceSnapshot,
              relevantSourceRefs,
              { withStoredReviewDates: true },
            ),
            replacedSourcesOf: (fingerprint) =>
              replacedSourcesOf(fingerprint, legalSourceSnapshot, relevantSourceRefs),
            sourceBaselineAt,
            sourceReviewFindings,
          };
        })
        .map((item) =>
          resolveComplianceAttestation(
            item,
            attestations[item.key] || null,
            item.sourceFingerprint,
            item.sourceReviewFindings,
            item.sourceBaselineAt,
          ),
        )
        .map(({ storedSourceFingerprint: _stored, replacedSourcesOf: _replaced, ...item }) => ({
          ...item,
          evidenceComplete: !item.evidenceKey || item.evidenceNote.trim().length > 0,
          complete:
            item.checked === true &&
            item.attestationCurrent === true &&
            (!item.evidenceKey || item.evidenceNote.trim().length > 0),
        }));
      const supersededItems = resolvedItems.filter((item) => item.superseded === true);
      const published = resolvedItems.filter(
        (item) => item.superseded !== true && item.hiddenFromPublishedAssessment !== true,
      );
      const notApplicableItems = published.filter((item) => isExceptionRuledOut(item, answers));
      const items = published.filter((item) => !notApplicableItems.includes(item));
      const operativeItems = items.filter(
        (item) => item.completionRequired && item.completionLayer === 'operative-compliance',
      );
      const futureItems = items.filter(
        (item) => item.completionRequired && item.completionLayer === 'future-readiness',
      );
      const optionalItems = items.filter((item) => !item.completionRequired);
      const primaryItems = operativeItems.length > 0 ? operativeItems : futureItems;
      const checkedCount = primaryItems.filter((item) => item.complete).length;
      const totalCount = primaryItems.length;
      const optionalCompletedCount = optionalItems.filter((item) => item.complete).length;
      const operativeCheckedCount = operativeItems.filter((item) => item.complete).length;
      const futureReadinessCheckedCount = futureItems.filter((item) => item.complete).length;
      const attestationReviewRequiredCount = items.filter(
        (item) => item.checked === true && item.carriedForwardReviewRequired === true,
      ).length;
      const sourceReviewRequiredCount = items.filter(
        (item) => item.sourceReviewRequired === true,
      ).length;
      const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
      const nextItems = [...operativeItems, ...futureItems]
        .filter((item) => !item.complete)
        .slice(0, 3);
      return {
        id: obligation.id,
        title: obligation.title || obligation.id,
        article: obligation.article || '',
        deadline: obligation.deadline || '',
        deadlineKey: obligation.deadlineKey || '',
        deadlineDate: obligation.deadlineDate || null,
        deadlineStatus: obligation.deadlineStatus || '',
        deadlineStatusLabel: obligation.deadlineStatusLabel || '',
        deadlineBasis: obligation.deadlineBasis || '',
        deadlineSourceRefs: Array.isArray(obligation.deadlineSourceRefs)
          ? obligation.deadlineSourceRefs.slice()
          : [],
        deadlineSources: Array.isArray(obligation.deadlineSources)
          ? obligation.deadlineSources.slice()
          : [],
        deadlineReview: obligation.deadlineReview || null,
        deadlineInfo: obligation.deadlineInfo || null,
        summary: obligation.summary || '',
        legalLayer: obligation.legalLayer || obligation.deadlineInfo?.legalLayer || '',
        bindingLevel: obligation.bindingLevel || obligation.deadlineInfo?.bindingLevel || '',
        futureLayer: obligation.futureLayer || null,
        appliesTo: Array.isArray(obligation.appliesTo) ? obligation.appliesTo.slice() : [],
        sections: Array.isArray(obligation.sections) ? obligation.sections : [],
        requirements: Array.isArray(obligation.requirements) ? obligation.requirements : [],
        items,
        notApplicableItems,
        nextItems,
        checkedCount,
        totalCount,
        optionalCompletedCount,
        optionalTotalCount: optionalItems.length,
        supersededItems,
        supersededTotalCount: supersededItems.length,
        operativeCheckedCount,
        operativeTotalCount: operativeItems.length,
        futureReadinessCheckedCount,
        futureReadinessTotalCount: futureItems.length,
        attestationReviewRequiredCount,
        reattestationRequired: attestationReviewRequiredCount > 0,
        sourceReviewRequiredCount,
        futureReadinessPct:
          futureItems.length > 0
            ? Math.round((futureReadinessCheckedCount / futureItems.length) * 100)
            : 0,
        completionLayer:
          operativeItems.length > 0
            ? futureItems.length > 0
              ? 'mixed'
              : 'operative-compliance'
            : futureItems.length > 0
              ? 'future-readiness'
              : 'optional-implementation-support',
        pct,
        isDone: totalCount === 0 || checkedCount === totalCount,
        // Only voluntary requirements: nothing is due, which is not the same as done.
        voluntaryOnly: totalCount === 0 && optionalItems.length > 0,
      };
    });

  const totals = obligations.reduce(
    (acc, obligation) => {
      acc.checkedCount += obligation.operativeCheckedCount;
      acc.totalCount += obligation.operativeTotalCount;
      acc.optionalCompletedCount += obligation.optionalCompletedCount;
      acc.optionalTotalCount += obligation.optionalTotalCount;
      acc.attestationReviewRequiredCount += obligation.attestationReviewRequiredCount;
      acc.sourceReviewRequiredCount += obligation.sourceReviewRequiredCount;
      return acc;
    },
    {
      checkedCount: 0,
      totalCount: 0,
      optionalCompletedCount: 0,
      optionalTotalCount: 0,
      attestationReviewRequiredCount: 0,
      sourceReviewRequiredCount: 0,
    },
  );
  const futureTotals = obligations.reduce(
    (acc, obligation) => {
      acc.checkedCount += obligation.futureReadinessCheckedCount;
      acc.totalCount += obligation.futureReadinessTotalCount;
      return acc;
    },
    { checkedCount: 0, totalCount: 0 },
  );
  const pct =
    totals.totalCount > 0 ? Math.round((totals.checkedCount / totals.totalCount) * 100) : 0;
  const futureReadinessPct =
    futureTotals.totalCount > 0
      ? Math.round((futureTotals.checkedCount / futureTotals.totalCount) * 100)
      : 0;

  return {
    complianceKeySchemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckOrphans,
    complianceCheckMigration: {
      imported: importedCompliance.migration,
      central: centralCompliance.migration,
    },
    checks,
    evidence,
    attestations,
    sourceFingerprint,
    assessmentAsOf:
      aiactState.assessmentAsOf ||
      aiactState.legalAsOf ||
      aiactState.productLawContext?.asOfDate ||
      null,
    currentLegalAsOf: legalStatus.asOfDate,
    obligations,
    checkedCount: totals.checkedCount,
    totalCount: totals.totalCount,
    optionalCompletedCount: totals.optionalCompletedCount,
    optionalTotalCount: totals.optionalTotalCount,
    attestationReviewRequiredCount: totals.attestationReviewRequiredCount,
    reattestationRequired: totals.attestationReviewRequiredCount > 0,
    sourceReviewRequiredCount: totals.sourceReviewRequiredCount,
    futureReadinessCheckedCount: futureTotals.checkedCount,
    futureReadinessTotalCount: futureTotals.totalCount,
    futureReadinessPct,
    legalStatus,
    sourceReviewGate: legalSourceSnapshot.releaseGate,
    remainingCount: Math.max(0, totals.totalCount - totals.checkedCount),
    pct,
    nextItems: buildDeadlineAwareNextItems(obligations, 6),
  };
}

if (typeof window !== 'undefined') {
  window.__RKF_MODERN_EU_COMPLIANCE_CHECKS__ = readEuAiActComplianceChecks;
  window.__RKF_MODERN_EU_TOGGLE_REQ__ = (obligationId, article, step, checked, key) =>
    toggleEuAiActComplianceRequirement({ obligationId, article, step, checked, key });
  window.__RKF_MODERN_EU_COMPLIANCE_EVIDENCE__ = readEuAiActComplianceEvidence;
}
