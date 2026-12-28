/**
 * @file export/pdf/v3/shared.js
 * Shared layout base of the PDF reports: colour/page tokens and drawing helpers for
 * cover page, section titles, table of contents, Q&A blocks,
 * result banners, checklists and running headers/footers.
 *
 * All three report generators import this module; it carries the one
 * implementation of every recurring element (see BUILDING BLOCKS below),
 * including the shared cover header, so its collision guard cannot drift apart
 * between the report types.
 *
 * jsPDF pitfalls:
 *  - No non-WinAnsi glyphs (e.g. U+2192) in PDF strings.
 *  - `charSpace` acts globally; this module never sets it.
 *  - Resolve decimal separators per locale via fmtNum().
 *
 * @module export/pdf/v3/shared
 */

import { sealedExportText, formatExportDateTime, formatExportDay } from '../../export-text-rules.js';
import { getCurrentLanguage, tFor as tForBase } from '../../../core/i18n.js';
import { buildPdfCreator } from '../../../core/build-info.js';
import { brandPdfConfig } from '../../../brand/brand-loader.js';
import { catalogLicenseTextKey } from '../../catalog-license.js';
import { downloadBlob } from '../../utils.js';
import { tPdf, pdfNow, fitTextToWidth, clampTextLines, getPdfLangCtx } from '../report-shared.js';
import { assertPdfExportSize } from '../pdf-size-policy.js';
import { PDF_LOGO_IMAGE } from '../svg-raster.js';
import { addTextField, addChoiceGroup, readFormFields } from './forms.js';
import {
  linkLater,
  linkUrl,
  setAnchor,
  getAnchor,
  drawLater,
  logBox,
  flowBottom,
  resolveNavigation,
  finalizeReportDoc,
  readReportProtocol,
} from './layout.js';

/**
 * i18n lookup of the reports: keys `pdf.v3.*` exist only where this format has
 * its own wording; every other key falls back to the identical text under
 * `pdf.v2.*` (reused, not duplicated).
 */
export function tFor3(key, locale, params) {
  if (typeof key === 'string' && key.startsWith('pdf.v3.')) {
    const value = tForBase(key, locale, params);
    if (value !== key) return value;
    return tForBase(`pdf.v2.${key.slice(7)}`, locale, params);
  }
  return tForBase(key, locale, params);
}

// ============================================================================
// COLOUR AND LAYOUT TOKENS
// ============================================================================

export const INK = [27, 30, 36];
export const MUTED = [92, 100, 112];
export const FAINT = [138, 145, 158];
export const HAIR = [223, 227, 234];
export const ZEBRA_BG = [250, 251, 253];

/**
 * Semantic colours: deliberately independent of the accent colour and identical
 * to the application's traffic-light logic, so findings read the same in every
 * configuration.
 * EXCEPTION `acc`: the accent style follows the configuration and is derived at
 * runtime from config.accentColor (accentPalette); the static entry here is only
 * the fallback without a config (riskfant green #245846, as in the app).
 */
export const CHIP_STYLES = {
  ok: { bg: [231, 246, 236], dot: [22, 163, 74], text: [12, 92, 49] },
  warn: { bg: [253, 243, 227], dot: [180, 83, 9], text: [124, 74, 8] },
  bad: { bg: [253, 234, 234], dot: [220, 38, 38], text: [140, 29, 29] },
  neutral: { bg: [238, 241, 246], dot: [110, 118, 129], text: [61, 71, 87] },
  acc: { bg: [232, 243, 237], dot: [36, 88, 70], text: [22, 55, 44] },
};

function mixRgb(a, b, t) {
  return a.map((value, idx) => Math.round(value + (b[idx] - value) * t));
}

/**
 * Accent palette for chips/banners/number circles: derived from
 * config.accentColor (brand.config.js > pdf), so the reports carry the same
 * accent colour as the application (UI consistency; riskfant: #245846).
 */
export function accentPalette(config) {
  const accent = Array.isArray(config?.accentColor) ? config.accentColor : CHIP_STYLES.acc.dot;
  return {
    bg: mixRgb(accent, [255, 255, 255], 0.9),
    dot: accent,
    text: mixRgb(accent, [0, 0, 0], 0.35),
  };
}

export const PAGE = {
  width: 210,
  height: 297,
  marginLeft: 18,
  marginRight: 18,
  contentTop: 27,
  contentBottom: 273,
  footerY: 283,
};

export function contentWidth() {
  return PAGE.width - PAGE.marginLeft - PAGE.marginRight;
}

/**
 * Download a finished jsPDF document through the application's shared Blob
 * path. jsPDF's bundled `save()` helper has browser-specific branches and can
 * fail in hardened single-file/offline deployments even though PDF rendering
 * itself succeeded. The application-owned path is already used by the
 * project file export and keeps object-URL lifetime handling in one
 * place.
 *
 * Node-based report smoke tests deliberately retain `doc.save()`: there is no
 * DOM download surface there and jsPDF writes the fixture to disk.
 *
 * @param {object} doc completed jsPDF document
 * @param {string} filename download filename
 */
export function downloadPdfDocument(doc, filename) {
  const bytes = doc.output('arraybuffer');
  assertPdfExportSize(bytes, filename || 'PDF');
  const browserDownloadAvailable =
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Blob !== 'undefined' &&
    typeof document.createElement('a')?.click === 'function';
  if (!browserDownloadAvailable) {
    doc.save(filename);
    return;
  }
  downloadBlob(new Blob([bytes], { type: 'application/pdf' }), filename);
}

// ============================================================================
// TEXT HELPERS
// ============================================================================

/**
 * PDF text normalisation: em/en dashes in catalogue and assessment texts are
 * replaced by a plain hyphen for the report output (house style). Presentation
 * only, changes no data.
 */
export function sanitizePdfText(value) {
  // The shared export text rules (no dash as
  // punctuation, ranges in words), the same derivation as the PDF guard.
  return sealedExportText(String(value ?? ''));
}

/**
 * Dictionary factory: returns an L(key, locale, ...args) function that resolves
 * `<prefix>.<key>` via tFor3() in the export target language.
 * Positional {0}/{1} placeholders.
 */
export function makeDict(prefix) {
  return function L(key, locale, ...args) {
    const params = {};
    // Each value is normalized on its own before it enters the sentence: a
    // dash inside a name ("Demo - Vision QA") must read the same in every
    // sentence, not depend on the dashes of the surrounding template.
    args.forEach((value, idx) => {
      params[idx] = sealedExportText(String(value), locale === 'en' ? 'en' : 'de');
    });
    return sanitizePdfText(tFor3(`${prefix}.${key}`, locale, params));
  };
}

/** Certificates from the system information with the subject the interface names for them. */
export function certificationNames(project, locale) {
  return [
    ['iso27001', 'ISO 27001', 'nav.isoInfoSec'],
    ['iso42001', 'ISO 42001', 'nav.isoAiMgmt'],
    ['iso27701', 'ISO/IEC 27701:2025', 'nav.isoPrivacyMgmt'],
    ['iec62443', 'ISA/IEC 62443', 'pdf.v3.certIec62443'],
  ]
    .filter(([key]) => project?.[key])
    .map(([, name, subject]) => `${name} (${tFor3(subject, locale)})`)
    .join(', ');
}

/**
 * Dictionary chain: like makeDict, looks the key up under the prefixes in turn
 * (report-specific texts before shared texts).
 */
export function makeDictChain(...prefixes) {
  const dicts = prefixes.map((prefix) => [prefix, makeDict(prefix)]);
  return function L(key, locale, ...args) {
    for (const [prefix, dict] of dicts) {
      const full = `${prefix}.${key}`;
      const value = tFor3(full, locale);
      const fallback = full.startsWith('pdf.v3.') ? `pdf.v2.${full.slice(7)}` : full;
      if (value !== full && value !== fallback) return dict(key, locale, ...args);
    }
    return dicts[dicts.length - 1][1](key, locale, ...args);
  };
}

/** Format a number per locale (DE: decimal comma). */
export function fmtNum(value, locale) {
  const text = String(value);
  return locale === 'de' ? text.replace('.', ',') : text;
}

/**
 * Date written out for the cover page ("6. Juli 2026, 16:59").
 * The ISO format is reserved for the document-information appendix. Uses
 * pdfNow(), so byte-stable contexts (evidence bundle) see the pinned time.
 */
export function fmtLongDateTime(locale) {
  // One date style for the whole document: the time of
  // the export in the local zone of the exporting machine, zone and offset
  // named ("14. November 2026, 11:00 Uhr MEZ (UTC+1)").
  return pdfDateTimeLocal(pdfNow(), locale);
}

/** Time zone of the exporting machine (IANA name, otherwise UTC). */
function exportTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Date and time in the local time zone of the export with zone name and
 * offset: "14. November 2026, 11:00 Uhr MEZ (UTC+1)" or "14 November
 * 2026, 11:00 CET (UTC+1)". If the zone has no short name of its own, only
 * the offset is shown ("14. November 2026, 05:00 Uhr (UTC-5)"). Same time zone,
 * same text; /CreationDate is not affected (UTC).
 */
