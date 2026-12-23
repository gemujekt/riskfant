/**
 * @file core/persistence/persistence-error-ui.js
 * @module core/persistence/persistence-error-ui
 *
 * Visible persistence states of the IndexedDB working store.
 *
 * - `classifyPersistenceFailure` maps a commit result to one user-facing
 *   class: storage full, another window, unknown outcome, newer build,
 *   document too large, unavailable, retry. It never decides by
 *   `dataPreserved` alone: every `ok: false` describes the input as not saved,
 *   `userEditLost` adds that another window overwrote it, and an unknown
 *   outcome is described as unknown. A raw IndexedDB `InvalidStateError` is
 *   classified here and never reaches the single-writer ownership check.
 * - `showLossReport` lists quarantined or replayed unsaved changes with
 *   a download of the exact preserved bytes; its buttons are registered
 *   data-action handlers of the central event delegation. Closing never
 *   destroys anything without a confirmation: "Remind me later" keeps the
 *   stored copies, only "Discard copies" removes them, after a confirmation;
 *   a copy that exists only in memory and whose download was not confirmed
 *   as saved is closed only after a confirmation as well. A started download
 *   is no proof of a saved file: a held journal or a memory copy is given up
 *   only after the user confirmed the file as saved.
 * - Error toasts replace a still visible toast of the same class instead of
 *   stacking (every toast of this module stays until closed).
 * - `installSubmittedCommitFailureReporting` shows every refused submitted
 *   commit.
 * DOM built with createElement/textContent only, no inline styles.
 */

// Styles come with the working-store boot (assessment-lifecycle.css); this
// module is also reachable from shared modules that Node scripts load.
import { STORAGE_LIFECYCLE_COPY as COPY } from '../../i18n/storage-authority.js';
import { WORKING_DOCUMENT_MAX_BYTES } from './indexeddb-assessment-adapter.js';
import { subscribeWorkingCommitFailures } from './assessment-store.js';

export const PERSISTENCE_ERROR_CLASSES = Object.freeze({
  QUOTA: 'quota',
  OTHER_TAB: 'other-tab',
  OUTCOME_UNKNOWN: 'outcome-unknown',
  NEWER_BUILD: 'newer-build',
  TOO_LARGE: 'too-large',
  UNAVAILABLE: 'unavailable',
  PROTECTED: 'protected',
  RETRY: 'retry',
});

const C = PERSISTENCE_ERROR_CLASSES;

const COPY_KEYS = Object.freeze({
  [C.QUOTA]: ['errorQuotaTitle', 'errorQuotaBody'],
  [C.OTHER_TAB]: ['errorOtherTabTitle', 'errorOtherTabBody'],
  [C.OUTCOME_UNKNOWN]: ['errorOutcomeUnknownTitle', 'errorOutcomeUnknownBody'],
  [C.NEWER_BUILD]: ['errorNewerBuildTitle', 'errorNewerBuildBody'],
  [C.TOO_LARGE]: ['errorTooLargeTitle', 'errorTooLargeBody'],
  [C.UNAVAILABLE]: ['errorUnavailableTitle', 'errorUnavailableBody'],
  [C.PROTECTED]: ['errorProtectedTitle', 'errorProtectedBody'],
  [C.RETRY]: ['errorRetryTitle', 'errorRetryBody'],
});

const OTHER_TAB_REASONS = new Set(['writer-conflict', 'superseded']);
const NEWER_REASONS = new Set(['format-newer', 'schema-newer', 'migration-pending']);
const TOO_LARGE_REASONS = new Set(['document-too-large', 'invalid-data']);
const UNAVAILABLE_REASONS = new Set([
  'unavailable',
  'assessment-adapter-unavailable',
  'database-missing',
  'adapter-not-loaded',
  'migration-required',
  'upgrade-blocked',
  'open-failed',
  'connection-closed',
  'storage-unavailable',
]);
const UNKNOWN_REASONS = new Set([
  'outcome-unknown',
  'rehydrate-required',
  'commit-threw',
  'commit-result-invalid',
  'working-document-apply-failed',
]);

