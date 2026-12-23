#!/usr/bin/env node
/**
 * Format versions of the assessment package, its encrypted vault and the
 * portfolio project export.
 *
 * - The package writer stamps schema '1.0' with minReaderVersion '1.0'; the
 *   vault and its private-key file stamp schema '1.0'. The written files
 *   import again (package, vault plus key, new portfolio assessment).
 * - The package reader rejects every other schema ('0.4', '0.5', '2.0') and
 *   a newer minReaderVersion; the vault reader rejects other vault schemas.
 * - The portfolio export writes schema 1 with minReaderVersion 1 and reads
 *   it back; schemas 2 and 3 are rejected as newer, schema 0 as unknown.
 *
 * Run: node tests/test-assessment-package-version.mjs
 */
import assert from 'node:assert/strict';

// FileReader for the package dialog's file reader (Node has File, not FileReader).
globalThis.FileReader = class {
  readAsText(file) {
    file.text().then(
      (text) => {
        this.result = text;
        this.onload?.();
      },
      (error) => {
        this.error = error;
        this.onerror?.();
      },
    );
  }
};

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const S = await import('../src/core/persistence/assessment-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Store = await import('../src/portfolio/projects-store.js');
const Contract = await import('../src/portfolio/assessment-package-contract.js');
const Pkg = await import('../src/portfolio/assessment-package.js');
const ExportImport = await import('../src/portfolio/export-import.js');
const PortfolioContract = await import('../src/portfolio/portfolio-export-contract.js');
const { canonicalHash, canonicalStringify, sha256Hex, INTEGRITY_HASH_PREFIX } =
  await import('../src/export/integrity.js');

console.log('Assessment package, vault and portfolio export versions');

// ── Contract decisions ──────────────────────────────────────────────────────
{
  const header = (schemaVersion, extra = {}) => ({
    schemaVersion,
    ...Contract.assessmentPackageReaderEnvelope(),
    ...extra,
  });
  assert.equal(Contract.ASSESSMENT_PACKAGE_SCHEMA_VERSION, '1.0');
  assert.equal(Contract.ASSESSMENT_PACKAGE_MIN_READER_VERSION, '1.0');
  assert.equal(Contract.ASSESSMENT_VAULT_SCHEMA_VERSION, '1.0');
  assert.equal(Contract.checkAssessmentPackageReaderRequirements(header('1.0')), null);
  for (const old of ['0.4', '0.5', '0.9', 1, null]) {
    assert.equal(
      Contract.checkAssessmentPackageReaderRequirements(header(old))?.reason,
      'schema-mismatch',
      `schema ${old} is rejected`,
    );
  }
  assert.equal(
    Contract.checkAssessmentPackageReaderRequirements(header('2.0'))?.reason,
    'schema-newer',
  );
  assert.equal(
    Contract.checkAssessmentPackageReaderRequirements(header('1.0', { minReaderVersion: '2.0' }))
      ?.reason,
    'reader-newer',
  );
  const { minReaderVersion: _omitted, ...withoutReader } = header('1.0');
  assert.equal(
    Contract.checkAssessmentPackageReaderRequirements(withoutReader)?.reason,
    'invalid-shape',
  );
  console.log('  ok the package contract reads exactly schema 1.0');
}

// ── Repository-backed portfolio with one assessment ─────────────────────────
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
  project: { name: 'Package version check', owner: 'Owner' },
  assessments: {},
  customThreats: [],
};
const created = await Store.createProjectWithSnapshot(
  { name: 'Package version check' },
  { riskfant_risk_assessment_autosave: JSON.stringify(autosave) },
);
assert.equal(created.ok, true, JSON.stringify(created));
const projectId = created.project.id;

const jsonFile = (value, name = 'file.json') =>
  new File([JSON.stringify(value)], name, { type: 'application/json' });
async function resign(payload, changes) {
  const next = { ...structuredClone(payload), ...changes, integrity: null };
  next.integrity = {
    algorithm: 'SHA-256',
    covers: 'canonical payload without integrity',
    canonicalHash: await canonicalHash({ ...next, integrity: undefined }),
  };
  return next;
}

// ── Package: write 1.0, read it back, reject other versions ────────────────
const built = await Pkg.buildAssessmentPackage(projectId);
assert.equal(built.ok, true, JSON.stringify(built));
assert.equal(built.payload.schemaVersion, '1.0');
assert.equal(built.payload.minReaderVersion, '1.0');
{
  const parsed = await Pkg.parseAssessmentPackageLabFile(jsonFile(built.payload));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.reason || parsed));
  assert.equal(parsed.payload.schemaVersion, '1.0');
  const committed = await Pkg.commitAssessmentPackageImport(parsed.payload, 'Imported package');
  assert.equal(committed.ok, true, JSON.stringify(committed));
  assert.ok(
    Store.listProjects().some((project) => project.id === committed.project.id),
    'the import creates a new portfolio assessment',
  );
  console.log('  ok a 1.0 package round-trips into a new portfolio assessment');
}
for (const [schemaVersion, reason] of [
  ['0.5', 'schema-mismatch'],
  ['0.4', 'schema-mismatch'],
  ['2.0', 'schema-newer'],
]) {
  const relabelled = await resign(built.payload, { schemaVersion });
  const parsed = await Pkg.parseAssessmentPackageLabFile(jsonFile(relabelled));
  assert.equal(parsed.ok, false, `package schema ${schemaVersion} is rejected`);
  assert.equal(parsed.reason, reason, `package schema ${schemaVersion}: ${parsed.reason}`);
}
{
  const relabelled = await resign(built.payload, { minReaderVersion: '2.0' });
  const parsed = await Pkg.parseAssessmentPackageLabFile(jsonFile(relabelled));
  assert.equal(parsed.reason, 'reader-newer');
}
console.log('  ok package schemas 0.4, 0.5 and 2.0 and a newer reader requirement are rejected');

