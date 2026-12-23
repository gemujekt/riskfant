/**
 * Cooperative hand-over of the single-writer role between two tabs of the
 * same storage partition (Web Locks and lease mode, also `file:`). DOM-free:
 * transport, clock, lock and lease operations are
 * injected, so the protocol is tested in Node without a browser.
 *
 * Protocol (requester R = blocked tab, holder H = current writer):
 *   1. R sends `handover-request` (its owner id and lease token).
 *   2. H answers `handover-accepted`, completes every running save through
 *      the existing lifecycle path (`flush`, which waits for the IndexedDB
 *      commit confirmation, bounded by `saveTimeoutMs`), then revokes its own
 *      authority (`revoke`: read-only state first, then lock or lease freed or
 *      assigned to R) and sends `handover-released`.
 *   3. Only then R acquires the role and loads the stored state afresh.
 *   4. A holder that does not answer (frozen, hung, closed) is never
 *      overtaken early: in lease mode R acquires only once the holder's lease
 *      has expired (no heartbeat for one lease period); with Web Locks R
 *      steals the lock only after one lease period without a release.
 *
 * Why never earlier: before that period ends the holder may still be alive
 * and between two saves (a throttled timer, a long synchronous task, a slow
 * IndexedDB commit). Taking the role earlier would let two tabs write
 * interleaved or drop the holder's last input that it has not committed yet.
 * The lease period is the same bound every other single-writer path uses (a
 * crashed tab's lease expires by itself). Even after a late takeover the
 * holder cannot write any more: every storage write checks the lease or the
 * writer epoch in the same synchronous operation, and every IndexedDB commit
 * is fenced inside its transaction.
 */

import {
  SINGLE_WRITER_HANDOVER_NO_ANSWER_MS,
  SINGLE_WRITER_HANDOVER_POLL_MS,
  SINGLE_WRITER_HANDOVER_SAVE_MS,
  SINGLE_WRITER_LEASE_TTL_MS,
} from './single-writer-lease.js';

export const HANDOVER_SIGNAL_VERSION = 1;
export const HANDOVER_REQUEST = 'handover-request';
export const HANDOVER_ACCEPTED = 'handover-accepted';
export const HANDOVER_RELEASED = 'handover-released';
const SIGNAL_TYPES = new Set([HANDOVER_REQUEST, HANDOVER_ACCEPTED, HANDOVER_RELEASED]);
const ID_PATTERN = /^[A-Za-z0-9-]{8,120}$/u;

