#!/usr/bin/env node
/**
 * A backup that reports success can be restored.
 *
 * - An assessment that can be stored comes back from the full backup, the assessment package and the
 *   encrypted package, also far beyond the size of a usual one.
 * - A data set beyond the size of one file is written to several full backups; each is restorable.
 * - What cannot be restored is named, and such a file does not count as a complete backup.
 * - The emergency backup saves the current state of every assessment first and names what is missing.
 */
import assert from 'node:assert/strict';
import { installInterfaceLoader } from './helpers/interface-dom.mjs';
import test from 'node:test';

// Style sheets are bundled with their module; Node reads them as empty modules.
installInterfaceLoader();

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const S = await import('../src/core/persistence/assessment-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Store = await import('../src/portfolio/projects-store.js');
const Pkg = await import('../src/portfolio/assessment-package.js');
const { preparePortfolioRepositoryFullBackup } =
  await import('../src/portfolio/portfolio-repository-full-backup.js');
const { restoreRecoveryFileAsCopy } = await import('../src/portfolio/project-recovery-backup.js');
const { inspectRecoveryFile, prepareRecoverySnapshot } =
  await import('../src/core/recovery/format-router.js');
const { countsAsCompleteBackup } = await import('../src/core/persistence/full-backup.js');
const { describeBackupResult } =
  await import('../src/core/persistence/storage-safeguard-panel.js');
const { exportOfflineRepositoryRescue } =
  await import('../src/core/persistence/offline-repository-rescue.js');
const { canonicalHash } = await import('../src/export/integrity.js');
const { setLanguage } = await import('../src/core/i18n.js');

const AUTOSAVE = 'riskfant_risk_assessment_autosave';
const MB = 1024 * 1024;
const SENTENCE = 'Anlage aus dem "Betriebshandbuch", Abschnitt Betrieb. ';
const longText = (bytes) => SENTENCE.repeat(Math.ceil(bytes / SENTENCE.length));
const snapshotOf = (name, bytes = 0) => ({
  [AUTOSAVE]: JSON.stringify({
    system: { name, description: longText(bytes) },
    project: { name },
    assessments: { 1: { relevant: true, justification: 'Reason' } },
    customThreats: [],
  }),
});
const settle = async () => ({ ok: true });

let repository;
/** Opens the portfolio on the stored documents, as at the start of the application. */
async function start() {
  P.resetPortfolioRepositoryForTests();
  S.resetAssessmentStoreForTests();
  const installed = await P.installPortfolioRepository({
    repository,
    working: W.openPortfolioWorkingStore({ repository }),
    scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
    assertOwnership: () => ({ ok: true }),
    authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
  });
  assert.equal(installed.ok, true, JSON.stringify(installed));
}
async function portfolio(assessments) {
  repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
  await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [C.KEY_PROJECTS]: '[]' });
  await start();
  const ids = [];
  for (const [name, bytes] of assessments) {
    const created = await Store.createProjectWithSnapshot({ name }, snapshotOf(name, bytes));
    assert.equal(created.ok, true, JSON.stringify(created).slice(0, 300));
    ids.push(created.project.id);
  }
  return ids;
}
const description = (snapshot) => JSON.parse(snapshot[AUTOSAVE]).system.description;

test('a large stored assessment comes back from backup, package and encrypted package', async () => {
  const [id] = await portfolio([['Large', 18 * MB]]);
  const prepared = await preparePortfolioRepositoryFullBackup({ settle });
  assert.equal(prepared.ok, true, JSON.stringify(prepared).slice(0, 300));
  assert.equal(prepared.restorableCount, 1, prepared.payload.assessments[0].manifest.reason);

  const restored = await restoreRecoveryFileAsCopy(prepared.text, { entryId: id, name: 'Copy' });
  assert.equal(restored.ok, true, JSON.stringify(restored).slice(0, 300));
  const copy = Store.readSnapshotForMutation(restored.projectId).snapshot;
  assert.equal(description(copy), longText(18 * MB));

  const [medium] = await portfolio([['Medium', 6 * MB]]);
  const pkg = await Pkg.buildAssessmentPackage(medium);
  assert.equal(pkg.ok, true, pkg.reason);
  const vault = await Pkg.buildEncryptedAssessmentVault(medium);
  assert.equal(vault.ok, true, vault.reason);
  for (const [file, context] of [
    [pkg.payload, {}],
    [vault.vault, { privateKey: JSON.stringify(vault.privateKey) }],
  ]) {
    const inspected = await inspectRecoveryFile(JSON.stringify(file), context);
    assert.equal(inspected.ok, true, inspected.reason);
    assert.equal(inspected.entries[0].status, 'restorable', inspected.entries[0].reason);
    assert.equal(description(inspected.entries[0].snapshot), longText(6 * MB));
  }
});

