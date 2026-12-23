/**
 * @file state.js
 * @module core/state
 * @description Central state store with Pub/Sub pattern.
 *
 * Unified, reactive store instead of window.* globals.
 * Slices: 'project', 'threats', 'summary', 'compare', 'aiact', 'gdpr', 'fria', 'aiLifecycle', 'ui'
 *
 * Behaviour:
 *   - Batched updates: setState calls within a microtask are coalesced into a
 *     single notification cycle (prevents cascading re-renders)
 *   - Array handling: deepMerge does not merge arrays by position - arrays
 *     are replaced wholesale
 *   - Input validation: strict type checks in setState and subscribe
 *   - getState: returns structuredClone (deep copy) instead of shallow copy,
 *     preventing mutation of stored state through returned references
 *   - resetAll: resets every slice at once
 *   - Production guard: __RKF_STATE__ fully removed in production
 *
 * @example
 * import { getState, setState, subscribe } from './core/state.js';
 *
 * // Get current slice (deep copy - safe to mutate)
 * const project = getState('project');
 *
 * // Update with function updater (replaces arrays, deep-merges objects)
 * setState('project', (current) => ({ ...current, name: 'New Name' }));
 *
 * // Subscribe to changes
 * const unsub = subscribe('project', (newState) => {
 *   console.log('Project changed:', newState);
 * });
 * unsub();
 */

// ─── Slice Definitions ────────────────────────────────────────────────────────

/**
 * Available state slices with their default values.
 * @type {Record<string, object>}
 * @private
 */
const DEFAULT_STATE = Object.freeze({
  project: {},
  threats: {},
  summary: {},
  compare: {},
  aiact: {},
  gdpr: {},
  fria: {},
  aiLifecycle: {},
  evidence: {},
  ui: {},
});

const VALID_SLICES = new Set(Object.keys(DEFAULT_STATE));

// ─── Internal Store ───────────────────────────────────────────────────────────

/**
 * Live state data (not exported directly - accessed only through API functions).
 * @type {Record<string, object>}
 * @private
 */
const state = Object.fromEntries(
  Object.entries(DEFAULT_STATE).map(([k, v]) => [k, structuredClone(v)]),
);

/**
 * Subscribers map: sliceName → Set of callback functions.
 * Using a Set prevents duplicate registrations.
 * @type {Map<string, Set<Function>>}
 * @private
 */
const subscribers = new Map();

// ─── Batch Notification Queue ─────────────────────────────────────────────────

/**
 * Slices queued for notification in the current microtask batch.
 * @type {Set<string>}
 * @private
 */
const pendingNotifications = new Set();
let batchScheduled = false;

/**
 * Flush all pending notifications in a single microtask.
 * @private
 */
function flushNotifications() {
  batchScheduled = false;
  const toNotify = new Set(pendingNotifications);
  pendingNotifications.clear();

  for (const slice of toNotify) {
    _notifySlice(slice);
  }
}

/**
 * Schedule notification for a slice, coalescing with other pending updates.
 * @param {string} slice
 * @private
 */
function scheduleNotification(slice) {
  pendingNotifications.add(slice);
  if (!batchScheduled) {
    batchScheduled = true;
    // queueMicrotask is available in all modern browsers
    queueMicrotask(flushNotifications);
  }
}

// ─── Utility ──────────────────────────────────────────────────────────────────

/**
 * Deep merge: recursively merges source into target.
 * IMPORTANT: Arrays are replaced wholesale (not merged by index).
 * This matches the expected behaviour for state like `systemTypes: ['web', 'api']`.
 *
 * @param {object} target
 * @param {object} source
 * @returns {object}
 * @private
 */
function deepMerge(target, source) {
  if (source === null || typeof source !== 'object') return source;

  // Arrays: replace, don't merge
  if (Array.isArray(source)) return source.slice();

  const result = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      target !== null &&
      typeof target === 'object' &&
      key in target &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    ) {
      result[key] = deepMerge(target[key], value);
    } else {
      result[key] = Array.isArray(value) ? value.slice() : value;
    }
  }
  return result;
}

/**
 * Validate that `slice` is a known slice name.
 * @param {string} slice
 * @throws {Error}
 * @private
 */
function validateSlice(slice) {
  if (typeof slice !== 'string' || !VALID_SLICES.has(slice)) {
    throw new Error(
      `Invalid state slice: '${slice}'. Valid slices: ${[...VALID_SLICES].join(', ')}`,
    );
  }
}

/**
 * Notify all subscribers of a slice with the current state.
 * @param {string} slice
 * @private
 */
function _notifySlice(slice) {
  const callbacks = subscribers.get(slice);
  if (!callbacks?.size) return;

  // Deep copy for subscribers - they must not mutate store state
  const snapshot = structuredClone(state[slice]);
  for (const cb of [...callbacks]) {
    try {
      cb(snapshot);
    } catch (err) {
      console.error(`[RKF-State] Error in subscriber for slice '${slice}':`, err);
    }
  }
}

/**
 * Sync state to window for debugging (dev-only).
 * @private
 */
