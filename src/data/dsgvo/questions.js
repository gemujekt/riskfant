/**
 * @file DSGVO Assessment Questionnaire Sections and Questions
 * @module src/data/dsgvo/questions
 * @description
 * Defines the 10 DSGVO assessment sections with their detailed questions.
 * Each section covers a critical GDPR compliance area and contains:
 * - Intro: Section introduction text
 * - Questions: Assessment questions with conditions, types, options, and help text
 * - Impacts: Risk flags when answers indicate compliance issues
 *
 * Question structure:
 * - id: Unique question identifier (e.g., 'scope-1')
 * - text: Question text in German
 * - textKey: i18n key for localization
 * - article: Relevant GDPR articles
 * - source: Document source (GDPR, WP248, etc.)
 * - type: Question type ('yesno', 'select', etc.)
 * - options: Answer choices (for select type)
 * - help: Contextual help text
 * - helpKey: i18n key for help text
 * - condition: Function for conditional display
 * - impact: Risk flags triggered by answers
 */

import { LEGAL_BASES } from './legal-bases.js';
import { MUSS_LISTE, mussListeQuestionId } from './muss-liste.js';
import { WP248 } from './wp248-criteria.js';

/**
 * Build legal bases options for the rechtsgrund-1 question
 * Maps LEGAL_BASES array to select options format
 *
 * @returns {Array} Array of option objects for select type
 */
function buildLegalBasesOptions() {
  return LEGAL_BASES.map((basis) => ({
    v: basis.id,
    l: `${basis.label} (${basis.article})`,
    labelKey: basis.labelKey, // e.g. 'gdpr.lb.consent' — used for i18n rendering
    article: basis.article, // e.g. 'Art. 6 Abs. 1 lit. a' — appended after translated label
  }));
}

/**
 * Shared predicate: a DSFA is indicated (can become required/recommended).
 * Used to surface the Art. 35 follow-up questions (Art. 36 residual risk,
 * Art. 35(7) minimum contents, Art. 35(11) review). It is a provable SUPERSET
 * of every determineDpiaStatus path to required/recommended (each presupposes at
 * least one of these raw signals) and is guarded by the dsfa-10 visibility
 * consistency test — no cross-module status import, identical in scoring/render.
 */
const dsfaIndicated = (a) =>
  a['dsfa-10'] === 'yes' || // a stated high residual risk never drops out with the signal that asked for it
  WP248.some((_, index) => a[`dsfa-${index + 1}`] === 'yes') ||
  MUSS_LISTE.some((entry) => a[mussListeQuestionId(entry.listNo)] === 'yes') ||
  a['daten-1'] === 'yes' || // special categories (Art. 9) → WP248 C4
  a['daten-2'] === 'yes' || // data on criminal offences (Art. 10) → WP248 C4 / Art. 35(3)(b)
  a['daten-3'] === 'yes' || // vulnerable data subjects → WP248 C7
  a['daten-4'] === 'yes' || // large-scale processing → WP248 C5
  a['rechte-4'] === 'yes' || // automated decision with legal effect (Art. 22) → WP248 C2
  a['rechte-4c'] === 'yes'; // third-party use of scores (SCHUFA case, CJEU C-634/21) → Art. 22 / WP248 C2
const dsfaIndicatedDeps = [
  ...WP248.map((_, index) => `dsfa-${index + 1}`),
  ...MUSS_LISTE.map((entry) => mussListeQuestionId(entry.listNo)),
  'daten-1',
  'daten-2',
  'daten-3',
  'daten-4',
  'rechte-4',
  'rechte-4c',
];

/** The answers that take the processing out of the scope of the GDPR (Art. 2, Art. 3). */
const OUT_OF_SCOPE = Object.freeze({ 'scope-1': 'no', 'scope-2': 'no', 'scope-3': 'yes' });
const SCOPE_QUESTIONS = Object.keys(OUT_OF_SCOPE);
const withinScope = (answers, ids) => !ids.some((id) => answers?.[id] === OUT_OF_SCOPE[id]);

/** False once an answer states that the GDPR does not apply. */
export const gdprApplies = (answers) => withinScope(answers, SCOPE_QUESTIONS);

/**
 * Once a question on the scope is answered so that the GDPR does not apply, no further question is
 * asked. Progress, evaluation, interface and reports all read the condition of a question, so this
 * one place decides for them. The stored answers are kept and count again as soon as the GDPR applies.
 */
function askedWithinScope(question) {
  const own = SCOPE_QUESTIONS.indexOf(question.id);
  const before = own < 0 ? SCOPE_QUESTIONS : SCOPE_QUESTIONS.slice(0, own);
  if (!before.length) return question;
  const { condition, conditionDeps = [] } = question;
  return {
    ...question,
    condition: (answers) => withinScope(answers, before) && (!condition || condition(answers)),
    conditionDeps: [...before, ...conditionDeps],
  };
}

/** Question of one WP248 criterion; the id follows the number of the criterion. */
const wp248Question = (criterion, index) => ({
  id: `dsfa-${index + 1}`,
  text: criterion.label,
  textKey: `gdpr.wp.${index + 1}`,
  article: `WP248 ${criterion.id}`,
  source: 'EDSA WP248 rev.01',
  type: 'yesno',
  impact: { yes: `wp248:${criterion.id}` },
});

/**
 * DSGVO Assessment Sections
 * Main questionnaire structure with 10 sections covering GDPR compliance
 */
