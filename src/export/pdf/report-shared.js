/**
 * @file export/pdf/report-shared.js
 * Shared PDF layout engine, report config, and cross-report helpers.
 *
 * This module owns the
 * infrastructure used by ALL THREE report generators (GDPR, EU AI Act,
 * Analysis/Threat-Risk):
 *
 * - The two module-level closures every report generator reads through:
 *     `_pdfLangCtx` / `tPdf()`   - bilingual PDF language context
 *     `_pdfNowCtx`  / `pdfNow()` - pinned "now" for byte-stable evidence PDFs
 *   These MUST remain true module singletons in a single file. Do NOT copy
 *   them into the report modules (./v3/, report-*-v2.js) - the
 *   evidence-bundle path (export/evidence-bundle-build.js) relies on
 *   setting _pdfNowCtx/_pdfLangCtx here and having every report generator
 *   observe the exact same in-memory value.
 * - Generic PDF utility helpers (getLogoSvg, parseSvgDimensions, svgToPng,
 *   localizedDpiaExplanation, dpiaStatusLabel - the five symbols pdf-report.js
 *   re-exports verbatim from this module).
 * - Layout engine: buildReportConfig(), drawCoverPage()'s shared header,
 *   drawLegalNoticePage(), drawRunningHeader/Footer(),
 *   ensureSpace()/addPdfContentPage() pagination helpers, jsPDF/autoTable
 *   lazy loader.
 *
 * See the export/pdf-report.js header comment for the symbols it re-exports
 * from this module.
 *
 * @module export/pdf/report-shared
 */

import { sealedExportText, formatExportDateTime, setExportTextLanguage } from '../export-text-rules.js';
import { getCurrentLanguage, t, tFor } from '../../core/i18n.js';
import {
  displayDeploymentPhase,
  displaySystemType,
  displayUserGroup,
  readSystemData,
} from '../../core/system-data.js';
import { localizeDsgvoArticleRef } from '../../data/dsgvo/article-ref-i18n.js';
import {
  resolveMussListeCitation,
  resolveMussListeMatches,
  resolveMussListeTitle,
} from '../../data/dsgvo/muss-liste-i18n.js';
import {
  ART35_HARD_TRIGGERS,
  WP248_DSFA_RECOMMEND,
  WP248_DSFA_THRESHOLD,
} from '../../data/dsgvo/wp248-criteria.js';
import { brand, brandName, brandPdfConfig, brandLogoPdfSvg } from '../../brand/brand-loader.js';
import { PDF_LOGO_IMAGE } from './svg-raster.js';
import { exportFileLabel } from '../export-file-names.js';
import { installPdfTextGuard, toPdfSafeText } from './pdf-text-safety.js';

export { parseSvgDimensions, svgToPng } from './svg-raster.js';

/**
 * Report version identifier for traceability.
 * Increment on structural changes to the report layout or content logic.
 * @type {string}
 */
export const REPORT_VERSION = '2.0.0';

// ============================================================================
// BILINGUAL PDF LANGUAGE CONTEXT
// ============================================================================

/**
 * Module-level language context for PDF generation.
 * When set to a language code ('de' or 'en'), all tPdf() calls inside
 * PDF generation functions will use that language instead of the current UI language.
 * Reset to null after each generation via try/finally.
 *
 * THIS IS A TRUE MODULE SINGLETON shared by all report modules via the
 * exported get/set helpers below. Do not
 * duplicate this state anywhere else.
 *
 * @type {string|null}
 * @private
 */
let _pdfLangCtx = null;

/** @returns {string|null} The currently active PDF language context, if any. */
export function getPdfLangCtx() {
  return _pdfLangCtx;
}

/** @param {string|null} lang - Language code ('de'|'en') or null to clear. */
export function setPdfLangCtx(lang) {
  _pdfLangCtx = lang;
  // The PDF text guard applies the export text rules (dates in words, "bis"
  // ranges) in the report language, not in the interface language.
  setExportTextLanguage(lang);
}

/**
 * PDF-scoped "now" context. When a Date is set, every report date read flows
 * through it instead of the wall clock, so a report renders byte-stably for a
 * pinned timestamp (used by the deterministic evidence-bundle PDF path).
 * Null -> live wall clock (the normal interactive download path).
 *
 * THIS IS A TRUE MODULE SINGLETON - see _pdfLangCtx doc above for why it must
 * not be copied into the per-report-type modules.
 *
 * @type {Date|null}
 * @private
 */
let _pdfNowCtx = null;

/** @returns {Date|null} The currently pinned "now" context, if any. */
export function getPdfNowCtx() {
  return _pdfNowCtx;
}

/** @param {Date|null} now - Date to pin report timestamps to, or null to clear. */
export function setPdfNowCtx(now) {
  _pdfNowCtx = now;
}

/**
 * PDF-scoped assessment-version context (DOM-free). The ui-v2 interface has no version
 * elements in the DOM; it hands over the version label and the revision of its own document
 * here. Null (the default, never set by the other interface) keeps the DOM lookup.
 *
 * @type {{label: string|null, revision: number|null}|null}
 * @private
 */
let _pdfVersionCtx = null;

/** @param {{label?: string, revision?: number}|null} ctx - Version handover, or null to clear. */
export function setPdfVersionCtx(ctx) {
  _pdfVersionCtx =
    ctx && typeof ctx === 'object'
      ? {
          label: typeof ctx.label === 'string' && ctx.label.trim() ? ctx.label.trim() : null,
          revision: Number.isInteger(ctx.revision) && ctx.revision > 0 ? ctx.revision : null,
        }
      : null;
}

/** The effective "now" for report date rendering (pinned ctx or wall clock). */
export function pdfNow() {
  return _pdfNowCtx instanceof Date ? _pdfNowCtx : new Date();
}

/**
 * PDF-scoped translation function.
 * Uses tFor() with _pdfLangCtx when a language context is active,
 * otherwise falls back to the standard t() using the current UI language.
 *
 * @param {string} key - Translation key
 * @param {Object} [params={}] - Interpolation parameters
 * @returns {string} Translated string
 */
