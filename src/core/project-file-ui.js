/**
 * @file core/project-file-ui.js
 *
 * Browser adapter for the `rkf-project` contract. The contract module
 * remains DOM-free; this file owns download, preview, explicit commit and the
 * local backup-status display.
 */

import { brand } from '../brand/brand-loader.js';
import { showModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { currentContractContext } from './project-context.js';
import {
  buildFilename,
  downloadBlob,
  flushExportState,
  resolveDocumentVersionLabel,
} from '../export/utils.js';
import { getCurrentLanguage, t } from './i18n.js';
import { emptyWord, valueOrEmptyWord } from '../utils/display-words.js';
import { ASSESSMENT_AUTOSAVE_KEY } from './assessment-persistence-port.js';
import { captureWorkingCell } from './persistence/assessment-store.js';
import { captureActivePortfolioProjectId } from './portfolio-storage-scope.js';
import { portfolioProjectBackupScopeKey } from './storage-key-policy.js';
// Named imports preserve tree-shaking. Passing this module's complete
// namespace through Promise.all would retain disabled JSON-export actions.
import {
  buildCombinedAssessmentPayload,
  flushAnalysisAutosaveNow,
  getAnalysisWorkingRevision,
  prepareCombinedAssessmentCustomization,
  restoreCombinedAssessmentPayload,
} from './analysis-state-adapter.js';
import {
  RKF_PROJECT_FILE_MAX_BYTES,
  RKF_PROJECT_SCHEMA_VERSION,
  buildRkfProjectFile,
  commitPreparedRkfProjectImport,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
  verifyRkfProjectFileIntegrity,
} from './project-file.js';
import {
  clearProjectBackupStatus,
  readProjectBackupStatus,
  rememberProjectExport,
} from './project-backup-status.js';
import { fileLooksLikeRkfProject, PROJECT_FILE_EXTENSION } from './project-filename.js';
import { exportFileLabel } from '../export/export-file-names.js';
import { projectFileImportSummary } from './project-preview.js';
import { on } from './events.js';
import { registerAssessmentBackupProvider } from './import/assessment-backup.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  importErrorMessage,
  parseImportText,
  preflightImportFile,
} from './import/import-error-taxonomy.js';
import { runtimeText } from './runtime-i18n.js';

const PROJECT_INPUT_ID = 'project-file-input';
const PROJECT_CONTEXT_CHANGE_EVENTS = Object.freeze(['rkf:portfolio:in-process-route-commit']);
let backupStatusInstalled = false;


