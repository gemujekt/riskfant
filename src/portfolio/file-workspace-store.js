/**
 * @file src/portfolio/file-workspace-store.js
 * @module portfolio/file-workspace-store
 *
 * Shared persistence for File System Access handles used by the local
 * working-file workflow. Keeping this small layer separate lets both the
 * workspace module and the assessment-package import dialog link imported
 * assessments to the selected file without creating module cycles.
 */

import { readSnapshotForMutation, updateProject } from './projects-store.js';

import { canonicalHash } from '../export/integrity.js';
import { createIndexedDbConnection, PersistenceError } from '../core/persistence/indexed-db.js';
import { RISKFANT_STORAGE_PARTITION_ID, storagePartitionName } from '../core/storage-partition.js';

// The database backs the working files (links and, for the encrypted working file, the
// private key as a JWK while continuous saving is active).
export const DB_NAME = 'riskfant_assessment_file_workspace_v1';
// The storage partition owns the links (src/core/storage-partition.js): a
// delete-all of another app on the same origin never removes them.
export const WORKSPACE_DATABASE_NAME = storagePartitionName(DB_NAME, RISKFANT_STORAGE_PARTITION_ID);
export const STORE_NAME = 'workspace_handles';
export const HANDLE_KIND = 'local-sync-file';
export const ENCRYPTED_HANDLE_KIND = 'local-encrypted-vault-file';

function upgradeWorkspaceDatabase(db) {
  if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
}

const connection = createIndexedDbConnection({
  name: WORKSPACE_DATABASE_NAME,
  version: 1,
  upgrade: upgradeWorkspaceDatabase,
});

function nowIso() {
  return new Date().toISOString();
}

export function isWorkspaceStorageAvailable() {
  try {
    return Boolean(globalThis.indexedDB);
  } catch {
    // Optional file links must never block the assessment storage.
    return false;
  }
}

export async function readWorkspaceHandle(projectId) {
  if (!projectId || !isWorkspaceStorageAvailable()) return null;
  return connection.transaction(STORE_NAME, 'readonly', (tx, result) => {
    const req = tx.objectStore(STORE_NAME).get(projectId);
    req.onsuccess = () => result(req.result || null);
  });
}

export async function putWorkspaceHandle(projectId, record) {
  if (!projectId || !isWorkspaceStorageAvailable()) return { ok: false, reason: 'unsupported' };
  await connection.transaction(STORE_NAME, 'readwrite', (tx) => {
    tx.objectStore(STORE_NAME).put(record, projectId);
  });
  return { ok: true };
}

// ── What the linked file holds ──────────────────────────────────────────────
// `record.states` keeps the last states of the file this browser wrote or read, newest last:
//   hash     checksum the file carries (readable in a vault without the key);
//   content  hash of the stored assessment the file corresponds to;
//   saves    how often each browser had written the file (`workingFile.saves` of the file), `by` is
//            the id of this one: a file that counts at least as many builds on this state;
//   lastModified, size  of the file, so that it need not be read again;
//   taking   the assessment was about to take this state over: it counts only if it arrived.
// A link of version 1.0.1 has no states.

/** Checksum and time a package or vault file carries; empty for anything else. */
export function workingFileStamp(parsed) {
  const record = parsed?.records?.[0];
  return {
    hash: String((record ? record.payloadIntegrity : parsed?.integrity)?.canonicalHash || ''),
    exportedAt: String((record || parsed)?.exportedAt || ''),
  };
}

/** Hash of the stored assessment, independent of the order of its fields; '' when it is unreadable. */
export async function storedContentHash(projectId, cells = {}) {
  const read = readSnapshotForMutation(projectId);
  if (!read.ok) return '';
  const parsed = Object.entries({ ...read.snapshot, ...cells }).map(([key, value]) => {
    try {
      return [key, JSON.parse(value)];
    } catch {
      return [key, value];
    }
  });
  return canonicalHash(Object.fromEntries(parsed));
}

/** Set the file states of an existing link. A link removed in the meantime is not created again. */
export async function putWorkspaceFileStates(projectId, states) {
  await connection.transaction(STORE_NAME, 'readwrite', (tx) => {
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(projectId);
    req.onsuccess = () => {
      if (req.result) store.put({ ...req.result, states }, projectId);
    };
  });
}

export async function deleteWorkspaceHandle(projectId) {
  if (!projectId || !isWorkspaceStorageAvailable()) return { ok: false, reason: 'unsupported' };
  await connection.transaction(STORE_NAME, 'readwrite', (tx) => {
    tx.objectStore(STORE_NAME).delete(projectId);
  });
  return { ok: true };
}

/**
 * Every stored working-file link as `{ projectId, record }` (key order). The
 * store key is authoritative for the project id; a record without a
 * `projectId` field is listed under its key.
 * @returns {Promise<Array<{ projectId: string, record: object }>>}
 */
export async function listWorkspaceHandles() {
  if (!isWorkspaceStorageAvailable()) return [];
  return connection.transaction(STORE_NAME, 'readonly', (tx, result) => {
    const store = tx.objectStore(STORE_NAME);
    const keysRequest = store.getAllKeys();
    const valuesRequest = store.getAll();
    let keys = null;
    let values = null;
    const settle = () => {
      if (!keys || !values) return;
      result(keys.map((key, index) => ({ projectId: String(key), record: values[index] || null })));
    };
    keysRequest.onsuccess = () => {
      keys = Array.isArray(keysRequest.result) ? keysRequest.result : [];
      settle();
    };
    valuesRequest.onsuccess = () => {
      values = Array.isArray(valuesRequest.result) ? valuesRequest.result : [];
      settle();
    };
  });
}

