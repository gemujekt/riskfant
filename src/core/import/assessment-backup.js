/**
 * @file core/import/assessment-backup.js
 * @module core/import/assessment-backup
 *
 * "Back up and import" of the replace confirmation: saves the open
 * assessment as a file before an import replaces it. Prefers the project
 * file, else the combined JSON export. Without a registered exporter the
 * button is not offered; the confirmation itself stays.
 *
 * The exporters register themselves here (project-file-ui.js for the project
 * file; analysis-state-adapter.js for the combined JSON). This registry has no
 * further imports, so importers (catalog, GDPR, compare) do not pull the
 * exporter graph.
 */

const BACKUP_KINDS = Object.freeze(['project-file', 'combined-json']);
const providers = new Map();

/**
 * @param {'project-file'|'combined-json'} kind
 * @param {() => Promise<unknown>|unknown} exporter resolves `{ ok }` or a truthy value on success
 */
export function registerAssessmentBackupProvider(kind, exporter) {
  if (!BACKUP_KINDS.includes(kind) || typeof exporter !== 'function') return;
  providers.set(kind, exporter);
}

/** Which backup the confirmation can offer: 'project-file', 'combined-json' or ''. */
export function assessmentBackupKind() {
  return BACKUP_KINDS.find((kind) => providers.has(kind)) || '';
}

export function assessmentBackupAvailable() {
  return assessmentBackupKind() !== '';
}

/**
 * Download a backup of the open assessment.
 * @returns {Promise<{ ok: boolean, kind: string, error?: unknown }>}
 */
export async function backupOpenAssessmentBeforeImport() {
  const kind = assessmentBackupKind();
  const exporter = kind ? providers.get(kind) : null;
  if (!exporter) return { ok: false, kind };
  try {
    const result = await exporter();
    const ok =
      result && typeof result === 'object' && 'ok' in result ? result.ok === true : Boolean(result);
    return { ok, kind, ...(result?.error ? { error: result.error } : {}) };
  } catch (error) {
    console.error('[RKF import] backup before import failed:', error);
    return { ok: false, kind, error };
  }
}
