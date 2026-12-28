#!/usr/bin/env node
// A profile that is already assigned stays readable when the assessment gets a catalogue that lacks a
// threat the profile links a measure to: the measure is not offered, and nothing is locked. Every file
// the application writes of such an assessment can be read back. A profile file, the editor and a new
// assignment are still checked strictly. The portfolio profile is a template for every assessment, so
// its state does not depend on the catalogue of the assessment that is open.
import assert from 'node:assert/strict';
import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';

// Some modules import style sheets, which only the bundler understands.
installInterfaceLoader();
const body = installInterfaceDom();
globalThis.FileReader = class {
  readAsText(blob) {
    void blob.text().then((text) => {
      this.result = text;
      this.onload();
    });
  }
};
console.warn = () => {};

const { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE: PROFILE_KEY } =
  await import('../src/contracts.js');
const { KEY_CONTROL_LIBRARY_OVERLAY } = await import('../src/portfolio/constants.js');
const { PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID } =
  await import('../src/portfolio/portfolio-repository-documents.js');
const { getDefaultCatalog, resetCatalog, setCatalog } =
  await import('../src/data/threats/index.js');
const { riskModelStamp } = await import('../src/data/risk-model/fingerprint.js');
const { riskModelForProfile } = await import('../src/data/risk-model/runtime-presets.js');
const {
  customizationProfileFingerprintPayload,
  validateCustomizationProfile,
  verifyStoredCustomizationProfileSync,
} = await import('../src/controls/customization-profile.js');
const { customizationValidationIdentityContextForCatalog } =
  await import('../src/controls/customization-validation-identities.js');
const { verifyAssessmentCustomizationSnapshot } =
  await import('../src/controls/assessment-customization-contract.js');
const Library = await import('../src/controls/control-library-store.js');
const { createCustomizationProfileTemplate } =
  await import('../src/data/customization-profile-template.js');
const Project = await import('../src/portfolio/customization-project.js');
const Store = await import('../src/portfolio/projects-store.js');
const { installCustomizationRuntime } = await import('../src/controls/customization-runtime.js');
const { resolveEvidenceCustomizationProjection } =
  await import('../src/export/evidence-bundle-build.js');
const { profileMeasuresWithoutThreat } =
  await import('../src/ui-v2/modules/risiko/catalog-replacement.js');
const { installPortfolioRepositoryDouble } =
  await import('./helpers/portfolio-repository-double.mjs');
const { canonicalHashSync } = await import('../src/export/integrity.js');
const Package = await import('../src/portfolio/assessment-package.js');
const { preparePortfolioRepositoryFullBackup } =
  await import('../src/portfolio/portfolio-repository-full-backup.js');
const { inspectRecoveryFile } = await import('../src/core/recovery/format-router.js');
const { restoreRecoveryFileAsCopy } = await import('../src/portfolio/project-recovery-backup.js');
const { prepareCombinedAssessmentCustomization } =
  await import('../src/core/analysis-state-adapter.js');
const { docOfSnapshot } = await import('../src/ui-v2/lib/release-files.js');
const { buildProjectFileText, combinedState, projectImportDialog } =
  await import('../src/ui-v2/shell/flows.js');

const LAST = 'T-079';
const own = structuredClone(getDefaultCatalog());
own.catalogId = 'customer.catalog';
own.threats = own.threats.filter((threat) => threat.id !== LAST);
assert.ok(own.threats.length > 70);

const draft = createCustomizationProfileTemplate();
draft.controls[0].sourceThreatIds = ['T-002', LAST];
const checked = await validateCustomizationProfile(draft);
assert.equal(checked.ok, true, JSON.stringify(checked.errors));
const { profile } = checked;

