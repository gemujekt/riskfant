/**
 * @file DSGVO Article 6 Legal Bases
 * @module src/data/dsgvo/legal-bases
 * @description
 * Defines the six legal bases for data processing under GDPR Article 6(1).
 * Used in questionnaire to determine lawfulness of data processing.
 *
 * Legal bases:
 * - consent (a): Explicit consent from data subject
 * - contract (b): Performance of a contract
 * - legal (c): Compliance with legal obligation
 * - vital (d): Protection of vital interests
 * - public (e): Performance of task in public interest or official authority
 * - legitimate (f): Legitimate interests of controller or third party
 */

export const LEGAL_BASES = [
  {
    id: 'consent',
    labelKey: 'gdpr.lb.consent',
    label: 'Einwilligung',
    article: 'Art. 6 Abs. 1 lit. a'
  },
  {
    id: 'contract',
    labelKey: 'gdpr.lb.contract',
    label: 'Vertragserfüllung',
    article: 'Art. 6 Abs. 1 lit. b'
  },
  {
    id: 'legal',
    labelKey: 'gdpr.lb.legal',
    label: 'Rechtliche Verpflichtung',
    article: 'Art. 6 Abs. 1 lit. c'
  },
  {
    id: 'vital',
    labelKey: 'gdpr.lb.vital',
    label: 'Lebenswichtige Interessen',
    article: 'Art. 6 Abs. 1 lit. d'
  },
  {
    id: 'public',
    labelKey: 'gdpr.lb.public',
    label: 'Öffentliches Interesse / hoheitl. Gewalt',
    article: 'Art. 6 Abs. 1 lit. e'
  },
  {
    id: 'legitimate',
    labelKey: 'gdpr.lb.legitimate',
    label: 'Berechtigte Interessen',
    article: 'Art. 6 Abs. 1 lit. f'
  }
];

/**
 * Get the label for a legal base
 * Uses i18n if available, falls back to default label
 *
 * @param {Object} basis - Legal basis object from LEGAL_BASES
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Legal basis label
 */
export function lbLabel(basis, i18nFn) {
  return (typeof i18nFn === 'function' && basis.labelKey)
    ? i18nFn(basis.labelKey)
    : basis.label;
}
