/** Durable authority boundary of the assessment repository.
 *
 * The repository is published in two halves that must agree: the published
 * manifest in IndexedDB (meta record `[scope, 'migration']`, written by the
 * repository's publishing transaction) and the authority marker in
 * localStorage (ASSESSMENT_STORAGE_AUTHORITY_KEY). The marker survives
 * outside IndexedDB on purpose: an unavailable or deleted database after
 * publication never turns into a silent empty start.
 *
 * Order of a publication (first start, portfolio/portfolio-first-start.js):
 * the unbound marker (`prepared`, no repository identity) is written before
 * any repository access may create the database; the publishing step binds
 * it to the repository identity before `commitMigration` and confirms it
 * (`indexeddb`) afterwards. localStorage persists asynchronously while the
 * IndexedDB commit is durable, so a crash can lose the binding and leave the
 * unbound marker over a published manifest; the inspection below recognises
 * that state and the next first start completes it. A crash within seconds
 * of the very first use can lose the whole marker the same way.
 *
 * No API here rolls authority back. The only removal of a marker is the
 * explicit reset after the browser removed the database
 * (resetLostRepositoryMarker), and only after the database itself proves its
 * absence.
 *
 * Every decision is bound to the build scope. Records of another scope in the
 * shared storage of an origin never lock and never authorize this build.
 */
import { ASSESSMENT_STORAGE_AUTHORITY_KEY } from '../storage-key-policy.js';
import { normalizeStorageNamespaceId } from '../storage-namespace.js';
import { RISKFANT_STORAGE_PARTITION_ID } from '../storage-partition.js';
import { parseRecoveryJson, isJsonRecord } from '../recovery/validation.js';
import { canonicalHashSync, canonicalHash, canonicalStringify } from '../../export/integrity.js';
import {
  assessmentScopeKey,
  ASSESSMENT_DATABASE_NAME,
  ASSESSMENT_DATABASE_VERSION,
} from './assessment-repository.js';
import {
  namesFormerIdentity,
  validMarkerSync,
  validMigrationRecord,
} from './repository-migration.js';
import { createIndexedDbConnection, classifyPersistenceError } from './indexed-db.js';
import { REPOSITORY_IDENTITY_KEY, validRepositoryIdentity } from './repository-identity.js';

export const OFFLINE_ASSESSMENT_PRODUCT = 'riskfant-offline';

/** The repository workspace is always `default`: the storage partition
 * (core/storage-partition.js) already owns the whole database. */
export function offlineAssessmentWorkspace() {
  return 'default';
}

export function offlineAssessmentScope() {
  return {
    mode: 'offline',
    product: OFFLINE_ASSESSMENT_PRODUCT,
    workspace: offlineAssessmentWorkspace(),
  };
}

/** This build's repository scope, cross-checked with the installed storage
 * namespace view (single-writer-bootstrap.js). Without that view, or with a
 * view naming another partition, the result is null: never a fallback to a
 * shared scope.
 */
export function buildRiskfantAssessmentScope({
  runtimeProfileId = globalThis.__RKF_STORAGE_NAMESPACE_ADMIN__?.profileId,
} = {}) {
  if (runtimeProfileId === undefined) return null;
  if (normalizeStorageNamespaceId(runtimeProfileId) !== RISKFANT_STORAGE_PARTITION_ID) return null;
  return offlineAssessmentScope();
}

