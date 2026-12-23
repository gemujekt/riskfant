/**
 * @file src/portfolio/portfolio-restart-lock.js
 * @module portfolio/portfolio-restart-lock
 *
 * Restart lock of the portfolio on the assessment repository. A project switch whose rollback AND move
 * of the pointer to the overview failed leaves a runtime that may mix two
 * projects. The switch locks every working-document commit until a restart
 * (portfolio-repository-store.js, `untilRestart`) and this module shows the
 * lock:
 * - an explained, permanently visible panel (DE/EN, alertdialog) above the
 *   application; the application below is inert, a removed panel is put
 *   back while the lock holds,
 * - "Export current state": the in-memory runtime state as a combined JSON
 *   file (built from the runtime at the click, nothing read from or written
 *   to storage), so no input is lost. The file carries the envelope flag
 *   `restartLockExport` (combined-assessment-contract.js): the analysis
 *   import and the recovery dialog name the possible mix before it lands in
 *   an assessment; its file name is localized (DE/EN),
 * - "Restart application": an app-owned reload (working-window handoff, no
 *   flush of the stale runtime, no "Leave page?" prompt); under `file://`
 *   the panel also names the manual reload.
 * Native top-layer elements (an open modal `<dialog>`, an open popover)
 * would sit above the panel and make it inert; they are closed when the lock
 * mounts and whenever one opens while it holds.
 * The buttons are registered `data-action` handlers of the central event
 * delegation; the DOM is built with createElement/textContent, no inline
 * styles. Its styles live in core/persistence/storage-authority-screen.css
 * (`.rkf-restart-lock`), so Node tests can load this module. Loaded through
 * a dynamic import.
 */
import { registerAction } from '../core/event-delegation.js';
import { buildCombinedAssessmentPayload } from '../core/analysis-state-adapter.js';
import { COMBINED_RESTART_LOCK_EXPORT_FLAG } from '../core/combined-assessment-contract.js';
import { reloadAfterWorkingWindowHandoff } from '../core/working-window-handoff.js';
import { buildFilename, downloadBlob } from '../export/utils.js';
import { storagePortfolioText } from '../i18n/storage-portfolio.js';
import { isFileLocation } from './url-mutation.js';

export const RESTART_LOCK_EXPORT_ACTION = 'portfolioRestartLockExport';
export const RESTART_LOCK_RESTART_ACTION = 'portfolioRestartLockRestart';
const ROOT_ATTRIBUTE = 'data-portfolio-restart-lock-panel';

let actionsRegistered = false;
let mounted = null;

function node(tag, { className = '', text = null, attrs = {} } = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  if (text !== null) element.textContent = String(text);
  return element;
}

function setStatus(key) {
  if (mounted?.status) mounted.status.textContent = storagePortfolioText(key);
}

/**
 * Download the current runtime state (the possibly mixed state the user
 * sees). `{ ok, filename }`; a failure names itself in the panel.
 */
export function exportRestartLockRuntimeState() {
  try {
    // The flag travels in the envelope: importers ask before a possibly
    // mixed state lands in an assessment.
    const payload = buildCombinedAssessmentPayload({
      [COMBINED_RESTART_LOCK_EXPORT_FLAG]: true,
      catalogScope: 'stored',
    });
    const filename = buildFilename(storagePortfolioText('restartLockExportFile'), 'json', {
      system: payload?.system,
    });
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      filename,
    );
    setStatus('restartLockExportDone');
    mounted?.root?.setAttribute('data-restart-lock-exported', 'true');
    return { ok: true, filename };
  } catch (error) {
    console.error('[portfolio/restart-lock] runtime export failed:', error);
    setStatus('restartLockExportFailed');
    mounted?.root?.setAttribute('data-restart-lock-exported', 'failed');
    return { ok: false, reason: 'restart-lock-export-failed', error };
  }
}

/**
 * App-owned restart. The stale runtime is never flushed (handoff) and the
 * lock never lifts in this process; the next boot starts from the stored
 * documents.
 */
export function restartAfterRestartLock(locationRef = globalThis.window?.location) {
  try {
    setStatus(isFileLocation(locationRef) ? 'restartLockFileHint' : 'restartLockRestarting');
    const requested = reloadAfterWorkingWindowHandoff(locationRef);
    if (!requested) setStatus('restartLockFileHint');
    return { ok: requested };
  } catch (error) {
    console.error('[portfolio/restart-lock] restart failed:', error);
    setStatus('restartLockFileHint');
    return { ok: false, reason: 'restart-lock-reload-failed', error };
  }
}

function ensureActions() {
  if (actionsRegistered) return;
  registerAction(RESTART_LOCK_EXPORT_ACTION, () => {
    try {
      exportRestartLockRuntimeState();
    } catch (error) {
      console.error('[portfolio/restart-lock] export action failed:', error);
    }
  });
  registerAction(RESTART_LOCK_RESTART_ACTION, () => {
    try {
      restartAfterRestartLock();
    } catch (error) {
      console.error('[portfolio/restart-lock] restart action failed:', error);
    }
  });
  actionsRegistered = true;
}

