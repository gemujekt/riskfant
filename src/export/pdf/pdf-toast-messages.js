/**
 * @file export/pdf/pdf-toast-messages.js
 * @module export/pdf/pdf-toast-messages
 *
 * Toast texts of the PDF report exports.
 *
 * Toasts follow the UI language (t()), not the chosen report language: a user
 * with an English UI who exports a German report must still be able to read
 * the confirmation. The report language is named in the success message.
 */

import { t } from '../../core/i18n.js';
import { classifyExportFailure, exportFailureMessage } from '../export-failure-message.js';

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

/**
 * Success message after the PDF download was handed to the browser.
 *
 * @param {string} locale  report language ('de' | 'en')
 * @returns {string}
 */
export function pdfReadyMessage(locale) {
  const language =
    locale === 'en'
      ? translate('pdf.v2.toast.languageEn', 'English')
      : translate('pdf.v2.toast.languageDe', 'German');
  return translate('pdf.v2.generated', 'PDF report ({language}) is ready for download.', {
    language,
  });
}

/**
 * Warning after a PDF export whose assessment data contained characters the
 * PDF standard font cannot show. The report keeps the standard font; the
 * replacement note in the document information is easy to miss, so the user
 * is told at export time where the original text is kept. Empty string when
 * nothing was replaced.
 *
 * @param {{replaced?: number}|null|undefined} glyphStats
 * @returns {string}
 */
export function pdfGlyphReplacementNotice(glyphStats) {
  const count = Number(glyphStats?.replaced || 0);
  if (!(count > 0)) return '';
  return translate(
    'pdf.v2.toast.glyphsReplaced',
    '{count} characters (for example Japanese script or emoji) cannot be shown in the PDF standard font and were replaced. The Word, Excel and JSON exports keep the original text.',
    { count },
  );
}

/**
 * Failure message of a PDF generator. A failed save before the export gets
 * the shared freshness sentence; a rendering failure after a confirmed save
 * tells the user that the entries are saved.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function pdfFailureMessage(error) {
  if (classifyExportFailure(error) !== 'generic') return exportFailureMessage('pdf', error);
  return translate(
    'pdf.v2.exportFailed',
    'The PDF report could not be created. Your entries are saved; please try again.',
  );
}

/**
 * Failure message before rendering started (state save, measure snapshot).
 *
 * @param {unknown} error
 * @returns {string}
 */
export function pdfPreparationFailureMessage(error) {
  const failure = classifyExportFailure(error);
  if (failure === 'measures') {
    return translate(
      'pdf.v2.toast.measuresUnavailable',
      'The PDF report was not created: the measures could not be loaded completely. Please try again.',
    );
  }
  if (failure === 'freshness') {
    return translate(
      'pdf.v2.toast.notSaved',
      'The PDF report was not created because the current state could not be saved first. Follow the storage notice if one is shown, and try again.',
    );
  }
  return exportFailureMessage('pdf', error);
}
