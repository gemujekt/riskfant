/** Full backup of the assessment repository. One entry point for the
 * storage status and the backup reminder. The strategy follows the authority
 * marker (CUTOVER_STATE, storage-status.js):
 *
 *   committed     marker state 'indexeddb': the repository is the authority.
 *                 The registered provider (portfolio full backup built from
 *                 the repository) exports it; without one, the read-only
 *                 repository export of this build's own scope
 *                 (offline-repository-rescue.js, restorable through "Back up
 *                 & restore"). It contains the last saved state.
 *   pending       marker state 'prepared': the publication is not confirmed.
 *                 The read-only inspection decides: a published repository
 *                 (marker confirmation outstanding) gives the repository
 *                 copy, which never counts as a backup for the reminder; any
 *                 other answer is refused ('cutover-pending').
 *   none/unknown  no marker or an unreadable one: refused.
 *
 * The export reads the stored state, so the open assessment is flushed
 * first. A failed flush or a change during the export leaves unsaved input
 * outside the file: the result is marked (savedStateOnly /
 * changedDuringBackup) and does not count. The reminder keeps every change
 * recorded after the backup started (recordBackupCompleted always receives
 * startedAt), including changes of another tab or writer of the scope that
 * this page's revision does not see.
 *
 * The authority marker is read again after the export: a change of state or
 * migration id meanwhile marks the result `authorityChanged`, which never
 * counts.
 *
 * Only a complete, current backup restarts the backup reminder of this
 * build's scope (backup-reminder.js, countsAsCompleteBackup). No strategy
 * writes to the assessment database or to assessment cells.
 */
import { recordBackupCompleted } from '../backup-reminder.js';
import { flushAnalysisStateNow } from '../analysis-flush-registry.js';
import { CUTOVER_STATE, describeCutoverState } from './storage-status.js';

// Repository modules are loaded on demand (never statically imported outside
// src/core/persistence's repository set).
const loadAuthority = () => import('./storage-authority.js');

export const FULL_BACKUP_KIND = Object.freeze({
  PROVIDER: 'provider',
  REPOSITORY: 'repository',
  EMERGENCY: 'emergency',
});

/** Follow-up the UI names when no full backup could be provided. */
export const FULL_BACKUP_USER_ACTION = Object.freeze({
  CLOSE_ASSESSMENT: 'close-assessment',
  USE_EMERGENCY: 'use-emergency',
});

let registeredProvider = null;

// An interface shell may count its own confirmed saves. The backup and the
// reminder (storage-safeguard.js) read the same counter, so a revision noted
// by one can be compared by the other.
let revisionSource = null;
export function registerWorkingRevisionSource(source) {
  revisionSource = typeof source === 'function' ? source : null;
  return Boolean(revisionSource);
}
export const registeredWorkingRevisionSource = () => revisionSource;

/**
 * `provider({ cutover, cutoverPending })` resolves to
 * `{ ok, filename?, fileCount?, partial?, omitted?, assessmentCount?,
 * restorableCount?, notRestorable?, reason? }` after offering the download.
 * The provider exports the repository and is called only when the repository
 * is the copy to save: marker confirmed, or marker prepared with a published
 * repository (boot inspection). A result under a prepared marker is marked
 * `cutoverPending` and never counts as a backup.
 * runFullBackup flushes the open assessment before it runs and treats
 * the result as the saved state unless the provider reports
 * `savedStateOnly: false`.
 * Returns a function that removes exactly this provider again.
 */
export function registerFullBackupProvider(provider) {
  if (typeof provider !== 'function') throw new TypeError('full backup provider required');
  registeredProvider = provider;
  return () => {
    if (registeredProvider === provider) registeredProvider = null;
  };
}

/** This build's own repository scope; null instead of a fallback to a
 * shared scope. */
export async function ownOfflineAssessmentScope() {
  const { buildRiskfantAssessmentScope } = await loadAuthority();
  return buildRiskfantAssessmentScope();
}

