/**
 * @file components/storage-pressure-dialog.js
 * @module components/storage-pressure-dialog
 *
 * The remediation path: shows what occupies local storage, lets the user free
 * space, re-measures after every action and confirms when saving succeeded.
 *
 * DESIGN RULES THAT ARE NOT NEGOTIABLE HERE
 *   1. Largest consumer first. The user is under pressure and should see the
 *      biggest lever without reading a list.
 *   2. Export before remove. Removal without a prior export requires explicit
 *      confirmation - same contract as the existing deletion console.
 *   3. Only genuinely removable rows get a Remove button:
 *        - archived assessments  → removable (registry + snapshot, transactional)
 *        - backup copies         → removable
 *        - the OPEN assessment   → never; it is the work in progress
 *        - pending transfers     → never; they contain unsent changes
 *        - settings              → never here; that is the deletion console's
 *                                  explicit opt-in, and they are a few KB anyway
 *   4. Re-measure after every action. A stale gauge under storage pressure is
 *      worse than no gauge.
 *
 * Security: DOM built via createElement/textContent only, no innerHTML.
 * No inline styles; presentation lives in styles/components.css.
 *
 * TEST HOOKS ARE `data-storage-action`, DELIBERATELY NOT `data-action`.
 *   These buttons carry their own listeners. A `data-action` attribute would
 *   ALSO reach the body-wide delegated dispatcher, which fails loud with a
 *   visible "action unknown" toast for anything not in its registry - the exact
 *   double-dispatch defect documented in portfolio-page.js. Only markup
 *   that is genuinely routed through registerAction() may use `data-action`.
 */


import { t } from '../core/i18n.js';
import { on } from '../core/events.js';
import { showModal } from './modal.js';
import { toast } from './toast.js';
import { rkfConfirmAsync } from './confirm.js';
import { CONSUMER_KIND, buildStorageConsumers } from '../core/storage-inventory.js';
import {
  PRESSURE,
  assessPressure,
  formatBytes,
  invalidateBudgetCache,
} from '../core/storage-budget.js';
import { flushAnalysisStateNow } from '../core/analysis-flush-registry.js';

const MODAL_ID = 'rkf-storage-pressure-dialog';
const MODAL_INTRO_ID = `${MODAL_ID}-intro`;


let _controller = null;
let _blocking = false;
let _recoveryExport = null;
let _recoveryConfirm = null;
let _recoveryValidate = null;
let _returnToEditing = null;
let _recoveryAvailable = false;
let _recoveryCandidate = null;
// Start of the dialog's emergency export per candidate ({ id, startedAt }):
// the confirmed file counts as a backup only for changes recorded before it.
// Kept across a reopened dialog, matched by id.
let _recoveryExportStart = null;
let _recoveryConfirmed = false;
let _recoveryFailed = false;
let _quotaFailure = true;
let _rerender = null;
let _dialogGeneration = 0;
let _failureReason = null;
// The storage status section with the full backup as the first action
// (null while it is not loaded or when its module failed to load).
let _safeguardPanel = null;
// Status-only view of the "Storage status" entry (no
// save failure: no consumer rows, no removal, no retry).
let _statusOnly = false;
// Last known status figures, the token of the newest background refresh
// (older results are dropped) and the storage authority (CUTOVER_STATE of
// storage-status.js). Under an authority marker the localStorage rows are the
// fallback copy and are never offered for removal.
let _safeguardStatus = null;
let _safeguardToken = 0;
let _cutoverState = null;
// The user's request for the repository byte sum
// during a save failure (the dialog then takes the presence probe only).
let _measureRepository = null;

/**
 * Rows the user exported during this dialog session. Used only to keep the
 * "exported ✓" marker across the re-renders that follow every action, so the
 * user does not lose track of what is already safe.
 */
let exportedRows = new Set();

