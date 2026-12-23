/**
 * @file core/storage-partition.js
 * @module core/storage-partition
 *
 * Storage partition of riskfant (dependency-free on purpose).
 *
 * Browsers isolate storage per origin, not per file or path. Every app that
 * runs on one origin (a website, or all `file://` copies on one machine)
 * would therefore see the same localStorage keys, the same IndexedDB
 * databases and the same single-writer lock. riskfant never shares browser
 * storage with another app: all its localStorage keys carry the partition
 * prefix, and its IndexedDB databases, Web Locks, BroadcastChannels and
 * leases carry the partition id in their names. Two tabs of riskfant keep the
 * single-writer guard. Data moves between apps only through an explicit
 * import (project file, backup).
 *
 * Only the shared language preference stays unprefixed.
 */

/** The partition id of riskfant's browser storage. */
export const RISKFANT_STORAGE_PARTITION_ID = 'partition-riskfant';
export const STORAGE_PARTITION_KEY_PREFIX = '__riskfant_storage_partition_v1:';

// Preferences shared by every app on an origin.
const SHARED_KEYS = new Set(['riskfant_language']);

/** Keys that follow the partition: the assessment, GDPR and autosave keys
 * including portfolio keys, never the shared preferences. */
export function isStoragePartitionScopedKey(value) {
  const key = String(value || '');
  if (!key || SHARED_KEYS.has(key)) return false;
  return key.startsWith('riskfant_') || key.startsWith('riskfant.gdpr.') || key.startsWith('rkfAutoSave');
}

const PARTITION_ID_PATTERN = /^partition-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const MAX_PARTITION_ID_LENGTH = 96;

export function isStoragePartitionId(value) {
  return (
    typeof value === 'string' &&
    value.length <= MAX_PARTITION_ID_LENGTH &&
    PARTITION_ID_PATTERN.test(value)
  );
}

export function storagePartitionKeyPrefix(partitionId) {
  return isStoragePartitionId(partitionId) ? `${STORAGE_PARTITION_KEY_PREFIX}${partitionId}:` : '';
}

/** IndexedDB database, Web Lock, BroadcastChannel and lease name of a
 * partition. */
export function storagePartitionName(baseName, partitionId) {
  return isStoragePartitionId(partitionId) ? `${baseName}:${partitionId}` : baseName;
}
