#!/usr/bin/env node
/**
 * Autosave quota surface (src/core/autosave-coordinator.js).
 *
 * The coordinator keeps a failed batch and retries it. A full localStorage
 * must not be an invisible failure, otherwise the work is lost when the tab
 * closes; the feedback runs through `onStatusChange` and `onError`.
 *
 * This test pins the promises the interface makes to the user:
 *   1. A failure reports 'error', together with the error object, so the
 *      caller can tell quota from a loss of authority.
 *   2. The batch stays marked for retries in the running session.
 *   3. Once space is free again, the next attempt succeeds on its own and
 *      'idle' follows: the confirmation of success that closes the loop.
 */

import assert from 'node:assert/strict';
import { createAutosaveCoordinator } from '../src/core/autosave-coordinator.js';

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  ✗ ${name}\n    ${error.message}`);
  }
}

function quotaError() {
  const err = new Error('quota');
  err.name = 'QuotaExceededError';
  return err;
}

console.log('autosave-quota-surface: Fehlermeldung');

await check('meldet error mit dem Fehlerobjekt an onStatusChange', async () => {
  const seen = [];
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: false, error: quotaError() }),
    retryMs: 10_000, // keep the retry from firing here
    onStatusChange: (status, detail) => seen.push({ status, error: detail?.error }),
  });

  await coordinator.flush('test');

  const errorEvent = seen.find((e) => e.status === 'error');
  assert.ok(errorEvent, "Status 'error' muss emittiert werden");
  assert.equal(
    errorEvent.error?.name,
    'QuotaExceededError',
    'Das Fehlerobjekt muss durchgereicht werden, sonst kann die Oberflaeche ' +
      'Quota nicht von Autoritaetsverlust unterscheiden',
  );
  coordinator.dispose();
});

await check('haelt den fehlgeschlagenen Batch fuer den Wiederholversuch', async () => {
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: false, error: quotaError() }),
    retryMs: 10_000,
    onStatusChange: () => {},
  });

  coordinator.request('nutzer-eingabe');
  await coordinator.flush('test');

  assert.equal(
    coordinator.hasPendingChanges(),
    true,
    'Der Batch muss fuer Wiederholungen in dieser laufenden Sitzung markiert bleiben',
  );
  assert.equal(coordinator.status().dirty, true);
  coordinator.dispose();
});

console.log('autosave-quota-surface: Heilung');

await check('gelingt von selbst, sobald wieder Platz ist, und meldet idle', async () => {
  let full = true;
  const seen = [];
  const coordinator = createAutosaveCoordinator({
    commit: async () => (full ? { ok: false, error: quotaError() } : { ok: true }),
    retryMs: 10_000,
    onStatusChange: (status) => seen.push(status),
  });

  coordinator.request('nutzer-eingabe');
  await coordinator.flush('test');
  assert.ok(seen.includes('error'), 'zuerst Fehlerlage');

  // The user frees storage.
  full = false;
  const result = await coordinator.flush('storage-pressure-retry');

  assert.equal(result.ok, true, 'derselbe Batch muss jetzt durchgehen');
  assert.equal(
    seen.at(-1),
    'idle',
    "Nach dem Erfolg muss 'idle' folgen - das ist die Erfolgsbestaetigung",
  );
  assert.equal(coordinator.hasPendingChanges(), false, 'nichts bleibt offen');
  coordinator.dispose();
});

await check('meldet idle nicht, solange der Fehler anhaelt', async () => {
  const seen = [];
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: false, error: quotaError() }),
    retryMs: 10_000,
    onStatusChange: (status) => seen.push(status),
  });

  coordinator.request('nutzer-eingabe');
  await coordinator.flush('test');
  await coordinator.flush('storage-pressure-retry');

  assert.equal(
    seen.includes('idle'),
    false,
    'Eine Erfolgsmeldung bei anhaltendem Fehler waere die schlimmste Falschaussage',
  );
  coordinator.dispose();
});

console.log('autosave-quota-surface: Abgrenzung');

await check('reicht auch Nicht-Quota-Fehler als error durch', async () => {
  const ownership = new Error('not writer');
  ownership.name = 'InvalidStateError';
  const seen = [];
  const coordinator = createAutosaveCoordinator({
    commit: async () => ({ ok: false, error: ownership }),
    retryMs: 10_000,
    onStatusChange: (status, detail) => seen.push({ status, name: detail?.error?.name }),
  });

  await coordinator.flush('test');
  const errorEvent = seen.find((e) => e.status === 'error');
  assert.equal(
    errorEvent?.name,
    'InvalidStateError',
    'Die Oberflaeche muss selbst entscheiden koennen, ob "Speicher voll" die ' +
      'richtige Aussage ist',
  );
  coordinator.dispose();
});

await check(
  'behandelt eine kurzzeitige Transaktionssperre als deferred statt als Fehler',
  async () => {
    let sealed = true;
    const seen = [];
    const coordinator = createAutosaveCoordinator({
      commit: async () =>
        sealed
          ? {
              ok: false,
              deferred: true,
              reason: 'snapshot-swap-in-progress',
            }
          : { ok: true },
      retryMs: 10_000,
      onStatusChange: (status, detail) =>
        seen.push({ status, reason: detail?.result?.reason || '' }),
    });

    coordinator.request('target-rehydrate');
    const deferredResult = await coordinator.flush('test');
    assert.equal(deferredResult.deferred, true);
    assert.equal(coordinator.hasPendingChanges(), true, 'the exact batch remains queued');
    assert.equal(
      seen.some((event) => event.status === 'error'),
      false,
      'an expected journal authority must not activate storage recovery',
    );
    assert.deepEqual(
      seen.find((event) => event.status === 'deferred'),
      { status: 'deferred', reason: 'snapshot-swap-in-progress' },
    );

    sealed = false;
    const recovered = await coordinator.flush('transaction-complete');
    assert.equal(recovered.ok, true);
    assert.equal(seen.at(-1).status, 'idle');
    assert.equal(coordinator.hasPendingChanges(), false);
    coordinator.dispose();
  },
);

if (failures > 0) {
  console.error(`\nautosave-quota-surface: ${failures} Pruefung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log('\nautosave-quota-surface: alle Pruefungen bestanden');
