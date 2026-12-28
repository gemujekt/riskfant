/**
 * @file export/pdf/report-aiact-v2.js
 * EU AI Act report: data model and building blocks.
 *
 * The report is rendered by ./v3/aiact.js, which imports the model from here;
 * generateAiActReportV2() in this module is not on an export path.
 *
 * Report content:
 *  - FRIA section (Art. 27): the six capture fields from step 5 appear in the
 *    PDF, including the applicability gate (resolveFriaApplicabilityFromSlice),
 *    a pending state (self-assessment still open) and the Art. 27(4) note on
 *    the link to the DPIA.
 *  - Classification as a result banner with rationale plus a numbered
 *    decision path (question/answer/legal basis), built entirely from state,
 *    NO DOM reads.
 *  - Obligation check as a checklist with article anchors, deadlines from the
 *    legal calendar incl. status (e.g. Digital Omnibus pending) and the
 *    fulfilment state per obligation.
 *  - Re-assessment note (validity period of the classification).
 *  - Document information with the content-pack fingerprint and the review
 *    state of the legal calendar.
 *  - DORA governance-evidence section: only in a financial high-risk context
 *    (Annex III 5(b)/5(c), isDoraFinancialContext), the same descriptive
 *    mapping as the step-5 panel (dora-evidence-panel.js), including the
 *    non-conformity disclaimer and a marker on each evidence block that is
 *    not present.
 *
 * Data sources (all state-based, pinned to the report language):
 *  - buildAiActModel({lang}) from export/xlsx/eu-ai-act-workbook.js, the same
 *    localized model source as the XLSX and DOCX exports (classification,
 *    obligations with deadlines, decision path).
 *  - resolveFriaApplicabilityFromSlice/buildFriaReportSection from
 *    data/eu-ai-act/fria.js (step-5 slice `fria`).
 *  - isDoraFinancialContext/buildDoraEvidenceReportModel/availableDoraEvidenceBlocks
 *    from data/crosswalk/aiact-dora.js, the same derivation as the panel.
 *  - packApprovalFingerprint(buildEuAiActContentPack()) for content
 *    provenance.
 *
 * @module export/pdf/report-aiact-v2
 */

import { legalSourceChecksum, legalSourceLine } from '../legal-source-text.js';
import { verificationCode } from '../provenance-labels.js';
import {
  exportEmptyValue,
  exportJoinedOrEmpty,
  formatExportDateTime,
} from '../export-text-rules.js';
import { getState } from '../../core/state.js';
import { annexStartDates } from '../xlsx/eu-ai-act-labels.js';
import { buildAiActModel } from '../xlsx/eu-ai-act-workbook.js';
import {
  FRIA_OBLIGATION_ID,
  resolveFriaApplicabilityFromSlice,
  buildFriaReportSection,
} from '../../data/eu-ai-act/fria.js';
import {
  resolveHighRiskStart,
  fallsUnderBothAnnexes,
  transitionStartDate,
} from '../../data/eu-ai-act/high-risk-start.js';
import { transitionNotes } from '../../data/eu-ai-act/transition-rule.js';
import { toEuAiActLegalCalendarDate } from '../../data/eu-ai-act/legal-date.js';
import { getAiActNormCalendarRetrievedAt } from '../../data/eu-ai-act/norm-calendar.js';
import {
  isDoraFinancialContext,
  availableDoraEvidenceBlocks,
  buildDoraEvidenceReportModel,
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  DORA_EVIDENCE_LABEL_DE,
  pickDoraLang,
} from '../../data/crosswalk/aiact-dora.js';
import { buildFilename, safeToast, flushExportState, resolveExportAssessmentId } from '../utils.js';
import {
  pdfFailureMessage,
  pdfGlyphReplacementNotice,
  pdfReadyMessage,
} from './pdf-toast-messages.js';
import {
  tPdf,
  setPdfLangCtx,
  getSystemData,
  buildReportConfig,
  getLogoSvg,
  svgToPng,
  readVersionLabel,
  readReportRevision,
  loadJsPdf,
  formatDateTime,
  aiActReportModuleName,
  pdfNow,
} from './report-shared.js';
import {
  INK,
  MUTED,
  FAINT,
  CHIP_STYLES,
  PAGE,
  contentWidth,
  sanitizePdfText,
  makeDict,
  setFont,
  fitKpiValueFont,
  newPage,
  ensureRoom,
  drawWrapped,
  applyReportMetadata,
  applyPdfOutline,
  downloadPdfDocument,
  drawSectionTitle,
  drawToc,
  drawBrandRow,
  drawChip,
  drawMetaGrid,
  drawKeyValueRows,
  drawVerdictBanner,
  drawPathList,
  drawQaBlock,
  drawChecklistRow,
  drawRunningChrome,
  drawCoverFooterLine,
  drawLegalSection,
  fmtLongDateTime,
  confidentialityLabel,
  clampLines,
  fitCoverMetaAndLede,
  drawCoverLede,
  docInfoIdentifierRows,
  docInfoGlyphRow,
  drawTitleLines,
} from './report-v2-shared.js';
import { countPdfTextReplacements } from './pdf-text-safety.js';
import { assertPdfExportSize } from './pdf-size-policy.js';
import {
  buildPdfMeasureProjection,
  drawMeasuresSection,
  measureTraceRows,
  snapshotItems,
} from './report-measures-v2.js';
import {
  buildAiActPdfRequirementDescription,
  formatAiActPdfContentApproval,
  formatAiActPdfPublicStatus,
  formatAiActPdfPublicStatusList,
  summarizeAiActPdfClassificationReview,
} from './report-aiact-public-details.js';

/** Template version of this generator. */
export const AIACT_REPORT_V2_TEMPLATE_VERSION = '2.2.2-a';

const L = makeDict('pdf.v2');
const LA = makeDict('pdf.v2.aiact');

// Optional ui-v2 wording. Set only for one export through `options.v2Copy`;
// without it every text below uses its default wording.
let _v2Copy = null;
/** ui-v2 text for `key` when `v2Copy` is set, otherwise the default text. */
const V2 = (key, locale, fallback, ...args) => (_v2Copy ? LA(key, locale, ...args) : fallback);

/**
 * Semantics of the risk classes for chips/banners: neutral, descriptive
 * rather than alarming (GRC wording).
 */
