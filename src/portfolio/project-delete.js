/**
 * @file src/portfolio/project-delete.js
 * @module portfolio/project-delete
 *
 * Deleting a single portfolio project together with its working-file link.
 *
 * A project with a local or encrypted working file keeps the browser file
 * handle and, for an encrypted working file, the private key as a JWK in the
 * IndexedDB store `workspace_handles` (src/portfolio/file-workspace-store.js).
 * Deleting the project removes that record as well (Art. 17 GDPR).
 *
 * The project repository and the link database are separate stores, so
 * there is no shared transaction. The order
 * makes the pair behave transactionally:
 *
 *   1. read the link record (a failed read aborts before anything changes);
 *   2. delete the link and read the store back (a record that is still there
 *      aborts; the project stays untouched);
 *   3. delete the project;
 *   4. if the project delete fails, put the link record back and read it
 *      back, so the project keeps its working file as before.
 *
 * The files on disk are never touched. Without IndexedDB the link branch is
 * skipped.
 */

import { deleteProject as deleteProjectFromStore } from './projects-store.js';

async function loadWorkingFileLinkStore() {
  return import('./file-workspace-store.js');
}

/**
 * Delete a project and its working-file link (handle and private key).
 *
 * @param {string} projectId
 * @param {{deleteProject?: Function, loadLinkStore?: Function}} [deps] test seams
 * @returns {Promise<object>} the project delete result; on success extended by
 *   `workingFileLink: {removed: boolean}`. Failures keep `ok: false` and a
 *   `reason`; a failed restore after a failed project delete is reported as
 *   `reason: 'workspace-handle-restore-failed'` with the original result.
 */
export async function deleteProjectWithWorkingFileLink(projectId, deps = {}) {
  const deleteProject = deps.deleteProject || deleteProjectFromStore;
  const loadLinkStore = deps.loadLinkStore || loadWorkingFileLinkStore;

  let store = null;
  try {
    store = await loadLinkStore();
  } catch (error) {
    return { ok: false, reason: 'workspace-handle-store-unavailable', error };
  }
  if (!store || !store.isWorkspaceStorageAvailable()) {
    return await deleteProject(projectId);
  }

  let previous;
  try {
    previous = await store.readWorkspaceHandle(projectId);
  } catch (error) {
    return { ok: false, reason: 'workspace-handle-read-failed', error };
  }

  if (previous) {
    try {
      await store.deleteWorkspaceHandle(projectId);
      const remaining = await store.readWorkspaceHandle(projectId);
      if (remaining) return { ok: false, reason: 'workspace-handle-delete-readback-failed' };
    } catch (error) {
      return { ok: false, reason: 'workspace-handle-delete-failed', error };
    }
  }

  let deleted;
  try {
    deleted = await deleteProject(projectId);
  } catch (error) {
    deleted = { ok: false, reason: 'project-delete-failed', error };
  }
  if (deleted?.ok === true) {
    return { ...deleted, workingFileLink: { removed: Boolean(previous) } };
  }

  if (previous) {
    try {
      await store.putWorkspaceHandle(projectId, previous);
      const restored = await store.readWorkspaceHandle(projectId);
      if (!restored) {
        return { ok: false, reason: 'workspace-handle-restore-failed', projectDelete: deleted };
      }
    } catch (error) {
      return {
        ok: false,
        reason: 'workspace-handle-restore-failed',
        projectDelete: deleted,
        error,
      };
    }
  }
  return deleted;
}
