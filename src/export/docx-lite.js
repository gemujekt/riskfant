/**
 * @file export/docx-lite.js
 * @module export/docx-lite
 *
 * Minimal, dependency-free OOXML (.docx) writer for Word reports.
 *
 * A .docx is the same archive pattern this repo already ships for .xlsx
 * (see xlsx-lite.js): a ZIP of a fixed set of XML parts. This module is the
 * Word counterpart - it builds a minimal-but-VALID WordprocessingML package
 * over the dependency-free STORED-ZIP writer in zip-store.js and exposes a
 * small fluent builder rich enough for FULL VISUAL PARITY with the
 * PDF reports (src/export/pdf-report.js, jsPDF).
 *
 * Visual-parity anchors are taken 1:1 from the PDF reports
 * (pdf-report.js / brands/riskfant/brand.config.js). The PDF is
 * Helvetica throughout on A4 portrait with 18 mm left/right margins, an
 * EXECUTIVE cover (white masthead, NOT a solid accent band), section titles
 * underlined by a short accent rule plus a faint full-width rule, and tables
 * with a light accent-tinted header (dark text), thin grid lines and zebra striping:
 *   - accent  #B64A1B  ([182,74,27])   - section-title accent rule, cover hairline kin
 *   - ink     #1A1A18  ([26,26,24])    - body + heading text (PDF headerTextColor)
 *   - muted   #6E6E6E  ([110,110,110]) - date / secondary lines (PDF grey)
 *   - hairln  #E2E8F0  ([226,232,240]) - cover hairline + faint heading continuation
 *   - hdrFill #F3E2DB  ([243,226,219]) - table header fill (accent mixed 16% into white)
 *   - hdrBdr  #E9C9BB  ([233,201,187]) - table header border (accent mixed 30% into white)
 *   - grid    #D5DCE8  ([213,220,232]) - table grid (PDF tableGridColor)
 *   - zebra   #F8FAFD  ([248,250,253]) - alternate rows (PDF alternate fill)
 *   - risk:   low #2E7D32, medium #F5A623, high #C62828, neutral #6E7681
 *             (PDF riskColor map, pdf-report.js)
 *
 * Font: the PDF is Helvetica; Word's metric-compatible Helvetica equivalent is
 * Arial, so the document default font is Arial (NOT Calibri). Body text is the
 * small PDF body scale (8.5 pt -> w:sz="17"); headings match the PDF scale
 * (H1 12 pt, H2 10 pt, H3 8.2 pt), materially smaller than a generic Word
 * heading set.
 *
 * The builder is pure data: call sites push *block descriptors*, and the XML
 * is rendered in one place at serialization time. This keeps call sites
 * XML-free, keeps the OOXML quirks contained, and makes the writer unit-testable
 * without a DOM or Word.
 *
 * A nine-part package is emitted (plus one media part per embedded image):
 *   [Content_Types].xml
 *   _rels/.rels
 *   word/document.xml
 *   word/_rels/document.xml.rels
 *   word/styles.xml
 *   word/settings.xml
 *   word/footer1.xml
 *   docProps/core.xml
 *   docProps/app.xml
 *
 * Determinism: pass `opts.now` (Date). It flows into both the core-properties
 * ISO timestamp and the STORED-ZIP DOS time, so the same `doc` + same `now` +
 * same TZ produce byte-identical output. No wall-clock is read inside the
 * builders; the production click path supplies the timestamp from outside. An
 * Invalid Date never throws - it falls back to a fixed epoch (see
 * `coreTimestamp`).
 */

import { exportText } from './export-text-rules.js';
import { tFor } from '../core/i18n.js';
import { unsealVerbatim } from '../core/verbatim-text.js';
import { zipStored } from './zip-store.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Deterministic fallback timestamp when no valid `now` is supplied. A fixed
// epoch keeps writeDocxBytes/corePropertiesXml total (never throws on an
// Invalid Date) and keeps output reproducible.
const FALLBACK_EPOCH_ISO = '1980-01-01T00:00:00.000Z';

// ---------------------------------------------------------------------------
// Palette (hex, uppercase, no '#': OOXML w:color / w:shd want bare RRGGBB).
// Mirrors the PDF visual reference so the Word report reads as the same family.
// ---------------------------------------------------------------------------
const ACCENT = 'B64A1B'; // PDF accentColor [182,74,27] - section-title accent rule
const INK = '1A1A18'; // PDF headerTextColor [26,26,24] - body + heading text
const MUTED = '6E6E6E'; // PDF date/secondary grey [110,110,110]
const HAIRLINE = 'E2E8F0'; // PDF cover hairline + faint heading continuation [226,232,240]
const TABLE_HEADER_FILL = 'F3E2DB'; // PDF tableHeaderFillColor (accent 16% into white)
const TABLE_HEADER_BORDER = 'E9C9BB'; // PDF tableHeaderBorderColor (accent 30% into white)
const GRID = 'D5DCE8'; // PDF tableGridColor [213,220,232]
const ZEBRA = 'F8FAFD'; // PDF tableAlternateRowFillColor [248,250,253]
const SHADE_PANEL = 'F1F5F9'; // key-value / legal panel (slate-100)

// Body / heading font. PDF is Helvetica; Arial is its Word metric equivalent.
const BODY_FONT = 'Arial';

// Thin table border weight. OOXML w:sz is in EIGHTHS of a point, so sz=2 is
// 0.25 pt (matching the PDF's 0.16-0.18 mm hairline grid).
const BORDER_SZ = 2;