function normalizeDialogOptions({
  blocking = false,
  recoveryAvailable = false,
  recoveryCandidate = null,
  onEmergencyExport = null,
  onConfirmEmergencySaved = null,
  onValidateEmergencySaved = null,
  onReturnToEditing = null,
  quota = true,
  failureReason = null,
  mode = null,
} = {}) {
  const available =
    recoveryAvailable === true &&
    typeof onEmergencyExport === 'function' &&
    typeof onConfirmEmergencySaved === 'function';
  return {
    blocking: blocking === true,
    recoveryAvailable: available,
    recoveryCandidate:
      available && recoveryCandidate && typeof recoveryCandidate === 'object'
        ? recoveryCandidate
        : null,
    onEmergencyExport: available ? onEmergencyExport : null,
    onConfirmEmergencySaved: available ? onConfirmEmergencySaved : null,
    onValidateEmergencySaved:
      available && typeof onValidateEmergencySaved === 'function'
        ? onValidateEmergencySaved
        : available
          ? onConfirmEmergencySaved
          : null,
    onReturnToEditing:
      blocking === true && typeof onReturnToEditing === 'function' ? onReturnToEditing : null,
    quota: quota !== false,
    // Persistence failure class of the caller (persistence error classes, e.g.
    // 'quota', 'aborted', 'writer-conflict'). Without it nothing changes.
    failureReason: typeof failureReason === 'string' && failureReason ? failureReason : null,
    // 'status': opened from the storage status entry, no failure.
    status: mode === 'status',
  };
}

/** No removal offer while freeing space cannot solve the failure, and none
 * under an authority marker: the localStorage rows are then retained copies
 * (the fallback until the user-confirmed purge). The one decision of the
 * status section (removalDecision) fails closed: without the section module
 * or a marker reading nothing is offered for removal. */
function isRemovalOffered() {
  return Boolean(_safeguardPanel?.isRemovalOffered?.(_failureReason, _cutoverState));
}

function dialogTitle() {
  if (_statusOnly && _safeguardPanel) return _safeguardPanel.statusDialogCopy().title;
  return t(
    _blocking
      ? 'storageBudget.blockingDialogTitle'
      : _quotaFailure
        ? 'storageBudget.dialogTitle'
        : 'storageBudget.genericDialogTitle',
  );
}

function syncDialogTitle() {
  const title = _controller?.element?.querySelector?.(`#${MODAL_ID}-title`);
  if (title) title.textContent = dialogTitle();
}

/** Storage status section, loaded on demand. */
async function loadSafeguardPanel() {
  try {
    return await import('../core/persistence/storage-safeguard-panel.js');
  } catch (error) {
    console.warn('[RKF] Storage status section unavailable:', error);
    return null;
  }
}

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  if (opts.text != null) node.textContent = String(opts.text);
  if (opts.children) for (const child of opts.children) node.appendChild(child);
  return node;
}

/**
 * Resolves a snapshot storage key to its owning project.
 */
async function loadProjectResolver() {
  try {
    const [{ KEY_SNAPSHOT_FOR }, store] = await Promise.all([
      import('../portfolio/constants.js'),
      import('../portfolio/projects-store.js'),
    ]);
    const projects = store.listProjects();
    const byKey = new Map(
      projects.map((project) => [
        KEY_SNAPSHOT_FOR(project.id),
        { id: project.id, name: project.name },
      ]),
    );
    return (key) => byKey.get(key) || null;
  } catch {
    return null;
  }
}

function rowLabel(row) {
  switch (row.kind) {
    case CONSUMER_KIND.PROJECT:
      return row.label;
    case CONSUMER_KIND.LIVE:
      return t('storageBudget.rowLive');
    case CONSUMER_KIND.BACKUPS:
      return t('storageBudget.rowBackups');
    case CONSUMER_KIND.TRANSIENT:
      return t('storageBudget.rowTransient');
    case CONSUMER_KIND.SETTINGS:
      return t('storageBudget.rowSettings');
    default:
      return t('storageBudget.rowOther');
  }
}

function rowHint(row) {
  if (row.kind === CONSUMER_KIND.LIVE) return t('storageBudget.rowLiveHint');
  if (row.kind === CONSUMER_KIND.TRANSIENT) return t('storageBudget.rowTransientHint');
  return '';
}

/** Only archived assessments and backup copies may be removed from here. */
function isRemovable(row) {
  return (
    isRemovalOffered() && (row.kind === CONSUMER_KIND.PROJECT || row.kind === CONSUMER_KIND.BACKUPS)
  );
}

function isExportable(row) {
  return row.kind === CONSUMER_KIND.PROJECT && Boolean(row.projectId);
}

