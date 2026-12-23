/** Source metadata is evidence, never storage identity, permissions or status.
 * Keep it in a bounded, inert assessment cell that travels with raw/full
 * backups. Only tags are
 * promoted to editable portfolio metadata; the target chooses its own name.
 */
import { canonicalHashSync, canonicalStringify } from '../../export/integrity.js';
import { parseRecoveryJson, isJsonRecord, RECOVERY_LIMITS } from './validation.js';

export const RECOVERY_METADATA_KEY = 'riskfant_recovery_source_metadata_v1';
export const RECOVERY_METADATA_CONTRACT = 'assessment-project-metadata.v1';
export const RECOVERY_METADATA_MAX_BYTES = 256 * 1024;
const MAX_RECORDS = 100;
const bounded = (value) =>
  parseRecoveryJson(value, {
    maxBytes: RECOVERY_METADATA_MAX_BYTES,
    limits: RECOVERY_LIMITS,
  });
const failure = (details = '') => ({
  ok: false,
  reason: 'recovery-metadata-invalid',
  details,
});

export function inspectRecoveryMetadata(raw) {
  if (raw === null || raw === undefined) return { ok: true, raw: null, metadata: null, tags: [] };
  if (typeof raw !== 'string') return failure('metadata-string-required');
  const parsed = bounded(raw);
  if (!parsed.ok || !isJsonRecord(parsed.value)) return failure(parsed.reason || 'metadata-shape');
  const metadata = parsed.value;
  if (
    Object.hasOwn(metadata, 'tags') &&
    (!Array.isArray(metadata.tags) ||
      metadata.tags.length > 1000 ||
      metadata.tags.some((tag) => typeof tag !== 'string' || tag.length > 200))
  )
    return failure('metadata-tags-invalid');
  return { ok: true, raw, metadata, tags: [...(metadata.tags || [])] };
}

export function inspectRecoveryMetadataArchive(raw) {
  const parsed = bounded(raw);
  if (!parsed.ok || !isJsonRecord(parsed.value)) return failure(parsed.reason || 'archive-shape');
  const archive = parsed.value;
  if (
    Object.keys(archive).some((key) => !['schemaVersion', 'records'].includes(key)) ||
    archive.schemaVersion !== 1 ||
    !Array.isArray(archive.records) ||
    archive.records.length < 1 ||
    archive.records.length > MAX_RECORDS
  )
    return failure('archive-schema');
  const seen = new Set();
  for (const record of archive.records) {
    if (
      !isJsonRecord(record) ||
      Object.keys(record).some((key) => !['digest', 'raw'].includes(key)) ||
      typeof record.raw !== 'string' ||
      record.digest !== canonicalHashSync(record.raw) ||
      seen.has(record.digest) ||
      !inspectRecoveryMetadata(record.raw).ok
    )
      return failure('archive-record-invalid');
    seen.add(record.digest);
  }
  return { ok: true, archive };
}

export function attachRecoveryMetadata(snapshot, raw) {
  const inspected = inspectRecoveryMetadata(raw);
  if (!inspected.ok) return inspected;
  const existing = snapshot[RECOVERY_METADATA_KEY];
  const old =
    existing === undefined
      ? { ok: true, archive: { schemaVersion: 1, records: [] } }
      : inspectRecoveryMetadataArchive(existing);
  if (!old.ok) return old;
  if (inspected.raw === null)
    return { ok: true, snapshot: { ...snapshot }, tags: [], archived: false };
  const digest = canonicalHashSync(inspected.raw);
  const records = [...old.archive.records];
  if (!records.some((record) => record.digest === digest))
    records.push({ digest, raw: inspected.raw });
  if (records.length > MAX_RECORDS) return failure('archive-record-limit');
  const archive = { schemaVersion: 1, records };
  const checked = bounded(archive);
  if (!checked.ok) return failure(checked.reason);
  return {
    ok: true,
    snapshot: { ...snapshot, [RECOVERY_METADATA_KEY]: canonicalStringify(archive) },
    tags: inspected.tags,
    archived: true,
  };
}
