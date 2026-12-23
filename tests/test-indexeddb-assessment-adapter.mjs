#!/usr/bin/env node
/**
 * tests/test-indexeddb-assessment-adapter.mjs
 *
 * IndexedDB adapter of the assessment store
 * (src/core/persistence/indexeddb-assessment-adapter.js) against a
 * deterministic repository double with the saveRevision contract of
 * assessment-repository.js (revision CAS, operation receipts with intent,
 * explicit and indeterminate failures). Covers:
 * - the adapter-parametrised store contract,
 * - reconciliation after an indeterminate outcome: same digest adopted,
 *   unchanged head retried with the same operationId, foreign head reported
 *   as a real conflict, failed reload reported as unknown,
 * - explicit denials without reconciliation, document bound, session
 *   checkpoint, refusal before load.
 * The real IndexedDB run of the same contract is the browser suite
 * (test:storage:e2e).
 */

import assert from 'node:assert/strict';
import { runAssessmentStoreContract } from './helpers/assessment-store-contract-cases.mjs';
import { canonicalHash, canonicalStringify } from '../src/export/integrity.js';
import {
  DOCUMENT_TOO_LARGE,
  OUTCOME_UNKNOWN,
  WORKING_DOCUMENT_MAX_BYTES,
  createIndexedDbAssessmentAdapter,
  validateWorkingSnapshot,
} from '../src/core/persistence/indexeddb-assessment-adapter.js';
import { REPOSITORY_DOCUMENT_LIMITS } from '../src/core/persistence/repository-format.js';
import {
  REHYDRATE_REQUIRED,
  openAssessmentStore,
  resetAssessmentStoreForTests,
} from '../src/core/persistence/assessment-store.js';

const AUTOSAVE = 'riskfant_risk_assessment_autosave';
const GDPR = 'riskfant.gdpr.v1';
const ID = 'project-1';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

async function digestOf(snapshot, metadata) {
  return canonicalHash(JSON.parse(canonicalStringify({ snapshot, metadata })));
}

/**
 * Repository double. `faults.save` is a queue of per-call faults:
 * 'quota' | 'aborted' | 'writer-conflict' | 'baseline-corrupt' |
 * 'too-large' | 'timeout-applied' | 'timeout-lost' | 'unknown-lost' | 'throw' |
 * 'timeout-superseded' (the write lands, a foreign writer replaces it, the
 * call times out) | 'commit-writer-conflict' | 'format-newer' (denials inside
 * the write transaction, phase 'commit'). `faults.loadFail` fails that many
 * loads. `retention` is the receipt retention reported by loadOperation;
 * `identity` is the repository identity (replaced by a new database).
 */
