/**
 * @file core/autosave-base-notice.js
 * @module core/autosave-base-notice
 *
 * User-visible notice for a refused read-modify-write on the stored assessment
 * autosave. The catalogue basis (catalog-upload.js) and the threat-profile selection
 * state (threat-profile-state-service.js) update single fields of the stored
 * blob. Only their direct write path does that: it runs when no autosave
 * coordinator is registered (isolated module use, early boot). With a
 * registered coordinator both callers only request a save, and the coordinator
 * builds the snapshot from the in-memory state. On the direct path, when the
 * stored blob cannot serve as the base (read failure, unhydrated working
 * document, or a present cell that is not a JSON object,
 * `autosave-unparseable`), the caller writes nothing for this change. The
 * notice says exactly that: this change was not saved and the stored state is
 * unchanged. It promises nothing about other writers.
 *
 * Without Web Storage
 * (`storage-unavailable`) the callers take the same path, so this module shows
 * nothing for that case. Each refusal replaces a still visible notice instead
 * of stacking a second one.
 */


import { toast } from '../components/toast.js';
import { runtimeText } from './runtime-i18n.js';
import { AUTOSAVE_KEY } from '../contracts.js';
import { encodeAssessmentAutosaveBlob } from './assessment-persistence-port.js';
import {
  commitWorkingUpdate,
  getAssessmentLifecycle,
  UPDATE_BASE_UNPARSEABLE,
} from './persistence/assessment-store.js';


// User-facing text lives in src/i18n (DE/EN parity); the English fallback is
// only used before the dictionaries are registered.
const NOTICE_KEY = 'toast.autosaveBaseWriteRefused';
const NOTICE_FALLBACK =
  'This change was not saved because the stored working state cannot be read. The stored state is unchanged. Export the current state as a project file, then reload the application.';

function showToast(message) {
  return toast(message, 'error', 0);
}

let notify = showToast;
let visibleNotice = null;

/**
 * Whether the read-modify-write lock applies. It always does.
 * @returns {boolean}
 */
export function isAutosaveRmwLockActive() {
  return true;
}

/**
 * Report a refused read-modify-write on an unusable autosave base
 * (`{ ok: false, reason, error? }`).
 * @param {{ reason?: string, error?: unknown }} base
 * @param {{ source?: string }} [options]
 * @returns {boolean} true when a notice was shown
 */
export function reportAutosaveWriteRefused(base, { source = '' } = {}) {
  const reason = String(base?.reason || 'autosave-unreadable');
  console.warn(
    `[RKF] Stored autosave is not usable (${reason}); write refused${source ? ` (${source})` : ''}.`,
    base?.error || '',
  );
  try {
    visibleNotice?.close?.();
    visibleNotice = notify(runtimeText(NOTICE_KEY, NOTICE_FALLBACK), { reason, source }) || null;
    return true;
  } catch {
    // No DOM (tests, early boot): the console warning above stays the record.
    visibleNotice = null;
    return false;
  }
}

/**
 * Test hook: capture notices (`notifier(message, { reason, source })`)
 * instead of showing a toast.
 */
export function resetAutosaveBaseNoticesForTests({ notifier = null } = {}) {
  // Production bundles keep the toast; Vite folds this to `true`.
  if (import.meta.env?.PROD === true) return;
  visibleNotice = null;
  notify = typeof notifier === 'function' ? notifier : showToast;
}

/**
 * Read-modify-write of the autosave blob as one document commit (IndexedDB
 * working window). `update(blob)` receives the confirmed base (`{}`
 * only for a missing cell) and returns the next blob, or `undefined` for no
 * change. An unreadable base is never overwritten: it is first copied into
 * the quarantine of the document; only after that copy was confirmed, and
 * only while the cell still holds exactly the copied bytes, the change is
 * applied to a new blob (one conditional commit). Every refusal is visible,
 * and a refused blob stays unsaved in the lifecycle (prompt, journal).
 */
export function commitAutosaveUpdate(update, { source = '' } = {}) {
  let attempted = null;
  const serialize = (next) => {
    attempted = encodeAssessmentAutosaveBlob(next);
    return attempted;
  };
  const run = (options = {}) =>
    commitWorkingUpdate(AUTOSAVE_KEY, (base) => update(base), { serialize, ...options });
  return run().then(async (result) => {
    if (result?.ok === true || result?.skipped === true) return result;
    if (result?.reason === UPDATE_BASE_UNPARSEABLE) {
      const quarantined =
        await getAssessmentLifecycle()?.quarantineAutosave?.('autosave-unreadable');
      if (quarantined?.ok === true && typeof quarantined.entry?.raw === 'string') {
        const replaced = await run({ replaceUnparseableRaw: quarantined.entry.raw });
        if (replaced?.ok === true || replaced?.skipped === true) return replaced;
        result = replaced;
      } else {
        reportAutosaveWriteRefused({ reason: 'autosave-unparseable' }, { source });
        return result;
      }
    }
    if (attempted !== null) {
      getAssessmentLifecycle()?.onSubmittedCommitFailure?.(result, {
        cells: [{ key: AUTOSAVE_KEY, value: attempted }],
      });
    }

    const ui = await import('./persistence/persistence-error-ui.js');
    await ui.reportSubmittedCommitFailure(result);
    return result;
  });
}
