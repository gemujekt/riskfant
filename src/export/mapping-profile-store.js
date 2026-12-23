/**
 * @file export/mapping-profile-store.js
 * @module export/mapping-profile-store
 *
 * Persistence layer for user-definable EU AI Act export MAPPING PROFILES.
 *
 * User profiles are stored under a SINGLE storage key as an envelope
 * `{ schemaVersion, profiles:[...] }`. The shipped BUILTIN_MAPPING_PROFILES are
 * CODE (frozen presets): they are merged AHEAD of user profiles at read time and
 * are NEVER written back to storage. This keeps built-ins immutable, upgradeable
 * with the bundle, and impossible to shadow or delete from the user store.
 *
 * CONTRACT / HARDENING:
 *   - Persistence goes exclusively through the assessment persistence port
 *     (working-document read, port write) - never raw localStorage. The cell is
 *     `riskfant_mapping.profiles.aiact.v1`; read/write semantics match
 *     core/storage.js loadState/saveState. Delete rewrites the single
 *     envelope rather than touching a per-profile key.
 *   - Every persisted profile is RE-VALIDATED on read via validateMappingProfile.
 *     A stale/corrupt entry is dropped (and logged) - it never throws on boot and
 *     never blocks the rest of the list. Storage failure degrades to
 *     built-ins-only.
 *   - saveProfile / importProfileJson validate first and REFUSE to overwrite a
 *     built-in profileId (built-ins are read-only).
 *   - No DOM beyond the shared downloadBlob() helper (exportProfileJson). The
 *     pure JSON-building path is separated so it stays testable in plain Node.
 */

import {
  captureWorkingCell,
  commitWorkingUpdate,
  getAssessmentLifecycle,
  UPDATE_BASE_UNPARSEABLE,
} from '../core/persistence/assessment-store.js';
import { downloadBlob, buildFilename } from './utils.js';
import { exportFileLabel } from './export-file-names.js';
import {
  validateMappingProfile,
  MAPPING_PROFILE_SCHEMA_VERSION,
} from './mapping-profile-engine.js';
import { BUILTIN_MAPPING_PROFILES } from './mapping-profile-presets.js';

/** Logical storage key; the physical cell carries the `riskfant_` prefix. */
export const MAPPING_PROFILE_STORE_KEY = 'mapping.profiles.aiact.v1';
const MAPPING_PROFILE_CELL = `riskfant_${MAPPING_PROFILE_STORE_KEY}`;
// Same ceiling as core/storage.js saveState.
const MAPPING_PROFILE_MAX_VALUE_SIZE = 2 * 1024 * 1024;

// IndexedDB working window: every change of the envelope is one
// read-modify-write commit on the confirmed envelope.

function readEnvelopeRaw() {
  const cell = captureWorkingCell(MAPPING_PROFILE_CELL);
  if (!cell.ok) throw new Error(cell.reason || 'mapping-profile-store-read-failed');
  return cell.raw;
}

/**
 * Read the envelope cell through the working document with the semantics of
 * core/storage.js loadState: JSON when parseable, the raw string otherwise,
 * null when missing. A read failure throws so the caller degrades to built-ins.
 */
