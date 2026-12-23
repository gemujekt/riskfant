#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const localStore = new Map();
const sessionStore = new Map();
const blockedRemovals = new Set();
const failedReads = new Set();
const operations = [];
let writersQuiesced = false;

function storageId(storage, key) {
  return `${storage}:${String(key)}`;
}

globalThis.localStorage = {
  get length() {
    return localStore.size;
  },
  key(index) {
    return [...localStore.keys()][index] ?? null;
  },
  getItem(key) {
    const id = storageId('local', key);
    if (failedReads.has(id)) throw new Error(`read blocked: ${id}`);
    return localStore.has(String(key)) ? localStore.get(String(key)) : null;
  },
  setItem(key, value) {
    localStore.set(String(key), String(value));
  },
  removeItem(key) {
    const id = storageId('local', key);
    operations.push(`remove:${id}`);
    if (!blockedRemovals.has(id)) localStore.delete(String(key));
  },
  clear() {
    localStore.clear();
  },
};

globalThis.sessionStorage = {
  get length() {
    return sessionStore.size;
  },
  key(index) {
    return [...sessionStore.keys()][index] ?? null;
  },
  getItem(key) {
    const id = storageId('session', key);
    if (failedReads.has(id)) throw new Error(`read blocked: ${id}`);
    return sessionStore.has(String(key)) ? sessionStore.get(String(key)) : null;
  },
  setItem(key, value) {
    sessionStore.set(String(key), String(value));
  },
  removeItem(key) {
    const id = storageId('session', key);
    operations.push(`remove:${id}`);
    if (!blockedRemovals.has(id)) sessionStore.delete(String(key));
  },
  clear() {
    sessionStore.clear();
  },
};

const {
  clearKnownStorageData,
  clearKnownStorageDataSafely,
  listKnownStorageEntries,
  verifyKnownStorageDeletionTargets,
} = await import('../src/portfolio/storage-registry.js');
// The portfolio runs on the repository double with a published authority marker: the reset
// purges the repository first, then the Web Storage cells of this browser profile. Node has no
// IndexedDB, so the working-file link purge reports nothing to remove.
const { installPortfolioRepositoryDouble, writeRepositoryAuthorityMarker } = await import(
  './helpers/portfolio-repository-double.mjs'
);

async function reset() {
  localStore.clear();
  sessionStore.clear();
  blockedRemovals.clear();
  failedReads.clear();
  await writeRepositoryAuthorityMarker();
  await installPortfolioRepositoryDouble();
  operations.length = 0;
  writersQuiesced = false;
}

function seed() {
  localStore.set('riskfant_risk_assessment_autosave', '{"system":{"desc":"pending"}}');
  localStore.set('riskfant.gdpr.v1.backup', '[{"pending":true}]');
  localStore.set('riskfant_language', 'de');
  localStore.set('foreign_key', 'untouched');
}

console.log('Data-deletion verified transaction');

