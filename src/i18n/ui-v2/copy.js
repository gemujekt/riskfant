/**
 * @file i18n/ui-v2/copy.js
 * DE/EN texts of the new interface, area "copy" (src/ui-v2/). Merged into UI_V2_MESSAGES by
 * src/i18n/ui-v2.js; parity and placeholders are checked by scripts/verify-i18n-completeness.mjs.
 * Keys: v2.copy.<topic>.<name>. Module names: DE KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
 * EN AI Risk Check, EU AI Act Check, GDPR Check (src/ui-v2/lib/module-names.js).
 *
 * Wording of every export card (src/ui-v2/lib/export-copy.js): v2.copy.<cardId>.<field>, list
 * items as bullet1.., contents1..; a variant for a conditional fragment carries a suffix
 * (descMm = with measure management, descXlsx = with the comparison workbook). The imprint
 * is quoted as the files contain it (German in both languages). Sheet and file names inside
 * the exports are described in plain words, not quoted. Button wording: v2.copy.action.*.
 */
export default {
  de: {
    // Shared
    'v2.copy.module.threatAnalysis': 'KI-Risiko-Check',
    'v2.copy.module.euAiAct': 'EU-KI-VO-Check',
    'v2.copy.module.dsgvo': 'DSGVO-Check',
    'v2.copy.reportFileWord': 'Bericht',
    'v2.copy.common.and': 'und',

    // KI-Risiko-Check: PDF report
    'v2.copy.trPdf.title': 'PDF-Bericht',
    'v2.copy.trPdf.desc': 'Umfassender Bericht der Risikobewertung.',
    'v2.copy.trPdf.descMm':
      'Umfassender Bericht der Risikobewertung mit den Maßnahmen, die mit Bedrohungen verknüpft sind.',
    'v2.copy.trPdf.bullet1': 'Systeminformationen und Metadaten',
    'v2.copy.trPdf.bullet2': 'Risikomatrix für inhärentes Risiko und Restrisiko',
    'v2.copy.trPdf.bullet3': 'Alle bewerteten Bedrohungen mit ihren Risikowerten',
    'v2.copy.trPdf.bullet4': 'Verknüpfte Maßnahmen mit eindeutiger Kennung',
    'v2.copy.trPdf.contents1': 'Deckblatt mit Status, Metadaten und Kennzahlen',
    'v2.copy.trPdf.contents2': 'Inhaltsverzeichnis',
    'v2.copy.trPdf.contents3': 'Systembeschreibung',
    'v2.copy.trPdf.contents4':
      'Management-Zusammenfassung mit beiden Matrizen und der Verteilung nach Risikostufe',
    'v2.copy.trPdf.contents5': 'Nächste Schritte',
    'v2.copy.trPdf.contents6': 'Bewertung je relevanter Bedrohung',
    'v2.copy.trPdf.contents7': 'Angelegte Maßnahmen',
    'v2.copy.trPdf.contents11':
      'Soweit vorhanden: Entscheidungen über Restrisiken, Nachweise der Wirksamkeit, Wirkungsketten, Freigabe des Systems und Überprüfungen nach Änderungen',
    'v2.copy.trPdf.contents8':
      'Anhänge: nicht relevante Bedrohungen, offene Katalogeinträge, Normbezug, Dokumentinformationen, Formular für Stellungnahme und Unterschrift',
    'v2.copy.trPdf.contents9': 'Rechtliche Hinweise',
    'v2.copy.trPdf.contents10': 'Jede Seite trägt unten den Vermerk „{label}“',
    'v2.copy.trPdf.contents10Both':
      'Jede Seite trägt unten den Vermerk „{label}“, der englische Bericht „{other}“',

    // KI-Risiko-Check: Excel workbook
    'v2.copy.trXlsx.title': 'Excel-Arbeitsmappe',
    'v2.copy.trXlsx.desc':
      'Vollständige Arbeitsmappe mit Systemübersicht, Risikobewertung, Maßnahmenplan und Prüfkontext.',
    'v2.copy.trXlsx.descMm':
      'Arbeitsmappe mit Systemübersicht, Risikobewertung und Maßnahmen, dazu Entscheidungen, Nachweise, Wirkungsketten, Freigabe und Überprüfungen, soweit im Assessment vorhanden.',
    'v2.copy.trXlsx.bullet1': 'Alle Bedrohungen, auch die nicht relevanten',
    'v2.copy.trXlsx.bullet2': 'Systeminformationen auf einem eigenen Blatt',
    'v2.copy.trXlsx.bullet3': 'Inhärentes Risiko und Restrisiko in eigenen Spalten',
    'v2.copy.trXlsx.bullet4': 'Angelegte Maßnahmen mit Prüfdetails',
    'v2.copy.trXlsx.bullet5': 'Farblich nach Risikostufe',
    'v2.copy.trXlsx.contents1': 'Systemübersicht: System, Bewertungsstand und Exportinformationen',
    'v2.copy.trXlsx.contents2': 'Entscheidungsprotokoll',
    'v2.copy.trXlsx.contents3':
      'Risikobewertung: alle Bedrohungen mit den Bewertungsspalten des Risikomodells',
    'v2.copy.trXlsx.contents4': 'Maßnahmenplan',
    'v2.copy.trXlsx.contents5': 'Angelegte Maßnahmen mit Umfang und Register, auf zwei Blättern',
    'v2.copy.trXlsx.contents6': 'Bezüge zu Rahmenwerken',
    'v2.copy.trXlsx.contents7':
      'Entscheidungen über Restrisiken, Nachweise der Wirksamkeit, Wirkungsketten, Freigabe und Überprüfungen, je auf einem eigenen Blatt',

    // KI-Risiko-Check: CSV export
    'v2.copy.trCsv.title': 'CSV-Export',
    'v2.copy.trCsv.desc': 'Tabellendatei mit der Risikobewertung je Bedrohung, in Excel lesbar.',
    'v2.copy.trCsv.descMm':
      'Tabellendatei mit der Risikobewertung je Bedrohung und dem Register der verknüpften Maßnahmen, in Excel lesbar.',
    'v2.copy.trCsv.bullet1': 'Alle Bedrohungen, auch die nicht relevanten',
    'v2.copy.trCsv.bullet2': 'Inhärentes Risiko und Restrisiko in eigenen Spalten',
    'v2.copy.trCsv.bullet3': 'Register der angelegten Maßnahmen als eigener Block',
    'v2.copy.trCsv.bullet4': 'Zeichensatz UTF-8, von Excel direkt lesbar; Trennzeichen Semikolon',
    'v2.copy.trCsv.contents1': 'Block 1: eine Zeile je Bedrohung mit allen Bewertungsspalten',
    'v2.copy.trCsv.contents2': 'Block 2: Register der angelegten Maßnahmen',
    'v2.copy.trCsv.contents3': 'Schutz gegen Formeln in Zellen',

    // KI-Risiko-Check: risk matrix as image
    'v2.copy.trMatrix.title': 'Risikomatrix als Bild',
    'v2.copy.trMatrix.desc':
      'Die Risikomatrix für inhärentes Risiko und Restrisiko als Vektorgrafik (SVG) oder Pixelbild (PNG), etwa für Folien und Management-Reviews.',
    'v2.copy.trMatrix.bullet1': 'Beide Matrizen nebeneinander',
    'v2.copy.trMatrix.bullet2': 'Farben und Risikostufen wie im PDF- und Word-Bericht',
    'v2.copy.trMatrix.bullet2Pdf': 'Farben und Risikostufen wie im PDF-Bericht',
    'v2.copy.trMatrix.bullet3': 'SVG skaliert verlustfrei, PNG lässt sich schnell einfügen',
    'v2.copy.trMatrix.contents1': 'Matrix für inhärentes Risiko und Matrix für Restrisiko',
    'v2.copy.trMatrix.contents2': 'Jede Zelle zeigt die Anzahl der bewerteten Bedrohungen',

    // KI-Risiko-Check: comparison report
    'v2.copy.trCompare.title': 'Vergleichsbericht',
    'v2.copy.trCompare.desc':
      'Ergebnis des Vergleichs mit der geladenen Vergleichsbasis als Bericht.',
    'v2.copy.trCompare.descXlsx':
      'Ergebnis des Vergleichs mit der geladenen Vergleichsbasis als Bericht oder als Arbeitsmappe.',
    'v2.copy.trCompare.bullet1': 'Angaben zu beiden Versionen',
    'v2.copy.trCompare.bullet2': 'Veränderte Kennzahlen und ihre Einordnung',
    'v2.copy.trCompare.bullet3': 'Veränderung je Bedrohung mit Restrisiko',
    'v2.copy.trCompare.bullet4': 'Geänderter Status, neue und entfernte Bedrohungen',
    'v2.copy.trCompare.bullet5':
      'Arbeitsmappe: jede Veränderung mit altem und neuem Restrisiko, inhärentem Risiko und Status',
    'v2.copy.trCompare.bullet6': 'Arbeitsmappe: aktuelle Risikobewertung als eigenes Blatt',
    'v2.copy.trCompare.bulletUse': 'Zeigt, was sich seit der Vergleichsbasis verändert hat',
    'v2.copy.trCompare.note':
      'Setzt eine geladene Vergleichsbasis voraus (KI-Risiko-Check, Ansicht Vergleich).',
    'v2.copy.trCompare.contents1': 'Angaben zu beiden Versionen mit Datum und Katalogstand',

    // EU-KI-VO-Check: PDF report
    'v2.copy.kivoPdf.title': 'PDF-Bericht',
    'v2.copy.kivoPdf.desc':
      'Vollständiger Einstufungsbericht nach der KI-Verordnung mit Risikoklasse, Entscheidungspfad und Pflichten.',
    'v2.copy.kivoPdf.descMm':
      'Vollständiger Einstufungsbericht nach der KI-Verordnung mit Risikoklasse, Entscheidungspfad und Pflichten sowie den verknüpften Maßnahmen.',
    'v2.copy.kivoPdf.bullet1': 'Deckblatt mit Risikoklasse und Rolle',
    'v2.copy.kivoPdf.bullet2': 'Vollständiger Entscheidungspfad',
    'v2.copy.kivoPdf.bullet3': 'Pflichtenprüfung mit Nachweisen',
    'v2.copy.kivoPdf.bullet4': 'Rechtliche Hinweise',
    'v2.copy.kivoPdf.contents1': 'Deckblatt mit Einstufung, Rolle, Kennzahlen und Pflichtgruppen',
    'v2.copy.kivoPdf.contents2':
      'Zusammenfassung, Systembeschreibung, Einstufung und Entscheidungspfad',
    'v2.copy.kivoPdf.contents3': 'Pflichtenprüfung mit Nachweisen',
    'v2.copy.kivoPdf.contents4': 'Maßnahmen zu den Pflichten, soweit verknüpft',
    'v2.copy.kivoPdf.contents5':
      'Grundrechte-Folgenabschätzung mit Bezug zur DSFA, soweit dokumentiert',
    'v2.copy.kivoPdf.contents6':
      'Nachweis zur Verordnung über die digitale operationale Resilienz (DORA) für den Finanzsektor, falls einschlägig',
    'v2.copy.kivoPdf.contents7':
      'Anhänge: Rechtsquellen, Dokumentinformationen, Formular für Stellungnahme und Unterschrift',

    // EU-KI-VO-Check: Excel workbook
    'v2.copy.kivoXlsx.title': 'Excel-Arbeitsmappe',
    'v2.copy.kivoXlsx.desc': 'Alle Daten der Einstufung in einer Arbeitsmappe.',
    'v2.copy.kivoXlsx.descMm':
      'Alle Daten der Einstufung in einer Arbeitsmappe, mit eigenem Register der verknüpften Maßnahmen.',
    'v2.copy.kivoXlsx.bullet1': 'Zusammenfassung der Einstufung',
    'v2.copy.kivoXlsx.bullet2': 'Vollständiger Entscheidungspfad',
    'v2.copy.kivoXlsx.bullet3': 'Pflichten und Anforderungen mit dem Stand je Anforderung',
    'v2.copy.kivoXlsx.bullet4': 'Herkunft der Inhalte',
    'v2.copy.kivoXlsx.contents1': 'Übersicht, Eingaben und Entscheidungspfad',
    'v2.copy.kivoXlsx.contents2': 'Pflichten und Anforderungen mit Nachweis und Bestätigung',
    'v2.copy.kivoXlsx.contents3': 'Abgelöste Anforderungen und Rechtsstand mit den amtlichen Quellen',
    'v2.copy.kivoXlsx.contents4': 'Maßnahmen: Umfang und Register',
    'v2.copy.kivoXlsx.contents5':
      'Grundrechte-Folgenabschätzung und digitale operationale Resilienz (DORA), falls einschlägig',

    // EU-KI-VO-Check: status file
    'v2.copy.kivoJson.title': 'Statusdatei (JSON)',
    'v2.copy.kivoJson.desc': 'Wieder einlesbarer Stand der Einstufung im EU-KI-VO-Check.',
    'v2.copy.kivoJson.descMm':
      'Wieder einlesbarer Stand der Einstufung im EU-KI-VO-Check mit den verknüpften Maßnahmen als Prüfnachweis.',
    'v2.copy.kivoJson.c1': 'Antworten des Fragebaums und Entscheidungspfad',
    'v2.copy.kivoJson.c2': 'Ergebnis mit Rolle und Risikoklasse',
    'v2.copy.kivoJson.c3': 'Pflichtpunkte mit Erledigungsstand und Bestätigungen',
    'v2.copy.kivoJson.c4': 'Nachweise und Grundrechte-Folgenabschätzung',
    'v2.copy.kivoJson.c5': 'Verknüpfte Maßnahmen',
    'v2.copy.kivoJson.c6': 'Herkunft der Inhalte und Rechtsstand',
    'v2.copy.kivoJson.bullet1': 'Antworten und vollständiger Entscheidungspfad',
    'v2.copy.kivoJson.bullet2': 'Ergebnis, erledigte Pflichtpunkte und Bestätigungen',
    'v2.copy.kivoJson.bullet3': 'Nachweise, Grundrechte-Folgenabschätzung und Herkunft der Inhalte',
    'v2.copy.kivoJson.bullet4': 'Verknüpfte Maßnahmen mit Kennungen und Prüfsumme',
    'v2.copy.kivoJson.bullet5':
      'Beim Einlesen wird der Stand des EU-KI-VO-Checks wiederhergestellt; das Maßnahmen-Register bleibt unverändert',

    // EU-KI-VO-Check: import status file
    'v2.copy.kivoImport.title': 'Statusdatei einlesen',
    'v2.copy.kivoImport.desc':
      'Eine zuvor exportierte Statusdatei des EU-KI-VO-Checks (.json, höchstens 32 MB) einlesen und mit diesem Stand weiterarbeiten.',
    'v2.copy.kivoImport.bullet1':
      'Stellt Entscheidungspfad, Antworten und erledigte Pflichtpunkte wieder her',
    'v2.copy.kivoImport.bullet2': 'Prüft Dateityp und Aufbau vor der Übernahme',
    'v2.copy.kivoImport.bullet3': 'Vor dem Ersetzen fragt die Anwendung nach',
    'v2.copy.kivoImport.bullet4':
      'Weicht der Inhalt ab, weist ein Hinweis darauf hin, dass die Einstufung zu prüfen ist',

    // EU-KI-VO-Check: decision path as image
    'v2.copy.kivoFlowchart.title': 'Entscheidungspfad als Bild',
    'v2.copy.kivoFlowchart.desc':
      'Der beantwortete Entscheidungspfad der Einstufung als Vektorgrafik (SVG) oder Pixelbild (PNG).',
    'v2.copy.kivoFlowchart.bullet1': 'Jeder beantwortete Schritt mit Frage und Antwort',
    'v2.copy.kivoFlowchart.bullet2': 'Ergebnis mit farblich hervorgehobener Risikoklasse',
    'v2.copy.kivoFlowchart.bullet3': 'SVG skaliert verlustfrei, PNG lässt sich schnell einfügen',

    // DSGVO-Check: PDF report
    'v2.copy.dsgvoPdf.title': 'PDF-Bericht',
    'v2.copy.dsgvoPdf.desc': 'Vollständiger Bericht der DSGVO-Vorprüfung mit DSFA-Einschätzung.',
    'v2.copy.dsgvoPdf.descMm':
      'Vollständiger Bericht der DSGVO-Vorprüfung mit DSFA-Einschätzung und den verknüpften DSGVO-Maßnahmen.',
    'v2.copy.dsgvoPdf.bullet1': 'Ergebnis und Risiko der Vorprüfung',
    'v2.copy.dsgvoPdf.bullet2':
      'DSFA-Einschätzung nach den Leitlinien WP 248 mit dem Mindestinhalt nach Art. 35 Abs. 7',
    'v2.copy.dsgvoPdf.bullet3': 'Alle Antworten mit Kommentaren und Handlungsempfehlungen',
    'v2.copy.dsgvoPdf.bullet4': 'Rechtliche Hinweise',
    'v2.copy.dsgvoPdf.contents1': 'Deckblatt und Inhaltsverzeichnis',
    'v2.copy.dsgvoPdf.ch.system': 'System',
    'v2.copy.dsgvoPdf.ch.result': 'Ergebnis',
    'v2.copy.dsgvoPdf.ch.dpia':
      'DSFA mit Bezug zur Grundrechte-Folgenabschätzung, falls einschlägig',
    'v2.copy.dsgvoPdf.ch.ropa': 'Angaben für das Verzeichnis von Verarbeitungstätigkeiten',
    'v2.copy.dsgvoPdf.ch.sections': 'Übersicht der Abschnitte',
    'v2.copy.dsgvoPdf.ch.answers': 'Antworten mit Kommentaren',
    'v2.copy.dsgvoPdf.ch.recs': 'Handlungsempfehlungen',
    'v2.copy.dsgvoPdf.ch.plausibility': 'Plausibilitätshinweise, soweit vorhanden',
    'v2.copy.dsgvoPdf.ch.duties': 'Pflichtenstand nach Rolle',
    'v2.copy.dsgvoPdf.ch.crosswalk':
      'Doppelregulierung EU-KI-VO und DSGVO, sobald das KI-System eingestuft ist',
    'v2.copy.dsgvoPdf.ch.measures': 'Maßnahmen zu den Prüfpunkten, soweit verknüpft',
    'v2.copy.dsgvoPdf.ch.checkpoints': 'Prüfpunkte',
    'v2.copy.dsgvoPdf.ch.annexA':
      'Anhänge: Rechtsstand, Dokumentinformationen, Formular für Stellungnahme und Unterschrift',
    'v2.copy.dsgvoPdf.ch.legal': 'Rechtliche Hinweise',

    // DSGVO-Check: Excel workbook
    'v2.copy.dsgvoXlsx.title': 'Excel-Arbeitsmappe',
    'v2.copy.dsgvoXlsx.desc':
      'Arbeitsmappe mit Fragebogen, DSFA-Bewertung nach den Leitlinien WP 248 und Handlungsempfehlungen sowie Dokumentinformationen.',
    'v2.copy.dsgvoXlsx.descMm':
      'Arbeitsmappe mit Fragebogen, DSFA-Bewertung nach den Leitlinien WP 248 und Handlungsempfehlungen, verknüpften Maßnahmen sowie Dokumentinformationen.',
    'v2.copy.dsgvoXlsx.bullet1': 'Alle Fragen mit Antwort, Artikel und Kommentar',
    'v2.copy.dsgvoXlsx.bullet2': 'DSFA-Ergebnis und die neun Kriterien nach WP 248',
    'v2.copy.dsgvoXlsx.bullet3': 'Handlungsempfehlungen',
    'v2.copy.dsgvoXlsx.bullet3Mm': 'Handlungsempfehlungen und Maßnahmen-Register',
    'v2.copy.dsgvoXlsx.bullet4': 'Dokumentinformationen mit System, Assessment-Kennung und Version',
    'v2.copy.dsgvoXlsx.contents1':
      'Fragen: alle sichtbaren Fragen mit Antwort, Artikel und Kommentar',
    'v2.copy.dsgvoXlsx.contents2':
      'Folgenabschätzung: DSFA-Urteil und die neun Kriterien nach WP 248, auch abgeleitete',
    'v2.copy.dsgvoXlsx.contents3':
      'Handlungsempfehlungen (falls vorhanden) und Dokumentinformationen',
    'v2.copy.dsgvoXlsx.contents3Mm':
      'Handlungsempfehlungen (falls vorhanden), Maßnahmen-Register und Dokumentinformationen',
    'v2.copy.dsgvoXlsx.contents4':
      'Angaben für das Verzeichnis von Verarbeitungstätigkeiten, Pflichten nach Rolle mit Stand und Nachweis, Bezug zur KI-Verordnung',

    // DSGVO-Check: CSV export
    'v2.copy.dsgvoCsv.title': 'CSV-Export',
    'v2.copy.dsgvoCsv.desc':
      'Tabellendatei mit Fragebogen, Handlungsempfehlungen und DSFA-Urteil, in Excel lesbar.',
    'v2.copy.dsgvoCsv.bullet1': 'Fragebogen mit Antworten, Artikeln und Kommentaren',
    'v2.copy.dsgvoCsv.bullet2': 'Handlungsempfehlungen',
    'v2.copy.dsgvoCsv.bullet3': 'DSFA-Urteil',
    'v2.copy.dsgvoCsv.bullet4': 'Register der verknüpften DSGVO-Maßnahmen',
    'v2.copy.dsgvoCsv.contents1':
      'Block 1: Kennung, Abschnitt, Frage, Antwort, Artikel und Kommentar der sichtbaren Fragen',
    'v2.copy.dsgvoCsv.contents2': 'Block 2: Handlungsempfehlungen, Block 3: DSFA-Urteil',
    'v2.copy.dsgvoCsv.contents2Mm':
      'Block 2: Handlungsempfehlungen, Block 3: DSFA-Urteil, danach der Maßnahmenblock',
    'v2.copy.dsgvoCsv.contents3':
      'Zeichensatz UTF-8, von Excel direkt lesbar; Trennzeichen Semikolon',

    // DSGVO-Check: status file
    'v2.copy.dsgvoJson.title': 'Statusdatei (JSON)',
    'v2.copy.dsgvoJson.desc': 'Wieder einlesbarer Stand der DSGVO-Bewertung.',
    'v2.copy.dsgvoJson.descMm':
      'Wieder einlesbarer Stand der DSGVO-Bewertung mit den verknüpften Maßnahmen als Prüfnachweis.',
    'v2.copy.dsgvoJson.bullet1': 'Alle Antworten, Kommentare und der Stand der Pflichten',
    'v2.copy.dsgvoJson.bullet2': 'Abschlussvermerk, falls vorhanden',
    'v2.copy.dsgvoJson.bullet3': 'Verknüpfte Maßnahmen mit Kennungen und Prüfsumme',
    'v2.copy.dsgvoJson.bullet4':
      'Beim Einlesen wird der Stand des DSGVO-Checks wiederhergestellt; das Maßnahmen-Register bleibt unverändert',
    'v2.copy.dsgvoJson.contents1': 'Kennzeichnung als DSGVO-Stand mit Zeitstempel und Projekt',
    'v2.copy.dsgvoJson.contents2':
      'Vollständiger Stand der Bewertung mit Pflichten und Kommentaren',
    'v2.copy.dsgvoJson.contents3': 'Maßnahmenblock',

    // DSGVO-Check: import status file
    'v2.copy.dsgvoImport.title': 'Statusdatei einlesen',
    'v2.copy.dsgvoImport.desc':
      'Eine zuvor exportierte Statusdatei des DSGVO-Checks (.json) einlesen und mit diesem Stand weiterarbeiten.',
    'v2.copy.dsgvoImport.bullet1': 'Stellt Antworten und Kommentare wieder her',
    'v2.copy.dsgvoImport.bullet2': 'Prüft Dateityp und Aufbau vor der Übernahme',
    'v2.copy.dsgvoImport.bullet3': 'Passt zur Statusdatei des DSGVO-Checks',
    'v2.copy.dsgvoImport.contents1': 'Antworten und Kommentare aller Abschnitte',
    'v2.copy.dsgvoImport.contents2': 'Stand der Pflichten und Abschlussvermerk, falls enthalten',

    // DSGVO-Check: backup points
    'v2.copy.dsgvoBackup.title': 'Sicherungspunkte',
    'v2.copy.dsgvoBackup.desc':
      'Sicherungspunkte halten die Antworten und Kommentare des DSGVO-Checks fest. Sie sind im Assessment gespeichert und in Projektdatei, Paket und Sicherungen enthalten, nicht in Berichten. Eine heruntergeladene Sicherung ersetzen sie nicht.',
    'v2.copy.dsgvoBackup.bullet1':
      'Automatisch vor dem Zurücksetzen und vor jedem Import, außerdem auf Wunsch',
    'v2.copy.dsgvoBackup.bullet2': 'Bis zu fünf Sicherungspunkte',
    'v2.copy.dsgvoBackup.bullet3': 'Wiederherstellung direkt in der Anwendung',
    'v2.copy.dsgvoBackup.contents1':
      'Antworten, Kommentare, aktueller Abschnitt, Stand der Pflichten und Abschlussvermerk',

    // Across modules: Word report
    'v2.copy.crossDocx.title': 'Word-Bericht',
    'v2.copy.crossDocx.desc':
      'Bearbeitbare Fassung der Berichte für eigene Ausarbeitung und Überarbeitung. Sie wählen die Inhalte und ob ein gemeinsames Dokument oder eines je Modul entsteht.',
    'v2.copy.crossDocx.bullet1': 'Deckblatt und aktualisierbares Inhaltsverzeichnis',
    'v2.copy.crossDocx.bullet2': '{modules}, soweit im Assessment verwendet',
    'v2.copy.crossDocx.bullet3':
      'Register für Risiken, DSFA, Pflichten und Maßnahmen, vollständig bearbeitbar',
    'v2.copy.crossDocx.bullet4': 'Auswahl von Inhalten, Ausgabe und Sprache',
    'v2.copy.crossDocx.contents1': 'Deckblatt und aktualisierbares Inhaltsverzeichnis',
    'v2.copy.crossDocx.contents2':
      'KI-Risiko-Check: Zusammenfassung mit Risikomatrix, Risikoregister, Bedrohungsbewertungen, Maßnahmen, Entscheidungen über Restrisiken, Nachweise der Wirksamkeit, Wirkungsketten, Freigabe, Überprüfungen, Normbezug',
    'v2.copy.crossDocx.contents3': '{modules}: dieselben Kapitel wie im PDF-Bericht',
    'v2.copy.crossDocx.contents4': 'Dokumentinformationen und rechtlicher Hinweis',

    // Across modules: full export
    'v2.copy.crossJson.title': 'Gesamtexport (JSON)',
    'v2.copy.crossJson.desc':
      'Vollständiger, wieder einlesbarer Export aller Daten des Assessments mit dem gesamten Maßnahmen-Register.',
    'v2.copy.crossJson.bullet1': 'KI-Risiko-Check: alle Bedrohungen mit Bewertung',
    'v2.copy.crossJson.bullet2': 'EU-KI-VO-Check: Antworten und Ergebnis',
    'v2.copy.crossJson.bullet3': 'DSGVO-Check: Antworten und Stand der Pflichten',
    'v2.copy.crossJson.bullet4':
      'Vollständiges Maßnahmen-Register mit Verknüpfungen, Wirksamkeitsprüfung, Kommentaren, Verlauf und Ticketreferenzen',
    'v2.copy.crossJson.bullet5':
      'Wieder einlesbar im Projektmenü über „Gesamtexport (JSON) importieren“',
    'v2.copy.crossJson.contents1': 'Kopfdaten: Exportart, Version, Risikomodell und Inhaltsstand',
    'v2.copy.crossJson.contents2': 'System, Projekt, Zertifizierungen und Versionsverlauf',
    'v2.copy.crossJson.contents3': 'Bewertungen, eigene Bedrohungen, Katalogstände und Maßnahmen',
    'v2.copy.crossJson.contents4': 'Auswertung und Vergleich',
    'v2.copy.crossJson.contents5':
      'EU-KI-VO-Check, DSGVO-Check, Grundrechte-Folgenabschätzung und Nachweise',
    'v2.copy.crossJson.fria': 'Grundrechte-Folgenabschätzung',
    'v2.copy.crossJson.evidence': 'Nachweise',

    // Across modules: evidence package
    'v2.copy.crossEvidence.title': 'Nachweispaket',
    'v2.copy.crossEvidence.bullet1': 'PDF- und Excel-Bericht zu jedem verwendeten Check',
    'v2.copy.crossEvidence.bullet2':
      'Maschinenlesbarer Stand, wieder einlesbar, ohne interne Angaben wie Kommentare und Verlauf der Maßnahmen',
    'v2.copy.crossEvidence.bullet3': 'Prüfsummenverzeichnis für jede Datei',
    'v2.copy.crossEvidence.bullet4':
      'Herkunftsangaben: Versionen von Anwendung, Katalog und Risikomodell',
    'v2.copy.crossEvidence.contents1':
      'Maschinenlesbarer Stand des Assessments, auch Entscheidungen, Nachweise und Freigabe mit den erfassten Namen und Begründungen',
    'v2.copy.crossEvidence.contents2':
      'PDF- und Excel-Bericht je verwendetem Check in einem eigenen Ordner',
    'v2.copy.crossEvidence.contents3':
      'Inhaltsverzeichnis, Prüfsummen, Herkunftsangaben und eine kurze Lesehilfe',

    // Across modules: Annex IV report, field-mapped export, Measures register
    'v2.copy.crossAnnex.title': 'Anhang-IV-Bericht',
    'v2.copy.crossAnnex.contents1':
      'Anhang-IV-Bericht: alle neun Punkte aus Anhang IV mit Stand und Lücken je Punkt',
    'v2.copy.crossAnnex.contents2':
      'Fassung im OSCAL-Format (Open Security Controls Assessment Language): Pflichtenkatalog, Komponentenbeschreibung, Bewertungsergebnisse und Maßnahmenplan',
    'v2.copy.crossAnnex.contents3':
      'Betreiberdossier: Stand der Betreiberpflichten nach Art. 26 und der Grundrechte-Folgenabschätzung nach Art. 27',
    'v2.copy.crossMapping.title': 'Feldgenauer Export',
    'v2.copy.crossMapping.desc':
      'Die Bewertung des EU-KI-VO-Checks in ein von Ihnen festgelegtes Zielformat übertragen, etwa für ein eigenes System, und als CSV- oder JSON-Datei exportieren.',
    'v2.copy.crossMapping.bullet3': 'Profile im Editor anlegen, mit Vorschau der ersten Zeilen',
    'v2.copy.crossMapping.bullet1': 'Zielspalten, Datentypen und Feldzuordnung festlegen',
    'v2.copy.crossMapping.bullet2': 'Nur vordefinierte Umwandlungen, kein eigener Programmcode',
    'v2.copy.crossMapping.bullet4': 'Wiederverwendbare Profile, als JSON-Datei austauschbar',
    'v2.copy.crossMapping.contents1': 'Die Spalten des gewählten Profils in dessen Reihenfolge',
    'v2.copy.crossMapping.contents2':
      'Je Spalte der Wert aus der Bewertung des EU-KI-VO-Checks, umgewandelt nach den Regeln des Profils',
    'v2.copy.crossMapping.contents3': 'Als CSV- oder JSON-Datei, wie im Profil festgelegt',
    'v2.copy.trChain.title': 'Wirkungskette als Bild',
    'v2.copy.trChain.desc':
      'Die Kette zu {threat} als Vektorgrafik (SVG) oder Pixelbild (PNG). Eine andere Bedrohung wählen Sie in „Wirkungsketten“.',
    'v2.copy.trChain.descNone':
      'Zeigt, welche Bedrohungen eine ausgewählte begünstigen und welche sie selbst begünstigt. Das Bild steht bereit, sobald zur ausgewählten Bedrohung ein Zusammenhang gezeigt wird.',
    'v2.copy.trChain.bullet1': 'Bedrohungen davor und danach mit Restrisiko',
    'v2.copy.trChain.bullet2': 'Stärke und Begründung je Zusammenhang',
    'v2.copy.crossReleaseNote.title': 'Freigabevermerk',
    'v2.copy.crossReleaseNote.desc':
      'Hält fest, wer wann über den Einsatz des Systems entschieden hat, mit den Entscheidungen über hohe und kritische Restrisiken. Er ist keine Unterschrift.',
    'v2.copy.crossReleaseNote.descNone':
      'Über den Einsatz des Systems ist noch nicht entschieden. Den Vermerk gibt es, sobald die Entscheidung unter „Entscheidung & Freigabe“ festgehalten ist.',
    'v2.copy.crossReleaseNote.bullet1': 'Entscheidung, Person, Datum, Auflagen und nächste Überprüfung',
    'v2.copy.crossReleaseNote.bullet2': 'Restrisiken mit Art, Frist und Begründung der Entscheidung',
    'v2.copy.crossReleaseNote.bullet3': 'Voraussetzungen mit ihrem Stand am Tag der Entscheidung',
    // The parts that were recorded, joined with the list words of the language
    'v2.copy.reports.oversight': 'Der Export enthält auch {parts}.',
    'v2.copy.reports.part.decisions': 'Entscheidungen über Restrisiken',
    'v2.copy.reports.part.evidence': 'Nachweise der Wirksamkeit',
    'v2.copy.reports.part.release': 'die Freigabe des Systems',
    'v2.copy.reports.part.review': 'Überprüfungen nach Änderungen',
    'v2.copy.action.release': 'Entscheidung & Freigabe öffnen',
    'v2.copy.crossRegisterCsv.title': 'Maßnahmen-Register als CSV',
    'v2.copy.crossRegisterCsv.desc':
      'Exportiert die Ansicht des Maßnahmen-Registers mit den gesetzten Filtern und der Sortierung.',
    'v2.copy.crossRegisterCsv.bullet1':
      'Je Maßnahme: Kennung, Titel, Status, Herkunft, Verantwortung, Frist, Priorität und Verknüpfungen',
    'v2.copy.crossRegisterCsv.bullet2':
      'Spaltenköpfe, Status und Datumsangaben in der Sprache der Oberfläche',
    'v2.copy.crossRegisterCsv.bullet3': 'Umfang folgt den Filtern im Register',
    'v2.copy.crossRegisterCsv.contents1': 'Eine Zeile je Maßnahme der aktuellen Ansicht',
    'v2.copy.crossRegisterCsv.contents2':
      'Zeichensatz UTF-8, von Excel direkt lesbar; Trennzeichen Semikolon',

    // Across modules: project file (data backup of the whole assessment)
    'v2.copy.crossProject.title': 'Projektdatei',
    'v2.copy.crossProject.desc':
      'Sichert das geöffnete Assessment vollständig als Datei. Damit arbeiten Sie auf einem anderen Gerät oder in einem anderen Browser weiter.',
    'v2.copy.crossProject.bullet1': 'Ihre Datensicherung außerhalb des Browsers',
    'v2.copy.crossProject.bullet2':
      'Wieder einlesbar im Projektmenü über „Projektdatei importieren“',
    'v2.copy.crossProject.contents1': 'Systeminfo, Versionsverlauf und Zertifizierungen',
    'v2.copy.crossProject.contents2': 'Maßnahmen und Einstellungen des Assessments',

    // Button wording: no abbreviations as labels, one wording for one kind of file
    'v2.copy.action.inGerman': '{what} auf Deutsch',
    'v2.copy.action.inEnglish': '{what} auf Englisch',
    'v2.copy.action.xlsx': 'Excel-Datei herunterladen',
    'v2.copy.action.csv': 'CSV-Datei herunterladen',
    'v2.copy.action.json': 'JSON-Datei herunterladen',
    'v2.copy.action.evidenceDownload': 'Nachweispaket herunterladen',
    'v2.copy.action.evidenceVerify': 'Nachweispaket prüfen',
    'v2.copy.action.asFormat': 'Als {format} herunterladen',
    'v2.copy.action.docx': 'Word-Bericht erstellen',
    'v2.copy.action.importStatus': 'Statusdatei einlesen',
    'v2.copy.action.mapping': 'Feldgenauen Export öffnen',
    'v2.copy.action.register': 'Zum Maßnahmen-Register',
    'v2.copy.action.annex': 'Anhang-IV-Bericht öffnen',
    'v2.copy.action.projectFile': 'Projektdatei exportieren',
  },
  en: {
    // Shared
    'v2.copy.module.threatAnalysis': 'AI Risk Check',
    'v2.copy.module.euAiAct': 'EU AI Act Check',
    'v2.copy.module.dsgvo': 'GDPR Check',
    'v2.copy.reportFileWord': 'Report',
    'v2.copy.common.and': 'and',

    // KI-Risiko-Check: PDF report
    'v2.copy.trPdf.title': 'PDF report',
    'v2.copy.trPdf.desc': 'Comprehensive report of the risk assessment.',
    'v2.copy.trPdf.descMm':
      'Comprehensive report of the risk assessment, including the measures linked to threats.',
    'v2.copy.trPdf.bullet1': 'System information and metadata',
    'v2.copy.trPdf.bullet2': 'Risk matrix for inherent risk and residual risk',
    'v2.copy.trPdf.bullet3': 'All assessed threats with their risk values',
    'v2.copy.trPdf.bullet4': 'Linked measures with a unique ID',
    'v2.copy.trPdf.contents1': 'Cover page with status, metadata and key figures',
    'v2.copy.trPdf.contents2': 'Table of contents',
    'v2.copy.trPdf.contents3': 'System description',
    'v2.copy.trPdf.contents4':
      'Management summary with both matrices and the distribution by risk level',
    'v2.copy.trPdf.contents5': 'Next steps',
    'v2.copy.trPdf.contents6': 'Assessment of each relevant threat',
    'v2.copy.trPdf.contents7': 'Registered measures',
    'v2.copy.trPdf.contents11':
      'Where available: decisions on residual risks, evidence of effectiveness, threat chains, release of the system and reviews after changes',
    'v2.copy.trPdf.contents8':
      'Appendices: threats that are not relevant, open catalog entries, framework references, document information, form for statement and signature',
    'v2.copy.trPdf.contents9': 'Legal notices',
    'v2.copy.trPdf.contents10': 'Every page carries the imprint “{label}” at the bottom',
    'v2.copy.trPdf.contents10Both':
      'Every page carries the imprint “{label}” at the bottom, the German report “{other}”',

    // KI-Risiko-Check: Excel workbook
    'v2.copy.trXlsx.title': 'Excel workbook',
    'v2.copy.trXlsx.desc':
      'Complete workbook with system overview, risk assessment, measure plan and review context.',
    'v2.copy.trXlsx.descMm':
      'Workbook with system overview, risk assessment and measures, plus decisions, evidence, threat chains, release and reviews as far as the assessment contains them.',
    'v2.copy.trXlsx.bullet1': 'All threats, including those not relevant',
    'v2.copy.trXlsx.bullet2': 'System information on a separate sheet',
    'v2.copy.trXlsx.bullet3': 'Inherent risk and residual risk in separate columns',
    'v2.copy.trXlsx.bullet4': 'Registered measures with review details',
    'v2.copy.trXlsx.bullet5': 'Color-coded by risk level',
    'v2.copy.trXlsx.contents1': 'System overview: system, assessment status and export information',
    'v2.copy.trXlsx.contents2': 'Decision log',
    'v2.copy.trXlsx.contents3':
      'Risk assessment: all threats with the assessment columns of the risk model',
    'v2.copy.trXlsx.contents4': 'Measure plan',
    'v2.copy.trXlsx.contents5': 'Registered measures with scope and register, on two sheets',
    'v2.copy.trXlsx.contents6': 'References to frameworks',
    'v2.copy.trXlsx.contents7':
      'Decisions on residual risks, evidence of effectiveness, threat chains, release and reviews, each on a sheet of its own',

    // KI-Risiko-Check: CSV export
    'v2.copy.trCsv.title': 'CSV export',
    'v2.copy.trCsv.desc': 'Table file with the risk assessment per threat, readable in Excel.',
    'v2.copy.trCsv.descMm':
      'Table file with the risk assessment per threat and the register of the linked measures, readable in Excel.',
    'v2.copy.trCsv.bullet1': 'All threats, including those not relevant',
    'v2.copy.trCsv.bullet2': 'Inherent risk and residual risk in separate columns',
    'v2.copy.trCsv.bullet3': 'Measures register as a separate block',
    'v2.copy.trCsv.bullet4': 'UTF-8 encoding that Excel reads directly; semicolon as separator',
    'v2.copy.trCsv.contents1': 'Block 1: one row per threat with all assessment columns',
    'v2.copy.trCsv.contents2': 'Block 2: Measures register',
    'v2.copy.trCsv.contents3': 'Protection against formulas in cells',

    // KI-Risiko-Check: risk matrix as image
    'v2.copy.trMatrix.title': 'Risk matrix as image',
    'v2.copy.trMatrix.desc':
      'The risk matrix for inherent risk and residual risk as a vector graphic (SVG) or raster image (PNG), for example for slides and management reviews.',
    'v2.copy.trMatrix.bullet1': 'Both matrices side by side',
    'v2.copy.trMatrix.bullet2': 'Colors and risk levels as in the PDF report and the Word report',
    'v2.copy.trMatrix.bullet2Pdf': 'Colors and risk levels as in the PDF report',
    'v2.copy.trMatrix.bullet3': 'SVG scales without loss, PNG is quick to insert',
    'v2.copy.trMatrix.contents1': 'Matrix for inherent risk and matrix for residual risk',
    'v2.copy.trMatrix.contents2': 'Each cell shows the number of assessed threats',

    // KI-Risiko-Check: comparison report
    'v2.copy.trCompare.title': 'Comparison report',
    'v2.copy.trCompare.desc':
      'Result of the comparison with the loaded comparison baseline as a report.',
    'v2.copy.trCompare.descXlsx':
      'Result of the comparison with the loaded comparison baseline as a report or as a workbook.',
    'v2.copy.trCompare.bullet1': 'Details of both versions',
    'v2.copy.trCompare.bullet2': 'Changed key figures and their context',
    'v2.copy.trCompare.bullet3': 'Change per threat with residual risk',
    'v2.copy.trCompare.bullet4': 'Changed status, new and removed threats',
    'v2.copy.trCompare.bullet5':
      'Workbook: every change with old and new residual risk, inherent risk and status',
    'v2.copy.trCompare.bullet6': 'Workbook: current risk assessment as a separate sheet',
    'v2.copy.trCompare.bulletUse': 'Shows what has changed since the comparison baseline',
    'v2.copy.trCompare.note':
      'Requires a loaded comparison baseline (AI Risk Check, Comparison view).',
    'v2.copy.trCompare.contents1': 'Details of both versions with date and catalog version',

    // EU-KI-VO-Check: PDF report
    'v2.copy.kivoPdf.title': 'PDF report',
    'v2.copy.kivoPdf.desc':
      'Complete classification report under the EU AI Act with risk class, decision path and obligations.',
    'v2.copy.kivoPdf.descMm':
      'Complete classification report under the EU AI Act with risk class, decision path and obligations, plus the linked measures.',
    'v2.copy.kivoPdf.bullet1': 'Cover page with risk class and role',
    'v2.copy.kivoPdf.bullet2': 'Complete decision path',
    'v2.copy.kivoPdf.bullet3': 'Obligations review with evidence',
    'v2.copy.kivoPdf.bullet4': 'Legal notices',
    'v2.copy.kivoPdf.contents1':
      'Cover page with classification, role, key figures and obligation groups',
    'v2.copy.kivoPdf.contents2': 'Summary, system description, classification and decision path',
    'v2.copy.kivoPdf.contents3': 'Obligations review with evidence',
    'v2.copy.kivoPdf.contents4': 'Measures for the obligations, as far as linked',
    'v2.copy.kivoPdf.contents5':
      'Fundamental rights impact assessment with reference to the DPIA, as far as documented',
    'v2.copy.kivoPdf.contents6':
      'Evidence on the Digital Operational Resilience Act (DORA) for the financial sector, if applicable',
    'v2.copy.kivoPdf.contents7':
      'Appendices: legal sources, document information, form for statement and signature',

    // EU-KI-VO-Check: Excel workbook
    'v2.copy.kivoXlsx.title': 'Excel workbook',
    'v2.copy.kivoXlsx.desc': 'All classification data in one workbook.',
    'v2.copy.kivoXlsx.descMm':
      'All classification data in one workbook, with a separate register of the linked measures.',
    'v2.copy.kivoXlsx.bullet1': 'Classification summary',
    'v2.copy.kivoXlsx.bullet2': 'Complete decision path',
    'v2.copy.kivoXlsx.bullet3': 'Obligations and requirements with the status of each requirement',
    'v2.copy.kivoXlsx.bullet4': 'Origin of the content',
    'v2.copy.kivoXlsx.contents1': 'Overview, inputs and decision path',
    'v2.copy.kivoXlsx.contents2': 'Obligations and requirements with evidence and confirmation',
    'v2.copy.kivoXlsx.contents3': 'Superseded requirements and legal status with the official sources',
    'v2.copy.kivoXlsx.contents4': 'Measures: scope and register',
    'v2.copy.kivoXlsx.contents5':
      'Fundamental rights impact assessment and digital operational resilience (DORA), if applicable',

    // EU-KI-VO-Check: status file
    'v2.copy.kivoJson.title': 'Status file (JSON)',
    'v2.copy.kivoJson.desc': 'Re-importable state of the EU AI Act classification.',
    'v2.copy.kivoJson.descMm':
      'Re-importable state of the EU AI Act classification, with the linked measures as audit evidence.',
    'v2.copy.kivoJson.c1': 'Answers of the question tree and decision path',
    'v2.copy.kivoJson.c2': 'Result with role and risk class',
    'v2.copy.kivoJson.c3': 'Obligation items with completion status and confirmations',
    'v2.copy.kivoJson.c4': 'Evidence and fundamental rights impact assessment',
    'v2.copy.kivoJson.c5': 'Linked measures',
    'v2.copy.kivoJson.c6': 'Provenance of the content and legal status',
    'v2.copy.kivoJson.bullet1': 'Answers and complete decision path',
    'v2.copy.kivoJson.bullet2': 'Result, completed obligation items and confirmations',
    'v2.copy.kivoJson.bullet3':
      'Evidence, fundamental rights impact assessment and origin of the content',
    'v2.copy.kivoJson.bullet4': 'Linked measures with IDs and checksum',
    'v2.copy.kivoJson.bullet5':
      'Importing restores the state of the EU AI Act Check; the Measures register remains unchanged',

    // EU-KI-VO-Check: import status file
    'v2.copy.kivoImport.title': 'Import status file',
    'v2.copy.kivoImport.desc':
      'Import a previously exported status file of the EU AI Act Check (.json, at most 32 MB) and continue working with that state.',
    'v2.copy.kivoImport.bullet1':
      'Restores the decision path, answers and completed obligation items',
    'v2.copy.kivoImport.bullet2': 'Checks file type and structure before applying the file',
    'v2.copy.kivoImport.bullet3': 'The application asks before replacing the current state',
    'v2.copy.kivoImport.bullet4':
      'If the content differs, a notice points out that the classification needs to be reviewed',

    // EU-KI-VO-Check: decision path as image
    'v2.copy.kivoFlowchart.title': 'Decision path as image',
    'v2.copy.kivoFlowchart.desc':
      'The answered decision path of the classification as a vector graphic (SVG) or raster image (PNG).',
    'v2.copy.kivoFlowchart.bullet1': 'Every answered step with question and answer',
    'v2.copy.kivoFlowchart.bullet2': 'Result with the risk class highlighted in color',
    'v2.copy.kivoFlowchart.bullet3': 'SVG scales without loss, PNG is quick to insert',

    // DSGVO-Check: PDF report
    'v2.copy.dsgvoPdf.title': 'PDF report',
    'v2.copy.dsgvoPdf.desc': 'Complete report of the GDPR pre-check with the DPIA assessment.',
    'v2.copy.dsgvoPdf.descMm':
      'Complete report of the GDPR pre-check with the DPIA assessment and the linked GDPR measures.',
    'v2.copy.dsgvoPdf.bullet1': 'Result and risk of the pre-check',
    'v2.copy.dsgvoPdf.bullet2':
      'DPIA assessment under the WP 248 guidelines with the minimum content under Art. 35(7)',
    'v2.copy.dsgvoPdf.bullet3': 'All answers with comments and recommended actions',
    'v2.copy.dsgvoPdf.bullet4': 'Legal notices',
    'v2.copy.dsgvoPdf.contents1': 'Cover page and table of contents',
    'v2.copy.dsgvoPdf.ch.system': 'System',
    'v2.copy.dsgvoPdf.ch.result': 'Result',
    'v2.copy.dsgvoPdf.ch.dpia':
      'DPIA with reference to the fundamental rights impact assessment, if applicable',
    'v2.copy.dsgvoPdf.ch.ropa': 'Details for the record of processing activities',
    'v2.copy.dsgvoPdf.ch.sections': 'Overview of the sections',
    'v2.copy.dsgvoPdf.ch.answers': 'Answers with comments',
    'v2.copy.dsgvoPdf.ch.recs': 'Recommended actions',
    'v2.copy.dsgvoPdf.ch.plausibility': 'Plausibility notes, where available',
    'v2.copy.dsgvoPdf.ch.duties': 'Obligations by role',
    'v2.copy.dsgvoPdf.ch.crosswalk':
      'Dual regulation under the EU AI Act and the GDPR, once the AI system is classified',
    'v2.copy.dsgvoPdf.ch.measures': 'Measures for the checkpoints, as far as linked',
    'v2.copy.dsgvoPdf.ch.checkpoints': 'Checkpoints',
    'v2.copy.dsgvoPdf.ch.annexA':
      'Appendices: legal status, document information, form for statement and signature',
    'v2.copy.dsgvoPdf.ch.legal': 'Legal notices',

    // DSGVO-Check: Excel workbook
    'v2.copy.dsgvoXlsx.title': 'Excel workbook',
    'v2.copy.dsgvoXlsx.desc':
      'Workbook with questionnaire, DPIA assessment under the WP 248 guidelines and recommended actions, plus document information.',
    'v2.copy.dsgvoXlsx.descMm':
      'Workbook with questionnaire, DPIA assessment under the WP 248 guidelines, recommended actions and linked measures, plus document information.',
    'v2.copy.dsgvoXlsx.bullet1': 'All questions with answer, article and comment',
    'v2.copy.dsgvoXlsx.bullet2': 'DPIA result and the nine criteria under WP 248',
    'v2.copy.dsgvoXlsx.bullet3': 'Recommended actions',
    'v2.copy.dsgvoXlsx.bullet3Mm': 'Recommended actions and Measures register',
    'v2.copy.dsgvoXlsx.bullet4': 'Document information with system, assessment ID and version',
    'v2.copy.dsgvoXlsx.contents1':
      'Questions: all visible questions with answer, article and comment',
    'v2.copy.dsgvoXlsx.contents2':
      'Impact assessment: DPIA verdict and the nine criteria under WP 248, including derived ones',
    'v2.copy.dsgvoXlsx.contents3': 'Recommended actions (if any) and document information',
    'v2.copy.dsgvoXlsx.contents3Mm':
      'Recommended actions (if any), Measures register and document information',
    'v2.copy.dsgvoXlsx.contents4':
      'Details for the record of processing activities, obligations by role with status and evidence, relation to the AI Act',

    // DSGVO-Check: CSV export
    'v2.copy.dsgvoCsv.title': 'CSV export',
    'v2.copy.dsgvoCsv.desc':
      'Table file with questionnaire, recommendations and DPIA verdict, readable in Excel.',
    'v2.copy.dsgvoCsv.bullet1': 'Questionnaire with answers, articles and comments',
    'v2.copy.dsgvoCsv.bullet2': 'Recommended actions',
    'v2.copy.dsgvoCsv.bullet3': 'DPIA verdict',
    'v2.copy.dsgvoCsv.bullet4': 'Register of the linked GDPR measures',
    'v2.copy.dsgvoCsv.contents1':
      'Block 1: ID, section, question, answer, article and comment of the visible questions',
    'v2.copy.dsgvoCsv.contents2': 'Block 2: recommended actions, block 3: DPIA verdict',
    'v2.copy.dsgvoCsv.contents2Mm':
      'Block 2: recommended actions, block 3: DPIA verdict, followed by the measures block',
    'v2.copy.dsgvoCsv.contents3':
      'UTF-8 encoding that Excel reads directly; semicolon as separator',

    // DSGVO-Check: status file
    'v2.copy.dsgvoJson.title': 'Status file (JSON)',
    'v2.copy.dsgvoJson.desc': 'Re-importable state of the GDPR assessment.',
    'v2.copy.dsgvoJson.descMm':
      'Re-importable state of the GDPR assessment, with the linked measures as audit evidence.',
    'v2.copy.dsgvoJson.bullet1': 'All answers, comments and the status of the obligations',
    'v2.copy.dsgvoJson.bullet2': 'Completion note, if any',
    'v2.copy.dsgvoJson.bullet3': 'Linked measures with IDs and checksum',
    'v2.copy.dsgvoJson.bullet4':
      'Importing restores the state of the GDPR Check; the Measures register remains unchanged',
    'v2.copy.dsgvoJson.contents1': 'Marked as a GDPR state with timestamp and project',
    'v2.copy.dsgvoJson.contents2': 'Complete state of the assessment with obligations and comments',
    'v2.copy.dsgvoJson.contents3': 'Measures block',

    // DSGVO-Check: import status file
    'v2.copy.dsgvoImport.title': 'Import status file',
    'v2.copy.dsgvoImport.desc':
      'Import a previously exported status file of the GDPR Check (.json) and continue working with that state.',
    'v2.copy.dsgvoImport.bullet1': 'Restores answers and comments',
    'v2.copy.dsgvoImport.bullet2': 'Checks file type and structure before applying the file',
    'v2.copy.dsgvoImport.bullet3': 'Matches the status file of the GDPR Check',
    'v2.copy.dsgvoImport.contents1': 'Answers and comments of all sections',
    'v2.copy.dsgvoImport.contents2': 'Status of the obligations and closing note, if included',

    // DSGVO-Check: backup points
    'v2.copy.dsgvoBackup.title': 'Backup points',
    'v2.copy.dsgvoBackup.desc':
      'Backup points keep the answers and comments of the GDPR Check. They are stored in the assessment and included in the project file, the package and backups, not in reports. They do not replace a downloaded backup.',
    'v2.copy.dsgvoBackup.bullet1':
      'Automatically before a reset and before every import, and also on request',
    'v2.copy.dsgvoBackup.bullet2': 'Up to five backup points',
    'v2.copy.dsgvoBackup.bullet3': 'Restore directly in the application',
    'v2.copy.dsgvoBackup.contents1':
      'Answers, comments, current section, status of the obligations and completion note',

    // Across modules: Word report
    'v2.copy.crossDocx.title': 'Word report',
    'v2.copy.crossDocx.desc':
      'Editable version of the reports for your own elaboration and revision. You choose the contents and whether one combined document or one document per module is created.',
    'v2.copy.crossDocx.bullet1': 'Cover page and updatable table of contents',
    'v2.copy.crossDocx.bullet2': '{modules}, as far as they are used in the assessment',
    'v2.copy.crossDocx.bullet3':
      'Registers for risks, DPIA, obligations and measures, fully editable',
    'v2.copy.crossDocx.bullet4': 'Choice of contents, output and language',
    'v2.copy.crossDocx.contents1': 'Cover page and updatable table of contents',
    'v2.copy.crossDocx.contents2':
      'AI Risk Check: summary with risk matrix, risk register, threat evaluations, measures, decisions on residual risks, evidence of effectiveness, threat chains, release, reviews, framework references',
    'v2.copy.crossDocx.contents3': '{modules}: the same chapters as in the PDF report',
    'v2.copy.crossDocx.contents4': 'Document information and legal notice',

    // Across modules: full export
    'v2.copy.crossJson.title': 'Full export (JSON)',
    'v2.copy.crossJson.desc':
      'Complete, re-importable export of all assessment data with the entire Measures register.',
    'v2.copy.crossJson.bullet1': 'AI Risk Check: all threats with their assessment',
    'v2.copy.crossJson.bullet2': 'EU AI Act Check: answers and result',
    'v2.copy.crossJson.bullet3': 'GDPR Check: answers and status of the obligations',
    'v2.copy.crossJson.bullet4':
      'Complete Measures register with links, effectiveness review, comments, history and ticket references',
    'v2.copy.crossJson.bullet5':
      'Re-importable from the project menu via “Import full export (JSON)”',
    'v2.copy.crossJson.contents1':
      'Header data: export type, version, risk model and content version',
    'v2.copy.crossJson.contents2': 'System, project, certifications and version history',
    'v2.copy.crossJson.contents3': 'Assessments, custom threats, catalog versions and measures',
    'v2.copy.crossJson.contents4': 'Results and comparison',
    'v2.copy.crossJson.contents5':
      'EU AI Act Check, GDPR Check, fundamental rights impact assessment and evidence',
    'v2.copy.crossJson.fria': 'fundamental rights impact assessment',
    'v2.copy.crossJson.evidence': 'evidence',

    // Across modules: evidence package
    'v2.copy.crossEvidence.title': 'Evidence package',
    'v2.copy.crossEvidence.bullet1': 'PDF report and Excel report for every check that was used',
    'v2.copy.crossEvidence.bullet2':
      'Machine-readable state, re-importable, without internal details such as comments and history of the measures',
    'v2.copy.crossEvidence.bullet3': 'Checksum list for every file',
    'v2.copy.crossEvidence.bullet4':
      'Provenance data: versions of the application, catalog and risk model',
    'v2.copy.crossEvidence.contents1':
      'Machine-readable state of the assessment, including decisions, evidence and release with the names and reasons entered',
    'v2.copy.crossEvidence.contents2':
      'PDF report and Excel report per check used, in a folder of their own',
    'v2.copy.crossEvidence.contents3':
      'Table of contents, checksums, provenance details and a short reading guide',

    // Across modules: Annex IV report, field-mapped export, Measures register
    'v2.copy.crossAnnex.title': 'Annex IV report',
    'v2.copy.crossAnnex.contents1':
      'Annex IV report: all nine Annex IV points with status and gaps for each point',
    'v2.copy.crossAnnex.contents2':
      'Version in OSCAL format (Open Security Controls Assessment Language): catalog of obligations, component definition, assessment results and plan of action',
    'v2.copy.crossAnnex.contents3':
      'Deployer dossier: status of the deployer obligations under Art. 26 and of the fundamental rights impact assessment under Art. 27',
    'v2.copy.crossMapping.title': 'Field-mapped export',
    'v2.copy.crossMapping.desc':
      'Transfer the assessment of the EU AI Act Check into a target format you define, for example for your own system, and export it as a CSV or JSON file.',
    'v2.copy.crossMapping.bullet3': 'Create profiles in the editor, with a preview of the first rows',
    'v2.copy.crossMapping.bullet1': 'Define target columns, data types and field mapping',
    'v2.copy.crossMapping.bullet2': 'Only predefined transformations, no custom program code',
    'v2.copy.crossMapping.bullet4': 'Reusable profiles, shareable as a JSON file',
    'v2.copy.crossMapping.contents1': 'The columns of the selected profile in its order',
    'v2.copy.crossMapping.contents2':
      'For each column the value from the assessment of the EU AI Act Check, converted by the rules of the profile',
    'v2.copy.crossMapping.contents3': 'As a CSV or JSON file, as set in the profile',
    'v2.copy.trChain.title': 'Threat chain as image',
    'v2.copy.trChain.desc':
      'The chain of {threat} as a vector graphic (SVG) or raster image (PNG). You choose another threat in “Threat chains”.',
    'v2.copy.trChain.descNone':
      'Shows which threats enable a selected one and which ones it enables. The image is available once a link of the selected threat is shown.',
    'v2.copy.trChain.bullet1': 'Threats before and after with their residual risk',
    'v2.copy.trChain.bullet2': 'Strength and reason of every link',
    'v2.copy.crossReleaseNote.title': 'Release note',
    'v2.copy.crossReleaseNote.desc':
      'Records who decided on the use of the system and when, with the decisions on high and critical residual risks. It is not a signature.',
    'v2.copy.crossReleaseNote.descNone':
      'There is no decision on the use of the system yet. The note is available once the decision is recorded under “Decision & release”.',
    'v2.copy.crossReleaseNote.bullet1': 'Decision, person, date, conditions and next review',
    'v2.copy.crossReleaseNote.bullet2': 'Residual risks with kind, date and justification of the decision',
    'v2.copy.crossReleaseNote.bullet3': 'Conditions for the release with their state on the day of the decision',
    // The parts that were recorded, joined with the list words of the language
    'v2.copy.reports.oversight': 'The export also contains {parts}.',
    'v2.copy.reports.part.decisions': 'decisions on residual risks',
    'v2.copy.reports.part.evidence': 'evidence of effectiveness',
    'v2.copy.reports.part.release': 'the release of the system',
    'v2.copy.reports.part.review': 'reviews after changes',
    'v2.copy.action.release': 'Open Decision & release',
    'v2.copy.crossRegisterCsv.title': 'Measures register as CSV',
    'v2.copy.crossRegisterCsv.desc':
      'Exports the current view of the Measures register with the filters and sorting applied.',
    'v2.copy.crossRegisterCsv.bullet1':
      'For each measure: ID, title, status, origin, owner, due date, priority and links',
    'v2.copy.crossRegisterCsv.bullet2':
      'Column headers, status and dates in the interface language',
    'v2.copy.crossRegisterCsv.bullet3': 'Scope follows the filters in the register',
    'v2.copy.crossRegisterCsv.contents1': 'One row per measure of the current view',
    'v2.copy.crossRegisterCsv.contents2':
      'UTF-8 encoding that Excel reads directly; semicolon as separator',

    // Across modules: project file (data backup of the whole assessment)
    'v2.copy.crossProject.title': 'Project file',
    'v2.copy.crossProject.desc':
      'Saves the open assessment completely as a file, so you can continue on another device or in another browser.',
    'v2.copy.crossProject.bullet1': 'Your data backup outside the browser',
    'v2.copy.crossProject.bullet2':
      'Can be imported again in the project menu with “Import project file”',
    'v2.copy.crossProject.contents1': 'System info, version history and certifications',
    'v2.copy.crossProject.contents2': 'Measures and settings of the assessment',

    // Button wording: no abbreviations as labels, one wording for one kind of file
    'v2.copy.action.inGerman': '{what} in German',
    'v2.copy.action.inEnglish': '{what} in English',
    'v2.copy.action.xlsx': 'Download Excel file',
    'v2.copy.action.csv': 'Download CSV file',
    'v2.copy.action.json': 'Download JSON file',
    'v2.copy.action.evidenceDownload': 'Download evidence package',
    'v2.copy.action.evidenceVerify': 'Verify evidence package',
    'v2.copy.action.asFormat': 'Download as {format}',
    'v2.copy.action.docx': 'Create Word report',
    'v2.copy.action.importStatus': 'Import status file',
    'v2.copy.action.mapping': 'Open field-mapped export',
    'v2.copy.action.register': 'Go to Measures register',
    'v2.copy.action.annex': 'Open Annex IV report',
    'v2.copy.action.projectFile': 'Export project file',
  },
};