/** Scope key of this build's backup reminder state (backup-reminder.js);
 * null when the build has no own scope. */
export async function ownReminderScopeKey() {
  try {
    const scope = await ownOfflineAssessmentScope();
    if (!scope) return null;
    const { assessmentScopeKey } = await import('./assessment-repository.js');
    return assessmentScopeKey(scope);
  } catch {
    return null;
  }
}

function appVersion() {
  /* global __RKF_BRAND__ */
  return typeof __RKF_BRAND__ !== 'undefined'
    ? String(__RKF_BRAND__?.meta?.version || 'unknown')
    : 'unknown';
}

function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

async function repositoryBackup() {
  const scope = await ownOfflineAssessmentScope();
  if (!scope) return { ok: false, reason: 'repository-backup-scope-required' };
  const { exportOfflineRepositoryRescue } = await import('./offline-repository-rescue.js');
  const result = await exportOfflineRepositoryRescue({ scope, appVersion: appVersion() });
  if (!result.ok) return { ok: false, reason: result.reason || 'repository-backup-failed' };
  // Loaded on demand: the file-name helpers pull in export modules this persistence layer does not
  // need at boot.
  const [{ buildPortfolioFilename }, { exportFileLabel }] = await Promise.all([
    import('../../export/utils.js'),
    import('../../export/export-file-names.js'),
  ]);
  const filename = buildPortfolioFilename(exportFileLabel(null, 'rawBackup'), 'json');
  downloadText(result.text, filename);
  return {
    ok: true,
    kind: FULL_BACKUP_KIND.REPOSITORY,
    filename,
    partial: result.partial === true,
    omitted: Number(result.omitted) || 0,
    missing: result.missing || [],
    // The export reads the repository; unsaved input is not in it.
    savedStateOnly: true,
  };
}

/**
 * Default export barrier: flush the open assessment before an export of the
 * stored state. Without an open assessment there is nothing to flush (a
 * forced flush would commit the empty working window).
 * @returns {Promise<{ ok: boolean, flushed: boolean, reason?: string }>}
 */
async function flushOpenAssessment() {
  const { getActiveProjectId } = await import('../../portfolio/projects-store.js');
  if (!getActiveProjectId()) return { ok: true, flushed: false };
  try {
    const result = await flushAnalysisStateNow('full-backup');
    if (result?.ok === true) return { ok: true, flushed: result.skipped !== true };
    return { ok: false, flushed: false, reason: result?.reason || 'autosave-flush-not-confirmed' };
  } catch (error) {
    return { ok: false, flushed: false, reason: error?.name || 'autosave-flush-failed' };
  }
}

/** Working revision of the open assessment (null when not readable). */
async function readWorkingRevision() {
  try {
    // The overview has no editable assessment. Settling the repository can
    // refresh the detached analysis coordinator, which is not a new input
    // and must not invalidate a complete portfolio backup. The provider
    // still compares every document revision and registry row.
    const { getActiveProjectId } = await import('../../portfolio/projects-store.js');
    if (!getActiveProjectId()) return null;
    const read =
      revisionSource ||
      (await import('../analysis-working-revision.js')).getAnalysisWorkingRevision;
    const revision = read();
    return Number.isSafeInteger(revision) ? revision : null;
  } catch {
    return null;
  }
}

/** Can every assessment be restored from the file(s) of a full backup result? */
export function holdsEveryAssessment(result) {
  return (
    result?.ok === true &&
    result.partial !== true &&
    !(Number(result.omitted) > 0) &&
    !(Number(result.restorableCount) < Number(result.assessmentCount))
  );
}