function tr(key, fallback, params = {}) {
  const value = t(key, params);
  return value && value !== key ? value : fallback;
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function appVersionFor(combinedState = {}) {
  return String(brand?.meta?.version || combinedState.appVersion || 'dev');
}

function readLastLocalSaveAt() {
  try {
    const cell = captureWorkingCell(ASSESSMENT_AUTOSAVE_KEY);
    if (!cell.ok) return '';
    const blob = JSON.parse(cell.raw || '{}');
    return String(blob.exportDate || blob.savedAt || blob.updatedAt || '');
  } catch {
    return '';
  }
}

function currentProjectBackupScope() {
  // An unreadable pointer is an unknown scope, never the no-project scope
  // 'standalone': the backup status of one project must not be attributed to
  // another.
  const pointer = captureActivePortfolioProjectId(brand);
  if (!pointer.ok) return '';
  if (pointer.id) return portfolioProjectBackupScopeKey(pointer.id);
  return 'standalone';
}

function formatTimestamp(value) {
  if (!value) return emptyWord();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  const locale = getCurrentLanguage() === 'de' ? 'de-DE' : 'en-GB';
  return parsed.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function refreshProjectBackupStatus() {
  if (typeof document === 'undefined') return;
  const panel = document.querySelector('.rkf-project-backup-panel');
  if (panel) panel.hidden = false;

  const localSave = document.getElementById('rkf-project-last-local-save');
  const lastExport = document.getElementById('rkf-project-last-export');
  const warning = document.getElementById('rkf-project-backup-warning');
  const schemaVersion = document.getElementById('rkf-project-backup-schema');
  const projectVersion = document.getElementById('rkf-project-backup-version');
  const scopeKey = currentProjectBackupScope();
  const status = scopeKey ? readProjectBackupStatus({ scopeKey }) : {};
  if (localSave) localSave.textContent = formatTimestamp(readLastLocalSaveAt());
  if (lastExport) {
    lastExport.textContent = status.lastExportTriggeredAt
      ? [formatTimestamp(status.lastExportTriggeredAt), status.lastExportFilename]
          .filter(Boolean)
          .join(', ')
      : emptyWord();
  }
  if (warning) warning.hidden = Boolean(status.lastExportTriggeredAt);
  if (schemaVersion) {
    schemaVersion.textContent = status.projectSchemaVersion || RKF_PROJECT_SCHEMA_VERSION;
  }
  if (projectVersion) projectVersion.textContent = valueOrEmptyWord(status.projectVersion);
}

export function isEmergencyProjectExportAvailable() {
  return Boolean(
    typeof document !== 'undefined' &&
    document.body &&
    typeof document.createElement === 'function' &&
    typeof Blob === 'function' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function' &&
    typeof URL.revokeObjectURL === 'function',
  );
}

function isRecoveryExportActive(isRecoveryActive) {
  if (typeof isRecoveryActive !== 'function') return false;
  try {
    return isRecoveryActive() === true;
  } catch {
    return false;
  }
}

async function buildAndDownloadProjectFile({
  silent = false,
  emergency = false,
  kind = 'projectFile',
  isRecoveryActive = null,
} = {}) {
  if (emergency && !isRecoveryExportActive(isRecoveryActive)) {
    return { ok: false, reason: 'recovery-not-active' };
  }
  if (emergency && !isEmergencyProjectExportAvailable()) {
    return { ok: false, reason: 'recovery-export-unavailable' };
  }
  // The emergency API is reachable only from the active save-failure surface
  // and performs no local backup-status write.

  try {
    // Normal exports remain fail-closed: they are evidence/backup boundaries and
    // must never claim freshness when persistence could not be confirmed.
    // The emergency path is intentionally different. It is reachable only from
    // the persistent save-failure surface and captures the current in-memory
    // state precisely because local persistence is unavailable.
    if (!emergency) await flushExportState('project-file-export');
    // The project file keeps the stored state: a catalog imported for this session only and the
    // evaluations of its own threats stay out.
    const combinedState = buildCombinedAssessmentPayload({ catalogScope: 'stored' });
    // Freeze the assessment identity with the payload. Hashing and file
    // assembly are asynchronous; a portfolio route can switch in
    // between and must never receive the previous assessment's export status.
    const projectBackupScope = currentProjectBackupScope();
    // Capture after the payload snapshot was assembled: that assembly may
    // synchronise an uncovered DOM value into the state store. Any later user
    // edit increments the revision and invalidates this exact download.
    const workingRevision = emergency ? getAnalysisWorkingRevision() : null;
    const context = currentContractContext();
    const exportedAt = new Date().toISOString();
    const projectFile = await buildRkfProjectFile(combinedState, {
      appVersion: appVersionFor(combinedState),
      exportedAt,
      locale: getCurrentLanguage(),
      ...context,
    });
    const serialized = serializeRkfProjectFile(projectFile);
    // One name scheme for every export: "Projektdatei"/"Project-File".
    const filename = buildFilename(exportFileLabel(null, kind), PROJECT_FILE_EXTENSION, {
      system: combinedState.system,
    });
    const download = new Blob([serialized], {
      type: 'application/vnd.riskfant.project+json;charset=utf-8',
    });
    if (emergency && !isRecoveryExportActive(isRecoveryActive)) {
      return { ok: false, reason: 'recovery-not-active' };
    }
    downloadBlob(download, filename);
    // The recovery lane must not perform another persistence write while the
    // quota is already exhausted. A downloaded emergency file is deliberately
    // not advertised as a locally recorded regular backup.
    if (!emergency && projectBackupScope) {
      const remembered = rememberProjectExport({
        at: exportedAt,
        filename,
        // The status names the schema of the file actually written.
        projectSchemaVersion: projectFile.schemaVersion,
        projectVersion: resolveDocumentVersionLabel(combinedState, 'v1.0'),
        scopeKey: projectBackupScope,
      });
      // IndexedDB working window: the status changes once the commit settled.
      if (typeof remembered?.then === 'function') {
        void remembered.then(() => refreshProjectBackupStatus());
      } else {
        refreshProjectBackupStatus();
      }
    }
    if (!silent) {
      toast(
        tr(
          emergency ? 'storageBudget.emergencyExportSuccess' : 'projectFile.exportTriggered',
          emergency
            ? `Notfall-Projektdatei zum Download bereitgestellt: ${filename}. Prüfen Sie, ob sie gespeichert wurde, und klicken Sie dann auf „Ich habe die Datei gespeichert“.`
            : `Projektdatei wurde zum Download bereitgestellt: ${filename}`,
          { filename },
        ),
        'success',
      );
    }
    return {
      ok: true,
      file: projectFile,
      filename,
      exportedAt,
      ...(emergency
        ? {
            workingRevision,
            payloadHash: projectFile.integrity?.payloadHash || '',
          }
        : {}),
    };
  } catch (error) {
    console.error('[RKF project file] export failed:', error);
    if (!silent) {
      let failureKey = 'projectFile.exportFailedUnexpected';
      let failureFallback =
        'Die Projektdatei konnte nicht erstellt werden. Es wurde keine Datei erstellt. Versuchen Sie es erneut.';
      if (emergency) {
        failureKey = 'storageBudget.emergencyExportFailed';
        failureFallback =
          'Die Notfall-Projektdatei konnte nicht erstellt werden. Lassen Sie diesen Tab geöffnet und versuchen Sie es erneut. Kopieren Sie wichtige Eingaben notfalls in ein anderes Dokument.';
      } else if (error?.code === 'export-freshness-unconfirmed') {
        failureKey = 'projectFile.exportFailed';
        failureFallback =
          'Die Projektdatei wurde nicht erstellt, weil der aktuelle Stand vorher nicht gespeichert werden konnte. Folgen Sie dem Speicherhinweis, falls einer angezeigt wird, und versuchen Sie es erneut.';
      }
      toast(tr(failureKey, failureFallback), 'error', emergency ? 0 : undefined);
    }
    return { ok: false, error };
  }
}

export async function downloadProjectFile({ silent = false } = {}) {
  return buildAndDownloadProjectFile({ silent });
}

/**
 * Last-resort recovery export for an assessment whose local autosave cannot be
 * persisted. This is deliberately a separate API so no ordinary exporter can
 * accidentally bypass the freshness gate. The caller must supply a live,
 * fail-closed recovery-state callback; it is checked both before work begins
 * and immediately before the browser download is triggered.
 */
export async function exportEmergencyProjectFile({ silent = false, isRecoveryActive = null } = {}) {
  return buildAndDownloadProjectFile({
    silent,
    emergency: true,
    kind: 'emergencyProjectFile',
    isRecoveryActive,
  });
}

// "Back up and import" of the import replace confirmation.
registerAssessmentBackupProvider('project-file', () => downloadProjectFile({ silent: false }));

export function openProjectFileImport() {
  const input = typeof document !== 'undefined' ? document.getElementById(PROJECT_INPUT_ID) : null;
  input?.click();
  return Boolean(input);
}

export function offerProjectBackupBeforeDestructiveAction({ title, body, onContinue }) {
  if (typeof onContinue !== 'function') throw new TypeError('onContinue must be a function');
  if (typeof document === 'undefined') {
    return onContinue();
  }

  const current = buildCombinedAssessmentPayload();
  const currentName = String(current?.system?.name || current?.project?.name || '').trim();
  const content = document.createElement('div');
  content.className = 'rkf-project-import-preview';
  const explanation = document.createElement('p');
  explanation.textContent =
    body ||
    tr(
      'projectFile.destructiveActionHint',
      'The current browser project can be replaced or deleted. Export a project file first if you want to keep it.',
    );
  content.appendChild(explanation);
  if (currentName) {
    const summary = document.createElement('dl');
    summary.className = 'rkf-project-import-summary';
    appendPreviewRow(summary, tr('projectFile.currentProject', 'Current project'), currentName);
    content.appendChild(summary);
  }

  let controller = null;
  let busy = false;
  const proceed = () => {
    controller?.close();
    return onContinue();
  };
  controller = showModal({
    id: 'rkf-project-file-backup-offer',
    title: title || tr('projectFile.backupBeforeChangeTitle', 'Keep current project?'),
    content,
    maxWidth: '640px',
    buttons: [
      {
        label: tr('projectFile.cancel', 'Cancel'),
        class: 'secondary',
        onclick: () => controller?.close(),
      },
      {
        label: tr('projectFile.continueWithoutBackup', 'Continue without export'),
        class: 'danger',
        onclick: proceed,
      },
      {
        label: tr('projectFile.exportAndContinue', 'Export and continue'),
        class: 'primary',
        onclick: async () => {
          if (busy) return;
          busy = true;
          const result = await downloadProjectFile({ silent: false });
          busy = false;
          if (result.ok) proceed();
        },
      },
    ],
  });
  return controller;
}

function appendPreviewRow(list, label, value) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.textContent = value || tr('projectFile.notAvailable', 'Nicht angegeben');
  row.append(term, detail);
  list.appendChild(row);
}

function compatibilityStatusLabel(status) {
  const normalized = String(status || 'compatible');
  if (normalized === 'compatible') {
    return tr('projectFile.compatibilityStatus.compatible', 'Compatible');
  }
  if (normalized === 'compatibleWithWarnings') {
    return tr('projectFile.compatibilityStatus.compatibleWithWarnings', 'Compatible with notices');
  }
  if (normalized === 'incompatible') {
    return tr('projectFile.compatibilityStatus.incompatible', 'Incompatible');
  }
  if (normalized === 'futureVersion') {
    return tr('projectFile.compatibilityStatus.futureVersion', 'Future schema version');
  }
  return normalized;
}

function importPreview(prepared) {
  const file = asObject(prepared.file);
  const payload = asObject(prepared.restorePayload);
  const compatibility = asObject(prepared.compatibility);
  const wrapper = document.createElement('div');
  wrapper.className = 'rkf-project-import-preview';
  const summary = document.createElement('dl');
  summary.className = 'rkf-project-import-summary';
  const project = asObject(payload.project);
  const system = asObject(payload.system);
  const catalog = asObject(file.catalog);
  // Same summary as the new interface (core/project-preview.js).
  const summaryValues = projectFileImportSummary(prepared, {
    tr: (key, params) => tr(key, key, params),
    activeRiskModelId: currentContractContext()?.riskModel?.id,
  });

  appendPreviewRow(
    summary,
    tr('projectFile.projectName', 'Projekt'),
    system.name || project.name || '',
  );
  appendPreviewRow(
    summary,
    tr('projectFile.exportedAt', 'Exportiert am'),
    formatTimestamp(file.exportedAt),
  );
  // The schema version is an internal format value; compatibility is shown as a sentence below
  // (no internal values in the import preview).
  appendPreviewRow(summary, tr('projectFile.appVersion', 'App-Version'), file.appVersion);
  appendPreviewRow(
    summary,
    tr('projectFile.projectVersion', 'Projektversion'),
    file.projectVersion,
  );
  appendPreviewRow(summary, tr('projectFile.catalogVersion', 'Katalog-Version'), catalog.version);
  appendPreviewRow(
    summary,
    tr('projectFile.riskModelVersion', 'Risikomodell'),
    summaryValues.riskModel,
  );
  appendPreviewRow(
    summary,
    tr('projectFile.assessmentCount', 'Bedrohungsbewertungen'),
    String(Object.keys(asObject(payload.assessments)).length),
  );
  appendPreviewRow(
    summary,
    tr('projectFile.measureCount', 'Maßnahmen'),
    summaryValues.measureCount,
  );
  appendPreviewRow(
    summary,
    tr('projectFile.containedModules', 'Enthaltene Module'),
    summaryValues.containedModules,
  );
  appendPreviewRow(
    summary,
    tr('projectFile.compatibility', 'Kompatibilität'),
    compatibilityStatusLabel(compatibility.status || prepared.status),
  );
  wrapper.appendChild(summary);

  // Notices in the interface language; the English diagnostics of the contract stay internal.
  const warnings = summaryValues.notices;
  if (warnings.length) {
    const title = document.createElement('strong');
    title.textContent = tr('projectFile.warnings', 'Hinweise');
    const list = document.createElement('ul');
    list.className = 'rkf-project-import-warnings';
    for (const warning of [...new Set(warnings)]) {
      const item = document.createElement('li');
      item.textContent = warning;
      list.appendChild(item);
    }
    wrapper.append(title, list);
  }

  const option = document.createElement('label');
  option.className = 'rkf-project-import-option';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = true;
  checkbox.dataset.role = 'backup-current-project';
  const optionText = document.createElement('span');
  optionText.textContent = tr(
    'projectFile.backupCurrentFirst',
    'Aktuelles Projekt vor dem Import als Projektdatei exportieren',
  );
  option.append(checkbox, optionText);
  wrapper.appendChild(option);
  return { wrapper, checkbox };
}

async function commitPreparedImport(prepared, { backupFirst = true } = {}) {
  let backupFilename = '';
  if (backupFirst) {
    const backup = await downloadProjectFile({ silent: true });
    if (!backup.ok) {
      // The import has not started: report the backup step, not the import.
      throw Object.assign(backup.error || new Error('Current project backup failed'), {
        rkfProjectImportReason: 'backup-failed',
      });
    }
    backupFilename = backup.filename || '';
  }
  const result = await commitPreparedRkfProjectImport(prepared, {
    captureCurrentState: () => buildCombinedAssessmentPayload(),
    applyRestore: async (payload) => {
      await prepareCombinedAssessmentCustomization(payload);
      // IndexedDB working window: resolves after the checkpoint.
      const restoring = restoreCombinedAssessmentPayload(payload);
      if (restoring) await restoring;
      return flushAnalysisAutosaveNow('project-file-import');
    },
    rollbackRestore: async (snapshot) => {
      await prepareCombinedAssessmentCustomization(snapshot);
      const restoring = restoreCombinedAssessmentPayload(snapshot, { checkpoint: false });
      if (restoring) await restoring;
      return flushAnalysisAutosaveNow('project-file-import-rollback');
    },
  });
  if (result?.ok === true || result?.reason === 'rollback-failed') {
    // IndexedDB working window: `ok` only once the removal is confirmed.
    const clearing = clearProjectBackupStatus();
    const cleared = typeof clearing?.then === 'function' ? await clearing : clearing;
    if (!cleared.ok) {
      console.warn(
        result?.ok === true
          ? '[RKF project file] Imported project is active, but old backup metadata could not be invalidated persistently.'
          : '[RKF project file] Import rollback failed and old backup metadata could not be invalidated persistently.',
      );
    }
  }
  return result && typeof result === 'object' && backupFilename
    ? { ...result, backupFilename }
    : result;
}

function showImportPreview(prepared) {
  const { wrapper, checkbox } = importPreview(prepared);
  let controller = null;
  let committing = false;
  controller = showModal({
    id: 'rkf-project-file-import-preview',
    title: tr('projectFile.importPreviewTitle', 'Projektdatei prüfen'),
    content: wrapper,
    maxWidth: '680px',
    buttons: [
      {
        label: tr('projectFile.cancel', 'Abbrechen'),
        class: 'secondary',
        onclick: () => controller?.close(),
      },
      {
        label: checkbox.checked
          ? tr('projectFile.importWithBackup', 'Exportieren und importieren')
          : tr('projectFile.importConfirm', 'Projekt importieren'),
        class: 'primary',
        onclick: async () => {
          if (committing) return;
          committing = true;
          const backupFirst = checkbox.checked;
          controller?.close();
          try {
            const result = await commitPreparedImport(prepared, { backupFirst });
            if (result && result.ok === false) {
              throw Object.assign(new Error(result.reason || 'Import failed'), {
                cause: result.error,
                rkfProjectImportReason: result.reason || '',
              });
            }
            refreshProjectBackupStatus();
            const backupFilename = result?.backupFilename || '';
            toast(
              backupFilename
                ? tr(
                    'projectFile.importSuccessWithBackup',
                    `Projektdatei vollständig importiert. Ihr vorheriger Stand wurde vorher als Projektdatei heruntergeladen: ${backupFilename}`,
                    { filename: backupFilename },
                  )
                : tr('projectFile.importSuccess', 'Projektdatei vollständig importiert.'),
              'success',
            );
          } catch (error) {
            console.error('[RKF project file] import failed:', error);
            const importReason = error?.rkfProjectImportReason || '';
            const rollbackFailed = importReason === 'rollback-failed';
            const backupFailed = importReason === 'backup-failed';
            let failureKey = 'projectFile.importFailed';
            let failureFallback =
              'Die Projektdatei konnte nicht importiert werden. Ihr bisheriger Stand ist unverändert. Prüfen Sie die Datei und versuchen Sie es erneut.';
            if (rollbackFailed) {
              failureKey = 'projectFile.importRecoveryRequired';
              failureFallback =
                'Import und automatische Wiederherstellung sind fehlgeschlagen. Bearbeiten oder laden Sie die Seite nicht neu; stellen Sie das Assessment aus einer verifizierten Projektdatei wieder her.';
            } else if (backupFailed) {
              failureKey = 'projectFile.importBackupFailed';
              failureFallback =
                'Der Import wurde nicht gestartet, weil Ihr aktueller Stand nicht als Projektdatei gesichert werden konnte. Es wurde nichts verändert. Versuchen Sie es erneut oder importieren Sie ohne Sicherung, indem Sie das Häkchen entfernen.';
            }
            toast(tr(failureKey, failureFallback), 'error', rollbackFailed ? 0 : 7000);
          }
        },
      },
    ],
  });

  checkbox.addEventListener('change', () => {
    const primary = controller?.element?.querySelector('.rkf-modal-footer .primary');
    if (primary) {
      primary.textContent = checkbox.checked
        ? tr('projectFile.importWithBackup', 'Exportieren und importieren')
        : tr('projectFile.importConfirm', 'Projekt importieren');
    }
  });
}

/**
 * Read, parse and prepare a selected project file. Failures carry a typed
 * import code instead of one generic "invalid file" message:
 * too-large, read-failed, not-json, wrong-format (e.g. a combined JSON
 * instead of a project file), unsupported-future-version (compatibility
 * status futureVersion), integrity-failed (hash), incompatible-model
 * (threat catalog / controls missing) or schema-invalid.
 * @param {File} file
 * @returns {Promise<{ ok: true, prepared: object } | { ok: false, code: string, params?: object, detail?: string }>}
 */
export async function prepareProjectFileImport(file) {
  const preflight = preflightImportFile(file, { maxBytes: RKF_PROJECT_FILE_MAX_BYTES });
  if (!preflight.ok) return preflight;
  let text;
  try {
    text = await file.text();
  } catch (error) {
    return { ok: false, code: IMPORT_ERROR_CODES.READ_FAILED, detail: error?.message || '' };
  }
  const parsed = parseImportText(text, { maxBytes: RKF_PROJECT_FILE_MAX_BYTES });
  if (!parsed.ok) return parsed;
  const kind = detectAppFileKind(parsed.value);
  if (kind !== APP_FILE_KINDS.RKF_PROJECT) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.WRONG_FORMAT,
      params: { kind, expected: APP_FILE_KINDS.RKF_PROJECT },
      detail: `File is a ${kind} file, not a project file.`,
    };
  }
  const prepared = await prepareRkfProjectImport(text, currentContractContext());
  if (prepared?.ok) return { ok: true, prepared };
  const errors = [
    ...asArray(prepared?.errors),
    ...asArray(prepared?.compatibility?.blockingErrors),
  ];
  const detail = errors[0] || 'Invalid or incompatible RKF project file';
  const projectFile = asObject(prepared?.file);
  if (prepared?.compatibility?.status === 'futureVersion') {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: String(projectFile.minReaderVersion || projectFile.schemaVersion || '') },
      detail,
    };
  }
  if (prepared?.file) {
    try {
      const integrity = await verifyRkfProjectFileIntegrity(prepared.file);
      if (!integrity.valid) {
        return { ok: false, code: IMPORT_ERROR_CODES.INTEGRITY_FAILED, detail };
      }
    } catch {
      /* structure errors are reported below */
    }
  }
  const catalogCompatibility = prepared?.compatibility?.catalogCompatibility;
  if (catalogCompatibility?.compatible === false) {
    if (catalogCompatibility.reason === 'newer-catalog') {
      return {
        ok: false,
        code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
        params: {
          reason: 'newer-catalog',
          catalogVersion: String(catalogCompatibility.incomingVersion || ''),
        },
        detail,
      };
    }
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      ...(catalogCompatibility.reason ? { params: { reason: catalogCompatibility.reason } } : {}),
      detail,
    };
  }
  return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID, detail };
}

