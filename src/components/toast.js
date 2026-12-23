/**
 * @file components/toast.js
 * @module components/toast
 * @description Toast Notification Component
 *
 * Lightweight, accessible toast notification system.
 *
 *   - Accessible: role="alert" (error/warning) / role="status" (success/info), aria-live
 *   - Keyboard-dismissible: Escape key closes all toasts
 *   - Auto-position: stacks correctly when multiple toasts are active
 *   - Reduced-motion: respects prefers-reduced-motion for animations
 *   - Duplicate suppression: same message within 1s produces only one toast
 *   - Max visible: 5 toasts at a time (oldest auto-dismissed if exceeded)
 *   - Returns { close() } object for programmatic dismissal
 *   - initToast(): allows custom implementation injection
 *   - initWindowCompat(): exposes window.__RKF_APP_TOAST__ for callers without an import
 *
 * @example
 * import { toast } from './components/toast.js';
 * toast('Saved', 'success');
 * toast('Invalid input', 'warning', 5000);
 * const t = toast('Processing...', 'info', 0); // persistent
 * t.close(); // dismiss manually
 */

// ─── i18n helper (lazy) ───────────────────────────────────────────────────────
// Toast may be imported very early, before i18n registers translations.
// Resolve against the global __RKF_I18N__ bridge at call-time.
function _t(key, fallback) {
  try {
    const i18n = (typeof window !== 'undefined') ? window.__RKF_I18N__ : null;
    if (i18n && typeof i18n.t === 'function') {
      const v = i18n.t(key);
      if (v && v !== key) return v;
    }
  } catch (_e) { /* ignore */ }
  return fallback;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_TOASTS     = 5;
const CONTAINER_ID   = 'rkf-toast-container';
const DEDUP_WINDOW   = 1000; // ms - suppress identical messages within this window

/** @type {Map<string, number>} message → last-shown timestamp */
const _recentMessages = new Map();

/** @type {Set<HTMLElement>} currently visible toast elements */
const _activeToasts = new Set();

// ─── CSS Bootstrap ───────────────────────────────────────────────────────────

function _injectStyles() {
  // Toast styles are bundled through toast.css. The function is a stable
  // internal hook of the toast creation flow.
}

// ─── Container ────────────────────────────────────────────────────────────────

function _getContainer() {
  let container = document.getElementById(CONTAINER_ID);
  if (!container) {
    container = document.createElement('div');
    container.id = CONTAINER_ID;
    document.body.appendChild(container);
  }
  return container;
}

// ─── Toast Factory ────────────────────────────────────────────────────────────

const ICONS = { success: '✓', error: '✕', warning: '⚠' };
const ARIA_ROLES = { error: 'alert', warning: 'alert', success: 'status', info: 'status' };

function _createInfoIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('rkf-toast__info-icon');

  const line = document.createElementNS(svgNS, 'path');
  line.setAttribute('d', 'M12 11v6');
  svg.appendChild(line);

  const dot = document.createElementNS(svgNS, 'path');
  dot.setAttribute('d', 'M12 7h.01');
  svg.appendChild(dot);

  return svg;
}

function _renderToastIcon(icon, kind) {
  icon.replaceChildren();
  if (kind === 'info') {
    icon.appendChild(_createInfoIcon());
    return;
  }
  icon.textContent = ICONS[kind] ?? '';
}

/**
 * Show a toast notification.
 *
 * @param {string} message         - Notification text (plain text - not HTML)
 * @param {'success'|'error'|'warning'|'info'} [type='info'] - Visual variant
 * @param {number} [duration=4000] - Auto-dismiss after N ms (0 = persistent)
 * @returns {{ close: Function }} Toast control object
 */
export function toast(message, type = 'info', duration = 4000) {
  // Input normalization
  const msg  = String(message ?? '');
  const kind = ['success', 'error', 'warning', 'info'].includes(type) ? type : 'info';

  // Deduplicate: same message within DEDUP_WINDOW ms → ignore
  const dedupeKey = `${kind}:${msg}`;
  const lastShown = _recentMessages.get(dedupeKey);
  if (lastShown && Date.now() - lastShown < DEDUP_WINDOW) {
    // Return a no-op close for the duplicate
    return { close: () => {} };
  }
  _recentMessages.set(dedupeKey, Date.now());

  // Ensure styles are present
  _injectStyles();
  const container = _getContainer();

  // Evict oldest if over limit
  if (_activeToasts.size >= MAX_TOASTS) {
    const oldest = [..._activeToasts][0];
    _dismiss(oldest, true);
  }

  // ── Build toast element ──
  const el = document.createElement('div');
  el.className = `rkf-toast rkf-toast--${kind}`;
  el.setAttribute('role', ARIA_ROLES[kind] ?? 'status');
  el.setAttribute('aria-live', kind === 'error' || kind === 'warning' ? 'assertive' : 'polite');
  el.setAttribute('aria-atomic', 'true');

  // Icon
  const icon = document.createElement('span');
  icon.className = 'rkf-toast__icon';
  _renderToastIcon(icon, kind);
  icon.setAttribute('aria-hidden', 'true');

  // Body
  const body = document.createElement('span');
  body.className = 'rkf-toast__body';
  body.textContent = msg; // textContent - safe, no XSS risk

  // Close button
  const closeBtn = document.createElement('button');
  closeBtn.className = 'rkf-toast__close';
  closeBtn.setAttribute('aria-label', _t('modalCloseAria', 'Close'));
  closeBtn.addEventListener('click', () => _dismiss(el));

  el.appendChild(icon);
  el.appendChild(body);
  el.appendChild(closeBtn);

  container.appendChild(el);
  _activeToasts.add(el);

  // Auto-dismiss timer
  let timer = null;
  if (duration > 0) {
    timer = setTimeout(() => _dismiss(el), duration);
  }

  // Keyboard: Escape dismisses most-recent toast
  function onEscape(e) {
    if (e.key === 'Escape') {
      _dismiss(el);
      document.removeEventListener('keydown', onEscape);
    }
  }
  document.addEventListener('keydown', onEscape);

  // Control API
  const control = {
    close() {
      if (timer) clearTimeout(timer);
      document.removeEventListener('keydown', onEscape);
      _dismiss(el);
    },
    get isVisible() { return _activeToasts.has(el); },
  };

  return control;
}

