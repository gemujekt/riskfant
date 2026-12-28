/**
 * @file export/catalog-license.js
 * License sentence for the catalogue texts of a report. Only texts of the riskfant catalogue are under
 * CC BY 4.0. An own catalogue brings its own texts, which a report must neither attribute to riskfant
 * nor put under a license.
 * @module export/catalog-license
 */

import { getCatalog } from '../data/threats/index.js';
import { isOwnCatalogTextKey } from '../data/threats/catalog-texts.js';

const TEXT_KEYS = Object.freeze([
  'nameKey',
  'summaryKey',
  'descriptionKey',
  'descKey',
  'impactKey',
  'exampleKey',
  'assessmentNoteKey',
]);

/** Dictionary keys of all texts of a catalogue; an imported text has a key of its own. */
const textKeysOf = (catalog) =>
  (catalog?.threats || []).flatMap((threat) =>
    [
      ...TEXT_KEYS.map((name) => threat[name]),
      ...(threat.recommendedMitigations || []).map((mitigation) => mitigation?.labelKey),
    ].filter(Boolean),
  );

/**
 * Dictionary key of the license sentence: for riskfant texts only, for riskfant texts beside own ones,
 * or '' for a catalogue without any riskfant text.
 * @param {object} [catalog] catalogue of the report
 */
export function catalogLicenseTextKey(catalog = getCatalog()) {
  const keys = textKeysOf(catalog);
  if (!keys.some(isOwnCatalogTextKey)) return 'pdf.shared.legalSection5Text';
  return keys.every(isOwnCatalogTextKey) ? '' : 'pdf.shared.legalSection5TextPartial';
}
