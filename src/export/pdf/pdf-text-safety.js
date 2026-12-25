/**
 * @file export/pdf/pdf-text-safety.js
 * Central Unicode safety net for every jsPDF document.
 *
 * The reports use only the jsPDF standard fonts (Helvetica, WinAnsiEncoding).
 * As soon as a single string contains one character outside WinAnsi, jsPDF
 * writes the WHOLE string as UTF-16 into a single-byte font: the line turns
 * into garbage and measured width and rendered width diverge (header
 * overflow). By design there is no embedded font; instead a deterministic
 * per-character transliteration runs in one place.
 *
 *  - `toPdfSafeText(value, stats)` is a pure function working per grapheme:
 *     1. WinAnsi characters (incl. the 27 cp1252 specials) stay unchanged.
 *     2. Invisible format characters (ZWSP, ZWJ, variation selectors, BOM)
 *        are removed, space variants become a plain space.
 *     3. Typographic symbols with a faithful ASCII equivalent (arrows,
 *        comparison signs, dash variants) are normalized silently.
 *     4. Letters are transliterated: explicit table (Polish/Croatian/Turkish
 *        specials, Cyrillic, Greek), NFKC (math alphanumerics, fullwidth,
 *        ligatures) and NFD with combining marks removed (c-caron -> c).
 *     5. Everything else (emoji clusters, CJK, other scripts) becomes exactly
 *        one '?' per grapheme cluster.
 *    Steps 4 and 5 are counted in `stats.replaced` (lossy for the reader) and
 *    feed the document-information note; step 2/3 are counted separately in
 *    `stats.normalized` and never trigger the note.
 *  - `installPdfTextGuard(jsPDF)` registers (idempotently) a jsPDF
 *    'initialized' hook that wraps the per-document text entry points
 *    (text, splitTextToSize, getTextWidth, getStringUnitWidth,
 *    setProperties/setDocumentProperties, outline.add). Measuring and
 *    rendering therefore always see the same string, for the report
 *    generators, autoTable and any other jsPDF caller alike.
 *    Only `text()` counts into `doc.__pdfTextStats`; measuring calls run
 *    several times per string and would inflate the number.
 *
 * All non-ASCII literals in this file are written as \u escapes.
 *
 * @module export/pdf/pdf-text-safety
 */

import { LATIN_LETTER_MAP } from '../../utils/latin-transliteration.js';
import { sealedExportText } from '../export-text-rules.js';
import { hasSealedText, unsealVerbatim } from '../../core/verbatim-text.js';

const GUARD_MARK = '__riskfantPdfTextGuardInstalled';
const DOC_MARK = '__riskfantPdfTextGuarded';

/** The 27 cp1252 code points in 0x80-0x9F that WinAnsiEncoding can render. */
const CP1252_SPECIALS = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178,
]);

function isAllowedCodePoint(cp) {
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d) return true;
  if (cp >= 0x20 && cp <= 0x7e) return true;
  // U+00AD (soft hyphen) is WinAnsi, but jsPDF never hyphenates on it: it
  // would render as a visible hyphen mid-word, so it is treated as invisible.
  if (cp === 0xad) return false;
  if (cp >= 0xa0 && cp <= 0xff) return true;
  // Sealed characters of user input (core/verbatim-text.js); the document guard below puts the
  // originals back before anything is measured or drawn.
  if (cp >= 0xfdd8 && cp <= 0xfde2) return true;
  return CP1252_SPECIALS.has(cp);
}

// Fast path: a string made only of allowed characters is returned unchanged.
const SAFE_STRING_RE =
  /^[\t\n\r -~\u00a0-\u00ac\u00ae-\u00ff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178\ufdd8-\ufde2]*$/;

/** Invisible format characters that are dropped. */
const INVISIBLE_RE =
  /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff]|\udb40[\udc00-\udcff]/g;