const QUESTIONNAIRE = [
  {
    key: 'scope',
    intro: 'Prüfung des sachlichen und räumlichen Anwendungsbereichs der DSGVO.',
    introKey: 'gdpr.q.intro_scope',
    questions: [
      {
        id: 'scope-1',
        text: 'Verarbeitet das KI-System personenbezogene Daten im Sinne von Art. 4 Nr. 1 DSGVO?',
        textKey: 'gdpr.q.scope1',
        article: 'Art. 2, Art. 4 Nr. 1',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'gdpr-not-applicable' },
        help: 'Personenbezogene Daten umfassen alle Informationen, die sich auf eine identifizierte oder identifizierbare natürliche Person beziehen. Bei KI weit auszulegen.',
        helpKey: 'gdpr.qh.scope1',
      },
      {
        id: 'scope-2',
        text: 'Erfolgt die Verarbeitung im Rahmen einer Niederlassung in der Union, oder werden Waren/Dienstleistungen in der Union angeboten bzw. Verhalten beobachtet?',
        textKey: 'gdpr.q.scope2',
        article: 'Art. 3',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'gdpr-not-applicable' },
        help: 'Marktortprinzip: Auch Unternehmen ohne EU-Sitz können erfasst sein.',
        helpKey: 'gdpr.qh.scope2',
      },
      {
        id: 'scope-3',
        text: 'Liegt eine rein persönliche oder familiäre Tätigkeit vor (Haushaltsausnahme)?',
        textKey: 'gdpr.q.scope3',
        article: 'Art. 2 Abs. 2 lit. c',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'gdpr-not-applicable' },
        help: 'Im Unternehmenskontext regelmäßig nicht einschlägig.',
        helpKey: 'gdpr.qh.scope3',
      },
      {
        id: 'scope-industry',
        text: 'In welcher Branche ist Ihre Organisation primär tätig?',
        textKey: 'gdpr.q.scopeIndustry',
        article: 'WP248, EG 91',
        source: 'EDSA WP248 rev.01',
        type: 'select',
        options: [
          { v: 'none', l: 'Keine spezifische / Sonstige', labelKey: 'gdpr.opt.industryNone' },
          {
            v: 'finance',
            l: 'Finanzdienstleistungen (Bank, Versicherung, Wertpapiere)',
            labelKey: 'gdpr.opt.industryFinance',
          },
          {
            v: 'health',
            l: 'Gesundheitswesen (Klinik, Pharma, Medizintechnik)',
            labelKey: 'gdpr.opt.industryHealth',
          },
          {
            v: 'public',
            l: 'Öffentlicher Sektor (Behörde, Kommune, Bildung)',
            labelKey: 'gdpr.opt.industryPublic',
          },
          {
            v: 'telecom',
            l: 'Telekommunikation / IT-Dienstleistung',
            labelKey: 'gdpr.opt.industryTelecom',
          },
          { v: 'education', l: 'Bildung / Forschung', labelKey: 'gdpr.opt.industryEducation' },
        ],
        help: 'Die Branche beeinflusst die Gewichtung der WP248-Kriterien bei der DSFA-Schwellwertprüfung. In regulierten Branchen werden bestimmte Kriterien stärker gewichtet.',
        helpKey: 'gdpr.qh.scopeIndustry',
      },
      {
        // Public/non-public sector axis: decoupled from the industry, it
        // selects the applicable Art. 35(4) Muss-Liste.
        id: 'scope-sector-type',
        text: 'Handelt es sich um eine öffentliche Stelle (öffentlicher Träger) oder den nicht-öffentlichen Bereich?',
        textKey: 'gdpr.q.scopeSectorType',
        article: 'Art. 35 Abs. 4',
        source: 'DSGVO / DSK',
        type: 'select',
        options: [
          {
            v: 'non-public',
            l: 'Nicht-öffentlicher Bereich (Unternehmen, privater Träger)',
            labelKey: 'gdpr.opt.sectorNonPublic',
          },
          {
            v: 'public',
            l: 'Öffentlicher Träger (Behörde, kommunales/landeseigenes Klinikum, Universitätsklinikum)',
            labelKey: 'gdpr.opt.sectorPublic',
          },
          { v: 'unclear', l: 'Noch unklar / Sonstige', labelKey: 'gdpr.opt.sectorUnclear' },
        ],
        help: 'Die Trägerschaft bestimmt die zuständige aufsichtsbehördliche Liste nach Art. 35 Abs. 4. Die Anwendung bildet die DSK-Muss-Liste für den nicht-öffentlichen Bereich vollständig ab. Für öffentliche Stellen verlangt sie eine dokumentierte manuelle Prüfung der jeweils zuständigen Bundes- oder Landesliste; sie behauptet dort keine automatische Vollständigkeit.',
        helpKey: 'gdpr.qh.scopeSectorType',
      },
      {
        id: 'scope-jurisdiction-country',
        text: 'Welche nationale Aufsichtsjurisdiktion ist für die Prüfung nach Art. 35 Abs. 4 maßgeblich?',
        textKey: 'gdpr.q.scopeJurisdictionCountry',
        article: 'Art. 35 Abs. 4',
        source: 'DSGVO / zuständige Aufsichtsbehörde',
        type: 'select',
        options: [
          {
            v: 'de',
            l: 'Deutschland',
            labelKey: 'gdpr.opt.jurisdictionGermany',
          },
          {
            v: 'other',
            l: 'Anderer EU-/EWR-Staat',
            labelKey: 'gdpr.opt.jurisdictionOther',
          },
          {
            v: 'unclear',
            l: 'Noch unklar',
            labelKey: 'gdpr.opt.jurisdictionUnclear',
          },
        ],
        help: 'Die Anwendung bildet die deutsche DSK-Muss-Liste v1.1 nur für die deutsche Aufsichtsjurisdiktion automatisch ab. Für andere oder ungeklärte Jurisdiktionen ist die Liste der zuständigen Aufsichtsbehörde manuell zu prüfen.',
        helpKey: 'gdpr.qh.scopeJurisdictionCountry',
      },
    ],
  },
  {
    key: 'rolle',
    intro: 'Festlegung der datenschutzrechtlichen Rolle und Zuständigkeiten.',
    introKey: 'gdpr.q.intro_rolle',
    questions: [
      {
        id: 'rolle-1',
        text: 'Wer entscheidet über Zwecke und Mittel der Verarbeitung?',
        textKey: 'gdpr.q.rolle1',
        article: 'Art. 4 Nr. 7, Art. 26, Art. 28',
        source: 'DSGVO',
        type: 'select',
        options: [
          {
            v: 'controller',
            l: 'Unser Haus allein (Verantwortlicher)',
            labelKey: 'gdpr.opt.controller',
          },
          {
            v: 'joint',
            l: 'Gemeinsam mit einem Partner (gemeinsam Verantwortliche)',
            labelKey: 'gdpr.opt.joint',
          },
          {
            v: 'processor',
            l: 'Im Auftrag eines Dritten (Auftragsverarbeiter)',
            labelKey: 'gdpr.opt.processor',
          },
          { v: 'unclear', l: 'Noch unklar – Klärung erforderlich', labelKey: 'gdpr.opt.unclear' },
        ],
        help: 'Rollenbestimmung ist entscheidend für den Pflichtumfang.',
        helpKey: 'gdpr.qh.rolle1',
      },
      {
        id: 'rolle-1c',
        text: 'Sind bei einer Auftragsverarbeiterrolle Weisungen, Verantwortlicher, Unterstützungspflichten und eigene Pflichten nach Art. 28 dokumentiert?',
        textKey: 'gdpr.q.rolle1c',
        article: 'Art. 28, EDPB 07/2020',
        source: 'DSGVO / EDSA',
        type: 'yesno',
        condition: (a) => a['rolle-1'] === 'processor',
        conditionDeps: ['rolle-1'],
        conditionHint: 'Nur relevant bei Rolle-1: „Im Auftrag eines Dritten (Auftragsverarbeiter)“',
        conditionHintKey: 'gdpr.qna.rolle1c',
        impact: { no: 'processor-role-gap' },
        help: 'Auftragsverarbeiter benötigen klare Weisungen, eine dokumentierte Verantwortlichenrolle, Unterstützungspflichten und Grenzen eigener Zwecke. Bei Zweck-/Mittelentscheidungen kann eine eigene oder gemeinsame Verantwortlichkeit entstehen.',
        helpKey: 'gdpr.qh.rolle1c',
      },
      {
        id: 'rolle-1b',
        text: 'Ist eine Vereinbarung nach Art. 26 zur gemeinsamen Verantwortlichkeit dokumentiert?',
        textKey: 'gdpr.q.rolle1b',
        article: 'Art. 26',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['rolle-1'] === 'joint',
        conditionDeps: ['rolle-1'],
        conditionHint:
          'Nur relevant bei gemeinsamer Verantwortlichkeit (Antwort auf Rolle-1: „Gemeinsam mit einem Partner (gemeinsam Verantwortliche)“)',
        conditionHintKey: 'gdpr.qna.rolle1b',
        impact: { no: 'joint-controller-arrangement-missing' },
        help: 'Bei gemeinsamer Verantwortlichkeit müssen die jeweiligen Pflichten (insb. Information der Betroffenen, Betroffenenrechte) in einer transparenten Vereinbarung festgelegt werden. Das Wesentliche der Vereinbarung muss Betroffenen zur Verfügung gestellt werden.',
        helpKey: 'gdpr.qh.rolle1b',
      },
      {
        id: 'rolle-2',
        text: 'Werden Dritte (z. B. Modellanbieter, Cloud-Provider) als Auftragsverarbeiter eingebunden?',
        textKey: 'gdpr.q.rolle2',
        article: 'Art. 28',
        source: 'DSGVO',
        type: 'yesno',
        help: 'Bei „Ja“ ist ein AVV nach Art. 28 Abs. 3 erforderlich.',
        helpKey: 'gdpr.qh.rolle2',
      },
      {
        id: 'rolle-3',
        text: 'Ist ein/e Datenschutzbeauftragte/r bestellt und eingebunden?',
        textKey: 'gdpr.q.rolle3',
        article: 'Art. 37–39',
        source: 'DSGVO',
        type: 'yesno',
        help: 'Eine Pflicht zur Benennung kann sich aus Art. 37 oder aus nationalem Recht ergeben; die Empfehlungen nennen sie, sobald die Antworten darauf hindeuten. Auch ohne Pflicht ist die Einbindung bei KI-Systemen empfohlen.',
        helpKey: 'gdpr.qh.rolle3',
      },
    ],
  },
  {
    key: 'daten',
    intro: 'Art und Sensibilität der verarbeiteten Daten.',
    introKey: 'gdpr.q.intro_daten',
    questions: [
      {
        id: 'daten-1',
        text: 'Werden besondere Kategorien personenbezogener Daten verarbeitet (Gesundheit, biometrische Daten, genetische Daten, rassische/ethnische Herkunft, religiöse oder weltanschauliche Überzeugungen, politische Meinungen, Gewerkschaftszugehörigkeit, Sexualleben oder sexuelle Orientierung)?',
        textKey: 'gdpr.q.daten1',
        article: 'Art. 9 Abs. 1',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'special-categories' },
        help: 'Bei KI auch über Trainingsdaten, Eingaben oder Inferenzen möglich.',
        helpKey: 'gdpr.qh.daten1',
      },
      {
        id: 'daten-1a',
        text: 'Welche besonderen Datenkategorien nach Art. 9 Abs. 1 sind betroffen?',
        textKey: 'gdpr.q.daten1a',
        article: 'Art. 9 Abs. 1',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['daten-1'] === 'yes',
        conditionDeps: ['daten-1'],
        conditionHint:
          'Nur relevant wenn besondere Datenkategorien verarbeitet werden (Antwort auf Daten-1: „Ja“)',
        conditionHintKey: 'gdpr.qna.daten1a',
        options: [
          {
            v: 'racialEthnicOrigin',
            l: 'Rassische oder ethnische Herkunft',
            labelKey: 'gdpr.opt.art9CatRacialEthnic',
          },
          {
            v: 'politicalOpinions',
            l: 'Politische Meinungen',
            labelKey: 'gdpr.opt.art9CatPolitical',
          },
          {
            v: 'religiousPhilosophicalBeliefs',
            l: 'Religiöse oder weltanschauliche Überzeugungen',
            labelKey: 'gdpr.opt.art9CatBeliefs',
          },
          {
            v: 'tradeUnionMembership',
            l: 'Gewerkschaftszugehörigkeit',
            labelKey: 'gdpr.opt.art9CatTradeUnion',
          },
          { v: 'geneticData', l: 'Genetische Daten', labelKey: 'gdpr.opt.art9CatGenetic' },
          {
            v: 'biometricIdentification',
            l: 'Biometrische Daten zur eindeutigen Identifizierung',
            labelKey: 'gdpr.opt.art9CatBiometric',
          },
          { v: 'healthData', l: 'Gesundheitsdaten', labelKey: 'gdpr.opt.art9CatHealth' },
          {
            v: 'sexLifeOrOrientation',
            l: 'Sexualleben oder sexuelle Orientierung',
            labelKey: 'gdpr.opt.art9CatSexual',
          },
          {
            v: 'unclear',
            l: 'Noch unklar / durch Inferenz möglich',
            labelKey: 'gdpr.opt.art9CatUnclear',
          },
        ],
        impact: { unclear: 'art9-category-unclear' },
        help: 'Die konkrete Datenkategorie ist wichtig, weil die Ausnahme nach Art. 9 Abs. 2 und die erforderlichen Garantien je nach Verarbeitungskontext unterschiedlich zu prüfen sind.',
        helpKey: 'gdpr.qh.daten1a',
      },
      {
        id: 'daten-2',
        text: 'Werden Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet?',
        textKey: 'gdpr.q.daten2',
        article: 'Art. 10',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'art10' },
      },
      {
        id: 'daten-2b',
        text: 'Liegt für Art.-10-Daten behördliche Aufsicht oder eine konkrete Unions-/Mitgliedstaatenrechtsgrundlage mit geeigneten Garantien vor?',
        textKey: 'gdpr.q.daten2b',
        article: 'Art. 10',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['daten-2'] === 'yes',
        conditionDeps: ['daten-2'],
        conditionHint:
          'Nur relevant wenn Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet werden (Antwort auf Daten-2: „Ja“)',
        conditionHintKey: 'gdpr.qna.daten2b',
        impact: { no: 'art10-no-basis' },
        help: 'Art. 10 erlaubt diese Verarbeitung nur unter behördlicher Aufsicht oder wenn Unionsrecht bzw. Mitgliedstaatenrecht geeignete Garantien vorsieht. Zweckbindung allein genügt hierfür nicht.',
        helpKey: 'gdpr.qh.daten2b',
      },
      {
        // Selection of the specific authorising provision for Art. 10, parallel
        // to the Art. 9 exception choice (rechtsgrund-2). daten-2b only checks
        // WHETHER a basis exists; daten-2c names WHICH one.
        id: 'daten-2c',
        text: 'Auf welche Befugnisnorm stützt sich die Verarbeitung der Art.-10-Daten?',
        textKey: 'gdpr.q.daten2c',
        article: 'Art. 10',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['daten-2'] === 'yes',
        conditionDeps: ['daten-2'],
        conditionHint:
          'Nur relevant wenn Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet werden (Antwort auf Daten-2: „Ja“)',
        conditionHintKey: 'gdpr.qna.daten2c',
        options: [
          {
            v: 'official-supervision',
            l: 'Verarbeitung unter behördlicher Aufsicht',
            labelKey: 'gdpr.opt.art10OfficialSupervision',
          },
          {
            v: 'union-ms-law',
            l: 'Unions- oder Mitgliedstaatenrecht mit geeigneten Garantien (konkrete Befugnisnorm erforderlich)',
            labelKey: 'gdpr.opt.art10UnionMsLaw',
          },
          { v: 'unclear', l: 'Noch unklar / nicht zugeordnet', labelKey: 'gdpr.opt.art10Unclear' },
        ],
        impact: { unclear: 'art10-basis-unclear' },
        help: 'Art. 10 erlaubt die Verarbeitung nur unter behördlicher Aufsicht oder auf Grundlage von Unions-/Mitgliedstaatenrecht, das geeignete Garantien für die Rechte und Freiheiten der betroffenen Personen vorsieht. Die konkrete einschlägige Befugnisnorm ist zu benennen.',
        helpKey: 'gdpr.qh.daten2c',
      },
      {
        id: 'daten-3',
        text: 'Sind Daten schutzbedürftiger Betroffener betroffen (z. B. Kinder, Patienten, Beschäftigte oder andere besonders schutzbedürftige Gruppen)?',
        textKey: 'gdpr.q.daten3',
        article: 'EG 38, EG 75',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'vulnerable' },
        help: 'Schutzbedürftig sind nach EG 75 und WP248 u. a. Kinder sowie Personen in einem Macht-/Abhängigkeitsverhältnis. Patientinnen und Patienten gelten im Behandlungskontext regelmäßig als schutzbedürftig (WP248-Kriterium C7).',
        helpKey: 'gdpr.qh.daten3',
      },
      {
        id: 'daten-4',
        text: 'Erfolgt die Verarbeitung in großem Umfang?',
        textKey: 'gdpr.q.daten4',
        article: 'EG 91, WP248',
        source: 'DSGVO / EDSA',
        type: 'yesno',
        impact: { yes: 'large-scale' },
        help: 'Großer Umfang ist nach WP248/EDSA anhand von vier Faktoren zu beurteilen: Zahl der Betroffenen, Volumen/Bandbreite der Daten, Dauer der Verarbeitung und geografische Reichweite. Hinweis: Ein Krankenhausinformationssystem (KIS), das die Patientenschaft eines Hauses umfassend und dauerhaft verarbeitet, gilt regelmäßig als „großer Umfang“ – dann ist die DSFA nach Art. 35 Abs. 3 lit. b zwingend.',
        helpKey: 'gdpr.qh.daten4',
      },
      {
        id: 'daten-5',
        text: 'Werden Trainings-, Eingabe- oder Ausgabedaten KI-spezifisch gesondert betrachtet (Prompt-Persistenz, Modell-Memorization)?',
        textKey: 'gdpr.q.daten5',
        article: 'Art. 5(1)(c), KI-VO Art. 10',
        source: 'DSGVO / KI-VO',
        type: 'yesno',
      },
    ],
  },
  {
    key: 'rechtsgrund',
    intro: 'Mindestens eine tragfähige Rechtsgrundlage nach Art. 6.',
    introKey: 'gdpr.q.intro_rechtsgrund',
    questions: [
      {
        id: 'rechtsgrund-1',
        text: 'Auf welche Rechtsgrundlage nach Art. 6 Abs. 1 wird die Verarbeitung primär gestützt?',
        textKey: 'gdpr.q.rechtsgrund1',
        article: 'Art. 6 Abs. 1',
        source: 'DSGVO',
        type: 'select',
        // Parallel to Art. 9 (rechtsgrund-2 none→art9-no-exception) and Art. 10
        // (daten-2b no→art10-no-basis), Art. 6 has an explicit "no legal basis"
        // signal: without a viable basis the processing is unlawful (Art. 6(1) in
        // conjunction with Art. 5(1)(a)).
        options: [
          ...buildLegalBasesOptions(),
          { v: 'none', l: 'Keine Rechtsgrundlage identifiziert', labelKey: 'gdpr.opt.art6none' },
          {
            v: 'controllerDecides',
            l: 'Nicht anwendbar, bestimmt der Verantwortliche',
            labelKey: 'gdpr.opt.art6controllerDecides',
            condition: (a) => a['rolle-1'] === 'processor',
          },
        ],
        impact: { none: 'art6-no-basis' },
      },
      {
        // Phase matrix of legal bases. Training/fine-tuning, inference operation
        // and reuse of outputs are separate processing activities, each with
        // its own purpose (Art. 5(1)(b)) and legal basis (Art. 6(1)). Adds to
        // rechtsgrund-1 (which covers inference operation, see the answer
        // mapping in the import compatibility layer) without replacing it.
        id: 'rechtsgrund-1-training',
        text: 'Auf welche Rechtsgrundlage nach Art. 6 Abs. 1 wird die Trainings-/Fine-Tuning-Phase gestützt?',
        textKey: 'gdpr.q.rechtsgrund1Training',
        article: 'Art. 6 Abs. 1, Art. 5 Abs. 1 lit. b',
        source: 'DSGVO',
        type: 'select',
        options: [
          ...buildLegalBasesOptions(),
          { v: 'none', l: 'Keine Rechtsgrundlage identifiziert', labelKey: 'gdpr.opt.art6none' },
          {
            v: 'notApplicable',
            l: 'Nicht anwendbar – kein Training/Fine-Tuning in der bewerteten Verarbeitung, auch nicht im Auftrag',
            labelKey: 'gdpr.opt.trainingNotApplicable',
          },
        ],
        impact: { none: 'trainingLegalBasisGap' },
        help: 'Wählen Sie „Nicht anwendbar“ nur, wenn in der bewerteten Verarbeitung kein Training oder Fine-Tuning stattfindet – weder durch die Organisation selbst noch durch einen Dienstleister/Auftragsverarbeiter in ihrem Auftrag. Eigenständiges Anbietertraining außerhalb eines Auftragsverhältnisses ist getrennt in der Lieferanten-Due-Diligence einschließlich EDSA-Stellungnahme 28/2024 zu prüfen.',
        helpKey: 'gdpr.qh.rechtsgrund1Training',
      },
      {
        id: 'rechtsgrund-1-training-secondary',
        text: 'Wurden die für das Training verwendeten Daten ursprünglich zu einem anderen Zweck erhoben (Sekundärnutzung)?',
        textKey: 'gdpr.q.rechtsgrund1TrainingSecondary',
        article: 'Art. 6 Abs. 4',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) =>
          Boolean(a['rechtsgrund-1-training']) &&
          !['none', 'notApplicable'].includes(a['rechtsgrund-1-training']),
        conditionDeps: ['rechtsgrund-1-training'],
        conditionHint:
          'Nur relevant, wenn eine Rechtsgrundlage für die Trainingsphase ausgewählt wurde',
        conditionHintKey: 'gdpr.qna.rechtsgrund1TrainingSecondary',
        help: 'Wurden die Trainingsdaten ursprünglich zu einem anderen Zweck erhoben (z. B. Kundendaten, die nun zum KI-Training verwendet werden), verlangt Art. 6 Abs. 4 einen dokumentierten Kompatibilitätstest, bevor die Weiterverarbeitung zulässig ist.',
        helpKey: 'gdpr.qh.rechtsgrund1TrainingSecondary',
      },
      {
        id: 'rechtsgrund-1-art64',
        text: 'Ist der Kompatibilitätstest nach Art. 6 Abs. 4 für die Sekundärnutzung der Trainingsdaten dokumentiert?',
        textKey: 'gdpr.q.rechtsgrund1Art64',
        article: 'Art. 6 Abs. 4',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['rechtsgrund-1-training-secondary'] === 'yes',
        conditionDeps: ['rechtsgrund-1-training-secondary'],
        conditionHint: 'Nur relevant bei Sekundärnutzung von Trainingsdaten',
        conditionHintKey: 'gdpr.qna.rechtsgrund1Art64',
        options: [
          {
            v: 'documented',
            l: 'Kompatibilitätstest dokumentiert',
            labelKey: 'gdpr.opt.art64Documented',
          },
          { v: 'open', l: 'Noch offen', labelKey: 'gdpr.opt.art64Open' },
          { v: 'notApplicable', l: 'Nicht einschlägig', labelKey: 'gdpr.opt.art64NotApplicable' },
        ],
        impact: { open: 'art64CompatibilityGap' },
        help: 'Art. 6 Abs. 4 verlangt eine Berücksichtigung u. a. der Verbindung zwischen den Zwecken, des Kontexts der Erhebung, der Art der Daten, möglicher Folgen für Betroffene und geeigneter Garantien (z. B. Pseudonymisierung/Verschlüsselung).',
        helpKey: 'gdpr.qh.rechtsgrund1Art64',
      },
      {
        id: 'rechtsgrund-1-li-check',
        text: 'EDSA-28/2024-Checkliste bei berechtigtem Interesse für das Training: welche Elemente sind dokumentiert?',
        textKey: 'gdpr.q.rechtsgrund1LiCheck',
        article: 'Art. 6 Abs. 1 lit. f, EDSA-Stellungnahme 28/2024',
        source: 'DSGVO / EDSA',
        type: 'multi',
        condition: (a) => a['rechtsgrund-1-training'] === 'legitimate',
        conditionDeps: ['rechtsgrund-1-training'],
        conditionHint:
          'Nur relevant, wenn das Training auf berechtigte Interessen (Art. 6(1)(f)) gestützt wird',
        conditionHintKey: 'gdpr.qna.rechtsgrund1LiCheck',
        options: [
          {
            v: 'namedInterest',
            l: 'Benanntes, konkretes Interesse',
            labelKey: 'gdpr.opt.li_namedInterest',
          },
          { v: 'necessity', l: 'Erforderlichkeit geprüft', labelKey: 'gdpr.opt.li_necessity' },
          {
            v: 'balancingReasonableExpectations',
            l: 'Abwägung inkl. vernünftiger Erwartungen der Betroffenen',
            labelKey: 'gdpr.opt.li_balancing',
          },
          {
            v: 'transparencyObjection',
            l: 'Transparenz- und Widerspruchsmechanik (Art. 21)',
            labelKey: 'gdpr.opt.li_transparency',
          },
          {
            v: 'modelAnonymityAssessment',
            l: 'Einzelfallbewertung der Modell-Anonymität',
            labelKey: 'gdpr.opt.li_anonymity',
          },
          {
            v: 'unlawfulTrainingImpact',
            l: 'Folgenbewertung bei rechtswidrigem Training',
            labelKey: 'gdpr.opt.li_unlawfulImpact',
          },
        ],
        help: 'Die EDSA-Stellungnahme 28/2024 konkretisiert die Interessenabwägung nach Art. 6 Abs. 1 lit. f für das Training von KI-Modellen: benanntes Interesse, Erforderlichkeit, Abwägung inkl. vernünftiger Erwartungen, Transparenz-/Widerspruchsmechanik, Einzelfallbewertung der Modell-Anonymität und Folgenbewertung rechtswidrigen Trainings.',
        helpKey: 'gdpr.qh.rechtsgrund1LiCheck',
      },
      {
        id: 'rechtsgrund-1-output',
        text: 'Auf welche Rechtsgrundlage nach Art. 6 Abs. 1 wird die Weiterverwendung von Outputs gestützt (inkl. Re-Training auf eigenen Ausgaben)?',
        textKey: 'gdpr.q.rechtsgrund1Output',
        article: 'Art. 6 Abs. 1, Art. 5 Abs. 1 lit. b',
        source: 'DSGVO',
        type: 'select',
        options: [
          ...buildLegalBasesOptions(),
          { v: 'none', l: 'Keine Rechtsgrundlage identifiziert', labelKey: 'gdpr.opt.art6none' },
          {
            v: 'notApplicable',
            l: 'Keine Output-Weiterverwendung',
            labelKey: 'gdpr.opt.outputNotApplicable',
          },
        ],
        impact: { none: 'output-legal-basis-gap' },
        help: 'Erfasst Output-Weiterverwendung als eigene Verarbeitungstätigkeit, z. B. Re-Training auf eigenen Modell-Ausgaben oder Weitergabe generierter Inhalte zu einem neuen Zweck.',
        helpKey: 'gdpr.qh.rechtsgrund1Output',
      },
      {
        id: 'rechtsgrund-2',
        text: 'Auf welche Ausnahme nach Art. 9 Abs. 2 wird die Verarbeitung besonderer Kategorien gestützt?',
        textKey: 'gdpr.q.rechtsgrund2',
        article: 'Art. 9 Abs. 2',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['daten-1'] === 'yes',
        conditionDeps: ['daten-1'],
        conditionHint:
          'Nur relevant wenn besondere Datenkategorien (Art. 9) verarbeitet werden (Antwort auf Daten-1: „Ja“)',
        conditionHintKey: 'gdpr.qna.rechtsgrund2',
        options: [
          { v: 'art9-2-a', l: '(a) Ausdrückliche Einwilligung', labelKey: 'gdpr.opt.art9_2a' },
          {
            v: 'art9-2-b',
            l: '(b) Arbeitsrecht, Sozialschutz, Sozialrecht',
            labelKey: 'gdpr.opt.art9_2b',
          },
          {
            v: 'art9-2-c',
            l: '(c) Schutz lebenswichtiger Interessen',
            labelKey: 'gdpr.opt.art9_2c',
          },
          {
            v: 'art9-2-d',
            l: '(d) Stiftung, Vereinigung, Gewerkschaft (Mitglieder)',
            labelKey: 'gdpr.opt.art9_2d',
          },
          {
            v: 'art9-2-e',
            l: '(e) Offenkundig öffentlich gemachte Daten',
            labelKey: 'gdpr.opt.art9_2e',
          },
          {
            v: 'art9-2-f',
            l: '(f) Geltendmachung / Verteidigung von Rechtsansprüchen',
            labelKey: 'gdpr.opt.art9_2f',
          },
          {
            v: 'art9-2-g',
            l: '(g) Erhebliches öffentliches Interesse (nat. Recht)',
            labelKey: 'gdpr.opt.art9_2g',
          },
          {
            v: 'art9-2-h',
            l: '(h) Gesundheitsvorsorge, Arbeitsmedizin, Diagnostik, Versorgung/Behandlung',
            labelKey: 'gdpr.opt.art9_2h',
          },
          {
            v: 'art9-2-i',
            l: '(i) Öffentliche Gesundheit (Schutz vor Bedrohungen)',
            labelKey: 'gdpr.opt.art9_2i',
          },
          {
            v: 'art9-2-j',
            l: '(j) Archivzwecke, Forschung, Statistik',
            labelKey: 'gdpr.opt.art9_2j',
          },
          { v: 'none', l: 'Keine Ausnahme anwendbar', labelKey: 'gdpr.opt.art9_2none' },
        ],
        impact: { none: 'art9-no-exception' },
        help: 'Ohne eine anwendbare Ausnahme nach Art. 9 Abs. 2 ist die Verarbeitung besonderer Datenkategorien unzulässig. Wählen Sie die zutreffende Rechtsgrundlage. Im FSI-Kontext sind lit. (b) Arbeitsrecht und lit. (g) erhebliches öffentliches Interesse häufig relevant.',
        helpKey: 'gdpr.qh.rechtsgrund2',
      },
      {
        id: 'rechtsgrund-2c',
        text: 'Sind die zusätzlichen Voraussetzungen und Garantien der gewählten Art.-9-Ausnahme dokumentiert?',
        textKey: 'gdpr.q.rechtsgrund2c',
        article: 'Art. 9 Abs. 2',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => Boolean(a['rechtsgrund-2']) && a['rechtsgrund-2'] !== 'none',
        conditionDeps: ['rechtsgrund-2'],
        conditionHint: 'Nur relevant wenn eine Ausnahme nach Art. 9 Abs. 2 ausgewählt wurde',
        conditionHintKey: 'gdpr.qna.rechtsgrund2c',
        impact: { no: 'art9-exception-unvalidated' },
        help: 'Viele Art.-9-Ausnahmen verlangen zusätzliche Voraussetzungen, etwa Unions-/Mitgliedstaatenrecht, Berufsgeheimnis, öffentliches Interesse oder geeignete Garantien. Die Auswahl eines Buchstabens ersetzt diese Prüfung nicht.',
        helpKey: 'gdpr.qh.rechtsgrund2c',
      },
      {
        id: 'rechtsgrund-2b',
        text: 'Ist die Einwilligung freiwillig, spezifisch, informiert und eindeutig erteilt? Ist der Widerruf ebenso einfach wie die Erteilung?',
        textKey: 'gdpr.q.rechtsgrund2b',
        article: 'Art. 7, EG 42–43',
        source: 'DSGVO',
        type: 'yesno',
        // Note: always coerce to boolean with !! so the condition never returns `undefined`
        // (which `|| (undefinedVar && ...)` can produce, causing scoring.js false-positives).
        condition: (a) =>
          a['rechtsgrund-1'] === 'consent' ||
          !!(a['rechtsgrund-2'] && a['rechtsgrund-2'].startsWith('art9-2-a')),
        conditionDeps: ['rechtsgrund-1', 'rechtsgrund-2'],
        conditionHint:
          'Nur relevant bei Einwilligung als Rechtsgrundlage (Art. 6(1)(a) oder Art. 9(2)(a))',
        conditionHintKey: 'gdpr.qna.rechtsgrund2b',
        impact: { no: 'consent-quality-gap' },
        help: 'Art. 7 stellt Qualitätsanforderungen an die Einwilligung: freiwillig, spezifisch, informiert, nachweisbar und ebenso einfach widerrufbar. Art. 7(4) und die EDPB-Leitlinien verlangen eine Prüfung unzulässiger Kopplung, wenn ein Vertrag oder Dienst von nicht erforderlicher Datenverarbeitung abhängig gemacht wird. Bei Art. 9(2)(a) muss die Einwilligung zudem „ausdrücklich“ sein.',
        helpKey: 'gdpr.qh.rechtsgrund2b',
      },
      {
        id: 'rechtsgrund-3',
        text: 'Ist der Verarbeitungszweck eindeutig, explizit und legitim festgelegt?',
        textKey: 'gdpr.q.rechtsgrund3',
        article: 'Art. 5 Abs. 1 lit. b',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'purpose-limitation-gap' },
      },
      {
        id: 'rechtsgrund-4',
        text: 'Liegt eine dokumentierte Interessenabwägung vor (bei Art. 6(1)(f))?',
        textKey: 'gdpr.q.rechtsgrund4',
        article: 'Art. 6(1)(f), EG 47',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'balancing-test-gap' },
        condition: (a) => a['rechtsgrund-1'] === 'legitimate',
        conditionDeps: ['rechtsgrund-1'],
        conditionHint:
          'Nur relevant bei Rechtsgrund-1: „Berechtigte Interessen (Art. 6 Abs. 1 lit. f)“ – Legitimate Interest Assessment (LIA) erforderlich',
        conditionHintKey: 'gdpr.qna.rechtsgrund4',
      },
      {
        // Counterpart of rechtsgrund-4 (LIA for point (f)) for the legal bases
        // of points (c)/(e): Art. 6(3) requires a basis laid down in Union or
        // Member State law.
        id: 'rechtsgrund-5',
        text: 'Ist die Rechtsgrundlage durch Unions- oder Mitgliedstaatenrecht festgelegt (Art. 6 Abs. 3)?',
        textKey: 'gdpr.q.rechtsgrund5',
        article: 'Art. 6 Abs. 3',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['rechtsgrund-1'] === 'legal' || a['rechtsgrund-1'] === 'public',
        conditionDeps: ['rechtsgrund-1'],
        conditionHint:
          'Nur relevant bei Rechtsgrund-1: „Rechtliche Verpflichtung (lit. c)“ oder „Öffentliches Interesse / hoheitliche Gewalt (lit. e)“.',
        conditionHintKey: 'gdpr.qna.rechtsgrund5',
        impact: { no: 'art6-3-basis-gap' },
        help: 'Stützt sich die Verarbeitung auf Art. 6 Abs. 1 lit. c (rechtliche Verpflichtung) oder lit. e (öffentliche Aufgabe/hoheitliche Gewalt), muss die Rechtsgrundlage nach Art. 6 Abs. 3 im Unionsrecht oder im Recht des Mitgliedstaats festgelegt sein, dem der Verantwortliche unterliegt.',
        helpKey: 'gdpr.qh.rechtsgrund5',
      },
    ],
  },
  {
    key: 'rechte',
    intro: 'Sicherstellung der Rechte nach Art. 12–22 DSGVO.',
    introKey: 'gdpr.q.intro_rechte',
    questions: [
      {
        id: 'rechte-1',
        text: 'Werden Betroffene transparent informiert (Art. 13/14)?',
        textKey: 'gdpr.q.rechte1',
        article: 'Art. 13, Art. 14',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'information-obligations-gap' },
      },
      {
        id: 'rechte-1b',
        text: 'Enthält die Datenschutzinformation alle jeweils einschlägigen Pflichtangaben nach Art. 13/14?',
        textKey: 'gdpr.q.rechte1b',
        article: 'Art. 13 Abs. 1–2, Art. 14 Abs. 1–2',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'information-obligations-detail-gap' },
        help: 'Art. 13/14 enthalten je nach Fall Identität und Kontaktdaten des Verantwortlichen, Vertreter und DSB, Zwecke, Rechtsgrundlagen, berechtigte Interessen, Empfänger, Drittlandtransferhinweise, Speicherdauer, Betroffenenrechte, Widerrufsrecht, Beschwerderecht, Bereitstellungspflicht/Folgen, Quelle und Kategorien der Daten bei Art. 14 sowie Informationen zu automatisierter Entscheidungsfindung nach Art. 13(2)(f) / Art. 14(2)(g).',
        helpKey: 'gdpr.qh.rechte1b',
      },
      {
        id: 'rechte-2',
        text: 'Können Auskunfts-, Berichtigungs-, Lösch- und Einschränkungsbegehren erfüllt werden?',
        textKey: 'gdpr.q.rechte2',
        article: 'Art. 15–18',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'data-subject-rights-gap' },
      },
      {
        id: 'rechte-2b',
        text: 'Sind Mitteilungspflichten nach Art. 19 und Datenübertragbarkeit nach Art. 20 fachlich und technisch berücksichtigt?',
        textKey: 'gdpr.q.rechte2b',
        article: 'Art. 19, Art. 20',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'rights-19-20-gap' },
        help: 'Art. 19 verlangt Mitteilungen an Empfänger bei Berichtigung, Löschung oder Einschränkung, soweit nicht unmöglich oder unverhältnismäßig. Art. 20 kann strukturierte, gängige und maschinenlesbare Bereitstellung oder Übermittlung erfordern.',
        helpKey: 'gdpr.qh.rechte2b',
      },
      {
        id: 'rechte-3',
        text: 'Ist das Widerspruchsrecht umgesetzt, insbesondere bei Art. 6(1)(e/f)?',
        textKey: 'gdpr.q.rechte3',
        article: 'Art. 21',
        source: 'DSGVO',
        type: 'yesno',
      },
      {
        id: 'rechte-4',
        text: 'Trifft das System automatisierte Einzelfallentscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung?',
        textKey: 'gdpr.q.rechte4',
        article: 'Art. 22',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'art22' },
      },
      {
        // Catches the cases in which the direct Art. 22 question was answered
        // no, but the system produces scores/probability values that a THIRD
        // PARTY relies on decisively for a decision with legal or similarly
        // significant effect (SCHUFA case, CJEU C-634/21). Full DPIA coupling:
        // besides its own flag it also sets 'art22', so the same WP248 C2
        // check path applies as for a rechte-4 answered yes.
        id: 'rechte-4c',
        text: 'Erzeugt das System Scores oder Wahrscheinlichkeitswerte, die ein Dritter maßgeblich für eine Entscheidung mit rechtlicher oder ähnlich erheblicher Wirkung gegenüber der betroffenen Person heranzieht (z. B. Bonitätsscoring)?',
        textKey: 'gdpr.q.rechte4c',
        article: 'Art. 22, EuGH C-634/21',
        source: 'DSGVO / EuGH',
        type: 'yesno',
        condition: (a) => a['rechte-4'] === 'no',
        conditionDeps: ['rechte-4'],
        conditionHint:
          'Nur relevant, wenn die direkte Art.-22-Frage verneint wurde. Prüft die Drittverwendungs-Konstellation (SCHUFA-Scoring)',
        conditionHintKey: 'gdpr.qna.rechte4c',
        impact: { yes: ['art22', 'art22ScoreThirdParty'] },
        help: 'Der EuGH hat in der SCHUFA-Entscheidung (Urt. v. 07.12.2023, C-634/21) klargestellt, dass bereits die Erstellung eines Score-Werts durch einen Verantwortlichen eine automatisierte Einzelfallentscheidung im Sinne von Art. 22 sein kann, wenn ein Dritter diesen Score maßgeblich für seine Entscheidung heranzieht, unabhängig davon, wer die Entscheidung formal trifft. In Deutschland regelt § 37a BDSG das Scoring (seit 20.11.2026 anstelle von § 31 BDSG, BGBl. 2026 I Nr. 139).',
        helpKey: 'gdpr.qh.rechte4c',
      },
      {
        id: 'rechte-4a',
        text: 'Auf welchen Ausnahmegrund nach Art. 22 Abs. 2 wird die automatisierte Einzelfallentscheidung gestützt?',
        textKey: 'gdpr.q.rechte4a',
        article: 'Art. 22 Abs. 2',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['rechte-4'] === 'yes' || a['rechte-4c'] === 'yes',
        conditionDeps: ['rechte-4', 'rechte-4c'],
        conditionHint:
          'Nur relevant bei automatisierten Einzelfallentscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung',
        conditionHintKey: 'gdpr.qna.rechte4a',
        options: [
          {
            v: 'contract',
            l: 'Für Vertragsschluss/-erfüllung erforderlich',
            labelKey: 'gdpr.opt.art22Contract',
          },
          {
            v: 'law',
            l: 'Nach Unions- oder Mitgliedstaatenrecht zulässig',
            labelKey: 'gdpr.opt.art22Law',
          },
          {
            v: 'explicitConsent',
            l: 'Ausdrückliche Einwilligung',
            labelKey: 'gdpr.opt.art22Consent',
          },
          { v: 'none', l: 'Kein Ausnahmegrund identifiziert', labelKey: 'gdpr.opt.art22None' },
        ],
        impact: { none: 'art22-no-exception' },
        help: 'Art. 22 Abs. 1 enthält ein grundsätzliches Recht, nicht ausschließlich automatisierten Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung unterworfen zu werden. Abs. 2 erlaubt nur eng begrenzte Ausnahmen.',
        helpKey: 'gdpr.qh.rechte4a',
      },
      {
        id: 'rechte-4b',
        text: 'Sind die passenden Art.-22-Schutzmaßnahmen umgesetzt: gesetzliche Schutzmaßnahmen bei Art. 22(2)(b) bzw. menschliches Eingreifen, Standpunkt und Anfechtung bei Vertrag/Einwilligung?',
        textKey: 'gdpr.q.rechte4b',
        article: 'Art. 22 Abs. 3',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['rechte-4'] === 'yes' || a['rechte-4c'] === 'yes',
        conditionDeps: ['rechte-4', 'rechte-4c'],
        conditionHint:
          'Nur relevant bei automatisierten Einzelfallentscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung',
        conditionHintKey: 'gdpr.qna.rechte4b',
        impact: { no: 'art22-safeguards-missing' },
        help: 'Allgemeine Betroffenenrechte nach Art. 15–18 ersetzen die spezifischen Art.-22-Garantien nicht. Bei Art. 22(2)(b) müssen geeignete Schutzmaßnahmen im Unions- oder Mitgliedstaatenrecht vorgesehen sein; bei Vertrag oder ausdrücklicher Einwilligung muss die betroffene Person mindestens menschliches Eingreifen erwirken, den eigenen Standpunkt darlegen und die Entscheidung anfechten können.',
        helpKey: 'gdpr.qh.rechte4b',
      },
    ],
  },
  {
    key: 'tom',
    intro: 'Technisch-organisatorische Maßnahmen nach Art. 24, 25 und 32.',
    introKey: 'gdpr.q.intro_tom',
    questions: [
      {
        id: 'tom-1',
        text: 'Sind Privacy by Design und datenschutzfreundliche Voreinstellungen berücksichtigt?',
        textKey: 'gdpr.q.tom1',
        article: 'Art. 25',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'privacy-by-design-gap' },
      },
      {
        id: 'tom-1b',
        text: 'Sind die Voreinstellungen des Systems datenschutzfreundlich (Privacy by Default)?',
        textKey: 'gdpr.q.tom1b',
        article: 'Art. 25 Abs. 2',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'privacy-default-gap' },
        help: 'Art. 25(2): Voreinstellungen müssen sicherstellen, dass nur personenbezogene Daten verarbeitet werden, die für den jeweiligen Zweck erforderlich sind. Dies gilt für Umfang, Dauer, Zugänglichkeit. Beispiel: Opt-in statt Opt-out, minimale Standardfreigaben.',
        helpKey: 'gdpr.qh.tom1b',
      },
      {
        id: 'tom-2',
        text: 'Sind angemessene Sicherheitsmaßnahmen implementiert (Verschlüsselung, Zugriffskontrolle, Integrität)?',
        textKey: 'gdpr.q.tom2',
        article: 'Art. 32',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'security-measures-gap' },
      },
      {
        id: 'tom-2b',
        text: 'Sind Belastbarkeit, Wiederherstellung und regelmäßige Wirksamkeitstests der Sicherheitsmaßnahmen nach Art. 32 abgedeckt?',
        textKey: 'gdpr.q.tom2b',
        article: 'Art. 32 Abs. 1 lit. b-d',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'tom-32-resilience-gap' },
        help: 'Art. 32 umfasst nicht nur Zugriffsschutz und Verschlüsselung, sondern auch Vertraulichkeit, Integrität, Verfügbarkeit, Belastbarkeit, Wiederherstellbarkeit und ein Verfahren zur regelmäßigen Überprüfung der Maßnahmen.',
        helpKey: 'gdpr.qh.tom2b',
      },
      {
        id: 'tom-3',
        text: 'Werden Trainings-/Eingabedaten auf Datenminimierung, Richtigkeit und Zweckbindung geprüft?',
        textKey: 'gdpr.q.tom3',
        article: 'Art. 5(1)(c)(d)',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'data-quality-gap' },
      },
      {
        id: 'tom-4',
        text: 'Sind Verfahren zur regelmäßigen Wirksamkeitsprüfung der TOMs etabliert?',
        textKey: 'gdpr.q.tom4',
        article: 'Art. 32(1)(d)',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'tom-effectiveness-gap' },
      },
    ],
  },
  {
    key: 'avv',
    intro: 'Auftragsverarbeitungsverträge und Drittlandübermittlungen.',
    introKey: 'gdpr.q.intro_avv',
    questions: [
      {
        id: 'avv-1',
        text: 'Liegt für alle Auftragsverarbeiter ein AVV nach Art. 28 Abs. 3 vor?',
        textKey: 'gdpr.q.avv1',
        article: 'Art. 28',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'processor-contract-gap' },
        condition: (a) => a['rolle-2'] === 'yes',
        conditionDeps: ['rolle-2'],
        conditionHint:
          'Nur relevant wenn Auftragsverarbeiter eingebunden sind (Antwort auf Rolle-2: „Ja“)',
        conditionHintKey: 'gdpr.qna.avv1',
      },
      {
        id: 'avv-1b',
        text: 'Enthält der AVV die Mindestinhalte nach Art. 28 Abs. 3 einschließlich Weisungen, Subprozessoren, TOM, Unterstützung, Rückgabe/Löschung und Audit?',
        textKey: 'gdpr.q.avv1b',
        article: 'Art. 28 Abs. 3',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['rolle-2'] === 'yes' && a['avv-1'] === 'yes',
        conditionDeps: ['rolle-2', 'avv-1'],
        conditionHint: 'Nur relevant wenn ein AVV nach Art. 28 Abs. 3 vorliegt',
        conditionHintKey: 'gdpr.qna.avv1b',
        impact: { no: 'avv-minimum-clauses-missing' },
        help: 'Art. 28 Abs. 3 verlangt konkrete Vertragsinhalte, u.a. Gegenstand/Dauer, Art/Zweck, Datenarten, Betroffenenkategorien, Weisungen, Vertraulichkeit, TOM, Subprozessoren, Unterstützung, Löschung/Rückgabe und Nachweismöglichkeiten.',
        helpKey: 'gdpr.qh.avv1b',
      },
      {
        id: 'avv-2',
        text: 'Werden personenbezogene Daten in ein Drittland übermittelt?',
        textKey: 'gdpr.q.avv2',
        article: 'Art. 44–49',
        source: 'DSGVO',
        type: 'yesno',
        impact: { yes: 'third-country' },
      },
      {
        id: 'avv-3',
        text: 'Welches Transferinstrument wird für die Drittlandübermittlung genutzt?',
        textKey: 'gdpr.q.avv3',
        article: 'Art. 45, 46, 49',
        source: 'DSGVO',
        type: 'select',
        condition: (a) => a['avv-2'] === 'yes',
        conditionDeps: ['avv-2'],
        conditionHint:
          'Nur relevant bei Drittlandsübermittlung personenbezogener Daten (Antwort auf AVV-2: „Ja“)',
        conditionHintKey: 'gdpr.qna.avv3',
        options: [
          {
            v: 'adequacy',
            l: 'Angemessenheitsbeschluss (Art. 45)',
            labelKey: 'gdpr.opt.transferAdequacy',
          },
          {
            v: 'scc',
            l: 'Standardvertragsklauseln / SCC (Art. 46(2)(c))',
            labelKey: 'gdpr.opt.transferSCC',
          },
          {
            v: 'bcr',
            l: 'Verbindliche interne Datenschutzvorschriften / BCR (Art. 47)',
            labelKey: 'gdpr.opt.transferBCR',
          },
          {
            v: 'art49',
            l: 'Ausnahme nach Art. 49 (Einzelfall)',
            labelKey: 'gdpr.opt.transferArt49',
          },
          { v: 'none', l: 'Kein Instrument vorhanden', labelKey: 'gdpr.opt.transferNone' },
        ],
        impact: { none: 'transfer-no-instrument' },
        help: 'Seit dem Schrems-II-Urteil (EuGH C-311/18) reichen SCC allein nicht aus. Für Transfers in Länder ohne Angemessenheitsbeschluss ist ein Transfer Impact Assessment (TIA) mit ggf. ergänzenden Maßnahmen erforderlich.',
        helpKey: 'gdpr.qh.avv3',
      },
      {
        id: 'avv-3b',
        text: 'Sind die engen Voraussetzungen der Art.-49-Ausnahme als Einzelfallpfad dokumentiert?',
        textKey: 'gdpr.q.avv3b',
        article: 'Art. 49, EDPB 2/2018',
        source: 'DSGVO / EDSA',
        type: 'yesno',
        condition: (a) => a['avv-2'] === 'yes' && a['avv-3'] === 'art49',
        conditionDeps: ['avv-2', 'avv-3'],
        conditionHint: 'Nur relevant bei Drittlandsübermittlung mit Ausnahme nach Art. 49',
        conditionHintKey: 'gdpr.qna.avv3b',
        impact: { yes: 'transfer-art49-derogation', no: 'transfer-art49-invalid' },
        help: 'Art.-49-Ausnahmen sind eng auszulegen und regelmäßig kein Ersatz für dauerhafte Transfermechanismen. Prüfen Sie Einzelfallcharakter, Informiertheit/Erforderlichkeit und Dokumentation nach EDPB 2/2018.',
        helpKey: 'gdpr.qh.avv3b',
      },
      {
        id: 'avv-4',
        text: 'Wurde eine Transfer Impact Assessment / Transferprüfung gemäß EDPB-Empfehlungen 01/2020 durchgeführt?',
        textKey: 'gdpr.q.avv4',
        article: 'Art. 46, EDPB 01/2020',
        source: 'DSGVO / EDPB',
        type: 'yesno',
        condition: (a) => a['avv-2'] === 'yes' && (a['avv-3'] === 'scc' || a['avv-3'] === 'bcr'),
        conditionDeps: ['avv-2', 'avv-3'],
        conditionHint:
          'Nur relevant bei Drittlandsübermittlung mit Art.-46-Mechanismen wie SCC oder BCR',
        conditionHintKey: 'gdpr.qna.avv4',
        impact: { no: 'transfer-assessment-missing' },
        help: 'Nach EDPB 01/2020 ist zu prüfen, ob das gewählte Transferinstrument in der Praxis ein im Wesentlichen gleichwertiges Schutzniveau sicherstellen kann. Dazu gehört die Analyse des Drittlandsrechts und der praktischen Zugriffsmöglichkeiten.',
        helpKey: 'gdpr.qh.avv4',
      },
      {
        id: 'avv-5',
        text: 'Wurden ergänzende Schutzmaßnahmen (supplementary measures) geprüft und ggf. implementiert?',
        textKey: 'gdpr.q.avv5',
        article: 'Art. 46, EDPB 01/2020 Anhang 2',
        source: 'DSGVO / EDPB',
        type: 'yesno',
        condition: (a) => a['avv-2'] === 'yes' && (a['avv-3'] === 'scc' || a['avv-3'] === 'bcr'),
        conditionDeps: ['avv-2', 'avv-3'],
        conditionHint:
          'Nur relevant bei Drittlandsübermittlung mit SCC oder BCR als Transferinstrument',
        conditionHintKey: 'gdpr.qna.avv5',
        impact: { no: 'transfer-supplementary-measures-missing' },
        help: 'EDPB 01/2020 Schritt 4: Technische Maßnahmen (z. B. Verschlüsselung, Pseudonymisierung), vertragliche Maßnahmen (z. B. erweiterte Auditrechte) und organisatorische Maßnahmen (z. B. Transparenzberichte) können erforderlich sein.',
        helpKey: 'gdpr.qh.avv5',
      },
    ],
  },
  {
    key: 'dsfa',
    intro:
      'Neun Kriterien aus WP248 rev.01 – ab zwei erfüllten Kriterien ist in den meisten Fällen eine DSFA durchzuführen. Die produktinterne Gewichtung priorisiert zusätzliche Grenzfälle.',
    introKey: 'gdpr.q.intro_dsfa',
    questions: [
      ...WP248.slice(0, 1).map(wp248Question),
      {
        // Art. 35(3)(a) also covers evaluations that a person bases the decision on. Asked only
        // where no automated decision has been stated yet, which would meet the case already. An open answer
        // keeps the result open (ART35_HARD_TRIGGERS.open).
        id: 'dsfa-1b',
        text: 'Ist die Bewertung systematisch und umfassend, und stützen sich darauf Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung, auch wenn ein Mensch endgültig entscheidet?',
        textKey: 'gdpr.q.dsfa1b',
        article: 'Art. 35 Abs. 3 lit. a',
        source: 'DSGVO, WP251 rev.01',
        type: 'yesno',
        condition: (a) =>
          a['dsfa-1'] === 'yes' &&
          a['dsfa-2'] !== 'yes' &&
          a['rechte-4'] !== 'yes' &&
          a['rechte-4c'] !== 'yes',
        conditionDeps: ['dsfa-1', 'dsfa-2', 'rechte-4', 'rechte-4c'],
        conditionHint:
          'Nur relevant, wenn Bewertung oder Scoring bejaht und keine automatisierte Entscheidung angegeben wurde',
        conditionHintKey: 'gdpr.qna.dsfa1b',
        impact: { yes: 'evaluation-based-decision' },
        help: 'Art. 35 Abs. 3 lit. a verlangt eine DSFA, wenn eine systematische und umfassende automatisierte Bewertung persönlicher Aspekte als Grundlage für solche Entscheidungen dient. Anders als Art. 22 setzt die Vorschrift keine ausschließlich automatisierte Entscheidung voraus (WP251 rev.01, Kapitel VI). Beispiel: Ein Bonitäts- oder Eignungswert, auf den sich Beschäftigte bei der Zu- oder Absage stützen.',
        helpKey: 'gdpr.qh.dsfa1b',
      },
      ...WP248.slice(1).map((criterion, index) => wp248Question(criterion, index + 1)),
      ...MUSS_LISTE.slice()
        .sort((left, right) => left.listNo - right.listNo)
        .map((entry) => ({
          id: mussListeQuestionId(entry.listNo),
          text: entry.title,
          textKey: entry.titleKey,
          article: `Art. 35 Abs. 4 · DSK-Muss-Liste Nr. ${entry.listNo}`,
          source: `DSK-Muss-Liste Version ${entry.version}`,
          type: 'select',
          options: [
            {
              v: 'yes',
              l: 'Trifft zu',
              labelKey: 'gdpr.muss.answer.yes',
            },
            {
              v: 'no',
              l: 'Trifft nicht zu',
              labelKey: 'gdpr.muss.answer.no',
            },
            {
              v: 'unclear',
              l: 'Noch zu prüfen',
              labelKey: 'gdpr.muss.answer.unclear',
            },
          ],
          condition: (answers) =>
            answers['scope-sector-type'] === 'non-public' &&
            answers['scope-jurisdiction-country'] === 'de',
          conditionDeps: ['scope-sector-type', 'scope-jurisdiction-country'],
          conditionHint:
            'Die gemeinsame DSK-Muss-Liste gilt für den nicht-öffentlichen Bereich in Deutschland.',
          conditionHintKey: 'gdpr.muss.question.conditionHint',
          impact: {
            yes: `dsfa-muss-list:${entry.id}`,
            unclear: 'dsfa-muss-list-review-open',
          },
          help: 'Prüfen Sie den vollständigen Tatbestand anhand der amtlichen DSK-Muss-Liste Version 1.1. Nur „Trifft nicht zu“ schließt diese Position ab; „Noch zu prüfen“ und eine fehlende Antwort verhindern einen abschließenden negativen DSFA-Befund.',
          helpKey: 'gdpr.muss.question.help',
        })),
      {
        id: 'dsfa-3b',
        text: 'Betrifft die systematische Überwachung öffentlich zugängliche Bereiche in großem Umfang?',
        textKey: 'gdpr.q.dsfa3b',
        article: 'Art. 35 Abs. 3 lit. c',
        source: 'DSGVO',
        type: 'yesno',
        condition: (a) => a['dsfa-3'] === 'yes',
        conditionDeps: ['dsfa-3'],
        conditionHint:
          'Nur relevant wenn systematische Überwachung als WP248-Kriterium ausgewählt wurde',
        conditionHintKey: 'gdpr.qna.dsfa3b',
        impact: { yes: 'public-area-monitoring' },
        help: 'Art. 35 Abs. 3 lit. c verlangt eine DSFA bei systematischer umfangreicher Überwachung öffentlich zugänglicher Bereiche. Systematische Überwachung ohne öffentlichen Bereich bleibt ein WP248-Kriterium, aber nicht automatisch dieser harte Art.-35(3)(c)-Tatbestand.',
        helpKey: 'gdpr.qh.dsfa3b',
      },
      {
        id: 'dsfa-10',
        text: 'Bleibt nach der DSFA und geplanten Abhilfemaßnahmen voraussichtlich ein hohes Restrisiko für Rechte und Freiheiten natürlicher Personen?',
        textKey: 'gdpr.q.dsfa10',
        article: 'Art. 36',
        source: 'DSGVO / EDSA',
        type: 'yesno',
        // Surface the Art. 36 question whenever a DSFA can become
        // required/recommended (dsfaIndicated — see module-level helper).
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Relevant, sobald ein DSFA-relevantes Risikosignal vorliegt (WP248-Kriterium, besondere Datenkategorien, Daten über Straftaten, schutzbedürftige Betroffene, Verarbeitung in großem Umfang oder automatisierte Entscheidung mit Rechtswirkung)',
        conditionHintKey: 'gdpr.qna.dsfa10',
        // The stated residual risk is a fact for every role, the consultation a duty of the controller.
        impact: { yes: ['art36-prior-consultation-required', 'high-residual-risk'] },
        help: 'Wenn eine DSFA ergibt, dass trotz geplanter Maßnahmen ein hohes Risiko verbleibt, muss der Verantwortliche vor Beginn der Verarbeitung die Aufsichtsbehörde konsultieren (Art. 36).',
        helpKey: 'gdpr.qh.dsfa10',
      },
      {
        // Art. 35(7) mandatory minimum contents of the DPIA, visible only when a
        // DPIA is indicated: besides WHETHER a DPIA is needed, the module checks
        // WHAT it must contain.
        id: 'dsfa-content-a',
        text: 'DSFA-Mindestinhalt: Enthält die DSFA eine systematische Beschreibung der geplanten Verarbeitungsvorgänge und der Verarbeitungszwecke (Art. 35 Abs. 7 lit. a)?',
        textKey: 'gdpr.q.dsfaContentA',
        article: 'Art. 35 Abs. 7 lit. a',
        source: 'DSGVO',
        type: 'yesno',
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Nur relevant, wenn eine DSFA indiziert ist (Pflichtinhalt nach Art. 35 Abs. 7).',
        conditionHintKey: 'gdpr.qna.dsfaFollowup',
        impact: { no: 'dsfa-content-description-gap' },
        help: 'Art. 35 Abs. 7 lit. a verlangt eine systematische Beschreibung der geplanten Verarbeitungsvorgänge und der Verarbeitungszwecke, ggf. einschließlich der vom Verantwortlichen verfolgten berechtigten Interessen.',
        helpKey: 'gdpr.qh.dsfaContentA',
      },
      {
        id: 'dsfa-content-b',
        text: 'DSFA-Mindestinhalt: Enthält die DSFA eine Bewertung der Notwendigkeit und Verhältnismäßigkeit der Verarbeitung in Bezug auf den Zweck (Art. 35 Abs. 7 lit. b)?',
        textKey: 'gdpr.q.dsfaContentB',
        article: 'Art. 35 Abs. 7 lit. b',
        source: 'DSGVO',
        type: 'yesno',
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Nur relevant, wenn eine DSFA indiziert ist (Pflichtinhalt nach Art. 35 Abs. 7).',
        conditionHintKey: 'gdpr.qna.dsfaFollowup',
        impact: { no: 'dsfa-content-necessity-gap' },
        help: 'Art. 35 Abs. 7 lit. b verlangt eine Bewertung der Notwendigkeit und Verhältnismäßigkeit der Verarbeitungsvorgänge in Bezug auf den Zweck.',
        helpKey: 'gdpr.qh.dsfaContentB',
      },
      {
        id: 'dsfa-content-c',
        text: 'DSFA-Mindestinhalt: Enthält die DSFA eine Bewertung der Risiken für die Rechte und Freiheiten der betroffenen Personen (Art. 35 Abs. 7 lit. c)?',
        textKey: 'gdpr.q.dsfaContentC',
        article: 'Art. 35 Abs. 7 lit. c',
        source: 'DSGVO',
        type: 'yesno',
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Nur relevant, wenn eine DSFA indiziert ist (Pflichtinhalt nach Art. 35 Abs. 7).',
        conditionHintKey: 'gdpr.qna.dsfaFollowup',
        impact: { no: 'dsfa-content-risk-gap' },
        help: 'Art. 35 Abs. 7 lit. c verlangt eine Bewertung der Risiken für die Rechte und Freiheiten der betroffenen Personen.',
        helpKey: 'gdpr.qh.dsfaContentC',
      },
      {
        id: 'dsfa-content-d',
        text: 'DSFA-Mindestinhalt: Enthält die DSFA die zur Bewältigung der Risiken geplanten Abhilfemaßnahmen, Garantien und Sicherheitsvorkehrungen zum Nachweis der DSGVO-Konformität (Art. 35 Abs. 7 lit. d)?',
        textKey: 'gdpr.q.dsfaContentD',
        article: 'Art. 35 Abs. 7 lit. d',
        source: 'DSGVO',
        type: 'yesno',
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Nur relevant, wenn eine DSFA indiziert ist (Pflichtinhalt nach Art. 35 Abs. 7).',
        conditionHintKey: 'gdpr.qna.dsfaFollowup',
        impact: { no: 'dsfa-content-measures-gap' },
        help: 'Art. 35 Abs. 7 lit. d verlangt die zur Bewältigung der Risiken geplanten Abhilfemaßnahmen einschließlich Garantien, Sicherheitsvorkehrungen und Verfahren, mit denen die Einhaltung der DSGVO nachgewiesen wird.',
        helpKey: 'gdpr.qh.dsfaContentD',
      },
      {
        // Art. 35(11) ongoing review of the DPIA.
        id: 'dsfa-11',
        text: 'Ist ein Verfahren etabliert, um die DSFA zu überprüfen – zumindest, wenn sich das mit der Verarbeitung verbundene Risiko ändert (Art. 35 Abs. 11)?',
        textKey: 'gdpr.q.dsfa11',
        article: 'Art. 35 Abs. 11',
        source: 'DSGVO',
        type: 'yesno',
        condition: dsfaIndicated,
        conditionDeps: dsfaIndicatedDeps,
        conditionHint:
          'Nur relevant, wenn eine DSFA indiziert ist (laufende Überprüfung nach Art. 35 Abs. 11).',
        conditionHintKey: 'gdpr.qna.dsfaFollowup',
        impact: { no: 'dsfa-reevaluation-gap' },
        help: 'Art. 35 Abs. 11 verlangt, dass der Verantwortliche erforderlichenfalls überprüft, ob die Verarbeitung gemäß der DSFA durchgeführt wird – zumindest bei Änderung des Verarbeitungsrisikos.',
        helpKey: 'gdpr.qh.dsfa11',
      },
    ],
  },
  {
    key: 'meldung',
    intro: 'Vorbereitung auf Verletzungen des Schutzes personenbezogener Daten.',
    introKey: 'gdpr.q.intro_meldung',
    questions: [
      {
        id: 'meldung-1',
        text: 'Ist ein Prozess etabliert, um Datenschutzverletzungen risikobasiert zu bewerten und, sofern meldepflichtig, unverzüglich und möglichst binnen 72 Stunden nach Kenntnis an die Aufsichtsbehörde zu melden?',
        textKey: 'gdpr.q.meldung1',
        article: 'Art. 33',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'breach-process-gap' },
      },
      {
        id: 'meldung-1b',
        text: 'Deckt der Meldeprozess die Mindestinhalte nach Art. 33 Abs. 3 und eine unverzügliche Processor-to-Controller-Meldung ab?',
        textKey: 'gdpr.q.meldung1b',
        article: 'Art. 33 Abs. 2-3',
        source: 'DSGVO / EDSA',
        type: 'yesno',
        impact: { no: 'breach-content-gap' },
        help: 'Art. 33 Abs. 3 verlangt u.a. Art der Verletzung, Kategorien und Anzahl betroffener Personen/Datensätze, DSB-Kontakt, wahrscheinliche Folgen und ergriffene bzw. vorgeschlagene Maßnahmen. Auftragsverarbeiter müssen den Verantwortlichen unverzüglich informieren.',
        helpKey: 'gdpr.qh.meldung1b',
      },
      {
        id: 'meldung-2',
        text: 'Ist ein Benachrichtigungsprozess für Betroffene bei hohem Risiko etabliert?',
        textKey: 'gdpr.q.meldung2',
        article: 'Art. 34',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'breach-data-subject-notification-gap' },
        help: 'Wenn die Datenschutzverletzung voraussichtlich ein hohes Risiko für Rechte und Freiheiten natürlicher Personen verursacht, sind betroffene Personen grundsätzlich unverzüglich zu benachrichtigen; Ausnahmen sind eng zu prüfen.',
        helpKey: 'gdpr.qh.meldung2',
      },
      {
        id: 'meldung-3',
        text: 'Werden Datenschutzverletzungen intern dokumentiert?',
        textKey: 'gdpr.q.meldung3',
        article: 'Art. 33 Abs. 5',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'breach-documentation-gap' },
      },
    ],
  },
  {
    key: 'nachweis',
    intro: 'Nachweisführung nach Art. 5 Abs. 2 und Art. 30.',
    introKey: 'gdpr.q.intro_nachweis',
    questions: [
      {
        id: 'nachweis-1',
        text: 'Ist die Verarbeitung im Verzeichnis von Verarbeitungstätigkeiten (VVT) erfasst?',
        textKey: 'gdpr.q.nachweis1',
        article: 'Art. 30',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'processing-record-gap' },
      },
      {
        id: 'nachweis-1b',
        text: 'Sind konkrete Speicher- und Löschfristen definiert und technisch umgesetzt?',
        textKey: 'gdpr.q.nachweis1b',
        article: 'Art. 5 Abs. 1 lit. e, Art. 17',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'retention-deletion-gap' },
        help: 'Speicherbegrenzung: Daten dürfen nur so lange gespeichert werden, wie es für den Zweck erforderlich ist. Ein Löschkonzept mit konkreten Fristen pro Datenkategorie ist Nachweis-Pflicht. Bei KI-Systemen auch für Trainingsdaten relevant.',
        helpKey: 'gdpr.qh.nachweis1b',
      },
      {
        id: 'nachweis-2',
        text: 'Sind Rollen, Verantwortlichkeiten und Prüfergebnisse nachvollziehbar dokumentiert?',
        textKey: 'gdpr.q.nachweis2',
        article: 'Art. 5 Abs. 2',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'accountability-gap' },
      },
      {
        id: 'nachweis-3',
        text: 'Ist eine regelmäßige Überprüfung und Aktualisierung vorgesehen?',
        textKey: 'gdpr.q.nachweis3',
        article: 'Art. 24(1) S. 2',
        source: 'DSGVO',
        type: 'yesno',
        impact: { no: 'regular-review-gap' },
      },
    ],
  },
];

