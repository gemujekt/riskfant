/**
 * @file components/data-deletion-console.js
 * @module components/data-deletion-console
 * @description
 * "Delete all local data" console (storage keys: see storage-registry.js).
 * Flow: inventory -> optional export (feature-gated) -> explicit two-step confirmation ->
 * writer quiesce -> deletion + exact readback -> precise success message ->
 * controlled reload. Backups in known browser storage are always included,
 * never a separate opt-out; downloaded or external copies remain outside this
 * local deletion path. A failed or unverifiable deletion never reaches the
 * success view.
 *
 * i18n: all user-facing strings live in src/i18n/de.js + en.js under the
 * `dataDeletion.*` namespace (parity-checked).
 *
 * Security: all DOM content built via textContent/createElement, no
 * innerHTML.
 */

import { tFor } from '../core/i18n.js';
import { registerAction } from '../core/event-delegation.js';
import { downloadProjectFile } from '../core/project-file-ui.js';
import { beginLocalWorkingDataReset } from '../core/analysis-state-adapter.js';
import { formatExportTimestamp } from '../export/utils.js';
import { showModal, closeModal } from './modal.js';
import {
  RESET_MARKER_SYNC_DIGEST,
  STORAGE_CATEGORY,
  clearKnownStorageDataSafely,
  exportKnownStorageData,
  isEmergencyStorageExport,
  REPOSITORY_INVENTORY_AVAILABLE,
  settleRepositoryForExport,
  summarizeKnownStorageEntries,
  summarizeRepositoryStorageEntries,
} from '../portfolio/storage-registry.js';
import { summarizeStorageBytes } from '../core/storage-inventory.js';
import { formatBytes } from '../core/storage-budget.js';

// A raw export whose flush barrier failed is a marked
// emergency export; the console says so. localStorage builds drop it.

// An emergency export is never a valid backup by itself: no
// check mark, and the confirmation asks the user to accept the possible loss.
let _emergencyAck = null;
// Repository branch: a non-emergency raw export holds every document of the
// portfolio; it is tracked on its own, because `_exportedOnce` there means
// "full backup of ALL projects".
let _rawExportComplete = false;
// Confirmation of a full backup that is not "every assessment restorable":
// `{ key, params }` or null. Set with `_exportedOnce`
// for a backup with originals only, and for an empty portfolio.
let _fullBackupAck = null;
// Explanation of the reset result (repository branch: marker state).
let _resultNote = null;

/** Portfolio texts of the repository branch (dynamic: localStorage builds carry none of them). */
function portfolioText(key, params, lang) {
  return import('../i18n/storage-portfolio.js').then(({ storagePortfolioText }) =>
    storagePortfolioText(key, params, lang),
  );
}

async function announceEmergencyExport(lang, json) {
  const [{ toast }, { storagePortfolioText }] = await Promise.all([
    import('./toast.js'),
    import('../i18n/storage-portfolio.js'),
  ]);
  let unreadable = false;
  try {
    unreadable = Array.isArray(JSON.parse(json)?.unreadableDocuments);
  } catch {
    unreadable = false;
  }
  _emergencyAck = storagePortfolioText('emergencyExportAck', {}, lang);
  toast(
    storagePortfolioText(unreadable ? 'emergencyExportUnreadable' : 'emergencyExport', {}, lang),
    'warning',
    0,
  );
}

const MODAL_ID = 'rkf-data-deletion-console';
const CONTROLLED_RELOAD_DELAY_MS = 900;

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  if (opts.text != null) node.textContent = String(opts.text);
  if (opts.children) for (const c of opts.children) node.appendChild(c);
  return node;
}

function triggerJsonDownload(content, filename) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { attrs: { href: url, download: filename, rel: 'noopener' } });
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    setTimeout(() => {
      try {
        a.remove();
      } catch {
        /* ignore */
      }
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }, 0);
  }
}

let _includeSettings = false;
let _exportedOnce = false;
let _controller = null;
let _deletionInProgress = false;
// Export mode of the deletion in progress (repository branch: the last
// source check runs inside the writer quiesce).
let _deletionExportMode = null;

