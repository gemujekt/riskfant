#!/usr/bin/env node
/**
 * Writer binding of the IndexedDB working store:
 * visible wait for a foreign lease, renewal only under single-writer
 * ownership, `writer-conflict` as a lost state that blocks commits until the
 * lease is acquired again, retry with the same operationId only after a
 * continuous re-acquisition, read-only with rehydration after a foreign
 * interlude, lifecycle hand-over and the reload hand-over through
 * sessionStorage. Runs against a lease double with the semantics of
 * createAssessmentRepository (shared lease record, fence in the commit).
 */
import assert from 'node:assert/strict';
import {
  createRepositoryWriterBinding,
  createWriterId,
  takeWriterHandoff,
  writeWriterHandoff,
  WRITER_BINDING_STATES as STATES,
  WRITER_HANDOFF_KEY,
} from '../src/core/persistence/repository-writer-binding.js';
import {
  REPOSITORY_LEASE_MS,
  REPOSITORY_LEASE_RENEW_MS,
} from '../src/core/persistence/repository-connection.js';
import { SINGLE_WRITER_LEASE_TTL_MS } from '../src/core/single-writer-lease.js';

let passed = 0;
async function test(name, run) {
  await run();
  passed += 1;
  console.log(`  ok ${name}`);
}

/** Shared lease record of one scope, as in the meta store. */
function createLeaseWorld() {
  const world = { now: 1_000_000, lease: null, revision: 0, saves: [] };
  world.repository = (writerId) => {
    let fence = null;
    return {
      async acquireWriter({ bumpFence = false, takeOver = false } = {}) {
        const previous = world.lease;
        if (
          previous &&
          previous.owner !== writerId &&
          previous.expiresAt > world.now &&
          !takeOver
        ) {
          return {
            ok: false,
            reason: 'writer-conflict',
            phase: 'lease',
            expiresAt: previous.expiresAt,
          };
        }
        const nextFence =
          previous?.owner === writerId && previous.expiresAt > world.now && !bumpFence
            ? previous.fence
            : (previous?.fence || 0) + 1;
        world.lease = {
          owner: writerId,
          fence: nextFence,
          expiresAt: world.now + REPOSITORY_LEASE_MS,
        };
        fence = nextFence;
        return {
          ok: true,
          fence: nextFence,
          previous: previous ? { ...previous } : null,
        };
      },
      async renewWriter() {
        const lease = world.lease;
        if (
          !lease ||
          lease.owner !== writerId ||
          lease.fence !== fence ||
          lease.expiresAt <= world.now
        ) {
          return { ok: false, reason: 'writer-conflict', phase: 'lease', preservation: 'verified' };
        }
        lease.expiresAt = world.now + REPOSITORY_LEASE_MS;
        return { ok: true, fence };
      },
      async releaseWriter() {
        if (world.lease?.owner === writerId && world.lease.fence === fence)
          world.lease.expiresAt = 0;
        fence = null;
        return { ok: true };
      },
      async saveRevision(request) {
        const lease = world.lease;
        if (
          fence === null ||
          !lease ||
          lease.owner !== writerId ||
          lease.fence !== fence ||
          lease.expiresAt <= world.now
        ) {
          return {
            ok: false,
            reason: 'writer-conflict',
            phase: 'commit',
            preservation: 'verified',
          };
        }
        if (world.revision !== request.expectedRevision) {
          return { ok: false, reason: 'conflict', phase: 'commit', preservation: 'verified' };
        }
        world.revision += 1;
        world.saves.push({ writerId, operationId: request.operationId, fence });
        lease.expiresAt = request.releaseLease ? 0 : world.now + REPOSITORY_LEASE_MS;
        if (request.releaseLease) fence = null;
        return { ok: true, revision: world.revision };
      },
      async createCheckpoint() {
        return { ok: true };
      },
      load: async () => ({ ok: false, reason: 'missing' }),
    };
  };
  return world;
}

