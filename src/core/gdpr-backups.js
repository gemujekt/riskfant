/**
 * @file core/gdpr-backups.js
 * @module core/gdpr-backups
 *
 * Owner of DSGVO/GDPR backup and restore. Backups are kept as a short list of
 * restore points (`{ date, reason, data: { a, c, sec } }`) in the working
 * document.
 */

import { rkfConfirm } from '../components/confirm.js';
import { safeToast } from '../export/utils.js';
import { getCurrentLanguage, t } from './i18n.js';
import { GDPR_SECTION_KEYS, normalizeGdprState, readGdprAnswerBundle } from './dsgvo-state.js';
import { readGdprRuntimeState } from './dsgvo-runtime-state.js';
import { restoreModernGdprRuntime } from './dsgvo-runtime.js';
import { createWorkingDocumentStorage } from './persistence/assessment-store.js';

export const GDPR_BACKUP_STORAGE_KEY = 'riskfant.gdpr.v1.backup';
export const GDPR_BACKUP_MAX = 5;

// The backup list is a cell of the working document; writes are document
// commits (failures reported).
let workingStorage = null;

function defaultStorage() {
  workingStorage ||= createWorkingDocumentStorage({ source: 'gdpr-backups' });
  return workingStorage;
}

function cloneJson(value) {
  if (!value || typeof value !== 'object') return {};
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return { ...value };
  }
}

function isPlainObject(value) {
  return !!(value && typeof value === 'object' && !Array.isArray(value));
}

function hasBackupData(bundle) {
  return !!(
    bundle &&
    isPlainObject(bundle) &&
    (Object.keys(bundle.answers || {}).length > 0 || Object.keys(bundle.comments || {}).length > 0)
  );
}

function localized(de, en) {
  return getCurrentLanguage() === 'en' ? en : de;
}

function text(key, fallbackDe, fallbackEn = fallbackDe) {
  const value = t(key);
  return value && value !== key ? value : localized(fallbackDe, fallbackEn);
}

function sectionFromState(state = {}) {
  const section = typeof state.section === 'string' ? state.section : '';
  if (GDPR_SECTION_KEYS.includes(section)) return section;

  const currentSection = state.currentSection;
  if (typeof currentSection === 'string' && GDPR_SECTION_KEYS.includes(currentSection))
    return currentSection;
  const currentIndex = Number(currentSection);
  if (
    Number.isInteger(currentIndex) &&
    currentIndex >= 0 &&
    currentIndex < GDPR_SECTION_KEYS.length
  ) {
    return GDPR_SECTION_KEYS[currentIndex];
  }
  return 'scope';
}

function dateFromNow(now) {
  const value = typeof now === 'function' ? now() : now;
  if (value instanceof Date) return value;
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function parseBackupList(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter(isPlainObject) : [];
  } catch {
    return [];
  }
}

function writeGdprBackups(backups, storage = defaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(GDPR_BACKUP_STORAGE_KEY, JSON.stringify(backups));
    return true;
  } catch (err) {
    console.warn('[RKF-DSGVO] Backup write failed:', err);
    return false;
  }
}

