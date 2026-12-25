/**
 * @file Threat mapping reference evidence
 * @module src/data/threats/reference-evidence
 *
 * Resolves the built-in catalogue's human-readable mapping strings to an
 * independently checked primary-source record. The data intentionally keeps
 * document identity, official reference identity and the threat relation as
 * three separate concepts:
 *
 *   document -> official reference -> threat relation
 *
 * A citation is never treated as verified merely because it can be parsed.
 * Only an exact relation in reference-evidence.json may receive the verified
 * status. This prevents a plausible-looking framework id or label from being
 * presented as authoritative without a concrete source location.
 */

import evidenceDocument from './reference-evidence.json' with { type: 'json' };
import de from '../../i18n/de.js';
import en from '../../i18n/en.js';
import { getReferencePublicationIdentity } from './reference-publication-identity.js';
import { threatSemanticsMatch } from './threat-semantic-binding.js';
import { listEntries } from '../../utils/text-patterns.js';

export const REFERENCE_EVIDENCE_SCHEMA_VERSION = '1.0.0';
export const EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE = 'external-unreviewed';

export const REFERENCE_RELATION_TYPES = Object.freeze({
  direct: Object.freeze({
    id: 'direct',
    labelKey: 'threat.references.relation.direct',
    fallback: Object.freeze({ de: 'direkt relevant', en: 'directly relevant' }),
  }),
  supporting: Object.freeze({
    id: 'supporting',
    labelKey: 'threat.references.relation.supporting',
    fallback: Object.freeze({ de: 'unterstützend', en: 'supporting' }),
  }),
  informative: Object.freeze({
    id: 'informative',
    labelKey: 'threat.references.relation.informative',
    fallback: Object.freeze({ de: 'informativ', en: 'informative' }),
  }),
});

const documentsById = new Map(
  Object.entries(evidenceDocument.documents || {}).map(([id, document]) => [
    id,
    { id, ...document },
  ]),
);
const referencesById = new Map(
  Object.entries(evidenceDocument.references || {}).map(([id, reference]) => [
    id,
    { id, ...reference },
  ]),
);
const relationByMappingKey = new Map();
const duplicateRelationKeys = new Set();

// The aliases double as flat top-level fields (`threat.owasp`). The
// structured-only frameworks are intentionally not listed: they live only in
// the structured `mappings` object, whose keys pass through unchanged.
const REFERENCE_MAPPING_KEY_ALIASES = Object.freeze({
  owasp: 'owasp',
  nist: 'nist',
  mitre: 'mitre',
  eu_ai_act: 'euAiAct',
  euAiAct: 'euAiAct',
  gdpr: 'gdpr',
  iso42001: 'iso42001',
  iso27001: 'iso27001',
  bsi: 'bsi',
  biml: 'biml',
});

function normalizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function relationKey(threatId, frameworkId, clause) {
  return `${normalizeText(threatId)}::${normalizeText(frameworkId)}::${normalizeText(clause)}`;
}

function normalizedMappingEntries(value) {
  const values = Array.isArray(value) ? value.flat(Infinity) : [value];
  return values
    .flatMap((entry) => listEntries(entry, ';'))
    .map(normalizeText)
    .filter((entry) => entry && entry !== '-' && entry.toUpperCase() !== 'N/A');
}

/**
 * Convert structured, flat and custom mapping fields into one array-based
 * representation without conferring any verification status.
 *
 * Unknown keys already present in `threat.mappings` are deliberately retained:
 * a user-supplied framework string must remain visible as an unverified
 * submission instead of disappearing. Only `resolveReferenceEvidence()` can
 * turn a normalized entry into official evidence, and `custom:true` still
 * fails closed before any identity or semantic comparison.
 */
