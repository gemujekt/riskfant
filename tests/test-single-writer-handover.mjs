#!/usr/bin/env node
/**
 * Tab hand-over of the single-writer role: protocol, fencing and
 * lost-update guard. DOM-free; the browser flow is covered by a browser test.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HANDOVER_ACCEPTED,
  HANDOVER_RELEASED,
  HANDOVER_REQUEST,
  createHandoverHolder,
  createHandoverRequester,
  decideHandoverStep,
  epochAllowsWriter,
  makeSingleWriterEpoch,
  parseHandoverSignal,
} from '../src/core/single-writer-handover.js';
import {
  SINGLE_WRITER_HANDOVER_SAVE_MS,
  SINGLE_WRITER_LEASE_TTL_MS,
  isSingleWriterLeaseLive,
  makeSingleWriterLease,
  ownsSingleWriterLease,
  renewSingleWriterLease,
} from '../src/core/single-writer-lease.js';
import { createRepositoryWriterBinding } from '../src/core/persistence/repository-writer-binding.js';
import deTranslations from '../src/i18n/de.js';
import enTranslations from '../src/i18n/en.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const bootstrap = readFileSync(resolve(root, 'src/core/single-writer-bootstrap.js'), 'utf8');
const lifecycle = readFileSync(
  resolve(root, 'src/core/persistence/assessment-lifecycle.js'),
  'utf8',
);
const TTL = SINGLE_WRITER_LEASE_TTL_MS;
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed += 1;
  console.log(`  ok ${name}`);
};

/** Virtual clock: sleep advances time, so loops run without real waiting. */
function virtualClock(start = 1_000_000) {
  let time = start;
  const timers = [];
  return {
    now: () => time,
    sleep(ms) {
      return new Promise((resolvePromise) => {
        timers.push({ at: time + ms, resolve: resolvePromise });
      });
    },
    // Advance to the next timer and resolve it (one step of the loop).
    async tick() {
      await new Promise((r) => setImmediate(r));
      timers.sort((a, b) => a.at - b.at);
      const next = timers.shift();
      if (!next) return false;
      time = Math.max(time, next.at);
      next.resolve();
      await new Promise((r) => setImmediate(r));
      return true;
    },
    advance(ms) {
      time += ms;
    },
  };
}

async function runUntil(clock, promise, maxSteps = 10_000) {
  let settled = false;
  let value;
  promise.then((result) => {
    settled = true;
    value = result;
  });
  for (let step = 0; step < maxSteps && !settled; step += 1) {
    if (!(await clock.tick())) await new Promise((r) => setImmediate(r));
  }
  assert.equal(settled, true, 'protocol must settle');
  return value;
}

console.log('\n=== Single-writer tab hand-over ===\n');

await check('signals are validated (version, type, ids, request carries owner and token)', () => {
  const base = { v: 1, id: 'handover-12345678', sender: 'tab-12345678' };
  assert.equal(parseHandoverSignal({ ...base, type: HANDOVER_ACCEPTED }).type, HANDOVER_ACCEPTED);
  assert.equal(
    parseHandoverSignal(JSON.stringify({ ...base, type: HANDOVER_RELEASED })).type,
    HANDOVER_RELEASED,
  );
  assert.equal(parseHandoverSignal({ ...base, type: HANDOVER_REQUEST }), null);
  assert.equal(
    parseHandoverSignal({
      ...base,
      type: HANDOVER_REQUEST,
      ownerId: 'tab-abcdefgh',
      token: 'lease-abcdefgh',
    }).ownerId,
    'tab-abcdefgh',
  );
  assert.equal(parseHandoverSignal({ ...base, v: 2, type: HANDOVER_ACCEPTED }), null);
  assert.equal(parseHandoverSignal({ ...base, type: 'steal' }), null);
  assert.equal(parseHandoverSignal({ ...base, id: 'x', type: HANDOVER_ACCEPTED }), null);
  assert.equal(parseHandoverSignal('{broken'), null);
  assert.equal(parseHandoverSignal(null), null);
});

