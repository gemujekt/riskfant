/** Storage safeguard runtime.
 *
 * Started once the application is visible (browser-support.js) and never
 * blocking the boot:
 *   - status entry points: a "Storage status" button in the State & Versioning
 *     card of an open assessment and in the header of the portfolio overview
 *     (re-inserted after every overview render). Both open the storage dialog
 *     in its status-only mode (no save failure: no removal rows, no retry)
 *     with the status section and the full backup (registered action
 *     `openStorageStatus`);
 *   - outside the Chromium family a permanent, compact hint "browser not
 *     officially supported: use a backup file" with the same action; without
 *     a secure context (plain http) the same hint names the storage that
 *     cannot be made persistent and the unprotected connection, in every
 *     engine. The persistent-storage answer of the browser is shown in the
 *     storage status only, no banner;
 *   - the backup reminder (core/backup-reminder.js) of this build's
 *     scope. Changes are taken from the working revision of the analysis
 *     state (every autosave request advances it), polled, never from DOM
 *     events. Portfolio mutations are not seen here (known limit; those
 *     paths call recordAssessmentChange()). Without a secure context the strict rule
 *     applies (backup-reminder.js STRICT_REMINDER_RULE): the storage cannot
 *     be made persistent. The reminder is announced through a status
 *     region that exists from the start (a newly inserted live region is
 *     often not announced). Its buttons and Escape run through registered
 *     actions (data-action / data-on-keydown);
 *   - with a confirmed storage authority (marker 'indexeddb') a proactive
 *     notice in the portfolio overview when the origin quota runs low or the
 *     assessments are missing (cached status, storage-safeguard-panel.js). The
 *     quota dialog can also show localStorage use by settings and write locks,
 *     separate from current assessments.
 *
 * Interfaces: the full backup is registered through `registerFullBackupProvider`
 * (full-backup.js); the repository adapter passes its failure class to
 * `showStoragePressureDialog({ failureReason })`.
 *
 * DOM via createElement/textContent, no inline styles.
 */
import './storage-safeguard.css';
import { registerTranslations, t } from '../i18n.js';
import { on } from '../events.js';
import { registerAction } from '../event-delegation.js';
import { getCurrentModal } from '../../components/modal.js';
import { toast } from '../../components/toast.js';
import { registerStorageSafeguardTranslations } from '../../i18n/storage-safeguard.js';
import { browserHintReasons, checkBrowserSupport } from './browser-support.js';
import {
  ownReminderScopeKey,
  registeredWorkingRevisionSource,
  runFullBackup,
} from './full-backup.js';
import { describeBackupResult, readCachedSafeguardStatus } from './storage-safeguard-panel.js';
import { CUTOVER_STATE } from './storage-status.js';
import { PRESSURE } from '../storage-budget.js';
import {
  evaluateBackupReminder,
  forgetOwnChanges,
  readBackupReminderState,
  recordAssessmentChange,
  recordReminderShown,
  takeBackupRevision,
} from '../backup-reminder.js';

registerStorageSafeguardTranslations(registerTranslations);

export const STORAGE_STATUS_ACTION = 'openStorageStatus';
export const REMINDER_RUN_ACTION = 'backupReminderRun';
export const REMINDER_LATER_ACTION = 'backupReminderLater';
export const REMINDER_KEY_ACTION = 'backupReminderKey';
const OVERVIEW_NOTICE_ID = 'rkf-storage-origin-notice';
const OVERVIEW_NOTICE_HOST_SELECTOR = '#rkf-portfolio-overlay .portfolio-header';
const ENTRY_ID = 'rkf-storage-status-entry';
const PORTFOLIO_ENTRY_ID = 'rkf-storage-status-portfolio-entry';
const PORTFOLIO_ACTIONS_SELECTOR = '#rkf-portfolio-overlay .portfolio-header .header-actions';
const HINT_ID = 'rkf-browser-support-hint';
const REMINDER_ID = 'rkf-backup-reminder';
const REMINDER_LIVE_ID = 'rkf-backup-reminder-live';
const REMINDER_START_DELAY_MS = 2_000;
const REMINDER_POLL_MS = 30_000;

