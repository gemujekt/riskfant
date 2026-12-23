/**
 * @file core/status-pill-refresh.js
 * @module core/status-pill-refresh
 *
 * Status-pill refresh channel.
 *
 * `core/status-pill.js` owns the concrete DOM update. Modules use this event
 * surface instead of a window global.
 */

export const RISKFANT_STATUS_PILL_REFRESH_EVENT = 'rkf:status-pill-refresh';

/**
 * Request a status-pill refresh without consuming a window bridge.
 *
 * @param {object} [detail]
 * @returns {boolean}
 */
export function requestStatusPillRefresh(detail = {}) {
  if (typeof window === 'undefined') return false;

  try {
    const EventCtor = typeof CustomEvent === 'function'
      ? CustomEvent
      : window.CustomEvent;
    if (typeof EventCtor === 'function') {
      window.dispatchEvent(new EventCtor(RISKFANT_STATUS_PILL_REFRESH_EVENT, { detail }));
      return true;
    }
    window.dispatchEvent(new Event(RISKFANT_STATUS_PILL_REFRESH_EVENT));
    return true;
  } catch (err) {
    console.warn('[RKF] Status pill refresh event failed:', err);
    return false;
  }
}
