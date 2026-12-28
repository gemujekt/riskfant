/**
 * @file export/pdf-report.js
 * PDF report generation - barrel module and export entry points.
 *
 * Three report types share one layout:
 * - GDPR Compliance Report
 * - EU AI Act Report
 * - AI Threat & Risk Analysis Report (including the version comparison)
 *
 * Features:
 * - Consistent cover page with header bar, key metrics, system info table
 * - Dedicated legal notice page
 * - Running headers with logo and context info
 * - Running footers on all pages
 * - Full i18n support with English fallbacks
 * - Error resilience: failures in sections don't break the entire report
 *
 * @module export/pdf-report
 * @requires jspdf
 * @requires jspdf-autotable
 *
 * The report-generation code lives in per-report-type modules under
 * `export/pdf/`:
 *
 *   - export/pdf/report-shared.js   - layout engine, report config, jsPDF loader,
 *     bilingual language context (`_pdfLangCtx`/`tPdf()`) and pinned-timestamp
 *     context (`_pdfNowCtx`/`pdfNow()`), cover/legal/header/footer drawing,
 *     generic label helpers. These two contexts are TRUE MODULE SINGLETONS
 *     that all report renderers (and the evidence-bundle byte-export
 *     path below) observe through the same in-memory state - do not duplicate
 *     them anywhere else.
 *   - export/pdf/v3/                - the report format of all three reports (see
 *     reportFormat() below).
 *
 * This file exposes 13 public symbols, so
 * every `import { X } from './pdf-report.js'` (or
 * `'../export/pdf-report.js'`) call site resolves here - but it is
 * NOT a pure barrel: only 5 of the 13 are re-exported from the split modules
 * below (see the `export { … }` list); the other 8 (`exportGdprPdf`,
 * `buildGdprReportBytes`, `exportAiActPdf`, `buildAiActReportBytes`,
 * `exportAnalysisPdf`, `buildAnalysisReportBytes`,
 * `exportAnalysisComparisonPdf`, `downloadPdf`) are
 * defined locally, further down in this same file, because they are the seam
 * between the split modules and the rest of the app: the bilingual DE/EN
 * export wrappers (which pin/clear the shared language and "now" contexts
 * around each report call), the download utility, and the
 * `registerAction`/DOM-patcher wiring for the bilingual PDF buttons.
 * `tests/test-pdf-report-barrel-contract.mjs` enforces both halves of this
 * 5 + 8 = 13 contract by statically counting the exports in this file; keep
 * that test's two name lists in sync whenever this comment changes.
 *
 * Console prefixes are standardised to `[RKF PDF]` for consistent log filtering.
 */

import { t } from '../core/i18n.js';
import { downloadBlob, safeToast, flushExportState } from './utils.js';
import { registerAction } from '../core/event-delegation.js';

import {
  getLogoSvg,
  parseSvgDimensions,
  svgToPng,
  localizedDpiaExplanation,
  dpiaStatusLabel,
  pdfNow,
  getPdfLangCtx,
  setPdfLangCtx,
  getPdfNowCtx,
  setPdfNowCtx,
  DOWNLOAD_ICON_SVG,
} from './pdf/report-shared.js';
import { assertPdfExportSize } from './pdf/pdf-size-policy.js';
import { pdfPreparationFailureMessage } from './pdf/pdf-toast-messages.js';
/**
 * Report format, the one place for all PDF actions and byte wrappers below
 * (they call these three names unchanged): both interfaces render the format
 * of src/export/pdf/v3/, which builds on the data models of the
 * report-*-v2.js modules. Loaded on first use, so the report code is not
 * evaluated at start-up.
 */
async function reportFormat() {
  const v3 = await import('./pdf/v3/index.js');
  return {
    analysis: v3.generateAnalysisReportV3,
    aiact: v3.generateAiActReportV3,
    gdpr: v3.generateGdprReportV3,
  };
}
const generateGdprReportV2 = async (lang, options) => (await reportFormat()).gdpr(lang, options);
const generateAiActReportV2 = async (lang, options) => (await reportFormat()).aiact(lang, options);
const generateAnalysisReportV2 = async (lang, options) =>
  (await reportFormat()).analysis(lang, options);

