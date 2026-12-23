/** "Browser not supported" screen. Rendered instead of the application
 * when IndexedDB is missing or unusable (browser-support.js). A missing
 * crypto.subtle or crypto.randomUUID() (plain http) never leads here: both
 * have fallbacks. Nothing is read, written or deleted; same early layout as
 * the storage-authority screen.
 */
import './storage-authority-screen.css';
import { mountEarlyBrandLockup } from '../../brand/early-brand-lockup.js';
import {
  STORAGE_SAFEGUARD_COPY as COPY,
  formatSafeguardCopy,
} from '../../i18n/storage-safeguard.js';
import { MANDATORY_BROWSER_FUNCTIONS } from './browser-support.js';

function preferredLanguage() {
  try {
    const query = new URLSearchParams(location.search).get('lang');
    if (query === 'de' || query === 'en') return query;
    // Language settings only (constant keys), never assessment data.
    const stored = String(localStorage.getItem('riskfant_language') || '').replace(/^"|"$/gu, '');
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // Rendering works even when access to storage is denied.
  }
  return navigator.language?.startsWith('de') ? 'de' : 'en';
}

/** Names of the refused functions, with the probe's reason when IndexedDB is
 * present but rejected its enumeration. */
function refusedFunctions(verdict) {
  const missing = (verdict?.missing || []).filter((name) =>
    MANDATORY_BROWSER_FUNCTIONS.includes(name),
  );
  if (verdict?.unusable)
    missing.push(`indexedDB.databases() (${String(verdict.unusable).slice(0, 80)})`);
  return missing;
}

/** Early screen: the application is not started. */
export function mountBrowserUnsupportedScreen(verdict, { language = preferredLanguage() } = {}) {
  const copy = COPY[language] || COPY.en;
  globalThis.__RKF_APP_BOOTED__ = false;
  document.documentElement.dataset.rkfBootState = 'recovery';
  document.documentElement.dataset.browserUnsupported = 'true';
  document.documentElement.lang = language;
  document.documentElement.classList.remove('rkf-boot-pending');
  document.body.className = 'rkf-boot-recovery-body';
  const main = document.createElement('main');
  main.className = 'rkf-boot-recovery';
  main.setAttribute('aria-labelledby', 'browser-unsupported-title');
  const card = document.createElement('section');
  card.className = 'rkf-boot-recovery-card';
  const brand = document.createElement('div');
  const title = document.createElement('h1');
  title.id = 'browser-unsupported-title';
  title.tabIndex = -1;
  title.textContent = copy.unsupportedTitle;
  card.append(brand, title);
  const refused = refusedFunctions(verdict);
  for (const text of [copy.unsupportedBody, copy.unsupportedNext, copy.unsupportedData]) {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    card.appendChild(paragraph);
  }
  const code = document.createElement('p');
  code.className = 'rkf-boot-recovery-code';
  code.dataset.browserUnsupportedMissing = refused.join(',');
  code.textContent = formatSafeguardCopy(copy.unsupportedMissing, {
    list: refused.join(', ') || '-',
  });
  card.appendChild(code);
  const languages = document.createElement('div');
  languages.className = 'rkf-boot-recovery-language';
  languages.setAttribute('role', 'group');
  languages.setAttribute('aria-label', copy.unsupportedLanguage);
  for (const next of ['de', 'en']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = next.toUpperCase();
    button.setAttribute('aria-pressed', String(language === next));
    button.addEventListener('click', () =>
      mountBrowserUnsupportedScreen(verdict, { language: next }),
    );
    languages.appendChild(button);
  }
  card.appendChild(languages);
  main.appendChild(card);
  document.body.replaceChildren(main);
  document.body.onclick = null;
  mountEarlyBrandLockup(brand);
  title.focus({ preventScroll: true });
  return main;
}