export function pdfDateTimeLocal(value, locale) {
  const date = value instanceof Date ? value : new Date(value);
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const lang = locale === 'en' ? 'en' : 'de';
  const tag = lang === 'en' ? 'en-GB' : 'de-DE';
  const timeZone = exportTimeZone();
  const day = new Intl.DateTimeFormat(tag, {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat('de-DE', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  const part = (opts, type) =>
    (
      new Intl.DateTimeFormat(tag, { timeZone, ...opts })
        .formatToParts(date)
        .find((p) => p.type === type) || {}
    ).value || '';
  const rawOffset = part({ timeZoneName: 'shortOffset' }, 'timeZoneName');
  const offset = /^(GMT|UTC)([+-]0)?$/.test(rawOffset)
    ? 'UTC'
    : rawOffset.replace(/^GMT/, 'UTC').replace(/\u2212/g, '-');
  const name = part({ timeZoneName: 'short' }, 'timeZoneName');
  const named = name && !/^(GMT|UTC)([+\-\u2212]|$)/.test(name) && !/^[+\-\u2212]/.test(name);
  const suffix = lang === 'de' ? ' Uhr' : '';
  if (offset === 'UTC' && !named) return `${day}, ${time}${suffix} UTC`;
  return named
    ? `${day}, ${time}${suffix} ${name} (${offset})`
    : `${day}, ${time}${suffix} (${offset})`;
}

/** Date and time in UTC with the zone named ("14. November 2026, 10:00 UTC"). */
export function pdfDateTimeUtc(value, locale) {
  const text = formatExportDateTime(value, locale === 'en' ? 'en' : 'de', { utc: true });
  return text ? `${text} UTC` : '';
}

/** Date only: the local day of a point in time, or the plain day of a deadline. */
export function pdfDay(value, locale) {
  return formatExportDay(value, locale === 'en' ? 'en' : 'de');
}

/**
 * Confidentiality marking (PDF, DOCX, XLSX): only when brand.config.js >
 * pdf.confidentialityLabel sets it explicitly. There is no default;
 * without a label the function returns '' and the callers omit field and
 * separator. `locale` stays for the callers' signature.
 */
export function confidentialityLabel(locale) {
  void locale;
  try {
    const conf = brandPdfConfig() || {};
    if (Object.prototype.hasOwnProperty.call(conf, 'confidentialityLabel')) {
      return sanitizePdfText(String(conf.confidentialityLabel ?? '')).trim();
    }
  } catch (_) {
    /* config lookup is best effort */
  }
  return '';
}

// ============================================================================
// BASIC DRAWING HELPERS
// ============================================================================

export function setFont(doc, fontStyle = 'normal', size = 9, color = INK) {
  doc.setFont('helvetica', fontStyle);
  doc.setFontSize(size);
  doc.setTextColor(...color);
}

export function hairline(doc, x1, y, x2, color = HAIR, width = 0.18) {
  doc.setDrawColor(...color);
  doc.setLineWidth(width);
  doc.line(x1, y, x2, y);
}

/** New page break, returns the content start y. */
export function newPage(doc) {
  doc.addPage();
  return PAGE.contentTop;
}

/**
 * Start of a chapter (page direction): a short chapter shares
 * the page with the previous one when at least `minSpace` remains below the
 * last text; otherwise it starts on a new page. Returns the baseline y for
 * drawSectionTitle.
 */
export function sectionStart(doc, minSpace = 70) {
  const bottom = flowBottom(doc);
  const page = doc.getCurrentPageInfo().pageNumber;
  if (page > 2 && bottom > 0 && bottom + 14 + minSpace <= PAGE.contentBottom) {
    return bottom + 14;
  }
  return newPage(doc);
}

/** Usable body height of one content page (contentTop .. contentBottom). */
export function pageCapacity() {
  return PAGE.contentBottom - PAGE.contentTop;
}

/**
 * Start a new page when `needed` does not fit below `y`. `needed` is capped at
 * one page capacity, so a block taller than a whole page does not trigger a
 * page break on every call and then run past the footer. Callers
 * with such blocks must split them (drawLinesPaged / drawRowPaged).
 */
export function ensureRoom(doc, y, needed) {
  const required = Math.min(Math.max(0, Number(needed) || 0), pageCapacity());
  if (y + required > PAGE.contentBottom) return newPage(doc);
  return y;
}

/**
 * Draw pre-wrapped lines one by one with a page check per line, so a
 * paragraph of any length flows across pages. Returns the y below the last
 * line. `opts.onNewPage(y)` may redraw a context header and return the new y.
 */
export function drawLinesPaged(doc, lines, opts = {}) {
  const lineHeight = opts.lineHeight || 4.1;
  let y = opts.y;
  (lines || []).forEach((line) => {
    const before = y;
    y = ensureRoom(doc, y, lineHeight);
    if (y < before && typeof opts.onNewPage === 'function') {
      y = opts.onNewPage(y) ?? y;
    }
    if (typeof opts.beforeLine === 'function') opts.beforeLine();
    if (opts.align) doc.text(line, opts.x, y, { align: opts.align });
    else doc.text(line, opts.x, y);
    y += lineHeight;
  });
  return y;
}

/**
 * Draw a catalog-sourced title (GDPR action, AI Act obligation) completely:
 * wrap to the given width and page line by line. Shared so that the layout
 * stress gate can drive the exact primitive the reports use with long text;
 * a title is never cut to its first lines.
 */
export function drawTitleLines(doc, text, opts = {}) {
  const lines = doc.splitTextToSize(String(text ?? '') || '\u2013', opts.width);
  return drawLinesPaged(doc, lines, { x: opts.x, y: opts.y, lineHeight: opts.lineHeight || 4.8 });
}

/**
 * Normalize a free text exactly like drawWrapped renders it (measure ==
 * draw). Deliberately WITHOUT sanitizePdfText: GDPR/AI-Act texts keep their
 * en-dash ranges ("Art. 12-22" with U+2013); the analysis report sanitizes its
 * texts at the source (buildV2Record, L(), keyText). Unicode safety comes from
 * the document text guard.
 */
function wrappedValue(text) {
  return String(text ?? '').trim();
}

export function drawWrapped(doc, text, x, y, width, opts = {}) {
  const value = wrappedValue(text);
  if (!value) return y;
  const fontStyle = opts.fontStyle || 'normal';
  const size = opts.size || 8.6;
  const color = opts.color || MUTED;
  setFont(doc, fontStyle, size, color);
  const lines = doc.splitTextToSize(value, width);
  return drawLinesPaged(doc, lines, {
    x,
    y,
    lineHeight: opts.lineHeight || 4.1,
    // A page break inside the paragraph happens after the running chrome is
    // drawn by nobody yet; re-assert the font so the next line keeps its style.
    beforeLine: () => setFont(doc, fontStyle, size, color),
  });
}

export function measureWrapped(doc, text, width, size = 8.6, lineHeight = 4.1) {
  const value = wrappedValue(text);
  if (!value) return 0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size);
  return doc.splitTextToSize(value, width).length * lineHeight;
}

/**
 * Wrap `text` to `width` and keep at most `maxLines` lines. When text is cut,
 * the last kept line carries a visible '...' (never a silent cut). Only
 * for cover/header surfaces whose full value is printed in the body.
 * `opts.raw` skips the house-style dash normalization (meta values).
 *
 * @returns {{lines: string[], clamped: boolean}}
 */
export function clampLines(doc, text, width, maxLines, opts = {}) {
  const value = opts.raw ? String(text ?? '') : sanitizePdfText(String(text ?? ''));
  return clampTextLines(doc, value, width, maxLines);
}

/**
 * Generic table/key-value row that may flow across pages.
 *
 * `cols` = [{ x, lines, font: [fontStyle, size, color], align?, continuedLines? }].
 * Line i of every column is drawn at baseline y + i * lineHeight.
 *  - The row fits below y: drawn as one block.
 *  - It does not fit but is at most `keepTogetherMax` tall: moved to the next
 *    page as one block (no orphaned two-line fragments for short rows).
 *  - Taller rows are split: every page fragment takes as many lines as fit
 *    above contentBottom; columns may provide `continuedLines` (e.g. the
 *    label with "(cont.)") for fragments after the first.
 * `zebra` fills a background per fragment; `onNewPage(y)` can redraw a table
 * header and return the y where rows continue.
 *
 * @returns {number} y below the row
 */
export function drawRowPaged(doc, y, cols, opts = {}) {
  const lineHeight = opts.lineHeight ?? 4;
  const padBottom = opts.padBottom ?? 3.2;
  const rectTop = opts.rectTop ?? 4;
  const minHeight = opts.minHeight ?? 7;
  const keepTogetherMax = Math.min(opts.keepTogetherMax ?? 80, pageCapacity());
  const lineCount = Math.max(1, ...cols.map((col) => col.lines.length));
  const rowHeight = Math.max(minHeight, lineCount * lineHeight + padBottom);
  const breakPage = () => {
    const nextY = newPage(doc);
    return typeof opts.onNewPage === 'function' ? (opts.onNewPage(nextY) ?? nextY) : nextY;
  };

  const drawFragment = (fragmentY, from, count, continued) => {
    const height = Math.max(minHeight, count * lineHeight + padBottom);
    if (opts.zebra) {
      doc.setFillColor(...(opts.zebraColor || ZEBRA_BG));
      doc.rect(PAGE.marginLeft, fragmentY - rectTop, contentWidth(), height, 'F');
    }
    cols.forEach((col) => {
      const source = continued && col.continuedLines ? col.continuedLines : col.lines;
      const slice =
        col.continuedLines || col.repeatOnContinue
          ? source.slice(0, count)
          : source.slice(from, from + count);
      if (!slice.length) return;
      setFont(doc, ...(col.font || ['normal', 8.4, INK]));
      slice.forEach((line, idx) => {
        const lineY = fragmentY + idx * lineHeight;
        if (col.align) doc.text(line, col.x, lineY, { align: col.align });
        else doc.text(line, col.x, lineY);
      });
    });
    return fragmentY + height;
  };

  // Same fit rule as ensureRoom(y, rowHeight) for a block.
  if (y + rowHeight <= PAGE.contentBottom) {
    return drawFragment(y, 0, lineCount, false);
  }
  if (rowHeight <= keepTogetherMax) {
    return drawFragment(breakPage(), 0, lineCount, false);
  }

  // Split: column offsets advance together; a label column that is shorter
  // than the value simply ends earlier.
  let from = 0;
  let fragmentY = y;
  let continued = false;
  const minLines = Math.min(2, lineCount);
  const linesFitting = (top) => Math.floor((PAGE.contentBottom - padBottom - top) / lineHeight);
  while (from < lineCount) {
    let fit = linesFitting(fragmentY);
    if (fit < minLines) {
      fragmentY = breakPage();
      fit = linesFitting(fragmentY);
    }
    const count = Math.max(1, Math.min(fit, lineCount - from));
    const after = drawFragment(fragmentY, from, count, continued);
    from += count;
    continued = true;
    if (from < lineCount) fragmentY = breakPage();
    else return after;
  }
  return fragmentY;
}

// ============================================================================
// SECTION TITLES + TABLE OF CONTENTS
// ============================================================================

/** Language of the running export (falls back to the UI language). */
function exportLang() {
  return (getPdfLangCtx() || getCurrentLanguage()) === 'en' ? 'en' : 'de';
}

/**
 * Small label line above a chapter title: "Kapitel 3" for a number, the slot
 * itself for an appendix ("Anhang A"), nothing for an unnumbered section.
 */
export function sectionLabel(number) {
  const value = String(number ?? '').trim();
  if (!value) return '';
  if (/^\d+$/.test(value)) {
    return sanitizePdfText(tFor3('pdf.v3.chapterLabel', exportLang(), { 0: value }));
  }
  return sanitizePdfText(value);
}

/**
 * Chapter heading for the generators with baseline flow (EU AI Act, GDPR):
 * same implementation as in the analysis report (drawChapterHead).
 * `y` is the baseline of the following line; returns the next baseline.
 */
export function drawSectionTitle(doc, config, number, title, y, opts = {}) {
  const minContentAfter = opts.minContentAfter ?? 24;
  const label = opts.label ?? sectionLabel(number);
  const cleanTitle = sanitizePdfText(String(title ?? ''));
  let top = y - 4;
  if (
    top + chapterHeadHeight(doc, { label, title: cleanTitle }) + 4 + minContentAfter >
    PAGE.contentBottom
  ) {
    top = newPage(doc);
  }
  const page = doc.getCurrentPageInfo().pageNumber;
  const key = opts.key || `section:${page}:${Math.round(top * 100)}`;
  setAnchor(doc, key, top);
  const bottom = drawChapterHead(doc, top, { label, title: cleanTitle });
  const mark = {
    number,
    label,
    title: cleanTitle,
    page,
    y: top,
    key,
    level: opts.level || 1,
    appendix: opts.appendix === true,
  };
  if (Array.isArray(opts.toc)) opts.toc.push(mark);
  if (doc.__nav) doc.__nav.heads.push(mark);
  return bottom + 6.4;
}

/**
 * Table of contents on the reserved page: the same rows as in the analysis
 * report (drawTocRows), two levels, every row a link.
 */
export function drawToc(doc, config, tocTitle, marks, tocPageNumber) {
  doc.setPage(tocPageNumber);
  let y = PAGE.contentTop;
  setAnchor(doc, 'toc', y);
  y =
    v2Lines(doc, [sanitizePdfText(String(tocTitle))], PAGE.marginLeft, y, 13, 'bold', INK, 6.2) + 5;
  const entries = marks.map((mark) => ({
    key: mark.key,
    level: mark.level || 1,
    num: mark.number || '',
    label: mark.title,
    appendix: mark.appendix === true,
    page: mark.page,
    y: mark.y,
  }));
  return drawTocRows(doc, y, entries, {
    appendicesLabel: tFor3('pdf.v3.appendices', exportLang()),
    link: (entry, rect) => {
      const top = Number.isFinite(entry.y) ? entry.y : PAGE.contentTop;
      doc.link(rect.x, rect.y, rect.w, rect.h, {
        pageNumber: entry.page,
        top: Math.max(0, top - 6),
      });
      if (doc.__nav) {
        doc.__nav.links.push({
          page: tocPageNumber,
          ...rect,
          key: entry.key,
          toPage: entry.page,
          toY: top,
          pair: { type: 'toc', a: 'toc', b: entry.key },
          done: true,
        });
      }
    },
  });
}

// ============================================================================
// DOCUMENT METADATA + OUTLINE
// ============================================================================

/**
 * Set PDF document metadata uniformly: title/subject/author/creator plus the
 * assessment ID in Subject and Keywords: the reports are evidence documents
 * (among others the FRIA under Art. 27) and must be traceable to one assessment
 * even without the context of the file name.
 */
export function applyReportMetadata(doc, config, { title, docType, assessmentId } = {}) {
  doc.setProperties?.({
    title: sanitizePdfText(String(title || '')),
    subject: sanitizePdfText([docType, assessmentId].filter(Boolean).join(' · ')),
    author: sanitizePdfText(String(config?.brandName || '')),
    keywords: sanitizePdfText([assessmentId, docType].filter(Boolean).join(', ')),
    creator: sanitizePdfText(buildPdfCreator()),
  });
}

/**
 * PDF outline (bookmarks) from the same TOC marks that drawToc renders, so
 * navigation and the printed table of contents can never diverge.
 * Two levels. Annexes sit under one node "Annexes",
 * marks with `level: 2` under the preceding chapter mark; the page of the
 * table of contents is added as the first entry when passed.
 */
export function applyPdfOutline(doc, marks, opts = {}) {
  const outline = doc.outline;
  if (!outline || typeof outline.add !== 'function') return;
  const labelOf = (mark) =>
    sanitizePdfText(
      [mark.appendix ? mark.label : mark.number, mark.title]
        .map((part) => String(part ?? '').trim())
        .filter(Boolean)
        .join(' '),
    );
  if (opts.tocTitle && Number.isFinite(opts.tocPage)) {
    outline.add(null, sanitizePdfText(String(opts.tocTitle)), { pageNumber: opts.tocPage });
  }
  let chapter = null;
  let appendixNode = null;
  (marks || []).forEach((mark) => {
    const label = labelOf(mark);
    if (!label || !Number.isFinite(mark.page)) return;
    const number = String(mark.number ?? '').trim();
    // From the first annex on, all closing parts sit under "Annexes"
    // (same structure as in the analysis report).
    const isAppendix =
      (mark.level || 1) === 1 &&
      (mark.appendix === true || Boolean(appendixNode) || (number !== '' && !/^\d+$/.test(number)));
    if ((mark.level || 1) > 1 && chapter) {
      outline.add(chapter, label, { pageNumber: mark.page });
      return;
    }
    if (isAppendix) {
      if (!appendixNode) {
        appendixNode = outline.add(
          null,
          sanitizePdfText(tFor3('pdf.v3.appendices', exportLang())),
          {
            pageNumber: mark.page,
          },
        );
      }
      chapter = outline.add(appendixNode, label, { pageNumber: mark.page });
      return;
    }
    chapter = outline.add(null, label, { pageNumber: mark.page });
  });
}

/**
 * Completion of a report document: set deferred links, write catalogue
 * additions and metadata (language, DisplayDocTitle, bookmark pane, page
 * labels, XMP), pin /CreationDate in UTC and optionally the file ID.
 * `onProtocol` receives the navigation and layout log (tests only).
 */
export function finishV2Document(doc, config, opts = {}) {
  const lang = opts.lang === 'en' ? 'en' : 'de';
  resolveNavigation(doc);
  finalizeReportDoc(doc, {
    lang,
    title: sanitizePdfText(String(opts.title || '')),
    subject: sanitizePdfText([opts.docType, opts.assessmentId].filter(Boolean).join(', ')),
    author: sanitizePdfText(String(config?.brandName || '')),
    keywords: sanitizePdfText([opts.assessmentId, opts.docType].filter(Boolean).join(', ')),
    creator: sanitizePdfText(buildPdfCreator()),
    coverLabel: sanitizePdfText(tFor3('pdf.v3.coverLabel', lang)),
    now: opts.now instanceof Date ? opts.now : pdfNow(),
    fileId: opts.fileId,
  });
  if (typeof opts.onProtocol === 'function')
    opts.onProtocol({ ...readReportProtocol(doc), fields: readFormFields(doc) });
}

// ============================================================================
// COVER PAGE BUILDING BLOCKS
// ============================================================================

/**
 * Places the name line (brandLine) and the document type on the cover header
 * row without collision. The document type, as the more important information,
 * stays complete as long as it fits the row on its own. The redundant name line
 * is reduced in size first and then, if necessary, shortened deterministically.
 */
export function fitCoverHeaderPair(
  doc,
  {
    brandLine,
    docTypeLabel,
    left,
    right,
    gap = 6,
    brandFontSize = 11.5,
    minBrandFontSize = 8.5,
    docTypeFontSize = 8.2,
  },
) {
  const brandValue = sanitizePdfText(String(brandLine || '')).trim();
  const docTypeValue = sanitizePdfText(String(docTypeLabel || '')).trim();
  const availableWidth = Math.max(0, Number(right) - Number(left));

  setFont(doc, 'bold', docTypeFontSize, FAINT);
  let fittedDocType = fitTextToWidth(doc, docTypeValue, availableWidth);
  let docTypeWidth = fittedDocType ? doc.getTextWidth(fittedDocType) : 0;
  if (docTypeWidth > availableWidth) {
    fittedDocType = '';
    docTypeWidth = 0;
  }
  const pairGap = brandValue && fittedDocType ? gap : 0;
  const brandBudget = Math.max(0, availableWidth - docTypeWidth - pairGap);

  let fittedBrandFontSize = brandFontSize;
  setFont(doc, 'bold', fittedBrandFontSize, INK);
  while (
    brandValue &&
    fittedBrandFontSize > minBrandFontSize &&
    doc.getTextWidth(brandValue) > brandBudget
  ) {
    fittedBrandFontSize = Math.max(minBrandFontSize, fittedBrandFontSize - 0.5);
    setFont(doc, 'bold', fittedBrandFontSize, INK);
  }
  let fittedBrand = fitTextToWidth(doc, brandValue, brandBudget);
  let brandWidth = fittedBrand ? doc.getTextWidth(fittedBrand) : 0;
  if (brandWidth > brandBudget) {
    fittedBrand = '';
    brandWidth = 0;
  }

  return {
    brandText: fittedBrand,
    brandFontSize: fittedBrandFontSize,
    brandWidth,
    docTypeText: fittedDocType,
    docTypeFontSize,
    docTypeWidth,
    gap: fittedBrand && fittedDocType ? gap : 0,
  };
}

/** Cover header row: logo, name line and document type. */
export function drawBrandRow(doc, config, logoImage, docTypeLabel) {
  const right = PAGE.width - PAGE.marginRight;
  let x = PAGE.marginLeft;
  const centerY = 22;
  if (logoImage) {
    try {
      const logoH = Math.min(config.logoHeight || 11, 11);
      const logoW = logoH * (config.logoAspectRatio || 1);
      doc.addImage(
        logoImage,
        'PNG',
        x,
        centerY - logoH / 2,
        logoW,
        logoH,
        PDF_LOGO_IMAGE.alias,
        PDF_LOGO_IMAGE.compression,
      );
      x += logoW + 5;
    } catch (err) {
      console.warn('[RKF PDF V2] Logo insertion failed:', err);
    }
  }
  const brandLine =
    config.showBrandText === false && !config.headerBrandLine
      ? ''
      : config.headerBrandLine || config.brandName;
  const layout = fitCoverHeaderPair(doc, {
    brandLine,
    docTypeLabel,
    left: x,
    right,
  });
  if (layout.brandText) {
    setFont(doc, 'bold', layout.brandFontSize, INK);
    doc.text(layout.brandText, x, centerY + 1.6);
  }
  if (layout.docTypeText) {
    setFont(doc, 'bold', layout.docTypeFontSize, FAINT);
    doc.text(layout.docTypeText, right, centerY + 1.6, { align: 'right' });
  }
  // No full-width rule below the header row.
}

const META_ROW_HEIGHT = 8.2;
const META_LINE = 3.8;
const META_GAP = 10;
/** Upper bound for an identifier that is wrapped instead of clamped. */
const META_ID_MAX_LINES = 6;

function metaColumnWidth() {
  return (contentWidth() - META_GAP) / 2;
}

/**
 * Layout of one meta-grid cell. Values that fit next to the label stay
 * inline (right aligned, unchanged look). Longer values stack: label on top,
 * value below in full column width, at most `maxLines` lines with a visible
 * '...'. Rows flagged `{ id: true }` (assessment/system/GRC IDs) are
 * wrapped, never clamped, up to META_ID_MAX_LINES as a sanity bound; their
 * full value is repeated in the document-information appendix.
 */
function metaCellLayout(doc, row, maxLines) {
  const columnWidth = metaColumnWidth();
  // Meta values keep their placeholder dashes (no sanitizePdfText here);
  // Unicode safety comes from the document text guard.
  const label = String(row[0] ?? '');
  const value = String(row[1] ?? '').trim() || '–';
  const isId = Boolean(row[2]?.id);
  setFont(doc, 'normal', 8.2, FAINT);
  const labelWidth = doc.getTextWidth(label);
  setFont(doc, 'bold', 8.2, INK);
  const inlineWidth = columnWidth - labelWidth - 4;
  if (inlineWidth > 0 && doc.getTextWidth(value) <= inlineWidth) {
    return { label, inline: true, lines: [value], height: META_ROW_HEIGHT, clamped: false };
  }
  const { lines, clamped } = clampLines(
    doc,
    value,
    columnWidth,
    isId ? META_ID_MAX_LINES : maxLines,
    { raw: true },
  );
  return {
    label,
    inline: false,
    lines,
    height: META_ROW_HEIGHT + lines.length * META_LINE,
    clamped,
  };
}

function metaColumns(rows) {
  const perColumn = Math.ceil(rows.length / 2);
  return [rows.slice(0, perColumn), rows.slice(perColumn)];
}

/** Height of the meta grid for a given stacked-value line budget. */
export function measureMetaGrid(doc, rows, maxLines = 3) {
  return Math.max(
    0,
    ...metaColumns(rows).map((columnRows) =>
      columnRows.reduce((sum, row) => sum + metaCellLayout(doc, row, maxLines).height, 0),
    ),
  );
}

/**
 * Two-column meta grid (label left, value right-aligned or stacked).
 * rows: [label, value, { id?: boolean }?]. Returns the y below the taller column.
 */
export function drawMetaGrid(doc, rows, y, opts = {}) {
  const maxLines = opts.maxLines ?? 3;
  const columnWidth = metaColumnWidth();
  let bottom = y;
  metaColumns(rows).forEach((columnRows, column) => {
    const x = PAGE.marginLeft + column * (columnWidth + META_GAP);
    let rowY = y;
    columnRows.forEach((row) => {
      const cell = metaCellLayout(doc, row, maxLines);
      setFont(doc, 'normal', 8.2, FAINT);
      doc.text(cell.label, x, rowY);
      setFont(doc, 'bold', 8.2, INK);
      if (cell.inline) {
        doc.text(cell.lines[0], x + columnWidth, rowY, { align: 'right' });
      } else {
        cell.lines.forEach((line, idx) => doc.text(line, x, rowY + (idx + 1) * META_LINE));
      }
      const ruleY = rowY + cell.height - META_ROW_HEIGHT + 2.6;
      hairline(doc, x, ruleY, x + columnWidth);
      rowY += cell.height;
    });
    bottom = Math.max(bottom, rowY);
  });
  return bottom;
}

/** Key figure box (label, value, sub line); hot = red tone for action needed. */
export function drawFigBox(doc, x, y, width, fig) {
  const height = 21;
  if (fig.hot) {
    doc.setFillColor(254, 247, 247);
    doc.setDrawColor(243, 200, 200);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...HAIR);
  }
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, width, height, 1.6, 1.6, 'FD');
  setFont(doc, 'bold', 7, FAINT);
  doc.text(String(fig.label), x + 3.4, y + 5.4);
  setFont(doc, 'bold', 12.5, fig.hot ? CHIP_STYLES.bad.dot : INK);
  doc.text(String(fig.value), x + 3.4, y + 12.4);
  setFont(doc, 'normal', 7.2, MUTED);
  // Two sub lines fit the fixed box; longer qualifiers end in '...'.
  const subLines = clampLines(doc, String(fig.sub || ''), width - 7, 2).lines;
  subLines.forEach((line, idx) => doc.text(line, x + 3.4, y + 16.6 + idx * 3.2));
  return y + height;
}

