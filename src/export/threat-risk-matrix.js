/**
 * @file export/threat-risk-matrix.js
 * @module export/threat-risk-matrix
 *
 * Builds the canonical threat risk matrix used by CSV and XLSX exports.
 *
 * The assessment state only stores user decisions and scores; catalogue text,
 * lifecycle metadata, mappings, recommended mitigations, and system context live
 * elsewhere. This module joins those sources before export so the downloaded
 * artefact is useful without the running app beside it.
 */

/* global __RKF_BRAND__ */

import { profileControlIdOf } from '../data/threats/profile-control.js';
import { getState } from '../core/state.js';
import { getCurrentLanguage, tFor } from '../core/i18n.js';
import {
  displayDeploymentPhase,
  displaySystemType,
  displayUserGroup,
  readSystemData,
} from '../core/system-data.js';
import {
  filterThreatsByActiveProfile,
  getActiveThreatProfileSelection,
} from '../core/threat-profile-selection.js';
import { readRuntimeCustomThreats, readRuntimeThreatState } from '../core/threat-runtime-state.js';
import {
  displayPhaseLabel,
  getCatalog,
  getThreat,
  numberFromStableThreatId,
  listThreats,
  normalizeThreatReferenceMappings,
  resolveThreatFromCatalogs,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  readRelevant,
  readThreatEntry,
  stableThreatIdFromNumber,
  THREAT_AUDIT_SCHEMA_VERSION,
  buildThreatAuditFlags,
} from '../data/threats/index.js';
import { publicCatalogDisplayName } from './export-policy.js';
import {
  buildThreatReferenceEvidenceRows,
  referenceEvidenceDisplayIdentifier,
} from './reference-evidence-view.js';
import { GROUPS } from '../data/threats/groups.js';
import { linkedMeasuresForThreat } from '../measures/netto-plausibility.js';
import { resolvePlannedMeasureText } from './catalog-measure-text.js';
import { resolveMeasureExportItems } from './measure-report-tabular.js';
import {
  isPlannedRecommendation,
  plannedMeasureState,
  plannedMeasureStatusText,
} from './planned-measure-state.js';
import { escapeCSV, resolveDocumentVersionLabel } from './utils.js';
import { THREAT_EXPORT_SCHEMA_VERSION } from '../contracts.js';
import { getBuildInfo } from '../core/build-info.js';
import { getActiveRiskModel, resolveBandLabel } from '../data/risk-model/index.js';
import { usesClassicStorage } from '../data/risk-model/evaluation.js';
import { resolveAxisLabel } from '../data/risk-model/axis-label.js';
import { normalizeTableRows } from './tabular-text.js';
import {
  panelExportView,
  panelStatusLabel,
  resolveThreat,
} from '../services/threat-assessment-status.js';

export { THREAT_EXPORT_SCHEMA_VERSION };
export const THREAT_CSV_DELIMITER = ';';

const LIST_SEPARATOR = ' | ';
const SUPPORTED_LANGUAGES = new Set(['de', 'en']);

const VALUE_LABELS = Object.freeze({
  de: {
    yes: 'Ja',
    no: 'Nein',
    relevant: 'Relevant',
    notRelevant: 'Nicht relevant',
    notAssessed: 'Nicht bewertet',
    technical: 'Technisch',
    organizational: 'Organisatorisch',
    both: 'Technisch + organisatorisch',
    custom: 'Ja',
    standard: 'Nein',
  },
  en: {
    yes: 'Yes',
    no: 'No',
    relevant: 'Relevant',
    notRelevant: 'Not relevant',
    notAssessed: 'Not assessed',
    technical: 'Technical',
    organizational: 'Organizational',
    both: 'Technical + organizational',
    custom: 'Yes',
    standard: 'No',
  },
});

