#!/usr/bin/env node
// PDF reports of the EU AI Act Check and the GDPR Check: they contain what the assessment holds and,
// with a choice, the chosen chapters of it. Contents, numbers and references follow the chapters.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getModernAiActCurrentQuestion,
  getModernAiActVisibleOptions,
  nextModernAiActQuestion,
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  selectModernAiActOption,
  toggleModernAiActOption,
} from '../src/core/eu-ai-act-runtime.js';
import { registerTranslations } from '../src/core/i18n.js';
import { replaceState } from '../src/core/state.js';
import { registerReleaseSummary } from '../src/export/release-summary.js';
import { REPORT_SECTIONS, sectionLabel } from '../src/export/report-sections.js';
import { setPdfNowCtx } from '../src/export/pdf/report-shared.js';
import { generateAiActReportV3, presentAiActSections } from '../src/export/pdf/v3/aiact.js';
import { generateGdprReportV3, presentGdprSections } from '../src/export/pdf/v3/gdpr.js';
import { pdfExtras } from '../src/ui-v2/modules/dsgvo/engine.js';
import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { classify as answerAll } from './helpers/ai-act-answers.mjs';

registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });
const NOW = new Date('2026-12-27T10:00:00Z');
setPdfNowCtx(NOW);
const say = (lang, german, english) => (lang === 'de' ? german : english);
const each = (name, fn) =>
  test(name, async () => {
    for (const lang of ['de', 'en']) await fn(lang);
  });

/** State of the EU AI Act Check for these answers; `steps`: only the first ones. */
function classify(answers, steps = 99) {
  restartModernAiActRuntime();
  for (let q = getModernAiActCurrentQuestion(); q && steps > 0; q = getModernAiActCurrentQuestion()) {
    const values = getModernAiActVisibleOptions(q).map((o) => o.value);
    const fallback = ['none', 'no'].find((v) => values.includes(v)) || values.at(-1);
    for (const value of [answers[q.id] ?? fallback].flat())
      if (q.type === 'multi') toggleModernAiActOption(value);
      else selectModernAiActOption(value);
    nextModernAiActQuestion();
    steps -= 1;
  }
  return readModernEuAiActRuntimeState();
}
const CREDIT = classify({ A0: 'yes', E1: 'deployer', HR4: 'essentialCredit', HR5: 'yes', S1: 'establishedInEU' });
const FIELDS = ['processes', 'period', 'affectedGroups', 'harms', 'oversight', 'mitigation'];
const fria = (n) => ({ fields: Object.fromEntries(FIELDS.map((id, i) => [id, i < n ? `Entry ${i + 1}` : ''])) });
const THREATS = { 1: { relevant: true, s: 2 } };
const measure = (id, link) => ({ id, title: `Measure ${id}`, status: 'planned', links: [link] });
const MEASURES = [
  measure('MSR-001', { type: 'euAiActObligation', obligationId: 'deployerHighRisk', requirementKey: 'deployerHighRisk.control.212cfc468683ed28' }),
  measure('MSR-002', { type: 'gdprCheckpoint', flagId: 'vulnerable-data-subjects' }),
  measure('MSR-003', { type: 'threat', threatId: 1 }),
];
const gdpr = (answers) => ({ answers, sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers), comments: {} });
const PART = gdpr({ 'scope-1': 'yes', 'rolle-1': 'controller', 'daten-3': 'yes' });

function assessment({ aiact = {}, check = {}, impact = {}, threats = {}, release = null } = {}) {
  // An empty check starts anew: the runtime keeps the answers given before.
  if (!aiact.answers) restartModernAiActRuntime();
  for (const [key, value] of Object.entries({ aiact, gdpr: check, fria: impact, threats })) replaceState(key, value);
  registerReleaseSummary(() => release && { decisions: { total: 0, open: 0 }, failedReductions: [], release });
}
const RELEASE = { status: 'released', type: 'released', decidedBy: 'A. Example', role: '', decidedAt: '2026-12-20T09:00:00.000Z', nextReview: '2027-06-20' };

