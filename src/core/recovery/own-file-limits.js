/** Reading limits for files this application writes itself: backups, packages, project files.
 * Whatever could be stored must be readable again, so these limits follow the size of a stored
 * assessment (persistence/repository-format.js). RECOVERY_LIMITS stays the bound of the small
 * records inside them.
 */
import { RECOVERY_ARCHIVE_LIMITS, RECOVERY_LIMITS } from './validation.js';
import { REPOSITORY_DOCUMENT_LIMITS } from '../persistence/repository-format.js';
import { MODULE_STATE_JSON_TOTAL_MAX_BYTES } from '../module-state-json-size-policy.js';

// A restored snapshot is stored together with the name of its assessment.
const DOCUMENT_ENVELOPE_BYTES = 64 * 1024;
const SNAPSHOT_BYTES = REPOSITORY_DOCUMENT_LIMITS.fileBytes - DOCUMENT_ENVELOPE_BYTES;

export const OWN_FILE_LIMITS = Object.freeze({
  ...RECOVERY_LIMITS,
  // Same limit as the package import of the portfolio.
  fileBytes: MODULE_STATE_JSON_TOTAL_MAX_BYTES,
  snapshotBytes: SNAPSHOT_BYTES,
  cellBytes: SNAPSHOT_BYTES,
  nodes: RECOVERY_ARCHIVE_LIMITS.nodes,
});