// ============================================================================
// CONTENT BUILDING BLOCKS (table replacement, Q&A, banners, checklists)
// ============================================================================

/**
 * Zebra key/value rows (system description, document information).
 * Values wrap over several lines; a row taller than a third of a page
 * (e.g. a system description with 10,000 characters or a name with
 * 5,000 characters) continues across pages, and the label carries the suffix
 * "(Forts.)" / "(cont.)" on the following pages.
 */
function keyValueRowLayout(doc, label, value, labelWidth) {
  const valueWidth = contentWidth() - labelWidth - 4;
  const labelText = sanitizePdfText(String(label ?? '\u2013'));
  setFont(doc, 'bold', 8.4, MUTED);
  const labelLines = doc.splitTextToSize(labelText, Math.max(8, labelWidth - 5));
  setFont(doc, 'normal', 8.4, INK);
  const valueLines = doc.splitTextToSize(sanitizePdfText(String(value ?? '\u2013')), valueWidth);
  return { labelText, labelLines, valueLines };
}

function continuedLabel() {
  const translated = tFor3('pdf.v3.continued', exportLang());
  return sanitizePdfText(translated && translated !== 'pdf.v3.continued' ? translated : 'cont.');
}

export function drawKeyValueRows(doc, rows, y, opts = {}) {
  const labelWidth = opts.labelWidth ?? 44;
  rows.forEach(([label, value], idx) => {
    const { labelText, labelLines, valueLines } = keyValueRowLayout(doc, label, value, labelWidth);
    setFont(doc, 'bold', 8.4, MUTED);
    const continuedLines = doc.splitTextToSize(
      `${labelText} (${continuedLabel()})`,
      Math.max(8, labelWidth - 5),
    );
    y = drawRowPaged(
      doc,
      y,
      [
        {
          x: PAGE.marginLeft + 1.5,
          lines: labelLines,
          continuedLines,
          font: ['bold', 8.4, MUTED],
        },
        { x: PAGE.marginLeft + labelWidth, lines: valueLines, font: ['normal', 8.4, INK] },
      ],
      { zebra: idx % 2 === 0, keepTogetherMax: opts.keepTogetherMax ?? pageCapacity() / 3 },
    );
  });
  return y;
}

/**
 * Document-information rows with the identifiers shown on the cover. The
 * cover may wrap or (beyond a sanity bound) clamp them; the appendix always
 * carries the complete values (full value in the body).
 */
export function docInfoIdentifierRows(locale, { assessmentId, appId, grcRefId } = {}) {
  return [
    ['pdf.v3.metaAssessmentId', assessmentId],
    ['pdf.v3.metaSystemId', appId],
    ['pdf.v3.metaGrcRef', grcRefId],
  ]
    .filter(([, value]) => String(value ?? '').trim())
    .map(([key, value]) => [sanitizePdfText(tFor3(key, locale)), String(value).trim()]);
}

/**
 * Optional document-information row: how many characters of the
 * assessment data were transliterated or replaced for the PDF standard font.
 * `stats` comes from a pre-pass (countPdfTextReplacements) over the report
 * model, so text rendered after the appendix is included as well.
 *
 * @returns {[string, string] | null}
 */
export function docInfoGlyphRow(locale, stats) {
  const replaced = Number(stats?.replaced || 0);
  if (!(replaced > 0)) return null;
  return [
    sanitizePdfText(tFor3('pdf.v3.docInfoGlyphFallback', locale)),
    sanitizePdfText(tFor3('pdf.v3.docInfoGlyphFallbackValue', locale, { 0: String(replaced) })),
  ];
}

/**
 * Result banner (classification / check result): icon circle, title,
 * justification text. kind: ok | warn | bad | neutral | acc.
 */
export function drawVerdictBanner(doc, config, banner, y) {
  const palette =
    banner.kind === 'acc' ? accentPalette(config) : CHIP_STYLES[banner.kind] || CHIP_STYLES.neutral;
  const width = contentWidth();
  const textX = PAGE.marginLeft + 21;
  const textWidth = width - 26;
  doc.setFontSize(8.4);
  const bodyLines = banner.text ? doc.splitTextToSize(String(banner.text), textWidth) : [];
  // Title: up to two lines, a longer title ends in '...' (banner titles
  // are status labels whose full text is part of the body below).
  setFont(doc, 'bold', 11.5, INK);
  const titleLines = clampLines(doc, String(banner.title ?? ''), textWidth, 2).lines;
  const titleExtra = Math.max(0, titleLines.length - 1) * 5;
  const height = Math.max(24, 13.5 + titleExtra + bodyLines.length * 4.05 + 4);
  y = ensureRoom(doc, y, height + 4);

  doc.setFillColor(...palette.bg);
  doc.setDrawColor(...palette.dot);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE.marginLeft, y, width, height, 2.2, 2.2, 'FD');

  // Icon circle with a short symbol (WinAnsi-safe: !, ?, check mark as a drawing)
  const iconCx = PAGE.marginLeft + 10.5;
  const iconCy = y + 10.5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.dot);
  doc.setLineWidth(0.7);
  doc.circle(iconCx, iconCy, 5.2, 'FD');
  if (banner.kind === 'ok') {
    doc.setDrawColor(...palette.dot);
    doc.setLineWidth(0.9);
    doc.line(iconCx - 2.2, iconCy + 0.3, iconCx - 0.6, iconCy + 2);
    doc.line(iconCx - 0.6, iconCy + 2, iconCx + 2.4, iconCy - 1.8);
  } else {
    setFont(doc, 'bold', 11, palette.dot);
    doc.text(banner.kind === 'neutral' || banner.kind === 'acc' ? 'i' : '!', iconCx, iconCy + 1.4, {
      align: 'center',
    });
  }

  setFont(doc, 'bold', 11.5, INK);
  titleLines.forEach((line, idx) => doc.text(line, textX, y + 8.2 + idx * 5));
  setFont(doc, 'normal', 8.4, MUTED);
  bodyLines.forEach((line, idx) => doc.text(line, textX, y + 13.5 + titleExtra + idx * 4.05));
  return y + height + 5;
}

/**
 * Numbered question/answer path (decision path): question on the left,
 * answer bold right-aligned, number circle in the accent colour.
 */
export function drawPathList(doc, config, items, y) {
  const right = PAGE.width - PAGE.marginRight;
  const answerMaxWidth = 66;
  items.forEach((item, idx) => {
    const answer = String(item.answer || '–');
    // Answers wrap over several lines (multi-select answers must never be
    // silently cut off); measured with the actual font.
    setFont(doc, 'bold', 8.6, INK);
    const answerWidth = Math.min(doc.getTextWidth(answer) + 4, answerMaxWidth);
    const answerLines = doc.splitTextToSize(answer, answerWidth);
    setFont(doc, 'normal', 8.6, MUTED);
    const questionWidth = contentWidth() - 12 - answerWidth - 4;
    const questionLines = doc.splitTextToSize(String(item.question || ''), questionWidth);
    const refLine = item.ref ? 1 : 0;
    const rowHeight = Math.max(
      8,
      Math.max(questionLines.length, answerLines.length) * 4.1 + refLine * 3.6 + 4,
    );
    y = ensureRoom(doc, y, rowHeight);

    doc.setFillColor(...(config.accentSoft || accentPalette(config).bg));
    doc.circle(PAGE.marginLeft + 3, y + 0.4, 2.7, 'F');
    setFont(doc, 'bold', 7.4, config.accentColor);
    doc.text(String(item.num ?? idx + 1), PAGE.marginLeft + 3, y + 1.5, { align: 'center' });

    setFont(doc, 'normal', 8.6, MUTED);
    questionLines.forEach((line, lineIdx) =>
      doc.text(line, PAGE.marginLeft + 9, y + lineIdx * 4.1 + 1.5),
    );
    setFont(doc, 'bold', 8.6, INK);
    answerLines.forEach((line, lineIdx) =>
      doc.text(line, right, y + lineIdx * 4.1 + 1.5, { align: 'right' }),
    );
    if (item.ref) {
      setFont(doc, 'normal', 7.2, FAINT);
      doc.text(String(item.ref), PAGE.marginLeft + 9, y + questionLines.length * 4.1 + 1.7);
    }
    hairline(doc, PAGE.marginLeft, y + rowHeight - 2.2, right);
    y += rowHeight + 1.2;
  });
  return y;
}

/**
 * Q&A block (FRIA fields, GDPR detailed answers): bold question, answer text,
 * subtle legal reference below.
 */
export function drawQaBlock(doc, config, qa, y) {
  const width = contentWidth();
  doc.setFontSize(8.4);
  const questionHeight = measureWrapped(doc, qa.question, width, 9, 4.3);
  y = ensureRoom(doc, y, questionHeight + 10);
  y = drawWrapped(doc, qa.question, PAGE.marginLeft, y, width, {
    fontStyle: 'bold',
    size: 9,
    color: INK,
    lineHeight: 4.3,
  });
  y = drawWrapped(doc, qa.answer, PAGE.marginLeft, y + 0.6, width - 4, {
    size: 8.6,
    color: qa.answerMuted ? FAINT : INK,
    lineHeight: 4.2,
    fontStyle: qa.answerMuted ? 'italic' : 'normal',
  });
  if (qa.ref) {
    y = ensureRoom(doc, y, 4);
    setFont(doc, 'normal', 7.2, config.accentColor);
    doc.text(String(qa.ref), PAGE.marginLeft, y + 0.6);
    y += 4;
  }
  return y + 3.2;
}