/** Options only the byte wrapper of a report sets (see interfaceReportOptions). */
const EXPORT_ONLY_OPTIONS = new Set([
  'returnBytes',
  'now',
  'fileId',
  'measureItems',
  'measureSnapshot',
  'skipFreshnessFlush',
]);

/**
 * Hand-over of the interface for a report rendered as bytes (evidence bundle). The interface passes
 * exactly what it passes to the single PDF export of the same report (ui-v2 interface: wording of
 * the EU AI Act check, register status of linked measures, obligations and dual regulation of the
 * GDPR check), so both copies of a report agree. Keys that pin the bytes (returnBytes, now,
 * fileId) or the measure population stay with the byte wrapper and cannot be overridden here.
 */
function interfaceReportOptions(reportOptions) {
  if (!reportOptions || typeof reportOptions !== 'object') return {};
  return Object.fromEntries(
    Object.entries(reportOptions).filter(([key]) => !EXPORT_ONLY_OPTIONS.has(key)),
  );
}

async function resolvePdfMeasureOptions(options = {}, now = pdfNow()) {
  if (Array.isArray(options.measureItems) || options.measureSnapshot) return options;
  const module = await import('./measure-export-snapshot.js');
  const measureSnapshot = module.requireCompleteMeasureSnapshot(
    await module.collectMeasureExportSnapshot({ asOf: now, strict: true }),
  );
  return { ...options, measureItems: measureSnapshot.items, measureSnapshot };
}

function notifyMeasureSnapshotFailure(error) {
  // Before rendering: name the concrete cause (measures not loadable, state
  // not saved) instead of a bare "PDF export failed".
  safeToast(pdfPreparationFailureMessage(error), 'error');
}

async function prepareInteractivePdfOptions(reason, options = {}) {
  // Every module requires an explicit commit receipt before capturing its
  // export population. The strict helper calls the registry exactly once.
  await flushExportState(reason);
  const resolved = await resolvePdfMeasureOptions(options, pdfNow());
  return { ...resolved, skipFreshnessFlush: true };
}

// ============================================================================
// RE-EXPORTED PUBLIC API (5 of the 13 public symbols; the other 8 are defined
// locally further down in this file - see the file-header comment above)
// ============================================================================

export {
  getLogoSvg,
  parseSvgDimensions,
  svgToPng,
  localizedDpiaExplanation,
  dpiaStatusLabel,
};

// ============================================================================
// BILINGUAL GDPR PDF EXPORT
// ============================================================================

/**
 * Export the GDPR compliance report in a specific language.
 *
 * Sets the module-level _pdfLangCtx to the requested language so that all
 * tPdf() calls of the GDPR report render in that language instead of
 * the current UI language. The context is cleared in a finally block so it
 * never carries over to the next call.
 *
 * The DE and EN variants are registered as data-action handlers below.
 *
 * @param {string} [lang='de'] - Target language ('de' or 'en')
 * @returns {Promise<void>}
 */
export async function exportGdprPdf(lang = 'de', extra = {}) {
  let renderStarted = false;
  try {
    const measureOptions = await prepareInteractivePdfOptions('gdpr-pdf-v2');
    renderStarted = true;
    // `extra` carries the optional, DOM-free hand-over of the interface (v2Extras, sections).
    await generateGdprReportV2(['de', 'en'].includes(lang) ? lang : 'de', {
      ...measureOptions,
      ...(extra && typeof extra === 'object' ? extra : {}),
    });
  } catch (error) {
    if (!renderStarted) notifyMeasureSnapshotFailure(error);
    // The generator has already informed the user with a toast; only log here,
    // so the data-action handler does not raise an unhandled rejection
    // (action-error-guard gate).
    console.error('[RKF PDF] GDPR V2 export failed:', error);
  }
}

