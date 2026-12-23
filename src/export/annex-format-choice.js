// Preselection of the Annex IV / OSCAL export picker, shared by both interfaces.
// Pure (no imports), so the dialog in annex-export-ui.js, the src/ui-v2 dialog and the tests use
// one derivation instead of two copies.

/** Formats of the Annex IV dialog in display order (values of annex-export-run.js). */
export const ANNEX_FORMAT_ORDER = Object.freeze([
  'annex-iv',
  'oscal',
  'oscal-split',
  'operator-dossier',
]);

/**
 * Preselected format: the first one that fits the current classification and role. A format marked
 * not applicable is never the default (choosing it leads straight into the not-applicable
 * confirmation). `map` is the result of previewAnnexFormats(); without a map the neutral OSCAL
 * mapping is chosen, because it always applies.
 */
export function defaultAnnexFormat(map) {
  if (!map || typeof map !== 'object') return 'oscal';
  return ANNEX_FORMAT_ORDER.find((f) => map[f] && map[f].applies !== false) || 'oscal';
}
