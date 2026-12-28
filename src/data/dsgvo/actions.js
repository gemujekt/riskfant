/**
 * @file DSGVO Compliance Action Rules
 * @module src/data/dsgvo/actions
 * @description
 * Defines actionable compliance recommendations triggered by questionnaire answers.
 * Rules are evaluated based on question responses and risk flags.
 * Each action includes:
 * - cond: Condition function that evaluates answers and flags
 * - p: Priority level ('low', 'medium', 'high')
 * - t: Action title in German
 * - tKey: i18n key for action title
 * - d: Action description in German
 * - dKey: i18n key for action description
 * - r: Relevant GDPR articles/references
 * - duty: obligation blocks behind a rule that reads answers directly; the rule is left out when none
 *   of them applies to the stated role (duty-roles.js). Rules on gap flags need no entry.
 *
 * Actions are shown in order of priority and relevance.
 */

import { hasValidArt9Exception, isUnsafeThirdCountryTransfer } from './questions.js';
import { dutyAppliesToRole, flagAppliesToRole } from './duty-roles.js';
import { visibleGdprAnswers } from './visible-answers.js';

/**
 * Compliance Action Rules
 * Evaluated dynamically based on questionnaire answers
 */
export const ACTIONS = [
  {
    cond: (answers, _flags) =>
      answers['scope-1'] === 'no' || answers['scope-2'] === 'no' || answers['scope-3'] === 'yes',
    p: 'low',
    t: 'DSGVO-Anwendbarkeit prüfen',
    d: 'Scope-Exit bei KI kritisch prüfen und dokumentieren.',
    r: 'Art. 3, Art. 4 Nr. 1',
    tKey: 'act1t',
    dKey: 'act1d',
  },
  {
    cond: (answers, flags) =>
      flags.has('art9-exception-unvalidated') || flags.has('art9-category-unclear'),
    p: 'high',
    t: 'Art. 9-Ausnahme vertieft validieren',
    d: 'Datenkategorie, litera-spezifische Voraussetzungen und zusätzliche Garantien müssen dokumentiert werden.',
    r: 'Art. 9',
    tKey: 'act20t',
    dKey: 'act20d',
  },
  {
    cond: (answers, flags) => flags.has('consent-quality-gap'),
    p: 'high',
    t: 'Einwilligungsqualität nachweisen',
    d: 'Einwilligung muss freiwillig, spezifisch, informiert, nachweisbar und ebenso einfach widerrufbar sein; bei Art. 9(2)(a) ausdrücklich.',
    r: 'Art. 7, Art. 9(2)(a), EDPB 05/2020',
    tKey: 'act27t',
    dKey: 'act27d',
  },
  {
    duty: ['specialCategories'],
    cond: (answers, flags) => flags.has('special-categories') && !hasValidArt9Exception(answers),
    p: 'high',
    t: 'Art. 9(2)-Ausnahme sicherstellen',
    d: 'Besondere Kategorien ohne Ausnahme unzulässig.',
    r: 'Art. 9(2)',
    tKey: 'act2t',
    dKey: 'act2d',
  },
  {
    cond: (answers, _flags) => answers['rolle-1'] === 'unclear',
    p: 'high',
    t: 'Rollenklärung durchführen',
    d: 'Voraussetzung für korrekte Pflichtenzuweisung.',
    r: 'Art. 4(7), Art. 26, Art. 28',
    tKey: 'act3t',
    dKey: 'act3d',
  },
  {
    cond: (answers, _flags) => answers['rolle-2'] === 'yes' && answers['avv-1'] !== 'yes',
    p: 'high',
    t: 'AVV abschließen',
    d: 'AVV nach Art. 28(3) rechtlich zwingend.',
    r: 'Art. 28(3)',
    tKey: 'act4t',
    dKey: 'act4d',
  },
  {
    cond: (answers, flags) => flags.has('joint-controller-arrangement-missing'),
    p: 'high',
    t: 'Art. 26-Vereinbarung abschließen',
    d: 'Gemeinsam Verantwortliche müssen ihre jeweiligen Pflichten transparent festlegen und das Wesentliche der Vereinbarung Betroffenen verfügbar machen.',
    r: 'Art. 26',
    tKey: 'act28t',
    dKey: 'act28d',
  },
  {
    cond: (answers, flags) => flags.has('avv-minimum-clauses-missing'),
    p: 'high',
    t: 'AVV-Mindestinhalte prüfen',
    d: 'Art. 28(3)-Klauseln zu Weisungen, TOM, Subprozessoren, Unterstützung, Rückgabe/Löschung und Audit fehlen oder sind unklar.',
    r: 'Art. 28(3)',
    tKey: 'act17t',
    dKey: 'act17d',
  },
  {
    cond: (answers, flags) =>
      answers['rolle-3'] === 'no' && !flags.has('dpo-appointment-duty-review'),
    p: 'medium',
    t: 'DSB einbinden',
    d: 'Bei KI mit Personenbezug empfohlen. Prüfen Sie außerdem, ob nationales Recht die Benennung verlangt, zum Beispiel wegen der Zahl der Beschäftigten.',
    r: 'Art. 37–39',
    tKey: 'act5t',
    dKey: 'act5d',
  },
  {
    // One recommendation per gap: the national rules below name the stricter ground.
    cond: (answers, flags) =>
      flags.has('dpo-appointment-duty-review') && !flags.has('dpo-duty-national'),
    p: 'high',
    t: 'DSB-Benennungspflicht prüfen',
    d: 'Art. 37 kann eine Benennung verlangen, insbesondere bei öffentlichen Stellen, umfangreicher systematischer Überwachung oder umfangreicher Verarbeitung besonderer Kategorien/Art.-10-Daten.',
    r: 'Art. 37',
    tKey: 'act33t',
    dKey: 'act33d',
  },
  {
    duty: ['automatedDecisions'],
    cond: (answers, flags) =>
      flags.has('art22') && (answers['rechte-4a'] === 'none' || answers['rechte-4b'] !== 'yes'),
    p: 'high',
    t: 'Art. 22-Schutzmaßnahmen',
    d: 'Ausnahmegrund und passende Garantien dokumentieren: bei Art. 22(2)(b) die gesetzlichen Schutzmaßnahmen, bei Vertrag/Einwilligung mindestens menschliches Eingreifen, Standpunkt und Anfechtung.',
    r: 'Art. 22(2)(b), Art. 22(3)',
    tKey: 'act6t',
    dKey: 'act6d',
  },
  {
    cond: (answers, flags) => flags.has('art22-special-category-invalid'),
    p: 'high',
    t: 'Art. 22(4)-Spezialprüfung durchführen',
    d: 'Automatisierte Entscheidungen auf Basis besonderer Kategorien sind nur mit Art. 9(2)(a) oder Art. 9(2)(g) und geeigneten Schutzmaßnahmen zulässig.',
    r: 'Art. 22(4), Art. 9(2)(a),(g)',
    tKey: 'act29t',
    dKey: 'act29d',
  },
  {
    // Separate recommendation for third-party use of scores (rechte-4c),
    // independent of the generic Art. 22 safeguards recommendation above.
    cond: (answers, flags) => flags.has('art22ScoreThirdParty'),
    p: 'high',
    t: 'SCHUFA-Konstellation (EuGH C-634/21) dokumentieren',
    d: 'Die Erstellung des Scores selbst kann eine automatisierte Einzelfallentscheidung sein, wenn ein Dritter maßgeblich darauf abstellt. Rollenverteilung, Informationspflicht und Auskunftsrecht (auch ggü. dem scoreerstellenden Verantwortlichen) dokumentieren; § 37a BDSG prüfen (Scoring: Ausnahme von Art. 22 Abs. 1 DSGVO nur unter den Zulässigkeitsvoraussetzungen des Abs. 2, bei Auskunftei-Werten zur Zahlungsfähigkeit und Zahlungswilligkeit zusätzlich des Abs. 3; Auskunft über genutzte Daten, Kriterien und deren Gewichtung; Recht auf Anfechtung, Darlegung des eigenen Standpunkts und Entscheidung durch eine natürliche Person).',
    r: 'Art. 22, EuGH C-634/21, § 37a BDSG',
    tKey: 'act39t',
    dKey: 'act39d',
  },
  {
    // Phase matrix of legal bases: training.
    cond: (answers, flags) => flags.has('trainingLegalBasisGap'),
    p: 'high',
    t: 'Rechtsgrundlage für die Trainingsphase festlegen',
    d: 'Training/Fine-Tuning ist eine eigene Verarbeitungstätigkeit; ohne tragfähige Rechtsgrundlage nach Art. 6 Abs. 1 ist sie unzulässig. Rechtsgrundlage bestimmen und dokumentieren.',
    r: 'Art. 6 Abs. 1, Art. 5 Abs. 1 lit. b',
    tKey: 'act40t',
    dKey: 'act40d',
  },
  {
    cond: (answers, flags) => flags.has('art64CompatibilityGap'),
    p: 'high',
    t: 'Art.-6-Abs.-4-Kompatibilitätstest nachholen',
    d: 'Bei Sekundärnutzung von Trainingsdaten (ursprünglich zu anderem Zweck erhoben) verlangt Art. 6 Abs. 4 einen dokumentierten Kompatibilitätstest vor der Weiterverarbeitung.',
    r: 'Art. 6 Abs. 4',
    tKey: 'act41t',
    dKey: 'act41d',
  },
  {
    cond: (answers, flags) => flags.has('liAssessmentGap'),
    p: 'medium',
    t: 'EDSA-28/2024-Interessenabwägung vervollständigen',
    d: 'Bei Training auf Basis berechtigter Interessen (Art. 6(1)(f)) verlangt die EDSA-Stellungnahme 28/2024 eine vollständige Prüfung: benanntes Interesse, Erforderlichkeit, Abwägung inkl. vernünftiger Erwartungen, Transparenz-/Widerspruchsmechanik, Modell-Anonymitätsbewertung und Folgenbewertung rechtswidrigen Trainings.',
    r: 'Art. 6 Abs. 1 lit. f, EDSA-Stellungnahme 28/2024',
    tKey: 'act42t',
    dKey: 'act42d',
  },
  {
    cond: (answers, flags) => flags.has('rights-19-20-gap'),
    p: 'medium',
    t: 'Art. 19/20-Betroffenenrechte ergänzen',
    d: 'Mitteilungspflichten und Datenübertragbarkeit sind in Prozess und Technik abzudecken.',
    r: 'Art. 19, Art. 20',
    tKey: 'act23t',
    dKey: 'act23d',
  },
  {
    duty: ['lawfulness'],
    cond: (answers, _flags) => answers['rechtsgrund-3'] === 'no',
    p: 'high',
    t: 'Zweckbindung dokumentieren',
    d: 'Ohne Zweckbindung fehlt die Bewertungsgrundlage.',
    r: 'Art. 5(1)(b)',
    tKey: 'act7t',
    dKey: 'act7d',
  },
  {
    duty: ['transparency'],
    cond: (answers, flags) =>
      answers['rechte-1'] === 'no' || flags.has('information-obligations-detail-gap'),
    p: 'high',
    t: 'Informationspflichten erfüllen',
    d: 'Alle jeweils einschlägigen Art.-13/14-Pflichtangaben einschließlich KI-/Art.-22-Informationen und Drittlandtransferhinweisen abdecken.',
    r: 'Art. 13, 14',
    tKey: 'act8t',
    dKey: 'act8d',
  },
  {
    duty: ['dataSubjectRights'],
    cond: (answers, _flags) => answers['rechte-2'] === 'no',
    p: 'high',
    t: 'Betroffenenrechte technisch umsetzen',
    d: 'Lösch-/Auskunftsrechte bei KI besonders herausfordernd.',
    r: 'Art. 15–18',
    tKey: 'act9t',
    dKey: 'act9d',
  },
  {
    duty: ['privacyByDesign'],
    cond: (answers, _flags) => answers['tom-1'] === 'no',
    p: 'medium',
    t: 'Privacy by Design implementieren',
    d: 'Datenminimierung im Training, Anonymisierung.',
    r: 'Art. 25',
    tKey: 'act10t',
    dKey: 'act10d',
  },
  {
    cond: (answers, flags) => flags.has('privacy-default-gap'),
    p: 'medium',
    t: 'Privacy by Default nachschärfen',
    d: 'Voreinstellungen müssen Umfang, Dauer und Zugänglichkeit personenbezogener Daten auf das Erforderliche begrenzen.',
    r: 'Art. 25(2)',
    tKey: 'act30t',
    dKey: 'act30d',
  },
  {
    cond: (answers, _flags) => answers['tom-2'] === 'no',
    p: 'high',
    t: 'Sicherheitsmaßnahmen umsetzen',
    d: 'Adversariale Robustheit, Data-Leakage-Prävention.',
    r: 'Art. 32',
    tKey: 'act11t',
    dKey: 'act11d',
  },
  {
    cond: (answers, flags) => flags.has('tom-32-resilience-gap'),
    p: 'medium',
    t: 'Art. 32-Resilienz und Tests ergänzen',
    d: 'Belastbarkeit, Wiederherstellung und regelmäßige Wirksamkeitstests der TOM fehlen oder sind unklar.',
    r: 'Art. 32(1)(b)-(d)',
    tKey: 'act24t',
    dKey: 'act24d',
  },
  {
    // act12: Third-country transfer WITHOUT valid transfer instrument.
    // Valid instruments per Art. 44–49 DSGVO: adequacy decision, SCC, BCR, Art. 49.
    // Uses the shared isUnsafeThirdCountryTransfer() helper so the legal
    // set of valid instruments lives in ONE place (data/dsgvo/questions.js) and
    // cannot drift away from the actual avv-3 option values.
    cond: (answers /*, flags */) => isUnsafeThirdCountryTransfer(answers),
    p: 'high',
    t: 'Transferinstrument sicherstellen',
    d: 'Ohne Instrument unzulässig.',
    r: 'Art. 44–49',
    tKey: 'act12t',
    dKey: 'act12d',
  },
  {
    cond: (answers, flags) =>
      flags.has('transfer-art49-invalid') ||
      (answers['avv-3'] === 'art49' && answers['avv-3b'] !== 'yes'),
    p: 'high',
    t: 'Art. 49-Ausnahme dokumentieren',
    d: 'Art. 49 ist ein enger Ausnahme- und Einzelfallpfad, kein regulärer Transfermechanismus.',
    r: 'Art. 49, EDPB 2/2018',
    tKey: 'act18t',
    dKey: 'act18d',
  },
  {
    cond: (answers, flags) =>
      flags.has('transfer-assessment-missing') ||
      flags.has('transfer-supplementary-measures-missing'),
    p: 'high',
    t: 'Transferprüfung und Zusatzmaßnahmen abschließen',
    d: 'Art.-46-Mechanismen müssen praktisch wirksam sein; Drittlandsrecht und ergänzende Maßnahmen sind zu prüfen.',
    r: 'Art. 46, EDPB 01/2020',
    tKey: 'act19t',
    dKey: 'act19d',
  },
  {
    duty: ['dpia'],
    cond: (answers, flags) => flags.has('dsfa-required'),
    p: 'high',
    t: 'DSFA durchführen',
    d: 'Vor Verarbeitungsbeginn durchzuführen.',
    r: 'Art. 35',
    tKey: 'act13t',
    dKey: 'act13d',
  },
  {
    duty: ['dpia'],
    cond: (answers, flags) => flags.has('dsfa-presumed-required') && !flags.has('dsfa-required'),
    p: 'high',
    t: 'DSFA durchführen oder Einzelfallabweichung begründen',
    d: 'WP248 begründet bei zwei Kriterien eine starke Regelvermutung. Wird ausnahmsweise keine DSFA durchgeführt, sind die fallspezifischen Gründe, die Risikobewertung und die Einbindung des Datenschutzbeauftragten nachvollziehbar zu dokumentieren.',
    r: 'Art. 35, WP248 rev.01',
    tKey: 'act43t',
    dKey: 'act43d',
  },
  {
    duty: ['dpia'],
    cond: (answers, flags) =>
      answers['scope-1'] === 'yes' &&
      flags.has('dsfa-review-required') &&
      !flags.has('dsfa-required'),
    p: 'high',
    t: 'Art.-35(4)-Muss-Listenprüfung abschließen',
    d: 'Offene DSK-Positionen beantworten oder bei öffentlichen beziehungsweise unklaren Trägern die zuständige Behördenliste vollständig prüfen und die Art.-35(1)-Einzelfallentscheidung dokumentieren.',
    r: 'Art. 35 Abs. 1 und 4',
    tKey: 'act44t',
    dKey: 'act44d',
  },
  {
    cond: (answers, flags) => flags.has('art36-prior-consultation-required'),
    p: 'high',
    t: 'Art. 36-Vorabkonsultation prüfen',
    d: 'Bleibt trotz DSFA-Maßnahmen ein hohes Restrisiko, ist vor Beginn der Verarbeitung die Aufsichtsbehörde zu konsultieren.',
    r: 'Art. 36',
    tKey: 'act31t',
    dKey: 'act31d',
  },
  {
    duty: ['breachNotification'],
    cond: (answers, _flags) => answers['meldung-1'] === 'no',
    p: 'medium',
    t: 'Meldeprozess einrichten',
    d: 'Risikobewertung und Meldung ohne unangemessene Verzögerung, möglichst binnen 72 Stunden nach Kenntnis, fehlen oder sind unklar.',
    r: 'Art. 33',
    tKey: 'act14t',
    dKey: 'act14d',
  },
  {
    cond: (answers, flags) => flags.has('breach-content-gap'),
    p: 'medium',
    t: 'Breach-Meldeinhalte präzisieren',
    d: 'Art. 33(3)-Mindestinhalte und Processor-to-Controller-Meldung müssen im Ablauf enthalten sein.',
    r: 'Art. 33(2)-(3)',
    tKey: 'act25t',
    dKey: 'act25d',
  },
  {
    cond: (answers, flags) => flags.has('breach-data-subject-notification-gap'),
    p: 'high',
    t: 'Art. 34-Betroffenenbenachrichtigung sicherstellen',
    d: 'Bei voraussichtlich hohem Risiko müssen betroffene Personen grundsätzlich unverzüglich verständigt oder ein dokumentierter Ausnahmegrund nach Art. 34 Abs. 3 belegt werden.',
    r: 'Art. 34',
    tKey: 'act26t',
    dKey: 'act26d',
  },
  {
    cond: (answers, _flags) => answers['nachweis-1'] === 'no',
    p: 'medium',
    t: 'VVT-Eintrag erstellen',
    d: 'Separater VVT-Eintrag empfohlen.',
    r: 'Art. 30',
    tKey: 'act15t',
    dKey: 'act15d',
  },
  {
    cond: (answers, flags) => flags.has('retention-deletion-gap'),
    p: 'medium',
    t: 'Speicher- und Löschkonzept umsetzen',
    d: 'Konkrete Speicher- und Löschfristen pro Datenkategorie müssen definiert, technisch umgesetzt und nachweisbar sein.',
    r: 'Art. 5(1)(e), Art. 17',
    tKey: 'act32t',
    dKey: 'act32d',
  },
  {
    duty: ['accountability'],
    cond: (answers, _flags) => answers['nachweis-3'] === 'no',
    p: 'medium',
    t: 'Regelmäßige Überprüfung planen',
    d: 'Dynamisches Risikoprofil erfordert periodische Prüfung.',
    r: 'Art. 24(1)',
    tKey: 'act16t',
    dKey: 'act16d',
  },
  {
    cond: (answers, flags) => flags.has('art10-no-basis'),
    p: 'high',
    t: 'Art. 10-Befugnisnorm nachweisen',
    d: 'Strafdaten erfordern behördliche Aufsicht oder EU-/Mitgliedstaatenrecht mit geeigneten Garantien.',
    r: 'Art. 10',
    tKey: 'act21t',
    dKey: 'act21d',
  },
  {
    cond: (answers, flags) => flags.has('processor-role-gap'),
    p: 'medium',
    t: 'Auftragsverarbeiterrolle abgrenzen',
    d: 'Weisungen, Unterstützungspflichten und Grenzen eigener Zwecke müssen dokumentiert werden.',
    r: 'Art. 28, EDPB 07/2020',
    tKey: 'act22t',
    dKey: 'act22d',
  },
  // Appended at the END of the array so the indices 0..32 of the entries above
  // stay stable.
  {
    cond: (answers, flags) =>
      flags.has('dsfa-content-description-gap') ||
      flags.has('dsfa-content-necessity-gap') ||
      flags.has('dsfa-content-risk-gap') ||
      flags.has('dsfa-content-measures-gap'),
    p: 'high',
    t: 'DSFA-Pflichtinhalte vervollständigen',
    d: 'Die DSFA muss systematische Beschreibung, Notwendigkeits-/Verhältnismäßigkeitsbewertung, Risikobewertung und geplante Abhilfemaßnahmen enthalten (Art. 35 Abs. 7).',
    r: 'Art. 35 Abs. 7',
    tKey: 'act34t',
    dKey: 'act34d',
  },
  {
    cond: (answers, flags) => flags.has('dsfa-reevaluation-gap'),
    p: 'medium',
    t: 'DSFA-Überprüfung etablieren',
    d: 'Verfahren etablieren, um die DSFA zu überprüfen, zumindest bei Änderung des Verarbeitungsrisikos (Art. 35 Abs. 11).',
    r: 'Art. 35 Abs. 11',
    tKey: 'act35t',
    dKey: 'act35d',
  },
  {
    cond: (answers, flags) => flags.has('art6-no-basis'),
    p: 'high',
    t: 'Art. 6-Rechtsgrundlage bestimmen',
    d: 'Ohne tragfähige Rechtsgrundlage nach Art. 6 Abs. 1 ist die Verarbeitung unzulässig; eine zutreffende Grundlage ist zu bestimmen und zu dokumentieren.',
    r: 'Art. 6 Abs. 1',
    tKey: 'act36t',
    dKey: 'act36d',
  },
  {
    cond: (answers, flags) => flags.has('art6-3-basis-gap'),
    p: 'high',
    t: 'Art. 6 Abs. 3 Rechtsgrundlage nachweisen',
    d: 'Bei lit. c/e muss die Rechtsgrundlage im Unions- oder Mitgliedstaatenrecht festgelegt sein (Art. 6 Abs. 3); die konkrete Norm ist nachzuweisen.',
    r: 'Art. 6 Abs. 3',
    tKey: 'act37t',
    dKey: 'act37d',
  },
  {
    cond: (answers, flags) => flags.has('art10-basis-unclear'),
    p: 'medium',
    t: 'Art. 10-Befugnisnorm konkretisieren',
    d: 'Die Verarbeitung von Strafdaten erfordert eine konkrete Befugnisnorm (behördliche Aufsicht oder Unions-/Mitgliedstaatenrecht mit Garantien); diese ist zu benennen.',
    r: 'Art. 10',
    tKey: 'act38t',
    dKey: 'act38d',
  },
  {
    // The controller carries out the DPIA (Art. 35(1)); a processor assists (Art. 28(3)(f)).
    cond: (answers, flags) =>
      answers['rolle-1'] === 'processor' &&
      (flags.has('dsfa-required') ||
        flags.has('dsfa-presumed-required') ||
        flags.has('dsfa-recommended')),
    p: 'high',
    t: 'Verantwortlichen bei der DSFA unterstützen',
    d: 'Die DSFA führt der Verantwortliche durch. Der Auftragsverarbeiter stellt ihm die nötigen Informationen bereit und unterstützt ihn auch bei der Überprüfung der DSFA und einer vorherigen Konsultation nach Art. 36.',
    r: 'Art. 28 Abs. 3 lit. f, Art. 35 Abs. 1',
    tKey: 'act45t',
    dKey: 'act45d',
  },
  {
    cond: (answers, flags) => flags.has('output-legal-basis-gap'),
    p: 'high',
    t: 'Rechtsgrundlage für die Weiterverwendung der Ausgaben festlegen',
    d: 'Die Weiterverwendung personenbezogener Ausgaben ist eine eigene Verarbeitung. Ohne Rechtsgrundlage nach Art. 6 Abs. 1 ist sie unzulässig.',
    r: 'Art. 6 Abs. 1, Art. 5 Abs. 1 lit. b',
    tKey: 'act46t',
    dKey: 'act46d',
  },
  {
    cond: (answers, flags) => flags.has('balancing-test-gap'),
    p: 'high',
    t: 'Interessenabwägung dokumentieren',
    d: 'Auf berechtigte Interessen lässt sich die Verarbeitung nur stützen, wenn die Interessen, Grundrechte und Grundfreiheiten der betroffenen Personen nicht überwiegen. Interesse, Erforderlichkeit und Abwägung sind nachweisbar festzuhalten.',
    r: 'Art. 6 Abs. 1 lit. f, Art. 5 Abs. 2',
    tKey: 'act47t',
    dKey: 'act47d',
  },
  {
    cond: (answers, flags) => flags.has('right-to-object-gap'),
    p: 'high',
    t: 'Widerspruchsrecht umsetzen',
    d: 'Stützt sich die Verarbeitung auf Art. 6 Abs. 1 lit. e oder f, können betroffene Personen widersprechen. Auf das Recht ist ausdrücklich hinzuweisen, und ein Widerspruch muss im System umsetzbar sein.',
    r: 'Art. 21 Abs. 1 und 4',
    tKey: 'act48t',
    dKey: 'act48d',
  },
  {
    cond: (answers, flags) => flags.has('data-quality-gap'),
    p: 'medium',
    t: 'Trainings- und Eingabedaten prüfen',
    d: 'Die Daten müssen dem Zweck entsprechen, auf das notwendige Maß beschränkt und sachlich richtig sein. Prüfschritte, Zuständigkeit und Ergebnis festhalten.',
    r: 'Art. 5 Abs. 1 lit. b, Art. 5 Abs. 1 lit. c, Art. 5 Abs. 1 lit. d',
    tKey: 'act49t',
    dKey: 'act49d',
  },
  {
    cond: (answers, flags) => flags.has('tom-effectiveness-gap'),
    p: 'medium',
    t: 'Wirksamkeit der Schutzmaßnahmen regelmäßig prüfen',
    d: 'Ein Verfahren einrichten, mit dem die technischen und organisatorischen Maßnahmen regelmäßig überprüft, bewertet und evaluiert werden.',
    r: 'Art. 32 Abs. 1 lit. d',
    tKey: 'act50t',
    dKey: 'act50d',
  },
  {
    cond: (answers, flags) => flags.has('breach-documentation-gap'),
    p: 'medium',
    t: 'Datenschutzverletzungen dokumentieren',
    d: 'Jede Verletzung mit den Fakten, ihren Auswirkungen und den ergriffenen Abhilfemaßnahmen festhalten, auch wenn sie nicht meldepflichtig ist.',
    r: 'Art. 33 Abs. 5',
    tKey: 'act51t',
    dKey: 'act51d',
  },
  {
    cond: (answers, flags) => flags.has('accountability-gap'),
    p: 'medium',
    t: 'Nachweise zur Einhaltung der DSGVO führen',
    d: 'Rollen, Verantwortlichkeiten und Prüfergebnisse so dokumentieren, dass sich die Einhaltung der Grundsätze nachweisen lässt.',
    r: 'Art. 5 Abs. 2, Art. 24 Abs. 1',
    tKey: 'act52t',
    dKey: 'act52d',
  },
  {
    cond: (answers, flags) => flags.has('training-balancing-gap'),
    p: 'high',
    t: 'Interessenabwägung für das Training nachholen',
    d: 'Die Rechtsgrundlage setzt ein berechtigtes Interesse und die Erforderlichkeit voraus. Außerdem dürfen die Interessen oder Grundrechte und Grundfreiheiten der betroffenen Personen nicht überwiegen; ihre vernünftigen Erwartungen sind dabei zu berücksichtigen. Fehlende Teile ergänzen und die Abwägung insgesamt nach der EDSA-Stellungnahme 28/2024 vervollständigen.',
    r: 'Art. 6 Abs. 1 lit. f, EDSA-Stellungnahme 28/2024',
    tKey: 'act53t',
    dKey: 'act53d',
  },
  {
    // Says that no mandatory trigger was found: only once every fact is stated. Beside a documented
    // DPIA the rule gives way to "keep the DPIA up to date" (gdpr-findings.js), whatever is open.
    duty: ['dpia'],
    cond: (answers, flags) =>
      flags.has('dsfa-recommended') &&
      (!flags.has('dsfa-facts-open') ||
        ['a', 'b', 'c', 'd'].every((id) => answers[`dsfa-content-${id}`] === 'yes')),
    p: 'medium',
    t: 'DSFA durchführen oder Verzicht begründen',
    d: 'Ein Pflichttatbestand ist nicht festgestellt, die Antworten sprechen aber für eine DSFA. Wird darauf verzichtet, sind die Risikobewertung und die Gründe nach Art. 35 Abs. 1 nachvollziehbar zu dokumentieren.',
    r: 'Art. 35 Abs. 1, WP248 rev.01',
    tKey: 'act54t',
    dKey: 'act54d',
  },
  {
    // National duty beside Art. 37 (national-dpo-duty.js), DPIA obligation established.
    cond: (answers, flags) => flags.has('dpo-duty-national') && flags.has('dsfa-required'),
    p: 'high',
    t: 'Datenschutzbeauftragten benennen',
    d: 'Unterliegt die Verarbeitung einer DSFA, verlangt § 38 Abs. 1 BDSG die Benennung unabhängig von der Zahl der Beschäftigten. Das gilt für Verantwortliche und Auftragsverarbeiter.',
    r: '§ 38 BDSG, Art. 37 Abs. 4',
    tKey: 'act55t',
    dKey: 'act55d',
  },
  {
    // The same duty while the DPIA is only presumed to be required.
    cond: (answers, flags) => flags.has('dpo-duty-national') && !flags.has('dsfa-required'),
    p: 'high',
    t: 'Benennungspflicht nach § 38 BDSG prüfen',
    d: 'Unterliegt die Verarbeitung einer DSFA, verlangt § 38 Abs. 1 BDSG einen Datenschutzbeauftragten unabhängig von der Zahl der Beschäftigten. Ab zwei WP248-Kriterien ist das in den meisten Fällen so. Prüfen Sie die Pflicht zusammen mit der Entscheidung über die DSFA; auch Art. 37 Abs. 1 kann die Benennung verlangen.',
    r: '§ 38 BDSG, Art. 37',
    tKey: 'act56t',
    dKey: 'act56d',
  },
  {
    cond: (answers, flags) => flags.has('dsfa-facts-open'),
    p: 'high',
    t: 'Angaben zur DSFA-Pflicht ergänzen',
    d: 'Beantworten Sie die offenen Fragen, von denen die DSFA-Pflicht abhängt: zu Branche, Datenarten, Umfang, automatisierten Entscheidungen, den WP248-Kriterien und dem verbleibenden Risiko. Solange eine dieser Angaben fehlt, lässt sich eine DSFA-Pflicht nicht ausschließen.',
    r: 'Art. 35 Abs. 1 und 3',
    tKey: 'act57t',
    dKey: 'act57d',
  },
];

