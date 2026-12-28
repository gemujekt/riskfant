#!/usr/bin/env node
// The check of an evidence package accepts exactly the exported files: additional, duplicate and unsafe
// members fail, a decompression bomb is refused early, genuine packages (also signed or repacked) pass.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { registerTranslations, setLanguage } from '../src/core/i18n.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import {
  assembleBundle,
  EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS,
  renderReadme,
  verifyBundleArchive,
} from '../src/export/evidence-bundle.js';
import { crc32, unzip, zipStored } from '../src/export/zip-store.js';
import { verifyResultToast } from '../src/steps/step5-evidence-bundle-actions.js';

registerTranslations('de', de);
registerTranslations('en', en);
const enc = new TextEncoder();
const hash = `sha256:${'a'.repeat(64)}`;
const riskModel = { id: 'r', schemaVersion: '1', canonicalHash: hash };
const state = {
  generator: { version: '1.0.0' },
  contentVersion: { catalog: { id: 'c', version: '1' }, fingerprint: 'f', sources: 's' },
  riskModel,
};
const STATE = 'data/assessment-state.json';
const build = (signer, { paths = EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS, contents = null } = {}) =>
  assembleBundle({
    contents,
    contentFiles: paths.map((path) => ({
      path,
      role: path.startsWith('data') ? 'data' : 'report',
      format: 'x',
      bytes: enc.encode(path.startsWith('data') ? JSON.stringify(state) : `orig ${path}`),
    })),
    createdAt: '2026-12-22T00:00:00Z',
    signer,
    provenanceCtx: {
      app: { version: '1.0.0' },
      brand: { id: 'riskfant' },
      catalog: { id: 'c', version: '1', hash },
      riskModel,
      content: { fingerprint: 'f', sources: 's' },
    },
  });
const members = (bundle) => bundle.files.map((f) => ({ path: f.path, data: f.bytes }));
/** Foreign tools write paths our own writer refuses; the test puts them in place afterwards. */
const archiveOf = (entries) => {
  const marked = entries.map((e, i) => ({ ...e, path: e.raw ? `${i}`.padEnd(e.path.length, '~') : e.path }));
  let bytes = Buffer.from(zipStored(marked)).toString('latin1');
  entries.forEach((e, i) => {
    if (e.raw) bytes = bytes.replaceAll(marked[i].path, e.path);
  });
  return new Uint8Array(Buffer.from(bytes, 'latin1'));
};
const verify = (entries, opts) => verifyBundleArchive(archiveOf(entries), opts);

const bundle = await build();
const files = members(bundle);
const good = await verify(files);
assert.equal(good.ok, true);
assert.equal(good.bundleHash, bundle.bundleHash);

// Repacked by an operating system: one folder around it, metadata files.
const repacked = [
  ...files.map((f) => ({ ...f, path: `paket/${f.path}` })),
  { path: '__MACOSX/paket/._manifest.json', data: enc.encode('x') },
  { path: 'paket/.DS_Store', data: enc.encode('x') },
];
assert.equal((await verify(repacked)).ok, true, 'repacked');

const signer = async (value) => ({ alg: 'test', value: `sig-${value}` });
const signed = members(await build(signer));
assert.equal((await verify(signed)).signature, 'present-unverified');
assert.equal(
  (await verify(signed, { verifier: (h, s) => s.value === `sig-${h}` })).signature,
  'verified',
);
const forged = signed.map((f) =>
  f.path.startsWith('signature/') ? { ...f, data: enc.encode('{"alg":"test","value":"x"}') } : f,
);
assert.equal((await verify(forged)).reason, 'checksum-fail');