export const SECTIONS = QUESTIONNAIRE.map((section) => ({
  ...section,
  questions: section.questions.map(askedWithinScope),
}));

/**
 * Get question text with i18n support
 * @param {Object} question - Question object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Question text
 */
export function qText(question, i18nFn) {
  return typeof i18nFn === 'function' && question.textKey
    ? i18nFn(question.textKey)
    : question.text;
}

/**
 * Get question help text with i18n support
 * @param {Object} question - Question object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Help text or empty string
 */
export function qHelp(question, i18nFn) {
  return typeof i18nFn === 'function' && question.helpKey
    ? i18nFn(question.helpKey)
    : question.help || '';
}

/**
 * Get section intro text with i18n support
 * @param {Object} section - Section object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Intro text
 */
export function secIntro(section, i18nFn) {
  return typeof i18nFn === 'function' && section.introKey
    ? i18nFn(section.introKey)
    : section.intro;
}

/**
 * Get option label with i18n support
 * @param {Object} option - Option object with 'l' (label) and optional 'labelKey'
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Option label
 */
export function optLabel(option, i18nFn) {
  return typeof i18nFn === 'function' && option.labelKey ? i18nFn(option.labelKey) : option.l;
}

// ─── Art. 9(2) Exception Constants (rechtsgrund-2) ───────────────────────────
//
// Older stored answers hold `rechtsgrund-2` as yes/no. The catalogue uses the
// actual Art. 9(2)(a-j) select values plus `none`. All action and risk checks
// use these concrete values so a migrated `yes` never counts as a valid
// exception.

