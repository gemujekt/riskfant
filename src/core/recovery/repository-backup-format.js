/** Repository rescue archive (format riskfant.offline-repository-recovery.v1,
 * databaseVersion 1). This is data, never a migration plan, storage
 * authority or writer lease. Raw revision content stays exact, including
 * records that cannot be restored. An archive holds exactly one offline scope
 * (the rescuing build's own).
 */
import { canonicalHash, canonicalStringify } from '../../export/integrity.js';
import {
  parseRecoveryJson,
  isJsonRecord,
  RECOVERY_ARCHIVE_LIMITS,
  utf8ByteLength,
} from './validation.js';
import {
  isReservedDocumentId,
  parseRepositoryDocument,
  validRepositoryFormat,
  formatReadable,
} from '../persistence/repository-format.js';

export const REPOSITORY_BACKUP_FORMAT = 'riskfant.offline-repository-recovery.v1';
export const REPOSITORY_BACKUP_LIMITS = Object.freeze({
  ...RECOVERY_ARCHIVE_LIMITS,
  records: 10_000,
  // Candidates offered to the recovery router. The archive keeps every record;
  // per document only the current and staged copies, the original and the
  // newest historical revisions are offered.
  candidates: 2_000,
  historyPerDocument: 3,
  // Diagnostic samples of records a degraded capture could not include.
  omittedSamples: 256,
});
export const REPOSITORY_RESCUE_STORES = Object.freeze([
  'heads',
  'revisions',
  'migration-staging',
  'meta',
]);
// The format record belongs to the data: a reader checks minReaderVersion
// before it offers anything. Leases and operation receipts are never archived.
const RESCUE_META_KEYS = Object.freeze(['migration', 'format']);
const identifier = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 512 &&
  !/[\u0000-\u001f]/u.test(value);
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const reasonCode = (value) =>
  typeof value === 'string' && value.length <= 100 && /^[a-z0-9-]+$/u.test(value);
const fail = (reason) => ({ ok: false, reason });

export function isOfflineRepositoryScope(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const parts = JSON.parse(value);
    return (
      Array.isArray(parts) &&
      parts.length === 3 &&
      parts[0] === 'offline' &&
      parts.slice(1).every(identifier) &&
      JSON.stringify(parts) === value
    );
  } catch {
    return false;
  }
}

/** null means out of scope; false means a damaged offline-scope key, not absence. */
export function offlineRepositoryRecordKey(store, key) {
  if (!Array.isArray(key)) return null;
  if (!isOfflineRepositoryScope(key[0])) {
    try {
      if (JSON.parse(key[0])?.[0] === 'offline') return false;
    } catch {
      /* Unrecognized ownership is not exported. */
    }
    return null;
  }
  if (!REPOSITORY_RESCUE_STORES.includes(store)) return null;
  if (store === 'meta') return key.length === 2 && RESCUE_META_KEYS.includes(key[1]) ? true : null;
  if (store === 'heads') return key.length === 2 && identifier(key[1]);
  if (store === 'revisions') return key.length === 3 && identifier(key[1]) && positive(key[2]);
  return key.length === 3 && identifier(key[1]) && identifier(key[2]);
}

/** Row-level archive contract, shared by the capture and the reader: '' or a
 * reason. A row never discloses a different ownership scope in its value.
 */
export function repositoryRescueRowProblem(row, scopeKey) {
  if (!isJsonRecord(row) || Object.keys(row).sort().join(',') !== 'key,store,value')
    return 'repository-backup-scope-invalid';
  if (offlineRepositoryRecordKey(row.store, row.key) !== true)
    return 'repository-backup-key-invalid';
  if (row.key[0] !== scopeKey) return 'repository-backup-scope-invalid';
  if (isJsonRecord(row.value) && row.value.scope !== undefined && row.value.scope !== row.key[0])
    return 'repository-backup-scope-invalid';
  return '';
}

function validateRows(records, scopeKey) {
  if (
    !Array.isArray(records) ||
    !records.length ||
    records.length > REPOSITORY_BACKUP_LIMITS.records
  )
    return fail('repository-backup-record-limit');
  const identities = new Set();
  for (const row of records) {
    const problem = repositoryRescueRowProblem(row, scopeKey);
    if (problem) return fail(problem);
    const identity = JSON.stringify([row.store, row.key]);
    if (identities.has(identity)) return fail('repository-backup-duplicate');
    identities.add(identity);
  }
  return { ok: true };
}

/** Summary of records a degraded capture left out: an honest 'partial' mark
 * instead of failing the whole rescue. Values are never part of it.
 */
