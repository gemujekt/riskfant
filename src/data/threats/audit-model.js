/**
 * @file Threat catalogue audit model
 * @module src/data/threats/audit-model
 *
 * Builds reviewer/auditor-facing structures from the canonical threat
 * catalogue. Runtime UI, exports and gates can use this one derivation instead
 * of each inventing their own partial view.
 */

import defaultCatalog from './catalog.json' with { type: 'json' };
import manifest from './MANIFEST.json' with { type: 'json' };
import { PHASES } from './phases.js';
import { MAPPING_FRAMEWORKS } from './mappings.js';
import { getMitigationInfo } from './mitigation-info.js';
import {
  getReferenceEvidenceDocument,
  listThreatReferenceEvidence,
  resolveReferenceEvidence,
} from './reference-evidence.js';
import {
  CONTENT_SOURCES_VERSION,
  getContentSource,
  listContentSources,
} from '../content-sources.js';
import {
  DECISIONS,
  THREAT_PROFILES,
  THREAT_PROFILE_VERSION,
  resolveThreatProfile,
} from './profiles.js';
import {
  THREAT_AUDIT_SCHEMA_VERSION,
  THREAT_CONTENT_QA_SCHEMA_VERSION as CONTENT_QA_SCHEMA_VERSION,
} from '../../contracts.js';
import { applyReview } from './audit-reviews-overlay.js';
import {
  installThreatAuditData,
  buildMitigationControls,
  buildMappingRationales,
  mitigationIdNumber,
  sortMitigationIdsByNumber,
} from '@riskfant/domain-core/threats';

export { THREAT_AUDIT_SCHEMA_VERSION, CONTENT_QA_SCHEMA_VERSION };

// BRIDGE. The two control/mapping derivation functions
// `buildMitigationControls` and `buildMappingRationales` live in the
// headless, isomorphic domain core (@riskfant/domain-core/threats), which the
// Control-Library (@riskfant/domain-core/controls) reuses. This module is the SPA
// ADAPTER for that derivation: it owns the data tables PHYSICALLY (mappings,
// phases, content-sources, mitigation-info, the review overlay - all under
// src/data) and INSTALLS them into the core once at load via
// installThreatAuditData; the global-free core never imports SPA data. The two
// functions are re-exported below with unchanged signatures so every
// caller (this module's own buildThreatAuditModel/buildCandidateProposals/
// buildContentQualityStatements, plus src/export/threat-risk-matrix.js and the
// src/data/threats barrel) keeps working unchanged. Do NOT re-add the local
// derivation here - fix the core, rebuild, compare.
installThreatAuditData({
  MAPPING_FRAMEWORKS,
  PHASES,
  CONTENT_SOURCES_VERSION,
  getContentSource,
  listContentSources,
  getMitigationInfo,
  resolveReferenceEvidence,
  applyReview,
});

export { buildMitigationControls, buildMappingRationales };

const INITIAL_CONTENT_BASELINE = '[initial-fail-closed-baseline]';

export const CONTENT_REVIEW_STAGES = Object.freeze([
  Object.freeze({
    id: 'domain-author',
    label: 'Fachautor',
    responsibility:
      'Drafts or changes factual and regulatory content with affected IDs, before/after classification and rationale.',
    requiredEvidence: Object.freeze([
      'affectedIds',
      'oldValue',
      'newValue',
      'rationale',
      'sourceRefs',
    ]),
  }),
  Object.freeze({
    id: 'adversarial-reviewer',
    label: 'Adversarial Reviewer',
    responsibility:
      'Challenges mappings, omissions, overreach, stale taxonomy and cross-module side effects.',
    requiredEvidence: Object.freeze(['challengeNotes', 'counterExamples', 'decision']),
  }),
  Object.freeze({
    id: 'source-reviewer',
    label: 'Quellen-Reviewer',
    responsibility:
      'Verifies authority, version, publication date, URL, module applicability and official-source status.',
    requiredEvidence: Object.freeze(['authority', 'version', 'publicationDate', 'url', 'modules']),
  }),
  Object.freeze({
    id: 'release-approval',
    label: 'Release-Freigabe',
    responsibility:
      'Approves promotion from draft to releasable product only after gates, tests and explicit acceptance pass.',
    requiredEvidence: Object.freeze(['gateReport', 'testReport', 'approvalRecord']),
  }),
]);

export const CONTENT_UPDATE_POLICY = Object.freeze({
  cadence: 'monthly-and-source-change-driven',
  automaticAdoption: false,
  adoptionMode: 'evidence-package-required',
  sourceDiffMode: 'pinned-source-review',
  releaseRule: 'no-promotion-with-open-blocker',
});

export const CONTENT_RENDERER_EXPORT_CONTRACT = Object.freeze({
  requiredSelectors: Object.freeze([
    '[data-content-quality="hero"]',
    '[data-content-quality-gate]',
    '[data-content-quality-track]',
    '[data-content-quality-review-stage]',
    '[data-content-quality-action="export"]',
  ]),
  requiredPayloadKeys: Object.freeze([
    'schemaVersion',
    'activeModuleId',
    'gates',
    'reviewStages',
    'updatePolicy',
    'changeContract',
    'sourceRegistry',
    'sourceRefs',
    'statements',
    'changeRecords',
  ]),
});

export const CONTENT_MODULE_TRACKS = Object.freeze([
  Object.freeze({
    id: 'threat-analysis',
    label: 'Bedrohungsanalyse',
    sourceModule: 'threats',
    status: 'active-panel-module',
  }),
  Object.freeze({
    id: 'eu-ai-act',
    label: 'EU AI Act',
    sourceModule: 'eu-ai-act',
    status: 'separate-track-planned',
  }),
  Object.freeze({
    id: 'gdpr-edpb',
    label: 'DSGVO / EDPB',
    sourceModule: 'dsgvo',
    status: 'separate-track-planned',
  }),
]);

export const PRIVACY_RELEVANT_THREAT_IDS = Object.freeze([
  'T-003',
  'T-015',
  'T-016',
  'T-017',
  'T-028',
  'T-042',
  'T-045',
  'T-053',
  'T-054',
  'T-057',
  'T-064',
  'T-065',
  'T-066',
  'T-067',
  'T-070',
  'T-071',
]);

export const SAFETY_RELEVANT_THREAT_IDS = Object.freeze([
  'T-011',
  'T-022',
  'T-023',
  'T-024',
  'T-025',
  'T-026',
  'T-027',
  'T-028',
  'T-029',
  'T-030',
  'T-031',
  'T-032',
  'T-033',
]);

export const SECURITY_RELEVANT_THREAT_IDS = Object.freeze([
  'T-001',
  'T-002',
  'T-003',
  'T-004',
  'T-005',
  'T-006',
  'T-007',
  'T-008',
  'T-009',
  'T-010',
  'T-012',
  'T-013',
  'T-014',
  'T-017',
  'T-018',
  'T-019',
  'T-020',
  'T-032',
  'T-036',
  'T-037',
  'T-039',
  'T-040',
  'T-041',
  'T-042',
  'T-043',
  'T-044',
  'T-045',
]);

export const PRIVACY_APPLICABILITY_DECISION_SCHEMA_VERSION = '1.0.0';

const LIST_SEPARATOR = ' | ';

