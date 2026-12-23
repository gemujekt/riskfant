/**
 * @file core/persistence/emergency-journal.js
 * @module core/persistence/emergency-journal
 *
 * Small, non-authoritative emergency journal of the IndexedDB working store.
 * A commit that only starts when the page is left is not reliable, so the lifecycle writes the unsaved cells
 * synchronously to localStorage when the page is hidden or released:
 * - only the cells that differ from the confirmed document (deltas), below a
 *   fixed size bound; without room in localStorage nothing is written and the
 *   early save, the lifecycle commit and the leave prompt protect the input,
 * - bound to scope, build, writer (identity and fence) and the confirmed head
 *   (revision and digest) it was based on; only the same writer replaces the
 *   journal in the slot (another window never overwrites it),
 * - at the next start replayed only when the head is still that base (or is
 *   exactly the in-flight commit of the same writer) and no other writer held
 *   the lease in between; otherwise it is kept in quarantine and reported,
 * never applied over a newer state and never dropped silently.
 * Journal, quarantine and marker live in the physical key namespace of the
 * build's scope (the namespace of its storage-authority marker), so every
 * scope has its own slot: a journal left by a build of another scope never
 * blocks this one, and the data reset of the storage registry, which follows
 * the same namespace, removes only the keys of its own scope. The checksum
 * detects damaged bytes only; it is no protection against a page of the same
 * origin that writes a journal (allowlist duty). A journal
 * holding a cell only the lifecycle writes (the document quarantine) is
 * never replayed, and a cell protected when the journal was written is never
 * replayed either (`protectedKeys`). The journal is registered
 * under BACKUPS (storage-registry) and never replaces the repository as the
 * authority.
 */

import { canonicalHashSync } from '../../export/integrity.js';
import { FORBIDDEN_RECORD_KEYS } from '../../contracts.js';
import { physicalStorageKey } from '../storage-namespace.js';

export const EMERGENCY_JOURNAL_KEY = 'riskfant_assessment_emergency_journal_v1';
export const EMERGENCY_JOURNAL_QUARANTINE_KEY = 'riskfant_assessment_emergency_journal_quarantine_v1';
// Small marker of an unsaved episode: written once when the working state
// becomes unsaved, removed when everything is confirmed. If a page ends
// without its lifecycle handlers (some engines skip pagehide when a tab is
// closed), the next start finds the marker without a journal and reports the
// loss instead of losing the input silently.
export const UNSAVED_MARKER_KEY = 'riskfant_assessment_unsaved_marker_v1';
export const EMERGENCY_JOURNAL_SCHEMA = 1;
const UNSAVED_MARKER_SCHEMA = 2;

// Quarantine cell of the working document: byte-exact copies of cells that
// could not be read (duties (a), (d)). Only the lifecycle writes it; a
// journal never carries it, and a journal that does is never replayed.
export const WORKING_QUARANTINE_KEY = 'riskfant_assessment_quarantine_v1';
export const LIFECYCLE_ONLY_CELL_KEYS = Object.freeze([WORKING_QUARANTINE_KEY]);

const LOGICAL_KEYS = Object.freeze({
  journal: EMERGENCY_JOURNAL_KEY,
  quarantine: EMERGENCY_JOURNAL_QUARANTINE_KEY,
  marker: UNSAVED_MARKER_KEY,
});

/**
 * Physical keys of journal, quarantine and marker for an assessment scope:
 * the namespace of its workspace, as for the storage-authority marker.
 * A scope without a workspace prefix uses the `default` workspace and its
 * plain keys. The single-writer storage view of a profile maps the logical
 * keys to the same physical keys; naming them here keeps the binding explicit.
 */
export function emergencyJournalKeys(scope = null) {
  const workspace = String(scope?.workspace || 'default');
  const profile = workspace === 'default' ? '' : workspace;
  return Object.freeze({
    journal: physicalStorageKey(profile, EMERGENCY_JOURNAL_KEY),
    quarantine: physicalStorageKey(profile, EMERGENCY_JOURNAL_QUARANTINE_KEY),
    marker: physicalStorageKey(profile, UNSAVED_MARKER_KEY),
  });
}

