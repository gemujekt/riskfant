/**
 * Text of the EU AI Act PDF report: a type that was placed on the market before Chapter III applies
 * falls under the transition rule of Art. 111(2) throughout the report, and the measure register
 * names the obligation group each measure belongs to.
 *
 * Usage: node --test tests/test-aiact-pdf-report.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { registerTranslations } from '../src/core/i18n.js';
import { collectMeasureExportSnapshot } from '../src/export/measure-export-snapshot.js';
import { generateAiActReportV3 } from '../src/export/pdf/v3/aiact.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { classify } from './helpers/ai-act-answers.mjs';
import { pdfPlainText } from './helpers/pdf-plain-bytes.mjs';

// Before the start dates of Chapter III, on whatever day the test runs.
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T10:00:00Z') });
registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });

/** Printed text of the report in drawing order, lines joined by a space. */
async function reportText(lang, options = {}) {
  const bytes = await generateAiActReportV3(lang, {
    returnBytes: true,
    now: new Date(),
    measureItems: [],
    ...options,
  });
  return [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\()])*)\) Tj/g)]
    .map(([, line]) => line.replace(/\\(.)/g, '$1'))
    .join(' ')
    .replace(/\s+/g, ' ');
}

test('a type placed on the market before Chapter III applies follows Art. 111(2)', async () => {
  for (const [map, dayDe, dayEn] of [
    [{ HR4: ['employment'] }, '2. Dezember 2027', '2 December 2027'],
    [{ HR2: ['lifts'] }, '2. August 2028', '2 August 2028'],
    [
      { E1: 'deployer', HR4: ['essentialCredit'], R5: ['annexIII5bCredit'] },
      '2. Dezember 2027',
      '2 December 2027',
    ],
  ]) {
    classify({ ...map, E4: ['article111LegacyTypeModel'] });
    const german = await reportText('de');
    // The cover states the rule in full, chapter 3 repeats it with the facts behind it.
    const cover = german.slice(0, german.indexOf('Kennzahlen'));
    assert.match(cover, new RegExp(`wenn die Konzeption ab dem ${dayDe} erheblich verändert`));
    // Art. 111(2), second sentence, names providers and deployers only.
    assert.match(cover, /müssen Anbieter und Betreiber .* bis zum 2\. August 2030 erfüllen/);
    assert.match(german, new RegExp(`Kapitels III \\(${dayDe}\\) in Verkehr gebracht`));
    assert.match(german, /in jedem Fall bis zum 2\. August 2030/);
    for (const wrong of [
      `Ab dem ${dayDe} g`,
      `gelten ab dem ${dayDe}`,
      `gilt ab ${dayDe}`,
      `geltend ab ${dayDe}`,
      `ab dem ${dayDe} erforderlich`,
      `gilt für dieses System ab dem ${dayDe}`,
      `Einstufung ab dem ${dayDe}`,
      `Nächste Frist am ${dayDe}`,
      `${dayDe} Nächste Frist`,
      `Offen ${dayDe}`,
      `erfüllt ${dayDe}`,
    ]) {
      assert.ok(!german.includes(wrong), wrong);
    }
    const english = await reportText('en');
    assert.match(english, new RegExp(`only if the design is significantly changed from ${dayEn}`));
    assert.match(english, /in any case meet the requirements by 2 August 2030/);
    assert.ok(!english.includes(`From ${dayEn}, `));
    assert.ok(!english.includes(`apply from ${dayEn}`));
  }
});

test('without the transition rule the report keeps the start date', async () => {
  for (const E4 of [['none'], ['article111LegacyTypeModel', 'significantDesignChange']]) {
    classify({ HR4: ['employment'], E4 });
    const german = await reportText('de');
    assert.match(german, /Ab dem 2\. Dezember 2027 gilt die Pflichtgruppe Anbieterpflichten/);
    assert.match(german, /gelten ab dem 2\. Dezember 2027/);
    assert.match(german, /Nächste Frist am 2\. Dezember 2027/);
    assert.doesNotMatch(german, /in jedem Fall bis zum 2\. August 2030/);
  }
});

test('the measure register names the obligation group of each measure', async () => {
  classify({ HR4: ['employment'] });
  const measureItems = [
    {
      id: 'MSR-001',
      title: 'Risikomanagement einrichten',
      status: 'open',
      links: [
        { type: 'euAiActObligation', obligationId: 'providerHighRisk' },
        { type: 'euAiActObligation', obligationId: 'aiLiteracy' },
      ],
    },
  ];
  // Single export, and the frozen snapshot an evidence bundle hands over.
  const measureSnapshot = await collectMeasureExportSnapshot({
    items: measureItems,
    asOf: '2026-12-26',
  });
  for (const options of [{ measureItems }, { measureItems: undefined, measureSnapshot }]) {
    const german = await reportText('de', options);
    const start = german.search(/Die Spalte \S*Bezug/);
    assert.ok(start > 0, 'the register names the column that leads back to the obligation group');
    assert.match(german.slice(start, start + 700), /MSR-001.*Art\. 4 Art\. 16|MSR-001.*Art\. 16 Art\. 4/);
    assert.match(german, /Verknüpfte Maßnahmen: MSR-001/);
  }
});
