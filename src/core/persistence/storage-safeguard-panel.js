/** Storage status section of the storage dialog.
 * The section comes first in the dialog, and its first control is
 * the full backup: under storage pressure the independent copy outside the
 * browser is the first remedy, before freeing space.
 *
 * The section shows the origin-wide estimate (labelled as such), the byte sum
 * of this workspace's assessments, the localStorage headroom, the persistent
 * storage answer of the browser (permanently visible here while
 * persisted() is false, no permanent banner) and, outside the Chromium
 * family, the "not officially supported" hint. `unknown` is never shown
 * as sufficient space, and a missing assessment database under a confirmed
 * storage authority is shown as missing data (red), never as "not created yet".
 *
 * The dialog renders the section synchronously from the last known status
 * and refreshes the figures in the background (storage-pressure-dialog.js),
 * so a full backup in progress survives a rebuild of the section.
 *
 * Loaded on demand by components/storage-pressure-dialog.js. DOM via createElement
 * and textContent only, no inline styles. The section's buttons run
 * through registered actions (data-action, core/event-delegation.js); their
 * dialog context (backup, emergency export, measure request) is kept per
 * section element. `data-storage-action` stays the stable test hook.
 */
import './storage-safeguard.css';
import { getCurrentLanguage, registerTranslations, t } from '../i18n.js';
import { quotedNames } from '../../utils/quoted-names.js';
import { registerAction } from '../event-delegation.js';
import { registerStorageSafeguardTranslations } from '../../i18n/storage-safeguard.js';
import { PRESSURE, formatBytes } from '../storage-budget.js';
import {
  CUTOVER_STATE,
  REMOVAL_BLOCK,
  removalDecision,
  collectIndexedDbStorageStatus,
  describeCutoverState,
  measureRepositoryUsage,
  probeRepositoryPresence,
} from './storage-status.js';
import { checkBrowserSupport } from './browser-support.js';
import {
  FULL_BACKUP_KIND,
  FULL_BACKUP_USER_ACTION,
  ownOfflineAssessmentScope,
  recordConfirmedEmergencyBackup,
  runFullBackup,
} from './full-backup.js';

registerStorageSafeguardTranslations(registerTranslations);

const SECTION_TITLE_ID = 'rkf-storage-safeguard-title';
const LEVEL_KEY = Object.freeze({
  [PRESSURE.GREEN]: 'storageSafeguard.levelGreen',
  [PRESSURE.AMBER]: 'storageSafeguard.levelAmber',
  [PRESSURE.RED]: 'storageSafeguard.levelRed',
  [PRESSURE.UNKNOWN]: 'storageSafeguard.levelUnknown',
});

// Result of the last full backup in this dialog session. The dialog rebuilds
// its content after every action; the announcement must survive that.
let lastResult = null;
// A full backup in progress; a rebuild of the section keeps it visible.
let backupInFlight = false;

export function resetSafeguardSession() {
  lastResult = null;
}

/** Storage authority as CUTOVER_STATE plus its migration id (read only;
 * never throws). `key` identifies the authority for the shared readings: a
 * reading taken under another authority is never reused.
 * The authority module is loaded on demand. */
export async function readCutoverSnapshot() {
  try {
    const { readOfflineStorageAuthority } = await import('./storage-authority.js');
    const authority = readOfflineStorageAuthority();
    const state = describeCutoverState(authority);
    const migrationId = authority?.ok ? String(authority.record?.migrationId || '') : '';
    return { state, migrationId, key: `${state}:${migrationId}` };
  } catch {
    return { state: CUTOVER_STATE.UNKNOWN, migrationId: '', key: `${CUTOVER_STATE.UNKNOWN}:` };
  }
}

/** Storage authority as CUTOVER_STATE (read only; never throws). */
export async function readCutoverState() {
  return (await readCutoverSnapshot()).state;
}

/** Accepts a readCutoverSnapshot() result or a bare CUTOVER_STATE (tests). */
function snapshotOf(value) {
  if (value && typeof value === 'object')
    return { state: value.state, key: String(value.key ?? `${value.state}:`) };
  return { state: value, key: `${value}:` };
}