function controlledReload(delay = CONTROLLED_RELOAD_DELAY_MS) {
  if (typeof window === 'undefined' || typeof window.location?.reload !== 'function') return false;
  setTimeout(
    () => {
      try {
        window.location.reload();
      } catch (error) {
        console.error('[RKF] Reload after local-data deletion boundary failed:', error);
      }
    },
    Math.max(0, Number(delay) || 0),
  );
  return true;
}

async function quiesceLocalDeletionWriters() {
  const quiesced = await beginLocalWorkingDataReset();
  // Repository branch: last check of the counted export
  // after the writers are quiet, so no commit can land between it and the
  // purge; a changed source stops the reset before anything is deleted.
  if (quiesced?.ok !== false && (await backupCreditStale(_deletionExportMode)))
    return { ok: false, reason: 'backup-source-changed' };
  return quiesced;
}

function deletionExportMode() {
  // The reset deletes every project; the project file of the active
  // assessment is no backup of them. The console offers the full backup of all
  // projects (schema 2) and the raw export of every document instead.
  return 'portfolioFullBackup';
}

/**
 * Confirmation box of the repository branch: which loss the user must
 * accept before the delete, or null when a complete export exists.
 * Only a full backup of ALL projects or a non-emergency raw export of every
 * document counts; the full backup
 * alone leaves the AI inventory and other portfolio-wide data uncovered.
 */
function deletionAckKey(exportMode) {
  if (exportMode === 'portfolioFullBackup') {
    if (_rawExportComplete) return null;
    if (_exportedOnce) return _fullBackupAck?.key || 'fullBackupOnlyAck';
    return _emergencyAck ? 'emergencyExportAck' : 'noExportAck';
  }
  if (_emergencyAck) return 'emergencyExportAck';
  return _exportedOnce ? null : 'noExportAck';
}

/**
 * Raw export of every known cell (repository branch: with every document and
 * the export barrier). True only for a complete export; an emergency export
 * downloads but never counts.
 */
async function notifyRawExport(key, tone, lang, params = {}) {
  try {
    const { toast } = await import('./toast.js');
    toast(tFor(`dataDeletion.${key}`, lang, params), tone, tone === 'error' ? 0 : undefined);
  } catch {
    /* the button state still tells the outcome */
  }
}

async function exportRawBeforeDeletion(lang) {
  const json = await exportKnownStorageData();
  if (typeof json !== 'string') {
    // Never fail silently right before a destructive action.
    await notifyRawExport('rawExportFailed', 'error', lang);
    return false;
  }
  const filename = `riskfant-data-export-${formatExportTimestamp().slice(0, 10)}.json`;
  triggerJsonDownload(json, filename);
  if (isEmergencyStorageExport(json)) {
    _exportedOnce = _exportedOnce && deletionExportMode() === 'portfolioFullBackup';
    _rawExportComplete = false;
    try {
      await announceEmergencyExport(lang, json);
    } catch {
      _emergencyAck = _emergencyAck || tFor('dataDeletion.confirmBody', lang);
    }
    return false;
  }
  _emergencyAck = null;
  _rawExportComplete = true;
  // The emergency export above announces itself with its own warning.
  await notifyRawExport('rawExportDone', 'success', lang, { filename });
  return true;
}

/**
 * Outcome of the full backup for the console: which text,
 * whether it counts as the backup of every assessment (`exported`) and which
 * confirmation stays (`ack`).
 * - every assessment restorable: success, only the portfolio-wide data stays
 *   to be confirmed,
 * - originals only or entries without content: the file holds every
 *   assessment the browser has, the text and the confirmation name the
 *   entries that are not directly restorable,
 * - no assessment at all: nothing to back up; only the AI inventory and the
 *   other portfolio-wide data stay to be confirmed,
 * - format limits or no local database: no file, the raw export remains,
 * - anything else: no file, a complete backup is still missing.
 */
