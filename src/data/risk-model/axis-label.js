/**
 * @file data/risk-model/axis-label.js
 * @module data/risk-model/axis-label
 *
 * Long axis label in the target language for statically generated texts
 * (help/FAQ, quick start, PDF legend): the global i18n key (labelKey) takes
 * precedence over the descriptor label. The dictionaries are read directly so
 * the result does not depend on the boot order of the i18n system (FAQ texts
 * are created at module import).
 *
 * The descriptor itself stays unchanged and hash-bound; this way, for example,
 * the EN name of the protection need ("Protection Need") applies without
 * changing the risk model.
 */

import de from '../../i18n/de.js';
import en from '../../i18n/en.js';

const DICTIONARIES = Object.freeze({ de, en });

export function resolveAxisLabel(axis, lang) {
  if (!axis) return '';
  const language = lang === 'en' ? 'en' : 'de';
  const key = typeof axis.labelKey === 'string' ? axis.labelKey : '';
  const translated = key ? DICTIONARIES[language]?.[key] : '';
  if (typeof translated === 'string' && translated.trim()) return translated;
  const label = axis.label;
  if (label && typeof label === 'object') {
    return label[language] || label.de || label.en || String(axis.key || '');
  }
  return String(axis.key || '');
}