const documentOf = (name, extra = {}) => ({
  project: { name },
  system: { name },
  assessments: {},
  ...extra,
});
const assigned = {
  [AUTOSAVE_KEY]: JSON.stringify(
    documentOf('Customer portal', {
      threatCatalog: own,
      customizationProfile: profile,
      riskModel: riskModelStamp(riskModelForProfile(profile)),
    }),
  ),
  [PROFILE_KEY]: JSON.stringify(profile),
};
const row = (id) => ({ id, name: id, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
const { installed } = await installPortfolioRepositoryDouble({
  projects: [row('portal'), row('own'), row('standard')],
  activeProjectId: 'portal',
  documents: {
    portal: assigned,
    own: { [AUTOSAVE_KEY]: JSON.stringify(documentOf('Own', { threatCatalog: own })) },
    standard: { [AUTOSAVE_KEY]: JSON.stringify(documentOf('Standard')) },
    [PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID]: {
      [KEY_CONTROL_LIBRARY_OVERLAY]: JSON.stringify({ customizationProfile: profile }),
    },
  },
});
assert.equal(installed.activeProjectId, 'portal');

let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${String(e.message).split('\n').slice(0, 6).join('\n     ')}`);
  }
};

await check('the stored assignment is readable and names the missing threat as a notice', () => {
  const state = Project.inspectProjectCustomizationSnapshot(assigned);
  assert.equal(state.openable, true, state.reason);
  assert.equal(state.state, 'consistent');
  assert.equal(Project.inspectProjectRiskModelState(assigned).consistent, true);
  const read = verifyStoredCustomizationProfileSync(profile, {
    ...customizationValidationIdentityContextForCatalog(own),
    allowUnknownThreats: true,
  });
  assert.deepEqual(
    [read.ok, read.warnings.map((entry) => [entry.code, entry.path])],
    [true, [['unknown-threat-id', '$.controls[0].sourceThreatIds[1]']]],
  );
});

await check('the application starts with this assessment open', async () => {
  const runtime = await installCustomizationRuntime();
  await runtime.rehydrateCurrentAssessmentSnapshot();
  assert.equal(runtime.status().ok, true);
  assert.equal(runtime.listForThreat('T-002').length, 1, 'the measure of a known threat is offered');
});

await check('its evidence package can be written', async () => {
  const projection = await resolveEvidenceCustomizationProjection(
    JSON.parse(assigned[AUTOSAVE_KEY]),
  );
  assert.ok(projection.plannedControlIds.has(profile.controls[0].id));
});

await check('replacing the catalogue names the measures that are no longer offered', () => {
  assert.deepEqual(profileMeasuresWithoutThreat(profile, own), [
    { title: profile.controls[0].title, threats: [LAST] },
  ]);
  assert.deepEqual(profileMeasuresWithoutThreat(profile, getDefaultCatalog()), []);
  assert.deepEqual(profileMeasuresWithoutThreat(undefined, own), []);
});

const profileOf = (snapshot) => JSON.parse(snapshot[AUTOSAVE_KEY]).customizationProfile;

await check('the assessment package and the encrypted package can be read back', async () => {
  assert.equal((await Store.setActiveProjectId('standard')).ok, true);
  const built = await Package.buildAssessmentPackage('portal');
  assert.equal(built.ok, true, built.reason);
  const { vault, privateKey } = await Package.buildEncryptedAssessmentVault('portal');
  const file = (value) => new File([JSON.stringify(value)], 'file.json');
  for (const parts of [[file(built.payload)], [file(vault), file(privateKey)]]) {
    const read = await Package.parseAssessmentImportLabFiles(...parts);
    assert.equal(read.ok, true, read.reason);
    assert.deepEqual(profileOf(Package.snapshotOfPackage(read.payload).snapshot), profile);
  }
});

await check('the full backup and the package can be restored', async () => {
  const backup = await preparePortfolioRepositoryFullBackup({ settle: async () => ({ ok: true }) });
  assert.equal(backup.ok, true, backup.reason);
  assert.deepEqual(backup.notRestorable, []);
  const restored = await restoreRecoveryFileAsCopy(backup.text, { entryId: 'portal', name: 'Copy' });
  assert.equal(restored.ok, true, restored.reason);
  assert.deepEqual(profileOf(Store.readSnapshotForMutation(restored.projectId).snapshot), profile);
  const { payload } = await Package.buildAssessmentPackage('portal');
  const inspected = await inspectRecoveryFile(JSON.stringify(payload));
  assert.equal(inspected.entries[0].status, 'restorable', inspected.entries[0].reason);
});

/** Import dialog of the project file with this text: its error, '' when it offers the import. */
async function projectFileProblem(text) {
  projectImportDialog({ asNew: true });
  const dialog = body.querySelectorAll('dialog').at(-1);
  const name = 'portal.ai-risk-project.json';
  await dialog
    .querySelector('#pf-in')
    .emit('change', { target: { files: [new File([text], name)], value: '' } });
  for (let i = 0; i < 200 && !dialog.querySelector('.kv') && !dialog.querySelector('.bad'); i += 1)
    await new Promise((resolve) => setTimeout(resolve, 10));
  const problem = dialog.querySelector('.bad')?.textContent || '';
  assert.equal(Boolean(dialog.querySelector('.kv')), !problem);
  return problem;
}

await check('the project file can be read back, and its profile is installed', async () => {
  const document = docOfSnapshot(assigned);
  assert.equal(await projectFileProblem(await buildProjectFileText(document)), '');
  const prepared = await prepareCombinedAssessmentCustomization(combinedState(document));
  assert.deepEqual(prepared.profile, profile);
});

await check('strict: every other fault of a profile in the file of an assessment', async () => {
  // A threat ID that is none, and content that does not match its checksum.
  for (const [change, code] of [
    [(copy) => (copy.controls[0].sourceThreatIds = ['Threat 79']), 'invalid-threat-id'],
    [(copy) => (copy.controls[0].title.de += ' neu'), 'fingerprint-mismatch'],
  ]) {
    const changed = structuredClone(profile);
    change(changed);
    if (code !== 'fingerprint-mismatch')
      changed.provenance.fingerprint = canonicalHashSync(
        customizationProfileFingerprintPayload(changed),
      );
    const document = { ...JSON.parse(assigned[AUTOSAVE_KEY]), customizationProfile: changed };
    const file = verifyAssessmentCustomizationSnapshot({
      [AUTOSAVE_KEY]: JSON.stringify(document),
      [PROFILE_KEY]: JSON.stringify(changed),
    });
    assert.deepEqual([file.ok, file.reason], [false, 'invalid-customization-profile-dependency']);
    assert.deepEqual(file.outer.errors.map((entry) => entry.code), [code]);
    await assert.rejects(prepareCombinedAssessmentCustomization(combinedState(document)));
  }
});

await check('strict: editor and import of a profile, and assignment', async () => {
  const context = customizationValidationIdentityContextForCatalog(own);
  const codes = (result) => [result.ok, ...(result.errors || []).map((entry) => entry.code)];
  assert.deepEqual(codes(await validateCustomizationProfile(draft, context)), [false, 'unknown-threat-id']);
  assert.deepEqual(codes(verifyStoredCustomizationProfileSync(profile, context)), [false, 'unknown-threat-id']);
  const pinned = await Project.pinCustomizationProfileToProject('own', profile);
  assert.deepEqual([pinned.ok, pinned.reason], [false, 'invalid-profile']);
  const seeded = await Project.prepareSnapshotWithActiveCustomization({
    [AUTOSAVE_KEY]: JSON.stringify(documentOf('New', { threatCatalog: own })),
  });
  assert.deepEqual([seeded.ok, seeded.reason], [false, 'invalid-profile']);
});

await check('the portfolio profile has one state, whatever catalogue is open', async () => {
  const seen = [];
  for (const activate of [resetCatalog, () => setCatalog(own)]) {
    activate();
    const status = Library.getCustomizationProfileStatus({ scope: 'portfolio' });
    const exported = await Library.exportCustomizationProfile({ scope: 'portfolio' });
    const fresh = await Project.prepareSnapshotWithActiveCustomization({
      [AUTOSAVE_KEY]: JSON.stringify(documentOf('New')),
    });
    seen.push([status, exported.ok, fresh.ok, fresh.reason]);
  }
  resetCatalog();
  assert.equal(seen[0][0].ok, true, JSON.stringify(seen[0][0]));
  assert.deepEqual(seen[1], seen[0]);
  assert.equal(seen[1][2], true, 'a new assessment can be created');
});

await check('the assignment can be removed', async () => {
  const cleared = await Project.clearCustomizationProfileFromProject('portal');
  assert.deepEqual([cleared.ok, cleared.changed], [true, true], cleared.reason);
  const { snapshot } = Store.readSnapshotForMutation('portal');
  const left = verifyAssessmentCustomizationSnapshot(snapshot);
  assert.deepEqual([left.ok, left.state], [true, 'unassigned']);
});

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