function createRepositoryDouble() {
  let head = null;
  const receipts = new Map();
  const calls = [];
  const faults = { save: [], loadFail: 0 };
  let loads = 0;
  let retention = 64;
  let identity = 'repository-1';

  async function load(id) {
    assert.equal(id, ID);
    loads += 1;
    if (faults.loadFail > 0) {
      faults.loadFail -= 1;
      return { ok: false, reason: 'storage-failed', phase: 'read', preservation: 'unknown' };
    }
    if (!head) return { ok: false, reason: 'missing', phase: 'read' };
    return {
      ok: true,
      id,
      revision: head.revision,
      currentRevision: head.revision,
      digest: head.digest,
      snapshot: structuredClone(head.snapshot),
      metadata: structuredClone(head.metadata),
      checkpoints: [],
    };
  }

  async function loadOperation(id, operationId) {
    assert.equal(id, ID);
    const receipt = receipts.get(operationId);
    return {
      ok: true,
      receipt: receipt ? { revision: receipt.revision, digest: receipt.digest } : null,
      retention,
    };
  }

  async function getRepositoryIdentity() {
    return { ok: true, id: identity };
  }

  async function write(snapshot, metadata, operationId, intent) {
    const revision = (head?.revision || 0) + 1;
    head = {
      revision,
      digest: await digestOf(snapshot, metadata),
      snapshot: structuredClone(snapshot),
      metadata: structuredClone(metadata),
    };
    if (operationId) receipts.set(operationId, { intent, revision, digest: head.digest });
    return head;
  }

  async function saveRevision(request) {
    const { id, expectedRevision, snapshot, metadata, operationId, checkpoint } = request;
    calls.push({ operationId, expectedRevision, checkpoint });
    const fault = faults.save.shift();
    if (fault === 'throw') throw new Error('synthetic repository failure');
    if (fault === 'engine-unknown') {
      const error = new Error('synthetic transient engine failure');
      error.name = 'UnknownError';
      return {
        ok: false,
        reason: 'storage-failed',
        phase: 'commit',
        preservation: 'unknown',
        error,
      };
    }
    if (fault === 'baseline-corrupt') return { ok: false, reason: 'corrupt', phase: 'prepare' };
    if (fault === 'writer-conflict') {
      return { ok: false, reason: 'writer-conflict', phase: 'prepare', preservation: 'verified' };
    }
    if (fault === 'too-large') {
      return {
        ok: false,
        reason: 'invalid-data',
        phase: 'prepare',
        details: 'recovery-size-limit',
        maxBytes: REPOSITORY_DOCUMENT_LIMITS.fileBytes,
      };
    }
    const content = JSON.parse(canonicalStringify({ snapshot, metadata }));
    const digest = await canonicalHash(content);
    const intent = `${digest}|${expectedRevision}|${checkpoint === true}`;
    if (fault === 'commit-writer-conflict' || fault === 'format-newer') {
      return {
        ok: false,
        reason: fault === 'format-newer' ? fault : 'writer-conflict',
        phase: 'commit',
        preservation: 'verified',
      };
    }
    if (fault === 'quota' || fault === 'aborted') {
      return { ok: false, reason: fault, phase: 'commit', preservation: 'verified' };
    }
    if (fault === 'timeout-lost') {
      return { ok: false, reason: 'transaction-timeout', phase: 'commit', preservation: 'unknown' };
    }
    if (fault === 'unknown-lost') {
      return { ok: false, reason: 'storage-failed', phase: 'commit', preservation: 'unknown' };
    }
    const receipt = receipts.get(operationId);
    if (receipt) {
      if (receipt.intent !== intent) {
        return {
          ok: false,
          reason: 'operation-conflict',
          phase: 'commit',
          preservation: 'verified',
        };
      }
      return { ok: true, id, revision: receipt.revision, digest, alreadyApplied: true };
    }
    if ((head?.revision || 0) !== expectedRevision) {
      return { ok: false, reason: 'conflict', phase: 'commit', preservation: 'verified' };
    }
    const written = await write(content.snapshot, content.metadata, operationId, intent);
    if (fault === 'timeout-applied') {
      return { ok: false, reason: 'transaction-timeout', phase: 'commit', preservation: 'unknown' };
    }
    if (fault === 'timeout-superseded') {
      await write({ ...content.snapshot, foreign: 'later' }, content.metadata, '', '');
      return { ok: false, reason: 'transaction-timeout', phase: 'commit', preservation: 'unknown' };
    }
    return { ok: true, id, revision: written.revision, digest, alreadyApplied: false };
  }

  // Pins the current head as a checkpoint (session checkpoints).
  const pinned = [];
  async function createCheckpoint(id, expectedRevision) {
    assert.equal(id, ID);
    if (!head)
      return { ok: false, reason: 'missing', phase: 'checkpoint', preservation: 'verified' };
    if (head.revision !== expectedRevision) {
      return { ok: false, reason: 'conflict', phase: 'checkpoint', preservation: 'verified' };
    }
    if (!pinned.includes(expectedRevision)) pinned.push(expectedRevision);
    return { ok: true, id, revision: expectedRevision };
  }

  return {
    pinned,
    repository: { load, saveRevision, loadOperation, getRepositoryIdentity, createCheckpoint },
    calls,
    faults,
    get loads() {
      return loads;
    },
    get head() {
      return head;
    },
    set retention(value) {
      retention = value;
    },
    set identity(value) {
      identity = value;
    },
    /** A receipt under `operationId` written by another content. */
    foreignReceipt(operationId, revision, digest) {
      receipts.set(operationId, { intent: 'foreign', revision, digest });
    },
    /** A foreign writer (another tab with an older fence, a restore, …). */
    async foreignWrite(cells) {
      const snapshot = { ...(head?.snapshot || {}), ...cells };
      return write(snapshot, head?.metadata || {}, '', '');
    },
    reset() {
      head = null;
      receipts.clear();
      calls.length = 0;
      faults.save.length = 0;
      faults.loadFail = 0;
      retention = 64;
      identity = 'repository-1';
    },
  };
}

