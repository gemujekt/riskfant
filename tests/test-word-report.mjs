#!/usr/bin/env node
// Word report: it holds what the assessment holds and the user chose. Chapters, numbers, table of
// contents, page breaks and the statements on the cover follow from that in every combination.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations, setLanguage } from '../src/core/i18n.js';
import { registerVerbatimSource } from '../src/core/verbatim-text.js';
import { replaceState } from '../src/core/state.js';
import { blankEntry, withInherentField, withRelevant, withResidualField, withS } from '../src/data/threats/state-shape.js';
import { prepareRkfProjectImport } from '../src/core/project-file.js';
import { currentContractContext } from '../src/core/project-context.js';
import { restoreCombinedAssessmentPayload } from '../src/core/analysis-state-adapter.js';
import { buildDocxReports, DOCX_CHAPTERS } from '../src/export/docx-report-build.js';
import { registerReportChapters } from '../src/export/report-chapters.js';
import { registerReleaseSummary } from '../src/export/release-summary.js';
import { REPORT_SECTIONS, sectionLabel } from '../src/export/report-sections.js';
import { unzip } from '../src/export/zip-store.js';

registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });
// The stored GDPR state is not readable without a browser; the reports then read the runtime state.
console.warn = () => {};

const NOW = new Date('2026-12-27T10:00:00Z');
const ALL = ['analysis', 'aiact', 'dsgvo'];
const say = (lang, german, english) => (lang === 'de' ? german : english);
const each = (name, fn) =>
  test(name, async () => {
    for (const lang of ['de', 'en']) {
      setLanguage(lang);
      await fn(lang);
    }
  });

const plain = (xml) =>
  xml
    .replaceAll('<w:br/>', '\n')
    .split(/<[^<>]+>/)
    .join('')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tagged = (xml, tag) => [...xml.matchAll(new RegExp(`<w:${tag}[ >].*?</w:${tag}>`, 'gs'))].map(([x]) => x);
/** Blocks of a document in their order: { type, text, level, rows, landscape }. */
async function read(bytes) {
  const files = new Map((await unzip(bytes)).map((f) => [f.path, new TextDecoder().decode(f.data)]));
  const body = files.get('word/document.xml').match(/<w:body>(.*)<\/w:body>/s)[1];
  const blocks = [...body.matchAll(/<w:tbl>.*?<\/w:tbl>|<w:p[ >].*?<\/w:p>/gs)].map(([xml]) => {
    if (xml.startsWith('<w:tbl>'))
      return { type: 'table', width: Number(xml.match(/<w:tblW w:w="(\d+)"/)[1]), rows: tagged(xml, 'tr').map((row) => tagged(row, 'tc').map(plain)) };
    if (xml.includes('<w:sectPr>')) return { type: 'section', landscape: xml.includes('landscape') };
    if (xml.includes('w:type="page"')) return { type: 'page' };
    const style = xml.match(/<w:pStyle w:val="(\w+?)(\d?)"/) || [];
    return { type: style[1] || 'text', level: Number(style[2]) || 0, text: plain(xml.replace(/<w:instrText.*?<\/w:instrText>/gs, '')) };
  });
  return { blocks, text: blocks.map((b) => (b.rows ? b.rows.flat().join('\n') : b.text)).join('\n') };
}
const headings = (doc, level) => doc.blocks.filter((b) => b.type === 'Heading' && b.level <= level).map((b) => b.text);
const tableAfter = (doc, heading) => {
  const at = doc.blocks.findIndex((b) => b.type === 'Heading' && b.text.endsWith(heading));
  return doc.blocks.slice(at).find((b) => b.type === 'table').rows;
};
const build = async (lang, options = {}) => {
  const files = await buildDocxReports({ modules: ALL, lang, now: NOW, measureItems: [], ...options });
  return Promise.all(files.map(async (f) => ({ ...f, ...(await read(f.bytes)) })));
};

