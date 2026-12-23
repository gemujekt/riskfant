/**
 * @file src/portfolio/portfolio-first-start.js
 * @module portfolio/portfolio-first-start
 *
 * First start: publishes an empty portfolio repository before the portfolio
 * boot binds it. Runs in the bootstrap before any application module and
 * does nothing when the repository of this scope is already published.
 *
 * The repository is the only storage of assessments. Its publication has two
 * halves that must agree (see core/persistence/storage-authority.js): the
 * published manifest in IndexedDB and the authority marker in localStorage.
 * The first start writes them in the order that survives a crash at any
 * point:
 * 1. plan of the empty portfolio (one empty registry document); the plan is
 *    deterministic, so a repeated first start produces the same identity;
 * 2. the unbound marker (`prepared`, no repository identity) with read-back;
 * 3. the writer lease, the staged registry document and the single
 *    publishing transaction, which binds the marker to the repository
 *    identity and confirms it (`indexeddb`).
 * An interrupted first start leaves an unbound or bound `prepared` marker;
 * the next start inspects it and completes the same plan. The same holds when
 * a crash lost the marker as a whole: the browser writes localStorage to disk
 * later than IndexedDB. The marker is written again only over exactly this
 * plan's publication, while localStorage holds no assessment data and nobody
 * else had the single writer. Every other state
 * (a published repository without a marker, a conflicting marker, an
 * unreadable database) is a storage-authority failure for the lock screen.
 */

import { canonicalHash } from '../export/integrity.js';
import { createAssessmentRepository } from '../core/persistence/assessment-repository.js';
import { isAssessmentStorageKey } from '../core/storage-key-policy.js';
import { logicalStorageKey } from '../core/storage-namespace.js';
import { RISKFANT_STORAGE_PARTITION_ID } from '../core/storage-partition.js';
import { REPOSITORY_LEASE_MS } from '../core/persistence/repository-connection.js';
import { classifyPersistenceError } from '../core/persistence/indexed-db.js';
import {
  commitStorageAuthority,
  inspectStorageAuthority,
  writeStorageAuthorityIntent,
} from '../core/persistence/storage-authority.js';
import {
  PORTFOLIO_REGISTRY_DOCUMENT_ID,
  portfolioRepositoryContract,
} from './portfolio-repository-documents.js';
import { buildPortfolioScope } from './portfolio-indexeddb-boot.js';

const SOURCE = 'assessment-storage-authority';
const WRITER_POLL_MS = 500;

function failure(reason, details = {}) {
  return {
    ok: false,
    source: SOURCE,
    stage: 'first-start',
    reason,
    dataPreserved: true,
    ...details,
  };
}

/** localStorage holds nothing of an assessment: its last seconds were lost, not only the marker. */
function withoutAssessmentData(store) {
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    // With or without the namespace view of the bootstrap: the key of this application's partition.
    if (isAssessmentStorageKey(logicalStorageKey(RISKFANT_STORAGE_PARTITION_ID, key) || key))
      return false;
  }
  return true;
}

