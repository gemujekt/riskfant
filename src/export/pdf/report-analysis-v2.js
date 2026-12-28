/**
 * @file export/pdf/report-analysis-v2.js
 * AI Threat & Risk Analysis report: data model and building blocks.
 *
 * The report is rendered by ./v3/analysis.js, which imports the model, the
 * comparison model and the matrix cells from here; generateAnalysisReportV2()
 * in this module is not on an export path.
 *
 * Design goals:
 *  - Cover with status chips, meta grid and KPI band; content provenance
 *    (catalogue, risk model, fingerprint) in the PDF.
 *  - Management summary with a narrated, STATE-DEPENDENT lede and
 *    inherent/residual matrices with consistent cell semantics
 *    (number = count of threats, colour = highest risk in the cell).
 *  - Threat cards sorted by residual risk descending, with score
 *    derivation, risk group and measures.
 *  - Appendices: not-relevant entries with rationale, open entries,
 *    governance references, legal notices (placed at the end).
 *  - Fully bilingual (DE/EN) through a module-local dictionary plus tPdf()
 *    for catalogue texts; the target language is pinned per export through
 *    the _pdfLangCtx mechanism.
 *
 * Domain rules:
 *  - "Catalogue coverage" = processed entries (relevant + not relevant)
 *    divided by the catalogue size. Counting relevant/total would read many
 *    "not relevant" decisions as a gap.
 *  - Recommended actions are derived from the state instead of being printed
 *    as static boilerplate.
 *  - Cards print the catalogue short text (summaryKey) plus the impact
 *    (impactKey); assessment-specific texts (rationale, measures) are always
 *    printed in full. The catalogue long text stays in the app.
 *
 * @module export/pdf/report-analysis-v2
 */

import { getState } from '../../core/state.js';
import { t, tFor } from '../../core/i18n.js';
import { filterThreatsByActiveProfile } from '../../core/threat-profile-selection.js';
import { readRuntimeCustomThreats } from '../../core/threat-runtime-state.js';
import {
  listThreats,
  readThreatEntry,
  readRelevant,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  getCatalog,
} from '../../data/threats/index.js';
import {
  buildThreatReferenceEvidenceRows,
  referenceEvidenceDisplayFields,
} from '../reference-evidence-view.js';
import { GROUPS } from '../../data/threats/groups.js';
import { retiredThreatsWithData } from '../../data/threats/retired-threat-migration.js';
import { systemProfileExportView, systemProfileReportRows } from '../system-profile-export.js';

import { getActiveRiskModel, getRiskBands, resolveBandLabel } from '../../data/risk-model/index.js';
import { usesClassicStorage, bandRanges } from '../../data/risk-model/evaluation.js';
import { composeContentVersion } from '../../data/content-version.js';
import { resolvePlannedMeasureText } from '../catalog-measure-text.js';
import {
  isRegisterMeasureOf,
  plannedMeasureState,
  plannedMeasureStatusText,
} from '../planned-measure-state.js';
import {
  catalogWithVersion,
  contentVersionText,
  riskModelDisplayName,
  verificationCode,
} from '../provenance-labels.js';
import {
  axisExportLabel,
  scoreBreakdownExportText,
  scoreFormulaExportText,
} from '../risk-axis-text.js';
import {
  exportJoinedOrEmpty,
  formatExportDay,
  exportValueOrEmpty,
  formatExportDateTime,
} from '../export-text-rules.js';
import {
  assessedScore,
  assessmentOpenPartsText,
  matrixExcludedNoteText,
  panelStatusText,
  resolveThreat,
} from '../../services/threat-assessment-status.js';
import { buildFilename, safeToast, flushExportState, resolveExportAssessmentId } from '../utils.js';
import {
  pdfFailureMessage,
  pdfGlyphReplacementNotice,
  pdfReadyMessage,
} from './pdf-toast-messages.js';
// Metadata/outline helpers come from the shared base (report-v2-shared.js).
// The cover header is shared as well, so its collision protection stays
// identical for all report types; the remaining layout tokens of this module
// stay report-specific.
// Page, text and grid helpers (PAGE, setFont, ensureRoom, drawWrapped,
// drawMetaGrid, sanitizePdfText ...) also come from the shared base, so the
// report types do not drift apart.
import {
  INK,
  MUTED,
  FAINT,
  HAIR,
  PAGE,
  contentWidth,
  sanitizePdfText,
  setFont,
  fitKpiValueFont,
  hairline,
  newPage,
  ensureRoom,
  drawWrapped,
  measureWrapped,
  drawLinesPaged,
  drawRowPaged,
  clampLines,
  drawMetaGrid,
  fitCoverMetaAndLede,
  drawCoverLede,
  drawKeyValueRows,
  docInfoIdentifierRows,
  docInfoGlyphRow,
  fmtNum,
  fmtLongDateTime,
  confidentialityLabel as sharedConfidentialityLabel,
  applyReportMetadata,
  applyPdfOutline,
  downloadPdfDocument,
  drawBrandRow,
} from './report-v2-shared.js';
import { countPdfTextReplacements } from './pdf-text-safety.js';
import { assertPdfExportSize } from './pdf-size-policy.js';
import {
  buildPdfMeasureProjection,
  buildPdfUnlinkedMeasures,
  drawMeasuresSection,
  measureReportsEnabled,
  measureTraceRows,
} from './report-measures-v2.js';
import { readMeasures } from '../../measures/measure-store.js';
import {
  assessReductionEvidence,
  linkedMeasuresForThreat,
  MEASURE_BASIS,
  registerMeasureBasis,
} from '../../measures/netto-plausibility.js';
import { buildPlausibilityThreatEntry } from '../../measures/netto-plausibility-notice.js';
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
  analysisReportModuleName,
  pdfNow,
  fitTextToWidth,
} from './report-shared.js';

/** Template version of this generator (independent of REPORT_VERSION in report-shared.js). */
export const REPORT_V2_TEMPLATE_VERSION = '2.2.0-a';

// ============================================================================
// COLOUR AND LAYOUT TOKENS
// ============================================================================

const CARD_FACTS_BG = [247, 248, 250];

/**
 * Semantic colours per risk band: fixed and identical to the app's
 * traffic-light logic, so risk statements read the same regardless of the
 * configured accent colour. Keyed by band id of the risk-model descriptor.
 */
const BAND_STYLES = {
  low: { fill: [223, 230, 242], text: [61, 71, 87] },
  medium: { fill: [246, 227, 184], text: [109, 66, 6] },
  high: { fill: [243, 193, 193], text: [124, 26, 26] },
  critical: { fill: [143, 29, 29], text: [255, 255, 255] },
};

const CHIP_STYLES = {
  ok: { bg: [231, 246, 236], dot: [22, 163, 74], text: [12, 92, 49] },
  warn: { bg: [253, 243, 227], dot: [180, 83, 9], text: [124, 74, 8] },
  bad: { bg: [253, 234, 234], dot: [220, 38, 38], text: [140, 29, 29] },
};

function bandStyle(bandId) {
  return BAND_STYLES[bandId] || BAND_STYLES.low;
}

/** Neutral pill for a panel that is not assessed (no risk colour). */
const NEUTRAL_PILL = { fill: [242, 244, 248], text: [96, 104, 118] };

// ============================================================================
// TEXTS (i18n keys pdf.v2.* in src/i18n/{de,en}.js, parity-checked)
// ============================================================================

/**
 * Dictionary lookup with positional {0}/{1} placeholders.
 * Resolved deterministically through tFor() in the export target language;
 * the strings live parity-checked in src/i18n/de.js + en.js.
 */
