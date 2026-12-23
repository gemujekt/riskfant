/**
 * @file The DPIA verdict in a report language, shared by every export format.
 * @module src/export/gdpr-dsfa-verdict
 *
 * The verdict states the obligation ("DSFA erforderlich") and, once the DPIA is in place, that it
 * is settled ("erforderlich und vorhanden"). PDF, Word, XLSX and CSV take label, short value and
 * reasoning from here; both interfaces and the DPIA block of the EU AI Act Check take the same
 * rule and keys through dsfaBannerModel (steps/dsfa-presentation.js), so every surface states the
 * same verdict for the same assessment. The rule itself lives in export/gdpr-findings.js
 * (gdprDsfaVerdictKeys).
 *
 * Machine-readable fields (dpia.status in JSON, OSCAL) stay unchanged; only
 * the human-readable wording follows this module.
 */

import { tFor } from '../core/i18n.js';
import { dpiaStatusLabelFor, localizedDpiaExplanationFor } from './pdf/report-shared.js';
import {
  GDPR_DSFA_IN_PLACE_SHORT_KEY,
  gdprDsfaInPlaceExplanation,
  gdprDsfaVerdictKeys,
} from './gdpr-findings.js';

/**
 * @param {object|null} dpia breakdown.dpia
 * @param {Record<string, any>} answers flat, migrated GDPR answers
 * @param {string} lang report language
 * @param {{statusLabel?: (status:string, lang:string)=>string}} [options] label of the obligation
 *   when the DPIA is not in place (default: the PDF wording, dpiaStatusLabelFor)
 * @returns {{status:string, inPlace:boolean, label:string, short:string, explanation:string}}
 */
export function gdprDsfaVerdictFor(dpia, answers, lang, options = {}) {
  const status = dpia?.status || 'not-required';
  const statusLabel =
    typeof options.statusLabel === 'function' ? options.statusLabel : dpiaStatusLabelFor;
  const tx = (key) => {
    const value = key ? tFor(key, lang) : '';
    return value && value !== key ? value : '';
  };
  const reason = localizedDpiaExplanationFor(dpia || {}, lang);
  const keys = gdprDsfaVerdictKeys(status, answers);
  const inPlaceLabel = keys.inPlace ? tx(keys.labelKey) : '';
  if (!inPlaceLabel) {
    return {
      status,
      inPlace: false,
      label: statusLabel(status, lang),
      short: '',
      explanation: reason,
    };
  }
  return {
    status,
    inPlace: true,
    label: inPlaceLabel,
    short: tx(GDPR_DSFA_IN_PLACE_SHORT_KEY),
    explanation: gdprDsfaInPlaceExplanation(reason, tx),
  };
}
