/**
 * @file DSGVO obligations catalogue.
 * @module src/data/dsgvo/obligations
 *
 * WHY THIS CATALOGUE EXISTS
 * ─────────────────────────
 * The EU AI Act track scopes obligations by role (`appliesTo`), dates them via
 * the norm calendar, layers them legally and attaches an evidence field with a
 * stable control ID to every requirement. The role question `rolle-1` alone
 * only controls the visibility of three follow-up questions and a single
 * action rule for `unclear`; without this catalogue a processor would run
 * through the same obligations as a controller, although Art. 28(3), Art. 29,
 * Art. 30(2), Art. 32 and Art. 33(2) define a substantially different (shorter,
 * but distinct) set of duties for it.
 *
 * The ACTIONS are not affected: they are answer-driven recommendations. This
 * catalogue is role-driven and describes WHAT applies, regardless of whether an
 * answer currently triggers a recommendation. The two layers complement each
 * other; neither replaces the other.
 *
 * CONTROL IDs: deliberately different from the AI Act.
 * The AI Act derives control IDs from a semantic hash plus manifest, because
 * its catalogue consists of machine-generated requirements and an index shift
 * there would silently carry an attestation over to another requirement. This
 * catalogue is hand-curated and small; its IDs are therefore assigned
 * explicitly, descriptive and pinned in a test. Same guarantee (an attestation
 * cannot slip onto another obligation), far less machinery. An ID is NEVER
 * reused.
 *
 * No evidence without a field: every requirement meant to be attestable
 * carries an `evidence` object with a stable key. Requirements without an
 * evidence field are deliberately marked as review notes only
 * (`controlType: 'guidance'`).
 */

import { GDPR_BLOCK_ROLES, GDPR_ROLE } from './duty-roles.js';
import { GDPR_LEGAL_LAYER } from './legal-status.js';
import { gdprApplies } from './questions.js';
import { generateScoreBreakdown } from '../../services/scoring.js';
import { visibleGdprAnswers } from './visible-answers.js';

export { GDPR_ROLE };

export const GDPR_CONTROL_TYPE = Object.freeze({
  /** Attestable obligation with an evidence field. */
  evidence: 'evidence',
  /** Review note without evidence of its own. */
  guidance: 'guidance',
});

export const GDPR_OBLIGATION_APPLICABILITY = Object.freeze({
  applicable: 'applicable',
  notApplicable: 'not-applicable',
  reviewRequired: 'review-required',
});

/**
 * Requirement.
 * @param {string} controlId - unique, descriptive, never reused
 * @param {string} article
 * @param {string} text
 * @param {string} evidenceKey - '' for review notes only
 */
function req(controlId, article, text, evidenceKey, evidenceLabel = '', evidencePlaceholder = '') {
  return {
    controlId,
    article,
    textKey: `gdpr.obl.control.${controlId}.text`,
    text,
    controlType: evidenceKey ? GDPR_CONTROL_TYPE.evidence : GDPR_CONTROL_TYPE.guidance,
    legalLayer: GDPR_LEGAL_LAYER.currentLaw,
    evidence: evidenceKey
      ? {
          key: evidenceKey,
          labelKey: 'gdpr.obl.evidenceLabel',
          label: evidenceLabel,
          placeholderKey: 'gdpr.obl.evidencePlaceholder',
          placeholder: evidencePlaceholder,
        }
      : null,
  };
}

