#!/usr/bin/env node
// PDF report on the risk assessment: it writes the chosen chapters that have content, numbers and links
// follow them, long tables stay readable, and parts that were not used are not mentioned.
import assert from 'node:assert/strict';
import test from 'node:test';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations } from '../src/core/i18n.js';
import { replaceState } from '../src/core/state.js';
import { withPanelAxisValue } from '../src/data/risk-model/evaluation.js';
import { ISO_3X3_RISK_MODEL } from '../src/data/risk-models/iso-3x3.js';
import { getActiveRiskModel, setActiveRiskModel } from '../src/data/risk-model/index.js';
import { registerReportChapters } from '../src/export/report-chapters.js';
import { registerReleaseSummary } from '../src/export/release-summary.js';
import { REPORT_SECTIONS, sectionLabel } from '../src/export/report-sections.js';
import { setPdfNowCtx } from '../src/export/pdf/report-shared.js';
import { __ANALYSIS_V3_TEST__, generateAnalysisReportV3, presentAnalysisSections } from '../src/export/pdf/v3/analysis.js';

registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });
const say = (lang, german, english) => (lang === 'de' ? german : english);

const HASH = 'a3f5'.repeat(16);
const columns = (...widths) => widths.map((width, i) => ({ id: `c${i}`, label: `Column ${i}`, width }));
const chapter = (id, title, tables, extra = {}) => ({ id, title, lead: ['A sentence.'], facts: [], tables, ...extra });
const CHAPTERS = [
  chapter('decisions', 'Decisions', [{ id: 'current', title: '', columns: columns(40, 60), rows: [['#10 Indirect prompt injection', 'Accepted until 27.06.2027']] }]),
  chapter('evidence', 'Evidence', [{ id: 'current', title: '', columns: columns(26, 16, 58), rows: Array.from({ length: 37 }, (_, i) => [`MSR-0${10 + i} Measure`, '27.12.2027', `https://example.org/${'long/'.repeat(12)}\nSHA-256: ${HASH}`]) }]),
  chapter('chains', 'Threat chains', [{ id: 'relations', title: 'Relations', columns: columns(25, 15, 25, 35), rows: Array.from({ length: 150 }, (_, i) => [`#${(i % 12) + 1} Threat`, 'Medium link', '#10 Other threat', 'A reason that runs over more than one line of the narrow column.']) }]),
  chapter('release', 'Release', [], { facts: [{ label: 'Decision', value: 'Released' }] }),
  chapter('review', 'Reviews', [{ id: 'points', title: 'Points', columns: columns(50, 50), rows: [['#99 Threat without a card', 'Open']] }]),
];
const RELEASE = { decisions: { total: 2, open: 0 }, failedReductions: [], release: { status: 'released', type: 'released', decidedBy: 'A. Example', role: '', decidedAt: '2026-12-27T09:00:00.000Z', nextReview: '2027-06-27' } };

