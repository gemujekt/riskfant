/**
 * Same-origin storage view of a build-time storage partition (core/storage-partition.js).
 *
 * Every build maps its keys to the physical namespace `__riskfant_storage_partition_v1:<id>:`, so two
 * builds on one origin never read or overwrite each other's data. A partition also owns its
 * portfolio keys. Shared preferences (language, theme) stay unprefixed.
 */

import {
  isStoragePartitionId,
  isStoragePartitionScopedKey,
  STORAGE_PARTITION_KEY_PREFIX,
  storagePartitionKeyPrefix,
} from './storage-partition.js';

/** A storage partition id; '' for the shared, unprefixed storage. */
export function normalizeStorageNamespaceId(value) {
  const profileId = String(value || '')
    .trim()
    .toLowerCase();
  return isStoragePartitionId(profileId) ? profileId : '';
}

/** Keys that follow the namespace. Without a partition the portfolio keys stay unscoped. */
export function isNamespaceScopedKey(value, profileId = '') {
  const key = String(value || '');
  if (!isStoragePartitionId(profileId) && /^riskfant_(?:[a-z0-9_]+_)?portfolio_/iu.test(key)) {
    return false;
  }
  return isStoragePartitionScopedKey(key);
}

function namespacePrefix(profileId) {
  return storagePartitionKeyPrefix(profileId);
}

/** Namespace of a prefixed physical key, or null for an unprefixed key. */
function prefixedPhysicalEntry(physicalKey) {
  if (physicalKey.startsWith(STORAGE_PARTITION_KEY_PREFIX)) {
    const rest = physicalKey.slice(STORAGE_PARTITION_KEY_PREFIX.length);
    const separator = rest.indexOf(':');
    const profileId = separator > 0 ? rest.slice(0, separator) : '';
    return {
      profileId: isStoragePartitionId(profileId) ? profileId : '',
      logicalKey: separator > 0 ? rest.slice(separator + 1) : '',
    };
  }
  return null;
}

export function physicalStorageKey(profileId, logicalKey) {
  const normalizedProfile = normalizeStorageNamespaceId(profileId);
  const key = String(logicalKey || '');
  const prefix = namespacePrefix(normalizedProfile);
  if (prefix && isNamespaceScopedKey(key, normalizedProfile)) return prefix + key;
  return key;
}

/**
 * Convert a physical localStorage key into the active profile's logical view.
 * `null` means the key belongs to another namespace and must stay invisible
 * to enumeration, export and delete-all code.
 */
export function logicalStorageKey(profileId, physicalKey) {
  const normalizedProfile = normalizeStorageNamespaceId(profileId);
  const key = String(physicalKey || '');
  if (!normalizedProfile) return key;

  const prefixed = prefixedPhysicalEntry(key);
  if (prefixed) {
    return prefixed.profileId === normalizedProfile &&
      isNamespaceScopedKey(prefixed.logicalKey, normalizedProfile)
      ? prefixed.logicalKey
      : null;
  }
  if (namespacePrefix(normalizedProfile) && isNamespaceScopedKey(key, normalizedProfile)) {
    return null;
  }
  return key;
}

export function physicalNamespaceEntry(physicalKey) {
  const key = String(physicalKey || '');
  const prefixed = prefixedPhysicalEntry(key);
  if (prefixed) {
    return prefixed.profileId && isNamespaceScopedKey(prefixed.logicalKey, prefixed.profileId)
      ? {
          profileId: prefixed.profileId,
          logicalKey: prefixed.logicalKey,
          physicalKey: key,
        }
      : null;
  }
  return isNamespaceScopedKey(key)
    ? {
        profileId: '',
        logicalKey: key,
        physicalKey: key,
      }
    : null;
}

export function storageNamespaceReceipt(profileId) {
  const normalizedProfile = normalizeStorageNamespaceId(profileId);
  return Object.freeze({
    ok: true,
    active: Boolean(normalizedProfile),
    profileId: normalizedProfile,
    schemaVersion: 1,
    strategy: normalizedProfile ? 'namespaced-partition-keys' : 'not-applicable',
  });
}
