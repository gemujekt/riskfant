/**
 * @file data/threats/mitigation-identity.js
 * @module data/threats/mitigation-identity
 *
 * SPA bridge of the planned-mitigation identity resolver.
 * The resolution logic lives in
 * `@riskfant/domain-core/threats` (`mitigation-identity.ts`); this module supplies
 * the SPA data: current labels from a caller-provided text resolver.
 *
 * The bridge never imports the i18n runtime, so pure modules such as the
 * project-file codec can inject their own text resolver. Callers with a live UI
 * pass `tFor`-style resolvers.
 */

import {
  normalizeMitigationMatchText,
  resolvePlannedRecommendationIdentity,
} from '@riskfant/domain-core/threats';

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
 * Resolve a planned catalogue item to its stable control ID.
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
