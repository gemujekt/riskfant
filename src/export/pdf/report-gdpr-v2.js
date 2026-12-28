/**
 * @file export/pdf/report-gdpr-v2.js
 * GDPR compliance report: data model and building blocks.
 *
 * The report is rendered by ./v3/gdpr.js, which imports the model from here;
 * generateGdprReportV2() in this module is not on an export path.
 *
 * Report content:
 *  - All NINE WP 248 criteria appear with yes/no/open, so negative answers
 *    stay visible as well.
 *  - DPIA determination as a result banner (status, legal basis, rationale)
 *    plus the Art. 35(7) minimum contents as a checklist with documented
 *    comments. NOTE: step 6 records yes/no states plus free-text comments for
 *    the DPIA minimum contents, no full-text fields of its own; the report
 *    prints exactly that.
 *  - FRIA bridge (Art. 27(4) EU AI Act): the report shows the link to the
 *    fundamental rights impact assessment when the DPIA is required and the
 *    FRIA applies (or the self-assessment is still open).
 *  - Recommended actions with priority and article reference, plus
 *    compliance notes (impact flags) in plain language.
 *  - Document information with the content-pack fingerprint (gdpr-edpb).
 *
 * Data sources (all state-based, pinned to the report language, no DOM reads):
 *  - Step-6 state (getState('gdpr').sectionAnswers) with a fallback to the
 *    persisted GDPR runtime (readGdprRuntimeBundle).
 *  - generateScoreBreakdown() from services/scoring.js (domain-core) for
 *    section progress, risk and the DPIA determination.
 *  - resolveFriaApplicabilityFromSlice() for the Art. 27(4) bridge.
 *
 * @module export/pdf/report-gdpr-v2
 */

import {
  exportEmptyValue,
  exportJoinedOrEmpty,
  exportStatusSentence,
} from '../export-text-rules.js';
import { contentVersionLabel, verificationCode } from '../provenance-labels.js';
import { getState } from '../../core/state.js';
import { migrateGdprAnswers } from '../../core/dsgvo-state.js';
import { readGdprRuntimeBundle } from '../../core/dsgvo-runtime-state.js';
import { generateScoreBreakdown } from '../../services/scoring.js';
import { SECTIONS, qText, optLabel } from '../../data/dsgvo/questions.js';
import { visibleGdprAnswers } from '../../data/dsgvo/visible-answers.js';
import { secTitle } from '../../data/dsgvo/sections.js';
import {
  wpLabel,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  buildWp248Rows,
} from '../../data/dsgvo/wp248-criteria.js';
import { actionI18nKey } from '../../data/dsgvo/actions.js';
import { deriveGdprFindings } from '../gdpr-findings.js';
import { gdprDsfaVerdictFor } from '../gdpr-dsfa-verdict.js';
import { localizeDsgvoArticleRef } from '../../data/dsgvo/article-ref-i18n.js';
import { resolveFriaApplicabilityFromSlice } from '../../data/eu-ai-act/fria.js';
import { privacyCheckpointLabel } from './report-gdpr.js';
import { buildGdprEdpbContentPack } from '../../core/content-assurance/dsgvo-edpb-pack.js';
import { packApprovalFingerprint } from '../../core/content-assurance/approval.js';
import { isDsfaMussListeEnabled } from '../../core/dsfa-muss-liste-flag.js';
import { resolveGdprLegalStatus } from '../../data/dsgvo/legal-status.js';
import { GDPR_EDPB_CONTENT_PACK_VERSION } from '../../data/regulatory-content-pack-versions.js';
import { buildRopaProjection, localizeRopaField } from '../../services/gdpr-ropa.js';
import { buildFilename, safeToast, flushExportState, resolveExportAssessmentId } from '../utils.js';
import {
  pdfFailureMessage,
  pdfGlyphReplacementNotice,
  pdfReadyMessage,
} from './pdf-toast-messages.js';
import {
  tPdf,
  setPdfLangCtx,
  pdfNow,
  getSystemData,
  buildReportConfig,
  getLogoSvg,
  svgToPng,
  readVersionLabel,
  readReportRevision,
  loadJsPdf,
  formatDateTime,
  gdprReportModuleName,
  riskLevelLabel,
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
  hairline,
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
  drawFigBox,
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
} from './report-measures-v2.js';
import { takeGdprReportV2Extras } from './gdpr-report-v2-extras.js';

// Re-export: the canonical WP 248 status derivation lives in the data module
// (shared source with DOCX/XLSX); consumers import it from here.
export { buildWp248Rows };

/** Template version of this generator. */
export const GDPR_REPORT_V2_TEMPLATE_VERSION = '2.2.2-a';

const L = makeDict('pdf.v2');
const LG = makeDict('pdf.v2.gdpr');

/** DPIA status to banner/chip semantics (descriptive, not alarming). */
const DPIA_SEMANTICS = {
  required: 'bad',
  'presumed-required': 'warn',
  recommended: 'warn',
  'review-required': 'warn',
  'not-required': 'neutral',
  'not-applicable': 'neutral',
};

const RISK_SEMANTICS = { high: 'bad', medium: 'warn', low: 'ok' };

/** Ids of the Art. 35(7) minimum-content questions in statutory order. */
export const DSFA_CONTENT_QUESTION_IDS = Object.freeze([
  'dsfa-content-a',
  'dsfa-content-b',
  'dsfa-content-c',
  'dsfa-content-d',
]);