function createTimers(world) {
  const intervals = new Map();
  let counter = 0;
  return {
    setInterval(fn, ms) {
      counter += 1;
      intervals.set(counter, { fn, ms });
      return counter;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    setTimeout(fn, ms) {
      // Sleeping advances the shared clock (no real waiting).
      world.now += ms;
      Promise.resolve().then(fn);
      return 0;
    },
    clearTimeout() {},
    async runIntervals() {
      for (const { fn } of [...intervals.values()]) await fn();
      await new Promise((resolve) => setImmediate(resolve));
    },
    get active() {
      return intervals.size;
    },
  };
}

function bind(world, writerId, { owns = () => true } = {}) {
  const timers = createTimers(world);
  const binding = createRepositoryWriterBinding({
    repository: world.repository(writerId),
    writerId,
    assertOwnership: () => ({ ok: owns() }),
    now: () => world.now,
    timers,
  });
  return { binding, timers };
}

console.log('Repository writer binding (S3b)');

await test('the repository lease is coupled to the single-writer TTL and renewed well before', () => {
  assert.equal(REPOSITORY_LEASE_MS, SINGLE_WRITER_LEASE_TTL_MS);
  assert.ok(REPOSITORY_LEASE_RENEW_MS * 2 < REPOSITORY_LEASE_MS);
});

await test('acquire on a free lease is immediate; renewal runs only while owning the single writer', async () => {
  const world = createLeaseWorld();
  let owns = true;
  const { binding, timers } = bind(world, 'writer-tab-aaaaaaaa', { owns: () => owns });
  const acquired = await binding.acquire();
  assert.equal(acquired.ok, true);
  assert.equal(acquired.fence, 1);
  assert.equal(acquired.previous, null);
  assert.equal(binding.state, STATES.WRITER);
  world.now += REPOSITORY_LEASE_RENEW_MS;
  await timers.runIntervals();
  assert.equal(world.lease.expiresAt, world.now + REPOSITORY_LEASE_MS, 'renewed');
  owns = false;
  const before = world.lease.expiresAt;
  world.now += REPOSITORY_LEASE_RENEW_MS;
  await timers.runIntervals();
  assert.equal(world.lease.expiresAt, before, 'no renewal without single-writer ownership');
  assert.equal(timers.active, 0, 'the renewal stopped');
});

await test('a foreign lease is awaited visibly until it expired, then taken with a new fence', async () => {
  const world = createLeaseWorld();
  const other = bind(world, 'writer-other-aaaaaaa');
  await other.binding.acquire();
  other.binding.stop();
  const waits = [];
  const { binding } = bind(world, 'writer-tab-bbbbbbbb');
  const acquired = await binding.acquire({ onWait: (state) => waits.push(state) });
  assert.equal(acquired.ok, true);
  assert.equal(acquired.fence, 2, 'the fence advances past the previous writer');
  assert.deepEqual(acquired.previous.owner, 'writer-other-aaaaaaa');
  assert.ok(waits.length >= 2, 'the wait was reported');
  assert.ok(waits[0].remainingMs > 0 && waits[0].remainingMs <= REPOSITORY_LEASE_MS);
  assert.equal(waits.at(-1).done, true, 'the notice is removed after the wait');
  assert.ok(acquired.waitedMs <= REPOSITORY_LEASE_MS + 1_000);
});

await test('the lease of a closed page is replaced at once; its late commit is refused', async () => {
  const world = createLeaseWorld();
  const closed = createRepositoryWriterBinding({
    repository: world.repository('writer-aaaaaaaa'),
    writerId: 'writer-aaaaaaaa',
    assertOwnership: () => ({ ok: true }),
    now: () => world.now,
    timers: { setInterval: () => 1, clearInterval() {}, setTimeout },
  });
  assert.equal((await closed.acquire()).ok, true);
  const waits = [];
  const reopened = createRepositoryWriterBinding({
    repository: world.repository('writer-bbbbbbbb'),
    writerId: 'writer-bbbbbbbb',
    assertOwnership: () => ({ ok: true }),
    now: () => world.now,
    timers: { setInterval: () => 1, clearInterval() {}, setTimeout },
  });
  const taken = await reopened.acquire({ takeOver: true, onWait: (state) => waits.push(state) });
  assert.equal(taken.ok, true);
  assert.deepEqual(waits, [], 'nothing is waited for');
  assert.equal(taken.fence, 2);
  assert.equal(
    taken.previous.owner,
    'writer-aaaaaaaa',
    'the journal of the closed page is replayed',
  );
  closed.beginRelease();
  const late = await closed.repository.saveRevision({
    operationId: 'late',
    expectedRevision: 0,
    releaseLease: true,
  });
  assert.equal(late.ok, false, 'a commit of the closed page that arrives later is refused');
  assert.equal(world.revision, 0);
});

await test('a renewing foreign writer blocks after one lease period with writer-conflict', async () => {
  const world = createLeaseWorld();
  const other = bind(world, 'writer-other-cccccccc');
  await other.binding.acquire();
  const { binding } = bind(world, 'writer-tab-dddddddd');
  const result = await binding.acquire({
    // The other tab keeps renewing while this one waits.
    onWait: () => {
      world.lease.expiresAt = world.now + REPOSITORY_LEASE_MS;
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'writer-conflict');
  assert.equal(binding.state, STATES.BLOCKED);
  assert.ok(result.waitedMs >= REPOSITORY_LEASE_MS, 'it waited one lease period');
  assert.equal(world.lease.owner, 'writer-other-cccccccc', 'nothing was taken over');
});

await test('writer-conflict in a commit: continuous re-acquisition repeats the same operationId', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-eeeeeeee');
  await binding.acquire();
  // Timers were throttled: the lease lapsed without anybody else taking it.
  world.now += REPOSITORY_LEASE_MS + 1;
  const result = await binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'op-1',
  });
  assert.equal(result.ok, true);
  assert.deepEqual(
    world.saves.map((save) => save.operationId),
    ['op-1'],
    'written once, with the same operationId',
  );
  assert.equal(world.saves[0].fence, 2, 'under the newly acquired fence');
  assert.equal(binding.state, STATES.WRITER);
});