/**
 * Build the GDPR report as raw PDF bytes for the evidence bundle, WITHOUT
 * a download. The language and the report date are pinned to the caller's
 * values, and /CreationDate + /ID are pinned, so two builds for the same
 * (state, now, fileId) are byte-identical. No feature check here: the caller
 * (evidence-bundle build) checks evidenceBundleExport.
 *
 * @param {{ lang?: 'de'|'en', now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, reportOptions?: object }} [opts]
 *   `reportOptions`: the same DOM-free hand-over the interface gives the single report (see
 *   interfaceReportOptions), so the bundle copy and the single report render identically.
 * @returns {Promise<Uint8Array>}
 */
export async function buildGdprReportBytes({
  lang,
  now,
  fileId,
  measureItems,
  measureSnapshot,
  reportOptions,
} = {}) {
  const prevLang = getPdfLangCtx();
  const prevNowCtx = getPdfNowCtx();
  const locale = lang === 'de' || lang === 'en' ? lang : 'de';
  if (lang === 'de' || lang === 'en') setPdfLangCtx(lang);
  if (now instanceof Date) setPdfNowCtx(now);
  try {
    // Determinism (same state + now + fileId -> identical bytes) is covered by a gate.
    const measureOptions = await resolvePdfMeasureOptions(
      { measureItems, measureSnapshot },
      pdfNow(),
    );
    return await generateGdprReportV2(locale, {
      ...interfaceReportOptions(reportOptions),
      returnBytes: true,
      now: pdfNow(),
      fileId,
      ...measureOptions,
    });
  } finally {
    setPdfLangCtx(prevLang);
    setPdfNowCtx(prevNowCtx);
  }
}

// ============================================================================
// BILINGUAL EU AI ACT PDF EXPORT
// ============================================================================

/**
 * Export the EU AI Act assessment report in a specific language.
 *
 * Sets _pdfLangCtx so all tPdf() calls of the EU AI Act report render
 * in the target language. The context is cleared in finally so it never carries
 * over to the next call. The report is built from the application state, not
 * from the DOM.
 *
 * @param {string} [lang='de'] - Target language ('de' or 'en')
 * @returns {Promise<void>}
 */
export async function exportAiActPdf(lang = 'de', extra = {}) {
  let renderStarted = false;
  try {
    const measureOptions = await prepareInteractivePdfOptions('aiact-pdf-v2');
    renderStarted = true;
    // `extra` carries the optional, DOM-free hand-over of the interface (v2Copy, sections).
    await generateAiActReportV2(['de', 'en'].includes(lang) ? lang : 'de', {
      ...measureOptions,
      ...(extra && typeof extra === 'object' ? extra : {}),
    });
  } catch (error) {
    if (!renderStarted) notifyMeasureSnapshotFailure(error);
    // The generator has already informed the user with a toast; only log here,
    // so the data-action handler does not raise an unhandled rejection
    // (action-error-guard gate).
    console.error('[RKF PDF] EU AI Act V2 export failed:', error);
  }
}

/**
 * Build the EU AI Act report as raw PDF bytes for the evidence bundle,
 * WITHOUT a download. Language + report date pinned; /CreationDate + /ID pinned
 * -> byte-identical for the same (state, now, fileId). No feature check (the
 * caller checks evidenceBundleExport).
 *
 * @param {{ lang?: 'de'|'en', now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, reportOptions?: object }} [opts]
 *   `reportOptions`: the same DOM-free hand-over the interface gives the single report (see
 *   interfaceReportOptions), so the bundle copy and the single report render identically.
 * @returns {Promise<Uint8Array>}
 */
