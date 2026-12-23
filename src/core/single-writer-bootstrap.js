import {
  SINGLE_WRITER_CANDIDATE_PREFIX,
  SINGLE_WRITER_CHANNEL,
  SINGLE_WRITER_ELECTION_MS,
  SINGLE_WRITER_EPOCH_KEY,
  SINGLE_WRITER_HANDOVER_CHANNEL,
  SINGLE_WRITER_HEARTBEAT_MS,
  SINGLE_WRITER_LEASE_KEY,
  SINGLE_WRITER_LEASE_TTL_MS,
  SINGLE_WRITER_PROBE_MS,
  SINGLE_WRITER_SETTLE_MS,
  SINGLE_WRITER_SIGNAL_KEY,
  SINGLE_WRITER_TAKEOVER_INTENT_KEY,
  SINGLE_WRITER_TAKEOVER_INTENT_MS,
  canReclaimExpiredSingleWriterLease,
  electSingleWriterCandidate,
  isSingleWriterLeaseLive,
  makeSingleWriterLease,
  ownsSingleWriterLease,
  parseSingleWriterLease,
  renewSingleWriterLease,
} from './single-writer-lease.js';
import {
  HANDOVER_REQUEST,
  createHandoverHolder,
  createHandoverRequester,
  epochAllowsWriter,
  makeSingleWriterEpoch,
  parseHandoverSignal,
} from './single-writer-handover.js';
import { ASSESSMENT_STORAGE_AUTHORITY_KEY } from './storage-key-policy.js';
import { runWriterRelease } from './writer-release-boundary.js';
import deTranslations from '../i18n/de.js';
import enTranslations from '../i18n/en.js';
import { mountEarlyBrandLockup } from '../brand/early-brand-lockup.js';
import {
  physicalNamespaceEntry,
  storageNamespaceReceipt,
  isNamespaceScopedKey,
  logicalStorageKey,
  normalizeStorageNamespaceId,
  physicalStorageKey,
} from './storage-namespace.js';
import { RISKFANT_STORAGE_PARTITION_ID, storagePartitionName } from './storage-partition.js';


// The storage partition (core/storage-partition.js) owns its own lock, lease,
// candidates and channel: tabs of another app on the same origin never block
// riskfant, tabs of riskfant keep the single-writer guard.
const STORAGE_PARTITION = RISKFANT_STORAGE_PARTITION_ID;
const WEB_LOCK_NAME = storagePartitionName('riskfant:single-writer:v1', STORAGE_PARTITION);
const LEASE_KEY = storagePartitionName(SINGLE_WRITER_LEASE_KEY, STORAGE_PARTITION);
const CANDIDATE_PREFIX = `${SINGLE_WRITER_CANDIDATE_PREFIX.slice(0, -1)}@${STORAGE_PARTITION}:`;
const CHANNEL_NAME = storagePartitionName(SINGLE_WRITER_CHANNEL, STORAGE_PARTITION);
const EPOCH_KEY = storagePartitionName(SINGLE_WRITER_EPOCH_KEY, STORAGE_PARTITION);
const SIGNAL_KEY = storagePartitionName(SINGLE_WRITER_SIGNAL_KEY, STORAGE_PARTITION);
const TAKEOVER_INTENT_KEY = storagePartitionName(
  SINGLE_WRITER_TAKEOVER_INTENT_KEY,
  STORAGE_PARTITION,
);
const HANDOVER_CHANNEL_NAME = storagePartitionName(
  SINGLE_WRITER_HANDOVER_CHANNEL,
  STORAGE_PARTITION,
);
const STATUS_EVENT = 'rkf-single-writer-status';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function randomId(prefix) {
  try {
    if (typeof crypto?.randomUUID === 'function') return `${prefix}-${crypto.randomUUID()}`;
    const bytes = new Uint32Array(4);
    crypto.getRandomValues(bytes);
    return `${prefix}-${[...bytes].map((value) => value.toString(36)).join('')}`;
  } catch {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }
}

function safeUrlLanguage() {
  try {
    const value = new URLSearchParams(location.search).get('lang');
    if (value === 'de' || value === 'en') return value;
  } catch {
    // Continue with persisted/browser language.
  }
  return null;
}

function preferredLanguage(rawGetItem) {
  const fromUrl = safeUrlLanguage();
  if (fromUrl) return fromUrl;
  try {
    const value = rawGetItem?.('riskfant_language');
    if (value === 'de' || value === 'en') return value;
    try {
      const parsed = JSON.parse(value);
      if (parsed === 'de' || parsed === 'en') return parsed;
    } catch {
      // Plain string preference.
    }
  } catch {
    // Browser preference remains available without storage.
  }
  return String(navigator.language || '')
    .toLowerCase()
    .startsWith('de')
    ? 'de'
    : 'en';
}

const SINGLE_WRITER_COPY_KEYS = Object.freeze({
  eyebrow: 'singleWriter.eyebrow',
  title: 'singleWriter.title',
  body: 'singleWriter.body',
  action: 'singleWriter.action',
  actionAutomatic: 'singleWriter.actionAutomatic',
  assurance: 'singleWriter.assurance',
  retry: 'singleWriter.retry',
  retrying: 'singleWriter.retrying',
  details: 'singleWriter.details',
  reason: 'singleWriter.reason',
  language: 'singleWriter.language',
  germanLabel: 'singleWriter.language.de',
  englishLabel: 'singleWriter.language.en',
  recoveryEyebrow: 'singleWriter.recovery.eyebrow',
  recoveryTitle: 'singleWriter.recovery.title',
  recoveryBody: 'singleWriter.recovery.body',
  recoveryAction: 'singleWriter.recovery.action',
  recoveryAssurance: 'singleWriter.recovery.assurance',
  coordinationEyebrow: 'singleWriter.coordination.eyebrow',
  coordinationTitle: 'singleWriter.coordination.title',
  coordinationBody: 'singleWriter.coordination.body',
  coordinationAction: 'singleWriter.coordination.action',
  coordinationAssurance: 'singleWriter.coordination.assurance',
  takingOver: 'singleWriter.takingOver',
  handover: 'singleWriter.handover',
  handoverHint: 'singleWriter.handoverHint',
  handoverWaiting: 'singleWriter.handover.waiting',
  handoverSaving: 'singleWriter.handover.saving',
  handoverReleased: 'singleWriter.handover.released',
  handoverNoAnswer: 'singleWriter.handover.noAnswer',
  handoverFailed: 'singleWriter.handover.failed',
  handedOverEyebrow: 'singleWriter.handedOver.eyebrow',
  handedOverTitle: 'singleWriter.handedOver.title',
  handedOverBody: 'singleWriter.handedOver.body',
  handedOverAction: 'singleWriter.handedOver.action',
  handedOverAssurance: 'singleWriter.handedOver.assurance',
  reclaim: 'singleWriter.reclaim',
});

