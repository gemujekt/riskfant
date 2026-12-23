/**
 * @file core/content-assurance/approval.js
 * @module src/core/content-assurance/approval
 *
 * External release-approval resolution for content packs. Pack builders expose
 * content facts; this module binds them to a separate approval manifest.
 */

import approvalManifest from './approval-manifest.json' with { type: 'json' };
import { CONTENT_ASSURANCE_APPROVAL_POLICY, CONTENT_ASSURANCE_REVIEW_STAGES } from './constants.js';
import { normalizeText, uniqueValues } from './contract.js';
import {
  PRIVACY_APPLICABILITY_DECISION_SCHEMA_VERSION,
  PRIVACY_RELEVANT_THREAT_IDS,
} from '../../data/threats/audit-model.js';

export const CONTENT_APPROVAL_SCHEMA_VERSION = '2026.05-content-approval.1';

export const RELEASE_APPROVED_STATUS = 'approved-by-external-manifest';

export const APPROVAL_MANIFEST_RELEASE_STATUS = 'approved-for-customer-release';

export const APPROVAL_MANIFEST_PENDING_STATUS = 'pending-reapproval';

export const APPROVAL_MANIFEST_PENDING_DECISION = 'reapproval-required-before-customer-release';

const OPEN_REVIEW_STATUS_RE =
  /\b(needs|requires|pending|draft|unreviewed|todo|scope-option-no-article-ref)\b/i;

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

function fnv1a64(input) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, '0');
}

export function stableContentFingerprint(value) {
  return `fnv1a64:${fnv1a64(stableJson(value))}`;
}

function reviewStatusForFingerprint(status) {
  const text = normalizeText(status);
  return text || 'missing-review-status';
}

function sourceRefFingerprint(sourceRefs) {
  return uniqueValues(sourceRefs).sort();
}

