/**
 * @file core/action-error-guard.js
 * @module core/action-error-guard
 * @description
 * Error guard for the handler bodies of `registerAction()`. The dispatch in
 * `core/event-delegation.js` calls a handler without try/catch. `withActionErrorGuard(context, fn)`
 * logs a thrown error or rejected promise with the `[RKF]` prefix, shows a toast and rethrows.
 */
import { safeToast } from '../export/utils.js';
import { classifyExportFailure, exportFailureMessage } from '../export/export-failure-message.js';
import { t } from './i18n.js';

function lookup(key, params) {
  try {
    const value = t(key, params);
    return value && value !== key ? value : '';
  } catch {
    return '';
  }
}

/**
 * Resolve a localized, human-readable error message for a failed action.
 *
 * Known export failures (state could not be saved before the export, measures
 * not loadable, size limit) get their own sentence via exportFailureMessage().
 * Everything else gets a generic sentence that names the action by its user
 * label. The internal context id and the raw `error.message` stay in the
 * console (see withActionErrorGuard) and never reach the toast.
 *
 * @param {Error|unknown} error - The caught error/rejection.
 * @param {string} [labelKey] - i18n key of the action's user label. Passed by
 *   the call site (not looked up from a central table) so a module's action
 *   names only ship in bundles that contain that module.
 * @returns {string}
 */
function resolveGuardErrorMessage(error, labelKey) {
  if (classifyExportFailure(error) !== 'generic') return exportFailureMessage('action', error);
  const label = labelKey ? lookup(labelKey) : '';
  if (label) {
    const labeled = lookup('actionErrorGuard.genericErrorLabeled', { label });
    if (labeled) return labeled;
  }
  return (
    lookup('actionErrorGuard.genericError') ||
    'The action could not be completed. Please try again.'
  );
}

/**
 * Wrap a `registerAction()` handler body (or any function invoked directly
 * from a UI action) so that a thrown error or rejected promise:
 *   1. is logged via `console.error('[RKF] <context> failed:', error)` -
 *      consistent with every other guarded export/report handler in this
 *      codebase, so `[RKF`-prefixed console errors keep meaning "a real
 *      failure, not a benign console.error", and
 *   2. surfaces a toast to the user (never silent), and
 *   3. is RE-THROWN, so callers/tests that already handle rejection keep
 *      working exactly as before.
 *
 * Works uniformly for synchronous handlers (e.g. DOM-construction code in
 * an export dialog) and async/Promise-returning handlers (e.g.
 * `exportEuAiActStateJson()`): if `fn()` returns a thenable, the guard awaits
 * it and returns a Promise; if `fn()` returns synchronously, the guard
 * returns synchronously too - so `withActionErrorGuard(...)` can replace
 * either shape as a drop-in wrapper.
 *
 * @param {string} context - Stable label identifying the wrapped action for
 *   logs/toasts (typically the exported function name).
 * @param {() => any} fn - The handler body to guard. Called with no
 *   arguments; if the wrapped code needs the original `(el, event)` args,
 *   close over them in the caller.
 * @param {{ labelKey?: string }} [options] - `labelKey`: i18n key of the
 *   user-facing action name used in the error toast.
 * @returns {any} Whatever `fn()` returns/resolves to. Re-throws on failure
 *   (synchronously for a sync `fn`, as a rejected Promise for an async `fn`).
 */
export function withActionErrorGuard(context, fn, { labelKey } = {}) {
  let result;
  try {
    result = fn();
  } catch (error) {
    console.error(`[RKF] ${context} failed:`, error);
    safeToast(resolveGuardErrorMessage(error, labelKey), 'error');
    throw error;
  }

  if (result && typeof result.then === 'function') {
    return result.then(
      (value) => value,
      (error) => {
        console.error(`[RKF] ${context} failed:`, error);
        safeToast(resolveGuardErrorMessage(error, labelKey), 'error');
        throw error;
      },
    );
  }

  return result;
}
