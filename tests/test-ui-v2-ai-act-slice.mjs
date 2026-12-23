#!/usr/bin/env node
// The interface keeps the EU AI Act check in doc.euAiAct only. Copies that files and documents of
// the shared writers carry are folded into it, so no copy can contradict the check after the next
// answer. The restore of the shared runtime refuses a contradictory state before it replaces
// anything.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { foldAiActCopies } from '../src/ui-v2/lib/ai-act-slice.js';
import { computeEaiStatus } from '../src/portfolio/progress-extract.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

{
  // Stored document of an import made before a further answer: the copy is older than the slice.
  const doc = foldAiActCopies({
    euAiAct: { answers: { A0: 'yes', E1: 'deployer' }, complianceChecks: { a: true, b: true } },
    euResult: { answers: { A0: 'yes' }, complianceChecks: { a: true } },
    euFlowchart: { answers: { A0: 'yes' } },
    euComplianceChecks: { a: true },
    euCompliance: { a: true },
    fria: { fields: { purpose: 'x' } },
  });
  assert.deepEqual(doc, {
    euAiAct: { answers: { A0: 'yes', E1: 'deployer' }, complianceChecks: { a: true, b: true } },
    fria: { fields: { purpose: 'x' } },
  });
}
{
  // A file whose check state sits next to the slice keeps it.
  const doc = foldAiActCopies({
    euAiAct: { answers: { A0: 'yes' } },
    euComplianceChecks: { k: true },
    euComplianceKeySchemaVersion: 'v1',
    euComplianceEvidence: { k: 'note' },
    euComplianceAttestationSchemaVersion: 'a1',
    euComplianceCheckAttestations: { k: { at: '2026-01-01' } },
  });
  assert.deepEqual(doc.euAiAct, {
    answers: { A0: 'yes' },
    complianceChecks: { k: true },
    complianceKeySchemaVersion: 'v1',
    complianceEvidence: { k: 'note' },
    complianceAttestationSchemaVersion: 'a1',
    complianceCheckAttestations: { k: { at: '2026-01-01' } },
  });
  assert.deepEqual(Object.keys(doc), ['euAiAct']);
}
{
  // Only a copy carries the answers; a restarted check stays empty.
  assert.deepEqual(foldAiActCopies({ euAiAct: {}, euResult: { answers: { A0: 'no' } } }).euAiAct, {
    answers: { A0: 'no' },
  });
  assert.deepEqual(
    foldAiActCopies({ euAiAct: { answers: {} }, euResult: { answers: { A0: 'no' } } }).euAiAct,
    { answers: {} },
  );
  const plain = { euAiAct: { answers: {} } };
  assert.equal(foldAiActCopies(plain), plain);
  assert.equal(foldAiActCopies(null), null);
}
{
  // The status of the portfolio follows the slice without a separate result copy.
  assert.equal(computeEaiStatus({ euAiAct: { answers: { A0: 'yes' }, completed: true } }), 'complete');
  assert.equal(computeEaiStatus({ euAiAct: { answers: { A0: 'yes' }, completed: false } }), 'partial');
}
{
  // Every way a document enters the interface or the export runtime folds the copies.
  for (const [file, pattern] of [
    ['src/ui-v2/shell/flows.js', /foldAiActCopies\(p\)/],
    ['src/ui-v2/lib/release-backend.js', /foldAiActCopies\(\{ \.\.\.emptyDoc\(\)/],
    ['src/ui-v2/lib/release-portfolio.js', /foldAiActCopies\(\{ \.\.\.emptyDoc\(\)/],
    ['src/ui-v2/lib/release-files.js', /foldAiActCopies\(\{ \.\.\.emptyDoc\(\)/],
    ['src/ui-v2/lib/app-state-bridge.js', /foldAiActCopies\(clone\(store\.sessionDoc\)/],
  ])
    assert.match(read(file), pattern, file);
  assert.doesNotMatch(read('src/ui-v2/shell/flows.js'), /p\.euResult = /);
}
{
  // The check of the state comes before the first replaced slice and its refusal is not swallowed.
  const src = read('src/core/analysis-state-adapter.js');
  const body = src.slice(
    src.indexOf('function restoreAnalysisState('),
    src.indexOf('function assertCombinedRiskModelCompatibility('),
  );
  const check = body.indexOf('assertRestorableAiActState(blob)');
  assert.ok(check > 0 && check < body.indexOf('restoreThreatCatalogFromBlob('));
  assert.doesNotMatch(body, /restore skipped/);
}
console.log('EU AI Act slice: ok');