/**
 * Exports one assessment so it can be RESTORED later.
 *
 * Deliberately `exportProject()` from the portfolio export/import pair, not
 * `downloadProjectRecoveryBackup()`. The latter writes a raw
 * `riskfant-portfolio-assessment-recovery` envelope that has no importer anywhere
 * in the product - it is a support/repair escape hatch. Offering it as "export
 * before you delete" would hand the user a file they cannot get back in, which
 * is worse than offering no export at all.
 *
 * `exportProject()` produces the same artefact as the assessment's own
 * kebab-menu export and is accepted by `showImportDialog()` /
 * `commitImport()`, so the round trip is closed.
 */
async function exportRow(row) {
  const module = await import('../portfolio/export-import.js');
  return module.exportProject(row.projectId);
}

async function removeRow(row) {
  if (row.kind === CONSUMER_KIND.PROJECT && row.projectId) {
    // The working-file link (file handle, private key of an encrypted
    // working file) is removed together with the project.
    const { deleteProjectWithWorkingFileLink } = await import('../portfolio/project-delete.js');
    const result = await deleteProjectWithWorkingFileLink(row.projectId);
    // A delete that leaves copies behind says so (with a retry).
    if (result?.ok === true && result.complete === false) {
      try {
        const notice = await import('../portfolio/portfolio-delete-notice.js');
        notice.announcePortfolioDeleteResult(result);
      } catch (error) {
        console.warn('[storage-pressure] delete notice failed:', error);
      }
    }
    return { ok: result?.ok === true, reason: result?.reason };
  }
  // Backup copies live in plain keys; removing them needs no transaction.
  try {
    for (const key of row.keys) localStorage.removeItem(key);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error?.name || 'remove-failed' };
  }
}

/**
 * Rebuilds the assessment overview so its storage notice reflects the cleanup
 * that just happened. No-op when the overview is not mounted (the dialog is
 * also reachable from inside an open assessment).
 */
async function refreshOverviewIfMounted() {
  if (!document.querySelector('.portfolio-wrap')) return;
  try {
    const page = await import('../portfolio/portfolio-page.js');
    page.renderPortfolio();
  } catch {
    /* The dialog's own readout is already correct; this is a courtesy refresh. */
  }
}

function buildGauge(pressure) {
  const gauge = el('div', {
    className: 'rkf-storage-gauge',
    attrs: { 'data-level': pressure.level },
  });
  gauge.appendChild(
    el('span', {
      className: 'rkf-storage-gauge__used',
      text: t('storageBudget.used', { size: formatBytes(pressure.usedBytes) }),
    }),
  );
  const levelKey =
    pressure.level === PRESSURE.RED
      ? 'storageBudget.levelRed'
      : pressure.level === PRESSURE.AMBER
        ? 'storageBudget.levelAmber'
        : pressure.level === PRESSURE.GREEN
          ? 'storageBudget.levelGreen'
          : null;
  if (levelKey) {
    gauge.appendChild(el('span', { className: 'rkf-storage-gauge__level', text: t(levelKey) }));
  }
  return gauge;
}

