/**
 * @file src/portfolio/storage-registry.js
 * @module portfolio/storage-registry
 *
 * Complete, offline "delete all local data" registry (Art. 25/32 GDPR
 * shared-device measure). It covers:
 *   - the IndexedDB repository scope of the portfolio (the storage authority),
 *   - every riskfant localStorage cell, categorised (assessment, backups,
 *     settings, authority marker), profile storage included,
 *   - the stored working-file links.
 *
 * The raw export before a deletion covers exactly what the deletion removes.
 * The authority marker is never removed; the reset records `erased` on it.
 */

import {
  GLOBAL_NON_PROJECT_STORAGE_KEYS,
  PROJECT_BACKUP_METADATA_KEYS,
  BACKUP_REMINDER_SETTING_KEYS,
  ASSESSMENT_RECOVERY_CONTROL_KEYS,
  STORAGE_AUTHORITY_KEYS,
  isAssessmentStorageKey,
} from '../core/storage-key-policy.js';
import { createTraceMatcher } from '../core/persistence/repository-trace-scan.js';

// Loaded on demand, only when a registry operation needs the repository.
async function portfolioRepositoryAdmin() {
  return import('./portfolio-repository-store.js');
}

// Working-file links (and, for the encrypted working file, the private key as
// a JWK) live in a separate IndexedDB database. The full deletion removes
// them as well and reads the store back.
async function workingFileLinkStore() {
  return import('./file-workspace-store.js');
}

/**
 * Removes every working-file link and verifies it by reading back. Never
 * throws; `{ ok, cleared, remaining, reason? }`.
 */
async function purgeWorkingFileLinks() {
  try {
    const store = await workingFileLinkStore();
    return await store.purgeWorkspaceHandles();
  } catch (error) {
    return {
      ok: false,
      cleared: 0,
      remaining: -1,
      reason: 'workspace-handles-purge-failed',
      error,
    };
  }
}

const PORTFOLIO_STORAGE_KEY_PATTERN = /^riskfant_(?:[a-z0-9_]+_)?portfolio_/i;

function isPortfolioStorageKey(key) {
  return typeof key === 'string' && PORTFOLIO_STORAGE_KEY_PATTERN.test(key);
}

export const STORAGE_CATEGORY = Object.freeze({
  ASSESSMENT: 'assessment', // portfolio cells and project-owned assessment cells
  BACKUPS: 'backups', // backup traces and assessment-owned recovery/backup metadata
  // No key maps here; the deletion console and the storage inventory still
  // render a row for this category.
  TRANSIENT: 'transient',
  SETTINGS: 'settings', // UI preferences (language)
  AUTHORITY: 'authority', // the storage authority marker; only the repository-aware reset handles it
});

// `..._portfolio_project_<id>_snapshot` is not listed: that key is the
// primary storage of a project's assessment state, not a backup copy.
const BACKUP_KEY_PATTERNS = [/^riskfant\.gdpr\.v1\.backup/i];

function isBackupKey(key) {
  return PROJECT_BACKUP_METADATA_KEYS.has(key) || BACKUP_KEY_PATTERNS.some((re) => re.test(key));
}

function categorizeLocalStorageKey(key) {
  if (STORAGE_AUTHORITY_KEYS.has(key)) return STORAGE_CATEGORY.AUTHORITY;
  // These cells are snapshot-global to prevent cross-project copying, but
  // remain assessment-owned metadata and therefore belong to every data reset.
  // The backup reminder state follows the same reset rule.
  if (
    PROJECT_BACKUP_METADATA_KEYS.has(key) ||
    BACKUP_REMINDER_SETTING_KEYS.has(key) ||
    ASSESSMENT_RECOVERY_CONTROL_KEYS.has(key)
  ) {
    return STORAGE_CATEGORY.BACKUPS;
  }
  if (GLOBAL_NON_PROJECT_STORAGE_KEYS.has(key)) {
    return STORAGE_CATEGORY.SETTINGS;
  }
  if (isPortfolioStorageKey(key) || isAssessmentStorageKey(key)) {
    return isBackupKey(key) ? STORAGE_CATEGORY.BACKUPS : STORAGE_CATEGORY.ASSESSMENT;
  }
  return null; // not a riskfant key - never touched.
}

