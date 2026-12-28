/**
 * Obligations under Art. 4 and Art. 50 for a system that is high-risk only under Annex I, Section B.
 * Art. 2(2) lists the provisions of Regulation (EU) 2024/1689 that apply to such a system and names
 * neither article. Whether they apply nevertheless is a question of interpretation that stays open:
 * the groups are shown with this state and never count as applying now.
 */

export const SCOPE_OPEN_STATUS = 'scopeOpen';

export const SCOPE_OPEN_LABELS = Object.freeze({
  labelEn: 'applicability open (Art. 2(2))',
  labelDe: 'Geltung offen (Art. 2 Abs. 2)',
});

export const SCOPE_OPEN_NOTE_EN =
  'The system is high-risk only under Annex I, Section B. Art. 2(2) does not name Art. 4 and Art. 50 among the provisions that apply to it. Whether these obligations apply nevertheless is an open question of interpretation. They therefore do not count as currently applicable. Seek legal advice for your case.';
export const SCOPE_OPEN_NOTE_DE =
  'Das System ist nur nach Anhang I Abschnitt B hochriskant. Art. 2 Abs. 2 nennt Art. 4 und Art. 50 nicht unter den Vorschriften, die dafür gelten. Ob diese Pflichten trotzdem gelten, ist eine offene Auslegungsfrage. Sie zählen deshalb nicht als derzeit geltend. Lassen Sie die Frage für Ihren Fall rechtlich prüfen.';

/** Legal basis as in the entries of the norm calendar. */
export const SCOPE_OPEN_BASIS = Object.freeze({
  basis: 'Regulation (EU) 2024/1689, Article 2(2), as amended by Regulation (EU) 2026/1744',
  basisDe:
    'Verordnung (EU) 2024/1689, Artikel 2 Absatz 2 in der Fassung der Verordnung (EU) 2026/1744',
});

/** Groups of Art. 4 and Art. 50. */
export const SCOPE_OPEN_GROUPS = new Set([
  'aiLiteracy',
  'transparencyNaturalPersons',
  'transparencySyntheticContent',
  'transparencyEmotionBiometric',
  'transparencyDeepfake',
  'transparencyPublicInterestText',
]);

/** @param {'de'|'en'} lang */
export const scopeOpenNote = (lang) => (lang === 'en' ? SCOPE_OPEN_NOTE_EN : SCOPE_OPEN_NOTE_DE);