// ============================================================================
// DATA MODEL
// ============================================================================

/**
 * Answers + comments by priority: the active step-6 state wins (even when
 * empty), otherwise the persisted runtime.
 */
export function readGdprV2Answers() {
  const gdprState = getState('gdpr') || {};
  if (gdprState.sectionAnswers && typeof gdprState.sectionAnswers === 'object') {
    const flat = Object.values(gdprState.sectionAnswers).reduce(
      (acc, sec) => ({ ...acc, ...(sec || {}) }),
      {},
    );
    return {
      answers: migrateGdprAnswers(flat),
      comments:
        gdprState.comments && typeof gdprState.comments === 'object' ? gdprState.comments : {},
      source: 'modern-state',
    };
  }
  let bundle = null;
  try {
    bundle = readGdprRuntimeBundle({
      includeModernState: false,
      persistedWarnMessage: '[RKF PDF V2] Failed to read persisted GDPR state:',
    });
  } catch (_) {
    bundle = null;
  }
  if (bundle && bundle.answers && Object.keys(bundle.answers).length > 0) {
    return {
      answers: migrateGdprAnswers(bundle.answers),
      comments: bundle.comments && typeof bundle.comments === 'object' ? bundle.comments : {},
      source: 'runtime-fallback',
    };
  }
  return { answers: {}, comments: {}, source: 'empty' };
}

function buildGdprProvenance() {
  let fingerprint = '';
  try {
    fingerprint = packApprovalFingerprint(buildGdprEdpbContentPack());
  } catch (err) {
    console.warn('[RKF PDF V2] Content pack fingerprint unavailable:', err);
  }
  // The legal status and the state of the must-list flag travel with the
  // artefact: a GDPR verdict must be able to say which state of the legal
  // material produced it, and a disabled statutory check path must not stay
  // invisible (Art. 5(2)).
  let legalStatus = null;
  try {
    const resolved = resolveGdprLegalStatus();
    legalStatus = {
      packVersion: GDPR_EDPB_CONTENT_PACK_VERSION,
      sourceCount: resolved.sources.length,
      lastVerifiedAt: resolved.lastVerifiedAt,
    };
  } catch (err) {
    console.warn('[RKF PDF V2] GDPR legal status unavailable:', err);
  }
  return { fingerprint, legalStatus, mussListeEnabled: isDsfaMussListeEnabled() };
}

/**
 * Complete data model of the report, exported for the smoke test.
 * Pure composition of existing state reads/scoring helpers.
 */
export function buildGdprV2Model(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const stored = readGdprV2Answers();
  const bundle = { ...stored, answers: visibleGdprAnswers(stored.answers) };
  const sysData = getSystemData();

  let breakdown = null;
  try {
    const industryCode = bundle.answers['scope-industry'] || sysData.industry || 'none';
    breakdown = generateScoreBreakdown(bundle.answers, industryCode);
  } catch (err) {
    console.warn('[RKF PDF V2] Score breakdown failed:', err);
  }

  const dpia = breakdown?.dpia || null;
  // Checkpoints and recommendations from the one derivation shared with both interfaces and the
  // other export formats: same count, DPIA in place taken into account.
  const findings = deriveGdprFindings(bundle.answers, breakdown);
  const flags = new Set(findings.checkpoints);
  const actions = findings.actions;

  let fria = { applicable: false, pending: false };
  try {
    fria = resolveFriaApplicabilityFromSlice(getState('aiact') || {});
  } catch (_) {
    /* AI Act slice is optional */
  }

  return {
    locale,
    answers: bundle.answers,
    comments: bundle.comments,
    source: bundle.source,
    breakdown,
    dpia,
    flags,
    actions,
    measures: buildPdfMeasureProjection('gdpr', options),
    fria,
    // The verdict knows whether the DPIA is in place (same rule as both interfaces).
    dsfaVerdict: dpia ? gdprDsfaVerdictFor(dpia, bundle.answers, locale) : null,
    wp248: buildWp248Rows(bundle.answers, {
      criteria: breakdown?.dpia?.criteria,
      sources: breakdown?.dpia?.criteriaSources,
    }),
    ropa: (() => {
      try {
        return buildRopaProjection(bundle.answers, sysData);
      } catch (err) {
        console.warn('[RKF PDF V2] Art.-30-Projektion fehlgeschlagen:', err);
        return null;
      }
    })(),
    provenance: buildGdprProvenance(),
  };
}

// ============================================================================
// TEXT HELPERS
// ============================================================================

function yesNoLabel(value, locale) {
  if (value === 'yes') return tPdf('gdpr.yes') || (locale === 'de' ? 'Ja' : 'Yes');
  if (value === 'no') return tPdf('gdpr.no') || (locale === 'de' ? 'Nein' : 'No');
  if (value === 'na') return tPdf('gdpr.notApplicable') || 'N/A';
  return String(value ?? '');
}

function answerLabel(answer, question, locale) {
  if (answer === undefined || answer === null || answer === '') return '–';
  if (question.type === 'yesno') return yesNoLabel(answer, locale);
  const values = Array.isArray(answer) ? answer : [answer];
  if (question.options) {
    const labels = values.map((value) => {
      const opt = question.options.find((o) => o.v === value);
      if (!opt) return String(value);
      const label = optLabel(opt, tPdf) || String(value);
      return opt.article ? `${label} (${localizeDsgvoArticleRef(opt.article, locale)})` : label;
    });
    return labels.join('; ');
  }
  return values.map(String).join('; ');
}

