/**
 * @file events.js
 * @module core/events
 * @description Typed event bus for loose coupling between modules.
 *
 * Provides a simple pub/sub pattern for cross-module communication.
 *
 * Canonical event catalog:
 *   'language-changed'    → { language: string }   (emitted by i18n.js)
 *   'theme-changed'       → { theme: 'light'|'dark' }
 *   'state-saved'         → { key: string, data: any }
 *   'state-loaded'        → { key: string, data: any } | { action: string, ... }
 *   'assessment-complete' → { type: string, result: object }
 *   'export-requested'    → { format: string, scope: string }
 *   'step-changed'        → { stepId: string, stepNum: number }
 *   'project-backup-status-changed'
 *                         → { action: 'remember'|'clear', ok: boolean };
 *                           persisted status is bound to the active assessment scope
 *
 * Features:
 *   - on(): returns unsubscribe function
 *   - once(): handler fires at most once and auto-unsubscribes
 *   - emit(): returns number of handlers invoked (useful for debugging)
 *   - off(): standalone export
 *   - Handler errors are caught and logged but don't break other handlers
 *   - DEV-mode debug API on window exposed as frozen reference
 *   - waitFor(): Promise-based one-time event listener
 *
 * @example
 * import { emit, on, once, waitFor } from './core/events.js';
 *
 * // Subscribe (receives payload object)
 * const unsub = on('language-changed', ({ language }) => console.log(language));
 *
 * // Unsubscribe
 * unsub();
 *
 * // One-shot listener (auto-removes itself after first call)
 * once('step-changed', ({ stepId }) => console.log('First step change:', stepId));
 *
 * // Await next event (Promise)
 * const { language } = await waitFor('language-changed');
 */

/**
 * Map of event names → Set of handler functions.
 * Using Set prevents duplicate registrations of the same handler.
 * @type {Map<string, Set<Function>>}
 * @private
 */
const listeners = new Map();

// ─── Core API ─────────────────────────────────────────────────────────────────

/**
 * Emit an event to all registered handlers.
 * Errors in individual handlers are caught and logged; other handlers still fire.
 *
 * @param {string} event - Event name
 * @param {*}      data  - Payload passed to each handler
 * @returns {number} Number of handlers invoked
 */
export function emit(event, data) {
  if (typeof event !== 'string' || !event) return 0;

  const handlers = listeners.get(event);
  if (!handlers?.size) return 0;

  let count = 0;
  for (const handler of [...handlers]) {
    // snapshot to allow concurrent modification
    try {
      handler(data);
      count++;
    } catch (err) {
      console.error(`[RKF-Events] Error in handler for '${event}':`, err);
    }
  }

  return count;
}

/**
 * Subscribe to an event.
 * If the same handler function is registered twice, it will only be called once.
 *
 * @param {string}   event   - Event name
 * @param {Function} handler - Callback function(data)
 * @returns {Function} Unsubscribe function - call to stop listening
 * @throws {TypeError} if handler is not a function
 */
export function on(event, handler) {
  if (typeof handler !== 'function') {
    throw new TypeError(`[RKF-Events] Handler for '${event}' must be a function`);
  }

  if (!listeners.has(event)) {
    listeners.set(event, new Set());
  }

  listeners.get(event).add(handler);

  return function unsubscribe() {
    off(event, handler);
  };
}

/**
 * Subscribe to an event for exactly one invocation.
 * The handler is automatically removed after the first call.
 *
 * @param {string}   event   - Event name
 * @param {Function} handler - Callback function(data)
 * @returns {Function} Unsubscribe function (cancels before first fire)
 */
export function once(event, handler) {
  if (typeof handler !== 'function') {
    throw new TypeError(`[RKF-Events] Handler for '${event}' must be a function`);
  }

  function wrapper(data) {
    off(event, wrapper);
    handler(data);
  }

  // Tag the wrapper so it can be cancelled via off(event, originalHandler)
  wrapper._original = handler;

  return on(event, wrapper);
}

/**
 * Unsubscribe a handler from an event.
 * Works for both handlers registered with on() and wrapper functions from once().
 *
 * @param {string}   event   - Event name
 * @param {Function} handler - The handler (or original function passed to once())
 */
export function off(event, handler) {
  const handlers = listeners.get(event);
  if (!handlers) return;

  // Try direct removal first
  if (handlers.delete(handler)) {
    if (handlers.size === 0) listeners.delete(event);
    return;
  }

  // Check for once()-wrapped handlers whose ._original matches
  for (const h of handlers) {
    if (h._original === handler) {
      handlers.delete(h);
      break;
    }
  }

  if (handlers.size === 0) listeners.delete(event);
}

/**
 * Return a Promise that resolves with the data of the next occurrence
 * of an event. Optionally rejects after a timeout.
 *
 * @param {string} event              - Event name to wait for
 * @param {number} [timeoutMs=0]      - Reject after N ms (0 = no timeout)
 * @returns {Promise<*>} Resolves with the event payload
 *
 * @example
 * const { language } = await waitFor('language-changed', 5000);
 */
export function waitFor(event, timeoutMs = 0) {
  return new Promise((resolve, reject) => {
    const unsub = once(event, (data) => {
      if (timer) clearTimeout(timer);
      resolve(data);
    });

    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        unsub();
        reject(new Error(`[RKF-Events] Timeout waiting for event '${event}' (${timeoutMs}ms)`));
      }, timeoutMs);
    }
  });
}

/**
 * Remove all listeners for a specific event, or all events.
 * @param {string} [event] - Event name to clear (omit to clear everything)
 */
export function clearListeners(event) {
  if (event) {
    listeners.delete(event);
  } else {
    listeners.clear();
  }
}

/**
 * Get the count of registered handlers for a given event.
 * @param {string} event
 * @returns {number}
 */
export function listenerCount(event) {
  return listeners.get(event)?.size ?? 0;
}

// ─── Debug API ────────────────────────────────────────────────────────────────

if (typeof window !== 'undefined' && import.meta.env?.DEV) {
  window.__RKF_EVENTS__ = Object.freeze({
    get listeners() {
      return listeners;
    },
    emit,
    on,
    once,
    off,
    clearListeners,
    listenerCount,
    waitFor,
  });
}
