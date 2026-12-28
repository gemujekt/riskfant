/**
 * @file export/report-chapters.js
 * Chapters of the reports about decisions, evidence, threat chains, release and reviews. The interface
 * knows the rules and the names and registers the reader; every format writes the same chapters from
 * the same rows. A part of the application that was not used has no chapter.
 * @module export/report-chapters
 */

let read = () => [];

/**
 * @typedef {object} ReportChapter
 * @property {'decisions'|'evidence'|'chains'|'release'|'review'} id
 * @property {string} title
 * @property {string[]} lead sentences before the tables
 * @property {{ label: string, value: string }[]} facts
 * @property {{ id: string, title: string, columns: { id: string, label: string, width: number }[],
 *   rows: string[][] }[]} tables `width` in percent; a cell is plain text, "\n" separates its lines
 *
 * @param {((lang: 'de'|'en') => ReportChapter[])|null} reader
 */
export function registerReportChapters(reader) {
  read = typeof reader === 'function' ? reader : () => [];
}

/** The chapters with content in the report language, in the order of the report. */
export const reportChapters = (lang) => read(lang === 'en' ? 'en' : 'de') || [];

/** A chapter as rows for a CSV file: its title, then every table with its header; [] without content. */
export function chapterRows(id, lang) {
  const chapter = reportChapters(lang).find((x) => x.id === id);
  if (!chapter) return [];
  return [
    [chapter.title],
    ...chapter.tables.flatMap((table) => [
      ...(table.title ? [[], [table.title]] : []),
      table.columns.map((column) => column.label),
      ...table.rows,
    ]),
  ];
}
