/**
 * @file export/pdf/v3/analysis.js
 * AI Threat & Risk Analysis report, including the version comparison.
 *
 * Structure: cover page with status chips, document details and key figure
 * band; contents with reading guide; management summary with a state-dependent
 * lead text and inherent/residual matrices (number = count of threats, colour =
 * highest risk of the cell); scope, method and limitations; version comparison
 * (on request); risk register; threat cards sorted by residual risk with score
 * derivation and measures; measure register; annexes (not relevant and open
 * entries, standards references, document information, legal notice,
 * approval and statement).
 *
 * Domain rules:
 *  - Catalogue coverage = processed entries (relevant + not relevant) divided
 *    by the catalogue size, so many "not relevant" decisions do not read as a gap.
 *  - Recommended actions are derived from the state, not printed as static
 *    boilerplate.
 *  - Cards print the catalogue summary plus impact;
 *    assessment texts (justification, measures) are always printed in full.
 *
 * Bilingual (DE/EN) through the pdf.v3.* i18n keys plus tPdf() for catalogue
 * texts; the target language is pinned per export through _pdfLangCtx.
 * Data model: buildAnalysisV2Model from report-analysis-v2.js (imported, not copied).
 *
 * @module export/pdf/v3/analysis
 */

import { getState } from '../../../core/state.js';
import { t } from '../../../core/i18n.js';
import { listThreats, listThreatReferenceEvidence } from '../../../data/threats/index.js';
import {
  referenceEvidenceDisplayIdentifier,
  referenceEvidencePublicationTitle,
} from '../../reference-evidence-view.js';
import { systemProfileReportRows } from '../../system-profile-export.js';

import {
  getActiveRiskModel,
  getRiskBands,
  getRiskVisualization,
  resolveBandLabel,
} from '../../../data/risk-model/index.js';
import { usesClassicStorage, bandRanges, scoringAxes } from '../../../data/risk-model/evaluation.js';
import { localizedMeasureTitle } from '../../catalog-measure-text.js';
import {
  contentVersionText,
  riskModelDisplayName,
  verificationCode,
} from '../../provenance-labels.js';
import { axisExportLabel, scoreFormulaExportText } from '../../risk-axis-text.js';
import { exportEmptyValue, exportValueOrEmpty } from '../../export-text-rules.js';
import {
  assessmentOpenPartsText,
  matrixExcludedNoteText,
  panelStatusText,
} from '../../../services/threat-assessment-status.js';
import {
  buildFilename,
  safeToast,
  flushExportState,
  resolveExportAssessmentId,
} from '../../utils.js';
import {
  pdfFailureMessage,
  pdfGlyphReplacementNotice,
  pdfReadyMessage,
} from '../pdf-toast-messages.js';
// Metadata/outline helpers come from the shared V2 base. The cover header is
// shared as well, so its collision guard stays identical for all report types;
// the other layout tokens of this module are report-specific. Page, text and
// grid helpers also come from the shared V2 base, so the report types do not
// drift apart.
import {
  INK,
  MUTED,
  HAIR,
  PAGE,
  contentWidth,
  sanitizePdfText,
  setFont,
  hairline,
  sectionStart,
  sectionLabel,
  docInfoIdentifierRows,
  docInfoGlyphRow,
  fmtNum,
  pdfDateUtc,
  confidentialityLabel as sharedConfidentialityLabel,
  applyReportMetadata,
  downloadPdfDocument,
  finishV2Document,
} from './shared.js';
import {
  tFor3,
  drawApprovalBody,
  drawCoverFooterLine,
  drawInlineLink,
  drawLegalBody,
  drawParagraph,
  drawRunningChrome,
  drawTag,
  drawV2Table,
  drawDocInfoBody,
  drawCoverFrame,
  drawTocPage as drawSharedTocPage,
  navChapterHead,
  navSubHead,
  navOutlineTree,
  arrowRight,
  pdfDateTimeLocal,
  fitsCoverMargin,
  coverTagsBlock,
  coverTextBlock,
  coverKpiBlock,
  coverRowsBlock,
  coverKpiLayout as sharedCoverKpiLayout,
  layoutCoverTags as sharedLayoutCoverTags,
  v2CellBase,
  v2Clamp,
  v2FitLine,
  v2Lead,
  v2Lines,
  v2TagWidth,
  v2Wrap,
  v2WrapHyphen,
} from './shared.js';
import {
  buildAnalysisV2Model,
  buildCompareV2Model,
  buildMatrixCells,
  cmpReplacedText,
  cmpValueChangeKey,
  deriveReviewReadiness,
  __ANALYSIS_V2_TEST__ as ANALYSIS_V2_MODEL,
} from '../report-analysis-v2.js';

/** Register measures, resolved by the data model of report-analysis-v2.js (not copied). */
const resolveV2RegisterMeasures = (options) => ANALYSIS_V2_MODEL.resolveV2RegisterMeasures(options);
import {
  createReportDoc,
  setAnchor,
  linkLater,
  drawLater,
  logBox,
  applyOutlineTree,
} from './layout.js';
import { countPdfTextReplacements } from '../pdf-text-safety.js';
import { assertPdfExportSize } from '../pdf-size-policy.js';
import { measureTraceRows, drawMeasureRegisterBody } from './measures.js';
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
  analysisReportModuleName,
  pdfNow,
} from '../report-shared.js';

/** Template version of this report (document information). */
export const REPORT_V3_TEMPLATE_VERSION = '3.1.0';

// ============================================================================
// COLOUR AND LAYOUT TOKENS
// ============================================================================

// ============================================================================
// TEXTS (i18n keys pdf.v3.* in src/i18n/{de,en}.js, parity-checked)
// ============================================================================

/**
 * Dictionary lookup with positional {0}/{1} placeholders.
 * Resolved deterministically via tFor3() in the export target language;
 * the strings live parity-checked in src/i18n/de.js + en.js.
 */
function L(key, locale, ...args) {
  const params = {};
  args.forEach((value, idx) => {
    params[idx] = String(value);
  });
  return sanitizePdfText(tFor3(`pdf.v3.${key}`, locale, params));
}

// Active catalogue threats of the report ("von N im Katalog"); stats built by
// hand without the split read their total.
function catalogCount(stats) {
  return Number.isFinite(stats?.activeTotal) ? stats.activeTotal : stats?.total;
}

/**
 * Data model: buildAnalysisV2Model (imported, not copied), extended by a pure
 * projection for this report: custom threats do not count as catalogue entries.
 */
function buildAnalysisV3Model(lang, options) {
  const model = buildAnalysisV2Model(lang, options);
  const { stats } = model;
  const split = (list) => {
    const custom = list.filter((record) => record.custom === true).length;
    return { custom, catalog: list.length - custom };
  };
  const customCount = split(model.records).custom;
  return {
    ...model,
    stats: {
      ...stats,
      customCount,
      // Retired threats with stored ratings are no catalogue entries either.
      catalogTotal: catalogCount(stats) - customCount,
      relevantBy: split(stats.relevant),
      notRelevantBy: split(stats.notRelevant),
      openBy: split(stats.open),
    },
  };
}

