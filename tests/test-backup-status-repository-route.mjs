#!/usr/bin/env node
/**
 * Regression gate: in portfolio builds on the IndexedDB
 * repository the project-backup status cell lives in the portfolio registry
 * document. It must not be submitted as a working-document cell, which the
 * project document validator refuses ('invalid-data'); otherwise the UI shows
 * "Change not saved: Assessment too large to save" after every project-file
 * export and a "Notice about unsaved changes" on the next start.
 */
import assert from 'node:assert/strict';

globalThis.localStorage = {
  getItem() {
    throw new Error('the status cell must not use the working cells in the repository branch');
  },
  setItem() {
    throw new Error('the status cell must not use the working cells in the repository branch');
  },
};

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const S = await import('../src/core/persistence/assessment-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const B = await import('../src/core/project-backup-status.js');

P.resetPortfolioRepositoryForTests();
S.resetAssessmentStoreForTests();
const repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [C.KEY_PROJECTS]: '[]' });
const working = W.openPortfolioWorkingStore({ repository });
const installed = await P.installPortfolioRepository({
  repository,
  working,
  scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
  assertOwnership: () => ({ ok: true }),
  authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
});
assert.equal(installed.ok, true, JSON.stringify(installed));

const failures = [];
const stopListening = S.subscribeWorkingCommitFailures((result, meta) =>
  failures.push({ reason: result?.reason, source: meta?.source }),
);

const remembered = await B.rememberProjectExport({
  at: '2026-10-09T21:00:00.000Z',
  filename: 'riskfant_X_Project-File.ai-risk-project.json',
  projectSchemaVersion: '1.0.0',
  projectVersion: 'v1.0',
  scopeKey: 'portfolio:p1',
});
assert.equal(remembered, true, 'the status commit is confirmed');
const raw = P.readPortfolioCell(B.PROJECT_BACKUP_STATUS_KEY);
assert.ok(raw, 'the cell is stored in the portfolio registry document');
assert.equal(JSON.parse(raw).scopeKey, 'portfolio:p1');
assert.equal(
  B.readProjectBackupStatus({ scopeKey: 'portfolio:p1' }).lastExportFilename,
  'riskfant_X_Project-File.ai-risk-project.json',
);
assert.deepEqual(failures, [], 'no commit failure is reported (no "too large" toast)');
console.log('  ok the export status is committed to the registry document and read back');

const cleared = await B.clearProjectBackupStatus();
assert.equal(cleared.ok, true, JSON.stringify(cleared));
assert.equal(P.readPortfolioCell(B.PROJECT_BACKUP_STATUS_KEY), null);
assert.deepEqual(failures, []);
console.log('  ok clearing the status removes the registry cell without a failure report');

// The last project file of an assessment stays with its entry and is nothing new to back up.
const row = { id: 'p1', name: 'A', updatedAt: '2026-10-01T00:00:00.000Z' };
await P.updateRepositoryProjects(() => [row]);
const batches = [];
const stopBatches = P.onPortfolioRepositoryCommitted((event) => batches.push(event.contentChanged));
const lastExport = { at: '2026-10-09T21:00:00.000Z', version: 'v1.0' };
await P.updateRepositoryProjects((projects) => projects.map((p) => ({ ...p, lastExport })), { contentChanged: false });
assert.deepEqual([P.repositoryProjects(), batches], [[{ ...row, lastExport }], [false]]);
await P.updateRepositoryProjects((projects) => projects.map((p) => ({ ...p, name: 'B' })));
assert.deepEqual(batches, [false, true]);
stopBatches?.();
console.log('  ok the last export of an assessment is kept without a change to back up');

P.uninstallPortfolioRepository();
const refused = await B.rememberProjectExport({
  at: '2026-10-09T21:01:00.000Z',
  filename: 'x.ai-risk-project.json',
  scopeKey: 'portfolio:p1',
});
assert.equal(refused, false, 'fail closed while the repository is not installed');
assert.deepEqual(B.readProjectBackupStatus({ scopeKey: 'portfolio:p1' }), {});
stopListening();
console.log('  ok without an installed repository the status is neither written nor read');
console.log('\nBackup status repository route passed');
