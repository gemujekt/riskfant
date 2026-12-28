#!/usr/bin/env node
// The writer role of a page opened from disk rests on times in localStorage. A tab that crashed while the
// clock ran ahead must not lock the application until the clock reaches that time again, and setting the
// clock back must not take the role from a tab that is still open.
import assert from 'node:assert/strict';
import * as lease from '../src/core/single-writer-lease.js';

const {
  SINGLE_WRITER_LEASE_TTL_MS: TTL,
  canReclaimExpiredSingleWriterLease,
  isSingleWriterLeaseLive,
  makeSingleWriterLease,
  ownsSingleWriterLease,
  renewSingleWriterLease,
} = lease;
const now = 1_800_000_000_000;
const HOUR = 3_600_000;
const held = (at) => makeSingleWriterLease({ ownerId: 'tab-first-owner', token: 'lease-first-token', now: at, ttlMs: TTL });

// Crash with the clock a day ahead.
assert.equal(isSingleWriterLeaseLive(held(now + 24 * HOUR), now), false, 'lease of a clock set back');
// Unchanged: a held lease, also after a small correction of the clock, and an expired one.
assert.equal(isSingleWriterLeaseLive(held(now), now), true);
assert.equal(isSingleWriterLeaseLive(held(now + TTL / 2), now), true, 'small clock correction');
assert.equal(isSingleWriterLeaseLive(held(now - TTL), now), false);

// The tab is still open: it takes its own lease back with the new time, unless another tab runs for the role.
const own = held(now + HOUR);
assert.equal(ownsSingleWriterLease(own, own.ownerId, own.token, now), false);
assert.equal(canReclaimExpiredSingleWriterLease(own, own.ownerId, own.token, now, []), true);
assert.equal(canReclaimExpiredSingleWriterLease(own, own.ownerId, own.token, now, ['tab-other-one']), false);
assert.equal(ownsSingleWriterLease(renewSingleWriterLease(own, now, TTL), own.ownerId, own.token, now), true);

// The same limit holds for tabs that ran for the role.
assert.equal(lease.isSingleWriterCandidateLive(now + 24 * HOUR, now), false, 'candidate of a clock set back');
assert.equal(lease.isSingleWriterCandidateLive(now - 100, now), true);
assert.equal(lease.isSingleWriterCandidateLive(now - 3 * TTL, now), false);
assert.equal(lease.isSingleWriterCandidateLive(Number.NaN, now), false);
console.log('Single writer and clock: ok');
