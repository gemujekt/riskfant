#!/usr/bin/env node
/**
 * Contract of the jsPDF internals behind the fillable fields of the
 * report format (src/export/pdf/v3/forms.js). Fails when a jsPDF update
 * changes one of them, before the approval page silently breaks:
 *  1. field key/value list hook (tooltips /TU),
 *  2. AcroForm root with /DA, /DR and /NeedAppearances,
 *  3. field objects written as plain dictionaries while content streams stay
 *     compressed,
 * plus typed umlauts in tooltips, radio export values and byte determinism.
 *
 * Run: node tests/test-pdf-v3-forms-contract.mjs
 */
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { addTextField, addChoiceGroup, readFormFields } from '../src/export/pdf/v3/forms.js';
import { pdfPlainText } from './helpers/pdf-plain-bytes.mjs';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

function build() {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setCreationDate(new Date('2026-11-14T10:00:00Z'));
  doc.setFileId('a1b2c3d4e5f60718293a4b5c6d7e8f90');
  doc.setFont('helvetica', 'normal');
  doc.text('Freigabe und Stellungnahme', 18, 30);
  const statement = addTextField(doc, {
    name: 'freigabe.stellungnahme',
    rect: [19, 40, 172, 42],
    tooltip: 'Stellungnahme der Fachprüfung (Ä Ö Ü ß)',
    multiline: true,
  });
  addChoiceGroup(doc, {
    name: 'freigabe.entscheidung',
    tooltip: 'Entscheidung',
    options: [
      { value: 'akzeptiert', rect: [18, 90, 4.2, 4.2] },
      { value: 'auflagen', rect: [76, 90, 4.2, 4.2] },
      { value: 'nicht_akzeptiert', rect: [134, 90, 4.2, 4.2] },
    ],
  });
  addTextField(doc, {
    name: 'freigabe.ersteller.datum',
    rect: [100, 120, 22, 6],
    tooltip: 'Datum',
    maxLength: 10,
  });
  return { doc, statement };
}

console.log('\nPDF v3 forms: jsPDF internals contract');
const { doc, statement } = build();
check('hook 1: field key/value list for the stream exists', () => {
  assert.equal(typeof statement.getKeyValueListForStream, 'function');
});
check('hook 2: AcroForm root object exists after the first field', () => {
  assert.ok(doc.internal.acroformPlugin && doc.internal.acroformPlugin.acroFormDictionaryRoot);
  assert.equal(
    typeof doc.internal.acroformPlugin.acroFormDictionaryRoot.getKeyValueListForStream,
    'function',
  );
});
check('hook 3: putStream is an internal function', () => {
  assert.equal(typeof doc.internal.putStream, 'function');
});

const bytes = new Uint8Array(doc.output('arraybuffer'));
const raw = Buffer.from(bytes).toString('latin1');
const plain = pdfPlainText(bytes);
check('output: /AcroForm with /DA, /DR (Helvetica, WinAnsi) and /NeedAppearances', () => {
  assert.match(raw, /\/AcroForm \d+ 0 R/);
  assert.match(raw, /\/DA \(\/F\d+ 0 Tf 0 g\)/);
  assert.match(
    raw,
    /\/DR << \/Font << \/F\d+ << \/Type \/Font \/Subtype \/Type1 \/BaseFont \/Helvetica \/Encoding \/WinAnsiEncoding >> >> >>/,
  );
  assert.match(raw, /\/NeedAppearances true/);
});
check('output: every field carries a tooltip (/TU), umlauts in WinAnsi', () => {
  const tus = raw.match(/\/TU \(/g) || [];
  assert.ok(tus.length >= 6, `expected tooltips on fields and options, got ${tus.length}`);
  assert.ok(
    raw.includes('/TU (Stellungnahme der Fachpr\xfcfung (\xc4 \xd6 \xdc \xdf\\))') ||
      raw.includes('/TU (Stellungnahme der Fachpr\xfcfung \\(\xc4 \xd6 \xdc \xdf\\))'),
  );
});
check('output: field names and radio export values', () => {
  assert.ok(raw.includes('/T (freigabe.stellungnahme)'));
  assert.ok(raw.includes('/T (freigabe.entscheidung)'));
  ['akzeptiert', 'auflagen', 'nicht_akzeptiert'].forEach((value) =>
    assert.ok(raw.includes(`/${value}`), value),
  );
  assert.ok(raw.includes('/MaxLen 10'));
});
check('output: field dictionaries are not compressed streams, content streams are', () => {
  const objects = raw.split(/\nendobj/);
  const fieldObjects = objects.filter((o) => /\/FT \/(Tx|Btn)/.test(o));
  assert.ok(fieldObjects.length >= 3);
  fieldObjects.forEach((o) => {
    const dict = o.slice(0, o.indexOf('stream') < 0 ? o.length : o.indexOf('stream'));
    assert.ok(
      !/\/Filter \/FlateDecode/.test(dict) || /\/Subtype \/Form/.test(dict),
      'field dictionary carries a Flate filter',
    );
  });
  assert.match(raw, /\/Filter \/FlateDecode/);
  assert.ok(plain.includes('(Freigabe und Stellungnahme) Tj'));
});
check('registry: names, types and rects for the gate', () => {
  const fields = readFormFields(doc);
  assert.deepEqual(
    fields.map((f) => `${f.name}:${f.type}`),
    [
      'freigabe.stellungnahme:text',
      'freigabe.entscheidung:choice',
      'freigabe.ersteller.datum:text',
    ],
  );
  assert.deepEqual(fields[0].rect, [19, 40, 172, 42]);
});
check('determinism: two builds are byte-identical', () => {
  const again = new Uint8Array(build().doc.output('arraybuffer'));
  assert.equal(Buffer.compare(Buffer.from(bytes), Buffer.from(again)), 0);
});
check('no signature field (/FT /Sig) is created', () => {
  assert.ok(!/\/FT \/Sig/.test(raw));
});
console.log(`\n${passed} PDF v3 forms contract checks passed.`);