/**
 * Does a full backup result stand for a complete, current copy outside the
 * browser? Only then the reminder cycle restarts.
 *   - partial / omitted records, assessments that cannot be restored: entries
 *     are missing from the file (holdsEveryAssessment);
 *   - savedStateOnly while saving fails or the flush failed: unsaved input is
 *     not in the file;
 *   - changedDuringBackup: an edit arrived while the file was built;
 *   - cutoverPending: the publication is not confirmed, which copy is complete is
 *     not settled;
 *   - authorityChanged: the storage authority changed while the file was
 *     built, it may be the copy of the previous authority;
 *   - an emergency file: counted after the user's confirmation, not here.
 */
export function countsAsCompleteBackup(result, { failureActive = false } = {}) {
  if (!holdsEveryAssessment(result)) return false;
  if (result.kind === FULL_BACKUP_KIND.EMERGENCY || result.awaitingConfirmation === true)
    return false;
  if (result.savedStateOnly === true && failureActive) return false;
  if (result.changedDuringBackup === true || result.cutoverPending === true) return false;
  if (result.authorityChanged === true) return false;
  return true;
}

/** Identity of the storage authority for the TOCTOU check: state and
 * migration id of the marker (null when unreadable). */
function authorityIdentity(authority) {
  if (!authority?.ok) return null;
  return `${describeCutoverState(authority)}:${String(authority.record?.migrationId || '')}`;
}

/**
 * A confirmed emergency project file holds one assessment of the portfolio,
 * never the whole repository, so it never counts as a full backup. The
 * signature matches the save-failure surface that calls it.
 */
export async function recordConfirmedEmergencyBackup() {
  return false;
}

/** A write that failed for a full localStorage still updates the in-page
 * reminder state (best effort); only a missing scope means "not recorded". */
function recorded(write) {
  return write?.ok === true || (Boolean(write) && write.reason !== 'scope-required');
}

/** Runs a registered provider for the repository copy and normalises its
 * result (kind, saved state). */
async function providerBackup(provider, context) {
  const provided = await provider(context);
  return provided?.ok === true
    ? {
        ...provided,
        ok: true,
        kind: FULL_BACKUP_KIND.PROVIDER,
        savedStateOnly: provided.savedStateOnly !== false,
      }
    : {
        ok: false,
        reason: provided?.reason || 'provider-failed',
        // The follow-up the provider names (the open assessment cannot
        // be saved, so only the emergency file holds its current state).
        ...(Object.values(FULL_BACKUP_USER_ACTION).includes(provided?.userAction)
          ? { userAction: provided.userAction }
          : {}),
      };
}

/** Strategy for the authority state; `inspect` is the read-only boot
 * decision. `repository` runs the repository copy (a registered provider or
 * the repository export); it is reached only for a confirmed marker or a
 * prepared one whose repository is published. */
async function strategyFor(state, { inspect, repository }) {
  if (state === CUTOVER_STATE.COMMITTED)
    return { run: () => repository({ cutover: state, cutoverPending: false }), storedState: true };
  if (state === CUTOVER_STATE.PENDING) {
    let decision;
    try {
      decision = await inspect();
    } catch (error) {
      decision = { ok: false, reason: error?.name || 'cutover-inspection-failed' };
    }
    if (decision?.ok === true && decision.authority === 'indexeddb')
      return {
        run: () => repository({ cutover: state, cutoverPending: true }),
        storedState: true,
        cutoverPending: true,
      };
    return { refused: 'cutover-pending' };
  }
  return { refused: 'cutover-state-unknown' };
}

async function defaultInspect() {
  const [{ inspectStorageAuthority }, scope] = await Promise.all([
    loadAuthority(),
    ownOfflineAssessmentScope(),
  ]);
  return inspectStorageAuthority({ scope });
}

/**
 * Offers the full backup as a download.
 * @param {{ emergencyExport?: () => Promise<object>, flush?: Function,
 *   workingRevision?: Function, inspect?: Function, scopeKey?: string|null,
 *   repository?: Function, now?: () => number }} [options]
 *   emergencyExport: the active save-failure surface's export of the current
 *   in-memory state; passed only while saving fails. The other options are
 *   seams for tests; the defaults flush the open assessment, read its working
 *   revision, inspect a prepared marker, resolve this build's reminder scope
 *   and run the repository export.
 * @returns {Promise<object>} the strategy result plus `failureActive` and
 *   `countedAsBackup` (false: the reminder stays active).
 */