export function tPdf(key, params = {}) {
  return _pdfLangCtx ? tFor(key, _pdfLangCtx, params) : t(key, params);
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Get the configured PDF logo SVG.
 * @returns {string} SVG markup, or an empty string when no PDF logo is configured (the cover then has none)
 */
export function getLogoSvg() {
  return brandLogoPdfSvg() || '';
}

// ============================================================================
// LOCALE & FORMATTING HELPERS
// ============================================================================

export const LOCALE_MAP = { en: 'en-GB', de: 'de-DE' };

/**
 * Get current document language locale.
 * @returns {string} Language code (de, en, fr)
 */
export function getLocale() {
  // During bilingual PDF generation, use the active language context
  if (_pdfLangCtx) {
    return ['de', 'en'].includes(_pdfLangCtx) ? _pdfLangCtx : 'de';
  }
  const current = getCurrentLanguage?.();
  if (['de', 'en'].includes(current)) return current;
  const lang = document.documentElement.lang || 'de';
  const normalized = String(lang).slice(0, 2).toLowerCase();
  return ['de', 'en'].includes(normalized) ? normalized : 'de';
}

/**
 * Format current date per locale.
 * @param {string} locale - Language code
 * @returns {string} Formatted date
 */
export function localDateParts(date = pdfNow()) {
  const pad = (value) => String(value).padStart(2, '0');
  return {
    year: date.getFullYear(),
    month: pad(date.getMonth() + 1),
    day: pad(date.getDate()),
    hour: pad(date.getHours()),
    minute: pad(date.getMinutes()),
  };
}

export function formatIsoDate(date = pdfNow()) {
  const parts = localDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatIsoDateTime(date = pdfNow()) {
  const parts = localDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/**
 * Current date in words ("7. November 2026" / "7 November 2026"), the one
 * date style of the documents. useIsoDates keeps the stable ISO form
 * for byte-stable contexts; the PDF text guard still reads it in words.
 */
export function formatDate(locale, options = {}) {
  if (options?.useIsoDates === true) return formatIsoDate();
  return formatExportDateTime(pdfNow(), locale === 'en' ? 'en' : 'de', { time: false });
}

/**
 * Format current date and time per locale, in words with the time.
 * @param {string} locale - Language code
 * @returns {string} Formatted date and time
 */
export function formatDateTime(locale, options = {}) {
  if (options?.useIsoDates === true) return formatIsoDateTime();
  return formatExportDateTime(pdfNow(), locale === 'en' ? 'en' : 'de');
}

// ============================================================================
// UNIFIED DATA ACCESS HELPERS
// ============================================================================

/**
 * Normalise a free-text description for PDF table cells.
 * - Collapses consecutive whitespace / newlines into a single space.
 * - Trims leading / trailing whitespace.
 *
 * IMPORTANT: The description is a regulatorily critical field
 * ("System Description" / "Kurzbeschreibung"). It MUST be rendered in full
 * in every PDF report - it is not truncated, because auditors, DPOs
 * and compliance reviewers need the complete context, not a teaser.
 *
 * The optional `maxChars` parameter defaults to `Infinity` (no truncation).
 * Callers that genuinely need a compact preview elsewhere (e.g. a tooltip)
 * can opt in explicitly; the default renders the full text.
 *
 * Rendering note: downstream call sites pass the cleaned string to
 * jsPDF/autoTable, both of which wrap text at the configured cell width.
 * Multi-line layout is therefore handled by the renderer, not by truncation.
 *
 * @param {string} text - Raw description string
 * @param {number} [maxChars=Infinity] - Optional max character cap (off by default)
 * @returns {string} Cleaned description (full length unless maxChars set)
 */
export function normaliseDescription(text, maxChars = Infinity) {
  if (!text) return '';
  const cleaned = String(text)
    .replace(/(?<!\s)\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!Number.isFinite(maxChars) || cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars).trimEnd() + '…';
}

/**
 * Get merged system/project data from all available sources.
 * Priority is handled by core/system-data.js: project state first,
 * Step-1 DOM fallback second.
 *
 * @returns {Object} Merged project/system data
 */
export function getSystemData() {
  const system = readSystemData();
  const systemTypes = Array.isArray(system.systemTypes)
    ? system.systemTypes.map((type) => displaySystemType(type, tPdf) || type).filter(Boolean)
    : [];

  return {
    name: system.name || '–',
    owner: system.owner || '–',
    deploymentPhase: displayDeploymentPhase(system.deploymentPhase, tPdf) || '–',
    userGroup: displayUserGroup(system.userGroup, tPdf) || '–',
    systemTypes,
    description: system.description || '',
    appId: system.appId || '',
    grcRefId: system.grcRefId || '',
    industry: system.industry || '',
  };
}

// ============================================================================
// LABEL & TRANSLATION HELPERS
// ============================================================================

/**
 * Report-language-explicit DSFA reason explanation (shared with
 * the CSV/XLSX exports so all four export/screen surfaces render the exact
 * same wording for the same verdict reason, instead of each re-deriving it).
 * `localizedDpiaExplanation()` below is the UI-locale-bound convenience
 * wrapper used by the PDF call sites.
 *
 * @param {object} [dpia] - `breakdown.dpia` (see services/scoring.js)
 * @param {string} lang - explicit report language ('de'|'en')
 * @returns {string}
 */
export function localizedDpiaExplanationFor(dpia = {}, lang) {
  const article = localizeDsgvoArticleRef(dpia.article || '', lang);
  const criteriaCount = Array.isArray(dpia.criteria) ? dpia.criteria.length : 0;
  const wpScore = Number.isFinite(Number(dpia.wpScore)) ? Number(dpia.wpScore) : 0;
  const trigger = ART35_HARD_TRIGGERS.find((item) => item.id === dpia.trigger);
  const triggerDescription = trigger?.descriptionKey
    ? tFor(trigger.descriptionKey, lang) || trigger.description || ''
    : '';
  // The concrete Muss-Liste finding (list number + title) - mirrors
  // the on-screen banner (dsfa-presentation.js renderDsfaStatusBanner), which
  // uses the SAME shared catalog helper. The returned `dpia.mussListe` from
  // determineDpiaStatus() carries the entry `id` but not its `titleKey`
  // (packages/domain-core is read-only from here), so resolveMussListeTitle()
  // looks the entry back up in the source-of-truth catalog and is the single
  // place that owns this titleKey-with-fallback logic for screen + all export
  // surfaces (PDF/DOCX here, CSV/XLSX).
  const mussListeMatches = resolveMussListeMatches(dpia);
  const mussListeDetails = mussListeMatches
    .map((entry) => {
      const citation = resolveMussListeCitation(entry, lang);
      const title = resolveMussListeTitle(entry, lang);
      return [citation, title].filter(Boolean).join(': ');
    })
    .filter(Boolean);
  const mussListeSentence = mussListeDetails
    .map((detail) => (/[.!?]$/u.test(detail) ? detail : `${detail}.`))
    .join(' ');

  const fallbacks = {
    'art35-3-hard-trigger': _l(
      {
        de: `DSFA zwingend erforderlich gemäß ${article}: ${triggerDescription || trigger?.description || ''}`,
        en: `DPIA mandatory under ${article}: ${triggerDescription || trigger?.description || ''}`,
      },
      lang,
    ),
    'wp248-two-criteria': _l(
      {
        de: `Starke DSFA-Regelvermutung: ${criteriaCount} WP248-Kriterien erfüllt. Nach WP248 ist in den meisten Fällen eine DSFA durchzuführen; die finale Art.-35(1)-Entscheidung ist zu dokumentieren.`,
        en: `Strong DPIA presumption: ${criteriaCount} WP248 criteria are met. Under WP248 a DPIA is required in most cases; document the final Article 35(1) decision.`,
      },
      lang,
    ),
    'wp248-threshold': _l(
      {
        de: `DSFA dringend empfohlen: Der interne WP248-Priorisierungsscore ${wpScore} erreicht den Produktschwellwert ${WP248_DSFA_THRESHOLD}; dies ist kein eigenständiger gesetzlicher Pflichttatbestand.`,
        en: `DPIA strongly recommended: the internal WP248 prioritisation score ${wpScore} reaches the product threshold ${WP248_DSFA_THRESHOLD}; this is not an independent statutory trigger.`,
      },
      lang,
    ),
    'wp248-recommend': _l(
      {
        de: `DSFA empfohlen: WP248-Score ${wpScore} im Grenzbereich (Schwellenwert: ${WP248_DSFA_THRESHOLD}, Empfehlung ab: ${WP248_DSFA_RECOMMEND}).`,
        en: `DPIA recommended: WP248 score ${wpScore} is in the borderline range (threshold: ${WP248_DSFA_THRESHOLD}, recommendation from: ${WP248_DSFA_RECOMMEND}).`,
      },
      lang,
    ),
    'special-categories-large-scale': _l(
      {
        de: 'DSFA erforderlich: Verarbeitung besonderer Datenkategorien in großem Umfang.',
        en: 'DPIA required: large-scale processing of special categories of data.',
      },
      lang,
    ),
    'muss-liste': _l(
      {
        de: mussListeDetails.length
          ? `DSFA zwingend erforderlich: ${mussListeSentence}`
          : `DSFA zwingend erforderlich (${article}): aufsichtsbehördliche Muss-Liste nach Art. 35 Abs. 4 DSGVO.`,
        en: mussListeDetails.length
          ? `DPIA mandatory: ${mussListeSentence}`
          : `DPIA mandatory (${article}): supervisory-authority must-list under Art. 35(4) GDPR.`,
      },
      lang,
    ),
    'gdpr-not-applicable': tFor('gdpr.dpiaReason.notApplicable', lang),
    'high-residual-risk': tFor('gdpr.dpiaReason.highResidualRisk', lang),
    'dpia-facts-open': tFor(
      `gdpr.dpiaReason.factsOpen${dpia?.openFacts?.length === 1 ? 'One' : ''}`,
      lang,
      { n: dpia?.openFacts?.length || 0 },
    ),
    'art35-3-evaluation-open': tFor('gdpr.dpiaReason.art35EvaluationOpen', lang),
    'dsk-checklist-incomplete': tFor('gdpr.dpiaReason.dskChecklistIncomplete', lang, {
      reviewed: dpia?.mussListeReview?.reviewed || 0,
      total: dpia?.mussListeReview?.total || 17,
    }),
    'competent-public-authority-list': tFor('gdpr.dpiaReason.competentPublicAuthorityList', lang),
    'sector-jurisdiction-unresolved': tFor('gdpr.dpiaReason.sectorJurisdictionUnresolved', lang),
    'non-german-authority-list': tFor('gdpr.dpiaReason.nonGermanAuthorityList', lang),
    'muss-list-engine-disabled': tFor('gdpr.dpiaReason.mussListEngineDisabled', lang),
    'muss-list-review-engine-unavailable': tFor(
      'gdpr.dpiaReason.mussListReviewEngineUnavailable',
      lang,
    ),
    'special-categories-vulnerable': _l(
      {
        de: 'DSFA empfohlen: besondere Datenkategorien schutzbedürftiger Betroffener (z. B. Patientendaten); bei großem Umfang nach Art. 35 Abs. 3 lit. b zwingend.',
        en: 'DPIA recommended: special categories of vulnerable data subjects (e.g. patient data); mandatory under Art. 35(3)(b) at large scale.',
      },
      lang,
    ),
    'special-categories-single-criterion': _l(
      {
        de: 'DSFA empfohlen: Verarbeitung besonderer Datenkategorien bzw. strafrechtlicher Daten (WP248 rev.01, Kriterium C4); nicht zwingend mangels großem Umfang nach Art. 35 Abs. 3 lit. b, fachliche Einzelfallprüfung angezeigt.',
        en: 'DPIA recommended: processing of special categories or criminal-offence data (WP248 rev.01, criterion C4); not mandatory absent large scale under Art. 35(3)(b), case-by-case assessment indicated.',
      },
      lang,
    ),
    'art22-automated-decision': _l(
      {
        de: 'DSFA erforderlich: Automatisierte Einzelentscheidung mit rechtlicher oder ähnlich erheblicher Wirkung (Art. 22 DSGVO).',
        en: 'DPIA required: automated individual decision-making with legal or similarly significant effects (Art. 22 GDPR).',
      },
      lang,
    ),
    'no-trigger-identified': _l(
      {
        de: `Kein automatischer DSFA-Pflichttatbestand aus den vollständig geprüften Kriterien festgestellt. WP248-Score: ${wpScore} (unterhalb Produktschwellwert ${WP248_DSFA_THRESHOLD}). Die Art.-35(1)-Einzelfallentscheidung ist zu dokumentieren.`,
        en: `No mandatory DPIA trigger was identified in the completed screening. WP248 score: ${wpScore} (below product threshold ${WP248_DSFA_THRESHOLD}). Document the case-specific Article 35(1) decision.`,
      },
      lang,
    ),
  };

  fallbacks['below-threshold'] = fallbacks['no-trigger-identified'];
  // While the scale is not stated, its absence is no reason.
  if (['daten-4', 'dsfa-5'].some((id) => dpia.openFacts?.includes(id)))
    fallbacks['special-categories-single-criterion'] = tFor(
      'gdpr.dpiaReason.specialCategoriesScaleOpen',
      lang,
    );
  const primary = fallbacks[dpia.reason] || (lang === 'en' ? '' : dpia.explanation || '');
  const explanationParts = [primary];

  if (mussListeDetails.length && dpia.reason !== 'muss-liste') {
    explanationParts.push(
      tFor('gdpr.dpiaReason.additionalMandatoryTrigger', lang, {
        details: mussListeSentence,
      }),
    );
  }

  const review = dpia?.mussListeReview;
  const reviewOpen = review && (review.manualRequired === true || review.complete !== true);
  if (reviewOpen && review.reason !== dpia.reason) {
    explanationParts.push(
      fallbacks[review.reason] || tFor('gdpr.dpiaReason.mustListReviewIncompleteGeneric', lang),
    );
  }

  return explanationParts.filter(Boolean).join(' ');
}

/**
 * UI-locale-bound convenience wrapper around `localizedDpiaExplanationFor()`
 * for the PDF generators (`getLocale()` resolves the
 * `_pdfLangCtx`-or-current-language chain).
 * @param {object} [dpia]
 * @returns {string}
 */
export function localizedDpiaExplanation(dpia = {}) {
  return localizedDpiaExplanationFor(dpia, getLocale());
}

/**
 * Map risk level to localized label.
 * Uses locale-aware hardcoded labels for risk keys such as riskHigh/riskMedium;
 * these are not part of the modular locale contract.
 *
 * @param {string} level - Risk level key (low, medium, high, green, yellow, orange, red)
 * @returns {string} Localized risk label
 */
export function riskLevelLabel(level) {
  const locale = getLocale();

  const labelsByLocale = {
    de: {
      low: 'Niedrig',
      medium: 'Mittel',
      high: 'Hoch',
      green: 'Grün',
      yellow: 'Gelb',
      orange: 'Orange',
      red: 'Rot',
      neutral: 'Nicht bewertbar',
      grey: 'Nicht bewertbar',
      gray: 'Nicht bewertbar',
      'not-evaluated': 'Nicht bewertet',
    },
    en: {
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      green: 'Green',
      yellow: 'Yellow',
      orange: 'Orange',
      red: 'Red',
      neutral: 'Not applicable',
      grey: 'Not applicable',
      gray: 'Not applicable',
      'not-evaluated': 'Not evaluated',
    },
    fr: {
      low: 'Faible',
      medium: 'Moyen',
      high: 'Élevé',
      green: 'Vert',
      yellow: 'Jaune',
      orange: 'Orange',
      red: 'Rouge',
      neutral: 'Non applicable',
      grey: 'Non applicable',
      gray: 'Non applicable',
      'not-evaluated': 'Non évalué',
    },
  };

  const labels = labelsByLocale[locale] || labelsByLocale.en;
  return labels[level] || level;
}

/**
 * Returns a locale-aware "answered/beantwortet" label for progress badges.
 * Used instead of riskLevelLabel when the percentage represents form completion,
 * not a risk assessment result.
 * @returns {string}
 */
export function filledLabel() {
  const locale = getLocale();
  const labels = { de: 'beantwortet', en: 'answered', fr: 'répondu' };
  return labels[locale] || labels.en;
}

export function assessmentProgressColor() {
  return [82, 88, 98];
}

/**
 * Fit a single line into `maxWidth`; overlong text ends in a visible '...'.
 *
 * Binary search over code points (O(n log n) width measurements instead of
 * an O(n^2) char-by-char loop; a 5,000-character system name in the
 * running header stays fast). Slicing by code point never splits a surrogate
 * pair. The input is normalized with toPdfSafeText first, so the measured
 * string is exactly the string that will be rendered (a non-WinAnsi
 * character would switch jsPDF to UTF-16 and make the measurement wrong).
 */
export function fitTextToWidth(doc, text, maxWidth) {
  // Text rules before shortening, so a cut never leaves a dash behind.
  const value = toPdfSafeText(sealedExportText(String(text || ''))).trim();
  if (!value || !Number.isFinite(maxWidth) || maxWidth <= 0) return '';
  if (typeof doc.getTextWidth !== 'function' || doc.getTextWidth(value) <= maxWidth) return value;

  const chars = Array.from(value);
  const candidate = (count) => `${chars.slice(0, count).join('').trimEnd()}...`;
  let low = 0;
  let high = chars.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (doc.getTextWidth(candidate(mid)) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return low > 4 ? candidate(low) : chars.slice(0, 4).join('');
}

/**
 * Width-fitted single line that ALWAYS ends in a visible '...' (the last kept
 * line of a clamped block carries the marker even when it would fit).
 */
export function ellipsizeTextLine(doc, text, maxWidth) {
  const chars = Array.from(toPdfSafeText(String(text ?? '')).trimEnd());
  const candidate = (count) => `${chars.slice(0, count).join('').trimEnd()}...`;
  if (doc.getTextWidth(candidate(chars.length)) <= maxWidth) return candidate(chars.length);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (doc.getTextWidth(candidate(mid)) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return candidate(low);
}

/**
 * Wrap `text` to `width` and keep at most `maxLines` lines; a cut block ends
 * in a visible '...' (no silent truncation via splitTextToSize()[0] or
 * .slice(0, n)). Shared by the report helpers.
 *
 * @returns {{lines: string[], clamped: boolean}}
 */
export function clampTextLines(doc, text, width, maxLines) {
  const value = String(text ?? '');
  const lines = value ? doc.splitTextToSize(value, width) : [];
  const limit = Math.max(1, Math.floor(Number(maxLines) || 1));
  if (lines.length <= limit) return { lines, clamped: false };
  const kept = lines.slice(0, limit);
  kept[limit - 1] = ellipsizeTextLine(doc, kept[limit - 1], width);
  return { lines: kept, clamped: true };
}

/**
 * Report-language-explicit DPIA status label (shared with the
 * CSV/XLSX verdict rows). `dpiaStatusLabel()` below is the UI-locale
 * convenience wrapper used by the PDF call sites.
 *
 * @param {string} status - DPIA status key
 * @param {string} locale - explicit report language ('de'|'en'|'fr')
 * @returns {string} Localized status label
 */
export function dpiaStatusLabelFor(status, locale) {
  const fallbacksByLocale = {
    de: {
      required: 'DSFA erforderlich',
      'presumed-required': 'DSFA regelmäßig erforderlich – Einzelfall dokumentieren',
      recommended: 'DSFA empfohlen',
      'review-required': 'DSFA-Pflichtprüfung offen',
      'not-required': 'Kein automatischer DSFA-Pflichttatbestand festgestellt',
      'not-applicable': 'DSGVO nicht anwendbar',
    },
    en: {
      required: 'DPIA Required',
      'presumed-required': 'DPIA usually required – document the case-specific decision',
      recommended: 'DPIA Recommended',
      'review-required': 'DPIA obligation review open',
      'not-required': 'No automatic mandatory DPIA trigger identified',
      'not-applicable': 'GDPR not applicable',
    },
    fr: {
      required: 'AIPD requise',
      'presumed-required': 'AIPD généralement requise – documenter la décision au cas par cas',
      recommended: 'AIPD recommandée',
      'review-required': 'Examen de l’obligation d’AIPD en attente',
      'not-required': 'Aucun déclencheur automatique obligatoire identifié',
      'not-applicable': 'RGPD non applicable',
    },
  };
  const fallbacks = fallbacksByLocale[locale] || fallbacksByLocale.en;

  // Try the modular i18n catalog first, resolved against the EXPLICIT report
  // language (not the live UI language) - keeps this usable for CSV/XLSX
  // exports that pin a report language independent of the current UI locale.
  function resolve(key, fallback) {
    const val = tFor(key, locale);
    return val && val !== key ? val : fallback;
  }

  const labels = {
    required: resolve('gdpr.pdf.dpiaRequired', fallbacks['required']),
    'presumed-required': resolve('gdpr.pdf.dpiaPresumedRequired', fallbacks['presumed-required']),
    recommended: resolve('gdpr.pdf.dpiaRecommended', fallbacks['recommended']),
    'review-required': resolve('gdpr.pdf.dpiaReviewRequired', fallbacks['review-required']),
    'not-required': resolve('gdpr.pdf.dpiaNotRequired', fallbacks['not-required']),
    'not-applicable': resolve('gdpr.pdf.dpiaNotApplicable', fallbacks['not-applicable']),
  };
  return labels[status] || status;
}

/**
 * UI-locale-bound convenience wrapper around `dpiaStatusLabelFor()` for the
 * PDF generators.
 * @param {string} status
 * @returns {string}
 */
export function dpiaStatusLabel(status) {
  return dpiaStatusLabelFor(status, getLocale());
}

/**
 * Map risk level to RGB color array.
 * @param {string} level - Risk level key
 * @returns {[number, number, number]} RGB color
 */
export function riskColor(level) {
  const map = {
    low: [46, 125, 50],
    green: [46, 125, 50],
    medium: [245, 166, 35],
    yellow: [245, 166, 35],
    orange: [230, 126, 34],
    high: [198, 40, 40],
    red: [198, 40, 40],
    // 'neutral' / 'grey' explicitly returned as a distinct neutral tone for
    // non-applicable states (AI Act outOfScope, excluded, N/A assessments).
    neutral: [110, 118, 129],
    grey: [110, 118, 129],
    gray: [110, 118, 129],
    'not-evaluated': [110, 118, 129],
  };
  return map[level] || [80, 80, 80];
}

// ============================================================================
// SHARED PDF INFRASTRUCTURE HELPERS
// ============================================================================

/**
 * Shared SVG download icon for bilingual export buttons.
 * Defined once to avoid duplication between GDPR and AI Act DOM patchers.
 * @type {string}
 */
export const DOWNLOAD_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'style="width:14px;height:14px;vertical-align:middle;margin-right:4px">' +
  '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>' +
  '<polyline points="7 10 12 15 17 10"/>' +
  '<line x1="12" y1="15" x2="12" y2="3"/></svg>';

/**
 * Locale-keyed string lookup with automatic fallback.
 * Shorthand for the repeated `{ de: '…', en: '…', fr: '…' }[locale] || fallback` pattern.
 *
 * @param {{ de: string, en: string, fr: string }} map - Per-locale strings
 * @param {string} locale - Active locale code
 * @returns {string}
 */
export function _l(map, locale) {
  return map[locale] || map.en || Object.values(map)[0] || '';
}

/**
 * Dynamically import jsPDF and jspdf-autotable.
 * Centralises the repeated try/catch import block used in every report generator.
 *
 * @returns {Promise<{ jsPDF: Function, autoTable: Function }>}
 * @throws {Error} When the library cannot be loaded
 */
export async function loadJsPdf() {
  try {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    // Every document created from here on runs through the central
    // WinAnsi text guard (idempotent registration).
    installPdfTextGuard(jsPDF);
    return { jsPDF, autoTable };
  } catch (importErr) {
    console.error('[RKF PDF] jsPDF import failed:', importErr);
    throw new Error(tPdf('pdf.error.libraryLoad') || 'PDF library could not be loaded.');
  }
}

/**
 * Draw the common upper section of the cover page (header bar + logo + title + date).
 * Used by `drawCoverPage()`.
 *
 * @param {Object} doc - jsPDF document
 * @param {Object} config - Report config from buildReportConfig()
 * @param {string|null} logoImage - PNG data URL of the logo
 * @returns {{ y: number, logoX: number }} Updated y position and logo X offset for caller use
 */
export function _drawCoverHeader(doc, config, logoImage) {
  const { pageWidth, marginLeft } = config;
  let y = 0;
  let logoX = marginLeft;
  const executiveCover = config.analysisReportUx === 'executive';

  if (executiveCover) {
    const headerCenterY = 16;
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, 46, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginLeft, 34, pageWidth - config.marginRight, 34);

    if (logoImage) {
      try {
        const logoH = Math.min(config.logoHeight || 11, 11.5);
        const logoW = logoH * (config.logoAspectRatio || 1);
        const logoY = headerCenterY - logoH / 2;
        doc.addImage(
          logoImage,
          'PNG',
          logoX,
          logoY,
          logoW,
          logoH,
          PDF_LOGO_IMAGE.alias,
          PDF_LOGO_IMAGE.compression,
        );
        logoX += logoW + 8;
      } catch (e) {
        console.warn('[RKF PDF] Logo insertion failed in executive cover header:', e);
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.6);
    doc.setTextColor(26, 26, 24);
    const brandLine =
      config.showBrandText === false && !config.headerBrandLine
        ? ''
        : config.headerBrandLine || config.brandName;
    if (brandLine) doc.text(brandLine, logoX, headerCenterY + 2.8);

    y = 48;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...config.headerTextColor);
    doc.text(config.reportTitle, marginLeft, y);
    y += 13;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(110, 110, 110);
    doc.text(
      (tPdf('pdf.shared.dateLabel') || 'Date') + ': ' + formatDate(config.locale, config),
      marginLeft,
      y,
    );
    y += 10;

    return { y, logoX };
  }

  // ── Accent-color header bar (top 42mm) ──
  doc.setFillColor(...config.accentColor);
  doc.rect(0, 0, pageWidth, 42, 'F');

  // Determine text color based on accent luminance
  const [aR, aG, aB] = config.accentColor;
  const luminance = 0.299 * aR + 0.587 * aG + 0.114 * aB;
  const headerFontColor = luminance > 180 ? [26, 26, 24] : [255, 255, 255];

  // ── Logo with white contrast container ──
  if (logoImage) {
    try {
      const logoH = config.logoHeight || 11;
      const logoW = logoH * (config.logoAspectRatio || 1);
      const logoPad = 2;
      const logoContainerW = logoW + logoPad * 2;
      const logoContainerH = logoH + logoPad * 2;
      const logoContainerY = 42 / 2 - logoContainerH / 2;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(logoX - logoPad, logoContainerY, logoContainerW, logoContainerH, 2, 2, 'F');
      doc.addImage(
        logoImage,
        'PNG',
        logoX,
        logoContainerY + logoPad,
        logoW,
        logoH,
        PDF_LOGO_IMAGE.alias,
        PDF_LOGO_IMAGE.compression,
      );
      logoX += logoW + logoPad + 6;
    } catch (e) {
      console.warn('[RKF PDF] Logo insertion failed in cover header:', e);
    }
  }

  // Product name + subtitle - rendered only when the logo does NOT already contain the wordmark
  // (showBrandText is false when brand.config.js > pdf.headerTitle === '')
  if (config.showBrandText !== false) {
    // Product name (bold, 18pt)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(...headerFontColor);
    doc.text(config.brandName, logoX, 16);

    // Subtitle (normal, 10pt)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...headerFontColor);
    doc.text(config.subtitle, logoX, 26);
  } else if (config.headerBrandLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...headerFontColor);
    doc.text(config.headerBrandLine, logoX, 19);
  }

  y = 55;

  // Report title (large bold, headerTextColor)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...config.headerTextColor);
  doc.text(config.reportTitle, marginLeft, y);
  y += 13;

  // Date line (gray, normal, 10pt)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(110, 110, 110);
  doc.text(
    (tPdf('pdf.shared.dateLabel') || 'Date') + ': ' + formatDate(config.locale, config),
    marginLeft,
    y,
  );
  y += 10;

  return { y, logoX };
}

export function drawCoverMetricBadge(doc, config, y, badgeLabel, badgeColor) {
  const { marginLeft, marginRight, pageWidth } = config;
  const contentWidth = pageWidth - marginLeft - marginRight;
  const fontSize = 12;
  const horizontalPadding = 10;
  const verticalPadding = 5;
  const minBadgeWidth = 32;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);

  const maxTextWidth = contentWidth - horizontalPadding;
  const textLines = doc.splitTextToSize(String(badgeLabel || ''), maxTextWidth);
  const textWidth = Math.max(...textLines.map((line) => doc.getTextWidth(line)), 0);
  const lineHeight = (fontSize * 1.15) / doc.internal.scaleFactor;
  const textBlockHeight = Math.max(lineHeight, textLines.length * lineHeight);
  const badgeWidth = Math.min(contentWidth, Math.max(minBadgeWidth, textWidth + horizontalPadding));
  const badgeHeight = Math.max(14, textBlockHeight + verticalPadding);

  doc.setFillColor(...badgeColor);
  doc.roundedRect(marginLeft, y, badgeWidth, badgeHeight, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);

  const textY = y + (badgeHeight - textBlockHeight) / 2 + lineHeight * 0.82;
  doc.text(textLines, marginLeft + horizontalPadding / 2, textY, { lineHeightFactor: 1.15 });

  return y + badgeHeight + 6;
}

// ============================================================================
// SHARED PDF INFRASTRUCTURE
// ============================================================================

/**
 * First non-empty candidate value; arrays are joined with ', '.
 *
 * @param {...*} values - Candidate values, checked in order.
 * @returns {string|null} First non-empty value (joined if array), or null.
 */
export function firstNonEmptyString(...values) {
  for (const value of values) {
    if (Array.isArray(value)) {
      const joined = value
        .map((item) => String(item ?? '').trim())
        .filter(Boolean)
        .join(', ');
      if (joined) return joined;
      continue;
    }
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return null;
}

/**
 * Reads the assessment version label (e.g. "v1.3"): snapshot fields first,
 * then the version hand-over (setPdfVersionCtx), then the version elements in
 * the DOM (#cur-ver-inline, #cur-ver-badge, #rkf-ver-label).
 *
 * @param {Object} [snapshot]
 * @returns {string|null} Version label (e.g. "v1.3"), or `null` when no
 *   source yields a value.
 */
export function readVersionLabel(snapshot = {}) {
  const domText = (id) => {
    try {
      if (typeof document === 'undefined') return null;
      return document.getElementById(id)?.textContent?.trim() || null;
    } catch (_) {
      return null;
    }
  };

  const versioning = snapshot && typeof snapshot === 'object' ? snapshot.versioning || {} : {};
  const computedFromCounters =
    versioning && (versioning.major || versioning.minor != null)
      ? `v${Number(versioning.major) || 1}.${Number(versioning.minor) || 0}`
      : null;

  try {
    return firstNonEmptyString(
      snapshot?.docVersion,
      snapshot?.documentVersion,
      versioning?.current,
      versioning?.num,
      computedFromCounters,
      _pdfVersionCtx?.label,
      domText('cur-ver-inline'),
      domText('cur-ver-badge'),
      domText('rkf-ver-label'),
    );
  } catch (_) {
    /* DOM access errors are ignored */
  }
  return null;
}

/**
 * Report revision = how often the assessment (and thus the report) has changed,
 * measured as the number of recorded version-history entries. Prefer the
 * snapshot history; fall back to the live DOM version list; never below 1 (the
 * current state always counts as one revision). This is the user-facing
 * "report version" - distinct from the static REPORT_VERSION (template version).
 *
 * @param {Object} [snapshot]
 * @returns {number}
 */
export function readReportRevision(snapshot = {}) {
  const history = snapshot && typeof snapshot === 'object' ? snapshot.versioning?.history : null;
  if (Array.isArray(history) && history.length) return history.length;
  if (_pdfVersionCtx?.revision) return _pdfVersionCtx.revision;
  try {
    if (typeof document !== 'undefined') {
      const domCount = document.querySelectorAll('#ver-history .ver-item').length;
      if (domCount > 0) return domCount;
    }
  } catch (_) {
    /* DOM access best-effort */
  }
  return 1;
}

/**
 * Build report configuration with accent colors and metadata.
 * @param {string} reportType - 'gdpr' | 'aiact' | 'analysis'
 * @param {Object} options - Optional overrides
 * @returns {Object} Report config with the configured product settings
 */
export function buildReportConfig(reportType, options = {}) {
  const pdfConf = brandPdfConfig();
  const brandNameStr = brandName();
  const brandTitle = brand?.meta?.appTitle || brandNameStr;
  const hasHeaderBrandLine = Object.prototype.hasOwnProperty.call(pdfConf, 'headerBrandLine');
  const showBrandText = pdfConf.headerTitle !== '';
  const locale = getLocale();
  const headerTextColor = pdfRgb(pdfConf.headerTextColor, [76, 97, 238]);
  const accentColor = pdfRgb(pdfConf.accentColor, [76, 97, 238]);
  const tableHeaderFillColor = pdfRgb(
    pdfConf.tableHeaderFillColor,
    mixPdfRgb(accentColor, [255, 255, 255], 0.16),
  );
  const tableHeaderBorderColor = pdfRgb(
    pdfConf.tableHeaderBorderColor,
    mixPdfRgb(accentColor, [255, 255, 255], 0.3),
  );

  const reportTitles = {
    gdpr: tPdf('pdf.reportType.gdpr') || 'GDPR Compliance Report',
    aiact: tPdf('pdf.reportType.aiact') || 'EU AI Act Report',
    analysis: tPdf('pdf.reportType.analysis') || 'AI Threat & Risk Analysis Report',
  };
  if (reportType === 'analysis' && pdfConf.analysisReportTitle) {
    reportTitles.analysis =
      typeof pdfConf.analysisReportTitle === 'string'
        ? pdfConf.analysisReportTitle
        : pdfConf.analysisReportTitle[locale] ||
          pdfConf.analysisReportTitle.en ||
          reportTitles.analysis;
  }

  return {
    reportType,
    reportTitle: reportTitles[reportType] || reportTitles.gdpr,
    // User-facing report provenance: the assessment version at export time and
    // how often the assessment has changed (revision = version-history length).
    assessmentVersion: readVersionLabel() || 'v1.0',
    reportRevision: readReportRevision(),
    brandName: brandNameStr,
    subtitle: tPdf('pdf.shared.subtitle') || 'riskfant',
    // showBrandText: false when headerTitle is explicitly '' (the logo wordmark suffices)
    showBrandText,
    locale,
    headerTextColor,
    accentColor,
    tableHeaderFillColor,
    tableHeaderTextColor: pdfRgb(pdfConf.tableHeaderTextColor, headerTextColor),
    tableHeaderBorderColor,
    tableGridColor: pdfRgb(pdfConf.tableGridColor, [213, 220, 232]),
    tableAlternateRowFillColor: pdfRgb(pdfConf.tableAlternateRowFillColor, [248, 250, 253]),
    filenamePrefix: pdfConf.filenamePrefix || 'riskfant',
    headerBrandLine: hasHeaderBrandLine ? pdfConf.headerBrandLine : showBrandText ? brandTitle : '',
    logoHeight: pdfConf.logoHeight || 8,
    logoAspectRatio: pdfConf.logoAspectRatio || 1,
    useIsoDates: pdfConf.useIsoDates !== false,
    analysisReportUx: pdfConf.analysisReportUx || 'executive',
    pageWidth: 210,
    marginLeft: 18,
    marginRight: 18,
    ...options,
  };
}

export function reportLanguageSuffix(config = {}) {
  return String(config.locale || getLocale() || 'de')
    .slice(0, 2)
    .toUpperCase();
}

// File-name module segment of the PDF reports: one scheme for all exports, in the report
// language ("DSGVO-Check-Bericht" / "GDPR-Check-Report"); the words name the language themselves.
const reportFileLocale = (config = {}) => config.locale || getLocale() || 'de';

export function gdprReportModuleName(config = {}) {
  return exportFileLabel('gdpr', 'report', reportFileLocale(config));
}

export function aiActReportModuleName(config = {}) {
  return exportFileLabel('aiact', 'report', reportFileLocale(config));
}

export function analysisReportModuleName(compare = false, config = {}) {
  return exportFileLabel(
    'threat',
    compare ? 'comparisonReport' : 'report',
    reportFileLocale(config),
  );
}

export function pdfRgb(value, fallback) {
  const source = Array.isArray(value) && value.length >= 3 ? value : fallback;
  return source.slice(0, 3).map((channel) => {
    const number = Number(channel);
    if (!Number.isFinite(number)) return 0;
    return Math.max(0, Math.min(255, Math.round(number)));
  });
}

export function mixPdfRgb(foreground, background, amount) {
  const fg = pdfRgb(foreground, [0, 0, 0]);
  const bg = pdfRgb(background, [255, 255, 255]);
  const ratio = Math.max(0, Math.min(1, Number(amount) || 0));
  return bg.map((channel, idx) => Math.round(channel + (fg[idx] - channel) * ratio));
}

export function pdfTableHeadStyles(config, overrides = {}) {
  return {
    fillColor: config.tableHeaderFillColor,
    textColor: config.tableHeaderTextColor,
    lineColor: config.tableHeaderBorderColor,
    lineWidth: 0.18,
    fontStyle: 'bold',
    ...overrides,
  };
}

export function pdfTableGridStyles(config, overrides = {}) {
  return {
    lineColor: config.tableGridColor,
    lineWidth: 0.16,
    ...overrides,
  };
}

export function pdfAlternateRows(config) {
  return { fillColor: config.tableAlternateRowFillColor };
}

/**
 * Draw the cover page (Page 1) with header bar, title, metrics, and system info.
 * @param {Object} doc - jsPDF document instance
 * @param {Object} config - Report config from buildReportConfig()
 * @param {Object} options - { logoImage, scoreData, riskLevel }
 * @async
 */
export async function drawCoverPage(doc, config, options = {}) {
  const { pageWidth, marginLeft, marginRight } = config;
  const contentWidth = pageWidth - marginLeft - marginRight;

  // Draw the common header section (accent bar, logo, product name, subtitle, title, date)
  let { y } = _drawCoverHeader(doc, config, options.logoImage || null);

  // Key metric badge (if provided)
  if (options.scoreData) {
    const { percentage, riskLevel, label } = options.scoreData;
    const badgeColor =
      percentage !== null && percentage !== undefined
        ? assessmentProgressColor()
        : riskColor(riskLevel);
    const badgeLabel =
      percentage !== null && percentage !== undefined
        ? `${percentage}% – ${filledLabel()}`
        : label || riskLevelLabel(riskLevel);

    y = drawCoverMetricBadge(doc, config, y, badgeLabel, badgeColor);
  }

  y += 8;

  // System information table
  try {
    const sysData = getSystemData();
    const systemTypes = sysData.systemTypes.length > 0 ? sysData.systemTypes.join(', ') : null;

    const systemInfoRows = [
      [tPdf('pdf.shared.systemName') || 'System Name', sysData.name],
      [tPdf('pdf.shared.owner') || 'Owner', sysData.owner],
      [tPdf('pdf.shared.phase') || 'Deployment Phase', sysData.deploymentPhase],
      [tPdf('pdf.shared.userGroup') || 'User Group', sysData.userGroup],
    ];

    if (systemTypes)
      systemInfoRows.push([tPdf('pdf.shared.systemType') || 'System Type', systemTypes]);
    if (sysData.description)
      systemInfoRows.push([
        tPdf('pdf.shared.description') || 'Description',
        normaliseDescription(sysData.description),
      ]);

    // Report provenance: the assessment version at export time and how often the
    // assessment has changed (revision = version-history entries). Internal fields
    // (application id, governance tool reference, report template version) stay out
    // of the cover, because every export is made to be shared.
    systemInfoRows.push([
      tPdf('pdf.shared.assessmentVersion') || 'Assessment Version',
      config.assessmentVersion || readVersionLabel() || 'v1.0',
    ]);
    systemInfoRows.push([
      tPdf('pdf.shared.reportRevision') || 'Report revision',
      String(config.reportRevision || readReportRevision()),
    ]);

    systemInfoRows.push([
      tPdf('pdf.shared.exportDate') || 'Export Date',
      formatDateTime(config.locale, config),
    ]);

    // Use autoTable for system info
    const { default: autoTable } = await import('jspdf-autotable');
    autoTable(doc, {
      startY: y,
      body: systemInfoRows,
      margin: { top: 20, left: marginLeft, right: marginRight, bottom: 20 },
      theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: 'bold', textColor: [100, 100, 100] },
        1: { cellWidth: contentWidth - 40, textColor: [60, 60, 60] },
      },
      alternateRowStyles: { fillColor: [248, 248, 248] },
    });
  } catch (e) {
    console.warn('[RKF PDF] System info table failed:', e);
  }
}

/**
 * Draw dedicated legal notice page (Page 2).
 * @param {Object} doc - jsPDF document
 * @param {Object} config - Report config
 */
export function drawLegalNoticePage(doc, config) {
  const { pageWidth, marginLeft, marginRight } = config;
  const contentWidth = pageWidth - marginLeft - marginRight;
  let y = 20;

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...config.headerTextColor);
  doc.text(tPdf('pdf.shared.legalNoticeTitle') || 'Important Legal Notice', marginLeft, y);
  y += 12;

  // Four numbered sections
  const sections = [
    {
      title: tPdf('pdf.shared.legalSection1Title') || 'Purpose of this Assessment',
      text:
        tPdf('pdf.shared.legalSection1Text') ||
        'This assessment tool provides guidance on compliance and risk assessment. It is not a substitute for professional legal or compliance advice.',
    },
    {
      title: tPdf('pdf.shared.legalSection2Title') || 'No Legal or Professional Advice',
      text:
        tPdf('pdf.shared.legalSection2Text') ||
        'The results and conclusions presented in this report are for informational purposes only and should not be construed as legal, compliance, or professional advice.',
    },
    {
      title: tPdf('pdf.shared.legalSection3Title') || 'Disclaimer of Liability',
      text:
        tPdf('pdf.shared.legalSection3Text') ||
        'The provider makes no warranties regarding the accuracy, completeness, or suitability of this assessment. Users assume all responsibility for actions taken based on this report.',
    },
    {
      title: tPdf('pdf.shared.legalSection4Title') || 'User Responsibility',
      text:
        tPdf('pdf.shared.legalSection4Text') ||
        'You are responsible for the accuracy of all information provided. Seek professional advice from qualified experts before making decisions.',
    },
  ];

  sections.forEach((section) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(26, 26, 24);
    // Note: i18n titles already include numbering ("1. ...", "2. ...", etc.)
    doc.text(section.title, marginLeft, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    const textLines = doc.splitTextToSize(section.text, contentWidth);
    textLines.forEach((line) => {
      doc.text(line, marginLeft, y);
      y += 4 * 1.4; // generous line height
    });
    y += 3;
  });

  // Closing text
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  const closingText =
    tPdf('pdf.shared.legalClosing') ||
    'By using this assessment, you acknowledge that you have read and understood this notice.';
  const closingLines = doc.splitTextToSize(closingText, contentWidth);
  closingLines.forEach((line) => {
    doc.text(line, marginLeft, y);
    y += 4;
  });
}