// ── Vault: write 1.0, read it back, reject other vault schemas ─────────────
{
  const vault = await Pkg.buildEncryptedAssessmentVault(projectId);
  assert.equal(vault.ok, true, JSON.stringify(vault.reason || vault));
  assert.equal(vault.vault.schemaVersion, '1.0');
  assert.equal(vault.privateKey.schemaVersion, '1.0');
  assert.equal(vault.packagePayload.schemaVersion, '1.0');
  const parsed = await Pkg.parseAssessmentVaultLabFiles(
    jsonFile(vault.vault, 'a.vault.json'),
    jsonFile(vault.privateKey, 'a.key.json'),
  );
  assert.equal(parsed.ok, true, JSON.stringify(parsed.reason || parsed));
  assert.equal(parsed.payload.schemaVersion, '1.0');
  for (const schemaVersion of ['0.1', '2.0']) {
    const rejected = await Pkg.parseAssessmentVaultLabFiles(
      jsonFile({ ...vault.vault, schemaVersion }, 'a.vault.json'),
      jsonFile(vault.privateKey, 'a.key.json'),
    );
    assert.equal(rejected.ok, false, `vault schema ${schemaVersion} is rejected`);
    assert.equal(rejected.reason, 'not-assessment-vault');
  }
  const oldKey = await Pkg.parseAssessmentVaultLabFiles(
    jsonFile(vault.vault, 'a.vault.json'),
    jsonFile({ ...vault.privateKey, schemaVersion: '0.1' }, 'a.key.json'),
  );
  assert.equal(oldKey.reason, 'invalid-private-key', 'a private-key file of schema 0.1 is rejected');
  console.log('  ok a 1.0 vault decrypts and imports; vault and key schema 0.1 or 2.0 are rejected');
}

// ── Portfolio project export: write 1, read it back, reject 2 and 3 ────────
{
  assert.equal(PortfolioContract.PORTFOLIO_EXPORT_SCHEMA_VERSION, 1);
  assert.equal(PortfolioContract.PORTFOLIO_EXPORT_MIN_READER_VERSION, 1);
  const project = Store.listProjects().find((entry) => entry.id === projectId);
  const snapshot = { riskfant_risk_assessment_autosave: JSON.stringify(autosave) };
  const file = await ExportImport.buildPortfolioExportPayload(project, snapshot, {
    exportedAt: '2026-12-13T10:00:00.000Z',
  });
  assert.equal(file.schemaVersion, 1);
  assert.equal(file.minReaderVersion, 1);
  const read = await ExportImport.validateImportPayload(JSON.parse(JSON.stringify(file)));
  assert.equal(read.ok, true, JSON.stringify(read));
  assert.equal(read.payload.schemaVersion, 1);
  assert.equal(read.payload.project.name, 'Package version check');
  assert.deepEqual(read.payload.snapshot, snapshot);

  // Same checksum input as the writer: the reader fields are not signed.
  const rechecksum = async (changes) => {
    const next = { ...file, ...changes };
    const { app, brand, exportedAt, project: meta, schemaVersion, snapshot: cells } = next;
    next.checksum =
      INTEGRITY_HASH_PREFIX +
      (await sha256Hex(
        canonicalStringify({ app, brand, exportedAt, project: meta, schemaVersion, snapshot: cells }),
      ));
    return next;
  };
  const v3 = await ExportImport.validateImportPayload(
    await rechecksum({ schemaVersion: 3, minReaderVersion: 3 }),
  );
  assert.equal(v3.ok, false);
  assert.equal(v3.reason, 'schema-newer');
  const rechecksumWithoutReader = async (changes) => {
    const next = await rechecksum(changes);
    delete next.minReaderVersion;
    delete next.capabilities;
    return next;
  };
  const v2 = await ExportImport.validateImportPayload(
    await rechecksumWithoutReader({ schemaVersion: 2 }),
  );
  assert.equal(v2.ok, false);
  assert.equal(v2.reason, 'schema-newer');
  const v0 = await ExportImport.validateImportPayload(
    await rechecksumWithoutReader({ schemaVersion: 0 }),
  );
  assert.equal(v0.ok, false);
  assert.equal(v0.reason, 'schema-unknown');
  const newerReader = await ExportImport.validateImportPayload(
    await rechecksum({ minReaderVersion: 2 }),
  );
  assert.equal(newerReader.reason, 'reader-newer');
  const tampered = await ExportImport.validateImportPayload({ ...file, schemaVersion: 3 });
  assert.equal(tampered.reason, 'checksum-fail');
  assert.equal(PortfolioContract.portfolioReaderRequirementsMet(file), true);
  assert.equal(
    PortfolioContract.portfolioReaderRequirementsMet({ ...file, schemaVersion: 3 }),
    false,
  );
  console.log('  ok the portfolio export round-trips at schema 1; schemas 0, 2 and 3 are rejected');
}

console.log('Assessment package, vault and portfolio export versions: all checks passed');