// Visible CSV/XLSX columns. The export records keep every machine
// field (schema versions, ids, raw status ids, JSON details) for the
// structured consumers (Word report, JSON export, tests); the table projection
// below shows only readable, translated content: no schema ids, no state keys,
// no raw JSON, no build-configuration tokens, no abbreviations as headers.
const COLUMNS = Object.freeze([
  ['exportCreatedAt', { de: 'Exportzeitpunkt', en: 'Export time' }],
  ['appVersion', { de: 'Programmversion', en: 'Application version' }],
  ['documentVersion', { de: 'Dokumentversion', en: 'Document version' }],
  ['systemName', { de: 'Systemname', en: 'System name' }],
  ['systemDescription', { de: 'Systembeschreibung', en: 'System description' }],
  ['systemTypes', { de: 'Systemtypen', en: 'System types' }],
  ['deploymentPhase', { de: 'Einsatzphase', en: 'Deployment phase' }],
  ['userGroup', { de: 'Nutzergruppe', en: 'User group' }],
  ['systemOwner', { de: 'Systemverantwortliche Person', en: 'System owner' }],
  ['applicationId', { de: 'Interne Anwendungskennung', en: 'Internal application reference' }],
  [
    'grcReferenceId',
    {
      de: 'Referenz im Werkzeug für Governance, Risiko und Compliance',
      en: 'Reference in the governance, risk and compliance tool',
    },
  ],
  ['industry', { de: 'Branche', en: 'Industry' }],
  ['iso27001Relevant', { de: 'ISO 27001 relevant', en: 'ISO 27001 relevant' }],
  ['iso42001Relevant', { de: 'ISO 42001 relevant', en: 'ISO 42001 relevant' }],
  ['iso27701Relevant', { de: 'ISO/IEC 27701:2025 relevant', en: 'ISO/IEC 27701:2025 relevant' }],
  ['iec62443Relevant', { de: 'ISA/IEC 62443 relevant', en: 'ISA/IEC 62443 relevant' }],
  ['contextProfile', { de: 'Kontextprofil', en: 'Context profile', context: true }],
  ['exportTargets', { de: 'Exportziele', en: 'Export targets', context: true }],
  ['businessOwner', { de: 'Fachliche Verantwortung', en: 'Business owner', context: true }],
  ['technicalOwner', { de: 'Technische Verantwortung', en: 'Technical owner', context: true }],
  ['riskOwner', { de: 'Risikoverantwortung', en: 'Risk owner', context: true }],
  ['assignmentGroup', { de: 'Zuständige Gruppe', en: 'Assignment group', context: true }],
  ['environment', { de: 'Umgebung', en: 'Environment', context: true }],
  ['deploymentModel', { de: 'Betriebsmodell', en: 'Deployment model', context: true }],
  ['cloudProvider', { de: 'Cloud-Anbieter', en: 'Cloud provider', context: true }],
  ['hostingRegion', { de: 'Hosting-Region', en: 'Hosting region', context: true }],
  [
    'cmdbCiSysId',
    { de: 'Konfigurationseintrag Kennung', en: 'Configuration item ID', context: true },
  ],
  [
    'cmdbCiName',
    { de: 'Konfigurationseintrag Name', en: 'Configuration item name', context: true },
  ],
  [
    'cmdbCiClass',
    { de: 'Konfigurationseintrag Klasse', en: 'Configuration item class', context: true },
  ],
  [
    'applicationServiceId',
    { de: 'Anwendungsdienst Kennung', en: 'Application service ID', context: true },
  ],
  [
    'businessServiceId',
    { de: 'Geschäftsdienst Kennung', en: 'Business service ID', context: true },
  ],
  ['dataClassification', { de: 'Datenklassifikation', en: 'Data classification', context: true }],
  ['personalData', { de: 'Personenbezogene Daten', en: 'Personal data', context: true }],
  [
    'specialCategoryData',
    {
      de: 'Besondere Kategorien personenbezogener Daten',
      en: 'Special category data',
      context: true,
    },
  ],
  [
    'businessCriticality',
    { de: 'Geschäftskritikalität', en: 'Business criticality', context: true },
  ],
  ['aiProvider', { de: 'KI-Anbieter', en: 'AI provider', context: true }],
  ['modelName', { de: 'Modellname', en: 'Model name', context: true }],
  ['modelVersion', { de: 'Modellversion', en: 'Model version', context: true }],
  ['modelHosting', { de: 'Modellbetrieb', en: 'Model hosting', context: true }],
  ['intendedPurpose', { de: 'Zweckbestimmung', en: 'Intended purpose', context: true }],
  [
    'humanOversightOwner',
    {
      de: 'Verantwortung für die menschliche Aufsicht',
      en: 'Human oversight owner',
      context: true,
    },
  ],
  ['riskRegisterId', { de: 'Risikoregister-Kennung', en: 'Risk register ID', context: true }],
  ['controlFrameworks', { de: 'Kontrollrahmenwerke', en: 'Control frameworks', context: true }],
  ['auditScope', { de: 'Prüfumfang', en: 'Audit scope', context: true }],
  [
    'policyExceptionId',
    { de: 'Richtlinienausnahme-Kennung', en: 'Policy exception ID', context: true },
  ],
  ['catalogName', { de: 'Katalog', en: 'Catalog' }],
  // No column for the catalog version: it is a package version ("2026.11.07.1")
  // and reads as the catalog date of the next column; the record keeps it for the JSON exports.
  ['catalogUpdatedAt', { de: 'Katalogstand', en: 'Catalog date' }],
  ['threatProfileApplied', { de: 'Bedrohungsprofil angewendet', en: 'Threat profile applied' }],
  [
    'threatProfileAppliedAt',
    { de: 'Bedrohungsprofil angewendet am', en: 'Threat profile applied on' },
  ],
  ['threatProfileLabels', { de: 'Bedrohungsprofile', en: 'Threat profiles' }],
  ['threatProfileDecisionLabel', { de: 'Profilentscheidung', en: 'Profile decision' }],
  [
    'threatProfileDecisionReason',
    { de: 'Begründung der Profilentscheidung', en: 'Profile decision reason' },
  ],
  [
    'threatProfileManualOverride',
    { de: 'Profilentscheidung manuell geändert', en: 'Profile decision changed manually' },
  ],
  [
    'threatProfileReviewStatusLabel',
    { de: 'Prüfstatus der Profilentscheidung', en: 'Profile decision review status' },
  ],
  ['threatId', { de: 'Nr.', en: 'No.' }],
  ['stableThreatId', { de: 'Kennung', en: 'ID' }],
  ['customThreat', { de: 'Eigene Bedrohung', en: 'Custom threat' }],
  ['threatName', { de: 'Bedrohung', en: 'Threat' }],
  ['threatDescription', { de: 'Beschreibung', en: 'Description' }],
  ['lifecyclePhase', { de: 'Lebenszyklusphase', en: 'Lifecycle phase' }],
  ['riskType', { de: 'Risikotyp', en: 'Risk type' }],
  ['riskGroup', { de: 'Risikogruppe', en: 'Risk group' }],
  ['relevance', { de: 'Relevanz', en: 'Relevance' }],
  ['isRelevant', { de: 'Ist relevant', en: 'Is relevant' }],
  [
    'nonRelevanceJustification',
    { de: 'Begründung nicht relevant', en: 'Non-relevance justification' },
  ],
  ['protectionLevelS', { de: 'Schutzbedarf', en: 'Protection need' }],
  ['inherentLto', { de: 'Eintrittswahrscheinlichkeit inhärent', en: 'Inherent likelihood' }],
  ['inherentVf', { de: 'Ausnutzbarkeit inhärent', en: 'Inherent exploitability' }],
  ['inherentRiskScore', { de: 'Risikowert inhärent', en: 'Inherent risk score' }],
  ['inherentRiskLabel', { de: 'Risikostufe inhärent', en: 'Inherent risk level' }],
  [
    'inherentAssessmentStatusLabel',
    { de: 'Bewertungsstatus inhärent', en: 'Inherent assessment status' },
  ],
  ['residualLto', { de: 'Eintrittswahrscheinlichkeit Restrisiko', en: 'Residual likelihood' }],
  ['residualVf', { de: 'Ausnutzbarkeit Restrisiko', en: 'Residual exploitability' }],
  ['residualRiskScore', { de: 'Risikowert Restrisiko', en: 'Residual risk score' }],
  ['residualRiskLabel', { de: 'Risikostufe Restrisiko', en: 'Residual risk level' }],
  [
    'residualAssessmentStatusLabel',
    { de: 'Bewertungsstatus Restrisiko', en: 'Residual assessment status' },
  ],
  ['plannedMitigationCount', { de: 'Anzahl geplanter Maßnahmen', en: 'Planned mitigation count' }],
  ['plannedMitigations', { de: 'Geplante Maßnahmen', en: 'Planned mitigations' }],
  [
    'plannedMitigationDetails',
    { de: 'Details der geplanten Maßnahmen', en: 'Planned mitigation details' },
  ],
  [
    'recommendedMitigationCount',
    { de: 'Anzahl empfohlener Maßnahmen', en: 'Recommended mitigation count' },
  ],
  ['recommendedMitigations', { de: 'Empfohlene Maßnahmen', en: 'Recommended mitigations' }],
  ['riskJustification', { de: 'Risikobegründung', en: 'Risk justification' }],
  ['comment', { de: 'Kommentar oder Maßnahmen-Notiz', en: 'Comment or mitigation note' }],
  ['privacyRelevant', { de: 'Datenschutzrelevant', en: 'Privacy relevant' }],
  ['safetyRelevant', { de: 'Relevant für die Betriebssicherheit', en: 'Safety relevant' }],
  ['securityRelevant', { de: 'Relevant für die Informationssicherheit', en: 'Security relevant' }],
  ['complianceRelevant', { de: 'Relevant für die Compliance', en: 'Compliance relevant' }],
  ['frameworkReferences', { de: 'Referenzen auf Rahmenwerke', en: 'Framework references' }],
  ['relatedThreats', { de: 'Verknüpfte Bedrohungen', en: 'Related threats' }],
]);

