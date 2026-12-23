/** Repository connection with payload-proportional transaction timeouts.
 * indexed-db.js applies one timeout per connection. A timeout is an
 * indeterminate outcome, so large strict commits get a longer deadline: such
 * transactions run on an additional connection to the same database whose
 * timeout covers the payload (rounded up to 10 s steps). The shared
 * lifecycle module stays unchanged for every other consumer.
 */
import { createIndexedDbConnection } from './indexed-db.js';
import { SINGLE_WRITER_LEASE_TTL_MS } from '../single-writer-lease.js';

export const BASE_TRANSACTION_TIMEOUT_MS = 10_000;
// Writer lease of one scope, shared by the repository and the migration so
// both extend it by the same amount. Coupled to the single-writer TTL:
// a repository writer never outlives the application writer by more than
// the coordination grace period.
export const REPOSITORY_LEASE_MS = SINGLE_WRITER_LEASE_TTL_MS;
// The writer binding renews the lease well before it expires.
export const REPOSITORY_LEASE_RENEW_MS = 5_000;

/** +1 s per started MiB of prepared payload on top of the base timeout. */
export function payloadTimeoutMs(bytes, baseMs = BASE_TRANSACTION_TIMEOUT_MS) {
  const size = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  return baseMs + Math.ceil(size / (1024 * 1024)) * 1_000;
}

export function createRepositoryConnection(options) {
  const baseMs = Number.isFinite(options.timeoutMs)
    ? options.timeoutMs
    : BASE_TRANSACTION_TIMEOUT_MS;
  const base = createIndexedDbConnection({ ...options, timeoutMs: baseMs });
  const extended = new Map();

  function forTimeout(requestedMs) {
    if (!Number.isFinite(requestedMs) || requestedMs <= baseMs) return base;
    // Few, coarse deadlines (10 s steps) keep the number of connections small.
    const timeoutMs = Math.ceil(requestedMs / 10_000) * 10_000;
    let connection = extended.get(timeoutMs);
    if (!connection) {
      connection = createIndexedDbConnection({ ...options, timeoutMs });
      extended.set(timeoutMs, connection);
    }
    return connection;
  }

  return {
    open: () => base.open(),
    close() {
      base.close();
      for (const connection of extended.values()) connection.close();
      extended.clear();
    },
    transaction(stores, mode, enqueue, { timeoutMs, ...rest } = {}) {
      return forTimeout(timeoutMs).transaction(stores, mode, enqueue, rest);
    },
  };
}
