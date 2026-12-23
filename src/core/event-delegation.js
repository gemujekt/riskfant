/**
 * @file core/event-delegation.js
 * @module core/event-delegation
 * @description Centralized event delegation system.
 *
 * Replaces inline on*="..." handlers with data-on-* attributes and a
 * small set of delegated listeners attached to `document.body`.
 *
 * Click delegation:
 * 1. Markup carries  data-action="funcName" data-arg="arg"  instead of an inline onclick
 * 2. This module catches the click and routes to the correct handler
 * 3. Without inline handlers, CSP needs no 'unsafe-inline' for scripts
 *
 * Non-click delegation:
 *   data-on-change       → delegated via 'change'   event on document.body
 *   data-on-input        → delegated via 'input'    event on document.body
 *   data-on-keydown      → delegated via 'keydown'  event on document.body
 *   data-on-focus        → delegated via 'focusin'  event on document.body
 *                          (native `focus` does not bubble, `focusin` does)
 *   data-on-mouseenter   → delegated via 'mouseover'+relatedTarget check
 *   data-on-mouseleave   → delegated via 'mouseout' +relatedTarget check
 *                          (mouseenter/mouseleave do not bubble; we synthesize
 *                           their non-bubbling semantics by walking up the DOM
 *                           and skipping dispatch when relatedTarget is inside
 *                           the matched element - i.e. an internal move)
 *
 * Optional `data-pass` hint (applies to both click and non-click dispatch):
 *   data-pass="value"    → registered handler receives the element and reads `.value`
 *   data-pass="checked"  → registered handler receives the element and reads `.checked`
 *   data-pass="event"    → registered handler receives the original event
 *   data-pass="key"      → registered handler receives the original keyboard event
 *   (absent)             → registered handler receives `(element, event)`
 *
 * Supported click action signatures:
 *   data-action="setThreatRelevance" data-id="42" → Step-2 action
 *   data-action="toggleThreatRow" data-id="7"     → Step-2 action
 *   data-action="copyThreatDeepLink" data-id="3"  → Step-2 action
 *   data-action="jumpToThreat" data-id="12"       → Step-2 action
 *   data-action="goToAppStep" data-step="4" → app step navigation (Step-6 aware)
 *   data-action="setThreatFilter" data-val="all"  → Step-2 threat filter
 *   data-action="setCompareFilter" data-val="x"   → Step-4 compare filter
 *   data-action="showSysTypeInfo" data-id="x" → tooltip action
 *   data-action="stopPropagation"           → event.stopPropagation()
 *   data-action="<any>"                     → must have a registered handler
 *
 * @example
 * <button data-action="setThreatRelevance" data-id="42" data-rel="true">Set Relevant</button>
 * <input  data-on-input="searchThreats">
 * <span   data-on-mouseenter="showAppTip" data-tip="…">?</span>
 */

// ── ES imports instead of window globals ───────────────────────────────────
// Pull in the event bus directly rather than reaching for
// `window.__RKF_EVENTS__`. Using the ES-imported `emit` removes the runtime
// coupling to a globally-published bus object and makes this module's
// dependency graph legible to the scanner; it also lets tree-shakers drop
// unreachable emitters.
//
// Similarly `showSysTypeInfo` comes from the tooltip module, so the built-in
// data-action handler does not go via `window.*` (see components/tooltip.js).
import { emit } from './events.js';
import { toggleEuAiActComplianceRequirement } from './eu-ai-act-compliance-state.js';
import { goToAppStep } from './router.js';
import { showSysTypeInfo } from '../components/tooltip.js';
import { hideAppTip, showAppTip } from '../components/heatmap-tooltip.js';
import { showInfoDialog } from '../components/info-dialog.js';

// ── Fail-loud Event-Delegation ─────────────────────────────────────────────
// The two failure modes of `dispatchGeneric` (BLOCKED_ACTIONS hit and missing
// action wiring) are not silent: a plain `console.warn` is something (a) end
// users never see and (b) the smoke / E2E suite cannot assert against.
//
// Every failed dispatch is routed through `reportFailedDispatch()` which:
//   1. Emits a `rkf:event-dispatch-failed` CustomEvent on `document` so
//      automated tests (jsdom smoke) and runtime telemetry can assert on it
//      deterministically.
//   2. Shows a non-blocking error toast - i18n via the standard `t()` helper,
//      English fallback if the key is missing in the active language.
//   3. Keeps the existing `console.warn` line for developer ergonomics.
import { toast } from '../components/toast.js';
import { t } from '../i18n/index.js';

function requestAnalysisAutosave(reason = 'event-delegation') {
  try {
    if (typeof window !== 'undefined') window.autoSaveToLocal?.(reason);
  } catch (err) {
    console.warn('[RKF] Autosave request failed:', err);
  }
}

/* ──────────────────────────────────────────────────────────────────────────
 *  Typed action registry
 * ──────────────────────────────────────────────────────────────────────────
 *  The public surface of this module is
 *     `registerAction(name: string, handler: Function)`.
 *
 *  The typedef block below is the authoritative source for:
 *    - what a handler receives  (→ `ActionHandler`)
 *    - what the dispatcher promises about arity / ordering (→ JSDoc on
 *      `dispatchGeneric`)
 *    - what the failure CustomEvent emits (→ `DispatchFailedDetail`)
 *    - which `data-pass="…"` values the runtime understands (→ `PassHint`)
 *
 *  All typedefs are `@typedef`-flavoured JSDoc; editors with JS language
 *  service support render them in hover-cards
 *  and use them for completions at every `registerAction(…)` call site.
 *  We deliberately do NOT introduce a `.d.ts` file - a single-file typedef
 *  keeps the truth co-located with the implementation and avoids the skew
 *  that separate declaration files tend to develop over time.
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * A delegated action handler.
 *
 * The handler is called with:
 *   1. `el` - the element carrying the matching `data-action` /
 *      `data-on-*` attribute. This is NOT necessarily the event target;
 *      it's the ancestor where the attribute was found by the DOM walk.
 *      Handlers should read `data-id`, `data-arg`, etc. off `el`.
 *   2. `event` - the originating DOM event. Always passed, even for
 *      mouseenter/mouseleave which are synthesized from mouseover/mouseout
 *      and therefore receive the underlying MouseEvent.
 *
 * Handlers must be side-effect-tolerant: event-delegation re-fires the
 * same handler every time a matching event bubbles through. They should
 * not assume once-only invocation.
 *
 * Handlers should not throw. Uncaught exceptions surface to the delegated
 * listener and can interfere with sibling handlers later in the bubble
 * phase - catch and route unexpected failures through `console.error` or
 * a dedicated reporting sink instead.
 *
 * @typedef {(el: HTMLElement, event: Event) => void} ActionHandler
 */

