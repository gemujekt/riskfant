#!/usr/bin/env node
/**
 * Emergency journal of IndexedDB builds:
 * deltas only, fixed size bound, bound to scope, build, writer and head;
 * replayed only on the same base (or the landed in-flight commit of the same
 * writer) without a foreign writer in between, otherwise quarantined and
 * reported. Journal, quarantine and marker use the key namespace of the
 * scope (one slot per scope); a newer build's journal stays untouched.
 * Registered as BACKUPS and removed by a data reset of its namespace.
 */
import assert from 'node:assert/strict';
import {
  buildEmergencyJournal,
  clearEmergencyJournal,
  clearUnreadableJournalQuarantine,
  clearUnsavedMarker,
  discardJournalQuarantine,
  readUnsavedMarker,
  UNSAVED_MARKER_KEY,
  writeUnsavedMarker,
  decideEmergencyJournal,
  decodeEmergencyJournal,
  emergencyJournalKeys,
  EMERGENCY_JOURNAL_KEY,
  EMERGENCY_JOURNAL_MAX_CHARS,
  EMERGENCY_JOURNAL_QUARANTINE_KEY,
  encodeEmergencyJournal,
  JOURNAL_DECISIONS,
  quarantineEmergencyJournal,
  readEmergencyJournal,
  readJournalQuarantine,
  readUnreadableJournalQuarantine,
  writeEmergencyJournal,
} from '../src/core/persistence/emergency-journal.js';
import {
  ASSESSMENT_RECOVERY_CONTROL_KEYS,
  isAssessmentStorageKey,
} from '../src/core/storage-key-policy.js';
import { WORKING_QUARANTINE_KEY } from '../src/core/persistence/assessment-lifecycle.js';
import { logicalStorageKey } from '../src/core/storage-namespace.js';
import { storagePartitionKeyPrefix } from '../src/core/storage-partition.js';

let passed = 0;
function test(name, run) {
  run();
  passed += 1;
  console.log(`  ok ${name}`);
}

function memoryStorage({ quotaAt = Infinity } = {}) {
  const cells = new Map();
  return {
    cells,
    getItem: (key) => (cells.has(key) ? cells.get(key) : null),
    setItem(key, value) {
      const text = String(value);
      if (text.length > quotaAt) {
        const error = new Error('quota');
        error.name = 'QuotaExceededError';
        throw error;
      }
      cells.set(key, text);
    },
    removeItem: (key) => cells.delete(key),
  };
}

const SCOPE = '["offline","riskfant-offline","default"]';
const BUILD = 'test-build|riskfant';
const record = (overrides = {}) =>
  buildEmergencyJournal({
    scopeKey: SCOPE,
    build: BUILD,
    writerId: 'writer-a',
    fence: 4,
    base: { revision: 7, digest: 'sha256:' + 'a'.repeat(64) },
    inflight: null,
    operationId: 'journal-1',
    cells: [['riskfant_risk_assessment_autosave', '{"v":2}']],
    now: () => new Date('2026-10-01T10:00:00Z'),
    ...overrides,
  });

console.log('Emergency journal (S3b)');

test('the journal keys are recovery control keys: BACKUPS, reset, never assessment content', () => {
  for (const key of [
    EMERGENCY_JOURNAL_KEY,
    EMERGENCY_JOURNAL_QUARANTINE_KEY,
    UNSAVED_MARKER_KEY,
    // Quarantine cell of the working document: never snapshot or imported.
    WORKING_QUARANTINE_KEY,
  ]) {
    assert.ok(ASSESSMENT_RECOVERY_CONTROL_KEYS.has(key), key);
    assert.equal(isAssessmentStorageKey(key), false, `${key} is no working-window cell`);
  }
});

test('encode and decode round-trip with a checksum; tampering makes it unreadable', () => {
  const encoded = encodeEmergencyJournal(record());
  assert.equal(encoded.ok, true);
  const decoded = decodeEmergencyJournal(encoded.raw);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.record.cells, [['riskfant_risk_assessment_autosave', '{"v":2}']]);
  const tampered = encoded.raw.replace('{\\"v\\":2}', '{\\"v\\":3}');
  assert.notEqual(tampered, encoded.raw);
  assert.equal(decodeEmergencyJournal(tampered).reason, 'journal-unreadable');
  assert.equal(decodeEmergencyJournal('{broken').reason, 'journal-unreadable');
  const newer = JSON.stringify({ ...record(), schema: 2, checksum: 'sha256:x' });
  assert.equal(
    decodeEmergencyJournal(newer).reason,
    'journal-schema-newer',
    'a newer journal is recognised, not called unreadable',
  );
});