function storageNamespaceAdmin() {
  const admin = globalThis.__RKF_STORAGE_NAMESPACE_ADMIN__;
  return admin?.active === true &&
    typeof admin.physicalKey === 'function' &&
    typeof admin.listProfileEntries === 'function' &&
    typeof admin.getPhysicalItem === 'function' &&
    typeof admin.removePhysicalItem === 'function'
    ? admin
    : null;
}

function storageEntryIdentity(entry) {
  return `${entry?.storage || 'local'}:${entry?.physicalKey || entry?.key || ''}`;
}

/** Raw stored string of one listKnownStorageEntries() entry (profile-aware). */
function readStorageEntry(entry) {
  if (entry.storage === 'session') return sessionStorage.getItem(entry.key);
  const admin = storageNamespaceAdmin();
  return entry.physicalKey && admin
    ? admin.getPhysicalItem(entry.physicalKey)
    : localStorage.getItem(entry.key);
}

function removeStorageEntry(entry) {
  if (entry.storage === 'session') return sessionStorage.removeItem(entry.key);
  const admin = storageNamespaceAdmin();
  return entry.physicalKey && admin
    ? admin.removePhysicalItem(entry.physicalKey)
    : localStorage.removeItem(entry.key);
}

/**
 * Runtime check after a confirmed project delete: every localStorage cell
 * this registry manages in the categories ASSESSMENT and BACKUPS (profile
 * storage included) is searched for the id, name and tags of the deleted
 * project, raw and escaped (repository-trace-scan.js). Not scanned: the
 * authority marker (identities and digests, no project content), SETTINGS
 * and sessionStorage. The emergency journal key is categorised as BACKUPS so
 * this check covers it. `exclude`: name and tag values a surviving project
 * holds exactly (they are its data); `mask`: names and tags of the surviving
 * projects (repository-trace-scan.js), applied only to cells that hold
 * survivor data: the project list cell and the snapshot cells of the
 * projects in `maskDocuments`; any other cell is matched without it. Reads
 * only, inside the user-confirmed delete.
 * `{ ok, clean, traces: [{ key, category, kinds }] }`.
 */
export function scanKnownStorageForProjectTraces({
  id,
  name = '',
  tags = [],
  exclude = [],
  mask = [],
  maskDocuments = [],
} = {}) {
  let matcher;
  try {
    const skip = new Set(Array.isArray(exclude) ? exclude : []);
    matcher = createTraceMatcher({
      id,
      name: skip.has(name) ? '' : name,
      tags: (Array.isArray(tags) ? tags : []).filter((tag) => !skip.has(tag)),
      // Same rule as the repository scan: a surviving project's name or tag
      // that contains the term (e.g. 'X (Kopie)') is no trace of the deleted
      // project.
      mask,
    });
  } catch {
    return { ok: false, reason: 'trace-scan-contract-required' };
  }
  const survivors = (Array.isArray(maskDocuments) ? maskDocuments : []).filter(
    (survivor) => typeof survivor === 'string' && survivor && survivor !== id,
  );
  const survivorData = (key) =>
    typeof key === 'string' &&
    (/portfolio_projects$/u.test(key) ||
      survivors.some((survivor) => key.endsWith(`portfolio_project_${survivor}_snapshot`)));
  try {
    const traces = [];
    for (const entry of listKnownStorageEntries()) {
      if (entry.storage !== 'local') continue;
      if (![STORAGE_CATEGORY.ASSESSMENT, STORAGE_CATEGORY.BACKUPS].includes(entry.category))
        continue;
      const found = matcher.match([entry.key], readStorageEntry(entry), {
        mask: survivorData(entry.key),
      });
      if (found.length)
        traces.push({
          key: entry.key,
          category: entry.category,
          kinds: [...new Set(found.map((index) => matcher.terms[index].kind))],
        });
    }
    return { ok: true, clean: traces.length === 0, traces };
  } catch (error) {
    return { ok: false, reason: 'local-storage-scan-failed', error };
  }
}