await test('after a pause several calls find the lapsed lease at once and share one recovery', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-pppppppp');
  await binding.acquire();
  world.now += REPOSITORY_LEASE_MS + 8_000;
  const [saved, checked, checkpoint] = await Promise.all([
    binding.repository.saveRevision({ expectedRevision: 0, operationId: 'op-pause' }),
    binding.check(),
    binding.repository.createCheckpoint('doc', 1),
  ]);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(checked.ok, true, JSON.stringify(checked));
  assert.equal(checkpoint.ok, true, JSON.stringify(checkpoint));
  assert.equal(binding.state, STATES.WRITER, 'the own regain is no foreign writer');
  assert.deepEqual(
    world.saves.map((save) => save.operationId),
    ['op-pause'],
  );
  const next = await binding.repository.saveRevision({ expectedRevision: 1, operationId: 'op-2' });
  assert.equal(next.ok, true);
});

await test('after a pause with a foreign interlude every concurrent call is refused', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-qqqqqqqq');
  await binding.acquire();
  world.now += REPOSITORY_LEASE_MS + 8_000;
  const other = bind(world, 'writer-other-rrrrrrrr');
  await other.binding.acquire();
  await other.binding.repository.saveRevision({ expectedRevision: 0, operationId: 'foreign-1' });
  await other.binding.release();
  const [first, checked, second] = await Promise.all([
    binding.repository.saveRevision({ expectedRevision: 0, operationId: 'op-a' }),
    binding.check(),
    binding.repository.saveRevision({ expectedRevision: 1, operationId: 'op-b' }),
  ]);
  assert.equal(first.ok, false);
  assert.equal(second.ok, false);
  assert.ok(checked.ok === false || checked.foreign === true, 'no regain for this tab');
  assert.equal(binding.state, STATES.READ_ONLY);
  assert.deepEqual(
    world.saves.map((save) => save.operationId),
    ['foreign-1'],
  );
});

