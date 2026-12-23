/**
 * @file core/analysis-state-adapter.js
 * @module core/analysis-state-adapter
 *
 * Adapter for the persisted analysis state: autosave, version export/import,
 * custom threats and mitigation tracking. It keeps the persisted JSON shape
 * while storing live data in the modular state/runtime surfaces.
 */

import { getState, replaceState, resetState, setState, subscribe } from './state.js';
import { runtimeText, runtimeLanguage } from './runtime-i18n.js';
import { defaultCatalogCountParams } from './catalog-count.js';
import { toast } from '../components/toast.js';
import { rkfConfirm } from '../components/confirm.js';
import {
  readContextModules,
  readSystemDataFlat,
  readSystemData,
  toFlatSystemData,
} from './system-data.js';
import { isContextModulesLabEnabled } from './context-modules-flag.js';
import { canonicalSystemType } from './system-type-aliases.js';
import {
  blankEntry,
  catalogLooksLikeDefaultThreatBasis,
  getCatalog,
  getDefaultCatalog,
  countCatalogMappings,
  normalizeThreatsSlice,
  normalizeEntry,
  readThreatEntry,
  THREAT_AUDIT_SCHEMA_VERSION,
  threatStateKeys,
} from '../data/threats/index.js';
import { validateCatalog } from '../data/threats/catalog-validate.js';
import { isWorkingWindowHandoffActive } from './working-window-handoff.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { createAssessmentUid, keepOrCreateAssessmentUid } from './assessment-uid.js';
import { resolvePanelAssessment, withPanelAxisValue } from '../data/risk-model/evaluation.js';
import { riskModelStamp, riskModelStampMatches } from '../data/risk-model/fingerprint.js';
import { composeContentVersion } from '../data/content-version.js';
import {
  activateCatalogBasis,
  resetCatalogToDefault,
  resolvePersistedCatalogBasis,
  toCatalogArray,
} from './catalog-upload.js';
import { getActiveThreatProfileSelection } from './threat-profile-selection.js';
import { SYSTEM_PROFILE_STATE_KEY, sanitizeStoredSystemProfile } from './system-profile-state.js';
import { isSessionOnlyCatalogActive } from './session-only-catalog.js';
import { readEuAiActExportState } from './eu-ai-act-state.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  normalizeEuAiActComplianceCheckAttestations,
  readEuAiActComplianceCheckAttestations,
  readEuAiActComplianceCheckOrphans,
  readEuAiActComplianceChecks,
  readEuAiActComplianceEvidence,
  readEuAiActComplianceKeySchemaVersion,
  setEuAiActComplianceEvidence,
  setEuAiActComplianceChecks,
} from './eu-ai-act-compliance-state.js';
import { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION } from '../data/eu-ai-act/compliance-controls.js';
import { migrateEuAiActComplianceChecks } from './eu-ai-act-compliance-migration.js';
import { normalizeFriaSlice } from '../data/eu-ai-act/fria.js';
import {
  EU_AI_ACT_RUNTIME_SCHEMA_VERSION,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
} from './eu-ai-act-runtime.js';
import { GDPR_STORAGE_KEY, normalizeGdprState } from './dsgvo-state.js';
import { readGdprRuntimeState } from './dsgvo-runtime-state.js';
import { resetModernGdprRuntime, restoreModernGdprRuntime } from './dsgvo-runtime.js';
import { createGdprBackup } from './gdpr-backups.js';
import { requestStatusPillRefresh } from './status-pill-refresh.js';
import { goToAppStep } from './router.js';
import {
  registerAnalysisFlushHandler,
  registerAnalysisSaveRequestHandler,
} from './analysis-flush-registry.js';
import { createAutosaveCoordinator } from './autosave-coordinator.js';
import {
  createStorageRecoveryRevisionTracker,
  shouldBlockStorageRecovery,
} from './storage-recovery-revision.js';
import { setLastUndo as setSharedLastUndo } from './undo.js';
import { buildFilename, downloadBlob, flushExportState } from '../export/utils.js';
import { exportFileLabel } from '../export/export-file-names.js';
import { publicJsonExportLabel } from '../export/export-policy.js';
import {
  projectEditableCatalog,
} from '../export/customer-json-projection.js';
import { buildGeneratorStamp } from './build-info.js';
import {
  refreshCatalogView,
  resetCatalogView,
  syncAllThreatRowsFromStore,
  syncThreatProgressUi,
} from '../steps/step2-threats.js';
import {
  COMBINED_ASSESSMENT_EXPORT_TYPE,
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
} from '../contracts.js';
import {
  checkpointWorkingDocument,
  commitWorkingDocument,
  getAssessmentLifecycle,
  lifecycleProbe,
  registerWorkingStateSource,
  submitWorkingCells,
} from './persistence/assessment-store.js';
import {
  encodeAssessmentAutosaveBlob,
  ASSESSMENT_AUTOSAVE_KEY,
  readStorageItem,
} from './assessment-persistence-port.js';
import {
  COMBINED_ASSESSMENT_IMPORT_MAX_BYTES,
  MEASURES_SCHEMA_VERSION,
  assessmentContentSlices,
  assessmentHasUserContent,
  combinedAssessmentReaderEnvelope,
  isRestartLockRuntimeExport,
  stampAssessmentStateReaderEnvelope,
  validateCombinedAssessmentPayload,
} from './combined-assessment-contract.js';
import {
  IMPORT_ERROR_CODES,
  APP_FILE_KINDS,
  classifyImportFailure,
  detectFutureVersion,
  detectAppFileKind,
  importErrorMessage,
} from './import/import-error-taxonomy.js';
import { runGuardedReplaceImport } from './import/guarded-import.js';
import {
  assessmentBackupAvailable,
  backupOpenAssessmentBeforeImport,
  registerAssessmentBackupProvider,
} from './import/assessment-backup.js';
import { confirmAssessmentReplacement } from '../components/import-replace-confirm.js';
import { emit } from './events.js';
import { clearProjectBackupStatus } from './project-backup-status.js';
import { normalizeMeasure, migrateMassnTrackItem } from '../measures/measure-model.js';
import { stableUuid } from '../utils/stable-uuid.js';
import {
  evaluateModuleStateJsonSize,
  EU_AI_ACT_IMPORTED_STATE_MAX_BYTES,
  MODULE_STATE_JSON_TOTAL_MAX_BYTES,
} from './module-state-json-size-policy.js';

const AUTOSAVE_KEY = ASSESSMENT_AUTOSAVE_KEY;
// Mirrors of the EU AI Act state export envelope (export/eu-ai-act-state-export.js),
// kept as literals so this module does not load the exporter eagerly.
const EU_AI_ACT_STATE_EXPORT_TYPE = 'eu-ai-act-state';
const EU_AI_ACT_STATE_SCHEMA_VERSION = '1.0';
const EU_AI_ACT_STATE_SCHEMA_ID = 'eu-ai-act-state/v1';
const EU_AI_ACT_COMBINED_EXPORT_TYPE = COMBINED_ASSESSMENT_EXPORT_TYPE;
const EU_AI_ACT_ALLOWED_IMPORT_TYPES = new Set([
  EU_AI_ACT_STATE_EXPORT_TYPE,
  EU_AI_ACT_COMBINED_EXPORT_TYPE,
]);

const USER_GROUP_ALIASES = Object.freeze({
  internal: 'internal',
  intern: 'internal',
  employees: 'internal',
  employee: 'internal',
  mitarbeiter: 'internal',
  'internal users': 'internal',
  'privileged internal': 'internal',
  'privileged-internal': 'internal',
  'privilegierte interne': 'internal',
  external: 'external',
  extern: 'external',
  customers: 'external',
  customer: 'external',
  applicants: 'external',
  'professional users': 'external',
  'professional-users': 'external',
  fachanwender: 'external',
  both: 'both',
  mixed: 'both',
  gemischt: 'both',
  'internal and external': 'both',
  'employees and applicants': 'both',
  'employees-and-applicants': 'both',
  systems: 'systems',
  systeme: 'systems',
  'machine users': 'systems',
  'service accounts': 'systems',
});

function emptyMeasures() {
  return { schemaVersion: MEASURES_SCHEMA_VERSION, items: [], idCounter: 1 };
}

const runtime = {
  versioning: { major: 1, minor: 0, history: [] },
  customThreats: [],
  catalogVersions: [],
  customIdCounter: 101,
  massnTrack: [],
  massnIdCounter: 1,
  measures: emptyMeasures(),
};

function clone(value) {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function positiveInteger(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function nextCustomThreatCounterFrom(items) {
  const maxId = asArray(items).reduce((max, item) => {
    const id = positiveInteger(item?.id) || positiveInteger(item?.number);
    return id ? Math.max(max, id) : max;
  }, 100);
  return Math.max(101, maxId + 1);
}

function massnSequenceNumber(value) {
  if (value == null) return null;
  const match = String(value)
    .trim()
    .match(/^m(\d+)$/i);
  if (match) return positiveInteger(match[1]);
  return positiveInteger(value);
}

function nextTrackedMitigationCounterFrom(items) {
  const maxId = asArray(items).reduce((max, item) => {
    const id = massnSequenceNumber(item?.id);
    return id ? Math.max(max, id) : max;
  }, 0);
  return Math.max(1, maxId + 1);
}

/**
 * Maps tracked-mitigation entries (`massnTrack`) losslessly onto `measure`
 * items. IDs come from stableUuid over the entry ID and index, so they are
 * stable within one restore and collision-free across entries.
 */
function massnTrackToMeasures(massnTrackItems) {
  const nowIsoValue = new Date().toISOString();
  return asArray(massnTrackItems).map((item, index) =>
    migrateMassnTrackItem(item, {
      id: `msr-${stableUuid(`massnTrack:${item?.id ?? index}:${index}`)}`,
      nowIso: nowIsoValue,
    }),
  );
}

/**
 * Restores `runtime.measures` from the blob. The register is stored with
 * schemaVersion MEASURES_SCHEMA_VERSION. Tracked mitigations seed the register
 * only while it has no items, so a stored register is never derived again.
 */
function restoreMeasuresFromBlob(blob) {
  const raw = asObject(blob.measures);
  const items = asArray(raw.items);
  if (items.length > 0) {
    return {
      schemaVersion: MEASURES_SCHEMA_VERSION,
      items: items.map(normalizeMeasure),
      idCounter: positiveInteger(raw.idCounter) || 1,
    };
  }
  const massnTrack = asArray(blob.massnTrack);
  if (massnTrack.length > 0) {
    return { ...emptyMeasures(), items: massnTrackToMeasures(massnTrack) };
  }
  return emptyMeasures();
}

function currentVersionLabel() {
  return `v${runtime.versioning.major || 1}.${runtime.versioning.minor || 0}`;
}

function tr(key, fallback = '', params = {}) {
  return runtimeText(key, fallback, params);
}

function setText(id, value) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) el.textContent = String(value);
}

function setValue(id, value) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) el.value = value == null ? '' : String(value);
}

function setChecked(id, checked) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) {
    el.checked = !!checked;
    el.closest?.('.sys-check')?.classList.toggle('checked', !!checked);
  }
}

function normalizeChoiceToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[()]/g, ' ')
    .replace(/[_/]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueCompact(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = String(value || '').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function updateVersionUi(lastDate = '') {
  const label = currentVersionLabel();
  setText('rkf-ver-label', label);
  setText('cur-ver-badge', label);
  setText('cur-ver-inline', label);
  setText(
    'cur-ver-date',
    lastDate ? `${tr('versioning.lastSaved', 'Last saved')}: ${lastDate}` : '',
  );

  const history = typeof document !== 'undefined' ? document.getElementById('ver-history') : null;
  if (!history) return;
  const entries = asArray(runtime.versioning.history);
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'ver-empty';
    empty.textContent = tr('versioning.noVersionsYet', 'No saved versions yet');
    history.replaceChildren(empty);
    return;
  }
  history.replaceChildren(
    ...entries
      .slice()
      .reverse()
      .map((item) => {
        const row = document.createElement('div');
        row.className = 'ver-item';
        const date = item.date ? new Date(item.date).toLocaleString() : '';
        const num = document.createElement('span');
        num.className = 'ver-item-num';
        num.textContent = item.num || '';
        const dateEl = document.createElement('span');
        dateEl.className = 'ver-item-date';
        dateEl.textContent = date;
        const note = document.createElement('span');
        note.className = 'ver-item-note';
        note.textContent = item.note || '';
        row.replaceChildren(num, dateEl, note);
        // Long notes (e.g. threat-selection changelogs) are truncated to one line;
        // let the user expand/collapse each entry to read the full text.
        if (item.note && String(item.note).trim()) {
          row.classList.add('ver-item-expandable');
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          row.setAttribute('aria-expanded', 'false');
          row.title = tr('versioning.toggleEntry', 'Expand or collapse entry');
          const toggle = () => {
            const expanded = row.classList.toggle('ver-item-expanded');
            row.setAttribute('aria-expanded', expanded ? 'true' : 'false');
          };
          row.addEventListener('click', toggle);
          row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
              event.preventDefault();
              toggle();
            }
          });
        }
        return row;
      }),
  );
}

function readChangelogNote() {
  return typeof document !== 'undefined'
    ? document.getElementById('ver-changelog')?.value?.trim?.() || ''
    : '';
}

function clearConsumedChangelogNote() {
  const field = typeof document !== 'undefined' ? document.getElementById('ver-changelog') : null;
  if (!field) return;
  if (field.value === '') return;
  field.value = '';
  if (typeof Event === 'function') {
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function readIsoState() {
  if (typeof document === 'undefined') return {};
  return {
    iso27001: !!document.getElementById('iso27001')?.checked,
    iso42001: !!document.getElementById('iso42001')?.checked,
    iso27701: !!document.getElementById('iso27701')?.checked,
    iec62443: !!document.getElementById('iec62443')?.checked,
  };
}

function readThreatProfileLabAutosaveState() {
  if (typeof window === 'undefined') return null;
  const reader = window.__RKF_GET_THREAT_PROFILE_STATE__;
  if (typeof reader !== 'function') return null;
  try {
    const state = reader();
    return state && typeof state === 'object' && !Array.isArray(state) ? clone(state) : null;
  } catch (err) {
    console.warn('[RKF] Threat profile state read failed:', err);
    return null;
  }
}

function compactThreatProfileLabForAutosave(threatProfileState) {
  if (!threatProfileState || typeof threatProfileState !== 'object') return null;
  const compact = clone(threatProfileState);
  if (catalogLooksLikeDefaultThreatBasis(compact.sourceCatalog)) {
    compact.sourceCatalog = {
      catalogId: compact.sourceCatalog.catalogId || 'riskfant.default',
      name: compact.sourceCatalog.name || 'riskfant default threat catalog',
      version: compact.sourceCatalog.version || '',
      threatCount: asArray(compact.sourceCatalog.threats).length,
      defaultCatalog: true,
    };
  }
  return compact;
}

function activeCatalogCounts(catalog = getCatalog(), threatProfileSelection = null) {
  const threats = asArray(catalog?.threats);
  const result = asObject(threatProfileSelection?.result || threatProfileSelection);
  const visibleProfileThreats =
    threatProfileSelection?.applied === true
      ? asArray(result.includedThreatIds).length + asArray(result.optionalThreatIds).length
      : threats.length;
  return {
    totalThreats: threats.length,
    activeThreats: visibleProfileThreats,
    hiddenThreats:
      threatProfileSelection?.applied === true ? asArray(result.hiddenThreatIds).length : 0,
    mappings: countCatalogMappings(catalog),
    mappingCountingMode: catalog?.counts?.mappingCountingMode || 'structured-framework-array-entry',
  };
}

function threatAssessmentExportKey(threat, index = 0) {
  const number = Number(threat?.number);
  if (Number.isInteger(number) && number > 0) return String(number);
  const numericId = Number(threat?.id);
  if (Number.isInteger(numericId) && numericId > 0) return String(numericId);
  const numericAlias = threatStateKeys(threat?.id).find(
    (key) => Number.isInteger(Number(key)) && Number(key) > 0,
  );
  if (numericAlias) return String(numericAlias);
  const rawId = String(threat?.id || '').trim();
  return rawId || String(index + 1);
}

function markThreatAliases(usedKeys, threat, exportKey) {
  usedKeys.add(String(exportKey));
  for (const id of [threat?.id, threat?.number, exportKey]) {
    for (const key of threatStateKeys(id)) usedKeys.add(String(key));
  }
}

function buildCompleteThreatAssessments() {
  const normalized = normalizeThreatsSlice(getState('threats') || {});
  const complete = {};
  const usedKeys = new Set();
  const catalogThreats = asArray(getCatalog()?.threats);

  catalogThreats.forEach((threat, index) => {
    const exportKey = threatAssessmentExportKey(threat, index);
    const stored =
      readThreatEntry(normalized, threat?.id) ||
      readThreatEntry(normalized, threat?.number) ||
      normalized[exportKey] ||
      blankEntry();
    complete[exportKey] = normalizeEntry(stored);
    markThreatAliases(usedKeys, threat, exportKey);
  });

  runtime.customThreats.forEach((threat, index) => {
    const exportKey = threatAssessmentExportKey(threat, catalogThreats.length + index);
    const stored =
      readThreatEntry(normalized, threat?.id) ||
      readThreatEntry(normalized, threat?.number) ||
      normalized[exportKey] ||
      blankEntry();
    complete[exportKey] = normalizeEntry(stored);
    markThreatAliases(usedKeys, threat, exportKey);
  });

  for (const [key, value] of Object.entries(normalized)) {
    if (usedKeys.has(String(key))) continue;
    complete[key] = normalizeEntry(value);
  }

  return complete;
}

function writeProjectToDom(system = {}, iso = {}) {
  setValue('sys-name', system.name || '');
  setValue('sys-desc', system.desc || system.description || '');
  setValue('sys-phase', system.phase || system.deploymentPhase || '');
  setValue('sys-users', normalizeUserGroup(system.users || system.userGroup || ''));
  setValue('sys-owner', system.owner || '');
  setValue('sys-app-id', system.appId || '');
  setValue('sys-grc-id', system.grcId || system.grcRefId || '');
  setChecked('iso27001', !!iso.iso27001);
  setChecked('iso42001', !!iso.iso42001);
  setChecked('iso27701', !!iso.iso27701);
  setChecked('iec62443', !!iso.iec62443);
  if (isContextModulesLabEnabled()) {
    writeContextModulesToDom(system.contextModules || {});
  }

  const typeSource = Array.isArray(system.systemTypes)
    ? system.systemTypes.length
      ? system.systemTypes
      : system.type
    : system.systemTypes || system.type;
  const types = new Set(normalizeSystemTypes(typeSource));
  if (typeof document !== 'undefined') {
    document.querySelectorAll('input[name="sys-type"]').forEach((checkbox) => {
      const normalizedValue = normalizeSystemTypeValue(checkbox.value);
      checkbox.checked = types.has(checkbox.value) || types.has(normalizedValue);
      checkbox.closest?.('.sys-check')?.classList.toggle('checked', checkbox.checked);
    });
  }
}

function normalizeSystemTypeValue(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '-') return '';
  // One alias table with the display (system-type-aliases.js).
  return canonicalSystemType(raw) || raw;
}

function normalizeSystemTypes(value) {
  const items = Array.isArray(value)
    ? value
    : String(value || '')
        .split(',')
        .map((item) => item.trim());
  return uniqueCompact(items.map(normalizeSystemTypeValue));
}

function normalizeUserGroup(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '-') return '';
  return USER_GROUP_ALIASES[normalizeChoiceToken(raw)] || raw;
}

// Named re-exports so the Bulk-/Inventar-Import preview canonicalizes phase /
// user-group / system-type choices with the SAME resolvers the restore path
// uses on open - no divergent second copy (see system-choice-normalize.js).
export { normalizeSystemTypeValue, normalizeSystemTypes, normalizeUserGroup };

/**
 * Restore fallback for one step-1 field (name/desc/owner/phase/appId/grcId):
 * `system.*` is the leading source of the restore path; only when it is
 * missing or empty does the restore fall back to the `project.*` copy that the
 * inventory seed mirrors defensively. `project.*` never wins against a present
 * `system.*` field, the same conservative rule as the `restoredSystemTypes` /
 * `userGroup` merge in `restoreAnalysisState`. The result feeds both
 * `setState('project', ...)` and the merged object passed to
 * `writeProjectToDom`, so both readers apply one rule.
 *
 * @param {object} system      `asObject(blob.system)`
 * @param {object} project     `asObject(blob.project)`
 * @param {string} systemKey    field name in the `system` shape
 * @param {string} [projectKey] field name in the `project` shape (default: systemKey)
 * @returns {string}
 */
function readProjectField(system, project, systemKey, projectKey = systemKey) {
  // Non-string values (numbers/objects from foreign or hand-edited blobs)
  // count as missing; the return value is always a string.
  const asString = (value) => (typeof value === 'string' ? value : '');
  const systemValue = asString(system?.[systemKey]);
  if (systemValue) return systemValue;
  // Some writers use the full field names inside system itself. Resolve that
  // alias before the defensive project copy, or a first autosave would replace
  // descriptions/phases/references with blanks.
  const systemAlias = asString(system?.[projectKey]);
  if (systemAlias) return systemAlias;
  return asString(project?.[projectKey]);
}

