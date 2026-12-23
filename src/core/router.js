/**
 * @file router.js
 * @module core/router
 * @description Step router for application flow with lifecycle hooks.
 *
 * Manages step navigation, DOM visibility (.step/.active classes), stepper bar updates,
 * and lifecycle hooks (init, enter, leave, destroy). Replaces global goStep() function.
 *
 * Emits 'step-changed' { stepId, stepNum } on navigation.
 * Exposes a named router bridge for backward compatibility with migrated handlers.
 *
 * `goToStep()` is the render orchestrator. `goToAppStep()` is the app-level
 * navigation API for actions and shortcuts. Steps are initialised lazily on
 * their first visit; `canEnter(prevStepId)` on a step definition can block
 * navigation.
 */

import { emit } from './events.js';

// ─── State ────────────────────────────────────────────────────────────────────

/** @type {Map<string, StepDefinition>} */
const steps = new Map();

/** @type {string|null} */
let currentStepId = null;

/** @type {boolean} Whether a navigation is in progress (prevents re-entry) */
let navigating = false;

/** @type {string[]} Ordered list of step IDs visited this session */
const stepHistory = [];

// ─── Type Definitions ─────────────────────────────────────────────────────────

/**
 * @typedef {Object} StepDefinition
 * @property {string}   id          - Unique step identifier (e.g., 'step1')
 * @property {string}   [label]     - Display label for stepper bar
 * @property {Function} [init]      - Called once on first visit
 * @property {Function} [enter]     - Called every time the step becomes active
 * @property {Function} [leave]     - Called when navigating away
 * @property {Function} [destroy]   - Called on router shutdown
 * @property {Function} [canEnter]  - Guard: return false to block navigation
 * @property {boolean}  _initialized - Internal: has init() been called?
 */

// ─── Registration ─────────────────────────────────────────────────────────────

/**
 * Register a step with lifecycle hooks.
 *
 * @param {StepDefinition}    stepDef          - Step configuration
 * @param {{ override: boolean }} [opts]       - Options (override: allow re-registration)
 * @throws {Error} if step.id is missing or already registered (without override)
 */
export function registerStep(stepDef, opts = {}) {
  if (!stepDef?.id || typeof stepDef.id !== 'string') {
    throw new Error('[RKF-Router] Step definition must include a string id');
  }

  if (steps.has(stepDef.id) && !opts.override) {
    throw new Error(`[RKF-Router] Step '${stepDef.id}' is already registered`);
  }

  // Validate lifecycle hooks
  for (const hook of ['init', 'enter', 'leave', 'destroy', 'canEnter']) {
    if (stepDef[hook] != null && typeof stepDef[hook] !== 'function') {
      throw new TypeError(`[RKF-Router] Step.${hook} must be a function (step: '${stepDef.id}')`);
    }
  }

  steps.set(stepDef.id, {
    id: stepDef.id,
    label: stepDef.label ?? '',
    init: stepDef.init ?? null,
    enter: stepDef.enter ?? null,
    leave: stepDef.leave ?? null,
    destroy: stepDef.destroy ?? null,
    canEnter: stepDef.canEnter ?? null,
    _initialized: false,
  });
}

/**
 * Unregister a step (e.g., for cleanup or testing).
 * @param {string} stepId
 */
export function unregisterStep(stepId) {
  const step = steps.get(stepId);
  if (step?.destroy) {
    _callHook(step, 'destroy');
  }
  steps.delete(stepId);
}

// ─── Navigation ───────────────────────────────────────────────────────────────

/**
 * Navigate to a step by ID or number.
 *
 * @param {string|number} stepId - Step ID (e.g., 'step1') or number (1–6)
 * @returns {boolean} True if navigation occurred, false if blocked or invalid
 */
