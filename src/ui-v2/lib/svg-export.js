// Shared primitives of the SVG exports of the interface (risk matrix, decision path).
// Pure: no DOM, no app state, testable in Node. A standalone SVG knows none of the CSS variables of the
// interface, so the light design tokens of styles/tokens.css are written in as fixed values here; an
// export is meant to be printable and therefore always uses the light design, also when the interface
// runs in dark mode (same rule as the shared exports, which draw on white).
// Presentation attributes only (fill, font-size, ...): no style element, no inline style attribute
// (delivery CSP), no external reference (fonts, images, stylesheets).
import { escapeXml } from '../../export/diagram-svg.js';
import { unsealVerbatim } from '../../core/verbatim-text.js';
import { exportText, sealedExportText } from '../../export/export-text-rules.js';

/** Light design tokens (styles/tokens.css, :root) used by the exports. */
export const TOKENS = Object.freeze({
  bg: '#ffffff', // --bg
  surface: '#ffffff', // --surface
  sunken: '#f1f1ec', // --sunken
  ink: '#1a1a18', // --ink
  ink2: '#3f423f', // --ink-2
  muted: '#5f5e5a', // --muted
  faint: '#6b6d68', // --faint
  line: '#dce2e9', // --line
  lineSoft: '#ebefeb', // --line-soft
  accent: '#b64a1b', // --accent
  ok: '#1f6b3d',
  okBg: '#e6f4ea',
  okLine: '#b9dfc4', // --ok, --ok-bg, --ok-line
  info: '#24589a',
  infoBg: '#e9f0fa',
  infoLine: '#c3d5ef', // --info ...
  bad: '#a3231f',
  badBg: '#fdecea',
  badLine: '#f4c2bd', // --bad ...
  rLow: '#1f6b3d',
  rLowBg: '#e3f3e8',
  rLowLine: '#a9d8b8', // --r-low ...
  rMed: '#7a4a00',
  rMedBg: '#fcefc7',
  rMedLine: '#ecd08a', // --r-med ...
  rHigh: '#9a3412',
  rHighBg: '#fde3d3',
  rHighLine: '#f3b896', // --r-high ...
  rKrit: '#ffffff',
  rKritBg: '#b4232a', // --r-krit, --r-krit-bg
});

/** Font stack of the interface (--font) without the emoji fonts; every viewer falls back cleanly. */
export const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif";

/** Font sizes and weights of the interface (--fs-*, --w-*). */
export const FS = Object.freeze({ xs: 12, s: 13, base: 14, m: 15.5, l: 18.5 });
export const W = Object.freeze({ label: 500, title: 560, heading: 610, bold: 700 });

// Advance widths (1/1000 em) of a Helvetica/Arial-like sans for a conservative text width estimate,
// so pills and wrapped lines never collide (system fonts of the stack run a few percent wider).
const NARROW = {
  i: 222,
  j: 222,
  l: 222,
  f: 278,
  t: 278,
  r: 333,
  I: 278,
  ' ': 278,
  '.': 278,
  ',': 278,
  ':': 278,
  ';': 278,
  '!': 278,
  "'": 191,
  '(': 333,
  ')': 333,
  // Hyphen (written as a code point: the text gate reads a lone hyphen literal as an empty value).
  [String.fromCharCode(45)]: 333,
  '/': 278,
  '|': 260,
};
const WIDE = { m: 833, w: 722, M: 833, W: 944, '@': 1015, '%': 889 };
const CAPS = 667;
function charWidth(ch) {
  if (NARROW[ch]) return NARROW[ch];
  if (WIDE[ch]) return WIDE[ch];
  if (/[0-9]/.test(ch)) return 556;
  if (/[A-ZÄÖÜ]/.test(ch)) return CAPS;
  if (/[×+=<>]/.test(ch)) return 584;
  return 556;
}
/** Estimated width of a text in px (with a safety margin for the wider system fonts). */
export function textWidth(text, size, weight = 400) {
  let units = 0;
  for (const ch of unsealVerbatim(String(text || ''))) units += charWidth(ch);
  const bold = weight >= 600 ? 1.08 : weight >= 540 ? 1.04 : 1;
  return (units / 1000) * size * bold * 1.06;
}

