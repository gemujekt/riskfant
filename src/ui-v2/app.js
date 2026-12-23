// Application entry of the interface. src/bootstrap.js loads this module after the single writer,
// the storage authority, the cutover or IndexedDB boot and every recovery path have run.
// Ready contract (startApplication): start exactly once, resolve { ok: true } when the interface is
// visible, or { ok: false, failure } so bootstrap shows the recovery screen.
//
// No step modules, analysis adapter or GDPR listeners are started: the shell reads and writes the
// working document itself (lib/release-backend.js) and is the only working-state source of the
// lifecycle.
import { initEventDelegation } from '../core/event-delegation.js';
import { emptyDoc, installStoreBackend, store } from './lib/store.js';
import { cellsOf, createReleaseBackend } from './lib/release-backend.js';

function failure(stage, reason, details = null) {
  return {
    ok: false,
    recovery: true,
    failure: {
      ok: false,
      source: 'application-ui-v2',
      stage,
      reason: String(reason || 'application-start-failed'),
      dataPreserved: false,
      details,
    },
  };
}

async function boot() {
  // The shared persistence, storage and recovery notices (persistence-error-ui and others) render
  // buttons with data-action and register their handlers in the central action registry. The
  // delegation that dispatches them starts here, first, because a notice from the start (unsaved
  // copies, refused commits) may already be open.
  initEventDelegation();
  let stage = 'customization-runtime';
  try {
    const customization = await import('../controls/customization-runtime.js');
    await customization.installCustomizationRuntime();
    // Language first: an assessment created at the first start is named in the interface language.
    const { initLanguage } = await import('./lib/lang.js');
    initLanguage();
    let portfolio = null;
    stage = 'portfolio-runtime';
    const pf = await import('./lib/release-portfolio.js');
    portfolio = pf.createPortfolioApi({ getStore: () => store, cellsOf, emptyDoc });
    const ensured = await portfolio.ensureActive();
    if (ensured?.ok !== true)
      return failure(stage, ensured?.reason || 'portfolio-no-active-project', ensured || null);
    stage = 'store';
    installStoreBackend(createReleaseBackend({ getStore: () => store, portfolio }));
    stage = 'application-init';
    const { loadSafeguardCopy } = await import('./lib/safeguard-copy.js');
    await loadSafeguardCopy();
    const safeguard = await import('./lib/release-safeguard.js');
    await safeguard.installReleaseSafeguard();
    const { installUserTextTracking } = await import('./lib/user-text.js');
    installUserTextTracking();
    const { mountUiV2 } = await import('./mount.js');
    mountUiV2(document.getElementById('app'));
    return { ok: true, recovery: false };
  } catch (error) {
    console.error(`[RKF] UI v2 startup failed during ${stage}:`, error);
    return failure(stage, error?.message || 'application-start-failed', error?.details || null);
  }
}

const domReady = () =>
  document.readyState !== 'loading'
    ? Promise.resolve()
    : new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
let started = null;
export function startApplication() {
  if (!started) started = domReady().then(() => boot());
  return started;
}
