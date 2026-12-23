// The key figure labels of Auswertung and Vergleich are unambiguous.
//  - The average tiles stand next to the band tiles ("Mittel (Restrisiko)"); their label therefore never
//    starts with a band name, in German "Mittel aus 29 Bedrohungen" read as the risk level "Mittel".
//  - One value, one term: the reductions without a linked measure carry the same wording in the
//    Auswertung tile, the overview card and the next step.
//  - Number forms: one threat reads in the singular; empty tiles say what is missing.
// Usage: node tests/test-ui-v2-kpi-terms.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';

const BANDS = {
  de: ['niedrig', 'mittel', 'hoch', 'kritisch', 'gering', 'sehr'],
  en: ['low', 'medium', 'high', 'critical', 'very'],
};
const AVERAGE_KEYS = [
  'v2.risiko.aw.averageOf',
  'v2.risiko.aw.averageOfOne',
  'v2.risiko.aw.averageNone',
  'v2.risiko.cmp.averageOf',
  'v2.risiko.cmp.averageOfOne',
  'v2.risiko.cmp.averageNone',
];
let checks = 0;
for (const lang of ['de', 'en']) {
  const d = UI_V2_MESSAGES[lang];
  for (const k of AVERAGE_KEYS) {
    assert.ok(d[k], `${lang}: ${k}`);
    const first = d[k].trim().split(/\s+/)[0].toLowerCase();
    assert.ok(!BANDS[lang].includes(first), `${lang}: ${k} starts with a band name: "${d[k]}"`);
    checks += 1;
  }
  // The hover texts explain the same word as the label.
  const word = lang === 'de' ? 'Durchschnitt' : 'Mean';
  for (const k of ['v2.risiko.aw.averageHint', 'v2.risiko.cmp.averageHint'])
    assert.ok(d[k].startsWith(word), `${lang}: ${k} uses "${word}"`);
  // One term for the reductions without a linked measure.
  const term = lang === 'de' ? 'ohne Maßnahmenbeleg' : 'without measure evidence';
  for (const k of [
    'v2.risiko.aw.reductionNoMeasure',
    'v2.risiko.tile.reductionsOne',
    'v2.risiko.tile.reductionsOther',
    'v2.risiko.next.plausOne',
  ]) {
    assert.ok(d[k].includes(term), `${lang}: ${k} uses "${term}": "${d[k]}"`);
    checks += 1;
  }
  // Empty tile value says what is missing.
  assert.match(d['v2.risiko.kpi.noValue'], lang === 'de' ? /bewertet/ : /rated/);
  checks += 3;
}
// The singular keys are used where the population can be one threat.
const W = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, W), 'utf8');
assert.match(read('src/ui-v2/modules/risiko/auswertung.js'), /'v2\.risiko\.aw\.averageOfOne'/);
assert.match(read('src/ui-v2/modules/risiko/vergleich.js'), /'v2\.risiko\.cmp\.averageOfOne'/);
checks += 2;
console.log(`test-ui-v2-kpi-terms: ${checks} checks green`);
