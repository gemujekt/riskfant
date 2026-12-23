/**
 * Confirm Modal Component
 * Callback-based confirmation dialog to replace window.confirm()
 */

let activeConfirmOverlay = null;
let activeConfirmEscHandler = null;
let activeConfirmCancel = null;
// Focus trap: Tab must not escape the open dialog into the page behind it.
// Tracked at module scope alongside the
// Escape handler above (the dialog is single-instance by design - "prevent
// stacking" below - so one active trap handler is the correct cardinality).
let activeConfirmTrapHandler = null;

/**
 * Show a confirmation modal dialog
 * @param {Object} options - Configuration object
 * @param {string} options.title - Modal title
 * @param {string} [options.body] - Modal body text
 * @param {string} [options.icon='warn'] - Icon type: 'warn', 'info', 'danger'
 * @param {string} [options.inputPlaceholder] - If set, adds a textarea input
 * @param {string} [options.confirmLabel='OK'] - Confirm button text
 * @param {string} [options.cancelLabel='Cancel'] - Cancel button text
 * @param {string} [options.confirmClass='primary'] - Button style: 'primary' or 'danger'
 * @param {Function} [options.onConfirm] - Callback when confirmed, receives input value
 * @param {Function} [options.onCancel] - Callback when cancelled
 */