function defaultTranslate(key) {
  return key || '';
}

function normalizeLanguage(language) {
  return language === 'en' ? 'en' : 'de';
}

function translated(translate, key, fallback = '') {
  if (!key) return fallback || '';
  if (typeof translate === 'function') {
    const value = translate(key);
    if (value && value !== key) return value;
  }
  return fallback || key;
}

function stableThreatId(threat, idx = 0) {
  return threat?.id || `T-${String(threat?.number || idx + 1).padStart(3, '0')}`;
}

function normalizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function frameworkSourceRefs(framework) {
  return Array.isArray(framework?.sourceRefs)
    ? framework.sourceRefs.map((ref) => normalizeText(ref)).filter(Boolean)
    : [];
}

function uniqueValues(values) {
  return [...new Set((values || []).map(normalizeText).filter(Boolean))];
}

function sourceRefsForThreat(threat) {
  return uniqueValues(
    listThreatReferenceEvidence(threat)
      .map((row) => row.evidence?.documentId)
      .filter(Boolean),
  );
}

function resolvedSourceDetails(sourceRefs) {
  return sourceRefs
    .map((sourceRef) => {
      const source = getContentSource(sourceRef);
      if (!source) return null;
      return {
        sourceRef,
        authority: source.authority || '',
        title: source.title || '',
        version: source.version || '',
        publicationDate: source.publicationDate || '',
        url: source.url || '',
        modules: Array.isArray(source.modules) ? [...source.modules] : [],
        evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
      };
    })
    .filter(Boolean);
}

function allFrameworkSourceRefs(frameworkIds = Object.keys(MAPPING_FRAMEWORKS)) {
  return [...new Set(frameworkIds.flatMap((id) => frameworkSourceRefs(MAPPING_FRAMEWORKS[id])))];
}

function sourceRegistryGateRows(sourceRefs) {
  return sourceRefs.map((sourceRef) => {
    const source = getContentSource(sourceRef);
    const requiredFields = ['authority', 'title', 'version', 'publicationDate', 'url'];
    const missingFields = source
      ? requiredFields.filter((field) => !normalizeText(source[field]))
      : requiredFields;
    const missingModule = source && (!Array.isArray(source.modules) || source.modules.length === 0);
    const missingEvidence =
      source && (!Array.isArray(source.evidence) || source.evidence.length === 0);
    return {
      sourceRef,
      ok: Boolean(source) && missingFields.length === 0 && !missingModule && !missingEvidence,
      missingFields: [
        ...missingFields,
        missingModule ? 'modules' : '',
        missingEvidence ? 'evidence' : '',
      ].filter(Boolean),
      authority: source?.authority || '',
      version: source?.version || '',
      publicationDate: source?.publicationDate || '',
      url: source?.url || '',
      modules: Array.isArray(source?.modules) ? source.modules : [],
    };
  });
}

function sourceEvidenceFromRefs(sourceRefs) {
  const sourceDetails = resolvedSourceDetails(sourceRefs);
  return {
    sourceRefs,
    sourceDetails,
    authority: uniqueValues(sourceDetails.map((source) => source.authority)).join(', '),
    version: uniqueValues(sourceDetails.map((source) => source.version)).join(', '),
    publicationDate: uniqueValues(sourceDetails.map((source) => source.publicationDate)).join(', '),
    url: uniqueValues(sourceDetails.map((source) => source.url)).join(', '),
    modules: uniqueValues(sourceDetails.flatMap((source) => source.modules || [])),
  };
}

function contentStatement({
  statementId,
  moduleId = 'threat-analysis',
  affectedIds,
  frameworkTrack,
  statementType,
  statement,
  oldValue = INITIAL_CONTENT_BASELINE,
  newValue,
  sourceRefs,
  reviewStatus = 'needs-domain-review',
}) {
  const evidence = sourceEvidenceFromRefs(uniqueValues(sourceRefs));
  return {
    statementId,
    changeId: `${statementId}.change.${CONTENT_SOURCES_VERSION}`,
    moduleId,
    affectedIds: uniqueValues(affectedIds),
    frameworkTrack,
    statementType,
    statement: normalizeText(statement),
    oldValue: normalizeText(oldValue),
    newValue: normalizeText(newValue),
    ...evidence,
    reviewStatus,
  };
}

function firstSentence(value, max = 240) {
  const text = normalizeText(value);
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const boundary = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('; '),
    slice.lastIndexOf(', '),
  );
  return `${slice.slice(0, boundary > 90 ? boundary + 1 : max).trim()} ...`;
}

function threatName(threat, translate) {
  return translated(translate, threat.nameKey, threat.name || threat.title || threat.id || '');
}

function threatDescription(threat, translate) {
  return translated(translate, threat.descKey, threat.description || threat.desc || '');
}

function phaseLabel(threat, translate) {
  const phase = PHASES[threat.phaseId];
  return phase ? translated(translate, phase.labelKey, phase.fallback) : threat.phaseId || '';
}

function riskTypeLabel(threat, translate, language) {
  if (threat.riskType === 'org') {
    return translated(
      translate,
      'threat.riskType.organisational',
      language === 'en' ? 'Organisational' : 'Organisatorisch',
    );
  }
  return translated(
    translate,
    'threat.riskType.technical',
    language === 'en' ? 'Technical' : 'Technisch',
  );
}

// The control/mapping-derivation helpers (titleCaseFromClause, controlIdFromMapping,
// mappingType, confidenceForMapping, evidenceTypeForMitigation, ownerRoleForMitigation,
// maturityLevelForMitigation, threatFocus) live with buildMitigationControls /
// buildMappingRationales in @riskfant/domain-core/threats. They are not
// referenced by the functions that remain in this SPA bridge.

/**
 * Catalogue with only its active threats (catalogue schema 3.1). Retired
 * threats are merged into their successor: they get no threat, text, control,
 * profile or candidate review subject of their own. Their framework mappings
 * stay bound to them (verified relations, approval binding) and are still
 * counted and reviewed through {@link countCatalogMappings} and
 * buildMappingRationales on the full catalogue. Same object when nothing is
 * retired.
 */
export function activeThreatCatalog(catalog) {
  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  if (!threats.some((threat) => threat?.status === 'retired')) return catalog;
  return { ...catalog, threats: threats.filter((threat) => threat?.status !== 'retired') };
}

function resolvedProfileCatalog(catalog, translate, language) {
  return {
    ...catalog,
    threats: (catalog.threats || []).map((threat) => ({
      ...threat,
      name: threatName(threat, translate),
      description: threatDescription(threat, translate),
      phaseLabel: phaseLabel(threat, translate),
      riskTypeLabel: riskTypeLabel(threat, translate, language),
    })),
  };
}

function profileLabels(profile) {
  return profile?.label || { de: '', en: '' };
}

export function countCatalogMappings(catalog = defaultCatalog) {
  return (catalog.threats || []).reduce(
    (sum, threat) =>
      sum +
      Object.values(threat.mappings || {}).reduce(
        (inner, entries) => inner + (Array.isArray(entries) ? entries.length : 0),
        0,
      ),
    0,
  );
}