function buildRow(row, rerender) {
  const item = el('li', { className: 'rkf-storage-row', attrs: { 'data-kind': row.kind } });

  const head = el('div', { className: 'rkf-storage-row__head' });
  head.appendChild(el('span', { className: 'rkf-storage-row__label', text: rowLabel(row) }));
  head.appendChild(
    el('span', { className: 'rkf-storage-row__size', text: formatBytes(row.bytes) }),
  );
  item.appendChild(head);

  const hint = rowHint(row);
  if (hint) item.appendChild(el('p', { className: 'rkf-storage-row__hint', text: hint }));

  if (!isRemovable(row) && !isExportable(row)) return item;

  const actions = el('div', { className: 'rkf-storage-row__actions' });

  if (isExportable(row)) {
    const exportBtn = el('button', {
      className: 'rkf-storage-btn',
      attrs: { type: 'button', 'data-storage-action': 'export-row' },
      text: exportedRows.has(row.keys.join('|'))
        ? `${t('storageBudget.exportAction')} ✓`
        : t('storageBudget.exportAction'),
    });
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      let result = null;
      try {
        result = await exportRow(row);
      } catch (error) {
        result = { ok: false, reason: error?.message || 'export-failed' };
      } finally {
        exportBtn.disabled = false;
      }
      // A missing download is not a comprehensible failure signal - and here it
      // matters more than usual, because the next thing the user does is delete.
      if (result?.ok === false) {
        toast(t('storageBudget.exportFailed', { label: rowLabel(row) }), 'error', 0);
        return;
      }
      exportBtn.textContent = `${t('storageBudget.exportAction')} ✓`;
      exportedRows.add(row.keys.join('|'));
    });
    actions.appendChild(exportBtn);
  }

  if (isRemovable(row)) {
    const removeBtn = el('button', {
      className: 'rkf-storage-btn rkf-storage-btn--danger',
      attrs: { type: 'button', 'data-storage-action': 'remove-row' },
      text: t('storageBudget.removeAction'),
    });
    removeBtn.addEventListener('click', async () => {
      const label = rowLabel(row);
      const confirmed = await rkfConfirmAsync({
        title: t('storageBudget.removeAction'),
        body: t('storageBudget.removeConfirm', { label }),
        icon: 'danger',
        confirmLabel: t('storageBudget.removeAction'),
        // Without this the shared confirm component falls back to its English
        // default ("Cancel") inside a German UI.
        cancelLabel: t('storageBudget.cancel'),
        confirmClass: 'danger',
      });
      if (!confirmed) return;
      // The authority may have changed while the dialog was open (cutover in
      // this session): decide again right before the write.
      if (_safeguardPanel) _cutoverState = await _safeguardPanel.readCutoverState();
      if (!isRemovable(row)) {
        await rerender();
        return;
      }
      removeBtn.disabled = true;
      const result = await removeRow(row);
      // The measurement must never outlive the mutation it describes.
      invalidateBudgetCache();
      // The overview behind this dialog still shows the pre-cleanup verdict.
      // Leaving a red "storage full" notice standing after the user has just
      // freed space is the most confusing possible outcome of a successful
      // action, so the list is rebuilt too - but only when it is actually
      // mounted.
      if (result.ok) await refreshOverviewIfMounted();
      if (result.ok) {
        toast(t('storageBudget.removed', { label, size: formatBytes(row.bytes) }), 'success');
      } else {
        toast(t('storageBudget.removeFailed', { label }), 'error');
        removeBtn.disabled = false;
      }
      await rerender();
    });
    actions.appendChild(removeBtn);
  }

  item.appendChild(actions);
  return item;
}

/**
 * Emergency export of the current in-memory state with the dialog's
 * candidate/confirmation flow. Used by the emergency button and the status
 * section.
 */
async function runEmergencyExport(rerender) {
  let result = null;
  const startedAt = Date.now();
  try {
    result = _recoveryExport
      ? await _recoveryExport()
      : { ok: false, reason: 'recovery-export-unavailable' };
  } catch (error) {
    result = { ok: false, error };
  }
  if (result?.ok !== true) {
    _recoveryFailed = true;
    if (result?.userNotified !== true) {
      toast(t('storageBudget.emergencyExportFailed'), 'error', 0);
    }
    await rerender({ focusSelector: '[data-storage-action="return-to-editing"]' });
    return result;
  }
  if (!result.recoveryCandidate) {
    _recoveryFailed = true;
    if (result?.userNotified !== true) {
      toast(t('storageBudget.emergencyExportRevisionChanged'), 'error', 0);
    }
    await rerender({ focusSelector: '[data-storage-action="return-to-editing"]' });
    return result;
  }
  _recoveryFailed = false;
  _recoveryCandidate = result.recoveryCandidate;
  _recoveryExportStart = { id: String(result.recoveryCandidate?.id || ''), startedAt };
  _recoveryConfirmed = false;
  await rerender({
    focusSelector: '[data-storage-action="confirm-emergency-saved"]',
  });
  return result;
}

