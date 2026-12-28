#!/usr/bin/env node
// Chapters of the reports: what has content is written, a choice only takes away, every chapter has a
// name in both languages, and texts can be read in the other language without changing the interface.
import assert from 'node:assert/strict';
import test from 'node:test';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { getCurrentLanguage, registerTranslations, setLanguage, t, withLanguage } from '../src/core/i18n.js';
import { registerReportChapters, reportChapters } from '../src/export/report-chapters.js';
import {
  OVERSIGHT_SECTIONS,
  REPORT_SECTIONS,
  chosenSectionsText,
  isUsed,
  sectionLabel,
  writtenSections,
} from '../src/export/report-sections.js';

registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });

test('a report writes what has content, a choice only takes away, the order stays', () => {
  const present = ['approval', 'cards', 'summary', 'chains'];
  assert.deepEqual(writtenSections('analysis', present), ['summary', 'cards', 'chains', 'approval']);
  assert.deepEqual(writtenSections('analysis', present, null), ['summary', 'cards', 'chains', 'approval']);
  // A chosen chapter without content is not written, an unknown one neither.
  assert.deepEqual(writtenSections('analysis', present, ['chains', 'decisions', 'x', 'summary']), ['summary', 'chains']);
  assert.deepEqual(writtenSections('gdpr', ['answers'], []), []);
});

test('the document names its chapters only when content was left out', () => {
  const present = ['summary', 'cards', 'chains'];
  assert.equal(chosenSectionsText('analysis', present, null, 'de'), '');
  assert.equal(chosenSectionsText('analysis', present, present, 'de'), '');
  // Leaving out a chapter without content is no choice the reader has to know about.
  assert.equal(chosenSectionsText('analysis', present, [...present, 'review'], 'en'), '');
  assert.equal(chosenSectionsText('analysis', present, ['summary', 'chains'], 'de'), 'Management-Zusammenfassung, Wirkungsketten');
  assert.equal(chosenSectionsText('analysis', present, ['chains'], 'en'), 'Threat chains');
});

test('a check counts as used once its report has more than the frame', () => {
  assert.equal(isUsed(['summary', 'scope', 'release', 'sources', 'approval']), false);
  assert.equal(isUsed(['summary', 'scope', 'answers']), true);
  assert.equal(isUsed([]), false);
});

test('every chapter has its own name in both languages', () => {
  for (const lang of ['de', 'en'])
    for (const [report, ids] of Object.entries(REPORT_SECTIONS)) {
      const names = ids.map((id) => sectionLabel(report, id, lang));
      for (const name of names) assert.doesNotMatch(name, /^(v2|pdf)\./, `${report} ${lang}: ${name}`);
      assert.equal(new Set(names).size, names.length, `${report} ${lang}`);
    }
  for (const id of OVERSIGHT_SECTIONS) assert.ok(REPORT_SECTIONS.analysis.includes(id));
});

test('texts in the other language: only inside the call, also after an error', () => {
  setLanguage('de');
  const key = 'v2.berichte.section.chains';
  assert.equal(withLanguage('en', () => t(key)), 'Threat chains');
  assert.equal(t(key), 'Wirkungsketten');
  assert.throws(() => withLanguage('en', () => { throw new Error('x'); }), /x/);
  assert.equal(getCurrentLanguage(), 'de');
  assert.equal(withLanguage('fr', () => t(key)), 'Wirkungsketten');
});

test('without a reader there are no chapters about decisions, evidence and release', () => {
  assert.deepEqual(reportChapters('de'), []);
  registerReportChapters((lang) => [{ id: 'chains', title: lang }]);
  assert.equal(reportChapters('en')[0].title, 'en');
  assert.equal(reportChapters('fr')[0].title, 'de');
  registerReportChapters(null);
  assert.deepEqual(reportChapters('de'), []);
});
