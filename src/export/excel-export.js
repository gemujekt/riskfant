/**
 * @file export/excel-export.js
 * @module export/excel-export
 * @description
 * Excel (.xlsx) and CSV export for assessment data (Threats, EU AI Act, GDPR).
 *
 * Uses SheetJS via the shared `getXLSX()` resolver from export/utils.js.
 *
 * - `downloadBlob()`, `getXLSX()` and `escapeCSV()` live in export/utils.js.
 * - Excel and CSV threat exports share header/row building via `_buildThreatRows()`.
 * - Toasts use `safeToast()` from utils (falls back if the toast is not mounted).
 * - `buildFilename()` produces traceable system/module/timestamp/assessment filenames.
 * - Column widths use `xlsx/workbook-builder.js` helpers.
 * - The GDPR workbook is built in `xlsx/gdpr-workbook.js`, the EU AI Act
 *   workbook in `xlsx/eu-ai-act-workbook.js`.
 */

import { exportFileLabel } from './export-file-names.js';
import { getState } from '../core/state.js';
import { getCurrentLanguage, t, tFor } from '../core/i18n.js';
import { readWorkingCell } from '../core/persistence/assessment-store.js';
import {
  displayDeploymentPhase,
  displaySystemType,
  displayUserGroup,
  readSystemData,
  toFlatSystemData,
} from '../core/system-data.js';
import {
  systemProfileCountsText,
  systemProfileDecision,
  systemProfileExportView,
} from './system-profile-export.js';
import {
  readRuntimeCustomThreats as readThreatRuntimeCustomThreats,
  readRuntimeThreatState,
  readRuntimeTrackedMitigations,
} from '../core/threat-runtime-state.js';
import {
  buildMeasureCsvRows,
  buildModuleMeasureReport,
  buildUnlinkedMeasureCsvRows,
  buildUnlinkedMeasureReport,
  resolveMeasureExportItems,
} from './measure-report-tabular.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from './measure-public-projection.js';
import {
  getXLSX,
  downloadBlob,
  csvToBlob,
  buildFilename,
  safeToast,
  flushExportState,
  resolveDocumentVersionLabel,
  resolveExportAssessmentId,
} from './utils.js';
import {
  THREAT_EXPORT_SCHEMA_VERSION,
  buildPublicThreatExportMatrix,
  buildThreatExportMatrix,
  threatMatrixToDelimitedText,
} from './threat-risk-matrix.js';
import { exportFailureMessage } from './export-failure-message.js';
import {
  referenceEvidenceDisplayIdentifier,
  referenceEvidenceLabels,
} from './reference-evidence-view.js';
import {
  readJustification,
  readNonRelevanceJustification,
  readRelevant,
  readThreatEntry,
} from '../data/threats/state-shape.js';
import { displayPhaseLabel, getCatalog, resolveThreatFromCatalogs } from '../data/threats/index.js';
import { GROUPS } from '../data/threats/groups.js';
import { migrateMassnTrackItem } from '../measures/measure-model.js';
import { confidentialityLabel } from './pdf/report-v2-shared.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { bandRanges, scoreFormulaLabel, usesClassicStorage } from '../data/risk-model/evaluation.js';
import { panelStatusText, resolveThreat } from '../services/threat-assessment-status.js';
import {
  XLSX_STYLE,
  cell,
  row,
  emptyRow,
  xlsxColName,
  sheetFromRows,
} from './xlsx/workbook-builder.js';
import { buildGdprWorkbook } from './xlsx/gdpr-workbook.js';
import { buildAiActWorkbook, buildAiActModel } from './xlsx/eu-ai-act-workbook.js';
import {
  appendModuleMeasureSheets,
  appendUnlinkedMeasureSheet,
} from './xlsx/measure-register-sheet.js';
import { resolveAxisLabel } from '../data/risk-model/axis-label.js';
import {
  exportModuleName,
  exportSheetName,
  finalizeReportWorkbook,
  hasExportValue,
} from './tabular-text.js';
import { decidedCount, decisionsText, releaseRows, releaseSummary } from './release-summary.js';
import { reportChapters } from './report-chapters.js';
import { chosenSectionsText, writtenSections } from './report-sections.js';
import { appendChapterSheets } from './xlsx/chapter-sheets.js';
import { listEntries } from '../utils/text-patterns.js';

// ─── Shared Data Builder ──────────────────────────────────────────────────────

/**
 * Build header and row data for threat exports.
 * Used by both Excel and CSV exporters to avoid duplication.
 *
 * @returns {{ headers: string[], rows: any[][] }} Header row + data rows (no header in rows)
 * @private
 */
function _buildThreatRows(options = {}) {
  return options.public === true ? buildPublicThreatExportMatrix() : buildThreatExportMatrix();
}

// ─── Rich Threat Workbook Builder ─────────────────────────────────────────────

const AUTOSAVE_KEY = 'riskfant_risk_assessment_autosave';

// Report-language override for the threat workbook. When a builder threads an
// explicit `lang` (Evidence-Bundle / reproducible export), every localized
// label below binds to the REPORT language instead of the live UI language,
// so an EN report never carries a DE header. Omitted ->
// `_reportLang` stays null, so the normal interactive XLSX export follows the UI
// language.
let _reportLang = null;

/** Normalize an opt `lang` to 'de'/'en'; anything else -> null (UI language). */
function resolveReportLang(lang) {
  return lang === 'en' || lang === 'de' ? lang : null;
}

/**
 * Run `fn` with the threat-workbook report language pinned to `lang` (when
 * 'de'/'en'), restoring the previous value afterwards. Mirrors the
 * `_reportLang` pattern in xlsx/eu-ai-act-workbook.js so both workbooks thread
 * the report language identically.
 */
function withReportLang(lang, fn) {
  const prev = _reportLang;
  _reportLang = resolveReportLang(lang);
  try {
    return fn();
  } finally {
    _reportLang = prev;
  }
}

function tr(key, fallback) {
  const value = _reportLang ? tFor(key, _reportLang) : t(key);
  return value && value !== key ? value : fallback;
}

/** Translator for shared label helpers, in the language of the workbook like tr(). */
const reportText = (key) => tr(key, key);