const GDPR_OBLIGATIONS_RAW = [
  // ── Controller (and joint controllers) ──────────────────────────────────
  {
    id: 'lawfulness',
    title: 'Rechtmäßigkeit und Grundsätze der Verarbeitung',
    article: 'Art. 5, Art. 6',
    appliesTo: GDPR_BLOCK_ROLES.lawfulness,
    calendarKey: 'gdprApplicable',
    summary:
      'Jede Verarbeitung braucht eine tragfähige Rechtsgrundlage nach Art. 6 Abs. 1 und muss den Grundsätzen des Art. 5 Abs. 1 genügen.',
    requirements: [
      req(
        'GDPR-C-ART06-01',
        'Art. 6 Abs. 1',
        'Rechtsgrundlage je Verarbeitungszweck bestimmt und dokumentiert',
        'legal-basis-record',
        'Dokumentation der Rechtsgrundlage',
        'z. B. Verweis auf Vertrag, Einwilligungsprozess oder Interessenabwägung',
      ),
      req(
        'GDPR-C-ART06-02',
        'Art. 6 Abs. 1 lit. f',
        'Bei berechtigtem Interesse: dokumentierte Interessenabwägung (LIA), bei KI-Modellen entlang EDSA 28/2024',
        'legitimate-interest-assessment',
        'Interessenabwägung',
        'Abwägungsdokumentation mit Zweck, Erforderlichkeit und Betroffenenerwartung',
      ),
      req(
        'GDPR-C-ART05-01',
        'Art. 5 Abs. 1 lit. b',
        'Zweckbindung: Zwecke eindeutig, explizit und legitim festgelegt',
        'purpose-specification',
        'Zweckfestlegung',
        'Zweckbeschreibung je Verarbeitungstätigkeit',
      ),
      req(
        'GDPR-C-ART06-03',
        'Art. 6 Abs. 4',
        'Bei Zweckänderung: Vereinbarkeitsprüfung durchgeführt und dokumentiert',
        'compatibility-test',
        'Vereinbarkeitsprüfung',
        'Prüfung nach den Kriterien des Art. 6 Abs. 4',
      ),
    ],
  },
  {
    id: 'specialCategories',
    title: 'Besondere Datenkategorien und strafrechtliche Daten',
    article: 'Art. 9, Art. 10',
    appliesTo: GDPR_BLOCK_ROLES.specialCategories,
    calendarKey: 'gdprApplicable',
    summary:
      'Art.-9-Daten sind grundsätzlich untersagt; die Verarbeitung braucht einen Ausnahmetatbestand nach Art. 9 Abs. 2. Art.-10-Daten setzen behördliche Aufsicht oder eine mitgliedstaatliche Rechtsgrundlage voraus.',
    requirements: [
      req(
        'GDPR-C-ART09-01',
        'Art. 9 Abs. 2',
        'Ausnahmetatbestand nach Art. 9 Abs. 2 benannt und tragfähig',
        'art9-exception-record',
        'Art.-9-Ausnahmetatbestand',
        'z. B. ausdrückliche Einwilligung (lit. a) oder Gesundheitsvorsorge (lit. h)',
      ),
      req(
        'GDPR-C-ART10-01',
        'Art. 10',
        'Für Art.-10-Daten: behördliche Aufsicht oder mitgliedstaatliche Rechtsgrundlage belegt',
        'art10-basis-record',
        'Grundlage der Art.-10-Verarbeitung',
        'Rechtsgrundlage oder Nachweis behördlicher Aufsicht',
      ),
    ],
  },
  {
    id: 'transparency',
    title: 'Informationspflichten',
    article: 'Art. 12, Art. 13, Art. 14',
    appliesTo: GDPR_BLOCK_ROLES.transparency,
    calendarKey: 'gdprApplicable',
    summary:
      'Betroffene Personen sind bei Erhebung (Art. 13) bzw. bei Drittquellenerhebung (Art. 14) in präziser, transparenter und verständlicher Form zu informieren.',
    requirements: [
      req(
        'GDPR-C-ART13-01',
        'Art. 13 Abs. 1-2, Art. 14 Abs. 1-2',
        'Datenschutzhinweise decken alle Pflichtangaben ab, einschließlich Speicherdauer und Betroffenenrechten',
        'privacy-notice',
        'Datenschutzhinweise',
        'Verweis auf veröffentlichte Fassung mit Stand',
      ),
      req(
        'GDPR-C-ART12-01',
        'Art. 12 Abs. 1',
        'Informationen in präziser, transparenter, verständlicher und leicht zugänglicher Form',
        '',
      ),
    ],
  },
  {
    id: 'dataSubjectRights',
    title: 'Betroffenenrechte',
    article: 'Art. 15-21',
    appliesTo: GDPR_BLOCK_ROLES.dataSubjectRights,
    calendarKey: 'gdprApplicable',
    summary:
      'Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch müssen fristgerecht bearbeitbar sein.',
    requirements: [
      req(
        'GDPR-C-ART15-01',
        'Art. 15-18',
        'Verfahren für Auskunft, Berichtigung, Löschung und Einschränkung etabliert und fristenkonform',
        'dsr-process',
        'Betroffenenrechte-Prozess',
        'Prozessbeschreibung inkl. Fristenüberwachung (1 Monat, Art. 12 Abs. 3)',
      ),
      req(
        'GDPR-C-ART19-01',
        'Art. 19, Art. 20',
        'Mitteilungspflicht an Empfänger und Datenübertragbarkeit umgesetzt',
        'dsr-notification',
        'Mitteilung und Übertragbarkeit',
        'Nachweis der Empfängerbenachrichtigung und des Exportformats',
      ),
      req(
        'GDPR-C-ART21-01',
        'Art. 21',
        'Widerspruchsrecht umgesetzt und in den Hinweisen hervorgehoben',
        'objection-process',
        'Widerspruchsverfahren',
        'Prozess und Hinweistext',
      ),
    ],
  },
  {
    id: 'automatedDecisions',
    title: 'Automatisierte Entscheidungen und Profiling',
    article: 'Art. 22',
    appliesTo: GDPR_BLOCK_ROLES.automatedDecisions,
    calendarKey: 'wp251AutomatedDecisions',
    summary:
      'Ausschließlich automatisierte Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung sind nur unter Art. 22 Abs. 2 zulässig. Bei Vertrag und ausdrücklicher Einwilligung sind Garantien nach Abs. 3 nötig, bei einer Rechtsvorschrift muss diese selbst angemessene Maßnahmen enthalten (Abs. 2 lit. b). Nach EuGH C-634/21 kann bereits die Score-Erstellung durch Dritte eine solche Entscheidung sein.',
    requirements: [
      req(
        'GDPR-C-ART22-01',
        'Art. 22 Abs. 2',
        'Zulässigkeitstatbestand nach Art. 22 Abs. 2 benannt',
        'art22-exception-record',
        'Art.-22-Zulässigkeit',
        'Vertrag, Rechtsvorschrift oder ausdrückliche Einwilligung',
      ),
      req(
        'GDPR-C-ART22-02',
        'Art. 22 Abs. 3',
        'Garantien umgesetzt: Eingreifen einer Person, Darlegung des Standpunkts, Anfechtung der Entscheidung',
        'art22-safeguards',
        'Art.-22-Garantien',
        'Beschreibung der menschlichen Aufsicht und des Anfechtungswegs',
      ),
    ],
  },
  {
    id: 'privacyByDesign',
    title: 'Datenschutz durch Technikgestaltung und Voreinstellungen',
    article: 'Art. 25',
    appliesTo: GDPR_BLOCK_ROLES.privacyByDesign,
    calendarKey: 'gdprApplicable',
    summary:
      'Geeignete technische und organisatorische Maßnahmen sind bereits bei der Festlegung der Mittel zu treffen; Voreinstellungen müssen datenschutzfreundlich sein.',
    requirements: [
      req(
        'GDPR-C-ART25-01',
        'Art. 25 Abs. 1',
        'Datenschutz durch Technikgestaltung im Entwicklungsprozess verankert',
        'privacy-by-design-record',
        'Privacy by Design',
        'Designentscheidungen und Zeitpunkt der Berücksichtigung',
      ),
      req(
        'GDPR-C-ART25-02',
        'Art. 25 Abs. 2',
        'Datenschutzfreundliche Voreinstellungen umgesetzt (Datenminimierung ab Werk)',
        'privacy-by-default-record',
        'Privacy by Default',
        'Voreinstellungen und deren Begründung',
      ),
    ],
  },
  {
    id: 'security',
    title: 'Sicherheit der Verarbeitung',
    article: 'Art. 32',
    appliesTo: GDPR_BLOCK_ROLES.security,
    calendarKey: 'gdprApplicable',
    summary:
      'Technische und organisatorische Maßnahmen nach dem Stand der Technik, einschließlich Belastbarkeit, Wiederherstellbarkeit und regelmäßiger Wirksamkeitsprüfung. Diese Pflicht trifft Verantwortliche und Auftragsverarbeiter gleichermaßen.',
    requirements: [
      req(
        'GDPR-CP-ART32-01',
        'Art. 32 Abs. 1',
        'Angemessene Sicherheitsmaßnahmen implementiert (u. a. Verschlüsselung, Pseudonymisierung)',
        'tom-description',
        'TOM-Beschreibung',
        'Allgemeine Beschreibung der technischen und organisatorischen Maßnahmen',
      ),
      req(
        'GDPR-CP-ART32-02',
        'Art. 32 Abs. 1 lit. b-c',
        'Vertraulichkeit, Integrität, Verfügbarkeit und Belastbarkeit sowie Wiederherstellbarkeit sichergestellt',
        'resilience-record',
        'Belastbarkeit und Wiederherstellung',
        'Wiederanlaufkonzept und Testnachweis',
      ),
      req(
        'GDPR-CP-ART32-03',
        'Art. 32 Abs. 1 lit. d',
        'Verfahren zur regelmäßigen Überprüfung der Wirksamkeit etabliert',
        'tom-effectiveness-review',
        'Wirksamkeitsprüfung',
        'Turnus, letzte Prüfung und Ergebnis',
      ),
    ],
  },
  {
    id: 'processorGovernance',
    title: 'Auftragsverarbeitung steuern',
    article: 'Art. 28',
    appliesTo: GDPR_BLOCK_ROLES.processorGovernance,
    calendarKey: 'edpbControllerProcessor',
    summary:
      'Der Verantwortliche darf nur Auftragsverarbeiter einsetzen, die hinreichende Garantien bieten, und braucht einen Vertrag mit den Mindestinhalten des Art. 28 Abs. 3.',
    requirements: [
      req(
        'GDPR-C-ART28-01',
        'Art. 28 Abs. 1',
        'Auswahl und Prüfung der Auftragsverarbeiter dokumentiert',
        'processor-due-diligence',
        'Auftragsverarbeiter-Prüfung',
        'Auswahlkriterien und Prüfergebnis',
      ),
      req(
        'GDPR-C-ART28-02',
        'Art. 28 Abs. 3',
        'AVV mit allen Mindestinhalten einschließlich Weisungsbindung, Vertraulichkeit und Unterauftragsregelung',
        'dpa-contract',
        'Auftragsverarbeitungsvertrag',
        'Vertragsreferenz und Datum',
      ),
    ],
  },
  {
    id: 'jointControllerArrangement',
    title: 'Vereinbarung gemeinsamer Verantwortlicher',
    article: 'Art. 26',
    appliesTo: GDPR_BLOCK_ROLES.jointControllerArrangement,
    calendarKey: 'edpbControllerProcessor',
    summary:
      'Gemeinsam Verantwortliche legen in einer Vereinbarung transparent fest, wer welche Pflichten erfüllt; das Wesentliche ist den Betroffenen zur Verfügung zu stellen.',
    requirements: [
      req(
        'GDPR-J-ART26-01',
        'Art. 26 Abs. 1',
        'Vereinbarung über die Aufteilung der Pflichten geschlossen',
        'joint-controller-agreement',
        'Art.-26-Vereinbarung',
        'Vertragsreferenz und Aufgabenverteilung',
      ),
      req(
        'GDPR-J-ART26-02',
        'Art. 26 Abs. 2',
        'Das Wesentliche der Vereinbarung ist den betroffenen Personen zugänglich',
        'joint-controller-disclosure',
        'Veröffentlichung des Wesentlichen',
        'Fundstelle der Veröffentlichung',
      ),
    ],
  },
  {
    id: 'transfers',
    title: 'Drittlandübermittlungen',
    article: 'Art. 44-49',
    appliesTo: GDPR_BLOCK_ROLES.transfers,
    calendarKey: 'edpbTransferSupplementaryMeasures',
    summary:
      'Übermittlungen in Drittländer brauchen einen Angemessenheitsbeschluss, geeignete Garantien oder eine eng auszulegende Ausnahme nach Art. 49; bei Garantien ist eine Transfer-Folgenabschätzung durchzuführen.',
    requirements: [
      req(
        'GDPR-CP-ART44-01',
        'Art. 45, Art. 46, Art. 49',
        'Transferinstrument je Drittlandübermittlung bestimmt',
        'transfer-instrument',
        'Transferinstrument',
        'Angemessenheitsbeschluss, SCC, BCR oder Art.-49-Ausnahme',
      ),
      req(
        'GDPR-CP-ART46-01',
        'Art. 46, EDSA 01/2020',
        'Transfer-Folgenabschätzung (TIA) durchgeführt und dokumentiert',
        'transfer-impact-assessment',
        'Transfer-Folgenabschätzung',
        'TIA-Dokument mit Rechtslagenbewertung des Ziellandes',
      ),
      req(
        'GDPR-CP-ART46-02',
        'Art. 46, EDSA 01/2020 Anhang 2',
        'Ergänzende Maßnahmen implementiert, soweit die TIA sie erfordert',
        'supplementary-measures',
        'Ergänzende Maßnahmen',
        'z. B. Verschlüsselung mit Schlüsselhoheit im EWR',
      ),
    ],
  },
  {
    id: 'ropaController',
    title: 'Verzeichnis von Verarbeitungstätigkeiten',
    article: 'Art. 30 Abs. 1',
    appliesTo: GDPR_BLOCK_ROLES.ropaController,
    calendarKey: 'gdprApplicable',
    summary:
      'Der Verantwortliche führt ein Verzeichnis mit den Pflichtangaben nach Art. 30 Abs. 1 lit. a bis g.',
    requirements: [
      req(
        'GDPR-C-ART30-01',
        'Art. 30 Abs. 1',
        'Verzeichnis geführt und vollständig nach lit. a bis g',
        'ropa-record',
        'Verzeichnis (Art. 30 Abs. 1)',
        'Verweis auf das geführte Verzeichnis; der Rohbau aus dem Assessment ersetzt es nicht',
      ),
    ],
  },
  {
    id: 'dpia',
    title: 'Datenschutz-Folgenabschätzung',
    article: 'Art. 35',
    appliesTo: GDPR_BLOCK_ROLES.dpia,
    calendarKey: 'wp248DpiaCriteria',
    summary:
      'Bei voraussichtlich hohem Risiko ist eine DSFA mit den Mindestinhalten des Art. 35 Abs. 7 durchzuführen und bei Risikoänderung zu überprüfen.',
    requirements: [
      req(
        'GDPR-C-ART35-01',
        'Art. 35 Abs. 7 lit. a-d',
        'DSFA enthält systematische Beschreibung, Notwendigkeits- und Verhältnismäßigkeitsbewertung, Risikobewertung und Abhilfemaßnahmen',
        'dpia-document',
        'DSFA-Dokument',
        'Verweis auf die durchgeführte Folgenabschätzung',
      ),
      req(
        'GDPR-C-ART35-02',
        'Art. 35 Abs. 9',
        'Standpunkt der betroffenen Personen oder ihrer Vertreter eingeholt, soweit angemessen',
        'dpia-stakeholder-consultation',
        'Betroffenenanhörung',
        'Form der Einholung oder begründeter Verzicht',
      ),
      req(
        'GDPR-C-ART35-03',
        'Art. 35 Abs. 11',
        'Verfahren zur Überprüfung der DSFA bei Risikoänderung etabliert',
        'dpia-review-process',
        'DSFA-Überprüfung',
        'Turnus und Auslöser der Überprüfung',
      ),
      req(
        'GDPR-C-ART36-01',
        'Art. 36 Abs. 1',
        'Bei verbleibendem hohem Risiko trotz Maßnahmen: vorherige Konsultation der Aufsichtsbehörde',
        'prior-consultation',
        'Vorherige Konsultation',
        'Konsultationsvorgang oder begründete Entscheidung dagegen',
      ),
    ],
  },
  {
    id: 'breachNotification',
    title: 'Meldung von Verletzungen des Schutzes personenbezogener Daten',
    article: 'Art. 33, Art. 34',
    appliesTo: GDPR_BLOCK_ROLES.breachNotification,
    calendarKey: 'edpbBreachNotification',
    summary:
      'Meldung an die Aufsichtsbehörde binnen 72 Stunden, Benachrichtigung der Betroffenen bei hohem Risiko, Dokumentation aller Verletzungen.',
    requirements: [
      req(
        'GDPR-C-ART33-01',
        'Art. 33 Abs. 1',
        'Meldeprozess mit 72-Stunden-Frist etabliert',
        'breach-process',
        'Meldeprozess',
        'Prozessbeschreibung mit Eskalationsweg und Fristensteuerung',
      ),
      req(
        'GDPR-C-ART33-02',
        'Art. 33 Abs. 5',
        'Dokumentation aller Verletzungen einschließlich Wirkungen und Abhilfemaßnahmen',
        'breach-register',
        'Verletzungsregister',
        'Register mit Vorfällen, Bewertung und Maßnahmen',
      ),
      req(
        'GDPR-C-ART34-01',
        'Art. 34 Abs. 1',
        'Benachrichtigung der betroffenen Personen bei voraussichtlich hohem Risiko vorbereitet',
        'breach-data-subject-notification',
        'Betroffenenbenachrichtigung',
        'Vorlage und Auslösekriterien',
      ),
    ],
  },
  {
    id: 'dpo',
    title: 'Datenschutzbeauftragte/r',
    article: 'Art. 37-39',
    appliesTo: GDPR_BLOCK_ROLES.dpo,
    calendarKey: 'gdprApplicable',
    summary:
      'Bei Vorliegen der Voraussetzungen des Art. 37 Abs. 1 ist ein DSB zu benennen, ordnungsgemäß einzubinden und zu veröffentlichen.',
    requirements: [
      req(
        'GDPR-CP-ART37-01',
        'Art. 37',
        'Benennungspflicht geprüft; DSB benannt und der Aufsichtsbehörde mitgeteilt',
        'dpo-appointment',
        'DSB-Benennung',
        'Benennung, Kontaktdaten und Meldung an die Aufsichtsbehörde',
      ),
      req(
        'GDPR-CP-ART38-01',
        'Art. 38',
        'Ordnungsgemäße und frühzeitige Einbindung des DSB sichergestellt',
        'dpo-involvement',
        'DSB-Einbindung',
        'Nachweis der Einbindung in datenschutzrelevante Vorhaben',
      ),
    ],
  },
  {
    id: 'accountability',
    title: 'Rechenschaftspflicht',
    article: 'Art. 5 Abs. 2, Art. 24',
    appliesTo: GDPR_BLOCK_ROLES.accountability,
    calendarKey: 'gdprApplicable',
    summary:
      'Der Verantwortliche muss die Einhaltung der Grundsätze nachweisen können und geeignete Maßnahmen implementieren sowie überprüfen.',
    requirements: [
      req(
        'GDPR-C-ART05-02',
        'Art. 5 Abs. 2',
        'Nachweisfähigkeit über alle Grundsätze hergestellt',
        'accountability-record',
        'Rechenschaftsnachweis',
        'Übersicht der Nachweise je Grundsatz',
      ),
      req(
        'GDPR-C-ART24-01',
        'Art. 24 Abs. 1 S. 2',
        'Maßnahmen werden überprüft und erforderlichenfalls aktualisiert',
        'measure-review',
        'Maßnahmenüberprüfung',
        'Turnus und letzte Aktualisierung',
      ),
    ],
  },

  // ── Processor ────────────────────────────────────────────────────────────
  {
    id: 'processorInstructions',
    title: 'Weisungsbindung und Vertraulichkeit',
    article: 'Art. 28, Art. 29',
    appliesTo: GDPR_BLOCK_ROLES.processorInstructions,
    calendarKey: 'edpbControllerProcessor',
    summary:
      'Der Auftragsverarbeiter verarbeitet ausschließlich auf dokumentierte Weisung und verpflichtet die zugriffsberechtigten Personen zur Vertraulichkeit.',
    requirements: [
      req(
        'GDPR-P-ART28-01',
        'Art. 28 Abs. 3 lit. a, Art. 29',
        'Verarbeitung ausschließlich auf dokumentierte Weisung; Weisungslage nachweisbar',
        'processor-instructions',
        'Weisungsdokumentation',
        'Vertragliche Weisungslage und Verfahren für Einzelweisungen',
      ),
      req(
        'GDPR-P-ART28-02',
        'Art. 28 Abs. 3 lit. b',
        'Zur Verarbeitung befugte Personen zur Vertraulichkeit verpflichtet',
        'processor-confidentiality',
        'Vertraulichkeitsverpflichtung',
        'Verpflichtungserklärungen oder gleichwertige Regelung',
      ),
      req(
        'GDPR-P-ART28-03',
        'Art. 28 Abs. 3 lit. h',
        'Nachweis- und Prüfungsrechte des Verantwortlichen operativ umgesetzt',
        'processor-audit-support',
        'Prüfungsunterstützung',
        'Auditkonzept, Zertifikate oder Prüfberichte',
      ),
    ],
  },
  {
    id: 'subProcessors',
    title: 'Unterauftragsverarbeiter',
    article: 'Art. 28 Abs. 2, Abs. 4',
    appliesTo: GDPR_BLOCK_ROLES.subProcessors,
    calendarKey: 'edpbControllerProcessor',
    summary:
      'Unterauftragsverarbeiter nur mit Genehmigung des Verantwortlichen und mit gleichwertigen vertraglichen Pflichten.',
    requirements: [
      req(
        'GDPR-P-ART28-04',
        'Art. 28 Abs. 2',
        'Genehmigungsverfahren für Unterauftragsverarbeiter etabliert',
        'subprocessor-authorisation',
        'Genehmigungsverfahren',
        'Liste und Genehmigungsstand der Unterauftragsverarbeiter',
      ),
      req(
        'GDPR-P-ART28-05',
        'Art. 28 Abs. 4',
        'Gleichwertige Datenschutzpflichten an Unterauftragsverarbeiter weitergereicht',
        'subprocessor-contracts',
        'Weiterreichung der Pflichten',
        'Vertragsreferenzen der Unterauftragsverhältnisse',
      ),
    ],
  },
  {
    id: 'ropaProcessor',
    title: 'Verzeichnis der Verarbeitungen im Auftrag',
    article: 'Art. 30 Abs. 2',
    appliesTo: GDPR_BLOCK_ROLES.ropaProcessor,
    calendarKey: 'gdprApplicable',
    summary:
      'Der Auftragsverarbeiter führt ein eigenes Verzeichnis mit den Angaben nach Art. 30 Abs. 2 lit. a bis d.',
    requirements: [
      req(
        'GDPR-P-ART30-01',
        'Art. 30 Abs. 2',
        'Verzeichnis der im Auftrag durchgeführten Verarbeitungen geführt',
        'processor-ropa-record',
        'Verzeichnis (Art. 30 Abs. 2)',
        'Verweis auf das geführte Auftragsverarbeiter-Verzeichnis',
      ),
    ],
  },
  {
    id: 'processorAssistance',
    title: 'Unterstützungspflichten gegenüber dem Verantwortlichen',
    article: 'Art. 28 Abs. 3 lit. e, f',
    appliesTo: GDPR_BLOCK_ROLES.processorAssistance,
    calendarKey: 'edpbControllerProcessor',
    summary:
      'Der Auftragsverarbeiter unterstützt bei Betroffenenanfragen sowie bei Sicherheit, Meldepflichten und Folgenabschätzung.',
    requirements: [
      req(
        'GDPR-P-ART28-06',
        'Art. 28 Abs. 3 lit. e',
        'Unterstützung bei der Beantwortung von Betroffenenanfragen sichergestellt',
        'processor-dsr-assistance',
        'Unterstützung Betroffenenrechte',
        'Schnittstellen und Reaktionszeiten',
      ),
      req(
        'GDPR-P-ART28-07',
        'Art. 28 Abs. 3 lit. f',
        'Unterstützung bei Art. 32 bis 36 (Sicherheit, Meldung, DSFA) sichergestellt',
        'processor-compliance-assistance',
        'Unterstützung Art. 32-36',
        'Zusagen zu Informationsbereitstellung und Fristen',
      ),
    ],
  },
  {
    id: 'processorBreachSupport',
    title: 'Meldung an den Verantwortlichen',
    article: 'Art. 33 Abs. 2',
    appliesTo: GDPR_BLOCK_ROLES.processorBreachSupport,
    calendarKey: 'edpbBreachNotification',
    summary:
      'Der Auftragsverarbeiter meldet dem Verantwortlichen jede Verletzung unverzüglich; eine eigene Behördenmeldung trifft ihn nicht.',
    requirements: [
      req(
        'GDPR-P-ART33-01',
        'Art. 33 Abs. 2',
        'Unverzügliche Meldung an den Verantwortlichen verfahrensmäßig sichergestellt',
        'processor-breach-notification',
        'Meldeweg zum Verantwortlichen',
        'Meldeweg, Ansprechpartner und Reaktionszeit',
      ),
    ],
  },
];

