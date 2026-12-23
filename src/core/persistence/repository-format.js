/** Content format of one repository scope, stored as meta[scope, 'format'].
 * The database version stays 1; new content rules raise `version`. A newer
 * writer declares with `minReaderVersion` whether this reader may still read
 * (never write) its data. A missing record is format 1 (first writer).
 */
import { parseRecoveryJson, RECOVERY_LIMITS } from '../recovery/validation.js';

export const REPOSITORY_FORMAT_VERSION = 1;
export const REPOSITORY_MIN_READER_VERSION = 1;

// One document per assessment id; these ids hold portfolio-wide state with
// their own validators and never appear as assessments or rescue candidates.
export const RESERVED_DOCUMENT_IDS = Object.freeze([
  '__registry__',
  '__systems__',
  '__control-library__',
]);

// The repository has its own document bound, separate from import and
// recovery file limits.
export const REPOSITORY_DOCUMENT_LIMITS = Object.freeze({
  ...RECOVERY_LIMITS,
  fileBytes: 24 * 1024 * 1024,
});

/** Bounded, detached copy of one repository document ({snapshot, metadata}). */
export function parseRepositoryDocument(value, { envelopeBytes = 0, extraDepth = 0 } = {}) {
  return parseRecoveryJson(value, {
    maxBytes: REPOSITORY_DOCUMENT_LIMITS.fileBytes + envelopeBytes,
    limits: {
      ...REPOSITORY_DOCUMENT_LIMITS,
      depth: REPOSITORY_DOCUMENT_LIMITS.depth + extraDepth,
      nodes: REPOSITORY_DOCUMENT_LIMITS.nodes + (extraDepth ? 8 : 0),
    },
  });
}

export function isReservedDocumentId(id) {
  return typeof id === 'string' && /^__[a-z0-9-]*__$/u.test(id);
}

export function validRepositoryFormat(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Number.isSafeInteger(value.version) &&
    value.version >= 1 &&
    Number.isSafeInteger(value.minReaderVersion) &&
    value.minReaderVersion >= 1 &&
    value.minReaderVersion <= value.version
  );
}

export function formatReadable(value) {
  if (value === undefined || value === null) return true;
  return validRepositoryFormat(value) && value.minReaderVersion <= REPOSITORY_FORMAT_VERSION;
}

export function formatWritable(value) {
  if (value === undefined || value === null) return true;
  return validRepositoryFormat(value) && value.version <= REPOSITORY_FORMAT_VERSION;
}

export function currentRepositoryFormat() {
  return { version: REPOSITORY_FORMAT_VERSION, minReaderVersion: REPOSITORY_MIN_READER_VERSION };
}
