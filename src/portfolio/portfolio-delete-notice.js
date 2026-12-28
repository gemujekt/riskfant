/**
 * @file src/portfolio/portfolio-delete-notice.js
 * @module portfolio/portfolio-delete-notice
 *
 * User notices of the portfolio: the result of a confirmed project delete
 * and the notice of a lost writer lease. A delete is reported honestly: when
 * traces stay in this browser (repository history the leak scan found, a
 * pending marker synchronisation, browser storage cells that still name the
 * project, or a scan that could not run), the user is told which and gets a
 * shortcut to "Data Inventory & Deletion". Loaded on demand (dynamic
 * import).
 */
import { registerAction } from '../core/event-delegation.js';
import { toast, toastWithAction } from '../components/toast.js';
import { storagePortfolioText } from '../i18n/storage-portfolio.js';
import { getCurrentLanguage } from '../core/i18n.js';
import { mountPortfolioRestartLock } from './portfolio-restart-lock.js';
import { LOCAL_STORAGE_SCAN_UNAVAILABLE, LOCAL_STORAGE_TRACES } from './projects-store.js';
import {
  PORTFOLIO_REMAINING_MIGRATION_MARKER,
  PORTFOLIO_REMAINING_REPOSITORY_TRACES,
  PORTFOLIO_REMAINING_TRACE_SCAN_UNAVAILABLE,
} from './portfolio-repository-store.js';

export const OPEN_DATA_INVENTORY_ACTION = 'portfolioOpenDataInventory';
let inventoryActionRegistered = false;
let writerLostListening = false;

async function openDataInventory() {
  try {
    const { showDataDeletionConsole } = await import('../components/data-deletion-console.js');
    showDataDeletionConsole({ lang: getCurrentLanguage() === 'en' ? 'en' : 'de' });
  } catch (error) {
    console.warn('[portfolio] data inventory could not be opened:', error);
  }
}

function ensureInventoryAction() {
  if (inventoryActionRegistered) return;
  registerAction(OPEN_DATA_INVENTORY_ACTION, () => {
    void openDataInventory();
  });
  inventoryActionRegistered = true;
}

/**
 * Show what a delete left behind; nothing for a complete delete. Every
 * remainder goes into ONE persistent notice ("The assessment was deleted."
 * once, then one sentence per remainder) instead of a stack of toasts, an
 * info with a shortcut to "Data Inventory & Deletion".
 */
export function announcePortfolioDeleteResult(result) {
  if (!result?.ok || result.complete !== false) return false;
  const copies = Array.isArray(result.remainingCopies) ? result.remainingCopies : [];
  const keys = [];
  // Leak scan and marker: what the repository check found.
  if (copies.includes(PORTFOLIO_REMAINING_REPOSITORY_TRACES)) keys.push('deleteRepositoryTraces');
  if (copies.includes(PORTFOLIO_REMAINING_MIGRATION_MARKER)) keys.push('deleteMarkerPending');
  if (copies.includes(PORTFOLIO_REMAINING_TRACE_SCAN_UNAVAILABLE))
    keys.push('deleteTraceScanUnavailable');
  // Browser storage scan.
  if (copies.includes(LOCAL_STORAGE_TRACES)) keys.push('deleteLocalStorageTraces');
  if (copies.includes(LOCAL_STORAGE_SCAN_UNAVAILABLE))
    keys.push('deleteLocalStorageScanUnavailable');
  if (!keys.length) return true;
  const message = [
    storagePortfolioText('deleteDoneLead'),
    ...keys.map((key) => storagePortfolioText(key)),
  ].join(' ');
  ensureInventoryAction();
  toastWithAction(
    message,
    storagePortfolioText('deleteOpenDataInventory'),
    OPEN_DATA_INVENTORY_ACTION,
    'info',
    0,
  );
  return true;
}

/** Notice for a lost writer lease (shown through the persistence error UI). */
export function announcePortfolioWriterLost() {
  toast(storagePortfolioText('writerLost'), 'error', 0);
  return true;
}

/**
 * Wire the writer-lost notice once: reportPortfolioWriterLost (portfolio
 * repository store) dispatches `rkf:portfolio-writer-lost` when the lease is
 * lost to another tab, so the user learns that new entries in this tab are
 * no longer saved.
 */
function listenForPortfolioWriterLost() {
  if (writerLostListening || typeof globalThis.addEventListener !== 'function') return;
  globalThis.addEventListener('rkf:portfolio-writer-lost', () => announcePortfolioWriterLost(), {
    once: true,
  });
  writerLostListening = true;
}

/**
 * A failed project switch whose rollback and move of the pointer to the
 * overview both failed: working-document
 * commits stay locked until a restart, and the restart lock (explained,
 * permanently visible, DE/EN, with an export of the current runtime state
 * and a restart button) is shown. `reason`: technical cause (error code).
 */
export function announcePortfolioRestartRequired({ reason = 'restart-required' } = {}) {
  return mountPortfolioRestartLock({ reason }) !== null;
}

/**
 * Integration point of the boot path after the interface is built: wires the
 * writer-lost listener. An assessment that could not be opened at the start
 * is named by the portfolio itself (ui-v2/views/portfolio.js).
 */
export function announcePortfolioBootNotices(bootResult) {
  if (bootResult?.ok) listenForPortfolioWriterLost();
}