export function goToStep(stepId) {
  if (stepId == null) {
    console.error('[RKF-Router] goToStep: stepId is required');
    return false;
  }

  // Resolve step ID
  let resolvedId;
  if (typeof stepId === 'number') {
    if (!Number.isFinite(stepId) || stepId < 1 || !Number.isInteger(stepId)) {
      console.error(
        `[RKF-Router] goToStep: invalid step number ${stepId} (must be a positive integer)`,
      );
      return false;
    }
    resolvedId = `step${stepId}`;
  } else if (typeof stepId === 'string') {
    resolvedId = stepId.trim();
  } else {
    console.error(`[RKF-Router] goToStep: stepId must be string or number, got ${typeof stepId}`);
    return false;
  }

  if (!steps.has(resolvedId)) {
    console.error(
      `[RKF-Router] Step '${resolvedId}' not registered. Available: ${[...steps.keys()].join(', ')}`,
    );
    return false;
  }

  // Prevent re-entrant navigation (e.g. from within an enter() hook)
  if (navigating) {
    console.warn(
      `[RKF-Router] Navigation to '${resolvedId}' blocked: navigation already in progress`,
    );
    return false;
  }

  // Already on this step: skip the heavy leave()/init()/enter() cycle, history
  // push, and scroll/stepper reset (this is a lightweight re-navigation to the
  // step already active, e.g. a nav item clicked twice) - but STILL broadcast
  // the idempotent side effects a caller may depend on. A caller reaching this
  // step from OUTSIDE the step system (e.g. the Inventar-Akte overlay, which
  // is body-appended and never changes currentStepId - see
  // inventory-page.js's 'step-changed' listener) needs the visibility toggle
  // and the notification even when the router itself considers this a no-op.
  if (currentStepId === resolvedId) {
    _updateStepVisibility(resolvedId);
    // Recompute status-aware accessible names as well. On boot the route can
    // already be active before the persisted language has been applied; a
    // visibility-only refresh otherwise leaves English aria-labels on a German
    // stepper until the next real navigation.
    _updateStepperBar(resolvedId);
    emit('step-changed', { stepId: resolvedId, stepNum: _extractStepNumber(resolvedId) });
    return true;
  }

  // ── Navigation guard ──
  const targetStep = steps.get(resolvedId);
  if (targetStep.canEnter) {
    try {
      if (targetStep.canEnter(currentStepId) === false) {
        console.info(`[RKF-Router] Navigation to '${resolvedId}' blocked by canEnter guard`);
        return false;
      }
    } catch (err) {
      console.error(`[RKF-Router] Error in canEnter guard for '${resolvedId}':`, err);
      return false;
    }
  }

  navigating = true;

  try {
    // ── Leave current step ──
    if (currentStepId) {
      const prevStep = steps.get(currentStepId);
      if (prevStep) _callHook(prevStep, 'leave');
    }

    // ── Lazy init on first visit ──
    if (!targetStep._initialized) {
      _callHook(targetStep, 'init');
      targetStep._initialized = true;
    }

    // ── Advance to new step ──
    currentStepId = resolvedId;
    stepHistory.push(resolvedId);

    _callHook(targetStep, 'enter');

    // ── Update DOM ──
    _updateStepVisibility(resolvedId);
    _updateStepperBar(resolvedId);

    const stepNum = _extractStepNumber(resolvedId);
    emit('step-changed', { stepId: resolvedId, stepNum });
    _scrollToStepTop();
    _focusActiveStep(resolvedId);

    return true;
  } finally {
    navigating = false;
  }
}

/**
 * App navigation bridge for migrated `data-action="goToAppStep"`.
 *
 * @param {string|number} stepId
 * @returns {boolean|void}
 */
export function goToAppStep(stepId) {
  return goToStep(stepId);
}

/**
 * Navigate to the previous step in history.
 * @returns {boolean}
 */
export function goBack() {
  if (stepHistory.length < 2) return false;

  // Remove current step from history
  stepHistory.pop();
  const previous = stepHistory[stepHistory.length - 1];
  if (!previous) return false;

  // Navigate without re-adding to history
  stepHistory.pop(); // goToStep will re-add it
  return goToStep(previous);
}

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * Get the currently active step ID.
 * @returns {string|null}
 */