/** Title and intro of the status-only dialog ("Storage status" entry). */
export function statusDialogCopy() {
  return {
    title: t('storageSafeguard.statusDialogTitle'),
    intro: t('storageSafeguard.statusDialogIntro'),
  };
}

/** Note above the consumer rows when assessment rows in localStorage are
 * kept under a storage authority marker: they are never offered for removal. */
export function buildKeptRowsNote() {
  return el('p', {
    className: 'rkf-safeguard__no-removal',
    attrs: { 'data-storage-safeguard-rows-kept': 'true' },
    text: t('storageSafeguard.rowsKept'),
  });
}

/** The user confirmed the emergency project file as saved (dialog).
 * `candidate`: the confirmed recovery candidate (working revision of the
 * file); `startedAt`: the time the dialog took before the export. */
export function noteEmergencyBackupConfirmed({ candidate, startedAt } = {}) {
  return recordConfirmedEmergencyBackup({ candidate, startedAt });
}

/** Note above the localStorage gauge under a confirmed storage authority: the
 * gauge covers the settings, the writer lease and the marker. Assessment
 * storage is shown by the repository reading above. */
export function buildLocalGaugeNote() {
  return el('p', {
    className: 'rkf-safeguard__gauge-note',
    attrs: { 'data-storage-safeguard-local-gauge': 'settings' },
    text: t('storageSafeguard.localGaugeAfterCutover'),
  });
}

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  if (opts.text != null) node.textContent = String(opts.text);
  return node;
}

/** Placeholder while the figures are read: the full backup is usable at
 * once, the dialog never waits for a database scan before it opens. */
export function pendingSafeguardStatus() {
  return { pending: true, level: PRESSURE.UNKNOWN };
}

// Last collected status and its time, shared by the dialog and the proactive
// notice of the portfolio overview (storage-safeguard.js).
let cachedStatus = null;
let cachedAt = 0;
let inFlight = null;

/** A repository byte sum is taken at most this often unless the user asks
 * for it ("Measure data size"); rerenders of the dialog reuse it. */
export const REPOSITORY_READING_MAX_AGE_MS = 60_000;

// Last repository reading ({ reading, at, full, scopeKey, authorityKey }) and
// the reading in flight ({ promise, full, scopeKey, authorityKey, controller,
// consumers }), shared by every caller of this page.
let repositoryReading = null;
let repositoryInFlight = null;
// Raised by invalidateRepositoryReading: a reading or status started before
// the invalidation is never cached afterwards.
let readingGeneration = 0;

/** Consumers of a shared reading: the storage dialog may abort its scan on
 * close, a proactive notice waiting for the same reading keeps it alive. */
export const READING_CONSUMER = Object.freeze({ DIALOG: 'dialog', NOTICE: 'notice' });

function scopeKeyOf(scope) {
  try {
    return JSON.stringify(scope ?? null);
  } catch {
    return '';
  }
}

function coversRequest(entry, full, scopeKey, authorityKey) {
  if (!entry) return false;
  // Never across another scope or another storage authority (state or
  // migration id): an absence under one authority says nothing about another.
  if (entry.scopeKey !== scopeKey || entry.authorityKey !== authorityKey) return false;
  // An absent database has no byte sum to take: a presence answer covers it.
  return !full || entry.full === true || entry.reading?.present === false;
}

/**
 * Repository reading for the status: at most one reading in
 * flight, a full byte sum (measureRepositoryUsage: short batched readonly
 * transactions) at most every REPOSITORY_READING_MAX_AGE_MS, otherwise the
 * cached one. `full: false` asks for the presence probe only (no cursor);
 * any fresh reading of the same scope and authority satisfies it. `force`
 * skips the age check, never an equivalent reading already in flight.
 * `authorityKey` (readCutoverSnapshot().key) binds the reading to the
 * storage authority: after a publication, a rollback or a reset no earlier
 * reading is reused. A full scan can be aborted by its last
 * consumer (abortRepositoryReading); an aborted scan is never cached.
 * @returns {Promise<object>} measureRepositoryUsage()/probeRepositoryPresence() result
 */
