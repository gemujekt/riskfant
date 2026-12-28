/**
 * @file src/portfolio/project-recovery-backup.js
 * @module portfolio/project-recovery-backup
 *
 * Restores one entry of a recovery file as a new assessment of the
 * portfolio. The file is inspected by the recovery router
 * (core/recovery/format-router.js) at commit time again; a UI preview is
 * never a write capability. The target identity, handles and permissions are
 * never taken from the input file.
 */

import { canonicalStringify } from '../export/integrity.js';
import { snapshotOfCopy } from './assessment-package.js';
import { createProjectWithSnapshot, readSnapshotForMutation } from './projects-store.js';

/** General file recovery also works in a fresh portfolio without a target row.
 * Inspection is repeated at commit; a UI preview is never a write capability.
 */
export async function prepareRecoveryFileForPortfolio(input, options = {}) {
  const { inspectRecoveryFile } = await import('../core/recovery/format-router.js');
  const inspected = await inspectRecoveryFile(input, options.context || {});
  if (!inspected.ok) return inspected;
  const selected = options.entryId
    ? inspected.entries.find((entry) => entry.id === options.entryId)
    : inspected.entries.length === 1
      ? inspected.entries[0]
      : null;
  if (!selected) return { ok: false, reason: 'recovery-selection-required', inspection: inspected };
  if (selected.status !== 'restorable')
    return { ok: false, reason: selected.reason, inspection: inspected };
  return {
    ok: true,
    snapshot: selected.snapshot,
    tags: selected.tags,
    partial: selected.partial,
    recoveryReports: selected.recoveryReports,
    sourceProject: { id: selected.id, name: selected.name },
    appVersion: inspected.appVersion,
    exportedAt: inspected.exportedAt,
    inspection: inspected,
  };
}

/** Restore the selected entry as an additional assessment. Existing
 * assessments are never replaced; an in-place restore is refused.
 */
export async function restoreRecoveryFileAsCopy(input, options = {}) {
  if (options.target && options.target !== 'copy')
    return { ok: false, reason: 'transactional-restore-required', preservation: 'verified' };
  const inspected = await prepareRecoveryFileForPortfolio(input, options);
  if (!inspected.ok) return inspected;
  return persistRecoveryCopy(inspected, options);
}

async function persistRecoveryCopy(inspected, options) {
  // The only change to the inspected content: a release whose original is still here becomes an earlier one.
  const snapshot = snapshotOfCopy(inspected.snapshot);
  let written = createProjectWithSnapshot(
    {
      name: String(options.name || inspected.sourceProject.name || 'Assessment').slice(0, 200),
      recoveryRestoredAt: new Date().toISOString(),
      recoverySourceAppVersion: inspected.appVersion,
      recoverySourceId: String(inspected.sourceProject.id || '').slice(0, 200),
      storageMode: 'browser',
      tags: inspected.tags,
    },
    snapshot,
  );
  if (typeof written?.then === 'function') written = await written;
  if (!written.ok)
    return {
      ...written,
      // A failed result does not prove that no repository copy was created.
      // Keep the wizard locked while its batch is unconfirmed.
      ...(written.dataPreserved === false || written.outcome === 'unknown'
        ? { recoveryPending: true }
        : {}),
      ...(written.committed === true && written.project?.id
        ? { projectId: written.project.id }
        : {}),
      preservation: 'verified',
    };
  const readback = readSnapshotForMutation(written.project.id);
  if (
    !readback.ok ||
    canonicalStringify(readback.snapshot) !== canonicalStringify(snapshot)
  ) {
    return {
      ok: false,
      reason: 'recovery-copy-readback-failed',
      projectId: written.project.id,
      committed: true,
      recoveryPending: true,
      preservation: 'verified',
    };
  }
  return {
    ok: true,
    projectId: written.project.id,
    originalProjectId: null,
    target: 'copy',
    preservation: 'verified',
    sourceProject: inspected.sourceProject,
    exportedAt: inspected.exportedAt,
    appVersion: inspected.appVersion,
  };
}