const digestPattern = /^sha256:[a-f0-9]{64}$/u;
const failure = (reason, details = {}) => ({
  ok: false,
  reason,
  source: 'assessment-storage-authority',
  stage: 'storage-authority',
  ...details,
});
const checked = (record) => {
  if (
    !isJsonRecord(record) ||
    Object.keys(record).length !== 8 ||
    record.schema !== 1 ||
    // 'erased': authority stays IndexedDB after a user-confirmed purge.
    !['prepared', 'indexeddb', 'erased'].includes(record.state) ||
    !isJsonRecord(record.scope) ||
    Object.keys(record.scope).sort().join(',') !== 'mode,product,workspace' ||
    record.scope.mode !== 'offline' ||
    // The intent is written before any repository access may create the
    // database, so a prepared marker may not yet name a repository.
    !(
      (record.state === 'prepared' && record.repositoryId === null) ||
      validRepositoryIdentity({ schema: 1, id: record.repositoryId })
    ) ||
    typeof record.migrationId !== 'string' ||
    !record.migrationId ||
    record.migrationId.length > 512 ||
    /[\u0000-\u001f]/u.test(record.migrationId) ||
    !digestPattern.test(record.sourceDigest) ||
    !digestPattern.test(record.manifestDigest)
  )
    throw new Error('storage-authority-invalid');
  assessmentScopeKey(record.scope);
  if (!Number.isSafeInteger(record.count) || record.count < 0 || record.count > 500)
    throw new Error('storage-authority-invalid');
  return record;
};
const bounded = (raw) => {
  const parsed = parseRecoveryJson(raw, { maxBytes: 16 * 1024 });
  if (!parsed.ok) throw new Error('storage-authority-invalid');
  return parsed.value;
};
function encode(record) {
  checked(record);
  const raw = canonicalStringify({ ...record, checksum: canonicalHashSync(record) });
  bounded(raw);
  return raw;
}
function decode(raw) {
  const value = bounded(raw);
  if (!isJsonRecord(value)) throw new Error('storage-authority-invalid');
  const { checksum, ...record } = value;
  checked(record);
  if (checksum !== canonicalHashSync(record)) throw new Error('storage-authority-checksum');
  return record;
}
function storage(store) {
  const result = store === undefined ? globalThis.localStorage : store;
  if (!result) throw new Error('storage-authority-unavailable');
  return result;
}
function buildScopeKey(scope) {
  try {
    return scope?.mode === 'offline' ? assessmentScopeKey(scope) : null;
  } catch {
    return null;
  }
}

/** Reads the external half of the authority boundary, not startup permission.
 * A missing marker still requires checking whether a repository survived.
 * Never interpret parse/access failures as absence.
 */
export function readOfflineStorageAuthority({ store } = {}) {
  try {
    const raw = storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY);
    if (raw === null) return { ok: true, authority: 'absent', raw: null };
    return { ok: true, authority: 'repository', raw, record: decode(raw) };
  } catch (error) {
    return failure(
      String(error?.message || '').startsWith('storage-authority-')
        ? error.message
        : 'storage-authority-unavailable',
      { error },
    );
  }
}

/** Startup decision. Runs before any application module. The result names
 * the state the caller must honor: `absent` (nothing published yet: the first
 * start publishes the repository) or `indexeddb` (open the repository).
 */
export async function guardOfflineAssessmentStartup(options = {}) {
  const result = readOfflineStorageAuthority(options);
  if (!result.ok) return result;
  return inspectStorageAuthority(options);
}

// Never a start permission: the application may not open the repository.
// Only the first start may continue the interrupted publication (`resumable`).
const resumablePrepared = (intent, migration) =>
  failure('storage-authority-publication-pending', {
    authority: 'undecided',
    marker: 'prepared',
    resumable: true,
    migration,
    raw: intent.raw,
    record: intent.record,
  });

const manifestBody = (record) => ({
  schema: record.schema,
  scope: record.scope,
  migrationId: record.migrationId,
  sourceDigest: record.sourceDigest,
  entries: record.entries,
});

/** Read-only restart decision. It never creates or upgrades a database,
 * acquires a writer or repairs a manifest. It verifies the publication
 * identity, not every domain document; the repository adapter loads and
 * checks the selected revision before the application starts.
 *
 * Without a marker only this scope's manifest counts: an absent database or
 * no manifest of this scope is a first start, an unpublished staging is a
 * first start as well, a published manifest without marker locks.
 */