console.log('IndexedDB assessment adapter (repository double)');

const double = createRepositoryDouble();
const contractHarness = {
  name: 'indexeddb-double',
  reset: () => double.reset(),
  createAdapter: () =>
    createIndexedDbAssessmentAdapter({ documentId: ID, repository: double.repository }),
  async seed(key, raw) {
    await double.foreignWrite({ [key]: raw });
  },
  peek: (key) =>
    double.head && Object.hasOwn(double.head.snapshot, key) ? double.head.snapshot[key] : null,
  hydrate: (store, keys) => store.hydrate(keys),
  faults: {
    staged: false,
    failWriteOn: () => double.faults.save.push('quota'),
    corruptReadbackOn: () => double.faults.save.push('aborted'),
    failReadOn: () => double.faults.save.push('baseline-corrupt'),
    unpreserved() {
      double.faults.save.push('unknown-lost');
      double.faults.loadFail = 1;
    },
    clear() {
      double.faults.save.length = 0;
      double.faults.loadFail = 0;
    },
  },
};
const executed = await runAssessmentStoreContract(contractHarness);
// + complete hydration, submitted cells, checkpoint, storage view.
assert.equal(executed, 28, 'every cache-mode contract case runs against the IndexedDB adapter');
passed += executed;

async function freshStore(seed = {}, options = {}) {
  double.reset();
  if (Object.keys(seed).length) await double.foreignWrite(seed);
  resetAssessmentStoreForTests();
  const adapter = createIndexedDbAssessmentAdapter({
    documentId: ID,
    repository: double.repository,
    ...options,
  });
  const store = openAssessmentStore({ adapter });
  const hydrated = await store.hydrate([AUTOSAVE, GDPR]);
  assert.equal(hydrated.ok, true);
  double.calls.length = 0;
  return { store, adapter };
}

await test('validateWorkingSnapshot accepts only string cells under non-empty keys', () => {
  assert.equal(validateWorkingSnapshot({ a: 'x', b: '' }).ok, true);
  const prototypeKey = JSON.parse('{"__proto__":"x"}');
  for (const bad of [null, [], 'x', { a: 1 }, { a: null }, { '': 'x' }, prototypeKey]) {
    assert.equal(validateWorkingSnapshot(bad).ok, false, JSON.stringify(bad));
  }
});

await test('the document bound is the repository bound of F8 (24 MiB)', () => {
  assert.equal(WORKING_DOCUMENT_MAX_BYTES, REPOSITORY_DOCUMENT_LIMITS.fileBytes);
  assert.equal(WORKING_DOCUMENT_MAX_BYTES, 24 * 1024 * 1024);
  const adapter = createIndexedDbAssessmentAdapter({
    documentId: ID,
    repository: double.repository,
  });
  assert.equal(adapter.maxDocumentBytes, WORKING_DOCUMENT_MAX_BYTES);
  assert.equal(adapter.readThrough, false);
  assert.equal(adapter.supportsSyncWrite, false);
  assert.equal(adapter.kind, 'indexeddb');
});

await test('the adapter refuses commits before load and without an operationId', async () => {
  double.reset();
  const adapter = createIndexedDbAssessmentAdapter({
    documentId: ID,
    repository: double.repository,
  });
  const early = await adapter.commit([{ key: AUTOSAVE, value: '{}' }], { operationId: 'op' });
  assert.equal(early.ok, false);
  assert.equal(early.reason, 'adapter-not-loaded');
  assert.equal(early.dataPreserved, true);
  assert.equal(adapter.capture(AUTOSAVE).ok, false);
  assert.throws(() => adapter.read(AUTOSAVE), { reason: 'adapter-not-loaded' });
  assert.equal((await adapter.load([AUTOSAVE])).ok, true);
  const anonymous = await adapter.commit([{ key: AUTOSAVE, value: '{}' }]);
  assert.equal(anonymous.reason, 'invalid-commit');
  assert.equal(double.calls.length, 0, 'nothing reached the repository');
});