/**
 * Close native top-layer elements: an open modal `<dialog>` (showModal) or an
 * open popover would sit above the panel and make it inert.
 * The application's own modals are plain overlays below the panel and go
 * inert with the rest of the page.
 */
function closeTopLayer(root) {
  for (const dialog of [...(document.querySelectorAll?.('dialog[open]') || [])]) {
    if (root?.contains?.(dialog)) continue;
    try {
      dialog.close();
    } catch {
      dialog.removeAttribute?.('open');
    }
  }
  let popovers = [];
  try {
    popovers = [...(document.querySelectorAll?.(':popover-open') || [])];
  } catch {
    // A browser without popovers has none open.
  }
  for (const popover of popovers) {
    if (root?.contains?.(popover)) continue;
    try {
      popover.hidePopover();
    } catch {
      // Already hidden.
    }
  }
}

/** Everything but the panel is inert while the lock holds. */
function inertOthers(root) {
  for (const child of [...(document.body?.children || [])]) {
    if (child === root) continue;
    try {
      child.inert = true;
      child.setAttribute('inert', '');
    } catch {
      // A node that refuses the attribute stays behind the panel.
    }
  }
}

function keepVisible(root) {
  if (typeof MutationObserver !== 'function' || !document.body) return null;
  const observer = new MutationObserver(() => {
    if (!root.isConnected) document.body.appendChild(root);
    closeTopLayer(root);
    inertOthers(root);
  });
  // `open` in the subtree: a `<dialog>` shown while the lock holds.
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
  });
  // A popover opening while the lock holds is cancelled (no attribute to
  // observe; `beforetoggle` does not bubble, so it is caught on capture).
  try {
    document.addEventListener(
      'beforetoggle',
      (event) => {
        if (event?.newState === 'open' && !root.contains(event.target)) event.preventDefault();
      },
      true,
    );
  } catch {
    // Without popovers there is nothing to cancel.
  }
  return observer;
}

/**
 * Show the restart lock (idempotent). `reason`: technical cause, shown as
 * the error code. Returns the panel element (null without a document).
 */
export function mountPortfolioRestartLock({ reason = 'restart-required' } = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  ensureActions();
  if (mounted?.root) {
    if (!mounted.root.isConnected) document.body.appendChild(mounted.root);
    closeTopLayer(mounted.root);
    inertOthers(mounted.root);
    mounted.title.focus?.({ preventScroll: true });
    return mounted.root;
  }
  const root = node('div', {
    className: 'rkf-boot-recovery rkf-restart-lock',
    attrs: {
      [ROOT_ATTRIBUTE]: 'true',
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-labelledby': 'rkf-restart-lock-title',
      'aria-describedby': 'rkf-restart-lock-body',
    },
  });
  const card = node('section', { className: 'rkf-boot-recovery-card' });
  const title = node('h1', {
    text: storagePortfolioText('restartLockTitle'),
    attrs: { id: 'rkf-restart-lock-title', tabindex: '-1' },
  });
  const body = node('p', {
    className: 'rkf-boot-recovery-lead',
    text: storagePortfolioText('restartLockBody'),
    attrs: { id: 'rkf-restart-lock-body' },
  });
  const saved = node('p', {
    className: 'rkf-boot-recovery-assurance',
    text: storagePortfolioText('restartLockSaved'),
  });
  const hint = node('p', { text: storagePortfolioText('restartLockExportHint') });
  const code = node('p', {
    className: 'rkf-boot-recovery-code',
    text: `${storagePortfolioText('restartLockCode')}: ${String(reason || 'restart-required').slice(0, 100)}`,
  });
  const actions = node('div', { className: 'rkf-boot-recovery-actions' });
  const exportButton = node('button', {
    text: storagePortfolioText('restartLockExport'),
    attrs: { type: 'button', 'data-action': RESTART_LOCK_EXPORT_ACTION },
  });
  const restartButton = node('button', {
    className: 'is-primary',
    text: storagePortfolioText('restartLockRestart'),
    attrs: { type: 'button', 'data-action': RESTART_LOCK_RESTART_ACTION },
  });
  actions.append(exportButton, restartButton);
  const status = node('p', {
    className: 'rkf-boot-recovery-status',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  card.append(title, body, saved, hint, code, actions, status);
  root.appendChild(card);
  document.body.appendChild(root);
  try {
    document.documentElement.dataset.portfolioRestartLock = 'true';
  } catch {
    // The marker is diagnostic only.
  }
  closeTopLayer(root);
  inertOthers(root);
  mounted = { root, title, status, observer: keepVisible(root) };
  title.focus?.({ preventScroll: true });
  return root;
}

/** Test hook: forget the mounted panel (production bundles keep it). */
export function resetPortfolioRestartLockForTests() {
  if (import.meta.env?.PROD === true) return;
  mounted?.observer?.disconnect?.();
  mounted?.root?.remove?.();
  mounted = null;
}
