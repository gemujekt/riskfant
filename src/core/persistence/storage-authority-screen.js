/** Storage-authority screen. No restore or reset is safe here, with one
 * exception: a repository the browser removed (`storage-authority-repository-
 * missing`) offers the acknowledged restart with an empty storage
 * (storage-authority-reset.js; the absence is verified again on the click).
 * Every other lock adds the read-only repository rescue
 * (storage-authority-rescue.js).
 */
import './storage-authority-screen.css';
import { mountEarlyBrandLockup } from '../../brand/early-brand-lockup.js';

import {
  STORAGE_AUTHORITY_COPY as COPY,
  STORAGE_AUTHORITY_RESCUE_COPY as RESCUE_COPY,
} from '../../i18n/storage-authority.js';

export function preferredLanguage() {
  try {
    const query = new URLSearchParams(location.search).get('lang');
    if (query === 'de' || query === 'en') return query;
    const stored = String(localStorage.getItem('riskfant_language') || '').replace(/^"|"$/g, '');
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // Rendering works even when access to storage is denied.
  }
  return navigator.language?.startsWith('de') ? 'de' : 'en';
}

export function mountStorageAuthorityRecovery(failure, { language = preferredLanguage() } = {}) {
  const copy = COPY[language] || COPY.en;
  globalThis.__RKF_APP_BOOTED__ = false;
  document.documentElement.dataset.rkfBootState = 'recovery';
  document.documentElement.dataset.storageAuthorityBlocked = 'true';
  document.documentElement.lang = language;
  document.documentElement.classList.remove('rkf-boot-pending');
  document.body.className = 'rkf-boot-recovery-body';
  const main = document.createElement('main');
  main.className = 'rkf-boot-recovery';
  main.setAttribute('aria-labelledby', 'storage-authority-title');
  const card = document.createElement('section');
  card.className = 'rkf-boot-recovery-card';
  const brand = document.createElement('div');
  const title = document.createElement('h1');
  title.id = 'storage-authority-title';
  title.tabIndex = -1;
  // A repository the browser removed: the general warning ("do not clear
  // browser data") and the retry (no reload under file://) do not fit; the
  // reset control below is the way out.
  const missing = failure?.reason === 'storage-authority-repository-missing';
  title.textContent = missing ? copy.missingTitle : copy.title;
  card.append(brand, title);
  const unavailable = failure?.reason === 'storage-authority-unavailable';
  const paragraphs = [
    unavailable ? copy.unavailableBody : copy.body,
    unavailable ? copy.unavailableNext : copy.next,
    ...(missing ? [] : [copy.warning]),
  ].map((text) => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    card.appendChild(paragraph);
    return paragraph;
  });
  const code = document.createElement('p');
  code.className = 'rkf-boot-recovery-code';
  code.textContent = `${copy.code}: ${String(failure?.reason || 'storage-authority-unavailable').slice(0, 100)}`;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.dataset.storageAuthorityRetry = '';
  retry.textContent = copy.retry;
  retry.hidden = missing;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  retry.addEventListener('click', () => {
    if (location.protocol === 'file:') status.textContent = copy.file;
    else location.reload();
  });
  const languages = document.createElement('div');
  languages.className = 'rkf-boot-recovery-language';
  languages.setAttribute('role', 'group');
  languages.setAttribute('aria-label', copy.language);
  for (const next of ['de', 'en']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = next.toUpperCase();
    button.setAttribute('aria-pressed', String(language === next));
    button.addEventListener('click', () =>
      mountStorageAuthorityRecovery(failure, { language: next }),
    );
    languages.appendChild(button);
  }
  card.append(code, retry, status, languages);
  main.appendChild(card);
  document.body.replaceChildren(main);
  document.body.onclick = null;
  mountEarlyBrandLockup(brand);
  title.focus({ preventScroll: true });
  // The read-only repository rescue. A failed export reports itself; the
  // rescue never unlocks the application.
  void import('./storage-authority-rescue.js')
      .then((rescue) => {
        if (!code.isConnected) return;
        // Reasons of the IndexedDB boot carry their own explanation.
        rescue.applyRepositoryFailureCopy?.({
          failure,
          language,
          body: paragraphs[0],
          next: paragraphs[1],
        });
        // A lost repository leaves nothing to rescue: the way out is the
        // acknowledged restart with an empty storage instead.
        if (failure?.reason === 'storage-authority-repository-missing') {
          void import('./storage-authority-reset.js').then((reset) => {
            if (code.isConnected)
              code.after(reset.createRepositoryResetControl({ failure, language }));
          });
          return;
        }
        rescue.mountRepositoryRescue({ anchor: code, language, retry, status, languages });
      })
      .catch((error) => {
        // The rescue is the only way out here: a failed load must be visible.
        if (!code.isConnected) return;
        const rescueCopy = RESCUE_COPY[language] || RESCUE_COPY.en;
        status.textContent = `${rescueCopy.rescueUnavailable} (${String(error?.name || 'rescue-load-failed').slice(0, 100)})`;
      });
}
