/**
 * @file core/storage-budget.js
 * @module core/storage-budget
 *
 * Measurement layer for the local storage budget.
 *
 * WHY THIS MODULE EXISTS
 *   The browser gives no reliable API for the localStorage ceiling.
 *   `navigator.storage.estimate()` reports the *origin* quota (gigabytes for
 *   IndexedDB/Cache) and is off by roughly three orders of magnitude for
 *   localStorage - using it for a fill gauge would be actively misleading.
 *
 *   This module therefore never guesses a ceiling. It answers the only
 *   question that matters to the user - "is there still room for what I am
 *   about to write?" - with a real, immediately reverted write probe. That is
 *   a measurement, not an estimate, and it is exactly the operation that would
 *   happen for real a moment later.
 *
 * SINGLE SOURCE FOR QUOTA DETECTION
 *   `isQuotaError()` is the canonical, cross-browser detector, so autosave,
 *   project creation, snapshot swap and the import path all classify the
 *   same failure identically.
 *
 * OWNERSHIP
 *   Every probe goes through `localStorage.setItem`, which the single-writer
 *   bootstrap wraps (see core/single-writer-bootstrap.js). A tab that lost
 *   write authority therefore cannot probe either - the resulting
 *   `InvalidStateError` is deliberately NOT reported as storage pressure.
 */


/** Key used for the transient probe value. Never persisted. */
const PROBE_KEY = '__riskfant_budget_probe__';

/** Product key prefixes that count towards the measured usage. */
const PRODUCT_KEY_PATTERNS = [
  /^riskfant_/i,
  /^riskfant\./i,
  /^rkfAutoSave/,
];

/**
 * Smallest write we still consider "the user can keep working".
 * Below this the application is effectively read-only.
 */
export const SMALL_DELTA_BYTES = 64 * 1024;

/**
 * Reference size used when no caller-specific payload size is known.
 *
 * Measured against the largest real assessment shipped as a demo: 2.12 MB as
 * localStorage actually accounts for it. Note the unit - localStorage charges
 * two bytes per UTF-16 code unit, so counting the same payload as UTF-8 halves
 * it and understates the real cost. Measured ceiling for comparison: 9.94 MB,
 * identical for `file://` and `http://` origins.
 */
export const REFERENCE_ASSESSMENT_BYTES = 2 * 1024 * 1024;

export const PRESSURE = Object.freeze({
  GREEN: 'green',
  AMBER: 'amber',
  RED: 'red',
  UNKNOWN: 'unknown',
});

/**
 * Detects a storage quota failure across browsers.
 * Chrome/Edge set `name === 'QuotaExceededError'`; WebKit historically only
 * sets `code === 22`; Firefox uses `code === 1014` (NS_ERROR_DOM_QUOTA_REACHED).
 * @param {*} err
 * @returns {boolean}
 */
export function isQuotaError(err) {
  // A classified repository failure carries `reason === 'quota'`.
  return (
    !!err &&
    (err.name === 'QuotaExceededError' ||
      err.code === 22 ||
      err.code === 1014 ||
      err.reason === 'quota')
  );
}

/**
 * True when the failure is a lost single-writer lease rather than a full disk.
 * Those two must never be shown to the user with the same wording.
 * @param {*} err
 * @returns {boolean}
 */
export function isOwnershipError(err) {
  return !!err && err.name === 'InvalidStateError';
}

/**
 * Byte size of a string as localStorage accounts for it.
 * UTF-16 approximation: two bytes per code unit.
 * @param {string} value
 * @returns {number}
 */
export function utf16Bytes(value) {
  return String(value ?? '').length * 2;
}

/**
 * Serialised byte size a value would occupy.
 * @param {*} value
 * @returns {number}
 */
export function estimatePayloadBytes(value) {
  if (value == null) return 0;
  if (typeof value === 'string') return utf16Bytes(value);
  try {
    return utf16Bytes(JSON.stringify(value));
  } catch {
    return 0;
  }
}