// Fixed bound of the serialised journal in UTF-16 code units. An assessment with an own catalog takes one
// to two million; the bound fits the smallest localStorage quota of the supported browsers (about 2.6
// million). Larger unsaved state relies on the early save, the lifecycle commit and the leave prompt.
export const EMERGENCY_JOURNAL_MAX_CHARS = 2_400_000;
// The quarantine keeps at most this much (about 4 MiB of quota in all); a
// larger unsaved state is offered only as a download (the document bound allows ~24 MiB).
const QUARANTINE_MAX_ENTRIES = 3;
const QUARANTINE_MAX_CHARS = 2_097_152;

export const JOURNAL_DECISIONS = Object.freeze({
  REPLAY: 'replay',
  COVERED: 'covered',
  QUARANTINE: 'quarantine',
});

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function validCells(cells) {
  if (!Array.isArray(cells) || !cells.length) return false;
  const seen = new Set();
  for (const cell of cells) {
    if (!Array.isArray(cell) || cell.length !== 2) return false;
    const [key, value] = cell;
    if (typeof key !== 'string' || !key || FORBIDDEN_RECORD_KEYS.includes(key) || seen.has(key))
      return false;
    if (value !== null && typeof value !== 'string') return false;
    seen.add(key);
  }
  return true;
}

function validHead(head) {
  return (
    head &&
    Number.isSafeInteger(head.revision) &&
    head.revision >= 0 &&
    (head.digest === null || typeof head.digest === 'string')
  );
}

function validRecord(record) {
  return Boolean(
    record &&
    typeof record === 'object' &&
    record.schema === EMERGENCY_JOURNAL_SCHEMA &&
    typeof record.scope === 'string' &&
    typeof record.build === 'string' &&
    typeof record.writerId === 'string' &&
    Number.isSafeInteger(record.fence) &&
    validHead(record.base) &&
    (record.inflight === null ||
      (typeof record.inflight?.opId === 'string' &&
        Number.isSafeInteger(record.inflight.base) &&
        typeof record.inflight.digest === 'string')) &&
    typeof record.operationId === 'string' &&
    record.operationId.length > 0 &&
    typeof record.createdAt === 'string' &&
    validCells(record.cells) &&
    (record.protectedKeys === undefined ||
      (Array.isArray(record.protectedKeys) &&
        record.protectedKeys.every((key) => typeof key === 'string' && key))),
  );
}

/**
 * `protectedKeys` names the cells that were protected in the store when the
 * journal was written (duty (c)). The protection is bound to the journal, not
 * to the memory of that session: the next start never replays these cells,
 * whatever its own protection state is when it reconciles the journal.
 */
export function buildEmergencyJournal({
  scopeKey,
  build,
  writerId,
  fence,
  base,
  inflight = null,
  operationId,
  cells,
  protectedKeys = [],
  now = () => new Date(),
} = {}) {
  const list = (cells || []).map(([key, value]) => [key, value == null ? null : String(value)]);
  const journalled = new Set(list.map(([key]) => key));
  const kept = [...new Set(protectedKeys || [])].filter((key) => journalled.has(key));
  return {
    schema: EMERGENCY_JOURNAL_SCHEMA,
    scope: String(scopeKey || ''),
    build: String(build || ''),
    writerId: String(writerId || ''),
    fence,
    base: { revision: base?.revision ?? 0, digest: base?.digest ?? null },
    inflight: inflight
      ? { opId: inflight.opId, base: inflight.base, digest: inflight.digest }
      : null,
    operationId: String(operationId || ''),
    cells: list,
    ...(kept.length ? { protectedKeys: kept } : {}),
    createdAt: now().toISOString(),
  };
}