function syncWindowState() {
  if (typeof window === 'undefined') return;

  if (import.meta.env?.DEV) {
    window.__RKF_STATE__ = state; // Live reference (not a clone) for DevTools
  } else {
    delete window.__RKF_STATE__;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Get the current state of a slice.
 * Returns a deep clone - mutating the return value does NOT affect the store.
 *
 * @param {string} slice - Slice name
 * @returns {object} Deep clone of the current slice state
 * @throws {Error} if slice is invalid
 */
export function getState(slice) {
  validateSlice(slice);
  return structuredClone(state[slice]);
}

/**
 * Update state for a slice using an updater function or a plain object.
 *
 * Updater function semantics: receives the current slice state and must return
 * the desired new state. The result is deep-merged into the current state.
 *
 * Arrays in the update are REPLACED (not merged by index) - this is intentional.
 * To keep existing array values, include them in the returned object:
 *   setState('project', (s) => ({ ...s, systemTypes: [...s.systemTypes, 'web'] }));
 *
 * @param {string}             slice   - Slice name
 * @param {Function|object}    updater - (currentState) => newState, or plain diff object
 * @returns {void}
 * @throws {Error} if slice is invalid or updater is neither function nor object
 */
export function setState(slice, updater) {
  validateSlice(slice);

  let updates;
  if (typeof updater === 'function') {
    updates = updater(structuredClone(state[slice]));
  } else if (updater !== null && typeof updater === 'object') {
    updates = updater;
  } else {
    throw new TypeError('setState updater must be a function or a plain object');
  }

  if (updates === null || typeof updates !== 'object') {
    throw new TypeError('setState updater must return an object');
  }

  state[slice] = deepMerge(state[slice], updates);

  syncWindowState();
  scheduleNotification(slice);
}

/**
 * Replace the state of a slice wholesale (no deep merge).
 *
 * `setState` deep-merges and therefore keeps every key of the current slice
 * that the update omits. Slices whose writers remove keys or must restore a
 * snapshot byte-identically (the `threats` slice: explicit `null` axes, the
 * assessment-state block, undo snapshots, migrations) use this function
 * instead. Notification, window sync and clone guarantees match `setState`;
 * the stored value is a deep clone, so later mutation of the argument does
 * not reach the store.
 *
 * Scope: only the `threats` slice. Every other slice keeps the merge
 * semantics of `setState`; a test gates
 * both directions in `src/`.
 *
 * @param {string}          slice - Slice name
 * @param {Function|object} value - (currentState) => nextState, or the next state object
 * @returns {void}
 * @throws {Error} if slice is invalid
 * @throws {TypeError} if the value is not (or does not return) a plain object
 * @throws {DOMException} DataCloneError if the value contains functions or other
 *   non-cloneable data (structuredClone; `setState` would not throw here)
 */
export function replaceState(slice, value) {
  validateSlice(slice);

  let next;
  if (typeof value === 'function') {
    next = value(structuredClone(state[slice]));
  } else {
    next = value;
  }

  if (next === null || typeof next !== 'object' || Array.isArray(next)) {
    throw new TypeError('replaceState value must be (or return) a plain object');
  }

  state[slice] = structuredClone(next);

  syncWindowState();
  scheduleNotification(slice);
}

/**
 * Subscribe to state changes for a slice.
 * The callback receives a deep clone of the new state on each change.
 *
 * @param {string}   slice    - Slice name
 * @param {Function} callback - Called with (newState: object) on changes
 * @returns {Function} Unsubscribe function - call to stop listening
 * @throws {Error} if slice is invalid or callback is not a function
 */
export function subscribe(slice, callback) {
  validateSlice(slice);

  if (typeof callback !== 'function') {
    throw new TypeError('Subscriber callback must be a function');
  }

  if (!subscribers.has(slice)) {
    subscribers.set(slice, new Set());
  }

  subscribers.get(slice).add(callback);

  // Return idempotent unsubscribe
  return function unsubscribe() {
    const cbs = subscribers.get(slice);
    if (cbs) {
      cbs.delete(callback);
      if (cbs.size === 0) subscribers.delete(slice);
    }
  };
}

/**
 * Reset a single slice to its default empty object and notify subscribers.
 *
 * @param {string} slice - Slice name
 * @throws {Error} if slice is invalid
 */
export function resetState(slice) {
  validateSlice(slice);
  state[slice] = structuredClone(DEFAULT_STATE[slice]);
  syncWindowState();
  scheduleNotification(slice);
}

/**
 * Reset ALL slices to their defaults and notify all subscribers.
 * Use with caution - this clears the entire application state.
 */
export function resetAll() {
  for (const slice of VALID_SLICES) {
    state[slice] = structuredClone(DEFAULT_STATE[slice]);
  }
  syncWindowState();
  for (const slice of VALID_SLICES) {
    scheduleNotification(slice);
  }
}

/**
 * Get the names of all valid state slices.
 * @returns {string[]}
 */
export function getSliceNames() {
  return [...VALID_SLICES];
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────

syncWindowState();