function panelScore(record, key) {
  const score = record?.[key]?.score;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

/** Resolve a catalogue i18n key (respects the pinned language context). */
function keyText(key, fallback = '') {
  if (key) {
    const translated = tPdf(key);
    if (translated && translated !== key) return sanitizePdfText(translated);
  }
  return sanitizePdfText(fallback || '');
}

// ============================================================================
// DATA MODEL (records + statistics)
// ============================================================================

// ============================================================================
// TEXT LOGIC (state-dependent statements, testable without a PDF)
// ============================================================================

/**
 * Optional, DOM-free report title of the ui-v2 interface (e.g. its own comparison report title).
 * Set only for the duration of one render; null keeps the default title.
 */
let _titleOverride = null;
const reportTitle = (locale) => _titleOverride || L('title', locale);

/** Confidentiality marking: only when brand.config.js sets one explicitly. */
function confidentialityLabel(locale) {
  return sharedConfidentialityLabel(locale);
}

function coverChips(stats, locale) {
  const chips = [];
  // "Ready for review" only when the review status supports it (no open
  // assessments, no reduction without measure evidence).
  const readiness = stats.reviewReadiness || deriveReviewReadiness(stats);
  if (readiness.state === 'preliminary') {
    chips.push({ kind: 'warn', label: L('statusPreliminary', locale, stats.open.length) });
    chips.push({
      kind: 'warn',
      label: L('chipCoverageOpen', locale, stats.processedCount, stats.total),
    });
  } else {
    chips.push(
      readiness.state === 'ready'
        ? { kind: 'ok', label: L('statusReady', locale) }
        : { kind: 'warn', label: L('statusNeedsReview', locale) },
    );
    chips.push({ kind: 'ok', label: L('chipCoverage', locale) });
  }
  if (Number(stats.reductionWithoutMeasureCount) > 0) {
    chips.push({
      kind: 'warn',
      label: L('chipPlausibility', locale, stats.reductionWithoutMeasureCount),
    });
  }
  if (stats.relevant.length) {
    const band = stats.maxResidualBand;
    if (band) {
      // With open residual panels the highest assessed
      // residual is only a lower bound. It then carries "(unvollständig)" and
      // never the reassuring green tone (same rule as the cockpit).
      const incomplete = stats.residualExcluded > 0;
      const bandLabel = resolveBandLabel(band, tPdf, locale);
      const suffix = incomplete ? 'Incomplete' : '';
      const label =
        stats.maxResidual === null
          ? L(`chipMaxResidualBand${suffix}`, locale, bandLabel)
          : L(`chipMaxResidual${suffix}`, locale, bandLabel, stats.maxResidual);
      const bandKind =
        band.id === 'critical' || band.id === 'high' ? 'bad' : band.id === 'medium' ? 'warn' : 'ok';
      const kind = incomplete && bandKind === 'ok' ? 'warn' : bandKind;
      chips.push({ kind, label });
    }
    if (stats.assessmentIncomplete) {
      chips.push({
        kind: 'warn',
        label: L(
          'chipAssessmentOpen',
          locale,
          assessmentOpenPartsText(
            stats.inherentExcluded,
            stats.residualExcluded,
            (key, params) => tFor3(key, locale, params),
            { short: true },
          ),
        ),
      });
    }
  } else {
    chips.push({ kind: 'warn', label: L('chipNoRelevant', locale) });
  }
  return chips;
}

/**
 * Subtext for decisions needed: the count (critical and high residual risks)
 * stays as it is; open residual risks are added descriptively, so that
 * "0 critical, 0 high" does not read as a completed assessment.
 */
function decisionQualText(stats, locale) {
  return stats.residualExcluded > 0
    ? L(
        stats.residualExcluded === 1 ? 'kpiDecisionQualOpenOne' : 'kpiDecisionQualOpen',
        locale,
        stats.criticalResidual,
        stats.highResidual,
        stats.residualExcluded,
      )
    : L('kpiDecisionQual', locale, stats.criticalResidual, stats.highResidual);
}

/** Averages always carry one decimal ("7,0"), as in the interface. */
function fmtAvg(value, locale) {
  return fmtNum(Number(value).toFixed(1), locale);
}

/** KPI band of the cover page (pure, testable). */
function coverKpis(stats, locale) {
  const decisions = stats.criticalResidual + stats.highResidual;
  return [
    {
      value: stats.relevant.length,
      label: L('kpiRelevant', locale),
      qual: stats.customCount
        ? L('kpiRelevantQualCustom', locale, stats.catalogTotal, stats.customCount)
        : L('kpiRelevantQual', locale, catalogCount(stats)),
    },
    {
      value: stats.total ? `${Math.round((stats.processedCount / stats.total) * 100)} %` : '0 %',
      label: L('kpiCoverage', locale),
      qual: L('kpiCoverageQual', locale, stats.open.length, stats.notRelevant.length),
    },
    {
      value: decisions,
      label: L('kpiDecision', locale),
      qual: decisionQualText(stats, locale),
      hot: decisions > 0,
    },
    {
      value:
        stats.avgInherent !== null && stats.avgResidual !== null
          ? { from: fmtAvg(stats.avgInherent, locale), to: fmtAvg(stats.avgResidual, locale) }
          : '–',
      label: L('kpiAvg', locale),
      qual: avgQualText(stats, locale),
    },
  ];
}

/**
 * Rows of chapter "System" (pure, testable). With a guided system profile its five answers, the
 * origin and the effect on the threat selection take the place of system type, deployment phase and
 * user group (derived from the profile); without one the rows are unchanged.
 */
function systemSectionRows(sysData, certifications, model, locale) {
  const profileRows = model?.systemProfile
    ? systemProfileReportRows(model.systemProfile).map(([label, value]) => [
        sanitizePdfText(label),
        sanitizePdfText(value),
      ])
    : [
        [L('sysType', locale), (sysData.systemTypes || []).join(', ') || sysData.type],
        [L('sysPhase', locale), sysData.deploymentPhase],
        [L('sysUsers', locale), sysData.userGroup],
      ];
  return [
    [L('sysName', locale), sysData.name],
    ...profileRows,
    [L('sysOwner', locale), sysData.owner],
    [L('sysDesc', locale), sysData.description],
    [L('sysCerts', locale), certifications.join(' | ')],
  ].filter((row) => String(row[1] ?? '').trim() && String(row[1]).trim() !== '-');
}

/**
 * Qualifier below the average: reduction only over the shared population;
 * if pairs are missing, the population is named.
 */
function avgQualText(stats, locale) {
  if (stats.avgPopulation < stats.relevant.length) {
    return L('kpiAvgQualPopulation', locale, stats.avgPopulation, stats.relevant.length);
  }
  if (!hasMeasurableReduction(stats)) return L('kpiAvgQualNone', locale);
  // A reduction without measure evidence is never stated without context.
  return Number(stats.reductionWithoutMeasureCount) > 0
    ? L('kpiAvgQualUnsupported', locale, stats.reductionPercent, stats.reductionWithoutMeasureCount)
    : L('kpiAvgQual', locale, stats.reductionPercent);
}

/** Percentage only when it is a finite number > 0 (never "zero percent"). */
function hasMeasurableReduction(stats) {
  return Number.isFinite(stats?.reductionPercent) && stats.reductionPercent > 0;
}

/**
 * Sentence on the reduction of the residual risk (pure): the percentage only
 * when measurable; the evidence only as far as measures are documented. Never
 * claims an effect of measures that do not exist.
 */
function reductionSentence(stats, locale) {
  let percent;
  if (hasMeasurableReduction(stats)) {
    percent = L('ledeReductionPercent', locale, stats.reductionPercent);
  } else if (Number.isFinite(stats.reductionPercent)) {
    percent = L('ledeReductionNone', locale);
  } else {
    percent = L('ledeReductionNotMeasurable', locale);
  }
  const reducedCount = Number(stats.reducedCount) || 0;
  if (reducedCount === 0) return percent;
  const unsupported = Number(stats.reductionWithoutMeasureCount) || 0;
  const plannedOnly = Number(stats.reductionPlannedOnlyCount) || 0;
  const one = (key, count) => (count === 1 ? `${key}One` : key);
  let basis;
  if (unsupported > 0 && !(Number(stats.measureBasisCount) > 0)) {
    basis = L(one('ledeReductionNoMeasures', unsupported), locale, unsupported);
  } else if (unsupported > 0) {
    basis = L(one('ledeReductionUnsupported', unsupported), locale, unsupported);
  } else if (plannedOnly > 0) {
    basis = L(one('ledeReductionPartial', plannedOnly), locale, plannedOnly);
  } else {
    basis = L('ledeReductionImplemented', locale);
  }
  return `${percent} ${basis}`;
}

function summaryLede(stats, locale) {
  if (!stats.relevant.length) return L('ledeNoRelevant', locale);
  if (stats.isPreliminary)
    return L('ledePreliminary', locale, stats.open.length, catalogCount(stats));
  if (stats.assessmentIncomplete) {
    return L(
      'ledeAssessmentOpen',
      locale,
      stats.relevant.length,
      catalogCount(stats),
      assessmentOpenPartsText(stats.inherentExcluded, stats.residualExcluded, (key, params) =>
        tFor3(key, locale, params),
      ),
    );
  }
  const decisions = stats.criticalResidual + stats.highResidual;
  const decisionText =
    decisions > 0
      ? L('ledeDecisionSome', locale, stats.criticalResidual, stats.highResidual)
      : L('ledeDecisionNone', locale);
  const base = stats.customCount
    ? L(
        'ledeCompleteBaseCustom',
        locale,
        stats.relevantBy.catalog,
        stats.catalogTotal,
        stats.relevantBy.custom,
        stats.customCount,
        decisionText,
      )
    : L('ledeCompleteBase', locale, stats.relevant.length, catalogCount(stats), decisionText);
  return `${base} ${reductionSentence(stats, locale)}`;
}

/**
 * Key figure cards of the management summary (pure, testable).
 *
 * One basis for the average everywhere: cover, this chapter and the interface
 * all average the relevant threats whose inherent AND residual risk are
 * assessed (`avgInherent`, `avgResidual`, `avgPopulation`), and the card names
 * that basis. The maximum stays the maximum of all assessed panels of the
 * type, with its own population line. `registerCount` (measure register
 * active) adds the number of register measures linked to relevant threats, so
 * the figure does not read as a contradiction to the register column.
 */
function summaryFigures(stats, locale, registerCount = null) {
  const relevantCount = stats.relevant.length;
  // A maximum over a panel with open entries is a lower bound.
  const figMax = (panel, excluded) => {
    if (!panel.maxBand) return L('figMaxNone', locale);
    const label = resolveBandLabel(panel.maxBand, tPdf, locale);
    const text = panel.max === null ? label : L('figMax', locale, panel.max, label);
    return excluded > 0
      ? sanitizePdfText(tFor3('pdf.analysis.maxIncomplete', locale, { value: text }))
      : text;
  };
  const population = (panel) =>
    relevantCount ? L('figPopulation', locale, panel.population, relevantCount) : '';
  const avgText = (value) =>
    value === null || value === undefined
      ? L('notRated', locale)
      : L('avgValue', locale, fmtAvg(value, locale));
  const paired = Number(stats.avgPopulation) || 0;
  const avgBasis = paired ? L(paired === 1 ? 'figAvgBasisOne' : 'figAvgBasis', locale, paired) : '';
  const mitigationSub = [
    stats.mitigationCount > 0
      ? L('figMitigationsQual', locale, stats.withoutMitigationCount)
      : L('figMitigationsNone', locale),
  ];
  if (Number.isFinite(registerCount))
    mitigationSub.push(L('figRegisterCount', locale, registerCount));
  const decisions = stats.criticalResidual + stats.highResidual;
  return [
    {
      label: L('figInherent', locale),
      value: avgText(paired ? stats.avgInherent : null),
      sub: [
        avgBasis,
        figMax(stats.inherentPanel, stats.inherentExcluded),
        population(stats.inherentPanel),
      ],
    },
    {
      label: L('figResidual', locale),
      value: avgText(paired ? stats.avgResidual : null),
      sub: [
        avgBasis,
        figMax(stats.residualPanel, stats.residualExcluded),
        population(stats.residualPanel),
      ],
    },
    {
      label: L('figDecision', locale),
      value: decisions,
      sub: decisionQualText(stats, locale),
      hot: decisions > 0,
    },
    {
      label: L('figMitigations', locale),
      value: stats.mitigationCount,
      // Without any measure, no "documented, n without measure".
      sub: mitigationSub,
    },
  ];
}

function buildActionItems(stats, locale) {
  const items = [];
  if (stats.open.length > 0) items.push(L('actionOpen', locale, stats.open.length));
  if (stats.assessmentIncomplete) {
    items.push(
      L(
        'actionAssessmentOpen',
        locale,
        assessmentOpenPartsText(stats.inherentExcluded, stats.residualExcluded, (key, params) =>
          tFor3(key, locale, params),
        ),
      ),
    );
  }
  // A reduction without measure evidence is a check item regardless of the band
  // (the same number as the cover chip and the summary).
  const unsupported = Number(stats.reductionWithoutMeasureCount) || 0;
  if (unsupported > 0) {
    items.push(
      L(unsupported === 1 ? 'actionPlausibilityOne' : 'actionPlausibility', locale, unsupported),
    );
  }
  if (stats.mediumPlusWithoutMitigationCount > 0) {
    items.push(
      L(
        stats.mediumPlusWithoutMitigationCount === 1
          ? 'actionNoMitigationOne'
          : 'actionNoMitigation',
        locale,
        stats.mediumPlusWithoutMitigationCount,
      ),
    );
  }
  const decisions = stats.criticalResidual + stats.highResidual;
  if (decisions > 0) 
    items.push(L(decisions === 1 ? 'actionAcceptOne' : 'actionAccept', locale, decisions));
  if (stats.mitigationCount > 0) items.push(L('actionEffectiveness', locale));
  if (!items.length) items.push(L('actionNone', locale));
  return items;
}

function cardMitigations(record, locale) {
  if (record.plannedTexts.length) {
    return { label: L('plannedLabel', locale), items: record.plannedTexts };
  }
  if (record.recommended.length) {
    return { label: L('recommendedLabel', locale), items: record.recommended.slice(0, 4) };
  }
  return { label: '', items: [] };
}

function cardPlausibilityText(record, locale) {
  if (record.reductionPlannedOnly === true) return L('cardPlannedOnly', locale);
  return record.reductionUnsupported === true ? L('cardPlausibility', locale) : '';
}

/** UI-language text with an English fallback (for toasts). */
function uiText(key, fallback) {
  const value = t(key);
  return value && value !== key ? value : fallback;
}

/**
 * Ensures that the Step 4 comparison state is loaded and current: without a
 * loaded baseline the export stops with a notice to the user; otherwise the
 * comparisonResults are refreshed through the Step 4 calculator.
 *
 * @returns {Promise<boolean>} true when comparison data is available
 */
// eslint-disable-next-line no-unused-vars -- report locale kept in the signature; toasts use the UI language
async function ensureComparisonState(locale) {
  const compareState = getState('compare') || {};
  // Toasts follow the UI language (t), not the report language (locale).
  if (!compareState.baselineData?.threats) {
    safeToast(
      uiText(
        'comparison.noBaseline',
        'No baseline loaded. First load an earlier project file as the baseline in the “Comparison” step.',
      ),
      'warning',
    );
    return false;
  }
  try {
    const { calculateComparison } = await import('../../../steps/step4-compare.js');
    calculateComparison();
  } catch (err) {
    // A baseline IS loaded here; only the recalculation failed.
    console.warn('[RKF PDF V2] Comparison state refresh failed:', err);
    safeToast(
      uiText(
        'comparison.calcFailed',
        'The comparison could not be calculated. Open the “Comparison” step and check the loaded baseline.',
      ),
      'error',
    );
    return false;
  }
  return true;
}

/**
 * Minus sign for signed changes (never a hyphen). The embedded PDF font has no
 * U+2212, so the dash of the same width stands in (see pdf-text-safety.js).
 */
const MINUS = '\u2013';

/** Status label (relevant / not relevant / open) for the status change column. */
function cmpStatusLabel(value, locale) {
  if (value === true) return L('cmpRelevant', locale);
  if (value === false) return L('cmpNotRelevant', locale);
  return L('cmpOpen', locale);
}

// ============================================================================
// LAYOUT AND PAGE FLOW (shared system, analysis report)
// ============================================================================

const ML = PAGE.marginLeft;
const CW = contentWidth();
const XR = ML + CW;
const TOP = PAGE.contentTop;
const BOTTOM = PAGE.contentBottom;
const GUTTER = 6;
const MARG_W = 36;
const CX = ML + MARG_W + GUTTER;
const CCW = XR - CX;
const SOFT = [247, 248, 250];
const CARD_PAD = 5;
const CARD_GAP = 3;

/** Band tags: fixed tint independent of the accent colour, always with text. */
const TAG_BAND = {
  low: { fill: [228, 233, 242], text: [55, 64, 80] },
  medium: { fill: [247, 233, 199], text: [102, 62, 6] },
  high: { fill: [245, 207, 207], text: [120, 25, 25] },
  critical: { fill: [128, 27, 27], text: [255, 255, 255] },
};
const TAG_STATE = {
  ok: { fill: [228, 241, 233], text: [16, 82, 46] },
  warn: { fill: [250, 239, 222], text: [112, 66, 8] },
  bad: { fill: [247, 226, 226], text: [128, 28, 28] },
  neutral: { fill: [236, 239, 244], text: [55, 64, 80] },
};
const MEASURE_STATUS_KIND = {
  implemented: 'ok',
  verified: 'ok',
  risk_accepted: 'neutral',
  rejected: 'neutral',
  deferred: 'warn',
  open: 'warn',
  planned: 'warn',
  in_progress: 'warn',
};

/** Runtime context of a rendering (set only during an export). */
let R = null;

function bandTag(bandId) {
  return TAG_BAND[bandId] || TAG_BAND.low;
}

function font(doc, size, weight = 'normal', color = INK) {
  setFont(doc, weight, size, color);
}

const lead = v2Lead;

/** Wrapping in the target style (shared implementation). */
const wrapText = v2Wrap;

const clampLines = v2Clamp;

/** Lines from the top edge (shared implementation). */
const drawLines = v2Lines;

const fitLine = v2FitLine;

const tagWidth = v2TagWidth;

// drawTag: shared implementation from shared.js

function arrowUp(doc, x, yBase, len, color) {
  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  doc.setLineWidth(0.3);
  doc.line(x, yBase, x, yBase - len + 1.2);
  doc.triangle(x - 0.8, yBase - len + 1.3, x, yBase - len, x + 0.8, yBase - len + 1.3, 'F');
}

function externalIcon(doc, x, yBase, color) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.25);
  doc.rect(x, yBase - 2.2, 2.2, 2.2, 'S');
  doc.line(x + 1.1, yBase - 1.1, x + 2.9, yBase - 2.9);
  doc.setFillColor(...color);
  doc.triangle(x + 2, yBase - 3, x + 3, yBase - 3, x + 3, yBase - 2, 'F');
}

/** Inline link in the accent colour (shared implementation). */
function inlineLink(doc, label, x, yBase, key, opts = {}) {
  return drawInlineLink(doc, label, x, yBase, key, { ...opts, accent: R.accent });
}

function newContentPage(doc) {
  doc.addPage();
  return TOP;
}

/** Chapter heading with navigation (shared building block navChapterHead). */
function chapterHeading(doc, y, { key, number, title, appendix = false, minAfter = 30 }) {
  const label = appendix ? L('appendixLabel', R.locale, number) : sectionLabel(number);
  return navChapterHead(doc, R, y, { key, number, label, title, appendix, minAfter });
}

/** Section heading with navigation (shared building block navSubHead). */
function subHeading(doc, y, title, { key = null, minAfter = 16 } = {}) {
  return navSubHead(doc, R, y, title, { key, minAfter });
}

/** Paragraph with page flow (shared implementation). */
const paragraph = drawParagraph;

// ── Tables (autotable) ───────────────────────────────────────────────────────

function cellBase(data, line, size = 8) {
  return v2CellBase(R.doc, data, line, size);
}

/** Table in house style (shared implementation). */
function table(doc, y, opts) {
  return drawV2Table(doc, R.autoTable, y, opts);
}

function cellTag(doc, data, label, weight) {
  drawTag(doc, data.cell.x + 1.2, cellBase(data, 0) - 3.3, label, weight, data.cell.width - 2.4);
}

// ── Texts from the model ─────────────────────────────────────────────────────

function bandLabel(band) {
  return band ? sanitizePdfText(resolveBandLabel(band, tPdf, R.locale)) : '';
}

/** "11 Critical" for an assessed panel, otherwise a short status (tag). */
function panelTagLabel(panel, kind) {
  if (panel?.status === 'assessed' && panel.band) {
    return panel.score === null ? bandLabel(panel.band) : `${panel.score} ${bandLabel(panel.band)}`;
  }
  void kind;
  const status = panel?.status === 'partial' ? 'partial' : 'open';
  return L(`panelShort.${status}`, R.locale);
}