/** Text, headings and bytes of a report. */
async function report(kind, lang, options = {}) {
  let log;
  const generate = kind === 'aiact' ? generateAiActReportV3 : generateGdprReportV3;
  const bytes = await generate(lang, { returnBytes: true, now: NOW, fileId: 'a'.repeat(32), measureItems: [], layoutLog: true, onProtocol: (p) => (log = p), ...options });
  return {
    bytes,
    page: (n) => log.layout.texts.filter((t) => t.page === n),
    text: log.layout.texts.map((t) => t.text).join(' ').replace(/\s+/g, ' '),
    chapters: log.heads.filter((h) => h.level === 1 && h.key !== 'legal').map((h) => h.title),
    labels: log.heads.filter((h) => h.level === 1 && h.key !== 'legal').map((h) => h.label),
  };
}
/** Text without the spaces, which the lines of a cell add. */
const joined = (text) => text.replace(/\s/g, '');
/** Titles of the chapters for these ids, with the annex every report has. */
const titles = (kind, ids, lang) => {
  const at = ids.indexOf('approval');
  const list = ids.filter((id) => id !== 'release').map((id) => sectionLabel(kind, id, lang));
  const info = say(lang, 'Dokumentinformationen', 'Document information');
  return at < 0 ? [...list, info] : [...list.slice(0, -1), info, list.at(-1)];
};
/** Every chapter and annex named in the text exists. */
function noDeadReference({ text, labels }, name) {
  const named = [...text.matchAll(/(?:Kapitel|Chapter) \d+|(?:Anhang|Appendix) [A-C]\b/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(named)].filter((x) => !labels.includes(x)), [], name);
}

each('a check that was not used: no chapter, no word about measures, evidence, release or the other check', async (lang) => {
  assessment();
  const ai = await report('aiact', lang);
  assert.deepEqual(ai.chapters, titles('aiact', ['summary', 'scope', 'sources', 'approval'], lang));
  assert.doesNotMatch(ai.text, say(lang, /Maßnahmen-?[Rr]egister|keinen Freigabevermerk|keine Antworten|keine Pflicht|Prüffeststellungen/, /measures? register|no approval record|no answers|no obligation|Review findings/));
  assert.match(ai.text, say(lang, /Einstufung nach der KI-Verordnung ist noch nicht abgeschlossen/, /classification under the AI Act has not been completed/));
  const dp = await report('gdpr', lang, { v2Extras: pdfExtras({}, lang) });
  assert.deepEqual(dp.chapters, titles('gdpr', ['summary', 'scope', 'sources', 'approval'], lang));
  assert.doesNotMatch(dp.text, say(lang, /Maßnahmen-?[Rr]egister|keine Handlungsempfehlungen|keine Prüfpunkte|Doppelregulierung/, /measures? register|no recommended actions|no checkpoints|Dual regulation/));
  for (const r of [ai, dp]) noDeadReference(r, lang);
});

each('used without measures, release and impact assessment: the obligation stays, the rest is not mentioned', async (lang) => {
  assessment({ aiact: CREDIT });
  const { chapters, text } = await report('aiact', lang, { measureItems: MEASURES.slice(2) });
  assert.deepEqual(chapters, titles('aiact', ['summary', 'scope', 'path', 'obligations', 'sources', 'approval'], lang));
  assert.match(text, say(lang, /Grundrechte-Folgenabschätzung ab dem 2\. Dezember 2027 erforderlich/, /Fundamental rights impact assessment required from 2 December 2027/));
  assert.doesNotMatch(text, say(lang, /noch nicht dokumentiert|Maßnahmen-?[Rr]egister|keinen Freigabevermerk|DORA-Governance|nicht in dieser Anwendung|Nachweis noch nicht/, /not yet documented|measures? register|no approval record|DORA governance|not in this application|Evidence not yet/));
});

each('the report writes the chapters that the choice offers, under the same names', async (lang) => {
  assessment({ aiact: CREDIT, check: PART, impact: fria(2), threats: THREATS, release: RELEASE });
  const ai = { measureItems: MEASURES };
  const dp = { measureItems: MEASURES, v2Extras: pdfExtras({ gdpr: PART, euAiAct: CREDIT }, lang) };
  const offered = { aiact: presentAiActSections(lang, ai), gdpr: presentGdprSections(lang, dp) };
  assert.deepEqual(offered.aiact, REPORT_SECTIONS.aiact);
  assert.deepEqual(offered.gdpr, REPORT_SECTIONS.gdpr.filter((id) => id !== 'plausibility'));
  const full = { aiact: await report('aiact', lang, ai), gdpr: await report('gdpr', lang, dp) };
  for (const kind of ['aiact', 'gdpr']) {
    assert.deepEqual(full[kind].chapters, titles(kind, offered[kind], lang));
    assert.doesNotMatch(full[kind].text, say(lang, /Enthaltene Kapitel/, /Chapters included/));
    noDeadReference(full[kind], `${kind} ${lang}`);
  }
  // A part of the entries is not the whole assessment, and the application names no evidence it lacks.
  assert.match(full.aiact.text, say(lang, /2 von 6 Angaben sind dokumentiert/, /2 of 6 entries are documented/));
  assert.doesNotMatch(full.aiact.text, say(lang, /die Angaben sind (?:bereits )?dokumentiert|nicht in dieser Anwendung/, /the entries are (?:already )?documented|not in this application/));
  // The measure leads back to the obligation it is linked to.
  assert.match(full.aiact.text, /Measure MSR-001 .{0,40}Art\. 26/);
  assert.match(full.aiact.text, /A\. Example/);
});