export function readRepositoryReading({
  scope,
  full = false,
  force = false,
  authorityKey = '',
  consumer = READING_CONSUMER.DIALOG,
  now = Date.now(),
  maxAgeMs = REPOSITORY_READING_MAX_AGE_MS,
  measureFull = measureRepositoryUsage,
  measurePresence = probeRepositoryPresence,
} = {}) {
  const scopeKey = scopeKeyOf(scope);
  const key = String(authorityKey);
  if (repositoryInFlight && coversRequest(repositoryInFlight, full, scopeKey, key)) {
    repositoryInFlight.consumers.add(consumer);
    return repositoryInFlight.promise;
  }
  if (
    !force &&
    repositoryReading &&
    now - repositoryReading.at < maxAgeMs &&
    coversRequest(repositoryReading, full, scopeKey, key)
  )
    return Promise.resolve(repositoryReading.reading);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const measure = full ? measureFull : measurePresence;
  const generation = readingGeneration;
  const promise = Promise.resolve()
    .then(() => measure({ scope, ...(full && controller ? { signal: controller.signal } : {}) }))
    .catch((error) => ({ ok: false, reason: error?.name || 'measure-failed' }))
    .then((reading) => {
      // An aborted scan is never cached, whatever it returned, nor a scan
      // started before an invalidation (purge, data reset).
      if (
        reading?.reason !== 'measure-aborted' &&
        controller?.signal.aborted !== true &&
        generation === readingGeneration
      )
        repositoryReading = { reading, at: Date.now(), full, scopeKey, authorityKey: key };
      return reading;
    })
    .finally(() => {
      if (repositoryInFlight?.promise === promise) repositoryInFlight = null;
    });
  repositoryInFlight = {
    promise,
    full,
    scopeKey,
    authorityKey: key,
    controller,
    consumers: new Set([consumer]),
  };
  return promise;
}

/**
 * The consumer stops waiting for the reading in flight (the storage dialog
 * closed). A full scan is aborted between two batches once no consumer is
 * left, so no IndexedDB connection stays open for a closed dialog.
 * @returns {boolean} true when a scan was aborted
 */
export function abortRepositoryReading(consumer = READING_CONSUMER.DIALOG) {
  const entry = repositoryInFlight;
  if (!entry) return false;
  entry.consumers.delete(consumer);
  if (entry.consumers.size > 0 || !entry.full || !entry.controller) return false;
  entry.controller.abort();
  // A later request (dialog opened again) starts a new reading instead of
  // joining the aborted one.
  repositoryInFlight = null;
  return true;
}

/** Forgets every reading of this page (authority commit, data reset or
 * database deletion call this; readings are also bound to the authority).
 * A scan in flight is aborted and neither it nor a status collected before
 * the invalidation is cached afterwards. */
export function invalidateRepositoryReading() {
  readingGeneration += 1;
  repositoryInFlight?.controller?.abort();
  repositoryInFlight = null;
  inFlight = null;
  repositoryReading = null;
  cachedStatus = null;
  cachedAt = 0;
}

/** Test seam: forget the repository reading of this page. */
export function resetRepositoryReadingForTests() {
  repositoryReading = null;
  repositoryInFlight = null;
  cachedStatus = null;
  cachedAt = 0;
  inFlight = null;
}

/**
 * Cached status for proactive notices: a fresh collection at most every
 * `maxAgeMs` and never across a change of the storage authority (state or
 * migration id), concurrent callers share one reading. The proactive reading
 * checks only the presence of the database (no byte sum, no cursor over the
 * records) unless a fresh byte sum of the dialog exists.
 * @returns {Promise<object>} collectSafeguardStatus() result
 */
export async function readCachedSafeguardStatus({
  maxAgeMs = 60_000,
  now = Date.now(),
  cutoverState = readCutoverSnapshot,
  collect,
} = {}) {
  const snapshot = snapshotOf(await cutoverState());
  if (cachedStatus && now - cachedAt < maxAgeMs && cachedStatus.authorityKey === snapshot.key)
    return cachedStatus;
  if (inFlight && inFlight.authorityKey === snapshot.key) return inFlight.promise;
  const promise = collectSafeguardStatus({
    full: false,
    consumer: READING_CONSUMER.NOTICE,
    cutoverState: async () => snapshot,
    ...(collect ? { collect } : {}),
  }).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { promise, authorityKey: snapshot.key };
  return promise;
}

