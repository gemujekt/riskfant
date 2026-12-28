/**
 * @file export/docx-report-build.js
 * @module export/docx-report-build
 *
 * Browser orchestrator that renders the live assessment into Word
 * (.docx) reports, VISUALLY MATCHING the jsPDF reports in `pdf-report.js`.
 *
 * This module is the Word counterpart of `pdf-report.js`: it does NOT
 * recompute risk. It consumes the same authoritative export models the
 * PDF/XLSX consume (`buildThreatExportMatrix` records, `buildAiActModel`,
 * `buildGdprRows` + `buildGdprDsfaModel(...).dpia`) and lays them out over the
 * dependency-free OOXML writer in `docx-lite.js` (which itself stores the ZIP
 * via `zip-store.js`). No new dependency is added to the bundle.
 *
 * Composability: `buildDocxReports({ modules, mode, lang, now })` returns an
 * array of `{ id, filename, bytes }`. `mode:'combined'` yields ONE document
 * spanning the selected modules (with a real, updatable Word table of contents
 * when more than one module is present); `mode:'per-module'` yields N documents
 * (one per module), mirroring the two separate PDF export buttons.
 *
 * Visual parity (taken 1:1 from the PDF reports):
 *   - Cover: the EXECUTIVE masthead (white masthead + hairline + wordmark
 *     + report title + muted date line + system-metadata layout table) - NOT a
 *     solid accent band.
 *   - Headings: H1 = "N. Title" at the PDF 12 pt scale with the section-title
 *     accent rule; H2 sub-headings at 10 pt; using the `docx-lite` Heading1-3
 *     styles (Arial, ink #1A1A18).
 *   - Tables: light accent-tinted header (#F3E2DB) + dark bold ink text (#1A1A18) +
 *     thin grid (#D5DCE8) + zebra (#F8FAFD) - the PDF's `pdfTableHeadStyles`
 *     look, NOT a loud solid-accent header. Header cells are passed as objects
 *     so the writer applies the PDF header fill/ink instead of its own default.
 *   - Risk-cell colouring: the THREE distinct PDF palettes are preserved and
 *     never collapsed - `ANALYSIS_RISK_*` (threat bands), `AI_ACT_RISK_*` (EU
 *     AI Act classification cell), and `riskColor()` (single indicators).
 *
 * Report language: every emitted heading, table header, label, value and the
 * DSGVO DSFA verdict are rendered in the REPORT language (`lang`), independent
 * of the current UI language - exactly like the PDF's `tPdf`/`_l` pattern. Each
 * user-facing literal is resolved with `tFor(key, lang)` so it binds to the
 * REPORT language, never the UI language. The DSFA verdict + reason + WP248
 * criteria are resolved locally in the report language (see `dpiaVerdictLabel`
 * / `gdprDsfaVerdictFor` / `wp248CriterionLabel`) because the PDF's own
 * `dpiaStatusLabel` / `localizedDpiaExplanation` bind to the UI locale and
 * would mix languages here. The document `w:lang` is set to the report language
 * too (de-DE / en-US). The substantive table CONTENT is in the report language
 * as well: `buildCtx` threads `lang` into the shared model builders
 * (`buildThreatExportMatrix`/`buildPublicThreatExportMatrix` via `language`,
 * `buildAiActModel` and `buildGdprRows` via `lang`), so threat/EU-AI-Act/DSGVO
 * rows do not fall back to the UI language.
 *
 * Determinism: callers thread `now` (Date) through to `writeDocxBytes`, which
 * flows it into the core-properties timestamp AND the STORED-ZIP DOS time. The
 * production click path is intentionally wall-clock (a fresh `exportDate` per
 * `buildCombinedAssessmentPayload()`); byte-stable output requires an explicit
 * `now` and a fixed TZ. No wall-clock is read inside any block builder here.
 *
 * @see ./docx-lite.js          writer + builder (createDoc/writeDocxBytes)
 * @see ./pdf-report.js         visual reference (palettes, cover, headings)
 */

import {
  ANNEX_III_EXCEPTION_START_NOTE_DE,
  ANNEX_III_EXCEPTION_START_NOTE_EN,
  START_DATE_OPEN_LABELS,
  START_DATE_OPEN_STATUS,
} from '../data/eu-ai-act/annex-iii-exception-start.js';
import { transitionStatement } from '../data/eu-ai-act/transition-rule.js';
import { catalogLicenseTextKey } from './catalog-license.js';
import { exportFileLabel } from './export-file-names.js';
import { createDoc, writeDocxBytes, DOCX_MIME_TYPE } from './docx-lite.js';
import {
  flushExportState,
  downloadBlob,
  buildFilename,
  resolveExportAssessmentId,
} from './utils.js';
import { buildCombinedAssessmentPayload } from '../core/analysis-state-adapter.js';
import { buildPublicThreatExportMatrix } from './threat-risk-matrix.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from './measure-public-projection.js';
import {
  buildMeasureScopeMetadataRows,
  buildModuleMeasureReport,
  buildUnlinkedMeasureReport,
  measureOriginLabel,
  measureOwnerRoleLabel,
  measurePriorityLabel,
  measureReportText,
  measureStatusLabel,
  resolveMeasureExportItems,
  unlinkedMeasuresTitle,
} from './measure-report-tabular.js';
import { buildAiActModel, openFactLabels } from './xlsx/eu-ai-act-workbook.js';
import {
  aiActReviewReasonsLabel,
  aiActTokenLabel,
  completionLayerToken,
  localizeAiActArticleRef,
} from './xlsx/eu-ai-act-labels.js';
import { resolveNettoPlausibilityFindings } from '../measures/netto-plausibility-notice.js';
import {
  countReductionOnlyPlanned,
  countReductionWithoutMeasure,
} from '../measures/netto-plausibility.js';
import { getState } from '../core/state.js';
import { readRuntimeCustomThreats } from '../core/threat-runtime-state.js';
import { buildFriaReportSection } from '../data/eu-ai-act/fria.js';
import { buildGdprActionRows, buildGdprDsfaModel, buildGdprRows } from './xlsx/gdpr-workbook.js';
import { gdprCheckpointLabelKey } from './gdpr-findings.js';
import { localizeDsgvoArticleRef } from '../data/dsgvo/article-ref-i18n.js';
import { WP248 } from '../data/dsgvo/wp248-criteria.js';
import { brandName, brandPdfConfig } from '../brand/brand-loader.js';
import { confidentialityLabel } from './pdf/report-v2-shared.js';
import { getLogoSvg, svgToPng, parseSvgDimensions } from './pdf-report.js';
import { gdprDsfaVerdictFor } from './gdpr-dsfa-verdict.js';
import { tFor, getCurrentLanguage } from '../core/i18n.js';
import { verificationCode } from './provenance-labels.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { buildRiskMatrixViewModel, buildRiskLegend } from './diagram-svg.js';
import {
  getCatalog,
  numberFromStableThreatId,
  readRelevant,
  stableThreatIdFromNumber,
} from '../data/threats/index.js';
import { buildMatrixItem } from '../services/threat-assessment-status.js';
import { exportEmptyValue, formatExportDay } from './export-text-rules.js';
import { readSystemData } from '../core/system-data.js';
import { legalSourceVersionLabel, provenanceStateLabel } from './legal-source-text.js';
import { formatAiActPdfPublicStatus } from './pdf/report-aiact-public-details.js';
import { localizedMeasureTitle, resolvePlannedMeasureText } from './catalog-measure-text.js';
import {
  buildThreatReferenceEvidenceRows,
  referenceEvidenceDisplayIdentifier,
  referenceEvidenceLabels,
  referenceEvidencePublicationTitle,
} from './reference-evidence-view.js';

// ---------------------------------------------------------------------------
// Module identity. The dialog (step5-docx-export-actions.js) imports this list
// to render the module checkboxes; the order here is the document section order.
// ---------------------------------------------------------------------------
/** @type {ReadonlyArray<'analysis'|'aiact'|'dsgvo'>} */
export const DOCX_MODULES = Object.freeze(['analysis', 'aiact', 'dsgvo']);

// ---------------------------------------------------------------------------
// Visual-parity palettes (hex, bare RRGGBB for OOXML w:shd / w:color).
//
// THREE deliberately distinct palettes, each mirroring its `pdf-report.js`
// counterpart exactly. They are NOT interchangeable:
//   - ANALYSIS_RISK_* : threat-band cell colouring (PDF ANALYSIS_RISK_STYLES,
//     low/medium/high/critical). surfaceText is the colour to use for text on
//     a LIGHT surface; on the filled cell the `.text` colour is used.
//   - AI_ACT_RISK_*   : the EU AI Act "Risk Classification" value cell (PDF
//     AI_ACT_RISK_PALETTE). Keyed by the normalized class (model.riskClass).
//   - riskColor()     : single risk indicators only (PDF riskColor()); exposed
//     by docx-lite as DOCX_RISK_FILL - NOT used for tables here.
// ---------------------------------------------------------------------------

/** PDF ANALYSIS_RISK_STYLES -> hex. Threat inherent/residual band cells. */
const ANALYSIS_RISK_FILL = Object.freeze({
  low: 'E2E8F0', // [226,232,240]
  medium: 'FDE68A', // [253,230,138]
  high: 'FECACA', // [254,202,202]
  critical: '991B1B', // [153,27,27]
});
const ANALYSIS_RISK_TEXT = Object.freeze({
  low: '334155', // [51,65,85]
  medium: 'B45309', // [180,83,9]
  high: 'B91C1C', // [185,28,28]
  critical: 'FFFFFF', // [255,255,255] (text on the dark filled cell)
});

/** PDF AI_ACT_RISK_PALETTE -> hex. The classification value cell. */
const AI_ACT_RISK_FILL = Object.freeze({
  prohibited: 'FEF2F2', // [254,242,242]
  high: 'FFF7ED', // [255,247,237]
  limited: 'FFFBEB', // [255,251,235]
  manufacturerOnly: 'FFFBEB', // [255,251,235]
  gpaiModelSystemicRisk: 'F8FAFC', // [248,250,252]
  gpaiModel: 'F8FAFC', // [248,250,252]
  minimal: 'F0FDF4', // [240,253,244]
  authorisedRepresentative: 'F8FAFC', // [248,250,252]
  outOfScope: 'F8FAFC', // [248,250,252]
  excluded: 'F8FAFC', // [248,250,252]
});
const AI_ACT_RISK_TEXT = Object.freeze({
  prohibited: '991B1B', // [153,27,27]
  high: '9A3412', // [154,52,18]
  limited: '92400E', // [146,64,14]
  manufacturerOnly: '92400E', // [146,64,14]
  gpaiModelSystemicRisk: '475569', // [71,85,105]
  gpaiModel: '475569', // [71,85,105]
  minimal: '166534', // [22,101,52]
  authorisedRepresentative: '475569', // [71,85,105]
  outOfScope: '475569', // [71,85,105]
  excluded: '475569', // [71,85,105]
});

/** PDF DPIA status palette (muted, not traffic-light), as in pdf-report.js. */
const DPIA_STATUS_COLOR = Object.freeze({
  required: '942E2E', // [148,46,46]
  'presumed-required': '8C6414', // [140,100,20]
  recommended: '8C6414', // [140,100,20]
  'review-required': '8C6414', // [140,100,20]
  'not-applicable': '6B7280', // [107,114,128]
  'not-required': '475569', // [71,85,105]
  // DPIA required and in place (same muted green as the PDF, [46,110,70]).
  'in-place': '2E6E46',
});