await check('writer epoch: absent never names another writer, a foreign one always does', () => {
  const own = makeSingleWriterEpoch('tab-aaaaaaaa', 'lease-aaaaaaaa');
  assert.equal(epochAllowsWriter(null, 'tab-aaaaaaaa', 'lease-aaaaaaaa'), true);
  assert.equal(epochAllowsWriter(own, 'tab-aaaaaaaa', 'lease-aaaaaaaa'), true);
  assert.equal(
    epochAllowsWriter(
      makeSingleWriterEpoch('tab-bbbbbbbb', 'lease-bbbbbbbb'),
      'tab-aaaaaaaa',
      'lease-aaaaaaaa',
    ),
    false,
  );
  assert.equal(
    epochAllowsWriter(
      makeSingleWriterEpoch('tab-aaaaaaaa', 'lease-zzzzzzzz'),
      'tab-aaaaaaaa',
      'lease-aaaaaaaa',
    ),
    false,
    'an earlier session of the same tab id is foreign',
  );
});

await check(
  'decision: a live foreign lease is never acquired, a Web Lock never stolen early',
  () => {
    for (let elapsed = 0; elapsed < TTL * 3; elapsed += 250) {
      const lease = decideHandoverStep({
        mode: 'lease',
        now: 10_000 + elapsed,
        startedAt: 10_000,
        leaseLive: true,
        leaseAssigned: false,
      });
      assert.equal(lease, 'wait', `lease at ${elapsed} ms`);
      const lease2 = decideHandoverStep({
        mode: 'lease',
        now: 10_000 + elapsed,
        startedAt: 10_000,
        released: true,
        leaseLive: true,
      });
      assert.equal(lease2, 'wait', `released but a third tab holds a live lease at ${elapsed} ms`);
    }
    for (let elapsed = 0; elapsed < TTL; elapsed += 250) {
      const lock = decideHandoverStep({ mode: 'web-locks', now: elapsed, startedAt: 0 });
      assert.notEqual(lock, 'steal', `web lock at ${elapsed} ms`);
      assert.equal(lock, 'acquire', 'only the free lock (ifAvailable) is tried');
    }
    assert.equal(decideHandoverStep({ mode: 'web-locks', now: TTL, startedAt: 0 }), 'steal');
    assert.equal(
      decideHandoverStep({ mode: 'web-locks', now: TTL, startedAt: 0, released: true }),
      'acquire',
      'a released lock is acquired, not stolen',
    );
    assert.equal(
      decideHandoverStep({ mode: 'lease', now: 1, startedAt: 0, leaseAssigned: true }),
      'acquire',
    );
    assert.equal(
      decideHandoverStep({ mode: 'lease', now: 1, startedAt: 0, leaseLive: false }),
      'acquire',
      'an expired lease goes through the guarded election',
    );
    assert.equal(decideHandoverStep({ mode: 'lease', now: TTL * 3, startedAt: 0 }), 'give-up');
    assert.equal(decideHandoverStep({ mode: 'unknown', now: 0, startedAt: 0 }), 'give-up');
  },
);

/**
 * Two simulated tabs on one shared storage (lease mode): the holder saves
 * (the flush settles after `saveMs`), then revokes and assigns the lease;
 * the requester acquires only afterwards.
 */