export function encodeEmergencyJournal(record) {
  if (!validRecord(record)) return { ok: false, reason: 'journal-invalid' };
  const raw = JSON.stringify({ ...record, checksum: canonicalHashSync(record) });
  if (raw.length > EMERGENCY_JOURNAL_MAX_CHARS) {
    return { ok: false, reason: 'journal-too-large', chars: raw.length };
  }
  return { ok: true, raw };
}

/**
 * A journal of a newer schema is `journal-schema-newer`: it belongs to a newer
 * build and is neither replayed nor moved by this one. Anything else that is
 * not a valid journal with its checksum is `journal-unreadable`.
 */
export function decodeEmergencyJournal(raw) {
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, reason: 'journal-unreadable' };
    }
    if (Number.isSafeInteger(value.schema) && value.schema > EMERGENCY_JOURNAL_SCHEMA) {
      return { ok: false, reason: 'journal-schema-newer', schema: value.schema };
    }
    const { checksum, ...record } = value;
    if (!validRecord(record) || checksum !== canonicalHashSync(record)) {
      return { ok: false, reason: 'journal-unreadable' };
    }
    return { ok: true, record };
  } catch {
    return { ok: false, reason: 'journal-unreadable' };
  }
}

/**
 * Who occupies the slot for `record`: null when the record may replace the
 * journal there. Only a readable journal of the same scope, the same writer
 * identity and a fence not above the record's own may be replaced; anything
 * else (another scope, another writer, a newer fence, an unreadable or a
 * newer journal, or the journal `heldRaw` the start could not quarantine)
 * keeps the slot.
 */
function slotOccupant(existing, record, heldRaw) {
  if (existing === null) return null;
  if (typeof heldRaw === 'string' && existing === heldRaw) return 'journal-held';
  const decoded = decodeEmergencyJournal(existing);
  if (!decoded.ok) return decoded.reason || 'journal-unreadable';
  if (decoded.record.scope !== record.scope) return 'journal-scope-changed';
  if (decoded.record.writerId !== record.writerId) return 'journal-writer-changed';
  if (decoded.record.fence > record.fence) return 'journal-fence-newer';
  return null;
}

/**
 * Synchronous write (pagehide, visibilitychange). Never throws. The journal
 * in the slot is replaced only by the same writer (see `slotOccupant`);
 * otherwise `journal-slot-occupied` (the leave prompt stays active). The boot
 * moves a foreign or unreadable journal into the quarantine, a newer one
 * stays for its build.
 */
export function writeEmergencyJournal(
  record,
  { storage = defaultStorage(), keys = LOGICAL_KEYS, heldRaw = null } = {},
) {
  const encoded = encodeEmergencyJournal(record);
  if (!encoded.ok) return encoded;
  if (!storage) return { ok: false, reason: 'journal-storage-unavailable' };
  try {
    const occupant = slotOccupant(storage.getItem(keys.journal), record, heldRaw);
    if (occupant) return { ok: false, reason: 'journal-slot-occupied', occupant };
    storage.setItem(keys.journal, encoded.raw);
    if (storage.getItem(keys.journal) !== encoded.raw) {
      return { ok: false, reason: 'journal-readback-failed' };
    }
    return { ok: true, written: true, chars: encoded.raw.length, raw: encoded.raw };
  } catch (error) {
    const quota =
      error?.name === 'QuotaExceededError' || error?.code === 22 || error?.code === 1014;
    return { ok: false, reason: quota ? 'journal-quota' : 'journal-write-failed', error };
  }
}

export function readEmergencyJournal({ storage = defaultStorage(), keys = LOGICAL_KEYS } = {}) {
  if (!storage) return { ok: false, reason: 'journal-storage-unavailable' };
  let raw;
  try {
    raw = storage.getItem(keys.journal);
  } catch (error) {
    return { ok: false, reason: 'journal-storage-unavailable', error };
  }
  if (raw === null) return { ok: true, record: null, raw: null };
  const decoded = decodeEmergencyJournal(raw);
  return decoded.ok ? { ok: true, record: decoded.record, raw } : { ...decoded, raw };
}

