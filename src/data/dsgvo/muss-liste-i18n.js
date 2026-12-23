// Report and UI localization of the Muss-Liste. Deliberately separate from
// muss-liste.js: the catalogue itself stays importable headless and must not
// pull in package or browser dependencies; tFor depends via core/i18n.js on
// utils/sanitize.js (dompurify).
import { tFor } from '../../core/i18n.js';
import { MUSS_LISTE } from './muss-liste.js';

/**
 * Resolve the report-language title of a Muss-Liste entry.
 *
 * Single source of truth for "which title text does a Muss-Liste match show",
 * used by the on-screen banner (steps/dsfa-presentation.js), the PDF export
 * (export/pdf/report-shared.js localizedDpiaExplanation) and the CSV/XLSX
 * exports. Without this helper, `dpia.mussListe` returned by
 * determineDpiaStatus() (packages/domain-core, read-only from here) carries
 * only the entry `id` and the German default `title`, so each caller would
 * look the entry back up ad hoc and duplicate the titleKey-with-fallback
 * logic - near-identical copies that could drift.
 *
 * @param {object|string|null|undefined} entryOrId - a MUSS_LISTE entry object,
 *   a `dpia.mussListe`-shaped object with at least `{ id, title }`, or a bare
 *   entry id string.
 * @param {string} [lang] - target language ('de'|'en'). Passed straight
 *   through to `tFor()` (core/i18n.js), which falls back to its own default
 *   language when omitted or unsupported - NOT the live UI language. Callers
 *   that need the current UI language must pass `getCurrentLanguage()`
 *   explicitly (see dsfa-presentation.js for the on-screen banner).
 * @returns {string} localized title, or '' if the entry cannot be resolved.
 */
export function resolveMussListeTitle(entryOrId, lang) {
  if (!entryOrId) return '';
  const id = typeof entryOrId === 'string' ? entryOrId : entryOrId.id;
  const fallbackTitle = typeof entryOrId === 'string' ? '' : entryOrId.title || '';
  const catalogEntry = MUSS_LISTE.find((item) => item.id === id);
  if (!catalogEntry?.titleKey) return fallbackTitle;
  return tFor(catalogEntry.titleKey, lang) || fallbackTitle;
}

/**
 * Return a report-language citation for a DSK must-list entry. The catalog
 * keeps a German human-readable fallback for headless compatibility; screen
 * and export surfaces must not leak that fallback into English reports.
 */
export function resolveMussListeCitation(entryOrId, lang = 'de') {
  if (!entryOrId) return '';
  const id = typeof entryOrId === 'string' ? entryOrId : entryOrId.id;
  const catalogEntry = MUSS_LISTE.find((item) => item.id === id);
  const listNo =
    catalogEntry?.listNo ?? (typeof entryOrId === 'object' ? entryOrId.listNo : undefined);
  if (!Number.isInteger(Number(listNo))) {
    return typeof entryOrId === 'object' ? entryOrId.citation || '' : '';
  }
  return String(lang || 'de')
    .toLowerCase()
    .startsWith('en')
    ? `Art. 35(4) GDPR in conjunction with DSK must-list (non-public sector), No. ${listNo}`
    : `Art. 35 Abs. 4 DSGVO i. V. m. DSK-Muss-Liste (nichtöffentlicher Bereich), Nr. ${listNo}`;
}

/** Normalize the single-match form and the multi-match form into one list. */
export function resolveMussListeMatches(dpia = {}) {
  const matches = Array.isArray(dpia?.mussListeMatches)
    ? dpia.mussListeMatches
    : Array.isArray(dpia?.mussListe?.matches)
      ? dpia.mussListe.matches
      : dpia?.mussListe
        ? [dpia.mussListe]
        : [];
  const seen = new Set();
  return matches.filter((entry) => {
    const id = String(entry?.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