let started = false;
let reminderTimer = null;
let lastRevision = null;
// Scope key of this build's reminder state; null: no own scope, no
// reminder (a backup could not be attributed either).
let reminderScope = null;
// No secure context (plain http): navigator.storage and persist() are
// missing, the origin stays best effort; the reminder uses the strict rule.
let strictReminder = false;
let actionsRegistered = false;
// The analysis state module is part of every application bundle; it is
// resolved lazily so this runtime adds no static edge into the app graph.
let getWorkingRevision = null;
// An interface shell may present the reminder itself and report its own working revision; the
// runtime keeps the decision, the reminder state and the full backup. Without a registration the
// runtime renders its own reminder banner and polls the analysis working revision.
let reminderPresenter = null;
export { registerWorkingRevisionSource } from './full-backup.js';
export function registerBackupReminderPresenter(presenter) {
  reminderPresenter = presenter && typeof presenter.show === 'function' ? presenter : null;
  return Boolean(reminderPresenter);
}

let languageListener = false;

/** Mounted surfaces follow a language switch (installed on first mount). */
function ensureLanguageListener() {
  if (languageListener) return;
  languageListener = true;
  on('language-changed', () => {
    relabelEntry();
    relabelPortfolioEntry();
    relabelHint();
    const reminder = document.getElementById(REMINDER_ID);
    if (reminder) relabelReminder(reminder);
    relabelOverviewNotice();
  });
}

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  if (opts.text != null) node.textContent = String(opts.text);
  return node;
}

/** Opens the storage dialog in its status-only mode (status section first,
 * full backup first, no removal rows: nothing failed). An already open
 * failure dialog is brought back unchanged. */
export async function openStorageStatus(options = {}) {
  const dialog = await import('../../components/storage-pressure-dialog.js');
  return dialog.showStoragePressureDialog({ mode: 'status', ...options });
}

function relabelEntry() {
  const entry = document.getElementById(ENTRY_ID);
  if (!entry) return;
  entry.textContent = t('storageSafeguard.entryAction');
  entry.setAttribute('title', t('storageSafeguard.entryActionTitle'));
}

/** "Storage status" button next to the autosave note of the State card. */
export function mountStatusEntryPoint() {
  if (document.getElementById(ENTRY_ID)) return document.getElementById(ENTRY_ID);
  const note = document.querySelector('.rkf-autosave-note');
  const bar = note?.parentElement || document.querySelector('.rkf-action-bar-wrap');
  if (!bar) return null;
  const entry = el('button', {
    className: 'btn',
    attrs: { id: ENTRY_ID, type: 'button', 'data-action': STORAGE_STATUS_ACTION },
  });
  if (note) bar.insertBefore(entry, note);
  else bar.appendChild(entry);
  ensureLanguageListener();
  relabelEntry();
  return entry;
}

function relabelPortfolioEntry() {
  const entry = document.getElementById(PORTFOLIO_ENTRY_ID);
  if (!entry) return;
  const label = entry.querySelector('span');
  if (label) label.textContent = t('storageSafeguard.entryAction');
  entry.setAttribute('title', t('storageSafeguard.entryActionTitle'));
}

/**
 * "Storage status" in the header of the portfolio overview. The overview is
 * rendered by portfolio-page.js and replaced on every render, so the button is
 * re-inserted by an observer; it carries the registered data-action only.
 */
