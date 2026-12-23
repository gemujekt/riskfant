import { css } from './css.js';
import { locale } from './lang.js';
import { emptyText } from './empty.js';
import { createVerbatimGuard } from '../../core/verbatim-text.js';
// DOM helpers shared by all views. No innerHTML with data: text goes through textContent.

/**
 * Create an element. attrs: class, text, html (static markup only), on<Event>, data-*, aria-*, any attribute.
 * Children may be nodes, strings, arrays, null/false.
 */
export function h(tag, attrs = {}, ...kids) {
  const el =
    tag === 'svg' || attrs?.__svg
      ? document.createElementNS('http://www.w3.org/2000/svg', tag)
      : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false || k === '__svg') continue;
    if (k === 'class') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'text')
      el.textContent = el.tagName === 'TEXTAREA' ? String(v) : noDots(String(v));
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function')
      el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'css' && typeof v === 'object')
      css(el, v); // element-specific values without inline styles (lib/css.js)
    else if (k === 'style') {
      if (v && typeof v === 'object') css(el, v);
    } // never a style attribute (strict CSP)
    else el.setAttribute(k, v === true ? '' : TEXT_ATTRS.has(k) ? noDots(String(v)) : String(v));
  }
  append(el, kids);
  return el;
}

// Text in these elements stays a plain text node (no markup allowed or meaningful inside).
const RAW_TEXT = new Set([
  'OPTION',
  'TEXTAREA',
  'TITLE',
  'STYLE',
  'SCRIPT',
  'text',
  'tspan',
  'title',
]);
const TEXT_ATTRS = new Set(['title', 'aria-label', 'placeholder', 'alt', 'data-tip']);
// Product rule: no middle-dot separators anywhere in the interface. Texts from the shared dictionaries
// and lists built in code that join with " · " are shown as plain comma lists.
const DOTS = /\s*\u00b7\s*/g;
// A step number in front of a title ("1 · Sicherung") reads "1. Sicherung", never "1, Sicherung".
const STEP_NO = /^(\s*\d+)\s*\u00b7\s*/;
// No em dashes either (same rule): a dash after a short label reads as a colon ("Art. 3(1): AI system
// definition", "Ja: eine Sicherheitsfunktion"); inside a sentence it becomes a comma.
// Also a spaced en dash used as a sentence dash ("Auswertung – kein Rechtsrat"); ranges like 9–10 stay.
// A spaced hyphen between words ("Threat Catalog - Initial", "Absatz 4 - Anbieter") is a dash as
// well; only a hyphen between two numbers ("9 - 10") stays.
const EM = /\s*\u2014\s*|\s+\u2013\s+|(?<!\d)\s+-\s+|\s+-\s+(?!\d)/g;
const SENTENCE_START = /[.:;!?]\s+(?=[^.:;!?]*$)/;
function noEmDash(s) {
  return s.replace(EM, (m, at, all) => {
    const before = all.slice(0, at);
    const lead = before.slice(before.search(SENTENCE_START) + 1).trim();
    if (!lead) return '';
    return lead.length <= 48 && !lead.includes(',') ? ': ' : ', ';
  });
}
// English follows US spelling (glossary of the interface); texts of the shared English dictionary
// that use British spelling are shown in US spelling. German text (e.g. own data) is left untouched.
// -ise/-isation stems, with an optional prefix ("unauthorised", "reorganise").
const BRITISH_IS =
  /\b((?:[Uu]n|[Rr]e|[Dd]e|[Pp]re|[Nn]on-)?(?:[Oo]rganis|[Aa]uthoris|[Rr]ecognis|[Pp]rioritis|[Cc]ategoris|[Hh]armonis|[Mm]inimis|[Mm]aximis|[Oo]ptimis|[Ss]ummaris|[Vv]isualis|[Nn]ormalis|[Cc]haracteris|[Aa]nonymis|[Pp]seudonymis|[Ss]tandardis|[Uu]tilis|[Ff]inalis|[Mm]aterialis|[Jj]eopardis|[Ll]egalis|[Mm]emoris|[Cc]ustomis|[Dd]igitalis|[Cc]entralis|[Mm]odernis|[Pp]enalis|[Rr]ealis|[Ss]pecialis|[Ss]tabilis|[Ss]ynchronis|[Ii]nitialis|[Ss]erialis|[Ll]ocalis|[Pp]ersonalis|[Rr]ationalis|[Ss]anitis|[Nn]eutralis|[Mm]onetis|[Ii]temis|[Oo]perationalis|[Cc]ontextualis|[Cc]riticis|[Aa]pologis|[Cc]apitalis|[Ff]amiliaris|[Ss]ymbolis|[Cc]riminalis|[Mm]obilis|[Ee]mphasis(?=e)|[Aa]nalys(?=ed?\b)))(e|es|ed|ing|ation|ations|ational|ationally|er|ers|able)\b/g;