export function buildMappingReconciliation(catalog = defaultCatalog, sourceManifest = manifest) {
  const byFramework = {};
  for (const frameworkId of Object.keys(MAPPING_FRAMEWORKS)) byFramework[frameworkId] = 0;

  for (const threat of catalog.threats || []) {
    for (const [frameworkId, entries] of Object.entries(threat.mappings || {})) {
      byFramework[frameworkId] =
        (byFramework[frameworkId] || 0) + (Array.isArray(entries) ? entries.length : 0);
    }
  }

  const structuredTotal = Object.values(byFramework).reduce((sum, count) => sum + count, 0);
  const manifestTotal = Number(sourceManifest?.statistics?.mappingsTotal || 0);
  const base = Object.entries(byFramework).map(([frameworkId, count]) => ({
    source: 'catalog.json',
    countingMode: 'structured-framework-array-entry',
    frameworkId,
    rawCount: count,
    splitCount: count,
    structuredCount: count,
    delta: 0,
    rootCause: 'Current canonical catalogue stores one mapping per framework array entry.',
    decision: 'accepted-current-source-of-truth',
    reviewer: '',
    reviewedAt: '',
  }));

  return [
    ...base,
    {
      source: 'MANIFEST.json',
      countingMode: 'manifest-total',
      frameworkId: 'all',
      rawCount: manifestTotal,
      splitCount: structuredTotal,
      structuredCount: structuredTotal,
      delta: manifestTotal - structuredTotal,
      rootCause:
        manifestTotal === structuredTotal
          ? 'Manifest total matches canonical structured mapping entries.'
          : 'Manifest used an obsolete or undefined count; canonical structured entries reconcile to the catalog and the split view.',
      decision: manifestTotal === structuredTotal ? 'accepted' : 'superseded-by-structured-count',
      reviewer: '',
      reviewedAt: '',
    },
  ];
}

// buildMitigationControls + buildMappingRationales live in the domain core
// (@riskfant/domain-core/threats) and are imported + re-exported at the top of
// this module. The functions below call them by the same name (the imported
// core versions).

export function buildProfileDecisionRows(fullCatalog = defaultCatalog, options = {}) {
  const catalog = activeThreatCatalog(fullCatalog);
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  const profileCatalog = resolvedProfileCatalog(catalog, translate, language);
  const rows = [];
  for (const profileId of Object.keys(THREAT_PROFILES)) {
    const profile = THREAT_PROFILES[profileId];
    const result = resolveThreatProfile(profileCatalog, [], {
      profileIds: [profileId],
      locale: language,
    });
    const byId = new Map(result.items.map((item) => [item.id, item]));
    for (const threat of catalog.threats || []) {
      const threatId = stableThreatId(threat);
      const item = byId.get(threatId);
      const decision = item?.decision || DECISIONS.HIDDEN;
      const row = {
        profileId,
        profileLabel_de: profileLabels(profile).de,
        profileLabel_en: profileLabels(profile).en,
        threatId,
        threatName: threatName(threat, translate),
        decision,
        decisionReason: item?.reason || '',
        decisionRule: profile.rules?.[threatId] || 'implicit-hidden',
        source: item?.decisionSource || 'base-profile-rule',
        decisionRationaleType:
          item?.decisionSource === 'scope-gate' ? 'scope-gate' : 'profile-rule',
        reviewStatus: 'needs-domain-review',
        owner: '',
        reviewer: '',
        reviewedAt: '',
        waiverId: '',
        testEvidence: '',
        profileVersion: THREAT_PROFILE_VERSION,
      };
      rows.push(
        applyReview('profile-decision', `${profileId}:${threatId}`, row, language, options.reviews),
      );
    }
  }
  return rows;
}

/**
 * Statement field of a mitigation text (`mit.N`), taken from the stable
 * mitigation ID (mitigation-ID resolution) so content-quality fingerprints
 * stay bound to the control when mitigations are reordered. The array
 * position is only the fallback for foreign catalogues without own IDs.
 */
function mitigationTextField(threatId, mitigation, mitigationIndex) {
  const id = typeof mitigation?.id === 'string' ? mitigation.id.trim() : '';
  const number = id.startsWith(`${threatId}.mit.`) ? mitigationIdNumber(id) : null;
  return `mit.${number ?? mitigationIndex + 1}`;
}

export function buildThreatTextRows(fullCatalog = defaultCatalog, options = {}) {
  const catalog = activeThreatCatalog(fullCatalog);
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  return (catalog.threats || []).flatMap((threat, threatIndex) => {
    const threatId = stableThreatId(threat, threatIndex);
    const base = [
      {
        language,
        textScope: 'threat',
        threatId,
        field: 'name',
        key: threat.nameKey,
        value: threatName(threat, translate),
      },
      {
        language,
        textScope: 'threat',
        threatId,
        field: 'description',
        key: threat.descKey,
        value: threatDescription(threat, translate),
      },
    ];
    const mitigations = (threat.recommendedMitigations || []).map(
      (mitigation, mitigationIndex) => ({
        language,
        textScope: 'mitigation',
        threatId,
        field: mitigationTextField(threatId, mitigation, mitigationIndex),
        key: mitigation.labelKey,
        value: translated(
          translate,
          mitigation.labelKey,
          mitigation.label || mitigation.title || '',
        ),
      }),
    );
    return [...base, ...mitigations];
  });
}

export function validatePrivacyApplicabilityDecision(threat, options = {}) {
  const threatId = stableThreatId(threat);
  const decision = threat?.privacyApplicabilityDecision;
  const failures = [];
  const asOfDate = normalizeText(options.asOfDate || new Date().toISOString().slice(0, 10));
  const evidence = getReferenceEvidenceDocument();
  const exactFields = (value, expected, label) => {
    const actual = Object.keys(value || {})
      .sort()
      .join('|');
    const wanted = [...expected].sort().join('|');
    if (actual !== wanted) failures.push(`${label}:fields`);
  };
  const nonEmptyList = (value) =>
    Array.isArray(value) && value.length > 0 && value.every((item) => normalizeText(item));

  if (!decision || typeof decision !== 'object' || Array.isArray(decision)) {
    return { valid: false, failures: ['decision:missing'], decision: null };
  }
  exactFields(
    decision,
    [
      'schemaVersion',
      'decisionId',
      'threatId',
      'status',
      'outcome',
      'rationale',
      'reviewedBy',
      'reviewedAt',
      'nextReviewAt',
      'evidenceRefs',
      'reconsiderationTriggers',
      'binding',
    ],
    'decision',
  );
  if (decision.schemaVersion !== PRIVACY_APPLICABILITY_DECISION_SCHEMA_VERSION) {
    failures.push('decision:schema-version');
  }
  if (!normalizeText(decision.decisionId)) failures.push('decision:id');
  if (normalizeText(decision.threatId) !== threatId) failures.push('decision:threat-id');
  if (decision.status !== 'approved') failures.push('decision:status');
  if (decision.outcome !== 'no-general-gdpr-edpb-mapping') failures.push('decision:outcome');
  exactFields(decision.rationale, ['de', 'en'], 'rationale');
  if (!normalizeText(decision.rationale?.de) || !normalizeText(decision.rationale?.en)) {
    failures.push('decision:rationale');
  }
  exactFields(decision.reviewedBy, ['domainOwner', 'privacyReviewer'], 'reviewedBy');
  const domainOwner = normalizeText(decision.reviewedBy?.domainOwner);
  const privacyReviewer = normalizeText(decision.reviewedBy?.privacyReviewer);
  if (!domainOwner || !privacyReviewer || domainOwner === privacyReviewer) {
    failures.push('decision:independent-reviewers');
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(normalizeText(decision.reviewedAt))) {
    failures.push('decision:reviewed-at');
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(normalizeText(decision.nextReviewAt)) ||
    normalizeText(decision.nextReviewAt) < asOfDate
  ) {
    failures.push('decision:next-review-at');
  }
  if (!nonEmptyList(decision.evidenceRefs)) failures.push('decision:evidence-refs');
  if (!nonEmptyList(decision.reconsiderationTriggers)) {
    failures.push('decision:reconsideration-triggers');
  }
  exactFields(
    decision.binding,
    ['referenceEvidenceVersion', 'referenceRelationSetSha256', 'threatSemanticSha256'],
    'binding',
  );
  if (
    normalizeText(decision.binding?.referenceEvidenceVersion) !== normalizeText(evidence.version)
  ) {
    failures.push('decision:reference-evidence-version');
  }
  if (
    normalizeText(decision.binding?.referenceRelationSetSha256) !==
    normalizeText(evidence.relationSetSha256)
  ) {
    failures.push('decision:relation-set');
  }
  if (
    normalizeText(decision.binding?.threatSemanticSha256) !==
    normalizeText(evidence.catalogBinding?.threatSemanticFingerprints?.[threatId])
  ) {
    failures.push('decision:threat-semantic-binding');
  }
  return { valid: failures.length === 0, failures, decision };
}