export function mountPortfolioEntryPoint() {
  const existing = document.getElementById(PORTFOLIO_ENTRY_ID);
  if (existing?.isConnected) return existing;
  const actions = document.querySelector(PORTFOLIO_ACTIONS_SELECTOR);
  if (!actions) return null;
  const entry = el('button', {
    className: 'secondary-btn',
    attrs: { id: PORTFOLIO_ENTRY_ID, type: 'button', 'data-action': STORAGE_STATUS_ACTION },
  });
  entry.appendChild(el('span'));
  // Next to the existing backup action ("Restore from backup"), else first.
  const anchor = actions.querySelector('[data-action="portfolioRecoverFile"]');
  if (anchor) anchor.after(entry);
  else actions.prepend(entry);
  ensureLanguageListener();
  relabelPortfolioEntry();
  return entry;
}

let portfolioObserver = null;

function observePortfolioOverview() {
  mountPortfolioEntryPoint();
  void refreshOverviewNotice();
  if (portfolioObserver || typeof MutationObserver !== 'function' || !document.body) return;
  portfolioObserver = new MutationObserver(() => {
    if (!document.getElementById(PORTFOLIO_ENTRY_ID)) mountPortfolioEntryPoint();
    if (
      !document.getElementById(OVERVIEW_NOTICE_ID) &&
      document.querySelector(OVERVIEW_NOTICE_HOST_SELECTOR)
    )
      void refreshOverviewNotice();
  });
  portfolioObserver.observe(document.body, { childList: true, subtree: true });
}

const OVERVIEW_LEVEL_KEY = Object.freeze({
  [PRESSURE.AMBER]: 'storageSafeguard.levelAmber',
  [PRESSURE.RED]: 'storageSafeguard.levelRed',
});

function overviewNoticeText(status) {
  if (status?.repository?.missingAfterCutover === true) return 'storageSafeguard.levelDataMissing';
  return OVERVIEW_LEVEL_KEY[status?.level] || null;
}

function relabelOverviewNotice() {
  const notice = document.getElementById(OVERVIEW_NOTICE_ID);
  if (!notice) return;
  const key = notice.getAttribute('data-text-key');
  const text = notice.querySelector('.rkf-storage-gauge__level');
  const action = notice.querySelector('button');
  notice.setAttribute('aria-label', t('storageSafeguard.overviewNoticeLabel'));
  if (text && key) text.textContent = t(key);
  if (action) action.textContent = t('storageSafeguard.entryAction');
}

/**
 * Proactive notice in the portfolio overview with a confirmed storage
 * authority (marker 'indexeddb'): the origin quota and a missing assessment
 * database are announced here, only when amber or red. With an absent,
 * pending or unreadable marker no notice is shown. The status comes from a
 * cache (at most one database scan per minute).
 */
export async function refreshOverviewNotice({ readStatus = readCachedSafeguardStatus } = {}) {
  // Only while the overview is shown: no database scans while an assessment
  // is open (the overlay stays in the DOM then).
  if (
    !document.querySelector(OVERVIEW_NOTICE_HOST_SELECTOR) ||
    document.body?.classList.contains('is-project-mode')
  )
    return null;
  let status;
  try {
    status = await readStatus();
  } catch {
    return null;
  }
  const key = status?.cutover === CUTOVER_STATE.COMMITTED ? overviewNoticeText(status) : null;
  const existing = document.getElementById(OVERVIEW_NOTICE_ID);
  if (!key) {
    existing?.remove();
    return null;
  }
  const host = document.querySelector(OVERVIEW_NOTICE_HOST_SELECTOR);
  if (!host) return null;
  let notice = existing;
  if (!notice?.isConnected) {
    notice = el('div', {
      className: 'rkf-storage-gauge rkf-storage-origin-notice',
      attrs: { id: OVERVIEW_NOTICE_ID, role: 'status' },
    });
    notice.appendChild(el('span', { className: 'rkf-storage-gauge__level' }));
    notice.appendChild(
      el('button', {
        className: 'secondary-btn',
        attrs: { type: 'button', 'data-action': STORAGE_STATUS_ACTION },
      }),
    );
    host.after(notice);
  }
  notice.setAttribute('data-level', String(status.level));
  notice.setAttribute('data-text-key', key);
  registerStorageSafeguardActions();
  ensureLanguageListener();
  relabelOverviewNotice();
  return notice;
}

