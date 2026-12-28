/**
 * EU AI Act norm calendar.
 *
 * Deadlines are modelled as dated norm events with source, legal status,
 * scope and review metadata. Obligation entries should reference these keys
 * instead of treating display strings as the source of truth.
 */

import { highRiskAnnexIIIAreas, resolveClassificationContext } from './classification-context.js';
import {
  ANNEX_III_EXCEPTION_CALENDAR_ENTRY,
  ANNEX_III_EXCEPTION_DEADLINE_KEY,
  START_DATE_OPEN_LABELS,
  START_DATE_OPEN_STATUS,
} from './annex-iii-exception-start.js';
import { SCOPE_OPEN_LABELS, SCOPE_OPEN_STATUS } from './section-b-scope.js';
import { DESIGN_CHANGE_LABELS, DESIGN_CHANGE_STATUS } from './transition-rule.js';
import {
  AI_ACT_BINDING_LEVEL,
  AI_ACT_LEGAL_LAYER,
  createAiActLegalSourceSnapshot,
  deriveAiActEntryIntoForce,
  evaluateAiActSourceReleaseGate,
  resolveAiActLegalStatus,
} from './legal-status.js';

export {
  AI_ACT_BINDING_LEVEL,
  AI_ACT_LEGAL_LAYER,
  createAiActLegalSourceSnapshot,
  deriveAiActEntryIntoForce,
  evaluateAiActSourceReleaseGate,
  resolveAiActLegalStatus,
};

export const AI_ACT_DEADLINE_STATUS = Object.freeze({
  inForce: {
    labelEn: 'in force',
    labelDe: 'in Kraft',
  },
  scheduled: {
    labelEn: 'in force, not yet applicable',
    labelDe: 'in Kraft, noch nicht anwendbar',
  },
  politicalAgreementPendingFormalAdoption: {
    labelEn: 'political agreement pending formal adoption',
    labelDe: 'politische Einigung, formale Annahme ausstehend',
  },
  /**
   * Historical status retained solely for replaying assessments created after
   * formal adoption but before Official Journal publication. Current product
   * output resolves against the published Regulation (EU) 2026/1744 instead.
   */
  formallyAdoptedPendingOJPublication: {
    labelEn: 'historical pre-publication migration state',
    labelDe: 'historischer Migrationsstatus vor Veröffentlichung',
  },
  classificationRequired: {
    labelEn: 'classification required',
    labelDe: 'Klassifikation erforderlich',
  },
  requiresLegalReview: {
    labelEn: 'legal review required',
    labelDe: 'juristische Prüfung erforderlich',
  },
  [START_DATE_OPEN_STATUS]: START_DATE_OPEN_LABELS,
  [DESIGN_CHANGE_STATUS]: DESIGN_CHANGE_LABELS,
  [SCOPE_OPEN_STATUS]: SCOPE_OPEN_LABELS,
  noStatutoryDeadline: {
    labelEn: 'No statutory deadline',
    labelDe: 'Keine gesetzliche Frist',
  },
});

/** Statuses of calendar entries that carry no legally effective date. */
const UNDATED_STATUSES = new Set([
  'classificationRequired',
  'requiresLegalReview',
  START_DATE_OPEN_STATUS,
  'noStatutoryDeadline',
]);

export const AI_ACT_NORM_CALENDAR_SOURCES = Object.freeze({
  'eu-ai-act-2024-1689': {
    title: 'Regulation (EU) 2024/1689, authentic Official Journal text',
    url: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng',
    status: 'officialBindingText',
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
    ojPublicationDate: '2024-07-12',
    ojPublicationVerified: true,
    entryIntoForce: '2024-08-01',
    applicableFrom: '2026-08-02',
    verifiedAt: '2026-10-07',
    retrievedAt: '2026-10-06',
  },
  'eu-ai-act-art-113': {
    title: 'AI Act Service Desk, Article 113: Entry into force and application',
    url: 'https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113',
    status: 'officialTextReference',
    verifiedAt: '2026-10-07',
    retrievedAt: '2026-10-06',
  },
  'ec-ai-act-page-2026-05': {
    title: 'European Commission, AI Act policy page',
    url: 'https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai',
    status: 'commissionGuidance',
    retrievedAt: '2026-10-06',
  },
  'ec-ip-26-1024': {
    title: 'European Commission press release IP/26/1024',
    url: 'https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_26_1024/IP_26_1024_EN.pdf',
    status: 'politicalAgreementPressRelease',
    retrievedAt: '2026-05-17',
  },
  'council-trilogue-2026-05-07': {
    title:
      'Council of the EU press release: Artificial Intelligence — Council and Parliament agree to simplify and streamline rules',
    url: 'https://www.consilium.europa.eu/en/press/press-releases/2026/05/07/artificial-intelligence-council-and-parliament-agree-to-simplify-and-streamline-rules/',
    status: 'politicalAgreementPressRelease',
    retrievedAt: '2026-10-06',
  },
  'ep-plenary-2026-06-16': {
    title: 'European Parliament, plenary vote on the Digital Omnibus on AI (423-57-174)',
    url: 'https://oeil.europarl.europa.eu/oeil/en/document-summary?id=1905596',
    status: 'formalAdoptionStep',
    retrievedAt: '2026-10-06',
  },
  'council-final-2026-06-29': {
    title:
      'Council of the EU press release: Artificial Intelligence — Council gives final green light to simplify and streamline rules',
    url: 'https://www.consilium.europa.eu/en/press/press-releases/2026/06/29/artificial-intelligence-council-gives-final-green-light-to-simplify-and-streamline-rules/',
    status: 'formalAdoptionStep',
    retrievedAt: '2026-10-06',
  },
  'eu-ai-act-digital-omnibus-signed-final-2026': {
    title: 'Digital Omnibus on AI — signed final legislative text, PE-CONS 30/1/26 REV 1',
    url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CONSIL:PE_30_2026_REV_1',
    status: 'supersededSignedFinalText',
    bindingLevel: AI_ACT_BINDING_LEVEL.informationalOfficial,
    ojPublicationDate: '2026-07-24',
    entryIntoForce: '2026-07-27',
    applicableFrom: '2026-07-27',
    verifiedAt: '2026-07-24',
    retrievedAt: '2026-07-24',
  },
  'eu-ai-act-digital-omnibus-oj': {
    title: 'Regulation (EU) 2026/1744, authentic Official Journal text - Digital Omnibus on AI',
    url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202601744',
    status: 'officialBindingText',
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    ojPublicationDate: '2026-07-24',
    ojPublicationVerified: true,
    entryIntoForce: '2026-07-27',
    applicableFrom: '2026-07-27',
    verifiedAt: '2026-10-07',
    retrievedAt: '2026-10-06',
  },
  'ep-oeil-digital-omnibus-ai-2026': {
    title: 'European Parliament Legislative Observatory, procedure 2025/0359(COD)',
    url: 'https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2025%2F0359%28COD%29',
    status: 'officialProcedureStatus',
    bindingLevel: AI_ACT_BINDING_LEVEL.informationalOfficial,
    ojPublicationDate: null,
    entryIntoForce: null,
    applicableFrom: null,
    verifiedAt: '2026-10-07',
    retrievedAt: '2026-10-06',
  },
});

/**
 * Historical pre-amendment statutory application date for Annex III high-risk
 * obligations under Article 113(2) of Regulation (EU) 2024/1689.
 *
 * Regulation (EU) 2026/1744 replaced this date with 2 December 2027. The
 * historical value is retained only as provenance for explicit simulations
 * before the amending Regulation entered into force. It must never be used as
 * the current fallback for an unresolved classification.
 */
