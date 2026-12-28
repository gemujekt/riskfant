/** Lossless multi-assessment safety backup (format riskfant-assessment-backup,
 * schema '1'), distinct from disclosure exports. Raw cells remain byte-exact.
 * No credentials, file handles, private keys, global preferences or storage
 * authority are added to this envelope. Readers accept exactly schema '1'.
 */
import { canonicalHash, canonicalStringify } from '../../export/integrity.js';
import { AUTOSAVE_KEY } from '../../contracts.js';
import { detectCombinedAssessmentModules } from '../combined-assessment-contract.js';
import {
  parseRecoveryJson,
  utf8ByteLength,
  RECOVERY_ARCHIVE_LIMITS,
  isJsonRecord,
} from './validation.js';
import { attachRecoveryMetadata, RECOVERY_METADATA_CONTRACT } from './metadata.js';

export const FULL_BACKUP_FORMAT = 'riskfant-assessment-backup';
export const FULL_BACKUP_SCHEMA = '1';
const SOURCE_KINDS = new Set(['registered-snapshot', 'unregistered-snapshot']);
export const FULL_BACKUP_LIMITS = Object.freeze({
  ...RECOVERY_ARCHIVE_LIMITS,
  assessments: 500,
});

export function snapshotModuleManifest(snapshot) {
  let autosave = {};
  try {
    autosave = JSON.parse(snapshot?.[AUTOSAVE_KEY] || '{}');
  } catch {
    /* The manifest status reports a damaged autosave separately. */
  }
  const modules = detectCombinedAssessmentModules(autosave);
  // The cell of the GDPR check exists for every assessment; it counts once it holds an answer.
  for (const [key, raw] of Object.entries(snapshot || {})) {
    if (!/^riskfant\.gdpr\./.test(key)) continue;
    try {
      modules.dsgvo ||= detectCombinedAssessmentModules({ gdpr: JSON.parse(raw) }).dsgvo;
    } catch {
      modules.dsgvo = true;
    }
  }
  return Object.entries(modules)
    .filter(([, present]) => present)
    .map(([key]) => key)
    .sort();
}

// Room for the envelope of a file and for the manifest of each entry.
const FILE_RESERVE_BYTES = 64 * 1024;
const MANIFEST_RESERVE_BYTES = 2 * 1024;

/** The entries in as few files as the limits allow, in their order. Every file is a backup of its
 * own in this format. The largest assessment that can be stored fits into one file.
 */
export function splitFullBackupEntries(entries, limits = FULL_BACKUP_LIMITS) {
  const files = [];
  let bytes = Infinity;
  for (const entry of entries) {
    const size = utf8ByteLength(JSON.stringify(entry)) + MANIFEST_RESERVE_BYTES;
    if (
      bytes + size > limits.fileBytes - FILE_RESERVE_BYTES ||
      files.at(-1).length >= limits.assessments
    ) {
      files.push([]);
      bytes = 0;
    }
    files.at(-1).push(entry);
    bytes += size;
  }
  return files;
}