/**
 * Draw running header on content pages (clears the header area, adds report context).
 * @param {Object} doc - jsPDF document
 * @param {Object} config - Report config
 * @param {string} contextString - Context to display in header (e.g., "Low Risk | SystemName")
 */
export function drawRunningHeader(doc, config, contextString = '') {
  const { pageWidth, marginLeft, marginRight, accentColor } = config;

  if (config.analysisReportUx === 'executive') {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, 18, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(26, 26, 24);
    const headerTitle = config.headerBrandLine || config.reportTitle;
    const contentWidth = pageWidth - marginLeft - marginRight;
    const contextMaxWidth = contextString ? Math.min(96, Math.max(68, contentWidth * 0.52)) : 0;
    const maxHeaderWidth = contextString ? contentWidth - contextMaxWidth - 8 : contentWidth;
    const headerLine = fitTextToWidth(doc, headerTitle, maxHeaderWidth) || headerTitle;
    doc.text(headerLine, marginLeft, 8.5);

    if (contextString) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(fitTextToWidth(doc, contextString, contextMaxWidth), pageWidth - marginRight, 8.5, {
        align: 'right',
      });
    }

    doc.setDrawColor(...accentColor);
    doc.setLineWidth(0.45);
    doc.line(marginLeft, 13.2, marginLeft + 28, 13.2);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.18);
    doc.line(marginLeft + 31, 13.2, pageWidth - marginRight, 13.2);
    return;
  }

  // Clear the entire header area (up to 16mm) before drawing
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, 16, 'F');

  // Colored accent bar (10mm high, compact)
  doc.setFillColor(...accentColor);
  doc.rect(0, 0, pageWidth, 10, 'F');

  // Determine text color based on accent luminance
  const [aR, aG, aB] = accentColor;
  const lum = 0.299 * aR + 0.587 * aG + 0.114 * aB;
  const barTextColor = lum > 180 ? [26, 26, 24] : [255, 255, 255];

  // Report title in accent bar (bold, 8pt)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...barTextColor);
  const headerTitle = config.headerBrandLine
    ? `${config.headerBrandLine} | ${config.reportTitle}`
    : config.reportTitle;
  const contentWidth = pageWidth - marginLeft - marginRight;
  const contextMaxWidth = contextString ? Math.min(96, Math.max(68, contentWidth * 0.52)) : 0;
  const maxHeaderWidth = contextString ? contentWidth - contextMaxWidth - 8 : contentWidth;
  const headerLine = fitTextToWidth(doc, headerTitle, maxHeaderWidth) || headerTitle;
  doc.text(headerLine, marginLeft, 6.5);

  // Context string in accent bar (normal, 7pt, right aligned)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...barTextColor);
  if (contextString) {
    doc.text(fitTextToWidth(doc, contextString, contextMaxWidth), pageWidth - marginRight, 6.5, {
      align: 'right',
    });
  }

  // Subtle separator line below accent bar
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.2);
  doc.line(marginLeft, 14, pageWidth - marginRight, 14);
}