test('only valid deltas are journalled (no `__proto__` keys, no empty journal)', () => {
  assert.equal(encodeEmergencyJournal(record({ cells: [] })).ok, false);
  assert.equal(encodeEmergencyJournal(record({ cells: [['__proto__', 'x']] })).ok, false);
  assert.equal(encodeEmergencyJournal(record({ fence: null })).ok, false, 'needs a writer fence');
});

test('the fixed size bound is enforced; above it nothing is written', () => {
  const big = 'x'.repeat(EMERGENCY_JOURNAL_MAX_CHARS);
  const result = writeEmergencyJournal(record({ cells: [['riskfant_x', big]] }), {
    storage: memoryStorage(),
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'journal-too-large');
});

test('without room in localStorage the write fails visibly (prompt-only protection)', () => {
  const storage = memoryStorage({ quotaAt: 10 });
  const result = writeEmergencyJournal(record(), { storage });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'journal-quota');
  assert.equal(storage.cells.size, 0);
});

test('write, read back and clear only the expected journal', () => {
  const storage = memoryStorage();
  assert.equal(writeEmergencyJournal(record(), { storage }).ok, true);
  const read = readEmergencyJournal({ storage });
  assert.equal(read.ok, true);
  assert.equal(read.record.operationId, 'journal-1');
  assert.equal(clearEmergencyJournal({ storage, expectedRaw: 'other' }).reason, 'journal-changed');
  assert.equal(clearEmergencyJournal({ storage, expectedRaw: read.raw }).ok, true);
  assert.deepEqual(readEmergencyJournal({ storage }), { ok: true, record: null, raw: null });
});

const acquired = { previous: { owner: 'writer-a', fence: 4 } };
const head = { revision: 7, digest: 'sha256:' + 'a'.repeat(64) };

test('replay only on the same base without a foreign writer in between', () => {
  assert.equal(
    decideEmergencyJournal({ record: record(), scopeKey: SCOPE, build: BUILD, acquired, head })
      .action,
    JOURNAL_DECISIONS.REPLAY,
  );
});

test('another scope key inside this namespace is quarantined, never replayed or kept', () => {
  const decision = decideEmergencyJournal({
    record: record(),
    scopeKey: '["offline","riskfant-offline","3x3"]',
    build: BUILD,
    acquired,
    head,
  });
  assert.equal(decision.action, JOURNAL_DECISIONS.QUARANTINE);
  assert.equal(decision.reason, 'journal-scope-changed');
});

test('every scope has its own physical slot; the views of other scopes never see it', () => {
  const own = emergencyJournalKeys({ workspace: 'default' });
  const other = emergencyJournalKeys({ workspace: 'partition-other-build' });
  assert.deepEqual(own, {
    journal: EMERGENCY_JOURNAL_KEY,
    quarantine: EMERGENCY_JOURNAL_QUARANTINE_KEY,
    marker: UNSAVED_MARKER_KEY,
  });
  for (const name of ['journal', 'quarantine', 'marker']) {
    assert.equal(other[name], storagePartitionKeyPrefix('partition-other-build') + own[name], name);
    assert.equal(
      logicalStorageKey('partition-own-build', other[name]),
      null,
      `${name}: invisible to another namespace (reset, export, enumeration)`,
    );
    assert.equal(
      logicalStorageKey('partition-other-build', own[name]),
      null,
      `${name}: the default slot is invisible to a partition namespace`,
    );
    assert.equal(isAssessmentStorageKey(other[name]), false, `${name}: no working-window cell`);
  }
});

test('another build, another writer or a moved head lead to quarantine', () => {
  const cases = [
    [{ build: 'other' }, 'journal-build-changed'],
    [{ acquired: { previous: { owner: 'writer-b', fence: 5 } } }, 'journal-writer-changed'],
    [{ acquired: { previous: { owner: 'writer-a', fence: 5 } } }, 'journal-writer-changed'],
    [{ acquired: { previous: null } }, 'journal-writer-changed'],
    [{ head: { revision: 8, digest: 'sha256:' + 'b'.repeat(64) } }, 'journal-base-changed'],
  ];
  for (const [override, reason] of cases) {
    const decision = decideEmergencyJournal({
      record: record(),
      scopeKey: SCOPE,
      build: BUILD,
      acquired,
      head,
      ...override,
    });
    assert.equal(decision.action, JOURNAL_DECISIONS.QUARANTINE, reason);
    assert.equal(decision.reason, reason);
  }
});

