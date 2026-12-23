/**
 * @file core/dsgvo-persistence.js
 * @module core/dsgvo-persistence
 * @description
 * Persistence owner for the DSGVO runtime state: listens to the central state
 * store and writes the normalized state to the GDPR working cell.
 */

import { getState, subscribe } from './state.js';
import { GDPR_STORAGE_KEY, normalizeGdprState } from './dsgvo-state.js';
import { requestAnalysisStateSave } from './analysis-flush-registry.js';
import { createWorkingDocumentStorage } from './persistence/assessment-store.js';

// The GDPR mirror is written as a document commit of the store (failures
// reported), never directly to localStorage.

let unsubscribeGdprPersistence = null;
let workingStorage = null;

function getStorage() {
  workingStorage ||= createWorkingDocumentStorage({ source: 'gdpr-mirror' });
  return workingStorage;
}

function warnGdprPersistence(message, err) {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(message, err);
  }
}

export function persistGdprRuntimeState(state = getState('gdpr')) {
  const storage = getStorage();
  if (!storage) return false;

  try {
    const normalizedState = normalizeGdprState(state);
    storage.setItem(GDPR_STORAGE_KEY, JSON.stringify(normalizedState));
    return true;
  } catch (err) {
    warnGdprPersistence('[RKF-DSGVO] Modern GDPR state persistence failed:', err);
    return false;
  }
}

export function clearPersistedGdprRuntimeState() {
  const storage = getStorage();
  if (!storage) return false;

  try {
    storage.removeItem(GDPR_STORAGE_KEY);
    return true;
  } catch (err) {
    warnGdprPersistence('[RKF-DSGVO] Modern GDPR state clear failed:', err);
    return false;
  }
}

export function initGdprPersistence() {
  if (unsubscribeGdprPersistence) return unsubscribeGdprPersistence;

  unsubscribeGdprPersistence = subscribe('gdpr', (state) => {
    // In the complete application the shared coordinator persists both the
    // complete assessment and this compatibility mirror once per change
    // burst. Isolated module consumers without the adapter retain the narrow
    // direct fallback, which also keeps restore/migration tests deterministic.
    if (!requestAnalysisStateSave('gdpr-state-change')) {
      persistGdprRuntimeState(state);
    }
  });

  return unsubscribeGdprPersistence;
}

export function teardownGdprPersistence() {
  if (!unsubscribeGdprPersistence) return false;
  unsubscribeGdprPersistence();
  unsubscribeGdprPersistence = null;
  return true;
}

if (globalThis.__RKF_SINGLE_WRITER_REQUIRED__ !== true) {
  initGdprPersistence();
}