/**
 * Checklist row (obligation check): box (done/open), title,
 * description, article anchor on the right.
 */
export function drawChecklistRow(doc, config, item, y) {
  const right = PAGE.width - PAGE.marginRight;
  const anchor = String(item.anchor || '').trim();
  const textX = PAGE.marginLeft + 8;
  const bodyWidth = contentWidth() - 8;
  const columnGap = 4;
  const minTitleWidth = 96;
  const maxAnchorWidth = Math.max(0, Math.min(60, bodyWidth - minTitleWidth - columnGap));

  // Long legal anchors get a limited, multi-line column. This keeps the title
  // readable even with chains of sources; below the taller header block the
  // description uses the full content width again.
  setFont(doc, 'bold', 7.4, config.accentColor);
  // A small measuring buffer keeps splitTextToSize() from needlessly wrapping
  // short anchors because of rounding differences at the exact text width.
  const anchorWidth = anchor ? Math.min(doc.getTextWidth(anchor) + 1, maxAnchorWidth) : 0;
  const anchorLines = anchor ? doc.splitTextToSize(anchor, anchorWidth) : [];
  const textWidth = bodyWidth - (anchor ? anchorWidth + columnGap : 0);
  setFont(doc, 'bold', 8.6, INK);
  const titleLines = doc.splitTextToSize(String(item.title || ''), textWidth);
  const headerHeight = Math.max(titleLines.length * 4.2, anchorLines.length * 3.5);
  // Only the header block is reserved as a unit; the description
  // (e.g. long comments) wraps across pages via drawWrapped.
  y = ensureRoom(doc, y, headerHeight + 6);

  const boxY = y - 0.6;
  if (item.done) {
    doc.setFillColor(...CHIP_STYLES.ok.dot);
    doc.roundedRect(PAGE.marginLeft, boxY - 3, 4.4, 4.4, 0.9, 0.9, 'F');
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.7);
    doc.line(PAGE.marginLeft + 1.1, boxY - 0.9, PAGE.marginLeft + 1.9, boxY + 0.1);
    doc.line(PAGE.marginLeft + 1.9, boxY + 0.1, PAGE.marginLeft + 3.4, boxY - 1.9);
  } else {
    doc.setDrawColor(...FAINT);
    doc.setLineWidth(0.4);
    doc.roundedRect(PAGE.marginLeft, boxY - 3, 4.4, 4.4, 0.9, 0.9, 'D');
  }

  setFont(doc, 'bold', 8.6, INK);
  titleLines.forEach((line, idx) => doc.text(line, textX, y + idx * 4.2));
  if (anchor) {
    setFont(doc, 'bold', 7.4, config.accentColor);
    anchorLines.forEach((line, idx) => {
      doc.text(line, right, y + idx * 3.5, { align: 'right' });
    });
  }
  let cursorY = y + headerHeight;
  if (item.desc) {
    cursorY = drawWrapped(doc, item.desc, textX, cursorY, bodyWidth, {
      size: 7.8,
      color: MUTED,
      lineHeight: 3.8,
    });
  }
  cursorY = ensureRoom(doc, cursorY, 4.4);
  hairline(doc, PAGE.marginLeft, cursorY + 0.6, right);
  return cursorY + 4.4;
}

// ============================================================================
// RUNNING HEADERS / FOOTERS
// ============================================================================

/**
 * Apply running headers and footers to all pages.
 *
 * @param {object} doc jsPDF document
 * @param {object} opts
 * @param {string} opts.headerLeft   header left (name + report title)
 * @param {string} opts.headerRight  header right (system name)
 * @param {string} opts.footerLeft   footer text left (version/content state)
 * @param {(page:number,total:number)=>string} opts.footerRight footer text right
 * @param {(totalPages:number)=>void} [opts.coverFooter] draws the cover footer
 * @param {Set<number>} [opts.skipHeaderPages] pages without a running header
 */
export function drawRunningChrome(doc, opts) {
  // No rules. Head: report kind and real system name on the
  // left, the current chapter on the right. Foot: classification and document
  // line on the left, "Seite x von y" on the right.
  const totalPages = doc.getNumberOfPages();
  const right = PAGE.width - PAGE.marginRight;
  const skip = opts.skipHeaderPages || new Set();
  const chapters = (opts.toc || [])
    .filter((mark) => (mark.level || 1) === 1)
    .slice()
    .sort((a, b) => a.page - b.page || (a.y || 0) - (b.y || 0));
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      if (!skip.has(page)) {
        const current =
          chapters.find((mark) => mark.page === page) ||
          [...chapters].reverse().find((mark) => mark.page < page);
        const chapterText = current
          ? [current.label, current.title].filter(Boolean).join('  ')
          : '';
        setFont(doc, 'normal', 8, MUTED);
        const chapterFit = fitTextToWidth(doc, sanitizePdfText(chapterText), contentWidth() * 0.45);
        const chapterWidth = chapterFit ? doc.getTextWidth(chapterFit) : 0;
        if (chapterFit) doc.text(chapterFit, right, 12, { align: 'right' });
        setFont(doc, 'bold', 8, INK);
        const kind = sanitizePdfText(String(opts.reportKind || opts.headerLeft || ''));
        const kindWidth = kind ? doc.getTextWidth(kind) : 0;
        if (kind) doc.text(kind, PAGE.marginLeft, 12);
        setFont(doc, 'normal', 8, MUTED);
        const nameBudget = contentWidth() - chapterWidth - kindWidth - 12;
        const name = fitTextToWidth(
          doc,
          sanitizePdfText(String(opts.systemName || opts.headerRight || '')),
          Math.max(0, nameBudget),
        );
        if (name) doc.text(name, PAGE.marginLeft + kindWidth + (kind ? 3 : 0), 12);
        logBox(doc, 'head', PAGE.marginLeft, 8.8, contentWidth(), 4.4);
      }
      drawFooterLine(doc, opts, page, totalPages);
    } else if (typeof opts.coverFooter === 'function') {
      opts.coverFooter(totalPages);
    }
  }
}

function drawFooterLine(doc, opts, page, totalPages) {
  const right = PAGE.width - PAGE.marginRight;
  const pageText = sanitizePdfText(
    typeof opts.pageText === 'function'
      ? opts.pageText(page, totalPages)
      : tFor3('pdf.v3.pageOf', exportLang(), { 0: page, 1: totalPages }),
  );
  setFont(doc, 'normal', 8, MUTED);
  const pageWidth = doc.getTextWidth(pageText);
  doc.text(pageText, right, PAGE.footerY, { align: 'right' });
  let x = PAGE.marginLeft;
  const classification = sanitizePdfText(String(opts.classification || ''));
  if (classification) {
    setFont(doc, 'bold', 8, INK);
    doc.text(classification, x, PAGE.footerY);
    x += doc.getTextWidth(classification) + 4;
  }
  setFont(doc, 'normal', 8, MUTED);
  const line = fitTextToWidth(
    doc,
    sanitizePdfText(String(opts.footerLeft || '')),
    Math.max(0, right - pageWidth - 8 - x),
  );
  if (line) doc.text(line, x, PAGE.footerY);
  logBox(doc, 'foot', PAGE.marginLeft, PAGE.footerY - 3.4, contentWidth(), 4.4);
}

/** Cover footer line without a rule (classification and document details left, right text right). */
export function drawCoverFooterLine(doc, leftText, rightText) {
  setFont(doc, 'normal', 8, MUTED);
  const right = PAGE.width - PAGE.marginRight;
  const rightValue = sanitizePdfText(String(rightText ?? ''));
  const rightWidth = rightValue ? doc.getTextWidth(rightValue) : 0;
  if (rightValue) doc.text(rightValue, right, PAGE.footerY, { align: 'right' });
  const leftValue = fitTextToWidth(
    doc,
    sanitizePdfText(String(leftText ?? '')),
    contentWidth() - rightWidth - 8,
  );
  if (leftValue) doc.text(leftValue, PAGE.marginLeft, PAGE.footerY);
  logBox(doc, 'foot', PAGE.marginLeft, PAGE.footerY - 3.4, contentWidth(), 4.4);
}

/**
 * Legal notice for EU AI Act and GDPR: same heading and same text as in the
 * analysis report (drawLegalBody).
 */
export function drawLegalSection(doc, config, opts = {}) {
  const translated = tPdf('pdf.shared.legalNoticeTitle');
  const title =
    translated && translated !== 'pdf.shared.legalNoticeTitle'
      ? translated
      : 'Important Legal Notice';
  const y = drawSectionTitle(doc, config, '', title, sectionStart(doc, 60) + 4, {
    toc: opts.toc,
    key: 'legal',
  });
  return drawLegalBody(doc, y - 6.4 + 5);
}

/**
 * Approval and statement as the last annex (EU AI Act, GDPR): same page as in
 * the analysis report (drawApprovalBody, fillable fields).
 */
export function drawApprovalAppendix(doc, config, { toc, letter, locale }) {
  const label = tFor3('pdf.v3.appendixLabel', locale, { 0: letter });
  const top = newPage(doc);
  const y = drawSectionTitle(doc, config, letter, tFor3('pdf.v3.secApproval', locale), top + 4, {
    toc,
    label,
    appendix: true,
    key: 'app-approval',
  });
  return drawApprovalBody(doc, y - 6.4 + 5, { locale, variant: 'result' });
}

// ============================================================================
// BUILDING BLOCKS (one implementation for all three reports)
// ============================================================================
//
// All recurring elements of the reports come from here: text and line helpers,
// tags, chapter and section headings, paragraphs with page flow, tables,
// notice box, links, cover page with side column and labelled blocks, table of
// contents, document information and integrity, legal notice, approval and
// statement. Analysis, EU AI Act and GDPR call the same functions; the geometry
// lives in V2_GEOMETRY and the gate compares it across the three reports.

const B_ML = 18;
const B_CW = 174;
const B_XR = B_ML + B_CW;
const B_TOP = 27;
const B_BOTTOM = 273;

export const V2_GEOMETRY = Object.freeze({
  marginLeft: B_ML,
  contentWidth: B_CW,
  right: B_XR,
  top: B_TOP,
  bottom: B_BOTTOM,
  coverTop: 44,
  coverMarginWidth: 36,
  coverGutter: 6,
  coverX: B_ML + 36 + 6,
  coverWidth: B_XR - (B_ML + 36 + 6),
  tagHeight: 4.6,
  tagRadius: 0.6,
  tagPadX: 1.5,
  chapterLabelSize: 8,
  chapterTitleSize: 13,
  chapterTitleLead: 6.2,
  subHeadSize: 10.5,
  headY: 12,
  footY: 283,
});

/** Tag tints (independent of the accent colour, always with text). */
export const TAG_STYLES = Object.freeze({
  ok: { fill: [228, 241, 233], text: [16, 82, 46] },
  warn: { fill: [250, 239, 222], text: [112, 66, 8] },
  bad: { fill: [247, 226, 226], text: [128, 28, 28] },
  neutral: { fill: [236, 239, 244], text: [55, 64, 80] },
});

/** Tag style for a kind; 'acc' follows the accent colour. */
export function tagStyle(kind, config) {
  if (kind === 'acc' && config) {
    const palette = accentPalette(config);
    return { fill: palette.bg, text: palette.text };
  }
  return TAG_STYLES[kind] || TAG_STYLES.neutral;
}

export function v2Lead(size) {
  if (size >= 13) return 6.2;
  if (size >= 10.5) return 5.2;
  if (size >= 9) return 4.5;
  if (size >= 8) return 4;
  return 3.6;
}

/** Wrapping in the target style (text rules applied). */
export function v2Wrap(doc, text, width, size, weight = 'normal') {
  setFont(doc, weight, size);
  return doc.splitTextToSize(sanitizePdfText(String(text ?? '')), width * 0.985);
}

/** Lines from the top edge yTop; returns the bottom edge. */
export function v2Lines(
  doc,
  lines,
  x,
  yTop,
  size,
  weight = 'normal',
  color = INK,
  lh = v2Lead(size),
) {
  setFont(doc, weight, size, color);
  lines.forEach((line, idx) => doc.text(line, x, yTop + lh * 0.74 + idx * lh));
  return yTop + lines.length * lh;
}

/** Shorten text to one line (visible ellipsis). */
export function v2FitLine(doc, text, width) {
  let value = sanitizePdfText(String(text ?? ''));
  const max = width * 0.98;
  if (doc.getTextWidth(value) <= max) return value;
  const full = value;
  while (value.length > 1 && doc.getTextWidth(`${value}…`) > max)
    value = value.slice(0, -1).trimEnd();
  // Ends with a whole word when that costs only a small part of the line.
  const lastSpace = value.lastIndexOf(' ');
  if (/\S/.test(full[value.length]) && lastSpace > value.length * 0.7)
    value = value.slice(0, lastSpace);
  return `${value.replace(/(?<![,;:\s])[,;:\s]+$/, '')}…`;
}

/** At most max lines; the last one visibly shortened when text is missing. */
export function v2Clamp(doc, lines, max, width, size, weight = 'normal') {
  if (lines.length <= max) return lines;
  setFont(doc, weight, size);
  const kept = lines.slice(0, max);
  kept[max - 1] = v2FitLine(doc, `${kept[max - 1]} ${lines[max]}`, width * 0.985);
  return kept;
}

/** Additionally wraps after hyphens, also sealed ones (long identifiers without spaces). */
export function v2WrapHyphen(doc, text, width, size, weight = 'normal') {
  setFont(doc, weight, size);
  const lines = [];
  let current = '';
  sanitizePdfText(String(text ?? ''))
    .split(' ')
    .forEach((word, wi) => {
      word.split(/(?<=[-\ufdd8])/).forEach((part, pi) => {
        const glue = pi === 0 && wi > 0 && current ? ' ' : '';
        if (!current || doc.getTextWidth(current + glue + part) <= width * 0.98)
          current += glue + part;
        else {
          lines.push(current);
          current = part;
        }
      });
    });
  if (current) lines.push(current);
  return lines.flatMap((line) =>
    doc.getTextWidth(line) > width * 0.98 ? doc.splitTextToSize(line, width * 0.98) : [line],
  );
}

export function v2TagWidth(doc, label) {
  setFont(doc, 'bold', 8);
  return doc.getTextWidth(label) + 2 * V2_GEOMETRY.tagPadX;
}

/** Tag (radius 0.6 mm, no dot). Returns the width. */
export function drawTag(doc, x, yTop, label, style, maxWidth = Infinity) {
  setFont(doc, 'bold', 8);
  const text = maxWidth < Infinity ? v2FitLine(doc, label, maxWidth - 3) : sanitizePdfText(label);
  const width = v2TagWidth(doc, text);
  const { tagHeight: h, tagRadius: r, tagPadX: px } = V2_GEOMETRY;
  doc.setFillColor(...style.fill);
  doc.roundedRect(x, yTop, width, h, r, r, 'F');
  setFont(doc, 'bold', 8, style.text);
  doc.text(text, x + px, yTop + 3.3);
  logBox(doc, 'tag', x, yTop, width, h);
  return width;
}