export async function inspectStorageAuthority({ scope, store, connectionOptions = {} } = {}) {
  const scopeKey = buildScopeKey(scope);
  if (!scopeKey) return failure('storage-authority-scope-required');
  const intent = readOfflineStorageAuthority({ store });
  if (!intent.ok) return intent;
  const record = intent.record;
  if (intent.authority === 'repository' && assessmentScopeKey(record.scope) !== scopeKey)
    return failure('storage-authority-scope-conflict');
  let connection;
  try {
    connection = createIndexedDbConnection({
      ...connectionOptions,
      name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
      version: ASSESSMENT_DATABASE_VERSION,
      allowUpgrade: false,
      upgrade() {},
    });
    const captured = await connection.transaction('meta', 'readonly', (tx, done) => {
      const request = tx.objectStore('meta').get([scopeKey, 'migration']);
      const identity = tx.objectStore('meta').get(REPOSITORY_IDENTITY_KEY);
      let read = 0;
      const complete = () => {
        if (++read === 2) done({ manifest: request.result, identity: identity.result });
      };
      request.onsuccess = complete;
      identity.onsuccess = complete;
    });
    const manifest = captured.manifest;
    const manifestValid =
      manifest !== undefined &&
      validMigrationRecord(manifest, scopeKey) &&
      (await canonicalHash(manifestBody(manifest))) === manifest.digest;
    if (intent.authority === 'absent') {
      if (storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== null)
        return failure('storage-authority-changed');
      // Other scopes in the same database are not this build's data.
      if (manifest === undefined) return { ...intent, repositoryPresent: true, migration: 'none' };
      if (!manifestValid) return failure('storage-authority-manifest-invalid');
      if (manifest.state === 'staging')
        return { ...intent, repositoryPresent: true, migration: 'staging' };
      // The first start may write the marker again when it finds its own publication here
      // (portfolio-first-start.js); for everyone else the start stays locked.
      return failure('storage-authority-marker-missing', {
        repositoryPresent: true,
        ...(validRepositoryIdentity(captured.identity) && manifest.state === 'indexeddb'
          ? {
              published: {
                migrationId: manifest.migrationId,
                sourceDigest: manifest.sourceDigest,
                digest: manifest.digest,
                count: manifest.entries.length,
                entries: manifest.entries.map(({ id, digest }) => ({ id, digest })),
              },
            }
          : {}),
      });
    }
    if (record.state === 'prepared' && record.repositoryId === null) {
      // A repository-less intent is written before the first start may
      // create the database and is bound before publication. Without a
      // published manifest of this scope nothing was published: the first
      // start resumes.
      if (storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
        return failure('storage-authority-changed');
      if (manifest === undefined) return resumablePrepared(intent, 'none');
      if (!manifestValid) return failure('storage-authority-manifest-invalid');
      if (manifest.state === 'staging') return resumablePrepared(intent, 'staging');
      if (
        manifest.migrationId !== record.migrationId ||
        manifest.sourceDigest !== record.sourceDigest ||
        manifest.digest !== record.manifestDigest ||
        manifest.entries.length !== record.count
      )
        return failure('storage-authority-conflict');
      // Published under the intent (the binding was lost, e.g. in a crash
      // before localStorage persisted it): the repository is the authority.
      // The resumed first start binds and confirms the marker; staging the
      // same plan again over the published manifest writes nothing.
      return resumablePrepared(intent, 'indexeddb');
    }
    if (!validRepositoryIdentity(captured.identity) || captured.identity.id !== record.repositoryId)
      return failure('storage-authority-repository-changed');
    if (!manifestValid) return failure('storage-authority-manifest-invalid');
    if (record.state === 'prepared' && manifest.state === 'staging') {
      // A bound prepared marker over an unpublished staging of this scope
      // resumes. Publication flips the manifest atomically, so nothing was
      // published.
      if (storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
        return failure('storage-authority-changed');
      return resumablePrepared(intent, 'staging');
    }
    const exact =
      manifest.migrationId === record.migrationId &&
      manifest.sourceDigest === record.sourceDigest &&
      manifest.digest === record.manifestDigest &&
      manifest.entries.length === record.count;
    // A confirmed delete rewrote the published manifest; until the
    // marker carries the new identity it names the one kept in `markerSync`.
    // Only a marker past the confirmation (`indexeddb`, `erased`) qualifies.
    const syncing =
      !exact &&
      record.state !== 'prepared' &&
      manifest.state === 'indexeddb' &&
      validMarkerSync(manifest.markerSync) &&
      manifest.markerSync.migrationId === record.migrationId &&
      manifest.markerSync.sourceDigest === record.sourceDigest &&
      // Second barrier of the chain rule: a markerSync that
      // records digest and count of its identity matches only that marker.
      (manifest.markerSync.manifestDigest === undefined ||
        manifest.markerSync.manifestDigest === record.manifestDigest) &&
      (manifest.markerSync.count === undefined || manifest.markerSync.count === record.count);
    // The same after the confirmation, when a crash brought back an earlier marker.
    const fellBack =
      !exact &&
      !syncing &&
      record.state !== 'prepared' &&
      (await namesFormerIdentity(manifest, record));
    if (!exact && !syncing && !fellBack) return failure('storage-authority-conflict');
    if (storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
      return failure('storage-authority-changed');
    if (manifest.state !== 'indexeddb')
      // A confirmed marker over an unpublished staging never resumes (the
      // bound prepared case returned above).
      return failure('storage-authority-migration-pending', { authority: 'undecided' });
    return {
      ok: true,
      authority: 'indexeddb',
      state: record.state,
      markerNeedsConfirmation: record.state === 'prepared',
      // The marker still names the identity before a manifest rewrite.
      markerSyncPending: syncing || fellBack,
      scope: record.scope,
      migrationId: record.migrationId,
      manifestDigest: record.manifestDigest,
    };
  } catch (error) {
    if (intent.authority === 'absent' && classifyPersistenceError(error) === 'database-missing') {
      // The no-upgrade opener observed oldVersion 0 (or no listed database)
      // and aborted creation. Unsupported/denied/blocked/timed-out/older/newer
      // are NOT absence.
      const current = readOfflineStorageAuthority({ store });
      if (!current.ok) return current;
      if (current.raw !== null) return failure('storage-authority-changed');
      return { ...current, repositoryAbsent: true };
    }
    if (
      intent.authority === 'repository' &&
      record.state === 'prepared' &&
      record.repositoryId === null &&
      classifyPersistenceError(error) === 'database-missing'
    ) {
      // No database: nothing can be published, the first start resumes. A
      // bound marker with a lost database stays locked (the publication may
      // have happened).
      if (storage(store).getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
        return failure('storage-authority-changed');
      return { ...resumablePrepared(intent, 'none'), repositoryAbsent: true };
    }
    if (
      intent.authority === 'repository' &&
      record.repositoryId !== null &&
      classifyPersistenceError(error) === 'database-missing'
    ) {
      // A bound marker whose database is gone: the browser removed the
      // repository (site data cleared, storage evicted) and kept localStorage.
      // The start stays locked (never a silent empty start), but
      // with its own reason: nothing is left to rescue, and the explicit reset
      // (resetLostRepositoryMarker) re-verifies the absence before it removes
      // the marker.
      return failure('storage-authority-repository-missing', {
        cause: 'database-missing',
        repositoryMissing: true,
        scope,
      });
    }
    // Unsupported, denied, blocked, timed-out or foreign-version databases
    // say nothing about the content: the start stays locked.
    return failure('storage-authority-repository-unavailable', {
      cause: classifyPersistenceError(error),
      error,
    });
  } finally {
    connection?.close();
  }
}

/** First durable step of a publication, before any repository access may
 * create the database: the prepared marker of this plan without a repository
 * identity, written with read-back. The plan is the in-memory capability of
 * `prepareMigration` (no database access). `expectedRaw` is the marker the
 * caller inspected immediately before (null, or the unbound intent of an
 * interrupted first start); any other value is a conflict. A marker bound to
 * a repository identity is never replaced by an unbound intent
 * (`storage-authority-intent-bound`): the binding may stand for a
 * publication. A bound marker is continued only by commitStorageAuthority.
 */
export function writeStorageAuthorityIntent({
  repository,
  plan,
  scope,
  store,
  assertOwnership,
  expectedRaw = null,
} = {}) {
  try {
    const approved = repository?.inspectMigrationPlan?.(plan);
    if (approved?.ok !== true) return failure('storage-authority-plan-required');
    const scopeCopy = bounded(scope);
    if (approved.scope !== assessmentScopeKey(scopeCopy))
      return failure('storage-authority-scope-conflict');
    const raw = encode({
      schema: 1,
      state: 'prepared',
      scope: scopeCopy,
      repositoryId: null,
      migrationId: approved.migrationId,
      sourceDigest: approved.sourceDigest,
      manifestDigest: approved.digest,
      count: approved.count,
    });
    const target = storage(store);
    const owns = () => {
      const result = typeof assertOwnership === 'function' ? assertOwnership() : null;
      return result?.ok === true;
    };
    if (!owns()) return failure('storage-authority-writer-required');
    const current = target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY);
    if (current === raw) return { ok: true, raw, unchanged: true };
    if (current !== expectedRaw) return failure('storage-authority-changed');
    if (expectedRaw !== null) {
      // Only an unbound, unpublished intent of this scope may be replaced.
      const previous = decode(expectedRaw);
      if (
        previous.state !== 'prepared' ||
        assessmentScopeKey(previous.scope) !== assessmentScopeKey(scopeCopy)
      )
        return failure('storage-authority-conflict');
      if (previous.repositoryId !== null) return failure('storage-authority-intent-bound');
    }
    target.setItem(ASSESSMENT_STORAGE_AUTHORITY_KEY, raw);
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== raw)
      return failure('storage-authority-readback-failed');
    return { ok: true, raw };
  } catch (error) {
    return failure(
      String(error?.message || '').startsWith('storage-authority-')
        ? error.message
        : 'storage-authority-intent-failed',
      { error, cause: classifyPersistenceError(error) },
    );
  }
}

/** Name of the scratch store that fails a version change whose abort()
 * threw; created only inside that upgrade transaction and rolled back with it. */
const VERSION_CHANGE_ABORT_STORE = 'rkf-version-change-abort';

/** Tries to fail the upgrade transaction of `request`: a second add under
 * the same key fails a request without an error handler, and an engine then
 * aborts the transaction, which rolls the version change back together with
 * the scratch store. Never a deleteDatabase: a delete request cannot be
 * withdrawn and could hit a database that another page upgrades in the
 * meantime.
 * Scope: in a specification-conformant engine
 * abort() throws only when the transaction is already committing or
 * finished, and then createObjectStore throws as well, so this helper only
 * acts in engines or polyfills that let abort() throw outside that case. It
 * is defence in depth, not the guarantee. The guarantee is the answer
 * 'storage-failed' (never absence); the remaining case, a database at the
 * repository version without its stores, is a lock reason for the mandatory
 * schema check of boot and rescue (objectStoreNames against the expected
 * list). */
function failVersionChange(request) {
  try {
    const scratch = request.result.createObjectStore(VERSION_CHANGE_ABORT_STORE);
    scratch.add(0, 0);
    scratch.add(0, 0);
  } catch {
    // Not active any more: nothing further is possible here.
  }
}

/** Opens the database directly, without enumeration, and aborts the
 * version change of a missing database before anything is created (Chromium
 * and Gecko create nothing; WebKit may keep an empty version-0 entry, which
 * every later inspection still classifies as `database-missing`). Returns
 * 'missing' only when the engine itself reports version 0; 'present' when the
 * database opens or reports another version; any other outcome is the
 * classified cause (never absence). If abort() throws, the answer is
 * 'storage-failed' at once and failing the version change is attempted
 * (failVersionChange, defence in depth); nothing is ever deleted.
 */
export function confirmDatabaseAbsent({
  name = ASSESSMENT_DATABASE_NAME,
  version = ASSESSMENT_DATABASE_VERSION,
  factory = () => globalThis.indexedDB,
  timeoutMs = 10_000,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let absent = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => settle('open-timeout'), timeoutMs || 10_000);
    let request;
    try {
      const idb = (factory || (() => globalThis.indexedDB))();
      if (!idb || typeof idb.open !== 'function') {
        settle('unsupported');
        return;
      }
      request = idb.open(name, version);
    } catch (error) {
      // A test double may report absence through its classified error.
      const cause = classifyPersistenceError(error);
      settle(cause === 'database-missing' ? 'missing' : cause);
      return;
    }
    request.onupgradeneeded = (event) => {
      absent = event.oldVersion === 0;
      try {
        request.transaction.abort();
      } catch {
        // Never absence, and never a database left at the repository version
        // without its stores: the version change is failed instead.
        settle('storage-failed');
        failVersionChange(request);
        return;
      }
      if (!absent) settle('present');
    };
    request.onsuccess = () => {
      try {
        request.result.close();
      } catch {
        // Closing is best effort; the database exists.
      }
      settle('present');
    };
    request.onerror = (event) => {
      event?.preventDefault?.();
      if (absent) settle('missing');
      else {
        const cause = classifyPersistenceError(request.error);
        settle(cause === 'schema-newer' ? 'present' : cause);
      }
    };
    request.onblocked = () => settle('upgrade-blocked');
  });
}

