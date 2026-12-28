#!/usr/bin/env node
/**
 * Reports of the GDPR Check: progress, completion, risk level and checkpoints in workbook, CSV and
 * PDF, the state of the must-list while the competent authority is open, the state of every detail of
 * the record of processing. Status files: values no question offers are left out and named.
 *
 * Usage: node tests/test-dsgvo-reports.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { pdfPlainText } from './helpers/pdf-plain-bytes.mjs';
import { gdprAnswersFingerprint } from '../src/core/gdpr-completion.js';
import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { replaceState } from '../src/core/state.js';
import { SECTIONS } from '../src/data/dsgvo/questions.js';
import { buildGdprCsvTables } from '../src/export/gdpr-csv.js';
import { gdprCompletionState } from '../src/export/gdpr-completion-text.js';
import { generateGdprReportV3 } from '../src/export/pdf/v3/gdpr.js';
import { buildDocxReports } from '../src/export/docx-report-build.js';
import { createXlsxApi } from '../src/export/xlsx-lite.js';
import { buildGdprKeyFigureRows, buildGdprWorkbook } from '../src/export/xlsx/gdpr-workbook.js';
import { unzip } from '../src/export/zip-store.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { DSGVO_STATE_SCHEMA_VERSION, prepareDSGVOImport } from '../src/steps/step6-dsgvo-report.js';
import { askedAnswers, finalState, model, overallProgress, pdfExtras } from '../src/ui-v2/modules/dsgvo/engine.js';

/** Every question asked for these answers, the first answer without a gap unless stated. */
function complete(given) {
  const answers = { ...given };
  for (let pass = 0; pass < 5; pass += 1)
    for (const q of SECTIONS.flatMap((s) => s.questions)) {
      if (answers[q.id] !== undefined || (q.condition && !q.condition(answers))) continue;
      const values = q.type === 'yesno' ? ['yes', 'no'] : q.options.map((o) => o.v);
      answers[q.id] = q.type === 'multi' ? values : q.id.startsWith('dsfa-') || q.impact?.[values[0]] ? values.find((v) => v !== 'yes' && !q.impact?.[v]) || values[1] : values[0];
    }
  return answers;
}
const FULL = complete({ 'scope-1': 'yes', 'scope-2': 'yes', 'scope-3': 'no', 'scope-sector-type': 'non-public', 'scope-jurisdiction-country': 'de', 'rechte-4': 'no' });
const slice = (answers, { completed = null } = {}) => ({
  sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
  answers,
  comments: {},
  ...(completed && { finalizedAt: '2026-12-27T10:00:00.000Z', totalScore: overallProgress({}, completed.answers).percent, finalizedFingerprint: gdprAnswersFingerprint(askedAnswers(completed.answers)) }),
});
const { 'tom-2': _, ...ONE_OPEN } = FULL;
const CASES = [
  ['open', slice(FULL)],
  ['done', slice(FULL, { completed: { answers: FULL } })],
  ['withOpen', slice(ONE_OPEN, { completed: { answers: ONE_OPEN } })],
  ['changed', slice({ ...FULL, 'tom-2': 'no' }, { completed: { answers: FULL } })],
  ['reviewOpen', slice({ ...FULL, 'dsfa-muss-3': 'unclear' }, { completed: { answers: { ...FULL, 'dsfa-muss-3': 'unclear' } } })],
];

test('the completion reads the same in the interface and in every report', () => {
  const words = {
    open: /^Not yet completed$/,
    done: /^Completed on 27 December 2026$/,
    withOpen: /^Completed on 27 December 2026 with open questions \(open: 1\)$/,
    changed: /^Completed on 27 December 2026, changed since$/,
    reviewOpen: /^Completed on 27 December 2026, DPIA check open$/,
  };
  for (const [state, gdpr] of CASES) {
    const breakdown = generateScoreBreakdown(gdpr.answers);
    assert.equal(gdprCompletionState(gdpr, gdpr.answers, breakdown), state);
    const shown = finalState(model({ gdpr })).state;
    assert.equal(shown, { open: 'none', reviewOpen: 'done' }[state] || state, `interface: ${state}`);
    replaceState('gdpr', gdpr);
    const rows = Object.fromEntries(buildGdprCsvTables({ lang: 'en', system: { name: 'System' } }).identity);
    assert.match(rows['Completion of the assessment'], words[state]);
    assert.match(rows.Progress, /^\d+ of \d+ applicable questions answered$/);
  }
  replaceState('gdpr', slice({ 'scope-1': 'no' }, { completed: { answers: { 'scope-1': 'no' } } }));
  assert.match(buildGdprKeyFigureRows({ lang: 'de' }).completion[1][1], /^Am 27\. Dezember 2026 abgeschlossen$/);
});