/** Inline link in the accent colour with a hairline. Returns the width. */
export function drawInlineLink(doc, label, x, yBase, key, opts = {}) {
  const size = opts.size || 8;
  const accent = opts.accent || INK;
  setFont(doc, 'normal', size, accent);
  const text = sanitizePdfText(label);
  const width = doc.getTextWidth(text);
  const x0 = opts.align === 'right' ? x - width : x;
  doc.text(text, x0, yBase);
  hairline(doc, x0, yBase + 0.7, x0 + width, accent, 0.15);
  const h = size * 0.3528 + 1.2;
  if (opts.url) linkUrl(doc, x0, yBase - size * 0.3528, width, h, opts.url);
  else linkLater(doc, x0, yBase - size * 0.3528, width, h, key, opts.pair || null);
  return width;
}

/**
 * Chapter heading: small line ("Kapitel n" / "Anhang X") above the
 * title (13 pt). Draws from the top edge `top`, returns the bottom edge.
 */
export function drawChapterHead(doc, top, { label = '', title }) {
  let y = top;
  if (label) y = v2Lines(doc, [sanitizePdfText(label)], B_ML, y, 8, 'normal', MUTED) + 0.6;
  y = v2Lines(doc, v2Wrap(doc, title, B_CW, 13, 'bold'), B_ML, y, 13, 'bold', INK, 6.2);
  logBox(doc, 'heading', B_ML, top, B_CW, y - top, { contain: false, level: 1 });
  return y;
}

/** Height of a chapter heading (for page flow). */
export function chapterHeadHeight(doc, { label = '', title }) {
  return (label ? 4.6 : 0) + v2Wrap(doc, title, B_CW, 13, 'bold').length * 6.2;
}

/** Section heading (10.5 pt) from the top edge; returns the bottom edge. */
export function drawSubHead(doc, top, title) {
  v2Lines(doc, [sanitizePdfText(title)], B_ML, top, 10.5, 'bold', INK, 5.2);
  logBox(doc, 'heading', B_ML, top, B_CW, 5.2, { contain: false, level: 2 });
  return top + 5.2;
}

/**
 * Paragraph across pages: never a single line at the end or start of a page
 * (at least two lines per part, as far as the paragraph allows).
 */
export function drawParagraph(
  doc,
  y,
  text,
  { size = 9, color = INK, weight = 'normal', width = B_CW, x = B_ML, after = 3 } = {},
) {
  const lines = v2Wrap(doc, text, width, size, weight);
  if (!lines.length) return y;
  const lh = v2Lead(size);
  let i = 0;
  while (i < lines.length) {
    const room = Math.floor((B_BOTTOM - y) / lh);
    const left = lines.length - i;
    if (room < 2 || (room < left && room < 3)) {
      y = newPage(doc);
      continue;
    }
    const take = left <= room ? left : Math.max(2, Math.min(room, left - 2));
    v2Lines(doc, lines.slice(i, i + take), x, y, size, weight, color);
    logBox(doc, 'text', x, y, width, take * lh, { contain: false });
    y += take * lh;
    i += take;
    if (i < lines.length) y = newPage(doc);
  }
  return y + after;
}

/** Notice box (warning tone, symbol, title, text) from the top edge; returns the bottom edge. */
export function drawNoticeBox(doc, top, { title, text }) {
  const lines = v2Wrap(doc, text, B_CW - 16, 9);
  const h = 4 + 4.5 + 1 + lines.length * 4.5 + 3.5;
  doc.setFillColor(...TAG_STYLES.warn.fill);
  doc.roundedRect(B_ML, top, B_CW, h, 0.6, 0.6, 'F');
  logBox(doc, 'fill', B_ML, top, B_CW, h);
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.4);
  doc.roundedRect(B_ML, top, B_CW, h, 0.6, 0.6, 'S');
  doc.setFillColor(180, 83, 9);
  doc.circle(B_ML + 6, top + 6.2, 2.6, 'F');
  setFont(doc, 'bold', 8, [255, 255, 255]);
  doc.text('!', B_ML + 6, top + 7.3, { align: 'center' });
  v2Lines(doc, [sanitizePdfText(title)], B_ML + 12, top + 4, 9, 'bold', TAG_STYLES.warn.text);
  v2Lines(doc, lines, B_ML + 12, top + 4 + 4.5 + 1, 9, 'normal', INK);
  return top + h;
}

/** Baseline of table line `line` in an autotable cell. */
export function v2CellBase(doc, data, line, size = 8) {
  const fs = size / (72 / 25.4);
  return data.cell.y + data.cell.padding('top') + fs * 0.85 + line * fs * doc.getLineHeightFactor();
}

/**
 * Table in house style (header 8 pt bold grey with a dark rule, rows with a
 * hairline, cell padding 1.6 mm). `autoTable` comes from loadJsPdf().
 */
export function drawV2Table(
  doc,
  autoTable,
  y,
  {
    head,
    body,
    widths,
    align = [],
    rowPad = 1.3,
    parse,
    onCell,
    fontSize = 8,
    headRepeat = true,
    rowRule,
  },
) {
  const columnStyles = {};
  widths.forEach((w, i) => {
    columnStyles[i] = { cellWidth: w, halign: align[i] || 'left' };
  });
  autoTable(doc, {
    startY: y,
    head: head ? [head.map((h) => sanitizePdfText(h))] : undefined,
    body,
    theme: 'plain',
    margin: { left: B_ML, right: PAGE.width - B_XR, top: B_TOP, bottom: PAGE.height - B_BOTTOM },
    tableWidth: B_CW,
    showHead: headRepeat ? 'everyPage' : 'firstPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize,
      textColor: INK,
      cellPadding: { top: rowPad, bottom: rowPad, left: 1.6, right: 1.6 },
      valign: 'top',
      overflow: 'linebreak',
      lineWidth: 0,
    },
    headStyles: { fontStyle: 'bold', textColor: MUTED, fontSize: 8 },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'head') data.cell.styles.halign = align[data.column.index] || 'left';
      if (parse) parse(data);
    },
    didDrawCell: (data) => {
      const c = data.cell;
      logBox(doc, 'cell', c.x, c.y, c.width, c.height);
      if (data.section === 'head' || !rowRule || rowRule(data)) {
        hairline(
          doc,
          c.x,
          c.y + c.height,
          c.x + c.width,
          data.section === 'head' ? INK : HAIR,
          data.section === 'head' ? 0.3 : 0.2,
        );
      }
      if (onCell) onCell(data);
    },
  });
  return doc.lastAutoTable.finalY;
}

// ── Cover page with side column and labelled blocks ─────────────────────────

/** Does the value fit unbroken (7.5 pt) into the side column? */
export function fitsCoverMargin(doc, value) {
  setFont(doc, 'normal', 7.5);
  return (
    doc.getTextWidth(sanitizePdfText(String(value || ''))) <= V2_GEOMETRY.coverMarginWidth * 0.98
  );
}

/** Status tags in the content column: wrapping, never beyond the column. */
export function layoutCoverTags(doc, chips, config) {
  const { coverX, coverWidth } = V2_GEOMETRY;
  const placed = [];
  let row = -1;
  let x0 = coverWidth;
  chips.forEach((chip) => {
    const label = sanitizePdfText(chip.label);
    const width = Math.min(v2TagWidth(doc, label), coverWidth);
    if (row < 0 || x0 + width > coverWidth) {
      row += 1;
      x0 = 0;
    }
    placed.push({
      label: chip.label,
      weight: chip.style || tagStyle(chip.kind, config),
      x: coverX + x0,
      width,
      row,
    });
    x0 += width + 2.5;
  });
  return { placed, rows: row + 1 };
}

/** Block "Status": tags. */
export function coverTagsBlock(doc, label, chips, config) {
  const layout = layoutCoverTags(doc, chips, config);
  return {
    label,
    h: Math.max(4.6, layout.rows * 6.4 - 1.8),
    draw: (y) =>
      layout.placed.forEach((tag) =>
        drawTag(doc, tag.x, y + tag.row * 6.4, tag.label, tag.weight, V2_GEOMETRY.coverWidth),
      ),
  };
}

/**
 * Block with running text (10.5 pt), e.g. the overall statement. A single `text` has at most maxLines
 * lines, visibly shortened; the full text is in the report (summary or result). Several versions of the
 * text, the fullest first, are never cut off: drawCoverFrame() takes the first one that fits on the
 * page, the fullest only with at most maxLines lines.
 */
export function coverTextBlock(doc, label, text, { size = 10.5, maxLines = 7 } = {}) {
  const { coverWidth } = V2_GEOMETRY;
  const wrap = (version) => v2Wrap(doc, version, coverWidth, size);
  if (!Array.isArray(text))
    return textBlock(doc, label, v2Clamp(doc, wrap(text), maxLines, coverWidth, size), size);
  const versions = text.map(wrap);
  return {
    label,
    versions: versions
      .filter((lines, i) => i > 0 || lines.length <= maxLines)
      .map((lines) => textBlock(doc, label, lines, size)),
  };
}

function textBlock(doc, label, lines, size) {
  const { coverX, coverWidth } = V2_GEOMETRY;
  const lh = v2Lead(size) + (size >= 10.5 ? 0.1 : 0);
  return {
    label,
    h: lines.length * lh,
    draw: (y) => {
      v2Lines(doc, lines, coverX, y - 0.4, size, 'normal', INK, lh);
      logBox(doc, 'text', coverX, y, coverWidth, lines.length * lh, { contain: false });
    },
  };
}

/** Key figures of the cover page: column widths and wrapped lines. */
export function coverKpiLayout(doc, kpis) {
  const { coverWidth } = V2_GEOMETRY;
  const n = Math.max(1, kpis.length);
  const kw =
    n === 4 ? [26, 26, 30, coverWidth - 82 - 12] : Array(n).fill((coverWidth - 4 * (n - 1)) / n);
  const kl = kpis.map((k, i) => ({
    ...k,
    ll: v2Wrap(doc, k.label, kw[i], 8, 'bold'),
    ql: v2Wrap(doc, k.qual || '', kw[i], 8).filter((line) => line.trim()),
  }));
  const kh = 8.6 + Math.max(...kl.map((k) => (k.ll.length + k.ql.length) * 4));
  return { kw, kl, kh };
}

/** Block "Key figures": value 20 pt, label bold, explanation grey. */
export function coverKpiBlock(doc, label, kpis, { arrow } = {}) {
  const { coverX } = V2_GEOMETRY;
  const { kw, kl, kh } = coverKpiLayout(doc, kpis);
  return {
    label,
    h: kh,
    draw: (y) => {
      let x = coverX;
      kl.forEach((k, i) => {
        if (k.value && typeof k.value === 'object' && arrow) {
          setFont(doc, 'bold', 20, INK);
          doc.text(k.value.from, x, y + 6.2);
          const w1 = doc.getTextWidth(k.value.from);
          arrow(doc, x + w1 + 1.4, y + 3.9, 5, MUTED);
          setFont(doc, 'bold', 20, INK);
          doc.text(k.value.to, x + w1 + 7.8, y + 6.2);
        } else {
          const value = sanitizePdfText(String(k.value ?? ''));
          const color = k.hot ? TAG_STYLES.bad.text : INK;
          setFont(doc, 'bold', 20, color);
          if (doc.getTextWidth(value) > kw[i] * 0.98) {
            setFont(doc, 'bold', 10.5, color);
            doc.text(v2FitLine(doc, value, kw[i]), x, y + 6.2);
          } else doc.text(value, x, y + 6.2);
        }
        const yy = v2Lines(doc, k.ll, x, y + 8.6, 8, 'bold', INK);
        v2Lines(doc, k.ql, x, yy, 8, 'normal', MUTED);
        logBox(doc, 'kpi', x, y - 1.8, kw[i], kh + 1.8);
        x += kw[i] + 4;
      });
    },
  };
}

/** Block with label/value rows (e.g. "Document"); empty values are omitted. */
export function coverRowsBlock(doc, label, rows) {
  const { coverX, coverWidth } = V2_GEOMETRY;
  const shown = rows
    .filter(([, value]) => String(value || '').trim() && !['-', '–'].includes(String(value).trim()))
    .map(([key, value]) => [v2Wrap(doc, key, 42, 8), v2Wrap(doc, value, coverWidth - 44, 8)]);
  const h = shown.reduce((acc, [kl, vl]) => acc + Math.max(vl.length, kl.length) * 4 + 2.4, 0);
  return {
    label,
    h,
    draw: (y) => {
      let yy = y - 1.2;
      shown.forEach(([kl, vl], i) => {
        const rh = Math.max(vl.length, kl.length) * 4 + 2.4;
        v2Lines(doc, kl, coverX, yy + 1.2, 8, 'normal', MUTED);
        logBox(doc, 'cell', coverX, yy, 42, rh);
        v2Lines(doc, vl, coverX + 44, yy + 1.2, 8, 'normal', INK);
        logBox(doc, 'cell', coverX + 44, yy, coverWidth - 44, rh);
        yy += rh;
        if (i < shown.length - 1) hairline(doc, coverX, yy, B_XR);
      });
    },
  };
}

/**
 * Cover page: header row, side column (report type, identifiers, version,
 * date), title 20 pt, system name 13 pt, sub line, labelled blocks below.
 * Blocks marked `optional` are dropped when space runs out (lowest number
 * first). `marginItems`: [[label, value]], empty values are omitted.
 */
