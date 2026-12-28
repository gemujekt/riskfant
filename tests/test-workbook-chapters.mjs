#!/usr/bin/env node
// Workbooks and CSV files hold what the assessment holds: chapters about decisions, evidence, threat
// chains, release and reviews on sheets of their own, a choice of chapters, and nothing about a part
// that was not used.
import assert from 'node:assert/strict';
import test from 'node:test';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations, setLanguage } from '../src/core/i18n.js';
import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { replaceState } from '../src/core/state.js';
import { availableDoraEvidenceBlocks, buildDoraEvidenceReportModel, reportedDoraTopics } from '../src/data/crosswalk/aiact-dora.js';
import { buildThreatWorkbook } from '../src/export/excel-export.js';
import { buildGdprCsvTables } from '../src/export/gdpr-csv.js';
import { buildMeasureCsvRows, buildModuleMeasureReport } from '../src/export/measure-report-tabular.js';
import { chapterRows, registerReportChapters } from '../src/export/report-chapters.js';
import { REPORT_SECTIONS, WORKBOOK_SECTIONS, isUsed, sectionLabel } from '../src/export/report-sections.js';
import { registerExportIdentityProvider } from '../src/export/utils.js';
import { createXlsxApi, writeWorkbookBytes } from '../src/export/xlsx-lite.js';
import { buildAiActWorkbook } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { buildGdprWorkbook } from '../src/export/xlsx/gdpr-workbook.js';
import { docExportIdentity } from '../src/ui-v2/lib/export-identity.js';
import { workbook as readWorkbook } from './browser/files.mjs';

registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });
const XLSX = createXlsxApi();
const now = new Date('2026-12-27T10:00:00Z');
const say = (lang, german, english) => (lang === 'de' ? german : english);
const each = (name, fn) =>
  test(name, () => {
    for (const lang of ['de', 'en']) {
      setLanguage(lang);
      fn(lang);
    }
  });
/** Texts of a workbook: { sheet: rows }. */
const read = ({ SheetNames, Sheets }) =>
  Object.fromEntries(SheetNames.map((name) => [name, Sheets[name].__rkfRows.map((row) => row.map((x) => String(x?.v ?? x)))]));
const text = (sheets) => Object.entries(sheets).flat(3).join('\n');

const table = (id, title, labels, rows) => ({ id, title, columns: labels.map((label, i) => ({ id: `${id}${i}`, label, width: 100 / labels.length })), rows });
const chapters = (lang) => [
  { id: 'decisions', title: sectionLabel('analysis', 'decisions', lang), lead: ['All decided.'], facts: [], tables: [table('current', '', ['Threat', 'Reason'], [['#10', '=1+1']]), table('past', 'Earlier', ['Threat', 'Reason'], [['#10', 'Line 1\nLine 2']])] },
  { id: 'chains', title: sectionLabel('analysis', 'chains', lang), lead: [], facts: [], tables: [table('points', 'Points', ['Rank', 'Threat', 'Total'], [['1', '#10', '3']]), table('relations', 'Links', ['Threat', 'Strength'], [['#10', 'strong']])] },
  { id: 'release', title: sectionLabel('analysis', 'release', lang), lead: [], facts: [{ label: 'Decision', value: 'Released' }], tables: [] },
];
const rated = { relevant: true, s: 2, brutto: { lto: 3, vf: 2 }, netto: { lto: 1, vf: 2 }, begruendung: 'WHY-RELEVANT', assessmentState: { v: 1, inherent: { origin: 'user' }, residual: { origin: 'user' } } };
const threats = { 1: rated, 2: { relevant: false, neinBegruendung: 'WHY-NOT' } };
const measure = { id: 'MSR-001', title: 'Sandbox', status: 'open', links: [{ type: 'threat', threatId: 1 }] };
const risk = (options = {}) => read(buildThreatWorkbook(XLSX, { now, measureItems: [], ...options }).workbook);