// Whole words (with simple endings) that differ between British and US spelling.
const US = {
  behaviour: 'behavior',
  catalogue: 'catalog',
  licence: 'license',
  centre: 'center',
  colour: 'color',
  programme: 'program',
  favour: 'favor',
  honour: 'honor',
  labour: 'labor',
  endeavour: 'endeavor',
  rigour: 'rigor',
  vigour: 'vigor',
  humour: 'humor',
  neighbour: 'neighbor',
  harbour: 'harbor',
  defence: 'defense',
  offence: 'offense',
  pretence: 'pretense',
  judgement: 'judgment',
  acknowledgement: 'acknowledgment',
  labelling: 'labeling',
  labelled: 'labeled',
  modelling: 'modeling',
  modelled: 'modeled',
  travelling: 'traveling',
  cancelled: 'canceled',
  cancelling: 'canceling',
  fulfil: 'fulfill',
  fulfilment: 'fulfillment',
  enrol: 'enroll',
  enrolment: 'enrollment',
  instalment: 'installment',
  ageing: 'aging',
  favourable: 'favorable',
  unfavourable: 'unfavorable',
  favourite: 'favorite',
  sceptical: 'skeptical',
  'trade-mark': 'trademark',
};
const BRITISH_WORD = new RegExp(
  `\\b(${Object.keys(US)
    .map((k) => `[${k[0].toUpperCase()}${k[0]}]${k.slice(1)}`)
    .join('|')})(s|al|ed|ing|less)?\\b`,
  'g',
);
const GERMAN_WORDS =
  /\b(der|die|das|und|nicht|ist|mit|für|eine?|wird|werden|oder|auf|bei|noch|keine|nach|den|dem|des|zu|von|im)\b/g;
// German text (own data, catalog quotes) is left as it is: two German function words, or an umlaut
// together with one. A single German term inside an English sentence does not block the conversion.
function looksGerman(s) {
  const n = (s.match(GERMAN_WORDS) || []).length;
  return n >= 2 || (n >= 1 && /[äöüÄÖÜß]/.test(s));
}
function usSpelling(s) {
  BRITISH_IS.lastIndex = 0;
  BRITISH_WORD.lastIndex = 0;
  if (!(BRITISH_IS.test(s) || BRITISH_WORD.test(s)) || looksGerman(s)) return s;
  BRITISH_IS.lastIndex = 0;
  BRITISH_WORD.lastIndex = 0;
  return s
    .replace(BRITISH_IS, (m, stem, suf) => stem.slice(0, -1) + 'z' + suf)
    .replace(BRITISH_WORD, (m, word, suf) => {
      const us = US[word.toLowerCase()];
      return (
        (word[0] === word[0].toUpperCase() ? us[0].toUpperCase() + us.slice(1) : us) + (suf || '')
      );
    });
}
// Units that never break apart: ranges (9–10), percentages (100 %), legal citations (Art. 35, Abs. 4,
// Nr. 11, lit. a, § 37a, WP 248, Art. 35(7)(d)), counts with their slash (52 / 52 stays together through
// the narrow no-break space) and dates with a month name (2 August 2026, 2. August 2026).
const MONTHS_EN =
  'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
const MONTHS_DE =
  'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember';
// English dates written day first ("2 August 2026", "4 Aug 2026") follow the US date format of the
// interface ("August 2, 2026", "Aug 4, 2026").
const EN_DAY_FIRST = new RegExp(`\\b(\\d{1,2}) (${MONTHS_EN})\\.? (20\\d\\d)\\b`, 'g');
const KEEP = [
  [/(\d)\u2013(\d)/g, '$1\u2060\u2013\u2060$2'],
  [/(\d) (%|‰)/g, '$1\u00a0$2'],
  [
    /\b(Art|Abs|Nr|lit|Buchst|Ziffer|Rn|EG|Erwägungsgrund|Anhang|Annex|Recital|para|WP|Sec|Section|Abschnitt)\.? (\d|[a-z]\b|[IVX]+\b)/g,
    (m) => m.replace(' ', '\u00a0'),
  ],
  [/§§? (?=\d)/g, (m) => m.replace(/ $/, '\u00a0')],
  // One spelling of the guideline WP 248 of the Article 29 Working Party: "WP248" reads "WP 248".
  [/\bWP ?248\b/g, 'WP\u00a0248'],
  // "Art. 35(7)(d)", "Art. 6(1)(e/f)": no break between the brackets of one citation
  [/\)\((?=[\w/]{1,6}\))/g, ')\u2060('],
  // "37a BDSG", "Art. 6 DSGVO": the law stays with its number
  [/(\d[a-z]?) (BDSG|DSGVO|GDPR|KI-VO|AI Act|TDDDG|UWG)\b/g, '$1\u00a0$2'],
  [
    new RegExp(`\\b(\\d{1,2})\\.? (${MONTHS_DE}|${MONTHS_EN}) (20\\d\\d)\\b`, 'g'),
    (m) => m.replace(/ /g, '\u00a0'),
  ],
  [
    new RegExp(`\\b(${MONTHS_EN}|${MONTHS_DE}) (\\d{1,2}), (20\\d\\d)\\b`, 'g'),
    (m) => m.replace(/ /g, '\u00a0'),
  ],
];
// ISO dates inside shared texts ("ältester Prüfstand 2026-10-07") read like every other date of the
// interface; dates inside file names (…_2026-10-28_…) stay as they are.
const ISO_DATE = /(?<![\w-])(20\d\d)-(\d\d)-(\d\d)(?!\d)/g;
const DE_DATE = /(?<![\w.])(\d{2})\.(\d{2})\.(20\d\d)(?!\d)/g;
// German text markers for dates: a German sentence with a date ("Übung vom 02.07.2026") often has
// fewer function words than looksGerman needs, so the date prepositions count as well.
const GERMAN_DATE_WORDS = /\b(vom|zum|zur|sowie|seit|bis zum|ab dem)\b/;
const germanText = (s) =>
  looksGerman(s) || (GERMAN_DATE_WORDS.test(s) && /[äöüÄÖÜß]|\b(liegt|gilt|gelten)\b/.test(s));