await test('a missing document loads as revision 0; the first commit creates revision 1', async () => {
  const { store, adapter } = await freshStore();
  assert.equal(adapter.describe().revision, 0);
  assert.equal(store.read(AUTOSAVE), null);
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 'c1' });
  assert.equal(result.ok, true);
  assert.equal(result.revision, 1);
  assert.equal(result.durability, 'strict');
  assert.deepEqual(double.calls, [{ operationId: 'c1', expectedRevision: 0, checkpoint: true }]);
  assert.equal(
    result.digest,
    await digestOf({ [AUTOSAVE]: '{"v":1}' }, {}),
    'digest of the content',
  );
});

await test('a corrupt stored snapshot never loads as a document', async () => {
  double.reset();
  await double.foreignWrite({ [AUTOSAVE]: '{}' });
  double.head.snapshot[GDPR] = { not: 'a string' };
  const adapter = createIndexedDbAssessmentAdapter({
    documentId: ID,
    repository: double.repository,
  });
  const loaded = await adapter.load([AUTOSAVE]);
  assert.equal(loaded.ok, false);
  assert.equal(loaded.reason, 'corrupt');
});

await test('cells outside the commit and metadata pass through unchanged (A6)', async () => {
  double.reset();
  await double.foreignWrite({ [AUTOSAVE]: '{"v":0}', riskfant_unknown_future: 'raw\u0000' });
  double.head.metadata = { name: 'Kept', future: { x: 1 } };
  resetAssessmentStoreForTests();
  const store = openAssessmentStore({
    adapter: createIndexedDbAssessmentAdapter({ documentId: ID, repository: double.repository }),
  });
  await store.hydrate([AUTOSAVE]);
  assert.equal((await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }])).ok, true);
  assert.equal(double.head.snapshot.riskfant_unknown_future, 'raw\u0000');
  assert.deepEqual(double.head.metadata, { name: 'Kept', future: { x: 1 } });
});

await test('only the first commit of a session pins a checkpoint', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  await store.commit([{ key: AUTOSAVE, value: '{"v":2}' }]);
  assert.deepEqual(
    double.calls.map((call) => call.checkpoint),
    [true, false],
  );
  const { store: noCheckpoint } = await freshStore({}, { sessionCheckpoint: false });
  await noCheckpoint.commit([{ key: AUTOSAVE, value: '{}' }]);
  assert.equal(double.calls[0].checkpoint, false);
});

await test('timeout after the write landed: same digest is adopted, no false conflict', async () => {
  const { store, adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('timeout-applied');
  const loadsBefore = double.loads;
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 't1' });
  assert.equal(result.ok, true);
  assert.equal(result.reconciled, true);
  assert.equal(result.revision, 2);
  assert.equal(double.loads, loadsBefore + 1, 'one reconciliation read');
  assert.equal(double.calls.length, 1, 'no second write');
  assert.equal(adapter.describe().revision, 2);
  assert.equal(adapter.describe().inflight, null);
  const next = await store.commit([{ key: AUTOSAVE, value: '{"v":2}' }]);
  assert.equal(next.ok, true, 'the following commit builds on the adopted head');
  assert.equal(next.revision, 3);
  assert.equal(store.lifecycleProbe().state, 'ready');
});

await test('timeout before the write landed: retried with the same operationId', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('timeout-lost');
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 't2' });
  assert.equal(result.ok, true);
  assert.deepEqual(
    double.calls.map((call) => [call.operationId, call.expectedRevision]),
    [
      ['t2', 1],
      ['t2', 1],
    ],
    'the retry reuses the operationId and the base',
  );
  assert.equal(double.calls[0].checkpoint, double.calls[1].checkpoint, 'the same intent');
  assert.equal(double.head.snapshot[AUTOSAVE], '{"v":1}');
});

await test('a thrown repository call is reconciled once and reported, never retried blindly', async () => {
  // Only transient reasons are repeated. A deterministic failure in the
  // commit path is reported after the first reconciliation proved that
  // nothing landed (no second pass over the whole document).
  const { store, adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('throw');
  const loadsBefore = double.loads;
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 't3' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'storage-failed');
  assert.equal(result.landed, false, 'the head proved nothing landed');
  assert.equal(result.dataPreserved, true);
  assert.equal(double.calls.length, 1, 'no retry of a deterministic failure');
  assert.equal(double.loads, loadsBefore + 1, 'one reconciliation read');
  assert.equal(adapter.describe().rehydrateRequired, false);
  assert.equal(store.lifecycleProbe().state, 'ready', 'not stale: the outcome is known');
  const next = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  assert.equal(next.ok, true, 'a later commit (new operation) succeeds');
});

