/** Read-only, consistent capture of the assessment repository for the
 * recovery screen and the raw backup. Never opens or upgrades an absent or
 * newer database, obtains a writer or clears a marker.
 *
 * Only the rescuing build's own offline scope is read, selected by primary-key
 * range before any value is read. Records of other scopes in the shared
 * file:// storage are neither read nor exported, and a damaged foreign record
 * cannot block this rescue.
 *
 * The capture degrades instead of failing: records are read by priority
 * (format and migration records, heads, current and staged copies, protected
 * originals, checkpoints, then older revisions, newest first). A damaged own
 * record or one beyond the archive budget is left out and named in the
 * archive's 'partial' summary; `missing` of the result lists the assessments
 * whose current revision is not in the archive. Only open, transaction and
 * quota failures end the rescue.
 */
import { createIndexedDbConnection, classifyPersistenceError } from './indexed-db.js';
import {
  ASSESSMENT_DATABASE_NAME,
  ASSESSMENT_DATABASE_VERSION,
  assessmentScopeKey,
} from './assessment-repository.js';
import { payloadTimeoutMs } from './repository-connection.js';
import {
  REPOSITORY_RESCUE_STORES,
  REPOSITORY_BACKUP_LIMITS,
  offlineRepositoryRecordKey,
  repositoryRescueRowProblem,
  buildOfflineRepositoryBackup,
} from '../recovery/repository-backup-format.js';
import { parseRecoveryJson, isJsonRecord } from '../recovery/validation.js';
import { isReservedDocumentId } from './repository-format.js';

// Room for the archive envelope and the partial summary.
const ENVELOPE_RESERVE_BYTES = 512 * 1024;
const ENVELOPE_RESERVE_NODES = 8 * 1024;
const PROTECTED_ORIGINAL = 1;

function ownScopeKey(scope) {
  try {
    return scope?.mode === 'offline' ? assessmentScopeKey(scope) : null;
  } catch {
    return null;
  }
}

/** Priority tier of one revision/staging key, given the captured heads. */
function tier(item, heads) {
  if (item.store === 'meta') return 0;
  if (item.store === 'heads') return 1;
  if (item.store === 'migration-staging') return 2;
  const head = heads.get(item.key[1]);
  if (head?.revision === item.key[2]) return 2;
  if (item.key[2] === PROTECTED_ORIGINAL) return 3;
  if (Array.isArray(head?.checkpoints) && head.checkpoints.includes(item.key[2])) return 4;
  return 5;
}

/** Ids of the assessments whose current revision was not captured. */
function missingAssessments({ rows, ids, heads }) {
  const captured = new Set(
    rows.filter((row) => row.store === 'revisions').map((row) => JSON.stringify(row.key.slice(1))),
  );
  return [...ids].filter(
    (id) => !captured.has(JSON.stringify([id, heads.get(id)?.revision ?? null])),
  );
}