export function drawCoverFrame(
  doc,
  config,
  logoImage,
  { docType, marginItems = [], title, name = '', sub = [], blocks = [] },
) {
  const { coverTop: top, coverMarginWidth: MW, coverX: CXc, coverWidth: CWc } = V2_GEOMETRY;
  drawBrandRow(doc, config, logoImage, '');
  let my = v2Lines(doc, v2Wrap(doc, docType, MW, 8, 'bold'), B_ML, top, 8, 'bold', INK) + 3;
  marginItems
    .filter(([, value]) => String(value || '').trim())
    .forEach(([label, value]) => {
      const y0 = my;
      my = v2Lines(doc, [sanitizePdfText(label)], B_ML, my, 8, 'normal', MUTED);
      const fitted = [
        [8, 'bold'],
        [8, 'normal'],
        [7.5, 'normal'],
      ].find(([size, weight]) => {
        setFont(doc, weight, size);
        return doc.getTextWidth(sanitizePdfText(String(value))) <= MW * 0.98;
      }) || [8, 'bold'];
      my = v2Lines(
        doc,
        v2WrapHyphen(doc, value, MW, fitted[0], fitted[1]),
        B_ML,
        my,
        fitted[0],
        fitted[1],
        INK,
      );
      logBox(doc, 'margin', B_ML, y0, MW, my - y0);
      my += 2.8;
    });
  let ty = v2Lines(doc, v2Wrap(doc, title, CWc, 20, 'bold'), CXc, top - 2.2, 20, 'bold', INK, 8.2);
  ty += 1.5;
  // Overlong names: at most three lines, visibly shortened; the full
  // name is in the system description.
  if (name)
    ty = v2Lines(
      doc,
      v2Clamp(doc, v2Wrap(doc, name, CWc, 13), 3, CWc, 13),
      CXc,
      ty,
      13,
      'normal',
      INK,
      6.2,
    );
  const subParts = sub
    .map((value) => String(value || '').trim())
    .filter((value) => value && value !== '-' && value !== '–');
  if (subParts.length)
    ty = v2Lines(
      doc,
      v2Clamp(doc, v2Wrap(doc, subParts.join(', '), CWc, 8), 3, CWc, 8),
      CXc,
      ty + 1.2,
      8,
      'normal',
      MUTED,
    );
  logBox(doc, 'text', CXc, top - 2.2, CWc, ty - top + 2.2, { contain: false });
  const startY = Math.max(my, ty) + 9;
  const labelHeight = (block) => v2Wrap(doc, block.label, MW, 8, 'bold').length * 4;
  const sum = (list) => list.reduce((acc, block) => acc + Math.max(block.h, labelHeight(block)), 0);
  const fits = (list) => startY + sum(list) + 4.5 * (list.length - 1) <= B_BOTTOM - 2;
  // Without enough room the optional blocks give way, the least important first.
  const lists = [blocks.filter(Boolean)];
  for (const block of [...lists[0]].filter((b) => b.optional).sort((a, b) => a.optional - b.optional))
    lists.push(lists.at(-1).filter((other) => other !== block));
  const versions = lists[0].find((block) => block.versions)?.versions || [null];
  const place = (list, version) => list.map((block) => (block.versions ? version : block));
  // The last version of a text only where no other one fits.
  const layouts = [
    ...lists.flatMap((list) => versions.slice(0, -1).map((version) => place(list, version))),
    ...lists.map((list) => place(list, versions.at(-1))),
  ];
  const use = layouts.find(fits) || layouts.at(-1);
  const gap = Math.max(
    4.5,
    Math.min(10, (B_BOTTOM - 2 - startY - sum(use)) / Math.max(1, use.length - 1)),
  );
  let y = startY;
  use.forEach((block) => {
    const labelLines = v2Wrap(doc, block.label, MW, 8, 'bold');
    v2Lines(doc, labelLines, B_ML, y, 8, 'bold', MUTED);
    logBox(doc, 'margin', B_ML, y, MW, labelLines.length * 4);
    block.draw(y);
    y = Math.max(y + labelLines.length * 4, y + block.h) + gap;
  });
  return {
    dropped: lists[0].map(({ label }) => label).filter((label) => !use.some((b) => b.label === label)),
  };
}

// ── Table of contents ───────────────────────────────────────────────────────

/**
 * Rows of the table of contents from the top edge. `entries`: {key, level,
 * num, label, appendix, page, y}. Returns the bottom edge. Every row is a
 * link to the exact height of the heading.
 */
export function drawTocRows(doc, top, entries, { appendicesLabel = '', link } = {}) {
  let y = top;
  let sawAppendix = false;
  entries.forEach((entry) => {
    const first = (entry.level || 1) === 1;
    if (entry.appendix && first && !sawAppendix && appendicesLabel) {
      sawAppendix = true;
      y += 3;
      y = v2Lines(doc, [sanitizePdfText(appendicesLabel)], B_ML, y, 8, 'normal', MUTED) + 0.5;
    } else if (first) y += entry.appendix ? 0.6 : 2.6;
    const size = first ? 9 : 8;
    const lh = first ? 6.2 : 5;
    const textX = first ? B_ML + 9 : B_ML + 15;
    const pageText = Number.isFinite(entry.page) ? String(entry.page) : '';
    const pageW = 10;
    const maxW = B_XR - textX - pageW - 6;
    setFont(doc, first ? 'bold' : 'normal', size, INK);
    const label = v2FitLine(doc, entry.label, maxW);
    const base = y + lh * 0.7;
    if (entry.num && first) {
      setFont(doc, 'bold', size, MUTED);
      doc.text(String(entry.num), B_ML, base);
    }
    setFont(doc, first ? 'bold' : 'normal', size, INK);
    doc.text(label, textX, base);
    const tw = doc.getTextWidth(label);
    if (pageText) doc.text(pageText, B_XR, base, { align: 'right' });
    logBox(doc, 'toctitle', textX, y, maxW, lh);
    logBox(doc, 'tocpage', B_XR - pageW, y, pageW, lh);
    doc.setDrawColor(...FAINT);
    doc.setLineWidth(0.25);
    if (typeof doc.setLineDashPattern === 'function') doc.setLineDashPattern([0.25, 1.3], 0);
    if (textX + tw + 2 < B_XR - pageW - 1) doc.line(textX + tw + 2, base, B_XR - pageW - 1, base);
    if (typeof doc.setLineDashPattern === 'function') doc.setLineDashPattern([], 0);
    if (typeof link === 'function') link(entry, { x: B_ML, y, w: B_CW, h: lh });
    y += lh;
  });
  return y;
}

// ── Closing annexes: document information, legal notice, approval ──────────

const V2L = (key, locale, ...args) => {
  const params = {};
  args.forEach((value, idx) => {
    params[idx] = String(value);
  });
  return sanitizePdfText(tFor3(`pdf.v3.${key}`, locale, params));
};

/**
 * Document information and integrity (after the chapter heading):
 * introduction, label/value table (empty values are omitted), integrity
 * section. `rows`: [[label, value]]. Returns the bottom edge.
 */
export function drawDocInfoBody(
  doc,
  autoTable,
  y,
  { locale, rows, emptyValue = '', extra = null },
) {
  y = drawParagraph(doc, y, V2L('docInfoIntro', locale), { size: 8, color: MUTED, after: 3 });
  const shown = rows
    .map(([label, value, extra]) => [
      sanitizePdfText(label),
      sanitizePdfText(String(value ?? '')),
      extra ? sanitizePdfText(String(extra)) : '',
    ])
    .filter(
      ([, value]) =>
        value.trim() && value.trim() !== '-' && value.trim() !== '–' && value.trim() !== emptyValue,
    );
  // Block table (same building block in all three reports)
  void autoTable;
  y = drawKvTable(doc, y, shown, {
    labelW: 48,
    head: [V2L('colItem', locale), V2L('colValue', locale)],
  });
  y += 7;
  // Report-specific additions (e.g. legal sources) before the integrity section
  if (typeof extra === 'function') y = extra(doc, y) + 5;
  if (y + 5.2 + 2 + 10 > B_BOTTOM) y = newPage(doc);
  y = drawSubHead(doc, y, V2L('integrityTitle', locale)) + 2.2;
  return drawParagraph(doc, y, V2L('integrityBody', locale), { after: 0 });
}

/**
 * Document information as an annex for EU AI Act and GDPR: same heading,
 * table and integrity section as in the analysis report.
 */
export function drawDocInfoAppendix(
  doc,
  config,
  autoTable,
  { toc, letter, locale, rows, emptyValue = '', extra = null },
) {
  const label = V2L('appendixLabel', locale, letter);
  const top = newPage(doc);
  const y = drawSectionTitle(doc, config, letter, V2L('secDocInfo', locale), top + 4, {
    toc,
    label,
    appendix: true,
    key: 'app-docinfo',
  });
  return drawDocInfoBody(doc, autoTable, y - 6.4 + 5, { locale, rows, emptyValue, extra });
}

/** Legal notice (after the heading): sections never without text. */
export function drawLegalBody(doc, y) {
  const keyText = (key) => {
    const translated = tPdf(key);
    return sanitizePdfText(translated && translated !== key ? translated : '');
  };
  [1, 2, 3, 4, 5]
    .map((n) => ({
      title: keyText(`pdf.shared.legalSection${n}Title`),
      // The fifth section is the license of the catalogue texts; an own catalogue has none.
      text: keyText(n === 5 ? catalogLicenseTextKey() : `pdf.shared.legalSection${n}Text`),
    }))
    .filter((section) => section.text)
    .forEach((section) => {
      // A heading never stands alone: short sections stay together in full,
      // long ones with at least three lines.
      const lines = v2Wrap(doc, section.text, B_CW, 8).length;
      const minAfter = (lines <= 6 ? lines : 3) * 4 + 1;
      if (section.title) {
        if (y + 5.2 + 2 + minAfter > B_BOTTOM) y = newPage(doc);
        y = drawSubHead(doc, y, section.title) + 2.2;
      }
      y = drawParagraph(doc, y, section.text, { size: 8, color: MUTED, after: 3 });
    });
  const closing = keyText('pdf.shared.legalClosing');
  if (closing)
    y = drawParagraph(doc, y, closing, { size: 8, color: MUTED, weight: 'italic', after: 0 });
  return y;
}

/** Field names of the approval (identical in all reports). */
export const APPROVAL_FIELDS = Object.freeze({
  statement: 'freigabe.stellungnahme',
  decision: 'freigabe.entscheidung',
  conditions: 'freigabe.auflagen',
  roles: Object.freeze(['ersteller', 'fachpruefung', 'freigabe']),
  decisionValues: Object.freeze(['akzeptiert', 'auflagen', 'nicht_akzeptiert']),
});

/**
 * Approval and statement (after the chapter heading): note on the integrity
 * proof, statement, decision (three options), conditions and deadline,
 * approval note per role. Drawn lines and boxes carry the page when printed;
 * fillable fields lie on top (forms.js). The signature stays a drawn line.
 * `variant`: 'residual' (analysis), 'aiact' (EU AI Act: classification and
 * obligation status) or 'result' (GDPR: result). Field names and values are
 * the same in all variants.
 */
export function drawApprovalBody(doc, y, { locale, variant = 'result' }) {
  const opts = variant === 'residual' ? 'decisionOptions' : 'decisionOptionsResult';
  const decisionTitle =
    variant === 'residual'
      ? 'decisionTitle'
      : variant === 'aiact'
        ? 'decisionTitleAiact'
        : 'decisionTitleResult';
  y =
    drawNoticeBox(doc, y, {
      title: V2L('approvalNoticeTitle', locale),
      text: V2L('approvalNotice', locale),
    }) + 7;
  // Statement
  if (y + 7.4 + 40 > B_BOTTOM) y = newPage(doc);
  y = drawSubHead(doc, y, V2L('statementTitle', locale)) + 2.2;
  y = v2Lines(doc, [V2L('statementHint', locale)], B_ML, y, 8, 'normal', MUTED) + 1.5;
  doc.setDrawColor(...FAINT);
  doc.setLineWidth(0.3);
  doc.roundedRect(B_ML, y, B_CW, 44, 0.6, 0.6, 'S');
  for (let ly = y + 8; ly < y + 42; ly += 7) hairline(doc, B_ML + 4, ly, B_XR - 4, HAIR, 0.2);
  addTextField(doc, {
    name: APPROVAL_FIELDS.statement,
    rect: [B_ML + 1, y + 1, B_CW - 2, 42],
    tooltip: V2L('approvalTuStatement', locale),
    multiline: true,
  });
  y += 52;
  // Decision
  if (y + 7.4 + 18 > B_BOTTOM) y = newPage(doc);
  y = drawSubHead(doc, y, V2L(decisionTitle, locale)) + 2.2;
  const labels = V2L(opts, locale).split('|');
  const ow = B_CW / labels.length;
  const tuDecision = V2L('approvalTuDecision', locale);
  const choice = [];
  labels.forEach((label, i) => {
    const ox = B_ML + i * ow;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.35);
    doc.rect(ox, y + 0.4, 4.2, 4.2, 'S');
    setFont(doc, 'normal', 9, INK);
    doc.text(v2FitLine(doc, label, ow - 9), ox + 6.5, y + 3.9);
    choice.push({
      value: APPROVAL_FIELDS.decisionValues[i],
      rect: [ox, y + 0.4, 4.2, 4.2],
      tooltip: `${tuDecision}: ${label}`,
    });
  });
  addChoiceGroup(doc, { name: APPROVAL_FIELDS.decision, tooltip: tuDecision, options: choice });
  y += 9;
  setFont(doc, 'normal', 8, MUTED);
  const condLabel = V2L('conditionsLabel', locale);
  doc.text(condLabel, B_ML, y + 2.96);
  const condX = B_ML + Math.max(36, doc.getTextWidth(condLabel) + 4);
  hairline(doc, condX, y + 5.6, B_XR, FAINT, 0.3);
  addTextField(doc, {
    name: APPROVAL_FIELDS.conditions,
    rect: [condX, y - 0.4, B_XR - condX, 5.6],
    tooltip: V2L('approvalTuConditions', locale),
  });
  y += 13;
  // Approval note
  if (y + 7.4 + 34 > B_BOTTOM) y = newPage(doc);
  y = drawSubHead(doc, y, V2L('signTitle', locale)) + 2.2;
  const widths = [36, 52, 28, 58];
  const signCols = V2L('signCols', locale).split('|');
  let x = B_ML;
  setFont(doc, 'bold', 8, MUTED);
  signCols.forEach((label, i) => {
    doc.text(label, x + 1.6, y + 4);
    x += widths[i];
  });
  y += 6;
  hairline(doc, B_ML, y, B_XR, INK, 0.3);
  V2L('signRoles', locale)
    .split('|')
    .forEach((role, ri) => {
      const key = APPROVAL_FIELDS.roles[ri];
      setFont(doc, 'bold', 9, INK);
      doc.text(v2FitLine(doc, role, widths[0] - 3), B_ML + 1.6, y + 14.4);
      let cx = B_ML + widths[0];
      hairline(doc, cx + 1.6, y + 15.6, cx + widths[1] - 4, FAINT, 0.3);
      if (key) {
        addTextField(doc, {
          name: `freigabe.${key}.name`,
          rect: [cx + 1.6, y + 9.4, widths[1] - 5.6, 6],
          tooltip: V2L('approvalTuName', locale, role),
        });
      }
      cx += widths[1];
      hairline(doc, cx + 1.6, y + 15.6, cx + widths[2] - 4, FAINT, 0.3);
      setFont(doc, 'normal', 7.5, MUTED);
      doc.text(V2L('datePlaceholder', locale), cx + 1.6, y + 18.6);
      if (key) {
        addTextField(doc, {
          name: `freigabe.${key}.datum`,
          rect: [cx + 1.6, y + 9.4, widths[2] - 5.6, 6],
          tooltip: V2L('approvalTuDate', locale, role),
          maxLength: 10,
        });
      }
      cx += widths[2];
      hairline(doc, cx + 1.6, y + 15.6, cx + widths[3] - 2, FAINT, 0.3);
      y += 20;
      hairline(doc, B_ML, y, B_XR, HAIR, 0.2);
    });
  return y;
}

