/**
 * @file i18n/ui-v2/dsgvo-catalog.js
 * DE/EN texts for the GDPR obligations catalog of src/data/dsgvo/obligations.js that the app keeps in
 * German only (block summaries, evidence labels and placeholders). The DE values mirror the catalog;
 * the new interface reads these keys first, so both languages are complete.
 */
export default {
  de: {
    'v2.dsgvo.oblCat.block.lawfulness.summary':
      'Jede Verarbeitung braucht eine tragfähige Rechtsgrundlage nach Art. 6 Abs. 1 und muss den Grundsätzen des Art. 5 Abs. 1 genügen.',
    'v2.dsgvo.oblCat.block.specialCategories.summary':
      'Art.-9-Daten sind grundsätzlich untersagt; die Verarbeitung braucht einen Ausnahmetatbestand nach Art. 9 Abs. 2. Art.-10-Daten setzen behördliche Aufsicht oder eine mitgliedstaatliche Rechtsgrundlage voraus.',
    'v2.dsgvo.oblCat.block.transparency.summary':
      'Betroffene Personen sind bei Erhebung (Art. 13) bzw. bei Drittquellenerhebung (Art. 14) in präziser, transparenter und verständlicher Form zu informieren.',
    'v2.dsgvo.oblCat.block.dataSubjectRights.summary':
      'Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch müssen fristgerecht bearbeitbar sein.',
    'v2.dsgvo.oblCat.block.automatedDecisions.summary':
      'Ausschließlich automatisierte Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung sind nur unter Art. 22 Abs. 2 zulässig. Bei Vertrag und ausdrücklicher Einwilligung sind Garantien nach Abs. 3 nötig, bei einer Rechtsvorschrift muss diese selbst angemessene Maßnahmen enthalten (Abs. 2 lit. b). Nach EuGH C-634/21 kann bereits die Score-Erstellung durch Dritte eine solche Entscheidung sein.',
    'v2.dsgvo.oblCat.block.privacyByDesign.summary':
      'Geeignete technische und organisatorische Maßnahmen sind bereits bei der Festlegung der Mittel zu treffen; Voreinstellungen müssen datenschutzfreundlich sein.',
    'v2.dsgvo.oblCat.block.security.summary':
      'Technische und organisatorische Maßnahmen nach dem Stand der Technik, einschließlich Belastbarkeit, Wiederherstellbarkeit und regelmäßiger Wirksamkeitsprüfung. Diese Pflicht trifft Verantwortliche und Auftragsverarbeiter gleichermaßen.',
    'v2.dsgvo.oblCat.block.processorGovernance.summary':
      'Der Verantwortliche darf nur Auftragsverarbeiter einsetzen, die hinreichende Garantien bieten, und braucht einen Vertrag mit den Mindestinhalten des Art. 28 Abs. 3.',
    'v2.dsgvo.oblCat.block.jointControllerArrangement.summary':
      'Gemeinsam Verantwortliche legen in einer Vereinbarung transparent fest, wer welche Pflichten erfüllt; das Wesentliche ist den Betroffenen zur Verfügung zu stellen.',
    'v2.dsgvo.oblCat.block.transfers.summary':
      'Übermittlungen in Drittländer brauchen einen Angemessenheitsbeschluss, geeignete Garantien oder eine eng auszulegende Ausnahme nach Art. 49; bei Garantien ist eine Transfer-Folgenabschätzung durchzuführen.',
    'v2.dsgvo.oblCat.block.ropaController.summary':
      'Der Verantwortliche führt ein Verzeichnis mit den Pflichtangaben nach Art. 30 Abs. 1 lit. a bis g.',
    'v2.dsgvo.oblCat.block.dpia.summary':
      'Bei voraussichtlich hohem Risiko ist eine DSFA mit den Mindestinhalten des Art. 35 Abs. 7 durchzuführen und bei Risikoänderung zu überprüfen.',
    'v2.dsgvo.oblCat.block.breachNotification.summary':
      'Meldung an die Aufsichtsbehörde binnen 72 Stunden, Benachrichtigung der Betroffenen bei hohem Risiko, Dokumentation aller Verletzungen.',
    'v2.dsgvo.oblCat.block.dpo.summary':
      'Bei Vorliegen der Voraussetzungen des Art. 37 Abs. 1 ist ein DSB zu benennen, ordnungsgemäß einzubinden und zu veröffentlichen.',
    'v2.dsgvo.oblCat.block.accountability.summary':
      'Der Verantwortliche muss die Einhaltung der Grundsätze nachweisen können und geeignete Maßnahmen implementieren sowie überprüfen.',
    'v2.dsgvo.oblCat.block.processorInstructions.summary':
      'Der Auftragsverarbeiter verarbeitet ausschließlich auf dokumentierte Weisung und verpflichtet die zugriffsberechtigten Personen zur Vertraulichkeit.',
    'v2.dsgvo.oblCat.block.subProcessors.summary':
      'Unterauftragsverarbeiter nur mit Genehmigung des Verantwortlichen und mit gleichwertigen vertraglichen Pflichten.',
    'v2.dsgvo.oblCat.block.ropaProcessor.summary':
      'Der Auftragsverarbeiter führt ein eigenes Verzeichnis mit den Angaben nach Art. 30 Abs. 2 lit. a bis d.',
    'v2.dsgvo.oblCat.block.processorAssistance.summary':
      'Der Auftragsverarbeiter unterstützt bei Betroffenenanfragen sowie bei Sicherheit, Meldepflichten und Folgenabschätzung.',
    'v2.dsgvo.oblCat.block.processorBreachSupport.summary':
      'Der Auftragsverarbeiter meldet dem Verantwortlichen jede Verletzung unverzüglich; eine eigene Behördenmeldung trifft ihn nicht.',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-01.label': 'Dokumentation der Rechtsgrundlage',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-01.placeholder':
      'z. B. Vertrag, Einwilligung oder Interessenabwägung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-02.label': 'Interessenabwägung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-02.placeholder':
      'Zweck, Erforderlichkeit und Erwartung der Betroffenen',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-01.label': 'Zweckfestlegung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-01.placeholder':
      'Zweckbeschreibung je Verarbeitungstätigkeit',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-03.label': 'Vereinbarkeitsprüfung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-03.placeholder':
      'Prüfung nach den Kriterien des Art. 6 Abs. 4',
    'v2.dsgvo.oblCat.req.GDPR-C-ART09-01.label': 'Art.-9-Ausnahmetatbestand',
    'v2.dsgvo.oblCat.req.GDPR-C-ART09-01.placeholder':
      'z. B. Einwilligung (lit. a) oder Gesundheitsvorsorge (lit. h)',
    'v2.dsgvo.oblCat.req.GDPR-C-ART10-01.label': 'Grundlage der Art.-10-Verarbeitung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART10-01.placeholder':
      'Rechtsgrundlage oder Nachweis behördlicher Aufsicht',
    'v2.dsgvo.oblCat.req.GDPR-C-ART13-01.label': 'Datenschutzhinweise',
    'v2.dsgvo.oblCat.req.GDPR-C-ART13-01.placeholder':
      'Verweis auf veröffentlichte Fassung mit Stand',
    'v2.dsgvo.oblCat.req.GDPR-C-ART15-01.label': 'Betroffenenrechte-Prozess',
    'v2.dsgvo.oblCat.req.GDPR-C-ART15-01.placeholder':
      'Prozess mit Fristenüberwachung (1 Monat, Art. 12 Abs. 3)',
    'v2.dsgvo.oblCat.req.GDPR-C-ART19-01.label': 'Mitteilung und Übertragbarkeit',
    'v2.dsgvo.oblCat.req.GDPR-C-ART19-01.placeholder':
      'Nachweis der Empfängerbenachrichtigung und des Exportformats',
    'v2.dsgvo.oblCat.req.GDPR-C-ART21-01.label': 'Widerspruchsverfahren',
    'v2.dsgvo.oblCat.req.GDPR-C-ART21-01.placeholder': 'Prozess und Hinweistext',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-01.label': 'Art.-22-Zulässigkeit',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-01.placeholder':
      'Vertrag, Rechtsvorschrift oder ausdrückliche Einwilligung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-02.label': 'Art.-22-Garantien',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-02.placeholder':
      'Beschreibung der menschlichen Aufsicht und des Anfechtungswegs',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-01.label': 'Datenschutz durch Technikgestaltung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-01.placeholder':
      'Designentscheidungen und Zeitpunkt der Berücksichtigung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-02.label': 'Datenschutzfreundliche Voreinstellungen',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-02.placeholder': 'Voreinstellungen und deren Begründung',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-01.label': 'Technische und organisatorische Maßnahmen',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-01.placeholder': 'Allgemeine Beschreibung der Maßnahmen',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-02.label': 'Belastbarkeit und Wiederherstellung',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-02.placeholder': 'Wiederanlaufkonzept und Testnachweis',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-03.label': 'Wirksamkeitsprüfung',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-03.placeholder': 'Turnus, letzte Prüfung und Ergebnis',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-01.label': 'Auftragsverarbeiter-Prüfung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-01.placeholder': 'Auswahlkriterien und Prüfergebnis',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-02.label': 'Auftragsverarbeitungsvertrag',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-02.placeholder': 'Vertragsreferenz und Datum',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-01.label': 'Art.-26-Vereinbarung',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-01.placeholder': 'Vertragsreferenz und Aufgabenverteilung',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-02.label': 'Veröffentlichung des Wesentlichen',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-02.placeholder': 'Fundstelle der Veröffentlichung',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART44-01.label': 'Transferinstrument',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART44-01.placeholder':
      'Angemessenheitsbeschluss, Garantien oder Art.-49-Ausnahme',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-01.label': 'Transfer-Folgenabschätzung',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-01.placeholder':
      'Transfer-Folgenabschätzung mit Bewertung des Ziellandes',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-02.label': 'Ergänzende Maßnahmen',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-02.placeholder':
      'z. B. Verschlüsselung mit Schlüsselhoheit im EWR',
    'v2.dsgvo.oblCat.req.GDPR-C-ART30-01.label': 'Verzeichnis (Art. 30 Abs. 1)',
    'v2.dsgvo.oblCat.req.GDPR-C-ART30-01.placeholder': 'Verweis auf das geführte Verzeichnis',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-01.label': 'DSFA-Dokument',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-01.placeholder':
      'Verweis auf die durchgeführte Folgenabschätzung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-02.label': 'Betroffenenanhörung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-02.placeholder':
      'Form der Einholung oder begründeter Verzicht',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-03.label': 'DSFA-Überprüfung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-03.placeholder': 'Turnus und Auslöser der Überprüfung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART36-01.label': 'Vorherige Konsultation',
    'v2.dsgvo.oblCat.req.GDPR-C-ART36-01.placeholder':
      'Konsultationsvorgang oder begründete Entscheidung dagegen',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-01.label': 'Meldeprozess',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-01.placeholder':
      'Prozessbeschreibung mit Eskalationsweg und Fristensteuerung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-02.label': 'Verletzungsregister',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-02.placeholder':
      'Register mit Vorfällen, Bewertung und Maßnahmen',
    'v2.dsgvo.oblCat.req.GDPR-C-ART34-01.label': 'Betroffenenbenachrichtigung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART34-01.placeholder': 'Vorlage und Auslösekriterien',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART37-01.label': 'Benennung des Datenschutzbeauftragten',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART37-01.placeholder':
      'Benennung, Kontaktdaten und Meldung an die Aufsichtsbehörde',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART38-01.label': 'Einbindung des Datenschutzbeauftragten',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART38-01.placeholder':
      'Nachweis der Einbindung in datenschutzrelevante Vorhaben',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-02.label': 'Rechenschaftsnachweis',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-02.placeholder': 'Übersicht der Nachweise je Grundsatz',
    'v2.dsgvo.oblCat.req.GDPR-C-ART24-01.label': 'Maßnahmenüberprüfung',
    'v2.dsgvo.oblCat.req.GDPR-C-ART24-01.placeholder': 'Turnus und letzte Aktualisierung',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-01.label': 'Weisungsdokumentation',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-01.placeholder':
      'Vertragliche Weisungslage und Verfahren für Einzelweisungen',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-02.label': 'Vertraulichkeitsverpflichtung',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-02.placeholder':
      'Verpflichtungserklärungen oder gleichwertige Regelung',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-03.label': 'Prüfungsunterstützung',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-03.placeholder':
      'Auditkonzept, Zertifikate oder Prüfberichte',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-04.label': 'Genehmigungsverfahren',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-04.placeholder':
      'Liste und Genehmigungsstand der Unterauftragsverarbeiter',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-05.label': 'Weiterreichung der Pflichten',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-05.placeholder':
      'Vertragsreferenzen der Unterauftragsverhältnisse',
    'v2.dsgvo.oblCat.req.GDPR-P-ART30-01.label': 'Verzeichnis (Art. 30 Abs. 2)',
    'v2.dsgvo.oblCat.req.GDPR-P-ART30-01.placeholder':
      'Verweis auf das geführte Auftragsverarbeiter-Verzeichnis',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-06.label': 'Unterstützung Betroffenenrechte',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-06.placeholder': 'Schnittstellen und Reaktionszeiten',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-07.label': 'Unterstützung nach Art. 32 bis 36',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-07.placeholder':
      'Zusagen zu Informationsbereitstellung und Fristen',
    'v2.dsgvo.oblCat.req.GDPR-P-ART33-01.label': 'Meldeweg zum Verantwortlichen',
    'v2.dsgvo.oblCat.req.GDPR-P-ART33-01.placeholder':
      'Meldeweg, Ansprechpartner und Reaktionszeit',
  },
  en: {
    'v2.dsgvo.oblCat.block.lawfulness.summary':
      'Every processing operation needs a sound legal basis under Art. 6(1) and must comply with the principles of Art. 5(1).',
    'v2.dsgvo.oblCat.block.specialCategories.summary':
      'Art. 9 data may in principle not be processed; processing requires an exception under Art. 9(2). Art. 10 data require official authority or a legal basis under Member State law.',
    'v2.dsgvo.oblCat.block.transparency.summary':
      'Data subjects must be informed in a concise, transparent and intelligible form when data are collected (Art. 13) or obtained from other sources (Art. 14).',
    'v2.dsgvo.oblCat.block.dataSubjectRights.summary':
      'Access, rectification, erasure, restriction, data portability and objection must be handled within the time limits.',
    'v2.dsgvo.oblCat.block.automatedDecisions.summary':
      'Decisions based solely on automated processing with legal or similarly significant effects are permitted only under Art. 22(2). Contract and explicit consent require safeguards under Art. 22(3); a legal provision must itself lay down suitable measures (Art. 22(2)(b)). Under CJEU C-634/21, generating a score by a third party can already be such a decision.',
    'v2.dsgvo.oblCat.block.privacyByDesign.summary':
      'Appropriate technical and organizational measures must be taken when the means of processing are determined; default settings must be privacy-friendly.',
    'v2.dsgvo.oblCat.block.security.summary':
      'Technical and organizational measures in line with the state of the art, including resilience, recoverability and regular effectiveness reviews. This obligation applies equally to controllers and processors.',
    'v2.dsgvo.oblCat.block.processorGovernance.summary':
      'The controller may only use processors that provide sufficient guarantees and needs a contract with the minimum content of Art. 28(3).',
    'v2.dsgvo.oblCat.block.jointControllerArrangement.summary':
      'Joint controllers set out in a transparent arrangement who fulfills which obligations; the essence of the arrangement must be made available to data subjects.',
    'v2.dsgvo.oblCat.block.transfers.summary':
      'Transfers to third countries require an adequacy decision, appropriate safeguards or a narrowly interpreted derogation under Art. 49; where safeguards are used, a transfer impact assessment must be carried out.',
    'v2.dsgvo.oblCat.block.ropaController.summary':
      'The controller keeps a record with the mandatory details under Art. 30(1)(a) to (g).',
    'v2.dsgvo.oblCat.block.dpia.summary':
      'Where a high risk is likely, a DPIA with the minimum content of Art. 35(7) must be carried out and reviewed when the risk changes.',
    'v2.dsgvo.oblCat.block.breachNotification.summary':
      'Notification to the supervisory authority within 72 hours, communication to data subjects in case of high risk, documentation of all breaches.',
    'v2.dsgvo.oblCat.block.dpo.summary':
      'Where the conditions of Art. 37(1) are met, a data protection officer must be designated, properly involved and published.',
    'v2.dsgvo.oblCat.block.accountability.summary':
      'The controller must be able to demonstrate compliance with the principles and must implement and review appropriate measures.',
    'v2.dsgvo.oblCat.block.processorInstructions.summary':
      'The processor processes data only on documented instructions and commits the authorized persons to confidentiality.',
    'v2.dsgvo.oblCat.block.subProcessors.summary':
      "Sub-processors only with the controller's authorization and with equivalent contractual obligations.",
    'v2.dsgvo.oblCat.block.ropaProcessor.summary':
      'The processor keeps its own record with the details under Art. 30(2)(a) to (d).',
    'v2.dsgvo.oblCat.block.processorAssistance.summary':
      'The processor assists with data subject requests as well as with security, notification duties and impact assessments.',
    'v2.dsgvo.oblCat.block.processorBreachSupport.summary':
      'The processor notifies the controller of every breach without undue delay; it has no notification duty of its own toward the authority.',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-01.label': 'Documentation of the legal basis',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-01.placeholder':
      'For example contract, consent or balancing of interests',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-02.label': 'Balancing of interests',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-02.placeholder':
      'Purpose, necessity and data subject expectations',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-01.label': 'Purpose specification',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-01.placeholder':
      'Description of the purpose for each processing activity',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-03.label': 'Compatibility assessment',
    'v2.dsgvo.oblCat.req.GDPR-C-ART06-03.placeholder':
      'Assessment against the criteria of Art. 6(4)',
    'v2.dsgvo.oblCat.req.GDPR-C-ART09-01.label': 'Art. 9 exception',
    'v2.dsgvo.oblCat.req.GDPR-C-ART09-01.placeholder':
      'For example consent (point a) or health care (point h)',
    'v2.dsgvo.oblCat.req.GDPR-C-ART10-01.label': 'Basis for Art. 10 processing',
    'v2.dsgvo.oblCat.req.GDPR-C-ART10-01.placeholder':
      'Legal basis or evidence of official authority',
    'v2.dsgvo.oblCat.req.GDPR-C-ART13-01.label': 'Privacy notice',
    'v2.dsgvo.oblCat.req.GDPR-C-ART13-01.placeholder':
      'Reference to the published version with its date',
    'v2.dsgvo.oblCat.req.GDPR-C-ART15-01.label': 'Data subject rights process',
    'v2.dsgvo.oblCat.req.GDPR-C-ART15-01.placeholder':
      'Process with deadline tracking (one month, Art. 12(3))',
    'v2.dsgvo.oblCat.req.GDPR-C-ART19-01.label': 'Notification and portability',
    'v2.dsgvo.oblCat.req.GDPR-C-ART19-01.placeholder':
      'Evidence of recipient notification and of the export format',
    'v2.dsgvo.oblCat.req.GDPR-C-ART21-01.label': 'Objection procedure',
    'v2.dsgvo.oblCat.req.GDPR-C-ART21-01.placeholder': 'Process and notice text',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-01.label': 'Art. 22 permissibility',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-01.placeholder':
      'Contract, legal provision or explicit consent',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-02.label': 'Art. 22 safeguards',
    'v2.dsgvo.oblCat.req.GDPR-C-ART22-02.placeholder':
      'Human oversight and the way to contest a decision',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-01.label': 'Privacy by design',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-01.placeholder':
      'Design decisions and when they were taken into account',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-02.label': 'Privacy by default',
    'v2.dsgvo.oblCat.req.GDPR-C-ART25-02.placeholder': 'Default settings and their justification',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-01.label':
      'Description of technical and organizational measures',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-01.placeholder': 'General description of the measures',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-02.label': 'Resilience and recovery',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-02.placeholder': 'Recovery plan and test evidence',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-03.label': 'Effectiveness review',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART32-03.placeholder': 'Interval, last review and result',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-01.label': 'Processor review',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-01.placeholder': 'Selection criteria and review result',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-02.label': 'Data processing agreement',
    'v2.dsgvo.oblCat.req.GDPR-C-ART28-02.placeholder': 'Contract reference and date',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-01.label': 'Art. 26 arrangement',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-01.placeholder': 'Contract reference and allocation of tasks',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-02.label': 'Publication of the essence',
    'v2.dsgvo.oblCat.req.GDPR-J-ART26-02.placeholder': 'Where the essence is published',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART44-01.label': 'Transfer instrument',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART44-01.placeholder':
      'Adequacy decision, safeguards or Art. 49 derogation',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-01.label': 'Transfer impact assessment',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-01.placeholder':
      'Transfer impact assessment of the destination country',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-02.label': 'Supplementary measures',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART46-02.placeholder':
      'For example encryption with keys held in the EEA',
    'v2.dsgvo.oblCat.req.GDPR-C-ART30-01.label': 'Record (Art. 30(1))',
    'v2.dsgvo.oblCat.req.GDPR-C-ART30-01.placeholder': 'Reference to the maintained record',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-01.label': 'DPIA document',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-01.placeholder':
      'Reference to the completed impact assessment',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-02.label': 'Consultation of data subjects',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-02.placeholder':
      'How views were sought, or the justified decision not to',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-03.label': 'DPIA review',
    'v2.dsgvo.oblCat.req.GDPR-C-ART35-03.placeholder': 'Review interval and triggers',
    'v2.dsgvo.oblCat.req.GDPR-C-ART36-01.label': 'Prior consultation',
    'v2.dsgvo.oblCat.req.GDPR-C-ART36-01.placeholder':
      'Consultation record or the justified decision against it',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-01.label': 'Notification process',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-01.placeholder':
      'Process description with escalation path and deadline control',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-02.label': 'Breach register',
    'v2.dsgvo.oblCat.req.GDPR-C-ART33-02.placeholder':
      'Register of incidents, assessment and measures',
    'v2.dsgvo.oblCat.req.GDPR-C-ART34-01.label': 'Communication to data subjects',
    'v2.dsgvo.oblCat.req.GDPR-C-ART34-01.placeholder': 'Template and trigger criteria',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART37-01.label': 'Designation of the data protection officer',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART37-01.placeholder':
      'Designation, contact details, notice to the authority',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART38-01.label': 'Involvement of the data protection officer',
    'v2.dsgvo.oblCat.req.GDPR-CP-ART38-01.placeholder':
      'Evidence of involvement in relevant projects',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-02.label': 'Accountability evidence',
    'v2.dsgvo.oblCat.req.GDPR-C-ART05-02.placeholder':
      'Overview of the evidence for each principle',
    'v2.dsgvo.oblCat.req.GDPR-C-ART24-01.label': 'Review of measures',
    'v2.dsgvo.oblCat.req.GDPR-C-ART24-01.placeholder': 'Interval and last update',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-01.label': 'Documentation of instructions',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-01.placeholder':
      'Instructions in the contract and for individual cases',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-02.label': 'Confidentiality commitment',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-02.placeholder':
      'Confidentiality undertakings or an equivalent arrangement',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-03.label': 'Audit support',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-03.placeholder':
      'Audit concept, certificates or audit reports',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-04.label': 'Authorization procedure',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-04.placeholder':
      'List of sub-processors and their authorization status',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-05.label': 'Flow-down of obligations',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-05.placeholder':
      'Contract references of the sub-processing arrangements',
    'v2.dsgvo.oblCat.req.GDPR-P-ART30-01.label': 'Record (Art. 30(2))',
    'v2.dsgvo.oblCat.req.GDPR-P-ART30-01.placeholder':
      'Reference to the maintained processor record',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-06.label': 'Support for data subject rights',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-06.placeholder': 'Interfaces and response times',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-07.label': 'Support for Art. 32 to 36',
    'v2.dsgvo.oblCat.req.GDPR-P-ART28-07.placeholder':
      'Commitments on providing information and on time limits',
    'v2.dsgvo.oblCat.req.GDPR-P-ART33-01.label': 'Reporting line to the controller',
    'v2.dsgvo.oblCat.req.GDPR-P-ART33-01.placeholder':
      'Reporting line, contact person and response time',
  },
};