/**
 * Links whose stored handle points at the same file as `handle`
 * (FileSystemHandle.isSameEntry). Handles that cannot be compared are skipped;
 * a comparison never requests a permission. Read failures of the store
 * propagate to the caller.
 * @param {FileSystemFileHandle} handle
 * @returns {Promise<Array<{ projectId: string, record: object }>>}
 */
export async function findWorkspaceHandlesForEntry(handle) {
  if (!handle || !isWorkspaceStorageAvailable()) return [];
  const entries = await listWorkspaceHandles();
  const matches = [];
  for (const entry of entries) {
    const stored = entry.record?.handle;
    if (!stored || typeof stored.isSameEntry !== 'function') continue;
    try {
      if ((await stored.isSameEntry(handle)) === true) matches.push(entry);
    } catch {
      // A handle of a removed file or another origin is simply not a match.
    }
  }
  return matches;
}

function countWorkspaceHandles(target) {
  return target.transaction(STORE_NAME, 'readonly', (tx, result) => {
    const req = tx.objectStore(STORE_NAME).count();
    req.onsuccess = () => result(req.result);
  });
}

function clearWorkspaceHandles(target) {
  return target.transaction(STORE_NAME, 'readwrite', (tx, result) => {
    const store = tx.objectStore(STORE_NAME);
    const count = store.count();
    count.onsuccess = () => {
      result(count.result);
      store.clear();
    };
  });
}

/**
 * Removes every stored working-file link, including a private key kept for
 * continuous saving of an encrypted working file, and verifies the removal
 * by reading the store back in a separate transaction (deletion console,
 * Art. 17 GDPR). The files on disk are not touched.
 *
 * A database that does not exist is not created just to be cleared: when the
 * browser can enumerate databases and this one is absent, the result is a
 * verified absence. Without enumeration the shared connection is used, which
 * may create the empty database.
 *
 * @returns {Promise<{ ok: boolean, cleared: number, remaining: number,
 *   absent?: boolean, reason?: string, error?: unknown }>}
 */
export async function purgeWorkspaceHandles() {
  if (!isWorkspaceStorageAvailable()) return { ok: true, cleared: 0, remaining: 0, absent: true };
  let target = createIndexedDbConnection({
    name: WORKSPACE_DATABASE_NAME,
    version: 1,
    upgrade: upgradeWorkspaceDatabase,
    allowUpgrade: false,
  });
  const probe = target;
  try {
    let cleared;
    try {
      cleared = await clearWorkspaceHandles(target);
    } catch (error) {
      if (error?.reason === 'database-missing')
        return { ok: true, cleared: 0, remaining: 0, absent: true };
      if (error?.reason !== 'database-enumeration-unsupported') throw error;
      target = connection;
      cleared = await clearWorkspaceHandles(target);
    }
    const remaining = await countWorkspaceHandles(target);
    return remaining === 0
      ? { ok: true, cleared: cleared || 0, remaining: 0 }
      : { ok: false, cleared: cleared || 0, remaining, reason: 'workspace-handles-not-cleared' };
  } catch (error) {
    return {
      ok: false,
      cleared: 0,
      remaining: -1,
      reason: error?.reason || 'workspace-handles-purge-failed',
      error,
    };
  } finally {
    probe?.close();
  }
}

/**
 * Number of stored working-file links (deletion console inventory).
 * Never creates the database: an absent database counts 0. Never throws;
 * `null` when the count cannot be read.
 * @returns {Promise<number|null>}
 */
export async function countStoredWorkspaceHandles() {
  if (!isWorkspaceStorageAvailable()) return 0;
  const probe = createIndexedDbConnection({
    name: WORKSPACE_DATABASE_NAME,
    version: 1,
    upgrade: upgradeWorkspaceDatabase,
    allowUpgrade: false,
  });
  try {
    try {
      return Number(await countWorkspaceHandles(probe)) || 0;
    } catch (error) {
      if (error?.reason === 'database-missing') return 0;
      if (error?.reason !== 'database-enumeration-unsupported') throw error;
      return Number(await countWorkspaceHandles(connection)) || 0;
    }
  } catch {
    return null;
  } finally {
    probe?.close();
  }
}

export async function rememberWorkspaceHandle(projectId, handle, options = {}) {
  const kind = options.kind || HANDLE_KIND;
  const record = {
    kind,
    projectId,
    handle,
    fileName: handle?.name || '',
    privateKey: options.privateKey || null,
    privateKeyFileName: options.privateKeyFileName || '',
    linkedAt: nowIso(),
    ...(options.state ? { states: [options.state] } : {}),
  };
  const stored = await putWorkspaceHandle(projectId, record);
  if (!stored.ok) throw new PersistenceError(stored.reason || 'workspace-handle-write-failed');
  let linked = updateProject(projectId, {
    workspaceFileName: record.fileName,
    workspaceLinkedAt: record.linkedAt,
    workspaceMode: kind,
    workspaceProtection: kind === ENCRYPTED_HANDLE_KIND ? 'encrypted-vault' : 'open-json',
  });
  // The registry commit is confirmed asynchronously.
  if (typeof linked?.then === 'function') linked = await linked;
  if (!linked) {
    // Keep a successfully persisted decrypt/file handle recoverable. Do not
    // pretend the separate project metadata write also committed.
    const error = new PersistenceError('workspace-link-metadata-failed');
    error.handlePreserved = true;
    throw error;
  }
  return record;
}
