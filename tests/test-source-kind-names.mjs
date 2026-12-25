// "Back up & restore" names the kind of the chosen file in the words of the interface. Every format the
// recovery reader reports has a name in both languages, so an internal identifier never appears.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sourceKindOfFormat, sourceKindName } from '../src/ui-v2/lib/source-kinds.js';
import { setLanguage } from '../src/ui-v2/lib/rkf.js';

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const dir = 'core/recovery/';
const formats = new Set();
for (const file of fs.readdirSync(new URL(`../src/${dir}`, import.meta.url)))
  for (const [, id] of read(dir + file).matchAll(/\bformat(?: =|:) '([a-z-]+)'/g)) formats.add(id);
formats.add('assessment-package').add('encrypted-vault');
assert.ok(formats.size >= 7, [...formats].join(', '));

const NAMES = {
  'full-backup': ['Vollsicherung', 'Full backup'],
  'offline-repository': ['Notfallsicherung', 'Emergency backup'],
  'rkf-project': ['Projektdatei', 'Project file'],
  'portfolio-export': ['Portfolio-Projektexport', 'Portfolio project export'],
  'combined-assessment': ['Assessment-Gesamtdatei', 'Combined assessment file'],
  'assessment-package': ['Assessment-Paket', 'Assessment package'],
  'encrypted-vault': ['Verschlüsselte Datei', 'Encrypted file'],
};
for (const [i, lang] of ['de', 'en'].entries()) {
  setLanguage(lang);
  for (const format of formats) {
    assert.ok(NAMES[format], `no expected name for ${format}`);
    assert.equal(sourceKindName(sourceKindOfFormat(format)), NAMES[format][i], `${lang} ${format}`);
  }
  // A kind without a name of its own is described, its identifier stays inside.
  const other = sourceKindName('constructor');
  assert.equal(other, ['Datei einer anderen Art', 'File of another type'][i]);
}
// The dialog takes its names from there and no longer from a sentence.
const flows = read('ui-v2/shell/flows.js');
assert.match(flows, /label: sourceKindName\(out\.kind\)/);
assert.doesNotMatch(flows, /R\('formats'\)\)/);
console.log(`source kind names: ok (${formats.size} formats)`);
