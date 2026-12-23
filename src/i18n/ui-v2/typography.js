/**
 * @file i18n/ui-v2/typography.js
 * One rule for the ellipsis in all texts of the new interface:
 * after a complete word the ellipsis follows a space, in German and English alike
 * ("Wird gespeichert …", "Antwort eingeben …", "Saving …"). This is the form the texts of the new
 * interface use; texts of de.js/en.js and of the content packages (evidence placeholders of the
 * EU AI Act package) are brought to the same form when the new interface registers them, so the
 * packages themselves stay unchanged.
 */

const WORD_BEFORE_ELLIPSIS = /([\p{L}\p{N}])…/gu;

/** The text with a space between a word and a following ellipsis. */
export const spacedEllipsis = (text) =>
  typeof text === 'string' && text.includes('…')
    ? text.replace(WORD_BEFORE_ELLIPSIS, '$1 …')
    : text;

/** A copy of a dictionary with the ellipsis rule applied to every text. */
export const typesetMessages = (dict) =>
  Object.fromEntries(Object.entries(dict).map(([k, v]) => [k, spacedEllipsis(v)]));