// Additional columns for configurable risk models (only when the active model
// is not the default; the default column set stays unchanged).
const RISK_MODEL_COLUMNS = Object.freeze([
  ['riskModelName', { de: 'Risikomodell', en: 'Risk model' }],
  ['inherentAxisValues', { de: 'Inhärente Achsenwerte', en: 'Inherent axis values' }],
  ['residualAxisValues', { de: 'Restrisiko-Achsenwerte', en: 'Residual axis values' }],
]);

/** LTO/VF axis columns that stay empty for pure two-axis models. */
const CLASSIC_AXIS_COLUMN_KEYS = Object.freeze([
  'inherentLto',
  'inherentVf',
  'residualLto',
  'residualVf',
]);

/**
 * Column list for the active model. riskfant-default keeps the base columns unchanged.
 * Models stored in the LTO/VF score fields (usesClassicStorage, e.g. additive 0-3) keep
 * them and append the model columns. Other models (e.g. iso-3x3) replace the LTO/VF
 * columns, which are always empty there, with the generic axis-value columns
 * (RISK_MODEL_COLUMNS), so no empty columns appear and the real axis values are
 * included.
 */
export function columnsForModel(baseColumns, model) {
  if (model.id === 'riskfant-default') return baseColumns;
  if (usesClassicStorage(model)) return [...baseColumns, ...RISK_MODEL_COLUMNS];
  const withoutClassicAxes = baseColumns.filter(([key]) => !CLASSIC_AXIS_COLUMN_KEYS.includes(key));
  return [...withoutClassicAxes, ...RISK_MODEL_COLUMNS];
}

function columnsForActiveModel(baseColumns) {
  return columnsForModel(baseColumns, getActiveRiskModel());
}

/** Active column list (full export). */
function activeColumns() {
  return columnsForActiveModel(COLUMNS);
}

const PUBLIC_COLUMN_KEYS = Object.freeze([
  'exportCreatedAt',
  'documentVersion',
  'systemName',
  'systemDescription',
  'systemTypes',
  'deploymentPhase',
  'userGroup',
  'systemOwner',
  'catalogName',
  'catalogUpdatedAt',
  'threatProfileApplied',
  'threatProfileLabels',
  'threatId',
  'stableThreatId',
  'customThreat',
  'threatName',
  'threatDescription',
  'lifecyclePhase',
  'riskType',
  'riskGroup',
  'relevance',
  'isRelevant',
  'nonRelevanceJustification',
  'protectionLevelS',
  'inherentLto',
  'inherentVf',
  'inherentRiskScore',
  'inherentRiskLabel',
  'inherentAssessmentStatusLabel',
  'residualLto',
  'residualVf',
  'residualRiskScore',
  'residualRiskLabel',
  'residualAssessmentStatusLabel',
  'plannedMitigationCount',
  'plannedMitigations',
  'recommendedMitigationCount',
  'recommendedMitigations',
  'riskJustification',
  'comment',
  'privacyRelevant',
  'safetyRelevant',
  'securityRelevant',
  'complianceRelevant',
  'frameworkReferences',
  'relatedThreats',
]);

const PUBLIC_COLUMNS = Object.freeze(
  PUBLIC_COLUMN_KEYS.map((key) => COLUMNS.find(([columnKey]) => columnKey === key)).filter(Boolean),
);

/**
 * Public/shareable column list, model-aware (mirrors activeColumns()).
 * riskfant-default keeps exactly PUBLIC_COLUMNS; other models get their
 * axis-value columns instead of empty LTO/VF columns.
 */
function activePublicColumns() {
  return columnsForActiveModel(PUBLIC_COLUMNS);
}

/** Test/diagnostic helper: public column keys for a given model. */
export function publicColumnKeysForModel(model) {
  return columnsForModel(PUBLIC_COLUMNS, model).map(([key]) => key);
}

/** Test/diagnostic helper: full-export column keys for a given model. */
export function richColumnKeysForModel(model) {
  return columnsForModel(COLUMNS, model).map(([key]) => key);
}

function activeLanguage() {
  const candidates = [];
  try {
    candidates.push(typeof window !== 'undefined' ? window.__RKF_I18N__?.currentLanguage : null);
  } catch {
    /* ignore */
  }
  try {
    candidates.push(getCurrentLanguage());
  } catch {
    /* ignore */
  }
  return candidates.find((lang) => SUPPORTED_LANGUAGES.has(lang)) || 'de';
}

/**
 * Build report-language-bound translators so export records resolve catalogue
 * text in the requested REPORT language (`lang`) instead of the global UI
 * language. `tr(key, fallback)` returns the translation or the caller fallback;
 * `tk(key)` returns the translation or the key itself, for helpers that take a
 * `t`-shaped function (`displayPhaseLabel`, `riskLabel`,
 * `displayDeploymentPhase`/`displayUserGroup`). When `lang` equals the UI
 * language (the CSV/XLSX default), the output equals the UI-language output.
 */
function translatorsFor(lang) {
  const tk = (key, params) => tFor(key, lang, params);
  const tr = (key, fallback = '') => {
    if (!key) return fallback;
    const value = tFor(key, lang);
    return value && value !== key ? value : fallback;
  };
  return { tk, tr };
}

function currentBrandName() {
  try {
    if (typeof window !== 'undefined' && window.__RKF__?.brand) return window.__RKF__.brand;
  } catch {
    /* ignore */
  }
  try {
    if (typeof __RKF_BRAND__ !== 'undefined') {
      return __RKF_BRAND__?.meta?.appName || __RKF_BRAND__?.name || __RKF_BRAND__?.id || '';
    }
  } catch {
    /* ignore */
  }
  return '';
}

/** Build version from the single build-info source; '' outside a build. */
function currentAppVersion() {
  const { version, source } = getBuildInfo();
  return source === 'build' ? version : '';
}

function currentDocumentVersion(project = {}) {
  return resolveDocumentVersionLabel(project, '');
}

