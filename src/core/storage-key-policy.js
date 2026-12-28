/**
 * Shared, portfolio-neutral browser-storage key policy.
 *
 * Portfolio namespaces live outside this module so the settings and
 * assessment-key policy stays free of portfolio identifiers.
 */

// Language preference, written by core/storage.js (`saveState('language')`) and
// read by i18n/index.js and the pre-boot screens.
export const GLOBAL_UI_PREFERENCE_KEYS = new Set(['riskfant_language']);

/**
 * Assessment-owned metadata that is global only for snapshot-isolation
 * purposes. It must never be copied between portfolio snapshots, but unlike
 * language and theme preferences it is removed by the assessment-data reset.
 */
export const PROJECT_BACKUP_METADATA_KEYS = new Set(['riskfant_project_backup_status_v1']);

/**
 * Backup reminder state (core/backup-reminder.js). A setting about the
 * assessments, written asynchronously while the application runs: never
 * copied between snapshots, removed by the data reset (registry category
 * BACKUPS), but not project backup metadata. Assessment source readers and
 * their drift checks must not see it, otherwise a reminder write during a
 * backup would read as a changed assessment source and a restore would bring
 * back an old reminder.
 */
export const BACKUP_REMINDER_SETTING_KEYS = new Set(['riskfant_backup_reminder_v1']);

/**
 * Scope key under which the backup status records the export of one
 * portfolio project. One helper for the writer (project-file-ui)
 * and for the deletion, which removes the status of a deleted project.
 */
export function portfolioProjectBackupScopeKey(projectId) {
  return `portfolio:${projectId}`;
}

// Note of the start guard (core/start-guard.js): id of the assessment the
// application is starting with and the number of aborted starts, no content.
export const START_ATTEMPT_KEY = 'riskfant_assessment_start_attempt_v1';

// These cells hold assessment bytes, so explicit data deletion includes them,
// while snapshot swaps and imports never copy or execute them as assessment
// content.
export const ASSESSMENT_RECOVERY_CONTROL_KEYS = new Set([
  // Emergency journal and its quarantine: unsaved cells, never
  // authoritative, removed by every data reset.
  'riskfant_assessment_emergency_journal_v1',
  'riskfant_assessment_emergency_journal_quarantine_v1',
  'riskfant_assessment_unsaved_marker_v1',
  // Quarantine cell of the IndexedDB working document (byte copies of
  // unreadable cells): never snapshot, exported or imported as
  // assessment content; removed with the document.
  'riskfant_assessment_quarantine_v1',
  START_ATTEMPT_KEY,
]);

// The storage authority marker is a storage-authority boundary, not
// assessment content or an expendable recovery journal. Reset, snapshot and
// import paths never remove it; the repository-aware reset records `erased`
// on it instead.
export const ASSESSMENT_STORAGE_AUTHORITY_KEY = 'riskfant_assessment_storage_authority_v1';
export const STORAGE_AUTHORITY_KEYS = new Set([ASSESSMENT_STORAGE_AUTHORITY_KEY]);

/**
 * Single source of truth for localStorage entries which never cross an
 * assessment snapshot boundary: global preferences, assessment-owned
 * metadata, recovery cells and the authority marker. Keeping the complete
 * deny-list here keeps capture, import and project reopen paths aligned.
 */
export const PROJECT_SNAPSHOT_EXCLUDED_KEYS = new Set([
  ...GLOBAL_UI_PREFERENCE_KEYS,
  ...PROJECT_BACKUP_METADATA_KEYS,
  ...BACKUP_REMINDER_SETTING_KEYS,
  ...ASSESSMENT_RECOVERY_CONTROL_KEYS,
  ...STORAGE_AUTHORITY_KEYS,
]);

/** Alias of PROJECT_SNAPSHOT_EXCLUDED_KEYS used by the storage inventory and portfolio. */
export const GLOBAL_NON_PROJECT_STORAGE_KEYS = new Set(PROJECT_SNAPSHOT_EXCLUDED_KEYS);

/** Assessment keys outside the `riskfant_` prefix. */
export const NON_PREFIX_ASSESSMENT_KEY_PATTERNS = Object.freeze([
  // GDPR state uses a dot namespace and therefore is not covered by /^riskfant_/.
  /^riskfant\.gdpr\./,
]);

/** Name read by portfolio/constants.js. */
export const NON_PREFIX_PROJECT_KEY_PATTERNS = NON_PREFIX_ASSESSMENT_KEY_PATTERNS;

/** Assessment-owned cells only, also for recovery readers. */
export function isAssessmentStorageKey(key) {
  if (typeof key !== 'string' || GLOBAL_NON_PROJECT_STORAGE_KEYS.has(key)) return false;
  if (/^riskfant_(?:[a-z0-9_]+_)?portfolio_/i.test(key)) return false;
  return /^riskfant_/i.test(key) || NON_PREFIX_ASSESSMENT_KEY_PATTERNS.some((pattern) => pattern.test(key));
}