test('beyond the size of one file, several files bring every assessment back', async () => {
  const ids = await portfolio([
    ['One', 14 * MB],
    ['Two', 14 * MB],
    ['Three', 14 * MB],
    ['Four', 14 * MB],
  ]);
  const prepared = await preparePortfolioRepositoryFullBackup({ settle });
  assert.equal(prepared.ok, true, `no backup: ${prepared.reason}`);
  assert.equal(prepared.assessmentCount, 4);
  assert.equal(prepared.restorableCount, 4);
  assert.ok(prepared.files.length > 1);
  const found = [];
  for (const { text, payload } of prepared.files) {
    assert.ok(Buffer.byteLength(text) <= 50 * MB);
    assert.equal(payload.format, 'riskfant-assessment-backup');
    assert.equal(payload.schemaVersion, '1');
    const inspected = await inspectRecoveryFile(text);
    assert.equal(inspected.ok, true, inspected.reason);
    for (const entry of inspected.entries) {
      assert.equal(entry.status, 'restorable', entry.reason);
      found.push(entry.id);
    }
  }
  assert.deepEqual(found.sort(), [...ids].sort());
});

test('assessments that cannot be restored are named, the file is no complete backup', async () => {
  const [, damaged] = await portfolio([['Sound'], ['Damaged'], ['Unsupported']]);
  repository.faults.load = (id) => (id === damaged ? 'corrupt' : null);
  await start();
  const prepared = await preparePortfolioRepositoryFullBackup({
    settle,
    verifySnapshot: async (raw) =>
      JSON.stringify(raw).includes('Unsupported')
        ? { ok: false, reason: 'recovery-schema-unsupported' }
        : prepareRecoverySnapshot(raw),
  });
  assert.equal(prepared.ok, true, `one damaged assessment blocks the backup: ${prepared.reason}`);
  assert.equal(prepared.assessmentCount, 3);
  assert.equal(prepared.restorableCount, 1);
  assert.deepEqual(prepared.notRestorable.map(({ name }) => name).sort(), [
    'Damaged',
    'Unsupported',
  ]);
  const result = { ...prepared, kind: 'provider', filename: 'backup.json' };
  assert.equal(countsAsCompleteBackup(result), false);
  assert.equal(countsAsCompleteBackup({ ...result, restorableCount: 3 }), true);
  for (const [lang, names] of [
    ['de', '„Damaged“'],
    ['en', '“Damaged”'],
  ]) {
    setLanguage(lang);
    assert.ok(describeBackupResult({ ...result, countedAsBackup: false }).includes(names), lang);
  }
});

// ── Emergency backup ────────────────────────────────────────────────────────
/** Read-only IndexedDB with the given records per store. */
function databaseOf(stores) {
  const later = (tx, request, result) => {
    tx.open += 1;
    setTimeout(() => {
      request.result = result;
      request.onsuccess?.();
      tx.open -= 1;
      if (!tx.open) setTimeout(() => !tx.open && tx.oncomplete?.());
    });
    return request;
  };
  const names = Object.keys(stores);
  const db = {
    objectStoreNames: { contains: (name) => names.includes(name) },
    close() {},
    transaction() {
      const tx = { open: 0, abort: () => tx.onabort?.() };
      tx.objectStore = (name) => ({
        getAllKeys: () => later(tx, {}, stores[name].map(([key]) => key)),
        get: (key) =>
          later(
            tx,
            {},
            stores[name].find(([stored]) => JSON.stringify(stored) === JSON.stringify(key))?.[1],
          ),
      });
      return tx;
    },
  };
  return {
    databases: async () => [{ name: 'test' }],
    open() {
      const request = { result: db };
      setTimeout(() => request.onsuccess?.());
      return request;
    },
  };
}

test('the emergency backup holds current states first and names missing assessments', async () => {
  globalThis.IDBKeyRange = { bound: () => null };
  const scope = { mode: 'offline', product: 'riskfant-offline', workspace: 'default' };
  const key = JSON.stringify(['offline', 'riskfant-offline', 'default']);
  const stores = { heads: [], revisions: [], 'migration-staging': [], meta: [] };
  stores.meta.push([[key, 'format'], { version: 1, minReaderVersion: 1 }]);
  for (const [id, kilobytes] of [
    ['a', 200],
    ['b', 200],
    ['c', 900],
  ]) {
    for (const revision of [1, 2]) {
      const content = {
        snapshot: snapshotOf(`${id} r${revision}`, kilobytes * 1024),
        metadata: { name: id },
      };
      const digest = await canonicalHash(content);
      stores.revisions.push([[key, id, revision], { scope: key, id, revision, content, digest }]);
      if (revision === 2) stores.heads.push([[key, id], { scope: key, id, revision, digest }]);
    }
  }
  const factory = () => databaseOf(stores);
  const rescue = (maxBytes) =>
    exportOfflineRepositoryRescue({
      scope,
      appVersion: 'test',
      connectionOptions: { factory, name: 'test' },
      ...(maxBytes ? { maxBytes } : {}),
    });

  const complete = await rescue();
  assert.equal(complete.ok, true, complete.reason);
  assert.equal(complete.partial, false);
  assert.deepEqual(complete.missing, []);

  // Room for the two small current states only.
  const small = await rescue(MB);
  assert.equal(small.ok, true, small.reason);
  assert.equal(small.partial, true);
  assert.deepEqual(small.missing, ['c']);
  const kept = JSON.parse(small.text)
    .records.filter((row) => row.store === 'revisions')
    .map((row) => row.key.slice(1).join('/'));
  assert.deepEqual(kept.sort(), ['a/2', 'b/2']);
});