export function getCurrentStep() {
  return currentStepId;
}

/**
 * Re-run the active step's render/enter hook without changing navigation state.
 *
 * This is intentionally narrower than `goToStep(current)`: language changes,
 * theme-affecting redraws, and other in-place refreshes need the current module
 * to rebuild dynamic HTML, but they must not call `leave()`, push history, reset
 * scroll, or toggle stepper state.
 *
 * @param {{ reason?: string }} [options]
 * @returns {boolean} true when a step was found and refreshed
 */
export function refreshCurrentStep(options = {}) {
  let resolvedId = currentStepId;
  if (!resolvedId || !steps.has(resolvedId)) {
    resolvedId = _detectActiveStepId();
  }
  if (!resolvedId || !steps.has(resolvedId)) return false;

  const step = steps.get(resolvedId);
  if (!step) return false;

  if (!step._initialized) {
    _callHook(step, 'init');
    step._initialized = true;
  }

  currentStepId = resolvedId;
  _callHook(step, 'enter');
  _updateStepperBar(resolvedId);
  emit('step-refreshed', {
    stepId: resolvedId,
    reason: options?.reason || 'manual',
  });
  return true;
}

/**
 * Get all registered step definitions.
 * @returns {StepDefinition[]}
 */
export function getRegisteredSteps() {
  return [...steps.values()];
}

/**
 * Get the ordered visit history of step IDs.
 * @returns {string[]}
 */
export function getStepHistory() {
  return stepHistory.slice();
}

/**
 * Check if a step ID is registered.
 * @param {string} stepId
 * @returns {boolean}
 */