export function buildThreatAuditFlags(threat, options = {}) {
  const threatId = stableThreatId(threat);
  const gdprRefs = Array.isArray(threat?.mappings?.gdpr) ? threat.mappings.gdpr : [];
  const privacyRelevant = PRIVACY_RELEVANT_THREAT_IDS.includes(threatId);
  const privacyDecision = validatePrivacyApplicabilityDecision(threat, options);
  return {
    privacyRelevant,
    privacyEvidenceStatus: privacyRelevant
      ? gdprRefs.length
        ? 'gdpr-edpb-evidence-linked'
        : privacyDecision.valid
          ? 'privacy-non-scope-decision-approved'
          : 'requires-gdpr-edpb-evidence-or-waiver'
      : 'not-privacy-relevant',
    privacySourceRefs: gdprRefs,
    privacyApplicabilityDecision: privacyDecision.valid ? privacyDecision.decision : null,
    privacyApplicabilityDecisionFailures: privacyDecision.failures,
    safetyRelevant: SAFETY_RELEVANT_THREAT_IDS.includes(threatId),
    securityRelevant: SECURITY_RELEVANT_THREAT_IDS.includes(threatId),
    complianceRelevant: Boolean(
      (threat.mappings?.euAiAct || []).length ||
      (threat.mappings?.gdpr || []).length ||
      threat?.groupId === 'G11-legal-compliance-vendor',
    ),
  };
}

// Groups consecutive retired mitigations (in ID order) that share the same
// successor list.
function groupRetired(entries) {
  const groups = [];
  entries.forEach((entry) => {
    const last = groups.at(-1);
    if (last && last.successorIds.join(',') === entry.successorIds.join(',')) {
      last.ids.push(entry.id);
    } else {
      groups.push({ ids: [entry.id], successorIds: [...entry.successorIds] });
    }
  });
  return groups;
}

// Without retired mitigations the sentence names only the total.
function controlHypothesisText(language, total, activeCount, groups) {
  if (!groups.length) {
    return language === 'en'
      ? `The threat is controlled when all ${total} linked mitigations have current evidence and no unresolved exceptions.`
      : `Die Bedrohung ist kontrolliert, wenn alle ${total} verknüpften Maßnahmen aktuelle Nachweise haben und keine ungeklärten Ausnahmen offen sind.`;
  }
  if (language === 'en') {
    const list = groups
      .map(
        (group) =>
          `${group.ids.join(', ')} (${group.successorIds.length > 1 ? 'successors' : 'successor'} ${group.successorIds.join(', ')})`,
      )
      .join(', ');
    return `The threat is controlled when all ${activeCount} active linked mitigations have current evidence and no unresolved exceptions. Retired and covered by their successors: ${list}.`;
  }
  const list = groups
    .map((group) => `${group.ids.join(', ')} (Nachfolger ${group.successorIds.join(', ')})`)
    .join(', ');
  return `Die Bedrohung ist kontrolliert, wenn alle ${activeCount} aktiven verknüpften Maßnahmen aktuelle Nachweise haben und keine ungeklärten Ausnahmen offen sind. Stillgelegt und über ihre Nachfolger abgedeckt: ${list}.`;
}

