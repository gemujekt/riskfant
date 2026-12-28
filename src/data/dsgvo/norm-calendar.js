/**
 * @file DSGVO norm calendar.
 * @module src/data/dsgvo/norm-calendar
 *
 * Dated, source-backed norm events for the DSGVO track. Catalogue entries
 * (questions, actions, must-list entries) should reference a calendar KEY
 * instead of treating a display string as the source of truth - the same
 * contract the EU-AI-Act track uses (data/eu-ai-act/norm-calendar.js).
 *
 * SHAPE DIFFERENCE TO THE EU AI ACT - deliberate, not an omission.
 * The AI Act calendar is dominated by FUTURE application dates (Art. 113 phasing).
 * The GDPR has none: it has applied in full since 25 May 2018. What moves here
 * is the interpretive and administrative material around the Regulation. The
 * calendar therefore records, per entry, WHEN the material took effect and what
 * force it carries - not a countdown.
 *
 * Every `date` and `sourceRef` below is taken from the already-pinned entries in
 * data/content-sources.js. Nothing is asserted here that the source register
 * does not already carry; the `norm-calendar-source-contract` gate enforces it.
 */

import { CONTENT_SOURCES } from '../content-sources.js';
import { GDPR_BINDING_LEVEL, GDPR_LEGAL_LAYER } from './legal-status.js';

export const GDPR_NORM_CALENDAR_VERSION = '2026.10.24.1';

/**
 * Status vocabulary. Kept closed and gated so a new value cannot be introduced
 * in passing: a free-form status string could let a political-agreement state
 * be rendered as final law.
 */
export const GDPR_NORM_STATUS = Object.freeze({
  applicable: {
    labelDe: 'anwendbar',
    labelEn: 'applicable',
  },
  inForceAsGuidance: {
    labelDe: 'geltende Auslegungshilfe',
    labelEn: 'guidance in force',
  },
  repealed: {
    labelDe: 'außer Kraft',
    labelEn: 'no longer in force',
  },
  decided: {
    labelDe: 'entschieden',
    labelEn: 'decided',
  },
  requiresLegalReview: {
    labelDe: 'juristische Prüfung erforderlich',
    labelEn: 'legal review required',
  },
});

/**
 * The calendar. Keys are stable identifiers referenced from catalogue entries.
 *
 * `date` semantics per entry are given by `dateKind`, because they genuinely
 * differ: a Regulation has an application date, a guideline a publication date,
 * a judgment a decision date. Collapsing them into one unlabelled "date" is how
 * citation errors start.
 */