const HINT_TEXT = Object.freeze({
  'insecure-context': 'storageSafeguard.chipInsecureText',
  engine: 'storageSafeguard.chipText',
});

function relabelHint() {
  const hint = document.getElementById(HINT_ID);
  if (!hint) return;
  hint.setAttribute('aria-label', t('storageSafeguard.chipLabel'));
  for (const text of hint.querySelectorAll('.rkf-browser-hint__text')) {
    const key = HINT_TEXT[text.getAttribute('data-hint-reason')];
    if (key) text.textContent = t(key);
  }
  const action = hint.querySelector('.rkf-browser-hint__action');
  if (action) action.textContent = t('storageSafeguard.chipAction');
}

/** Unsupported browser family and insecure context: permanent hint, not dismissible. Outside the
 * Chromium family it names the missing official support; without a secure
 * context (plain http) the storage that cannot be made persistent and the
 * unprotected connection, also in Chromium. */
export function mountBrowserHint(support = checkBrowserSupport()) {
  const reasons = browserHintReasons(support);
  if (reasons.length === 0) return null;
  let hint = document.getElementById(HINT_ID);
  if (!hint) {
    hint = el('aside', {
      className: 'rkf-browser-hint',
      attrs: {
        id: HINT_ID,
        'data-engine': String(support?.engine || 'unknown'),
        'data-hint-reasons': reasons.join(' '),
      },
    });
    for (const reason of reasons)
      hint.appendChild(
        el('span', { className: 'rkf-browser-hint__text', attrs: { 'data-hint-reason': reason } }),
      );
    hint.appendChild(
      el('button', {
        className: 'rkf-browser-hint__action',
        attrs: { type: 'button', 'data-action': STORAGE_STATUS_ACTION },
      }),
    );
    document.body.appendChild(hint);
  }
  ensureLanguageListener();
  relabelHint();
  return hint;
}

function hideReminder() {
  document.getElementById(REMINDER_ID)?.remove();
  reminderPresenter?.hide?.();
}

/** Persistent, initially empty status region for the reminder. Screen
 * readers announce text placed into an existing live region; the content of
 * a newly inserted region is often not announced. */
