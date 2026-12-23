import { colWidths } from '../utils.js';

export const XLSX_STYLE = Object.freeze({
  normal: 0,
  title: 1,
  section: 2,
  header: 3,
  key: 4,
  wrap: 5,
  low: 6,
  medium: 7,
  high: 8,
  critical: 9,
  notRelevant: 10,
  open: 11,
  number: 12,
  warning: 13,
});

export function cell(value, cellStyle = XLSX_STYLE.normal) {
  return { v: value ?? '', s: cellStyle };
}

export function row(values, cellStyle = XLSX_STYLE.normal) {
  return values.map(value => cell(value, cellStyle));
}

export function emptyRow(cols = 1) {
  return Array.from({ length: cols }, () => '');
}

export function xlsxColName(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function sheetFromRows(XLSX, rows, options = {}) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (options.cols) ws['!cols'] = colWidths(options.cols);
  if (options.rows) ws['!rows'] = options.rows;
  if (options.merges) ws['!merges'] = options.merges;
  if (options.freeze) ws['!freeze'] = options.freeze;
  if (options.autofilter) ws['!autofilter'] = { ref: options.autofilter };
  return ws;
}
