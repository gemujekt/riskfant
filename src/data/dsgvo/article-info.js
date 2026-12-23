/**
 * @file data/dsgvo/article-info.js
 * @module data/dsgvo/article-info
 *
 * Lookup facade for DSGVO article context panels.
 *
 * Adds a resilient key lookup on top of the raw ARTICLE_DB (whitespace,
 * order and case of compound references are normalised), so UI components
 * depend on this module instead of reading ARTICLE_DB directly.
 */

import { ARTICLE_DB } from './articles.js';

const normalizedKeyCache = new Map();

function normalizeArticleKey(key) {
  return String(key || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .sort()
    .join(',')
    .toLowerCase();
}

function buildNormalizedKeyCache() {
  if (normalizedKeyCache.size > 0) return normalizedKeyCache;
  for (const key of Object.keys(ARTICLE_DB)) {
    normalizedKeyCache.set(normalizeArticleKey(key), key);
  }
  return normalizedKeyCache;
}

function stripArticleQualifiers(part) {
  return String(part || '')
    .replace(/\s+Abs\..*$/i, '')
    .replace(/\s*\(.*?\).*$/g, '')
    .trim();
}

function candidateKeys(rawKey) {
  const key = String(rawKey || '').replace(/\s+/g, ' ').trim();
  if (!key) return [];

  const candidates = [key];
  const normalizedHit = buildNormalizedKeyCache().get(normalizeArticleKey(key));
  if (normalizedHit) candidates.push(normalizedHit);

  for (const part of key.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    candidates.push(trimmed);
    const stripped = stripArticleQualifiers(trimmed);
    if (stripped && stripped !== trimmed) candidates.push(stripped);
  }

  return [...new Set(candidates)];
}

function localizedValue(value, lang) {
  if (value && typeof value === 'object') {
    return value[lang] || value.de || value.en || '';
  }
  return value || '';
}

/**
 * Resolve a DSGVO article reference into display-ready metadata.
 *
 * @param {string} articleRef
 * @param {string} [lang='de']
 * @returns {{ key: string, title: string, text: string } | null}
 */
export function getDsgvoArticleInfo(articleRef, lang = 'de') {
  for (const candidate of candidateKeys(articleRef)) {
    const entry = ARTICLE_DB[candidate];
    if (!entry) continue;
    return {
      key: candidate,
      title: localizedValue(entry.t, lang) || candidate,
      text: localizedValue(entry.d, lang),
    };
  }
  return null;
}

export { normalizeArticleKey };
