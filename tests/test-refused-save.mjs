#!/usr/bin/env node
// A save that is refused (storage full) and then taken back leaves nothing behind that is written later:
// the interface alone knows and saves the state of its document.
import assert from 'node:assert/strict';
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../src/contracts.js';
import { GDPR_STORAGE_KEY } from '../src/core/dsgvo-state.js';
import { refusedCellsOfOthers } from '../src/core/persistence/assessment-lifecycle.js';
import { createReleaseBackend } from '../src/ui-v2/lib/release-backend.js';
import {
  autoSaveToLocal,
  hasPendingAnalysisAutosave,
  leaveSavingToInterface,
} from '../src/core/analysis-state-adapter.js';

let source = null;
let full = false;
const stored = new Map();
const backend = createReleaseBackend({
  getStore: () => ({ hasPending: false, flush: async () => ({ ok: true }) }),
  schedule: () => {},
  port: {
    captureWorkingAssessmentAutosave: () => ({ missing: true, value: null }),
    readWorkingCell: (key) => stored.get(key) ?? null,
    readWorkingJson: () => null,
    registerWorkingStateSource: (value) => {
      source = value;
    },
    submitWorkingCells: async () => (full ? { ok: false, reason: 'quota' } : { ok: true }),
    lifecycle: () => null,
  },
});
const doc = (name) => ({ project: { name }, system: { name }, assessments: {}, gdpr: {} });
const workspace = (document) => ({ activeId: 'a', items: [{ id: 'a', doc: document }] });
assert.equal((await backend.saveWorkspace(workspace(doc('Bestand')))).ok, true);
assert.deepEqual(source.captureUnsavedCells(), []);
full = true;
assert.equal((await backend.saveWorkspace(workspace(doc('Import')))).ok, false);
assert.ok(source.captureUnsavedCells().some(([key]) => key === AUTOSAVE_KEY));
assert.equal(backend.saveWorkspace(workspace(doc('Bestand'))).unchanged, true);
assert.deepEqual(source.captureUnsavedCells(), []);

// While the open assessment is being deleted, no other one is written in its place.
{
  const written = [];
  const inPortfolio = createReleaseBackend({
    getStore: () => ({ hasPending: false, flush: async () => ({ ok: true }) }),
    schedule: () => {},
    portfolio: { activeId: () => 'a', projects: () => [], syncSoon: () => {} },
    port: {
      captureWorkingAssessmentAutosave: () => ({ ok: true, missing: true }),
      readWorkingCell: () => null,
      readWorkingJson: () => null,
      registerWorkingStateSource: () => {},
      submitWorkingCells: async (cells) => (written.push(cells), { ok: true }),
      lifecycle: () => null,
    },
  });
  const rest = { activeId: 'a', items: [{ id: 'b', doc: doc('Other') }] };
  assert.deepEqual([await inPortfolio.saveWorkspace(rest), written], [{ ok: true, unchanged: true }, []]);
}

// An import wrote its profile, then neither its document nor the way back could be saved: the profile of the
// document on screen is unsaved, otherwise the two copies would differ and the assessment could not be read.
const withProfile = { ...doc('Bestand'), customizationProfile: { provenance: { fingerprint: 'sha256:own' } } };
const PROFILE = KEY_ASSESSMENT_CUSTOMIZATION_PROFILE;
full = false;
stored.set(PROFILE, JSON.stringify(withProfile.customizationProfile));
await backend.saveWorkspace(workspace(withProfile));
assert.deepEqual(source.captureUnsavedCells(), []);
stored.set(PROFILE, JSON.stringify({ provenance: { fingerprint: 'sha256:import' } }));
assert.deepEqual(source.captureUnsavedCells(), [
  [PROFILE, JSON.stringify(withProfile.customizationProfile)],
]);
full = true;
assert.equal((await backend.saveWorkspace(workspace(withProfile))).ok, false);
stored.clear();

// The refused value of a cell the interface owns is dropped, one of another writer is kept.
const refused = new Map([
  [AUTOSAVE_KEY, { value: 'import' }],
  [GDPR_STORAGE_KEY, { value: 'import' }],
  ['other', { value: 'kept' }],
]);
assert.deepEqual(refusedCellsOfOthers(refused, source.ownedKeys()), [['other', 'kept']]);
assert.equal(refusedCellsOfOthers(refused).length, 3);

// The runtime of the reports never saves on its own.
leaveSavingToInterface();
assert.equal(autoSaveToLocal('state:threats'), true);
assert.equal(hasPendingAnalysisAutosave(), false);
console.log('Refused save: ok');