const CLASS_SEMANTICS = {
  prohibited: 'bad',
  high: 'warn',
  limited: 'acc',
  gpaiModelSystemicRisk: 'acc',
  gpaiModel: 'acc',
  minimal: 'ok',
  manufacturerOnly: 'neutral',
  authorisedRepresentative: 'neutral',
  outOfScope: 'neutral',
  excluded: 'neutral',
};

// ============================================================================
// DATA MODEL
// ============================================================================

function buildFriaV2Model() {
  let applicability = { applicable: false, pending: false, base: false, triggers: {} };
  try {
    applicability = resolveFriaApplicabilityFromSlice(getState('aiact') || {});
  } catch (err) {
    console.warn('[RKF PDF V2] FRIA applicability unavailable:', err);
  }
  let section = {
    fields: [],
    hasContent: false,
    dsfaComplement: false,
    applicable: false,
    stale: false,
  };
  try {
    // Two-argument form: the aiact slice supplies the applicable/stale
    // derivation; captured content is never dropped from the export, but marked
    // as stale when it no longer applies.
    section = buildFriaReportSection(getState('fria') || {}, getState('aiact') || {});
  } catch (err) {
    console.warn('[RKF PDF V2] FRIA section unavailable:', err);
  }
  return { applicability, section };
}

/**
 * DORA governance-evidence model for the current `aiact` slice - gated on isDoraFinancialContext (Annex III 5(b)/5(c) high
 * risk), same derivation as the Step-5 panel (dora-evidence-panel.js) so the
 * PDF never diverges from what the user saw in-product.
 */
function buildDoraV2Model() {
  const aiact = getState('aiact') || {};
  let financial = false;
  try {
    financial = isDoraFinancialContext(aiact);
  } catch (err) {
    console.warn('[RKF PDF V2] DORA financial-context check unavailable:', err);
  }
  if (!financial) return { financial: false, report: null };
  let report = null;
  try {
    report = buildDoraEvidenceReportModel(availableDoraEvidenceBlocks());
  } catch (err) {
    console.warn('[RKF PDF V2] DORA evidence model unavailable:', err);
  }
  return { financial, report };
}

function buildAiActProvenance(exportProvenance = {}) {
  const fingerprint =
    exportProvenance.contentPackFingerprint || exportProvenance.contentAssurance?.fingerprint || '';
  let calendarCheckedAt = null;
  try {
    calendarCheckedAt = getAiActNormCalendarRetrievedAt();
  } catch (_) {
    calendarCheckedAt = null;
  }
  return { ...exportProvenance, fingerprint, calendarCheckedAt };
}

/** Day an obligation group applies from (ISO), '' without a date. */
export function obligationStartDate(obligation) {
  return obligation?.operativeDeadlineDate || obligation?.deadlineDate || '';
}

/**
 * Next deadline across all obligations (for the KPI band): prefers the
 * earliest UPCOMING deadline. If all deadlines are in the past, the most
 * recent elapsed one is returned with `isPast: true` and labelled
 * accordingly on the cover (an elapsed deadline must not appear as the
 * "next deadline").
 *
 * @param {Array} obligations - enriched obligations (deadlineDate ISO)
 * @param {string} [todayIso] - reference date (tests); default pdfNow()
 */
export function earliestObligationDeadline(obligations = [], todayIso = null) {
  const dated = obligations
    // A group under both annexes counts with each of its two dates.
    .flatMap((entry) => {
      const dates = annexStartDates(entry?.deadlineInfo).map((baseline) => baseline.date);
      return dates.length ? dates.map((deadlineDate) => ({ ...entry, deadlineDate })) : [entry];
    })
    .map((entry) => {
      if (!entry) return null;
      const operativeDeadlineDate =
        entry.deadlineInfo?.operativeDeadlineDate ||
        entry.operativeDeadlineDate ||
        entry.deadlineInfo?.operativeDeadline?.date ||
        null;
      const deadlineDate = operativeDeadlineDate || entry.deadlineDate;
      if (typeof deadlineDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadlineDate)) {
        return null;
      }
      return {
        ...entry,
        deadlineDate,
        operativeDeadlineDate: operativeDeadlineDate || deadlineDate,
        readinessDeadlineDate:
          entry.deadlineDate && entry.deadlineDate !== deadlineDate ? entry.deadlineDate : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate));
  if (!dated.length) return null;
  let today = todayIso;
  if (!today) {
    const now = pdfNow();
    today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const upcoming = dated.find((entry) => entry.deadlineDate >= today);
  if (upcoming) return { ...upcoming, isPast: false };
  return { ...dated[dated.length - 1], isPast: true };
}

/** Obligation groups each measure of the register is linked to: { measure id: [obligation id] }. */
function obligationsByMeasure(options) {
  return Object.fromEntries(
    snapshotItems(options).map((m) => [
      String(m.id),
      [
        ...new Set(
          (m.links || []).filter((l) => l?.type === 'euAiActObligation').map((l) => l.obligationId),
        ),
      ],
    ]),
  );
}

/**
 * Complete data model of the report, exported for the smoke test.
 * Pure composition of existing state reads, no domain logic of its own.
 */
export function buildAiActV2Model(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const base = applyV2Text(buildAiActModel({ ...options, lang: locale }), locale, options.v2Copy);
  const fria = buildFriaV2Model();
  const dora = buildDoraV2Model();
  return {
    locale,
    base,
    fria,
    dora,
    measures: buildPdfMeasureProjection('euAiAct', options),
    obligationsByMeasure: obligationsByMeasure(options),
    provenance: buildAiActProvenance(base.provenance),
    nextDeadline: earliestObligationDeadline(base.obligations),
  };
}

/**
 * UI-v2 display wording for content-pack texts (norm citations, step labels, plain words). Pure
 * string mapping supplied by the caller; without `v2Copy` the model is returned unchanged.
 */
const V2_TEXT_FIELDS = new Set([
  'title',
  'summary',
  'article',
  'text',
  'label',
  'question',
  'answerLabel',
  'articleRefs',
  'section',
  'sectionTitle',
  'sectionArticle',
  'deadlineStatusLabel',
]);
function applyV2Text(base, locale, v2Copy) {
  const textFor = v2Copy && typeof v2Copy.textFor === 'function' ? v2Copy.textFor : null;
  const pathLabelFor =
    v2Copy && typeof v2Copy.pathLabelFor === 'function' ? v2Copy.pathLabelFor : null;
  if (!textFor && !pathLabelFor) return base;
  const tx = (v) => (textFor && typeof v === 'string' ? textFor(v, locale) : v);
  const deep = (v) => {
    if (Array.isArray(v)) return v.map(deep);
    if (!v || typeof v !== 'object') return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      out[k] = typeof x === 'string' && V2_TEXT_FIELDS.has(k) ? tx(x) : deep(x);
    }
    return out;
  };
  return {
    ...base,
    obligations: deep(base.obligations || []),
    requirementRows: deep(base.requirementRows || []),
    statusNotes: (base.statusNotes || []).map(tx),
    highRiskBasis: (base.highRiskBasis || []).map(tx),
    decisionRows: (base.decisionRows || []).map((row) => ({
      ...deep(row),
      stepLabel:
        (pathLabelFor && row.questionId && pathLabelFor(row.questionId, locale)) ||
        tx(row.stepLabel),
    })),
  };
}

