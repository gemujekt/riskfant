// Real files for the export cards of all modules, produced by the generators of the shared modules
// (src/export/**, src/steps/*-export*), called unchanged. Each entry installs the open
// document into the shared runtime (app-state-bridge) and calls the generator function.
// Success and failure messages come from the generators (relayed toasts); where a shared caller
// adds its toast outside the generator, the same i18n key is used here.
// Loaded lazily by the cards (import('../../lib/real-exports.js')).
import { toast } from '../shell/services.js';
import { t, tFor, getCurrentLanguage } from '../../core/i18n.js';
import { store } from './store.js';
import { compareNote } from './export-copy.js';
import { setPdfVersionCtx } from '../../export/pdf/report-shared.js';
import {
  runReal,
  exclusiveExport,
  installAppState,
  download,
  releaseFileName,
  withBuildBrand,
} from './app-state-bridge.js';
import {
  exportAnalysisPdf,
  exportAnalysisComparisonPdf,
  exportGdprPdf,
  exportAiActPdf,
  svgToPng,
} from '../../export/pdf-report.js';
import { decisionPathSvg } from '../modules/kivo/flowchart-svg.js';
import {
  buildAiActModel,
  setAiActAnswerLabelOverlay,
} from '../../export/xlsx/eu-ai-act-workbook.js';
import { answerLabelFor, riskMeta } from '../modules/kivo/display.js';
import { exportCombinedJson, exportCatalogJson } from '../../core/analysis-state-adapter.js';
import { buildFilename, getXLSX } from '../../export/utils.js';
import { exportFileLabel } from '../../export/export-file-names.js';
import {
  comparisonSheetColumns,
  exportNotRatedValue,
  exportSheetName,
  finalizeReportWorkbook,
} from '../../export/tabular-text.js';
// Answer wording of the interface in the EU-KI-VO-Check exports (PDF, Word, Excel).
setAiActAnswerLabelOverlay(answerLabelFor);

const lang2 = (l) => (l === 'en' ? 'en' : 'de');
const uiLang = () => (getCurrentLanguage?.() === 'en' ? 'en' : 'de');

// Every PDF names the assessment version of the open document (header, cover, comparison), not a
// fallback: the interface has no version elements in the DOM, so it hands the version over.
function versionCtx() {
  const v = store.get('versioning') || {};
  const history = Array.isArray(v.history) ? v.history.length : 0;
  return { label: v.current || store.get('docVersion') || '', revision: history || 1 };
}
async function withVersion(fn) {
  setPdfVersionCtx(versionCtx());
  try {
    return await fn();
  } finally {
    setPdfVersionCtx(null);
  }
}

// ── KI-Risiko-Check ───────────────────────────────────────────────────────
// Handover of the interface to the risk report: linked measures with their register status.
// The technical traceability of the register stands in the document-information appendix of
// every report, so no option is needed for it.
const ANALYSIS_V2 = { plannedWithStatus: true };
export const analysisPdf = (lang) =>
  runReal(() => withVersion(() => exportAnalysisPdf(lang2(lang), ANALYSIS_V2)));

/** Comparison of the interface: the same rows as the view "Vergleich" (risiko/vergleich.js). */
async function v2Comparison() {
  const { comparison } = await import('../modules/risiko/vergleich.js');
  const c = comparison();
  if (!c.baseline) {
    toast(compareNote(), { kind: 'warning' });
    return null;
  }
  if (c.error) {
    toast(t('v2.risiko.cmp.calcFailed'), { kind: 'error' });
    return null;
  }
  return c;
}
export const comparisonPdf = (lang) =>
  runReal(async () => {
    const c = await v2Comparison();
    if (!c) return undefined;
    const l = lang2(lang);
    return withVersion(() =>
      exportAnalysisComparisonPdf(l, {
        ...ANALYSIS_V2,
        comparisonResults: c.rows,
        comparisonBaseline: c.baseline,
        reportTitle: tFor('v2.risiko.pdf.compareTitle', l),
      }),
    );
  });
/** Comparison workbook from the rows of the view, columns in the interface language. */
export const comparisonXlsx = () =>
  runReal(async () => {
    const c = await v2Comparison();
    if (!c) return undefined;
    if (!c.rows.length) {
      toast(t('comparison.exportNoResults'), { kind: 'warning' });
      return undefined;
    }
    const [
      { comparisonSheetRows, comparisonCurrentRows, comparisonInfoRows },
      { buildComparisonReferenceEvidenceRows },
    ] = await Promise.all([
      import('../modules/risiko/vergleich.js'),
      import('../../steps/step4-compare.js'),
    ]);
    const XLSX = await getXLSX();
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(comparisonSheetRows(c.rows, uiLang()));
    sheet['!cols'] = comparisonSheetColumns();
    XLSX.utils.book_append_sheet(wb, sheet, t('v2.risiko.cmp.xlsx.sheetComparison'));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(comparisonCurrentRows(c.rows, uiLang())),
      exportSheetName('currentAssessment', uiLang()),
    );
    const info = XLSX.utils.aoa_to_sheet(comparisonInfoRows(c.baseline, uiLang(), new Date(), c.rows));
    info['!cols'] = [{ wch: 30 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, info, exportSheetName('documentInfo', uiLang()));
    let refs = [];
    try {
      refs = buildComparisonReferenceEvidenceRows(c.rows, {
        baseline: c.baseline,
        language: uiLang(),
      });
    } catch (e) {
      console.warn('[comparison xlsx] references', e);
    }
    if (refs.length)
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(refs),
        t('v2.risiko.cmp.xlsx.sheetReferences'),
      );
    // Same text rules as every other table export: no dash
    // placeholders, no middle dots in the reference cells.
    finalizeReportWorkbook(wb, uiLang(), { emptyValue: exportNotRatedValue(uiLang()) });
    const name = buildFilename(exportFileLabel('threat', 'comparisonWorkbook', uiLang()), 'xlsx', {
      systemName: store.get('system.name') || store.get('project.name') || '',
    });
    XLSX.writeFile(wb, name);
    toast(t('toast.comparisonXlsxExported', { filename: name }), { kind: 'success' });
    return { name };
  });

