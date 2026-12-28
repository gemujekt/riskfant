#!/usr/bin/env node
// Statements of the exported files: decisions and release as they are recorded, an unfinished
// classification as open, measures and names in the words of the interface.
import assert from 'node:assert/strict';
import test from 'node:test';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations, setLanguage } from '../src/core/i18n.js';
import { setState } from '../src/core/state.js';
import { exportText } from '../src/export/export-text-rules.js';
import { createXlsxApi } from '../src/export/xlsx-lite.js';
import { decisionsText, registerReleaseSummary, releaseRows, releaseText } from '../src/export/release-summary.js';
import { computeV2Stats } from '../src/export/pdf/report-analysis-v2.js';
import { __ANALYSIS_V3_TEST__ as REPORT } from '../src/export/pdf/v3/analysis.js';
import { certificationNames, v2FitLine } from '../src/export/pdf/v3/shared.js';
import { buildAiActModel, buildAiActWorkbook } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { localizeAiActArticleRef } from '../src/export/xlsx/eu-ai-act-labels.js';
import { buildAnnexIvDocument, buildNonApplicabilityStub } from '../src/export/annex-export-engine.js';
import { buildMeasuresMappingModel } from '../src/export/measures-mapping-model.js';
import { projectCustomerAssessmentJson } from '../src/export/customer-json-projection.js';
import { fmtDate } from '../src/ui-v2/lib/dom.js';
import { cellTexts } from '../src/ui-v2/modules/risiko/matrix.js';
import { writeMeasures } from '../src/measures/measure-store.js';
import { renderReadme } from '../src/export/evidence-bundle.js';
import { buildThreatWorkbook } from '../src/export/excel-export.js';

const DICT = { de: { ...de, ...UI_V2_MESSAGES.de }, en: { ...en, ...UI_V2_MESSAGES.en } };
registerTranslations('de', DICT.de);
registerTranslations('en', DICT.en);
const say = (lang, german, english) => (lang === 'de' ? german : english);
const each = (name, fn) =>
  test(name, async () => {
    for (const lang of ['de', 'en']) {
      setLanguage(lang);
      await fn(lang);
    }
  });
const rowsOf = (sheet) => sheet.__rkfRows.map((row) => row.map((x) => x?.v ?? x));

const recorded = (status, extra = {}) => ({
  decisions: { total: 6, open: 1 },
  failedReductions: [],
  release: { status, type: 'conditional', decidedBy: 'A. Example', role: 'Board', decidedAt: '2026-12-27T09:00:00.000Z', nextReview: '2027-06-27', ...extra },
});

each('release: valid with its next review, outdated without it, refused, none', (lang) => {
  const valid = releaseText(recorded('conditional'), lang);
  assert.equal(valid, say(lang, 'Mit Auflagen freigegeben, entschieden am 27. Dezember 2026 von A. Example, Board. Nächste Überprüfung am 27. Juni 2027. Einzelheiten enthält der Freigabevermerk.', 'Released with conditions, decided on 27 December 2026 by A. Example, Board. Next review on 27 June 2027. The release note contains the details.'));
  for (const status of ['changed', 'due', 'barred']) {
    const text = releaseText(recorded(status), lang);
    assert.ok(text.includes(DICT[lang][`export.release.${status}`]), text);
    assert.doesNotMatch(text, /2027/);
  }
  assert.match(releaseText(recorded('refused', { type: 'refused', nextReview: '' }), lang), say(lang, /^Nicht freigegeben, /, /^Not released, /));
  assert.equal(releaseText({ ...recorded('none'), release: null }, lang), '');
  assert.equal(releaseText(null, lang), '');
  assert.equal(decisionsText(recorded('conditional'), lang), say(lang, 'Hohe und kritische Restrisiken: 6, davon 5 entschieden und 1 offen.', 'High and critical residual risks: 6, of which 5 decided and 1 open.'));
  for (const summary of [null, { decisions: { total: 6, open: 6 } }, { decisions: { total: 0, open: 0 } }]) assert.equal(decisionsText(summary, lang), '');
});

const rated = (score, id) => ({ status: 'assessed', score, band: { id } });
const record = (over = {}) => ({ id: 10, relevant: true, plannedTexts: [], inherent: rated(11, 'critical'), residual: rated(9, 'high'), residualReduced: true, ...over });
const stats = (records, over = {}) => ({ ...computeV2Stats(records), catalogTotal: records.length, customCount: 0, ...over });

