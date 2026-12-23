/**
 * @file core/autosave-coordinator.js
 * @module core/autosave-coordinator
 *
 * Single-writer scheduler for the complete assessment snapshot. Callers only
 * mark the assessment dirty; this coordinator coalesces bursts, enforces a
 * maximum wait, serializes commits and preserves a failed batch for retry.
 * Critical boundaries (export, project switch, pagehide) use `flush()`.
 */

export const DEFAULT_AUTOSAVE_DEBOUNCE_MS = 300;
export const DEFAULT_AUTOSAVE_MAX_WAIT_MS = 2000;
export const DEFAULT_AUTOSAVE_RETRY_MS = 1000;

const noop = () => {};

function normalizedDelay(value, fallback, { allowZero = false } = {}) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  if (allowZero && parsed === 0) return 0;
  return parsed > 0 ? parsed : fallback;
}

function normalizedReason(reason, fallback = 'state-change') {
  const value = String(reason || '').trim();
  return value || fallback;
}

function releaseTimerProcessHold(timer) {
  if (timer && typeof timer.unref === 'function') timer.unref();
  return timer;
}

/**
 * @param {object} options
 * @param {(context: {reason:string,reasons:string[]}) => (object|Promise<object>)} options.commit
 * @param {number} [options.debounceMs]
 * @param {number} [options.maxWaitMs]
 * @param {number} [options.retryMs]
 * @param {typeof setTimeout} [options.setTimeoutFn]
 * @param {typeof clearTimeout} [options.clearTimeoutFn]
 * @param {(status:string, detail?:object) => void} [options.onStatusChange]
 * @param {(error:Error, detail?:object) => void} [options.onError]
 * @param {boolean} [options.acceptSkipped] `false` (IndexedDB working store):
 *   a result `{ ok: true, skipped: true }` wrote nothing it could
 *   confirm, so the batch stays dirty and is retried (never "saved").
 */