each('chapters of the reports stand on sheets of their own, readable and without a formula', (lang) => {
  registerReportChapters(chapters);
  replaceState('threats', threats);
  const { workbook } = buildThreatWorkbook(XLSX, { now, measureItems: [measure] });
  const [decisions, chains, release] = chapters(lang).map((x) => x.title);
  const links = say(lang, 'Zusammenhänge', 'Links between threats');
  const names = workbook.SheetNames;
  for (const name of [decisions, chains, links, release]) assert.ok(names.includes(name), name);
  for (const name of names) assert.ok(name.length <= 31 && !/[[\]*/\\?:]/.test(name), name);
  assert.equal(new Set(names).size, names.length);

  const sheet = workbook.Sheets[decisions];
  // The header of the first table stays in view and carries the filter.
  assert.equal(sheet['!freeze'].ySplit, 3);
  assert.equal(sheet['!autofilter'].ref, 'A3:B4');
  assert.ok(sheet['!cols'].every(({ wch }) => wch >= 10));
  const bytes = writeWorkbookBytes(workbook);
  assert.doesNotMatch(Buffer.from(bytes).toString('latin1'), /<f>/);
  const sheets = readWorkbook(Buffer.from(bytes));
  assert.deepEqual(sheets[decisions].filter((r) => r[0] === '#10').map((r) => r[1]), ['=1+1', 'Line 1\nLine 2']);
  assert.deepEqual(sheets[chains].at(-1), ['1', '#10', '3']);
  assert.deepEqual(workbook.Sheets[chains].__rkfRows.at(-1).map((x) => typeof x.v), ['number', 'string', 'number']);
  assert.deepEqual(sheets[links], [['Links'], ['Threat', 'Strength'], ['#10', 'strong']]);
  assert.deepEqual(sheets[release].at(-1), ['Decision', 'Released']);
  registerReportChapters(null);
});

each('a choice writes the chosen chapters only and names them, without one everything is there', (lang) => {
  registerReportChapters(chapters);
  replaceState('threats', threats);
  const options = { measureItems: [measure] };
  const all = risk(options);
  const included = say(lang, 'Enthaltene Kapitel', 'Chapters included');
  assert.ok(!text(all).includes(included));
  for (const word of ['WHY-RELEVANT', 'WHY-NOT', 'Sandbox', 'T-003']) assert.ok(text(all).includes(word), word);
  assert.deepEqual(risk({ ...options, sections: WORKBOOK_SECTIONS.analysis }), all);

  const some = risk({ ...options, sections: ['register', 'release'] });
  const [overview, ...others] = Object.keys(some);
  assert.deepEqual(others, [say(lang, 'Risikobewertung', 'Risk assessment'), chapters(lang)[2].title]);
  assert.equal(some[overview].find((r) => r[0] === included)[1], ['register', 'release'].map((id) => sectionLabel('analysis', id, lang)).join(', '));
  // The threats of the chapters that were left out are not in the table either.
  for (const word of ['WHY-NOT', 'T-002', 'T-003', 'Sandbox']) assert.ok(!text(some).includes(word), word);
  assert.ok(text(some).includes('WHY-RELEVANT'));

  const rest = text(risk({ ...options, sections: ['notRelevant'] }));
  assert.ok(rest.includes('WHY-NOT') && !rest.includes('WHY-RELEVANT') && !rest.includes('T-003'));
  registerReportChapters(null);
});