// ── EU-KI-VO-Check ────────────────────────────────────────────────────────
export const aiactPdf = (lang, extra) =>
  runReal(() => withVersion(() => exportAiActPdf(lang2(lang), extra)));
export const aiactXlsx = () =>
  runReal(async () => (await import('../../export/excel-export.js')).exportAiActToExcel());
export const aiactJson = () =>
  runReal(async () =>
    (await import('../../export/eu-ai-act-state-export.js')).exportEuAiActStateJson(),
  );

/** Flowchart: the interface passes the decision path (number, question and answer of each step)
 *  from its own path rendering as `steps`; the risk class comes from the shared EU AI Act model
 *  (buildAiActModel). */
async function flowchartSvg(steps) {
  const locale = uiLang();
  let riskClass = '';
  let riskClassLabel = '';
  try {
    const m = buildAiActModel({ lang: locale });
    riskClass = m?.riskClass || '';
    riskClassLabel = m?.riskClassLabel || '';
  } catch (e) {
    console.warn('[flowchart] model', e);
  }
  // Rendered by modules/kivo/flowchart-svg.js with the shared flowchart texts (export.diagram.flowchart.*).
  const svg = decisionPathSvg({
    title: t('export.diagram.flowchart.title'),
    steps,
    result: riskClassLabel
      ? {
          label: `${t('export.diagram.flowchart.resultPrefix')}${riskClassLabel}`,
          tone: riskMeta(riskClass).tone,
        }
      : null,
    answerLabel: t('euAiAct.answer'),
    emptyNote: t('export.diagram.flowchart.empty'),
    locale,
  });
  return { svg, hasPath: steps.length > 0 };
}
function dataUrlToBlob(dataUrl) {
  const [meta, b64] = String(dataUrl || '').split(',');
  const mime = (meta.match(/data:([^;]+)/) || [])[1] || 'image/png';
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
export const flowchart = (format, steps) =>
  runReal(async () => {
    const { svg, hasPath } = await flowchartSvg(steps || []);
    if (format === 'png') {
      const url = await svgToPng(svg);
      if (!url) {
        toast(t('export.diagram.error'), { kind: 'error' });
        return undefined;
      }
      const name = releaseFileName(exportFileLabel('aiact', 'decisionPath', uiLang()), 'png');
      download(dataUrlToBlob(url), name);
      toast(
        hasPath
          ? t('export.diagram.flowchart.successPng')
          : t('export.diagram.flowchart.emptyToast'),
        { kind: hasPath ? 'success' : 'info' },
      );
      return { name };
    }
    const name = releaseFileName(exportFileLabel('aiact', 'decisionPath', uiLang()), 'svg');
    download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), name);
    toast(
      hasPath ? t('export.diagram.flowchart.successSvg') : t('export.diagram.flowchart.emptyToast'),
      { kind: hasPath ? 'success' : 'info' },
    );
    return { name };
  });

// ── DSGVO-Check ───────────────────────────────────────────────────────────
/** Obligations, notes and dual regulation (or "no verdict" without answers) are read when the export
 *  starts, together with the document it installs. */
export const gdprPdf = (lang) =>
  runReal(async () => {
    const { pdfExtras } = await import('../modules/dsgvo/engine.js');
    const v2Extras = pdfExtras(store.doc, lang2(lang));
    return withVersion(() => exportGdprPdf(lang2(lang), { v2Extras }));
  });
export const gdprXlsx = () =>
  runReal(async () => (await import('../../export/excel-export.js')).exportGdprToExcel());
export const gdprCsv = () =>
  runReal(async () => (await import('../../export/gdpr-csv.js')).exportGdprCsv());
export const gdprJson = () =>
  runReal(async () => (await import('../../steps/step6-dsgvo-report.js')).exportDSGVOStateJSON());