/** Space variants that become one plain space. */
const SPACE_RE = /[\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;

/**
 * Typographic symbols with a faithful ASCII/WinAnsi equivalent. Normalized
 * silently (no reader-visible loss, no document-information note).
 */
const SYMBOL_MAP = new Map([
  ['\u2010', '-'],
  ['\u2011', '-'],
  ['\u2012', '-'],
  ['\u2015', '-'],
  // The real minus sign (export-text-rules) has no WinAnsi code point; the
  // en dash is the glyph Helvetica sets at digit width for it.
  ['\u2212', '\u2013'],
  ['\u2043', '-'],
  ['\u2190', '<-'],
  ['\u2192', '->'],
  ['\u2194', '<->'],
  ['\u21d0', '<='],
  ['\u21d2', '=>'],
  ['\u21d4', '<=>'],
  ['\u2264', '<='],
  ['\u2265', '>='],
  ['\u2260', '!='],
  ['\u2248', '~'],
  ['\u2032', "'"],
  ['\u2033', '"'],
  ['\u201b', "'"],
  ['\u201f', '"'],
  ['\u2044', '/'],
  ['\u2215', '/'],
  ['\u2219', '\u00b7'],
  ['\u22c5', '\u00b7'],
  ['\u2023', '\u2022'],
  ['\u25cf', '\u2022'],
  ['\u25aa', '\u2022'],
  ['\u2713', 'x'],
  ['\u2714', 'x'],
  ['\u2717', '-'],
  ['\u2718', '-'],
]);

/** Letters without a canonical decomposition (shared with export file names). */
const LETTER_MAP = LATIN_LETTER_MAP;

const COMBINING_MARK_RE = /\p{M}/gu;

function allAllowed(text) {
  for (const ch of text) {
    if (!isAllowedCodePoint(ch.codePointAt(0))) return false;
  }
  return true;
}

let cachedSegmenter;
function graphemes(text) {
  if (cachedSegmenter === undefined) {
    try {
      cachedSegmenter =
        typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
          ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
          : null;
    } catch {
      cachedSegmenter = null;
    }
  }
  if (cachedSegmenter) {
    return Array.from(cachedSegmenter.segment(text), (part) => part.segment);
  }
  // Fallback for engines without Intl.Segmenter: code points, with trailing
  // combining marks / joiners kept on the preceding base character.
  const clusters = [];
  for (const ch of text) {
    const glue = /\p{M}|[\u200d\ufe00-\ufe0f]/u.test(ch);
    const prev = clusters.length ? clusters[clusters.length - 1] : '';
    if (glue && clusters.length) clusters[clusters.length - 1] = prev + ch;
    else if (prev.endsWith('\u200d')) clusters[clusters.length - 1] = prev + ch;
    else clusters.push(ch);
  }
  return clusters;
}

/**
 * Transliterate one code point that is not WinAnsi. Returns the replacement
 * and whether it is a silent symbol normalization; null when unrepresentable.
 */
function mapCodePoint(ch) {
  if (SYMBOL_MAP.has(ch)) return { text: SYMBOL_MAP.get(ch), symbol: true };
  if (LETTER_MAP.has(ch)) return { text: LETTER_MAP.get(ch), symbol: false };
  const nfkc = ch.normalize('NFKC');
  if (nfkc !== ch) {
    if (allAllowed(nfkc)) return { text: nfkc, symbol: false };
    const nested = Array.from(nfkc).map((part) =>
      isAllowedCodePoint(part.codePointAt(0)) ? { text: part, symbol: true } : mapCodePoint(part),
    );
    if (nested.every(Boolean)) {
      return { text: nested.map((part) => part.text).join(''), symbol: false };
    }
  }
  const stripped = ch.normalize('NFD').replace(COMBINING_MARK_RE, '');
  if (stripped && stripped !== ch) {
    if (allAllowed(stripped)) return { text: stripped, symbol: false };
    if (LETTER_MAP.has(stripped)) return { text: LETTER_MAP.get(stripped), symbol: false };
  }
  return null;
}

function bump(stats, key, amount = 1) {
  if (stats && typeof stats === 'object') stats[key] = (stats[key] || 0) + amount;
}

function transliterateCluster(cluster, stats) {
  const composed = cluster.normalize('NFC');
  if (allAllowed(composed)) {
    if (composed !== cluster) bump(stats, 'normalized');
    return composed;
  }
  const visible = composed.replace(INVISIBLE_RE, '').replace(SPACE_RE, ' ');
  if (!visible) {
    bump(stats, 'normalized');
    return '';
  }
  if (allAllowed(visible)) {
    bump(stats, 'normalized');
    return visible;
  }
  let out = '';
  let lossy = false;
  for (const ch of visible) {
    if (isAllowedCodePoint(ch.codePointAt(0))) {
      out += ch;
      continue;
    }
    if (/\p{M}/u.test(ch)) {
      // A combining mark on an otherwise representable base is dropped.
      lossy = true;
      continue;
    }
    const mapped = mapCodePoint(ch);
    if (!mapped) {
      bump(stats, 'replaced');
      bump(stats, 'unrepresentable');
      return '?';
    }
    if (!mapped.symbol) lossy = true;
    out += mapped.text;
  }
  if (lossy) {
    bump(stats, 'replaced');
    bump(stats, 'transliterated');
  } else {
    bump(stats, 'normalized');
  }
  return out;
}

/**
 * Make a value safe for the jsPDF standard fonts (WinAnsiEncoding).
 * Pure and idempotent: toPdfSafeText(toPdfSafeText(x)) === toPdfSafeText(x).
 *
 * @param {unknown} value
 * @param {{replaced?:number, unrepresentable?:number, transliterated?:number, normalized?:number}} [stats]
 *   optional counter object, mutated in place
 * @returns {string}
 */
export function toPdfSafeText(value, stats) {
  const text = value == null ? '' : String(value);
  if (SAFE_STRING_RE.test(text)) return text;
  let out = '';
  for (const cluster of graphemes(text)) {
    out += transliterateCluster(cluster, stats);
  }
  return out;
}

/** True when the string needs no transliteration. */
export function isPdfSafeText(value) {
  return SAFE_STRING_RE.test(value == null ? '' : String(value));
}

/** Empty counter object for {@link toPdfSafeText}. */
export function createPdfTextStats() {
  return { replaced: 0, unrepresentable: 0, transliterated: 0, normalized: 0 };
}

/**
 * Count the reader-visible replacements over a set of raw source values
 * (strings, arrays, plain objects; walked recursively, each distinct string
 * once). Used as a pre-pass before the document-information section is drawn,
 * so the note also covers text that is rendered on later pages.
 *
 * @param {...unknown} sources
 * @returns {{replaced:number, unrepresentable:number, transliterated:number, normalized:number}}
 */
export function countPdfTextReplacements(...sources) {
  const stats = createPdfTextStats();
  const seenStrings = new Set();
  const seenObjects = new WeakSet();
  const visit = (value, depth) => {
    if (value == null || depth > 12) return;
    if (typeof value === 'string') {
      if (seenStrings.has(value)) return;
      seenStrings.add(value);
      toPdfSafeText(value, stats);
      return;
    }
    if (typeof value !== 'object') return;
    if (seenObjects.has(value)) return;
    seenObjects.add(value);
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }
    Object.values(value).forEach((item) => visit(item, depth + 1));
  };
  sources.forEach((source) => visit(source, 0));
  return stats;
}