each('workbook of the risk check: parts that were not used are not mentioned', (lang) => {
  replaceState('threats', {});
  const empty = risk();
  assert.deepEqual(Object.keys(empty), say(lang, ['Systemübersicht', 'Risikobewertung'], ['System overview', 'Risk assessment']));
  // Overview and column headings; the catalog texts below may use any word.
  const [overview, assessment] = Object.values(empty);
  assert.doesNotMatch([...overview, assessment[3]].flat().join('\n'), /ISO 27001|Restrisiko|Residual|Geplante|Planned|benutzerdefiniert|Eigene|custom|keine|not specified|Freigabe|Release/i);
  assert.equal(isUsed(['summary', 'scope', 'open', 'approval']), false);

  replaceState('threats', threats);
  const sheets = risk();
  const used = [...Object.keys(sheets), ...Object.values(sheets).flatMap((rows) => rows.slice(0, 40).flat())].join('\n');
  assert.match(used, say(lang, /Restrisiko niedrig/, /Residual low/));
  assert.doesNotMatch(used, /Keine geplant|None planned|Maßnahmenumfang|Measure scope|Eigene Bedrohung|Custom threat/);
});

each('workbook of the EU AI Act Check: tables with rows only, chosen chapters only', (lang) => {
  const empty = read(buildAiActWorkbook(XLSX, { now, aiact: {}, measureItems: [] }).workbook);
  const legal = say(lang, 'Rechtsstand', 'Legal status');
  const overview = say(lang, 'Übersicht', 'Overview');
  assert.deepEqual(Object.keys(empty), [overview, legal]);
  assert.doesNotMatch(text(empty[overview]), /Verbotene|Prohibited|Pflichtgruppen|Obligation groups|keine Angabe|not specified/);
  const aiact = { answers: { A0: 'yes', E1: 'deployer' }, answerPath: [{ questionId: 'A0', answer: 'yes' }] };
  const started = read(buildAiActWorkbook(XLSX, { now, aiact, measureItems: [] }).workbook);
  assert.ok(started[say(lang, 'Angaben', 'Answers')].length > 1);
  assert.doesNotMatch(text(started), /Keine abgelösten|No superseded|Noch kein|No decision path yet/);
  const chosen = read(buildAiActWorkbook(XLSX, { now, aiact, measureItems: [], sections: ['path'] }).workbook);
  assert.ok(!Object.keys(chosen).includes(legal) && Object.keys(chosen).length > 1);
});

const gdpr = (answers) => ({ answers, sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers), comments: { 'scope-1': 'COMMENT' } });
const extras = { obligations: { blocks: [{ title: 'Duty', article: 'Art. 6', state: 'applies', reqs: [{ text: 'Requirement', state: 'fulfilled', evidence: 'EVIDENCE', anchor: 'Art. 6' }] }] } };
each('workbook and CSV of the GDPR Check: obligations with their evidence, nothing without answers', (lang) => {
  replaceState('gdpr', gdpr({}));
  const info = say(lang, 'Dokumentinformationen', 'Document information');
  const empty = read(buildGdprWorkbook(XLSX, { now, measureItems: [], system: { name: 'System' } }).workbook);
  assert.deepEqual(Object.keys(empty), [info]);
  assert.doesNotMatch(text(empty), /Nicht bewertet|Not evaluated|0 von|0 of/);
  const tables = buildGdprCsvTables({ lang, system: { name: 'System' } });
  assert.deepEqual([tables.dsfa, tables.roles, tables.checkpoints, tables.identity.length], [[], [], [], 2]);
  assert.ok(tables.questionnaire.length > 1);

  replaceState('gdpr', gdpr({ 'scope-1': 'yes', 'rolle-1': 'controller' }));
  const used = read(buildGdprWorkbook(XLSX, { now, measureItems: [], system: { name: 'System' }, v2Extras: extras }).workbook);
  const roles = say(lang, 'Pflichten nach Rolle', 'Obligations by role');
  assert.deepEqual(used[roles].at(-1), ['Duty', 'applies', 'Requirement', 'Art. 6', say(lang, 'Erfüllt: EVIDENCE', 'Fulfilled: EVIDENCE')]);
  assert.ok(used[say(lang, 'Angaben zum Verzeichnis', 'Record of processing details')].length > 5);
  assert.deepEqual(buildGdprCsvTables({ lang, system: {}, v2Extras: extras }).roles.at(-1), used[roles].at(-1));
  const chosen = read(buildGdprWorkbook(XLSX, { now, measureItems: [], system: {}, v2Extras: extras, sections: ['answers'] }).workbook);
  assert.deepEqual(Object.keys(chosen), [say(lang, 'Fragen', 'Questions'), info]);
  assert.ok(text(chosen).includes('COMMENT') && !text(chosen).includes('EVIDENCE'));
  replaceState('gdpr', gdpr({}));
});