await test('a transient engine error is retried with the same operationId', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('engine-unknown');
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 't3b' });
  assert.equal(result.ok, true, 'UnknownError is transient by specification');
  assert.deepEqual(
    double.calls.map((call) => call.operationId),
    ['t3b', 't3b'],
  );
});

await test('lifecycle commit asks the repository to hand the lease over', async () => {
  const { adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  const seen = [];
  const original = double.repository.saveRevision;
  double.repository.saveRevision = (request) => {
    seen.push(request.releaseLease === true);
    return original(request);
  };
  try {
    const normal = await adapter.commit([{ key: AUTOSAVE, value: '{"v":1}' }], {
      operationId: 'life-1',
    });
    const lifecycle = await adapter.commit([{ key: AUTOSAVE, value: '{"v":2}' }], {
      operationId: 'life-2',
      lifecycle: true,
    });
    assert.equal(normal.ok, true);
    assert.equal(lifecycle.ok, true);
    assert.deepEqual(seen, [false, true]);
  } finally {
    double.repository.saveRevision = original;
  }
});

await test('complete load delivers every cell of the document', async () => {
  const { adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}', riskfant_other: 'x' });
  const loaded = await adapter.load([], { complete: true });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.complete, true);
  assert.equal(loaded.cells.get(AUTOSAVE), '{"v":0}');
  assert.equal(loaded.cells.get('riskfant_other'), 'x');
  const partial = await adapter.load([AUTOSAVE]);
  assert.equal(partial.complete, undefined, 'a key load never claims completeness');
});

await test('bounded retries: an unchanged head after every attempt is reported, not stale', async () => {
  const { store, adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' }, { retries: 1 });
  double.faults.save.push('timeout-lost', 'timeout-lost', 'timeout-lost');
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 't4' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'transaction-timeout');
  assert.equal(result.dataPreserved, true, 'the head proves nothing landed');
  assert.equal(double.calls.length, 2);
  assert.equal(adapter.describe().rehydrateRequired, false);
  assert.equal(store.lifecycleProbe().state, 'ready');
  assert.equal(store.read(AUTOSAVE), '{"v":0}');
});

await test('a foreign head is a real conflict: reported, store stale until rehydrated', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}', [GDPR]: '{"g":0}' });
  await double.foreignWrite({ [GDPR]: '{"g":"foreign"}' });
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 'c' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'conflict');
  assert.equal(result.landed, false, 'no receipt: this commit did not land');
  assert.equal(result.dataPreserved, true, 'nothing of this commit landed');
  assert.equal(result.rehydrateRequired, true);
  assert.equal(result.currentRevision, 2);
  assert.equal(store.lifecycleProbe().state, 'stale');
  assert.equal(double.head.snapshot[AUTOSAVE], '{"v":0}');
  const refused = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  assert.equal(refused.reason, REHYDRATE_REQUIRED);
  assert.equal((await store.hydrate([AUTOSAVE, GDPR])).ok, true);
  assert.equal(store.read(GDPR), '{"g":"foreign"}', 'the rehydrated document shows the head');
  const retried = await store.commitUpdate(AUTOSAVE, (base) => ({ ...base, v: 1 }));
  assert.equal(retried.ok, true);
  assert.equal(double.head.snapshot[GDPR], '{"g":"foreign"}', 'the foreign change survives');
});

await test('a timed-out write that landed and was replaced is reported as superseded', async () => {
  const { store, adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('timeout-superseded');
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 's1' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'superseded');
  assert.equal(result.landed, true, 'the receipt proves the write landed');
  assert.equal(result.landedRevision, 2);
  assert.equal(result.currentRevision, 3);
  assert.equal(result.cause, 'transaction-timeout');
  assert.equal(result.userEditLost, true, 'the edit landed and was replaced: not stored');
  assert.equal(result.dataPreserved, true, 'the outcome is known, nothing is torn');
  assert.equal(result.rehydrateRequired, true);
  assert.equal(adapter.describe().rehydrateRequired, true);
  assert.equal(store.lifecycleProbe().state, 'stale');
  assert.equal(double.calls.length, 1, 'never rewritten over the foreign head');
});

