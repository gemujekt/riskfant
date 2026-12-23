// Missing values and ranges of the step interface in words: a missing value reads "not specified" / "not assessed", never a lone dash; a range
// reads "0 bis 5" / "0 to 5", never "0-5". Texts in src/i18n/de.js and en.js (common.empty.*,
// common.range).
import { t } from '../core/i18n.js';

/** Contexts with their own empty text. */
// pending and notApplicable are the short forms for narrow score columns (comparison list).
export const EMPTY_WORD_KINDS = Object.freeze([
  'notSpecified',
  'notRated',
  'notComparable',
  'pending',
  'notApplicable',
]);

/** Empty text of a context in the interface language. */
export function emptyWord(kind = 'notSpecified') {
  if (!EMPTY_WORD_KINDS.includes(kind)) throw new Error(`Unknown empty-value kind: ${kind}`);
  return t(`common.empty.${kind}`);
}

/** "0 bis 5" / "0 to 5"; a single value when both ends are equal. */
export function rangeWords(min, max) {
  return min === max ? String(min) : t('common.range', { min, max });
}

/**
 * A text with its single-digit scale ranges in words: the model labels of the risk-model registry write
 * "SB 0–3"; dialogs that follow the text rule show "SB 0 bis 3" / "SB 0 to 3". Longer numbers
 * (years, identifiers) stay as they are.
 */
export function scaleRangesInWords(text) {
  return String(text ?? '').replace(
    /(?<![\d\u2013])(\d)\u2013(\d)(?![\d\u2013])/g,
    (match, min, max) => rangeWords(min, max),
  );
}

// Placeholders that producers write for "no value" (src/core/system-data.js keeps "-" in its
// Step-1 shape, and autosaves, older project and baseline files carry it). The shapes stay
// as they are (contract); the display reads them as missing.
const DASH_PLACEHOLDERS = Object.freeze(['-', '\u2013', '\u2014']);

/** True when a value is missing: empty, or only a dash placeholder of an older producer. */
export function isMissingValue(value) {
  const text = String(value ?? '').trim();
  return !text || DASH_PLACEHOLDERS.includes(text);
}

/** The value, or the empty text of its context when it is missing (see isMissingValue). */
export function valueOrEmptyWord(value, kind = 'notSpecified') {
  return isMissingValue(value) ? emptyWord(kind) : String(value).trim();
}
