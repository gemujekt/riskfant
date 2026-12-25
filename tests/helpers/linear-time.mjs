// Shared by the run-time tests of the text rules: texts of the product as a corpus, all short strings
// over a small alphabet, and a measurement that separates linear from quadratic run time.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import de from '../../src/i18n/de.js';
import en from '../../src/i18n/en.js';

/** Length of the extreme inputs. A quadratic pattern needs some hundred milliseconds for it, a linear one a few. */
export const EXTREME_LENGTH = 20_000;
const LIMIT_MS = 100;

export const longRun = (unit, length = EXTREME_LENGTH) => unit.repeat(Math.ceil(length / unit.length));

/** Runs `fn` and fails when it needs longer than a linear pass can take. The best of three runs counts. */
export function assertLinear(label, fn) {
  let best = Infinity;
  for (let i = 0; i < 3 && best > LIMIT_MS && (i === 0 || best < 5 * LIMIT_MS); i += 1) {
    const start = performance.now();
    fn();
    best = Math.min(best, performance.now() - start);
  }
  assert.ok(best <= LIMIT_MS, `${label}: ${Math.round(best)} ms for ${EXTREME_LENGTH} characters (limit ${LIMIT_MS} ms)`);
}

function collectStrings(value, out) {
  if (typeof value === 'string') out.add(value);
  else if (value && typeof value === 'object') Object.values(value).forEach((entry) => collectStrings(entry, out));
  return out;
}

/** Every text of the interface in German and English, of the catalogue and of the legal content. */
export function productTexts() {
  const out = new Set();
  collectStrings(de, out);
  collectStrings(en, out);
  for (const file of ['catalog.json', 'mitigation-info-details.json', 'reference-evidence.json', 'threat-relation-rationales.json'])
    collectStrings(JSON.parse(fs.readFileSync(new URL(`../../src/data/threats/${file}`, import.meta.url), 'utf8')), out);
  assert.ok(out.size > 9000, `the corpus holds the texts of the product (${out.size})`);
  return [...out];
}

/** All strings up to `length` characters over the given characters. */
export function* shortStrings(characters, length) {
  let level = [''];
  for (let i = 0; i <= length; i += 1) {
    yield* level;
    if (i < length) level = level.flatMap((text) => [...characters].map((ch) => text + ch));
  }
}
