/**
 * Locale-aware display formatting for GDPR legal references.
 *
 * The DSGVO catalog keeps German-style references as stable internal keys
 * because article-info lookup and exports depend on them. UI badges can still
 * present the same reference in the active language.
 */

function normalizeRange(value) {
  return String(value || '').replace(/(?:(?<!\s)\s+)?[\u2013-]\s*/g, '-');
}

function formatParenRange(value) {
  const normalized = normalizeRange(value);
  if (!normalized.includes('-')) return `(${normalized})`;
  return normalized
    .split('-')
    .filter(Boolean)
    .map((part) => `(${part})`)
    .join('-');
}

/** German document names inside a reference; runs before the abbreviations are replaced. */
function localizeDocumentNames(value) {
  return value
    .replace(/\bEDSA-Stellungnahme\b/g, 'EDPB Opinion')
    .replace(/\bDSK-Muss-Liste Nr\.\s?/g, 'DSK must-list No. ')
    .replace(/\bDSK-Muss-Liste Version\b/g, 'DSK must-list version')
    .replace(/zuständige Aufsichtsbehörde/g, 'competent supervisory authority');
}

export function localizeDsgvoArticleRef(articleRef, lang = 'de') {
  const ref = String(articleRef || '').trim();
  if (!ref || lang !== 'en') return ref;

  return (
    localizeDocumentNames(ref)
      .replace(/\bDSGVO\b/g, 'GDPR')
      .replace(/\bKI-VO\b/g, 'EU AI Act')
      .replace(/\bEDSA\b/g, 'EDPB')
      // "EuGH" (Europaeischer Gerichtshof) -> "CJEU" (Court of Justice of
      // the European Union), the established EN abbreviation for case-law
      // citations (e.g. "Art. 22, EuGH C-634/21" -> "Art. 22, CJEU C-634/21").
      .replace(/\bEuGH\b/g, 'CJEU')
      .replace(/\bEG\s+(\d+[a-z]?)/g, 'Recital $1')
      .replace(/\bAnhang\s+(\d+[a-z]?)/gi, 'Annex $1')
      .replace(/\bS\.\s*(\d+[a-z]?)/g, 'sentence $1')
      .replace(
        /\bArt\.\s*(\d+[a-z]?)\s+Abs\.\s*(\d+(?:\s*[\u2013-]\s*\d+)?)\s+lit\.\s*([a-z](?:\s*[\u2013-]\s*[a-z])?)/gi,
        (_match, article, paragraph, letters) =>
          `Art. ${article}${formatParenRange(paragraph)}${formatParenRange(letters)}`,
      )
      .replace(
        /\bArt\.\s*(\d+[a-z]?)\s+Abs\.\s*(\d+(?:\s*[\u2013-]\s*\d+)?)/gi,
        (_match, article, paragraph) => `Art. ${article}${formatParenRange(paragraph)}`,
      )
      .replace(
        /\bArt\.\s*(\d+[a-z]?)\s+Nr\.\s*(\d+[a-z]?)/gi,
        (_match, article, number) => `Art. ${article}(${number})`,
      )
      // Connecting words, so that a reference never reads half German in an English
      // interface or report ("Art. 35 Abs. 1 und 4" -> "Art. 35(1) and (4)").
      .replace(/\bi\.\s?V\.\s?m\./g, 'in conjunction with')
      .replace(/(\(\d+\)) und (\d+)\b/g, '$1 and ($2)')
      .replace(
        /(\([a-z]\)) (und|oder) ([a-z])\b/g,
        (_m, first, word, letter) => `${first} ${word === 'und' ? 'and' : 'or'} (${letter})`,
      )
      .replace(/(?<!\s)\s+und\s+/g, ' and ')
      .replace(/(?<!\s)\s+sowie\s+/g, ' and ')
      .replace(/(?<!\s)\s+oder\s+/g, ' or ')
      .replace(/(?<!\s)\s+bis\s+/g, ' to ')
  );
}

export function localizeDsgvoSourceRef(sourceRef, lang = 'de') {
  const source = String(sourceRef || '').trim();
  if (!source || lang !== 'en') return source;

  return localizeDocumentNames(source)
    .replace(/\bDSGVO\b/g, 'GDPR')
    .replace(/\bKI-VO\b/g, 'EU AI Act')
    .replace(/\bEDSA\b/g, 'EDPB')
    .replace(/\bEuGH\b/g, 'CJEU'); // Consistent with localizeDsgvoArticleRef
}