// ============================================================================
// TEXT BUILDING BLOCKS
// ============================================================================

function classSemantics(riskClass) {
  return CLASS_SEMANTICS[riskClass] || 'neutral';
}

function isClassified(base) {
  return !!(base.riskClass || String(base.riskClassRaw || '').trim());
}

function classificationTitle(model, locale) {
  const { base } = model;
  if (!isClassified(base)) return LA('verdictUnclassified', locale);
  return sanitizePdfText(base.riskClassLabel || base.riskClassRaw);
}

/** Text of the high-risk class; the tense follows the day the obligations of Chapter III apply from. */
export function highRiskBody(locale, role, legalAsOf) {
  const { annexIII, annexI, sectionBOnly } = resolveHighRiskStart(
    getState('aiact') || {},
    legalAsOf || toEuAiActLegalCalendarDate(pdfNow()),
  );
  const when = (start) => LA(start.applies ? 'since' : 'from', locale, formatIsoDateShort(start.date, locale));
  if (sectionBOnly) return LA('verdictBodyHighSectionB', locale, role);
  const aiact = getState('aiact') || {};
  const transition = transitionStartDate(aiact);
  if (transition) {
    return LA(
      'verdictBodyHighTransition',
      locale,
      role,
      formatIsoDateShort(transition, locale),
      transitionNotes(locale, { bothAnnexes: fallsUnderBothAnnexes(aiact) }),
    );
  }
  if (annexIII && annexI)
    return LA('verdictBodyHighBoth', locale, role, when(annexIII), when(annexI));
  if (annexIII || annexI) return LA('verdictBodyHigh', locale, role, when(annexIII || annexI));
  return LA('verdictBodyHighUndated', locale, role);
}

function classificationBody(model, locale) {
  const { base } = model;
  if (!isClassified(base)) return LA('verdictUnclassifiedBody', locale);
  const role = sanitizePdfText(base.entityTypeLabel || '–');
  const bodyByClass = {
    prohibited: () => LA('verdictBodyProhibited', locale, role),
    high: () => highRiskBody(locale, role, model.provenance?.legalAsOf),
    limited: () => LA('verdictBodyLimited', locale, role),
    gpaiModel: () => LA('verdictBodyGpaiModel', locale, role),
    gpaiModelSystemicRisk: () => LA('verdictBodyGpaiModelSystemicRisk', locale, role),
    minimal: () => LA('verdictBodyMinimal', locale, role),
    outOfScope: () => LA('verdictBodyOutOfScope', locale),
    excluded: () => LA('verdictBodyOutOfScope', locale),
  };
  const builder = bodyByClass[base.riskClass];
  return builder ? builder() : LA('verdictBodyGeneric', locale, role);
}

function friaChip(model, locale) {
  const { applicability, section } = model.fria;
  if (applicability.applicable) {
    return section.hasContent
      ? { kind: 'ok', label: LA('chipFriaDocumented', locale) }
      : { kind: 'warn', label: LA('chipFriaRequired', locale) };
  }
  if (applicability.pending) return { kind: 'warn', label: LA('chipFriaPending', locale) };
  if (section.stale) return { kind: 'neutral', label: LA('chipFriaStale', locale) };
  return null;
}

/** Calendar date in words, the one date style of the documents. */
function formatIsoDateShort(isoDate, locale) {
  const text = formatExportDateTime(String(isoDate || '').trim(), locale, { time: false });
  return text || exportEmptyValue(locale);
}

function formatTimestampDate(timestamp, locale) {
  if (!Number.isFinite(timestamp)) return exportEmptyValue(locale);
  const date = new Date(timestamp);
  const iso = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  return formatIsoDateShort(iso, locale);
}

// ============================================================================
// COVER
// ============================================================================

