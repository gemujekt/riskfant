/**
 * Sheets of the chapters about decisions, evidence, threat chains, release and reviews
 * (export/report-chapters.js): the rows of the reports, one sheet per chapter. A table whose columns
 * differ from the one above it gets a sheet of its own, so every sheet can be filtered.
 */

import { exportSheetName } from '../tabular-text.js';
import { XLSX_STYLE, cell, emptyRow, row, sheetFromRows, xlsxColName } from './workbook-builder.js';

/** Tables with a sheet of their own: chapter → table → id of the sheet name. */
const OWN_SHEETS = { chains: { relations: 'chainRelations' } };
/** Characters of a column per percent of its width in the report. */
const CHARS_PER_PERCENT = 1.6;
const LINE_HEIGHT = 15;

const INTEGER = /^(0|[1-9]\d{0,8})$/;
/** Rows of a table; a column that holds whole numbers only is written as numbers, so it sorts as such. */
const rowsOf = ({ columns, rows }) => {
  const numeric = columns.map((_, i) => rows.every((values) => INTEGER.test(values[i])));
  return rows.map((values) => values.map((value, i) => (numeric[i] ? Number(value) : value)));
};
const widthOf = (column) => Math.max(10, Math.round(column.width * CHARS_PER_PERCENT));

/** @param {{ title: string, lead?: string[], facts?: object[], tables: object[] }} content */
function chapterSheet(XLSX, { title, lead = [], facts = [], tables }) {
  const cols = tables.reduce(
    (widths, table) => {
      table.columns.forEach((column, i) => {
        widths[i] = Math.max(widths[i] || 0, widthOf(column));
      });
      return widths;
    },
    facts.length ? [30, 60] : [],
  );
  const total = cols.reduce((sum, width) => sum + width, 0);
  const rows = [];
  const heights = [];
  const merges = [];
  const add = (cells, height = 0) => {
    rows.push([...cells, ...emptyRow(cols.length - cells.length)]);
    heights.push(height ? { hpt: height } : {});
  };
  // A merged cell does not grow with its text in a spreadsheet program, so its height is set here.
  const line = (text, style, height) => {
    add([cell(text, style)], height);
    if (cols.length > 1)
      merges.push(`A${rows.length}:${xlsxColName(cols.length - 1)}${rows.length}`);
  };

  line(title, XLSX_STYLE.title, 26);
  for (const text of lead)
    line(text, XLSX_STYLE.wrap, LINE_HEIGHT * Math.ceil((text.length * 1.1) / total) + 4);
  for (const { label, value } of facts)
    add([cell(label, XLSX_STYLE.key), cell(value, XLSX_STYLE.wrap)]);

  let filter = '';
  tables.forEach((table, i) => {
    if (i || facts.length) add([]);
    if (table.title) line(table.title, XLSX_STYLE.section, 22);
    add(row(table.columns.map((column) => column.label), XLSX_STYLE.header), 34);
    const header = rows.length;
    for (const values of rowsOf(table)) add(row(values, XLSX_STYLE.wrap));
    if (!filter) filter = `A${header}:${xlsxColName(table.columns.length - 1)}${rows.length}`;
  });
  return sheetFromRows(XLSX, rows, {
    cols,
    rows: heights,
    merges,
    // The header of the table stays in view; below facts only the title does.
    freeze: { ySplit: facts.length || !filter ? 1 : Number(filter.match(/\d+/)[0]) },
    autofilter: filter,
  });
}

/**
 * @param {object} XLSX
 * @param {object} workbook
 * @param {import('../report-chapters.js').ReportChapter[]} chapters chapters to write, in their order
 * @param {'de'|'en'} lang
 */
export function appendChapterSheets(XLSX, workbook, chapters, lang) {
  for (const chapter of chapters) {
    const [first, ...others] = chapter.tables;
    const own = OWN_SHEETS[chapter.id] || {};
    const further = others.filter((table) => own[table.id]);
    XLSX.utils.book_append_sheet(
      workbook,
      chapterSheet(XLSX, {
        ...chapter,
        tables: [first, ...others.filter((table) => !own[table.id])].filter(Boolean),
      }),
      chapter.title,
    );
    for (const table of further)
      XLSX.utils.book_append_sheet(
        workbook,
        chapterSheet(XLSX, { title: table.title, tables: [{ ...table, title: '' }] }),
        exportSheetName(own[table.id], lang),
      );
  }
}
