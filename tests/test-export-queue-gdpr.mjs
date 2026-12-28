#!/usr/bin/env node
// Two GDPR reports that wait behind another export each keep their own obligations and notes.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { downloads } from './helpers/interface-modules.mjs';
import { COMPLETE } from './helpers/gdpr-answers.mjs';
import { pdfPlainText } from './helpers/pdf-plain-bytes.mjs';

const { registerTranslations } = await import('../src/core/i18n.js');
for (const lang of ['de', 'en'])
  registerTranslations(lang, (await import(`../src/i18n/${lang}.js`)).default);
const { gdprSectionAnswersFromFlatAnswers } = await import('../src/core/dsgvo-state.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { registerDsgvoExports } = await import('../src/ui-v2/modules/dsgvo/exports.js');
const { exclusiveExport } = await import('../src/ui-v2/lib/app-state-bridge.js');

store.replaceDoc({
  ...emptyDoc(),
  system: { name: 'Queue' },
  project: { name: 'Queue' },
  gdpr: {
    sectionAnswers: gdprSectionAnswersFromFlatAnswers(COMPLETE),
    answers: COMPLETE,
    comments: {},
  },
});
registerDsgvoExports();
const [de, en] = registry.exports.find((card) => card.id === 'dsgvo-pdf').actions;
const running = exclusiveExport(() => wait(300));
for (const action of [de, en]) action.run({ store, toast() {} });
await running;
for (let i = 0; i < 100 && downloads.length < 2; i += 1) await wait(100);
assert.equal(downloads.length, 2, 'two reports');
const [first, second] = await Promise.all(
  downloads.map(async (blob) => pdfPlainText(new Uint8Array(await blob.arrayBuffer()))),
);
const GERMAN = /Pflichtenstand nach Rolle/;
const ENGLISH = /Obligations by role/;
assert.ok(GERMAN.test(first) && !ENGLISH.test(first), 'German report with its own obligations');
assert.ok(ENGLISH.test(second) && !GERMAN.test(second), 'English report with its own obligations');
console.log('Waiting GDPR reports keep their own obligations: ok');
process.exit(0);