// A German preposition directly before a date marks that date as German on its own ("Audit vom
// 02.07.2026", "Freigabe am …", "gültig bis …", "Stand: …"), whatever else the text contains.
const GERMAN_BEFORE_DATE =
  /(?:^|[\s(„"'])(vom|am|bis|seit|ab|zum|zur|Stand:?|ab dem|spätestens)\s+$/i;
const germanBefore = (str, off) => GERMAN_BEFORE_DATE.test(str.slice(Math.max(0, off - 24), off));
function keepUnits(s, appLocale) {
  // A date inside a text reads in the language of that text. German free text (own data,
  // example evidence) keeps the German date format in the English interface.
  const en = appLocale.startsWith('en');
  const textLocale = en && germanText(s) ? 'de-DE' : appLocale;
  const localeAt = (str, off) => (en && germanBefore(str, off) ? 'de-DE' : textLocale);
  const asDate = (loc, y, mo, d) =>
    new Intl.DateTimeFormat(loc, { dateStyle: 'medium' }).format(
      new Date(`${y}-${mo}-${d}T12:00:00`),
    );
  let out = s.replace(ISO_DATE, (m, y, mo, d, off, str) => asDate(localeAt(str, off), y, mo, d));
  // German dates in English data (07.10.2026) read in the English date format of the interface.
  if (textLocale.startsWith('en')) {
    out = out.replace(DE_DATE, (m, d, mo, y, off, str) =>
      germanBefore(str, off) ? m : asDate(textLocale, y, mo, d),
    );
    out = out.replace(EN_DAY_FIRST, (m, d, mo, y, off, str) =>
      germanBefore(str, off) ? m : `${mo} ${Number(d)}, ${y}`,
    );
  }
  for (const [re, to] of KEEP) out = out.replace(re, to);
  return out;
}
function textRules(s, appLocale) {
  let out = s.includes('\u00b7') ? s.replace(STEP_NO, '$1. ').replace(DOTS, ', ') : s;
  out = keepUnits(out, appLocale);
  if (out.includes('\u2014') || out.includes(' \u2013 ') || out.includes(' - '))
    out = noEmDash(out);
  if (appLocale.startsWith('en')) out = usSpelling(out);
  return out;
}
// The rules are for the texts of the product. Names, descriptions, reasons and every other input of
// the user are shown as entered, also inside a sentence of the interface.
const verbatim = createVerbatimGuard(
  (text) => textRules(text, 'de-DE') !== text || textRules(text, 'en-US') !== text,
);
export const noDots = (s) => verbatim.run(s, (text) => textRules(text, locale()));
// Formulas such as "Eintrittswahrscheinlichkeit + Ausnutzbarkeit + Schutzbedarf" never break inside.
// Only arithmetic: "A / B" in a name ("Cost Harvesting / Zweckentfremdung") is no formula.
// Module names never break inside ("KI-Risiko-Check", "EU-KI-VO-Check", "DSGVO-Check"; "AI Risk Check",
// "EU AI Act Check", "GDPR Check").
const NOBREAK =
  /[^\s,:;()]+(?:\s[+×=]\s[^\s,:;()]+)+|\b(?:KI-Risiko|EU-KI-VO|DSGVO)-Check(?:s)?\b|\b(?:AI Risk|EU AI Act|GDPR) Check(?:s)?\b/g;

/**
 * Line breaks that follow the content: separator lists become comma lists whose short parts stay
 * together ("höchstes Restrisiko Hoch"); formulas and module names stay on one line. Long parts keep
 * normal wrapping.
 */
function textChild(el, raw) {
  // A textarea holds stored user input. The text rules (date format of the interface,
  // separators, dashes, spelling) never rewrite it; otherwise saving the field writes the rewritten
  // text back ("Übung vom Jul 2, 2026" in a German evidence text).
  if (el.tagName === 'TEXTAREA') return document.createTextNode(raw);
  if (RAW_TEXT.has(el.tagName)) return document.createTextNode(noDots(raw));
  const s = noDots(raw);
  const hadDots = raw.includes('·') && !s.includes('·');
  NOBREAK.lastIndex = 0;
  if (!hadDots && !NOBREAK.test(s)) return document.createTextNode(s);
  const frag = document.createDocumentFragment();
  const pushText = (t) => {
    if (!t) return;
    let at = 0;
    NOBREAK.lastIndex = 0;
    for (const m of t.matchAll(NOBREAK)) {
      if (m.index > at) frag.append(document.createTextNode(t.slice(at, m.index)));
      const span = document.createElement('span');
      span.className = 'nw';
      span.textContent = m[0];
      frag.append(span);
      at = m.index + m[0].length;
    }
    if (at < t.length) frag.append(document.createTextNode(t.slice(at)));
  };
  if (!hadDots) {
    pushText(s);
    return frag;
  }
  s.split(', ').forEach((part, i, all) => {
    const last = i === all.length - 1;
    if (part.length > 42) pushText(part + (last ? '' : ', '));
    else {
      const span = document.createElement('span');
      span.className = 'nw';
      span.textContent = part + (last ? '' : ',');
      frag.append(span);
      if (!last) frag.append(document.createTextNode(' '));
    }
  });
  return frag;
}

export function append(el, kids) {
  for (const k of [].concat(kids).flat(Infinity)) {
    if (k == null || k === false || k === true) continue;
    el.append(k.nodeType ? k : textChild(el, String(k)));
  }
  return el;
}

/** Count with the right German form: plural(1, 'Antwort', 'Antworten') → "1 Antwort". */
export const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;

export const clear = (el) => {
  el.replaceChildren();
  return el;
};

const ICONS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  info: 'M12 8h.01M11 12h1v5h1M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  help: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5M12 17.5h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  shield: 'M12 3l7 3v6c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z',
  radar:
    'M12 3l7 3v6c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 12l3-3',
  para: 'M12 3l7 3v6c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6zM13.5 8h-2a2 2 0 0 0 0 4h1a2 2 0 0 1 0 4h-2.5M12.5 8v8',
  lock: 'M12 3l7 3v6c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6zM9.5 11.5h5v4h-5zM10.5 11.5V10a1.5 1.5 0 0 1 3 0v1.5',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  compare: 'M7 4v16M17 4v16M3 8h8M13 16h8',
  check: 'M5 12l4 4 10-10',
  checkSq: 'M4 4h16v16H4zM8 12l3 3 5-6',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  upload: 'M12 20V9M7 14l5-5 5 5M4 4h16',
  save: 'M5 3h11l3 3v15H5zM8 3v5h7M8 21v-7h8v7',
  folder: 'M3 6h6l2 2h10v11H3z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  globe:
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  chevron: 'M9 6l6 6-6 6',
  chevDown: 'M6 9l6 6 6-6',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  warn: 'M12 3l10 18H2zM12 10v4M12 17.5h.01',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  doc: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6',
  db: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  scale: 'M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  keyboard: 'M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
  eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  grid: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
  sidebar: 'M3 4h18v16H3zM9 4v16',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  collapse: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  layers: 'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
};

export function icon(name, size = 16, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  s.append(p);
  return s;
}

export const fmtDate = (iso, opts = { dateStyle: 'medium' }) => {
  if (!iso) return emptyText('date');
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : // date and time stay on one line ("04.08.2026, 12:00")
      new Intl.DateTimeFormat(locale(), opts).format(d).replace(/,\s/g, ',\u00a0');
};

/**
 * Time of the last saving: the time alone when it was today, otherwise date and time, so an older
 * state (e.g. the stored learning example) never reads as saved just now. Empty when nothing was saved.
 */
export const fmtSavedAt = (iso, now = new Date()) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return fmtDate(
    iso,
    sameDay ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' },
  );
};

export const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

/** Debounce helper. */
export function debounce(fn, ms = 150) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

/** Apply the text rules of noDots to sanitized shared markup (setSafeHtml) after it is set. */
export function normalizeTexts(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const v = noDots(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  return root;
}

/** Replace children, skipping null/false and flattening arrays (safe counterpart to el.replaceChildren). */
export const fill = (el, ...kids) => append(clear(el), kids);
