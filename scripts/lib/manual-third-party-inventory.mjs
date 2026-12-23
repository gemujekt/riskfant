// Explicit source/inline components outside the npm lockfile inventory.
// Preserve source attribution and do not assign these components npm purls.
export const MANUAL_THIRD_PARTY_COMPONENTS = Object.freeze([
  Object.freeze({
    name: 'Feather Icons',
    version: 'inline',
    license: 'MIT',
    scope: 'Inline-Asset',
    source: 'https://feathericons.com',
    licenseFile: 'scripts/lib/feather.LICENSE',
  }),
  Object.freeze({
    name: 'riskfant single-file inliner (derived from vite-plugin-singlefile)',
    version: '2.3.3-riskfant.1',
    license: 'MIT',
    scope: 'Build-Toolchain',
    source: 'https://github.com/richardtallent/vite-plugin-singlefile',
    licenseFile: 'scripts/vite-plugins/singlefile.LICENSE',
  }),
]);
