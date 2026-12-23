#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createAutosaveCoordinator } from '../src/core/autosave-coordinator.js';

function createFakeTimers() {
  let now = 0;
  let idCounter = 0;
  const tasks = new Map();

  function setTimeoutFn(callback, delay = 0) {
    const id = ++idCounter;
    tasks.set(id, { callback, due: now + Number(delay || 0) });
    return id;
  }

  function clearTimeoutFn(id) {
    tasks.delete(id);
  }

  async function settle() {
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
  }

  async function tick(ms) {
    const target = now + ms;
    while (true) {
      const due = [...tasks.entries()]
        .filter(([, task]) => task.due <= target)
        .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
      if (!due) break;
      now = due[1].due;
      tasks.delete(due[0]);
      due[1].callback();
      await settle();
    }
    now = target;
    await settle();
  }

  return { setTimeoutFn, clearTimeoutFn, tick, pending: () => tasks.size };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok ${name}`);
  } catch (error) {
    console.error(`  not ok ${name}`);
    throw error;
  }
}

console.log('Central autosave coordinator');

await test('coalesces a rapid change burst into one commit', async () => {
  const timers = createFakeTimers();
  const commits = [];
  const coordinator = createAutosaveCoordinator({
    commit: async (context) => {
      commits.push(context);
      return { ok: true, revision: commits.length };
    },
    debounceMs: 300,
    maxWaitMs: 2000,
    ...timers,
  });

  coordinator.request('project-name');
  await timers.tick(100);
  coordinator.request('project-owner');
  await timers.tick(100);
  coordinator.request('project-description');
  await timers.tick(299);
  assert.equal(commits.length, 0, 'debounce must wait for the quiet period');
  await timers.tick(1);

  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0].reasons, ['project-name', 'project-owner', 'project-description']);
  assert.equal(coordinator.hasPendingChanges(), false);
});

await test('max-wait commits even while changes keep resetting debounce', async () => {
  const timers = createFakeTimers();
  let commits = 0;
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: true, revision: ++commits }),
    debounceMs: 300,
    maxWaitMs: 900,
    ...timers,
  });

  coordinator.request('continuous-0');
  for (let i = 1; i <= 3; i += 1) {
    await timers.tick(250);
    coordinator.request(`continuous-${i}`);
  }
  assert.equal(commits, 0);
  await timers.tick(150);
  assert.equal(commits, 1, 'max-wait must close an otherwise endless typing window');
});

await test('scheduled timers do not keep a non-browser Node process alive', async () => {
  let unrefCalls = 0;
  const pending = new Set();
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: true }),
    setTimeoutFn() {
      const handle = {
        unref() {
          unrefCalls += 1;
        },
      };
      pending.add(handle);
      return handle;
    },
    clearTimeoutFn(handle) {
      pending.delete(handle);
    },
  });

  coordinator.request('node-lifecycle');
  assert.equal(unrefCalls, 2, 'debounce and max-wait timers should release their process hold');
  coordinator.cancel();
  assert.equal(pending.size, 0);
});

await test('critical flush commits immediately even when the coordinator was clean', async () => {
  const timers = createFakeTimers();
  const commits = [];
  const coordinator = createAutosaveCoordinator({
    commit: async (context) => {
      commits.push(context);
      return { ok: true, blob: { current: true } };
    },
    ...timers,
  });

  const result = await coordinator.flush('export-boundary');
  assert.equal(result.ok, true);
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0].reasons, ['export-boundary']);
});

await test('changes arriving during a commit produce one serialized follow-up', async () => {
  const timers = createFakeTimers();
  const firstCommit = deferred();
  const commits = [];
  const coordinator = createAutosaveCoordinator({
    commit: async (context) => {
      commits.push(context);
      if (commits.length === 1) return firstCommit.promise;
      return { ok: true, revision: commits.length };
    },
    ...timers,
  });

  coordinator.request('first-change');
  const flushPromise = coordinator.flush('first-flush', { force: false });
  await Promise.resolve();
  coordinator.request('mid-flight-a');
  coordinator.request('mid-flight-b');
  firstCommit.resolve({ ok: true, revision: 1 });
  const result = await flushPromise;

  assert.equal(result.ok, true);
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[1].reasons, ['mid-flight-a', 'mid-flight-b']);
  assert.equal(coordinator.status().draining, false);
});

await test('failed commits retain the batch and retry once', async () => {
  const timers = createFakeTimers();
  const commits = [];
  const coordinator = createAutosaveCoordinator({
    commit: async (context) => {
      commits.push(context);
      return commits.length === 1
        ? { ok: false, error: new Error('quota probe') }
        : { ok: true, revision: 2 };
    },
    debounceMs: 300,
    retryMs: 1000,
    ...timers,
  });

  coordinator.request('quota-sensitive-change');
  await timers.tick(300);
  assert.equal(commits.length, 1);
  assert.equal(coordinator.hasPendingChanges(), true);
  assert.equal(coordinator.status().scheduled.retry, true);

  await timers.tick(1000);
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[1].reasons, ['quota-sensitive-change']);
  assert.equal(coordinator.hasPendingChanges(), false);
});

await test('cancel prevents a pending pre-reset batch from being written', async () => {
  const timers = createFakeTimers();
  let commits = 0;
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: true, revision: ++commits }),
    ...timers,
  });

  coordinator.request('old-assessment-change');
  coordinator.cancel();
  await timers.tick(5000);
  assert.equal(commits, 0);
  assert.equal(timers.pending(), 0);
});

await test('ambiguous commit receipts retain dirty data until a confirmed retry', async () => {
  for (const receipt of [undefined, null, false, true, {}, { ok: 'true' }, { ok: 1 }]) {
    const timers = createFakeTimers();
    const statuses = [];
    const commits = [];
    const coordinator = createAutosaveCoordinator({
      commit: async (context) => {
        commits.push(context);
        return commits.length === 1 ? receipt : { ok: true, revision: 2 };
      },
      onStatusChange: (status) => statuses.push(status),
      ...timers,
    });
    coordinator.request('unconfirmed-change');
    const result = await coordinator.flush('export', { force: false });
    assert.equal(result?.ok, false);
    assert.equal(result.reason, 'autosave-commit-unconfirmed');
    assert.equal(coordinator.hasPendingChanges(), true);
    assert.equal(statuses.includes('idle'), false, 'no false saved/idle status');
    await timers.tick(1000);
    assert.deepEqual(commits[1].reasons, ['unconfirmed-change']);
    assert.equal(coordinator.hasPendingChanges(), false);
    assert.equal(statuses.at(-1), 'idle');
    coordinator.dispose();
  }
});

await test('quiesce awaits an in-flight commit and permanently rejects post-reset work', async () => {
  const timers = createFakeTimers();
  const inFlight = deferred();
  let commits = 0;
  const coordinator = createAutosaveCoordinator({
    commit: async () => {
      commits += 1;
      await inFlight.promise;
      return { ok: true, revision: commits };
    },
    ...timers,
  });

  coordinator.request('pre-reset-change');
  const flush = coordinator.flush('pre-reset-flush', { force: false });
  await Promise.resolve();
  let quiesced = false;
  const barrier = coordinator.quiesce().then(() => {
    quiesced = true;
  });
  await Promise.resolve();
  assert.equal(quiesced, false, 'reset barrier waits while the old commit is in flight');
  assert.equal(coordinator.request('post-reset-change'), false, 'page writer stays disabled');

  inFlight.resolve();
  await Promise.all([flush, barrier]);
  assert.equal(quiesced, true);
  assert.equal(commits, 1, 'no post-reset commit can be scheduled');
  assert.equal(coordinator.status().disposed, true);
  assert.equal(timers.pending(), 0);

  assert.deepEqual(coordinator.resume(), { ok: true, disposed: false });
  assert.equal(coordinator.request('new-assessment-after-reset'), true);
  await timers.tick(300);
  assert.equal(commits, 2, 'verified reset can re-arm autosave for the next assessment');
});

await test('IndexedDB working store: a skipped commit is never confirmed (S3b, duty (b))', async () => {
  const timers = createFakeTimers();
  const statuses = [];
  let skip = true;
  let commits = 0;
  const coordinator = createAutosaveCoordinator({
    acceptSkipped: false,
    debounceMs: 10,
    retryMs: 50,
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    onStatusChange: (status) => statuses.push(status),
    commit: async () => {
      commits += 1;
      return skip ? { ok: true, skipped: true, reason: 'nothing-written' } : { ok: true };
    },
  });
  coordinator.request('edit');
  const result = await coordinator.flush('manual');
  assert.equal(result.ok, false, 'a skipped batch is reported as not saved');
  assert.equal(result.reason, 'nothing-written');
  assert.equal(coordinator.hasPendingChanges(), true, 'the batch stays dirty');
  assert.ok(statuses.includes('error'), 'and visible');
  assert.ok(!statuses.includes('idle'), 'never announced as saved');
  skip = false;
  await timers.tick(50);
  assert.equal(commits, 2, 'the retained batch is retried');
  assert.equal(coordinator.hasPendingChanges(), false);
  assert.equal(statuses.at(-1), 'idle');
});

await test('localStorage builds keep accepting a skipped commit', async () => {
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: true, skipped: true, reason: 'portfolio-compat-disabled' }),
  });
  const result = await coordinator.flush('manual');
  assert.equal(result.ok, true);
  assert.equal(coordinator.hasPendingChanges(), false);
  coordinator.dispose();
});

console.log('Central autosave coordinator tests passed');