function twoTabs({ mode, holderAnswers = true, saveMs = 300 } = {}) {
  const clock = virtualClock();
  const shared = new Map();
  const events = [];
  const holder = { ownerId: 'tab-holder01', token: 'lease-holder01', writer: true };
  const requester = { ownerId: 'tab-request1', token: 'lease-request1' };
  let lockHolder = holder.ownerId;
  shared.set(
    'lease',
    makeSingleWriterLease({
      ownerId: holder.ownerId,
      token: holder.token,
      now: clock.now(),
      ttlMs: TTL,
    }),
  );
  const bus = { toHolder: () => {}, toRequester: () => {} };

  const holderSide = createHandoverHolder({
    sender: holder.ownerId,
    send: (message) => bus.toRequester(message),
    isWriter: () => holder.writer,
    flush: async () => {
      events.push('flush-start');
      await clock.sleep(saveMs);
      events.push('flush-confirmed');
    },
    revoke: (request) => {
      holder.writer = false; // read-only first
      events.push('holder-read-only');
      if (mode === 'lease') {
        shared.set(
          'lease',
          makeSingleWriterLease({
            ownerId: request.ownerId,
            token: request.token,
            now: clock.now(),
            ttlMs: TTL,
          }),
        );
      } else {
        lockHolder = null;
      }
      events.push('released');
    },
    sleep: clock.sleep,
  });
  if (holderAnswers) bus.toHolder = (message) => void holderSide.receive(message);

  const requesterSide = createHandoverRequester({
    mode,
    ownerId: requester.ownerId,
    token: requester.token,
    id: 'handover-test0001',
    send: (message) => bus.toHolder(message),
    readLeaseState: () => {
      const lease = shared.get('lease');
      return {
        live: isSingleWriterLeaseLive(lease, clock.now()),
        assigned: ownsSingleWriterLease(lease, requester.ownerId, requester.token, clock.now()),
      };
    },
    tryAcquire: async ({ assigned }) => {
      if (mode === 'lease') {
        if (assigned) {
          events.push('requester-acquired');
          return { ok: true };
        }
        const lease = shared.get('lease');
        if (isSingleWriterLeaseLive(lease, clock.now()))
          return { ok: false, reason: 'another-tab-active' };
        shared.set(
          'lease',
          makeSingleWriterLease({
            ownerId: requester.ownerId,
            token: requester.token,
            now: clock.now(),
            ttlMs: TTL,
          }),
        );
        events.push('requester-acquired');
        return { ok: true };
      }
      if (lockHolder) return { ok: false, reason: 'another-tab-active' };
      lockHolder = requester.ownerId;
      events.push('requester-acquired');
      return { ok: true };
    },
    steal: async () => {
      lockHolder = requester.ownerId;
      events.push('requester-stole');
      return { ok: true };
    },
    now: clock.now,
    sleep: clock.sleep,
  });
  bus.toRequester = (message) => requesterSide.receive(message);
  return {
    clock,
    shared,
    events,
    holder,
    requester,
    requesterSide,
    holderSide,
    closeHolder() {
      lockHolder = null;
      holder.writer = false;
    },
  };
}

for (const mode of ['lease', 'web-locks']) {
  await check(
    `${mode}: holder saves, turns read-only and releases before the requester acquires`,
    async () => {
      const sim = twoTabs({ mode, saveMs: 800 });
      const result = await runUntil(sim.clock, sim.requesterSide.start());
      assert.equal(result.ok, true);
      assert.equal(result.via, 'handover');
      assert.deepEqual(sim.events, [
        'flush-start',
        'flush-confirmed',
        'holder-read-only',
        'released',
        'requester-acquired',
      ]);
      assert.equal(sim.holder.writer, false);
    },
  );
}

await check(
  'holder: a save that never confirms is bounded; the hand-over still completes',
  async () => {
    const clock = virtualClock();
    const sent = [];
    let writer = true;
    const holder = createHandoverHolder({
      sender: 'tab-holder02',
      send: (message) => sent.push(message.type),
      isWriter: () => writer,
      flush: () => new Promise(() => {}),
      revoke: () => {
        writer = false;
      },
      sleep: clock.sleep,
    });
    const request = {
      v: 1,
      type: HANDOVER_REQUEST,
      id: 'handover-test0002',
      sender: 'tab-request2',
      ownerId: 'tab-request2',
      token: 'lease-request2',
    };
    const serving = holder.receive(request);
    assert.equal(
      holder.receive({ ...request, id: 'handover-test0003' }),
      null,
      'one hand-over at a time',
    );
    const outcome = await runUntil(clock, serving);
    assert.deepEqual(outcome, { ok: true, saved: 'timeout' });
    assert.deepEqual(sent, [HANDOVER_ACCEPTED, HANDOVER_RELEASED]);
    assert.ok(SINGLE_WRITER_HANDOVER_SAVE_MS < TTL, 'the save bound stays below the lease period');
    assert.equal(writer, false);
  },
);