function newWriterId() {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function')
      return `first-start-${globalThis.crypto.randomUUID()}`;
  } catch {
    // Fall back below.
  }
  return `first-start-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Documents of an empty portfolio: the registry without projects. */
export const EMPTY_PORTFOLIO_ENTRIES = Object.freeze([
  Object.freeze({ id: PORTFOLIO_REGISTRY_DOCUMENT_ID, snapshot: {}, metadata: {} }),
]);

/** The application has not started in this page: no writer can interfere. */
function quiescent(scope = globalThis) {
  return (
    scope.__RKF_APP_BOOTED__ !== true &&
    typeof scope.__RKF_FLUSH_ANALYSIS_AUTOSAVE__ !== 'function' &&
    scope.__RKF_ASSESSMENT_STORE_BOOT__ === undefined
  );
}

async function acquireWriter(repository, { now, waitMs }) {
  const deadline = now() + waitMs;
  for (;;) {
    const result = await repository.acquireWriter();
    if (result?.ok) return result;
    if (result?.reason !== 'writer-conflict' || now() >= deadline) return result;
    await new Promise((resolve) => setTimeout(resolve, WRITER_POLL_MS));
  }
}

/**
 * Make sure the repository of this build's scope is published. Returns
 * `{ ok: true, created: boolean }` or a storage-authority failure.
 */
export async function ensurePortfolioRepository({
  scope = buildPortfolioScope(),
  store = globalThis.localStorage,
  assertOwnership = () => globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.(),
  connectionOptions,
  now = () => Date.now(),
  writerWaitMs = REPOSITORY_LEASE_MS + 1_000,
} = {}) {
  if (!scope) return failure('storage-authority-scope-required');
  let state;
  try {
    state = await inspectStorageAuthority({
      scope,
      store,
      ...(connectionOptions ? { connectionOptions } : {}),
    });
  } catch (error) {
    return failure('storage-authority-inspection-failed', { cause: classifyPersistenceError(error) });
  }
  if (state?.ok === true && state.authority === 'indexeddb') return { ok: true, created: false };
  // Without a marker only an absent database or a database without a
  // manifest of this scope is a first start; a resumable `prepared` marker
  // continues an interrupted first start.
  const fresh =
    state?.ok === true &&
    state.authority === 'absent' &&
    (state.repositoryAbsent === true || state.migration === 'none' || state.migration === 'staging');
  const resumed = state?.ok !== true && state?.resumable === true;
  const lost =
    state?.reason === 'storage-authority-marker-missing' &&
    state.published !== undefined &&
    assertOwnership()?.vacant === true &&
    withoutAssessmentData(store);
  if (!fresh && !resumed && !lost)
    return { ...state, source: SOURCE, stage: state?.stage || 'first-start' };
  if (assertOwnership()?.ok !== true) return failure('storage-authority-writer-required');
  const bound = resumed && state.record?.repositoryId != null;

  let repository;
  try {
    repository = createAssessmentRepository({
      scope,
      writerId: newWriterId(),
      ...portfolioRepositoryContract(),
      // Only the first start creates the database.
      allowUpgrade: true,
      ...(connectionOptions ? { connectionOptions } : {}),
    });
  } catch (error) {
    return failure('storage-authority-repository-unavailable', {
      cause: classifyPersistenceError(error),
    });
  }
  let writerHeld = false;
  try {
    const sourceDigest = await canonicalHash({});
    const prepared = await repository.prepareMigration({
      sourceDigest,
      entries: EMPTY_PORTFOLIO_ENTRIES.map((entry) => ({ ...entry })),
    });
    if (!prepared.ok)
      return failure('storage-authority-repository-unavailable', { cause: prepared.reason });
    const plan = prepared.plan;
    if (resumed && state.record?.migrationId !== plan.migrationId)
      return failure('storage-authority-conflict');
    if (lost) {
      const own = repository.inspectMigrationPlan(plan);
      const locked = { ...state, source: SOURCE, stage: state.stage };
      const { migrationId, sourceDigest, digest, count, entries } = state.published;
      if (
        own?.ok !== true ||
        own.migrationId !== migrationId ||
        own.sourceDigest !== sourceDigest ||
        own.digest !== digest ||
        own.count !== count
      )
        return locked;
      // Verified before anything is written: a marker left behind would open the next start.
      for (const entry of entries) {
        const current = await repository.load(entry.id);
        const original = await repository.load(entry.id, { revision: 1 });
        if (!current.ok || !original.ok || original.digest !== entry.digest) return locked;
      }
    }
    if (!bound) {
      const intent = writeStorageAuthorityIntent({
        repository,
        plan,
        scope,
        store,
        assertOwnership,
        expectedRaw: resumed ? state.raw : null,
      });
      if (!intent.ok) return { ...intent, source: SOURCE, stage: 'first-start' };
    }
    const writer = await acquireWriter(repository, { now, waitMs: writerWaitMs });
    if (!writer?.ok)
      return failure(
        writer?.reason === 'writer-conflict'
          ? 'storage-authority-writer-conflict'
          : 'storage-authority-repository-unavailable',
        { cause: writer?.reason },
      );
    writerHeld = true;
    const staged = await repository.stageMigration(plan);
    if (!staged.ok)
      return failure('storage-authority-repository-unavailable', { cause: staged.reason });
    const committed = await commitStorageAuthority({
      repository,
      plan,
      scope,
      store,
      assertOwnership,
      assertQuiescent: () => quiescent(),
      ...(bound ? { boundRaw: state.raw } : {}),
    });
    if (!committed.ok) return { ...committed, source: SOURCE, stage: 'first-start' };
    return { ok: true, created: true };
  } catch (error) {
    return failure('storage-authority-repository-unavailable', {
      cause: classifyPersistenceError(error),
    });
  } finally {
    if (writerHeld) {
      try {
        await repository.releaseWriter();
      } catch {
        // The lease expires on its own.
      }
    }
    try {
      repository.close();
    } catch {
      // Nothing to close.
    }
  }
}
