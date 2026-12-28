/**
 * @file core/backup-reminder.js
 * @module core/backup-reminder
 *
 * Backup file reminder ("after changes, at the latest weekly").
 *
 * WHY
 *   IndexedDB eviction and browser clean-up rules hit the only copy of the
 *   assessments. A file outside the browser is the one independent copy, so
 *   the application reminds the user to create one, without nagging: a
 *   reminder that appears too often is clicked away.
 *
 * RULES (evaluateBackupReminder)
 *   - No reminder without changes since the last backup file, and none before
 *     the first entry (an untouched workspace has nothing to back up).
 *   - Never backed up: the first reminder follows one hour after the first
 *     change (FIRST_REMINDER_DELAY_MS).
 *   - Backed up before: a reminder once the last backup is at least a day old
 *     and the changes are at least an hour old (CHANGE_REMINDER_MIN_AGE_MS).
 *   - Postponed ("later") or already shown for the current changes: the next
 *     reminder follows at the latest one week later (REPEAT_REMINDER_MS),
 *     as long as the changes are still not backed up.
 *   A completed backup file resets the cycle.
 *   Storage that cannot be made persistent (no secure context, plain http:
 *   navigator.storage and persist() are missing, the browser may evict the
 *   origin under storage pressure) uses the strict rule
 *   (STRICT_REMINDER_RULE): first reminder after 15 minutes, after a backup
 *   once it is four hours old, repeated daily.
 *
 * SCOPE
 *   The assessments are separated per repository scope (assessmentScopeKey
 *   of ownOfflineAssessmentScope()). Under file:// every local HTML file of a
 *   browser profile shares one localStorage, and on http(s) several copies of
 *   the application can share one origin. The reminder state therefore
 *   follows the scope: one record per scope key inside the one stored value.
 *   A backup in scope A never clears the unbacked changes of scope B. Every
 *   state function takes the scope key explicitly; without one nothing is
 *   read or written (without its own scope there is no repository backup
 *   either).
 *
 * STATE
 *   One small JSON value in localStorage (BACKUP_REMINDER_KEY), outside the
 *   assessment document, like the other settings:
 *     { schema: 1, scopes: { [scopeKey]: { lastBackupAt, dirtySince,
 *       lastChangeAt, lastRemindedAt, changedBy, touchedAt } } }
 *   `dirtySince` is the first unbacked change, `lastChangeAt` the latest one
 *   (updated on every recorded change, from any tab or writer of the scope).
 *   `changedBy` names the pages (one random id per page load) that recorded
 *   the unbacked changes, at most MAX_CHANGE_WRITERS; null when unknown (more
 *   pages, no random source). Only a confirmed
 *   emergency file reads it: that file holds the memory of one page, never
 *   the edits of another tab.
 *   At most MAX_REMINDER_SCOPES scopes are kept (least recently touched goes
 *   first). A value with another schema is read as empty (worst case: one
 *   reminder more).
 *
 *   storage-key-policy lists the key in BACKUP_REMINDER_SETTING_KEYS: it never
 *   crosses a snapshot boundary, is not an assessment key for the storage
 *   gate, is removed by every local data reset (registry category BACKUPS) and
 *   is never offered for removal in the storage dialog. It is deliberately not
 *   project backup metadata: a reminder write during a full backup never
 *   reads as a changed assessment source. Writes are best
 *   effort: a full localStorage never breaks the application, the state then
 *   lives on for this page only.
 *
 *
 * KNOWN LIMIT
 *   Changes are taken from the working revision of the open analysis only.
 *   Mutations in the portfolio overview (delete, archive, import, restore)
 *   must call recordAssessmentChange() themselves.
 *
 * WHAT COUNTS AS A BACKUP
 *   Only a complete, current backup file restarts the cycle
 *   (persistence/full-backup.js countsAsCompleteBackup): not a partial export,
 *   not the saved state while saving fails or unsaved input exists, not an
 *   emergency file before the user confirmed that it was saved. A regular
 *   full backup counts once its download was offered: the browser does not
 *   report whether the user kept the file, so the result text asks the user
 *   to check it. A change made while the file was built is never cleared by
 *   it: the reminder loop takes the backed-up working revision as its
 *   baseline (takeBackupRevision), and a change recorded since the backup
 *   started (lastChangeAt >= startedAt, also by another tab or writer of the
 *   scope, also when the first unbacked change is older) stays pending. A
 *   confirmed emergency file counts only while every unbacked change was
 *   recorded by the page that exported it (`ownChangesOnly`).
 *
 * Loaded through the storage safeguard runtime.
 */

import { randomUuidV4OrNull } from '../utils/random-uuid.js';

