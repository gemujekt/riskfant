/**
 * @file src/portfolio/portfolio-indexeddb-boot.js
 * @module portfolio/portfolio-indexeddb-boot
 *
 * Binds the published repository as the portfolio's storage. Loaded by the
 * portfolio boot (portfolio-working-boot.js) after the first start made sure
 * the repository of this scope is published.
 *
 * Order:
 * 1. Scope guard: marker, manifest and build scope agree.
 * 2. Repository with the portfolio validators, never upgrading (a newer
 *    format is neither read nor written).
 * 3. Writer lease through the injected writer binding.
 * 4. Assessment store over the portfolio working adapter; mirror and working
 *    document of the active project hydrated (an unreadable active document
 *    stops the boot, it is never shown as empty).
 */

import {
  assessmentScopeKey,
  createAssessmentRepository,
} from '../core/persistence/assessment-repository.js';
import {
  createRepositoryWriterBinding,
  WRITER_BINDING_STATES,
} from '../core/persistence/repository-writer-binding.js';
import {
  buildRiskfantAssessmentScope,
  guardOfflineAssessmentStartup,
  readOfflineStorageMarkerIdentity,
  syncOfflineStorageMarker,
} from '../core/persistence/storage-authority.js';
import { openPortfolioWorkingStore } from '../core/persistence/portfolio-working-store.js';
import { portfolioRepositoryContract } from './portfolio-repository-documents.js';
import {
  declarePortfolioRepositoryAuthority,
  installPortfolioRepository,
  reportPortfolioWriterLost,
  settlePortfolioMarkerSync,
  PORTFOLIO_MIRROR_LIMIT_EXCEEDED,
} from './portfolio-repository-store.js';

const SOURCE = 'assessment-storage-authority';

/**
 * Repository functions the writer binding passes through unchanged: reads
 * (they neither write nor extend the lease), the lease release and close.
 * Every other function is gated (default deny).
 */
export const PORTFOLIO_BINDING_PASS_THROUGH = [
  'load',
  'list',
  'loadBatch',
  'loadOperation',
  'loadRaw',
  'scanScope',
  'inspectScope',
  'getFormat',
  'getMigrationStatus',
  'getRepositoryIdentity',
  'getStorageHealth',
  'inspectMigrationPlan',
  'exportBackup',
  'releaseWriter',
  'close',
];

function failure(reason, details = {}) {
  return { ok: false, source: SOURCE, stage: 'portfolio-indexeddb-boot', reason, ...details };
}

/** This build's own repository scope (see storage-authority.js). */
export function buildPortfolioScope() {
  return buildRiskfantAssessmentScope();
}

/**
 * The writer binding of the portfolio: the
 * lifecycle states, the reload hand-over, the lifecycle commit and the
 * regain with continuity, over a default-deny view of the whole
 * repository (PORTFOLIO_BINDING_PASS_THROUGH, same contract as the fallback
 * binding). A terminal loss is reported to the portfolio store: another
 * writer held the lease in between (read-only until reloaded) or this tab
 * lost the single writer. A lapsed lease of a throttled background tab is
 * no loss: the next write regains it with continuity.
 */
export function createPortfolioWriterBinding({
  repository,
  writerId,
  assertOwnership,
  onLost = (lost) => reportPortfolioWriterLost(lost),
  ...options
} = {}) {
  const binding = createRepositoryWriterBinding({
    repository,
    writerId,
    ...(typeof assertOwnership === 'function' ? { assertOwnership } : {}),
    ...options,
    passThrough: PORTFOLIO_BINDING_PASS_THROUGH,
  });
  binding.subscribe(({ state, detail }) => {
    const terminal =
      state === WRITER_BINDING_STATES.READ_ONLY ||
      (state === WRITER_BINDING_STATES.LOST && detail?.reason === 'single-writer-required');
    if (!terminal) return;
    try {
      onLost({
        reason:
          state === WRITER_BINDING_STATES.READ_ONLY
            ? 'writer-conflict'
            : 'single-writer-ownership-lost',
      });
    } catch (error) {
      console.warn('[portfolio/boot] writer-lost listener failed:', error);
    }
  });
  return binding;
}

/**
 * Bind the repository as the portfolio's storage. Returns
 * `{ ok: true, authority: 'indexeddb', ... }` or a storage-authority failure
 * for the lock screen.
 */