export function fullBackupOutcome(
  result,
  isLimitReason,
  { rawAvailable = true } = {},
) {
  if (result?.ok === true) {
    const notRestorable =
      (Number(result.originalOnlyCount) || 0) + (Number(result.withoutSnapshotCount) || 0);
    if (result.coverage === 'full' && notRestorable === 0)
      return {
        exported: true,
        ack: null,
        state: 'complete',
        message: 'deletionFullBackupDone',
        params: { n: result.assessmentCount },
        tone: 'success',
      };
    const params = {
      n: result.assessmentCount,
      r: result.restorableCount,
      o: notRestorable || result.assessmentCount - result.restorableCount,
    };
    return {
      exported: true,
      ack: { key: 'fullBackupPartialAck', params },
      state: 'partial',
      message: 'deletionFullBackupPartial',
      params,
      tone: 'warning',
    };
  }
  const reason = result?.reason;
  if (reason === 'backup-empty')
    return {
      exported: true,
      ack: { key: 'emptyPortfolioAck', params: {} },
      state: 'empty',
      message: 'deletionFullBackupEmpty',
      params: {},
      tone: 'info',
    };
  let message = 'deletionFullBackupFailed';
  if (rawAvailable && typeof isLimitReason === 'function' && isLimitReason(reason))
    message = 'deletionFullBackupLimit';
  else if (rawAvailable && reason === 'portfolio-repository-unavailable')
    message = 'deletionFullBackupUnavailable';
  else if (rawAvailable) message = 'deletionFullBackupFailedRaw';
  return {
    exported: false,
    ack: null,
    state: 'failed',
    message,
    params: {},
    tone: 'warning',
  };
}

// Registered data-action handlers of the portfolio export buttons: the
// buttons carry only `data-action`; the handlers read the context of the view
// currently rendered.
export const DELETION_FULL_BACKUP_ACTION = 'dataDeletionFullBackup';
export const DELETION_RAW_EXPORT_ACTION = 'dataDeletionRawExport';
let _portfolioExportView = null;
let _portfolioExportActionsRegistered = false;

/**
 * Source the counted exports were built from: registry
 * rows and the revision of every repository document. `_exportedOnce`,
 * `_fullBackupAck` and `_rawExportComplete` hold only while the repository
 * still has exactly this state; a new project or a later edit drops them.
 */
let _backupSource = null;

async function currentBackupSource() {
  try {
    const backup = await import('../portfolio/portfolio-repository-full-backup.js');
    return backup.portfolioBackupSourceState();
  } catch {
    return null;
  }
}

function dropBackupCredit() {
  _exportedOnce = false;
  _fullBackupAck = null;
  _rawExportComplete = false;
  _backupSource = null;
}

/**
 * Bind a new export credit to its source; credits of a different source are
 * dropped first (they do not describe the same data).
 */
function bindBackupSource(source) {
  if (typeof source !== 'string') {
    dropBackupCredit();
    return false;
  }
  if (_backupSource !== null && _backupSource !== source) dropBackupCredit();
  _backupSource = source;
  return true;
}

/**
 * True (and every export credit dropped) when the repository changed since
 * the counted export: the confirmation then asks for the loss again.
 */
async function backupCreditStale(exportMode) {
  if (exportMode !== 'portfolioFullBackup') return false;
  if (!_exportedOnce && !_rawExportComplete) return false;
  const current = await currentBackupSource();
  if (current !== null && current === _backupSource) return false;
  dropBackupCredit();
  return true;
}

async function runFullBackupAction(button) {
  const view = _portfolioExportView;
  if (!view || button !== view.fullBtn || button.disabled) return;
  button.disabled = true;
  let result;
  let limitReason = () => false;
  try {
    const backup = await import('../portfolio/portfolio-repository-full-backup.js');
    limitReason = backup.isFullBackupLimitReason;
    result = await backup.downloadPortfolioRepositoryFullBackup();
  } catch (error) {
    result = { ok: false, reason: 'backup-prepare-failed', error };
  } finally {
    button.disabled = false;
  }
  const outcome = fullBackupOutcome(result, limitReason);
  if (outcome.exported && bindBackupSource(result?.sourceState)) {
    _exportedOnce = true;
    _fullBackupAck = outcome.ack;
  } else {
    _exportedOnce = false;
    _fullBackupAck = null;
  }
  view.renderFull();
  try {
    const { toast } = await import('./toast.js');
    toast(
      await portfolioText(outcome.message, outcome.params, view.lang),
      outcome.tone,
      outcome.tone === 'warning' ? 0 : outcome.tone === 'success' ? 4000 : 6000,
    );
  } catch {
    /* the button state already tells the outcome */
  }
  button.setAttribute('data-deletion-result', outcome.state);
}