export function rkfConfirm(options = {}) {
  const ModalManager = (() => {
    function iconSvg(type) {
      if (type === 'danger') {
        return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
      }
      if (type === 'info') {
        return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
      }
      // warn (default)
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    }

    function escapeHtml(s) {
      if (s == null) return '';
      const d = document.createElement('div');
      d.textContent = String(s);
      return d.innerHTML;
    }

    // Mirrors components/modal.js's focus-trap selector/filter (kept local
    // here rather than imported - that module does not export it, and the
    // dialog box built by this component is always a small, self-contained
    // fragment, so a light local copy is safer than widening modal.js's
    // public surface for a single caller).
    function getFocusableElements(container) {
      const selectors = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
      ].join(', ');
      return Array.from(container.querySelectorAll(selectors)).filter(
        (node) => !node.closest('[hidden]') && getComputedStyle(node).display !== 'none',
      );
    }

    function close(overlay = activeConfirmOverlay, escHandler = activeConfirmEscHandler) {
      if (escHandler) {
        document.removeEventListener('keydown', escHandler);
        if (activeConfirmEscHandler === escHandler) {
          activeConfirmEscHandler = null;
        }
      }
      if (activeConfirmTrapHandler) {
        document.removeEventListener('keydown', activeConfirmTrapHandler);
        activeConfirmTrapHandler = null;
      }
      if (overlay) {
        const old = overlay;
        old.classList.remove('open');
        if (activeConfirmOverlay === old) {
          activeConfirmOverlay = null;
        }
        setTimeout(() => {
          if (old.parentNode) old.parentNode.removeChild(old);
        }, 200);
      }
    }

    function pauseUnderlyingOverlays(current) {
      return Array.from(document.querySelectorAll('.rkf-modal-overlay.open'))
        .filter((overlay) => overlay !== current)
        .map((overlay) => {
          const state = {
            overlay,
            inert: overlay.inert,
            ariaHidden: overlay.getAttribute('aria-hidden'),
          };
          overlay.inert = true;
          overlay.setAttribute('aria-hidden', 'true');
          return state;
        });
    }

    function restoreUnderlyingOverlays(states) {
      for (const state of states) {
        if (!state.overlay?.isConnected) continue;
        state.overlay.inert = state.inert;
        if (state.ariaHidden == null) state.overlay.removeAttribute('aria-hidden');
        else state.overlay.setAttribute('aria-hidden', state.ariaHidden);
      }
    }

    return {
      show(opts) {
        // Settle an older confirmation as cancelled before replacing it. Merely
        // removing its DOM would leave Promise-based callers pending forever.
        activeConfirmCancel?.();

        const icon = opts.icon || 'warn';
        const cls = opts.confirmClass || 'primary';
        const dialogId = `rkf-confirm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const titleId = `${dialogId}-title`;
        const bodyId = `${dialogId}-body`;
        const previouslyFocused = document.activeElement;

        const el = document.createElement('div');
        el.className = 'rkf-modal-overlay rkf-confirm-overlay';
        el.setAttribute('role', 'presentation');
        el.innerHTML =
          '<div class="rkf-modal-box rkf-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="' +
          titleId +
          '"' +
          (opts.body ? ' aria-describedby="' + bodyId + '"' : '') +
          '>' +
          '<div class="rkf-modal-header">' +
          '<div class="rkf-modal-icon ' +
          escapeHtml(icon) +
          '">' +
          iconSvg(icon) +
          '</div>' +
          '<div class="rkf-modal-title" id="' +
          titleId +
          '">' +
          escapeHtml(opts.title || '') +
          '</div>' +
          '</div>' +
          (opts.body
            ? '<div class="rkf-modal-body" id="' + bodyId + '">' + escapeHtml(opts.body) + '</div>'
            : '') +
          (opts.inputPlaceholder
            ? '<div class="rkf-modal-body rkf-modal-body--tight"><textarea data-role="modal-input" class="rkf-modal-textarea" rows="3" placeholder="' +
              escapeHtml(opts.inputPlaceholder) +
              '"></textarea></div>'
            : '') +
          '<div class="rkf-modal-footer">' +
          '<button class="rkf-modal-btn secondary" data-role="cancel">' +
          escapeHtml(opts.cancelLabel || 'Cancel') +
          '</button>' +
          '<button class="rkf-modal-btn ' +
          escapeHtml(cls) +
          '" data-role="confirm">' +
          escapeHtml(opts.confirmLabel || 'OK') +
          '</button>' +
          '</div>' +
          '</div>';

        // Wire up buttons
        const cancelBtn = el.querySelector('[data-role="cancel"]');
        const confirmBtn = el.querySelector('[data-role="confirm"]');
        const inputEl = el.querySelector('[data-role="modal-input"]');
        let settled = false;
        let escHandler = null;
        let pausedOverlays = [];

        const restoreApplicationFocus = () => {
          restoreUnderlyingOverlays(pausedOverlays);
          pausedOverlays = [];
          if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
            previouslyFocused.focus({ preventScroll: true });
          }
        };

        const closeAndCancel = () => {
          if (settled) return;
          settled = true;
          close(el, escHandler);
          if (activeConfirmCancel === closeAndCancel) activeConfirmCancel = null;
          restoreApplicationFocus();
          if (opts.onCancel) opts.onCancel();
        };

        const closeAndConfirm = () => {
          if (settled) return;
          settled = true;
          const val = inputEl ? inputEl.value : undefined;
          close(el, escHandler);
          if (activeConfirmCancel === closeAndCancel) activeConfirmCancel = null;
          restoreApplicationFocus();
          if (opts.onConfirm) opts.onConfirm(val);
        };
        activeConfirmCancel = closeAndCancel;

        cancelBtn.addEventListener('click', closeAndCancel);
        confirmBtn.addEventListener('click', closeAndConfirm);

        // Click backdrop to cancel
        el.addEventListener('click', (e) => {
          if (e.target === el) closeAndCancel();
        });

        // Escape key
        escHandler = (e) => {
          if (e.key === 'Escape') {
            closeAndCancel();
          }
        };
        activeConfirmEscHandler = escHandler;
        document.addEventListener('keydown', escHandler);

        // Focus trap: Tab/Shift+Tab must stay within the dialog while it is
        // open - matches the trap already provided by the generic
        // showModal() in components/modal.js.
        const trapHandler = (e) => {
          if (e.key !== 'Tab') return;
          const focusable = getFocusableElements(el);
          if (focusable.length === 0) {
            e.preventDefault();
            return;
          }
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first) {
              e.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        };
        activeConfirmTrapHandler = trapHandler;
        document.addEventListener('keydown', trapHandler);

        document.body.appendChild(el);
        activeConfirmOverlay = el;

        // Trigger open animation, isolate any underlying application modal and
        // move focus only after the dialog is actually rendered.
        requestAnimationFrame(() => {
          el.classList.add('open');
          if (inputEl) inputEl.focus();
          else cancelBtn?.focus();
          pausedOverlays = pauseUnderlyingOverlays(el);
        });
      },
    };
  })();

  ModalManager.show(options);
}

/**
 * Promise-based application confirmation for async workflows.
 *
 * @returns {Promise<boolean>} true only when the explicit confirm action wins
 */
export function rkfConfirmAsync(options = {}) {
  return new Promise((resolve) => {
    rkfConfirm({
      ...options,
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

// Expose rkfConfirm on window for callers that do not import this module.
export function initWindowCompat() {
  window.rkfConfirm = rkfConfirm;
}