export async function bootIndexedDbPortfolioStore({
  assertOwnership = () => globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.(),
  scope = buildPortfolioScope(),
  connectionOptions = {},
  createWriterBinding = ({ repository, writerId, assertOwnership: owner }) =>
    createPortfolioWriterBinding({ repository, writerId, assertOwnership: owner }),
  // Writer identity (adopted from the previous page of this tab by the
  // hand-over, which takes a new fence) and the visible wait while another
  // writer still holds the lease.
  writerId,
  bumpFence = false,
  onWait = null,
} = {}) {
  if (!scope) return failure('storage-authority-scope-required');
  const guard = await guardOfflineAssessmentStartup({ scope, connectionOptions });
  if (!guard.ok) return { ...guard, source: SOURCE };
  if (guard.authority !== 'indexeddb') return failure('storage-authority-changed');
  // From here on the repository is the authority of this process, whatever
  // the following steps return (fail closed). Marker state `erased` is the
  // repository authority with a purge history.
  declarePortfolioRepositoryAuthority();
  if (assertOwnership()?.ok !== true) return failure('storage-authority-writer-required');

  if (typeof writerId !== 'string' || !writerId) return failure('storage-authority-writer-required');
  let repository;
  try {
    repository = createAssessmentRepository({
      scope,
      writerId,
      ...portfolioRepositoryContract(),
      allowUpgrade: false,
      connectionOptions,
    });
  } catch (error) {
    return failure('storage-authority-repository-unavailable', { error });
  }
  const format = await repository.getFormat();
  if (!format.ok)
    return failure('storage-authority-repository-unavailable', { cause: format.reason });
  if (!format.readable || !format.writable) return failure('storage-authority-format-newer');

  const binding = createWriterBinding({ repository, writerId, assertOwnership });
  const acquired = await binding.acquire({
    ...(typeof onWait === 'function' ? { onWait } : {}),
    ...(bumpFence ? { bumpFence: true } : {}),
    // Nobody else had the single writer when this page got it: a lease that is still running belongs
    // to a page that was closed before it could give it back.
    ...(assertOwnership()?.vacant === true ? { takeOver: true } : {}),
  });
  if (!acquired?.ok) {
    binding.stop?.();
    return failure(
      acquired?.reason === 'writer-conflict'
        ? 'storage-authority-writer-conflict'
        : 'storage-authority-repository-unavailable',
      { cause: acquired?.reason },
    );
  }
  const bound = binding.repository || repository;
  // The persistence layer owns the adapter of the working document.
  const working = openPortfolioWorkingStore({ repository: bound });
  const installed = await installPortfolioRepository({
    repository: bound,
    working,
    scope,
    assertOwnership: () => assertOwnership() || { ok: false, reason: 'single-writer-unavailable' },
    // The external marker follows a rewritten manifest after a delete.
    // The state is the one the startup guard verified (no Web Storage read
    // on the work path); only the sync after a confirmed delete touches it.
    authorityMarker: {
      state: () => guard.state,
      sync: (manifest) => syncOfflineStorageMarker({ scope, manifest }),
      // Reset liveness: the identity the marker names now.
      identity: () => readOfflineStorageMarkerIdentity({ scope }),
    },
  });
  if (!installed.ok) {
    binding.stop?.();
    await binding.release?.();
    return failure(
      installed.reason === 'portfolio-active-document-unreadable' || installed.reason === 'corrupt'
        ? 'storage-authority-document-corrupt'
        : installed.reason === 'format-newer'
          ? 'storage-authority-format-newer'
          : installed.reason === PORTFOLIO_MIRROR_LIMIT_EXCEEDED
            ? // Own reason: the screen names the cause; the
              // repository rescue reads the documents without the mirror.
              'storage-authority-mirror-limit-exceeded'
            : 'storage-authority-repository-unavailable',
      {
        cause: installed.reason,
        projectId: installed.projectId,
        ...(Number.isFinite(installed.limitBytes) ? { limitBytes: installed.limitBytes } : {}),
      },
    );
  }
  // A marker synchronisation interrupted after a delete or a reset is
  // finished first (the startup check accepted the previous identity).
  const markerSync = await settlePortfolioMarkerSync();

  const result = {
    ok: true,
    authority: 'indexeddb',
    scope: assessmentScopeKey(scope),
    activeProjectId: installed.activeProjectId,
    // The pointer named a project whose document could not be loaded; the
    // boot resolved it to the overview (`persisted` false:
    // a transient read error, the stored pointer stays). The
    // IndexedDB boot shows every notice of this result through
    // announcePortfolioBootNotices (portfolio-delete-notice.js).
    ...(installed.activePointerResolved
      ? { activePointerResolved: installed.activePointerResolved }
      : {}),
    projects: installed.projects,
    writer: { fence: acquired.fence, waitedMs: acquired.waitedMs ?? 0 },
    // The lifecycle of the active project's document runs on the same
    // working store and writer binding (journal continuity: `acquired`).
    working,
    binding,
    writerId,
    acquired,
    markerSync: { ok: markerSync?.ok === true, pending: markerSync?.pending === true },
    /** Stop renewing and release the writer lease (shutdown, handoff, tests). */
    async releaseWriter() {
      binding.stop?.();
      return binding.release?.();
    },
  };
  Object.defineProperty(globalThis, '__RKF_PORTFOLIO_STORE_BOOT__', {
    value: Object.freeze({
      authority: result.authority,
      projects: result.projects,
      fence: acquired.fence,
    }),
    configurable: true,
    enumerable: false,
    writable: false,
  });
  return result;
}