/** Risk-band fills, mirroring pdf-report.js riskColor() RGB -> hex. */
const RISK_FILL = Object.freeze({
  low: '2E7D32',
  green: '2E7D32',
  medium: 'F5A623',
  yellow: 'F5A623',
  orange: 'E67E22',
  high: 'C62828',
  red: 'C62828',
  neutral: '6E7681',
  grey: '6E7681',
  gray: '6E7681',
  'not-evaluated': '6E7681',
});
export const DOCX_RISK_FILL = RISK_FILL;

// Supported document languages -> the w:lang val emitted in docDefaults and the
// per-paragraph rPr. Mirrors the report language so spell-check / hyphenation
// match the prose (w:lang is never hard-coded to en-US).
function langTag(lang) {
  return lang === 'de' ? 'de-DE' : 'en-US';
}

// ---------------------------------------------------------------------------
// Text hygiene. STRICTER than xlsx-lite: Word's document.xml parser rejects
// lone (unpaired) surrogate code units outright, treating the package as
// corrupt. We strip C0/C1 controls (as xlsx-lite does), the two non-characters,
// AND any unpaired surrogate half, while preserving valid surrogate PAIRS
// (so astral characters such as emoji survive).
// ---------------------------------------------------------------------------
function cleanXmlText(value) {
  // Dashes of product texts are replaced by the export text rules before this point; a dash that
  // still arrives here is input of the user and stays as entered.
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/g, ' ')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

