#!/usr/bin/env node
/**
 * Assessment persistence port on the repository working document: reads come
 * from the working document, a read failure never collapses into "missing",
 * and the synchronous write surface is refused (reported through onError)
 * instead of reporting a write that never happened. Without an installed
 * store every call fails closed.
 */
import assert from 'node:assert/strict';

const port = await import('../src/core/assessment-persistence-port.js');
const { resetAssessmentStoreForTests, SYNC_WRITE_UNSUPPORTED, ASSESSMENT_ADAPTER_UNAVAILABLE } =
  await import('../src/core/persistence/assessment-store.js');
const { installPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');

const AUTOSAVE = port.ASSESSMENT_AUTOSAVE_KEY;
const warn = console.warn;
console.warn = () => {};
try {
  // No installed store: fail closed.
  resetAssessmentStoreForTests();
  assert.throws(() => port.readStorageItem(AUTOSAVE), { reason: ASSESSMENT_ADAPTER_UNAVAILABLE });
  assert.deepEqual(port.captureStorageItemExact(AUTOSAVE), {
    ok: false,
    reason: ASSESSMENT_ADAPTER_UNAVAILABLE,
  });
  let reported = null;
  assert.equal(
    port.writeStorageItem(AUTOSAVE, '{}', { onError: (error) => (reported = error) }),
    false,
  );
  assert.equal(reported?.reason, ASSESSMENT_ADAPTER_UNAVAILABLE);

  // Active project on the repository: reads through the working document.
  await installPortfolioRepositoryDouble({
    projects: [{ id: 'p1', name: 'Port fixture' }],
    activeProjectId: 'p1',
    documents: { p1: { [AUTOSAVE]: '{"marker":"stored"}' } },
  });
  assert.equal(port.readStorageItem(AUTOSAVE), '{"marker":"stored"}');
  assert.deepEqual(port.readAssessmentAutosaveBlob(), { marker: 'stored' });
  assert.deepEqual(port.captureStorageItemExact(AUTOSAVE), {
    ok: true,
    raw: '{"marker":"stored"}',
  });
  assert.deepEqual(port.captureStorageItemExact('riskfant.gdpr.v1'), { ok: true, raw: null });

  // The synchronous write surface never reports a write it did not make.
  reported = null;
  assert.equal(
    port.writeStorageItem(AUTOSAVE, 'next', { onError: (error) => (reported = error) }),
    false,
  );
  assert.equal(reported?.reason, SYNC_WRITE_UNSUPPORTED, 'the cause reaches the error surface');
  const rollback = port.restoreStorageItemExact(AUTOSAVE, 'before');
  assert.equal(rollback.ok, false);
  assert.equal(rollback.reason, SYNC_WRITE_UNSUPPORTED);
  assert.equal(port.removeStorageItem(AUTOSAVE), false);
  assert.equal(port.writeAssessmentAutosaveBlob({ marker: 'unsaved' }), false);
  assert.equal(port.removeAssessmentAutosaveBlob(), false);
  assert.equal(port.readStorageItem(AUTOSAVE), '{"marker":"stored"}', 'nothing changed');
  console.log(
    'Assessment persistence port: fail-closed without a store, working-document reads and refused synchronous writes passed.',
  );
} finally {
  console.warn = warn;
}