/**
 * Reason the dispatcher rejected an action.
 *
 *   - `'unknown'` - no registered handler exists for the action name.
 *   - `'blocked'` - the action name is on `BLOCKED_ACTIONS`
 *                   (security deny-list; `eval`, `Function`, `fetch`, …).
 *
 * @typedef {'unknown' | 'blocked'} DispatchFailureReason
 */

/**
 * Detail object attached to every `rkf:event-dispatch-failed` CustomEvent.
 *
 * Contract: emitted exactly once per failed dispatch, bubbles on `document`,
 * is NOT cancelable, and always has both fields set.
 *
 * @typedef {object} DispatchFailedDetail
 * @property {string}                action - The data-action / data-on-* value
 * @property {DispatchFailureReason} reason
 */

/**
 * The vocabulary understood by `data-pass="…"` on delegated elements.
 *
 *   - `'value'`   → dispatcher forwards `el.value`   as the single argument
 *   - `'checked'` → dispatcher forwards `el.checked` (booleans for radios/cb)
 *   - `'event'`   → dispatcher forwards the whole DOM event (rare; keyboard)
 *   - `'key'`     → dispatcher forwards `event.key`  (string; ≤1 char or
 *                   KeyboardEvent key names like "Enter", "ArrowUp")
 *
 * Absent → the registered handler receives `(element, event)` and owns any
 * `data-id` / `data-arg` / `data-val` / `data-step` interpretation itself.
 *
 * @typedef {'value' | 'checked' | 'event' | 'key'} PassHint
 */

/**
 * Options accepted by {@link registerAction}. Kept intentionally minimal -
 * the only option is an opt-in to overwrite an already
 * registered handler with the same name. Overwrites without `replace:true`
 * are warn-loud because they are almost always a merge accident.
 *
 * @typedef {object} RegisterActionOptions
 * @property {boolean} [replace=false] - Silence the "already registered"
 *   warning and intentionally replace the existing handler.
 */

/**
 * Action handler registry.
 *
 * Keyed by the action name that appears in `data-action` / `data-on-*`.
 * Values are {@link ActionHandler}s.
 *
 * Not exported - mutation goes through {@link registerAction}, reads go
 * through {@link hasAction}/{@link listActions}.
 *
 * @type {Map<string, ActionHandler>}
 */
const handlers = new Map();
const EU_REQUIREMENT_JUMP_CONTEXT_PX = 160;

/**
 * Clickable affordances whose markup carries no `data-action`.
 *
 * New markup must use `data-action` / `data-on-*`. This registry routes the
 * listed selectors through the delegated dispatcher. Keeping them explicit
 * makes them visible to the smoke tests instead of hiding another click
 * path inside private listeners.
 *
 * @type {ReadonlyArray<{
 *   selector: string,
 *   action: string,
 *   event: 'click',
 *   capture: boolean,
 *   claimEvent: boolean
 * }>}
 */
export const IMPLICIT_DELEGATED_ACTIONS = Object.freeze([
  {
    selector: '.eu2-article-chip.eu2-art-clickable[data-art]',
    action: 'euShowArticleInfo',
    event: 'click',
    capture: true,
    claimEvent: true,
  },
  {
    selector: '.gdpr-article-chip.gdpr-art-clickable[data-art]',
    action: 'showGdprArticleInfo',
    event: 'click',
    capture: true,
    claimEvent: true,
  },
]);

/**
 * Register a named action handler.
 *
 * Idempotency: calling `registerAction` twice with the same name and the
 * same function reference is a no-op. Calling it twice with DIFFERENT
 * handlers emits a `[RKF-Events]` warning and keeps the latest handler,
 * unless you explicitly pass `{ replace: true }`. The warning is load-
 * bearing - a duplicate registration is the usual symptom of a merge
 * conflict between modules.
 *
 * @param {string}                 name    - Action name (matches
 *   `data-action` / `data-on-*`). ASCII-only; leading underscore allowed
 *   for diagnostic actions (e.g. `_showRkfErrorLog`). Whitespace is
 *   rejected with a console error to catch common typos.
 * @param {ActionHandler}          handler - Function invoked on dispatch.
 * @param {RegisterActionOptions} [options]
 * @returns {void}
 *
 * @example
 * registerAction('setThreatRelevance', (el) => {
 *   const id  = Number(el.getAttribute('data-id'));
 *   const rel = el.getAttribute('data-rel') === 'true';
 *   // …
 * });
 */
export function registerAction(name, handler, options) {
  // ── Argument shape gate ───────────────────────────────────────────────
  // These are dev-time contract violations; fail loudly in console but
  // do not throw (we must not break initialization over a typo in a
  // single module's registration call).
  if (typeof name !== 'string' || name.length === 0) {
    console.error('[RKF-Events] registerAction: name must be a non-empty string, got:', name);
    return;
  }
  if (/\s/.test(name)) {
    console.error(
      `[RKF-Events] registerAction: name "${name}" contains whitespace - this is almost certainly a typo.`,
    );
    return;
  }
  if (typeof handler !== 'function') {
    console.error(
      `[RKF-Events] registerAction("${name}"): handler must be a function, got:`,
      typeof handler,
    );
    return;
  }

  // ── Double-registration guard ─────────────────────────────────────────
  // Same name + same reference is genuinely a no-op (happens when a module
  // is evaluated twice during HMR in dev). Same name + different function
  // is a merge accident: warn, then overwrite (last writer wins).
  if (handlers.has(name)) {
    const existing = handlers.get(name);
    if (existing === handler) return; // HMR re-eval - silent no-op
    if (!options || options.replace !== true) {
      console.warn(
        `[RKF-Events] registerAction: action '${name}' is being re-registered ` +
          `with a different handler. Pass { replace: true } to silence this warning ` +
          `if the overwrite is intentional.`,
      );
    }
  }

  handlers.set(name, handler);
}