// PDF table-header parity: light accent-tinted fill + dark bold ink (pdfTableHeadStyles).
// The writer's default header already uses this; header cells are still passed as
// objects so the fill/ink is explicit and stable across writer refactors.
const TABLE_HEADER_FILL = 'F3E2DB'; // accent mixed 16% into white (as in the PDF)
const KV_KEY_FILL = 'F1F5F9'; // key column panel (slate-100), matches the writer's key cells
const INK = '1A1A18'; // PDF headerTextColor [26,26,24]
const MUTED = '6E6E6E'; // PDF date/secondary grey [110,110,110]
const REASON_GREY = '505050'; // PDF secondary body grey [80,80,80]

// Provenance line constant - mirrors the PDF REPORT_VERSION (template revision).
const DOCX_REPORT_VERSION = '2.0.0';

// ---------------------------------------------------------------------------
// i18n helpers.
//
// Every user-facing literal in this module is an i18n key resolved through
// `tFor(key, lang)`, which returns the string in the REPORT language (`lang`),
// independent of the current UI language - exactly like the PDF's `tPdf`/`_l`
// pattern. The orchestrator owns a family of `export.docx.*` content keys; the
// five concepts the PDF also prints (`pdf.reportType.analysis`,
// `pdf.reportType.gdpr`, `pdf.aiact.riskClass`, `gdpr.pdf.dpiaContextExplanation`,
// `gdpr.pdf.assessmentProgressExplanation`) deliberately reuse the EXISTING PDF
// keys so the DOCX tracks the PDF wording in both report languages. WP248
// criterion labels (`gdpr.wp.1..9`) and the Art. 35(3) hard-trigger
// descriptions (`gdpr.art35.3a/3b/3c`) reuse their data-catalog keys too; both
// key families exist in both report languages.
// ---------------------------------------------------------------------------

/** Normalise the report language to a supported code. */
function normalizeLang(lang) {
  if (lang === 'en' || lang === 'de') return lang;
  return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
}

const dash = (value) => {
  const text = value == null ? '' : String(value).trim();
  return text.length ? text : '-';
};

function boolLabel(value, lang) {
  return tFor(value ? 'export.docx.common.yes' : 'export.docx.common.no', lang);
}

/** "Obligation title: requirement" of a requirement row; never the internal obligation key. */
function requirementText(item) {
  return [item.obligationTitle, item.requirement]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(': ');
}

/** Legal layer, binding effect and category of a requirement row in words (as the workbook). */
function requirementLayerText(item, lang) {
  const labels = [
    aiActTokenLabel('legalLayer', item.legalLayer, lang),
    aiActTokenLabel('bindingLevel', item.bindingLevel, lang),
    aiActTokenLabel('completionLayer', completionLayerToken(item), lang),
  ].filter(Boolean);
  if (item.completionRequired === false)
    labels.push(
      lang === 'de'
        ? 'freiwillig, nicht im Pflichtfortschritt'
        : 'voluntary, excluded from mandatory progress',
    );
  return [...new Set(labels)]
    .map((label, idx) => (idx === 0 ? label : label.charAt(0).toLowerCase() + label.slice(1)))
    .join(', ');
}

/** Review reasons of a requirement row in words (tokens never reach the report). */
function requirementReasonsText(item, lang) {
  return aiActReviewReasonsLabel(item.attestationReviewReasons, lang);
}

function moduleLabel(id, lang) {
  switch (id) {
    case 'analysis':
      return tFor('export.docx.module.analysis', lang);
    case 'aiact':
      return tFor('export.docx.module.aiact', lang);
    case 'dsgvo':
      return tFor('export.docx.module.dsgvo', lang);
    default:
      return id;
  }
}

function reportTitle(id, lang) {
  switch (id) {
    case 'analysis':
      return tFor('pdf.reportType.analysis', lang);
    case 'aiact':
      return tFor('export.docx.reportType.aiact', lang);
    case 'dsgvo':
      return tFor('pdf.reportType.gdpr', lang);
    default:
      return brandName();
  }
}

// ---------------------------------------------------------------------------
// DSGVO / DSFA verdict in the REPORT language.
//
// The PDF's exported `dpiaStatusLabel(status)` and `localizedDpiaExplanation()`
// both read the live UI locale (`getLocale()`), so using them here would print
// the verdict + reason in the UI language inside a report whose prose is in the
// REPORT language. These helpers reproduce that logic against the report `lang`
// so the verdict, reason and triggered criteria stay in-language.
// ---------------------------------------------------------------------------

/** DSFA status -> report-language label (mirrors PDF dpiaStatusLabel). */
function dpiaVerdictLabel(status, lang) {
  switch (status) {
    case 'required':
      return tFor('export.docx.dsfa.statusRequired', lang);
    case 'presumed-required':
      return tFor('export.docx.dsfa.statusPresumedRequired', lang);
    case 'recommended':
      return tFor('export.docx.dsfa.statusRecommended', lang);
    case 'review-required':
      return tFor('export.docx.dsfa.statusReviewRequired', lang);
    case 'not-applicable':
      return tFor('export.docx.dsfa.statusNotApplicable', lang);
    case 'not-required':
    default:
      return tFor('export.docx.dsfa.statusNotRequired', lang);
  }
}

// DSFA reason: the shared verdict (export/gdpr-dsfa-verdict.js) delegates to the lang-explicit
// `localizedDpiaExplanationFor(dpia, lang)` (no hand-copied second wording).

/**
 * WP248 criterion ID (e.g. 'C1') -> human-readable, report-language label
 * (e.g. "C1 - Bewertung oder Scoring (...)"). The DSFA model carries opaque IDs;
 * the PDF prints the descriptions, so the DOCX must too. Unknown IDs render the
 * bare ID. Criterion C{n} maps to the i18n key carried on the criterion as
 * `labelKey` (`gdpr.wp.{n}`); that key exists in both report languages.
 */
function wp248CriterionLabel(id, lang) {
  const code = String(id || '')
    .trim()
    .toUpperCase();
  const criterion = WP248.find((item) => String(item.id).toUpperCase() === code);
  if (!criterion) return code;
  const text = criterion.labelKey ? tFor(criterion.labelKey, lang) : '';
  return text ? `${code}: ${text}` : code;
}

/**
 * WP248 criterion answer status -> report-language label. Same wording as the
 * PDF and the XLSX WP-248 sheet (Ja / Nein / Nicht anwendbar / Offen) so
 * the export formats never diverge for the same determination.
 */
function wp248StatusLabel(status, lang) {
  if (status === 'yes') return tFor('gdpr.yes', lang);
  if (status === 'derived') return tFor('gdpr.wp248Derived', lang);
  if (status === 'no') return tFor('gdpr.no', lang);
  if (status === 'na') return tFor('gdpr.notApplicable', lang);
  return tFor('gdpr.open', lang);
}

// ---------------------------------------------------------------------------
// TOC labels in the report language. Passed to createDoc so the writer's TOC
// heading + update hint are not hard-coded English.
// ---------------------------------------------------------------------------
function tocLabels(lang) {
  return {
    heading: tFor('export.docx.toc.heading', lang),
    hint: tFor('export.docx.toc.hint', lang),
  };
}

// ---------------------------------------------------------------------------
// Table-header helper. Wraps each header label as a cell descriptor carrying
// the PDF header fill + ink, so the rendered header matches the PDF's
// light-tint-with-dark-text style instead of a solid accent header.
// ---------------------------------------------------------------------------
function headerCells(labels) {
  return labels.map((text) => ({ text, fill: TABLE_HEADER_FILL, color: INK, bold: true }));
}

/**
 * Even column-width split across the printable area, honouring relative
 * weights when supplied. Portrait printable ~9865 twips (18 mm margins),
 * landscape ~14600 (the writer normalises whatever we pass to the page width,
 * so weights are sufficient and exact twip totals are not required).
 *
 * @param {number} count    column count
 * @param {number[]} [weights] optional relative weights (length === count)
 * @param {boolean} [landscape]
 * @returns {number[]}
 */
function deriveWidths(count, weights, landscape) {
  const total = landscape ? 14600 : 9865;
  if (Array.isArray(weights) && weights.length === count) {
    const sum = weights.reduce((a, b) => a + (Number(b) || 0), 0) || count;
    return weights.map((w) => Math.max(1, Math.round(((Number(w) || 0) / sum) * total)));
  }
  return Array.from({ length: count }, () => Math.round(total / count));
}

/**
 * Readable scope summary of a module's measures: cut-off date, register
 * population and module count. The machine record (policy ID, scope rule,
 * diagnostics JSON) stays in the tabular exports and the evidence package; a
 * Word report is read by people.
 */
function measureScopeSummaryRows(metadataRows, report, ctx, lang) {
  const items = Array.isArray(report?.items) ? report.items : [];
  const asOf = ctx.measureSnapshot?.asOf || report?.scope?.asOf || '';
  const asOfDay = formatExportDay(asOf, lang);
  const sourceCount = Array.isArray(ctx.measureSnapshot?.items)
    ? ctx.measureSnapshot.items.length
    : Number(report?.sourceCount) || 0;
  const rows = [];
  if (asOfDay) rows.push([tFor('export.docx.measures.asOf', lang), asOfDay]);
  rows.push([tFor('export.docx.measures.registerCount', lang), String(sourceCount)]);
  rows.push([tFor('export.docx.measures.moduleCount', lang), String(items.length)]);
  return rows;
}

/**
 * Planned measures of one threat row in the export language: catalog texts
 * follow the report language like in the PDF (shared rule in
 * catalog-measure-text.js); own texts stay as entered. The status in brackets
 * is the one of the PDF (planned-measure-state.js, set by the threat record).
 */
function plannedMeasuresText(record, lang) {
  let items = [];
  try {
    items = JSON.parse(record?.plannedMitigationDetailsJson || '[]');
  } catch {
    items = [];
  }
  const catalogThreats = Array.isArray(getCatalog()?.threats) ? getCatalog().threats : [];
  const keys = referenceIdentityKeys(record);
  const threat = catalogThreats.find((candidate) =>
    [...referenceIdentityKeys(candidate)].some((key) => keys.has(key)),
  );
  const texts = items
    .map((item) => [resolvePlannedMeasureText(item, threat, lang), item.statusLabel])
    .filter(([text]) => text)
    .map(([text, status]) => `${text} (${status})`);
  return texts.length ? texts.join('; ') : String(record?.plannedMitigations ?? '');
}