function gatePolicyRows(pack) {
  return (Array.isArray(pack?.gates) ? pack.gates : [])
    .map((gate) => ({
      id: normalizeText(gate?.id),
      label: normalizeText(gate?.label),
      sourceGateId: normalizeText(gate?.sourceGateId),
      status: normalizeText(gate?.status),
      blocking: gate?.blocking === true,
      failures: uniqueValues(gate?.failures).sort(),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

/**
 * Return the semantic release-policy identity covered by a pack approval.
 *
 * Besides the normalized gate contract and current gate output, the Threat
 * Analysis identity binds the exact privacy-relevant threat set and the strict
 * revision-bound non-scope-decision schema. A change to any of these facts
 * therefore changes the releasable coverage fingerprint.
 */
export function packApprovalPolicyIdentity(pack) {
  const threatPrivacyPolicy =
    pack?.moduleId === 'threat-analysis'
      ? {
          ...CONTENT_ASSURANCE_APPROVAL_POLICY.privacyApplicability,
          privacyRelevantThreatIds: [...PRIVACY_RELEVANT_THREAT_IDS].sort(),
          nonScopeDecisionSchemaVersion: PRIVACY_APPLICABILITY_DECISION_SCHEMA_VERSION,
        }
      : null;
  return {
    schemaVersion: CONTENT_ASSURANCE_APPROVAL_POLICY.schemaVersion,
    gateBinding: {
      ...CONTENT_ASSURANCE_APPROVAL_POLICY.gateBinding,
      identityFields: [...CONTENT_ASSURANCE_APPROVAL_POLICY.gateBinding.identityFields],
    },
    privacyApplicability: threatPrivacyPolicy,
    gates: gatePolicyRows(pack),
  };
}

export function packApprovalPolicyFingerprint(pack) {
  return stableContentFingerprint(packApprovalPolicyIdentity(pack));
}

function renderedContentProjection(pack) {
  return {
    items: (pack?.items || []).map((item) => ({
      id: normalizeText(item.id),
      type: normalizeText(item.type),
      titleKey: normalizeText(item.titleKey),
      title: normalizeText(item.title),
      textKey: normalizeText(item.textKey),
      text: normalizeText(item.text),
      value: normalizeText(item.value),
    })),
    changeRecords: (pack?.changeRecords || []).map((record) => ({
      changeId: normalizeText(record.changeId),
      statementId: normalizeText(record.statementId),
      statementType: normalizeText(record.statementType),
      oldValue: normalizeText(record.oldValue),
      newValue: normalizeText(record.newValue),
      rationale: normalizeText(record.rationale),
    })),
  };
}

/**
 * The Threat pack carries one canonical DE+EN identity plus the selected
 * locale's rendered fields. Approval must bind the former and also prove that
 * the latter still matches it. This keeps DE/EN fingerprints identical while
 * making a post-build mutation of either representation release-invalidating.
 */
function renderedContentMatchesCanonicalIdentity(pack) {
  const identity = pack?.approvalContentIdentity;
  if (!identity) return true;
  const locale = pack?.contentLocale === 'en' ? 'en' : 'de';
  const expected = identity?.languages?.[locale];
  return Boolean(expected) && stableJson(renderedContentProjection(pack)) === stableJson(expected);
}

export function packApprovalFingerprint(pack) {
  const hasCanonicalContentIdentity = Boolean(pack?.approvalContentIdentity);
  return stableContentFingerprint({
    packId: pack.packId,
    moduleId: pack.moduleId,
    schemaVersion: pack.schemaVersion,
    packVersion: pack.packVersion,
    sourceRegistryVersion: pack.sourceRegistryVersion,
    counts: {
      items: pack.counts?.items || 0,
      changeRecords: pack.counts?.changeRecords || 0,
      sourceRefs: pack.counts?.sourceRefs || 0,
    },
    sourceRefs: sourceRefFingerprint(pack.sourceRefs),
    sourceRegistry: pack.sourceRegistry || [],
    approvalPolicy: packApprovalPolicyIdentity(pack),
    canonicalContentIdentity: pack.approvalContentIdentity || null,
    regulatoryContentIdentity: pack.regulatoryContentIdentity || null,
    renderedContentMatchesCanonicalIdentity: renderedContentMatchesCanonicalIdentity(pack),
    items: (pack.items || []).map((item) => ({
      id: item.id,
      type: item.type,
      moduleId: item.moduleId,
      frameworkTrack: item.frameworkTrack,
      bindingLevel: item.bindingLevel || '',
      titleKey: hasCanonicalContentIdentity ? '' : item.titleKey || '',
      title: hasCanonicalContentIdentity ? '' : item.title || '',
      textKey: hasCanonicalContentIdentity ? '' : item.textKey || '',
      text: hasCanonicalContentIdentity ? '' : item.text || '',
      value: hasCanonicalContentIdentity ? '' : item.value || '',
      legalRefs: uniqueValues(item.legalRefs).sort(),
      affectedIds: uniqueValues(item.affectedIds).sort(),
      sourceRefs: sourceRefFingerprint(item.sourceRefs),
      runtimeRef: item.runtimeRef || '',
      reviewStatus: reviewStatusForFingerprint(item.reviewStatus),
      changeId: item.changeId || '',
      evidence: item.evidence || null,
    })),
    changeRecords: (pack.changeRecords || []).map((record) => ({
      changeId: record.changeId,
      statementId: record.statementId,
      statementType: record.statementType,
      affectedIds: uniqueValues(record.affectedIds).sort(),
      oldValue: hasCanonicalContentIdentity ? '' : record.oldValue || '',
      newValue: hasCanonicalContentIdentity ? '' : record.newValue || '',
      rationale: hasCanonicalContentIdentity ? '' : record.rationale || '',
      sourceRefs: sourceRefFingerprint(record.sourceRefs),
      sourceDetails: record.sourceDetails || [],
      reviewStages: record.reviewStages || [],
      approvalStatus: record.approvalStatus || '',
    })),
  });
}

export function isOpenReviewStatus(status) {
  const text = normalizeText(status);
  return !text || OPEN_REVIEW_STATUS_RE.test(text);
}

function approvalRecordsFor(manifest = approvalManifest) {
  return Array.isArray(manifest?.packApprovals) ? manifest.packApprovals : [];
}

export function findPackApproval(packId, manifest = approvalManifest) {
  return approvalRecordsFor(manifest).find((record) => record.packId === packId) || null;
}

function missingApprovalStages(record, manifest = approvalManifest) {
  const requiredStages =
    Array.isArray(manifest.requiredStages) && manifest.requiredStages.length
      ? manifest.requiredStages
      : CONTENT_ASSURANCE_REVIEW_STAGES.map((stage) => stage.id);
  const approvedBy =
    record?.approvedBy && typeof record.approvedBy === 'object' ? record.approvedBy : {};
  return requiredStages.filter((stageId) => !normalizeText(approvedBy[stageId]));
}

export function manifestShapeFailures(manifest = approvalManifest) {
  const failures = [];
  if (!manifest || typeof manifest !== 'object') return ['approval-manifest:missing'];
  if (manifest.schemaVersion !== CONTENT_APPROVAL_SCHEMA_VERSION) {
    failures.push(`approval-manifest.schemaVersion:${manifest.schemaVersion || 'missing'}`);
  }
  for (const field of [
    'manifestId',
    'manifestVersion',
    'status',
    'decision',
    'createdAt',
    'validForContentSourcesVersion',
  ]) {
    if (!normalizeText(manifest[field])) failures.push(`approval-manifest.${field}:missing`);
  }
  if (
    ![APPROVAL_MANIFEST_RELEASE_STATUS, APPROVAL_MANIFEST_PENDING_STATUS].includes(manifest.status)
  ) {
    failures.push(`approval-manifest.status:${manifest.status || 'missing'}:unsupported`);
  } else if (
    manifest.status === APPROVAL_MANIFEST_PENDING_STATUS &&
    manifest.decision !== APPROVAL_MANIFEST_PENDING_DECISION
  ) {
    failures.push(
      `approval-manifest.decision:${manifest.decision || 'missing'}->${APPROVAL_MANIFEST_PENDING_DECISION}`,
    );
  } else if (
    manifest.status === APPROVAL_MANIFEST_RELEASE_STATUS &&
    !/^approved-for-/.test(normalizeText(manifest.decision))
  ) {
    failures.push(`approval-manifest.decision:${manifest.decision || 'missing'}:not-approved`);
  }
  const requiredStages = Array.isArray(manifest.requiredStages) ? manifest.requiredStages : [];
  for (const stage of CONTENT_ASSURANCE_REVIEW_STAGES) {
    if (!requiredStages.includes(stage.id))
      failures.push(`approval-manifest.requiredStages:${stage.id}:missing`);
  }
  if (!approvalRecordsFor(manifest).length)
    failures.push('approval-manifest.packApprovals:missing');
  return failures;
}

export function evaluatePackApproval(pack, manifest = approvalManifest) {
  const bindingFailures = [];
  const record = findPackApproval(pack.packId, manifest);
  const coverageFingerprint = packApprovalFingerprint(pack);
  const approvalPolicyFingerprint = packApprovalPolicyFingerprint(pack);

  if (!record) {
    bindingFailures.push(`${pack.packId}:approval-record-missing`);
  } else {
    const approvedFingerprints = uniqueValues([
      record.coverageFingerprint,
      ...(Array.isArray(record.coverageFingerprints) ? record.coverageFingerprints : []),
    ]);
    if (record.status !== 'approved')
      bindingFailures.push(`${pack.packId}:approval-status:${record.status || 'missing'}`);
    if (record.decision !== 'approved-for-customer-release') {
      bindingFailures.push(`${pack.packId}:approval-decision:${record.decision || 'missing'}`);
    }
    if (record.moduleId !== pack.moduleId)
      bindingFailures.push(
        `${pack.packId}:moduleId:${record.moduleId || 'missing'}->${pack.moduleId}`,
      );
    if (!approvedFingerprints.includes(coverageFingerprint)) {
      bindingFailures.push(
        `${pack.packId}:coverageFingerprint:${approvedFingerprints.join('|') || 'missing'}->${coverageFingerprint}`,
      );
    }
    const approvedContentSourcesVersion =
      normalizeText(record.validForContentSourcesVersion) ||
      normalizeText(manifest.validForContentSourcesVersion);
    if (approvedContentSourcesVersion !== pack.sourceRegistryVersion) {
      bindingFailures.push(
        `${pack.packId}:contentSourcesVersion:${approvedContentSourcesVersion || 'missing'}->${pack.sourceRegistryVersion}`,
      );
    }
    if (!Array.isArray(record.affectedIds) || record.affectedIds.length === 0) {
      bindingFailures.push(`${pack.packId}:affectedIds:missing`);
    }
    if (!Array.isArray(record.sourceRefs) || record.sourceRefs.length === 0) {
      bindingFailures.push(`${pack.packId}:sourceRefs:missing`);
    } else {
      const approvedSourceRefs = uniqueValues(record.sourceRefs).sort();
      const currentSourceRefs = uniqueValues(pack.sourceRefs).sort();
      if (stableJson(approvedSourceRefs) !== stableJson(currentSourceRefs)) {
        bindingFailures.push(
          `${pack.packId}:sourceRefs:${approvedSourceRefs.join('|') || 'missing'}->${currentSourceRefs.join('|') || 'missing'}`,
        );
      }
    }
    if (!normalizeText(record.rationale)) bindingFailures.push(`${pack.packId}:rationale:missing`);
    if (!normalizeText(record.evidenceUri))
      bindingFailures.push(`${pack.packId}:evidenceUri:missing`);
    bindingFailures.push(
      ...missingApprovalStages(record, manifest).map(
        (stageId) => `${pack.packId}:approval-stage:${stageId}:missing`,
      ),
    );
  }

  const bindingValid = bindingFailures.length === 0;
  const failures = [...bindingFailures];
  if (bindingValid && manifest?.status !== APPROVAL_MANIFEST_RELEASE_STATUS) {
    failures.push(
      `${pack.packId}:approval-manifest-status:${manifest?.status || 'missing'}->${APPROVAL_MANIFEST_RELEASE_STATUS}`,
    );
  }
  const approved = failures.length === 0;
  return {
    approved,
    bindingValid,
    status: approved ? RELEASE_APPROVED_STATUS : 'approval-blocked',
    approvalId: record?.approvalId || '',
    manifestId: manifest?.manifestId || '',
    manifestVersion: manifest?.manifestVersion || '',
    coverageFingerprint,
    approvalPolicyFingerprint,
    approvedCoverageFingerprint: record?.coverageFingerprint || '',
    approvedCoverageFingerprints: uniqueValues([
      record?.coverageFingerprint || '',
      ...(Array.isArray(record?.coverageFingerprints) ? record.coverageFingerprints : []),
    ]),
    failures,
    bindingFailures,
    record: record
      ? {
          approvalId: record.approvalId,
          status: record.status,
          decision: record.decision,
          approvedAt: record.approvedAt,
          approvedBy: { ...(record.approvedBy || {}) },
          affectedIds: [...(record.affectedIds || [])],
          sourceRefs: [...(record.sourceRefs || [])],
          rationale: record.rationale || '',
          evidenceUri: record.evidenceUri || '',
        }
      : null,
  };
}

/**
 * Validate that the top-level manifest status truthfully represents its exact
 * pack bindings. Historical approvals may remain as evidence, but a manifest
 * with any stale/missing binding must say `pending-reapproval`; conversely, a
 * fully current binding set must not remain in a release-looking pending state.
 */
export function manifestBindingStateFailures(packs, manifest = approvalManifest) {
  const packList = Array.isArray(packs) ? packs : [];
  const everyBindingCurrent =
    packList.length > 0 && packList.every((pack) => pack?.releaseApproval?.bindingValid === true);
  const expectedStatus = everyBindingCurrent
    ? APPROVAL_MANIFEST_RELEASE_STATUS
    : APPROVAL_MANIFEST_PENDING_STATUS;
  return manifest?.status === expectedStatus
    ? []
    : [`approval-manifest.status:${manifest?.status || 'missing'}->${expectedStatus}`];
}

export function applyApprovalToPack(pack, manifest = approvalManifest) {
  const releaseApproval = evaluatePackApproval(pack, manifest);
  const effectiveReviewStatus = releaseApproval.approved
    ? RELEASE_APPROVED_STATUS
    : pack.review?.status || 'approval-blocked';
  return {
    ...pack,
    items: (pack.items || []).map((item) => ({
      ...item,
      effectiveReviewStatus: releaseApproval.approved ? RELEASE_APPROVED_STATUS : item.reviewStatus,
      releaseApprovalRef: releaseApproval.approvalId,
    })),
    statements: (pack.statements || pack.items || []).map((item) => ({
      ...item,
      effectiveReviewStatus: releaseApproval.approved ? RELEASE_APPROVED_STATUS : item.reviewStatus,
      releaseApprovalRef: releaseApproval.approvalId,
    })),
    changeRecords: (pack.changeRecords || []).map((record) => ({
      ...record,
      approvalStatus: releaseApproval.approved ? RELEASE_APPROVED_STATUS : record.approvalStatus,
      approvalRef: releaseApproval.approvalId,
    })),
    review: {
      ...(pack.review || {}),
      status: effectiveReviewStatus,
      sourceStatus: pack.review?.status || '',
      approvalRef: releaseApproval.approvalId,
      approvalManifestId: releaseApproval.manifestId,
      approvalManifestVersion: releaseApproval.manifestVersion,
      coverageFingerprint: releaseApproval.coverageFingerprint,
    },
    releaseApproval,
  };
}

export function approvalManifestSnapshot(manifest = approvalManifest) {
  return {
    schemaVersion: manifest?.schemaVersion || '',
    manifestId: manifest?.manifestId || '',
    manifestVersion: manifest?.manifestVersion || '',
    status: manifest?.status || '',
    decision: manifest?.decision || '',
    createdAt: manifest?.createdAt || '',
    validForContentSourcesVersion: manifest?.validForContentSourcesVersion || '',
    releaseLanes: Array.isArray(manifest?.releaseLanes) ? [...manifest.releaseLanes] : [],
    requiredStages: Array.isArray(manifest?.requiredStages) ? [...manifest.requiredStages] : [],
    packApprovals: approvalRecordsFor(manifest).map((record) => ({
      approvalId: record.approvalId || '',
      packId: record.packId || '',
      moduleId: record.moduleId || '',
      frameworkTrack: record.frameworkTrack || '',
      status: record.status || '',
      decision: record.decision || '',
      coverageFingerprint: record.coverageFingerprint || '',
      coverageFingerprints: Array.isArray(record.coverageFingerprints)
        ? [...record.coverageFingerprints]
        : [],
      validForContentSourcesVersion: record.validForContentSourcesVersion || '',
      approvedAt: record.approvedAt || '',
      approvedBy: { ...(record.approvedBy || {}) },
      affectedIds: Array.isArray(record.affectedIds) ? [...record.affectedIds] : [],
      sourceRefs: Array.isArray(record.sourceRefs) ? [...record.sourceRefs] : [],
      rationale: record.rationale || '',
      evidenceUri: record.evidenceUri || '',
    })),
  };
}

export { approvalManifest };