function drawCover(doc, config, model, locale, logoImage, assessmentId) {
  const { base } = model;
  const sysData = getSystemData();
  drawBrandRow(doc, config, logoImage, LA('docType', locale));

  setFont(doc, 'bold', 21, INK);
  const titleLines = doc.splitTextToSize(LA('title', locale), contentWidth());
  let y = 48;
  titleLines.forEach((line) => {
    doc.text(line, PAGE.marginLeft, y);
    y += 9.5;
  });

  setFont(doc, 'normal', 10.5, MUTED);
  const subtitleParts = [sysData.name, sysData.owner]
    .map((v) => String(v || '').trim())
    .filter((v) => v && v !== '-');
  // Max. two lines with a visible '...'; name and owner are complete in the
  // system section.
  clampLines(doc, subtitleParts.join(' · ') || '–', contentWidth(), 2, { raw: true }).lines.forEach(
    (line) => {
      doc.text(line, PAGE.marginLeft, y);
      y += 5.4;
    },
  );

  y += 5;
  const chips = [];
  chips.push({
    kind: isClassified(base) ? classSemantics(base.riskClass) : 'warn',
    label: classificationTitle(model, locale),
  });
  if (isClassified(base) && base.entityTypeLabel) {
    chips.push({
      kind: 'neutral',
      label: LA('chipRole', locale, sanitizePdfText(base.entityTypeLabel)),
    });
  }
  const fria = friaChip(model, locale);
  if (fria) chips.push(fria);
  let chipX = PAGE.marginLeft;
  chips.forEach((chip) => {
    chipX = drawChip(doc, chipX, y, chip.label, chip.kind, config);
  });
  y += 16;

  const versionLabel = readVersionLabel() || 'v1.0';
  const revision = readReportRevision();
  const systemTypes = (sysData.systemTypes || []).join(', ') || '–';
  const metaRows = [
    [L('metaAssessmentId', locale), assessmentId || '–', { id: true }],
    [L('metaSystemId', locale), sysData.appId || '–', { id: true }],
    [L('metaGrcRef', locale), sysData.grcRefId || '–', { id: true }],
    [L('metaSystemType', locale), systemTypes],
    [
      L('metaPhaseUsers', locale),
      exportJoinedOrEmpty([sysData.deploymentPhase, sysData.userGroup], locale),
    ],
    [L('metaVersion', locale), `${versionLabel} · ${L('revisionShort', locale)} ${revision}`],
    [LA('metaLegalBasis', locale), LA('metaLegalBasisValue', locale)],
    [
      LA('metaHighRisk', locale),
      _v2Copy && !isClassified(base)
        ? LA('highRiskUndetermined', locale)
        : base.highRisk
          ? LA('yes', locale)
          : LA('no', locale),
    ],
    [L('metaExportDate', locale), fmtLongDateTime(locale)],
  ];
  // KPI band: the obligation situation in four numbers. Meta grid and
  // classification text are budgeted above the layer line (kpiY - 10)
  // (a variable grid height must never cover the band or the layer line).
  const kpiY = 236;
  const coverFit = fitCoverMetaAndLede(
    doc,
    metaRows,
    y + 4,
    classificationBody(model, locale),
    kpiY - 16,
  );
  y = drawMetaGrid(doc, metaRows, y + 4, { maxLines: coverFit.maxLines });
  drawCoverLede(doc, coverFit.ledeLines, y + 10);

  const right = PAGE.width - PAGE.marginRight;
  // One wording for both interfaces, counts read "{0} von {1}".
  const layerSummary = LA(
    _v2Copy ? 'layerSummaryV2' : 'layerSummary',
    locale,
    base.compliance.checkedCount,
    base.compliance.totalCount,
    base.compliance.futureReadinessCheckedCount,
    base.compliance.futureReadinessTotalCount,
    base.compliance.optionalCompletedCount,
    base.compliance.optionalTotalCount,
  );
  drawWrapped(doc, layerSummary, PAGE.marginLeft, kpiY - 10, contentWidth(), {
    size: 7.4,
    color: MUTED,
    lineHeight: 3.6,
  });
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.9);
  doc.line(PAGE.marginLeft, kpiY, right, kpiY);
  const remaining = base.compliance.remainingCount;
  const kpis = [
    {
      value: String(base.obligations.length),
      label: LA('kpiObligations', locale),
      qual: LA('kpiObligationsQual', locale),
    },
    {
      value: base.compliance.totalCount ? `${base.compliance.pct} %` : '–',
      label: LA('kpiProgress', locale),
      qual: LA('kpiProgressQual', locale, base.compliance.checkedCount, base.compliance.totalCount),
    },
    {
      value: String(remaining),
      label: LA('kpiOpen', locale),
      qual: LA('kpiOpenQual', locale),
      hot: remaining > 0,
    },
    {
      value: model.nextDeadline ? formatIsoDateShort(model.nextDeadline.deadlineDate, locale) : '–',
      label: model.nextDeadline?.isPast ? LA('kpiDeadlinePast', locale) : LA('kpiDeadline', locale),
      qual: model.nextDeadline
        ? sanitizePdfText(model.nextDeadline.title)
        : LA('kpiDeadlineNone', locale),
    },
  ];
  const cellWidth = contentWidth() / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = PAGE.marginLeft + idx * cellWidth;
    fitKpiValueFont(doc, kpi.value, cellWidth - 6, kpi.hot ? CHIP_STYLES.bad.dot : INK);
    doc.text(String(kpi.value), x, kpiY + 12);
    setFont(doc, 'bold', 7.4, FAINT);
    doc.text(String(kpi.label), x, kpiY + 17.8);
    setFont(doc, 'normal', 7.4, MUTED);
    // Two qualifier lines fit above the footer; more ends in '...'.
    clampLines(doc, String(kpi.qual || ''), cellWidth - 6, 2, { raw: true }).lines.forEach(
      (line, lineIdx) => doc.text(line, x, kpiY + 22 + lineIdx * 3.4),
    );
  });
}

// ============================================================================
// SECTIONS
// ============================================================================

function drawSystemSection(doc, config, locale, toc, sectionNumber) {
  const sysData = getSystemData();
  let y = drawSectionTitle(doc, config, sectionNumber, L('secSystem', locale), PAGE.contentTop, {
    toc,
  });

  const project = getState('project') || {};
  const certifications = [];
  if (project.iso27001) certifications.push('ISO 27001 (Information Security)');
  if (project.iso42001) certifications.push('ISO 42001 (AI Management System)');
  if (project.iso27701) certifications.push('ISO/IEC 27701:2025 (Privacy Management)');
  if (project.iec62443) certifications.push('ISA/IEC 62443 (Industrial Security)');

  const rows = [
    [L('sysName', locale), sysData.name],
    [L('sysType', locale), (sysData.systemTypes || []).join(', ')],
    [L('sysPhase', locale), sysData.deploymentPhase],
    [L('sysUsers', locale), sysData.userGroup],
    [L('sysOwner', locale), sysData.owner],
    [L('sysDesc', locale), sysData.description],
    [L('sysCerts', locale), certifications.join(' | ')],
  ].filter((row) => String(row[1] ?? '').trim() && String(row[1]).trim() !== '-');
  y = drawKeyValueRows(doc, rows, y, { labelWidth: 40 });
  return y + 6;
}