/** Remainder of a reset whose marker step is not settled yet. */
export const RESET_MARKER_SYNC_DIGEST = 'marker-sync-digest';

/**
 * Records the user-confirmed purge on the external marker (never removed):
 * state `erased`, identity of the rewritten manifest; then the manifest drops
 * its pending marker synchronisation. A failed confirmation leaves the
 * previous identity (whole-source digests, no content) in the manifest until
 * the next boot finishes it.
 */
async function markRepositoryErased(migration) {
  let marked;
  try {
    const authority = await import('../core/persistence/storage-authority.js');
    marked = authority.markOfflineStorageErased({
      scope: (await portfolioRepositoryAdmin()).portfolioRepositoryScope(),
      manifest: migration || null,
    });
    if (marked.ok && migration) {
      const confirmed = await ((await portfolioRepositoryAdmin()).confirmPortfolioMigrationMarker(migration));
      marked = { ...marked, markerConfirmed: confirmed?.ok === true };
    }
  } catch (error) {
    marked = { ok: false, reason: 'storage-authority-mark-failed', error };
  }
  return marked;
}

/**
 * True when a marker identity (readOfflineStorageMarkerIdentity) is in state
 * `indexeddb` or `erased` and names `previous` the way the startup guard and
 * the repository check it: migrationId, sourceDigest and, when `previous`
 * records them, manifestDigest and count.
 */
function markerIdentityNames(identity, previous) {
  return Boolean(
    identity &&
    previous &&
    typeof previous.migrationId === 'string' &&
    ['indexeddb', 'erased'].includes(identity.state) &&
    identity.migrationId === previous.migrationId &&
    identity.sourceDigest === previous.sourceDigest &&
    (previous.manifestDigest === undefined ||
      identity.manifestDigest === previous.manifestDigest) &&
    (previous.count === undefined || identity.count === previous.count),
  );
}

/**
 * After a failed marker write of the reset: true when the external marker
 * still names the identity the purged manifest keeps in `markerSync`
 * (`migration.previous`), so the startup guard accepts it, compared like the
 * guard (markerIdentityNames). Reads only.
 */
async function markerStillAccepted(migration) {
  const previous = migration?.previous;
  if (!previous || typeof previous.migrationId !== 'string') return false;
  try {
    const authority = await import('../core/persistence/storage-authority.js');
    const identity = authority.readOfflineStorageMarkerIdentity({
      scope: (await portfolioRepositoryAdmin()).portfolioRepositoryScope(),
    });
    return markerIdentityNames(identity, previous);
  } catch {
    return false;
  }
}

/**
 * Scans localStorage (profile storage included) and returns every known
 * riskfant entry with its category, without deleting anything. Used to
 * render the data-inventory panel and to decide whether the "delete" UI has
 * anything to offer.
 *
 * @returns {{ key: string, category: string, storage: 'local'|'session' }[]}
 */
export function listKnownStorageEntries() {
  const entries = [];
  const physicalIds = new Set();
  if (typeof localStorage !== 'undefined') {
    const admin = storageNamespaceAdmin();
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      const category = categorizeLocalStorageKey(key);
      if (category) {
        const physicalKey = admin?.physicalKey(key) || key;
        entries.push({
          key,
          category,
          storage: 'local',
          ...(admin ? { physicalKey, profileId: admin.profileId } : {}),
        });
        physicalIds.add(`local:${physicalKey}`);
      }
    }
    for (const entry of admin?.listProfileEntries() || []) {
      const category = categorizeLocalStorageKey(entry.logicalKey);
      const physicalId = `local:${entry.physicalKey}`;
      if (!category || physicalIds.has(physicalId)) continue;
      entries.push({
        key: entry.logicalKey,
        category,
        storage: 'local',
        physicalKey: entry.physicalKey,
        profileId: entry.profileId,
      });
      physicalIds.add(physicalId);
    }
  }
  return entries;
}

