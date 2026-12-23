/**
 * @file core/storage-inventory.js
 * @module core/storage-inventory
 *
 * Joins the two existing sources of truth into the one view the storage
 * pressure dialog needs: WHAT occupies local storage, and HOW MUCH.
 *
 *   - `portfolio/storage-registry.js` owns the categorisation (Art. 25/32
 *     GDPR) and its exact return shapes are
 *     pinned by `tests/test-storage-registry.mjs`. This module therefore
 *     deliberately CONSUMES it and never changes it - a deletion-path module
 *     is the wrong place to grow a reporting feature.
 *   - `core/storage-budget.js` owns the byte accounting.
 *
 * Rows are what the user can act on, not what the code stores. A project's
 * snapshot is one row with the project's own name; loose keys collapse into
 * their category so the dialog never asks the user to reason about key names.
 */

import { measureUsage } from './storage-budget.js';
import { STORAGE_CATEGORY, listKnownStorageEntries } from '../portfolio/storage-registry.js';
import { BACKUP_REMINDER_SETTING_KEYS } from './storage-key-policy.js';

/**
 * Emergency journal of unsaved input and its markers
 * (src/core/persistence/emergency-journal.js; registry category BACKUPS via
 * ASSESSMENT_RECOVERY_CONTROL_KEYS). Named here so the storage
 * dialog never offers them as a removable backup copy.
 */
export const UNSAVED_INPUT_JOURNAL_KEYS = new Set([
  'riskfant_assessment_emergency_journal_v1',
  'riskfant_assessment_emergency_journal_quarantine_v1',
  'riskfant_assessment_unsaved_marker_v1',
]);

/** Row kinds the dialog knows how to offer actions for. */
export const CONSUMER_KIND = Object.freeze({
  PROJECT: 'project',
  BACKUPS: 'backups',
  LIVE: 'live',
  TRANSIENT: 'transient',
  SETTINGS: 'settings',
  OTHER: 'other',
});

/**
 * Byte size per known storage key, categorised.
 * @returns {{ key: string, category: string, storage: string, bytes: number }[]}
 */
export function listKnownStorageEntriesWithSize() {
  const sizes = new Map(
    measureUsage().entries.map((entry) => [entry.physicalKey || entry.key, entry.bytes]),
  );
  return listKnownStorageEntries().map((entry) => ({
    ...entry,
    bytes: sizes.get(entry.physicalKey || entry.key) ?? 0,
  }));
}

/**
 * Total product bytes per category.
 * @returns {Record<string, number>}
 */
export function summarizeStorageBytes() {
  const totals = {
    [STORAGE_CATEGORY.ASSESSMENT]: 0,
    [STORAGE_CATEGORY.BACKUPS]: 0,
    [STORAGE_CATEGORY.TRANSIENT]: 0,
    [STORAGE_CATEGORY.SETTINGS]: 0,
  };
  for (const entry of listKnownStorageEntriesWithSize()) {
    totals[entry.category] = (totals[entry.category] || 0) + entry.bytes;
  }
  return totals;
}

/**
 * Builds the actionable "what occupies the space" rows, largest first.
 *
 * `projectResolver` maps a storage key to `{ id, name }` when the key is a
 * project's own snapshot cell. It is injected rather than imported so this
 * module stays independent of the portfolio; without a resolver nothing is
 * attributed to a project.
 *
 * @param {{ resolveProject?: (key: string) => ({id: string, name: string}|null) }} [options]
 * @returns {{ kind: string, label: string, bytes: number, projectId: string|null, keys: string[] }[]}
 */
export function buildStorageConsumers(options = {}) {
  const resolveProject =
    typeof options.resolveProject === 'function' ? options.resolveProject : null;
  const rows = new Map();

  const push = (id, kind, label, bytes, key, projectId = null) => {
    const existing = rows.get(id);
    if (existing) {
      existing.bytes += bytes;
      existing.keys.push(key);
      return;
    }
    rows.set(id, { kind, label, bytes, projectId, keys: [key] });
  };

  for (const entry of listKnownStorageEntriesWithSize()) {
    if (entry.bytes === 0) continue;

    if (entry.category === STORAGE_CATEGORY.ASSESSMENT) {
      const project = resolveProject ? resolveProject(entry.key) : null;
      if (project) {
        push(
          `project:${project.id}`,
          CONSUMER_KIND.PROJECT,
          project.name,
          entry.bytes,
          entry.key,
          project.id,
        );
      } else {
        // The shared live working window and any assessment key outside a
        // project cell. It belongs to whatever is currently open and must not
        // be offered for deletion as if it were an archived assessment.
        push('live', CONSUMER_KIND.LIVE, 'live', entry.bytes, entry.key);
      }
      continue;
    }

    // The emergency journal of unsaved input is reset with the backups
    // but is work in progress of the open assessment: never a removable
    // backup copy, listed with the (non-removable) open assessment.
    if (UNSAVED_INPUT_JOURNAL_KEYS.has(entry.key)) {
      push('live', CONSUMER_KIND.LIVE, 'live', entry.bytes, entry.key);
      continue;
    }
    // The backup reminder state is reset with the backups but is no backup
    // copy: removing it from here would silence the reminder for changes that
    // are not backed up yet. It is listed with the (non-removable) settings.
    if (
      entry.category === STORAGE_CATEGORY.BACKUPS &&
      !BACKUP_REMINDER_SETTING_KEYS.has(entry.key)
    ) {
      push('backups', CONSUMER_KIND.BACKUPS, 'backups', entry.bytes, entry.key);
      continue;
    }
    if (entry.category === STORAGE_CATEGORY.TRANSIENT) {
      push('transient', CONSUMER_KIND.TRANSIENT, 'transient', entry.bytes, entry.key);
      continue;
    }
    push('settings', CONSUMER_KIND.SETTINGS, 'settings', entry.bytes, entry.key);
  }

  return [...rows.values()].sort((a, b) => b.bytes - a.bytes);
}
