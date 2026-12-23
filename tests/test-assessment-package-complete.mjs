#!/usr/bin/env node
/**
 * The assessment package, its encrypted vault and the portfolio export bring the complete measures
 * register back (every field of every measure, in the stored order) and the restore points of the
 * GDPR Check. With `registerNotes: false` exactly comments, history and ticket reference are left
 * out, and the package says so.
 */
import assert from 'node:assert/strict';

globalThis.FileReader = class {
  readAsText(file) {
    file.text().then((text) => {
      this.result = text;
      this.onload?.();
    });
  }
};

const { createPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const C = await import('../src/portfolio/constants.js');
const D = await import('../src/portfolio/portfolio-repository-documents.js');
const P = await import('../src/portfolio/portfolio-repository-store.js');
const W = await import('../src/core/persistence/portfolio-working-store.js');
const Store = await import('../src/portfolio/projects-store.js');
const Pkg = await import('../src/portfolio/assessment-package.js');
const { completeRegisterItems } = await import('../src/export/measure-export-snapshot.js');
const { normalizeMeasure } = await import('../src/measures/measure-model.js');
const TH = await import('../src/data/threats/state-shape.js');

const AUTOSAVE = 'riskfant_risk_assessment_autosave';
const repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [C.KEY_PROJECTS]: '[]' });
const installed = await P.installPortfolioRepository({
  repository,
  working: W.openPortfolioWorkingStore({ repository }),
  scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
  assertOwnership: () => ({ ok: true }),
  authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
});
assert.equal(installed.ok, true, JSON.stringify(installed));

const measure = (id, extra) =>
  normalizeMeasure({
    id,
    title: `Measure ${id}`,
    description: 'Description',
    origin: { type: 'threat', catalogMitigationId: 'T-010.mit.1' },
    links: [
      { type: 'threat', threatId: 10 },
      { type: 'gdprCheckpoint', flagId: 'flag-1' },
    ],
    owner: { name: 'Owner', role: 'riskOwner', email: 'owner@example.org', userId: 'u1' },
    dueDate: '2027-01-31',
    priority: 'high',
    status: 'verified',
    verification: {
      method: 'Test',
      verifiedBy: 'Reviewer',
      verifiedAt: '2026-12-10',
      result: 'effective',
    },
    riskAcceptance: { acceptedBy: 'Board', acceptedAt: '2026-12-11', reason: 'Reason' },
    external: { system: 'servicenow', recordType: 'incident', id: 'x', number: 'TICKET-1' },
    comments: [{ id: 'c1', author: 'A', body: 'Comment text', createdAt: '2026-12-01T00:00:00Z' }],
    history: [
      { at: '2026-12-10T00:00:00Z', type: 'transition', from: 'open', to: 'verified', note: 'N' },
    ],
    createdAt: '2026-12-01T00:00:00Z',
    createdBy: 'A',
    updatedAt: '2026-12-10T00:00:00Z',
    ...extra,
  });
let entry = TH.withS(TH.withRelevant(TH.blankEntry(), true), 2);
entry = TH.withInherentField(TH.withInherentField(entry, 'lto', 3), 'vf', 2);
entry = TH.withPlannedItems(entry, [
  { source: 'recommended', text: 'Planned', status: 'open', controlId: 'T-010.mit.1' },
]);
const autosave = {
  project: { name: 'Complete' },
  system: { name: 'Complete' },
  assessments: { 10: entry, 11: TH.withRelevant(entry, false) },
  customThreats: [],
  measures: {
    schemaVersion: 1,
    idCounter: 3,
    // Stored order: not the order a report sorts by.
    items: [measure('MSR-003'), measure('MSR-001', { status: 'rejected' }), measure('MSR-002')],
  },
  aiProposals: { v: 1, items: {} },
  gdpr: {
    sectionAnswers: { scope: { 'scope-1': 'yes' } },
    answers: { 'scope-1': 'yes' },
    comments: {},
    // Stored by an earlier version: the open DPIA review does not allow "low".
    riskLevel: 'low',
    restorePoints: [
      {
        at: '2026-12-01T00:00:00.000Z',
        reason: 'reset',
        gdpr: {
          sectionAnswers: { scope: { 'scope-1': 'no' } },
          comments: { 'scope-1': 'Earlier comment' },
          currentSection: 0,
        },
      },
    ],
  },
};
const created = await Store.createProjectWithSnapshot(
  { name: 'Complete' },
  { [AUTOSAVE]: JSON.stringify(autosave) },
);
assert.equal(created.ok, true, JSON.stringify(created));