// Forms to be filled in by hand.
const FORMS = [de, en].flatMap((dict) => ['pdf.v3.statementHint', 'pdf.v3.signCols'].map((key) => dict[key].split('|')[0]));
/** Numbers, table of contents and page breaks agree with the chapters; no page and no column is empty. */
function assertConsistent({ blocks, ...doc }, label) {
  const toc = blocks.filter((b) => b.type === 'TOC').map((b) => b.text);
  const chapters = headings({ blocks }, 2);
  assert.deepEqual(toc, chapters, label);
  let [module, chapter] = [0, 0];
  for (const text of chapters.slice(0, -2)) {
    if (/^\d+\.\d+ /.test(text)) chapter += 1;
    else [module, chapter] = [module + 1, 0];
    assert.ok(text.startsWith(chapter ? `${module}.${chapter} ` : `${module}. `), `${label}: ${text}`);
  }
  const isBreak = (b) => ['page', 'section'].includes(b?.type);
  blocks.forEach((b, i) => {
    if (isBreak(b)) assert.ok(blocks[i + 1] && !isBreak(blocks[i + 1]), `${label}: empty page`);
    if (b.type === 'Heading')
      assert.ok(blocks[i + 1] && !isBreak(blocks[i + 1]) && !(blocks[i + 1].type === 'Heading' && blocks[i + 1].level <= b.level), `${label}: nothing below "${b.text}"`);
    // The first heading of a risk matrix is empty, its cells may be.
    if (b.type === 'table' && b.rows.length > 1 && b.rows[0][0] && !FORMS.includes(b.rows[0][0]))
      b.rows[0].forEach((head, col) => assert.ok(b.rows.slice(1).some((row) => row[col].trim()), `${label}: column "${head}"`));
  });
  // A break names the orientation of the pages before it, so the orientations alternate.
  const sections = blocks.filter((b) => b.type === 'section').map((b) => b.landscape);
  sections.forEach((landscape, i) => assert.equal(landscape, i % 2 === 1, `${label}: orientation`));
  assert.equal(sections.length % 2, 0, `${label}: the last pages are in portrait format`);
  let landscape = false;
  for (const b of [...blocks].reverse()) {
    if (b.type === 'section') landscape = b.landscape;
    if (b.type === 'table') assert.equal(b.width, landscape ? 14600 : 9865, `${label}: table wider than its page`);
  }
  assert.doesNotMatch(doc.text, /v2\.|pdf\.v|export\.docx|undefined|\bnull\b|NaN|\{\w*\}/, label);
}

test('every chapter of the reports has a writer', () => {
  const report = { analysis: 'analysis', aiact: 'aiact', dsgvo: 'gdpr' };
  for (const [module, writers] of Object.entries(DOCX_CHAPTERS))
    assert.deepEqual(
      Object.keys(writers),
      REPORT_SECTIONS[report[module]].filter((id) => id !== 'compare'),
    );
});

each('nothing used: no report', async (lang) => {
  await assert.rejects(build(lang), /no contents/);
});

each('one relevant threat without a rating: nothing else is mentioned', async (lang) => {
  replaceState('threats', { 10: withRelevant(blankEntry(), true) });
  const [doc, ...others] = await build(lang);
  assert.equal(others.length, 0);
  assertConsistent(doc, lang);
  assert.deepEqual(
    headings(doc, 1),
    say(lang, ['1. KI-Risiko-Check', 'Dokumentinformationen'], ['1. AI Risk Check', 'Document information']),
  );
  assert.ok(doc.text.includes(say(lang, 'Das Restrisiko der relevanten Bedrohungen ist noch nicht bewertet.', 'The residual risk of the relevant threats has not been evaluated yet.')));
  assert.equal(tableAfter(doc, sectionLabel('analysis', 'register', lang)).length, 2);
  const summary = doc.text.slice(doc.text.lastIndexOf('1.1 '), doc.text.lastIndexOf('1.2 '));
  assert.doesNotMatch(summary, say(lang, /Risikomatrix|Maßnahme/, /[Mm]atrix|measure|mitigation/));
  assert.ok(!doc.text.includes(de['export.docx.table.plannedMitigations']) && !doc.text.includes(en['export.docx.table.plannedMitigations']));
  assert.doesNotMatch(doc.text, say(lang, /keine Angabe|DSGVO-Check|EU-KI-VO-Check|Freigabe des Systems/, /not specified|GDPR Check|EU AI Act Check|Release of the system/));
});

