/**
 * @file core/dsgvo-runtime.js
 * @module core/dsgvo-runtime
 * @description
 * Restore/reset owner for the DSGVO assessment runtime.
 */

import { resetState, setState } from './state.js';
import { normalizeGdprState } from './dsgvo-state.js';
import { clearPersistedGdprRuntimeState, persistGdprRuntimeState } from './dsgvo-persistence.js';

export const RISKFANT_MODERN_GDPR_RESET_EVENT = 'rkf:gdpr:reset-modern';
export const RISKFANT_MODERN_GDPR_RESTORE_EVENT = 'rkf:gdpr:restore-modern';
export const RISKFANT_MODERN_STEP6_RENDER_EVENT = 'rkf:step6:render-modern';

let runtimeEventsInstalled = false;

function dispatchDocumentEvent(eventName, detail = {}) {
  if (typeof document === 'undefined') return false;

  try {
    const EventCtor = typeof CustomEvent === 'function' ? CustomEvent : window?.CustomEvent;
    if (typeof EventCtor !== 'function') return false;
    document.dispatchEvent(new EventCtor(eventName, { detail }));
    return true;
  } catch (err) {
    console.warn('[RKF-DSGVO] Modern GDPR runtime event failed:', err);
    return false;
  }
}

export function requestModernGdprRender(source = 'dsgvo-runtime') {
  return dispatchDocumentEvent(RISKFANT_MODERN_STEP6_RENDER_EVENT, { source });
}

export function resetModernGdprRuntime(options = {}) {
  const {
    clearPersisted = true,
    persist = true,
    render = true,
    source = 'dsgvo-runtime:reset',
  } = options;

  resetState('gdpr');
  if (persist) {
    if (clearPersisted) {
      clearPersistedGdprRuntimeState();
    } else {
      persistGdprRuntimeState({});
    }
  }
  if (render) requestModernGdprRender(source);
  return true;
}

export function restoreModernGdprRuntime(state, options = {}) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;

  const { render = true, persist = true, source = 'dsgvo-runtime:restore' } = options;
  const normalizedState = normalizeGdprState(state);

  resetState('gdpr');
  setState('gdpr', normalizedState);
  if (persist) persistGdprRuntimeState(normalizedState);
  if (render) requestModernGdprRender(source);
  return normalizedState;
}

export function initModernGdprRuntimeEvents() {
  if (runtimeEventsInstalled || typeof window === 'undefined') return false;

  window.addEventListener(RISKFANT_MODERN_GDPR_RESET_EVENT, () => {
    resetModernGdprRuntime({ source: RISKFANT_MODERN_GDPR_RESET_EVENT });
  });

  window.addEventListener(RISKFANT_MODERN_GDPR_RESTORE_EVENT, (event) => {
    const state = event?.detail?.state || event?.detail || {};
    restoreModernGdprRuntime(state, { source: RISKFANT_MODERN_GDPR_RESTORE_EVENT });
  });

  runtimeEventsInstalled = true;
  return true;
}

if (globalThis.__RKF_SINGLE_WRITER_REQUIRED__ !== true) {
  initModernGdprRuntimeEvents();
}
