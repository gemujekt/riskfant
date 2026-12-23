/**
 * @file export/pdf/report-v2-shared.js
 * Shared layout base of the report-*-v2.js modules: colour/page tokens and drawing helpers for
 * cover, section titles, table of contents, Q&A blocks, result banners, checklists and running
 * headers/footers, plus the text helpers their data models use.
 *
 * The DOCX/XLSX exports import confidentialityLabel() from here. The analysis module
 * (report-analysis-v2.js) keeps its own tokens/helpers for its report-specific layout blocks
 * but uses the shared cover header, so its collision protection cannot drift between the
 * report types.
 *
 * jsPDF pitfalls:
 *  - No non-WinAnsi glyphs (e.g. U+2192) in PDF strings.
 *  - `charSpace` acts globally; this module never sets it.
 *  - Resolve decimal separators per locale through fmtNum().
 *
 * @module export/pdf/report-v2-shared
 */

import { sealedExportText, formatExportDateTime } from '../export-text-rules.js';
import { tFor } from '../../core/i18n.js';
import { buildPdfCreator } from '../../core/build-info.js';
import { brandPdfConfig } from '../../brand/brand-loader.js';
import { downloadBlob } from '../utils.js';
import { tPdf, pdfNow, fitTextToWidth, clampTextLines } from './report-shared.js';
import { assertPdfExportSize } from './pdf-size-policy.js';
import { PDF_LOGO_IMAGE } from './svg-raster.js';

// ============================================================================
// COLOUR AND LAYOUT TOKENS
// ============================================================================

export const INK = [27, 30, 36];
export const MUTED = [92, 100, 112];
export const FAINT = [138, 145, 158];
export const HAIR = [223, 227, 234];
export const ZEBRA_BG = [250, 251, 253];
export const FACTS_BG = [247, 248, 250];

/**
 * Semantic colours: fixed and identical to the app's traffic-light logic, so
 * findings read the same regardless of the configured accent colour.
 * EXCEPTION `acc`: the accent style is derived at runtime from
 * config.accentColor (accentPalette); the static entry here is only the
 * fallback without a config (riskfant green #245846 like the app).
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
 * accent colour as the application (riskfant: #245846).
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
 * PDF text normalization: em/en dashes from catalogue and assessment texts
 * are replaced by a plain hyphen for report output (house style). Display
 * only, does not change any data.
 */
export function sanitizePdfText(value) {
  // The shared export text rules (no dash as
  // punctuation, ranges in words), the same derivation as the PDF guard.
  return sealedExportText(String(value ?? ''));
}

/**
 * Dictionary factory: returns an L(key, locale, ...args) function that
 * resolves `<prefix>.<key>` through tFor() in the export target language.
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
    return sanitizePdfText(tFor(`${prefix}.${key}`, locale, params));
  };
}

/** Format a number per locale (DE: decimal comma). */
export function fmtNum(value, locale) {
  const text = String(value);
  return locale === 'de' ? text.replace('.', ',') : text;
}

/**
 * Date in words for the cover ("6. Juli 2026, 16:59").
 * The ISO format is reserved for the document-information appendix. Uses
 * pdfNow() so byte-stable contexts (evidence bundle) see the pinned time.
 */
export function fmtLongDateTime(locale) {
  // One date style for the whole document: the shared export rule.
  return formatExportDateTime(pdfNow(), locale === 'en' ? 'en' : 'de');
}

/**
 * Confidentiality label (DOCX, XLSX): only when brand.config.js >
 * pdf.confidentialityLabel sets it explicitly (string; empty = no label).
 * Without that setting there is no default, as in the PDF reports
 * (v3/shared.js). The second parameter is ignored.
 */
