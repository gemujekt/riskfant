/**
 * State of obligations under the transition rule of Art. 111(2) of Regulation (EU) 2024/1689 as
 * amended by Regulation (EU) 2026/1744. For a high-risk system placed on the market or put into
 * service before Chapter III applies, they have no start date: they apply only once its design is
 * significantly changed. Second sentence: providers and deployers of systems intended to be used by
 * public authorities comply by 2 August 2030 in any case. The assessment does not ask whether a
 * system is intended for public authorities, so that date is stated beside the state, never applied.
 */

export const DESIGN_CHANGE_STATUS = 'designChangeOnly';

export const DESIGN_CHANGE_LABELS = Object.freeze({
  labelEn: 'only after a significant design change (Art. 111(2))',
  labelDe: 'erst bei erheblicher Änderung der Konzeption (Art. 111 Abs. 2)',
});

export const PUBLIC_AUTHORITY_DATE = '2030-08-02';
export const PUBLIC_AUTHORITY_NOTE_EN =
  'If the system is intended to be used by public authorities, providers and deployers must in any case meet the requirements by 2 August 2030.';
export const PUBLIC_AUTHORITY_NOTE_DE =
  'Ist das System für die Verwendung durch Behörden bestimmt, müssen Anbieter und Betreiber die Anforderungen in jedem Fall bis zum 2. August 2030 erfüllen.';

/** Legal basis as in the entries of the norm calendar. */
export const TRANSITION_BASIS = Object.freeze({
  basis: 'Regulation (EU) 2024/1689, Article 111(2), as amended by Regulation (EU) 2026/1744',
  basisDe:
    'Verordnung (EU) 2024/1689, Artikel 111 Absatz 2 in der Fassung der Verordnung (EU) 2026/1744',
});

/** @param {'de'|'en'} lang */
export const publicAuthorityNote = (lang) =>
  lang === 'en' ? PUBLIC_AUTHORITY_NOTE_EN : PUBLIC_AUTHORITY_NOTE_DE;

/** State and public-authority date as two sentences, where a document states the rule in one place. */
export function transitionStatement(lang) {
  const { labelDe, labelEn } = DESIGN_CHANGE_LABELS;
  const label = lang === 'en' ? labelEn : labelDe;
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}. ${publicAuthorityNote(lang)}`;
}