/**
 * Summarises `listKnownStorageEntries()` into per-category counts, for a
 * compact "N assessments, M backups, K settings" panel readout.
 * @returns {Record<string, number>}
 */
export function summarizeKnownStorageEntries() {
  const summary = {
    [STORAGE_CATEGORY.ASSESSMENT]: 0,
    [STORAGE_CATEGORY.BACKUPS]: 0,
    [STORAGE_CATEGORY.TRANSIENT]: 0,
    [STORAGE_CATEGORY.SETTINGS]: 0,
  };
  for (const entry of listKnownStorageEntries())
    summary[entry.category] = (summary[entry.category] || 0) + 1;
  return summary;
}

/** True when the deletion inventory has entries outside Web Storage. */
export const REPOSITORY_INVENTORY_AVAILABLE = true;

/**
 * Entries of this browser profile that the Web Storage count does not see
 * (deletion console inventory): assessments in the IndexedDB repository of
 * this portfolio scope and stored working-file links (which may hold the
 * private key of an encrypted working file). Both are deleted by the
 * console, so the inventory shows them. Never throws; a count that cannot be
 * read is `null`.
 * @returns {Promise<{ repositoryAssessments: number|null, workingFileLinks: number|null }>}
 */
export async function summarizeRepositoryStorageEntries() {
  const result = { repositoryAssessments: null, workingFileLinks: null };
  try {
    const admin = await portfolioRepositoryAdmin();
    result.repositoryAssessments = admin.repositoryProjects().length;
  } catch {
    result.repositoryAssessments = null;
  }
  try {
    const store = await workingFileLinkStore();
    result.workingFileLinks = await store.countStoredWorkspaceHandles();
  } catch {
    result.workingFileLinks = null;
  }
  return result;
}

/**
 * Exports everything `clearKnownStorageDataSafely()` deletes as one JSON
 * document, for the "export before you delete" safety step: the confirmed
 * repository documents (storage `indexeddb`) and every entry
 * `listKnownStorageEntries()` finds. Both lists come from the same readers
 * the deletion uses, so the export cannot drift from the deletion.
 *
 * This low-level raw storage dump is separate from the portable project-file
 * contract.
 *
 * @returns {Promise<string>} JSON string:
 *   { exportedAt, storageAuthority: 'indexeddb', emergencyExport?, emergencyReason?,
 *     unreadableDocuments?, entries: [{ key, category, storage, profileId?, value }] }
 */
export async function exportKnownStorageData() {
  let emergency = null;
  let unreadableDocuments = [];
  // Flush the autosave chain, then wait for every pending commit; only then
  // read the confirmed documents. A failed barrier still exports the
  // confirmed state, marked as an emergency export.
  const settled = await settleRepositoryForExport();
  if (!settled.ok) emergency = settled.reason;
  // Unreadable heads are read again; what still cannot be read leaves as raw
  // records and makes this an emergency export.
  const exported = await (
    await portfolioRepositoryAdmin()
  ).exportPortfolioRepositoryDocumentsVerified();
  if (exported.incomplete.length) {
    emergency = emergency || 'repository-documents-unreadable';
    unreadableDocuments = exported.incomplete;
  }
  const entries = listKnownStorageEntries().map((entry) => {
    const { key, category, storage, profileId } = entry;
    const raw = readStorageEntry(entry);
    let value = raw;
    try {
      value = JSON.parse(raw);
    } catch {
      /* keep as raw string */
    }
    return { key, category, storage, ...(profileId ? { profileId } : {}), value };
  });
  if (exported.entries.length) entries.push(...exported.entries);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      storageAuthority: 'indexeddb',
      ...(emergency
        ? {
            emergencyExport: true,
            emergencyReason: emergency,
            ...(unreadableDocuments.length ? { unreadableDocuments } : {}),
          }
        : {}),
      entries,
    },
    null,
    2,
  );
}