test('after changed rules, every report asks for the confirmation instead of naming a completion', async () => {
  const gdpr = { ...slice(FULL, { completed: { answers: FULL } }), riskLevel: 'high' };
  const now = generateScoreBreakdown(FULL).effectiveRiskLevel;
  assert.equal(now, 'low');
  replaceState('gdpr', { ...gdpr, riskLevel: now });
  const words = {
    de: 'Nach geänderten Regeln zu bestätigen: Risiko-Ampel beim Abschluss am 27. Dezember 2026 „Hoch“, jetzt „Niedrig“',
    en: 'To be confirmed after changed rules: risk level at completion on 27 December 2026 “High”, now “Low”',
  };
  for (const lang of ['de', 'en']) {
    const v2Extras = pdfExtras({ gdpr }, lang);
    assert.equal(buildGdprKeyFigureRows({ lang, v2Extras }).completion[1][1], words[lang]);
    const identity = buildGdprCsvTables({ lang, v2Extras, system: { name: 'System' } }).identity;
    assert.ok(identity.some(([, value]) => value === words[lang]));
    const bytes = await generateGdprReportV3(lang, { returnBytes: true, v2Extras, now: new Date('2026-12-27T10:00:00Z') });
    const text = [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1]).join(' ').replace(/\s+/g, ' ');
    assert.match(text, lang === 'de' ? /geänderten Regeln zu bestätigen/ : /confirmed after changed rules/);
    assert.doesNotMatch(text, lang === 'de' ? /Am 27\. Dezember 2026 abgeschlossen/ : /Completed on 27 December 2026/);
  }
  // Confirmed by completing the check again: the level belongs to the present rules.
  assert.equal(pdfExtras({ gdpr: { ...gdpr, riskLevel: now } }, 'de').levelThen, undefined);
});

test('workbook and CSV carry risk level and checkpoints, existing tables stay as they were', () => {
  replaceState('gdpr', slice({ ...FULL, 'tom-2': 'no', 'rechtsgrund-1': 'none' }));
  const { risk, checkpoints } = buildGdprKeyFigureRows({ lang: 'de' });
  assert.deepEqual(risk, ['Datenschutz-Risiko', 'Hoch']);
  assert.deepEqual(checkpoints[0], ['Prüfpunkt']);
  assert.ok(checkpoints.some(([label]) => /Art\. 32/.test(label)));
  const tables = buildGdprCsvTables({ lang: 'de', system: { name: 'System' } });
  assert.deepEqual(tables.checkpoints, checkpoints);
  assert.deepEqual(tables.questionnaire[0], ['Nr.', 'Abschnitt', 'Frage', 'Antwort', 'Artikel', 'Kommentar']);
  assert.deepEqual(tables.identity.map(([label]) => label).slice(0, 2), ['Systemname', 'Assessment-Kennung']);
  replaceState('gdpr', slice({ 'scope-1': 'yes' }));
  assert.match(buildGdprKeyFigureRows({ lang: 'de' }).risk[1], /^Nicht bewertet, weil /);
  assert.deepEqual(buildGdprKeyFigureRows({ lang: 'de' }).checkpoints, []);
});

