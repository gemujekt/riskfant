/**
 * @file export/docx-report-build.js
 * @module export/docx-report-build
 *
 * Word (.docx) reports of the live assessment: the editable counterpart of the PDF reports.
 *
 * Nothing is rated here. The reports read the same models as PDF and Excel (`buildAnalysisV2Model`,
 * `buildPublicThreatExportMatrix`, `buildAiActModel`, `buildGdprRows`, `buildGdprDsfaModel`,
 * `reportChapters`) and lay them out with the dependency-free OOXML writer in `docx-lite.js`.
 *
 * Contents: every module has the chapters of `report-sections.js`. A chapter is written when the
 * module holds something for it (`present...Sections()` of the PDF reports, so that all formats and
 * the selection dialog agree) and the user did not leave it out. What was not used is not mentioned;
 * tables have no column without a value. Cover, table of contents, document information and legal
 * notice belong to every document; the document information names the chapters of a selection.
 *
 * `buildDocxReports({ modules, sections, mode, lang, now })` returns `{ id, filename, bytes }[]`:
 * one document with all modules (`mode: 'combined'`) or one per module (`mode: 'per-module'`).
 *
 * Language: every text is resolved in the report language (`tFor(key, lang)`), never in the language
 * of the interface. The models shared with the PDF reports read it from `setPdfLangCtx`.
 *
 * Determinism: `now` flows into the core properties and the ZIP time. Without it the export date of
 * the combined payload applies.
 *
 * @see ./docx-lite.js            writer and builder
 * @see ./docx-report-blocks.js   notes, tables and shared chapters
 */

import {
  ANNEX_III_EXCEPTION_START_NOTE_DE,
  ANNEX_III_EXCEPTION_START_NOTE_EN,
  START_DATE_OPEN_LABELS,
  START_DATE_OPEN_STATUS,
} from '../data/eu-ai-act/annex-iii-exception-start.js';
import { SCOPE_OPEN_LABELS, scopeOpenNote } from '../data/eu-ai-act/section-b-scope.js';
import { transitionStatement } from '../data/eu-ai-act/transition-rule.js';
import { catalogLicenseTextKey } from './catalog-license.js';
import { exportFileLabel } from './export-file-names.js';
import { createDoc, writeDocxBytes, DOCX_MIME_TYPE } from './docx-lite.js';
import {
  INK,
  KEY_FILL,
  MUTED,
  headerCells,
  writeFacts,
  writeReportChapter,
  writeTable,
  writeText,
} from './docx-report-blocks.js';
import {
  flushExportState,
  downloadBlob,
  buildFilename,
  resolveExportAssessmentId,
} from './utils.js';
import { buildCombinedAssessmentPayload } from '../core/analysis-state-adapter.js';
import { buildPublicThreatExportMatrix } from './threat-risk-matrix.js';
import { projectMeasureReportForDisclosure } from './measure-public-projection.js';
import {
  buildModuleMeasureReport,
  buildUnlinkedMeasureReport,
  measureOriginLabel,
  measurePriorityLabel,
  measureStatusLabel,
  resolveMeasureExportItems,
  unlinkedMeasuresTitle,
} from './measure-report-tabular.js';
import { buildAiActModel, openFactLabels } from './xlsx/eu-ai-act-workbook.js';
import {
  aiActReviewReasonsLabel,
  aiActTokenLabel,
  localizeAiActArticleRef,
  requirementEffectText,
} from './xlsx/eu-ai-act-labels.js';
import { localizeLegalSource } from './pdf/v3/lexicon.js';
import {
  presentAiActSections,
  presentAnalysisSections,
  presentGdprSections,
} from './pdf/v3/index.js';
import { certificationNames, docInfoIdentifierRows, tFor3 } from './pdf/v3/shared.js';
import { buildAnalysisV2Model } from './pdf/report-analysis-v2.js';
import { buildGdprV2Model } from './pdf/report-gdpr-v2.js';
import { getSystemData, setPdfLangCtx } from './pdf/report-shared.js';
import { chosenSectionsText, isUsed, sectionLabel, writtenSections } from './report-sections.js';
import { reportChapters } from './report-chapters.js';
import { decisionsText, releaseRows, releaseSummary } from './release-summary.js';
import { resolveNettoPlausibilityFindings } from '../measures/netto-plausibility-notice.js';
import {
  countReductionOnlyPlanned,
  countReductionWithoutMeasure,
} from '../measures/netto-plausibility.js';
import { getState } from '../core/state.js';
import { readRuntimeCustomThreats } from '../core/threat-runtime-state.js';
import { resolveFriaStart } from '../data/eu-ai-act/high-risk-start.js';
import {
  DORA_EVIDENCE_LABEL_DE,
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  pickDoraLang,
  reportedDoraTopics,
} from '../data/crosswalk/aiact-dora.js';
import {
  buildGdprActionRows,
  buildGdprDsfaModel,
  buildGdprKeyFigureRows,
  buildGdprRows,
} from './xlsx/gdpr-workbook.js';
import { gdprCheckpointLabelKey } from './gdpr-findings.js';
import { localizeDsgvoArticleRef } from '../data/dsgvo/article-ref-i18n.js';
import { resolveGdprLegalStatus, toGdprLegalCalendarDate } from '../data/dsgvo/legal-status.js';
import {
  WP248,
  WP248_DSFA_RECOMMEND,
  WP248_DSFA_THRESHOLD,
} from '../data/dsgvo/wp248-criteria.js';
import { localizeRopaField } from '../services/gdpr-ropa.js';
import { brandName, brandPdfConfig } from '../brand/brand-loader.js';
import { confidentialityLabel } from './pdf/report-v2-shared.js';
import { getLogoSvg, svgToPng, parseSvgDimensions } from './pdf-report.js';
import { gdprDsfaVerdictFor } from './gdpr-dsfa-verdict.js';
import { gdprRequirementStateLabel, gdprRiskRowLabel } from './gdpr-completion-text.js';
import { tFor, getCurrentLanguage } from '../core/i18n.js';
import { contentVersionText, riskModelDisplayName, verificationCode } from './provenance-labels.js';
import { getActiveRiskModel, getRiskBands, resolveBandLabel } from '../data/risk-model/index.js';
import { bandRanges } from '../data/risk-model/evaluation.js';
import { scoreBreakdownExportText, scoreFormulaExportText } from './risk-axis-text.js';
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
import { systemProfileReportRows } from './system-profile-export.js';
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
// Module identity; the order here is the order in the document.
// ---------------------------------------------------------------------------
/** @type {ReadonlyArray<'analysis'|'aiact'|'dsgvo'>} */
export const DOCX_MODULES = Object.freeze(['analysis', 'aiact', 'dsgvo']);

/** Name of the module in the shared chapter list (report-sections.js). */
const REPORT_OF = Object.freeze({ analysis: 'analysis', aiact: 'aiact', dsgvo: 'gdpr' });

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

// Template revision, printed on the cover and next to the legal notice.
const DOCX_REPORT_VERSION = '2.1.0';

// ---------------------------------------------------------------------------
// i18n helpers.
//
// Every user-facing literal in this module is an i18n key resolved through
// `tFor(key, lang)`, which returns the string in the REPORT language (`lang`),
// independent of the current UI language - exactly like the PDF's `tPdf`/`_l`
// pattern. The orchestrator owns a family of `export.docx.*` content keys;
// what the PDF also prints reuses the PDF keys (`pdf.v3.*` through pdfText(),
// `pdf.reportType.*`, `pdf.aiact.riskClass`, `gdpr.pdf.*`), so the DOCX tracks
// the PDF wording in both report languages. WP248
// criterion labels (`gdpr.wp.1..9`) and the Art. 35(3) hard-trigger
// descriptions (`gdpr.art35.3a/3b/3c`) reuse their data-catalog keys too; both
// key families exist in both report languages.
// ---------------------------------------------------------------------------

/** Normalise the report language to a supported code. */
function normalizeLang(lang) {
  if (lang === 'en' || lang === 'de') return lang;
  return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
}

function boolLabel(value, lang) {
  return tFor(value ? 'export.docx.common.yes' : 'export.docx.common.no', lang);
}

/** Yes, no, or open while the classification has not decided it (null). */
function flagLabel(value, lang) {
  return value === null ? tFor('export.docx.common.open', lang) : boolLabel(value === true, lang);
}