/**
 * Valid Art. 9(2) exception values from the rechtsgrund-2 select question.
 * Excludes 'none' (= no applicable exception) and any older yes/no value.
 */
export const ART9_EXCEPTION_VALUES_VALID = Object.freeze(
  new Set([
    'art9-2-a',
    'art9-2-b',
    'art9-2-c',
    'art9-2-d',
    'art9-2-e',
    'art9-2-f',
    'art9-2-g',
    'art9-2-h',
    'art9-2-i',
    'art9-2-j',
  ]),
);

/**
 * Returns true iff rechtsgrund-2 contains a concrete Art. 9(2)(a-j) exception.
 *
 * @param {Object|undefined} answers
 * @returns {boolean}
 */
export function hasValidArt9Exception(answers) {
  if (!answers) return false;
  return ART9_EXCEPTION_VALUES_VALID.has(answers['rechtsgrund-2']);
}

// ─── Transfer Instrument Constants (avv-3) ────────────────────────────────────
//
// Art. 44–49 DSGVO defines the mechanisms under which personal data may be
// transferred to third countries. Only these constants should be used when
// testing avv-3 answers — never hardcoded string literals like 'yes' which
// are NOT valid avv-3 values and would cause silent bugs.

/**
 * Transfer-instrument values that can legitimise a third-country transfer when
 * their specific requirements are met. Art. 49 is listed as a possible path but
 * is only treated as valid by hasValidTransferInstrument() if avv-3b confirms
 * the strict derogation requirements.
 *
 * Source of truth: the `options` array of the avv-3 question above. Kept in
 * sync manually — if you add/remove options, update this set.
 */
