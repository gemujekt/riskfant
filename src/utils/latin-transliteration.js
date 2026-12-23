/**
 * @file utils/latin-transliteration.js
 * Single transliteration table for letters that Unicode does not decompose
 * (stroke letters such as L-stroke, dotless i, Cyrillic, Greek). Used by the
 * PDF text guard (export/pdf/pdf-text-safety.js) and by every export
 * file-name slug, so 'Lodz' with L-stroke becomes 'Lodz' in the PDF and in the
 * download name alike instead of silently losing the letter.
 *
 * All non-ASCII literals are written as \u escapes (typography check).
 *
 * @module utils/latin-transliteration
 */

/** Latin letters without a canonical decomposition (stroke letters etc.). */
export const LATIN_LETTER_MAP = new Map([
  ['\u0141', 'L'],
  ['\u0142', 'l'],
  ['\u0110', 'D'],
  ['\u0111', 'd'],
  ['\u0131', 'i'],
  ['\u0126', 'H'],
  ['\u0127', 'h'],
  ['\u0166', 'T'],
  ['\u0167', 't'],
  ['\u013f', 'L'],
  ['\u0140', 'l'],
  ['\u0138', 'q'],
  ['\u014a', 'N'],
  ['\u014b', 'n'],
  ['\u0189', 'D'],
  ['\u0256', 'd'],
  ['\u01e4', 'G'],
  ['\u01e5', 'g'],
  ['\u0180', 'b'],
  ['\u0197', 'I'],
  ['\u0268', 'i'],
  ['\u0259', 'e'],
  ['\u018f', 'E'],
  ['\u0254', 'o'],
  ['\u0186', 'O'],
  ['\u0261', 'g'],
]);

// Cyrillic (simplified ISO 9 / BGN, lower case; upper case derived below).
const CYRILLIC_LOWER = {
  '\u0430': 'a',
  '\u0431': 'b',
  '\u0432': 'v',
  '\u0433': 'g',
  '\u0434': 'd',
  '\u0435': 'e',
  '\u0451': 'e',
  '\u0436': 'zh',
  '\u0437': 'z',
  '\u0438': 'i',
  '\u0439': 'y',
  '\u043a': 'k',
  '\u043b': 'l',
  '\u043c': 'm',
  '\u043d': 'n',
  '\u043e': 'o',
  '\u043f': 'p',
  '\u0440': 'r',
  '\u0441': 's',
  '\u0442': 't',
  '\u0443': 'u',
  '\u0444': 'f',
  '\u0445': 'kh',
  '\u0446': 'ts',
  '\u0447': 'ch',
  '\u0448': 'sh',
  '\u0449': 'shch',
  '\u044a': '',
  '\u044b': 'y',
  '\u044c': '',
  '\u044d': 'e',
  '\u044e': 'yu',
  '\u044f': 'ya',
  '\u0454': 'ye',
  '\u0456': 'i',
  '\u0457': 'yi',
  '\u0491': 'g',
  '\u0452': 'dj',
  '\u0453': 'g',
  '\u0455': 'dz',
  '\u0458': 'j',
  '\u0459': 'lj',
  '\u045a': 'nj',
  '\u045b': 'c',
  '\u045c': 'k',
  '\u045e': 'u',
  '\u045f': 'dz',
};

// Greek (simplified ELOT 743 / BGN, lower case; accents are removed by NFD).
const GREEK_LOWER = {
  '\u03b1': 'a',
  '\u03b2': 'v',
  '\u03b3': 'g',
  '\u03b4': 'd',
  '\u03b5': 'e',
  '\u03b6': 'z',
  '\u03b7': 'i',
  '\u03b8': 'th',
  '\u03b9': 'i',
  '\u03ba': 'k',
  '\u03bb': 'l',
  '\u03bc': 'm',
  '\u03bd': 'n',
  '\u03be': 'x',
  '\u03bf': 'o',
  '\u03c0': 'p',
  '\u03c1': 'r',
  '\u03c2': 's',
  '\u03c3': 's',
  '\u03c4': 't',
  '\u03c5': 'y',
  '\u03c6': 'f',
  '\u03c7': 'ch',
  '\u03c8': 'ps',
  '\u03c9': 'o',
};

function addScript(map, lowerTable) {
  Object.entries(lowerTable).forEach(([lower, latin]) => {
    map.set(lower, latin);
    const upper = lower.toUpperCase();
    if (upper !== lower && !map.has(upper)) {
      map.set(upper, latin ? latin[0].toUpperCase() + latin.slice(1) : '');
    }
  });
}
addScript(LATIN_LETTER_MAP, CYRILLIC_LOWER);
addScript(LATIN_LETTER_MAP, GREEK_LOWER);

/**
 * Extra ASCII folds for WinAnsi letters that NFKD does not decompose. They are
 * representable in the PDF fonts (so the PDF guard keeps them) but not in an
 * ASCII file name.
 */
const ASCII_FILENAME_FOLDS = new Map([
  ['\u00df', 'ss'],
  ['\u1e9e', 'SS'],
  ['\u00e6', 'ae'],
  ['\u00c6', 'AE'],
  ['\u0153', 'oe'],
  ['\u0152', 'OE'],
  ['\u00f8', 'o'],
  ['\u00d8', 'O'],
  ['\u00f0', 'd'],
  ['\u00d0', 'D'],
  ['\u00fe', 'th'],
  ['\u00de', 'Th'],
]);

/**
 * Fold a value to ASCII letters as far as a faithful transliteration exists:
 * table letters, ligatures, then NFKD with combining marks removed. Characters
 * without a transliteration are kept (the caller's slug regex drops them).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function foldToAsciiLetters(value) {
  let out = '';
  // Invisible format characters (soft hyphen U+00AD, zero-width space/joiner,
  // word joiner, BOM) carry no letter: drop them before folding so that a
  // hyphenation hint never turns into a '-' in a file-name slug.
  for (const ch of String(value ?? '').replace(/\p{Cf}/gu, '')) {
    out += ASCII_FILENAME_FOLDS.get(ch) ?? LATIN_LETTER_MAP.get(ch) ?? ch;
  }
  return out.normalize('NFKD').replace(/\p{M}/gu, '');
}