each('risk report: open decisions count, decided ones are named, a failed check denies the evidence', (lang) => {
  const records = [record({ measureBasis: 'implemented' }), record({ id: 11, measureBasis: 'implemented' })];
  const need = say(lang, /erfordern eine Entscheidung/, /require a decision/);
  const claim = DICT[lang]['pdf.v2.ledeReductionImplemented'];
  const undecided = stats(records, { withDecisions: true });
  assert.match(REPORT.summaryLede(undecided, lang), need);
  assert.ok(REPORT.summaryLede(undecided, lang).includes(claim));
  assert.equal(REPORT.coverKpis(undecided, lang)[2].value, 2);

  const summary = { decisions: { total: 2, open: 0 }, release: null };
  const decided = stats(records, { release: summary, decidedCount: 2, withDecisions: true });
  assert.doesNotMatch(REPORT.summaryLede(decided, lang), need);
  assert.ok(REPORT.summaryLede(decided, lang).includes(decisionsText(summary, lang)));
  const [, , kpi] = REPORT.coverKpis(decided, lang);
  assert.deepEqual([kpi.value, kpi.hot, kpi.qual], [0, false, say(lang, '0 kritisch, 2 hoch, davon 2 entschieden', '0 critical, 2 high, 2 of them decided')]);
  assert.deepEqual(REPORT.buildActionItems({ ...decided, mediumPlusWithoutMitigationCount: 0 }, lang), [DICT[lang]['pdf.v3.actionNoneDecided']]);

  const failed = REPORT.summaryLede({ ...decided, reductionFailedCount: 1 }, lang);
  assert.ok(!failed.includes(claim) && failed.includes(DICT[lang]['pdf.v3.ledeReductionFailedOne']), failed);
  assert.equal(REPORT.cardPlausibilityText({ reductionFailed: true, reductionPlannedOnly: true }, lang), DICT[lang]['pdf.v3.cardReductionFailed']);
});

each('risk report: without a recorded decision or measure it states the residual risks and nothing is missing', (lang) => {
  const s = stats([record(), record({ id: 11, inherent: rated(8, 'medium'), residual: rated(5, 'low') })], { withoutMeasures: true });
  const text = REPORT.summaryLede(s, lang);
  assert.ok(text.includes(say(lang, 'Restrisiken der Stufe Kritisch: 0, der Stufe Hoch: 1.', 'Critical residual risks: 0, high residual risks: 1.')), text);
  assert.ok(text.endsWith(say(lang, 'Die Absenkung beruht auf der Einschätzung im Assessment.', 'The reduction rests on the judgment recorded in the assessment.')), text);
  const label = DICT[lang]['v2.berichte.pdf.highRisks'];
  assert.deepEqual([REPORT.coverKpis(s, lang)[2].label, REPORT.coverKpis(s, lang)[2].value], [label, 1]);
  assert.deepEqual(REPORT.summaryFigures(s, lang).map((x) => x.label), [DICT[lang]['pdf.v2.figInherent'], DICT[lang]['pdf.v2.figResidual'], label]);
  assert.deepEqual(REPORT.buildActionItems({ ...s, mediumPlusWithoutMitigationCount: 0 }, lang), []);
  // Nor does it call itself ready for review while a reduction rests on no measure.
  const chips = (over) => REPORT.coverChips({ ...s, reductionWithoutMeasureCount: 0, reviewReadiness: { state: 'ready', reasons: [] }, ...over }, lang).map((x) => x.label);
  assert.ok(chips().includes(DICT[lang]['pdf.v2.statusReady']));
  const notJudged = chips({ reductionsNotJudged: true });
  assert.ok(!notJudged.includes(DICT[lang]['pdf.v2.statusReady']) && !notJudged.includes(DICT[lang]['pdf.v2.statusNeedsReview']), notJudged.join());
});

each('risk report: figures of ratings nobody made are left out, open ones are named once', (lang) => {
  const none = { status: 'unassessed', score: null, band: null };
  const unrated = stats([record({ inherent: none, residual: none, residualReduced: false })], { withoutMeasures: true });
  assert.equal(REPORT.coverKpis(unrated, lang).length, 2);
  assert.deepEqual(REPORT.summaryFigures(unrated, lang), []);
  const chips = REPORT.coverChips(unrated, lang).map((x) => x.label).join();
  assert.doesNotMatch(chips, say(lang, /Bewertung offen/, /Assessment open/));
  assert.match(REPORT.summaryLede(unrated, lang), say(lang, /Bewertung offen/, /Assessment open/));
  // A processed catalog without a relevant threat is a result, not an unfinished assessment.
  const irrelevant = stats([record({ relevant: false })]);
  assert.equal(REPORT.summaryLede(irrelevant, lang), DICT[lang]['v2.berichte.pdf.ledeNoneRelevant']);
});