each('a part of the ratings is not the result; input keeps its lines and dashes', async (lang) => {
  const input = 'Pilot - Phase 2 · North\nsecond line';
  registerVerbatimSource(() => [{ input: input.split('\n')[0] }]);
  let rated = withS(withRelevant(blankEntry(), true), 3);
  for (const axis of ['lto', 'vf']) rated = withResidualField(withInherentField(rated, axis, 4), axis, 3);
  replaceState('threats', { 10: { ...rated, begruendung: input }, 11: withRelevant(blankEntry(), true) });
  const [doc] = await build(lang);
  assertConsistent(doc, lang);
  assert.ok(doc.text.includes(say(lang, 'Bewertet ist das Restrisiko von 1 der 2 relevanten Bedrohungen.', 'The residual risk of 1 of the 2 relevant threats has been evaluated.')));
  const [head, first, second] = tableAfter(doc, sectionLabel('analysis', 'register', lang));
  assert.deepEqual([first[0], second[0]], ['#10', '#11']);
  assert.equal(first[head.length - 1], input);
  assert.match(first[4], say(lang, /^9 Hoch$/, /^9 High$/));
  // Neither the rating nor the report knows a measure: none is said to be missing.
  assert.ok(!doc.text.includes(say(lang, 'ohne dass eine Maßnahme dokumentiert ist', 'without a documented mitigation')));
});

