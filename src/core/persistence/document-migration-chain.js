/**
 * @file core/persistence/document-migration-chain.js
 * @module core/persistence/document-migration-chain
 *
 * Version gate of one repository document. The document version lives in
 * `metadata.documentVersion`; a missing value means the current version. The chain holds no
 * steps: a current document passes through unchanged, every other version is rejected.
 * A future format change adds a step here that rewrites the snapshot deterministically and
 * raises CURRENT_DOCUMENT_VERSION.
 */

export const CURRENT_DOCUMENT_VERSION = 1;

/**
 * @param {{ snapshot: Record<string,string>, metadata?: object }} document
 * @returns {{ ok: true, snapshot: object, metadata: object, changed: false, applied: string[] }
 *   | { ok: false, reason: string }}
 */
export function runDocumentMigrationChain({ snapshot, metadata = {} } = {}) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    return { ok: false, reason: 'document-snapshot-invalid' };
  const meta = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const hasVersion = Object.hasOwn(meta, 'documentVersion') && meta.documentVersion !== undefined;
  if (hasVersion && meta.documentVersion !== CURRENT_DOCUMENT_VERSION)
    return { ok: false, reason: 'document-version-unsupported' };
  return { ok: true, snapshot, metadata: meta, changed: false, applied: [] };
}
