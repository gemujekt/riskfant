/**
 * @file core/content-assurance/index.js
 * @module src/core/content-assurance
 *
 * Product-neutral content assurance facade for content packs, gates and
 * evidence packages across Threat Analysis, EU AI Act and DSGVO/EDPB.
 */

import {
  CONTENT_ASSURANCE_CHANGE_CONTRACT,
  CONTENT_ASSURANCE_MODULE_TRACKS,
  CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT,
  CONTENT_ASSURANCE_REVIEW_STAGES,
  CONTENT_ASSURANCE_SCHEMA_VERSION,
  CONTENT_ASSURANCE_UPDATE_POLICY,
} from './constants.js';
import {
  createGate,
  missingRequiredChangeFields,
  sourceRegistrySnapshot,
  uniqueValues,
} from './contract.js';
import { buildThreatAnalysisContentPack } from './threat-analysis-pack.js';
import { buildEuAiActContentPack } from './eu-ai-act-pack.js';
import { buildGdprEdpbContentPack } from './dsgvo-edpb-pack.js';
import {
  applyApprovalToPack,
  approvalManifestSnapshot,
  isOpenReviewStatus,
  manifestBindingStateFailures,
  manifestShapeFailures,
} from './approval.js';
import { CONTENT_SOURCES_VERSION } from '../../data/content-sources.js';
import { I18N } from '../../i18n/index.js';

// Namespaces of i18n message keys that must never surface verbatim in a rendered
// statement text. If a key from one of these namespaces (ending in a known text
// field such as `.desc`/`.title`/`.name`) leaks into a rendered statement, the
// i18n lookup failed and the exported evidence would ship a raw message key
// instead of the resolved content. Used by the export-renderer-retention gate.
const UNRESOLVED_KEY_NAMESPACES = [
  'threat',
  'aiact',
  'euAiAct',
  'eu_ai_act',
  'dsgvo',
  'gdpr',
  'edpb',
  'mitigation',
  'profile',
  'phase',
  'control',
];
const UNRESOLVED_KEY_FIELDS = [
  'desc',
  'title',
  'name',
  'summary',
  'description',
  'impact',
  'example',
  'label',
];
const UNRESOLVED_KEY_PATTERN = new RegExp(
  `\\b(?:${UNRESOLVED_KEY_NAMESPACES.join('|')})\\.[A-Za-z0-9_.-]*\\.(?:${UNRESOLVED_KEY_FIELDS.join('|')})\\b`,
);

/**
 * Resolve an i18n message key against the bundled dictionaries with the product's
 * fallback chain (requested language → English → key). This is the same content
 * source the runtime XLSX/PDF renderer resolves through; wiring it into the
 * evidence builders ensures the JSON renderer emits resolved statement text
 * instead of raw keys such as `threat.T-030.desc`.
 *
 * @param {string} language - 'de' or 'en'
 * @returns {(key: string) => string}
 */
function contentAssuranceTranslate(language) {
  const primary = (language === 'en' ? I18N.en : I18N.de) || {};
  const fallback = I18N.en || {};
  return (key) => {
    if (!key) return '';
    const value = primary[key];
    if (value !== undefined && value !== '') return value;
    const fallbackValue = fallback[key];
    return fallbackValue !== undefined && fallbackValue !== '' ? fallbackValue : key;
  };
}

/**
 * Scan a rendered statement for unresolved i18n message keys across its
 * text-bearing fields. Returns the statement id on the first hit, otherwise ''.
 */
function unresolvedKeyFailure(statement) {
  for (const field of ['text', 'value', 'title']) {
    const value = statement?.[field];
    if (typeof value === 'string' && UNRESOLVED_KEY_PATTERN.test(value)) {
      return `${statement.id || statement.statementId || '[missing-id]'}:${field}`;
    }
  }
  return '';
}

export * from './constants.js';
export * from './contract.js';
export * from './approval.js';
export { buildThreatAnalysisContentPack } from './threat-analysis-pack.js';
export { buildEuAiActContentPack } from './eu-ai-act-pack.js';
export { buildGdprEdpbContentPack } from './dsgvo-edpb-pack.js';

/**
 * Assessment-module ownership of the content-pack tracks. A reduced content
 * scope passes `options.modules` (module flags); the assurance model then
 * contains ONLY the packs of enabled modules, each with its unchanged
 * original fingerprint. Disabled
 * packs are absent - never present as empty-with-hash, which would mint a new
 * content identity that looks reviewed in audits. Without `options.modules`
 * every pack is included (complete application, all existing gates unchanged).
 */