/** Remove the journal, optionally only while it is still the expected one. */
export function clearEmergencyJournal({
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
  expectedRaw,
} = {}) {
  if (!storage) return { ok: false, reason: 'journal-storage-unavailable' };
  try {
    if (expectedRaw !== undefined && storage.getItem(keys.journal) !== expectedRaw) {
      return { ok: false, reason: 'journal-changed' };
    }
    storage.removeItem(keys.journal);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: 'journal-clear-failed', error };
  }
}

const QUARANTINE_UNREADABLE = 'quarantine-unreadable';

/** Raw quarantine cell of this scope's namespace (the only read of it). */
function readQuarantineRaw(storage, keys) {
  return storage?.getItem(keys.quarantine) ?? null;
}

/** Entries of the quarantine cell; throws when the cell cannot be read. */
function readQuarantineEntries(storage, keys) {
  const raw = readQuarantineRaw(storage, keys);
  if (!raw) return [];
  const value = JSON.parse(raw);
  // A cell that is not a list is never taken as empty, so it is never
  // overwritten unseen; see readUnreadableJournalQuarantine.
  if (!Array.isArray(value)) throw new Error(QUARANTINE_UNREADABLE);
  return value.filter((entry) => entry && typeof entry === 'object');
}

/**
 * Quarantine entries of this scope's namespace. Never throws; an unreadable
 * cell yields no entries here and is reported through
 * readUnreadableJournalQuarantine.
 */
export function readJournalQuarantine({ storage = defaultStorage(), keys = LOGICAL_KEYS } = {}) {
  try {
    return readQuarantineEntries(storage, keys);
  } catch {
    return [];
  }
}

/**
 * The quarantine cell of this scope's namespace when it cannot be read
 * (damaged bytes, or a value that is not a list): `{ raw, digest }`, else
 * null. Such a cell is never overwritten: every quarantine write fails until
 * the user confirmed its download as saved or discarded it.
 */
export function readUnreadableJournalQuarantine({
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
} = {}) {
  let raw;
  try {
    raw = readQuarantineRaw(storage, keys);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    if (Array.isArray(JSON.parse(raw))) return null;
  } catch {
    // Unreadable: reported below.
  }
  return { raw, digest: canonicalHashSync({ raw }) };
}

/** Remove the unreadable quarantine cell, only while it holds `expectedRaw`. */
export function clearUnreadableJournalQuarantine({
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
  expectedRaw,
} = {}) {
  try {
    if (typeof expectedRaw !== 'string' || readQuarantineRaw(storage, keys) !== expectedRaw) {
      return { ok: false, reason: 'journal-quarantine-changed' };
    }
    storage.removeItem(keys.quarantine);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: 'journal-quarantine-write-failed', error };
  }
}

/**
 * Keep a journal (or unsaved cells) that must not be replayed. The entry
 * stays readable (raw text plus its SHA-256) for the loss report and a
 * download. Existing entries are never evicted: an entry above the bound, a
 * full quarantine or a localStorage without room returns `persisted: false`
 * and the entry exists only in memory (the loss report says so and offers the
 * download). The bounds apply per scope namespace.
 */