export const BACKUP_REMINDER_KEY = 'riskfant_backup_reminder_v1';
export const BACKUP_REMINDER_SCHEMA = 1;
export const MAX_REMINDER_SCOPES = 32;
/** Pages named per scope in `changedBy`; one more makes the set unknown. */
export const MAX_CHANGE_WRITERS = 8;

const HOUR_MS = 60 * 60 * 1000;
export const FIRST_REMINDER_DELAY_MS = HOUR_MS;
export const CHANGE_REMINDER_MIN_AGE_MS = 24 * HOUR_MS;
export const REPEAT_REMINDER_MS = 7 * 24 * HOUR_MS;

/** Reminder rule for persistable storage (secure context). */
export const DEFAULT_REMINDER_RULE = Object.freeze({
  firstDelayMs: FIRST_REMINDER_DELAY_MS,
  backupMinAgeMs: CHANGE_REMINDER_MIN_AGE_MS,
  changeMinAgeMs: FIRST_REMINDER_DELAY_MS,
  repeatMs: REPEAT_REMINDER_MS,
});

/** Stricter rule when the storage cannot be made persistent (no secure
 * context: the browser may evict the origin, the backup file is the only
 * durable copy). */
export const STRICT_REMINDER_RULE = Object.freeze({
  firstDelayMs: HOUR_MS / 4,
  backupMinAgeMs: 4 * HOUR_MS,
  changeMinAgeMs: HOUR_MS / 4,
  repeatMs: 24 * HOUR_MS,
});

export const REMINDER_REASON = Object.freeze({
  NEVER: 'never',
  CHANGES: 'changes',
  WEEKLY: 'weekly',
});

const EMPTY_SCOPE_STATE = Object.freeze({
  lastBackupAt: null,
  dirtySince: null,
  lastChangeAt: null,
  lastRemindedAt: null,
  changedBy: Object.freeze([]),
});

function emptyScopeState() {
  return { ...EMPTY_SCOPE_STATE, changedBy: [] };
}

function timestamp(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function boundedId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : null;
}

const RESERVED_SCOPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Scope keys are assessmentScopeKey() strings; anything else is no scope.
 * Reserved object keys are never a scope (the stored value is user-writable). */
export function normalizeReminderScopeKey(value) {
  const key = boundedId(value);
  return key !== null && !RESERVED_SCOPE_KEYS.has(key) ? key : null;
}

/** Scope map without a prototype: no stored key can reach Object.prototype. */
function scopeMap(entries = []) {
  const map = Object.create(null);
  for (const [key, entry] of entries) map[key] = entry;
  return map;
}

/** Pages that recorded the unbacked changes: no change, no page; with a
 * change a non-empty list of distinct ids, otherwise null (unknown: an older
 * stored value, too many pages, damaged input). */
function changeWriters(value, dirtySince) {
  if (dirtySince === null) return [];
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_CHANGE_WRITERS) return null;
  const ids = [];
  for (const entry of value) {
    const id = boundedId(entry);
    if (id === null) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Normalises the reminder fields of one scope; damaged input is empty. */
export function normalizeBackupReminderState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyScopeState();
  const dirtySince = timestamp(value.dirtySince);
  const lastChangeAt = timestamp(value.lastChangeAt);
  return {
    lastBackupAt: timestamp(value.lastBackupAt),
    dirtySince,
    // No unbacked change, no latest change; never older than the first one.
    lastChangeAt:
      dirtySince === null
        ? null
        : lastChangeAt === null
          ? dirtySince
          : Math.max(lastChangeAt, dirtySince),
    lastRemindedAt: timestamp(value.lastRemindedAt),
    changedBy: changeWriters(value.changedBy, dirtySince),
  };
}

function emptyStore() {
  return { schema: BACKUP_REMINDER_SCHEMA, scopes: scopeMap() };
}

/** Normalises the stored value (all scopes); unknown input is empty. */
export function normalizeBackupReminderStore(value) {
  const store = emptyStore();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return store;
  if (value.schema !== BACKUP_REMINDER_SCHEMA) return store;
  const scopes =
    value.scopes && typeof value.scopes === 'object' && !Array.isArray(value.scopes)
      ? value.scopes
      : {};
  const entries = [];
  for (const [key, entry] of Object.entries(scopes)) {
    if (!normalizeReminderScopeKey(key) || !entry || typeof entry !== 'object') continue;
    entries.push([
      key,
      { ...normalizeBackupReminderState(entry), touchedAt: timestamp(entry.touchedAt) },
    ]);
  }
  entries.sort((a, b) => (b[1].touchedAt || 0) - (a[1].touchedAt || 0));
  for (const [key, entry] of entries.slice(0, MAX_REMINDER_SCOPES)) store.scopes[key] = entry;
  return store;
}

