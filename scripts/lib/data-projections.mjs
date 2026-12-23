/**
 * @file scripts/lib/data-projections.mjs
 *
 * Views of repository data files for the bundle. The repository keeps the complete records
 * (approval history, review notes, repository paths, engineering metadata); the bundle carries
 * only what the application reads at runtime. Every projection is a pure function of the parsed
 * source, so the build plugin (scripts/vite-plugins/bundle-data-projection.mjs) and the tests
 * derive the same view. Statuses, approval ids and fingerprints stay unchanged.
 */
import { createHash } from 'node:crypto';

export const INTERNAL_RECORD_PREFIX = 'internal-record:';

/**
 * Copies of the approval per relation in reference-evidence.json. The evidence carries one
 * top-level `humanApproval` block and only `humanApprovalStatus` per relation.
 */
export const RELATION_APPROVAL_COPY_FIELDS = Object.freeze([
  'humanApprovedBy',
  'humanApprovedAt',
  'humanApprovalRecord',
  'humanApprovalEvidenceVersion',
  'humanApprovalRelationSetSha256',
  'humanApprovalEvidenceBindingSha256',
]);

function sha256Hex(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function cleanText(value) {
  return String(value ?? '')
    .normalize('NFC')
    .trim();
}

/** Opaque, verifiable reference to a free-text record: its SHA-256 over the NFC-normalised text. */
export function internalRecordReference(text) {
  const normalized = cleanText(text);
  return normalized ? `${INTERNAL_RECORD_PREFIX}sha256:${sha256Hex(normalized)}` : '';
}

const CONTENT_MANIFEST_TOP_LEVEL_FIELDS = Object.freeze([
  'schemaVersion',
  'manifestId',
  'manifestVersion',
  'status',
  'decision',
  'createdAt',
  'validForContentSourcesVersion',
  'releaseLanes',
  'requiredStages',
  'packApprovals',
]);

const CONTENT_PACK_APPROVAL_FIELDS = Object.freeze([
  'approvalId',
  'packId',
  'moduleId',
  'frameworkTrack',
  'status',
  'decision',
  'coverageFingerprint',
  'coverageFingerprints',
  'validForContentSourcesVersion',
  'approvedAt',
  'approvedBy',
  'affectedIds',
  'sourceRefs',
  'rationale',
  'evidenceUri',
]);

function pick(source, fields) {
  const out = {};
  for (const field of fields) {
    if (source && Object.prototype.hasOwnProperty.call(source, field)) {
      out[field] = structuredClone(source[field]);
    }
  }
  return out;
}

/**
 * View of src/core/content-assurance/approval-manifest.json, built from an allowlist: ids,
 * statuses, fingerprints, source refs, affected ids and non-empty approvedBy/rationale/evidenceUri.
 * Free texts are replaced by references with a SHA-256; status, approvalId and every fingerprint
 * stay unchanged.
 */
export function projectContentApprovalManifest(manifest) {
  const projected = pick(manifest, CONTENT_MANIFEST_TOP_LEVEL_FIELDS);
  if (Array.isArray(manifest?.packApprovals)) {
    projected.packApprovals = manifest.packApprovals.map((record) => {
      const out = pick(record, CONTENT_PACK_APPROVAL_FIELDS);
      if (record?.approvedBy && typeof record.approvedBy === 'object') {
        out.approvedBy = Object.fromEntries(
          Object.entries(record.approvedBy).map(([stageId, text]) => [
            stageId,
            internalRecordReference(text),
          ]),
        );
      }
      if ('rationale' in out) out.rationale = internalRecordReference(record.rationale);
      if ('evidenceUri' in out) {
        out.evidenceUri = cleanText(record.evidenceUri)
          ? `${INTERNAL_RECORD_PREFIX}${cleanText(record.approvalId) || 'approval'}`
          : '';
      }
      return out;
    });
  }
  return projected;
}

/**
 * Tool names in reviewer labels (for example "Independent [tool name] primary-source second
 * pass ..."). The bundle copy names the kind of review without the tool.
 */
const REVIEWER_TOOL_RE = /(?<=\bIndependent )[A-Z][\w.-]*\s+(?:sub-agent\s+)?(?=primary-source\b)|\b[A-Z][\w.-]*\s+sub-agent\s+/g;

export function reviewerLabel(value) {
  return String(value ?? '')
    .replace(REVIEWER_TOOL_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * View of src/data/threats/reference-evidence.json. reviewPolicy is part of the approved binding
 * hash, so the source keeps it; the bundle copy drops the repository paths and the approval
 * copies per relation.
 */
export function projectReferenceEvidenceForBundle(evidence) {
  const projected = structuredClone(evidence);
  if (projected.reviewPolicy && typeof projected.reviewPolicy === 'object') {
    delete projected.reviewPolicy.approvalDocument;
    if (Array.isArray(projected.reviewPolicy.reviewArtifacts)) {
      projected.reviewPolicy.reviewArtifacts = projected.reviewPolicy.reviewArtifacts.map(
        (artifact) => {
          const rest = { ...(artifact || {}) };
          delete rest.path;
          return rest;
        },
      );
    }
  }
  for (const relation of projected.relations || []) {
    for (const field of RELATION_APPROVAL_COPY_FIELDS) delete relation[field];
    if (typeof relation.reviewedBy === 'string') {
      relation.reviewedBy = reviewerLabel(relation.reviewedBy);
    }
  }
  return projected;
}

/**
 * Catalogue sidecars whose top-level `description` documents provenance for the repository
 * (review folders, generator scripts, source paths). The runtime reads only their data fields
 * (mitigations, threatContext, texts, edges); the description is dropped from the bundle.
 */
export function withoutRepositoryDescription(document) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) return document;
  const rest = { ...document };
  delete rest.description;
  return rest;
}

/**
 * Fields of src/data/threats/MANIFEST.json that reach the bundle. Allowlist, so every other field,
 * including any added later, stays in the repository only. At runtime
 * src/data/threats/audit-model.js reads `statistics.mappingsTotal` (mapping reconciliation);
 * `schemaVersion` and `version` are catalogue version identifiers. A field that the runtime needs
 * is added here on purpose; tests/test-trim-threat-manifest.mjs covers both sides.
 */
export const RUNTIME_ALLOWED_MANIFEST_FIELDS = Object.freeze([
  'statistics',
  'schemaVersion',
  'version',
]);

/**
 * Reduces a parsed threat manifest to the allowed fields.
 * @param {Record<string, unknown>} manifest parsed MANIFEST.json
 * @returns {{ manifest: Record<string, unknown>, removed: number, removedKeys: string[] }}
 */
export function trimThreatManifest(manifest) {
  const allow = new Set(RUNTIME_ALLOWED_MANIFEST_FIELDS);
  const out = {};
  const removedKeys = [];
  for (const [key, value] of Object.entries(manifest || {})) {
    if (allow.has(key)) out[key] = value;
    else removedKeys.push(key);
  }
  return { manifest: out, removed: removedKeys.length, removedKeys };
}
