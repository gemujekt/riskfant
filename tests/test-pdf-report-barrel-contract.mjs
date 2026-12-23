#!/usr/bin/env node
/**
 * tests/test-pdf-report-barrel-contract.mjs
 *
 * Gate for the "13 public symbols" barrel-header claim in
 * src/export/pdf-report.js (file-header comment, lines ~40-55, and the
 * "RE-EXPORTED PUBLIC API" section comment right above the `export { … }`
 * block). Only 5 of the 13 public symbols are re-exported from the split
 * `export/pdf/*` modules - the rest are defined locally in this same file
 * (the bilingual export wrappers and the download utility).
 *
 * This test does not parse prose. It statically counts the actual export
 * surface of pdf-report.js by regex and asserts it against two fixed,
 * named sets:
 *   - RE_EXPORTED_NAMES: the 5 names in the `export { … }` re-export list
 *     (imported from report-shared.js).
 *   - LOCALLY_DEFINED_NAMES: the 8 names defined with
 *     `export (async )?function NAME` directly in this file.
 *
 * If pdf-report.js's export surface ever changes (a symbol added, removed,
 * or renamed - re-exported or local, doesn't matter), this test fails with a
 * message that explicitly points back at the file-header comment (lines
 * ~40-55) and the "RE-EXPORTED PUBLIC API" section comment, so the doc claim
 * cannot silently drift from the code.
 *
 * Run: node tests/test-pdf-report-barrel-contract.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PDF_REPORT_PATH = path.join(__dirname, '..', 'src', 'export', 'pdf-report.js');

const MAINTENANCE_POINTER =
  'Keep the barrel header comment of pdf-report.js (file header and the ' +
  '"RE-EXPORTED PUBLIC API" section comment) in step: it states 13 public symbols, ' +
  '5 re-exported and 8 defined locally. Whenever the export surface of pdf-report.js ' +
  'changes, update that comment AND this test file ' +
  '(tests/test-pdf-report-barrel-contract.mjs) together.';

// The 5 symbols re-exported from the split `export/pdf/*` modules via the
// `export { … }` block of src/export/pdf-report.js.
const RE_EXPORTED_NAMES = [
  'getLogoSvg',
  'parseSvgDimensions',
  'svgToPng',
  'localizedDpiaExplanation',
  'dpiaStatusLabel',
].sort();

// The 8 symbols defined locally in pdf-report.js itself (bilingual export
// wrappers + deterministic byte builders + download utility).
const LOCALLY_DEFINED_NAMES = [
  'exportGdprPdf',
  'buildGdprReportBytes',
  'exportAiActPdf',
  'buildAiActReportBytes',
  'exportAnalysisPdf',
  'buildAnalysisReportBytes',
  'exportAnalysisComparisonPdf',
  'downloadPdf',
].sort();

const EXPECTED_PUBLIC_SYMBOL_COUNT = RE_EXPORTED_NAMES.length + LOCALLY_DEFINED_NAMES.length;
assert.equal(
  EXPECTED_PUBLIC_SYMBOL_COUNT,
  13,
  'sanity: this gate itself must encode 13 total symbols',
);

const source = readFileSync(PDF_REPORT_PATH, 'utf8');

let pass = 0;
let fail = 0;
function test(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    fail += 1;
    console.error(`  ✗ ${name}`);
    console.error(`     ${err && err.message ? err.message : err}`);
  }
}

console.log(
  'PDF report barrel contract - export surface matches the 5 + 8 = 13 documented in the file header',
);

// ── Extract every `export { … }` re-export block ────────────────────────────
// Every block is inspected, not only the first: a second, independently
// added block (or an `as`-alias hidden inside it) must not be ignored.
function extractReExportedNames(text) {
  const re = /^export\s*\{([^}]*)\}\s*;/gm;
  const allEntries = [];
  let match;
  let blockCount = 0;
  while ((match = re.exec(text)) !== null) {
    blockCount += 1;
    match[1]
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .forEach((entry) => {
        assert.ok(
          !/\sas\s/.test(entry),
          `unexpected \`as\`-alias in re-export list: "${entry}". ${MAINTENANCE_POINTER}`,
        );
        allEntries.push(entry);
      });
  }
  assert.ok(
    blockCount > 0,
    `could not find any \`export { … }\` re-export block in ${PDF_REPORT_PATH}. ${MAINTENANCE_POINTER}`,
  );
  return allEntries.sort();
}

// ── Extract every module-level exported name ────────────────────────────────
// All forms are matched, not only function declarations: a new public symbol
// as `export const NAME = () => {}` or `export class NAME {}` must be visible.
function extractLocallyDefinedNames(text) {
  const names = [];
  const re = /^export\s+(?:async\s+function|function|const|let|class)\s+([A-Za-z0-9_$]+)/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    names.push(m[1]);
  }
  return names.sort();
}

const actualReExported = extractReExportedNames(source);
const actualLocallyDefined = extractLocallyDefinedNames(source);
const actualTotal = actualReExported.length + actualLocallyDefined.length;

test('re-export list contains exactly the 5 expected names', () => {
  assert.deepEqual(
    actualReExported,
    RE_EXPORTED_NAMES,
    `re-export list mismatch.\n  expected: ${JSON.stringify(RE_EXPORTED_NAMES)}\n  actual:   ${JSON.stringify(actualReExported)}\n  ${MAINTENANCE_POINTER}`,
  );
});

test('locally-defined exports contain exactly the 8 expected names', () => {
  assert.deepEqual(
    actualLocallyDefined,
    LOCALLY_DEFINED_NAMES,
    `locally-defined export list mismatch.\n  expected: ${JSON.stringify(LOCALLY_DEFINED_NAMES)}\n  actual:   ${JSON.stringify(actualLocallyDefined)}\n  ${MAINTENANCE_POINTER}`,
  );
});

test(`total public symbol count is ${EXPECTED_PUBLIC_SYMBOL_COUNT} (matches the file-header claim)`, () => {
  assert.equal(
    actualTotal,
    EXPECTED_PUBLIC_SYMBOL_COUNT,
    `expected ${EXPECTED_PUBLIC_SYMBOL_COUNT} total public symbols (5 re-exported + 8 local), found ${actualTotal}. ${MAINTENANCE_POINTER}`,
  );
});

test('no name appears in both the re-exported and locally-defined sets', () => {
  const overlap = actualReExported.filter((name) => actualLocallyDefined.includes(name));
  assert.equal(
    overlap.length,
    0,
    `unexpected overlap between re-exported and local exports: ${JSON.stringify(overlap)}. ${MAINTENANCE_POINTER}`,
  );
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) {
  console.error('\nPDF report barrel contract test FAILED');
  process.exit(1);
}
console.log('\nPDF report barrel contract test passed');