export function normalizeThreatReferenceMappings(threat) {
  const source = threat && typeof threat === 'object' ? threat : {};
  const mappings = {};
  const append = (rawFrameworkId, value) => {
    const frameworkId =
      REFERENCE_MAPPING_KEY_ALIASES[rawFrameworkId] || normalizeText(rawFrameworkId);
    if (!frameworkId) return;
    const entries = normalizedMappingEntries(value);
    if (!entries.length) return;
    const current = Array.isArray(mappings[frameworkId]) ? mappings[frameworkId] : [];
    mappings[frameworkId] = [...new Set([...current, ...entries])];
  };

  const structured =
    source.mappings && typeof source.mappings === 'object' && !Array.isArray(source.mappings)
      ? source.mappings
      : {};
  Object.entries(structured).forEach(([frameworkId, entries]) => append(frameworkId, entries));
  Object.entries(REFERENCE_MAPPING_KEY_ALIASES).forEach(([flatKey, frameworkId]) => {
    append(frameworkId, source[flatKey]);
  });

  return { ...source, mappings };
}

for (const relation of evidenceDocument.relations || []) {
  const key = relationKey(relation.threatId, relation.frameworkId, relation.clause);
  if (relationByMappingKey.has(key)) {
    duplicateRelationKeys.add(key);
    relationByMappingKey.delete(key);
  } else if (!duplicateRelationKeys.has(key)) {
    relationByMappingKey.set(key, relation);
  }
}

function languageKey(language) {
  return String(language || '')
    .toLowerCase()
    .startsWith('en')
    ? 'en'
    : 'de';
}

function localized(value, language, fallback = '') {
  if (typeof value === 'string') return value;
  const lang = languageKey(language);
  return normalizeText(value?.[lang] || value?.de || value?.en || fallback);
}

export function getReferenceEvidenceDocument() {
  return evidenceDocument;
}

export function getReferenceDocument(id) {
  return documentsById.get(normalizeText(id)) || null;
}

export function getOfficialReference(id) {
  return referencesById.get(normalizeText(id)) || null;
}

/**
 * Resolve one exact built-in threat mapping to its source evidence.
 * Returns null for custom, stale or unreviewed strings; callers must not infer
 * official status from a parseable-looking identifier.
 */