export function readGdprBackups(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    return parseBackupList(storage.getItem(GDPR_BACKUP_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function createGdprBackup(reason = 'manual', options = {}) {
  const {
    storage = defaultStorage(),
    state = readGdprRuntimeState({ warnMessage: '[RKF-DSGVO] Backup state read failed:' }),
    now,
  } = options;
  if (!state || !storage) return null;

  const bundle = readGdprAnswerBundle(state);
  if (!hasBackupData(bundle)) return null;

  const entry = {
    date: dateFromNow(now).toISOString(),
    reason: reason || 'manual',
    data: {
      a: cloneJson(bundle.answers),
      c: cloneJson(bundle.comments),
      sec: sectionFromState(state),
    },
  };
  const backups = [entry, ...readGdprBackups(storage)].slice(0, GDPR_BACKUP_MAX);
  writeGdprBackups(backups, storage);
  return entry;
}

function stateFromBackup(entry) {
  const data = isPlainObject(entry?.data) ? entry.data : {};
  const section = typeof data.sec === 'string' ? data.sec : '';
  const sectionIndex = GDPR_SECTION_KEYS.indexOf(section);
  return normalizeGdprState({
    answers: isPlainObject(data.a) ? data.a : {},
    comments: isPlainObject(data.c) ? data.c : {},
    section: section || 'scope',
    currentSection: sectionIndex >= 0 ? sectionIndex : 0,
  });
}

export function restoreGdprBackup(index, options = {}) {
  const { storage = defaultStorage(), render = true, persist = true } = options;
  const backupIndex = Number(index);
  if (!Number.isInteger(backupIndex) || backupIndex < 0) return false;

  const entry = readGdprBackups(storage)[backupIndex];
  if (!entry) return false;
  const state = stateFromBackup(entry);
  restoreModernGdprRuntime(state, {
    render,
    persist,
    source: 'gdpr-backups:restore',
  });
  return true;
}

function formatBackupDate(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value || '');
  try {
    return parsed.toLocaleString(getCurrentLanguage() === 'de' ? 'de-DE' : 'en-GB');
  } catch {
    return parsed.toISOString();
  }
}

function reasonLabel(reason) {
  const key = `gdpr.backup.reason.${reason || 'manual'}`;
  const value = t(key);
  return value && value !== key ? value : String(reason || 'manual');
}

function restoreWithConfirm(index, options) {
  rkfConfirm({
    title: text('gdpr.backup.restoreTitle', 'Sicherung wiederherstellen', 'Restore Backup'),
    body: text(
      'gdpr.backup.restoreBody',
      'Aktuelle Daten werden mit der Sicherung überschrieben. Fortfahren?',
      'Current data will be overwritten with the backup. Continue?',
    ),
    icon: 'warn',
    confirmLabel: text('gdpr.backup.restoreConfirm', 'Wiederherstellen', 'Restore'),
    cancelLabel: text('toast.modalCancel', 'Abbrechen', 'Cancel'),
    confirmClass: 'primary',
    onConfirm() {
      if (restoreGdprBackup(index, options)) {
        safeToast(
          text('gdpr.backup.restored', 'Sicherung wiederhergestellt ✓', 'Backup restored ✓'),
          'success',
        );
        renderGdprBackupList(options.target, options);
      }
    },
  });
}

export function renderGdprBackupList(target = 'gdpr-backup-list', options = {}) {
  if (typeof document === 'undefined') return false;
  const element = typeof target === 'string' ? document.getElementById(target) : target;
  if (!element) return false;

  const storage = options.storage || defaultStorage();
  const backups = readGdprBackups(storage);
  element.innerHTML = '';

  if (!backups.length) {
    const empty = document.createElement('div');
    empty.className = 'dsgvo-backup-empty';
    empty.textContent = text(
      'gdpr.backup.none',
      'Keine Sicherungen vorhanden.',
      'No backups available.',
    );
    element.appendChild(empty);
    return true;
  }

  backups.forEach((backup, index) => {
    const row = document.createElement('div');
    row.className = 'dsgvo-backup-row';

    const meta = document.createElement('div');
    meta.className = 'dsgvo-backup-meta';
    const date = document.createElement('strong');
    date.textContent = formatBackupDate(backup.date);
    const reason = document.createElement('span');
    reason.textContent = reasonLabel(backup.reason);
    meta.append(date, reason);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ec-btn ec-btn-dark dsgvo-backup-restore-btn';
    button.textContent = text('gdpr.backup.restoreBtn', 'Wiederherstellen', 'Restore');
    button.addEventListener('click', () =>
      restoreWithConfirm(index, {
        ...options,
        storage,
        target,
      }),
    );

    row.append(meta, button);
    element.appendChild(row);
  });
  return true;
}