/**
 * Test whether an action name is currently registered.
 *
 * Used by:
 *   - A test
 *   - dev-tools introspection / debug panels
 *
 * Does NOT consult `BLOCKED_ACTIONS` - that is a separate concern.
 * "Registered" means `registerAction(name, …)` has been called at least once.
 *
 * @param {string} name
 * @returns {boolean}
 */
export function hasAction(name) {
  return handlers.has(name);
}

/**
 * List every registered action name, sorted ascending.
 *
 * Snapshot: the returned array is a copy, not live. Subsequent
 * `registerAction` calls do NOT mutate an already-returned list.
 *
 * @returns {string[]}
 */
export function listActions() {
  return [...handlers.keys()].sort();
}

/**
 * Initialize the event delegation system.
 *
 * Sets up delegated listeners on document.body for:
 *   - click             → data-action            (primary CTA / button dispatch)
 *   - change            → data-on-change         (<input>, <select>, checkbox, radio)
 *   - input             → data-on-input          (live-typed search fields, etc.)
 *   - keydown           → data-on-keydown        (keyboard shortcuts, Enter-to-submit)
 *   - focusin           → data-on-focus          (native focus does not bubble)
 *   - mouseover         → data-on-mouseenter     (+relatedTarget check for enter semantics)
 *   - mouseout          → data-on-mouseleave     (+relatedTarget check for leave semantics)
 *
 * All dispatch funnels through the same `dispatchGeneric` pipeline:
 * registered handler → BLOCKED_ACTIONS deny-list → fail-loud unknown action.
 *
 * The seven listeners here are the only bridge between the DOM and the
 * action registry - no per-component wiring required elsewhere.
 */
export function initEventDelegation() {
  // Register built-in action handlers
  registerBuiltInActions();

  // ── Click (implicit affordances) ──────────────────────────────────────
  // Some renderers emit stable clickable DOM without data-action; the
  // explicit registry above routes those.
  document.body.addEventListener('click', handleImplicitDelegatedClickCapture, { capture: true });

  // ── Click (primary) ─────────────────────────────────────────────────────
  document.body.addEventListener('click', handleDelegatedClick, { capture: false });

  // ── Bubbling non-click events ───────────────────────────────────────────
  // change / input are bubbling natively. keydown bubbles. focus does not -
  // focusin is its bubbling counterpart and is supported by every browser
  // the application targets (Chromium, Firefox, WebKit all since the 2010s).
  document.body.addEventListener('change', makeBubblingHandler('data-on-change'), {
    capture: false,
  });
  document.body.addEventListener('input', makeBubblingHandler('data-on-input'), { capture: false });
  document.body.addEventListener('keydown', makeBubblingHandler('data-on-keydown'), {
    capture: false,
  });
  document.body.addEventListener('focusin', makeBubblingHandler('data-on-focus'), {
    capture: false,
  });

  // ── Synthetic enter/leave via bubbling mouseover/mouseout ──────────────
  // mouseenter/mouseleave don't bubble, so we use their bubbling cousins
  // and suppress dispatch when the pointer stays inside the same element
  // (relatedTarget contained in the matched element ⇒ internal move).
  document.body.addEventListener('mouseover', makeEnterLeaveHandler('data-on-mouseenter'), {
    capture: false,
  });
  document.body.addEventListener('mouseout', makeEnterLeaveHandler('data-on-mouseleave'), {
    capture: false,
  });

  console.info(
    '[RKF-Events] Event delegation initialized (click + change/input/keydown/focus + mouseenter/leave)',
  );
}

/**
 * Security blocklist: properties that must never be called via a delegated
 * data-* action attribute. Prevents an attacker-controlled attribute from
 * invoking dangerous window APIs (eval, Function constructor, fetch, etc.).
 *
 * This is a defense-in-depth guard for delegated action names. Registered
 * handlers in `registerBuiltInActions()` are not affected.
 *
 * @type {Set<string>}
 * @private
 */
const BLOCKED_ACTIONS = new Set([
  'eval',
  'Function',
  'fetch',
  'XMLHttpRequest',
  'setTimeout',
  'setInterval',
  'clearTimeout',
  'clearInterval',
  'alert',
  'confirm',
  'prompt',
  'open',
  'close',
  'postMessage',
  'importScripts',
  'constructor',
  '__proto__',
  'prototype',
]);

/**
 * Window-fallback invariant: the dispatcher never falls through to
 * `window[action]()`. An action that is neither in the `handlers` Map nor in
 * BLOCKED_ACTIONS hits `reportFailedDispatch(action, 'unknown')`. An
 * open-ended fallback would expose every string-keyed window function to an
 * injected `data-action` attribute and would hide `window.X = fn` wiring.
 * Every reachable UI action is wired through `registerAction(…)`.
 */

/**
 * Fail-loud reporting for the two failure
 * branches of `dispatchGeneric`. Centralises console-log + i18n-toast +
 * CustomEvent dispatch so callers stay readable.
 *
 * Reasons:
 *   - `'unknown'` - no registered handler exists for the action name
 *     (orphan binding, missing import, action-name typo).
 *   - `'blocked'` - `BLOCKED_ACTIONS` deny-list hit (security gate).
 *
 * The `rkf:event-dispatch-failed` CustomEvent is the contract for
 *   - A test (jsdom smoke), and
 *   - any future telemetry sink.
 * It bubbles, is non-cancelable, and exposes `{ action, reason }` in
 * `event.detail`. The dispatch is wrapped in try/catch so a third-party
 * listener throwing cannot break user-facing UI.
 *
 * Toast key: `events.dispatchFailed.unknown` / `…blocked` - falls back to
 * an inline English string if the i18n key is missing (`t()` returns the
 * key itself when no translation exists).
 *
 * @param {string}                 action - The data-action / data-on-* value
 *   that failed. Forwarded verbatim into the CustomEvent detail (see
 *   {@link DispatchFailedDetail}) so listeners can correlate by name.
 * @param {DispatchFailureReason}  reason
 * @private
 */
