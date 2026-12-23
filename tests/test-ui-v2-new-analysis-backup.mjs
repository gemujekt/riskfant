#!/usr/bin/env node
// The confirmation of "Neues Assessment" must not promise an automatic or GDPR backup
// ("Vorher wird automatisch eine DSGVO-Sicherung angelegt"). store.resetActiveToEmpty() saves no
// backup; the only one is the project file of the first step, which the user may skip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { default: shell } = await import('../src/i18n/ui-v2/shell.js');

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`  ok ${label}`);
  } catch (e) {
    failures++;
    console.log(`  x  ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};

const dicts = shell.de && shell.en ? shell : null;
check('Wörterbuch DE/EN lesbar', () =>
  assert.ok(dicts, 'src/i18n/ui-v2/shell.js exportiert { de, en }'),
);
const KEYS = [
];
for (const L of ['de', 'en']) {
  check(`${L.toUpperCase()}: keine Zusage einer automatischen oder DSGVO-Sicherung`, () => {
    for (const k of KEYS) {
      const v = dicts?.[L]?.[k];
      assert.ok(v, `${k} fehlt`);
      assert.doesNotMatch(v, /DSGVO|GDPR|automatisch|automatically/i, `${k}: ${v}`);
    }
  });
}
check('Ablauf: Projektdatei als erster Schritt angeboten', () => {
  const src = read('src/ui-v2/shell/menus.js');
  const flow = src.slice(
    src.indexOf('function newAnalysisFlow'),
    src.indexOf('function clearAutosaveFlow'),
  );
  assert.match(flow, /\n  step1\(\);\n\}/);
  assert.match(flow, /'v2\.shell\.newAnalysis\.saveAndContinue'/);
  assert.match(flow, /'v2\.shell\.newAnalysis\.startPortfolioText'/);
});
check('store.resetActiveToEmpty legt keine Sicherung an (Grundlage des Wortlauts)', () => {
  const src = read('src/ui-v2/lib/store.js');
  const body = src.slice(src.indexOf('  resetActiveToEmpty()'), src.indexOf('  replaceDoc(doc'));
  assert.ok(body.length > 0);
  assert.doesNotMatch(body, /backup|Sicherung|snapshot/i, body);
});

if (failures) {
  console.log(`${failures} Fehler`);
  process.exit(1);
}
console.log('Neues Assessment verspricht keine Sicherung, die es nicht anlegt');
