#!/usr/bin/env node
// Exports run one after the other: report language, document version and drawing context belong to one
// report at a time. A German and an English report started shortly after each other each keep their
// own language, also when the preview of another export starts in between.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { downloads } from './helpers/interface-modules.mjs';
import { pdfPlainText } from './helpers/pdf-plain-bytes.mjs';

// The logo of the build loads in a task of its own, as in the browser: every report waits for it.
globalThis.__RKF_BRAND__ = {
  meta: { id: 'riskfant', appName: 'riskfant', version: '1.0.0' },
  _resolvedLogoPdfSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
};
globalThis.Image = class {
  set src(_) {
    setTimeout(() => this.onerror(), 20);
  }
};

const { registerTranslations } = await import('../src/core/i18n.js');
for (const lang of ['de', 'en'])
  registerTranslations(lang, (await import(`../src/i18n/${lang}.js`)).default);
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { analysisPdf, annexPreview } = await import('../src/ui-v2/lib/real-exports.js');

store.replaceDoc({ ...emptyDoc(), system: { name: 'Queue' }, project: { name: 'Queue' } });

/** Visible strings of a PDF without times, which differ between two runs. */
async function textOf(blob) {
  const plain = pdfPlainText(new Uint8Array(await blob.arrayBuffer()));
  return [...plain.matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)]
    .map((m) => m[1].replace(/\d{1,2}:\d{2}/g, ''))
    .join('\n');
}
async function run(start) {
  downloads.length = 0;
  await start();
  assert.equal(downloads.length, 2, 'two reports');
  return Promise.all(downloads.map(textOf));
}

const [de, en] = await run(async () => {
  await analysisPdf('de');
  await analysisPdf('en');
});
assert.notEqual(de, en);
const started = performance.now();
await analysisPdf('de');
const duration = performance.now() - started;

for (const share of [0, 0.1, 0.25, 0.5, 0.75, 0.9]) {
  const [first, second] = await run(async () => {
    const running = analysisPdf('de');
    await wait(share * duration);
    await Promise.all([running, annexPreview(), analysisPdf('en')]);
  });
  assert.ok(first === de, `German report, second export after ${share} of its duration`);
  assert.ok(second === en, `English report, started after ${share} of the German one`);
}
console.log('Exports run one after the other: ok');
process.exit(0);