/** Explicit user action on the lock screen after the repository was lost: the
 * marker is bound to a repository (`repositoryId` set) of this build's scope,
 * but the browser removed the database and kept localStorage (site data
 * cleared, storage evicted). Nothing of the repository is left that the lock
 * could protect, so the user may acknowledge the loss and start over. Removes
 * only the marker, and only while
 * - the marker is bound and belongs to this scope,
 * - the no-upgrade opener reports `database-missing` AND a direct open sees
 *   version 0 (`confirmDatabaseAbsent`; any other answer refuses with
 *   `storage-authority-reset-unverified`, an existing database with
 *   `storage-authority-reset-repository-present`), and
 * - this tab owns the single-writer capability; ownership check, raw
 *   comparison and removal run without an await in between, followed by a
 *   read-back.
 * The next start then publishes a new, empty repository (first start).
 */
export async function resetLostRepositoryMarker({
  scope,
  store,
  assertOwnership,
  connectionOptions = {},
} = {}) {
  const scopeKey = buildScopeKey(scope);
  if (!scopeKey) return failure('storage-authority-scope-required');
  const intent = readOfflineStorageAuthority({ store });
  if (!intent.ok) return intent;
  const record = intent.record;
  if (intent.authority !== 'repository' || record.repositoryId === null)
    return failure('storage-authority-reset-not-applicable');
  if (assessmentScopeKey(record.scope) !== scopeKey)
    return failure('storage-authority-scope-conflict');
  let connection;
  try {
    connection = createIndexedDbConnection({
      ...connectionOptions,
      name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
      version: ASSESSMENT_DATABASE_VERSION,
      allowUpgrade: false,
      upgrade() {},
    });
    await connection.transaction('meta', 'readonly', (tx, done) => done(true));
    return failure('storage-authority-reset-repository-present');
  } catch (error) {
    const cause = classifyPersistenceError(error);
    if (cause !== 'database-missing')
      return failure('storage-authority-reset-unverified', { cause });
  } finally {
    connection?.close();
  }
  const absence = await confirmDatabaseAbsent({
    name: connectionOptions.name || ASSESSMENT_DATABASE_NAME,
    version: ASSESSMENT_DATABASE_VERSION,
    factory: connectionOptions.factory,
    timeoutMs: connectionOptions.timeoutMs,
  });
  if (absence !== 'missing')
    return failure(
      absence === 'present'
        ? 'storage-authority-reset-repository-present'
        : 'storage-authority-reset-unverified',
      { cause: absence },
    );
  try {
    const result = typeof assertOwnership === 'function' ? assertOwnership() : null;
    if (result?.ok !== true) return failure('storage-authority-writer-required');
    const target = storage(store);
    // No await between the ownership check, the comparison and the removal.
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
      return failure('storage-authority-changed');
    target.removeItem(ASSESSMENT_STORAGE_AUTHORITY_KEY);
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== null)
      return failure('storage-authority-readback-failed');
    return { ok: true, reset: true, repositoryId: record.repositoryId };
  } catch (error) {
    return failure('storage-authority-reset-failed', {
      error,
      cause: classifyPersistenceError(error),
    });
  }
}