await check('holder: a tab that is not the writer never answers', () => {
  const holder = createHandoverHolder({
    sender: 'tab-holder03',
    send: () => assert.fail('must not send'),
    isWriter: () => false,
    flush: () => assert.fail('must not flush'),
    revoke: () => assert.fail('must not revoke'),
  });
  assert.equal(
    holder.receive({
      v: 1,
      type: HANDOVER_REQUEST,
      id: 'handover-x0000001',
      sender: 'tab-request3',
      ownerId: 'tab-request3',
      token: 'lease-request3',
    }),
    null,
  );
});

await check('lease: a hung holder is overtaken only after its lease expired', async () => {
  const sim = twoTabs({ mode: 'lease', holderAnswers: false });
  // The holder renewed once shortly before it hung.
  sim.clock.advance(5_000);
  sim.shared.set('lease', renewSingleWriterLease(sim.shared.get('lease'), sim.clock.now(), TTL));
  const expiresAt = sim.shared.get('lease').expiresAt;
  const requestedAt = sim.clock.now();
  let acquiredAt = null;
  const started = sim.requesterSide.start().then((result) => {
    acquiredAt = sim.clock.now();
    return result;
  });
  const result = await runUntil(sim.clock, started);
  assert.equal(result.ok, true);
  assert.equal(result.via, 'expired');
  assert.ok(acquiredAt >= expiresAt, `acquired at ${acquiredAt}, lease expired at ${expiresAt}`);
  assert.ok(acquiredAt - requestedAt <= TTL + 500, 'not later than the lease period plus one poll');
});

await check(
  'lease: a holder that keeps renewing but never answers is never overtaken',
  async () => {
    const sim = twoTabs({ mode: 'lease', holderAnswers: false });
    const started = sim.requesterSide.start();
    let settled = null;
    started.then((value) => {
      settled = value;
    });
    for (let step = 0; step < 2_000 && !settled; step += 1) {
      // Heartbeat every 2 s of virtual time.
      if (sim.clock.now() % 2_000 < 100) {
        sim.shared.set(
          'lease',
          renewSingleWriterLease(sim.shared.get('lease'), sim.clock.now(), TTL),
        );
      }
      await sim.clock.tick();
    }
    assert.equal(settled?.ok, false, 'the live holder keeps the role');
    assert.ok(!sim.events.includes('requester-acquired'));
  },
);

await check('web-locks: a hung holder is stolen from only after one lease period', async () => {
  const sim = twoTabs({ mode: 'web-locks', holderAnswers: false });
  const requestedAt = sim.clock.now();
  let at = null;
  const result = await runUntil(
    sim.clock,
    sim.requesterSide.start().then((value) => {
      at = sim.clock.now();
      return value;
    }),
  );
  assert.equal(result.ok, true);
  assert.equal(result.via, 'steal');
  assert.ok(at - requestedAt >= TTL, `stolen after ${at - requestedAt} ms`);
  assert.deepEqual(sim.events, ['requester-stole']);
});

await check(
  'web-locks: a closed holder (free lock) is acquired at once without stealing',
  async () => {
    const sim = twoTabs({ mode: 'web-locks', holderAnswers: false });
    sim.closeHolder(); // the browser released the lock of the closed tab
    const requestedAt = sim.clock.now();
    const result = await runUntil(sim.clock, sim.requesterSide.start());
    assert.equal(result.ok, true);
    assert.equal(result.via, 'free');
    assert.ok(sim.clock.now() - requestedAt < TTL);
    assert.deepEqual(sim.events, ['requester-acquired']);
  },
);

