/**
 * @file core/content-assurance/contract.js
 * @module src/core/content-assurance/contract
 *
 * Shared helpers for building product-neutral content packs. These functions
 * intentionally avoid DOM, brand and release concerns.
 */

import {
  CONTENT_ASSURANCE_CHANGE_CONTRACT,
  CONTENT_ASSURANCE_REVIEW_STAGES,
  CONTENT_PACK_SCHEMA_VERSION,
} from './constants.js';
import {
  CONTENT_SOURCES_VERSION,
  getContentSource,
  listContentSources,
} from '../../data/content-sources.js';

const INITIAL_BASELINE = '[initial-content-assurance-baseline]';

export function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtml(value) {
  return normalizeText(String(value ?? '').replace(/<[^>]+>/g, ' '));
}

export function asList(value) {
  if (Array.isArray(value)) return value.filter((item) => item != null && item !== '');
  if (value == null || value === '') return [];
  return [value];
}

export function uniqueValues(values) {
  return [...new Set(asList(values).map(normalizeText).filter(Boolean))];
}

export function sourceRegistrySnapshot() {
  return listContentSources().map((source) => ({
    sourceRef: source.id,
    authority: source.authority || '',
    title: source.title || '',
    version: source.version || '',
    publicationDate: source.publicationDate || '',
    ...(source.adoptionDate ? { adoptionDate: source.adoptionDate } : {}),
    ...(source.decisionDate ? { decisionDate: source.decisionDate } : {}),
    ...(source.correctedAt ? { correctedAt: source.correctedAt } : {}),
    url: source.url || '',
    ...(source.artifactUrl ? { artifactUrl: source.artifactUrl } : {}),
    ...(source.sha256 ? { sha256: source.sha256 } : {}),
    ...(Array.isArray(source.artifacts) && source.artifacts.length
      ? { artifacts: source.artifacts.map((artifact) => ({ ...artifact })) }
      : {}),
    modules: Array.isArray(source.modules) ? [...source.modules] : [],
    evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
    sourceStatus: source.sourceStatus || 'official',
    releaseUse: source.releaseUse || 'release-source',
    sourceClass: source.sourceClass || '',
    bindingLevel: source.bindingLevel || '',
    procedure: source.procedure || '',
    ojPublicationDate: source.ojPublicationDate ?? null,
    ojPublicationVerified: source.ojPublicationVerified === true,
    entryIntoForce: source.entryIntoForce ?? null,
    applicableFrom: source.applicableFrom ?? null,
    verifiedAt: source.verifiedAt || '',
    initialSignatoryListDeadline: source.initialSignatoryListDeadline ?? null,
    signingRemainsOpenAfterDeadline: source.signingRemainsOpenAfterDeadline === true,
    consultationEndDate: source.consultationEndDate ?? null,
    reviewBy: source.reviewBy ?? null,
    ...(source.retiredAt ? { retiredAt: source.retiredAt } : {}),
    ...(source.supersededBy ? { supersededBy: source.supersededBy } : {}),
    ...(Array.isArray(source.supersededVersions) && source.supersededVersions.length
      ? { supersededVersions: source.supersededVersions.map((entry) => ({ ...entry })) }
      : {}),
    maxAgeDays: source.maxAgeDays ?? null,
    codeSections: Array.isArray(source.codeSections) ? [...source.codeSections] : [],
  }));
}