function L(key, locale, ...args) {
  const params = {};
  args.forEach((value, idx) => {
    params[idx] = String(value);
  });
  return sanitizePdfText(tFor(`pdf.v2.${key}`, locale, params));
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

function toNumberOrNull(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Planned measure in the export language: shared derivation with the
 * Word report (export/catalog-measure-text.js).
 */
function resolvePlannedText(item, threat, locale) {
  return resolvePlannedMeasureText(item, threat, locale);
}

/**
 * Panel view of a record from the status resolver. `score` and `band`
 * are set only for an assessed panel (a lookup model has a band without a
 * score); every other status keeps both `null` and is never read as 0.
 */
function v2Panel(panelResult) {
  const status = panelResult?.status || 'unassessed';
  const assessed = status === 'assessed';
  const values = { ...(panelResult?.values || {}) };
  return {
    status,
    assessed,
    values,
    lto: toNumberOrNull(values.lto),
    vf: toNumberOrNull(values.vf),
    s: toNumberOrNull(values.s),
    score: assessedScore(panelResult),
    band: assessed ? panelResult.band || null : null,
  };
}

/** Shared S only next to an assessed or partially assessed panel. */
function v2SharedS(inherent, residual) {
  const shown = (panel) => panel.status === 'assessed' || panel.status === 'partial';
  if (shown(inherent) && inherent.s !== null) return inherent.s;
  if (shown(residual) && residual.s !== null) return residual.s;
  return null;
}

/**
 * Register measures for the reduction check. Same source as the measures
 * section: frozen `measureItems`/`measureSnapshot` take precedence. The byte
 * path (evidence bundle, `returnBytes`) NEVER reads the live store, otherwise
 * PDF and bundle could diverge. Without the measures module the list is
 * empty; the check itself always runs (points from step 2 count regardless
 * of the module).
 * @param {object} [options]
 * @returns {object[]}
 */
function resolveV2RegisterMeasures(options = {}) {
  if (!measureReportsEnabled()) return [];
  if (Array.isArray(options.measureItems)) return options.measureItems;
  const snapshot = options.measureSnapshot;
  if (Array.isArray(snapshot)) return snapshot;
  if (Array.isArray(snapshot?.items)) return snapshot.items;
  if (Array.isArray(snapshot?.byModule?.threat?.items)) return snapshot.byModule.threat.items;
  if (options.returnBytes === true) return [];
  return readMeasures();
}

function buildV2Record(threat, entry, locale, registerMeasures = [], options = {}) {
  const number = Number(threat.number || threat.id);
  const displayId = Number.isInteger(number) && number > 0 ? number : String(threat.id || '');
  const model = getActiveRiskModel();

  const resolved = resolveThreat(entry || {}, model);
  const inherent = v2Panel(resolved.inherent);
  const residual = v2Panel(resolved.residual);
  // Reduction and measure basis from the shared rule
  // (netto-plausibility.js), never from a copy of its own.
  const evidence = assessReductionEvidence(
    buildPlausibilityThreatEntry(number, entry || {}, model),
    registerMeasures,
  );

  const linkedMeasures = linkedMeasuresForThreat(registerMeasures, number);
  const plannedItems = readPlannedItems(entry);
  const plainTexts = [];
  const plannedTexts = plannedItems
    .map((item) => {
      const text = resolvePlannedText(item, threat, locale);
      if (!text) return '';
      plainTexts.push(text);
      const state = plannedMeasureState(item, threat, linkedMeasures);
      const more = [
        ['owner', String(item.owner || '').trim()],
        ['dueDate', state.dueDate ? formatExportDay(state.dueDate, locale) : ''],
      ]
        .filter(([, value]) => value)
        .map(([field, value]) => `${tFor(`measures.field.${field}`, locale)}: ${value}`);
      // `plannedWithStatus`: DOM-free option of the ui-v2 interface.
      const status =
        options.plannedWithStatus === true ? plannedMeasureStatusText(state, locale) : '';
      const details = [status, ...more].filter(Boolean).join(', ');
      return details ? `${text} (${details})` : text;
    })
    .filter(Boolean);
  if (entry?.massnahmen) {
    const noteText = resolvePlannedText({ text: entry.massnahmen }, threat, locale);
    if (noteText && !plainTexts.includes(noteText)) plannedTexts.push(noteText);
  }

  // An own threat keeps its recommended measures as plain texts.
  const recommended = (
    [threat.recommendedMitigations, threat.mit].find((list) => Array.isArray(list) && list.length) || []
  )
    .map((item) =>
      typeof item === 'string'
        ? item.trim()
        : keyText(item?.labelKey, item?.label || item?.text || item?.id || ''),
    )
    .filter(Boolean);
  const registerOnly = linkedMeasures.filter(
    (measure) =>
      registerMeasureBasis(measure) !== MEASURE_BASIS.NONE &&
      !plannedItems.some((item) => isRegisterMeasureOf(item, threat, measure)),
  );

  const group = threat.groupId ? GROUPS[threat.groupId] : null;

  return {
    id: displayId,
    stableId: threat.id || '',
    custom: !!threat.custom,
    name: keyText(threat.nameKey, threat.name || threat.title || ''),
    summary:
      keyText(threat.summaryKey, '') ||
      keyText(threat.descKey, threat.desc || threat.description || ''),
    impact: keyText(threat.impactKey, ''),
    groupLabel: group ? keyText(group.labelKey, group.fallback) : '',
    relevant: readRelevant(entry),
    s: v2SharedS(inherent, residual),
    inherent,
    residual,
    plannedTexts: plannedTexts.map(sanitizePdfText),
    // Measures of the threat that exist in the register only.
    registerOnlyCount: registerOnly.length,
    recommended: recommended.map(sanitizePdfText),
    justification: sanitizePdfText(readJustification(entry)),
    nonRelevanceJustification: sanitizePdfText(readNonRelevanceJustification(entry)),
    mappings: buildV2Mappings(threat, locale),
    measureBasis: evidence.basis,
    residualReduced: evidence.reduced,
    reductionUnsupported: evidence.unsupported,
    reductionPlannedOnly: evidence.plannedOnly,
  };
}

function buildV2Mappings(threat, locale) {
  return buildThreatReferenceEvidenceRows(threat, { language: locale });
}

function getV2Records(locale, options = {}) {
  const threatState = getState('threats') || {};
  const registerMeasures = resolveV2RegisterMeasures(options);
  // Ratings stored on a merged (retired) threat stay in the report; they are
  // marked so that the catalogue count names the active threats only.
  const active = filterThreatsByActiveProfile(listThreats()).map((threat) => {
    const entry = readThreatEntry(threatState, threat.id || threat.number);
    return buildV2Record(threat, entry, locale, registerMeasures, options);
  });
  const retired = retiredThreatsWithData(threatState, getCatalog()).map((threat) => {
    const entry = readThreatEntry(threatState, threat.id || threat.number);
    return { ...buildV2Record(threat, entry, locale, registerMeasures, options), retired: true };
  });
  const base = [...active, ...retired];
  let custom = [];
  try {
    custom = readRuntimeCustomThreats().map((threat) => {
      const entry = readThreatEntry(threatState, threat.id || threat.number);
      return buildV2Record({ ...threat, custom: true }, entry, locale, registerMeasures, options);
    });
  } catch (err) {
    console.warn('[RKF PDF V2] Could not read custom threats:', err);
  }
  return [...base, ...custom].sort((a, b) => Number(a.id) - Number(b.id));
}

function panelScore(record, key) {
  const score = record?.[key]?.score;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

function isAssessedPanel(record, key) {
  return record?.[key]?.status === 'assessed';
}

/** Average only over finite scores of assessed panels; null without a value. */
function averageScore(records, key) {
  const scores = records.map((record) => panelScore(record, key)).filter((v) => v !== null);
  if (!scores.length) return null;
  const sum = scores.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / scores.length) * 10) / 10;
}

/** Maximum only over assessed panels; null without an assessed panel (never 0). */
function maxScore(records, key) {
  const scores = records.map((record) => panelScore(record, key)).filter((v) => v !== null);
  return scores.length ? Math.max(...scores) : null;
}

function countByBand(records, key) {
  const counts = {};
  records.forEach((record) => {
    if (!isAssessedPanel(record, key)) return;
    const id = record[key]?.band?.id;
    if (!id) return;
    counts[id] = (counts[id] || 0) + 1;
  });
  return counts;
}

/** Highest band of assessed panels (ascending band order of the model). */
function worstBandOf(records, key) {
  const order = getRiskBands().map((band) => band.id);
  let worst = null;
  records.forEach((record) => {
    if (!isAssessedPanel(record, key)) return;
    const band = record[key]?.band;
    if (!band) return;
    if (!worst || order.indexOf(band.id) > order.indexOf(worst.id)) worst = band;
  });
  return worst;
}

/**
 * Figure of a panel card: average, maximum and highest band over the same
 * population, namely all assessed panels of this type. `population` is the
 * number of these panels and is named on the card.
 */
function panelFigure(records, key) {
  const assessed = records.filter((record) => isAssessedPanel(record, key));
  return {
    population: assessed.length,
    avg: averageScore(assessed, key),
    max: maxScore(assessed, key),
    maxBand: worstBandOf(assessed, key),
  };
}

/**
 * Statistics over all records. Pure function, checked directly against the
 * record list by the smoke test.
 *
 * Assessment status: figures, bands and matrices read only panels with
 * status `assessed`. Applicable threats with an open or partially assessed
 * panel are counted per panel (`inherentExcluded`, `residualExcluded`) and
 * reported.
 * Both averages and the reduction run over the same population (inherent
 * and residual assessed, `avgPopulation`), otherwise an open high residual
 * would read as an improvement. This paired population applies only to the
 * comparison figure on the cover; the panel cards of the management summary
 * read `inherentPanel`/`residualPanel` (all assessed panels of the type
 * each, average and maximum on the same basis).
 */
// Active catalogue threats of the report ("von N im Katalog"); stats built by
// hand without the split read their total.
function catalogCount(stats) {
  return Number.isFinite(stats?.activeTotal) ? stats.activeTotal : stats?.total;
}

export function computeV2Stats(records) {
  const relevant = records.filter((record) => record.relevant === true);
  const notRelevant = records.filter((record) => record.relevant === false);
  const open = records.filter((record) => record.relevant !== true && record.relevant !== false);
  const residualCounts = countByBand(relevant, 'residual');
  const paired = relevant.filter(
    (record) => panelScore(record, 'inherent') !== null && panelScore(record, 'residual') !== null,
  );
  const avgInherent = averageScore(paired, 'inherent');
  const avgResidual = averageScore(paired, 'residual');
  const measureCount = (record) => record.plannedTexts.length + (record.registerOnlyCount || 0);
  const withoutMitigation = relevant.filter((record) => measureCount(record) === 0);
  const mediumPlusWithoutMitigation = withoutMitigation.filter((record) => {
    const id = isAssessedPanel(record, 'residual') ? record.residual?.band?.id : null;
    return Boolean(id) && id !== 'low';
  });
  const mitigationCount = relevant.reduce((acc, record) => acc + measureCount(record), 0);
  const reductionPercent =
    avgInherent !== null && avgResidual !== null && avgInherent > 0
      ? Math.max(0, Math.round((1 - avgResidual / avgInherent) * 100))
      : null;
  const inherentExcluded = relevant.filter((record) => !isAssessedPanel(record, 'inherent')).length;
  const residualExcluded = relevant.filter((record) => !isAssessedPanel(record, 'residual')).length;
  // Reductions and their measure evidence (shared rule per record).
  const reduced = relevant.filter((record) => record.residualReduced === true);
  const reductionWithoutMeasureCount = reduced.filter(
    (record) => record.reductionUnsupported === true,
  ).length;
  const reductionPlannedOnlyCount = reduced.filter(
    (record) => record.measureBasis === MEASURE_BASIS.PLANNED,
  ).length;
  const reductionImplementedCount = reduced.filter(
    (record) => record.measureBasis === MEASURE_BASIS.IMPLEMENTED,
  ).length;
  const measureBasisCount = relevant.filter(
    (record) => record.measureBasis && record.measureBasis !== MEASURE_BASIS.NONE,
  ).length;
  const isPreliminary = records.length === 0 || open.length > 0;
  const assessmentIncomplete = inherentExcluded > 0 || residualExcluded > 0;
  // "von N im Katalog" names the active catalogue: a retired threat with stored
  // ratings stays an entry of the report but not of the catalogue count.
  const retiredCount = records.filter((record) => record.retired === true).length;
  return {
    total: records.length,
    retiredCount,
    activeTotal: records.length - retiredCount,
    relevant,
    notRelevant,
    open,
    processedCount: relevant.length + notRelevant.length,
    avgInherent,
    avgResidual,
    avgPopulation: paired.length,
    inherentPanel: panelFigure(relevant, 'inherent'),
    residualPanel: panelFigure(relevant, 'residual'),
    maxInherent: maxScore(relevant, 'inherent'),
    maxResidual: maxScore(relevant, 'residual'),
    maxInherentBand: worstBandOf(relevant, 'inherent'),
    maxResidualBand: worstBandOf(relevant, 'residual'),
    inherentCounts: countByBand(relevant, 'inherent'),
    residualCounts,
    criticalResidual: residualCounts.critical || 0,
    highResidual: residualCounts.high || 0,
    inherentExcluded,
    residualExcluded,
    assessmentIncomplete,
    mitigationCount,
    withoutMitigationCount: withoutMitigation.length,
    mediumPlusWithoutMitigationCount: mediumPlusWithoutMitigation.length,
    reductionPercent,
    reducedCount: reduced.length,
    reductionWithoutMeasureCount,
    reductionPlannedOnlyCount,
    reductionImplementedCount,
    measureBasisCount,
    reviewReadiness: deriveReviewReadiness({
      isPreliminary,
      assessmentIncomplete,
      reductionWithoutMeasureCount,
    }),
    isPreliminary,
  };
}

/**
 * Review status of the report (pure). `preliminary` with open catalogue
 * entries, `needsReview` with open assessments or a
 * reduction of the residual risk without measure evidence; otherwise `ready`.
 * The reasons apply in every state, so a preliminary report can name them
 * as well.
 * @param {{ isPreliminary?: boolean, assessmentIncomplete?: boolean, reductionWithoutMeasureCount?: number }} stats
 * @returns {{ state: 'ready'|'preliminary'|'needsReview', reasons: string[] }}
 */
export function deriveReviewReadiness(stats = {}) {
  const reasons = [];
  if (stats.assessmentIncomplete) reasons.push('assessmentIncomplete');
  if (Number(stats.reductionWithoutMeasureCount) > 0) reasons.push('reductionWithoutMeasure');
  const state = stats.isPreliminary ? 'preliminary' : reasons.length ? 'needsReview' : 'ready';
  return { state, reasons };
}

/** Provenance meta (catalogue, risk model, fingerprint) for cover/footer. */
function buildV2Provenance() {
  try {
    const catalog = getCatalog() || {};
    const model = getActiveRiskModel() || {};
    const stamp = { id: model.id, schemaVersion: model.schemaVersion };
    const contentVersion = composeContentVersion(catalog, stamp);
    return {
      catalogId: contentVersion.catalog?.id || '',
      catalogVersion: contentVersion.catalog?.version || '',
      riskModelId: stamp.id || '',
      fingerprint: contentVersion.fingerprint || '',
    };
  } catch (err) {
    console.warn('[RKF PDF V2] Content provenance unavailable:', err);
    return { catalogId: '', catalogVersion: '', riskModelId: '', fingerprint: '' };
  }
}

/** Threat profile summary (best effort, additive). */
function readV2ProfileSummary() {
  try {
    const dto = getState('threatProfileState') || getState('threats')?.profileSelection || null;
    const result = dto?.result || dto?.selection?.result || dto;
    if (!result || result.applied !== true) return null;
    const profiles = Array.isArray(result.profiles)
      ? result.profiles.join(', ')
      : result.profiles || '';
    const included = Number(result.included ?? result.include ?? 0);
    const optional = Number(result.optional ?? 0);
    if (!profiles && !included) return null;
    return { profiles, included, optional };
  } catch {
    return null;
  }
}

/**
 * Complete data model of the report, exported for the smoke test so domain
 * consistency (counts, bands, matrix sums) can be checked without PDF
 * rendering.
 */
export function buildAnalysisV2Model(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const records = getV2Records(locale, options);
  const stats = computeV2Stats(records);
  const profile = readV2ProfileSummary();
  return {
    records,
    stats,
    measures: buildPdfMeasureProjection('threat', options),
    unlinkedMeasures: buildPdfUnlinkedMeasures(options),
    provenance: buildV2Provenance(),
    profile,
    // The guided system profile, as in the XLSX export: only when no system-type
    // threat profile (`profile`) is applied, and null without an answered profile.
    systemProfile: profile ? null : readV2SystemProfileView(locale),
  };
}

/** Guided system profile in the report language (null without an answered profile). */
function readV2SystemProfileView(locale) {
  try {
    return systemProfileExportView(getState('project')?.systemProfile, getCatalog(), {
      lang: locale,
      translate: (key, params) => tFor(key, locale, params),
    });
  } catch {
    return null;
  }
}

// ============================================================================
// DRAWING HELPERS
// ============================================================================

function scoreBreakdownText(block, model, locale, panel = 'inherent') {
  // A panel that is not assessed names its status instead of a derivation.
  if (!block || block.status !== 'assessed') {
    return sanitizePdfText(panelStatusText(panel, block?.status || 'unassessed', tPdf));
  }
  const bandLabel = block.band ? resolveBandLabel(block.band, tPdf, locale) : '';
  const scoreText = block.score === null ? '' : String(block.score);
  const result = [scoreText, bandLabel].filter(Boolean).join(', ');
  // Dimensions written out, never the short codes
  // (shared derivation export/risk-axis-text.js, also used by Word and SVG).
  return `${scoreBreakdownExportText(model, block.values, locale)} = ${result}`;
}

/**
 * Footer confidentiality label: only when configured
 * (brand.config.js > pdf.confidentialityLabel, see report-v2-shared.js).
 */
function confidentialityLabel(locale) {
  return sharedConfidentialityLabel(locale, L('confidential', locale));
}

// Table-of-contents collection: the main entry point activates the array,
// drawSectionTitle registers each section with its real page.
let _tocMarks = null;
/**
 * Optional, DOM-free report title of the ui-v2 interface (e.g. its own comparison report title).
 * Set only for the duration of one render; null keeps the default title.
 */
let _titleOverride = null;
const reportTitle = (locale) => _titleOverride || L('title', locale);

function drawSectionTitle(doc, config, number, title, y, minContentAfter = 24) {
  y = ensureRoom(doc, y, 10 + minContentAfter);
  if (Array.isArray(_tocMarks)) {
    _tocMarks.push({ number, title, page: doc.getNumberOfPages() });
  }
  setFont(doc, 'bold', 13, config.accentColor);
  doc.text(number, PAGE.marginLeft, y);
  const numberWidth = doc.getTextWidth(number);
  setFont(doc, 'bold', 13, INK);
  doc.text(title, PAGE.marginLeft + numberWidth + 3, y);
  return y + 8;
}

/** Fill the table of contents on the reserved page. */
function drawToc(doc, config, locale, marks, tocPageNumber) {
  doc.setPage(tocPageNumber);
  let y = PAGE.contentTop + 4;
  setFont(doc, 'bold', 13, INK);
  doc.text(L('toc', locale), PAGE.marginLeft, y);
  y += 9;
  // The title column aligns to the widest number slot ("Anhang A")
  setFont(doc, 'bold', 9.2, INK);
  const numberColWidth = Math.max(
    10,
    ...marks.map((markEntry) => doc.getTextWidth(String(markEntry.number || '')) + 4),
  );
  marks.forEach((markEntry) => {
    setFont(doc, 'bold', 9.2, config.accentColor);
    doc.text(String(markEntry.number || ''), PAGE.marginLeft, y);
    setFont(doc, 'normal', 9.2, INK);
    doc.text(String(markEntry.title), PAGE.marginLeft + numberColWidth, y);
    setFont(doc, 'normal', 9.2, MUTED);
    doc.text(String(markEntry.page), PAGE.width - PAGE.marginRight, y, { align: 'right' });
    hairline(doc, PAGE.marginLeft, y + 2.2, PAGE.width - PAGE.marginRight);
    y += 7.4;
  });
}

// ============================================================================
// COVER
// ============================================================================

const CHIP_HEIGHT = 8;
const CHIP_GAP = 4;
const CHIP_ROW_GAP = 3;

function chipWidth(doc, label) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  return doc.getTextWidth(label) + 12.5;
}

