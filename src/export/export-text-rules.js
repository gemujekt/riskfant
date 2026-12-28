/**
 * @file export/export-text-rules.js
 * One text policy for every generated document (PDF, Word, SVG/PNG), applied
 * where the text reaches the document.
 *
 * The interface shows every text through the same rules (lib/dom.js: no
 * middle dot, no dash as punctuation, dates in words). The exporters apply the
 * same rules to catalog texts such as
 * "Lieferkette - Infrastruktur", generator lists joined with " \u00b7 ", ISO dates
 * and hyphen minus signs. This module is the single
 * export-side derivation; the PDF text guard (pdf/pdf-text-safety.js), the
 * Word writer (docx-lite.js) and the SVG serializer (diagram-svg.js) call it,
 * so a new text path cannot bypass it.
 *
 * Rules (pure, idempotent, per string):
 *  1. ISO dates ("2026-11-06", "2026-11-06 13:30") read as in the cover line:
 *     "6. November 2026, 13:30" / "November 6, 2026, 13:30". Dates inside IDs
 *     or file names (preceded or followed by a hyphen or word character) stay.
 *  2. Middle dots become a comma list; a step number in front ("1 \u00b7 Titel")
 *     reads "1. Titel".
 *  3. Ranges read in words: "0\u20135", "3.3 - 3.4.2", "(1) - (2)" become
 *     "0 bis 5" / "0 to 5".
 *  4. A dash used as a bullet at the start becomes a bullet point.
 *  5. A hyphen or en dash in front of a number (delta "-2") becomes the real
 *     minus sign U+2212.
 *  6. A dash used as punctuation (em dash, spaced en dash, spaced hyphen)
 *     reads as a colon after a short label and as a comma inside a sentence,
 *     exactly like the interface. Remaining en/em dashes inside words become
 *     hyphens.
 *  7. A cell that only holds a dash, or a dash standing for a value after a
 *     label ("Termin: -"), reads "keine Angabe" / "not specified".
 *  8. Numeric calendar dates in German notation ("12.07.2024", two-digit day
 *     and month, e.g. in the
 *     bibliographic citations of the content packages) read in words as well,
 *     so a document uses one date style. The same for the dates of the English
 *     interface ("Dec 27, 2026").
 *  9. Percentages follow the document language: "100 %" in German (with a
 *     space), "100%" in English.
 * 10. English follows US spelling like the interface (utils/us-spelling.js).
 *
 * One date style per language: "7. November 2026" and "7 November 2026"
 * (day before month, as the British locale of the PDF cover; never the
 * ambiguous "07/11/2026" and never the US order "November 7, 2026").
 *
 * All non-ASCII literals are written as \u escapes, so the source stays ASCII.
 * @module export/export-text-rules
 */

import { getCurrentLanguage, tFor } from '../core/i18n.js';
import { createVerbatimGuard } from '../core/verbatim-text.js';
import { isCalendarDay } from '../utils/calendar-day.js';
import {
  MIDDLE_DOT_SEPARATOR,
  PUNCTUATION_DASH,
  sentenceLeadReader,
} from '../utils/text-patterns.js';
import { hasBritishSpelling, usSpelling } from '../utils/us-spelling.js';

const MIDDLE_DOT = '\u00b7';
const MINUS = '\u2212';