/** Full status text of an unassessed panel (assessment table of the card). */
function panelStatusLong(panel, kind) {
  return sanitizePdfText(panelStatusText(kind, panel?.status || 'unassessed', tPdf));
}

function panelTagStyle(panel) {
  return panel?.status === 'assessed' && panel.band ? bandTag(panel.band.id) : TAG_STATE.neutral;
}

function rankRecords(records) {
  const score = (record, key) => panelScore(record, key);
  const rank = (value) => (value === null ? -Infinity : value);
  return [...records].sort((a, b) => {
    const ar = score(a, 'residual');
    const br = score(b, 'residual');
    if ((ar === null) !== (br === null)) return ar === null ? 1 : -1;
    const diff = rank(br) - rank(ar);
    if (diff !== 0) return diff;
    const di = rank(score(b, 'inherent')) - rank(score(a, 'inherent'));
    if (di !== 0) return di;
    return Number(a.id) - Number(b.id);
  });
}

function measureStatusLabel(status) {
  if (!status) return exportEmptyValue(R.locale);
  const key = `pdf.v3.measureStatus.${status}`;
  const pdfLabel = tFor3(key, R.locale);
  if (pdfLabel && pdfLabel !== key) return sanitizePdfText(pdfLabel);
  const appKey = `measures.status.${status}`;
  const label = tFor3(appKey, R.locale);
  return sanitizePdfText(label && label !== appKey ? label : String(status));
}

/** Width of the measure ID column: IDs are never shortened (traceability). */
function measureIdWidth(doc, weight = 'normal') {
  font(doc, 8, weight);
  const items = Array.isArray(R.model?.measures?.items) ? R.model.measures.items : [];
  const widest = items.reduce(
    (acc, measure) => Math.max(acc, doc.getTextWidth(sanitizePdfText(String(measure.id || '')))),
    0,
  );
  // Inner padding 3.2 mm plus a reserve for the wrap measurement (0.98): a
  // short ID such as DEMO-MSR-001 stays unbroken on one line.
  return Math.min(40, Math.max(22, widest / 0.97 + 3.6));
}

function frameworkRank(framework) {
  const order = R.frameworkOrder;
  const idx = order.indexOf(framework);
  return idx < 0 ? 99 : idx;
}

// ── Cover page ───────────────────────────────────────────────────────────────

function layoutCoverTags(doc, chips) {
  return sharedLayoutCoverTags(doc, chips);
}

const coverKpiLayout = sharedCoverKpiLayout;

/** Key figures of the summary: four columns, texts wrapped in full. */
function summaryFigureLayout(doc, figures) {
  const fw = (CW - 3 * 4) / 4;
  const fl = figures.map((fig) => ({
    ...fig,
    ll: wrapText(doc, fig.label, fw, 8, 'bold'),
    sl: (Array.isArray(fig.sub) ? fig.sub : [fig.sub])
      .filter(Boolean)
      .flatMap((part) => wrapText(doc, part, fw, 8)),
  }));
  const fh = Math.max(...fl.map((f) => f.ll.length * 4 + 5.2 + f.sl.length * 4));
  return { fw, fl, fh };
}

