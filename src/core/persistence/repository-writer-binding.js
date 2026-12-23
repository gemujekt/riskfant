/**
 * @file core/persistence/repository-writer-binding.js
 * @module core/persistence/repository-writer-binding
 *
 * Binds the repository writer lease to the application single writer.
 *
 * - Boot: `acquire` takes the lease. A lease still held by another writer is
 *   awaited visibly (`onWait`) until it expired, at most one lease period;
 *   only then the caller loads the document.
 * - Renewal every 5 s, and only while this tab owns the single writer. A tab
 *   that lost or released the single writer stops renewing, so its lease
 *   lapses after one period and another tab can take over.
 * - Fencing stays inside the commit transaction of the repository. The
 *   binding only refuses commits early while it knows it is not the writer.
 * - `writer-conflict` from a commit marks the binding `lost`. The binding
 *   then acquires the lease again: if nobody else held it in between
 *   (continuity of owner and fence), the same request is repeated with the
 *   same operationId; otherwise the binding turns `read-only`, gives the
 *   lease up and every commit asks for a rehydration until the page reloads.
 * - A lifecycle commit (`releaseLease`) hands the lease over in the same
 *   transaction (expiresAt 0). Before release the binding only lets that
 *   commit through.
 * - Reload hand-over: before the page is released (pagehide, and freeze,
 *   after which the single writer reloads the page) the binding leaves its
 *   writer identity in sessionStorage; the next page of the same tab adopts
 *   it once and regains the lease immediately, even when the release did not
 *   complete. The adopting page always takes a new fence, so a late commit
 *   of the page it replaced is refused in the commit transaction. A tab
 *   duplicated while a hand-over is pending may adopt the identity as well;
 *   its new fence then fences the original out, and the single writer lets
 *   only one of the two hold the lease.
 */

import { REPOSITORY_LEASE_MS, REPOSITORY_LEASE_RENEW_MS } from './repository-connection.js';
import { RISKFANT_STORAGE_PARTITION_ID, storagePartitionName } from '../storage-partition.js';

export const WRITER_HANDOFF_KEY = 'riskfant_assessment_writer_handoff_v1';
// The hand-over is keyed by the storage partition (core/storage-partition.js),
// so a page of another app in the same tab never adopts this writer identity.
const HANDOFF_STORAGE_KEY = storagePartitionName(WRITER_HANDOFF_KEY, RISKFANT_STORAGE_PARTITION_ID);
const HANDOFF_SCHEMA = 1;

export const WRITER_BINDING_STATES = Object.freeze({
  IDLE: 'idle',
  WAITING: 'waiting',
  WRITER: 'writer',
  LOST: 'lost',
  // Another writer held the lease in between: read-only until reloaded.
  READ_ONLY: 'read-only',
  BLOCKED: 'blocked',
  RELEASING: 'releasing',
  RELEASED: 'released',
  FAILED: 'failed',
});

const WRITER_ID_PATTERN = /^writer-[A-Za-z0-9-]{8,80}$/u;

export function createWriterId() {
  let random = '';
  try {
    random = globalThis.crypto?.randomUUID?.() || '';
  } catch {
    random = '';
  }
  if (!random) random = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `writer-${random}`;
}

function defaultSession() {
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null;
  }
}

/**
 * Take (read and remove) the writer identity the previous page of this tab
 * left behind. Only a fresh hand-over of the same scope is adopted.
 */
