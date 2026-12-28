// Data deletion of the interface: the app's fail-closed deletion transaction
// (portfolio/storage-registry.js clearKnownStorageDataSafely), the same one its deletion console
// runs. The shell's store and the app's writers are stopped and drained first; after the destructive
// boundary the page reloads, the only safe successor (nothing in memory may write the deleted data back).
import { clearKnownStorageDataSafely } from '../../portfolio/storage-registry.js';
import { beginLocalWorkingDataReset } from '../../core/analysis-state-adapter.js';
import { discardMeasureInput } from '../modules/risiko/measure-input.js';
import { store } from './store.js';

export const RELOAD_DELAY_MS = 8000;

export async function deleteAllLocalData({ includeSettings = false } = {}) {
  let result;
  try {
    result = await clearKnownStorageDataSafely({
      includeSettings,
      quiesceWriters: async () => {
        await store.quiesce();
        return beginLocalWorkingDataReset();
      },
    });
  } catch (error) {
    result = {
      ok: false,
      reason: 'local-data-deletion-transaction-failed',
      error,
      deletedCount: 0,
    };
  }
  try {
    globalThis.sessionStorage?.clear();
  } catch {
    /* nothing to keep */
  }
  // The reload below must not be held up by input the deletion made pointless.
  discardMeasureInput();
  // Controlled reload in every outcome (success or failure after the quiesce): long enough to read
  // the result dialog; its button reloads at once.
  setTimeout(() => location.reload(), RELOAD_DELAY_MS);
  return result;
}
