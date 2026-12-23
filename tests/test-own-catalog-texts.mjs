#!/usr/bin/env node
// An own catalogue shows its own texts everywhere: threat list and detail, workbook, CSV and Word, in
// both languages, from the open format and from an edited export. Texts are data, never markup.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerTranslations, setLanguage, tFor } from '../src/core/i18n.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { prepareCatalogImport } from '../src/core/catalog-upload.js';
import { validateCatalog } from '../src/data/threats/catalog-validate.js';
import { getDefaultCatalog, setCatalog } from '../src/data/threats/index.js';
import { projectCustomerCatalog, projectEditableCatalog } from '../src/export/customer-json-projection.js';
import {
  buildThreatExportMatrix,
  threatMatrixToDelimitedText,
} from '../src/export/threat-risk-matrix.js';

registerTranslations('de', de);
registerTranslations('en', en);

let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${e.message}`);
  }
};
const HTML = '<img src=x onerror=alert(1)><b>fett</b>';
const load = async (file) => {
  const prepared = await prepareCatalogImport(JSON.parse(JSON.stringify(file)));
  assert.ok(prepared.ok, prepared.detail);
  // As stored in the document and read back.
  const stored = validateCatalog(JSON.parse(JSON.stringify(prepared.catalog)));
  assert.ok(stored.ok, stored.errors.join());
  return stored.value;
};
const text = (threat, key, lang) => tFor(threat[key], lang);

await check('plain list with single texts', async () => {
  const catalog = await load({
    schemaVersion: 3.1,
    name: 'ACME',
    threats: [
      {
        id: 'T-101',
        number: 101,
        name: 'Eigene saubere Bedrohung',
        description: HTML,
        phase: 'production',
        riskType: 'tech',
        mitigations: undefined,
        recommendedMitigations: ['Eigene Maßnahme', { label: 'Zweite Maßnahme' }],
      },
    ],
  });
  const [threat] = catalog.threats;
  for (const lang of ['de', 'en']) {
    assert.equal(text(threat, 'nameKey', lang), 'Eigene saubere Bedrohung');
    assert.equal(text(threat, 'descKey', lang), HTML);
    assert.deepEqual(
      threat.recommendedMitigations.map((m) => tFor(m.labelKey, lang)),
      ['Eigene Maßnahme', 'Zweite Maßnahme'],
    );
  }
});

const open = JSON.parse(fs.readFileSync('open-core/catalog/riskfant-catalog.json', 'utf8'));
await check('open format unchanged: shipped texts keep their keys', async () => {
  const catalog = await load(open);
  const shipped = getDefaultCatalog().threats;
  assert.equal(catalog.threats.filter((t) => t.status !== 'retired').length, shipped.length);
  for (const threat of shipped) {
    const own = catalog.threats.find((t) => t.id === threat.id);
    assert.equal(text(own, 'nameKey', 'de'), text(threat, 'nameKey', 'de'));
    assert.equal(own.texts, undefined, threat.id);
    assert.equal(own.groupId, threat.groupId);
    assert.deepEqual(own.mappings, threat.mappings);
    for (const m of threat.recommendedMitigations)
      assert.ok(own.recommendedMitigations.some((x) => x.id === m.id && x.labelKey === m.labelKey));
  }
});

const changed = structuredClone(open);
changed.threats[0].name = { de: 'ACME Lieferkette', en: 'ACME supply chain' };
changed.threats[0].impact = { de: 'ACME Auswirkung', en: 'ACME impact' };
changed.threats[0].mitigations[0].label = { de: 'ACME Maßnahme', en: 'ACME measure' };
await check('open format: changed texts of a shipped threat, both languages', async () => {
  const [threat] = (await load(changed)).threats;
  assert.equal(text(threat, 'nameKey', 'de'), 'ACME Lieferkette');
  assert.equal(text(threat, 'nameKey', 'en'), 'ACME supply chain');
  assert.equal(text(threat, 'impactKey', 'en'), 'ACME impact');
  assert.equal(tFor(threat.recommendedMitigations[0].labelKey, 'de'), 'ACME Maßnahme');
  assert.equal(threat.descriptionKey, 'threat.T-001.description');
});

await check('export, edit, import: texts and structure survive', async () => {
  const file = projectEditableCatalog(getDefaultCatalog());
  assert.ok(JSON.stringify(file, null, 2).length < 2 * 1024 * 1024, 'fits the import limit');
  assert.equal(file.threats[0].name.en, en['threat.T-001.name']);
  assert.equal(file.threats[0].recommendedMitigations[0].label.de, de['threat.T-001.mit.1']);
  const same = await load(file);
  assert.equal(same.threats.filter((t) => t.texts).length, 0, 'an unedited export adds no own text');
  file.threats[0].name = 'ACME title';
  file.threats[1].description.en = 'ACME description';
  const edited = await load(file);
  assert.equal(text(edited.threats[0], 'nameKey', 'de'), 'ACME title');
  assert.equal(text(edited.threats[1], 'descriptionKey', 'en'), 'ACME description');
  assert.equal(text(edited.threats[1], 'descriptionKey', 'de'), de['threat.T-002.description']);
  assert.deepEqual(edited.threats[0].mappings, getDefaultCatalog().threats[0].mappings);
  // Second round trip and the shareable full export.
  for (const project of [projectEditableCatalog, projectCustomerCatalog]) {
    const again = await load(project(edited));
    assert.equal(text(again.threats[0], 'nameKey', 'en'), 'ACME title');
    assert.equal(text(again.threats[1], 'descriptionKey', 'en'), 'ACME description');
  }
});

await check('own texts in the CSV of both languages', async () => {
  const catalog = await load(changed);
  setCatalog(catalog);
  for (const [lang, name] of [
    ['de', 'ACME Lieferkette'],
    ['en', 'ACME supply chain'],
  ]) {
    setLanguage(lang);
    const matrix = buildThreatExportMatrix({
      catalog,
      state: { 1: { relevant: true } },
      runtimeState: {},
      language: lang,
    });
    assert.ok(threatMatrixToDelimitedText(matrix).includes(name), lang);
  }
});
process.exitCode = failures ? 1 : 0;