async function runRawExportAction(button) {
  const view = _portfolioExportView;
  if (!view || button !== view.rawBtn || button.disabled) return;

  button.disabled = true;
  let exported = false;
  let sourceChanged = false;
  try {
    // The credit is bound to the state the export was built
    // from. The source is read before and after the export; a commit in
    // between (revisions only grow) means the file may hold an older state
    // than the repository, so no credit is granted (like the full backup).
    // The pending autosave is settled first (the export's own barrier
    // then finds nothing left), so it is not mistaken for a change.
    await settleRepositoryForExport();
    const before = await currentBackupSource();
    exported = await exportRawBeforeDeletion(view.lang);
    if (exported) {
      const after = await currentBackupSource();
      sourceChanged = typeof before === 'string' && typeof after === 'string' && before !== after;
      if (before === null || before !== after) {
        dropBackupCredit();
        exported = false;
      } else if (bindBackupSource(before)) _rawExportComplete = true;
      else exported = false;
    }
  } finally {
    button.disabled = false;
  }
  button.textContent = exported ? `${view.rawLabel} ✓` : view.rawLabel;
  if (sourceChanged) button.setAttribute('data-deletion-result', 'source-changed');
  view.renderFull();
  if (sourceChanged) {
    try {
      const { toast } = await import('./toast.js');
      toast(await portfolioText('backupSourceChanged', {}, view.lang), 'warning', 0);
    } catch {
      /* the button state already tells the outcome */
    }
  }
}

function ensurePortfolioExportActions() {
  if (_portfolioExportActionsRegistered) return;
  registerAction(DELETION_FULL_BACKUP_ACTION, async (element) => {
    try {
      await runFullBackupAction(element);
    } catch (error) {
      console.error('[RKF] Full backup before deletion failed:', error);
    }
  });
  registerAction(DELETION_RAW_EXPORT_ACTION, async (element) => {
    try {
      await runRawExportAction(element);
    } catch (error) {
      console.error('[RKF] Raw export before deletion failed:', error);
    }
  });
  _portfolioExportActionsRegistered = true;
}

/**
 * Portfolio export actions in the repository branch:
 * the full backup of all projects (schema 2, restorable as copies)
 * and the raw export of every document. `_exportedOnce` is set only after a
 * complete full backup; the project file of the active assessment is not
 * offered here, it is no backup of the other projects. Both buttons are
 * registered `data-action` handlers.
 */
function buildPortfolioExportActions(lang) {
  const s = (key, params) => tFor(`dataDeletion.${key}`, lang, params);
  ensurePortfolioExportActions();
  const actionRow = el('div', { className: 'rkf-deletion-actions' });
  const fullBtn = el('button', {
    className: 'rkf-deletion-btn',
    attrs: {
      type: 'button',
      'data-deletion-export': 'full-backup',
      'data-action': DELETION_FULL_BACKUP_ACTION,
    },
    text: '',
  });
  let fullLabel = '';
  // The check mark stands for a downloaded file (an empty portfolio has none).
  const renderFull = () => {
    const downloaded = _exportedOnce && _fullBackupAck?.key !== 'emptyPortfolioAck';
    fullBtn.textContent = downloaded ? `${fullLabel} ✓` : fullLabel;
  };
  void portfolioText('deletionFullBackup', {}, lang)
    .then((label) => {
      fullLabel = label;
      renderFull();
    })
    .catch(() => {
      fullLabel = s('exportFirstRawJson');
      renderFull();
    });
  actionRow.appendChild(fullBtn);
  let rawBtn = null;
  const rawLabel = s('exportFirstRawJson');
  rawBtn = el('button', {
    className: 'rkf-deletion-btn',
    attrs: {
      type: 'button',
      'data-deletion-export': 'raw',
      'data-action': DELETION_RAW_EXPORT_ACTION,
    },
    text: _rawExportComplete ? `${rawLabel} ✓` : rawLabel,
  });
  actionRow.appendChild(rawBtn);
  _portfolioExportView = { lang, fullBtn, rawBtn, rawLabel, renderFull };
  return actionRow;
}