/**
 * Arrange pills line by line: when the width runs out, a new line starts.
 * No pill leaves the type area; a single pill wider than the line is
 * shortened to the line width.
 */
function layoutChips(doc, chips, x0 = PAGE.marginLeft, maxRight = PAGE.width - PAGE.marginRight) {
  const rowWidth = maxRight - x0;
  const placed = [];
  let x = x0;
  let row = 0;
  chips.forEach((chip) => {
    let label = chip.label;
    if (chipWidth(doc, label) > rowWidth) {
      label = fitTextToWidth(doc, label, rowWidth - 12.5);
    }
    const width = chipWidth(doc, label);
    if (x > x0 && x + width > maxRight) {
      row += 1;
      x = x0;
    }
    placed.push({ ...chip, label, x, row, width });
    x += width + CHIP_GAP;
  });
  const rows = placed.length ? row + 1 : 0;
  return { placed, rows, height: rows ? rows * CHIP_HEIGHT + (rows - 1) * CHIP_ROW_GAP : 0 };
}

function drawChip(doc, x, y, label, kind) {
  const palette = CHIP_STYLES[kind] || CHIP_STYLES.ok;
  setFont(doc, 'bold', 8, palette.text);
  const textWidth = doc.getTextWidth(label);
  const height = CHIP_HEIGHT;
  const width = textWidth + 12.5;
  doc.setFillColor(...palette.bg);
  doc.roundedRect(x, y, width, height, height / 2, height / 2, 'F');
  doc.setFillColor(...palette.dot);
  doc.circle(x + 5, y + height / 2, 1.15, 'F');
  doc.setTextColor(...palette.text);
  doc.text(label, x + 8.6, y + height / 2 + 1.05);
  return x + width + CHIP_GAP;
}

function coverChips(stats, locale) {
  const chips = [];
  // "Review-fähig" only when the review status supports it (no open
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
            (key, params) => tFor(key, locale, params),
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

const KPI_LABEL_TOP = 17.8;
const KPI_LINE = 3.4;

/**
 * Wrap a KPI cell without capping lines: label and qualifier are wrapped
 * completely; `bottom` is the baseline of the last line relative to the top
 * edge of the band.
 */
function kpiCellLayout(doc, kpi, cellWidth) {
  const textWidth = cellWidth - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  const labelLines = doc.splitTextToSize(String(kpi.label || ''), textWidth);
  doc.setFont('helvetica', 'normal');
  const qualText = String(kpi.qual || '');
  const qualLines = qualText ? doc.splitTextToSize(qualText, textWidth) : [];
  const qualTop = KPI_LABEL_TOP + (labelLines.length - 1) * KPI_LINE + 4.2;
  const bottom = qualLines.length
    ? qualTop + (qualLines.length - 1) * KPI_LINE
    : KPI_LABEL_TOP + (labelLines.length - 1) * KPI_LINE;
  return { labelLines, qualLines, qualTop, bottom, textWidth };
}

/** Height of the KPI band (top edge to last baseline) for space planning. */
function kpiBandHeight(doc, kpis) {
  const cellWidth = contentWidth() / kpis.length;
  return Math.max(...kpis.map((kpi) => kpiCellLayout(doc, kpi, cellWidth).bottom));
}

function drawKpiBand(doc, config, kpis, y) {
  const right = PAGE.width - PAGE.marginRight;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.9);
  doc.line(PAGE.marginLeft, y, right, y);
  const cellWidth = contentWidth() / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = PAGE.marginLeft + idx * cellWidth;
    setFont(doc, 'bold', 16.5, kpi.hot ? CHIP_STYLES.bad.dot : INK);
    if (kpi.value && typeof kpi.value === 'object' && 'from' in kpi.value) {
      // Inherent-to-residual as a drawn arrow (U+2192 is missing in WinAnsi)
      const valueY = y + 12;
      const fromText = String(kpi.value.from);
      doc.text(fromText, x, valueY);
      const arrowX = x + doc.getTextWidth(fromText) + 2.6;
      const arrowY = valueY - 2;
      doc.setDrawColor(...MUTED);
      doc.setFillColor(...MUTED);
      doc.setLineWidth(0.5);
      doc.line(arrowX, arrowY, arrowX + 6.4, arrowY);
      doc.triangle(
        arrowX + 6.4,
        arrowY - 1.5,
        arrowX + 6.4,
        arrowY + 1.5,
        arrowX + 8.6,
        arrowY,
        'F',
      );
      setFont(doc, 'bold', 16.5, kpi.hot ? CHIP_STYLES.bad.dot : INK);
      doc.text(String(kpi.value.to), arrowX + 10.8, valueY);
    } else {
      fitKpiValueFont(doc, kpi.value, cellWidth - 6, kpi.hot ? CHIP_STYLES.bad.dot : INK);
      doc.text(String(kpi.value), x, y + 12);
    }
    const layout = kpiCellLayout(doc, kpi, cellWidth);
    setFont(doc, 'bold', 7.4, FAINT);
    layout.labelLines.forEach((line, lineIdx) =>
      doc.text(line, x, y + KPI_LABEL_TOP + lineIdx * KPI_LINE),
    );
    setFont(doc, 'normal', 7.4, MUTED);
    layout.qualLines.forEach((line, lineIdx) =>
      doc.text(line, x, y + layout.qualTop + lineIdx * KPI_LINE),
    );
  });
}

function drawCoverFooter(doc, config, locale, totalPages) {
  hairline(doc, PAGE.marginLeft, PAGE.footerY - 4, PAGE.width - PAGE.marginRight);
  setFont(doc, 'normal', 7.2, FAINT);
  doc.text(`${config.brandName} · ${L('docType', locale)}`, PAGE.marginLeft, PAGE.footerY);
  const rightParts = [confidentialityLabel(locale), L('pageOf', locale, 1, totalPages)].filter(
    Boolean,
  );
  doc.text(rightParts.join(' · '), PAGE.width - PAGE.marginRight, PAGE.footerY, { align: 'right' });
}

function drawCover(doc, config, model, locale, logoImage, assessmentId) {
  const { stats, provenance } = model;
  const sysData = getSystemData();
  drawBrandRow(doc, config, logoImage, L('docType', locale));

  setFont(doc, 'bold', 21, INK);
  const titleLines = doc.splitTextToSize(reportTitle(locale), contentWidth());
  let y = 48;
  titleLines.forEach((line) => {
    doc.text(line, PAGE.marginLeft, y);
    y += 9.5;
  });

  setFont(doc, 'normal', 10.5, MUTED);
  const subtitleParts = [sysData.name, sysData.owner]
    .map((v) => String(v || '').trim())
    .filter((v) => v && v !== '-');
  const subtitle = subtitleParts.join(' · ') || '–';
  // Max. two lines with a visible '...'; name and owner are complete in the
  // system section.
  clampLines(doc, subtitle, contentWidth(), 2, { raw: true }).lines.forEach((line) => {
    doc.text(line, PAGE.marginLeft, y);
    y += 5.4;
  });

  y += 5;
  const chipLayout = layoutChips(doc, coverChips(stats, locale));
  chipLayout.placed.forEach((chip) => {
    drawChip(doc, chip.x, y + chip.row * (CHIP_HEIGHT + CHIP_ROW_GAP), chip.label, chip.kind);
  });
  y += Math.max(CHIP_HEIGHT, chipLayout.height) + 8;

  const versionLabel = readVersionLabel() || 'v1.0';
  const revision = readReportRevision();
  const riskModel = getActiveRiskModel();
  const modelLabel = scoreFormulaExportText(riskModel, locale) || L('notSpecified', locale);
  // Reader view: a human-readable catalogue state instead of internal
  // identifiers; profile and technical IDs stand in full in the
  // document-information appendix.
  // The catalog version reads as its date ("Stand <day> <month> <year>"), as in the
  // interface; the exact version stays in the JSON export and the evidence package.
  const basisVersion = contentVersionText(provenance.catalogVersion, locale);
  const basisValue = basisVersion.text
    ? L(basisVersion.dated ? 'metaBasisValue' : 'metaBasisVersionValue', locale, basisVersion.text)
    : L('notSpecified', locale);
  const systemTypes = (sysData.systemTypes || []).join(', ') || sysData.type || '–';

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
    [L('metaRiskModel', locale), modelLabel],
    [L('metaBasis', locale), basisValue],
    [L('metaExportDate', locale), fmtLongDateTime(locale)],
  ];
  // The KPI band prefers a fixed height; if the content above grows (pills on
  // two lines, stacked meta values, a long lede), it moves down as long as the
  // wrapped qualifier ends above the footer. Meta grid and lede are budgeted
  // against the lowest band position, so the variable grid height never
  // covers the band.
  const kpis = coverKpis(stats, locale);
  const bandBottomLimit = PAGE.footerY - 8;
  const kpiMaxTop = bandBottomLimit - kpiBandHeight(doc, kpis);
  const metaTop = y + 4;
  // Result in two sentences (state-dependent): the key statement belongs on
  // the cover, not on page 3.
  const coverFit = fitCoverMetaAndLede(
    doc,
    metaRows,
    metaTop,
    summaryLede(stats, locale),
    kpiMaxTop - 6 - 4.8,
  );
  y = drawMetaGrid(doc, metaRows, metaTop, { maxLines: coverFit.maxLines });
  const ledeBottom = drawCoverLede(doc, coverFit.ledeLines, y + 10);
  const kpiY = Math.min(Math.max(236, ledeBottom + 6), kpiMaxTop);
  drawKpiBand(doc, config, kpis, kpiY);
}