export function buildCandidateProposals(fullCatalog = defaultCatalog, options = {}) {
  const catalog = activeThreatCatalog(fullCatalog);
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  const controls = buildMitigationControls(catalog, { language, translate });
  const controlsByThreat = new Map();
  controls.forEach((control) => {
    if (!controlsByThreat.has(control.threatId)) controlsByThreat.set(control.threatId, []);
    controlsByThreat.get(control.threatId).push(control);
  });
  const profileRows = buildProfileDecisionRows(catalog, { language, translate });
  const mappings = buildMappingRationales(catalog, { language, translate });
  const mappingByThreat = new Map();
  mappings.forEach((mapping) => {
    if (!mappingByThreat.has(mapping.threatId)) mappingByThreat.set(mapping.threatId, []);
    mappingByThreat.get(mapping.threatId).push(mapping);
  });
  const profileByThreat = new Map();
  profileRows.forEach((row) => {
    if (!profileByThreat.has(row.threatId)) profileByThreat.set(row.threatId, []);
    profileByThreat.get(row.threatId).push(row);
  });

  return (catalog.threats || []).map((threat, threatIndex) => {
    const threatId = stableThreatId(threat, threatIndex);
    const name = threatName(threat, translate);
    const desc = firstSentence(threatDescription(threat, translate), 300);
    const threatControls = controlsByThreat.get(threatId) || [];
    const threatMappings = mappingByThreat.get(threatId) || [];
    const threatProfiles = profileByThreat.get(threatId) || [];
    // Ordered by ID number, independent of the array order.
    const mitigationIds = sortMitigationIdsByNumber(
      threatControls.map((control) => control.mitigationId),
    );
    // mitigationIds, evidenceAnchor and
    // reviewQuestionControls keep retired mitigations for traceability; the
    // control hypothesis and the residual-risk criterion name active ones only.
    const statusById = new Map((threat.recommendedMitigations || []).map((m) => [m.id, m]));
    const isRetired = (id) => statusById.get(id)?.status === 'retired';
    const activeMitigationIds = mitigationIds.filter((id) => !isRetired(id));
    const retiredGroups = groupRetired(
      mitigationIds
        .filter(isRetired)
        .map((id) => ({ id, successorIds: statusById.get(id).successorIds || [] })),
    );
    const profileInclude = threatProfiles
      .filter((row) => row.decision === DECISIONS.INCLUDE)
      .map((row) => row.profileId);
    const profileOptional = threatProfiles
      .filter((row) => row.decision === DECISIONS.OPTIONAL)
      .map((row) => row.profileId);
    const proposalRowId = `${threatId}.proposal.${THREAT_AUDIT_SCHEMA_VERSION}`;
    const row = {
      proposalId: proposalRowId,
      threatId,
      threatName: name,
      proposalStatus: 'proposed',
      structuralCoverage: 'complete',
      mitigationCoverageStatus: 'complete',
      mitigationIds,
      omittedMitigationIds: [],
      omittedMitigationReason: '',
      adequacyReviewStatus: 'needs-domain-review',
      controlEffectivenessStatus: 'needs-test-evidence',
      owner: '',
      waiverId: '',
      testEvidence: '',
      threatPath:
        language === 'en'
          ? `${name} can materialize through the assessed system's ${phaseLabel(threat, translate)} lifecycle exposure: ${desc}`
          : `"${name}" kann über die Exposition des bewerteten Systems in der Phase ${phaseLabel(threat, translate)} eintreten: ${desc}`,
      systemTrigger:
        language === 'en'
          ? `Trigger review when architecture, data flow, model behavior, user access or tool integration can activate ${name}.`
          : `Review auslösen, wenn Architektur, Datenfluss, Modellverhalten, Nutzerzugriff oder Tool-Integration "${name}" aktivieren können.`,
      controlHypothesis: controlHypothesisText(
        language,
        mitigationIds.length,
        activeMitigationIds.length,
        retiredGroups,
      ),
      evidenceAnchor: threatControls
        .map((control) => `${control.mitigationId}: ${control.evidenceType}`)
        .join(LIST_SEPARATOR),
      residualRiskCriterion:
        language === 'en'
          ? `Residual risk requires owner acceptance after testing ${activeMitigationIds.join(', ')}.`
          : `Restrisiko erfordert Owner-Akzeptanz nach Prüfung von ${activeMitigationIds.join(', ')}.`,
      profileRationale: [
        profileInclude.length ? `include=${profileInclude.join(',')}` : '',
        profileOptional.length ? `optional=${profileOptional.join(',')}` : '',
      ]
        .filter(Boolean)
        .join('; '),
      mappingRationale: threatMappings
        .slice(0, 6)
        .map((mapping) => `${mapping.frameworkId}:${mapping.controlId}`)
        .join(LIST_SEPARATOR),
      reviewQuestionArchitecture:
        language === 'en'
          ? `Which component, data source, model capability, tenant boundary or tool can trigger ${name}?`
          : `Welche Komponente, Datenquelle, Modellfähigkeit, Mandantengrenze oder welches Tool kann "${name}" auslösen?`,
      reviewQuestionControls:
        language === 'en'
          ? `Which of ${mitigationIds.join(', ')} are implemented, and where are exceptions documented?`
          : `Welche der Maßnahmen ${mitigationIds.join(', ')} sind umgesetzt, und wo sind Ausnahmen dokumentiert?`,
      reviewQuestionEvidence:
        language === 'en'
          ? `Which evidence proves that the controls are effective against ${name}?`
          : `Welche Nachweise belegen, dass die Kontrollen gegen "${name}" wirksam sind?`,
      reviewer: '',
      decision: 'pending',
      decisionReason: '',
      acceptedAt: '',
    };
    return applyReview('c-proposal', proposalRowId, row, language, options.reviews);
  });
}

export function buildContentChangeContract() {
  return {
    requiredFields: [
      'changeId',
      'moduleId',
      'affectedIds',
      'oldValue',
      'newValue',
      'rationale',
      'sourceRefs',
      'reviewStages',
      'approvalStatus',
    ],
    affectedIdRule:
      'Every factual or regulatory change must list concrete threat/question/obligation/control IDs.',
    beforeAfterRule: 'Old and new classification or wording must be reviewable side by side.',
    sourceRule:
      'Every sourceRef must resolve to authority, version, publicationDate, url, modules and evidence.',
    adoptionRule:
      'No automatic adoption from upstream source changes; evidence package and release approval are required.',
  };
}

export function buildContentQualityStatements(catalog = defaultCatalog, options = {}) {
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  const threatById = new Map(
    (catalog.threats || []).map((threat, index) => [stableThreatId(threat, index), threat]),
  );
  const threatRefs = (threatId) => sourceRefsForThreat(threatById.get(threatId));
  const mappingStatements = buildMappingRationales(catalog, { language, translate }).map((row) =>
    contentStatement({
      statementId: row.mappingId,
      moduleId: row.moduleId,
      affectedIds: row.affectedIds,
      frameworkTrack: row.frameworkId,
      statementType: 'threat-framework-mapping',
      statement: row.rationale,
      newValue: row.clause,
      sourceRefs: row.sourceRefs,
      reviewStatus: row.reviewStatus,
    }),
  );
  const threatTextStatements = buildThreatTextRows(catalog, { language, translate }).map((row) =>
    contentStatement({
      statementId: `${row.threatId}.text.${row.field}`,
      affectedIds: [row.threatId],
      frameworkTrack: 'threat-catalog',
      statementType: `${row.textScope}-${row.field}`,
      statement: `${row.textScope} ${row.field} text for ${row.threatId}`,
      newValue: row.value,
      sourceRefs: threatRefs(row.threatId),
      reviewStatus: 'needs-content-review',
    }),
  );
  const controlStatements = buildMitigationControls(activeThreatCatalog(catalog), {
    language,
    translate,
  }).map((row) =>
    contentStatement({
      statementId: `${row.mitigationId}.control`,
      affectedIds: [row.threatId, row.mitigationId],
      frameworkTrack: 'threat-controls',
      statementType: 'mitigation-control-detail',
      statement: `${row.label}: ${row.controlObjective}`,
      newValue: [
        row.controlObjective,
        row.applicabilityCondition,
        row.implementationAnchor,
        row.testProcedure,
        row.evidenceExample,
        row.residualRiskCriterion,
      ].join(' '),
      sourceRefs: threatRefs(row.threatId),
      reviewStatus: row.reviewStatus,
    }),
  );
  const profileStatements = buildProfileDecisionRows(catalog, { language, translate }).map((row) =>
    contentStatement({
      statementId: `${row.threatId}.profile.${row.profileId}`,
      affectedIds: [row.threatId, row.profileId],
      frameworkTrack: 'threat-profile',
      statementType: 'profile-scope-decision',
      statement: `${row.profileId} maps ${row.threatId} as ${row.decision}`,
      newValue: `${row.decision}; ${row.decisionRule}; ${row.decisionReason}`,
      sourceRefs: threatRefs(row.threatId),
      reviewStatus: row.reviewStatus,
    }),
  );
  const proposalStatements = buildCandidateProposals(catalog, { language, translate }).map((row) =>
    contentStatement({
      statementId: row.proposalId,
      affectedIds: [row.threatId, ...row.mitigationIds],
      frameworkTrack: 'threat-review-proposal',
      statementType: 'candidate-threat-review-proposal',
      statement: row.controlHypothesis,
      newValue: [
        row.threatPath,
        row.systemTrigger,
        row.controlHypothesis,
        row.evidenceAnchor,
        row.residualRiskCriterion,
        row.profileRationale,
        row.mappingRationale,
        row.reviewQuestionArchitecture,
        row.reviewQuestionControls,
        row.reviewQuestionEvidence,
      ].join(' '),
      sourceRefs: threatRefs(row.threatId),
      reviewStatus: 'needs-domain-review',
    }),
  );
  return [
    ...mappingStatements,
    ...threatTextStatements,
    ...controlStatements,
    ...profileStatements,
    ...proposalStatements,
  ];
}