function reportFailedDispatch(action, reason) {
  // 1. Console - same wording as before so existing dev-tools muscle memory
  //    keeps working; only the `[RKF-Events]` prefix and message structure
  //    change minimally.
  if (reason === 'blocked') {
    console.warn(`[RKF-Events] Blocked dangerous action: '${action}'`);
  } else {
    console.warn(`[RKF-Events] Unknown action: '${action}' - no registered handler is available`);
  }

  // 2. Toast - i18n with English fallback. `t()` returns the key when no
  //    translation is registered, so we substitute a hand-written English
  //    fallback in that case to keep the surface user-friendly.
  try {
    const key =
      reason === 'blocked' ? 'events.dispatchFailed.blocked' : 'events.dispatchFailed.unknown';
    const fallback =
      reason === 'blocked'
        ? `This function is blocked for security reasons. (Error code: ${action})`
        : `This function is currently unavailable. Please reload the page. If the error persists, report it to the source you obtained the application from. (Error code: ${action})`;
    let message = t(key);
    if (message === key)
      message = fallback; // i18n key not registered yet
    else message = message.replace('{action}', action);
    toast(message, 'error', 5000);
  } catch (err) {
    // Toast layer must never break dispatch reporting. Swallow + log only.
    console.error('[RKF-Events] toast() threw while reporting dispatch failure:', err);
  }

  // 3. CustomEvent - primary hook for automated tests and telemetry.
  //    `detail` conforms to {@link DispatchFailedDetail}.
  try {
    /** @type {DispatchFailedDetail} */
    const detail = { action, reason };
    document.dispatchEvent(
      new CustomEvent('rkf:event-dispatch-failed', {
        bubbles: true,
        cancelable: false,
        detail,
      }),
    );
  } catch (err) {
    console.error('[RKF-Events] dispatchEvent threw while reporting:', err);
  }
}

/**
 * Shared dispatch pipeline for every delegated event type.
 *
 * Order of precedence:
 *   1. Registered handler from the `handlers` Map  → `handler(el, event)`
 *   2. BLOCKED_ACTIONS deny-list                    → warn and bail
 *   3. Unknown action                               → fail loud
 *
 * @param {string}      action - Action name from data-action/data-on-*
 * @param {HTMLElement} el     - Matched element (the one carrying the attr)
 * @param {Event}       event  - Original DOM event
 * @private
 */
function dispatchGeneric(action, el, event) {
  // 0. Chained stopPropagation convention.
  //
  //    Header buttons whose outer container also has a click listener must
  //    stop propagation. This is declarative: any element with
  //    a `data-stop-propagation` attribute gets the event stopped BEFORE the
  //    action runs. The attribute value is ignored (presence is the signal).
  if (el.hasAttribute && el.hasAttribute('data-stop-propagation')) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  }

  // 1. Custom handlers take precedence
  if (handlers.has(action)) {
    handlers.get(action)(el, event);
    return;
  }

  // 2. Security gate
  if (BLOCKED_ACTIONS.has(action)) {
    reportFailedDispatch(action, 'blocked');
    return;
  }

  // 3. No generic window[action] fallback remains. Every reachable UI action
  //    must be registered explicitly through registerAction() or one of the
  //    built-in handlers above.
  reportFailedDispatch(action, 'unknown');
}

/**
 * Handle a delegated click event.
 * Walks up the DOM tree to find the nearest element with data-action.
 * @param {Event} event
 * @private
 */
function handleDelegatedClick(event) {
  let el = event.target;
  while (el && el !== document.body) {
    if (el.getAttribute) {
      const action = el.getAttribute('data-action');
      if (action) {
        dispatchGeneric(action, el, event);
        return;
      }
    }
    el = el.parentElement;
  }
}

/**
 * Factory: build a bubbling-event handler that walks up from the event
 * target to the nearest element carrying `attrName`, then dispatches.
 *
 * Used for change / input / keydown / focusin - all of which bubble
 * natively (focus→focusin being the one indirection).
 *
 * @param {string} attrName - e.g. 'data-on-change'
 * @returns {(event: Event) => void}
 * @private
 */
function makeBubblingHandler(attrName) {
  return function delegatedBubbling(event) {
    let el = event.target;
    while (el && el !== document.body) {
      if (el.getAttribute) {
        const action = el.getAttribute(attrName);
        if (action) {
          dispatchGeneric(action, el, event);
          return;
        }
      }
      el = el.parentElement;
    }
  };
}

/**
 * Factory: build a mouseenter/mouseleave-like handler via a bubbling
 * mouseover/mouseout source event.
 *
 * Native mouseenter/mouseleave are non-bubbling - each element needs its
 * own listener, which is exactly what event delegation is meant to avoid.
 * We reconstruct their semantics by listening to the bubbling cousins and
 * suppressing dispatch when the pointer's relatedTarget is contained by
 * the matched element (meaning it's an internal move, not a real
 * enter/leave across the element boundary).
 *
 * @param {string} attrName - 'data-on-mouseenter' | 'data-on-mouseleave'
 * @returns {(event: MouseEvent) => void}
 * @private
 */
function makeEnterLeaveHandler(attrName) {
  return function delegatedEnterLeave(event) {
    let el = event.target;
    while (el && el !== document.body) {
      if (el.getAttribute) {
        const action = el.getAttribute(attrName);
        if (action) {
          // Suppress if the pointer is moving within the matched element's
          // subtree (relatedTarget is a descendant) - not a real enter/leave.
          const related = event.relatedTarget;
          if (related && el.contains && el.contains(related)) return;
          dispatchGeneric(action, el, event);
          return;
        }
      }
      el = el.parentElement;
    }
  };
}