/**
 * Answered share of all visible questions, pooled over the sections exactly
 * like the step-6 header. It is not the mean of per-section percentages
 * (overallScore), which lets small complete sections lift the value.
 */
function progressCounts(breakdown) {
  const sections = Array.isArray(breakdown?.sections) ? breakdown.sections : [];
  const answered = sections.reduce((sum, s) => sum + (Number(s?.answered) || 0), 0);
  const total = sections.reduce((sum, s) => sum + (Number(s?.total) || 0), 0);
  return { answered, total };
}

function progressPercent(breakdown) {
  const { answered, total } = progressCounts(breakdown);
  if (total > 0) return Math.round((answered / total) * 100);
  const value = Number(breakdown?.overallScore);
  return Number.isFinite(value) ? Math.round(value) : null;
}

function progressQual(breakdown, locale) {
  const { answered, total } = progressCounts(breakdown);
  return total > 0 ? LG('progressCount', locale, answered, total) : LG('kpiProgressQual', locale);
}

function wp248AnswerText(row, locale) {
  if (row.status === 'open') return LG('wpOpen', locale);
  if (row.status !== 'derived') return yesNoLabel(row.status, locale);
  const questions = new Map(
    SECTIONS.flatMap((section) => section.questions || []).map((q) => [q.id, q]),
  );
  const labels = (row.derivedFrom || [])
    .map((id) => questions.get(id))
    .filter(Boolean)
    .map((question) => sanitizePdfText(qText(question, tPdf)));
  return labels.length ? LG('wpDerivedFrom', locale, labels.join('; ')) : LG('wpDerived', locale);
}

function effectiveRisk(breakdown) {
  return (
    breakdown?.effectiveRiskLevel ||
    breakdown?.processingRiskLevel ||
    breakdown?.overallRiskLevel ||
    ''
  );
}

/**
 * Resolve action title/description: tKey/dKey in the catalogue are short forms
 * ('act40t'), the modular i18n keys are named 'gdpr.action.40t'. EN falls back
 * to '' when a translation is missing (no German text in English exports).
 */
function resolveActionText(action, keyField, fallbackField, locale) {
  const fullKey = actionI18nKey(action, keyField === 'dKey' ? 'd' : 't');
  if (fullKey) {
    const translated = tPdf(fullKey);
    if (translated && translated !== fullKey) return translated;
  }
  return locale === 'en' ? '' : String(action?.[fallbackField] || '');
}

function dpiaShortValue(status, locale) {
  const byStatus = {
    required: LG('dpiaShortRequired', locale),
    'presumed-required': locale === 'en' ? 'Usually required' : 'Regelmäßig erforderlich',
    recommended: LG('dpiaShortRecommended', locale),
    'review-required': LG('dpiaShortReviewRequired', locale),
    'not-required': LG('dpiaShortNotRequired', locale),
    'not-applicable': exportEmptyValue(locale),
  };
  return byStatus[status] || exportEmptyValue(locale);
}

export function formatDpiaCoverChipLabel(status, locale) {
  return LG('chipDpia', locale, dpiaShortValue(status, locale));
}

/**
 * DPIA verdict of the report: label, short value, reasoning and tone. Once the DPIA is in place
 * the shared verdict (export/gdpr-dsfa-verdict.js) reads "erforderlich und vorhanden" with the
 * legal basis as reasoning, instead of the obligation alone.
 */
function reportDpiaVerdict(model, locale) {
  const status = model.dpia?.status;
  const v = model.dsfaVerdict || gdprDsfaVerdictFor(model.dpia, model.answers, locale);
  return {
    kind: v.inPlace ? 'ok' : DPIA_SEMANTICS[status] || 'neutral',
    label: sanitizePdfText(v.label),
    short: v.inPlace ? sanitizePdfText(v.short || v.label) : dpiaShortValue(status, locale),
    text: sanitizePdfText(v.explanation),
    hot: !v.inPlace && status === 'required',
  };
}

// ============================================================================
// COVER
// ============================================================================