// ── Fencing and lost update (IndexedDB repository through the real binding) ──

/** In-memory repository with the lease and fence semantics of the commit transaction. */
function fencedRepository(db, writerId) {
  let fence = null;
  const leaseLive = () => db.lease && db.lease.expiresAt > db.now();
  return {
    async acquireWriter() {
      if (leaseLive() && db.lease.owner !== writerId) {
        return { ok: false, reason: 'writer-conflict', expiresAt: db.lease.expiresAt };
      }
      const previous = db.lease ? { owner: db.lease.owner, fence: db.lease.fence } : null;
      db.fence += 1;
      fence = db.fence;
      db.lease = { owner: writerId, fence, expiresAt: db.now() + TTL };
      return { ok: true, fence, previous };
    },
    async renewWriter() {
      if (!db.lease || db.lease.owner !== writerId || db.lease.fence !== fence) {
        return { ok: false, reason: 'writer-conflict' };
      }
      db.lease.expiresAt = db.now() + TTL;
      return { ok: true, fence };
    },
    async releaseWriter() {
      if (db.lease?.owner === writerId && db.lease.fence === fence) db.lease.expiresAt = 0;
      return { ok: true };
    },
    async load() {
      return { ok: true, document: { ...db.document }, revision: db.revision };
    },
    async saveRevision(request) {
      // Fence check inside the (simulated) transaction.
      if (!db.lease || db.lease.owner !== writerId || db.lease.fence !== fence) {
        return { ok: false, reason: 'writer-conflict' };
      }
      Object.assign(db.document, request.cells);
      db.revision += 1;
      if (request.releaseLease) db.lease.expiresAt = 0;
      return { ok: true, revision: db.revision };
    },
    async createCheckpoint() {
      return { ok: true };
    },
  };
}

await check(
  'lost update: after the hand-over a late timer of the old tab cannot write',
  async () => {
    let time = 1_000;
    const db = { now: () => time, lease: null, fence: 0, revision: 0, document: {} };
    const local = new Map(); // shared localStorage (epoch)
    const epochKey = 'epoch';
    const tabA = { ownerId: 'tab-aaaaaaa1', token: 'lease-aaaaaaa1', role: true };
    const tabB = { ownerId: 'tab-bbbbbbb1', token: 'lease-bbbbbbb1', role: false };
    // Ownership as the bootstrap computes it: role state and writer epoch.
    const owns = (tab) => () => ({
      ok: tab.role && epochAllowsWriter(local.get(epochKey) ?? null, tab.ownerId, tab.token),
    });
    const timers = { setInterval: () => 1, clearInterval: () => {}, setTimeout: (fn) => fn() };
    local.set(epochKey, makeSingleWriterEpoch(tabA.ownerId, tabA.token));
    const bindingA = createRepositoryWriterBinding({
      repository: fencedRepository(db, 'writer-aaaaaaaa'),
      writerId: 'writer-aaaaaaaa',
      assertOwnership: owns(tabA),
      now: () => time,
      timers,
    });
    assert.equal((await bindingA.acquire()).ok, true);
    assert.equal((await bindingA.repository.saveRevision({ cells: { title: 'A1' } })).ok, true);

    // Hand-over: A commits its last input in the lifecycle commit, which
    // releases the lease in the same transaction, then turns read-only.
    bindingA.beginRelease();
    const lifecycleCommit = await bindingA.repository.saveRevision({
      cells: { note: 'A last keystroke' },
      releaseLease: true,
    });
    assert.equal(lifecycleCommit.ok, true);
    tabA.role = false;

    // B takes the role: epoch first, then the repository lease, then a fresh load.
    tabB.role = true;
    local.set(epochKey, makeSingleWriterEpoch(tabB.ownerId, tabB.token));
    const bindingB = createRepositoryWriterBinding({
      repository: fencedRepository(db, 'writer-bbbbbbbb'),
      writerId: 'writer-bbbbbbbb',
      assertOwnership: owns(tabB),
      now: () => time,
      timers,
    });
    const acquiredB = await bindingB.acquire();
    assert.equal(acquiredB.ok, true, 'the released lease is free at once');
    const loaded = await bindingB.repository.load();
    assert.deepEqual(
      loaded.document,
      { title: 'A1', note: 'A last keystroke' },
      'B sees every save of A',
    );
    assert.equal((await bindingB.repository.saveRevision({ cells: { title: 'B1' } })).ok, true);

    // A's late autosave timer fires after the hand-over.
    time += 1_000;
    const late = await bindingA.repository.saveRevision({ cells: { title: 'A stale' } });
    assert.equal(late.ok, false);
    assert.equal(late.reason, 'writer-conflict');
    const lateCheckpoint = await bindingA.repository.createCheckpoint('x', 1);
    assert.equal(lateCheckpoint.ok, false);
    assert.equal(db.document.title, 'B1', "B's edit is not overwritten");

    // Even if A still believed to own the role (abort not yet processed), the
    // foreign epoch refuses the write before it reaches the repository.
    tabA.role = true;
    const fenced = await bindingA.repository.saveRevision({ cells: { title: 'A stale 2' } });
    assert.equal(fenced.ok, false);
    assert.equal(fenced.cause, 'single-writer-required');
    assert.equal(db.document.title, 'B1');
  },
);