// Inventory view currently shown; an asynchronous IndexedDB count replaces
// it only while it is still the visible view.
let _inventoryRoot = null;

/**
 * Count the IndexedDB repository and the working-file links (not visible to
 * the synchronous Web Storage count) and re-render the inventory with them.
 * Without them the console would show "0 assessment entries" although the
 * confirmation then deletes the repository project and the stored key.
 */
function scheduleRepositoryInventory(lang, root) {
  void summarizeRepositoryStorageEntries()
    .then((counts) => {
      if (_inventoryRoot !== root || !_controller) return;
      _controller.setContent(buildInventoryView(lang, counts));
    })
    .catch(() => {});
}

function buildInventoryView(lang, repositoryCounts = null) {
  const s = (key, params) => tFor(`dataDeletion.${key}`, lang, params);
  const summary = summarizeKnownStorageEntries();
  const repositoryAssessments = Number(repositoryCounts?.repositoryAssessments) || 0;
  const workingFileLinks = Number(repositoryCounts?.workingFileLinks) || 0;
  const total =
    summary.assessment +
    summary.backups +
    summary.transient +
    summary.settings +
    repositoryAssessments +
    workingFileLinks;

  const root = el('div', { className: 'rkf-legal-content' });
  _inventoryRoot = root;
  root.appendChild(el('p', { className: 'rkf-legal-para', text: s('intro') }));
  if (REPOSITORY_INVENTORY_AVAILABLE && repositoryCounts === null) {
    scheduleRepositoryInventory(lang, root);
  }

  if (total === 0) {
    root.appendChild(el('p', { className: 'rkf-legal-para', text: s('emptyState') }));
    return root;
  }

  // Counts alone do not tell the user which category is worth clearing.
  // The byte sizes come from the additive inventory module; the categorisation
  // and the deletion contract here stay unchanged.
  const bytes = summarizeStorageBytes();
  const withSize = (key, n, category) => {
    const label = s(key, { n });
    const size = bytes[category] || 0;
    return size > 0 ? `${label} · ${formatBytes(size)}` : label;
  };

  const list = el('ul', { className: 'rkf-deletion-inventory' });
  list.appendChild(
    el('li', {
      text: withSize('countAssessment', summary.assessment, STORAGE_CATEGORY.ASSESSMENT),
    }),
  );
  if (repositoryAssessments > 0) {
    list.appendChild(
      el('li', {
        attrs: { 'data-deletion-count': 'repository-assessments' },
        text: s('countRepositoryAssessments', { n: repositoryAssessments }),
      }),
    );
  }
  if (workingFileLinks > 0) {
    list.appendChild(
      el('li', {
        attrs: { 'data-deletion-count': 'working-file-links' },
        text: s('countWorkingFileLinks', { n: workingFileLinks }),
      }),
    );
  }
  list.appendChild(
    el('li', { text: withSize('countBackups', summary.backups, STORAGE_CATEGORY.BACKUPS) }),
  );
  if (summary.transient > 0) {
    list.appendChild(
      el('li', { text: withSize('countTransient', summary.transient, STORAGE_CATEGORY.TRANSIENT) }),
    );
  }
  list.appendChild(
    el('li', { text: withSize('countSettings', summary.settings, STORAGE_CATEGORY.SETTINGS) }),
  );
  root.appendChild(list);

  const settingsRow = el('label', { className: 'rkf-deletion-settings-toggle' });
  const checkbox = el('input', { attrs: { type: 'checkbox' } });
  checkbox.checked = _includeSettings;
  checkbox.addEventListener('change', () => {
    _includeSettings = checkbox.checked;
  });
  settingsRow.appendChild(checkbox);
  settingsRow.appendChild(
    el('span', { className: 'rkf-deletion-toggle-label', text: s('includeSettingsLabel') }),
  );
  root.appendChild(settingsRow);

  const exportMode = deletionExportMode();
  if (exportMode === 'portfolioFullBackup') {
    root.appendChild(buildPortfolioExportActions(lang));
  } else if (exportMode) {
    const actionRow = el('div', { className: 'rkf-deletion-actions' });
    const labelKey = exportMode === 'projectFile' ? 'exportFirstProjectFile' : 'exportFirstRawJson';
    const exportBtn = el('button', {
      className: 'rkf-deletion-btn',
      attrs: { type: 'button' },
      text: _exportedOnce ? `${s(labelKey)} ✓` : s(labelKey),
    });
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      let exported = false;
      try {
        if (exportMode === 'projectFile') {
          const result = await downloadProjectFile({ silent: false });
          exported = result?.ok === true;
        } else {
          exported = await exportRawBeforeDeletion(lang);
          if (!exported) exportBtn.textContent = s(labelKey);
        }
      } finally {
        exportBtn.disabled = false;
      }
      if (exported) {
        _exportedOnce = true;
        exportBtn.textContent = `${s(labelKey)} ✓`;
      }
    });
    actionRow.appendChild(exportBtn);
    root.appendChild(actionRow);
  }

  const deleteBtn = el('button', {
    className: 'rkf-deletion-btn rkf-deletion-btn--danger',
    attrs: { type: 'button' },
    text: s('deleteButton'),
  });
  deleteBtn.addEventListener('click', async () => {
    _controller?.setContent(buildConfirmView(lang, await confirmContext(exportMode, lang)));
  });
  root.appendChild(el('div', { className: 'rkf-deletion-actions', children: [deleteBtn] }));

  return root;
}