export function summarizeOmittedRecords(omitted) {
  if (!Array.isArray(omitted) || !omitted.length) return null;
  const reasons = {};
  const samples = [];
  for (const entry of omitted) {
    const reason = reasonCode(entry?.reason) ? entry.reason : 'repository-backup-record-invalid';
    reasons[reason] = (reasons[reason] || 0) + 1;
    if (samples.length < REPOSITORY_BACKUP_LIMITS.omittedSamples) {
      let key;
      try {
        key = String(JSON.stringify(entry?.key) ?? typeof entry?.key);
      } catch {
        key = 'unserializable';
      }
      samples.push({
        store: String(entry?.store || '').slice(0, 64),
        key: key.slice(0, 256),
        reason,
      });
    }
  }
  return { total: omitted.length, reasons, samples };
}

function validPartial(partial) {
  if (!isJsonRecord(partial) || Object.keys(partial).sort().join(',') !== 'reasons,samples,total')
    return false;
  const counts = isJsonRecord(partial.reasons) ? Object.entries(partial.reasons) : null;
  return (
    positive(partial.total) &&
    partial.total <= REPOSITORY_BACKUP_LIMITS.records * 10 &&
    counts !== null &&
    counts.length > 0 &&
    counts.length <= 64 &&
    counts.every(([reason, count]) => reasonCode(reason) && positive(count)) &&
    counts.reduce((sum, [, count]) => sum + count, 0) === partial.total &&
    Array.isArray(partial.samples) &&
    partial.samples.length <= Math.min(partial.total, REPOSITORY_BACKUP_LIMITS.omittedSamples) &&
    partial.samples.every(
      (sample) =>
        isJsonRecord(sample) &&
        Object.keys(sample).sort().join(',') === 'key,reason,store' &&
        typeof sample.store === 'string' &&
        sample.store.length <= 64 &&
        typeof sample.key === 'string' &&
        sample.key.length <= 256 &&
        reasonCode(sample.reason),
    )
  );
}

/** The repository stores revision content as a JSON object. It is checked
 * through the canonical document parser like a stored revision.
 */
function documentContent(content) {
  if (isJsonRecord(content)) return parseRepositoryDocument(canonicalStringify(content));
  return { ok: false };
}

export async function buildOfflineRepositoryBackup(
  records,
  { scope, omitted = [], appVersion = 'unknown', exportedAt = new Date().toISOString() } = {},
) {
  if (!isOfflineRepositoryScope(scope)) return fail('repository-backup-scope-invalid');
  const parsed = parseRecoveryJson(records, {
    maxBytes: REPOSITORY_BACKUP_LIMITS.fileBytes,
    limits: REPOSITORY_BACKUP_LIMITS,
  });
  if (!parsed.ok) return parsed;
  const checked = validateRows(parsed.value, scope);
  if (!checked.ok) return checked;
  if (
    typeof appVersion !== 'string' ||
    appVersion.length > 128 ||
    typeof exportedAt !== 'string' ||
    exportedAt.length > 64
  )
    return fail('repository-backup-envelope-invalid');
  const partial = summarizeOmittedRecords(omitted);
  const payload = {
    format: REPOSITORY_BACKUP_FORMAT,
    databaseVersion: 1,
    appVersion,
    exportedAt,
    scope,
    records: parsed.value,
    ...(partial ? { partial } : {}),
  };
  const signed = {
    ...payload,
    integrity: { algorithm: 'SHA-256', canonicalHash: await canonicalHash(payload) },
  };
  const text = canonicalStringify(signed);
  if (utf8ByteLength(text) > REPOSITORY_BACKUP_LIMITS.fileBytes)
    return fail('repository-backup-size-limit');
  return {
    ok: true,
    text,
    records: parsed.value.length,
    partial: partial !== null,
    omitted: partial?.total || 0,
  };
}

/** Offered candidates per document: current and staged copies, the lowest
 * (original) revision and the newest historical ones. Everything else stays
 * in the archive; offering it would only multiply the verification work.
 */
function selectCandidates(rows) {
  const history = new Map();
  for (const row of rows)
    if (row.kind === 'historical') {
      const list = history.get(row.id) || [];
      list.push(row.revision);
      history.set(row.id, list);
    }
  const kept = new Map();
  for (const [id, revisions] of history) {
    const sorted = [...revisions].sort((a, b) => b - a);
    kept.set(
      id,
      new Set([
        ...sorted.slice(0, REPOSITORY_BACKUP_LIMITS.historyPerDocument),
        sorted[sorted.length - 1],
      ]),
    );
  }
  let offered = rows.filter(
    (row) => row.kind !== 'historical' || kept.get(row.id).has(row.revision),
  );
  if (offered.length > REPOSITORY_BACKUP_LIMITS.candidates) {
    const rank = (row) => (row.kind === 'historical' ? 1 : 0);
    const chosen = new Set(
      offered
        .map((row, index) => ({ row, index }))
        .sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index)
        .slice(0, REPOSITORY_BACKUP_LIMITS.candidates)
        .map(({ row }) => row),
    );
    offered = offered.filter((row) => chosen.has(row));
  }
  return { offered, limited: offered.length < rows.length };
}