export function ensureReminderLiveRegion() {
  let live = document.getElementById(REMINDER_LIVE_ID);
  if (live) return live;
  live = el('div', {
    className: 'visually-hidden',
    attrs: { id: REMINDER_LIVE_ID, role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
  });
  document.body.appendChild(live);
  return live;
}

function announceReminder(text) {
  const live = ensureReminderLiveRegion();
  live.textContent = '';
  const fill = () => {
    live.textContent = text;
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fill);
  else setTimeout(fill, 0);
}

const REMINDER_TEXT = Object.freeze({
  never: 'storageSafeguard.reminderNever',
  changes: 'storageSafeguard.reminderChanges',
  weekly: 'storageSafeguard.reminderWeekly',
});

async function runReminderBackup(button) {
  const region = document.getElementById(REMINDER_ID);
  const text = region?.querySelector('.rkf-backup-reminder__text');
  if (!region || !text || button.disabled) return;
  button.disabled = true;
  text.textContent = t('storageSafeguard.fullBackupPreparing');
  announceReminder(text.textContent);
  let result;
  try {
    result = await runFullBackup({ scopeKey: reminderScope });
  } catch (error) {
    result = { ok: false, reason: error?.name || 'full-backup-failed' };
  }
  button.disabled = false;
  if (result.ok && result.countedAsBackup !== false) {
    hideReminder();
    const message = describeBackupResult(result);
    announceReminder(message);
    // The banner disappears with the success; a visible toast keeps the
    // filename and the "check that it was saved" step in view.
    toast(message, 'success');
    return;
  }
  // Keep the reminder and name the follow-up (incomplete file, close the
  // assessment, emergency export, unsaved input).
  text.textContent = describeBackupResult(result);
  announceReminder(text.textContent);
}

/** Full backup started from a presented reminder: same backup, same counting, same messages. */
async function runPresentedReminderBackup() {
  let result;
  try {
    result = await runFullBackup({ scopeKey: reminderScope });
  } catch (error) {
    result = { ok: false, reason: error?.name || 'full-backup-failed' };
  }
  const message = describeBackupResult(result);
  const done = result.ok === true && result.countedAsBackup !== false;
  if (done) hideReminder();
  announceReminder(message);
  return { ok: done, message, result };
}

function postponeReminder() {
  recordReminderShown({ scopeKey: reminderScope });
  hideReminder();
}

/** Registers the runtime's delegated actions once (data-action and
 * data-on-keydown dispatch through core/event-delegation.js). */
export function registerStorageSafeguardActions() {
  if (actionsRegistered) return;
  actionsRegistered = true;
  registerAction(STORAGE_STATUS_ACTION, () => void openStorageStatus());
  registerAction(REMINDER_RUN_ACTION, (button) => void runReminderBackup(button));
  registerAction(REMINDER_LATER_ACTION, () => postponeReminder());
  registerAction(REMINDER_KEY_ACTION, (_region, event) => {
    if (event?.key !== 'Escape') return;
    event.stopPropagation();
    postponeReminder();
  });
}

function relabelReminder(region) {
  const reason = region.getAttribute('data-reminder-reason');
  const title = region.querySelector('.rkf-backup-reminder__title');
  const text = region.querySelector('.rkf-backup-reminder__text');
  const backup = region.querySelector('[data-storage-action="reminder-full-backup"]');
  const later = region.querySelector('[data-storage-action="reminder-later"]');
  if (title) title.textContent = t('storageSafeguard.reminderTitle');
  if (text) text.textContent = t(REMINDER_TEXT[reason] || REMINDER_TEXT.changes);
  if (backup) backup.textContent = t('storageSafeguard.reminderAction');
  if (later) later.textContent = t('storageSafeguard.reminderLater');
}

/** Non-modal reminder; it never takes focus away from the user's work. */
export function showBackupReminder(reason, { now = Date.now(), scopeKey } = {}) {
  if (scopeKey !== undefined) reminderScope = scopeKey;
  registerStorageSafeguardActions();
  hideReminder();
  recordReminderShown({ scopeKey: reminderScope, now });
  ensureReminderLiveRegion();
  if (reminderPresenter) {
    const title = t('storageSafeguard.reminderTitle');
    const message = t(REMINDER_TEXT[reason] || REMINDER_TEXT.changes);
    reminderPresenter.show({
      reason: String(reason || ''),
      title,
      text: message,
      actionLabel: t('storageSafeguard.reminderAction'),
      laterLabel: t('storageSafeguard.reminderLater'),
      run: () => runPresentedReminderBackup(),
      later: () => postponeReminder(),
    });
    announceReminder(`${title}. ${message}`);
    return null;
  }
  const region = el('section', {
    className: 'rkf-backup-reminder',
    attrs: {
      id: REMINDER_ID,
      'aria-labelledby': `${REMINDER_ID}-title`,
      'data-reminder-reason': String(reason || ''),
      'data-on-keydown': REMINDER_KEY_ACTION,
    },
  });
  region.appendChild(
    el('strong', {
      className: 'rkf-backup-reminder__title',
      attrs: { id: `${REMINDER_ID}-title` },
      text: t('storageSafeguard.reminderTitle'),
    }),
  );
  // Visible text; the announcement goes through the persistent status region.
  const text = el('p', {
    className: 'rkf-backup-reminder__text',
    text: t(REMINDER_TEXT[reason] || REMINDER_TEXT.changes),
  });
  region.appendChild(text);
  const actions = el('div', { className: 'rkf-backup-reminder__actions' });
  // Registered actions; data-storage-action stays as the stable test hook
  // and artifact marker (scripts/assessment-storage-markers.mjs).
  const backup = el('button', {
    className: 'rkf-storage-btn rkf-storage-btn--primary',
    attrs: {
      type: 'button',
      'data-action': REMINDER_RUN_ACTION,
      'data-storage-action': 'reminder-full-backup',
    },
    text: t('storageSafeguard.reminderAction'),
  });
  const later = el('button', {
    className: 'rkf-storage-btn',
    attrs: {
      type: 'button',
      'data-action': REMINDER_LATER_ACTION,
      'data-storage-action': 'reminder-later',
    },
    text: t('storageSafeguard.reminderLater'),
  });
  actions.append(backup, later);
  region.appendChild(actions);
  document.body.appendChild(region);
  announceReminder(`${t('storageSafeguard.reminderTitle')}. ${text.textContent}`);
  ensureLanguageListener();
  return region;
}

function workingRevision() {
  try {
    const revision = (registeredWorkingRevisionSource() || getWorkingRevision)?.();
    return Number.isSafeInteger(revision) ? revision : null;
  } catch {
    return null;
  }
}

/** One reminder tick: record a change, show a due reminder. */
export function backupReminderTick(now = Date.now()) {
  const revision = workingRevision();
  // A counted backup holds this revision: compare against it, so an edit
  // after the backup is recorded and one before it is not.
  const backedUp = takeBackupRevision(reminderScope);
  if (backedUp !== null) lastRevision = backedUp;
  if (revision !== null && lastRevision !== null && revision !== lastRevision)
    recordAssessmentChange({ scopeKey: reminderScope, now });
  if (revision !== null) lastRevision = revision;
  // Same rule as the status panel of the shell: before the first entry there is nothing to back up.
  const state = readBackupReminderState(reminderScope);
  if (
    state.dirtySince !== null &&
    state.lastBackupAt === null &&
    reminderPresenter?.nothingEntered?.()
  ) {
    forgetOwnChanges({ scopeKey: reminderScope, now });
    return { due: false, reason: null, dueAt: null };
  }
  const verdict = evaluateBackupReminder(state, now, {
    strict: strictReminder,
  });
  if (
    verdict.due &&
    !document.getElementById(REMINDER_ID) &&
    !reminderPresenter?.visible?.() &&
    !getCurrentModal() &&
    document.visibilityState !== 'hidden'
  )
    showBackupReminder(verdict.reason, { now });
  return verdict;
}

async function startReminderLoop() {
  reminderScope = await ownReminderScopeKey();
  try {
    const { getAnalysisWorkingRevision } = await import('../analysis-working-revision.js');
    getWorkingRevision = getAnalysisWorkingRevision;
    // Retain the initial raw baseline so the first edit after opening an
    // existing project is still seen. While no project is open, detached
    // autosave bookkeeping is not an assessment change.
    lastRevision = workingRevision();
    const { getActiveProjectId } = await import('../../portfolio/projects-store.js');
    getWorkingRevision = () => (getActiveProjectId() ? getAnalysisWorkingRevision() : null);
  } catch {
    getWorkingRevision = null;
    lastRevision = null;
  }
  setTimeout(() => backupReminderTick(), REMINDER_START_DELAY_MS);
  reminderTimer = setInterval(() => backupReminderTick(), REMINDER_POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') backupReminderTick();
    // Leaving the page: record a pending change before the tab is frozen.
    else if (workingRevision() !== lastRevision) backupReminderTick();
  });
}

/** Starts the runtime once per page. */
export async function startStorageSafeguard({ support = checkBrowserSupport() } = {}) {
  if (started) return { started: false };
  started = true;
  strictReminder = support?.secureContext === false;
  registerStorageSafeguardActions();
  mountStatusEntryPoint();
  observePortfolioOverview();
  mountBrowserHint(support);
  ensureReminderLiveRegion();
  await startReminderLoop();
  return { started: true, reminderTimer: reminderTimer !== null };
}
