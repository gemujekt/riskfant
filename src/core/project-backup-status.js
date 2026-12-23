/**
 * @file core/project-backup-status.js
 *
 * Project-lifecycle-aware persistence for the project backup card.
 * The downloaded file itself is never affected. Only the browser metadata
 * describing the last export of the currently active project lives here.
 */

import { readStorageItem } from './assessment-persistence-port.js';
import { emit } from './events.js';
import { openAssessmentStore, submitWorkingCells } from './persistence/assessment-store.js';

// The status cell is written by repository commits; the result is announced
// only after the commit settled.

export const PROJECT_BACKUP_STATUS_KEY = 'riskfant_project_backup_status_v1';
export const PROJECT_BACKUP_STATUS_SCHEMA_VERSION = 1;
export const PROJECT_BACKUP_STANDALONE_SCOPE = 'standalone';

let invalidatedForCurrentRuntime = false;

// The portfolio repository keeps this cell in the portfolio REGISTRY
// document, not in the project working document (whose validator accepts
// project cells only and refuses this cell as 'invalid-data'). The portfolio
// repository registers the registry route on install; while the repository
// is the authority but not installed, the route is unavailable and the
// status is neither read nor written (fail closed, like the active-project
// pointer).
let registryCellRoute = null;
let registryCellAuthority = false;

/**
 * Register the portfolio registry route of the status cell (`null` = the
 * repository is the authority but not installed). `{ authority: false }`
 * only for test resets.
 * @param {{ read: () => (string|null), write: (raw: string|null) => Promise<{ok:boolean}> }|null} route
 */
export function registerRepositoryBackupStatusCell(route, { authority = true } = {}) {
  registryCellRoute =
    route && typeof route.read === 'function' && typeof route.write === 'function' ? route : null;
  registryCellAuthority = authority === true;
}

function readStatusRaw() {
  if (registryCellAuthority) return registryCellRoute ? registryCellRoute.read() : null;
  return readStorageItem(PROJECT_BACKUP_STATUS_KEY);
}

function submitStatusCell(raw) {
  if (registryCellAuthority) {
    if (!registryCellRoute)
      return Promise.resolve({ ok: false, reason: 'portfolio-repository-unavailable' });
    // Ordering contract: the status settles only after every working-document
    // commit submitted before it.
    // Callers rely on that (a new analysis awaits this clear before it
    // reports ready); without the barrier a pending reset of the previous
    // assessment (for example the GDPR cell) could still be in flight when
    // the page is left and would come back from the emergency journal.
    const store = openAssessmentStore();
    const idle = typeof store.whenIdle === 'function' ? store.whenIdle() : Promise.resolve();
    return Promise.resolve(idle)
      .then(() => registryCellRoute.write(raw))
      .catch((error) => ({ ok: false, reason: 'portfolio-cell-write-threw', error }));
  }
  return submitWorkingCells([{ key: PROJECT_BACKUP_STATUS_KEY, value: raw }], {
    source: 'project-backup-status',
  });
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeScopeKey(value) {
  const normalized = String(value || '').trim();
  return normalized || PROJECT_BACKUP_STANDALONE_SCOPE;
}

function notify(action, ok) {
  emit('project-backup-status-changed', { action, ok });
}

export function readProjectBackupStatus({ scopeKey = PROJECT_BACKUP_STANDALONE_SCOPE } = {}) {
  if (invalidatedForCurrentRuntime) return {};
  try {
    const status = asObject(JSON.parse(readStatusRaw() || '{}'));
    if (
      status.invalidated === true ||
      status.schemaVersion !== PROJECT_BACKUP_STATUS_SCHEMA_VERSION ||
      status.scopeKey !== normalizeScopeKey(scopeKey)
    ) {
      return {};
    }
    return status;
  } catch {
    return {};
  }
}

export function rememberProjectExport({
  at,
  filename,
  projectSchemaVersion,
  projectVersion,
  scopeKey = PROJECT_BACKUP_STANDALONE_SCOPE,
}) {
  const raw = JSON.stringify({
    schemaVersion: PROJECT_BACKUP_STATUS_SCHEMA_VERSION,
    scopeKey: normalizeScopeKey(scopeKey),
    lastExportTriggeredAt: at,
    lastExportFilename: filename,
    projectSchemaVersion: projectSchemaVersion || '',
    projectVersion: projectVersion || '',
  });
  // Resolves with `true` only once the commit is confirmed; the status
  // shows the export only then. A refusal is reported and stays unsaved.
  return submitStatusCell(raw).then((result) => {
    const ok = result?.ok === true;
    if (ok) invalidatedForCurrentRuntime = false;
    notify('remember', ok);
    return ok;
  });
}

/**
 * Remove the export attribution whenever the active project is replaced.
 *
 * The runtime is invalidated before touching storage so an unavailable
 * storage backend can never make the current page advertise another project's
 * export. The result is a promise that resolves `ok: true` only once the
 * removal commit is confirmed.
 */
export function clearProjectBackupStatus() {
  invalidatedForCurrentRuntime = true;
  // The runtime is invalidated synchronously; the removal is a commit.
  return submitStatusCell(null)
    .catch((error) => ({ ok: false, reason: 'commit-threw', error }))
    .then((result) => {
      const ok = result?.ok === true;
      notify('clear', ok);
      return { ...result, ok, submitted: true };
    });
}