export function resolvedSourceDetails(sourceRefs) {
  return uniqueValues(sourceRefs)
    .map((sourceRef) => {
      const source = getContentSource(sourceRef);
      if (!source) return null;
      return {
        sourceRef,
        authority: source.authority || '',
        title: source.title || '',
        version: source.version || '',
        publicationDate: source.publicationDate || '',
        ...(source.adoptionDate ? { adoptionDate: source.adoptionDate } : {}),
        ...(source.decisionDate ? { decisionDate: source.decisionDate } : {}),
        ...(source.correctedAt ? { correctedAt: source.correctedAt } : {}),
        url: source.url || '',
        ...(source.artifactUrl ? { artifactUrl: source.artifactUrl } : {}),
        ...(source.sha256 ? { sha256: source.sha256 } : {}),
        ...(Array.isArray(source.artifacts) && source.artifacts.length
          ? { artifacts: source.artifacts.map((artifact) => ({ ...artifact })) }
          : {}),
        modules: Array.isArray(source.modules) ? [...source.modules] : [],
        evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
        sourceStatus: source.sourceStatus || 'official',
        releaseUse: source.releaseUse || 'release-source',
        ...(Array.isArray(source.supersededVersions) && source.supersededVersions.length
          ? { supersededVersions: source.supersededVersions.map((entry) => ({ ...entry })) }
          : {}),
      };
    })
    .filter(Boolean);
}

export function sourceEvidence(sourceRefs) {
  const refs = uniqueValues(sourceRefs);
  const sourceDetails = resolvedSourceDetails(refs);
  return {
    sourceRefs: refs,
    sourceDetails,
    authority: uniqueValues(sourceDetails.map((source) => source.authority)).join(', '),
    version: uniqueValues(sourceDetails.map((source) => source.version)).join(', '),
    publicationDate: uniqueValues(sourceDetails.map((source) => source.publicationDate)).join(', '),
    url: uniqueValues(sourceDetails.map((source) => source.url)).join(', '),
    modules: uniqueValues(sourceDetails.flatMap((source) => source.modules || [])),
  };
}

export function createGate(id, label, failures = [], extra = {}) {
  const normalizedFailures = uniqueValues(failures);
  return {
    id,
    label,
    failures: normalizedFailures,
    status: normalizedFailures.length ? 'blocked' : 'pass',
    blocking: normalizedFailures.length > 0,
    ...extra,
  };
}

export function createContentItem(input = {}) {
  const sourceRefs = uniqueValues(input.sourceRefs);
  const legalRefs = uniqueValues(input.legalRefs);
  const evidence =
    input.evidence && typeof input.evidence === 'object' && !Array.isArray(input.evidence)
      ? {
          key: normalizeText(input.evidence.key),
          label: normalizeText(input.evidence.label),
          placeholder: normalizeText(input.evidence.placeholder),
        }
      : null;
  return {
    id: normalizeText(input.id),
    type: normalizeText(input.type || 'statement'),
    moduleId: normalizeText(input.moduleId),
    frameworkTrack: normalizeText(input.frameworkTrack || input.moduleId),
    bindingLevel: normalizeText(input.bindingLevel),
    titleKey: normalizeText(input.titleKey),
    title: normalizeText(input.title),
    textKey: normalizeText(input.textKey),
    text: normalizeText(input.text),
    value: normalizeText(input.value),
    legalRefs,
    affectedIds: uniqueValues(input.affectedIds || input.id),
    runtimeRef: normalizeText(input.runtimeRef),
    reviewStatus: normalizeText(input.reviewStatus || 'needs-domain-review'),
    evidence,
    changeId: normalizeText(
      input.changeId || `${normalizeText(input.id)}.change.${CONTENT_SOURCES_VERSION}`,
    ),
    ...sourceEvidence(sourceRefs),
  };
}