function buildRecoveryPanel(rerender) {
  const panel = el('section', {
    className: 'rkf-storage-recovery',
    attrs: {
      'data-storage-recovery': 'true',
      'aria-label': t(
        _recoveryAvailable
          ? 'storageBudget.emergencyExportAction'
          : 'storageBudget.emergencyRecoveryUnavailableLabel',
      ),
    },
  });

  const appendReturnToEditing = () => {
    if (!_blocking || typeof _returnToEditing !== 'function') return;
    panel.appendChild(
      el('p', {
        className: 'rkf-legal-para rkf-storage-recovery__return-hint',
        text: t('storageBudget.returnToEditingHint'),
      }),
    );
    const returnBtn = el('button', {
      className: 'rkf-storage-btn',
      attrs: {
        type: 'button',
        'data-storage-action': 'return-to-editing',
      },
      text: t('storageBudget.returnToEditingAction'),
    });
    returnBtn.addEventListener('click', async () => {
      returnBtn.disabled = true;
      returnBtn.setAttribute('aria-busy', 'true');
      let result = null;
      try {
        result = await _returnToEditing();
      } catch (error) {
        result = { ok: false, error };
      } finally {
        returnBtn.disabled = false;
        returnBtn.removeAttribute('aria-busy');
      }
      if (result?.ok !== true) {
        toast(t('storageBudget.returnToEditingFailed'), 'error', 0);
        return;
      }
      closeStoragePressureDialog();
    });
    panel.appendChild(returnBtn);
  };

  if (!_recoveryAvailable) {
    panel.appendChild(
      el('p', {
        className: 'rkf-legal-para',
        text: t('storageBudget.emergencyExportUnavailable'),
      }),
    );
    appendReturnToEditing();
    return panel;
  }

  const exportBtn = el('button', {
    className: 'rkf-storage-btn rkf-storage-btn--primary',
    attrs: {
      type: 'button',
      'data-storage-action': 'emergency-export',
    },
    text: _recoveryCandidate
      ? t('storageBudget.emergencyExportAgainAction')
      : t('storageBudget.emergencyExportAction'),
  });
  exportBtn.addEventListener('click', async () => {
    exportBtn.disabled = true;
    exportBtn.setAttribute('aria-busy', 'true');
    try {
      await runEmergencyExport(rerender);
    } finally {
      exportBtn.disabled = false;
      exportBtn.removeAttribute('aria-busy');
    }
  });
  panel.appendChild(exportBtn);

  if (_recoveryFailed) appendReturnToEditing();

  if (_recoveryCandidate && !_recoveryConfirmed) {
    const confirmBtn = el('button', {
      className: 'rkf-storage-btn',
      attrs: {
        type: 'button',
        'data-storage-action': 'confirm-emergency-saved',
      },
      text: t('storageBudget.emergencyConfirmSavedAction'),
    });
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      confirmBtn.setAttribute('aria-busy', 'true');
      const candidate = _recoveryCandidate;
      const exportStart = _recoveryExportStart;
      let result = null;
      try {
        result = _recoveryConfirm
          ? await _recoveryConfirm(candidate)
          : { ok: false, reason: 'recovery-confirmation-unavailable' };
      } catch (error) {
        result = { ok: false, error };
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.removeAttribute('aria-busy');
      }
      if (result?.ok !== true) {
        _recoveryCandidate = null;
        _recoveryConfirmed = false;
        if (result?.userNotified !== true) {
          toast(t('storageBudget.emergencyConfirmationStale'), 'error', 0);
        }
        await rerender({ focusSelector: '[data-storage-action="emergency-export"]' });
        return;
      }
      _recoveryConfirmed = true;
      // A confirmed emergency file is recorded as a backup and restarts the
      // reminder.
      // The export start and the file's working revision are passed on: a
      // change recorded since the export stays pending.
      const startedAt =
        exportStart && exportStart.id && exportStart.id === String(candidate?.id || '')
          ? exportStart.startedAt
          : undefined;
      void Promise.resolve(
        _safeguardPanel?.noteEmergencyBackupConfirmed?.({ candidate, startedAt }),
      ).catch(() => {});
      await rerender({
        focusSelector: '[data-storage-action="continue-after-recovery"]',
      });
    });
    panel.appendChild(confirmBtn);
  }

  if (_blocking && _recoveryConfirmed) {
    const continueBtn = el('button', {
      className: 'rkf-storage-btn',
      attrs: {
        type: 'button',
        'data-storage-action': 'continue-after-recovery',
      },
      text: t('storageBudget.continueAfterRecoveryAction'),
    });
    continueBtn.addEventListener('click', async () => {
      // Revalidate on the final click: an edit can invalidate the confirmed
      // revision while this already-rendered button is still visible.
      const result = _recoveryValidate
        ? await _recoveryValidate(_recoveryCandidate)
        : { ok: false, reason: 'recovery-confirmation-unavailable' };
      if (result?.ok !== true) {
        _recoveryCandidate = null;
        _recoveryConfirmed = false;
        // Say why the button disappears instead of silently re-rendering.
        toast(t('storageBudget.emergencyConfirmationStale'), 'error', 0);
        await rerender({ focusSelector: '[data-storage-action="emergency-export"]' });
        return;
      }
      closeStoragePressureDialog();
    });
    panel.appendChild(continueBtn);
  }
  return panel;
}