function restoredSystemTypes(system = {}, project = {}, threatProfileState = {}) {
  const projectTypes = normalizeSystemTypes(project.systemTypes);
  if (projectTypes.length) return projectTypes;
  const systemTypes = normalizeSystemTypes(system.systemTypes);
  if (systemTypes.length) return systemTypes;
  const flatTypes = normalizeSystemTypes(system.type);
  if (flatTypes.length) return flatTypes;
  const profileSelectionTypes = normalizeSystemTypes(threatProfileState?.selection?.systemTypes);
  if (profileSelectionTypes.length) return profileSelectionTypes;
  return normalizeSystemTypes(threatProfileState?.result?.selectedSystemTypes);
}

function writeContextModulesToDom(context = {}) {
  if (!isContextModulesLabEnabled()) return;
  if (typeof document === 'undefined') return;
  const setCtxValue = (moduleId, key, value) => {
    const el = document.getElementById(`ctx-${moduleId}-${key}`);
    if (el) el.value = value || '';
  };
  const targets =
    Array.isArray(context.exportTargets) && context.exportTargets.length
      ? context.exportTargets
      : ['itsm'];
  ['itsm', 'grc', 'ea', 'custom'].forEach((id) => {
    const el = document.getElementById(`ctx-target-${id}`);
    if (el) el.checked = targets.includes(id);
  });
  const selection = context.moduleSelection || {};
  ['identity', 'ownership', 'deployment', 'cmdb', 'data', 'aiSystem', 'complianceRefs'].forEach(
    (id) => {
      const el = document.getElementById(`ctx-module-${id}`);
      if (el) el.checked = selection[id] !== false;
    },
  );
  Object.entries({
    ownership: context.ownership,
    deployment: context.deployment,
    cmdb: context.cmdb,
    data: context.data,
    aiSystem: context.aiSystem,
    complianceRefs: context.complianceRefs,
  }).forEach(([moduleId, values]) => {
    Object.entries(values || {}).forEach(([key, value]) => setCtxValue(moduleId, key, value));
  });
}

function syncProjectStateFromDom() {
  const data = readSystemData();
  const contextEnabled = isContextModulesLabEnabled();
  const contextModules = contextEnabled ? readContextModules() : null;
  const next = {
    name: data.name,
    owner: data.owner,
    deploymentPhase: data.deploymentPhase,
    userGroup: data.userGroup,
    systemTypes: data.systemTypes,
    description: data.description,
    appId: data.appId,
    grcRefId: data.grcRefId,
    ...(contextEnabled ? { contextModules: contextModules || {} } : {}),
    ...readIsoState(),
    changelogNote:
      typeof document !== 'undefined' ? document.getElementById('ver-changelog')?.value || '' : '',
  };
  const current = getState('project') || {};
  // Building a snapshot must not itself create another dirty revision. Step-1
  // handlers normally keep the store current; this guarded fallback only
  // writes when an uncovered DOM field actually differs.
  if (JSON.stringify(current) !== JSON.stringify({ ...current, ...next })) {
    setState('project', next);
  }
}

/**
 * In the pinned-export (Evidence-Bundle) context, overwrite the wall-clock
 * timestamps the live threat-profile selection state carries with the pinned
 * `contentDate`, so the serialized selectionState JSON is byte-stable across two builds of
 * the same state. The live `buildThreatProfileLabState()` stamps a fresh
 * `updatedAt: new Date()` on every read and may leave `appliedAt` null/absent;
 * both are the per-export wall-clock sources that would otherwise drift and
 * break the bundleHash. Outside the bundle context (no `contentDate`) the selectionState
 * object is returned unchanged so the interactive/normal export is untouched.
 * @param {object|null} selectionState Compacted threat-profile selection state (mutated in place when pinned).
 * @param {string} contentDate Pinned ISO timestamp ('' = no pinning).
 * @returns {object|null}
 */
function pinThreatProfileLabClock(selectionState, contentDate) {
  if (!contentDate || !selectionState || typeof selectionState !== 'object') return selectionState;
  // updatedAt is always present from buildThreatProfileLabState and is the
  // primary per-read wall-clock leak.
  selectionState.updatedAt = contentDate;
  // appliedAt is only meaningful for an applied selection; pin its fallback so
  // the bundle never embeds a live/`new Date()`-derived applied timestamp.
  const applied = selectionState.applied === true || selectionState.selection?.applied === true;
  if (applied) {
    if (!selectionState.appliedAt) selectionState.appliedAt = contentDate;
    if (
      selectionState.selection &&
      typeof selectionState.selection === 'object' &&
      !selectionState.selection.appliedAt
    ) {
      selectionState.selection.appliedAt = selectionState.appliedAt;
    }
    if (
      selectionState.result &&
      typeof selectionState.result === 'object' &&
      !selectionState.result.appliedAt
    ) {
      selectionState.result.appliedAt = selectionState.appliedAt;
    }
  }
  return selectionState;
}

/**
 * Persistable projection of the `compare` slice.
 *
 * `comparisonResults` is a derived, runtime-only view that Step 4 recomputes
 * from the live threat scores on every entry and every comparison export.
 * Persisting it (autosave, project file, combined JSON) would let a stale
 * result set survive a reload and diverge from the comparison PDF. Only the
 * loaded baseline and the view filter are persisted; a `comparisonResults`
 * array (or any other transient field) in a stored state or import is
 * dropped on read without error.
 *
 * @param {object} compare - raw `compare` slice or imported blob field
 * @returns {{ baselineData?: object, activeFilter?: string }}
 */
export function persistableCompareSlice(compare) {
  const source = asObject(compare);
  const persisted = {};
  if (source.baselineData && typeof source.baselineData === 'object') {
    persisted.baselineData = source.baselineData;
  }
  if (typeof source.activeFilter === 'string' && source.activeFilter) {
    persisted.activeFilter = source.activeFilter;
  }
  return persisted;
}

/** Every assessment key of a catalog's threats (stable id, number, export key). */
function catalogThreatKeys(catalog) {
  const keys = new Set();
  asArray(catalog?.threats).forEach((threat, index) => {
    for (const key of [threat?.id, threat?.stableId, threat?.number]) {
      if (key !== undefined && key !== null && key !== '') keys.add(String(key));
    }
    keys.add(threatAssessmentExportKey(threat, index));
  });
  return keys;
}

/**
 * Stored view of the threat assessments while a session-only catalog is active: evaluations
 * of threats that exist only in the session catalog end with the session. Evaluations of threats the
 * stored catalog knows, and of own threats, stay.
 */
function storedThreatAssessments(assessments, sessionCatalog, storedCatalog) {
  const sessionKeys = catalogThreatKeys(sessionCatalog);
  const storedKeys = catalogThreatKeys(storedCatalog);
  const out = {};
  for (const [key, value] of Object.entries(asObject(assessments))) {
    if (sessionKeys.has(key) && !storedKeys.has(key)) continue;
    out[key] = value;
  }
  return out;
}

function buildAutosaveBlob(extra = {}, { contentDate = '', includeSessionCatalog = false } = {}) {
  syncProjectStateFromDom();
  const project = getState('project') || {};
  const projectSystemTypes = normalizeSystemTypes(project.systemTypes);
  const system = {
    ...readSystemDataFlat(),
    systemTypes: projectSystemTypes,
  };
  if ((!system.type || system.type === '-') && projectSystemTypes.length) {
    system.type = projectSystemTypes.join(', ');
  }
  // Disabled modules must not manufacture an empty classification runtime in
  // an otherwise module-local backup. Keep any actual central state visible
  // to validation instead of silently stripping foreign assessment content.
  const aiact = readEuAiActExportState();
  const complianceChecks = readEuAiActComplianceChecks();
  const complianceEvidence = readEuAiActComplianceEvidence();
  const complianceCheckAttestations = readEuAiActComplianceCheckAttestations();
  const complianceKeySchemaVersion = readEuAiActComplianceKeySchemaVersion();
  const complianceCheckOrphans = readEuAiActComplianceCheckOrphans();
  const gdpr = readGdprAutosaveState();
  const currentRiskModelStamp = () => riskModelStamp(getActiveRiskModel());
  const threatProfileState = pinThreatProfileLabClock(
    compactThreatProfileLabForAutosave(readThreatProfileLabAutosaveState()),
    contentDate,
  );
  // A catalog imported for this session only (customThreatCatalog: 'transient') never reaches a stored
  // state: storage, recovery and project file carry the stored catalog (the shipped default)
  // and only the evaluations it knows. Exports of the open session (includeSessionCatalog) keep it.
  const sessionCatalog = isSessionOnlyCatalogActive() ? getCatalog() : null;
  const storedView = Boolean(sessionCatalog) && !includeSessionCatalog;
  const catalog = storedView ? getDefaultCatalog() : getCatalog();
  const shouldPersistCatalog = !storedView && !catalogLooksLikeDefaultThreatBasis(catalog);
  const threatProfileSelection = threatProfileState || null;
  const customizationProfile = globalThis.__rkfCustomizationRuntime?.getProfileSnapshot?.() || null;

  return {
    // Every storage cell carries the Combined reader requirements, so
    // recovery containers (full backup, raw and startup recovery, portfolio
    // snapshots) that wrap it byte-exact carry them too. `extra` may override
    // (export).
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    ...combinedAssessmentReaderEnvelope(),
    auditSchemaVersion: THREAT_AUDIT_SCHEMA_VERSION,
    // Risk-model provenance: snapshots carry the model ID so imports and
    // comparisons detect cross-model cases.
    riskModel: currentRiskModelStamp(),
    ...(customizationProfile ? { customizationProfile } : {}),
    // Content version pin: binds the assessment to the content and rule-set
    // state it was made against (audit integrity, content-aware freshness).
    contentVersion: composeContentVersion(catalog, currentRiskModelStamp()),
    activeCatalogCounts: activeCatalogCounts(catalog, threatProfileSelection),
    docVersion: currentVersionLabel(),
    // Pinned in the Evidence-Bundle context so the JSON timestamp matches the
    // workbooks/PDFs and is byte-reproducible; live wall-clock otherwise.
    exportDate: contentDate || new Date().toISOString(),
    system,
    project,
    iso: readIsoState(),
    versioning: clone(runtime.versioning),
    assessments: storedView
      ? storedThreatAssessments(buildCompleteThreatAssessments(), sessionCatalog, catalog)
      : buildCompleteThreatAssessments(),
    customThreats: clone(runtime.customThreats),
    catalogVersions: clone(runtime.catalogVersions),
    massnTrack: clone(runtime.massnTrack),
    measures: clone(runtime.measures),
    customIdCounter: runtime.customIdCounter,
    massnIdCounter: runtime.massnIdCounter,
    ...(shouldPersistCatalog
      ? {
          baseCatalog: toCatalogArray(catalog),
          threatCatalog: clone(catalog),
        }
      : {}),
    ...(threatProfileState ? { threatProfileSelection: threatProfileState } : {}),
    ...(threatProfileState ? { threatProfileState } : {}),
    summary: clone(getState('summary') || {}),
    compare: persistableCompareSlice(clone(getState('compare') || {})),
    euAiAct: clone(aiact || {}),
    euFlowchart: clone(aiact?.flowchart || null),
    euCompliance: clone(complianceChecks),
    euComplianceChecks: clone(complianceChecks),
    complianceChecks: clone(complianceChecks),
    complianceEvidence: clone(complianceEvidence),
    euComplianceEvidence: clone(complianceEvidence),
    complianceKeySchemaVersion,
    complianceCheckOrphans: clone(complianceCheckOrphans),
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckAttestations: clone(complianceCheckAttestations),
    euComplianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    euComplianceCheckAttestations: clone(complianceCheckAttestations),
    euResult: clone(aiact || {}),
    gdpr: clone(gdpr),
    fria: clone(getState('fria') || {}),
    aiLifecycle: clone(getState('aiLifecycle') || {}),
    evidence: clone(getState('evidence') || {}),
    ...extra,
  };
}

function hasGdprAnswerData(gdprState) {
  const normalized = normalizeGdprState(gdprState);
  return Object.values(normalized.answers || {}).some((value) => {
    if (Array.isArray(value))
      return value.some((item) => item != null && String(item).trim() !== '');
    return value != null && String(value).trim() !== '';
  });
}

function readGdprAutosaveState() {
  const stored = normalizeGdprState(getState('gdpr') || {});
  let runtime = {};
  const fallbackState = readGdprRuntimeState({
    includeModernState: false,
    persistedWarnMessage: '[RKF] Persisted GDPR state read failed:',
  });
  if (fallbackState) runtime = normalizeGdprState(fallbackState);

  const storedHasAnswers = hasGdprAnswerData(stored);
  const runtimeHasAnswers = hasGdprAnswerData(runtime);
  if (!storedHasAnswers && runtimeHasAnswers) return runtime;

  return normalizeGdprState({
    ...runtime,
    ...stored,
    answers: {
      ...(runtime.answers || {}),
      ...(stored.answers || {}),
    },
    sectionAnswers: {
      ...(runtime.sectionAnswers || {}),
      ...(stored.sectionAnswers || {}),
    },
    comments: {
      ...(runtime.comments || {}),
      ...(stored.comments || {}),
    },
    section: stored.section || runtime.section || stored.sec || runtime.sec || '',
    currentSection:
      stored.currentSection ?? runtime.currentSection ?? stored.section ?? runtime.section ?? 0,
  });
}

/**
 * Build the combined (machine-readable, reimportable) assessment payload.
 *
 * @param {object} [extra] Extra top-level keys merged into the payload. May
 *   carry `contentDate` (optional ISO string): when set, EVERY wall-clock
 *   fallback embedded in the payload - the `exportDate` AND the threat-profile
 *   selectionState `updatedAt` / `appliedAt` timestamps - is pinned to this value instead
 *   of `new Date()`. This is what makes the Evidence-Bundle JSON byte-reproducible
 *   two bundle exports of the same state then emit identical JSON bytes
 *   so the bundleHash is stable. The `contentDate` itself is consumed here and
 *   does NOT leak as a stray payload key. Omitting it (interactive / normal
 *   combined-JSON export) keeps the live wall-clock and is unchanged.
 */
export function buildCombinedAssessmentPayload(extra = {}) {
  const {
    contentDate = '',
    catalogScope = 'session',
    ...rest
  } = extra && typeof extra === 'object' ? extra : {};
  const payload = buildAutosaveBlob(
    {
      exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
      schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
      // Combined 2.0: readers must understand threat-assessment-state.v1.
      ...combinedAssessmentReaderEnvelope(),
      ...rest,
    },
    // 'stored': the state a backup or project file keeps (no session-only catalog);
    // 'session' (default): the open session as shown, for reports.
    { contentDate, includeSessionCatalog: catalogScope !== 'stored' },
  );
  return payload;
}

/**
 * Combined payload of the full export: the complete state of the assessment with the measures
 * register as the provider reads it. The file is read back by the import, so nothing is reduced.
 * `documentState` (the document of the interface) supplies the fields the runtime does not hold.
 */
export async function buildCombinedAssessmentPayloadForExport(extra = {}, documentState = null) {
  // Additive provenance: the producing app version travels as `generator`.
  // Download paths only - never autosave, commit or restart-lock payloads.
  const payload = buildCombinedAssessmentPayload({
    generator: buildGeneratorStamp(),
    ...(extra && typeof extra === 'object' ? extra : {}),
  });
  const stored = asObject(documentState);
  for (const [key, value] of Object.entries(stored)) {
    if (!hasOwn(payload, key) && !key.startsWith('__')) payload[key] = clone(value);
  }
  // The runtime keeps a normalized subset of the system record; the stored values win.
  for (const key of ['system', 'project'])
    payload[key] = { ...asObject(payload[key]), ...clone(asObject(stored[key])) };
  const { collectMeasureExportSnapshot, completeRegisterItems } =
    await import('../export/measure-export-snapshot.js');
  payload.measures = {
    ...asObject(payload.measures),
    items: completeRegisterItems(
      await collectMeasureExportSnapshot({ asOf: payload.exportDate, strict: true }),
      payload.measures?.items,
    ),
  };
  return payload;
}

function dispatchLocalSaveCompleted(blob) {
  if (typeof document === 'undefined') return;
  try {
    document.dispatchEvent(
      new CustomEvent('rkf:local-save-completed', {
        detail: { savedAt: String(blob?.exportDate || new Date().toISOString()) },
      }),
    );
  } catch {
    // The persisted snapshot is authoritative; status UI refresh is best effort.
  }
}

let localWorkingDataResetGeneration = 0;
let localWorkingDataResetActive = false;
const pendingPortfolioSnapshotSyncs = new Set();

const syncActivePortfolioSnapshot = async (reason = 'state-sync', blob = null) => {
      if (localWorkingDataResetActive) {
        return { ok: true, skipped: true, reason: 'local-working-data-reset' };
      }
      const generation = localWorkingDataResetGeneration;
      const pending = (async () => {
        try {
          const bridge = await import('../portfolio/analysis-state-bridge.js');
          if (localWorkingDataResetActive || generation !== localWorkingDataResetGeneration) {
            return { ok: true, skipped: true, reason: 'local-working-data-reset' };
          }
          const result = bridge.syncActivePortfolioSnapshot(blob);
          if (result && result.ok === false) {
            console.warn(
              `[RKF] Active portfolio snapshot sync skipped after ${reason}:`,
              result.reason || result.error,
            );
            return result;
          }
          return result || { ok: true, skipped: true, reason: 'no-active-project' };
        } catch (err) {
          console.warn(`[RKF] Active portfolio snapshot sync failed after ${reason}:`, err);
          return { ok: false, reason: 'active-portfolio-snapshot-sync-failed', error: err };
        }
      })();
      pendingPortfolioSnapshotSyncs.add(pending);
      try {
        return await pending;
      } finally {
        pendingPortfolioSnapshotSyncs.delete(pending);
      }
    };

let _lastSynchronousAssessmentPersistence = Object.freeze({
  revision: -1,
  attempted: false,
  ok: false,
  reason: 'not-run',
});

function recordSynchronousAssessmentPersistence({
  revision,
  attempted = false,
  ok = false,
  reason = '',
  error = null,
  rollback = null,
} = {}) {
  _lastSynchronousAssessmentPersistence = Object.freeze({
    revision: Number.isSafeInteger(revision) ? revision : -1,
    attempted: attempted === true,
    ok: ok === true,
    reason: String(reason || ''),
    error,
    rollback,
  });
  return _lastSynchronousAssessmentPersistence;
}

/**
 * Session checkpoint of the IndexedDB working window before the working
 * state is replaced (new analysis, import, restore, reset). Enqueued before
 * every later commit; `ok: true` also for an empty document or an adapter
 * without checkpoints. The replacing action waits for it and does not run on
 * a refusal: new analysis and reset ask (checkpointAllowsReplace), import
 * and restore fail with `combined-import-checkpoint-failed`.
 */
function checkpointBeforeReplace(reason) {
  return checkpointWorkingDocument({ reason });
}

/**
 * New analysis and reset in the IndexedDB working window: without a
 * confirmed checkpoint the action stops, unless the user continues without
 * one after seeing why it failed.
 */
async function checkpointAllowsReplace(reason) {
  const result = await checkpointBeforeReplace(reason);
  if (result?.ok === true) return { ok: true, result };
  const ui = await import('./persistence/persistence-error-ui.js');
  const proceed = (await ui.confirmReplaceWithoutCheckpoint(result)) === true;
  return { ok: proceed, result, withoutCheckpoint: proceed };
}

function checkpointRefusedError(result) {
  return Object.assign(new Error('The restore point could not be set; nothing was replaced.'), {
    reason: 'combined-import-checkpoint-failed',
    checkpoint: result,
    dataPreserved: true,
  });
}

/**
 * Duty (c): while the quarantine copy of an unreadable autosave cell is not
 * confirmed, nothing may replace that cell (reset, import, restore). The
 * refusal is shown; the coordinator path checks the same guard.
 */
function autosaveReplacementRefused(source) {
  const lifecycle = getAssessmentLifecycle();
  if (!lifecycle || lifecycle.autosaveWriteAllowed?.() !== false) return false;
  void import('./persistence/persistence-error-ui.js').then((ui) =>
    ui.reportSubmittedCommitFailure({ reason: 'autosave-protected', dataPreserved: true, source }),
  );
  return true;
}

/** Error object of a refused document commit (keeps the quota signal). */
function workingCommitError(result) {
  if (result?.error instanceof Error) {
    if (result.reason && !result.error.reason) {
      try {
        result.error.reason = result.reason;
      } catch {
        // A frozen error keeps its own fields.
      }
    }
    return result.error;
  }
  return Object.assign(
    new Error(`Assessment commit was not saved (${result?.reason || 'unknown'}).`),
    {
      reason: result?.reason || 'commit-failed',
    },
  );
}

let _lastWorkingCommitFailure = null;

function confirmedWorkingCell(key) {
  try {
    return readStorageItem(key);
  } catch {
    return undefined;
  }
}

// Build-time stamps of the confirmed autosave cell, parsed once per raw.
let confirmedAutosaveStamps = { raw: null, stamps: null };

function confirmedStampsOf(raw) {
  if (typeof raw !== 'string') return null;
  if (confirmedAutosaveStamps.raw !== raw) {
    let stamps = null;
    try {
      const value = JSON.parse(raw);
      const text = (field) => (typeof field === 'string' ? field : undefined);
      stamps = {
        exportDate: text(value?.exportDate),
        panelUpdatedAt: text(value?.threatProfileState?.updatedAt),
        selectionUpdatedAt: text(value?.threatProfileSelection?.updatedAt),
      };
    } catch {
      stamps = null;
    }
    confirmedAutosaveStamps = { raw, stamps };
  }
  return confirmedAutosaveStamps.stamps;
}