function currentLang() {
  if (_reportLang) return _reportLang;
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function localized(de, en) {
  return currentLang() === 'en' ? en : de;
}

/**
 * UI-language download confirmation naming the file. Toasts follow the UI
 * language, not a report language override.
 */
function downloadReadyMessage(key, fallback, filename) {
  const value = t(key, { filename });
  return value && value !== key ? value : fallback.replace('{filename}', filename);
}

function joinList(value, separator = ' | ') {
  if (value == null || value === '') return '';
  if (Array.isArray(value)) {
    return value
      .map((item) => joinList(item, separator))
      .filter(Boolean)
      .join(separator);
  }
  if (typeof value === 'object') {
    if (value.labelKey) {
      const translated = tr(value.labelKey, '');
      if (translated) return translated;
    }
    return String(value.title ?? value.label ?? value.name ?? value.text ?? value.id ?? '').trim();
  }
  return String(value).trim();
}

function catalogText(key, ...fallbacks) {
  if (key) {
    const translated = tr(key, '');
    if (translated) return translated;
  }
  return fallbacks.map((value) => joinList(value)).find(Boolean) || '';
}

function threatNumber(threat) {
  const id = Number(threat?.number ?? threat?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function stableThreatId(threat, id) {
  const raw = String(threat?.id || '').trim();
  if (/^T-\d+/i.test(raw)) return raw.toUpperCase();
  return id ? `T-${String(id).padStart(3, '0')}` : raw;
}

function fallbackThreat(id, catalog = getCatalog()) {
  const n = Number(id);
  const resolved = resolveThreatFromCatalogs(n, [catalog, getCatalog()], {
    includeDefault: 'when-default-basis',
  });
  if (resolved) return resolved;
  return {
    id: Number.isInteger(n) ? n : String(id || ''),
    number: Number.isInteger(n) ? n : null,
    name: `${tr('threat.label', localized('Bedrohung', 'Threat'))} ${id}`,
    description: '',
    phase: '',
    riskType: '',
    custom: true,
  };
}

function readRuntimeCustomThreats() {
  const raw = readThreatRuntimeCustomThreats();
  return Array.isArray(raw) ? raw.filter((item) => threatNumber(item)) : [];
}

function chooseThreatEntry(primary, fallback) {
  if (readRelevant(primary) !== null) return primary;
  if (readRelevant(fallback) !== null) return fallback;
  return primary || fallback || {};
}

function threatEntryFor(threat, storeState, runtimeState) {
  const id = threat?.id || threat?.number;
  return chooseThreatEntry(readThreatEntry(storeState, id), readThreatEntry(runtimeState, id));
}

function activeThreatsForExport(storeState, runtimeState, catalog = getCatalog()) {
  const catalogThreats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  const customThreats = readRuntimeCustomThreats();
  const out = [];
  const seen = new Set();

  [...catalogThreats, ...customThreats].forEach((threat) => {
    const id = threatNumber(threat);
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(threat);
  });

  [storeState, runtimeState].forEach((slice) => {
    if (!slice || typeof slice !== 'object') return;
    Object.entries(slice).forEach(([key, value]) => {
      if (!value || typeof value !== 'object') return;
      const id = Number(String(key).replace(/^T-/i, ''));
      if (!Number.isInteger(id) || id < 1 || seen.has(id)) return;
      seen.add(id);
      out.push(fallbackThreat(id, catalog));
    });
  });

  return out.sort((a, b) => (threatNumber(a) || 0) - (threatNumber(b) || 0));
}

/** System types in the export language (stored values are internal tokens). */
function systemTypesLabel(value) {
  const list = Array.isArray(value) ? value : listEntries(value || '', ',');
  return list
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .map((item) => displaySystemType(item, (key) => tr(key, key)))
    .join(', ');
}

function phaseLabel(threat) {
  return displayPhaseLabel([threat?.phaseId, threat?.phaseLabel, threat?.phase], reportText);
}

function riskTypeLabel(value) {
  const raw = String(value || '').toLowerCase();
  if (raw === 'tech') return localized('Technisch', 'Technical');
  if (raw === 'org') return localized('Organisatorisch', 'Organizational');
  if (raw === 'both') return localized('Technisch + organisatorisch', 'Technical + organizational');
  return joinList(value);
}

/**
 * Risk group label of a threat (groups of data/threats/groups.js) in the report
 * language, with the same mapping as the PDF report. A custom threat without a
 * group yields ''.
 */
function riskGroupLabel(threat) {
  const group = threat?.groupId ? GROUPS[threat.groupId] : null;
  if (!group) return '';
  return tr(group.labelKey, group.fallback || '');
}

function relevanceLabel(value) {
  if (value === true) return localized('Relevant', 'Relevant');
  if (value === false) return localized('Nicht relevant', 'Not relevant');
  return localized('Offen', 'Open');
}

/**
 * Cell style for the band ID of an assessed panel. Without a band (panel not
 * assessed) there is no risk colour and `fallback` stays neutral.
 */
function bandStyle(bandId, fallback = XLSX_STYLE.number) {
  if (!bandId) return fallback;
  return XLSX_STYLE[bandId] || XLSX_STYLE.critical;
}

/** Status row of a panel that is not assessed ("Restrisiko nicht bewertet", ...). */
function panelStatusCellText(panel, statusId) {
  if (!statusId || statusId === 'assessed') return '';
  return panelStatusText(panel, statusId, reportText);
}

/**
 * Score range of a band as text ("0-5", "11"), derived from the active risk
 * model.
 * @param {string} bandId
 * @returns {string}
 */
function riskBandRangeText(bandId) {
  const entry = bandRanges(getActiveRiskModel()).find((r) => r.band.id === bandId);
  if (!entry) return '';
  return entry.min === entry.max
    ? String(entry.max)
    : `${entry.min} ${localized('bis', 'to')} ${entry.max}`;
}

/**
 * Scoring scale row for the summary sheet, driven by the active risk model.
 * Default model: "Score = LTO + VF + S; niedrig 0-5, mittel 6-8, ...".
 */
function scoringScaleText(locale) {
  const model = getActiveRiskModel();
  // Axis names written out: the short forms EW/AN/SB or LTO/VF/S are
  // no labels a reader of the workbook can resolve.
  const formula = scoreFormulaLabel(model, locale, { long: true });
  const to = locale === 'en' ? 'to' : 'bis';
  const parts = bandRanges(model).map(({ band, min, max }) => {
    const label = (
      (band.label && (band.label[locale] || band.label.de)) ||
      band.fallback ||
      band.id
    ).toLowerCase();
    return `${label} ${min === max ? max : `${min} ${to} ${max}`}`;
  });
  const scoreLabel = locale === 'en' ? 'Risk score' : 'Risikowert';
  return `${scoreLabel} = ${formula}; ${parts.join(', ')}`;
}

function recommendedMitigationsText(threat) {
  const entries = Array.isArray(threat?.recommendedMitigations)
    ? threat.recommendedMitigations
    : threat?.mit;
  if (!Array.isArray(entries)) return '';
  return entries
    .map((item) =>
      typeof item === 'string'
        ? item
        : catalogText(item?.labelKey, item?.label, item?.title, item?.text),
    )
    .filter(Boolean)
    .join(' | ');
}

function plannedMitigationDetail(items, own) {
  return items
    .map((item) => {
      const details = [
        item.source
          ? `${localized('Quelle', 'Source')}: ${plannedSourceLabel(item.source, own)}`
          : '',
        item.statusLabel ? `${localized('Status', 'Status')}: ${item.statusLabel}` : '',
        item.owner ? `${localized('Verantwortlich', 'Owner')}: ${item.owner}` : '',
        item.dueDate ? `${localized('Fällig', 'Due')}: ${formatExportDate(item.dueDate)}` : '',
      ].filter(Boolean);
      return details.length ? `${item.text} (${details.join('; ')})` : item.text;
    })
    .join(' | ');
}

/** An own threat has its recommended measures from the user, not from the catalog. */
const recommendationLabel = (own) =>
  own
    ? localized('Empfehlung', 'Recommendation')
    : localized('Katalogempfehlung', 'Catalog recommendation');

/** Origin of a planned mitigation in the export language (never the raw key). */
function plannedSourceLabel(value, own = false) {
  const raw = String(value || '').toLowerCase();
  if (!raw) return '';
  if (raw === 'recommended' || raw === 'catalog')
    return recommendationLabel(own);
  if (raw === 'custom' || raw === 'manual') return localized('Eigene Maßnahme', 'Own mitigation');
  if (raw === 'profile') return localized('Portfolio-Profil', 'Portfolio profile');
  if (raw === 'tracked') return localized('Maßnahmen-Tracking', 'Mitigation tracking');
  return joinList(value);
}

function readTrackedMitigations() {
  const raw = readRuntimeTrackedMitigations();
  return Array.isArray(raw) ? raw : [];
}

function readAutosaveSnapshot() {
  try {
    const raw = readWorkingCell(AUTOSAVE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function parseJson(value, fallback = null) {
  if (!value || typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return [value];
}

function catalogMetaValue(catalog, ...keys) {
  for (const key of keys) {
    const parts = String(key || '')
      .split('.')
      .filter(Boolean);
    let cursor = catalog;
    for (const part of parts) {
      cursor = cursor && typeof cursor === 'object' ? cursor[part] : undefined;
    }
    if (cursor !== undefined && cursor !== null && String(cursor).trim() !== '') {
      return cursor;
    }
  }
  return '';
}

function looksInternalExportValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return false;
  return /(^|[\\/])src[\\/]|node_modules|\.m?js(#|$|[\\/])|[\\/][^\\/]+\.(js|mjs|ts|json)(#|$)/i.test(
    text,
  );
}

function publicCatalogMetaValue(catalog, ...keys) {
  const value = catalogMetaValue(catalog, ...keys);
  return looksInternalExportValue(value) ? '' : value;
}

/** Catalog date: the day of a dated version ("2026.10.24.2") as in the PDF, else its update date. */
function catalogDateValue(catalog) {
  const version = String(
    publicCatalogMetaValue(catalog, 'version', 'catalogVersion', 'meta.version') || '',
  ).trim();
  const m = version.match(/^((?:19|20)\d\d)\.(\d{2})\.(\d{2})(?:\.\d+)?$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return publicCatalogMetaValue(catalog, 'updatedAt', 'lastUpdated', 'meta.updatedAt') || '';
}

function friendlyCatalogName(catalog) {
  const explicit = publicCatalogMetaValue(
    catalog,
    'displayName',
    'title',
    'label',
    'name',
    'meta.displayName',
    'meta.title',
    'meta.name',
  );
  if (explicit) return joinList(explicit);

  const id = publicCatalogMetaValue(catalog, 'catalogId', 'id', 'meta.catalogId');
  if (!id || String(id).trim() === 'riskfant.default') {
    // Neutral name for the default catalog; the internal catalog id is never a label.
    return localized('Standard-Bedrohungskatalog', 'Standard threat catalog');
  }
  return localized('Eigener Bedrohungskatalog', 'Custom threat catalog');
}

function exportLocaleTag() {
  return currentLang() === 'en' ? 'en-GB' : 'de-DE';
}

function exportTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

function parseExportDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatExportDate(value) {
  const date = parseExportDate(value);
  if (!date) return String(value ?? '').trim();
  try {
    return new Intl.DateTimeFormat(exportLocaleTag(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

function formatExportDateTime(value) {
  const date = parseExportDate(value);
  if (!date) return String(value ?? '').trim();
  let formatted = '';
  try {
    formatted = new Intl.DateTimeFormat(exportLocaleTag(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    formatted = date.toLocaleString();
  }
  const zone = exportTimeZone();
  return zone ? `${formatted} (${zone})` : formatted;
}

function readExportCatalog(snapshot = readAutosaveSnapshot()) {
  const candidates = [
    snapshot?.threatProfileState?.sourceCatalog,
    snapshot?.threatCatalog,
    Array.isArray(snapshot?.baseCatalog)
      ? {
          catalogId: snapshot?.threatCatalog?.catalogId || snapshot?.catalogId || 'custom',
          name: snapshot?.threatCatalog?.name || snapshot?.catalogName || '',
          version: snapshot?.threatCatalog?.version || snapshot?.catalogVersion || '',
          updatedAt: snapshot?.threatCatalog?.updatedAt || snapshot?.catalogUpdatedAt || '',
          threats: snapshot.baseCatalog,
        }
      : null,
    getCatalog(),
  ];
  return candidates.find((item) => item && Array.isArray(item.threats)) || getCatalog() || {};
}

/** Guided system profile of the assessment in the export language (null without one). */
function readSystemProfileView(catalog) {
  const lang = currentLang();
  return systemProfileExportView(getState('project')?.systemProfile, catalog, {
    lang,
    translate: (key, params) => tFor(key, lang, params),
  });
}

function threatProfileDecisionFor(
  stableId,
  threat,
  selection,
  isCustom = false,
  systemView = null,
) {
  if (!selection && systemView && !(threat?.custom || isCustom)) {
    const decision = systemProfileDecision(stableId, systemView);
    if (decision) return { ...decision, manual: false, profiles: '' };
  }
  const meta = threat?.applicability?.threatProfileState;
  const manualDecision =
    selection?.manualOverrides?.[stableId] || (meta?.manualOverride ? meta?.decision : '');
  const included = new Set(selection?.includedThreatIds || []);
  const optional = new Set(selection?.optionalThreatIds || []);
  const hidden = new Set(selection?.hiddenThreatIds || []);
  const rawDecision =
    manualDecision ||
    (stableId && included.has(stableId) ? 'include' : '') ||
    (stableId && optional.has(stableId) ? 'optional' : '') ||
    (stableId && hidden.has(stableId) ? 'hidden' : '') ||
    meta?.decision ||
    '';

  const label =
    rawDecision === 'include'
      ? localized('Im Arbeitsset', 'Included in working set')
      : rawDecision === 'optional'
        ? localized('Optional im Arbeitsset', 'Optional in working set')
        : rawDecision === 'hidden'
          ? localized('Durch Profil ausgeblendet', 'Hidden by profile')
          : threat?.custom || isCustom
            ? localized('Eigene Bedrohung', 'Custom threat')
            : '';

  const reason =
    meta?.reason ||
    (rawDecision && selection?.profileLabels?.length
      ? `${localized('Profil', 'Profile')}: ${selection.profileLabels.join(', ')}`
      : '');

  return {
    raw: rawDecision,
    label,
    reason,
    manual: Boolean(manualDecision || meta?.manualOverride),
    profiles: asArray(meta?.profileIds || selection?.profileIds).join(', '),
  };
}

function currentVersionLabel(snapshot = readAutosaveSnapshot()) {
  return resolveDocumentVersionLabel(snapshot, 'v1.0');
}

// Report revision = number of recorded version-history entries (how often the
// assessment changed); the user-facing report version, distinct from any static
// template/schema version. Never below 1 (the current state counts).
function reportRevisionCount(snapshot = readAutosaveSnapshot()) {
  const history = snapshot && typeof snapshot === 'object' ? snapshot.versioning?.history : null;
  return Array.isArray(history) && history.length ? history.length : 1;
}

function assessmentDisplayName(project, system = toFlatSystemData(project)) {
  return String(project?.name || system?.name || '').trim();
}

function flattenObject(value, prefix = '') {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(item)) return [[path, joinList(item, ', ')]];
    if (item && typeof item === 'object') return flattenObject(item, path);
    return [[path, item == null ? '' : String(item)]];
  });
}

function readExportProjectData() {
  const normalized = readSystemData();
  const raw = getState('project') || {};
  return {
    ...normalized,
    iso27001: raw.iso27001 === true,
    iso42001: raw.iso42001 === true,
    iso27701: raw.iso27701 === true,
    iec62443: raw.iec62443 === true,
    contextModules: normalized.contextModules || raw.contextModules || null,
  };
}

function buildThreatExportModel(snapshot = readAutosaveSnapshot(), measureOptions = {}) {
  const storeState = getState('threats') || {};
  const runtimeState = readRuntimeThreatState();
  const project = readExportProjectData();
  const catalog = readExportCatalog(snapshot);
  // A stored system-type preselection never changes the export: every threat is
  // exported and the guided system profile carries the recommendation.
  const profileSelection = null;
  const systemProfileView = readSystemProfileView(catalog);
  const threats = activeThreatsForExport(storeState, runtimeState, catalog);
  const threatByStableId = new Map();
  const threatByNumber = new Map();
  threats.forEach((threat) => {
    const id = threatNumber(threat);
    const stable = stableThreatId(threat, id);
    if (stable) threatByStableId.set(stable, threat);
    if (id) threatByNumber.set(String(id), threat);
  });
  const matrix = buildThreatExportMatrix({
    project,
    system: project,
    state: storeState,
    runtimeState,
    catalog,
    profileSelection,
    // Pass the language pin on to the matrix: currentLang() returns the
    // _reportLang pinned by withReportLang (report export/evidence bundle), or
    // the UI language when unpinned. Otherwise an EN workbook would mix English
    // headers with German record.* contents (riskType, phase, riskGroup).
    language: currentLang(),
    measureItems: resolveMeasureExportItems(measureOptions),
  });
  // Resolve the active risk model once: for models with generic axes
  // (usesClassicStorage false) each row carries the generic axis values (e.g. W/A)
  // for the model-aware main XLSX sheet. Models with the fixed s/lto/vf storage
  // layout use the item.s/inherentLto/... fields.
  const activeRiskModel = getActiveRiskModel();
  const classicRiskStore = usesClassicStorage(activeRiskModel);
  const rows = [];
  const summary = {
    total: 0,
    catalogTotal: Array.isArray(catalog?.threats) ? catalog.threats.length : 0,
    customTotal: 0,
    reviewed: 0,
    relevant: 0,
    notRelevant: 0,
    open: 0,
    lowResidual: 0,
    mediumResidual: 0,
    highResidual: 0,
    criticalResidual: 0,
    residualOpen: 0,
    // Assessed residual in a band outside low/medium/high/critical (custom
    // risk models may define further band ids).
    residualOtherBand: 0,
  };

  (matrix.records || []).forEach((record) => {
    const id = Number(record.threatId);
    const stableId =
      record.stableThreatId || (Number.isInteger(id) ? `T-${String(id).padStart(3, '0')}` : '');
    const threat =
      threatByStableId.get(stableId) || threatByNumber.get(String(record.threatId)) || {};
    const entry =
      parseJson(record.assessmentStateJson, null) ||
      threatEntryFor(threat, storeState, runtimeState) ||
      {};
    const relevant = readRelevant(entry);
    // Score, level and axis values come only from the canonical matrix record
    // (threat-risk-matrix, status resolver). A panel that is not assessed has
    // no score and no level; the level cell names the assessment status instead.
    const inherentStatus = record.inherentAssessmentStatus || '';
    const residualStatus = record.residualAssessmentStatus || '';
    const residualScore = record.residualRiskScore;
    const resolvedPanels = classicRiskStore ? null : resolveThreat(entry, activeRiskModel);
    const genericValues = (panelResult) =>
      panelResult && (panelResult.status === 'assessed' || panelResult.status === 'partial')
        ? panelResult.values
        : null;
    const plannedItems = parseJson(record.plannedMitigationDetailsJson, []);
    const recommendedItems = parseJson(record.openRecommendationsJson, []);
    const frameworkReferences = parseJson(record.frameworkReferencesJson, []);
    const customThreat = String(record.customThreat || '').toLowerCase();
    const isCustom = threat?.custom === true || customThreat === 'ja' || customThreat === 'yes';
    const profile = threatProfileDecisionFor(
      stableId,
      threat,
      profileSelection,
      isCustom,
      systemProfileView,
    );

    summary.total += 1;
    if (isCustom) summary.customTotal += 1;

    if (relevant === true) {
      summary.reviewed += 1;
      summary.relevant += 1;
      // Band counts only for an assessed residual (band ID from the matrix record).
      // Open and partially assessed panels count separately and never as "low".
      // An assessed residual
      // with a band ID outside the four standard levels (custom risk model) counts
      // as assessed in "further levels", never as open.
      if (residualStatus === 'assessed') {
        const bandId = record.residualRiskBand;
        if (bandId === 'critical') summary.criticalResidual += 1;
        else if (bandId === 'high') summary.highResidual += 1;
        else if (bandId === 'medium') summary.mediumResidual += 1;
        else if (bandId === 'low') summary.lowResidual += 1;
        else summary.residualOtherBand += 1;
      } else {
        summary.residualOpen += 1;
      }
    } else if (relevant === false) {
      summary.reviewed += 1;
      summary.notRelevant += 1;
    } else {
      summary.open += 1;
    }

    rows.push({
      id: Number.isFinite(id) ? id : record.threatId,
      stableId,
      stateKey: record.assessmentStateKey || '',
      catalog: isCustom ? localized('Benutzerdefiniert', 'Custom') : friendlyCatalogName(catalog),
      source: isCustom
        ? localized('Eigene Bedrohung', 'Custom threat')
        : localized('Bedrohungskatalog', 'Threat catalog'),
      customThreat: isCustom ? localized('Ja', 'Yes') : localized('Nein', 'No'),
      phase: record.lifecyclePhase || phaseLabel(threat),
      riskType: record.riskType || riskTypeLabel(threat.riskType || threat.type),
      riskGroup: record.riskGroup || riskGroupLabel(threat),
      name:
        record.threatName ||
        catalogText(
          threat.nameKey,
          threat.name,
          threat.title,
          `${tr('threat.label', localized('Bedrohung', 'Threat'))} ${id || record.threatId}`,
        ),
      description:
        record.threatDescription || catalogText(threat.descKey, threat.description, threat.desc),
      relevance: relevanceLabel(relevant),
      relevanceRaw: relevant,
      nonRelevanceReason: record.nonRelevanceJustification || readNonRelevanceJustification(entry),
      s: record.protectionLevelS,
      inherentLto: record.inherentLto,
      inherentVf: record.inherentVf,
      inherentScore: record.inherentRiskScore,
      inherentBandId: inherentStatus === 'assessed' ? record.inherentRiskBand || '' : '',
      inherentStatus,
      inherentBand:
        inherentStatus === 'assessed'
          ? record.inherentRiskLabel
          : panelStatusCellText('inherent', inherentStatus),
      residualLto: record.residualLto,
      residualVf: record.residualVf,
      residualScore,
      residualBandId: residualStatus === 'assessed' ? record.residualRiskBand || '' : '',
      residualStatus,
      residualBand:
        residualStatus === 'assessed'
          ? record.residualRiskLabel
          : panelStatusCellText('residual', residualStatus),
      // Generic axis values (keyed by axis) only for models with generic axes and
      // only for assessed or partially assessed panels (resolver values, null stays
      // empty); otherwise null (= empty cells, as for the s/lto/vf layout).
      modelInherent: genericValues(resolvedPanels?.inherent),
      modelResidual: genericValues(resolvedPanels?.residual),
      plannedMitigations:
        record.plannedMitigations ||
        plannedItems
          .map((item) => item.text)
          .filter(Boolean)
          .join(' | '),
      plannedMitigationDetail: plannedMitigationDetail(plannedItems, isCustom),
      justification: record.riskJustification || readJustification(entry),
      recommendedMitigations:
        record.recommendedMitigations ||
        (relevant === false ? '' : recommendedMitigationsText(threat)),
      recommendedItems,
      frameworkReferences: Array.isArray(frameworkReferences) ? frameworkReferences : [],
      comment: record.comment || entry.comment || '',
      profileDecision: profile.label,
      profileReason: profile.reason,
      profileDecisionRaw: profile.raw,
      profileManual: profile.manual ? localized('Ja', 'Yes') : localized('Nein', 'No'),
      profileIds: profile.profiles,
      plannedItems,
      isCustom,
      entry,
      record,
    });
  });

  return { rows, summary, matrix, catalog, profileSelection, systemProfileView, project };
}

function buildSystemOverviewSheet(XLSX, model, snapshot, { now, lang, included = '', leftOut } = {}) {
  // `now` (when a Date) pins the "Created at" cell so the workbook bytes are
  // reproducible in the Evidence-Bundle / determinism context; omitted -> live
  // wall-clock (`new Date()`) for the normal interactive export.
  // `lang` (when 'de'/'en') is handled via the module-level `_reportLang`
  // override threaded by buildThreatWorkbook; labels keep using `localized()`.
  void lang;
  const createdAt = now instanceof Date ? now : new Date();
  const project = readExportProjectData();
  const system = toFlatSystemData(project);
  const catalog = model.catalog || getCatalog() || {};
  const profile = model.profileSelection || {};
  const assessmentName = assessmentDisplayName(project, system);
  const release = releaseSummary();
  const decided = leftOut('decisions') ? '' : decisionsText(release, currentLang());
  const { summary } = model;
  const rows = [
    [
      cell(
        assessmentName
          ? `${exportModuleName('threat', currentLang())}: ${assessmentName}`
          : `${exportModuleName('threat', currentLang())}: ${localized('Ergebnisse', 'Results')}`,
        XLSX_STYLE.title,
      ),
      '',
      '',
      '',
    ],
    [
      cell(localized('Erstellt am', 'Created at'), XLSX_STYLE.key),
      formatExportDateTime(createdAt),
      cell(localized('Dokumentversion', 'Document version'), XLSX_STYLE.key),
      currentVersionLabel(snapshot),
    ],
    [
      cell(localized('Berichtsrevision', 'Report revision'), XLSX_STYLE.key),
      String(reportRevisionCount(snapshot)),
      cell(localized('Assessment-Kennung', 'Assessment ID'), XLSX_STYLE.key),
      resolveExportAssessmentId({ system: project, now: createdAt }),
    ],
    // Confidentiality label as in the PDF footer: configurable in
    // brand.config.js (pdf.confidentialityLabel; '' = none).
    ...(() => {
      const confidential = confidentialityLabel(
        currentLang(),
        tr('pdf.v2.confidential', localized('Vertraulich', 'Confidential')),
      );
      return confidential
        ? [
            [
              cell(localized('Vertraulichkeit', 'Confidentiality'), XLSX_STYLE.key),
              confidential,
              '',
              '',
            ],
          ]
        : [];
    })(),
    [
      cell(localized('Assessment-Name', 'Assessment name'), XLSX_STYLE.key),
      assessmentName || localized('Unbenanntes Assessment', 'Untitled assessment'),
      cell(localized('Exporttyp', 'Export type'), XLSX_STYLE.key),
      localized('Ergebnisexport', 'Results export'),
    ],
    ...(included
      ? [
          [
            cell(tr('v2.berichte.included', 'Chapters included'), XLSX_STYLE.key),
            cell(included, XLSX_STYLE.wrap),
            '',
            '',
          ],
        ]
      : []),
    emptyRow(4),
  ];
  const head = rows.length;
  const merges = ['A1:D1'];
  const pushSection = (label) => {
    const rowNumber = rows.length + 1;
    rows.push(row([label, '', '', ''], XLSX_STYLE.section));
    merges.push(`A${rowNumber}:D${rowNumber}`);
  };
  const pushMetaHeader = () => {
    rows.push(
      row(
        [localized('Feld', 'Field'), localized('Wert', 'Value'), localized('Hinweis', 'Note'), ''],
        XLSX_STYLE.header,
      ),
    );
  };

  // Details that were not entered are left out.
  const systemRows = [
    [localized('Systemname', 'System name'), system.name || assessmentName],
    [
      localized('Systemtyp', 'System type'),
      systemTypesLabel(project.systemTypes?.length ? project.systemTypes : system.type),
    ],
    [
      localized('Phase', 'Phase'),
      displayDeploymentPhase(system.phase, (key) => tr(key, key)) || system.phase,
    ],
    [
      localized('Nutzergruppen', 'User groups'),
      displayUserGroup(system.users, (key) => tr(key, key)) || system.users,
    ],
    [localized('Verantwortlich', 'Owner'), system.owner],
    [localized('Beschreibung', 'Description'), system.desc],
    ['ISO 27001', project.iso27001],
    ['ISO 42001', project.iso42001],
    ['ISO/IEC 27701:2025', project.iso27701],
    ['ISA/IEC 62443', project.iec62443],
  ].filter(([, value]) => hasExportValue(value));
  if (systemRows.length) {
    pushSection(localized('System', 'System'));
    pushMetaHeader();
    for (const [label, value] of systemRows)
      rows.push([
        cell(label, XLSX_STYLE.key),
        value === true ? localized('Ja', 'Yes') : value,
        '',
        '',
      ]);
    rows.push(emptyRow(4));
  }

  pushSection(localized('Assessment-Status', 'Assessment status'));
  rows.push(
    row(
      [
        localized('Kennzahl', 'Metric'),
        localized('Wert', 'Value'),
        localized('Beschreibung', 'Description'),
        '',
      ],
      XLSX_STYLE.header,
    ),
  );
  rows.push(
    [
      cell(
        localized('Bedrohungen im aktiven Katalog', 'Threats in active catalog'),
        XLSX_STYLE.key,
      ),
      summary.total,
      summary.customTotal
        ? localized('Basis- und benutzerdefinierte Bedrohungen', 'Base and custom threats')
        : '',
      '',
    ],
    [
      cell(localized('Katalog-Bedrohungen', 'Catalog threats'), XLSX_STYLE.key),
      summary.catalogTotal,
      localized('Aktiver Bedrohungskatalog', 'Active threat catalog'),
      '',
    ],
    ...(summary.customTotal
      ? [
          [
            cell(localized('Eigene Bedrohungen', 'Custom threats'), XLSX_STYLE.key),
            summary.customTotal,
            localized(
              'Benutzerdefinierte Bedrohungen im Assessment',
              'User-defined threats in the assessment',
            ),
            '',
          ],
        ]
      : []),
    [
      cell(localized('Bewertet', 'Reviewed'), XLSX_STYLE.key),
      summary.reviewed,
      localized('Relevant oder nicht relevant markiert', 'Marked relevant or not relevant'),
      '',
    ],
    [cell(localized('Relevant', 'Relevant'), XLSX_STYLE.key), summary.relevant, '', ''],
    [
      cell(localized('Nicht relevant', 'Not relevant'), XLSX_STYLE.key),
      summary.notRelevant,
      '',
      '',
    ],
    [cell(localized('Offen', 'Open'), XLSX_STYLE.key), summary.open, '', ''],
    // Levels exist for relevant threats only.
    ...(summary.relevant
      ? [
          [
            cell(localized('Restrisiko niedrig', 'Residual low'), XLSX_STYLE.low),
            summary.lowResidual,
            riskBandRangeText('low'),
            '',
          ],
          [
            cell(localized('Restrisiko mittel', 'Residual medium'), XLSX_STYLE.medium),
            summary.mediumResidual,
            riskBandRangeText('medium'),
            '',
          ],
          [
            cell(localized('Restrisiko hoch', 'Residual high'), XLSX_STYLE.high),
            summary.highResidual,
            riskBandRangeText('high'),
            '',
          ],
          [
            cell(localized('Restrisiko kritisch', 'Residual critical'), XLSX_STYLE.critical),
            summary.criticalResidual,
            riskBandRangeText('critical'),
            '',
          ],
        ]
      : []),
    ...(summary.residualOtherBand
      ? [
          [
            cell(
              localized('Restrisiko in weiteren Stufen', 'Residual in further bands'),
              XLSX_STYLE.key,
            ),
            summary.residualOtherBand,
            localized(
              'Relevant, Restrisiko bewertet in einer Stufe des Risikomodells außerhalb von niedrig bis kritisch',
              'Relevant, residual risk assessed in a risk model band outside low to critical',
            ),
            '',
          ],
        ]
      : []),
    ...(summary.residualOpen
      ? [
          [
            cell(localized('Restrisiko nicht bewertet', 'Residual not assessed'), XLSX_STYLE.open),
            summary.residualOpen,
            localized(
              'Relevant, Restrisiko offen oder teilweise bewertet; in keiner Stufe gezählt',
              'Relevant, residual risk open or partially assessed; counted in no band',
            ),
            '',
          ],
        ]
      : []),
    ...(decided
      ? [
          [
            cell(localized('Entschiedene Restrisiken', 'Decided residual risks'), XLSX_STYLE.key),
            decidedCount(release),
            decided,
            '',
          ],
        ]
      : []),
    ...(leftOut('release') ? [] : releaseRows(currentLang())).map(([label, text]) => [
      cell(label, XLSX_STYLE.key),
      cell(text, XLSX_STYLE.wrap),
      '',
      '',
    ]),
    emptyRow(4),
  );

  pushSection(localized('Exportinformationen', 'Export information'));
  pushMetaHeader();
  rows.push(
    [cell(localized('Katalog', 'Catalog'), XLSX_STYLE.key), friendlyCatalogName(catalog), '', ''],
    // The catalog version is a package version ("2026.11.07.1"); the workbook names the catalog
    // date only, as the interface does. The JSON exports keep the version.
    [
      cell(localized('Katalogstand', 'Catalog date'), XLSX_STYLE.key),
      formatExportDate(catalogDateValue(catalog)),
      '',
      '',
    ],
    ...(model.systemProfileView || profile.profileLabels?.length
      ? [
          [
            cell(
              model.systemProfileView
                ? localized('Systemprofil', 'System profile')
                : localized('Bedrohungsprofil', 'Threat profile'),
              XLSX_STYLE.key,
            ),
            model.systemProfileView
              ? `${model.systemProfileView.labels.join(', ')} (${systemProfileCountsText(model.systemProfileView)})`
              : joinList(profile.profileLabels, ', '),
            '',
            '',
          ],
        ]
      : []),
    [
      cell(localized('Sprache', 'Language'), XLSX_STYLE.key),
      currentLang() === 'en' ? 'English' : 'Deutsch',
      '',
      '',
    ],
    [
      cell(localized('Zeitzone', 'Time zone'), XLSX_STYLE.key),
      exportTimeZone(),
      localized(
        'Für Datums- und Zeitangaben in diesem Export',
        'Used for date/time values in this export',
      ),
      '',
    ],
  );

  return sheetFromRows(XLSX, rows, {
    cols: [28, 54, 36, 28],
    // A wrapped text gets the height it needs from the spreadsheet program.
    rows: rows.map((r, idx) =>
      r[1]?.s === XLSX_STYLE.wrap ? {} : { hpt: idx === 0 ? 26 : 20 },
    ),
    merges,
    freeze: { ySplit: head },
  });
}

/**
 * Sheet of a table over threats. `columns`: [label, width, (item) => cell, optional]. An optional
 * column in which no threat has content is left out, so a part that was not used is not mentioned.
 */
function threatTableSheet(XLSX, { title, note, columns, items, rowHeight }) {
  const text = (value) => String(value?.v ?? value ?? '').trim();
  const shown = columns.filter(
    ([, , cellOf, optional]) => !optional || items.some((item) => text(cellOf(item)) !== ''),
  );
  const lastCol = xlsxColName(shown.length - 1);
  const rows = [
    [cell(title, XLSX_STYLE.title), ...emptyRow(shown.length - 1)],
    [cell(note[0], XLSX_STYLE.key), note[1], ...emptyRow(shown.length - 2)],
    emptyRow(shown.length),
    row(
      shown.map(([label]) => label),
      XLSX_STYLE.header,
    ),
    ...items.map((item) => shown.map(([, , cellOf]) => cellOf(item))),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: shown.map(([, width]) => width),
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : idx === 3 ? 34 : rowHeight })),
    merges: [`A1:${lastCol}1`, `B2:${lastCol}2`],
    freeze: { ySplit: 4 },
    autofilter: `A4:${lastCol}${rows.length}`,
  });
}
const wrapped = (key) => (item) => cell(item[key], XLSX_STYLE.wrap);
const profileColumn = (width) => [
  localized('Profilentscheidung', 'Profile decision'),
  width,
  (item) =>
    cell(
      item.profileDecisionRaw || item.profileReason
        ? [item.profileDecision, item.profileReason].filter(Boolean).join(', ')
        : '',
      XLSX_STYLE.wrap,
    ),
  true,
];
/** "Yes" for an own threat; without one the column is left out. */
const customColumn = (model) => [
  localized('Eigene Bedrohung', 'Custom threat'),
  12,
  (item) => cell(model.summary.customTotal ? item.customThreat : '', XLSX_STYLE.wrap),
  true,
];

function buildDecisionLogSheet(XLSX, model, items) {
  // Score and level only for an assessed residual; otherwise the status.
  const residual = (item) =>
    item.residualBandId && item.residualScore !== ''
      ? `${item.residualScore} (${item.residualBand})`
      : item.residualBand;
  const relevanceStyle = (item) =>
    item.relevanceRaw === true
      ? bandStyle(item.residualBandId, XLSX_STYLE.open)
      : item.relevanceRaw === false
        ? XLSX_STYLE.notRelevant
        : XLSX_STYLE.open;
  return threatTableSheet(XLSX, {
    title: localized('Entscheidungsprotokoll', 'Decision log'),
    note: [
      localized('Inhalt', 'Content'),
      localized(
        'Je Bedrohung die Entscheidung, die Begründung, das Restrisiko und die Maßnahmen.',
        'Per threat: the decision, the rationale, the residual risk and the mitigations.',
      ),
    ],
    items,
    rowHeight: 46,
    columns: [
      [localized('Nr.', 'No.'), 7, (item) => cell(item.id, XLSX_STYLE.number)],
      [localized('Kennung', 'ID'), 12, (item) => cell(item.stableId, XLSX_STYLE.number)],
      [
        localized('Status', 'Status'),
        18,
        (item) => cell(item.relevance, relevanceStyle(item)),
      ],
      [localized('Bedrohung', 'Threat'), 42, wrapped('name')],
      [
        localized('Entscheidung und Begründung', 'Decision and rationale'),
        64,
        (item) =>
          cell(
            item.relevanceRaw === false ? item.nonRelevanceReason : item.justification,
            XLSX_STYLE.wrap,
          ),
        true,
      ],
      [
        localized('Restrisiko', 'Residual risk'),
        18,
        (item) => cell(residual(item), bandStyle(item.residualBandId, XLSX_STYLE.wrap)),
        true,
      ],
      [
        localized('Geplante Maßnahmen', 'Planned mitigations'),
        48,
        wrapped('plannedMitigations'),
        true,
      ],
      [
        localized('Empfohlene Maßnahmen', 'Recommended mitigations'),
        58,
        wrapped('recommendedMitigations'),
        true,
      ],
      profileColumn(38),
      [localized('Quelle', 'Source'), 20, wrapped('source')],
      customColumn(model),
    ],
  });
}

// ─── Risk-assessment sheet: model-aware scoring columns ───────────────────────

/**
 * Scoring column block for models with the fixed s/lto/vf storage layout
 * (riskfant-default and additive models): S, inherent LTO/VF, score/level,
 * residual LTO/VF, score/level, in this fixed order.
 */
export function classicScoringColumns() {
  return {
    // Axis names written out: no EW/AN/SB or LTO/VF/S as labels.
    headers: [
      localized('Schutzbedarf', 'Protection need'),
      localized('Eintrittswahrscheinlichkeit inhärent', 'Inherent likelihood'),
      localized('Ausnutzbarkeit inhärent', 'Inherent exploitability'),
      localized('Risikowert inhärent', 'Inherent risk score'),
      localized('Risikostufe inhärent', 'Inherent risk level'),
      localized('Eintrittswahrscheinlichkeit Restrisiko', 'Residual likelihood'),
      localized('Ausnutzbarkeit Restrisiko', 'Residual exploitability'),
      localized('Risikowert Restrisiko', 'Residual risk score'),
      localized('Risikostufe Restrisiko', 'Residual risk level'),
    ],
    widths: [8, 12, 12, 14, 16, 12, 12, 14, 16],
    cells: (item) => [
      cell(item.s, XLSX_STYLE.number),
      cell(item.inherentLto, XLSX_STYLE.number),
      cell(item.inherentVf, XLSX_STYLE.number),
      cell(item.inherentScore, bandStyle(item.inherentBandId)),
      cell(item.inherentBand, XLSX_STYLE.wrap),
      cell(item.residualLto, XLSX_STYLE.number),
      cell(item.residualVf, XLSX_STYLE.number),
      cell(item.residualScore, bandStyle(item.residualBandId)),
      cell(item.residualBand, XLSX_STYLE.wrap),
    ],
  };
}

/**
 * Scoring column block for risk models with generic axes, e.g. the
 * 3x3 likelihood x impact matrix. One column per shared axis (e.g. S), one
 * inherent and one residual column per panel axis with the descriptor short
 * label, with score/level in between. Values come from the model-aware
 * item.modelInherent/.modelResidual maps (resolver values of assessed or
 * partially assessed panels, otherwise empty).
 */
export function buildGenericScoringColumns(model, lang) {
  // Pure function of (model, lang): the column labels depend only on the given
  // lang (not on currentLang()), so headers and axis short labels always carry
  // the same language and the block stays testable.
  const L = (de, en) => (lang === 'en' ? en : de);
  const sharedAxes = (model.axes || []).filter((a) => a.shared);
  const panelAxes = (model.axes || []).filter((a) => !a.shared);
  const panelLabel = (axis, panel) => {
    const name = resolveAxisLabel(axis, lang);
    if (lang === 'en')
      return `${panel === 'inherent' ? 'Inherent' : 'Residual'} ${name.toLowerCase()}`;
    return `${name} ${panel === 'inherent' ? 'inhärent' : 'Restrisiko'}`;
  };
  const axisCell = (vals, axis) => cell(vals ? vals[axis.key] : '', XLSX_STYLE.number);
  return {
    headers: [
      ...sharedAxes.map((a) => resolveAxisLabel(a, lang)),
      ...panelAxes.map((a) => panelLabel(a, 'inherent')),
      L('Risikowert inhärent', 'Inherent risk score'),
      L('Risikostufe inhärent', 'Inherent risk level'),
      ...panelAxes.map((a) => panelLabel(a, 'residual')),
      L('Risikowert Restrisiko', 'Residual risk score'),
      L('Risikostufe Restrisiko', 'Residual risk level'),
    ],
    widths: [
      ...sharedAxes.map(() => 8),
      ...panelAxes.map(() => 12),
      14,
      16,
      ...panelAxes.map(() => 12),
      14,
      16,
    ],
    cells: (item) => [
      ...sharedAxes.map((a) => axisCell(item.modelInherent, a)),
      ...panelAxes.map((a) => axisCell(item.modelInherent, a)),
      cell(item.inherentScore, bandStyle(item.inherentBandId)),
      cell(item.inherentBand, XLSX_STYLE.wrap),
      ...panelAxes.map((a) => axisCell(item.modelResidual, a)),
      cell(item.residualScore, bandStyle(item.residualBandId)),
      cell(item.residualBand, XLSX_STYLE.wrap),
    ],
  };
}

function buildRiskAssessmentSheet(XLSX, model, items) {
  const activeModel = getActiveRiskModel();
  const lang = currentLang() === 'en' ? 'en' : 'de';
  // Scoring column block per model: the s/lto/vf layout (riskfant-default/additive)
  // keeps its fixed columns; models with generic axes (e.g. iso-3x3) get their axes.
  const scoring = usesClassicStorage(activeModel)
    ? classicScoringColumns()
    : buildGenericScoringColumns(activeModel, lang);
  // Values exist for relevant threats only; with one of them the block stays complete.
  const rated = items.some((item) => item.relevanceRaw === true);
  const relevanceStyle = (item) =>
    item.relevanceRaw === true
      ? XLSX_STYLE.low
      : item.relevanceRaw === false
        ? XLSX_STYLE.notRelevant
        : XLSX_STYLE.open;
  return threatTableSheet(XLSX, {
    title:
      items.length === model.rows.length
        ? localized('Risikobewertung aller Bedrohungen', 'Risk assessment of all threats')
        : localized('Risikobewertung', 'Risk assessment'),
    note: [localized('Bewertungsskala', 'Scoring scale'), scoringScaleText(lang)],
    items,
    rowHeight: 48,
    columns: [
      [localized('Nr.', 'No.'), 6, (item) => cell(item.id, XLSX_STYLE.number)],
      [localized('Kennung', 'ID'), 12, (item) => cell(item.stableId, XLSX_STYLE.number)],
      [localized('Katalog', 'Catalog'), 28, wrapped('catalog')],
      [localized('Phase', 'Phase'), 18, wrapped('phase')],
      [localized('Risikotyp', 'Risk type'), 16, wrapped('riskType')],
      [localized('Risikogruppe', 'Risk group'), 30, wrapped('riskGroup')],
      [localized('Bedrohung', 'Threat'), 36, wrapped('name')],
      [localized('Beschreibung', 'Description'), 64, wrapped('description')],
      [
        localized('Relevanz', 'Relevance'),
        18,
        (item) => cell(item.relevance, relevanceStyle(item)),
      ],
      profileColumn(38),
      [localized('Quelle', 'Source'), 20, wrapped('source')],
      customColumn(model),
      [
        localized('Begründung nicht relevant', 'Not-relevance reason'),
        40,
        wrapped('nonRelevanceReason'),
        true,
      ],
      ...(rated
        ? scoring.headers.map((label, i) => [
            label,
            scoring.widths[i],
            (item) => scoring.cells(item)[i],
          ])
        : []),
      [
        localized('Geplante Maßnahmen', 'Planned mitigations'),
        48,
        wrapped('plannedMitigations'),
        true,
      ],
      [
        localized('Maßnahmen-Details', 'Mitigation details'),
        64,
        wrapped('plannedMitigationDetail'),
        true,
      ],
      [
        localized('Risikobegründung', 'Risk justification'),
        54,
        wrapped('justification'),
        true,
      ],
      [
        localized('Empfohlene Maßnahmen', 'Recommended mitigations'),
        54,
        wrapped('recommendedMitigations'),
        true,
      ],
      [localized('Kommentar', 'Comment'), 32, wrapped('comment'), true],
    ],
  });
}

/** Planned and recommended mitigations of the threats, or null when there are none. */
function buildMitigationPlanSheet(XLSX, items) {
  const headers = [
    localized('Quelle', 'Source'),
    localized('Bedrohung Nr.', 'Threat no.'),
    localized('Kennung', 'ID'),
    localized('Bedrohung', 'Threat'),
    localized('Maßnahme', 'Mitigation'),
    localized('Status', 'Status'),
    localized('Verantwortlich', 'Owner'),
    localized('Fällig', 'Due date'),
  ];
  const rows = [
    [
      cell(localized('Maßnahmenplan', 'Mitigation plan'), XLSX_STYLE.title),
      ...emptyRow(headers.length - 1),
    ],
    row(headers, XLSX_STYLE.header),
  ];

  items.forEach((threat) => {
    threat.plannedItems.forEach((item) => {
      rows.push([
        cell(
          plannedSourceLabel(item.source, threat.isCustom) ||
            localized('Bedrohungsbewertung', 'Threat assessment'),
          XLSX_STYLE.wrap,
        ),
        cell(threat.id, XLSX_STYLE.number),
        cell(threat.stableId, XLSX_STYLE.number),
        cell(threat.name, XLSX_STYLE.wrap),
        cell(item.text, XLSX_STYLE.wrap),
        cell(item.statusLabel || '', XLSX_STYLE.wrap),
        cell(item.owner || '', XLSX_STYLE.wrap),
        cell(formatExportDate(item.dueDate), XLSX_STYLE.wrap),
      ]);
    });
    threat.recommendedItems.forEach((item) => {
      rows.push([
        cell(recommendationLabel(threat.isCustom), XLSX_STYLE.wrap),
        cell(threat.id, XLSX_STYLE.number),
        cell(threat.stableId, XLSX_STYLE.number),
        cell(threat.name, XLSX_STYLE.wrap),
        cell(item.text, XLSX_STYLE.wrap),
        cell(item.statusLabel || localized('Empfohlen', 'Recommended'), XLSX_STYLE.wrap),
        cell('', XLSX_STYLE.wrap),
        cell(formatExportDate(item.dueDate), XLSX_STYLE.wrap),
      ]);
    });
  });

  readTrackedMitigations().forEach((item) => {
    rows.push([
      cell(localized('Maßnahmen-Tracking', 'Mitigation tracking'), XLSX_STYLE.wrap),
      cell('', XLSX_STYLE.number),
      cell('', XLSX_STYLE.number),
      cell(item.name || '', XLSX_STYLE.wrap),
      cell(item.name || '', XLSX_STYLE.wrap),
      cell(tr(`measures.status.${migrateMassnTrackItem(item).status}`, ''), XLSX_STYLE.wrap),
      cell(item.verantwortlich || item.owner || '', XLSX_STYLE.wrap),
      cell(formatExportDate(item.faellig || item.dueDate), XLSX_STYLE.wrap),
    ]);
  });

  if (rows.length === 2) return null;

  return sheetFromRows(XLSX, rows, {
    cols: [22, 10, 12, 40, 56, 18, 24, 16],
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : idx === 1 ? 34 : 42 })),
    merges: ['A1:H1'],
    freeze: { ySplit: 2 },
    autofilter: `A2:H${rows.length}`,
  });
}

function buildCatalogContextRows(model) {
  const catalog = model.catalog || {};
  const profileSelection = model.profileSelection || null;
  const catalogThreats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  const items = [
    ...catalogThreats.map((threat) => ({ threat, custom: false })),
    ...readRuntimeCustomThreats().map((threat) => ({ threat, custom: true })),
  ];
  const seen = new Set();
  return items.flatMap(({ threat, custom }) => {
    const id = threatNumber(threat);
    const stableId = stableThreatId(threat, id);
    const key = stableId || String(id || '');
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const isCustom = custom || threat?.custom === true;
    const profile = threatProfileDecisionFor(
      stableId,
      threat,
      profileSelection,
      isCustom,
      model.systemProfileView,
    );
    return [
      {
        id,
        stableId,
        name: catalogText(
          threat?.nameKey,
          threat?.name,
          threat?.title,
          `${tr('threat.label', localized('Bedrohung', 'Threat'))} ${id || stableId}`,
        ),
        profileDecision: profile.label,
        profileReason: profile.reason,
        profileManual: profile.manual ? localized('Ja', 'Yes') : localized('Nein', 'No'),
        customThreat: isCustom ? localized('Ja', 'Yes') : localized('Nein', 'No'),
      },
    ];
  });
}

function buildCatalogContextSheet(XLSX, model) {
  const catalog = model.catalog || {};
  const profile = model.profileSelection || {};
  const hasProfile = Boolean(model.profileSelection);
  const metaRows = [
    [
      localized('Katalog', 'Catalog'),
      friendlyCatalogName(catalog),
      localized('Threat-Katalog', 'Threat catalog'),
    ],
    [
      localized('Katalogstand', 'Catalog date'),
      formatExportDate(catalogDateValue(catalog)),
      localized('Threat-Katalog', 'Threat catalog'),
    ],
    [
      localized('Lizenz der Katalogtexte', 'License of the catalogue texts'),
      localized(
        'riskfant-Bedrohungskatalog, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/deed.de. Bei Weitergabe beibehalten.',
        'riskfant threat catalogue, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Keep this notice when you pass the file on.',
      ),
      localized('Threat-Katalog', 'Threat catalog'),
    ],
    ...(model.systemProfileView
      ? [
          [
            localized('Systemprofil', 'System profile'),
            model.systemProfileView.labels.join(', '),
            localized('Assessment', 'Assessment'),
          ],
          [
            localized('Empfehlung nach Systemprofil', 'Recommendation by system profile'),
            systemProfileCountsText(model.systemProfileView),
            localized('Assessment', 'Assessment'),
          ],
        ]
      : [
          [
            localized('Threat-Profil angewendet', 'Threat profile applied'),
            hasProfile ? localized('Ja', 'Yes') : localized('Nein', 'No'),
            localized('Assessment', 'Assessment'),
          ],
          [
            localized('Threat-Profil', 'Threat profile'),
            joinList(profile.profileLabels, ', '),
            localized('Assessment', 'Assessment'),
          ],
          [
            localized('Ausgewählte Systemtypen', 'Selected system types'),
            joinList(profile.selectedSystemTypes, ', '),
            localized('Assessment', 'Assessment'),
          ],
        ]),
  ];

  const decisionHeaders = [
    'Stable ID',
    '#',
    localized('Bedrohung', 'Threat'),
    localized('Profilentscheidung', 'Profile decision'),
    localized('Profilgrund', 'Profile reason'),
    localized('Manuell', 'Manual'),
    localized('Custom', 'Custom'),
  ];
  const rows = [
    [
      cell(
        localized(
          'Katalog-, Profil- und Custom-Threat-Kontext',
          'Catalog, profile and custom-threat context',
        ),
        XLSX_STYLE.title,
      ),
      '',
      '',
      '',
      '',
      '',
      '',
    ],
    row(
      [
        localized('Feld', 'Field'),
        localized('Wert', 'Value'),
        localized('Quelle', 'Source'),
        '',
        '',
        '',
        '',
      ],
      XLSX_STYLE.header,
    ),
    ...metaRows.map(([key, value, source]) => [
      cell(key, XLSX_STYLE.key),
      cell(value, XLSX_STYLE.wrap),
      cell(source, XLSX_STYLE.wrap),
      '',
      '',
      '',
      '',
    ]),
    emptyRow(7),
    row(decisionHeaders, XLSX_STYLE.header),
  ];

  buildCatalogContextRows(model).forEach((item) => {
    rows.push([
      cell(item.stableId, XLSX_STYLE.number),
      cell(item.id, XLSX_STYLE.number),
      cell(item.name, XLSX_STYLE.wrap),
      cell(item.profileDecision, XLSX_STYLE.wrap),
      cell(item.profileReason, XLSX_STYLE.wrap),
      cell(item.profileManual, XLSX_STYLE.wrap),
      cell(item.customThreat, XLSX_STYLE.wrap),
    ]);
  });

  return sheetFromRows(XLSX, rows, {
    cols: [18, 14, 46, 28, 64, 12, 12],
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : 32 })),
    merges: ['A1:G1'],
    freeze: { ySplit: metaRows.length + 4 },
    autofilter: `A${metaRows.length + 5}:G${rows.length}`,
  });
}