/** Candidates for the regular recovery router: one entry per offered revision
 * or staged document with its exact snapshot and metadata. Reserved portfolio
 * documents stay in the archive but are not assessment candidates. A format
 * this reader may not read blocks every candidate; the raw records remain.
 */
export async function inspectOfflineRepositoryBackup(input, { expectedScope } = {}) {
  const parsed = parseRecoveryJson(input, {
    maxBytes: REPOSITORY_BACKUP_LIMITS.fileBytes,
    limits: REPOSITORY_BACKUP_LIMITS,
  });
  if (!parsed.ok) return parsed;
  const payload = parsed.value;
  if (
    !isJsonRecord(payload) ||
    payload.format !== REPOSITORY_BACKUP_FORMAT ||
    payload.databaseVersion !== 1 ||
    !isOfflineRepositoryScope(payload.scope)
  )
    return fail('repository-backup-schema-unsupported');
  const { integrity, ...body } = payload;
  if (integrity?.algorithm !== 'SHA-256' || (await canonicalHash(body)) !== integrity.canonicalHash)
    return fail('recovery-checksum-mismatch');
  const checked = validateRows(payload.records, payload.scope);
  if (!checked.ok) return checked;
  if (payload.partial !== undefined && !validPartial(payload.partial))
    return fail('repository-backup-envelope-invalid');
  const format = payload.records.find((row) => row.store === 'meta' && row.key[1] === 'format');
  // Every writer of heads and revisions writes the format record in the same
  // transaction (saveRevision, commitMigration). Without it the source format
  // is unknown: fail closed. Only staged migration data may precede it.
  const documentsWritten = payload.records.some(
    (row) => row.store === 'heads' || row.store === 'revisions',
  );
  const formatBlocked =
    format === undefined
      ? documentsWritten
        ? 'repository-format-invalid'
        : ''
      : !validRepositoryFormat(format.value)
        ? 'repository-format-invalid'
        : !formatReadable(format.value)
          ? 'repository-format-newer'
          : '';
  const heads = new Map(
    payload.records
      .filter((row) => row.store === 'heads')
      .map((row) => [JSON.stringify(row.key), row.value]),
  );
  const rows = [];
  for (const row of payload.records) {
    if (!['revisions', 'migration-staging'].includes(row.store)) continue;
    const staged = row.store === 'migration-staging';
    const id = row.key[staged ? 2 : 1];
    if (isReservedDocumentId(id)) continue;
    const head = heads.get(JSON.stringify([row.key[0], id]));
    const current = !staged && head?.revision === row.key[2];
    rows.push({
      row,
      id,
      staged,
      head,
      revision: staged ? 0 : row.key[2],
      kind: staged ? 'staged' : current ? 'current' : 'historical',
    });
  }
  const { offered, limited } = selectCandidates(rows);
  const entries = [];
  for (const { row, id, staged, head, kind } of offered) {
    const record = row.value;
    let reason = formatBlocked;
    let content = { ok: false };
    if (!reason) {
      content = documentContent(record?.content);
      if (
        !isJsonRecord(record) ||
        (!staged && record.scope !== row.key[0]) ||
        record.id !== id ||
        (!staged && record.revision !== row.key[2]) ||
        !content.ok ||
        !isJsonRecord(content.value?.snapshot) ||
        !isJsonRecord(content.value?.metadata)
      )
        reason = 'repository-backup-document-invalid';
      else if ((await canonicalHash(content.value)) !== record.digest)
        reason = 'repository-backup-document-checksum';
      if (!reason && kind === 'current' && head.digest !== record.digest)
        reason = 'repository-backup-document-checksum';
    }
    const name = content.ok ? content.value?.metadata?.name : null;
    const metadata = content.ok ? content.value?.metadata : null;
    entries.push({
      id: JSON.stringify([row.store, row.key]),
      name:
        (typeof name === 'string' && name ? name : id).slice(0, 170) +
        (staged ? '' : ' (r' + row.key[2] + ')'),
      snapshotRaw: !reason ? canonicalStringify(content.value.snapshot) : null,
      // Same provenance contract as the full backup: the router archives it
      // in the restored snapshot and promotes only tags.
      metadataRaw:
        !reason && isJsonRecord(metadata) && Object.keys(metadata).length
          ? canonicalStringify(metadata)
          : null,
      // This is derived locally, never trusted from an archive's status claims.
      blockedReason: reason,
      warnings: ['repository-' + kind + '-copy'],
    });
  }
  return {
    ok: true,
    entries,
    warnings: [
      'repository-archive-scope',
      // The checksum has no key: it detects damage, not origin. An archive of
      // another workspace or build is still only data and is flagged, not blocked.
      ...(isOfflineRepositoryScope(expectedScope) && expectedScope !== payload.scope
        ? ['repository-archive-foreign-scope']
        : []),
      ...(payload.partial ? ['repository-archive-partial'] : []),
      ...(limited ? ['repository-archive-candidates-limited'] : []),
    ],
  };
}
