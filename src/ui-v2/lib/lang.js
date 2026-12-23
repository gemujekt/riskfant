// Language of the interface. Resolution order, as in the shared application entry: URL ?lang=,
// the stored choice (saveState('language') -> riskfant_language, a global UI preference), the browser
// language, German.
// The language is fixed for one page load: every view and every module text is created once in it.
// Switching saves the choice, flushes pending changes and reloads the page.
import { setLanguage, getCurrentLanguage } from '../../core/i18n.js';
import { saveState, loadState } from '../../core/storage.js';
import { emptyText } from './empty.js';

const SUPPORTED = new Set(['de', 'en']);

export function initLanguage() {
  let chosen = null;
  try {
    const url = new URLSearchParams(window.location.search).get('lang');
    if (SUPPORTED.has(url)) chosen = url;
  } catch {
    /* no URL language */
  }
  if (!chosen) {
    try {
      const stored = loadState('language');
      if (SUPPORTED.has(stored)) chosen = stored;
    } catch {
      /* no stored language */
    }
  }
  if (!chosen)
    chosen = String(navigator.language || '')
      .toLowerCase()
      .startsWith('en')
      ? 'en'
      : 'de';
  setLanguage(chosen);
  // Hyphenation and screen readers follow the page language.
  try {
    document.documentElement.lang = chosen;
  } catch {
    /* no document */
  }
  return chosen;
}

/** Current language of the interface: 'de' or 'en'. */
export const lang = () => (getCurrentLanguage() === 'en' ? 'en' : 'de');
/** Locale for Intl formatting. English follows US conventions like the spelling (Nov 1, 2026). */
export const locale = () => (lang() === 'en' ? 'en-US' : 'de-DE');
/** Number with fixed decimals in the interface language (8,3 / 8.3). */
export const fmtNum = (n, digits = 1) =>
  n == null || Number.isNaN(Number(n))
    ? emptyText('value')
    : new Intl.NumberFormat(locale(), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(Number(n));
/** Language variant of a { de, en } object (copy objects of the shared modules). */
export const pick = (o) => (o ? (o[lang()] ?? o.de) : o);

/** Switch the language: save the choice, flush pending changes, reload. */
export async function switchLanguage(next, { flush } = {}) {
  if (!SUPPORTED.has(next) || next === lang()) return false;
  try {
    saveState('language', next);
  } catch {
    /* the URL parameter below still carries it */
  }
  try {
    await flush?.();
  } catch {
    /* the page lifecycle handler keeps unsaved changes */
  }
  const url = new URL(window.location.href);
  const hadParam = url.searchParams.has('lang');
  url.searchParams.delete('lang');
  // Same address with a hash is only a jump to the anchor, never a reload: reload explicitly then.
  if (hadParam) window.location.replace(url.toString());
  else window.location.reload();
  return true;
}