/**
 * Hand-over of the writer role between tabs of the same storage partition
 * (Web Locks and lease, also `file:`; core/single-writer-handover.js). The
 * holding tab saves, becomes read-only and releases; only then does the
 * requesting tab take the role.
 */
function handoverAvailable(mode, reason) {
  return (
    (mode === 'web-locks' || mode === 'lease') &&
    (reason === 'another-tab-active' || reason === 'lease-conflict' || reason === 'ownership-lost')
  );
}

function copyFor(language) {
  // This screen runs before the application entry registers the core i18n runtime. Resolve
  // against the canonical parity-checked dictionaries without touching storage
  // or starting any application module.
  const translations = language === 'de' ? deTranslations : enTranslations;
  return Object.fromEntries(
    Object.entries(SINGLE_WRITER_COPY_KEYS).map(([field, key]) => [field, translations[key]]),
  );
}

// Readable state for the technical details: the internal reason code itself never appears on the
// screen (it stays in the diagnostics); every known code has its own text, unknown ones the generic one.
const REASON_TEXT_KEYS = Object.freeze({
  'boot-pending': 'singleWriter.state.bootPending',
  'another-tab-active': 'singleWriter.state.anotherTabActive',
  'lock-unavailable': 'singleWriter.state.lockUnavailable',
  'lease-conflict': 'singleWriter.state.leaseConflict',
  'ownership-lost': 'singleWriter.state.ownershipLost',
  'handed-over': 'singleWriter.state.handedOver',
  'page-suspended': 'singleWriter.state.pageSuspended',
  'coordination-unavailable': 'singleWriter.state.coordinationUnavailable',
  'recovery-failed': 'singleWriter.state.recoveryFailed',
});

export function singleWriterReasonText(language, reason) {
  const translations = language === 'de' ? deTranslations : enTranslations;
  const key = REASON_TEXT_KEYS[reason] || REASON_TEXT_KEYS['coordination-unavailable'];
  return translations[key];
}

function safeReason(reason) {
  const known = new Set([
    'boot-pending',
    'another-tab-active',
    'lock-unavailable',
    'lease-conflict',
    'ownership-lost',
    'handed-over',
    'page-suspended',
    'coordination-unavailable',
    'recovery-failed',
  ]);
  return known.has(reason) ? reason : 'coordination-unavailable';
}

function recoveryBlockMarkup(language, detail) {
  const text = copyFor(language);
  const recoveryReason = singleWriterReasonText(
    language,
    REASON_TEXT_KEYS[detail?.reason] ? detail.reason : 'recovery-failed',
  );
  return `
    <main id="rkf-single-writer-block" class="rkf-single-writer-block" tabindex="-1">
      <section class="rkf-single-writer-card" aria-labelledby="rkf-single-writer-title">
        <div data-rkf-early-brand-host></div>
        <div class="rkf-single-writer-status is-warning"><span aria-hidden="true"></span>${text.recoveryEyebrow}</div>
        <h1 id="rkf-single-writer-title">${text.recoveryTitle}</h1>
        <p class="rkf-single-writer-lead">${text.recoveryBody}</p>
        <div class="rkf-single-writer-guidance">
          <p><strong>1.</strong> ${text.recoveryAction}</p>
          <p><strong>2.</strong> ${text.recoveryAssurance}</p>
        </div>
        <button type="button" class="rkf-single-writer-retry" data-action="single-writer-retry">${text.retry}</button>
        <details class="rkf-single-writer-details"><summary>${text.details}</summary><p>${text.reason}: ${recoveryReason}</p></details>
        <div class="rkf-single-writer-language" role="group" aria-label="${text.language}">
          <button type="button" data-action="single-writer-language" data-language="de" aria-pressed="${language === 'de'}">${text.germanLabel}</button>
          <button type="button" data-action="single-writer-language" data-language="en" aria-pressed="${language === 'en'}">${text.englishLabel}</button>
        </div>
      </section>
    </main>`;
}

const HANDOVER_PROGRESS_KEYS = Object.freeze({
  waiting: 'handoverWaiting',
  saving: 'handoverSaving',
  released: 'handoverReleased',
  'no-answer': 'handoverNoAnswer',
  failed: 'handoverFailed',
});

function handoverProgressText(language, progress) {
  const field = HANDOVER_PROGRESS_KEYS[progress];
  if (!field) return '';
  return String(copyFor(language)[field] || '').replace(
    '{seconds}',
    String(Math.ceil(SINGLE_WRITER_LEASE_TTL_MS / 1000)),
  );
}

function languageGroupMarkup(language, text) {
  return `<div class="rkf-single-writer-language" role="group" aria-label="${text.language}">
          <button type="button" data-action="single-writer-language" data-language="de" aria-pressed="${language === 'de'}">${text.germanLabel}</button>
          <button type="button" data-action="single-writer-language" data-language="en" aria-pressed="${language === 'en'}">${text.englishLabel}</button>
        </div>`;
}

// Read-only page of a tab that handed its writer role over: it saved, it no
// longer writes, and it can ask for the role back.
function handedOverMarkup(language) {
  const text = copyFor(language);
  return `
    <main id="rkf-single-writer-block" class="rkf-single-writer-block" tabindex="-1" data-rkf-single-writer-handed-over>
      <section class="rkf-single-writer-card" aria-labelledby="rkf-single-writer-title">
        <div data-rkf-early-brand-host></div>
        <div class="rkf-single-writer-status"><span aria-hidden="true"></span>${text.handedOverEyebrow}</div>
        <h1 id="rkf-single-writer-title">${text.handedOverTitle}</h1>
        <p class="rkf-single-writer-lead">${text.handedOverBody}</p>
        <div class="rkf-single-writer-guidance">
          <p><strong>1.</strong> ${text.handedOverAction}</p>
          <p><strong>2.</strong> ${text.handedOverAssurance}</p>
        </div>
        <button type="button" class="rkf-single-writer-retry rkf-single-writer-takeover" data-action="single-writer-reclaim">${text.reclaim}</button>
        <details class="rkf-single-writer-details">
          <summary>${text.details}</summary>
          <p>${text.reason}: ${singleWriterReasonText(language, 'handed-over')}</p>
        </details>
        ${languageGroupMarkup(language, text)}
      </section>
    </main>`;
}

