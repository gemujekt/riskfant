/**
 * @file export/docx-report-blocks.js
 * Building blocks of the Word reports on top of the builder in docx-lite.js: notes, tables and
 * label/value tables that leave out what holds nothing, and the writer for the shared chapters of
 * export/report-chapters.js.
 * @module export/docx-report-blocks
 */

// Table header of the PDF reports: light accent tint with dark bold text.
const TABLE_HEADER_FILL = 'F3E2DB';
export const KEY_FILL = 'F1F5F9';
export const INK = '1A1A18';
export const MUTED = '6E6E6E';

/** Header cells with the fill and the text colour of the PDF tables. */
export const headerCells = (labels) =>
  labels.map((text) => ({ text, fill: TABLE_HEADER_FILL, color: INK, bold: true }));

const textOf = (cell) => String((cell && typeof cell === 'object' ? cell.text : cell) ?? '').trim();

/**
 * Table with the columns that hold something in at least one row.
 * @param {object} doc builder of docx-lite.js
 * @param {{ label: string, width: number }[]} columns `width` as a share of the page width
 * @param {(string|object)[][]} rows
 */
export function writeTable(doc, columns, rows) {
  if (!rows.length) return;
  const kept = columns.map((_, i) => i).filter((i) => rows.some((row) => textOf(row[i])));
  doc.table({
    headers: headerCells(kept.map((i) => columns[i].label)),
    rows: rows.map((row) => kept.map((i) => row[i] ?? '')),
    widths: kept.map((i) => columns[i].width * 100),
  });
}

/** Label/value table of the rows with a value. */
export const writeFacts = (doc, rows) => doc.keyValue(rows.filter(([, value]) => textOf(value)));

/** Paragraph in body text; `muted` for explanations next to a table. */
export function writeText(doc, text, { muted = false, bold = false, color, ...options } = {}) {
  if (!textOf(text)) return;
  doc.paragraph(
    [{ text, bold, color: color || (muted ? MUTED : INK), size: muted ? 16 : 18 }],
    options,
  );
}

/** One chapter of export/report-chapters.js below its heading. */
export function writeReportChapter(doc, { lead, facts, tables }) {
  for (const sentence of lead) writeText(doc, sentence);
  if (facts.length)
    writeFacts(
      doc,
      facts.map(({ label, value }) => [label, value]),
    );
  for (const { title, columns, rows } of tables) {
    if (title) doc.heading(title, 3);
    writeTable(doc, columns, rows);
  }
}