function buildAuditContextSheet(XLSX, snapshot, model) {
  const project = readExportProjectData();
  const contextRows = flattenObject(project.contextModules || {});
  const versionRows = Array.isArray(snapshot.versioning?.history)
    ? snapshot.versioning.history.map((item, index) => [
        `versioning.history.${index}`,
        `${item.num || ''} ${item.date || ''} ${item.note || ''}`.trim(),
      ])
    : [];
  const autosaveRows = [
    ['autosave.docVersion', snapshot.docVersion || ''],
    ['autosave.exportDate', snapshot.exportDate || ''],
    [
      'autosave.customThreats.count',
      Array.isArray(snapshot.customThreats) ? snapshot.customThreats.length : '',
    ],
    [
      'autosave.massnTrack.count',
      Array.isArray(snapshot.massnTrack) ? snapshot.massnTrack.length : '',
    ],
    [
      'autosave.measures.count',
      Array.isArray(snapshot.measures?.items) ? snapshot.measures.items.length : '',
    ],
    ['matrix.records', model.matrix?.records?.length || 0],
    ['matrix.schema', THREAT_EXPORT_SCHEMA_VERSION],
  ];
  const rawRows = [
    ['project.name', project.name || ''],
    ['project.owner', project.owner || ''],
    ['project.deploymentPhase', project.deploymentPhase || ''],
    ['project.userGroup', project.userGroup || ''],
    ['project.systemTypes', joinList(project.systemTypes, ', ')],
    ['project.industry', project.industry || ''],
    ['assessment.reviewed', model.summary.reviewed],
    ['assessment.relevant', model.summary.relevant],
    ['assessment.notRelevant', model.summary.notRelevant],
    ['assessment.open', model.summary.open],
    ...contextRows.map(([key, value]) => [`contextModules.${key}`, value]),
    ...autosaveRows,
    ...versionRows,
  ];

  const rows = [
    [
      cell(
        localized('Auditkontext und Eingabedetails', 'Audit context and input details'),
        XLSX_STYLE.title,
      ),
      '',
      '',
    ],
    row(
      [localized('Bereich', 'Area'), localized('Schlüssel', 'Key'), localized('Wert', 'Value')],
      XLSX_STYLE.header,
    ),
    ...rawRows.map(([key, value]) => {
      const area = String(key).split('.')[0] || 'runtime';
      return [cell(area, XLSX_STYLE.key), cell(key, XLSX_STYLE.wrap), cell(value, XLSX_STYLE.wrap)];
    }),
  ];

  return sheetFromRows(XLSX, rows, {
    cols: [22, 44, 90],
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : 28 })),
    merges: ['A1:C1'],
    freeze: { ySplit: 2 },
    autofilter: `A2:C${rows.length}`,
  });
}

