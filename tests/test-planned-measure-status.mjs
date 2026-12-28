#!/usr/bin/env node
// Every report names one status and one due date for a planned measure: those of the register. Without
// a register entry the status of the planned measure itself stays, e.g. of an adopted AI proposal, and
// without any status none is stated. A recommendation in use is not listed a second time as recommended.
import assert from 'node:assert/strict';
import { registerTranslations, setLanguage, tFor } from '../src/core/i18n.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { setState } from '../src/core/state.js';
import { getDefaultCatalog } from '../src/data/threats/index.js';
import { buildThreatExportMatrix } from '../src/export/threat-risk-matrix.js';
import { buildThreatWorkbook } from '../src/export/excel-export.js';
import { buildAnalysisV2Model } from '../src/export/pdf/report-analysis-v2.js';
import { buildDocxReports } from '../src/export/docx-report-build.js';
import { createXlsxApi } from '../src/export/xlsx-lite.js';
import { unzip } from '../src/export/zip-store.js';
import { usSpelling } from '../src/utils/us-spelling.js';

registerTranslations('de', de);
registerTranslations('en', en);

const threat = getDefaultCatalog().threats.find((t) => t.recommendedMitigations.length >= 6);
const mits = threat.recommendedMitigations;
const label = (i, lang) => tFor(mits[i].labelKey, lang);
const planned = (i, extra) => ({
  source: 'recommended',
  text: label(i, 'de'),
  controlId: mits[i].id,
  ...extra,
});
const measure = (id, title, status, extra = {}) => ({
  id,
  title,
  status,
  origin: { type: 'manual' },
  links: [{ type: 'threat', threatId: threat.number }],
  owner: { name: 'REGISTER-PERSON' },
  comments: [],
  history: [],
  ...extra,
});
const byId = (i) => ({ origin: { type: 'threat', catalogMitigationId: mits[i].id } });
const measureItems = [
  measure('MSR-001', label(0, 'de'), 'rejected', byId(0)),
  // Created in English and without the catalogue reference: found by its title.
  measure('MSR-002', label(1, 'en'), 'in_progress', { dueDate: '2027-02-15' }),
  measure('MSR-003', 'EIGENE Vier-Augen-Prüfung', 'rejected'),
  measure('MSR-004', 'EIGENE Vier-Augen-Prüfung', 'verified'),
  measure('MSR-005', 'EIGENE Vier-Augen-Prüfung', 'planned', { dueDate: '2027-03-01' }),
  measure('MSR-006', label(4, 'de'), 'implemented', byId(4)),
  measure('MSR-007', label(3, 'de'), 'verified', { ...byId(3), links: [] }),
];
setState('threats', {
  [threat.number]: {
    relevant: true,
    plannedItems: [
      planned(0, { status: 'done', owner: 'PLAN-PERSON', dueDate: '2026-01-31' }),
      planned(1),
      { source: 'custom', text: 'EIGENE Vier-Augen-Prüfung' },
      planned(2, { status: 'done' }),
      planned(3),
    ],
  },
});

const WORDS = {
  de: ['Verworfen', 'In Umsetzung', 'Geplant', 'Umgesetzt', ''],
  en: ['Rejected', 'In Progress', 'Planned', 'Implemented', ''],
};
/** The PDF adds the person of the planned measure and the due date of the register. */
const MORE = {
  de: ['Verantwortliche Person: PLAN-PERSON', 'Termin: 15. Februar 2027', 'Termin: 1. März 2027', '', ''],
  en: ['Owner: PLAN-PERSON', 'Due date: 15 February 2027', 'Due date: 1 March 2027', '', ''],
};
const withNotes = (title, ...notes) => {
  const text = notes.filter(Boolean).join(', ');
  return text ? `${title} (${text})` : title;
};
const DUE = { de: ['', '15.02.2027', '01.03.2027', '', ''], en: ['', '15/02/2027', '01/03/2027', '', ''] };

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  const spelled = lang === 'en' ? usSpelling : (text) => text;
  const titles = [0, 1, null, 2, 3].map((i) =>
    i === null ? 'EIGENE Vier-Augen-Prüfung' : spelled(label(i, lang)),
  );
  const { workbook } = buildThreatWorkbook(createXlsxApi(() => {}), {
    now: new Date('2026-12-26T00:00:00Z'),
    measureItems,
  });
  const sheet = workbook.Sheets[{ de: 'Maßnahmenplan', en: 'Mitigation plan' }[lang]];
  const rows = sheet.__rkfRows
    .map((cells) => cells.map((cell) => cell?.v ?? cell))
    .filter((cells) => cells[1] === threat.number)
    .map((cells) => ({ text: cells[4], status: cells[5], owner: cells[6], due: cells[7] }));
  // The measures are stored in German; a catalogue measure follows the language of the report.
  assert.deepEqual(rows.slice(0, 5).map((r) => r.text), titles, `${lang} Excel titles`);
  assert.deepEqual(rows.slice(0, 5).map((r) => r.status), WORDS[lang], `${lang} Excel status`);
  assert.deepEqual(rows.slice(0, 5).map((r) => r.due), DUE[lang], `${lang} Excel due date`);
  assert.deepEqual(rows.slice(0, 5).map((r) => r.owner), ['PLAN-PERSON', '', '', '', '']);
  // Then the recommendations beside the plan: one is in the register, the others are open.
  const recommended = { de: 'Empfohlen', en: 'Recommended' }[lang];
  assert.deepEqual(
    rows.slice(5).map((r) => r.status),
    mits.slice(4).map((_, i) => (i === 0 ? WORDS[lang][3] : recommended)),
    `${lang} Excel recommendations`,
  );

  const { records } = buildThreatExportMatrix({ language: lang, runtimeState: {}, measureItems });
  const details = records.find((r) => r.threatId === threat.number).plannedMitigationDetails;
  WORDS[lang].forEach((word, i) => {
    const text = details.split(' | ')[i];
    assert.ok(spelled(text).startsWith(`${titles[i]} (`), `${lang} CSV title: ${text}`);
    if (word) assert.ok(text.includes(`, ${word}`), `${lang} CSV ${word}: ${details}`);
    else assert.match(text, /\([^,()]+\)$/, `${lang} CSV names the origin only: ${details}`);
  });
  assert.ok(!details.includes('REGISTER-PERSON'), `${lang} CSV names no person of the register`);

  const model = buildAnalysisV2Model(lang, { plannedWithStatus: true, measureItems });
  const { plannedTexts } = model.records.find((r) => r.id === threat.number);
  assert.deepEqual(
    plannedTexts,
    titles.map((title, i) => withNotes(title, WORDS[lang][i], MORE[lang][i])),
    `${lang} PDF`,
  );

  const reports = await buildDocxReports({ modules: ['analysis'], lang, measureItems });
  const [first] = Array.isArray(reports) ? reports : reports.results || reports.files;
  const document = (await unzip(first.bytes || first.data)).find((f) => f.path === 'word/document.xml');
  const word = new TextDecoder().decode(document.data).replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n');
  const lines = titles.map((title, i) => withNotes(title, WORDS[lang][i]));
  assert.ok(word.includes(lines.join('\n')), `${lang} Word`);
}
console.log('Status of planned measures in PDF, Word, Excel and CSV: ok');
