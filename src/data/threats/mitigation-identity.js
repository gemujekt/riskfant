/**
 * @file data/threats/mitigation-identity.js
 * @module data/threats/mitigation-identity
 *
 * SPA bridge of the planned-mitigation identity resolver.
 * The resolution logic lives in
 * `@riskfant/domain-core/threats` (`mitigation-identity.ts`); this module supplies
 * the SPA data: current labels from a caller-provided text resolver and the
 * former labels of the shipped catalogue (mitigation-former-labels.json).
 *
 * The bridge never imports the i18n runtime, so pure modules such as the
 * project-file codec can inject their own text resolver. Callers with a live UI
 * pass `tFor`-style resolvers.
 */

import {
  normalizeMitigationMatchText,
  resolvePlannedRecommendationIdentity,
} from '@riskfant/domain-core/threats';
import FORMER_LABELS from './mitigation-former-labels.json' with { type: 'json' };

export { normalizeMitigationMatchText };

const LABEL_LANGUAGES = Object.freeze([undefined, 'de', 'en']);

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Current labels of one catalogue mitigation: literal label/title/text plus the
 * translated label key in the active language, DE and EN.
 *
 * @param {object|null|undefined} mitigation
 * @param {((labelKey: string, language?: string) => unknown)|undefined} resolveText
 * @returns {string[]}
 */
export function currentMitigationLabels(mitigation, resolveText) {
  if (!mitigation || typeof mitigation !== 'object') return [];
  const labels = [mitigation.label, mitigation.title, mitigation.text].map(cleanText);
  const labelKey = cleanText(mitigation.labelKey);
  if (labelKey && typeof resolveText === 'function') {
    for (const language of LABEL_LANGUAGES) {
      let value = '';
      try {
        value = cleanText(resolveText(labelKey, language));
      } catch {
        value = '';
      }
      if (value && value !== labelKey) labels.push(value);
    }
  }
  return labels.filter(Boolean);
}

/**
 * Former labels of one mitigation of the shipped catalogue, newest first. A
 * mitigation of an own catalogue with the same ID has its own text and gets none.
 *
 * @param {object|null|undefined} mitigation
 * @returns {ReadonlyArray<{ until: string, de: string, en: string }>}
 */
export function formerMitigationLabels(mitigation) {
  const id = cleanText(mitigation?.id);
  const shipped = cleanText(mitigation?.labelKey) === `threat.${id}`;
  return shipped && Object.hasOwn(FORMER_LABELS.labels, id) ? FORMER_LABELS.labels[id] : [];
}

/**
 * Former label of a mitigation with this text in German or English, with both
 * languages, or null.
 *
 * @param {object|null|undefined} mitigation
 * @param {unknown} text
 * @returns {{ until: string, de: string, en: string }|null}
 */
export function formerMitigationLabelOf(mitigation, text) {
  const labels = formerMitigationLabels(mitigation);
  if (!labels.length) return null;
  const expected = normalizeMitigationMatchText(text);
  return (
    labels.find((label) =>
      [label.de, label.en].some((value) => normalizeMitigationMatchText(value) === expected),
    ) || null
  );
}

/**
 * Resolve a planned catalogue item to its stable control ID: by the ID of the
 * item, its current label or a former one.
 *
 * @param {object|null|undefined} threat - catalogue threat with recommendedMitigations
 * @param {object|null|undefined} item - planned item ({ source, text, controlId? })
 * @param {{ resolveText?: (labelKey: string, language?: string) => unknown }} [options]
 * @returns {{ controlId: string, via: string, ambiguous: boolean }}
 */
export function resolveCatalogMitigationIdentity(threat, item, options = {}) {
  const { resolveText } = options;
  return resolvePlannedRecommendationIdentity(threat, item, {
    labelCandidates: (mitigation) => currentMitigationLabels(mitigation, resolveText),
    formerLabelCandidates: (mitigation) =>
      formerMitigationLabels(mitigation).flatMap(({ de, en }) => [de, en]),
  });
}

/**
 * Control ID of {@link resolveCatalogMitigationIdentity}; `''` if unresolved.
 *
 * @param {object|null|undefined} threat
 * @param {object|null|undefined} item
 * @param {{ resolveText?: (labelKey: string, language?: string) => unknown }} [options]
 * @returns {string}
 */
export function resolveCatalogPlannedControlId(threat, item, options = {}) {
  return resolveCatalogMitigationIdentity(threat, item, options).controlId;
}
