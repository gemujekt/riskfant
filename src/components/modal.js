/**
 * @file components/modal.js
 * @module components/modal
 * @description
 * Modal Dialog Component - generic modal system.
 *
 *   - XSS: `body.innerHTML = content` is guarded by sanitizeHtml()
 *   - Accessibility: role="dialog", aria-modal="true", aria-labelledby per WAI-ARIA 1.2
 *   - Focus management: focus trap within modal; first focusable element auto-focused
 *   - Close restores focus to previously focused element (return focus pattern)
 *   - Keyboard: Tab/Shift+Tab stay within modal (focus trap)
 *   - Removes the Escape keydown listener on close
 */

import { clearChildren, setSafeHtml } from '../utils/render-safe.js';
import { on } from '../core/events.js';

// Lazy i18n helper - avoids hard coupling to core/i18n during early loads.
function _t(key, fallback) {
  try {
    const i18n = typeof window !== 'undefined' ? window.__RKF_I18N__ : null;
    if (i18n && typeof i18n.t === 'function') {
      const v = i18n.t(key);
      if (v && v !== key) return v;
    }
  } catch (_e) {
    /* ignore */
  }
  return fallback;
}

/** Currently open modal controller, or null */
let _currentModal = null;

/** @type {HTMLElement|null} Element that had focus before modal opened */
let _previouslyFocused = null;

// ─── Focus Trap ───────────────────────────────────────────────────────────────

const FOCUSABLE_SELECTORS = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTORS)).filter(
    (el) => !el.closest('[hidden]') && getComputedStyle(el).display !== 'none',
  );
}

function createFocusTrapHandler(container) {
  return function trapFocus(e) {
    if (e.key !== 'Tab') return;
    // A confirmation may be opened above an existing application modal.
    // Only the topmost visible overlay owns keyboard focus; otherwise the
    // underlying modal's trap would pull focus out of the confirmation.
    if (container.closest('[inert]')) return;
    const visibleOverlays = Array.from(document.querySelectorAll('.rkf-modal-overlay.open'));
    const topmostOverlay = visibleOverlays.at(-1);
    if (topmostOverlay && !topmostOverlay.contains(container)) return;
    const focusable = getFocusableElements(container);
    if (focusable.length === 0) {
      e.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeIndex = focusable.indexOf(document.activeElement);

    if (e.shiftKey) {
      // Programmatic focus may intentionally start on a descriptive heading
      // (`tabindex="-1"`) so screen-reader users hear the dialog context. Such
      // an element is inside the modal but outside the regular tab order. Treat
      // it like the boundary instead of allowing Shift+Tab to escape behind the
      // modal.
      if (activeIndex <= 0) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (activeIndex === -1 || activeIndex === focusable.length - 1) {
        e.preventDefault();
        first.focus();
      }
    }
  };
}

// ─── showModal ────────────────────────────────────────────────────────────────

/**
 * Show a modal dialog.
 *
 * @param {object} options
 * @param {string}  [options.id]         - Unique modal ID (default: generated)
 * @param {string}  [options.title]      - Modal title (plain text, auto-escaped)
 * @param {string|HTMLElement} [options.content] - Body content (HTML string sanitized, or element)
 * @param {Array<{label: string, class?: string, title?: string, ariaLabel?: string, onclick?: Function}>} [options.buttons]
 * @param {string}  [options.footerClass]  - Additional class for the footer
 * @param {string}  [options.maxWidth]     - CSS max-width for the dialog box
 * @param {string}  [options.maxHeight]    - CSS max-height for the dialog box
 * @param {boolean} [options.closeable=true]  - Show ✕ button and allow backdrop/Esc close
 * @param {Function} [options.onClose]        - Called when modal closes
 * @returns {{ element: HTMLElement, overlay: HTMLElement, close: Function, setContent: Function }}
 */
export function showModal(options = {}) {
  if (_currentModal) closeModal();

  const {
    id = 'rkf-modal-' + Date.now(),
    title = '',
    content = '',
    buttons = [],
    footerClass = '',
    closeable = true,
    boxClass = '',
    onClose = null,
  } = options;

  // Remember what had focus so we can restore it when this modal is the one closing.
  const previouslyFocused = document.activeElement;
  _previouslyFocused = previouslyFocused;

  // ── Overlay ──
  // Accessibility: The overlay must NOT carry aria-hidden="true" while it
  // is visible - that hides ALL descendants (including the dialog box) from
  // assistive tech, regardless of any inner role="dialog". The dialog semantics
  // belong on the box; the overlay is a presentational backdrop only.
  const overlay = document.createElement('div');
  overlay.id = id + '-overlay';
  overlay.className = 'rkf-modal-overlay';
  // Mark the overlay as a presentational wrapper so it does not pollute the a11y tree.
  overlay.setAttribute('role', 'presentation');

  // ── Box ──
  const titleId = id + '-title';
  const box = document.createElement('div');
  box.id = id;
  box.className = 'rkf-modal-box rkf-modal-box--generic' + (boxClass ? ' ' + boxClass : '');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', titleId);

  // ── Header ──
  if (title || closeable) {
    const hdr = document.createElement('div');
    hdr.className = 'rkf-modal-header';

    const titleEl = document.createElement('div');
    titleEl.id = titleId;
    titleEl.textContent = title; // textContent - safe
    hdr.appendChild(titleEl);

    if (closeable) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'rkf-modal-close-btn';
      closeBtn.setAttribute('aria-label', _t('modalCloseAria', 'Close'));
      closeBtn.addEventListener('click', () => controller.close());
      hdr.appendChild(closeBtn);
    }

    box.appendChild(hdr);
  } else {
    // Hidden title for screen readers when no visible header
    const titleEl = document.createElement('div');
    titleEl.id = titleId;
    titleEl.hidden = true;
    box.appendChild(titleEl);
  }

  // ── Body ──
  const body = document.createElement('div');
  body.className = 'rkf-modal-body';
  // Firefox tabs onto scrollable bodies natively. Include that stop in the
  // focus trap so the following Tab can reach controls inside the document.
  body.tabIndex = 0;

  _setBodyContent(body, content);
  box.appendChild(body);

  // ── Footer ──
  if (buttons.length > 0) {
    const ftr = document.createElement('div');
    ftr.className = ['rkf-modal-footer', footerClass].filter(Boolean).join(' ');

    buttons.forEach((btnCfg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = btnCfg.label ?? 'Button'; // textContent - safe
      btn.className = 'rkf-modal-btn ' + (btnCfg.class ?? 'secondary');
      if (btnCfg.title) {
        btn.title = btnCfg.title;
      }
      if (btnCfg.ariaLabel) {
        btn.setAttribute('aria-label', btnCfg.ariaLabel);
      }
      if (typeof btnCfg.onclick === 'function') {
        btn.addEventListener('click', btnCfg.onclick);
      }
      ftr.appendChild(btn);
    });

    box.appendChild(ftr);
  }

  overlay.appendChild(box);

  // ── Event wiring ──
  const escHandler = (e) => {
    if (!(e.key === 'Escape' && closeable)) return;
    const visibleOverlays = Array.from(document.querySelectorAll('.rkf-modal-overlay.open'));
    const topmostOverlay = visibleOverlays.at(-1);
    if (topmostOverlay && !topmostOverlay.contains(box)) return;
    controller.close();
  };
  const trapHandler = createFocusTrapHandler(box);

  if (closeable) {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) controller.close();
    });
    document.addEventListener('keydown', escHandler);
  }
  document.addEventListener('keydown', trapHandler);

  document.body.appendChild(overlay);

  // ── Animation ──
  requestAnimationFrame(() => overlay.classList.add('open'));

  // ── Auto-focus first interactive element ──
  requestAnimationFrame(() => {
    // The user/caller may already have focused a control before this frame.
    // Never steal it, or let a detached/older dialog reclaim keyboard input.
    if (
      !overlay.isConnected ||
      _currentModal?.element !== box ||
      box.closest('[inert]') ||
      box.contains(document.activeElement)
    )
      return;
    const focusable = getFocusableElements(box);
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      box.setAttribute('tabindex', '-1');
      box.focus();
    }
  });

  // ── Controller ──
  let closing = false;
  const controller = {
    element: box,
    overlay,
    closeable,

    close() {
      if (closing) return;
      closing = true;
      overlay.classList.remove('open');
      document.removeEventListener('keydown', escHandler);
      document.removeEventListener('keydown', trapHandler);

      setTimeout(() => {
        overlay.parentNode?.removeChild(overlay);
        if (_currentModal === controller) {
          _currentModal = null;
          // Return focus to what had it before this modal opened.
          if (previouslyFocused instanceof HTMLElement) {
            try {
              previouslyFocused.focus();
            } catch {
              /* element may be gone */
            }
          }
        }
        if (typeof onClose === 'function') onClose();
      }, 200);
    },

    /** Replace modal body content */
    setContent(newContent) {
      _setBodyContent(body, newContent);
    },
  };

  _currentModal = controller;
  return controller;
}