/**
 * Draw running footer on all pages.
 * @param {Object} doc - jsPDF document
 * @param {Object} config - Report config
 * @param {number} pageNum - Current page number
 * @param {number} totalPages - Total pages
 */
export function drawRunningFooter(doc, config, pageNum, totalPages) {
  const { pageWidth, marginLeft, marginRight } = config;

  // Separator line
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.line(marginLeft, 284, pageWidth - marginRight, 284);

  // Center: Report info
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(140, 140, 140);
  // Use the report-type-specific title so each report identifies itself in the footer.
  // Fallback chain: localized reportTitle (already set in buildReportConfig) → generic footerCenter → hardcoded.
  const centerText =
    config.reportTitle || tPdf('pdf.shared.footerCenter') || 'riskfant';
  doc.text(centerText, (marginLeft + pageWidth - marginRight) / 2, 288, { align: 'center' });

  // Right: Page numbers
  doc.setTextColor(140, 140, 140);
  const pageText = (tPdf('pdf.shared.page') || 'Page') + ' ' + pageNum + ' / ' + totalPages;
  doc.text(pageText, pageWidth - marginRight, 288, { align: 'right' });

  // Left: report revision stamp - how often the assessment changed
  // (version-history entries) plus the assessment version at export time. The
  // static report-template version (REPORT_VERSION) is internal provenance only.
  doc.setTextColor(140, 140, 140);
  const revisionLabel = tPdf('pdf.shared.reportRevision') || 'Report revision';
  const stamp = `${revisionLabel} ${config.reportRevision || 1} · ${config.assessmentVersion || 'v1.0'}`;
  doc.text(stamp, marginLeft, 288, { align: 'left' });
}

