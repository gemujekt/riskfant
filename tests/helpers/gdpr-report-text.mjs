/**
 * tests/helpers/gdpr-report-text.mjs
 *
 * Text of the GDPR report (PDF) for a set of answers, generated without a browser: the interface
 * hands over its additions as in the application, the drawn strings are read from the bytes.
 */
import assert from 'node:assert/strict';
import { registerTranslations } from '../../src/core/i18n.js';
import { gdprSectionAnswersFromFlatAnswers } from '../../src/core/dsgvo-state.js';
import { replaceState } from '../../src/core/state.js';
import { generateGdprReportV3 } from '../../src/export/pdf/v3/gdpr.js';
import de from '../../src/i18n/de.js';
import en from '../../src/i18n/en.js';
import { pdfExtras } from '../../src/ui-v2/modules/dsgvo/engine.js';
import { pdfPlainText } from './pdf-plain-bytes.mjs';

registerTranslations('de', de);
registerTranslations('en', en);

const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '', f: '' };
const unescapePdf = (text) =>
  text.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, code) =>
    /^[0-7]/.test(code) ? String.fromCharCode(parseInt(code, 8)) : (ESCAPES[code] ?? code),
  );

/** @returns {Promise<string>} drawn text in reading order, single spaces */
export async function gdprReportText(answers, lang = 'de', { compliance } = {}) {
  const gdpr = {
    sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
    answers,
    comments: {},
    ...(compliance ? { compliance } : {}),
  };
  replaceState('gdpr', gdpr);
  const bytes = await generateGdprReportV3(lang, {
    returnBytes: true,
    v2Extras: pdfExtras({ gdpr }, lang),
    now: new Date('2026-12-26T10:00:00Z'),
  });
  return [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)]
    .map((match) => unescapePdf(match[1]))
    .join(' ')
    .replace(/\s+/g, ' ');
}

/** Checks the text without printing the whole report when it fails. */
export function assertReport(text, { has = [], not = [] }) {
  for (const pattern of has) assert.ok(pattern.test(text), `the report states ${pattern}`);
  for (const pattern of not) assert.ok(!pattern.test(text), `the report does not state ${pattern}`);
}