test('the landed in-flight commit of the same writer still allows the replay', () => {
  const inflight = { opId: 'op-9', base: 7, digest: 'sha256:' + 'c'.repeat(64) };
  const decision = decideEmergencyJournal({
    record: record({ inflight, operationId: 'op-9' }),
    scopeKey: SCOPE,
    build: BUILD,
    acquired,
    head: { revision: 8, digest: inflight.digest },
  });
  assert.equal(decision.action, JOURNAL_DECISIONS.REPLAY);
  assert.equal(decision.inflight, true);
});

const OTHER_SCOPE = '["offline","riskfant-offline","partition-other-build"]';
const OTHER_KEYS = emergencyJournalKeys({ workspace: 'partition-other-build' });

test('quarantine keeps the exact bytes with a digest and the scope; never evicts silently', () => {
  const storage = memoryStorage();
  const first = quarantineEmergencyJournal({
    raw: 'one',
    reason: 'journal-base-changed',
    scopeKey: SCOPE,
    storage,
  });
  assert.equal(first.persisted, true);
  assert.equal(first.entry.raw, 'one');
  assert.equal(first.entry.scope, SCOPE);
  assert.match(first.entry.digest, /^sha256:[a-f0-9]{64}$/u);
  quarantineEmergencyJournal({ raw: 'two', reason: 'x', scopeKey: SCOPE, storage });
  quarantineEmergencyJournal({ raw: 'three', reason: 'x', scopeKey: SCOPE, storage });
  const fourth = quarantineEmergencyJournal({ raw: 'four', reason: 'x', scopeKey: SCOPE, storage });
  assert.equal(fourth.persisted, false, 'a full quarantine keeps the new entry in memory only');
  assert.equal(fourth.reason, 'quarantine-full');
  const entries = readJournalQuarantine({ storage });
  assert.deepEqual(
    entries.map((entry) => entry.raw),
    ['three', 'two', 'one'],
    'no existing (unacknowledged) entry was evicted',
  );
  const otherScope = quarantineEmergencyJournal({
    raw: 'other scope',
    reason: 'x',
    scopeKey: OTHER_SCOPE,
    storage,
    keys: OTHER_KEYS,
  });
  assert.equal(otherScope.persisted, true, 'a full quarantine of one scope never blocks another');
  const again = quarantineEmergencyJournal({ raw: 'one', reason: 'x', scopeKey: SCOPE, storage });
  assert.equal(again.alreadyQuarantined, true, 'the same bytes are kept once');
  const full = memoryStorage({ quotaAt: 2 });
  const memoryOnly = quarantineEmergencyJournal({ raw: 'kept', reason: 'x', storage: full });
  assert.equal(memoryOnly.persisted, false, 'without room the entry exists only in memory');
  assert.equal(memoryOnly.entry.raw, 'kept');
});

test('an entry above the quarantine bound is offered only as a download', () => {
  const storage = memoryStorage();
  const huge = quarantineEmergencyJournal({
    raw: 'x'.repeat(2_097_152 + 1),
    reason: 'rehydrated',
    scopeKey: SCOPE,
    storage,
  });
  assert.equal(huge.persisted, false);
  assert.equal(huge.reason, 'quarantine-too-large');
  assert.equal(storage.cells.size, 0, 'the quota of the journal stays free');
});

test('entries are shown per scope namespace and removed only there once discarded', () => {
  const storage = memoryStorage();
  const own = quarantineEmergencyJournal({ raw: 'own', reason: 'x', scopeKey: SCOPE, storage });
  const foreign = quarantineEmergencyJournal({
    raw: 'foreign',
    reason: 'x',
    scopeKey: OTHER_SCOPE,
    storage,
    keys: OTHER_KEYS,
  });
  assert.deepEqual(
    readJournalQuarantine({ storage }).map((entry) => entry.raw),
    ['own'],
    'only the own namespace, never the entries of another scope',
  );
  discardJournalQuarantine([own.entry.digest, foreign.entry.digest], { storage });
  assert.equal(storage.cells.has(EMERGENCY_JOURNAL_QUARANTINE_KEY), false, 'own key removed');
  assert.deepEqual(
    readJournalQuarantine({ storage, keys: OTHER_KEYS }).map((entry) => entry.raw),
    ['foreign'],
    'the other scope keeps its entry, even with its digest in the discard list',
  );
  const capacity = quarantineEmergencyJournal({
    raw: 'next',
    reason: 'x',
    scopeKey: SCOPE,
    storage,
  });
  assert.equal(capacity.persisted, true, 'the full capacity is available again');
});

