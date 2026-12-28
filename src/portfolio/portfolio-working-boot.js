/**
 * @file src/portfolio/portfolio-working-boot.js
 * @module portfolio/portfolio-working-boot
 *
 * Boot of the portfolio on the published repository, with the lifecycle on
 * the active project's document. Loaded by the bootstrap after the first
 * start (portfolio-first-start.js) and before any application module.
 *
 * Order:
 * 1. Writer identity: the hand-over of the previous page of this tab
 *    is adopted once and takes a new fence; otherwise a new identity.
 * 2. bootIndexedDbPortfolioStore with the writer binding over a
 *    default-deny view of the repository (createPortfolioWriterBinding)
 *    and the visible wait for a held lease.
 * 3. Lifecycle (early save, emergency journal, lifecycle commit, leave
 *    prompt) on the working store of the portfolio. The journal belongs to
 *    the document of the active project (`journalScope`); while the working
 *    document is locked (restart lock, possibly mixed runtime) nothing is
 *    journalled for a replay and nothing is committed early.
 * 4. Duty (a): an unreadable autosave cell of the active document is copied
 *    into the document quarantine before anything may replace it.
 * 5. Emergency journal: a journal of another project's document that its
 *    confirmed head already holds, or of a project that no longer exists,
 *    is removed; every other journal is reconciled
 *    (replay on the active document when its head is still the base,
 *    otherwise quarantine and report).
 * 6. Unsaved marker of the last session without a journal: reported.
 *
 * A failure is a storage-authority failure for the lock screen.
 */

import '../core/persistence/assessment-lifecycle.css';
import { assessmentScopeKey } from '../core/persistence/assessment-repository.js';
import { subscribeWorkingCommitFailures } from '../core/persistence/assessment-store.js';
import { createAssessmentLifecycle } from '../core/persistence/assessment-lifecycle.js';
import {
  clearUnsavedMarker,
  emergencyJournalKeys,
  readUnsavedMarker,
  reconcileEmergencyJournal,
} from '../core/persistence/emergency-journal.js';
import {
  createWriterWaitNotice,
  isObjectCell,
  workingStoreBuildIdentity,
} from '../core/persistence/working-store-boot.js';
import {
  FULL_BACKUP_USER_ACTION,
  registerFullBackupProvider,
} from '../core/persistence/full-backup.js';
import {
  createWriterId,
  takeWriterHandoff,
} from '../core/persistence/repository-writer-binding.js';
import { AUTOSAVE_KEY } from '../contracts.js';
import { PORTFOLIO_PROJECT_DELETED_EVENT } from './constants.js';
import {
  bootIndexedDbPortfolioStore,
  buildPortfolioScope,
} from './portfolio-indexeddb-boot.js';
import {
  onPortfolioRepositoryCommitted,
  repositoryWorkingLockReason,
} from './portfolio-repository-store.js';
import { recordAssessmentChange } from '../core/backup-reminder.js';
import {
  portfolioJournalScope,
  settleForeignDocumentJournal,
} from './portfolio-working-journal.js';

const SOURCE = 'assessment-storage-authority';

let active = null;

function failure(reason, details = {}) {
  return { ok: false, source: SOURCE, stage: 'portfolio-working-boot', reason, ...details };
}

/**
 * A confirmed delete removes the journal, its quarantine entries and a
 * stale marker of the deleted project's document (no-op before the boot).
 */
export function discardPortfolioProjectJournal(projectId) {
  if (!active || typeof projectId !== 'string' || !projectId) return { ok: true, skipped: true };
  return active.lifecycle.discardJournalFor(portfolioJournalScope(active.scopeKey, projectId));
}

/**
 * Bind the repository as the portfolio's working store and install the
 * lifecycle. Returns the portfolio boot result (`ok: true`, authority
 * `indexeddb`, notices for announcePortfolioBootNotices) or a
 * storage-authority failure.
 */