/**
 * Set body content, sanitizing HTML strings against XSS.
 * @param {HTMLElement} bodyEl
 * @param {string|HTMLElement} content
 * @private
 */
function _setBodyContent(bodyEl, content) {
  if (typeof content === 'string') {
    setSafeHtml(bodyEl, content);
  } else if (content instanceof HTMLElement) {
    clearChildren(bodyEl);
    bodyEl.appendChild(content);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Close the currently open modal, if any. */
export function closeModal() {
  _currentModal?.close();
}

// A language switch re-translates in-place text across the app (core/i18n
// applyI18N + the active step's render hook), but a modal's body is built ONCE
// from t() at open time and is NOT re-translated - so an OPEN modal would be left
// stale in the previous language. Mirror the established "close the
// transient overlay on language-changed" pattern (components/language-menu.js,
// portfolio/action-menu.js): close the open modal so the user re-opens it in the
// new language. Only auto-close CLOSEABLE modals - a forced (closeable:false) flow
// must not be dismissed by a language switch.
on('language-changed', () => {
  if (_currentModal && _currentModal.closeable !== false) closeModal();
});

/** Get the current modal controller, or null. */
export function getCurrentModal() {
  return _currentModal;
}

/**
 * Window bridge hook of this module.
 *
 * `window.showModal` and `window.closeModal` are not exposed: nothing outside
 * the application entry consumes them, and it imports them via ES-modules
 * (`import { showModal, closeModal } from './components/modal.js'`).
 *
 * The function is a no-op kept for stable named imports. If a window consumer
 * is added, put the assignments here rather than at module top-level.
 */
export function initWindowCompat() {
  /* intentional no-op - see JSDoc above */
}