export function lifecycleLanguage() {
  const lang = String(globalThis.document?.documentElement?.lang || '').slice(0, 2);
  if (lang === 'de' || lang === 'en') return lang;
  return globalThis.navigator?.language?.startsWith('de') ? 'de' : 'en';
}

export function lifecycleCopy(language = lifecycleLanguage()) {
  return COPY[language] || COPY.en;
}

function format(text, params = {}) {
  return String(text || '').replace(/\{(\w+)\}/gu, (match, name) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

function isQuota(result) {
  const error = result?.error;
  return (
    result?.reason === 'quota' ||
    result?.cause === 'quota' ||
    error?.name === 'QuotaExceededError' ||
    error?.code === 22 ||
    error?.code === 1014
  );
}

/**
 * Class of a failed commit (or refused write). `estimate` is the optional
 * second quota signal from navigator.storage.estimate().
 */
export function classifyPersistenceFailure(result, { estimate = null } = {}) {
  const reason = String(result?.reason || '');
  let errorClass = C.RETRY;
  if (isQuota(result)) errorClass = C.QUOTA;
  else if (reason === 'autosave-protected') errorClass = C.PROTECTED;
  else if (
    OTHER_TAB_REASONS.has(reason) ||
    result?.foreignWriter === true ||
    (reason === 'conflict' && result?.landed !== 'unknown')
  )
    errorClass = C.OTHER_TAB;
  else if (NEWER_REASONS.has(reason)) errorClass = C.NEWER_BUILD;
  else if (TOO_LARGE_REASONS.has(reason)) errorClass = C.TOO_LARGE;
  else if (UNAVAILABLE_REASONS.has(reason)) errorClass = C.UNAVAILABLE;
  else if (
    UNKNOWN_REASONS.has(reason) ||
    result?.dataPreserved === false ||
    (reason === 'conflict' && result?.landed === 'unknown')
  )
    errorClass = C.OUTCOME_UNKNOWN;
  else if (
    estimate &&
    Number.isFinite(estimate.usage) &&
    Number.isFinite(estimate.quota) &&
    estimate.quota > 0 &&
    estimate.usage / estimate.quota >= 0.98
  )
    errorClass = C.QUOTA;
  return Object.freeze({
    errorClass,
    quota: errorClass === C.QUOTA,
    // Every refusal leaves the input unsaved; this adds that another window
    // overwrote it after it had been saved.
    userEditLost: result?.userEditLost === true,
    rehydrateRequired: result?.rehydrateRequired === true,
    reason,
  });
}

/** Same as classifyPersistenceFailure, with the estimate() quota signal. */
export async function classifyPersistenceFailureWithEstimate(result) {
  let estimate = null;
  try {
    if (typeof globalThis.navigator?.storage?.estimate === 'function') {
      estimate = await globalThis.navigator.storage.estimate();
    }
  } catch {
    estimate = null;
  }
  return classifyPersistenceFailure(result, { estimate });
}

/** Title and body of a class in the current language. */
export function persistenceFailureText(classification, language = lifecycleLanguage()) {
  const copy = lifecycleCopy(language);
  const [titleKey, bodyKey] = COPY_KEYS[classification?.errorClass] || COPY_KEYS[C.RETRY];
  const limit = Math.round(WORKING_DOCUMENT_MAX_BYTES / (1024 * 1024));
  let body = format(copy[bodyKey], { limit });
  if (classification?.userEditLost) body = `${body} ${copy.errorEditLost}`;
  return { title: copy[titleKey], body };
}

const visibleToasts = new Map();

/** Persistent error toast; a still visible toast of the same class is replaced. */
function errorToast(message, toastClass = message) {
  return import('../../components/toast.js')
    .then(({ toast }) => {
      try {
        visibleToasts.get(toastClass)?.close?.();
      } catch {
        // A toast that is already gone needs no closing.
      }
      const handle = toast(message, 'error', 0);
      visibleToasts.set(toastClass, handle);
      return handle;
    })
    .catch(() => {
      console.warn('[RKF]', message);
    });
}

/** Visible refusal of a submitted commit (a writer that does not await the result). */
export async function reportSubmittedCommitFailure(result) {
  const classification = await classifyPersistenceFailureWithEstimate(result);
  // The body says what happened to the input and what to do next, which the
  // class title alone does not.
  const { body } = persistenceFailureText(classification);
  const copy = lifecycleCopy();
  return errorToast(
    format(copy.commitRefused, { reason: body }),
    `commit:${classification.errorClass}`,
  );
}

let unsubscribeReporting = null;

/**
 * Show every refused submitted commit (submitWorkingCells without an
 * awaiting caller) as an error toast. Installed by the boot before any
 * application module may submit. Returns the unsubscribe function.
 */
export function installSubmittedCommitFailureReporting({
  notify = reportSubmittedCommitFailure,
} = {}) {
  if (unsubscribeReporting) return unsubscribeReporting;
  const unsubscribe = subscribeWorkingCommitFailures((result) => {
    void Promise.resolve()
      .then(() => notify(result))
      .catch(() => console.warn('[RKF] Assessment commit was not saved:', result?.reason));
  });
  unsubscribeReporting = () => {
    unsubscribe();
    unsubscribeReporting = null;
  };
  return unsubscribeReporting;
}

let dialogOverride = null;

/** Every confirmation of this module goes through the shared confirm modal. */
async function confirmDialog(options) {
  if (dialogOverride) return dialogOverride(options);
  const { rkfConfirmAsync } = await import('../../components/confirm.js');
  return rkfConfirmAsync(options);
}

/** Test hook: answer the confirmations without the modal component. */
export function setPersistenceDialogForTests(answer) {
  // Production bundles keep the confirm modal; Vite folds this to `true`.
  if (import.meta.env?.PROD === true) return;
  dialogOverride = typeof answer === 'function' ? answer : null;
}

/**
 * A session checkpoint before a replacing action (new analysis, reset) was
 * refused: ask whether to continue without it. Resolves true to continue.
 */
export async function confirmReplaceWithoutCheckpoint(result) {
  const classification = await classifyPersistenceFailureWithEstimate(result);
  const { title } = persistenceFailureText(classification);
  const copy = lifecycleCopy();
  return confirmDialog({
    title: copy.checkpointFailedTitle,
    body: format(copy.checkpointFailedBody, { reason: title }),
    icon: 'warn',
    confirmLabel: copy.checkpointFailedContinue,
    cancelLabel: copy.checkpointFailedCancel,
    confirmClass: 'danger',
  });
}

export function reportLifecycleRefusal(key) {
  const copy = lifecycleCopy();
  return errorToast(copy[key] || key, `refusal:${key}`);
}

const RELEASE_COPY_KEYS = Object.freeze({
  autosave: ['autosaveReleaseConfirmTitle', 'autosaveReleaseConfirmBody'],
  mapping: ['mappingReleaseConfirmTitle', 'mappingReleaseConfirmBody'],
});

/**
 * Duty (c): an unreadable stored cell (`kind` autosave or mapping) whose copy
 * exists only in memory is replaced only after this confirmation. Without a
 * download confirmed as saved (`downloaded`) the dialog says that no saved
 * copy exists and names the replacement as such. Resolves true to allow it.
 */
export async function confirmMemoryCopyRelease({ kind = 'autosave', downloaded = false } = {}) {
  const copy = lifecycleCopy();
  const [titleKey, bodyKey] = RELEASE_COPY_KEYS[kind] || RELEASE_COPY_KEYS.autosave;
  return confirmDialog({
    title: downloaded ? copy[titleKey] : copy.releaseWithoutCopyTitle,
    body: downloaded ? copy[bodyKey] : `${copy[bodyKey]} ${copy.releaseWithoutCopyBody}`,
    icon: 'warn',
    confirmLabel: downloaded ? copy.autosaveReleaseConfirm : copy.releaseWithoutCopyConfirm,
    cancelLabel: copy.lossDiscardCancel,
    confirmClass: 'danger',
  });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

const LOSS_TEXT_KEYS = Object.freeze({
  'journal-replayed': 'lossJournalReplayed',
  'journal-replay-failed': 'lossJournalReplayFailed',
  'journal-build-changed': 'lossJournalBuildChanged',
  'journal-writer-changed': 'lossJournalWriterChanged',
  'journal-base-changed': 'lossJournalBaseChanged',
  'journal-unreadable': 'lossJournalUnreadable',
  'journal-scope-changed': 'lossJournalBuildChanged',
  'journal-schema-newer': 'lossJournalSchemaNewer',
  'journal-autosave-protected': 'lossJournalAutosaveProtected',
  'unsaved-not-writer': 'lossUnsavedNotWriter',
  rehydrated: 'lossRehydrated',
  'rehydrate-pending': 'lossRehydratePending',
  'autosave-quarantined': 'lossAutosaveQuarantined',
  'autosave-quarantine-memory': 'lossAutosaveQuarantineMemory',
  'mapping-quarantine-memory': 'lossMappingQuarantineMemory',
  'mapping-quarantined': 'lossMappingQuarantined',
  'journal-cell-refused': 'lossJournalCellRefused',
  'journal-quarantine-unreadable': 'lossJournalQuarantineUnreadable',
  'unsaved-lost': 'lossUnsavedLost',
});

// Entries whose own text already says where the bytes are.
const OWN_MEMORY_TEXT = new Set([
  'autosave-quarantine-memory',
  'mapping-quarantine-memory',
  'rehydrate-pending',
]);

let lossHost = null;
const lossEntries = [];
const lossCloseListeners = new Set();
const lossDownloadListeners = new Set();
// Actions the report interrupted, one per key (reload, autosave release).
const lossContinueActions = new Map();
let lossActionsRegistered = false;

/** Listeners learn about a download only once it is confirmed as saved. */
function markLossEntryDownloaded(entry) {
  entry.downloaded = true;
  for (const listener of lossDownloadListeners) {
    try {
      listener(entry);
    } catch {
      // A download is never undone by a listener.
    }
  }
}

/**
 * Ask whether the downloaded file was saved. A started download is no proof
 * (a blocked download, a cancelled save dialog or a full disk go unnoticed):
 * a copy that is not stored elsewhere, or a held journal, is given up only
 * after this confirmation. Resolves true when the user confirms.
 */
export async function confirmLossDownloadSaved() {
  const copy = lifecycleCopy();
  return confirmDialog({
    title: copy.lossDownloadConfirmTitle,
    body: copy.lossDownloadConfirmBody,
    icon: 'warn',
    confirmLabel: copy.lossDownloadConfirm,
    cancelLabel: copy.lossDownloadNotYet,
  });
}

let lossDownloadPending = false;

async function downloadLossEntry(index) {
  const entry = lossEntries[index];
  if (!entry || typeof entry.raw !== 'string' || !entry.raw) return;
  const stamp = String(entry.at || new Date().toISOString()).replace(/[:.]/gu, '-');
  downloadText(
    JSON.stringify(
      {
        format: 'riskfant.unsaved-changes.v1',
        reason: entry.reason,
        at: entry.at || null,
        digest: entry.digest || null,
        raw: entry.raw,
      },
      null,
      2,
    ),
    `unsaved-changes-${stamp}.json`,
  );
  // A copy kept in browser storage needs no confirmation of the file, unless
  // the download is what frees it (`confirmSave`).
  if (entry.held !== true && entry.persisted !== false && entry.confirmSave !== true) {
    markLossEntryDownloaded(entry);
    return;
  }
  if (lossDownloadPending) return;
  lossDownloadPending = true;
  try {
    const saved = (await confirmLossDownloadSaved()) === true;
    if (saved && lossEntries.includes(entry)) markLossEntryDownloaded(entry);
  } finally {
    lossDownloadPending = false;
  }
}

/**
 * Entries whose bytes exist only in memory of this window: not stored, not
 * held in the journal slot, not retained elsewhere (a protected cell, the
 * runtime) and not downloaded. Closing the report would lose them.
 */
function unrecoverableEntries() {
  return lossEntries.filter(
    (entry) =>
      entry.persisted === false &&
      entry.held !== true &&
      entry.retained !== true &&
      entry.downloaded !== true &&
      typeof entry.raw === 'string' &&
      entry.raw,
  );
}

/**
 * Close the report. `discard: true` (only after the confirmation of
 * "Discard copies") lets the listeners remove the stored copies; otherwise
 * they stay and are shown again at the next start.
 */
function closeLossReport({ discard = false } = {}) {
  const closed = lossEntries.splice(0);
  lossHost?.remove();
  lossHost = null;
  lossContinueActions.clear();
  lossDownloadListeners.clear();
  const listeners = [...lossCloseListeners];
  lossCloseListeners.clear();
  for (const listener of listeners) {
    try {
      listener(closed, { discard });
    } catch {
      // Closing the notice never fails.
    }
  }
}

/** Ask before the stored copies are removed for good. */
export async function confirmDiscardLossCopies() {
  const copy = lifecycleCopy();
  return confirmDialog({
    title: copy.lossDiscardConfirmTitle,
    body: copy.lossDiscardConfirmBody,
    icon: 'warn',
    confirmLabel: copy.lossDiscardConfirm,
    cancelLabel: copy.lossDiscardCancel,
    confirmClass: 'danger',
  });
}

/** Ask before a copy that exists only in memory is closed without download. */
export async function confirmCloseMemoryCopies() {
  const copy = lifecycleCopy();
  return confirmDialog({
    title: copy.lossCloseMemoryConfirmTitle,
    body: copy.lossCloseMemoryConfirmBody,
    icon: 'warn',
    confirmLabel: copy.lossCloseMemoryConfirm,
    cancelLabel: copy.lossDiscardCancel,
    confirmClass: 'danger',
  });
}

let lossClosePending = false;

async function closeLossReportChecked() {
  if (lossClosePending || !lossHost) return;
  if (!unrecoverableEntries().length) {
    closeLossReport();
    return;
  }
  lossClosePending = true;
  try {
    if ((await confirmCloseMemoryCopies()) === true) closeLossReport();
  } finally {
    lossClosePending = false;
  }
}

let lossDiscardPending = false;

async function discardLossReport() {
  if (lossDiscardPending || !lossHost) return;
  lossDiscardPending = true;
  try {
    if ((await confirmDiscardLossCopies()) === true) closeLossReport({ discard: true });
  } finally {
    lossDiscardPending = false;
  }
}

let lossContinuePending = false;

async function continueLossReport(key) {
  const action = lossContinueActions.get(String(key || ''));
  if (typeof action?.run !== 'function' || lossContinuePending) return;
  lossContinuePending = true;
  try {
    // `false` means the user cancelled inside the action: it stays offered.
    if ((await action.run()) !== false && lossContinueActions.get(action.key) === action) {
      lossContinueActions.delete(action.key);
      for (const button of lossHost?.querySelectorAll('[data-loss-continue]') || []) {
        if (button.dataset.lossContinue === action.key) button.remove();
      }
    }
  } finally {
    lossContinuePending = false;
  }
}

// Registered data-action handlers of the report (central event delegation).
async function registerLossActions() {
  if (lossActionsRegistered) return;
  const { registerAction } = await import('../event-delegation.js');
  registerAction('persistenceLossDownload', (element) =>
    downloadLossEntry(Number(element?.dataset?.lossDownload)),
  );
  registerAction('persistenceLossClose', () => closeLossReportChecked());
  registerAction('persistenceLossDiscard', () => discardLossReport());
  registerAction('persistenceLossContinue', (element) =>
    continueLossReport(element?.dataset?.lossContinue),
  );
  lossActionsRegistered = true;
}

/** Test hook: the registered handlers of the report, without DOM events. */
export function lossReportActionsForTests() {
  // Production bundles offer the handlers only through the delegation.
  if (import.meta.env?.PROD === true) return null;
  return Object.freeze({
    download: (index) => downloadLossEntry(index),
    close: () => closeLossReportChecked(),
    discard: () => discardLossReport(),
    continue: (key) => continueLossReport(key),
  });
}

function actionButton(text, action, dataName, dataValue = '') {
  const button = el('button', 'rkf-loss-report__button', text);
  button.type = 'button';
  button.dataset.action = action;
  button.dataset[dataName] = dataValue;
  return button;
}

/**
 * Show loss-report entries (`{ reason, digest, raw, persisted, info,
 * discardable }`). `raw` is the exact preserved text, offered as a download.
 * `onClose(entries, { discard })` runs when the report is closed; `discard`
 * is true only after the user confirmed "Discard copies" (the lifecycle then
 * removes the discardable quarantine entries and a held journal).
 * `onDownload(entry)` runs after an entry was downloaded and, for a copy not
 * stored in browser storage or a held journal, the user confirmed the file as
 * saved (the lifecycle then frees the slot of a held journal). An entry with
 * `persisted: false` that is neither `held` nor `retained` is closed only
 * after such a confirmed download or a confirmation. `continueAction` (`{ key,
 * label, run }`) adds a button that continues an action the report
 * interrupted, for example loading the stored state once the unsaved input
 * was downloaded; actions of different keys are offered side by side, a later
 * one of the same key replaces the earlier; `run` resolving `false` keeps it
 * offered.
 */
export async function showLossReport(
  entries = [],
  { language = lifecycleLanguage(), onClose = null, onDownload = null, continueAction = null } = {},
) {
  if (typeof document === 'undefined' || !document.body) return null;
  await registerLossActions();
  for (const entry of entries) {
    if (!entry || lossEntries.some((known) => known.digest && known.digest === entry.digest))
      continue;
    lossEntries.push(entry);
  }
  if (typeof onClose === 'function') lossCloseListeners.add(onClose);
  if (typeof onDownload === 'function') lossDownloadListeners.add(onDownload);
  if (typeof continueAction?.run === 'function') {
    const key = String(continueAction.key || 'continue');
    lossContinueActions.set(key, { ...continueAction, key });
  }
  if (!lossEntries.length) return null;
  const copy = lifecycleCopy(language);
  lossHost?.remove();
  const informational = lossEntries.every((entry) => entry.info === true);
  lossHost = el('section', 'rkf-loss-report');
  lossHost.id = 'rkf-loss-report';
  lossHost.setAttribute('role', informational ? 'status' : 'alert');
  lossHost.setAttribute('aria-live', informational ? 'polite' : 'assertive');
  lossHost.dataset.lossReport = informational ? 'info' : 'loss';
  lossHost.appendChild(el('strong', 'rkf-loss-report__title', copy.lossTitle));
  let downloads = 0;
  lossEntries.forEach((entry, index) => {
    const item = el('div', 'rkf-loss-report__entry');
    item.dataset.lossReason = String(entry.reason || '');
    item.dataset.lossDigest = String(entry.digest || '');
    const key = LOSS_TEXT_KEYS[entry.reason] || 'lossJournalBaseChanged';
    item.appendChild(el('p', 'rkf-loss-report__text', copy[key]));
    if (entry.held === true) {
      item.appendChild(el('p', 'rkf-loss-report__text', copy.lossJournalHeld));
    } else if (entry.persisted === false && !OWN_MEMORY_TEXT.has(entry.reason)) {
      item.appendChild(el('p', 'rkf-loss-report__text', copy.lossMemoryOnly));
    }
    if (typeof entry.raw === 'string' && entry.raw) {
      downloads += 1;
      const actions = el('div', 'rkf-loss-report__actions');
      actions.appendChild(
        actionButton(copy.lossDownload, 'persistenceLossDownload', 'lossDownload', String(index)),
      );
      item.appendChild(actions);
    }
    lossHost.appendChild(item);
  });
  if (downloads) lossHost.appendChild(el('p', 'rkf-loss-report__text', copy.lossDownloadHint));
  const discardable = lossEntries.some((entry) => entry.discardable === true);
  if (discardable) {
    lossHost.appendChild(el('p', 'rkf-loss-report__text', copy.lossDiscardHint));
  }
  const footer = el('div', 'rkf-loss-report__actions');
  for (const action of lossContinueActions.values()) {
    footer.appendChild(
      actionButton(action.label, 'persistenceLossContinue', 'lossContinue', action.key),
    );
  }
  if (discardable) {
    footer.appendChild(actionButton(copy.lossLater, 'persistenceLossClose', 'lossLater'));
    footer.appendChild(actionButton(copy.lossDiscard, 'persistenceLossDiscard', 'lossDiscard'));
  } else {
    footer.appendChild(actionButton(copy.lossClose, 'persistenceLossClose', 'lossClose'));
  }
  lossHost.appendChild(footer);
  document.body.appendChild(lossHost);
  return lossHost;
}
