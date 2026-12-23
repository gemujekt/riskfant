/**
 * Bridge that persists the active assessment snapshot into its portfolio
 * project. Imported dynamically by the analysis-state adapter.
 */

import {
  getActiveProjectId,
  getProject,
  persistSnapshotAndSyncMeta,
  persistSnapshotBlobAndSyncMeta,
} from './projects-store.js';

export function syncActivePortfolioSnapshot(blob = null) {
  // The registry pointer of the repository is the only authority for the
  // active project.
  const activeId = String(getActiveProjectId?.() || '').trim();
  if (!activeId || (typeof getProject === 'function' && !getProject(activeId))) return null;

  return blob && typeof persistSnapshotBlobAndSyncMeta === 'function'
    ? persistSnapshotBlobAndSyncMeta(activeId, blob)
    : persistSnapshotAndSyncMeta?.(activeId);
}