const file = (value) => new File([JSON.stringify(value)], 'a.json', { type: 'application/json' });
async function importedDocument(parsed, name) {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.reason || parsed));
  const committed = await Pkg.commitAssessmentPackageImport(parsed.payload, name);
  assert.equal(committed.ok, true, JSON.stringify(committed));
  return JSON.parse(Store.loadSnapshotFor(committed.project.id)[AUTOSAVE]);
}
function assertComplete(doc) {
  assert.deepEqual(doc.measures, autosave.measures);
  assert.deepEqual(doc.assessments[10], TH.normalizeEntry(autosave.assessments[10]));
  assert.deepEqual(
    doc.assessments[11],
    TH.normalizeEntry(autosave.assessments[11]),
    'the rating of a threat decided as not relevant stays',
  );
  assert.deepEqual(doc.aiProposals, autosave.aiProposals);
  assert.deepEqual(doc.gdpr.restorePoints, autosave.gdpr.restorePoints);
}

const built = await Pkg.buildAssessmentPackage(created.project.id);
assert.equal(built.ok, true, JSON.stringify(built));
assert.equal(built.payload.scope.registerNotes, 'included');
{
  const { scoring, raw } = built.payload.modules.gdpr;
  assert.equal(scoring.riskLevel, 'not-evaluated');
  assert.equal(scoring.processingRiskLevel, 'not-evaluated');
  assert.ok(!('complianceRiskLevel' in scoring), 'completion is no risk level');
  assert.equal(raw.autosaveGdpr.riskLevel, 'not-evaluated');
  const snapshot = JSON.parse(built.payload.compat.snapshot[AUTOSAVE]);
  assert.equal(snapshot.gdpr.riskLevel, 'not-evaluated');
  assert.deepEqual(snapshot.gdpr.answers, autosave.gdpr.answers);
  console.log('  ok no outdated GDPR risk level');
}
{
  const doc = await importedDocument(
    await Pkg.parseAssessmentPackageLabFile(file(built.payload)),
    'Package copy',
  );
  assertComplete(doc);
  assert.equal(doc.project.name, 'Package copy', 'the document carries the name of the copy');
  console.log('  ok open package');
}
{
  const vault = await Pkg.buildEncryptedAssessmentVault(created.project.id);
  assertComplete(
    await importedDocument(
      await Pkg.parseAssessmentVaultLabFiles(file(vault.vault), file(vault.privateKey)),
      'Vault copy',
    ),
  );
  console.log('  ok encrypted package');
}
{
  const slim = await Pkg.buildAssessmentPackage(created.project.id, { registerNotes: false });
  assert.equal(slim.payload.scope.registerNotes, 'omitted');
  assert.deepEqual(slim.payload.scope.omittedRegisterFields, ['comments', 'history', 'external']);
  assert.doesNotMatch(JSON.stringify(slim.payload), /Comment text|TICKET-1/);
  const doc = await importedDocument(
    await Pkg.parseAssessmentPackageLabFile(file(slim.payload)),
    'Slim copy',
  );
  const { comments: _c, history: _h, external: _e, ...rest } = autosave.measures.items[0];
  assert.deepEqual(doc.measures.items[0], rest, 'every other field stays');
  console.log('  ok package without comments, history and ticket reference');
}
{
  const snapshot = { complete: true, items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  assert.deepEqual(
    completeRegisterItems(snapshot, [{ id: 'c' }, { id: 'a' }]).map((item) => item.id),
    ['c', 'a', 'b'],
  );
}
{
  // Status changes stored under the names of earlier writers stay in the history.
  const m = normalizeMeasure({
    id: 'x',
    history: [
      { at: '2026-12-01', type: 'statusChanged', from: 'open', to: 'rejected', note: 'why' },
      { at: '2026-12-02', type: 'status', to: 'open' },
      { at: '2026-12-03', type: 'foreign' },
    ],
  });
  assert.deepEqual(m.history, [
    { at: '2026-12-01', type: 'transition', from: 'open', to: 'rejected', note: 'why' },
    { at: '2026-12-02', type: 'transition', to: 'open' },
  ]);
}
console.log('Complete assessment package: ok');
