#!/usr/bin/env node
/**
 * An assessment with an own catalogue can be saved and brought back, whatever the catalogue holds:
 * a selection of the shipped threats, a copied threat or a plain list without identifier and
 * version. A stored catalogue that would only open with changed content is still refused.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { AUTOSAVE_KEY } from '../src/contracts.js';
import { prepareCatalogImport } from '../src/core/catalog-upload.js';
import { currentContractContext } from '../src/core/project-context.js';
import {
  buildRkfProjectFile,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
} from '../src/core/project-file.js';
import { validateRecoverySnapshot } from '../src/core/recovery/validation.js';
import { isAssessmentStorageKey } from '../src/core/storage-key-policy.js';

const shipped = () => JSON.parse(fs.readFileSync('open-core/catalog/riskfant-catalog.json', 'utf8'));
/** The catalogue as the import stores it in the assessment. */
async function stored(file) {
  const prepared = await prepareCatalogImport(file);
  assert.ok(prepared.ok, prepared.detail);
  return JSON.parse(JSON.stringify(prepared.catalog));
}
const check = (threatCatalog) =>
  validateRecoverySnapshot(
    {
      [AUTOSAVE_KEY]: JSON.stringify({ assessments: { 1: { relevant: true } }, threatCatalog }),
    },
    { isAssessmentKey: isAssessmentStorageKey },
  );

test('a selection of the shipped threats is restorable', async () => {
  const file = shipped();
  file.threats = file.threats.slice(0, 10);
  const result = check(await stored(file));
  assert.equal(result.ok, true, result.reason);
});

test('a copied threat is restorable', async () => {
  const file = shipped();
  const source = file.threats.find((threat) => threat.id === 'T-002');
  const copy = JSON.parse(JSON.stringify(source).replaceAll('T-002', 'T-101'));
  if ('number' in copy) copy.number = 101;
  copy.name = { de: 'Eigene Bedrohung', en: 'Own threat' };
  file.threats.push(copy);
  const result = check(await stored(file));
  assert.equal(result.ok, true, result.reason);
});

test('a catalogue that would lose content is refused', async () => {
  const catalog = await stored([{ id: 'T-001', name: 'Own', description: 'Text' }]);
  assert.equal(check(catalog).ok, true);
  catalog.threats[0].description = 'x'.repeat(5000);
  const result = check(catalog);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'recovery-catalog-normalization-required');
});

const list = [{ id: 'T-001', name: 'Eigene Eins', description: 'Text', recommendedMitigations: ['A'] }];
for (const [label, file] of [
  ['plain list', list],
  ['object without identifier', { name: 'Own', version: '1.0', threats: list }],
  ['object without version', { catalogId: 'own.list', name: 'Own', threats: list }],
])
  test(`project file with an own catalogue: ${label}`, async () => {
    const threatCatalog = await stored(file);
    const state = {
      system: { name: 'System' },
      project: { name: 'System' },
      assessments: { 1: { relevant: true, begruendung: 'Reason' } },
      threatCatalog,
    };
    const built = await buildRkfProjectFile(state, { appVersion: 'test', ...currentContractContext() });
    const prepared = await prepareRkfProjectImport(
      serializeRkfProjectFile(built),
      currentContractContext(),
    );
    assert.equal(prepared.ok, true, prepared.errors?.join(' '));
    assert.equal(prepared.restorePayload.assessments[1].begruendung, 'Reason');
    assert.equal(prepared.restorePayload.threatCatalog.threats[0].id, 'T-001');
  });
