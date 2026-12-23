/**
 * Shared fail-closed state barrier for open JSON working files and encrypted
 * vaults. A failed analysis flush is authoritative: no portfolio snapshot and
 * therefore no external file/meta write may follow it.
 */

import { flushAnalysisStateNow } from '../core/analysis-flush-registry.js';
import { getActiveProjectId, persistSnapshotAndSyncMeta } from './projects-store.js';


export async function flushWorkspaceAssessmentState(projectId, reason = 'workspace-write') {
  if (!projectId || getActiveProjectId() !== projectId) {
    return { ok: true, reason: 'inactive-project' };
  }

  let flushed;
  try {
    flushed = await flushAnalysisStateNow(reason);
  } catch (error) {
    console.warn('[file-workspace] active assessment autosave flush failed:', error);
    return { ok: false, reason: 'autosave-flush-failed', error };
  }
  if (!flushed || flushed.ok !== true) {
    console.warn('[file-workspace] active assessment autosave flush reported a failure:', flushed);
    return {
      ok: false,
      reason: flushed?.reason || 'autosave-flush-not-confirmed',
      details: flushed,
    };
  }

  let persisted = persistSnapshotAndSyncMeta(projectId);
  // The metadata commit is confirmed asynchronously.
  if (typeof persisted?.then === 'function') persisted = await persisted;
  if (persisted?.ok === false) return persisted;
  return { ok: true, meta: persisted?.meta || null };
}
