/**
 * @file i18n.js
 * @module core/i18n
 * @description Internationalization engine with lazy loading and DOM translation.
 *
 * Supports 'de', 'en' with default language 'en'.
 * Provides translation lookup with interpolation, DOM-based translation via [data-i18n],
 * and language change events.
 *
 * Security: data-i18n-html content is sanitized with DOMPurify (from
 * utils/sanitize.js) before innerHTML injection. DOMPurify defends against mXSS,
 * mutation attacks and namespace confusion; the `style` attribute is stripped to
 * close a CSS injection vector.
 *
 * @example
 * import { setLanguage, t, applyI18N, registerTranslations } from './core/i18n.js';
 *
 * registerTranslations('de', { 'greeting': 'Hallo', 'welcome': 'Willkommen, {name}!' });
 * t('greeting');              // 'Hallo'
 * t('welcome', { name: 'Team' }); // 'Willkommen, Team!'
 * setLanguage('en');
 * applyI18N(document.body);
 */

import { emit } from './events.js';
import { sanitizeHtml } from '../utils/sanitize.js';

// ─── Configuration ────────────────────────────────────────────────────────────

/** Supported language codes */
const SUPPORTED_LANGUAGES = new Set(['de', 'en']);

/** Default fallback language */
const DEFAULT_LANGUAGE = 'en';

// ─── State ────────────────────────────────────────────────────────────────────

/** @type {string} */
let currentLanguage = DEFAULT_LANGUAGE;

function syncDocumentLanguage(lang = currentLanguage) {
  if (typeof document === 'undefined') return;
  if (!document.documentElement) return;
  document.documentElement.lang = lang;
}

syncDocumentLanguage(currentLanguage);

/**
 * Translation store: languageCode → { translationKey: value }
 * @type {Map<string, Record<string, string>>}
 */
const translations = new Map();

// Initialize empty stores for all supported languages
for (const lang of SUPPORTED_LANGUAGES) {
  translations.set(lang, Object.create(null)); // no inherited keys
}

// ─── Translation Lookup ───────────────────────────────────────────────────────

/**
 * Get translation for a key in the current UI language.
 * Falls back: currentLanguage → 'en' → returns key itself.
 * Supports {placeholder} interpolation.
 *
 * @param {string} key    - Translation key
 * @param {Object} [params] - Interpolation parameters (e.g. { name: 'Team' })
 * @returns {string}
 */
export function t(key, params = {}) {
  if (!key || typeof key !== 'string') return '';
  return _lookupTranslation(key, currentLanguage, params);
}

/**
 * Translate into a specific language, independent of the current UI language.
 * Used for bilingual PDF export and similar scenarios.
 *
 * Falls back: targetLang → default language → 'en' → key itself.
 *
 * @param {string} key    - Translation key
 * @param {string} lang   - Target language code
 * @param {Object} [params] - Interpolation parameters
 * @returns {string}
 */
export function tFor(key, lang, params = {}) {
  if (!key || typeof key !== 'string') return '';
  const targetLang = SUPPORTED_LANGUAGES.has(lang) ? lang : DEFAULT_LANGUAGE;
  return _lookupTranslation(key, targetLang, params);
}

/**
 * Check whether a translation key exists in a given language (or current language).
 * @param {string} key
 * @param {string} [lang] - Defaults to current language
 * @returns {boolean}
 */
export function hasTranslation(key, lang) {
  const l = lang && SUPPORTED_LANGUAGES.has(lang) ? lang : currentLanguage;
  return key in (translations.get(l) ?? {});
}

/**
 * Core translation lookup with fallback chain.
 * @param {string} key
 * @param {string} primaryLang
 * @param {Object} params
 * @returns {string}
 * @private
 */