export function createChangeRecord(item, input = {}) {
  return {
    changeId: input.changeId || item.changeId,
    moduleId: input.moduleId || item.moduleId,
    affectedIds: uniqueValues(input.affectedIds || item.affectedIds || item.id),
    statementId: input.statementId || item.id,
    statementType: input.statementType || item.type,
    oldValue: normalizeText(input.oldValue || INITIAL_BASELINE),
    newValue: normalizeText(input.newValue || item.value || item.text || item.title),
    rationale: normalizeText(input.rationale || item.text || item.title || item.id),
    sourceRefs: uniqueValues(input.sourceRefs || item.sourceRefs),
    sourceDetails: input.sourceDetails || item.sourceDetails || [],
    reviewStages: (input.reviewStages || CONTENT_ASSURANCE_REVIEW_STAGES).map((stage) => ({
      stageId: stage.stageId || stage.id,
      label: stage.label,
      status: stage.status || 'required-before-release',
      requiredEvidence: Array.isArray(stage.requiredEvidence) ? [...stage.requiredEvidence] : [],
      reviewer: stage.reviewer || '',
      reviewedAt: stage.reviewedAt || '',
      decision: stage.decision || '',
      evidenceUri: stage.evidenceUri || '',
    })),
    approvalStatus: input.approvalStatus || 'requires-release-approval',
  };
}

export function createContentPack({
  packId,
  moduleId,
  label,
  packVersion,
  updatedAt,
  sourceRegistryVersion,
  defaultLocale = 'de',
  supportedLocales = ['de', 'en'],
  items = [],
  relations = [],
  gates = [],
  counts = {},
  rendererExportContract = {},
  review = {},
  changeRecords,
  sourceRefs = [],
  regulatoryContentIdentity = null,
} = {}) {
  const normalizedItems = items.map(createContentItem);
  const normalizedSourceRefs = uniqueValues([
    ...sourceRefs,
    ...normalizedItems.flatMap((item) => item.sourceRefs),
  ]);
  const normalizedChangeRecords = Array.isArray(changeRecords)
    ? changeRecords
    : normalizedItems.map((item) => createChangeRecord(item));
  const missingItemFields = normalizedItems
    .filter(
      (item) =>
        !item.id ||
        !item.moduleId ||
        (!item.title && !item.titleKey && !item.text && !item.textKey && !item.value) ||
        !item.sourceRefs.length ||
        item.sourceDetails.length !== item.sourceRefs.length,
    )
    .map((item) => item.id || '[missing-id]');
  const normalizedGates = [
    createGate(
      `${packId}.item-source-contract`,
      `${label || packId}: every item resolves sourceRefs and reviewable text.`,
      missingItemFields,
    ),
    ...gates,
  ];

  return {
    packId,
    moduleId: moduleId || packId,
    label: label || packId,
    schemaVersion: CONTENT_PACK_SCHEMA_VERSION,
    packVersion: packVersion || CONTENT_SOURCES_VERSION,
    updatedAt: updatedAt || CONTENT_SOURCES_VERSION,
    defaultLocale,
    supportedLocales,
    sourceRegistryVersion: sourceRegistryVersion || CONTENT_SOURCES_VERSION,
    sourceRefs: normalizedSourceRefs,
    sourceRegistry: sourceRegistrySnapshot().filter((source) =>
      normalizedSourceRefs.includes(source.sourceRef),
    ),
    counts: {
      ...counts,
      items: normalizedItems.length,
      relations: relations.length,
      sourceRefs: normalizedSourceRefs.length,
      changeRecords: normalizedChangeRecords.length,
    },
    items: normalizedItems,
    statements: normalizedItems,
    changeRecords: normalizedChangeRecords,
    relations,
    review: {
      status: review.status || 'needs-review',
      stages: review.stages || CONTENT_ASSURANCE_REVIEW_STAGES.map((stage) => stage.id),
      lastReviewedAt: review.lastReviewedAt || '',
      approvalRef: review.approvalRef || '',
    },
    gates: normalizedGates,
    blocked: normalizedGates.some((gate) => gate.blocking),
    rendererExportContract,
    regulatoryContentIdentity,
    changeContract: CONTENT_ASSURANCE_CHANGE_CONTRACT,
  };
}

export function missingRequiredChangeFields(
  record,
  requiredFields = CONTENT_ASSURANCE_CHANGE_CONTRACT.requiredFields,
) {
  return requiredFields.filter((field) => {
    const value = record[field];
    return Array.isArray(value) ? value.length === 0 : !normalizeText(value);
  });
}