export async function buildFullAssessmentBackup(
  entries,
  { appVersion = 'unknown', exportedAt = new Date().toISOString(), verifySnapshot } = {},
) {
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    entries.length > FULL_BACKUP_LIMITS.assessments ||
    typeof verifySnapshot !== 'function'
  ) {
    return { ok: false, reason: 'backup-contract-invalid' };
  }
  // Bound and detach every input before invoking async validation/hashing.
  const source = parseRecoveryJson(entries, {
    maxBytes: FULL_BACKUP_LIMITS.fileBytes,
    limits: FULL_BACKUP_LIMITS,
  });
  if (!source.ok) return source;
  if (
    typeof appVersion !== 'string' ||
    appVersion.length > 128 ||
    typeof exportedAt !== 'string' ||
    exportedAt.length > 64
  )
    return { ok: false, reason: 'backup-contract-invalid' };
  const assessments = [];
  const identities = new Set();
  for (const entry of source.value) {
    if (
      !isJsonRecord(entry) ||
      (entry.snapshotRaw !== null && typeof entry.snapshotRaw !== 'string') ||
      (entry.metadataRaw != null && typeof entry.metadataRaw !== 'string') ||
      typeof entry.id !== 'string' ||
      !entry.id ||
      (entry.sourceKind !== undefined && !SOURCE_KINDS.has(entry.sourceKind)) ||
      identities.has(entry.id)
    ) {
      return { ok: false, reason: 'backup-entry-invalid' };
    }
    identities.add(entry.id);
    let checked =
      entry.snapshotRaw === null
        ? { ok: false, reason: 'recovery-snapshot-missing' }
        : await verifySnapshot(entry.snapshotRaw);
    const metadataRaw = entry.metadataRaw ?? null;
    if (checked.ok) {
      const attached = attachRecoveryMetadata(checked.snapshot, metadataRaw);
      checked = attached.ok
        ? metadataRaw === null
          ? checked
          : await verifySnapshot(attached.snapshot)
        : attached;
    }
    // Damaged originals are useful rescue data, but must not be advertised as
    // restorable. Their bytes are kept unchanged for a separate repair.
    assessments.push({
      id: entry.id,
      name: String(entry.name || 'Assessment').slice(0, 200),
      snapshotRaw: entry.snapshotRaw,
      metadataRaw,
      ...(entry.sourceKind === undefined ? {} : { sourceKind: entry.sourceKind }),
      manifest: {
        bytes: entry.snapshotRaw === null ? 0 : utf8ByteLength(entry.snapshotRaw),
        digest: await canonicalHash(entry.snapshotRaw),
        modules: checked.ok ? snapshotModuleManifest(checked.snapshot) : [],
        status: checked.ok ? 'restorable' : 'original-only',
        reason: checked.ok ? '' : String(checked.reason || 'invalid-snapshot'),
        snapshotContract: 'assessment-storage-cells.v1',
        metadataContract: RECOVERY_METADATA_CONTRACT,
        metadataBytes: metadataRaw === null ? 0 : utf8ByteLength(metadataRaw),
        metadataDigest: await canonicalHash(metadataRaw),
      },
    });
  }
  const payload = {
    format: FULL_BACKUP_FORMAT,
    schemaVersion: FULL_BACKUP_SCHEMA,
    appVersion: String(appVersion),
    exportedAt: String(exportedAt),
    coverage: assessments.every((entry) => entry.manifest.status === 'restorable')
      ? 'full'
      : 'mixed-recovery',
    assessments,
  };
  const bounded = parseRecoveryJson(payload, {
    maxBytes: FULL_BACKUP_LIMITS.fileBytes,
    limits: FULL_BACKUP_LIMITS,
  });
  if (!bounded.ok) return bounded;
  const signed = {
    ...payload,
    integrity: { algorithm: 'SHA-256', canonicalHash: await canonicalHash(payload) },
  };
  const text = canonicalStringify(signed);
  // Export/import share the final serialized byte limit, including integrity.
  if (utf8ByteLength(text) > FULL_BACKUP_LIMITS.fileBytes)
    return { ok: false, reason: 'backup-size-limit' };
  return { ok: true, payload: signed, text, coverage: signed.coverage };
}

export async function inspectFullAssessmentBackup(payload) {
  const parsed = parseRecoveryJson(payload, {
    maxBytes: FULL_BACKUP_LIMITS.fileBytes,
    limits: FULL_BACKUP_LIMITS,
  });
  if (!parsed.ok) return parsed;
  payload = parsed.value;
  if (!isJsonRecord(payload)) return { ok: false, reason: 'recovery-envelope-invalid' };
  if (payload.format !== FULL_BACKUP_FORMAT || payload.schemaVersion !== FULL_BACKUP_SCHEMA)
    return { ok: false, reason: 'backup-schema-unsupported' };
  if (
    !Array.isArray(payload.assessments) ||
    !payload.assessments.length ||
    payload.assessments.length > FULL_BACKUP_LIMITS.assessments
  )
    return { ok: false, reason: 'backup-entry-invalid' };
  const { integrity, ...signed } = payload;
  if (
    integrity?.algorithm !== 'SHA-256' ||
    (await canonicalHash(signed)) !== integrity.canonicalHash
  )
    return { ok: false, reason: 'recovery-checksum-mismatch' };
  const identities = new Set();
  for (const entry of payload.assessments) {
    if (
      !isJsonRecord(entry) ||
      typeof entry.id !== 'string' ||
      !entry.id ||
      identities.has(entry.id) ||
      typeof entry.name !== 'string' ||
      (entry.sourceKind !== undefined && !SOURCE_KINDS.has(entry.sourceKind)) ||
      (entry.snapshotRaw !== null && typeof entry.snapshotRaw !== 'string') ||
      (entry.metadataRaw !== null && typeof entry.metadataRaw !== 'string') ||
      entry.manifest?.snapshotContract !== 'assessment-storage-cells.v1' ||
      entry.manifest.metadataContract !== RECOVERY_METADATA_CONTRACT
    )
      return { ok: false, reason: 'backup-entry-invalid' };
    identities.add(entry.id);
    if (
      entry.manifest.metadataBytes !==
        (entry.metadataRaw === null ? 0 : utf8ByteLength(entry.metadataRaw)) ||
      (await canonicalHash(entry.metadataRaw)) !== entry.manifest.metadataDigest
    )
      return { ok: false, reason: 'recovery-checksum-mismatch' };
    if (
      entry.manifest.bytes !==
        (entry.snapshotRaw === null ? 0 : utf8ByteLength(entry.snapshotRaw)) ||
      (await canonicalHash(entry.snapshotRaw)) !== entry.manifest.digest
    )
      return { ok: false, reason: 'recovery-checksum-mismatch' };
  }
  // Manifest claims do not authorize restore. The recovery router validates
  // each selected snapshot independently against the running build.
  return { ok: true, entries: payload.assessments };
}