function rawMatrixColWidth(header) {
  const text = String(header || '').toLowerCase();
  if (text.includes('json')) return 70;
  if (text.includes('beschreibung') || text.includes('description')) return 56;
  if (text.includes('maßnahmen') || text.includes('mitigation')) return 56;
  if (text.includes('mapping')) return 44;
  if (text.includes('system') || text.includes('context')) return 28;
  return 20;
}

function buildRawMatrixSheet(XLSX, model) {
  const matrix = model?.matrix || buildThreatExportMatrix();
  const headers = matrix.headers || [];
  const lastCol = xlsxColName(Math.max(headers.length - 1, 0));
  const rows = [
    [
      cell(localized('Vollständige Rohdatenmatrix', 'Full raw data matrix'), XLSX_STYLE.title),
      ...emptyRow(Math.max(headers.length - 1, 0)),
    ],
    [
      cell(localized('Hinweis', 'Note'), XLSX_STYLE.key),
      localized(
        'Dieses Blatt enthält die kanonische CSV/XLSX-Exportmatrix inklusive Systemkontext, Katalogmetadaten und Bewertungs-State JSON.',
        'This sheet contains the canonical CSV/XLSX export matrix including system context, catalog metadata and assessment-state JSON.',
      ),
      ...emptyRow(Math.max(headers.length - 2, 0)),
    ],
    emptyRow(headers.length || 1),
    row(headers, XLSX_STYLE.header),
    ...(matrix.rows || []).map((dataRow) => dataRow.map((value) => cell(value, XLSX_STYLE.wrap))),
  ];

  return sheetFromRows(XLSX, rows, {
    cols: headers.map(rawMatrixColWidth),
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : idx === 3 ? 34 : 40 })),
    merges: headers.length ? [`A1:${lastCol}1`, `B2:${lastCol}2`] : [],
    freeze: { ySplit: 4 },
    autofilter: headers.length ? `A4:${lastCol}${rows.length}` : '',
  });
}

function auditValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value ?? '';
}

function buildAuditTableSheet(XLSX, title, description, columns, records, cols = []) {
  // `columns` are [recordKey, visible header] pairs: the record keys stay
  // internal, the header row is in the export language.
  const keys = columns.map((column) => (Array.isArray(column) ? column[0] : column));
  const headers = columns.map((column) => (Array.isArray(column) ? column[1] : column));
  const lastCol = xlsxColName(Math.max(headers.length - 1, 0));
  const rows = [
    [cell(title, XLSX_STYLE.title), ...emptyRow(Math.max(headers.length - 1, 0))],
    [
      cell(localized('Zweck', 'Purpose'), XLSX_STYLE.key),
      cell(description, XLSX_STYLE.wrap),
      ...emptyRow(Math.max(headers.length - 2, 0)),
    ],
    emptyRow(headers.length || 1),
    row(headers, XLSX_STYLE.header),
    ...records.map((record) => keys.map((key) => cell(auditValue(record[key]), XLSX_STYLE.wrap))),
  ];

  return sheetFromRows(XLSX, rows, {
    cols: cols.length
      ? cols
      : headers.map((header) => {
          const text = String(header || '').toLowerCase();
          if (
            text.includes('rationale') ||
            text.includes('procedure') ||
            text.includes('criterion') ||
            text.includes('anchor')
          )
            return 58;
          if (
            text.includes('question') ||
            text.includes('description') ||
            text.includes('objective')
          )
            return 54;
          if (text.includes('evidence') || text.includes('implementation')) return 48;
          if (text.includes('id') || text.includes('status') || text.includes('type')) return 18;
          return 28;
        }),
    rows: rows.map((_, idx) => ({ hpt: idx === 0 ? 26 : idx === 3 ? 34 : 38 })),
    merges: headers.length ? [`A1:${lastCol}1`, `B2:${lastCol}2`] : [],
    freeze: { ySplit: 4 },
    autofilter: headers.length ? `A4:${lastCol}${rows.length}` : '',
  });
}