export function takeWriterHandoff({ scopeKey, storage = defaultSession(), now = Date.now } = {}) {
  if (!storage) return null;
  let raw = null;
  try {
    raw = storage.getItem(HANDOFF_STORAGE_KEY);
    if (raw !== null) storage.removeItem(HANDOFF_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (
      value?.schema !== HANDOFF_SCHEMA ||
      value.scope !== scopeKey ||
      typeof value.writerId !== 'string' ||
      !WRITER_ID_PATTERN.test(value.writerId) ||
      !Number.isSafeInteger(value.fence) ||
      value.fence < 1 ||
      !Number.isFinite(value.at)
    )
      return null;
    const age = now() - value.at;
    if (age < 0 || age > REPOSITORY_LEASE_MS * 2) return null;
    return { writerId: value.writerId, fence: value.fence, at: value.at };
  } catch {
    return null;
  }
}

export function writeWriterHandoff({
  scopeKey,
  writerId,
  fence,
  storage = defaultSession(),
  now = Date.now,
} = {}) {
  if (!storage || !Number.isSafeInteger(fence)) return false;
  try {
    storage.setItem(
      HANDOFF_STORAGE_KEY,
      JSON.stringify({ schema: HANDOFF_SCHEMA, scope: scopeKey, writerId, fence, at: now() }),
    );
    return true;
  } catch {
    return false;
  }
}

function defaultOwnership() {
  const status = globalThis.__RKF_SINGLE_WRITER__;
  if (!status || typeof status.assertOwnership !== 'function') return { ok: false };
  try {
    return status.assertOwnership();
  } catch {
    return { ok: false };
  }
}

/**
 * @param {{
 *   repository: object,
 *   writerId: string,
 *   assertOwnership?: () => ({ ok: boolean }),
 *   renewMs?: number,
 *   leaseMs?: number,
 *   now?: () => number,
 *   timers?: object,
 *   passThrough?: string[] | null,
 * }} options
 *
 * `passThrough` (portfolio): the bound repository becomes default
 * deny over the WHOLE repository surface. The named functions (reads, the
 * lease release, close) pass unchanged; every other function, also one added
 * later, runs behind the same gate as `saveRevision` (single-writer
 * ownership, writer state, regain after a loss with continuity, read-only
 * after a foreign interlude) and is refused verified (`writer-conflict`,
 * nothing reaches the repository) without a positive gate. Without it the
 * bound view exposes only the document functions (load, saveRevision,
 * createCheckpoint, loadOperation, getRepositoryIdentity).
 */
export function createRepositoryWriterBinding({
  repository,
  writerId,
  assertOwnership = defaultOwnership,
  renewMs = REPOSITORY_LEASE_RENEW_MS,
  leaseMs = REPOSITORY_LEASE_MS,
  now = () => Date.now(),
  timers = globalThis,
  passThrough = null,
} = {}) {
  if (!repository || typeof repository.acquireWriter !== 'function') {
    throw new TypeError('The writer binding needs an assessment repository.');
  }
  let state = WRITER_BINDING_STATES.IDLE;
  let fence = null;
  let previous = null;
  let renewTimer = null;
  let renewing = false;
  let lastDetail = null;
  const listeners = new Set();

  function owns() {
    try {
      return assertOwnership()?.ok === true;
    } catch {
      return false;
    }
  }

  function setState(next, detail = null) {
    const changed = next !== state;
    state = next;
    lastDetail = detail;
    if (!changed) return;
    for (const listener of listeners) {
      try {
        listener({ state, detail, fence });
      } catch {
        // Listeners only render status.
      }
    }
  }

  function stopRenewal() {
    if (renewTimer != null) timers.clearInterval(renewTimer);
    renewTimer = null;
  }

  function startRenewal() {
    stopRenewal();
    renewTimer = timers.setInterval(() => void renew(), renewMs);
    if (renewTimer && typeof renewTimer.unref === 'function') renewTimer.unref();
  }

  function markLost(detail) {
    if (state !== WRITER_BINDING_STATES.WRITER) return;
    stopRenewal();
    setState(WRITER_BINDING_STATES.LOST, detail);
  }

  async function renew() {
    if (state !== WRITER_BINDING_STATES.WRITER || renewing) return { ok: false, skipped: true };
    // Without the single writer this tab must not keep the repository lease
    // alive: it lapses and another tab may take over.
    if (!owns()) {
      markLost({ reason: 'single-writer-required' });
      return { ok: false, reason: 'single-writer-required' };
    }
    renewing = true;
    try {
      const result =
        typeof repository.renewWriter === 'function'
          ? await repository.renewWriter()
          : await repository.acquireWriter();
      if (result?.ok) return result;
      if (result?.reason === 'writer-conflict') markLost(result);
      return result;
    } catch (error) {
      return { ok: false, reason: 'renew-failed', error };
    } finally {
      renewing = false;
    }
  }

  const sleep = (ms) => new Promise((resolve) => timers.setTimeout(resolve, ms));

  /**
   * Acquire the lease before the document is loaded. A lease of another
   * writer is awaited until it expired, reported through `onWait`, at most
   * `maxWaitMs` (one lease period plus a margin by default). With `takeOver` a lease that a closed page
   * left behind is replaced at once.
   */
  async function acquire({
    onWait = null,
    maxWaitMs = leaseMs + 1_000,
    pollMs = 250,
    bumpFence = false,
    takeOver = false,
  } = {}) {
    const started = now();
    let waited = false;
    for (;;) {
      if (!owns()) {
        setState(WRITER_BINDING_STATES.FAILED, { reason: 'single-writer-required' });
        return { ok: false, reason: 'single-writer-required' };
      }
      let result;
      try {
        result = await repository.acquireWriter(
          bumpFence || takeOver
            ? { ...(bumpFence ? { bumpFence } : {}), ...(takeOver ? { takeOver } : {}) }
            : undefined,
        );
      } catch (error) {
        result = { ok: false, reason: 'lease-failed', error };
      }
      if (result?.ok) {
        fence = result.fence;
        previous = result.previous || null;
        setState(WRITER_BINDING_STATES.WRITER);
        startRenewal();
        if (waited && typeof onWait === 'function') onWait({ done: true });
        return { ok: true, fence, previous, waitedMs: now() - started };
      }
      if (result?.reason !== 'writer-conflict') {
        setState(WRITER_BINDING_STATES.FAILED, result);
        return { ...result, ok: false };
      }
      const elapsed = now() - started;
      if (elapsed >= maxWaitMs) {
        setState(WRITER_BINDING_STATES.BLOCKED, result);
        if (waited && typeof onWait === 'function') onWait({ done: true, blocked: true });
        return {
          ok: false,
          reason: 'writer-conflict',
          expiresAt: result.expiresAt,
          waitedMs: elapsed,
        };
      }
      const untilExpiry = Number.isFinite(result.expiresAt) ? result.expiresAt - now() : leaseMs;
      waited = true;
      setState(WRITER_BINDING_STATES.WAITING, result);
      if (typeof onWait === 'function') {
        onWait({
          done: false,
          expiresAt: result.expiresAt,
          remainingMs: Math.max(0, Math.min(untilExpiry, maxWaitMs - elapsed)),
        });
      }
      await sleep(Math.max(50, Math.min(pollMs, untilExpiry + 25)));
    }
  }

  /**
   * Regain the lease after a loss. `continuous` is true when nobody else held
   * it in between: then nothing foreign can have been committed. After a
   * foreign interlude this tab may only read until the document was loaded
   * again (reload): it neither keeps nor renews the lease, so another tab can
   * take it at once.
   *
   * After a pause several writes find the lapsed lease at the same time. They
   * share one recovery: a second acquisition would see the fence of the first
   * one and take this tab's own regain for a foreign writer.
   */
  let recovering = null;
  function recover() {
    recovering ||= regain().finally(() => {
      recovering = null;
    });
    return recovering;
  }

  async function regain() {
    if (!owns()) return { ok: false, reason: 'single-writer-required' };
    const before = fence;
    let result;
    try {
      result = await repository.acquireWriter();
    } catch (error) {
      return { ok: false, reason: 'lease-failed', error };
    }
    if (!result?.ok) return { ...result, ok: false };
    // Same owner and fence before this acquisition: nobody else held it.
    const continuous = Boolean(
      result.previous && result.previous.owner === writerId && result.previous.fence === before,
    );
    fence = result.fence;
    previous = result.previous || null;
    if (!continuous) {
      stopRenewal();
      setState(WRITER_BINDING_STATES.READ_ONLY, { reason: 'rehydrate-required' });
      try {
        await repository.releaseWriter?.();
      } catch {
        // The unrenewed lease lapses after one period in any case.
      }
      return { ok: true, fence, continuous, foreign: true };
    }
    setState(WRITER_BINDING_STATES.WRITER);
    startRenewal();
    return { ok: true, fence, continuous, foreign: false };
  }

  /** Renew now (for example when the tab becomes visible again). */
  async function check() {
    if (state === WRITER_BINDING_STATES.LOST) return recover();
    if (state !== WRITER_BINDING_STATES.WRITER) return { ok: false, reason: state };
    const renewed = await renew();
    if (renewed?.ok) {
      // The renewal resumes after a paused interval (freeze, resume).
      if (renewTimer == null && state === WRITER_BINDING_STATES.WRITER) startRenewal();
      return renewed;
    }
    // A write that found the lapsed lease at the same time has regained it already.
    if (state === WRITER_BINDING_STATES.WRITER && renewed?.reason === 'writer-conflict')
      return { ok: true, fence };
    if (state !== WRITER_BINDING_STATES.LOST) return renewed;
    return recover();
  }

  /** From here only the lifecycle commit may still write. */
  function beginRelease() {
    stopRenewal();
    if (state === WRITER_BINDING_STATES.WRITER) setState(WRITER_BINDING_STATES.RELEASING);
  }

  /** Hand the lease over without a commit (expiresAt 0). Best effort. */
  async function release() {
    beginRelease();
    try {
      const result = await repository.releaseWriter?.();
      setState(WRITER_BINDING_STATES.RELEASED);
      return result || { ok: true };
    } catch (error) {
      return { ok: false, reason: 'release-failed', error };
    }
  }

  function refusal(extra = {}) {
    return {
      ok: false,
      reason: 'writer-conflict',
      phase: 'prepare',
      preservation: 'verified',
      writerState: state,
      ...(state === WRITER_BINDING_STATES.READ_ONLY
        ? { foreignWriter: true, rehydrateRequired: true }
        : {}),
      ...extra,
    };
  }

  const defaultDeny = Array.isArray(passThrough);

  /**
   * Gate of every write in the default-deny view (portfolio): ownership
   * first (a tab that lost the single writer never writes again), then the
   * writer state; a lost lease is regained with continuity, a foreign
   * interlude leaves the tab read-only. A `writer-conflict` of the call
   * itself (nothing written) is repeated once after a continuous regain.
   */
  async function gated(name, args) {
    if (!owns()) {
      markLost({ reason: 'single-writer-required' });
      return refusal({ cause: 'single-writer-required' });
    }
    if (state === WRITER_BINDING_STATES.LOST) {
      const recovered = await recover();
      if (!recovered.ok) return refusal({ cause: recovered.reason || 'writer-conflict' });
      if (!recovered.continuous) return refusal({ foreignWriter: true, rehydrateRequired: true });
    }
    if (state !== WRITER_BINDING_STATES.WRITER) return refusal();
    let result = await repository[name](...args);
    if (result?.reason === 'writer-conflict') {
      markLost(result);
      const recovered = await recover();
      if (recovered.ok && recovered.continuous) {
        result = await repository[name](...args);
        if (result?.reason === 'writer-conflict') markLost(result);
      } else if (recovered.ok) {
        result = { ...result, foreignWriter: true, rehydrateRequired: true };
      }
    }
    return result;
  }

  // Repository view for the adapter: commits pass the binding first.
  const boundRepository = Object.freeze({
    ...(defaultDeny
      ? Object.fromEntries(
          Object.entries(repository).map(([name, value]) => [
            name,
            typeof value !== 'function' || passThrough.includes(name)
              ? value
              : (...args) => gated(name, args),
          ]),
        )
      : {}),
    load: (...args) => repository.load(...args),
    loadOperation:
      typeof repository.loadOperation === 'function'
        ? (...args) => repository.loadOperation(...args)
        : undefined,
    getRepositoryIdentity:
      typeof repository.getRepositoryIdentity === 'function'
        ? (...args) => repository.getRepositoryIdentity(...args)
        : undefined,
    async createCheckpoint(id, revision) {
      // A tab that lost or handed over the single writer never writes again,
      // also not from a late timer (both views).
      if (!owns()) {
        markLost({ reason: 'single-writer-required' });
        return refusal({ phase: 'checkpoint', cause: 'single-writer-required' });
      }
      if (state === WRITER_BINDING_STATES.LOST) {
        // As for a revision: acquire again first; a foreign interlude
        // leaves this tab read-only until the document was reloaded.
        const recovered = await recover();
        if (!recovered.ok) {
          return refusal({ phase: 'checkpoint', cause: recovered.reason || 'writer-conflict' });
        }
        if (!recovered.continuous) {
          return refusal({ phase: 'checkpoint', foreignWriter: true, rehydrateRequired: true });
        }
      }
      if (state !== WRITER_BINDING_STATES.WRITER) return refusal({ phase: 'checkpoint' });
      const result = await repository.createCheckpoint(id, revision);
      if (result?.reason === 'writer-conflict') markLost(result);
      return result;
    },
    async saveRevision(request) {
      const lifecycle = request?.releaseLease === true;
      // Without the single writer nothing but the lifecycle commit of the
      // release (fenced in its transaction) writes: a tab that lost or handed
      // over the role cannot write from a late timer either (default deny of
      // the portfolio, and since the tab hand-over also the single view).
      if (!lifecycle && !owns()) {
        markLost({ reason: 'single-writer-required' });
        return refusal({ cause: 'single-writer-required' });
      }
      if (state === WRITER_BINDING_STATES.LOST && !lifecycle) {
        // Acquire again before the next write; a foreign interlude
        // leaves this tab read-only until the document was reloaded.
        const recovered = await recover();
        if (!recovered.ok) return refusal({ cause: recovered.reason || 'writer-conflict' });
        if (!recovered.continuous) return refusal({ foreignWriter: true, rehydrateRequired: true });
      }
      const allowed =
        state === WRITER_BINDING_STATES.WRITER ||
        (lifecycle && state === WRITER_BINDING_STATES.RELEASING);
      if (!allowed) return refusal();
      let result = await repository.saveRevision(request);
      if (result?.reason === 'writer-conflict' && !lifecycle) {
        markLost(result);
        const recovered = await recover();
        if (recovered.ok && recovered.continuous) {
          // Nothing foreign can have landed: repeat with the same operationId.
          result = await repository.saveRevision(request);
          if (result?.reason === 'writer-conflict') markLost(result);
        } else if (recovered.ok) {
          // Another writer held the lease in between: read-only until the
          // document was loaded again.
          result = { ...result, foreignWriter: true, rehydrateRequired: true };
        }
      }
      if (lifecycle && result?.ok) setState(WRITER_BINDING_STATES.RELEASED);
      return result;
    },
  });

  return Object.freeze({
    writerId,
    repository: boundRepository,
    acquire,
    recover,
    check,
    renew,
    beginRelease,
    release,
    stop: stopRenewal,
    get state() {
      return state;
    },
    get fence() {
      return fence;
    },
    get previous() {
      return previous;
    },
    get detail() {
      return lastDetail;
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
}