/**
 * Reads every status figure; never throws. `full`: the byte sum of the
 * repository (dialog in its status mode, or on request); otherwise the
 * presence probe only (proactive notice, dialog during a save failure).
 * The repository reading is shared and throttled (readRepositoryReading);
 * origin estimate, localStorage probe and marker are read each time (cheap).
 */
export async function collectSafeguardStatus({
  collect = collectIndexedDbStorageStatus,
  support = checkBrowserSupport,
  cutoverState = readCutoverSnapshot,
  full = true,
  force = false,
  consumer = READING_CONSUMER.DIALOG,
  measureFull,
  measurePresence,
} = {}) {
  let status;
  let authorityKey = `${CUTOVER_STATE.UNKNOWN}:`;
  const generation = readingGeneration;
  try {
    const [scope, snapshotValue] = await Promise.all([ownOfflineAssessmentScope(), cutoverState()]);
    const snapshot = snapshotOf(snapshotValue);
    authorityKey = snapshot.key;
    status = await collect({
      scope,
      cutover: snapshot.state,
      measureRepository: (options) =>
        readRepositoryReading({
          ...options,
          full,
          force,
          authorityKey,
          consumer,
          ...(measureFull ? { measureFull } : {}),
          ...(measurePresence ? { measurePresence } : {}),
        }),
    });
  } catch (error) {
    status = {
      level: PRESSURE.UNKNOWN,
      origin: { ok: false, reason: error?.name || 'status-failed' },
      repository: { ok: false, reason: error?.name || 'status-failed' },
      localStorage: { level: PRESSURE.UNKNOWN, usedBytes: 0 },
      persisted: null,
      cutover: CUTOVER_STATE.UNKNOWN,
    };
  }
  let browser;
  try {
    browser = support();
  } catch {
    browser = { ok: false, officiallySupported: false, engine: 'unknown', missing: [] };
  }
  const collected = { ...status, browser, authorityKey };
  // An aborted scan (dialog closed during the byte sum) and a status started
  // before an invalidation are returned, never cached: the proactive notice
  // takes a new presence reading instead.
  if (status?.repository?.reason !== 'measure-aborted' && generation === readingGeneration) {
    cachedStatus = collected;
    cachedAt = Date.now();
  }
  return collected;
}

function originText(origin) {
  if (origin?.ok !== true) return t('storageSafeguard.originUnknown');
  // A local file's origin covers every local file; a copy served over http(s)
  // names the website instead of the technical "origin".
  const servedOverHttp = /^https?:$/.test(globalThis.location?.protocol || '');
  return t(servedOverHttp ? 'storageSafeguard.originUsageSite' : 'storageSafeguard.originUsage', {
    used: formatBytes(origin.usage),
    quota: formatBytes(origin.quota),
  });
}

function hasByteSum(repository) {
  return Number.isFinite(repository?.headBytes) && Number.isFinite(repository?.totalBytes);
}

function repositoryText(repository) {
  if (repository?.ok !== true)
    return t('storageSafeguard.repositoryUnknown', {
      code: String(repository?.reason || 'unknown').slice(0, 80),
    });
  if (repository.present !== true) {
    if (repository.missingAfterCutover === true)
      return t('storageSafeguard.repositoryMissingAfterCutover');
    return repository.level === PRESSURE.GREEN
      ? t('storageSafeguard.repositoryMissing')
      : t('storageSafeguard.repositoryMissingUnclear');
  }
  // Presence probe only (save failure): no byte sum taken.
  if (!hasByteSum(repository)) return t('storageSafeguard.repositoryPresent');
  return t('storageSafeguard.repositoryUsage', {
    current: formatBytes(repository.headBytes),
    total: formatBytes(repository.totalBytes),
  });
}