export function quarantineEmergencyJournal({
  raw,
  reason,
  scopeKey = null,
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
  now = () => new Date(),
} = {}) {
  const text = typeof raw === 'string' ? raw : '';
  const entry = {
    at: now().toISOString(),
    reason: String(reason || 'journal-quarantined'),
    scope: scopeKey == null ? null : String(scopeKey),
    digest: canonicalHashSync({ raw: text }),
    raw: text,
  };
  if (!storage) return { ok: true, persisted: false, reason: 'quarantine-unavailable', entry };
  if (text.length > QUARANTINE_MAX_CHARS) {
    return { ok: true, persisted: false, reason: 'quarantine-too-large', entry };
  }
  try {
    const existing = readQuarantineEntries(storage, keys);
    const known = existing.find((item) => item.digest === entry.digest);
    if (known) return { ok: true, persisted: true, entry: known, alreadyQuarantined: true };
    const next = [entry, ...existing];
    if (
      next.length > QUARANTINE_MAX_ENTRIES ||
      JSON.stringify(next).length > QUARANTINE_MAX_CHARS
    ) {
      return { ok: true, persisted: false, reason: 'quarantine-full', entry };
    }
    storage.setItem(keys.quarantine, JSON.stringify(next));
    return { ok: true, persisted: true, entry };
  } catch (error) {
    const reason =
      error?.message === QUARANTINE_UNREADABLE || error instanceof SyntaxError
        ? QUARANTINE_UNREADABLE
        : 'quarantine-write-failed';
    return { ok: true, persisted: false, reason, entry, error };
  }
}

/**
 * Remove entries the user explicitly discarded after the loss report offered
 * their download (data minimisation). Only this scope's namespace.
 */
export function discardJournalQuarantine(
  digests,
  { storage = defaultStorage(), keys = LOGICAL_KEYS } = {},
) {
  const wanted = new Set(digests || []);
  try {
    const raw = readQuarantineRaw(storage, keys);
    if (!raw) return { ok: true, changed: false };
    const value = JSON.parse(raw);
    const all = Array.isArray(value) ? value : [];
    const next = all.filter(
      (entry) => entry && typeof entry === 'object' && !wanted.has(entry.digest),
    );
    if (next.length === all.length) return { ok: true, changed: false };
    if (next.length) storage.setItem(keys.quarantine, JSON.stringify(next));
    else storage.removeItem(keys.quarantine);
    return { ok: true, changed: true };
  } catch (error) {
    return { ok: false, reason: 'journal-quarantine-write-failed', error };
  }
}

// One marker entry per scope key inside the namespace.
function readMarkerScopes(storage, keys) {
  const raw = storage?.getItem(keys.marker);
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (value?.schema === UNSAVED_MARKER_SCHEMA && value.scopes && typeof value.scopes === 'object')
      return { ...value.scopes };
  } catch {
    // An unreadable marker carries no assessment data; it is replaced.
  }
  return {};
}

function writeMarkerScopes(storage, keys, scopes) {
  if (Object.keys(scopes).length) {
    storage.setItem(keys.marker, JSON.stringify({ schema: UNSAVED_MARKER_SCHEMA, scopes }));
  } else {
    storage.removeItem(keys.marker);
  }
}

/**
 * Marker of an unsaved episode. `after` names the journal (operationId) that
 * was written before this change, or null: a start that finds that journal
 * together with this marker knows the input continued after it.
 */
export function writeUnsavedMarker({
  scopeKey,
  writerId,
  base,
  after = null,
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
} = {}) {
  if (!storage) return { ok: false, reason: 'journal-storage-unavailable' };
  try {
    const scopes = readMarkerScopes(storage, keys);
    scopes[String(scopeKey || '')] = {
      writerId: String(writerId || ''),
      base: Number.isSafeInteger(base) ? base : 0,
      after: typeof after === 'string' && after ? after : null,
      at: new Date().toISOString(),
    };
    writeMarkerScopes(storage, keys, scopes);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: 'unsaved-marker-write-failed', error };
  }
}

/** The marker entry of `scopeKey` (`{ scope, writerId, base, after, at }`) or null. */
export function readUnsavedMarker({
  scopeKey,
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
} = {}) {
  try {
    const key = String(scopeKey || '');
    const entry = readMarkerScopes(storage, keys)[key];
    return entry && typeof entry === 'object' ? { after: null, ...entry, scope: key } : null;
  } catch {
    return null;
  }
}

export function clearUnsavedMarker({
  scopeKey,
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
} = {}) {
  try {
    const scopes = readMarkerScopes(storage, keys);
    const key = String(scopeKey || '');
    if (!Object.hasOwn(scopes, key)) return { ok: true, changed: false };
    delete scopes[key];
    writeMarkerScopes(storage, keys, scopes);
    return { ok: true, changed: true };
  } catch (error) {
    return { ok: false, reason: 'unsaved-marker-clear-failed', error };
  }
}