function buildView(rows, pressure, rerender, safeguard = null) {
  const root = el('div', { className: 'rkf-legal-content' });
  const statusOnly = _statusOnly && Boolean(_safeguardPanel);

  const introKey = !_quotaFailure
    ? _blocking
      ? _recoveryAvailable
        ? 'storageBudget.blockingGenericDialogIntro'
        : 'storageBudget.blockingGenericDialogIntroUnavailable'
      : _recoveryAvailable
        ? 'storageBudget.genericDialogIntro'
        : 'storageBudget.genericDialogIntroUnavailable'
    : _blocking
      ? _recoveryAvailable
        ? 'storageBudget.blockingDialogIntro'
        : 'storageBudget.blockingDialogIntroUnavailable'
      : pressure.level === PRESSURE.RED || pressure.level === PRESSURE.AMBER
        ? _recoveryAvailable
          ? 'storageBudget.dialogIntro'
          : 'storageBudget.dialogIntroUnavailable'
        : 'storageBudget.dialogIntroHealthy';
  root.appendChild(
    el('p', {
      className: 'rkf-legal-para',
      attrs: { id: MODAL_INTRO_ID },
      text: statusOnly ? _safeguardPanel.statusDialogCopy().intro : t(introKey),
    }),
  );
  // Storage status first, its first control is the full
  // backup. The emergency export stays available below it.
  if (_safeguardPanel && safeguard) {
    root.appendChild(
      _safeguardPanel.buildSafeguardSection(safeguard, {
        failureReason: _failureReason,
        emergencyExport:
          _recoveryAvailable && _recoveryExport ? () => runEmergencyExport(rerender) : null,
        onMeasure: _measureRepository,
      }),
    );
  }
  if (_blocking || _recoveryAvailable) root.appendChild(buildRecoveryPanel(rerender));
  if (_quotaFailure && !statusOnly) {
    // Under a confirmed authority marker the gauge below measures
    // localStorage (settings, lease, marker and retained copies),
    // separately from the current repository assessments.
    if (_safeguardPanel && _cutoverState === 'committed')
      root.appendChild(_safeguardPanel.buildLocalGaugeNote());
    root.appendChild(buildGauge(pressure));
    if (
      _safeguardPanel &&
      _safeguardPanel.removalDecision(null, _cutoverState).blockedBy === 'cutover' &&
      rows.some((row) => row.kind === CONSUMER_KIND.PROJECT || row.kind === CONSUMER_KIND.BACKUPS)
    )
      root.appendChild(_safeguardPanel.buildKeptRowsNote());

    if (rows.length === 0) {
      root.appendChild(
        el('p', { className: 'rkf-legal-para', text: t('storageBudget.emptyState') }),
      );
    } else {
      root.appendChild(
        el('h4', {
          className: 'rkf-legal-section-heading',
          text: t('storageBudget.consumersHeading'),
        }),
      );
      const list = el('ul', { className: 'rkf-storage-consumers' });
      for (const row of rows) list.appendChild(buildRow(row, rerender));
      root.appendChild(list);
    }
  }

  // Nothing failed in the status-only view: no retry, the Close button stays.
  if (statusOnly) return root;

  const footer = el('div', { className: 'rkf-storage-footer' });

  const retryBtn = el('button', {
    className: 'rkf-storage-btn rkf-storage-btn--primary',
    attrs: { type: 'button', 'data-storage-action': 'retry-save' },
    text: t('storageBudget.retryAction'),
  });
  retryBtn.addEventListener('click', async () => {
    retryBtn.disabled = true;
    let result = null;
    try {
      result = await flushAnalysisStateNow('storage-pressure-retry');
    } finally {
      retryBtn.disabled = false;
    }
    invalidateBudgetCache();
    if (result?.ok === false) {
      toast(
        t(
          _quotaFailure
            ? 'storageBudget.retryStillFailing'
            : 'storageBudget.retryGenericStillFailing',
        ),
        'error',
      );
      await rerender();
      return;
    }
    // Closing the loop: the user acted, and learns it worked.
    toast(t('storageBudget.retrySucceeded'), 'success');
    closeStoragePressureDialog();
  });
  footer.appendChild(retryBtn);

  root.appendChild(footer);
  return root;
}

/**
 * Opens the storage remediation dialog.
 * @returns {Promise<object|null>} the modal controller
 */