await test('a foreign head beyond the receipt retention leaves landing unknown', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  await double.foreignWrite({ [GDPR]: '{"g":1}' });
  await double.foreignWrite({ [GDPR]: '{"g":2}' });
  double.retention = 1;
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 'r1' });
  assert.equal(result.reason, 'conflict');
  assert.equal(result.landed, 'unknown', 'a pruned receipt proves nothing');
  assert.equal(result.dataPreserved, false, 'an open outcome is never reported as preserved');
  assert.equal(store.lifecycleProbe().state, 'stale');
  double.reset();
  await double.foreignWrite({ [AUTOSAVE]: '{"v":0}' });
  const limited = createIndexedDbAssessmentAdapter({
    documentId: ID,
    repository: { load: double.repository.load, saveRevision: double.repository.saveRevision },
  });
  assert.equal((await limited.load([AUTOSAVE])).ok, true);
  await double.foreignWrite({ [GDPR]: '{"g":2}' });
  const unknown = await limited.commit([{ key: AUTOSAVE, value: '{}' }], { operationId: 'r2' });
  assert.equal(unknown.reason, 'conflict');
  assert.equal(unknown.landed, 'unknown', 'without a receipt lookup landing stays open');
  assert.equal(unknown.dataPreserved, false);
});

await test('a receipt of another content under the same operationId proves nothing', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.foreignReceipt('reused', 1, `sha256:${'0'.repeat(64)}`);
  await double.foreignWrite({ [GDPR]: '{"g":1}' });
  // The call times out before its receipt check; the reconciliation finds
  // the foreign receipt.
  double.faults.save.push('timeout-lost');
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], {
    operationId: 'reused',
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'conflict', 'never superseded on a foreign receipt');
  assert.equal(result.landed, 'unknown');
  assert.equal(result.landedDetail, 'operation-id-reused');
  assert.equal(result.dataPreserved, false);
  assert.equal(result.userEditLost, undefined);
  assert.equal(store.lifecycleProbe().state, 'stale');
});

await test('a missing receipt proves "not landed" only above the base in the same repository', async () => {
  // A replaced database (new identity) has no receipts of the old one.
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.identity = 'repository-2';
  await double.foreignWrite({ [GDPR]: '{"g":1}' });
  const replaced = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  assert.equal(replaced.reason, 'conflict');
  assert.equal(replaced.landed, 'unknown', 'another repository proves nothing');
  assert.equal(replaced.dataPreserved, false);
  // A head below the base (evicted and recreated document) proves nothing.
  const { store: shrunk } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  await double.foreignWrite({ [GDPR]: '{"g":1}' });
  await double.foreignWrite({ [GDPR]: '{"g":2}' });
  assert.equal((await shrunk.hydrate([AUTOSAVE, GDPR])).ok, true);
  const recreated = await double.foreignWrite({});
  double.head.revision = 1;
  double.head.digest = recreated.digest;
  const below = await shrunk.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  assert.equal(below.reason, 'conflict');
  assert.equal(below.landed, 'unknown', 'a head below the base proves nothing');
  assert.equal(below.dataPreserved, false);
});

await test('`__proto__` keys are refused by the adapter itself, before hashing', async () => {
  const { adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    const result = await adapter.commit([{ key, value: 'x' }], { operationId: `p-${key}` });
    assert.equal(result.ok, false, key);
    assert.equal(result.reason, 'invalid-commit', key);
    assert.equal(result.dataPreserved, true, key);
  }
  assert.equal(double.calls.length, 0);
  assert.equal(adapter.describe().inflight, null);
});