function drawCover4(doc, model, logoImage) {
  const { stats } = model;
  const { locale, sys } = R;
  // Shared cover page (drawCoverFrame): side column with report type,
  // identifiers, version and date; the identifier goes in the side column only
  // when it fits there unbroken, otherwise with the document details.
  const idInMargin = fitsCoverMargin(doc, R.assessmentId);
  const blocks = [
    coverTagsBlock(doc, L('coverStatus', locale), coverChips(stats, locale)),
    coverTextBlock(doc, L('coverVerdict', locale), summaryLede(stats, locale)),
    coverKpiBlock(doc, L('coverKpis', locale), coverKpis(stats, locale), { arrow: arrowRight }),
    coverRowsBlock(doc, L('coverDocument', locale), [
      ...(idInMargin ? [] : [[L('metaAssessmentId', locale), R.assessmentId]]),
      [L('metaClassification', locale), R.classification],
      [L('metaSystemId', locale), sys.appId],
      [L('metaGrcRef', locale), sys.grcRefId],
      [L('metaBasis', locale), R.basisValue],
      [L('metaRiskModel', locale), R.modelLabel],
    ]),
  ];
  // Distribution of the bands, inherent and residual (text in every segment)
  if (stats.relevant.length) {
    const bandsInOrder = getRiskBands();
    blocks.push({
      label: L('coverDistribution', locale),
      h: 2 * 6.2 + 2.6,
      optional: 2,
      draw: (y) => {
        const barX = CX + 18;
        const barW = CCW - 18;
        [
          [L('distInherent', locale), stats.inherentCounts],
          [L('distResidual', locale), stats.residualCounts],
        ].forEach(([label, counts], ri) => {
          const by = y + ri * 8.8;
          const total = bandsInOrder.reduce((acc, band) => acc + (counts[band.id] || 0), 0);
          drawLines(doc, [sanitizePdfText(label)], CX, by + 0.4, 8, 'normal', MUTED);
          if (!total) return;
          let bx = barX;
          bandsInOrder.forEach((band) => {
            const n = counts[band.id] || 0;
            if (!n) return;
            const w = (barW * n) / total;
            const weight = bandTag(band.id);
            doc.setFillColor(...weight.fill);
            doc.rect(bx, by - 0.4, w - 0.6, 5.6, 'F');
            font(doc, 8, 'bold', weight.text);
            const long = `${bandLabel(band)} ${n}`;
            const short = `${bandShort(band)} ${n}`;
            const text =
              doc.getTextWidth(long) + 3 < w ? long : doc.getTextWidth(short) + 2 < w ? short : '';
            if (text) doc.text(text, bx + 1.4, by + 3.4);
            logBox(doc, 'bar', bx, by - 0.4, Math.max(0, w - 0.6), 5.6);
            bx += w;
          });
        });
      },
    });
  }
  // Highest residual risks, linked to the cards
  const topRecords = R.ranked
    .filter((record) => record.residual?.status === 'assessed')
    .slice(0, 3);
  if (topRecords.length) {
    const nameW = CCW - 10 - 62;
    const topRows = topRecords.map((record) => {
      const lines = clampLines(doc, wrapText(doc, record.name, nameW, 9), 2, nameW, 9);
      return { record, lines };
    });
    blocks.push({
      label: L('coverTop', locale),
      h: topRows.reduce((acc, row) => acc + row.lines.length * 4.5 + 2.2, 0),
      optional: 1,
      draw: (y) => {
        let yy = y - 1.1;
        topRows.forEach(({ record, lines }, i) => {
          const rh = lines.length * 4.5 + 2.2;
          const base = yy + 1.1 + 4.5 * 0.74;
          font(doc, 8, 'bold', MUTED);
          doc.text(`#${record.id}`, CX, base);
          drawLines(doc, lines, CX + 10, yy + 1.1, 9, 'normal', INK);
          logBox(doc, 'cell', CX + 10, yy, nameW, rh);
          const w1 = drawTag(
            doc,
            XR - 60,
            base - 3.3,
            panelTagLabel(record.inherent, 'inherent'),
            panelTagStyle(record.inherent),
          );
          arrowRight(doc, XR - 60 + w1 + 1.4, base - 1, 4, MUTED);
          drawTag(
            doc,
            XR - 60 + w1 + 6.8,
            base - 3.3,
            panelTagLabel(record.residual, 'residual'),
            panelTagStyle(record.residual),
          );
          drawLater(doc, `card:${record.id}`, (page) => {
            font(doc, 8, 'normal', R.accent);
            doc.text(L('pageShort', locale, page), XR, base, { align: 'right' });
          });
          linkLater(doc, CX, yy, CCW, rh, `card:${record.id}`, {
            type: 'nav',
            a: 'cover',
            b: `card:${record.id}`,
          });
          yy += rh;
          if (i < topRows.length - 1) hairline(doc, CX, yy, XR);
        });
      },
    });
  }
  drawCoverFrame(doc, R.config, logoImage, {
    docType: L('docType', locale),
    marginItems: [
      [L('metaAssessmentId', locale), idInMargin ? R.assessmentId : ''],
      [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
      [L('metaAsOf', locale), R.asOf],
    ],
    title: reportTitle(locale),
    name: sys.name || '',
    sub: [sys.owner, (sys.systemTypes || []).join(', '), sys.deploymentPhase, sys.userGroup].filter(
      (value) => String(value || '').trim() !== exportEmptyValue(locale),
    ),
    blocks,
  });
}

const wrapHyphen = v2WrapHyphen;

// ── Contents and reading guide ───────────────────────────────────────────────

function drawTocPage(doc, model, tocPage) {
  const { locale } = R;
  const has = (key) => R.heads.some((head) => head.key === key);
  const groups = [
    [
      L('guideMgmt', locale),
      L('guideMgmtWhat', locale),
      [['ch-summary', L('chapterLabel', locale, R.numbers.summary)]],
    ],
    [
      L('guideExpert', locale),
      L('guideExpertWhat', locale),
      [
        ['ch-scope', L('chapterLabel', locale, R.numbers.scope)],
        ['ch-register', L('chapterLabel', locale, R.numbers.register)],
        ['ch-cards', L('chapterLabel', locale, R.numbers.cards)],
      ].filter(([key]) => has(key)),
    ],
    [
      L('guideAudit', locale),
      L('guideAuditWhat', locale),
      R.heads.filter((head) => head.appendix).map((head) => [head.key, head.label]),
    ],
  ];
  void model;
  // Shared building block (drawTocPage); below it the versions of this report.
  drawSharedTocPage(doc, R, tocPage, {
    locale,
    groups,
    accent: R.accent,
    tail: (yTop) => {
      let y = yTop;
      // Versions: only real details (comparison baseline, when loaded, and this state)
      const versions = [];
      if (R.baseline)
        versions.push([R.baseline.version, R.baseline.date, L('versionBaseline', locale)]);
      versions.push([R.versionLabel, R.asOfDate, L('versionCurrent', locale)]);
      if (versions.length > 1 || R.revision) {
        y = drawLines(doc, [L('versionsTitle', locale)], ML, y, 10.5, 'bold', INK, 5.2) + 2.2;
        const rows = versions.map(([version, date, role], idx) =>
          idx === versions.length - 1
            ? [`${version}, ${L('revisionWord', locale)} ${R.revision}`, date, role]
            : [version, date, role],
        );
        y = table(doc, y, {
          head: [L('colVersion', locale), L('colDate', locale), L('colRole', locale)],
          body: rows,
          widths: [40, 50, 84],
        });
      }
      return y;
    },
  });
}

// ── Chapter: management summary ─────────────────────────────────────────────

function drawSummary4(doc, model, number) {
  const { stats } = model;
  const { locale } = R;
  R.chapter = 'ch-summary';
  let y = chapterHeading(doc, newContentPage(doc), {
    key: 'ch-summary',
    number,
    title: L('secSummary', locale),
  });
  // Overall verdict as a statement of fact
  y = subHeading(doc, y, L('summaryVerdict', locale), { key: 'sum-verdict' });
  y = paragraph(doc, y, summaryLede(stats, locale), { after: 2.5 });
  // Key figures over the same population as the cover page.
  // Register measures linked to relevant threats (each measure once), only with the register.
  const registerCount = model.measures
    ? new Set([...R.measuresByThreat.values()].flat().map((measure) => String(measure.id))).size
    : null;
  const { fw, fl, fh } = summaryFigureLayout(doc, summaryFigures(stats, locale, registerCount));
  if (y + fh > BOTTOM) y = newContentPage(doc);
  fl.forEach((fig, i) => {
    const fx = ML + i * (fw + 4);
    let yy = drawLines(doc, fig.ll, fx, y, 8, 'bold', MUTED);
    font(doc, 10.5, 'bold', fig.hot ? TAG_STATE.bad.text : INK);
    doc.text(sanitizePdfText(String(fig.value)), fx, yy + 4);
    yy += 5.2;
    drawLines(doc, fig.sl, fx, yy, 8, 'normal', MUTED);
    logBox(doc, 'kpi', fx, y - 1.5, fw, fh + 1.5);
  });
  y += fh + 5;
  // Five highest residual risks
  const topFive = R.ranked.slice(0, 5);
  if (topFive.length) {
    y = subHeading(doc, y, L('summaryTop', locale), { key: 'sum-top', minAfter: 20 });
    const nameW = 76;
    const withMeasures = Boolean(model.measures);
    const widths = withMeasures ? [13, nameW, 24, 24, 19, 18] : [13, nameW + 19, 24, 24, 18];
    const head = withMeasures
      ? L('top5Cols', locale).split('|')
      : L('top5Cols', locale)
          .split('|')
          .filter((_, i) => i !== 4);
    const detailCol = withMeasures ? 5 : 4;
    y = table(doc, y, {
      head,
      widths,
      align: withMeasures
        ? ['left', 'left', 'left', 'left', 'right', 'right']
        : ['left', 'left', 'left', 'left', 'right'],
      rowPad: 1.25,
      body: topFive.map((record) => {
        const row = [`#${record.id}`, sanitizePdfText(record.name), '', ''];
        if (withMeasures)
          row.push(String((R.measuresByThreat.get(String(record.id)) || []).length));
        row.push('');
        return row;
      }),
      parse: (data) => {
        if (data.section === 'body' && data.column.index === 0) data.cell.styles.textColor = MUTED;
      },
      onCell: (data) => {
        if (data.section !== 'body') return;
        const record = topFive[data.row.index];
        if (data.column.index === 2)
          cellTag(
            doc,
            data,
            panelTagLabel(record.inherent, 'inherent'),
            panelTagStyle(record.inherent),
          );
        if (data.column.index === 3)
          cellTag(
            doc,
            data,
            panelTagLabel(record.residual, 'residual'),
            panelTagStyle(record.residual),
          );
        if (data.column.index === detailCol) {
          const c = data.cell;
          const base = cellBase(data, 0);
          drawLater(doc, `card:${record.id}`, (page) => {
            font(doc, 8, 'normal', R.accent);
            doc.text(L('pageShort', locale, page), c.x + c.width - 1.6, base, { align: 'right' });
          });
          linkLater(doc, c.x, c.y, c.width, c.height, `card:${record.id}`, {
            type: 'nav',
            a: 'ch-summary',
            b: `card:${record.id}`,
          });
        }
      },
    });
    const highOutside = R.ranked.filter(
      (record) =>
        !topFive.includes(record) &&
        ['high', 'critical'].includes(record.residual?.band?.id) &&
        record.residual?.status === 'assessed',
    );
    if (highOutside.length) {
      y = paragraph(
        doc,
        y + 2,
        highOutside.length === 1
          ? L('top5MoreOne', locale, `#${highOutside[0].id}`)
          : L(
              'top5More',
              locale,
              highOutside.length,
              highOutside.map((record) => `#${record.id}`).join(', '),
            ),
        { size: 8, color: MUTED, after: 0 },
      );
    }
    y += 5;
  }
  // Pending decisions (derived from the state)
  const items = buildActionItems(stats, locale);
  y = subHeading(doc, y, L('summaryDecisions', locale), { key: 'sum-decisions', minAfter: 12 });
  items.forEach((item, idx) => {
    const lines = wrapText(doc, item, CW - 8, 9);
    if (y + lines.length * 4.5 > BOTTOM) y = newContentPage(doc);
    font(doc, 9, 'bold', MUTED);
    doc.text(String(idx + 1), ML, y + 4.5 * 0.74);
    drawLines(doc, lines, ML + 6, y, 9, 'normal', INK);
    logBox(doc, 'text', ML + 6, y, CW - 8, lines.length * 4.5, { contain: false });
    y += lines.length * 4.5 + 1.6;
  });
  y += 3.5;
  // Matrices or band distribution
  const matrixAxes = riskMatrixAxes();
  if (matrixAxes) {
    y = subHeading(doc, y, L('summaryMatrix', locale), { key: 'sum-matrix', minAfter: 62 });
    const half = (CW - GUTTER) / 2;
    const e1 = drawMatrix4(
      doc,
      matrixAxes,
      stats.relevant,
      'inherent',
      L('matrixInherent', locale),
      ML,
      y,
      half,
    );
    const e2 = drawMatrix4(
      doc,
      matrixAxes,
      stats.relevant,
      'residual',
      L('matrixResidual', locale),
      ML + half + GUTTER,
      y,
      half,
    );
    y = Math.max(e1, e2) + 1;
    y = paragraph(doc, y, L('matrixLegend4', locale, bandShortLegend()), {
      size: 8,
      color: MUTED,
      after: 1,
    });
  } else {
    y = subHeading(doc, y, L('bandDistribution', locale), { key: 'sum-matrix', minAfter: 26 });
    y = drawBandDistribution4(doc, stats, y);
  }
  const formula = scoreFormulaExportText(getActiveRiskModel(), locale, { withRanges: true });
  if (formula)
    y = paragraph(doc, y, L('matrixFormula', locale, formula), { size: 8, color: MUTED, after: 1 });
  const tLocale = (key, params) => tFor3(key, locale, params);
  [
    ['inherent', L('matrixInherent', locale), stats.inherentExcluded],
    ['residual', L('matrixResidual', locale), stats.residualExcluded],
  ].forEach(([kind, title, count]) => {
    const text = matrixExcludedNoteText(kind, count, tLocale);
    if (text) y = paragraph(doc, y, `${title}: ${text}`, { size: 8, after: 1 });
  });
  y += 3;
  // Limitations
  y = subHeading(doc, y, L('summaryLimits', locale), { key: 'sum-limits', minAfter: 9 });
  const limits = [L('limitsSelf', locale)];
  const items4 = Array.isArray(model.measures?.items) ? model.measures.items : [];
  if (items4.length && !items4.some((measure) => measure.status === 'verified'))
    limits.push(L('limitsEffect', locale));
  if (stats.isPreliminary)
    limits.push(
      L(
        stats.open.length === 1 ? 'limitsPreliminaryOne' : 'limitsPreliminary',
        locale,
        stats.open.length,
      ),
    );
  paragraph(doc, y, limits.join(' '), { after: 0 });
}

function bandShortLegend() {
  return getRiskBands()
    .map((band) => `${bandShort(band)} ${bandLabel(band).toLowerCase()}`)
    .join(', ');
}

function bandShort(band) {
  const label = bandLabel(band);
  return label ? label.charAt(0).toUpperCase() : '';
}

/** Axes and levels of the risk matrix of the active model; null for a model without a matrix. */
function riskMatrixAxes() {
  const model = getActiveRiskModel();
  const viz = getRiskVisualization() || {};
  const classic = usesClassicStorage(model);
  if (!classic && viz.type !== 'matrix') return null;
  const axisOf = (axisKey) => (model.axes || []).find((axis) => axis.key === axisKey);
  const rows = axisOf(classic ? 'lto' : viz.y);
  const columns = axisOf(classic ? 'vf' : viz.x);
  const levels = (axis) => (axis?.levels || []).map((level) => Number(level.value));
  if (!levels(rows).length || !levels(columns).length) return null;
  return { rows, columns, rowLevels: levels(rows).reverse(), columnLevels: levels(columns) };
}

function drawMatrix4(doc, axes, records, key, title, x, y, w) {
  drawLines(doc, [sanitizePdfText(title)], x, y, 8, 'bold', INK);
  y += 6;
  const axisW = 12;
  const gap = 1;
  const { rowLevels, columnLevels } = axes;
  const cw = (w - axisW - gap * (columnLevels.length - 1)) / columnLevels.length;
  const cells = buildMatrixCells(records, key, [axes.rows.key, axes.columns.key]);
  const yLabel = sanitizePdfText(axisExportLabel(axes.rows, R.locale));
  font(doc, 8, 'normal', MUTED);
  // Few levels get higher rows, so the name of the axis fits beside them.
  const gaps = (rowLevels.length - 1) * gap;
  const labelH = Math.min(36, doc.getTextWidth(yLabel) / 0.97 + 0.5);
  const ch = Math.max(6.3, (labelH - gaps) / rowLevels.length);
  const gridH = rowLevels.length * ch + gaps;
  doc.text(
    fitLine(doc, yLabel, gridH),
    x + 3,
    y + gridH / 2 + Math.min(gridH, doc.getTextWidth(yLabel)) / 2,
    { angle: 90 },
  );
  const bands = getRiskBands();
  rowLevels.forEach((rowLevel, r) => {
    const ry = y + r * (ch + gap);
    font(doc, 8, 'normal', MUTED);
    doc.text(String(rowLevel), x + axisW - 2, ry + ch / 2 + 1.2, { align: 'right' });
    columnLevels.forEach((columnLevel, c) => {
      const cx = x + axisW + c * (cw + gap);
      const cell = cells.get(`${rowLevel}|${columnLevel}`);
      if (cell) {
        const weight = bandTag(cell.bandId);
        doc.setFillColor(...weight.fill);
        doc.roundedRect(cx, ry, cw, ch, 0.6, 0.6, 'F');
        const band = bands.find((entry) => entry.id === cell.bandId);
        font(doc, 8, 'bold', weight.text);
        doc.text(
          `${cell.count} ${band ? bandShort(band) : ''}`.trim(),
          cx + cw / 2,
          ry + ch / 2 + 1.2,
          { align: 'center' },
        );
        logBox(doc, 'matrix', cx, ry, cw, ch);
      } else {
        doc.setFillColor(...SOFT);
        doc.roundedRect(cx, ry, cw, ch, 0.6, 0.6, 'F');
      }
    });
  });
  const by = y + gridH + 1;
  font(doc, 8, 'normal', MUTED);
  columnLevels.forEach((level, c) =>
    doc.text(String(level), x + axisW + c * (cw + gap) + cw / 2, by + 3, { align: 'center' }),
  );
  doc.text(
    fitLine(doc, axisExportLabel(axes.columns, R.locale), w - axisW),
    x + axisW + (w - axisW) / 2,
    by + 7,
    { align: 'center' },
  );
  return by + 8.5;
}

function drawBandDistribution4(doc, stats, y) {
  const bands = getRiskBands();
  const widths = [40, ...bands.map(() => (CW - 40) / bands.length)];
  return (
    table(doc, y, {
      head: ['', ...bands.map((band) => bandLabel(band))],
      widths,
      align: ['left', ...bands.map(() => 'right')],
      body: [
        [
          L('figInherent', R.locale),
          ...bands.map((band) => String(stats.inherentCounts[band.id] || 0)),
        ],
        [
          L('figResidual', R.locale),
          ...bands.map((band) => String(stats.residualCounts[band.id] || 0)),
        ],
      ],
    }) + 3
  );
}

// ── Chapter: scope, method, limitations ─────────────────────────────────────

function drawScope4(doc, model, number) {
  const { locale } = R;
  R.chapter = 'ch-scope';
  let y = chapterHeading(doc, newContentPage(doc), {
    key: 'ch-scope',
    number,
    title: L('secScope', locale),
  });
  y = subHeading(doc, y, L('scopeSystem', locale), { key: 'scope-system', minAfter: 24 });
  const project = getState('project') || {};
  const certifications = [];
  if (project.iso27001) certifications.push('ISO 27001 (Information Security)');
  if (project.iso42001) certifications.push('ISO 42001 (AI Management System)');
  if (project.iso27701) certifications.push('ISO/IEC 27701:2025 (Privacy Information Management)');
  if (project.iec62443)
    certifications.push('ISA/IEC 62443 (Industrial Automation and Control Systems Security)');
  const rows = systemSectionRows(R.sys, certifications, model, locale);
  if (R.sys.appId) rows.push([L('metaSystemId', locale), R.sys.appId]);
  if (!rows.length) y = paragraph(doc, y, L('systemEmpty', locale), { color: MUTED, after: 0 });
  else
    y = table(doc, y, {
      body: rows.map(([label, value]) => [sanitizePdfText(label), sanitizePdfText(String(value))]),
      widths: [44, CW - 44],
      rowPad: 1.3,
      parse: (data) => {
        if (data.column.index === 0) data.cell.styles.textColor = MUTED;
      },
    });
  if (model.profile) {
    y = paragraph(
      doc,
      y + 3,
      L(
        'profileNote',
        locale,
        model.profile.profiles,
        model.profile.included,
        model.profile.optional,
      ),
      { size: 8, color: MUTED, after: 0 },
    );
  }
  y += 6;
  // Assessment model
  y = subHeading(doc, y, L('scopeModel', locale), { key: 'scope-model', minAfter: 30 });
  y = paragraph(doc, y, L('modelIntro', locale), { after: 2.5 });
  const riskModel = getActiveRiskModel();
  const formula = scoreFormulaExportText(riskModel, locale, { withRanges: true });
  if (formula) {
    const fl = wrapText(doc, L('matrixFormula', locale, formula), CW - 10, 9, 'bold');
    const fh = fl.length * 4.5 + 5;
    if (y + fh > BOTTOM) y = newContentPage(doc);
    doc.setFillColor(...SOFT);
    doc.rect(ML, y, CW, fh, 'F');
    logBox(doc, 'fill', ML, y, CW, fh);
    drawLines(doc, fl, ML + 5, y + 2.5, 9, 'bold', INK);
    y += fh + 3;
  }
  const ranges = bandRanges(riskModel) || [];
  const stats = model.stats;
  y = table(doc, y, {
    head: L('bandsCols', locale).split('|'),
    widths: [36, 38, 50, 50],
    align: ['left', 'left', 'right', 'right'],
    rowPad: 1.3,
    body: ranges.map((entry) => [
      '',
      entry.min === entry.max ? String(entry.max) : L('rangeWords', locale, entry.min, entry.max),
      String(stats.inherentCounts[entry.band?.id] || 0),
      String(stats.residualCounts[entry.band?.id] || 0),
    ]),
    onCell: (data) => {
      if (data.section === 'body' && data.column.index === 0) {
        const entry = ranges[data.row.index];
        cellTag(doc, data, bandLabel(entry.band), bandTag(entry.band?.id));
      }
    },
  });
  y += 6;
  // Information basis
  y = subHeading(doc, y, L('scopeBasis', locale), { key: 'scope-basis', minAfter: 12 });
  const parts = [L('basisSelf', locale, R.asOf, R.basisValue)];
  parts.push(
    L(
      'basisCounts',
      locale,
      R.catalogTotal,
      stats.relevantBy.catalog,
      stats.notRelevantBy.catalog,
      stats.openBy.catalog,
    ) +
      (R.customCount
        ? ` ${L(
            'basisCustom',
            locale,
            stats.relevantBy.custom,
            stats.notRelevantBy.custom,
            stats.openBy.custom,
          )}`
        : ''),
  );
  if (model.measures) parts.push(L('basisMeasures', locale, (model.measures.items || []).length));
  y = paragraph(doc, y, parts.join(' '), { after: 5 });
  // What the report does not state
  // Short list: heading, introduction and list stay together.
  const notItems = L('notStatedItems', locale)
    .split('|')
    .map((item) => wrapText(doc, item, CW - 6, 9));
  const notH =
    wrapText(doc, L('notStatedIntro', locale), CW, 9).length * 4.5 +
    1 +
    notItems.reduce((acc, lines) => acc + lines.length * 4.5 + 0.3, 0);
  y = subHeading(doc, y, L('scopeNotStated', locale), {
    key: 'scope-not',
    minAfter: Math.min(notH, 60),
  });
  y = paragraph(doc, y, L('notStatedIntro', locale), { after: 1 });
  L('notStatedItems', locale)
    .split('|')
    .forEach((item) => {
      const lines = wrapText(doc, item, CW - 6, 9);
      if (y + lines.length * 4.5 > BOTTOM) y = newContentPage(doc);
      doc.setFillColor(...MUTED);
      doc.circle(ML + 1.6, y + 2.25, 0.6, 'F');
      drawLines(doc, lines, ML + 5, y, 9, 'normal', INK);
      y += lines.length * 4.5 + 0.3;
    });
}

// ── Chapter: version comparison ──────────────────────────────────────────────

function drawCompare4(doc, cmp, number) {
  const { locale } = R;
  R.chapter = 'ch-compare';
  let y = chapterHeading(doc, newContentPage(doc), {
    key: 'ch-compare',
    number,
    title: L('cmpTitle', locale),
  });
  // The version is stated only once, even when the name already carries it
  const baselineLabel = cmp.baselineName.includes(cmp.baselineVersionPlain)
    ? cmp.baselineDateText
      ? `${cmp.baselineName}, ${cmp.baselineDateText}`
      : cmp.baselineName
    : `${cmp.baselineName} (${cmp.baselineVersion})`;
  // Both sides carry their role, and the current state its time of day: a
  // baseline exported on the same day with the same version label would
  // otherwise read exactly like the current state. (The baseline keeps its
  // date without a time, which is independent of the time zone.)
  y = paragraph(
    doc,
    y,
    L('cmpVs4', locale, `${cmp.currentName} (${R.versionLabel}, ${R.asOf})`, baselineLabel),
    { weight: 'bold', after: 1 },
  );
  y = paragraph(doc, y, L('cmpIntro', locale), { size: 8, color: MUTED, after: 2 });
  if (cmp.replacedCount) {
    y = paragraph(doc, y, sanitizePdfText(cmpReplacedText(cmp, locale)), { size: 8, after: 2 });
  }
  if (!cmp.rows.length) return paragraph(doc, y, L('cmpNone', locale), { size: 8, color: MUTED });
  y = paragraph(
    doc,
    y,
    [
      `${L('cmpWorse', locale)}: ${cmp.counts.worse}`,
      `${L('cmpBetter', locale)}: ${cmp.counts.better}`,
      `${L('cmpStatus', locale)}: ${cmp.counts.status}`,
      `${L('cmpValues', locale)}: ${cmp.counts.values}`,
      `${L('cmpAdded', locale)}: ${cmp.counts.added}`,
      `${L('cmpRemoved', locale)}: ${cmp.counts.removed}`,
    ].join(', '),
    { size: 8, color: MUTED, after: 2 },
  );
  const scoreText = (value) =>
    value === null || value === undefined || value === '' ? '' : fmtNum(value, locale);
  const sideText = (score, relevant, status) => {
    if (relevant === true && status && status !== 'assessed') return L('cmpPanelOpen', locale);
    return scoreText(score);
  };
  const panelStateLabel = (relevant, status) => {
    if (relevant !== true) return cmpStatusLabel(relevant, locale);
    if (status === 'assessed') return L('cmpPanelAssessed', locale);
    return L('cmpPanelOpen', locale);
  };
  const changeText = (row) => {
    if (row.deltaType === 'status') {
      const same = row.baselineRelevant === row.currentRelevant;
      const from = same
        ? panelStateLabel(row.baselineRelevant, row.baselineResidualStatus)
        : cmpStatusLabel(row.baselineRelevant, locale);
      const to = same
        ? panelStateLabel(row.currentRelevant, row.currentResidualStatus)
        : cmpStatusLabel(row.currentRelevant, locale);
      return L(same ? 'cmpResidualFromTo' : 'cmpFromTo', locale, from, to);
    }
    if (row.deltaType === 'values') {
      if (row.valueChange !== 'inherent') return tFor3(cmpValueChangeKey(row), locale);
      const side = (score, status) =>
        status === 'assessed' && score !== null
          ? scoreText(score)
          : panelStateLabel(true, status || 'unassessed');
      return L(
        'cmpInherentFromTo',
        locale,
        side(row.baselineInherent, row.baselineInherentStatus),
        side(row.currentInherent, row.currentInherentStatus),
      );
    }
    return (
      {
        worse: L('cmpWorse', locale),
        better: L('cmpBetter', locale),
        added: L('cmpAdded', locale),
        removed: L('cmpRemoved', locale),
      }[row.deltaType] || ''
    );
  };
  const cardIds = new Set(R.ranked.map((record) => String(record.id)));
  return (
    table(doc, y, {
      head: [
        L('colNo', locale),
        L('colThreat', locale),
        L('cmpColBaseline', locale),
        L('cmpColCurrent', locale),
        L('cmpColDelta', locale),
        L('cmpColChange', locale),
      ],
      widths: [12, 62, 20, 20, 22, 38],
      align: ['left', 'left', 'right', 'right', 'right', 'left'],
      body: cmp.rows.map((row) => [
        `#${row.id || '-'}`,
        sanitizePdfText(row.name),
        sideText(row.baselineScore, row.baselineRelevant, row.baselineResidualStatus),
        sideText(row.currentScore, row.currentRelevant, row.currentResidualStatus),
        row.delta === null
          ? ''
          : `${row.delta > 0 ? '+' : row.delta < 0 ? MINUS : ''}${fmtNum(Math.abs(row.delta), locale)}`,
        sanitizePdfText(changeText(row)),
      ]),
      parse: (data) => {
        if (data.section !== 'body') return;
        const row = cmp.rows[data.row.index];
        if (data.column.index === 0)
          data.cell.styles.textColor = row.hasCard && cardIds.has(String(row.id)) ? R.accent : MUTED;
      },
      onCell: (data) => {
        if (data.section !== 'body' || data.column.index !== 0) return;
        const row = cmp.rows[data.row.index];
        if (row.hasCard && cardIds.has(String(row.id)))
          linkLater(
            doc,
            data.cell.x,
            data.cell.y,
            data.cell.width,
            data.cell.height,
            `card:${row.id}`,
            { type: 'nav', a: 'ch-compare', b: `card:${row.id}` },
          );
      },
    }) + 4
  );
}

// ── Chapter: risk register ───────────────────────────────────────────────────

function drawRegister4(doc, model, number) {
  const { locale } = R;
  R.chapter = 'ch-register';
  let y = chapterHeading(doc, sectionStart(doc), {
    key: 'ch-register',
    number,
    title: L('secRegister', locale),
  });
  const rows = R.ranked;
  if (!rows.length) return paragraph(doc, y, L('registerEmpty', locale), { color: MUTED });
  const withMeasures = Boolean(model.measures);
  y = paragraph(doc, y, L(withMeasures ? 'regIntro' : 'regIntroPlain', locale, rows.length), {
    after: 3,
  });
  const idW = withMeasures ? measureIdWidth(doc) : 0;
  // Assessment columns as wide as the widest tag (tags never shortened)
  const tagW = Math.max(
    22,
    ...rows.flatMap((record) =>
      ['inherent', 'residual'].map(
        (kind) => tagWidth(doc, panelTagLabel(record[kind], kind)) + 3.4,
      ),
    ),
  );
  const extra = 2 * (tagW - 22);
  const widths = withMeasures
    ? [10, 109 - idW - extra, tagW, tagW, idW, 11]
    : [10, 109 - extra, tagW, tagW, 11];
  const head = L('regCols', locale)
    .split('|')
    .filter((_, i) => withMeasures || i !== 4);
  const titleW = widths[1] - 3.2;
  const titleLines = rows.map((record) =>
    wrapText(
      doc,
      record.custom ? `${record.name} (${L('customBadge', locale)})` : record.name,
      titleW,
      8,
    ),
  );
  const groupText = rows.map((record) => fitLine(doc, record.groupLabel || '', titleW));
  const inline = rows.map((record, i) => {
    if (!groupText[i]) return 0;
    font(doc, 8, 'normal');
    const last = titleLines[i][titleLines[i].length - 1];
    const off = doc.getTextWidth(last) + 3;
    return off + doc.getTextWidth(groupText[i]) <= titleW * 0.98 ? off : null;
  });
  const measureIds = rows.map((record) =>
    (R.measuresByThreat.get(String(record.id)) || []).map((measure) => measure.id),
  );
  // Lines per ID in the column (long IDs break at hyphens)
  const measureIdLines = measureIds.map((ids) =>
    ids.map((id) => (withMeasures ? wrapHyphen(doc, id, idW - 3.2, 8) : [])),
  );
  doc.setLineHeightFactor(1.22);
  const detailCol = withMeasures ? 5 : 4;
  y = table(doc, y, {
    head,
    widths,
    align: withMeasures
      ? ['left', 'left', 'left', 'left', 'left', 'right']
      : ['left', 'left', 'left', 'left', 'right'],
    rowPad: 0.95,
    body: rows.map((record, i) => {
      const lines = titleLines[i].length + (inline[i] === null ? 1 : 0);
      const row = [`#${record.id}`, Array(lines).fill(' ').join('\n'), '', ''];
      if (withMeasures)
        row.push(
          Array(
            Math.max(
              1,
              measureIdLines[i].reduce((acc, l) => acc + l.length, 0),
            ),
          )
            .fill(' ')
            .join('\n'),
        );
      row.push('');
      return row;
    }),
    parse: (data) => {
      if (data.section === 'body' && data.column.index === 0) data.cell.styles.textColor = MUTED;
    },
    onCell: (data) => {
      if (data.section !== 'body') return;
      const i = data.row.index;
      const record = rows[i];
      const c = data.column.index;
      const x = data.cell.x + 1.6;
      if (c === 0) setAnchor(doc, `reg:${record.id}`, data.cell.y);
      if (c === 1) {
        font(doc, 8, 'normal', INK);
        titleLines[i].forEach((line, k) => doc.text(line, x, cellBase(data, k)));
        if (groupText[i]) {
          font(doc, 8, 'normal', MUTED);
          if (inline[i] === null) doc.text(groupText[i], x, cellBase(data, titleLines[i].length));
          else doc.text(groupText[i], x + inline[i], cellBase(data, titleLines[i].length - 1));
        }
      }
      if (c === 2)
        cellTag(
          doc,
          data,
          panelTagLabel(record.inherent, 'inherent'),
          panelTagStyle(record.inherent),
        );
      if (c === 3)
        cellTag(
          doc,
          data,
          panelTagLabel(record.residual, 'residual'),
          panelTagStyle(record.residual),
        );
      if (withMeasures && c === 4) {
        let k = 0;
        measureIds[i].forEach((id, n) => {
          measureIdLines[i][n].forEach((text, part) => {
            font(doc, 8, 'normal', R.accent);
            const base = cellBase(data, k);
            doc.text(text, x, base);
            // One pair per ID; follow-up lines of the same ID link without a pair.
            linkLater(
              doc,
              x,
              base - 2.8,
              doc.getTextWidth(text),
              3.6,
              `msr:${id}`,
              part === 0
                ? { type: 'r2m', a: `t:${record.id}`, b: `m:${id}`, from: 'register' }
                : undefined,
            );
            k += 1;
          });
        });
      }
      if (c === detailCol) {
        const cell = data.cell;
        const base = cellBase(data, 0);
        drawLater(doc, `card:${record.id}`, (page) => {
          font(doc, 8, 'normal', R.accent);
          doc.text(L('pageShort', locale, page), cell.x + cell.width - 1.6, base, {
            align: 'right',
          });
        });
        linkLater(doc, cell.x, cell.y, cell.width, cell.height, `card:${record.id}`, {
          type: 'reg2card',
          a: `t:${record.id}`,
          b: `card:${record.id}`,
        });
      }
    },
  });
  doc.setLineHeightFactor(1.15);
  return y;
}

// ── Chapter: threat assessments (cards for all relevant ones) ───────────────

function normSummary(record) {
  const counts = new Map();
  record.mappings.forEach((mapping) =>
    counts.set(mapping.framework, (counts.get(mapping.framework) || 0) + 1),
  );
  return [...counts.entries()]
    .sort((a, b) => frameworkRank(a[0]) - frameworkRank(b[0]) || a[0].localeCompare(b[0]))
    .map(([framework, n]) => `${framework} (${n})`)
    .join(', ');
}

function buildCardBlocks4(doc, record, model) {
  const { locale } = R;
  const W = CW - 2 * CARD_PAD;
  const blocks = [];
  const pill = panelTagLabel(record.residual, 'residual');
  const pillText =
    record.residual?.status === 'assessed' && record.residual.band
      ? L('residualPill4', locale, pill)
      : pill;
  const pillW = tagWidth(doc, sanitizePdfText(pillText));
  font(doc, 10.5, 'bold');
  const idW = doc.getTextWidth(`#${record.id}`) + 2.5;
  const nameText = record.custom ? `${record.name} (${L('customBadge', locale)})` : record.name;
  const titleLines = wrapText(doc, nameText, W - pillW - idW - 4, 10.5, 'bold');
  const meta = [record.groupLabel ? `${L('factGroup', locale)}: ${record.groupLabel}` : '']
    .filter(Boolean)
    .join('');
  const metaLines = meta ? wrapText(doc, meta, W, 8) : [];
  const headH = titleLines.length * 5.2 + (metaLines.length ? 1.2 + metaLines.length * 4 : 0) + 2.2;
  blocks.push({
    kind: 'header',
    h: headH,
    draw: (x, y) => {
      doc.setFillColor(...SOFT);
      doc.rect(x - CARD_PAD, y - CARD_PAD, CW, headH + CARD_PAD + 0.8, 'F');
      logBox(doc, 'fill', x - CARD_PAD, y - CARD_PAD, CW, headH + CARD_PAD + 0.8);
      font(doc, 10.5, 'bold', MUTED);
      doc.text(`#${record.id}`, x, y + 5.2 * 0.74);
      drawLines(doc, titleLines, x + idW, y, 10.5, 'bold', INK, 5.2);
      logBox(doc, 'text', x + idW, y, W - pillW - idW - 4, titleLines.length * 5.2);
      drawTag(doc, x + W - pillW, y + 0.2, pillText, panelTagStyle(record.residual));
      if (metaLines.length)
        drawLines(doc, metaLines, x, y + titleLines.length * 5.2 + 1.2, 8, 'normal', MUTED);
    },
  });
  const para = (label, text, size) => {
    const lines = wrapText(doc, text, W, size);
    return {
      kind: 'para',
      label,
      lines,
      size,
      lh: lead(size),
      h: 4.8 + lines.length * lead(size),
      split: true,
    };
  };
  if (record.summary) blocks.push(para(L('cardSummary', locale), record.summary, 8));
  if (record.impact) blocks.push(para(L('impactLabel', locale), record.impact, 8));
  // Assessment, inherent and residual, with derivation (never split)
  const riskModel = getActiveRiskModel();
  const axes = scoringAxes(riskModel) || [];
  // Column width follows the axis label, so it fits unbroken.
  const available = W - 22 - 22 - 26;
  font(doc, 8, 'bold');
  const wanted = axes.map((axis) =>
    Math.max(16, doc.getTextWidth(sanitizePdfText(axisExportLabel(axis, locale))) + 4),
  );
  const totalWanted = wanted.reduce((acc, w) => acc + w, 0);
  const scale = totalWanted > available ? available / totalWanted : 1;
  const cols = [22, ...wanted.map((w) => w * scale), 22];
  const levelX = cols.reduce((acc, w) => acc + w, 0);
  const rowH = 5.4;
  const panels = [
    [L('figInherent', locale), record.inherent, 'inherent'],
    [L('figResidual', locale), record.residual, 'residual'],
  ];
  const delta =
    record.inherent?.status === 'assessed' &&
    record.residual?.status === 'assessed' &&
    Number.isFinite(record.inherent.score) &&
    Number.isFinite(record.residual.score)
      ? record.residual.score - record.inherent.score
      : null;
  // Singular for one point ("Absenkung um 1 Punkt", "Reduced by 1 point")
  const deltaKey = (base, n) => (n === 1 ? `${base}One` : base);
  const deltaText =
    delta === null
      ? ''
      : delta < 0
        ? L(deltaKey('cardDeltaDown', -delta), locale, -delta)
        : delta > 0
          ? L(deltaKey('cardDeltaUp', delta), locale, delta)
          : L('cardDeltaSame', locale);
  const headerLabels = [
    '',
    ...axes.map((axis) => axisExportLabel(axis, locale)),
    L('colScore', locale),
  ];
  const headerLines = headerLabels.map((label, i) =>
    i === 0
      ? []
      : clampLines(
          doc,
          wrapText(doc, label, cols[i] - 2.5, 8, 'bold'),
          2,
          cols[i] - 2.5,
          8,
          'bold',
        ),
  );
  const ratingHeadH = Math.max(1, ...headerLines.map((lines) => lines.length)) * 3.6 + 1.8;
  const ratingH = 4.8 + ratingHeadH + rowH * 2 + (deltaText ? 5.4 : 1);
  blocks.push({
    kind: 'rating',
    h: ratingH,
    draw: (x, y) => {
      drawLines(doc, [L('cardRating', locale)], x, y, 8, 'bold', MUTED);
      let yy = y + 4.8;
      let cx = x;
      headerLines.forEach((lines, i) => {
        if (i === 0) {
          cx += cols[i];
          return;
        }
        font(doc, 8, 'bold', MUTED);
        lines.forEach((line, k) =>
          doc.text(fitLine(doc, line, cols[i] - 2.5), cx + cols[i] - 2, yy + 2.9 + k * 3.6, {
            align: 'right',
          }),
        );
        logBox(doc, 'cell', cx, yy, cols[i], ratingHeadH);
        cx += cols[i];
      });
      font(doc, 8, 'bold', MUTED);
      doc.text(L('colLevel', locale), x + levelX + 1, yy + 2.9);
      hairline(doc, x, yy + ratingHeadH, x + W, INK, 0.3);
      yy += ratingHeadH - rowH;
      panels.forEach(([label, panel, kind]) => {
        yy += rowH;
        cx = x;
        font(doc, 8, 'bold', INK);
        doc.text(sanitizePdfText(label), cx, yy + 3.8);
        cx += cols[0];
        if (panel?.status === 'assessed') {
          axes.forEach((axis, i) => {
            const value = panel.values?.[axis.key];
            font(doc, 8, 'normal', INK);
            doc.text(
              value === null || value === undefined ? '-' : String(value),
              cx + cols[i + 1] - 2,
              yy + 3.8,
              { align: 'right' },
            );
            cx += cols[i + 1];
          });
          font(doc, 8, 'bold', INK);
          doc.text(
            panel.score === null ? '' : String(panel.score),
            cx + cols[cols.length - 1] - 2,
            yy + 3.8,
            { align: 'right' },
          );
          if (panel.band)
            drawTag(doc, x + levelX + 1, yy + 0.5, bandLabel(panel.band), bandTag(panel.band.id));
        } else {
          // The status text starts after the row label, which can be wider than the first column.
          const statusX = Math.max(cx, x + doc.getTextWidth(sanitizePdfText(label)) + 3);
          font(doc, 8, 'normal', MUTED);
          doc.text(fitLine(doc, panelStatusLong(panel, kind), x + W - statusX), statusX, yy + 3.8);
        }
        hairline(doc, x, yy + rowH, x + W, HAIR, 0.2);
      });
      if (deltaText) {
        font(doc, 8, 'normal', MUTED);
        doc.text(deltaText, x + levelX - 2, yy + rowH + 4, { align: 'right' });
      }
    },
  });
  const plausibility = cardPlausibilityText(record, locale);
  if (plausibility) {
    const lines = wrapText(doc, plausibility, W - 4, 8);
    const ph = lines.length * 4 + 3;
    blocks.push({
      kind: 'note',
      h: ph,
      draw: (x, y) => {
        doc.setFillColor(...TAG_STATE.warn.fill);
        doc.rect(x, y, W, ph, 'F');
        logBox(doc, 'fill', x, y, W, ph);
        drawLines(doc, lines, x + 2, y + 1.5, 8, 'normal', TAG_STATE.warn.text);
      },
    });
  }
  if (record.justification)
    blocks.push(para(L('justificationLabel', locale), record.justification, 9));
  // Planned measures from the assessment (step 2) or catalogue recommendations
  const mits = cardMitigations(record, locale);
  if (mits.items.length) {
    const lines = mits.items.map((item) => wrapText(doc, item, W - 5, 9));
    blocks.push({
      kind: 'list',
      label: mits.label,
      items: lines,
      h: 4.8 + lines.reduce((acc, l) => acc + l.length * 4.5 + 0.6, 0),
      draw: (x, y) => {
        let yy =
          drawLines(
            doc,
            clampLines(doc, wrapText(doc, mits.label, W, 8, 'bold'), 2, W, 8, 'bold'),
            x,
            y,
            8,
            'bold',
            MUTED,
          ) + 0.8;
        lines.forEach((l) => {
          doc.setFillColor(...MUTED);
          doc.circle(x + 1.3, yy + 2.25, 0.55, 'F');
          drawLines(doc, l, x + 4, yy, 9, 'normal', INK);
          yy += l.length * 4.5 + 0.6;
        });
      },
    });
  } else {
    blocks.push({
      kind: 'list-empty',
      h: 4.8 + 4.5,
      draw: (x, y) => {
        drawLines(doc, [L('plannedLabel', locale)], x, y, 8, 'bold', MUTED);
        drawLines(doc, [L('noMitigations', locale)], x, y + 4.8, 9, 'normal', MUTED);
      },
    });
  }
  // Measures from the register (only when the model carries the register)
  if (model.measures) {
    const linked = R.measuresByThreat.get(String(record.id)) || [];
    const idCol = measureIdWidth(doc, 'bold') + 1;
    const statusCol = 32;
    const linkCol = 31;
    const titleW = W - idCol - statusCol - linkCol - 3;
    if (linked.length) {
      linked.forEach((measure, k) => {
        // The card refers to the register, which carries the full title.
        // Overlong titles end here visibly shortened after three lines.
        const tl = clampLines(
          doc,
          wrapText(
            doc,
            localizedMeasureTitle(measure, locale) || L('measureUntitled', locale),
            titleW,
            9,
          ),
          3,
          titleW,
          9,
        );
        const idLines = wrapHyphen(doc, measure.id || '', idCol - 1.5, 8, 'bold');
        const labelH = k === 0 ? 4.8 : 0;
        const rh = Math.max(tl.length * 4.5, idLines.length * 4.5, 5) + 1;
        blocks.push({
          kind: 'measure',
          h: labelH + rh,
          draw: (x, y) => {
            let yy = y;
            if (k === 0)
              yy = drawLines(doc, [L('cardMeasures', locale)], x, y, 8, 'bold', MUTED) + 0.8;
            font(doc, 8, 'bold', INK);
            idLines.forEach((line, li) => doc.text(line, x, yy + 4.5 * 0.74 + li * 4.5));
            drawLines(doc, tl, x + idCol, yy, 9, 'normal', INK);
            logBox(doc, 'cell', x + idCol, yy, titleW, tl.length * 4.5);
            drawTag(
              doc,
              x + idCol + titleW + 3,
              yy + 4.5 * 0.74 - 3.3,
              measureStatusLabel(measure.status),
              TAG_STATE[MEASURE_STATUS_KIND[measure.status] || 'neutral'],
            );
            const lw = inlineLink(
              doc,
              L('cardToRegister', locale),
              x + W,
              yy + 4.5 * 0.74,
              `msr:${measure.id}`,
              {
                align: 'right',
                pair: { type: 'r2m', a: `t:${record.id}`, b: `m:${measure.id}`, from: 'card' },
              },
            );
            arrowRight(doc, x + W - lw - 4.6, yy + 2.3, 3.2, R.accent);
          },
        });
      });
    } else {
      blocks.push({
        kind: 'measure-empty',
        h: 4.8 + 4.5,
        draw: (x, y) => {
          drawLines(doc, [L('cardMeasures', locale)], x, y, 8, 'bold', MUTED);
          drawLines(doc, [L('cardNoRegisterMeasure', locale)], x, y + 4.8, 9, 'normal', MUTED);
        },
      });
    }
  }
  // Compact standards reference and return links
  const hasNorms = record.mappings.length > 0 && R.normAppendixKey;
  const nl = hasNorms ? wrapText(doc, normSummary(record), W, 8) : [];
  const shown = clampLines(doc, nl, 2, W, 8);
  blocks.push({
    kind: 'footer',
    h: (hasNorms ? 4.8 + shown.length * 4 + 1.2 : 0) + 4,
    draw: (x, y) => {
      let yy = y;
      if (hasNorms) {
        drawLines(doc, [L('cardNorms', locale)], x, y, 8, 'bold', MUTED);
        yy = drawLines(doc, shown, x, y + 4.8, 8, 'normal', INK) + 1.2;
        logBox(doc, 'text', x, y + 4.8, W, shown.length * 4, { contain: false });
      }
      const base = yy + 4 * 0.74;
      if (hasNorms) {
        arrowRight(doc, x, yy + 2, 3.2, R.accent);
        inlineLink(
          doc,
          L('cardNormsMore', locale, record.mappings.length, R.normAppendixLetter),
          x + 4.6,
          base,
          R.normAppendixKey,
          {
            pair: { type: 'r2n', a: `t:${record.id}`, b: R.normAppendixKey },
          },
        );
      }
      const w1 = inlineLink(doc, L('backToToc', locale), x + W, base, 'toc', {
        align: 'right',
        pair: { type: 'back', a: `card:${record.id}`, b: 'toc' },
      });
      arrowUp(doc, x + W - w1 - 2.6, base + 0.4, 3, R.accent);
      inlineLink(doc, L('cardToRiskRegister', locale), x + W - w1 - 8, base, `reg:${record.id}`, {
        align: 'right',
        pair: { type: 'card2reg', a: `card:${record.id}`, b: `t:${record.id}` },
      });
    },
  });
  return blocks;
}

function drawCard4(doc, record, model, y) {
  const { locale } = R;
  const blocks = buildCardBlocks4(doc, record, model);
  const x = ML + CARD_PAD;
  const limit = BOTTOM - CARD_PAD;
  const second = blocks[1];
  const minStart =
    CARD_PAD +
    blocks[0].h +
    CARD_GAP +
    (second?.split ? 4.8 + 3 * second.lh : second?.h || 0) +
    CARD_PAD;
  if (y + minStart > BOTTOM) y = newContentPage(doc);
  let segTop = y;
  setAnchor(doc, `card:${record.id}`, y);
  R.heads.push({
    key: `card:${record.id}`,
    level: 2,
    card: true,
    title: sanitizePdfText(`#${record.id} ${record.name}`),
    outline: sanitizePdfText(`#${record.id} ${record.name}`),
    page: doc.getCurrentPageInfo().pageNumber,
    y,
    parent: 'ch-cards',
  });
  let cy = y + CARD_PAD;
  const closeSeg = (bottom) => {
    doc.setDrawColor(...HAIR);
    doc.setLineWidth(0.3);
    doc.rect(ML, segTop, CW, bottom - segTop, 'S');
    logBox(doc, 'card', ML, segTop, CW, bottom - segTop, { contain: false, card: record.id });
  };
  const openCont = () => {
    segTop = newContentPage(doc);
    doc.setFillColor(...SOFT);
    doc.rect(ML, segTop, CW, 7.5, 'F');
    logBox(doc, 'fill', ML, segTop, CW, 7.5);
    font(doc, 8, 'bold', MUTED);
    doc.text(
      fitLine(
        doc,
        `#${record.id} ${record.name}, ${L('cardContinued', locale)}`,
        CW - 2 * CARD_PAD,
      ),
      x,
      segTop + 4.9,
    );
    cy = segTop + 7.5 + CARD_GAP;
  };
  const drawPara = (block, lines, withLabel) => {
    let yy = cy;
    if (withLabel)
      yy = drawLines(doc, [sanitizePdfText(block.label)], x, cy, 8, 'bold', MUTED) + 0.8;
    drawLines(doc, lines, x, yy, block.size, 'normal', INK, block.lh);
    logBox(doc, 'text', x, yy, CW - 2 * CARD_PAD, lines.length * block.lh, { contain: false });
    return yy + lines.length * block.lh;
  };
  blocks.forEach((block, i) => {
    const after = i < blocks.length - 1 ? CARD_GAP : 0;
    if (cy + block.h > limit) {
      if (block.split) {
        let rest = block.lines;
        let first = true;
        while (cy + (first ? 4.8 : 0) + rest.length * block.lh > limit) {
          const fit = Math.floor((limit - cy - (first ? 4.8 : 0)) / block.lh);
          const take = Math.min(fit, rest.length - 2);
          if (take >= (first ? 3 : 2)) {
            const end = drawPara(block, rest.slice(0, take), first);
            rest = rest.slice(take);
            first = false;
            closeSeg(end + CARD_PAD);
          } else {
            closeSeg(cy - CARD_GAP + CARD_PAD);
          }
          openCont();
        }
        cy = drawPara(block, rest, first) + after;
        return;
      }
      closeSeg(cy - CARD_GAP + CARD_PAD);
      openCont();
    }
    if (block.split) cy = drawPara(block, block.lines, true) + after;
    else {
      block.draw(x, cy);
      cy += block.h + after;
    }
  });
  closeSeg(cy + CARD_PAD);
  return cy + CARD_PAD + 6;
}

/** Total height of a card (test seam; page breaks count the blocks). */
function measureCard(doc, record, locale) {
  void locale;
  const blocks = buildCardBlocks4(doc, record, R?.model || { measures: null });
  return (
    CARD_PAD * 2 + blocks.reduce((acc, block) => acc + block.h, 0) + CARD_GAP * (blocks.length - 1)
  );
}

function drawCards4(doc, model, number) {
  const { locale } = R;
  R.chapter = 'ch-cards';
  let y = chapterHeading(doc, newContentPage(doc), {
    key: 'ch-cards',
    number,
    title: L('secThreats', locale),
  });
  if (!R.ranked.length) return paragraph(doc, y, L('cardsEmpty', locale), { color: MUTED });
  y = paragraph(doc, y, L('threatsIntro', locale), { after: 4 });
  R.ranked.forEach((record) => {
    y = drawCard4(doc, record, model, y);
  });
  return y;
}

// ── Chapter: measure register ────────────────────────────────────────────────

/** Measure register: shared register with back references to the threats. */
function drawMeasures4(doc, model, number) {
  const { locale } = R;
  R.chapter = 'ch-measures';
  let y = chapterHeading(doc, sectionStart(doc), {
    key: 'ch-measures',
    number,
    title: L('secMeasures', locale),
  });
  y = paragraph(doc, y, sanitizePdfText(tFor3('pdf.v3.measures.intro.threat', locale)), {
    size: 8,
    color: MUTED,
    after: 2,
  });
  y = drawMeasureRegisterBody(doc, y, {
    locale,
    projection: model.measures,
    module: 'threat',
    accent: R.accent,
    refs: {
      label: L('msrColThreat', locale),
      of: (measure) =>
        (R.threatsByMeasure.get(String(measure.id)) || []).map((threatId) => ({
          text: `#${threatId}`,
          key: R.cardIds.has(String(threatId)) ? `card:${threatId}` : `reg:${threatId}`,
          pair: { type: 'm2r', a: `m:${measure.id}`, b: `t:${threatId}` },
        })),
    },
  });
  if (!model.unlinkedMeasures?.items?.length) return y;
  y = subHeading(doc, y + 3, sanitizePdfText(tFor3('export.measures.unlinked', locale)), {
    key: 'measures-unlinked',
    minAfter: 44,
  });
  y = paragraph(doc, y, sanitizePdfText(tFor3('export.measures.unlinkedIntro', locale)), {
    size: 8,
    color: MUTED,
    after: 2,
  });
  return drawMeasureRegisterBody(doc, y, {
    locale,
    projection: model.unlinkedMeasures,
    accent: R.accent,
  });
}

// ── Annexes ──────────────────────────────────────────────────────────────────

function drawNotRelevant4(doc, model, letter) {
  const { locale } = R;
  R.chapter = 'app-notrelevant';
  let y = chapterHeading(doc, sectionStart(doc), {
    key: 'app-notrelevant',
    number: letter,
    title: L('secNotRelevant', locale),
    appendix: true,
  });
  const rows = model.stats.notRelevant;
  return table(doc, y, {
    head: [L('colNo', locale), L('colThreat', locale), L('colJustification', locale)],
    widths: [12, 58, CW - 70],
    body: rows.map((record) => [
      `#${record.id}`,
      sanitizePdfText(record.custom ? `${record.name} (${L('customBadge', locale)})` : record.name),
      sanitizePdfText(
        record.nonRelevanceJustification || record.justification || L('noJustification', locale),
      ),
    ]),
    parse: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index === 0) data.cell.styles.textColor = MUTED;
      if (data.column.index === 2) data.cell.styles.textColor = MUTED;
    },
  });
}