function storageAvailable() {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

function isProductKey(key) {
  return typeof key === 'string' && PRODUCT_KEY_PATTERNS.some((re) => re.test(key));
}

function storageNamespaceAdmin() {
  const admin = globalThis.__RKF_STORAGE_NAMESPACE_ADMIN__;
  return admin?.active === true &&
    typeof admin.physicalKey === 'function' &&
    typeof admin.listProfileEntries === 'function' &&
    typeof admin.getPhysicalItem === 'function'
    ? admin
    : null;
}

/**
 * Measures how many bytes the product currently occupies in localStorage.
 * Only product keys are counted; foreign keys on a shared `file://` origin are
 * deliberately ignored because the user cannot act on them from here.
 * @returns {{ ok: boolean, totalBytes: number, keyCount: number, entries: {key:string,bytes:number}[] }}
 */
export function measureUsage() {
  if (!storageAvailable()) return { ok: false, totalBytes: 0, keyCount: 0, entries: [] };
  const entries = [];
  const physicalKeys = new Set();
  let totalBytes = 0;
  try {
    const admin = storageNamespaceAdmin();
    for (const entry of admin?.listProfileEntries() || []) {
      if (!isProductKey(entry.logicalKey) || physicalKeys.has(entry.physicalKey)) continue;
      const value = admin.getPhysicalItem(entry.physicalKey) ?? '';
      const bytes = utf16Bytes(entry.physicalKey) + utf16Bytes(value);
      totalBytes += bytes;
      entries.push({
        key: entry.logicalKey,
        physicalKey: entry.physicalKey,
        profileId: entry.profileId,
        bytes,
      });
      physicalKeys.add(entry.physicalKey);
    }

    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!isProductKey(key)) continue;
      const physicalKey = admin?.physicalKey(key) || key;
      if (physicalKeys.has(physicalKey)) continue;
      const value = localStorage.getItem(key) ?? '';
      const bytes = utf16Bytes(physicalKey) + utf16Bytes(value);
      totalBytes += bytes;
      entries.push({
        key,
        ...(admin ? { physicalKey } : {}),
        bytes,
      });
      physicalKeys.add(physicalKey);
    }
  } catch {
    return { ok: false, totalBytes: 0, keyCount: 0, entries: [] };
  }
  entries.sort((a, b) => b.bytes - a.bytes);
  return { ok: true, totalBytes, keyCount: entries.length, entries };
}

// ── Write probe ───────────────────────────────────────────────────────────────

let _probeCache = new Map();

/** Drop every cached probe result. Call after any write, delete or failure. */
export function invalidateBudgetCache() {
  _probeCache = new Map();
}

/**
 * Determines whether `bytes` can still be written, by actually writing a value
 * of that size to a temporary key and removing it again.
 *
 * The probe is the honest answer to "will my next save work?" - no ceiling is
 * assumed and no percentage is extrapolated.
 *
 * @param {number} bytes
 * @param {{ force?: boolean }} [options] `force` bypasses the per-size cache.
 * @returns {{ ok: boolean, fits: boolean, reason?: string }}
 *   `ok:false` means the question could not be answered (no storage, no write
 *   authority) - it must never be rendered as "storage is full".
 */
export function probeWritable(bytes, options = {}) {
  const size = Math.max(0, Math.floor(Number(bytes) || 0));
  if (!storageAvailable()) return { ok: false, fits: false, reason: 'storage-unavailable' };
  if (size === 0) return { ok: true, fits: true };

  if (options.force !== true && _probeCache.has(size)) return _probeCache.get(size);

  // One UTF-16 character costs two bytes in the accounting above.
  const payload = 'x'.repeat(Math.ceil(size / 2));
  let result;
  try {
    localStorage.setItem(PROBE_KEY, payload);
    result = { ok: true, fits: true };
  } catch (error) {
    if (isQuotaError(error)) result = { ok: true, fits: false, reason: 'quota-exceeded' };
    else if (isOwnershipError(error)) result = { ok: false, fits: false, reason: 'not-writer' };
    else result = { ok: false, fits: false, reason: 'probe-failed' };
  } finally {
    // The probe must never leave residue, not even when it threw.
    try {
      localStorage.removeItem(PROBE_KEY);
    } catch {
      /* A tab without authority cannot remove it either; it stays transient. */
    }
  }

  _probeCache.set(size, result);
  return result;
}

/**
 * Convenience guard for write paths: may a payload of this size be attempted?
 * @param {number} bytes
 * @returns {boolean} false only when the probe positively proved it does not fit
 */
export function willFit(bytes) {
  const probe = probeWritable(bytes);
  return probe.ok ? probe.fits : true; // unanswerable → do not block the user
}

/**
 * Classifies the current situation for the traffic-light readout.
 *
 *   green   a full reference payload still fits
 *   amber   only small changes still fit
 *   red     not even a small change fits - saving is failing right now
 *   unknown no storage or no write authority; never render as "full"
 *
 * @param {{ referenceBytes?: number, force?: boolean }} [options]
 * @returns {{ level: string, referenceBytes: number, usedBytes: number }}
 */
export function assessPressure(options = {}) {
  const referenceBytes = Math.max(
    SMALL_DELTA_BYTES,
    Math.floor(Number(options.referenceBytes) || REFERENCE_ASSESSMENT_BYTES),
  );
  const usage = measureUsage();
  const force = options.force === true;

  const reference = probeWritable(referenceBytes, { force });
  if (!reference.ok) {
    return { level: PRESSURE.UNKNOWN, referenceBytes, usedBytes: usage.totalBytes };
  }
  if (reference.fits) {
    return { level: PRESSURE.GREEN, referenceBytes, usedBytes: usage.totalBytes };
  }

  const small = probeWritable(SMALL_DELTA_BYTES, { force });
  if (!small.ok) {
    return { level: PRESSURE.UNKNOWN, referenceBytes, usedBytes: usage.totalBytes };
  }
  return {
    level: small.fits ? PRESSURE.AMBER : PRESSURE.RED,
    referenceBytes,
    usedBytes: usage.totalBytes,
  };
}

/**
 * Human-readable size for UI readouts. Deliberately coarse - the exact byte
 * count is noise for the decision the user has to make.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}