/**
 * Sub text for the decision need: the count (critical and high residual
 * risks) stays as is; open residual risks are added descriptively, so
 * "0 kritisch · 0 hoch" is not read as a completed assessment.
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

/** KPI band of the cover (pure, testable). */
function coverKpis(stats, locale) {
  const decisions = stats.criticalResidual + stats.highResidual;
  return [
    {
      value: stats.relevant.length,
      label: L('kpiRelevant', locale),
      qual: L('kpiRelevantQual', locale, catalogCount(stats)),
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
          ? { from: fmtNum(stats.avgInherent, locale), to: fmtNum(stats.avgResidual, locale) }
          : '–',
      label: L('kpiAvg', locale),
      qual: avgQualText(stats, locale),
    },
  ];
}

// ============================================================================
// RUNNING HEADERS / FOOTERS
// ============================================================================

function drawRunningChrome(doc, config, locale, model, sysName, skipHeaderPages = new Set()) {
  const totalPages = doc.getNumberOfPages();
  const right = PAGE.width - PAGE.marginRight;
  const versionLabel = readVersionLabel() || 'v1.0';
  const revision = readReportRevision();
  const footerVersion = contentVersionText(model.provenance.catalogVersion, locale);
  const catalogLabel = footerVersion.text
    ? L(footerVersion.dated ? 'footerCatalog' : 'footerCatalogVersion', locale, footerVersion.text)
    : '';
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      if (!skipHeaderPages.has(page)) {
        const gap = 6;
        const leftWidth = contentWidth() * 0.56;
        const rightWidth = contentWidth() - leftWidth - gap;
        setFont(doc, 'bold', 7.6, INK);
        doc.text(
          fitTextToWidth(doc, `${config.brandName} · ${L('docType', locale)}`, leftWidth),
          PAGE.marginLeft,
          15,
        );
        setFont(doc, 'normal', 7.6, FAINT);
        doc.text(fitTextToWidth(doc, sysName, rightWidth), right, 15, { align: 'right' });
        hairline(doc, PAGE.marginLeft, 18.5, right);
      }

      hairline(doc, PAGE.marginLeft, PAGE.footerY - 4, right);
      setFont(doc, 'normal', 7.2, FAINT);
      const leftMeta = [`${versionLabel} · ${L('revisionShort', locale)} ${revision}`, catalogLabel]
        .filter(Boolean)
        .join(' · ');
      doc.text(leftMeta, PAGE.marginLeft, PAGE.footerY);
      const rightParts = [
        confidentialityLabel(locale),
        L('pageOf', locale, page, totalPages),
      ].filter(Boolean);
      doc.text(rightParts.join(' · '), right, PAGE.footerY, { align: 'right' });
    } else {
      drawCoverFooter(doc, config, locale, totalPages);
    }
  }
}

// ============================================================================
// SECTIONS
// ============================================================================

function drawSystemSection(doc, config, locale, model, sectionNumber) {
  const sysData = getSystemData();
  let y = drawSectionTitle(doc, config, sectionNumber, L('secSystem', locale), PAGE.contentTop);

  // Certifications from the project state (ISO flags)
  const project = getState('project') || {};
  const certifications = [];
  if (project.iso27001) certifications.push('ISO 27001 (Information Security)');
  if (project.iso42001) certifications.push('ISO 42001 (AI Management System)');
  if (project.iso27701) certifications.push('ISO/IEC 27701:2025 (Privacy Information Management)');
  if (project.iec62443)
    certifications.push('ISA/IEC 62443 (Industrial Automation and Control Systems Security)');

  const rows = systemSectionRows(sysData, certifications, model, locale);

  // Shared key/value rows; long values (description, name) continue across
  // pages instead of running over the footer.
  y = drawKeyValueRows(doc, rows, y, { labelWidth: 40 });

  if (model.profile) {
    y += 4;
    y = drawWrapped(
      doc,
      L(
        'profileNote',
        locale,
        model.profile.profiles,
        model.profile.included,
        model.profile.optional,
      ),
      PAGE.marginLeft,
      y,
      contentWidth(),
      { size: 7.8, color: MUTED },
    );
  }
  return y + 6;
}

/**
 * Rows of chapter "System" (pure, testable). With a guided system profile its five answers, the
 * origin and the effect on the threat selection take the place of system type, deployment phase and
 * user group (derived from the profile); without one the rows show those fields.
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
 * when pairs are missing, the population is named.
 */
function avgQualText(stats, locale) {
  if (stats.avgPopulation < stats.relevant.length) {
    return L('kpiAvgQualPopulation', locale, stats.avgPopulation, stats.relevant.length);
  }
  if (!hasMeasurableReduction(stats)) return L('kpiAvgQualNone', locale);
  // A reduction without measure evidence is never named without context.
  return Number(stats.reductionWithoutMeasureCount) > 0
    ? L('kpiAvgQualUnsupported', locale, stats.reductionPercent, stats.reductionWithoutMeasureCount)
    : L('kpiAvgQual', locale, stats.reductionPercent);
}

/** Percentage only when it is a finite number > 0 (never "null Prozent"). */
function hasMeasurableReduction(stats) {
  return Number.isFinite(stats?.reductionPercent) && stats.reductionPercent > 0;
}

/**
 * Sentence on the reduction of the residual risk (pure): the percentage only
 * when measurable; the evidence only as far as measures are documented.
 * Never claims an effect of measures that do not exist.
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
        tFor(key, locale, params),
      ),
    );
  }
  const decisions = stats.criticalResidual + stats.highResidual;
  const decisionText =
    decisions > 0
      ? L('ledeDecisionSome', locale, stats.criticalResidual, stats.highResidual)
      : L('ledeDecisionNone', locale);
  const base = L(
    'ledeCompleteBase',
    locale,
    stats.relevant.length,
    catalogCount(stats),
    decisionText,
  );
  return `${base} ${reductionSentence(stats, locale)}`;
}

const FIG_MIN_HEIGHT = 21;
const FIG_SUB_TOP = 16.6;
const FIG_SUB_LINE = 3.2;
const FIG_PAD_BOTTOM = 3.6;

/**
 * Wrap the card sub text without capping. `fig.sub` is a text or a list of
 * parts (each part starts a line of its own). The height follows from the
 * last line plus padding.
 */
function figBoxLayout(doc, fig, width) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  const parts = (Array.isArray(fig.sub) ? fig.sub : [fig.sub])
    .map((part) => String(part ?? '').trim())
    .filter(Boolean);
  const subLines = parts.flatMap((part) => doc.splitTextToSize(part, width - 7));
  const height = subLines.length
    ? Math.max(FIG_MIN_HEIGHT, FIG_SUB_TOP + (subLines.length - 1) * FIG_SUB_LINE + FIG_PAD_BOTTOM)
    : FIG_MIN_HEIGHT;
  return { subLines, height };
}

/**
 * Figure cards of the management summary (pure, testable). Each panel card
 * computes average and maximum over the same population (all assessed panels
 * of this type) and names it.
 */
function summaryFigures(stats, locale) {
  const relevantCount = stats.relevant.length;
  // A maximum over a panel with open entries is a lower bound.
  const figMax = (panel, excluded) => {
    if (!panel.maxBand) return L('figMaxNone', locale);
    const label = resolveBandLabel(panel.maxBand, tPdf, locale);
    const text = panel.max === null ? label : L('figMax', locale, panel.max, label);
    return excluded > 0
      ? sanitizePdfText(tFor('pdf.analysis.maxIncomplete', locale, { value: text }))
      : text;
  };
  const population = (panel) =>
    relevantCount ? L('figPopulation', locale, panel.population, relevantCount) : '';
  const avgText = (value) =>
    value === null ? L('notRated', locale) : L('avgValue', locale, fmtNum(value, locale));
  const decisions = stats.criticalResidual + stats.highResidual;
  return [
    {
      label: L('figInherent', locale),
      value: avgText(stats.inherentPanel.avg),
      sub: [figMax(stats.inherentPanel, stats.inherentExcluded), population(stats.inherentPanel)],
    },
    {
      label: L('figResidual', locale),
      value: avgText(stats.residualPanel.avg),
      sub: [figMax(stats.residualPanel, stats.residualExcluded), population(stats.residualPanel)],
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
      // Without any measure no "dokumentiert · n ohne Maßnahme".
      sub:
        stats.mitigationCount > 0
          ? L('figMitigationsQual', locale, stats.withoutMitigationCount)
          : L('figMitigationsNone', locale),
    },
  ];
}

function drawFigBox(doc, x, y, width, fig, rowHeight) {
  const layout = figBoxLayout(doc, fig, width);
  const height = Math.max(layout.height, rowHeight || 0);
  if (fig.hot) {
    doc.setFillColor(254, 247, 247);
    doc.setDrawColor(243, 200, 200);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...HAIR);
  }
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, width, height, 1.6, 1.6, 'FD');
  setFont(doc, 'bold', 7, FAINT);
  doc.text(String(fig.label), x + 3.4, y + 5.4);
  setFont(doc, 'bold', 12.5, fig.hot ? CHIP_STYLES.bad.dot : INK);
  doc.text(String(fig.value), x + 3.4, y + 12.4);
  setFont(doc, 'normal', 7.2, MUTED);
  layout.subLines.forEach((line, idx) =>
    doc.text(line, x + 3.4, y + FIG_SUB_TOP + idx * FIG_SUB_LINE),
  );
  return y + height;
}

/** Matrix cells (only for the LTO/VF axes of classic-storage models): count + worst-case band. */
/** Cells by "row|column" value; `axes` are the keys of the row and the column axis. */
export function buildMatrixCells(records, key, axes = ['lto', 'vf']) {
  // Only assessed panels; cell colour = highest band of the cell (like the
  // heatmap in the app and the SVG/DOCX export).
  const order = getRiskBands().map((band) => band.id);
  const cells = new Map();
  records.forEach((record) => {
    const block = record[key] || {};
    if (block.status !== 'assessed') return;
    const lto = toNumberOrNull(block.values?.[axes[0]]);
    const vf = toNumberOrNull(block.values?.[axes[1]]);
    if (lto === null || vf === null) return;
    const mapKey = `${lto}|${vf}`;
    const cell = cells.get(mapKey) || { lto, vf, count: 0, maxScore: null, bandId: null };
    cell.count += 1;
    if (typeof block.score === 'number' && Number.isFinite(block.score)) {
      cell.maxScore = cell.maxScore === null ? block.score : Math.max(cell.maxScore, block.score);
    }
    const id = block.band?.id || null;
    if (id && (cell.bandId === null || order.indexOf(id) > order.indexOf(cell.bandId))) {
      cell.bandId = id;
    }
    cells.set(mapKey, cell);
  });
  return cells;
}