/**
 * Get action title with i18n support
 * @param {Object} action - Action object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Action title
 */
export function actTitle(action, i18nFn) {
  return typeof i18nFn === 'function' && action.tKey ? i18nFn(action.tKey) : action.t;
}

/**
 * Get action description with i18n support
 * @param {Object} action - Action object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Action description
 */
export function actDesc(action, i18nFn) {
  return typeof i18nFn === 'function' && action.dKey ? i18nFn(action.dKey) : action.d;
}

/**
 * Evaluate applicable actions for given answers
 * Filters actions by condition and sorts by priority
 *
 * @param {Object} answers - Question answers (key: questionId, value: answer)
 * @param {Set<string>} flags - Risk flags from question impacts
 * @param {Object} [options]
 * @param {boolean} [options.strict=false] Throw condition errors instead of
 * returning false. Release/content-assurance gates use this fail-closed mode.
 * @returns {Array} Array of applicable actions sorted by priority
 */
export function getApplicableActions(answers, flags = new Set(), options = {}) {
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const strict = options.strict === true;
  const visible = visibleGdprAnswers(answers);
  const own = new Set([...flags].filter((flag) => flagAppliesToRole(flag, visible)));

  return ACTIONS.filter((action) => {
    try {
      return dutyAppliesToRole(action.duty, visible) && action.cond(visible, own);
    } catch (e) {
      if (strict) {
        throw new Error(
          `DSGVO action condition failed (${action.tKey || action.t || 'unknown'}): ${e.message}`,
        );
      }
      console.warn('Error evaluating action condition:', e);
      return false;
    }
  }).sort((a, b) => {
    const aPriority = priorityOrder[a.p] ?? 99;
    const bPriority = priorityOrder[b.p] ?? 99;
    return aPriority - bPriority;
  });
}

/**
 * Resolve the i18n key for an action's title or description.
 *
 * The catalogue carries SHORT keys (`act1t`, `act1d`) while the i18n dictionary
 * is namespaced (`gdpr.action.1t`). The mapping belongs with the data it
 * describes, so the renderer and the content-assurance pack share this one
 * implementation; without it, anything reading `action.tKey` would see a key
 * that does not exist in either dictionary and could not check DE/EN parity
 * for the action texts.
 *
 * Keys that do not follow the short pattern are returned unchanged, so a future
 * action may carry a fully-qualified key directly.
 *
 * @param {object} action - ACTIONS entry
 * @param {'t'|'d'} suffix - title or description
 * @returns {string} i18n key ('' when the action carries none)
 */
export function actionI18nKey(action, suffix) {
  const raw = action?.[suffix === 't' ? 'tKey' : 'dKey'];
  if (typeof raw !== 'string') return '';
  const match = raw.match(/^act(\d+)[td]$/);
  return match ? `gdpr.action.${match[1]}${suffix}` : raw;
}