export const TRANSFER_MECHANISMS_RECOGNISED = Object.freeze(
  new Set(['adequacy', 'scc', 'bcr', 'art49']),
);

export const TRANSFER_INSTRUMENTS_VALID = TRANSFER_MECHANISMS_RECOGNISED;

/**
 * Returns true iff the avv-3 answer indicates a recognised formal transfer
 * mechanism under Art. 44–49 DSGVO. For SCC/BCR this does not by itself mean
 * the transfer is substantively valid; TIA and supplementary-measure checks
 * remain separate questions per EDPB 01/2020.
 *
 * @param {Object|undefined} answers - full answer dict
 * @returns {boolean}
 */
export function hasValidTransferInstrument(answers) {
  if (!answers) return false;
  if (answers['avv-3'] === 'art49') {
    return answers['avv-3b'] === 'yes';
  }
  return TRANSFER_MECHANISMS_RECOGNISED.has(answers['avv-3']);
}

/**
 * Returns true iff a third-country transfer is declared (avv-2 === 'yes')
 * WITHOUT a valid transfer instrument (Art. 44–49). This is the canonical
 * check for "transfer without instrument" that should be used in risk
 * escalation, recommendations, and action triggers.
 *
 * @param {Object|undefined} answers
 * @returns {boolean}
 */
export function isUnsafeThirdCountryTransfer(answers) {
  if (!answers) return false;
  return answers['avv-2'] === 'yes' && !hasValidTransferInstrument(answers);
}

/** The options a question offers for the given answers (some belong to one role only). */
export const offeredOptions = (question, answers) =>
  (question?.options || []).filter(
    (option) => typeof option.condition !== 'function' || option.condition(answers || {}),
  );