function compactFrameworkReferenceRows(items) {
  return items.flatMap((item) =>
    (Array.isArray(item?.frameworkReferences) ? item.frameworkReferences : [])
      .filter(
        (reference) =>
          reference &&
          String(reference.framework || '').trim() &&
          String(reference.frameworkVersion || '').trim() &&
          String(reference.officialIdentifier || '').trim(),
      )
      .map((reference) => ({
        threatId: item.stableId || item.id || '',
        threatName: item.name || '',
        framework: String(reference.framework).trim(),
        publicationId: String(reference.publicationId || '').trim(),
        publicationLabel: String(reference.publicationLabel || '').trim(),
        frameworkVersion: String(reference.frameworkVersion).trim(),
        officialIdentifier: referenceEvidenceDisplayIdentifier(reference),
      })),
  );
}

function appendReferenceSheet(XLSX, wb, records) {
  const refLabels = referenceEvidenceLabels(currentLang());
  // Column names from the one shared source.
  const columns = [
    ['threatId', refLabels.threatId, 16],
    ['threatName', refLabels.threat, 36],
    ['framework', refLabels.framework, 24],
    ['publicationLabel', refLabels.publication, 38],
    ['frameworkVersion', refLabels.frameworkVersion, 20],
    ['officialIdentifier', refLabels.officialIdentifier, 32],
  ].filter(([key]) => records.some((record) => record[key]));
  XLSX.utils.book_append_sheet(
    wb,
    buildAuditTableSheet(
      XLSX,
      localized('Referenzen auf Rahmenwerke', 'Framework references'),
      localized(
        'Offizielle Referenzen je Bedrohung; nicht aufgelöste und eigene Zuordnungen werden nicht ausgewiesen.',
        'Official references per threat; unresolved and custom mappings are omitted.',
      ),
      columns,
      records,
      columns.map(([, , width]) => width),
    ),
    exportSheetName('frameworkReferences', currentLang()),
  );
}