/** Publish the already staged plan only after a durable external intent.
 * Callbacks are trusted capabilities of the caller, not data read from an
 * import; both checks are synchronous and must return true. A failure leaves
 * the exact marker for explicit restart or recovery; it is never erased merely
 * because a repository commit or its read-back could not be confirmed.
 *
 * `boundRaw`: a prepared marker of this scope already bound to this
 * repository identity by an interrupted publication. The caller must have
 * staged the plan in the same run. The marker is re-bound from bound to
 * bound, never through an unbound intent.
 */
export async function commitStorageAuthority({
  repository,
  plan,
  scope,
  store,
  assertOwnership,
  assertQuiescent,
  boundRaw = null,
} = {}) {
  let commitAttempted = false;
  let published = false;
  try {
    // Reject cloned/foreign plans BEFORE creating an external marker. A public
    // digest is a description, not the repository's in-memory plan capability.
    const approved = repository?.inspectMigrationPlan?.(plan);
    if (approved?.ok !== true) return failure('storage-authority-plan-required');
    const identity = await repository.getRepositoryIdentity?.();
    if (identity?.ok !== true || !validRepositoryIdentity({ schema: 1, id: identity.id }))
      return failure('storage-authority-repository-identity-required');
    const scopeCopy = bounded(scope);
    const record = checked({
      schema: 1,
      state: 'prepared',
      scope: scopeCopy,
      repositoryId: identity.id,
      migrationId: approved.migrationId,
      sourceDigest: approved.sourceDigest,
      manifestDigest: approved.digest,
      count: approved.count,
    });
    if (approved.scope !== assessmentScopeKey(scopeCopy))
      return failure('storage-authority-scope-conflict');
    if (typeof repository?.commitMigration !== 'function')
      return failure('storage-authority-repository-required');
    const preparedRaw = encode(record);
    const confirmedRaw = encode({ ...record, state: 'indexeddb' });
    // The repository-less intent of the same migration (
    // writeStorageAuthorityIntent) is bound to the repository identity here.
    const intentRaw = encode({ ...record, repositoryId: null });
    let rebindRaw = null;
    if (boundRaw !== null && boundRaw !== preparedRaw) {
      const bound = decode(boundRaw);
      if (
        bound.state !== 'prepared' ||
        bound.repositoryId !== identity.id ||
        assessmentScopeKey(bound.scope) !== assessmentScopeKey(scopeCopy)
      )
        return failure('storage-authority-conflict');
      rebindRaw = boundRaw;
    }
    const target = storage(store);
    const owns = () => {
      const result = typeof assertOwnership === 'function' ? assertOwnership() : null;
      if (result && typeof result.then === 'function') void Promise.resolve(result).catch(() => {});
      return result?.ok === true;
    };
    const syncCheck = (check) => {
      const result = typeof check === 'function' ? check() : false;
      if (result && typeof result.then === 'function') void Promise.resolve(result).catch(() => {});
      return result === true;
    };
    const writer = () => owns() && syncCheck(assertQuiescent);
    if (!writer()) return failure('storage-authority-writer-required');
    const initial = target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY);
    const replaceable = initial === null || initial === intentRaw || initial === rebindRaw;
    if (!replaceable && initial !== preparedRaw && initial !== confirmedRaw)
      return failure('storage-authority-conflict');
    if (replaceable) {
      // No await may separate ownership/baseline validation and this write.
      if (!writer() || target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== initial)
        return failure('storage-authority-changed');
      target.setItem(ASSESSMENT_STORAGE_AUTHORITY_KEY, preparedRaw);
    }
    const expected = initial === confirmedRaw ? confirmedRaw : preparedRaw;
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== expected)
      return failure('storage-authority-readback-failed');
    commitAttempted = true;
    const result = await repository.commitMigration(plan, {
      // The repository calls this inside its publishing transaction.
      sourceUnchanged: () =>
        writer() && target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) === expected,
    });
    if (result?.ok !== true || result.state !== 'indexeddb' || result.verified !== true)
      return failure('storage-authority-commit-unconfirmed', {
        details: result,
        committed: result?.committed === true ? true : null,
        authority: result?.authority === 'indexeddb' ? 'indexeddb' : 'undecided',
      });
    published = true;
    if (!writer() || target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== expected)
      return failure('storage-authority-changed', { committed: true, authority: 'indexeddb' });
    if (expected !== confirmedRaw) target.setItem(ASSESSMENT_STORAGE_AUTHORITY_KEY, confirmedRaw);
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== confirmedRaw)
      return failure('storage-authority-readback-failed', {
        committed: true,
        authority: 'indexeddb',
      });
    return { ...result, authority: 'indexeddb', restartRequired: true };
  } catch (error) {
    return failure('storage-authority-publish-failed', {
      error,
      cause: classifyPersistenceError(error),
      commitAttempted,
      committed: published ? true : null,
      authority: published ? 'indexeddb' : 'undecided',
    });
  }
}