function withStamp(selectionState, updatedAt) {
  return selectionState && typeof selectionState === 'object' && updatedAt !== undefined
    ? { ...selectionState, updatedAt }
    : selectionState;
}

/**
 * Raw autosave cell of the IndexedDB working window. The blob carries the
 * time it was built, not content: `exportDate` and the `updatedAt` the
 * threat-profile selection stamps on every read. When the blob with the confirmed
 * stamps is byte-identical to the confirmed cell, the confirmed bytes are
 * kept, so an unchanged state is no delta (coordinator, journal, marker) and
 * no new revision. Anything else, also a stamp of another length, is a
 * change (at worst one revision too many, never a skipped change).
 */
function encodeWorkingAutosaveCell(blob) {
  const value = encodeAssessmentAutosaveBlob(blob);

  const confirmed = confirmedWorkingCell(AUTOSAVE_KEY);
  if (typeof confirmed !== 'string' || confirmed === value) return value;
  // The stamps are ISO strings of fixed length: a different length is a change.
  if (confirmed.length !== value.length) return value;
  const stamps = confirmedStampsOf(confirmed);
  if (!stamps) return value;
  const candidate = encodeAssessmentAutosaveBlob({
    ...blob,
    ...(stamps.exportDate !== undefined ? { exportDate: stamps.exportDate } : {}),
    ...(blob?.threatProfileState
      ? { threatProfileState: withStamp(blob.threatProfileState, stamps.panelUpdatedAt) }
      : {}),
    ...(blob?.threatProfileSelection
      ? {
          threatProfileSelection: withStamp(blob.threatProfileSelection, stamps.selectionUpdatedAt),
        }
      : {}),
  });
  return candidate === confirmed ? confirmed : value;
}

/**
 * Cells of the coordinated commit: autosave blob and GDPR mirror, with the
 * raw values the store would write.
 */
function buildWorkingCommitCells(blob = buildAutosaveBlob()) {
  return [
    { key: AUTOSAVE_KEY, value: encodeWorkingAutosaveCell(blob) },
    { key: GDPR_STORAGE_KEY, value: JSON.stringify(normalizeGdprState(blob.gdpr)) },
  ];
}

/**
 * Coordinated commit of the IndexedDB working window: one document
 * commit for autosave and GDPR mirror. `ok: true` only after the store
 * confirmed it; a refusal keeps the batch dirty. Unchanged cells
 * are not committed again. The lease hand-over at pagehide/freeze belongs to
 * the lifecycle (persistence/assessment-lifecycle.js), not to this commit.
 */
/**
 * Portfolio on the repository: no project document is selected
 * (overview, inventory, cockpit). The analysis runtime then belongs to no
 * project and is not written; the switch away from a project flushes it
 * first.
 */
function portfolioWorkingDocumentAbsent() {
  try {
    const described = lifecycleProbe().adapter;
    return Boolean(
      described && Object.hasOwn(described, 'documentId') && described.documentId === null,
    );
  } catch {
    return false;
  }
}

async function commitAnalysisAutosaveToStore({ reason = 'coordinated-autosave' } = {}) {
  if (localWorkingDataResetActive) {
    return { ok: true, skipped: true, reason: 'local-working-data-reset' };
  }
  if (portfolioWorkingDocumentAbsent()) {
    // No document write; only the metadata of a project the pointer still
    // names follows the runtime blob (refused under the working-document lock,
    // never reported as saved).
    let blob;
    try {
      blob = buildAutosaveBlob();
    } catch (error) {
      updateAutosaveDots(false);
      return { ok: false, reason: 'autosave-build-failed', error, dataPreserved: true };
    }
    const portfolioSync = await syncActivePortfolioSnapshot(reason, blob);
    updateAutosaveDots(false);
    if (portfolioSync?.ok === false) {
      const error =
        portfolioSync.error instanceof Error
          ? portfolioSync.error
          : new Error(
              `Active portfolio snapshot sync failed (${portfolioSync.reason || 'unknown'}).`,
            );
      return {
        ok: false,
        reason: portfolioSync.reason || 'active-portfolio-snapshot-sync-failed',
        blob,
        error,
        portfolioSync,
        dataPreserved: true,
      };
    }
    return { ok: true, unchanged: true, reason: 'portfolio-no-active-project', blob };
  }
  const lifecycle = getAssessmentLifecycle();
  updateAutosaveDots(true);
  const workingRevision = storageRecoveryRevision.currentRevision();
  let blob;
  let cells;
  try {
    blob = buildAutosaveBlob();
    cells = buildWorkingCommitCells(blob);
  } catch (error) {
    updateAutosaveDots(false);
    return { ok: false, reason: 'autosave-build-failed', error, dataPreserved: true };
  }
  if (lifecycle && lifecycle.autosaveWriteAllowed?.() === false) {
    updateAutosaveDots(false);
    const result = { ok: false, reason: 'autosave-protected', dataPreserved: true };
    _lastWorkingCommitFailure = result;
    return { ...result, blob, error: workingCommitError(result) };
  }
  const changed = cells.filter((cell) => confirmedWorkingCell(cell.key) !== cell.value);
  const result = changed.length
    ? await commitWorkingDocument(changed)
    : { ok: true, unchanged: true };
  updateAutosaveDots(false);
  recordSynchronousAssessmentPersistence({
    revision: workingRevision,
    attempted: changed.length > 0,
    ok: result?.ok === true,
    reason: result?.ok === true ? 'working-document-commit-confirmed' : result?.reason,
    error: result?.error || null,
  });
  if (result?.ok !== true) {
    _lastWorkingCommitFailure = result;
    return {
      ok: false,
      reason: result?.reason || 'working-document-commit-failed',
      blob,
      error: workingCommitError(result),
      result,
      dataPreserved: result?.dataPreserved !== false,
    };
  }
  _lastWorkingCommitFailure = null;
  lifecycle?.onCommitConfirmed?.();
  if (changed.length) {
    // The document of the active project is stored; the portfolio
    // metadata (progress, risk, name in the overview) follows it from the
    // confirmed cells through the portfolio store. A failure there leaves the
    // stored document intact; the metadata is derived again on the next sync.
    const portfolioSync = await syncActivePortfolioSnapshot(reason, blob);
    if (portfolioSync?.ok === false) {
      console.warn(
        '[RKF] Portfolio metadata follows the next save:',
        portfolioSync.reason || portfolioSync.error,
      );
    }
  }
  if (changed.length) dispatchLocalSaveCompleted(blob);
  return { ok: true, blob, revision: result.revision ?? null, unchanged: !changed.length };
}

const commitAnalysisAutosave = commitAnalysisAutosaveToStore;

/**
 * Storage-pressure surface.
 *
 * The coordinator retains a failed batch and retries it every second, so the
 * data is not lost while the tab stays open. The subscriber below tells the
 * user about the failure (`onStatusChange`, `onError`), so a full storage is
 * never an invisible failure that loses the work on closing the tab. It
 * deliberately distinguishes a
 * genuine quota failure from a lost single-writer lease - reporting the latter
 * as "storage full" would send the user off deleting assessments for nothing.
 */
let _storageBannerActive = false;
let _storageFailureActive = false;
let _consecutiveStorageFailures = 0;
let _lastStorageFailureError = null;
let _storageRecoveryEditModeRevision = null;
let _storageFailureEpoch = 0;
let _storageRecoverySuccessToast = null;
const storageRecoveryRevision = createStorageRecoveryRevisionTracker();
let emergencyRecoveryModulePromise = null;

async function loadEmergencyRecoveryModule() {
  emergencyRecoveryModulePromise ||= import('./project-file-ui.js').catch((error) => {
    console.warn('[RKF] Emergency project export unavailable:', error);
    return null;
  });
  const module = await emergencyRecoveryModulePromise;
  return module &&
    typeof module.exportEmergencyProjectFile === 'function' &&
    module.isEmergencyProjectExportAvailable?.() === true
    ? module
    : null;
}

async function runEmergencyProjectExport() {
  const recovery = await loadEmergencyRecoveryModule();
  if (!recovery) {
    try {
      const [{ toast: showToast }, { t }] = await Promise.all([
        import('../components/toast.js'),
        import('./i18n.js'),
      ]);
      showToast(t('storageBudget.emergencyExportUnavailable'), 'error', 0);
    } catch {
      /* The persistent banner remains the authoritative status surface. */
    }
    if (_storageFailureActive) await showStorageFailureSurface(_lastStorageFailureError);
    return {
      ok: false,
      reason: 'recovery-export-unavailable',
      userNotified: true,
    };
  }
  try {
    const [toastModule, i18n] = await Promise.all([
      import('../components/toast.js'),
      import('./i18n.js'),
    ]);
    // Taken before the state snapshot: a change recorded since may be missing
    // from the file (backup reminder).
    const startedAt = Date.now();
    const result = await recovery.exportEmergencyProjectFile({
      silent: true,
      isRecoveryActive: () => _storageFailureActive && !localWorkingDataResetActive,
    });
    if (result?.ok === true) {
      const recorded = storageRecoveryRevision.recordDownload({ ...result, startedAt });
      if (!recorded.ok) {
        toastModule.toast(i18n.t('storageBudget.emergencyExportRevisionChanged'), 'error', 0);
        if (_storageFailureActive) await showStorageFailureSurface(_lastStorageFailureError);
        return {
          ...result,
          ok: false,
          reason: recorded.reason,
          downloadPrepared: true,
          userNotified: true,
        };
      }
      toastModule.toast(
        i18n.t('storageBudget.emergencyExportSuccess', { filename: result.filename || '' }),
        'success',
      );
      if (_storageFailureActive) await showStorageFailureSurface(_lastStorageFailureError);
      return { ...result, recoveryCandidate: recorded.candidate };
    }
    if (result?.reason === 'recovery-not-active' && !_storageFailureActive) {
      return { ...result, ok: false, userNotified: true };
    }
    const unavailable = result?.reason === 'recovery-export-unavailable';
    toastModule.toast(
      i18n.t(
        unavailable
          ? 'storageBudget.emergencyExportUnavailable'
          : 'storageBudget.emergencyExportFailed',
      ),
      'error',
      0,
    );
    if (unavailable && _storageFailureActive) {
      await showStorageFailureSurface(_lastStorageFailureError);
    }
    return { ...result, ok: false, userNotified: true };
  } catch (error) {
    console.warn('[RKF] Emergency project export unavailable:', error);
    try {
      const [{ toast }, { t }] = await Promise.all([
        import('../components/toast.js'),
        import('./i18n.js'),
      ]);
      toast(t('storageBudget.emergencyExportFailed'), 'error', 0);
    } catch {
      /* The persistent banner remains visible even if the toast layer failed. */
    }
    return { ok: false, error, userNotified: true };
  }
}

async function confirmEmergencyProjectSaved(candidate) {
  const confirmed = storageRecoveryRevision.confirmSaved(candidate);
  try {
    const [{ toast: showToast }, { t }] = await Promise.all([
      import('../components/toast.js'),
      import('./i18n.js'),
    ]);
    if (!confirmed.ok) {
      showToast(t('storageBudget.emergencyConfirmationStale'), 'error', 0);
    } else {
      showToast(t('storageBudget.emergencyConfirmationAccepted'), 'success');
    }
  } catch {
    /* The persistent banner/dialog remains the authoritative status surface. */
  }
  if (_storageFailureActive) await showStorageFailureSurface(_lastStorageFailureError);
  return { ...confirmed, userNotified: true };
}

function validateEmergencyProjectSaved(candidate) {
  return storageRecoveryRevision.confirmSaved(candidate);
}

async function returnToEditingAfterRecoveryFailure() {
  if (!_storageFailureActive || localWorkingDataResetActive) {
    return { ok: false, reason: 'storage-recovery-not-active' };
  }
  _storageRecoveryEditModeRevision = storageRecoveryRevision.currentRevision();
  storageRecoveryRevision.clearRecovery();
  await showStorageFailureSurface(_lastStorageFailureError);
  return {
    ok: true,
    revision: _storageRecoveryEditModeRevision,
  };
}

async function openStoragePressureDialog({ blocking = false, quota = true } = {}) {
  try {
    const [module, recoveryModule] = await Promise.all([
      import('../components/storage-pressure-dialog.js'),
      loadEmergencyRecoveryModule(),
    ]);
    const recoveryState = storageRecoveryRevision.snapshot();
    const recoveryAvailable = Boolean(recoveryModule);
    await module.showStoragePressureDialog({
      blocking,
      recoveryAvailable,
      recoveryCandidate: recoveryState.candidate,
      onEmergencyExport: recoveryAvailable ? runEmergencyProjectExport : null,
      onConfirmEmergencySaved: recoveryAvailable ? confirmEmergencyProjectSaved : null,
      onValidateEmergencySaved: recoveryAvailable ? validateEmergencyProjectSaved : null,
      onReturnToEditing: blocking ? returnToEditingAfterRecoveryFailure : null,
      quota,
    });
  } catch (error) {
    console.warn('[RKF] Storage pressure dialog unavailable:', error);
  }
}

async function showStorageFailureSurface(error, expectedEpoch = _storageFailureEpoch) {
  if (!_storageFailureActive || expectedEpoch !== _storageFailureEpoch) return;
  _lastStorageFailureError = error || _lastStorageFailureError;
  const [{ isQuotaError, invalidateBudgetCache }, banner, recoveryModule] = await Promise.all([
    import('./storage-budget.js'),
    import('../components/storage-status-banner.js'),
    loadEmergencyRecoveryModule(),
  ]);
  if (!_storageFailureActive || expectedEpoch !== _storageFailureEpoch) return;
  invalidateBudgetCache();
  let quota = isQuotaError(_lastStorageFailureError);
  // IndexedDB working window: one of the persistence classes, never a
  // raw IndexedDB error passed to the ownership check.
  let persistenceText = null;
  let reloadStored = null;
  const ui = await import('./persistence/persistence-error-ui.js');
  const classification = await ui.classifyPersistenceFailureWithEstimate(
    _lastWorkingCommitFailure || { reason: _lastStorageFailureError?.reason || '' },
  );
  if (!_storageFailureActive || expectedEpoch !== _storageFailureEpoch) return;
  quota = classification.quota;
  persistenceText = ui.persistenceFailureText(classification);
  const lifecycle = getAssessmentLifecycle();
  if (
    lifecycle &&
    (classification.rehydrateRequired ||
      classification.errorClass === 'other-tab' ||
      classification.errorClass === 'outcome-unknown')
  ) {
    await registerStorageReloadAction();
    reloadStored = {
      label: ui.lifecycleCopy().reloadStoredAction,
      action: STORAGE_RELOAD_ACTION,
    };
  }
  const recoveryAvailable = Boolean(recoveryModule);
  const recoveryState = storageRecoveryRevision.snapshot();
  const blocking =
    _storageRecoveryEditModeRevision !== recoveryState.workingRevision &&
    shouldBlockStorageRecovery({
      consecutiveFailures: _consecutiveStorageFailures,
      confirmed: recoveryState.confirmed,
    });
  banner.setStorageBannerManageHandler(() => void openStoragePressureDialog({ quota }));
  banner.setStorageBannerRecoveryExportHandler(
    recoveryAvailable ? runEmergencyProjectExport : null,
  );
  banner.setStorageBannerRecoveryConfirmHandler(
    recoveryAvailable
      ? () => confirmEmergencyProjectSaved(storageRecoveryRevision.currentCandidate())
      : null,
  );
  banner.showStorageBanner({
    quota,
    blocking,
    recoveryAvailable,
    recoveryAwaitingConfirmation: recoveryState.awaitingConfirmation,
    recoveryConfirmed: recoveryState.confirmed,
    ...(persistenceText
      ? {
          titleText: persistenceText.title,
          bodyText: persistenceText.body,
          reloadAction: reloadStored,
        }
      : {}),
  });
  _storageBannerActive = true;
  if (blocking) {
    await openStoragePressureDialog({ blocking: true, quota });
  }
}

// "Load stored state" of the IndexedDB working window: a registered
// data-action handler, busy until the reload or the loss report takes over.
const STORAGE_RELOAD_ACTION = 'storageReloadStored';
let storageReloadRegistered = false;
let storageReloadBusy = false;

async function registerStorageReloadAction() {
  if (storageReloadRegistered) return;
  const { registerAction } = await import('./event-delegation.js');
  registerAction(STORAGE_RELOAD_ACTION, async (element) => {
    const lifecycle = getAssessmentLifecycle();
    if (storageReloadBusy || !lifecycle) return;
    storageReloadBusy = true;
    if (element) element.disabled = true;
    let reloading = false;
    try {
      reloading = (await lifecycle.reloadStoredState()) === true;
    } finally {
      if (!reloading) {
        storageReloadBusy = false;
        if (element) element.disabled = false;
      }
    }
  });
  storageReloadRegistered = true;
}

async function clearStorageFailureSurface(expectedEpoch = _storageFailureEpoch) {
  if (expectedEpoch !== _storageFailureEpoch) return;
  const hadStorageFailure = _storageFailureActive || _storageBannerActive;
  _storageFailureActive = false;
  _consecutiveStorageFailures = 0;
  _storageRecoveryEditModeRevision = null;
  storageRecoveryRevision.clearRecovery();
  _lastStorageFailureError = null;
  if (!hadStorageFailure) return;
  try {
    const [{ invalidateBudgetCache }, banner, dialog] = await Promise.all([
      import('./storage-budget.js'),
      import('../components/storage-status-banner.js'),
      import('../components/storage-pressure-dialog.js'),
    ]);
    if (expectedEpoch !== _storageFailureEpoch || _storageFailureActive) return;
    invalidateBudgetCache();
    dialog.closeStoragePressureDialog();
    if (_storageBannerActive) {
      _storageBannerActive = false;
      banner.hideStorageBanner();
      const { toast } = await import('../components/toast.js');
      const { t } = await import('./i18n.js');
      _storageRecoverySuccessToast?.close?.();
      _storageRecoverySuccessToast = toast(t('storageBudget.retrySucceeded'), 'success');
    }
  } catch {
    /* The recovery notice is best effort; the save itself already succeeded. */
  }
}

const autosaveCoordinator = createAutosaveCoordinator({
  commit: commitAnalysisAutosave,
  // IndexedDB working window: only `ok: true` without `skipped` retires a batch.
  acceptSkipped: false,
  onError(error, detail) {
    console.warn('[RKF] Autosave batch retained for retry:', detail?.reason || 'unknown', error);
  },
  onStatusChange(status, detail) {
    if (status === 'deferred') {
      // Snapshot/project journals are short-lived transaction authorities, not
      // evidence of lost data or exhausted storage. The coordinator retains
      // the dirty batch and retries after the journal is released.
      if (!_storageFailureActive) updateAutosaveDots(false, { error: false });
      return;
    }
    if (status === 'error') {
      _storageFailureEpoch += 1;
      _storageRecoverySuccessToast?.close?.();
      _storageRecoverySuccessToast = null;
      _storageFailureActive = true;
      _consecutiveStorageFailures += 1;
      updateAutosaveDots(false, { error: true });
      void showStorageFailureSurface(detail?.error, _storageFailureEpoch);
      return;
    }
    if (status === 'idle') {
      updateAutosaveDots(false, { error: false });
      void clearStorageFailureSurface(_storageFailureEpoch);
    }
  },
});

/** Permanently quiesce this page's local assessment writers before a local
 * data deletion. The generation guard stops lazy imports that
 * resume after reset starts; awaiting the tracked set drains work that had
 * already crossed the guard. The page is expected to navigate/reload next. */
export async function beginLocalWorkingDataReset() {
  localWorkingDataResetActive = true;
  localWorkingDataResetGeneration += 1;
  _storageRecoveryEditModeRevision = null;
  await autosaveCoordinator.quiesce();
  const pending = [...pendingPortfolioSnapshotSyncs];
  if (pending.length) await Promise.allSettled(pending);
  return { ok: true, generation: localWorkingDataResetGeneration };
}

/**
 * Drop the pending autosave batch without committing it: after a failed
 * project switch released the working document, the in-memory runtime may mix
 * two projects; no retry of that batch may land in the next project opened.
 * Waits for a commit already in flight (refused by the working-document lock)
 * and drops what it left for a retry. The coordinator stays usable: new edits
 * schedule a new batch.
 */
export async function discardPendingAnalysisAutosave() {
  autosaveCoordinator.cancel();
  await autosaveCoordinator.settled();
  autosaveCoordinator.cancel();
  return { ok: true, pending: autosaveCoordinator.hasPendingChanges() };
}

/** True while an autosave batch is dirty, scheduled or waiting for a retry. */
export function hasPendingAnalysisAutosave() {
  return autosaveCoordinator.hasPendingChanges();
}

/** Re-enable this page's assessment writers only after the caller has proved
 * that every targeted local cell is gone. Failed resets intentionally never
 * call this function, so stale data cannot be materialized again behind the
 * fail-closed gate. */
export function completeLocalWorkingDataReset() {
  const resumed = autosaveCoordinator.resume();
  if (!resumed.ok) return resumed;
  localWorkingDataResetActive = false;
  return { ok: true, generation: localWorkingDataResetGeneration };
}

const AUTOSAVE_STATE_SLICES = Object.freeze([
  'project',
  'threats',
  'summary',
  'compare',
  'aiact',
  'gdpr',
  'fria',
  'aiLifecycle',
  'evidence',
]);
let autosaveStateSubscriptionsInstalled = false;
let autosaveRequestsMuted = false;
let autosaveMuteToken = 0;

