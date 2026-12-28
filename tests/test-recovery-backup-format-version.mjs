#!/usr/bin/env node
/**
 * Format versions of the recovery backups.
 *
 * - The portfolio full backup (riskfant-assessment-backup) is written with
 *   schema '1' and read back by the recovery router with its exact bytes.
 *   Any other schema ('0', '2', 1) is rejected as 'backup-schema-unsupported'.
 * - The repository rescue archive (riskfant.offline-repository-recovery.v1)
 *   is written with databaseVersion 1 and read back; databaseVersion 2 is
 *   rejected as 'repository-backup-schema-unsupported'.
 * - Envelopes without a writer in the application are not recovery formats:
 *   the router answers 'recovery-format-unsupported'.
 *
 * Run: node tests/test-recovery-backup-format-version.mjs
 */
import assert from 'node:assert/strict';

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const S = await import('../src/core/persistence/assessment-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Store = await import('../src/portfolio/projects-store.js');
const FullBackup = await import('../src/portfolio/portfolio-repository-full-backup.js');
const BackupFormat = await import('../src/core/recovery/backup-format.js');
const RepositoryFormat = await import('../src/core/recovery/repository-backup-format.js');
const { inspectRecoveryFile } = await import('../src/core/recovery/format-router.js');
const { detectAppFileKind, APP_FILE_KINDS } =
  await import('../src/core/import/import-error-taxonomy.js');
const { canonicalHash, canonicalStringify } = await import('../src/export/integrity.js');

console.log('Recovery backup format versions');

async function resign(payload, changes) {
  const next = { ...structuredClone(payload), ...changes };
  delete next.integrity;
  return { ...next, integrity: { algorithm: 'SHA-256', canonicalHash: await canonicalHash(next) } };
}

// ── Portfolio repository with one assessment ────────────────────────────────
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
const autosave = {
  project: { name: 'Backup version check', owner: 'Owner' },
  assessments: {},
  customThreats: [],
};
const created = await Store.createProjectWithSnapshot(
  { name: 'Backup version check', tags: ['audit'] },
  { riskfant_risk_assessment_autosave: JSON.stringify(autosave) },
);
assert.equal(created.ok, true, JSON.stringify(created));
const projectId = created.project.id;

// ── Full backup: write schema '1', read it back ─────────────────────────────
assert.equal(BackupFormat.FULL_BACKUP_SCHEMA, '1');
const prepared = await FullBackup.preparePortfolioRepositoryFullBackup({
  settle: async () => ({ ok: true }),
});
assert.equal(prepared.ok, true, JSON.stringify(prepared));
assert.equal(prepared.payload.format, 'riskfant-assessment-backup');
assert.equal(prepared.payload.schemaVersion, '1');
assert.equal(prepared.assessmentCount, 1);
assert.equal(prepared.restorableCount, 1);
assert.equal(detectAppFileKind(JSON.parse(prepared.text)), APP_FILE_KINDS.RECOVERY_BACKUP);
{
  const inspected = await inspectRecoveryFile(prepared.text);
  assert.equal(inspected.ok, true, JSON.stringify(inspected));
  assert.equal(inspected.format, 'full-backup');
  assert.deepEqual(inspected.warnings, []);
  assert.equal(inspected.entries.length, 1);
  const [entry] = inspected.entries;
  assert.equal(entry.id, projectId);
  assert.equal(entry.status, 'restorable', entry.reason);
  assert.equal(entry.snapshotRaw, prepared.payload.assessments[0].snapshotRaw);
  assert.deepEqual(entry.tags, ['audit']);
  assert.equal(
    JSON.parse(entry.snapshot.riskfant_risk_assessment_autosave).project.name,
    'Backup version check',
  );
  console.log('  ok the full backup is written with schema 1 and read back exactly');
}
for (const schemaVersion of ['0', '2', 1, '1.0', undefined]) {
  const changed = await resign(prepared.payload, { schemaVersion });
  const inspected = await inspectRecoveryFile(canonicalStringify(changed));
  assert.equal(inspected.ok, false, `schema ${String(schemaVersion)}`);
  assert.equal(inspected.reason, 'backup-schema-unsupported', `schema ${String(schemaVersion)}`);
}
{
  // An entry without the metadata fields of schema '1' is not a valid entry.
  const assessments = prepared.payload.assessments.map((entry) => {
    const copy = { ...entry };
    delete copy.metadataRaw;
    return copy;
  });
  const changed = await resign(prepared.payload, { assessments });
  const inspected = await inspectRecoveryFile(canonicalStringify(changed));
  assert.equal(inspected.reason, 'backup-entry-invalid');
  console.log('  ok every other full-backup schema and entry shape is rejected');
}

// ── Repository rescue archive: databaseVersion 1 ────────────────────────────
const scope = JSON.stringify(['offline', 'riskfant-offline', 'default']);
const content = {
  snapshot: { riskfant_risk_assessment_autosave: JSON.stringify(autosave) },
  metadata: { id: 'p-1', name: 'Repository copy', tags: [] },
};
const digest = await canonicalHash(content);
const records = [
  { store: 'meta', key: [scope, 'format'], value: { version: 1, minReaderVersion: 1 } },
  { store: 'heads', key: [scope, 'p-1'], value: { scope, id: 'p-1', revision: 1, digest } },
  {
    store: 'revisions',
    key: [scope, 'p-1', 1],
    value: { scope, id: 'p-1', revision: 1, content, digest },
  },
];
const archive = await RepositoryFormat.buildOfflineRepositoryBackup(records, {
  scope,
  appVersion: 'test',
});
assert.equal(archive.ok, true, JSON.stringify(archive));
const archivePayload = JSON.parse(archive.text);
assert.equal(archivePayload.format, 'riskfant.offline-repository-recovery.v1');
assert.equal(archivePayload.databaseVersion, 1);
{
  const inspected = await inspectRecoveryFile(archive.text, { repositoryScope: scope });
  assert.equal(inspected.ok, true, JSON.stringify(inspected));
  assert.equal(inspected.format, 'offline-repository');
  assert.equal(inspected.entries.length, 1);
  assert.equal(inspected.entries[0].status, 'restorable', inspected.entries[0].reason);
  assert.deepEqual(inspected.warnings, ['repository-archive-scope']);
  console.log('  ok the repository archive is written with databaseVersion 1 and read back');
}
for (const databaseVersion of [2, 0, '1']) {
  const changed = await resign(archivePayload, { databaseVersion });
  const inspected = await inspectRecoveryFile(canonicalStringify(changed));
  assert.equal(inspected.ok, false, `databaseVersion ${databaseVersion}`);
  assert.equal(inspected.reason, 'repository-backup-schema-unsupported');
}
{
  // Revision content is stored as an object; a string is not a document.
  const stringContent = records.map((row) =>
    row.store === 'revisions'
      ? { ...row, value: { ...row.value, content: canonicalStringify(content) } }
      : row,
  );
  const built = await RepositoryFormat.buildOfflineRepositoryBackup(stringContent, { scope });
  const inspected = await inspectRecoveryFile(built.text);
  assert.equal(inspected.ok, true, JSON.stringify(inspected));
  assert.equal(inspected.entries[0].status, 'original-only');
  assert.equal(inspected.entries[0].reason, 'repository-backup-document-invalid');
  console.log('  ok other database versions and string revision content are rejected');
}

// ── Envelopes without a writer are no recovery formats ──────────────────────
for (const format of [
  'riskfant.assessment-startup-recovery.v1',
  'riskfant.portfolio-startup-recovery.v1',
  'riskfant.local-storage-raw-export.v1',
  'riskfant-portfolio-assessment-recovery',
]) {
  const payload = { format, schemaVersion: '1', snapshotRaw: '{}' };
  assert.equal(detectAppFileKind(payload), APP_FILE_KINDS.UNKNOWN, format);
  const inspected = await inspectRecoveryFile(JSON.stringify(payload));
  assert.equal(inspected.reason, 'recovery-format-unsupported', format);
}
console.log('  ok envelopes without a writer are reported as unsupported formats');

// ── Modules a preview names ─────────────────────────────────────────────────
{
  const { AUTOSAVE_KEY } = await import('../src/contracts.js');
  const { GDPR_STORAGE_KEY } = await import('../src/core/dsgvo-state.js');
  const modules = (gdpr) =>
    BackupFormat.snapshotModuleManifest({ [AUTOSAVE_KEY]: '{}', [GDPR_STORAGE_KEY]: gdpr });
  assert.deepEqual(modules('{"sectionAnswers":{},"answers":{},"comments":{}}'), []);
  assert.deepEqual(modules('{"answers":{"scope-1":"yes"}}'), ['dsgvo']);
  assert.deepEqual(modules('{damaged'), ['dsgvo'], 'a cell that cannot be read is not called empty');
  console.log('  ok an empty assessment holds no module');
}

P.uninstallPortfolioRepository();
console.log('\nRecovery backup format versions passed');
