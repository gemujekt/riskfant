/**
 * tests/helpers/ai-act-outputs.mjs
 *
 * Every output of the EU AI Act Check for the current state as text or object: PDF, Word, Excel, CSV,
 * OSCAL, Annex IV report, deployer dossier and status file. Install the interface loader first.
 */
import { setLanguage } from '../../src/core/i18n.js';
import { buildAiActWorkbook } from '../../src/export/xlsx/eu-ai-act-workbook.js';
import { createXlsxApi, writeWorkbookBytes } from '../../src/export/xlsx-lite.js';
import { buildDocxReports } from '../../src/export/docx-report-build.js';
import { buildAiActMappingModel } from '../../src/export/aiact-mapping-model.js';
import { renderMappingProfileCsv, validateMappingProfile } from '../../src/export/mapping-profile-engine.js';
import { buildAnnexExportDoc } from '../../src/export/annex-export-run.js';
import { buildEuAiActStateExport } from '../../src/export/eu-ai-act-state-export.js';
import { generateAiActReportV3 } from '../../src/export/pdf/v3/aiact.js';
import { unzip } from '../../src/export/zip-store.js';
import { pdfPlainText } from './pdf-plain-bytes.mjs';

const pdfText = (bytes) =>
  [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\()])*)\) Tj/g)]
    .map(([, line]) => line.replace(/\\(.)/g, '$1'))
    .join(' ')
    .replace(/\s+/g, ' ');
const officeText = async (bytes) =>
  (await unzip(bytes))
    .filter((file) => /\.xml$/.test(file.path))
    .map((file) => new TextDecoder().decode(file.data).replace(/<[^>]+>/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ');
const { normalized: CSV_PROFILE } = validateMappingProfile({
  schemaVersion: '1.0',
  profileId: 'x-deadlines',
  label: 'Deadlines',
  module: 'euAiAct',
  targetKind: 'csv',
  csv: {},
  json: {},
  iterate: 'obligations',
  targetSchema: ['title', 'deadline', 'deadlineDate', 'deadlineStatus'].map((name) => ({
    name,
    type: 'string',
  })),
  bindings: Object.fromEntries(
    ['title', 'deadline', 'deadlineDate', 'deadlineStatus'].map((name) => [
      name,
      { from: 'field', source: `item.${name}`, pipeline: [], fallback: '' },
    ]),
  ),
});
/** @param {'de'|'en'} lang */
export async function outputs(lang) {
  setLanguage(lang);
  const { workbook } = buildAiActWorkbook(createXlsxApi(() => {}), { lang });
  const [docx] = await buildDocxReports({ modules: ['aiact'], lang });
  const annex = async (format) => {
    const { doc, stub } = await buildAnnexExportDoc({ format });
    return { doc, stub };
  };
  return {
    pdf: pdfText(
      await generateAiActReportV3(lang, { returnBytes: true, now: new Date(), measureItems: [] }),
    ),
    word: await officeText(docx.bytes),
    excel: await officeText(writeWorkbookBytes(workbook)),
    csv: renderMappingProfileCsv(CSV_PROFILE, buildAiActMappingModel({ lang })).csv,
    oscal: (await annex('oscal')).doc,
    annexIv: await annex('annex-iv'),
    dossier: await annex('operator-dossier'),
    json: buildEuAiActStateExport({ now: new Date() }).aiact,
  };
}