/**
 * Show a toast with one delegated action button.
 *
 * @param {string} message
 * @param {string} actionLabel
 * @param {string} action
 * @param {'success'|'error'|'warning'|'info'} [type='info']
 * @param {number} [duration=6000]
 * @param {Record<string,string|number|boolean>} [data]
 * @returns {{ close: Function, isVisible: boolean }}
 */
export function toastWithAction(message, actionLabel, action, type = 'info', duration = 6000, data = {}) {
  const msg  = String(message ?? '');
  const kind = ['success', 'error', 'warning', 'info'].includes(type) ? type : 'info';
  const actionName = String(action || '').trim();
  if (!actionName) return toast(msg, kind, duration);

  const dedupeKey = `${kind}:${msg}:${actionName}`;
  const lastShown = _recentMessages.get(dedupeKey);
  if (lastShown && Date.now() - lastShown < DEDUP_WINDOW) {
    return { close: () => {}, get isVisible() { return false; } };
  }
  _recentMessages.set(dedupeKey, Date.now());

  _injectStyles();
  const container = _getContainer();
  if (_activeToasts.size >= MAX_TOASTS) {
    const oldest = [..._activeToasts][0];
    _dismiss(oldest, true);
  }

  const el = document.createElement('div');
  el.className = `rkf-toast rkf-toast--${kind}`;
  el.setAttribute('role', ARIA_ROLES[kind] ?? 'status');
  el.setAttribute('aria-live', kind === 'error' || kind === 'warning' ? 'assertive' : 'polite');
  el.setAttribute('aria-atomic', 'true');

  const icon = document.createElement('span');
  icon.className = 'rkf-toast__icon';
  _renderToastIcon(icon, kind);
  icon.setAttribute('aria-hidden', 'true');

  const body = document.createElement('span');
  body.className = 'rkf-toast__body';
  body.textContent = msg;

  const actions = document.createElement('span');
  actions.className = 'rkf-toast__actions';
  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.className = 'rkf-toast__action toast-undo-btn';
  actionBtn.dataset.action = actionName;
  for (const [key, value] of Object.entries(data || {})) {
    actionBtn.dataset[key] = String(value);
  }
  actionBtn.textContent = String(actionLabel || actionName);
  actions.appendChild(actionBtn);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'rkf-toast__close';
  closeBtn.setAttribute('aria-label', _t('modalCloseAria', 'Close'));
  closeBtn.addEventListener('click', () => _dismiss(el));

  el.append(icon, body, actions, closeBtn);
  container.appendChild(el);
  _activeToasts.add(el);

  let timer = null;
  if (duration > 0) {
    timer = setTimeout(() => _dismiss(el), duration);
  }

  function onEscape(e) {
    if (e.key === 'Escape') {
      _dismiss(el);
      document.removeEventListener('keydown', onEscape);
    }
  }
  document.addEventListener('keydown', onEscape);

  return {
    close() {
      if (timer) clearTimeout(timer);
      document.removeEventListener('keydown', onEscape);
      _dismiss(el);
    },
    get isVisible() { return _activeToasts.has(el); },
  };
}

/**
 * Dismiss a toast element with optional out-animation.
 * @param {HTMLElement} el
 * @param {boolean}     [immediate=false]
 * @private
 */
function _dismiss(el, immediate = false) {
  if (!_activeToasts.has(el)) return;
  _activeToasts.delete(el);

  if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.remove();
    return;
  }

  el.classList.add('rkf-toast--out');
  el.addEventListener('animationend', () => el.remove(), { once: true });
}

// ─── Initialization ───────────────────────────────────────────────────────────

/**
 * Initialize the toast system.
 * Optionally inject a custom implementation.
 *
 * @param {Function} [customToastFn] - Custom toast function with same signature
 */
export function initToast(customToastFn) {
  window.__RKF_APP_TOAST__ = typeof customToastFn === 'function' ? customToastFn : toast;
}

// ─── Window bridge ────────────────────────────────────────────────────────────

/**
 * Expose the toast on a namespaced window bridge.
 *
 * `window.toast` is intentionally not written. Modules import `toast()`
 * directly; callers that cannot import it use `window.__RKF_APP_TOAST__`,
 * which avoids a race over a shared global name.
 */
export function initWindowCompat() {
  window.__RKF_APP_TOAST__ = toast;
}