function drawOpen4(doc, model, letter) {
  const { locale } = R;
  R.chapter = 'app-open';
  let y = chapterHeading(doc, sectionStart(doc), {
    key: 'app-open',
    number: letter,
    title: L('secOpen', locale),
    appendix: true,
  });
  y = paragraph(doc, y, L('openIntro', locale), { size: 8, color: MUTED, after: 2 });
  return table(doc, y, {
    head: [L('colNo', locale), L('colThreat', locale)],
    widths: [12, CW - 12],
    body: model.stats.open.map((record) => [`#${record.id}`, sanitizePdfText(record.name)]),
    parse: (data) => {
      if (data.section === 'body' && data.column.index === 0) data.cell.styles.textColor = MUTED;
    },
  });
}

/** Standards reference: framework and version once per group, identifiers with threat numbers. */
function drawNorms4(doc, model, letter) {
  const { locale } = R;
  R.chapter = R.normAppendixKey;
  let y = chapterHeading(doc, sectionStart(doc), {
    key: R.normAppendixKey,
    number: letter,
    title: L('secNorms', locale),
    appendix: true,
  });
  y = paragraph(doc, y, L('normIntro', locale, R.basisValue), { size: 8, color: MUTED, after: 4 });
  const groups = new Map();
  model.stats.relevant.forEach((record) =>
    record.mappings.forEach((mapping) => {
      const key = `${mapping.framework}|${mapping.frameworkVersion}|${mapping.publicationLabel || ''}`;
      if (!groups.has(key)) {
        groups.set(key, {
          framework: mapping.framework,
          version: localizedReferenceVersion(mapping, locale),
          publication: mapping.publicationLabel || '',
          // Source document (full title of the publication), so no information is lost
          sourceTitle: referenceEvidencePublicationTitle(mapping, locale),
          url: R.referenceUrls.get(`${mapping.framework}|${mapping.frameworkVersion}`) || '',
          items: new Map(),
        });
      }
      const group = groups.get(key);
      const id = referenceEvidenceDisplayIdentifier(mapping);
      if (!group.items.has(id)) group.items.set(id, new Set());
      group.items.get(id).add(Number(record.id));
    }),
  );
  const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
  const sorted = [...groups.values()].sort(
    (a, b) =>
      frameworkRank(a.framework) - frameworkRank(b.framework) ||
      natural(a.framework, b.framework) ||
      natural(a.version, b.version),
  );
  const columns = 3;
  const cgap = 5;
  const cellW = (CW - (columns - 1) * cgap) / columns;
  const rowH = 4.3;
  sorted.forEach((group) => {
    const name = sanitizePdfText(group.framework);
    font(doc, 9, 'bold');
    const nameW = Math.min(doc.getTextWidth(name), CW - 70);
    const nameLines = wrapText(doc, name, CW - 70, 9, 'bold');
    const sourceTitle =
      group.sourceTitle &&
      group.sourceTitle !== group.publication &&
      group.sourceTitle !== group.framework
        ? group.sourceTitle
        : '';
    const meta = [group.publication, sourceTitle, group.version].filter(Boolean).join(', ');
    const sourceLabel = L('normSource', locale);
    font(doc, 8, 'normal');
    const sourceW = group.url ? doc.getTextWidth(sourceLabel) + 5 : 0;
    const metaX = nameLines.length > 1 ? ML : ML + nameW + 3;
    const metaW = XR - sourceW - 4 - metaX;
    const metaLines = meta ? wrapText(doc, meta, metaW, 8) : [];
    const headH =
      Math.max(
        nameLines.length * 4.5,
        (nameLines.length > 1 ? nameLines.length * 4.5 : 0) + metaLines.length * 4,
      ) + 1.6;
    const placed = [];
    let row = 0;
    let col = 0;
    [...group.items.entries()]
      .sort((a, b) => natural(a[0], b[0]))
      .forEach(([id, set]) => {
        const idText = sanitizePdfText(id);
        const refs = [...set].sort((a, b) => a - b);
        font(doc, 8, 'normal');
        const w =
          doc.getTextWidth(idText) +
          2 +
          refs.reduce((acc, n) => acc + doc.getTextWidth(`#${n}`) + 1.6, 0);
        let span = 1;
        while (span < columns && span * cellW + (span - 1) * cgap < w + 2) span += 1;
        if (col + span > columns) {
          row += 1;
          col = 0;
        }
        // Lines inside the cell: identifier, then the references; whatever does not
        // fit the width wraps (never beyond the type area).
        const spanW = span * cellW + (span - 1) * cgap;
        const idShown = doc.getTextWidth(idText) > spanW ? fitLine(doc, idText, spanW) : idText;
        const lines = [[{ text: idShown, x: 0 }]];
        let lx = doc.getTextWidth(idShown) + 2;
        refs.forEach((n) => {
          const tw = doc.getTextWidth(`#${n}`);
          if (lx > 0 && lx + tw > spanW) {
            lines.push([]);
            lx = 0;
          }
          lines[lines.length - 1].push({ ref: n, x: lx });
          lx += tw + 1.6;
        });
        placed.push({ row, col, span, spanW, lines });
        col += span;
      });
    const rowLines = new Map();
    placed.forEach((item) =>
      rowLines.set(item.row, Math.max(rowLines.get(item.row) || 1, item.lines.length)),
    );
    let pageTop = false;
    if (y + headH + rowH * Math.min(2, row + 1) + 3 > BOTTOM) {
      y = newContentPage(doc);
      pageTop = true;
    }
    // Separator line only between groups, never at the top of a page
    if (!pageTop) hairline(doc, ML, y, XR, HAIR, 0.25);
    const y0 = y + 1.6;
    drawLines(doc, nameLines, ML, y0, 9, 'bold', INK);
    if (metaLines.length) {
      const metaTop = nameLines.length > 1 ? y0 + nameLines.length * 4.5 : y0 + 0.45;
      drawLines(doc, metaLines, metaX, metaTop, 8, 'normal', MUTED);
    }
    if (group.url) {
      externalIcon(doc, XR - sourceW + 0.4, y0 + 3.3, R.accent);
      inlineLink(doc, sourceLabel, XR, y0 + 3.3, null, { align: 'right', url: group.url });
    }
    y = y0 + headH;
    let rowTop = y;
    let lastRow = -1;
    let lastH = rowH;
    placed.forEach((item) => {
      if (item.row !== lastRow) {
        if (lastRow >= 0) rowTop += lastH;
        lastH = rowLines.get(item.row) * rowH;
        if (rowTop + lastH > BOTTOM) {
          rowTop = newContentPage(doc);
          drawLines(
            doc,
            [fitLine(doc, `${name}, ${L('cardContinued', locale)}`, CW)],
            ML,
            rowTop + 1.6,
            9,
            'bold',
            INK,
          );
          rowTop += 1.6 + 4.5 + 1.6;
        }
        lastRow = item.row;
      }
      const cx = ML + item.col * (cellW + cgap);
      logBox(doc, 'cell', cx, rowTop, item.spanW, item.lines.length * rowH);
      item.lines.forEach((line, li) => {
        const base = rowTop + li * rowH + rowH * 0.72;
        line.forEach((token) => {
          if (token.text) {
            font(doc, 8, 'normal', INK);
            doc.text(token.text, cx + token.x, base);
            return;
          }
          const label = `#${token.ref}`;
          if (R.cardIds.has(String(token.ref)))
            inlineLink(doc, label, cx + token.x, base, `card:${token.ref}`, {
              pair: { type: 'n2r', a: R.normAppendixKey, b: `t:${token.ref}` },
            });
          else {
            font(doc, 8, 'normal', MUTED);
            doc.text(label, cx + token.x, base);
          }
        });
      });
    });
    y = rowTop + lastH + 2.4;
  });
  return y;
}