/**
 * Pure decision: is a reminder due at `now`?
 * @param {object} input the reminder fields of one scope
 * @param {number} [now]
 * @param {{ strict?: boolean }} [options] strict: the storage cannot be made
 *   persistent (STRICT_REMINDER_RULE)
 * @returns {{ due: boolean, reason: string|null, dueAt: number|null }}
 */
export function evaluateBackupReminder(input, now = Date.now(), { strict = false } = {}) {
  const state = normalizeBackupReminderState(input);
  if (state.dirtySince === null || !Number.isFinite(now))
    return { due: false, reason: null, dueAt: null };
  const rule = strict === true ? STRICT_REMINDER_RULE : DEFAULT_REMINDER_RULE;
  let reason;
  let dueAt;
  if (state.lastRemindedAt !== null && state.lastRemindedAt >= state.dirtySince) {
    reason = REMINDER_REASON.WEEKLY;
    dueAt = state.lastRemindedAt + rule.repeatMs;
  } else if (state.lastBackupAt === null) {
    reason = REMINDER_REASON.NEVER;
    dueAt = state.dirtySince + rule.firstDelayMs;
  } else {
    reason = REMINDER_REASON.CHANGES;
    dueAt = Math.max(
      state.lastBackupAt + rule.backupMinAgeMs,
      state.dirtySince + rule.changeMinAgeMs,
    );
  }
  return { due: now >= dueAt, reason, dueAt };
}

let cached = null;
// True while the in-page value holds a change the storage could not take.
let unsynced = false;

/** Whole stored value; the in-page copy wins when storage is unreadable or
 * the last write failed (the stored value is then older than this page). */
function readStore() {
  if (unsynced && cached) return structuredCopy(cached);
  try {
    const raw = localStorage.getItem(BACKUP_REMINDER_KEY);
    cached = normalizeBackupReminderStore(raw === null ? null : JSON.parse(raw));
  } catch {
    cached ||= emptyStore();
  }
  return structuredCopy(cached);
}

function structuredCopy(store) {
  return {
    schema: store.schema,
    scopes: scopeMap(Object.entries(store.scopes).map(([key, entry]) => [key, { ...entry }])),
  };
}

function writeStore(next) {
  cached = normalizeBackupReminderStore(next);
  try {
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify(cached));
    unsynced = false;
    return { ok: true };
  } catch (error) {
    unsynced = true;
    return { ok: false, reason: error?.name || 'write-failed' };
  }
}

const SCOPE_REQUIRED = Object.freeze({ ok: false, reason: 'scope-required' });

/** Reminder fields of one scope (empty without a scope). */
export function readBackupReminderState(scopeKey) {
  const key = normalizeReminderScopeKey(scopeKey);
  if (!key) return emptyScopeState();
  return normalizeBackupReminderState(readStore().scopes[key]);
}

/** Writes the fields of one scope; other scopes are kept as stored. */
function persistScope(scopeKey, fields, now) {
  const key = normalizeReminderScopeKey(scopeKey);
  if (!key) return { ...SCOPE_REQUIRED, state: emptyScopeState() };
  const store = readStore();
  const state = normalizeBackupReminderState({ ...store.scopes[key], ...fields });
  store.scopes[key] = { ...state, touchedAt: timestamp(now) || Date.now() };
  return { ...writeStore(store), state };
}

// Id of this page as a recorder of changes (one per page load, random, never
// derived from the time). null without a random source: every change of this
// page is then one of an unknown writer.
let pageWriterId;

/** Id under which this page records its changes (`changedBy`). */
export function ownChangeWriterId() {
  if (pageWriterId === undefined) pageWriterId = randomUuidV4OrNull();
  return pageWriterId;
}

/** `writers` plus `writer`: the same list when it names the writer already,
 * null when either is unknown or the list is full. */
function withWriter(writers, writer) {
  if (writers === null || writer === null) return null;
  if (writers.includes(writer)) return writers;
  return writers.length >= MAX_CHANGE_WRITERS ? null : [...writers, writer];
}

/** An assessment of this scope changed. The first change after a backup
 * sets `dirtySince` (`changed: true`); every change moves `lastChangeAt`, so a
 * backup that started before it never clears it (recordBackupCompleted).
 * `writerId` (this page by default) joins `changedBy`.
 * Callers record at most once per reminder tick (30 s) per tab. */
