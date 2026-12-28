/**
 * @file i18n/ui-v2/kivo.js
 * DE/EN texts of the new interface, area "kivo" (src/ui-v2/). Merged into UI_V2_MESSAGES by
 * src/i18n/ui-v2.js; parity and placeholders are checked by scripts/verify-i18n-completeness.mjs.
 * Keys: v2.kivo.<topic>.<name>. Module names: DE KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
 * EN AI Risk Check, EU AI Act Check, GDPR Check (src/ui-v2/lib/module-names.js).
 */
export default {
  de: {
    // Common
    'v2.kivo.common.percent': '{n} %',
    'v2.kivo.common.answers.one': '1 Antwort',
    'v2.kivo.common.answers.other': '{n} Antworten',
    'v2.kivo.common.classification': 'Einstufung',
    'v2.kivo.common.resultObligations': 'Ergebnis & Pflichten',
    'v2.kivo.common.startClassification': 'Einstufung starten',
    'v2.kivo.common.continueClassification': 'Einstufung fortsetzen',
    'v2.kivo.common.notApplicable': 'nicht einschlägig',
    'v2.kivo.common.none': 'Keine',
    'v2.kivo.common.roles': 'Rollen',
    'v2.kivo.common.highRisk': 'Hochrisiko',
    'v2.kivo.common.gpai': 'KI-Modell mit allgemeinem Verwendungszweck',
    'v2.kivo.common.appliesToYou': 'gilt für Sie',
    'v2.kivo.common.multiChoice': 'Mehrfachauswahl',
    'v2.kivo.common.singleChoice': 'Einfachauswahl',
    'v2.kivo.common.result': 'Ergebnis',

    // Legal references of the risk classes (display overlay)
    'v2.kivo.riskRef.prohibited': 'Art. 5 EU-KI-VO',
    'v2.kivo.riskRef.high': 'Art. 6 EU-KI-VO',
    'v2.kivo.riskRef.limited': 'Art. 50 EU-KI-VO',
    'v2.kivo.riskRef.manufacturerOnly': 'Erwägungsgrund 87 / Art. 25 EU-KI-VO',
    'v2.kivo.riskRef.authorisedRepresentative': 'Art. 22 / Art. 54 EU-KI-VO',
    'v2.kivo.riskRef.outOfScope': 'Art. 2 EU-KI-VO',
    'v2.kivo.riskRef.excluded': 'Art. 2 EU-KI-VO',
    'v2.kivo.riskRef.minimal': 'EU-KI-VO',
    'v2.kivo.riskRef.gpaiModel': 'Art. 53 EU-KI-VO',
    'v2.kivo.riskRef.gpaiModelSystemicRisk': 'Art. 51 / Art. 55 EU-KI-VO',
    'v2.kivo.riskRef.classified': 'VO (EU) 2024/1689',

    // Decision-path labels without a translation key of their own (display overlay)
    // Answer wording: E4 "none" is a definite answer; the content-pack label also says
    // "noch nicht bestimmt". Interface and its exports name it as what it is.
    'v2.kivo.answerLabel.E4.none': 'Keine davon festgestellt',
    'v2.kivo.pathStep.E4': 'Organisation & Regulierungskontext',
    'v2.kivo.pathStep.HR2R': 'Verhältnis zum regulierten Produkt',
    'v2.kivo.pathStep.HR7': 'Zweckbestimmte Sicherheitsfunktion',
    'v2.kivo.pathStep.HR8': 'Folge eines Ausfalls',
    'v2.kivo.pathStep.R2A': 'Einsatz besonderer Datenkategorien',
    'v2.kivo.pathStep.R2B': 'Art.-4a-Rolle und -Umfang',
    'v2.kivo.pathStep.R2C': 'Erforderlichkeit und Alternativen',
    'v2.kivo.pathStep.R2D': 'Art.-4a-Schutzmaßnahmen',
    'v2.kivo.pathStep.R3A': 'Intime und Missbrauchsdarstellungen: Material',
    'v2.kivo.pathStep.R3B': 'Intime und Missbrauchsdarstellungen: Akteur und Auslöser',
    'v2.kivo.pathStep.R3C': 'Intime und Missbrauchsdarstellungen: Schutzmaßnahmen',
    'v2.kivo.pathStep.R3D': 'Intime und Missbrauchsdarstellungen: Ausnahmen',
    // Release labels with internal terms or abbreviations, and R4A without any label
    'v2.kivo.pathStep.A0': 'Prüfung KI-System',
    'v2.kivo.pathStep.R1': 'Systemisches Risiko des KI-Modells',
    'v2.kivo.pathStep.R4A': 'Inverkehrbringen vor dem 2.\u00a0August\u00a02026',
    'v2.kivo.section.gate': 'Prüfung KI-System',
    // Question titles: the three high-risk category questions name their annex
    'v2.kivo.qTitle.HR1':
      'Fällt Ihr KI-System unter eine der Hochrisiko-Kategorien nach Anhang\u00a0I Abschnitt\u00a0B?',
    'v2.kivo.qTitle.HR2':
      'Fällt Ihr KI-System unter eine der Hochrisiko-Kategorien nach Anhang\u00a0I Abschnitt\u00a0A?',
    'v2.kivo.qTitle.HR4':
      'Fällt Ihr KI-System unter eine der Hochrisiko-Kategorien nach Anhang\u00a0III?',
    'v2.kivo.qTitle.E4':
      'Welche Angaben zu Ihrer Organisation und zum Regulierungsrahmen treffen zu?',
    'v2.kivo.qTitle.R4D':
      'Ist die behauptete Offensichtlichkeit durch konkrete, dokumentierte Belege zur Benutzeroberfläche und zum Nutzungskontext gestützt?',
    'v2.kivo.qTitle.R5': 'Welcher Auslöser nach Art.\u00a027 trifft auf Ihren Einsatz zu?',

    // Legal notice, legal status
    'v2.kivo.legal.readFullText': 'Volltext lesen',
    'v2.kivo.legalStatus.title': 'Rechtsstand und Provenienz',
    'v2.kivo.legalStatus.basis': 'Grundlage',
    'v2.kivo.legalStatus.basisValue': 'VO (EU) 2024/1689 i. d. F. VO (EU) 2026/1744',
    'v2.kivo.legalStatus.operativeLayer': 'Operative Rechtsebene',
    'v2.kivo.legalStatus.legalStatus': 'Rechtsstatus',
    'v2.kivo.legalStatus.bindingLevel': 'Bindungsniveau',
    'v2.kivo.legalStatus.ojPublication': 'Amtsblatt',
    'v2.kivo.legalStatus.entryIntoForce': 'Inkrafttreten',
    'v2.kivo.legalStatus.reviewDate': 'Prüfstichtag',
    'v2.kivo.legalStatus.sourcesVerified': 'Quellen geprüft',
    'v2.kivo.legalStatus.assessmentAsOf': 'Bewertung erstellt (Stichtag)',
    'v2.kivo.legalStatus.contentVersion': 'Stand der Prüfinhalte',
    'v2.kivo.legalStatus.approvalStatus': 'Freigabestatus',
    'v2.kivo.legalStatus.sources': 'Ausgewertete Rechtsquellen',
    'v2.kivo.legalStatus.sourcesCount.one': '{n} Quelle',
    'v2.kivo.legalStatus.sourcesCount.other': '{n} Quellen',
    'v2.kivo.legalStatus.note':
      'Die Rechtsebene wird automatisch ermittelt. Sie bestimmt, welche Antwortoptionen, Tatbestände und Fristen gelten. Dieselben Angaben stehen im PDF-Bericht in Anhang A.',
    'v2.kivo.legalStatus.noteXlsx':
      'Die Rechtsebene wird automatisch ermittelt. Sie bestimmt, welche Antwortoptionen, Tatbestände und Fristen gelten. Dieselben Angaben stehen im PDF-Bericht in Anhang A und in der Excel-Datei im Blatt „Rechtsstand“.',
    'v2.kivo.legalStatus.chip': 'Rechtsstand geprüft am {date}, {layer}',
    'v2.kivo.legalStatus.chipRange':
      'Rechtsstand: älteste Prüfung vom {oldest}, zuletzt geprüft am {newest}, {layer}',
    'v2.kivo.legalStatus.range': 'älteste Prüfung vom {oldest}, zuletzt geprüft am {newest}',

    // System chip
    'v2.kivo.system.fill': 'Systeminfo ausfüllen',
    'v2.kivo.system.assessed': 'Bewertet wird',
    'v2.kivo.system.readOnly': 'Systembeschreibung aus der Systeminfo, hier nur lesbar',
    'v2.kivo.system.edit': 'In Systeminfo bearbeiten',

    // Status codes of the legal source registry
    'v2.kivo.code.inForce': 'in Kraft',
    'v2.kivo.code.adoptedFuture': 'beschlossen, künftig anwendbar',
    'v2.kivo.code.currentLaw': 'geltendes Recht',
    'v2.kivo.code.bindingCurrentLaw': 'verbindlich, geltendes Recht',
    'v2.kivo.code.bindingAmendingLaw': 'verbindlich, Änderungsverordnung',
    'v2.kivo.code.bindingPrimaryLaw': 'verbindlich, Primärrecht',
    'v2.kivo.code.bindingCourtInterpretation': 'verbindliche gerichtliche Auslegung',
    'v2.kivo.code.authoritativeGuidance': 'maßgebliche Leitlinie',
    'v2.kivo.code.informationalOfficial': 'amtliche Information',
    'v2.kivo.code.voluntaryNonConclusive': 'freiwillig, nicht abschließend',
    'v2.kivo.code.draftReviewOnly': 'Entwurf, nur zur Prüfung',
    'v2.kivo.code.approvedForRelease': 'für die Auslieferung freigegeben',
    'v2.kivo.code.notApprovedForRelease':
      'nur Labor, nicht für die Auslieferung freigegeben',
    'v2.kivo.code.adoptedPendingOj': 'beschlossen, Veröffentlichung im Amtsblatt ausstehend',
    'v2.kivo.code.publishedPendingEntryIntoForce':
      'im Amtsblatt veröffentlicht, noch nicht in Kraft',
    'v2.kivo.code.approvedByExternalManifest': 'freigegeben',
    'v2.kivo.code.requiresReleaseApproval': 'Freigabe ausstehend',
    'v2.kivo.code.approvalBlocked': 'Freigabe ausstehend',
    'v2.kivo.code.legalSourceReviewRequired': 'Prüfung der Rechtsquellen erforderlich',
    'v2.kivo.code.none': 'keine Angabe',
    'v2.kivo.code.other': 'sonstiger Status',

    // Class badge, roles, path, deadlines
    'v2.kivo.class.provisionalTitle': 'Vorläufig: kann sich mit den offenen Fragen noch ändern',
    'v2.kivo.class.provisional': 'Vorläufig: {label}',
    'v2.kivo.roles.fromRoleQuestion': 'Rollenfrage',
    'v2.kivo.roles.fromArt25Switch': 'Art.-25-Wechsel',
    'v2.kivo.roles.fromArt25Provisional': 'Art. 25 (vorläufig)',
    'v2.kivo.roles.fromLaterQuestions': 'weitere Rolle aus späteren Fragen',
    'v2.kivo.roles.source': 'Quelle: {source}',
    'v2.kivo.roles.primary': ', primär',
    'v2.kivo.path.changeAnswer': 'Diese Antwort ändern (spätere Antworten werden neu berechnet)',
    'v2.kivo.deadline.detailsAria': 'Fristdetails: {details}',
    'v2.kivo.footer.aria': 'Modulwechsel',
    'v2.kivo.footer.backComparison': 'Zurück zum Vergleich',
    'v2.kivo.footer.toDsgvo': 'Weiter zum DSGVO-Check',
    'v2.kivo.system.appId': 'Interne Anwendungskennung',
    'v2.kivo.system.grcRefId': 'Referenz im Werkzeug für Governance, Risiko und Compliance',
    'v2.kivo.ein.phaseCount.one': '{answered} von {total} Frage beantwortet',
    'v2.kivo.ein.phaseCount.other': '{answered} von {total} Fragen beantwortet',
    'v2.kivo.ein.phaseSkipped': '{answered} beantwortet, {skipped} nicht gestellt',
    'v2.kivo.ein.phaseOpen': 'offen',
    'v2.kivo.kpi.noneOpen': 'Keine offenen Anforderungen',
    'v2.kivo.dsfa.status.required': 'erforderlich',
    'v2.kivo.dsfa.status.inPlace': 'vorhanden',
    'v2.kivo.dsfa.status.presumedRequired': 'in der Regel erforderlich',
    'v2.kivo.dsfa.status.recommended': 'empfohlen',
    'v2.kivo.dsfa.status.reviewRequired': 'Prüfung offen',
    'v2.kivo.dsfa.status.notRequired': 'kein Pflichttatbestand',

    // Reference catalog
    'v2.kivo.ref.intro':
      'Diese Texte erzeugt die Einstufung je nach Antworten. Im Ergebnis erscheinen nur die, die für Ihr Assessment zutreffen.',
    'v2.kivo.ref.statusNotes': 'Status-Hinweise',

    // Navigation, tile, search, checkpoints (index.js)
    'v2.kivo.nav.reviewImport': 'Import prüfen',
    'v2.kivo.nav.reviewResult': 'Einstufung prüfen',
    'v2.kivo.nav.notStarted': 'Noch nicht begonnen',
    'v2.kivo.nav.answersInSection.one': '1 Antwort, {section}',
    'v2.kivo.nav.answersInSection.other': '{n} Antworten, {section}',
    'v2.kivo.nav.classifiedOpen.one': '{label}, 1 Angabe offen',
    'v2.kivo.nav.classifiedOpen.other': '{label}, {n} Angaben offen',
    'v2.kivo.nav.afterClassification': 'Nach der Einstufung',
    'v2.kivo.nav.noObligations': 'Keine Pflichten',
    'v2.kivo.nav.noOperativeItems': 'keine jetzt anwendbaren Anforderungen',
    'v2.kivo.nav.groupsMet.one': '1 Gruppe, erfüllt',
    'v2.kivo.nav.groupsMet.other': '{n} Gruppen, erfüllt',
    'v2.kivo.nav.pctOpen': '{pct} %, {n} offen',
    'v2.kivo.nav.titleClassification': 'EU-KI-VO-Check: Einstufung',
    'v2.kivo.nav.titleResult': 'EU-KI-VO-Check: Ergebnis & Pflichten',
    'v2.kivo.checkpoint.label': 'EU-KI-VO-Pflichten',
    'v2.kivo.checkpoint.preparation': 'künftig anwendbar',
    'v2.kivo.checkpoint.operative': 'jetzt anwendbar',
    'v2.kivo.search.kindQuestion': 'Frage',
    'v2.kivo.search.kindObligation': 'Pflicht',
    'v2.kivo.search.kindArticle': 'Artikel',
    'v2.kivo.search.obligationSub': 'EU-KI-VO, {article}',
    'v2.kivo.search.obligationSubMine': 'EU-KI-VO, {article}, gilt für Sie',
    'v2.kivo.search.articleSub': 'EU-KI-VO, Normtext {ref}',
    'v2.kivo.tile.classified': 'eingestuft',
    'v2.kivo.tile.classifiedOpen.one': 'eingestuft, 1 Angabe offen',
    'v2.kivo.tile.classifiedOpen.other': 'eingestuft, {n} Angaben offen',
    'v2.kivo.next.openFactsText.one':
      'Eine Angabe der Einstufung ist noch nicht bestimmt. Klären Sie sie, damit das Ergebnis belastbar ist.',
    'v2.kivo.next.openFactsText.other':
      '{n} Angaben der Einstufung sind noch nicht bestimmt. Klären Sie sie, damit das Ergebnis belastbar ist.',
    'v2.kivo.next.openFactsLabel': 'Offene Angaben klären',
    // Annex IV dialog of the Export-Center
    'v2.kivo.annex.checking': 'Passende Formate werden ermittelt.',
    'v2.kivo.annex.notApplicable': 'Nicht einschlägig: {reason}',
    'v2.kivo.annex.reason.notHighRisk':
      'Gilt nur für Hochrisiko-Systeme, dieses System ist nicht als hochriskant eingestuft.',
    'v2.kivo.annex.reason.prohibited': 'Für eine verbotene Praxis gibt es dieses Dokument nicht.',
    'v2.kivo.annex.reason.providerOnly':
      'Gilt für Anbieter, die Bewertung ist einer anderen Rolle zugeordnet.',
    'v2.kivo.annex.reason.deployerOnly':
      'Gilt für Betreiber, die Bewertung ist einer anderen Rolle zugeordnet.',
    'v2.kivo.annex.reason.sectionB':
      'Gilt nicht für Systeme, die nur nach Anhang I Abschnitt B hochriskant sind, maßgeblich ist das Fachrecht.',
    'v2.kivo.annex.reason.other': 'Passt nicht zur aktuellen Einstufung oder Rolle.',
    'v2.kivo.tile.running.one': 'Einstufung läuft (1 Antwort)',
    'v2.kivo.tile.running.other': 'Einstufung läuft ({n} Antworten)',
    'v2.kivo.tile.notClassified': 'Noch nicht eingestuft',
    'v2.kivo.tile.summary': '{groups}, {open}, {pct} % erfüllt',
    'v2.kivo.tile.groups.one': '1 Pflichtgruppe',
    'v2.kivo.tile.groups.other': '{n} Pflichtgruppen',
    'v2.kivo.tile.nextDeadline': 'Nächste Frist: {title}, {label}',
    'v2.kivo.tile.appliesSince': '{title}: gilt seit {label}',
    'v2.kivo.next.reviewImportText': 'Importierte EU-KI-VO-Einstufung prüfen und neu bestätigen',
    'v2.kivo.next.reviewResultText':
      'Ein Verbot gilt inzwischen. Das Ergebnis der EU-KI-VO-Einstufung wurde neu berechnet und muss bestätigt werden.',
    'v2.kivo.next.ruleChangeText': 'Geändertes Ergebnis der EU-KI-VO-Einstufung prüfen und bestätigen',
    'v2.kivo.next.reviewImportLabel': 'Klassifikation prüfen',
    'v2.kivo.next.startText': 'EU-KI-VO-Einstufung beginnen',
    'v2.kivo.next.continueText': 'EU-KI-VO-Fragebaum fortsetzen',
    'v2.kivo.next.overdueText': 'Pflicht „{title}“: Frist gilt bereits, Erfüllung offen',
    'v2.kivo.next.overdueLabel': 'Offene Pflicht bearbeiten',
    'v2.kivo.next.reattestText.one': '{n} EU-KI-VO-Anforderung erneut bestätigen',
    'v2.kivo.next.reattestText.other': '{n} EU-KI-VO-Anforderungen erneut bestätigen',
    'v2.kivo.next.reattestLabel': 'Neu bestätigen',
    'v2.kivo.next.itemText': 'Nächste EU-KI-VO-Anforderung: {text}',
    'v2.kivo.next.itemLabel': 'Pflichten bearbeiten',
    'v2.kivo.next.noObligationsText':
      'Für diese Einstufung bestehen keine Pflichten aus der KI-Verordnung.',
    'v2.kivo.next.noOpenText':
      'Alle Anforderungen des EU-KI-VO-Checks sind erledigt.',
    'v2.kivo.next.noOperativeText':
      'Derzeit gilt keine Anforderung des EU-KI-VO-Checks.',

    // Exports (exports.js)
    'v2.kivo.export.actionFailed': 'Die Aktion konnte nicht ausgeführt werden.',
    'v2.kivo.export.pdfNote':
      'Inhalt: Deckblatt mit Risikoklasse, Rolle und Kennzahlen (operative, vorbereitende und freiwillige Punkte), Systembeschreibung, Einstufung, Entscheidungspfad, Pflichtenprüfung mit Nachweisen, Grundrechte-Folgenabschätzung mit Bezug zur DSFA, DORA und in Anhang A die Herkunft der Inhalte.',
    'v2.kivo.export.pdfNoteMeasures':
      'Inhalt: Deckblatt mit Risikoklasse, Rolle und Kennzahlen (operative, vorbereitende und freiwillige Punkte), Systembeschreibung, Einstufung, Entscheidungspfad, Pflichtenprüfung mit Nachweisen, Maßnahmen, Grundrechte-Folgenabschätzung mit Bezug zur DSFA, DORA und in Anhang A die Herkunft der Inhalte.',
    'v2.kivo.export.pdfDe': 'PDF herunterladen (DE)',
    'v2.kivo.export.pdfEn': 'PDF herunterladen (EN)',
    'v2.kivo.export.xlsxNote':
      'Blätter: Übersicht, Benutzereingaben, Entscheidungspfad, Obligationen, Anforderungen (Control-ID, Attestierung, Rechtsebene, Nachweis), Control-Historie, Provenienz, Measure Scope/Register, FRIA, DORA, Rohzustand.',
    'v2.kivo.export.jsonNote':
      'Schema eu-ai-act-state/v1: Antworten, Pfad, Ergebnis, Häkchen, Attestierungen, Nachweise, FRIA, Provenienz, Maßnahmenblock.',
    'v2.kivo.export.importNote':
      '.json, höchstens 32 MB, Schema-Prüfung, Ersetzen-Dialog. Abweichungen erscheinen als Banner „Klassifikation muss geprüft werden“.',
    'v2.kivo.export.flowchartNote':
      'Bild des Entscheidungspfads als SVG oder PNG.',
    'v2.kivo.export.importNotJson': 'Bitte wählen Sie eine .json-Datei aus.',
    'v2.kivo.export.importTooLarge': 'Die Datei ist größer als das unterstützte Maximum von 32 MB.',
    'v2.kivo.export.importInvalidJson': 'Die Datei enthält kein gültiges JSON.',
    'v2.kivo.export.importNoStatus': 'Die Datei enthält keinen EU-KI-VO-Status.',
    'v2.kivo.export.importRestorePoint':
      'Der aktuelle Stand bleibt erhalten, solange dieser Browsertab geöffnet ist. Unter „Exporte & Berichte“ holen Sie ihn bei „Statusdatei einlesen“ mit „Stand vor dem Import wiederherstellen“ zurück.',
    'v2.kivo.export.restoreBefore': 'Stand vor dem Import wiederherstellen',
    'v2.kivo.export.restoreBeforeText':
      'Der EU-KI-VO-Check dieses Assessments wird durch den Stand vor dem Import vom {date} ersetzt. Eingaben, die Sie seit dem Import im EU-KI-VO-Check gemacht haben, gehen verloren.',
    'v2.kivo.export.restoreBeforeConfirm': 'Wiederherstellen',
    'v2.kivo.export.restoreBeforeDone': 'Der Stand vor dem Import ist wiederhergestellt.',

    // Classification view (einstufung.js)
    'v2.kivo.ein.eyebrow': 'EU-KI-VO-Check nach VO (EU) 2024/1689',
    'v2.kivo.ein.intro':
      'Beantworten Sie den Fragebaum. Rechts sehen Sie nach jeder Antwort, wie sich Klasse, Rollen, Hinweise und Pflichten verändern.',
    'v2.kivo.ein.quarantined.one':
      'Eine Antwort wurde nicht übernommen (ausgeblendet, ungültig oder unpassend) und protokolliert.',
    'v2.kivo.ein.quarantined.other':
      '{n} Antworten wurden nicht übernommen (ausgeblendet, ungültig oder unpassend) und protokolliert.',
    'v2.kivo.ein.phasesAria': 'Phasen des Fragebaums',
    'v2.kivo.ein.openResult': 'Ergebnis öffnen',
    'v2.kivo.ein.reopenPhaseTitle':
      'Phase öffnen: Ihre Antworten bleiben vorausgewählt; spätere Antworten werden nach „Weiter“ wieder übernommen, soweit die Fragen weiter gelten.',
    'v2.kivo.ein.clearsOthers': 'hebt andere auf',
    'v2.kivo.ein.hr5YesSelected':
      'Auswahl „Erhebliches Risiko oder Profiling besteht“: Weiter ist frei, die Ausnahme greift nicht.',
    'v2.kivo.ein.hr5ListAria': 'Stand der Ausnahme-Voraussetzungen',
    'v2.kivo.ein.hr5NoSignificantRisk': 'kein erhebliches Risiko',
    'v2.kivo.ein.hr5NoProfiling': 'kein Profiling',
    'v2.kivo.ein.hr5Documented': 'Bewertung dokumentiert',
    'v2.kivo.ein.revisitTitle': 'Sie prüfen eine frühere Antwort.',
    'v2.kivo.ein.prohibitionStarted':
      'Seit Ihrer Einstufung gelten Verbote, die nach Ihren Antworten erfüllt sind. Das Ergebnis wurde neu berechnet. Prüfen und bestätigen Sie die Antworten, bevor Sie sich darauf verlassen.',
    'v2.kivo.ein.revisitText.one':
      'Eine spätere Antwort bleibt erhalten. Nach „Weiter“ wird sie wieder übernommen, solange der Fragebaum die Frage weiter stellt und die Antwort weiter anbietet. Andernfalls fragt er neu.',
    'v2.kivo.ein.revisitText.other':
      '{n} spätere Antworten bleiben erhalten. Nach „Weiter“ werden sie wieder übernommen, solange der Fragebaum die Frage weiter stellt und die Antwort weiter anbietet. Andernfalls fragt er neu.',
    'v2.kivo.ein.revisitCancel': 'Prüfung beenden, alles wie vorher',
    'v2.kivo.ein.addedTitle': 'Diese Frage oder einzelne Antwortmöglichkeiten sind neu.',
    'v2.kivo.ein.keptTitle': 'Ihre Prüfung einer früheren Antwort ist noch offen.',
    'v2.kivo.ein.confirmRole':
      'Sie haben Ihre Rolle geändert. Diese frühere Antwort nennt noch die Rolle „{role}“. Ändern Sie die Auswahl oder bestätigen Sie sie mit „Weiter“.',
    'v2.kivo.ein.ruleChangeTitle': 'Die Regeln der Einstufung wurden geändert.',
    'v2.kivo.ein.ruleChangeText':
      'Ihre Antworten und Häkchen bleiben, wie sie sind. Dieselben Antworten führen jetzt zu einem anderen Ergebnis. Bitte prüfen und bestätigen Sie es.',
    'v2.kivo.ein.ruleChangeClass': 'Ergebnis: bisher „{before}“, jetzt „{after}“',
    'v2.kivo.ein.ruleChangeConfirm': 'Geändertes Ergebnis bestätigen',
    'v2.kivo.ein.flagTitle':
      'Frage für eine Rückfrage merken. Nur Notiz, ohne Wirkung auf die Einstufung.',
    'v2.kivo.ein.flagged': 'Gemerkt',
    'v2.kivo.ein.flag': 'Weiß ich nicht, merken',
    'v2.kivo.ein.reconfirm':
      'Die frühere Antwort ist vorausgewählt. Sie gilt erst, wenn Sie sie mit „Weiter“ bestätigen; die Klassifikation muss nach dem Import geprüft werden.',
    'v2.kivo.ein.selectFirst': 'Bitte zuerst eine gültige Auswahl treffen.',
    'v2.kivo.ein.roleFromProfile':
      'Vorauswahl nach der Rolle in der Systeminfo: {role}. Sie können die Auswahl ändern.',
    'v2.kivo.ein.purposeHint': 'Diese Angaben der Systeminfo betreffen die Frage:',
    'v2.kivo.ein.purposeUnanswered':
      'Diese Angaben der Systeminfo passen nicht zu allen Ihren Antworten. Prüfen Sie beides.',
    'v2.kivo.ein.replayed.one': 'Eine frühere Antwort wurde wieder übernommen.',
    'v2.kivo.ein.replayed.other': '{n} frühere Antworten wurden wieder übernommen.',
    'v2.kivo.ein.citedNorms': 'Zitierte Normen:',
    'v2.kivo.ein.doneHint':
      'Antworten prüfen oder ändern: Klicken Sie rechts im Pfad auf eine Antwort oder oben auf eine Phase. Ihre übrigen Antworten bleiben erhalten und werden wieder übernommen, soweit die Fragen weiter gelten.',
    'v2.kivo.ein.openResultObligations': 'Ergebnis & Pflichten öffnen',
    'v2.kivo.effect.interimClass': 'Zwischenstand der Klasse: ',
    'v2.kivo.effect.interimResult': 'Zwischenstand: ',
    'v2.kivo.effect.finalClass': 'Klasse: ',
    'v2.kivo.effect.finalResult': 'Ergebnis: ',
    'v2.kivo.effect.highRiskFound': ' festgestellt',
    'v2.kivo.effect.roleAdded': 'Rolle hinzugekommen: ',
    'v2.kivo.effect.roleRemoved': 'Rolle entfallen: ',
    'v2.kivo.effect.groupAdded': '+ Pflichtgruppe ',
    'v2.kivo.effect.groupRemoved': '− Pflichtgruppe ',
    'v2.kivo.effect.note': 'Hinweis: ',
    'v2.kivo.effect.titleQuestion': 'Folge Ihrer Antwort auf „{title}“',
    'v2.kivo.effect.titleId': 'Folge Ihrer Antwort auf {id}',
    'v2.kivo.effect.noChange':
      'Keine Änderung an Klasse, Rollen, Pflichten oder Hinweisen; der Pfad geht weiter.',
    'v2.kivo.effect.noChangeDone': 'Keine Änderung an Klasse, Rollen, Pflichten oder Hinweisen.',
    'v2.kivo.effect.noChangeOpen':
      'Der Pfad geht weiter. Was sich am Ergebnis ändert, steht fest, sobald die offenen Fragen beantwortet sind.',
    'v2.kivo.effect.measures.one':
      'Eine Maßnahme im Register gehört zu einer weggefallenen Pflicht. Prüfen Sie, ob Sie sie weiterführen.',
    'v2.kivo.effect.measures.other':
      '{n} Maßnahmen im Register gehören zu weggefallenen Pflichten. Prüfen Sie, ob Sie sie weiterführen.',
    'v2.kivo.effect.unasked.one':
      'Eine frühere Antwort wird auf diesem Weg nicht gebraucht. Sie wird wieder übernommen, wenn eine Korrektur die Frage zurückbringt.',
    'v2.kivo.effect.unasked.other':
      '{n} frühere Antworten werden auf diesem Weg nicht gebraucht. Sie werden wieder übernommen, wenn eine Korrektur die Fragen zurückbringt.',
    'v2.kivo.link.dropped': 'gilt nach der jetzigen Einstufung nicht mehr',
    'v2.kivo.live.prohibitedPractice': 'Verbotene Praxis',
    'v2.kivo.live.systemicRisk': 'Systemisches Risiko (Art. 51)',
    'v2.kivo.live.art50Functions': 'Funktionen mit Transparenzpflicht: {n}',
    'v2.kivo.live.art2Exclusions': 'Ausnahmen vom Anwendungsbereich: {n}',
    'v2.kivo.live.aria': 'Live-Einstufung',
    'v2.kivo.live.provisional': 'Vorläufige Einstufung',
    'v2.kivo.live.completed': 'abgeschlossen',
    'v2.kivo.live.stillOpen':
      'Noch offen: {sections}. Die Klasse zeigt, was die Abschlussregel bei den bisherigen Antworten ergäbe; die offenen Fragen können sie noch ändern.',
    'v2.kivo.live.precedence': 'Rangfolge der Risikoklassen',
    'v2.kivo.live.withoutClass': ' (Darstellung ohne Klasse)',
    'v2.kivo.live.rolesCumulative': 'Rollen (kumulativ)',
    'v2.kivo.live.groupsSoFar': 'Pflichtgruppen bisher ({n})',
    'v2.kivo.live.pathSoFar': 'Pfad bisher',
    'v2.kivo.live.pathHint': 'Antwort anklicken, um sie zu prüfen',
    'v2.kivo.cat.highRiskOnly': 'nur bei Hochrisiko',
    'v2.kivo.cat.roleOnly': 'nur Rolle: {roles}',
    'v2.kivo.cat.hiddenPersonalUse': 'ausgeblendet bei persönlicher Nutzung',
    'v2.kivo.cat.intro':
      'Nachschlagen ohne Wirkung. Welche Frage kommt, bestimmt der Fragebaum anhand Ihrer Antworten; Optionen mit Regel werden nur im passenden Kontext angeboten.',
    'v2.kivo.cat.questionCount.one': ', {n} Frage',
    'v2.kivo.cat.questionCount.other': ', {n} Fragen',
    'v2.kivo.cat.stateCurrent': 'aktuell',
    'v2.kivo.cat.stateAnswered': 'beantwortet',
    'v2.kivo.cat.stateNotReached': 'noch nicht erreicht',
    'v2.kivo.cat.optionCount': '{type}, {n} Optionen',

    // Result & obligations view (pflichten.js)
    'v2.kivo.layer.all': 'Alle Ebenen',
    'v2.kivo.layer.operative': 'Jetzt anwendbar',
    'v2.kivo.layer.readiness': 'Künftig anwendbar',
    'v2.kivo.layer.optional': 'Freiwillig',
    'v2.kivo.layer.superseded': 'Abgelöst',
    'v2.kivo.layerLabel.operative': 'jetzt anwendbar',
    'v2.kivo.layerLabel.readiness': 'künftig anwendbar',
    'v2.kivo.layerLabel.optional': 'freiwillig',
    'v2.kivo.layerLabel.superseded': 'abgelöst',
    'v2.kivo.pfl.intro':
      'Ergebnis der Einstufung und die daraus folgenden Pflichten als Arbeitsliste: abhaken, belegen, Fristen im Blick.',
    'v2.kivo.pfl.noResult': 'Noch kein Ergebnis',
    'v2.kivo.pfl.running.one':
      'Die Einstufung läuft (1 Antwort). Pflichten entstehen erst mit dem Abschluss des Fragebaums.',
    'v2.kivo.pfl.running.other':
      'Die Einstufung läuft ({n} Antworten). Pflichten entstehen erst mit dem Abschluss des Fragebaums.',
    'v2.kivo.pfl.startHint':
      'Starten Sie die Einstufung. Danach erscheinen hier Klasse, Rollen und Pflichten.',
    'v2.kivo.pfl.toClassification': 'Zur Einstufung',
    'v2.kivo.head.systemicRisk': ', systemisches Risiko (Art. 51)',
    'v2.kivo.head.sme': 'KMU',
    'v2.kivo.head.smc': 'Kleines Unternehmen mittlerer Kapitalisierung',
    'v2.kivo.head.authorityRouting': 'Zuständige Behörden',
    'v2.kivo.head.art111Transition': 'Übergangsregel nach Art. 111',
    'v2.kivo.head.futureProhibited': 'Ab 02.12.2026 verboten',
    'v2.kivo.practice.nciiGenerationOrManipulation':
      'Erzeugung oder Manipulation intimer Darstellungen ohne Einwilligung (Art. 5 Abs. 1 Buchst. ba)',
    'v2.kivo.practice.csamGenerationOrManipulation':
      'Erzeugung oder Manipulation von Darstellungen sexuellen Kindesmissbrauchs (Art. 5 Abs. 1 Buchst. bb)',
    'v2.kivo.head.operativeDone': '{checked} von {total} Anforderungen erfüllt',
    'v2.kivo.head.noOperativeCurrentLaw': 'jetzt anwendbaren Anforderungen',
    'v2.kivo.kpi.groups.one': 'Pflichtgruppe',
    'v2.kivo.kpi.groups.other': 'Pflichtgruppen',
    'v2.kivo.kpi.open.one': 'Anforderung offen',
    'v2.kivo.kpi.open.other': 'Anforderungen offen',
    'v2.kivo.kpi.operativeMet': '{checked} von {total} Anforderungen erfüllt',
    'v2.kivo.kpi.operativeItems': 'jetzt anwendbare Anforderungen',
    'v2.kivo.kpi.readiness': 'künftig anwendbare Anforderungen',
    'v2.kivo.kpi.readinessOrOpen': 'Anforderungen mit künftiger oder offener Geltung',
    'v2.kivo.kpi.optional': 'freiwillige Anforderungen',
    'v2.kivo.kpi.reattest': 'erneut zu bestätigen',
    'v2.kivo.kpi.sourcesReview': 'Quellen zu prüfen',
    'v2.kivo.kpi.overdue.one': 'Pflichtgruppe gilt bereits, Erfüllung offen',
    'v2.kivo.kpi.overdue.other': 'Pflichtgruppen gelten bereits, Erfüllung offen',
    'v2.kivo.filter.all': 'Alle',
    'v2.kivo.filter.open': 'Offen',
    'v2.kivo.filter.done': 'Erledigt',
    'v2.kivo.filter.status': 'Status',
    'v2.kivo.filter.layer': 'Ebene',
    'v2.kivo.filter.searchPlaceholder': 'Pflicht oder Anforderung suchen …',
    'v2.kivo.filter.searchAria': 'Pflichten durchsuchen',
    'v2.kivo.filter.noMatch': 'Keine Anforderung passt zum Filter.',
    'v2.kivo.filter.reset': 'Filter zurücksetzen',
    'v2.kivo.obl.noGroups':
      'Für diese Einstufung entstehen keine Pflichtgruppen (z. B. nicht anwendbar oder ausgeschlossen).',
    'v2.kivo.obl.layerOperative': 'jetzt anwendbar {checked}/{total}',
    'v2.kivo.obl.layerReadiness': 'künftig anwendbar {checked}/{total}',
    'v2.kivo.obl.layerStartOpen': 'erfüllt {checked}/{total}',
    'v2.kivo.obl.layerOptional': 'freiwillig {checked}/{total}',
    'v2.kivo.obl.voluntaryOnlyTitle':
      'Diese Gruppe enthält nur freiwillige Anforderungen. Sie zählt nicht in den Erfüllungsgrad.',
    'v2.kivo.obl.voluntaryOnly': 'nur freiwillige Anforderungen ({checked} von {total})',
    'v2.kivo.obl.noItemsTitle':
      'Diese Gruppe hat im geltenden Recht keine offenen Anforderungen. Sie gilt nicht als erledigt, sondern als nicht einschlägig.',
    'v2.kivo.obl.noItems': 'keine Anforderungen im geltenden Recht',
    'v2.kivo.obl.supersededSummary': 'Abgelöste Anforderungen ({n}), Verlauf',
    'v2.kivo.obl.supersededSince': 'abgelöst seit Inkrafttreten der VO (EU) 2026/1744',
    'v2.kivo.obl.previouslyChecked': 'früher abgehakt',
    'v2.kivo.item.from': ' ab {date}',
    'v2.kivo.item.attested': 'bestätigt {date}',
    'v2.kivo.item.attestedBy': 'bestätigt {date}, {actor}',
    'v2.kivo.tracker.noOperative': 'keine jetzt anwendbaren Anforderungen',
    'v2.kivo.tracker.progress': '{checked} von {total} erledigt, {open}',
    'v2.kivo.tracker.noOperativeText':
      'Für diese Einstufung gibt es im geltenden Recht keine jetzt anwendbaren Anforderungen.',
    'v2.kivo.tracker.transferTitle':
      'Die offenen Anforderungen stehen im Register unter „Aus offenen Prüfpunkten“ (Quelle EU-KI-VO-Pflichten).',
    'v2.kivo.tracker.transfer': 'Offene Anforderungen übernehmen',
    'v2.kivo.tracker.noOpen': 'Keine offenen Anforderungen.',
    'v2.kivo.tracker.voluntaryOnly': 'nur freiwillig',
    'v2.kivo.timeline.today': 'Heute, {date}',
    'v2.kivo.timeline.title': 'Fristen-Zeitstrahl',
    'v2.kivo.timeline.calendar': 'Gesetzliche Fristen',
    'v2.kivo.timeline.noDeadline.one':
      'Eine Gruppe ohne Einzelfrist: {status} bzw. juristische Prüfung.',
    'v2.kivo.timeline.noDeadline.other':
      '{n} Gruppen ohne Einzelfrist: {status} bzw. juristische Prüfung.',
    'v2.kivo.timeline.startOpen': 'Geltungsbeginn offen: {groups}.',
    'v2.kivo.dsfa.notAssessed': 'noch nicht bewertet',
    'v2.kivo.dsfa.eyebrow': 'Datenschutz-Folgenabschätzung',
    'v2.kivo.dsfa.view': 'Im DSGVO-Check ansehen',
    'v2.kivo.fria.eyebrow': 'Grundrechte-Folgenabschätzung nach Art. 27',
    'v2.kivo.fria.applicable': 'gilt seit {date}',
    'v2.kivo.fria.applicableLater': 'gilt ab {date}',
    'v2.kivo.fria.pending': 'Prüfung offen',
    'v2.kivo.fria.answerQuestion': 'Frage zum Einsatzbereich beantworten',
    'v2.kivo.fria.notRequired':
      'Für diese Einstufung besteht keine Pflicht zur Grundrechte-Folgenabschätzung (Betreiber eines geeigneten Anhang-III-Hochrisiko-Systems erforderlich).',
    'v2.kivo.fria.elements': '{n}/6 Elemente',
    'v2.kivo.fria.dpiaLink': 'Verknüpfung mit der DSFA (Art. 27 Abs. 4): ',
    'v2.kivo.fria.dpiaNoLink':
      'keine strukturierte Verknüpfung erfasst; erscheint in PDF, XLSX und DOCX.',
    'v2.kivo.dora.eyebrow': 'Digitale operationale Resilienz im Finanzsektor (DORA)',
    'v2.kivo.crosswalk.eyebrow': 'Doppelregulierung EU-KI-VO und DSGVO',
    'v2.kivo.crosswalk.articles': 'Art. {aiAct} ↔ DSGVO Art. {gdpr}',
    'v2.kivo.crosswalk.covered': 'KI-VO-Seite abgedeckt',
    'v2.kivo.crosswalk.compare': 'Abgleich im DSGVO-Check',
    'v2.kivo.path.summary.one': '{label} ({n} Schritt)',
    'v2.kivo.path.summary.other': '{label} ({n} Schritte)',
    'v2.kivo.exports.all': 'Alle Exporte und Berichte',
    'v2.kivo.formats.annex':
      'Technische Dokumentation nach Anhang IV, auch im OSCAL-Format (Open Security Controls Assessment Language), und Betreiberdossier nach Art. 26; bei nicht passender Risikoklasse ein Nachweis der Nichtanwendbarkeit',
    'v2.kivo.formats.annexEvidence':
      'Belege je Punkt aus Anhang IV verknüpfen (als Verweis, ohne Dateien)',
    'v2.kivo.formats.combinedJson':
      'Gesamtexport (JSON) aller Module mit Anhang-IV-Belegen (ohne Herkunftsangaben)',
    'v2.kivo.formats.evidenceBundle':
      'Nachweispaket (ZIP) mit PDF, Excel-Datei, Statusdatei, Herkunftsangaben und Prüfsummen, mit Prüffunktion',
    'v2.kivo.restart.hint':
      'Löscht Antworten, Pfad, Häkchen, Nachweise und Bestätigungen. Die Inhalte der Grundrechte-Folgenabschätzung bleiben erhalten.',
    'v2.kivo.catalog.intro':
      'Nachschlagen: welche Pflichtgruppe es gibt, für wen sie gilt und welche Anforderungen sie enthält. Abhaken geht in der Arbeitsliste oben, sobald die Gruppe für Sie gilt.',
    'v2.kivo.catalog.appliesTo': 'Gilt für: {roles}, Frist: {deadline}',
    'v2.kivo.catalog.superseded': 'abgelöst',
    'v2.kivo.catalog.voluntary': 'freiwillig',
    'v2.kivo.catalog.evidence': 'Nachweis',
    // Display texts
    'v2.kivo.cat.layerOnlyCurrentLaw': 'nur im Recht ohne Änderungsverordnung',
    'v2.kivo.cat.layerOnlyInForce': 'nur mit der Änderungsverordnung (EU) 2026/1744',
    'v2.kivo.cat.summary': 'Alle {n} Fragen des Fragebaums mit ihren Antwortmöglichkeiten',
    'v2.kivo.cat.stateNotOnPath': 'bei Ihren Antworten nicht gestellt',
    'v2.kivo.ref.summary':
      'Alle möglichen Hinweise ({notes}), Hochrisiko-Grundlagen ({bases}) und Rollen ({roles}) der Einstufung',
    'v2.kivo.legalStatus.layerInForce': 'Änderungsverordnung in Kraft',
    'v2.kivo.legalStatus.layerCurrent': 'geltendes Recht ohne Änderungsverordnung',
    'v2.kivo.head.art63Exception': 'Ausnahme nach Art. 6 Abs. 3 greift',
    'v2.kivo.head.craPresumption': 'Vermutung nach dem Cyber Resilience Act (Art. 15)',
    'v2.kivo.ein.hr5Ground': 'mindestens ein Grund nach Buchst. a bis d',
    'v2.kivo.obl.layerSuperseded.one': '1 abgelöste Anforderung',
    'v2.kivo.obl.layerSuperseded.other': '{n} abgelöste Anforderungen',
    'v2.kivo.obl.layerSupersededTitle':
      'Diese Anforderungen hat die Änderungsverordnung (EU) 2026/1744 ersetzt. Sie zählen nicht mehr zur Erfüllung; ihr Verlauf steht aufgeklappt unten in der Karte.',
    'v2.kivo.obl.ruledOutTitle':
      'Nach Ihrer Antwort in der Einstufung greift diese Ausnahme nicht. Die Anforderung zählt deshalb nicht mit.',
    'v2.kivo.obl.allSuperseded':
      'Alle Anforderungen dieser Gruppe sind durch die Neufassung abgelöst. Der Verlauf bleibt unten sowie in der Excel- und der Word-Datei erhalten.',
    'v2.kivo.item.attestationTitle':
      'Bestätigt für: {legalLayer}, Ebene {layer}, anwendbar ab {from}',
    'v2.kivo.timeline.topic.prohibitedPractices': 'Verbotene Praktiken (Art. 5)',
    'v2.kivo.timeline.topic.prohibitedNciiCsamTransition':
      'Neue Verbote zu intimen Inhalten ohne Einwilligung und zu Darstellungen sexuellen Kindesmissbrauchs',
    'v2.kivo.timeline.topic.aiLiteracy': 'KI-Kompetenz (Art. 4)',
    'v2.kivo.timeline.topic.gpaiObligations':
      'Pflichten für KI-Modelle mit allgemeinem Verwendungszweck',
    'v2.kivo.timeline.topic.governanceAuthorities': 'Governance und zuständige Behörden',
    'v2.kivo.timeline.topic.transparencyRules': 'Transparenzpflichten (Art. 50)',
    'v2.kivo.timeline.topic.generalApplication': 'Allgemeine Geltung der Verordnung',
    'v2.kivo.timeline.topic.omnibusEntryIntoForce':
      'Inkrafttreten der Änderungsverordnung (EU) 2026/1744',
    'v2.kivo.timeline.topic.highRiskArticle6OneCurrentLaw':
      'Hochrisiko nach Art. 6 Abs. 1, Frist ohne Änderungsverordnung',
    'v2.kivo.timeline.topic.highRiskCertainAreasPoliticalAgreement':
      'Hochrisiko-KI-Systeme nach Anhang III',
    'v2.kivo.timeline.topic.highRiskProductIntegratedPoliticalAgreement':
      'Hochrisiko-KI-Systeme in Produkten nach Anhang I',
    'v2.kivo.timeline.topic.transparencyMarkingGracePeriod':
      'Kennzeichnung synthetischer Inhalte: Übergangsfrist für Systeme, die vor dem 2.\u00a0August\u00a02026 in Verkehr gebracht wurden',
    'v2.kivo.dora.notApplicableText':
      'Die Verordnung über die digitale operationale Resilienz (DORA) ist hier nur bei Hochrisiko-Systemen nach Anhang III Nr. 5 Buchst. b (Kreditwürdigkeit) oder Buchst. c (Lebens- und Krankenversicherung) zu berücksichtigen.',
    'v2.kivo.dora.noEvidenceHere':
      'Für diese Anforderung liefert die Anwendung hier keinen Nachweis. Belegen Sie sie mit Unterlagen Ihrer Organisation.',
    'v2.kivo.formats.docx':
      'Word-Bericht (DOCX) mit Einstufung, Herkunft der Inhalte, Entscheidungspfad, Pflichten, Nachweisen und Grundrechte-Folgenabschätzung',
    'v2.kivo.formats.docxMm':
      'Word-Bericht (DOCX) mit Einstufung, Herkunft der Inhalte, Entscheidungspfad, Pflichten, Nachweisen, Maßnahmen und Grundrechte-Folgenabschätzung',
    'v2.kivo.formats.mapping': 'Feldgenauer Export (CSV oder JSON) mit eigenen Profilen',
    'v2.kivo.formats.projectFile':
      'Projektdatei mit dem vollständigen Stand des EU-KI-VO-Checks (im Projektmenü)',
    'v2.kivo.formats.projectFilePackage':
      'Projektdatei und Assessment-Paket mit dem vollständigen Stand des EU-KI-VO-Checks (im Projektmenü)',
    'v2.kivo.formats.summary': 'Weitere Formate mit Inhalten des EU-KI-VO-Checks',
    'v2.kivo.catalog.summary':
      'Alle Pflichtgruppen der EU-KI-VO nachschlagen ({groups} Gruppen, {n} Anforderungen)',
    'v2.kivo.catalog.groupCountPlain.one': '1 Anforderung',
    'v2.kivo.catalog.groupCountPlain.other': '{n} Anforderungen',
    'v2.kivo.catalog.deadlineByClass': 'richtet sich nach der Einstufung',
    'v2.kivo.catalog.introEmpty':
      'Nachschlagen: welche Pflichtgruppe es gibt, für wen sie gilt und welche Anforderungen sie enthält. Nach Abschluss der Einstufung erscheinen die Gruppen, die für Sie gelten, oben als Arbeitsliste zum Abhaken.',
    'v2.kivo.live.emptyHint':
      'Nach Ihrer ersten Antwort zeigt diese Spalte die vorläufige Klasse, Ihre Rollen und den Entscheidungspfad.',
    'v2.kivo.catalog.groupCount.one': '1 Anforderung, {evidence} mit Nachweis',
    'v2.kivo.catalog.groupCount.other': '{n} Anforderungen, {evidence} mit Nachweis',
    'v2.kivo.export.importContents1': 'Antworten und Entscheidungspfad der Einstufung',
    'v2.kivo.export.importContents2': 'Ergebnis mit erfüllten Anforderungen und Bestätigungen',
    'v2.kivo.export.importContents3': 'Nachweise zu den Anforderungen',
    'v2.kivo.export.importContents4':
      'Grundrechte-Folgenabschätzung, sofern in der Datei enthalten',
    'v2.kivo.export.flowchartContents1': 'Jeder beantwortete Schritt mit Nummer, Frage und Antwort',
    'v2.kivo.export.flowchartContents2': 'Ergebnis mit Risikoklasse',
    'v2.kivo.export.flowchartContents3': 'Wahlweise als Vektorgrafik (SVG) oder Pixelbild (PNG)',
    // Result sentence, review block, legal status, timeline, intro
    'v2.kivo.head.sumGroups.one': '1 Pflichtgruppe zugeordnet, davon {now} derzeit anwendbar',
    'v2.kivo.head.sumGroups.other': '{n} Pflichtgruppen zugeordnet, davon {now} derzeit anwendbar',
    'v2.kivo.head.sumOpen.one': '1 Anforderung offen',
    'v2.kivo.head.sumOpen.other': '{n} Anforderungen offen',
    'v2.kivo.head.sumNoneOpen': 'alle jetzt anwendbaren Anforderungen erfüllt',
    'v2.kivo.head.sumLate.one': 'für 1 Pflichtgruppe gilt die Frist bereits',
    'v2.kivo.head.sumLate.other': 'für {n} Pflichtgruppen gilt die Frist bereits',
    'v2.kivo.item.reattestGuidelines':
      'Grund: Die Kommission hat die Leitlinien zu Art. 50 am 5. November 2026 förmlich angenommen (ABl. C/2026/6005 vom 12. November 2026). Gegenüber der vorherigen Fassung sind sie nur redaktionell geändert. Ihr Haken und Ihr Nachweis bleiben gespeichert; bestätigen Sie die Anforderung einmal neu.',
    'v2.kivo.item.reattestButton': 'Erneut bestätigen',
    'v2.kivo.review.summary': 'Zu prüfen ({n})',
    'v2.kivo.review.reattest.one':
      '1 Anforderung erneut bestätigen, weil sich Rechtsstand oder Anforderung geändert haben',
    'v2.kivo.review.reattest.other':
      '{n} Anforderungen erneut bestätigen, weil sich Rechtsstand oder Anforderung geändert haben',
    'v2.kivo.timeline.superseded': 'abgelöst durch VO (EU) 2026/1744',
    'v2.kivo.timeline.art111Note':
      'Für Hochrisiko-Systeme, die vor dem Stichtag in Verkehr gebracht oder in Betrieb genommen wurden, gelten die Pflichten grundsätzlich erst nach einer erheblichen Änderung ihrer Konzeption. Sind sie für die Verwendung durch Behörden bestimmt, müssen Anbieter und Betreiber die Anforderungen in jedem Fall bis zum 2. August 2030 erfüllen.',
    'v2.kivo.ein.wizardTitle': 'So funktioniert die Einstufung',
    'v2.kivo.ein.wizardIntro':
      'Der EU-KI-VO-Check führt Sie Frage für Frage durch die VO (EU) 2024/1689 und ermittelt Risikoklasse, Rollen und die Pflichten, die für Ihre Organisation gelten.',
    'v2.kivo.ein.undetermined.one': '1 Angabe ist noch nicht bestimmt',
    'v2.kivo.ein.undetermined.other': '{n} Angaben sind noch nicht bestimmt',
    'v2.kivo.ein.doneOpenTitle.one': 'Bewertung abgeschlossen, 1 Angabe offen.',
    'v2.kivo.ein.doneOpenTitle.other': 'Bewertung abgeschlossen, {n} Angaben offen.',
    'v2.kivo.status.completedOpen.one': 'abgeschlossen, 1 Angabe offen',
    'v2.kivo.status.completedOpen.other': 'abgeschlossen, {n} Angaben offen',
    'v2.kivo.section.rules': 'Pflichten und Ausnahmen',
    // PDF report of the EU-KI-VO-Check (v2 builds only): module name, no "Schritt 5", no abbreviations.
    // The *V2 keys are read only when the v2 interface passes its wording (options.v2Copy).
    'pdf.v2.aiact.docType': 'EU-KI-VO-Check-Bericht',
    'pdf.v2.aiact.title': 'Einstufung und Pflichten nach der EU-KI-VO (VO (EU) 2024/1689)',
    'pdf.v2.aiact.footerBasis': 'EU-KI-VO (VO (EU) 2024/1689)',
    'pdf.v2.aiact.secClassification': 'Einstufung nach der EU-KI-VO',
    'pdf.v2.aiact.verdictUnclassifiedBody':
      'Die Einstufung nach der EU-KI-VO ist noch nicht abgeschlossen. Schließen Sie die Einstufung im EU-KI-VO-Check ab, bevor dieser Bericht belastbare Aussagen zu Risikoklasse und Pflichten trifft.',
    'pdf.v2.aiact.pathEmpty':
      'Kein Entscheidungspfad dokumentiert. Die Einstufung im EU-KI-VO-Check wurde noch nicht durchlaufen.',
    'pdf.v2.aiact.kpiProgressQual': '{0} von {1} Anforderungen',
    'pdf.v2.aiact.kpiOpen': 'Offene Anforderungen',
    'pdf.v2.aiact.chipFriaDocumented': 'Grundrechte-Folgenabschätzung dokumentiert',
    'pdf.v2.aiact.chipFriaRequired':
      'Grundrechte-Folgenabschätzung erforderlich, nicht dokumentiert',
    'pdf.v2.aiact.chipFriaPending': 'Grundrechte-Folgenabschätzung: Anwendbarkeit offen',
    'pdf.v2.aiact.chipFriaStale':
      'Grundrechte-Folgenabschätzung: Inhalte erhalten, Pflicht entfallen',
    'pdf.v2.aiact.secFria': 'Grundrechte-Folgenabschätzung (Art. 27)',
    'pdf.v2.aiact.friaPendingTitle': 'Pflicht zur Grundrechte-Folgenabschätzung noch offen',
    'pdf.v2.aiact.friaPendingBody':
      'Das System liegt in einem Bereich nach Anhang III, für den die Pflicht zur Grundrechte-Folgenabschätzung von der Selbstauskunft zur öffentlichen Aufgabenwahrnehmung abhängt. Diese Frage ist noch unbeantwortet; die Pflicht ist damit noch nicht abschließend bestimmt.',
    'pdf.v2.aiact.friaStaleTitle':
      'Pflicht zur Grundrechte-Folgenabschätzung nach aktueller Einstufung entfallen',
    'pdf.v2.aiact.friaMissingTitle':
      'Grundrechte-Folgenabschätzung erforderlich, aber noch nicht dokumentiert',
    'pdf.v2.aiact.friaMissingBody':
      'Die Pflicht zur Grundrechte-Folgenabschätzung nach Art. 27 ist anwendbar, die sechs Pflichtfelder sind jedoch noch nicht vollständig erfasst. Sie erfassen sie im EU-KI-VO-Check unter „Ergebnis & Pflichten“.',
    'pdf.v2.aiact.docInfoPack': 'Prüfkennung der Rechtsinhalte',
    'pdf.v2.aiact.highRiskUndetermined': 'noch nicht bestimmt',
    'pdf.v2.aiact.layerSummaryV2':
      'Jetzt anwendbare Anforderungen: {0} von {1} erfüllt, künftig anwendbare: {2} von {3}, freiwillige: {4} von {5}',
    'pdf.v2.aiact.deadlineReadinessV2': 'Frist nach VO (EU) 2026/1744',
    'pdf.v2.aiact.docInfoLegalAsOfV2': 'Rechtsstand vom',
    'pdf.v2.aiact.docInfoSourcesV2': 'Ausgewertete Rechtsquellen',
    'pdf.v2.aiact.docInfoFindingsV2':
      'Zu {0} Rechtsquellen steht eine Prüfung aus. Einzelheiten enthält der strukturierte Prüfexport.',
  },
  en: {
    // Common
    'v2.kivo.common.percent': '{n}%',
    'v2.kivo.common.answers.one': '1 answer',
    'v2.kivo.common.answers.other': '{n} answers',
    'v2.kivo.common.classification': 'Classification',
    'v2.kivo.common.resultObligations': 'Result & obligations',
    'v2.kivo.common.startClassification': 'Start classification',
    'v2.kivo.common.continueClassification': 'Continue classification',
    'v2.kivo.common.notApplicable': 'not applicable',
    'v2.kivo.common.none': 'None',
    'v2.kivo.common.roles': 'Roles',
    'v2.kivo.common.highRisk': 'High risk',
    'v2.kivo.common.gpai': 'General-purpose AI model',
    'v2.kivo.common.appliesToYou': 'applies to you',
    'v2.kivo.common.multiChoice': 'Multiple choice',
    'v2.kivo.common.singleChoice': 'Single choice',
    'v2.kivo.common.result': 'Result',

    // Legal references of the risk classes (release wording)
    'v2.kivo.riskRef.prohibited': 'Art. 5 EU AI Act',
    'v2.kivo.riskRef.high': 'Art. 6 EU AI Act',
    'v2.kivo.riskRef.limited': 'Art. 50 EU AI Act',
    'v2.kivo.riskRef.manufacturerOnly': 'Recital 87 / Art. 25 EU AI Act',
    'v2.kivo.riskRef.authorisedRepresentative': 'Art. 22 / Art. 54 EU AI Act',
    'v2.kivo.riskRef.outOfScope': 'Art. 2 EU AI Act',
    'v2.kivo.riskRef.excluded': 'Art. 2 EU AI Act',
    'v2.kivo.riskRef.minimal': 'EU AI Act',
    'v2.kivo.riskRef.gpaiModel': 'Art. 53 EU AI Act',
    'v2.kivo.riskRef.gpaiModelSystemicRisk': 'Art. 51 / Art. 55 EU AI Act',
    'v2.kivo.riskRef.classified': 'Regulation (EU) 2024/1689',

    // Decision-path labels (release wording)
    'v2.kivo.answerLabel.E4.none': 'None of these established',
    'v2.kivo.pathStep.E4': 'Organization and regulatory facts',
    'v2.kivo.pathStep.HR2R': 'Product relationship',
    'v2.kivo.pathStep.HR7': 'Intended safety function',
    'v2.kivo.pathStep.HR8': 'Failure consequence',
    'v2.kivo.pathStep.R2A': 'Special-category data use',
    'v2.kivo.pathStep.R2B': 'Art. 4a role and scope',
    'v2.kivo.pathStep.R2C': 'Necessity and alternatives',
    'v2.kivo.pathStep.R2D': 'Art. 4a safeguards',
    'v2.kivo.pathStep.R3A': 'Intimate and child abuse imagery: material',
    'v2.kivo.pathStep.R3B': 'Intimate and child abuse imagery: actor and trigger',
    'v2.kivo.pathStep.R3C': 'Intimate and child abuse imagery: safeguards',
    'v2.kivo.pathStep.R3D': 'Intimate and child abuse imagery: exclusions',
    // Release labels with internal terms or abbreviations, and R4A without any label
    'v2.kivo.pathStep.A0': 'AI system check',
    'v2.kivo.pathStep.R1': 'Systemic risk of the AI model',
    'v2.kivo.pathStep.R4A': 'Placed on the market before 2\u00a0August\u00a02026',
    'v2.kivo.section.gate': 'AI system check',
    // Question titles: the three high-risk category questions name their annex
    'v2.kivo.qTitle.HR1':
      'Does your AI system fall within any of the high-risk categories of Annex\u00a0I, Section\u00a0B?',
    'v2.kivo.qTitle.HR2':
      'Does your AI system fall within any of the high-risk categories of Annex\u00a0I, Section\u00a0A?',
    'v2.kivo.qTitle.HR4':
      'Does your AI system fall within any of the high-risk categories of Annex\u00a0III?',
    'v2.kivo.qTitle.E4': 'Which facts about your organization and its regulatory context apply?',
    'v2.kivo.qTitle.R4D':
      'Is the claimed obviousness supported by concrete, documented evidence on the user interface and the context of use?',
    'v2.kivo.qTitle.R5':
      'Which trigger under Art.\u00a027 for a fundamental rights impact assessment applies to your deployment?',

    // Legal notice, legal status
    'v2.kivo.legal.readFullText': 'Read full text',
    'v2.kivo.legalStatus.title': 'Legal status and provenance',
    'v2.kivo.legalStatus.basis': 'Basis',
    'v2.kivo.legalStatus.basisValue':
      'Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744',
    'v2.kivo.legalStatus.operativeLayer': 'Operative legal layer',
    'v2.kivo.legalStatus.legalStatus': 'Legislative status',
    'v2.kivo.legalStatus.bindingLevel': 'Binding level',
    'v2.kivo.legalStatus.ojPublication': 'Official Journal',
    'v2.kivo.legalStatus.entryIntoForce': 'Entry into force',
    'v2.kivo.legalStatus.reviewDate': 'Review date',
    'v2.kivo.legalStatus.sourcesVerified': 'Sources verified',
    'v2.kivo.legalStatus.assessmentAsOf': 'Assessment created (reference date)',
    'v2.kivo.legalStatus.contentVersion': 'Version of the assessment content',
    'v2.kivo.legalStatus.approvalStatus': 'Approval status',
    'v2.kivo.legalStatus.sources': 'Legal sources evaluated',
    'v2.kivo.legalStatus.sourcesCount.one': '{n} source',
    'v2.kivo.legalStatus.sourcesCount.other': '{n} sources',
    'v2.kivo.legalStatus.note':
      'The legal layer is determined automatically. It decides which answer options, legal conditions and deadlines apply. The same information appears in Appendix A of the PDF report.',
    'v2.kivo.legalStatus.noteXlsx':
      'The legal layer is determined automatically. It decides which answer options, legal conditions and deadlines apply. The same information appears in Appendix A of the PDF report and on the “Legal status” sheet of the Excel file.',
    'v2.kivo.legalStatus.chip': 'Legal status checked on {date}, {layer}',
    'v2.kivo.legalStatus.chipRange':
      'Legal status: oldest check on {oldest}, last checked on {newest}, {layer}',
    'v2.kivo.legalStatus.range': 'oldest check on {oldest}, last checked on {newest}',

    // System chip
    'v2.kivo.system.fill': 'Complete system info',
    'v2.kivo.system.assessed': 'Assessed system',
    'v2.kivo.system.readOnly': 'System description from System info, read-only here',
    'v2.kivo.system.edit': 'Edit in System info',

    // Status codes of the legal source registry
    'v2.kivo.code.inForce': 'in force',
    'v2.kivo.code.adoptedFuture': 'adopted, applicable in the future',
    'v2.kivo.code.currentLaw': 'current law',
    'v2.kivo.code.bindingCurrentLaw': 'binding, current law',
    'v2.kivo.code.bindingAmendingLaw': 'binding, amending regulation',
    'v2.kivo.code.bindingPrimaryLaw': 'binding, primary law',
    'v2.kivo.code.bindingCourtInterpretation': 'binding court interpretation',
    'v2.kivo.code.authoritativeGuidance': 'authoritative guidance',
    'v2.kivo.code.informationalOfficial': 'official information',
    'v2.kivo.code.voluntaryNonConclusive': 'voluntary, non-conclusive',
    'v2.kivo.code.draftReviewOnly': 'draft, for review only',
    'v2.kivo.code.approvedForRelease': 'approved for release',
    'v2.kivo.code.notApprovedForRelease': 'not approved for release',
    'v2.kivo.code.adoptedPendingOj': 'adopted, publication in the Official Journal pending',
    'v2.kivo.code.publishedPendingEntryIntoForce':
      'published in the Official Journal, not yet in force',
    'v2.kivo.code.approvedByExternalManifest': 'approved',
    'v2.kivo.code.requiresReleaseApproval': 'approval pending',
    'v2.kivo.code.approvalBlocked': 'approval pending',
    'v2.kivo.code.legalSourceReviewRequired': 'legal source review required',
    'v2.kivo.code.none': 'not specified',
    'v2.kivo.code.other': 'other status',

    // Class badge, roles, path, deadlines
    'v2.kivo.class.provisionalTitle': 'Provisional: may still change with the open questions',
    'v2.kivo.class.provisional': 'Provisional: {label}',
    'v2.kivo.roles.fromRoleQuestion': 'role question',
    'v2.kivo.roles.fromArt25Switch': 'Art. 25 change of role',
    'v2.kivo.roles.fromArt25Provisional': 'Art. 25 (provisional)',
    'v2.kivo.roles.fromLaterQuestions': 'additional role from later questions',
    'v2.kivo.roles.source': 'Source: {source}',
    'v2.kivo.roles.primary': ', primary',
    'v2.kivo.path.changeAnswer': 'Change this answer (later answers are recalculated)',
    'v2.kivo.deadline.detailsAria': 'Deadline details: {details}',
    'v2.kivo.footer.aria': 'Switch module',
    'v2.kivo.footer.backComparison': 'Back to comparison',
    'v2.kivo.footer.toDsgvo': 'Continue to GDPR Check',
    'v2.kivo.system.appId': 'Internal application reference',
    'v2.kivo.system.grcRefId': 'Reference in the governance, risk and compliance tool',
    'v2.kivo.ein.phaseCount.one': '{answered} of {total} question answered',
    'v2.kivo.ein.phaseCount.other': '{answered} of {total} questions answered',
    'v2.kivo.ein.phaseSkipped': '{answered} answered, {skipped} not asked',
    'v2.kivo.ein.phaseOpen': 'open',
    'v2.kivo.kpi.noneOpen': 'No open requirements',
    'v2.kivo.dsfa.status.required': 'required',
    'v2.kivo.dsfa.status.inPlace': 'in place',
    'v2.kivo.dsfa.status.presumedRequired': 'usually required',
    'v2.kivo.dsfa.status.recommended': 'recommended',
    'v2.kivo.dsfa.status.reviewRequired': 'review pending',
    'v2.kivo.dsfa.status.notRequired': 'no mandatory trigger',

    // Reference catalog
    'v2.kivo.ref.intro':
      'The classification produces these texts depending on your answers. The result shows only the ones that apply to your assessment.',
    'v2.kivo.ref.statusNotes': 'Status notes',

    // Navigation, tile, search, checkpoints (index.js)
    'v2.kivo.nav.reviewImport': 'Review import',
    'v2.kivo.nav.reviewResult': 'Review classification',
    'v2.kivo.nav.notStarted': 'Not started yet',
    'v2.kivo.nav.answersInSection.one': '1 answer, {section}',
    'v2.kivo.nav.answersInSection.other': '{n} answers, {section}',
    'v2.kivo.nav.classifiedOpen.one': '{label}, 1 answer open',
    'v2.kivo.nav.classifiedOpen.other': '{label}, {n} answers open',
    'v2.kivo.nav.afterClassification': 'After the classification',
    'v2.kivo.nav.noObligations': 'No obligations',
    'v2.kivo.nav.noOperativeItems': 'no requirements applicable now',
    'v2.kivo.nav.groupsMet.one': '1 group, met',
    'v2.kivo.nav.groupsMet.other': '{n} groups, met',
    'v2.kivo.nav.pctOpen': '{pct}%, {n} open',
    'v2.kivo.nav.titleClassification': 'EU AI Act Check: Classification',
    'v2.kivo.nav.titleResult': 'EU AI Act Check: Result & obligations',
    'v2.kivo.checkpoint.label': 'EU AI Act obligations',
    'v2.kivo.checkpoint.preparation': 'applicable later',
    'v2.kivo.checkpoint.operative': 'applicable now',
    'v2.kivo.search.kindQuestion': 'Question',
    'v2.kivo.search.kindObligation': 'Obligation',
    'v2.kivo.search.kindArticle': 'Article',
    'v2.kivo.search.obligationSub': 'EU AI Act, {article}',
    'v2.kivo.search.obligationSubMine': 'EU AI Act, {article}, applies to you',
    'v2.kivo.search.articleSub': 'EU AI Act, legal text {ref}',
    'v2.kivo.tile.classified': 'classified',
    'v2.kivo.tile.classifiedOpen.one': 'classified, 1 answer open',
    'v2.kivo.tile.classifiedOpen.other': 'classified, {n} answers open',
    'v2.kivo.next.openFactsText.one':
      'One answer of the classification is not yet determined. Clarify it so that the result is reliable.',
    'v2.kivo.next.openFactsText.other':
      '{n} answers of the classification are not yet determined. Clarify them so that the result is reliable.',
    'v2.kivo.next.openFactsLabel': 'Clarify open answers',
    // Annex IV dialog of the Export-Center
    'v2.kivo.annex.checking': 'Checking which formats fit.',
    'v2.kivo.annex.notApplicable': 'Not applicable: {reason}',
    'v2.kivo.annex.reason.notHighRisk':
      'Applies only to high-risk systems, this system is not classified as high-risk.',
    'v2.kivo.annex.reason.prohibited': 'There is no such document for a prohibited practice.',
    'v2.kivo.annex.reason.providerOnly':
      'Applies to providers, the assessment is assigned to another role.',
    'v2.kivo.annex.reason.deployerOnly':
      'Applies to deployers, the assessment is assigned to another role.',
    'v2.kivo.annex.reason.sectionB':
      'Does not apply to systems that are high-risk only under Annex I, Section B, the sectoral legislation is decisive.',
    'v2.kivo.annex.reason.other': 'Does not fit the current classification or role.',
    'v2.kivo.tile.running.one': 'Classification in progress (1 answer)',
    'v2.kivo.tile.running.other': 'Classification in progress ({n} answers)',
    'v2.kivo.tile.notClassified': 'Not classified yet',
    'v2.kivo.tile.summary': '{groups}, {open}, {pct}% met',
    'v2.kivo.tile.groups.one': '1 obligation group',
    'v2.kivo.tile.groups.other': '{n} obligation groups',
    'v2.kivo.tile.nextDeadline': 'Next deadline: {title}, {label}',
    'v2.kivo.tile.appliesSince': '{title}: applicable since {label}',
    'v2.kivo.next.reviewImportText': 'Review and reconfirm the imported EU AI Act classification',
    'v2.kivo.next.reviewResultText':
      'A prohibition has started to apply. The result of the EU AI Act classification was recalculated and has to be confirmed.',
    'v2.kivo.next.ruleChangeText': 'Check and confirm the changed result of the EU AI Act classification',
    'v2.kivo.next.reviewImportLabel': 'Review classification',
    'v2.kivo.next.startText': 'Start the EU AI Act classification',
    'v2.kivo.next.continueText': 'Continue the EU AI Act question tree',
    'v2.kivo.next.overdueText': 'Obligation “{title}”: deadline already applies, not yet met',
    'v2.kivo.next.overdueLabel': 'Work on open obligation',
    'v2.kivo.next.reattestText.one': 'Reconfirm {n} EU AI Act requirement',
    'v2.kivo.next.reattestText.other': 'Reconfirm {n} EU AI Act requirements',
    'v2.kivo.next.reattestLabel': 'Reconfirm',
    'v2.kivo.next.itemText': 'Next EU AI Act requirement: {text}',
    'v2.kivo.next.itemLabel': 'Work on obligations',
    'v2.kivo.next.noObligationsText':
      'No obligations under the AI Act apply to this classification.',
    'v2.kivo.next.noOpenText':
      'All requirements of the EU AI Act Check are met.',
    'v2.kivo.next.noOperativeText':
      'No requirement of the EU AI Act Check applies yet.',

    // Exports (exports.js)
    'v2.kivo.export.actionFailed': 'The action could not be completed.',
    'v2.kivo.export.pdfNote':
      'Contents: cover page with risk class, role and key figures (operative, preparatory and voluntary items), system description, classification, decision path, obligations review with evidence, fundamental rights impact assessment with reference to the DPIA, DORA and, in Appendix A, the provenance of the content.',
    'v2.kivo.export.pdfNoteMeasures':
      'Contents: cover page with risk class, role and key figures (operative, preparatory and voluntary items), system description, classification, decision path, obligations review with evidence, measures, fundamental rights impact assessment with reference to the DPIA, DORA and, in Appendix A, the provenance of the content.',
    'v2.kivo.export.pdfDe': 'Download PDF (DE)',
    'v2.kivo.export.pdfEn': 'Download PDF (EN)',
    'v2.kivo.export.xlsxNote':
      'Sheets: Overview, User inputs, Decision path, Obligations, Requirements (control ID, attestation, legal layer, evidence), Control history, Provenance, Measure scope and register, FRIA, DORA, Raw state.',
    'v2.kivo.export.jsonNote':
      'Schema eu-ai-act-state/v1: answers, path, result, checkmarks, attestations, evidence, FRIA, provenance, measures block.',
    'v2.kivo.export.importNote':
      '.json, up to 32 MB, schema check, replace dialog. Deviations appear as the banner “Classification review required”.',
    'v2.kivo.export.flowchartNote':
      'Image of the decision path as SVG or PNG.',
    'v2.kivo.export.importNotJson': 'Please select a .json file.',
    'v2.kivo.export.importTooLarge': 'The file exceeds the supported maximum of 32 MB.',
    'v2.kivo.export.importInvalidJson': 'The file does not contain valid JSON.',
    'v2.kivo.export.importNoStatus': 'The file does not contain an EU AI Act status.',
    'v2.kivo.export.importRestorePoint':
      'The current state is kept while this browser tab is open. To bring it back, open “Exports & reports” and choose “Restore state before import” at “Import status file”.',
    'v2.kivo.export.restoreBefore': 'Restore state before import',
    'v2.kivo.export.restoreBeforeText':
      'The EU AI Act Check of this assessment is replaced by the state before the import of {date}. Entries you have made in the EU AI Act Check since the import are lost.',
    'v2.kivo.export.restoreBeforeConfirm': 'Restore',
    'v2.kivo.export.restoreBeforeDone': 'The state before the import has been restored.',

    // Classification view (einstufung.js)
    'v2.kivo.ein.eyebrow': 'EU AI Act Check under Regulation (EU) 2024/1689',
    'v2.kivo.ein.intro':
      'Answer the question tree. After each answer, the panel on the right shows how class, roles, notes and obligations change.',
    'v2.kivo.ein.quarantined.one':
      'One answer was not applied (hidden, invalid or not applicable) and has been logged.',
    'v2.kivo.ein.quarantined.other':
      '{n} answers were not applied (hidden, invalid or not applicable) and have been logged.',
    'v2.kivo.ein.phasesAria': 'Phases of the question tree',
    'v2.kivo.ein.openResult': 'Open result',
    'v2.kivo.ein.reopenPhaseTitle':
      'Open phase: your answers stay preselected; later answers are applied again after “Next” as long as the questions still apply.',
    'v2.kivo.ein.clearsOthers': 'clears the others',
    'v2.kivo.ein.hr5YesSelected':
      'Selection “Significant risk or profiling exists”: Next is enabled, the exception does not apply.',
    'v2.kivo.ein.hr5ListAria': 'Status of the exception conditions',
    'v2.kivo.ein.hr5NoSignificantRisk': 'no significant risk',
    'v2.kivo.ein.hr5NoProfiling': 'no profiling',
    'v2.kivo.ein.hr5Documented': 'assessment documented',
    'v2.kivo.ein.revisitTitle': 'You are reviewing an earlier answer.',
    'v2.kivo.ein.prohibitionStarted':
      'Since your classification, prohibitions have started to apply whose conditions your answers meet. The result was recalculated. Review and confirm the answers before relying on it.',
    'v2.kivo.ein.revisitText.one':
      'One later answer is kept. After “Next” it is applied again as long as the question tree still asks the question and still offers the answer. Otherwise the question is asked again.',
    'v2.kivo.ein.revisitText.other':
      '{n} later answers are kept. After “Next” they are applied again as long as the question tree still asks the question and still offers the answer. Otherwise the question is asked again.',
    'v2.kivo.ein.revisitCancel': 'End review, restore previous state',
    'v2.kivo.ein.addedTitle': 'This question or some of its answers are new.',
    'v2.kivo.ein.keptTitle': 'Your review of an earlier answer is still open.',
    'v2.kivo.ein.confirmRole':
      'You changed your role. This earlier answer still names the role “{role}”. Change the selection or confirm it with “Next”.',
    'v2.kivo.ein.ruleChangeTitle': 'The classification rules have changed.',
    'v2.kivo.ein.ruleChangeText':
      'Your answers and ticks stay as they are. The same answers now lead to a different result. Please check and confirm it.',
    'v2.kivo.ein.ruleChangeClass': 'Result: previously “{before}”, now “{after}”',
    'v2.kivo.ein.ruleChangeConfirm': 'Confirm changed result',
    'v2.kivo.ein.flagTitle':
      'Flag the question for a follow-up. Note only, no effect on the classification.',
    'v2.kivo.ein.flagged': 'Flagged',
    'v2.kivo.ein.flag': 'Not sure, flag it',
    'v2.kivo.ein.reconfirm':
      'The earlier answer is preselected. It only applies once you confirm it with “Next”; the classification must be reviewed after the import.',
    'v2.kivo.ein.selectFirst': 'Please make a valid selection first.',
    'v2.kivo.ein.roleFromProfile':
      'Preselected from the role in System info: {role}. You can change the selection.',
    'v2.kivo.ein.purposeHint': 'These details from System info concern the question:',
    'v2.kivo.ein.purposeUnanswered':
      'These details from System info do not match all of your answers. Check both.',
    'v2.kivo.ein.replayed.one': 'One earlier answer was applied again.',
    'v2.kivo.ein.replayed.other': '{n} earlier answers were applied again.',
    'v2.kivo.ein.citedNorms': 'Cited provisions:',
    'v2.kivo.ein.doneHint':
      'Review or change answers: select an answer in the path on the right or a phase at the top. Your other answers are kept and applied again as long as the questions still apply.',
    'v2.kivo.ein.openResultObligations': 'Open result & obligations',
    'v2.kivo.effect.interimClass': 'Interim class: ',
    'v2.kivo.effect.interimResult': 'Interim result: ',
    'v2.kivo.effect.finalClass': 'Class: ',
    'v2.kivo.effect.finalResult': 'Result: ',
    'v2.kivo.effect.highRiskFound': ' identified',
    'v2.kivo.effect.roleAdded': 'Role added: ',
    'v2.kivo.effect.roleRemoved': 'Role removed: ',
    'v2.kivo.effect.groupAdded': '+ Obligation group ',
    'v2.kivo.effect.groupRemoved': '− Obligation group ',
    'v2.kivo.effect.note': 'Note: ',
    'v2.kivo.effect.titleQuestion': 'Effect of your answer to “{title}”',
    'v2.kivo.effect.titleId': 'Effect of your answer to {id}',
    'v2.kivo.effect.noChange':
      'No change to class, roles, obligations or notes; the path continues.',
    'v2.kivo.effect.noChangeDone': 'No change to class, roles, obligations or notes.',
    'v2.kivo.effect.noChangeOpen':
      'The path continues. What changes in the result is settled once the open questions are answered.',
    'v2.kivo.effect.measures.one':
      'One measure in the register belongs to an obligation that no longer applies. Check whether you want to continue it.',
    'v2.kivo.effect.measures.other':
      '{n} measures in the register belong to obligations that no longer apply. Check whether you want to continue them.',
    'v2.kivo.effect.unasked.one':
      'One earlier answer is not needed on this path. It is applied again when a correction brings its question back.',
    'v2.kivo.effect.unasked.other':
      '{n} earlier answers are not needed on this path. They are applied again when a correction brings their questions back.',
    'v2.kivo.link.dropped': 'no longer applies under the current classification',
    'v2.kivo.live.prohibitedPractice': 'Prohibited practice',
    'v2.kivo.live.systemicRisk': 'Systemic risk (Art. 51)',
    'v2.kivo.live.art50Functions': 'Functions with transparency obligations: {n}',
    'v2.kivo.live.art2Exclusions': 'Exclusions from scope: {n}',
    'v2.kivo.live.aria': 'Live classification',
    'v2.kivo.live.provisional': 'Provisional classification',
    'v2.kivo.live.completed': 'completed',
    'v2.kivo.live.stillOpen':
      'Still open: {sections}. The class shows what the final rule would produce from the answers so far; the open questions can still change it.',
    'v2.kivo.live.precedence': 'Order of the risk classes',
    'v2.kivo.live.withoutClass': ' (shown without a class)',
    'v2.kivo.live.rolesCumulative': 'Roles (cumulative)',
    'v2.kivo.live.groupsSoFar': 'Obligation groups so far ({n})',
    'v2.kivo.live.pathSoFar': 'Path so far',
    'v2.kivo.live.pathHint': 'Select an answer to review it',
    'v2.kivo.cat.highRiskOnly': 'high risk only',
    'v2.kivo.cat.roleOnly': 'only for role: {roles}',
    'v2.kivo.cat.hiddenPersonalUse': 'hidden for personal use',
    'v2.kivo.cat.intro':
      'Reference only, no effect. The question tree decides which question comes next based on your answers; options with a rule are only offered in the matching context.',
    'v2.kivo.cat.questionCount.one': ', {n} question',
    'v2.kivo.cat.questionCount.other': ', {n} questions',
    'v2.kivo.cat.stateCurrent': 'current',
    'v2.kivo.cat.stateAnswered': 'answered',
    'v2.kivo.cat.stateNotReached': 'not reached yet',
    'v2.kivo.cat.optionCount': '{type}, {n} options',

    // Result & obligations view (pflichten.js)
    'v2.kivo.layer.all': 'All layers',
    'v2.kivo.layer.operative': 'Applicable now',
    'v2.kivo.layer.readiness': 'Applicable later',
    'v2.kivo.layer.optional': 'Voluntary',
    'v2.kivo.layer.superseded': 'Superseded',
    'v2.kivo.layerLabel.operative': 'applicable now',
    'v2.kivo.layerLabel.readiness': 'applicable later',
    'v2.kivo.layerLabel.optional': 'voluntary',
    'v2.kivo.layerLabel.superseded': 'superseded',
    'v2.kivo.pfl.intro':
      'Result of the classification and the obligations that follow from it as a work list: check off, add evidence, keep track of deadlines.',
    'v2.kivo.pfl.noResult': 'No result yet',
    'v2.kivo.pfl.running.one':
      'The classification is in progress (1 answer). Obligations only arise once the question tree is complete.',
    'v2.kivo.pfl.running.other':
      'The classification is in progress ({n} answers). Obligations only arise once the question tree is complete.',
    'v2.kivo.pfl.startHint':
      'Start the classification. Class, roles and obligations then appear here.',
    'v2.kivo.pfl.toClassification': 'Go to classification',
    'v2.kivo.head.systemicRisk': ', systemic risk (Art. 51)',
    'v2.kivo.head.sme': 'SME',
    'v2.kivo.head.smc': 'Small mid-cap enterprise',
    'v2.kivo.head.authorityRouting': 'Competent authorities',
    'v2.kivo.head.art111Transition': 'Transition rule under Art. 111',
    'v2.kivo.head.futureProhibited': 'Prohibited from 2 December 2026',
    'v2.kivo.practice.nciiGenerationOrManipulation':
      'Generating or manipulating intimate material without consent (Art. 5(1)(ba))',
    'v2.kivo.practice.csamGenerationOrManipulation':
      'Generating or manipulating child sexual abuse material (Art. 5(1)(bb))',
    'v2.kivo.head.operativeDone': '{checked} of {total} requirements met',
    'v2.kivo.head.noOperativeCurrentLaw': 'requirements applicable now',
    'v2.kivo.kpi.groups.one': 'Obligation group',
    'v2.kivo.kpi.groups.other': 'Obligation groups',
    'v2.kivo.kpi.open.one': 'requirement open',
    'v2.kivo.kpi.open.other': 'requirements open',
    'v2.kivo.kpi.operativeMet': '{checked} of {total} requirements met',
    'v2.kivo.kpi.operativeItems': 'requirements applicable now',
    'v2.kivo.kpi.readiness': 'requirements applicable later',
    'v2.kivo.kpi.readinessOrOpen': 'requirements with later or open applicability',
    'v2.kivo.kpi.optional': 'voluntary requirements',
    'v2.kivo.kpi.reattest': 'to reconfirm',
    'v2.kivo.kpi.sourcesReview': 'sources to review',
    'v2.kivo.kpi.overdue.one': 'obligation group already applies, not yet met',
    'v2.kivo.kpi.overdue.other': 'obligation groups already apply, not yet met',
    'v2.kivo.filter.all': 'All',
    'v2.kivo.filter.open': 'Open',
    'v2.kivo.filter.done': 'Done',
    'v2.kivo.filter.status': 'Status',
    'v2.kivo.filter.layer': 'Layer',
    'v2.kivo.filter.searchPlaceholder': 'Search obligations or requirements …',
    'v2.kivo.filter.searchAria': 'Search obligations',
    'v2.kivo.filter.noMatch': 'No requirement matches the filter.',
    'v2.kivo.filter.reset': 'Reset filters',
    'v2.kivo.obl.noGroups':
      'This classification results in no obligation groups (for example, out of scope or excluded).',
    'v2.kivo.obl.layerOperative': 'applicable now {checked}/{total}',
    'v2.kivo.obl.layerReadiness': 'applicable later {checked}/{total}',
    'v2.kivo.obl.layerStartOpen': 'fulfilled {checked}/{total}',
    'v2.kivo.obl.layerOptional': 'voluntary {checked}/{total}',
    'v2.kivo.obl.voluntaryOnlyTitle':
      'This group contains voluntary requirements only. It does not count toward the completion rate.',
    'v2.kivo.obl.voluntaryOnly': 'voluntary requirements only ({checked} of {total})',
    'v2.kivo.obl.noItemsTitle':
      'This group has no open requirements under current law. It counts as not applicable, not as done.',
    'v2.kivo.obl.noItems': 'no requirements under current law',
    'v2.kivo.obl.supersededSummary': 'Superseded requirements ({n}), history',
    'v2.kivo.obl.supersededSince':
      'superseded since the entry into force of Regulation (EU) 2026/1744',
    'v2.kivo.obl.previouslyChecked': 'previously checked',
    'v2.kivo.item.from': ' from {date}',
    'v2.kivo.item.attested': 'confirmed {date}',
    'v2.kivo.item.attestedBy': 'confirmed {date}, {actor}',
    'v2.kivo.tracker.noOperative': 'no requirements applicable now',
    'v2.kivo.tracker.progress': '{checked} of {total} done, {open}',
    'v2.kivo.tracker.noOperativeText':
      'Under current law, this classification has no requirements applicable now.',
    'v2.kivo.tracker.transferTitle':
      'The open requirements are listed in the register under “From open checkpoints” (source: EU AI Act obligations).',
    'v2.kivo.tracker.transfer': 'Transfer open requirements',
    'v2.kivo.tracker.noOpen': 'No open requirements.',
    'v2.kivo.tracker.voluntaryOnly': 'voluntary only',
    'v2.kivo.timeline.today': 'Today, {date}',
    'v2.kivo.timeline.title': 'Deadline timeline',
    'v2.kivo.timeline.calendar': 'Statutory deadlines',
    'v2.kivo.timeline.noDeadline.one':
      'One group without an individual deadline: {status} or legal review.',
    'v2.kivo.timeline.noDeadline.other':
      '{n} groups without an individual deadline: {status} or legal review.',
    'v2.kivo.timeline.startOpen': 'Start date open: {groups}.',
    'v2.kivo.dsfa.notAssessed': 'not assessed yet',
    'v2.kivo.dsfa.eyebrow': 'Data protection impact assessment',
    'v2.kivo.dsfa.view': 'View in GDPR Check',
    'v2.kivo.fria.eyebrow': 'Fundamental rights impact assessment under Art. 27',
    'v2.kivo.fria.applicable': 'applicable since {date}',
    'v2.kivo.fria.applicableLater': 'applies from {date}',
    'v2.kivo.fria.pending': 'review pending',
    'v2.kivo.fria.answerQuestion': 'Answer the question on the area of use',
    'v2.kivo.fria.notRequired':
      'This classification does not require a fundamental rights impact assessment (it applies to deployers of a qualifying high-risk AI system under Annex III).',
    'v2.kivo.fria.elements': '{n}/6 elements',
    'v2.kivo.fria.dpiaLink': 'Link to the DPIA (Art. 27(4)): ',
    'v2.kivo.fria.dpiaNoLink':
      'no structured link recorded; appears in the PDF, Excel and Word files.',
    'v2.kivo.dora.eyebrow': 'Digital operational resilience in the financial sector (DORA)',
    'v2.kivo.crosswalk.eyebrow': 'Dual regulation EU AI Act and GDPR',
    'v2.kivo.crosswalk.articles': 'Art. {aiAct} ↔ GDPR Art. {gdpr}',
    'v2.kivo.crosswalk.covered': 'EU AI Act side covered',
    'v2.kivo.crosswalk.compare': 'Compare in GDPR Check',
    'v2.kivo.path.summary.one': '{label} ({n} step)',
    'v2.kivo.path.summary.other': '{label} ({n} steps)',
    'v2.kivo.exports.all': 'All exports and reports',
    'v2.kivo.formats.annex':
      'Technical documentation under Annex IV, also in OSCAL format (Open Security Controls Assessment Language), and deployer dossier under Art. 26; for a non-matching risk class, a record of non-applicability',
    'v2.kivo.formats.annexEvidence':
      'Link evidence to each Annex IV item (as a reference, without files)',
    'v2.kivo.formats.combinedJson':
      'Full export (JSON) of all modules with Annex IV evidence (without provenance details)',
    'v2.kivo.formats.evidenceBundle':
      'Evidence package (ZIP) with PDF, Excel file, status file, provenance details and checksums, with a verification function',
    'v2.kivo.restart.hint':
      'Deletes answers, path, checkmarks, evidence and confirmations. The content of the fundamental rights impact assessment is kept.',
    'v2.kivo.catalog.intro':
      'Reference: which obligation groups exist, who they apply to and which requirements they contain. You check requirements off in the work list above as soon as a group applies to you.',
    'v2.kivo.catalog.appliesTo': 'Applies to: {roles}, deadline: {deadline}',
    'v2.kivo.catalog.superseded': 'superseded',
    'v2.kivo.catalog.voluntary': 'voluntary',
    'v2.kivo.catalog.evidence': 'Evidence',
    // Display texts
    'v2.kivo.cat.layerOnlyCurrentLaw': 'only under the law without the amending regulation',
    'v2.kivo.cat.layerOnlyInForce': 'only with amending Regulation (EU) 2026/1744',
    'v2.kivo.cat.summary': 'All {n} questions of the question tree with their answer options',
    'v2.kivo.cat.stateNotOnPath': 'not asked for your answers',
    'v2.kivo.ref.summary':
      'All possible notes ({notes}), high-risk bases ({bases}) and roles ({roles}) of the classification',
    'v2.kivo.legalStatus.layerInForce': 'amending regulation in force',
    'v2.kivo.legalStatus.layerCurrent': 'current law without the amending regulation',
    'v2.kivo.head.art63Exception': 'Art. 6(3) exception applies',
    'v2.kivo.head.craPresumption': 'Cyber Resilience Act presumption (Art. 15)',
    'v2.kivo.ein.hr5Ground': 'at least one ground under points (a) to (d)',
    'v2.kivo.obl.layerSuperseded.one': '1 superseded requirement',
    'v2.kivo.obl.layerSuperseded.other': '{n} superseded requirements',
    'v2.kivo.obl.layerSupersededTitle':
      'Amending Regulation (EU) 2026/1744 replaced these requirements. They no longer count toward completion; their history is shown at the bottom of the expanded card.',
    'v2.kivo.obl.ruledOutTitle':
      'According to your answer in the classification, this exception does not apply. The requirement is therefore not counted.',
    'v2.kivo.obl.allSuperseded':
      'All requirements of this group have been superseded by the amended text. The history remains below and in the Excel and Word files.',
    'v2.kivo.item.attestationTitle':
      'Confirmed for: {legalLayer}, layer {layer}, applicable from {from}',
    'v2.kivo.timeline.topic.prohibitedPractices': 'Prohibited practices (Art. 5)',
    'v2.kivo.timeline.topic.prohibitedNciiCsamTransition':
      'New prohibitions on non-consensual intimate content and child sexual abuse material',
    'v2.kivo.timeline.topic.aiLiteracy': 'AI literacy (Art. 4)',
    'v2.kivo.timeline.topic.gpaiObligations': 'Obligations for general-purpose AI models',
    'v2.kivo.timeline.topic.governanceAuthorities': 'Governance and competent authorities',
    'v2.kivo.timeline.topic.transparencyRules': 'Transparency obligations (Art. 50)',
    'v2.kivo.timeline.topic.generalApplication': 'General application of the regulation',
    'v2.kivo.timeline.topic.omnibusEntryIntoForce':
      'Entry into force of amending Regulation (EU) 2026/1744',
    'v2.kivo.timeline.topic.highRiskArticle6OneCurrentLaw':
      'High risk under Art. 6(1), deadline without the amending regulation',
    'v2.kivo.timeline.topic.highRiskCertainAreasPoliticalAgreement':
      'High-risk AI systems under Annex III',
    'v2.kivo.timeline.topic.highRiskProductIntegratedPoliticalAgreement':
      'High-risk AI systems in products under Annex I',
    'v2.kivo.timeline.topic.transparencyMarkingGracePeriod':
      'Marking of synthetic content: transition period for systems placed on the market before 2\u00a0August\u00a02026',
    'v2.kivo.dora.notApplicableText':
      'The Digital Operational Resilience Act (DORA) is relevant here only for high-risk AI systems under Annex III point 5(b), creditworthiness, or point 5(c), life and health insurance.',
    'v2.kivo.dora.noEvidenceHere':
      "The application provides no evidence for this requirement here. Document it with your organization's records.",
    'v2.kivo.formats.docx':
      'Word report with classification, content provenance, decision path, obligations, evidence and fundamental rights impact assessment',
    'v2.kivo.formats.docxMm':
      'Word report with classification, content provenance, decision path, obligations, evidence, measures and fundamental rights impact assessment',
    'v2.kivo.formats.mapping': 'Field-mapped export (CSV or JSON) with your own profiles',
    'v2.kivo.formats.projectFile':
      'Project file with the complete EU AI Act Check status (in the project menu)',
    'v2.kivo.formats.projectFilePackage':
      'Project file and assessment package with the complete EU AI Act Check status (in the project menu)',
    'v2.kivo.formats.summary': 'More formats with EU AI Act Check content',
    'v2.kivo.catalog.summary':
      'Look up all obligation groups of the EU AI Act ({groups} groups, {n} requirements)',
    'v2.kivo.catalog.groupCountPlain.one': '1 requirement',
    'v2.kivo.catalog.groupCountPlain.other': '{n} requirements',
    'v2.kivo.catalog.deadlineByClass': 'depends on the classification',
    'v2.kivo.catalog.introEmpty':
      'Reference: which obligation groups exist, who they apply to and which requirements they contain. Once the classification is complete, the groups that apply to you appear above as a work list to check off.',
    'v2.kivo.live.emptyHint':
      'After your first answer, this column shows the provisional class, your roles and the decision path.',
    'v2.kivo.catalog.groupCount.one': '1 requirement, {evidence} with evidence',
    'v2.kivo.catalog.groupCount.other': '{n} requirements, {evidence} with evidence',
    'v2.kivo.export.importContents1': 'Answers and decision path of the classification',
    'v2.kivo.export.importContents2': 'Result with met requirements and confirmations',
    'v2.kivo.export.importContents3': 'Evidence for the requirements',
    'v2.kivo.export.importContents4':
      'Fundamental rights impact assessment, if the file contains one',
    'v2.kivo.export.flowchartContents1': 'Every answered step with number, question and answer',
    'v2.kivo.export.flowchartContents2': 'Result with risk class',
    'v2.kivo.export.flowchartContents3': 'Either as vector graphic (SVG) or raster image (PNG)',
    // Result sentence, review block, legal status, timeline, intro
    'v2.kivo.head.sumGroups.one': '1 obligation group assigned, {now} applicable now',
    'v2.kivo.head.sumGroups.other': '{n} obligation groups assigned, {now} applicable now',
    'v2.kivo.head.sumOpen.one': '1 requirement open',
    'v2.kivo.head.sumOpen.other': '{n} requirements open',
    'v2.kivo.head.sumNoneOpen': 'all requirements applicable now are met',
    'v2.kivo.head.sumLate.one': 'the deadline already applies to 1 obligation group',
    'v2.kivo.head.sumLate.other': 'the deadline already applies to {n} obligation groups',
    'v2.kivo.item.reattestGuidelines':
      'Reason: the Commission formally adopted the guidelines on Art. 50 on 5 November 2026 (OJ C/2026/6005 of 12 November 2026). They contain only editorial changes compared with the previous version. Your tick and your evidence remain stored; reconfirm the requirement once.',
    'v2.kivo.item.reattestButton': 'Reconfirm',
    'v2.kivo.review.summary': 'To review ({n})',
    'v2.kivo.review.reattest.one':
      'Reconfirm 1 requirement because the legal status or the requirement changed',
    'v2.kivo.review.reattest.other':
      'Reconfirm {n} requirements because the legal status or the requirement changed',
    'v2.kivo.timeline.superseded': 'superseded by Regulation (EU) 2026/1744',
    'v2.kivo.timeline.art111Note':
      'For high-risk systems placed on the market or put into service before the cut-off date, the obligations generally apply only after a significant change in their design. If they are intended to be used by public authorities, providers and deployers must in any case meet the requirements by 2 August 2030.',
    'v2.kivo.ein.wizardTitle': 'How the classification works',
    'v2.kivo.ein.wizardIntro':
      'The EU AI Act Check guides you question by question through Regulation (EU) 2024/1689 and determines the risk class, roles and the obligations that apply to your organization.',
    'v2.kivo.ein.undetermined.one': '1 answer is not yet determined',
    'v2.kivo.ein.undetermined.other': '{n} answers are not yet determined',
    'v2.kivo.ein.doneOpenTitle.one': 'Assessment complete, 1 answer open.',
    'v2.kivo.ein.doneOpenTitle.other': 'Assessment complete, {n} answers open.',
    'v2.kivo.status.completedOpen.one': 'completed, 1 answer open',
    'v2.kivo.status.completedOpen.other': 'completed, {n} answers open',
    'v2.kivo.section.rules': 'Obligations and exceptions',
    // PDF report of the EU-KI-VO-Check (v2 builds only): module name, no "step 5", no abbreviations.
    // The *V2 keys are read only when the v2 interface passes its wording (options.v2Copy).
    'pdf.v2.aiact.docType': 'EU AI Act Check report',
    'pdf.v2.aiact.title':
      'Classification and obligations under the EU AI Act (Regulation (EU) 2024/1689)',
    'pdf.v2.aiact.footerBasis': 'EU AI Act (Regulation (EU) 2024/1689)',
    'pdf.v2.aiact.secClassification': 'Classification under the EU AI Act',
    'pdf.v2.aiact.verdictUnclassifiedBody':
      'The classification under the EU AI Act has not been completed yet. Complete the classification in the EU AI Act Check before this report can make reliable statements about risk class and obligations.',
    'pdf.v2.aiact.pathEmpty':
      'No decision path documented. The classification in the EU AI Act Check has not been completed yet.',
    'pdf.v2.aiact.kpiProgressQual': '{0} of {1} requirements',
    'pdf.v2.aiact.kpiOpen': 'Open requirements',
    'pdf.v2.aiact.chipFriaDocumented': 'Fundamental rights impact assessment documented',
    'pdf.v2.aiact.chipFriaRequired':
      'Fundamental rights impact assessment required, not documented',
    'pdf.v2.aiact.chipFriaPending': 'Fundamental rights impact assessment: applicability open',
    'pdf.v2.aiact.chipFriaStale':
      'Fundamental rights impact assessment: content kept, obligation lapsed',
    'pdf.v2.aiact.secFria': 'Fundamental rights impact assessment (Art. 27)',
    'pdf.v2.aiact.friaPendingTitle': 'Fundamental rights impact assessment obligation still open',
    'pdf.v2.aiact.friaPendingBody':
      'The system falls into an Annex III area where the fundamental rights impact assessment obligation depends on the self-declaration regarding public tasks. This question is still unanswered, so the obligation has not been conclusively determined yet.',
    'pdf.v2.aiact.friaStaleTitle':
      'Fundamental rights impact assessment obligation lapsed under the current classification',
    'pdf.v2.aiact.friaMissingTitle':
      'Fundamental rights impact assessment required but not yet documented',
    'pdf.v2.aiact.friaMissingBody':
      'The fundamental rights impact assessment obligation under Art. 27 applies, but the six mandatory fields have not been fully documented yet. You document them in the EU AI Act Check under “Result & obligations”.',
    'pdf.v2.aiact.docInfoPack': 'Verification code of the legal content',
    'pdf.v2.aiact.highRiskUndetermined': 'not yet determined',
    'pdf.v2.aiact.layerSummaryV2':
      'Requirements applicable now: {0} of {1} met, applicable later: {2} of {3}, voluntary: {4} of {5}',
    'pdf.v2.aiact.deadlineReadinessV2': 'Deadline under Regulation (EU) 2026/1744',
    'pdf.v2.aiact.docInfoLegalAsOfV2': 'Legal status as of',
    'pdf.v2.aiact.docInfoSourcesV2': 'Legal sources evaluated',
    'pdf.v2.aiact.docInfoFindingsV2':
      'A review is pending for {0} legal sources. The structured audit export contains the details.',
  },
};