await check(
  'lost update: a steal after the lease period is fenced by epoch and transaction',
  async () => {
    let time = 1_000;
    const db = { now: () => time, lease: null, fence: 0, revision: 0, document: {} };
    const local = new Map();
    const tabA = { ownerId: 'tab-aaaaaaa2', token: 'lease-aaaaaaa2' };
    const tabB = { ownerId: 'tab-bbbbbbb2', token: 'lease-bbbbbbb2' };
    const timers = { setInterval: () => 1, clearInterval: () => {}, setTimeout: (fn) => fn() };
    local.set('epoch', makeSingleWriterEpoch(tabA.ownerId, tabA.token));
    const ownsA = () => ({ ok: epochAllowsWriter(local.get('epoch'), tabA.ownerId, tabA.token) });
    const repoA = fencedRepository(db, 'writer-aaaaaaa2');
    const bindingA = createRepositoryWriterBinding({
      repository: repoA,
      writerId: 'writer-aaaaaaa2',
      assertOwnership: ownsA,
      now: () => time,
      timers,
    });
    await bindingA.acquire();
    await bindingA.repository.saveRevision({ cells: { title: 'A1' } });
    // A hangs; B steals after the lease period and writes its epoch.
    time += TTL + 1;
    local.set('epoch', makeSingleWriterEpoch(tabB.ownerId, tabB.token));
    const bindingB = createRepositoryWriterBinding({
      repository: fencedRepository(db, 'writer-bbbbbbb2'),
      writerId: 'writer-bbbbbbb2',
      assertOwnership: () => ({ ok: true }),
      now: () => time,
      timers,
    });
    assert.equal((await bindingB.acquire()).ok, true, 'the expired repository lease is taken');
    await bindingB.repository.saveRevision({ cells: { title: 'B1' } });
    // A resumes: its queued timer writes through the binding and directly.
    assert.equal(
      (await bindingA.repository.saveRevision({ cells: { title: 'A late' } })).ok,
      false,
    );
    assert.equal(
      (await repoA.saveRevision({ cells: { title: 'A raw' } })).ok,
      false,
      'fence in the transaction',
    );
    assert.equal(db.document.title, 'B1');
  },
);