/** Rated threats: { number: [s, inherent lto, inherent vf, residual lto, residual vf] }, false: not relevant. */
function threats(rated) {
  const out = {};
  for (const [no, values] of Object.entries(rated)) {
    out[no] = { relevant: values !== false };
    if (!values) continue;
    const axes = [['inherent', 's'], ['inherent', 'lto'], ['inherent', 'vf'], ['residual', 'lto'], ['residual', 'vf']];
    axes.forEach(([panel, axis], i) => {
      if (values[i] != null) out[no] = withPanelAxisValue(out[no], panel, axis, values[i]);
    });
  }
  return out;
}
const measure = (n, links = [n]) => ({ id: `MSR-0${10 + n}`, title: `Measure ${n}`, status: 'implemented', links: links.map((threatId) => ({ type: 'threat', threatId })), createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z' });
const RATED = threats({ 10: [3, 4, 4, 3, 3], 9: [3, 4, 3, 3, 3], 1: [1, 1, 1, 1, 1], 2: false });
const NOW = new Date('2026-12-27T10:00:00Z');
setPdfNowCtx(NOW);

function use({ rated = RATED, chapters = [], release = null } = {}) {
  replaceState('threats', rated);
  registerReportChapters(() => chapters);
  registerReleaseSummary(() => release);
}
async function report(options = {}, lang = 'en') {
  let protocol;
  const bytes = await generateAnalysisReportV3(lang, { returnBytes: true, now: NOW, fileId: '0'.repeat(32), measureItems: [], layoutLog: true, onProtocol: (p) => (protocol = p), ...options });
  const { texts } = protocol.layout;
  const heads = protocol.heads.filter((h) => h.level === 1);
  return { bytes, protocol, heads, texts, text: texts.map((x) => x.text).join(' ') };
}
/** Every page has content, no text leaves the page, the contents take one page, numbers have no gap. */
function wellFormed({ protocol, heads, texts }, label) {
  const pages = Math.max(...texts.map((x) => x.page));
  for (let page = 1; page <= pages; page += 1)
    assert.ok(texts.filter((x) => x.page === page && x.top > 20 && x.bottom < 278).length > 1, `${label}: page ${page} is empty`);
  for (const x of texts) assert.ok(x.rotated || (x.x0 > 17 && x.x1 < 193 && x.top > 5 && x.bottom < 292), `${label}: "${x.text}" leaves page ${x.page}`);
  const numbers = heads.filter((h) => h.number).map((h) => h.number);
  assert.deepEqual(numbers, numbers.map((_, i) => String(i + 1)), label);
  const letters = heads.filter((h) => h.appendix).map((h) => h.label.at(-1));
  assert.deepEqual(letters, letters.map((_, i) => String.fromCharCode(65 + i)), label);
  assert.ok(heads.every((h) => h.page > 2), `${label}: contents on one page`);
  assert.ok(protocol.links.every((l) => l.url || l.toPage), label);
}

const ALL = ['summary', 'scope', 'register', 'cards', 'measures', 'decisions', 'evidence', 'chains', 'release', 'review', 'notRelevant', 'open', 'norms', 'approval'];
const KEY = { notRelevant: 'app-notrelevant', open: 'app-open', norms: 'app-norms', approval: 'app-approval' };
const written = ({ heads }) => heads.map((h) => h.key).filter((key) => !['app-docinfo', 'legal'].includes(key));
const keys = (ids) => ids.map((id) => KEY[id] || `ch-${id}`);

test('everything there is, in the order of the report, with links into it', async () => {
  use({ chapters: CHAPTERS, release: RELEASE });
  const measureItems = [measure(1), measure(9), measure(10)];
  assert.deepEqual(presentAnalysisSections('en', { measureItems }), ALL);
  assert.deepEqual(ALL, REPORT_SECTIONS.analysis.filter((id) => id !== 'compare'));
  let last;
  for (const lang of ['de', 'en']) {
    const full = (last = await report({ measureItems }, lang));
    wellFormed(full, lang);
    assert.deepEqual(written(full), keys(ALL));
    assert.ok(!full.text.includes(say(lang, 'Enthaltene Kapitel', 'Chapters included')));
    // The cover names the chapter of the release; tables lead to the assessment and to the measure.
    assert.match(full.text, say(lang, /Einzelheiten stehen in Kapitel\s9\./, /Chapter\s9 contains the details\./));
    const from = (key) => full.protocol.links.filter((l) => l.pair?.a === key).map((l) => l.key);
    assert.deepEqual(from('ch-decisions'), ['card:10']);
    assert.ok(from('ch-evidence').includes('msr:MSR-019') && !from('ch-evidence').includes('msr:MSR-012'));
    assert.deepEqual(from('ch-review'), []);
    // Long values are complete, the head of a table is repeated on every page.
    assert.equal(full.text.replace(/[\s-]/g, '').split(HASH).length - 1, 37);
    const chains = full.heads.find((h) => h.key === 'ch-chains').page;
    const release = full.heads.find((h) => h.key === 'ch-release').page;
    for (let page = chains; page < release; page += 1) assert.ok(full.texts.some((x) => x.page === page && x.text === 'Column 3'), `page ${page}`);
  }
  assert.deepEqual((await report({ measureItems })).bytes, last.bytes);
});

test('a choice leaves no reference to a chapter that is not there', async () => {
  use({ chapters: CHAPTERS.map((c) => ({ ...c, tables: c.tables.map((x) => ({ ...x, rows: x.rows.slice(0, 4) })) })), release: RELEASE });
  const measureItems = [measure(1), measure(9), measure(10)];
  // What a report says about a chapter elsewhere.
  const mentions = { scope: /answers in chapter/, register: /risk register/i, cards: /detail column/, measures: /measure register|In register/i, decisions: /Decisions needed|decided and/, release: /Released, decided/, open: /listed in Appendix/, norms: /references in Appendix/ };
  for (const sections of [['approval'], ['chains'], ['register', 'norms'], ['summary', 'cards'], ['measures', 'open'], ['scope', 'decisions', 'evidence', 'release', 'review'], []]) {
    const label = sections.join('+');
    const chosen = await report({ measureItems, sections });
    wellFormed(chosen, label);
    assert.deepEqual(written(chosen), keys(ALL.filter((id) => sections.includes(id))));
    if (sections.length) assert.ok(chosen.text.includes(`Chapters included ${sectionLabel('analysis', sections[0], 'en').split(' ')[0]}`), label);
    for (const [other, words] of Object.entries(mentions)) if (!sections.includes(other)) assert.doesNotMatch(chosen.text, words, `${label} mentions ${other}`);
  }
  // Nothing is written that has no content, whatever was chosen.
  use();
  assert.deepEqual(written(await report({ sections: ['decisions', 'measures', 'scope'] })), ['ch-scope']);
});

const UNUSED = {
  de: /Entscheidungsbedarf|davon \d+ entschieden|erfordern eine Entscheidung|formal akzeptieren|Freigabe\b(?!$)|Nachweis der|Wirksamkeit|Maßnahmenregister|ohne Maßnahme|keine Maßnahme|Keine Maßnahme|noch nicht dokumentiert|geplante Maßnahmen|Maßnahmenbeleg|Zertifizierung|Verantwortlich|keine Angabe/,
  en: /Decisions needed|\d+ decided|require a decision|formally accept|effectiveness|measure register|without mitigation|[Nn]o mitigation|not yet documented|planned mitigations|mitigation evidence|Certification|Owner|not specified/,
};
test('parts that were not used are not mentioned', async () => {
  for (const lang of ['de', 'en']) {
    use();
    // Without the pages of the assessments (texts of the catalog) and the form.
    const text = ({ heads, texts }) => {
      const end = Math.min(...heads.filter((h) => ['ch-cards', 'app-approval'].includes(h.key)).map((h) => h.page));
      return texts.filter((x) => x.page < end).map((x) => x.text).join(' ');
    };
    const rated = await report({ sections: ALL.filter((id) => id !== 'approval') }, lang);
    wellFormed(rated, lang);
    assert.doesNotMatch(text(rated), UNUSED[lang]);
    assert.ok(rated.text.includes(say(lang, 'Empfehlungen aus dem Katalog', 'Recommendations from the catalog')));
    assert.doesNotMatch(rated.text, say(lang, /noch nicht dokumentiert|Keine Maßnahme/, /not yet documented|No mitigations/));

    if (lang === 'en') continue;
    // An assessment without a decision on any threat: two chapters and the form.
    use({ rated: {} });
    const empty = await report({}, lang);
    wellFormed(empty, 'empty');
    assert.deepEqual(written(empty), keys(['summary', 'scope', 'approval']));
    assert.doesNotMatch(text(empty), UNUSED[lang]);

    // A relevant threat without a rating: no columns and figures of ratings.
    use({ rated: { 10: { relevant: true } } });
    const unrated = await report({}, lang);
    wellFormed(unrated, 'unrated');
    assert.doesNotMatch(text(unrated), /Durchschnitt|Risikomatrix/);

    // Only the inherent risk: order, figure and matrix of the rating that is there.
    use({ rated: threats({ 1: [1, 1, 1], 9: [3, 4, 4], 10: [3, 2, 2], ...Object.fromEntries(Array.from({ length: 79 }, (_, i) => i + 1).filter((n) => ![1, 9, 10].includes(n)).map((n) => [n, false])) }) });
    const inherent = await report({}, lang);
    wellFormed(inherent, 'inherent');
    assert.ok(inherent.text.includes('Relevante Bedrohungen, absteigend nach inhärentem Risiko.'));
    assert.deepEqual(inherent.protocol.heads.filter((h) => h.card).map((h) => h.key), ['card:9', 'card:10', 'card:1']);
    assert.doesNotMatch(text(inherent), /Restrisiko \(mit/);
    // The open assessments are named once on the cover and once in the summary.
    assert.equal(text(inherent).match(/Bewertung offen/g).length, 2);
  }
});

test('measures without a link are written, a column without a value is not', async () => {
  use();
  const measureItems = [measure(1, []), measure(2, [])];
  assert.ok(presentAnalysisSections('en', { measureItems }).includes('measures'));
  const unlinked = await report({ measureItems });
  wellFormed(unlinked, 'unlinked');
  for (const text of ['Measure 1', 'Measure 2']) assert.ok(unlinked.text.includes(text), text);
  const heads = unlinked.texts.map((x) => x.text);
  assert.ok(!heads.includes('In register') && !heads.includes('Due date'));
  const dated = await report({ measureItems: [{ ...measure(1), dueDate: '2027-01-31' }, measure(9, [2])], sections: ['measures'] });
  for (const text of ['Due date', 'Threat', '#1']) assert.ok(dated.texts.some((x) => x.text === text), text);
});

test('a planned measure names owner and date, the recommendations of an own threat stand next to it', async () => {
  const item = { text: 'Second reviewer', owner: 'Head of Finance', dueDate: '2027-01-31' };
  use({ rated: { ...RATED, 10: { ...RATED[10], plannedItems: [item, { text: 'Daily limit' }] } } });
  for (const [lang, details] of [['de', 'Verantwortliche Person: Head of Finance, Termin: 31. Januar 2027)'], ['en', 'Owner: Head of Finance, Due date: 31 January 2027)']]) {
    const { text } = await report({ sections: ['cards'] }, lang);
    assert.ok(text.includes(`Second reviewer (`) && text.replace(/\s+/g, ' ').includes(details), text.match(/Second reviewer.{0,120}/)?.[0]);
    assert.match(text, /Daily limit(?! \()/);
  }
  const lists = (record) => __ANALYSIS_V3_TEST__.cardMitigations(record, 'en').map((x) => x.items);
  const recommended = ['A', 'B', 'C', 'D', 'E'];
  assert.deepEqual(lists({ plannedTexts: ['P'], recommended, custom: true }), [['P'], recommended]);
  assert.deepEqual(lists({ plannedTexts: ['P'], recommended, custom: false }), [['P']]);
  assert.deepEqual(lists({ plannedTexts: [], recommended, custom: false }), [recommended.slice(0, 4)]);
  assert.deepEqual(lists({ plannedTexts: [], recommended: [], custom: false }), []);
});

test('all 79 threats and a 3x3 matrix model', async () => {
  use({ rated: threats(Object.fromEntries(Array.from({ length: 79 }, (_, i) => [i + 1, [i % 4, i % 5, (i * 3) % 5, i % 3, i % 4]]))), chapters: CHAPTERS, release: RELEASE });
  wellFormed(await report({}, 'de'), '79');
  const before = getActiveRiskModel();
  setActiveRiskModel(ISO_3X3_RISK_MODEL);
  try {
    const rated = {};
    for (const [no, likelihood, impact] of [[1, 1, 1], [9, 3, 3], [10, 2, 2]]) {
      rated[no] = { relevant: true };
      for (const panel of ['inherent', 'residual'])
        for (const [axis, value] of [['likelihood', likelihood], ['impact', impact]]) rated[no] = withPanelAxisValue(rated[no], panel, axis, value);
    }
    use({ rated });
    const matrix = await report({});
    wellFormed(matrix, '3x3');
    assert.deepEqual(matrix.protocol.heads.filter((h) => h.card).map((h) => h.key), ['card:9', 'card:10', 'card:1']);
  } finally {
    setActiveRiskModel(before);
  }
});
