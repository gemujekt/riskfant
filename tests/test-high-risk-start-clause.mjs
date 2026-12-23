#!/usr/bin/env node
// The high-risk obligations of Annex I concern Section A only (Art. 2(2)): wherever the catalogue names
// both start dates in one clause, it says so, in the application, the evidence and the open catalogue.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILES = [
  'src/i18n/de.js',
  'src/i18n/en.js',
  'src/data/threats/catalog.json',
  'src/data/threats/reference-evidence.json',
  'src/data/threats/mitigation-info-details.json',
  'open-core/catalog/riskfant-catalog.json',
];
let found = 0;
for (const file of FILES) {
  const text = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  assert.doesNotMatch(text, /Anhang I ab dem 2\. August 2028|Annex I from 2 August 2028/, file);
  found += text.split('Anhang I Abschnitt A ab dem 2. August 2028)').length - 1;
  found += text.split('Annex I, Section A, from 2 August 2028)').length - 1;
}
assert.equal(found, 148);
console.log('High-risk start clause: ok');