function loadEnvelopeCell() {
  const raw = readEnvelopeRaw();
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// IndexedDB working window: memory-only copies of defective envelopes (one
// loss-report entry object per digest) and the raws whose replacement the
// user allowed.
const mappingMemoryNotices = new Map();
const releasedEnvelopeRaws = new Set();

// A parsed envelope whose rewrite would drop stored entries (an invalid,
// duplicate or built-in entry, or `profiles` that is not a list).
const ENVELOPE_PARTIAL = 'mapping-profiles-partial';
const ENVELOPE_NEWER = 'format-newer';

function envelopeDefect(code) {
  return Object.assign(new Error(code), { mappingEnvelopeDefect: code });
}

function schemaParts(version) {
  const text = String(version ?? '');
  return /^\d+(?:\.\d+)*$/u.test(text) ? text.split('.').map(Number) : null;
}

/** The envelope was written by a newer build (higher schema version). */
function envelopeIsNewer(envelope) {
  const stored = schemaParts(envelope?.schemaVersion);
  const own = schemaParts(MAPPING_PROFILE_SCHEMA_VERSION);
  if (!stored || !own) return false;
  for (let index = 0; index < Math.max(stored.length, own.length); index += 1) {
    const difference = (stored[index] || 0) - (own[index] || 0);
    if (difference) return difference > 0;
  }
  return false;
}

/**
 * A defective stored envelope (unparseable, or parsed but holding entries a
 * rewrite would drop) is never overwritten unseen: it is copied into the
 * quarantine of the document first and reported. Without room for that copy
 * the copy stays in memory, the loss report offers its download, and the
 * envelope is replaced only after the user explicitly allowed it. Resolves
 * the raw that may be replaced, or null (nothing written).
 */
async function releaseDefectiveEnvelope(reason) {
  const lifecycle = getAssessmentLifecycle();
  if (!lifecycle) return null;
  const kept = await lifecycle.quarantineWorkingCell(MAPPING_PROFILE_CELL, reason);
  const raw = typeof kept?.entry?.raw === 'string' ? kept.entry.raw : null;
  if (kept?.ok === true) {
    if (raw !== null && kept.alreadyQuarantined !== true) {
      lifecycle.addNotice?.({ ...kept.entry, reason: 'mapping-quarantined', persisted: true });
    }
    return raw;
  }
  if (kept?.memoryOnly !== true || raw === null) {
    const ui = await import('../core/persistence/persistence-error-ui.js');
    await ui.reportSubmittedCommitFailure(kept);
    return null;
  }
  if (releasedEnvelopeRaws.has(raw)) return raw;
  let notice = mappingMemoryNotices.get(kept.entry.digest);
  if (!notice) {
    notice = {
      ...kept.entry,
      reason: 'mapping-quarantine-memory',
      persisted: false,
      retained: true,
    };
    mappingMemoryNotices.set(kept.entry.digest, notice);
  }
  lifecycle.addNotice?.(notice, { again: true });
  // The dialog names a replacement without a download confirmed as saved.
  const allowed = await lifecycle.confirmMemoryCopyRelease?.(notice, { kind: 'mapping' });
  if (allowed !== true) return null;
  releasedEnvelopeRaws.add(raw);
  // From here the downloaded file may be the only copy of those bytes.
  notice.retained = false;
  return raw;
}

/**
 * Updater of one envelope change. A newer envelope is refused, a parsed
 * envelope that would lose entries only while it is not the copied raw
 * `replaceable` (read inside the commit, so a changed cell is never replaced).
 */
function envelopeUpdater(change, replaceable) {
  return (base) => {
    if (envelopeIsNewer(base)) throw envelopeDefect(ENVELOPE_NEWER);
    const stored = readEnvelopeProfiles(base);
    if (stored.dropped > 0 && captureWorkingCell(MAPPING_PROFILE_CELL).raw !== replaceable) {
      throw envelopeDefect(ENVELOPE_PARTIAL);
    }
    const next = change(stored.profiles);
    if (next === undefined) return undefined;
    const envelope = buildEnvelope(next);
    if (JSON.stringify(envelope).length > MAPPING_PROFILE_MAX_VALUE_SIZE) {
      throw new RangeError('Profile store exceeds the storage size limit, not saved.');
    }
    return envelope;
  };
}

function defectOf(result) {
  if (result?.reason === UPDATE_BASE_UNPARSEABLE) return 'mapping-profiles-unreadable';
  return result?.reason === 'update-threw' ? result.error?.mappingEnvelopeDefect || null : null;
}

/**
 * IndexedDB working window: one read-modify-write commit of the
 * envelope (the base is read inside the commit, so a refused earlier change
 * is never carried into a later one). `change(profiles)` returns the next
 * user-profile list or `undefined` for no change. Resolves `'saved'` only
 * after the confirmed commit, `'unchanged'` for no change, `false` on any
 * refusal, which is shown. No read-modify-write on a defective base: an
 * envelope of a newer build is refused (never downgraded), an unparseable or
 * partly invalid one is replaced only after its copy (or the release).
 */
async function updateEnvelopeInDocument(change) {
  const attempt = (replaceable = null) =>
    commitWorkingUpdate(
      MAPPING_PROFILE_CELL,
      envelopeUpdater(change, replaceable),
      replaceable === null ? undefined : { replaceUnparseableRaw: replaceable },
    );
  let result = await attempt();
  const defect = defectOf(result);
  if (defect && defect !== ENVELOPE_NEWER) {
    const replaceable = await releaseDefectiveEnvelope(defect);
    if (replaceable === null) return false;
    result = await attempt(replaceable);
  }
  if (result?.ok === true) return 'saved';
  if (result?.skipped === true) return 'unchanged';
  const remaining = defectOf(result);
  if (remaining) {
    result = {
      ok: false,
      reason: remaining === ENVELOPE_NEWER ? ENVELOPE_NEWER : UPDATE_BASE_UNPARSEABLE,
      dataPreserved: true,
    };
  } else if (result?.reason === 'update-threw') {
    console.error('[RKF Mapping] Profile store not saved:', result.error);
  }
  // The class of the refusal (storage full, another window, newer build) is shown.
  const ui = await import('../core/persistence/persistence-error-ui.js');
  await ui.reportSubmittedCommitFailure(result);
  return false;
}

/**
 * Normalized, frozen built-in profiles, keyed for fast lookup. Built once.
 * If a preset ever fails to validate (should never happen - it is a build-time
 * fixture) it is skipped rather than crashing the whole feature.
 */
function buildBuiltinIndex() {
  const list = [];
  const ids = new Set();
  for (const raw of BUILTIN_MAPPING_PROFILES) {
    const res = validateMappingProfile(raw);
    if (!res.ok) {
      console.error(
        '[RKF Mapping] Built-in profile failed validation, skipped:',
        raw && raw.profileId,
        res.errors,
      );
      continue;
    }
    list.push(res.normalized);
    ids.add(res.normalized.profileId);
  }
  return { list, ids };
}

const BUILTIN_INDEX = buildBuiltinIndex();
const BUILTIN_PROFILES = BUILTIN_INDEX.list;
const BUILTIN_IDS = BUILTIN_INDEX.ids;

/** True when `id` is a shipped built-in profile id (read-only, never persisted). */
export function isBuiltInProfileId(id) {
  return BUILTIN_IDS.has(id);
}

// ─── Raw store I/O (user profiles only) ─────────────────────────────────────────

/**
 * Read the raw user-profile envelope from storage, re-validate every entry, and
 * drop anything stale/corrupt. Never throws: on any failure it degrades to an
 * empty user list (built-ins still apply at the merge layer).
 *
 * Built-in ids found in the persisted store are also dropped, so a stored copy
 * can never shadow the live code preset.
 *
 * @returns {object[]} normalized, frozen user profiles (built-ins excluded)
 */
function readUserProfiles() {
  let raw;
  try {
    raw = loadEnvelopeCell();
  } catch (err) {
    console.error('[RKF Mapping] Failed to read profile store, using built-ins only:', err);
    return [];
  }
  return userProfilesFromEnvelope(raw);
}

/** Validated user profiles of a parsed envelope value (see readUserProfiles). */
function userProfilesFromEnvelope(raw) {
  return readEnvelopeProfiles(raw).profiles;
}

/**
 * Validated user profiles of a parsed envelope value plus the number of
 * stored entries that were dropped (a rewrite of the envelope would lose
 * them; `profiles` that is not a list counts as one).
 */
function readEnvelopeProfiles(raw) {
  if (raw == null) return { profiles: [], dropped: 0 };

  const envelope = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  const malformed = envelope && envelope.profiles != null && !Array.isArray(envelope.profiles);
  const stored = envelope && Array.isArray(envelope.profiles) ? envelope.profiles : [];
  let dropped = malformed ? 1 : 0;
  if (!stored.length) return { profiles: [], dropped };

  const out = [];
  const seen = new Set();
  for (const entry of stored) {
    const res = validateMappingProfile(entry);
    if (!res.ok) {
      console.warn(
        '[RKF Mapping] Dropping stale/invalid stored profile:',
        entry && entry.profileId,
        res.errors,
      );
      dropped += 1;
      continue;
    }
    const id = res.normalized.profileId;
    if (BUILTIN_IDS.has(id)) {
      console.warn('[RKF Mapping] Dropping stored profile that collides with a built-in id:', id);
      dropped += 1;
      continue;
    }
    if (seen.has(id)) {
      console.warn('[RKF Mapping] Dropping duplicate stored profile id:', id);
      dropped += 1;
      continue;
    }
    seen.add(id);
    out.push(res.normalized);
  }
  return { profiles: out, dropped };
}

/** Envelope of the validated user profiles (built-in ids never persisted). */
function buildEnvelope(profiles) {
  const clean = [];
  for (const p of Array.isArray(profiles) ? profiles : []) {
    const res = validateMappingProfile(p);
    if (!res.ok || BUILTIN_IDS.has(res.normalized.profileId)) continue;
    // Persist the validated/normalized shape (drops builtIn flag carryover etc.).
    clean.push(res.normalized);
  }
  return { schemaVersion: MAPPING_PROFILE_SCHEMA_VERSION, profiles: clean };
}

// ─── Public API ─────────────────────────────────────────────────────────────────

/**
 * List all available profiles: BUILT-INS FIRST (in shipped order), then user
 * profiles. Each is the normalized/frozen shape.
 * @returns {object[]}
 */
export function listProfiles() {
  return [...BUILTIN_PROFILES, ...readUserProfiles()];
}

/**
 * Look up a single profile (built-in or user) by id.
 * @param {string} id
 * @returns {object|null} normalized profile, or null when unknown
 */
export function getProfile(id) {
  if (typeof id !== 'string' || !id) return null;
  return listProfiles().find((p) => p.profileId === id) || null;
}

/**
 * Validate and upsert a USER profile by profileId.
 *   - Invalid profile  -> rejected (validation errors returned, nothing written).
 *   - Built-in id       -> rejected (built-ins are read-only).
 *   - Otherwise         -> inserted, or replaced in place if the id already exists.
 *
 * @param {object} profile
 * @returns {{ ok: boolean, errors?: string[], profile?: object }} (a promise of it in the
 *   IndexedDB working window, `ok` only after the confirmed commit)
 */
export function saveProfile(profile) {
  const res = validateMappingProfile(profile);
  if (!res.ok) return { ok: false, errors: res.errors, issues: res.issues || [] };

  const normalized = res.normalized;
  if (BUILTIN_IDS.has(normalized.profileId)) {
    return {
      ok: false,
      errors: [`"${normalized.profileId}" is a built-in profile and cannot be overwritten.`],
    };
  }

  const upsert = (profiles) => {
    const idx = profiles.findIndex((p) => p.profileId === normalized.profileId);
    if (idx >= 0) profiles[idx] = normalized;
    else profiles.push(normalized);
    return profiles;
  };
  const toResult = (ok) =>
    ok
      ? { ok: true, profile: normalized }
      : { ok: false, errors: ['Profile could not be saved (storage unavailable).'] };
  return updateEnvelopeInDocument(upsert).then((outcome) => toResult(outcome !== false));
}

/**
 * Delete a USER profile by id. Built-in ids are refused (read-only). Unknown ids
 * are a no-op success.
 * @param {string} id
 * @returns {{ ok: boolean, errors?: string[], deleted?: boolean }} (a promise of it in the
 *   IndexedDB working window, `ok` only after the confirmed commit)
 */
export function deleteProfile(id) {
  if (typeof id !== 'string' || !id) return { ok: false, errors: ['A profile id is required.'] };
  if (BUILTIN_IDS.has(id)) {
    return { ok: false, errors: [`"${id}" is a built-in profile and cannot be deleted.`] };
  }
  const failed = { ok: false, errors: ['Profile could not be deleted (storage unavailable).'] };
  return updateEnvelopeInDocument((profiles) => {
    const next = profiles.filter((p) => p.profileId !== id);
    return next.length === profiles.length ? undefined : next;
  }).then((outcome) =>
    outcome === 'saved'
      ? { ok: true, deleted: true }
      : outcome === 'unchanged'
        ? { ok: true, deleted: false }
        : failed,
  );
}

/**
 * Serialize a profile (built-in or user) to a pretty JSON string. Pure - no DOM.
 * Separated from the download trigger so the serialization stays unit-testable.
 * @param {string} id
 * @returns {{ ok: boolean, errors?: string[], filename?: string, json?: string }}
 */
export function serializeProfileJson(id) {
  const profile = getProfile(id);
  if (!profile) return { ok: false, errors: [`Unknown profile "${id}".`] };
  // Strip the internal `builtIn` marker from the exported file: an exported
  // template should always read back as an ordinary, re-importable profile
  // (after an optional profileId rename), never as a "built-in".
  const { builtIn, ...exportable } = profile;
  void builtIn;
  const json = JSON.stringify(exportable, null, 2);
  const filename = buildFilename(`${exportFileLabel(null, 'mappingProfile')}-${profile.profileId}`, 'json');
  return { ok: true, filename, json };
}

/**
 * Export a profile as a downloaded `.json` file (browser). Builds the JSON via
 * serializeProfileJson, then triggers the shared download helper.
 * @param {string} id
 * @returns {{ ok: boolean, errors?: string[], filename?: string }}
 */
export function exportProfileJson(id) {
  const res = serializeProfileJson(id);
  if (!res.ok) return res;
  try {
    const blob = new Blob([res.json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, res.filename);
  } catch (err) {
    console.error('[RKF Mapping] Profile export download failed:', err);
    return { ok: false, errors: ['Profile could not be exported.'] };
  }
  return { ok: true, filename: res.filename };
}

/**
 * Import a profile from a JSON string: parse -> validate -> reject a built-in id
 * collision -> upsert into the user store. The parse runs in try/catch so a
 * malformed file is a clean rejection, never a throw.
 * @param {string} text raw JSON text
 * @returns {{ ok: boolean, errors?: string[], profile?: object }} (a promise of it in the
 *   IndexedDB working window, `ok` only after the confirmed commit)
 */
export function importProfileJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, errors: ['No profile JSON provided.'] };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`File is not valid JSON: ${err.message}`] };
  }

  const res = validateMappingProfile(parsed);
  if (!res.ok) return { ok: false, errors: res.errors, issues: res.issues || [] };

  if (BUILTIN_IDS.has(res.normalized.profileId)) {
    return {
      ok: false,
      errors: [
        `"${res.normalized.profileId}" is a built-in profile id and cannot be imported; rename profileId to import a copy.`,
      ],
    };
  }

  // saveProfile re-validates (cheap) and performs the upsert + persistence.
  return saveProfile(parsed);
}