// ============================================================================
// REPORT FRAME AND BLOCK TABLE (one implementation)
// ============================================================================
//
// Navigation (chapter and section headings with anchors, contents with reading
// guide, outline), bullet lists, decision list, link rows and the table set with
// controlled page breaks. `nav` is an object with `heads` (list) and `chapter`
// (key of the current chapter); the analysis report passes its runtime context
// through, EU AI Act and GDPR create it with createReportNav().

/** Navigation context of a report. */
export function createReportNav() {
  return { heads: [], chapter: null };
}

/** Arrow to the right (reading guide, references). */
export function arrowRight(doc, x, y, len, color) {
  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  doc.setLineWidth(0.35);
  doc.line(x, y, x + len - 1.4, y);
  doc.triangle(x + len - 1.6, y - 0.9, x + len, y, x + len - 1.6, y + 0.9, 'F');
}

// Space a line may end with: day and month of a date stay together ("27. Dezember 2026"). One space at a
// time, so that a long run of them is read in linear time; the empty words in between are left out.
const LINE_SPACE = /(?<!\b\d{1,2}\.?) | (?!\p{Lu}\p{Ll}+ \d{4}\b)/u;
const lineWords = (paragraph) => paragraph.split(LINE_SPACE).filter(Boolean);

/**
 * Wrapping with break points after hyphen and slash; overlong words
 * (identifiers, addresses) are broken hard. Line breaks in the text are kept.
 * For table cells.
 */
export function v2WrapBreak(doc, text, width, size, weight = 'normal', { mark = '-' } = {}) {
  setFont(doc, weight, size);
  const lim = width * 0.97;
  const out = [];
  sanitizePdfText(String(text ?? ''))
    .split(/\n/)
    .forEach((para) => {
      const p = para.trim();
      if (!p) return;
      let cur = '';
      lineWords(p).forEach((word, wi) => {
        word.split(/(?<=[-/\ufdd8])(?=.)/).forEach((part, pi) => {
          const glue = pi === 0 && wi > 0 && cur ? ' ' : '';
          if (doc.getTextWidth(cur + glue + part) <= lim) {
            cur += glue + part;
            return;
          }
          if (cur) out.push(cur);
          cur = '';
          let rest = part;
          while (doc.getTextWidth(rest) > lim && rest.length > 1) {
            let n = rest.length;
            while (n > 1 && doc.getTextWidth(`${rest.slice(0, n)}${mark}`) > lim) n -= 1;
            if (rest.length - n < 4 && n > 5) n = rest.length - 4;
            out.push(`${rest.slice(0, n)}${mark}`);
            rest = rest.slice(n);
          }
          cur = rest;
        });
      });
      if (cur) out.push(cur);
    });
  return out;
}

/**
 * Chapter start: new page. If the previous chapter ended in the upper third of
 * the page (or in flow mode), the chapter starts below it.
 */
export function chapterTop(doc, y, { first = false, flow = false } = {}) {
  const early = !first && y > B_TOP + 1 && y < B_TOP + 0.33 * (B_BOTTOM - B_TOP);
  if ((flow || early) && y > B_TOP + 1) {
    const next = y + 8;
    return next + 40 > B_BOTTOM ? newPage(doc) : next;
  }
  return newPage(doc);
}

/**
 * Chapter heading with navigation: anchor, head for contents, outline and
 * running header. Returns the height below the heading.
 */
export function navChapterHead(
  doc,
  nav,
  y,
  { key, number = '', label = '', title, appendix = false, minAfter = 30 },
) {
  const height = chapterHeadHeight(doc, { label, title }) + 5;
  if (y + height + minAfter > B_BOTTOM) y = newPage(doc);
  setAnchor(doc, key, y);
  const top = y;
  y = drawChapterHead(doc, top, { label, title });
  const clean = sanitizePdfText(title);
  nav.heads.push({
    key,
    level: 1,
    number: appendix ? '' : number,
    label,
    title: clean,
    outline: appendix ? `${label} ${clean}` : number ? `${number} ${clean}` : clean,
    page: doc.getCurrentPageInfo().pageNumber,
    y: top,
    appendix,
  });
  nav.chapter = key;
  return y + 5;
}

/**
 * Section heading (10.5 pt) with navigation. Long titles wrap; `width` leaves
 * room on the right (e.g. for a tag). `toc: false` takes the section out of the
 * contents (the outline keeps it).
 */
export function navSubHead(
  doc,
  nav,
  y,
  title,
  { key = null, minAfter = 16, toc = true, width = B_CW } = {},
) {
  const lines = v2Wrap(doc, title, width, 10.5, 'bold');
  const h = Math.max(1, lines.length) * 5.2;
  if (y + h + 2 + minAfter > B_BOTTOM) y = newPage(doc);
  if (key) {
    setAnchor(doc, key, y);
    nav.heads.push({
      key,
      level: 2,
      title: sanitizePdfText(title),
      outline: sanitizePdfText(title),
      page: doc.getCurrentPageInfo().pageNumber,
      y,
      parent: nav.chapter,
      toc,
    });
  }
  if (lines.length <= 1) return drawSubHead(doc, y, title) + 2.2;
  v2Lines(doc, lines, B_ML, y, 10.5, 'bold', INK, 5.2);
  logBox(doc, 'heading', B_ML, y, width, h, { contain: false, level: 2 });
  return y + h + 2.2;
}

/** Intermediate line (9 pt bold, no navigation level). */
export function drawMinorHead(doc, y, title, minAfter = 12) {
  const lines = v2Wrap(doc, title, B_CW, 9, 'bold');
  if (y + lines.length * 4.5 + 1.6 + minAfter > B_BOTTOM) y = newPage(doc);
  v2Lines(doc, lines, B_ML, y, 9, 'bold', INK);
  logBox(doc, 'text', B_ML, y, B_CW, lines.length * 4.5, { contain: false });
  return y + lines.length * 4.5 + 1.6;
}

/** Bullet list with a drawn dot; entries break across pages. */
export function drawBullets(doc, y, items, { size = 9, color = INK, after = 2 } = {}) {
  const lh = v2Lead(size);
  items
    .filter((item) => String(item ?? '').trim())
    .forEach((item) => {
      const lines = v2Wrap(doc, item, B_CW - 6, size);
      if (y + Math.max(2, Math.min(lines.length, 3)) * lh > B_BOTTOM) y = newPage(doc);
      doc.setFillColor(...MUTED);
      doc.circle(B_ML + 1.6, y + lh * 0.5, 0.6, 'F');
      y = drawParagraph(doc, y, item, { size, color, width: B_CW - 6, x: B_ML + 5, after: 0.6 });
    });
  return y + after;
}

/**
 * Row with a lead-in and links ("Linked measures: M-1, M-2"); wraps
 * when the links do not fit on one line. Returns the bottom edge.
 */
export function drawLinkRun(doc, y, lead, refs, { accent = INK, size = 8 } = {}) {
  const lh = v2Lead(size);
  const leadText = sanitizePdfText(lead);
  if (y + lh > B_BOTTOM) y = newPage(doc);
  setFont(doc, 'normal', size, MUTED);
  const top = y;
  let base = y + lh * 0.74;
  doc.text(leadText, B_ML, base);
  let x = B_ML + doc.getTextWidth(`${leadText.trimEnd()} `);
  let right = x;
  refs.forEach((ref, i) => {
    setFont(doc, 'normal', size, accent);
    const w = doc.getTextWidth(sanitizePdfText(ref.text));
    const sep = i < refs.length - 1 ? ', ' : '';
    setFont(doc, 'normal', size, MUTED);
    const sw = sep ? doc.getTextWidth(sep) + 0.5 : 0;
    if (x + w + sw > B_XR && x > B_ML + 1) {
      logBox(doc, 'text', B_ML, y, right - B_ML, lh);
      y += lh;
      base += lh;
      x = B_ML + 4;
    }
    x += drawInlineLink(doc, ref.text, x, base, ref.key, { pair: ref.pair || null, accent, size });
    if (sep) {
      setFont(doc, 'normal', size, MUTED);
      doc.text(sep, x + 0.5, base);
      x += sw;
    }
    right = Math.max(right, x);
  });
  logBox(doc, 'text', B_ML, y, Math.max(right, x) - B_ML, lh);
  void top;
  return y + lh;
}

/**
 * Decision list: number, bold title, grey text and on the right a reference
 * with an arrow. `list`: [{ title, body, ref, refKey }].
 */
export function drawDecisionList(doc, y, list, { accent = INK, from = '' } = {}) {
  list.forEach((dec, i) => {
    const tl = v2Wrap(doc, dec.title, B_CW - 40, 9, 'bold');
    const bl = v2Wrap(doc, dec.body, B_CW - 34, 8);
    const hh = tl.length * 4.5 + bl.length * 4 + 1.2;
    if (y + hh > B_BOTTOM) y = newPage(doc);
    setFont(doc, 'bold', 9, MUTED);
    doc.text(String(i + 1), B_ML, y + 4.5 * 0.74);
    v2Lines(doc, tl, B_ML + 6, y, 9, 'bold', INK);
    v2Lines(doc, bl, B_ML + 6, y + tl.length * 4.5, 8, 'normal', MUTED);
    logBox(doc, 'text', B_ML, y, B_CW - 28, hh - 1.2);
    if (dec.ref && dec.refKey) {
      const rw = drawInlineLink(doc, dec.ref, B_XR, y + 4.5 * 0.74, dec.refKey, {
        align: 'right',
        accent,
        pair: { type: 'nav', a: from, b: dec.refKey },
      });
      arrowRight(doc, B_XR - rw - 4.8, y + 4.5 * 0.5, 3.2, accent);
    }
    y += hh + 1.6;
  });
  return y;
}

// ── Block table ──────────────────────────────────────────────────────────────

/** Geometry of the tables (same for autotable and the block table). */
export const TABLE_GEOMETRY = Object.freeze({
  padX: 1.6,
  padY: 1.3,
  headSize: 8,
  headRule: 0.3,
  rowRule: 0.2,
});

/**
 * Cell building block text. `link` = { key, pair } or `url`: text in the accent colour. With
 * `link.text` only this beginning of the text is the link ("#10" of "#10 Name").
 */
export function cellText(
  doc,
  text,
  width,
  {
    size = 8,
    weight = 'normal',
    color = INK,
    gap = 0,
    link = null,
    url = null,
    plainBreak = false,
  } = {},
) {
  // plainBreak: hard break without a hyphen (check values, identifiers)
  const lines = v2WrapBreak(doc, text, width - 2 * TABLE_GEOMETRY.padX, size, weight, {
    mark: plainBreak ? '' : '-',
  });
  return { kind: 'text', lines, size, weight, color, lh: v2Lead(size), gap, link, url };
}

/** Cell building block tag (style from TAG_STYLES). */
export function cellTag(label, style, gap = 0) {
  return { kind: 'tag', label: sanitizePdfText(label), style, gap };
}

/** Cell building block page reference ("S. 7") to a jump target, as a link. */
export function cellPage(key, { locale, pair = null, gap = 0 } = {}) {
  return { kind: 'page', key, pair, locale, gap, size: 8, lh: 4, lines: ['S. 00'] };
}

function blockUnits(blocks, pady) {
  const units = [];
  let y = pady;
  blocks.forEach((b, bi) => {
    y += b.gap || 0;
    if (b.kind === 'tag') {
      units.push({ b, bi, y0: y, y1: y + V2_GEOMETRY.tagHeight + 0.4 });
      y += V2_GEOMETRY.tagHeight + 0.4;
    } else {
      b.lines.forEach((line, li) => {
        units.push({ b, bi, li, line, y0: y, y1: y + b.lh });
        y += b.lh;
      });
    }
  });
  return { units, h: y + pady };
}

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Largest cut height <= limit at which no line is cut through and every
 * split text block keeps at least two lines per part (`strict`); without
 * `strict` only no line cut through.
 */
function findBlockCut(cells, limit, strict) {
  const cands = [...new Set(cells.flatMap((c) => c.units.map((u) => r2(u.y1))))]
    .filter((v) => v <= limit)
    .sort((a, b) => b - a);
  for (const H of cands) {
    let ok = true;
    let any = false;
    for (const c of cells) {
      if (c.units.some((u) => u.y0 < H - 0.001 && u.y1 > H + 0.001)) {
        ok = false;
        break;
      }
      if (strict) {
        const byBlock = new Map();
        c.units.forEach((u) => {
          if (u.b.kind !== 'text') return;
          const e = byBlock.get(u.bi) || { before: 0, after: 0 };
          if (u.y1 <= H + 0.001) e.before += 1;
          else e.after += 1;
          byBlock.set(u.bi, e);
        });
        for (const e of byBlock.values()) {
          if (e.before && e.after && (e.before < 2 || e.after < 2)) ok = false;
        }
      }
      if (c.units.some((u) => u.y1 <= H + 0.001)) any = true;
      if (!ok) break;
    }
    const rest = cells.some((c) => c.units.some((u) => u.y1 > H + 0.001));
    if (ok && any && rest) return H;
  }
  return null;
}

/**
 * Table of cell building blocks with controlled page breaks: a row is only
 * split between text lines, every split block keeps at least two lines per
 * page; on the following page the header and the first column (grey) are
 * repeated. Header 8 pt bold grey with a dark rule, rows with a hairline, cell
 * padding as in drawV2Table.
 * `cols`: [{ w, align }], `head`: [text] or null, `rows`: [{ cells:
 * [[building block]], anchor, noSplit, rowLink, sep }]. Returns the bottom edge.
 */