export const GDPR_OBLIGATIONS = Object.freeze(
  GDPR_OBLIGATIONS_RAW.map((block) =>
    Object.freeze({
      ...block,
      titleKey: `gdpr.obl.block.${block.id}.title`,
      summaryKey: `gdpr.obl.block.${block.id}.summary`,
      requirements: Object.freeze(
        block.requirements.map((requirement) => Object.freeze(requirement)),
      ),
    }),
  ),
);

function yesNoApplicability(value) {
  if (value === 'yes') return GDPR_OBLIGATION_APPLICABILITY.applicable;
  if (value === 'no') return GDPR_OBLIGATION_APPLICABILITY.notApplicable;
  return GDPR_OBLIGATION_APPLICABILITY.reviewRequired;
}

/**
 * Fact-based applicability of a role-relevant block.
 *
 * Not every role match is automatically an applicable obligation. Where the
 * questionnaire records a reliable yes/no fact, it is used here. When that fact
 * is missing or legally insufficient (e.g. the obligation to appoint a DPO),
 * the block stays visible as `review-required` instead of inventing an
 * obligation or an exemption.
 */
export function resolveGdprObligationApplicability(blockOrId, answers = {}) {
  const id = typeof blockOrId === 'string' ? blockOrId : blockOrId?.id;
  if (!id) return GDPR_OBLIGATION_APPLICABILITY.reviewRequired;
  if (!gdprApplies(answers)) return GDPR_OBLIGATION_APPLICABILITY.notApplicable;

  if (id === 'specialCategories') {
    if (answers['daten-1'] === 'yes' || answers['daten-2'] === 'yes') {
      return GDPR_OBLIGATION_APPLICABILITY.applicable;
    }
    if (answers['daten-1'] === 'no' && answers['daten-2'] === 'no') {
      return GDPR_OBLIGATION_APPLICABILITY.notApplicable;
    }
    return GDPR_OBLIGATION_APPLICABILITY.reviewRequired;
  }

  if (id === 'automatedDecisions') {
    const visible = visibleGdprAnswers(answers);
    if (visible['rechte-4'] === 'yes' || visible['rechte-4c'] === 'yes') {
      return GDPR_OBLIGATION_APPLICABILITY.applicable;
    }
    if (visible['rechte-4'] === 'no' && visible['rechte-4c'] === 'no') {
      return GDPR_OBLIGATION_APPLICABILITY.notApplicable;
    }
    return GDPR_OBLIGATION_APPLICABILITY.reviewRequired;
  }

  if (id === 'processorGovernance') return yesNoApplicability(answers['rolle-2']);
  if (id === 'transfers') return yesNoApplicability(answers['avv-2']);

  if (id === 'dpia') {
    // The verdict decides, so the obligation never contradicts it. A recommended DPIA is no listed
    // case: whether the duty applies remains to be examined (Art. 35(1)).
    const { status } = generateScoreBreakdown(answers || {}).dpia;
    if (status === 'required' || status === 'presumed-required') {
      return GDPR_OBLIGATION_APPLICABILITY.applicable;
    }
    if (status === 'not-required' || status === 'not-applicable') {
      return GDPR_OBLIGATION_APPLICABILITY.notApplicable;
    }
    return GDPR_OBLIGATION_APPLICABILITY.reviewRequired;
  }

  return GDPR_OBLIGATION_APPLICABILITY.applicable;
}

