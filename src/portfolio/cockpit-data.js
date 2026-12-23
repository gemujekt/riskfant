/**
 * @file src/portfolio/cockpit-data.js
 * @module portfolio/cockpit-data
 *
 * Injection seam for the project risk-model snapshot resolver. The
 * customization runtime installs its fingerprint-verifying resolver during
 * boot, so portfolio code never imports the preset registry itself. No
 * portfolio module reads the resolver at present.
 */

let projectRiskModelSnapshotResolver = null;

/** Installs (or, with a non-function, clears) the project risk-model snapshot resolver. */
export function installProjectRiskModelSnapshotResolver(resolver) {
  projectRiskModelSnapshotResolver = typeof resolver === 'function' ? resolver : null;
  return projectRiskModelSnapshotResolver !== null;
}