export const AI_ACT_STATUTORY_BASELINE = Object.freeze({
  kind: 'annexIII',
  date: '2026-08-02',
  labelEn: '2 August 2026',
  labelDe: '2. August 2026',
  basis: 'Regulation (EU) 2024/1689, Article 113, second paragraph',
  basisDe: 'Verordnung (EU) 2024/1689, Artikel 113 UAbs. 2',
});

/**
 * Historical pre-amendment statutory application date for Annex I
 * product-integrated high-risk AI systems under Article 113(3)(c) of
 * Regulation (EU) 2024/1689.
 *
 * Regulation (EU) 2026/1744 replaced this date with 2 August 2028. The
 * historical value is retained only as provenance for explicit simulations
 * before the amending Regulation entered into force.
 *
 * Derived from highRiskArticle6OneCurrentLaw so the product transition date is
 * maintained in a single place.
 */
export const AI_ACT_PRODUCT_STATUTORY_BASELINE = Object.freeze({
  kind: 'annexIProduct',
  date: '2027-08-02',
  labelEn: '2 August 2027',
  labelDe: '2. August 2027',
  basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (c)',
  basisDe: 'Verordnung (EU) 2024/1689, Artikel 113 UAbs. 3 Buchst. c',
});

export const AI_ACT_TRANSPARENCY_STATUTORY_BASELINE = Object.freeze({
  kind: 'article50',
  date: '2026-08-02',
  labelEn: '2 August 2026',
  labelDe: '2. August 2026',
  basis: 'Regulation (EU) 2024/1689, Article 113, second paragraph',
  basisDe: 'Verordnung (EU) 2024/1689, Artikel 113 UAbs. 2',
});

/**
 * Current amended application dates used when an assessment contains both an
 * Annex I product route and an Annex III route. The historical dates above are
 * deliberately not reused for current product output.
 */
export const AI_ACT_ANNEX_III_AMENDED_BASELINE = Object.freeze({
  kind: 'annexIII',
  date: '2027-12-02',
  labelEn: '2 December 2027',
  labelDe: '2. Dezember 2027',
  basis:
    'Regulation (EU) 2026/1744, Article 1(40)(b)(i) - Chapter III, Sections 1 to 3 for Article 6(2) and Annex III high-risk AI systems',
  basisDe:
    'Verordnung (EU) 2026/1744, Artikel 1 Nummer 40 Buchstabe b Ziffer i - Kapitel III Abschnitte 1 bis 3 für Hochrisiko-KI-Systeme nach Artikel 6 Absatz 2 und Anhang III',
});

export const AI_ACT_ANNEX_I_AMENDED_BASELINE = Object.freeze({
  kind: 'annexIProduct',
  date: '2028-08-02',
  labelEn: '2 August 2028',
  labelDe: '2. August 2028',
  basis:
    'Regulation (EU) 2026/1744, Article 1(40)(b)(ii) - Chapter III, Sections 1 to 3 for Article 6(1) and Annex I high-risk AI systems',
  basisDe:
    'Verordnung (EU) 2026/1744, Artikel 1 Nummer 40 Buchstabe b Ziffer ii - Kapitel III Abschnitte 1 bis 3 für Hochrisiko-KI-Systeme nach Artikel 6 Absatz 1 und Anhang I',
});

/**
 * Current binding application dates for a mixed Annex I / Annex III case.
 * Both dates are shown until the assessment establishes which route governs.
 */
export const AI_ACT_MIXED_STATUTORY_BASELINES = Object.freeze([
  AI_ACT_ANNEX_III_AMENDED_BASELINE,
  AI_ACT_ANNEX_I_AMENDED_BASELINE,
]);

const AI_ACT_HISTORICAL_MIXED_STATUTORY_BASELINES = Object.freeze([
  AI_ACT_STATUTORY_BASELINE,
  AI_ACT_PRODUCT_STATUTORY_BASELINE,
]);

