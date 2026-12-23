/**
 * @file core/content-assurance/constants.js
 * @module src/core/content-assurance/constants
 *
 * Product-neutral content assurance constants. UI labs, runtime exports and
 * release scripts consume these contracts instead of owning review policy.
 */

export const CONTENT_ASSURANCE_SCHEMA_VERSION = '2026.05-content-assurance.1';

export const CONTENT_PACK_SCHEMA_VERSION = '2026.05-content-pack.1';

export const CONTENT_ASSURANCE_REVIEW_STAGES = Object.freeze([
  Object.freeze({
    id: 'domain-author',
    label: 'Fachautor',
    responsibility:
      'Creates or changes factual and regulatory content with affected IDs, before/after classification and rationale.',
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
      'Approves promotion from internal review into a customer releasable content snapshot.',
    requiredEvidence: Object.freeze(['gateReport', 'testReport', 'approvalRecord']),
  }),
]);

export const CONTENT_ASSURANCE_UPDATE_POLICY = Object.freeze({
  cadence: 'monthly-and-source-change-driven',
  automaticAdoption: false,
  adoptionMode: 'evidence-package-required',
  sourceDiffMode: 'pinned-source-review',
  releaseRule: 'no-promotion-with-open-blocker',
});

/**
 * Semantic approval-policy contract that is included in each releasable pack
 * fingerprint. Gate output alone is not sufficient evidence: a policy could be
 * changed while the current catalogue happens to produce the same pass/fail
 * result. Keeping the normative rule here makes such a policy change explicit
 * and therefore fingerprint/reapproval relevant.
 */
export const CONTENT_ASSURANCE_APPROVAL_POLICY = Object.freeze({
  schemaVersion: '2026.07-content-approval-policy.1',
  gateBinding: Object.freeze({
    identityFields: Object.freeze([
      'id',
      'label',
      'sourceGateId',
      'status',
      'blocking',
      'failures',
    ]),
    ordering: 'gate-id-and-failure-value-sorted',
    releaseRule: 'every-blocking-gate-must-pass-outside-explicit-test-only-fixtures',
  }),
  privacyApplicability: Object.freeze({
    gateId: 'threat-analysis.privacy-evidence-guard',
    relevantWhen: 'threat-id-is-listed-as-privacy-relevant',
    acceptedEvidence: Object.freeze([
      'at-least-one-gdpr-edpb-reference-in-current-catalog',
      'independently-approved-revision-bound-non-scope-decision',
    ]),
    unresolvedTreatment: 'blocking',
    implicitExceptions: false,
  }),
});

export const CONTENT_ASSURANCE_MODULE_TRACKS = Object.freeze([
  Object.freeze({
    id: 'threat-analysis',
    label: 'Bedrohungsanalyse',
    sourceModule: 'threats',
    frameworkTrack: 'threat-mappings',
    status: 'active-content-pack',
  }),
  Object.freeze({
    id: 'eu-ai-act',
    label: 'EU AI Act',
    sourceModule: 'eu-ai-act',
    frameworkTrack: 'eu-ai-act',
    status: 'active-content-pack',
  }),
  Object.freeze({
    id: 'gdpr-edpb',
    label: 'DSGVO / EDPB',
    sourceModule: 'dsgvo',
    frameworkTrack: 'gdpr-edpb',
    status: 'active-content-pack',
  }),
]);

export const CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT = Object.freeze({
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
    'packs',
    'gates',
    'reviewStages',
    'updatePolicy',
    'approvalManifest',
    'changeContract',
    'sourceRegistry',
    'sourceRefs',
    'statements',
    'changeRecords',
  ]),
  requiredExportArtifacts: Object.freeze([
    'CONTENT-ASSURANCE-EVIDENCE.json',
    'CONTENT-ASSURANCE-EVIDENCE.xlsx',
    'CONTENT-ASSURANCE-EVIDENCE.pdf',
    'CONTENT-ASSURANCE-SUMMARY.md',
  ]),
});

export const CONTENT_ASSURANCE_CHANGE_CONTRACT = Object.freeze({
  requiredFields: Object.freeze([
    'changeId',
    'moduleId',
    'affectedIds',
    'oldValue',
    'newValue',
    'rationale',
    'sourceRefs',
    'reviewStages',
    'approvalStatus',
  ]),
  affectedIdRule:
    'Every factual or regulatory change must list concrete threat/question/obligation/control IDs.',
  beforeAfterRule: 'Old and new classification or wording must be reviewable side by side.',
  sourceRule:
    'Every sourceRef must resolve to authority, version, publicationDate, url, modules and evidence.',
  adoptionRule:
    'No automatic adoption from upstream source changes; evidence package and release approval are required.',
});