function muteAutosaveRequestsUntilNextMicrotask() {
  autosaveRequestsMuted = true;
  const token = ++autosaveMuteToken;
  queueMicrotask(() => {
    if (token === autosaveMuteToken) autosaveRequestsMuted = false;
  });
}

function installAutosaveStateSubscriptions() {
  if (autosaveStateSubscriptionsInstalled) return false;
  autosaveStateSubscriptionsInstalled = true;
  for (const slice of AUTOSAVE_STATE_SLICES) {
    subscribe(slice, () => {
      autoSaveToLocal(`state:${slice}`);
    });
  }
  return true;
}

function compactProfileResultFromSelection(selection = {}) {
  return {
    schemaVersion: selection.schemaVersion || 1,
    version: selection.version || '',
    source: selection.source || 'threat-profile-selection',
    selectedSystemTypes: asArray(selection.selectedSystemTypes),
    profileIds: asArray(selection.profileIds),
    profileLabels: asArray(selection.profileLabels),
    counts: asObject(selection.counts),
    includedThreatIds: asArray(selection.includedThreatIds),
    optionalThreatIds: asArray(selection.optionalThreatIds),
    hiddenThreatIds: asArray(selection.hiddenThreatIds),
    threatDecisions: asArray(selection.threatDecisions),
    manualOverrides: asObject(selection.manualOverrides),
  };
}

/**
 * @param {object} catalog Catalog carrying a `threatProfileSelection`.
 * @param {string} [contentDate] Optional pinned ISO timestamp. When set, every
 *   `*At` fallback below resolves from it instead of `new Date()`, so a selectionState
 *   selection reconstructed from a catalog stays byte-reproducible in the
 *   Evidence-Bundle context. DEFAULT is `new Date()`, so the restore/import path
 *   that calls this is unchanged.
 */
function threatProfileLabFromCatalogSelection(catalog, contentDate = '') {
  const selection = asObject(catalog?.threatProfileSelection);
  if (!hasKeys(selection)) return null;
  const result = compactProfileResultFromSelection(selection);
  if (
    !result.includedThreatIds.length &&
    !result.optionalThreatIds.length &&
    !result.hiddenThreatIds.length
  ) {
    return null;
  }
  const sourceCatalog = catalogLooksLikeDefaultThreatBasis(catalog) ? getDefaultCatalog() : catalog;
  const appliedAt = selection.appliedAt || contentDate || new Date().toISOString();
  return {
    schemaVersion: 1,
    version: result.version,
    source: 'threat-profile-selection',
    applied: true,
    appliedAt,
    sourceCatalog: clone(sourceCatalog),
    selection: {
      systemTypes: result.selectedSystemTypes,
      overrides: result.manualOverrides,
      applied: true,
      appliedAt,
    },
    result,
    updatedAt: appliedAt,
  };
}

function normalizedThreatProfileLabFromBlob(blob, contentDate = '') {
  const productSelection = asObject(blob.threatProfileSelection);
  if (hasKeys(productSelection)) return productSelection;
  const explicit = asObject(blob.threatProfileState);
  if (hasKeys(explicit)) return explicit;
  return (
    threatProfileLabFromCatalogSelection(blob.threatCatalog, contentDate) || {
      schemaVersion: 1,
      version: '',
      source: 'analysis-state-restore',
      applied: false,
      appliedAt: null,
      sourceCatalog: null,
      selection: {
        systemTypes: [],
        overrides: {},
        applied: false,
        appliedAt: null,
        reviewAcknowledged: false,
      },
      result: null,
      updatedAt: null,
    }
  );
}

function restoreThreatCatalogFromBlob(blob, threatProfileState = {}, { persist = true } = {}) {
  const raw = blob.threatCatalog || blob.baseCatalog;
  if (!raw) {
    // Replacement restores must also replace an earlier assessment's custom
    // catalogue. Absence means the shipped default, never "keep whatever is
    // active". Persistence stays with the caller's later atomic commit.
    const defaultCatalog = getDefaultCatalog();
    activateCatalogBasis(defaultCatalog, {
      source: 'analysis-state-restore-default',
      persist: false,
      resetAssessmentState: false,
    });
    return defaultCatalog;
  }
  const { ok, value, errors, warnings } = validateCatalog(raw, { strict: false });
  if (!ok) {
    console.warn('[RKF] Saved threat catalog could not be restored:', errors);
    return null;
  }
  try {
    const profileApplied =
      asObject(threatProfileState).applied === true ||
      asObject(threatProfileState).selection?.applied === true;
    const sourceCatalog =
      profileApplied && Array.isArray(threatProfileState.sourceCatalog?.threats)
        ? threatProfileState.sourceCatalog
        : value;
    const restoredBasis = resolvePersistedCatalogBasis(sourceCatalog);
    const persistCatalog = persist && !catalogLooksLikeDefaultThreatBasis(restoredBasis);
    activateCatalogBasis(restoredBasis, {
      source: 'analysis-state-restore',
      persist: persistCatalog,
      resetAssessmentState: false,
    });
    if (warnings?.length) {
      // The array-form normalization warning is automatic and safe, so these
      // benign rewrites go to console.debug to keep the console clean. Any
      // other warning still escalates to console.warn.
      const BENIGN = /Threat catalogue array detected; normalized to schemaVersion 2\.1\./i;
      const nonBenign = warnings.filter((w) => !BENIGN.test(String(w || '')));
      if (nonBenign.length) {
        console.warn('[RKF] Saved threat catalog restored with warnings:', nonBenign);
      } else {
        console.debug('[RKF] Saved threat catalog auto-normalized to schemaVersion 2.1 (benign).');
      }
    }
    return restoredBasis;
  } catch (err) {
    console.warn('[RKF] Applying saved threat catalog failed:', err);
    return null;
  }
}

function repairAutosaveCatalogBasis(blob, catalog) {
  const next = { ...blob };
  if (next.threatProfileState) {
    const selectionState = compactThreatProfileLabForAutosave(next.threatProfileState);
    if (selectionState) {
      next.threatProfileState = selectionState;
      next.threatProfileSelection = selectionState;
    }
  }
  if (!catalog || catalogLooksLikeDefaultThreatBasis(catalog)) {
    delete next.baseCatalog;
    delete next.threatCatalog;
    return next;
  }
  return {
    ...next,
    baseCatalog: toCatalogArray(catalog),
    threatCatalog: clone(catalog),
  };
}

function restoreThreatProfileLabRuntime(threatProfileState = {}) {
  if (!hasKeys(threatProfileState) || typeof window === 'undefined') return false;
  const restore = window.__RKF_RESTORE_THREAT_PROFILE_STATE__;
  if (typeof restore !== 'function') return false;
  try {
    return restore(threatProfileState) !== false;
  } catch (err) {
    console.warn('[RKF] Threat profile restore failed:', err);
    return false;
  }
}

/**
 * Reflects the autosave state on the header indicator.
 *
 * `options.error` shows a failed save distinctly from a finished one; it is
 * only touched when explicitly supplied, so ordinary save cycles never
 * clear a standing error by accident.
 *
 * @param {boolean} saving
 * @param {{ error?: boolean }} [options]
 */
function updateAutosaveDots(saving, options = {}) {
  if (typeof document === 'undefined') return;
  const hasErrorState = Object.hasOwn(options, 'error');
  ['autosave-dot', 'as-dot2', 'rkf-autosave-dot'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('saving', !!saving);
    if (hasErrorState) el.classList.toggle('save-error', !!options.error);
  });
}

let interfaceOwnsDocument = false;
/**
 * The interface keeps the document and saves it itself; this runtime then only serves the reports.
 * Its own autosave would write the state it was given for the last export over newer input.
 */
export function leaveSavingToInterface() {
  interfaceOwnsDocument = true;
  autosaveCoordinator.cancel();
}

export function autoSaveToLocal(reason = 'state-change') {
  if (interfaceOwnsDocument) return true;
  const normalizedAutosaveReason = String(reason || 'state-change');
  if (
    autosaveRequestsMuted &&
    (normalizedAutosaveReason.startsWith('state:') ||
      normalizedAutosaveReason === 'gdpr-state-change')
  ) {
    return true;
  }
  updateAutosaveDots(true);
  const requested = autosaveCoordinator.request(normalizedAutosaveReason);
  if (requested) getAssessmentLifecycle()?.markUnsaved?.();
  if (requested) {
    const invalidation = storageRecoveryRevision.markChanged();
    if (
      _storageRecoveryEditModeRevision !== null &&
      invalidation.revision !== _storageRecoveryEditModeRevision
    ) {
      _storageRecoveryEditModeRevision = null;
      _consecutiveStorageFailures = 0;
      if (_storageFailureActive) void showStorageFailureSurface(_lastStorageFailureError);
    }
    if (
      _storageFailureActive &&
      (invalidation.invalidatedCandidate || invalidation.invalidatedConfirmation)
    ) {
      // A confirmation protects one exact working revision only. After a new
      // edit, count only subsequent failed saves towards the next blocking gate.
      if (invalidation.invalidatedConfirmation) _consecutiveStorageFailures = 0;
      void showStorageFailureSurface(_lastStorageFailureError);
      void import('../components/storage-pressure-dialog.js')
        .then((module) => module.invalidateStorageRecoveryCandidate?.())
        .catch(() => {});
    }
  }
  return requested;
}

export function getAnalysisWorkingRevision() {
  return storageRecoveryRevision.currentRevision();
}

export async function flushAnalysisAutosaveNow(reason = 'manual') {
  updateAutosaveDots(true);
  return autosaveCoordinator.flush(reason, { force: true });
}

let analysisVersionPersistenceQueue = Promise.resolve();

