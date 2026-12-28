#!/usr/bin/env node
/**
 * The backup reminder speaks of changes only when there are some.
 *
 * - A full backup and the reminder compare the same revision counter: without an edit after the
 *   backup nothing is recorded, with one it is.
 * - The empty assessment of the first start is no change; the reminder starts with the first entry.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';

installInterfaceLoader();
installInterfaceDom();
const cells = new Map();
globalThis.localStorage = {
  getItem: (key) => cells.get(key) ?? null,
  setItem: (key, value) => void cells.set(key, String(value)),
  removeItem: (key) => void cells.delete(key),
};

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Projects = await import('../src/portfolio/projects-store.js');
const Safeguard = await import('../src/core/persistence/storage-safeguard.js');
const { runFullBackup } = await import('../src/core/persistence/full-backup.js');
const { readBackupReminderState, recordAssessmentChange } =
  await import('../src/core/backup-reminder.js');
const { ASSESSMENT_STORAGE_AUTHORITY_KEY } = await import('../src/core/storage-key-policy.js');
const { canonicalHashSync, canonicalStringify } = await import('../src/export/integrity.js');

const scope = { mode: 'offline', product: 'riskfant-offline', workspace: 'default' };
const digest = `sha256:${'0'.repeat(64)}`;
const marker = {
  schema: 1,
  state: 'indexeddb',
  scope,
  repositoryId: '00000000-0000-4000-8000-000000000000',
  migrationId: 'test',
  sourceDigest: digest,
  manifestDigest: digest,
  count: 0,
};
localStorage.setItem(
  ASSESSMENT_STORAGE_AUTHORITY_KEY,
  canonicalStringify({ ...marker, checksum: canonicalHashSync(marker) }),
);

const repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [C.KEY_PROJECTS]: '[]' });
await P.installPortfolioRepository({
  repository,
  working: W.openPortfolioWorkingStore({ repository }),
  scope,
  assertOwnership: () => ({ ok: true }),
  authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
});
const created = await Projects.createProjectWithSnapshot(
  { name: 'Open' },
  { riskfant_risk_assessment_autosave: JSON.stringify({ project: {}, assessments: {} }) },
);
const opened = await Projects.setActiveProjectId(created.project.id);
assert.notEqual(opened?.ok, false, JSON.stringify(opened));

const HOUR = 60 * 60 * 1000;
const scopeKey = 'test-scope';
// The shell reports its own counter of confirmed saves.
let revision = 7;
let entered = true;
let shown = [];
Safeguard.registerWorkingRevisionSource(() => revision);
Safeguard.registerBackupReminderPresenter({
  show: ({ reason }) => shown.push(reason),
  hide() {},
  visible: () => false,
  nothingEntered: () => !entered,
});
// Binds the reminder to the scope of this test.
Safeguard.showBackupReminder('never', { now: 1, scopeKey });
const dirtySince = () => readBackupReminderState(scopeKey).dirtySince;
const start = Date.now();

test('without an edit after the backup there is no unsaved change', async () => {
  Safeguard.backupReminderTick(start);
  revision += 1;
  Safeguard.backupReminderTick(start);
  assert.notEqual(dirtySince(), null, 'the edit is recorded');

  const now = start + HOUR;
  const result = await runFullBackup({
    scopeKey,
    flush: async () => ({ ok: true, flushed: true }),
    repository: async () => ({ ok: true, kind: 'repository', filename: 'backup.json' }),
    now: () => now,
  });
  assert.equal(result.countedAsBackup, true, JSON.stringify(result));
  assert.equal(dirtySince(), null);

  shown = [];
  Safeguard.backupReminderTick(now + 1);
  assert.equal(dirtySince(), null, 'nothing was edited since the backup');
  Safeguard.backupReminderTick(now + 25 * HOUR);
  assert.deepEqual(shown, []);

  revision += 1;
  Safeguard.backupReminderTick(now + 26 * HOUR);
  assert.notEqual(dirtySince(), null, 'a later edit is recorded');
});

test('the reminder starts with the first entry', () => {
  cells.delete('riskfant_backup_reminder_v1');
  entered = false;
  shown = [];
  // The first start stores an empty assessment.
  recordAssessmentChange({ scopeKey, now: start });
  Safeguard.backupReminderTick(start + 1);
  Safeguard.backupReminderTick(start + 48 * HOUR);
  assert.deepEqual(shown, [], 'nothing entered, nothing to back up');

  entered = true;
  revision += 1;
  Safeguard.backupReminderTick(start + 49 * HOUR);
  assert.deepEqual(shown, [], 'the first hour after the first entry is quiet');
  Safeguard.backupReminderTick(start + 51 * HOUR);
  assert.deepEqual(shown, ['never']);
});
