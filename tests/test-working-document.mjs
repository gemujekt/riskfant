#!/usr/bin/env node
/**
 * tests/test-working-document.mjs
 *
 * Working document (AD).
 * - reads fail closed before hydrate, hydrate replaces, only confirmed
 *   commits advance, unknown cells and fields pass through;
 * - JSON parsing helpers and the error distinction of `capture`.
 */

import assert from 'node:assert/strict';

const {
  createWorkingDocument,
  parseWorkingCell,
  WORKING_DOCUMENT_KEY_NOT_LOADED,
  WORKING_DOCUMENT_MODES,
  WorkingDocumentNotHydratedError,
} = await import('../src/core/persistence/working-document.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

console.log('working document');

test('hydrate replaces, confirmed commits advance, snapshot is a copy', () => {
  const doc = createWorkingDocument();
  assert.equal(doc.mode, WORKING_DOCUMENT_MODES.CACHE);
  assert.equal(doc.isHydrated(), false);
  assert.equal(doc.capture('a').reason, 'working-document-not-hydrated');
  assert.throws(() => doc.read('a'), WorkingDocumentNotHydratedError, 'no empty-looking read');
  assert.throws(() => doc.readJson('a', { fallback: {} }), WorkingDocumentNotHydratedError);
  assert.throws(() => doc.has('a'), WorkingDocumentNotHydratedError);
  assert.equal(
    doc.hydrate(
      new Map([
        ['a', '1'],
        ['b', null],
      ]),
    ).size,
    1,
  );
  assert.equal(doc.read('a'), '1');
  assert.equal(doc.read('b'), null);
  assert.deepEqual(doc.capture('a'), { ok: true, raw: '1' });
  doc.applyCommitted([
    { key: 'a', value: '2' },
    { key: 'c', value: '3' },
  ]);
  doc.applyCommitted({ c: null });
  assert.equal(doc.read('a'), '2');
  assert.equal(doc.has('c'), false);
  const snap = doc.snapshot();
  snap.set('a', 'mutated');
  assert.equal(doc.read('a'), '2', 'snapshot mutations never reach the AD');
  doc.hydrate({ z: '9' }, { keys: ['a'] });
  assert.equal(doc.read('a'), null, 'hydrate replaces the whole document');
  assert.equal(doc.read('z'), '9');
  assert.throws(() => doc.hydrate([['', 'x']]), /string keys/);
});

test('a key outside the hydrated set is refused, never read as missing', () => {
  const doc = createWorkingDocument();
  doc.hydrate({ riskfant_risk_assessment_autosave: '{"v":1}' }, { keys: ['riskfant.gdpr.v1'] });
  assert.equal(doc.read('riskfant.gdpr.v1'), null, 'requested and absent: known missing');
  assert.equal(doc.isLoaded('riskfant.gdpr.v1'), true);
  assert.equal(doc.isLoaded('riskfant_portfolio_active_project'), false);
  for (const key of ['riskfant_portfolio_active_project', 'riskfant_mapping.profiles.aiact.v1']) {
    assert.throws(() => doc.read(key), { reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
    assert.throws(() => doc.readJson(key, { fallback: {} }), WorkingDocumentNotHydratedError);
    assert.throws(() => doc.has(key), { reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
    assert.deepEqual(doc.capture(key), { ok: false, reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
  }
  doc.applyCommitted([{ key: 'riskfant_mapping.profiles.aiact.v1', value: null }]);
  assert.equal(doc.read('riskfant_mapping.profiles.aiact.v1'), null, 'a confirmed removal is known');
  doc.hydrate({});
  assert.throws(() => doc.read('riskfant.gdpr.v1'), { reason: WORKING_DOCUMENT_KEY_NOT_LOADED });
});

test('the document passes unknown cells and fields through unchanged (A6)', () => {
  const raw = '{"z":1,"a":{"future":[true]},"schemaVersion":"99.0"}';
  const doc = createWorkingDocument();
  doc.hydrate({ riskfant_risk_assessment_autosave: raw, riskfant_unknown_future_cell: 'opaque' });
  assert.equal(doc.read('riskfant_risk_assessment_autosave'), raw, 'byte-exact, no re-serialisation');
  assert.equal(doc.read('riskfant_unknown_future_cell'), 'opaque');
  assert.deepEqual(doc.readJson('riskfant_risk_assessment_autosave').a, { future: [true] });
});

test('parseWorkingCell: fallback on missing, malformed and (objectOnly) non-object cells', () => {
  assert.equal(parseWorkingCell(null), null);
  assert.deepEqual(parseWorkingCell('', { fallback: {} }), {});
  assert.deepEqual(parseWorkingCell('{bad', { fallback: {} }), {});
  assert.deepEqual(parseWorkingCell('[1,2]'), [1, 2]);
  assert.deepEqual(parseWorkingCell('[1,2]', { fallback: {}, objectOnly: true }), {});
  assert.deepEqual(parseWorkingCell('"text"', { fallback: {}, objectOnly: true }), {});
  assert.deepEqual(parseWorkingCell('{"a":1}', { objectOnly: true }), { a: 1 });
});

console.log(`\n${passed} working document checks passed.`);