function handoverActionsMarkup(language, progress) {
  const text = copyFor(language);
  const busy =
    progress === 'waiting' ||
    progress === 'saving' ||
    progress === 'released' ||
    progress === 'no-answer';
  const disabled = busy ? ' disabled aria-busy="true"' : '';
  return `<p class="rkf-single-writer-takeover-hint rkf-single-writer-handover-hint">${text.handoverHint}</p>
        <p class="rkf-single-writer-handover-progress" data-rkf-handover-progress role="status" aria-live="polite">${handoverProgressText(language, progress)}</p>
        <div class="rkf-single-writer-actions">
          <button type="button" class="rkf-single-writer-retry rkf-single-writer-takeover" data-action="single-writer-handover"${disabled}>${busy ? text.takingOver : text.handover}</button>
          <button type="button" class="rkf-single-writer-retry rkf-single-writer-retry--secondary" data-action="single-writer-retry"${disabled}>${text.retry}</button>
        </div>`;
}

function blockMarkup(language, reason, mode = '', progress = null) {
  if (reason === 'handed-over') return handedOverMarkup(language);
  const text = copyFor(language);
  const coordinationUnavailable = reason === 'coordination-unavailable';
  const eyebrow = coordinationUnavailable ? text.coordinationEyebrow : text.eyebrow;
  const title = coordinationUnavailable ? text.coordinationTitle : text.title;
  const body = coordinationUnavailable ? text.coordinationBody : text.body;
  const action = coordinationUnavailable
    ? text.coordinationAction
    : mode === 'lease'
      ? text.actionAutomatic
      : text.action;
  const assurance = coordinationUnavailable ? text.coordinationAssurance : text.assurance;
  return `
    <main id="rkf-single-writer-block" class="rkf-single-writer-block" tabindex="-1">
      <section class="rkf-single-writer-card" aria-labelledby="rkf-single-writer-title">
        <div data-rkf-early-brand-host></div>
        <div class="rkf-single-writer-status${coordinationUnavailable ? ' is-warning' : ''}"><span aria-hidden="true"></span>${eyebrow}</div>
        <h1 id="rkf-single-writer-title">${title}</h1>
        <p class="rkf-single-writer-lead">${body}</p>
        <div class="rkf-single-writer-guidance">
          <p><strong>1.</strong> ${action}</p>
          <p><strong>2.</strong> ${assurance}</p>
        </div>
        ${
          handoverAvailable(mode, reason)
            ? handoverActionsMarkup(language, progress)
            : `<button type="button" class="rkf-single-writer-retry" data-action="single-writer-retry">${text.retry}</button>`
        }
        <details class="rkf-single-writer-details">
          <summary>${text.details}</summary>
          <p>${text.reason}: ${singleWriterReasonText(language, safeReason(reason))}</p>
        </details>
        <div class="rkf-single-writer-language" role="group" aria-label="${text.language}">
          <button type="button" data-action="single-writer-language" data-language="de" aria-pressed="${language === 'de'}">${text.germanLabel}</button>
          <button type="button" data-action="single-writer-language" data-language="en" aria-pressed="${language === 'en'}">${text.englishLabel}</button>
        </div>
      </section>
    </main>`;
}

/**
 * Install and acquire the sole-writer capability before any application module
 * is imported. A false result means the caller must not import the application entry.
 */