/** Identity fields of a rewritten manifest for the marker, or null. */
function rewrittenIdentity(manifest) {
  if (
    !isJsonRecord(manifest) ||
    typeof manifest.migrationId !== 'string' ||
    !digestPattern.test(manifest.sourceDigest) ||
    !digestPattern.test(manifest.digest) ||
    !Number.isSafeInteger(manifest.count) ||
    !isJsonRecord(manifest.previous) ||
    typeof manifest.previous.migrationId !== 'string' ||
    !digestPattern.test(manifest.previous.sourceDigest)
  )
    return null;
  return {
    migrationId: manifest.migrationId,
    sourceDigest: manifest.sourceDigest,
    manifestDigest: manifest.digest,
    count: manifest.count,
    previous: manifest.previous,
  };
}

/**
 * Rewrite the external marker: `state` and, after a rewritten manifest
 * (`manifest` = `{ migrationId, sourceDigest, digest, count, previous }` of
 * commitBatch/purgeScope), the identity fields. The marker must name either
 * the previous identity (normal case) or already the new one (retry). The
 * marker is never removed.
 */
function rewriteOfflineStorageMarker({ scope, store, state, manifest }) {
  try {
    const scopeKey = buildScopeKey(scope);
    if (!scopeKey) return failure('storage-authority-scope-required');
    const intent = readOfflineStorageAuthority({ store });
    if (!intent.ok) return intent;
    if (intent.authority !== 'repository') return failure('storage-authority-marker-missing');
    if (assessmentScopeKey(intent.record.scope) !== scopeKey)
      return failure('storage-authority-scope-conflict');
    if (intent.record.state === 'prepared') return failure('storage-authority-migration-pending');
    let next = { ...intent.record, state: state || intent.record.state };
    if (manifest !== undefined && manifest !== null) {
      const identity = rewrittenIdentity(manifest);
      if (!identity) return failure('storage-authority-manifest-invalid');
      const current = intent.record;
      const alreadyNew =
        current.migrationId === identity.migrationId &&
        current.sourceDigest === identity.sourceDigest &&
        current.manifestDigest === identity.manifestDigest &&
        current.count === identity.count;
      // Named like the startup guard checks it: digest and count as well,
      // when the previous identity records them.
      const named =
        current.migrationId === identity.previous.migrationId &&
        current.sourceDigest === identity.previous.sourceDigest &&
        (identity.previous.manifestDigest === undefined ||
          current.manifestDigest === identity.previous.manifestDigest) &&
        (identity.previous.count === undefined || current.count === identity.previous.count);
      if (!alreadyNew && !named) return failure('storage-authority-conflict');
      next = {
        ...next,
        migrationId: identity.migrationId,
        sourceDigest: identity.sourceDigest,
        manifestDigest: identity.manifestDigest,
        count: identity.count,
      };
    }
    const raw = encode(next);
    const target = storage(store);
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== intent.raw)
      return failure('storage-authority-changed');
    if (intent.raw !== raw) target.setItem(ASSESSMENT_STORAGE_AUTHORITY_KEY, raw);
    if (target.getItem(ASSESSMENT_STORAGE_AUTHORITY_KEY) !== raw)
      return failure('storage-authority-readback-failed');
    return { ok: true, state: next.state };
  } catch (error) {
    return failure('storage-authority-unavailable', { error });
  }
}