await test('a foreign interlude leaves the tab read-only until the document was reloaded', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-ffffffff');
  await binding.acquire();
  world.now += REPOSITORY_LEASE_MS + 1;
  const other = bind(world, 'writer-other-gggggggg');
  await other.binding.acquire();
  await other.binding.repository.saveRevision({ expectedRevision: 0, operationId: 'foreign-1' });
  await other.binding.release();
  const result = await binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'op-2',
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'writer-conflict');
  assert.equal(result.foreignWriter, true);
  assert.equal(result.rehydrateRequired, true);
  assert.equal(binding.state, STATES.READ_ONLY, 'read-only, not a writer that cannot write');
  assert.equal(world.lease.expiresAt, 0, 'the lease is given up at once for another tab');
  const again = await binding.repository.saveRevision({ expectedRevision: 1, operationId: 'op-3' });
  assert.equal(again.ok, false);
  assert.equal(again.rehydrateRequired, true, 'every later commit asks for the reload');
  const third = bind(world, 'writer-third-ffffgggg');
  const taken = await third.binding.acquire({ onWait: () => assert.fail('no wait') });
  assert.equal(taken.ok, true, 'another tab takes the lease without waiting');
  assert.deepEqual(
    world.saves.map((save) => save.operationId),
    ['foreign-1'],
    'nothing of the stale tab was written',
  );
});

await test('while another writer holds the lease every commit is refused', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-hhhhhhhh');
  await binding.acquire();
  world.now += REPOSITORY_LEASE_MS + 1;
  const other = bind(world, 'writer-other-iiiiiiii');
  await other.binding.acquire();
  const refused = await binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'op-3',
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'writer-conflict');
  assert.equal(binding.state, STATES.LOST);
  const again = await binding.repository.saveRevision({ expectedRevision: 0, operationId: 'op-3' });
  assert.equal(again.reason, 'writer-conflict', 'still refused while the other lease lives');
  assert.equal(world.saves.length, 0);
});

await test('lifecycle: after beginRelease only the lease-releasing commit passes and hands over', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-jjjjjjjj');
  await binding.acquire();
  binding.beginRelease();
  assert.equal(binding.state, STATES.RELEASING);
  const normal = await binding.repository.saveRevision({ expectedRevision: 0, operationId: 'n' });
  assert.equal(normal.reason, 'writer-conflict', 'no ordinary commit after the release began');
  const lifecycle = await binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'life',
    releaseLease: true,
  });
  assert.equal(lifecycle.ok, true);
  assert.equal(world.lease.expiresAt, 0, 'expiresAt 0 in the same commit (A7)');
  assert.equal(binding.state, STATES.RELEASED);
  const next = bind(world, 'writer-next-kkkkkkkk');
  const acquired = await next.binding.acquire({
    onWait: () => assert.fail('no wait after hand-over'),
  });
  assert.equal(acquired.ok, true);
  assert.equal(acquired.waitedMs, 0);
});

