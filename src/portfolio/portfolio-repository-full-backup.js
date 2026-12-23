/**
 * @file src/portfolio/portfolio-repository-full-backup.js
 * @module portfolio/portfolio-repository-full-backup
 *
 * Full backup (format `riskfant-assessment-backup`, schema '1',
 * core/recovery/backup-format.js) of EVERY project of the portfolio
 * repository. The deletion console offers it before "delete all local data":
 * the reset removes every project, so the project file of the active
 * assessment is no backup of them.
 *
 * The backup is read from the confirmed repository state behind the
 * barrier (autosave flush, portfolio queue and working-document commits
 * settled). It is complete only when every registered project and every
 * stored project document could be read; a failed barrier, an unreadable
 * document or a source that changed while the backup was built (registry
 * rows and the revision of every document) produce no file. Project
 * metadata (registry row) travels as inert JSON; the recovery dialog
 * restores entries as copies. The AI inventory and other portfolio-wide
 * documents are not part of this format (the raw repository export carries
 * them).
 */
import { brand } from '../brand/brand-loader.js';
import { buildFullAssessmentBackup, FULL_BACKUP_LIMITS } from '../core/recovery/backup-format.js';
import { prepareRecoverySnapshot } from '../core/recovery/format-router.js';
import { PORTFOLIO_RESERVED_DOCUMENT_IDS } from './portfolio-repository-documents.js';
import {
  exportPortfolioRepositoryDocumentsVerified,
  isPortfolioRepositoryInstalled,
  repositoryDocumentRevisions,
  repositoryProjects,
} from './portfolio-repository-store.js';
import { settleRepositoryForExport } from './storage-registry.js';
import { effectiveProjectName } from './project-name.js';
import { buildPortfolioFilename, snapshotExportIdentity } from '../export/utils.js';
import { exportFileLabel } from '../export/export-file-names.js';

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * Registry rows and the revision of EVERY document (reserved documents and
 * project heads with or without a registry row): the source the backup was
 * built from.
 */
function sourceState() {
  return JSON.stringify({ projects: repositoryProjects(), heads: repositoryDocumentRevisions() });
}

/**
 * The same source state for the deletion console: an export counts as the
 * backup only while the repository still has exactly the state it was built
 * from (null without an installed repository).
 */
export function portfolioBackupSourceState() {
  return isPortfolioRepositoryInstalled() ? sourceState() : null;
}

/**
 * Reasons that mean "this data set exceeds what the full-backup format can
 * carry" (count, bytes, nodes, depth): the raw export remains.
 */
export function isFullBackupLimitReason(reason) {
  return typeof reason === 'string' && /-limit$/u.test(reason);
}

/**
 * Prepare the full backup of all projects. `{ ok, payload, text, coverage,
 * assessmentCount, restorableCount, originalOnlyCount, withoutSnapshotCount,
 * sourceState }` or `{ ok: false, reason }`. A registered project without a
 * repository document is kept as an entry without a snapshot.
 */
