/**
 * @file tests/test-trim-threat-manifest.mjs
 *
 * Guard for the allowlist of the bundled threat manifest (trimThreatManifest in
 * scripts/lib/data-projections.mjs, applied by scripts/vite-plugins/bundle-data-projection.mjs).
 *
 * Covers both sides:
 *   - Keep: the field read at runtime (statistics.mappingsTotal) survives unchanged; otherwise the
 *     mapping reconciliation in src/data/threats/audit-model.js breaks.
 *   - Remove: the known internal fields and any newly added field outside the allowlist are
 *     dropped (default deny).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  trimThreatManifest,
  RUNTIME_ALLOWED_MANIFEST_FIELDS,
} from '../scripts/lib/data-projections.mjs';
import { BUNDLE_DATA_PROJECTIONS } from '../scripts/vite-plugins/bundle-data-projection.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(
  readFileSync(resolve(projectRoot, 'src/data/threats/MANIFEST.json'), 'utf8'),
);

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks += 1;
};

// 1) The runtime field survives unchanged (audit-model.js reads statistics.mappingsTotal).
const { manifest: trimmed, removedKeys } = trimThreatManifest(manifest);
ok(trimmed.statistics && typeof trimmed.statistics === 'object', 'statistics object must stay');
ok(
  trimmed.statistics.mappingsTotal === manifest.statistics.mappingsTotal,
  'statistics.mappingsTotal must stay unchanged',
);

// 2) Known internal fields are removed.
for (const field of ['stagesCompleted', 'nextSteps', 'verification', 'source', 'modules']) {
  ok(!(field in trimmed), `internal field "${field}" must not reach the bundle`);
}

// 3) Default deny: a newly added field outside the allowlist is dropped automatically.
const withNewInternal = {
  ...manifest,
  __future_internal__: { note: 'tests/test-future.mjs', stage: 'stage9' },
};
const { manifest: trimmed2 } = trimThreatManifest(withNewInternal);
ok(!('__future_internal__' in trimmed2), 'newly added internal fields must be dropped');

// 4) Only allowed fields remain.
for (const key of Object.keys(trimmed)) {
  ok(RUNTIME_ALLOWED_MANIFEST_FIELDS.includes(key), `unexpected field in the trimmed manifest: "${key}"`);
}

// 5) No engineering marker of the source survives (report references, stage lists, test paths).
const serialized = JSON.stringify(trimmed);
for (const re of [/RECONCILIATION_REPORT/, /stagesCompleted/, /Final retirement/, /tests\/test-[a-z0-9-]+\.mjs/, /\bstufe\d/]) {
  ok(!re.test(serialized), `marker ${re} must not survive the trim`);
}

// 6) The source carries internal fields, so something was removed.
ok(removedKeys.length > 0, 'the source manifest should carry internal fields that are removed');

// 7) The build plugin registers the manifest and serves the trimmed view.
const entry = BUNDLE_DATA_PROJECTIONS.find((p) => p.source === 'src/data/threats/MANIFEST.json');
ok(entry, 'MANIFEST.json is registered in the bundle data projection');
ok(
  JSON.stringify(entry.project(manifest)) === JSON.stringify(trimmed),
  'the plugin projection equals trimThreatManifest',
);

console.log(`trim-threat-manifest guard: ${checks} checks passed (removed: ${removedKeys.join(', ')})`);
