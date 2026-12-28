/**
 * An answer that leaves a fact open makes the EU AI Act classification provisional. The question tree
 * marks such answers; interface, portfolio and reports read the same mark.
 *
 * Usage: node tests/test-aiact-open-facts.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { installInterfaceLoader } from './helpers/interface-dom.mjs';

// The interface modules import catalogue data as plain JSON, as the bundler reads it.
installInterfaceLoader();

const Runtime = await import('../src/core/eu-ai-act-runtime.js');
const { classificationState, openFacts, railStatus } =
  await import('../src/ui-v2/modules/kivo/status-model.js');
const { euClassOf, euOpenFactsOf } = await import('../src/ui-v2/views/portfolio-status.js');
const { generateAiActReportV3 } = await import('../src/export/pdf/v3/aiact.js');
const { buildAiActWorkbook } = await import('../src/export/xlsx/eu-ai-act-workbook.js');
const { createXlsxApi, writeWorkbookBytes } = await import('../src/export/xlsx-lite.js');
const { buildDocxReports } = await import('../src/export/docx-report-build.js');
const { unzip } = await import('../src/export/zip-store.js');
const { pdfPlainText } = await import('./helpers/pdf-plain-bytes.mjs');
const { registerTranslations, setLanguage } = await import('../src/core/i18n.js');
const { default: de } = await import('../src/i18n/de.js');
const { default: en } = await import('../src/i18n/en.js');
registerTranslations('de', de);
registerTranslations('en', en);

const NEUTRAL = {
  A0: 'yes',
  E3: ['placedTogether'],
  HR2R: 'regulatedProduct',
  HR7: 'yes',
  HR8: 'yes',
  HR3: 'notRequired',
  HR5: ['yes'],
  R2A: 'no',
  R4B: 'notObvious',
  R4C: 'exceptionDoesNotApply',
  R4A: 'no',
};
function classify(map) {
  Runtime.restartModernAiActRuntime();
  for (let guard = 0; guard < 60 && Runtime.getModernAiActCurrentQuestion(); guard += 1) {
    const question = Runtime.getModernAiActCurrentQuestion();
    const answer = map[question.id] ?? NEUTRAL[question.id] ?? ['none'];
    if (question.type === 'multi')
      answer.forEach((value) => Runtime.toggleModernAiActOption(value));
    else Runtime.selectModernAiActOption(answer);
    Runtime.nextModernAiActQuestion();
    assert.notEqual(Runtime.getModernAiActCurrentQuestion()?.id, question.id, question.id);
  }
  return structuredClone(Runtime.readModernEuAiActRuntimeState({ includeEmpty: true }));
}
const PROVIDER = { E1: 'provider', S1: ['placeOnMarketAI'] };
const LIFT = { ...PROVIDER, HR2: ['lifts'], HR3: 'unknown' };
const BIAS = { E1: 'deployer', S1: ['establishedInEU'], R2A: 'yes', R2B: ['otherDeployer'] };

test('every answer that settles nothing counts as open, whatever its value is called', () => {
  for (const [map, open] of [
    [LIFT, ['HR3']],
    [{ ...PROVIDER, A0: 'unclear' }, ['A0']],
    [{ ...BIAS, R2C: ['notEstablished'], R2D: ['incomplete'] }, ['R2C', 'R2D']],
    [
      {
        ...BIAS,
        R2C: ['strictlyNecessary', 'noEffectiveAlternative', 'likelyProtectedImpact'],
        R2D: ['incomplete'],
      },
      ['R2D'],
    ],
    // "None of these facts is evidenced" is a definite answer.
    [{ ...PROVIDER, E4: ['none'] }, []],
  ]) {
    const state = classify(map);
    assert.equal(state.completed, true);
    assert.deepEqual(
      openFacts(state.answerPath).map((entry) => entry.questionId),
      open,
    );
    assert.equal(classificationState(state), open.length ? 'open' : 'done');
    assert.equal(railStatus(state).state, open.length ? 'attn' : 'done');
  }
  assert.deepEqual(openFacts(undefined), []);
  assert.deepEqual(openFacts([{ questionId: 'gone', answer: 'unknown' }, null]), []);
});

test('the portfolio counts the open facts of a stored assessment and of an imported one', () => {
  const euAiAct = classify(LIFT);
  assert.equal(euClassOf({ euAiAct }).cls, 'minimal');
  assert.equal(euOpenFactsOf({ euAiAct }), 1);
  assert.equal(euOpenFactsOf({ euAiAct: { answers: euAiAct.answers } }), 1);
  assert.equal(euOpenFactsOf({ euAiAct: classify(PROVIDER) }), 0);
  assert.equal(euOpenFactsOf({}), 0);
});

const NOTE = {
  de: 'Noch nicht bestimmt: Konformitätsbewertung durch Dritte. Das Ergebnis kann sich ändern, sobald diese Angaben vorliegen.',
  en: 'Not yet determined: Third-party conformity assessment. The result can change once these answers are available.',
};

/** Text runs of a PDF in drawing order. */
const pdfText = (bytes) =>
  [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
    .map((match) => match[1].replace(/\\(.)/g, '$1'))
    .join(' ');
const officeText = async (bytes) =>
  (await unzip(bytes))
    .filter((file) => /\.xml$/.test(file.path))
    .map((file) => new TextDecoder().decode(file.data).replace(/<[^>]+>/g, '\n'))
    .join('\n');
const reports = async (lang) => {
  const { workbook } = buildAiActWorkbook(createXlsxApi(() => {}), { lang });
  const [docx] = await buildDocxReports({ modules: ['aiact'], lang });
  return {
    pdf: pdfText(await generateAiActReportV3(lang, { returnBytes: true })),
    word: await officeText(docx.bytes),
    excel: await officeText(writeWorkbookBytes(workbook)),
  };
};
const count = (text, part) => text.split(part).length - 1;

test('reports call the class provisional and name the open fact', async () => {
  classify(LIFT);
  for (const [lang, provisional, tag, none] of [
    ['de', /nach den bisherigen Angaben vorläufig in die/, 'offene Angaben: 1', 'Keine offenen Prüf'],
    ['en', /provisionally falls into the/, 'open answers: 1', 'No open review findings'],
  ]) {
    setLanguage(lang);
    const { pdf, word, excel } = await reports(lang);
    assert.match(pdf, provisional);
    // Cover, summary, open points, status in chapter 2 and in the annex, result in chapter 3.
    assert.equal(count(pdf, NOTE[lang]), 6);
    assert.ok(pdf.includes(tag));
    assert.ok(!pdf.includes(none));
    for (const text of [word, excel]) assert.ok(text.includes(NOTE[lang]));
  }
});

test('reports without an open fact state the class as before', async () => {
  classify(PROVIDER);
  setLanguage('de');
  const { pdf, word, excel } = await reports('de');
  assert.match(pdf, /Als Anbieter fällt das System in die Risikoklasse/);
  assert.ok(pdf.includes('Keine offenen Prüffeststellungen erfasst.'));
  for (const text of [pdf, word, excel]) {
    assert.ok(text.includes('Minimales Risiko'));
    assert.ok(!text.includes('Noch nicht bestimmt:'));
  }
});