function _lookupTranslation(key, primaryLang, params) {
  // Try primary language
  let value = translations.get(primaryLang)?.[key];

  // Fallback to the configured product default language
  if (value === undefined && primaryLang !== DEFAULT_LANGUAGE) {
    value = translations.get(DEFAULT_LANGUAGE)?.[key];
  }

  // Fallback to English if the product default ever changes again
  if (value === undefined && primaryLang !== 'en' && DEFAULT_LANGUAGE !== 'en') {
    value = translations.get('en')?.[key];
  }

  // Final fallback: return the key itself
  if (value === undefined) return key;

  // Interpolate {placeholder} syntax
  const str = String(value);
  if (params && typeof params === 'object' && Object.keys(params).length > 0) {
    return str.replace(/\{(\w+)\}/g, (match, paramKey) =>
      params[paramKey] !== undefined ? String(params[paramKey]) : match,
    );
  }

  return str;
}

// ─── Language Management ──────────────────────────────────────────────────────

/**
 * Set the current UI language and emit a 'language-changed' event.
 *
 * The event payload is { language: string } - handlers should destructure accordingly:
 *   on('language-changed', ({ language }) => { ... });
 *
 * @param {string} lang - Language code ('de' or 'en')
 * @throws {Error} if language is not supported
 */
export function setLanguage(lang) {
  if (!SUPPORTED_LANGUAGES.has(lang)) {
    throw new Error(
      `[RKF-i18n] Unsupported language: '${lang}'. Supported: ${[...SUPPORTED_LANGUAGES].join(', ')}`,
    );
  }

  syncDocumentLanguage(lang);

  if (currentLanguage === lang) return;

  currentLanguage = lang;

  // Emit an object { language } so that destructuring in handlers works.
  emit('language-changed', { language: lang });
}

/**
 * Runs a synchronous function with another language and returns its result: for reports in the other
 * language that use the texts of the interface. No event, no change of the document.
 * @template T
 * @param {'de'|'en'} lang
 * @param {() => T} fn  synchronous; a promise would continue in the language of the interface
 * @returns {T}
 */
export function withLanguage(lang, fn) {
  if (!SUPPORTED_LANGUAGES.has(lang) || lang === currentLanguage) return fn();
  const before = currentLanguage;
  currentLanguage = lang;
  try {
    return fn();
  } finally {
    currentLanguage = before;
  }
}

/**
 * Get the currently active UI language.
 * @returns {string}
 */
export function getCurrentLanguage() {
  return currentLanguage;
}

/**
 * Get an array of all supported language codes.
 * @returns {string[]}
 */
export function getAvailableLanguages() {
  return [...SUPPORTED_LANGUAGES];
}

/**
 * Detect the best matching supported language from the browser's Accept-Language header.
 * Falls back to DEFAULT_LANGUAGE if no match is found.
 *
 * @returns {string} Matched language code
 */
export function detectBrowserLanguage() {
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];

  for (const lang of preferred) {
    const code = lang.split('-')[0].toLowerCase();
    if (SUPPORTED_LANGUAGES.has(code)) return code;
  }

  return DEFAULT_LANGUAGE;
}

// ─── Translation Registration ─────────────────────────────────────────────────

/**
 * Register (or merge) translations for a language.
 * Translation maps are intentionally flat (`section.key`: value), so the merge
 * happens per key. Nested structured locale bundles use their own merge layer.
 * Existing keys are kept; new keys are added; conflicting keys are overwritten.
 *
 * @param {string}              lang           - Language code
 * @param {Record<string,string>} translationMap - Key-value translation pairs
 * @throws {Error} if language is not supported
 */
export function registerTranslations(lang, translationMap) {
  if (!SUPPORTED_LANGUAGES.has(lang)) {
    throw new Error(`[RKF-i18n] Cannot register translations for unsupported language: '${lang}'`);
  }

  if (!translationMap || typeof translationMap !== 'object' || Array.isArray(translationMap)) {
    throw new TypeError('[RKF-i18n] translationMap must be a plain object');
  }

  const existing = translations.get(lang) ?? Object.create(null);
  translations.set(lang, Object.assign(existing, translationMap));
}

// ─── DOM Translation ──────────────────────────────────────────────────────────

// ─── Interpolation param sources ──────────────────────────────────────────────

const PARAM_SOURCES = new Map();

/**
 * Register a named source of interpolation params for static markup
 * (`data-i18n-params-from="<name>"`). Lets index.html name values that are only
 * known from data, such as the number of active catalogue threats, instead of
 * a fixed number in the text.
 *
 * @param {string} name
 * @param {() => Record<string, unknown>} provider
 */
