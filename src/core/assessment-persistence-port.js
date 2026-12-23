/**
 * @file core/assessment-persistence-port.js
 * @module core/assessment-persistence-port
 *
 * Narrow persistence port for the assessment autosave slot
 * (AUTOSAVE_KEY). Modules should depend on this boundary instead of owning the storage
 * key or writing localStorage directly. Every call delegates to the
 * assessment store and never to its adapter: reads go through the working
 * document, writes through the store's synchronous write surface, which a
 * cache-mode store refuses with `sync-write-unsupported` instead of breaking
 * read-your-writes. Signatures stay synchronous.
 *
 * Verification: `writeStorageItem`, `removeStorageItem` and the autosave blob
 * writers are UNVERIFIED. `true` only means that the Web Storage call did not
 * throw; there is no read-back, so a custom host or a browser fault can still
 * leave a different value. A caller that needs proof (a cross-cell
 * transaction, a rollback) uses `restoreStorageItemExact` (exact read-back) or
 * `commitWorkingDocument` (read-back per cell).
 */

import { AUTOSAVE_KEY } from '../contracts.js';
import { stampAssessmentStateReaderEnvelope } from './combined-assessment-contract.js';
import {
  captureWorkingCell,
  readWorkingCell,
  removeWorkingCell,
  restoreWorkingCell,
  writeWorkingCell,
} from './persistence/assessment-store.js';

export const ASSESSMENT_AUTOSAVE_KEY = AUTOSAVE_KEY;

export function readStorageItem(key) {
  return readWorkingCell(key);
}

/**
 * Capture one storage cell without collapsing a read failure into "missing".
 * Transactional callers need that distinction before they mutate another cell:
 * a baseline that could not be read can never be rolled back safely.
 */
export function captureStorageItemExact(key) {
  return captureWorkingCell(key);
}

export function writeStorageItem(
  key,
  value,
  { warnPrefix = '[RKF] Storage write failed:', onError = null } = {},
) {
  return writeWorkingCell(key, value, { warnPrefix, onError });
}

/**
 * Restore one captured cell and verify the exact raw readback. Web Storage
 * writes are atomic, but a successful API call alone is not enough for a
 * cross-cell transaction: custom storage hosts and browser faults can still
 * produce a mismatching value.
 */
export function restoreStorageItemExact(
  key,
  raw,
  { warnPrefix = '[RKF] Storage rollback failed:', onError = null } = {},
) {
  return restoreWorkingCell(key, raw, { warnPrefix, onError });
}

/** Unverified removal (see file header); `false` when the call failed. */
export function removeStorageItem(key) {
  return removeWorkingCell(key);
}

export function readAssessmentAutosaveBlob() {
  const raw = readStorageItem(ASSESSMENT_AUTOSAVE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Raw autosave cell of a blob. Every assessment cell written by this
 * build carries the Combined 2.0 reader requirements (defence in depth for
 * read-modify-write callers). Shared by the synchronous writer below and the
 * document commits.
 */
export function encodeAssessmentAutosaveBlob(blob) {
  return JSON.stringify(stampAssessmentStateReaderEnvelope(blob || {}));
}

export function writeAssessmentAutosaveBlob(blob, options = {}) {
  return writeStorageItem(
    ASSESSMENT_AUTOSAVE_KEY,
    encodeAssessmentAutosaveBlob(blob),
    options,
  );
}

export function removeAssessmentAutosaveBlob() {
  return removeStorageItem(ASSESSMENT_AUTOSAVE_KEY);
}
