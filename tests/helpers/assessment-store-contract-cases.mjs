/**
 * Adapter-parametrised contract of the assessment store port .
 *
 * A harness describes one adapter:
 *   name                   label for the report
 *   reset()                empty the host (called before every case)
 *   createAdapter()        fresh adapter over the host
 *   seed(key, raw)         put a raw cell into the host behind the adapter
 *   peek(key)              raw cell as the host holds it (null when missing)
 *   hydrate(store, keys)   optional: load the working document
 *   faults                 optional: { failWriteOn(key, { after }),
 *                          corruptReadbackOn(key),
 *                          failReadOn(key, { after, times }), clear(),
 *                          staged } (`staged: true` when `after`/`times`
 *                          are honoured); `unpreserved()` arms the next
 *                          commit of AUTOSAVE plus GDPR to end with
 *                          `dataPreserved: false` (unknown host state)
 * reset, seed and peek may return promises (IndexedDB harness); the cases
 * await them. The cases run against the IndexedDB adapter (Node with a
 * repository double, real browsers in test:storage:e2e) without changing a
 * case.
 */

import assert from 'node:assert/strict';
import {
  AUTOSAVE_UNPARSEABLE,
  REHYDRATE_REQUIRED,
  SYNC_WRITE_UNSUPPORTED,
  UPDATE_BASE_UNPARSEABLE,
  captureWorkingAssessmentAutosave,
  commitWorkingUpdate,
  createWorkingDocumentStorage,
  openAssessmentStore,
  resetAssessmentStoreForTests,
  submitWorkingCells,
  subscribeWorkingCommitFailures,
} from '../../src/core/persistence/assessment-store.js';
import {
  WORKING_DOCUMENT_KEY_NOT_LOADED,
  WORKING_DOCUMENT_NOT_HYDRATED,
} from '../../src/core/persistence/working-document.js';
import * as port from '../../src/core/assessment-persistence-port.js';

const AUTOSAVE = 'riskfant_risk_assessment_autosave';
const GDPR = 'riskfant.gdpr.v1';

async function openFresh(harness, seed = {}, { hydrate = true } = {}) {
  for (const [key, raw] of Object.entries(seed)) await harness.seed(key, raw);
  resetAssessmentStoreForTests();
  const adapter = harness.createAdapter();
  const store = openAssessmentStore({ adapter });
  if (hydrate && typeof harness.hydrate === 'function') {
    await harness.hydrate(store, Object.keys(seed));
  }
  return store;
}