/**
 * Note of the reset result in the repository branch:
 * the marker state is explained, never a generic failure.
 * - completed, marker pending: `resetMarkerPending`,
 * - completed, the marker identity changed while the purge transaction
 *   opened (residual window): `resetMarkerChangedLate`,
 * - completed, checksums over the deleted data kept until the next start:
 *   `resetMarkerDigestRetained`,
 * - refused verified (nothing deleted): the marker changed while the reset
 *   waited (another tab) `resetMarkerChanged`, otherwise it could neither be
 *   reconciled nor read `resetMarkerSyncPending`,
 * - stopped because the data changed since the counted export (after the
 *   writer quiesce; the console reloads): `backupSourceChangedReload`.
 */
export function resetResultNoteKey(result) {
  const digestRetained =
    result?.ok === true &&
    Array.isArray(result.repository?.retained) &&
    result.repository.retained.includes(RESET_MARKER_SYNC_DIGEST);
  const markerChanged =
    result?.repository?.cause === 'marker-identity-changed' ||
    result?.cause === 'marker-identity-changed';
  if (result?.ok === true) {
    if (result.markerPending === true) return 'resetMarkerPending';
    if (result.repository?.markerIdentityChanged === true) return 'resetMarkerChangedLate';
    return digestRetained ? 'resetMarkerDigestRetained' : null;
  }
  if (result?.reason === 'marker-sync-pending')
    return markerChanged ? 'resetMarkerChanged' : 'resetMarkerSyncPending';
  // Stopped after the writer quiesce: the console reloads (the writers stay
  // quiet), so the note says that and what to do after the reload;
  // `backupSourceChanged` is the text of the confirmation view.
  if (result?.reason === 'backup-source-changed') return 'backupSourceChangedReload';
  return null;
}

/**
 * Confirmation context of the repository branch: the box text (
 * without a complete export in this session the user accepts the loss as
 * well) and, when the repository changed since the counted export
 * the note that the backup no longer covers the current state.
 */