const measure = (id, links) => ({ id, title: `Own measure ${id}`, status: 'planned', origin: { type: 'manual' }, links, createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', history: [], comments: [] });
each('measures without a link are reported even when no threat is decided', async (lang) => {
  replaceState('threats', {});
  const [doc] = await build(lang, { measureItems: [measure('MSR-001', [])] });
  assertConsistent(doc, lang);
  assert.ok(doc.text.includes('Own measure MSR-001'));
  assert.doesNotMatch(doc.text, say(lang, /Vorläufig|Offene Katalogeinträge/, /Preliminary|Open Catalog Entries/));
});

each('fundamental rights impact assessment: recorded in part is not documented, DORA names evidence only', async (lang) => {
  replaceState('aiact', { obligations: ['deployerHighRisk', 'fundamentalRightsImpactAssessment'], answers: { A0: 'yes', E1: 'deployer', R5: ['none'], HR4: ['essentialCredit'] }, highRisk: true, aiActRiskClass: 'high' });
  replaceState('fria', { fields: { processes: 'Credit decisions', affectedGroups: 'Applicants' }, dsfaComplement: false });
  replaceState('threats', { 10: withRelevant(blankEntry(), true) });
  const [doc] = await build(lang, { modules: ['aiact'] });
  replaceState('aiact', {});
  replaceState('fria', {});
  replaceState('threats', {});
  assertConsistent(doc, lang);
  assert.match(doc.text, say(lang, /2 von 6 Angaben sind dokumentiert/, /2 of 6 entries are documented/));
  const [, first, second] = tableAfter(doc, sectionLabel('aiact', 'fria', lang));
  assert.deepEqual([first[1], second[1]], ['Credit decisions', say(lang, 'nicht erfasst', 'not recorded')]);
  assert.match(first[0], say(lang, /^Art\. 27 Abs\. 1 Buchst\. a: /, /^Art\. 27\(1\)\(a\): /));
  const dora = tableAfter(doc, sectionLabel('aiact', 'dora', lang));
  assert.ok(dora.length > 1 && dora.every((row) => row[2].trim()));
  assert.doesNotMatch(doc.text, say(lang, /nicht in dieser Anwendung/, /not in this application/));
});

// ── The complete example with decisions, evidence and release ───────────────
const chapter = (id, lang) => ({
  id,
  title: '',
  lead: [`Lead of ${id}`],
  facts: [{ label: 'Fact', value: 'Value' }],
  tables: [{ id: 'a', title: `Table of ${id}`, columns: [{ label: 'A', width: 50 }, { label: 'Empty', width: 25 }, { label: 'B', width: 25 }], rows: [['one\ntwo', '', lang]] }],
});
const summary = {
  decisions: { total: 6, open: 5 },
  failedReductions: [],
  release: { status: 'released', type: 'released', decidedBy: 'A. Example', role: '', decidedAt: '2026-12-27T09:00:00.000Z', nextReview: '' },
};
let items = [];
async function openExample() {
  if (items.length) return;
  const file = readFileSync(new URL('../src/data/examples/rechnungsagent.de.json', import.meta.url), 'utf8');
  const { restorePayload } = await prepareRkfProjectImport(file, currentContractContext());
  await restoreCombinedAssessmentPayload(structuredClone(restorePayload), { persist: false, checkpoint: false });
  items = restorePayload.measures.items;
  registerReportChapters((lang) => ['decisions', 'evidence', 'chains', 'release', 'review'].map((id) => chapter(id, lang)));
  registerReleaseSummary(() => summary);
}
const released = (lang) => say(lang, 'Freigegeben, entschieden am 27. Dezember 2026', 'Released, decided on 27 December 2026');
const decided = (lang) => say(lang, 'davon 1 entschieden', 'of which 1 decided');

each('without a choice the report holds everything', async (lang) => {
  await openExample();
  const [doc] = await build(lang, { measureItems: items });
  assertConsistent(doc, lang);
  assert.equal(headings(doc, 1).length, 4);
  for (const id of REPORT_SECTIONS.analysis.filter((x) => !['compare', 'open'].includes(x)))
    assert.ok(headings(doc, 2).some((x) => x.endsWith(` ${sectionLabel('analysis', id, lang)}`)), id);
  for (const text of [released(lang), decided(lang), 'Lead of evidence', 'one\ntwo', ...items.map((m) => m.id)]) assert.ok(doc.text.includes(text), text);
  // Who is responsible for a planned measure and who confirmed a requirement.
  assert.ok(doc.text.includes(`${say(lang, 'Verantwortliche Person', 'Owner')}: Document & Knowledge Platform`));
  assert.match(doc.text, /Status: [a-zä]+ \(\d+\.? \w+ 2026, Fiktive Rolle: AI Governance\)/);
  assert.deepEqual(doc.blocks.find((b) => b.rows?.[1]?.[0] === 'one\ntwo').rows[0], ['A', 'B']);
  assert.ok(!doc.text.includes(say(lang, 'Enthaltene Kapitel', 'Chapters included')));
  // The system is described once, not in the scope of every module.
  assert.equal(headings(doc, 3).filter((x) => x === say(lang, 'Systembeschreibung', 'System description')).length, 1);
});

each('a choice leaves the rest out completely and is named', async (lang) => {
  const label = (report, id) => sectionLabel(report, id, lang);
  const [doc] = await build(lang, {
    measureItems: items,
    sections: { analysis: ['summary', 'evidence', 'approval'], aiact: ['obligations'], dsgvo: null },
  });
  assertConsistent(doc, lang);
  const all = headings(doc, 2);
  assert.deepEqual(all.slice(1, 4), ['summary', 'evidence', 'approval'].map((id, i) => `1.${i + 1} ${label('analysis', id)}`));
  assert.deepEqual(all.slice(5, 6), [`2.1 ${label('aiact', 'obligations')}`]);
  assert.ok(!doc.text.includes(decided(lang)) && !doc.text.includes('Lead of decisions'));
  const included = say(lang, 'Enthaltene Kapitel', 'Chapters included');
  const rows = tableAfter(doc, say(lang, 'Dokumentinformationen', 'Document information')).filter(([x]) => x.startsWith(included));
  assert.deepEqual(rows, [
    [`${included} (${say(lang, 'KI-Risiko-Check', 'AI Risk Check')})`, ['summary', 'evidence', 'approval'].map((id) => label('analysis', id)).join(', ')],
    [`${included} (${say(lang, 'EU-KI-VO-Check', 'EU AI Act Check')})`, label('aiact', 'obligations')],
  ]);
  // The GDPR Check still holds the release; without it the cover does not mention one.
  assert.ok(doc.text.includes(released(lang)));
  const [single] = await build(lang, { measureItems: items, sections: { analysis: ['evidence'], aiact: ['path'], dsgvo: ['answers'] } });
  assertConsistent(single, lang);
  assert.ok(!single.text.includes(released(lang)));
});

each('GDPR Check: state of each requirement of the role, notes and relation to the AI Act', async (lang) => {
  const req = (text, state, evidence = '') => ({ text, anchor: 'Art. 6', state, evidence });
  const gdprExtras = {
    plausibility: { title: 'P', intro: 'Intro', items: ['First note', 'Second note'] },
    obligations: { title: 'R', intro: '', roleLine: 'Controller', blocks: [{ title: 'Lawfulness', article: 'Art. 6', state: '', reqs: [req('A', 'fulfilled', 'Record 7'), req('B', 'open'), req('C', 'not-applicable', 'no such purpose'), req('D', 'evidence-missing'), req('E', 'in-progress')] }] },
    crosswalk: { title: 'C', intro: '', summary: 'Both', rows: [{ label: 'Logs', aiLine: 'AI', gdprLine: 'GDPR', note: 'Shared' }] },
  };
  const [doc] = await build(lang, { modules: ['dsgvo'], gdprExtras, sections: { dsgvo: ['plausibility', 'roles', 'crosswalk'] } });
  assertConsistent(doc, lang);
  assert.equal(headings(doc, 2).length, 6);
  assert.ok(doc.text.includes('Second note'));
  assert.deepEqual(
    tableAfter(doc, 'Lawfulness (Art. 6)').slice(1).map((row) => row[2]),
    say(lang, ['Erfüllt\nRecord 7', 'Offen', 'Nicht einschlägig\nno such purpose', 'Nachweis fehlt', 'In Arbeit'], ['Fulfilled\nRecord 7', 'Open', 'Not applicable\nno such purpose', 'Evidence missing', 'In progress']),
  );
  assert.equal(tableAfter(doc, sectionLabel('gdpr', 'crosswalk', lang))[1][2], 'GDPR\nShared');
});

test('one chapter per module, every chapter once', async () => {
  await openExample();
  const reports = { analysis: 'analysis', aiact: 'aiact', dsgvo: 'gdpr' };
  for (let i = 0; i < REPORT_SECTIONS.analysis.length; i += 1) {
    const lang = i % 2 ? 'en' : 'de';
    setLanguage(lang);
    const sections = Object.fromEntries(ALL.map((id) => [id, [REPORT_SECTIONS[reports[id]].at(i % REPORT_SECTIONS[reports[id]].length)]]));
    const [doc] = await build(lang, { measureItems: items, sections });
    const label = `${lang} ${Object.values(sections).join(', ')}`;
    assertConsistent(doc, label);
    // A chapter the example has no contents for leaves its module out.
    const written = headings(doc, 2).filter((x) => /^\d\.\d /.test(x)).map((x) => x.replace(/^\d\.1 /, ''));
    assert.ok(written.length, label);
    const chosen = ALL.map((id) => sectionLabel(reports[id], sections[id][0], lang));
    assert.deepEqual(written, chosen.filter((x) => written.includes(x)), label);
  }
});

each('one document per module', async (lang) => {
  const files = await build(lang, { mode: 'per-module', measureItems: items });
  assert.deepEqual(files.map((f) => f.id), ALL);
  assert.equal(new Set(files.map((f) => f.filename)).size, 3);
  for (const doc of files) {
    assertConsistent(doc, `${lang} ${doc.id}`);
    assert.equal(headings(doc, 1).length, 2);
  }
});