export function resolveReferenceEvidence(threatId, frameworkId, clause, options = {}) {
  // A user-defined record never inherits the reviewed built-in relation,
  // even when it deliberately copies the same id, text and mapping string.
  // The review binds the relation to the shipped catalogue object, not merely
  // to a parseable identity tuple.
  if (
    options?.threat?.custom === true ||
    options?.threat?.referenceEvidenceProvenance === EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE
  ) {
    return null;
  }
  const key = relationKey(threatId, frameworkId, clause);
  if (duplicateRelationKeys.has(key)) return null;
  const relation = relationByMappingKey.get(key);
  if (!relation) return null;
  const reference = getOfficialReference(relation.referenceId);
  if (!reference) return null;
  if (normalizeText(reference.productFrameworkId) !== normalizeText(relation.frameworkId))
    return null;
  const document = getReferenceDocument(reference.documentId);
  if (!document) return null;
  const expectedSemanticSnapshot =
    evidenceDocument.catalogBinding?.threatSemantics?.[relation.threatId];
  const expectedSemanticFingerprint =
    evidenceDocument.catalogBinding?.threatSemanticFingerprints?.[relation.threatId];
  if (
    !expectedSemanticSnapshot ||
    normalizeText(expectedSemanticFingerprint) !== normalizeText(relation.threatSemanticSha256) ||
    !threatSemanticsMatch(options.threat, expectedSemanticSnapshot, { de, en })
  ) {
    return null;
  }

  const language = languageKey(options.language);
  const relationMeta = REFERENCE_RELATION_TYPES[relation.relationType] || null;
  const publicationIdentity = getReferencePublicationIdentity(document.id, language);
  return {
    evidenceVersion: evidenceDocument.version || '',
    relationSetSha256: normalizeText(evidenceDocument.relationSetSha256),
    catalogId: normalizeText(evidenceDocument.catalogBinding?.catalogId),
    reviewedCatalogVersion: normalizeText(evidenceDocument.catalogBinding?.reviewedCatalogVersion),
    threatSemanticSha256: normalizeText(relation.threatSemanticSha256),
    threatId: normalizeText(threatId),
    frameworkId: normalizeText(frameworkId),
    clause: normalizeText(clause),
    referenceId: reference.id,
    framework: localized(reference.framework, language, frameworkId),
    frameworkVersion: normalizeText(reference.frameworkVersion),
    officialIdentifier: normalizeText(reference.officialIdentifier),
    officialTitle: localized(reference.officialTitle, language),
    officialShortContent: localized(reference.officialShortContent, language),
    officialLabelKind: normalizeText(reference.officialLabelKind),
    relationType: relationMeta?.id || normalizeText(relation.relationType),
    relationTypeLabelKey: relationMeta?.labelKey || '',
    relationTypeLabel: localized(relationMeta?.fallback, language, relation.relationType),
    relationBasis: localized(relation.relationBasis, language),
    applicability: localized(relation.applicability, language),
    documentId: document.id,
    publicationId: publicationIdentity?.publicationId || '',
    publicationDisplayId: publicationIdentity?.publicationDisplayId || '',
    publicationShortTitle: publicationIdentity?.publicationShortTitle || '',
    publicationYear: publicationIdentity?.publicationYear || '',
    publicationLabel: publicationIdentity?.publicationLabel || '',
    sourceAuthority: normalizeText(document.authority),
    sourceTitle: localized(document.title, language),
    sourceVersion: normalizeText(document.version),
    sourcePublicationDate: normalizeText(document.publicationDate),
    sourceRetrievedAt: normalizeText(document.retrievedAt),
    sourceUrl: normalizeText(document.url),
    sourceLandingPageUrl: normalizeText(document.officialLandingPageUrl),
    sourceLocator: localized(reference.sourceLocator, language),
    sourceSha256: normalizeText(document.sha256),
    sourceLicense: normalizeText(document.license),
    sourceLicenseUrl: normalizeText(document.licenseUrl),
    primarySource: document.primarySource === true,
    verificationStatus: normalizeText(relation.verificationStatus || reference.verificationStatus),
    verifiedAt: normalizeText(relation.verifiedAt || reference.verifiedAt),
    independentlyVerified: relation.independentlyVerified === true,
    reviewedBy: normalizeText(relation.reviewedBy),
    reviewMethod: normalizeText(relation.reviewMethod),
    reviewArtifactId: normalizeText(relation.reviewArtifactId),
    reviewArtifactRelationKey: normalizeText(relation.reviewArtifactRelationKey),
    ...relationHumanApproval(relation),
  };
}

/**
 * The human approval is recorded once per evidence version (top-level
 * `humanApproval`); relations only carry their status. The row fields keep
 * their established shape for the audit model and exports. The record field
 * is the stable approval id; the verbatim internal decision record stays in
 * the repository and is bound here by its SHA-256 only.
 */
function relationHumanApproval(relation) {
  const status = normalizeText(relation.humanApprovalStatus || 'pending');
  const approval = evidenceDocument.humanApproval;
  const bound =
    status === 'approved' &&
    approval?.status === 'approved' &&
    normalizeText(approval.evidenceVersion) === normalizeText(evidenceDocument.version);
  return {
    humanApprovalStatus: status,
    humanApprovedBy: bound ? normalizeText(approval.approvedBy) : '',
    humanApprovedAt: bound ? normalizeText(approval.approvedAt) : '',
    humanApprovalRecord: bound ? normalizeText(approval.approvalId) : '',
    humanApprovalEvidenceVersion: bound ? normalizeText(approval.evidenceVersion) : '',
    humanApprovalRelationSetSha256: bound ? normalizeText(approval.relationSetSha256) : '',
    humanApprovalEvidenceBindingSha256: bound
      ? normalizeText(approval.evidenceApprovalBindingSha256)
      : '',
  };
}