/**
 * Export barrier of the raw export and of the full backup before a deletion:
 * flush the autosave chain, then wait for the portfolio queue and the
 * working-document commits. `{ ok, reason? }`.
 */
export async function settleRepositoryForExport() {
  let flushed;
  try {
    const { flushAnalysisStateNow } = await import('../core/analysis-flush-registry.js');
    flushed = await flushAnalysisStateNow('export-before-deletion');
  } catch (error) {
    flushed = { ok: false, reason: 'autosave-flush-failed', error };
  }
  const settled = await ((await portfolioRepositoryAdmin()).settlePortfolioRepositoryForExport());
  if (!flushed?.ok) return { ok: false, reason: flushed?.reason || 'autosave-flush-failed' };
  return settled;
}

/** True when a raw export string is a marked emergency export. */
export function isEmergencyStorageExport(json) {
  if (typeof json !== 'string') return false;
  try {
    return JSON.parse(json)?.emergencyExport === true;
  } catch {
    return false;
  }
}

/**
 * Deletes known riskfant data from localStorage. Assessment data and backups
 * are always included (there is no partial "delete some backups" mode: a
 * backup left behind after the user asked to delete everything would defeat
 * the deletion); settings (language) are deleted only if `includeSettings`
 * is true, since a shared-device handoff may still want the next user to
 * keep the chosen UI language.
 *
 * The authority marker is never a target. While it exists, the call refuses
 * (`storage-authority-reset-adapter-required`) unless `repositoryPurged`
 * states that the repository-aware reset has purged the repository first.
 *
 * @param {{ includeSettings?: boolean, repositoryPurged?: boolean }} [options]
 * @returns {{
 *   ok: boolean,
 *   targetedCount: number,
 *   deletedCount: number,
 *   deletedKeys: string[],
 *   remainingKeys: string[],
 *   remainingEntries: {key:string,category:string,storage:'local'|'session'}[],
 *   removalErrors: {key:string,storage:'local'|'session',error:unknown}[],
 *   verificationErrors: {key:string,storage:'local'|'session',error:unknown}[],
 *   reason?: string
 * }}
 */
export function clearKnownStorageData(options = {}) {
  const includeSettings = options.includeSettings === true;
  // Only the repository-aware reset below (after its purge) may clear the
  // cells next to a marker; the marker itself is never a target.
  const repositoryPurged = options.repositoryPurged === true;
  let targets = [];
  try {
    const entries = listKnownStorageEntries();
    const authorities = entries.filter((entry) => entry.category === STORAGE_CATEGORY.AUTHORITY);
    if (authorities.length && !repositoryPurged)
      return {
        ok: false,
        reason: 'storage-authority-reset-adapter-required',
        targetedCount: 0,
        deletedCount: 0,
        deletedKeys: [],
        remainingKeys: authorities.map((entry) => entry.key),
        remainingEntries: authorities,
        removalErrors: [],
        verificationErrors: [],
      };
    targets = entries.filter(
      (entry) =>
        (includeSettings || entry.category !== STORAGE_CATEGORY.SETTINGS) &&
        (!repositoryPurged || entry.category !== STORAGE_CATEGORY.AUTHORITY),
    );
  } catch (error) {
    return {
      ok: false,
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [{ key: '', storage: 'local', error }],
      reason: 'deletion-target-enumeration-failed',
    };
  }

  const removalErrors = [];
  for (const entry of targets) {
    try {
      removeStorageEntry(entry);
    } catch (error) {
      // Storage access can throw in locked-down/private-mode contexts;
      // continue clearing the remaining keys rather than aborting the wipe.
      removalErrors.push({ ...entry, error });
    }
  }

  const verification = verifyKnownStorageDeletionTargets(targets);
  try {
    const originalTargetIds = new Set(targets.map(storageEntryIdentity));
    const newlyObservedEntries = listKnownStorageEntries().filter(
      (entry) =>
        (includeSettings || entry.category !== STORAGE_CATEGORY.SETTINGS) &&
        (!repositoryPurged || entry.category !== STORAGE_CATEGORY.AUTHORITY) &&
        !originalTargetIds.has(storageEntryIdentity(entry)),
    );
    if (newlyObservedEntries.length) {
      verification.remainingEntries.push(...newlyObservedEntries);
    }
  } catch (error) {
    verification.verificationErrors.push({ key: '', storage: 'local', error });
  }
  verification.ok =
    verification.remainingEntries.length === 0 && verification.verificationErrors.length === 0;
  const remainingIds = new Set(
    [...verification.remainingEntries, ...verification.verificationErrors].map(
      storageEntryIdentity,
    ),
  );
  const deletedKeys = targets
    .filter((entry) => !remainingIds.has(storageEntryIdentity(entry)))
    .map((entry) => entry.key);

  return {
    ok: verification.ok,
    targetedCount: targets.length,
    deletedCount: deletedKeys.length,
    deletedKeys,
    remainingKeys: verification.remainingEntries.map((entry) => entry.key),
    remainingEntries: verification.remainingEntries,
    removalErrors,
    verificationErrors: verification.verificationErrors,
    ...(verification.ok ? {} : { reason: 'local-data-deletion-not-verified' }),
  };
}

