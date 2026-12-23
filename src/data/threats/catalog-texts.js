/**
 * @file data/threats/catalog-texts.js
 * @module data/threats/catalog-texts
 *
 * Texts of an own (imported) threat catalogue.
 *
 * The shipped catalogue holds dictionary keys only; every view and every export
 * resolves a text through its key. An own catalogue brings the texts themselves,
 * as one string or as `{ de, en }`. This module gives such a text its own
 * dictionary entry, so lists, search, results and reports show it without
 * knowing where it comes from, in both languages:
 *
 *  - A text equal to the shipped one keeps the shipped key.
 *  - Any other text gets the key `catalog.own.<hash of the text>`. The key
 *    depends on the content only: two assessments with different catalogues
 *    never overwrite each other's texts.
 *
 * The texts stay in the stored catalogue (`texts`); reading it registers them
 * again. They are plain text everywhere, never markup.
 */

import { hasTranslation, registerTranslations, tFor } from '../../core/i18n.js';

const OWN_PREFIX = 'catalog.own.';
const LANGUAGES = ['de', 'en'];

/** True for the dictionary key of a text of an own catalogue. */
export const isOwnCatalogTextKey = (key) => String(key || '').startsWith(OWN_PREFIX);

/**
 * A catalogue text as `{ de, en }`. One language stands in for a missing one.
 * @param {unknown} value string or `{ de, en }`
 * @param {number} maxLength
 * @returns {{de:string,en:string}|null} null without a text
 */
export function catalogText(value, maxLength) {
  const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, maxLength) : '');
  if (typeof value === 'string') {
    const text = clean(value);
    return text ? { de: text, en: text } : null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const de = clean(value.de);
  const en = clean(value.en);
  return de || en ? { de: de || en, en: en || de } : null;
}

const squash = (text) => String(text).replace(/\s+/g, ' ').trim();

function isShippedText(text, key, singleText) {
  if (!key || isOwnCatalogTextKey(key)) return false;
  if (!LANGUAGES.every((lang) => hasTranslation(key, lang))) return false;
  const same = (lang) => squash(text[lang]) === squash(tFor(key, lang));
  return singleText ? LANGUAGES.some(same) : LANGUAGES.every(same);
}

/** 64-bit content hash (two FNV-1a runs), 16 hex characters. */
function contentHash(text) {
  return [0x811c9dc5, 0x01000193 ^ 0x5bd1e995]
    .map((seed) => {
      let hash = seed >>> 0;
      for (let i = 0; i < text.length; i += 1) {
        hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
      }
      return hash.toString(16).padStart(8, '0');
    })
    .join('');
}

/**
 * Dictionary key of a catalogue text.
 * @param {{de:string,en:string}} text
 * @param {string[]} shippedKeys keys the shipped catalogue uses for this field
 * @returns {{key: string, own: boolean}}
 */
export function resolveCatalogTextKey(text, shippedKeys) {
  const singleText = text.de === text.en;
  const shipped = shippedKeys.find((key) => isShippedText(text, key, singleText));
  if (shipped) return { key: shipped, own: false };
  const key = `${OWN_PREFIX}${contentHash(`${text.de}\u0000${text.en}`)}`;
  registerTranslations('de', { [key]: text.de });
  registerTranslations('en', { [key]: text.en });
  return { key, own: true };
}

/** Both languages of a dictionary key, or null when the dictionary does not know it. */
export function catalogTextOfKey(key) {
  if (!key || !LANGUAGES.every((lang) => hasTranslation(key, lang))) return null;
  return { de: tFor(key, 'de'), en: tFor(key, 'en') };
}