export async function bootPortfolioWorkingStore({
  assertOwnership = () => globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.(),
  scope = buildPortfolioScope(),
  connectionOptions = {},
} = {}) {
  if (!scope) return failure('storage-authority-scope-required');
  const scopeKey = assessmentScopeKey(scope);
  const journalKeys = emergencyJournalKeys(scope);
  const handoff = takeWriterHandoff({ scopeKey });
  const writerId = handoff?.writerId || createWriterId();
  const wait = createWriterWaitNotice();
  let booted;
  try {
    booted = await bootIndexedDbPortfolioStore({
      assertOwnership,
      scope,
      connectionOptions,
      writerId,
      // An adopted identity takes a new fence: a late commit of the page
      // that handed it over is refused in the commit transaction.
      bumpFence: Boolean(handoff),
      onWait: (state) => wait.update(state),
    });
  } finally {
    wait.remove();
  }
  if (!booted?.ok) return booted;

  const { working, binding, acquired } = booted;
  const store = working.store;
  const build = workingStoreBuildIdentity();
  // A journal belongs to the document its cells were entered in, also while another one is being opened.
  const journalScope = (documentId = working.selectedDocument()) =>
    portfolioJournalScope(scopeKey, documentId);
  const lifecycle = createAssessmentLifecycle({
    store,
    binding,
    scopeKey,
    build,
    journalKeys,
    journalScope,
    settleForeign: () =>
      settleForeignDocumentJournal({ scopeKey, activeScope: journalScope(), keys: journalKeys }),
    commitsLocked: () => repositoryWorkingLockReason() !== null,
    workingContextActive: () =>
      Boolean(working.selectedDocument()) || repositoryWorkingLockReason() !== null,
  });

  // Duty (a) on the active document.
  if (working.selectedDocument()) {
    const autosave = store.document.capture(AUTOSAVE_KEY);
    if (autosave.ok && autosave.raw != null && !isObjectCell(autosave.raw)) {
      const quarantined = await lifecycle.controller.quarantineAutosave('autosave-unreadable');
      if (!quarantined.ok && quarantined.memoryOnly !== true) {
        await booted.releaseWriter();
        return failure('storage-authority-quarantine-failed', { cause: quarantined.reason });
      }
    }
  }

  const foreign = settleForeignDocumentJournal({
    scopeKey,
    activeScope: journalScope(),
    keys: journalKeys,
  });
  const journal = await reconcileEmergencyJournal({
    store,
    scopeKey: journalScope(),
    build,
    acquired,
    keys: journalKeys,
    lifecycle: lifecycle.controller,
  });
  // An unsaved episode of the last session that no journal of its writer
  // holds is reported.
  const marker = readUnsavedMarker({ scopeKey, keys: journalKeys });
  if (marker) {
    const journalHeld =
      Boolean(journal.record && journal.record.writerId === marker.writerId) ||
      journal.decision === 'journal-unreadable' ||
      foreign.decision === 'covered';
    const continuedAfter = Boolean(
      journal.record && marker.after && marker.after === journal.record.operationId,
    );
    if (!journalHeld || continuedAfter)
      lifecycle.controller.addNotice({ reason: 'unsaved-lost', at: marker.at });
    clearUnsavedMarker({ scopeKey, keys: journalKeys });
  }
  subscribeWorkingCommitFailures((result, meta) =>
    lifecycle.controller.onSubmittedCommitFailure(result, meta),
  );
  lifecycle.install();
  active = { lifecycle: lifecycle.controller, scopeKey };
  // Creating/renaming/importing projects and editing the inventory also
  // make the full backup stale. Merely opening another project does not.
  onPortfolioRepositoryCommitted((event) => {
    if (event.kind === 'batch' && event.contentChanged === true)
      recordAssessmentChange({ scopeKey });
  });
  // The full backup of the storage status and the reminder is the portfolio
  // backup of all projects built from the repository (the format "Back up &
  // restore" reads), not the raw repository export (full-backup.js provider
  // seam).
  registerFullBackupProvider(async (context = {}) => {
    // The open assessment could not be saved: the backup of all projects
    // would lack its current state; the emergency project file holds it.
    if (context.storedStateSaved === false)
      return {
        ok: false,
        reason: 'backup-barrier-failed',
        userAction: FULL_BACKUP_USER_ACTION.USE_EMERGENCY,
      };
    const backup = await import('./portfolio-repository-full-backup.js');
    const result = await backup.downloadPortfolioRepositoryFullBackup();
    if (result?.ok === true) return result;
    // The open assessment could not be saved (flush barrier): the file would
    // lack its current state; the emergency project file holds it.
    return {
      ok: false,
      reason: result?.reason || 'portfolio-backup-failed',
      ...(result?.reason === 'backup-barrier-failed'
        ? { userAction: FULL_BACKUP_USER_ACTION.USE_EMERGENCY }
        : {}),
    };
  });
  globalThis.addEventListener?.(PORTFOLIO_PROJECT_DELETED_EVENT, (event) => {
    discardPortfolioProjectJournal(event?.detail?.id);
  });

  const revision = store.lifecycleProbe().adapter?.revision ?? 0;
  // Boot diagnostics for support and browser tests (no cell data). The
  // bootstrap routes every later start failure to the storage-authority
  // screen while this names the repository.
  Object.defineProperty(globalThis, '__RKF_ASSESSMENT_STORE_BOOT__', {
    value: Object.freeze({
      authority: 'indexeddb',
      portfolio: true,
      revision,
      fence: acquired?.fence ?? null,
      waitedMs: acquired?.waitedMs ?? 0,
      handoff: Boolean(handoff),
      journal: journal.decision || journal.skipped || 'none',
      foreignJournal: foreign.decision,
    }),
    configurable: true,
    enumerable: false,
    writable: false,
  });
  Object.defineProperty(globalThis, '__RKF_ASSESSMENT_LIFECYCLE_STATE__', {
    get: () => {
      const last = lifecycle.controller.lastJournal || {};
      return Object.freeze({
        journal: Object.freeze({
          ok: last.ok === true,
          written: last.written === true,
          reason: String(last.reason || last.skipped || ''),
          occupant: String(last.occupant || ''),
          trigger: String(last.trigger || ''),
          scope: String(last.record?.scope || ''),
        }),
        unsavedSubmitted: lifecycle.controller.unsavedSubmittedKeys.length,
        pendingCommits: lifecycle.controller.pendingCommits,
        unsafeToLeave: lifecycle.controller.isUnsafeToLeave(),
        journalSlotHeld: lifecycle.controller.journalSlotHeld,
        autosaveProtected: store.isProtected(AUTOSAVE_KEY),
        document: working.selectedDocument() ?? null,
      });
    },
    configurable: true,
    enumerable: false,
  });

  return {
    ok: true,
    authority: 'indexeddb',
    portfolio: booted,
    journal: journal.decision || journal.skipped || 'none',
    foreignJournal: foreign.decision,
  };
}
