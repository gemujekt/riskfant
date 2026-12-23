#!/usr/bin/env node
/** Pure preparation/contract tests, not a substitute for real IndexedDB tests. */
import assert from 'node:assert/strict';
import {
  createAssessmentRepository,
  assessmentScopeKey,
  addCheckpoint,
  REPOSITORY_DOCUMENT_LIMITS,
  RESERVED_DOCUMENT_IDS,
} from '../src/core/persistence/assessment-repository.js';
import {
  validMigrationRecord,
  repositoryMigrationId,
} from '../src/core/persistence/repository-migration.js';
import {
  formatReadable,
  formatWritable,
  isReservedDocumentId,
  REPOSITORY_FORMAT_VERSION,
} from '../src/core/persistence/repository-format.js';
import { payloadTimeoutMs } from '../src/core/persistence/repository-connection.js';
import { canonicalHash } from '../src/export/integrity.js';
import { RECOVERY_LIMITS } from '../src/core/recovery/validation.js';

const scope = { mode: 'offline', product: 'test', workspace: 'isolated' };
let openAttempts = 0;
const connectionOptions = {
  factory() {
    openAttempts++;
    throw new Error('Unit test must not access storage');
  },
};
const repository = createAssessmentRepository({
  scope,
  writerId: 'unit-test',
  validate: (snapshot) => ({
    ok: typeof snapshot?.autosave === 'string',
    reason: 'synthetic-domain',
  }),
  validators: { __registry__: (snapshot) => ({ ok: Array.isArray(snapshot?.projects) }) },
  connectionOptions,
});
const sourceDigest = await canonicalHash({ source: 'unchanged cells' });
const entry = {
  id: 'first',
  snapshot: { autosave: 'source' },
  metadata: { name: 'Name', history: ['kept'] },
};
const input = { sourceDigest, entries: [entry] };
let passed = 0;
async function check(name, run) {
  await run();
  passed++;
  console.log('✓ ' + name);
}
await check('preparation is deterministic and does not open a database', async () => {
  const first = await repository.prepareMigration(input);
  const second = await repository.prepareMigration(structuredClone(input));
  assert.equal(first.ok, true);
  assert.deepEqual(first.plan, second.plan);
  assert.equal(Object.isFrozen(first.plan), true);
  const migrationId = await repositoryMigrationId(assessmentScopeKey(scope), sourceDigest);
  assert.equal(first.plan.migrationId, migrationId);
  const digest = await canonicalHash({
    schema: 1,
    scope: assessmentScopeKey(scope),
    migrationId,
    sourceDigest,
    entries: [
      {
        id: entry.id,
        digest: await canonicalHash({ snapshot: entry.snapshot, metadata: entry.metadata }),
      },
    ],
  });
  assert.equal(first.plan.digest, digest);
  assert.ok(first.plan.bytes > 0, 'plan carries its payload size for proportional timeouts');
});
await check('migration identity is derived from scope and source, never chosen', async () => {
  const other = await repository.prepareMigration({
    ...input,
    sourceDigest: await canonicalHash({ source: 'changed cells' }),
  });
  const otherScope = createAssessmentRepository({
    scope: { ...scope, workspace: 'other' },
    writerId: 'unit-test',
    validate: () => ({ ok: true }),
    connectionOptions,
  });
  const foreign = await otherScope.prepareMigration(input);
  const own = await repository.prepareMigration(input);
  assert.notEqual(other.plan.migrationId, own.plan.migrationId);
  assert.notEqual(foreign.plan.migrationId, own.plan.migrationId);
  assert.equal(
    (await repository.prepareMigration({ ...input, migrationId: own.plan.migrationId })).reason,
    'migration-contract-required',
  );
  otherScope.close();
});
await check('caller mutations after first await cannot change prepared intent', async () => {
  const mutable = structuredClone(input);
  const pending = repository.prepareMigration(mutable);
  mutable.entries[0].snapshot.autosave = 'later';
  mutable.entries[0].metadata.name = 'later';
  const expected = await repository.prepareMigration(input);
  assert.deepEqual((await pending).plan, expected.plan);
});
await check('entry order does not change manifest identity', async () => {
  const other = { id: 'second', snapshot: { autosave: 'other' } };
  assert.deepEqual(
    (await repository.prepareMigration({ ...input, entries: [entry, other] })).plan.digest,
    (await repository.prepareMigration({ ...input, entries: [other, entry] })).plan.digest,
  );
});
await check(
  'duplicate assessment ids, malformed content and unsupported domain fail closed',
  async () => {
    assert.equal(
      (await repository.prepareMigration({ ...input, entries: [entry, structuredClone(entry)] }))
        .reason,
      'migration-entry-invalid',
    );
    for (const bad of [
      { id: '', snapshot: {} },
      { id: 'bad', snapshot: {} },
      { id: 'bad', snapshot: 'not a map' },
      { id: 'bad', snapshot: { autosave: 'valid' }, metadata: [] },
    ])
      assert.equal(
        (await repository.prepareMigration({ ...input, entries: [bad] })).reason,
        'migration-entry-invalid',
      );
  },
);
await check('reserved documents use their own validator, never the assessment one', async () => {
  assert.deepEqual(RESERVED_DOCUMENT_IDS, ['__registry__', '__systems__', '__control-library__']);
  assert.equal(isReservedDocumentId('__registry__'), true);
  assert.equal(isReservedDocumentId('registry'), false);
  const registry = { id: '__registry__', snapshot: { projects: [] } };
  assert.equal((await repository.prepareMigration({ ...input, entries: [registry] })).ok, true);
  const invalid = await repository.prepareMigration({
    ...input,
    entries: [{ id: '__registry__', snapshot: { autosave: 'assessment shape' } }],
  });
  assert.equal(invalid.reason, 'migration-entry-invalid');
  const missing = await repository.prepareMigration({
    ...input,
    entries: [{ id: '__systems__', snapshot: { systems: [] } }],
  });
  assert.equal(missing.details, 'reserved-validator-required');
  const unknown = await repository.prepareMigration({
    ...input,
    entries: [{ id: '__unknown__', snapshot: { autosave: 'x' } }],
  });
  assert.equal(unknown.details, 'reserved-validator-required');
});
await check('source identity must be explicit', async () => {
  for (const change of [{ sourceDigest: 'not a hash' }, { entries: {} }])
    assert.equal(
      (await repository.prepareMigration({ ...input, ...change })).reason,
      'migration-contract-required',
    );
});
await check('node, depth, entry and the separate repository document limit', async () => {
  assert.equal(REPOSITORY_DOCUMENT_LIMITS.fileBytes, 24 * 1024 * 1024);
  assert.equal(RECOVERY_LIMITS.fileBytes, 5 * 1024 * 1024, 'import/recovery limits stay separate');
  assert.equal(
    (
      await repository.prepareMigration({
        ...input,
        entries: Array.from({ length: 501 }, (_, index) => ({
          id: String(index),
          snapshot: { autosave: '' },
        })),
      })
    ).reason,
    'migration-contract-required',
  );
  // Larger than the 5 MiB recovery file limit, below the repository bound.
  const eight = await repository.prepareMigration({
    ...input,
    entries: [{ id: 'large', snapshot: { autosave: 'x'.repeat(8 * 1024 * 1024) } }],
  });
  assert.equal(eight.ok, true, 'an 8 MiB assessment remains migratable');
  assert.equal(
    (
      await repository.prepareMigration({
        ...input,
        entries: [
          {
            id: 'large',
            snapshot: { autosave: 'x'.repeat(REPOSITORY_DOCUMENT_LIMITS.fileBytes) },
          },
        ],
      })
    ).reason,
    'migration-entry-invalid',
  );
  let nested = {};
  for (let index = 0; index < 40; index++) nested = { child: nested };
  assert.equal(
    (await repository.prepareMigration({ ...input, entries: [{ ...entry, metadata: nested }] }))
      .reason,
    'recovery-depth-limit',
  );
});
await check('accessors and `__proto__` keys are rejected without execution', async () => {
  let invoked = false;
  const unsafe = {
    id: 'unsafe',
    get snapshot() {
      invoked = true;
      return {};
    },
  };
  assert.equal(
    (await repository.prepareMigration({ ...input, entries: [unsafe] })).reason,
    'recovery-value-invalid',
  );
  assert.equal(invoked, false);
  const snapshot = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(
    (await repository.prepareMigration({ ...input, entries: [{ id: 'bad', snapshot }] })).reason,
    'recovery-key-prohibited',
  );
  assert.equal({}.polluted, undefined);
});
await check(
  'plans cannot be forged, replayed from JSON, or transferred between repository instances',
  async () => {
    const prepared = await repository.prepareMigration(input);
    assert.equal(
      (await repository.stageMigration({ ...prepared.plan })).reason,
      'migration-plan-required',
    );
    assert.equal(
      (await repository.commitMigration({ ...prepared.plan }, { sourceUnchanged: () => true }))
        .reason,
      'migration-plan-required',
    );
    assert.equal(
      (await repository.commitMigration(prepared.plan)).reason,
      'migration-source-check-required',
    );
    const other = createAssessmentRepository({
      scope,
      writerId: 'other',
      validate: () => ({ ok: true }),
      connectionOptions,
    });
    assert.equal((await other.stageMigration(prepared.plan)).reason, 'migration-plan-required');
    other.close();
  },
);
await check(
  'manifest shapes reject unexpected schema, duplicate ids and nested descriptor data',
  async () => {
    const record = {
      schema: 1,
      scope: assessmentScopeKey(scope),
      migrationId: 'migration',
      sourceDigest,
      digest: sourceDigest,
      state: 'staging',
      entries: [{ id: 'first', digest: sourceDigest }],
    };
    assert.equal(validMigrationRecord(record, record.scope), true);
    for (const change of [
      { schema: 2 },
      { state: 'done' },
      { scope: 'foreign' },
      { entries: [record.entries[0], record.entries[0]] },
      { entries: [{ ...record.entries[0], nested: {} }] },
    ])
      assert.equal(validMigrationRecord({ ...record, ...change }, record.scope), false);
  },
);
await check('checkpoints are pruned instead of blocking saves; revision 1 survives', () => {
  let checkpoints = [1];
  const pruned = [];
  for (let revision = 2; revision <= 40; revision++) {
    const next = addCheckpoint(checkpoints, revision);
    checkpoints = next.checkpoints;
    pruned.push(...next.pruned);
  }
  assert.equal(checkpoints.length, 16);
  assert.equal(checkpoints[0], 1, 'the migration original is protected');
  assert.deepEqual(
    checkpoints.slice(1),
    Array.from({ length: 15 }, (_, index) => 26 + index),
  );
  assert.equal(pruned.length, 39 - 15);
  assert.deepEqual(addCheckpoint([1, 5], 5), { checkpoints: [1, 5], pruned: [] });
});
await check('content format: newer data is never written, readable only if declared', () => {
  assert.equal(REPOSITORY_FORMAT_VERSION, 1);
  assert.equal(formatReadable(undefined), true);
  assert.equal(formatWritable(undefined), true);
  const sameReader = { version: 2, minReaderVersion: 1 };
  assert.equal(formatReadable(sameReader), true);
  assert.equal(formatWritable(sameReader), false);
  const newReader = { version: 2, minReaderVersion: 2 };
  assert.equal(formatReadable(newReader), false);
  assert.equal(formatWritable(newReader), false);
  for (const invalid of [{}, { version: 1 }, { version: 1, minReaderVersion: 2 }, [], 'v1'])
    assert.equal(formatReadable(invalid), false);
});
await check('transaction timeouts grow with the committed payload', () => {
  assert.equal(payloadTimeoutMs(0), 10_000);
  assert.equal(payloadTimeoutMs(1), 11_000);
  assert.equal(payloadTimeoutMs(24 * 1024 * 1024), 34_000);
  assert.equal(payloadTimeoutMs(Number.NaN), 10_000);
});
assert.equal(openAttempts, 0, 'all pure checks run without storage access');
repository.close();
console.log(
  `Assessment migration preparation: ${passed} groups passed. Browser transaction tests still required.`,
);