const MONTHS = {
  de: [
    'Januar',
    'Februar',
    'M\u00e4rz',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

let contextLang = null;

/**
 * Pin the document language for text that is normalized without an explicit
 * language (the PDF text guard). Set by the PDF language context.
 * @param {'de'|'en'|null} lang
 */
export function setExportTextLanguage(lang) {
  contextLang = lang === 'de' || lang === 'en' ? lang : null;
}

/** Language currently pinned for export text (null when none). */
export function getExportTextLanguage() {
  return contextLang;
}

function normLang(lang) {
  if (lang === 'de' || lang === 'en') return lang;
  if (contextLang) return contextLang;
  return getCurrentLanguage() === 'en' ? 'en' : 'de';
}

/**
 * A calendar date in words, the format of the report cover.
 * @param {number} year
 * @param {number} month 1-12
 * @param {number} day
 * @param {'de'|'en'} [lang]
 */
export function formatExportDate(year, month, day, lang) {
  const l = normLang(lang);
  const name = MONTHS[l][month - 1];
  if (!name) return `${year}-${month}-${day}`;
  return l === 'de' ? `${day}. ${name} ${year}` : `${day} ${name} ${year}`;
}

/**
 * Spoken empty value of a document field ("keine Angabe" / "not specified").
 * Exporters use it instead of a dash.
 * @param {'de'|'en'} [lang]
 * @param {'notSpecified'|'notRated'} [kind]
 */
export function exportEmptyValue(lang, kind = 'notSpecified') {
  const l = normLang(lang);
  const key = kind === 'notRated' ? 'pdf.v2.notRated' : 'pdf.v2.notSpecified';
  const text = tFor(key, l);
  if (text && text !== key) return text;
  if (kind === 'notRated') return l === 'de' ? 'nicht bewertet' : 'not rated';
  return l === 'de' ? 'keine Angabe' : 'not specified';
}

/** The value itself, or the spoken empty value when it is missing or a dash. */
export function exportValueOrEmpty(value, lang, kind) {
  const text = value == null ? '' : String(value).trim();
  if (!text || ONLY_DASH.test(text)) return exportEmptyValue(lang, kind);
  return text;
}

/**
 * Several values in one cell (for example deployment phase and user group): the present values
 * joined, or one spelled-out empty value. A missing part (empty or a dash placeholder) is left out,
 * so no dash ever stands as a value next to a real one ("-, keine Angabe").
 */
export function exportJoinedOrEmpty(values, lang, separator = ' · ') {
  const parts = (Array.isArray(values) ? values : [values])
    .map((v) => (v == null ? '' : String(v).trim()))
    .filter((v) => v && !ONLY_DASH.test(v));
  return parts.length ? parts.join(separator) : exportEmptyValue(lang);
}

/**
 * Date (and optional time) of a Date, ISO string or timestamp in words, in UTC
 * for ISO dates without time and in local time otherwise.
 * @param {Date|string|number} value
 * @param {'de'|'en'} [lang]
 * @param {{time?:boolean}} [opts]
 * @returns {string} '' for an invalid value
 */
export function formatExportDateTime(value, lang, { time = true, utc = false } = {}) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return formatExportDate(Number(iso[1]), Number(iso[2]), Number(iso[3]), lang);
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  // `utc` (used by the PDF reports in pdf/v3) reads the date in UTC so a PDF
  // does not depend on the machine time zone; the caller names the zone.
  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1;
  const day = utc ? date.getUTCDate() : date.getDate();
  const text = formatExportDate(year, month, day, lang);
  if (!time) return text;
  const hh = String(utc ? date.getUTCHours() : date.getHours()).padStart(2, '0');
  const mm = String(utc ? date.getUTCMinutes() : date.getMinutes()).padStart(2, '0');
  return `${text}, ${hh}:${mm}`;
}

const UTC_MIDNIGHT = /T00:00:00(?:\.0+)?Z$/;

/**
 * The calendar day of a value in words. A point in time reads as the local day, like in the
 * interface: a report made at 00:30 in Berlin carries the new day although UTC still has the old one.
 * A plain day ("2026-08-02", in the reference data also midnight UTC) never moves with the time zone.
 * @param {Date|string|number} value
 * @param {'de'|'en'} [lang]
 * @returns {string} '' for an invalid value
 */
export function formatExportDay(value, lang) {
  if (value == null || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  const utc = !Number.isNaN(date.getTime()) && UTC_MIDNIGHT.test(date.toISOString());
  return formatExportDateTime(value, lang, { time: false, utc });
}

/** Signed number with the real minus sign (U+2212) and an explicit plus. */
export function formatSignedNumber(value, { plus = true } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  if (n < 0) return `${MINUS}${Math.abs(n)}`;
  if (n > 0 && plus) return `+${n}`;
  return String(n);
}

// Two-digit day and month only: "1.2.2026" may be a version number.
const DE_DATE =
  /(?<![\d.,/])(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])\.((?:19|20)\d\d)(?!\d)(?!\.\d)/g;
// With the protected space the interface writes (ui-v2/lib/dom.js), so never a date somebody typed.
const EN_DATE =
  /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[ \u00a0]([12]?\d|3[01]),\u00a0((?:19|20)\d\d)\b/g;
const PERCENT_DE = /(\d)%(?![0-9A-Fa-f]{2})/g;
const PERCENT_EN = /(\d) %/g;
const VALUE_DASH = /(:\s|\s)[\u2013\u2014-](?=[,;)]|\s*$)/g;
const SENTENCE_STARTER =
  /^(?:Der|Die|Das|Dem|Den|Des|Ein|Eine|Einer|Eines|Es|Er|Sie|Wir|Ich|Mein|Meine|Unser|Unsere|Dieser|Diese|Dieses|Bitte|Hier|The|A|An|This|That|These|Those|It|We|I|My|Our|Your|Please|There)\b/;