/**
 * Sheets of the workbook by chapter (export/report-sections.js). The tables over threats hold the
 * relevant ones and, as chapters of their own, the not relevant and the open ones.
 */
function appendThreatWorkbookSheets(XLSX, wb, options = {}) {
  // `now`/`lang` (optional) thread through to the System Overview "Created at"
  // cell and every localized label. When omitted (normal interactive export),
  // the wall-clock + UI language apply. Wrapping the whole build in
  // withReportLang binds the model row labels too, not just the sheet headers.
  const { now, lang, sections = null } = options;
  return withReportLang(lang, () => {
    const shareablePolicy = resolvePublicMeasureDisclosure(options);
    const snapshot = readAutosaveSnapshot();
    const model = buildThreatExportModel(snapshot, options);
    const sheetLang = currentLang();
    const asOf = options.asOf ?? now ?? new Date();
    const measureReport = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('threat', { ...options, asOf }),
      { public: shareablePolicy },
    );
    model.measureReport = measureReport;
    const furtherMeasures = buildUnlinkedMeasureReport({ ...options, asOf });
    const chapters = reportChapters(sheetLang);
    const relevant = model.rows.filter((item) => item.relevanceRaw === true);

    const present = [
      relevant.length && 'register',
      relevant.length && 'cards',
      (measureReport.items.length || furtherMeasures.items.length) && 'measures',
      ...chapters.map((chapter) => chapter.id),
      model.summary.notRelevant && 'notRelevant',
      model.summary.open && 'open',
      compactFrameworkReferenceRows(relevant).length && 'norms',
    ].filter(Boolean);
    const written = new Set(writtenSections('analysis', present, sections));
    /** The threats of the chosen chapters; `own`: chapter of the relevant ones. */
    const threatsOf = (own) =>
      model.rows.filter((item) =>
        written.has(
          item.relevanceRaw === true ? own : item.relevanceRaw === false ? 'notRelevant' : 'open',
        ),
      );
    const append = (sheet, id) =>
      sheet && XLSX.utils.book_append_sheet(wb, sheet, exportSheetName(id, sheetLang));

    append(
      buildSystemOverviewSheet(XLSX, model, snapshot, {
        now,
        lang,
        included: chosenSectionsText('analysis', present, sections, sheetLang),
        leftOut: (id) => Array.isArray(sections) && !sections.includes(id),
      }),
      'systemOverview',
    );
    if (written.has('cards'))
      append(buildDecisionLogSheet(XLSX, model, threatsOf('cards')), 'decisionLog');
    const rated = threatsOf('register');
    if (rated.length) append(buildRiskAssessmentSheet(XLSX, model, rated), 'riskAssessment');
    if (written.has('cards')) append(buildMitigationPlanSheet(XLSX, threatsOf('cards')), 'mitigationPlan');
    if (written.has('measures')) {
      appendModuleMeasureSheets(XLSX, wb, measureReport, {
        module: 'threat',
        lang: sheetLang,
        measureSnapshot: options.measureSnapshot,
        public: shareablePolicy,
      });
      appendUnlinkedMeasureSheet(XLSX, wb, furtherMeasures, {
        lang: sheetLang,
        public: shareablePolicy,
      });
    }
    appendChapterSheets(
      XLSX,
      wb,
      chapters.filter((chapter) => written.has(chapter.id)),
      sheetLang,
    );
    if (written.has('norms'))
      appendReferenceSheet(
        XLSX,
        wb,
        compactFrameworkReferenceRows(
          model.rows.filter((item) => item.relevanceRaw === true || rated.includes(item)),
        ),
      );
    if (!shareablePolicy && options.includeInternalSheets === true) {
      append(buildCatalogContextSheet(XLSX, model), 'catalogContext');
      append(buildAuditContextSheet(XLSX, snapshot, model), 'auditContext');
      append(buildRawMatrixSheet(XLSX, model), 'rawMatrix');
    }
    finalizeReportWorkbook(wb, sheetLang);
    return model;
  });
}

