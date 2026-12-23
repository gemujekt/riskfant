/**
 * The AI-Act module must cite profiling canonically as Art. 3(52) AI Act / KI-VO,
 * mentioning Art. 4(4) GDPR/DSGVO only as a short cross-reference (the AI Act
 * defines profiling by reference to that GDPR provision) - never as a
 * standalone/competing primary citation.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { CA } from '../src/data/eu-ai-act/definitions.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AI_ACT_DIR = join(__dirname, '../src/data/eu-ai-act');

console.log('EU AI Act profiling citation canonicalization (M2)');

assert.match(
  CA.profiling.article,
  /^Art\. 3\(52\)/,
  'CA.profiling.article must be anchored on Art. 3(52), not on Art. 4(4) GDPR',
);
console.log(`  ok CA.profiling.article is canonical: "${CA.profiling.article}"`);

const CROSS_REF_PATTERN = /Art\.\s*4(?:\(4\)|\s*Nr\.\s*4)\s*(?:GDPR|DSGVO)/g;
const ANCHOR = 'Art. 3(52)';
const WINDOW = 500;

let crossRefCount = 0;
for (const file of readdirSync(AI_ACT_DIR)) {
  if (!file.endsWith('.js')) continue;
  const path = join(AI_ACT_DIR, file);
  const src = readFileSync(path, 'utf8');
  for (const match of src.matchAll(CROSS_REF_PATTERN)) {
    crossRefCount++;
    const start = Math.max(0, match.index - WINDOW);
    const before = src.slice(start, match.index);
    assert.ok(
      before.includes(ANCHOR),
      `${file}: found an Art. 4(4) GDPR/DSGVO profiling citation not preceded by the ` +
        `Art. 3(52) anchor within ${WINDOW} chars (looks like a standalone/competing ` +
        `primary citation instead of a cross-reference): "...${before.slice(-80)}${match[0]}"`,
    );
  }
}
assert.ok(
  crossRefCount > 0,
  'sanity check: expected to find at least one Art. 4(4) cross-reference',
);
console.log(
  `  ok all ${crossRefCount} Art. 4(4) GDPR/DSGVO mentions in the AI-Act module are subordinate cross-references to the Art. 3(52) anchor`,
);

console.log('EU AI Act profiling citation canonicalization tests passed');