export function buildContentChangeRecords(catalog = defaultCatalog, options = {}) {
  return buildContentQualityStatements(catalog, options).map((statement) => ({
    changeId: statement.changeId,
    moduleId: statement.moduleId,
    affectedIds: statement.affectedIds,
    statementId: statement.statementId,
    statementType: statement.statementType,
    oldValue: statement.oldValue,
    newValue: statement.newValue,
    rationale: statement.statement,
    sourceRefs: statement.sourceRefs,
    sourceDetails: statement.sourceDetails,
    reviewStages: CONTENT_REVIEW_STAGES.map((stage) => ({
      stageId: stage.id,
      label: stage.label,
      status: 'required-before-release',
      requiredEvidence: stage.requiredEvidence,
    })),
    approvalStatus: 'draft-only-not-approved-for-release',
  }));
}

export function buildContentQualityGates(catalog = defaultCatalog, options = {}) {
  const statements = buildContentQualityStatements(catalog, options);
  const changeRecords = buildContentChangeRecords(catalog, options);
  const registryRefs = allFrameworkSourceRefs();
  const registryRows = sourceRegistryGateRows(registryRefs);
  const euAiActPrivacyMix = (catalog.threats || []).flatMap((threat) =>
    (threat.mappings?.euAiAct || [])
      .filter((ref) => /\b(GDPR|DSGVO|EDPB|EDSA)\b/i.test(String(ref)))
      .map((ref) => ({ threatId: stableThreatId(threat), ref })),
  );
  const missingSourceStatements = statements.filter(
    (row) =>
      !Array.isArray(row.sourceRefs) ||
      row.sourceRefs.length === 0 ||
      row.sourceDetails.length !== row.sourceRefs.length ||
      !row.authority ||
      !row.version ||
      !row.publicationDate ||
      !row.url ||
      !row.modules.length,
  );
  const staleNistPrivacy = (catalog.threats || []).flatMap((threat) =>
    Object.values(threat.mappings || {})
      .flat()
      .filter((ref) =>
        /NIST AI RMF\s+[–-]\s+Measure 2\.11 Privacy|LLM05:?2025\s+Supply Chain|LLM03:?2025\s+Data and Model Poisoning|LLM03:?2026\s+Supply Chain|LLM04:?2026\s+Data and Model Poisoning|LLM05:?2026\s+Improper Output Handling|LLM06:?2026\s+Excessive Agency|LLM07:?2026\s+System Prompt Leakage|LLM08:?2026\s+Vector and Embedding|LLM09:?2026\s+Misinformation|LLM10:?2026\s+Unbounded Consumption|AG01\s+Unsafe Agent Actions/i.test(
          String(ref),
        ),
      )
      .map((ref) => ({ threatId: stableThreatId(threat), ref })),
  );
  const privacyEvidenceFailures = (catalog.threats || []).flatMap((threat) => {
    const flags = buildThreatAuditFlags(threat, options);
    if (!flags.privacyRelevant) return [];
    const gdprRefs = Array.isArray(threat?.mappings?.gdpr) ? threat.mappings.gdpr : [];
    return gdprRefs.length || flags.privacyApplicabilityDecision ? [] : [stableThreatId(threat)];
  });
  const requiredChangeFields = buildContentChangeContract().requiredFields;
  const incompleteChangeRecords = changeRecords.filter((record) =>
    requiredChangeFields.some((field) => {
      const value = record[field];
      return Array.isArray(value) ? value.length === 0 : !normalizeText(value);
    }),
  );
  const catalogSyncFailures = [];
  if (Number(catalog?.counts?.mappings || 0) !== countCatalogMappings(catalog)) {
    catalogSyncFailures.push(
      `catalog.counts.mappings:${catalog?.counts?.mappings || 0}->${countCatalogMappings(catalog)}`,
    );
  }
  // Schema 3.1: counts.threats counts active threats only.
  const activeThreatCount = (activeThreatCatalog(catalog).threats || []).length;
  if (Number(catalog?.counts?.threats || 0) !== activeThreatCount) {
    catalogSyncFailures.push(
      `catalog.counts.threats:${catalog?.counts?.threats || 0}->${activeThreatCount}`,
    );
  }
  if (Number(manifest?.statistics?.mappingsTotal || 0) !== countCatalogMappings(catalog)) {
    catalogSyncFailures.push(
      `MANIFEST.statistics.mappingsTotal:${manifest?.statistics?.mappingsTotal || 0}->${countCatalogMappings(catalog)}`,
    );
  }
  const rendererExportFailures = [
    CONTENT_RENDERER_EXPORT_CONTRACT.requiredSelectors.length ? '' : 'requiredSelectors',
    CONTENT_RENDERER_EXPORT_CONTRACT.requiredPayloadKeys.length ? '' : 'requiredPayloadKeys',
    statements.length > countCatalogMappings(catalog) ? '' : 'statementCoverage',
    changeRecords.length === statements.length ? '' : 'changeRecordCoverage',
  ].filter(Boolean);

  const gateDefs = [
    {
      id: 'source-ref-contract',
      label:
        'Every content statement resolves sourceRef, authority, version, date, URL and module.',
      failures: missingSourceStatements.map((row) => row.statementId),
    },
    {
      id: 'framework-track-separation',
      label: 'EU AI Act, GDPR/EDPB and threat framework tracks remain separated.',
      failures: euAiActPrivacyMix.map((item) => `${item.threatId}:${item.ref}`),
    },
    {
      id: 'stale-taxonomy-guard',
      label: 'Stale taxonomy strings such as NIST Measure 2.11 Privacy are blocked.',
      failures: staleNistPrivacy.map((item) => `${item.threatId}:${item.ref}`),
    },
    {
      id: 'privacy-evidence-guard',
      label:
        'Privacy-relevant threats require GDPR/EDPB mapping evidence or an independently approved, revision-bound non-scope decision.',
      failures: privacyEvidenceFailures,
    },
    {
      id: 'source-registry-shape',
      label:
        'Pinned source registry entries expose authority, version, date, URL, modules and evidence.',
      failures: registryRows
        .filter((row) => !row.ok)
        .map((row) => `${row.sourceRef}:${row.missingFields.join(',')}`),
    },
    {
      id: 'change-record-contract',
      label:
        'Every change has affected IDs, before/after values, rationale, sourceRefs and review-stage evidence.',
      failures: incompleteChangeRecords.map((record) => record.changeId),
    },
    {
      id: 'initial-catalog-sync',
      label:
        'Initial catalogue counts, manifest counts and structured runtime counts must stay synchronized.',
      failures: catalogSyncFailures,
    },
    {
      id: 'export-renderer-retention',
      label:
        'Renderer and evidence export contract must retain gates, sources, statements and change records.',
      failures: rendererExportFailures,
    },
  ];

  return gateDefs.map((gate) => ({
    ...gate,
    status: gate.failures.length ? 'blocked' : 'pass',
    blocking: gate.failures.length > 0,
  }));
}