await test('reload hand-over: the same writer regains its unexpired lease immediately', async () => {
  const world = createLeaseWorld();
  const session = new Map();
  const storage = {
    getItem: (key) => (session.has(key) ? session.get(key) : null),
    setItem: (key, value) => session.set(key, String(value)),
    removeItem: (key) => session.delete(key),
  };
  const scopeKey = '["offline","riskfant-offline","default"]';
  const writerId = createWriterId();
  const first = bind(world, writerId);
  await first.binding.acquire();
  assert.equal(
    writeWriterHandoff({
      scopeKey,
      writerId,
      fence: first.binding.fence,
      storage,
      now: () => world.now,
    }),
    true,
  );
  // The page left without the release landing; the reload adopts the id.
  const handoff = takeWriterHandoff({ scopeKey, storage, now: () => world.now });
  assert.equal(handoff.writerId, writerId);
  assert.equal(session.has(WRITER_HANDOFF_KEY), false, 'consumed: a duplicated tab never finds it');
  assert.equal(takeWriterHandoff({ scopeKey, storage, now: () => world.now }), null);
  const second = bind(world, handoff.writerId);
  const acquired = await second.binding.acquire({
    onWait: () => assert.fail('no wait on reload'),
    bumpFence: true,
  });
  assert.equal(acquired.ok, true);
  assert.equal(acquired.fence, 2, 'same writer, new fence');
  assert.deepEqual(
    [acquired.previous.owner, acquired.previous.fence],
    [writerId, 1],
    'continuity for the journal: previous owner and fence',
  );
  // A late commit of the page that handed over is refused in the commit.
  const late = await first.binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'late-old-page',
    releaseLease: true,
  });
  assert.equal(late.ok, false);
  assert.equal(late.reason, 'writer-conflict');
  assert.equal(world.lease.fence, 2);
  assert.ok(world.lease.expiresAt > world.now, "the new page's lease is not handed over");
  const own = await second.binding.repository.saveRevision({
    expectedRevision: 0,
    operationId: 'new-page',
  });
  assert.equal(own.ok, true, 'the adopting page writes with its fence');
});

await test('a hand-over of another scope or an old one is ignored', () => {
  const session = new Map();
  const storage = {
    getItem: (key) => (session.has(key) ? session.get(key) : null),
    setItem: (key, value) => session.set(key, String(value)),
    removeItem: (key) => session.delete(key),
  };
  const writerId = createWriterId();
  writeWriterHandoff({ scopeKey: 'a', writerId, fence: 1, storage, now: () => 0 });
  assert.equal(takeWriterHandoff({ scopeKey: 'b', storage, now: () => 0 }), null);
  writeWriterHandoff({ scopeKey: 'a', writerId, fence: 1, storage, now: () => 0 });
  assert.equal(
    takeWriterHandoff({ scopeKey: 'a', storage, now: () => REPOSITORY_LEASE_MS * 3 }),
    null,
  );
  session.set(WRITER_HANDOFF_KEY, '{broken');
  assert.equal(takeWriterHandoff({ scopeKey: 'a', storage, now: () => 0 }), null);
});

await test('losing the single writer ends WRITER; regaining it resumes renewal and checkpoints', async () => {
  const world = createLeaseWorld();
  let owns = true;
  const { binding, timers } = bind(world, 'writer-tab-mmmmmmmm', { owns: () => owns });
  await binding.acquire();
  owns = false;
  world.now += REPOSITORY_LEASE_RENEW_MS;
  await timers.runIntervals();
  assert.equal(binding.state, STATES.LOST, 'no longer reported as the writer');
  assert.equal(timers.active, 0, 'the renewal stopped');
  const refused = await binding.repository.createCheckpoint('cp-1', 0);
  assert.equal(refused.ok, false, 'no checkpoint without the single writer');
  owns = true;
  const checkpoint = await binding.repository.createCheckpoint('cp-2', 0);
  assert.equal(checkpoint.ok, true, 'the checkpoint acquires again first, as a revision does');
  assert.equal(binding.state, STATES.WRITER);
  assert.equal(timers.active, 1, 'the renewal runs again');
  binding.stop();
  assert.equal(timers.active, 0);
  const checked = await binding.check();
  assert.equal(checked.ok, true);
  assert.equal(timers.active, 1, 'check() resumes a paused renewal');
});

await test('without single-writer ownership nothing is acquired', async () => {
  const world = createLeaseWorld();
  const { binding } = bind(world, 'writer-tab-llllllll', { owns: () => false });
  const result = await binding.acquire();
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'single-writer-required');
  assert.equal(world.lease, null);
});

console.log(`\n${passed} writer binding checks passed.`);