/**
 * Start-up decision for a decoded journal of this scope's namespace.
 * - another scope key, another build, another writer in between, or a head
 *   that moved past the journal's base: quarantine (shown to this scope),
 * - head equal to the base: replay all journal cells,
 * - head equal to the journal writer's in-flight commit: replay the cells
 *   that still differ (the caller compares with the loaded document).
 */
export function decideEmergencyJournal({ record, scopeKey, build, acquired, head } = {}) {
  if (!record) return { action: JOURNAL_DECISIONS.COVERED, reason: 'journal-absent' };
  if (record.scope !== scopeKey) {
    return { action: JOURNAL_DECISIONS.QUARANTINE, reason: 'journal-scope-changed' };
  }
  if (record.build !== build) {
    return { action: JOURNAL_DECISIONS.QUARANTINE, reason: 'journal-build-changed' };
  }
  const prior = acquired?.previous;
  const continuous = Boolean(
    prior && prior.owner === record.writerId && prior.fence === record.fence,
  );
  if (!continuous) {
    return { action: JOURNAL_DECISIONS.QUARANTINE, reason: 'journal-writer-changed' };
  }
  const revision = head?.revision ?? 0;
  const digest = head?.digest ?? null;
  if (revision === record.base.revision && digest === record.base.digest) {
    return { action: JOURNAL_DECISIONS.REPLAY, reason: 'journal-base-current', inflight: false };
  }
  if (
    record.inflight &&
    revision === record.inflight.base + 1 &&
    digest === record.inflight.digest
  ) {
    return { action: JOURNAL_DECISIONS.REPLAY, reason: 'journal-inflight-landed', inflight: true };
  }
  return { action: JOURNAL_DECISIONS.QUARANTINE, reason: 'journal-base-changed' };
}

/**
 * Move a journal of the start into the quarantine and report it. The slot is
 * cleared only once the copy is persisted. Otherwise the journal holds the
 * slot: no journal of this page replaces it (the leave prompt stays active)
 * until the user confirmed its download as saved or discarded it after a
 * confirmation; "Remind me later" keeps it for the next start.
 */
function quarantineStartJournal({ read, reason, scopeKey, options, lifecycle }) {
  const kept = quarantineEmergencyJournal({ ...options, raw: read.raw, reason, scopeKey });
  if (kept.persisted) clearEmergencyJournal({ ...options, expectedRaw: read.raw });
  else lifecycle.holdJournalSlot(read.raw);
  lifecycle.addNotice({
    ...kept.entry,
    reason,
    persisted: kept.persisted,
    held: !kept.persisted,
    discardable: true,
  });
  return kept;
}

/**
 * Emergency journal of this scope's namespace at the start:
 * replay when the head is still its base and no other writer held the lease
 * in between, otherwise quarantine and report; a journal of a newer build
 * stays. A protected cell is never replayed: protected in the store now, or
 * protected when the journal was written (`protectedKeys`); the journal
 * holding it goes into the quarantine. A journal carrying a cell only the
 * lifecycle writes (the document quarantine) is never replayed at all.
 * `store` is the hydrated assessment store, `lifecycle` the controller of
 * assessment-lifecycle.js (`addNotice`, `holdJournalSlot`).
 */