/** Record a user-confirmed purge on the external marker: the
 * published authority of this scope moves from `indexeddb` to `erased`. The
 * marker is never removed. With `manifest` (purgeScope result) the
 * identity fields follow the rewritten manifest, which names no document.
 * Call only after the repository purge of the same scope completed.
 */
export function markOfflineStorageErased({ scope, store, manifest } = {}) {
  return rewriteOfflineStorageMarker({ scope, store, state: 'erased', manifest });
}

/**
 * Identity the external marker of `scope` names right now (
 * reset liveness), read only: `{ migrationId, sourceDigest, manifestDigest,
 * count, state }`, or null when the marker is absent, unreadable, belongs to
 * another scope or the Web Storage cannot be read.
 */
export function readOfflineStorageMarkerIdentity({ scope, store } = {}) {
  const scopeKey = buildScopeKey(scope);
  if (!scopeKey) return null;
  const intent = readOfflineStorageAuthority({ store });
  if (!intent.ok || intent.authority !== 'repository') return null;
  try {
    if (assessmentScopeKey(intent.record.scope) !== scopeKey) return null;
  } catch {
    return null;
  }
  return {
    migrationId: intent.record.migrationId,
    sourceDigest: intent.record.sourceDigest,
    manifestDigest: intent.record.manifestDigest,
    count: intent.record.count,
    state: intent.record.state,
  };
}

/**
 * After a confirmed single delete: the marker takes the identity
 * of the rewritten manifest (commitBatch `migration`). Afterwards the
 * repository drops its pending `markerSync` (confirmMigrationMarker).
 */
export function syncOfflineStorageMarker({ scope, store, manifest } = {}) {
  if (!manifest) return failure('storage-authority-manifest-invalid');
  return rewriteOfflineStorageMarker({ scope, store, manifest });
}