each('CSV: no block about measures or decisions that do not exist', (lang) => {
  const block = (measureItems) => buildMeasureCsvRows(buildModuleMeasureReport('threat', { measureItems, now }), { module: 'threat', lang });
  assert.deepEqual(block([]), []);
  assert.ok(block([measure]).flat().includes('Sandbox'));
  assert.deepEqual(chapterRows('decisions', lang), []);
  registerReportChapters(chapters);
  assert.deepEqual(chapterRows('decisions', lang), [[chapters(lang)[0].title], ['Threat', 'Reason'], ['#10', '=1+1'], [], ['Earlier'], ['Threat', 'Reason'], ['#10', 'Line 1\nLine 2']]);
  registerReportChapters(null);
});

test('topics of DORA: only those with evidence of the assessment, none without a relevant threat', () => {
  const report = buildDoraEvidenceReportModel(availableDoraEvidenceBlocks());
  const topics = reportedDoraTopics(report, threats);
  assert.ok(topics.length && topics.length < report.topics.length);
  assert.ok(topics.every((x) => x.status !== 'gap' && x.evidence.length && x.evidence.every((ev) => ev.present)));
  assert.deepEqual(reportedDoraTopics(report, { 2: threats[2] }), []);
  assert.deepEqual(reportedDoraTopics(null, threats), []);
});

test('a file with a fixed language does not follow the language of the interface', () => {
  // The last threat is not rated: its status is a text of its own.
  replaceState('threats', { ...threats, 3: { relevant: true } });
  replaceState('gdpr', gdpr({ 'scope-1': 'yes', 'rolle-1': 'controller' }));
  const aiact = { answers: { A0: 'yes', E1: 'deployer' }, answerPath: [{ questionId: 'A0', answer: 'yes' }] };
  const files = (lang) => [
    risk({ lang }),
    read(buildAiActWorkbook(XLSX, { now, lang, aiact, measureItems: [] }).workbook),
    read(buildGdprWorkbook(XLSX, { now, lang, measureItems: [], system: {}, v2Extras: extras }).workbook),
    buildGdprCsvTables({ now, lang, system: {}, v2Extras: extras }),
  ];
  for (const lang of ['de', 'en']) {
    const [german, english] = ['de', 'en'].map((language) => (setLanguage(language), files(lang)));
    assert.deepEqual(german, english, lang);
  }
  replaceState('gdpr', gdpr({}));
});

test('files name the version of the open assessment', () => {
  registerExportIdentityProvider(() => docExportIdentity({ versioning: { current: 'v1.5' } }));
  try {
    const sheets = read(buildGdprWorkbook(XLSX, { now, lang: 'en', measureItems: [], system: {} }).workbook);
    assert.equal(sheets['Document information'].find((r) => r[0] === 'Document version')[1], 'v1.5');
    const [overview] = Object.values(read(buildAiActWorkbook(XLSX, { now, lang: 'en', aiact: {}, measureItems: [] }).workbook));
    assert.ok(overview.some((r) => r.includes('v1.5')));
  } finally {
    registerExportIdentityProvider(null);
  }
});

test('the chapters of the workbooks are chapters of the reports', () => {
  for (const [report, ids] of Object.entries(WORKBOOK_SECTIONS))
    assert.deepEqual(REPORT_SECTIONS[report].filter((id) => ids.includes(id)), [...ids], report);
});