export async function reconcileEmergencyJournal({
  store,
  scopeKey,
  build,
  acquired,
  lifecycle,
  storage = defaultStorage(),
  keys = LOGICAL_KEYS,
} = {}) {
  const options = { storage, keys };
  const quarantine = (read, reason) =>
    quarantineStartJournal({ read, reason, scopeKey, options, lifecycle });
  const read = readEmergencyJournal(options);
  if (!read.ok) {
    if (read.reason === 'journal-schema-newer') {
      // A newer build's journal is neither replayed nor moved: it stays for
      // that build. This build cannot journal meanwhile; say so.
      lifecycle.addNotice({ reason: 'journal-schema-newer', info: true, digest: 'schema-newer' });
      return { ok: true, decision: 'journal-schema-newer' };
    }
    if (read.reason !== 'journal-unreadable') return { ok: true, skipped: read.reason };
    // The slot belongs to this scope's namespace, so the bytes are its own.
    quarantine(read, 'journal-unreadable');
    return { ok: true, decision: 'journal-unreadable' };
  }
  const record = read.record;
  if (!record) return { ok: true, decision: 'none' };
  if (record.cells.some(([key]) => LIFECYCLE_ONLY_CELL_KEYS.includes(key))) {
    quarantine(read, 'journal-cell-refused');
    return { ok: true, decision: 'journal-cell-refused', record };
  }
  const journalProtected = new Set(record.protectedKeys || []);
  const isProtected = (key) => store.isProtected(key) || journalProtected.has(key);
  const confirmed = (key) => store.document.read(key);
  if (record.scope === scopeKey && record.cells.every(([key, value]) => confirmed(key) === value)) {
    clearEmergencyJournal({ ...options, expectedRaw: read.raw });
    return { ok: true, decision: JOURNAL_DECISIONS.COVERED, record };
  }
  const head = store.lifecycleProbe().adapter || {};
  const decision = decideEmergencyJournal({
    record,
    scopeKey,
    build,
    acquired,
    head: { revision: head.revision ?? 0, digest: head.digest ?? null },
  });
  // Another scope, build or writer is the cause the report names.
  if (
    decision.action === JOURNAL_DECISIONS.QUARANTINE &&
    decision.reason !== 'journal-base-changed'
  ) {
    quarantine(read, decision.reason);
    return { ok: true, decision: decision.reason, record };
  }
  // Everything but protected cells is stored (an early save that left the
  // protected cell out and moved the head): only the protected bytes remain,
  // kept and reported.
  const open = record.cells.filter(([key]) => !isProtected(key));
  if (open.length < record.cells.length && open.every(([key, value]) => confirmed(key) === value)) {
    quarantine(read, 'journal-autosave-protected');
    return { ok: true, decision: 'journal-autosave-protected', record };
  }
  if (decision.action === JOURNAL_DECISIONS.QUARANTINE) {
    quarantine(read, decision.reason);
    return { ok: true, decision: decision.reason, record };
  }
  const changed = record.cells.filter(([key, value]) => confirmed(key) !== value);
  const withheld = changed.some(([key]) => isProtected(key));
  const cells = changed
    .filter(([key]) => !isProtected(key))
    .map(([key, value]) => ({ key, value }));
  if (!cells.length) {
    if (withheld) {
      quarantine(read, 'journal-autosave-protected');
      return { ok: true, decision: 'journal-autosave-protected', record };
    }
    clearEmergencyJournal({ ...options, expectedRaw: read.raw });
    return { ok: true, decision: JOURNAL_DECISIONS.COVERED, record };
  }
  // The journal has its own operation, never the in-flight commit's: the
  // replay is the retry of that operation (idempotent through its receipt).
  const result = await store.commit(cells, { operationId: record.operationId });
  if (result.ok) {
    lifecycle.addNotice({
      reason: 'journal-replayed',
      info: true,
      digest: `replayed:${record.operationId}`,
    });
    if (withheld) {
      quarantine(read, 'journal-autosave-protected');
      return { ok: true, decision: 'journal-autosave-protected', result, record };
    }
    clearEmergencyJournal({ ...options, expectedRaw: read.raw });
    return { ok: true, decision: 'replayed', result, record };
  }
  // Not replayed: kept in the quarantine like a journal that did not fit,
  // so a later journal of this page cannot overwrite it.
  quarantine(read, 'journal-replay-failed');
  return { ok: true, decision: 'replay-failed', result, record };
}