export async function showStoragePressureDialog(options = {}) {
  if (typeof document === 'undefined') return null;

  const requested = normalizeDialogOptions(options);
  // The status entry never downgrades an open dialog (a failure keeps its
  // recovery path); it only brings the open one back.
  if (requested.status && _controller) return _controller;
  const updatingOpenDialog = Boolean(_controller);
  _recoveryAvailable = requested.recoveryAvailable;
  _recoveryExport = requested.onEmergencyExport;
  _recoveryConfirm = requested.onConfirmEmergencySaved;
  _recoveryValidate = requested.onValidateEmergencySaved;
  _returnToEditing = requested.onReturnToEditing;
  _recoveryCandidate = requested.recoveryCandidate;
  if (!updatingOpenDialog) {
    _recoveryConfirmed = false;
    _recoveryFailed = false;
  }
  // Read before the update: was the open dialog the status view?
  const wasStatusView = Boolean(_controller) && _statusOnly && !_blocking && !_failureReason;
  _quotaFailure = requested.quota;
  _failureReason = requested.failureReason;
  _statusOnly = requested.status;
  if (_controller && (!requested.blocking || _blocking)) {
    // A save failure reaching the open status view: the full byte sum it
    // started is aborted (no cursor scan in failure mode); the refresh takes
    // the presence probe afresh. Only on that transition:
    // a further failure while the failure view is open keeps the byte sum
    // the user asked for.
    if (wasStatusView && (_failureReason || _blocking)) _safeguardPanel?.abortRepositoryReading?.();
    // Never waits for the status scan (rerender refreshes in the background).
    await _rerender?.();
    return _controller;
  }

  // Escalating an already-open informational dialog replaces it with a
  // non-dismissible recovery gate. The generation guard prevents the delayed
  // close callback of the old modal from clearing the new controller.
  _blocking = requested.blocking;
  exportedRows = new Set();
  const resolveProject = await loadProjectResolver();
  _safeguardPanel =
    await loadSafeguardPanel();
  // Only a newly opened dialog starts a fresh backup session. Escalating an
  // open dialog to the blocking gate continues the same session, so the result
  // of the backup the user just ran stays announced in the replacement.
  if (!updatingOpenDialog) _safeguardPanel?.resetSafeguardSession();
  // The authority marker decides whether localStorage rows may be removed; a
  // synchronous marker read, no database access.
  _cutoverState = _safeguardPanel ? await _safeguardPanel.readCutoverState() : null;
  _safeguardStatus = _safeguardPanel ? _safeguardPanel.pendingSafeguardStatus() : null;
  _safeguardToken += 1;
  const generation = ++_dialogGeneration;

  const collect = () => {
    invalidateBudgetCache();
    return {
      rows: buildStorageConsumers(resolveProject ? { resolveProject } : {}),
      pressure: assessPressure({ force: true }),
    };
  };

  // Synchronous view from the last known status; never waits for a scan.
  const applyView = ({ focusSelector = null } = {}) => {
    if (!_controller) return;
    const activeAction =
      _controller.element?.contains?.(document.activeElement) &&
      document.activeElement?.getAttribute?.('data-storage-action');
    const next = collect();
    // A failure arriving while the status view is open turns it into the
    // failure view, title included.
    if (_safeguardPanel) syncDialogTitle();
    _controller.setContent(buildView(next.rows, next.pressure, rerender, _safeguardStatus));
    if (focusSelector || activeAction) {
      // Content replacement detaches the focused control. Restore its action
      // immediately in the attached replacement, before default modal focus
      // can select the persisted-only backup during a frame without focus.
      const target = focusSelector
        ? _controller?.element?.querySelector(focusSelector)
        : [...(_controller?.element?.querySelectorAll?.('[data-storage-action]') || [])].find(
            (candidate) => candidate.getAttribute('data-storage-action') === activeAction,
          );
      target?.focus();
    }
  };
  // Background refresh of the status figures. Only the newest refresh of the
  // dialog that started it may apply its result, so an older, slower reading
  // never overwrites a newer view. The repository reading is shared and
  // throttled by the panel (readRepositoryReading): rerenders after row
  // actions, language switches or repeated failures reuse it instead of
  // scanning again. The byte sum (batched cursor) is taken
  // in the status view only; during a save failure the presence probe only,
  // the byte sum on the user's request (`full`, `force`).
  const refreshSafeguard = ({ full, force = false } = {}) => {
    if (!_safeguardPanel) return;
    const token = ++_safeguardToken;
    const controller = _controller;
    const wantFull =
      typeof full === 'boolean' ? full : _statusOnly && !_blocking && !_failureReason;
    void _safeguardPanel
      .collectSafeguardStatus({ full: wantFull, force })
      .then((status) => {
        if (token !== _safeguardToken || !controller || controller !== _controller) return;
        _safeguardStatus = status;
        if (typeof status?.cutover === 'string') _cutoverState = status.cutover;
        applyView();
      })
      .catch((error) => console.warn('[RKF] Storage status refresh failed:', error));
  };
  _measureRepository =
    () => {
          if (!_safeguardPanel || !_controller || _safeguardStatus?.measuring === true) return;
          _safeguardStatus = { ...(_safeguardStatus || {}), measuring: true };
          applyView({ focusSelector: '[data-storage-action="measure-repository"]' });
          refreshSafeguard({ full: true, force: true });
        };
  const rerender = async (options = {}) => {
    applyView(options);
    refreshSafeguard();
  };
  _rerender = rerender;

  const initial = collect();

  _controller = showModal({
    id: MODAL_ID,
    title: dialogTitle(),
    content: buildView(initial.rows, initial.pressure, rerender, _safeguardStatus),
    closeable: !_blocking,
    buttons: _blocking
      ? []
      : [
          {
            label: t('storageBudget.close'),
            class: 'secondary',
            onclick: () => {
              closeStoragePressureDialog();
            },
          },
        ],
    onClose: () => {
      if (generation !== _dialogGeneration) return;
      _controller = null;
      _blocking = false;
      _recoveryExport = null;
      _recoveryConfirm = null;
      _recoveryValidate = null;
      _returnToEditing = null;
      _recoveryAvailable = false;
      _recoveryCandidate = null;
      _recoveryConfirmed = false;
      _recoveryFailed = false;
      _quotaFailure = true;
      _failureReason = null;
      _statusOnly = false;
      _safeguardStatus = null;
      _safeguardToken += 1;
      _measureRepository = null;
      _rerender = null;
      // A byte sum scan nobody else waits for ends with
      // the dialog (no IndexedDB connection kept open for a closed dialog).
      _safeguardPanel?.abortRepositoryReading?.();
    },
  });
  if (_blocking) {
    _controller.element.setAttribute('role', 'alertdialog');
    _controller.element.setAttribute('data-storage-blocking', 'true');
  }
  _controller.element.setAttribute('aria-describedby', MODAL_INTRO_ID);
  if (_blocking && _recoveryAvailable) {
    // The emergency export includes the volatile edit. The repository backup
    // above it contains only confirmed revisions, so it must not take the
    // initial keyboard focus in a save-failure recovery gate.
    const controller = _controller;
    requestAnimationFrame(() => {
      // showModal opens its overlay in the preceding frame callback; focus
      // cannot enter this control while the new overlay is still hidden.
      if (
        _controller !== controller ||
        !controller.overlay.isConnected ||
        controller.element.closest('[inert]')
      )
        return;
      controller.element.querySelector('[data-storage-action="emergency-export"]')?.focus();
    });
  }
  // The dialog is open with the full backup usable; the figures follow.
  refreshSafeguard();
  return _controller;
}

export function closeStoragePressureDialog() {
  const controller = _controller;
  if (!controller) return false;
  _controller = null;
  _blocking = false;
  _recoveryExport = null;
  _recoveryConfirm = null;
  _recoveryValidate = null;
  _returnToEditing = null;
  _recoveryAvailable = false;
  _recoveryCandidate = null;
  _recoveryConfirmed = false;
  _recoveryFailed = false;
  _quotaFailure = true;
  _failureReason = null;
  _statusOnly = false;
  _safeguardStatus = null;
  _safeguardToken += 1;
  _measureRepository = null;
  _rerender = null;
  _safeguardPanel?.abortRepositoryReading?.();
  controller.close();
  return true;
}

export function invalidateStorageRecoveryCandidate() {
  const hadRecovery = Boolean(_recoveryCandidate || _recoveryConfirmed);
  _recoveryCandidate = null;
  _recoveryConfirmed = false;
  if (_controller && _rerender) {
    void _rerender({ focusSelector: '[data-storage-action="emergency-export"]' });
  }
  return hadRecovery;
}

on('language-changed', () => {
  if (!_controller || !_rerender) return;
  syncDialogTitle();
  void _rerender();
});