test('a journal of another scope never blocks this one; an unreadable or newer one stays', () => {
  const storage = memoryStorage();
  const otherRecord = record({ scopeKey: OTHER_SCOPE });
  assert.equal(writeEmergencyJournal(otherRecord, { storage, keys: OTHER_KEYS }).ok, true);
  const own = writeEmergencyJournal(record(), { storage });
  assert.equal(own.ok, true, 'the own slot is free despite the journal of another scope');
  assert.equal(
    readEmergencyJournal({ storage, keys: OTHER_KEYS }).record.scope,
    OTHER_SCOPE,
    'the journal of the other scope is untouched',
  );
  storage.cells.delete(EMERGENCY_JOURNAL_KEY);
  storage.cells.set(EMERGENCY_JOURNAL_KEY, '{broken');
  assert.equal(writeEmergencyJournal(record(), { storage }).reason, 'journal-slot-occupied');
  storage.cells.set(EMERGENCY_JOURNAL_KEY, JSON.stringify({ ...record(), schema: 2 }));
  const newer = writeEmergencyJournal(record(), { storage });
  assert.equal(newer.reason, 'journal-slot-occupied', 'a newer journal is never overwritten');
  assert.equal(newer.occupant, 'journal-schema-newer');
  storage.cells.delete(EMERGENCY_JOURNAL_KEY);
  assert.equal(writeEmergencyJournal(record(), { storage }).ok, true);
  assert.equal(
    writeEmergencyJournal(record({ operationId: 'journal-2' }), { storage }).ok,
    true,
    'its own scope replaces the previous journal of this build',
  );
});

test('only the same writer with a fence not above its own replaces the journal in the slot', () => {
  const storage = memoryStorage();
  assert.equal(writeEmergencyJournal(record({ fence: 5 }), { storage }).ok, true);
  const foreign = writeEmergencyJournal(
    record({ writerId: 'writer-b', fence: 9, operationId: 'journal-b' }),
    { storage },
  );
  assert.equal(foreign.reason, 'journal-slot-occupied', 'another writer never replaces it');
  assert.equal(foreign.occupant, 'journal-writer-changed');
  const stale = writeEmergencyJournal(record({ fence: 4, operationId: 'journal-old' }), {
    storage,
  });
  assert.equal(stale.reason, 'journal-slot-occupied', 'an older fence of the writer neither');
  assert.equal(stale.occupant, 'journal-fence-newer');
  assert.equal(readEmergencyJournal({ storage }).record.operationId, 'journal-1');
  assert.equal(
    writeEmergencyJournal(record({ fence: 5, operationId: 'journal-2' }), { storage }).ok,
    true,
    'the same fence replaces it',
  );
  assert.equal(
    writeEmergencyJournal(record({ fence: 6, operationId: 'journal-3' }), { storage }).ok,
    true,
    'the writer after a reload (adopted identity, new fence) replaces it',
  );
  const held = storage.getItem(EMERGENCY_JOURNAL_KEY);
  const blocked = writeEmergencyJournal(record({ fence: 7, operationId: 'journal-4' }), {
    storage,
    heldRaw: held,
  });
  assert.equal(blocked.reason, 'journal-slot-occupied', 'a held journal keeps the slot');
  assert.equal(blocked.occupant, 'journal-held');
  assert.equal(storage.getItem(EMERGENCY_JOURNAL_KEY), held, 'the held bytes are unchanged');
});