test('risk report: measures that exist in the register only count for their threat', () => {
  const s = computeV2Stats([record({ registerOnlyCount: 1 }), record({ id: 11 }), record({ id: 12, plannedTexts: ['A', 'B'], registerOnlyCount: 1 })]);
  assert.deepEqual([s.mitigationCount, s.withoutMitigationCount, s.mediumPlusWithoutMitigationCount], [4, 1, 1]);
});

const row = (sheet, label) => rowsOf(sheet).find((r) => r[0] === label)?.[1];
each('EU AI Act: without a classification "high risk" and "prohibited" are open, with one they are yes or no', async (lang) => {
  const XLSX = createXlsxApi();
  const labels = say(lang, ['Hochrisiko-System', 'Verbotene Praxis'], ['High-risk system', 'Prohibited practice']);
  const [open, yes, no] = say(lang, ['Offen', 'Ja', 'Nein'], ['Open', 'Yes', 'No']);
  for (const [aiact, flags, words] of [
    [{ answers: { A0: 'yes' } }, [null, null], [open, open]],
    [{ aiActRiskClass: 'high', highRisk: true }, [true, false], [yes, no]],
    [{ aiActRiskClass: 'minimal' }, [false, false], [no, no]],
    [{ aiActRiskClass: 'prohibited' }, [false, true], [no, yes]],
  ]) {
    const model = buildAiActModel({ lang, aiact });
    assert.deepEqual([model.highRisk, model.prohibited], flags);
    const { classification } = buildAnnexIvDocument(model, { language: lang });
    assert.deepEqual([classification.highRisk, classification.prohibited], flags);
    // The record that a document does not apply exists only where it does not.
    const stub = buildNonApplicabilityStub('annex-iv', model, { language: lang })?.classification;
    if (stub) assert.deepEqual([stub.highRisk, stub.prohibited], flags);
    const { workbook } = buildAiActWorkbook(XLSX, { lang, aiact, measureItems: [] });
    const overview = workbook.Sheets[workbook.SheetNames[0]];
    assert.deepEqual(labels.map((label) => row(overview, label)), words);
  }
});

test('German tables cite articles in German, English ones keep their form', () => {
  for (const [source, german] of [
    ['Art. 50(2), Art. 50(5)', 'Art. 50 Abs. 2, Art. 50 Abs. 5'],
    ['Art. 3(1); Art. 3(63)', 'Art. 3 Nr. 1; Art. 3 Nr. 63'],
    ['Art. 5(1)(a)', 'Art. 5 Abs. 1 Buchst. a'],
    ['Art. 9(2)(c),(d)', 'Art. 9 Abs. 2 Buchst. c, d'],
    ['Art. 5(1)(a)-(h)', 'Art. 5 Abs. 1 Buchst. a bis h'],
    ['Art. 111(4)/(5)', 'Art. 111 Abs. 4/5'],
    ['Art. 6(1)(b)(ii)', 'Art. 6 Abs. 1 Buchst. b Ziffer ii'],
    ['Art. 4(7) DSGVO', 'Art. 4 Nr. 7 DSGVO'],
    ['Art. 3(4) GDPR', 'Art. 3 Abs. 4 GDPR'],
    ['Art. 4 (Digital Omnibus replacement)', 'Art. 4 (neu gefasst durch den Digital Omnibus)'],
    ['nach Art. 6 Abs. 3', 'nach Art. 6 Abs. 3'],
  ]) {
    assert.equal(localizeAiActArticleRef(source, 'de'), german);
    assert.equal(localizeAiActArticleRef(source, 'en'), source);
  }
});

each('names of the interface: certificates, status words, evidence package', (lang) => {
  const all = { iso27001: true, iso42001: true, iso27701: true, iec62443: true };
  assert.equal(certificationNames(all, lang), say(lang, 'ISO 27001 (Informationssicherheit), ISO 42001 (KI-Managementsystem), ISO/IEC 27701:2025 (Datenschutzmanagement), ISA/IEC 62443 (Industrielle Sicherheit)', 'ISO 27001 (Information Security), ISO 42001 (AI Management System), ISO/IEC 27701:2025 (Privacy Management), ISA/IEC 62443 (Industrial security)'));
  assert.equal(certificationNames(null, lang), '');
  const statuses = ['open', 'planned', 'in_progress', 'implemented', 'verified', 'deferred', 'rejected', 'risk_accepted'];
  writeMeasures(statuses.map((status, i) => ({ id: `MSR-00${i + 1}`, title: 'A', status, links: [] })));
  assert.deepEqual(buildMeasuresMappingModel({ lang }).measureItems.map((m) => m.statusLabel), statuses.map((status) => DICT[lang][`measures.status.${status}`]));
  assert.match(renderReadme(lang).split('\n')[0], say(lang, /^riskfant Nachweispaket$/, /^riskfant evidence package$/));
  assert.doesNotMatch(renderReadme(lang), /Evidence[- ]Bundle/i);
});