export function recordAssessmentChange({
  scopeKey,
  now = Date.now(),
  writerId = ownChangeWriterId(),
} = {}) {
  const state = readBackupReminderState(scopeKey);
  if (!normalizeReminderScopeKey(scopeKey)) return { ...SCOPE_REQUIRED, changed: false, state };
  const at = timestamp(now) || Date.now();
  const writer = boundedId(writerId);
  if (state.dirtySince !== null) {
    const changedBy = withWriter(state.changedBy, writer);
    const later = state.lastChangeAt === null || state.lastChangeAt < at;
    if (!later && changedBy === state.changedBy) return { ok: true, changed: false, state };
    return {
      ...persistScope(scopeKey, { ...(later ? { lastChangeAt: at } : {}), changedBy }, at),
      changed: false,
    };
  }
  return {
    ...persistScope(
      scopeKey,
      { dirtySince: at, lastChangeAt: at, changedBy: withWriter([], writer) },
      at,
    ),
    changed: true,
  };
}

/** Were all unbacked changes of `state` recorded by this page? */
function onlyOwnChanges(state) {
  if (state.dirtySince === null) return true;
  const own = ownChangeWriterId();
  return (
    own !== null &&
    Array.isArray(state.changedBy) &&
    state.changedBy.length > 0 &&
    state.changedBy.every((id) => id === own)
  );
}

/** Forget the recorded changes while nothing has been entered yet (the empty assessment of the first
 * start is no change to back up). Only changes this page recorded, and only before the first backup. */
export function forgetOwnChanges({ scopeKey, now = Date.now() } = {}) {
  const state = readBackupReminderState(scopeKey);
  if (state.dirtySince === null || state.lastBackupAt !== null || !onlyOwnChanges(state))
    return { ok: false, state };
  return persistScope(scopeKey, { dirtySince: null, lastChangeAt: null, changedBy: [] }, now);
}

// Working revision each scope's last counted backup holds (this page only:
// the revision is an in-page counter of the analysis state).
const backupRevisions = new Map();

/**
 * A complete backup file of this scope was offered: the cycle restarts.
 * `revision`: the working revision the file holds; the reminder loop takes it
 * as its baseline (takeBackupRevision), so a later edit is recorded again.
 * `startedAt`: a change recorded at or after this time (`lastChangeAt`, any
 * tab or writer of the scope) may be missing from the file and stays pending
 * (`dirtyKept`), whether or not a revision is given and however old the first
 * unbacked change is. The pending change then counts from `startedAt` at the
 * earliest (the older changes are in the file).
 * `ownChangesOnly`: the file holds this page's memory only (confirmed
 * emergency file). An unbacked change of another page, or of an unknown
 * writer, may be missing from it whenever it was recorded: nothing is
 * written (`ok: false`, `reason: 'foreign-change-pending'`) and the reminder
 * stays as it is (fail closed).
 */
export function recordBackupCompleted({
  scopeKey,
  now = Date.now(),
  startedAt,
  revision,
  ownChangesOnly = false,
} = {}) {
  const key = normalizeReminderScopeKey(scopeKey);
  const started = timestamp(startedAt);
  const state = readBackupReminderState(key);
  if (key && ownChangesOnly === true && !onlyOwnChanges(state))
    return { ok: false, reason: 'foreign-change-pending', dirtyKept: true, state };
  const dirtyKept =
    started !== null && state.lastChangeAt !== null && state.lastChangeAt >= started;
  // The pages of a kept change are not told apart: `changedBy` stays.
  const fields = dirtyKept
    ? { lastBackupAt: now, dirtySince: Math.max(state.dirtySince ?? started, started) }
    : {
        lastBackupAt: now,
        dirtySince: null,
        lastChangeAt: null,
        lastRemindedAt: null,
        changedBy: [],
      };
  const result = persistScope(key, fields, now);
  if (key && Number.isSafeInteger(revision)) backupRevisions.set(key, revision);
  return { ...result, dirtyKept };
}

/** Revision held by the last counted backup of this scope in this page, once
 * (null when none was recorded since the last call). */
export function takeBackupRevision(scopeKey) {
  const key = normalizeReminderScopeKey(scopeKey);
  if (!key || !backupRevisions.has(key)) return null;
  const revision = backupRevisions.get(key);
  backupRevisions.delete(key);
  return revision;
}

/** The reminder of this scope was shown or postponed. */
export function recordReminderShown({ scopeKey, now = Date.now() } = {}) {
  return persistScope(scopeKey, { lastRemindedAt: now }, now);
}

/** Test seam: forget the in-page copy. */
export function resetBackupReminderCacheForTests() {
  cached = null;
  unsynced = false;
  backupRevisions.clear();
}