export const PDF_CONTENT_TOP_Y = 28;
export const PDF_CONTENT_BOTTOM_Y = 266;
export const PDF_TABLE_BOTTOM_MARGIN = 20;
export const PDF_USABLE_CONTENT_HEIGHT = PDF_CONTENT_BOTTOM_Y - PDF_CONTENT_TOP_Y;

export function pdfContentTableMargin(config) {
  return {
    top: PDF_CONTENT_TOP_Y,
    left: config.marginLeft,
    right: config.marginRight,
    bottom: PDF_TABLE_BOTTOM_MARGIN,
  };
}

export function addPdfContentPage(doc, drawHeaderFn) {
  doc.addPage();
  if (typeof drawHeaderFn === 'function') drawHeaderFn();
  return PDF_CONTENT_TOP_Y;
}

/**
 * Ensure there's enough space on current page; add new page if needed.
 * @param {Object} doc - jsPDF document
 * @param {number} y - Current y position
 * @param {number} needed - Space needed (mm)
 * @param {Function} drawHeaderFn - Function to draw running header
 * @returns {number} Updated y position
 */
export function ensureSpace(doc, y, needed, drawHeaderFn) {
  const safeY = Math.max(Number(y) || 0, PDF_CONTENT_TOP_Y);
  if (safeY + needed > PDF_CONTENT_BOTTOM_Y) {
    doc.addPage();
    drawHeaderFn();
    return PDF_CONTENT_TOP_Y; // Content starts below the running header with enough room for large headings.
  }
  return safeY;
}

export function pdfTextLines(doc, text, width) {
  const value = String(text ?? '').trim();
  if (!value) return [];
  return doc.splitTextToSize(value, Math.max(12, Number(width) || 12));
}