{
  await reset();
  seed();
  const result = await clearKnownStorageDataSafely({
    quiesceWriters() {
      operations.push('quiesce');
      writersQuiesced = true;
      return { ok: true };
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.phase, 'verified');
  assert.equal(result.deletedCount, 2);
  assert.equal(result.writersRemainQuiesced, true);
  assert.equal(writersQuiesced, true);
  assert.equal(operations[0], 'quiesce', 'writers must stop before the first storage mutation');
  assert.ok(operations.slice(1).every((operation) => operation.startsWith('remove:')));
  assert.equal(localStore.get('riskfant_risk_assessment_autosave'), undefined);
  assert.equal(localStore.get('riskfant.gdpr.v1.backup'), undefined);
  assert.equal(localStore.get('riskfant_language'), 'de');
  assert.equal(localStore.get('foreign_key'), 'untouched');
  console.log('  ok quiesce -> delete -> readback succeeds without writer reactivation');
}

{
  await reset();
  seed();
  const result = await clearKnownStorageDataSafely();
  assert.equal(result.ok, false);
  assert.equal(result.phase, 'quiesce');
  assert.equal(result.reason, 'writer-quiesce-unavailable');
  assert.equal(operations.length, 0);
  assert.equal(localStore.has('riskfant_risk_assessment_autosave'), true);
  console.log('  ok mutation is refused when the writer-quiesce boundary is unavailable');
}

{
  await reset();
  seed();
  const result = await clearKnownStorageDataSafely({
    quiesceWriters() {
      writersQuiesced = true;
      throw new Error('synthetic quiesce failure');
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.phase, 'quiesce');
  assert.equal(result.reason, 'writer-quiesce-failed');
  assert.equal(result.writersRemainQuiesced, true);
  assert.equal(operations.length, 0);
  assert.equal(localStore.has('riskfant_risk_assessment_autosave'), true);
  console.log('  ok a failed quiesce performs no deletion and requires a fresh boot');
}

{
  await reset();
  seed();
  blockedRemovals.add('local:riskfant_risk_assessment_autosave');
  const result = await clearKnownStorageDataSafely({
    quiesceWriters() {
      operations.push('quiesce');
      writersQuiesced = true;
      return { ok: true };
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.phase, 'verification');
  assert.equal(result.reason, 'local-data-deletion-not-verified');
  assert.deepEqual(result.remainingKeys, ['riskfant_risk_assessment_autosave']);
  assert.equal(result.deletedCount, 1);
  assert.equal(result.writersRemainQuiesced, true);
  assert.equal(writersQuiesced, true);
  assert.equal(localStore.has('riskfant_risk_assessment_autosave'), true);
  console.log('  ok silent removeItem failure is detected and never reported as deletion success');
}

{
  await reset();
  seed();
  const targets = listKnownStorageEntries().filter((entry) => entry.category !== 'settings');
  failedReads.add('local:riskfant_risk_assessment_autosave');
  const result = verifyKnownStorageDeletionTargets(targets);
  assert.equal(result.ok, false);
  assert.equal(result.verificationErrors.length, 1);
  assert.equal(result.verificationErrors[0].key, 'riskfant_risk_assessment_autosave');
  console.log('  ok unreadable readback is fail-closed');
}

{
  await reset();
  seed();
  // Outside the repository-aware reset the marker blocks every low-level deletion.
  const refused = clearKnownStorageData();
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'storage-authority-reset-adapter-required');
  assert.equal(localStore.has('riskfant_risk_assessment_autosave'), true);
  blockedRemovals.add('local:riskfant_risk_assessment_autosave');
  // After the repository purge the reset clears the cells next to the marker.
  const result = clearKnownStorageData({ repositoryPurged: true });
  assert.equal(result.ok, false);
  assert.equal(result.deletedCount, 1);
  assert.deepEqual(result.remainingKeys, ['riskfant_risk_assessment_autosave']);
  console.log('  ok low-level deletion is marker-gated and carries verified remaining targets');
}

{
  await reset();
  seed();
  const originalRemoveItem = localStorage.removeItem;
  let injected = false;
  localStorage.removeItem = function removeAndSimulateConcurrentWriter(key) {
    originalRemoveItem.call(this, key);
    if (!injected) {
      injected = true;
      localStore.set('riskfant_concurrent_recreated_state', '{"stale":true}');
    }
  };
  try {
    const result = clearKnownStorageData({ repositoryPurged: true });
    assert.equal(result.ok, false);
    assert.ok(result.remainingKeys.includes('riskfant_concurrent_recreated_state'));
  } finally {
    localStorage.removeItem = originalRemoveItem;
  }
  console.log('  ok a newly created target cell during deletion fails readback verification');
}

{
  const source = readFileSync(resolve('src/components/data-deletion-console.js'), 'utf8');
  assert.match(source, /quiesceWriters:\s*quiesceLocalDeletionWriters/);
  assert.doesNotMatch(source, /completeLocalWorkingDataReset|resumeWriters:/);
  // The automatic reload after a failed deletion waits 8 s so the failure
  // note can be read; the reload button reloads at once.
  assert.match(
    source,
    /if \(result\?\.ok !== true\) \{[\s\S]{0,500}_controller\?\.setContent\(buildFailureView\(lang, result\)\);[\s\S]{0,500}controlledReload\(8_000\);[\s\S]{0,100}return;/,
    'failed or unverifiable deletion must leave the success path before buildDoneView',
  );
  assert.match(
    source,
    /_controller\?\.setContent\(buildDoneView\(lang, result\.deletedCount\)\);\s*controlledReload\(\);/,
    'verified success must render only after readback and then schedule a controlled reload',
  );
  assert.doesNotMatch(
    source,
    /completeLocalWorkingDataReset[\s\S]{0,300}buildDoneView/,
    'the success path must not reactivate the in-memory writers before reload',
  );
  console.log('  ok UI source contract gates success/reload on verified deletion');
}

console.log('Data-deletion verified transaction passed');