/** Validate one received signal (BroadcastChannel data or storage value). */
export function parseHandoverSignal(value) {
  let message = value;
  if (typeof value === 'string') {
    try {
      message = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (
    !message ||
    typeof message !== 'object' ||
    Array.isArray(message) ||
    message.v !== HANDOVER_SIGNAL_VERSION ||
    !SIGNAL_TYPES.has(message.type) ||
    typeof message.id !== 'string' ||
    !ID_PATTERN.test(message.id) ||
    typeof message.sender !== 'string' ||
    !ID_PATTERN.test(message.sender)
  ) {
    return null;
  }
  if (message.type === HANDOVER_REQUEST) {
    if (
      typeof message.ownerId !== 'string' ||
      !ID_PATTERN.test(message.ownerId) ||
      typeof message.token !== 'string' ||
      !ID_PATTERN.test(message.token)
    ) {
      return null;
    }
  }
  return message;
}

/**
 * The writer epoch fences Web-Locks writers in the same synchronous storage
 * operation: every tab that acquires the role writes its epoch, every write
 * of a writer compares it. An absent epoch (cleared storage) never names
 * another writer, a different one always does.
 */
export function makeSingleWriterEpoch(ownerId, token) {
  return `v1 ${ownerId} ${token}`;
}

export function epochAllowsWriter(raw, ownerId, token) {
  return raw == null || raw === makeSingleWriterEpoch(ownerId, token);
}

/**
 * One decision of the requester loop. Pure: the tests prove every branch,
 * in particular that no path steals or acquires a live foreign lease before
 * one lease period has passed.
 *
 * @returns {'acquire'|'steal'|'wait'|'give-up'}
 */
export function decideHandoverStep({
  mode,
  now,
  startedAt,
  released = false,
  leaseLive = true,
  leaseAssigned = false,
  ttlMs = SINGLE_WRITER_LEASE_TTL_MS,
}) {
  const elapsed = now - startedAt;
  if (mode === 'lease') {
    // Bounded wait: a holder that keeps renewing but never answers is alive,
    // and a contender that won the election after a release holds a live
    // lease. Neither is ever overtaken; after three periods the block stays.
    if (elapsed >= ttlMs * 3) return 'give-up';
    // The holder assigned its lease to this tab, removed it, or stopped
    // renewing it (expired): acquire through the guarded lease election.
    // A live foreign lease is never acquired.
    if (leaseAssigned || !leaseLive) return 'acquire';
    return 'wait';
  }
  if (mode === 'web-locks') {
    if (released && elapsed >= ttlMs * 2) return 'give-up';
    // Only after one full lease period without a release is the lock stolen.
    if (elapsed >= ttlMs && !released) return 'steal';
    // Before that only a free lock (holder released or closed) is acquired,
    // never stolen.
    return 'acquire';
  }
  return 'give-up';
}

/**
 * Requester side. `tryAcquire({ assigned })` attempts a non-stealing
 * acquisition and returns `{ ok }`; `steal()` takes a Web Lock by force.
 */
export function createHandoverRequester({
  mode,
  ownerId,
  token,
  sender = ownerId,
  id,
  send,
  readLeaseState = () => ({ live: true, assigned: false }),
  tryAcquire,
  steal,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onProgress = () => {},
  ttlMs = SINGLE_WRITER_LEASE_TTL_MS,
  pollMs = SINGLE_WRITER_HANDOVER_POLL_MS,
  noAnswerMs = SINGLE_WRITER_HANDOVER_NO_ANSWER_MS,
}) {
  let accepted = false;
  let released = false;
  let progress = null;
  const report = (next) => {
    if (next === progress) return;
    progress = next;
    try {
      onProgress(next);
    } catch {
      // Progress is display only.
    }
  };

  function receive(message) {
    if (!message || message.id !== id) return;
    if (message.type === HANDOVER_ACCEPTED) {
      accepted = true;
      report('saving');
    }
    if (message.type === HANDOVER_RELEASED) {
      accepted = true;
      released = true;
      report('released');
    }
  }

  async function start() {
    const startedAt = now();
    send({ v: HANDOVER_SIGNAL_VERSION, type: HANDOVER_REQUEST, id, sender, ownerId, token, mode });
    report('waiting');
    for (;;) {
      const lease = mode === 'lease' ? readLeaseState() : { live: true, assigned: false };
      const step = decideHandoverStep({
        mode,
        now: now(),
        startedAt,
        released,
        leaseLive: lease.live,
        leaseAssigned: lease.assigned,
        ttlMs,
      });
      if (step === 'give-up') return { ok: false, reason: 'another-tab-active', accepted };
      if (step === 'steal') {
        const result = await steal();
        return result?.ok
          ? { ok: true, via: 'steal', accepted }
          : { ok: false, reason: result?.reason || 'another-tab-active', accepted };
      }
      if (step === 'acquire') {
        // Web Locks: a cheap ifAvailable probe on every round; it succeeds
        // only once the holder released the lock or the tab closed.
        const result = await tryAcquire({ assigned: lease.assigned === true });
        if (result?.ok) {
          return {
            ok: true,
            via: released || lease.assigned ? 'handover' : mode === 'lease' ? 'expired' : 'free',
            accepted,
          };
        }
      }
      if (!accepted && now() - startedAt >= noAnswerMs) report('no-answer');
      await sleep(pollMs);
    }
  }

  return Object.freeze({
    id,
    start,
    receive,
    get accepted() {
      return accepted;
    },
    get released() {
      return released;
    },
  });
}

/**
 * Holder side. `isWriter()` is the live ownership check, `flush()` returns a
 * promise that settles once every running save was confirmed, `revoke(request)`
 * turns this tab read-only and frees (or assigns) the lock or lease.
 */
export function createHandoverHolder({
  sender,
  send,
  isWriter,
  flush,
  revoke,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  saveTimeoutMs = SINGLE_WRITER_HANDOVER_SAVE_MS,
}) {
  let serving = null;

  async function serve(request) {
    send({ v: HANDOVER_SIGNAL_VERSION, type: HANDOVER_ACCEPTED, id: request.id, sender });
    let saved = 'timeout';
    try {
      saved = await Promise.race([
        Promise.resolve()
          .then(() => flush())
          .then(
            () => 'saved',
            () => 'failed',
          ),
        sleep(saveTimeoutMs).then(() => 'timeout'),
      ]);
    } catch {
      saved = 'failed';
    }
    // Lost meanwhile (another path took the role): nothing to hand over.
    if (!isWriter()) return { ok: false, reason: 'not-writer', saved };
    revoke(request);
    send({ v: HANDOVER_SIGNAL_VERSION, type: HANDOVER_RELEASED, id: request.id, sender });
    return { ok: true, saved };
  }

  function receive(message) {
    if (!message || message.type !== HANDOVER_REQUEST || message.sender === sender) return null;
    if (serving || !isWriter()) return null;
    serving = serve(message).finally(() => {
      serving = null;
    });
    return serving;
  }

  return Object.freeze({
    receive,
    get serving() {
      return serving !== null;
    },
  });
}