const PACK_TRACK_MODULE_OWNERSHIP = Object.freeze({
  'threat-analysis': 'threatAnalysis',
  'eu-ai-act': 'euAiAct',
  'gdpr-edpb': 'dsgvo',
});

const SOURCE_TAG_MODULE_OWNERSHIP = Object.freeze({
  threats: 'threatAnalysis',
  'eu-ai-act': 'euAiAct',
  dsgvo: 'dsgvo',
});

function trackEnabled(trackId, modules) {
  if (!modules) return true;
  const moduleKey = PACK_TRACK_MODULE_OWNERSHIP[trackId];
  return !moduleKey || modules[moduleKey] !== false;
}

function filterSourceRegistryForModules(registry, modules) {
  if (!modules) return registry;
  return registry.filter((source) => {
    const tags = Array.isArray(source.modules) ? source.modules : [];
    if (!tags.length) return true;
    return tags.some((tag) => {
      const moduleKey = SOURCE_TAG_MODULE_OWNERSHIP[tag];
      return !moduleKey || modules[moduleKey] !== false;
    });
  });
}

function buildGlobalGates(packs, options = {}) {
  const statements = packs.flatMap((pack) => pack.statements || pack.items || []);
  const changeRecords = packs.flatMap((pack) => pack.changeRecords || []);
  const allPackGates = packs.flatMap((pack) => pack.gates || []);
  const sourceRegistry = sourceRegistrySnapshot();
  const requiredSourceFields = ['authority', 'title', 'version', 'publicationDate', 'url'];
  const sourceRefs = uniqueValues(packs.flatMap((pack) => pack.sourceRefs || []));
  const registryRows = sourceRefs.map((sourceRef) => {
    const source = sourceRegistry.find((item) => item.sourceRef === sourceRef);
    const missingFields = source
      ? requiredSourceFields.filter((field) => !source[field])
      : requiredSourceFields;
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
    };
  });
  const missingStatementSources = statements
    .filter(
      (statement) =>
        !Array.isArray(statement.sourceRefs) ||
        statement.sourceRefs.length === 0 ||
        !Array.isArray(statement.sourceDetails) ||
        statement.sourceDetails.length !== statement.sourceRefs.length ||
        !statement.authority ||
        !statement.version ||
        !statement.publicationDate ||
        !statement.url ||
        !Array.isArray(statement.modules) ||
        statement.modules.length === 0,
    )
    .map((statement) => statement.id || statement.statementId || '[missing-id]');
  const trackMixFailures = statements.flatMap((statement) => {
    const modules = Array.isArray(statement.modules) ? statement.modules : [];
    if (statement.moduleId === 'eu-ai-act' && !modules.includes('eu-ai-act'))
      return [`${statement.id}:source-not-eu-ai-act`];
    if (statement.moduleId === 'gdpr-edpb' && !modules.includes('dsgvo'))
      return [`${statement.id}:source-not-dsgvo`];
    return [];
  });
  const incompleteChangeRecords = changeRecords.flatMap((record) => {
    const missing = missingRequiredChangeFields(record);
    return missing.length ? [`${record.changeId}:${missing.join(',')}`] : [];
  });
  const staleTaxonomy = statements.flatMap((statement) => {
    const value = `${statement.text || ''} ${statement.value || ''}`;
    return /NIST AI RMF\s+[–-]\s+Measure 2\.11 Privacy|LLM05:?2025\s+Supply Chain|LLM03:?2025\s+Data and Model Poisoning|LLM03:?2026\s+Supply Chain|LLM04:?2026\s+Data and Model Poisoning|LLM05:?2026\s+Improper Output Handling|LLM06:?2026\s+Excessive Agency|LLM07:?2026\s+System Prompt Leakage|LLM08:?2026\s+Vector and Embedding|LLM09:?2026\s+Misinformation|LLM10:?2026\s+Unbounded Consumption|AG01\s+Unsafe Agent Actions/i.test(
      value,
    )
      ? [statement.id]
      : [];
  });
  const packCoverageFailures = CONTENT_ASSURANCE_MODULE_TRACKS.filter((track) =>
    trackEnabled(track.id, options.modules),
  )
    .filter(
      (track) => !packs.some((pack) => pack.packId === track.id && (pack.items || []).length > 0),
    )
    .map((track) => track.id);
  const forbiddenPackFailures = packs
    .filter((pack) => !trackEnabled(pack.packId, options.modules))
    .map((pack) => `${pack.packId}:pack-present-for-disabled-module`);
  packCoverageFailures.push(...forbiddenPackFailures);
  const approvalManifestFailures = [
    ...manifestShapeFailures(options.approvalManifest),
    ...packs.flatMap(
      (pack) => pack.releaseApproval?.failures || [`${pack.packId}:releaseApproval:missing`],
    ),
    ...manifestBindingStateFailures(packs, options.approvalManifest),
  ];
  const openReviewFailures = statements
    .filter((statement) =>
      isOpenReviewStatus(statement.effectiveReviewStatus || statement.reviewStatus),
    )
    .map(
      (statement) =>
        `${statement.id || statement.statementId || '[missing-id]'}:${statement.reviewStatus || 'missing-review-status'}`,
    );
  const unresolvedKeyFailures = statements.map(unresolvedKeyFailure).filter(Boolean);
  const rendererFailures = [
    CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT.requiredSelectors.length ? '' : 'requiredSelectors',
    CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT.requiredPayloadKeys.length
      ? ''
      : 'requiredPayloadKeys',
    CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT.requiredExportArtifacts.length
      ? ''
      : 'requiredExportArtifacts',
    statements.length > 0 ? '' : 'statementCoverage',
    changeRecords.length === statements.length
      ? ''
      : `changeRecordCoverage:${changeRecords.length}/${statements.length}`,
    // Text-resolution guard: a rendered statement must never carry a raw i18n
    // message key (e.g. `threat.T-030.desc`). A hit means the JSON/XLSX/PDF
    // export would ship an unresolved placeholder instead of resolved content.
    ...unresolvedKeyFailures.map((id) => `unresolvedMessageKey:${id}`),
  ].filter(Boolean);

  return [
    createGate(
      'source-ref-contract',
      'Every content statement resolves sourceRef, authority, version, date, URL and module.',
      missingStatementSources,
    ),
    createGate(
      'framework-track-separation',
      'EU AI Act, GDPR/EDPB and threat framework tracks remain separated.',
      trackMixFailures,
    ),
    createGate(
      'stale-taxonomy-guard',
      'Stale taxonomy strings such as NIST Measure 2.11 Privacy are blocked.',
      staleTaxonomy,
    ),
    createGate(
      'source-registry-shape',
      'Pinned source registry entries expose authority, version, date, URL, modules and evidence.',
      registryRows
        .filter((row) => !row.ok)
        .map((row) => `${row.sourceRef}:${row.missingFields.join(',')}`),
    ),
    createGate(
      'change-record-contract',
      'Every change has affected IDs, before/after values, rationale, sourceRefs and review-stage evidence.',
      incompleteChangeRecords,
    ),
    createGate(
      'module-pack-coverage',
      'Threat Analysis, EU AI Act and DSGVO/EDPB each expose a dedicated content pack.',
      packCoverageFailures,
    ),
    createGate(
      'approval-manifest-contract',
      'External approval manifest covers every content pack with all required reviewer roles and current coverage fingerprints.',
      approvalManifestFailures,
      { releaseOnly: true },
    ),
    createGate(
      'open-review-status-release-guard',
      'No factual statement remains releaseable with an open review status unless covered by the external approval manifest.',
      openReviewFailures,
      { releaseOnly: true },
    ),
    createGate(
      'export-renderer-retention',
      'Renderer, JSON, XLSX, PDF and release-kit evidence exports retain gates, sources, statements and change records.',
      rendererFailures,
    ),
    createGate(
      'pack-local-gates',
      'All module-specific content pack gates pass.',
      allPackGates.filter((gate) => gate.blocking).map((gate) => gate.id),
    ),
  ];
}