function persistedText(persisted, secureContext) {
  // Without a secure context navigator.storage is missing: the storage cannot
  // be made persistent at all, which is more than "no answer".
  if (secureContext === false) return t('storageSafeguard.persistedInsecure');
  if (persisted === true) return t('storageSafeguard.persistedTrue');
  if (persisted === false) return t('storageSafeguard.persistedFalse');
  return t('storageSafeguard.persistedUnknown');
}

/** User-facing text of a full backup result (shared with the runtime). */
export function describeBackupResult(result) {
  return resultText(result);
}

function resultText(result) {
  if (!result) return '';
  if (result.ok) {
    const filename = result.filename || '';
    // The emergency file counts once the user confirms it below.
    if (result.kind === FULL_BACKUP_KIND.EMERGENCY)
      return t('storageSafeguard.fullBackupEmergencyConfirm', { filename });
    const parts = [
      result.partial || Number(result.omitted) > 0
        ? t('storageSafeguard.fullBackupPartial', { filename, count: result.omitted || 0 })
        : Number(result.fileCount) > 1
          ? t('storageSafeguard.fullBackupStartedFiles', { filename, count: result.fileCount })
          : t('storageSafeguard.fullBackupStarted', { filename }),
    ];
    if (result.notRestorable?.length)
      parts.push(
        t('storageSafeguard.fullBackupNotRestorable', {
          names: quotedNames(
            result.notRestorable.map(({ name }) => name),
            getCurrentLanguage(),
          ),
        }),
      );
    if (result.savedStateOnly && result.failureActive)
      parts.push(t('storageSafeguard.fullBackupSavedOnly'));
    if (result.changedDuringBackup) parts.push(t('storageSafeguard.fullBackupChangedDuring'));
    if (result.cutoverPending) parts.push(t('storageSafeguard.fullBackupCutoverPending'));
    if (result.countedAsBackup === false) parts.push(t('storageSafeguard.reminderStaysActive'));
    return parts.join(' ');
  }
  if (result.userAction === FULL_BACKUP_USER_ACTION.USE_EMERGENCY)
    return t('storageSafeguard.fullBackupUseEmergency');
  if (result.userAction === FULL_BACKUP_USER_ACTION.CLOSE_ASSESSMENT)
    return t('storageSafeguard.fullBackupOpenAssessment');
  if (result.reason === 'cutover-pending') return t('storageSafeguard.fullBackupCutoverRefused');
  return t('storageSafeguard.fullBackupFailed', {
    code: String(result.reason || 'full-backup-failed').slice(0, 80),
  });
}

/** Registered actions of the section (data-action through
 * core/event-delegation.js). The dialog context of each mounted section
 * (backup, emergency export, result callback, measure request) is kept per
 * section element; a rebuilt section brings its own. */
export const SAFEGUARD_BACKUP_ACTION = 'storageSafeguardFullBackup';
export const SAFEGUARD_MEASURE_ACTION = 'storageSafeguardMeasure';
const sectionContexts = new WeakMap();
let sectionActionsRegistered = false;

function sectionContext(button) {
  const section = button?.closest?.('[data-storage-safeguard]');
  return section ? { section, context: sectionContexts.get(section) } : null;
}

async function runSectionBackup(button) {
  const found = sectionContext(button);
  if (!found?.context) return;
  const { section, context } = found;
  if (button.disabled || backupInFlight) return;
  const announcement = section.querySelector('[data-storage-safeguard-result]');
  backupInFlight = true;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  if (announcement) announcement.textContent = t('storageSafeguard.fullBackupPreparing');
  let result;
  try {
    result = await context.backup({ emergencyExport: context.emergencyExport });
  } catch (error) {
    result = { ok: false, reason: error?.name || 'full-backup-failed' };
  } finally {
    backupInFlight = false;
  }
  lastResult = {
    ...result,
    failureActive:
      typeof result?.failureActive === 'boolean'
        ? result.failureActive
        : typeof context.emergencyExport === 'function',
  };
  // A closing dialog remains connected briefly while its replacement is
  // already visible. Complete every registered mounted section, as they share
  // this backup state, and also release the original nodes if detached.
  const liveSections = [...document.querySelectorAll('[data-storage-safeguard]')].filter(
    (mounted) => sectionContexts.has(mounted),
  );
  const liveButtons = liveSections.map((mounted) =>
    mounted.querySelector('[data-storage-action="full-backup"]'),
  );
  const liveAnnouncements = liveSections.map((mounted) =>
    mounted.querySelector('[data-storage-safeguard-result]'),
  );
  for (const node of new Set([button, ...liveButtons].filter(Boolean))) {
    node.disabled = false;
    node.removeAttribute('aria-busy');
  }
  for (const node of new Set([announcement, ...liveAnnouncements].filter(Boolean))) {
    node.textContent = resultText(lastResult);
    node.setAttribute('data-storage-safeguard-result', lastResult.ok ? 'ok' : 'failed');
  }
  if (typeof context.onBackupResult === 'function') await context.onBackupResult(lastResult);
}