function restoreConsumedChangelogNote(value) {
  const note = String(value || '');
  if (!note || typeof document === 'undefined') return;
  const field = document.getElementById('ver-changelog');
  // A user may already have started the next changelog while the asynchronous
  // persistence boundary was running. Never overwrite that newer input.
  if (!field || field.value !== '') return;
  field.value = note;
  if (typeof Event === 'function') {
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/**
 * Downloadable analysis-version file for the explicit Save Version & Export action.
 * It is re-importable through the Combined import, so it declares the export
 * type and with it the schema version that readers check. The content stays
 * the lossless autosave blob.
 */
export function buildAnalysisVersionFile(blob) {
  return {
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    ...stampAssessmentStateReaderEnvelope(blob),
  };
}

function persistAnalysisVersion({ download = false, note: providedNote, silent = false } = {}) {
  const runTransaction = async () => {
    const previousVersioning = clone(runtime.versioning);
    const note = String(providedNote ?? readChangelogNote()).trim();
    const consumedChangelogNote = !silent ? readChangelogNote() : '';
    runtime.versioning.minor = (Number(runtime.versioning.minor) || 0) + 1;
    const entry = { num: currentVersionLabel(), date: new Date().toISOString(), note };
    runtime.versioning.history.push(entry);

    // Silent/background versions (e.g. auto-logged threat-selection changes)
    // bring their own note and must not consume a note the user may be typing.
    // Manual notes are cleared before the snapshot is built so the persisted
    // project state does not offer the same note again. A failed transaction
    // restores the field below.
    if (!silent) clearConsumedChangelogNote();

    let persistenceResult;
    try {
      // Do not cancel the coordinator here. A named version joins the same
      // single-writer drain as pending edits, and a failed batch therefore
      // remains dirty for the coordinator's normal retry.
      persistenceResult = await flushAnalysisAutosaveNow('analysis-version');
    } catch (error) {
      persistenceResult = { ok: false, error };
    }

    if (persistenceResult?.ok !== true || persistenceResult?.skipped === true) {
      runtime.versioning = previousVersioning;
      if (!silent) {
        restoreConsumedChangelogNote(consumedChangelogNote);
        // Never fail silently: a deferred/skipped save gets a retry hint; a
        // real failure gets an error toast unless the storage-failure surface
        // is already explaining it.
        const deferred =
          persistenceResult?.skipped === true ||
          persistenceResult?.reason === 'autosave-drain-still-active';
        if (deferred) {
          toast(
            tr(
              'toast.versionSaveSkipped',
              'The version could not be saved right now because another save is in progress. Your note is kept. Please try again shortly.',
            ),
            'warning',
          );
        } else if (!_storageFailureActive) {
          toast(
            tr(
              'toast.versionSaveFailed',
              'The version was not saved. Your note stays in the field. Please try again.',
            ),
            'error',
            0,
          );
        }
      }
      return {
        ...(persistenceResult && typeof persistenceResult === 'object' ? persistenceResult : {}),
        ok: false,
        reason:
          persistenceResult?.reason ||
          (persistenceResult?.skipped
            ? 'analysis-version-persistence-skipped'
            : 'analysis-version-persistence-failed'),
      };
    }

    const blob = persistenceResult.blob || buildAutosaveBlob();
    updateVersionUi(new Date(entry.date).toLocaleString());
    if (download) {
      try {
        downloadBlob(
          new Blob([JSON.stringify(buildAnalysisVersionFile(blob), null, 2)], {
            type: 'application/json',
          }),
          buildFilename(
            [exportFileLabel(null, 'savedVersion'), blob.docVersion].filter(Boolean).join('-'),
            'json',
            { system: blob.system },
          ),
        );
      } catch (error) {
        console.warn('[RKF] Persisted analysis version could not be downloaded:', error);
        if (!silent) {
          toast(
            tr(
              'toast.versionDownloadFailed',
              'Version {num} is saved, but the file could not be provided. Please try the export again.',
              { num: String(entry.num).replace(/^v/, '') },
            ),
            'warning',
            0,
          );
        }
        return {
          ...persistenceResult,
          ok: true,
          persisted: true,
          downloadOk: false,
          entry: clone(entry),
          error,
        };
      }
    }
    if (!silent) {
      toast(
        download
          ? tr(
              'toast.versionSavedExported',
              'Version {num} saved and provided as a file for download.',
              { num: String(entry.num).replace(/^v/, '') },
            )
          : tr('toast.versionSaved', 'Version {num} saved.', {
              num: String(entry.num).replace(/^v/, ''),
            }),
        'success',
      );
    }
    return {
      ...persistenceResult,
      ok: true,
      persisted: true,
      downloadOk: download ? true : undefined,
      entry: clone(entry),
    };
  };

  // Version numbers and history are shared mutable state. Serialize explicit
  // saves so two fast clicks cannot snapshot/rollback over one another.
  const result = analysisVersionPersistenceQueue.then(runTransaction, runTransaction);
  analysisVersionPersistenceQueue = result.then(
    () => undefined,
    () => undefined,
  );
  // Callers such as the silent threat-profile recorder intentionally do not
  // await this result. Resolve failures as structured results so they can never
  // become an unhandled rejection.
  return result.catch((error) => ({
    ok: false,
    reason: 'analysis-version-persistence-failed',
    error,
  }));
}

export function saveAnalysisVersionLocally(note, { silent = false } = {}) {
  return persistAnalysisVersion({ download: false, note, silent });
}

// The explicit Save Version & Export action; header and shortcut saves use
// saveAnalysisVersionLocally instead.
export function saveAnalysisState(note) {
  return persistAnalysisVersion({ download: true, note });
}

function saveVersionWithRequiredChangelog(onSave) {
  const field = typeof document !== 'undefined' ? document.getElementById('ver-changelog') : null;
  const existingNote = field?.value?.trim?.() || '';
  if (field && !existingNote) {
    return new Promise((resolve) => {
      rkfConfirm({
        title: tr('changelog.requiredTitle', 'Changelog Required'),
        body: tr('changelog.requiredBody', 'A changelog note is required to save a version.'),
        icon: 'info',
        inputPlaceholder: tr(
          'changelog.inputPlaceholder',
          'Describe what changed in this version...',
        ),
        confirmLabel: tr('changelog.saveBtn', 'Save Version'),
        cancelLabel: tr('modalCancel', tr('toast.modalCancel', 'Cancel')),
        confirmClass: 'primary',
        onConfirm(value) {
          const clean = String(value || '').trim();
          if (!clean) {
            toast(
              tr(
                'changelog.emptyBody',
                'The version was not saved because the change note was empty. Please briefly describe what changed.',
              ),
              'warning',
            );
            resolve({ ok: false, reason: 'changelog-required' });
            return;
          }
          field.value = clean;
          syncProjectStateFromDom();
          Promise.resolve(onSave(clean)).then(resolve, (error) =>
            resolve({
              ok: false,
              reason: 'analysis-version-persistence-failed',
              error,
            }),
          );
        },
        onCancel() {
          resolve({ ok: false, cancelled: true, reason: 'version-save-cancelled' });
        },
      });
    });
  }
  return Promise.resolve(onSave(existingNote)).catch((error) => ({
    ok: false,
    reason: 'analysis-version-persistence-failed',
    error,
  }));
}

export function saveAnalysisVersionLocallyWithCheck() {
  return saveVersionWithRequiredChangelog(saveAnalysisVersionLocally);
}

export function saveAnalysisStateWithCheck() {
  return saveVersionWithRequiredChangelog(saveAnalysisState);
}

export function saveVersionWithCheck() {
  // Header and Ctrl/Cmd+S create a durable assessment version in the current
  // storage. A file download belongs to the explicit Save Version & Export
  // action, not to every named save (the browser may prompt for each download).
  return saveAnalysisVersionLocallyWithCheck();
}

function resetThreatRuntime() {
  runtime.customThreats = [];
  runtime.catalogVersions = [];
  runtime.customIdCounter = 101;
  runtime.massnTrack = [];
  runtime.massnIdCounter = 1;
  runtime.measures = emptyMeasures();
  resetState('threats');
}

function resetComparisonUi() {
  if (typeof document === 'undefined') return;
  const updates = [
    ['cmp-results', 'display', 'none'],
    ['cmp-baseline-empty', 'display', ''],
    ['cmp-old-meta-wrap', 'display', 'none'],
    ['cmp-pdf-btn', 'display', 'none'],
    ...([['cmp-xlsx-btn', 'display', 'none']]),
  ];
  updates.forEach(([id, prop, value]) => {
    const el = document.getElementById(id);
    if (el) el.style[prop] = value;
  });
  document.getElementById('cmp-zone')?.classList.remove('loaded');
}

function refreshThreatUiAfterReset() {
  let refreshed = false;
  try {
    refreshed = refreshCatalogView();
  } catch {
    refreshed = false;
  }
  if (!refreshed) {
    try {
      resetCatalogView();
    } catch {
      /* tolerated */
    }
  }
  try {
    syncThreatProgressUi();
  } catch {
    /* tolerated */
  }
}

function goToFirstStep() {
  try {
    goToAppStep(1);
  } catch (err) {
    console.warn('[RKF] New-analysis navigation failed:', err);
  }
}

function dispatchSysTypeChange(checkbox) {
  try {
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  } catch {
    /* tolerated */
  }
}

async function performNewAnalysis({
  resetCatalog = false,
  createBackup = true,
  announce = true,
  persistInitialState = true,
} = {}) {
  // The checkpoint of the previous assessment binds the reset.
  const checkpoint = await checkpointAllowsReplace('new-analysis');
  if (!checkpoint.ok) {
    return { ok: false, reason: 'new-analysis-checkpoint-refused', cancelled: true };
  }
  // A pending pre-reset batch must never resurrect the previous assessment
  // after the user has confirmed a destructive reset.
  autosaveCoordinator.cancel();
  muteAutosaveRequestsUntilNextMicrotask();
  if (resetCatalog) {
    try {
      resetCatalogToDefault({ requestAutosave: persistInitialState });
    } catch (err) {
      console.warn('[RKF] Default catalog reset failed:', err);
    }
    setText('catalog-info', tr('toast.catalogDefault', 'Using default catalog'));
  }

  if (createBackup) {
    try {
      createGdprBackup('reset');
    } catch (err) {
      console.warn('[RKF] DSGVO backup before reset failed:', err);
    }
  }

  ['project', 'summary', 'compare', 'aiact', 'gdpr', 'fria', 'evidence', 'ui'].forEach((slice) => {
    try {
      resetState(slice);
    } catch {
      /* tolerated */
    }
  });

  ['sys-name', 'sys-desc', 'sys-owner', 'sys-app-id', 'sys-grc-id', 'ver-changelog'].forEach((id) =>
    setValue(id, ''),
  );
  setValue('sys-phase', '');
  setValue('sys-users', '');
  // The global protection level starts empty in a new analysis, so
  // "apply to all" is disabled again (synced on the next Step-2 setup).
  setValue('global-s-val', '');
  if (typeof document !== 'undefined') {
    document.querySelectorAll('input[name="sys-type"]').forEach((checkbox) => {
      checkbox.checked = false;
      checkbox.closest?.('.sys-check')?.classList.remove('checked');
      dispatchSysTypeChange(checkbox);
    });
  }
  setChecked('iso27001', false);
  setChecked('iso42001', false);
  setChecked('iso27701', false);
  setChecked('iec62443', false);
  if (isContextModulesLabEnabled() && typeof document !== 'undefined') {
    document.querySelectorAll('[data-rkf-context-field="1"]').forEach((el) => {
      if (el.type === 'checkbox') {
        el.checked = el.id === 'ctx-target-itsm' || el.id.startsWith('ctx-module-');
      } else {
        el.value = '';
      }
    });
  }
  if (isContextModulesLabEnabled()) {
    setState('project', { contextModules: {} });
  }
  // A new assessment is a new identity.
  setState('project', { assessmentUid: createAssessmentUid() });

  runtime.versioning = { major: 1, minor: 0, history: [] };
  resetThreatRuntime();

  void submitWorkingCells([{ key: GDPR_STORAGE_KEY, value: null }], {
    source: 'new-analysis',
  });
  resetModernGdprRuntime({
    source: 'analysis-state-adapter:new-analysis',
    clearPersisted: true,
    render: false,
  });
  try {
    restartModernAiActRuntime();
  } catch (err) {
    console.warn('[RKF] EU AI Act reset failed:', err);
  }
  requestStatusPillRefresh({ source: 'analysis-state-adapter:new-analysis' });
  resetComparisonUi();
  updateVersionUi('');
  refreshThreatUiAfterReset();
  // IndexedDB working window: `ok` only once the removal is confirmed.
  const backupStatusClearing = clearProjectBackupStatus();
  const backupStatusReset =
    typeof backupStatusClearing?.then === 'function'
      ? await backupStatusClearing
      : backupStatusClearing;
  if (!backupStatusReset.ok) {
    console.warn(
      '[RKF] New analysis is active, but old project backup metadata could not be removed persistently.',
    );
  }
  // During an in-process snapshot swap the journal exclusively owns the
  // target project cell. Persisting through the normal portfolio bridge at
  // this point would be rejected (correctly) as an unauthorised concurrent
  // mutation. An empty assessment is already represented by its empty target
  // cell, so only reset the live runtime here; the first user change persists
  // normally after the route transaction has committed.
  const saveResult = persistInitialState
    ? await flushAnalysisAutosaveNow('new-analysis')
    : { ok: true, skipped: true, reason: 'snapshot-swap-empty-target' };
  if (saveResult?.ok === false) {
    console.warn('[RKF] New analysis is active but its initial autosave is pending retry.');
  }
  goToFirstStep();
  if (announce) toast(tr('toast.newAnalysis', 'New analysis started'), 'info');
  return { ok: saveResult?.ok !== false, empty: true };
}

/**
 * Clearing the autosave in the IndexedDB working window: checkpoint first (a
 * refusal stops it unless the user continues), then one document commit;
 * the success notice follows only the confirmed commit.
 */
async function clearAutoSaveInStore({ silent = false } = {}) {
  if (autosaveReplacementRefused('clear-autosave')) return { ok: false, reason: 'protected' };
  const checkpoint = await checkpointAllowsReplace('reset');
  if (!checkpoint.ok) return { ok: false, reason: 'clear-autosave-checkpoint-refused' };
  // Cancelled in the same task as the removal is queued, so no pending batch
  // writes the cleared state back.
  autosaveCoordinator.cancel();
  const result = await commitWorkingDocument([
    { key: AUTOSAVE_KEY, value: null },
    { key: GDPR_STORAGE_KEY, value: null },
  ]);
  if (result?.ok !== true) {
    // Nothing was cleared: the input since the last confirmed save is
    // unsaved again (leave prompt, journal, retry), never dropped.
    autoSaveToLocal('clear-autosave-refused');
    const ui = await import('./persistence/persistence-error-ui.js');
    await ui.reportSubmittedCommitFailure(result);
    return result;
  }
  if (!silent) {
    toast(
      tr(
        'toast.autoSaveCleared',
        'The automatically saved working state was deleted from this browser.',
      ),
      'success',
    );
  }
  return result;
}

export function clearAutoSave({ silent = false } = {}) {
  return clearAutoSaveInStore({ silent });
}

export function continueNewAnalysisAfterResetConfirmation() {
  rkfConfirm({
    title: tr(
      'toast.confirmCatalogReset',
      'Use default threat catalog ({n} threats)?',
      defaultCatalogCountParams(),
    ),
    body: tr(
      'toast.confirmCatalogResetDetail',
      'Choose whether to load the standard catalog or keep your currently loaded catalog.',
    ),
    icon: 'info',
    confirmLabel: tr('toast.modalLoadDefault', 'Load Default Catalog'),
    cancelLabel: tr('toast.modalKeepCurrent', 'Keep Current Catalog'),
    confirmClass: 'primary',
    onConfirm: () => performNewAnalysis({ resetCatalog: true }),
    onCancel: () => performNewAnalysis({ resetCatalog: false }),
  });
}

export function newAnalysis() {
  rkfConfirm({
    title: tr('toast.confirmNewAnalysis', 'All inputs will be reset. Start new analysis?'),
    icon: 'warn',
    confirmLabel: tr('toast.modalConfirm', 'Confirm'),
    cancelLabel: tr('toast.modalCancel', 'Cancel'),
    confirmClass: 'danger',
    onConfirm: continueNewAnalysisAfterResetConfirmation,
  });
}

function syncGlobalSRowsFromStore() {
  try {
    syncAllThreatRowsFromStore();
  } catch (_) {
    /* non-fatal UI refresh */
  }
}

/**
 * Global protection level (S) from the Step-2 bar. Sets ONLY the shared S of
 * every (profile-visible) threat through `withS`: no own axis, no panel
 * origin and no assessment status changes (S alone never makes a panel
 * assessed). Without an explicit choice (empty select) nothing is written:
 * an empty field must never become S = 0.
 * @returns {boolean} true when S was applied
 */
export function applyGlobalS() {
  const raw = document.getElementById('global-s-val')?.value;
  if (raw === undefined || raw === null || String(raw).trim() === '') return false;
  const value = Number(raw);
  if (!Number.isFinite(value)) return false;
  const current = getState('threats') || {};
  const previous = clone(current);
  const model = getActiveRiskModel();
  const profileSelection = getActiveThreatProfileSelection();
  const next = profileSelection?.applied === true ? clone(current) : {};
  const profileResult = asObject(profileSelection?.result || profileSelection);
  const visibleProfileIds =
    profileSelection?.applied === true
      ? new Set([
          ...asArray(profileResult.includedThreatIds),
          ...asArray(profileResult.optionalThreatIds),
        ])
      : null;
  const ids = new Set([
    ...Object.keys(current),
    ...asArray(getCatalog()?.threats)
      .map((threat) => String(threat.number || threat.id))
      .filter(Boolean),
  ]);
  ids.forEach((id) => {
    if (visibleProfileIds) {
      const stableId = /^T-\d+/i.test(String(id))
        ? String(id).toUpperCase()
        : `T-${String(id).padStart(3, '0')}`;
      if (!visibleProfileIds.has(stableId)) return;
    }
    // Write through the domain-core writer so the assessment-state seal
    // stays valid; a raw `s` write would read as a foreign edit and reset
    // the scoring axes to unassessed on the next normalization. The writer
    // is model-aware: field storage (usesClassicStorage) keeps `withS`, generic models
    // such as iso-3x3 keep S in modelValues.shared, which a top-level `s` write
    // never reached (success toast, no visible change).
    next[id] = withPanelAxisValue(
      current[id] ? asObject(current[id]) : blankEntry(),
      'inherent',
      's',
      value,
      model,
    );
  });
  // Replacement, not merge: `next` carries every current entry plus the
  // catalog entries written here, so no key is lost. The spread of `current`
  // is only a safeguard against a future filter in the loop above.
  const applied = { ...current, ...next };
  replaceState('threats', applied);
  // The store is written; re-sync the rendered rows ONCE from it instead of
  // dispatching `change` per S select (each dispatch ran the S setter twice
  // and rebuilt the review box, O(N^2) on large catalogues).
  syncGlobalSRowsFromStore();
  autoSaveToLocal();
  const touched = new Set([...Object.keys(previous || {}), ...Object.keys(applied)]);
  const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  setSharedLastUndo(
    () => {
      // Undo per entry, never the whole slice: an entry still exactly as the
      // action left it gets its previous value back byte-identically (or is
      // removed when the action added it). An entry changed after the action
      // keeps that later input; only its S goes back to the previous value.
      replaceState('threats', (slice) => {
        const restored = { ...(slice || {}) };
        for (const key of touched) {
          if (sameValue(previous?.[key], applied[key])) continue;
          const had = Object.prototype.hasOwnProperty.call(previous || {}, key);
          if (sameValue(restored[key], applied[key])) {
            if (had) restored[key] = clone(previous[key]);
            else delete restored[key];
          } else if (Object.prototype.hasOwnProperty.call(restored, key)) {
            const prevS = had
              ? resolvePanelAssessment(asObject(previous[key]), 'inherent', model).values?.s
              : null;
            restored[key] = withPanelAxisValue(
              asObject(restored[key]),
              'inherent',
              's',
              typeof prevS === 'number' && Number.isFinite(prevS) ? prevS : null,
              model,
            );
          }
        }
        return restored;
      });
      syncGlobalSRowsFromStore();
    },
    tr('toast.globalProtApplied', 'Global protection need applied'),
    tr('toast.undo', 'Undo'),
  );
  return true;
}

export function tryGoStep3() {
  goToAppStep(3);
}

export function readAnalysisRuntimeThreatState() {
  return getState('threats') || {};
}

export function readAnalysisRuntimeCustomThreats() {
  return runtime.customThreats;
}

function writeAnalysisRuntimeCustomThreats(items) {
  runtime.customThreats = asArray(items);
  autoSaveToLocal();
  return runtime.customThreats;
}

function nextAnalysisRuntimeCustomThreatId() {
  return runtime.customIdCounter++;
}

export function readAnalysisRuntimeCatalogVersions() {
  return runtime.catalogVersions;
}

function writeAnalysisRuntimeCatalogVersions(items) {
  runtime.catalogVersions = asArray(items);
  autoSaveToLocal();
  return runtime.catalogVersions;
}

export function readAnalysisRuntimeTrackedMitigations() {
  return runtime.massnTrack;
}

function writeAnalysisRuntimeTrackedMitigations(items) {
  runtime.massnTrack = asArray(items);
  autoSaveToLocal();
  return runtime.massnTrack;
}

function nextAnalysisRuntimeTrackedMitigationId() {
  return `m${runtime.massnIdCounter++}`;
}

// ── measures (state slice; consumed exclusively via src/measures/measure-store.js) ──

export function readAnalysisRuntimeMeasures() {
  return runtime.measures.items;
}

export function writeAnalysisRuntimeMeasures(items) {
  runtime.measures.items = asArray(items).map(normalizeMeasure);
  autoSaveToLocal();
  // Register changes (create, status change) do not touch the threats slice;
  // views deriving from the register (Step-2 residual-risk review note)
  // resync on this event.
  emit('measures-changed', { count: runtime.measures.items.length });
  return runtime.measures.items;
}

export function nextAnalysisRuntimeMeasureId(seedHint = '') {
  const n = runtime.measures.idCounter++;
  return `msr-${stableUuid(`measure:${n}:${seedHint}`)}`;
}

function hasKeys(value) {
  return (
    value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0
  );
}

function stableRecordText(value) {
  return JSON.stringify(canonicalRuntimeValue(asObject(value)));
}

function normalizeImportedEuAiActComplianceOrphans(value) {
  const normalized = migrateEuAiActComplianceChecks({
    checks: {},
    schemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    orphans: Array.isArray(value) ? value : [],
  }).orphans;
  return canonicalRuntimeValue(normalized, { sortArrays: true });
}

function readImportedEuAiActComplianceSnapshot(blob) {
  const candidates = [
    { label: 'complianceChecks', owner: blob, key: 'complianceChecks' },
    { label: 'aiact.complianceChecks', owner: blob.aiact, key: 'complianceChecks' },
    { label: 'euAiAct.complianceChecks', owner: blob.euAiAct, key: 'complianceChecks' },
    { label: 'aiAct.complianceChecks', owner: blob.aiAct, key: 'complianceChecks' },
    { label: 'euResult.complianceChecks', owner: blob.euResult, key: 'complianceChecks' },
    { label: 'result.complianceChecks', owner: blob.result, key: 'complianceChecks' },
    { label: 'euComplianceChecks', owner: blob, key: 'euComplianceChecks' },
    { label: 'euCompliance', owner: blob, key: 'euCompliance' },
  ].filter((candidate) => hasOwn(candidate.owner, candidate.key));
  const orphanCandidates = [
    { label: 'complianceCheckOrphans', owner: blob, key: 'complianceCheckOrphans' },
    { label: 'euComplianceCheckOrphans', owner: blob, key: 'euComplianceCheckOrphans' },
    {
      label: 'aiact.complianceCheckOrphans',
      owner: blob.aiact,
      key: 'complianceCheckOrphans',
    },
    {
      label: 'euAiAct.complianceCheckOrphans',
      owner: blob.euAiAct,
      key: 'complianceCheckOrphans',
    },
    {
      label: 'aiAct.complianceCheckOrphans',
      owner: blob.aiAct,
      key: 'complianceCheckOrphans',
    },
    {
      label: 'euResult.complianceCheckOrphans',
      owner: blob.euResult,
      key: 'complianceCheckOrphans',
    },
    {
      label: 'result.complianceCheckOrphans',
      owner: blob.result,
      key: 'complianceCheckOrphans',
    },
  ].filter((candidate) => hasOwn(candidate.owner, candidate.key));
  const selectedOrphanCandidate = orphanCandidates[0] || null;
  const orphans = selectedOrphanCandidate
    ? normalizeImportedEuAiActComplianceOrphans(
        selectedOrphanCandidate.owner?.[selectedOrphanCandidate.key],
      )
    : [];
  const orphanText = JSON.stringify(orphans);
  const orphanConflicts = orphanCandidates
    .slice(1)
    .filter(
      (candidate) =>
        JSON.stringify(
          normalizeImportedEuAiActComplianceOrphans(candidate.owner?.[candidate.key]),
        ) !== orphanText,
    )
    .map((candidate) => candidate.label);
  if (candidates.length === 0) {
    return {
      checks: {},
      hasChecks: false,
      hasOrphans: orphanCandidates.length > 0,
      schemaVersion: '',
      orphans,
      conflicts: [],
      orphanConflicts,
      orphanSource: selectedOrphanCandidate?.label || '',
      source: '',
    };
  }
  const selected = candidates[0];
  const checks = asObject(selected.owner?.[selected.key]);
  const selectedText = stableRecordText(checks);
  const conflicts = candidates
    .slice(1)
    .filter((candidate) => stableRecordText(candidate.owner?.[candidate.key]) !== selectedText)
    .map((candidate) => candidate.label);
  return {
    checks,
    hasChecks: true,
    hasOrphans: orphanCandidates.length > 0,
    schemaVersion: String(
      selected.owner?.complianceKeySchemaVersion ?? blob.complianceKeySchemaVersion ?? '',
    ).trim(),
    orphans,
    conflicts,
    orphanConflicts,
    orphanSource: selectedOrphanCandidate?.label || '',
    source: selected.label,
  };
}

const EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_ENTRIES = 2000;
const EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_KEY_LENGTH = 256;
const EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_TEXT_LENGTH = 20000;

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(asObject(value), key);
}

function normalizeImportedEuAiActComplianceEvidence(value) {
  return Object.fromEntries(
    Object.entries(asObject(value))
      .slice(0, EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_ENTRIES)
      .map(([key, note]) => [
        String(key || '')
          .trim()
          .slice(0, EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_KEY_LENGTH),
        typeof note === 'string'
          ? note.slice(0, EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_TEXT_LENGTH)
          : '',
      ])
      .filter(([key, note]) => key && note.trim()),
  );
}

function readImportedEuAiActComplianceEvidenceSnapshot(blob) {
  const candidates = [
    { label: 'complianceEvidence', owner: blob, key: 'complianceEvidence' },
    { label: 'aiact.complianceEvidence', owner: blob.aiact, key: 'complianceEvidence' },
    { label: 'euAiAct.complianceEvidence', owner: blob.euAiAct, key: 'complianceEvidence' },
    { label: 'aiAct.complianceEvidence', owner: blob.aiAct, key: 'complianceEvidence' },
    { label: 'euResult.complianceEvidence', owner: blob.euResult, key: 'complianceEvidence' },
    { label: 'result.complianceEvidence', owner: blob.result, key: 'complianceEvidence' },
    { label: 'euComplianceEvidence', owner: blob, key: 'euComplianceEvidence' },
  ].filter((candidate) => hasOwn(candidate.owner, candidate.key));
  if (candidates.length === 0) {
    return { evidence: {}, hasEvidence: false, conflicts: [], source: '' };
  }
  const selected = candidates[0];
  const evidence = normalizeImportedEuAiActComplianceEvidence(selected.owner?.[selected.key]);
  const selectedText = stableRecordText(evidence);
  return {
    evidence,
    hasEvidence: true,
    conflicts: candidates
      .slice(1)
      .filter(
        (candidate) =>
          stableRecordText(
            normalizeImportedEuAiActComplianceEvidence(candidate.owner?.[candidate.key]),
          ) !== selectedText,
      )
      .map((candidate) => candidate.label),
    source: selected.label,
  };
}

function readImportedEuAiActComplianceAttestationSnapshot(blob, options = {}) {
  const candidates = [
    { label: 'complianceCheckAttestations', owner: blob, key: 'complianceCheckAttestations' },
    {
      label: 'aiact.complianceCheckAttestations',
      owner: blob.aiact,
      key: 'complianceCheckAttestations',
    },
    {
      label: 'euAiAct.complianceCheckAttestations',
      owner: blob.euAiAct,
      key: 'complianceCheckAttestations',
    },
    {
      label: 'aiAct.complianceCheckAttestations',
      owner: blob.aiAct,
      key: 'complianceCheckAttestations',
    },
    {
      label: 'euResult.complianceCheckAttestations',
      owner: blob.euResult,
      key: 'complianceCheckAttestations',
    },
    {
      label: 'result.complianceCheckAttestations',
      owner: blob.result,
      key: 'complianceCheckAttestations',
    },
    {
      label: 'euComplianceCheckAttestations',
      owner: blob,
      key: 'euComplianceCheckAttestations',
    },
  ].filter((candidate) => hasOwn(candidate.owner, candidate.key));
  if (candidates.length === 0) {
    return {
      attestations: {},
      hasAttestations: false,
      schemaVersion: '',
      conflicts: [],
      invalidEntryCount: 0,
      source: '',
    };
  }
  const selected = candidates[0];
  const rawSelected = asObject(selected.owner?.[selected.key]);
  const attestations = normalizeEuAiActComplianceCheckAttestations(rawSelected, options);
  const selectedText = stableRecordText(attestations);
  const schemaVersion = String(
    selected.owner?.complianceAttestationSchemaVersion ??
      blob.complianceAttestationSchemaVersion ??
      blob.euComplianceAttestationSchemaVersion ??
      '',
  ).trim();
  return {
    attestations,
    hasAttestations: true,
    schemaVersion,
    conflicts: candidates
      .slice(1)
      .filter(
        (candidate) =>
          stableRecordText(
            normalizeEuAiActComplianceCheckAttestations(candidate.owner?.[candidate.key], options),
          ) !== selectedText,
      )
      .map((candidate) => candidate.label),
    invalidEntryCount: Math.max(
      0,
      Object.keys(rawSelected).length - Object.keys(attestations).length,
    ),
    source: selected.label,
  };
}

function resolveImportedAttestationBoundary(blob, now) {
  const nowTimestamp = now instanceof Date ? now.getTime() : Date.parse(String(now || ''));
  const effectiveNow = Number.isFinite(nowTimestamp) ? nowTimestamp : Date.now();
  const snapshotTimestamps = [blob?.timestamp, blob?.exportedAt, blob?.provenance?.generatedAt]
    .map((value) => Date.parse(String(value || '')))
    .filter((value) => Number.isFinite(value));
  return new Date(Math.min(effectiveNow, ...snapshotTimestamps));
}

function readImportedFria(blob) {
  const candidates = [
    blob.fria,
    blob.euAiAct?.fria,
    blob.aiact?.fria,
    blob.aiAct?.fria,
    blob.euResult?.fria,
  ];
  const raw = candidates.find(
    (value) => value && typeof value === 'object' && !Array.isArray(value),
  );
  return normalizeFriaSlice(raw || {});
}

function hasImportedFria(blob) {
  return (
    hasOwn(blob, 'fria') ||
    hasOwn(blob.euAiAct, 'fria') ||
    hasOwn(blob.aiact, 'fria') ||
    hasOwn(blob.aiAct, 'fria') ||
    hasOwn(blob.euResult, 'fria')
  );
}

function hasAiActRuntimePayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const flowchart = asObject(value.flowchart);
  return (
    (Array.isArray(value.answerPath) && value.answerPath.length > 0) ||
    (Array.isArray(value.history) && value.history.length > 0) ||
    hasKeys(value.answers) ||
    hasKeys(value.classificationQuestions) ||
    hasKeys(flowchart.answers) ||
    (Array.isArray(flowchart.history) && flowchart.history.length > 0)
  );
}

function canonicalRuntimeValue(value, { sortArrays = false } = {}) {
  if (Array.isArray(value)) {
    const entries = value.map((item) => canonicalRuntimeValue(item, { sortArrays }));
    return sortArrays
      ? entries.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
      : entries;
  }
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonicalRuntimeValue(value[key], { sortArrays })]),
  );
}