function drawClassificationSection(doc, config, locale, model, toc, sectionNumber, startY) {
  const { base } = model;
  let y = startY + 80 > PAGE.contentBottom ? newPage(doc) : startY + 4;
  y = drawSectionTitle(doc, config, sectionNumber, LA('secClassification', locale), y, { toc });

  y = drawVerdictBanner(
    doc,
    config,
    {
      kind: isClassified(base) ? classSemantics(base.riskClass) : 'warn',
      title: classificationTitle(model, locale),
      text: classificationBody(model, locale),
    },
    y,
  );

  if (base.highRisk && base.highRiskBasis.length) {
    setFont(doc, 'bold', 8.6, INK);
    y = ensureRoom(doc, y, 6);
    doc.text(LA('highRiskBasisLabel', locale), PAGE.marginLeft, y);
    y += 4.6;
    base.highRiskBasis.forEach((basis) => {
      doc.setFillColor(...config.accentColor);
      y = ensureRoom(doc, y, 5);
      doc.circle(PAGE.marginLeft + 1.4, y - 1.1, 0.95, 'F');
      y = drawWrapped(doc, sanitizePdfText(basis), PAGE.marginLeft + 5.4, y, contentWidth() - 8, {
        size: 8.4,
        color: INK,
        lineHeight: 4.2,
      });
      y += 1.6;
    });
    y += 2;
  }

  if (base.statusNotes.length) {
    setFont(doc, 'bold', 8.6, INK);
    y = ensureRoom(doc, y, 6);
    doc.text(LA('statusNotesLabel', locale), PAGE.marginLeft, y);
    y += 4.6;
    base.statusNotes.forEach((note) => {
      y = ensureRoom(doc, y, 5);
      setFont(doc, 'normal', 8.4, MUTED);
      doc.text('\u2022', PAGE.marginLeft + 1, y);
      y = drawWrapped(doc, sanitizePdfText(note), PAGE.marginLeft + 5.4, y, contentWidth() - 8, {
        size: 8.4,
        color: MUTED,
        lineHeight: 4.2,
      });
      y += 1.6;
    });
    y += 2;
  }
  return y;
}

