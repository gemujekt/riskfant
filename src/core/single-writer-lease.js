/**
 * Pure lease helpers for the fail-closed single-writer bootstrap.
 *
 * The productive browser path prefers the Web Locks API. These helpers are
 * deliberately DOM-free so the fallback contract can be tested without
 * booting the application or touching real browser storage.
 */

export const SINGLE_WRITER_LEASE_VERSION = 1;
export const SINGLE_WRITER_LEASE_KEY = '__rkf_single_writer_lease_v1__';
export const SINGLE_WRITER_CANDIDATE_PREFIX = '__rkf_single_writer_candidate_v1__:';
export const SINGLE_WRITER_CHANNEL = 'rkf-single-writer-v1';
// Hand-over of the writer role between tabs (core/single-writer-handover.js):
// writer epoch (Web-Locks fencing), signal cell (storage-event fallback of
// the hand-over channel) and the one-shot reclaim intent in sessionStorage.
export const SINGLE_WRITER_EPOCH_KEY = '__rkf_single_writer_epoch_v1__';
export const SINGLE_WRITER_SIGNAL_KEY = '__rkf_single_writer_signal_v1__';
export const SINGLE_WRITER_TAKEOVER_INTENT_KEY = '__rkf_single_writer_takeover_v1__';
export const SINGLE_WRITER_HANDOVER_CHANNEL = 'rkf-single-writer-handover-v1';

export const SINGLE_WRITER_HEARTBEAT_MS = 2_000;
export const SINGLE_WRITER_LEASE_TTL_MS = 12_000;
export const SINGLE_WRITER_ELECTION_MS = 260;
export const SINGLE_WRITER_SETTLE_MS = 180;
export const SINGLE_WRITER_PROBE_MS = 420;
// The holder waits at most this long for its running saves before it hands
// over anyway (the emergency journal keeps unsaved cells); always below the
// lease period, so a cooperative hand-over never reaches the forced path.
export const SINGLE_WRITER_HANDOVER_SAVE_MS = 8_000;
export const SINGLE_WRITER_HANDOVER_POLL_MS = 100;
export const SINGLE_WRITER_HANDOVER_NO_ANSWER_MS = 1_500;
export const SINGLE_WRITER_TAKEOVER_INTENT_MS = 60_000;

function finiteTimestamp(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Parse and validate a persisted lease. Invalid or future schema values are
 * treated as absent authority, never as a writer grant.
 */
export function parseSingleWriterLease(raw) {
  if (typeof raw !== 'string' || raw === '') return null;
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value.version !== SINGLE_WRITER_LEASE_VERSION ||
    typeof value.ownerId !== 'string' ||
    value.ownerId.length < 8 ||
    typeof value.token !== 'string' ||
    value.token.length < 8
  ) {
    return null;
  }
  const createdAt = finiteTimestamp(value.createdAt);
  const heartbeatAt = finiteTimestamp(value.heartbeatAt);
  const expiresAt = finiteTimestamp(value.expiresAt);
  if (createdAt == null || heartbeatAt == null || expiresAt == null || expiresAt < heartbeatAt) {
    return null;
  }
  return {
    version: SINGLE_WRITER_LEASE_VERSION,
    ownerId: value.ownerId,
    token: value.token,
    createdAt,
    heartbeatAt,
    expiresAt,
  };
}

// All tabs share one clock and set a lease or a candidacy for one period at a time. One that reaches
// further ahead was written before the clock was set back and says nothing about a living tab.
const CLOCK_SET_BACK_MS = SINGLE_WRITER_LEASE_TTL_MS * 2;

export function isSingleWriterLeaseLive(lease, now = Date.now()) {
  return Boolean(
    lease &&
      Number.isFinite(now) &&
      lease.expiresAt > now &&
      lease.expiresAt <= now + CLOCK_SET_BACK_MS,
  );
}

/** A contender of the election counts for two periods after its start. */
export function isSingleWriterCandidateLive(createdAt, now = Date.now()) {
  return Number.isFinite(createdAt) && Math.abs(now - createdAt) <= CLOCK_SET_BACK_MS;
}

export function ownsSingleWriterLease(lease, ownerId, token, now = Date.now()) {
  return Boolean(
    isSingleWriterLeaseLive(lease, now) && lease.ownerId === ownerId && lease.token === token,
  );
}

/**
 * A writer whose own lease merely expired may renew it. Background tabs,
 * App Nap and system sleep throttle the 2 s heartbeat timer far beyond the
 * 12 s TTL, although no other tab exists. The lease still carries this tab's
 * owner and token, so no other tab has claimed authority since: a successful
 * claim always overwrites owner and token. A running election by another tab
 * (a live foreign candidate) forbids the renewal; that tab then wins.
 */
export function canReclaimExpiredSingleWriterLease(
  lease,
  ownerId,
  token,
  now = Date.now(),
  foreignCandidates = [],
) {
  return Boolean(
    lease &&
    lease.ownerId === ownerId &&
    lease.token === token &&
    !isSingleWriterLeaseLive(lease, now) &&
    Array.isArray(foreignCandidates) &&
    foreignCandidates.length === 0,
  );
}

export function makeSingleWriterLease({ ownerId, token, now = Date.now(), ttlMs }) {
  const safeTtl = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : SINGLE_WRITER_LEASE_TTL_MS;
  return {
    version: SINGLE_WRITER_LEASE_VERSION,
    ownerId,
    token,
    createdAt: now,
    heartbeatAt: now,
    expiresAt: now + safeTtl,
  };
}

export function renewSingleWriterLease(lease, now = Date.now(), ttlMs) {
  const safeTtl = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : SINGLE_WRITER_LEASE_TTL_MS;
  return {
    ...lease,
    version: SINGLE_WRITER_LEASE_VERSION,
    heartbeatAt: now,
    expiresAt: now + safeTtl,
  };
}

/**
 * Stable election: the lexicographically smallest active contender wins.
 * Existing live leases always take precedence in the browser coordinator;
 * this helper only resolves a simultaneous no-lease claim window.
 */
export function electSingleWriterCandidate(candidates) {
  const valid = [
    ...new Set((candidates || []).filter((value) => typeof value === 'string' && value)),
  ];
  valid.sort();
  return valid[0] || null;
}