/** "Obligation title: requirement" of a requirement row; never the internal obligation key. */
function requirementText(item) {
  return [item.obligationTitle, item.requirement]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(': ');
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

/**
 * Planned measures of one threat row in the export language: catalog texts
 * follow the report language like in the PDF (shared rule in
 * catalog-measure-text.js); own texts stay as entered. The status in brackets
 * is the one of the PDF (planned-measure-state.js, set by the threat record).
 * With `details` each measure also names the person responsible and the due date.
 */
function plannedMeasuresText(record, lang, { details = false } = {}) {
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
    .map((item) => {
      const text = resolvePlannedMeasureText(item, threat, lang);
      const more = [
        ['owner', item.owner],
        ['dueDate', formatExportDay(item.dueDate, lang)],
      ]
        .filter(([, value]) => details && value)
        .map(([field, value]) => `${tFor(`measures.field.${field}`, lang)}: ${value}`);
      const notes = [item.statusLabel, ...more].filter(Boolean).join(', ');
      return text && notes ? `${text} (${notes})` : text;
    })
    .filter(Boolean);
  return texts.length ? texts.join('\n') : String(record?.plannedMitigations ?? '');
}

/** Text of the PDF reports with positional values, in the report language. */
function pdfText(key, lang, ...args) {
  return tFor3(`pdf.v3.${key}`, lang, Object.fromEntries(args.map((value, i) => [i, String(value)])));
}

/** Runs a reader of the models shared with the PDF reports in the report language. */
function inReportLanguage(lang, read) {
  setPdfLangCtx(lang);
  try {
    return read();
  } finally {
    setPdfLangCtx(null);
  }
}

const withoutDash = (value) => String(value ?? '').trim().replace(/^[-–]$/, '');

/** Cell with the colours of a risk band; without a band the text alone. */
const bandCell = (text, bandId) =>
  ANALYSIS_RISK_FILL[bandId]
    ? { text, fill: ANALYSIS_RISK_FILL[bandId], color: ANALYSIS_RISK_TEXT[bandId], bold: true }
    : text;

/** Whether a chapter of a module is part of this document. */
const writes = (ctx, module, chapter) => Boolean(ctx.written[module]?.includes(chapter));

// ===========================================================================
// Chapters that several modules have
// ===========================================================================

/**
 * System information, once per document: a combined report has a chapter "scope" per module.
 * `profileRows` take the place of type, phase and users, which the guided profile determines.
 */
function writeSystem(doc, ctx, profileRows = null) {
  if (ctx.systemWritten) return;
  const { lang, system } = ctx;
  const rows = [
    ['cm.sysName', system.name],
    ...(profileRows || [
      ['cm.sysType', (system.systemTypes || []).join(', ')],
      ['cm.sysPhase', system.deploymentPhase],
      ['cm.sysUsers', system.userGroup],
    ]),
    ['cm.sysOwner', system.owner],
    ['cm.sysDesc', system.description],
    ['cm.sysCerts', certificationNames(getState('project'), lang)],
  ]
    .map(([label, value]) => [label.startsWith('cm.') ? pdfText(label, lang) : label, withoutDash(value)])
    .filter(([, value]) => value);
  if (!rows.length) return;
  ctx.systemWritten = true;
  doc.heading(pdfText('scopeSystem', lang), 3);
  writeFacts(doc, rows);
}

/** What the report does not state, below the method. */
function writeLimits(doc, lang, [title, intro, items]) {
  doc.heading(pdfText(title, lang), 3);
  const list = pdfText(items, lang).split('|').join('; ');
  writeText(doc, `${pdfText(intro, lang).replace(/:$/, '')}: ${list}.`);
}

function measureTable(doc, items, lang, refs) {
  writeTable(
    doc,
    [
      { label: tFor('export.measures.id', lang), width: 14 },
      { label: tFor('measures.field.title', lang), width: 33 },
      { label: tFor('measures.field.status', lang), width: 14 },
      { label: tFor('measures.field.priority', lang), width: 10 },
      { label: tFor('measures.field.dueDate', lang), width: 13 },
      { label: tFor('measures.field.origin', lang), width: 14 },
      { label: refs?.label || '', width: 14 },
    ],
    items.map((item) => {
      const due = formatExportDay(item.dueDate, lang);
      return [
        item.id,
        localizedMeasureTitle(item, lang),
        measureStatusLabel(item.status, lang),
        measurePriorityLabel(item.priority, lang),
        due && item.reportScope?.isOverdue
          ? `${due} (${tFor('export.measures.overdue', lang)})`
          : due,
        measureOriginLabel(item.origin, lang),
        refs ? refs.of(linksOf(refs.links, item.id)) : '',
      ];
    }),
  );
}
const linksOf = (links, id) => links.get(String(id)) || [];

/** Measures of the register that belong to the module, with what each of them relates to. */
function writeMeasures(doc, ctx, module, refs = null) {
  const { lang } = ctx;
  const report = ctx.measureReports[module];
  if (!report.items.length) return;
  const { byStatus = {}, overdue } = report.summary;
  const registered = ctx.measureItems.length;
  const count = (n) => (n ? String(n) : '');
  writeFacts(doc, [
    [tFor('export.docx.measures.asOf', lang), formatExportDay(ctx.measuresAsOf, lang)],
    [tFor('export.docx.measures.registerCount', lang), count(registered)],
    [
      tFor('export.docx.measures.moduleCount', lang),
      count(report.items.length === registered ? 0 : report.items.length),
    ],
    [
      tFor('measures.field.status', lang),
      Object.entries(byStatus)
        .filter(([, n]) => n > 0)
        .map(([status, n]) => `${measureStatusLabel(status, lang)}: ${n}`)
        .join(', '),
    ],
    [tFor('export.measures.overdue', lang), count(overdue)],
  ]);
  measureTable(doc, report.items, lang, refs && { ...refs, links: ctx.measureLinks });
}

/** The recorded release as the short statement of the reports. */
const writeReleaseStatement = (doc, { lang }) => {
  for (const [, text] of releaseRows(lang)) writeText(doc, text);
};

function writeLegalSources(doc, sources, lang) {
  writeTable(
    doc,
    [
      { label: lang === 'de' ? 'Quelle' : 'Source', width: 25 },
      { label: lang === 'de' ? 'Version und Veröffentlichung' : 'Version and publication', width: 24 },
      { label: lang === 'de' ? 'Prüfung' : 'Verification', width: 21 },
      { label: lang === 'de' ? 'Adresse' : 'Address', width: 30 },
    ],
    sources.map((source) => {
      const version = legalSourceVersionLabel(source.version, lang);
      const localized = localizeLegalSource(source, version, lang);
      return [
        localizeLegalSource(source, '', lang).title || version,
        [
          localized.version,
          source.publicationDate || source.decisionDate || source.adoptionDate,
        ]
          .filter(Boolean)
          .join(', '),
        [
          source.verification?.verifiedAt || source.verifiedAt,
          provenanceStateLabel(source.verification?.status, lang),
        ]
          .filter(Boolean)
          .join(', '),
        source.url,
      ];
    }),
  );
}

/** Form for the statement, the decision and the signatures, to be filled in by hand or in Word. */
function writeApproval(doc, lang, title, options) {
  doc.heading(pdfText('statementTitle', lang), 3);
  doc.table({ headers: headerCells([pdfText('statementHint', lang)]), rows: [['\n\n\n\n\n']] });
  doc.heading(pdfText(title, lang), 3);
  for (const option of pdfText(options, lang).split('|')) writeText(doc, `☐ ${option}`, { after: 2 });
  doc.keyValue([[pdfText('conditionsLabel', lang), '\n']]);
  doc.heading(pdfText('signTitle', lang), 3);
  const date = { text: `\n${pdfText('datePlaceholder', lang)}`, color: MUTED };
  doc.table({
    headers: headerCells(pdfText('signCols', lang).split('|')),
    rows: pdfText('signRoles', lang)
      .split('|')
      .map((role) => [{ text: role, bold: true }, '', date, '']),
    widths: [20, 30, 18, 32],
  });
}

// ===========================================================================
// AI Risk Check
// ===========================================================================

const byScore = (key) => (a, b) => (b[key]?.score ?? -1) - (a[key]?.score ?? -1);
/** Highest residual risk first, as in the PDF report. */
const rank = (a, b) =>
  byScore('residual')(a, b) || byScore('inherent')(a, b) || Number(a.id) - Number(b.id);

/** Threat of the report with its row of the export table, which keeps the input of the user. */
const recordOf = (ctx, threat) => ctx.threatRecords.get(String(threat.id)) || {};
const threatName = (ctx, threat) => {
  const name = recordOf(ctx, threat).threatName || threat.name;
  return threat.custom ? `${name} (${pdfText('customBadge', ctx.lang)})` : name;
};

/**
 * Highest residual risk of the rated threats and how many threats it covers. Undecided threats and
 * missing ratings are named here, so a part never reads as the result.
 */
function riskPostureLine(stats, lang) {
  const parts = [];
  const open = stats.open.length;
  if (open && stats.processedCount)
    parts.push(
      tFor(`export.docx.section.${open === 1 ? 'analysisOpenOne' : 'analysisOpen'}`, lang, {
        count: open,
        total: stats.total,
      }),
    );
  const { maxBand, population } = stats.residualPanel;
  if (!stats.relevant.length) parts.push(tFor('v2.berichte.word.noneRelevant', lang));
  else if (!maxBand) parts.push(tFor('export.docx.section.analysisPostureNone', lang));
  else {
    const lowest = getRiskBands()[0]?.id;
    parts.push(
      tFor('export.docx.section.analysisPosture', lang, {
        band: resolveBandLabel(maxBand, (key) => tFor(key, lang), lang),
        count: stats.relevant.filter((r) => r.residual.band && r.residual.band.id !== lowest).length,
      }),
    );
    if (population < stats.relevant.length)
      parts.push(
        tFor('v2.berichte.word.rated', lang, { rated: population, relevant: stats.relevant.length }),
      );
  }
  return parts.join(' ');
}

function writeAnalysisSummary(doc, ctx) {
  const { lang, analysis } = ctx;
  writeText(doc, riskPostureLine(analysis.stats, lang), { bold: true });
  if (writes(ctx, 'analysis', 'decisions')) writeText(doc, decisionsText(releaseSummary(), lang));
  // Same rule and count as the PDF. An assessment without any measure is not told that one is missing.
  for (const [key, count] of ctx.measuresUsed
    ? [
        ['analysisPlausibility', ctx.reductionWithoutMeasureCount],
        ['analysisPlannedOnly', ctx.reductionOnlyPlannedCount],
      ]
    : []) {
    if (count)
      writeText(doc, tFor(`export.docx.section.${key}${count === 1 ? 'One' : ''}`, lang, { count }));
  }
  writeRiskMatrix(doc, [...ctx.threatRecords.values()], lang);
}

function writeAnalysisScope(doc, ctx) {
  const { lang, analysis } = ctx;
  writeSystem(
    doc,
    ctx,
    analysis.systemProfile ? systemProfileReportRows(analysis.systemProfile) : null,
  );
  doc.heading(pdfText('scopeModel', lang), 3);
  writeText(doc, pdfText('modelIntro', lang));
  const model = getActiveRiskModel();
  const formula = scoreFormulaExportText(model, lang, { withRanges: true });
  if (formula) writeText(doc, pdfText('matrixFormula', lang, formula), { bold: true });
  const { stats } = analysis;
  const [level, score, inherent, residual] = pdfText('bandsCols', lang).split('|');
  const threats = (panel, counts, band) =>
    stats[panel].population ? String(counts[band?.id] || 0) : '';
  writeTable(
    doc,
    [
      { label: level, width: 22 },
      { label: score, width: 22 },
      { label: inherent, width: 28 },
      { label: residual, width: 28 },
    ],
    (bandRanges(model) || []).map(({ min, max, band }) => [
      bandCell(
        resolveBandLabel(band, (key) => tFor(key, lang), lang),
        band?.id,
      ),
      min === max ? String(max) : pdfText('rangeWords', lang, min, max),
      threats('inherentPanel', stats.inherentCounts, band),
      threats('residualPanel', stats.residualCounts, band),
    ]),
  );
  writeLimits(doc, lang, ['scopeNotStated', 'notStatedIntro', 'notStatedItems']);
}

/** Relevant threats with both ratings, measures and justification. */
function writeRegister(doc, ctx) {
  const { lang } = ctx;
  const { inherentPanel, residualPanel } = ctx.analysis.stats;
  if (inherentPanel.population || residualPanel.population)
    writeText(doc, tFor('export.docx.section.analysisIntro', lang), { muted: true });
  const T = (key) => tFor(`export.docx.table.${key}`, lang);
  writeTable(
    doc,
    [
      { label: T('threatId'), width: 5 },
      { label: T('threatName'), width: 20 },
      { label: T('lifecyclePhase'), width: 13 },
      { label: T('inherentRisk'), width: 10 },
      { label: T('residualRisk'), width: 9 },
      { label: T('plannedMitigations'), width: 22 },
      { label: T('riskJustification'), width: 21 },
    ],
    ctx.ranked.map((threat) => {
      const record = recordOf(ctx, threat);
      return [
        `#${threat.id}`,
        threatName(ctx, threat),
        record.lifecyclePhase,
        ratingCell(record, 'inherent'),
        ratingCell(record, 'residual'),
        plannedMeasuresText(record, lang),
        record.riskJustification,
      ];
    }),
  );
}

/** "9 High" in the colours of the band; the status of a rating that is still missing. */
function ratingCell(record, panel) {
  const status = record[`${panel}AssessmentStatus`];
  if (status && status !== 'assessed') return record[`${panel}AssessmentStatusLabel`];
  const text = [record[`${panel}RiskScore`], record[`${panel}RiskLabel`]]
    .filter((v) => v !== '' && v != null)
    .join(' ');
  return bandCell(text, record[`${panel}RiskBand`]);
}

/** Every relevant threat with its description, the derivation of both ratings and its measures. */
function writeCards(doc, ctx) {
  const { lang } = ctx;
  const model = getActiveRiskModel();
  const failed = new Set(releaseSummary()?.failedReductions);
  const linked = new Map();
  for (const item of ctx.measureReports.threat.items)
    for (const { threatId } of linksOf(ctx.measureLinks, item.id))
      if (threatId != null)
        linked.set(String(threatId), [...(linked.get(String(threatId)) || []), item]);
  const note = (threat) => {
    if (failed.has(String(threat.id))) return pdfText('cardReductionFailed', lang);
    if (threat.reductionPlannedOnly) return pdfText('cardPlannedOnly', lang);
    return threat.reductionUnsupported && ctx.measuresUsed ? pdfText('cardPlausibility', lang) : '';
  };
  for (const threat of ctx.ranked) {
    const record = recordOf(ctx, threat);
    const rating = (panel) => {
      const cell = ratingCell(record, panel);
      if (threat[panel].status !== 'assessed') return cell;
      const text = typeof cell === 'object' ? cell.text : cell;
      const derivation = scoreBreakdownExportText(model, threat[panel].values, lang);
      return derivation ? `${text} (${derivation})` : text;
    };
    const planned = plannedMeasuresText(record, lang, { details: true });
    const items = linked.get(String(threat.id)) || [];
    // Recommendations of the catalog stand in for measures only while the assessment has none for the
    // threat; those of an own threat are input of the user.
    const recommended =
      record.recommendedMitigations && (threat.custom || (!planned && !items.length))
        ? record.recommendedMitigations.split(LIST_SEPARATOR)
        : [];
    doc.heading(`#${threat.id} ${threatName(ctx, threat)}`, 3);
    writeFacts(doc, [
      [tFor('export.docx.table.lifecyclePhase', lang), record.lifecyclePhase],
      [pdfText('factGroup', lang), threat.groupLabel],
      [pdfText('cardSummary', lang), record.threatDescription || threat.summary],
      [pdfText('impactLabel', lang), threat.impact],
      [pdfText('figInherent', lang), rating('inherent')],
      [pdfText('figResidual', lang), rating('residual')],
      [pdfText('justificationLabel', lang), record.riskJustification],
      [tFor('export.docx.table.plannedMitigations', lang), planned],
      [
        pdfText('cardMeasures', lang),
        items
          .map(
            (item) =>
              `${item.id} ${localizedMeasureTitle(item, lang)} (${measureStatusLabel(item.status, lang)})`,
          )
          .join('\n'),
      ],
      [
        pdfText(threat.custom ? 'recommendedLabelOwn' : 'recommendedLabelLinked', lang),
        (threat.custom ? recommended : recommended.slice(0, 4)).join('\n'),
      ],
    ]);
    writeText(doc, note(threat), { before: 4 });
  }
}
// Separator of list cells in the threat table (threat-risk-matrix.js).
const LIST_SEPARATOR = ' | ';

function writeAnalysisMeasures(doc, ctx) {
  const { lang } = ctx;
  writeMeasures(doc, ctx, 'threat', {
    label: pdfText('msrColThreat', lang),
    of: (links) =>
      links
        .filter((link) => link.type === 'threat' && link.threatId != null)
        .map((link) => `#${link.threatId}`)
        .join(', '),
  });
  const unlinked = ctx.unlinkedMeasures.items;
  if (!unlinked.length) return;
  doc.heading(unlinkedMeasuresTitle(lang), 3);
  writeText(doc, tFor('export.measures.unlinkedIntro', lang), { muted: true });
  measureTable(doc, unlinked, lang);
}

function writeThreatList(doc, ctx, threats, withReason) {
  const { lang } = ctx;
  writeTable(
    doc,
    [
      { label: pdfText('colNo', lang), width: 8 },
      { label: pdfText('colThreat', lang), width: withReason ? 36 : 92 },
      { label: withReason ? pdfText('colJustification', lang) : '', width: 56 },
    ],
    threats.map((threat) => {
      const record = recordOf(ctx, threat);
      return [
        `#${threat.id}`,
        threatName(ctx, threat),
        withReason ? record.nonRelevanceJustification || record.riskJustification : '',
      ];
    }),
  );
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
      threat: `#${record.threatId} ${record.threatName}`,
    }));
  });
}