export async function buildAiActReportBytes({
  lang,
  now,
  fileId,
  measureItems,
  measureSnapshot,
  reportOptions,
} = {}) {
  const prevLang = getPdfLangCtx();
  const prevNowCtx = getPdfNowCtx();
  const locale = lang === 'de' || lang === 'en' ? lang : 'de';
  if (lang === 'de' || lang === 'en') setPdfLangCtx(lang);
  if (now instanceof Date) setPdfNowCtx(now);
  try {
    // Determinism is covered by a gate.
    const measureOptions = await resolvePdfMeasureOptions(
      { measureItems, measureSnapshot },
      pdfNow(),
    );
    return await generateAiActReportV2(locale, {
      ...interfaceReportOptions(reportOptions),
      returnBytes: true,
      now: pdfNow(),
      fileId,
      ...measureOptions,
    });
  } finally {
    setPdfLangCtx(prevLang);
    setPdfNowCtx(prevNowCtx);
  }
}

// ============================================================================
// BILINGUAL ANALYSIS (SUMMARY) PDF EXPORT
// ============================================================================

/**
 * Export the AI Threat & Risk Analysis report in a specific language.
 *
 * Sets _pdfLangCtx so the report, including cover page, legal notice and
 * running headers and footers, renders in the target language.
 *
 * @param {string} [lang='de'] - Target language ('de' or 'en')
 * @returns {Promise<void>}
 */
export async function exportAnalysisPdf(lang = 'de', extra = {}) {
  let renderStarted = false;
  try {
    const measureOptions = await prepareInteractivePdfOptions('analysis-pdf-v2');
    renderStarted = true;
    // `extra` carries optional, DOM-free hand-over of the ui-v2 interface; empty by default.
    await generateAnalysisReportV2(['de', 'en'].includes(lang) ? lang : 'de', {
      ...measureOptions,
      ...(extra && typeof extra === 'object' ? extra : {}),
    });
  } catch (error) {
    if (!renderStarted) notifyMeasureSnapshotFailure(error);
    // The generator has already informed the user with a toast; only log here,
    // so the data-action handler does not raise an unhandled rejection
    // (action-error-guard gate).
    console.error('[RKF PDF] Analysis V2 export failed:', error);
  }
}

/**
 * Builds the threat-analysis report as deterministic PDF bytes. This is the
 * third byte wrapper used by evidence bundles, with the same pinned time/ID
 * and canonical-measure snapshot contract as the GDPR and EU AI Act wrappers.
 *
 * @param {{ lang?: 'de'|'en', now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, reportOptions?: object }} [opts]
 *   `reportOptions`: the same DOM-free hand-over the interface gives the single report (see
 *   interfaceReportOptions), so the bundle copy and the single report render identically.
 * @returns {Promise<Uint8Array>}
 */
export async function buildAnalysisReportBytes({
  lang,
  now,
  fileId,
  measureItems,
  measureSnapshot,
  reportOptions,
} = {}) {
  const prevLang = getPdfLangCtx();
  const prevNowCtx = getPdfNowCtx();
  const locale = lang === 'de' || lang === 'en' ? lang : 'de';
  if (lang === 'de' || lang === 'en') setPdfLangCtx(lang);
  if (now instanceof Date) setPdfNowCtx(now);
  try {
    const measureOptions = await resolvePdfMeasureOptions(
      { measureItems, measureSnapshot },
      pdfNow(),
    );
    return await generateAnalysisReportV2(locale, {
      ...interfaceReportOptions(reportOptions),
      returnBytes: true,
      now: pdfNow(),
      fileId,
      ...measureOptions,
    });
  } finally {
    setPdfLangCtx(prevLang);
    setPdfNowCtx(prevNowCtx);
  }
}

/**
 * Export the AI Threat & Risk Analysis comparison report in a specific language.
 *
 * Uses the same language context as the normal analysis report, but forces the
 * comparison section on. The UI exposes this through explicit DE/EN buttons.
 *
 * @param {string} [lang='de'] - Target language ('de' or 'en')
 * @returns {Promise<void>}
 */