async function confirmContext(exportMode, lang) {
  let note = null;
  if (await backupCreditStale(exportMode)) {
    try {
      note = await portfolioText('backupSourceChanged', {}, lang);
    } catch {
      note = null;
    }
  }
  let ack = null;
  const key = deletionAckKey(exportMode);
  if (key === 'emergencyExportAck' && _emergencyAck) ack = _emergencyAck;
  else if (key) {
    try {
      ack = await portfolioText(
        key,
        _fullBackupAck?.key === key ? _fullBackupAck.params : {},
        lang,
      );
    } catch {
      ack = tFor('dataDeletion.confirmBody', lang);
    }
  }
  return { ack, note, exportMode };
}

function buildConfirmView(lang, { ack = _emergencyAck, note = null, exportMode = null } = {}) {
  const s = (key) => tFor(`dataDeletion.${key}`, lang);
  const root = el('div', { className: 'rkf-legal-content' });

  const backBtn = el('button', {
    className: 'rkf-legal-back',
    attrs: { type: 'button' },
    text: s('back'),
  });
  backBtn.addEventListener('click', () => _controller?.setContent(buildInventoryView(lang)));
  root.appendChild(backBtn);

  root.appendChild(el('h4', { className: 'rkf-legal-section-heading', text: s('confirmHeading') }));
  root.appendChild(el('p', { className: 'rkf-legal-para', text: s('confirmBody') }));
  if (note)
    root.appendChild(
      el('p', {
        className: 'rkf-legal-para',
        text: note,
        attrs: { 'data-deletion-note': 'backup-source-changed', role: 'status' },
      }),
    );

  const confirmBtn = el('button', {
    className: 'rkf-deletion-btn rkf-deletion-btn--danger',
    attrs: { type: 'button' },
    text: s('confirmButton'),
  });
  // Repository branch: after an emergency export, or without a
  // complete export in this session, the user confirms the possible loss
  // before anything is deleted.
  let ackBox = null;
  if (ack) {
    const ackRow = el('label', { className: 'rkf-deletion-settings-toggle' });
    ackBox = el('input', { attrs: { type: 'checkbox' } });
    ackBox.checked = false;
    confirmBtn.disabled = true;
    ackBox.addEventListener('change', () => {
      confirmBtn.disabled = !ackBox.checked;
    });
    ackRow.appendChild(ackBox);
    ackRow.appendChild(el('span', { className: 'rkf-deletion-toggle-label', text: ack }));
    root.appendChild(ackRow);
  }
  confirmBtn.addEventListener('click', async () => {
    if (_deletionInProgress) return;
    if (ackBox && !ackBox.checked) return;
    // Repository branch: the counted export must still
    // describe the data right before the deletion; a new project or a later
    // edit since then asks for the loss again (nothing deleted).
    if ((await backupCreditStale(exportMode))) {
      _controller?.setContent(buildConfirmView(lang, await confirmContext(exportMode, lang)));
      return;
    }
    if (_deletionInProgress) return;
    _deletionInProgress = true;
    _deletionExportMode = exportMode;
    confirmBtn.disabled = true;
    confirmBtn.setAttribute('aria-busy', 'true');
    _controller?.element?.setAttribute('aria-busy', 'true');

    let result;
    try {
      result = await clearKnownStorageDataSafely({
        includeSettings: _includeSettings,
        quiesceWriters: quiesceLocalDeletionWriters,
      });
    } catch (error) {
      result = {
        ok: false,
        reason: 'local-data-deletion-transaction-failed',
        error,
        deletedCount: 0,
        remainingEntries: [],
      };
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.removeAttribute('aria-busy');
      _controller?.element?.removeAttribute('aria-busy');
      _deletionInProgress = false;
    }

    // Repository branch: the marker state of the reset is
    // explained, never a generic failure (reset liveness). Both result views
    // read the note.
    _resultNote = null;
    const noteKey = resetResultNoteKey(result);
    if (noteKey) {
      try {
        _resultNote = await portfolioText(noteKey, {}, lang);
      } catch {
        _resultNote = null;
      }
    }

    if (result?.ok !== true) {
      _controller?.setContent(buildFailureView(lang, result));
      // A quiesce may have completed before deletion or verification failed.
      // Never resume the same in-memory assessment after a destructive boundary:
      // a fresh boot is the only safe successor in every failure phase.
      // Long enough to read the failure note; the button reloads at once.
      controlledReload(8_000);
      return;
    }

    _includeSettings = false;
    _exportedOnce = false;
    _emergencyAck = null;
    _rawExportComplete = false;
    _fullBackupAck = null;
    // Render success only after every exact target cell was read back as absent.
    // Writers deliberately remain quiesced; the fresh boot is the sole successor
    // to the deleted in-memory assessment.
    _controller?.setContent(buildDoneView(lang, result.deletedCount));
    controlledReload();
  });
  root.appendChild(el('div', { className: 'rkf-deletion-actions', children: [confirmBtn] }));

  return root;
}