async function report(gdpr, lang) {
  replaceState('gdpr', gdpr);
  const bytes = await generateGdprReportV3(lang, { returnBytes: true, v2Extras: pdfExtras({ gdpr }, lang), now: new Date('2026-12-27T10:00:00Z') });
  return [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)]
    .map(([, s]) => s.replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, '$1'))
    .join(' ')
    .replace(/\s+/g, ' ');
}
test('while questions are open every report calls the risk level provisional, like the interface', async () => {
  const cases = [slice(FULL), slice(ONE_OPEN), slice({ 'scope-1': 'yes', 'rolle-1': 'controller', 'daten-3': 'yes' })];
  for (const gdpr of cases)
    for (const lang of ['de', 'en']) {
      const { overall, ev } = model({ gdpr });
      const open = overall.answered < overall.total;
      const shown = (level) => UI_V2_MESSAGES[lang][`v2.dsgvo.risk.${open ? 'provisional' : 'label'}`].replace('{level}', level);
      replaceState('gdpr', gdpr);
      const [name, value] = buildGdprKeyFigureRows({ lang }).risk;
      const at = `${lang}, ${ev.riskLevel}, open: ${open}`;
      assert.equal(`${name}: ${value}`, shown(value), at);
      const XLSX = createXlsxApi();
      const sheets = Object.values(buildGdprWorkbook(XLSX, { lang, measureItems: [], system: {} }).workbook.Sheets);
      assert.ok(sheets.some((sheet) => sheet.__rkfRows.some((row) => (row[0]?.v ?? row[0]) === name)), `${at} Excel`);
      assert.ok(buildGdprCsvTables({ lang, system: {} }).identity.some(([label]) => label === name), `${at} CSV`);
      const [docx] = await buildDocxReports({ modules: ['dsgvo'], lang, measureItems: [], gdprExtras: pdfExtras({ gdpr }, lang) });
      const part = (await unzip(docx.bytes)).find((x) => x.path === 'word/document.xml');
      const word = new TextDecoder().decode(part.data);
      assert.ok(word.includes(`>${name}<`), `${at} Word`);
      assert.ok((await report(gdpr, lang)).includes(`${name}: `), `${at} PDF`);
    }
});

test('the PDF states completion, the open must-list and the state of the record of processing', async () => {
  const one = await report(slice({ 'scope-1': 'yes', 'rolle-1': 'controller' }), 'en');
  assert.match(one, /It is still open which list under Art\. 35\(4\) applies/);
  assert.doesNotMatch(one, /non-public sector; 0 of 0/);
  assert.doesNotMatch(one, /Must-list: no item applies/);
  assert.match(one, /Not yet completed/);
  const done = await report(CASES[1][1], 'de');
  assert.match(done, /Am 27\. Dezember 2026 abgeschlossen/);
  assert.match(done, /17 von 17 Tatbest\S+nden gepr/);
  assert.match(done, /Muss-Liste: kein Tatbestand trifft zu/);
  assert.match(done, /0 von \d Angaben belegt/);
  assert.match(done, /teilweise belegt/);
  const authority = await report(slice({ ...FULL, 'scope-sector-type': 'public' }), 'en');
  assert.match(authority, /list of the competent supervisory authority under Art\. 35\(4\) has to be checked outside/);
  // A duty reported as fulfilled next to an answer that names the gap.
  const compliance = { controls: { 'gdpr__GDPR-C-ART06-01': { status: 'fulfilled', evidence: 'File 1' } } };
  assert.match(await report({ ...slice({ ...FULL, 'rechtsgrund-1': 'none' }), compliance }, 'en'), /Open according to the answers: No legal basis under Art\. 6 identified/);
});

test('a status file keeps only answers that a question offers and names the others', () => {
  const read = (answers) => prepareDSGVOImport({ exportType: 'dsgvo-state', schemaVersion: DSGVO_STATE_SCHEMA_VERSION, gdpr: { answers: { ...answers }, sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers) } });
  const { prepared } = read({ 'scope-1': 'perhaps', 'scope-2': ['yes'], 'rolle-1': 'boss', 'tom-2': 'no', 'rechtsgrund-1-li-check': ['necessity', 'other'] });
  assert.deepEqual(prepared.sanitized.gdpr.answers, { 'tom-2': 'no', 'rechtsgrund-1-li-check': ['necessity'] });
  assert.deepEqual(prepared.sanitized.gdpr.sectionAnswers.rolle, {});
  assert.equal(prepared.warnings.length, 1);
  for (const id of ['scope-1', 'scope-2', 'rolle-1']) assert.ok(prepared.warnings[0].includes(`'${id}'`), id);
  assert.deepEqual(read(FULL).prepared, { sanitized: { gdpr: { ...read(FULL).prepared.sanitized.gdpr, answers: FULL } }, warnings: [] });
});