// Legal acts and guidance whose citation exists in both languages.
const TRANSLATED_VERSIONS = [
  'eu-ai-act-2024-1689',
  'gdpr-2016-679',
  'dora-2022-2554',
  'bafin-oh-ikt-ki-2025',
  'edpb-opinion-28-2024',
  'gpai-cop-safety-security-2025',
].map((id) => `refVersion.${id}`);
/** Version of a reference in the report language, others as the source names them. */
function referenceVersion(version, lang) {
  const key = TRANSLATED_VERSIONS.find((id) =>
    ['de', 'en'].some((source) => pdfText(id, source) === version),
  );
  return key ? pdfText(key, lang) : version;
}

function writeThreatReferences(doc, ctx) {
  const { lang } = ctx;
  const labels = referenceEvidenceLabels(lang);
  const relevant = new Set(ctx.ranked.map((threat) => String(threat.id)));
  const records = [...ctx.threatRecords].filter(([id]) => relevant.has(id)).map(([, r]) => r);
  writeText(doc, tFor('threat.references.intro', lang), { muted: true });
  writeTable(
    doc,
    [
      { label: labels.threat, width: 25 },
      { label: labels.framework, width: 16 },
      { label: labels.publication, width: 24 },
      { label: labels.frameworkVersion, width: 20 },
      { label: labels.officialIdentifier, width: 15 },
    ],
    buildDocxReferenceEvidenceRows(records, lang).map(({ evidence, threat }) => [
      threat,
      evidence.framework,
      [evidence.publicationLabel, referenceEvidencePublicationTitle(evidence, lang)]
        .filter(Boolean)
        .join(', '),
      referenceVersion(evidence.frameworkVersion, lang),
      referenceEvidenceDisplayIdentifier(evidence),
    ]),
  );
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

/** One matrix panel (inherent or residual) as a docx-lite DATA table spec. */
function riskMatrixPanelTable(vm) {
  const headers = ['', ...vm.xLabels];
  const rows = vm.yLabels.map((yLabel, r) => [
    { text: yLabel, bold: true, color: INK, fill: KEY_FILL },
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
  // First column (row axis labels) a bit wider than the square-ish cell columns.
  const cells = headers.length - 1;
  return {
    headers: headerCells(headers),
    rows,
    widths: [22, ...Array.from({ length: cells }, () => 78 / cells)],
  };
}

/** Matrix of the inherent and of the residual risk, each once a threat is rated, with the legend. */
function writeRiskMatrix(doc, records, lang) {
  const model = getActiveRiskModel();
  const evaluated = evaluatedThreatsFromRecords(records, model);
  const t = (key, params) => tFor(key, lang, params);
  const panels = ['inherent', 'residual']
    .map((kind) => ({
      kind,
      vm: buildRiskMatrixViewModel({ evaluated, kind, model, t, locale: lang }),
    }))
    .filter(({ vm }) => vm.rows.some((row) => row.some((cell) => !cell.empty)));
  if (!panels.length) return;
  doc.heading(t('export.diagram.matrix.title'), 3);
  // The axes are named in words; the table ticks carry the levels.
  const [{ vm: axes }] = panels;
  writeText(doc, t('export.docx.matrix.axes', { rows: axes.yTitle, columns: axes.xTitle }), {
    muted: true,
    before: 2,
    after: 2,
  });
  for (const { kind, vm } of panels) {
    writeText(doc, t(`export.diagram.matrix.${kind}`), {
      bold: true,
      before: 6,
      after: 2,
      keepNext: true,
    });
    doc.table(riskMatrixPanelTable(vm));
    // Relevant threats without a rating are missing in the panel; for the residual risk the sentence
    // at the top of the chapter says so.
    if (kind === 'inherent') writeText(doc, vm.excludedNote, { before: 2, after: 2 });
  }
  // Only the swatch carries the (light) band colour; the label stays readable on white.
  doc.paragraph(
    buildRiskLegend({ t, locale: lang }).flatMap((band, idx) => [
      { text: `${idx > 0 ? '   ' : ''}■ `, color: rgbToHex(band.fill), bold: true, size: 16 },
      { text: band.label, color: INK, size: 16 },
    ]),
    { before: 4, after: 4 },
  );
  writeText(doc, t('export.diagram.matrix.note'), { muted: true, after: 8 });
}

// ===========================================================================
// EU AI Act Check
// ===========================================================================

/** "3 of 5 (60%)" while there is something to fulfil. */
const progressText = (key, lang, done, total, pct) =>
  total ? tFor(`export.docx.aiact.${key}`, lang, { done: done || 0, total, pct: pct || 0 }) : '';

function writeAiActSummary(doc, ctx) {
  const { lang, aiModel: model } = ctx;
  const { compliance } = model;
  const T = (key) => tFor(`export.docx.aiact.${key}`, lang);
  const classCell = (text, id) => ({
    text,
    fill: AI_ACT_RISK_FILL[id],
    color: AI_ACT_RISK_TEXT[id] || INK,
    bold: true,
  });
  const prohibited = flagLabel(model.prohibited, lang);
  // Answers that leave a fact open make the class provisional.
  const open = localizeAiActArticleRef(openFactLabels(model).join(', '), lang);
  writeFacts(doc, [
    [tFor('pdf.aiact.riskClass', lang), classCell(model.riskClassLabel, model.riskClass)],
    [pdfText('ai.decOpenFactsT', lang), open && pdfText('ai.openFactsNote', lang, open)],
    [T('role'), model.entityRoleLabels.join(', ') || model.entityTypeLabel],
    [T('highRisk'), flagLabel(model.highRisk, lang)],
    [T('highRiskBasis'), localizeAiActArticleRef(model.highRiskBasis.join('; '), lang)],
    [
      T('prohibited'),
      model.prohibited === true ? classCell(prohibited, 'prohibited') : prohibited,
    ],
    [
      `${T('requirements')} (${lang === 'de' ? 'operativ' : 'operative'})`,
      progressText('countOfPct', lang, compliance.checkedCount, compliance.totalCount, compliance.pct),
    ],
    [
      lang === 'de' ? 'Vorbereitung auf künftiges Recht' : 'Readiness for future law',
      progressText(
        'countOfPct',
        lang,
        compliance.futureReadinessCheckedCount,
        compliance.futureReadinessTotalCount,
        compliance.futureReadinessPct,
      ),
    ],
    [
      lang === 'de' ? 'Freiwillige Anforderungen' : 'Voluntary requirements',
      progressText(
        'countOfVoluntary',
        lang,
        compliance.optionalCompletedCount,
        compliance.optionalTotalCount,
      ),
    ],
  ]);
  const notes = model.statusNotes.filter(Boolean);
  if (notes.length)
    writeText(doc, T('statusNotes') + localizeAiActArticleRef(notes.join(' | '), lang), {
      muted: true,
      before: 4,
    });
}

function writeAiActScope(doc, ctx) {
  const { lang } = ctx;
  writeSystem(doc, ctx);
  const provenance = ctx.aiModel.provenance || {};
  const { legalStatus = {}, contentAssurance = {}, classificationReview = {} } = provenance;
  const say = (de, en) => (lang === 'de' ? de : en);
  doc.heading(tFor('pdf.aiact.provenance.title', lang), 3);
  writeFacts(doc, [
    [say('Rechtsstand', 'Legal as of'), provenance.legalAsOf],
    [
      say('Rechtsstatus', 'Legal status'),
      [
        ...new Set(
          [legalStatus.status, legalStatus.operativeLayer].map((v) => provenanceStateLabel(v, lang)),
        ),
      ]
        .filter(Boolean)
        .join(', '),
    ],
    [say('Quellen geprüft am', 'Sources checked on'), provenance.sourceSnapshot?.verifiedAt],
    [
      tFor('pdf.aiact.provenance.packFingerprint', lang),
      verificationCode(contentAssurance.fingerprint),
    ],
    [
      say('Freigabestatus', 'Approval status'),
      provenanceStateLabel(contentAssurance.approvalStatus, lang),
    ],
    [
      say('Klassifikationsstatus', 'Classification status'),
      // State in words; the reason codes stay in the structured export. Without an open review
      // finding the classification is preliminary: no person has confirmed it in the assessment.
      classificationReview.status === 'review-required'
        ? provenanceStateLabel('review-required', lang)
        : formatAiActPdfPublicStatus('confirmed', lang),
    ],
    [
      say('Bewertungsstand / aktueller Rechtsstand', 'Assessment as of / current legal as of'),
      [classificationReview.assessmentAsOf, classificationReview.currentLegalAsOf]
        .filter(Boolean)
        .join(', '),
    ],
  ]);
  writeLimits(doc, lang, ['ai.ch2d', 'cm.notStatedIntro', 'ai.notStated']);
}

function writeAiActPath(doc, ctx) {
  const { lang, aiModel: model } = ctx;
  const T = (key) => tFor(`export.docx.aiact.${key}`, lang);
  const answers = (rows, topicOf) =>
    writeTable(
      doc,
      [
        { label: tFor('export.docx.aiact.colOblId', lang), width: 6 },
        { label: T('colStep'), width: 25 },
        { label: T('colQuestion'), width: 33 },
        { label: T('colAnswer'), width: 24 },
        { label: T('colArticle'), width: 12 },
      ],
      rows.map((row, idx) => [
        String(row.number ?? idx + 1),
        topicOf(row),
        localizeAiActArticleRef(row.question, lang),
        row.answerLabel,
        localizeAiActArticleRef(row.articleRefs, lang),
      ]),
    );
  // A step without a name of its own carries its identifier.
  answers(model.decisionRows, (row) =>
    row.stepLabel === row.questionId ? row.section : row.stepLabel,
  );
  // Answers that are no step of the path, such as those of an earlier course.
  const onPath = new Set(model.decisionRows.map((row) => row.questionId));
  const further = model.inputRows.filter((row) => !onPath.has(row.questionId));
  if (!further.length) return;
  doc.heading(T('userInputs'), 3);
  answers(further, (row) => row.section);
}

/** "Status: confirmed (3 December 2026, A. Example), review needed: No" with the reasons of a review. */
function confirmationText(item, lang) {
  const reasons = aiActReviewReasonsLabel(item.attestationReviewReasons, lang);
  const confirmed = [formatExportDay(item.attestedAt, lang), item.attestedActor]
    .filter(Boolean)
    .join(', ');
  return [
    `Status: ${provenanceStateLabel(item.attestationStatus || 'not-attested', lang)}${confirmed && ` (${confirmed})`}`,
    `${lang === 'de' ? 'erneute Prüfung nötig' : 'review needed'}: ${boolLabel(
      item.attestationReviewRequired === true,
      lang,
    )}`,
    reasons && `${lang === 'de' ? 'Gründe' : 'Reasons'}: ${reasons}`,
  ]
    .filter(Boolean)
    .join(', ');
}

function writeAiActObligations(doc, ctx) {
  const { lang, aiModel: model } = ctx;
  const { obligations, requirementRows } = model;
  // Earlier requirements matter only where something was recorded for them.
  const supersededRequirementRows = model.supersededRequirementRows.filter(
    (item) =>
      item.checked ||
      item.complete ||
      item.evidenceNote ||
      (item.attestationStatus || 'not-attested') !== 'not-attested',
  );
  const T = (key) => tFor(`export.docx.aiact.${key}`, lang);
  const say = (de, en) => (lang === 'de' ? de : en);
  writeTable(
    doc,
    [
      { label: T('colOblId'), width: 5 },
      { label: T('colTitle'), width: 29 },
      { label: T('colArticle'), width: 13 },
      { label: say('Frist nach geltendem Recht', 'Deadline under current law'), width: 15 },
      {
        label: say(
          'Frist zur Vorbereitung (angenommene Änderung)',
          'Preparation deadline (adopted amendment)',
        ),
        width: 15,
      },
      { label: T('colNormStatus'), width: 13 },
      { label: T('colProgress'), width: 10 },
    ],
    // A running number, never the internal obligation key ("aiLiteracy").
    obligations.map((obligation, idx) => [
      String(idx + 1),
      obligation.title,
      localizeAiActArticleRef(obligation.article, lang),
      obligation.operativeDeadline || obligation.operativeDeadlineDate,
      obligation.futureReadinessDeadline || obligation.futureDeadlineDate,
      obligation.deadlineStatusLabel || aiActTokenLabel('legalLayer', obligation.deadlineStatus, lang),
      {
        // A group of voluntary items has no compliance rate.
        text:
          obligation.optionalTotalCount && !obligation.totalCount
            ? say('freiwillig', 'voluntary')
            : `${Number(obligation.pct) || 0}%`,
        align: 'center',
      },
    ]),
  );
  if (obligations.some((obligation) => obligation.deadlineStatus === START_DATE_OPEN_STATUS))
    writeText(
      doc,
      `${START_DATE_OPEN_LABELS[say('labelDe', 'labelEn')]}: ${say(
        ANNEX_III_EXCEPTION_START_NOTE_DE,
        ANNEX_III_EXCEPTION_START_NOTE_EN,
      )}`,
      { muted: true, before: 4 },
    );
  const transition = obligations.map((obligation) => obligation.deadlineInfo?.transition).find(Boolean);
  if (transition) writeText(doc, transitionStatement(lang, transition), { muted: true, before: 4 });
  if (obligations.some((obligation) => obligation.deadlineInfo?.scopeOpen))
    writeText(doc, `${SCOPE_OPEN_LABELS[say('labelDe', 'labelEn')]}: ${scopeOpenNote(lang)}`, {
      muted: true,
      before: 4,
    });

  // `complete` is the canonical progress result: a checkbox alone is insufficient where the
  // catalogue requires a structured Art. 50 evidence note.
  if (requirementRows.length)
    doc.heading(say('Anforderungen und Nachweise', 'Requirements and evidence'), 3);
  writeTable(
    doc,
    [
      { label: say('Anforderung', 'Requirement'), width: 27 },
      { label: say('Artikel', 'Article'), width: 9 },
      { label: say('Rechtswirkung und Einordnung', 'Legal effect and category'), width: 13 },
      { label: say('Abgehakt', 'Checked'), width: 7 },
      { label: say('Bestätigung und Prüfung', 'Confirmation and review'), width: 12 },
      { label: say('Nachweis', 'Evidence'), width: 10 },
      { label: say('Nachweisnotiz', 'Evidence note'), width: 13 },
      { label: say('Vollständig', 'Complete'), width: 9 },
    ],
    requirementRows.map((item) => [
      requirementText(item),
      localizeAiActArticleRef(item.article, lang),
      requirementEffectText(item, lang),
      boolLabel(item.checked === true, lang),
      confirmationText(item, lang),
      item.evidenceLabel ||
        (item.evidenceKey ? say('Nachweis hinterlegt', 'Evidence recorded') : ''),
      item.evidenceNote,
      boolLabel(item.complete === true, lang),
    ]),
  );
  if (!supersededRequirementRows.length) return;
  doc.heading(say('Verlauf abgelöster Anforderungen', 'History of superseded requirements'), 3);
  writeText(
    doc,
    say(
      'Diese früheren Anforderungen zählen in keinem Erfüllungs- und Fortschrittswert.',
      'These earlier requirements count in no completion or progress value.',
    ),
    { muted: true },
  );
  writeTable(
    doc,
    [
      { label: say('Frühere Anforderung', 'Earlier requirement'), width: 45 },
      { label: say('Artikel', 'Article'), width: 13 },
      { label: say('Bestätigung und Prüfung', 'Confirmation and review'), width: 26 },
      { label: say('Früherer Zustand', 'Earlier state'), width: 16 },
    ],
    supersededRequirementRows.map((item) => [
      requirementText(item),
      localizeAiActArticleRef(item.article, lang),
      confirmationText(item, lang),
      [
        `${say('Abgehakt', 'Checked')}: ${boolLabel(item.checked === true, lang)}`,
        `${say('Vollständig', 'Complete')}: ${boolLabel(item.complete === true, lang)}`,
      ].join(', '),
    ]),
  );
}

/** Fundamental rights impact assessment (Art. 27): the state of the duty and what was recorded. */
function writeFria(doc, ctx) {
  const { lang } = ctx;
  const report = ctx.aiModel.friaReport;
  const start = resolveFriaStart(ctx.aiModel.provenance?.legalAsOf || undefined, ctx.aiModel.aiact);
  const filled = report.fields.filter((field) => String(field.value || '').trim()).length;
  if (report.stale) writeText(doc, tFor('export.docx.fria.staleNote', lang), { muted: true });
  else if (!report.applicable) writeText(doc, pdfText('ai.friaPending', lang));
  else if (start.designChangeOnly) writeText(doc, tFor('fria.transition', lang));
  else {
    const day = formatExportDay(start.date, lang);
    const later = start.applies ? '' : 'Later';
    const all = report.fields.length;
    writeText(
      doc,
      filled < all
        ? tFor(`v2.berichte.aiact.friaPartial${later}`, lang, { 0: day, 1: filled, 2: all })
        : pdfText(`ai.friaApplicableDoc${later}`, lang, day),
    );
  }
  // The note on taking over parts of the DPIA presupposes the duty.
  if (report.dsfaComplement && !report.stale)
    writeText(doc, tFor('export.docx.fria.dsfaNote', lang), { muted: true });
  const labels = new Map(
    report.fields.map((field) => [field.id, tFor(field.labelKey, lang) || field.fallback]),
  );
  if (filled)
    writeTable(
      doc,
      [
        { label: tFor('export.docx.fria.colElement', lang), width: 40 },
        { label: tFor('export.docx.fria.colContent', lang), width: 60 },
      ],
      report.fields.map((field) => [
        {
          text: `${localizeAiActArticleRef(field.article, lang)}: ${labels.get(field.id)}`,
          bold: true,
        },
        field.value || pdfText('ai.friaEmpty', lang),
      ]),
    );
  const dpia = report.dataProtectionImpactAssessment || {};
  const list = (...values) => values.flat().filter(Boolean).join(', ');
  const say = (de, en) => (lang === 'de' ? de : en);
  const rows = [
    [say('DSFA/DPIA-Dokument', 'DPIA document'), list(dpia.documentId, dpia.title, dpia.version, dpia.uri)],
    ...(dpia.sectionReferences || []).map((reference) => [
      `${say('Abschnittsreferenz', 'Section reference')}: ${reference.id || reference.sectionId}`,
      list(
        reference.documentId,
        reference.sectionId,
        reference.title,
        reference.version,
        reference.uri,
        (reference.friaFieldIds || []).map((id) => labels.get(id) || id),
        reference.evidenceRefs || [],
      ),
    ]),
    ...(dpia.gapMappings || []).map((mapping) => [
      `${say('Lückenabgleich', 'Gap mapping')}: ${list(
        labels.get(mapping.friaFieldId) || mapping.friaFieldId,
        provenanceStateLabel(mapping.status || 'not-assessed', lang),
      )}`,
      list(
        mapping.sectionReferenceIds || [],
        mapping.gap,
        mapping.action,
        mapping.owner,
        mapping.dueDate,
        mapping.evidenceRefs || [],
      ),
    ]),
  ].filter(([, value]) => value);
  if (!rows.length) return;
  doc.heading(
    say('DSFA/DPIA-Verknüpfung (Art. 27 Abs. 4)', 'DPIA linkage (Art. 27(4))'),
    3,
  );
  writeFacts(doc, rows);
}

/** Relation of the assessment to DORA: the topics for which the application holds evidence. */
function writeDora(doc, ctx) {
  const { lang } = ctx;
  const P = DORA_PANEL_I18N;
  const pick = (text) => pickDoraLang(text, lang);
  writeText(doc, pick(P.intro), { muted: true });
  // No conformity statement: the note is always shown.
  writeText(doc, pick(P.disclaimer), { bold: true });
  writeTable(
    doc,
    [
      { label: pdfText('ai.doraColArticle', lang), width: 14 },
      { label: pick(P.colTopic), width: 44 },
      { label: pick(P.colEvidence), width: 28 },
      { label: pdfText('ai.doraColStatus', lang), width: 14 },
    ],
    reportedDoraTopics(ctx.aiModel.doraReport, getState('threats')).map((topic) => {
      const de = lang === 'de' ? DORA_TOPIC_DE[topic.key] : null;
      return [
        topic.doraArticle,
        [de?.title || topic.titleFallback, de?.note || topic.noteFallback].join('\n'),
        topic.evidence
          .map((ev) => (lang === 'de' && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback)
          .join('\n'),
        pick(P.status[topic.status]) || topic.status,
      ];
    }),
  );
}

function writeAiActMeasures(doc, ctx) {
  const titles = new Map(ctx.aiModel.obligations.map((o) => [o.id, o.title]));
  writeMeasures(doc, ctx, 'euAiAct', {
    label: pdfText('ai.measuresBackCol', ctx.lang),
    of: (links) =>
      [...new Set(links.map((link) => titles.get(link.obligationId)).filter(Boolean))].join('\n'),
  });
}

function writeAiActSources(doc, ctx) {
  const { lang } = ctx;
  const { sources = [], releaseGate } = ctx.aiModel.provenance?.sourceSnapshot || {};
  writeLegalSources(doc, sources, lang);
  const open = releaseGate?.findings?.length;
  if (open)
    writeText(
      doc,
      lang === 'de'
        ? `Quellen mit offener Prüfung: ${open}. Die technischen Details stehen im strukturierten Auditexport.`
        : `Sources with an open review: ${open}. Technical details are in the structured audit export.`,
      { muted: true, before: 4 },
    );
}

// ===========================================================================
// GDPR Check
// ===========================================================================

const GDPR_RISK_LABEL_KEYS = Object.freeze({
  low: 'risk.low',
  medium: 'risk.medium',
  high: 'risk.high',
  'not-evaluated': 'risk.notEvaluated',
});

/** Result of the DPIA determination, risk level, checkpoints and recommendations. */
function writeGdprSummary(doc, ctx) {
  const { lang } = ctx;
  const { dpia, answers, riskLevel, riskNoteKeys, checkpoints, breakdown } = ctx.dsfa;
  const L = (key) => tFor(key, lang);
  const status = dpia.status || 'not-required';
  // Shared verdict (export/gdpr-dsfa-verdict.js): with the DPIA in place it reads "required and in
  // place" with the legal basis as reasoning, as in the PDF and the interface.
  const verdict = gdprDsfaVerdictFor(dpia, answers, lang, { statusLabel: dpiaVerdictLabel });
  // Muted colour of the PDF, no traffic light.
  writeText(doc, verdict.label, {
    bold: true,
    color: verdict.inPlace
      ? DPIA_STATUS_COLOR['in-place']
      : DPIA_STATUS_COLOR[status] || DPIA_STATUS_COLOR['not-required'],
  });
  if (verdict.explanation) writeText(doc, L('export.docx.dsgvo.reason') + verdict.explanation);
  writeFacts(doc, [
    [
      gdprRiskRowLabel(breakdown, lang),
      L(GDPR_RISK_LABEL_KEYS[riskLevel] || GDPR_RISK_LABEL_KEYS['not-evaluated']),
    ],
    ...ctx.gdprCompletion,
  ]);
  for (const key of riskNoteKeys) writeText(doc, L(key), { muted: true, before: 4 });
  if (checkpoints.length) {
    doc.heading(L('export.docx.dsgvo.checkpoints'), 3);
    writeTable(
      doc,
      [{ label: L('export.docx.dsgvo.colCheckpoint'), width: 100 }],
      checkpoints.map((id) => [L(gdprCheckpointLabelKey(id))]),
    );
  }
  const [headers, ...actions] = ctx.gdprActions;
  if (!actions.length) return;
  doc.heading(L('gdpr.pdf.actionRecs'), 3);
  const widths = [16, 26, 40, 18];
  writeTable(
    doc,
    headers.map((label, i) => ({ label, width: widths[i] })),
    actions,
  );
}

function writeGdprScope(doc, ctx) {
  const { lang } = ctx;
  writeSystem(doc, ctx);
  doc.heading(pdfText('dp.ch2b', lang), 3);
  writeFacts(doc, [
    [pdfText('dp.frBasis', lang), pdfText('dp.frBasisVal', lang)],
    [
      pdfText('dp.frWp', lang),
      pdfText('dp.frWpVal', lang, WP248_DSFA_THRESHOLD, WP248_DSFA_RECOMMEND),
    ],
  ]);
  writeLimits(doc, lang, ['dp.ch2d', 'cm.notStatedIntro', 'dp.notStated']);
}

/** DPIA determination: value, legal basis and all nine WP 248 criteria with their answer. */
function writeGdprDpia(doc, ctx) {
  const { lang } = ctx;
  const { dpia, wp248 } = ctx.dsfa;
  const T = (key) => tFor(`export.docx.dsgvo.${key}`, lang);
  // Outside the scope of the GDPR the criteria are not asked: the result stands alone, as in the PDF.
  if (dpia.status === 'not-applicable') {
    const { label, explanation } = gdprDsfaVerdictFor(dpia, ctx.dsfa.answers, lang, {
      statusLabel: dpiaVerdictLabel,
    });
    writeText(doc, label, { bold: true });
    writeText(doc, explanation);
    return;
  }
  writeFacts(doc, [
    [T('wp248Score'), String(dpia.wpScore ?? 0)],
    [T('legalBasis'), dpia.article ? localizeDsgvoArticleRef(dpia.article, lang) : ''],
  ]);
  writeText(doc, T('contextNote'), { muted: true, before: 4 });
  doc.heading(T('wp248Table'), 3);
  writeTable(
    doc,
    [
      { label: T('colCriterion'), width: 80 },
      { label: T('colStatus'), width: 20 },
    ],
    wp248.map((row) => [wp248CriterionLabel(row.id, lang), wp248StatusLabel(row.status, lang)]),
  );
}

const ROPA_STATUS_KEYS = Object.freeze({
  documented: 'gdpr.ropa.status.documented',
  partial: 'gdpr.ropa.status.partial',
  gap: 'gdpr.ropa.status.gap',
  'not-applicable': 'gdpr.ropa.status.notApplicable',
});

/** Mandatory details of the record of processing activities (Art. 30) from the answers. */
function writeRopa(doc, ctx) {
  const { lang, ropa } = ctx;
  const { counts, relevant } = ropa.summary;
  // Only an answer states whether the processing is entered in the record.
  const registerDeclared = ctx.dsfa.answers['nachweis-1'] ? ropa.summary.registerDeclared : null;
  writeText(doc, `${pdfText('dp.ropaIntro', lang)} ${pdfText('dp.ropaNotRegister', lang)}`, {
    muted: true,
  });
  writeText(
    doc,
    [
      pdfText(`dp.ropaRegime.${ropa.regime === 'art30-2' ? 'processor' : 'controller'}`, lang),
      registerDeclared === true && pdfText('dp.ropaDeclared', lang),
      registerDeclared === false && pdfText('dp.ropaNotDeclared', lang),
    ]
      .filter(Boolean)
      .join(' '),
  );
  writeText(doc, pdfText('dp.ropaCount', lang, counts.documented || 0, relevant), { bold: true });
  const [entry, details, missing] = pdfText('dp.ropaCols', lang).split('|');
  writeTable(
    doc,
    [
      { label: entry, width: 26 },
      { label: details, width: 37 },
      { label: missing, width: 37 },
    ],
    ropa.fields.map((field) => {
      const { label, values, note } = localizeRopaField(field, (key, params) =>
        tFor(key, lang, params),
      );
      const status = tFor(ROPA_STATUS_KEYS[field.status] || ROPA_STATUS_KEYS.gap, lang);
      return [
        [label, localizeDsgvoArticleRef(field.article || '', lang), status].filter(Boolean).join('\n'),
        values.join('\n') || pdfText('dp.ropaNothing', lang),
        field.status === 'documented' ? pdfText('dp.ropaDocumented', lang) : note || status,
      ];
    }),
  );
}

/** Every applicable question with its answer and comment, as in the workbook. */
function writeGdprAnswers(doc, ctx) {
  const { lang } = ctx;
  writeText(doc, tFor('export.docx.dsgvo.scopeNote', lang), { muted: true });
  const [headers, ...rows] = ctx.gdprRows;
  // No., section, question, article, source, answer, comment
  const widths = [5, 13, 30, 11, 9, 12, 20];
  const ANSWER = 5;
  writeTable(
    doc,
    headers.map((label, i) => ({ label, width: widths[i] })),
    rows.map((row) =>
      row.map((value, i) =>
        withoutDash(value) || i !== ANSWER ? withoutDash(value) : pdfText('dp.ansOpen', lang),
      ),
    ),
  );
}

// The next three chapters come from the interface in the report language (modules/dsgvo/engine.js).
function writeGdprPlausibility(doc, { gdprExtras: { plausibility } }) {
  writeText(doc, plausibility.intro, { muted: true });
  for (const item of plausibility.items) writeText(doc, item);
}

/** State of a requirement in words, below it the evidence. */
const requirementState = (req, lang) =>
  [gdprRequirementStateLabel(req.state, lang), req.evidence].filter(Boolean).join('\n');

function writeGdprRoles(doc, { lang, gdprExtras: { obligations } }) {
  writeText(doc, obligations.intro, { muted: true });
  writeText(doc, obligations.roleLine, { bold: true });
  const [requirement, reference, state] = pdfText('dp.rolesCols', lang).split('|');
  for (const block of obligations.blocks) {
    doc.heading(`${block.title}${block.article ? ` (${block.article})` : ''}`, 3);
    writeText(doc, block.state, { muted: true });
    writeTable(
      doc,
      [
        { label: requirement, width: 55 },
        { label: reference, width: 20 },
        { label: state, width: 25 },
      ],
      (block.reqs || []).map((req) => [req.text, req.anchor, requirementState(req, lang)]),
    );
  }
}

function writeGdprCrosswalk(doc, { lang, gdprExtras: { crosswalk } }) {
  writeText(doc, crosswalk.intro, { muted: true });
  writeText(doc, crosswalk.summary);
  const [topic, aiAct, gdpr] = pdfText('dp.crossCols', lang).split('|');
  writeTable(
    doc,
    [
      { label: topic, width: 26 },
      { label: aiAct, width: 37 },
      { label: gdpr, width: 37 },
    ],
    crosswalk.rows.map((row) => [
      { text: row.label, bold: true },
      row.aiLine,
      [row.gdprLine, row.note].filter(Boolean).join('\n'),
    ]),
  );
}

function writeGdprSources(doc, { lang, now }) {
  writeLegalSources(doc, resolveGdprLegalStatus(toGdprLegalCalendarDate(now)).sources, lang);
}

// ===========================================================================
// Chapters of the modules
// ===========================================================================

const oversight = (id) => (doc, ctx) => writeReportChapter(doc, ctx.chapters.get(id));

/** One writer per chapter of report-sections.js; the version comparison has a report of its own. */
export const DOCX_CHAPTERS = Object.freeze({
  analysis: {
    summary: writeAnalysisSummary,
    scope: writeAnalysisScope,
    register: writeRegister,
    cards: writeCards,
    measures: writeAnalysisMeasures,
    decisions: oversight('decisions'),
    evidence: oversight('evidence'),
    chains: oversight('chains'),
    release: oversight('release'),
    review: oversight('review'),
    notRelevant: (doc, ctx) => writeThreatList(doc, ctx, ctx.analysis.stats.notRelevant, true),
    open: (doc, ctx) => writeThreatList(doc, ctx, ctx.analysis.stats.open, false),
    norms: writeThreatReferences,
    approval: (doc, { lang }) => writeApproval(doc, lang, 'decisionTitle', 'decisionOptions'),
  },
  aiact: {
    summary: writeAiActSummary,
    scope: writeAiActScope,
    path: writeAiActPath,
    obligations: writeAiActObligations,
    fria: writeFria,
    dora: writeDora,
    measures: writeAiActMeasures,
    release: writeReleaseStatement,
    sources: writeAiActSources,
    approval: (doc, { lang }) =>
      writeApproval(doc, lang, 'decisionTitleAiact', 'decisionOptionsResult'),
  },
  dsgvo: {
    summary: writeGdprSummary,
    scope: writeGdprScope,
    dpia: writeGdprDpia,
    ropa: writeRopa,
    answers: writeGdprAnswers,
    plausibility: writeGdprPlausibility,
    roles: writeGdprRoles,
    crosswalk: writeGdprCrosswalk,
    measures: (doc, ctx) => writeMeasures(doc, ctx, 'gdpr'),
    release: writeReleaseStatement,
    sources: writeGdprSources,
    approval: (doc, { lang }) =>
      writeApproval(doc, lang, 'decisionTitleResult', 'decisionOptionsResult'),
  },
});

/** Chapters with wide tables, written on pages in landscape format. */
const LANDSCAPE = Object.freeze({
  analysis: ['register', 'decisions', 'evidence', 'chains', 'release', 'review'],
  aiact: ['obligations'],
  dsgvo: ['answers'],
});

/** One module: its heading and the chapters of this document, numbered as "2.3". */
function writeModule(doc, ctx, id, number) {
  const chapters = ctx.written[id];
  const isLandscape = (chapter) => LANDSCAPE[id].includes(chapter);
  doc.startPage({ landscape: isLandscape(chapters[0]) });
  doc.heading(`${number}. ${moduleLabel(id, ctx.lang)}`, 1, { bookmark: `docx-${id}` });
  chapters.forEach((chapter, i) => {
    const landscape = isLandscape(chapter);
    if (landscape !== doc.landscape) doc.startPage({ landscape });
    doc.heading(`${number}.${i + 1} ${sectionLabel(REPORT_OF[id], chapter, ctx.lang)}`, 2);
    DOCX_CHAPTERS[id][chapter](doc, ctx);
  });
}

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

/** Name of the system: the system information of the assessment, else the snapshot of the payload. */
function systemNameOf(combined) {
  const name = String(combined?.system?.name || '').trim();
  if (name) return name;
  try {
    return String(readSystemData()?.name || '').trim();
  } catch {
    return '';
  }
}

/**
 * Cover descriptor of the executive masthead: wordmark (title), subtitle, report title, a muted date
 * line and the table with the system and document details.
 */
function coverDescriptor(ctx, modules) {
  const { lang, combined } = ctx;
  const versioning = combined?.versioning || {};
  const pdf = brandPdfConfig() || {};
  const title = brandName();
  // The product name stands once on the cover: a subtitle equal to the title is left out.
  const subtitleText = String(
    pdf.subtitle || tFor('export.docx.cover.subtitle', lang) || '',
  ).trim();
  const subtitle = subtitleText && subtitleText !== String(title || '').trim() ? subtitleText : '';
  const createdLabel = tFor('export.docx.cover.created', lang);
  const createdValue = formatExportDay(combined?.exportDate, lang) || exportEmptyValue(lang);

  return {
    title,
    subtitle,
    reportTitle:
      modules.length === 1
        ? reportTitle(modules[0], lang)
        : tFor('export.docx.cover.combinedTitle', lang),
    dateLine: `${createdLabel}: ${createdValue}`,
    meta: [
      [tFor('export.docx.cover.system', lang), systemNameOf(combined)],
      [
        tFor('export.docx.cover.version', lang),
        versioning.major != null || versioning.minor != null
          ? `v${Number(versioning.major) || 1}.${Number(versioning.minor) || 0}`
          : '',
      ],
      [
        tFor('export.docx.cover.modules', lang),
        modules.map((id) => moduleLabel(id, lang)).join(', '),
      ],
      [createdLabel, createdValue],
      [tFor('export.docx.cover.template', lang), DOCX_REPORT_VERSION],
      // Confidentiality label as in the PDF footer (brand.config.js, '' = no label).
      [
        tFor('export.docx.cover.confidentiality', lang),
        confidentialityLabel(lang, tFor('pdf.v2.confidential', lang)),
      ],
      ...(modules.some((id) => writes(ctx, id, 'release')) ? releaseRows(lang) : []),
    ].filter(([, value]) => value),
  };
}

/** Document information, with the chapters of a report made from a selection, and legal notice. */
function writeDocumentInfo(doc, ctx, modules) {
  const { lang } = ctx;
  const included = tFor('v2.berichte.included', lang);
  const provenance = modules.includes('analysis') ? ctx.analysis.provenance : null;
  const catalog = contentVersionText(provenance?.catalogVersion, lang);
  doc.startPage();
  doc.heading(pdfText('secDocInfo', lang), 1, { bookmark: 'docx-info' });
  writeFacts(doc, [
    ...docInfoIdentifierRows(lang, {
      assessmentId: ctx.assessmentId,
      appId: ctx.system.appId,
      grcRefId: ctx.system.grcRefId,
    }),
    ...modules.map((id) => [
      modules.length > 1 ? `${included} (${moduleLabel(id, lang)})` : included,
      chosenSectionsText(REPORT_OF[id], ctx.present[id], ctx.sections[id], lang),
    ]),
    [pdfText('metaRiskModel', lang), provenance && riskModelDisplayName(provenance.riskModelId, lang)],
    [
      pdfText('metaBasis', lang),
      catalog.text &&
        pdfText(catalog.dated ? 'metaBasisValue' : 'metaBasisVersionValue', lang, catalog.text),
    ],
    [pdfText('metaFingerprint', lang), verificationCode(provenance?.fingerprint)],
    [pdfText('docInfoLanguage', lang), lang === 'de' ? 'Deutsch' : 'English'],
  ]);
  const catalogTexts =
    modules.includes('analysis') || modules.some((id) => writes(ctx, id, 'measures'));
  doc.heading(tFor('export.docx.legal.title', lang), 2);
  // Only a report with texts of the riskfant catalogue names their license.
  const catalogLicense = catalogTexts ? catalogLicenseTextKey() : '';
  doc.legalNotice([
    tFor('export.docx.legal.tool', lang),
    modules.includes('dsgvo') ? tFor('gdpr.pdf.dpiaContextExplanation', lang) : '',
    catalogLicense ? tFor(catalogLicense, lang) : '',
  ]);
  writeText(
    doc,
    tFor('export.docx.legal.provenance', lang, {
      brand: brandName(),
      version: DOCX_REPORT_VERSION,
    }),
    { muted: true },
  );
}

// ===========================================================================
// Context assembly + composable build
// ===========================================================================

/** Which chapters of a module hold something: the same functions the selection dialog reads. */
const PRESENT = Object.freeze({
  analysis: presentAnalysisSections,
  aiact: presentAiActSections,
  dsgvo: presentGdprSections,
});

/**
 * Chapters to write per requested module, and the models they read. A check that was not used and a
 * module without a chosen chapter are left out.
 */
function buildCtx(requested, sections, lang, measures) {
  const { gdprExtras } = measures;
  const measureItems = resolveMeasureExportItems(measures);
  const shared = { ...measures, measureItems, v2Extras: gdprExtras };
  const present = {};
  const written = {};
  for (const id of DOCX_MODULES.filter((module) => requested.includes(module))) {
    present[id] = PRESENT[id](lang, shared);
    const chapters = isUsed(present[id])
      ? writtenSections(REPORT_OF[id], present[id], sections[id]).filter(
          (chapter) => DOCX_CHAPTERS[id][chapter],
        )
      : [];
    if (chapters.length) written[id] = chapters;
  }
  const selection = DOCX_MODULES.filter((id) => written[id]);
  const ctx = { lang, present, written, selection, sections, gdprExtras, measureItems };
  const report = (build) => projectMeasureReportForDisclosure(build(shared), shared);
  const moduleReport = (module) => report((options) => buildModuleMeasureReport(module, options));

  ctx.system = inReportLanguage(lang, getSystemData);
  ctx.measuresAsOf = measures.measureSnapshot?.asOf || measures.asOf;
  ctx.measureLinks = new Map(measureItems.map((item) => [String(item.id), item.links || []]));
  ctx.measureReports = {};
  if (selection.includes('analysis')) {
    ctx.analysis = inReportLanguage(lang, () => buildAnalysisV2Model(lang, shared));
    ctx.ranked = [...ctx.analysis.stats.relevant].sort(rank);
    ctx.threatRecords = new Map(
      buildPublicThreatExportMatrix({ language: lang, measureItems }).records.map((record) => [
        String(record.threatId),
        record,
      ]),
    );
    ctx.chapters = new Map(reportChapters(lang).map((chapter) => [chapter.id, chapter]));
    const findings = resolveNettoPlausibilityFindings(measureItems);
    ctx.reductionWithoutMeasureCount = countReductionWithoutMeasure(findings);
    ctx.reductionOnlyPlannedCount = countReductionOnlyPlanned(findings);
    ctx.measuresUsed = measureItems.length > 0 || ctx.analysis.stats.mitigationCount > 0;
    ctx.measureReports.threat = moduleReport('threat');
    ctx.unlinkedMeasures = report(buildUnlinkedMeasureReport);
  }
  if (selection.includes('aiact')) {
    ctx.aiModel = buildAiActModel({ lang });
    ctx.measureReports.euAiAct = moduleReport('euAiAct');
  }
  if (selection.includes('dsgvo')) {
    ctx.gdprRows = buildGdprRows({ lang }).rows;
    ctx.dsfa = buildGdprDsfaModel();
    ctx.gdprActions = buildGdprActionRows({ lang }).rows;
    ctx.gdprCompletion = buildGdprKeyFigureRows({ lang, v2Extras: gdprExtras }).completion;
    ctx.ropa = inReportLanguage(lang, () => buildGdprV2Model(lang, shared)).ropa;
    ctx.measureReports.gdpr = moduleReport('gdpr');
  }
  return ctx;
}

/** One document: cover, table of contents, the modules, document information and legal notice. */
function writeDocument(ctx, modules, logo) {
  const cover = coverDescriptor(ctx, modules);
  const doc = createDoc({
    lang: ctx.lang,
    tocLabels: { heading: tFor('export.docx.toc.heading', ctx.lang) },
    // The Assessment-ID in footer and core metadata ties the printed evidence to the assessment.
    footerText: ctx.assessmentId,
    coreProps: {
      title: cover.reportTitle,
      subject: cover.subtitle,
      keywords: [ctx.assessmentId, cover.reportTitle].filter(Boolean).join(', '),
    },
  });
  doc.cover({ ...cover, logo });
  doc.startPage();
  doc.tableOfContents();
  // Every document describes the system once.
  const own = { ...ctx, systemWritten: false };
  modules.forEach((id, i) => writeModule(doc, own, id, i + 1));
  writeDocumentInfo(doc, own, modules);
  return doc;
}

/**
 * Render the selected modules into one or more DOCX byte arrays.
 *
 * @param {Object} [opts]
 * @param {Array<'analysis'|'aiact'|'dsgvo'>} opts.modules  modules to render; a check that was not
 *   used is left out
 * @param {{ analysis?: string[]|null, aiact?: string[]|null, dsgvo?: string[]|null }} [opts.sections]
 *   chosen chapters per module (report-sections.js); null or missing: everything the module holds
 * @param {'combined'|'per-module'} [opts.mode='combined']
 * @param {'de'|'en'} [opts.lang]  report language (defaults to the UI language)
 * @param {object} [opts.gdprExtras] chapters the interface adds to the GDPR Check in the report
 *   language (pdfExtras() of modules/dsgvo/engine.js)
 * @param {Date} [opts.now]        determinism anchor (defaults to the fresh
 *   `exportDate` of the combined payload). Threaded into core props + ZIP time.
 * @param {Date|string|number} [opts.asOf] measures overdue cut-off; defaults to `now`.
 * @param {object[]} [opts.measureItems] frozen canonical measure population.
 * @param {object} [opts.measureSnapshot] frozen cross-format measure snapshot.
 * @param {string} [opts.measureAssessmentId] explicit measure assessment scope.
 * @param {string} [opts.measureSystemId] explicit measure system scope.
 * @returns {Promise<Array<{id:string,filename:string,bytes:Uint8Array}>>}
 */
export async function buildDocxReports({
  modules,
  sections,
  mode = 'combined',
  lang,
  gdprExtras,
  now,
  asOf,
  measureItems,
  measureSnapshot,
  measureAssessmentId,
  measureSystemId,
  assessmentId,
  systemId,
  measureStrict,
} = {}) {
  await flushExportState('docx-export');

  const combined = buildCombinedAssessmentPayload();
  const stamp =
    now instanceof Date && !Number.isNaN(now.getTime())
      ? now
      : new Date(combined && combined.exportDate ? combined.exportDate : Date.now());
  let snapshot = measureSnapshot;
  if (!Array.isArray(measureItems) && !snapshot) {
    const module = await import('./measure-export-snapshot.js');
    snapshot = module.requireCompleteMeasureSnapshot(
      await module.collectMeasureExportSnapshot({
        asOf: asOf ?? stamp,
        strict: measureStrict !== false,
      }),
    );
  }

  const ctx = buildCtx(Array.isArray(modules) ? modules : [], sections || {}, normalizeLang(lang), {
    measureItems: measureItems ?? snapshot?.items,
    measureSnapshot: snapshot,
    measureAssessmentId: measureAssessmentId ?? assessmentId,
    measureSystemId: measureSystemId ?? systemId,
    measureStrict,
    asOf: asOf ?? stamp,
    gdprExtras,
  });
  if (!ctx.selection.length) throw new Error('[rkf docx] no contents to write');
  ctx.combined = combined;
  ctx.now = stamp;
  ctx.assessmentId = resolveExportAssessmentId({ now: stamp });

  // Rasterize the logo ONCE (shared across the documents). null outside a browser or on failure: the
  // cover then renders without a logo.
  const logo = await getCoverLogo();
  const documents =
    mode === 'per-module' || ctx.selection.length === 1
      ? ctx.selection.map((id) => [id, [id], exportFileLabel(id, 'report', ctx.lang)])
      : [['combined', ctx.selection, exportFileLabel(null, 'combinedReport', ctx.lang)]];
  return documents.map(([id, selection, label]) => ({
    id,
    filename: buildFilename(label, 'docx', {
      system: combined && combined.system,
      assessmentId: ctx.assessmentId,
      now: stamp,
    }),
    bytes: writeDocxBytes(writeDocument(ctx, selection, logo), { now: stamp }),
  }));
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
