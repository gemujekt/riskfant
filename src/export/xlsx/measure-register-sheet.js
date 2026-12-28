/** Shared XLSX rendering for module-scoped canonical measures. */

import {
  buildMeasureRegisterMatrix,
  buildMeasureScopeMetadataRows,
  measureReportText,
} from '../measure-report-tabular.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from '../measure-public-projection.js';
import { XLSX_STYLE, cell, row, emptyRow, xlsxColName, sheetFromRows } from './workbook-builder.js';
import { exportSheetName } from '../tabular-text.js';

function localized(lang, de, en) {
  return lang === 'en' ? en : de;
}

function dataSheet(XLSX, title, headers, dataRows, widths, lang) {
  const rows = [
    [cell(title, XLSX_STYLE.title), ...emptyRow(Math.max(headers.length - 1, 0))],
    row(headers, XLSX_STYLE.header),
  ];
  for (const values of dataRows) rows.push(row(values, XLSX_STYLE.wrap));
  if (!dataRows.length) {
    rows.push([
      cell(
        measureReportText(
          'export.measures.noDetailRows',
          lang,
          localized(lang, 'Keine Einträge vorhanden.', 'No entries available.'),
        ),
        XLSX_STYLE.warning,
      ),
      ...emptyRow(Math.max(headers.length - 1, 0)),
    ]);
  }
  const lastCol = xlsxColName(Math.max(headers.length - 1, 0));
  return sheetFromRows(XLSX, rows, {
    cols: widths,
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 28 : idx === 1 ? 34 : 28 })),
    merges: [`A1:${lastCol}1`],
    freeze: { xSplit: 1, ySplit: 2 },
    autofilter: `A2:${lastCol}${rows.length}`,
  });
}

export function buildModuleMeasuresRegisterSheet(
  XLSX,
  report,
  { module, lang = 'de', public: publicMode = false } = {},
) {
  const effectivePublic = resolvePublicMeasureDisclosure({ public: publicMode });
  const matrix = buildMeasureRegisterMatrix(report, { module, lang, public: effectivePublic });
  const rows = [
    [cell(matrix.title, XLSX_STYLE.title), ...emptyRow(matrix.headers.length - 1)],
    row(matrix.headers, XLSX_STYLE.header),
    ...matrix.rows.map((values) => row(values, XLSX_STYLE.wrap)),
  ];
  if (!matrix.rows.length) {
    rows.push([cell(matrix.emptyText, XLSX_STYLE.warning), ...emptyRow(matrix.headers.length - 1)]);
  }
  const lastCol = xlsxColName(Math.max(matrix.headers.length - 1, 0));
  return sheetFromRows(XLSX, rows, {
    cols: matrix.columns.map(([, , width]) => width),
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 28 : idx === 1 ? 36 : 34 })),
    merges: [`A1:${lastCol}1`],
    freeze: { xSplit: 2, ySplit: 2 },
    autofilter: `A2:${lastCol}${rows.length}`,
  });
}

/** Sheet of the measures without a link; the workbook has none when every measure is linked. */
export function appendUnlinkedMeasureSheet(
  XLSX,
  workbook,
  report,
  { lang = 'de', public: publicMode = false } = {},
) {
  if (!report?.items?.length) return;
  XLSX.utils.book_append_sheet(
    workbook,
    buildModuleMeasuresRegisterSheet(XLSX, report, { lang, public: publicMode }),
    exportSheetName('unlinkedMeasures', lang),
  );
}

/** Sheets of the measures of a check; the workbook has none without a measure. */
export function appendModuleMeasureSheets(
  XLSX,
  workbook,
  report,
  { module, lang = 'de', measureSnapshot = null, public: publicMode = false } = {},
) {
  const effectivePublic = resolvePublicMeasureDisclosure({ public: publicMode });
  const disclosureReport = projectMeasureReportForDisclosure(report, { public: effectivePublic });
  if (!disclosureReport.items.length) return;
  const metadata = buildMeasureScopeMetadataRows(disclosureReport, {
    module,
    lang,
    measureSnapshot,
    public: effectivePublic,
  });
  XLSX.utils.book_append_sheet(
    workbook,
    dataSheet(
      XLSX,
      metadata[0][0],
      [localized(lang, 'Feld', 'Field'), localized(lang, 'Wert', 'Value')],
      metadata.slice(1),
      [34, 100],
      lang,
    ),
    exportSheetName('measureScope', lang),
  );

  XLSX.utils.book_append_sheet(
    workbook,
    buildModuleMeasuresRegisterSheet(XLSX, disclosureReport, {
      module,
      lang,
      public: effectivePublic,
    }),
    exportSheetName('measuresRegister', lang),
  );
}