function runSectionMeasure(button) {
  const found = sectionContext(button);
  if (!found?.context || button.disabled || typeof found.context.onMeasure !== 'function') return;
  button.disabled = true;
  found.context.onMeasure();
}

/** Registers the section's actions once. */
export function registerSafeguardSectionActions() {
  if (sectionActionsRegistered) return;
  sectionActionsRegistered = true;
  registerAction(SAFEGUARD_BACKUP_ACTION, (button) => void runSectionBackup(button));
  registerAction(SAFEGUARD_MEASURE_ACTION, (button) => runSectionMeasure(button));
}

/**
 * Builds the section.
 * @param {object} status collectSafeguardStatus() result
 * @param {{ emergencyExport?: Function|null, failureReason?: string|null,
 *   backup?: Function, onBackupResult?: Function }} [options]
 *   emergencyExport: the dialog's export of the current in-memory state,
 *   passed only while saving fails.
 *   onMeasure: the dialog's explicit request for the byte sum; offered when
 *   the status holds the presence probe only (save failure).
 */
export function buildSafeguardSection(
  status,
  {
    emergencyExport = null,
    failureReason = null,
    backup = runFullBackup,
    onBackupResult = null,
    onMeasure = null,
  } = {},
) {
  registerSafeguardSectionActions();
  const level = Object.prototype.hasOwnProperty.call(LEVEL_KEY, status?.level)
    ? status.level
    : PRESSURE.UNKNOWN;
  const section = el('section', {
    className: 'rkf-safeguard',
    attrs: {
      'data-storage-safeguard': 'true',
      'data-level': level,
      'aria-labelledby': SECTION_TITLE_ID,
    },
  });
  sectionContexts.set(section, { backup, emergencyExport, onBackupResult, onMeasure });
  section.appendChild(
    el('h4', {
      className: 'rkf-safeguard__title',
      attrs: { id: SECTION_TITLE_ID },
      text: t('storageSafeguard.sectionTitle'),
    }),
  );

  const actions = el('div', { className: 'rkf-safeguard__actions' });
  const backupButton = el('button', {
    className: 'rkf-storage-btn rkf-storage-btn--primary',
    attrs: {
      type: 'button',
      'data-action': SAFEGUARD_BACKUP_ACTION,
      'data-storage-action': 'full-backup',
      'aria-describedby': 'rkf-storage-safeguard-hint',
    },
    text: t('storageSafeguard.fullBackupAction'),
  });
  actions.appendChild(backupButton);
  section.appendChild(actions);
  section.appendChild(
    el('p', {
      className: 'rkf-safeguard__hint',
      attrs: { id: 'rkf-storage-safeguard-hint' },
      text: t('storageSafeguard.fullBackupHint'),
    }),
  );
  const announcement = el('p', {
    className: 'rkf-safeguard__result',
    attrs: {
      role: 'status',
      'aria-live': 'polite',
      'data-storage-safeguard-result': lastResult ? (lastResult.ok ? 'ok' : 'failed') : '',
    },
    text: resultText(lastResult),
  });
  section.appendChild(announcement);

  if (backupInFlight) {
    backupButton.disabled = true;
    backupButton.setAttribute('aria-busy', 'true');
    announcement.textContent = t('storageSafeguard.fullBackupPreparing');
  }

  const facts = el('ul', { className: 'rkf-safeguard__facts' });
  const fact = (name, text, extra = {}) => {
    const item = el('li', { attrs: { 'data-fact': name, ...extra }, text });
    facts.appendChild(item);
    return item;
  };
  const appendNoRemoval = () => {
    // Same decision as the dialog's rows; the authority case has its own note
    // above the rows (buildKeptRowsNote).
    if (removalDecision(failureReason, CUTOVER_STATE.NONE).blockedBy === REMOVAL_BLOCK.FAILURE)
      section.appendChild(
        el('p', {
          className: 'rkf-safeguard__no-removal',
          attrs: { 'data-storage-safeguard-no-removal': String(failureReason) },
          text: t('storageSafeguard.noRemoval'),
        }),
      );
  };
  if (status?.pending === true) {
    fact('level', t('storageSafeguard.levelPending'), { 'data-level': 'pending' });
    section.setAttribute('aria-busy', 'true');
    section.appendChild(facts);
    appendNoRemoval();
    return section;
  }
  // Missing assessments under a confirmed authority are a data problem, not a
  // full storage: the level line names it instead of "storage full".
  if (status?.repository?.missingAfterCutover === true)
    fact('level', t('storageSafeguard.levelDataMissing'), { 'data-level': level });
  else fact('level', t(LEVEL_KEY[level]), { 'data-level': level });
  fact('origin', originText(status?.origin));
  fact('origin-scope', t('storageSafeguard.originScope'));
  const repositoryFact = fact(
    'repository',
    status?.measuring === true
      ? t('storageSafeguard.measurePending')
      : repositoryText(status?.repository),
  );
  // During a save failure the dialog takes no byte sum by itself (no cursor
  // next to the retry); the user may ask for it.
  if (
    typeof onMeasure === 'function' &&
    status?.repository?.ok === true &&
    status.repository.present === true &&
    (!hasByteSum(status.repository) || status.measuring === true)
  ) {
    const measure = el('button', {
      className: 'rkf-storage-btn',
      attrs: {
        type: 'button',
        'data-action': SAFEGUARD_MEASURE_ACTION,
        'data-storage-action': 'measure-repository',
      },
      text: t('storageSafeguard.measureAction'),
    });
    if (status.measuring === true) {
      measure.disabled = true;
      measure.setAttribute('aria-busy', 'true');
    }
    repositoryFact.appendChild(document.createTextNode(' '));
    repositoryFact.appendChild(measure);
  }
  const local = status?.localStorage;
  const repositoryAuthority = status?.cutover === CUTOVER_STATE.COMMITTED;
  fact(
    'local',
    local && local.level !== PRESSURE.UNKNOWN
      ? t(
          repositoryAuthority
            ? 'storageSafeguard.localRetainedUsage'
            : 'storageSafeguard.localUsage',
          { size: formatBytes(local.usedBytes) },
        )
      : t(
          repositoryAuthority
            ? 'storageSafeguard.localRetainedUnknown'
            : 'storageSafeguard.localUnknown',
        ),
    { 'data-level': local?.level || PRESSURE.UNKNOWN },
  );
  // Without a secure context (plain http) the storage cannot be made
  // persistent and the connection has no transport protection:
  // both facts are marked, independent of the space level.
  const insecure = status?.browser?.secureContext === false;
  fact('persisted', persistedText(status?.persisted, status?.browser?.secureContext), {
    'data-persisted': insecure ? 'insecure' : String(status?.persisted ?? 'unknown'),
    ...(insecure ? { 'data-level': PRESSURE.AMBER } : {}),
  });
  if (insecure)
    fact('connection', t('storageSafeguard.connectionInsecure'), {
      'data-level': PRESSURE.AMBER,
    });
  if (status?.browser?.officiallySupported !== true)
    fact('browser', t('storageSafeguard.browserUnofficial'), {
      'data-engine': String(status?.browser?.engine || 'unknown'),
    });
  section.appendChild(facts);
  appendNoRemoval();
  return section;
}

export { FULL_BACKUP_KIND };
export {
  NO_REMOVAL_FAILURE_REASONS,
  REMOVAL_BLOCK,
  isRemovalOffered,
  removalDecision,
} from './storage-status.js';