export function confidentialityLabel(_locale, _formerDefault) {
  try {
    const conf = brandPdfConfig() || {};
    if (Object.prototype.hasOwnProperty.call(conf, 'confidentialityLabel')) {
      return sanitizePdfText(String(conf.confidentialityLabel ?? '')).trim();
    }
  } catch (_) {
    /* config read is best effort */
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

/**
 * Font of a KPI value on the cover band, shrunk until the value fits its cell. Measured on the text
 * as it is drawn (after the export text rules: a date "02.12.2026" is drawn as "2. Dezember 2026"),
 * so a long value never runs into the next cell or past the margin.
 */
export function fitKpiValueFont(doc, value, maxWidth, color = INK, maxSize = 16.5) {
  let size = maxSize;
  setFont(doc, 'bold', size, color);
  if (typeof doc.getTextWidth !== 'function') return size;
  const drawn = sanitizePdfText(String(value ?? ''));
  while (size > 9.5 && doc.getTextWidth(drawn) > maxWidth) {
    size = Math.max(9.5, size - 0.5);
    setFont(doc, 'bold', size, color);
  }
  return size;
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

/** Usable body height of one content page (contentTop .. contentBottom). */
export function pageCapacity() {
  return PAGE.contentBottom - PAGE.contentTop;
}

/**
 * Start a new page when `needed` does not fit below `y`. `needed` is capped at
 * one page capacity, so a block taller than a whole page does not trigger a
 * page break on every call and then get drawn past the footer anyway. Callers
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
 * texts at the source (buildV2Record, L(), keyText) and needs no extra pass
 * here. Unicode safety comes from the document text guard.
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

  // Same fit rule as ensureRoom(y, rowHeight): the whole row as one block.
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

/**
 * Section title with an accent-coloured number. Registers itself in `toc`
 * (array) with the real page number when one is passed.
 */
export function drawSectionTitle(doc, config, number, title, y, opts = {}) {
  const minContentAfter = opts.minContentAfter ?? 24;
  y = ensureRoom(doc, y, 10 + minContentAfter);
  if (Array.isArray(opts.toc)) {
    opts.toc.push({ number, title, page: doc.getNumberOfPages() });
  }
  setFont(doc, 'bold', 13, config.accentColor);
  doc.text(String(number), PAGE.marginLeft, y);
  const numberWidth = doc.getTextWidth(String(number));
  setFont(doc, 'bold', 13, INK);
  doc.text(String(title), PAGE.marginLeft + numberWidth + 3, y);
  return y + 8;
}

/** Fill the table of contents on the reserved page. */
export function drawToc(doc, config, tocTitle, marks, tocPageNumber) {
  doc.setPage(tocPageNumber);
  let y = PAGE.contentTop + 4;
  setFont(doc, 'bold', 13, INK);
  doc.text(String(tocTitle), PAGE.marginLeft, y);
  y += 9;
  // The title column follows the widest number slot (e.g. "Anhang A"),
  // otherwise long appendix labels overlap the title.
  setFont(doc, 'bold', 9.2, config.accentColor);
  const numberColumnWidth = Math.max(
    10,
    ...marks.map((markEntry) => doc.getTextWidth(String(markEntry.number || '')) + 4.5),
  );
  marks.forEach((markEntry) => {
    setFont(doc, 'bold', 9.2, config.accentColor);
    doc.text(String(markEntry.number || ''), PAGE.marginLeft, y);
    setFont(doc, 'normal', 9.2, INK);
    doc.text(String(markEntry.title), PAGE.marginLeft + numberColumnWidth, y);
    setFont(doc, 'normal', 9.2, MUTED);
    doc.text(String(markEntry.page), PAGE.width - PAGE.marginRight, y, { align: 'right' });
    hairline(doc, PAGE.marginLeft, y + 2.2, PAGE.width - PAGE.marginRight);
    y += 7.4;
  });
}

// ============================================================================
// DOCUMENT METADATA + OUTLINE
// ============================================================================

/**
 * Set PDF document metadata uniformly: title/subject/author/creator plus the
 * assessment ID in subject and keywords. The reports are evidence documents
 * (e.g. FRIA under Art. 27) and must be attributable to one assessment even
 * without the file name as context.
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
 * Mirror the PDF outline (bookmarks) from the same TOC marks that drawToc
 * renders, so navigation and the printed table of contents can never
 * diverge. Expects marks of the form {number, title, page}.
 */
export function applyPdfOutline(doc, marks) {
  const outline = doc.outline;
  if (!outline || typeof outline.add !== 'function') return;
  (marks || []).forEach((mark) => {
    const label = [mark.number, mark.title]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(' ');
    if (!label || !Number.isFinite(mark.page)) return;
    outline.add(null, sanitizePdfText(label), { pageNumber: mark.page });
  });
}

// ============================================================================
// COVER BUILDING BLOCKS
// ============================================================================

/**
 * Lays out the product line and the document type on the cover line without
 * collision. The document type, the more important information, stays
 * complete as long as it fits the line on its own. The redundant product line
 * is shrunk first and then, if needed, shortened deterministically.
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

/** Cover header line: logo, product name, document type, accent line. */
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
  doc.setDrawColor(...config.accentColor);
  doc.setLineWidth(1.0);
  doc.line(PAGE.marginLeft, 31, right, 31);
}

/**
 * Status chip (pill with dot). Returns the next x position.
 * kind 'acc' uses the accent palette when a config is passed.
 */
export function drawChip(doc, x, y, label, kind, config) {
  const palette =
    kind === 'acc' && config ? accentPalette(config) : CHIP_STYLES[kind] || CHIP_STYLES.ok;
  setFont(doc, 'bold', 8, palette.text);
  const textWidth = doc.getTextWidth(label);
  const height = 8;
  const width = textWidth + 12.5;
  doc.setFillColor(...palette.bg);
  doc.roundedRect(x, y, width, height, height / 2, height / 2, 'F');
  doc.setFillColor(...palette.dot);
  doc.circle(x + 5, y + height / 2, 1.15, 'F');
  doc.setTextColor(...palette.text);
  doc.text(label, x + 8.6, y + height / 2 + 1.05);
  return x + width + 4;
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
 * inline (right aligned). Longer values stack: label on top,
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
 * Largest stacked-value budget (3, 2, then 1 line) whose grid fits into
 * `availableHeight`; cover pages use it so the KPI band never collides.
 */
export function pickMetaGridMaxLines(doc, rows, availableHeight) {
  for (const maxLines of [3, 2]) {
    if (measureMetaGrid(doc, rows, maxLines) <= availableHeight) return maxLines;
  }
  return 1;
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

/**
 * Cover budget: meta grid plus result paragraph ("lede") must end
 * above `limitY` (last lede baseline), so the KPI band below never overlaps.
 * The stacked meta values shrink from 3 to 1 line first; only if that is not
 * enough the lede itself is clamped with '...' (its content is repeated in
 * the body).
 *
 * @returns {{maxLines:number, ledeLines:string[]}}
 */
export function fitCoverMetaAndLede(doc, rows, metaTop, lede, limitY, opts = {}) {
  const width = opts.ledeWidth ?? contentWidth() - 20;
  const size = opts.ledeSize ?? 9.6;
  const lineHeight = opts.ledeLine ?? 4.8;
  const gap = opts.ledeGap ?? 10;
  const text = wrappedValue(lede);
  setFont(doc, 'normal', size, MUTED);
  const all = text ? doc.splitTextToSize(text, width) : [];
  let metaBottom = metaTop;
  for (const maxLines of [3, 2, 1]) {
    metaBottom = metaTop + measureMetaGrid(doc, rows, maxLines);
    if (!all.length || metaBottom + gap + (all.length - 1) * lineHeight <= limitY) {
      return { maxLines, ledeLines: all };
    }
  }
  const available = Math.max(1, Math.floor((limitY - metaBottom - gap) / lineHeight) + 1);
  setFont(doc, 'normal', size, MUTED);
  return { maxLines: 1, ledeLines: clampLines(doc, text, width, available, { raw: true }).lines };
}

/** Draw the pre-fitted cover lede; returns the y below the last line. */
export function drawCoverLede(doc, lines, y, opts = {}) {
  const size = opts.ledeSize ?? 9.6;
  const lineHeight = opts.ledeLine ?? 4.8;
  setFont(doc, 'normal', size, opts.color || MUTED);
  lines.forEach((line, idx) => doc.text(line, PAGE.marginLeft, y + idx * lineHeight));
  return y + lines.length * lineHeight;
}

/** KPI box (label, value, sub line); hot = red tone for required action. */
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
// CONTENT BLOCKS (table replacement, Q&A, banners, checklists)
// ============================================================================

/**
 * Zebra key/value rows (system description, document information).
 * Values wrap over several lines; a row taller than a third of a page
 * (e.g. a system description with 10,000 characters or a name with
 * 5,000 characters) flows across pages, and the label carries the suffix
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

export function measureKeyValueRowsHeight(doc, rows, opts = {}) {
  const labelWidth = opts.labelWidth ?? 44;
  return rows.reduce((height, [label, value]) => {
    const { labelLines, valueLines } = keyValueRowLayout(doc, label, value, labelWidth);
    return height + Math.max(7, Math.max(labelLines.length, valueLines.length) * 4 + 3.2);
  }, 0);
}

function continuedLabel() {
  const translated = tPdf('pdf.v2.continued');
  return sanitizePdfText(translated && translated !== 'pdf.v2.continued' ? translated : 'cont.');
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
    ['pdf.v2.metaAssessmentId', assessmentId],
    ['pdf.v2.metaSystemId', appId],
    ['pdf.v2.metaGrcRef', grcRefId],
  ]
    .filter(([, value]) => String(value ?? '').trim())
    .map(([key, value]) => [sanitizePdfText(tFor(key, locale)), String(value).trim()]);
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
    sanitizePdfText(tFor('pdf.v2.docInfoGlyphFallback', locale)),
    sanitizePdfText(tFor('pdf.v2.docInfoGlyphFallbackValue', locale, { 0: String(replaced) })),
  ];
}

/**
 * Result banner (classification / check result): icon circle, title,
 * rationale text. kind: ok | warn | bad | neutral | acc.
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

  // Icon circle with a short symbol (WinAnsi-safe: !, ?, check mark drawn as lines)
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
 * Numbered question-answer path (decision path): question on the left,
 * answer in bold right-aligned, number circle in the accent colour.
 */
export function drawPathList(doc, config, items, y) {
  const right = PAGE.width - PAGE.marginRight;
  const answerMaxWidth = 66;
  items.forEach((item, idx) => {
    const answer = String(item.answer || '–');
    // Answers wrap over several lines (multi-select answers must never be cut
    // silently); measured with the actual font.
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
 * Checklist row (obligation check): box (done/open), title, description,
 * article anchor on the right.
 */
export function drawChecklistRow(doc, config, item, y) {
  const right = PAGE.width - PAGE.marginRight;
  const anchor = String(item.anchor || '').trim();
  const textX = PAGE.marginLeft + 8;
  const bodyWidth = contentWidth() - 8;
  const columnGap = 4;
  const minTitleWidth = 96;
  const maxAnchorWidth = Math.max(0, Math.min(60, bodyWidth - minTitleWidth - columnGap));

  // Long legal anchors get a limited, multi-line column. The title stays
  // readable even with source chains; the description uses the full content
  // width again below the taller header block.
  setFont(doc, 'bold', 7.4, config.accentColor);
  // A small measuring buffer keeps splitTextToSize() from wrapping short
  // anchors needlessly because of rounding at the exact text width.
  const anchorWidth = anchor ? Math.min(doc.getTextWidth(anchor) + 1, maxAnchorWidth) : 0;
  const anchorLines = anchor ? doc.splitTextToSize(anchor, anchorWidth) : [];
  const textWidth = bodyWidth - (anchor ? anchorWidth + columnGap : 0);
  setFont(doc, 'bold', 8.6, INK);
  const titleLines = doc.splitTextToSize(String(item.title || ''), textWidth);
  const headerHeight = Math.max(titleLines.length * 4.2, anchorLines.length * 3.5);
  // Only the header block is reserved as a unit; the description
  // (e.g. long comments) wraps across pages through drawWrapped.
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
 * @param {string} opts.headerLeft   header left (product + report title)
 * @param {string} opts.headerRight  header right (system name)
 * @param {string} opts.footerLeft   footer text left (version/content state)
 * @param {(page:number,total:number)=>string} opts.footerRight footer text right
 * @param {(totalPages:number)=>void} [opts.coverFooter] draws the cover footer
 * @param {Set<number>} [opts.skipHeaderPages] pages without a running header
 */
export function drawRunningChrome(doc, opts) {
  const totalPages = doc.getNumberOfPages();
  const right = PAGE.width - PAGE.marginRight;
  const skip = opts.skipHeaderPages || new Set();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      if (!skip.has(page)) {
        const gap = 6;
        const leftWidth = contentWidth() * 0.56;
        const rightWidth = contentWidth() - leftWidth - gap;
        setFont(doc, 'bold', 7.6, INK);
        doc.text(fitTextToWidth(doc, opts.headerLeft, leftWidth), PAGE.marginLeft, 15);
        setFont(doc, 'normal', 7.6, FAINT);
        doc.text(fitTextToWidth(doc, opts.headerRight, rightWidth), right, 15, { align: 'right' });
        hairline(doc, PAGE.marginLeft, 18.5, right);
      }
      hairline(doc, PAGE.marginLeft, PAGE.footerY - 4, right);
      setFont(doc, 'normal', 7.2, FAINT);
      doc.text(String(opts.footerLeft || ''), PAGE.marginLeft, PAGE.footerY);
      doc.text(String(opts.footerRight(page, totalPages)), right, PAGE.footerY, { align: 'right' });
    } else if (typeof opts.coverFooter === 'function') {
      opts.coverFooter(totalPages);
    }
  }
}

/** Cover footer line: left and right text above a hairline. */
export function drawCoverFooterLine(doc, leftText, rightText) {
  hairline(doc, PAGE.marginLeft, PAGE.footerY - 4, PAGE.width - PAGE.marginRight);
  setFont(doc, 'normal', 7.2, FAINT);
  doc.text(String(leftText), PAGE.marginLeft, PAGE.footerY);
  doc.text(String(rightText), PAGE.width - PAGE.marginRight, PAGE.footerY, { align: 'right' });
}

/**
 * Legal notices in this typography: the shared i18n texts
 * (pdf.shared.legalSection*), with the normal running header.
 */
export function drawLegalSection(doc, config, opts = {}) {
  const keyText = (key) => {
    const translated = tPdf(key);
    return sanitizePdfText(translated && translated !== key ? translated : '');
  };
  let y = drawSectionTitle(
    doc,
    config,
    '',
    keyText('pdf.shared.legalNoticeTitle') || 'Important Legal Notice',
    newPage(doc),
    { toc: opts.toc },
  );
  const sections = [1, 2, 3, 4, 5]
    .map((n) => ({
      title: keyText(`pdf.shared.legalSection${n}Title`),
      text: keyText(`pdf.shared.legalSection${n}Text`),
    }))
    .filter((section) => section.title || section.text);
  sections.forEach((section) => {
    y = ensureRoom(doc, y, 16);
    setFont(doc, 'bold', 9, INK);
    doc.text(section.title, PAGE.marginLeft, y);
    y = drawWrapped(doc, section.text, PAGE.marginLeft, y + 4.8, contentWidth(), {
      size: 8.4,
      color: MUTED,
      lineHeight: 4.2,
    });
    y += 4.5;
  });
  const closing = keyText('pdf.shared.legalClosing');
  if (closing) {
    drawWrapped(doc, closing, PAGE.marginLeft, y + 2, contentWidth(), {
      size: 8.4,
      color: MUTED,
      lineHeight: 4.2,
      fontStyle: 'italic',
    });
  }
}
