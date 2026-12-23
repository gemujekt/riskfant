#!/usr/bin/env node
/**
 * Build-only Vite plugin rkfBundleDataProjectionPlugin (scripts/vite-plugins/bundle-data-projection.mjs).
 *
 * - load() serves the projection of the real data files; the result carries no repository paths or
 *   absolute paths and keeps the identity fields the runtime reads.
 * - generateBundle() fails closed when a registered file reached the module graph without
 *   projection (renamed path, other import form, plugin order).
 * - vite.config.js registers the plugin.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUNDLE_DATA_PROJECTIONS,
  projectBundleDataSource,
  rkfBundleDataProjectionPlugin,
} from '../scripts/vite-plugins/bundle-data-projection.mjs';
import { buildRegulatoryContentRelease } from '../src/data/regulatory-content-release.js';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const abs = (relativePath) => join(projectRoot, relativePath);

// Paths that must not reach the bundle: absolute user and temporary paths, and repository paths of
// documentation, scripts, sources, security records and tests. The data identifiers of the bundled
// threat catalogue (catalog.source.from / referenceMappingsFrom) are allowed: the application
// compares them to recognise catalogue files.
const FORBIDDEN_PATHS = [
  /(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+\/|\b[A-Za-z]:\\(?:Users|Documents and Settings)\\/,
  /\/private\/tmp\/|\/private\/var\/folders\/|\/var\/folders\/\w{2}\//,
  /(?<![\w./:@-])docs\/[\w-]+\//,
  /(?<![\w./:@-])scripts\/[\w./-]+\.(?:mjs|cjs|js|sh|py|ps1|LICENSE)\b/,
  /(?<![\w./:@-])(?:src|security|tests)\/[\w./-]+\.(?:js|mjs|cjs|json)\b/g,
];
const ALLOWED_SOURCE_IDENTIFIER = /^src\/data\/threats\/(?:catalog|reference-evidence)\.json$/;

function pathFindings(value) {
  const text = JSON.stringify(value);
  const findings = [];
  for (const re of FORBIDDEN_PATHS) {
    const global = re.global ? re : new RegExp(re.source, `${re.flags}g`);
    for (const match of text.matchAll(global)) {
      if (!ALLOWED_SOURCE_IDENTIFIER.test(match[0])) findings.push(match[0]);
    }
  }
  return findings;
}

assert.deepEqual(
  BUNDLE_DATA_PROJECTIONS.map((projection) => projection.source),
  [
    'src/core/content-assurance/approval-manifest.json',
    'src/data/threats/reference-evidence.json',
    'src/data/threats/mitigation-info-details.json',
    'src/data/threats/threat-relation-rationales.json',
    'src/data/threats/MANIFEST.json',
  ],
);

const plugin = rkfBundleDataProjectionPlugin({ rootDir: projectRoot });
assert.equal(plugin.apply, 'build', 'projection is build-only (dev/test read the source)');
assert.equal(plugin.enforce, 'pre', 'must run before vite:json');
assert.throws(() => rkfBundleDataProjectionPlugin(), /rootDir is required/);

plugin.buildStart();
assert.equal(plugin.load(abs('src/data/threats/catalog.json')), null, 'other files untouched');

const manifestPath = abs('src/core/content-assurance/approval-manifest.json');
const evidencePath = abs('src/data/threats/reference-evidence.json');
const projectedManifest = JSON.parse(plugin.load(`${manifestPath}?import`));
const projectedEvidence = JSON.parse(plugin.load(evidencePath));
const sourceManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

for (const [label, value] of [
  ['approval manifest', projectedManifest],
  ['reference evidence', projectedEvidence],
]) {
  assert.deepEqual(pathFindings(value), [], `${label} projection carries no repository paths`);
}
assert.equal(
  JSON.stringify(projectedManifest).includes('previousApproval'),
  false,
  'approval-history chains are not bundled',
);
assert.deepEqual(
  buildRegulatoryContentRelease(projectedManifest),
  buildRegulatoryContentRelease(sourceManifest),
  'runtime regulatory release identity is unchanged by the bundle projection',
);
assert.deepEqual(
  projectedEvidence.humanApproval,
  JSON.parse(readFileSync(evidencePath, 'utf8')).humanApproval,
  'the approval state of the evidence is bundled unchanged',
);

// Fail-closed: every registered file in the module graph must be projected.
const context = (ids) => ({
  getModuleIds: () => ids[Symbol.iterator](),
  error: (message) => {
    throw new Error(message);
  },
});
assert.doesNotThrow(() => plugin.generateBundle.call(context([manifestPath, evidencePath])));

const fresh = rkfBundleDataProjectionPlugin({ rootDir: projectRoot });
fresh.buildStart();
fresh.load(manifestPath);
assert.throws(
  () => fresh.generateBundle.call(context([manifestPath, evidencePath])),
  /entered the bundle without projection: src\/data\/threats\/reference-evidence\.json/,
);
assert.throws(
  () => projectBundleDataSource(BUNDLE_DATA_PROJECTIONS[0], '{not json'),
  /is not valid JSON/,
);

// Catalogue sidecars: only the repository description is dropped, every data field stays
// unchanged and the result carries no repository paths.
for (const source of [
  'src/data/threats/mitigation-info-details.json',
  'src/data/threats/threat-relation-rationales.json',
]) {
  const original = JSON.parse(readFileSync(abs(source), 'utf8'));
  const projected = JSON.parse(plugin.load(abs(source)));
  assert.equal('description' in projected, false, `${source}: description dropped`);
  const rest = { ...original };
  delete rest.description;
  assert.deepEqual(projected, rest, `${source}: data fields unchanged`);
  assert.deepEqual(pathFindings(projected), [], `${source}: no repository paths`);
}

const viteConfig = readFileSync(abs('vite.config.js'), 'utf8');
assert.match(viteConfig, /rkfBundleDataProjectionPlugin\(\{ rootDir: __dirname \}\)/);

console.log('Bundle data projection plugin: projected, without repository paths, fail-closed PASS');
