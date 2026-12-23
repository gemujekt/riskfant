/**
 * @file components/import-replace-confirm.js
 * @module components/import-replace-confirm
 *
 * Confirmation before an import replaces data of the open assessment.
 * Shows what is open and what the file contains, and
 * says honestly per storage lane how the current state can be recovered:
 *
 *   - 'checkpoint'  IndexedDB working window: an automatic restore point is
 *                   set before the replace (checkpointBeforeReplace('import')).
 *   - 'gdpr-backup' GDPR import: an automatic GDPR backup is created first.
 *   - 'manual'      localStorage lane and every other import: no automatic
 *                   restore point; only a backup the user creates restores it.
 *
 * DOM only through createElement/textContent and CSS classes (strict CSP).
 */

import { showModal } from './modal.js';
import { runtimeText } from '../core/runtime-i18n.js';

export const IMPORT_REPLACE_CONFIRM_ID = 'rkf-import-replace-confirm';

export const IMPORT_REPLACE_SCOPES = Object.freeze([
  'assessment',
  'euAiAct',
  'gdpr',
  'catalog',
  'compareBaseline',
]);

export const IMPORT_RECOVERY_MODES = Object.freeze(['checkpoint', 'gdpr-backup', 'manual']);

const BODY_FALLBACKS = Object.freeze({
  assessment: 'The import replaces the complete open assessment with the content of the file.',
  euAiAct: 'The import replaces the EU AI Act assessment of the open assessment.',
  gdpr: 'The import replaces the GDPR assessment and the system data of the open assessment.',
  catalog: 'The import replaces the threat catalog and clears all threat evaluations.',
  compareBaseline: 'The import replaces the comparison baseline that is currently loaded.',
});

function tr(key, fallback, params) {
  return runtimeText(key, fallback, params);
}

/**
 * Recovery hint of a lane. Exported so tests can prove that the localStorage
 * lane never promises an automatic restore point.
 * @param {string} recoveryMode
 * @param {{ backupAvailable?: boolean }} [options]
 * @returns {{ key: string, fallback: string }}
 */
export function recoveryHintFor(recoveryMode, { backupAvailable = false } = {}) {
  if (recoveryMode === 'checkpoint') {
    // The repository checkpoint exists, but no interface path restores it.
    // Do not mention it; point to a
    // user-owned backup instead.
    return backupAvailable
      ? {
          key: 'importReplace.recoveryCheckpoint',
          fallback:
            'The current state will be overwritten by the import. If you want to restore it later, choose “Back up and import”.',
        }
      : {
          key: 'importReplace.recoveryCheckpointNoBackup',
          fallback:
            'The current state will be overwritten by the import. If you want to restore it later, export it first.',
        };
  }
  if (recoveryMode === 'gdpr-backup') {
    // The automatic GDPR backup covers the GDPR answers only, not the system
    // data the import also replaces. Point to "Back up and import" only when
    // that button is offered.
    return backupAvailable
      ? {
          key: 'importReplace.recoveryGdprBackup',
          fallback:
            'Before the replace, the current GDPR answers are backed up (backup list in the “GDPR” section). The entries of System info are not included. Use “Back up and import” for that.',
        }
      : {
          key: 'importReplace.recoveryGdprBackupNoBackup',
          fallback:
            'Before the replace, the current GDPR answers are backed up (backup list in the “GDPR” section). The entries of System info are not included.',
        };
  }
  return backupAvailable
    ? {
        key: 'importReplace.recoveryManual',
        fallback:
          'There is no automatic restore point. Afterwards the current state can only be restored from a backup. Use "Back up and import" to save it first.',
      }
    : {
        key: 'importReplace.recoveryManualNoBackup',
        fallback:
          'There is no automatic restore point. Afterwards the current state can only be restored from a backup you created before.',
      };
}

function appendRow(list, label, value) {
  const text = value == null ? '' : String(value).trim();
  if (!text) return;
  const row = document.createElement('div');
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = text;
  row.append(term, detail);
  list.appendChild(row);
}