function elementHasClass(el, className) {
  const raw =
    typeof el.className === 'string'
      ? el.className
      : el.getAttribute
        ? el.getAttribute('class')
        : '';
  return String(raw || '')
    .split(/\s+/)
    .includes(className);
}

function elementMatchesImplicitSelector(el, selector) {
  if (!el || !el.getAttribute) return false;
  if (typeof el.matches === 'function') {
    try {
      return el.matches(selector);
    } catch {
      return false;
    }
  }
  if (selector === '.eu2-article-chip.eu2-art-clickable[data-art]') {
    return (
      elementHasClass(el, 'eu2-article-chip') &&
      elementHasClass(el, 'eu2-art-clickable') &&
      Boolean(el.getAttribute('data-art'))
    );
  }
  if (selector === '.gdpr-article-chip.gdpr-art-clickable[data-art]') {
    return (
      elementHasClass(el, 'gdpr-article-chip') &&
      elementHasClass(el, 'gdpr-art-clickable') &&
      Boolean(el.getAttribute('data-art'))
    );
  }
  return false;
}

function findClosestImplicitTarget(start, selector) {
  let el = start && start.nodeType === 1 ? start : start?.parentElement;
  while (el && el !== document.body) {
    if (elementMatchesImplicitSelector(el, selector)) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function handleImplicitDelegatedClickCapture(event) {
  for (const rule of IMPLICIT_DELEGATED_ACTIONS) {
    if (rule.event !== 'click' || rule.capture !== true) continue;
    const target = findClosestImplicitTarget(event.target, rule.selector);
    if (!target) continue;
    if (rule.claimEvent) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
    }
    dispatchGeneric(rule.action, target, event);
    return;
  }
}

/**
 * Register built-in action handlers for the most common patterns.
 * @private
 */
function registerBuiltInActions() {
  // stopPropagation - just stop the event, don't call any function
  registerAction('stopPropagation', (_el, event) => {
    event.stopPropagation();
  });

  // goToAppStep - navigate to a step (data-step attribute). The router-owned
  // app-step navigation is Step-6-aware.
  registerAction('goToAppStep', (el) => {
    const step = Number(el.getAttribute('data-step'));
    if (isNaN(step)) return;
    goToAppStep(step);
  });

  // showSysTypeInfo - show system type tooltip (data-id attribute)
  // ES-import from components/tooltip.js instead of reaching for
  // `window.showSysTypeInfo`; the import avoids a runtime global lookup.
  // The handler stops propagation: this keeps the info control independent from the adjacent
  // checkbox/label row and prevents the row selection state from changing.
  registerAction('showSysTypeInfo', (el, event) => {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    const id = el.getAttribute('data-id') || '';
    showSysTypeInfo(id, el);
  });

  // answerDSGVOQuestion - record a DSGVO question answer (3-argument action)
  //
  // Used by three UI shapes, all routed through this single registered handler:
  //   • Yes/No/NA buttons (click path):      data-action="answerDSGVOQuestion"
  //                                          + data-option-id="<id>"
  //   • Radio / checkbox  (change path):     data-on-change="answerDSGVOQuestion"
  //                                          value="<option-id>"   → read from el.value
  //   • Free-text textarea (change path):    data-on-change="answerDSGVOQuestion"
  //                                          → read user's typed text from el.value
  //
  // Resolution order for the answer argument:
  //   1. data-option-id attribute  (explicit - buttons)
  //   2. el.value                  (implicit - input/select/textarea fall-through)
  //
  // This collapses three near-identical inline-handler emitters in
  // step6-dsgvo-render.js into one delegated action without having to
  // register specialized answerDSGVOQuestionRadio/-Checkbox/-Text variants.
  //
  // Step 6 consumes the emitted `dsgvo-answer` event and owns the state write.
  registerAction('answerDSGVOQuestion', (el) => {
    const sectionId = el.getAttribute('data-section-id') || '';
    const questionId = el.getAttribute('data-question-id') || '';
    const optionId = el.getAttribute('data-option-id');
    const answer =
      optionId !== null && optionId !== ''
        ? optionId
        : typeof el.value === 'string'
          ? el.value
          : '';
    if (!sectionId || !questionId || !answer) {
      console.warn(
        '[RKF-Events] answerDSGVOQuestion: missing data-section-id / data-question-id / answer (data-option-id or el.value)',
      );
      return;
    }
    emit('dsgvo-answer', { sectionId, questionId, answer });
  });

  // ── Step 5 EU AI Act export actions ─────────────────────────────────────────
  //
  // `exportAiActPDF` / `exportAiActXLSX` / `resetAiActAssessment` register
  // themselves in the EU AI Act step renderer via
  // direct `registerAction(name, fn)` calls. They are not routed through
  // `window[action]()` from this core module, which would hide the dependency
  // from the symbol-matrix scanner and force `window.*` attachments that have
  // no other callers.

  // ── Bilingual PDF exports (EU AI Act, Analysis, GDPR) ───────────────────────
  //
  // The six bilingual export actions -
  //   exportAiActPdfDe / exportAiActPdfEn
  //   exportAnalysisPdfDe / exportAnalysisPdfEn
  //   exportGdprPdfDe / exportGdprPdfEn
  // - are registered at the bottom of `src/export/pdf-report.js` via direct
  // `registerAction(name, fn)` calls with the real function references. They
  // are not routed through `for (const action of […]) { registerAction(action,
  // () => window[action]()) }` blocks here, which would (a) force a `window.*`
  // attachment on pdf-report.js just to satisfy the indirect call, and (b) be
  // invisible to the symbol-matrix scanner.

  registerAction('showMitigationInfo', (el, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    emit('mitigation-info-requested', {
      button: el,
      id: el?.getAttribute?.('data-mitigation-info-id') || '',
    });
  });

  // Click-only contextual help for native iButtons. Unlike heatmap labels,
  // these controls open a modal dialog and never bind mouseenter/mouseleave.
  registerAction('showInfoDialog', (el, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    showInfoDialog(el);
  });

  const openAppTip = (el) => {
    showAppTip(el, (el?.dataset && el.dataset.tip) || '');
  };

  // showAppTip - tooltip on mouseenter/click (`data-on-mouseenter="showAppTip"`);
  // calls the tooltip renderer directly.
  registerAction('showAppTip', (el) => openAppTip(el));

  registerAction('showAppTipKeyboard', (el, event) => {
    if (!event) return;
    if (event.key === 'Escape') {
      event.preventDefault?.();
      hideAppTip();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault?.();
    openAppTip(el);
  });

  // clickInput - programmatically click a hidden <input type="file"> by
  // its id. The `data-id` on the triggering button gives the target input's id.
  registerAction('clickInput', (el) => {
    const id = el.getAttribute('data-id');
    if (!id) return;
    const target = document.getElementById(id);
    if (target && typeof target.click === 'function') target.click();
  });

  // toggleSysCheckClass - on each checkbox change, the wrapping
  // `.sys-check` row mirrors the checked state as a class for styling.
  registerAction('toggleSysCheckClass', (el) => {
    const parent = el.closest && el.closest('.sys-check');
    if (parent) parent.classList.toggle('checked', !!el.checked);
  });

  // euToggleLiteracy - action of the static AI Literacy rows. The check state
  // is owned by the `aiact` store.
  registerAction('euToggleLiteracy', (el) => {
    const step = Number(el.getAttribute('data-step'));
    if (isNaN(step)) return;
    toggleEuAiActComplianceRequirement({
      obligationId: 'aiLiteracy',
      article: '_',
      step,
      checked: !!el.checked,
      key: el.getAttribute('data-key') || '',
    });
    requestAnalysisAutosave('eu-ai-act-literacy-toggle');
    try {
      document.dispatchEvent(new CustomEvent('rkf:step5:compliance-updated'));
    } catch (_) {
      /* DOM shims may not support CustomEvent */
    }
  });

  // euToggleReq - generalized EU-AI-Act requirement checkbox dispatch
  // (data-obligation-id, data-article, data-step). It writes directly to
  // `aiact.complianceChecks` and asks the Step-5 renderer to refresh visible
  // progress.
  registerAction('euToggleReq', (el, event) => {
    if (typeof event?.stopPropagation === 'function') event.stopPropagation();
    const obligationId = el.getAttribute('data-obligation-id') || '';
    const article = el.getAttribute('data-article') || '_';
    const step = Number(el.getAttribute('data-step'));
    if (!obligationId || isNaN(step)) return;
    toggleEuAiActComplianceRequirement({
      obligationId,
      article,
      step,
      checked: !!el.checked,
      key: el.getAttribute('data-key') || '',
    });
    requestAnalysisAutosave('eu-ai-act-requirement-toggle');
    try {
      document.dispatchEvent(new CustomEvent('rkf:step5:compliance-updated'));
    } catch (_) {
      /* DOM shims may not support CustomEvent */
    }
  });

  // hideAppTip - paired mouseleave action for showAppTip.
  registerAction('hideAppTip', () => hideAppTip());


  // ── EU AI Act obligation card actions ──────────────────────────────────────
  //
  // The EU-AI-Act "Compliance Tracker" panel uses two click actions on its
  // obligation-card UI:
  //
  //   • `euToggleObligation`  - on the .eu2-obl-header row and visible
  //                              .eu2-obl-summary inside each card;
  //                             expands/collapses the card's body.
  //   • `euJumpToObligation`  - on the `.eu2-action-item` rows in "Next
  //                             Actions" and the `.eu2-breakdown-row` rows
  //                             in "Progress by Requirement Area"; scrolls the
  //                             matching card into view AND force-expands it.
  //
  // Contract
  // Both actions expect a `data-obl-id` attribute on the clicked element
  // whose value is the DOM id of the target card, prefixed `eu2-obl-…`.
  // The card element itself is resolved via `document.getElementById(dataOblId)`.
  //
  // Toggle semantics:
  //   - `.eu2-obl-body` display toggles between 'none' and 'block'
  //   - `.eu2-obl-chevron` rotates 0° ↔ 90° to mirror the expanded state
  //
  // Jump semantics compose "expand" + "scrollIntoView":
  //   - The card is force-EXPANDED (not toggled - the user's intent is
  //     "show me this requirement", not "flip whatever state it's in"). If
  //     the card was already open, nothing changes; if it was closed, it
  //     opens.
  //   - Then we scroll it into view smoothly when the browser supports the
  //     options object; fall back to the one-arg form otherwise.
  //
  // Both handlers are defensive against a missing card (data-obl-id points
  // to an id that does not exist) and a missing `.eu2-obl-body` (card
  // shape changed). In both failure modes the handler logs a console.warn
  // and bails silently - we do not route to `reportFailedDispatch` because
  // the action itself was recognised, just the DOM lookup failed.
  //
  // No window global. Typed-registry
  // pattern - the canonical way to wire new actions.

  /**
   * Internal helper - set the expanded/collapsed visual state of a
   * single obligation card. Used by both euToggleObligation (flip) and
   * euJumpToObligation (force-expand).
   *
   * @param {string}  oblId    - DOM id of the .eu2-obl-card
   * @param {boolean} expanded - true → body visible + chevron rotated 90°;
   *                             false → body hidden + chevron at 0°
   * @returns {boolean} true if the card was found and updated, false if
   *   the card or its `.eu2-obl-body` is missing.
   */
  function setObligationCardState(oblId, expanded) {
    const card = document.getElementById(oblId);
    if (!card) {
      console.warn(`[RKF-Events] setObligationCardState: no card with id "${oblId}"`);
      return false;
    }
    const body = card.querySelector('.eu2-obl-body');
    if (!body) {
      console.warn(`[RKF-Events] setObligationCardState: card "${oblId}" has no .eu2-obl-body`);
      return false;
    }
    body.classList.toggle('hidden', !expanded);
    body.style.display = expanded ? '' : 'none';
    const chev = card.querySelector('.eu2-obl-chevron');
    if (chev) {
      chev.style.transform = expanded ? 'rotate(90deg)' : 'rotate(0deg)';
    }
    card.classList.toggle('eu2-open', expanded);
    const header = card.querySelector('.eu2-obl-header');
    if (header) {
      header.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    const summary = card.querySelector('.eu2-obl-summary');
    if (summary) {
      summary.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    return true;
  }

  function queryAll(selector) {
    if (typeof document.querySelectorAll === 'function') {
      try {
        return Array.from(document.querySelectorAll(selector));
      } catch {
        return [];
      }
    }
    if (typeof document.querySelector === 'function') {
      const one = document.querySelector(selector);
      return one ? [one] : [];
    }
    return [];
  }

  function getStickyViewportOffset() {
    const selectors = ['#main-header', '.app-header'];
    selectors.push('#rkf-portfolio-breadcrumb');
    const seen = new Set();
    let offset = 12;

    for (const selector of selectors) {
      for (const node of queryAll(selector)) {
        if (!node || seen.has(node)) continue;
        seen.add(node);

        const rect =
          typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : null;
        const height = Number(rect?.height || node.offsetHeight || 0);
        if (!height) continue;

        let computedStyle = null;
        try {
          computedStyle = window.getComputedStyle?.(node) || null;
        } catch {
          computedStyle = null;
        }
        if (
          computedStyle &&
          (computedStyle.display === 'none' || computedStyle.visibility === 'hidden')
        )
          continue;
        const position = computedStyle?.position || '';
        if (position && position !== 'sticky' && position !== 'fixed') continue;

        offset += height;
      }
    }

    return Math.ceil(offset);
  }

  function scrollToEuAnchor(target, contextPx = 0) {
    if (!target) return;
    if (
      typeof window === 'undefined' ||
      typeof target.getBoundingClientRect !== 'function' ||
      typeof window.scrollTo !== 'function'
    ) {
      try {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch {
        try {
          target.scrollIntoView(true);
        } catch {
          /* non-browser harness */
        }
      }
      return;
    }

    const run = () => {
      const top = Math.max(
        0,
        target.getBoundingClientRect().top +
          (window.scrollY || window.pageYOffset || 0) -
          getStickyViewportOffset() -
          contextPx,
      );
      try {
        window.scrollTo({ top, left: 0, behavior: 'smooth' });
      } catch {
        try {
          window.scrollTo(0, top);
        } catch {
          /* non-browser harness */
        }
      }
    };

    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    } else {
      setTimeout(run, 0);
    }
  }

  function pulseJumpTarget(target, className, timeout = 1600) {
    if (!target?.classList) return;
    target.classList.remove(className);
    void target.offsetWidth;
    target.classList.add(className);
    setTimeout(() => target.classList?.remove(className), timeout);
  }

  // euToggleObligation - the whole header area toggles the card. Nested
  // controls keep their own data-action handling because delegated click
  // dispatch resolves the nearest data-action first.
  registerAction('euToggleObligation', (el) => {
    const oblId = el.getAttribute('data-obl-id') || '';
    if (!oblId) {
      console.warn('[RKF-Events] euToggleObligation: missing data-obl-id');
      return;
    }
    const card = document.getElementById(oblId);
    if (!card) {
      console.warn(`[RKF-Events] euToggleObligation: no card "${oblId}"`);
      return;
    }
    const body = card.querySelector('.eu2-obl-body');
    if (!body) return;
    const currentlyCollapsed = body.classList.contains('hidden') || body.style.display === 'none';
    setObligationCardState(oblId, currentlyCollapsed /* collapsed -> expand, open -> collapse */);
  });

  // euJumpToObligation - scroll the target card into view AND make sure
  // it's expanded. Used by the "Next Actions" list and the "Progress by
  // Requirement Area" breakdown rows in the compliance panel.
  registerAction('euJumpToObligation', (el) => {
    const oblId = el.getAttribute('data-obl-id') || '';
    if (!oblId) {
      console.warn('[RKF-Events] euJumpToObligation: missing data-obl-id');
      return;
    }
    const card = document.getElementById(oblId);
    if (!card) {
      console.warn(`[RKF-Events] euJumpToObligation: no card "${oblId}"`);
      return;
    }
    // Force-expand (the user clicked an action that means "show me this
    // requirement" - collapsing it would be hostile even if it was open).
    setObligationCardState(oblId, /* expanded */ true);

    const reqId = el.getAttribute('data-req-id') || '';
    const reqTarget = reqId ? document.getElementById(reqId) : null;
    const target = reqTarget && card.contains(reqTarget) ? reqTarget : card;

    pulseJumpTarget(card, 'eu2-obl-highlight', 1400);
    if (target !== card) {
      pulseJumpTarget(target, 'eu2-req-jump-target');
      if (typeof target.focus === 'function') {
        try {
          target.focus({ preventScroll: true });
        } catch {
          try {
            target.focus();
          } catch {}
        }
      }
    }

    scrollToEuAnchor(target, target === card ? 0 : EU_REQUIREMENT_JUMP_CONTEXT_PX);
  });

  // ── EU AI Act wizard DOM actions ──────────────────────────────────────
  //
  // euToggleAccordion (.eu2-accordion-hdr), euGoToSection
  // (.eu2-prog-step[completed]), euToggleHint (.eu2-hint-toggle) and
  // euHideTooltip (.eu2-tt-close). The accordion, hint and tooltip actions
  // are pure DOM toggles. The section jump depends on the EU-AI-Act runtime
  // state, so it goes through the `__RKF_MODERN_EU_GO_TO_SECTION__` alias
  // installed by eu-ai-act-runtime. Step 5 emits the aiAct* wizard action
  // names; step5-aiact-wizard-actions.js forwards them to eu-ai-act-runtime.js.

  function setEuAccordionState(accId, expanded) {
    const accordion = document.getElementById(accId);
    if (!accordion) {
      console.warn(`[RKF-Events] setEuAccordionState: no accordion "${accId}"`);
      return false;
    }
    const body = accordion.querySelector('.eu2-accordion-body');
    if (!body) {
      console.warn(
        `[RKF-Events] setEuAccordionState: accordion "${accId}" has no .eu2-accordion-body`,
      );
      return false;
    }
    body.hidden = !expanded;
    body.classList.toggle('hidden', !expanded);
    body.setAttribute('aria-hidden', expanded ? 'false' : 'true');
    body.style.display = expanded ? 'block' : 'none';
    const header = accordion.querySelector('.eu2-accordion-hdr');
    if (header) {
      header.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    const chev = accordion.querySelector('.eu2-acc-chevron');
    if (chev) {
      chev.style.transform = expanded ? 'rotate(90deg)' : 'rotate(0deg)';
    }
    return true;
  }

  function toggleEuHintBody(hintId) {
    const hint = document.getElementById(hintId);
    if (!hint) {
      console.warn(`[RKF-Events] toggleEuHintBody: no hint "${hintId}"`);
      return false;
    }
    const toggle = document.querySelector(`[data-action="euToggleHint"][data-hint-id="${hintId}"]`);
    const isOpen = !hint.classList.contains('hidden') && hint.style.display !== 'none';
    const nextOpen = !isOpen;
    hint.classList.toggle('hidden', !nextOpen);
    hint.style.display = nextOpen ? 'block' : 'none';
    if (toggle) {
      toggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    }
    const chev =
      toggle?.querySelector?.('.eu2-hint-chevron') ||
      document.getElementById(`hint-chev-${hintId.replace(/^hint-/, '')}`);
    if (chev) {
      chev.style.transform = nextOpen ? 'rotate(90deg)' : 'rotate(0deg)';
    }
    return true;
  }

  // euToggleAccordion - accordion DOM toggle.
  registerAction('euToggleAccordion', (el) => {
    const accId = el.getAttribute('data-acc-id') || '';
    if (!accId) {
      console.warn('[RKF-Events] euToggleAccordion: missing data-acc-id');
      return;
    }
    const accordion = document.getElementById(accId);
    if (!accordion) {
      console.warn(`[RKF-Events] euToggleAccordion: no accordion "${accId}"`);
      return;
    }
    const body = accordion.querySelector('.eu2-accordion-body');
    if (!body) return;
    const isOpen = !body.classList.contains('hidden') && body.style.display !== 'none';
    setEuAccordionState(accId, !isOpen);
  });

  // euGoToSection - stateful wizard jump, resolved via the runtime alias.
  registerAction('euGoToSection', (el) => {
    const section = el.getAttribute('data-section') || '';
    const focusQuestion = el.getAttribute('data-focus-question') === 'true';
    if (!section) {
      console.warn('[RKF-Events] euGoToSection: missing data-section');
      return;
    }
    const goToSection =
      typeof window !== 'undefined' ? window.__RKF_MODERN_EU_GO_TO_SECTION__ : null;
    if (typeof goToSection !== 'function') {
      console.warn('[RKF-Events] euGoToSection: modern section-jump alias missing');
      return;
    }
    goToSection(section);
    if (typeof document !== 'undefined' && typeof document.dispatchEvent === 'function') {
      try {
        document.dispatchEvent(
          new CustomEvent('rkf:step5:render-modern', {
            detail: { source: 'euGoToSection', scrollToAnchor: true, focusQuestion },
          }),
        );
      } catch (_) {
        // Older/non-browser harnesses can lack CustomEvent; the state jump still happened.
      }
    }
  });

  registerAction('euGoToSectionKeyboard', (el, event) => {
    if (!event || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault?.();
    dispatchGeneric('euGoToSection', el, event);
  });

  // euToggleHint - hint DOM toggle.
  registerAction('euToggleHint', (el) => {
    const hintId = el.getAttribute('data-hint-id') || '';
    if (!hintId) {
      console.warn('[RKF-Events] euToggleHint: missing data-hint-id');
      return;
    }
    toggleEuHintBody(hintId);
  });

  // euHideTooltip - hides the article tooltip, found by its stable class
  // selector `.eu2-article-tooltip` (at most one such tooltip exists).
  registerAction('euHideTooltip', () => {
    const tip = document.querySelector('.eu2-article-tooltip');
    if (tip) tip.style.display = 'none';
  });
}

/**
 * Utility: convert an inline onclick expression to data-action attributes.
 *
 * @param {string} onclickValue - e.g. "setRel(42)" or "goStep(3)"
 * @returns {{ action: string, attrs: Object }|null} Parsed action + attributes
 */
export function parseOnclickToAction(onclickValue) {
  if (!onclickValue) return null;

  // Special case: event.stopPropagation()
  if (onclickValue.includes('stopPropagation')) {
    return { action: 'stopPropagation', attrs: {} };
  }

  // General pattern: functionName(arg)
  const match = onclickValue.match(/^(\w+)\(([^)]*)\)$/);
  if (!match) return null;

  const [, funcName, rawArg] = match;
  const arg = rawArg.replace(/['"]/g, '').trim();
  const attrs = {};

  const modernActionAliases = {
    setRel: 'setThreatRelevance',
    toggleRow: 'toggleThreatRow',
    copyThreatLink: 'copyThreatDeepLink',
    jumpTo: 'jumpToThreat',
    setFilter: 'setThreatFilter',
    setCmpFilter: 'setCompareFilter',
    toggleSumRow: 'toggleSummaryThreatRow',
    goStep: 'goToAppStep',
  };

  // Determine attribute name based on function
  if (['goStep'].includes(funcName)) {
    attrs['data-step'] = arg;
  } else if (
    ['setRel', 'toggleRow', 'copyThreatLink', 'jumpTo', 'showSysTypeInfo', 'toggleSumRow'].includes(
      funcName,
    )
  ) {
    attrs['data-id'] = arg;
  } else if (['setFilter', 'setCmpFilter', 'navigateDSGVO'].includes(funcName)) {
    attrs['data-val'] = arg;
  } else if (arg) {
    attrs['data-arg'] = arg;
  }

  return { action: modernActionAliases[funcName] || funcName, attrs };
}