function drawDecisionPathSection(doc, config, locale, model, toc, sectionNumber, startY) {
  const rows = model.base.decisionRows || [];
  let y = startY + 60 > PAGE.contentBottom ? newPage(doc) : startY + 4;
  y = drawSectionTitle(doc, config, sectionNumber, LA('secPath', locale), y, { toc });
  if (!rows.length) {
    y = drawWrapped(doc, LA('pathEmpty', locale), PAGE.marginLeft, y, contentWidth(), {
      size: 8.6,
      color: FAINT,
      fontStyle: 'italic',
    });
    return y + 4;
  }
  y = drawWrapped(doc, LA('pathIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 3;
  const items = rows.map((row) => ({
    num: row.number,
    question: sanitizePdfText(row.question),
    answer: sanitizePdfText(row.answerLabel || row.rawAnswer || '–'),
    ref: [row.stepLabel, row.articleRefs]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' · '),
  }));
  y = drawPathList(doc, config, items, y);
  y = drawWrapped(doc, LA('reassessNote', locale), PAGE.marginLeft, y + 3, contentWidth(), {
    size: 7.8,
    color: FAINT,
  });
  return y + 4;
}

function drawObligationsSection(doc, config, locale, model, toc, sectionNumber) {
  const { base } = model;
  const obligations = base.obligations || [];
  let y = drawSectionTitle(doc, config, sectionNumber, LA('secObligations', locale), newPage(doc), {
    toc,
  });

  if (!obligations.length) {
    y = drawWrapped(doc, LA('obligationsEmpty', locale), PAGE.marginLeft, y, contentWidth(), {
      size: 8.6,
      color: FAINT,
      fontStyle: 'italic',
    });
    return y;
  }

  y = drawWrapped(
    doc,
    LA(
      'obligationsIntro',
      locale,
      base.compliance.checkedCount,
      base.compliance.totalCount,
      obligations.length,
    ),
    PAGE.marginLeft,
    y,
    contentWidth(),
    { size: 8.4, color: MUTED },
  );
  y += 4;

  obligations.forEach((obligation) => {
    y = ensureRoom(doc, y, 26);
    // Obligation header: title, article anchor, deadline + status, progress
    setFont(doc, 'bold', 10, INK);
    const right = PAGE.width - PAGE.marginRight;
    const progressLabel =
      obligation.totalCount > 0
        ? LA('obligationProgress', locale, obligation.checkedCount, obligation.totalCount)
        : '';
    // Progress first, on the title's first baseline: a long title may page,
    // and the label belongs to the page where the obligation starts.
    if (progressLabel) {
      const done = obligation.isDone;
      setFont(doc, 'bold', 8.2, done ? CHIP_STYLES.ok.dot : MUTED);
      doc.text(progressLabel, right, y, { align: 'right' });
    }
    setFont(doc, 'bold', 10, INK);
    y = drawTitleLines(doc, sanitizePdfText(obligation.title), {
      x: PAGE.marginLeft,
      y,
      width: contentWidth() - 40,
      lineHeight: 4.8,
    });

    const operativeDeadline =
      obligation.operativeDeadline || obligation.operativeDeadlineDate || '';
    const readinessDeadline =
      obligation.futureReadinessDeadline || obligation.futureDeadlineDate || '';
    const deadlineParts = [
      obligation.article ? sanitizePdfText(obligation.article) : '',
      operativeDeadline
        ? `${locale === 'de' ? 'Geltendes Recht' : 'Current law'}: ${sanitizePdfText(operativeDeadline)}`
        : '',
      readinessDeadline
        ? `${V2('deadlineReadinessV2', locale, locale === 'de' ? 'Readiness (angenommene Änderung)' : 'Readiness (adopted amendment)')}: ${sanitizePdfText(readinessDeadline)}`
        : '',
      readinessDeadline && obligation.deadlineStatusLabel
        ? sanitizePdfText(obligation.deadlineStatusLabel)
        : '',
    ].filter(Boolean);
    if (deadlineParts.length) {
      y = drawWrapped(doc, deadlineParts.join(' · '), PAGE.marginLeft, y, contentWidth(), {
        size: 7.8,
        color: config.accentColor,
        fontStyle: 'bold',
        lineHeight: 3.8,
      });
    }
    if (obligation.summary) {
      y = drawWrapped(
        doc,
        sanitizePdfText(obligation.summary),
        PAGE.marginLeft,
        y + 1,
        contentWidth(),
        {
          size: 8.2,
          color: MUTED,
          lineHeight: 4,
        },
      );
    }
    y += 2.5;

    (obligation.items || []).forEach((item) => {
      const publicDescription = buildAiActPdfRequirementDescription(item, locale);
      y = drawChecklistRow(
        doc,
        config,
        {
          done: item.complete === true,
          title: sanitizePdfText(item.text || item.requirement || ''),
          anchor: sanitizePdfText(item.article || ''),
          desc: sanitizePdfText(publicDescription),
        },
        y,
      );
    });
    y += 6;
  });

  return y;
}

function drawFriaSection(doc, config, locale, model, toc, sectionNumber) {
  const { applicability, section } = model.fria;
  // The section is omitted only when there is neither an obligation/review
  // state nor captured content. Captured content is never discarded.
  if (!applicability.applicable && !applicability.pending && !section.hasContent) return false;

  let y = drawSectionTitle(doc, config, sectionNumber, LA('secFria', locale), newPage(doc), {
    toc,
  });

  if (applicability.pending && !applicability.applicable) {
    y = drawVerdictBanner(
      doc,
      config,
      {
        kind: 'warn',
        title: LA('friaPendingTitle', locale),
        text: LA('friaPendingBody', locale),
      },
      y,
    );
    if (!section.hasContent) return true;
  }

  if (section.stale && !applicability.pending) {
    // No longer applicable but content captured: mark it, never delete it
    // (same rule as step 5 and the DOCX export).
    y = drawVerdictBanner(
      doc,
      config,
      {
        kind: 'neutral',
        title: LA('friaStaleTitle', locale),
        text: LA('friaStaleBody', locale),
      },
      y,
    );
  }

  if (applicability.applicable) {
    y = drawWrapped(doc, LA('friaIntro', locale), PAGE.marginLeft, y, contentWidth(), {
      size: 8.4,
      color: MUTED,
    });
    if (section.dsfaComplement) {
      y = drawWrapped(doc, LA('friaDsfaNote', locale), PAGE.marginLeft, y + 2, contentWidth(), {
        size: 8.2,
        color: MUTED,
        fontStyle: 'italic',
      });
    }
    y += 3;
    if (!section.hasContent) {
      y = drawVerdictBanner(
        doc,
        config,
        {
          kind: 'warn',
          title: LA('friaMissingTitle', locale),
          text: LA('friaMissingBody', locale),
        },
        y,
      );
    }
  }

  section.fields.forEach((field) => {
    const label = tPdf(field.labelKey);
    const question = `${field.letter}) ${sanitizePdfText(label && label !== field.labelKey ? label : field.fallback)}`;
    const value = String(field.value || '').trim();
    y = drawQaBlock(
      doc,
      config,
      {
        question,
        answer: value ? sanitizePdfText(value) : LA('friaFieldEmpty', locale),
        answerMuted: !value,
        ref: sanitizePdfText(field.article),
      },
      y,
    );
  });
  const dpia = section.dataProtectionImpactAssessment || {};
  if ((dpia.sectionReferences || []).length || (dpia.gapMappings || []).length || dpia.documentId) {
    y = drawWrapped(
      doc,
      locale === 'de' ? 'DSFA/DPIA-Verknüpfung (Art. 27 Abs. 4)' : 'DPIA linkage (Art. 27(4))',
      PAGE.marginLeft,
      y + 3,
      contentWidth(),
      { size: 9, color: INK, fontStyle: 'bold' },
    );
    const documentDescription = [dpia.documentId, dpia.title, dpia.version, dpia.uri]
      .filter(Boolean)
      .join(' · ');
    if (documentDescription) {
      y = drawWrapped(
        doc,
        sanitizePdfText(documentDescription),
        PAGE.marginLeft,
        y,
        contentWidth(),
        {
          size: 7.8,
          color: MUTED,
          lineHeight: 3.7,
        },
      );
    }
    for (const reference of dpia.sectionReferences || []) {
      y = drawQaBlock(
        doc,
        config,
        {
          question: `${locale === 'de' ? 'Abschnittsreferenz' : 'Section reference'}: ${reference.id || reference.sectionId || '–'}`,
          answer:
            sanitizePdfText(
              [
                reference.sectionId,
                reference.title,
                reference.uri,
                (reference.friaFieldIds || []).join(', '),
                (reference.evidenceRefs || []).join(', '),
              ]
                .filter(Boolean)
                .join(' · '),
            ) || '–',
          ref: reference.documentId || '',
        },
        y,
      );
    }
    for (const mapping of dpia.gapMappings || []) {
      y = drawQaBlock(
        doc,
        config,
        {
          question: `${locale === 'de' ? 'Gap-Mapping' : 'Gap mapping'}: ${mapping.friaFieldId || '–'} - ${mapping.status || 'not-assessed'}`,
          answer:
            sanitizePdfText(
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
            ) || '–',
        },
        y,
      );
    }
  }
  return true;
}

function hasFriaSection(model) {
  const { applicability, section } = model.fria;
  return !!(applicability.applicable || applicability.pending || section.hasContent);
}

/** DE title/note per DORA topic, mirroring localizeTopic() in dora-evidence-panel.js. */
function localizeDoraTopic(topic, lang) {
  const de = DORA_TOPIC_DE[topic.key];
  return {
    title: (lang === 'de' && de?.title) || topic.titleFallback,
    note: (lang === 'de' && de?.note) || topic.noteFallback,
  };
}

/**
 * DORA governance-evidence section: descriptive
 * mapping only for a financial high-risk Annex III context, same content/
 * gating as the Step-5 panel. Returns false (no page consumed, no TOC entry)
 * when no DORA financial context applies or the evidence model could not be
 * built - mirrors drawFriaSection's "no empty section" contract.
 */
function drawDoraSection(doc, config, locale, model, toc, sectionNumber) {
  const { financial, report } = model.dora;
  if (!financial || !report) return false;
  const T = DORA_PANEL_I18N;

  let y = drawSectionTitle(
    doc,
    config,
    sectionNumber,
    pickDoraLang(T.title, locale),
    newPage(doc),
    {
      toc,
    },
  );

  y = drawWrapped(doc, pickDoraLang(T.intro, locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 3;

  // Non-conformity disclaimer box: the same wording as the step-5 panel,
  // always drawn (never optional) so the export never appears without the
  // disclaimer.
  const disclaimerText = pickDoraLang(T.disclaimer, locale);
  doc.setFontSize(8.2);
  const disclaimerLines = doc.splitTextToSize(disclaimerText, contentWidth() - 12);
  const boxHeight = disclaimerLines.length * 4.05 + 8;
  y = ensureRoom(doc, y, boxHeight + 4);
  doc.setFillColor(...CHIP_STYLES.neutral.bg);
  doc.setDrawColor(...CHIP_STYLES.neutral.dot);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE.marginLeft, y, contentWidth(), boxHeight, 2, 2, 'FD');
  setFont(doc, 'italic', 8.2, MUTED);
  disclaimerLines.forEach((line, idx) => doc.text(line, PAGE.marginLeft + 6, y + 5.4 + idx * 4.05));
  y += boxHeight + 5;

  report.topics.forEach((topic) => {
    const { title, note } = localizeDoraTopic(topic, locale);
    const statusLabel = pickDoraLang(T.status[topic.status], locale);
    y = drawChecklistRow(
      doc,
      config,
      {
        done: topic.status === 'covered',
        title: `${sanitizePdfText(topic.doraArticle)} - ${sanitizePdfText(title)}`,
        anchor: statusLabel,
      },
      y,
    );
    y = drawWrapped(doc, sanitizePdfText(note), PAGE.marginLeft, y, contentWidth(), {
      size: 8,
      color: MUTED,
      lineHeight: 3.9,
    });
    y += 1;

    topic.evidence.forEach((ev) => {
      const label = (locale === 'de' && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback;
      const hint = ev.present ? '' : ` (${pickDoraLang(T.notInApp, locale)})`;
      y = ensureRoom(doc, y, 5);
      doc.setFillColor(...(ev.present ? CHIP_STYLES.ok.dot : CHIP_STYLES.neutral.dot));
      doc.circle(PAGE.marginLeft + 1.4, y - 1.1, 0.95, 'F');
      y = drawWrapped(
        doc,
        `${sanitizePdfText(label)}${hint}`,
        PAGE.marginLeft + 5.4,
        y,
        contentWidth() - 8,
        {
          size: 7.6,
          color: ev.present ? INK : FAINT,
          lineHeight: 3.6,
        },
      );
      y += 1.2;
    });
    y += 3;
  });

  return true;
}

function hasDoraSection(model) {
  return !!(model.dora?.financial && model.dora?.report);
}

function drawDocInfoSection(doc, config, locale, model, toc, sectionNumber, context = {}) {
  const { provenance } = model;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secDocInfo', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, L('docInfoIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;
  const rows = [
    [
      L('metaVersion', locale),
      `${readVersionLabel() || 'v1.0'} · ${L('revisionShort', locale)} ${readReportRevision()}`,
    ],
    // The content fingerprint stays in the appendix as a verification
    // code without its algorithm prefix; it ties the report to the evidence package and the JSON.
    [LA('docInfoPack', locale), verificationCode(provenance.fingerprint) || '–'],
    [
      V2('docInfoLegalAsOfV2', locale, locale === 'de' ? 'Rechtsstand vom' : 'Legal status as of'),
      provenance.legalAsOf || '–',
    ],
    [
      locale === 'de' ? 'Rechtsstatus' : 'Legal status',
      formatAiActPdfPublicStatusList(
        [provenance.legalStatus?.status, provenance.legalStatus?.operativeLayer].filter(Boolean),
        locale,
      ),
    ],
    [
      locale === 'de' ? 'Content-Freigabe' : 'Content approval',
      formatAiActPdfContentApproval(provenance, locale),
    ],
    [
      locale === 'de' ? 'Klassifikationsstatus' : 'Classification status',
      formatAiActPdfPublicStatus(provenance.classificationReview?.status || 'confirmed', locale),
    ],
    [
      locale === 'de' ? 'Prüffeststellungen' : 'Review findings',
      summarizeAiActPdfClassificationReview(
        {
          reasons: provenance.classificationReview?.reasons,
          migrationDefaultQuestionIds: provenance.classificationReview?.migrationDefaultQuestionIds,
        },
        locale,
      ),
    ],
    [
      locale === 'de'
        ? 'Bewertungsstand / aktueller Rechtsstand'
        : 'Assessment as of / current legal as of',
      [
        provenance.classificationReview?.assessmentAsOf,
        provenance.classificationReview?.currentLegalAsOf,
      ]
        .filter(Boolean)
        .join(' · ') || '–',
    ],
    [
      LA('docInfoCalendar', locale),
      provenance.calendarCheckedAt
        ? LA(
            'docInfoCalendarValue',
            locale,
            formatTimestampDate(provenance.calendarCheckedAt, locale),
          )
        : '–',
    ],
    [L('metaTemplate', locale), AIACT_REPORT_V2_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), formatDateTime(locale, config)],
    ...docInfoIdentifierRows(locale, context.identifiers),
    // The measures register's traceability line and verification code stand
    // here in the appendix, not in the measures section.
    ...measureTraceRows(model.measures, locale, L('docInfoMeasureTrace', locale)),
  ];
  const glyphRow = docInfoGlyphRow(locale, context.glyphStats);
  if (glyphRow) rows.push(glyphRow);
  y = drawKeyValueRows(doc, rows, y, { labelWidth: 52 });

  const sourceSnapshot = provenance.sourceSnapshot || {};
  const sources = Array.isArray(sourceSnapshot.sources) ? sourceSnapshot.sources : [];
  y = drawWrapped(
    doc,
    V2(
      'docInfoSourcesV2',
      locale,
      locale === 'de' ? 'Rechtsquellen-Snapshot' : 'Legal source snapshot',
    ),
    PAGE.marginLeft,
    y + 5,
    contentWidth(),
    { size: 9, fontStyle: 'bold', color: INK },
  );
  for (const source of sources) {
    // Title and states in words, no source key (legal-source-text.js).
    y = drawWrapped(
      doc,
      legalSourceLine(source, locale),
      PAGE.marginLeft,
      y + 0.4,
      contentWidth(),
      {
        size: 7.3,
        color: MUTED,
        lineHeight: 3.5,
      },
    );
    for (const artifact of Array.isArray(source.artifacts) ? source.artifacts : []) {
      y = drawWrapped(
        doc,
        [
          `- ${artifact.title || artifact.id || 'artifact'}`,
          artifact.artifactUrl || '',
          artifact.sha256 ? legalSourceChecksum(artifact.sha256, locale) : '',
        ]
          .filter(Boolean)
          .join(' · '),
        PAGE.marginLeft + 4,
        y,
        contentWidth() - 4,
        { size: 7, color: MUTED, lineHeight: 3.4 },
      );
    }
  }
  const findings = Array.isArray(sourceSnapshot.releaseGate?.findings)
    ? sourceSnapshot.releaseGate.findings
    : [];
  if (findings.length) {
    drawWrapped(
      doc,
      _v2Copy
        ? LA('docInfoFindingsV2', locale, findings.length)
        : locale === 'de'
          ? `${findings.length} Rechtsquellen-Finding(s) erfordern eine Prüfung. Technische Details sind im strukturierten Auditexport enthalten.`
          : `${findings.length} legal-source finding(s) require review. Technical details are retained in the structured audit export.`,
      PAGE.marginLeft,
      y + 2,
      contentWidth(),
      { size: 7.4, color: MUTED, fontStyle: 'italic', lineHeight: 3.6 },
    );
  }
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

/**
 * Builds the EU AI Act report and triggers the download.
 *
 * Byte mode (evidence bundle): with `options.returnBytes === true` the
 * finished PDF bytes are returned instead of downloaded, without a toast and
 * without its own state flush (the bundle builder flushes itself).
 * /CreationDate and /ID are pinned to the given values; all date output goes
 * through pdfNow() and follows the _pdfNowCtx set by the caller.
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * @param {{ returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object }} [options]
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateAiActReportV2(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const returnBytes = options.returnBytes === true;
  setPdfLangCtx(locale);
  _v2Copy = options.v2Copy && typeof options.v2Copy === 'object' ? options.v2Copy : null;
  try {
    if (!returnBytes && options.skipFreshnessFlush !== true) {
      await flushExportState('aiact-pdf-v2');
    }

    const { jsPDF } = await loadJsPdf();
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const config = buildReportConfig('aiact');
    config.locale = locale;

    const sysData = getSystemData();
    // pdfNow() instead of the wall clock: the RUN fallback of the assessment ID
    // ends up in the PDF content and must follow the pinned date in byte mode.
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const model = buildAiActV2Model(locale, options);
    // Pre-pass: count transliterated/replaced characters over the
    // rendered sources before the document-information appendix is drawn.
    const glyphStats = countPdfTextReplacements(sysData, assessmentId, model);
    applyReportMetadata(doc, config, {
      title: LA('title', locale),
      docType: LA('docType', locale),
      assessmentId,
    });

    let logoImage = null;
    try {
      const svg = getLogoSvg();
      if (svg) logoImage = await svgToPng(svg);
    } catch (_) {
      logoImage = null;
    }

    drawCover(doc, config, model, locale, logoImage, assessmentId);

    // Reserve page 2 for the table of contents
    doc.addPage();
    const tocPageNumber = doc.getNumberOfPages();
    const toc = [];

    doc.addPage();
    // Dynamic numbering prevents gaps when optional FRIA/DORA sections are
    // absent and keeps the inserted measures register stable in the TOC.
    let sectionIdx = 0;
    const nextNo = () => String(++sectionIdx);
    let y = drawSystemSection(doc, config, locale, toc, nextNo());
    y = drawClassificationSection(doc, config, locale, model, toc, nextNo(), y);
    drawDecisionPathSection(doc, config, locale, model, toc, nextNo(), y);
    drawObligationsSection(doc, config, locale, model, toc, nextNo());
    if (model.measures) {
      drawMeasuresSection(doc, config, locale, model.measures, toc, nextNo(), 'euAiAct');
    }
    if (hasFriaSection(model)) drawFriaSection(doc, config, locale, model, toc, nextNo());
    if (hasDoraSection(model)) drawDoraSection(doc, config, locale, model, toc, nextNo());
    drawDocInfoSection(doc, config, locale, model, toc, L('appendixLabel', locale, 'A'), {
      identifiers: { assessmentId, appId: sysData.appId, grcRefId: sysData.grcRefId },
      glyphStats,
    });
    // Legal notices in this layout with the normal running header.
    drawLegalSection(doc, config, { toc });

    drawToc(doc, config, L('toc', locale), toc, tocPageNumber);
    applyPdfOutline(doc, toc);

    const versionLabel = readVersionLabel() || 'v1.0';
    const revision = readReportRevision();
    const confidential = confidentialityLabel(locale, L('confidential', locale));
    const footerRight = (page, total) =>
      [confidential, L('pageOf', locale, page, total)].filter(Boolean).join(' · ');
    // Running headers/footers carry the compact document type, not the long
    // cover title.
    drawRunningChrome(doc, {
      headerLeft: `${config.brandName} · ${LA('docType', locale)}`,
      headerRight: sysData.name || '',
      footerLeft: `${versionLabel} · ${L('revisionShort', locale)} ${revision} · ${LA('footerBasis', locale)}`,
      footerRight,
      coverFooter: (total) =>
        drawCoverFooterLine(
          doc,
          `${config.brandName} · ${LA('docType', locale)}`,
          footerRight(1, total),
        ),
    });

    // Byte mode (evidence bundle): pin /CreationDate and /ID, return the bytes
    // without download/toast.
    if (returnBytes) {
      if (options.now instanceof Date) doc.setCreationDate(options.now);
      if (typeof options.fileId === 'string' && /^[a-f0-9]{32}$/i.test(options.fileId))
        doc.setFileId(options.fileId);
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      assertPdfExportSize(bytes, 'EU AI Act PDF');
      return bytes;
    }

    // Same resolved ID as in metadata/cover/footer; otherwise the RUN fallback
    // could diverge in the file name across a second boundary.
    downloadPdfDocument(
      doc,
      buildFilename(
        // One file-name scheme for both interfaces.
        aiActReportModuleName({ locale }),
        'pdf',
        { assessmentId },
      ),
    );
    safeToast(pdfReadyMessage(locale), 'success');
    const glyphNotice = pdfGlyphReplacementNotice(glyphStats);
    if (glyphNotice) safeToast(glyphNotice, 'warning');
  } catch (err) {
    console.error('[RKF PDF V2] EU AI Act export failed:', err);
    if (!returnBytes) safeToast(pdfFailureMessage(err), 'error');
    throw err;
  } finally {
    setPdfLangCtx(null);
    _v2Copy = null;
  }
}

// Internal re-export for the smoke test (it checks the FRIA obligation gate)
export { FRIA_OBLIGATION_ID };
