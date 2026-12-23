/**
 * Way out of the storage-authority screen when the repository is gone
 * (`storage-authority-repository-missing`): the browser removed the database
 * and kept the marker in localStorage. The user acknowledges that the data of
 * this browser profile cannot be restored here and restarts with an empty
 * storage; resetLostRepositoryMarker re-verifies the absence and removes only
 * the marker.
 */
import './storage-authority-reset.css';
import { STORAGE_LIFECYCLE_COPY as LIFECYCLE_COPY } from '../../i18n/storage-authority.js';
import { resetLostRepositoryMarker } from './storage-authority.js';

export function createRepositoryResetControl({
  failure,
  language,
  reset = (scope) =>
    resetLostRepositoryMarker({
      scope,
      assertOwnership: () => globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.(),
    }),
  reload = () => globalThis.location.reload(),
} = {}) {
  const copy = LIFECYCLE_COPY[language] || LIFECYCLE_COPY.en;
  const section = document.createElement('section');
  section.dataset.storageAuthorityReset = '';
  const title = document.createElement('h2');
  title.textContent = copy.resetTitle;
  const confirm = document.createElement('label');
  confirm.className = 'rkf-storage-reset-confirm';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.dataset.storageAuthorityResetConfirm = '';
  const confirmText = document.createElement('span');
  confirmText.textContent = copy.resetConfirm;
  confirm.append(checkbox, confirmText);
  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'is-primary';
  action.dataset.storageAuthorityResetAction = '';
  action.textContent = copy.resetAction;
  action.disabled = true;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  checkbox.addEventListener('change', () => {
    action.disabled = !checkbox.checked;
  });
  action.addEventListener('click', async () => {
    if (action.disabled || !checkbox.checked) return;
    action.disabled = checkbox.disabled = true;
    status.textContent = copy.resetRunning;
    let result;
    try {
      result = await reset(failure?.scope);
    } catch (error) {
      // The raw exception text belongs in the console, not in the status line.
      console.warn('[RKF] storage-authority reset failed:', error);
      result = { ok: false, reason: 'storage-authority-reset-failed' };
    }
    // An existing database means the screen is outdated: the next start
    // decides again, exactly like a reload.
    if (result?.ok || result?.reason === 'storage-authority-reset-repository-present') {
      section.dataset.storageAuthorityResetDone = 'true';
      status.textContent = copy.resetDone;
      reload();
      return;
    }
    const code = String(result?.reason || 'storage-authority-reset-failed').slice(0, 100);
    const supportCode = (copy.supportCode || 'Error code: {code}').replace(
      '{code}',
      code,
    );
    status.textContent = `${copy.resetFailed} (${supportCode})`;
    action.disabled = checkbox.disabled = false;
  });
  section.append(title, confirm, action, status);
  return section;
}