function describe(side) {
  const data = side && typeof side === 'object' ? side : {};
  return [data.name, data.version ? `(${data.version})` : ''].filter(Boolean).join(' ');
}

function buildContent({ scope, current, incoming, recoveryMode, backupAvailable }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'rkf-import-replace';

  const body = document.createElement('p');
  body.className = 'rkf-import-replace__body';
  body.textContent = tr(`importReplace.body.${scope}`, BODY_FALLBACKS[scope]);
  wrapper.appendChild(body);

  const summary = document.createElement('dl');
  summary.className = 'rkf-import-replace__summary';
  const unnamed = tr('importReplace.unnamed', 'Unnamed');
  appendRow(summary, tr('importReplace.current', 'Open now'), describe(current) || unnamed);
  appendRow(summary, tr('importReplace.incoming', 'From the file'), describe(incoming) || unnamed);
  if (incoming?.exportedAt) {
    appendRow(summary, tr('importReplace.exportedAt', 'Exported on'), incoming.exportedAt);
  }
  if (incoming?.fileName) {
    appendRow(summary, tr('importReplace.fileName', 'File'), incoming.fileName);
  }
  wrapper.appendChild(summary);

  const hint = recoveryHintFor(recoveryMode, { backupAvailable });
  const recovery = document.createElement('p');
  recovery.className = 'rkf-import-replace__recovery';
  recovery.dataset.recoveryMode = recoveryMode;
  recovery.textContent = tr(hint.key, hint.fallback);
  wrapper.appendChild(recovery);
  return wrapper;
}

/**
 * Ask before an import replaces data.
 * @param {object} options
 * @param {string} [options.scope] one of IMPORT_REPLACE_SCOPES
 * @param {{ name?: string, version?: string }} [options.current]
 * @param {{ name?: string, version?: string, exportedAt?: string, fileName?: string }} [options.incoming]
 * @param {string} [options.recoveryMode] one of IMPORT_RECOVERY_MODES
 * @param {boolean} [options.backupAvailable] offer "Back up and import"
 * @returns {Promise<'cancel'|'replace'|'backup-and-replace'>}
 */
export function confirmAssessmentReplacement({
  scope = 'assessment',
  current = {},
  incoming = {},
  recoveryMode = 'manual',
  backupAvailable = false,
} = {}) {
  const safeScope = IMPORT_REPLACE_SCOPES.includes(scope) ? scope : 'assessment';
  const safeMode = IMPORT_RECOVERY_MODES.includes(recoveryMode) ? recoveryMode : 'manual';
  if (typeof document === 'undefined') return Promise.resolve('cancel');
  return new Promise((resolve) => {
    let decided = '';
    let controller = null;
    const decide = (decision) => {
      if (decided) return;
      decided = decision;
      resolve(decision);
      controller?.close();
    };
    const buttons = [
      {
        label: tr('importReplace.cancel', 'Cancel'),
        class: 'secondary',
        onclick: () => decide('cancel'),
      },
    ];
    if (backupAvailable) {
      buttons.push({
        label: tr('importReplace.backupAndImport', 'Back up and import'),
        class: 'primary',
        onclick: () => decide('backup-and-replace'),
      });
    }
    buttons.push({
      label: tr('importReplace.replace', 'Replace'),
      class: 'danger',
      onclick: () => decide('replace'),
    });
    controller = showModal({
      id: IMPORT_REPLACE_CONFIRM_ID,
      title: tr('importReplace.title', 'Replace open data?'),
      content: buildContent({
        scope: safeScope,
        current,
        incoming,
        recoveryMode: safeMode,
        backupAvailable,
      }),
      buttons,
      // Escape, backdrop click and a language switch close the dialog: cancel.
      onClose: () => {
        if (!decided) {
          decided = 'cancel';
          resolve('cancel');
        }
      },
    });
  });
}
