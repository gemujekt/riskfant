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

/**
 * A system under Annex I and Annex III has two start dates, and only a unit from before the earlier one
 * makes it a legacy system. The assessment records no day, so the question goes to legal review.
 */
export const BOTH_ANNEXES_NOTE_EN =
  'The system is high-risk under Annex I and Annex III. For the transition rule, the earlier date counts: 2 December 2027. Legal review is required on whether the first unit was lawfully placed on the market or put into service before that day.';
export const BOTH_ANNEXES_NOTE_DE =
  'Das System ist nach Anhang I und nach Anhang III hochriskant. Für die Übergangsregel zählt der frühere Termin, der 2. Dezember 2027. Ob die erste Einheit vor diesem Tag rechtmäßig in Verkehr gebracht oder in Betrieb genommen wurde, muss juristisch geprüft werden.';

/** @param {'de'|'en'} lang */
export const bothAnnexesNote = (lang) =>
  lang === 'en' ? BOTH_ANNEXES_NOTE_EN : BOTH_ANNEXES_NOTE_DE;

/** What stands beside the state, in full sentences. */
export const transitionNotes = (lang, { bothAnnexes = false } = {}) =>
  [bothAnnexes ? bothAnnexesNote(lang) : '', publicAuthorityNote(lang)].filter(Boolean).join(' ');

/** State and notes, where a document states the rule in one place. `transition`: of the deadline. */
export function transitionStatement(lang, transition = {}) {
  const { labelDe, labelEn } = DESIGN_CHANGE_LABELS;
  const label = lang === 'en' ? labelEn : labelDe;
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}. ${transitionNotes(lang, transition)}`;
}
