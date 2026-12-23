/**
 * Regression gate: every raw `e.statusNotes.push(...)` / `e.highRiskBasis.push(...)`
 * literal produced by the EU AI Act flowchart engine (src/data/eu-ai-act/questions.js
 * AND packages/domain-core/src/eu-ai-act/flowchart-engine.ts, which also pushes a
 * handful of status notes directly - e.g. the Art. 25 handover-confirmed note and the
 * Annex I Section B high-risk-path note) must resolve through STATUS_NOTE_KEYS /
 * HIGH_RISK_BASIS_KEYS (src/data/eu-ai-act/status-note-keys.js) to an i18n key with a
 * non-empty DE and EN translation.
 *
 * The export modules (pdf-report.js, eu-ai-act-workbook.js and others)
 * must not keep hand-copied duplicates of this map: drifting copies leak
 * untranslated English literals into German exports. The maps are a single
 * shared module; this test additionally guards against the underlying map
 * itself falling behind a future wording change in either producer (new/edited
 * .push() literal without a matching entry).
 *
 * It also guards the opposite direction: a mapping entry whose literal text no
 * producer can actually emit any more is dead-string drift and must be removed
 * from status-note-keys.js rather than accumulate indefinitely.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { STATUS_NOTE_KEYS, HIGH_RISK_BASIS_KEYS } from '../src/data/eu-ai-act/status-note-keys.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const questionsSrc = readFileSync(resolve(__dirname, '../src/data/eu-ai-act/questions.js'), 'utf8');
const engineSrc = readFileSync(
  resolve(__dirname, '../packages/domain-core/src/eu-ai-act/flowchart-engine.ts'),
  'utf8',
);

console.log('EU AI Act status-note / high-risk-basis i18n coverage');

/**
 * Extracts every string literal passed to `<receiver>.<prop>.push('...')` /
 * `.push("...")`. Handles both quote styles and calls whose literal sits on
 * its own line (Prettier commonly reformats a long .push('...') call onto
 * multiple lines), since a naive same-line-only regex silently finds nothing
 * once the source is reformatted that way.
 */
function extractPushedLiterals(source, receiver, prop) {
  const marker = `${receiver}.${prop}.push(`;
  const literals = [];
  let idx = 0;
  while (true) {
    const start = source.indexOf(marker, idx);
    if (start === -1) break;
    let i = start + marker.length;
    while (/\s/.test(source[i])) i++;
    const quote = source[i];
    if (quote !== "'" && quote !== '"') {
      idx = start + marker.length;
      continue;
    }
    i++;
    let buf = '';
    while (i < source.length && source[i] !== quote) {
      if (source[i] === '\\') {
        buf += source[i] + source[i + 1];
        i += 2;
        continue;
      }
      buf += source[i];
      i++;
    }
    literals.push(buf.replace(/\\'/g, "'").replace(/\\"/g, '"'));
    idx = i + 1;
  }
  return literals;
}

function assertCoverage(literals, keyMap, mapName) {
  assert.ok(literals.length > 0, `sanity check: expected to find literals for ${mapName}`);
  const missing = [...new Set(literals)].filter((text) => !keyMap[text]);
  assert.deepEqual(
    missing,
    [],
    `${mapName} is missing entries for literals produced by the engine`,
  );
  for (const text of new Set(literals)) {
    const i18nKey = keyMap[text];
    assert.ok(
      typeof de[i18nKey] === 'string' && de[i18nKey].trim() !== '',
      `DE translation missing/empty for ${i18nKey} (source: "${text}")`,
    );
    assert.ok(
      typeof en[i18nKey] === 'string' && en[i18nKey].trim() !== '',
      `EN translation missing/empty for ${i18nKey} (source: "${text}")`,
    );
  }
  return new Set(literals);
}

function assertNoOrphans(producedSet, keyMap, mapName) {
  const orphaned = Object.keys(keyMap).filter((text) => !producedSet.has(text));
  assert.deepEqual(
    orphaned,
    [],
    `${mapName} contains entries no producer (questions.js / flowchart-engine.ts) can ` +
      `emit any more - dead-string drift (M1): ${JSON.stringify(orphaned)}`,
  );
}

const statusNoteLiterals = new Set([
  ...extractPushedLiterals(questionsSrc, 'e', 'statusNotes'),
  ...extractPushedLiterals(engineSrc, 'newState', 'statusNotes'),
]);
const producedStatusNotes = assertCoverage(
  [...statusNoteLiterals],
  STATUS_NOTE_KEYS,
  'STATUS_NOTE_KEYS',
);
assertNoOrphans(producedStatusNotes, STATUS_NOTE_KEYS, 'STATUS_NOTE_KEYS');
console.log(
  `  ok all ${producedStatusNotes.size} distinct statusNotes literals resolve to a DE+EN i18n key, no orphaned entries`,
);

const highRiskBasisLiterals = new Set([
  ...extractPushedLiterals(questionsSrc, 'e', 'highRiskBasis'),
  ...extractPushedLiterals(engineSrc, 'newState', 'highRiskBasis'),
]);
const producedHighRiskBasis = assertCoverage(
  [...highRiskBasisLiterals],
  HIGH_RISK_BASIS_KEYS,
  'HIGH_RISK_BASIS_KEYS',
);
assertNoOrphans(producedHighRiskBasis, HIGH_RISK_BASIS_KEYS, 'HIGH_RISK_BASIS_KEYS');
console.log(
  `  ok all ${producedHighRiskBasis.size} distinct highRiskBasis literals resolve to a DE+EN i18n key, no orphaned entries`,
);

console.log('EU AI Act status-note i18n coverage tests passed');
