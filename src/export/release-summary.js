/**
 * @file export/release-summary.js
 * What the reports say about the decisions on residual risks and the release of the system: a short
 * statement that agrees with the release note, never the entries themselves. The interface knows the
 * rules (src/oversight/) and registers the reader; without one the reports know of no decisions.
 * @module export/release-summary
 */

import { tFor } from '../core/i18n.js';
import { formatExportDay } from './export-text-rules.js';

let read = () => null;

/**
 * @param {(() => ReleaseSummary|null)|null} reader
 * @typedef {object} ReleaseSummary
 * @property {{ total: number, open: number }} decisions high and critical residual risks
 * @property {string[]} failedReductions keys of threats whose reduction rests on a measure without effect
 * @property {{ status: string, type: string, decidedBy: string, role: string, decidedAt: string, nextReview: string }|null} release
 *   `status`: releaseStatus() of src/oversight/release.js, or 'barred' for a system classified as a
 *   prohibited practice since; `nextReview` only while the release is valid
 */
export function registerReleaseSummary(reader) {
  read = typeof reader === 'function' ? reader : () => null;
}
export const releaseSummary = () => read() || null;

/** How many high and critical residual risks have a valid decision. */
export const decidedCount = (summary) =>
  summary ? summary.decisions.total - summary.decisions.open : 0;

/** "High and critical residual risks: 6, of which 5 decided and 1 open."; '' without any decision. */
export function decisionsText(summary, lang) {
  const decided = decidedCount(summary);
  if (!decided) return '';
  const { total, open } = summary.decisions;
  return tFor('export.release.decisions', lang, { total, decided, open });
}

/**
 * The recorded release as sentences: decision, date, person, next review or what has happened to the
 * release since, and where the details are. '' without a release.
 * @param {string} [details] sentence about the place of the details, by default the release note
 */
export function releaseText(summary, lang, details = tFor('export.release.note', lang)) {
  const r = summary?.release;
  if (!r) return '';
  const date = (value) => formatExportDay(value, lang);
  const outdated = ['changed', 'due', 'barred'].includes(r.status);
  return [
    tFor('export.release.recorded', lang, {
      decision: tFor(`export.release.type.${r.type}`, lang),
      date: date(r.decidedAt),
      by: [r.decidedBy, r.role].filter(Boolean).join(', '),
    }),
    outdated
      ? tFor(`export.release.${r.status}`, lang)
      : r.nextReview && tFor('export.release.nextReview', lang, { date: date(r.nextReview) }),
    details,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Label and text of the release for tables of a report; [] without a release. */
export function releaseRows(lang, details) {
  const text = releaseText(releaseSummary(), lang, details);
  return text ? [[tFor('export.release.label', lang), text]] : [];
}
