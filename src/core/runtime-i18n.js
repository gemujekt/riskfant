/**
 * @file core/runtime-i18n.js
 * @module core/runtime-i18n
 *
 * Small helper for user-visible runtime messages such as toasts and modal
 * button labels. It resolves through the active i18n bridge first, then the
 * modular i18n module, and only then falls back to a language-aware fallback.
 */

import { getCurrentLanguage, t } from './i18n.js';

const SUPPORTED_LANGUAGES = new Set(['de', 'en']);
const I18N_KEY_PATTERN = /^[a-z][\w-]*(?:\.[\w-]+)+$/i;

function bridge() {
  try {
    return typeof window !== 'undefined' ? window.__RKF_I18N__ : null;
  } catch {
    return null;
  }
}

export function runtimeLanguage() {
  const candidates = [];
  try { candidates.push(bridge()?.currentLanguage); } catch { /* ignore */ }
  try { candidates.push(getCurrentLanguage()); } catch { /* ignore */ }

  for (const lang of candidates) {
    if (SUPPORTED_LANGUAGES.has(lang)) return lang;
  }
  return 'en';
}

function interpolate(text, params = {}) {
  const value = text == null ? '' : String(text);
  if (!params || typeof params !== 'object' || Object.keys(params).length === 0) return value;
  return value.replace(/\{(\w+)\}/g, (match, key) => (
    params[key] !== undefined ? String(params[key]) : match
  ));
}

export function localizedFallback(fallback = '', params = {}) {
  if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
    const lang = runtimeLanguage();
    return interpolate(
      fallback[lang] ?? fallback.de ?? fallback.en ?? fallback.default ?? '',
      params,
    );
  }
  return interpolate(fallback, params);
}

export function runtimeText(key, fallback = '', params = {}) {
  const cleanKey = key == null ? '' : String(key).trim();
  if (cleanKey) {
    try {
      const i18n = bridge();
      if (i18n && typeof i18n.t === 'function') {
        const value = i18n.t(cleanKey, params);
        if (value && value !== cleanKey) return value;
      }
    } catch { /* fall through to modular t() */ }

    try {
      const value = t(cleanKey, params);
      if (value && value !== cleanKey) return value;
    } catch { /* fall through to fallback */ }
  }

  return localizedFallback(fallback, params) || cleanKey;
}

export function runtimeMessage(key, fallback = '', params = {}) {
  return { key, fallback, params };
}

export function isI18nKey(value) {
  return I18N_KEY_PATTERN.test(String(value || '').trim());
}

export function resolveRuntimeText(value, defaultKey = '', defaultFallback = '', params = {}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return runtimeText(
      value.key ?? value.i18nKey ?? defaultKey,
      value.fallback ?? defaultFallback,
      value.params ?? params,
    );
  }

  const raw = value == null ? '' : String(value).trim();
  if (!raw) return runtimeText(defaultKey, defaultFallback, params);
  if (isI18nKey(raw)) return runtimeText(raw, defaultFallback || raw, params);
  return raw;
}