function drawCover(doc, config, model, locale, logoImage, assessmentId) {
  const sysData = getSystemData();
  drawBrandRow(doc, config, logoImage, LG('docType', locale));

  setFont(doc, 'bold', 21, INK);
  const titleLines = doc.splitTextToSize(LG('title', locale), contentWidth());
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
  clampLines(doc, subtitleParts.join(' · ') || exportEmptyValue(locale), contentWidth(), 2, {
    raw: true,
  }).lines.forEach((line) => {
    doc.text(line, PAGE.marginLeft, y);
    y += 5.4;
  });

  y += 5;
  const pct = progressPercent(model.breakdown);
  const chips = [];
  if (!model.breakdown || pct == null) {
    chips.push({ kind: 'neutral', label: LG('noDataTitle', locale) });
  } else {
    chips.push(
      pct === 100
        ? { kind: 'ok', label: LG('chipComplete', locale) }
        : { kind: 'warn', label: LG('chipProgress', locale, pct) },
    );
  }
  const verdict = model.dpia ? reportDpiaVerdict(model, locale) : null;
  if (verdict) {
    chips.push({
      kind: verdict.kind,
      label: model.dsfaVerdict?.inPlace
        ? verdict.label
        : formatDpiaCoverChipLabel(model.dpia.status, locale),
    });
  }
  const risk = effectiveRisk(model.breakdown);
  if (risk && model.dpia?.status !== 'not-applicable') {
    chips.push({
      kind: RISK_SEMANTICS[risk] || 'neutral',
      label: LG('chipRisk', locale, sanitizePdfText(riskLevelLabel(risk))),
    });
  }
  let chipX = PAGE.marginLeft;
  chips.forEach((chip) => {
    chipX = drawChip(doc, chipX, y, chip.label, chip.kind, config);
  });
  y += 16;

  const versionLabel = readVersionLabel() || 'v1.0';
  const revision = readReportRevision();
  const metaRows = [
    [L('metaAssessmentId', locale), assessmentId || exportEmptyValue(locale), { id: true }],
    [L('metaSystemId', locale), sysData.appId || exportEmptyValue(locale), { id: true }],
    [L('metaGrcRef', locale), sysData.grcRefId || exportEmptyValue(locale), { id: true }],
    [
      L('metaSystemType', locale),
      (sysData.systemTypes || []).join(', ') || exportEmptyValue(locale),
    ],
    [
      L('metaPhaseUsers', locale),
      exportJoinedOrEmpty([sysData.deploymentPhase, sysData.userGroup], locale),
    ],
    [L('metaVersion', locale), `${versionLabel} · ${L('revisionShort', locale)} ${revision}`],
    [LG('metaLegalBasis', locale), LG('metaLegalBasisValue', locale)],
    [LG('metaDpia', locale), verdict ? verdict.label : exportEmptyValue(locale)],
    [L('metaExportDate', locale), fmtLongDateTime(locale)],
  ];
  const lede = verdict ? verdict.text : LG('ledeNoData', locale);
  // KPI band at a fixed height; meta grid and lede are budgeted above it
  // (a variable grid height must never cover the band).
  const kpiY = 236;
  const coverFit = fitCoverMetaAndLede(doc, metaRows, y + 4, lede, kpiY - 6);
  y = drawMetaGrid(doc, metaRows, y + 4, { maxLines: coverFit.maxLines });
  drawCoverLede(doc, coverFit.ledeLines, y + 10);

  const right = PAGE.width - PAGE.marginRight;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.9);
  doc.line(PAGE.marginLeft, kpiY, right, kpiY);
  // Directly answered plus derived criteria: the same set as the Step-6 view
  // and the weighted value.
  const wpMet = model.wp248.filter(
    (row) => row.status === 'yes' || row.status === 'derived',
  ).length;
  const wpDerived = model.wp248.filter((row) => row.status === 'derived').length;
  const highActions = model.actions.filter((action) => action.p === 'high').length;
  const kpis = [
    {
      value: pct == null ? exportEmptyValue(locale, 'notRated') : `${pct} %`,
      label: LG('kpiProgress', locale),
      qual: progressQual(model.breakdown, locale),
    },
    {
      value: verdict ? verdict.short : exportEmptyValue(locale),
      label: LG('kpiDpia', locale),
      qual: verdict ? verdict.label : '',
      hot: verdict ? verdict.hot : false,
    },
    {
      value: String(wpMet),
      label: LG('kpiWp248', locale),
      qual: wpDerived
        ? LG('kpiWp248QualDerived', locale, model.wp248.length, wpDerived)
        : LG('kpiWp248Qual', locale, model.wp248.length),
    },
    {
      value: String(model.actions.length),
      label: LG('kpiActions', locale),
      qual: LG('kpiActionsQual', locale, highActions),
      hot: highActions > 0,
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

function drawResultSection(doc, config, locale, model, toc, sectionNumber, startY) {
  let y = startY + 90 > PAGE.contentBottom ? newPage(doc) : startY + 4;
  y = drawSectionTitle(doc, config, sectionNumber, LG('secResult', locale), y, { toc });

  if (!model.breakdown) {
    y = drawVerdictBanner(
      doc,
      config,
      {
        kind: 'neutral',
        title: LG('noDataTitle', locale),
        text: LG('ledeNoData', locale),
      },
      y,
    );
    return y;
  }

  const verdict = model.dpia ? reportDpiaVerdict(model, locale) : null;
  y = drawVerdictBanner(
    doc,
    config,
    {
      kind: verdict ? verdict.kind : 'neutral',
      title: verdict ? verdict.label : exportEmptyValue(locale),
      text: verdict ? verdict.text : '',
    },
    y,
  );

  const pct = progressPercent(model.breakdown);
  const risk = effectiveRisk(model.breakdown);
  const gap = 4.5;
  const boxWidth = (contentWidth() - gap * 2) / 3;
  y = ensureRoom(doc, y, 26);
  [
    {
      label: LG('figProgress', locale),
      value: pct == null ? exportEmptyValue(locale, 'notRated') : `${pct} %`,
      sub: progressQual(model.breakdown, locale),
    },
    {
      label: LG('figRisk', locale),
      value: risk ? sanitizePdfText(riskLevelLabel(risk)) : exportEmptyValue(locale, 'notRated'),
      sub: LG('figRiskSub', locale),
      hot: risk === 'high',
    },
    {
      label: LG('figWp248', locale),
      value: String(
        Number.isFinite(Number(model.dpia?.wpScore))
          ? model.dpia.wpScore
          : exportEmptyValue(locale, 'notRated'),
      ),
      sub: LG('figWp248Sub', locale, WP248_DSFA_THRESHOLD, WP248_DSFA_RECOMMEND),
    },
  ].forEach((fig, idx) => {
    drawFigBox(doc, PAGE.marginLeft + idx * (boxWidth + gap), y, boxWidth, fig);
  });
  y += 25;

  y = drawWrapped(doc, LG('scaleNote', locale), PAGE.marginLeft, y + 2, contentWidth(), {
    size: 7.8,
    color: FAINT,
  });
  return y + 4;
}

function drawDpiaSection(doc, config, locale, model, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secDpia', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, LG('dpiaIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 3;

  // All nine WP 248 criteria with their answer state (shown consistently
  // with the detailed answers section: na = "Nicht anwendbar", never "Nein")
  const items = model.wp248.map((row, idx) => ({
    num: String(idx + 1),
    question: `${row.id} · ${sanitizePdfText(wpLabel(row.criterion, tPdf))}`,
    answer: wp248AnswerText(row, locale),
  }));
  y = drawPathList(doc, config, items, y);
  if (model.dpia?.article) {
    y = drawWrapped(
      doc,
      LG('dpiaBasisNote', locale, localizeDsgvoArticleRef(model.dpia.article, locale)),
      PAGE.marginLeft,
      y + 2,
      contentWidth(),
      { size: 7.8, color: FAINT },
    );
  }

  // Art. 35(7) minimum contents (status + documented comments)
  const dsfaSection = SECTIONS.find((section) => section.key === 'dsfa');
  const contentQuestions = dsfaSection
    ? dsfaSection.questions.filter((question) => DSFA_CONTENT_QUESTION_IDS.includes(question.id))
    : [];
  const dpiaRelevant = ['required', 'presumed-required', 'recommended'].includes(
    model.dpia?.status,
  );
  if (dpiaRelevant && contentQuestions.length) {
    y = ensureRoom(doc, y + 4, 30);
    setFont(doc, 'bold', 10, INK);
    doc.text(LG('minContentTitle', locale), PAGE.marginLeft, y);
    y += 4.6;
    y = drawWrapped(doc, LG('minContentIntro', locale), PAGE.marginLeft, y, contentWidth(), {
      size: 8.2,
      color: MUTED,
    });
    y += 2.5;
    contentQuestions.forEach((question) => {
      const value = model.answers[question.id];
      const comment = String(model.comments[question.id] || '').trim();
      y = drawChecklistRow(
        doc,
        config,
        {
          done: value === 'yes',
          title: sanitizePdfText(qText(question, tPdf)),
          desc: comment ? LG('minContentComment', locale, sanitizePdfText(comment)) : '',
          anchor: localizeDsgvoArticleRef(question.article || 'Art. 35(7)', locale),
        },
        y,
      );
    });
  }

  // FRIA bridge (Art. 27(4) EU AI Act)
  if (
    ['required', 'presumed-required'].includes(model.dpia?.status) &&
    (model.fria.applicable || model.fria.pending)
  ) {
    const bridgeKey = model.fria.applicable ? 'gdpr.friaNote' : 'gdpr.friaPendingNote';
    const bridgeText = tPdf(bridgeKey);
    y = drawVerdictBanner(
      doc,
      config,
      {
        kind: 'acc',
        title: LG('friaBridgeTitle', locale),
        text: sanitizePdfText(
          bridgeText && bridgeText !== bridgeKey ? bridgeText : LG('friaBridgeFallback', locale),
        ),
      },
      y + 4,
    );
  }
  return y;
}

/**
 * Art. 30 draft record as a report section of its own.
 *
 * Same limit as in the view: status per mandatory item, no invented
 * finished record.
 */
function drawRopaSection(doc, config, locale, model, toc, sectionNumber) {
  const ropa = model.ropa;
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secRopa', locale), newPage(doc), {
    toc,
  });
  if (!ropa || ropa.regime === 'unresolved') {
    drawWrapped(doc, LG('ropaRoleUnresolved', locale), PAGE.marginLeft, y, contentWidth(), {
      size: 8.4,
      color: MUTED,
    });
    return;
  }
  y = drawWrapped(doc, LG('ropaIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 2;
  y = drawWrapped(
    doc,
    LG(
      ropa.regime === 'art30-2' ? 'ropaRegimeProcessor' : 'ropaRegimeController',
      locale,
      String(ropa.summary.coverage),
    ),
    PAGE.marginLeft,
    y,
    contentWidth(),
    { size: 8.6, color: INK },
  );
  y += 2.5;
  ropa.fields.forEach((entry) => {
    const localized = localizeRopaField(entry, (key, params) => tPdf(key, params));
    y = drawChecklistRow(
      doc,
      config,
      {
        done: entry.status === 'documented',
        title: sanitizePdfText(localized.label || entry.id),
        // Status, then value and note as sentences of their own.
        desc: sanitizePdfText(
          exportStatusSentence(LG(`ropaStatus.${entry.status}`, locale), [
            localized.value,
            localized.note,
          ]),
        ),
        anchor: localizeDsgvoArticleRef(entry.article, locale),
      },
      y,
    );
  });
}

function drawSectionOverview(doc, config, locale, model, toc, sectionNumber) {
  const sections = model.breakdown?.sections || [];
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secOverview', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, LG('overviewIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;
  const right = PAGE.width - PAGE.marginRight;
  sections.forEach((section, idx) => {
    y = ensureRoom(doc, y, 8);
    if (idx % 2 === 0) {
      doc.setFillColor(250, 251, 253);
      doc.rect(PAGE.marginLeft, y - 4, contentWidth(), 7.6, 'F');
    }
    setFont(doc, 'bold', 8.6, INK);
    doc.text(sanitizePdfText(secTitle(section.sectionId, tPdf)), PAGE.marginLeft + 1.5, y);
    const score = Number.isFinite(Number(section.score))
      ? `${Math.round(section.score)} %`
      : exportEmptyValue(locale, 'notRated');
    setFont(doc, 'normal', 8.2, MUTED);
    doc.text(
      LG('overviewRow', locale, section.answered || 0, section.total || 0, section.na || 0, score),
      right,
      y,
      { align: 'right' },
    );
    y += 7.6;
  });
}

function drawAnswersSection(doc, config, locale, model, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secAnswers', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, LG('answersIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;

  SECTIONS.forEach((section) => {
    const visible = section.questions.filter((question) => {
      if (typeof question.condition !== 'function') return true;
      try {
        return question.condition(model.answers) !== false;
      } catch (_) {
        return true;
      }
    });
    if (!visible.length) return;

    y = ensureRoom(doc, y, 18);
    setFont(doc, 'bold', 10.5, INK);
    doc.text(sanitizePdfText(secTitle(section.key, tPdf)), PAGE.marginLeft, y);
    hairline(doc, PAGE.marginLeft, y + 2, PAGE.width - PAGE.marginRight, undefined, 0.4);
    y += 7;

    visible.forEach((question) => {
      const raw = model.answers[question.id];
      const label = answerLabel(raw, question, locale);
      const comment = String(model.comments[question.id] || '').trim();
      y = drawQaBlock(
        doc,
        config,
        {
          question: sanitizePdfText(qText(question, tPdf)),
          answer: label === '–' ? LG('answerOpen', locale) : sanitizePdfText(label),
          answerMuted: label === '–',
          ref: question.article ? localizeDsgvoArticleRef(question.article, locale) : '',
        },
        y,
      );
      if (comment) {
        y = drawWrapped(
          doc,
          LG('commentLabel', locale, sanitizePdfText(comment)),
          PAGE.marginLeft + 2,
          y - 1.4,
          contentWidth() - 6,
          {
            size: 7.8,
            color: MUTED,
            fontStyle: 'italic',
          },
        );
        y += 2.6;
      }
    });
    y += 4;
  });
}

function drawActionsSection(doc, config, locale, model, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secActions', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, LG('actionsIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;
  const priorityKinds = { high: 'bad', medium: 'warn', low: 'neutral' };
  const priorityLabels = {
    high: LG('prioHigh', locale),
    medium: LG('prioMedium', locale),
    low: LG('prioLow', locale),
  };
  const right = PAGE.width - PAGE.marginRight;
  model.actions.forEach((action) => {
    const titleText = sanitizePdfText(resolveActionText(action, 'tKey', 't', locale));
    const descText = sanitizePdfText(resolveActionText(action, 'dKey', 'd', locale));
    // Without resolvable text no empty recommendation is printed (instead of
    // raw catalogue keys like 'act40t' in the report).
    if (!titleText && !descText) return;

    // Measure the space needed so a recommendation does not break across the page edge
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    const descLineCount = descText ? doc.splitTextToSize(descText, contentWidth() - 4).length : 0;
    y = ensureRoom(doc, y, 14 + descLineCount * 4.1 + (action.r ? 5 : 0));

    // Priority as a compact pill, right-aligned at title height
    const pillLabel = priorityLabels[action.p] || String(action.p || '');
    const palette = CHIP_STYLES[priorityKinds[action.p]] || CHIP_STYLES.neutral;
    setFont(doc, 'bold', 7.6, palette.text);
    const pillWidth = doc.getTextWidth(pillLabel) + 7;
    doc.setFillColor(...palette.bg);
    doc.roundedRect(right - pillWidth, y - 4.2, pillWidth, 6.2, 3.1, 3.1, 'F');
    doc.setTextColor(...palette.text);
    doc.text(pillLabel, right - pillWidth + 3.5, y);

    // Title first (reading order), does not run under the pill
    setFont(doc, 'bold', 9.4, INK);
    y =
      drawTitleLines(doc, titleText, {
        x: PAGE.marginLeft,
        y,
        width: contentWidth() - pillWidth - 6,
        lineHeight: 4.8,
      }) + 1;

    if (descText) {
      y = drawWrapped(doc, descText, PAGE.marginLeft, y, contentWidth() - 4, {
        size: 8.4,
        color: MUTED,
        lineHeight: 4.1,
      });
    }
    if (action.r) {
      y = ensureRoom(doc, y, 5);
      setFont(doc, 'normal', 7.6, FAINT);
      doc.text(
        LG('actionLegalRef', locale, localizeDsgvoArticleRef(action.r, locale)),
        PAGE.marginLeft,
        y + 1,
      );
      y += 5;
    }
    hairline(doc, PAGE.marginLeft, y + 1, right);
    y += 7;
  });
}

/** Impact flag labels (plain language), used by the main entry point for the gate. */
function flagLabels(model) {
  return [...model.flags]
    .map((flag) => sanitizePdfText(privacyCheckpointLabel(flag)))
    .filter(Boolean);
}

function drawFlagsSection(doc, config, locale, labels, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, LG('secFlags', locale), newPage(doc), {
    toc,
  });
  y = drawWrapped(doc, LG('flagsIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 3;
  labels.forEach((label) => {
    y = ensureRoom(doc, y, 6);
    doc.setFillColor(...config.accentColor);
    doc.circle(PAGE.marginLeft + 1.4, y - 1.1, 0.95, 'F');
    y = drawWrapped(doc, label, PAGE.marginLeft + 5.4, y, contentWidth() - 8, {
      size: 8.6,
      color: INK,
      lineHeight: 4.3,
    });
    y += 2;
  });
}

/** Obligations by role, as handed over by ui-v2 (texts already localized). */
function drawV2ObligationsSection(doc, config, data, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, sanitizePdfText(data.title), newPage(doc), {
    toc,
  });
  if (data.intro) {
    y = drawWrapped(doc, sanitizePdfText(data.intro), PAGE.marginLeft, y, contentWidth(), {
      size: 8.4,
      color: MUTED,
    });
    y += 2;
  }
  if (data.roleLine) {
    y = drawWrapped(doc, sanitizePdfText(data.roleLine), PAGE.marginLeft, y, contentWidth(), {
      size: 9,
      color: INK,
      fontStyle: 'bold',
    });
    y += 2;
  }
  for (const block of data.blocks) {
    y = ensureRoom(doc, y + 2, 16);
    y = drawWrapped(
      doc,
      sanitizePdfText(`${block.title}${block.article ? ` (${block.article})` : ''}`),
      PAGE.marginLeft,
      y,
      contentWidth(),
      { size: 9.4, color: INK, fontStyle: 'bold' },
    );
    if (block.state) {
      y = drawWrapped(doc, sanitizePdfText(block.state), PAGE.marginLeft, y, contentWidth(), {
        size: 7.8,
        color: FAINT,
      });
    }
    y += 1.5;
    for (const req of block.reqs || []) {
      y = drawChecklistRow(
        doc,
        config,
        {
          done: req.state === 'fulfilled',
          title: sanitizePdfText(req.text),
          desc: sanitizePdfText(req.evidence || ''),
          anchor: sanitizePdfText(req.anchor || ''),
        },
        y,
      );
    }
  }
}

/** Dual regulation EU AI Act and GDPR, as handed over by ui-v2 (same model as the interface). */
/** Plausibility notes handed over by ui-v2 (hints only, already localized). */
function drawV2PlausibilitySection(doc, config, data, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, sanitizePdfText(data.title), newPage(doc), {
    toc,
  });
  if (data.intro) {
    y = drawWrapped(doc, sanitizePdfText(data.intro), PAGE.marginLeft, y, contentWidth(), {
      size: 8.4,
      color: MUTED,
    });
    y += 2;
  }
  for (const item of data.items) {
    y = ensureRoom(doc, y + 1, 12);
    y = drawWrapped(doc, sanitizePdfText(item), PAGE.marginLeft, y, contentWidth(), {
      size: 8.6,
      color: INK,
    });
    y += 1.5;
  }
}

function drawV2CrosswalkSection(doc, config, data, toc, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, sanitizePdfText(data.title), newPage(doc), {
    toc,
  });
  for (const text of [data.intro, data.summary].filter(Boolean)) {
    y = drawWrapped(doc, sanitizePdfText(text), PAGE.marginLeft, y, contentWidth(), {
      size: 8.4,
      color: text === data.summary ? INK : MUTED,
    });
    y += 2;
  }
  for (const row of data.rows) {
    y = ensureRoom(doc, y + 2, 18);
    y = drawWrapped(doc, sanitizePdfText(row.label), PAGE.marginLeft, y, contentWidth(), {
      size: 9.4,
      color: INK,
      fontStyle: 'bold',
    });
    for (const line of [row.aiLine, row.gdprLine, row.note].filter(Boolean)) {
      y = drawWrapped(doc, sanitizePdfText(line), PAGE.marginLeft + 4, y, contentWidth() - 4, {
        size: 8.2,
        color: line === row.note ? FAINT : MUTED,
      });
    }
    y += 1.5;
  }
}