/**
 * Verifies an exact deletion target snapshot by reading every cell back from
 * its owning storage area. Re-enumerating only the current registry is not
 * enough: a failed `removeItem()` would leave an entry, but a concurrent change
 * to the registry rules could also hide it from a fresh category scan.
 *
 * @param {{key:string,category:string,storage:'local'|'session'}[]} targets
 * @returns {{
 *   ok:boolean,
 *   remainingEntries:{key:string,category:string,storage:'local'|'session'}[],
 *   verificationErrors:{key:string,storage:'local'|'session',error:unknown}[]
 * }}
 */
export function verifyKnownStorageDeletionTargets(targets = []) {
  const remainingEntries = [];
  const verificationErrors = [];
  for (const entry of Array.isArray(targets) ? targets : []) {
    try {
      if (readStorageEntry(entry) != null) remainingEntries.push({ ...entry });
    } catch (error) {
      verificationErrors.push({
        ...entry,
        key: entry?.key || '',
        storage: entry?.storage === 'session' ? 'session' : 'local',
        error,
      });
    }
  }
  return {
    ok: remainingEntries.length === 0 && verificationErrors.length === 0,
    remainingEntries,
    verificationErrors,
  };
}

/**
 * Fail-closed deletion transaction for UI callers.
 *
 * The registry does not own the application's writers, so their lifecycle is
 * injected explicitly. A caller must stop and drain them before the target set
 * is captured. After that destructive boundary, writers remain quiesced on
 * both success and failure. A controlled reload is the only safe successor:
 * resuming the previous in-memory state could recreate data that the user just
 * asked to delete.
 *
 * @param {{
 *   includeSettings?:boolean,
 *   quiesceWriters?:()=>Promise<object>|object
 * }} [options]
 */