// A package holds the reports its manifest states, possibly none; the state is always there.
const [pdf, xlsx] = ['reports/dsgvo.pdf', 'reports/dsgvo.xlsx'];
const contents = [{ report: 'gdpr', name: 'GDPR Check', files: [pdf, xlsx], chapters: ['answers'], chapterNames: ['Detailed answers'] }];
const chosen = await build(null, { paths: [pdf, xlsx, STATE], contents });
assert.notEqual(chosen.manifest.completenessProfile, bundle.manifest.completenessProfile);
assert.deepEqual(chosen.manifest.contents, [{ report: 'gdpr', files: [pdf, xlsx], chapters: ['answers'] }]);
assert.equal((await verify(members(chosen))).ok, true, 'chosen reports');
const readmeOf = (b) => new TextDecoder().decode(b.files.find((f) => f.path === 'README.txt').bytes);
for (const text of ['GDPR Check: dsgvo.pdf, dsgvo.xlsx', 'Detailed answers']) assert.ok(readmeOf(chosen).includes(text), text);
const none = await build(null, { paths: [STATE], contents: [] });
assert.equal((await verify(members(none))).ok, true, 'state only');
for (const lang of ['de', 'en'])
  assert.doesNotMatch(renderReadme(lang, {}, { contents: [] }), /reports\/|Berichte \(|PDF|not included|nicht enthalten/);
// A stated report that is missing and one that is not stated are no package.
await assert.rejects(build(null, { paths: [pdf, STATE], contents }), /required content path missing/);
await assert.rejects(build(null, { paths: [pdf, xlsx, 'reports/threats.pdf', STATE], contents }), /not stated/);
const manifestOf = (change) =>
  members(chosen).map((f) => (f.path === 'manifest.json' ? { ...f, data: enc.encode(JSON.stringify(change(structuredClone(chosen.manifest)))) } : f));
for (const [reason, change] of [
  ['unlisted-file', (m) => ({ ...m, contents: [] })],
  ['required-file-missing', (m) => ({ ...m, contents: [{ ...m.contents[0], files: [pdf, xlsx, 'reports/threats.pdf'] }] })],
  ['required-file-missing', (m) => ({ ...m, completenessProfile: bundle.manifest.completenessProfile })],
  ['invalid-manifest', (m) => ({ ...m, contents: undefined })],
  ['unsupported-completeness-profile', (m) => ({ ...m, completenessProfile: 'later' })],
])
  assert.equal((await verify(manifestOf(change))).reason, reason);

const fake = enc.encode('GEFAELSCHT');
const report = files.find((f) => f.path.endsWith('.pdf')).path;
const cases = [
  ['unlisted-file', [...files, { path: 'reports/Freigabe-Vorstand.pdf', data: fake }]],
  ['unlisted-file', [...files, { path: '__MACOSX/Freigabe.pdf', data: fake }]],
  ['unlisted-file', [...files, { path: 'signature/bundle.sig.json', data: fake }]],
  ['duplicate-file', [{ path: report, data: fake }, ...files]],
  ['duplicate-file', [...files, { path: report, data: fake }]],
  ['unsafe-path', [...files, { raw: true, path: '../autostart.sh', data: fake }]],
  ['unsafe-path', [...files, { raw: true, path: '/etc/x', data: fake }]],
  ['unsafe-path', [...files, { raw: true, path: 'reports\\..\\x.pdf', data: fake }]],
  ['unsafe-path', [...files, { raw: true, path: 'C:/x.pdf', data: fake }]],
  ['checksum-fail', files.map((f) => (f.path === report ? { ...f, data: fake } : f))],
];
for (const [reason, entries] of cases) {
  const result = await verify(entries);
  assert.equal(result.ok, false);
  assert.equal(result.reason, reason, entries.at(-1).path);
}

/** Archive whose central directory lists the same deflated member several times. */
function bomb(copies, stated, plainSize) {
  const plain = Buffer.alloc(plainSize);
  const packed = zlib.deflateRawSync(plain, { level: 9 });
  const name = Buffer.from('a');
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(1, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc32(plain), 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(stated, 24);
  central.writeUInt16LE(1, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(copies, 8);
  end.writeUInt16LE(copies, 10);
  end.writeUInt32LE(copies * 47, 12);
  end.writeUInt32LE(31 + packed.length, 16);
  const list = Array.from({ length: copies }, () => Buffer.concat([central, name]));
  return new Uint8Array(Buffer.concat([local, name, packed, ...list, end]));
}
const MB = 1024 * 1024;
for (const archive of [bomb(1, 100, 64 * MB), bomb(400, MB, MB), bomb(5000, 1, 1)]) {
  assert.deepEqual(await verifyBundleArchive(archive), { ok: false, reason: 'too-large' });
}
assert.equal((await unzip(bomb(2, MB, MB))).length, 2, 'ordinary deflate members are read');

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  const ok = verifyResultToast(good);
  assert.equal(ok.type, 'success');
  assert.ok(ok.message.includes(bundle.bundleHash.replace('sha256:', '')), 'hash in the message');
  for (const reason of ['unlisted-file', 'duplicate-file', 'unsafe-path', 'too-large']) {
    const { message, type } = verifyResultToast({ ok: false, reason, details: { path: 'x/y.pdf' } });
    assert.equal(type, 'error');
    assert.doesNotMatch(message, /[{}]|evidenceBundle/);
    if (reason !== 'too-large') assert.ok(message.includes('x/y.pdf'));
  }
}
console.log('Evidence package: only the exported files pass.');