export async function runFullBackup({
  emergencyExport = null,
  flush = flushOpenAssessment,
  workingRevision = readWorkingRevision,
  inspect = defaultInspect,
  scopeKey,
  repository = repositoryBackup,
  now = Date.now,
} = {}) {
  // A change the reminder records after this point may be missing from the file.
  const startedAt = now();
  let failureActive = typeof emergencyExport === 'function';
  let result;
  let barrier = { ok: true, flushed: false };
  let revisionBefore = null;
  let identityBefore = null;
  let authorityModule;
  const flushStoredState = async () => {
    try {
      barrier = (await flush()) || { ok: false, flushed: false };
    } catch (error) {
      barrier = { ok: false, flushed: false, reason: error?.name || 'autosave-flush-failed' };
    }
    if (!barrier.ok) failureActive = true;
  };
  // The provider replaces the repository export, never the decision
  // which copy is authoritative (it follows the strategy).
  const provider = registeredProvider;
  // `storedStateSaved`: whether the flush before the export confirmed
  // the open assessment; a provider that needs it refuses at once.
  const repositoryCopy = provider
    ? (context) => providerBackup(provider, { ...context, storedStateSaved: barrier.ok === true })
    : repository;
  try {
    authorityModule = await loadAuthority();
    const authority = authorityModule.readOfflineStorageAuthority();
    if (!authority?.ok)
      result = { ok: false, reason: authority?.reason || 'cutover-state-unknown' };
    else {
      identityBefore = authorityIdentity(authority);
      const strategy = await strategyFor(describeCutoverState(authority), {
        inspect,
        repository: repositoryCopy,
      });
      if (strategy.refused) result = { ok: false, reason: strategy.refused };
      else {
        if (strategy.storedState) await flushStoredState();
        // The revision is read whether or not the flush wrote anything; an
        // edit during the export is then always seen.
        if (barrier.ok) revisionBefore = await workingRevision();
        result = await strategy.run();
        if (result.ok && strategy.cutoverPending) result = { ...result, cutoverPending: true };
      }
    }
  } catch (error) {
    result = { ok: false, reason: error?.name || 'full-backup-failed' };
  }
  if (!result.ok) return result;
  if (!barrier.ok) result = { ...result, savedStateOnly: true, flushFailed: barrier.reason };
  else if (revisionBefore !== null) {
    const revisionAfter = await workingRevision();
    if (revisionAfter !== revisionBefore) result = { ...result, changedDuringBackup: true };
  }
  // TOCTOU: another tab may have changed the authority marker while the
  // file was built; the file may then be the copy of another state.
  let identityAfter = null;
  try {
    identityAfter = authorityIdentity(authorityModule.readOfflineStorageAuthority());
  } catch {
    identityAfter = null;
  }
  if (identityAfter === null || identityAfter !== identityBefore)
    result = { ...result, authorityChanged: true };
  let countedAsBackup = countsAsCompleteBackup(result, { failureActive });
  if (countedAsBackup) {
    const key = scopeKey === undefined ? await ownReminderScopeKey() : scopeKey;
    // Without this build's scope the backup cannot be attributed. With
    // a readable working revision the file holds exactly `revisionBefore`
    // (unchanged until the end): the reminder takes it as its baseline.
    // startedAt is always passed: a change recorded since
    // the start, by this page or by another tab or writer of the scope whose
    // edits this page's revision does not see, stays pending.
    countedAsBackup = recorded(
      recordBackupCompleted({
        scopeKey: key,
        now: now(),
        startedAt,
        ...(revisionBefore !== null ? { revision: revisionBefore } : {}),
      }),
    );
  }
  return { ...result, failureActive, countedAsBackup };
}
