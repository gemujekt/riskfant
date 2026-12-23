/**
 * @file Publication display projection for reviewed reference documents.
 *
 * Publication metadata is authored and hash-bound in the independent review,
 * then assembled into reference-evidence.json. This adapter intentionally owns
 * no second metadata registry: it only formats the canonical document fields.
 */

import evidenceDocument from './reference-evidence.json' with { type: 'json' };

function languageKey(language) {
  return String(language || '')
    .toLowerCase()
    .startsWith('en')
    ? 'en'
    : 'de';
}

function clean(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function localized(value, language) {
  if (typeof value === 'string') return clean(value);
  const lang = languageKey(language);
  return clean(value?.[lang] || value?.de || value?.en);
}

function comparable(value) {
  return clean(value)
    .toLocaleLowerCase('de')
    .replace(/[-\u2010-\u2015/,.:;()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Display label "ID: short title (year)" without repetitions: the short title
 * is left out when it equals the ID or is contained in it (case and
 * punctuation ignored), and the year is left out when the ID already ends with
 * it (for example "International AI Safety Report 2026"). Shared by both
 * interfaces and by every export through the publication identity.
 */
export function formatReferencePublicationLabel(displayId, shortTitle, year) {
  const id = clean(displayId);
  const title = clean(shortTitle);
  const yearText = clean(year);
  const titleRedundant = !title || comparable(id).includes(comparable(title));
  const yearRedundant = !yearText || new RegExp(`(^|\\D)${yearText}$`).test(id);
  return `${id}${titleRedundant ? '' : `: ${title}`}${yearRedundant ? '' : ` (${yearText})`}`;
}

export function getReferencePublicationIdentity(documentId, language = 'de') {
  const publicationId = clean(documentId);
  const document = evidenceDocument.documents?.[publicationId];
  if (!document) return null;

  // A display id is either one string (BIML-78) or written out per language.
  const publicationDisplayId = localized(document.publicationDisplayId, language);
  const publicationShortTitle = localized(document.publicationShortTitle, language);
  const publicationYear = clean(document.publicationYear);
  const publicationTitle = localized(document.title, language);
  if (
    !publicationDisplayId ||
    !publicationShortTitle ||
    !/^\d{4}$/.test(publicationYear) ||
    !publicationTitle
  ) {
    return null;
  }

  return Object.freeze({
    publicationId,
    publicationDisplayId,
    publicationShortTitle,
    publicationYear,
    publicationTitle,
    // Colon, no middle dot (UI text rules); no repeated title or year.
    publicationLabel: formatReferencePublicationLabel(
      publicationDisplayId,
      publicationShortTitle,
      publicationYear,
    ),
  });
}

export function listReferencePublicationIdentities(language = 'de') {
  return Object.keys(evidenceDocument.documents || {})
    .map((documentId) => getReferencePublicationIdentity(documentId, language))
    .filter(Boolean);
}