export const ASSESSMENT_STORE_CONTRACT_CASES = Object.freeze([
  {
    name: 'confirmed commit is visible in the working document and the host',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const result = await store.commit(
        [
          { key: AUTOSAVE, value: '{"v":1}' },
          { key: GDPR, value: '{"answers":{}}' },
        ],
        { operationId: 'op-1' },
      );
      assert.equal(result.ok, true);
      assert.equal(result.operationId, 'op-1', 'operationId is passed through');
      assert.equal(store.read(AUTOSAVE), '{"v":1}');
      assert.equal(store.read(GDPR), '{"answers":{}}');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":1}');
      const probe = store.lifecycleProbe();
      assert.equal(probe.pending, false);
      assert.deepEqual(
        { operationId: probe.lastCommit.operationId, ok: probe.lastCommit.ok },
        { operationId: 'op-1', ok: true },
      );
    },
  },
  {
    name: 'an operationId is generated when none is given',
    async run(harness) {
      const store = await openFresh(harness);
      const result = await store.commit([{ key: AUTOSAVE, value: '{}' }]);
      assert.equal(result.ok, true);
      assert.equal(typeof result.operationId, 'string');
      assert.ok(result.operationId.length > 0);
    },
  },
  {
    name: 'value null removes the cell',
    async run(harness) {
      const store = await openFresh(harness, { [GDPR]: '{"a":1}' });
      const result = await store.commit([{ key: GDPR, value: null }]);
      assert.equal(result.ok, true);
      assert.equal(store.read(GDPR), null);
      assert.equal(await harness.peek(GDPR), null);
    },
  },
  {
    name: 'unknown keys and fields pass through byte-exact (A6)',
    async run(harness) {
      const raw = '{"futureField":{"x":[1,2,3]},"schemaVersion":"9.9","v":1}';
      const store = await openFresh(harness);
      const result = await store.commit([
        { key: AUTOSAVE, value: raw },
        { key: 'riskfant_future_cell_v7', value: 'opaque\u0000bytes' },
      ]);
      assert.equal(result.ok, true);
      assert.equal(store.read(AUTOSAVE), raw);
      assert.equal(store.read('riskfant_future_cell_v7'), 'opaque\u0000bytes');
      assert.deepEqual(store.readJson(AUTOSAVE).futureField, { x: [1, 2, 3] });
    },
  },
  {
    name: 'invalid commits (missing or repeated key) write nothing',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const repeated = await store.commit([
        { key: AUTOSAVE, value: '{"v":1}' },
        { key: AUTOSAVE, value: '{"v":2}' },
      ]);
      assert.equal(repeated.ok, false);
      assert.equal(repeated.dataPreserved, true);
      const missing = await store.commit([{ value: 'x' }]);
      assert.equal(missing.ok, false);
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: '`__proto__` keys are refused as invalid commits by every adapter',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      for (const key of ['__proto__', 'constructor', 'prototype']) {
        const result = await store.commit([
          { key: AUTOSAVE, value: '{"v":1}' },
          { key, value: 'x' },
        ]);
        assert.equal(result.ok, false, key);
        assert.equal(result.reason, 'invalid-commit', key);
        assert.equal(result.dataPreserved, true, key);
        const update = await store.commitUpdate(key, () => ({ x: 1 }));
        assert.equal(update.ok, false, `commitUpdate ${key}`);
        assert.equal(update.reason, 'invalid-update', `commitUpdate ${key}`);
      }
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}', 'nothing of the batch was written');
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
      assert.equal(store.lifecycleProbe().state, 'ready');
    },
  },
  {
    name: 'a cell without a value is an invalid commit and removes nothing',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const result = await store.commit([{ key: AUTOSAVE, value: undefined }]);
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'invalid-commit');
      assert.equal(result.dataPreserved, true);
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: 'a failed write rolls earlier cells back and keeps the batch unconfirmed',
    faults: true,
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}', [GDPR]: '{"g":0}' });
      harness.faults.failWriteOn(GDPR);
      try {
        const result = await store.commit([
          { key: AUTOSAVE, value: '{"v":1}' },
          { key: GDPR, value: '{"g":1}' },
        ]);
        assert.equal(result.ok, false);
        assert.equal(result.dataPreserved, true);
        assert.equal(await harness.peek(AUTOSAVE), '{"v":0}', 'first cell rolled back');
        assert.equal(await harness.peek(GDPR), '{"g":0}');
        assert.equal(
          store.read(AUTOSAVE),
          '{"v":0}',
          'working document never shows the failed batch',
        );
        assert.equal(store.lifecycleProbe().lastCommit.ok, false);
      } finally {
        harness.faults.clear();
      }
    },
  },
  {
    name: 'ok:true only after an exact read-back; a mismatch is rolled back',
    faults: true,
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      harness.faults.corruptReadbackOn(AUTOSAVE);
      let result;
      try {
        result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
      } finally {
        harness.faults.clear();
      }
      assert.equal(result.ok, false);
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
      assert.equal(result.dataPreserved, true);
    },
  },
  {
    name: 'an unreadable baseline refuses the commit before any write',
    faults: true,
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      harness.faults.failReadOn(AUTOSAVE);
      let result;
      try {
        result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
      } finally {
        harness.faults.clear();
      }
      assert.equal(result.ok, false);
      assert.equal(result.dataPreserved, true);
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: 'a failed rollback reports dataPreserved:false',
    stagedFaults: true,
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}', [GDPR]: '{"g":0}' });
      harness.faults.failWriteOn(GDPR);
      harness.faults.failWriteOn(AUTOSAVE, { after: 1 });
      let result;
      try {
        result = await store.commit([
          { key: AUTOSAVE, value: '{"v":1}' },
          { key: GDPR, value: '{"g":1}' },
        ]);
      } finally {
        harness.faults.clear();
      }
      assert.equal(result.ok, false);
      assert.equal(result.rollback.ok, false);
      assert.equal(result.dataPreserved, false, 'a lost baseline is never reported as preserved');
      assert.equal(await harness.peek(GDPR), '{"g":0}');
    },
  },
  {
    name: 'a read-back that throws never confirms a removal',
    stagedFaults: true,
    async run(harness) {
      const store = await openFresh(harness, { [GDPR]: '{"a":1}' });
      // The baseline read passes, the read-back after the removal throws once.
      harness.faults.failReadOn(GDPR, { after: 1, times: 1 });
      let result;
      try {
        result = await store.commit([{ key: GDPR, value: null }]);
      } finally {
        harness.faults.clear();
      }
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'readback-failed');
      assert.equal(result.dataPreserved, true);
      assert.equal(await harness.peek(GDPR), '{"a":1}', 'the removal was rolled back');
    },
  },
  {
    name: 'a synchronous port write is refused and never becomes visible (read-your-writes)',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const errors = [];
      const written = port.writeStorageItem(AUTOSAVE, '{"v":"port"}', {
        warnPrefix: '',
        onError: (error) => errors.push(error),
      });
      assert.equal(written, false, 'the store refuses a synchronous write');
      assert.equal(errors[0]?.reason, SYNC_WRITE_UNSUPPORTED);
      assert.equal(port.removeStorageItem(AUTOSAVE), false);
      assert.equal(port.restoreStorageItemExact(AUTOSAVE, '{}').reason, SYNC_WRITE_UNSUPPORTED);
      assert.equal(store.captureBaseline([['autosave', AUTOSAVE]]).ok, false);
      assert.equal(store.rollbackBaseline([['autosave', AUTOSAVE]], {}).ok, false);
      assert.equal(port.readStorageItem(AUTOSAVE), '{"v":0}', 'no stale write is visible');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: 'commits on one key settle in start order; the last started commit wins',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const first = store.commit([{ key: AUTOSAVE, value: '{"v":"a"}' }]);
      const second = store.commit([{ key: AUTOSAVE, value: '{"v":"b"}' }]);
      const [a, b] = await Promise.all([first, second]);
      assert.equal(a.ok, true);
      assert.equal(b.ok, true);
      assert.equal(store.read(AUTOSAVE), '{"v":"b"}');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":"b"}');
      assert.equal(store.lifecycleProbe().pending, false);
    },
  },
  {
    name: 'reading during a pending commit returns the last confirmed value',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const committing = store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
      if (store.lifecycleProbe().pending) {
        assert.equal(store.read(AUTOSAVE), '{"v":0}', 'unconfirmed data is never visible');
        await store.whenIdle();
      } else {
        assert.equal(store.read(AUTOSAVE), '{"v":1}', 'a synchronous adapter is already durable');
      }
      assert.equal((await committing).ok, true);
      assert.equal(store.read(AUTOSAVE), '{"v":1}');
    },
  },
  {
    name: 'read before hydrate never looks like an empty document',
    cacheOnly: true,
    async run(harness) {
      const seed = { [AUTOSAVE]: '{"v":0,"keep":true}' };
      const store = await openFresh(harness, seed, { hydrate: false });
      assert.equal(store.document.isHydrated(), false);
      assert.equal(
        store.document.isComplete(),
        false,
        'unhydrated cache cannot claim a complete snapshot',
      );
      assert.throws(() => store.read(AUTOSAVE), { reason: WORKING_DOCUMENT_NOT_HYDRATED });
      assert.throws(() => port.readAssessmentAutosaveBlob(), {
        reason: WORKING_DOCUMENT_NOT_HYDRATED,
      });
      const base = captureWorkingAssessmentAutosave();
      assert.equal(base.ok, false, 'a read-modify-write base is refused');
      assert.equal(base.reason, WORKING_DOCUMENT_NOT_HYDRATED);
      await harness.hydrate(store, [AUTOSAVE]);
      assert.equal(store.readJson(AUTOSAVE).keep, true);
    },
  },
  {
    name: 'unparseable autosave never serves an empty base for read-modify-write',
    async run(harness) {
      // Present but not a JSON object: malformed, empty, array, primitives.
      for (const raw of ['{not json', '', '[1,2]', '"text"', '42', 'null', 'true']) {
        await harness.reset();
        await openFresh(harness, { [AUTOSAVE]: raw });
        const base = captureWorkingAssessmentAutosave();
        assert.equal(base.ok, false, `refused for ${JSON.stringify(raw)}`);
        assert.equal(base.reason, AUTOSAVE_UNPARSEABLE, `reason for ${JSON.stringify(raw)}`);
        assert.equal('blob' in base, false, 'no blob is offered as a base');
        assert.equal(base.raw, raw, 'the stored bytes are reported exactly');
        assert.equal(await harness.peek(AUTOSAVE), raw, 'the stored cell stays untouched');
      }
      // Only a missing cell is an empty base.
      await harness.reset();
      await openFresh(harness, {});
      if (typeof harness.hydrate === 'function') {
        await harness.hydrate(openAssessmentStore(), [AUTOSAVE]);
      }
      assert.deepEqual(captureWorkingAssessmentAutosave(), { ok: true, blob: {}, missing: true });
      await harness.reset();
      await openFresh(harness, { [AUTOSAVE]: '{"keep":1}' });
      assert.deepEqual(captureWorkingAssessmentAutosave(), { ok: true, blob: { keep: 1 } });
    },
  },
  {
    name: 'a protected cell is never written: commit and read-modify-write refuse it as a whole',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{broken', [GDPR]: '{"g":0}' });
      store.protectKey(AUTOSAVE, 'autosave-protected');
      const batch = await store.commit([
        { key: GDPR, value: '{"g":1}' },
        { key: AUTOSAVE, value: '{"v":1}' },
      ]);
      assert.equal(batch.ok, false);
      assert.equal(batch.reason, 'autosave-protected');
      assert.equal(batch.dataPreserved, true);
      assert.deepEqual([...batch.protectedKeys], [AUTOSAVE]);
      const update = await commitWorkingUpdate(AUTOSAVE, () => ({ v: 2 }), {
        replaceUnparseableRaw: '{broken',
      });
      assert.equal(update.reason, 'autosave-protected', 'also with the replace option');
      assert.equal(await harness.peek(AUTOSAVE), '{broken', 'the protected bytes are unchanged');
      assert.equal(await harness.peek(GDPR), '{"g":0}', 'nothing of the batch was written');
      const other = await store.commit([{ key: GDPR, value: '{"g":2}' }]);
      assert.equal(other.ok, true, 'other cells stay writable');
      assert.equal(store.unprotectKey(AUTOSAVE), true);
      const after = await store.commit([{ key: AUTOSAVE, value: '{"v":3}' }]);
      assert.equal(after.ok, true, 'writable again once unprotected');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":3}');
    },
  },
  {
    name: 'reading a key outside the hydrated set never looks missing',
    cacheOnly: true,
    async run(harness) {
      const MAPPING = 'riskfant_mapping.profiles.aiact.v1';
      const POINTER = 'riskfant_portfolio_active_project';
      await harness.seed(AUTOSAVE, '{"v":0}');
      await harness.seed(MAPPING, '{"profiles":[{"profileId":"kept"}]}');
      await harness.seed(POINTER, 'project-1');
      const store = await openFresh(harness, {}, { hydrate: false });
      await harness.hydrate(store, [AUTOSAVE, GDPR]);
      assert.equal(
        store.document.isComplete(),
        false,
        'partial hydration remains explicitly incomplete',
      );
      assert.deepEqual(
        [...store.document.snapshot()],
        [[AUTOSAVE, '{"v":0}']],
        'partial snapshot contains only confirmed loaded cells',
      );
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(GDPR), null, 'a requested cell the host lacks is known missing');
      for (const key of [MAPPING, POINTER]) {
        assert.throws(() => store.read(key), { reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
        assert.throws(() => port.readStorageItem(key), { reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
        assert.deepEqual(store.capture(key), {
          ok: false,
          reason: WORKING_DOCUMENT_KEY_NOT_LOADED,
        });
      }
      const result = await store.commit([{ key: MAPPING, value: '{"profiles":[]}' }]);
      assert.equal(result.ok, true);
      assert.equal(store.read(MAPPING), '{"profiles":[]}', 'a confirmed commit loads the cell');
    },
  },
  {
    name: 'a throwing onError never escapes the synchronous port',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const written = port.writeStorageItem(AUTOSAVE, '{"v":1}', {
        warnPrefix: '',
        onError() {
          throw new Error('reporter failed');
        },
      });
      assert.equal(written, false);
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: 'the working document is read-only outside the store',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const view = store.document;
      assert.ok(Object.isFrozen(view), 'the view cannot be extended or replaced');
      for (const name of [
        'hydrate',
        'applyCommitted',
        'write',
        'remove',
        'restore',
        'set',
        'delete',
        'commit',
      ]) {
        assert.equal(view[name], undefined, `the view exposes no ${name}`);
      }
      assert.equal(view.read(AUTOSAVE), '{"v":0}');
      assert.deepEqual(view.capture(AUTOSAVE), { ok: true, raw: '{"v":0}' });
      assert.equal(view.readJson(AUTOSAVE).v, 0);
      assert.equal(view.has(AUTOSAVE), true);
      assert.equal(view.isHydrated(), true);
      assert.equal(typeof view.snapshot, 'function');
      assert.equal(typeof view.isComplete, 'function');
      assert.equal(view.isComplete(), false, 'loading selected cells is not a complete document');
      const detached = view.snapshot();
      assert.ok(detached instanceof Map);
      assert.deepEqual([...detached], [[AUTOSAVE, '{"v":0}']]);
      detached.set(AUTOSAVE, '{"tampered":true}');
      assert.equal(
        view.read(AUTOSAVE),
        '{"v":0}',
        'editing a returned snapshot cannot change the cache',
      );
      detached.set(GDPR, '{"injected":true}');
      assert.equal(
        view.snapshot().has(GDPR),
        false,
        'adding to a returned snapshot cannot publish a working cell',
      );
      detached.delete(AUTOSAVE);
      assert.equal(
        view.read(AUTOSAVE),
        '{"v":0}',
        'deleting from a returned snapshot cannot remove a working cell',
      );
      detached.clear();
      assert.deepEqual(
        [...view.snapshot()],
        [[AUTOSAVE, '{"v":0}']],
        'each snapshot is detached from prior returned maps',
      );
      assert.equal(
        await harness.peek(AUTOSAVE),
        '{"v":0}',
        'snapshot mutations cannot change durable bytes',
      );
      assert.equal(
        await harness.peek(GDPR),
        null,
        'snapshot mutations cannot add a durable cell',
      );
      assert.equal(
        view.isComplete(),
        false,
        'snapshot inspection cannot promote partial hydration',
      );
    },
  },
  {
    name: 'two overlapping commitUpdate on one key lose no field',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"keep":true}' });
      const calls = [];
      const first = store.commitUpdate(AUTOSAVE, (base) => {
        calls.push({ ...base });
        return { ...base, a: 1 };
      });
      const second = commitWorkingUpdate(AUTOSAVE, (base) => {
        calls.push({ ...base });
        return { ...base, b: 2 };
      });
      const plain = store.commit([{ key: GDPR, value: '{"g":1}' }]);
      const third = store.commitUpdate(AUTOSAVE, (base) => ({ ...base, c: 3 }));
      const results = await Promise.all([first, second, plain, third]);
      assert.deepEqual(
        results.map((result) => result.ok),
        [true, true, true, true],
      );
      assert.deepEqual(calls, [{ keep: true }, { keep: true, a: 1 }], 'each base is confirmed');
      const expected = { keep: true, a: 1, b: 2, c: 3 };
      assert.deepEqual(store.readJson(AUTOSAVE), expected);
      assert.deepEqual(JSON.parse(await harness.peek(AUTOSAVE)), expected);
      assert.equal(await harness.peek(GDPR), '{"g":1}');
      assert.equal(store.lifecycleProbe().pending, false);
    },
  },
  {
    name: 'commitUpdate never hands an unreadable or unparseable base to the updater',
    async run(harness) {
      for (const raw of ['{not json', '', '[1,2]', '"text"', '42', 'null']) {
        await harness.reset();
        const store = await openFresh(harness, { [AUTOSAVE]: raw });
        let called = false;
        const result = await store.commitUpdate(AUTOSAVE, () => {
          called = true;
          return {};
        });
        assert.equal(result.ok, false, `refused for ${JSON.stringify(raw)}`);
        assert.equal(result.reason, UPDATE_BASE_UNPARSEABLE);
        assert.equal(result.raw, raw, 'the stored bytes are reported exactly');
        assert.equal(result.dataPreserved, true);
        assert.equal(called, false, 'the updater never sees an invented base');
        assert.equal(await harness.peek(AUTOSAVE), raw, 'the stored cell stays untouched');
        assert.equal(store.lifecycleProbe().lastCommit.ok, false);
      }
      await harness.reset();
      const store = await openFresh(harness, {});
      if (typeof harness.hydrate === 'function') await harness.hydrate(store, [AUTOSAVE]);
      let seen;
      const created = await store.commitUpdate(AUTOSAVE, (base, { missing }) => {
        seen = { base, missing };
        return { created: true };
      });
      assert.equal(created.ok, true);
      assert.deepEqual(seen, { base: {}, missing: true }, 'only a missing cell is an empty base');
      assert.equal(await harness.peek(AUTOSAVE), '{"created":true}');
    },
  },
  {
    name: 'commitUpdate before hydrate or outside the hydrated set is refused',
    cacheOnly: true,
    async run(harness) {
      await harness.seed(GDPR, '{"g":0}');
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' }, { hydrate: false });
      let called = false;
      const early = await store.commitUpdate(AUTOSAVE, () => {
        called = true;
        return {};
      });
      assert.equal(early.reason, WORKING_DOCUMENT_NOT_HYDRATED);
      await harness.hydrate(store, [AUTOSAVE]);
      const outside = await store.commitUpdate(GDPR, () => {
        called = true;
        return {};
      });
      assert.equal(outside.reason, WORKING_DOCUMENT_KEY_NOT_LOADED);
      assert.equal(called, false);
      assert.equal(await harness.peek(GDPR), '{"g":0}');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
    },
  },
  {
    name: 'skipped, throwing or invalid updates are never confirmed',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const skipped = await store.commitUpdate(AUTOSAVE, () => undefined);
      assert.equal(skipped.ok, false, 'a skipped commit is not a saved commit');
      assert.equal(skipped.skipped, true);
      assert.equal(store.lifecycleProbe().lastCommit.ok, false);
      assert.equal(store.lifecycleProbe().lastCommit.skipped, true);
      const thrown = await store.commitUpdate(AUTOSAVE, () => {
        throw new Error('updater failed');
      });
      assert.equal(thrown.ok, false);
      assert.equal(thrown.reason, 'update-threw');
      for (const next of ['text', 42, [1], Promise.resolve({})]) {
        const invalid = await store.commitUpdate(AUTOSAVE, () => next);
        assert.equal(invalid.ok, false);
        assert.equal(invalid.reason, 'invalid-update');
      }
      const cyclic = {};
      cyclic.self = cyclic;
      assert.equal((await store.commitUpdate(AUTOSAVE, () => cyclic)).reason, 'invalid-update');
      assert.equal(await harness.peek(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
      assert.equal(store.lifecycleProbe().state, 'ready', 'refusals keep the store usable');
      const removed = await store.commitUpdate(AUTOSAVE, () => null);
      assert.equal(removed.ok, true, 'null removes the cell');
      assert.equal(await harness.peek(AUTOSAVE), null);
    },
  },
  {
    name: 'an unknown commit outcome turns the store stale; writes are refused until rehydrated',
    unpreservedFaults: true,
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}', [GDPR]: '{"g":0}' });
      await harness.faults.unpreserved();
      let result;
      try {
        result = await store.commit([
          { key: AUTOSAVE, value: '{"v":1}' },
          { key: GDPR, value: '{"g":1}' },
        ]);
      } finally {
        await harness.faults.clear();
      }
      assert.equal(result.ok, false);
      assert.equal(result.dataPreserved, false);
      assert.equal(result.rehydrateRequired, true);
      let probe = store.lifecycleProbe();
      assert.equal(probe.state, 'stale');
      assert.equal(probe.rehydrateRequired, true);
      assert.equal(probe.lastCommit.ok, false);
      let called = false;
      const update = await store.commitUpdate(AUTOSAVE, (base) => {
        called = true;
        return { ...base, after: true };
      });
      assert.deepEqual([...probe.staleKeys].sort(), [AUTOSAVE, GDPR].sort());
      assert.equal(update.ok, false);
      assert.equal(update.reason, REHYDRATE_REQUIRED);
      assert.equal(called, false, 'no read-modify-write on an unknown base');
      const plain = await store.commit([{ key: GDPR, value: '{"g":2}' }]);
      assert.equal(plain.reason, REHYDRATE_REQUIRED, 'a stale document refuses every commit');
      const covering = await store.commit([
        { key: AUTOSAVE, value: '{"v":2}' },
        { key: GDPR, value: '{"g":2}' },
      ]);
      assert.equal(covering.reason, REHYDRATE_REQUIRED, 'covering every key is no rehydration');
      assert.equal(store.lifecycleProbe().state, 'stale', 'refusals never clear the stale state');
      const rehydrated = await store.hydrate([AUTOSAVE, GDPR]);
      assert.equal(rehydrated.ok, true);
      probe = store.lifecycleProbe();
      assert.equal(probe.state, 'ready');
      assert.equal(probe.rehydrateRequired, false);
      const updated = await store.commitUpdate(AUTOSAVE, (base) => ({ ...base, after: true }));
      assert.equal(updated.ok, true);
      assert.equal(JSON.parse(await harness.peek(AUTOSAVE)).after, true);
      assert.equal(store.readJson(AUTOSAVE).after, true);
    },
  },
  {
    name: 'a complete hydration loads every cell; any other key is known missing',
    completeLoadOnly: true,
    async run(harness) {
      const MAPPING = 'riskfant_mapping.profiles.aiact.v1';
      await harness.seed(AUTOSAVE, '{"v":0}');
      await harness.seed(MAPPING, '{"profiles":[]}');
      const store = await openFresh(harness, {}, { hydrate: false });
      const hydrated = await store.hydrate([], { complete: true });
      assert.equal(hydrated.ok, true);
      assert.equal(hydrated.complete, true);
      assert.equal(
        store.document.isComplete(),
        true,
        'readonly view reports the confirmed whole-document load',
      );
      assert.deepEqual(
        [...store.document.snapshot()].sort(),
        [
          [AUTOSAVE, '{"v":0}'],
          [MAPPING, '{"profiles":[]}'],
        ].sort(),
      );
      assert.equal(store.read(AUTOSAVE), '{"v":0}');
      assert.equal(store.read(MAPPING), '{"profiles":[]}', 'a cell nobody asked for is loaded');
      assert.equal(store.read('riskfant_never_stored'), null, 'an absent cell is known missing');
      assert.deepEqual(store.capture('riskfant_never_stored'), { ok: true, raw: null });
      assert.equal(store.document.isLoaded('riskfant_never_stored'), true);
    },
  },
  {
    name: 'submitted cells commit in call order; a refusal reaches the failure listeners',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const seen = [];
      const unsubscribe = subscribeWorkingCommitFailures((result, { source, cells }) =>
        seen.push([source, result.reason, cells.map((cell) => cell.key)]),
      );
      try {
        const first = submitWorkingCells([{ key: AUTOSAVE, value: '{"v":1}' }], {
          source: 'first',
        });
        const second = submitWorkingCells([{ key: AUTOSAVE, value: '{"v":2}' }], {
          source: 'second',
        });
        assert.equal((await first).ok, true);
        assert.equal((await second).ok, true);
        assert.equal(store.read(AUTOSAVE), '{"v":2}', 'the later submission wins');
        assert.equal(await harness.peek(AUTOSAVE), '{"v":2}');
        const refused = await submitWorkingCells([{ key: '__proto__', value: 'x' }], {
          source: 'refused',
        });
        assert.equal(refused.ok, false);
        assert.deepEqual(
          seen,
          [['refused', 'invalid-commit', ['__proto__']]],
          'only the refusal is reported, with its cells (they stay unsaved)',
        );
        const awaited = await submitWorkingCells([{ key: '__proto__', value: 'x' }], {
          source: 'awaited',
          report: false,
        });
        assert.equal(awaited.ok, false);
        assert.equal(seen.length, 1, 'a caller that awaits and reports itself is not reported');
        const settled = [];
        const stop = store.subscribeSettled((event) => settled.push(event));
        await store.commit([{ key: AUTOSAVE, value: '{"v":3}' }], { operationId: 'op-settled' });
        stop();
        assert.deepEqual(
          settled.map(({ ok, keys, operationId }) => [ok, keys, operationId]),
          [[true, [AUTOSAVE], 'op-settled']],
          'settled commits are observable with their keys',
        );
      } finally {
        unsubscribe();
      }
    },
  },
  {
    name: 'a checkpoint runs after pending commits and never reports a write',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const committing = store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
      const checkpoint = await store.checkpoint({ reason: 'contract' });
      assert.equal((await committing).ok, true, 'the earlier commit settled first');
      assert.equal(checkpoint.ok, true);
      assert.equal(checkpoint.skipped, undefined, 'a checkpoint is never a skipped save');
      if (checkpoint.unsupported) {
        assert.equal(store.lifecycleProbe().mode, harness.createAdapter().kind);
      } else {
        assert.ok(Number.isSafeInteger(checkpoint.revision), 'the pinned revision is named');
      }
      assert.equal(await harness.peek(AUTOSAVE), '{"v":1}', 'a checkpoint changes no cell');
    },
  },
  {
    name: 'the working-document storage view reads its own writes until they settled',
    async run(harness) {
      const store = await openFresh(harness, { [AUTOSAVE]: '{"v":0}' });
      const view = createWorkingDocumentStorage({ source: 'contract-view' });
      view.setItem(GDPR, '{"g":1}');
      assert.equal(view.getItem(GDPR), '{"g":1}', 'read-your-writes for the writer');
      view.removeItem(AUTOSAVE);
      assert.equal(view.getItem(AUTOSAVE), null);
      assert.deepEqual(await view.flush(), { ok: true });
      assert.equal(store.read(GDPR), '{"g":1}');
      assert.equal(store.read(AUTOSAVE), null);
      assert.equal(await harness.peek(GDPR), '{"g":1}');
      assert.equal(await harness.peek(AUTOSAVE), null);
    },
  },
]);

/**
 * Run every applicable case against one harness.
 * @returns {Promise<number>} number of executed cases
 */
export async function runAssessmentStoreContract(harness, { log = console.log } = {}) {
  let executed = 0;
  for (const testCase of ASSESSMENT_STORE_CONTRACT_CASES) {
    if (testCase.faults && typeof harness.faults?.failWriteOn !== 'function') continue;
    if (testCase.stagedFaults && harness.faults?.staged !== true) continue;
    if (testCase.unpreservedFaults && typeof harness.faults?.unpreserved !== 'function') continue;
    await harness.reset();
    const adapter = harness.createAdapter();
    if (testCase.cacheOnly && !harness.hydrate) continue;
    if (testCase.completeLoadOnly && adapter.supportsCompleteLoad !== true) continue;
    await testCase.run(harness);
    executed += 1;
    log(`  ok [${harness.name}] ${testCase.name}`);
  }
  resetAssessmentStoreForTests();
  return executed;
}
