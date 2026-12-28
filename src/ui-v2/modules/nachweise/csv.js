// CSV of the measures register: cells that no spreadsheet reads as a formula, and the columns of the
// evidence. Pure functions; labels and date format come from the caller.
import { currentEvidence } from '../../../oversight/evidence.js';
import { confirmedWithoutEvidence } from './rules.js';

// Also behind leading white space and as full-width characters: some spreadsheets read both as a formula.
const FORMULA = /^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r\n]/;

/** One cell, protected against formulas and quoted where the separator requires it. */
export function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (FORMULA.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** The file: byte order mark, semicolons, Windows line ends (German and English spreadsheets). */
export const csvText = (rows) =>
  `\ufeff${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;

export const CSV_KEYS = Object.freeze([
  'state',
  'method',
  'checkedBy',
  'checkedAt',
  'validUntil',
  'reference',
  'fileName',
  'sha256',
  'note',
]);

/** Evidence columns of a measure in a state: `label(key)` translates, `date(value)` formats a calendar date. */
export function evidenceCells(block, measure, { state, label, date }) {
  const e = currentEvidence(block, measure.id);
  if (confirmedWithoutEvidence(block, measure)) {
    const v = measure.verification || {};
    return [
      label(state === 'effective' ? 'csv.unrecorded' : `state.${state}`),
      v.method || '',
      v.verifiedBy || '',
      date(v.verifiedAt || ''),
      ...['', '', '', '', ''],
    ];
  }
  return [
    state === 'inactive' ? '' : label(`state.${state}`),
    ...(e
      ? [
          label(`method.${e.method}`),
          e.checkedBy,
          date(e.checkedAt),
          date(e.validUntil),
          e.reference,
          e.fileName,
          e.sha256,
          e.note,
        ]
      : ['', '', '', '', '', '', '', '']),
  ];
}