export function hasStep(stepId) {
  return steps.has(stepId);
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Safely call a lifecycle hook on a step definition.
 * @param {StepDefinition} step
 * @param {string}         hookName
 * @private
 */
function _callHook(step, hookName) {
  if (!step[hookName]) return;
  try {
    step[hookName]();
  } catch (err) {
    console.error(`[RKF-Router] Error in '${hookName}' hook for step '${step.id}':`, err);
  }
}

/**
 * Update step element visibility by toggling .active class.
 * @param {string} resolvedId
 * @private
 */
function _updateStepVisibility(resolvedId) {
  if (typeof document === 'undefined') return;

  const stepNum = _extractStepNumber(resolvedId);
  const target = _resolveStepElement(resolvedId, stepNum);

  document.querySelectorAll('.step').forEach((el) => {
    const isActive = el === target;
    el.classList.toggle('active', isActive);
    el.toggleAttribute('hidden', !isActive);
    el.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    try {
      el.inert = !isActive;
      el.toggleAttribute('inert', !isActive);
    } catch {
      if (!isActive) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    }
  });
}

export function _resolveStepElement(resolvedId, stepNum = _extractStepNumber(resolvedId)) {
  if (typeof document === 'undefined') return null;
  // Element-id-first: a non-numeric step id has _extractStepNumber() === 0, so
  // the `[data-step="0"]` lookup below would collide with index.html's Step-5
  // AI-literacy checkbox (data-step="0") and resolve the WRONG element. Trying
  // the literal element id first makes those steps resolve to their own
  // container and is a no-op for numeric steps (getElementById('step3') ===
  // getElementById(`step${3}`)). Guarded by the _resolveStepElement test.
  return (
    document.getElementById(resolvedId) ??
    document.getElementById(`step${stepNum}`) ??
    document.querySelector(`[data-step="${stepNum}"]`) ??
    document.querySelector(`[data-step="${resolvedId}"]`)
  );
}

/**
 * Update stepper bar (.st-step elements) with .active/.done classes.
 * @param {string} resolvedId
 * @private
 */
function _updateStepperBar(resolvedId) {
  if (typeof document === 'undefined') return;

  // Step number 0 = a registered step outside the 1-6 wizard (measures
  // register). The bar must not return early for those: that
  // would LEAVE THE PREVIOUS DOT MARKED, so the register would show as a full
  // page while the stepper still claimed "you are in step 2", including
  // aria-current="step" for screen readers.
  //
  // The bar states "which wizard step is active". With no wizard step active
  // the honest answer is "none" - so the loop still runs and clears .active /
  // aria-current, while `done` and `in-progress` keep reporting the real
  // editing state.
  const currentNum = _extractStepNumber(resolvedId);

  const visitedSteps = new Set(stepHistory);

  document.querySelectorAll('.st-step').forEach((dot) => {
    const dotNum = _extractStepNumber(dot.id);
    if (dotNum === 0) return;

    const stepId = `step${dotNum}`;
    const isActive = currentNum !== 0 && dotNum === currentNum;
    const isVisited = visitedSteps.has(stepId);
    const isComplete = isVisited && _isStepperStepComplete(stepId);

    dot.classList.toggle('active', isActive);
    dot.classList.toggle('done', !isActive && isComplete);
    dot.setAttribute('aria-current', isActive ? 'step' : 'false');

    // The numbered circle carries status. A started-but-not-yet-
    // complete INPUT step shows a partially-filled accent ring; the precise
    // amount is published as a bucketed `data-prog` attribute (10..90). It is a
    // plain attribute, not an inline style, so it stays CSP clean while
    // the CSS maps each bucket to a conic-gradient angle. Output/derived steps
    // (Results, Comparison) return null progress and never get the ring.
    const progress = _stepperStepProgress(stepId);
    const inProgress = !isActive && !isComplete && typeof progress === 'number' && progress > 0;
    dot.classList.toggle('in-progress', inProgress);
    if (inProgress) {
      const bucket = Math.min(90, Math.max(10, Math.round(progress * 10) * 10));
      dot.setAttribute('data-prog', String(bucket));
    } else {
      dot.removeAttribute('data-prog');
    }

    // a11y: give each stepper dot an explicit, status-aware accessible name.
    // Without it screen readers announce only the bare number plus the run-on
    // label/sub text. Locale comes from the live document lang; the label text is
    // the already-localized .st-label, so it stays correct after a language switch
    // on the next navigation. aria-current (set above) still carries "current".
    const lang = document.documentElement.lang === 'en' ? 'en' : 'de';
    const labelText = (dot.querySelector('.st-label')?.textContent || '').trim();
    const stepWord = lang === 'en' ? 'Step' : 'Schritt';
    const statusWord = isActive
      ? lang === 'en'
        ? 'current'
        : 'aktuell'
      : isComplete
        ? lang === 'en'
          ? 'done'
          : 'erledigt'
        : inProgress
          ? lang === 'en'
            ? 'in progress'
            : 'in Bearbeitung'
          : '';
    dot.setAttribute(
      'aria-label',
      `${stepWord} ${dotNum}: ${labelText}${statusWord ? ` (${statusWord})` : ''}`,
    );
  });
}

/**
 * Conservative completion signal for green stepper state. A step that was only
 * visited is not enough; the UI must expose enough data to avoid false progress.
 * @param {string} stepId
 * @returns {boolean}
 * @private
 */
export function _isStepperStepComplete(stepId) {
  if (typeof document === 'undefined') return false;

  if (stepId === 'step1') {
    const hasText = (selector) => Boolean(document.querySelector(selector)?.value?.trim?.());
    return (
      hasText('#sys-name') &&
      hasText('#sys-owner') &&
      Boolean(document.querySelector('#sys-phase')?.value) &&
      Boolean(document.querySelector('#sys-users')?.value) &&
      document.querySelectorAll('input[name="sys-type"]:checked').length > 0
    );
  }

  if (stepId === 'step2') {
    const reviewed = Number(document.getElementById('rkf-threat-count')?.textContent || 0);
    const total = Number(document.getElementById('rkf-threat-total')?.textContent || 0);
    if (!(total > 0 && reviewed >= total)) return false;
    // Every threat decided AND every applicable threat
    // has an assessed inherent panel. An open residual panel does not block.
    // The provider is registered by steps/step3-summary.js (imported eagerly
    // by the application entry). A missing, throwing or malformed provider fails closed
    // (step not complete); the relevance counter alone never completes it.
    const progress =
      typeof window !== 'undefined' ? window.__RKF_THREAT_ASSESSMENT_PROGRESS__ : null;
    if (typeof progress !== 'function') return false;
    try {
      const open = progress()?.completionOpen;
      return Number.isInteger(open) && open === 0;
    } catch {
      return false;
    }
  }

  if (stepId === 'step5') {
    try {
      return (
        typeof window !== 'undefined' &&
        window.__RKF_MODERN_EU_AI_ACT_PROGRESS__?.()?.completed === true
      );
    } catch {
      return false;
    }
  }

  // GDPR (step 6): complete when every currently-applicable question has been
  // evaluated. Mirrors the conservative Threats rule and reads the same
  // status-pill counters that drive the header progress, so the stepper and
  // the pill never disagree.
  if (stepId === 'step6') {
    const reviewed = Number(document.getElementById('rkf-gdpr-count')?.textContent || 0);
    const total = Number(document.getElementById('rkf-gdpr-total')?.textContent || 0);
    return total > 0 && reviewed >= total;
  }

  return false;
}

/**
 * Fractional progress (0..1) for an INPUT step, used to render the "in progress"
 * ring on the stepper circle. Returns null for output/derived steps (Results,
 * Comparison) and unknown steps - those never enter the progress/done axis.
 *
 * Reads the same status-pill counters as the completion check so the ring, the
 * "done" check and the header pill always agree.
 * @param {string} stepId
 * @returns {number|null}
 * @private
 */
export function _stepperStepProgress(stepId) {
  if (typeof document === 'undefined') return null;
  const num = (id) => Number(document.getElementById(id)?.textContent || 0);
  const frac = (countId, totalId) => {
    const total = num(totalId);
    return total > 0 ? Math.max(0, Math.min(1, num(countId) / total)) : 0;
  };

  if (stepId === 'step1') {
    // System has no counter; derive progress from the required fields.
    const required = [
      document.querySelector('#sys-name')?.value?.trim?.(),
      document.querySelector('#sys-owner')?.value?.trim?.(),
      document.querySelector('#sys-phase')?.value,
      document.querySelector('#sys-users')?.value,
      document.querySelectorAll('input[name="sys-type"]:checked').length > 0 ? '1' : '',
    ].filter(Boolean).length;
    return required / 5;
  }
  if (stepId === 'step2') return _threatStepProgress(num);
  if (stepId === 'step5') return frac('rkf-euai-count', 'rkf-euai-total');
  if (stepId === 'step6') return frac('rkf-gdpr-count', 'rkf-gdpr-total');

  return null; // step3 (Results) / step4 (Comparison) are output/derived.
}

/** Ring share without a valid completion provider: never full. */
const STEP2_FALLBACK_RING_CAP = 0.95;

/**
 * Step-2 ring. Two kinds of work count: one decision per
 * threat (`rkf-threat-count` / `rkf-threat-total`) and one assessed inherent
 * panel per applicable threat (`applicable - completionOpen` from the same
 * provider the completion check reads). The ring therefore stays below full
 * while an applicable threat has no assessed inherent panel, even when every
 * threat is decided. A missing, throwing or malformed provider falls back to
 * the decision share, held below full (completion is unknown then, and
 * _isStepperStepComplete stays fail-closed), so the ring never claims a
 * completed step it cannot confirm.
 * @param {(id: string) => number} num
 * @returns {number}
 * @private
 */
function _threatStepProgress(num) {
  const total = num('rkf-threat-total');
  if (!(total > 0)) return 0;
  const reviewed = Math.max(0, Math.min(total, num('rkf-threat-count')));
  const decisionShare = Math.min(reviewed / total, STEP2_FALLBACK_RING_CAP);
  const provider = typeof window !== 'undefined' ? window.__RKF_THREAT_ASSESSMENT_PROGRESS__ : null;
  if (typeof provider !== 'function') return decisionShare;
  try {
    const progress = provider();
    const applicable = progress?.applicable;
    const open = progress?.completionOpen;
    if (
      !Number.isInteger(applicable) ||
      !Number.isInteger(open) ||
      applicable < 0 ||
      open < 0 ||
      open > applicable
    ) {
      return decisionShare;
    }
    return Math.max(0, Math.min(1, (reviewed + applicable - open) / (total + applicable)));
  } catch {
    return decisionShare;
  }
}

/**
 * Extract the numeric suffix from a step ID string.
 * @param {string} id - e.g., 'step1', 'dot3'
 * @returns {number} Extracted number, or 0 if not found
 * @private
 */
function _extractStepNumber(id) {
  const match = String(id).match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Detect the active step from the DOM when the router has no currentStepId
 * yet.
 * @private
 * @returns {string|null}
 */
function _detectActiveStepId() {
  if (typeof document === 'undefined') return null;
  const active = document.querySelector?.('.step.active');
  if (!active) return null;

  const id = String(active.id || '').trim();
  if (id && steps.has(id)) return id;

  const dataStep = active.getAttribute?.('data-step');
  if (dataStep) {
    const normalized = /^\d+$/.test(dataStep) ? `step${dataStep}` : dataStep;
    if (steps.has(normalized)) return normalized;
  }

  const stepNum = _extractStepNumber(id);
  if (stepNum > 0) {
    const normalized = `step${stepNum}`;
    if (steps.has(normalized)) return normalized;
  }

  return null;
}

/**
 * Reset document scroll after changing the active step.
 * @private
 */
function _scrollToStepTop() {
  if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  } catch {
    window.scrollTo(0, 0);
  }
}

/**
 * Move keyboard/screen-reader focus to the active step after navigation.
 * @private
 */
function _focusActiveStep(resolvedId) {
  if (typeof document === 'undefined') return;
  const target = _resolveStepElement(resolvedId);
  if (!target) return;

  const focusTarget =
    target.querySelector('[data-step-heading], h1, h2, h3, .step-title, .card-title') || target;
  if (typeof HTMLElement !== 'undefined' && !(focusTarget instanceof HTMLElement)) return;
  if (!focusTarget.matches('a, button, input, select, textarea, [tabindex]')) {
    focusTarget.setAttribute('tabindex', '-1');
  }
  // Mark the programmatic route-focus target so CSS can suppress the jarring
  // native outline for mouse/pointer navigation while keeping the keyboard
  // (:focus-visible) ring for accessibility. See .rkf-route-focus in CSS.
  focusTarget.classList.add('rkf-route-focus');
  const run = () => {
    // A route change can schedule this callback before a modal is opened and
    // execute it afterwards. In that case moving focus behind the modal would
    // violate its focus boundary and can leave an element focused inside a
    // subtree that is subsequently hidden with aria-hidden. Re-evaluate the
    // active modal at execution time so notices, tours and future dialogs all keep
    // keyboard/screen-reader focus inside the top-level interaction surface.
    const activeModal = document.querySelector(
      '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]',
    );
    if (activeModal && !activeModal.contains(focusTarget)) return;
    try {
      focusTarget.focus({ preventScroll: true });
    } catch {
      /* focus is best-effort */
    }
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else setTimeout(run, 0);
}

// ─── Window Bridge ────────────────────────────────────────────────────────────

// Expose router fallback without writing window.goStep.
if (typeof window !== 'undefined') {
  window.__RKF_ROUTER_GO_TO_STEP__ = goToStep;
  window.__RKF_APP_GO_STEP__ = goToAppStep;

  window.__RKF_ROUTER__ = Object.freeze({
    registerStep,
    unregisterStep,
    goToStep,
    goToAppStep,
    goBack,
    refreshCurrentStep,
    getCurrentStep,
    getRegisteredSteps,
    getStepHistory,
    hasStep,
    get steps() {
      return steps;
    },
  });
}