export function registerI18nParamSource(name, provider) {
  if (typeof name !== 'string' || !name || typeof provider !== 'function') return;
  PARAM_SOURCES.set(name, provider);
}

function sourceParams(el) {
  const name = el.getAttribute('data-i18n-params-from');
  if (!name) return {};
  const provider = PARAM_SOURCES.get(name);
  if (!provider) return {};
  try {
    const params = provider();
    return params && typeof params === 'object' ? params : {};
  } catch {
    return {};
  }
}

/**
 * Apply translations to DOM elements with [data-i18n] or [data-i18n-attr] attributes.
 *
 * Supported attributes on an element:
 *   data-i18n="key"             → sets textContent (safe default)
 *   data-i18n-html              → sets innerHTML (sanitized - use sparingly)
 *   data-i18n-params='{"n":1}'  → JSON interpolation params for {n} placeholders
 *   data-i18n-params-from="name" → params from a registered source (registerI18nParamSource),
 *                                  e.g. the number of active threats of the standard catalogue;
 *                                  explicit data-i18n-params win
 *   data-i18n-attr="placeholder" → sets the named attribute instead of text content
 *   data-i18n-attrs='{"title":"key","aria-label":"key"}' → sets multiple attributes
 *
 * @param {Element} rootElement - Root element to scan
 */
export function applyI18N(rootElement) {
  if (!rootElement?.querySelectorAll) return;

  const elements = rootElement.querySelectorAll('[data-i18n], [data-i18n-attr], [data-i18n-attrs]');

  for (const el of elements) {
    // Parse interpolation params (registered source first, explicit params win)
    let params = sourceParams(el);
    const paramsAttr = el.getAttribute('data-i18n-params');
    if (paramsAttr) {
      try {
        params = { ...params, ...JSON.parse(paramsAttr) };
      } catch {
        const paramKey =
          el.getAttribute('data-i18n') || el.getAttribute('data-i18n-attr-key') || '(attributes)';
        console.warn(
          `[RKF-i18n] Invalid JSON in data-i18n-params for key '${paramKey}':`,
          paramsAttr,
        );
      }
    }

    const attrMap = el.getAttribute('data-i18n-attrs');
    if (attrMap) {
      try {
        const parsed = JSON.parse(attrMap);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [attrName, attrKey] of Object.entries(parsed)) {
            if (attrName && typeof attrKey === 'string') {
              el.setAttribute(attrName, t(attrKey, params));
            }
          }
        }
      } catch {
        console.warn('[RKF-i18n] Invalid JSON in data-i18n-attrs:', attrMap);
      }
    }

    // Attribute translation (e.g., placeholder, aria-label, title)
    const attrName = el.getAttribute('data-i18n-attr');
    if (attrName) {
      const key = el.getAttribute('data-i18n-attr-key') || el.getAttribute('data-i18n');
      if (!key) continue;
      const translated = t(key, params);
      el.setAttribute(attrName, translated);
      continue;
    }

    const key = el.getAttribute('data-i18n');
    if (!key) continue;
    const translated = t(key, params);

    // HTML mode - sanitize via DOMPurify before writing to innerHTML.
    // DOMPurify defends against mXSS, mutation attacks, and namespace confusion
    // that a custom tag-walker cannot reliably handle.
    if (el.hasAttribute('data-i18n-html')) {
      el.innerHTML = sanitizeHtml(translated);
    } else {
      // Default: safe text content
      el.textContent = translated;
    }

    // Mark language on element for CSS language-specific styling
    el.lang = currentLanguage;
  }
}

// ─── Debug API ────────────────────────────────────────────────────────────────

if (typeof window !== 'undefined') {
  window.__RKF_I18N__ = Object.freeze({
    get currentLanguage() {
      return currentLanguage;
    },
    get translations() {
      return translations;
    },
    setLanguage,
    getCurrentLanguage,
    getAvailableLanguages,
    registerTranslations,
    hasTranslation,
    detectBrowserLanguage,
    t,
    tFor,
    applyI18N,
  });
}