export const GDPR_NORM_CALENDAR = Object.freeze({
  gdprApplicable: {
    key: 'gdprApplicable',
    titleDe: 'DSGVO gilt in vollem Umfang',
    titleEn: 'GDPR fully applicable',
    article: 'Art. 99 Abs. 2 DSGVO',
    date: '2018-05-25',
    dateKind: 'applicableFrom',
    status: 'applicable',
    bindingLevel: GDPR_BINDING_LEVEL.bindingPrimaryLaw,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'gdpr-2016-679',
  },
  wp248DpiaCriteria: {
    key: 'wp248DpiaCriteria',
    titleDe: 'WP248 rev.01 - DSFA-Kriterienkatalog (vom EDSA übernommen)',
    titleEn: 'WP248 rev.01 - DPIA criteria (endorsed by the EDPB)',
    article: 'Art. 35 Abs. 1 DSGVO',
    date: '2017-10-04',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-wp248-dpia-guidelines',
  },
  dskMussListe: {
    key: 'dskMussListe',
    titleDe: 'DSK-Muss-Liste v1.1 (nicht-öffentlicher Bereich)',
    titleEn: 'DSK must-list v1.1 (private sector)',
    article: 'Art. 35 Abs. 4 DSGVO',
    date: '2018-10-17',
    dateKind: 'publication',
    status: 'applicable',
    bindingLevel: GDPR_BINDING_LEVEL.supervisoryAuthorityList,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'dsk-muss-liste-art35-4',
  },
  wp251AutomatedDecisions: {
    key: 'wp251AutomatedDecisions',
    titleDe: 'WP251 rev.01 - automatisierte Entscheidungen und Profiling',
    titleEn: 'WP251 rev.01 - automated decision-making and profiling',
    article: 'Art. 22 DSGVO',
    date: '2018-02-06',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-wp251-automated-decisions',
  },
  edpbArt49Derogations: {
    key: 'edpbArt49Derogations',
    titleDe: 'EDSA-Leitlinien 2/2018 - Ausnahmen nach Art. 49',
    titleEn: 'EDPB Guidelines 2/2018 - Art. 49 derogations',
    article: 'Art. 49 DSGVO',
    date: '2018-05-25',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-guidelines-2-2018-art49',
  },
  edpbConsent: {
    key: 'edpbConsent',
    titleDe: 'EDSA-Leitlinien 05/2020 v1.1 - Einwilligung',
    titleEn: 'EDPB Guidelines 05/2020 v1.1 - consent',
    article: 'Art. 7 DSGVO',
    date: '2020-05-04',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-guidelines-05-2020-consent',
  },
  edpbControllerProcessor: {
    key: 'edpbControllerProcessor',
    titleDe: 'EDSA-Leitlinien 07/2020 - Verantwortlicher und Auftragsverarbeiter',
    titleEn: 'EDPB Guidelines 07/2020 - controller and processor',
    article: 'Art. 4 Nr. 7, Art. 26, Art. 28 DSGVO',
    date: '2021-07-07',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-guidelines-07-2020-controller-processor',
  },
  edpbTransferSupplementaryMeasures: {
    key: 'edpbTransferSupplementaryMeasures',
    titleDe: 'EDSA-Empfehlungen 01/2020 v2.0 - ergänzende Transfermaßnahmen',
    titleEn: 'EDPB Recommendations 01/2020 v2.0 - supplementary transfer measures',
    article: 'Art. 46 DSGVO',
    date: '2021-06-18',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-recommendations-01-2020-transfers',
  },
  edpbBreachNotification: {
    key: 'edpbBreachNotification',
    titleDe: 'EDSA-Leitlinien 9/2022 v2.0 - Meldung von Datenschutzverletzungen',
    titleEn: 'EDPB Guidelines 9/2022 v2.0 - personal data breach notification',
    article: 'Art. 33, Art. 34 DSGVO',
    date: '2023-04-04',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-guidelines-9-2022-breach',
  },
  edpbAiModels: {
    key: 'edpbAiModels',
    titleDe: 'EDSA-Stellungnahme 28/2024 - personenbezogene Daten in KI-Modellen',
    titleEn: 'EDPB Opinion 28/2024 - personal data in AI models',
    article: 'Art. 6 Abs. 1 lit. f DSGVO',
    date: '2024-12-18',
    dateKind: 'publication',
    status: 'inForceAsGuidance',
    bindingLevel: GDPR_BINDING_LEVEL.authoritativeGuidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'edpb-opinion-28-2024-ai-models',
  },
  // Switches the rule in national-dpo-duty.js. If Section 38 BDSG is repealed, set the status to
  // `repealed`; nothing else refers to the provision.
  bdsgDpo38: {
    key: 'bdsgDpo38',
    titleDe: '§ 38 BDSG - Benennung von Datenschutzbeauftragten nichtöffentlicher Stellen',
    titleEn: 'Section 38 BDSG - data protection officers of private bodies',
    article: '§ 38 BDSG i. V. m. Art. 37 Abs. 4 DSGVO',
    date: '2018-05-25',
    dateKind: 'applicableFrom',
    status: 'applicable',
    bindingLevel: GDPR_BINDING_LEVEL.bindingPrimaryLaw,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'bdsg-2018',
  },
  // Future application date: Art. 3 of the Act of 12 May 2026 (BGBl. 2026 I
  // No. 139) repeals § 31 BDSG and inserts § 37a BDSG (scoring) with effect from
  // 20 November 2026; pinned in the `bdsg-2018` register entry.
  bdsgScoring37a: {
    key: 'bdsgScoring37a',
    titleDe: '§ 37a BDSG (Scoring) ersetzt § 31 BDSG',
    titleEn: 'Section 37a BDSG (scoring) replaces Section 31 BDSG',
    article: '§ 37a BDSG i. V. m. Art. 22 DSGVO',
    date: '2026-11-20',
    dateKind: 'applicableFrom',
    status: 'applicable',
    bindingLevel: GDPR_BINDING_LEVEL.bindingPrimaryLaw,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    sourceRef: 'bdsg-2018',
  },
});

const STATUS_KEYS = new Set(Object.keys(GDPR_NORM_STATUS));

export function isGdprNormStatus(value) {
  return STATUS_KEYS.has(value);
}

/** @returns {object|null} calendar entry for a key */
export function resolveGdprNormEntry(key) {
  return GDPR_NORM_CALENDAR[key] || null;
}

/** All calendar entries as an array, in declaration order. */
export function listGdprNormEntries() {
  return Object.values(GDPR_NORM_CALENDAR);
}

/**
 * Calendar keys whose `sourceRef` does not resolve in the source register.
 * Drives the `norm-calendar-source-contract` gate.
 * @returns {string[]}
 */
export function findGdprNormCalendarSourceGaps() {
  return listGdprNormEntries()
    .filter((entry) => !CONTENT_SOURCES[entry.sourceRef])
    .map((entry) => `${entry.key}:${entry.sourceRef}`);
}

/**
 * Calendar entries whose `date` contradicts the pinned source publication date.
 *
 * Only checked for `dateKind: 'publication'`: an application date (Art. 99(2))
 * legitimately differs from the publication date of the act.
 * @returns {string[]}
 */
export function findGdprNormCalendarDateMismatches() {
  return listGdprNormEntries()
    .filter((entry) => entry.dateKind === 'publication')
    .filter((entry) => {
      const source = CONTENT_SOURCES[entry.sourceRef];
      return source && source.publicationDate && source.publicationDate !== entry.date;
    })
    .map((entry) => {
      const source = CONTENT_SOURCES[entry.sourceRef];
      return `${entry.key}:${entry.date}!=${source.publicationDate}`;
    });
}

/** Calendar entries using a status outside the approved vocabulary. */
export function findGdprNormCalendarStatusGaps() {
  return listGdprNormEntries()
    .filter((entry) => !isGdprNormStatus(entry.status))
    .map((entry) => `${entry.key}:${entry.status}`);
}
