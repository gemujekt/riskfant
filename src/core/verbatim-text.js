/**
 * @file core/verbatim-text.js
 * @module core/verbatim-text
 *
 * Input of the user stays word for word. The interface and the exports apply
 * punctuation, date and spelling rules to the texts of the product. This module
 * knows which strings of the open assessments were entered by the user and keeps
 * those rules away from them, also inside a longer product sentence
 * ("Assessment A. Mueller - IT was saved").
 *
 * Sources (the working documents) are registered once. Each rule set gets its
 * own guard: `createVerbatimGuard(changes)` protects exactly those user strings
 * which its rules would change, so unaffected texts cost nothing.
 *
 * Two forms of protection:
 *  - `guard.run(text, apply)`: masks the user strings, applies the rules, puts
 *    the user strings back. For writers that finish a text in one step.
 *  - `guard.seal(text)` / `unsealVerbatim(text)`: replaces the characters the
 *    export rules react to by noncharacters of the same length. For the PDF
 *    writer, which wraps, shortens and measures a text several times before it
 *    is drawn. `unsealVerbatim` runs directly before the drawing call.
 */

import { replaceBritishWords } from '../utils/us-spelling.js';

// Containers with texts of the product (law, catalogue references, results
// derived from the answers) and technical values.
const SKIPPED_KEYS = new Set([
  'frameworkReferences',
  'referenceEvidence',
  'productLawContext',
  'obligations',
  'decisionPath',
  'deadlineInfo',
  'deadlineSources',
  'legalStatus',
  'contentVersion',
  'contentPacks',
  'riskModel',
  'systemProfile',
  'standards',
  'legalApplicability',
  'incidentEvidence',
  'mappings',
  // Fixed vocabulary of a catalogue copy (actors, weakness, affected parties): the value
  // "organisation" is no input and must not keep that word in every text of the assessment.
  'cause',
  'harm',
]);
const DATE_ONLY = /^\s*\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\s*$/;
const HAS_WORD = /[\p{L}\p{N}]/u;
const WORD_START = /^[\p{L}\p{N}]/u;
const WORD_END = /[\p{L}\p{N}]$/u;
const MIN_LENGTH = 2;
const MAX_DEPTH = 24;

const sources = new Set();
let isProductText = () => false;
let revision = 0;
let perDocument = new WeakMap();

/** Register a reader of the documents with user input. Returns the function that removes it. */
export function registerVerbatimSource(read) {
  sources.add(read);
  revision += 1;
  return () => {
    sources.delete(read);
    revision += 1;
  };
}

/** Texts of the product that a document may hold as a copy (dictionary entries) follow the rules. */
export function setProductTextLookup(lookup) {
  isProductText = typeof lookup === 'function' ? lookup : () => false;
  revision += 1;
}

/** The given document changed (all documents without an argument). */
export function invalidateVerbatimTexts(doc) {
  if (doc && typeof doc === 'object') perDocument.delete(doc);
  else perDocument = new WeakMap();
  revision += 1;
}

function addText(out, text) {
  if (text.length < MIN_LENGTH || !HAS_WORD.test(text) || DATE_ONLY.test(text)) return;
  out.add(text);
}

function collect(value, out, depth = 0) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    addText(out, trimmed);
    if (/\s\s|[\n\t]/.test(trimmed)) {
      // Forms in which a report shows a text of several lines.
      addText(out, trimmed.replace(/\s+/g, ' '));
      for (const line of trimmed.split(/\r?\n/)) addText(out, line.trim());
    }
    return;
  }
  if (!value || typeof value !== 'object' || depth > MAX_DEPTH) return;
  if (Array.isArray(value)) {
    for (const entry of value) collect(entry, out, depth + 1);
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!SKIPPED_KEYS.has(key)) collect(entry, out, depth + 1);
  }
}

function textsOf(entry) {
  if (!entry || typeof entry !== 'object') {
    const out = new Set();
    collect(entry, out);
    return out;
  }
  let known = perDocument.get(entry);
  if (!known) {
    known = new Set();
    collect(entry, known);
    perDocument.set(entry, known);
  }
  return known;
}

function* allTexts() {
  for (const read of sources) {
    let entries;
    try {
      entries = read();
    } catch {
      continue;
    }
    for (const entry of Array.isArray(entries) ? entries : [entries]) yield* textsOf(entry);
  }
}

const MASKS = ['\ufdd0', '\ufdd1'];
const MASK_RUN = /\ufdd0+|\ufdd1+/g;

