#!/usr/bin/env node
// A threat decided as not relevant shows the reason for that decision in every export and none of the
// values, reasons and measures of an earlier rating.
import assert from 'node:assert/strict';
import { setLanguage, registerTranslations } from '../src/core/i18n.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { setState } from '../src/core/state.js';
import {
  buildThreatExportMatrix,
  threatMatrixToDelimitedText,
} from '../src/export/threat-risk-matrix.js';
import { buildThreatWorkbook } from '../src/export/excel-export.js';
import { createXlsxApi, writeWorkbookBytes } from '../src/export/xlsx-lite.js';
import { buildDocxReports } from '../src/export/docx-report-build.js';
import { unzip } from '../src/export/zip-store.js';

registerTranslations('de', de);
registerTranslations('en', en);

const OLD = ['OLD-JUSTIFICATION', 'OLD-MEASURE', 'OLD-OWNER'];
const REASON = 'REASON-NOT-RELEVANT';
const state = {
  2: {
    relevant: false,
    s: 2,
    brutto: { lto: 3, vf: 2 },
    netto: { lto: 1, vf: 2 },
    begruendung: OLD[0],
    neinBegruendung: REASON,
    plannedItems: [{ source: 'custom', text: OLD[1], status: 'open', owner: OLD[2] }],
    assessmentState: { v: 1, inherent: { origin: 'user' }, residual: { origin: 'user' } },
  },
};
setState('threats', state);

const xmlText = async (bytes, pattern) =>
  (await unzip(bytes))
    .filter((f) => pattern.test(f.path))
    .map((f) => new TextDecoder().decode(f.data).replace(/<[^>]+>/g, '\n'))
    .join('\n');
const clean = (label, text) => {
  assert.ok(text.includes(REASON), `${label}: reason`);
  for (const old of OLD) assert.ok(!text.includes(old), `${label}: ${old}`);
};

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  const matrix = buildThreatExportMatrix({ state, runtimeState: {}, language: lang });
  const record = matrix.records.find((r) => r.stableThreatId === 'T-002');
  for (const key of [
    'inherentRiskScore',
    'residualRiskScore',
    'inherentRiskLabel',
    'residualRiskLabel',
    'protectionLevelS',
    'riskJustification',
    'plannedMitigations',
    'recommendedMitigations',
  ])
    assert.equal(record[key], '', `${lang} record ${key}`);
  clean(`${lang} CSV`, threatMatrixToDelimitedText(matrix));

  const { workbook, model } = buildThreatWorkbook(createXlsxApi(() => {}), {
    now: new Date('2026-12-01T00:00:00Z'),
    measureItems: [],
  });
  const row = model.rows.find((r) => r.stableId === 'T-002');
  assert.equal(row.residualBand, '', `${lang} Excel level`);
  assert.equal(row.plannedMitigations, '', `${lang} Excel measures`);
  clean(`${lang} Excel`, await xmlText(writeWorkbookBytes(workbook), /sheet\d+\.xml|sharedStrings/));

  const reports = await buildDocxReports({ modules: ['analysis'], lang, measureItems: [] });
  const bytes = (Array.isArray(reports) ? reports : reports.results || reports.files)[0];
  const word = await xmlText(bytes.bytes || bytes.data, /document\.xml/);
  clean(`${lang} Word`, word);
  // Everything but this one threat is undecided: the report does not read as complete.
  const open = matrix.records.length - 1;
  const [total, sentence] = [open + 1, { de: 'Vorläufig: ', en: 'Preliminary: ' }[lang]];
  assert.ok(word.includes(`${sentence}${open} ${lang === 'de' ? 'von' : 'of'} ${total} `), lang);
}
console.log('Not relevant: reason instead of earlier values in CSV, Excel and Word.');
