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
 * stored project document could be read; an unreadable document stays an
 * entry without a snapshot and is named in the result. A failed barrier or
 * a source that changed while the backup was built (registry
 * rows and the revision of every document) produce no file. Project
 * metadata (registry row) travels as inert JSON; the recovery dialog
 * restores entries as copies. The AI inventory and other portfolio-wide
 * documents are not part of this format (the raw repository export carries
 * them).
 *
 * A data set beyond the limits of one file is written to several files. Each
 * of them is a complete backup of its assessments in the same format.
 */
import { brand } from '../brand/brand-loader.js';
import { buildFullAssessmentBackup, splitFullBackupEntries } from '../core/recovery/backup-format.js';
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
import { exportFileLabel, exportFilePart } from '../export/export-file-names.js';

const DOWNLOAD_GAP_MS = 400;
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
 * Prepare the full backup of all projects. `{ ok, files, payload, text,
 * coverage, assessmentCount, restorableCount, originalOnlyCount,
 * withoutSnapshotCount, notRestorable, sourceState }` or `{ ok: false,
 * reason }`. `files` holds every file as `{ payload, text }`; `payload` and
 * `text` are the first one. `notRestorable` names the assessments the
 * recovery dialog cannot restore from the backup. A project without a
 * readable repository document is kept as an entry without a snapshot.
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
  if (exported.incomplete.some(({ id }) => id === '*'))
    return { ok: false, reason: exported.incomplete[0].reason };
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
      // A registered project without readable content (never opened, damaged)
      // is named as an original without a snapshot.
      snapshotRaw,
      metadataRaw: JSON.stringify(project),
      sourceKind: 'registered-snapshot',
    });
  }
  // A stored document without a registry row is project data as well.
  for (const [id, document] of documents) {
    if (registered.has(id) || document.absent) continue;
    const readable = isRecord(document.value);
    if (!readable && !document.unreadable) continue;
    entries.push({
      id,
      name: id,
      snapshotRaw: readable ? JSON.stringify(document.value) : null,
      metadataRaw: null,
      sourceKind: 'unregistered-snapshot',
    });
  }
  // Nothing to back up: confirmed for exactly this source.
  if (!entries.length) return { ok: false, reason: 'backup-empty', sourceState: before };
  const files = [];
  try {
    const exportedAt = new Date().toISOString();
    for (const part of splitFullBackupEntries(entries)) {
      const built = await buildFullAssessmentBackup(part, {
        appVersion: String(brand?.meta?.version || 'unknown'),
        exportedAt,
        verifySnapshot,
      });
      if (!built?.ok) return built || { ok: false, reason: 'backup-prepare-failed' };
      files.push({ payload: built.payload, text: built.text });
    }
  } catch (error) {
    return { ok: false, reason: 'backup-prepare-failed', error };
  }
  // Hashing and validation yield: a commit in between would make the file a
  // mix of two states. Recheck rows and document revisions.
  if (sourceState() !== before) return { ok: false, reason: 'backup-source-changed' };
  const assessments = files.flatMap(({ payload }) => payload.assessments);
  const notRestorable = assessments
    .filter((entry) => entry.manifest.status !== 'restorable')
    .map(({ id, name, manifest }) => ({ id, name, reason: manifest.reason }));
  const restorableCount = assessments.length - notRestorable.length;
  const withoutSnapshotCount = assessments.filter((entry) => entry.snapshotRaw === null).length;
  return {
    ok: true,
    ...files[0],
    files,
    coverage: notRestorable.length ? 'mixed-recovery' : 'full',
    assessmentCount: entries.length,
    restorableCount,
    // Kept only as the original bytes (damaged snapshot) and entries without
    // any content: the console names them, never "all restorable".
    originalOnlyCount: assessments.length - restorableCount - withoutSnapshotCount,
    withoutSnapshotCount,
    notRestorable,
    // The source the file was built from (checked before and after hashing).
    sourceState: before,
  };
}

function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a');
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
}

/**
 * Prepare and download the full backup. The result counts as a complete
 * backup only with `ok: true` (download of every file initiated) and without
 * an entry in `notRestorable`.
 */
export async function downloadPortfolioRepositoryFullBackup(options = {}) {
  const prepared = await preparePortfolioRepositoryFullBackup(options);
  if (!prepared.ok) return prepared;
  try {
    const { files, payload } = prepared;
    const label = exportFileLabel(null, 'fullBackup');
    const filenames = files.map((_, index) =>
      buildPortfolioFilename(
        files.length > 1 ? `${label}-${exportFilePart(index + 1, files.length)}` : label,
        'json',
        { now: payload.exportedAt },
      ),
    );
    for (const [index, file] of files.entries()) {
      // Browsers drop downloads that start at the same moment.
      if (index) await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_GAP_MS));
      download(file.text, filenames[index]);
    }
    return {
      ok: true,
      filename: filenames.join(', '),
      fileCount: files.length,
      downloadStatus: 'initiated',
      coverage: prepared.coverage,
      assessmentCount: prepared.assessmentCount,
      restorableCount: prepared.restorableCount,
      originalOnlyCount: prepared.originalOnlyCount,
      withoutSnapshotCount: prepared.withoutSnapshotCount,
      notRestorable: prepared.notRestorable,
      sourceState: prepared.sourceState,
    };
  } catch (error) {
    return { ok: false, reason: 'backup-download-failed', error };
  }
}