export async function clearKnownStorageDataSafely(options = {}) {
  const includeSettings = options.includeSettings === true;
  if (typeof options.quiesceWriters !== 'function') {
    return {
      ok: false,
      phase: 'quiesce',
      reason: 'writer-quiesce-unavailable',
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [],
      writersRemainQuiesced: false,
    };
  }

  let quiesceResult;
  try {
    quiesceResult = await options.quiesceWriters();
  } catch (error) {
    return {
      ok: false,
      phase: 'quiesce',
      reason: 'writer-quiesce-failed',
      error,
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [],
      writersRemainQuiesced: true,
    };
  }
  if (quiesceResult?.ok === false) {
    return {
      ok: false,
      phase: 'quiesce',
      reason: quiesceResult.reason || 'writer-quiesce-failed',
      quiesceResult,
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [],
      writersRemainQuiesced: true,
    };
  }

  let deletion;
  // Purge every repository record of this scope first (heads, revisions,
  // receipts and the staging store; the census counts that store as
  // `staging`); only then the localStorage cells. The published manifest
  // stays as the authority record, rewritten without entries and with a
  // random identity.
  const repository = await (await portfolioRepositoryAdmin()).purgePortfolioRepository();
  if (!repository.ok) {
    // When the purge transaction landed but its runtime check failed, the
    // marker still records the purge and the rewritten identity; the reset
    // stops before the localStorage cells.
    const marker =
      repository.purged === true ? await markRepositoryErased(repository.migration) : null;
    return {
      ok: false,
      phase: 'repository-purge',
      reason: repository.reason || 'repository-purge-failed',
      repository: marker ? { ...repository, marker } : repository,
      quiesceResult,
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [],
      writersRemainQuiesced: true,
    };
  }
  try {
    deletion = clearKnownStorageData({ includeSettings, repositoryPurged: true });
  } catch (error) {
    deletion = {
      ok: false,
      reason: 'local-data-deletion-failed',
      error,
      targetedCount: 0,
      deletedCount: 0,
      deletedKeys: [],
      remainingKeys: [],
      remainingEntries: [],
      removalErrors: [],
      verificationErrors: [],
    };
  }
  // Working-file links and a private key kept for continuous saving are
  // assessment-related key material, independent of `includeSettings`.
  // The files on disk stay; only the browser-profile links are removed.
  const links = await purgeWorkingFileLinks();
  deletion = {
    ...deletion,
    deletedCount: (deletion.deletedCount || 0) + (links.ok ? links.cleared : 0),
    workingFileLinks: links,
    ...(links.ok
      ? {}
      : {
          ok: false,
          reason: deletion.ok === false ? deletion.reason : links.reason,
          remainingEntries: [
            ...(deletion.remainingEntries || []),
            {
              key: 'working-file-links',
              category: STORAGE_CATEGORY.ASSESSMENT,
              storage: 'indexeddb',
            },
          ],
        }),
  };
  // The marker stays; it records the user-confirmed purge.
  const marked = await markRepositoryErased(repository.migration);
  // The purge is verified and the localStorage cells are gone. A marker
  // write that still fails (e.g. a full quota) leaves the marker on the
  // identity the purged manifest keeps in `markerSync`; the startup guard
  // accepts it and the next start settles it. That is a completed reset with
  // an explained marker state, not a failed deletion.
  const markerPending = !marked.ok && (await markerStillAccepted(repository.migration));
  // Until the marker follows and the manifest drops `markerSync`, the
  // previous identity stays there (and in the marker while it is pending):
  // checksums over the deleted data, no content. The next start settles it;
  // the result names the remainder.
  const digestRetained =
    markerPending || (marked.ok && repository.migration && marked.markerConfirmed !== true);
  deletion = {
    ...deletion,
    repository: {
      census: repository.census || null,
      marker: marked,
      ...(markerPending ? { markerPending: true } : {}),
      ...(digestRetained ? { retained: [RESET_MARKER_SYNC_DIGEST] } : {}),
      // The marker identity changed between its last check and the purge
      // transaction (residual window): named, not hidden.
      ...(repository.markerIdentityChanged ? { markerIdentityChanged: true } : {}),
    },
    ...(markerPending ? { markerPending: true } : {}),
    ...(marked.ok || markerPending
      ? {}
      : { ok: false, reason: marked.reason || 'storage-authority-mark-failed' }),
  };
  if (deletion.ok) {
    return {
      ...deletion,
      phase: 'verified',
      quiesceResult,
      writersRemainQuiesced: true,
    };
  }

  return {
    ...deletion,
    ok: false,
    phase: 'verification',
    quiesceResult,
    writersRemainQuiesced: true,
  };
}