/** Text of a list item without a leading label ("Als Anbieter: ich ..."). */
function itemBody(item) {
  return item.replace(/^[^:\u2014\u2013]{1,40}(?::|\s[\u2014\u2013-])\s+/, '');
}

/**
 * Join the visible items of a list (selected answer options, parts of a
 * status line). Items that are sentences of their own ("Der Output meines
 * KI-Systems wird in der EU verwendet") are joined as sentences, never with a
 * comma in front of a capitalized sentence start.
 * @param {unknown[]} items
 * @returns {string}
 */
export function joinExportItems(items) {
  const list = (Array.isArray(items) ? items : [])
    .map((item) => (item == null ? '' : String(item).trim()))
    .filter(Boolean);
  if (list.length < 2) return list[0] || '';
  const sentences = list.some((item, idx) => idx > 0 && SENTENCE_STARTER.test(itemBody(item)));
  if (!sentences) return list.join(', ');
  return list
    .map((item, idx) => (idx < list.length - 1 && !/[.!?:]$/.test(item) ? `${item}.` : item))
    .join(' ');
}

/**
 * A status followed by its details: "teilweise belegt: 4 von 4 Signalen
 * bejaht. Die allgemeine Beschreibung ...". Each detail ends as a sentence,
 * so no detail is glued to the next one with a dash or a comma.
 * @param {string} status
 * @param {unknown[]} details
 */
export function exportStatusSentence(status, details = []) {
  const head = status == null ? '' : String(status).trim();
  const body = (Array.isArray(details) ? details : [])
    .map((item) => (item == null ? '' : String(item).trim()))
    .filter(Boolean)
    .map((item, idx, all) => (idx < all.length - 1 && !/[.!?]$/.test(item) ? `${item}.` : item))
    .join(' ');
  if (!head) return body;
  return body ? `${head}: ${body}` : head;
}

const ISO_DATE =
  /(?<![\w\-./])(20\d\d|19\d\d)-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z?))?(?![\w\-])/g;