export function buildContentAssuranceModel(options = {}) {
  // Resolve i18n message keys via the bundled dictionaries before any statement
  // text is serialized. Without this, the threat-analysis pack renders raw keys
  // (e.g. `threat.T-030.desc`) into statement prose because the underlying audit
  // model defaults to an identity translate. A caller-supplied translate wins.
  const language = options.language === 'en' ? 'en' : 'de';
  const translate =
    typeof options.translate === 'function'
      ? options.translate
      : contentAssuranceTranslate(language);
  const resolvedOptions = { ...options, language, translate };
  const packs = [
    ...(trackEnabled('threat-analysis', options.modules)
      ? [buildThreatAnalysisContentPack(undefined, resolvedOptions)]
      : []),
    ...(trackEnabled('eu-ai-act', options.modules)
      ? [buildEuAiActContentPack(resolvedOptions)]
      : []),
    ...(trackEnabled('gdpr-edpb', options.modules)
      ? [buildGdprEdpbContentPack(resolvedOptions)]
      : []),
  ].map((pack) => applyApprovalToPack(pack, options.approvalManifest));
  const statements = packs.flatMap((pack) => pack.statements || pack.items || []);
  const changeRecords = packs.flatMap((pack) => pack.changeRecords || []);
  const sourceRefs = uniqueValues(packs.flatMap((pack) => pack.sourceRefs || []));
  const gates = buildGlobalGates(packs, options);
  // The default mode is release-sensitive. Only an explicitly non-release mode
  // may treat release-only approval findings as non-blocking structural
  // evidence.
  const mode = options.mode || 'release';
  const releaseBlocked = gates.some((gate) => gate.blocking);
  const blocked = gates.some(
    (gate) => gate.blocking && (mode === 'release' || gate.releaseOnly !== true),
  );
  const moduleTracks = CONTENT_ASSURANCE_MODULE_TRACKS.filter((track) =>
    trackEnabled(track.id, options.modules),
  ).map((track) => ({
    ...track,
    itemCount: packs.find((pack) => pack.packId === track.id)?.counts?.items || 0,
    gateStatus: packs.find((pack) => pack.packId === track.id)?.blocked ? 'blocked' : 'pass',
  }));

  return {
    schemaVersion: CONTENT_ASSURANCE_SCHEMA_VERSION,
    contentSourcesVersion: CONTENT_SOURCES_VERSION,
    activeModuleId: 'content-assurance',
    moduleTracks,
    packs,
    reviewStages: CONTENT_ASSURANCE_REVIEW_STAGES,
    updatePolicy: CONTENT_ASSURANCE_UPDATE_POLICY,
    approvalManifest: approvalManifestSnapshot(options.approvalManifest),
    rendererExportContract: CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT,
    changeContract: CONTENT_ASSURANCE_CHANGE_CONTRACT,
    sourceRegistry: filterSourceRegistryForModules(sourceRegistrySnapshot(), options.modules),
    sourceRefs,
    statements,
    changeRecords,
    gates,
    blocked,
    releaseBlocked,
    counts: {
      packs: packs.length,
      statements: statements.length,
      changeRecords: changeRecords.length,
      sourceRefs: sourceRefs.length,
      reviewStages: CONTENT_ASSURANCE_REVIEW_STAGES.length,
      blockedGates: gates.filter(
        (gate) => gate.blocking && (mode === 'release' || gate.releaseOnly !== true),
      ).length,
      releaseBlockedGates: gates.filter((gate) => gate.blocking).length,
    },
  };
}

