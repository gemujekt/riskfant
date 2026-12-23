/**
 * @file DSGVO Section Metadata
 * @module src/data/dsgvo/sections
 * @description
 * Defines the 10 DSGVO assessment sections with their metadata, colors, tags, and titles.
 * Used for section navigation and display rendering.
 *
 * Section metadata includes:
 * - color: CSS variable for section color
 * - tag: Short display tag (2-4 characters)
 * - tagKey: i18n key for localized short tag
 * - titleKey: i18n key for localized title
 * - title: Default German title
 */

export const SEC_META = {
  scope: {
    color: 'var(--c-scope)',
    tag: 'Scope',
    tagKey: 'gdpr.sec.tag.scope',
    titleKey: 'gdpr.sec.scope',
    title: 'Anwendungsbereich'
  },
  rolle: {
    color: 'var(--c-rolle)',
    tag: 'Rolle',
    tagKey: 'gdpr.sec.tag.rolle',
    titleKey: 'gdpr.sec.rolle',
    title: 'Rollenbestimmung'
  },
  daten: {
    color: 'var(--c-daten)',
    tag: 'Daten',
    tagKey: 'gdpr.sec.tag.daten',
    titleKey: 'gdpr.sec.daten',
    title: 'Datenkategorien & Sensibilität'
  },
  rechtsgrund: {
    color: 'var(--c-rechtsgrund)',
    tag: 'Rechtsgrund',
    tagKey: 'gdpr.sec.tag.rechtsgrund',
    titleKey: 'gdpr.sec.rechtsgrund',
    title: 'Rechtsgrundlagen'
  },
  rechte: {
    color: 'var(--c-rechte)',
    tag: 'Rechte',
    tagKey: 'gdpr.sec.tag.rechte',
    titleKey: 'gdpr.sec.rechte',
    title: 'Betroffenenrechte'
  },
  tom: {
    color: 'var(--c-tom)',
    tag: 'TOM',
    tagKey: 'gdpr.sec.tag.tom',
    titleKey: 'gdpr.sec.tom',
    title: 'Schutzmaßnahmen & TOMs'
  },
  avv: {
    color: 'var(--c-avv)',
    tag: 'AVV',
    tagKey: 'gdpr.sec.tag.avv',
    titleKey: 'gdpr.sec.avv',
    title: 'Auftragsverarbeitung & Transfer'
  },
  dsfa: {
    color: 'var(--c-dsfa)',
    tag: 'DSFA',
    tagKey: 'gdpr.sec.tag.dsfa',
    titleKey: 'gdpr.sec.dsfa',
    // Title foregrounds the mandatory paths (Art. 35(3)/(4)) over the
    // subordinate WP248 score, matching the engine's evaluation hierarchy.
    title: 'DSFA-Pflicht & Schwellwertbewertung'
  },
  meldung: {
    color: 'var(--c-meldung)',
    tag: 'Meldung',
    tagKey: 'gdpr.sec.tag.meldung',
    titleKey: 'gdpr.sec.meldung',
    title: 'Meldepflichten'
  },
  nachweis: {
    color: 'var(--c-nachweis)',
    tag: 'Nachweis',
    tagKey: 'gdpr.sec.tag.nachweis',
    titleKey: 'gdpr.sec.nachweis',
    title: 'Rechenschaft & Dokumentation'
  }
};

/**
 * Get the title for a section
 * Uses i18n if available, falls back to default title
 *
 * @param {string} key - Section key (e.g., 'scope', 'rolle', 'daten')
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Section title
 */
export function secTitle(key, i18nFn) {
  const m = SEC_META[key];
  return (typeof i18nFn === 'function' && m.titleKey)
    ? i18nFn(m.titleKey)
    : m.title;
}

/**
 * Get the short tag for a section.
 * Uses i18n if available, falls back to the German default tag.
 *
 * @param {string} key - Section key (e.g., 'scope', 'rolle', 'daten')
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Section short tag
 */
export function secTag(key, i18nFn) {
  const m = SEC_META[key];
  if (!m) return '';
  return (typeof i18nFn === 'function' && m.tagKey)
    ? i18nFn(m.tagKey)
    : m.tag;
}