/**
 * Build the Threat-Risk workbook (System Overview, Decision Log, Risk
 * Assessment, Mitigation Plan and audit sheets) WITHOUT downloading. Mirrors
 * buildAiActWorkbook / buildGdprWorkbook so the evidence bundle can collect the
 * workbook bytes via XLSX.write / writeWorkbookBytes.
 *
 * @param {object} XLSX SheetJS-compatible api from getXLSX()
 * @param {object} [options] forwarded to appendThreatWorkbookSheets
 * @param {Date} [options.now] Pins the System Overview "Created at" cell so two
 *   builds for the same instant are byte-identical (Evidence-Bundle / reproducible
 *   export). Omitted -> live `new Date()` (interactive export).
 * @param {'de'|'en'} [options.lang] Report language for every localized label.
 *   Omitted -> follows the live UI language.
 * @param {object[]} [options.measureItems] Frozen canonical measure population.
 * @param {object} [options.measureSnapshot] Frozen cross-format measure snapshot;
 *   when omitted, the interactive offline export reads the canonical store.
 * @param {Date|string|number} [options.asOf] Overdue cut-off (defaults to `now`).
 * @param {string[]|null} [options.sections] Chosen chapters (export/report-sections.js); without a
 *   choice everything the assessment holds.
 * @returns {{ workbook: object, model: object }}
 */
export function buildThreatWorkbook(XLSX, options = {}) {
  const workbook = XLSX.utils.book_new();
  const model = appendThreatWorkbookSheets(XLSX, workbook, options);
  return { workbook, model };
}

async function collectWorkbookMeasureOptions(now) {
  const module = await import('./measure-export-snapshot.js');
  const measureSnapshot = module.requireCompleteMeasureSnapshot(
    await module.collectMeasureExportSnapshot({
      asOf: now,
      strict: true,
    }),
  );
  return { now, measureItems: measureSnapshot.items, measureSnapshot };
}

// ─── Threats → Excel ──────────────────────────────────────────────────────────

/**
 * Export threat assessment data to Excel (.xlsx).
 *
 * @async
 * @returns {Promise<void>}
 */
export async function exportThreatsToExcel() {
  try {
    await flushExportState('threat-xlsx-export');
    const XLSX = await getXLSX();
    safeToast(
      t('expXlsxCreating') || localized('Excel wird erstellt …', 'Creating Excel …'),
      'info',
    );

    const measureOptions = await collectWorkbookMeasureOptions(new Date());
    const wb = XLSX.utils.book_new();
    appendThreatWorkbookSheets(XLSX, wb, measureOptions);
    const filename = buildFilename(exportFileLabel('threat', 'workbook', currentLang()), 'xlsx');
    XLSX.writeFile(wb, filename);

    safeToast(
      downloadReadyMessage(
        'export.success.threatsXlsx',
        'Excel file with the threats is ready for download: {filename}',
        filename,
      ),
      'success',
    );
  } catch (error) {
    console.error('[RKF] Threats Excel export failed:', error);
    safeToast(exportFailureMessage('excel', error), 'error');
    throw error;
  }
}

// ─── Threats → CSV ────────────────────────────────────────────────────────────

/**
 * Export threat assessment data to CSV (semicolon-separated, UTF-8 BOM).
 *
 * @async
 * @returns {Promise<void>}
 */
export async function exportThreatsToCsv() {
  try {
    await flushExportState('threat-csv-export');
    safeToast(tr('expCsvCreating', 'Creating CSV …'), 'info');

    const matrix = _buildThreatRows({ public: true });
    let csv = threatMatrixToDelimitedText(matrix);
    const measureOptions = await collectWorkbookMeasureOptions(new Date());
    const measureReport = buildModuleMeasureReport('threat', measureOptions);
    const measureRows = buildMeasureCsvRows(measureReport, {
      module: 'threat',
      lang: currentLang(),
      measureSnapshot: measureOptions.measureSnapshot,
      public: true,
    });
    if (measureRows.length)
      csv += `\r\n\r\n${threatMatrixToDelimitedText({
        headers: measureRows[0],
        rows: measureRows.slice(1),
      })}`;
    const further = buildUnlinkedMeasureCsvRows(buildUnlinkedMeasureReport(measureOptions), {
      lang: currentLang(),
      public: true,
    });
    if (further.length)
      csv += `\r\n\r\n${threatMatrixToDelimitedText({ headers: further[0], rows: further.slice(1) })}`;
    const blob = csvToBlob(csv);
    const filename = buildFilename(exportFileLabel('threat', 'publicTable', currentLang()), 'csv');
    downloadBlob(blob, filename);

    safeToast(
      downloadReadyMessage(
        'export.success.threatsCsv',
        'CSV file with the threats is ready for download: {filename}',
        filename,
      ),
      'success',
    );
  } catch (error) {
    console.error('[RKF] Threats CSV export failed:', error);
    safeToast(exportFailureMessage('csv', error), 'error');
    throw error;
  }
}

// ─── EU AI Act → Excel ────────────────────────────────────────────────────────

export { buildAiActWorkbook, buildAiActModel };

/**
 * Export EU AI Act assessment to Excel (.xlsx).
 *
 * @async
 * @param {{ sections?: string[]|null }} [options] chosen chapters
 * @returns {Promise<void>}
 */
export async function exportAiActToExcel(options = {}) {
  try {
    await flushExportState('eu-ai-act-xlsx-export');
    const XLSX = await getXLSX();
    safeToast(
      t('expXlsxCreating') || localized('Excel wird erstellt …', 'Creating Excel …'),
      'info',
    );

    const measureOptions = await collectWorkbookMeasureOptions(new Date());
    const { workbook } = buildAiActWorkbook(XLSX, { ...options, ...measureOptions });
    const filename = buildFilename(exportFileLabel('aiact', 'workbook', currentLang()), 'xlsx');
    XLSX.writeFile(workbook, filename);

    safeToast(
      downloadReadyMessage(
        'export.success.aiactXlsx',
        'Excel file for the EU AI Act is ready for download: {filename}',
        filename,
      ),
      'success',
    );
  } catch (error) {
    console.error('[RKF] EU AI Act Excel export failed:', error);
    safeToast(exportFailureMessage('excel', error), 'error');
    throw error;
  }
}

// ─── GDPR → Excel ─────────────────────────────────────────────────────────────

/**
 * Export GDPR assessment answers to Excel (.xlsx).
 *
 * Keeps the public export entrypoint stable while `xlsx/gdpr-workbook.js`
 * owns schema iteration, answer collection and worksheet construction.
 *
 * @async
 * @param {{ sections?: string[]|null, v2Extras?: object, lang?: 'de'|'en' }} [options] chosen
 *   chapters, the tables of the interface and their language; without it the one of the interface
 * @returns {Promise<void>}
 */
export async function exportGdprToExcel(options = {}) {
  try {
    await flushExportState('gdpr-xlsx-export');
    const XLSX = await getXLSX();
    safeToast(
      t('expXlsxCreating') || localized('Excel wird erstellt …', 'Creating Excel …'),
      'info',
    );

    const measureOptions = await collectWorkbookMeasureOptions(new Date());
    const { workbook } = buildGdprWorkbook(XLSX, { ...options, ...measureOptions });
    const lang = options.lang || currentLang();
    const filename = buildFilename(exportFileLabel('gdpr', 'workbook', lang), 'xlsx');
    XLSX.writeFile(workbook, filename);

    safeToast(
      downloadReadyMessage(
        'export.success.gdprXlsx',
        'Excel file for the GDPR is ready for download: {filename}',
        filename,
      ),
      'success',
    );
  } catch (error) {
    console.error('[RKF] GDPR Excel export failed:', error);
    safeToast(exportFailureMessage('excel', error), 'error');
    throw error;
  }
}

// ─── Generic Workbook Download ────────────────────────────────────────────────

/**
 * Download a pre-built SheetJS workbook as a file.
 *
 * @param {object} workbook - SheetJS workbook object
 * @param {string} filename - Download filename
 * @returns {Promise<void>}
 */
export async function downloadExcel(workbook, filename) {
  try {
    const XLSX = await getXLSX();
    XLSX.writeFile(workbook, filename);
  } catch (error) {
    console.error('[RKF] Excel download failed:', error);
    throw error;
  }
}

// ─── No window bridges ────────────────────────────────────────────────────────
//
// There are no `window.exportThreatsToCsv`, `window.exportAiActToExcel`,
// `window.exportGdprToExcel` or `window.downloadExcel` bridges. Callers import
// the named exports directly, e.g.
// `import { exportAiActToExcel } from '../export/excel-export.js'`.
// This module is not reached from the application entry, so a window assignment here would
// never run (the bundler tree-shakes the file).
//
// The named exports above remain the single source of truth. DO NOT
// introduce window.* aliases unless (a) a real consumer needs them and
// (b) the module is statically imported from the application entry so the assignment
// actually runs.
