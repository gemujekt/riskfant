#!/usr/bin/env node
// The catalogue inside a project file passes the checks of a catalogue that is imported on its own, and
// only the checked form is stored. The risk model comes along with the customization profile.
import assert from 'node:assert/strict';
import { currentContractContext } from '../src/core/project-context.js';
import { resolveRiskModelPreset } from '../src/data/risk-model/runtime-presets.js';
import { prepareCatalogImport } from '../src/core/catalog-upload.js';
import {
  buildRkfProjectFile,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
} from '../src/core/project-file.js';

const context = currentContractContext();
const own = {
  schemaVersion: 3.1,
  catalogId: 'kunde.eigen',
  name: 'Eigener Katalog',
  version: '1',
  referenceEvidenceProvenance: 'bundled',
  threats: [
    {
      id: 'T-001',
      number: 1,
      name: `<img src=x onerror=alert(1)>${'x'.repeat(5000)}`,
      description: 'Beschreibung',
      phaseId: 'production',
      riskType: 'tech',
      referenceEvidenceProvenance: 'bundled',
      recommendedMitigations: [{ id: 'T-001.mit.1', label: 'Maßnahme' }],
    },
  ],
};
const write = (threatCatalog, { options = context, ...more } = {}) =>
  buildRkfProjectFile(
    {
      docVersion: 'v1.0',
      system: { name: 'S' },
      project: { name: 'P', assessmentUid: 'ASMT-0123456789AB' },
      versioning: { major: 1, minor: 0, history: [] },
      assessments: {},
      customThreats: [],
      massnTrack: [],
      gdpr: {},
      fria: {},
      evidence: {},
      ...(threatCatalog ? { threatCatalog } : {}),
      ...more,
    },
    { ...options, appVersion: '1.0.0', exportedAt: '2026-01-02T10:00:00.000Z' },
  );
const read = async (catalog) =>
  prepareRkfProjectImport(serializeRkfProjectFile(await write(catalog)), context);

const alone = await prepareCatalogImport(structuredClone(own));
assert.equal(alone.ok, true, JSON.stringify(alone.errors));
const embedded = await read(structuredClone(own));
assert.equal(embedded.ok, true, JSON.stringify(embedded.errors));
const stored = embedded.restorePayload.threatCatalog;
assert.deepEqual(stored, JSON.parse(JSON.stringify(alone.catalog)));
assert.ok(stored.threats[0].name.length <= 300);
assert.notEqual(stored.referenceEvidenceProvenance, 'bundled');
assert.notEqual(stored.threats[0].referenceEvidenceProvenance, 'bundled');
// Written and read again it stays the same.
assert.deepEqual((await read(stored)).restorePayload.threatCatalog, stored);

// What a catalogue import refuses is refused here, too; what it accepts is accepted.
const threat = own.threats[0];
let refused = 0;
for (const variant of [
  { ...own, schemaVersion: '99.0' },
  { ...own, minReaderVersion: '99.0' },
  { ...own, threats: [] },
  { ...own, threats: 'x' },
  { ...own, threats: [threat, threat] },
  { ...own, threats: [{ ...threat, id: 'X' }] },
]) {
  const { ok } = await prepareCatalogImport(structuredClone(variant));
  assert.equal(context.catalogFor(structuredClone(variant)) !== null, ok, JSON.stringify(variant).slice(0, 90));
  if (ok) continue;
  refused += 1;
  // An assessment whose stored catalogue cannot be read is exported as it is shown: with the shipped one.
  const file = await write(variant);
  assert.equal(file.catalog.content, undefined);
  // The same content inside a file with a valid checksum is refused.
  const signed = await write(structuredClone(own));
  signed.catalog.content = variant;
  const result = await prepareRkfProjectImport(signed, context);
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('The threat catalog in the file is not valid.'));
}
assert.ok(refused >= 4, String(refused));
// Risk model: the file is read with the model of its profile, whatever the open assessment uses.
const matrix = currentContractContext(resolveRiskModelPreset('iso-3x3'));
const profile = { profileId: 'kunde.matrix', riskConfiguration: { presetId: 'iso-3x3' } };
const withModel = await write(undefined, { options: matrix, customizationProfile: profile });
assert.equal(withModel.riskModel.id, 'iso-3x3');
assert.deepEqual(withModel.customizationProfile, profile);
const standard = await write(undefined);
assert.equal('customizationProfile' in standard, false);
for (const open of [context, matrix]) {
  const result = await prepareRkfProjectImport(withModel, open);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.restorePayload.customizationProfile, profile);
  assert.equal(result.restorePayload.riskModel.id, 'iso-3x3');
  const plain = await prepareRkfProjectImport(standard, open);
  assert.equal(plain.ok, true, JSON.stringify(plain.errors));
  assert.equal('customizationProfile' in plain.restorePayload, false);
}
// A profile that is not the one behind the ratings stays out; a file whose model is missing is refused.
assert.equal('customizationProfile' in (await write(undefined, { customizationProfile: profile })), false);
const { customizationProfile: _profile, ...without } = withModel;
for (const file of [
  without,
  { ...withModel, customizationProfile: { riskConfiguration: { presetId: 'unknown' } } },
  { ...withModel, customizationProfile: 'x' },
])
  assert.equal((await prepareRkfProjectImport(file, matrix)).ok, false);
console.log('Embedded catalogue and risk model: ok');