function drawMatrix(doc, config, locale, records, key, title, x, y, gridWidth) {
  setFont(doc, 'bold', 8.6, INK);
  doc.text(title, x, y);
  y += 4;

  const axisLabelWidth = 11;
  const cellGap = 0.9;
  const cellWidth = (gridWidth - axisLabelWidth - cellGap * 4) / 5;
  const cellHeight = 7.6;
  const cells = buildMatrixCells(records, key);
  const model = getActiveRiskModel();
  const axisOf = (key) => (model.axes || []).find((axis) => axis.key === key);
  // Axis names written out in a caption (rows and
  // columns); the ticks carry the bare levels.
  setFont(doc, 'normal', 6.6, MUTED);
  const captionLines = doc.splitTextToSize(
    L(
      'matrixAxes',
      locale,
      axisExportLabel(axisOf('lto'), locale),
      axisExportLabel(axisOf('vf'), locale),
    ),
    gridWidth,
  );
  captionLines.forEach((line, idx) => doc.text(line, x, y + 0.6 + idx * 3));
  y += captionLines.length * 3 + 0.6;
  setFont(doc, 'normal', 6.6, FAINT);
  for (let vf = 0; vf <= 4; vf += 1) {
    const colX = x + axisLabelWidth + vf * (cellWidth + cellGap);
    doc.text(String(vf), colX + cellWidth / 2, y + 2, { align: 'center' });
  }
  y += 4;

  for (let lto = 4; lto >= 0; lto -= 1) {
    const rowY = y + (4 - lto) * (cellHeight + cellGap);
    setFont(doc, 'normal', 6.6, FAINT);
    doc.text(String(lto), x + axisLabelWidth - 1.6, rowY + cellHeight / 2 + 1, {
      align: 'right',
    });
    for (let vf = 0; vf <= 4; vf += 1) {
      const colX = x + axisLabelWidth + vf * (cellWidth + cellGap);
      const cell = cells.get(`${lto}|${vf}`);
      if (cell) {
        const palette = bandStyle(cell.bandId);
        doc.setFillColor(...palette.fill);
        doc.roundedRect(colX, rowY, cellWidth, cellHeight, 0.8, 0.8, 'F');
        setFont(doc, 'bold', 7.6, palette.text);
        doc.text(String(cell.count), colX + cellWidth / 2, rowY + cellHeight / 2 + 1.1, {
          align: 'center',
        });
      } else {
        doc.setFillColor(242, 244, 248);
        doc.roundedRect(colX, rowY, cellWidth, cellHeight, 0.8, 0.8, 'F');
      }
    }
  }
  return y + 5 * (cellHeight + cellGap) + 3;
}

function drawBandLegend(doc, config, locale, y) {
  const model = getActiveRiskModel();
  const ranges = bandRanges(model) || [];
  let x = PAGE.marginLeft;
  ranges.forEach((entry) => {
    const palette = bandStyle(entry.band?.id);
    doc.setFillColor(...palette.fill);
    doc.roundedRect(x, y - 2.6, 3.4, 3.4, 0.6, 0.6, 'F');
    const range =
      entry.min === entry.max
        ? String(entry.max)
        : `${entry.min} ${locale === 'en' ? 'to' : 'bis'} ${entry.max}`;
    const label = `${resolveBandLabel(entry.band, tPdf, locale)} ${range}`;
    setFont(doc, 'normal', 7.2, MUTED);
    doc.text(label, x + 4.6, y);
    x += doc.getTextWidth(label) + 11;
  });
  const formula = scoreFormulaExportText(model, locale, { withRanges: true });
  if (formula) {
    // Written-out formula on its own line: it does not fit next to the band
    // chips.
    return drawWrapped(
      doc,
      L('matrixFormula', locale, formula),
      PAGE.marginLeft,
      y + 4.2,
      contentWidth(),
      {
        size: 7.2,
        color: MUTED,
      },
    );
  }
  return y + 4.6;
}

function drawBandDistributionTable(doc, config, locale, stats, y) {
  // Fallback for configured models without classic storage (e.g. a 3x3 matrix):
  // a band distribution inherent vs. residual instead of the LTO/VF matrix.
  setFont(doc, 'bold', 8.6, INK);
  doc.text(L('bandDistribution', locale), PAGE.marginLeft, y);
  y += 5.5;
  const bands = getActiveRiskModel().bands || [];
  const colWidth = contentWidth() / (bands.length + 1);
  setFont(doc, 'normal', 7.4, FAINT);
  bands.forEach((band, idx) => {
    doc.text(resolveBandLabel(band, tPdf, locale), PAGE.marginLeft + colWidth * (idx + 1), y);
  });
  y += 4.6;
  [
    [L('figInherent', locale), stats.inherentCounts],
    [L('figResidual', locale), stats.residualCounts],
  ].forEach(([label, counts]) => {
    setFont(doc, 'bold', 7.8, INK);
    doc.text(String(label), PAGE.marginLeft, y);
    bands.forEach((band, idx) => {
      setFont(doc, 'normal', 7.8, INK);
      doc.text(String(counts[band.id] || 0), PAGE.marginLeft + colWidth * (idx + 1), y);
    });
    hairline(doc, PAGE.marginLeft, y + 1.8, PAGE.width - PAGE.marginRight);
    y += 6;
  });
  return y + 2;
}

function drawSummarySection(doc, config, locale, model, sectionNumber, startY) {
  const { stats } = model;
  // Continue on the same page when lede + figure boxes + matrix (~120 mm)
  // still fit; otherwise a new page.
  let y = startY + 120 > PAGE.contentBottom ? newPage(doc) : startY + 4;
  // No lede paragraph here: the result summary already stands on the cover;
  // avoid repetition.
  y = drawSectionTitle(doc, config, sectionNumber, L('secSummary', locale), y);
  y += 2;

  const gap = 4.5;
  const boxWidth = (contentWidth() - gap * 3) / 4;
  const figures = summaryFigures(stats, locale);
  // All cards of a row equally tall: height from the longest sub text.
  const rowHeight = Math.max(...figures.map((fig) => figBoxLayout(doc, fig, boxWidth).height));
  figures.forEach((fig, idx) => {
    drawFigBox(doc, PAGE.marginLeft + idx * (boxWidth + gap), y, boxWidth, fig, rowHeight);
  });
  y += rowHeight + 6;

  const relevant = stats.relevant;
  if (usesClassicStorage(getActiveRiskModel())) {
    const matrixGap = 8;
    const gridWidth = (contentWidth() - matrixGap) / 2;
    const matrixTop = y;
    drawMatrix(
      doc,
      config,
      locale,
      relevant,
      'inherent',
      L('matrixInherent', locale),
      PAGE.marginLeft,
      matrixTop,
      gridWidth,
    );
    y = drawMatrix(
      doc,
      config,
      locale,
      relevant,
      'residual',
      L('matrixResidual', locale),
      PAGE.marginLeft + gridWidth + matrixGap,
      matrixTop,
      gridWidth,
    );
    y += 2;
    y = drawBandLegend(doc, config, locale, y);
    y = drawWrapped(doc, L('matrixCellNote', locale), PAGE.marginLeft, y + 1, contentWidth(), {
      size: 7.2,
      color: FAINT,
    });
  } else {
    y = drawBandDistributionTable(doc, config, locale, stats, y);
    y = drawBandLegend(doc, config, locale, y);
  }
  y = drawMatrixExcludedNotes(doc, locale, stats, y);
  return y + 4;
}

/**
 * Heatmap statement below the matrices, identical to the app heatmap and the
 * SVG/DOCX export (same text, same count).
 */
function drawMatrixExcludedNotes(doc, locale, stats, y) {
  const tLocale = (key, params) => tFor(key, locale, params);
  [
    ['inherent', L('matrixInherent', locale), stats.inherentExcluded],
    ['residual', L('matrixResidual', locale), stats.residualExcluded],
  ].forEach(([kind, title, count]) => {
    const text = matrixExcludedNoteText(kind, count, tLocale);
    if (!text) return;
    y = drawWrapped(
      doc,
      sanitizePdfText(`${title}: ${text}`),
      PAGE.marginLeft,
      y + 1,
      contentWidth(),
      { size: 7.4, color: INK },
    );
  });
  return y;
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
          tFor(key, locale, params),
        ),
      ),
    );
  }
  // A reduction without measure evidence is a review point regardless of the
  // band (the same number as the cover chip and the summary).
  const unsupported = Number(stats.reductionWithoutMeasureCount) || 0;
  if (unsupported > 0) {
    items.push(
      L(unsupported === 1 ? 'actionPlausibilityOne' : 'actionPlausibility', locale, unsupported),
    );
  }
  if (stats.mediumPlusWithoutMitigationCount > 0) {
    items.push(L('actionNoMitigation', locale, stats.mediumPlusWithoutMitigationCount));
  }
  const decisions = stats.criticalResidual + stats.highResidual;
  if (decisions > 0) 
    items.push(L(decisions === 1 ? 'actionAcceptOne' : 'actionAccept', locale, decisions));
  if (stats.mitigationCount > 0) items.push(L('actionEffectiveness', locale));
  if (!items.length) items.push(L('actionNone', locale));
  return items;
}

function drawActionsSection(doc, config, locale, model, sectionNumber, y) {
  const items = buildActionItems(model.stats, locale);
  y = drawSectionTitle(
    doc,
    config,
    sectionNumber,
    L('secActions', locale),
    y + 6,
    8 + items.length * 6,
  );
  items.forEach((item) => {
    const itemHeight = measureWrapped(doc, item, contentWidth() - 8, 8.8, 4.4) + 2.2;
    y = ensureRoom(doc, y, itemHeight);
    doc.setFillColor(...config.accentColor);
    doc.circle(PAGE.marginLeft + 1.4, y - 1.1, 0.95, 'F');
    y = drawWrapped(doc, item, PAGE.marginLeft + 5.4, y, contentWidth() - 8, {
      size: 8.8,
      color: INK,
      lineHeight: 4.4,
    });
    y += 2.2;
  });
  return y;
}

// ── Threat cards ────────────────────────────────────────────────────────────

function cardMitigations(record, locale) {
  if (record.plannedTexts.length) {
    return { label: L('plannedLabel', locale), items: record.plannedTexts };
  }
  if (record.recommended.length) {
    return { label: L('recommendedLabel', locale), items: record.recommended.slice(0, 4) };
  }
  return { label: '', items: [] };
}

/**
 * Review note on the card (P1xP2): the residual risk is below the
 * inherent risk without a documented mitigation. measureCard and
 * drawThreatCard share these metrics so the box height matches the drawing.
 */
const CARD_PLAUSIBILITY_SIZE = 8;
const CARD_PLAUSIBILITY_LINE = 3.9;
function cardPlausibilityText(record, locale) {
  if (record.reductionPlannedOnly === true) return L('cardPlannedOnly', locale);
  return record.reductionUnsupported === true ? L('cardPlausibility', locale) : '';
}

const CARD_NAME_LINE = 5.2;
const FACT_LINE = 3.2;
const FACT_MAX_LINES = 4;
const FACT_WIDTHS = [0.13, 0.31, 0.31, 0.25];

/**
 * Card header geometry, shared by measureCard and drawThreatCard so the box
 * height always matches what is drawn: residual pill on the right, "#id"
 * left, the name wrapped line by line in between.
 */
function cardHeaderLayout(doc, record, locale) {
  const width = contentWidth();
  const innerX = PAGE.marginLeft + 6;
  // Pill and colour bar only for an assessed residual; otherwise neutral with
  // status text.
  const residualAssessed = record.residual?.status === 'assessed';
  const band = residualAssessed ? record.residual?.band || null : null;
  const palette = band ? bandStyle(band.id) : NEUTRAL_PILL;
  setFont(doc, 'bold', 8, FAINT);
  const idLabel = `#${record.id}`;
  const idWidth = doc.getTextWidth(idLabel);
  const pillLabel = band
    ? record.residual.score === null
      ? L('residualPillBand', locale, resolveBandLabel(band, tPdf, locale))
      : L('residualPill', locale, record.residual.score, resolveBandLabel(band, tPdf, locale))
    : sanitizePdfText(panelStatusText('residual', record.residual?.status, tPdf));
  setFont(doc, 'bold', 7.6, palette.text);
  const pillWidth = doc.getTextWidth(pillLabel) + 7;
  const pillX = PAGE.marginLeft + width - 6 - pillWidth;
  setFont(doc, 'bold', 10, INK);
  const nameWidth = pillX - innerX - idWidth - 6;
  const nameSuffix = record.custom ? ` · ${L('customBadge', locale)}` : '';
  const nameLines = doc.splitTextToSize(
    sanitizePdfText(`${record.name}${nameSuffix}`),
    Math.max(20, nameWidth),
  );
  return { band, palette, idLabel, idWidth, pillLabel, pillWidth, pillX, nameLines };
}

/**
 * Fact strip: every value may wrap to FACT_MAX_LINES lines; longer values end
 * in a visible '...'. The strip height follows the tallest value.
 */
