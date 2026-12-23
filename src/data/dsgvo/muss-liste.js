/**
 * @file DSGVO Art. 35(4) Muss-Liste (Supervisory-Authority Blacklist)
 * @module src/data/dsgvo/muss-liste
 * @description
 * Operationalises all 17 entries of the German DSK "Muss-Liste" for the
 * non-public sector. A positive answer is a mandatory Art. 35(4) trigger.
 * Missing or unclear answers never become a negative verdict; the scoring
 * layer reports the checklist as still requiring review.
 *
 * SOURCES
 * ───────
 * - DSK, "Liste von Verarbeitungsvorgängen nach Art. 35 Abs. 4 DS-GVO
 *   (nicht-öffentlicher Bereich)", Version 1.1, 17.10.2018 ("Muss-Liste").
 * - DSK, standardisierter Prüfprozess OZG, list of competent federal/state
 *   Art. 35(4) sources for public bodies, status 10.11.2025.
 * - EDSA/WP29 WP248 rev.01 (Kriterienkatalog).
 *
 * IMPORTANT — explicit checklist only.
 * Every entry has a dedicated `dsfa-muss-N` answer. Only `yes` is a direct
 * match; `no` closes that item; `unclear` and missing remain unresolved.
 * Signal-based approximations for entries 1, 2, 16 and 17 are
 * deliberately not used: they are neither equivalent to the official
 * processing descriptions nor sufficient to close an individual list item.
 *
 * Each entry:
 *   id           unique id (also used as `trigger`)
 *   authority    issuing authority ('DSK' | 'BayLfD' | …)
 *   scope        'non-public' (jurisdiction filter for this DSK catalog)
 *   listNo       entry number in the source list
 *   version      source version / date
 *   sourceRef    content-assurance source id
 *   titleKey     i18n key for the (short) title
 *   title        German default title
 *   citation     human-readable legal citation (rendered in UI/exports)
 *   condition(answers) => boolean
 */

export const DSK_MUSS_LIST_VERSION = '1.1 (17.10.2018)';
export const DSK_MUSS_LIST_SOURCE = 'dsk-muss-liste-art35-4';
export const DSK_MUSS_LIST_QUESTION_PREFIX = 'dsfa-muss-';

export function mussListeQuestionId(listNo) {
  return `${DSK_MUSS_LIST_QUESTION_PREFIX}${Number(listNo)}`;
}

function dskEntry(listNo, title) {
  return {
    id: `dsk-${listNo}`,
    authority: 'DSK',
    scope: 'non-public',
    listNo,
    version: DSK_MUSS_LIST_VERSION,
    sourceRef: DSK_MUSS_LIST_SOURCE,
    titleKey: `gdpr.muss.dsk${listNo}`,
    title,
    citation: `Art. 35 Abs. 4 DSGVO i.V.m. DSK-Muss-Liste (nicht-öffentl.) Nr. ${listNo}`,
    condition(answers) {
      return answers?.[mussListeQuestionId(listNo)] === 'yes';
    },
  };
}

export const MUSS_LISTE = [
  dskEntry(
    1,
    'Biometrische Daten zur eindeutigen Identifizierung mit mindestens einem weiteren einschlägigen WP248-Kriterium',
  ),
  dskEntry(2, 'Genetische Daten mit mindestens einem weiteren einschlägigen WP248-Kriterium'),
  dskEntry(3, 'Umfangreiche Verarbeitung von Sozial-, Berufs- oder besonderen Amtsgeheimnissen'),
  dskEntry(4, 'Umfangreiche Verarbeitung von Aufenthalts- oder Standortdaten natürlicher Personen'),
  dskEntry(
    5,
    'Umfangreiche, intransparente Zusammenführung nicht ausschließlich direkt erhobener Daten als Grundlage rechtlich oder ähnlich erheblich wirkender Entscheidungen',
  ),
  dskEntry(
    6,
    'Mobile optisch-elektronische Erfassung in öffentlichen Bereichen mit umfangreicher zentraler Zusammenführung',
  ),
  dskEntry(
    7,
    'Umfangreiche Veröffentlichung oder Übermittlung von Daten zur Bewertung von Verhalten oder persönlichen Aspekten für erheblich wirkende Drittentscheidungen',
  ),
  dskEntry(
    8,
    'Umfangreiche Verarbeitung des Beschäftigtenverhaltens zur erheblich wirkenden Bewertung der Arbeitstätigkeit',
  ),
  dskEntry(
    9,
    'Erstellung umfassender Profile zu Interessen, persönlichen Beziehungen oder Persönlichkeit',
  ),
  dskEntry(
    10,
    'Umfangreiche, intransparente Zusammenführung nicht ausschließlich direkt erhobener Daten zur Entdeckung unbekannter Zusammenhänge für unbestimmte Zwecke',
  ),
  dskEntry(
    11,
    'KI-Verarbeitung personenbezogener Daten zur Interaktionssteuerung oder Bewertung persönlicher Aspekte',
  ),
  dskEntry(
    12,
    'Zweckfremde Nutzung mobiler Sensoren oder Funksignale zur längerfristigen Aufenthalts- oder Bewegungsbestimmung',
  ),
  dskEntry(
    13,
    'Automatisierte Auswertung von Video- oder Audioaufnahmen zur Persönlichkeitsbewertung',
  ),
  dskEntry(14, 'Erstellung umfassender Bewegungs- und Kaufverhaltensprofile'),
  dskEntry(
    15,
    'Nicht nur einzelfallbezogene Anonymisierung von Art.-9-Daten zur Übermittlung an Dritte',
  ),
  dskEntry(
    16,
    'Art.-9/10-Daten über innovative Sensoren oder mobile Anwendungen, zentral empfangen und aufbereitet — auch ohne großen Umfang',
  ),
  dskEntry(
    17,
    'Art.-9/10-Daten durch neue Technologien zur Bestimmung der Leistungsfähigkeit — auch ohne großen Umfang',
  ),
];