function runtimeAliasSemanticProjection(value) {
  const root = asObject(value);
  const isRecordValue = (candidate) =>
    candidate && typeof candidate === 'object' && !Array.isArray(candidate);
  const source = isRecordValue(root.flowchart) ? root.flowchart : root;
  const sourceAnswers = isRecordValue(source.answers) ? source.answers : null;
  const rootAnswers = isRecordValue(root.answers) ? root.answers : null;
  const classificationAnswers = isRecordValue(root.classificationQuestions)
    ? root.classificationQuestions
    : null;
  const answers = sourceAnswers ?? rootAnswers ?? classificationAnswers ?? {};
  const normalizedAnswers = canonicalRuntimeValue(answers, { sortArrays: true });
  const hasRootPath = Array.isArray(root.answerPath);
  const hasSourcePath = Array.isArray(source.answerPath);
  const hasHistory = Array.isArray(source.history);
  const rawPath = hasRootPath
    ? root.answerPath
    : hasSourcePath
      ? source.answerPath
      : hasHistory
        ? source.history.map((questionId) => ({ questionId }))
        : null;
  const answerPath =
    rawPath === null
      ? null
      : rawPath.map((entry) => {
          const item = entry && typeof entry === 'object' ? entry : { questionId: entry };
          const questionId = item.questionId ?? item.nodeId ?? item.id ?? null;
          const hasPathAnswer = Object.prototype.hasOwnProperty.call(item, 'answer');
          const hasMappedAnswer = Object.prototype.hasOwnProperty.call(answers, questionId);
          return {
            questionId,
            ...(hasPathAnswer
              ? { answer: canonicalRuntimeValue(item.answer, { sortArrays: true }) }
              : hasMappedAnswer
                ? { answer: canonicalRuntimeValue(answers[questionId], { sortArrays: true }) }
                : { missingAnswer: true }),
          };
        });
  const hasRootSelectedAnswer = Object.prototype.hasOwnProperty.call(root, 'selectedAnswer');
  const hasSourceSelectedAnswer = Object.prototype.hasOwnProperty.call(source, 'selectedAnswer');
  const importedVerification =
    root.legalStatusVerification ??
    source.legalStatusVerification ??
    root.legalSourceSnapshot?.legalStatus ??
    null;
  return canonicalRuntimeValue(
    {
      replayMode: hasRootPath
        ? 'answer-path'
        : hasSourcePath
          ? 'answer-path'
          : hasHistory
            ? 'history'
            : 'answers',
      answers: normalizedAnswers,
      answerPath,
      selectedAnswerPresent: hasRootSelectedAnswer || hasSourceSelectedAnswer,
      selectedAnswer: hasRootSelectedAnswer ? root.selectedAnswer : source.selectedAnswer,
      assessmentAsOf: root.assessmentAsOf ?? source.assessmentAsOf ?? null,
      productLawContext: source.productLawContext ?? root.productLawContext ?? null,
      legalStatusVerification: importedVerification,
      legalLayer: root.legalLayer ?? source.legalLayer ?? null,
      importedClassificationReview:
        root.importedClassificationReview ?? source.importedClassificationReview ?? null,
    },
    { sortArrays: false },
  );
}

function runtimeAliasInternalConflicts(value, ownerLabel) {
  const root = asObject(value);
  const flowchart = asObject(root.flowchart);
  const answerCandidates = [
    { label: `${ownerLabel}.answers`, value: root.answers },
    { label: `${ownerLabel}.classificationQuestions`, value: root.classificationQuestions },
    { label: `${ownerLabel}.flowchart.answers`, value: flowchart.answers },
  ].filter(
    (candidate) =>
      candidate.value && typeof candidate.value === 'object' && !Array.isArray(candidate.value),
  );
  const conflicts = [];
  if (answerCandidates.length > 1) {
    const expected = JSON.stringify(
      canonicalRuntimeValue(answerCandidates[0].value, { sortArrays: true }),
    );
    for (const candidate of answerCandidates.slice(1)) {
      if (
        JSON.stringify(canonicalRuntimeValue(candidate.value, { sortArrays: true })) !== expected
      ) {
        conflicts.push(`${answerCandidates[0].label} differs from ${candidate.label}`);
      }
    }
  }

  const answers = asObject(answerCandidates[0]?.value);
  const normalizePath = (rawPath, history = false) =>
    rawPath.map((entry) => {
      const item = history
        ? { questionId: entry }
        : entry && typeof entry === 'object'
          ? entry
          : { questionId: entry };
      const questionId = item.questionId ?? item.nodeId ?? item.id ?? null;
      const hasPathAnswer = Object.prototype.hasOwnProperty.call(item, 'answer');
      const hasMappedAnswer = Object.prototype.hasOwnProperty.call(answers, questionId);
      return {
        questionId,
        ...(hasPathAnswer
          ? { answer: canonicalRuntimeValue(item.answer, { sortArrays: true }) }
          : hasMappedAnswer
            ? { answer: canonicalRuntimeValue(answers[questionId], { sortArrays: true }) }
            : { missingAnswer: true }),
      };
    });
  const pathCandidates = [
    { label: `${ownerLabel}.answerPath`, value: root.answerPath, history: false },
    {
      label: `${ownerLabel}.flowchart.answerPath`,
      value: flowchart.answerPath,
      history: false,
    },
    { label: `${ownerLabel}.history`, value: root.history, history: true },
    { label: `${ownerLabel}.flowchart.history`, value: flowchart.history, history: true },
  ].filter((candidate) => Array.isArray(candidate.value));
  if (pathCandidates.length > 1) {
    const expected = JSON.stringify(
      normalizePath(pathCandidates[0].value, pathCandidates[0].history),
    );
    for (const candidate of pathCandidates.slice(1)) {
      if (JSON.stringify(normalizePath(candidate.value, candidate.history)) !== expected) {
        conflicts.push(`${pathCandidates[0].label} differs from ${candidate.label}`);
      }
    }
  }

  for (const pathCandidate of pathCandidates.filter((candidate) => !candidate.history)) {
    for (const entry of pathCandidate.value) {
      if (!entry || typeof entry !== 'object' || !hasOwn(entry, 'answer')) continue;
      const questionId = entry.questionId ?? entry.nodeId ?? entry.id ?? null;
      for (const answerCandidate of answerCandidates) {
        if (
          questionId != null &&
          Object.prototype.hasOwnProperty.call(answerCandidate.value, questionId) &&
          JSON.stringify(canonicalRuntimeValue(entry.answer, { sortArrays: true })) !==
            JSON.stringify(
              canonicalRuntimeValue(answerCandidate.value[questionId], { sortArrays: true }),
            )
        ) {
          conflicts.push(`${pathCandidate.label} differs from ${answerCandidate.label}`);
        }
      }
    }
  }

  return [...new Set(conflicts)];
}

function readImportedAiActRuntimeSnapshot(blob) {
  const candidates = [
    { label: 'euAiAct', value: blob?.euAiAct },
    { label: 'aiact', value: blob?.aiact },
    { label: 'aiAct', value: blob?.aiAct },
    { label: 'euResult', value: blob?.euResult },
    { label: 'result', value: blob?.result },
  ].flatMap((candidate) =>
    [
      { label: candidate.label, value: candidate.value },
      { label: `${candidate.label}.sources.modern`, value: candidate.value?.sources?.modern },
      {
        label: `${candidate.label}.state.sources.modern`,
        value: candidate.value?.state?.sources?.modern,
      },
      { label: `${candidate.label}.state`, value: candidate.value?.state },
    ].filter((entry) => hasAiActRuntimePayload(entry.value)),
  );
  if (candidates.length === 0) {
    return {
      payload: pickAiActRuntimePayload(blob),
      conflicts: [],
      internalConflicts: [],
      candidates: [],
    };
  }
  const selected = candidates[0];
  const selectedProjection = JSON.stringify(runtimeAliasSemanticProjection(selected.value));
  return {
    payload: selected.value,
    source: selected.label,
    candidates,
    internalConflicts: candidates.flatMap((candidate) =>
      runtimeAliasInternalConflicts(candidate.value, candidate.label),
    ),
    conflicts: candidates
      .slice(1)
      .filter(
        (candidate) =>
          JSON.stringify(runtimeAliasSemanticProjection(candidate.value)) !== selectedProjection,
      )
      .map((candidate) => candidate.label),
  };
}

function pickAiActRuntimePayload(blob) {
  const candidates = [
    blob?.euAiAct,
    blob?.aiact,
    blob?.aiAct,
    blob?.euResult,
    blob?.flowchart,
    blob?.euFlowchart,
    blob?.flowchartState,
    blob?.sources?.modern,
    blob?.euAiAct?.sources?.modern,
    blob?.aiact?.sources?.modern,
    blob?.aiAct?.sources?.modern,
    blob?.euResult?.sources?.modern,
    blob?.euAiAct?.state?.sources?.modern,
    blob?.aiact?.state?.sources?.modern,
    blob?.aiAct?.state?.sources?.modern,
    blob?.euResult?.state?.sources?.modern,
    blob?.euAiAct?.state,
    blob?.aiact?.state,
    blob?.aiAct?.state,
    blob?.euResult?.state,
    blob,
  ];
  return candidates.find(hasAiActRuntimePayload) || null;
}

function readImportExportType(blob) {
  const type = blob?.exportType ?? blob?.format?.exportType ?? '';
  return typeof type === 'string' ? type.trim() : '';
}

function fileLooksJson(file) {
  if (!file) return false;
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  return (
    name.endsWith('.json') || type === '' || type === 'application/json' || type.endsWith('+json')
  );
}

function pickAiActFallbackPayload(blob) {
  void blob;
  // Compatibility field retained in the validation result, but deliberately
  // empty: risk class, high-risk flags, obligations, notes and decision paths
  // are derived outputs. They may only be rebuilt by the validated runtime
  // answer replay and must never be written directly to the central store.
  return {};
}

function hasAiActMeasureAuditProjection(blob) {
  return (
    readImportExportType(blob) === EU_AI_ACT_STATE_EXPORT_TYPE &&
    Array.isArray(blob?.measures?.items) &&
    blob.measures.items.length > 0
  );
}