function cardFactsLayout(doc, record, locale, innerWidth) {
  const model = getActiveRiskModel();
  const facts = [
    [L('factProtection', locale), record.s == null ? L('notRated', locale) : String(record.s)],
    [L('factInherent', locale), scoreBreakdownText(record.inherent, model, locale, 'inherent')],
    [L('factResidual', locale), scoreBreakdownText(record.residual, model, locale, 'residual')],
    [L('factGroup', locale), record.groupLabel || L('notSpecified', locale)],
  ];
  setFont(doc, 'bold', 7.2, INK);
  const laidOut = facts.map(([label, value], idx) => ({
    label,
    lines: clampLines(doc, String(value), innerWidth * FACT_WIDTHS[idx] - 4, FACT_MAX_LINES, {
      raw: true,
    }).lines,
  }));
  const maxLines = Math.max(1, ...laidOut.map((fact) => fact.lines.length));
  const height = Math.max(12.5, 6.8 + maxLines * FACT_LINE + 2);
  return { facts: laidOut, height };
}

function measureCard(doc, record, locale) {
  const innerWidth = contentWidth() - 12;
  const header = cardHeaderLayout(doc, record, locale);
  let height = 10 + Math.max(0, header.nameLines.length - 1) * CARD_NAME_LINE; // Header line
  height += measureWrapped(doc, record.summary, innerWidth, 8.3, 4.05);
  if (record.impact)
    height +=
      measureWrapped(doc, `${L('impactLabel', locale)}: ${record.impact}`, innerWidth, 8.3, 4.05) +
      1;
  // Fact strip: height follows the longest value (up to 3 lines)
  height += cardFactsLayout(doc, record, locale, innerWidth).height + 3.5;
  const plausibility = cardPlausibilityText(record, locale);
  if (plausibility) {
    height +=
      measureWrapped(
        doc,
        plausibility,
        innerWidth,
        CARD_PLAUSIBILITY_SIZE,
        CARD_PLAUSIBILITY_LINE,
      ) + 1.5;
  }
  if (record.justification) {
    height += measureWrapped(doc, record.justification, innerWidth - 2, 8.3, 4.05) + 5.5;
  }
  const mits = cardMitigations(record, locale);
  if (mits.items.length) {
    height += 5;
    mits.items.forEach((item) => {
      height += measureWrapped(doc, item, innerWidth - 6, 8.3, 4.05) + 0.8;
    });
  } else {
    height += 5;
  }
  return height + 8;
}

function drawThreatCard(doc, config, locale, record, y) {
  const cardHeight = measureCard(doc, record, locale);
  const maxCardHeight = PAGE.contentBottom - PAGE.contentTop;
  // Boxed card when it fits here, or when it is at most half a page tall
  // (then it moves to the next page as one box). Taller cards flow open from
  // the current position.
  let boxedMode = true;
  if (y + cardHeight > PAGE.contentBottom) {
    if (cardHeight <= maxCardHeight / 2) {
      y = newPage(doc);
    } else {
      boxedMode = false;
      y = ensureRoom(doc, y, 40);
    }
  }

  const x = PAGE.marginLeft;
  const width = contentWidth();
  const innerX = x + 6;
  const innerWidth = width - 12;
  const header = cardHeaderLayout(doc, record, locale);
  const { band, palette } = header;

  if (boxedMode) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...HAIR);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, width, cardHeight, 1.8, 1.8, 'FD');
    // Left colour bar = residual risk band (strong tone, not the pastel fill)
    const EDGE_COLORS = {
      low: FAINT,
      medium: CHIP_STYLES.warn.dot,
      high: CHIP_STYLES.bad.dot,
      critical: BAND_STYLES.critical.fill,
    };
    doc.setFillColor(...((band && EDGE_COLORS[band.id]) || FAINT));
    doc.rect(x, y, 1.7, cardHeight, 'F');
  }

  let cy = y + 8;
  setFont(doc, 'bold', 8, FAINT);
  doc.text(header.idLabel, innerX, cy);

  // Residual pill on the right
  doc.setFillColor(...palette.fill);
  doc.roundedRect(header.pillX, cy - 4.4, header.pillWidth, 6.4, 3.2, 3.2, 'F');
  setFont(doc, 'bold', 7.6, palette.text);
  doc.text(header.pillLabel, header.pillX + 3.5, cy);

  // Name line by line (a very long name continues across pages in the open
  // card mode).
  setFont(doc, 'bold', 10, INK);
  cy = drawLinesPaged(doc, header.nameLines, {
    x: innerX + header.idWidth + 3,
    y: cy,
    lineHeight: CARD_NAME_LINE,
    beforeLine: () => setFont(doc, 'bold', 10, INK),
  });
  cy = drawWrapped(doc, record.summary, innerX, cy + 1, innerWidth, {
    size: 8.3,
    color: MUTED,
    lineHeight: 4.05,
  });
  if (record.impact) {
    cy = drawWrapped(
      doc,
      `${L('impactLabel', locale)}: ${record.impact}`,
      innerX,
      cy + 1,
      innerWidth,
      {
        size: 8.3,
        color: MUTED,
        lineHeight: 4.05,
        fontStyle: 'italic',
      },
    );
  }

  // Fact strip (values up to 3 lines with visible shortening; the strip
  // height follows the longest value)
  cy += 2;
  const factsLayout = cardFactsLayout(doc, record, locale, innerWidth);
  const factsHeight = factsLayout.height;
  cy = ensureRoom(doc, cy, factsHeight + 1);
  doc.setFillColor(...CARD_FACTS_BG);
  doc.roundedRect(innerX, cy - 1, innerWidth, factsHeight, 1.2, 1.2, 'F');
  let factX = innerX + 3;
  factsLayout.facts.forEach((fact, idx) => {
    setFont(doc, 'bold', 6.8, FAINT);
    doc.text(String(fact.label), factX, cy + 2.8);
    setFont(doc, 'bold', 7.2, INK);
    fact.lines.forEach((line, lineIdx) => doc.text(line, factX, cy + 6.8 + lineIdx * FACT_LINE));
    factX += innerWidth * FACT_WIDTHS[idx];
  });
  cy += factsHeight + 3.5;

  const plausibility = cardPlausibilityText(record, locale);
  if (plausibility) {
    cy = drawWrapped(doc, plausibility, innerX, cy, innerWidth, {
      size: CARD_PLAUSIBILITY_SIZE,
      color: CHIP_STYLES.warn.text,
      lineHeight: CARD_PLAUSIBILITY_LINE,
      // Helvetica-Oblique shares the regular glyph widths, so measureWrapped
      // (regular) and the drawn lines match exactly.
      fontStyle: 'italic',
    });
    cy += 1.5;
  }

  if (record.justification) {
    setFont(doc, 'bold', 7.6, INK);
    cy = ensureRoom(doc, cy, 5);
    doc.text(L('justificationLabel', locale), innerX, cy);
    cy = drawWrapped(doc, record.justification, innerX, cy + 4, innerWidth - 2, {
      size: 8.3,
      color: MUTED,
      lineHeight: 4.05,
    });
    cy += 1.5;
  }

  const mits = cardMitigations(record, locale);
  if (mits.items.length) {
    cy = ensureRoom(doc, cy, 5);
    setFont(doc, 'bold', 7.6, INK);
    doc.text(mits.label, innerX, cy);
    cy += 4;
    mits.items.forEach((item) => {
      const itemHeight = measureWrapped(doc, item, innerWidth - 6, 8.3, 4.05);
      cy = ensureRoom(doc, cy, itemHeight + 0.8);
      setFont(doc, 'normal', 8.3, MUTED);
      doc.text('\u2022', innerX + 1, cy);
      cy = drawWrapped(doc, item, innerX + 5, cy, innerWidth - 6, {
        size: 8.3,
        color: INK,
        lineHeight: 4.05,
      });
      cy += 0.8;
    });
  } else {
    cy = ensureRoom(doc, cy, 5);
    setFont(doc, 'italic', 8.3, FAINT);
    doc.text(L('noMitigations', locale), innerX, cy);
    cy += 4.5;
  }

  return (boxedMode ? Math.max(cy, y + cardHeight) : cy) + 5;
}