// Alone in German; left out in English, there only the chapters that others refer to.
const REFERRED = { aiact: ['summary', 'path', 'obligations', 'fria', 'measures', 'approval'], gdpr: ['summary', 'dpia', 'answers', 'measures'] };
for (const lang of ['de', 'en'])
  test(`each chapter ${say(lang, 'alone', 'left out')}: a complete document without a reference to the others`, async () => {
    assessment({ aiact: CREDIT, check: PART, impact: fria(6), threats: THREATS, release: RELEASE });
    const options = { measureItems: MEASURES, v2Extras: pdfExtras({ gdpr: PART, euAiAct: CREDIT }, lang) };
    for (const kind of ['aiact', 'gdpr']) {
      const all = (kind === 'aiact' ? presentAiActSections : presentGdprSections)(lang, options);
      for (const id of say(lang, all, REFERRED[kind])) {
        const sections = say(lang, [id], all.filter((x) => x !== id));
        const r = await report(kind, lang, { ...options, sections });
        const name = `${kind}: ${sections.join(' ')}`;
        assert.deepEqual(r.chapters, titles(kind, sections, lang), name);
        noDeadReference(r, name);
        const included = `${say(lang, 'Enthaltene Kapitel', 'Chapters included')} ${sections.map((x) => sectionLabel(kind, x, lang)).join(', ')}`;
        assert.ok(joined(r.text).includes(joined(included)), name);
        assert.equal(/A\. Example/.test(r.text), sections.includes('release'), name);
      }
    }
  });

each('the answers stay complete when the chapter on the DPIA is left out', async (lang) => {
  assessment({ check: PART });
  const options = { v2Extras: pdfExtras({ gdpr: PART }, lang) };
  const both = await report('gdpr', lang, { ...options, sections: ['dpia', 'answers'] });
  const answers = await report('gdpr', lang, { ...options, sections: ['answers'] });
  // Every question on a criterion names it as its legal reference.
  const count = (r) => r.text.split(/WP ?248 C\d(?!:)/).length - 1;
  assert.equal(count(both), 0);
  assert.equal(count(answers), 9);
  assert.doesNotMatch(answers.text, say(lang, /kein zweiter Abdruck/, /not reproduced a second time/));
});

each('an obligation recorded as not applicable is not reported as open, the evidence stands once', async (lang) => {
  const control = (status, evidence) => ({ status, evidence });
  const compliance = { controls: { 'gdpr__GDPR-C-ART06-01': control('fulfilled', 'File 1'), 'gdpr__GDPR-C-ART06-02': control('not-applicable', 'No such processing') } };
  const check = { ...PART, compliance };
  assessment({ check });
  const { text } = await report('gdpr', lang, { v2Extras: pdfExtras({ gdpr: check }, lang), sections: ['roles'] });
  assert.match(text, say(lang, /Erfüllt File 1/, /Fulfilled File 1/));
  assert.match(text, say(lang, /Nicht einschlägig No such processing/, /Not applicable No such processing/));
});