/**
 * The export text rules on a whole text, before it is divided into lines: input of the user is
 * recognized only as a whole and stays sealed until svgSafe() writes the line.
 */
export const svgText = (value) => sealedExportText(value, docLang || undefined);

/**
 * Greedy wrap into lines of at most maxWidth px. Runs are words; a run with `keep: true` (a formula)
 * is never broken inside, like the `nw` span of the interface.
 */
export function wrapRuns(runs, maxWidth, size, weight = 400) {
  const words = [];
  for (const r of runs) {
    if (!r) continue;
    if (typeof r === 'object' && r.keep) words.push(String(r.text));
    else
      svgText(String(r))
        .split(/\s+/)
        .filter(Boolean)
        .forEach((w) => words.push(w));
  }
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, weight) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

let docLang = null;
/** Document language of the SVG being written (export text rules). */
export function setSvgLanguage(locale) {
  docLang = locale === 'en' || locale === 'de' ? locale : null;
}
/** Visible text through the export text rules, then escaped. */
export const svgSafe = (text) =>
  escapeXml(unsealVerbatim(exportText(text, docLang || undefined)));

export function text(
  x,
  y,
  value,
  { size = FS.base, color = TOKENS.ink, weight = 400, anchor = 'start' } = {},
) {
  const w = weight !== 400 ? ` font-weight="${weight}"` : '';
  const a = anchor !== 'start' ? ` text-anchor="${anchor}"` : '';
  return `<text x="${r(x)}" y="${r(y)}" font-family="${FONT}" font-size="${size}"${w} fill="${color}"${a}>${svgSafe(value)}</text>`;
}

export function rect(x, y, w, h, { fill, stroke, rx = 0, strokeWidth = 1, dash = '' } = {}) {
  const s = stroke
    ? ` stroke="${stroke}" stroke-width="${strokeWidth}"${dash ? ` stroke-dasharray="${dash}"` : ''}`
    : '';
  return `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"${rx ? ` rx="${rx}"` : ''} fill="${fill || 'none'}"${s}/>`;
}

/** Card of the interface (.panel): surface, fine line, radius --r-xl (16 px). Stroke sits inside the box. */
export const card = (x, y, w, h) =>
  rect(x + 0.5, y + 0.5, w - 1, h - 1, { fill: TOKENS.surface, stroke: TOKENS.line, rx: 16 });

/** Pill of the interface (.pill): 12 px, weight 560, padding 1 px 9 px, line height 1.65, 1 px line. */
export const PILL_H = Math.round(FS.xs * 1.65) + 4;
export function pillWidth(label) {
  return Math.ceil(textWidth(label, FS.xs, W.title)) + 18 + 2;
}
export function pill(x, y, label, { bg, color, line }) {
  const w = pillWidth(label);
  return {
    w,
    svg:
      rect(x + 0.5, y + 0.5, w - 1, PILL_H - 1, {
        fill: bg,
        stroke: line || bg,
        rx: PILL_H / 2,
      }) +
      text(x + w / 2, y + PILL_H / 2 + 4.2, label, {
        size: FS.xs,
        color,
        weight: W.title,
        anchor: 'middle',
      }),
  };
}

/** Standalone SVG document with the light page background of the interface. */
export function svgDocument(width, height, body, { label = '' } = {}) {
  const w = Math.ceil(width);
  const h = Math.ceil(height);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"${label ? ` aria-label="${svgSafe(label)}"` : ''}>`,
    rect(0, 0, w, h, { fill: TOKENS.bg }),
    body,
    '</svg>',
  ].join('\n');
}

const r = (n) => Math.round(n * 100) / 100;