export function buildContentQualityModel(catalog = defaultCatalog, options = {}) {
  const statements = buildContentQualityStatements(catalog, options);
  const changeRecords = buildContentChangeRecords(catalog, options);
  const gates = buildContentQualityGates(catalog, options);
  const sourceRefs = allFrameworkSourceRefs();
  return {
    schemaVersion: CONTENT_QA_SCHEMA_VERSION,
    contentSourcesVersion: CONTENT_SOURCES_VERSION,
    moduleTracks: CONTENT_MODULE_TRACKS,
    activeModuleId: 'threat-analysis',
    reviewStages: CONTENT_REVIEW_STAGES,
    updatePolicy: CONTENT_UPDATE_POLICY,
    rendererExportContract: CONTENT_RENDERER_EXPORT_CONTRACT,
    changeContract: buildContentChangeContract(),
    sourceRegistry: listContentSources().map((source) => ({
      sourceRef: source.id,
      authority: source.authority || '',
      title: source.title || '',
      version: source.version || '',
      publicationDate: source.publicationDate || '',
      url: source.url || '',
      modules: Array.isArray(source.modules) ? [...source.modules] : [],
      evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
    })),
    sourceRefs,
    statements,
    changeRecords,
    gates,
    blocked: gates.some((gate) => gate.blocking),
    counts: {
      statements: statements.length,
      changeRecords: changeRecords.length,
      sourceRefs: sourceRefs.length,
      reviewStages: CONTENT_REVIEW_STAGES.length,
      blockedGates: gates.filter((gate) => gate.blocking).length,
    },
  };
}

export function buildThreatAuditModel(fullCatalog = defaultCatalog, options = {}) {
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  // Schema 3.1: review subjects and counts cover active threats; the mappings
  // of retired threats stay reviewable (see activeThreatCatalog).
  const catalog = activeThreatCatalog(fullCatalog);
  const threats = (catalog.threats || []).map((threat, index) => {
    const threatId = stableThreatId(threat, index);
    const row = {
      threatId,
      number: threat.number || index + 1,
      name: threatName(threat, translate),
      description: threatDescription(threat, translate),
      phaseId: threat.phaseId || '',
      phaseLabel: phaseLabel(threat, translate),
      riskType: threat.riskType || '',
      riskTypeLabel: riskTypeLabel(threat, translate, language),
      mitigationCount: (threat.recommendedMitigations || []).length,
      mappingCount: Object.values(threat.mappings || {}).reduce(
        (sum, entries) => sum + (Array.isArray(entries) ? entries.length : 0),
        0,
      ),
      ...buildThreatAuditFlags(threat, options),
      status: 'needs-review',
      owner: '',
      reviewer: '',
      lastReviewedAt: '',
    };
    return applyReview('threat', threatId, row, language, options.reviews);
  });
  return {
    schemaVersion: THREAT_AUDIT_SCHEMA_VERSION,
    language,
    counts: {
      threats: threats.length,
      mitigations: (catalog.threats || []).reduce(
        (sum, threat) => sum + (threat.recommendedMitigations || []).length,
        0,
      ),
      mappings: countCatalogMappings(fullCatalog),
      profiles: Object.keys(THREAT_PROFILES).length,
      profileDecisions: Object.keys(THREAT_PROFILES).length * (catalog.threats || []).length,
    },
    threats,
    controls: buildMitigationControls(catalog, { language, translate, reviews: options.reviews }),
    mappings: buildMappingRationales(fullCatalog, {
      language,
      translate,
      reviews: options.reviews,
    }),
    mappingReconciliation: buildMappingReconciliation(fullCatalog, options.manifest || manifest),
    profileDecisions: buildProfileDecisionRows(catalog, {
      language,
      translate,
      reviews: options.reviews,
    }),
    threatTexts: buildThreatTextRows(catalog, { language, translate }),
    cProposals: buildCandidateProposals(catalog, { language, translate, reviews: options.reviews }),
  };
}

function statusIsClosed(value) {
  return [
    'accepted',
    'approved',
    'reviewed',
    'waived',
    'not-applicable',
    'previously-released-unchanged',
  ].includes(
    String(value || '')
      .trim()
      .toLowerCase(),
  );
}

function promotionBlocker({ area, id, status, owner, reviewer, evidence = '', message }) {
  const openStatus = !statusIsClosed(status);
  const missingOwner = !normalizeText(owner);
  const missingReviewer = !normalizeText(reviewer);
  const missingEvidence = !normalizeText(evidence);
  if (!openStatus && !missingOwner && !missingReviewer && !missingEvidence) return null;
  return {
    area,
    id,
    status: status || 'missing-status',
    missing: [
      openStatus ? 'closed-review-status' : '',
      missingOwner ? 'owner' : '',
      missingReviewer ? 'reviewer' : '',
      missingEvidence ? 'evidence' : '',
    ].filter(Boolean),
    message,
  };
}

function pushStructuralFailure(failures, condition, code, message) {
  if (!condition) failures.push({ code, message });
}