export async function exportAnalysisComparisonPdf(lang = 'de', extra = {}) {
  // The version comparison is a section of the analysis report; without a loaded
  // comparison baseline the generator stops with a notice to the user.
  let renderStarted = false;
  try {
    const measureOptions = await prepareInteractivePdfOptions('analysis-comparison-pdf-v2', {
      compare: true,
    });
    renderStarted = true;
    // `extra` carries optional, DOM-free hand-over of the ui-v2 interface (comparison rows of its own
    // model, cover title); empty by default, so the step interface renders unchanged.
    await generateAnalysisReportV2(['de', 'en'].includes(lang) ? lang : 'de', {
      ...measureOptions,
      ...(extra && typeof extra === 'object' ? extra : {}),
      compare: true,
    });
  } catch (error) {
    if (!renderStarted) notifyMeasureSnapshotFailure(error);
    // The generator has already informed the user with a toast; only log here
    // (action-error-guard gate).
    console.error('[RKF PDF] Analysis comparison V2 export failed:', error);
  }
}

// ============================================================================
// EXPORT & DOWNLOAD UTILITIES
// ============================================================================

/**
 * Download a PDF Blob as a file
 * @param {Blob} blob - PDF content as Blob
 * @param {string} filename - Download filename
 */
export function downloadPdf(blob, filename) {
  assertPdfExportSize(blob, filename || 'PDF');
  downloadBlob(blob, filename);
}

// ============================================================================
// BROWSER WIRING (data-action registrations and DOM patchers)
// ============================================================================

