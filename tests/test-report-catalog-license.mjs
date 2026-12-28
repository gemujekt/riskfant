#!/usr/bin/env node
// The license sentence of the reports covers the riskfant catalogue texts only: the full sentence with
// the shipped catalogue, a limited one with an own catalogue that takes over riskfant texts, none with
// a catalogue of own texts. The three PDF reports share one legal notice; Word has its own.
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { registerTranslations, setLanguage, tFor } from '../src/core/i18n.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { prepareCatalogImport } from '../src/core/catalog-upload.js';
import { setState } from '../src/core/state.js';
import { getDefaultCatalog, resetCatalog, setCatalog } from '../src/data/threats/index.js';
import { projectEditableCatalog } from '../src/export/customer-json-projection.js';
import { buildDocxReports } from '../src/export/docx-report-build.js';
import { setPdfLangCtx } from '../src/export/pdf/report-shared.js';
import { drawLegalBody } from '../src/export/pdf/v3/shared.js';
import { unzip } from '../src/export/zip-store.js';
import { usSpelling } from '../src/utils/us-spelling.js';

registerTranslations('de', de);
registerTranslations('en', en);
// A check that was not used has no report.
setState('threats', { 1: { relevant: true } });

const OWN = [
  {
    id: 'T-001',
    name: 'EIGEN Stromausfall Werk',
    description: 'EIGEN Text eins',
    recommendedMitigations: ['EIGEN Notstrom'],
  },
  {
    id: 'T-101',
    name: 'EIGEN Modell vertauscht',
    description: 'EIGEN Text zwei',
    recommendedMitigations: ['EIGEN Prüfsumme'],
  },
];
const edited = projectEditableCatalog(getDefaultCatalog());
edited.threats[0].name = { de: 'EIGEN Lieferkette', en: 'OWN supply chain' };

const imported = async (file) => {
  const prepared = await prepareCatalogImport(structuredClone(file));
  assert.ok(prepared.ok, prepared.detail);
  setCatalog(prepared.catalog);
};
const CASES = [
  ['shipped catalogue', async () => resetCatalog(), 'pdf.shared.legalSection5Text'],
  ['own catalogue with riskfant texts', () => imported(edited), 'pdf.shared.legalSection5TextPartial'],
  ['own catalogue', () => imported(OWN), ''],
];
const plain = (text) => text.replace(/\s+/g, ' ').trim();
// Reports write English texts in US spelling.
const start = (key, lang) => {
  const text = plain(tFor(key, lang));
  return (lang === 'en' ? usSpelling(text) : text).slice(0, 60);
};

for (const [name, install, key] of CASES) {
  await install();
  for (const lang of ['de', 'en']) {
    setLanguage(lang);
    setPdfLangCtx(lang);
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const lines = [];
    const text = doc.text;
    doc.text = function record(value, ...args) {
      lines.push(...[].concat(value));
      return text.call(this, value, ...args);
    };
    drawLegalBody(doc, 20);
    setPdfLangCtx(null);
    const pdf = plain(lines.join(' '));

    const reports = await buildDocxReports({ modules: ['analysis'], lang, measureItems: [] });
    const [first] = Array.isArray(reports) ? reports : reports.results || reports.files;
    const part = (await unzip(first.bytes || first.data)).find((f) => f.path === 'word/document.xml');
    const word = plain(new TextDecoder().decode(part.data).replace(/<[^>]+>/g, ' '));

    for (const [report, content] of [
      ['PDF', pdf],
      ['Word', word],
    ]) {
      const at = `${name}, ${lang} ${report}`;
      assert.equal(content.includes('creativecommons.org'), Boolean(key), at);
      if (key) assert.ok(content.includes(start(key, lang)), at);
      else assert.doesNotMatch(content, /CC BY|riskfant-Bedrohungskatalog|riskfant threat catalog/, at);
    }
    assert.equal(pdf.includes(start('pdf.shared.legalSection5Title', lang)), Boolean(key), name);
  }
}
console.log('License sentence by origin of the catalogue: ok');