/**
 * Obligation blocks for a role.
 * @param {string} role - 'controller' | 'processor' | 'joint'
 * @returns {Array} matching obligation blocks
 */
export function obligationsForRole(role, answers = null, options = {}) {
  if (!role) return [];
  const includeNotApplicable = options.includeNotApplicable !== false;
  return GDPR_OBLIGATIONS.filter((entry) => {
    if (!entry.appliesTo.includes(role)) return false;
    if (!answers || includeNotApplicable) return true;
    return (
      resolveGdprObligationApplicability(entry, answers) !==
      GDPR_OBLIGATION_APPLICABILITY.notApplicable
    );
  });
}

/**
 * Role from the assessment answer. `unclear` deliberately yields '': an
 * undetermined role must not suggest a set of obligations.
 */
export function resolveGdprRole(answers = {}) {
  const role = answers['rolle-1'];
  return role === 'controller' || role === 'processor' || role === 'joint' ? role : '';
}

/** All requirements (flat), optionally filtered by role. */
export function listGdprRequirements(role = '', answers = null, options = {}) {
  const blocks = role ? obligationsForRole(role, answers, options) : GDPR_OBLIGATIONS;
  return blocks.flatMap((block) =>
    block.requirements.map((requirement) => ({
      ...requirement,
      obligationId: block.id,
      obligationTitle: block.title,
      obligationTitleKey: block.titleKey,
      obligationSummaryKey: block.summaryKey,
      calendarKey: block.calendarKey,
    })),
  );
}

/** Requirement by its control ID. */
export function getGdprRequirement(controlId) {
  return listGdprRequirements().find((entry) => entry.controlId === controlId) || null;
}

/** Persistence key of an attestation. The prefix separates it from the AI Act. */
export const GDPR_COMPLIANCE_KEY_PREFIX = 'gdpr__';

export function buildGdprComplianceKey(controlId) {
  const normalized = String(controlId || '').trim();
  return normalized ? `${GDPR_COMPLIANCE_KEY_PREFIX}${normalized}` : '';
}

export function readGdprControlIdFromKey(value) {
  return typeof value === 'string' && value.startsWith(GDPR_COMPLIANCE_KEY_PREFIX)
    ? value.slice(GDPR_COMPLIANCE_KEY_PREFIX.length)
    : '';
}