const STEP_NO = /^(\s*\d+)\s*\u00b7\s*/;
const RANGE_DASH = /(\d|\))\s*[\u2013\u2014]\s*(?=\d|\()|(\d|\))\s+-\s+(?=\d|\()/g;
const BULLET = /^(\s*)[\u2013\u2014-]\s+(?=\S)/;
const MINUS_DASH = /(^|[\s(=:/])[\u2013-](?=\d)/g;
// Ranges are replaced first, so every spaced hyphen that is left is punctuation.
const PUNCT_DASH = PUNCTUATION_DASH;
const ONLY_DASH = /^\s*[\u2013\u2014-]\s*$/;
const CANDIDATE = /[\u00b7\u2012-\u2015%-]|\d\.\d|,\u00a0(?:19|20)\d\d/;
const isCandidate = (text) => CANDIDATE.test(text) || hasBritishSpelling(text);

function punctuationDash(s) {
  // Two dashes in one sentence enclose an insertion ("and - after sign-in -
  // the"): both read as commas, never as two colons.
  const leadAt = sentenceLeadReader(s);
  const leads = [];
  const dashesOfSentence = new Map();
  s.replace(PUNCT_DASH, (m, at) => {
    const found = leadAt(at);
    leads.push(found);
    dashesOfSentence.set(found.start, (dashesOfSentence.get(found.start) || 0) + 1);
    return m;
  });
  let index = 0;
  return s.replace(PUNCT_DASH, (m, at, all) => {
    const { start, lead } = leads[index];
    index += 1;
    const paired = dashesOfSentence.get(start) > 1;
    if (!lead) return ' ';
    // A dash in front of a new sentence ("bejaht - Die Beschreibung") ends
    // the sentence; a comma there would read as a grammatical error.
    if (SENTENCE_STARTER.test(all.slice(at + m.length))) return '. ';
    return !paired && lead.length <= 48 && !lead.includes(',') ? ': ' : ', ';
  });
}

function applyRules(value, l) {
  let s = value;
  if (ONLY_DASH.test(s)) return exportEmptyValue(l);
  // A day or time the calendar does not have stays as written.
  s = s.replace(ISO_DATE, (m, y, mo, d, hh, mm, zulu) => {
    if (!isCalendarDay(+y, +mo, +d)) return m;
    if (zulu && !UTC_MIDNIGHT.test(m)) return formatExportDateTime(m.replace(' ', 'T'), l) || m;
    const text = formatExportDate(Number(y), Number(mo), Number(d), l);
    return hh ? `${text}, ${hh}:${mm}` : text;
  });
  s = s.replace(DE_DATE, (m, d, mo, y) =>
    isCalendarDay(+y, +mo, +d) ? formatExportDate(Number(y), Number(mo), Number(d), l) : m,
  );
  if (l === 'en')
    s = s.replace(EN_DATE, (m, mo, d, y) => {
      const month = MONTHS.en.findIndex((name) => name.startsWith(mo)) + 1;
      return isCalendarDay(+y, month, +d) ? formatExportDate(Number(y), month, Number(d), l) : m;
    });
  if (s.includes('%'))
    s = l === 'de' ? s.replace(PERCENT_DE, '$1 %') : s.replace(PERCENT_EN, '$1%');
  if (s.includes(MIDDLE_DOT)) {
    s = s
      .replace(STEP_NO, '$1. ')
      .replace(MIDDLE_DOT_SEPARATOR, ', ')
      .replace(/^(\s*), /, '$1')
      .replace(/, (\s*)$/, '$1');
  }
  const to = l === 'de' ? ' bis ' : ' to ';
  s = s.replace(RANGE_DASH, (m, a, b) => `${a || b}${to}`);
  s = s.replace(BULLET, '$1\u2022 ');
  s = s.replace(MINUS_DASH, `$1${MINUS}`);
  s = s.replace(VALUE_DASH, (m, lead) => `${lead}${exportEmptyValue(l)}`);
  s = punctuationDash(s);
  s = s.replace(/[\u2012-\u2015]/g, '-').replace(/ {2,}/g, ' ');
  return l === 'en' ? usSpelling(s) : s;
}

// Input of the user is never rewritten: only strings the rules would change need protection.
const verbatim = createVerbatimGuard(
  (text) => isCandidate(text) && ['de', 'en'].some((l) => applyRules(text, l) !== text),
);

/**
 * Apply the export text rules to one visible string. Input of the user (core/verbatim-text.js)
 * keeps its wording, also inside a longer text.
 * @param {unknown} value
 * @param {'de'|'en'} [lang] document language (falls back to the pinned one)
 * @returns {string}
 */
export function exportText(value, lang) {
  if (value == null) return '';
  const s = String(value);
  if (!s || !isCandidate(s)) return s;
  const l = normLang(lang);
  return verbatim.run(s, (text) => applyRules(text, l));
}

/** The text with every user input sealed (core/verbatim-text.js), for PDF code that rewrites lines. */
export function sealUserText(text) {
  return isCandidate(text) ? verbatim.seal(text) : text;
}

/**
 * The same rules for the PDF writer: user input stays sealed (core/verbatim-text.js), so wrapping,
 * shortening and measuring can pass a text through the rules repeatedly. The text guard of the
 * document unseals it before drawing (pdf/pdf-text-safety.js).
 */
export function sealedExportText(value, lang) {
  if (value == null) return '';
  const s = String(value);
  if (!s || !isCandidate(s)) return s;
  const l = normLang(lang);
  const ruled = applyRules(s, l);
  return ruled === s ? s : applyRules(verbatim.seal(s), l);
}

// A dated package version: "2026.11.07.1" and the date stem "2026.11.07" alone,
// also at the end of a sentence ("Stand 2026.11.07.").
const PACKAGE_VERSION =
  /(?<![\d.])(?:19|20)\d\d\.(?:0[1-9]|1[0-2])\.(?:0[1-9]|[12]\d|3[01])(?:\.\d+)?(?!\d|\.\d)/;
const FINGERPRINT = /fnv1a(?:32|64)|sha256:|SHA-?256:?\s+[0-9a-f]{16,}/i;
const PACK_WORD = /\b[Pp]ack\b/;

/**
 * Names of the content-package internals a visible string shows (shared by the document rules
 * and the table rules of tabular-text.js, so both gates name the same terms).
 * @param {string} text
 * @returns {string[]}
 */
export function exportInternalTerms(text) {
  const s = String(text ?? '');
  const out = [];
  if (PACKAGE_VERSION.test(s)) out.push('package-version');
  if (FINGERPRINT.test(s)) out.push('fingerprint');
  if (PACK_WORD.test(s)) out.push('pack-term');
  return out;
}

/**
 * Check one visible string against the export text rules. Returns the names
 * of the violated rules (empty when the text conforms). Used by the gates.
 * @param {string} text
 * @param {{pdf?:boolean, lang?:'de'|'en'}} [opts] pdf: an en dash directly in
 *   front of a digit is the WinAnsi stand-in for the minus sign (WinAnsi has
 *   no U+2212) and therefore allowed. lang enables the language-specific
 *   checks (percent notation).
 */
export function exportTextViolations(text, { pdf = false, lang = null, minus = 'dash' } = {}) {
  const s = String(text ?? '');
  const out = [];
  if (s.includes(MIDDLE_DOT)) out.push('middle-dot');
  // minus: 'hyphen' (PDF reports in pdf/v3) sets the minus as hyphen-minus and
  // allows no dash at all; the default 'dash' allows the en dash stand-in in
  // front of a digit.
  const hyphenMinus = pdf && minus === 'hyphen';
  const dashes = pdf && !hyphenMinus ? s.replace(/(^|[\s(=:/])\u2013(?=\d)/g, '$1') : s;
  if (/[\u2013\u2014]/.test(dashes)) out.push('dash');
  if (/(?<!\d)\s-\s(?!\d)/.test(s) || /\S\s+-\s+\S/.test(s)) out.push('spaced-hyphen');
  if (/(?<![\w\-./])20\d\d-\d\d-\d\d(?![\w\-])/.test(s)) out.push('iso-date');
  if (/[a-z]-20\d\d-\d\d-\d\d\b/.test(s)) out.push('raw-version');
  if (
    /(?<![\d./])\d\d\.\d\d\.(?:19|20)\d\d(?!\d)/.test(s) ||
    /(?<![\d./])\d{1,2}\/\d{1,2}\/(?:19|20)\d\d(?!\d)/.test(s)
  ) {
    out.push('numeric-date');
  }
  if (
    /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}/.test(
      s,
    )
  ) {
    out.push('month-first-date');
  }
  // Internals of the content packages: package versions
  // ("2026.11.07.1"), fingerprints ("fnv1a64:...", "SHA-256 <hex>") and the word "Pack".
  // The documents read a catalog or legal state as a date and a fingerprint as the
  // verification code of the appendix; the machine-readable formats keep the raw values.
  const internal = exportInternalTerms(s);
  if (internal.length) out.push(...internal);
  // Internal keys of the content (Word report): a control key with its hash
  // ("aiLiteracy.control.cf5183d845051c30") and lists of status tokens
  // ("in-force, binding-amending-law", "Ja, missing-attestation-metadata"). Single kebab-case
  // words such as "case-by-case" stay prose.
  if (/\b[a-z][A-Za-z]*\.control\.[0-9a-f]{6,}\b/.test(s)) out.push('internal-key');
  else if (/(?:^|,\s*)[a-z]+(?:-[a-z]+){2,}(?=\s*,|\s*$)/.test(s.replace(/https?:\/\/\S+/g, '')))
    out.push('internal-key');
  if (!hyphenMinus && /(^|[\s(=:])-\d/.test(s)) out.push('hyphen-minus');
  if (/(^|[\s(:])[-\u2013\u2014](?=[\s,;.)]|$)/.test(s)) out.push('dash-as-value');
  if (/,\s+(?:Der|Die|Das|Ein|Eine|Mein|Meine|Unser|Unsere|The|This|My|Our)\s/.test(s)) {
    out.push('comma-before-sentence');
  }
  // Counts read "6 von 6" / "6 of 6"; article pairs ("Art. 13/14") and case
  // numbers ("C-634/21") are references, not counts.
  if (/(?<![\w./-])(?<!Art\.\s)(?<!Arts\.\s)\d{1,3}\s?\/\s?\d{1,3}(?![\d/-])/.test(s)) {
    out.push('slash-fraction');
  }
  const prose = s.replace(/https?:\/\/\S+/g, '');
  if (lang === 'de' && /\d%/.test(prose)) out.push('percent-de');
  if (lang === 'en' && /\d %/.test(prose)) out.push('percent-en');
  return out;
}

// A verification code (content fingerprint, checksum of the measures register, of the catalog or
// of an official source): a hex run after "Prüfkennung"/"verification code", or a bare hex run of
// sixteen characters and more.
const VERIFICATION_CODE =
  /(Pr\u00fcfkennung|verification code)[^\n]*\b[0-9a-f]{8,}\b|(^|[\s:(])[0-9a-f]{16,}\b/i;

// "Anhang B" / "Appendix B" (letter or number) as an exact line, as the reports set the label of
// an appendix heading; the running text names appendices only inside longer lines.
function appendixLabelPattern(lang) {
  const template = tFor('pdf.v2.appendixLabel', lang);
  const [head, tail = ''] = template.split('{0}');
  const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\s*${esc(head)}([A-Z]|\\d{1,2})${esc(tail)}\\s*$`);
}

function previousAppendixKey(key) {
  if (/^\d+$/.test(key)) return Number(key) > 1 ? String(Number(key) - 1) : null;
  return key > 'A' ? String.fromCharCode(key.charCodeAt(0) - 1) : null;
}

/**
 * Lines of a PDF report that show a verification code in the main part: a code is evidence and
 * stands only in an appendix after the main part, never in the running text. The
 * document-information appendix anchors the appendix part: its heading followed by its
 * introduction (the table of contents names the heading as well, but without the introduction).
 * The appendix part begins at the first appendix of the unbroken run of appendix headings that
 * leads up to it ("Anhang A", "Anhang B", ... in the body, each followed by its title, searched
 * backwards from the anchor so that the table of contents and running-text references never open
 * it early). Without a label the anchor itself begins the appendix part.
 * @param {string[]} lines visible text lines in drawing order
 * @param {'de'|'en'} lang
 * @returns {{appendix: boolean, hits: string[]}}
 */
export function verificationCodesBeforeAppendix(lines, lang) {
  const list = (Array.isArray(lines) ? lines : []).map((l) => String(l ?? ''));
  const heading = tFor('pdf.v2.secDocInfo', lang);
  const intro = tFor('pdf.v2.docInfoIntro', lang).slice(0, 24);
  const at = list.findIndex(
    (l, i) =>
      l.trim().endsWith(heading) && list.slice(i + 1, i + 4).some((n) => n.startsWith(intro)),
  );
  let start = at;
  if (at >= 0) {
    const label = appendixLabelPattern(lang);
    const ownLabel = (line) => label.exec(line.replace(heading, '').trim());
    const anchorLabel = ownLabel(list[at]) || (at > 0 ? label.exec(list[at - 1]) : null);
    if (anchorLabel) {
      if (!ownLabel(list[at])) start = at - 1;
      let key = previousAppendixKey(anchorLabel[1]);
      let cursor = start;
      while (key) {
        let found = -1;
        for (let i = cursor - 1; i >= 0; i -= 1) {
          const m = label.exec(list[i]);
          if (m && m[1] === key && !label.test(list[i + 1] || '')) {
            found = i;
            break;
          }
        }
        if (found < 0) break;
        start = found;
        cursor = found;
        key = previousAppendixKey(key);
      }
    }
  }
  const before = at >= 0 ? list.slice(0, start) : list;
  return { appendix: at >= 0, hits: before.filter((l) => VERIFICATION_CODE.test(l)) };
}