// Characters the export rules react to, and their sealed counterparts.
const SEALED = {
  '-': '\ufdd8',
  '\u00b7': '\ufdd9',
  '\u2013': '\ufdda',
  '\u2014': '\ufddb',
  '.': '\ufddc',
  '%': '\ufddd',
  // Only inside a word in British spelling, so the spelling rule no longer finds it.
  a: '\ufdde',
  e: '\ufddf',
  i: '\ufde0',
  o: '\ufde1',
  u: '\ufde2',
};
const UNSEALED = Object.fromEntries(Object.entries(SEALED).map(([plain, sealed]) => [sealed, plain]));
const SEALABLE = /[-\u00b7\u2013\u2014.%]/g;
const SEALED_CHAR = /[\ufdd8-\ufde2]/;
const SEALED_CHARS = /[\ufdd8-\ufde2]/g;

const sealCharacters = (text) =>
  replaceBritishWords(text, (word) => word.replace(/(?<=.)[aeiou]/, (ch) => SEALED[ch])).replace(
    SEALABLE,
    (ch) => SEALED[ch],
  );

export function hasSealedText(text) {
  return SEALED_CHAR.test(text);
}

/** Put the original characters back; same length as the sealed text. */
export function unsealVerbatim(text) {
  return SEALED_CHAR.test(text) ? text.replace(SEALED_CHARS, (ch) => UNSEALED[ch]) : text;
}

let failureReported = false;
/** A rule that fails never keeps a text from being shown. Reported once, without the text. */
function reportFailedRule(error) {
  if (failureReported) return;
  failureReported = true;
  console.warn('[RKF] A text rule failed; the text is shown as it is:', error);
}

/**
 * @param {(text: string) => boolean} changes true when the rules would change this text
 */
export function createVerbatimGuard(changes) {
  let builtFor = -1;
  let texts = [];
  let known = new Map();

  function current() {
    if (builtFor === revision) return texts;
    const next = new Set();
    if (known.size > 20000) known = new Map();
    for (const text of allTexts()) {
      let affected = known.get(text);
      if (affected === undefined) {
        try {
          // Alone or inside a sentence: a leading "- " only reads as a dash with text in front.
          affected = changes(text) || changes(`x ${text} x`);
        } catch (error) {
          reportFailedRule(error);
          affected = true;
        }
        known.set(text, affected);
      }
      if (affected && !isProductText(text)) next.add(text);
    }
    texts = [...next].sort((a, b) => b.length - a.length);
    builtFor = revision;
    return texts;
  }

  /** First candidate that is not longer than the text (the list is sorted by length, longest first). */
  function firstFitting(list, length) {
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (list[mid].length > length) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  /** Positions of user strings in the text, longest first, never overlapping. */
  function find(text) {
    let rest = text;
    const hits = [];
    const list = current();
    for (let i = firstFitting(list, text.length); i < list.length; i += 1) {
      const candidate = list[i];
      let at = rest.indexOf(candidate);
      while (at >= 0) {
        const end = at + candidate.length;
        const whole =
          !(WORD_START.test(candidate) && at > 0 && WORD_END.test(rest.slice(0, at).slice(-2))) &&
          !(WORD_END.test(candidate) && end < rest.length && WORD_START.test(rest.slice(end, end + 2)));
        if (whole) {
          hits.push([at, end]);
          rest = rest.slice(0, at) + MASKS[0].repeat(end - at) + rest.slice(end);
        }
        at = rest.indexOf(candidate, whole ? end : at + 1);
      }
    }
    return hits.sort((a, b) => a[0] - b[0]);
  }

  const guard = {
    /** Apply the rules to everything except the user strings. */
    run(text, apply) {
      const ruled = apply(text);
      if (ruled === text) return text;
      const hits = find(text);
      if (!hits.length) return ruled;
      if (hits.length === 1 && hits[0][0] === 0 && hits[0][1] === text.length) return text;
      let masked = '';
      let at = 0;
      hits.forEach(([start, end], index) => {
        masked += text.slice(at, start) + MASKS[index % 2].repeat(end - start);
        at = end;
      });
      masked += text.slice(at);
      let index = 0;
      return apply(masked).replace(MASK_RUN, () => {
        const [start, end] = hits[index];
        index += 1;
        return text.slice(start, end);
      });
    },
    /** The text with every user string sealed. */
    seal(text) {
      const hits = find(text);
      if (!hits.length) return text;
      let out = '';
      let at = 0;
      for (const [start, end] of hits) {
        out += text.slice(at, start) + sealCharacters(text.slice(start, end));
        at = end;
      }
      return out + text.slice(at);
    },
  };
  return {
    ...guard,
    run(text, apply) {
      try {
        return guard.run(text, apply);
      } catch (error) {
        reportFailedRule(error);
        return text;
      }
    },
  };
}