/**
 * Text that reaches a guarded document: the shared export text rules
 * (export-text-rules.js) first, then WinAnsi.
 */
function documentText(value, stats) {
  return unsealVerbatim(toPdfSafeText(sealedExportText(value), stats));
}

/**
 * Wrap a text with sealed user input: the original characters are measured, the returned lines are
 * sealed again, so the next pass of the rules (drawing the line) leaves them alone.
 */
function splitSealedText(value, split) {
  const sealed = toPdfSafeText(sealedExportText(value));
  const plain = unsealVerbatim(sealed);
  const lines = split(plain);
  if (!hasSealedText(sealed) || !Array.isArray(lines)) return lines;
  let at = 0;
  return lines.map((line) => {
    const start = plain.indexOf(line, at);
    if (start < 0) return line;
    at = start + line.length;
    return sealed.slice(start, at);
  });
}

function sanitizeTextPayload(value, stats) {
  if (typeof value === 'string') return documentText(value, stats);
  if (Array.isArray(value)) return value.map((item) => sanitizeTextPayload(item, stats));
  return value;
}

function wrapDocument(doc) {
  if (!doc || doc[DOC_MARK]) return;
  Object.defineProperty(doc, DOC_MARK, { value: true, enumerable: false });
  const stats = createPdfTextStats();
  Object.defineProperty(doc, '__pdfTextStats', { value: stats, enumerable: false });

  const originalText = doc.text;
  if (typeof originalText === 'function') {
    doc.text = function guardedText(...args) {
      if (typeof args[0] === 'string' || Array.isArray(args[0])) {
        args[0] = sanitizeTextPayload(args[0], stats);
      } else if (
        typeof args[0] === 'number' &&
        (typeof args[2] === 'string' || Array.isArray(args[2]))
      ) {
        // Alternative jsPDF signature text(x, y, text, ...)
        args[2] = sanitizeTextPayload(args[2], stats);
      }
      return originalText.apply(this, args);
    };
  }

  const wrapFirstArg = (name) => {
    const original = doc[name];
    if (typeof original !== 'function') return;
    doc[name] = function guardedMeasure(...args) {
      if (typeof args[0] === 'string' || Array.isArray(args[0])) {
        args[0] = sanitizeTextPayload(args[0]);
      }
      return original.apply(this, args);
    };
  };
  ['getTextWidth', 'getStringUnitWidth'].forEach(wrapFirstArg);

  const originalSplit = doc.splitTextToSize;
  if (typeof originalSplit === 'function') {
    doc.splitTextToSize = function guardedSplit(text, ...args) {
      const split = (plain) => originalSplit.call(this, plain, ...args);
      if (typeof text === 'string') return splitSealedText(text, split);
      if (Array.isArray(text) && text.every((part) => typeof part === 'string'))
        return text.flatMap((part) => splitSealedText(part, split));
      return split(Array.isArray(text) ? sanitizeTextPayload(text) : text);
    };
  }

  const wrapProperties = (name) => {
    const original = doc[name];
    if (typeof original !== 'function') return;
    doc[name] = function guardedProperties(properties, ...rest) {
      const safe = {};
      Object.entries(properties || {}).forEach(([key, value]) => {
        safe[key] = typeof value === 'string' ? documentText(value) : value;
      });
      return original.call(this, safe, ...rest);
    };
  };
  ['setProperties', 'setDocumentProperties'].forEach(wrapProperties);

  const outline = doc.outline;
  if (outline && typeof outline.add === 'function' && !outline[DOC_MARK]) {
    const originalAdd = outline.add;
    outline.add = function guardedOutlineAdd(parent, title, options) {
      return originalAdd.call(this, parent, documentText(title), options);
    };
    Object.defineProperty(outline, DOC_MARK, { value: true, enumerable: false });
  }
}

