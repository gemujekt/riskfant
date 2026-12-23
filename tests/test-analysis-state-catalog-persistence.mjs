#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

console.log('Analysis-state catalog persistence');

const catalogUploadSource = readFileSync(resolve('src/core/catalog-upload.js'), 'utf8');
const adapterSource = readFileSync(resolve('src/core/analysis-state-adapter.js'), 'utf8');
assert.match(
  catalogUploadSource,
  /export function toCatalogArray\(catalog\)/,
  'catalog-upload should expose the catalog array converter',
);
assert.match(
  catalogUploadSource,
  /id:\s*number,[\s\S]*stableId:\s*threat\.id/,
  'catalog array conversion should preserve numbers and stable ids',
);
assert.match(
  catalogUploadSource,
  /export function activateCatalogBasis\(catalog,\s*opts = \{\}\)/,
  'catalog-upload should expose a restore/sync path for saved catalog bases',
);
assert.match(
  catalogUploadSource,
  /export function shouldRestoreBundledDefaultCatalog\(catalog, trustedAutoSeedProof = null\)/,
  'catalog restore should expose an explicit trusted-auto-seed decision boundary',
);
assert.match(
  catalogUploadSource,
  /trustedAutoSeedProof\?\.kind !== 'demo-auto-seed'[\s\S]*markerAndIdentityVerified !== true/,
  'default-like catalogues must require marker-and-identity proof outside the persisted payload',
);
assert.match(
  catalogUploadSource,
  /referenceEvidenceProvenance === EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE/,
  'external catalogues must never inherit the bundled reference-evidence identity',
);
assert.match(
  catalogUploadSource,
  /captureWorkingAssessmentAutosave\(\)/,
  'catalog-upload should read the autosave base through the working document (S2)',
);
assert.match(
  catalogUploadSource,
  /void commitAutosaveUpdate\(update, \{ source: reason \}\)/,
  'catalog-upload should write autosave as one conditional document commit',
);
assert.match(
  catalogUploadSource,
  /export function requestCatalogAutosaveFlush/,
  'catalog-upload should synchronize catalog changes through an explicit flush hook',
);
assert.match(
  catalogUploadSource,
  /shouldWriteCatalogAutosaveDirectly\(\)[\s\S]*hash\.startsWith\('#\/portfolio'\)/,
  'catalog autosave writes should bypass portfolio overview mode without Storage monkey-patching',
);
assert.doesNotMatch(
  catalogUploadSource,
  /Object\.getPrototypeOf\(localStorage\)|__rkfCatalogGuard|storageProto\.setItem|shouldInjectCatalogIntoAutosave|installAutosaveCatalogGuard/,
  'catalog-upload must not monkey-patch Storage.prototype',
);
assert.match(
  adapterSource,
  /const catalog = storedView \? getDefaultCatalog\(\) : getCatalog\(\)[\s\S]*baseCatalog:\s*toCatalogArray\(catalog\)/,
  'autosave should keep baseCatalog in the array shape',
);
assert.match(
  adapterSource,
  /activateCatalogBasis\([\s\S]*resetAssessmentState:\s*false/,
  'analysis restore should synchronize the restored catalog basis without clearing assessments',
);
assert.match(
  adapterSource,
  /resolvePersistedCatalogBasis\(sourceCatalog\)[\s\S]*?activateCatalogBasis\(restoredBasis/,
  'analysis restore should route every persisted catalogue through the provenance boundary',
);
assert.match(
  adapterSource,
  // The IndexedDB working window commits the repaired blob as one document
  // commit; while the stored state is protected it stays unsaved instead.
  /const repairedBlob = stampAssessmentStateReaderEnvelope\(\s*repairAutosaveCatalogBasis\(blob,\s*restoredCatalog\),?\s*\);[\s\S]*?if \(persist && !autosaveReplacementRefused\([^)]*\)\) \{\s*void submitWorkingCells\(buildWorkingCommitCells\(repairedBlob\)[\s\S]*?\} else if \(persist\) \{\s*autoSaveToLocal\('restore-protected'\);/,
  'normal analysis restore should persist the repaired catalog basis behind the explicit persistence boundary',
);
assert.match(
  adapterSource,
  /const repairedBlob = restoreAnalysisState\(data, \{ persist: false \}\);\s*if \(autosaveReplacementRefused\('combined-import'\)\) \{[\s\S]*?const committed = await commitWorkingDocument\(buildWorkingCommitCells\(repairedBlob\)\);\s*if \(committed\?\.ok !== true\)/,
  'transactional combined import should prepare the repaired catalog basis before committing it explicitly',
);
assert.match(
  adapterSource,
  /restoreThreatCatalogFromBlob\(blob, threatProfileState, \{ persist \}\)/,
  'the transactional persistence boundary should propagate into catalogue activation',
);
assert.match(
  adapterSource,
  /if \(!raw\) \{[\s\S]*?activateCatalogBasis\(defaultCatalog,[\s\S]*?persist: false/,
  'an assessment without a custom catalogue should actively replace any prior catalogue with the shipped default without an early write',
);
assert.match(
  adapterSource,
  /systemTypes:\s*projectSystemTypes/,
  'autosave should persist the normalized system-type array alongside the flat type string',
);
assert.match(
  adapterSource,
  /const systemTypes = restoredSystemTypes\(system,\s*savedProject,\s*threatProfileState\)/,
  'analysis restore should recover system types from the project snapshot or the threat-profile snapshot when the flat type field is empty',
);
assert.match(
  adapterSource,
  /function readThreatProfileLabAutosaveState\(\)/,
  'autosave should read the live threat-profile selection state explicitly',
);
assert.match(
  adapterSource,
  /\.\.\.\(threatProfileState \? \{ threatProfileState \} : \{\}\)/,
  'direct version exports should include threatProfileState in the exported blob',
);
assert.match(
  adapterSource,
  /restoreThreatProfileLabRuntime\(threatProfileState\)/,
  'analysis import should restore the live threat-profile runtime before repairing autosave',
);

console.log('  ok analysis autosave keeps the structured and the array catalog bases synchronized');