export const AI_ACT_NORM_CALENDAR = Object.freeze({
  prohibitedPractices: {
    date: '2025-02-02',
    labelEn: '2 February 2025',
    labelDe: '2. Februar 2025',
    status: 'inForce',
    basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (a)',
    scope: ['prohibitedPractices', 'chapterI', 'chapterII'],
    sourceRefs: ['eu-ai-act-art-113', 'ec-ai-act-page-2026-05'],
    reviewStatus: 'reviewed-2026-05-17',
  },
  /**
   * Digital Omnibus on AI, new Art. 5 prohibition on AI systems generating
   * non-consensual intimate imagery (NCII) or CSAM: a transition period until
   * 2 December 2026, distinct from the long-standing Art. 5(1)(a)-(h) bans
   * (which remain in force since 2 February 2025). Selected contextually via
   * resolveDeadlineKey() - only when the sole prohibited-practice fact is
   * one of NCII_CSAM_PROHIBITED_VALUES; any Art. 5(1)(a)-(h) ban present alongside it keeps the
   * stricter, already-in-force prohibitedPractices date.
   */
  prohibitedNciiCsamTransition: {
    date: '2026-12-02',
    labelEn: '2 December 2026',
    labelDe: '2. Dezember 2026',
    status: 'scheduled',
    basis:
      'Regulation (EU) 2026/1744, Article 1(7) and Article 1(40)(a) - new Article 5 prohibitions for AI systems generating non-consensual intimate imagery (NCII) or CSAM; applicable from 2 December 2026',
    basisDe:
      'Verordnung (EU) 2026/1744, Artikel 1 Nummer 7 und Artikel 1 Nummer 40 Buchstabe a - neue Verbote nach Artikel 5 für KI-Systeme zur Erzeugung nicht-einvernehmlicher intimer Inhalte (NCII) oder von CSAM; anwendbar ab 2. Dezember 2026',
    scope: ['prohibitedPractices', 'nciiCsamGeneration', 'chapterI', 'chapterII'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'reviewed-2026-07-24',
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    applicableFrom: '2026-12-02',
  },
  aiLiteracy: {
    date: '2025-02-02',
    labelEn: '2 February 2025',
    labelDe: '2. Februar 2025',
    status: 'inForce',
    basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (a)',
    scope: ['aiLiteracy', 'chapterI'],
    sourceRefs: ['eu-ai-act-art-113', 'ec-ai-act-page-2026-05'],
    reviewStatus: 'reviewed-2026-05-17',
  },
  gpaiObligations: {
    date: '2025-08-02',
    labelEn: '2 August 2025',
    labelDe: '2. August 2025',
    status: 'inForce',
    basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (b)',
    scope: [
      'gpaiProvider',
      'gpaiProviderOpenSourceNonSystemic',
      'gpaiSystemicRisk',
      'authorisedRepresentativeGpai',
      'chapterV',
    ],
    sourceRefs: ['eu-ai-act-art-113', 'ec-ai-act-page-2026-05'],
    reviewStatus: 'reviewed-2026-05-17',
  },
  governanceAuthorities: {
    date: '2025-08-02',
    labelEn: '2 August 2025',
    labelDe: '2. August 2025',
    status: 'inForce',
    basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (b)',
    scope: ['nationalAuthorityRouting', 'chapterVII'],
    sourceRefs: ['eu-ai-act-art-113', 'eu-ai-act-2024-1689'],
    reviewStatus: 'reviewed-2026-07-23',
  },
  transparencyRules: {
    date: '2026-08-02',
    labelEn: '2 August 2026',
    labelDe: '2. August 2026',
    status: 'scheduled',
    basis: 'Regulation (EU) 2024/1689, Article 113, second paragraph',
    scope: [
      'transparencyNaturalPersons',
      'transparencySyntheticContent',
      'transparencyEmotionBiometric',
      'transparencyDeepfake',
      'transparencyPublicInterestText',
      'article50',
    ],
    sourceRefs: ['eu-ai-act-art-113', 'ec-ai-act-page-2026-05'],
    reviewStatus: 'reviewed-2026-05-17',
  },
  generalApplication: {
    date: '2026-08-02',
    labelEn: '2 August 2026',
    labelDe: '2. August 2026',
    status: 'scheduled',
    basis: 'Regulation (EU) 2024/1689, Article 113, second paragraph',
    scope: ['generalApplication'],
    sourceRefs: ['eu-ai-act-art-113', 'ec-ai-act-page-2026-05'],
    reviewStatus: 'reviewed-2026-05-17',
  },
  /**
   * Default commencement of Digital Omnibus amendments which do not carry a
   * later provision-specific application date. The product release activates
   * this layer statically and records the legal entry-into-force date without
   * exposing a temporary three-day runtime state.
   */
  omnibusEntryIntoForce: {
    date: '2026-07-27',
    labelEn: '27 July 2026',
    labelDe: '27. Juli 2026',
    status: 'inForce',
    basis: 'Regulation (EU) 2026/1744, Article 4 - entry into force on 27 July 2026',
    basisDe: 'Verordnung (EU) 2026/1744, Artikel 4 - Inkrafttreten am 27. Juli 2026',
    scope: ['digital-omnibus-default-commencement'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'reviewed-2026-07-24',
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    ojPublicationDate: '2026-07-24',
    entryIntoForce: '2026-07-27',
    applicableFrom: '2026-07-27',
  },
  highRiskArticle6OneCurrentLaw: {
    date: '2027-08-02',
    labelEn: '2 August 2027',
    labelDe: '2. August 2027',
    status: 'scheduled',
    basis: 'Regulation (EU) 2024/1689, Article 113, third paragraph, point (c)',
    scope: ['article6-1-current-law', 'annexI-product-high-risk'],
    sourceRefs: ['eu-ai-act-art-113'],
    reviewStatus: 'superseded-for-omnibus-tracked-contexts',
  },
  highRiskCertainAreasPoliticalAgreement: {
    date: '2027-12-02',
    labelEn: '2 December 2027',
    labelDe: '2. Dezember 2027',
    status: 'scheduled',
    basis:
      'Regulation (EU) 2026/1744, Article 1(40)(b)(i) - Chapter III, Sections 1 to 3 apply to Article 6(2) and Annex III high-risk AI systems from 2 December 2027',
    basisDe:
      'Verordnung (EU) 2026/1744, Artikel 1 Nummer 40 Buchstabe b Ziffer i - Kapitel III Abschnitte 1 bis 3 gelten für Hochrisiko-KI-Systeme nach Artikel 6 Absatz 2 und Anhang III ab 2. Dezember 2027',
    // Scope covers ALL of Annex III,
    // not only 5 areas. Kept in sync
    // with every HR4-selectable Annex III value in CERTAIN_HIGH_RISK_AREA_VALUES.
    scope: [
      'annexIII-high-risk-areas',
      'biometrics',
      'criticalInfrastructure',
      'education',
      'employment',
      'essentialPublicServices',
      'essentialCredit',
      'essentialInsurance',
      'emergencyServices',
      'essentialServices',
      'lawEnforcement',
      'migration',
      'justice',
      'asylum',
      'borderControl',
    ],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'reviewed-2026-07-24',
    statutoryBaseline: AI_ACT_STATUTORY_BASELINE,
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    applicableFrom: '2027-12-02',
  },
  highRiskProductIntegratedPoliticalAgreement: {
    date: '2028-08-02',
    labelEn: '2 August 2028',
    labelDe: '2. August 2028',
    status: 'scheduled',
    basis:
      'Regulation (EU) 2026/1744, Article 1(40)(b)(ii) - Chapter III, Sections 1 to 3 apply to Article 6(1) and Annex I high-risk AI systems from 2 August 2028',
    basisDe:
      'Verordnung (EU) 2026/1744, Artikel 1 Nummer 40 Buchstabe b Ziffer ii - Kapitel III Abschnitte 1 bis 3 gelten für Hochrisiko-KI-Systeme nach Artikel 6 Absatz 1 und Anhang I ab 2. August 2028',
    scope: ['product-integrated-high-risk', 'annexI-product-high-risk', 'lifts', 'toys'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'reviewed-2026-07-24',
    statutoryBaseline: AI_ACT_PRODUCT_STATUTORY_BASELINE,
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    applicableFrom: '2028-08-02',
  },
  /**
   * Digital Omnibus on AI grace period for the machine-readable marking duty
   * (Art. 50(2)): AI systems placed on the market before 2 August 2026 have
   * until 2 December 2026. Putting a system into service without prior market
   * placement does not trigger this grace period. All other Art. 50 duties
   * keep the 2 August 2026 statutory baseline. Selected
   * contextually via resolveDeadlineKey() based on
   * entityProps.placedOnMarketBefore20260802 — see
   * TRANSPARENCY_MARKING_DEADLINE_KEY below.
   */
  transparencyMarkingGracePeriod: {
    date: '2026-12-02',
    labelEn: '2 December 2026',
    labelDe: '2. Dezember 2026',
    status: 'scheduled',
    basis:
      'Regulation (EU) 2026/1744, Article 1(39)(b), adding Article 111(4) - providers of AI systems, including general-purpose AI systems, generating synthetic audio, image, video or text content and placed on the market before 2 August 2026 must comply with Article 50(2) by 2 December 2026',
    basisDe:
      'Verordnung (EU) 2026/1744, Artikel 1 Nummer 39 Buchstabe b mit dem neuen Artikel 111 Absatz 4 - Anbieter von KI-Systemen einschließlich KI-Systemen mit allgemeinem Verwendungszweck, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen und vor dem 2. August 2026 in Verkehr gebracht wurden, müssen Artikel 50 Absatz 2 bis zum 2. Dezember 2026 erfüllen',
    scope: ['transparencySyntheticContent'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'reviewed-2026-07-24',
    statutoryBaseline: AI_ACT_TRANSPARENCY_STATUTORY_BASELINE,
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    applicableFrom: '2026-12-02',
  },
  requiresLegalClassification: {
    date: null,
    labelEn: 'Classification required',
    labelDe: 'Klassifikation erforderlich',
    status: 'classificationRequired',
    basis: 'A single deadline cannot be selected until the role and high-risk route are complete',
    basisDe:
      'Eine einzelne Frist kann erst nach vollständiger Bestimmung von Rolle und Hochrisiko-Pfad ausgewählt werden',
    scope: ['classificationRequired'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'classification-required',
    statutoryBaseline: null,
    review: {
      reason:
        'Complete the assessment classification and confirm whether the Annex I or Annex III high-risk route applies before selecting a single deadline.',
      reasonDe:
        'Vervollständigen Sie die Assessment-Klassifikation und bestätigen Sie, ob der Hochrisiko-Pfad nach Anhang I oder Anhang III gilt, bevor eine einzelne Frist ausgewählt wird.',
      owner: 'assessment-owner',
    },
  },
  [ANNEX_III_EXCEPTION_DEADLINE_KEY]: ANNEX_III_EXCEPTION_CALENDAR_ENTRY,
  // Recommended checks of deployers, importers and distributors: Art. 6(4) and Art. 49(2) bind the
  // provider only.
  noStatutoryDeadline: {
    date: null,
    labelEn: 'No statutory deadline',
    labelDe: 'Keine gesetzliche Frist',
    status: 'noStatutoryDeadline',
    basis:
      'Documentation and registration are obligations of the provider (Art. 6(4), Art. 49(2)). These items are a recommended due diligence check.',
    basisDe:
      'Dokumentation und Registrierung treffen den Anbieter (Art. 6 Abs. 4, Art. 49 Abs. 2). Diese Punkte sind eine empfohlene Sorgfaltsprüfung.',
    scope: ['annexIIIExceptionDueDiligence'],
    sourceRefs: ['eu-ai-act-2024-1689'],
    reviewStatus: 'no-statutory-deadline',
    statutoryBaseline: null,
  },
  requiresLegalClassificationMixedProduct: {
    date: null,
    labelEn: 'Legal classification required',
    labelDe: 'Juristische Einordnung erforderlich',
    status: 'requiresLegalReview',
    basis: 'The assessment contains both Annex I and Annex III high-risk routes',
    basisDe:
      'Das Assessment enthält sowohl einen Anhang-I- als auch einen Anhang-III-Hochrisiko-Pfad',
    scope: ['requiresLegalReview', 'annexI-product-high-risk', 'annexIII-high-risk-areas'],
    sourceRefs: ['eu-ai-act-digital-omnibus-oj'],
    reviewStatus: 'case-specific-legal-review-required',
    // Regulation (EU) 2026/1744 assigns different current application dates
    // to Annex III (2 Dec 2027) and Annex I (2 Aug 2028). Both are surfaced;
    // no historical pre-amendment date is used as the current fallback.
    dualStatutoryBaselines: AI_ACT_MIXED_STATUTORY_BASELINES,
    review: {
      reason:
        'This assessment combines Annex I and Annex III high-risk routes. Confirm whether both sets of obligations apply or obtain a case-specific legal classification before selecting one governing deadline.',
      reasonDe:
        'Dieses Assessment verbindet Hochrisiko-Pfade nach Anhang I und Anhang III. Bestätigen Sie, ob beide Pflichtensätze gelten, oder lassen Sie den Einzelfall juristisch einordnen, bevor eine einzelne maßgebliche Frist ausgewählt wird.',
      owner: 'legal-product-review',
    },
  },
});

const CONTEXTUAL_HIGH_RISK_DEADLINE_KEY = 'highRiskContextual';
const TRANSPARENCY_MARKING_DEADLINE_KEY = 'transparencyMarkingContextual';
const CONTEXTUAL_PROHIBITED_DEADLINE_KEY = 'prohibitedPracticesContextual';
const OMNIBUS_ENTRY_INTO_FORCE_KEY = 'omnibusEntryIntoForce';

/** The new Digital Omnibus on AI Art. 5 prohibition; routed contextually
 * because it carries its own transition date, distinct from the
 * Art. 5(1)(a)-(h) bans that remain in force since 2 February 2025. */
const NCII_CSAM_PROHIBITED_VALUES = new Set([
  'nciiCsamGeneration',
  'nciiGenerationOrManipulation',
  'csamGenerationOrManipulation',
]);

const HIGH_RISK_CONTEXTUAL_OBLIGATIONS = new Set([
  'providerHighRisk',
  'deployerHighRisk',
  'distributorHighRisk',
  'importerHighRisk',
  'fundamentalRightsImpactAssessment',
]);

// Every Annex III area selectable in HR4 (data/eu-ai-act/questions.js),
// including the hidden broad-category value `essentialServices` kept for
// imported assessments. The 2 December 2027 postponement covers ALL of
// Annex III, not only a subset - a drift guard test pins this set against
// HR4's option list so a new HR4 value cannot silently fall back to
// requiresLegalClassification.
const CERTAIN_HIGH_RISK_AREA_VALUES = new Set([
  'biometrics',
  'criticalInfrastructure',
  'education',
  'employment',
  'essentialPublicServices',
  'essentialCredit',
  'essentialInsurance',
  'emergencyServices',
  'essentialServices',
  'lawEnforcement',
  'migration',
  'justice',
]);

function listFrom(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value instanceof Set) return [...value].filter(Boolean);
  if (value == null || value === '') return [];
  return [value];
}

function answersFromContext(context = {}) {
  return context.answers && typeof context.answers === 'object'
    ? context.answers
    : context.flowchart?.answers && typeof context.flowchart.answers === 'object'
      ? context.flowchart.answers
      : {};
}

function selectedAnswerValues(answers, questionId) {
  return listFrom(answers?.[questionId]).filter((value) => value !== 'none');
}

function textIncludesAny(values, patterns) {
  return listFrom(values).some((value) => {
    const text = String(value || '').toLowerCase();
    return patterns.some((pattern) => text.includes(pattern));
  });
}

// Annex III area extraction is delegated to the canonical
// resolveClassificationContext() resolver (data/eu-ai-act/classification-context.js)
// - see its file-level comment for why `answers.HR4` is the only reliable
// source and a bare `context.annexIII` / `context.flowchart.annexIII` field
// never actually carries data on a real persisted/exported `aiact` slice.
function selectedAnnexIIIAreas(context = {}) {
  return highRiskAnnexIIIAreas({
    annexIII: resolveClassificationContext(context).annexIIIAreas,
    answers: answersFromContext(context),
    transparencyFunctions:
      context.transparencyFunctions ?? context.flowchart?.transparencyFunctions,
  });
}

function hasAnyAnnexIIIContext(context = {}) {
  return (
    selectedAnnexIIIAreas(context).length > 0 ||
    textIncludesAny(context.highRiskBasis ?? context.flowchart?.highRiskBasis, ['annex iii'])
  );
}

/** Selected R3 prohibited-practice values (mirrors selectedAnnexIIIAreas()). */
function selectedProhibitedPractices(context = {}) {
  const answers = answersFromContext(context);
  return [
    ...selectedAnswerValues(answers, 'R3'),
    ...listFrom(context.prohibitedPractices),
    ...listFrom(context.flowchart?.prohibitedPractices),
  ].filter((value) => value !== 'none');
}

/**
 * The new NCII/CSAM prohibition (Art. 5) gets its own 2 December 2026
 * transition-period entry ONLY when it is the sole prohibited-practice fact.
 * Any Art. 5(1)(a)-(h) ban present alongside it means the stricter,
 * already-in-force prohibitedPractices date (2 February 2025) still governs -
 * the strictest applicable rule always wins.
 */
function resolveProhibitedDeadlineKey(context = {}) {
  const practices = selectedProhibitedPractices(context);
  const hasNciiCsam = practices.some((value) => NCII_CSAM_PROHIBITED_VALUES.has(value));
  const hasOtherBan = practices.some((value) => !NCII_CSAM_PROHIBITED_VALUES.has(value));
  if (hasNciiCsam && !hasOtherBan) return 'prohibitedNciiCsamTransition';
  return 'prohibitedPractices';
}

function hasCertainHighRiskAreaContext(context = {}) {
  const selectedAreas = selectedAnnexIIIAreas(context);
  if (selectedAreas.some((value) => CERTAIN_HIGH_RISK_AREA_VALUES.has(value))) return true;
  return textIncludesAny(context.highRiskBasis ?? context.flowchart?.highRiskBasis, [
    'biometrics',
    'critical infrastructure',
    'education',
    'employment',
    'essential service',
    'creditworthiness',
    'credit score',
    'insurance',
    'emergency service',
    'law enforcement',
    'migration',
    'asylum',
    'border control',
    'justice',
    'democratic process',
  ]);
}

function hasProductIntegratedContext(context = {}) {
  // Annex I product-integrated status is resolved from `answers.HR1/HR2/HR6`
  // via the canonical resolveClassificationContext() resolver
  // (data/eu-ai-act/classification-context.js). The convenience fields
  // `context.annexISectionA` / `annexISectionB` / `safetyComponentCategories`
  // (and their `context.flowchart.*` twins) are not read: questions.js sets
  // them on the LIVE engine state only, they never survive the domain-core
  // flowchart engine's `exportAnswers()` and are empty on a persisted or
  // exported `aiact` slice.
  const { productIntegrated } = resolveClassificationContext(context).annexIContext;
  const highRiskBasisText = listFrom(context.highRiskBasis ?? context.flowchart?.highRiskBasis)
    .map((value) => String(value || '').toLowerCase())
    .join(' | ');
  const annexIBasis =
    /\bannex i(?!i)\b/.test(highRiskBasisText) ||
    highRiskBasisText.includes('product with ai safety component');
  // A selected product law alone does not make the system high-risk under Art. 6(1); the recorded
  // basis decides which date of Art. 113 applies.
  return annexIBasis || (productIntegrated && !highRiskBasisText.includes('annex iii'));
}

/**
 * High-risk through a product under Annex I, Section B, without one under Section A. Art. 2(2) names
 * no obligation of Chapter III for Section B: beside Annex III, the date of Annex I assigns none.
 */
function isLimitedToSectionB(context = {}) {
  const basis = listFrom(context.highRiskBasis ?? context.flowchart?.highRiskBasis).map(String);
  if (basis.some((entry) => /\bAnnex I, Section [AB]\b/.test(entry)))
    return !basis.some((entry) => /\bAnnex I, Section A\b/.test(entry));
  const { annexISectionA, annexISectionB } = resolveClassificationContext(context).annexIContext;
  return annexISectionB.length > 0 && annexISectionA.length === 0;
}

function normalizeDeadlineKey(key) {
  return key && typeof key === 'string' ? key : 'requiresLegalClassification';
}

function entityPropsFromContext(context = {}) {
  return context.entityProps && typeof context.entityProps === 'object'
    ? context.entityProps
    : context.flowchart?.entityProps && typeof context.flowchart.entityProps === 'object'
      ? context.flowchart.entityProps
      : {};
}

/**
 * Resolves the Art. 50(2) marking obligation to the Digital Omnibus grace
 * period (2 Dec 2026) only when the wizard has confirmed the AI system was
 * placed on the market before
 * 2 Aug 2026. Unanswered or "no" both fall back to the standard 2 Aug 2026
 * baseline - the answer is opt-in evidence for the later date, never assumed.
 * Only confirmed market placement qualifies; the combined
 * placement/putting-into-service property is not sufficient evidence.
 */
function hasConfirmedPreExistingPlacement(context = {}) {
  const entityProps = entityPropsFromContext(context);
  return entityProps.placedOnMarketBefore20260802 === true;
}

function resolveDeadlineKey(obligation = {}, context = {}) {
  const requestedKey = normalizeDeadlineKey(obligation.deadlineKey);
  if (requestedKey === TRANSPARENCY_MARKING_DEADLINE_KEY) {
    return hasConfirmedPreExistingPlacement(context)
      ? 'transparencyMarkingGracePeriod'
      : 'transparencyRules';
  }
  if (requestedKey === CONTEXTUAL_PROHIBITED_DEADLINE_KEY) {
    return resolveProhibitedDeadlineKey(context);
  }
  if (requestedKey !== CONTEXTUAL_HIGH_RISK_DEADLINE_KEY) return requestedKey;

  const annexIII = hasAnyAnnexIIIContext(context);
  const productIntegrated =
    hasProductIntegratedContext(context) && !(annexIII && isLimitedToSectionB(context));
  const certainHighRiskArea = hasCertainHighRiskAreaContext(context);
  // Mixed Annex I product + Annex III: the two portions carry different
  // statutory transition dates (2 Aug 2028 vs. 2 Dec 2027), so route to a
  // dedicated entry that surfaces both rather than asserting one primary date.
  if (productIntegrated && annexIII) return 'requiresLegalClassificationMixedProduct';
  if (productIntegrated) return 'highRiskProductIntegratedPoliticalAgreement';
  if (certainHighRiskArea) return 'highRiskCertainAreasPoliticalAgreement';
  if (annexIII) return 'requiresLegalClassification';

  return 'requiresLegalClassification';
}

export function getAiActNormCalendarEntry(deadlineKey) {
  return AI_ACT_NORM_CALENDAR[deadlineKey] || AI_ACT_NORM_CALENDAR.requiresLegalClassification;
}

export function getAiActDeadlineStatusLabel(status, locale = 'en') {
  const entry = AI_ACT_DEADLINE_STATUS[status] || AI_ACT_DEADLINE_STATUS.requiresLegalReview;
  return locale === 'de' ? entry.labelDe : entry.labelEn;
}

export function getAiActDeadlineLabel(deadlineInfo, locale = 'en') {
  if (!deadlineInfo) return '';
  return locale === 'de'
    ? deadlineInfo.labelDe || deadlineInfo.labelEn || ''
    : deadlineInfo.labelEn || deadlineInfo.labelDe || '';
}

const AI_ACT_MONTHS_EN = Object.freeze([
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]);
const AI_ACT_MONTHS_DE = Object.freeze([
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]);

function formatAiActIsoDateLabels(value) {
  const timestamp = aiActIsoDateToUtcTimestamp(value);
  if (timestamp === null) return { labelEn: '', labelDe: '' };
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const month = date.getUTCMonth();
  const year = date.getUTCFullYear();
  return {
    labelEn: `${day} ${AI_ACT_MONTHS_EN[month]} ${year}`,
    labelDe: `${day}. ${AI_ACT_MONTHS_DE[month]} ${year}`,
  };
}

function statusAtDate(date, asOfDate, fallback = 'scheduled') {
  const dateTimestamp = aiActIsoDateToUtcTimestamp(date);
  const asOfTimestamp = aiActIsoDateToUtcTimestamp(asOfDate);
  if (dateTimestamp === null || asOfTimestamp === null) return fallback;
  return asOfTimestamp >= dateTimestamp ? 'inForce' : 'scheduled';
}

function earliestAiActIsoDate(values = []) {
  return values.filter((value) => aiActIsoDateToUtcTimestamp(value) !== null).sort()[0] || null;
}

/**
 * Resolve the date from which the currently binding legal baseline is
 * applicable to a checklist control.
 *
 * `deadlineInfo.date` is deliberately not authoritative here: for adopted
 * amendments it can be the later Omnibus candidate while the current
 * Regulation remains the operative baseline. Where the classification is
 * unresolved, the statutory baseline(s) are used fail-closed; a mixed Annex I
 * / Annex III case therefore uses the earliest possible binding date until the
 * governing route has been established.
 */
export function resolveAiActOperativeApplicationDate(deadlineInfo = {}) {
  if (!deadlineInfo || typeof deadlineInfo !== 'object') return null;

  const operativeDate = earliestAiActIsoDate([
    deadlineInfo.operativeDeadlineDate,
    deadlineInfo.operativeDeadline?.applicableFrom,
    deadlineInfo.operativeDeadline?.date,
  ]);
  if (operativeDate) return operativeDate;

  const statutoryDate = earliestAiActIsoDate([
    deadlineInfo.statutoryBaseline?.date,
    ...listFrom(deadlineInfo.dualStatutoryBaselines).map((baseline) => baseline?.date),
  ]);
  if (statutoryDate) return statutoryDate;

  if (
    deadlineInfo.legalLayer === AI_ACT_LEGAL_LAYER.currentLaw &&
    deadlineInfo.isLegallyEffective !== false
  ) {
    return earliestAiActIsoDate([deadlineInfo.applicableFrom, deadlineInfo.date]);
  }
  return null;
}

function notBeforeEntryIntoForce(applicationDate, entryIntoForce) {
  const applicationTimestamp = aiActIsoDateToUtcTimestamp(applicationDate);
  const entryTimestamp = aiActIsoDateToUtcTimestamp(entryIntoForce);
  if (applicationTimestamp === null) return entryIntoForce || null;
  if (entryTimestamp === null) return applicationDate;
  return entryTimestamp > applicationTimestamp ? entryIntoForce : applicationDate;
}

function currentBaselineDeadline(entry, legalStatus) {
  const baseline = entry.statutoryBaseline;
  if (!baseline || typeof baseline !== 'object') return null;
  const status = statusAtDate(baseline.date, legalStatus.asOfDate);
  const sourceRefs = ['eu-ai-act-2024-1689', 'eu-ai-act-art-113'];
  return {
    key: 'statutoryBaseline',
    ...baseline,
    status,
    statusLabelEn: getAiActDeadlineStatusLabel(status, 'en'),
    statusLabelDe: getAiActDeadlineStatusLabel(status, 'de'),
    applicableFrom: baseline.date || null,
    legalLayer: AI_ACT_LEGAL_LAYER.currentLaw,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
    isLegallyEffective: true,
    sourceRefs,
    sources: sourceRefs.map((sourceRef) => AI_ACT_NORM_CALENDAR_SOURCES[sourceRef]).filter(Boolean),
  };
}

function isAdoptedOmnibusDeadlineEntry(key, entry) {
  if (entry.date == null && UNDATED_STATUSES.has(entry.status)) return false;
  return (
    entry.legalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    entry.legalLayer === AI_ACT_LEGAL_LAYER.inForce ||
    entry.status === 'formallyAdoptedPendingOJPublication' ||
    listFrom(entry.sourceRefs).includes('eu-ai-act-digital-omnibus-oj') ||
    key === OMNIBUS_ENTRY_INTO_FORCE_KEY
  );
}

function resolveDeadlineLegalLayers(key, entry, legalStatus) {
  const isAdoptedOmnibusEntry = isAdoptedOmnibusDeadlineEntry(key, entry);

  if (!isAdoptedOmnibusEntry) {
    const status =
      entry.status === 'scheduled'
        ? statusAtDate(entry.date, legalStatus.asOfDate, entry.status)
        : entry.status || 'requiresLegalReview';
    const current = {
      key,
      date: entry.date || null,
      labelEn: entry.labelEn || '',
      labelDe: entry.labelDe || entry.labelEn || '',
      status,
      statusLabelEn: getAiActDeadlineStatusLabel(status, 'en'),
      statusLabelDe: getAiActDeadlineStatusLabel(status, 'de'),
      applicableFrom: entry.applicableFrom ?? entry.date ?? null,
      legalLayer: AI_ACT_LEGAL_LAYER.currentLaw,
      bindingLevel:
        UNDATED_STATUSES.has(entry.status)
          ? AI_ACT_BINDING_LEVEL.informationalOfficial
          : AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
      isLegallyEffective: !UNDATED_STATUSES.has(entry.status),
    };
    return {
      candidate: current,
      operative: current.isLegallyEffective ? current : null,
      future: null,
      layers: {
        [AI_ACT_LEGAL_LAYER.currentLaw]: current,
        [AI_ACT_LEGAL_LAYER.adoptedFuture]: null,
        [AI_ACT_LEGAL_LAYER.inForce]: null,
      },
    };
  }

  const amendmentInForce = legalStatus.operativeLayer === AI_ACT_LEGAL_LAYER.inForce;
  const dynamicEntryDate =
    key === OMNIBUS_ENTRY_INTO_FORCE_KEY
      ? legalStatus.entryIntoForce
      : notBeforeEntryIntoForce(entry.date || null, legalStatus.entryIntoForce);
  const dynamicLabels =
    dynamicEntryDate && dynamicEntryDate !== entry.date
      ? formatAiActIsoDateLabels(dynamicEntryDate)
      : {
          labelEn: entry.labelEn || '',
          labelDe: entry.labelDe || entry.labelEn || '',
        };
  const publishedPendingEntry = legalStatus.legalStatus === 'published_pending_entry_into_force';
  const candidateStatus = legalStatus.reviewRequired
    ? 'requiresLegalReview'
    : amendmentInForce
      ? key === OMNIBUS_ENTRY_INTO_FORCE_KEY && legalStatus.activationMode === 'static-in-force'
        ? 'inForce'
        : statusAtDate(dynamicEntryDate, legalStatus.asOfDate)
      : publishedPendingEntry
        ? 'scheduled'
        : 'formallyAdoptedPendingOJPublication';
  const candidate = {
    key,
    date: dynamicEntryDate,
    ...dynamicLabels,
    status: candidateStatus,
    statusLabelEn: getAiActDeadlineStatusLabel(candidateStatus, 'en'),
    statusLabelDe: getAiActDeadlineStatusLabel(candidateStatus, 'de'),
    applicableFrom: dynamicEntryDate,
    legalLayer: amendmentInForce ? AI_ACT_LEGAL_LAYER.inForce : AI_ACT_LEGAL_LAYER.adoptedFuture,
    bindingLevel: amendmentInForce
      ? AI_ACT_BINDING_LEVEL.bindingAmendingLaw
      : publishedPendingEntry
        ? AI_ACT_BINDING_LEVEL.publishedPendingEntryIntoForce
        : AI_ACT_BINDING_LEVEL.adoptedPendingOj,
    isLegallyEffective: amendmentInForce,
  };
  const baseline = amendmentInForce ? null : currentBaselineDeadline(entry, legalStatus);

  return {
    candidate,
    operative: amendmentInForce ? candidate : baseline,
    future: amendmentInForce ? null : candidate,
    layers: {
      [AI_ACT_LEGAL_LAYER.currentLaw]: baseline,
      [AI_ACT_LEGAL_LAYER.adoptedFuture]: amendmentInForce ? null : candidate,
      [AI_ACT_LEGAL_LAYER.inForce]: amendmentInForce ? candidate : null,
    },
  };
}

export function resolveAiActDeadline(obligation = {}, context = {}, options = {}) {
  const key = resolveDeadlineKey(obligation, context);
  const entry = getAiActNormCalendarEntry(key);
  const sourceRefs = listFrom(entry.sourceRefs);
  const isAdoptedOmnibusEntry = isAdoptedOmnibusDeadlineEntry(key, entry);
  const legalStatusOptions =
    options.legalStatus && typeof options.legalStatus === 'object' ? options.legalStatus : options;
  const legalSnapshot = createAiActLegalSourceSnapshot({
    ...legalStatusOptions,
    asOfDate: legalStatusOptions.asOfDate,
    // A deadline may only inherit source-review findings from the legal
    // sources that establish that particular calendar entry. Without this
    // scope, an unrelated draft guideline or implementation FAQ can turn an
    // already-operative Art. 4/Art. 113 deadline into "legal review required".
    sourceRefs,
  });
  const legalStatus = legalSnapshot.legalStatus;
  const relevantSourceRefs = new Set([
    ...sourceRefs,
    ...(isAdoptedOmnibusEntry && legalStatus.officialJournalSourceRef
      ? [legalStatus.officialJournalSourceRef]
      : []),
  ]);
  const sourceFindings = legalSnapshot.releaseGate.findings.filter((finding) =>
    relevantSourceRefs.has(finding.sourceRef),
  );
  const sourceReleaseGate = {
    ...legalSnapshot.releaseGate,
    status: sourceFindings.length > 0 ? 'review-required' : 'ready',
    reviewRequired: sourceFindings.length > 0,
    findings: sourceFindings,
  };
  const legalLayers = resolveDeadlineLegalLayers(key, entry, legalStatus);
  const candidate = legalLayers.candidate;
  const status =
    sourceReleaseGate.reviewRequired && candidate.status !== 'requiresLegalReview'
      ? 'requiresLegalReview'
      : candidate.status;
  const reviewReasons = [
    ...new Set([
      ...(isAdoptedOmnibusEntry ? legalStatus.reviewReasons : []),
      ...sourceReleaseGate.findings.map((finding) => finding.reason),
    ]),
  ];
  const sourceSnapshot =
    options.includeSourceSnapshot === true
      ? {
          ...legalSnapshot,
          releaseGate: sourceReleaseGate,
          sources: legalSnapshot.sources.filter((source) => relevantSourceRefs.has(source.id)),
        }
      : null;
  const resolvedDualStatutoryBaselines =
    key === 'requiresLegalClassificationMixedProduct' &&
    legalStatus.operativeLayer !== AI_ACT_LEGAL_LAYER.inForce
      ? AI_ACT_HISTORICAL_MIXED_STATUTORY_BASELINES
      : listFrom(entry.dualStatutoryBaselines);

  return {
    key,
    date: candidate.date,
    labelEn: candidate.labelEn,
    labelDe: candidate.labelDe,
    status,
    statusLabelEn: getAiActDeadlineStatusLabel(status, 'en'),
    statusLabelDe: getAiActDeadlineStatusLabel(status, 'de'),
    basis: entry.basis || '',
    basisDe: entry.basisDe || entry.basis || '',
    scope: listFrom(entry.scope),
    sourceRefs,
    sources: sourceRefs.map((sourceRef) => AI_ACT_NORM_CALENDAR_SOURCES[sourceRef]).filter(Boolean),
    reviewStatus:
      reviewReasons.length > 0 || sourceReleaseGate.reviewRequired
        ? 'review-required'
        : entry.reviewStatus || '',
    statutoryBaseline: entry.statutoryBaseline || null,
    dualStatutoryBaselines: resolvedDualStatutoryBaselines,
    applicableFrom: candidate.applicableFrom,
    ojPublicationDate: legalStatus.ojPublicationDate,
    entryIntoForce: legalStatus.entryIntoForce,
    verifiedAt: legalStatus.verifiedAt,
    legalLayer: candidate.legalLayer,
    activeLegalLayer: legalLayers.operative?.legalLayer || null,
    bindingLevel: candidate.bindingLevel,
    isLegallyEffective: candidate.isLegallyEffective,
    isApplicable:
      candidate.isLegallyEffective &&
      statusAtDate(candidate.applicableFrom, legalStatus.asOfDate) === 'inForce',
    operativeDeadline: legalLayers.operative,
    operativeDeadlineDate: legalLayers.operative?.date || null,
    futureDeadline: legalLayers.future,
    futureDeadlineDate: legalLayers.future?.date || null,
    legalLayers: legalLayers.layers,
    legalStatus: {
      schemaVersion: legalStatus.schemaVersion,
      asOfDate: legalStatus.asOfDate,
      legalStatus: legalStatus.legalStatus,
      operativeLayer: legalStatus.operativeLayer,
      bindingLevel: legalStatus.bindingLevel,
      ojPublicationDate: legalStatus.ojPublicationDate,
      entryIntoForce: legalStatus.entryIntoForce,
      applicableFrom: legalStatus.applicableFrom,
      verifiedAt: legalStatus.verifiedAt,
      reviewRequired: legalStatus.reviewRequired || sourceReleaseGate.reviewRequired,
      reviewReasons,
      simulation: legalStatus.simulation,
    },
    sourceReviewGate: {
      status: sourceReleaseGate.status,
      reviewRequired: sourceReleaseGate.reviewRequired,
      findings: sourceReleaseGate.findings,
    },
    sourceSnapshot,
    review:
      obligation.deadlineReview ||
      entry.review ||
      (reviewReasons.length > 0
        ? {
            reason: reviewReasons.join(', '),
            owner: 'legal-product-review',
          }
        : null),
  };
}

function stripGermanLocalizedLabels(value) {
  if (!value || typeof value !== 'object') return value;
  const {
    labelDe: _labelDe,
    statusLabelDe: _statusLabelDe,
    basisDe: _basisDe,
    ...englishOnly
  } = value;
  return englishOnly;
}

function stripGermanDeadlineLabels(deadlineInfo) {
  if (!deadlineInfo || typeof deadlineInfo !== 'object') return deadlineInfo;
  const {
    labelDe: _labelDe,
    statusLabelDe: _statusLabelDe,
    basisDe: _basisDe,
    ...englishOnly
  } = deadlineInfo;
  // The nested statutory baselines carry their own labelDe/basisDe and would
  // otherwise leak German labels when includeGermanLabels is false.
  if (englishOnly.statutoryBaseline) {
    englishOnly.statutoryBaseline = stripGermanLocalizedLabels(englishOnly.statutoryBaseline);
  }
  if (Array.isArray(englishOnly.dualStatutoryBaselines)) {
    englishOnly.dualStatutoryBaselines = englishOnly.dualStatutoryBaselines.map(
      stripGermanLocalizedLabels,
    );
  }
  // Operative/future projections and the per-layer view are part of the same
  // English-only public model and therefore must not retain locale-explicit
  // German labels either.
  if (englishOnly.operativeDeadline) {
    englishOnly.operativeDeadline = stripGermanLocalizedLabels(englishOnly.operativeDeadline);
  }
  if (englishOnly.futureDeadline) {
    englishOnly.futureDeadline = stripGermanLocalizedLabels(englishOnly.futureDeadline);
  }
  if (englishOnly.legalLayers && typeof englishOnly.legalLayers === 'object') {
    englishOnly.legalLayers = Object.fromEntries(
      Object.entries(englishOnly.legalLayers).map(([layer, value]) => [
        layer,
        stripGermanLocalizedLabels(value),
      ]),
    );
  }
  // review.reasonDe is German-only context and must also be dropped.
  if (englishOnly.review && typeof englishOnly.review === 'object') {
    const { reasonDe: _reasonDe, ...reviewEnglishOnly } = englishOnly.review;
    englishOnly.review = reviewEnglishOnly;
  }
  return englishOnly;
}

/** The obligation with the deadline fields that views and exports read, all from one deadlineInfo. */
export function withAiActDeadlineInfo(obligation, deadlineInfo) {
  return {
    ...obligation,
    deadline: deadlineInfo.labelEn,
    deadlineDate: deadlineInfo.date,
    deadlineStatus: deadlineInfo.status,
    deadlineStatusLabel: deadlineInfo.statusLabelEn,
    deadlineBasis: deadlineInfo.basis,
    deadlineSourceRefs: deadlineInfo.sourceRefs,
    deadlineSources: deadlineInfo.sources,
    deadlineApplicableFrom: deadlineInfo.applicableFrom,
    deadlineLegalLayer: deadlineInfo.legalLayer,
    deadlineActiveLegalLayer: deadlineInfo.activeLegalLayer,
    deadlineBindingLevel: deadlineInfo.bindingLevel,
    deadlineIsLegallyEffective: deadlineInfo.isLegallyEffective,
    operativeDeadline: deadlineInfo.operativeDeadline,
    operativeDeadlineDate: deadlineInfo.operativeDeadlineDate,
    futureDeadline: deadlineInfo.futureDeadline,
    futureDeadlineDate: deadlineInfo.futureDeadlineDate,
    legalSourceSnapshot: deadlineInfo.sourceSnapshot,
    deadlineReview: obligation.deadlineReview || deadlineInfo.review || null,
    deadlineInfo,
  };
}

/**
 * Deadline of the norm calendar for an obligation group. Views and exports of an assessment use
 * enrichAssessedObligationDeadline() (./high-risk-start.js), which adds the transition rule.
 */
export function enrichAiActObligationDeadline(obligation = {}, context = {}, options = {}) {
  if (!obligation || typeof obligation !== 'object') return obligation;
  const resolvedDeadlineInfo = resolveAiActDeadline(obligation, context, options);
  return withAiActDeadlineInfo(
    obligation,
    options.includeGermanLabels === false
      ? stripGermanDeadlineLabels(resolvedDeadlineInfo)
      : resolvedDeadlineInfo,
  );
}

export function applyAiActDeadlineCompatibilityFields(catalog = {}) {
  return Object.fromEntries(
    Object.entries(catalog).map(([key, obligation]) => [
      key,
      {
        ...enrichAiActObligationDeadline(obligation, {}, { includeGermanLabels: false }),
        // Without an assessment every contextual date asks for the classification. Kept here, that
        // request would outlive the classification and stand beside the resolved date.
        deadlineReview: obligation.deadlineReview || null,
      },
    ]),
  );
}

export function isHighRiskContextualDeadline(obligation = {}) {
  return (
    obligation.deadlineKey === CONTEXTUAL_HIGH_RISK_DEADLINE_KEY ||
    HIGH_RISK_CONTEXTUAL_OBLIGATIONS.has(obligation.id)
  );
}

/**
 * Lossless projection for human and machine-readable exports. The statutory
 * current-law baseline is always explicit and wins over an adopted-future
 * candidate. If legal classification is still required, the conservative
 * statutory baseline is retained instead of silently exporting only the
 * Omnibus candidate date.
 */
export function getAiActDeadlineLayerProjection(obligation = {}) {
  const source = obligation && typeof obligation === 'object' ? obligation : {};
  const info =
    source.deadlineInfo && typeof source.deadlineInfo === 'object' ? source.deadlineInfo : {};
  const statutoryBaseline =
    info.statutoryBaseline && typeof info.statutoryBaseline === 'object'
      ? info.statutoryBaseline
      : null;
  const operative =
    (info.operativeDeadline && typeof info.operativeDeadline === 'object'
      ? info.operativeDeadline
      : null) ||
    (source.operativeDeadline && typeof source.operativeDeadline === 'object'
      ? source.operativeDeadline
      : null) ||
    statutoryBaseline;
  const operativeDeadlineDate =
    info.operativeDeadlineDate ||
    source.operativeDeadlineDate ||
    operative?.date ||
    statutoryBaseline?.date ||
    null;
  const future =
    (info.futureDeadline && typeof info.futureDeadline === 'object' ? info.futureDeadline : null) ||
    (source.futureDeadline && typeof source.futureDeadline === 'object'
      ? source.futureDeadline
      : null);
  let futureDeadlineDate =
    info.futureDeadlineDate || source.futureDeadlineDate || future?.date || null;
  const selectedDate = info.date || source.deadlineDate || null;
  const selectedIsFuture =
    info.legalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    info.activeLegalLayer === AI_ACT_LEGAL_LAYER.adoptedFuture ||
    ['adopted-pending-oj', 'published-pending-entry-into-force'].includes(info.bindingLevel);
  if (!futureDeadlineDate && selectedIsFuture && selectedDate !== operativeDeadlineDate) {
    futureDeadlineDate = selectedDate;
  }
  if (futureDeadlineDate === operativeDeadlineDate) futureDeadlineDate = null;
  return {
    operativeDeadlineDate,
    operativeLabelEn: operative?.labelEn || operativeDeadlineDate || '',
    operativeLabelDe: operative?.labelDe || operativeDeadlineDate || '',
    operativeBasis: operative?.basis || statutoryBaseline?.basis || '',
    operativeBasisDe: operative?.basisDe || statutoryBaseline?.basisDe || '',
    futureDeadlineDate,
    futureLabelEn: future?.labelEn || futureDeadlineDate || '',
    futureLabelDe: future?.labelDe || futureDeadlineDate || '',
    futureBasis: future?.basis || '',
    futureBasisDe: future?.basisDe || '',
    classificationRequired:
      info.status === 'classificationRequired' || info.reviewStatus === 'classification-required',
    reviewRequired:
      info.status === 'requiresLegalReview' ||
      info.reviewStatus === 'requires-legal-product-review' ||
      info.reviewStatus === 'case-specific-legal-review-required' ||
      info.legalStatus?.reviewRequired === true,
  };
}

function parseAiActIsoDateParts(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function aiActIsoDateToUtcTimestamp(value) {
  const parts = parseAiActIsoDateParts(value);
  if (!parts) return null;
  const timestamp = Date.UTC(parts.year, parts.month - 1, parts.day);
  const date = new Date(timestamp);
  if (
    date.getUTCFullYear() !== parts.year ||
    date.getUTCMonth() !== parts.month - 1 ||
    date.getUTCDate() !== parts.day
  ) {
    return null;
  }
  return timestamp;
}

export function isAiActIsoDate(value) {
  return aiActIsoDateToUtcTimestamp(value) !== null;
}

/**
 * Whether a norm-calendar application date already applies on the local
 * calendar day of `now` (inclusive: the obligation applies on the date
 * itself). Calendar dates are compared as UTC day timestamps on the same
 * basis as aiActIsoDateToUtcTimestamp(), so the result does not depend on the
 * viewer's UTC offset. Invalid dates or clocks never count as in effect.
 *
 * @param {string} isoDate - YYYY-MM-DD application date
 * @param {Date} [now] - injectable clock (defaults to the current time)
 * @returns {boolean}
 */
export function isAiActDateInEffect(isoDate, now = new Date()) {
  const timestamp = aiActIsoDateToUtcTimestamp(isoDate);
  if (timestamp === null) return false;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return false;
  const todayTimestamp = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return timestamp <= todayTimestamp;
}

/**
 * Oldest retrieval date across all registered norm-calendar sources, a neutral provenance detail for
 * reports. Its distance to the current day has no effect on dates, status or results.
 */
export function getAiActNormCalendarRetrievedAt() {
  const timestamps = Object.values(AI_ACT_NORM_CALENDAR_SOURCES)
    .map((source) => aiActIsoDateToUtcTimestamp(source?.retrievedAt))
    .filter((ts) => ts !== null);
  return timestamps.length > 0 ? Math.min(...timestamps) : null;
}
