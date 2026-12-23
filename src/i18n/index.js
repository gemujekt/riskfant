/**
 * @file i18n/index.js
 * I18N (Internationalization) module for riskfant
 * Aggregates and exports all language translations
 * @module i18n/index
 */

import enTranslations from './en.js';
import deTranslations from './de.js';

/**
 * Complete I18N object with all supported languages
 * Languages: EN (English), DE (German)
 */
export const I18N = {
  en: enTranslations,
  de: deTranslations,
};

/**
 * Get the current language from URL parameter, localStorage, or default to English
 * @returns {string} Language code (en or de)
 */
export function getCurrentLang() {
  // Check URL parameter first
  const urlLang = new URLSearchParams(window.location.search).get('lang');
  if (urlLang && I18N[urlLang]) return urlLang;

  // Check localStorage
  const stored = localStorage.getItem('riskfant_language');
  if (stored && I18N[stored]) return stored;

  // Default to English
  return 'en';
}

/**
 * Translate a key to the current language
 * Falls back to English if key not found in current language
 * @param {string} key - Translation key in dot notation (e.g. 'app.title')
 * @param {string} [lang] - Optional language code (uses current if not specified)
 * @returns {string} Translated string or key if not found
 */
export function t(key, lang = null) {
  const currentLang = lang || getCurrentLang();

  if (!I18N[currentLang] || !I18N[currentLang][key]) {
    // Fallback to English
    if (I18N.en && I18N.en[key]) {
      return I18N.en[key];
    }
    // Return key itself if not found
    return key;
  }

  return I18N[currentLang][key];
}

/**
 * Set the current language and persist to localStorage
 * @param {string} code - Language code (en or de)
 */
export function setLang(code) {
  if (!I18N[code]) return;
  localStorage.setItem('riskfant_language', code);
}

/**
 * Get all available languages
 * @returns {Array<{code: string, name: string}>} List of available languages
 */
export function getAvailableLanguages() {
  return [
    { code: 'en', name: 'English' },
    { code: 'de', name: 'Deutsch' },
  ];
}

/**
 * Get all translations for a specific language
 * @param {string} lang - Language code
 * @returns {Object} Translation object
 */
export function getLanguageTranslations(lang) {
  return I18N[lang] || I18N.en;
}

export default {
  I18N,
  getCurrentLang,
  t,
  setLang,
  getAvailableLanguages,
  getLanguageTranslations,
};