function safeJson(value) {
  if (value === undefined || value === null || value === '') return '';
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function arrayValue(value) {
  if (Array.isArray(value))
    return value.filter(
      (item) => item !== undefined && item !== null && String(item).trim() !== '',
    );
  if (value === undefined || value === null || value === '') return [];
  return [value];
}

function joinList(value) {
  return arrayValue(value)
    .map((item) => String(item).trim())
    .filter(Boolean)
    .join(LIST_SEPARATOR);
}

function labels(lang) {
  return VALUE_LABELS[lang] || VALUE_LABELS.de;
}

function localeTag(lang) {
  return lang === 'en' ? 'en-GB' : 'de-DE';
}

/** The day of a dated package version ("2026.10.24.2" -> "2026-10-24"), '' otherwise. */
function datedVersionDay(version) {
  const m = String(version ?? '')
    .trim()
    .match(/^((?:19|20)\d\d)\.(\d{2})\.(\d{2})(?:\.\d+)?$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

function parseExportDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatPublicDate(value, lang) {
  const date = parseExportDate(value);
  if (!date) return String(value ?? '').trim();
  try {
    return new Intl.DateTimeFormat(localeTag(lang), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

function formatPublicDateTime(value, lang) {
  const date = parseExportDate(value);
  if (!date) return String(value ?? '').trim();
  try {
    return new Intl.DateTimeFormat(localeTag(lang), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Translated system type for the table. Stored data and imports may hold
 * the type without brackets ("RAG Chatbot public" for "RAG Chatbot
 * (Public)"); the export retries with the last word in brackets so the cell
 * never shows the raw stored value (export layer only: the shared
 * system data module stays untouched).
 */
function exportSystemTypeLabel(type, translateFn) {
  const raw = String(type ?? '').trim();
  const label = displaySystemType(raw, translateFn);
  if (label !== raw || /[()]/.test(raw)) return label;
  const bracketed = raw.replace(/^(.*\S)\s+(\S+)$/, '$1 ($2)');
  if (bracketed === raw) return label;
  const retry = displaySystemType(bracketed, translateFn);
  return retry !== bracketed ? retry : label;
}

function boolLabel(value, lang) {
  if (value === true) return labels(lang).yes;
  if (value === false) return labels(lang).no;
  return '';
}

function relevanceLabel(value, lang) {
  if (value === true) return labels(lang).relevant;
  if (value === false) return labels(lang).notRelevant;
  return labels(lang).notAssessed;
}

function riskTypeLabel(value, lang) {
  if (value === 'tech') return labels(lang).technical;
  if (value === 'org') return labels(lang).organizational;
  return labels(lang).both;
}

function normalizeCustomThreat(item) {
  const raw = item && typeof item === 'object' ? item : {};
  const id = Number(raw.number || raw.id);
  return normalizeThreatReferenceMappings({
    ...raw,
    id: raw.id || (Number.isInteger(id) && id > 0 ? id : ''),
    number: Number.isInteger(id) && id > 0 ? id : raw.number,
    name: String(raw.name || raw.title || '').trim(),
    description: String(raw.description || raw.desc || 'Custom threat.').trim() || 'Custom threat.',
    desc: String(raw.desc || raw.description || 'Custom threat.').trim() || 'Custom threat.',
    riskType: raw.riskType || raw.type || 'tech',
    custom: true,
  });
}

function readCustomThreats() {
  try {
    return readRuntimeCustomThreats().map(normalizeCustomThreat);
  } catch {
    /* ignore */
  }
  return [];
}

function threatNumber(threat) {
  const direct = Number(threat?.number);
  if (Number.isInteger(direct) && direct > 0) return direct;
  const stable = numberFromStableThreatId(threat?.id);
  if (stable) return stable;
  const numericId = Number(threat?.id);
  return Number.isInteger(numericId) && numericId > 0 ? numericId : null;
}

function threatStableId(threat, number) {
  if (typeof threat?.id === 'string' && /^T-\d+/i.test(threat.id)) return threat.id.toUpperCase();
  return number ? stableThreatIdFromNumber(number) : '';
}

function stateKeyForThreat(state, threat) {
  const id = threat?.id || threat?.number;
  if (!state || typeof state !== 'object') return '';
  const stable = threatStableId(threat, threatNumber(threat));
  const candidates = [stable, id, threat?.number, threatNumber(threat)]
    .map((value) => (value === undefined || value === null ? '' : String(value)))
    .filter(Boolean);
  return candidates.find((key) => state[key] && typeof state[key] === 'object') || '';
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * An entry carries assessment input when it holds a positive relevance
 * decision or at least one panel the resolver does not read as `unassessed`
 * (assessed or partial). The resolver normalizes first, so raw
 * factory defaults (undecided entries with only zero axes, e.g. from a stored
 * snapshot or `defaultThreatEntry`) are no input and never make a hidden
 * threat reappear as a fallback row or win over a real fallback entry.
 * Pure presence check for the primary/fallback choice; it never derives a
 * score.
 */
function hasScoreInput(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (readRelevant(entry) === true) return true;
  const resolved = resolveThreat(entry, getActiveRiskModel());
  return resolved.inherent.status !== 'unassessed' || resolved.residual.status !== 'unassessed';
}

function hasUserData(entry) {
  if (!entry || typeof entry !== 'object') return false;
  return Boolean(
    readRelevant(entry) !== null ||
    hasScoreInput(entry) ||
    readJustification(entry) ||
    readNonRelevanceJustification(entry) ||
    readPlannedItems(entry).length ||
    entry.massnahmen ||
    entry.comment,
  );
}

function chooseEntry(primary, fallback) {
  if (readRelevant(primary) !== null) return primary;
  if (readRelevant(fallback) !== null) return fallback;
  if (hasUserData(primary)) return primary;
  if (hasUserData(fallback)) return fallback;
  return primary || fallback || {};
}

function threatName(threat, tr) {
  const number = threatNumber(threat);
  return tr(
    threat?.nameKey,
    threat?.name ||
      threat?.title ||
      `${tr('threat.label', 'Threat')} ${number || threat?.id || ''}`.trim(),
  );
}

function threatDescription(threat, tr) {
  return tr(threat?.descKey, threat?.description || threat?.desc || '');
}

function threatPhase(threat, tk) {
  return displayPhaseLabel([threat?.phaseId, threat?.phaseLabel, threat?.phase], tk);
}

/**
 * Risk group label (groups of data/threats/groups.js) in the export language,
 * with the same mapping as the PDF report. A custom threat without a group
 * yields ''.
 */
function threatRiskGroup(threat, tk) {
  const group = threat?.groupId ? GROUPS[threat.groupId] : null;
  if (!group) return '';
  const label = group.labelKey && typeof tk === 'function' ? tk(group.labelKey) : '';
  return label && label !== group.labelKey ? label : group.fallback || '';
}

function recommendedMitigations(threat, tr) {
  if (Array.isArray(threat?.recommendedMitigations)) {
    return threat.recommendedMitigations
      .map((item) => {
        if (item && typeof item === 'object') {
          return {
            id: item.id || '',
            text: tr(item.labelKey, item.label || item.title || item.text || item.id || ''),
          };
        }
        return { id: '', text: String(item || '').trim() };
      })
      .filter((item) => item.text);
  }
  if (Array.isArray(threat?.mit)) {
    return threat.mit
      .map((item) => ({ id: '', text: String(item || '').trim() }))
      .filter((item) => item.text);
  }
  return [];
}

function compactPlannedItemForExport(item, threat, lang, state) {
  const compact = {
    source: profileControlIdOf(item) ? 'profile' : String(item?.source || '').trim(),
    text: resolvePlannedMeasureText(item, threat, lang),
    status: String(item?.status || '').trim(),
    statusLabel: plannedMeasureStatusText(state, lang),
    owner: String(item?.owner || '').trim(),
    dueDate: state.dueDate,
  };
  return Object.fromEntries(Object.entries(compact).filter(([, value]) => value));
}

function compactAssessmentStateForExport(entry, plannedItems) {
  if (!entry || typeof entry !== 'object' || !Object.keys(entry).length) return '';
  const copy = { ...entry };
  copy.plannedItems = plannedItems;
  delete copy.plannedMitigations;
  delete copy.mitigations;
  return copy;
}

const PLANNED_SOURCE_LABELS = Object.freeze({
  recommended: { de: 'Katalogempfehlung', en: 'Catalog recommendation' },
  catalog: { de: 'Katalogempfehlung', en: 'Catalog recommendation' },
  custom: { de: 'Eigene Maßnahme', en: 'Own mitigation' },
  profile: { de: 'Portfolio-Profil', en: 'Portfolio profile' },
  manual: { de: 'Eigene Maßnahme', en: 'Own mitigation' },
});

/** Planned mitigations as readable text (text, source, status, owner, due date). */
function plannedItemsText(items, lang, own) {
  const L = (de, en) => (lang === 'en' ? en : de);
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const details = [
        own && item.source === 'recommended'
          ? L('Empfehlung', 'Recommendation')
          : labelFrom(PLANNED_SOURCE_LABELS, item.source, lang),
        item.statusLabel,
        item.owner ? `${L('Verantwortlich', 'Owner')}: ${item.owner}` : '',
        item.dueDate ? `${L('Fällig', 'Due')}: ${formatPublicDate(item.dueDate, lang)}` : '',
      ].filter(Boolean);
      return details.length ? `${item.text} (${details.join(', ')})` : item.text;
    })
    .filter(Boolean)
    .join(LIST_SEPARATOR);
}

function catalogMappingCountingMode(catalog) {
  return (
    catalog?.counts?.mappingCountingMode ||
    catalog?.statistics?.mappingCountingMode ||
    catalog?.mappingCountingMode ||
    ''
  );
}

function sourceCatalogId(selection) {
  return (
    selection?.sourceCatalog?.catalogId ||
    selection?.sourceCatalog?.baseCatalogId ||
    selection?.sourceCatalog?.id ||
    ''
  );
}

function profileRecord(selection, lang) {
  if (!selection) {
    return {
      threatProfileApplied: '',
      threatProfileSource: '',
      threatProfileAppliedAt: '',
      threatProfileIds: '',
      threatProfileSourceCatalogId: '',
    };
  }
  const result =
    selection.result && typeof selection.result === 'object' ? selection.result : selection;
  return {
    threatProfileApplied: boolLabel(selection.applied === true, lang),
    threatProfileSource: selection.source || result.source || '',
    threatProfileAppliedAt: selection.appliedAt || result.appliedAt || '',
    threatProfileIds: joinList(result.profileIds || selection.profileIds),
    // Readable profile names for the table projection; the ids stay in the
    // record for structured consumers.
    threatProfileLabels: joinList(
      result.profileLabels || selection.profileLabels || result.profileIds || selection.profileIds,
    ).replaceAll(LIST_SEPARATOR, ', '),
    threatProfileSourceCatalogId: sourceCatalogId(selection),
  };
}

const PROFILE_DECISION_LABELS = Object.freeze({
  include: { de: 'Im Arbeitsset', en: 'Included in working set' },
  optional: { de: 'Optional im Arbeitsset', en: 'Optional in working set' },
  hidden: { de: 'Durch Profil ausgeblendet', en: 'Hidden by profile' },
});

const PROFILE_REVIEW_LABELS = Object.freeze({
  'needs-review': { de: 'Prüfung offen', en: 'Review pending' },
  reviewed: { de: 'Geprüft', en: 'Reviewed' },
  accepted: { de: 'Bestätigt', en: 'Confirmed' },
});

function labelFrom(table, value, lang) {
  const entry = table[String(value || '').trim()];
  if (!entry) return '';
  return lang === 'en' ? entry.en : entry.de;
}

/** Framework references as one readable list ("OWASP GenAI Security 2026: LLM04:2026"). */
function frameworkReferencesText(references) {
  return (Array.isArray(references) ? references : [])
    .map((reference) => {
      const framework = String(reference?.framework || '').trim();
      const publication = String(reference?.publicationLabel || '').trim();
      const version = String(reference?.frameworkVersion || '').trim();
      const identifier = referenceEvidenceDisplayIdentifier(reference);
      const source = [
        publication && publication !== framework ? `${framework}, ${publication}` : framework,
        version,
      ]
        .filter(Boolean)
        .join(' ');
      return [source, identifier].filter(Boolean).join(': ');
    })
    .filter(Boolean)
    .join('; ');
}

function profileDecisionMap(selection) {
  const result =
    selection?.result && typeof selection.result === 'object' ? selection.result : selection;
  const rows = Array.isArray(result?.threatDecisions) ? result.threatDecisions : [];
  const map = new Map();
  rows.forEach((row) => {
    const id = String(row?.threatId || row?.id || '').trim();
    if (id) map.set(id, row);
  });
  const addFallback = (ids, decision) =>
    arrayValue(ids).forEach((id) => {
      const stable = String(id || '').trim();
      if (!stable || map.has(stable)) return;
      map.set(stable, {
        threatId: stable,
        decision,
        decisionSource: 'profile-result-list',
        decisionReason: '',
        manualOverride: Boolean(result?.manualOverrides?.[stable]),
        reviewStatus: 'needs-review',
      });
    });
  addFallback(result?.includedThreatIds, 'include');
  addFallback(result?.optionalThreatIds, 'optional');
  addFallback(result?.hiddenThreatIds, 'hidden');
  return map;
}

function profileDecisionForThreat(selection, stableId) {
  if (!selection || !stableId) return null;
  return profileDecisionMap(selection).get(stableId) || null;
}

function contextValue(system, group, key) {
  const value = system?.contextModules?.[group]?.[key];
  return value === undefined || value === null ? '' : value;
}

function buildContextRecord(system, lang, project) {
  const context = system?.contextModules || {};
  const { tk } = translatorsFor(lang);
  const translateFn = tk;
  return {
    appVersion: currentAppVersion(),
    documentVersion: currentDocumentVersion(project),
    brand: currentBrandName(),
    systemName: system?.name || '',
    systemDescription: system?.description || '',
    systemTypes: joinList(system?.systemTypes),
    // Translated label for every stored spelling (displaySystemType in core/system-data.js),
    // like phase and user group below; the record keeps the stored value.
    systemTypesLabel: arrayValue(system?.systemTypes)
      .map((type) => exportSystemTypeLabel(type, translateFn))
      .filter(Boolean)
      .join(', '),
    deploymentPhase: displayDeploymentPhase(system?.deploymentPhase, translateFn),
    userGroup: displayUserGroup(system?.userGroup, translateFn),
    systemOwner: system?.owner || '',
    applicationId: system?.appId || '',
    grcReferenceId: system?.grcRefId || '',
    industry: system?.industry || '',
    // An unset flag reads "Nein" like in the workbook, never an empty cell
    // for the same fact.
    iso27001Relevant: boolLabel(project?.iso27001 === true, lang),
    iso42001Relevant: boolLabel(project?.iso42001 === true, lang),
    iso27701Relevant: boolLabel(project?.iso27701 === true, lang),
    iec62443Relevant: boolLabel(project?.iec62443 === true, lang),
    contextProfile: context.profile || '',
    exportTargets: joinList(context.exportTargets),
    businessOwner: contextValue(system, 'ownership', 'businessOwner'),
    technicalOwner: contextValue(system, 'ownership', 'technicalOwner'),
    riskOwner: contextValue(system, 'ownership', 'riskOwner'),
    assignmentGroup: contextValue(system, 'ownership', 'assignmentGroup'),
    environment: contextValue(system, 'deployment', 'environment'),
    deploymentModel: contextValue(system, 'deployment', 'deploymentModel'),
    cloudProvider: contextValue(system, 'deployment', 'cloudProvider'),
    hostingRegion: contextValue(system, 'deployment', 'hostingRegion'),
    cmdbCiSysId: contextValue(system, 'cmdb', 'cmdbCiSysId'),
    cmdbCiName: contextValue(system, 'cmdb', 'cmdbCiName'),
    cmdbCiClass: contextValue(system, 'cmdb', 'cmdbCiClass'),
    applicationServiceId: contextValue(system, 'cmdb', 'applicationServiceId'),
    businessServiceId: contextValue(system, 'cmdb', 'businessServiceId'),
    dataClassification: contextValue(system, 'data', 'dataClassification'),
    personalData: contextValue(system, 'data', 'personalData'),
    specialCategoryData: contextValue(system, 'data', 'specialCategoryData'),
    businessCriticality: contextValue(system, 'data', 'businessCriticality'),
    aiProvider: contextValue(system, 'aiSystem', 'aiProvider'),
    modelName: contextValue(system, 'aiSystem', 'modelName'),
    modelVersion: contextValue(system, 'aiSystem', 'modelVersion'),
    modelHosting: contextValue(system, 'aiSystem', 'modelHosting'),
    intendedPurpose: contextValue(system, 'aiSystem', 'intendedPurpose'),
    humanOversightOwner: contextValue(system, 'aiSystem', 'humanOversightOwner'),
    riskRegisterId: contextValue(system, 'complianceRefs', 'riskRegisterId'),
    controlFrameworks: contextValue(system, 'complianceRefs', 'controlFrameworks'),
    auditScope: contextValue(system, 'complianceRefs', 'auditScope'),
    policyExceptionId: contextValue(system, 'complianceRefs', 'policyExceptionId'),
    contextModulesJson: safeJson(context),
  };
}

function fallbackThreatFromStateKey(key, tr) {
  const number = numberFromStableThreatId(key) || Number(key);
  const validNumber = Number.isInteger(number) && number > 0 ? number : null;
  const existing = validNumber
    ? resolveThreatFromCatalogs(validNumber, [getCatalog()], {
        includeDefault: 'when-default-basis',
      }) || getThreat(validNumber)
    : null;
  if (existing) return existing;
  return {
    id: validNumber ? stableThreatIdFromNumber(validNumber) : String(key),
    number: validNumber || '',
    name: `${tr('threat.label', 'Threat')} ${validNumber || key}`,
    description: '',
    phaseId: '',
    riskType: 'both',
    custom: true,
  };
}

function catalogThreats(catalog) {
  if (Array.isArray(catalog?.threats)) return catalog.threats;
  return listThreats();
}

function collectThreats(state, runtimeState, catalog = getCatalog(), options = {}) {
  const profileSelection =
    options.profileSelection === undefined
      ? getActiveThreatProfileSelection()
      : options.profileSelection;
  const { tr } = translatorsFor(options.lang || activeLanguage());
  const rows = [];
  const seen = new Set();
  const addThreat = (threat) => {
    const number = threatNumber(threat);
    const stableId = threatStableId(threat, number);
    const key = String(number || stableId || threat?.id || '');
    if (!key || seen.has(key)) return;
    seen.add(key);
    rows.push(threat);
  };

  filterThreatsByActiveProfile(catalogThreats(catalog), profileSelection).forEach(addThreat);
  readCustomThreats().forEach(addThreat);

  [state, runtimeState].forEach((slice) => {
    if (!slice || typeof slice !== 'object') return;
    Object.entries(slice).forEach(([key, value]) => {
      if (!hasUserData(value)) return;
      const number = numberFromStableThreatId(key) || Number(key);
      const stableKey = Number.isInteger(number) && number > 0 ? String(number) : String(key);
      if (seen.has(stableKey)) return;
      addThreat(fallbackThreatFromStateKey(key, tr));
    });
  });

  return rows;
}

/**
 * A threat decided as not relevant carries no rating, no risk justification and no measures into an
 * export. Values from an earlier assessment stay in the document (they return when the decision
 * changes) but would contradict the decision here; the reason for the decision takes their place.
 */
function exportedEntry(entry) {
  if (readRelevant(entry) !== false) return entry;
  return {
    relevant: false,
    neinBegruendung: readNonRelevanceJustification(entry),
    ...(entry.comment ? { comment: entry.comment } : {}),
  };
}

function buildThreatRecord(
  threat,
  storedEntry,
  stateKey,
  contextRecord,
  catalog,
  lang,
  exportCreatedAt,
  options = {},
) {
  const { tk, tr } = translatorsFor(lang);
  const number = threatNumber(threat);
  const stableId = threatStableId(threat, number);
  const entry = exportedEntry(storedEntry);
  const relevant = readRelevant(entry);
  const riskModel = getActiveRiskModel();
  const genericModel = !usesClassicStorage(riskModel);
  // Every panel is read through the status resolver. Score, band and
  // label only for an assessed panel; axis values only for an assessed or
  // partially assessed panel.
  const resolved = resolveThreat(entry || {}, riskModel);
  const inherent = panelExportView(resolved.inherent, relevant);
  const residual = panelExportView(resolved.residual, relevant);
  const showsValues = (view) => view.status === 'assessed' || view.status === 'partial';
  const axisValue = (view, key) => {
    if (!showsValues(view)) return '';
    const value = view.values[key];
    return isFiniteNumber(value) ? value : '';
  };
  const sharedS =
    showsValues(inherent) && isFiniteNumber(inherent.values.s)
      ? inherent.values.s
      : showsValues(residual) && isFiniteNumber(residual.values.s)
        ? residual.values.s
        : '';
  // Axis values with the written-out axis name ("Wahrscheinlichkeit 2, Auswirkung 3"),
  // never the internal axis key.
  const axisName = (key) => {
    const axis = (riskModel.axes || []).find((item) => item.key === key);
    return axis ? resolveAxisLabel(axis, lang) : key;
  };
  const fmt = (view) =>
    showsValues(view)
      ? Object.entries(view.values)
          .filter(([key, value]) => key !== 's' && isFiniteNumber(value))
          .map(([key, value]) => `${axisName(key)} ${value}`)
          .join(', ')
      : '';
  const inherentAxisValues = genericModel ? fmt(inherent) : '';
  const residualAxisValues = genericModel ? fmt(residual) : '';
  const bandLabel = (view) => (view.band ? resolveBandLabel(view.band, tk, lang) : '');
  const statusId = (view) => (view.showStatus ? view.status : '');
  const statusLabel = (view) => (view.showStatus ? panelStatusLabel(view.status, tk) : '');
  const linkedMeasures = linkedMeasuresForThreat(options.measures, number);
  const storedItems = readPlannedItems(entry);
  const plannedItems = storedItems.map((item) =>
    compactPlannedItemForExport(item, threat, lang, plannedMeasureState(item, threat, linkedMeasures)),
  );
  const recommended = relevant === false ? [] : recommendedMitigations(threat, tr);
  // Recommendations beside the planned measures, with the register state of one that is in use.
  const openRecommendations = recommended
    .map(({ id, text }) => ({ source: 'recommended', controlId: id, text }))
    .filter((item) => !isPlannedRecommendation(item, threat, storedItems))
    .map((item) => {
      const state = plannedMeasureState(item, threat, linkedMeasures);
      return {
        text: item.text,
        statusLabel: state.measure ? plannedMeasureStatusText(state, lang) : '',
        dueDate: state.dueDate,
      };
    });
  const comment = entry?.comment || entry?.massnahmen || '';
  const flags = buildThreatAuditFlags(threat);
  const frameworkReferences = buildThreatReferenceEvidenceRows(threat, { language: lang });
  const profileDecision = profileDecisionForThreat(options.profileSelection, stableId);

  return {
    exportSchemaVersion: THREAT_EXPORT_SCHEMA_VERSION,
    exportLanguage: lang,
    auditSchemaVersion: THREAT_AUDIT_SCHEMA_VERSION,
    exportCreatedAt,
    ...contextRecord,
    catalogId: catalog?.catalogId || catalog?.id || catalog?.meta?.catalogId || '',
    catalogVersion: catalog?.version || catalog?.catalogVersion || catalog?.meta?.version || '',
    catalogSchemaVersion:
      catalog?.schemaVersion || catalog?.schema || catalog?.meta?.schemaVersion || '',
    catalogMappingCountingMode: catalogMappingCountingMode(catalog),
    catalogName:
      catalog?.name || catalog?.title || catalog?.meta?.name || catalog?.source?.from || '',
    // The day the version names, as in the PDF: a timestamp shifts by a day between time zones.
    catalogUpdatedAt:
      datedVersionDay(catalog?.version || catalog?.catalogVersion || catalog?.meta?.version) ||
      catalog?.updatedAt ||
      catalog?.lastUpdated ||
      catalog?.meta?.updatedAt ||
      '',
    catalogDisplayName: publicCatalogDisplayName(catalog, lang),
    ...profileRecord(options.profileSelection, lang),
    threatProfileDecision: profileDecision?.decision || '',
    threatProfileDecisionSource: profileDecision?.decisionSource || profileDecision?.source || '',
    threatProfileDecisionReason: profileDecision?.decisionReason || profileDecision?.reason || '',
    threatProfileManualOverride: profileDecision
      ? boolLabel(profileDecision.manualOverride === true, lang)
      : '',
    threatProfileReviewStatus: profileDecision?.reviewStatus || '',
    threatProfileDecisionJson: safeJson(profileDecision || ''),
    threatProfileDecisionLabel: labelFrom(PROFILE_DECISION_LABELS, profileDecision?.decision, lang),
    threatProfileReviewStatusLabel: labelFrom(
      PROFILE_REVIEW_LABELS,
      profileDecision?.reviewStatus,
      lang,
    ),
    threatId: number || threat?.id || '',
    stableThreatId: stableId || '',
    assessmentStateKey: stateKey,
    customThreat: threat?.custom ? labels(lang).custom : labels(lang).standard,
    threatName: threatName(threat, tr),
    threatDescription: threatDescription(threat, tr),
    lifecyclePhase: threatPhase(threat, tk),
    riskType: riskTypeLabel(threat?.riskType || threat?.type, lang),
    riskGroup: threatRiskGroup(threat, tk),
    relevance: relevanceLabel(relevant, lang),
    isRelevant: relevant === null ? '' : boolLabel(relevant, lang),
    nonRelevanceJustification: readNonRelevanceJustification(entry),
    protectionLevelS: sharedS,
    inherentLto: genericModel ? '' : axisValue(inherent, 'lto'),
    inherentVf: genericModel ? '' : axisValue(inherent, 'vf'),
    inherentRiskScore: isFiniteNumber(inherent.score) ? inherent.score : '',
    inherentRiskBand: inherent.bandId || '',
    inherentRiskLabel: bandLabel(inherent),
    inherentAssessmentStatus: statusId(inherent),
    inherentAssessmentStatusLabel: statusLabel(inherent),
    residualLto: genericModel ? '' : axisValue(residual, 'lto'),
    residualVf: genericModel ? '' : axisValue(residual, 'vf'),
    residualRiskScore: isFiniteNumber(residual.score) ? residual.score : '',
    residualRiskBand: residual.bandId || '',
    residualRiskLabel: bandLabel(residual),
    residualAssessmentStatus: statusId(residual),
    residualAssessmentStatusLabel: statusLabel(residual),
    riskModelId: riskModel.id,
    // Readable model description from its axes; the model id is internal.
    riskModelName: `${lang === 'en' ? 'Axes' : 'Achsen'}: ${(riskModel.axes || [])
      .map((axis) => resolveAxisLabel(axis, lang))
      .filter(Boolean)
      .join(', ')}`,
    riskModelSchemaVersion: riskModel.exportSchema?.version || riskModel.schemaVersion || '',
    inherentAxisValues,
    residualAxisValues,
    plannedMitigationCount: plannedItems.length,
    plannedMitigations: plannedItems
      .map((item) => item.text)
      .filter(Boolean)
      .join(LIST_SEPARATOR),
    plannedMitigationDetailsJson: safeJson(plannedItems),
    plannedMitigationDetails: plannedItemsText(plannedItems, lang, threat?.custom === true),
    recommendedMitigationCount: recommended.length,
    recommendedMitigations: recommended
      .map((item) => item.text)
      .filter(Boolean)
      .join(LIST_SEPARATOR),
    openRecommendationsJson: safeJson(openRecommendations),
    riskJustification: readJustification(entry),
    comment,
    privacyRelevant: boolLabel(flags.privacyRelevant, lang),
    safetyRelevant: boolLabel(flags.safetyRelevant, lang),
    securityRelevant: boolLabel(flags.securityRelevant, lang),
    complianceRelevant: boolLabel(flags.complianceRelevant, lang),
    frameworkReferencesJson: safeJson(frameworkReferences),
    frameworkReferences: frameworkReferencesText(frameworkReferences),
    relatedThreats: joinList(threat?.relatedThreats),
    assessmentStateJson: safeJson(compactAssessmentStateForExport(entry, plannedItems)),
  };
}

/**
 * Readable cell value of one column. Records keep the raw machine values; the
 * table shows dates in the export locale, translated system types and the
 * public catalog name.
 */
const DISPLAY_VALUES = Object.freeze({
  exportCreatedAt: (record, lang) => formatPublicDateTime(record.exportCreatedAt, lang),
  threatProfileAppliedAt: (record, lang) =>
    formatPublicDateTime(record.threatProfileAppliedAt, lang),
  catalogUpdatedAt: (record, lang) => formatPublicDate(record.catalogUpdatedAt, lang),
  catalogName: (record) => record.catalogDisplayName ?? record.catalogName,
  systemTypes: (record) => record.systemTypesLabel ?? record.systemTypes,
});

function displayValue(record, key, lang) {
  const format = DISPLAY_VALUES[key];
  const value = format ? format(record, lang) : record[key];
  return value ?? '';
}

/** Context-module columns only appear when the assessment carries context data. */
function visibleColumns(columns, records) {
  return columns.filter(
    ([key, header]) =>
      !header?.context || records.some((record) => String(record[key] ?? '').trim() !== ''),
  );
}

function projectMatrix(records, baseColumns, lang) {
  const columns = visibleColumns(baseColumns, records);
  const headers = columns.map(([, header]) => header[lang] || header.en);
  const rows = normalizeTableRows(
    records.map((record) => columns.map(([key]) => displayValue(record, key, lang))),
    lang,
  );
  return { headers, rows, records, columns, delimiter: THREAT_CSV_DELIMITER };
}

export function buildThreatExportMatrix(options = {}) {
  const lang = options.language || activeLanguage();
  const project = options.project || getState('project') || {};
  const system = options.system || readSystemData();
  const state = options.state || getState('threats') || {};
  const runtimeState = options.runtimeState || readRuntimeThreatState();
  const catalog = options.catalog || getCatalog();
  const profileSelection =
    options.profileSelection === undefined
      ? getActiveThreatProfileSelection()
      : options.profileSelection;
  const exportCreatedAt = options.exportCreatedAt || new Date().toISOString();
  const contextRecord = buildContextRecord(system, lang, project);
  const measures = resolveMeasureExportItems(options);
  const threats = collectThreats(state, runtimeState, catalog, {
    profileSelection,
    lang,
  });
  const records = threats.map((threat) => {
    const entry = chooseEntry(
      readThreatEntry(state, threat.id || threat.number),
      readThreatEntry(runtimeState, threat.id || threat.number),
    );
    const stateKey = stateKeyForThreat(state, threat) || stateKeyForThreat(runtimeState, threat);
    return buildThreatRecord(
      threat,
      entry,
      stateKey,
      contextRecord,
      catalog,
      lang,
      exportCreatedAt,
      {
        profileSelection,
        measures,
      },
    );
  });

  return projectMatrix(records, activeColumns(), lang);
}

export function buildThreatProfileAuditMatrix(options = {}) {
  const lang = options.language || activeLanguage();
  const project = options.project || getState('project') || {};
  const system = options.system || readSystemData();
  const state = options.state || getState('threats') || {};
  const runtimeState = options.runtimeState || readRuntimeThreatState();
  const catalog = options.catalog || getCatalog();
  const profileSelection =
    options.profileSelection === undefined
      ? getActiveThreatProfileSelection()
      : options.profileSelection;
  const exportCreatedAt = options.exportCreatedAt || new Date().toISOString();
  const contextRecord = buildContextRecord(system, lang, project);
  const measures = resolveMeasureExportItems(options);
  const records = catalogThreats(catalog).map((threat) => {
    const entry = chooseEntry(
      readThreatEntry(state, threat.id || threat.number),
      readThreatEntry(runtimeState, threat.id || threat.number),
    );
    const stateKey = stateKeyForThreat(state, threat) || stateKeyForThreat(runtimeState, threat);
    return buildThreatRecord(
      threat,
      entry,
      stateKey,
      contextRecord,
      catalog,
      lang,
      exportCreatedAt,
      {
        profileSelection,
        measures,
      },
    );
  });
  return { ...projectMatrix(records, activeColumns(), lang), profileAudit: true };
}

function publicThreatRecord(record, catalog, lang) {
  return {
    ...record,
    exportCreatedAt: formatPublicDateTime(record.exportCreatedAt, lang),
    catalogName: publicCatalogDisplayName(catalog, lang),
    catalogUpdatedAt: formatPublicDate(record.catalogUpdatedAt, lang),
  };
}

export function buildPublicThreatExportMatrix(options = {}) {
  const raw = buildThreatExportMatrix(options);
  const lang = options.language || raw.records?.[0]?.exportLanguage || activeLanguage();
  const catalog = options.catalog || getCatalog();
  const records = raw.records.map((record) => publicThreatRecord(record, catalog, lang));
  return {
    ...raw,
    ...projectMatrix(records, activePublicColumns(), lang),
    public: true,
  };
}

export function threatMatrixToDelimitedText(matrix, delimiter = THREAT_CSV_DELIMITER) {
  const allRows = [matrix.headers, ...matrix.rows];
  return allRows.map((row) => row.map(escapeCSV).join(delimiter)).join('\r\n');
}
