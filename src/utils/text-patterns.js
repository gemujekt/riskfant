/**
 * @file utils/text-patterns.js
 * @module utils/text-patterns
 *
 * Shared patterns of the text rules (interface, tables, documents). Texts come from project files,
 * imported catalogues and profiles, so every pattern here reads a text in linear time, whatever
 * it contains.
 *
 * A pattern such as `\s*,\s*` looks harmless, but on a long run of spaces without a comma the
 * search starts again at every single space and reads the rest of the run each time. Two remedies
 * are used: `(?<!\s)\s+` starts at the beginning of a run only, and plain string functions replace
 * patterns that only trim or split.
 */

/** A middle dot with the spaces around it. */
export const MIDDLE_DOT_SEPARATOR = /(?:(?<!\s)\s+)?\u00b7\s*/g;

/** A dash used as punctuation: em dash, spaced en dash, spaced hyphen. */
export const PUNCTUATION_DASH = /(?:(?<!\s)\s+)?\u2014\s*|(?<!\s)\s+[\u2013-]\s+/g;

// A spaced hyphen between two numbers ("9 - 10") is a range and stays. With several spaces after
// the first number the match begins at the second space; (?<=\d\s) keeps that extent.
const SPACED_WORD_HYPHEN =
  '(?<![\\s\\d])\\s+-\\s+|(?<=\\d\\s)\\s+-\\s+|(?<!\\s)\\s+-\\s+(?!\\d)';

/** A spaced hyphen between words. */
export const WORD_HYPHEN = new RegExp(SPACED_WORD_HYPHEN, 'g');

/** As PUNCTUATION_DASH, but a spaced hyphen between two numbers is left alone. */
export const INTERFACE_DASH = new RegExp(
  `(?:(?<!\\s)\\s+)?\\u2014\\s*|(?<!\\s)\\s+\\u2013\\s+|${SPACED_WORD_HYPHEN}`,
  'g',
);

/** The entries of a list, without surrounding spaces and without empty entries. */
export function listEntries(text, separator) {
  return String(text ?? '')
    .split(separator)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** The text without the given characters at its end. */
export function trimEndOf(text, characters) {
  let end = text.length;
  while (end > 0 && characters.includes(text[end - 1])) end -= 1;
  return text.slice(0, end);
}

/**
 * The text without a closing part and without the spaces in front of it.
 * @param {string} text
 * @param {RegExp} closing pattern that ends with `$` and does not begin with spaces
 */
export function cutEnd(text, closing) {
  const at = text.search(closing);
  return at < 0 ? text : text.slice(0, at).trimEnd();
}

/** The entries of a sentence such as "Supported: full backup, project file and package. ...". */
export function listAfterColon(text) {
  const colon = text.indexOf(':');
  if (colon < 0) return [];
  const [list, rest] = text.slice(colon + 1).split(/\.\s/, 2);
  if (rest === undefined) return [];
  return listEntries(list, /,\s*|(?<!\s)\s+(?:und|and)\s+/);
}

const SENTENCE_MARKS = '.:;!?';
const SPACE = /\s/;

/**
 * Reads the part of a sentence in front of a position, for the choice between a colon and a comma.
 * The returned function takes ascending positions and passes over the text once in total.
 * @param {string} text
 * @returns {(at: number) => {start: number, lead: string}} `start`: position of the mark that ends
 *   the previous sentence (-1 without one), `lead`: the text between this mark and the position
 */
export function sentenceLeadReader(text) {
  let read = 0;
  let mark = -1;
  let start = -1;
  let from = 0;
  return (at) => {
    for (; read < at; read += 1) if (SENTENCE_MARKS.includes(text[read])) mark = read;
    const current = mark >= 0 && mark + 1 < at && SPACE.test(text[mark + 1]) ? mark : -1;
    if (current !== start) {
      start = current;
      from = start + 1;
    }
    while (from < at && SPACE.test(text[from])) from += 1;
    return { start, lead: text.slice(from, at).trimEnd() };
  };
}