test('the unsaved marker keeps one entry per scope; each build clears only its own', () => {
  const storage = memoryStorage();
  assert.equal(readUnsavedMarker({ scopeKey: SCOPE, storage }), null);
  assert.equal(
    writeUnsavedMarker({ scopeKey: SCOPE, writerId: 'writer-a', base: 7, storage }).ok,
    true,
  );
  writeUnsavedMarker({ scopeKey: OTHER_SCOPE, writerId: 'writer-b', base: 2, storage });
  const marker = readUnsavedMarker({ scopeKey: SCOPE, storage });
  assert.equal(marker.scope, SCOPE);
  assert.equal(marker.writerId, 'writer-a');
  assert.equal(marker.base, 7);
  assert.equal(marker.after, null, 'a marker of an episode start follows no journal');
  writeUnsavedMarker({
    scopeKey: SCOPE,
    writerId: 'writer-a',
    base: 7,
    after: 'journal-9',
    storage,
  });
  assert.equal(
    readUnsavedMarker({ scopeKey: SCOPE, storage }).after,
    'journal-9',
    'a marker written after a journal names it',
  );
  assert.equal(clearUnsavedMarker({ scopeKey: SCOPE, storage }).ok, true);
  assert.equal(readUnsavedMarker({ scopeKey: SCOPE, storage }), null);
  assert.equal(
    readUnsavedMarker({ scopeKey: OTHER_SCOPE, storage }).writerId,
    'writer-b',
    'the marker of another scope survives',
  );
  clearUnsavedMarker({ scopeKey: OTHER_SCOPE, storage });
  assert.equal(storage.cells.has(UNSAVED_MARKER_KEY), false);
  storage.cells.set(UNSAVED_MARKER_KEY, '{broken');
  assert.equal(readUnsavedMarker({ scopeKey: SCOPE, storage }), null, 'unreadable is ignored');
});

test('protected keys travel with the journal; without protection the format is unchanged', () => {
  const built = record({
    cells: [
      ['riskfant_risk_assessment_autosave', '{"v":2}'],
      ['riskfant.gdpr.v1', '{"g":1}'],
    ],
    protectedKeys: ['riskfant_risk_assessment_autosave', 'riskfant_not_journalled'],
  });
  assert.deepEqual(built.protectedKeys, ['riskfant_risk_assessment_autosave'], 'journalled keys only');
  const decoded = decodeEmergencyJournal(encodeEmergencyJournal(built).raw);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.record.protectedKeys, ['riskfant_risk_assessment_autosave']);
  assert.equal(Object.hasOwn(record(), 'protectedKeys'), false);
  const tampered = JSON.parse(encodeEmergencyJournal(built).raw);
  tampered.protectedKeys = [];
  assert.equal(
    decodeEmergencyJournal(JSON.stringify(tampered)).reason,
    'journal-unreadable',
    'the checksum covers the protection',
  );
});

test('an unreadable quarantine cell is reported, never overwritten, freed only explicitly', () => {
  for (const damaged of ['[{"raw":"cut', '{"profiles":"not a list"}']) {
    const storage = memoryStorage();
    storage.cells.set(EMERGENCY_JOURNAL_QUARANTINE_KEY, damaged);
    assert.deepEqual(readJournalQuarantine({ storage }), []);
    const unreadable = readUnreadableJournalQuarantine({ storage });
    assert.equal(unreadable?.raw, damaged, 'the exact bytes are offered');
    assert.match(unreadable.digest, /^sha256:[a-f0-9]{64}$/u);
    const next = quarantineEmergencyJournal({ raw: 'new', reason: 'x', scopeKey: SCOPE, storage });
    assert.equal(next.persisted, false, 'a new copy stays in memory');
    assert.equal(next.reason, 'quarantine-unreadable');
    discardJournalQuarantine([unreadable.digest], { storage });
    assert.equal(storage.getItem(EMERGENCY_JOURNAL_QUARANTINE_KEY), damaged, 'never overwritten');
    assert.equal(
      clearUnreadableJournalQuarantine({ storage, expectedRaw: 'other' }).ok,
      false,
      'only the reported bytes are freed',
    );
    assert.equal(clearUnreadableJournalQuarantine({ storage, expectedRaw: damaged }).ok, true);
    assert.equal(readUnreadableJournalQuarantine({ storage }), null);
    assert.equal(
      quarantineEmergencyJournal({ raw: 'new', reason: 'x', scopeKey: SCOPE, storage }).persisted,
      true,
      'after the explicit release the quarantine works again',
    );
  }
  const sound = memoryStorage();
  quarantineEmergencyJournal({ raw: 'one', reason: 'x', scopeKey: SCOPE, storage: sound });
  assert.equal(readUnreadableJournalQuarantine({ storage: sound }), null, 'a list is readable');
});

console.log(`\n${passed} emergency journal checks passed.`);
