/**
 * @file src/core/working-window-handoff.js
 * @module core/working-window-handoff
 *
 * App-owned reload after the app itself replaced or reset the live working
 * window (recovery boot, rollback, conflict reload, local reset).
 *
 * At that point the persisted window is authoritative and the in-memory
 * runtime is stale: the previous source was already committed (flush barrier)
 * or deliberately discarded. The unload lifecycle of the analysis adapter must
 * therefore neither flush the stale runtime over the new window nor ask
 * "Leave page?". Otherwise a pending autosave of the old runtime would make
 * the browser prompt on this app-owned reload, and "Cancel" would leave the
 * page on the replaced window with a stale runtime.
 *
 * The handoff is armed only immediately before `location.reload()` and
 * expires after a short window, so a reload that does not happen cannot
 * disable the protection of later user edits. A user navigation with unsaved
 * changes keeps prompting.
 */

export const WORKING_WINDOW_HANDOFF_MS = 15_000;

let armedAt = 0;

/**
 * Arm the handoff and reload.
 * @param {{ reload?: Function }} [locationRef]
 * @returns {boolean} whether a reload was requested
 */
export function reloadAfterWorkingWindowHandoff(locationRef = globalThis.window?.location) {
  if (!locationRef || typeof locationRef.reload !== 'function') return false;
  armedAt = Date.now();
  locationRef.reload();
  return true;
}

/**
 * @param {number} [now]
 * @returns {boolean} true while an app-owned handoff reload is under way
 */
export function isWorkingWindowHandoffActive(now = Date.now()) {
  return armedAt > 0 && now - armedAt >= 0 && now - armedAt <= WORKING_WINDOW_HANDOFF_MS;
}

/** Test seam: forget an armed handoff. */
export function resetWorkingWindowHandoffForTests() {
  armedAt = 0;
}
