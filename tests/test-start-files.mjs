#!/usr/bin/env node
// One entry for every file: the content decides which dialog opens it, never the file name. A file that
// no dialog opens gets a reason the interface explains.
// Run: node tests/test-start-files.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { START_FILE_MAX_BYTES, recognizeFile } from '../src/ui-v2/modules/start/recognize.js';
import start from '../src/i18n/ui-v2/start.js';

const file = (value, name = 'data.json') => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return { name, size: text.length, text };
};
const opens = (value, name) => recognizeFile(file(value, name)).opens;
const reason = (value, name) => {
  const r = recognizeFile(file(value, name));
  assert.equal(r.opens, null, `${name || 'file'} opens nothing`);
  return r.reason;
};

const project = readFileSync(new URL('../src/data/examples/rechnungsagent.de.json', import.meta.url), 'utf8');
assert.equal(opens(project), 'project');
assert.equal(opens(`\uFEFF${project}`, 'renamed.txt'), 'project', 'byte order mark and foreign name');
assert.equal(opens({ exportType: 'riskfant-assessment-package' }), 'package');
assert.equal(opens({ format: 'riskfant.assessment-package.manifest.v1' }), 'package');
assert.equal(opens({ exportType: 'riskfant-assessment-vault' }), 'package', 'an encrypted file opens in the same dialog');
assert.equal(opens({ exportType: 'riskfant-combined-assessment' }), 'combined');
assert.equal(opens({ format: 'riskfant-assessment-backup' }), 'restore');
assert.equal(opens({ format: 'riskfant.offline-repository-recovery.v1' }), 'restore');
assert.equal(opens({ schemaVersion: 1, checksum: 'x', project: {}, snapshot: {} }), 'restore', 'project export of the portfolio');
assert.equal(opens({ format: 'riskfant-proposals' }), 'proposals');
assert.deepEqual(
  recognizeFile({ ...file({ format: 'riskfant-proposals' }), proposalsAvailable: false }),
  { opens: null, reason: 'proposalsModel', kind: 'ai-proposals' },
);

// Files of the application that belong elsewhere name their kind; the interface says where they go.
for (const [value, kind] of [
  [{ exportType: 'eu-ai-act-state' }, 'eu-ai-act-state'],
  [{ exportType: 'dsgvo-state' }, 'gdpr-state'],
  [{ threats: [{ id: 'T-001', name: 'x' }] }, 'threat-catalog'],
  [{ bomFormat: 'CycloneDX' }, 'sbom'],
])
  assert.deepEqual(recognizeFile(file(value)), { opens: null, reason: 'elsewhere', kind });
assert.equal(reason({ exportType: 'rkf-assessment-vault-private-key' }), 'key');
assert.equal(reason({ schemaVersion: 'riskfant.customization-profile.v1' }), 'profile');

// Foreign, damaged and unsuitable content
assert.equal(reason({ hello: 'world' }), 'unknown');
assert.equal(reason('[1, 2, 3]'), 'unknown');
assert.equal(reason('null'), 'unknown');
assert.equal(reason('"text"'), 'unknown');
assert.equal(reason(''), 'empty');
assert.equal(reason('  \n '), 'empty');
assert.equal(reason(project.slice(0, -200), 'project.ai-risk-project.json'), 'damaged');
assert.equal(reason('{"exportType":'), 'damaged');
assert.equal(reason('%PDF-1.7 …', 'report.pdf'), 'report');
assert.equal(reason('PK\u0003\u0004', 'Bericht.XLSX'), 'report');
assert.equal(reason('PK\u0003\u0004', 'evidence.zip'), 'archive');
assert.equal(reason('a;b;c', 'measures.csv'), 'report');
assert.equal(recognizeFile({ name: 'big.json', size: START_FILE_MAX_BYTES + 1, text: null }).reason, 'tooLarge');
assert.equal(recognizeFile({ name: 'gone.json', size: 10, text: null }).reason, 'readFailed');
assert.equal(recognizeFile({}).reason, 'readFailed');

// Every reason has a text in both languages.
for (const key of ['proposalsModel', 'key', 'profile', 'unknown', 'empty', 'damaged', 'report', 'archive', 'tooLarge', 'readFailed', 'several'])
  for (const lang of ['de', 'en']) assert.ok(start[lang][`v2.start.file.${key}`], `${lang}: v2.start.file.${key}`);
console.log('Start view, files: ok');