/**
 * Return the Muss-Liste entries applicable for a given sector/jurisdiction.
 *
 * @param {string} [sectorType='non-public'] - 'public' | 'non-public' | 'unclear'
 * @param {string} [bundesland]              - optional German Land code
 * @param {string} [jurisdictionCountry]     - `de` enables the German DSK list;
 *                                             other/unknown jurisdictions remain manual
 * @returns {Array} applicable entries
 */
export function applicableMussListe(
  sectorType = 'non-public',
  bundesland = undefined,
  jurisdictionCountry = '',
) {
  void bundesland;
  const sector =
    sectorType === 'non-public' ? 'non-public' : sectorType === 'public' ? 'public' : 'unclear';
  if (sector !== 'non-public' || jurisdictionCountry !== 'de') return [];
  return MUSS_LISTE.filter((entry) => entry.scope === sector);
}

export function mussListeReviewState(
  answers = {},
  sectorType = 'non-public',
  bundesland = undefined,
) {
  const sector =
    sectorType === 'non-public' ? 'non-public' : sectorType === 'public' ? 'public' : 'unclear';
  const jurisdictionCountry = answers?.['scope-jurisdiction-country'] || '';
  if (sector !== 'non-public' || jurisdictionCountry !== 'de') {
    return {
      complete: false,
      manualRequired: true,
      sector,
      bundesland: bundesland || '',
      unresolvedIds: [],
      reviewed: 0,
      total: 0,
      reason:
        sector === 'public'
          ? 'competent-public-authority-list'
          : jurisdictionCountry && jurisdictionCountry !== 'de'
            ? 'non-german-authority-list'
            : 'sector-jurisdiction-unresolved',
    };
  }
  const entries = applicableMussListe(sector, bundesland, jurisdictionCountry);
  const unresolvedIds = entries
    .filter((entry) => {
      const value = answers?.[mussListeQuestionId(entry.listNo)];
      return value !== 'yes' && value !== 'no';
    })
    .map((entry) => entry.id);
  return {
    complete: unresolvedIds.length === 0,
    manualRequired: false,
    sector,
    bundesland: '',
    unresolvedIds,
    reviewed: entries.length - unresolvedIds.length,
    total: entries.length,
    reason: unresolvedIds.length ? 'dsk-checklist-incomplete' : 'dsk-checklist-complete',
  };
}

/**
 * The open question that decides which authority's list applies: public or private body, then the
 * supervisory jurisdiction. '' once both are stated.
 */
export function openAuthorityQuestion(answers = {}) {
  const open = (id) => !answers[id] || answers[id] === 'unclear';
  return ['scope-sector-type', 'scope-jurisdiction-country'].find(open) || '';
}

/**
 * Evaluate every applicable list position. Multiple positive list items are
 * material audit evidence and must not be collapsed to first-match semantics.
 *
 * @returns {Array<object>}
 */
export function matchMussListeEntries(
  answers = {},
  criteria = new Set(),
  flags = new Set(),
  sectorType = 'non-public',
  bundesland = undefined,
) {
  const _criteria = criteria instanceof Set ? criteria : new Set(criteria);
  const _flags = flags instanceof Set ? flags : new Set(flags);
  const jurisdictionCountry = answers?.['scope-jurisdiction-country'] || '';
  return applicableMussListe(sectorType, bundesland, jurisdictionCountry).filter(
    (entry) =>
      typeof entry.condition === 'function' && entry.condition(answers || {}, _criteria, _flags),
  );
}

/**
 * Convenience helper for callers that only need a primary
 * match. The scoring engine uses `matchMussListeEntries` semantics and retains
 * every hit.
 *
 * @returns {object|null}
 */
export function matchMussListe(
  answers = {},
  criteria = new Set(),
  flags = new Set(),
  sectorType = 'non-public',
  bundesland = undefined,
) {
  return matchMussListeEntries(answers, criteria, flags, sectorType, bundesland)[0] || null;
}

// resolveMussListeTitle lives in muss-liste-i18n.js: this module stays
// importable headless and must remain free of browser and package
// dependencies (tFor -> core/i18n -> dompurify).