export function validateEuAiActImportPayload(data, options = {}) {
  const required = options.required !== false;
  const errors = [];
  const warnings = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      valid: false,
      errors: [
        tr('toast.euAiActImportNoState', 'The file does not contain EU AI Act assessment data.'),
      ],
      warnings,
      hasPayload: false,
      runtimePayload: null,
      fallback: {},
      complianceChecks: {},
      complianceEvidence: {},
      hasComplianceEvidence: false,
      complianceCheckAttestations: {},
      complianceAttestationSchemaVersion: '',
      hasComplianceAttestations: false,
      fria: normalizeFriaSlice({}),
      hasFria: false,
    };
  }

  const blob = asObject(data);
  const exportType = readImportExportType(blob);
  if (exportType && !EU_AI_ACT_ALLOWED_IMPORT_TYPES.has(exportType)) {
    errors.push(
      runtimeText(
        'toast.euAiActImportUnsupportedType',
        'Unsupported EU AI Act import type: {type}',
        { type: exportType },
      ),
    );
  }
  if (exportType === EU_AI_ACT_STATE_EXPORT_TYPE) {
    const schemaId = String(blob.schemaId ?? blob.format?.schemaId ?? '').trim();
    const schemaVersion = String(blob.schemaVersion ?? '').trim();
    if (schemaId && schemaId !== EU_AI_ACT_STATE_SCHEMA_ID) {
      errors.push(`Unsupported EU AI Act state schema: ${schemaId}.`);
    }
    if (schemaVersion && schemaVersion !== EU_AI_ACT_STATE_SCHEMA_VERSION) {
      errors.push(`Unsupported EU AI Act state schema version: ${schemaVersion}.`);
    }
  }

  const runtimeSnapshot = readImportedAiActRuntimeSnapshot(blob);
  const runtimePayload = runtimeSnapshot.payload;
  if (runtimeSnapshot.conflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act runtime aliases: ${runtimeSnapshot.source} differs from ${runtimeSnapshot.conflicts.join(', ')}.`,
    );
  }
  if (runtimeSnapshot.internalConflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act runtime aliases within a supported payload: ${runtimeSnapshot.internalConflicts.join(', ')}.`,
    );
  }
  const runtimeSchemaVersion = String(runtimePayload?.schemaVersion || '').trim();
  if (
    runtimeSchemaVersion.startsWith('eu-ai-act-runtime/') &&
    runtimeSchemaVersion !== EU_AI_ACT_RUNTIME_SCHEMA_VERSION
  ) {
    errors.push(`Unsupported EU AI Act runtime schema: ${runtimeSchemaVersion}.`);
  }
  runtimeSnapshot.candidates.forEach((candidate) => {
    const candidateSchemaVersion = String(candidate.value?.schemaVersion || '').trim();
    if (
      candidateSchemaVersion.startsWith('eu-ai-act-runtime/') &&
      candidateSchemaVersion !== EU_AI_ACT_RUNTIME_SCHEMA_VERSION
    ) {
      errors.push(
        `Unsupported EU AI Act runtime schema in ${candidate.label}: ${candidateSchemaVersion}.`,
      );
    }
  });
  const fallback = pickAiActFallbackPayload(blob);
  const complianceSnapshot = readImportedEuAiActComplianceSnapshot(blob);
  const migratedCompliance = migrateEuAiActComplianceChecks({
    checks: complianceSnapshot.checks,
    schemaVersion: complianceSnapshot.schemaVersion,
    orphans: complianceSnapshot.orphans,
  });
  const complianceChecks = migratedCompliance.checks;
  const hasComplianceChecks = complianceSnapshot.hasChecks;
  const hasComplianceOrphans = complianceSnapshot.hasOrphans;
  const evidenceSnapshot = readImportedEuAiActComplianceEvidenceSnapshot(blob);
  const complianceEvidence = evidenceSnapshot.evidence;
  const hasComplianceEvidence = evidenceSnapshot.hasEvidence;
  const attestationSnapshot = readImportedEuAiActComplianceAttestationSnapshot(blob, {
    now: resolveImportedAttestationBoundary(blob, options.now),
  });
  const complianceCheckAttestations = Object.fromEntries(
    Object.entries(attestationSnapshot.attestations).filter(
      ([key]) => complianceChecks[key] === true,
    ),
  );
  const hasComplianceAttestations = attestationSnapshot.hasAttestations;
  if (complianceSnapshot.conflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act compliance-check aliases: ${complianceSnapshot.source} differs from ${complianceSnapshot.conflicts.join(', ')}.`,
    );
  }
  if (complianceSnapshot.orphanConflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act compliance-orphan aliases: ${complianceSnapshot.orphanSource} differs from ${complianceSnapshot.orphanConflicts.join(', ')}.`,
    );
  }
  if (evidenceSnapshot.conflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act compliance-evidence aliases: ${evidenceSnapshot.source} differs from ${evidenceSnapshot.conflicts.join(', ')}.`,
    );
  }
  if (attestationSnapshot.conflicts.length > 0) {
    errors.push(
      `Conflicting EU AI Act compliance-attestation aliases: ${attestationSnapshot.source} differs from ${attestationSnapshot.conflicts.join(', ')}.`,
    );
  }
  const declaredComplianceSchemas = [
    blob,
    blob.aiact,
    blob.euAiAct,
    blob.aiAct,
    blob.euResult,
    blob.result,
  ]
    .map((value) => String(asObject(value).complianceKeySchemaVersion || '').trim())
    .filter(Boolean);
  declaredComplianceSchemas.forEach((schemaVersion) => {
    if (schemaVersion !== EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION) {
      errors.push(`Unsupported EU AI Act compliance key schema: ${schemaVersion}.`);
    }
  });
  if (new Set(declaredComplianceSchemas).size > 1) {
    errors.push('Conflicting EU AI Act compliance key schema declarations.');
  }
  const declaredAttestationSchemas = [
    blob,
    blob.aiact,
    blob.euAiAct,
    blob.aiAct,
    blob.euResult,
    blob.result,
  ]
    .flatMap((value) => [
      String(asObject(value).complianceAttestationSchemaVersion || '').trim(),
      String(asObject(value).euComplianceAttestationSchemaVersion || '').trim(),
    ])
    .filter(Boolean);
  declaredAttestationSchemas.forEach((schemaVersion) => {
    if (schemaVersion !== EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION) {
      errors.push(`Unsupported EU AI Act compliance attestation schema: ${schemaVersion}.`);
    }
  });
  if (new Set(declaredAttestationSchemas).size > 1) {
    errors.push('Conflicting EU AI Act compliance attestation schema declarations.');
  }
  if (hasComplianceAttestations && !attestationSnapshot.schemaVersion) {
    errors.push('EU AI Act compliance attestations require an explicit schema declaration.');
  }
  if (attestationSnapshot.invalidEntryCount > 0) {
    warnings.push(
      `${attestationSnapshot.invalidEntryCount} invalid EU AI Act compliance attestation entr${
        attestationSnapshot.invalidEntryCount === 1 ? 'y was' : 'ies were'
      } dropped; affected checks require review.`,
    );
  }
  const unattachedAttestationCount =
    Object.keys(attestationSnapshot.attestations).length -
    Object.keys(complianceCheckAttestations).length;
  if (unattachedAttestationCount > 0) {
    warnings.push(
      `${unattachedAttestationCount} EU AI Act compliance attestation entr${
        unattachedAttestationCount === 1 ? 'y was' : 'ies were'
      } dropped because the referenced control is not checked.`,
    );
  }
  const fria = readImportedFria(blob);
  const hasFria = hasImportedFria(blob);
  const hasPayload =
    Boolean(runtimePayload) ||
    hasKeys(fallback) ||
    hasComplianceChecks ||
    hasComplianceOrphans ||
    hasComplianceEvidence ||
    hasFria;
  const auditOnly = !hasPayload && hasAiActMeasureAuditProjection(blob);
  const sizePolicy = evaluateModuleStateJsonSize({
    payload: data,
    importedStateMaxBytes: EU_AI_ACT_IMPORTED_STATE_MAX_BYTES,
    importedSlices: [
      {
        runtimePayload,
        complianceChecks,
        complianceCheckOrphans: migratedCompliance.orphans,
        complianceEvidence,
        complianceCheckAttestations,
        fria,
      },
      {
        fallback,
        complianceChecks,
        complianceCheckOrphans: migratedCompliance.orphans,
        complianceEvidence,
        complianceCheckAttestations,
        fria,
      },
    ],
  });
  if (sizePolicy.totalExceeded) {
    errors.push(
      tr('toast.euAiActImportFileTotalTooLarge', 'File too large (safe total maximum: 32 MB).'),
    );
  } else if (sizePolicy.importedStateExceeded) {
    errors.push(
      tr(
        'toast.euAiActImportStateTooLarge',
        'Imported EU AI Act state exceeds the maximum size (10 MB).',
      ),
    );
  }

  if (!hasPayload && !auditOnly && required) {
    errors.push(
      tr('toast.euAiActImportNoState', 'The file does not contain EU AI Act assessment data.'),
    );
  } else if (!hasPayload) {
    warnings.push(
      auditOnly
        ? 'The measures projection is audit-only; no EU AI Act state was restored.'
        : 'No EU AI Act state payload present.',
    );
  }

  return {
    valid: errors.length === 0 && (hasPayload || auditOnly || !required),
    errors,
    warnings,
    hasPayload,
    runtimePayload,
    fallback,
    complianceChecks,
    hasComplianceChecks,
    hasComplianceOrphans,
    complianceKeySchemaVersion: migratedCompliance.schemaVersion,
    complianceCheckOrphans: migratedCompliance.orphans,
    complianceCheckMigration: migratedCompliance.migration,
    complianceEvidence,
    hasComplianceEvidence,
    complianceCheckAttestations,
    complianceAttestationSchemaVersion: hasComplianceAttestations
      ? EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      : '',
    hasComplianceAttestations,
    fria,
    hasFria,
    exportType,
    auditOnly,
    sizePolicy,
  };
}

/** Code of a refused restore: the EU AI Act state of the document contradicts itself. */
export const EU_AI_ACT_STATE_UNREADABLE = 'eu-ai-act-state-unreadable';

function restoreAiActFromImportBlob(data, options = {}) {
  const blob = asObject(data);
  const validation = validateEuAiActImportPayload(blob, options);
  if (!validation.valid) {
    const err = new Error(validation.errors[0] || 'Invalid EU AI Act import payload');
    err.validation = validation;
    throw err;
  }
  if (!validation.hasPayload) {
    return {
      restored: false,
      skipped: true,
      auditOnly: validation.auditOnly === true,
      warnings: validation.warnings,
    };
  }

  const runtimePayload = validation.runtimePayload;
  let restored = null;

  if (runtimePayload) {
    try {
      restored = restoreModernAiActRuntime(runtimePayload);
    } catch (err) {
      console.warn('[RKF] EU AI Act runtime restore failed:', err);
      throw err;
    }
  }

  const fallback = validation.fallback;

  const complianceChecks = validation.complianceChecks;
  const hasComplianceState = validation.hasComplianceChecks || validation.hasComplianceOrphans;
  if (hasComplianceState) {
    setEuAiActComplianceChecks(complianceChecks, {
      schemaVersion: validation.complianceKeySchemaVersion,
      orphans: validation.complianceCheckOrphans,
      replaceOrphans: true,
      attestations: validation.hasComplianceAttestations
        ? validation.complianceCheckAttestations
        : {},
    });
  }
  const complianceEvidence = validation.complianceEvidence;
  if (validation.hasComplianceEvidence) {
    setEuAiActComplianceEvidence(complianceEvidence);
  }
  if (validation.hasFria) {
    resetState('fria');
    setState('fria', validation.fria);
  }

  return {
    restored: true,
    state: {
      ...(restored || fallback),
      ...(hasComplianceState
        ? {
            complianceChecks,
            complianceKeySchemaVersion: validation.complianceKeySchemaVersion,
            complianceCheckOrphans: validation.complianceCheckOrphans,
            complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
            complianceCheckAttestations: validation.hasComplianceAttestations
              ? validation.complianceCheckAttestations
              : {},
          }
        : {}),
      ...(validation.hasComplianceEvidence ? { complianceEvidence } : {}),
      ...(validation.hasFria ? { fria: validation.fria } : {}),
    },
    exportType: validation.exportType || '',
    warnings: validation.warnings,
  };
}

export function restoreEuAiActImportPayload(data, options = {}) {
  return restoreAiActFromImportBlob(data, options);
}

function requestEuAiActUiRefreshAfterImport() {
  if (typeof document === 'undefined') return;
  try {
    document.dispatchEvent(
      new CustomEvent('rkf:step5:render-modern', {
        detail: { source: 'eu-ai-act-import' },
      }),
    );
  } catch (_) {
    try {
      document.dispatchEvent(new Event('rkf:step5:render-modern'));
    } catch {
      /* ignored */
    }
  }
}

function persistEuAiActImportNow(reason = 'eu-ai-act-import') {
  void flushAnalysisAutosaveNow(reason).catch((err) => {
    console.warn('[RKF] EU AI Act import autosave failed:', err);
  });
}

function assertRestorableAiActState(blob) {
  const validation = validateEuAiActImportPayload(blob, { required: false });
  if (validation.valid) return;
  throw Object.assign(new Error(validation.errors[0] || 'Invalid EU AI Act import payload'), {
    code: EU_AI_ACT_STATE_UNREADABLE,
    validation,
  });
}

function restoreAnalysisState(data, { allowPersistedGdprFallback = false, persist = true } = {}) {
  // Import/restore replaces the complete working state. A pre-import dirty
  // batch must never write the displaced assessment after this boundary.
  autosaveCoordinator.cancel();
  muteAutosaveRequestsUntilNextMicrotask();
  const blob = asObject(data);
  // Checked before anything is replaced: a contradictory EU AI Act state stops the restore and
  // leaves the runtime as it is, instead of clearing the check and going on without it.
  assertRestorableAiActState(blob);
  // Only the snapshot-rehydrate callers may opt into this fallback: by then
  // the atomic project swap has already installed the TARGET assessment's
  // GDPR compatibility cell. Generic JSON imports deliberately leave it disabled so
  // a previous assessment's process-global compatibility alias cannot leak
  // into an imported blob that omits GDPR.
  const persistedTargetGdpr =
    blob.gdpr || !allowPersistedGdprFallback
      ? null
      : readGdprRuntimeState({
          includeModernState: false,
          persistedWarnMessage: '[RKF] Persisted target GDPR state read failed:',
        });
  const threatProfileState = normalizedThreatProfileLabFromBlob(blob);
  if (hasKeys(threatProfileState)) blob.threatProfileState = threatProfileState;
  const restoredCatalog = restoreThreatCatalogFromBlob(blob, threatProfileState, { persist });
  // A missing/compact default-catalog pointer in a persisted profile must not replace
  // the explicit catalogue just restored from this same assessment. A snapshot
  // can carry both. The explicit detached basis has already crossed
  // the provenance/validation boundary above; keep it (including its external
  // evidence marker) when the profile runtime reapplies the selected view.
  // Without this reconciliation the next flush would drop both catalogue
  // fields and promote the bundled default to the restored authority.
  if (restoredCatalog && (blob.threatCatalog || blob.baseCatalog)) {
    threatProfileState.sourceCatalog = clone(restoredCatalog);
  }
  runtime.versioning = asObject(blob.versioning);
  if (!runtime.versioning.history) runtime.versioning.history = [];
  if (!runtime.versioning.major) runtime.versioning.major = 1;
  if (runtime.versioning.minor == null) runtime.versioning.minor = 0;
  runtime.customThreats = asArray(blob.customThreats);
  runtime.catalogVersions = asArray(blob.catalogVersions);
  runtime.massnTrack = asArray(blob.massnTrack);
  runtime.measures = restoreMeasuresFromBlob(blob);
  runtime.customIdCounter = Math.max(
    positiveInteger(blob.customIdCounter) || 101,
    nextCustomThreatCounterFrom(runtime.customThreats),
  );
  runtime.massnIdCounter = Math.max(
    positiveInteger(blob.massnIdCounter) || 1,
    nextTrackedMitigationCounterFrom(runtime.massnTrack),
  );

  const system = asObject(blob.system);
  const savedProject = asObject(blob.project);
  const contextEnabled = isContextModulesLabEnabled();
  const contextModules = contextEnabled ? asObject(savedProject.contextModules) : {};
  const systemTypes = restoredSystemTypes(system, savedProject, threatProfileState);
  const userGroup = normalizeUserGroup(
    readProjectField(system, savedProject, 'users', 'userGroup'),
  );
  // system.* stays leading; project.* is only the fallback when system.* is
  // empty (see readProjectField).
  const restoredName = readProjectField(system, savedProject, 'name');
  const restoredDesc = readProjectField(system, savedProject, 'desc', 'description');
  const restoredOwner = readProjectField(system, savedProject, 'owner');
  const restoredPhase = readProjectField(system, savedProject, 'phase', 'deploymentPhase');
  const restoredAppId = readProjectField(system, savedProject, 'appId');
  const restoredGrcId = readProjectField(system, savedProject, 'grcId', 'grcRefId');
  writeProjectToDom(
    {
      ...system,
      name: restoredName,
      desc: restoredDesc,
      owner: restoredOwner,
      phase: restoredPhase,
      appId: restoredAppId,
      grcId: restoredGrcId,
      users: userGroup,
      systemTypes,
      ...(contextEnabled ? { contextModules } : {}),
    },
    asObject(blob.iso),
  );
  // A restored assessment replaces the active project. `setState` deliberately
  // deep-merges normal UI updates, so reset imported slices first to prevent
  // absent fields from retaining demo/previous-project data.
  for (const slice of [
    'project',
    'threats',
    'summary',
    'compare',
    'aiact',
    'gdpr',
    'aiLifecycle',
    'evidence',
    'fria',
  ]) {
    resetState(slice);
  }
  // An assessment restore has replacement, not merge, semantics. In
  // particular, an assessment with no EU-AI-Act/GDPR work must actively clear
  // the previous assessment's module singletons; otherwise the next flush can
  // serialize A's classification or answers into B. The restore below then
  // installs only target-owned data.
  restartModernAiActRuntime();
  resetModernGdprRuntime({
    source: 'analysis-state-adapter:assessment-replacement',
    clearPersisted: true,
    persist,
    render: false,
  });
  setState('project', {
    ...toFlatSystemData(readSystemData()),
    name: restoredName,
    description: restoredDesc,
    owner: restoredOwner,
    deploymentPhase: restoredPhase,
    userGroup,
    systemTypes,
    appId: restoredAppId,
    grcRefId: restoredGrcId,
    ...(contextEnabled ? { contextModules } : {}),
    // The governance snapshot (ownership inherited from the inventory) has no
    // `system.*` counterpart and lives only under `blob.project.governance`.
    ...(savedProject.governance ? { governance: savedProject.governance } : {}),
    // Guided system profile (step 1): lives only under `blob.project`; the
    // flat system type, user group and phase above are derived from it.
    ...(sanitizeStoredSystemProfile(savedProject[SYSTEM_PROFILE_STATE_KEY])
      ? {
          [SYSTEM_PROFILE_STATE_KEY]: sanitizeStoredSystemProfile(
            savedProject[SYSTEM_PROFILE_STATE_KEY],
          ),
        }
      : {}),
    ...asObject(blob.iso),
    // Stable assessment identity: kept from the restored state, minted
    // once for a state without one.
    assessmentUid: keepOrCreateAssessmentUid(savedProject.assessmentUid),
  });
  // Normalize on load, so the summary and every export see canonical
  // entries (sealed block, null axes) even when the assessment view is never
  // visited. Replacement semantics: the restored slice is the target's own.
  replaceState('threats', normalizeThreatsSlice(asObject(blob.assessments)));
  // Derived summary is intentionally empty in the project file contract
  // and will be recalculated from the restored inputs.
  setState('summary', asObject(blob.summary));
  setState('compare', persistableCompareSlice(blob.compare));
  setState('aiLifecycle', asObject(blob.aiLifecycle));
  if (blob.evidence) setState('evidence', asObject(blob.evidence));
  if (blob.fria) setState('fria', normalizeFriaSlice(blob.fria));
  const targetGdpr = blob.gdpr || persistedTargetGdpr;
  if (targetGdpr) {
    const gdprState = normalizeGdprState(asObject(targetGdpr));
    restoreModernGdprRuntime(gdprState, {
      source: 'analysis-state-adapter:import',
      persist,
    });
  }
  restoreAiActFromImportBlob(blob, { required: false });
  requestEuAiActUiRefreshAfterImport();
  updateVersionUi('');
  restoreThreatProfileLabRuntime(threatProfileState);
  // The store holds the migrated threats slice, but the
  // restored blob is persisted raw on purpose (autosave, portfolio snapshot and
  // the combined import below). Originals stay unchanged; every later load
  // runs through this function again and migrates deterministically, because
  // normalizeThreatsSlice is idempotent. The next flush persists the store state.
  // The raw blob keeps its content; only the reader envelope is stamped, so a
  // restored cell with `null` axes never reaches a pre-2.0 reader unguarded.
  const repairedBlob = stampAssessmentStateReaderEnvelope(
    repairAutosaveCatalogBasis(blob, restoredCatalog),
  );
  // One document commit for the restored raw blob and its GDPR mirror. A
  // refusal is shown and keeps the cells unsaved (lifecycle); the restored
  // runtime is saved again by the coordinator. While the stored state is
  // protected the restored runtime stays unsaved as well (leave prompt,
  // journal) until the release.
  if (persist && !autosaveReplacementRefused('analysis-state-restore')) {
    void submitWorkingCells(buildWorkingCommitCells(repairedBlob), {
      source: 'analysis-state-restore',
    }).then((result) => {
      if (result?.ok !== true) autoSaveToLocal('submit-failed');
    });
  } else if (persist) {
    autoSaveToLocal('restore-protected');
  }
  refreshThreatUiAfterReset();
  return repairedBlob;
}

function assertCombinedRiskModelCompatibility(data) {
  const incomingId = typeof data?.riskModel?.id === 'string' ? data.riskModel.id.trim() : '';
  const incomingSchema =
    typeof data?.riskModel?.schemaVersion === 'string' ? data.riskModel.schemaVersion.trim() : '';
  const incomingHash =
    typeof data?.riskModel?.canonicalHash === 'string' ? data.riskModel.canonicalHash.trim() : '';
  const active = getActiveRiskModel();
  if (incomingId && incomingId !== active.id) {
    throw new Error(
      `Combined assessment requires risk model '${incomingId}', active is '${active.id}'.`,
    );
  }
  if (incomingSchema && incomingSchema !== active.schemaVersion) {
    throw new Error(
      `Combined assessment requires risk-model schema '${incomingSchema}', active is '${active.schemaVersion}'.`,
    );
  }
  const profile = data?.customizationProfile;
  if (
    (incomingId || incomingSchema || incomingHash || profile) &&
    !riskModelStampMatches(data?.riskModel, active)
  ) {
    throw new Error('Combined assessment risk-model descriptor does not match the active model.');
  }
  if (!profile) return;
  const runtime = globalThis.__rkfCustomizationRuntime;
  const current = runtime?.status?.();
  if (
    !current?.ok ||
    current.fingerprint !== profile.provenance?.fingerprint
  ) {
    throw new Error('Combined assessment customization dependency was not prepared.');
  }
}

function combinedHasGenericRiskModelValues(data) {
  const assessments =
    data?.assessments && typeof data.assessments === 'object' ? data.assessments : {};
  return Object.values(assessments).some((entry) =>
    ['shared', 'inherent', 'residual'].some(
      (bucket) =>
        entry?.modelValues?.[bucket] &&
        typeof entry.modelValues[bucket] === 'object' &&
        // Explicit `null` keys (cleared axes) are no generic-model values.
        Object.values(entry.modelValues[bucket]).some(
          (value) => typeof value === 'number' && Number.isFinite(value),
        ),
    ),
  );
}

/**
 * Verify and install the exact combined-file profile before any score is read.
 * The synchronous restore below then checks both fingerprint and model stamp.
 */
export async function prepareCombinedAssessmentCustomization(data) {
  // This function may install a different project profile. Validate the whole
  // envelope before that first write so a malformed file cannot alter the
  // current session and only fail later in restoreCombinedAssessmentPayload().
  const validation = validateCombinedAssessmentPayload(data, { allowUntyped: true });
  if (!validation.valid) {
    const error = new Error(validation.errors[0] || 'Invalid combined assessment import payload');
    error.validation = validation;
    throw error;
  }
  const profile = data?.customizationProfile || null;

  // Resolve the target model without mutating the active singleton. This
  // rejects a missing/wrong profile dependency before prepareCombinedImport()
  // can replace the current project profile.
  const { riskModelForProfile, riskModelForProfileStamp } =
    await import('../data/risk-model/runtime-presets.js');
  const currentTargetModel = riskModelForProfile(profile);
  const undeclaredDefaultModel =
    validation.untyped &&
    !profile &&
    data?.riskModel == null &&
    currentTargetModel.id === 'riskfant-default' &&
    !combinedHasGenericRiskModelValues(data);
  if (!undeclaredDefaultModel) {
    try {
      riskModelForProfileStamp(profile, data?.riskModel);
    } catch (error) {
      throw Object.assign(
        new Error('Combined assessment risk model does not match its profile dependency.'),
        { reason: error?.code || 'risk-model-stamp-mismatch', cause: error },
      );
    }
  }
  const runtime = globalThis.__rkfCustomizationRuntime;
  if (!runtime?.prepareCombinedImport) {
    throw new Error('Assessment customization runtime is unavailable.');
  }
  const prepared = await runtime.prepareCombinedImport(profile, {
    snapshot: {
      [ASSESSMENT_AUTOSAVE_KEY]: JSON.stringify(data),
    },
  });
  assertCombinedRiskModelCompatibility(data);
  return prepared;
}

/**
 * IndexedDB working window: restore the previous autosave, GDPR and profile
 * cells as one document commit of only the cells whose confirmed value
 * differs (compared when the commit runs). A refused import commit changed
 * nothing, so nothing is written and the rollback is complete.
 */
async function restorePreviousWorkingCells(previous) {
  const cells = [
    [AUTOSAVE_KEY, previous.autosaveRaw],
    [GDPR_STORAGE_KEY, previous.gdprRaw],
    [KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, previous.profileRaw],
  ].map(([key, raw]) => ({ key, value: raw == null ? null : String(raw) }));
  const result = await commitWorkingDocument(cells, { onlyChanged: true });
  return result?.ok === true
    ? { ok: true, unchanged: result.unchanged === true }
    : { ok: false, result };
}

async function rollbackCombinedAssessmentImport(previous) {
  const result = {
    runtime: false,
    autosave: false,
    gdpr: false,
    profile: false,
    portfolio: false,
  };
  const errors = [];
  try {
    await prepareCombinedAssessmentCustomization(previous.blob);
    restoreAnalysisState(previous.blob, { persist: false });
    result.runtime = true;
  } catch (error) {
    errors.push({ step: 'runtime', error });
  }
  const restored = await restorePreviousWorkingCells(previous);
  result.autosave = result.gdpr = result.profile = restored.ok;
  if (!restored.ok) errors.push({ step: 'storage', error: restored.result });
  try {
    const portfolio = await syncActivePortfolioSnapshot(
      'combined-assessment-import-rollback',
      previous.blob,
    );
    result.portfolio = portfolio?.ok !== false;
    if (!result.portfolio) errors.push({ step: 'portfolio', error: portfolio });
  } catch (error) {
    errors.push({ step: 'portfolio', error });
  }
  const ok = Object.values(result).every(Boolean);
  return { ok, result, errors };
}

/**
 * Replace the active assessment from a combined JSON file as one recoverable
 * transaction. The previous assessment is flushed before the first mutation;
 * target profile, runtime state, autosave and portfolio snapshot must all
 * commit, otherwise the exact prior storage cells and runtime are restored.
 */
export async function importCombinedAssessmentPayloadTransactional(data) {
  const validation = validateCombinedAssessmentPayload(data, { allowUntyped: true });
  if (!validation.valid) {
    const primary = validation.issues?.find((issue) => issue.code === validation.primaryCode);
    const error = new Error(
      primary?.message || validation.errors[0] || 'Invalid combined assessment import payload',
    );
    error.validation = validation;
    // Typed import code: the UI names the cause instead of "invalid JSON".
    error.code = validation.primaryCode || IMPORT_ERROR_CODES.SCHEMA_INVALID;
    error.reason = 'combined-import-invalid';
    throw error;
  }

  const flushed = await flushAnalysisAutosaveNow('combined-assessment-import-baseline');
  if (!flushed?.ok) {
    throw Object.assign(new Error('Current assessment could not be saved before import.'), {
      reason: 'combined-import-baseline-save-failed',
      flush: flushed,
    });
  }
  // Nothing is replaced without the checkpoint of the current state.
  const checkpoint = await checkpointBeforeReplace('import');
  if (checkpoint?.ok !== true) throw checkpointRefusedError(checkpoint);
  const autosaveRaw = readStorageItem(AUTOSAVE_KEY);
  let previousBlob;
  try {
    previousBlob = autosaveRaw ? JSON.parse(autosaveRaw) : buildAutosaveBlob();
  } catch (error) {
    throw Object.assign(new Error('Current assessment baseline is invalid.'), {
      reason: 'combined-import-baseline-invalid',
      cause: error,
    });
  }
  const previous = {
    blob: previousBlob,
    autosaveRaw,
    gdprRaw: readStorageItem(GDPR_STORAGE_KEY),
    profileRaw: readStorageItem(KEY_ASSESSMENT_CUSTOMIZATION_PROFILE),
  };

  try {
    await prepareCombinedAssessmentCustomization(data);
    // Raw blob persisted on purpose (see restoreAnalysisState): the store holds
    // the migrated slice, the next load migrates the raw assessments again.
    const repairedBlob = restoreAnalysisState(data, { persist: false });
    if (autosaveReplacementRefused('combined-import')) {
      throw Object.assign(new Error('The stored assessment is protected until it was copied.'), {
        reason: 'combined-import-autosave-protected',
      });
    }
    const committed = await commitWorkingDocument(buildWorkingCommitCells(repairedBlob));
    if (committed?.ok !== true) {
      throw Object.assign(new Error('Imported assessment could not be saved.'), {
        reason: 'combined-import-autosave-write-failed',
        commit: committed,
      });
    }

    const portfolio = await syncActivePortfolioSnapshot('combined-assessment-import', repairedBlob);
    if (portfolio?.ok === false) {
      throw Object.assign(new Error('Imported portfolio snapshot could not be written.'), {
        reason: 'combined-import-portfolio-write-failed',
        portfolio,
      });
    }
    dispatchLocalSaveCompleted(repairedBlob);
    const backupStatusClearing = clearProjectBackupStatus();
    const backupStatusReset =
      typeof backupStatusClearing?.then === 'function'
        ? await backupStatusClearing
        : backupStatusClearing;
    if (!backupStatusReset.ok) {
      console.warn(
        '[RKF] Combined assessment import succeeded, but old project-file backup metadata could not be invalidated persistently.',
      );
    }
    return { ok: true, blob: repairedBlob, portfolio };
  } catch (cause) {
    const rollback = await rollbackCombinedAssessmentImport(previous);
    if (!rollback.ok) {
      const backupStatusClearing = clearProjectBackupStatus();
      const backupStatusReset =
        typeof backupStatusClearing?.then === 'function'
          ? await backupStatusClearing
          : backupStatusClearing;
      if (!backupStatusReset.ok) {
        console.warn(
          '[RKF] Combined assessment import rollback failed and old project-file backup metadata could not be invalidated persistently.',
        );
      }
    }
    const reason = rollback.ok
      ? 'combined-import-persistence-failed'
      : 'combined-import-rollback-failed';
    throw Object.assign(
      new Error(
        rollback.ok
          ? 'Import was not saved; the previous assessment was restored.'
          : 'Import failed and the previous assessment could not be fully restored.',
      ),
      { reason, cause, rollback, dataPreserved: rollback.ok },
    );
  }
}

export function restoreCombinedAssessmentPayload(data, options = {}) {
  const validation = validateCombinedAssessmentPayload(data, { allowUntyped: true });
  if (!validation.valid) {
    const err = new Error(validation.errors[0] || 'Invalid combined assessment import payload');
    err.validation = validation;
    throw err;
  }
  assertCombinedRiskModelCompatibility(data);
  // persist: false installs the payload into the runtime only and writes nothing to storage: the
  // new interface installs the session view of its document for reports, whose evaluations
  // made with a session-only catalog must never replace the stored ones.
  const persist = options?.persist !== false;
  // IndexedDB working window: the restore waits for the checkpoint and does
  // not run without it (a rollback restores the previous state and skips it).
  return restoreCombinedAssessmentPayloadToStore(data, { ...options, persist });
}

async function restoreCombinedAssessmentPayloadToStore(
  data,
  { checkpoint = true, persist = true } = {},
) {
  if (checkpoint) {
    const result = await checkpointBeforeReplace('import');
    if (result?.ok !== true) throw checkpointRefusedError(result);
  }
  restoreAnalysisState(data, { persist });
}

/**
 * Rehydrates the live modular runtime from the autosave slot that a portfolio
 * snapshot has just restored. This is the file:// equivalent of a fresh boot.
 * An empty project is reset without creating a cross-project GDPR backup or a
 * misleading "new analysis" notification.
 */
export async function restoreAnalysisRuntimeFromCurrentAutosave() {
  const raw = readStorageItem(AUTOSAVE_KEY);
  const customizationRuntime = globalThis.__rkfCustomizationRuntime;
  if (!customizationRuntime?.rehydrateCurrentAssessmentSnapshot) {
    throw new Error('Assessment customization runtime is unavailable for snapshot rehydration.');
  }
  await customizationRuntime.rehydrateCurrentAssessmentSnapshot();
  if (!raw) {
    return performNewAnalysis({
      resetCatalog: true,
      createBackup: false,
      announce: false,
      persistInitialState: false,
    });
  }

  const data = JSON.parse(raw);
  restoreAnalysisState(data, { allowPersistedGdprFallback: true });
  return { ok: true, empty: false };
}

/**
 * A file exported under the portfolio restart lock may mix
 * two assessments: the user confirms before it replaces the open one.
 * Resolves true when the import may continue.
 */
function confirmRestartLockRuntimeImport(data) {
  if (!isRestartLockRuntimeExport(data)) return Promise.resolve(true);
  return new Promise((resolve) => {
    rkfConfirm({
      title: tr('toast.analysisImportRestartLockTitle', 'Check file before import'),
      body: tr(
        'toast.analysisImportRestartLockBody',
        'This file was exported before a restart after a failed switch between two assessments. It may contain entries from both assessments. Import it only if you have checked its content.',
      ),
      icon: 'warn',
      confirmLabel: tr('toast.analysisImportRestartLockConfirm', 'Import anyway'),
      cancelLabel: tr('toast.modalCancel', 'Cancel'),
      confirmClass: 'danger',
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/** Lane of the replace confirmation: only the IndexedDB working window sets a restore point. */
function combinedImportRecoveryMode() {
  return 'checkpoint';
}

function importSideDescriptor(blob, fileName = '') {
  const data = asObject(blob);
  const system = { ...asObject(data.project), ...asObject(data.system) };
  return {
    name: String(system.name || '').trim(),
    version: String(data.docVersion || '').trim(),
    exportedAt: String(data.exportDate || data.exportedAt || '').trim(),
    ...(fileName ? { fileName } : {}),
  };
}

function resetImportInput(event) {
  try {
    event.target.value = '';
  } catch {
    /* tolerated */
  }
}

/**
 * Toast text of a failed combined import. Persistence, recovery and module
 * refusals keep their established messages; every other failure is named by
 * its typed code. `toast.analysisImportInvalidJson` is used ONLY for a file
 * that is not JSON (a newer version is not "invalid JSON").
 */
function analysisImportFailureMessage(code, params) {
  switch (code) {
    case IMPORT_ERROR_CODES.PERSISTENCE_FAILED:
      return tr(
        'toast.analysisImportNotSaved',
        'Import was not saved. The existing assessment remains active. Check the available local storage and try again.',
      );
    case IMPORT_ERROR_CODES.RECOVERY_REQUIRED:
      return tr(
        'toast.analysisImportRecoveryRequired',
        'Import failed and automatic recovery could not be confirmed. Stop editing and restore the assessment from a verified working file or recovery backup.',
      );
    case IMPORT_ERROR_CODES.NOT_JSON:
      return `${tr('toast.analysisImportInvalidJson', 'Import failed: invalid JSON')}. ${runtimeText(
        'importError.notJson.hint',
        'Select an unchanged JSON export file of the application.',
      )}`;
    default:
      return importErrorMessage(code, params, runtimeText);
  }
}

function notifyImportOutcome(
  event,
  { successKey, successFallback, failureMessage, scope, showToast = toast },
) {
  if (event.type === 'success') {
    showToast(tr(successKey, successFallback), 'success');
    return;
  }
  if (event.type === 'cancelled') {
    showToast(
      tr('importReplace.cancelled', 'Import cancelled. The open assessment remains unchanged.'),
      'info',
    );
    return;
  }
  if (event.type === 'backup-failed') {
    showToast(
      tr(
        'importReplace.backupFailed',
        'The backup could not be created. Nothing was imported; the open assessment remains unchanged.',
      ),
      'error',
      0,
    );
    return;
  }
  console.error(`[RKF] ${scope} import failed (${event.code}):`, event.detail, event.error || '');
  showToast(failureMessage(event.code, event.params), 'error', 0);
}

/**
 * Validation of the combined import before any dialog. A failing file never
 * reaches the replace confirmation.
 */
function validateCombinedImportBeforeConfirm(data) {
  const validation = validateCombinedAssessmentPayload(data, { allowUntyped: true });
  if (!validation.valid) return validation;

  return { ok: true };
}

/**
 * @param {Event} event change event of the file input
 * @param {{ confirmReplace?: Function, notifyToast?: Function }} [deps] test seams
 */
export async function handleAnalysisImportEvent(event, deps = {}) {
  const file = event?.target?.files?.[0];
  if (!file) return undefined;
  const showToast = typeof deps.notifyToast === 'function' ? deps.notifyToast : toast;
  const confirmReplacement =
    typeof deps.confirmReplace === 'function' ? deps.confirmReplace : confirmAssessmentReplacement;
  try {
    return await runGuardedReplaceImport({
      file,
      maxBytes: COMBINED_ASSESSMENT_IMPORT_MAX_BYTES,
      validate: validateCombinedImportBeforeConfirm,
      // A restart-lock export may mix two assessments: that warning comes first.
      preConfirm: (_prepared, data) => confirmRestartLockRuntimeImport(data),
      hasCurrentContent: () => assessmentHasUserContent(buildAutosaveBlob()),
      describeIncoming: (_prepared, data) => importSideDescriptor(data, file.name),
      confirmReplace: ({ incoming }) =>
        confirmReplacement({
          scope: 'assessment',
          current: importSideDescriptor(buildAutosaveBlob()),
          incoming,
          recoveryMode: combinedImportRecoveryMode(),
          backupAvailable: assessmentBackupAvailable(),
        }),
      backup: backupOpenAssessmentBeforeImport,
      commit: (_prepared, data) => importCombinedAssessmentPayloadTransactional(data),
      notify: (outcome) =>
        notifyImportOutcome(outcome, {
          successKey: 'toast.analysisImported',
          successFallback: 'Analysis imported',
          failureMessage: analysisImportFailureMessage,
          scope: 'Analysis',
          showToast,
        }),
    });
  } catch (error) {
    // Safety net: the guarded flow reports its own failures.
    const classified = classifyImportFailure(error);
    console.error('[RKF] Analysis import failed:', error);
    showToast(analysisImportFailureMessage(classified.code, classified.params), 'error', 0);
    return { ok: false, code: classified.code };
  } finally {
    resetImportInput(event);
  }
}

/**
 * Typed failure of an EU AI Act import file. The validator keeps its texts
 * for the console; the toast names the cause (wrong file, newer version,
 * too large, structure) with a hint instead of a raw English message.
 */
/** File kinds that are never an EU AI Act import source (own import paths). */
const EU_AI_ACT_FOREIGN_FILE_KINDS = new Set([
  APP_FILE_KINDS.RKF_PROJECT,
  APP_FILE_KINDS.PORTFOLIO_EXPORT,
  APP_FILE_KINDS.ASSESSMENT_PACKAGE,
  APP_FILE_KINDS.GDPR_STATE,
  APP_FILE_KINDS.THREAT_CATALOG,
  APP_FILE_KINDS.RECOVERY_BACKUP,
  APP_FILE_KINDS.SBOM,
  APP_FILE_KINDS.VEX,
]);

/**
 * Checks that run BEFORE the EU AI Act validator: wrong file kind and a
 * newer file version. A newer file whose content happens to validate must
 * not be imported silently.
 * @returns {{code:string, params:object}|null}
 */
function preflightEuAiActImport(value) {
  const kind = detectAppFileKind(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  const exportType = readImportExportType(value);
  if (
    (exportType && !EU_AI_ACT_ALLOWED_IMPORT_TYPES.has(exportType)) ||
    EU_AI_ACT_FOREIGN_FILE_KINDS.has(kind)
  ) {
    return { code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  const future =
    exportType === EU_AI_ACT_STATE_EXPORT_TYPE
      ? detectFutureVersion(value, { supportedSchema: EU_AI_ACT_STATE_SCHEMA_VERSION })
      : detectFutureVersion(value, {
          supportedSchema: COMBINED_ASSESSMENT_SCHEMA_VERSION,
          supportedReader: COMBINED_ASSESSMENT_MIN_READER_VERSION,
        });
  if (future.future) {
    return {
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: future.minReaderVersion || future.schemaVersion },
    };
  }
  return null;
}

function classifyEuAiActImport(value, validation) {
  const kind = detectAppFileKind(value);
  const preflight = preflightEuAiActImport(value);
  if (preflight) return preflight;
  if (validation?.sizePolicy?.totalExceeded || validation?.sizePolicy?.importedStateExceeded) {
    return { code: IMPORT_ERROR_CODES.TOO_LARGE, params: { maxMb: '32' } };
  }
  if (
    validation &&
    validation.hasPayload === false &&
    kind !== APP_FILE_KINDS.COMBINED &&
    kind !== APP_FILE_KINDS.EU_AI_ACT_STATE &&
    kind !== APP_FILE_KINDS.UNKNOWN
  ) {
    return { code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  return { code: IMPORT_ERROR_CODES.SCHEMA_INVALID, params: {} };
}

function euAiActImportFailureMessage(code, params) {
  return importErrorMessage(code, params, runtimeText, {
    prefix: tr('toast.euAiActImportFailed', 'EU AI Act import failed'),
  });
}

/**
 * @param {Event} event change event of the file input
 * @param {{ confirmReplace?: Function, notifyToast?: Function }} [deps] test seams
 */
export async function handleEuAiActImportEvent(event, deps = {}) {
  const file = event?.target?.files?.[0];
  if (!file) return undefined;
  const showToast = typeof deps.notifyToast === 'function' ? deps.notifyToast : toast;
  const confirmReplacement =
    typeof deps.confirmReplace === 'function' ? deps.confirmReplace : confirmAssessmentReplacement;
  if (!fileLooksJson(file)) {
    showToast(
      `${tr('toast.euAiActImportFailed', 'EU AI Act import failed')}: ${tr(
        'toast.euAiActImportInvalidFile',
        'Please choose a .json file.',
      )}`,
      'error',
    );
    resetImportInput(event);
    return undefined;
  }
  try {
    return await runGuardedReplaceImport({
      file,
      maxBytes: MODULE_STATE_JSON_TOTAL_MAX_BYTES,
      validate: (data) => {
        const preflight = preflightEuAiActImport(data);
        if (preflight) {
          return {
            ok: false,
            code: preflight.code,
            params: preflight.params,
            detail: 'EU AI Act import preflight failed.',
          };
        }
        const validation = validateEuAiActImportPayload(asObject(data), { required: true });
        if (validation.valid && Array.isArray(data) === false && data && typeof data === 'object') {
          return { ok: true };
        }
        const classified = classifyEuAiActImport(data, validation);
        return {
          ok: false,
          code: classified.code,
          params: classified.params,
          detail: validation.errors?.[0] || '',
        };
      },
      hasCurrentContent: () => {
        const slices = assessmentContentSlices(buildAutosaveBlob());
        return slices.euAiAct || slices.fria;
      },
      describeIncoming: (_prepared, data) => importSideDescriptor(data, file.name),
      confirmReplace: ({ incoming }) =>
        confirmReplacement({
          scope: 'euAiAct',
          current: importSideDescriptor(buildAutosaveBlob()),
          incoming,
          recoveryMode: 'manual',
          backupAvailable: assessmentBackupAvailable(),
        }),
      backup: backupOpenAssessmentBeforeImport,
      commit: (_prepared, data) => {
        // The confirmation promises a replacement: start from an empty EU
        // slice, so a file without answers does not keep the previous
        // answers.
        restartModernAiActRuntime();
        restoreAiActFromImportBlob(asObject(data), { required: true });
        requestEuAiActUiRefreshAfterImport();
        persistEuAiActImportNow('eu-ai-act-json-import');
        return { ok: true };
      },
      notify: (outcome) =>
        notifyImportOutcome(outcome, {
          successKey: 'toast.euAiActImported',
          successFallback: 'EU AI Act assessment imported',
          failureMessage: euAiActImportFailureMessage,
          scope: 'EU AI Act',
          showToast,
        }),
    });
  } catch (error) {
    const classified = classifyImportFailure(error);
    console.error('[RKF] EU AI Act import failed:', error);
    showToast(euAiActImportFailureMessage(classified.code, classified.params), 'error');
    return { ok: false, code: classified.code };
  } finally {
    resetImportInput(event);
  }
}

export function exportCatalogJson() {
  const catalog = getCatalog();
  const customerCatalog = projectEditableCatalog(catalog);
  downloadBlob(
    new Blob([JSON.stringify(customerCatalog, null, 2)], { type: 'application/json' }),
    buildFilename(
      exportFileLabel(null, 'threatCatalogShareable'),
      'json',
    ),
  );
  toast(
    publicJsonExportLabel('catalog', runtimeLanguage()),
    'success',
  );
}

export async function exportCombinedJson({ documentState = null } = {}) {
  try {
    await flushExportState('combined-json-export');
    const blob = await buildCombinedAssessmentPayloadForExport({}, documentState);
    downloadBlob(
      new Blob([JSON.stringify(blob, null, 2)], { type: 'application/json' }),
      buildFilename(
        exportFileLabel(null, 'fullExport'),
        'json',
        {
          system: blob.system,
        },
      ),
    );
    toast(
      publicJsonExportLabel('combined', runtimeLanguage()),
      'success',
    );
    return blob;
  } catch (error) {
    console.error('[RKF] Combined JSON export failed:', error);
    toast(
      tr('toast.combinedJsonExportFailed', 'Combined JSON export failed. No file was created.'),
      'error',
    );
    return undefined;
  }
}

/**
 * Closes the loss window: an autosave batched by the central coordinator may
 * still be pending when the tab closes or reloads; only then is it flushed at
 * once. The local autosave snapshot is written before the first `await` and
 * evaluated through a revision-bound synchronous probe status. If that first
 * write already fails, navigation is stopped in the same `beforeunload`,
 * before the coordinator can publish its asynchronous failure status.
 * Navigation with a pending snapshot also requires confirmation, because its
 * portfolio commit crosses an asynchronous boundary.
 *
 * Deliberate limit (portfolio overview mode): there `flushAnalysisAutosaveNow`
 * does not write the autosave slot but persists through the asynchronous
 * snapshot path (`syncActivePortfolioSnapshot` with a dynamic import), which is
 * not guaranteed during unload. Pending work there therefore does not count as
 * persisted and keeps the navigation guard armed.
 */
function flushAutosaveForLifecycle(reason = 'page-lifecycle') {
  if (!autosaveCoordinator.hasPendingChanges()) {
    return { pending: false, durable: true, revision: storageRecoveryRevision.currentRevision() };
  }
  const revision = storageRecoveryRevision.currentRevision();
  void flushAnalysisAutosaveNow(reason).catch((err) => {
    console.warn('[RKF] Autosave flush on unload failed:', err);
  });
  const probe = _lastSynchronousAssessmentPersistence;
  // A portfolio commit crosses an asynchronous snapshot boundary: pending
  // input is not durable and must prompt until that transaction resolves.
  return { pending: true, durable: false, revision, probe };
}

function flushAutosaveBeforeUnload(event) {
  // App-owned reload after a replaced/reset working window: the runtime is
  // stale, the persisted window authoritative (core/working-window-handoff.js).
  if (localWorkingDataResetActive || isWorkingWindowHandoffActive()) return;
  // No commit is durable before the page is gone: prompt while
  // anything is unsaved, and start the early save in case the user stays.
  const lifecycle = getAssessmentLifecycle();
  const unsafe = lifecycle
    ? lifecycle.isUnsafeToLeave()
    : autosaveCoordinator.hasPendingChanges() || _storageFailureActive;
  if (!unsafe) return;
  if (autosaveCoordinator.hasPendingChanges()) {
    void flushAnalysisAutosaveNow('before-unload').catch((err) => {
      console.warn('[RKF] Autosave flush before unload failed:', err);
    });
  }
  if (event) {
    event.preventDefault?.();
    event.returnValue = true;
  }
  return '';
}

// On the repository the IndexedDB lifecycle (persistence/assessment-
// lifecycle.js) owns pagehide and the writer release: journal first, then
// the lifecycle commit. Without an installed lifecycle (hosts and tests
// without the working store) the flush below applies.
function lifecycleOwnsRelease() {
  return Boolean(getAssessmentLifecycle());
}

function flushAutosaveOnPageHide() {
  if (isWorkingWindowHandoffActive()) return;
  if (lifecycleOwnsRelease()) return;
  flushAutosaveForLifecycle('pagehide');
}

function flushAutosaveBeforeWriterRelease() {
  if (isWorkingWindowHandoffActive()) return;
  if (lifecycleOwnsRelease()) return;
  flushAutosaveForLifecycle('single-writer-before-release');
}

/** Unsaved working state for the IndexedDB lifecycle (journal, prompt). */
function registerAsyncWorkingStateSource() {
  registerWorkingStateSource({
    hasPending: () => autosaveCoordinator.hasPendingChanges(),
    // Cells that differ from the confirmed document (journal deltas).
    captureUnsavedCells: () =>
      buildWorkingCommitCells()
        .filter((cell) => confirmedWorkingCell(cell.key) !== cell.value)
        .map((cell) => [cell.key, cell.value]),
    flush: (reason) => flushAnalysisAutosaveNow(reason),
  });
}

export function installAnalysisStateAdapter() {
  if (typeof window === 'undefined') return;
  registerAsyncWorkingStateSource();
  registerAnalysisFlushHandler(flushAnalysisAutosaveNow);
  registerAnalysisSaveRequestHandler(autoSaveToLocal);
  installAutosaveStateSubscriptions();
  // pagehide in addition to beforeunload: iOS/Safari fires beforeunload
  // unreliably (bfcache return), pagehide is the more robust signal there.
  // Both call the same idempotent flush; the stable handler reference keeps a
  // repeated install idempotent (addEventListener deduplicates listeners).
  window.addEventListener('beforeunload', flushAutosaveBeforeUnload);
  // The single-writer bootstrap emits this boundary only when `pagehide` or
  // `freeze` actually relinquishes guarded storage authority. `beforeunload`
  // remains an independent best-effort flush/prompt and never releases it.
  window.addEventListener('rkf:single-writer-before-release', flushAutosaveBeforeWriterRelease);
  // Keep the platform lifecycle listener as a fallback for hosts without the
  // single-writer bootstrap.
  window.addEventListener('pagehide', flushAutosaveOnPageHide, { capture: true });
  window.__RKF_MODERN_THREAT_RUNTIME__ = Object.freeze({
    readThreatState: readAnalysisRuntimeThreatState,
    readCustomThreats: readAnalysisRuntimeCustomThreats,
    readMassnTrack: readAnalysisRuntimeTrackedMitigations,
    writeCustomThreats: writeAnalysisRuntimeCustomThreats,
    nextCustomThreatId: nextAnalysisRuntimeCustomThreatId,
    readCatalogVersions: readAnalysisRuntimeCatalogVersions,
    writeCatalogVersions: writeAnalysisRuntimeCatalogVersions,
    writeMassnTrack: writeAnalysisRuntimeTrackedMitigations,
    nextMassnId: nextAnalysisRuntimeTrackedMitigationId,
  });

  window.getSysData = readSystemDataFlat;
  window.autoSaveToLocal = autoSaveToLocal;
  window.__RKF_FLUSH_ANALYSIS_AUTOSAVE__ = flushAnalysisAutosaveNow;
  // "Back up and import" of the replace confirmation.
  registerAssessmentBackupProvider('combined-json', exportCombinedJson);
  window.handleImport = handleAnalysisImportEvent;
  window.handleEuAiActImport = handleEuAiActImportEvent;
  window.saveVersionWithCheck = saveVersionWithCheck;
  window.exportCatalog = exportCatalogJson;
  window.exportCombinedJSON = exportCombinedJson;
  window.exportEuAiActStateJson = async () => {
    const module = await import('../export/eu-ai-act-state-export.js');
    return module.exportEuAiActStateJson();
  };
  try {
    const raw = readStorageItem(AUTOSAVE_KEY);
    if (raw) {
      restoreAnalysisState(JSON.parse(raw), {
        allowPersistedGdprFallback: true,
        // The IndexedDB document already holds this state; no boot rewrite.
        persist: false,
      });
    } else if (!getState('project')?.assessmentUid) {
      // First start without a stored assessment: the empty assessment the user
      // begins with gets its identity now; the next autosave keeps it.
      setState('project', { assessmentUid: createAssessmentUid() });
    }
  } catch (error) {
    // A stored state that cannot be restored is never dropped silently. It is
    // copied byte-exactly into the quarantine before any autosave may replace
    // it, and reported.
    console.warn('[RKF] Stored assessment could not be restored:', error);
    void getAssessmentLifecycle()?.quarantineAutosave?.('autosave-restore-failed');
  }
  updateVersionUi('');
}

// Product boot installs persistence listeners explicitly after the complete
// portfolio/customization preflight. Isolated tests and non-guarded module
// consumers install eagerly.
if (globalThis.__RKF_SINGLE_WRITER_REQUIRED__ !== true) {
  installAnalysisStateAdapter();
}