function drawThreatsSection(doc, config, locale, model, sectionNumber) {
  const { stats } = model;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secThreats', locale), newPage(doc));
  y = drawWrapped(doc, L('threatsIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;
  // Assessed residual scores first (highest first), then open panels by
  // assessed inherent score; a missing score never counts as 0.
  const rank = (value) => (value === null ? -Infinity : value);
  const sorted = [...stats.relevant].sort((a, b) => {
    const ar = panelScore(a, 'residual');
    const br = panelScore(b, 'residual');
    if ((ar === null) !== (br === null)) return ar === null ? 1 : -1;
    const diff = rank(br) - rank(ar);
    if (diff !== 0) return diff;
    return rank(panelScore(b, 'inherent')) - rank(panelScore(a, 'inherent'));
  });
  sorted.forEach((record) => {
    y = drawThreatCard(doc, config, locale, record, y);
  });
  return y;
}

function drawNotRelevantSection(doc, config, locale, model, sectionNumber) {
  const rows = model.stats.notRelevant;
  if (!rows.length) return;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secNotRelevant', locale), newPage(doc));

  const idWidth = 12;
  const nameWidth = 52;
  const justWidth = contentWidth() - idWidth - nameWidth - 6;
  setFont(doc, 'bold', 7, FAINT);
  doc.text(L('colNo', locale), PAGE.marginLeft + 1.5, y);
  doc.text(L('colThreat', locale), PAGE.marginLeft + idWidth + 2, y);
  doc.text(L('colJustification', locale), PAGE.marginLeft + idWidth + nameWidth + 4, y);
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(PAGE.marginLeft, y + 2, PAGE.width - PAGE.marginRight, y + 2);
  y += 7;

  rows.forEach((record, idx) => {
    const justification =
      record.nonRelevanceJustification || record.justification || L('noJustification', locale);
    // Measured in the drawing style of each column (name bold, rationale normal)
    setFont(doc, 'bold', 8.2, INK);
    const nameLines = doc.splitTextToSize(sanitizePdfText(String(record.name)), nameWidth - 2);
    setFont(doc, 'normal', 8.2, MUTED);
    const justLines = doc.splitTextToSize(sanitizePdfText(String(justification)), justWidth);
    // A very long rationale continues across pages.
    y = drawRowPaged(
      doc,
      y,
      [
        {
          x: PAGE.marginLeft + 1.5,
          lines: [`#${record.id}`],
          repeatOnContinue: true,
          font: ['bold', 8.2, FAINT],
        },
        { x: PAGE.marginLeft + idWidth + 2, lines: nameLines, font: ['bold', 8.2, INK] },
        {
          x: PAGE.marginLeft + idWidth + nameWidth + 4,
          lines: justLines,
          font: ['normal', 8.2, MUTED],
        },
      ],
      { lineHeight: 3.9, padBottom: 3, rectTop: 3.4, minHeight: 0, zebra: idx % 2 === 0 },
    );
  });
}

function drawOpenSection(doc, config, locale, model, sectionNumber) {
  const rows = model.stats.open;
  if (!rows.length) return;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secOpen', locale), newPage(doc));
  y = drawWrapped(doc, L('openIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 3;
  rows.forEach((record) => {
    // The name is wrapped in full instead of being silently cut to its first
    // line.
    setFont(doc, 'normal', 8.2, INK);
    const nameLines = doc.splitTextToSize(
      sanitizePdfText(String(record.name)),
      contentWidth() - 16,
    );
    y = drawRowPaged(
      doc,
      y,
      [
        {
          x: PAGE.marginLeft + 1.5,
          lines: [`#${record.id}`],
          repeatOnContinue: true,
          font: ['bold', 8.2, FAINT],
        },
        { x: PAGE.marginLeft + 13, lines: nameLines, font: ['normal', 8.2, INK] },
      ],
      { lineHeight: 3.9, padBottom: 1.5, minHeight: 5.4 },
    );
    hairline(doc, PAGE.marginLeft, y - 3.6, PAGE.width - PAGE.marginRight);
  });
}

/**
 * Appendix: document information. Holds the technical provenance details
 * that are deliberately kept off the cover (reader readability) without
 * losing traceability.
 */
function drawDocInfoSection(doc, config, locale, model, sectionNumber, context = {}) {
  const { provenance, profile } = model;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secDocInfo', locale), newPage(doc));
  y = drawWrapped(doc, L('docInfoIntro', locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
  });
  y += 4;
  // Readable catalog and model names; the identifiers stay in JSON.
  const catalogValue = provenance.catalogId
    ? catalogWithVersion(provenance.catalogId, provenance.catalogVersion, locale)
    : L('notSpecified', locale);
  const rows = [
    [
      L('metaVersion', locale),
      `${readVersionLabel() || 'v1.0'} · ${L('revisionShort', locale)} ${readReportRevision()}`,
    ],
    [
      L('metaRiskModel', locale),
      provenance.riskModelId
        ? riskModelDisplayName(provenance.riskModelId, locale)
        : L('notSpecified', locale),
    ],
    [L('docInfoCatalog', locale), catalogValue],
    [
      L('docInfoProfile', locale),
      profile?.profiles ? `${profile.profiles} (${profile.included} + ${profile.optional})` : '–',
    ],
    // The fingerprint stays in the appendix as a verification code
    // without its algorithm prefix; it ties the report to the JSON export and the evidence package.
    [L('metaFingerprint', locale), verificationCode(provenance.fingerprint) || '–'],
    [L('metaTemplate', locale), REPORT_V2_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), formatDateTime(locale, config)],
  ];
  rows.push(...docInfoIdentifierRows(locale, context.identifiers));
  const glyphRow = docInfoGlyphRow(locale, context.glyphStats);
  if (glyphRow) rows.push(glyphRow);
  // Measure traceability: always here, never in the measures section.
  rows.push(...measureTraceRows(context.measures, locale, L('docInfoMeasureTrace', locale)));
  // Values wrap, so long fingerprints/profiles stay within the right margin.
  drawKeyValueRows(doc, rows, y, { labelWidth: 48 });
}

/**
 * Legal notices in this layout: the shared i18n texts with the report
 * typography, the normal running header and compact line spacing.
 */
function drawLegalSectionV2(doc, config) {
  let y = drawSectionTitle(
    doc,
    config,
    '',
    keyText('pdf.shared.legalNoticeTitle', 'Important Legal Notice'),
    newPage(doc),
  );
  const sections = [1, 2, 3, 4, 5]
    .map((n) => ({
      title: keyText(`pdf.shared.legalSection${n}Title`, ''),
      text: keyText(`pdf.shared.legalSection${n}Text`, ''),
    }))
    .filter((section) => section.title || section.text);
  sections.forEach((section) => {
    y = ensureRoom(doc, y, 16);
    setFont(doc, 'bold', 9, INK);
    doc.text(section.title, PAGE.marginLeft, y);
    y = drawWrapped(doc, section.text, PAGE.marginLeft, y + 4.8, contentWidth(), {
      size: 8.4,
      color: MUTED,
      lineHeight: 4.2,
    });
    y += 4.5;
  });
  const closing = keyText('pdf.shared.legalClosing', '');
  if (closing) {
    drawWrapped(doc, closing, PAGE.marginLeft, y + 2, contentWidth(), {
      size: 8.4,
      color: MUTED,
      lineHeight: 4.2,
      fontStyle: 'italic',
    });
  }
}

function drawGovernanceSection(doc, config, locale, model, sectionNumber) {
  const withMappings = model.stats.relevant.filter((record) => record.mappings.length);
  if (!withMappings.length) return;
  let y = drawSectionTitle(doc, config, sectionNumber, L('secGovernance', locale), newPage(doc));
  const catalogLabel = model.provenance.catalogId
    ? catalogWithVersion(model.provenance.catalogId, model.provenance.catalogVersion, locale)
    : L('notSpecified', locale);
  y = drawWrapped(
    doc,
    L('governanceIntro', locale, catalogLabel),
    PAGE.marginLeft,
    y,
    contentWidth(),
    {
      size: 8.4,
      color: MUTED,
    },
  );
  y += 4;
  withMappings.forEach((record, recordIdx) => {
    // Governance references read as a calm, indented label/value list.
    // A thin separator stands ONLY between two threats (not before the first
    // and not after every framework line) and only when it fits on the current
    // page, so a line never stands at the top of a page.
    if (recordIdx > 0 && y + 14 <= PAGE.contentBottom) {
      hairline(doc, PAGE.marginLeft, y, PAGE.width - PAGE.marginRight);
      y += 4.2;
    }
    y = ensureRoom(doc, y, 12);
    setFont(doc, 'bold', 8.6, INK);
    // '#id Name' wraps instead of running over the right margin (long custom
    // threat names).
    y = drawLinesPaged(
      doc,
      doc.splitTextToSize(sanitizePdfText(`#${record.id} ${record.name}`), contentWidth()),
      { x: PAGE.marginLeft, y, lineHeight: 4.6, beforeLine: () => setFont(doc, 'bold', 8.6, INK) },
    );
    record.mappings.forEach((mapping, mappingIdx) => {
      const fields = referenceEvidenceDisplayFields(mapping, locale);
      const labelWidth = 42;
      const lineHeight = 3.45;
      doc.setFontSize(7.1);
      const mappingHeight = fields.reduce((height, field) => {
        const valueWidth = field.label ? contentWidth() - labelWidth - 3 : contentWidth() - 4;
        const valueLines = doc.splitTextToSize(sanitizePdfText(field.value), valueWidth);
        return height + Math.max(1, valueLines.length) * lineHeight + 1.1;
      }, 1.4);
      const previousY = y;
      y = ensureRoom(
        doc,
        y,
        Math.min(mappingHeight + (mappingIdx > 0 ? 3 : 0), PAGE.contentBottom - PAGE.contentTop),
      );
      const movedToNextPage = y < previousY;
      if (mappingIdx > 0 && !movedToNextPage) {
        doc.setDrawColor(...HAIR);
        doc.setLineWidth(0.12);
        doc.line(PAGE.marginLeft + 1, y - 1.5, PAGE.width - PAGE.marginRight, y - 1.5);
        y += 1.6;
      }
      fields.forEach((field) => {
        const labelText = field.label ? `${sanitizePdfText(field.label)}:` : '';
        const valueWidth = labelText ? contentWidth() - labelWidth - 3 : contentWidth() - 4;
        doc.setFontSize(7.1);
        const valueLines = doc.splitTextToSize(sanitizePdfText(field.value), valueWidth);
        const blockHeight = Math.max(1, valueLines.length) * lineHeight;
        y = ensureRoom(doc, y, blockHeight + 1.2);
        if (labelText) {
          setFont(doc, 'bold', 7.1, MUTED);
          doc.text(labelText, PAGE.marginLeft + 2, y);
        }
        setFont(doc, 'normal', 7.1, INK);
        const valueX = labelText ? PAGE.marginLeft + labelWidth : PAGE.marginLeft + 2;
        valueLines.forEach((line, lineIdx) => doc.text(line, valueX, y + lineIdx * lineHeight));
        y += blockHeight + 1.1;
      });
      y += 1.4;
    });
    y += 2.4;
  });
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

// ============================================================================
// VERSION COMPARISON (step-4 compare)
// ============================================================================

/** UI-language text with an English fallback (for toasts). */
function uiText(key, fallback) {
  const value = t(key);
  return value && value !== key ? value : fallback;
}

/**
 * Ensures that the step-4 comparison state is loaded and current: without a
 * loaded baseline the export stops with a user notice; otherwise the
 * comparisonResults are refreshed through the step-4 calculator.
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
    const { calculateComparison } = await import('../../steps/step4-compare.js');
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

/** Dictionary key of a row whose residual risk stayed the same while other values changed. */
export const cmpValueChangeKey = (row) =>
  row.valueChange === 'inherent' || row.valueChange === 'protection'
    ? `comparison.values.${row.valueChange}`
    : 'comparison.values.axes';

/** Note for a comparison across two catalogues that use a number for different threats. */
export const cmpReplacedText = (cmp, locale) =>
  tFor(cmp.replacedCount === 1 ? 'comparison.replacedOne' : 'comparison.replaced', locale, {
    n: cmp.replacedCount,
  });

/** Status label (relevant / not relevant / open) for the status change column. */
function cmpStatusLabel(value, locale) {
  if (value === true) return L('cmpRelevant', locale);
  if (value === false) return L('cmpNotRelevant', locale);
  return L('cmpOpen', locale);
}

/**
 * Comparison model from the step-4 state: only real differences
 * (deltaType !== 'same'), names resolved in the report language.
 *
 * @param {string} locale
 * @param {Array} records - threat records (for name/ID resolution)
 * @returns {{ rows: Array, counts: Object, baselineName: string,
 *   baselineVersion: string, currentName: string, currentVersion: string }}
 */
export function buildCompareV2Model(locale, records, given = null) {
  const compareState = getState('compare') || {};
  // `given` (optional, DOM-free): comparison rows and baseline handed over by the ui-v2 interface
  // from its own comparison model; without it the step-4 state is read.
  const source = Array.isArray(given?.results) ? given.results : compareState.comparisonResults;
  const results = (Array.isArray(source) ? source : []).filter(
    (item) => item && item.deltaType !== 'same',
  );
  const baseline = (given ? given.baseline : compareState.baselineData) || {};

  const byKey = new Map();
  (records || []).forEach((record) => {
    byKey.set(String(record.id), record);
    if (record.stableId) byKey.set(String(record.stableId), record);
  });

  const resolveName = (item, record) => {
    if (record?.name) return String(record.name);
    if (item.replaced) {
      const named = item.nameKey ? tFor(item.nameKey, locale) : '';
      return String(named && named !== item.nameKey ? named : item.name || '');
    }
    const rawId = String(item.threatId || item.id || '').trim();
    const stableMatch = rawId.match(/^T-(\d{1,4})$/i);
    const stable = stableMatch
      ? `T-${stableMatch[1].padStart(3, '0')}`
      : Number.isInteger(Number(rawId)) && Number(rawId) > 0
        ? `T-${String(Number(rawId)).padStart(3, '0')}`
        : '';
    if (stable) {
      const key = `threat.${stable}.name`;
      const translated = tFor(key, locale);
      if (translated && translated !== key) return translated;
    }
    return String(item.name || rawId || '');
  };

  const rows = results.map((item) => {
    const rawId = String(item.threatId || item.id || '');
    const found = byKey.get(rawId) || byKey.get(rawId.replace(/^T-0*/, ''));
    // A threat of the baseline can carry the number of another threat of today.
    const other = item.replaced === true && item.deltaType === 'removed';
    const record = !other && Boolean(found?.custom) === Boolean(item.custom) ? found : null;
    return {
      id: String(record?.id || rawId).replace(/^T-0*/, ''),
      name: sanitizePdfText(resolveName(item, record)),
      deltaType: String(item.deltaType || ''),
      baselineScore: item.baseline?.score,
      currentScore: item.current?.score,
      baselineRelevant: item.baseline?.relevant,
      currentRelevant: item.current?.relevant,
      baselineResidualStatus: item.baseline?.residualStatus || null,
      currentResidualStatus: item.current?.residualStatus || null,
      delta: typeof item.delta === 'number' ? item.delta : null,
      valueChange: item.valueChange || null,
      hasCard: Boolean(record),
      baselineInherent: item.baseline?.inherentScore ?? null,
      currentInherent: item.current?.inherentScore ?? null,
      baselineInherentStatus: item.baseline?.inherentStatus || null,
      currentInherentStatus: item.current?.inherentStatus || null,
    };
  });

  const countOf = (type) => rows.filter((row) => row.deltaType === type).length;
  return {
    rows,
    // Numbers that stand for another threat in the baseline than today.
    replacedCount: results.filter((item) => item.replaced && item.deltaType === 'removed').length,
    counts: {
      worse: countOf('worse'),
      better: countOf('better'),
      status: countOf('status'),
      values: countOf('values'),
      added: countOf('added'),
      removed: countOf('removed'),
    },
    baselineName: exportValueOrEmpty(baseline.projectName, locale),
    // Version plus state date: equal version labels stay distinguishable.
    baselineVersion: versionWithDate(baseline.version, baseline.exportDate, locale),
    currentName: exportValueOrEmpty(getSystemData().name, locale),
    currentVersion: versionWithDate(readVersionLabel() || 'v1.0', pdfNow(), locale),
  };
}

/**
 * Version label plus state date in words ("v1.0, 7. November 2026"). The
 * comparison view of the interface keeps its own short form; the document
 * uses the one date style of the documents.
 */
function versionWithDate(version, date, locale) {
  const plain = exportValueOrEmpty(version, locale);
  const text = date ? formatExportDateTime(date, locale, { time: false }) : '';
  return text ? `${plain}, ${text}` : plain;
}

/** Maximum name lines of a comparison row (visible shortening). */
const CMP_NAME_MAX_LINES = 12;

/** Small drawn arrow (U+2192 is missing in WinAnsi), returns the end width. */
function drawCmpArrow(doc, x, y, color) {
  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  doc.setLineWidth(0.4);
  doc.line(x, y, x + 3.4, y);
  doc.triangle(x + 3.4, y - 1.1, x + 3.4, y + 1.1, x + 5, y, 'F');
  return 5.8;
}

/**
 * Text colour per delta direction. Deliberate semantics (descriptive GRC
 * wording): `worse` and `added` carry the attention signal (higher or new
 * risk), `better` the ok signal. `removed` stays NEUTRAL: a dropped
 * catalogue entry is no improvement, only a change in the inventory.
 */
function cmpRowColor(deltaType) {
  if (deltaType === 'worse' || deltaType === 'added') return CHIP_STYLES.bad.text;
  if (deltaType === 'better') return CHIP_STYLES.ok.text;
  return INK;
}

/**
 * Version comparison section: header line (current vs. baseline), counter
 * line, delta table (#, threat, baseline, current, delta, change).
 * Differences only; unchanged entries are deliberately not listed.
 */
function drawCompareSection(doc, config, locale, cmp, sectionNumber) {
  let y = drawSectionTitle(doc, config, sectionNumber, L('cmpTitle', locale), newPage(doc));

  y = drawWrapped(
    doc,
    L('cmpVs', locale, cmp.currentName, cmp.currentVersion, cmp.baselineName, cmp.baselineVersion),
    PAGE.marginLeft,
    y,
    contentWidth(),
    { size: 8.8, fontStyle: 'bold', color: INK },
  );
  y = drawWrapped(doc, L('cmpIntro', locale), PAGE.marginLeft, y + 1, contentWidth(), {
    size: 8.2,
    color: MUTED,
  });
  if (cmp.replacedCount) {
    y = drawWrapped(doc, cmpReplacedText(cmp, locale), PAGE.marginLeft, y + 1, contentWidth(), {
      size: 8.2,
      color: INK,
    });
  }
  y += 2;

  if (!cmp.rows.length) {
    return drawWrapped(doc, L('cmpNone', locale), PAGE.marginLeft, y + 2, contentWidth(), {
      size: 8.4,
      color: MUTED,
    });
  }

  const countsLine = [
    `${L('cmpWorse', locale)}: ${cmp.counts.worse}`,
    `${L('cmpBetter', locale)}: ${cmp.counts.better}`,
    `${L('cmpStatus', locale)}: ${cmp.counts.status}`,
    `${L('cmpValues', locale)}: ${cmp.counts.values}`,
    `${L('cmpAdded', locale)}: ${cmp.counts.added}`,
    `${L('cmpRemoved', locale)}: ${cmp.counts.removed}`,
  ].join(' · ');
  setFont(doc, 'normal', 8.2, MUTED);
  doc.text(countsLine, PAGE.marginLeft, y + 1.5);
  y += 7;

  const idWidth = 10;
  const scoreWidth = 15;
  const deltaWidth = 13;
  const changeWidth = 42;
  const nameWidth = contentWidth() - idWidth - scoreWidth * 2 - deltaWidth - changeWidth - 8;
  const xName = PAGE.marginLeft + idWidth + 2;
  const xBase = xName + nameWidth + 2;
  const xCur = xBase + scoreWidth;
  const xDelta = xCur + scoreWidth;
  const xChange = xDelta + deltaWidth;

  const drawTableHeader = (headY) => {
    setFont(doc, 'bold', 7, FAINT);
    doc.text(L('colNo', locale), PAGE.marginLeft + 1.5, headY);
    doc.text(L('colThreat', locale), xName, headY);
    doc.text(L('cmpColBaseline', locale), xBase, headY);
    doc.text(L('cmpColCurrent', locale), xCur, headY);
    doc.text(L('cmpColDelta', locale), xDelta, headY);
    doc.text(L('cmpColChange', locale), xChange, headY);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.5);
    doc.line(PAGE.marginLeft, headY + 2, PAGE.width - PAGE.marginRight, headY + 2);
    return headY + 7;
  };
  y = drawTableHeader(y);

  // No value on one side (threat new or out of scope): the cell stays
  // empty, the change column names the reason ("Neu", "Entfallen").
  const scoreText = (value) =>
    value === null || value === undefined || value === '' ? '' : fmtNum(value, locale);
  // An applicable side without an assessed residual names its status
  // ("offen"), never a score.
  const sideText = (score, relevant, status) => {
    if (relevant === true && status && status !== 'assessed') return L('cmpPanelOpen', locale);
    return scoreText(score);
  };
  const panelStateLabel = (relevant, status) => {
    if (relevant !== true) return cmpStatusLabel(relevant, locale);
    if (status === 'assessed') return L('cmpPanelAssessed', locale);
    return L('cmpPanelOpen', locale);
  };

  cmp.rows.forEach((row, idx) => {
    // Measured with the same style the name is drawn in (bold is wider than
    // normal; otherwise long names run into the baseline column).
    setFont(doc, 'bold', 8.2, INK);
    // A comparison row stays one block (arrow/delta columns); an extremely long
    // name is therefore limited to CMP_NAME_MAX_LINES with visible shortening
    // (full text in the threat card or the appendix).
    const nameLines = clampLines(doc, row.name, nameWidth - 2, CMP_NAME_MAX_LINES).lines;
    const rowHeight = Math.max(nameLines.length * 3.9 + 3, 7);
    if (y + rowHeight > PAGE.contentBottom) {
      // Repeat the column header on following pages
      y = drawTableHeader(newPage(doc));
    }
    if (idx % 2 === 0) {
      doc.setFillColor(250, 251, 253);
      doc.rect(PAGE.marginLeft, y - 3.4, contentWidth(), rowHeight, 'F');
    }
    const accent = cmpRowColor(row.deltaType);
    setFont(doc, 'bold', 8.2, FAINT);
    doc.text(`#${row.id || '-'}`, PAGE.marginLeft + 1.5, y);
    setFont(doc, 'bold', 8.2, INK);
    nameLines.forEach((line, lineIdx) => doc.text(line, xName, y + lineIdx * 3.9));
    setFont(doc, 'normal', 8.2, MUTED);
    doc.text(
      sideText(row.baselineScore, row.baselineRelevant, row.baselineResidualStatus),
      xBase,
      y,
    );
    doc.text(
      sideText(row.currentScore, row.currentRelevant, row.currentResidualStatus),
      xCur,
      y,
    );
    setFont(doc, 'bold', 8.2, accent);
    doc.text(
      // Real minus sign; the PDF guard sets it with the WinAnsi glyph.
      row.delta === null
        ? ''
        : `${row.delta > 0 ? '+' : row.delta < 0 ? '\u2212' : ''}${fmtNum(Math.abs(row.delta), locale)}`,
      xDelta,
      y,
    );
    if (row.deltaType === 'status') {
      // Status change: "before -> after" with a drawn arrow. With the same
      // relevance the row names the assessment status of the residual panel.
      const sameRelevance = row.baselineRelevant === row.currentRelevant;
      const fromText = sameRelevance
        ? panelStateLabel(row.baselineRelevant, row.baselineResidualStatus)
        : cmpStatusLabel(row.baselineRelevant, locale);
      const toText = sameRelevance
        ? panelStateLabel(row.currentRelevant, row.currentResidualStatus)
        : cmpStatusLabel(row.currentRelevant, locale);
      setFont(doc, 'normal', 7.6, MUTED);
      doc.text(fromText, xChange, y);
      const arrowX = xChange + doc.getTextWidth(fromText) + 1.6;
      const arrowAdvance = drawCmpArrow(doc, arrowX, y - 1.2, MUTED);
      setFont(doc, 'normal', 7.6, INK);
      doc.text(toText, arrowX + arrowAdvance, y);
    } else {
      setFont(doc, 'normal', 7.6, accent);
      const changeLabel =
        row.deltaType === 'worse'
          ? L('cmpWorse', locale)
          : row.deltaType === 'better'
            ? L('cmpBetter', locale)
            : row.deltaType === 'added'
              ? L('cmpAdded', locale)
              : row.deltaType === 'removed'
                ? L('cmpRemoved', locale)
                : row.deltaType === 'values'
                  ? tFor(cmpValueChangeKey(row), locale)
                  : '';
      doc.text(changeLabel, xChange, y);
    }
    y += rowHeight;
  });
  return y + 4;
}

/**
 * Builds the analysis report and triggers the download.
 *
 * Comparison mode: with `options.compare === true` the step-4 version
 * comparison is rendered as a section of its own (differences only); without
 * a loaded comparison baseline the export stops with a user notice.
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * Byte mode (`returnBytes`) is used by evidence bundles. `measureItems` or a
 * `measureSnapshot` freezes the canonical population so all artifacts can use
 * the same module-scoped IDs.
 *
 * @param {{ compare?: boolean, returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object }} [options]
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateAnalysisReportV2(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const compare = options.compare === true;
  const returnBytes = options.returnBytes === true;
  // Optional, DOM-free handover of the interface: its own comparison rows and baseline.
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

    const { jsPDF } = await loadJsPdf();
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const config = buildReportConfig('analysis');
    config.locale = locale;

    const sysData = getSystemData();
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const model = buildAnalysisV2Model(locale, options);
    // Pre-pass: count transliterated/replaced characters over the
    // rendered sources before the document-information appendix is drawn.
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

    drawCover(doc, config, model, locale, logoImage, assessmentId);

    // Reserve page 2 for the table of contents; the entries are filled with the
    // real page numbers after all sections are rendered.
    doc.addPage();
    const tocPageNumber = doc.getNumberOfPages();
    _tocMarks = [];

    let sectionIdx = 0;
    // Section numbers without a leading zero ("1", not "01")
    const nextNo = () => {
      sectionIdx += 1;
      return String(sectionIdx);
    };
    let appendixIdx = 0;
    // "Anhang A" / "Appendix A" as the number slot of the section titles
    const nextAppendix = () =>
      L('appendixLabel', locale, String.fromCharCode(65 + (appendixIdx += 1) - 1));

    doc.addPage();
    let y = drawSystemSection(doc, config, locale, model, nextNo());
    y = drawSummarySection(doc, config, locale, model, nextNo(), y);
    if (compare) {
      // Version comparison as a section of its own right after the summary
      y = drawCompareSection(
        doc,
        config,
        locale,
        buildCompareV2Model(locale, model.records, givenCompare),
        nextNo(),
      );
    }
    drawActionsSection(doc, config, locale, model, nextNo(), y);
    drawThreatsSection(doc, config, locale, model, nextNo());
    if (model.measures) {
      drawMeasuresSection(doc, config, locale, model.measures, _tocMarks, nextNo(), 'threat');
    }
    // Appendices: letters only for appendices that are actually drawn
    if (model.stats.notRelevant.length)
      drawNotRelevantSection(doc, config, locale, model, nextAppendix());
    if (model.stats.open.length) drawOpenSection(doc, config, locale, model, nextAppendix());
    if (model.stats.relevant.some((record) => record.mappings.length)) {
      drawGovernanceSection(doc, config, locale, model, nextAppendix());
    }
    drawDocInfoSection(doc, config, locale, model, nextAppendix(), {
      identifiers: { assessmentId, appId: sysData.appId, grcRefId: sysData.grcRefId },
      glyphStats,
      measures: model.measures || null,
    });
    drawLegalSectionV2(doc, config);

    drawToc(doc, config, locale, _tocMarks, tocPageNumber);
    applyPdfOutline(doc, _tocMarks);
    _tocMarks = null;
    drawRunningChrome(doc, config, locale, model, sysData.name);

    if (returnBytes) {
      if (options.now instanceof Date) doc.setCreationDate(options.now);
      if (typeof options.fileId === 'string' && /^[a-f0-9]{32}$/i.test(options.fileId))
        doc.setFileId(options.fileId);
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
  }
}

/** Test seam: cover chips, lede and action items without drawing a PDF. */
export const __ANALYSIS_V2_TEST__ = Object.freeze({
  systemSectionRows,
  cardPlausibilityText,
  measureCard,
  drawThreatCard,
  coverChips,
  avgQualText,
  deriveReviewReadiness,
  resolveV2RegisterMeasures,
  coverKpis,
  summaryLede,
  summaryFigures,
  buildActionItems,
  layoutChips,
  kpiCellLayout,
  kpiBandHeight,
  figBoxLayout,
});
