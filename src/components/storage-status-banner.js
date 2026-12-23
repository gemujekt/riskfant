/**
 * @file components/storage-status-banner.js
 * @module components/storage-status-banner
 *
 * Persistent notice shown while the assessment cannot be saved.
 *
 * WHY A BANNER AND NOT A TOAST
 *   A toast disappears. This state does not: until the user frees space, every
 *   further edit is unsaved. A `console.warn` alone would let a user keep
 *   working for an hour and lose all of it on closing the tab. The banner stays exactly as long as the condition.
 *
 * RECOVERY CONTRACT
 *   A failed batch is retained only in this page's volatile runtime. The notice
 *   therefore states the real loss boundary (close/reload) and offers a
 *   downloadable project file; it never equates an in-memory retry with durable
 *   storage.
 *
 * Security: DOM built via createElement/textContent only, no innerHTML.
 * No inline styles; all presentation lives in styles/components.css.
 */

import { t } from '../core/i18n.js';
import { on } from '../core/events.js';

const BANNER_ID = 'rkf-storage-banner';

let _host = null;
let _onManage = null;
let _onRecoveryExport = null;
let _onRecoveryConfirm = null;
let _lastOptions = null;

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  if (opts.text != null) node.textContent = String(opts.text);
  if (opts.children) for (const child of opts.children) node.appendChild(child);
  return node;
}

/**
 * Registers the handler invoked by the banner's action button.
 * Injected so this component never imports the dialog directly - that keeps
 * the dialog (and its portfolio-aware parts) out of builds that never show it.
 * @param {() => void} handler
 */
export function setStorageBannerManageHandler(handler) {
  _onManage = typeof handler === 'function' ? handler : null;
}

export function setStorageBannerRecoveryExportHandler(handler) {
  _onRecoveryExport = typeof handler === 'function' ? handler : null;
}

export function setStorageBannerRecoveryConfirmHandler(handler) {
  _onRecoveryConfirm = typeof handler === 'function' ? handler : null;
}

/**
 * Shows (or updates) the persistent storage notice.
 * @param {{ quota?: boolean }} [options] `quota:false` renders the neutral
 *   "save failed" wording, because a lost single-writer lease or a serialisation
 *   error must not be reported to the user as a full disk.
 */