export async function acquireSingleWriter() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, reason: 'coordination-unavailable' };
  }

  const ownerId = randomId('tab');
  const token = randomId('lease');
  const storageNamespaceId = normalizeStorageNamespaceId(STORAGE_PARTITION);
  const originalBodyClass = document.body?.className || '';
  const originalBody = document.body?.cloneNode(true) || null;
  originalBody?.querySelectorAll?.('script').forEach((script) => script.remove());
  let releaseWebLock = null;
  // Nobody held the single writer when this page got it on the regular way (no hand-over, no steal): the
  // Web Lock was free, or the shared lease was gone or expired without an answer from its owner.
  let vacant = false;
  let channel = null;
  let heartbeatTimer = null;
  let blockedRetryTimer = null;
  let automaticRetryInFlight = false;
  let lifecycleClosing = false;
  let language = 'en';
  let fallbackStorage = null;
  let fallbackRaw = null;
  // Hand-over: own epoch, signal channel, running request.
  const ownEpoch = makeSingleWriterEpoch(ownerId, token);
  let handoverChannel = null;
  let handoverRequester = null;
  let handoverProgress = null;
  const seenSignals = new Set();

  const status = {
    state: 'boot-pending',
    ownerId,
    mode: null,
    reason: 'boot-pending',
    acquiredAt: null,
    appBootStarted: false,
    appBooted: false,
    retryAttempts: 0,
    automaticRetryAttempts: 0,
    continueBoot: null,
    assertOwnership: () => ownershipResult(),
    isOwner: () => ownershipResult().ok === true,
    retry: () => retry(),
    blockForRecovery: (detail) => blockForRecovery(detail),
  };

  Object.defineProperty(globalThis, '__RKF_SINGLE_WRITER_REQUIRED__', {
    value: true,
    configurable: false,
    enumerable: false,
    writable: false,
  });
  Object.defineProperty(globalThis, '__RKF_SINGLE_WRITER__', {
    value: status,
    configurable: false,
    enumerable: false,
    writable: false,
  });

  let nativeSetItem;
  let nativeRemoveItem;
  let nativeClear;
  let nativeGetItem;
  let nativeKey;
  let nativeLengthGet;
  try {
    nativeSetItem = Storage.prototype.setItem;
    nativeRemoveItem = Storage.prototype.removeItem;
    nativeClear = Storage.prototype.clear;
    nativeGetItem = Storage.prototype.getItem;
    nativeKey = Storage.prototype.key;
    nativeLengthGet = Object.getOwnPropertyDescriptor(Storage.prototype, 'length')?.get;
    if (typeof nativeKey !== 'function' || typeof nativeLengthGet !== 'function') {
      throw new Error('storage-enumeration-contract-unavailable');
    }
    language = preferredLanguage((key) => nativeGetItem.call(localStorage, key));
  } catch {
    transition('blocked', 'coordination-unavailable');
    renderBlocked();
    return status.assertOwnership();
  }

  function emitStatus() {
    try {
      window.dispatchEvent(
        new CustomEvent(STATUS_EVENT, {
          detail: {
            state: status.state,
            mode: status.mode,
            ownerId: status.ownerId,
            reason: status.reason,
          },
        }),
      );
    } catch {
      // Diagnostics only.
    }
  }

  function transition(state, reason, mode = status.mode) {
    status.state = state;
    status.reason = reason;
    status.mode = mode;
    if (state === 'writer' && status.acquiredAt == null) status.acquiredAt = Date.now();
    emitStatus();
  }

  function currentFallbackLease() {
    if (!fallbackStorage || !fallbackRaw) return null;
    try {
      return parseSingleWriterLease(fallbackRaw.getItem(LEASE_KEY));
    } catch {
      return null;
    }
  }

  // A throttled heartbeat (background tab, App Nap, sleep) lets the own lease
  // expire although no other tab exists. Renew it instead of blocking the
  // only tab with "already open in another tab" (see
  // canReclaimExpiredSingleWriterLease for the safety argument).
  function reclaimExpiredOwnLease(lease) {
    try {
      const now = Date.now();
      const foreign = activeCandidates(now).filter((candidate) => candidate !== ownerId);
      if (!canReclaimExpiredSingleWriterLease(lease, ownerId, token, now, foreign)) return false;
      fallbackRaw.setItem(
        LEASE_KEY,
        JSON.stringify(renewSingleWriterLease(lease, now, SINGLE_WRITER_LEASE_TTL_MS)),
      );
      return ownsSingleWriterLease(currentFallbackLease(), ownerId, token, Date.now());
    } catch {
      return false;
    }
  }

  function ownershipResult() {
    let ok = status.state === 'writer';
    let reason = status.reason;
    if (ok && status.mode === 'lease') {
      const lease = currentFallbackLease();
      ok =
        ownsSingleWriterLease(lease, ownerId, token, Date.now()) || reclaimExpiredOwnLease(lease);
      if (!ok) {
        reason = 'ownership-lost';
        loseOwnership(reason);
      }
    }
    if (ok && status.mode === 'web-locks' && !epochIsOwn()) {
      // A tab that took the role over (hand-over, or steal after the lease
      // period) wrote its epoch: this tab's lock was stolen or released even
      // if the abort of its lock request was not processed yet. The check
      // runs inside every storage write, so a late timer cannot write.
      ok = false;
      reason = 'ownership-lost';
      loseOwnership(reason);
    }
    return ok
      ? { ok: true, state: 'writer', ownerId, mode: status.mode, vacant }
      : {
          ok: false,
          state: status.state,
          ownerId,
          mode: status.mode,
          reason: safeReason(reason),
        };
  }

  function epochIsOwn() {
    let raw = null;
    try {
      raw = sharedRaw().getItem(EPOCH_KEY);
    } catch {
      raw = null;
    }
    return epochAllowsWriter(raw, ownerId, token);
  }

  function writeOwnEpoch() {
    try {
      sharedRaw().setItem(EPOCH_KEY, ownEpoch);
    } catch {
      // Without the epoch the lock still excludes a second writer; the
      // stolen-lock abort and the IndexedDB fence remain.
    }
  }

  function writeDenied(operation, key) {
    const current = ownershipResult();
    if (!lifecycleClosing) {
      loseOwnership(current.reason || 'ownership-lost');
    }
    const error = new DOMException(
      `Storage ${operation} denied: this tab does not own the application single-writer capability${key ? ` (${String(key)})` : ''}.`,
      'InvalidStateError',
    );
    throw error;
  }

  function mappedLocalStorageKey(key) {
    return physicalStorageKey(storageNamespaceId, key);
  }

  function visibleLocalStorageEntries() {
    const entries = [];
    const length = nativeLengthGet.call(localStorage);
    for (let index = 0; index < length; index += 1) {
      const physicalKey = nativeKey.call(localStorage, index);
      if (physicalKey == null) continue;
      const logicalKey = logicalStorageKey(
        storageNamespaceId,
        physicalKey,
      );
      if (logicalKey == null) continue;
      entries.push({ logicalKey, physicalKey });
    }
    return entries;
  }

  // This is the last line of defence after a fallback lease loss or BFCache
  // resume. The second tab never imports the app, and a tab that lost its
  // authority cannot persist even one stale autosave.
  try {
    Object.defineProperties(Storage.prototype, {
      getItem: {
        configurable: true,
        writable: true,
        value(key) {
          const mappedKey = this === localStorage ? mappedLocalStorageKey(key) : key;
          return nativeGetItem.call(this, mappedKey);
        },
      },
      setItem: {
        configurable: true,
        writable: true,
        value(key, value) {
          if (!ownershipResult().ok) return writeDenied('setItem', key);
          const mappedKey = this === localStorage ? mappedLocalStorageKey(key) : key;
          return nativeSetItem.call(this, mappedKey, value);
        },
      },
      removeItem: {
        configurable: true,
        writable: true,
        value(key) {
          if (!ownershipResult().ok) return writeDenied('removeItem', key);
          const mappedKey = this === localStorage ? mappedLocalStorageKey(key) : key;
          return nativeRemoveItem.call(this, mappedKey);
        },
      },
      clear: {
        configurable: true,
        writable: true,
        value() {
          if (!ownershipResult().ok) return writeDenied('clear');
          if (this === localStorage) {
            for (const { logicalKey, physicalKey } of visibleLocalStorageEntries()) {
              if (!isNamespaceScopedKey(logicalKey, storageNamespaceId)) {
                continue;
              }
              // localStorage.clear() cannot withdraw a published IndexedDB authority.
              if (logicalKey === ASSESSMENT_STORAGE_AUTHORITY_KEY) continue;
              nativeRemoveItem.call(this, physicalKey);
            }
            return;
          }
          return nativeClear.call(this);
        },
      },
      key: {
        configurable: true,
        writable: true,
        value(index) {
          if (this !== localStorage) {
            return nativeKey.call(this, index);
          }
          const normalizedIndex = Number(index);
          if (!Number.isInteger(normalizedIndex) || normalizedIndex < 0) return null;
          return visibleLocalStorageEntries()[normalizedIndex]?.logicalKey || null;
        },
      },
      length: {
        configurable: true,
        get() {
          if (this !== localStorage) {
            return nativeLengthGet.call(this);
          }
          return visibleLocalStorageEntries().length;
        },
      },
    });
    Object.defineProperty(globalThis, '__RKF_STORAGE_NAMESPACE__', {
      value: storageNamespaceReceipt(storageNamespaceId),
      configurable: false,
      enumerable: false,
      writable: false,
    });
    Object.defineProperty(globalThis, '__RKF_STORAGE_NAMESPACE_ADMIN__', {
      value: Object.freeze({
        active: true,
        profileId: storageNamespaceId,
        physicalKey(logicalKey) {
          return mappedLocalStorageKey(logicalKey);
        },
        listProfileEntries() {
          const entries = [];
          const length = nativeLengthGet.call(localStorage);
          for (let index = 0; index < length; index += 1) {
            const physicalKey = nativeKey.call(localStorage, index);
            const entry = physicalNamespaceEntry(physicalKey);
            // A storage partition sees only its own entries: the delete
            // console, budget and raw export of one partition never touch
            // another partition's data.
            if (entry && entry.profileId === STORAGE_PARTITION) {
              entries.push(entry);
            }
          }
          return entries;
        },
        getPhysicalItem(physicalKey) {
          return nativeGetItem.call(localStorage, String(physicalKey || ''));
        },
        removePhysicalItem(physicalKey) {
          if (!ownershipResult().ok) return writeDenied('removeItem', physicalKey);
          return nativeRemoveItem.call(localStorage, String(physicalKey || ''));
        },
      }),
      configurable: false,
      enumerable: false,
      writable: false,
    });
  } catch {
    transition('blocked', 'coordination-unavailable');
    renderBlocked();
    return status.assertOwnership();
  }

  // Unwrapped localStorage for the hand-over cells (epoch, signal): they are
  // coordination metadata, never mapped to a profile and never refused.
  function sharedRaw() {
    return rawStorage(localStorage);
  }

  function rawStorage(storage) {
    return {
      getItem: (key) => nativeGetItem.call(storage, key),
      setItem: (key, value) => nativeSetItem.call(storage, key, value),
      removeItem: (key) => nativeRemoveItem.call(storage, key),
    };
  }

  function stopHeartbeat() {
    if (heartbeatTimer != null) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  function clearBlockedRetry() {
    if (blockedRetryTimer != null) clearTimeout(blockedRetryTimer);
    blockedRetryTimer = null;
  }

  function blockedRetryDelay() {
    const lease = currentFallbackLease();
    const untilExpiry = Number(lease?.expiresAt) - Date.now();
    if (!Number.isFinite(untilExpiry)) return SINGLE_WRITER_HEARTBEAT_MS;
    return Math.max(
      SINGLE_WRITER_SETTLE_MS,
      Math.min(
        SINGLE_WRITER_LEASE_TTL_MS + SINGLE_WRITER_SETTLE_MS,
        untilExpiry + SINGLE_WRITER_SETTLE_MS,
      ),
    );
  }

  function scheduleBlockedRetry(delayOverride = null) {
    clearBlockedRetry();
    if (
      lifecycleClosing ||
      handoverRequester ||
      status.state !== 'blocked' ||
      status.mode !== 'lease' ||
      !['another-tab-active', 'lease-conflict'].includes(status.reason)
    ) {
      return;
    }
    const delay = Number.isFinite(delayOverride)
      ? Math.max(SINGLE_WRITER_SETTLE_MS, delayOverride)
      : blockedRetryDelay();
    blockedRetryTimer = setTimeout(async () => {
      blockedRetryTimer = null;
      if (
        automaticRetryInFlight ||
        handoverRequester ||
        lifecycleClosing ||
        status.state !== 'blocked'
      )
        return;
      if (isSingleWriterLeaseLive(currentFallbackLease(), Date.now())) {
        scheduleBlockedRetry();
        return;
      }
      automaticRetryInFlight = true;
      status.automaticRetryAttempts += 1;
      try {
        await retry({ automatic: true });
      } finally {
        automaticRetryInFlight = false;
      }
    }, delay);
  }

  function releaseFallbackLease() {
    stopHeartbeat();
    if (!fallbackRaw) return;
    try {
      const lease = parseSingleWriterLease(fallbackRaw.getItem(LEASE_KEY));
      if (lease?.ownerId === ownerId && lease?.token === token) {
        fallbackRaw.removeItem(LEASE_KEY);
      }
    } catch {
      // Page is closing; expiry remains the safe crash fallback.
    }
  }

  function dropAuthority() {
    clearBlockedRetry();
    stopHeartbeat();
    releaseFallbackLease();
    if (releaseWebLock) {
      const releaseLock = releaseWebLock;
      releaseWebLock = null;
      releaseLock();
    }
    try {
      channel?.close();
    } catch {
      // Best-effort cleanup before a guarded retry.
    }
    channel = null;
  }

  function release(reason = 'page-suspended') {
    lifecycleClosing = true;
    transition('suspended', reason);
    dropAuthority();
  }

  function loseOwnership(reason = 'ownership-lost') {
    if (status.state === 'blocked' || status.state === 'lost' || status.state === 'suspended')
      return;
    stopHeartbeat();
    transition('lost', reason);
    if (!lifecycleClosing) renderBlocked();
  }

  // A tab that lost or handed over its role keeps its page modules running
  // (timers, refused saves). Their late surfaces (storage banner, dialogs,
  // toasts) must not cover the read-only page: the page is the only surface
  // until the tab reloads.
  let readOnlySurfaceGuard = null;
  function guardReadOnlySurface() {
    if (readOnlySurfaceGuard || typeof MutationObserver !== 'function' || !document.body) return;
    readOnlySurfaceGuard = new MutationObserver(() => {
      if (status.state !== 'lost') return;
      for (const node of [...document.body.childNodes]) {
        if (node.nodeType === 1 && node.id === 'rkf-single-writer-block') continue;
        node.remove();
      }
    });
    readOnlySurfaceGuard.observe(document.body, { childList: true });
  }

  function restoreOriginalBody() {
    if (!document.body || !originalBody) return false;
    readOnlySurfaceGuard?.disconnect();
    readOnlySurfaceGuard = null;
    document.body.onclick = null;
    document.body.className = originalBodyClass;
    document.body.replaceChildren(
      ...[...originalBody.childNodes].map((node) => node.cloneNode(true)),
    );
    document.documentElement.classList.add('rkf-boot-pending');
    return true;
  }

  async function retry({ automatic = false } = {}) {
    if (status.state === 'boot-pending') return;
    clearBlockedRetry();
    if (!automatic) status.retryAttempts += 1;
    for (const button of document.querySelectorAll('[data-action="single-writer-retry"]')) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.textContent = copyFor(language).retrying;
    }
    if (status.recoveryDetail || status.appBootStarted) {
      restoreOriginalBody();
      location.reload();
      return;
    }

    transition('boot-pending', 'boot-pending', null);
    const acquired = await acquireAuthority();
    if (!acquired.ok) {
      transition('blocked', acquired.reason, acquired.mode || status.mode);
      renderBlocked();
      return;
    }
    await completeAcquisition(acquired);
  }

  async function completeAcquisition(acquired) {
    vacant = acquired.vacant === true;
    transition('writer', null, acquired.mode);
    if (acquired.mode === 'lease') startFallbackHeartbeat();
    restoreOriginalBody();
    if (typeof status.continueBoot !== 'function') {
      dropAuthority();
      transition('blocked', 'coordination-unavailable', acquired.mode);
      renderBlocked();
      return;
    }
    await status.continueBoot();
  }

  // ── Hand-over ──────────────────────────────────────────────────────────
  // Transport: BroadcastChannel, with the storage event of one signal cell
  // as fallback (both are sent; receivers deduplicate).
  function sendSignal(message) {
    try {
      handoverChannel?.postMessage(message);
    } catch {
      // The storage signal below still reaches the other tab.
    }
    try {
      sharedRaw().setItem(SIGNAL_KEY, JSON.stringify({ ...message, at: Date.now() }));
    } catch {
      // The channel above may still reach the other tab.
    }
  }

  function receiveSignal(raw) {
    const message = parseHandoverSignal(raw);
    if (!message || message.sender === ownerId) return;
    const seen = `${message.sender}|${message.type}|${message.id}`;
    if (seenSignals.has(seen)) return;
    if (seenSignals.size > 200) seenSignals.clear();
    seenSignals.add(seen);
    if (message.type === HANDOVER_REQUEST) {
      void handoverHolder.receive(message);
      return;
    }
    handoverRequester?.receive(message);
  }

  // The registered callbacks first and directly; the event informs every other listener.
  function announceRelease(detail) {
    runWriterRelease(detail);
    window.dispatchEvent(new CustomEvent('rkf:single-writer-before-release', { detail }));
  }

  // Every running save completes through the existing lifecycle path: the
  // listeners of the release boundary journal, commit and register the
  // promise that settles with the IndexedDB commit confirmation.
  function flushForHandover() {
    const pending = [];
    announceRelease({
      reason: 'handover',
      waitUntil(promise) {
        if (promise && typeof promise.then === 'function') pending.push(promise);
      },
    });
    return Promise.allSettled(pending);
  }

  // Read-only first (every write is refused from this line on), then the
  // lock is released or the lease assigned to the requesting tab, so no
  // third tab can win an election in between.
  function revokeForHandover(request) {
    clearBlockedRetry();
    stopHeartbeat();
    transition('lost', 'handed-over');
    if (status.mode === 'lease' && fallbackRaw) {
      try {
        const lease = currentFallbackLease();
        if (lease?.ownerId === ownerId && lease?.token === token) {
          fallbackRaw.setItem(
            LEASE_KEY,
            JSON.stringify(
              makeSingleWriterLease({
                ownerId: request.ownerId,
                token: request.token,
                now: Date.now(),
                ttlMs: SINGLE_WRITER_LEASE_TTL_MS,
              }),
            ),
          );
        }
      } catch {
        // The unrenewed lease expires after one period.
      }
    }
    if (releaseWebLock) {
      const releaseLock = releaseWebLock;
      releaseWebLock = null;
      releaseLock();
    }
    try {
      channel?.close();
    } catch {
      // Probe channel of the lease mode only.
    }
    channel = null;
    renderBlocked();
  }

  const handoverHolder = createHandoverHolder({
    sender: ownerId,
    send: sendSignal,
    isWriter: () =>
      !lifecycleClosing &&
      status.state === 'writer' &&
      ownershipResult().ok === true,
    flush: flushForHandover,
    revoke: revokeForHandover,
  });

  function updateHandoverProgress() {
    const node = document.querySelector('[data-rkf-handover-progress]');
    if (node) node.textContent = handoverProgressText(language, handoverProgress);
  }

  async function requestHandover() {
    if (
      handoverRequester ||
      lifecycleClosing ||
      status.state !== 'blocked' ||
      !handoverAvailable(status.mode, status.reason)
    ) {
      return;
    }
    clearBlockedRetry();
    const mode = status.mode;
    const requester = createHandoverRequester({
      mode,
      ownerId,
      token,
      id: randomId('handover'),
      send: sendSignal,
      readLeaseState: () => {
        const lease = currentFallbackLease();
        const now = Date.now();
        return {
          live: isSingleWriterLeaseLive(lease, now),
          assigned: ownsSingleWriterLease(lease, ownerId, token, now),
        };
      },
      // Never steals: a lease only once assigned or not live, a Web
      // Lock only when free (ifAvailable).
      tryAcquire: async ({ assigned }) => {
        if (mode === 'lease') return assigned ? { ok: true } : acquireFallbackLease();
        return acquireWebLock();
      },
      // Web Locks only, after one lease period without a release.
      steal: () => acquireWebLock({ steal: true }),
      onProgress: (progress) => {
        handoverProgress = progress;
        updateHandoverProgress();
      },
    });
    handoverRequester = requester;
    handoverProgress = 'waiting';
    status.handoverAttempts = (status.handoverAttempts || 0) + 1;
    renderBlocked();
    let result;
    try {
      result = await requester.start();
    } catch {
      result = { ok: false, reason: 'another-tab-active' };
    }
    handoverRequester = null;
    status.lastHandover = { ok: result.ok === true, via: result.via || null };
    if (result.ok !== true || lifecycleClosing) {
      handoverProgress = 'failed';
      transition(
        'blocked',
        result.reason === 'lease-conflict' ? 'lease-conflict' : 'another-tab-active',
        mode,
      );
      renderBlocked();
      return;
    }
    handoverProgress = null;
    // continueBoot is registered right after the first acquisition returned.
    for (let tries = 0; typeof status.continueBoot !== 'function' && tries < 20; tries += 1) {
      await wait(50);
    }
    await completeAcquisition({ ok: true, mode });
  }

  // A read-only tab asks for the role back: the reloaded page starts with
  // the hand-over request and then loads the stored state afresh.
  function reclaimAfterReload() {
    try {
      rawStorage(sessionStorage).setItem(TAKEOVER_INTENT_KEY, String(Date.now()));
    } catch {
      // Without the intent the reloaded page shows the block with the button.
    }
    restoreOriginalBody();
    location.reload();
  }

  function consumeTakeoverIntent() {
    try {
      const raw = rawStorage(sessionStorage).getItem(TAKEOVER_INTENT_KEY);
      if (raw == null) return false;
      rawStorage(sessionStorage).removeItem(TAKEOVER_INTENT_KEY);
      const age = Date.now() - Number(raw);
      return Number.isFinite(age) && age >= 0 && age <= SINGLE_WRITER_TAKEOVER_INTENT_MS;
    } catch {
      return false;
    }
  }

  handoverChannel = (() => {
    if (typeof BroadcastChannel !== 'function') return null;
    try {
      return new BroadcastChannel(HANDOVER_CHANNEL_NAME);
    } catch {
      return null;
    }
  })();
  handoverChannel?.addEventListener('message', (event) => receiveSignal(event.data));
  window.addEventListener(
    'storage',
    (event) => {
      if (event.key === SIGNAL_KEY && event.newValue) receiveSignal(event.newValue);
    },
    { capture: true },
  );

  function renderBlocked() {
    if (!document.body) return;
    document.documentElement.lang = language;
    document.documentElement.classList.remove('rkf-boot-pending');
    document.body.className = 'rkf-single-writer-body';
    document.body.innerHTML = status.recoveryDetail
      ? recoveryBlockMarkup(language, status.recoveryDetail)
      : blockMarkup(language, status.reason, status.mode, handoverProgress);
    mountEarlyBrandLockup(document.querySelector('[data-rkf-early-brand-host]'));
    if (status.state === 'lost') guardReadOnlySurface();
    const block = document.getElementById('rkf-single-writer-block');
    block?.focus({ preventScroll: true });
    document.body.onclick = (event) => {
      const action = event.target.closest?.('[data-action]');
      if (!action) return;
      if (action.dataset.action === 'single-writer-retry') void retry();
      if (action.dataset.action === 'single-writer-handover') {
        // A tab that already ran the application reloads first: the fresh
        // page requests the role and loads the stored state.
        if (status.appBootStarted || status.state === 'lost') reclaimAfterReload();
        else void requestHandover();
      }
      if (action.dataset.action === 'single-writer-reclaim') {
        reclaimAfterReload();
      }
      if (action.dataset.action === 'single-writer-language') {
        const next = action.dataset.language;
        if (next !== 'de' && next !== 'en') return;
        language = next;
        renderBlocked();
      }
    };
    scheduleBlockedRetry();
  }

  function blockForRecovery(detail) {
    dropAuthority();
    status.recoveryDetail = detail || { reason: 'recovery-failed' };
    transition('blocked', 'recovery-failed', status.mode);
    renderBlocked();
    return status.assertOwnership();
  }

  function verifyOnResume() {
    if (lifecycleClosing) return;
    // `pageshow`, `focus` and `visibilitychange` may fire while the initial
    // lease election is still in progress. No authority exists yet in that
    // state, so treating the expected negative ownership probe as a loss would
    // replace the original application DOM and then let the election continue
    // on the wrong shell. The acquisition result below is the sole authority
    // that may transition boot-pending to writer/blocked.
    if (status.state === 'boot-pending') return;
    if (!ownershipResult().ok) loseOwnership('ownership-lost');
  }

  window.addEventListener('focus', verifyOnResume, { capture: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'visible') verifyOnResume();
    },
    { capture: true },
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) {
        lifecycleClosing = false;
        loseOwnership('page-suspended');
        location.reload();
      } else {
        verifyOnResume();
      }
    },
    { capture: true },
  );
  const releaseForLifecycle = (reason) => {
    // Give guarded persistence clients one synchronous boundary before storage
    // authority is relinquished. Event-listener phase alone is insufficient at
    // the Window target because registration order can still release first.
    announceRelease({ reason });
    release(reason);
  };
  window.addEventListener('pagehide', () => releaseForLifecycle('page-suspended'), {
    capture: true,
  });
  // Do not relinquish writer authority on `beforeunload`: that event may be
  // cancelled by the user. Releasing here would leave a tab that stays open in
  // a suspended, non-writing state. Guarded persistence performs its
  // best-effort flush and may request confirmation on `beforeunload`; authority
  // is released only once navigation actually proceeds (`pagehide`) or the
  // document is frozen.
  document.addEventListener('freeze', () => releaseForLifecycle('page-suspended'), {
    capture: true,
  });
  document.addEventListener(
    'resume',
    () => {
      location.reload();
    },
    { capture: true },
  );

  async function acquireWebLock({ steal = false } = {}) {
    if (!navigator.locks || typeof navigator.locks.request !== 'function') {
      return { supported: false, ok: false, reason: 'lock-unavailable' };
    }
    let resolveAttempt;
    let attemptSettled = false;
    const attempt = new Promise((resolve) => {
      resolveAttempt = resolve;
    });
    const finish = (value) => {
      if (attemptSettled) return false;
      attemptSettled = true;
      resolveAttempt(value);
      return true;
    };
    try {
      void navigator.locks
        .request(
          WEB_LOCK_NAME,
          // `steal` (hand-over after one lease period without a release) takes the
          // lock from the other tab; its request ends with an AbortError, which that
          // tab handles as `ownership-lost`.
          steal ? { mode: 'exclusive', steal: true } : { mode: 'exclusive', ifAvailable: true },
          async (lock) => {
            if (!lock) {
              finish({ supported: true, ok: false, reason: 'another-tab-active' });
              return;
            }
            let release;
            const held = new Promise((resolve) => {
              release = resolve;
            });
            // Fencing: the epoch names this tab before it may write. A holder
            // whose lock was just stolen refuses its next write on it.
            writeOwnEpoch();
            if (!finish({ supported: true, ok: true, mode: 'web-locks' })) {
              release();
              return;
            }
            releaseWebLock = release;
            await held;
          },
        )
        .catch(() => {
          if (!finish({ supported: false, ok: false, reason: 'lock-unavailable' })) {
            loseOwnership('ownership-lost');
          }
        });
      const timeout = wait(2_000).then(() => {
        finish({ supported: false, ok: false, reason: 'lock-unavailable' });
      });
      await Promise.race([attempt, timeout]);
      return await attempt;
    } catch {
      return { supported: false, ok: false, reason: 'lock-unavailable' };
    }
  }

  function openChannel() {
    if (typeof BroadcastChannel !== 'function') return null;
    try {
      return new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }

  async function probeExpiredWriter(lease) {
    if (!channel || !lease) return false;
    const nonce = randomId('probe');
    let answered = false;
    const handler = (event) => {
      const message = event.data;
      if (
        message?.type === 'alive' &&
        message.nonce === nonce &&
        message.ownerId === lease.ownerId &&
        message.token === lease.token
      ) {
        answered = true;
      }
    };
    channel.addEventListener('message', handler);
    channel.postMessage({ type: 'probe', nonce, ownerId: lease.ownerId, token: lease.token });
    await wait(SINGLE_WRITER_PROBE_MS);
    channel.removeEventListener('message', handler);
    return answered;
  }

  function installChannelHandler() {
    if (!channel) return;
    channel.addEventListener('message', (event) => {
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (
        message.type === 'probe' &&
        status.state === 'writer' &&
        status.mode === 'lease' &&
        message.ownerId === ownerId &&
        message.token === token
      ) {
        const lease = currentFallbackLease();
        if (lease?.ownerId === ownerId && lease?.token === token) {
          const renewed = renewSingleWriterLease(lease, Date.now(), SINGLE_WRITER_LEASE_TTL_MS);
          fallbackRaw.setItem(LEASE_KEY, JSON.stringify(renewed));
          channel.postMessage({ type: 'alive', nonce: message.nonce, ownerId, token });
        } else {
          loseOwnership('ownership-lost');
        }
      }
    });
  }

  function activeCandidates(now) {
    const candidates = [];
    const staleBefore = now - SINGLE_WRITER_LEASE_TTL_MS * 2;
    for (let index = fallbackStorage.length - 1; index >= 0; index -= 1) {
      const key = fallbackStorage.key(index);
      if (!key?.startsWith(CANDIDATE_PREFIX)) continue;
      const contender = key.slice(CANDIDATE_PREFIX.length);
      const raw = fallbackRaw.getItem(key);
      const createdAt = Number(raw);
      if (!Number.isFinite(createdAt) || createdAt < staleBefore) {
        fallbackRaw.removeItem(key);
      } else {
        candidates.push(contender);
      }
    }
    return candidates;
  }

  async function acquireFallbackLease() {
    try {
      fallbackStorage = localStorage;
      fallbackRaw = rawStorage(fallbackStorage);
      const testKey = `${CANDIDATE_PREFIX}probe-${ownerId}`;
      fallbackRaw.setItem(testKey, String(Date.now()));
      if (fallbackRaw.getItem(testKey) == null) throw new Error('lease readback failed');
      fallbackRaw.removeItem(testKey);
    } catch {
      return { ok: false, reason: 'coordination-unavailable' };
    }

    if (!channel) {
      channel = openChannel();
      installChannelHandler();
    }

    let existing = currentFallbackLease();
    if (isSingleWriterLeaseLive(existing, Date.now())) {
      return { ok: false, reason: 'another-tab-active' };
    }
    if (existing && (await probeExpiredWriter(existing))) {
      return { ok: false, reason: 'another-tab-active' };
    }

    const candidateKey = `${CANDIDATE_PREFIX}${ownerId}`;
    fallbackRaw.setItem(candidateKey, String(Date.now()));
    try {
      await wait(SINGLE_WRITER_ELECTION_MS);
      existing = currentFallbackLease();
      if (isSingleWriterLeaseLive(existing, Date.now())) {
        return { ok: false, reason: 'another-tab-active' };
      }
      const winner = electSingleWriterCandidate(activeCandidates(Date.now()));
      if (winner !== ownerId) return { ok: false, reason: 'lease-conflict' };

      const lease = makeSingleWriterLease({
        ownerId,
        token,
        now: Date.now(),
        ttlMs: SINGLE_WRITER_LEASE_TTL_MS,
      });
      fallbackRaw.setItem(LEASE_KEY, JSON.stringify(lease));
      if (!ownsSingleWriterLease(currentFallbackLease(), ownerId, token, Date.now())) {
        return { ok: false, reason: 'lease-conflict' };
      }

      channel?.postMessage({ type: 'claim', ownerId, token });
      await wait(SINGLE_WRITER_SETTLE_MS);
      if (!ownsSingleWriterLease(currentFallbackLease(), ownerId, token, Date.now())) {
        return { ok: false, reason: 'lease-conflict' };
      }
      return { ok: true, mode: 'lease' };
    } finally {
      try {
        fallbackRaw.removeItem(candidateKey);
      } catch {
        // Candidate expires and is removed by the next election.
      }
    }
  }

  function startFallbackHeartbeat() {
    const heartbeat = () => {
      try {
        const lease = currentFallbackLease();
        if (lease?.ownerId !== ownerId || lease?.token !== token) {
          loseOwnership('ownership-lost');
          return;
        }
        const renewed = renewSingleWriterLease(lease, Date.now(), SINGLE_WRITER_LEASE_TTL_MS);
        fallbackRaw.setItem(LEASE_KEY, JSON.stringify(renewed));
        if (!ownsSingleWriterLease(currentFallbackLease(), ownerId, token, Date.now())) {
          loseOwnership('ownership-lost');
        }
      } catch {
        loseOwnership('ownership-lost');
      }
    };
    heartbeatTimer = setInterval(heartbeat, SINGLE_WRITER_HEARTBEAT_MS);
  }

  window.addEventListener(
    'storage',
    (event) => {
      if (event.key !== LEASE_KEY || status.mode !== 'lease') return;
      if (
        status.state === 'blocked' &&
        ['another-tab-active', 'lease-conflict'].includes(status.reason)
      ) {
        scheduleBlockedRetry(event.newValue == null ? SINGLE_WRITER_SETTLE_MS : null);
        return;
      }
      verifyOnResume();
    },
    { capture: true },
  );

  async function acquireAuthority() {
    // `file:` documents are opaque/unique security origins in Chromium. Two
    // identical offline tabs are not guaranteed to share one Web Lock manager,
    // so delivery files intentionally use the readback-verified shared lease.
    // HTTP(S) deployments keep Web Locks as the primary browser-lifetime mutex.
    const canTrustOriginScopedWebLocks =
      location.protocol === 'https:' || location.protocol === 'http:';
    const webLocksAvailable =
      canTrustOriginScopedWebLocks &&
      navigator.locks &&
      typeof navigator.locks.request === 'function';
    if (webLocksAvailable) {
      const lock = await acquireWebLock();
      if (lock.ok) return { ok: true, mode: 'web-locks', vacant: true };
      if (lock.reason === 'another-tab-active') {
        return { ok: false, reason: 'another-tab-active', mode: 'web-locks' };
      }
      // Never mix coordination algorithms on one HTTP(S) origin. If one tab
      // owns a Web Lock while another silently falls back to a lease, both can
      // become writers. A present-but-failing Web Locks API therefore blocks
      // startup; the lease is used only when Web Locks is genuinely absent.
      return { ok: false, reason: 'coordination-unavailable', mode: 'web-locks' };
    }
    // Firefox drops the last localStorage change of a closing page unless the page touches the storage
    // once more in `unload`: the lease given back in `pagehide` would stay, and the reopened application
    // would wait for a window that does not exist. A page restored from the page cache reloads anyway.
    window.addEventListener('unload', releaseFallbackLease);
    const lease = await acquireFallbackLease();
    return lease.ok
      ? { ok: true, mode: 'lease', vacant: true }
      : { ok: false, reason: lease.reason, mode: 'lease' };
  }

  const authority = await acquireAuthority();
  const takeoverIntent = consumeTakeoverIntent();
  if (!authority.ok) {
    transition('blocked', authority.reason, authority.mode);
    renderBlocked();
    // The reclaim action of the read-only page: request the role now.
    if (takeoverIntent && handoverAvailable(authority.mode, authority.reason)) {
      setTimeout(() => void requestHandover(), 0);
    }
    return status.assertOwnership();
  }
  vacant = authority.vacant === true;
  transition('writer', null, authority.mode);
  if (authority.mode === 'lease') startFallbackHeartbeat();
  return status.assertOwnership();
}

export function registerSingleWriterBootContinuation(callback) {
  const status = globalThis.__RKF_SINGLE_WRITER__;
  if (!status || typeof callback !== 'function') return false;
  status.continueBoot = callback;
  return true;
}

export function markSingleWriterAppBootStarted() {
  const status = globalThis.__RKF_SINGLE_WRITER__;
  if (status) status.appBootStarted = true;
}

export function markSingleWriterAppBooted() {
  const status = globalThis.__RKF_SINGLE_WRITER__;
  if (status) status.appBooted = true;
}