/**
 * Register the per-document text guard on a jsPDF constructor. Idempotent:
 * repeated calls (every loader calls it) register the hook only once.
 *
 * @param {Function} jsPDF jsPDF constructor (module export)
 * @returns {Function} the same constructor
 */
export function installPdfTextGuard(jsPDF) {
  const api = jsPDF?.API;
  if (!api || !Array.isArray(api.events)) {
    throw new Error('jsPDF API events unavailable: PDF text guard cannot be installed.');
  }
  if (api[GUARD_MARK] === true) return jsPDF;
  // jsPDF subscribes plugin events in REVERSE array order, so the hook is
  // put at the front: it then runs after every plugin 'initialized' hook
  // (doc.outline is created by such a plugin hook).
  api.events.unshift([
    'initialized',
    function initializePdfTextGuard() {
      wrapDocument(this);
    },
  ]);
  Object.defineProperty(api, GUARD_MARK, { value: true, enumerable: false });
  return jsPDF;
}

/** True when documents created by this constructor are guarded. */
export function isPdfTextGuardInstalled(jsPDF) {
  return jsPDF?.API?.[GUARD_MARK] === true;
}

/** True when this document instance is guarded. */
export function isPdfTextGuardedDocument(doc) {
  return Boolean(doc && doc[DOC_MARK]);
}

/**
 * Load jsPDF (without autotable) with the guard installed. For modules that
 * create PDFs outside the report loader.
 *
 * @returns {Promise<Function>} guarded jsPDF constructor
 */
export async function loadGuardedJsPdf() {
  const { jsPDF } = await import('jspdf');
  return installPdfTextGuard(jsPDF);
}
