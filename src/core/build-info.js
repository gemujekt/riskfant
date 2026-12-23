/**
 * @file core/build-info.js
 * @module core/build-info
 *
 * Single source of truth for the BUILD provenance of this artifact (product
 * name, release version, brand id). Every export that states
 * "which app version produced this file" reads it here instead of growing its
 * own ad-hoc resolver.
 *
 * Sources, in order:
 *   1. `import.meta.env.VITE_RKF_VERSION` - set by vite.config.js from
 *      package.json#version.
 *   2. `__RKF_BRAND__.meta.version` - the same package version as a label
 *      ("v1.2.3"), injected by vite.config.js.
 *   3. 'dev' - plain-node tooling / tests without a Vite build.
 *
 * Only a semantic version (x.y.z[-pre]) is accepted from a source; anything
 * else falls through. The result is never null. Pure: no DOM access; env and
 * brand config are injectable for Node tests.
 *
 * The analysis-state JSON carries no app version of its own; exports carry it
 * additively as `generator` (see buildGeneratorStamp).
 */

/* global __RKF_BRAND__ */

export const PRODUCT_NAME = 'riskfant';
export const DEV_BUILD_VERSION = 'dev';

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Normalize a candidate version: trim, strip a leading "v", accept only a
 * semantic version. Returns '' for anything else.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeBuildVersion(value) {
  if (typeof value !== 'string') return '';
  const stripped = value.trim().replace(/^v/i, '');
  return SEMVER_RE.test(stripped) ? stripped : '';
}

function defaultEnv() {
  try {
    // Statically replaced by Vite; undefined (TypeError) in plain Node.
    return { VITE_RKF_VERSION: import.meta.env.VITE_RKF_VERSION };
  } catch {
    return {};
  }
}

function defaultBrandConfig() {
  try {
    if (typeof __RKF_BRAND__ !== 'undefined') return __RKF_BRAND__;
  } catch {
    /* not defined outside a Vite build */
  }
  return null;
}

/**
 * Resolve the build provenance.
 *
 * @param {{env?: object|null, brandConfig?: object|null}} [options]
 * @returns {Readonly<{appName: string, version: string, versionLabel: string, brandId: string, source: 'build'|'dev'}>}
 */
export function getBuildInfo({ env, brandConfig } = {}) {
  const resolvedEnv = env === undefined ? defaultEnv() : env || {};
  const resolvedBrand = brandConfig === undefined ? defaultBrandConfig() : brandConfig || null;
  const fromEnv = normalizeBuildVersion(resolvedEnv?.VITE_RKF_VERSION);
  const fromBrand = normalizeBuildVersion(resolvedBrand?.meta?.version);
  const version = fromEnv || fromBrand || DEV_BUILD_VERSION;
  const brandId = String(resolvedBrand?.meta?.id || '').trim();
  return Object.freeze({
    appName: PRODUCT_NAME,
    version,
    versionLabel: version === DEV_BUILD_VERSION ? DEV_BUILD_VERSION : `v${version}`,
    brandId,
    source: version === DEV_BUILD_VERSION ? 'dev' : 'build',
  });
}

/** True when the resolved version is a real release version (not 'dev'). */
export function isReleaseBuildVersion(version) {
  return normalizeBuildVersion(version) !== '';
}

/**
 * Additive `generator` stamp for exports (combined JSON download,
 * Evidence-Bundle state). Never written into autosave/commit payloads.
 *
 * @param {{buildInfo?: object}} [options]
 * @returns {{name: string, version: string, brand: string}}
 */
export function buildGeneratorStamp({ buildInfo = getBuildInfo() } = {}) {
  return {
    name: buildInfo.appName,
    version: buildInfo.version,
    brand: buildInfo.brandId,
  };
}

/**
 * PDF `creator` metadata with the build version (every PDF names
 * the app version that produced it). The `producer` field stays with jsPDF
 * (the library that serialized the file). Deterministic per build.
 *
 * @param {{buildInfo?: object}} [options]
 * @returns {string} e.g. "riskfant v1.2.3 PDF Export"
 */
export function buildPdfCreator({ buildInfo = getBuildInfo() } = {}) {
  return `${buildInfo.appName} ${buildInfo.versionLabel} PDF Export`;
}
