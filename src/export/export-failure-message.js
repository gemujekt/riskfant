/**
 * @file export/export-failure-message.js
 * @module export/export-failure-message
 *
 * Shared user-facing messages for failed exports.
 *
 * Instead of appending the raw `error.message` to a toast (e.g. "Excel error:
 * Export freshness could not be confirmed: flush-not-confirmed"), this helper
 * recognizes the known failure classes and returns a localized
 * sentence that states what failed, the data situation ("no file was created")
 * and the next step. The raw error always stays in the console.
 *
 * Known classes:
 *   - ExportFreshnessError (flushExportState could not confirm the save)
 *   - MeasureExportSnapshotError (measures could not be loaded completely)
 *   - module state JSON size limit (assertModuleStateJsonExportSize)
 */

import { t } from '../core/i18n.js';

function translate(key, fallback, params = {}) {
  try {
    const value = t(key, params);
    if (value && value !== key) return value;
  } catch {
    /* i18n not ready yet: use the fallback */
  }
  return String(fallback).replace(/\{(\w+)\}/g, (match, name) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}

/** Fallbacks for the generic per-kind sentence (English, like the other modules). */
const KIND_FALLBACKS = Object.freeze({
  excel: 'The Excel file could not be created. No file was created. Please try again.',
  csv: 'The CSV file could not be created. No file was created. Please try again.',
  json: 'The JSON file could not be created. No file was created. Please try again.',
  pdf: 'The PDF report was not created. Please try again.',
  action: 'The action could not be completed. Please try again.',
});

/**
 * Classify a caught export error.
 *
 * @param {unknown} error
 * @returns {'freshness'|'measures'|'tooLarge'|'generic'}
 */
export function classifyExportFailure(error) {
  const seen = new Set();
  let current = error;
  // Follow `cause` chains: wrappers keep the original error as cause.
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const name = String(current.name || '');
    const message = String(current.message || '');
    const code = String(current.code || '');
    if (name === 'ExportFreshnessError' || /flush-not-confirmed|flush-threw/.test(message)) {
      return 'freshness';
    }
    if (name === 'MeasureExportSnapshotError') return 'measures';
    if (code.startsWith('module-state-json-')) return 'tooLarge';
    current = current.cause;
  }
  return 'generic';
}

/**
 * Localized message for a failed export.
 *
 * @param {keyof typeof KIND_FALLBACKS} kind  export kind for the generic sentence
 * @param {unknown} error                     the caught error
 * @returns {string}
 */
export function exportFailureMessage(kind, error) {
  const failure = classifyExportFailure(error);
  if (failure === 'freshness') {
    return translate(
      'export.failure.freshness',
      'The current state could not be saved before the export, so no file was created. Follow the storage notice if one is shown, and try again.',
    );
  }
  if (failure === 'measures') {
    return translate(
      'export.failure.measures',
      'The measures could not be loaded completely, so no file was created. Please try again.',
    );
  }
  if (failure === 'tooLarge') {
    return translate(
      'export.failure.tooLarge',
      'The file would be too large to be imported again, so no file was created. Shorten extensive free texts and try again.',
    );
  }
  const safeKind = Object.prototype.hasOwnProperty.call(KIND_FALLBACKS, kind) ? kind : 'action';
  return translate(`export.failure.${safeKind}`, KIND_FALLBACKS[safeKind]);
}