/** Approval and statement (shared building block, fillable fields). */
function drawApproval4(doc, letter) {
  const { locale } = R;
  R.chapter = 'app-approval';
  const y = chapterHeading(doc, newContentPage(doc), {
    key: 'app-approval',
    number: letter,
    title: L('secApproval', locale),
    appendix: true,
  });
  return drawApprovalBody(doc, y, { locale, variant: 'residual' });
}

/** Document information and integrity (shared building block). */
function drawDocInfo4(doc, model, letter, context) {
  const { locale } = R;
  const { provenance, profile } = model;
  R.chapter = 'app-docinfo';
  const y = chapterHeading(doc, newContentPage(doc), {
    key: 'app-docinfo',
    number: letter,
    title: L('secDocInfo', locale),
    appendix: true,
  });
  const profileText = profile?.profiles
    ? `${profile.profiles} (${profile.included} + ${profile.optional})`
    : model.systemProfile
      ? L('docInfoSystemProfile', locale)
      : '';
  const rows = [
    [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
    [L('metaRiskModel', locale), R.modelLabel],
    [L('docInfoCatalog', locale), R.basisValue],
    [L('docInfoProfile', locale), profileText],
    [L('metaFingerprint', locale), verificationCode(provenance.fingerprint) || ''],
    [L('metaTemplate', locale), REPORT_V3_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), R.asOf],
    ...docInfoIdentifierRows(locale, context.identifiers),
  ];
  const glyphRow = docInfoGlyphRow(locale, context.glyphStats);
  if (glyphRow) rows.push(glyphRow);
  rows.push(...measureTraceRows(context.measures, locale, L('docInfoMeasureTrace', locale)));
  return drawDocInfoBody(doc, R.autoTable, y, {
    locale,
    rows,
    emptyValue: exportEmptyValue(locale),
  });
}

