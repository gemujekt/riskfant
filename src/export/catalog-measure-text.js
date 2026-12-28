/**
 * @file export/catalog-measure-text.js
 * Catalog measures in the export language, one derivation for PDF and Word.
 *
 * Rule: a text taken over unchanged from the threat catalog (it equals the
 * German or the English catalog label, today's or a former one) is shown in the
 * report language; a text the user wrote or changed stays as entered (data language).
 * @module export/catalog-measure-text
 */

import { profileControlIdOf, profileControlTitle } from '../data/threats/profile-control.js';
import { tFor } from '../core/i18n.js';
import { formerMitigationLabelOf } from '../data/threats/mitigation-identity.js';
import { measureDisplayTitle } from '../measures/measure-display-title.js';

function normalizeName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function labelOf(mitigation, lang) {
  const key = mitigation?.labelKey;
  if (!key) return '';
  const value = tFor(key, lang);
  return value && value !== key ? value : '';
}

function candidateValues(mitigation) {
  return [
    mitigation?.label,
    mitigation?.text,
    mitigation?.title,
    mitigation?.id,
    labelOf(mitigation, 'de'),
    labelOf(mitigation, 'en'),
  ]
    .map(normalizeName)
    .filter(Boolean);
}

/**
 * Planned measure text of a threat assessment in the export language.
 * @param {{text?:string}|string} item planned item (or its text)
 * @param {{recommendedMitigations?:Array}} threat catalog threat
 * @param {'de'|'en'} lang
 */
export function resolvePlannedMeasureText(item, threat, lang) {
  const text = String(item?.text ?? item ?? '').trim();
  if (!text) return '';
  const fromProfile = profileControlTitle(profileControlIdOf(item), lang === 'en' ? 'en' : 'de');
  if (fromProfile) return fromProfile;
  const recommended = Array.isArray(threat?.recommendedMitigations)
    ? threat.recommendedMitigations
    : [];
  const key = normalizeName(text);
  const match =
    recommended.find((candidate) => candidateValues(candidate).includes(key)) ||
    recommended.find((candidate) => formerMitigationLabelOf(candidate, text));
  return (match && labelOf(match, lang)) || text;
}

/**
 * Title of a register measure in the export language: a title taken over
 * from the catalog (origin.catalogMitigationId, title equal to the German or
 * English catalog label) follows the report language.
 * @param {{title?:string, origin?:{catalogMitigationId?:string}}} measure
 * @param {'de'|'en'} lang
 */
export function localizedMeasureTitle(measure, lang) {
  // One derivation with the interface (register, detail): measures/measure-display-title.js.
  return measureDisplayTitle(measure, lang === 'en' ? 'en' : 'de');
}