await test('a failed reconciliation leaves the outcome unknown (dataPreserved:false)', async () => {
  const { store, adapter } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  double.faults.save.push('unknown-lost');
  double.faults.loadFail = 1;
  const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, OUTCOME_UNKNOWN);
  assert.equal(result.cause, 'storage-failed');
  assert.equal(result.dataPreserved, false);
  assert.equal(adapter.describe().rehydrateRequired, true);
  const direct = await adapter.commit([{ key: AUTOSAVE, value: '{}' }], { operationId: 'x' });
  assert.equal(direct.reason, REHYDRATE_REQUIRED, 'the adapter itself refuses until reloaded');
  assert.equal((await store.hydrate([AUTOSAVE])).ok, true);
  assert.equal((await store.commit([{ key: AUTOSAVE, value: '{"v":2}' }])).ok, true);
});

await test('explicit denials are reported as preserved without reconciliation', async () => {
  const faults = [
    'quota',
    'aborted',
    'writer-conflict',
    'commit-writer-conflict',
    'format-newer',
    'baseline-corrupt',
  ];
  for (const fault of faults) {
    const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
    double.faults.save.push(fault);
    const loadsBefore = double.loads;
    const result = await store.commit([{ key: AUTOSAVE, value: '{"v":1}' }]);
    assert.equal(result.ok, false, fault);
    assert.equal(result.dataPreserved, true, fault);
    if (fault === 'commit-writer-conflict' || fault === 'format-newer') {
      // Denials inside the write transaction: verified, not indeterminate.
      assert.equal(result.reason, fault === 'format-newer' ? fault : 'writer-conflict', fault);
      assert.equal(result.phase, 'commit', fault);
      assert.equal(result.rehydrateRequired, undefined, fault);
    }
    assert.equal(double.loads, loadsBefore, `${fault}: no reconciliation read`);
    assert.equal(double.calls.length, 1, `${fault}: no retry`);
    assert.equal(store.lifecycleProbe().state, 'ready', fault);
    assert.equal(store.read(AUTOSAVE), '{"v":0}');
  }
});

await test('F8: a document above the bound is refused before any write', async () => {
  const { store } = await freshStore({ [AUTOSAVE]: '{"v":0}' });
  const huge = 'x'.repeat(WORKING_DOCUMENT_MAX_BYTES + 1);
  const result = await store.commit([{ key: GDPR, value: huge }]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, DOCUMENT_TOO_LARGE);
  assert.equal(result.maxBytes, WORKING_DOCUMENT_MAX_BYTES);
  assert.equal(result.dataPreserved, true);
  assert.equal(double.calls.length, 0);
  double.faults.save.push('too-large');
  const exact = await store.commit([{ key: GDPR, value: 'x' }]);
  assert.equal(exact.reason, DOCUMENT_TOO_LARGE, "the repository's exact check maps the same way");
  assert.equal(exact.details, 'recovery-size-limit');
  assert.equal(store.lifecycleProbe().state, 'ready');
});

await test('the in-flight record names operationId and base while a commit runs', async () => {
  double.reset();
  await double.foreignWrite({ [AUTOSAVE]: '{"v":0}' });
  let release;
  let entered;
  const reached = new Promise((resolve) => {
    entered = resolve;
  });
  const gated = {
    load: double.repository.load,
    async saveRevision(request) {
      entered();
      await new Promise((resolve) => {
        release = resolve;
      });
      return double.repository.saveRevision(request);
    },
  };
  resetAssessmentStoreForTests();
  const adapter = createIndexedDbAssessmentAdapter({ documentId: ID, repository: gated });
  const store = openAssessmentStore({ adapter });
  await store.hydrate([AUTOSAVE]);
  const pending = store.commit([{ key: AUTOSAVE, value: '{"v":1}' }], { operationId: 'f1' });
  await reached;
  const inflight = adapter.describe().inflight;
  assert.deepEqual({ opId: inflight.opId, base: inflight.base }, { opId: 'f1', base: 1 });
  assert.match(inflight.digest, /^sha256:[a-f0-9]{64}$/u, 'the journal can bind to the content');
  assert.equal(store.lifecycleProbe().pending, true);
  assert.equal(store.read(AUTOSAVE), '{"v":0}', 'unconfirmed data is never visible');
  release();
  assert.equal((await pending).ok, true);
  assert.equal(adapter.describe().inflight, null);
  assert.equal(store.read(AUTOSAVE), '{"v":1}');
});

resetAssessmentStoreForTests();
console.log(`\n${passed} IndexedDB assessment adapter checks passed.`);