function drawLegal4(doc) {
  R.chapter = 'legal';
  const y = chapterHeading(doc, sectionStart(doc, 60), {
    key: 'legal',
    number: '',
    title: keyText('pdf.shared.legalNoticeTitle', 'Important Legal Notice'),
  });
  return drawLegalBody(doc, y);
}

// ── Header, footer, outline ──────────────────────────────────────────────────

/** Header and footer: shared implementation (drawRunningChrome). */
function drawChrome4(doc) {
  const { locale } = R;
  const docLine = [R.assessmentId, `${R.versionLabel} ${L('revisionShort', locale)} ${R.revision}`]
    .filter(Boolean)
    .join(', ');
  drawRunningChrome(doc, {
    reportKind: L('docType', locale),
    systemName: R.sys.name || '',
    toc: R.heads.filter((head) => head.level === 1),
    classification: R.classification,
    footerLeft: docLine,
    coverFooter: () =>
      drawCoverFooterLine(
        doc,
        [R.classification, docLine].filter(Boolean).join('  '),
        R.config.brandName || '',
      ),
  });
}

/** Outline in document order (shared building block navOutlineTree). */
function outlineTree() {
  return navOutlineTree(R, R.locale);
}

// ── Runtime context ──────────────────────────────────────────────────────────

const FRAMEWORK_ORDER = Object.freeze([
  'EU AI Act',
  'General-Purpose AI Code of Practice',
  'GDPR / EDPB',
  'DORA',
  'BaFin Orientierungshilfe IKT-Risiken KI',
  'BSI Generative KI-Modelle',
  'BSI Basisschutz Indirect Prompt Injection',
  'BSI Evasion-Attacks auf LLMs',
  'ETSI EN 304 223',
  'NIST AI RMF',
  'NIST Generative AI Profile',
  'NIST AI 100-2e2025',
  'OWASP GenAI Security',
  'OWASP AI Exchange',
  'MITRE ATLAS',
  'CoSAI Risk Map',
  'BIML Architectural Risk Analysis',
  'MIT AI Risk Repository',
  'International AI Safety Report',
]);