const NOTHING_DELETED_NOTE_KEYS = new Set([
  'resetMarkerSyncPending',
  'resetMarkerChanged',
  'backupSourceChangedReload',
]);

function buildFailureView(lang, result = {}, note = _resultNote) {
  const s = (key) => tFor(`dataDeletion.${key}`, lang);
  const root = el('div', { className: 'rkf-legal-content' });
  root.setAttribute('role', 'alert');

  // Refused-before-deleting notes (marker or backup source changed) mean
  // nothing was deleted; the heading says so instead of "not verified".
  const nothingDeleted = NOTHING_DELETED_NOTE_KEYS.has(resetResultNoteKey(result));
  root.appendChild(
    el('h4', {
      className: 'rkf-legal-section-heading',
      text: s(nothingDeleted && note ? 'failedHeadingNothingDeleted' : 'failedHeading'),
    }),
  );
  root.appendChild(el('p', { className: 'rkf-legal-para', text: note || s('failedBody') }));
  if (note) root.appendChild(el('p', { className: 'rkf-legal-para', text: s('reloadPending') }));

  const reloadBtn = el('button', {
    className: 'rkf-deletion-btn',
    attrs: { type: 'button' },
    text: s('reloadButton'),
  });
  reloadBtn.addEventListener('click', () => controlledReload(0));

  root.appendChild(
    el('div', {
      className: 'rkf-deletion-actions',
      children: [reloadBtn],
    }),
  );
  root.setAttribute('data-deletion-result', String(result.reason || 'not-verified'));
  return root;
}

function buildDoneView(lang, deletedCount, note = _resultNote) {
  const s = (key, params) => tFor(`dataDeletion.${key}`, lang, params);
  const root = el('div', { className: 'rkf-legal-content' });
  root.appendChild(el('h4', { className: 'rkf-legal-section-heading', text: s('doneHeading') }));
  root.appendChild(
    el('p', { className: 'rkf-legal-para', text: s('doneBody', { n: deletedCount }) }),
  );
  if (note) root.appendChild(el('p', { className: 'rkf-legal-para', text: note }));
  root.appendChild(el('p', { className: 'rkf-legal-para', text: s('reloadPending') }));
  return root;
}

/**
 * Opens the data inventory & deletion modal.
 * @param {{ lang?: 'de'|'en' }} [opts]
 */
export function showDataDeletionConsole(opts = {}) {
  const lang = opts.lang === 'en' ? 'en' : 'de';
  _includeSettings = false;
  _exportedOnce = false;
  _emergencyAck = null;
  _rawExportComplete = false;
  _fullBackupAck = null;
  _resultNote = null;
  _deletionInProgress = false;

  _controller = showModal({
    id: MODAL_ID,
    title: tFor('dataDeletion.title', lang),
    content: buildInventoryView(lang),
    closeable: true,
    buttons: [
      {
        label: tFor('dataDeletion.close', lang),
        class: 'primary',
        onclick: () => {
          closeModal();
          _controller = null;
        },
      },
    ],
    onClose: () => {
      _controller = null;
    },
  });
  return _controller;
}

export function initWindowCompat() {
  if (typeof window !== 'undefined') {
    window.showDataDeletionConsole = showDataDeletionConsole;
  }
}
