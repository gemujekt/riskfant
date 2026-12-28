#!/usr/bin/env node
// Every export of the open assessment names its version: OSCAL and Annex IV, the GDPR workbook and the
// field-mapped export take it from the document of the interface. A file of another assessment never
// carries the version of the open one.
import assert from 'node:assert/strict';
import { downloads } from './helpers/interface-modules.mjs';

const { registerTranslations } = await import('../src/core/i18n.js');
for (const lang of ['de', 'en'])
  registerTranslations(lang, (await import(`../src/i18n/${lang}.js`)).default);
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { annexBuild, gdprXlsx } = await import('../src/ui-v2/lib/real-exports.js');
const { exportCsv } = await import('../src/ui-v2/modules/risiko/realexport.js');
const { buildExportMeta } = await import('../src/export/mapping-profile-run.js');
const { resolveDocumentVersionLabel } = await import('../src/export/utils.js');
const { unzip } = await import('../src/export/zip-store.js');

store.replaceDoc({
  ...emptyDoc(),
  system: { name: 'Version' },
  project: { name: 'Version' },
  versioning: { major: 2, minor: 0, current: 'v2.0', history: [] },
  docVersion: 'v2.0',
});

const texts = async (job) => {
  downloads.length = 0;
  const result = await job();
  if (!downloads.length) return JSON.stringify(result);
  const bytes = new Uint8Array(await downloads[0].arrayBuffer());
  if (bytes[0] !== 0x50) return new TextDecoder().decode(bytes);
  return (await unzip(bytes)).map((f) => new TextDecoder().decode(f.data)).join('\n');
};

for (const format of ['annex-iv', 'oscal'])
  assert.match(await texts(() => annexBuild(format)), /v2\.0/, format);
assert.doesNotMatch(await texts(() => annexBuild('oscal')), /"version":\s*"1\.0"/, 'OSCAL 1.0');
assert.match(await texts(gdprXlsx), /v2\.0/, 'GDPR workbook');
assert.match(await texts(exportCsv), /v2\.0/, 'threat CSV');
for (const moduleName of ['euAiAct', 'measures'])
  assert.equal(buildExportMeta({ now: new Date(), lang: 'de', moduleName }).documentVersion, 'v2.0');

assert.equal(resolveDocumentVersionLabel({ system: { name: 'Other' } }, ''), '');
assert.equal(resolveDocumentVersionLabel({ docVersion: 'v3.1' }, ''), 'v3.1');
console.log('Version of the assessment in every export: ok');
process.exit(0);