/**
 * Sources of the standards references from the full evidence model: per
 * framework and version the official URL and the document identifier (for the
 * language-specific version label). The compact reference view deliberately
 * carries neither.
 */
function buildReferenceSources(records, locale) {
  const urls = new Map();
  const documents = new Map();
  const threats = listThreats();
  records.forEach((record) => {
    if (record.custom || !record.mappings.length) return;
    const threat = threats.find(
      (entry) => String(entry.number || entry.id) === String(record.id),
    );
    if (!threat) return;
    listThreatReferenceEvidence(threat, { language: locale }).forEach((row) => {
      const evidence = row?.evidence;
      if (!evidence) return;
      const key = `${evidence.framework}|${evidence.frameworkVersion}`;
      if (!urls.has(key)) {
        const direct = String(evidence.sourceUrl || '');
        const landing = String(evidence.sourceLandingPageUrl || '');
        const url = direct && !/\.(ya?ml)$/i.test(direct) ? direct : landing || direct;
        if (/^https:\/\//.test(url)) urls.set(key, url);
        documents.set(key, evidence.documentId || '');
      }
    });
  });
  return { urls, documents };
}

/**
 * Version label of a standards reference in the report language. Legal sources
 * with an English citation (Official Journal) have an i18n version
 * (`pdf.v3.refVersion.<document>`); it applies only when the English version
 * matches the version in the evidence model exactly. Otherwise the label from
 * the model stays unchanged.
 */
function localizedReferenceVersion(mapping, locale) {
  const original = String(mapping.frameworkVersion || '');
  const documentId = R?.referenceDocuments.get(`${mapping.framework}|${mapping.frameworkVersion}`);
  if (!documentId) return original;
  const key = `pdf.v3.refVersion.${documentId}`;
  // The source is given in its original language (EU legal acts in English, BaFin
  // in German): it is translated only when the original value exactly matches
  // one of the two maintained versions.
  const known = ['en', 'de']
    .map((lang) => tFor3(key, lang))
    .filter((value) => value && value !== key);
  if (!known.includes(original)) return original;
  const value = tFor3(key, locale);
  return value && value !== key ? value : original;
}

function buildRenderContext(doc, autoTable, model, config, locale, options, extra) {
  const stats = model.stats;
  const sys = getSystemData();
  const ranked = rankRecords(stats.relevant);
  const registerMeasures = resolveV2RegisterMeasures(options);
  const items = Array.isArray(model.measures?.items) ? model.measures.items : [];
  const itemIds = new Set(items.map((measure) => String(measure.id)));
  const linksById = new Map();
  (Array.isArray(registerMeasures) ? registerMeasures : []).forEach((measure) => {
    if (!measure?.id) return;
    const threatIds = (measure.links || [])
      .filter(
        (link) => link?.type === 'threat' && link.threatId !== undefined && link.threatId !== null,
      )
      .map((link) => String(link.threatId));
    linksById.set(String(measure.id), threatIds);
  });
  const relevantIds = new Set(stats.relevant.map((record) => String(record.id)));
  const allIds = new Set(model.records.map((record) => String(record.id)));
  const measuresByThreat = new Map();
  const threatsByMeasure = new Map();
  if (model.measures) {
    items.forEach((measure) => {
      const threats = (linksById.get(String(measure.id)) || []).filter((id) => allIds.has(id));
      threatsByMeasure.set(
        String(measure.id),
        threats.filter((id) => relevantIds.has(id)),
      );
      threats.forEach((id) => {
        if (!relevantIds.has(id)) return;
        if (!measuresByThreat.has(id)) measuresByThreat.set(id, []);
        measuresByThreat.get(id).push(measure);
      });
    });
  }
  void itemIds;
  const riskModel = getActiveRiskModel();
  const formula = scoreFormulaExportText(riskModel, locale);
  const modelName = model.provenance.riskModelId
    ? riskModelDisplayName(model.provenance.riskModelId, locale)
    : '';
  const basisVersion = contentVersionText(model.provenance.catalogVersion, locale);
  const basisValue = basisVersion.text
    ? L(basisVersion.dated ? 'metaBasisValue' : 'metaBasisVersionValue', locale, basisVersion.text)
    : '';
  const compareState = getState('compare') || {};
  const baselineData = compareState.baselineData || null;
  const sources = buildReferenceSources(stats.relevant, locale);
  return {
    doc,
    autoTable,
    model,
    config,
    locale,
    accent: Array.isArray(config.accentColor) ? config.accentColor : [36, 88, 70],
    sys: {
      ...sys,
      name: sanitizePdfText(String(sys.name || '').trim() === '–' ? '' : sys.name || ''),
      owner: sanitizePdfText(String(sys.owner || '').trim() === '–' ? '' : sys.owner || ''),
      deploymentPhase: String(sys.deploymentPhase || '').trim() === '–' ? '' : sys.deploymentPhase,
      userGroup: String(sys.userGroup || '').trim() === '–' ? '' : sys.userGroup,
    },
    assessmentId: sanitizePdfText(extra.assessmentId || ''),
    versionLabel: sanitizePdfText(readVersionLabel() || 'v1.0'),
    revision: readReportRevision(),
    asOf: pdfDateTimeLocal(pdfNow(), locale),
    asOfDate: pdfDateUtc(pdfNow(), locale),
    classification: sanitizePdfText(confidentialityLabel(locale) || ''),
    basisValue,
    modelLabel: sanitizePdfText([modelName, formula].filter(Boolean).join(': ')),
    ranked,
    cardIds: new Set(ranked.map((record) => String(record.id))),
    measuresByThreat,
    threatsByMeasure,
    heads: [],
    chapter: null,
    numbers: {},
    normAppendixKey: null,
    normAppendixLetter: '',
    referenceUrls: sources.urls,
    referenceDocuments: sources.documents,
    frameworkOrder: FRAMEWORK_ORDER,
    baseline: baselineData
      ? {
          version: exportValueOrEmpty(baselineData.version, locale),
          date: baselineData.exportDate ? pdfDateUtc(baselineData.exportDate, locale) : '',
        }
      : null,
    catalogTotal: stats.catalogTotal,
    customCount: stats.customCount,
  };
}

// ============================================================================
// MAIN ENTRY
// ============================================================================

/**
 * Builds the analysis report and triggers the download.
 *
 * Comparison mode: with `options.compare === true` the version comparison
 * chapter follows directly after the management summary; without a loaded
 * comparison baseline the export stops with a notice to the user.
 *
 * Byte mode (`returnBytes`) is used by evidence bundles. `measureItems` or a
 * `measureSnapshot` freezes the measure population so all artifacts use the
 * same module-scoped IDs. `layoutLog` and `onProtocol` are test hooks: the
 * protocol (navigation, layout boxes, text runs) is only recorded on request.
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * @param {{ compare?: boolean, returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, layoutLog?: boolean, onProtocol?: Function }} [options]
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateAnalysisReportV3(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const compare = options.compare === true;
  const returnBytes = options.returnBytes === true;
  const givenCompare = Array.isArray(options.comparisonResults)
    ? { results: options.comparisonResults, baseline: options.comparisonBaseline || {} }
    : null;
  if (compare && !givenCompare && !(await ensureComparisonState(locale))) return;
  setPdfLangCtx(locale);
  _titleOverride =
    typeof options.reportTitle === 'string' && options.reportTitle.trim()
      ? sanitizePdfText(options.reportTitle.trim())
      : null;
  try {
    if (!returnBytes && options.skipFreshnessFlush !== true) {
      await flushExportState(compare ? 'analysis-comparison-pdf-v2' : 'analysis-pdf-v2');
    }

    const { jsPDF, autoTable } = await loadJsPdf();
    const doc = createReportDoc(jsPDF, { layoutLog: options.layoutLog === true });
    const config = buildReportConfig('analysis');
    config.locale = locale;

    const sysData = getSystemData();
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const model = buildAnalysisV3Model(locale, options);
    const glyphStats = countPdfTextReplacements(
      sysData,
      assessmentId,
      model,
      compare ? givenCompare?.results || getState('compare')?.comparisonResults : null,
    );
    applyReportMetadata(doc, config, {
      title: reportTitle(locale),
      docType: L('docType', locale),
      assessmentId,
    });

    let logoImage = null;
    try {
      const svg = getLogoSvg();
      if (svg) logoImage = await svgToPng(svg);
    } catch {
      logoImage = null;
    }

    R = buildRenderContext(doc, autoTable, model, config, locale, options, { assessmentId });
    const { stats } = model;

    // Chapter numbers and annex letters are fixed before drawing, so cards can
    // refer to the standards reference.
    let chapter = 0;
    const next = () => String((chapter += 1));
    R.numbers.summary = next();
    R.numbers.scope = next();
    if (compare) R.numbers.compare = next();
    R.numbers.register = next();
    R.numbers.cards = next();
    if (model.measures) R.numbers.measures = next();
    let appendix = 0;
    const nextLetter = () => String.fromCharCode(65 + appendix++);
    const letters = {};
    if (stats.notRelevant.length) letters.notRelevant = nextLetter();
    if (stats.open.length) letters.open = nextLetter();
    if (stats.relevant.some((record) => record.mappings.length)) {
      letters.norms = nextLetter();
      R.normAppendixKey = 'app-norms';
      R.normAppendixLetter = letters.norms;
    }
    // Closing annexes identical in all reports: document information,
    // legal notice, finally approval and statement.
    letters.docInfo = nextLetter();
    letters.approval = nextLetter();

    drawCover4(doc, model, logoImage);
    doc.addPage();
    const tocPage = doc.getNumberOfPages();
    drawSummary4(doc, model, R.numbers.summary);
    drawScope4(doc, model, R.numbers.scope);
    if (compare)
      drawCompare4(
        doc,
        buildCompareV2Model(locale, model.records, givenCompare),
        R.numbers.compare,
      );
    drawRegister4(doc, model, R.numbers.register);
    drawCards4(doc, model, R.numbers.cards);
    if (model.measures) drawMeasures4(doc, model, R.numbers.measures);
    if (letters.notRelevant) drawNotRelevant4(doc, model, letters.notRelevant);
    if (letters.open) drawOpen4(doc, model, letters.open);
    if (letters.norms) drawNorms4(doc, model, letters.norms);
    drawDocInfo4(doc, model, letters.docInfo, {
      identifiers: { assessmentId, appId: sysData.appId, grcRefId: sysData.grcRefId },
      glyphStats,
      measures: model.measures || null,
    });
    drawLegal4(doc);
    drawApproval4(doc, letters.approval);

    drawTocPage(doc, model, tocPage);
    drawChrome4(doc);
    applyOutlineTree(doc, outlineTree());
    if (doc.__nav) doc.__nav.heads.push(...R.heads);
    finishV2Document(doc, config, {
      lang: locale,
      title: reportTitle(locale),
      docType: L('docType', locale),
      assessmentId,
      now: options.now instanceof Date ? options.now : pdfNow(),
      fileId: options.fileId,
      onProtocol: options.onProtocol,
    });

    if (returnBytes) {
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      assertPdfExportSize(bytes, 'Analysis PDF');
      return bytes;
    }

    downloadPdfDocument(
      doc,
      buildFilename(analysisReportModuleName(compare, { locale }), 'pdf', { assessmentId }),
    );
    safeToast(pdfReadyMessage(locale), 'success');
    const glyphNotice = pdfGlyphReplacementNotice(glyphStats);
    if (glyphNotice) safeToast(glyphNotice, 'warning');
  } catch (err) {
    console.error('[RKF PDF V2] Export failed:', err);
    if (!returnBytes) safeToast(pdfFailureMessage(err), 'error');
    throw err;
  } finally {
    setPdfLangCtx(null);
    _titleOverride = null;
    R = null;
  }
}

/**
 * Test seam: text logic and card layout without a full export. `withContext`
 * runs a callback with a render context for one document (card tests).
 */
export const __ANALYSIS_V3_TEST__ = Object.freeze({
  systemSectionRows,
  cardPlausibilityText,
  coverChips,
  avgQualText,
  deriveReviewReadiness,
  resolveV2RegisterMeasures,
  coverKpis,
  summaryLede,
  summaryFigures,
  buildActionItems,
  measureCard,
  layoutCoverTags,
  coverKpiLayout,
  summaryFigureLayout,
  COVER_COLUMN: Object.freeze({ x: CX, width: CCW }),
  async withContext(doc, model, locale, callback, options = {}) {
    const { autoTable } = await loadJsPdf();
    setPdfLangCtx(locale);
    const config = buildReportConfig('analysis');
    R = buildRenderContext(doc, autoTable, model, config, locale, options, { assessmentId: '' });
    try {
      return callback({
        drawCard: (record, y) => drawCard4(doc, record, model, y),
        measureCard: (record) => measureCard(doc, record, locale),
      });
    } finally {
      R = null;
      setPdfLangCtx(null);
    }
  },
});