export function drawBlockTable(doc, y, { cols, head = null, rows, accent = INK }) {
  const { padX, padY, headSize, headRule, rowRule } = TABLE_GEOMETRY;
  const xs = [];
  let acc = B_ML;
  cols.forEach((col) => {
    xs.push(acc);
    acc += col.w;
  });
  const tableW = acc - B_ML;
  const headCells = head
    ? head.map((label, i) => v2WrapBreak(doc, label, cols[i].w - 2 * padX, headSize, 'bold'))
    : null;
  const headH = head ? Math.max(...headCells.map((l) => Math.max(1, l.length))) * 4 + 2 * padY : 0;
  const drawHead = (top) => {
    if (!head) return top;
    headCells.forEach((lines, i) => {
      const right = cols[i].align === 'right';
      const x = right ? xs[i] + cols[i].w - padX : xs[i] + padX;
      setFont(doc, 'bold', headSize, MUTED);
      lines.forEach((line, li) =>
        doc.text(line, x, top + padY + 4 * 0.74 + li * 4, right ? { align: 'right' } : undefined),
      );
      logBox(doc, 'cell', xs[i], top, cols[i].w, headH);
    });
    hairline(doc, B_ML, top + headH, B_ML + tableW, INK, headRule);
    return top + headH;
  };
  // `row.span = k`: cell k spans all following columns
  const layoutOf = (row) => {
    if (!row.span) return { rx: xs, rc: cols };
    const k = row.span;
    return {
      rx: xs.slice(0, k + 1),
      rc: [...cols.slice(0, k), { w: cols.slice(k).reduce((a, c) => a + c.w, 0) }],
    };
  };
  const drawPart = (row, parts, h, isCont, top) => {
    const { rx, rc } = layoutOf(row);
    parts.forEach((units, ci) => {
      const col = rc[ci];
      const cx = rx[ci];
      const right = col.align === 'right';
      logBox(doc, 'cell', cx, top, col.w, h);
      units.forEach((u) => {
        const b = u.b;
        if (b.kind === 'tag') {
          const tw = Math.min(v2TagWidth(doc, b.label), col.w - 2 * padX);
          const tx = right ? cx + col.w - padX - tw : cx + padX - 0.3;
          drawTag(doc, tx, top + u.y0, b.label, b.style, col.w - 2 * padX);
          return;
        }
        const x = right ? cx + col.w - padX : cx + padX;
        const base = top + u.y0 + b.lh * 0.74;
        if (b.kind === 'page') {
          const pair = b.pair;
          const key = b.key;
          const locale = b.locale;
          drawLater(doc, key, (page) => {
            setFont(doc, 'normal', b.size, accent);
            const text = sanitizePdfText(tFor3('pdf.v3.pageShort', locale, { 0: page }));
            const w = doc.getTextWidth(text);
            const lx = right ? x - w : x;
            doc.text(text, lx, base);
            hairline(doc, lx, base + 0.7, lx + w, accent, 0.15);
          });
          linkLater(doc, cx, top, col.w, h, key, pair);
          return;
        }
        const lh = b.size * 0.3528 + 1.2;
        const lead = b.link?.text;
        if (lead && u.li === 0 && !isCont && u.line.startsWith(lead)) {
          const w = drawInlineLink(doc, lead, x, base, b.link.key, {
            size: b.size,
            accent,
            pair: b.link.pair,
          });
          const rest = u.line.slice(lead.length).trimStart();
          setFont(doc, b.weight, b.size, b.color);
          if (rest) doc.text(rest, x + w + doc.getTextWidth(' '), base);
          return;
        }
        const linked = (b.link && !lead) || b.url;
        const color = isCont && ci === 0 ? MUTED : linked ? accent : b.color;
        setFont(doc, b.weight, b.size, color);
        doc.text(u.line, x, base, right ? { align: 'right' } : undefined);
        if (linked) {
          const w = doc.getTextWidth(u.line);
          const lx = right ? x - w : x;
          hairline(doc, lx, base + 0.7, lx + w, accent, 0.15);
          if (b.url) linkUrl(doc, lx, base - b.size * 0.3528, w, lh, b.url);
          else linkLater(doc, lx, base - b.size * 0.3528, w, lh, b.link.key, b.link.pair || null);
        }
      });
    });
    if (row.anchor && !isCont) setAnchor(doc, row.anchor, top);
    if (row.rowLink && !isCont)
      linkLater(doc, B_ML, top, tableW, h, row.rowLink.key, row.rowLink.pair || null);
    if (row.sep !== 'none') hairline(doc, B_ML, top + h, B_ML + tableW, HAIR, rowRule);
    return top + h;
  };
  if (head) {
    const first = rows[0] ? Math.max(...rows[0].cells.map((c) => blockUnits(c, padY).h)) : 0;
    if (y + headH + Math.min(first, 22) > B_BOTTOM) y = newPage(doc);
    y = drawHead(y);
  }
  rows.forEach((row) => {
    let cells = row.cells.map((c) => blockUnits(c || [], padY));
    let isCont = false;
    for (let guard = 0; guard < 60; guard += 1) {
      const h = Math.max(2 * padY, ...cells.map((c) => c.h));
      const avail = B_BOTTOM - y;
      if (h <= avail) {
        y = drawPart(
          row,
          cells.map((c) => c.units),
          h,
          isCont,
          y,
        );
        break;
      }
      const atTop = y <= B_TOP + headH + 1.5;
      const fullPage = B_BOTTOM - B_TOP - headH - 1;
      let cut = null;
      if (!row.noSplit && (h > fullPage || avail >= 28)) {
        cut = findBlockCut(cells, avail - padY, true);
        if (cut === null && atTop) cut = findBlockCut(cells, avail - padY, false);
      }
      if (cut === null) {
        if (atTop) {
          // Not splittable and already at the top of the page: draw as is.
          y = drawPart(
            row,
            cells.map((c) => c.units),
            h,
            isCont,
            y,
          );
          break;
        }
        y = drawHead(newPage(doc));
        continue;
      }
      const part1 = cells.map((c) => c.units.filter((u) => u.y1 <= cut + 0.001));
      drawPart(row, part1, cut + padY, isCont, y);
      cells = cells.map((c, ci) => {
        const restUnits = c.units.filter((u) => u.y1 > cut + 0.001);
        const src =
          restUnits.length || ci !== 0
            ? restUnits
            : c.units
                .filter((u) => u.b.kind === 'text')
                .slice(0, 1)
                .map((u) => ({ ...u, y0: u.y0 + cut, y1: u.y1 + cut }));
        if (!src.length) return { units: [], h: 2 * padY };
        const shift = src[0].y0 - padY;
        const moved = src.map((u) => ({ ...u, y0: u.y0 - shift, y1: u.y1 - shift }));
        return { units: moved, h: moved[moved.length - 1].y1 + padY };
      });
      isCont = true;
      y = drawHead(newPage(doc));
    }
  });
  return y;
}

/**
 * Label/value table of building blocks (system description, legal status,
 * document information): label grey, value in full, optionally a small extra
 * line (full check value). `rows`: [[label, value, extra]].
 */
export function drawKvTable(doc, y, rows, { labelW = 46, head = null } = {}) {
  const valueW = B_CW - labelW;
  return drawBlockTable(doc, y, {
    cols: [{ w: labelW }, { w: valueW }],
    head,
    rows: rows.map(([label, value, extra]) => ({
      cells: [
        [cellText(doc, label, labelW, { color: MUTED })],
        [
          cellText(doc, value, valueW),
          ...(extra ? [cellText(doc, extra, valueW, { size: 7.5, color: MUTED, gap: 0.4 })] : []),
        ],
      ],
    })),
  });
}

/**
 * Body of a chapter from export/report-chapters.js (after its heading): sentences, label/value rows and
 * tables with their titles as sections. `linkOf(text)`: { text, key } for a cell that begins with the
 * identifier of an entry the report shows elsewhere, otherwise null. Returns the bottom edge.
 */
export function drawChapterBody(doc, nav, y, chapter, { accent = INK, linkOf = null } = {}) {
  if (chapter.lead.length) y = drawParagraph(doc, y, chapter.lead.join(' '), { after: 3.5 });
  if (chapter.facts.length)
    y =
      drawKvTable(
        doc,
        y,
        chapter.facts.map(({ label, value }) => [label, value]),
      ) + 6;
  chapter.tables.forEach((table) => {
    if (table.title)
      y = navSubHead(doc, nav, y, table.title, { key: `${nav.chapter}-${table.id}`, minAfter: 24 });
    const cols = table.columns.map((column) => ({ w: (B_CW * column.width) / 100 }));
    y =
      drawBlockTable(doc, y, {
        accent,
        cols,
        head: table.columns.map((column) => column.label),
        rows: table.rows.map((cells) => ({
          cells: cells.map((text, i) => {
            const to = linkOf?.(text);
            const link = to && { ...to, pair: { type: 'nav', a: nav.chapter, b: to.key } };
            return [cellText(doc, text, cols[i].w, { link })];
          }),
        })),
      }) + 6;
  });
  return y;
}

// ── Cover page: linked list ──────────────────────────────────────────────────

/**
 * Cover block with linked entries (obligation groups, triggering criteria):
 * title (at most `maxLines` lines), tag, page number.
 * `rows`: [{ title, key, tag: { label, style } | null }].
 */
export function coverLinkListBlock(
  doc,
  label,
  rows,
  { accent = INK, locale, maxLines = 3, optional } = {},
) {
  const { coverX, coverWidth } = V2_GEOMETRY;
  const items = rows.map((row) => {
    const tw = row.tag ? v2TagWidth(doc, row.tag.label) : 0;
    const nameW = coverWidth - 14 - Math.max(tw, 30) - 4;
    const lines = v2Clamp(doc, v2Wrap(doc, row.title, nameW, 9), maxLines, nameW, 9);
    return { ...row, tw, nameW, lines };
  });
  const h = items.reduce((a, it) => a + it.lines.length * 4.5 + 2.2, 0);
  return {
    label,
    h,
    optional,
    draw: (y) => {
      let yy = y - 1.1;
      items.forEach((it, i) => {
        const rh = it.lines.length * 4.5 + 2.2;
        const base = yy + 1.1 + 4.5 * 0.74;
        v2Lines(doc, it.lines, coverX, yy + 1.1, 9, 'normal', INK);
        logBox(doc, 'cell', coverX, yy, it.nameW, rh);
        if (it.tag) drawTag(doc, B_XR - 12 - it.tw, base - 3.3, it.tag.label, it.tag.style);
        drawLater(doc, it.key, (page) => {
          setFont(doc, 'normal', 8, accent);
          doc.text(sanitizePdfText(tFor3('pdf.v3.pageShort', locale, { 0: page })), B_XR, base, {
            align: 'right',
          });
        });
        linkLater(doc, coverX, yy, coverWidth, rh, it.key, { type: 'nav', a: 'cover', b: it.key });
        yy += rh;
        if (i < items.length - 1) hairline(doc, coverX, yy, B_XR);
      });
    },
  };
}

// ── Contents with reading guide, outline ─────────────────────────────────────

/** Entries of the contents from the heads (two levels). */
export function navTocEntries(nav) {
  const entries = [];
  nav.heads.forEach((head) => {
    if (head.key === 'toc') return;
    if (head.level === 1) {
      entries.push({
        key: head.key,
        num: head.appendix ? head.label.replace(/^\S+\s+/, '') : head.number || '',
        label: head.title,
        level: 1,
        appendix: head.appendix,
      });
    } else if (head.level === 2 && !head.card && head.toc !== false) {
      entries.push({ key: head.key, label: head.title, level: 2 });
    }
  });
  return entries;
}

/** Height of the rows of drawTocRows(). */
function tocRowsHeight(entries) {
  let sawAppendix = false;
  return entries.reduce((h, entry) => {
    if ((entry.level || 1) !== 1) return h + 5;
    const label = entry.appendix && !sawAppendix;
    sawAppendix ||= Boolean(entry.appendix);
    return h + 6.2 + (label ? 7.5 : entry.appendix ? 0.6 : 2.6);
  }, 0);
}

/**
 * Contents on the reserved page: heading, two-level index with links, reading
 * guide in three columns (`groups`: [[who, what, [[key, label]]]]; a group without
 * a link is left out). `tail(y)` draws report-specific details of `tailHeight` below.
 * One page is reserved: when it does not hold everything, the index names the chapters
 * only; the outline keeps the sections.
 */
export function drawTocPage(
  doc,
  nav,
  tocPage,
  { locale, groups: allGroups = null, accent = INK, tail = null, tailHeight = 0 },
) {
  doc.setPage(tocPage);
  let y = B_TOP;
  setAnchor(doc, 'toc', y);
  const groups = (allGroups || []).filter(([, , links]) => links.length);
  const gw = (B_CW - 2 * 6) / 3;
  // More than three links stand in two columns.
  const perRow = (links) => (links.length > 3 ? 2 : 1);
  const guideHeight = groups.length
    ? 7.4 +
      Math.max(
        ...groups.map(
          ([, what, links]) =>
            5.7 +
            v2Wrap(doc, what, gw, 8).length * v2Lead(8) +
            Math.ceil(links.length / perRow(links)) * 4,
        ),
      ) +
      (tail ? 8 : 0)
    : 0;
  let entries = navTocEntries(nav);
  const room = B_BOTTOM - (y + 11.2) - 9 - guideHeight - tailHeight;
  if (tocRowsHeight(entries) > room) entries = entries.filter((entry) => entry.level === 1);
  y =
    v2Lines(doc, [sanitizePdfText(tFor3('pdf.v3.toc', locale))], B_ML, y, 13, 'bold', INK, 6.2) + 5;
  y = drawTocRows(
    doc,
    y,
    entries.map((entry) => ({ ...entry, page: getAnchor(doc, entry.key)?.page })),
    {
      appendicesLabel: sanitizePdfText(tFor3('pdf.v3.appendices', locale)),
      link: (entry, rect) =>
        linkLater(doc, rect.x, rect.y, rect.w, rect.h, entry.key, {
          type: 'toc',
          a: 'toc',
          b: entry.key,
        }),
    },
  );
  y += 9;
  if (groups.length) {
    y =
      v2Lines(
        doc,
        [sanitizePdfText(tFor3('pdf.v3.guideTitle', locale))],
        B_ML,
        y,
        10.5,
        'bold',
        INK,
        5.2,
      ) + 2.2;
    let bottom = y;
    groups.forEach(([who, what, links], i) => {
      const gx = B_ML + i * (gw + 6);
      let yy = v2Lines(doc, [sanitizePdfText(who)], gx, y, 9, 'bold', INK);
      yy = v2Lines(doc, v2Wrap(doc, what, gw, 8), gx, yy + 0.4, 8, 'normal', MUTED) + 0.8;
      const inRow = perRow(links);
      links.forEach(([key, label], k) => {
        const lx = gx + (k % inRow) * (gw / inRow);
        arrowRight(doc, lx, yy + 2, 3.2, accent);
        drawInlineLink(doc, label, lx + 4.6, yy + 2.96, key, {
          accent,
          pair: { type: 'guide', a: 'toc', b: key },
        });
        if (k % inRow === inRow - 1 || k === links.length - 1) yy += 4;
      });
      logBox(doc, 'text', gx, y, gw, yy - y, { contain: false });
      bottom = Math.max(bottom, yy);
    });
    y = bottom + 8;
  }
  if (typeof tail === 'function') y = tail(y);
  return y;
}

/**
 * Outline in document order, two levels: from the first annex on, all closing
 * parts (annexes, legal notice, approval) sit under "Annexes".
 */
export function navOutlineTree(nav, locale) {
  const tree = [{ title: sanitizePdfText(tFor3('pdf.v3.toc', locale)), key: 'toc' }];
  const appendixChildren = [];
  nav.heads
    .filter((head) => head.level === 1)
    .forEach((head) => {
      const node = { title: head.outline, key: head.key, children: [] };
      nav.heads
        .filter((sub) => sub.level === 2 && sub.parent === head.key)
        .forEach((sub) => node.children.push({ title: sub.outline, key: sub.key }));
      if (head.appendix || appendixChildren.length) appendixChildren.push(node);
      else tree.push(node);
    });
  if (appendixChildren.length) {
    tree.push({
      title: sanitizePdfText(tFor3('pdf.v3.appendices', locale)),
      key: appendixChildren[0].key,
      children: appendixChildren.map(({ title, key }) => ({ title, key })),
    });
  }
  return tree;
}