export function buildContentAssuranceEvidencePackage(options = {}) {
  const mode = options.mode || 'ci';
  const model = buildContentAssuranceModel({ ...options, mode });
  return {
    packageType: 'rkf-content-assurance-evidence',
    generatedAt: options.generatedAt || new Date().toISOString(),
    target: options.target || 'local',
    mode,
    // Mirror of the `modules` block for a reduced content scope: the
    // expected pack set is derivable from this field, fail-closed in both
    // directions (missing enabled pack / present disabled pack). null = full
    // application, every pack required.
    modules: options.modules ? { ...options.modules } : null,
    schemaVersion: model.schemaVersion,
    contentSourcesVersion: model.contentSourcesVersion,
    blocked: model.blocked,
    releaseBlocked: model.releaseBlocked,
    counts: model.counts,
    gates: model.gates,
    moduleTracks: model.moduleTracks,
    reviewStages: model.reviewStages,
    updatePolicy: model.updatePolicy,
    approvalManifest: model.approvalManifest,
    changeContract: model.changeContract,
    rendererExportContract: model.rendererExportContract,
    sourceRegistry: model.sourceRegistry,
    sourceRefs: model.sourceRefs,
    packs: model.packs.map((pack) => ({
      packId: pack.packId,
      schemaVersion: pack.schemaVersion,
      packVersion: pack.packVersion,
      updatedAt: pack.updatedAt,
      review: pack.review,
      releaseApproval: pack.releaseApproval,
      counts: pack.counts,
      sourceRefs: pack.sourceRefs,
      gates: pack.gates,
    })),
    statements: model.statements,
    changeRecords: model.changeRecords,
  };
}