export async function preparePortfolioRepositoryFullBackup({
  verifySnapshot = prepareRecoverySnapshot,
  settle = settleRepositoryForExport,
} = {}) {
  if (!isPortfolioRepositoryInstalled())
    return { ok: false, reason: 'portfolio-repository-unavailable' };
  let settled;
  try {
    settled = await settle();
  } catch (error) {
    settled = { ok: false, reason: 'backup-barrier-threw', error };
  }
  // Without the barrier the confirmed state may lack the latest entries.
  if (!settled?.ok)
    return { ok: false, reason: 'backup-barrier-failed', cause: settled?.reason || null };
  const before = sourceState();
  const projects = repositoryProjects();
  const exported = await exportPortfolioRepositoryDocumentsVerified();
  if (exported.incomplete.length)
    return {
      ok: false,
      reason: 'backup-documents-unreadable',
      incomplete: exported.incomplete.map(({ id, reason }) => ({ id, reason })),
    };
  const reserved = new Set(PORTFOLIO_RESERVED_DOCUMENT_IDS);
  const documents = new Map(
    exported.entries.filter((entry) => !reserved.has(entry.key)).map((entry) => [entry.key, entry]),
  );
  const registered = new Set(projects.map((project) => project.id));
  const entries = [];
  for (const project of projects) {
    const document = documents.get(project.id);
    const snapshotRaw =
      document && !document.absent && isRecord(document.value)
        ? JSON.stringify(document.value)
        : null;
    entries.push({
      id: project.id,
      // Named as the portfolio lists it.
      name:
        effectiveProjectName(
          project.name,
          snapshotRaw ? snapshotExportIdentity(document.value).systemName : '',
        ) || 'Assessment',
      // A registered project without any content (never opened) is named as
      // an original without a snapshot.
      snapshotRaw,
      metadataRaw: JSON.stringify(project),
      sourceKind: 'registered-snapshot',
    });
  }
  // A stored document without a registry row is project data as well.
  for (const [id, document] of documents) {
    if (registered.has(id) || document.absent || !isRecord(document.value)) continue;
    entries.push({
      id,
      name: id,
      snapshotRaw: JSON.stringify(document.value),
      metadataRaw: null,
      sourceKind: 'unregistered-snapshot',
    });
  }
  // Nothing to back up: confirmed for exactly this source.
  if (!entries.length) return { ok: false, reason: 'backup-empty', sourceState: before };
  if (entries.length > FULL_BACKUP_LIMITS.assessments)
    return {
      ok: false,
      reason: 'backup-assessment-limit',
      assessmentCount: entries.length,
      limit: FULL_BACKUP_LIMITS.assessments,
    };
  let built;
  try {
    built = await buildFullAssessmentBackup(entries, {
      appVersion: String(brand?.meta?.version || 'unknown'),
      verifySnapshot,
    });
  } catch (error) {
    return { ok: false, reason: 'backup-prepare-failed', error };
  }
  if (!built?.ok) return built || { ok: false, reason: 'backup-prepare-failed' };
  // Hashing and validation yield: a commit in between would make the file a
  // mix of two states. Recheck rows and document revisions.
  if (sourceState() !== before) return { ok: false, reason: 'backup-source-changed' };
  const assessments = built.payload.assessments;
  const restorableCount = assessments.filter(
    (entry) => entry.manifest.status === 'restorable',
  ).length;
  const withoutSnapshotCount = assessments.filter((entry) => entry.snapshotRaw === null).length;
  return {
    ...built,
    assessmentCount: entries.length,
    restorableCount,
    // Kept only as the original bytes (damaged snapshot) and entries without
    // any content: the console names them, never "all restorable".
    originalOnlyCount: assessments.length - restorableCount - withoutSnapshotCount,
    withoutSnapshotCount,
    // The source the file was built from (checked before and after hashing).
    sourceState: before,
  };
}

/**
 * Prepare and download the full backup. The result counts as a complete
 * backup only with `ok: true` (download initiated with every project).
 */
export async function downloadPortfolioRepositoryFullBackup(options = {}) {
  const prepared = await preparePortfolioRepositoryFullBackup(options);
  if (!prepared.ok) return prepared;
  try {
    const blob = new Blob([prepared.text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const filename = buildPortfolioFilename(exportFileLabel(null, 'fullBackup'), 'json', {
      now: prepared.payload.exportedAt,
    });
    try {
      anchor.href = url;
      anchor.download = filename;
      anchor.hidden = true;
      document.body.appendChild(anchor);
      anchor.click();
    } finally {
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
    return {
      ok: true,
      filename,
      downloadStatus: 'initiated',
      coverage: prepared.coverage,
      assessmentCount: prepared.assessmentCount,
      restorableCount: prepared.restorableCount,
      originalOnlyCount: prepared.originalOnlyCount,
      withoutSnapshotCount: prepared.withoutSnapshotCount,
      sourceState: prepared.sourceState,
    };
  } catch (error) {
    return { ok: false, reason: 'backup-download-failed', error };
  }
}