export function createAutosaveCoordinator({
  commit,
  debounceMs = DEFAULT_AUTOSAVE_DEBOUNCE_MS,
  maxWaitMs = DEFAULT_AUTOSAVE_MAX_WAIT_MS,
  retryMs = DEFAULT_AUTOSAVE_RETRY_MS,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  onStatusChange = null,
  onError = null,
  acceptSkipped = true,
} = {}) {
  if (typeof commit !== 'function') {
    throw new TypeError('createAutosaveCoordinator requires a commit function');
  }

  const debounceDelay = normalizedDelay(debounceMs, DEFAULT_AUTOSAVE_DEBOUNCE_MS, {
    allowZero: true,
  });
  const maxWaitDelay = normalizedDelay(maxWaitMs, DEFAULT_AUTOSAVE_MAX_WAIT_MS);
  const retryDelay = normalizedDelay(retryMs, DEFAULT_AUTOSAVE_RETRY_MS);

  let debounceTimer = null;
  let maxWaitTimer = null;
  let retryTimer = null;
  let drainPromise = null;
  let draining = false;
  let dirty = false;
  let disposed = false;
  let lastResult = { ok: true, skipped: true, reason: 'not-run' };
  const pendingReasons = new Set();

  function emitStatus(status, detail = {}) {
    if (typeof onStatusChange !== 'function') return;
    try {
      onStatusChange(status, detail);
    } catch (error) {
      console.warn('[RKF] Autosave status listener failed:', error);
    }
  }

  function clearTimer(name) {
    const timer =
      name === 'debounce' ? debounceTimer : name === 'max-wait' ? maxWaitTimer : retryTimer;
    if (timer == null) return;
    clearTimeoutFn(timer);
    if (name === 'debounce') debounceTimer = null;
    else if (name === 'max-wait') maxWaitTimer = null;
    else retryTimer = null;
  }

  function clearScheduledTimers() {
    clearTimer('debounce');
    clearTimer('max-wait');
    clearTimer('retry');
  }

  function reportError(error, detail = {}) {
    if (typeof onError !== 'function') return;
    try {
      onError(error, detail);
    } catch (listenerError) {
      console.warn('[RKF] Autosave error listener failed:', listenerError);
    }
  }

  function scheduleRetry() {
    if (disposed || !dirty || retryTimer != null) return;
    clearTimer('debounce');
    clearTimer('max-wait');
    retryTimer = releaseTimerProcessHold(
      setTimeoutFn(() => {
        retryTimer = null;
        void flush('retry', { force: false });
      }, retryDelay),
    );
  }

  function schedulePendingFlush() {
    if (disposed || !dirty || draining) return;
    clearTimer('retry');
    clearTimer('debounce');
    debounceTimer = releaseTimerProcessHold(
      setTimeoutFn(() => {
        debounceTimer = null;
        void flush('debounce', { force: false });
      }, debounceDelay),
    );
    if (maxWaitTimer == null) {
      maxWaitTimer = releaseTimerProcessHold(
        setTimeoutFn(() => {
          maxWaitTimer = null;
          void flush('max-wait', { force: false });
        }, maxWaitDelay),
      );
    }
  }

  function request(reason = 'state-change') {
    if (disposed) return false;
    dirty = true;
    pendingReasons.add(normalizedReason(reason));
    emitStatus('pending', status());
    schedulePendingFlush();
    return true;
  }

  async function runDrain(triggerReason) {
    let result = lastResult;
    while (dirty && !disposed) {
      dirty = false;
      const reasons = [...pendingReasons];
      pendingReasons.clear();
      const reason = normalizedReason(triggerReason, reasons.at(-1) || 'flush');
      emitStatus('saving', { ...status(), reason, reasons });

      try {
        result = await commit({ reason, reasons });
      } catch (error) {
        result = { ok: false, error };
      }

      // Only an explicit receipt can retire a dirty batch. A missing return
      // value or truthy primitive from an adapter must not lose retry state or
      // announce "saved". Explicit failures retain their original diagnostics.
      if (result?.ok !== true && result?.ok !== false) {
        result = { ok: false, reason: 'autosave-commit-unconfirmed' };
      }
      if (result.ok === true && result.skipped === true && acceptSkipped === false) {
        result = {
          ...result,
          ok: false,
          reason: result.reason || 'autosave-commit-skipped',
          dataPreserved: true,
        };
      }

      if (result?.ok === false) {
        dirty = true;
        for (const pendingReason of reasons) pendingReasons.add(pendingReason);
        lastResult = result;
        if (result.deferred === true) {
          // A transactional owner (for example the portfolio snapshot swap)
          // temporarily sealed the target cell. Keep the exact dirty batch and
          // retry it, but do not classify that expected coordination boundary
          // as a persistence failure or activate emergency recovery UI.
          emitStatus('deferred', { ...status(), reason, reasons, result });
          scheduleRetry();
          return result;
        }
        const error =
          result.error instanceof Error ? result.error : new Error('Assessment autosave failed');
        emitStatus('error', { ...status(), reason, reasons, error });
        reportError(error, { reason, reasons, result });
        scheduleRetry();
        return result;
      }

      lastResult = result;
    }
    return result;
  }

  function flush(reason = 'manual', { force = true } = {}) {
    if (disposed) {
      return Promise.resolve({ ok: true, skipped: true, reason: 'disposed' });
    }
    if (force) {
      dirty = true;
      pendingReasons.add(normalizedReason(reason, 'manual'));
    }
    clearScheduledTimers();
    if (drainPromise) return drainPromise;
    if (!dirty) {
      return Promise.resolve({ ok: true, skipped: true, reason: 'clean' });
    }

    draining = true;
    let resolveDrain;
    drainPromise = new Promise((resolve) => {
      resolveDrain = resolve;
    });

    void (async () => {
      let result;
      try {
        result = await runDrain(reason);
      } catch (error) {
        result = { ok: false, error };
      } finally {
        draining = false;
        drainPromise = null;
        if (dirty && retryTimer == null) schedulePendingFlush();
      }
      if (!dirty && result?.ok !== false) emitStatus('idle', status());
      resolveDrain(result);
    })();

    return drainPromise;
  }

  function cancel() {
    clearScheduledTimers();
    dirty = false;
    pendingReasons.clear();
    emitStatus(draining ? 'saving' : 'idle', status());
    return true;
  }

  /**
   * Permanently stop this coordinator and wait until a commit that already
   * crossed the async boundary has completed.  `cancel()` alone is deliberately
   * non-blocking and therefore insufficient at destructive boundaries such as
   * a shared-device reset: that boundary must not start deleting
   * keys while an older commit can still recreate them.
   */
  async function quiesce() {
    disposed = true;
    cancel();
    const activeDrain = drainPromise;
    if (activeDrain) await activeDrain;
    return { ok: true, disposed: true };
  }

  /** Re-arm a fully drained coordinator after a verified reset. */
  function resume() {
    if (draining || drainPromise) {
      return { ok: false, reason: 'autosave-drain-still-active' };
    }
    disposed = false;
    dirty = false;
    pendingReasons.clear();
    clearScheduledTimers();
    emitStatus('idle', status());
    return { ok: true, disposed: false };
  }

  function dispose() {
    disposed = true;
    cancel();
  }

  /** Resolves once a commit that already crossed the async boundary ended
   * (never rejects); does not start one. */
  function settled() {
    const activeDrain = drainPromise;
    return activeDrain ? activeDrain.then(noop, noop) : Promise.resolve();
  }

  function hasPendingChanges() {
    return dirty || debounceTimer != null || maxWaitTimer != null || retryTimer != null;
  }

  function status() {
    return {
      dirty,
      draining,
      disposed,
      pending: hasPendingChanges(),
      reasons: [...pendingReasons],
      scheduled: {
        debounce: debounceTimer != null,
        maxWait: maxWaitTimer != null,
        retry: retryTimer != null,
      },
    };
  }

  return Object.freeze({
    request,
    flush,
    cancel,
    quiesce,
    resume,
    dispose,
    settled,
    hasPendingChanges,
    status,
  });
}