export function listThreatReferenceEvidence(threat, options = {}) {
  const normalizedThreat = normalizeThreatReferenceMappings(threat);
  const threatId = normalizeText(
    normalizedThreat?.id || `T-${String(normalizedThreat?.number || '').padStart(3, '0')}`,
  );
  return Object.entries(normalizedThreat.mappings).flatMap(([frameworkId, entries]) =>
    (Array.isArray(entries) ? entries : []).map((entry) => ({
      frameworkId,
      clause: normalizeText(entry),
      evidence: resolveReferenceEvidence(threatId, frameworkId, entry, {
        ...options,
        threat: normalizedThreat,
      }),
    })),
  );
}

export function listUnresolvedBuiltInReferences(catalog, options = {}) {
  return (catalog?.threats || []).flatMap((threat) =>
    listThreatReferenceEvidence(threat, options)
      .filter((row) => !row.evidence)
      .map((row) => ({ threatId: threat.id, frameworkId: row.frameworkId, clause: row.clause })),
  );
}

/**
 * Return structural integrity findings without weakening the runtime's
 * fail-closed behaviour. CI treats every returned item as a release blocker.
 */
export function auditReferenceEvidenceIntegrity(catalog) {
  const findings = [];
  for (const key of duplicateRelationKeys) {
    findings.push({ type: 'duplicate-relation-key', key });
  }
  for (const [id, reference] of referencesById) {
    if (!documentsById.has(normalizeText(reference.documentId))) {
      findings.push({
        type: 'missing-document',
        referenceId: id,
        documentId: reference.documentId,
      });
    }
  }
  for (const relation of evidenceDocument.relations || []) {
    if (!referencesById.has(normalizeText(relation.referenceId))) {
      findings.push({
        type: 'missing-reference',
        threatId: relation.threatId,
        frameworkId: relation.frameworkId,
        clause: relation.clause,
        referenceId: relation.referenceId,
      });
    }
    const reference = referencesById.get(normalizeText(relation.referenceId));
    if (
      reference &&
      normalizeText(reference.productFrameworkId) !== normalizeText(relation.frameworkId)
    ) {
      findings.push({
        type: 'framework-reference-mismatch',
        threatId: relation.threatId,
        frameworkId: relation.frameworkId,
        referenceId: relation.referenceId,
        referenceFrameworkId: reference.productFrameworkId,
      });
    }
    if (
      normalizeText(
        evidenceDocument.catalogBinding?.threatSemanticFingerprints?.[relation.threatId],
      ) !== normalizeText(relation.threatSemanticSha256)
    ) {
      findings.push({
        type: 'threat-semantic-fingerprint-mismatch',
        threatId: relation.threatId,
        referenceId: relation.referenceId,
      });
    }
  }
  if (catalog) {
    for (const unresolved of listUnresolvedBuiltInReferences(catalog)) {
      findings.push({ type: 'unresolved-catalog-mapping', ...unresolved });
    }
    const catalogKeys = new Set(
      (catalog.threats || []).flatMap((threat) =>
        Object.entries(threat.mappings || {}).flatMap(([frameworkId, clauses]) =>
          (Array.isArray(clauses) ? clauses : []).map((clause) =>
            relationKey(threat.id, frameworkId, clause),
          ),
        ),
      ),
    );
    for (const relation of evidenceDocument.relations || []) {
      const key = relationKey(relation.threatId, relation.frameworkId, relation.clause);
      if (!catalogKeys.has(key)) {
        findings.push({
          type: 'orphan-evidence-relation',
          threatId: relation.threatId,
          frameworkId: relation.frameworkId,
          clause: relation.clause,
        });
      }
    }
  }
  return findings;
}