function xml(value) {
  return cleanXmlText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Points -> twips (1/20 pt). Word page/table geometry is in twips. */
function twip(pt) {
  return Math.round((Number(pt) || 0) * 20);
}

/** Normalise a caller-supplied hex colour to bare uppercase RRGGBB. */
function hex6(value, fallback) {
  const raw = String(value == null ? '' : value)
    .replace(/^#/, '')
    .trim()
    .toUpperCase();
  return /^[0-9A-F]{6}$/.test(raw) ? raw : fallback;
}

// ---------------------------------------------------------------------------
// Run + paragraph primitives. A "run" is a styled span of text; OOXML wraps
// it in <w:r><w:rPr>...</w:rPr><w:t>...</w:t></w:r>. Sizes are HALF-points
// (w:sz), colours are bare RRGGBB.
// ---------------------------------------------------------------------------
function runPropsXml(run = {}) {
  const parts = [];
  if (run.font)
    parts.push(
      `<w:rFonts w:ascii="${xml(run.font)}" w:hAnsi="${xml(run.font)}" w:cs="${xml(run.font)}"/>`,
    );
  if (run.bold) parts.push('<w:b/>');
  if (run.italic) parts.push('<w:i/>');
  if (run.color) parts.push(`<w:color w:val="${hex6(run.color, INK)}"/>`);
  // size is in HALF-points (OOXML w:sz semantics): 20 -> 10pt.
  if (Number.isFinite(run.size)) {
    parts.push(`<w:sz w:val="${Math.max(2, Math.round(run.size))}"/>`);
    parts.push(`<w:szCs w:val="${Math.max(2, Math.round(run.size))}"/>`);
  }
  if (!parts.length) return '';
  return `<w:rPr>${parts.join('')}</w:rPr>`;
}

/**
 * Render a single text run. `xml:space="preserve"` on EVERY <w:t> so leading
 * and trailing whitespace is never collapsed by Word. A line break of the text
 * becomes <w:br/>: inside <w:t> Word shows it as a space.
 * @param {string} text
 * @param {{bold?:boolean,italic?:boolean,size?:number,color?:string,font?:string}} [run]
 */
// Document language of the package being serialized. Every visible run goes
// through the shared export text rules (export-text-rules.js): dates in words, no middle dot, no dash as punctuation,
// ranges and the minus sign written out. Set by docxParts() for one render.
let renderLang = null;

function runXml(text, run = {}) {
  // Models shared with the PDF reports seal the input of the user (core/verbatim-text.js).
  const visible = unsealVerbatim(
    String((run.raw ? text : exportText(text, renderLang || undefined)) ?? ''),
  );
  const lines = visible.split(/\r\n|\r|\n/);
  const content = lines.map((line) => `<w:t xml:space="preserve">${xml(line)}</w:t>`);
  return `<w:r>${runPropsXml(run)}${content.join('<w:br/>')}</w:r>`;
}

/** Accept a plain string or an array of {text,...run} segments. */
function runsXml(content) {
  if (Array.isArray(content))
    return content.map((seg) => runXml(seg?.text ?? '', seg || {})).join('');
  return runXml(content ?? '', {});
}

/**
 * Build <w:pPr> with children in the order required by the OOXML CT_PPr schema.
 * The schema is a strict sequence; emitting (for example) shd before pStyle, or
 * spacing before shd, makes Word treat the document as corrupt. The relevant
 * ordered subset we ever emit is:
 *   pStyle -> keepNext -> keepLines -> pBdr -> shd -> spacing -> ind -> jc ->
 *   outlineLvl
 */
function paragraphPropsXml(opts = {}) {
  const parts = [];
  // 1. pStyle
  if (opts.styleId) parts.push(`<w:pStyle w:val="${xml(opts.styleId)}"/>`);
  // 2. keepNext
  if (opts.keepNext) parts.push('<w:keepNext/>');
  // 3. pBdr (bottom rule) - used for the section-title accent/faint underline.
  if (opts.bottomRule) {
    const r = opts.bottomRule;
    parts.push(
      `<w:pBdr><w:bottom w:val="single" w:sz="${Math.max(2, Math.round(r.sz || 4))}" w:space="${Math.max(0, Math.round(r.space ?? 2))}" w:color="${hex6(r.color, ACCENT)}"/></w:pBdr>`,
    );
  }
  // 4. shd
  if (opts.shade)
    parts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex6(opts.shade, SHADE_PANEL)}"/>`);
  // 5. spacing
  const spacing = [];
  if (Number.isFinite(opts.before)) spacing.push(`w:before="${twip(opts.before)}"`);
  if (Number.isFinite(opts.after)) spacing.push(`w:after="${twip(opts.after)}"`);
  if (opts.lineRule && Number.isFinite(opts.line))
    spacing.push(`w:line="${Math.round(opts.line)}" w:lineRule="${xml(opts.lineRule)}"`);
  if (spacing.length) parts.push(`<w:spacing ${spacing.join(' ')}/>`);
  // 6. jc
  if (opts.align) parts.push(`<w:jc w:val="${xml(opts.align)}"/>`);
  // 7. outlineLvl
  if (Number.isFinite(opts.outlineLvl))
    parts.push(`<w:outlineLvl w:val="${Math.max(0, Math.round(opts.outlineLvl))}"/>`);
  if (!parts.length) return '';
  return `<w:pPr>${parts.join('')}</w:pPr>`;
}

/**
 * Render a paragraph from a string or run-array plus paragraph options.
 * Optional bookmarkStart/End wrap the runs so a TOC field can resolve to it.
 */
function paragraphXml(content, opts = {}) {
  const pPr = paragraphPropsXml(opts);
  let inner = runsXml(content);
  if (opts.bookmark) {
    const id = opts.bookmarkIndex ?? 0;
    const name = xml(opts.bookmark);
    inner = `<w:bookmarkStart w:id="${id}" w:name="${name}"/>${inner}<w:bookmarkEnd w:id="${id}"/>`;
  }
  return `<w:p>${pPr}${inner}</w:p>`;
}

// ---------------------------------------------------------------------------
// Tables. Every table carries an explicit <w:tblGrid> (one <w:gridCol> per
// column), thin <w:tblBorders> on all six edges (belt-and-suspenders next to
// the RkfTable style), per-cell shading and zebra striping that mirrors the PDF
// alternate rows.
//
// Two layouts:
//   - DATA tables (default): a real, repeatable header row (<w:tblHeader>) with
//     the PDF light accent-tinted header fill + dark ink. Empty-table contract: a
//     <w:tbl> with a grid but ZERO <w:tr> is INVALID and Word refuses to open the
//     package, so a data table ALWAYS emits at least the header row.
//   - LAYOUT tables (`headerless:true`, used for key/value + cover metadata):
//     NO synthesized blank header row. The first descriptor row is real data;
//     no w:tblHeader is emitted.
// ---------------------------------------------------------------------------
function tableBordersXml(color = GRID) {
  const edge = (tag) =>
    `<w:${tag} w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${hex6(color, GRID)}"/>`;
  return `<w:tblBorders>${edge('top')}${edge('left')}${edge('bottom')}${edge('right')}${edge('insideH')}${edge('insideV')}</w:tblBorders>`;
}

function cellXml(cell, widthTwips, { header = false } = {}) {
  // A cell descriptor may be a bare string or { text, fill, color, bold, align }.
  const obj = cell && typeof cell === 'object' && !Array.isArray(cell) ? cell : { text: cell };
  // Header cells default to the PDF light accent-tinted fill (not a solid accent fill).
  const fill = obj.fill ? hex6(obj.fill, null) : header ? TABLE_HEADER_FILL : null;
  const shade = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
  const tcPr = `<w:tcPr><w:tcW w:w="${Math.max(0, Math.round(widthTwips))}" w:type="dxa"/>${shade}<w:tcMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>`;
  const run = {
    font: BODY_FONT,
    bold: header ? true : !!obj.bold,
    // Header text is the PDF dark ink (not white on a loud accent fill).
    color: obj.color ? hex6(obj.color, null) : header ? INK : INK,
    size: Number.isFinite(obj.size) ? obj.size : header ? 17 : 16, // 8.5pt header / 8pt body
  };
  const pPr = paragraphPropsXml({ align: obj.align, after: 0, before: 0 });
  return `<w:tc>${tcPr}<w:p>${pPr}${runXml(obj.text ?? '', run)}</w:p></w:tc>`;
}

function rowXml(cells, widths, { header = false } = {}) {
  // Only a REAL header row carries w:tblHeader (repeat on each page). Layout
  // tables pass header:false for every row, so none is synthesized.
  const trPr = header ? '<w:trPr><w:tblHeader/></w:trPr>' : '';
  const tcs = cells
    .map((c, i) => cellXml(c, widths[i] ?? widths[widths.length - 1] ?? 1200, { header }))
    .join('');
  return `<w:tr>${trPr}${tcs}</w:tr>`;
}

function tableXml(spec = {}) {
  const headerless = spec.headerless === true;
  const headers = Array.isArray(spec.headers) ? spec.headers : [];
  const rows = Array.isArray(spec.rows) ? spec.rows : [];
  const colCount = Math.max(
    headers.length,
    rows.reduce((m, r) => Math.max(m, (r || []).length), 0),
    1,
  );
  const totalWidth = spec.landscape ? 14600 : 9865; // twips inside the 18 mm margins
  let widths =
    Array.isArray(spec.widths) && spec.widths.length === colCount
      ? spec.widths.map((w) => Math.max(0, Math.round(w)))
      : Array.from({ length: colCount }, () => Math.round(totalWidth / colCount));
  // Normalise to the page width so columns never overflow the margins.
  const sum = widths.reduce((a, b) => a + b, 0) || totalWidth;
  widths = widths.map((w) => Math.round((w / sum) * totalWidth));

  const grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  const tblPr = `<w:tblPr><w:tblStyle w:val="RkfTable"/><w:tblW w:w="${totalWidth}" w:type="dxa"/>${tableBordersXml(hex6(spec.gridColor, GRID))}<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="${headerless ? '0' : '1'}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>`;

  // DATA tables: header row ALWAYS present (empty-table contract). LAYOUT tables
  // (headerless): no synthesized header row at all.
  let headerRow = '';
  if (!headerless) {
    const headerCellsArr = headers.length ? headers : Array.from({ length: colCount }, () => '');
    headerRow = rowXml(headerCellsArr, widths, { header: true });
  }

  // Zebra striping mirrors the PDF alternate-row fill; a cell's own fill wins.
  // For data tables the first BODY row is the unshaded row (idx 0). For layout
  // tables we keep the same parity so key/value panels read calmly.
  const bodyRows = rows
    .map((cells, idx) => {
      const padded = Array.from({ length: colCount }, (_, c) => (cells || [])[c] ?? '');
      const striped =
        idx % 2 === 1
          ? padded.map((c) =>
              c && typeof c === 'object' && !Array.isArray(c) && c.fill
                ? c
                : c && typeof c === 'object' && !Array.isArray(c)
                  ? { ...c, fill: ZEBRA }
                  : { text: c, fill: ZEBRA },
            )
          : padded;
      return rowXml(striped, widths, { header: false });
    })
    .join('');

  return `<w:tbl>${tblPr}${grid}${headerRow}${bodyRows}</w:tbl>`;
}

// ---------------------------------------------------------------------------
// Block renderers. Each block descriptor pushed by the builder maps to one
// renderer here.
// ---------------------------------------------------------------------------
function headingXml(block, bookmarkIndex) {
  const level = Math.min(3, Math.max(1, Number(block.level) || 1));
  const out = [];
  // H1 carries the PDF "section title" signature: a short accent rule plus a
  // faint full-width continuation, drawn as the paragraph's bottom border. H2/H3
  // are plain (matching the PDF, where only N. section titles are underlined).
  const ruleOpt = level === 1 ? { bottomRule: { sz: 6, space: 2, color: ACCENT } } : {};
  out.push(
    paragraphXml(block.text ?? '', {
      styleId: `Heading${level}`,
      bookmark: block.bookmark || undefined,
      bookmarkIndex,
      ...ruleOpt,
    }),
  );
  return out.join('');
}

// Inline logo image paragraph (an embedded PNG drawing). Namespaces wp/a/
// pic are declared inline; r:embed resolves against the document.xml.rels image
// relationship (the `r` namespace is declared on the document root).
function drawingParagraphXml(logo) {
  const cx = Math.max(1, Math.round(logo.widthEmu));
  const cy = Math.max(1, Math.round(logo.heightEmu));
  const rel = xml(logo.relId);
  return (
    '<w:p><w:pPr><w:spacing w:before="0" w:after="40"/><w:jc w:val="left"/></w:pPr>' +
    '<w:r><w:drawing>' +
    '<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
    `<wp:extent cx="${cx}" cy="${cy}"/>` +
    '<wp:effectExtent l="0" t="0" r="0" b="0"/>' +
    '<wp:docPr id="1" name="BrandLogo"/>' +
    '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:nvPicPr><pic:cNvPr id="1" name="BrandLogo"/><pic:cNvPicPr/></pic:nvPicPr>' +
    `<pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  );
}

function coverXml(block) {
  const out = [];
  // Logo above the masthead, mirroring the PDF cover.
  if (block.logo) out.push(drawingParagraphXml(block.logo));
  // EXECUTIVE cover masthead: a white masthead - NO solid
  // accent band. The wordmark is dark ink, bold, ~12.6 pt; under it a thin
  // hairline rule; then the report title (20 pt bold ink) and a muted date line.
  // The wordmark paragraph carries the hairline as its bottom border (the PDF's
  // 0.25 pt #E2E8F0 rule under the masthead).
  out.push(
    paragraphXml(
      [{ text: block.logo ? '' : (block.title ?? ''), bold: true, color: INK, size: 25, font: BODY_FONT }], // 12.6pt
      { before: 6, after: 6, align: 'left', bottomRule: { sz: 4, space: 6, color: HAIRLINE } },
    ),
  );
  if (block.subtitle) {
    out.push(
      paragraphXml(
        [{ text: block.subtitle, color: MUTED, size: 20, font: BODY_FONT }], // 10pt muted
        { before: 6, after: 4, align: 'left' },
      ),
    );
  }
  // Report title (20pt bold, ink) under the masthead.
  if (block.reportTitle) {
    out.push(
      paragraphXml(
        [{ text: block.reportTitle, bold: true, color: INK, size: 40, font: BODY_FONT }],
        { before: 14, after: 4 },
      ),
    );
  }
  // Date line (10pt muted), mirroring the PDF cover date row.
  if (block.dateLine) {
    out.push(
      paragraphXml([{ text: block.dateLine, color: MUTED, size: 20, font: BODY_FONT }], {
        before: 2,
        after: 10,
      }),
    );
  }
  // System-metadata table (label / value) - a LAYOUT table: no synthesized
  // header row (key/value tables never get a blank header).
  const meta = Array.isArray(block.meta) ? block.meta : [];
  if (meta.length) {
    out.push(
      tableXml({
        headerless: true,
        rows: meta.map(([k, v]) => [
          { text: k, bold: true, color: INK, fill: SHADE_PANEL },
          { text: v, color: INK },
        ]),
        widths: [3060, 6805],
      }),
    );
  }
  return out.join('');
}

function keyValueXml(block) {
  const pairs = Array.isArray(block.pairs) ? block.pairs : [];
  if (!pairs.length) return '';
  // LAYOUT table: no synthesized header row.
  return tableXml({
    headerless: true,
    landscape: block.landscape,
    rows: pairs.map(([k, v]) => [
      { text: k, bold: true, color: INK, fill: SHADE_PANEL },
      v && typeof v === 'object' ? v : { text: v, color: INK },
    ]),
    widths: [3060, 6805],
  });
}

function legalXml(block) {
  const paras = Array.isArray(block.paras) ? block.paras : [];
  // A single shaded block: muted, smaller text, like the PDF legal-notice page.
  return paras
    .filter((p) => p != null && String(p).length)
    .map((p) =>
      paragraphXml([{ text: p, color: MUTED, size: 16, font: BODY_FONT }], {
        shade: SHADE_PANEL,
        before: 2,
        after: 2,
      }),
    )
    .join('');
}

function tocXml(labels, entries = []) {
  // A real Word TOC field whose cached result already lists every chapter
  // (H1/H2) as a link to its heading. Word and LibreOffice show the entries
  // on opening; updating the field (settings.xml updateFields) adds the page
  // numbers. The heading text is passed in the report language by the caller.
  const heading = (labels && labels.heading) || 'Contents';
  const entryXml = entries.map((entry) => {
    const indent = entry.level > 1 ? '<w:ind w:left="360"/>' : '';
    const pPr = `<w:pPr><w:pStyle w:val="TOC${entry.level}"/><w:spacing w:before="0" w:after="40"/>${indent}</w:pPr>`;
    const run = runXml(entry.text, {
      color: INK,
      size: entry.level > 1 ? 17 : 18,
      bold: entry.level === 1,
      font: BODY_FONT,
    });
    return `<w:p>${pPr}<w:hyperlink w:anchor="${xml(entry.bookmark)}" w:history="1">${run}</w:hyperlink></w:p>`;
  });
  const fieldBegin =
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
    '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>';
  if (!entryXml.length) {
    entryXml.push(`<w:p>${paragraphPropsXml({ styleId: 'Normal' })}</w:p>`);
  }
  // The field starts inside the first entry paragraph and ends after the last.
  entryXml[0] = entryXml[0].replace(/(<w:p><w:pPr>.*?<\/w:pPr>|<w:p>)/, `$1${fieldBegin}`);
  return [
    `<w:p>${paragraphPropsXml({ styleId: 'TOCHeading' })}${runXml(heading, { bold: true, color: INK, size: 24, font: BODY_FONT })}</w:p>`,
    ...entryXml,
    '<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>',
  ].join('');
}

function pageBreakXml() {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

// Page size, margins (18 mm left and right) and footer of one section.
function sectPrXml(landscape, continuous = false) {
  const type = continuous ? '<w:type w:val="continuous"/>' : '';
  const page = landscape
    ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1134" w:right="1021" w:bottom="1134" w:left="1021" w:header="709" w:footer="709" w:gutter="0"/>'
    : '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1021" w:bottom="1440" w:left="1021" w:header="709" w:footer="709" w:gutter="0"/>';
  return `<w:sectPr><w:footerReference w:type="default" r:id="rId3"/>${type}${page}</w:sectPr>`;
}

// Section break: the paragraph carries the orientation of the pages before it; the <w:sectPr> at the
// end of the body governs the last section. The paragraph has the height of one point, so it does not
// move to a page of its own below a table that fills its page.
function sectionBreakXml(landscape, continuous) {
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sectPrXml(landscape, continuous)}</w:pPr></w:p>`;
}

// Word joins tables that follow each other without a paragraph.
const TABLE_GAP_XML =
  '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/></w:pPr></w:p>';
const isTable = (b) => b?.t === 'table' || (b?.t === 'kv' && b.pairs?.length > 0);

// ---------------------------------------------------------------------------
// Builder. Pure data in, block descriptors out. Render happens once, later.
// ---------------------------------------------------------------------------
/**
 * Create a fluent document builder. Every method returns the builder for
 * chaining; `blocks` exposes the accumulated descriptors (for tests).
 *
 * @param {{lang?:'de'|'en', tocLabels?:{heading?:string,hint?:string}}} [docOpts]
 *   `lang` selects the document w:lang tag (de-DE / en-US); `tocLabels` supplies
 *   the report-language TOC heading + update hint.
 */
export function createDoc(docOpts = {}) {
  const blocks = [];
  // Orientation of the pages from the last break on.
  let landscapePages = false;
  // Embedded images (the cover logo). Each entry becomes a word/media/*
  // binary part + a document.xml.rels relationship. Image rel ids start at 100
  // so they never clash with the static rId1 (styles).
  const media = [];
  let imageRelSeq = 100;
  const meta = {
    lang: docOpts.lang === 'en' || docOpts.lang === 'de' ? docOpts.lang : 'en',
    tocLabels: docOpts.tocLabels || null,
    // Footer identifier (Assessment-ID) and the package's
    // core metadata (dc:title/dc:subject/cp:keywords).
    footerText:
      typeof docOpts.footerText === 'string' && docOpts.footerText.trim()
        ? docOpts.footerText.trim()
        : null,
    coreProps:
      docOpts.coreProps && typeof docOpts.coreProps === 'object' ? docOpts.coreProps : null,
  };
  const api = {
    /**
     * Executive cover: logo (optional) + wordmark + hairline + report
     * title + date + metadata. `logo` = { bytes:Uint8Array, widthEmu, heightEmu }
     * (PNG); when present it is embedded as a media part and drawn above the
     * wordmark, mirroring the PDF cover masthead.
     */
    cover({ title, subtitle, reportTitle, dateLine, meta: metaRows = [], logo } = {}) {
      let logoRef = null;
      if (logo && logo.bytes && logo.bytes.length && logo.widthEmu > 0 && logo.heightEmu > 0) {
        const relId = `rId${imageRelSeq++}`;
        const path = `word/media/image${media.length + 1}.png`;
        media.push({ path, bytes: logo.bytes, relId });
        logoRef = {
          relId,
          widthEmu: Math.round(logo.widthEmu),
          heightEmu: Math.round(logo.heightEmu),
        };
      }
      blocks.push({
        t: 'cover',
        title,
        subtitle,
        reportTitle,
        dateLine,
        meta: metaRows,
        logo: logoRef,
      });
      return api;
    },
    /** Real, updatable Word TOC field that scans Heading1-3. */
    tableOfContents() {
      blocks.push({ t: 'toc' });
      return api;
    },
    /** Heading 1-3, carrying w:outlineLvl + an optional navigation bookmark. */
    heading(text, level = 1, { bookmark } = {}) {
      blocks.push({ t: 'h', text, level, bookmark });
      return api;
    },
    /** Body paragraph. `content` may be a string or a run-array. */
    paragraph(content, opts = {}) {
      blocks.push({ t: 'p', content, opts });
      return api;
    },
    /** Shaded legal-notice block (one shaded paragraph per string). */
    legalNotice(paras) {
      blocks.push({ t: 'legal', paras });
      return api;
    },
    /** Two-column label/value panel (LAYOUT table, no header row). */
    keyValue(pairs) {
      blocks.push({ t: 'kv', pairs, landscape: landscapePages });
      return api;
    },
    /**
     * Bordered DATA table. `rows` cells may be strings or
     * { text, fill, color, bold, align } for per-cell risk shading.
     * Always emits a real header row (empty-table safe). The width follows the orientation of the page.
     */
    table({ headers, rows, widths, landscape = landscapePages, gridColor } = {}) {
      blocks.push({ t: 'table', headers, rows, widths, landscape, gridColor });
      return api;
    },
    /** Hard page break. */
    pageBreak() {
      blocks.push({ t: 'pb' });
      return api;
    },
    /**
     * The next content starts on a new page in this orientation. A page that is still empty takes the
     * orientation over, so no choice of chapters leaves a blank page.
     */
    startPage({ landscape = false } = {}) {
      const isBreak = (b) => ['pb', 'sect-landscape', 'sect-portrait'].includes(b?.t);
      if (landscape === landscapePages) {
        if (blocks.length && !isBreak(blocks.at(-1))) blocks.push({ t: 'pb' });
        return api;
      }
      if (blocks.at(-1)?.t === 'pb') blocks.pop();
      if (blocks.length && !isBreak(blocks.at(-1)))
        blocks.push({ t: landscapePages ? 'sect-landscape' : 'sect-portrait', continuous: false });
      landscapePages = landscape;
      return api;
    },
    /** Begin a landscape section (e.g. for a wide threat table). */
    landscapeSection({ continuous = true } = {}) {
      blocks.push({ t: 'sect-landscape', continuous });
      return api;
    },
    /**
     * Close the preceding section as portrait, so a following table can be
     * isolated in a landscape section. Use `continuous:false` (default) for a
     * real orientation change (Word requires a new-page section break to flip
     * orientation; a continuous break cannot).
     */
    portraitSection({ continuous = false } = {}) {
      blocks.push({ t: 'sect-portrait', continuous });
      return api;
    },
    get blocks() {
      return blocks;
    },
    /** Whether the last pages are in landscape format. */
    get landscape() {
      return landscapePages;
    },
    get media() {
      return media;
    },
    get meta() {
      return meta;
    },
  };
  return api;
}

// ---------------------------------------------------------------------------
// document.xml
// ---------------------------------------------------------------------------
function bodyXml(doc) {
  const blocks = Array.isArray(doc?.blocks) ? doc.blocks : [];
  const tocLabels = doc?.meta?.tocLabels || null;
  let bookmarkCounter = 0;
  // Every H1/H2 gets a bookmark so the table of contents can link to it.
  let autoBookmark = 0;
  const headings = blocks.map((b) => {
    if (b?.t !== 'h') return b;
    const level = Math.min(3, Math.max(1, Number(b.level) || 1));
    if (level > 2 || b.bookmark) return b;
    autoBookmark += 1;
    return { ...b, bookmark: `_Toc${String(autoBookmark).padStart(4, '0')}` };
  });
  const tocEntries = headings
    .filter((b) => b?.t === 'h' && b.bookmark && (Number(b.level) || 1) <= 2)
    .map((b) => ({
      text: String(b.text ?? ''),
      level: Math.min(2, Math.max(1, Number(b.level) || 1)),
      bookmark: b.bookmark,
    }));
  const parts = headings.map((b, i) => {
    const gap = isTable(b) && isTable(headings[i - 1]) ? TABLE_GAP_XML : '';
    switch (b?.t) {
      case 'cover':
        return coverXml(b);
      case 'toc':
        return tocXml(tocLabels, tocEntries);
      case 'h':
        return headingXml(b, bookmarkCounter++);
      case 'p':
        return paragraphXml(b.content ?? '', b.opts || {});
      case 'legal':
        return legalXml(b);
      case 'kv':
        return gap + keyValueXml(b);
      case 'table':
        return gap + tableXml(b);
      case 'pb':
        return pageBreakXml();
      case 'sect-landscape':
        return sectionBreakXml(true, b.continuous);
      case 'sect-portrait':
        return sectionBreakXml(false, b.continuous);
      default:
        return '';
    }
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>${parts.join('')}${sectPrXml(doc?.landscape === true)}</w:body>
</w:document>`;
}

// ---------------------------------------------------------------------------
// styles.xml: docDefaults (Arial, the Helvetica equivalent + per-document
// w:lang) + default Normal + Title/Subtitle + Heading1-3 at the PDF scale
// (H1 12 pt, H2 10 pt, H3 8.2 pt, each with w:outlineLvl so the navigation pane
// lists them) + TOCHeading + a RkfTable style carrying thin w:tblBorders + the
// PDF light accent-tinted first-row header (dark ink) + a RkfTableHeader run style.
// ---------------------------------------------------------------------------
function stylesXml(lang) {
  // PDF heading scale (half-points): H1 24 (12 pt), H2 20 (10 pt), H3 16 (8.2 pt).
  const HEADING_SZ = { 1: 24, 2: 20, 3: 16 };
  const headingStyle = (lvl) => `  <w:style w:type="paragraph" w:styleId="Heading${lvl}">
    <w:name w:val="heading ${lvl}"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:uiPriority w:val="9"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="${lvl === 1 ? 240 : 200}" w:after="${lvl === 1 ? 120 : 80}"/><w:outlineLvl w:val="${lvl - 1}"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/><w:b/><w:color w:val="${INK}"/><w:sz w:val="${HEADING_SZ[lvl]}"/><w:szCs w:val="${HEADING_SZ[lvl]}"/></w:rPr>
  </w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/><w:color w:val="${INK}"/><w:sz w:val="17"/><w:szCs w:val="17"/><w:lang w:val="${langTag(lang)}"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:after="60"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/><w:b/><w:color w:val="${INK}"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle">
    <w:name w:val="Subtitle"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/><w:color w:val="${MUTED}"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
  </w:style>
${headingStyle(1)}
${headingStyle(2)}
${headingStyle(3)}
  <w:style w:type="paragraph" w:styleId="TOCHeading">
    <w:name w:val="TOC Heading"/>
    <w:basedOn w:val="Heading1"/>
    <w:next w:val="Normal"/>
    <w:uiPriority w:val="39"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="9"/></w:pPr>
  </w:style>
  <w:style w:type="table" w:default="1" w:styleId="TableNormal">
    <w:name w:val="Normal Table"/>
    <w:uiPriority w:val="99"/>
    <w:semiHidden/>
    <w:unhideWhenUsed/>
    <w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr>
  </w:style>
  <w:style w:type="table" w:styleId="RkfTable">
    <w:name w:val="riskfant Table"/>
    <w:basedOn w:val="TableNormal"/>
    <w:uiPriority w:val="59"/>
    <w:tblPr>
      <w:tblBorders>
        <w:top w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
        <w:left w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
        <w:bottom w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
        <w:right w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
        <w:insideH w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
        <w:insideV w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${GRID}"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblStylePr w:type="firstRow">
      <w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:cs="${BODY_FONT}"/><w:b/><w:color w:val="${INK}"/></w:rPr>
      <w:tcPr>
        <w:tcBorders>
          <w:bottom w:val="single" w:sz="${BORDER_SZ}" w:space="0" w:color="${TABLE_HEADER_BORDER}"/>
        </w:tcBorders>
        <w:shd w:val="clear" w:color="auto" w:fill="${TABLE_HEADER_FILL}"/>
      </w:tcPr>
    </w:tblStylePr>
  </w:style>
  <w:style w:type="character" w:styleId="RkfTableHeader">
    <w:name w:val="riskfant Table Header"/>
    <w:uiPriority w:val="60"/>
    <w:rPr><w:b/><w:color w:val="${INK}"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="RkfFriaNote">
    <w:name w:val="riskfant FRIA Note"/>
    <w:basedOn w:val="Normal"/>
    <w:uiPriority w:val="24"/>
    <w:rPr>
      <w:color w:val="${MUTED}"/>
      <w:sz w:val="17"/>
    </w:rPr>
  </w:style>
</w:styles>`;
}

// ---------------------------------------------------------------------------
// docProps - reuse xlsx-lite's docProps strings.
// ---------------------------------------------------------------------------

/**
 * Resolve the core-properties timestamp. A valid `now` Date is used as-is; an
 * Invalid Date (or anything non-Date) falls back to a fixed epoch instead of
 * throwing on `.toISOString()`. Keeps writeDocxBytes total + deterministic.
 */
function coreTimestamp(now) {
  if (now instanceof Date && !Number.isNaN(now.getTime())) return now.toISOString();
  return FALLBACK_EPOCH_ISO;
}

function corePropertiesXml(opts = {}) {
  const now = coreTimestamp(opts.now);
  // Optional filled core metadata. Order = Word's emission order
  // (title, subject, creator, keywords, ...) for interoperability;
  // do not "correct" it against another schema reference.
  const coreText = (value) => xml(cleanXmlText(exportText(String(value), renderLang || undefined)));
  const title = opts.title ? `\n  <dc:title>${coreText(opts.title)}</dc:title>` : '';
  const subject = opts.subject ? `\n  <dc:subject>${coreText(opts.subject)}</dc:subject>` : '';
  const keywords = opts.keywords ? `\n  <cp:keywords>${coreText(opts.keywords)}</cp:keywords>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${title}${subject}
  <dc:creator>riskfant</dc:creator>${keywords}
  <cp:lastModifiedBy>riskfant</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${xml(now)}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${xml(now)}</dcterms:modified>
</cp:coreProperties>`;
}

function appPropertiesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>riskfant</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <Company>riskfant</Company>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0300</AppVersion>
</Properties>`;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const PACKAGE_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const DOCUMENT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;

// word/settings.xml: updateFields makes Word update the TOC field on opening
// instead of leaving the placeholder in place.
const SETTINGS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:updateFields w:val="true"/>
</w:settings>`;

/** One complete Word field run (begin/instr/separate/cached/end) with rPr. */
function fieldRunsXml(instr, rPr) {
  return [
    `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>`,
    `<w:r>${rPr}<w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>`,
    `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>`,
    `<w:r>${rPr}<w:t>1</w:t></w:r>`,
    `<w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`,
  ].join('');
}

/**
 * word/footer1.xml: right-aligned footer "<identifier>, Seite X von Y"
 * as real PAGE/NUMPAGES fields. The identifier (Assessment-ID) ties every
 * printed sheet to an assessment, as required of an evidence document and
 * matching the PDF footer.
 */
function footerXml(footerText) {
  const rPr = `<w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/><w:color w:val="${MUTED}"/><w:sz w:val="16"/></w:rPr>`;
  const runs = [];
  if (footerText) {
    // Raw run: the separator is part of the layout, not of a sentence.
    runs.push(
      runXml(`${exportText(footerText, renderLang || undefined)}, `, {
        color: MUTED,
        size: 16,
        font: BODY_FONT,
        raw: true,
      }),
    );
  }
  // "Seite 3 von 12" / "Page 3 of 12" like the PDF footer (no "3/12").
  const footerLang = renderLang === 'de' ? 'de' : 'en';
  // English fallback only for a bare Node context without dictionaries.
  const FOOTER_FALLBACK = { page: 'Page', of: 'of' };
  const word = (key) => {
    const text = tFor(`export.docx.footer.${key}`, footerLang);
    return text && text !== `export.docx.footer.${key}` ? text : FOOTER_FALLBACK[key];
  };
  runs.push(runXml(`${word('page')} `, { color: MUTED, size: 16, font: BODY_FONT, raw: true }));
  runs.push(fieldRunsXml('PAGE', rPr));
  runs.push(runXml(` ${word('of')} `, { color: MUTED, size: 16, font: BODY_FONT, raw: true }));
  runs.push(fieldRunsXml('NUMPAGES', rPr));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:p><w:pPr><w:jc w:val="right"/></w:pPr>${runs.join('')}</w:p>
</w:ftr>`;
}

/**
 * The fixed nine XML parts of the .docx package, PLUS one binary part per
 * embedded image (the cover logo). Image embedding also augments the
 * content-types (a png Default) and the document rels (one image relationship).
 * @param {ReturnType<typeof createDoc>} doc
 * @param {{now?:Date}} [opts]
 * @returns {Array<{path:string,data:string|Uint8Array}>}
 */
export function docxParts(doc, opts = {}) {
  const lang = doc?.meta?.lang === 'de' || doc?.meta?.lang === 'en' ? doc.meta.lang : 'en';
  renderLang = lang;
  const media = Array.isArray(doc?.media) ? doc.media : [];
  const contentTypes = media.length
    ? CONTENT_TYPES_XML.replace(
        '  <Default Extension="xml" ContentType="application/xml"/>',
        '  <Default Extension="xml" ContentType="application/xml"/>\n  <Default Extension="png" ContentType="image/png"/>',
      )
    : CONTENT_TYPES_XML;
  const documentRels = media.length
    ? DOCUMENT_RELS_XML.replace(
        '</Relationships>',
        media
          .map(
            (m) =>
              `  <Relationship Id="${m.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.path.replace(/^word\//, '')}"/>`,
          )
          .join('\n') + '\n</Relationships>',
      )
    : DOCUMENT_RELS_XML;
  const parts = [
    { path: '[Content_Types].xml', data: contentTypes },
    { path: '_rels/.rels', data: PACKAGE_RELS_XML },
    { path: 'word/document.xml', data: bodyXml(doc) },
    { path: 'word/_rels/document.xml.rels', data: documentRels },
    { path: 'word/styles.xml', data: stylesXml(lang) },
    { path: 'word/settings.xml', data: SETTINGS_XML },
    { path: 'word/footer1.xml', data: footerXml(doc?.meta?.footerText || '') },
    {
      path: 'docProps/core.xml',
      data: corePropertiesXml({ ...(doc?.meta?.coreProps || {}), now: opts.now }),
    },
    { path: 'docProps/app.xml', data: appPropertiesXml() },
  ];
  for (const m of media) parts.push({ path: m.path, data: m.bytes });
  return parts;
}

/**
 * Serialize the document to a STORED .docx ZIP.
 * Deterministic for a fixed `opts.now` (Date) + fixed TZ. An Invalid Date does
 * NOT throw - core props fall back to a fixed epoch, and the ZIP DOS time is
 * left to zip-store's own default.
 * @param {ReturnType<typeof createDoc>} doc
 * @param {{now?:Date}} [opts]
 * @returns {Uint8Array}
 */
export function writeDocxBytes(doc, opts = {}) {
  const parts = docxParts(doc, opts).map((p) => ({ path: p.path, data: p.data }));
  const now = opts.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now : undefined;
  return zipStored(parts, { now });
}

export const DOCX_MIME_TYPE = DOCX_MIME;
// Exported as a first-class, pure utility: orchestrators that build run text
// outside this module can pre-clean with the SAME strict policy, and the unit
// gate asserts the surrogate/control stripping directly.
export { cleanXmlText };
