/**
 * @file core/dsgvo-runtime-state.js
 * @module core/dsgvo-runtime-state
 *
 * Narrow runtime facade for DSGVO runtime state. Product consumers use the
 * reader, which prefers the modular store and persisted DSGVO state.
 */

import { GDPR_STORAGE_KEY, readGdprAnswerBundle } from './dsgvo-state.js';
import { getState } from './state.js';
import { captureWorkingCell } from './persistence/assessment-store.js';

function warnReadFailure(message, err) {
  if (!message) return;
  try {
    console.warn(message, err);
  } catch {
    /* ignore */
  }
}

function isObject(value) {
  return !!(value && typeof value === 'object' && !Array.isArray(value));
}

function hasStateShape(value) {
  if (!isObject(value)) return false;
  return Object.keys(value).length > 0;
}

export function readModernGdprRuntimeState(options = {}) {
  const { warnMessage = '[RKF] Modern GDPR state read failed:' } = options;

  try {
    const state = getState('gdpr');
    return hasStateShape(state) ? state : null;
  } catch (err) {
    warnReadFailure(warnMessage, err);
    return null;
  }
}

export function readPersistedGdprRuntimeState(options = {}) {
  const { warnMessage = '[RKF] Persisted GDPR state read failed:' } = options;

  try {
    // Persisted GDPR cell via the working document; a read failure stays
    // distinguishable from a missing cell so it is still reported below.
    const cell = captureWorkingCell(GDPR_STORAGE_KEY);
    if (!cell.ok) {
      if (cell.reason === 'storage-unavailable') return null;
      throw cell.error || new Error(cell.reason);
    }
    const raw = cell.raw;
    if (!raw) return null;
    const state = JSON.parse(raw);
    return isObject(state) ? state : {};
  } catch (err) {
    warnReadFailure(warnMessage, err);
    return null;
  }
}

export function readGdprRuntimeState(options = {}) {
  const {
    includeModernState = true,
    includePersistedState = true,
    modernWarnMessage = '[RKF] Modern GDPR state read failed:',
    persistedWarnMessage = '[RKF] Persisted GDPR state read failed:',
    warnMessage,
  } = options;

  if (includeModernState) {
    const modern = readModernGdprRuntimeState({ warnMessage: warnMessage || modernWarnMessage });
    if (modern) return modern;
  }

  if (includePersistedState) {
    const persisted = readPersistedGdprRuntimeState({
      warnMessage: warnMessage || persistedWarnMessage,
    });
    if (persisted) return persisted;
  }

  return null;
}

export function readGdprRuntimeBundle(options = {}) {
  const state = readGdprRuntimeState(options);
  if (!state) return null;
  return readGdprAnswerBundle(state);
}

export function hasGdprRuntimeBundleData(bundle) {
  return !!(
    bundle &&
    typeof bundle === 'object' &&
    (Object.keys(bundle.answers || {}).length > 0 || Object.keys(bundle.comments || {}).length > 0)
  );
}