if (typeof window !== 'undefined') {
  const isComparisonPdfButton = (el) =>
    !!el?.closest?.('[data-rkf-bilingual-comparison="1"], #cmp-pdf-btn');


  // The UI reaches `exportGdprPdf` through the typed action registry below;
  // Step 6 emits DE/EN PDF buttons for it.

  // ── Bilingual PDF exports registered directly on the delegated dispatcher ──
  //
  // The `data-action="export…PdfDe"` pairs are registered here, where the
  // functions live, and not exposed as `window.export*Pdf{De,En}`.
  registerAction('exportGdprPdfDe', () => exportGdprPdf('de'));
  registerAction('exportGdprPdfEn', () => exportGdprPdf('en'));
  registerAction('exportAiActPdfDe', () => exportAiActPdf('de'));
  registerAction('exportAiActPdfEn', () => exportAiActPdf('en'));
  registerAction('exportAnalysisPdfDe', (el) =>
    isComparisonPdfButton(el) ? exportAnalysisComparisonPdf('de') : exportAnalysisPdf('de'),
  );
  registerAction('exportAnalysisPdfEn', (el) =>
    isComparisonPdfButton(el) ? exportAnalysisComparisonPdf('en') : exportAnalysisPdf('en'),
  );
  registerAction('exportAnalysisComparisonPdfDe', () => exportAnalysisComparisonPdf('de'));
  registerAction('exportAnalysisComparisonPdfEn', () => exportAnalysisComparisonPdf('en'));

  // ── DOM Patcher: Replace single-language PDF buttons with bilingual buttons ──
  //
  // Step 6 may render a single "Download PDF" button inside #gdpr-exports.
  // We watch for that element to appear in the DOM and replace the button with
  // two language-specific buttons.
  //
  // Guard: data-rkf-bilingual="1" prevents double-patching on re-renders.
  (function installGdprButtonPatcher() {
    const DOWNLOAD_ICON = DOWNLOAD_ICON_SVG;

    function patchGdprExportButtons() {
      const exportSec = document.getElementById('gdpr-exports');
      if (!exportSec) return;
      // Already patched in this render cycle?
      if (exportSec.querySelector('[data-rkf-bilingual]')) return;

      const hasGermanAction = !!exportSec.querySelector('[data-action="exportGdprPdfDe"]');
      const hasEnglishAction = !!exportSec.querySelector('[data-action="exportGdprPdfEn"]');

      // Bilingual button labels resolve through the modular t() imported
      // from core/i18n.js. The pdfDownloadDe/En keys are registered in
      // src/i18n/{de,en}.js; the hardcoded `fallback` strings stay as a
      // defensive last resort if t() returns the key unchanged (not found).
      const _tr = (k, fb) => {
        const v = t(k);
        return v && v !== k ? v : fb;
      };
      const configs = [
        // Fallbacks: English label in every locale,
        // parenthesised suffix names the PDF output language.
        {
          lang: 'de',
          labelKey: 'pdfDownloadDe',
          fallback: 'Download PDF (DE)',
          title: 'Download GDPR report in German',
        },
        {
          lang: 'en',
          labelKey: 'pdfDownloadEn',
          fallback: 'Download PDF (EN)',
          title: 'Download GDPR report in English',
        },
      ];

      if (hasGermanAction && hasEnglishAction) {
        const existingButtons = [
          exportSec.querySelector('button[data-action="exportGdprPdfDe"]'),
          exportSec.querySelector('button[data-action="exportGdprPdfEn"]'),
        ].filter(Boolean);

        if (existingButtons.length === 2) {
          const wrapper = document.createElement('div');
          wrapper.className = 'rkf-pdf-action-stack';
          wrapper.setAttribute('data-rkf-bilingual', '1');

          existingButtons[0].before(wrapper);
          existingButtons.forEach((btn, index) => {
            const config = configs[index];
            btn.type = 'button';
            btn.title = config.title;
            btn.setAttribute('data-lang', config.lang);
            btn.setAttribute('data-label-key', config.labelKey);
            btn.setAttribute(
              'data-action',
              config.lang === 'de' ? 'exportGdprPdfDe' : 'exportGdprPdfEn',
            );
            btn.innerHTML = DOWNLOAD_ICON + _tr(config.labelKey, config.fallback);
            wrapper.appendChild(btn);
          });
        }
        return;
      }

      const sourceBtn = exportSec.querySelector('button.ec-btn.ec-btn-dark');
      if (!sourceBtn) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'rkf-pdf-action-stack';
      wrapper.setAttribute('data-rkf-bilingual', '1');

      configs.forEach(({ lang, labelKey, fallback, title }) => {
        const btn = document.createElement('button');
        btn.className = 'ec-btn ec-btn-dark';
        btn.title = title;
        btn.setAttribute('data-lang', lang);
        btn.setAttribute('data-label-key', labelKey);

        btn.setAttribute('data-action', lang === 'de' ? 'exportGdprPdfDe' : 'exportGdprPdfEn');
        btn.innerHTML = DOWNLOAD_ICON + _tr(labelKey, fallback);
        wrapper.appendChild(btn);
      });

      sourceBtn.replaceWith(wrapper);
    }

    // Run immediately in case #gdpr-exports is already in the DOM
    patchGdprExportButtons();

    // Watch for future renders (user navigates to Step 6 after initial load)
    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(patchGdprExportButtons);
      // Start observing once the body is available
      const startObserving = () => {
        if (document.body) {
          observer.observe(document.body, { childList: true, subtree: true });
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            observer.observe(document.body, { childList: true, subtree: true });
          });
        }
      };
      startObserving();
    }
  })();

  // ── DOM Patcher: EU AI Act export section (static HTML in index.html) ──
  //
  // When Step 5 renders DE and EN buttons with delegated data-actions, this
  // patcher groups them in a stack and sets their labels; a single PDF button
  // is replaced by a DE/EN pair.
  (function installAiActButtonPatcher() {
    const DOWNLOAD_ICON = DOWNLOAD_ICON_SVG;

    function patchAiActExportButtons() {
      // Target: first export-card's PDF button inside #step5's .export-section
      const step5 = document.getElementById('step5');
      if (!step5) return;

      // Guard: already patched?
      if (step5.querySelector('[data-rkf-bilingual-aiact]')) return;

      // The first .export-card inside .export-section holds the PDF button
      const pdfCard = step5.querySelector('.export-section .export-card');
      if (!pdfCard) return;

      const hasGermanAction = !!pdfCard.querySelector(
        '[data-action="exportEuAiActReportPDF"], [data-action="exportAiActPdfDe"]',
      );
      const hasEnglishAction = !!pdfCard.querySelector('[data-action="exportAiActPdfEn"]');

      // Same i18n pattern as the GDPR section above - see comment there.
      const _tr = (k, fb) => {
        const v = t(k);
        return v && v !== k ? v : fb;
      };
      const configs = [
        // Fallbacks: English label in every locale,
        // parenthesised suffix names the PDF output language.
        {
          lang: 'de',
          labelKey: 'pdfDownloadDe',
          fallback: 'Download PDF (DE)',
          title: 'Download EU AI Act report in German',
        },
        {
          lang: 'en',
          labelKey: 'pdfDownloadEn',
          fallback: 'Download PDF (EN)',
          title: 'Download EU AI Act report in English',
        },
      ];

      if (hasGermanAction && hasEnglishAction) {
        const existingButtons = [
          pdfCard.querySelector(
            'button[data-action="exportEuAiActReportPDF"], button[data-action="exportAiActPdfDe"]',
          ),
          pdfCard.querySelector('button[data-action="exportAiActPdfEn"]'),
        ].filter(Boolean);

        if (existingButtons.length === 2) {
          const wrapper = document.createElement('div');
          wrapper.className = 'rkf-pdf-action-stack';
          wrapper.setAttribute('data-rkf-bilingual-aiact', '1');

          existingButtons[0].before(wrapper);
          existingButtons.forEach((btn, index) => {
            const config = configs[index];
            btn.type = 'button';
            btn.title = config.title;
            btn.setAttribute('data-lang', config.lang);
            btn.setAttribute('data-label-key', config.labelKey);
            btn.setAttribute(
              'data-action',
              config.lang === 'de' ? 'exportEuAiActReportPDF' : 'exportAiActPdfEn',
            );
            btn.innerHTML = DOWNLOAD_ICON + _tr(config.labelKey, config.fallback);
            wrapper.appendChild(btn);
          });
        }
        return;
      }

      const sourceBtn = pdfCard.querySelector('button.btn-primary, button.btn');
      if (!sourceBtn) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'rkf-pdf-action-stack';
      wrapper.setAttribute('data-rkf-bilingual-aiact', '1');

      configs.forEach(({ lang, labelKey, fallback, title }) => {
        const btn = document.createElement('button');
        btn.className = sourceBtn.className;
        btn.title = title;
        btn.setAttribute('data-lang', lang);
        btn.setAttribute('data-label-key', labelKey);
        btn.setAttribute(
          'data-action',
          lang === 'de' ? 'exportEuAiActReportPDF' : 'exportAiActPdfEn',
        );
        btn.innerHTML = DOWNLOAD_ICON + _tr(labelKey, fallback);
        wrapper.appendChild(btn);
      });

      sourceBtn.replaceWith(wrapper);
    }

    // Run immediately in case step5 is already in the DOM
    patchAiActExportButtons();

    // Watch for future renders (dynamic re-renders of step5 content)
    if (typeof MutationObserver !== 'undefined') {
      const startObserving = () => {
        if (document.body) {
          const observer = new MutationObserver(patchAiActExportButtons);
          observer.observe(document.body, { childList: true, subtree: true });
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            const observer = new MutationObserver(patchAiActExportButtons);
            observer.observe(document.body, { childList: true, subtree: true });
          });
        }
      };
      startObserving();
    }
  })();

  // ── DOM Patcher: Summary (Analysis) export section (static HTML in index.html) ──
  //
  // The "Download PDF" button in Step 3's .export-section calls exportAnalysisPDF.
  // We replace it with two language-specific bilingual buttons.
  // A MutationObserver handles cases where the step3 content is re-rendered.
  (function installSummaryButtonPatcher() {
    const DOWNLOAD_ICON = DOWNLOAD_ICON_SVG;

    function patchSummaryExportButtons() {
      const step3 = document.getElementById('step3');
      if (!step3) return;

      // Guard: already patched?
      if (step3.querySelector('[data-rkf-bilingual-summary]')) return;

      // Find the PDF export card by locating the button whose action is exportAnalysisPDF.
      // (there are multiple export-cards: XLSX, CSV, PDF, JSON)
      //
      // The selector matches data-action names only, not inline handlers.
      const allCards = step3.querySelectorAll('.export-section .export-card');
      let pdfCard = null;
      for (const card of allCards) {
        if (
          card.querySelector('button[data-action="exportAnalysisPDF"]') ||
          card.querySelector('button[data-action="exportAnalysisPdfDe"]')
        ) {
          pdfCard = card;
          break;
        }
      }
      if (!pdfCard) return;

      const hasGermanAction = !!pdfCard.querySelector(
        '[data-action="exportAnalysisPDF"], [data-action="exportAnalysisPdfDe"]',
      );
      const hasEnglishAction = !!pdfCard.querySelector('[data-action="exportAnalysisPdfEn"]');

      // Same i18n pattern as the GDPR section above - see comment there.
      const _tr = (k, fb) => {
        const v = t(k);
        return v && v !== k ? v : fb;
      };
      const configs = [
        // Fallbacks: English label in every locale,
        // parenthesised suffix names the PDF output language.
        {
          lang: 'de',
          labelKey: 'pdfDownloadDe',
          fallback: 'Download PDF (DE)',
          title: 'Download Risk Analysis report in German',
        },
        {
          lang: 'en',
          labelKey: 'pdfDownloadEn',
          fallback: 'Download PDF (EN)',
          title: 'Download Risk Analysis report in English',
        },
      ];

      if (hasGermanAction && hasEnglishAction) {
        const existingButtons = [
          pdfCard.querySelector(
            'button[data-action="exportAnalysisPDF"], button[data-action="exportAnalysisPdfDe"]',
          ),
          pdfCard.querySelector('button[data-action="exportAnalysisPdfEn"]'),
        ].filter(Boolean);

        if (existingButtons.length === 2) {
          const wrapper = document.createElement('div');
          wrapper.className = 'rkf-pdf-action-stack';
          wrapper.setAttribute('data-rkf-bilingual-summary', '1');

          existingButtons[0].before(wrapper);
          existingButtons.forEach((btn, index) => {
            const config = configs[index];
            btn.type = 'button';
            btn.title = config.title;
            btn.setAttribute('data-lang', config.lang);
            btn.setAttribute('data-label-key', config.labelKey);
            btn.setAttribute(
              'data-action',
              config.lang === 'de' ? 'exportAnalysisPdfDe' : 'exportAnalysisPdfEn',
            );
            btn.innerHTML = DOWNLOAD_ICON + _tr(config.labelKey, config.fallback);
            wrapper.appendChild(btn);
          });
        }
        return;
      }

      const sourceBtn = pdfCard.querySelector('button');
      if (!sourceBtn) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'rkf-pdf-action-stack';
      wrapper.setAttribute('data-rkf-bilingual-summary', '1');

      configs.forEach(({ lang, labelKey, fallback, title }) => {
        const btn = document.createElement('button');
        btn.className = sourceBtn.className;
        btn.title = title;
        btn.setAttribute('data-lang', lang);
        btn.setAttribute('data-label-key', labelKey);
        btn.setAttribute(
          'data-action',
          lang === 'de' ? 'exportAnalysisPdfDe' : 'exportAnalysisPdfEn',
        );
        btn.innerHTML = DOWNLOAD_ICON + _tr(labelKey, fallback);
        wrapper.appendChild(btn);
      });

      sourceBtn.replaceWith(wrapper);
    }

    // Run immediately in case step3 is already in the DOM
    patchSummaryExportButtons();

    // Watch for future renders (dynamic re-renders)
    if (typeof MutationObserver !== 'undefined') {
      const startObserving = () => {
        if (document.body) {
          const observer = new MutationObserver(patchSummaryExportButtons);
          observer.observe(document.body, { childList: true, subtree: true });
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            const observer = new MutationObserver(patchSummaryExportButtons);
            observer.observe(document.body, { childList: true, subtree: true });
          });
        }
      };
      startObserving();
    }
  })();
}
