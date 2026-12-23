// Head line of the portfolio: it always counts all, completed and active assessments and names an
// older catalogue version only when at least one assessment has one.
import assert from 'node:assert/strict';
import { portfolioSummary } from '../src/ui-v2/lib/portfolio-summary.js';
import VIEWS_MESSAGES from '../src/i18n/ui-v2/views.js';

const translator = (lang) => (key, params) =>
  VIEWS_MESSAGES[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
const row = (state, catalog = 'aktuell') => ({ state, catalog });

const cases = [
  [[], '0 Assessments, 0 abgeschlossen, 0 in Bearbeitung', '0 assessments, 0 completed, 0 in progress'],
  [[row('open')], '1 Assessment, 0 abgeschlossen, 0 in Bearbeitung', '1 assessment, 0 completed, 0 in progress'],
  [
    [row('active', 'veraltet')],
    '1 Assessment, 0 abgeschlossen, 1 in Bearbeitung, 1 mit älterem Katalogstand',
    '1 assessment, 0 completed, 1 in progress, 1 with an older catalog version',
  ],
  [
    [row('complete'), row('active')],
    '2 Assessments, 1 abgeschlossen, 1 in Bearbeitung',
    '2 assessments, 1 completed, 1 in progress',
  ],
  [
    [row('complete', 'veraltet'), row('active', 'veraltet'), row('active')],
    '3 Assessments, 1 abgeschlossen, 2 in Bearbeitung, 2 mit älterem Katalogstand',
    '3 assessments, 1 completed, 2 in progress, 2 with an older catalog version',
  ],
];
for (const [rows, de, en] of cases) {
  assert.equal(portfolioSummary(rows, translator('de')), de);
  assert.equal(portfolioSummary(rows, translator('en')), en);
}
console.log('portfolio summary: ok');