const EVERY_FUNCTION = ['deepfake', 'publicInterestText', 'emotionRecognition', 'interactNaturalPersons', 'syntheticContent'];
const OPEN_ANSWERS = { HR2R: 'unknown', HR8: 'unknown', R4B: 'unknown', R4C: 'unknown' };
const BOTH_ANNEXES = { HR2: ['lifts'], HR4: ['employment', 'essentialCredit'], R4: EVERY_FUNCTION, R5: ['annexIII5bCredit'] };
const COVERS = {
  usual: { HR4: ['employment'] },
  'both annexes': { ...BOTH_ANNEXES, E4: ['additionalDeployerRole'] },
  'legacy system, everything open': { ...BOTH_ANNEXES, ...OPEN_ANSWERS, E4: ['additionalDeployerRole', 'article111LegacyTypeModel'] },
  'Section B only': { HR1: ['motorVehicles'], R4: EVERY_FUNCTION.filter((id) => id !== 'emotionRecognition'), E4: ['additionalDeployerRole'] },
};
const REVIEW = { de: /muss juristisch geprüft werden|rechtlich prüfen/, en: /Legal review is required|Seek legal advice/ };
each('the key statement of the cover consists of whole sentences and keeps the legal review', async (lang) => {
  const name = 'Assistenzsystem für die Vorauswahl von Bewerbungen und die Einsatzplanung im technischen Außendienst mit Sprachausgabe';
  for (const [label, answers] of Object.entries(COVERS)) {
    assessment({ aiact: answerAll(answers), release: RELEASE });
    replaceState('project', { name: label === 'usual' ? 'System' : name });
    const cover = (await report('aiact', lang)).page(1);
    const top = cover.find((x) => /^(Kernaussage|Key finding)$/.test(x.text)).top;
    const end = Math.min(...cover.filter((x) => x.top > top && /^(Kennzahlen|Key figures|Dokument|Document)$/.test(x.text)).map((x) => x.top));
    const text = cover.filter((x) => x.size === 10.5 && x.top >= top - 1 && x.top < end - 1).map((x) => x.text).join(' ').replace(/\s+/g, ' ').trim();
    const at = `${label}, ${lang}: ${text}`;
    assert.match(text, /\.$/, at);
    assert.doesNotMatch(text, /…/, at);
    if (label !== 'usual') assert.match(text, REVIEW[lang], at);
    // The names stand only where they leave room: many groups are counted.
    assert.equal(/Synthetische Inhalte|Synthetic Content/.test(text), false, at);
    // Nothing runs into the footer.
    assert.ok(cover.every((x) => x.bottom < 272 || x.top > 273), at);
  }
  replaceState('project', {});
});

test('the reading guide gives way when the contents fill their page', async () => {
  const roles = ['placeOnMarketAI', 'placeOnMarketGPAI', 'establishedInEU'];
  const functions = ['deepfake', 'publicInterestText', 'emotionRecognition', 'interactNaturalPersons', 'syntheticContent'];
  const aiact = classify({ A0: 'yes', E1: 'provider', HR4: 'essentialCredit', HR5: 'yes', S1: roles, R4: functions });
  assessment({ aiact, impact: fria(6), threats: THREATS });
  const many = (await report('aiact', 'de', { measureItems: MEASURES })).page(2);
  assert.ok(!many.some((t) => /^Lesehilfe/.test(t.text)));
  // The last line of the contents ends above the footer.
  const footer = Math.min(...many.filter((t) => /^Seite 2 von/.test(t.text)).map((t) => t.top));
  assert.ok(many.every((t) => t.bottom < footer || t.top >= footer - 0.5));
  assessment({ aiact: CREDIT });
  assert.ok((await report('aiact', 'de')).page(2).some((t) => /^Lesehilfe/.test(t.text)));
});

test('dual regulation is part of the GDPR report once the AI system is classified', () => {
  const extras = (euAiAct) => pdfExtras({ gdpr: PART, euAiAct }, 'en');
  assert.equal(extras({}).crosswalk, undefined);
  assert.equal(extras(classify({ A0: 'yes', E1: 'deployer' }, 2)).crosswalk, undefined);
  assert.equal(extras(CREDIT).crosswalk.rows.length, 4);
});

test('an answer that was not given is not reported: record of processing, role outside the scope', async () => {
  assessment({ check: PART, aiact: classify({ A0: 'no' }) });
  const options = { v2Extras: pdfExtras({ gdpr: PART }, 'de'), sections: ['ropa'] };
  assert.doesNotMatch((await report('gdpr', 'de', options)).text, /Laut Antwort ist die Verarbeitung/);
  const { text } = await report('aiact', 'de');
  assert.match(text, /Das Ergebnis der Einstufung lautet „Nicht anwendbar“/);
  assert.doesNotMatch(text, /Rolle:|Nicht erfasst/);
});

test('the same state gives the same bytes, with and without a choice', async () => {
  assessment({ aiact: CREDIT, check: PART, impact: fria(6), threats: THREATS, release: RELEASE });
  const v2Extras = pdfExtras({ gdpr: PART, euAiAct: CREDIT }, 'de');
  for (const [kind, sections] of [['aiact', undefined], ['gdpr', ['summary', 'measures']]]) {
    const [a, b] = [await report(kind, 'de', { v2Extras, sections, measureItems: MEASURES }), await report(kind, 'de', { v2Extras, sections, measureItems: MEASURES })];
    assert.ok(Buffer.from(a.bytes).equals(Buffer.from(b.bytes)), kind);
  }
});