function measureOwnerText(item, lang) {
  return [
    item?.owner?.name,
    measureOwnerRoleLabel(item?.owner?.role, lang),
    item?.owner?.email,
    item?.owner?.userId,
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(' | ');
}

function measureRiskAcceptanceText(item) {
  const acceptance = item?.riskAcceptance;
  if (!acceptance) return '';
  return [acceptance.acceptedBy, acceptance.acceptedAt, acceptance.reason]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(' | ');
}

/** Register table and one detail block per measure. */
function writeMeasureRegister(doc, items, lang, publicMode) {
  const registerHeaders = [
    tFor('export.measures.id', lang),
    tFor('measures.field.title', lang),
    tFor('measures.field.status', lang),
    tFor('measures.field.priority', lang),
    ...(publicMode ? [] : [tFor('measures.field.owner', lang)]),
    tFor('measures.field.dueDate', lang),
  ];
  doc.table({
    headers: headerCells(registerHeaders),
    rows: items.map((item) => [
      dash(item.id),
      dash(localizedMeasureTitle(item, lang)),
      measureStatusLabel(item.status, lang),
      dash(measurePriorityLabel(item.priority, lang)),
      ...(publicMode ? [] : [dash(item.owner?.name || item.owner?.email || item.owner?.userId)]),
      item.reportScope?.isOverdue === true
        ? `${dash(item.dueDate)} (${tFor('export.measures.overdue', lang)})`
        : dash(item.dueDate),
    ]),
    widths: publicMode
      ? deriveWidths(5, [17, 35, 16, 13, 19], false)
      : deriveWidths(6, [16, 31, 15, 11, 16, 16], false),
  });

  for (const item of items) {
    // Title in the export language like the PDF, identifier in brackets.
    doc.heading(`${dash(localizedMeasureTitle(item, lang))} (${dash(item.id)})`, 3);
    if (!publicMode && String(item.description || '').trim()) {
      doc.paragraph([{ text: String(item.description), color: REASON_GREY, size: 17 }]);
    }
    const publicDetails = [
      [tFor('measures.field.status', lang), measureStatusLabel(item.status, lang)],
      [tFor('measures.field.priority', lang), dash(measurePriorityLabel(item.priority, lang))],
      [tFor('measures.field.dueDate', lang), dash(item.dueDate)],
      [tFor('measures.field.origin', lang), dash(measureOriginLabel(item.origin, lang))],
    ];
    const technicalDetails = [
      [tFor('measures.field.owner', lang), dash(measureOwnerText(item, lang))],
      [tFor('measures.field.assessment', lang), dash(item.assessmentId)],
      [tFor('measures.field.system', lang), dash(item.systemId)],
      [tFor('pdf.measures.riskAcceptance', lang), dash(measureRiskAcceptanceText(item))],
      [
        tFor('export.docx.measures.createdUpdated', lang),
        `${dash(item.createdAt)} | ${dash(item.updatedAt)}`,
      ],
    ];
    doc.keyValue(publicMode ? publicDetails : [...publicDetails, ...technicalDetails]);
  }
}

/** Measures without a link to a threat, an obligation or a checkpoint; nothing when there are none. */
function writeUnlinkedMeasureSection(doc, ctx) {
  const report = ctx.unlinkedMeasures;
  if (!report?.items?.length) return;
  const { lang } = ctx;
  doc.heading(unlinkedMeasuresTitle(lang), 2);
  doc.paragraph([{ text: tFor('export.measures.unlinkedIntro', lang), color: MUTED, size: 17 }]);
  writeMeasureRegister(doc, report.items, lang, ctx.shareablePolicy === true);
}

/** Render one module projection; recommendations/checklists remain separate. */
function writeModuleMeasureSection(doc, ctx, module) {
  const { lang } = ctx;
  const publicMode = ctx.shareablePolicy === true;
  const report = ctx.measureReports?.[module];
  if (!report) return;
  const items = Array.isArray(report.items) ? report.items : [];
  const summary = report.summary || {};

  doc.heading(tFor('export.docx.measures.title', lang), 2);
  const metadataRows = buildMeasureScopeMetadataRows(report, {
    module,
    lang,
    measureSnapshot: ctx.measureSnapshot,
    public: publicMode,
  });
  doc.keyValue(measureScopeSummaryRows(metadataRows, report, ctx, lang));
  doc.paragraph([
    {
      text: measureReportText(
        'export.measures.summary',
        lang,
        lang === 'en'
          ? 'Total: {total} | Overdue: {overdue} | Terminal: {terminal}'
          : 'Gesamt: {total} | Überfällig: {overdue} | Abgeschlossen: {terminal}',
        {
          total: Number(summary.total) || 0,
          overdue: Number(summary.overdue) || 0,
          terminal: Number(summary.terminal) || 0,
        },
      ),
      bold: true,
      color: INK,
      size: 17,
    },
  ]);

  if (!items.length) {
    doc.paragraph([
      {
        text: measureReportText(
          report.availability?.complete === false
            ? 'export.measures.unavailable'
            : 'export.measures.emptyModule',
          lang,
          report.availability?.complete === false
            ? lang === 'en'
              ? 'The measures population could not be loaded completely.'
              : 'Der Maßnahmenbestand konnte nicht vollständig geladen werden.'
            : lang === 'en'
              ? 'No registered measures for this module.'
              : 'Keine angelegten Maßnahmen für dieses Modul.',
        ),
        color: MUTED,
        size: 17,
      },
    ]);
    return;
  }

  writeMeasureRegister(doc, items, lang, publicMode);
}

// ===========================================================================
// SECTION: ANALYSE / THREATS
//
// Curated audit subset from records[] (NEVER the full flat column dump) + an
// executive risk-posture line. Residual/inherent band cells are colour-coded
// with ANALYSIS_RISK_* (mirroring the PDF threat-band palette). The table is
// fitted to the portrait printable width (see the rationale at the table call).
// ===========================================================================

// Audit-table columns: ordered, curated keys from the threat record. Each entry
// is [recordKey, i18n header key, relativeWidth].
const THREAT_COLUMNS = Object.freeze([
  ['threatId', 'export.docx.table.threatId', 7],
  ['threatName', 'export.docx.table.threatName', 20],
  ['lifecyclePhase', 'export.docx.table.lifecyclePhase', 13],
  ['relevance', 'export.docx.table.relevance', 9],
  ['inherentRiskLabel', 'export.docx.table.inherentRisk', 11],
  ['residualRiskLabel', 'export.docx.table.residualRisk', 11],
  ['plannedMitigations', 'export.docx.table.plannedMitigations', 18],
  ['riskJustification', 'export.docx.table.riskJustification', 16],
]);

const BAND_RANK = Object.freeze({ low: 0, medium: 1, high: 2, critical: 3 });

/**
 * Executive risk-posture sentence: the highest residual band present and how
 * many threats sit above "low". Mirrors the PDF's "Residual Posture" snapshot.
 * While threats are undecided the sentence says so first, like the PDF status.
 */
function riskPostureLine(records, lang) {
  const posture = residualPosture(records, lang);
  const open = records.filter((record) => record?.isRelevant === '').length;
  if (!open) return posture;
  const key = open === 1 ? 'analysisOpenOne' : 'analysisOpen';
  const count = { count: open, total: records.length };
  return `${tFor(`export.docx.section.${key}`, lang, count)} ${posture}`;
}

function residualPosture(records, lang) {
  let topRank = -1;
  let topBand = '';
  let aboveLow = 0;
  for (const record of records) {
    const band = String(record?.residualRiskBand || '').toLowerCase();
    const rank = BAND_RANK[band];
    if (rank === undefined) continue;
    if (rank > 0) aboveLow += 1;
    if (rank > topRank) {
      topRank = rank;
      topBand = band;
    }
  }
  if (topRank < 0) {
    return tFor('export.docx.section.analysisPostureNone', lang);
  }
  const bandLabel = tFor(
    `export.docx.band.${BAND_RANK[topBand] === undefined ? 'low' : topBand}`,
    lang,
  );
  return tFor('export.docx.section.analysisPosture', lang, { band: bandLabel, count: aboveLow });
}

/** Build one curated audit row, colouring the inherent/residual cells by band. */
function threatRow(record, lang) {
  return THREAT_COLUMNS.map(([key]) => {
    const value =
      key === 'plannedMitigations'
        ? plannedMeasuresText(record, lang)
        : key === 'riskJustification'
          ? record?.riskJustification || record?.nonRelevanceJustification
          : record?.[key];
    const text = value == null ? '' : String(value);
    if (key === 'inherentRiskLabel' || key === 'residualRiskLabel') {
      // A panel that is not assessed has no band; the cell names the
      // status instead (threat-risk-matrix status label), never a band.
      const statusKey =
        key === 'inherentRiskLabel' ? 'inherentAssessmentStatus' : 'residualAssessmentStatus';
      const statusLabelKey = `${statusKey}Label`;
      if (record?.[statusKey] && record[statusKey] !== 'assessed') {
        return String(record?.[statusLabelKey] || '');
      }
      const bandKey = key === 'inherentRiskLabel' ? 'inherentRiskBand' : 'residualRiskBand';
      const band = String(record?.[bandKey] || '').toLowerCase();
      const fill = ANALYSIS_RISK_FILL[band];
      if (fill) {
        return { text, fill, color: ANALYSIS_RISK_TEXT[band] || INK, bold: true };
      }
    }
    return text;
  });
}

// Keep the Word reference appendix on the same fail-closed projection used by
// PDF and workbook exports. The matrix records intentionally contain only flat
// display strings, while exact resolution is additionally bound to the full
// catalogue threat semantics. Therefore the projection receives the active
// catalogue object (or the exact runtime custom object) whenever one exists.
// A missing source falls back to a minimal display object, which necessarily
// fails semantic binding and remains explicitly unverified.
export const REFERENCE_MAPPING_FIELDS = Object.freeze([
  ['owasp', 'owasp', 'owaspMapping'],
  ['nist', 'nist', 'nistMapping'],
  ['mitre', 'mitre', 'mitreMapping'],
  ['euAiAct', 'eu_ai_act', 'euAiActMapping'],
  ['gdpr', 'gdpr', 'gdprMapping'],
  ['iso42001', 'iso42001', 'iso42001Mapping'],
  ['iso27001', 'iso27001', 'iso27001Mapping'],
  ['bsi', 'bsi', 'bsiMapping'],
  ['biml', 'biml', 'bimlMapping'],
  // Reference evidence comes from structured `mappings` only. No flat field
  // and no flat record column exist for these frameworks.
  ['cosai', null, null],
  ['owaspAiExchange', null, null],
  ['mitAiRisk', null, null],
  ['etsi', null, null],
  ['gpaiCop', null, null],
  ['dora', null, null],
  ['iasr', null, null],
  ['enisa', null, null],
]);

function referenceMappingEntries(value, { joinedRecord = false } = {}) {
  const items = Array.isArray(value) ? value.flat(Infinity) : [value];
  return items
    .flatMap((item) =>
      joinedRecord && typeof item === 'string' ? item.split(/(?<!\s)\s+\|\s+/g) : [item],
    )
    .map((item) => String(item ?? '').trim())
    .filter((item) => item && item !== '-' && item.toUpperCase() !== 'N/A');
}

export function normalizedReferenceThreat(threat, record, custom) {
  const source = threat && typeof threat === 'object' ? threat : {};
  const sourceMappings =
    source.mappings && typeof source.mappings === 'object' ? source.mappings : {};
  const mappings = {};

  for (const [frameworkId, flatKey, recordKey] of REFERENCE_MAPPING_FIELDS) {
    let entries = referenceMappingEntries(
      sourceMappings[frameworkId] ?? (flatKey ? sourceMappings[flatKey] : undefined),
    );
    if (!entries.length && flatKey) entries = referenceMappingEntries(source[flatKey]);
    if (!entries.length && recordKey) {
      entries = referenceMappingEntries(record?.[recordKey], { joinedRecord: true });
    }
    if (entries.length) mappings[frameworkId] = entries;
  }

  const recordStableId = String(record?.stableThreatId || '').trim();
  const recordNumber = Number(record?.threatId);
  return {
    ...source,
    id:
      source.id ||
      recordStableId ||
      (Number.isInteger(recordNumber) && recordNumber > 0
        ? stableThreatIdFromNumber(recordNumber)
        : String(record?.threatId || '')),
    number:
      source.number ||
      (Number.isInteger(recordNumber) && recordNumber > 0 ? recordNumber : ''),
    custom,
    mappings,
  };
}

function referenceIdentityKeys(value) {
  const keys = new Set();
  const add = (item) => {
    const text = String(item ?? '').trim();
    if (text) keys.add(text.toUpperCase());
  };
  add(value?.stableThreatId);
  add(value?.assessmentStateKey);
  add(value?.id);
  add(value?.number);
  add(value?.threatId);

  for (const item of [...keys]) {
    const number = numberFromStableThreatId(item) || Number(item);
    if (Number.isInteger(number) && number > 0) {
      add(number);
      add(stableThreatIdFromNumber(number));
    }
  }
  return keys;
}

function isCustomThreatRecord(record) {
  const value = String(record?.customThreat || '')
    .trim()
    .toLowerCase();
  return value === 'yes' || value === 'ja' || value === 'true';
}

function sourceThreatForReferenceRecord(record, catalogThreats, customThreats) {
  const custom = isCustomThreatRecord(record);
  const recordKeys = referenceIdentityKeys(record);
  const candidates = custom
    ? [
        ...customThreats.map((threat) => ({ ...threat, custom: true })),
        ...catalogThreats.filter((threat) => threat?.custom === true),
      ]
    : catalogThreats.filter((threat) => threat?.custom !== true);

  const source = candidates.find((threat) =>
    [...referenceIdentityKeys(threat)].some((key) => recordKeys.has(key)),
  );
  return normalizedReferenceThreat(source, record, custom);
}

function buildDocxReferenceEvidenceRows(records, lang) {
  const catalog = getCatalog();
  // Retired (merged) threats keep resolving their reference evidence.
  const catalogThreats = [
    ...(Array.isArray(catalog?.threats) ? catalog.threats : []),
    ...(Array.isArray(catalog?.retiredThreats) ? catalog.retiredThreats : []),
  ];
  let customThreats = [];
  try {
    customThreats = readRuntimeCustomThreats();
  } catch {
    customThreats = [];
  }

  return records.flatMap((record) => {
    const threat = sourceThreatForReferenceRecord(record, catalogThreats, customThreats);
    return buildThreatReferenceEvidenceRows(threat, { language: lang }).map((evidence) => ({
      evidence,
      threatId:
        String(record?.stableThreatId || '').trim() || String(record?.threatId || '').trim(),
      threatName: String(record?.threatName || '').trim(),
    }));
  });
}

function threatReferenceEvidenceRow(item, lang) {
  const row = item.evidence;
  const publication = [row.publicationLabel, referenceEvidencePublicationTitle(row, lang)]
    .filter(Boolean)
    .join(', ');
  // "Lieferkette: Infrastruktur (T-001)": the name reads like in the
  // interface, the identifier follows in brackets.
  const threat = item.threatName
    ? `${item.threatName}${item.threatId ? ` (${item.threatId})` : ''}`
    : item.threatId;
  return [
    threat,
    row.framework,
    publication,
    row.frameworkVersion,
    referenceEvidenceDisplayIdentifier(row),
  ];
}

function writeThreatReferenceEvidenceAppendix(doc, records, lang) {
  const evidenceRows = buildDocxReferenceEvidenceRows(records, lang);
  const labels = referenceEvidenceLabels(lang);
  const headers = [
    labels.threat,
    labels.framework,
    labels.publication,
    labels.frameworkVersion,
    labels.officialIdentifier,
  ];

  doc.heading(tFor('threat.references.title', lang), 2);
  doc.paragraph([{ text: tFor('threat.references.intro', lang), color: MUTED, size: 17 }]);
  doc.portraitSection({ continuous: false });
  doc.table({
    headers: headerCells(headers),
    rows: evidenceRows.map((row) => threatReferenceEvidenceRow(row, lang)),
    widths: deriveWidths(headers.length, [26, 16, 30, 12, 16], false),
  });
  doc.landscapeSection({ continuous: false });
}

// ---------------------------------------------------------------------------
// Visual risk matrix (inherent + residual), matching the PDF's
// `drawSingleRiskMatrix` panels and the standalone SVG/PNG export. Reuses the
// SAME model-generic view-model builder the SVG export uses
// (`buildRiskMatrixViewModel`/`buildRiskLegend` from `./diagram-svg.js`) so the
// matrix layout, cell grouping and risk-band colours never drift between the
// three surfaces (PDF, SVG/PNG, DOCX). Works for BOTH the 5x5 LTO x VF
// heatmap (riskfant-default) and the generic 2-axis matrix mode (e.g. iso-3x3
// Wahrscheinlichkeit x Auswirkung) because `buildRiskMatrixViewModel` already
// branches on the active model's storage/visualization type.
// ---------------------------------------------------------------------------

/** Convert an [r,g,b] triple (as emitted by diagram-svg.js cells) to a bare hex string for docx-lite. */
function rgbToHex(triple) {
  const [r, g, b] = Array.isArray(triple) ? triple : [0, 0, 0];
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  return [r, g, b]
    .map((n) => clamp(n).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/**
 * Reconstruct the `evaluated` array `buildRiskMatrixViewModel` expects
 * ({ entry, inherent, residual }, one per RELEVANT threat) from the already-
 * computed threat-export records the DOCX orchestrator holds in
 * `ctx.threatRecords` - the SAME authoritative source the curated audit table
 * (`threatRow`) reads. This avoids re-deriving relevance/scores a third time:
 * each record's `assessmentStateJson` carries the raw persisted entry, so the
 * status resolver (`buildMatrixItem`) re-derives panel status, axis values,
 * score and band for the active risk model, identical to the live Step-3
 * heatmap and the PDF matrix. Only assessed panels are drawn; the rest is
 * counted in the legend note.
 */
function evaluatedThreatsFromRecords(records, model = getActiveRiskModel()) {
  const out = [];
  for (const record of records) {
    let entry = null;
    try {
      const raw = record?.assessmentStateJson;
      entry = raw ? JSON.parse(raw) : null;
    } catch {
      entry = null;
    }
    if (!entry || typeof entry !== 'object') continue;
    if (readRelevant(entry) !== true) continue;
    out.push(buildMatrixItem(entry, model));
  }
  return out;
}

/**
 * The heatmap statement under a panel that leaves applicable threats out
 * (same text and count as the on-screen heatmap and the SVG export).
 */
function riskMatrixExcludedParagraph(doc, vm) {
  if (!vm?.excludedNote) return;
  doc.paragraph([{ text: vm.excludedNote, color: INK, size: 16 }], { before: 2, after: 2 });
}

/** One matrix panel (inherent or residual) as a docx-lite DATA table spec. */
function riskMatrixPanelTable(vm) {
  const headers = ['', ...vm.xLabels];
  const rows = vm.yLabels.map((yLabel, r) => [
    { text: yLabel, bold: true, color: INK, fill: KV_KEY_FILL },
    ...vm.rows[r].map((cell) =>
      cell.empty
        ? { text: '', fill: rgbToHex(cell.fill) }
        : {
            text: cell.label,
            fill: rgbToHex(cell.fill),
            color: rgbToHex(cell.text),
            bold: true,
            align: 'center',
          },
    ),
  ]);
  const colCount = headers.length;
  // First column (row axis labels) a bit wider than the square-ish cell columns.
  const weights = [22, ...Array.from({ length: colCount - 1 }, () => 78 / (colCount - 1))];
  return { headers: headerCells(headers), rows, widths: deriveWidths(colCount, weights, false) };
}

/**
 * Render the inherent + residual risk-matrix panels plus the risk-band legend,
 * positioned at the same point in the report the PDF renders
 * `drawSingleRiskMatrix` (right after the intro paragraph, before the curated
 * threat table). No-ops (prints the "no relevant threats" note instead) when
 * there is nothing to plot, mirroring `drawAnalysisRiskMatrices`.
 */
function buildRiskMatrixDocxSection(doc, records, lang) {
  const model = getActiveRiskModel();
  const evaluated = evaluatedThreatsFromRecords(records, model);
  doc.heading(tFor('export.diagram.matrix.title', lang), 2);
  if (!evaluated.length) {
    doc.paragraph([
      { text: tFor('export.docx.section.analysisPostureNone', lang), color: MUTED, size: 17 },
    ]);
    return;
  }
  const t = (key, params) => tFor(key, lang, params);
  const inherentVm = buildRiskMatrixViewModel({
    evaluated,
    kind: 'inherent',
    model,
    t,
    locale: lang,
  });
  const residualVm = buildRiskMatrixViewModel({
    evaluated,
    kind: 'residual',
    model,
    t,
    locale: lang,
  });

  // The axes are named in words; the table ticks carry the levels.
  doc.paragraph(
    [
      {
        text: tFor('export.docx.matrix.axes', lang, {
          rows: inherentVm.yTitle,
          columns: inherentVm.xTitle,
        }),
        color: MUTED,
        size: 16,
      },
    ],
    { before: 2, after: 2 },
  );
  doc.paragraph(
    [{ text: tFor('export.diagram.matrix.inherent', lang), bold: true, color: INK, size: 17 }],
    { before: 2, after: 2 },
  );
  doc.table(riskMatrixPanelTable(inherentVm));
  riskMatrixExcludedParagraph(doc, inherentVm);
  doc.paragraph(
    [{ text: tFor('export.diagram.matrix.residual', lang), bold: true, color: INK, size: 17 }],
    { before: 8, after: 2 },
  );
  doc.table(riskMatrixPanelTable(residualVm));
  riskMatrixExcludedParagraph(doc, residualVm);

  const legend = buildRiskLegend({ t, locale: lang });
  if (legend.length) {
    // Only the swatch carries the (light) cell fill; the label stays in ink so
    // it remains readable on white (a light fill as text colour fell to ~1.2:1).
    doc.paragraph(
      legend.flatMap((band, idx) => [
        { text: `${idx > 0 ? '   ' : ''}■ `, color: rgbToHex(band.fill), bold: true, size: 16 },
        { text: band.label, color: INK, size: 16 },
      ]),
      { before: 2, after: 4 },
    );
  }
  doc.paragraph([{ text: tFor('export.diagram.matrix.note', lang), color: MUTED, size: 15 }], {
    after: 8,
  });
}

async function writeAnalysisSection(doc, ctx) {
  const { lang } = ctx;
  const matrix = ctx.threatRecords || { records: [] };
  const records = Array.isArray(matrix.records) ? matrix.records : [];

  doc.heading(`1. ${moduleLabel('analysis', lang)}`, 1, { bookmark: 'docx-analysis' });
  doc.paragraph([{ text: riskPostureLine(records, lang), bold: true, color: INK, size: 18 }]);
  // Same plausibility rule and count as the PDF and step 3.
  for (const [key, value] of [
    ['analysisPlausibility', ctx.reductionWithoutMeasureCount],
    ['analysisPlannedOnly', ctx.reductionOnlyPlannedCount],
  ]) {
    const count = Number(value) || 0;
    if (!count) continue;
    const text = tFor(`export.docx.section.${key}${count === 1 ? 'One' : ''}`, lang, { count });
    doc.paragraph([{ text, color: INK, size: 17 }]);
  }
  doc.paragraph([
    {
      text: tFor('export.docx.section.analysisIntro', lang),
      color: MUTED,
      size: 17,
    },
  ]);

  // Visual risk matrix (inherent + residual), positioned exactly where the PDF
  // renders `drawSingleRiskMatrix`: right after the intro, before the curated
  // audit table below.
  buildRiskMatrixDocxSection(doc, records, lang);

  const labels = THREAT_COLUMNS.map(([, header]) => tFor(header, lang));
  const weights = THREAT_COLUMNS.map(([, , w]) => w);
  // The threat table is wide (8 curated columns). Render it in its OWN landscape
  // section - matching the PDF's landscape threat table "for legibility" - so the
  // columns get room and the headers do not wrap mid-word. The portrait
  // section break BEFORE keeps the cover/heading/intro portrait; the landscape
  // section break AFTER returns the following content to portrait. Both are
  // new-page breaks (an orientation change cannot be a continuous break). The
  // orchestrator skips its inter-section page break after analysis so the next
  // section does not land on a blank page (the closing break already turned one).
  doc.portraitSection({ continuous: false });
  doc.table({
    headers: headerCells(labels),
    rows: records.map((record) => threatRow(record, lang)),
    widths: deriveWidths(labels.length, weights, true),
    landscape: true,
  });
  doc.landscapeSection({ continuous: false });
  writeModuleMeasureSection(doc, ctx, 'threat');
  writeUnlinkedMeasureSection(doc, ctx);
  writeThreatReferenceEvidenceAppendix(doc, records, lang);
}

// ===========================================================================
// SECTION: EU AI ACT
//
// Full model render: classification summary (with the risk-class value cell
// colour-coded via AI_ACT_RISK_*), Art. 5 prohibited status, high-risk basis,
// the auditable decision path table, the obligations roadmap table, and the
// user-input answers table (Article column retained).
// ===========================================================================

async function writeAiActSection(doc, ctx) {
  const { lang } = ctx;
  const model = ctx.aiModel || {};
  const compliance = model.compliance || { checkedCount: 0, totalCount: 0, pct: 0 };

  doc.heading(`${ctx.sectionNo}. ${moduleLabel('aiact', lang)}`, 1, { bookmark: 'docx-aiact' });

  // --- Classification summary (key/value; risk-class value cell colour-coded).
  doc.heading(tFor('export.docx.aiact.classification', lang), 2);
  const classKey = String(model.riskClass || '');
  const classFill = AI_ACT_RISK_FILL[classKey];
  const open = openFactLabels(model);
  doc.table({
    headers: [],
    rows: [
      [
        { text: tFor('pdf.aiact.riskClass', lang), bold: true, color: INK, fill: KV_KEY_FILL },
        classFill
          ? {
              text: dash(model.riskClassLabel),
              fill: classFill,
              color: AI_ACT_RISK_TEXT[classKey] || INK,
              bold: true,
            }
          : { text: dash(model.riskClassLabel), color: INK },
      ],
      ...(open.length
        ? [
            [
              {
                text: tFor('pdf.v3.ai.decOpenFactsT', lang),
                bold: true,
                color: INK,
                fill: KV_KEY_FILL,
              },
              { text: tFor('pdf.v3.ai.openFactsNote', lang, { 0: open.join(', ') }), color: INK },
            ],
          ]
        : []),
      [
        { text: tFor('export.docx.aiact.role', lang), bold: true, color: INK, fill: KV_KEY_FILL },
        { text: dash(model.entityTypeLabel), color: INK },
      ],
      [
        {
          text: tFor('export.docx.aiact.highRisk', lang),
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        { text: boolLabel(model.highRisk === true, lang), color: INK },
      ],
      [
        {
          text: tFor('export.docx.aiact.highRiskBasis', lang),
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        { text: dash((model.highRiskBasis || []).join('; ')), color: INK },
      ],
      [
        {
          text: tFor('export.docx.aiact.prohibited', lang),
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        model.prohibited === true
          ? {
              text: boolLabel(true, lang),
              fill: AI_ACT_RISK_FILL.prohibited,
              color: AI_ACT_RISK_TEXT.prohibited,
              bold: true,
            }
          : { text: boolLabel(false, lang), color: INK },
      ],
      [
        {
          text: `${tFor('export.docx.aiact.requirements', lang)} (${lang === 'de' ? 'operativ' : 'operative'})`,
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        {
          text: tFor('export.docx.aiact.countOfPct', lang, {
            done: compliance.checkedCount || 0,
            total: compliance.totalCount || 0,
            pct: compliance.pct || 0,
          }),
          color: INK,
        },
      ],
      [
        {
          text: lang === 'de' ? 'Vorbereitung auf künftiges Recht' : 'Readiness for future law',
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        {
          text: tFor('export.docx.aiact.countOfPct', lang, {
            done: compliance.futureReadinessCheckedCount || 0,
            total: compliance.futureReadinessTotalCount || 0,
            pct: compliance.futureReadinessPct || 0,
          }),
          color: INK,
        },
      ],
      [
        {
          text: lang === 'de' ? 'Freiwillige Anforderungen' : 'Voluntary requirements',
          bold: true,
          color: INK,
          fill: KV_KEY_FILL,
        },
        {
          text: tFor('export.docx.aiact.countOfVoluntary', lang, {
            done: compliance.optionalCompletedCount || 0,
            total: compliance.optionalTotalCount || 0,
          }),
          color: INK,
        },
      ],
    ],
    widths: deriveWidths(2, [34, 66], false),
  });

  // Standalone legal/content provenance shared with JSON/XLSX/PDF. The
  // approval status is descriptive and may legitimately be approval-blocked
  // after a fingerprint-changing regulatory update.
  const provenance = model.provenance || {};
  const legalStatus = provenance.legalStatus || {};
  const contentAssurance = provenance.contentAssurance || {};
  const classificationReview = provenance.classificationReview || {};
  doc.heading(tFor('pdf.aiact.provenance.title', lang), 2);
  doc.table({
    headers: [],
    rows: [
      [
        {
          text: lang === 'de' ? 'Rechtsstand' : 'Legal as of',
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(provenance.legalAsOf),
      ],
      [
        { text: lang === 'de' ? 'Rechtsstatus' : 'Legal status', bold: true, fill: KV_KEY_FILL },
        dash(
          [
            ...new Set(
              [legalStatus.status, legalStatus.operativeLayer].map((v) =>
                provenanceStateLabel(v, lang),
              ),
            ),
          ]
            .filter(Boolean)
            .join(', '),
        ),
      ],
      [
        {
          text: lang === 'de' ? 'Quellen geprüft am' : 'Sources checked on',
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(provenance.sourceSnapshot?.verifiedAt),
      ],
      [
        {
          // Verification code without algorithm prefix, no "content pack".
          text: tFor('pdf.aiact.provenance.packFingerprint', lang),
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(verificationCode(contentAssurance.fingerprint)),
      ],
      [
        {
          text: lang === 'de' ? 'Freigabestatus' : 'Approval status',
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(provenanceStateLabel(contentAssurance.approvalStatus, lang)),
      ],
      [
        {
          text: lang === 'de' ? 'Klassifikationsstatus' : 'Classification status',
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(
          // State in words; the reason codes stay in the structured export. Without an open review
          // finding the classification is preliminary: no person has confirmed it in the assessment.
          classificationReview.status === 'review-required'
            ? provenanceStateLabel('review-required', lang)
            : formatAiActPdfPublicStatus('confirmed', lang),
        ),
      ],
      [
        {
          text:
            lang === 'de'
              ? 'Bewertungsstand / aktueller Rechtsstand'
              : 'Assessment as of / current legal as of',
          bold: true,
          fill: KV_KEY_FILL,
        },
        dash(
          [classificationReview.assessmentAsOf, classificationReview.currentLegalAsOf]
            .filter(Boolean)
            .join(' · '),
        ),
      ],
    ],
    widths: deriveWidths(2, [34, 66], false),
  });
  const legalSources = Array.isArray(provenance.sourceSnapshot?.sources)
    ? provenance.sourceSnapshot.sources
    : [];
  doc.table({
    headers: headerCells([
      lang === 'de' ? 'Quelle' : 'Source',
      lang === 'de' ? 'Version und Veröffentlichung' : 'Version and publication',
      lang === 'de' ? 'Prüfung' : 'Verification',
      lang === 'de' ? 'Adresse' : 'Address',
    ]),
    rows: legalSources.map((source) => [
      dash(source.title || legalSourceVersionLabel(source.version, lang)),
      dash(
        [legalSourceVersionLabel(source.version, lang), source.publicationDate]
          .filter(Boolean)
          .join(', '),
      ),
      dash(
        [source.verification?.verifiedAt, provenanceStateLabel(source.verification?.status, lang)]
          .filter(Boolean)
          .join(', '),
      ),
      dash(source.url),
    ]),
    widths: deriveWidths(4, [25, 24, 21, 30], false),
  });
  const sourceFindings = provenance.sourceSnapshot?.releaseGate?.findings || [];
  if (sourceFindings.length) {
    doc.paragraph([
      {
        text:
          lang === 'de'
            ? `Quellen mit offener Prüfung: ${sourceFindings.length}. Die technischen Details stehen im strukturierten Auditexport.`
            : `Sources with an open review: ${sourceFindings.length}. Technical details are in the structured audit export.`,
        color: MUTED,
        size: 16,
      },
    ]);
  }

  // --- Status notes (if any), as muted body lines.
  const statusNotes = Array.isArray(model.statusNotes) ? model.statusNotes.filter(Boolean) : [];
  if (statusNotes.length) {
    doc.paragraph([
      {
        text: tFor('export.docx.aiact.statusNotes', lang) + statusNotes.join(' | '),
        color: MUTED,
        size: 17,
      },
    ]);
  }

  // --- Decision path (auditable classification trace).
  doc.heading(tFor('export.docx.aiact.decisionPath', lang), 2);
  const decisionRows = Array.isArray(model.decisionRows) ? model.decisionRows : [];
  doc.table({
    headers: headerCells([
      '#',
      tFor('export.docx.aiact.colStep', lang),
      tFor('export.docx.aiact.colQuestion', lang),
      tFor('export.docx.aiact.colAnswer', lang),
      tFor('export.docx.aiact.colArticle', lang),
    ]),
    rows: decisionRows.map((row, idx) => [
      String(row?.number ?? idx + 1),
      dash(row?.stepLabel),
      dash(row?.question),
      dash(row?.answerLabel),
      dash(row?.articleRefs),
    ]),
    widths: deriveWidths(5, [5, 24, 38, 22, 11], false),
  });

  // --- Obligations roadmap (a TABLE, not a count).
  doc.heading(tFor('export.docx.aiact.obligations', lang), 2);
  const obligations = Array.isArray(model.obligations) ? model.obligations : [];
  doc.table({
    headers: headerCells([
      tFor('export.docx.aiact.colOblId', lang),
      tFor('export.docx.aiact.colTitle', lang),
      tFor('export.docx.aiact.colArticle', lang),
      lang === 'de' ? 'Frist nach geltendem Recht' : 'Deadline under current law',
      lang === 'de'
        ? 'Frist zur Vorbereitung (angenommene Änderung)'
        : 'Preparation deadline (adopted amendment)',
      tFor('export.docx.aiact.colNormStatus', lang),
      tFor('export.docx.aiact.colProgress', lang),
    ]),
    // A running number, never the internal obligation key ("aiLiteracy").
    rows: obligations.map((obligation, idx) => [
      String(idx + 1),
      dash(obligation?.title),
      dash(localizeAiActArticleRef(obligation?.article, lang)),
      dash(obligation?.operativeDeadline || obligation?.operativeDeadlineDate),
      dash(obligation?.futureReadinessDeadline || obligation?.futureDeadlineDate),
      dash(
        obligation?.deadlineStatusLabel ||
          aiActTokenLabel('legalLayer', obligation?.deadlineStatus, lang),
      ),
      {
        // A group of voluntary items has no compliance rate.
        text:
          obligation?.optionalTotalCount && !obligation?.totalCount
            ? lang === 'de'
              ? 'freiwillig'
              : 'voluntary'
            : `${Number(obligation?.pct) || 0}%`,
        align: 'center',
      },
    ]),
    widths: deriveWidths(7, [12, 25, 10, 15, 15, 14, 9], false),
  });
  if (obligations.some((obligation) => obligation?.deadlineStatus === START_DATE_OPEN_STATUS)) {
    doc.paragraph([
      {
        text: `${START_DATE_OPEN_LABELS[lang === 'de' ? 'labelDe' : 'labelEn']}: ${
          lang === 'de' ? ANNEX_III_EXCEPTION_START_NOTE_DE : ANNEX_III_EXCEPTION_START_NOTE_EN
        }`,
        color: MUTED,
        size: 17,
      },
    ]);
  }
  if (obligations.some((obligation) => obligation?.deadlineInfo?.transition)) {
    doc.paragraph([{ text: transitionStatement(lang), color: MUTED, size: 17 }]);
  }

  // Requirement-level implementation and evidence state. `complete` is the
  // canonical progress result: a checkbox alone is insufficient where the
  // catalogue requires a structured Art. 50 evidence note.
  const requirementRows = Array.isArray(model.requirementRows) ? model.requirementRows : [];
  doc.heading(lang === 'de' ? 'Anforderungen und Nachweise' : 'Requirements and evidence', 2);
  // The requirement table reads like the workbook. No control key
  // with its hash ("aiLiteracy.control.cf51..."), no raw obligation key, no layer tokens
  // ("in-force, binding-amending-law"), no review-reason tokens and the article annotations in
  // the report language; the machine-readable formats keep the keys.
  doc.table({
    headers: headerCells([
      lang === 'de' ? 'Anforderung' : 'Requirement',
      lang === 'de' ? 'Artikel' : 'Article',
      lang === 'de' ? 'Rechtswirkung und Einordnung' : 'Legal effect and category',
      lang === 'de' ? 'Abgehakt' : 'Checked',
      lang === 'de' ? 'Bestätigung und Prüfung' : 'Confirmation and review',
      lang === 'de' ? 'Nachweis' : 'Evidence',
      lang === 'de' ? 'Nachweisnotiz' : 'Evidence note',
      lang === 'de' ? 'Vollständig' : 'Complete',
    ]),
    rows: requirementRows.map((item) => [
      dash(requirementText(item)),
      dash(localizeAiActArticleRef(item.article, lang)),
      dash(requirementLayerText(item, lang)),
      boolLabel(item.checked === true, lang),
      dash(
        [
          `${lang === 'de' ? 'Status' : 'Status'}: ${provenanceStateLabel(item.attestationStatus || 'not-attested', lang)}`,
          `${lang === 'de' ? 'erneute Prüfung nötig' : 'review needed'}: ${boolLabel(
            item.attestationReviewRequired === true,
            lang,
          )}`,
          requirementReasonsText(item, lang)
            ? `${lang === 'de' ? 'Gründe' : 'Reasons'}: ${requirementReasonsText(item, lang)}`
            : '',
        ]
          .filter(Boolean)
          .join(', '),
      ),
      dash(
        item.evidenceLabel ||
          (item.evidenceKey ? (lang === 'de' ? 'Nachweis hinterlegt' : 'Evidence recorded') : ''),
      ),
      dash(item.evidenceNote),
      boolLabel(item.complete === true, lang),
    ]),
    widths: deriveWidths(8, [33, 8, 16, 7, 16, 9, 8, 3], false),
  });

  const supersededRequirementRows = Array.isArray(model.supersededRequirementRows)
    ? model.supersededRequirementRows
    : [];
  if (supersededRequirementRows.length > 0) {
    doc.heading(
      lang === 'de' ? 'Verlauf abgelöster Anforderungen' : 'History of superseded requirements',
      2,
    );
    doc.paragraph([
      {
        text:
          lang === 'de'
            ? 'Diese früheren Anforderungen zählen in keinem Erfüllungs- und Fortschrittswert.'
            : 'These earlier requirements count in no completion or progress value.',
        color: MUTED,
        size: 16,
      },
    ]);
    doc.table({
      headers: headerCells([
        lang === 'de' ? 'Frühere Anforderung' : 'Earlier requirement',
        lang === 'de' ? 'Artikel' : 'Article',
        lang === 'de' ? 'Bestätigung' : 'Confirmation',
        lang === 'de' ? 'Erneute Prüfung nötig, Gründe' : 'Review needed, reasons',
        lang === 'de' ? 'Früherer Zustand' : 'Earlier state',
      ]),
      rows: supersededRequirementRows.map((item) => [
        dash(requirementText(item)),
        dash(localizeAiActArticleRef(item.article, lang)),
        dash(provenanceStateLabel(item.attestationStatus || 'not-attested', lang)),
        dash(
          [
            boolLabel(item.attestationReviewRequired === true, lang),
            requirementReasonsText(item, lang),
          ]
            .filter(Boolean)
            .join(', '),
        ),
        dash(
          [
            `${lang === 'de' ? 'Abgehakt' : 'Checked'}: ${boolLabel(item.checked === true, lang)}`,
            `${lang === 'de' ? 'Vollständig' : 'Complete'}: ${boolLabel(item.complete === true, lang)}`,
          ].join(', '),
        ),
      ]),
      widths: deriveWidths(5, [45, 10, 14, 21, 10], false),
    });
  }

  writeModuleMeasureSection(doc, ctx, 'euAiAct');

  // --- User inputs (answers) with the Article column retained.
  doc.heading(tFor('export.docx.aiact.userInputs', lang), 2);
  const inputRows = Array.isArray(model.inputRows) ? model.inputRows : [];
  doc.table({
    headers: headerCells([
      tFor('export.docx.aiact.colQid', lang),
      tFor('export.docx.aiact.colSection', lang),
      tFor('export.docx.aiact.colQuestion', lang),
      tFor('export.docx.aiact.colAnswer', lang),
      tFor('export.docx.aiact.colArticle', lang),
    ]),
    rows: inputRows.map((row) => [
      dash(row?.questionId),
      dash(row?.section),
      dash(row?.question),
      dash(row?.answerLabel),
      dash(row?.articleRefs),
    ]),
    widths: deriveWidths(5, [10, 16, 40, 22, 12], false),
  });

  // --- FRIA (Art. 27): the six captured Art. 27(1)(a-f) elements. Present
  // when a FRIA applies (deployer of an eligible Annex III high-risk system)
  // OR when content was captured under a classification that does not apply
  // any more ("stale" state - never hard-deleted, still worth documenting).
  // Art. 27(4): the FRIA may cross-reference or include relevant DPIA parts.
  if (ctx.friaReport) {
    doc.heading(tFor('export.docx.fria.title', lang), 2);
    if (ctx.friaReport.stale) {
      doc.paragraph(
        [
          {
            text: tFor('export.docx.fria.staleNote', lang),
            color: MUTED,
            size: 17,
          },
        ],
        { styleId: 'RkfFriaNote' },
      );
    }
    // Only asserted when the FRIA is currently applicable - the Art. 27(4)
    // DPIA-reuse note presupposes an active FRIA duty, so claiming it
    // alongside the stale note above would be self-contradictory.
    if (ctx.friaReport.dsfaComplement && !ctx.friaReport.stale) {
      doc.paragraph(
        [
          {
            text: tFor('export.docx.fria.dsfaNote', lang),
            color: MUTED,
            size: 17,
          },
        ],
        { styleId: 'RkfFriaNote' },
      );
    }
    doc.table({
      headers: headerCells([
        tFor('export.docx.fria.colElement', lang),
        tFor('export.docx.fria.colContent', lang),
      ]),
      rows: ctx.friaReport.fields.map((field) => [
        {
          text: `${field.article} ${tFor(field.labelKey, lang) || field.fallback}`,
          bold: true,
          color: INK,
        },
        dash(field.value),
      ]),
      widths: deriveWidths(2, [40, 60], false),
    });
    const dpia = ctx.friaReport.dataProtectionImpactAssessment || {};
    const dpiaRows = [
      ...(dpia.documentId || dpia.title || dpia.version || dpia.uri
        ? [
            [
              lang === 'de' ? 'DSFA/DPIA-Dokument' : 'DPIA document',
              [dpia.documentId, dpia.title, dpia.version, dpia.uri].filter(Boolean).join(' · '),
            ],
          ]
        : []),
      ...(dpia.sectionReferences || []).map((reference) => [
        `${lang === 'de' ? 'Abschnittsreferenz' : 'Section reference'}: ${reference.id || reference.sectionId || '–'}`,
        [
          reference.documentId,
          reference.sectionId,
          reference.title,
          reference.version,
          reference.uri,
          (reference.friaFieldIds || []).join(', '),
          (reference.evidenceRefs || []).join(', '),
        ]
          .filter(Boolean)
          .join(' · '),
      ]),
      ...(dpia.gapMappings || []).map((mapping) => [
        `${lang === 'de' ? 'Lückenabgleich' : 'Gap mapping'}: ${mapping.friaFieldId || '–'}, ${provenanceStateLabel(mapping.status || 'not-assessed', lang)}`,
        [
          (mapping.sectionReferenceIds || []).join(', '),
          mapping.gap,
          mapping.action,
          mapping.owner,
          mapping.dueDate,
          (mapping.evidenceRefs || []).join(', '),
        ]
          .filter(Boolean)
          .join(' · '),
      ]),
    ];
    if (dpiaRows.length) {
      doc.heading(
        lang === 'de' ? 'DSFA/DPIA-Verknüpfung (Art. 27 Abs. 4)' : 'DPIA linkage (Art. 27(4))',
        3,
      );
      doc.table({
        headers: headerCells([
          lang === 'de' ? 'Referenz / Gap' : 'Reference / gap',
          lang === 'de' ? 'Details' : 'Details',
        ]),
        rows: dpiaRows.map(([label, value]) => [dash(label), dash(value)]),
        widths: deriveWidths(2, [38, 62], false),
      });
    }
  }
}

// ===========================================================================
// SECTION: DSGVO / GDPR
//
// DSFA (Art. 35) determination HEADLINE first (status / WP248 score / trigger /
// legal basis / reason), then a scope note, then the flat applicable-question
// Q&A as the evidence appendix. Mirrors the PDF's GDPR DPIA block + detail Q&A.
// ===========================================================================

/**
 * The Word answer table of the GDPR Check. The rows come from the shared
 * table projection (buildGdprRows), which already carries a running number
 * instead of the internal question key ("scope-1", "tom-1b") and no area short
 * code ("Scope", "TOM", "AVV"), like the PDF.
 * Column order of the projection: no., section, question, article, source,
 * answer, comment; Word shows the columns of the PDF (without the number).
 * @param {unknown[][]} gdprRows header row plus data rows
 * @returns {{headers: string[], rows: string[][]}}
 */
export function gdprWordAnswerTable(gdprRows) {
  // Same columns as the Excel workbook and the CSV table, including the
  // running number "Nr." / "No.".
  const KEEP = [0, 1, 2, 3, 4, 5, 6];
  const all = Array.isArray(gdprRows) ? gdprRows : [];
  const header = Array.isArray(all[0]) ? all[0] : [];
  const pick = (row) => KEEP.map((idx) => dash(Array.isArray(row) ? row[idx] : ''));
  return {
    headers: header.length ? KEEP.map((idx) => String(header[idx] ?? '')) : [],
    rows: all.slice(1).filter(Array.isArray).map(pick),
  };
}

const GDPR_RISK_LABEL_KEYS = Object.freeze({
  low: 'risk.low',
  medium: 'risk.medium',
  high: 'risk.high',
  'not-evaluated': 'risk.notEvaluated',
});

/** Risk level, checkpoints and recommendations of the GDPR Check: the same set as PDF and Excel. */
function writeGdprFindings(doc, ctx) {
  const { lang } = ctx;
  const model = ctx.dsfa || {};
  if (!Object.keys(model.answers || {}).length) return;
  const L = (key) => tFor(key, lang);
  const level = L(GDPR_RISK_LABEL_KEYS[model.riskLevel] || GDPR_RISK_LABEL_KEYS['not-evaluated']);
  doc.keyValue([[L('export.docx.dsgvo.risk'), level]]);
  for (const key of model.riskNoteKeys || [])
    doc.paragraph([{ text: L(key), color: MUTED, size: 16 }]);

  doc.heading(L('export.docx.dsgvo.checkpoints'), 2);
  const labels = (model.checkpoints || []).map((id) => L(gdprCheckpointLabelKey(id)));
  if (labels.length)
    doc.table({
      headers: headerCells([L('export.docx.dsgvo.colCheckpoint')]),
      rows: labels.map((label) => [label]),
      widths: deriveWidths(1, [100], false),
    });
  else doc.paragraph(L('export.docx.dsgvo.noCheckpoints'));

  const [headers = [], ...actions] = ctx.gdprActions || [];
  doc.heading(L('gdpr.pdf.actionRecs'), 2);
  if (actions.length)
    doc.table({
      headers: headerCells(headers),
      rows: actions.map((row) => row.map(dash)),
      widths: deriveWidths(4, [16, 26, 40, 18], false),
    });
  else doc.paragraph(L('export.docx.dsgvo.noActions'));
}

async function writeDsgvoSection(doc, ctx) {
  const { lang } = ctx;
  const dpia = (ctx.dsfa && ctx.dsfa.dpia) || {};
  const gdprRows = ctx.gdpr && Array.isArray(ctx.gdpr.rows) ? ctx.gdpr.rows : [[]];

  doc.heading(`${ctx.sectionNo}. ${moduleLabel('dsgvo', lang)}`, 1, { bookmark: 'docx-dsgvo' });

  // --- DSFA / Art. 35 headline (the verdict the flat Q&A does NOT carry).
  doc.heading(tFor('export.docx.dsgvo.dsfaHeadline', lang), 2);

  const status = dpia.status || 'not-required';
  // Shared verdict (export/gdpr-dsfa-verdict.js); once the DPIA is in place it reads
  // "erforderlich und vorhanden" with the legal basis as reasoning, as in PDF and both interfaces.
  const verdict = gdprDsfaVerdictFor(dpia, (ctx.dsfa && ctx.dsfa.answers) || {}, lang, {
    statusLabel: dpiaVerdictLabel,
  });
  const statusColor = verdict.inPlace
    ? DPIA_STATUS_COLOR['in-place']
    : DPIA_STATUS_COLOR[status] || DPIA_STATUS_COLOR['not-required'];
  // Status label in the muted DPIA colour - same professional, non-alarming
  // signal as the PDF (avoids a red/green traffic light for the verdict). The
  // label is in the REPORT language (not the UI language).
  doc.paragraph([{ text: verdict.label, bold: true, color: statusColor, size: 19 }]);

  const articleRef = dpia.article ? localizeDsgvoArticleRef(dpia.article, lang) : '';
  doc.keyValue([
    ...(status === 'not-applicable'
      ? []
      : [[tFor('export.docx.dsgvo.wp248Score', lang), String(dpia.wpScore ?? 0)]]),
    [tFor('export.docx.dsgvo.legalBasis', lang), dash(articleRef)],
  ]);

  const explanation = verdict.explanation;
  if (explanation) {
    doc.paragraph([
      {
        text: tFor('export.docx.dsgvo.reason', lang) + explanation,
        color: REASON_GREY,
        size: 17,
      },
    ]);
  }

  // ALL nine WP248 criteria with their answer status (yes/no/na/open), matching
  // the PDF - not just the triggered subset. Same canonical derivation
  // (`buildWp248Rows` via `buildGdprDsfaModel`), same wording per status.
  const wp248 = Array.isArray(ctx.dsfa && ctx.dsfa.wp248) ? ctx.dsfa.wp248 : [];
  if (wp248.length) {
    doc.paragraph([
      {
        text: tFor('export.docx.dsgvo.wp248Table', lang),
        bold: true,
        color: INK,
        size: 18,
      },
    ]);
    doc.table({
      headers: headerCells([
        tFor('export.docx.dsgvo.colCriterion', lang),
        tFor('export.docx.dsgvo.colStatus', lang),
      ]),
      rows: wp248.map((row) => [
        wp248CriterionLabel(row.id, lang),
        wp248StatusLabel(row.status, lang),
      ]),
      widths: deriveWidths(2, [80, 20], false),
    });
  }

  doc.paragraph([
    {
      text: tFor('export.docx.dsgvo.contextNote', lang),
      color: MUTED,
      size: 16,
    },
  ]);

  writeGdprFindings(doc, ctx);
  writeModuleMeasureSection(doc, ctx, 'gdpr');

  // --- Evidence appendix: the flat applicable-question Q&A.
  doc.heading(tFor('export.docx.dsgvo.answers', lang), 2);
  doc.paragraph([
    {
      text: tFor('export.docx.dsgvo.scopeNote', lang),
      color: MUTED,
      size: 16,
    },
  ]);
  const { headers, rows } = gdprWordAnswerTable(gdprRows);
  doc.table({
    headers: headerCells(headers),
    rows,
    // No. / Section / Question / Article / Source / Answer / Comment
    widths: deriveWidths(Math.max(headers.length, 1), [6, 15, 28, 12, 8, 11, 20], false),
  });
}

/** @type {Record<string, (doc:any, ctx:any)=>Promise<void>>} */
const SECTION_WRITERS = Object.freeze({
  analysis: writeAnalysisSection,
  aiact: writeAiActSection,
  dsgvo: writeDsgvoSection,
});

// ===========================================================================
// Cover + legal notice
// ===========================================================================

// EMU per millimetre (1 mm = 36000 EMU). The cover logo is drawn ~12 mm tall,
// matching the PDF cover masthead logo; width follows the SVG aspect ratio.
const EMU_PER_MM = 36000;
const COVER_LOGO_HEIGHT_MM = 12;

/** PNG data URL -> Uint8Array (browser atob). */
function dataUrlToBytes(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) u8[i] = bin.charCodeAt(i);
  return u8;
}

/**
 * Rasterize the active logo (the SAME SVG the PDF cover uses, via the
 * shared getLogoSvg/svgToPng) to a PNG sized for the DOCX cover.
 * @returns {Promise<{bytes:Uint8Array,widthEmu:number,heightEmu:number}|null>}
 *   null in a non-browser context or on any failure - the cover then renders
 *   without a logo. Browser-only (canvas).
 */
async function getCoverLogo() {
  try {
    if (typeof document === 'undefined') return null;
    const svg = getLogoSvg();
    if (!svg) return null;
    const dataUrl = await svgToPng(svg);
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    const bytes = dataUrlToBytes(dataUrl);
    if (!bytes.length) return null;
    const dims = parseSvgDimensions(svg);
    const aspect = dims.width > 0 && dims.height > 0 ? dims.width / dims.height : 1;
    const heightEmu = COVER_LOGO_HEIGHT_MM * EMU_PER_MM;
    return { bytes, heightEmu, widthEmu: Math.round(heightEmu * aspect) };
  } catch (err) {
    console.warn('[rkf docx] cover logo rasterization failed:', err);
    return null;
  }
}

/**
 * Cover descriptor identical to the PDF EXECUTIVE cover masthead:
 * wordmark (title), subtitle, report title, a muted date line, and a
 * system-metadata layout table.
 */
function coverDescriptor(combined, modules, lang) {
  const system = (combined && combined.system) || {};
  const versioning = (combined && combined.versioning) || {};
  const pdf = brandPdfConfig() || {};
  const title = brandName();
  // The product name stands once on the cover: a subtitle equal to the title is
  // left out.
  const subtitleText = String(
    pdf.subtitle || tFor('export.docx.cover.subtitle', lang) || '',
  ).trim();
  const subtitle = subtitleText && subtitleText !== String(title || '').trim() ? subtitleText : '';
  // System name as on the PDF cover: the project state of the assessment,
  // the payload snapshot only as a fallback (the payload reads form fields
  // that the src/ui-v2 interface does not render).
  let systemName = String(system.name || '').trim();
  if (!systemName) {
    try {
      systemName = String(readSystemData()?.name || '').trim();
    } catch {
      systemName = '';
    }
  }

  const versionLabel =
    versioning.major != null || versioning.minor != null
      ? `v${Number(versioning.major) || 1}.${Number(versioning.minor) || 0}`
      : exportEmptyValue(lang);

  const createdLabel = tFor('export.docx.cover.created', lang);
  const createdValue = formatExportDay(combined?.exportDate, lang) || exportEmptyValue(lang);

  return {
    title,
    subtitle,
    reportTitle:
      modules.length === 1
        ? reportTitle(modules[0], lang)
        : tFor('export.docx.cover.combinedTitle', lang),
    // Executive cover date line, mirroring the PDF cover's "{label}: {date}" row.
    dateLine: `${createdLabel}: ${createdValue}`,
    meta: [
      [tFor('export.docx.cover.system', lang), dash(systemName)],
      [tFor('export.docx.cover.version', lang), versionLabel],
      [
        tFor('export.docx.cover.modules', lang),
        modules.map((id) => moduleLabel(id, lang)).join(', '),
      ],
      [createdLabel, createdValue],
      [tFor('export.docx.cover.template', lang), DOCX_REPORT_VERSION],
      // Confidentiality label as in the PDF footer: configurable in
      // brand.config.js (pdf.confidentialityLabel; '' = no label).
      ...(() => {
        const confidential = confidentialityLabel(lang, tFor('pdf.v2.confidential', lang));
        return confidential
          ? [[tFor('export.docx.cover.confidentiality', lang), confidential]]
          : [];
      })(),
    ],
  };
}

/**
 * Legal-notice block, reusing the same disclaimer substance the PDF prints, so
 * every emitted document carries the "this is an aid, not legal advice" notice.
 * The DPIA-context and progress notes reuse the existing PDF/GDPR keys so the
 * DOCX disclaimer tracks the PDF wording in both report languages.
 */
function appendLegalNotice(doc, lang) {
  doc.heading(tFor('export.docx.legal.title', lang), 2);
  const catalogLicense = catalogLicenseTextKey();
  doc.legalNotice([
    tFor('export.docx.legal.tool', lang),
    tFor('gdpr.pdf.dpiaContextExplanation', lang),
    tFor('gdpr.pdf.assessmentProgressExplanation', lang),
    ...(catalogLicense ? [tFor(catalogLicense, lang)] : []),
  ]);
  doc.paragraph([
    {
      text: provenanceLine(lang),
      color: MUTED,
      size: 15,
    },
  ]);
}

/** Provenance / version footer line. */
function provenanceLine(lang) {
  return tFor('export.docx.legal.provenance', lang, {
    brand: brandName(),
    version: DOCX_REPORT_VERSION,
  });
}

// ===========================================================================
// Context assembly + composable build
// ===========================================================================

/**
 * Build the render context once, fetching only the models the selection needs.
 * Each model builder is the SAME authoritative source the PDF/XLSX consume, and
 * each is given the REPORT language (`lang`) so the substantive table CONTENT
 * (threat names/phases/bands, EU-AI-Act risk-class/entity/obligation/decision
 * labels, DSGVO question/answer/article text) is emitted in the report language
 * - not the live UI language. Omitting `lang` makes every builder fall back to
 * the UI language.
 */
function buildCtx(selection, lang, measureOptions = {}) {
  const shareablePolicy = resolvePublicMeasureDisclosure(measureOptions);
  const ctx = { lang, shareablePolicy };
  const measureItems = resolveMeasureExportItems(measureOptions);
  if (selection.includes('analysis')) {
    ctx.threatRecords = buildPublicThreatExportMatrix({ language: lang, measureItems });
    // Reductions without measure evidence. Register measures only with a module
    // (frozen population before the store); the check always runs.
    const findings = resolveNettoPlausibilityFindings(measureItems);
    ctx.reductionWithoutMeasureCount = countReductionWithoutMeasure(findings);
    ctx.reductionOnlyPlannedCount = countReductionOnlyPlanned(findings);
  }
  if (selection.includes('aiact')) {
    ctx.aiModel = buildAiActModel({ lang });
    // FRIA (Art. 27) rides in the AI Act section, not as a separate module, so
    // the three-module contract (DOCX_MODULES) stays intact. Include it when a
    // FRIA actually applies (deployer of an eligible Annex III high-risk
    // system) OR when content was captured under a classification that does not
    // apply any more (stale state - never hard-deleted, still worth
    // documenting; see buildFriaReportSection()'s `stale` derivation). No
    // section at all when neither applicable nor content exists.
    const friaReport = buildFriaReportSection(getState('fria'), getState('aiact'));
    if (friaReport.applicable || friaReport.hasContent) {
      ctx.friaReport = friaReport;
    }
  }
  if (selection.includes('dsgvo')) {
    ctx.gdpr = buildGdprRows({ lang });
    ctx.dsfa = buildGdprDsfaModel();
    ctx.gdprActions = buildGdprActionRows({ lang }).rows;
  }
  const shared = { ...measureOptions, measureItems };
  ctx.measureSnapshot = measureOptions.measureSnapshot || null;
  ctx.measureReports = {};
  if (selection.includes('analysis')) {
    ctx.unlinkedMeasures = projectMeasureReportForDisclosure(buildUnlinkedMeasureReport(shared), {
      public: shareablePolicy,
    });
    ctx.measureReports.threat = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('threat', shared),
      { public: shareablePolicy },
    );
  }
  if (selection.includes('aiact')) {
    ctx.measureReports.euAiAct = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('euAiAct', shared),
      { public: shareablePolicy },
    );
  }
  if (selection.includes('dsgvo')) {
    ctx.measureReports.gdpr = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('gdpr', shared),
      { public: shareablePolicy },
    );
  }
  return ctx;
}

/**
 * Render the selected modules into one or more DOCX byte arrays.
 *
 * @param {Object} [opts]
 * @param {Array<'analysis'|'aiact'|'dsgvo'>} opts.modules  modules to render
 * @param {'combined'|'per-module'} [opts.mode='combined']
 * @param {'de'|'en'} [opts.lang]  report language (defaults to the UI language)
 * @param {Date} [opts.now]        determinism anchor (defaults to the fresh
 *   `exportDate` of the combined payload). Threaded into core props + ZIP time.
 * @param {Date|string|number} [opts.asOf] measures overdue cut-off; defaults to `now`.
 * @param {object[]} [opts.measureItems] frozen canonical measure population.
 * @param {object} [opts.measureSnapshot] frozen cross-format measure snapshot.
 * @param {string} [opts.measureAssessmentId] explicit measure assessment scope.
 * @param {string} [opts.measureSystemId] explicit measure system scope.
 * @param {boolean} [opts.shareablePolicy] may opt into the public measure
 *   projection; an active build-level policy cannot be disabled by passing false.
 * @returns {Promise<Array<{id:string,filename:string,bytes:Uint8Array}>>}
 */
export async function buildDocxReports({
  modules,
  mode = 'combined',
  lang,
  now,
  asOf,
  measureItems,
  measureSnapshot,
  measureAssessmentId,
  measureSystemId,
  assessmentId,
  systemId,
  measureStrict,
  shareablePolicy,
} = {}) {
  await flushExportState('docx-export');

  const combined = buildCombinedAssessmentPayload();
  const reportLang = normalizeLang(lang);
  const stamp =
    now instanceof Date && !Number.isNaN(now.getTime())
      ? now
      : new Date(combined && combined.exportDate ? combined.exportDate : Date.now());
  let effectiveMeasureItems = measureItems;
  let effectiveMeasureSnapshot = measureSnapshot;
  if (
    !Array.isArray(effectiveMeasureItems) &&
    !effectiveMeasureSnapshot
  ) {
    const module = await import('./measure-export-snapshot.js');
    effectiveMeasureSnapshot = module.requireCompleteMeasureSnapshot(
      await module.collectMeasureExportSnapshot({
        asOf: asOf ?? stamp,
        strict: measureStrict !== false,
      }),
    );
    effectiveMeasureItems = effectiveMeasureSnapshot.items;
  }

  const requested = Array.isArray(modules) ? modules : [];
  const selection = DOCX_MODULES.filter((id) => requested.includes(id));
  if (!selection.length) {
    throw new Error('[rkf docx] no module selected');
  }

  // Rasterize the logo ONCE (shared across per-module documents). null in
  // non-browser/raster-failure - the cover then renders without a logo.
  const logo = await getCoverLogo();

  const ctx = buildCtx(selection, reportLang, {
    measureItems: effectiveMeasureItems,
    measureSnapshot: effectiveMeasureSnapshot,
    measureAssessmentId: measureAssessmentId ?? assessmentId,
    measureSystemId: measureSystemId ?? systemId,
    measureStrict,
    shareablePolicy,
    asOf: asOf ?? stamp,
  });
  const system = combined && combined.system;
  const labels = tocLabels(reportLang);
  const out = [];

  // Assessment-ID in footer + core metadata: the DOCX is an evidence
  // document and must be attributable without the file name as context.
  const reportAssessmentId = resolveExportAssessmentId({ now: stamp });

  if (mode === 'per-module') {
    for (const id of selection) {
      const cover = coverDescriptor(combined, [id], reportLang);
      const doc = createDoc({
        lang: reportLang,
        tocLabels: labels,
        footerText: reportAssessmentId,
        coreProps: {
          title: cover.reportTitle,
          subject: cover.subtitle,
          keywords: [reportAssessmentId, cover.reportTitle].filter(Boolean).join(', '),
        },
      });
      doc.cover({ ...cover, logo });
      doc.pageBreak();
      // A per-module document numbers its single section as "1.".
      await SECTION_WRITERS[id](doc, { ...ctx, sectionNo: 1 });
      appendLegalNotice(doc, reportLang);
      out.push({
        id,
        filename: buildFilename(exportFileLabel(id, 'report', reportLang), 'docx', {
          system,
          assessmentId: reportAssessmentId,
          now: stamp,
        }),
        bytes: writeDocxBytes(doc, { now: stamp }),
      });
    }
    return out;
  }

  // Combined: one document, optional real TOC when spanning multiple modules.
  const cover = coverDescriptor(combined, selection, reportLang);
  const doc = createDoc({
    lang: reportLang,
    tocLabels: labels,
    footerText: reportAssessmentId,
    coreProps: {
      title: cover.reportTitle,
      subject: cover.subtitle,
      keywords: [reportAssessmentId, cover.reportTitle].filter(Boolean).join(', '),
    },
  });
  doc.cover({ ...cover, logo });
  doc.pageBreak();
  if (selection.length > 1) {
    doc.tableOfContents();
    doc.pageBreak();
  }
  let sectionNo = 0;
  for (let i = 0; i < selection.length; i += 1) {
    const id = selection[i];
    sectionNo += 1;
    // Analysis always ends with the reference appendix's landscape section
    // break, which already starts the following portrait section on a new
    // page. Adding a normal page break here would create a blank page. Other
    // module transitions still need the explicit break.
    if (i > 0 && selection[i - 1] !== 'analysis') {
      doc.pageBreak();
    }
    await SECTION_WRITERS[id](doc, { ...ctx, sectionNo });
  }
  appendLegalNotice(doc, reportLang);
  out.push({
    id: 'combined',
    filename: buildFilename(exportFileLabel(null, 'combinedReport', reportLang), 'docx', {
      system,
      assessmentId: reportAssessmentId,
      now: stamp,
    }),
    bytes: writeDocxBytes(doc, { now: stamp }),
  });
  return out;
}

/**
 * Build AND download the selected DOCX report(s). Returns per-file results so a
 * caller (the export dialog) can surface partial success rather than swallowing
 * a single failed blob inside a batch.
 *
 * @param {Object} opts  same shape as {@link buildDocxReports}
 * @returns {Promise<{fileCount:number, results:Array<{id:string,ok:boolean,filename?:string,error?:string}>}>}
 */
export async function downloadDocxReports(opts) {
  let files;
  try {
    files = await buildDocxReports(opts);
  } catch (err) {
    return {
      fileCount: 0,
      results: [{ id: 'all', ok: false, error: String((err && err.message) || err) }],
    };
  }
  const results = [];
  for (const file of files) {
    try {
      downloadBlob(new Blob([file.bytes], { type: DOCX_MIME_TYPE }), file.filename);
      results.push({ id: file.id, ok: true, filename: file.filename });
    } catch (err) {
      results.push({ id: file.id, ok: false, error: String((err && err.message) || err) });
    }
  }
  return { fileCount: results.filter((r) => r.ok).length, results };
}