export async function handleProjectFileImportEvent(event) {
  const input = event?.target;
  const file = input?.files?.[0];
  if (!file) return { ok: false, reason: 'no-file' };
  try {
    if (!fileLooksLikeRkfProject(file)) {
      toast(
        tr(
          'projectFile.invalidFilename',
          'Bitte wählen Sie eine Projektdatei von riskfant (Endung .ai-risk-project.json). Browserkopien wie „…ai-risk-project (1).json“ werden unterstützt.',
        ),
        'warning',
        7000,
      );
      return { ok: false, reason: 'invalid-filename' };
    }
    const outcome = await prepareProjectFileImport(file);
    if (!outcome.ok) {
      console.error(
        `[RKF project file] validation failed (${outcome.code}):`,
        outcome.detail || '',
      );
      toast(importErrorMessage(outcome.code, outcome.params, runtimeText), 'error', 7000);
      return { ok: false, code: outcome.code, error: new Error(outcome.detail || outcome.code) };
    }
    showImportPreview(outcome.prepared);
    return outcome.prepared;
  } catch (error) {
    console.error('[RKF project file] validation failed:', error);
    toast(
      tr(
        'projectFile.invalidFile',
        'Die ausgewählte Datei konnte nicht als Projektdatei von riskfant geprüft werden. Es wurde nichts verändert. Wählen Sie eine unveränderte Exportdatei und versuchen Sie es erneut.',
      ),
      'error',
      7000,
    );
    return { ok: false, error };
  } finally {
    try {
      input.value = '';
    } catch {
      // Ignore browsers that make file input values read-only.
    }
  }
}

export function installProjectBackupStatus() {
  if (typeof document === 'undefined' || backupStatusInstalled) return;
  backupStatusInstalled = true;
  refreshProjectBackupStatus();

  // Installed while the step modules load, before the application entry registers the translations: the first
  // refresh writes the empty values as raw keys. Without a language switch at boot (English
  // interface) nothing rewrote them until the next local save; refresh once the app is visible.
  document.addEventListener('riskfant:application-visible', refreshProjectBackupStatus);
  document.addEventListener('rkf:local-save-completed', refreshProjectBackupStatus);
  on('language-changed', refreshProjectBackupStatus);
  on('project-backup-status-changed', refreshProjectBackupStatus);
  if (typeof window !== 'undefined') {
    for (const eventName of PROJECT_CONTEXT_CHANGE_EVENTS) {
      window.addEventListener(eventName, refreshProjectBackupStatus);
    }
  }
}