export function showStorageBanner(options = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  _lastOptions = { ...options };
  const quota = options.quota !== false;
  const blocking = options.blocking === true;
  const recoveryAvailable = options.recoveryAvailable === true;
  const recoveryAwaitingConfirmation = options.recoveryAwaitingConfirmation === true;
  const recoveryConfirmed = options.recoveryConfirmed === true;

  const titleKey = quota ? 'storageBudget.bannerTitle' : 'storageBudget.bannerGenericTitle';
  const bodyKey = quota ? 'storageBudget.bannerBody' : 'storageBudget.bannerGenericBody';
  const warningKey =
    !quota && !recoveryAvailable
      ? 'storageBudget.bannerGenericRecoveryUnavailable'
      : !recoveryAvailable
        ? 'storageBudget.bannerRecoveryUnavailable'
        : recoveryAwaitingConfirmation
          ? 'storageBudget.bannerRecoveryAwaitingConfirmation'
          : recoveryConfirmed
            ? 'storageBudget.bannerRecoveryExported'
            : blocking
              ? 'storageBudget.bannerBlockingWarning'
              : 'storageBudget.bannerWarning';
  // IndexedDB builds pass the text of their persistence class.
  const titleText = typeof options.titleText === 'string' ? options.titleText : t(titleKey);
  const bodyText = typeof options.bodyText === 'string' ? options.bodyText : t(bodyKey);
  const warningText = t(warningKey);

  // The coordinator retries once per second. Replacing the banner on every
  // failed retry would steal focus from its recovery button and repeat the
  // same assertive alert, so the existing surface is updated in place.
  _host = _host || document.getElementById?.(BANNER_ID) || null;
  if (!_host) {
    const body = el('div', { className: 'rkf-storage-banner__body' });
    body.appendChild(el('strong', { className: 'rkf-storage-banner__title' }));
    body.appendChild(el('p', { className: 'rkf-storage-banner__text' }));
    body.appendChild(el('p', { className: 'rkf-storage-banner__warning' }));

    const actions = el('div', { className: 'rkf-storage-banner__actions' });
    const recovery = el('button', {
      className: 'rkf-storage-banner__action',
      attrs: {
        type: 'button',
        'data-storage-action': 'emergency-export',
        'aria-describedby': `${BANNER_ID}-warning`,
      },
    });
    recovery.addEventListener('click', async () => {
      recovery.disabled = true;
      recovery.setAttribute('aria-busy', 'true');
      try {
        await (_onRecoveryExport ? _onRecoveryExport() : Promise.resolve({ ok: false }));
      } catch {
        // The export adapter owns the user-facing error. Keeping the action
        // available lets the user retry after simplifying the current input.
      } finally {
        recovery.disabled = false;
        recovery.removeAttribute('aria-busy');
      }
    });
    actions.appendChild(recovery);

    const confirmRecovery = el('button', {
      className: 'rkf-storage-banner__action',
      attrs: {
        type: 'button',
        'data-storage-action': 'confirm-emergency-saved',
        'aria-describedby': `${BANNER_ID}-warning`,
      },
    });
    confirmRecovery.addEventListener('click', async () => {
      confirmRecovery.disabled = true;
      confirmRecovery.setAttribute('aria-busy', 'true');
      try {
        await (_onRecoveryConfirm ? _onRecoveryConfirm() : Promise.resolve({ ok: false }));
      } finally {
        confirmRecovery.disabled = false;
        confirmRecovery.removeAttribute('aria-busy');
      }
    });
    actions.appendChild(confirmRecovery);

    const manage = el('button', {
      className: 'rkf-storage-banner__action rkf-storage-banner__action--secondary',
      attrs: { type: 'button', 'data-storage-action': 'manage' },
    });
    manage.addEventListener('click', () => {
      if (_onManage) _onManage();
    });
    actions.appendChild(manage);

    _host = el('div', {
      className: 'rkf-storage-banner',
      attrs: {
        id: BANNER_ID,
        role: 'alert',
        'aria-live': 'assertive',
        'aria-atomic': 'true',
      },
      children: [body, actions],
    });
    document.body.appendChild(_host);
  }

  _host.setAttribute('data-quota', quota ? 'true' : 'false');
  _host.setAttribute('data-blocking', blocking ? 'true' : 'false');
  _host.setAttribute('data-recovery-available', recoveryAvailable ? 'true' : 'false');
  _host.setAttribute(
    'data-recovery-awaiting-confirmation',
    recoveryAwaitingConfirmation ? 'true' : 'false',
  );
  _host.setAttribute('data-recovery-confirmed', recoveryConfirmed ? 'true' : 'false');
  // Alias of data-recovery-confirmed, read by the browser test gate.
  _host.setAttribute('data-recovery-exported', recoveryConfirmed ? 'true' : 'false');
  const title = _host.querySelector?.('.rkf-storage-banner__title');
  const text = _host.querySelector?.('.rkf-storage-banner__text');
  const warning = _host.querySelector?.('.rkf-storage-banner__warning');
  const recovery = _host.querySelector?.('[data-storage-action="emergency-export"]');
  const confirmRecovery = _host.querySelector?.('[data-storage-action="confirm-emergency-saved"]');
  const manage = _host.querySelector?.('[data-storage-action="manage"]');
  if (title && title.textContent !== titleText) title.textContent = titleText;
  if (text && text.textContent !== bodyText) text.textContent = bodyText;
  if (warning) {
    warning.id = `${BANNER_ID}-warning`;
    if (warning.textContent !== warningText) warning.textContent = warningText;
  }
  if (recovery) {
    recovery.hidden = !recoveryAvailable;
    recovery.textContent =
      recoveryAwaitingConfirmation || recoveryConfirmed
        ? t('storageBudget.emergencyExportAgainAction')
        : t('storageBudget.emergencyExportAction');
  }
  if (confirmRecovery) {
    confirmRecovery.hidden = !recoveryAvailable || !recoveryAwaitingConfirmation;
    confirmRecovery.textContent = t('storageBudget.emergencyConfirmSavedAction');
  }
  if (manage) {
    manage.hidden = false;
    manage.textContent = t(
      quota ? 'storageBudget.manageAction' : 'storageBudget.recoveryOptionsAction',
    );
  }
  updateReloadAction(options.reloadAction);
  return _host;
}

// Optional action of IndexedDB builds: keep the unsaved input, then load the
// stored state (stale document, another writer). Created only when offered;
// `action.action` names the data-action handler the caller registered.
function updateReloadAction(action) {
  let reload = _host?.querySelector?.('[data-storage-action="reload-stored"]') || null;
  if (!action || typeof action.action !== 'string' || !action.action) {
    if (reload) reload.hidden = true;
    return;
  }
  if (!reload) {
    reload = el('button', {
      className: 'rkf-storage-banner__action rkf-storage-banner__reload',
      attrs: { type: 'button', 'data-storage-action': 'reload-stored' },
    });
    _host.querySelector?.('.rkf-storage-banner__actions')?.appendChild(reload);
  }
  reload.hidden = false;
  reload.dataset.action = action.action;
  reload.textContent = String(action.label || '');
}

/** Removes the notice. Safe to call when nothing is shown. */
export function hideStorageBanner() {
  const existing = _host || document.getElementById?.(BANNER_ID);
  if (existing?.remove) existing.remove();
  _host = null;
  _lastOptions = null;
  _onManage = null;
  _onRecoveryExport = null;
  _onRecoveryConfirm = null;
}

/** @returns {boolean} whether the notice is currently mounted. */
export function isStorageBannerVisible() {
  return Boolean(_host || document.getElementById?.(BANNER_ID));
}

on('language-changed', () => {
  if (_lastOptions && isStorageBannerVisible()) showStorageBanner(_lastOptions);
});