export async function exportOfflineRepositoryRescue({
  scope,
  connectionOptions = {},
  appVersion,
  maxBytes = REPOSITORY_BACKUP_LIMITS.fileBytes,
} = {}) {
  const scopeKey = ownScopeKey(scope);
  if (!scopeKey) return { ok: false, reason: 'repository-backup-scope-required' };
  // Tests may lower the budget; nothing may raise it above the archive limit.
  const byteBudget =
    Math.min(
      Number.isSafeInteger(maxBytes) && maxBytes > 0
        ? maxBytes
        : REPOSITORY_BACKUP_LIMITS.fileBytes,
      REPOSITORY_BACKUP_LIMITS.fileBytes,
    ) - ENVELOPE_RESERVE_BYTES;
  const nodeBudget = REPOSITORY_BACKUP_LIMITS.nodes - ENVELOPE_RESERVE_NODES;
  const connection = createIndexedDbConnection({
    timeoutMs: payloadTimeoutMs(REPOSITORY_BACKUP_LIMITS.fileBytes),
    ...connectionOptions,
    name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
    version: ASSESSMENT_DATABASE_VERSION,
    allowUpgrade: false,
    upgrade() {},
  });
  try {
    const db = await connection.open();
    if (REPOSITORY_RESCUE_STORES.some((name) => !db.objectStoreNames.contains(name)))
      return { ok: false, reason: 'repository-backup-schema-unsupported' };
    let capturedError;
    let captured;
    try {
      captured = await connection.transaction(REPOSITORY_RESCUE_STORES, 'readonly', (tx, done) => {
        const rows = [];
        const omitted = [];
        const heads = new Map();
        let bytes = 0;
        let nodes = 0;
        const guard = (action) => () => {
          try {
            action();
          } catch (error) {
            capturedError = error;
            tx.abort();
          }
        };
        const omit = (item, reason) => omitted.push({ store: item.store, key: item.key, reason });
        const accept = (item, value) => {
          const parsed = parseRecoveryJson(
            { store: item.store, key: item.key, value },
            { maxBytes: REPOSITORY_BACKUP_LIMITS.fileBytes, limits: REPOSITORY_BACKUP_LIMITS },
          );
          if (!parsed.ok) return omit(item, parsed.reason);
          const problem = repositoryRescueRowProblem(parsed.value, scopeKey);
          if (problem) return omit(item, problem);
          if (bytes + parsed.bytes + 1 > byteBudget || nodes + parsed.nodes > nodeBudget)
            return omit(item, 'repository-backup-size-limit');
          bytes += parsed.bytes + 1;
          nodes += parsed.nodes;
          rows.push(parsed.value);
          if (item.store === 'heads' && isJsonRecord(parsed.value.value))
            heads.set(item.key[1], parsed.value.value);
        };
        // One value at a time keeps memory bounded by the archive budget.
        const read = (queue, then) => {
          const next = guard(() => {
            let item;
            while ((item = queue.shift())) {
              if (rows.length < REPOSITORY_BACKUP_LIMITS.records) break;
              omit(item, 'repository-backup-record-limit');
            }
            if (!item) {
              then();
              return;
            }
            const request = tx.objectStore(item.store).get(item.key);
            request.onsuccess = guard(() => {
              accept(item, request.result);
              next();
            });
          });
          next();
        };
        const range = IDBKeyRange.bound([scopeKey], [scopeKey, []]);
        const selected = [];
        let scanned = 0;
        for (const store of REPOSITORY_RESCUE_STORES) {
          const request = tx.objectStore(store).getAllKeys(range);
          request.onsuccess = guard(() => {
            for (const key of request.result) {
              const selection = offlineRepositoryRecordKey(store, key);
              if (selection === true) selected.push({ store, key });
              else if (selection === false) omit({ store, key }, 'repository-backup-key-invalid');
              // null: own lease, receipts or other internal records, never archived.
            }
            if (++scanned !== REPOSITORY_RESCUE_STORES.length) return;
            const first = selected.filter((item) => tier(item, heads) <= 1);
            read(first, () => {
              const rest = selected
                .filter((item) => item.store !== 'meta' && item.store !== 'heads')
                .map((item, index) => ({ item, index, rank: tier(item, heads) }))
                .sort(
                  (a, b) =>
                    a.rank - b.rank ||
                    (a.rank >= 4 ? b.item.key[2] - a.item.key[2] : 0) ||
                    a.index - b.index,
                )
                .map(({ item }) => item);
              const ids = new Set(
                selected
                  .filter(({ store, key }) => store === 'heads' && !isReservedDocumentId(key[1]))
                  .map(({ key }) => key[1]),
              );
              read(rest, () => done({ rows, omitted, ids, heads }));
            });
          });
        }
      });
    } catch (error) {
      throw capturedError || error;
    }
    if (!captured.rows.length)
      return {
        ok: false,
        reason: captured.omitted.length ? captured.omitted[0].reason : 'repository-backup-empty',
      };
    const built = await buildOfflineRepositoryBackup(captured.rows, {
      scope: scopeKey,
      omitted: captured.omitted,
      appVersion,
    });
    return built.ok ? { ...built, missing: missingAssessments(captured) } : built;
  } catch (error) {
    return { ok: false, reason: classifyPersistenceError(error) };
  } finally {
    connection.close();
  }
}
