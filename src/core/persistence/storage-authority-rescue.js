/** Read-only repository rescue for the storage-authority screen. It exports
 * the readable repository records of this build's own scope to a file and
 * lets the user verify the saved download. It never writes to the database,
 * changes the marker or unlocks the application.
 */
import './storage-authority-rescue.css';
import {
  STORAGE_AUTHORITY_RESCUE_COPY as RESCUE_COPY,
  STORAGE_LIFECYCLE_COPY as LIFECYCLE_COPY,
} from '../../i18n/storage-authority.js';
import { exportOfflineRepositoryRescue } from './offline-repository-rescue.js';
import { buildRiskfantAssessmentScope } from './storage-authority.js';
import { REPOSITORY_BACKUP_LIMITS } from '../recovery/repository-backup-format.js';

/** This build's own repository scope; null (no rescue) instead of a
 * fallback to a shared scope. */
function buildScope() {
  return buildRiskfantAssessmentScope();
}

// Lock reasons of the repository boot and their screen copy.
const FAILURE_COPY = Object.freeze({
  'storage-authority-writer-conflict': ['screenWriterConflictBody', 'screenWriterConflictNext'],
  'storage-authority-document-corrupt': ['screenDocumentCorruptBody', 'screenDocumentCorruptNext'],
  'storage-authority-format-newer': ['screenFormatNewerBody', 'screenFormatNewerNext'],
  'storage-authority-quarantine-failed': [
    'screenQuarantineFailedBody',
    'screenQuarantineFailedNext',
  ],
  'storage-authority-repository-missing': [
    'screenRepositoryMissingBody',
    'screenRepositoryMissingNext',
  ],
});
// Every other repository lock uses the repository text; only an unavailable
// storage ('storage-authority-unavailable') keeps the generic screen text.
const REPOSITORY_GENERIC_COPY = Object.freeze([
  'screenRepositoryGenericBody',
  'screenRepositoryGenericNext',
]);

/** Replace the generic screen text for a lock reason of the repository boot. */
export function applyRepositoryFailureCopy({ failure, language, body, next }) {
  const reason = String(failure?.reason || '');
  const keys =
    FAILURE_COPY[reason] ||
    (reason === 'storage-authority-unavailable' ? null : REPOSITORY_GENERIC_COPY);
  if (!keys) return false;
  const copy = LIFECYCLE_COPY[language] || LIFECYCLE_COPY.en;
  if (body) body.textContent = copy[keys[0]];
  if (next) next.textContent = copy[keys[1]];
  return true;
}

/**
 * File name of the emergency backup in the scheme of every other backup
 * (`riskfant_<Label>_<YYYY-MM-DD_HH-mm-ss>.json`, export/utils.js
 * buildPortfolioFilename). Built here because the lock screen loads without
 * the export modules.
 */
function rescueFileName(label, now = new Date()) {
  const two = (value) => String(value).padStart(2, '0');
  const date = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-');
  const time = [two(now.getHours()), two(now.getMinutes()), two(now.getSeconds())].join('-');
  return `riskfant_${label}_${date}_${time}.json`;
}

// The last backup of this page. A language switch re-renders the screen and
// remounts this section; the verification step must survive it.
let lastBackup = null;

export function mountRepositoryRescue({ anchor, language, retry, status, languages, scope }) {
  const copy = RESCUE_COPY[language] || RESCUE_COPY.en;
  const rescue = document.createElement('section');
  const rescueTitle = document.createElement('h2');
  rescueTitle.textContent = copy.rescueTitle;
  const rescueScope = document.createElement('p');
  rescueScope.textContent = copy.rescueScope;
  const backup = document.createElement('button');
  backup.type = 'button';
  backup.className = 'is-primary';
  backup.dataset.storageAuthorityBackup = '';
  backup.textContent = copy.backup;
  const verify = document.createElement('button');
  verify.type = 'button';
  verify.dataset.storageAuthorityVerify = '';
  verify.textContent = copy.verify;
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.dataset.storageAuthorityFile = '';
  const filename = document.createElement('p');
  filename.textContent = copy.noFile;
  filename.id = 'storage-authority-filename';
  verify.setAttribute('aria-describedby', filename.id);
  let candidate = lastBackup;
  verify.disabled = !candidate;
  const startedText = (backupResult) =>
    backupResult.partial
      ? copy.downloadStartedPartial.replace('{count}', String(backupResult.omitted))
      : copy.downloadStarted;
  if (candidate && !status.textContent) status.textContent = startedText(candidate);
  const busy = (value) => {
    backup.disabled = retry.disabled = value;
    verify.disabled = value || !candidate;
    for (const button of languages.querySelectorAll('button')) button.disabled = value;
  };
  backup.addEventListener('click', async () => {
    if (backup.disabled) return;
    candidate = lastBackup = null;
    file.value = '';
    filename.textContent = copy.noFile;
    busy(true);
    status.textContent = copy.preparing;
    let url, link;
    try {
      /* global __RKF_BRAND__ */
      const appVersion =
        typeof __RKF_BRAND__ !== 'undefined'
          ? String(__RKF_BRAND__?.meta?.version || 'unknown')
          : 'unknown';
      const result = await exportOfflineRepositoryRescue({
        scope: scope || buildScope(),
        appVersion,
      });
      if (!result.ok) throw new Error(result.reason);
      url = URL.createObjectURL(
        new Blob([result.text], { type: 'application/json;charset=utf-8' }),
      );
      link = document.createElement('a');
      link.href = url;
      link.download = rescueFileName(copy.fileLabel);
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      candidate = lastBackup = {
        text: result.text,
        partial: result.partial === true,
        omitted: result.omitted,
      };
      status.textContent = startedText(candidate);
    } catch (error) {
      status.textContent =
        copy.backupFailed + ' (' + String(error?.message || 'storage-failed').slice(0, 100) + ')';
    } finally {
      link?.remove();
      if (url) setTimeout(() => URL.revokeObjectURL(url), 30_000);
      busy(false);
    }
  });
  verify.addEventListener('click', () => {
    file.value = '';
    file.click();
  });
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    if (!selected || candidate === null) return;
    filename.textContent = selected.name;
    busy(true);
    try {
      const matches =
        selected.size <= REPOSITORY_BACKUP_LIMITS.fileBytes &&
        (await selected.text()) === candidate.text;
      // An incomplete backup is never confirmed with the text of a complete one.
      status.textContent = !matches
        ? copy.mismatch
        : candidate.partial
          ? copy.verifiedPartial.replace('{count}', String(candidate.omitted))
          : copy.verified;
    } catch {
      status.textContent = copy.mismatch;
    } finally {
      busy(false);
    }
  });
  const actions = document.createElement('div');
  actions.className = 'rkf-boot-recovery-actions';
  actions.append(backup, verify);
  rescue.append(rescueTitle, rescueScope, actions, file, filename);
  anchor.after(rescue);
  return rescue;
}