// ── Cross-module ──────────────────────────────────────────────────────────
/** Word report through export/docx-report-build.js (downloadDocxReports). Returns false on total failure. */
export const docx = ({ modules, mode, lang }) =>
  runReal(async () => {
    const { downloadDocxReports } = await import('../../export/docx-report-build.js');
    const { fileCount, results } = await downloadDocxReports({
      modules,
      mode: mode === 'per' || mode === 'per-module' ? 'per-module' : 'combined',
      lang: lang2(lang),
    });
    const failed = results.filter((r) => !r.ok);
    if (!failed.length) {
      toast(
        fileCount === 1
          ? t('docx.toast.exportedOne')
          : t('docx.toast.exportedMany', { count: fileCount }),
        { kind: 'success' },
      );
      return results;
    }
    failed.forEach((r) => console.warn('[docx] module failed', r.id, r.error));
    if (fileCount > 0) {
      toast(
        t('docx.toast.partial', {
          ok: fileCount,
          total: results.length,
          failed: failed.map((r) => r.id).join(', '),
        }),
        { kind: 'warning', ms: 9000 },
      );
      return results;
    }
    toast(t('docx.dialog.error'), { kind: 'error', ms: 8000 });
    return false;
  });
export const mapping = (profile) =>
  runReal(async () =>
    (await import('../../export/mapping-profile-run.js')).runMappingProfileExport(profile),
  );
const annexRun = () => import('../../export/annex-export-run.js');
export const annexPreview = () =>
  exclusiveExport(
    async () => {
      try {
        await installAppState();
      } catch {
        /* preview degrades to "all apply" */
      }
      return (await annexRun()).previewAnnexFormats();
    },
    { notice: false },
  );
export const annexBuild = (format) =>
  runReal(async () => (await annexRun()).buildAnnexExportDoc({ format }));
export const annexDownload = async (built) => (await annexRun()).downloadAnnexExportDoc(built);
export const combinedJson = () =>
  runReal(() => exportCombinedJson({ documentState: store.sessionDoc }));
/** Current threat catalog of the assessment: shared generator (exportCatalogJson) and its message. */
export const catalogJson = () => runReal(() => exportCatalogJson());

/**
 * Hand-over of the bundle reports: per report exactly what the single PDF export of the same report
 * receives from this interface (analysisPdf, aiactPdf with the wording of the EU-KI-VO-Check,
 * gdprPdf with obligations and dual regulation). Together with withVersion the reports in the
 * bundle name the assessment version and render the same content as the single reports.
 */
async function bundleReportOptions(lang) {
  const [{ pdfCopy }, { pdfExtras }] = await Promise.all([
    import('../modules/kivo/exports.js'),
    import('../modules/dsgvo/engine.js'),
  ]);
  return {
    threats: { ...ANALYSIS_V2 },
    euAiAct: { v2Copy: pdfCopy() },
    gdpr: { v2Extras: pdfExtras(store.doc, lang) },
  };
}

/** Evidence bundle: same call and messages as steps/step5-evidence-bundle-actions.js. */
export const evidenceBundle = () =>
  runReal(async () => {
    try {
      const { downloadEvidenceBundle } = await import('../../export/evidence-bundle-build.js');
      const lang = uiLang();
      const reportOptions = await bundleReportOptions(lang);
      const r = await withBuildBrand(() =>
        withVersion(() => downloadEvidenceBundle({ lang, reportOptions })),
      );
      toast(t('toast.evidenceBundleExported'), { kind: 'success', ms: 6500 });
      return r;
    } catch (err) {
      console.error('[evidence bundle]', err);
      toast(evidenceErrorMessage(err), { kind: 'error', ms: 8000 });
      return undefined;
    }
  });
function evidenceErrorMessage(err) {
  // MIRROR steps/step5-evidence-bundle-actions.js exportErrorMessage (not exported).
  if (err?.name !== 'EvidenceBundleArtifactError') return t('toast.evidenceBundleError');
  if (err.code === 'provenance-incomplete')
    return t('toast.evidenceBundleProvenanceIncomplete', {
      fields:
        (Array.isArray(err.details?.missing) ? err.details.missing.join(', ') : '') || err.code,
    });
  if (err.code === 'provenance-state-mismatch')
    return t('toast.evidenceBundleProvenanceMismatch', { field: err.details?.field || err.code });
  if (err.path) return t('toast.evidenceBundleArtifactError', { path: err.path });
  return t('toast.evidenceBundleError');
}
/** Verify a received bundle (no feature gate). */
export async function verifyBundleFile(file) {
  const { verifyResultToast } = await import('../../steps/step5-evidence-bundle-actions.js');
  const { verifyEvidenceBundleBytes } = await import('../../export/evidence-bundle-build.js');
  try {
    const result = await verifyEvidenceBundleBytes(new Uint8Array(await file.arrayBuffer()));
    const { message, type } = verifyResultToast(result);
    // Long enough to compare the hash with the one kept outside the package.
    toast(message, { kind: type, ms: 30000 });
    return result;
  } catch (err) {
    console.error('[evidence verify]', err);
    toast(
      t('toast.evidenceBundleVerifyFail', {
        detail: t('toast.evidenceBundleVerifyReason.readError'),
        reason: 'read-error',
      }),
      { kind: 'error', ms: 8000 },
    );
    return undefined;
  }
}