test('state of the evidence package: links, last check, decisions and release stay, comments do not', () => {
  const verification = { method: 'Test', verifiedBy: 'A', verifiedAt: '2026-12-01', result: 'effective' };
  const links = [{ type: 'threat', threatId: 10 }];
  const oversight = { v: 1, decisions: { 10: { type: 'accept', decidedBy: 'A' } }, evidence: { 'MSR-001': [{ id: 'MSR-001.1', result: 'effective' }] }, release: { type: 'released' } };
  const item = { id: 'MSR-001', title: 'A', status: 'verified', links, verification, comments: [{ text: 'INTERNAL' }], history: [{ note: 'INTERNAL' }] };
  const out = projectCustomerAssessmentJson({ oversight, evidence: { x: 1 }, measures: { schemaVersion: 1, items: [item, { ...item, id: 'MSR-002', links: undefined, verification: undefined }] } });
  assert.deepEqual(out.oversight, oversight);
  assert.deepEqual(out.measures.items.map((m) => [m.links, m.verification]), [[links, verification], [[], undefined]]);
  assert.ok(!('evidence' in out) && !JSON.stringify(out).includes('INTERNAL'));
});

each('workbook of the risk check: release and decisions in the overview, own recommendations are not from the catalog', (lang) => {
  const items = [{ source: 'recommended', text: 'Second reviewer', status: 'open' }];
  globalThis.window = { __RKF_MODERN_CUSTOM_THREATS__: [{ id: 101, name: 'Own threat', mit: ['Second reviewer', 'Daily limit'] }] };
  setState('threats', { 101: { relevant: true, plannedItems: items } });
  registerReleaseSummary(() => recorded('conditional'));
  try {
    const { workbook } = buildThreatWorkbook(createXlsxApi(), { lang, measureItems: [] });
    const [[label, text]] = releaseRows(lang);
    const overview = workbook.Sheets[workbook.SheetNames[0]];
    assert.equal(row(overview, label), text);
    assert.equal(row(overview, say(lang, 'Entschiedene Restrisiken', 'Decided residual risks')), 5);
    const plan = Object.values(workbook.Sheets).map(rowsOf).find((rows) => rows[0][0] === say(lang, 'Maßnahmenplan', 'Mitigation plan'));
    const own = plan.filter((r) => r[3] === 'Own threat').map((r) => [r[0], r[4]]);
    // A recommendation in use stands among the planned measures only.
    assert.deepEqual(own, ['Second reviewer', 'Daily limit'].map((text) => [say(lang, 'Empfehlung', 'Recommendation'), text]));
  } finally {
    registerReleaseSummary(null);
  }
});

each('risk matrix: a cell of a matrix model names its level for one threat and for several', (lang) => {
  const band = { id: 'high', label: { de: 'Hoch', en: 'High' } };
  const threat = { residual: { score: null, band } };
  const level = say(lang, 'Hoch', 'High');
  assert.deepEqual(cellTexts([threat], 'residual', 'matrix'), { label: '1', range: level });
  assert.deepEqual(cellTexts([threat, threat], 'residual', 'matrix'), { label: '2', range: level });
  assert.deepEqual(cellTexts([], 'residual', 'matrix'), { label: '', range: '' });
});

test('dates of the interface in a chapter read like the other dates of the document', () => {
  setLanguage('en');
  const shown = [fmtDate('2026-12-21T12:00:00'), fmtDate('2027-05-02T12:00:00')];
  assert.match(shown[0], /^Dec 21,\s2026$/);
  assert.equal(exportText(`Reported on ${shown[0]}, completed on ${shown[1]}`, 'en'), 'Reported on 21 December 2026, completed on 2 May 2027');
  assert.equal(exportText(shown[0].replaceAll(' ', '\u00a0'), 'en'), '21 December 2026');
  assert.equal(exportText('Checked on Dec 21, 2026', 'en'), 'Checked on Dec 21, 2026');
  assert.equal(exportText('Gemeldet am 21.12.2026', 'de'), 'Gemeldet am 21. Dezember 2026');
});

test('a shortened line of a report ends with a whole word', () => {
  const doc = { getTextWidth: (text) => text.length };
  assert.equal(v2FitLine(doc, 'OWASP LLM01, NIST AI 100-2, MITRE ATLAS AML.T0051', 40), 'OWASP LLM01, NIST AI 100-2, MITRE…');
  assert.equal(v2FitLine(doc, 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 11), 'AAAAAAAAA…');
  assert.equal(v2FitLine(doc, 'short', 40), 'short');
});
