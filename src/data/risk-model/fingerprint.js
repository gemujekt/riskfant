/**
 * Exact descriptor provenance for persisted risk scores.
 *
 * `id` and `schemaVersion` identify the contract family; `canonicalHash`
 * binds the assessment to the complete axis, band and aggregation descriptor
 * so a later release cannot silently reinterpret scores under changed content.
 */

import { canonicalHashSync } from '../../export/integrity.js';

export function riskModelStamp(model) {
  const descriptor = model && typeof model === 'object' ? model : {};
  return Object.freeze({
    id: typeof descriptor.id === 'string' ? descriptor.id : '',
    schemaVersion: typeof descriptor.schemaVersion === 'string' ? descriptor.schemaVersion : '',
    canonicalHash: canonicalHashSync(descriptor),
  });
}

/**
 * Compare a persisted stamp with one exact descriptor. Every written stamp
 * carries the canonical hash; a stamp without one does not match.
 */
export function riskModelStampMatches(stamp, model) {
  if (!stamp || typeof stamp !== 'object' || Array.isArray(stamp)) return false;
  const expected = riskModelStamp(model);
  const id = typeof stamp.id === 'string' ? stamp.id.trim() : '';
  const schemaVersion = typeof stamp.schemaVersion === 'string' ? stamp.schemaVersion.trim() : '';
  const canonicalHash = typeof stamp.canonicalHash === 'string' ? stamp.canonicalHash.trim() : '';
  if (!id || !schemaVersion || id !== expected.id || schemaVersion !== expected.schemaVersion) {
    return false;
  }
  return canonicalHash !== '' && canonicalHash === expected.canonicalHash;
}