export function buildThreatPromotionReadiness(catalog = defaultCatalog, options = {}) {
  const model = buildThreatAuditModel(catalog, options);
  const contentGates = buildContentQualityGates(catalog, options);
  const expectedThreats = Number(catalog?.counts?.threats || 0);
  // Retired mitigations of active threats
  // stay review subjects and controls for traceability. catalog.counts
  // .mitigations counts active mitigations only. The structural check therefore
  // reports both groups separately and requires each to match exactly.
  const mitigationStatusById = new Map(
    (activeThreatCatalog(catalog).threats || []).flatMap((threat) =>
      (threat.recommendedMitigations || []).map((mitigation) => [
        String(mitigation?.id || ''),
        mitigation?.status === 'retired' ? 'retired' : 'active',
      ]),
    ),
  );
  const retiredMitigationsOfActiveThreats = [...mitigationStatusById.values()].filter(
    (status) => status === 'retired',
  ).length;
  const expectedActiveMitigations = Number(
    catalog?.counts?.mitigationS ?? catalog?.counts?.mitigations ?? 0,
  );
  const expectedMitigations = expectedActiveMitigations + retiredMitigationsOfActiveThreats;
  const expectedMappings = Number(catalog?.counts?.mappings || 0);
  const structuralFailures = [];
  const controlsByThreat = new Map();
  model.controls.forEach((control) => {
    if (!controlsByThreat.has(control.threatId)) controlsByThreat.set(control.threatId, []);
    controlsByThreat.get(control.threatId).push(control);
  });

  const controlStatus = (control) => mitigationStatusById.get(String(control.mitigationId || ''));
  const activeControlCount = model.controls.filter(
    (control) => controlStatus(control) === 'active',
  ).length;
  const retiredControlCount = model.controls.filter(
    (control) => controlStatus(control) === 'retired',
  ).length;
  const unknownControlCount = model.controls.length - activeControlCount - retiredControlCount;

  pushStructuralFailure(
    structuralFailures,
    model.counts.threats === expectedThreats && model.threats.length === expectedThreats,
    'threat-count-sync',
    `Audit model threat count ${model.counts.threats} must match catalog count ${expectedThreats}.`,
  );
  pushStructuralFailure(
    structuralFailures,
    model.counts.mitigations === expectedMitigations &&
      model.controls.length === expectedMitigations &&
      activeControlCount === expectedActiveMitigations &&
      retiredControlCount === retiredMitigationsOfActiveThreats &&
      unknownControlCount === 0,
    'mitigation-count-sync',
    `Audit model mitigation count ${model.counts.mitigations} (${activeControlCount} active, ${retiredControlCount} retired, ${unknownControlCount} unknown) must match catalog count ${expectedActiveMitigations} active plus ${retiredMitigationsOfActiveThreats} retired mitigations of active threats (${expectedMitigations}).`,
  );
  pushStructuralFailure(
    structuralFailures,
    model.counts.mappings === expectedMappings && model.mappings.length === expectedMappings,
    'mapping-count-sync',
    `Audit model mapping count ${model.counts.mappings} must match catalog count ${expectedMappings}.`,
  );
  pushStructuralFailure(
    structuralFailures,
    model.mappingReconciliation.every((row) => row.delta === 0),
    'mapping-reconciliation',
    'Catalog, manifest and structured mapping counts must reconcile without delta.',
  );
  pushStructuralFailure(
    structuralFailures,
    model.mappings.every(
      (row) =>
        row.verificationStatus === 'primary-source-verified' &&
        row.primarySource === true &&
        row.independentlyVerified === true &&
        normalizeText(row.sourceLocator) &&
        normalizeText(row.sourceUrl) &&
        normalizeText(row.reviewArtifactId) &&
        normalizeText(row.reviewArtifactRelationKey) &&
        normalizeText(row.threatSemanticSha256) &&
        normalizeText(row.relationSetSha256) &&
        (row.humanApprovalStatus !== 'approved' ||
          (row.humanApprovalEvidenceVersion === row.evidenceVersion &&
            row.humanApprovalRelationSetSha256 === row.relationSetSha256 &&
            normalizeText(row.humanApprovedBy) &&
            normalizeText(row.humanApprovedAt) &&
            normalizeText(row.humanApprovalRecord) &&
            normalizeText(row.humanApprovalEvidenceBindingSha256))),
    ),
    'mapping-primary-source-evidence',
    'Every built-in framework relation must resolve to independently checked primary-source evidence with an exact locator.',
  );
  pushStructuralFailure(
    structuralFailures,
    model.profileDecisions.length === model.counts.profileDecisions,
    'profile-decision-coverage',
    'Profile decisions must cover every profile/threat combination, including hidden decisions.',
  );
  pushStructuralFailure(
    structuralFailures,
    model.cProposals.length === model.counts.threats &&
      model.cProposals.every((row) => row.structuralCoverage === 'complete') &&
      model.cProposals.every(
        (row) => Array.isArray(row.omittedMitigationIds) && row.omittedMitigationIds.length === 0,
      ),
    'c-proposal-coverage',
    'C proposals must be structurally complete and must not omit catalog mitigations.',
  );
  pushStructuralFailure(
    structuralFailures,
    model.cProposals.every((proposal) => {
      const controls = controlsByThreat.get(proposal.threatId) || [];
      return (
        controls.length === proposal.mitigationIds.length &&
        proposal.mitigationIds.every((id) =>
          controls.some((control) => control.mitigationId === id),
        )
      );
    }),
    'c-proposal-control-linkage',
    'C proposals must link back to every mitigation control of the threat.',
  );

  const reviewBlockers = [
    ...model.threats.map((row) =>
      promotionBlocker({
        area: 'threat',
        id: row.threatId,
        status: row.status,
        owner: row.owner,
        reviewer: row.reviewer,
        evidence: row.lastReviewedAt,
        message: 'Threat-level domain review is still open.',
      }),
    ),
    ...model.controls.map((row) =>
      promotionBlocker({
        area: 'mitigation-control',
        id: row.mitigationId,
        status: row.reviewStatus,
        owner: row.owner,
        reviewer: row.reviewer,
        evidence: row.testEvidence,
        message: 'Mitigation control needs owner, reviewer and test evidence before promotion.',
      }),
    ),
    ...model.mappings.map((row) =>
      promotionBlocker({
        area: 'mapping-human-approval',
        id: row.mappingId,
        status: row.humanApprovalStatus,
        owner: row.humanApprovalStatus === 'approved' ? row.humanApprovedBy : '',
        reviewer: row.humanApprovalStatus === 'approved' ? row.humanApprovedBy : '',
        evidence:
          row.humanApprovalStatus === 'approved'
            ? `${row.humanApprovedAt}; ${row.humanApprovalRecord}; ${row.humanApprovalEvidenceVersion}; ${row.humanApprovalRelationSetSha256}; ${row.humanApprovalEvidenceBindingSha256}`
            : '',
        message:
          'New primary-source mapping evidence requires explicit human release approval; carried-forward review overlays cannot approve it.',
      }),
    ),
    ...model.profileDecisions.map((row) =>
      promotionBlocker({
        area: 'profile-decision',
        id: `${row.profileId}:${row.threatId}`,
        status: row.reviewStatus,
        owner: row.owner,
        reviewer: row.reviewer,
        evidence: row.testEvidence,
        message: 'Profile decision needs domain review before promotion.',
      }),
    ),
    ...model.cProposals.map((row) =>
      promotionBlocker({
        area: 'c-proposal-adequacy',
        id: row.proposalId,
        status: row.adequacyReviewStatus,
        owner: row.owner,
        reviewer: row.reviewer,
        evidence: row.testEvidence,
        message: 'Candidate proposal adequacy must be accepted before promotion.',
      }),
    ),
    ...model.cProposals.map((row) =>
      promotionBlocker({
        area: 'c-proposal-effectiveness',
        id: row.proposalId,
        status: row.controlEffectivenessStatus,
        owner: row.owner,
        reviewer: row.reviewer,
        evidence: row.testEvidence,
        message: 'Candidate proposal control effectiveness needs evidence before promotion.',
      }),
    ),
  ].filter(Boolean);

  const blockerSummary = reviewBlockers.reduce(
    (summary, blocker) => ({
      ...summary,
      [blocker.area]: (summary[blocker.area] || 0) + 1,
    }),
    {},
  );
  const qualityGateFailures = contentGates
    .filter((gate) => gate.blocking)
    .map((gate) => ({ id: gate.id, failures: gate.failures }));
  const structuralOk = structuralFailures.length === 0;
  const contentGateOk = qualityGateFailures.length === 0;
  const promotionReady = structuralOk && contentGateOk && reviewBlockers.length === 0;

  return {
    schemaVersion: `${THREAT_AUDIT_SCHEMA_VERSION}.promotion-readiness`,
    releaseBoundary: promotionReady
      ? 'approved-for-product-release'
      : 'draft-only-not-approved-for-product-release',
    structuralOk,
    contentGateOk,
    promotionReady,
    status: promotionReady
      ? 'ready-for-explicit-approval'
      : 'blocked-until-review-and-explicit-approval',
    counts: {
      threats: model.counts.threats,
      mitigations: model.counts.mitigations,
      mappings: model.counts.mappings,
      profileDecisions: model.counts.profileDecisions,
      cProposals: model.cProposals.length,
      contentGates: contentGates.length,
      reviewBlockers: reviewBlockers.length,
    },
    structuralFailures,
    qualityGateFailures,
    blockerSummary,
    reviewBlockers,
  };
}
