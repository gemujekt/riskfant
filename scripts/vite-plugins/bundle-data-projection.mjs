/**
 * @file scripts/vite-plugins/bundle-data-projection.mjs
 * Build plugin: the bundle receives the views of scripts/lib/data-projections.mjs instead of the
 * complete repository data files listed in BUNDLE_DATA_PROJECTIONS. The source files stay
 * unchanged; vite:json turns the projected JSON into the module as usual.
 *
 * If a registered source reaches the module graph without having been projected (renamed path,
 * another import form, plugin order), the build fails in generateBundle.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  projectContentApprovalManifest,
  projectReferenceEvidenceForBundle,
  trimThreatManifest,
  withoutRepositoryDescription,
} from '../lib/data-projections.mjs';
import { normalizeViteId } from './normalize-vite-id.mjs';

export const BUNDLE_DATA_PROJECTIONS = Object.freeze([
  Object.freeze({
    source: 'src/core/content-assurance/approval-manifest.json',
    project: projectContentApprovalManifest,
  }),
  Object.freeze({
    source: 'src/data/threats/reference-evidence.json',
    project: projectReferenceEvidenceForBundle,
  }),
  ...[
    'src/data/threats/mitigation-info-details.json',
    'src/data/threats/threat-relation-rationales.json',
  ].map((source) => Object.freeze({ source, project: withoutRepositoryDescription })),
  Object.freeze({
    source: 'src/data/threats/MANIFEST.json',
    project: (manifest) => trimThreatManifest(manifest).manifest,
  }),
]);

function normalizedPath(value) {
  return normalizeViteId(path.normalize(String(value || ''))).split('?')[0];
}

/** Pure projection of one registered source text (used by the plugin and the tests). */
export function projectBundleDataSource(projection, rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    throw new Error(
      `[rkf-bundle-data-projection] ${projection.source} is not valid JSON: ${error.message}`,
    );
  }
  return JSON.stringify(projection.project(parsed));
}

export function rkfBundleDataProjectionPlugin({
  rootDir,
  projections = BUNDLE_DATA_PROJECTIONS,
} = {}) {
  if (!rootDir) throw new Error('[rkf-bundle-data-projection] rootDir is required');
  const registry = new Map(
    projections.map((projection) => [
      normalizedPath(path.resolve(rootDir, projection.source)),
      projection,
    ]),
  );
  const projected = new Set();

  return {
    name: 'rkf-bundle-data-projection',
    apply: 'build',
    // Before vite:json, which would otherwise load the complete source file.
    enforce: 'pre',
    buildStart() {
      projected.clear();
    },
    load(id) {
      const filePath = normalizedPath(id);
      const projection = registry.get(filePath);
      if (!projection) return null;
      const output = projectBundleDataSource(projection, fs.readFileSync(filePath, 'utf8'));
      projected.add(filePath);
      return output;
    },
    generateBundle() {
      const moduleIds = typeof this.getModuleIds === 'function' ? [...this.getModuleIds()] : [];
      const unprojected = moduleIds
        .map(normalizedPath)
        .filter((filePath) => registry.has(filePath) && !projected.has(filePath));
      if (unprojected.length) {
        this.error(
          `[rkf-bundle-data-projection] data file(s) entered the bundle without projection: ${[
            ...new Set(unprojected.map((filePath) => registry.get(filePath).source)),
          ].join(', ')}`,
        );
      }
    },
  };
}
