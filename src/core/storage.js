/**
 * @file storage.js
 * @module core/storage
 * @description localStorage abstraction for application settings.
 *
 * Handles persistence of settings to browser's localStorage with 'riskfant_' key prefix.
 * Emits 'state-saved' and 'state-loaded' events via events.js module.
 * Assessment data never goes through this module; it uses the assessment
 * store port (core/persistence/assessment-store.js).
 *
 * saveState accepts primitive values (strings, numbers, booleans) as well as
 * objects: saveState('language', 'de') stores the string as-is.
 * loadState() returns the correct type (string -> string, not a parsed object).
 * isStorageAvailable() caches its result (no repeated setItem/removeItem calls).
 *
 * @example
 * import { saveState, loadState } from './core/storage.js';
 *
 * // Save a primitive
 * saveState('language', 'de');
 * saveState('darkMode', true);
 *
 * // Load (auto-deserialized if JSON, raw string otherwise)
 * const lang = loadState('language');     // 'de'
 */

import { emit } from './events.js';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Key prefix for all application data in localStorage */
const KEY_PREFIX = 'riskfant_';

/** Maximum size for a single value (2 MB) */
const MAX_VALUE_SIZE = 2 * 1024 * 1024;

// ─── Storage Availability ─────────────────────────────────────────────────────

let _storageAvailable = null; // cached result

/**
 * Check if localStorage is available and writable.
 * Result is cached after the first call.
 * @returns {boolean}
 */
export function isStorageAvailable() {
  if (_storageAvailable !== null) return _storageAvailable;

  try {
    const test = '__rkf_storage_test__';
    localStorage.setItem(test, '1');
    localStorage.removeItem(test);
    _storageAvailable = true;
  } catch {
    _storageAvailable = false;
  }

  return _storageAvailable;
}

// ─── Core Operations ──────────────────────────────────────────────────────────

/**
 * Save a value to localStorage.
 * Accepts primitives (string, number, boolean) and objects/arrays.
 * Objects/arrays are JSON-serialized; primitives are stored as strings.
 *
 * Emits 'state-saved' event after successful save.
 *
 * @param {string} key  - Storage key (prefixed with 'riskfant_' automatically)
 * @param {*}      data - Value to save (any JSON-serializable type, or a primitive)
 * @returns {boolean} True on success, false on failure
 */
export function saveState(key, data) {
  if (!isStorageAvailable()) {
    console.warn('[RKF-Storage] localStorage not available, save skipped');
    return false;
  }

  if (typeof key !== 'string' || !key.trim()) {
    console.error('[RKF-Storage] saveState: key must be a non-empty string');
    return false;
  }

  const fullKey = KEY_PREFIX + key;

  let json;
  try {
    if (typeof data === 'string') {
      json = data; // Store strings raw - avoids double JSON-encoding
    } else if (data === null || data === undefined) {
      json = String(data); // 'null' / 'undefined' stored as string
    } else {
      json = JSON.stringify(data);
    }

    if (json.length > MAX_VALUE_SIZE) {
      console.error(
        `[RKF-Storage] saveState: value for '${key}' exceeds size limit (${json.length} bytes)`,
      );
      return false;
    }

    localStorage.setItem(fullKey, json);
    emit('state-saved', { key, data });
    return true;
  } catch (err) {
    console.error(`[RKF-Storage] saveState failed for '${key}':`, err);
    return false;
  }
}

/**
 * Load a value from localStorage.
 * Attempts JSON parsing; falls back to the raw string if parsing fails.
 *
 * Emits 'state-loaded' event after successful load.
 *
 * @param {string} key - Storage key (prefixed with 'riskfant_' automatically)
 * @returns {*} Parsed value, raw string, or null if key not found
 */
export function loadState(key) {
  if (!isStorageAvailable()) return null;

  if (typeof key !== 'string' || !key.trim()) {
    console.error('[RKF-Storage] loadState: key must be a non-empty string');
    return null;
  }

  const fullKey = KEY_PREFIX + key;

  try {
    const raw = localStorage.getItem(fullKey);
    if (raw === null) return null;

    // Try JSON parse - if it fails, return the raw string
    // This handles both plain strings ('de') and JSON objects ('{"name":"..."}')
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      // Not JSON - treat as a plain string value
      data = raw;
    }

    emit('state-loaded', { key, data });
    return data;
  } catch (err) {
    console.error(`[RKF-Storage] loadState failed for '${key}':`, err);
    return null;
  }
}