await check(
  'bootstrap wiring: hand-over only, read-only before release, epoch in every write',
  () => {
    // The hand-over is offered for Web Locks and the lease alike.
    assert.match(
      bootstrap,
      /function handoverAvailable\(mode, reason\) \{\s*return \(\s*\(mode === 'web-locks' \|\| mode === 'lease'\) &&/,
    );
    // No explicit steal takeover: the role changes only through the hand-over.
    assert.doesNotMatch(bootstrap, /takeoverAvailable/);
    assert.doesNotMatch(bootstrap, /data-action="single-writer-takeover"/);
    assert.match(bootstrap, /data-action="single-writer-handover"/);
    assert.match(bootstrap, /data-action="single-writer-reclaim"/);
    // Read-only state precedes the release of lock or lease.
    const revoke = bootstrap.slice(bootstrap.indexOf('function revokeForHandover('));
    const readOnlyAt = revoke.indexOf("transition('lost', 'handed-over')");
    assert.ok(readOnlyAt > 0);
    assert.ok(readOnlyAt < revoke.indexOf('fallbackRaw.setItem(LEASE_KEY'));
    assert.ok(readOnlyAt < revoke.indexOf('releaseLock()'));
    // The epoch is checked inside the ownership check of every storage write.
    assert.match(bootstrap, /status\.mode === 'web-locks' && !epochIsOwn\(\)/);
    assert.match(
      bootstrap,
      /writeOwnEpoch\(\);\s*if \(!finish\(\{ supported: true, ok: true, mode: 'web-locks' \}\)\)/,
    );
    // The holder waits for the lifecycle commit through the release boundary.
    assert.match(bootstrap, /reason: 'handover',\s*waitUntil\(promise\)/);
    assert.match(lifecycle, /waitUntil\?\.\(handedOver\.then\(\(\) => store\.whenIdle\(\)\)/);
    assert.match(lifecycle, /if \(!handover\) \{\s*writeWriterHandoff/);
    // A requester never steals a lease; only Web Locks steal, after the period.
    assert.match(bootstrap, /steal: \(\) => acquireWebLock\(\{ steal: true \}\)/);
    assert.match(
      bootstrap,
      /if \(mode === 'lease'\) return assigned \? \{ ok: true \} : acquireFallbackLease\(\);/,
    );
  },
);

await check('copy: DE/EN keys of the hand-over exist and follow the text rules', () => {
  const keys = Object.keys(deTranslations).filter(
    (key) =>
      key.startsWith('singleWriter.handover') ||
      key.startsWith('singleWriter.handedOver') ||
      key === 'singleWriter.reclaim' ||
      key === 'singleWriter.state.handedOver',
  );
  assert.ok(keys.length >= 14, `found ${keys.length}`);
  for (const key of keys) {
    for (const [lang, dict] of [
      ['de', deTranslations],
      ['en', enTranslations],
    ]) {
      const value = dict[key];
      assert.equal(typeof value, 'string', `${lang} ${key}`);
      assert.doesNotMatch(value, /·|–|—| - /u, `${lang} ${key}: no middle dot or dashes`);
      assert.doesNotMatch(
        value,
        /lease|epoch|web lock|token|IndexedDB/iu,
        `${lang} ${key}: no internals`,
      );
    }
  }
  assert.equal(deTranslations['singleWriter.handover'], 'Hier weiterarbeiten');
  assert.equal(deTranslations['singleWriter.handedOver.title'], 'In einem anderen Tab übernommen');
  assert.equal(deTranslations['singleWriter.reclaim'], 'Hier wieder übernehmen');
  assert.match(deTranslations['singleWriter.handoverHint'], /speichert der andere Tab zuerst/);
  assert.match(deTranslations['singleWriter.handoverHint'], /schreibgeschützt/);
  assert.equal(enTranslations['singleWriter.handover'], 'Continue here');
});

console.log(`\nSingle-writer hand-over: ${passed} checks passed\n`);