function drawDocInfoSection(doc, config, locale, model, toc, sectionNumber, context = {}) {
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
    [
      LG('docInfoPack', locale),
      verificationCode(model.provenance.fingerprint) || exportEmptyValue(locale),
    ],
    // The legal status is part of the artefact: a verdict must be able to say
    // which state of the legal material produced it (Art. 5(2)).
    [
      LG('docInfoLegalStatus', locale),
      model.provenance.legalStatus
        ? LG(
            'docInfoLegalStatusValue',
            locale,
            // The package version reads as its date ("Stand <day> <month> <year>").
            contentVersionLabel(model.provenance.legalStatus.packVersion, locale),
            String(model.provenance.legalStatus.sourceCount),
            model.provenance.legalStatus.lastVerifiedAt,
          )
        : exportEmptyValue(locale),
    ],
    [LG('docInfoBasis', locale), LG('metaLegalBasisValue', locale)],
    [L('metaTemplate', locale), GDPR_REPORT_V2_TEMPLATE_VERSION],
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
  // A disabled statutory check path must be stated in the artefact: with
  // identical answers, verdicts from different flag states must remain
  // distinguishable.
  if (model.provenance.mussListeEnabled === false) {
    drawWrapped(doc, LG('scopeMethodDisabled', locale), PAGE.marginLeft, y + 3, contentWidth(), {
      size: 8.2,
      color: INK,
    });
  }
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

/**
 * Builds the GDPR report and triggers the download.
 *
 * Byte mode (evidence bundle): with `options.returnBytes === true` the
 * finished PDF bytes are returned instead of downloaded, without a toast and
 * without its own state flush (the bundle builder flushes itself).
 * /CreationDate and /ID are pinned to the given values; all date output goes
 * through pdfNow() anyway and so follows the _pdfNowCtx set by the caller.
 * Two builds for the same (state, now, fileId) are byte-identical.
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * @param {{ returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object }} [options]
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateGdprReportV2(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const returnBytes = options.returnBytes === true;
  setPdfLangCtx(locale);
  try {
    if (!returnBytes && options.skipFreshnessFlush !== true) {
      await flushExportState('gdpr-pdf-v2');
    }

    const { jsPDF } = await loadJsPdf();
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const config = buildReportConfig('gdpr');
    config.locale = locale;

    const sysData = getSystemData();
    // pdfNow() instead of the wall clock: the RUN fallback of the assessment ID
    // ends up in the PDF content and must follow the pinned date in byte mode.
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const model = buildGdprV2Model(locale, options);
    // Optional ui-v2 hand-over (gdpr-report-v2-extras.js); absent when the other interface exports.
    const extras = options.v2Extras || takeGdprReportV2Extras();
    if (extras?.noAnswers) {
      // Without answers there is no verdict: no DSFA status, risk, flags or recommendations.
      model.breakdown = null;
      model.dpia = null;
      model.flags = new Set();
      model.actions = [];
    }
    // Pre-pass: count transliterated/replaced characters over the
    // rendered sources before the document-information appendix is drawn.
    const glyphStats = countPdfTextReplacements(sysData, assessmentId, model);
    applyReportMetadata(doc, config, {
      title: LG('title', locale),
      docType: LG('docType', locale),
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

    doc.addPage();
    const tocPageNumber = doc.getNumberOfPages();
    const toc = [];

    doc.addPage();
    // Section numbers are assigned dynamically: omitted sections (no
    // actions/flags/section data) must not leave gaps in the numbering.
    let sectionIdx = 0;
    // Without a leading zero ("1", not "01")
    const nextNo = () => String(++sectionIdx);
    let y = drawSystemSection(doc, config, locale, toc, nextNo());
    drawResultSection(doc, config, locale, model, toc, nextNo(), y);
    drawDpiaSection(doc, config, locale, model, toc, nextNo());
    drawRopaSection(doc, config, locale, model, toc, nextNo());
    if ((model.breakdown?.sections || []).length) {
      drawSectionOverview(doc, config, locale, model, toc, nextNo());
    }
    drawAnswersSection(doc, config, locale, model, toc, nextNo());
    if (model.actions.length) drawActionsSection(doc, config, locale, model, toc, nextNo());
    if (extras?.plausibility?.items?.length) {
      drawV2PlausibilitySection(doc, config, extras.plausibility, toc, nextNo());
    }
    if (extras?.obligations?.blocks?.length) {
      drawV2ObligationsSection(doc, config, extras.obligations, toc, nextNo());
    }
    if (extras?.crosswalk?.rows?.length) {
      drawV2CrosswalkSection(doc, config, extras.crosswalk, toc, nextNo());
    }
    if (model.measures) {
      drawMeasuresSection(doc, config, locale, model.measures, toc, nextNo(), 'gdpr');
    }
    const flagLabelList = flagLabels(model);
    if (flagLabelList.length) drawFlagsSection(doc, config, locale, flagLabelList, toc, nextNo());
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
    drawRunningChrome(doc, {
      headerLeft: `${config.brandName} · ${LG('docType', locale)}`,
      headerRight: sysData.name || '',
      footerLeft: `${versionLabel} · ${L('revisionShort', locale)} ${revision} · ${LG('footerBasis', locale)}`,
      footerRight,
      coverFooter: (total) =>
        drawCoverFooterLine(
          doc,
          `${config.brandName} · ${LG('docType', locale)}`,
          footerRight(1, total),
        ),
    });

    // Byte mode (evidence bundle): pin the two non-deterministic PDF fields
    // (/CreationDate, /ID) to the caller's values and return the bytes WITHOUT
    // download/toast.
    if (returnBytes) {
      if (options.now instanceof Date) doc.setCreationDate(options.now);
      if (typeof options.fileId === 'string' && /^[a-f0-9]{32}$/i.test(options.fileId))
        doc.setFileId(options.fileId);
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      assertPdfExportSize(bytes, 'GDPR PDF');
      return bytes;
    }

    downloadPdfDocument(
      doc,
      buildFilename(gdprReportModuleName({ locale }), 'pdf', { assessmentId }),
    );
    safeToast(pdfReadyMessage(locale), 'success');
    const glyphNotice = pdfGlyphReplacementNotice(glyphStats);
    if (glyphNotice) safeToast(glyphNotice, 'warning');
  } catch (err) {
    console.error('[RKF PDF V2] GDPR export failed:', err);
    if (!returnBytes) safeToast(pdfFailureMessage(err), 'error');
    throw err;
  } finally {
    setPdfLangCtx(null);
  }
}
