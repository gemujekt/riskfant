/**
 * @file i18n/ui-v2/shell.js
 * DE/EN texts of the new interface, area "shell" (src/ui-v2/). Merged into UI_V2_MESSAGES by
 * src/i18n/ui-v2.js; parity and placeholders are checked by scripts/verify-i18n-completeness.mjs.
 * Keys: v2.shell.<topic>.<name>. Module names: DE KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
 * EN AI Risk Check, EU AI Act Check, GDPR Check (src/ui-v2/lib/module-names.js).
 */
export default {
  de: {
    'v2.shell.help.contents': 'Inhalt',
    'v2.shell.keys.intro':
      'Diese Tastenkürzel gelten überall, solange kein Eingabefeld aktiv ist. Auf einem Mac steht Cmd für Strg.',
    'v2.shell.keys.search': 'Suchen und springen',
    'v2.shell.keys.layout':
      'Navigation aus- und wieder einblenden; bei maximierter Arbeitsfläche Kopfzeile und Navigation einblenden',
    'v2.shell.keys.version': 'Version speichern',
    'v2.shell.keys.views': 'Vorherige oder nächste Ansicht',
    'v2.shell.keys.esc': 'Dialog oder Menü schließen',
    'v2.shell.keys.help': 'Diese Übersicht öffnen',
    'v2.shell.keys.threatList': 'In der Bedrohungsliste zur vorherigen oder nächsten Bedrohung',
    'v2.shell.keys.space': 'Leertaste',
    'v2.shell.keys.multi': 'Bedrohung für eine gemeinsame Entscheidung markieren',
    'v2.shell.keys.enter': 'Eingabe',
    'v2.shell.keys.toDetail': 'Von der Liste zur Bewertung der gewählten Bedrohung',
    'v2.shell.help.exportsAcross': 'Modulübergreifend',
    'v2.shell.language.choose': 'Sprache wählen',
    'v2.shell.language.active': 'aktiv',
    'v2.shell.language.unsavedTitle': 'Sprache wechseln?',
    'v2.shell.language.unsavedText':
      'Es gibt Eingaben, die noch nicht gespeichert sind. Beim Wechsel der Sprache gehen diese Eingaben verloren.',
    'v2.shell.language.unsavedConfirm': 'Sprache wechseln',

    // Common
    'v2.shell.common.cancel': 'Abbrechen',
    'v2.shell.common.close': 'Schließen',
    'v2.shell.common.confirm': 'Bestätigen',
    'v2.shell.common.back': 'Zurück',
    'v2.shell.common.next': 'Weiter',
    'v2.shell.common.newAssessment': 'Neues Assessment',
    'v2.shell.common.notAvailable': 'keine Angabe',
    // One wording of the orientation notice for the overview and all three checks (modules reference
    // this key instead of their own notice texts).
    'v2.shell.common.orientationNotice':
      'Orientierungshilfe zur Selbsteinschätzung. Keine Rechts- oder Fachberatung und keine verbindliche Konformitätsbestimmung.',

    // Frame, header bar and navigation rail
    'v2.shell.frame.skipToContent': 'Zum Inhalt springen',
    'v2.shell.frame.viewError': 'Fehler in der Ansicht: {message}',
    'v2.shell.frame.unknownAddress':
      'Die Adresse „{path}“ gibt es in dieser Anwendung nicht. Die Systemübersicht wurde geöffnet.',
    'v2.shell.layout.restoreTitle': 'Kopfzeile und Navigation wieder einblenden (Strg+B)',
    'v2.shell.layout.restore': 'Kopfzeile und Navigation einblenden',
    'v2.shell.layout.hideNavShortcut': 'Navigation ausblenden (Strg+B)',
    'v2.shell.layout.showNavShortcut': 'Navigation einblenden (Strg+B)',
    'v2.shell.layout.hideNav': 'Navigation ausblenden',
    'v2.shell.layout.showNav': 'Navigation einblenden',
    'v2.shell.layout.maximizeTitle':
      'Arbeitsfläche maximieren: Kopfzeile und Navigation ausblenden',
    'v2.shell.layout.maximize': 'Arbeitsfläche maximieren',
    'v2.shell.layout.hiddenToast':
      'Kopfzeile und Navigation sind ausgeblendet. Unten links oder mit Strg+B blenden Sie sie wieder ein.',
    'v2.shell.top.openSystemInfo': 'Systeminfo öffnen',
    'v2.shell.top.openSystemInfoFor': 'Systeminfo zu „{name}“ öffnen',
    'v2.shell.top.system': 'System',
    'v2.shell.top.searchHint': 'Bedrohung, Frage, Pflicht oder Maßnahme suchen …',
    'v2.shell.top.searchHintShort': 'Suchen …',
    'v2.shell.top.measuresAria': 'Maßnahmen-Register: {status}',
    'v2.shell.top.measuresRegister': 'Maßnahmen-Register',
    'v2.shell.top.measures': 'Maßnahmen',
    'v2.shell.top.project': 'Projekt',
    'v2.shell.top.language': 'Sprache',
    'v2.shell.top.theme': 'Hell/Dunkel',
    'v2.shell.top.helpShortcut': 'Hilfe & Anleitung (?)',
    'v2.shell.save.saving': 'Wird gespeichert …',
    'v2.shell.save.failed': 'Automatisches Speichern fehlgeschlagen',
    'v2.shell.save.saved': 'Automatisch gespeichert',
    'v2.shell.nav.group.systemRecord': 'Systemprofil',
    'v2.shell.nav.group.threatAnalysis': 'KI-Risiko-Check',
    'v2.shell.nav.group.euAiAct': 'EU-KI-VO-Check',
    'v2.shell.nav.group.dsgvo': 'DSGVO-Check',
    'v2.shell.nav.group.management': 'Steuerung',
    'v2.shell.nav.state.done': 'abgeschlossen',
    'v2.shell.nav.state.part': 'in Bearbeitung',
    'v2.shell.nav.state.attn': 'Prüfung nötig',
    'v2.shell.nav.state.open': 'offen',
    'v2.shell.footer.label': 'Fußzeile',
    'v2.shell.footer.version': 'Version {version}',
    'v2.shell.footer.legal': 'Rechtliche Informationen',

    // Project menu and version dialogs
    'v2.shell.project.sectionWork': 'Arbeitsstand',
    'v2.shell.project.saveVersion': 'Version speichern …',
    'v2.shell.project.saveVersionKbd': 'Strg S',
    'v2.shell.project.current': 'aktuell {version}',
    'v2.shell.project.history': 'Versionsverlauf',
    'v2.shell.project.historyEntriesOne': '{n} Eintrag',
    'v2.shell.project.historyEntriesOther': '{n} Einträge',
    'v2.shell.project.newAnalysis': 'Neues Assessment …',
    'v2.shell.project.sectionImport': 'Import',
    'v2.shell.project.importProjectFile': 'Projektdatei importieren …',
    'v2.shell.project.importCombined': 'Gesamtexport (JSON) importieren …',
    'v2.shell.project.sectionBackup': 'Sicherung',
    'v2.shell.project.backupRestore': 'Sichern & Wiederherstellen …',
    'v2.shell.project.entryWithFullBackup': '{action} & Vollsicherung …',
    'v2.shell.project.storageStatusFullBackup': 'Speicherstatus & Vollsicherung …',
    'v2.shell.project.exportProjectFile': 'Projektdatei exportieren',
    'v2.shell.project.importUsesShippedCatalog':
      'Das offene Assessment verwendet einen eigenen Bedrohungskatalog. Das importierte Assessment verwendet den Standardkatalog.',
    'v2.shell.project.exportPackage': 'Assessment-Paket exportieren …',
    'v2.shell.project.sectionPrivacy': 'Datenschutz',
    'v2.shell.project.clearAutosave': 'Automatisch gespeicherten Stand löschen …',
    'v2.shell.version.saveTitle': 'Version {version} speichern',
    'v2.shell.version.currentState': 'Aktueller Stand {version}.',
    'v2.shell.version.bumpWithFile':
      'Erhöht die Nebenversion, legt einen Eintrag im Versionsverlauf an und lädt zusätzlich eine Sicherungsdatei dieser Version herunter.',
    'v2.shell.version.bumpLocal':
      'Erhöht die Nebenversion und legt einen Eintrag im Versionsverlauf an (lokal, ohne Download).',
    'v2.shell.version.saveButton': 'Version {version} speichern',
    'v2.shell.version.noteRequired': 'Bitte eine Änderungsnotiz eingeben.',
    'v2.shell.version.savedWithFile':
      'Version {version} gespeichert und als Datei zum Download bereitgestellt.',
    'v2.shell.version.saved': 'Version {version} gespeichert.',
    'v2.shell.version.baselineKeep':
      'Diesen Stand als Vergleichsbasis festhalten. Spätere Änderungen sehen Sie im Vergleich gegen Version {version}.',
    'v2.shell.version.baselineReplace':
      'Diesen Stand als Vergleichsbasis festhalten. Das ersetzt die bisherige Vergleichsbasis ({previous}).',
    'v2.shell.version.baselineSource': 'Gespeicherte Version {version}',
    'v2.shell.version.baselineFailed':
      'Version {version} gespeichert. Die Vergleichsbasis konnte nicht festgehalten werden.',
    'v2.shell.history.isBaseline': 'Vergleichsbasis',
    'v2.shell.history.colActions': 'Aktionen',
    'v2.shell.history.sub':
      '{title}, aktuell {version}. Benannte Versionen mit Änderungsnotiz, neueste zuerst.',
    'v2.shell.history.colVersion': 'Version',
    'v2.shell.history.colDate': 'Datum',
    'v2.shell.history.colNote': 'Änderungsnotiz',
    'v2.shell.history.useAsBaseline': 'Vergleich öffnen',
    'v2.shell.history.current': 'aktuelle Version',
    'v2.shell.history.noNote': 'keine Notiz',
    'v2.shell.history.emptyTitle': 'Noch keine gespeicherten Versionen',
    'v2.shell.autosaveNote': 'Ihre Änderungen werden automatisch gespeichert.',
    'v2.shell.history.emptyText':
      'Speichern Sie eine Version mit Änderungsnotiz über „Projekt → Version speichern“ oder Strg+S.',
    'v2.shell.newAnalysis.keepTitle': 'Geöffnetes Assessment behalten?',
    'v2.shell.newAnalysis.keepPortfolio':
      '„{title}“ bleibt im Portfolio erhalten. Vorher können Sie es zusätzlich als Projektdatei sichern.',
    'v2.shell.newAnalysis.continueWithoutBackup': 'Ohne Sicherung weiter',
    'v2.shell.newAnalysis.saveAndContinue': 'Projektdatei sichern und weiter',
    'v2.shell.newAnalysis.startTitle': 'Neues Assessment starten?',
    'v2.shell.newAnalysis.startPortfolioText':
      'Es wird ein neues, leeres Assessment angelegt und geöffnet. Das bisherige Assessment bleibt unverändert im Portfolio.',
    'v2.shell.newAnalysis.start': 'Neues Assessment starten',
    'v2.shell.newAnalysis.createdPortfolio': 'Neues, leeres Assessment angelegt.',
    'v2.shell.newAnalysis.name': 'Name des neuen Assessments',
    'v2.shell.newAnalysis.ownCatalog':
      'Das offene Assessment verwendet einen eigenen Bedrohungskatalog. Mit welchem Katalog soll das neue beginnen?',
    'v2.shell.newAnalysis.keepCatalog': 'Aktuellen Katalog beibehalten',
    'v2.shell.newAnalysis.loadCatalog': 'Standardkatalog verwenden',
    'v2.shell.autosave.clearTitle': 'Automatisch gespeicherten Stand löschen?',
    'v2.shell.autosave.clearText':
      'Der Arbeitsstand „{title}“ wird aus dem Browser entfernt und durch ein leeres Assessment ersetzt. Sichern Sie ihn vorher als Projektdatei, wenn Sie ihn behalten möchten. Das lässt sich nicht rückgängig machen.',
    'v2.shell.autosave.deletePermanently': 'Endgültig löschen',
    'v2.shell.autosave.cleared':
      'Der automatisch gespeicherte Arbeitsstand wurde aus diesem Browser gelöscht.',

    // Storage status center
    'v2.shell.status.title': 'Speicherstatus & Sicherung',
    'v2.shell.status.neverExported': 'noch nie',
    'v2.shell.status.usageOne': '{size} ({n} Assessment)',
    'v2.shell.status.usageOther': '{size} ({n} Assessments)',
    'v2.shell.status.originUsage': '{used} von {quota} belegt',
    'v2.shell.status.persistGranted': 'ja, vom Browser zugesagt',
    'v2.shell.status.persistDenied': 'nein, bitte regelmäßig eine Sicherung herunterladen',
    'v2.shell.status.location': 'Speicherort',
    'v2.shell.status.locationValue': 'Nur in diesem Browser (Gerät und Profil)',
    'v2.shell.status.docVersion': 'Dokumentversion',
    'v2.shell.status.scope': 'Status geführt für',
    'v2.shell.status.scopePortfolio': 'dieses Portfolio-Assessment („{title}“)',
    'v2.shell.status.scopeSingle': 'diesen Einzel-Arbeitsstand',
    'v2.shell.status.storageSpace': 'Speicherplatz',
    'v2.shell.status.usage': 'Belegung',
    'v2.shell.status.browserStorage': 'Belegt im Browser insgesamt',
    'v2.shell.status.persistent': 'Vor Bereinigung durch den Browser geschützt',
    'v2.shell.status.measurePending': 'Datenumfang wird ermittelt …',
    'v2.shell.status.measured':
      'Geöffnetes Assessment {current}, alle Assessments zusammen {total}',
    'v2.shell.status.measureAction': 'Datenumfang ermitteln',
    'v2.shell.status.note':
      'Die Speicherung im Browser schützt die Daten nicht vor Personen, die Zugriff auf dieses Browserprofil haben.',

    // Quick search
    'v2.shell.search.title': 'Suchen und springen',
    'v2.shell.search.kindArea': 'Bereich',
    'v2.shell.search.noResults':
      'Keine Treffer. Gesucht wird in Bedrohungen, Fragen, Pflichten, Maßnahmen und Bereichen. Begriffe erklärt die Hilfe.',
    'v2.shell.search.toHelp': 'Hilfe öffnen',
    'v2.shell.search.words.uebersicht': 'Nächster Schritt; Stand der Freigabe',
    'v2.shell.search.words.system':
      'Systemprofil; Bedrohungskatalog; Eigene Bedrohungen; Zertifizierungen',
    'v2.shell.search.words.risiko.auswertung': 'Risikomatrix; Kennzahlen',
    'v2.shell.search.words.risiko.vergleich': 'Vergleichsbasis; Frühere Version',
    'v2.shell.search.words.kivo.einstufung': 'Risikoklasse',
    'v2.shell.search.words.dsgvo.bericht': 'DSFA-Ergebnis; Pflichtenstand; Abschluss',
    'v2.shell.search.words.freigabe': 'Freigabevermerk; Risiko akzeptieren; Auflagen',
    'v2.shell.search.words.massnahmen': 'Nachweis der Wirksamkeit; Überfällige Maßnahmen',
    'v2.shell.search.words.ueberpruefung':
      'Sicherheitsvorfall; Modellwechsel; Änderung melden; Termine',
    'v2.shell.search.words.export':
      'PDF-Bericht; Word-Bericht; Excel-Arbeitsmappe; CSV-Export; Nachweispaket; Freigabevermerk',
    'v2.shell.search.words.portfolio':
      'Neues Assessment; Importieren; Individualisierung; Portfolio-Profil; Sicherung & Speicher',
    'v2.shell.search.placeholder': 'z. B. „Prompt Injection“, „Art. 50“, „DSFA“, „Lieferanten“',

    // Website demo bar and summary
    'v2.shell.tour.showSummary': 'Zusammenfassung anzeigen',
    // Website tour of the new interface: no step numbers, navigation terms, own functions only.
    'v2.shell.tour.welcome.eyebrow': 'Willkommen',
    'v2.shell.tour.welcome.title': 'riskfant kennenlernen',
    'v2.shell.tour.welcome.body':
      'Diese Tour zeigt Ihnen in rund fünf Minuten eine vollständige KI-Risikobewertung am Beispiel eines autonomen Rechnungs- und Zahlungs-Agenten. Jeder Stopp öffnet die passende Ansicht. Mit den Pfeiltasten wechseln Sie die Stopps, Esc beendet die Tour.',
    'v2.shell.tour.system.body':
      'Hier beschreiben Sie das KI-System: Name, Verantwortliche, Zweck und Systemtyp. Diese Angaben sind die Grundlage für alle Bewertungen und Berichte.',
    'v2.shell.tour.threats.body':
      'Der mitgelieferte Katalog enthält typische KI-Bedrohungen, von Prompt Injection bis Shadow AI. Für jede relevante Bedrohung bewerten Sie das Risiko ohne Maßnahmen und mit den umgesetzten Maßnahmen. Im Beispiel ist eine Auswahl bereits vollständig bewertet.',
    'v2.shell.tour.results.body':
      'Die Auswertung verdichtet alle Bewertungen zu Risikomatrix, Restrisiko und den wichtigsten Handlungsfeldern. Alle Berichte erstellen Sie unter „{exports}“.',
    'v2.shell.tour.comparison.body':
      'Der Vergleich stellt zwei Bewertungsstände gegenüber und zeigt, was sich verändert hat. Im Beispiel ist ein früherer Stand als Vergleichsbasis hinterlegt; eigene Stände vergleichen Sie mit einer gespeicherten Projektdatei.',
    'v2.shell.tour.classification.body':
      'Die Einstufung führt Sie Frage für Frage durch die Verordnung (EU) 2024/1689 und leitet Risikoklasse, Rolle und Pflichten ab. Sie sehen jederzeit, welche Pflichten erfüllt sind und wo noch Handlungsbedarf besteht.',
    'v2.shell.tour.gdpr.body':
      'Hier beantworten Sie strukturierte Fragen zur Verarbeitung personenbezogener Daten und sehen, ob eine Datenschutz-Folgenabschätzung erforderlich ist. Auch hier sind die Antworten des Beispiels vollständig hinterlegt.',
    'v2.shell.tour.result.eyebrow': 'Ergebnis',
    'v2.shell.tour.result.title': 'Von der Erfassung zum Bericht',
    'v2.shell.tour.result.body':
      'Sie haben den vollständigen Ablauf gesehen. Alles läuft lokal in Ihrem Browser, ohne Server und ohne Datenübertragung. Öffnen Sie die Zusammenfassung oder erkunden Sie die Anwendung selbst.',

    // Help hub
    'v2.shell.help.title': 'Hilfe & Anleitung',
    'v2.shell.help.singleKeyToggle': 'Einzeltasten-Kürzel „/“ und „D“ aktivieren',
    'v2.shell.help.tabGuide': 'Schnellstart',
    'v2.shell.help.tabFaq': 'FAQ',
    'v2.shell.help.tabGlossary': 'Glossar',
    'v2.shell.help.tabKeys': 'Tastenkürzel',
    'v2.shell.help.tabTour': 'Geführte Tour',
    'v2.shell.help.deploymentFallback': 'Speicherhinweis (offline).',
    'v2.shell.help.glossarySearch': '{n} Begriffe durchsuchen',
    'v2.shell.help.glossaryCount': '{n} von {total} Begriffen im aktuellen Zuschnitt',
    'v2.shell.help.keyCtrl': 'Strg',
    'v2.shell.help.keyDelete': 'Entf',
    'v2.shell.help.scaleKeys':
      'In Bewertungsskalen: Stufe setzen, leeren, Fokus bewegen (nur im Fokus der Skala)',
    'v2.shell.help.search': 'Hilfe durchsuchen',
    'v2.shell.help.hits': '{n} Abschnitte mit Treffern',
    'v2.shell.help.hitsOne': '1 Abschnitt mit Treffern',
    'v2.shell.help.noHits': 'Keine Treffer. Versuchen Sie einen anderen Begriff.',
    'v2.shell.help.colExport': 'Export',
    'v2.shell.help.colFormat': 'Format',
    'v2.shell.help.group.start': 'Einstieg',
    'v2.shell.help.group.workflow': 'Arbeitsablauf',
    'v2.shell.help.group.data': 'Speichern und Exportieren',
    'v2.shell.help.group.faq': 'Häufige Fragen',
    'v2.shell.help.group.reference': 'Nachschlagen',

    // Module notices
    'v2.shell.module.noticeAccept': 'Hinweis gelesen und verstanden',
    'v2.shell.module.disclaimerTitle': 'Rechtlicher Hinweis: {module}',

    // Legal hub
    'v2.shell.legal.title': 'Rechtliche Informationen',
    'v2.shell.legal.thirdParty': 'Drittanbieter-Übersicht',
    'v2.shell.legal.thirdPartyDesc':
      'Komponenten mit Lizenz, Version und Einsatz; Komponentenliste (SBOM) und Schwachstellenbewertung (VEX).',
    'v2.shell.legal.licenseNotice': 'Lizenz (Apache 2.0)',
    'v2.shell.legal.licenseNoticeDesc': 'Lizenzhinweis, Markenhinweis und Herkunft der Inhalte.',
    'v2.shell.legal.imprint': 'Impressum',
    'v2.shell.legal.imprintDesc': 'Herausgeber, Kontakt, Vertretung.',
    'v2.shell.legal.privacy': 'Datenschutzhinweise',
    'v2.shell.legal.privacyDesc': 'Verantwortlichkeit, Zweck, Speicherung, Betroffenenrechte.',
    'v2.shell.legal.moduleNotice': 'Rechtlicher Hinweis: {module}',
    'v2.shell.legal.file.notice': 'Lizenzhinweise',
    'v2.shell.legal.file.license': 'Lizenztexte',
    'v2.shell.legal.file.sbom': 'Komponentenliste (SBOM)',
    'v2.shell.legal.file.vex': 'Schwachstellenbewertung (VEX)',
    'v2.shell.legal.moduleNoticeDesc': 'Rechtlicher Hinweis zum Modul, vollständig in vier Teilen.',
    'v2.shell.legal.footnote': 'Berichte tragen auf jeder Seite unten den Vermerk „{label}“.',
    'v2.shell.legal.footnoteBoth':
      'Berichte tragen auf jeder Seite unten den Vermerk „{label}“, englische Berichte den Vermerk „{other}“.',
    'v2.shell.legal.imprintUnavailable': 'Impressum nicht verfügbar: {message}',
    'v2.shell.legal.privacyUnavailable': 'Datenschutzhinweise nicht verfügbar: {message}',
    'v2.shell.legal.searchComponents': '{n} Komponenten durchsuchen',
    'v2.shell.legal.colComponent': 'Komponente',
    'v2.shell.legal.colVersion': 'Version',
    'v2.shell.legal.colLicense': 'Lizenz',
    'v2.shell.legal.colScope': 'Einsatz',
    'v2.shell.legal.file': 'Datei',
    'v2.shell.legal.format': 'Format',
    'v2.shell.legal.reference': 'Bezug',
    'v2.shell.legal.vexReference': 'Gehört zur Seriennummer der {file}',
    'v2.shell.legal.componentCount': '{n} Komponenten',
    'v2.shell.supplyChain.docsPrefix': 'Lizenzhinweise in Kurzform: ',
    'v2.shell.supplyChain.docsMiddle': '. Vollständige Lizenztexte: ',
    'v2.shell.supplyChain.docsSuffix': '. Maschinenlesbare Stückliste der Softwarekomponenten: ',
    'v2.shell.supplyChain.embeddedDocs': 'In dieser Anwendung enthalten:',
    'v2.shell.supplyChain.sbomDownload': 'Komponentenliste (SBOM) herunterladen',
    'v2.shell.supplyChain.vexDownload': 'Schwachstellenbewertung (VEX) herunterladen',
    'v2.shell.supplyChain.embeddedMissing':
      'In diesem Entwicklungsstand sind keine Komponentenliste und keine Schwachstellenbewertung eingebettet.',
    'v2.shell.supplyChain.integrityHint':
      'Über die Prüfsummen des Auslieferungspakets lässt sich prüfen, dass die Anwendungsdatei unverändert ist.',

    // Data deletion
    'v2.shell.deletion.scope':
      'Gelöscht wird nur der Arbeitsbereich dieser Anwendung in diesem Browser. Heruntergeladene Dateien und Arbeitsdateien auf dem Datenträger bleiben erhalten.',
    'v2.shell.deletion.exportFirst': 'Vorher eine vollständige Sicherung herunterladen',
    'v2.shell.deletion.fullBackupAllDone': 'Vollsicherung aller Assessments heruntergeladen.',
    'v2.shell.deletion.fullBackupDownload': 'Vollsicherung herunterladen',
    'v2.shell.deletion.continueToConfirm': 'Weiter zur Bestätigung',
    'v2.shell.deletion.notRestorable':
      'Aus der Vollsicherung nicht wiederherstellbar sind diese Assessments:',
    'v2.shell.deletion.notRestorableHint':
      'Sichern Sie sie zusätzlich als Projektdatei oder mit der Notfallsicherung unter „Sichern & Wiederherstellen“.',
    'v2.shell.deletion.ackNotRestorable':
      'Mir ist bewusst, dass die genannten Assessments nach dem Löschen verloren sind, wenn ich sie nicht anders gesichert habe.',
    'v2.shell.deletion.confirmHeading': 'Alle lokalen Daten endgültig löschen?',
    'v2.shell.deletion.confirmWarning':
      'Diese Aktion entfernt alle oben genannten Daten aus diesem Browser. Ohne vollständige Sicherung ist das nicht wiederherstellbar.',
    'v2.shell.deletion.ack':
      'Mir ist bewusst, dass ohne vollständige Sicherung Daten verloren gehen.',
    'v2.shell.deletion.ackRequired': 'Bitte bestätigen Sie zuerst den Hinweis.',
    'v2.shell.deletion.failedHeading': 'Löschen nicht vollständig',
    'v2.shell.deletion.failedBody':
      'Nicht alle Daten konnten gelöscht werden. Die Anwendung startet neu; prüfen Sie danach den Stand.',
    'v2.shell.deletion.reload': 'Neu laden',

    // State catalog
    // Boot recovery screen (copy of src/portfolio/boot-recovery-screen.js COPY, not importable)

    // Toasts and dialogs (services)
    'v2.shell.toast.undone': 'Aktion rückgängig gemacht',
    'v2.shell.toast.undoneKept':
      'Nicht rückgängig gemacht: Der Eintrag wurde seither geändert.',
    'v2.shell.toast.undo': 'Rückgängig',
    'v2.shell.confirm.noteRequired': 'Bitte eine Notiz eingeben.',
  },
  en: {
    'v2.shell.help.contents': 'Contents',
    'v2.shell.keys.intro':
      'These shortcuts work everywhere as long as no input field is active. On a Mac, Cmd replaces Ctrl.',
    'v2.shell.keys.search': 'Search and jump',
    'v2.shell.keys.layout':
      'Hide and show the navigation; with the work area maximized, show header and navigation again',
    'v2.shell.keys.version': 'Save version',
    'v2.shell.keys.views': 'Previous or next view',
    'v2.shell.keys.esc': 'Close a dialog or menu',
    'v2.shell.keys.help': 'Open this overview',
    'v2.shell.keys.threatList': 'Previous or next threat in the threat list',
    'v2.shell.keys.space': 'Space',
    'v2.shell.keys.multi': 'Mark a threat for a joint decision',
    'v2.shell.keys.enter': 'Enter',
    'v2.shell.keys.toDetail': 'From the list to the assessment of the selected threat',
    'v2.shell.help.exportsAcross': 'Across modules',
    'v2.shell.language.choose': 'Choose language',
    'v2.shell.language.active': 'active',
    'v2.shell.language.unsavedTitle': 'Switch the language?',
    'v2.shell.language.unsavedText':
      'There is input that is not saved yet. Switching the language discards this input.',
    'v2.shell.language.unsavedConfirm': 'Switch language',

    // Common
    'v2.shell.common.cancel': 'Cancel',
    'v2.shell.common.close': 'Close',
    'v2.shell.common.confirm': 'Confirm',
    'v2.shell.common.back': 'Back',
    'v2.shell.common.next': 'Next',
    'v2.shell.common.newAssessment': 'New assessment',
    'v2.shell.common.notAvailable': 'not available',
    'v2.shell.common.orientationNotice':
      'Guidance for self-assessment. Not legal or professional advice and not a binding conformity determination.',

    // Frame, header bar and navigation rail
    'v2.shell.frame.skipToContent': 'Skip to content',
    'v2.shell.frame.viewError': 'Error in this view: {message}',
    'v2.shell.frame.unknownAddress':
      'The address “{path}” does not exist in this application. The system overview was opened.',
    'v2.shell.layout.restoreTitle': 'Show header and navigation again (Ctrl+B)',
    'v2.shell.layout.restore': 'Show header and navigation',
    'v2.shell.layout.hideNavShortcut': 'Hide navigation (Ctrl+B)',
    'v2.shell.layout.showNavShortcut': 'Show navigation (Ctrl+B)',
    'v2.shell.layout.hideNav': 'Hide navigation',
    'v2.shell.layout.showNav': 'Show navigation',
    'v2.shell.layout.maximizeTitle': 'Maximize work area: hide header and navigation',
    'v2.shell.layout.maximize': 'Maximize work area',
    'v2.shell.layout.hiddenToast':
      'Header and navigation are hidden. Use the button at the bottom left or Ctrl+B to show them again.',
    'v2.shell.top.openSystemInfo': 'Open System info',
    'v2.shell.top.openSystemInfoFor': 'Open the system info for “{name}”',
    'v2.shell.top.system': 'System',
    'v2.shell.top.searchHint': 'Find a threat, question, obligation or measure …',
    'v2.shell.top.searchHintShort': 'Search …',
    'v2.shell.top.measuresAria': 'Measures register: {status}',
    'v2.shell.top.measuresRegister': 'Measures register',
    'v2.shell.top.measures': 'Measures',
    'v2.shell.top.project': 'Project',
    'v2.shell.top.language': 'Language',
    'v2.shell.top.theme': 'Light/dark',
    'v2.shell.top.helpShortcut': 'Help & guide (?)',
    'v2.shell.save.saving': 'Saving …',
    'v2.shell.save.failed': 'Automatic saving failed',
    'v2.shell.save.saved': 'Saved automatically',
    'v2.shell.nav.group.systemRecord': 'System profile',
    'v2.shell.nav.group.threatAnalysis': 'AI Risk Check',
    'v2.shell.nav.group.euAiAct': 'EU AI Act Check',
    'v2.shell.nav.group.dsgvo': 'GDPR Check',
    'v2.shell.nav.group.management': 'Management',
    'v2.shell.nav.state.done': 'completed',
    'v2.shell.nav.state.part': 'in progress',
    'v2.shell.nav.state.attn': 'review needed',
    'v2.shell.nav.state.open': 'open',
    'v2.shell.footer.label': 'Footer',
    'v2.shell.footer.version': 'Version {version}',
    'v2.shell.footer.legal': 'Legal information',

    // Project menu and version dialogs
    'v2.shell.project.sectionWork': 'Working state',
    'v2.shell.project.saveVersion': 'Save version …',
    'v2.shell.project.saveVersionKbd': 'Ctrl S',
    'v2.shell.project.current': 'current {version}',
    'v2.shell.project.history': 'Version history',
    'v2.shell.project.historyEntriesOne': '{n} entry',
    'v2.shell.project.historyEntriesOther': '{n} entries',
    'v2.shell.project.newAnalysis': 'New assessment …',
    'v2.shell.project.sectionImport': 'Import',
    'v2.shell.project.importProjectFile': 'Import project file …',
    'v2.shell.project.importCombined': 'Import full export (JSON) …',
    'v2.shell.project.sectionBackup': 'Backup',
    'v2.shell.project.backupRestore': 'Back up & restore …',
    'v2.shell.project.entryWithFullBackup': '{action} & full backup …',
    'v2.shell.project.storageStatusFullBackup': 'Storage status & full backup …',
    'v2.shell.project.exportProjectFile': 'Export project file',
    'v2.shell.project.importUsesShippedCatalog':
      'The open assessment uses a threat catalog of its own. The imported assessment uses the standard catalog.',
    'v2.shell.project.exportPackage': 'Export assessment package …',
    'v2.shell.project.sectionPrivacy': 'Data protection',
    'v2.shell.project.clearAutosave': 'Delete automatically saved state …',
    'v2.shell.version.saveTitle': 'Save version {version}',
    'v2.shell.version.currentState': 'Current state {version}.',
    'v2.shell.version.bumpWithFile':
      'Increments the minor version, adds an entry to the version history and also downloads a backup file of this version.',
    'v2.shell.version.bumpLocal':
      'Increments the minor version and adds an entry to the version history (local, no download).',
    'v2.shell.version.saveButton': 'Save version {version}',
    'v2.shell.version.noteRequired': 'Please enter a changelog note.',
    'v2.shell.version.savedWithFile':
      'Version {version} saved and provided for download as a file.',
    'v2.shell.version.saved': 'Version {version} saved.',
    'v2.shell.version.baselineKeep':
      'Keep this state as the comparison baseline. Later changes show in the comparison against version {version}.',
    'v2.shell.version.baselineReplace':
      'Keep this state as the comparison baseline. This replaces the previous comparison baseline ({previous}).',
    'v2.shell.version.baselineSource': 'Saved version {version}',
    'v2.shell.version.baselineFailed':
      'Version {version} saved. The comparison baseline could not be kept.',
    'v2.shell.history.isBaseline': 'Comparison baseline',
    'v2.shell.history.colActions': 'Actions',
    'v2.shell.history.sub':
      '{title}, current {version}. Named versions with changelog note, newest first.',
    'v2.shell.history.colVersion': 'Version',
    'v2.shell.history.colDate': 'Date',
    'v2.shell.history.colNote': 'Changelog note',
    'v2.shell.history.useAsBaseline': 'Open comparison',
    'v2.shell.history.current': 'current version',
    'v2.shell.history.noNote': 'no note',
    'v2.shell.history.emptyTitle': 'No saved versions yet',
    'v2.shell.autosaveNote': 'Your changes are saved automatically.',
    'v2.shell.history.emptyText':
      'Save a version with a changelog note via “Project → Save version” or Ctrl+S.',
    'v2.shell.newAnalysis.keepTitle': 'Keep the open assessment?',
    'v2.shell.newAnalysis.keepPortfolio':
      '“{title}” remains in the portfolio. You can also save it as a project file first.',
    'v2.shell.newAnalysis.continueWithoutBackup': 'Continue without backup',
    'v2.shell.newAnalysis.saveAndContinue': 'Save project file and continue',
    'v2.shell.newAnalysis.startTitle': 'Start a new assessment?',
    'v2.shell.newAnalysis.startPortfolioText':
      'A new, empty assessment is created and opened. The previous assessment remains unchanged in the portfolio.',
    'v2.shell.newAnalysis.start': 'Start new assessment',
    'v2.shell.newAnalysis.createdPortfolio': 'New, empty assessment created.',
    'v2.shell.newAnalysis.name': 'Name of the new assessment',
    'v2.shell.newAnalysis.ownCatalog':
      'The open assessment uses its own threat catalog. Which catalog should the new one start with?',
    'v2.shell.newAnalysis.keepCatalog': 'Keep current catalog',
    'v2.shell.newAnalysis.loadCatalog': 'Use standard catalog',
    'v2.shell.autosave.clearTitle': 'Delete the automatically saved state?',
    'v2.shell.autosave.clearText':
      'The working state “{title}” is removed from the browser and replaced by an empty assessment. Save it as a project file first if you want to keep it. This cannot be undone.',
    'v2.shell.autosave.deletePermanently': 'Delete permanently',
    'v2.shell.autosave.cleared':
      'The automatically saved working state was deleted from this browser.',

    // Storage status center
    'v2.shell.status.title': 'Storage status & backup',
    'v2.shell.status.neverExported': 'never',
    'v2.shell.status.usageOne': '{size} ({n} assessment)',
    'v2.shell.status.usageOther': '{size} ({n} assessments)',
    'v2.shell.status.originUsage': '{used} of {quota} used',
    'v2.shell.status.persistGranted': 'yes, granted by the browser',
    'v2.shell.status.persistDenied': 'no, please download a backup regularly',
    'v2.shell.status.location': 'Storage location',
    'v2.shell.status.locationValue': 'Only in this browser (device and profile)',
    'v2.shell.status.docVersion': 'Document version',
    'v2.shell.status.scope': 'Status kept for',
    'v2.shell.status.scopePortfolio': 'this portfolio assessment (“{title}”)',
    'v2.shell.status.scopeSingle': 'this single working state',
    'v2.shell.status.storageSpace': 'Storage space',
    'v2.shell.status.usage': 'Usage',
    'v2.shell.status.browserStorage': 'Used in the browser in total',
    'v2.shell.status.persistent': 'Protected from browser cleanup',
    'v2.shell.status.measurePending': 'Measuring data size …',
    'v2.shell.status.measured':
      'Open assessment {current}, all assessments together {total}',
    'v2.shell.status.measureAction': 'Measure data size',
    'v2.shell.status.note':
      'Storage in the browser does not protect the data from people who have access to this browser profile.',

    // Quick search
    'v2.shell.search.title': 'Search and jump',
    'v2.shell.search.kindArea': 'Area',
    'v2.shell.search.noResults':
      'No results. The search covers threats, questions, obligations, measures and areas. The help explains terms.',
    'v2.shell.search.toHelp': 'Open the help',
    'v2.shell.search.words.uebersicht': 'Next step; State of the release',
    'v2.shell.search.words.system':
      'System profile; Threat catalog; Custom threats; Certifications',
    'v2.shell.search.words.risiko.auswertung': 'Risk matrix; Key figures',
    'v2.shell.search.words.risiko.vergleich': 'Comparison baseline; Earlier version',
    'v2.shell.search.words.kivo.einstufung': 'Risk class',
    'v2.shell.search.words.dsgvo.bericht': 'DPIA result; Obligations by role; Completion',
    'v2.shell.search.words.freigabe': 'Release note; Accept risk; Conditions',
    'v2.shell.search.words.massnahmen': 'Evidence of effectiveness; Overdue measures',
    'v2.shell.search.words.ueberpruefung':
      'Security incident; Change of model; Report a change; Dates',
    'v2.shell.search.words.export':
      'PDF report; Word report; Excel workbook; CSV export; Evidence package; Release note',
    'v2.shell.search.words.portfolio':
      'New assessment; Import; Customization; Portfolio profile; Backup & storage',
    'v2.shell.search.placeholder': 'e.g. “Prompt Injection”, “Art. 50”, “DPIA”, “suppliers”',

    // Website demo bar and summary
    'v2.shell.tour.showSummary': 'Show summary',
    // Website tour of the new interface: no step numbers, navigation terms, own functions only.
    'v2.shell.tour.welcome.eyebrow': 'Welcome',
    'v2.shell.tour.welcome.title': 'Get to know riskfant',
    'v2.shell.tour.welcome.body':
      'In about five minutes, this tour shows you a complete AI risk assessment, using an autonomous invoicing and payment agent as the example. Each stop opens the matching view. Use the arrow keys to move between stops; Esc ends the tour.',
    'v2.shell.tour.system.body':
      'This is where you describe the AI system: name, owners, purpose and system type. These details are the basis for all assessments and reports.',
    'v2.shell.tour.threats.body':
      'The bundled catalog contains typical AI threats, from prompt injection to shadow AI. For each relevant threat, you rate the risk without measures and with the implemented measures. In the example, a selection is already fully assessed.',
    'v2.shell.tour.results.body':
      'The results condense all ratings into the risk matrix, the residual risk and the most important areas for action. You create all reports under “{exports}”.',
    'v2.shell.tour.comparison.body':
      'The comparison sets two assessment states side by side and shows what has changed. In the example, an earlier state is stored as the comparison baseline; you compare your own states with a saved project file.',
    'v2.shell.tour.classification.body':
      'The classification guides you question by question through Regulation (EU) 2024/1689 and derives the risk class, role and obligations. You can always see which obligations are met and where action is still needed.',
    'v2.shell.tour.gdpr.body':
      'Here you answer structured questions on the processing of personal data and see whether a data protection impact assessment is required. Here too, the answers of the example are complete.',
    'v2.shell.tour.result.eyebrow': 'Result',
    'v2.shell.tour.result.title': 'From data capture to the report',
    'v2.shell.tour.result.body':
      'You have seen the complete workflow. Everything runs locally in your browser, without a server and without data transfer. Open the summary or explore the application on your own.',

    // Help hub
    'v2.shell.help.title': 'Help & guide',
    'v2.shell.help.singleKeyToggle': 'Enable single-key shortcuts “/” and “D”',
    'v2.shell.help.tabGuide': 'Quick start',
    'v2.shell.help.tabFaq': 'FAQ',
    'v2.shell.help.tabGlossary': 'Glossary',
    'v2.shell.help.tabKeys': 'Keyboard shortcuts',
    'v2.shell.help.tabTour': 'Guided tour',
    'v2.shell.help.deploymentFallback': 'Storage note (offline).',
    'v2.shell.help.glossarySearch': 'Search {n} terms',
    'v2.shell.help.glossaryCount': '{n} of {total} terms in the current scope',
    'v2.shell.help.keyCtrl': 'Ctrl',
    'v2.shell.help.keyDelete': 'Delete',
    'v2.shell.help.scaleKeys':
      'In rating scales: set level, clear, move focus (only while the scale has focus)',
    'v2.shell.help.search': 'Search the help',
    'v2.shell.help.hits': '{n} sections with hits',
    'v2.shell.help.hitsOne': '1 section with hits',
    'v2.shell.help.noHits': 'No hits. Try another term.',
    'v2.shell.help.colExport': 'Export',
    'v2.shell.help.colFormat': 'Format',
    'v2.shell.help.group.start': 'Getting started',
    'v2.shell.help.group.workflow': 'Workflow',
    'v2.shell.help.group.data': 'Saving and exporting',
    'v2.shell.help.group.faq': 'Frequently asked questions',
    'v2.shell.help.group.reference': 'Reference',

    // Module notices
    'v2.shell.module.noticeAccept': 'Notice read and understood',
    'v2.shell.module.disclaimerTitle': 'Legal notice: {module}',

    // Legal hub
    'v2.shell.legal.title': 'Legal information',
    'v2.shell.legal.thirdParty': 'Third-party overview',
    'v2.shell.legal.thirdPartyDesc':
      'Components with license, version and scope; component list (SBOM) and vulnerability assessment (VEX).',
    'v2.shell.legal.licenseNotice': 'License (Apache 2.0)',
    'v2.shell.legal.licenseNoticeDesc': 'License notice, trademark notice and origin of the content.',
    'v2.shell.legal.imprint': 'Imprint',
    'v2.shell.legal.imprintDesc': 'Publisher, contact, representation.',
    'v2.shell.legal.privacy': 'Privacy notice',
    'v2.shell.legal.privacyDesc': 'Responsibility, purpose, storage, data subject rights.',
    'v2.shell.legal.moduleNotice': 'Legal notice: {module}',
    'v2.shell.legal.file.notice': 'License notices',
    'v2.shell.legal.file.license': 'License texts',
    'v2.shell.legal.file.sbom': 'Component list (SBOM)',
    'v2.shell.legal.file.vex': 'Vulnerability assessment (VEX)',
    'v2.shell.legal.moduleNoticeDesc': 'Legal notice for the module, in full in four parts.',
    'v2.shell.legal.footnote': 'Reports carry the note “{label}” at the bottom of every page.',
    'v2.shell.legal.footnoteBoth':
      'Reports carry the note “{label}” at the bottom of every page, German reports the note “{other}”.',
    'v2.shell.legal.imprintUnavailable': 'Imprint not available: {message}',
    'v2.shell.legal.privacyUnavailable': 'Privacy notice not available: {message}',
    'v2.shell.legal.searchComponents': 'Search {n} components',
    'v2.shell.legal.colComponent': 'Component',
    'v2.shell.legal.colVersion': 'Version',
    'v2.shell.legal.colLicense': 'License',
    'v2.shell.legal.colScope': 'Scope',
    'v2.shell.legal.file': 'File',
    'v2.shell.legal.format': 'Format',
    'v2.shell.legal.reference': 'Reference',
    'v2.shell.legal.vexReference': 'Belongs to the serial number of {file}',
    'v2.shell.legal.componentCount': '{n} components',
    'v2.shell.supplyChain.docsPrefix': 'License notices in short form: ',
    'v2.shell.supplyChain.docsMiddle': '. Full license texts: ',
    'v2.shell.supplyChain.docsSuffix':
      '. Machine-readable bill of materials of the software components: ',
    'v2.shell.supplyChain.embeddedDocs': 'Included in this application:',
    'v2.shell.supplyChain.sbomDownload': 'Download component list (SBOM)',
    'v2.shell.supplyChain.vexDownload': 'Download vulnerability assessment (VEX)',
    'v2.shell.supplyChain.embeddedMissing':
      'No component list and no vulnerability assessment are embedded in this development build.',
    'v2.shell.supplyChain.integrityHint':
      'The checksums of the delivery package let you verify that the application file is unchanged.',

    // Data deletion
    'v2.shell.deletion.scope':
      'Only the workspace of this application in this browser is deleted. Downloaded files and working files on disk are kept.',
    'v2.shell.deletion.exportFirst': 'Download a full backup first',
    'v2.shell.deletion.fullBackupAllDone': 'Full backup of all assessments downloaded.',
    'v2.shell.deletion.fullBackupDownload': 'Download full backup',
    'v2.shell.deletion.continueToConfirm': 'Continue to confirmation',
    'v2.shell.deletion.notRestorable':
      'These assessments cannot be restored from the full backup:',
    'v2.shell.deletion.notRestorableHint':
      'Also save them as a project file or with the emergency backup under “Back up & restore”.',
    'v2.shell.deletion.ackNotRestorable':
      'I understand that the assessments named above are lost after the deletion unless I have saved them in another way.',
    'v2.shell.deletion.confirmHeading': 'Permanently delete all local data?',
    'v2.shell.deletion.confirmWarning':
      'This action removes all data listed above from this browser. Without a full backup it cannot be recovered.',
    'v2.shell.deletion.ack': 'I understand that data will be lost without a full backup.',
    'v2.shell.deletion.ackRequired': 'Please confirm the notice first.',
    'v2.shell.deletion.failedHeading': 'Deletion not complete',
    'v2.shell.deletion.failedBody':
      'Not all data could be deleted. The application restarts; check the state afterwards.',
    'v2.shell.deletion.reload': 'Reload',

    // State catalog
    // Boot recovery screen (copy of src/portfolio/boot-recovery-screen.js COPY, not importable)

    // Toasts and dialogs (services)
    'v2.shell.toast.undone': 'Action undone',
    'v2.shell.toast.undoneKept': 'Not undone: the entry was changed since.',
    'v2.shell.toast.undo': 'Undo',
    'v2.shell.confirm.noteRequired': 'Please enter a note.',
  },
};
