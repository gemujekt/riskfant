/**
 * @file i18n/ui-v2/dsgvo.js
 * DE/EN texts of the new interface, area "dsgvo" (src/ui-v2/). Merged into UI_V2_MESSAGES by
 * src/i18n/ui-v2.js; parity and placeholders are checked by scripts/verify-i18n-completeness.mjs.
 * Keys: v2.dsgvo.<topic>.<name>. Module names: DE KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
 * EN AI Risk Check, EU AI Act Check, GDPR Check (src/ui-v2/lib/module-names.js).
 */
export default {
  de: {
    'v2.dsgvo.ref.section': 'Abschnitt {n}',
    'v2.dsgvo.ref.question': '{section}, Frage {no}',
    'v2.dsgvo.ladder.applicability': 'Anwendbarkeit (Art. 2, 3)',
    'v2.dsgvo.ladder.art35Examples': 'Regelbeispiele Art. 35 Abs. 3 lit. a bis c',
    'v2.dsgvo.ladder.mussList': 'Muss-Liste Art. 35 Abs. 4',
    'v2.dsgvo.ladder.wpTwoCriteria': 'WP248: zwei oder mehr Kriterien (Regelvermutung)',
    'v2.dsgvo.ladder.wpThreshold': 'Gewichteter WP248-Wert ab Schwelle „dringend empfohlen“',
    'v2.dsgvo.ladder.wpRecommend': 'Gewichteter WP248-Wert ab Schwelle „empfohlen“',
    'v2.dsgvo.ladder.singleC4': 'Einzelkriterium C4 (Art. 9/10)',
    'v2.dsgvo.ladder.art9LargeScale': 'Art. 9 in großem Umfang',
    'v2.dsgvo.ladder.art9Vulnerable': 'Art. 9 und schutzbedürftige Betroffene',
    'v2.dsgvo.ladder.evaluationOpen': 'Angabe zu Art. 35 Abs. 3 lit. a offen',
    'v2.dsgvo.ladder.mussOpen': 'Muss-Listen-Prüfung offen oder manuell',
    'v2.dsgvo.ladder.noTrigger': 'Kein Pflichttatbestand (Einzelfallentscheidung)',
    'v2.dsgvo.crosswalk.aiNotIncluded':
      'Modul EU-KI-VO-Check ist nicht aktiv.',
    'v2.dsgvo.crosswalk.aiNotHighRisk':
      'Laut EU-KI-VO-Einstufung greift in diesem Bereich keine Pflicht.',
    'v2.dsgvo.crosswalk.gdprNotApplicable': 'DSGVO laut Anwendungsbereich nicht anwendbar.',
    'v2.dsgvo.crosswalk.noArt22':
      'Keine automatisierte Einzelentscheidung (Art. 22) laut Antworten.',
    'v2.dsgvo.reset.backupNote':
      'Vor dem Zurücksetzen legt die Anwendung automatisch einen Sicherungspunkt an. Sie finden ihn unter „Sicherungen anzeigen“.',
    'v2.dsgvo.article.noEntry': 'Kein Eintrag im Artikelregister',
    'v2.dsgvo.article.close': 'Artikelinformation schließen',
    'v2.dsgvo.article.related': 'Weitere Fragen mit diesem Artikel',
    'v2.dsgvo.route.assessmentTitle': 'DSGVO-Check: Bewertung',
    'v2.dsgvo.route.reportTitle': 'DSGVO-Check: Ergebnis & Bericht',
    'v2.dsgvo.nav.assessment': 'Bewertung',
    'v2.dsgvo.nav.report': 'Ergebnis & Bericht',
    'v2.dsgvo.nav.answered': '{answered}/{total} beantwortet',
    'v2.dsgvo.nav.notStarted': 'Noch nicht begonnen',
    'v2.dsgvo.nav.noInput': 'Nach der Bewertung',
    'v2.dsgvo.nav.changedSinceFinal': 'Seit Abschluss geändert',
    'v2.dsgvo.nav.finalizedWithOpen': 'Mit offenen Fragen abgeschlossen',
    'v2.dsgvo.nav.finalized': 'Abgeschlossen',
    'v2.dsgvo.nav.notFinalized': 'Noch nicht abgeschlossen',
    'v2.dsgvo.checkpoints.sourceLabel': 'DSGVO-Prüfpunkte',
    'v2.dsgvo.checkpoints.detailTriggered': 'DSGVO-Prüfpunkt, ausgelöst durch {triggers}',
    'v2.dsgvo.checkpoints.detailVerdict': 'DSGVO-Prüfpunkt, {verdict}',
    'v2.dsgvo.search.questionSub': 'DSGVO, {section} {no}, {article}',
    'v2.dsgvo.search.kindQuestion': 'Frage',
    'v2.dsgvo.search.flagSub': 'DSGVO, {state}, {kind}',
    'v2.dsgvo.search.kindCheckpoint': 'Prüfpunkt',
    'v2.dsgvo.search.articleSub': 'DSGVO-Artikel, zuerst in {section} {no}',
    'v2.dsgvo.search.kindArticle': 'Artikel',
    'v2.dsgvo.flag.active': 'aktiv',
    'v2.dsgvo.flag.inactive': 'inaktiv',
    'v2.dsgvo.flag.kindCheckpoint': 'Prüfpunkt',
    'v2.dsgvo.flag.kindInternal': 'nur für die Auswertung',
    'v2.dsgvo.tile.progress': '{percent} % bearbeitet',
    'v2.dsgvo.verdict.none': 'Noch kein Urteil',
    'v2.dsgvo.count.checkpoints.one': '{n} Prüfpunkt',
    'v2.dsgvo.count.checkpoints.other': '{n} Prüfpunkte',
    'v2.dsgvo.count.moreNotes.one': '{n} Hintergrundsignal',
    'v2.dsgvo.count.moreNotes.other': '{n} Hintergrundsignale',
    'v2.dsgvo.risk.provisionalHint': 'Kann sich mit den offenen Fragen noch ändern',
    'v2.dsgvo.risk.provisional': 'Datenschutz-Risiko vorläufig: {level}',
    'v2.dsgvo.risk.tile': 'Datenschutz-Risiko {level}',
    'v2.dsgvo.risk.label': 'Datenschutz-Risiko: {level}',
    'v2.dsgvo.next.start.text':
      'DSGVO-Bewertung beginnen: zuerst Anwendungsbereich und Rolle klären.',
    'v2.dsgvo.next.start.label': 'Bewertung beginnen',
    'v2.dsgvo.next.notApplicable.text':
      'Die DSGVO ist laut Angaben nicht anwendbar. Begründung dokumentieren.',
    'v2.dsgvo.next.notApplicable.label': 'Anwendbarkeit prüfen',
    'v2.dsgvo.next.manual.text':
      'DSFA-Prüfung offen: Die Trägerschaft bestimmt, welche Liste nach Art. 35 Abs. 4 gilt.',
    'v2.dsgvo.next.country.text':
      'DSFA-Prüfung offen: Das Land der Aufsicht bestimmt, welche Liste nach Art. 35 Abs. 4 gilt.',
    'v2.dsgvo.next.country.label': 'Land der Aufsicht angeben',
    'v2.dsgvo.next.manual.label': 'Trägerschaft klären',
    'v2.dsgvo.next.muss.textOne':
      'DSFA-Prüfung offen: {n} Position der Muss-Liste der Datenschutzkonferenz (DSK) prüfen.',
    'v2.dsgvo.next.muss.text':
      'DSFA-Prüfung offen: {n} Positionen der Muss-Liste der Datenschutzkonferenz (DSK) prüfen.',
    'v2.dsgvo.next.muss.label': 'Muss-Liste prüfen',
    'v2.dsgvo.next.evaluation.text':
      'DSFA-Prüfung offen: Stützen sich Entscheidungen auf die Bewertung (Art. 35 Abs. 3 lit. a)?',
    'v2.dsgvo.next.evaluation.label': 'Frage beantworten',
    'v2.dsgvo.progress.hint': 'Bedingt nicht zutreffende Fragen zählen nicht als offen.',
    'v2.dsgvo.next.high.text': '{title} (hohe Priorität).',
    'v2.dsgvo.next.high.label': 'Empfehlungen ansehen',
    'v2.dsgvo.next.open.text.one': '{n} offene Frage in „{section}“.',
    'v2.dsgvo.next.open.text.other': '{n} offene Fragen in „{section}“.',
    'v2.dsgvo.next.open.label': 'Weiter bewerten',
    'v2.dsgvo.next.obl.text':
      'Pflichtenstand {coverage} % nachweisbar erfüllt: Nachweise ergänzen.',
    'v2.dsgvo.next.obl.label': 'Pflichtenstand pflegen',
    'v2.dsgvo.next.finalize.text':
      'Alle Fragen beantwortet: Bewertung abschließen und Bericht exportieren.',
    'v2.dsgvo.next.finalize.label': 'Zu Ergebnis & Bericht',
    'v2.dsgvo.next.done.text': 'Bewertung abgeschlossen. Bericht exportieren.',
    'v2.dsgvo.next.changed.text':
      'Seit dem Abschluss geändert: Ergebnis prüfen und die Bewertung erneut abschließen.',
    'v2.dsgvo.finalize.doneOpen.one': 'Bewertung mit einer offenen Frage abgeschlossen.',
    'v2.dsgvo.finalize.doneOpen.other': 'Bewertung mit {n} offenen Fragen abgeschlossen.',
    'v2.dsgvo.finalize.done':
      'Bewertung abgeschlossen. Der Abschlussvermerk steht im Urteil und im Bericht.',
    'v2.dsgvo.finalize.noAnswers':
      'Noch keine Frage beantwortet: Eine Bewertung ohne Angaben lässt sich nicht abschließen.',
    'v2.dsgvo.finalize.confirmTitle': 'Bewertung mit offenen Fragen abschließen?',
    'v2.dsgvo.finalize.confirmText':
      'Sie haben {answered} von {total} zutreffenden Fragen beantwortet. Offene Fragen gehen nicht in das Ergebnis ein; der Abschluss wird als „mit offenen Fragen“ gekennzeichnet.',
    'v2.dsgvo.finalize.confirmReview':
      'Sie haben {answered} von {total} zutreffenden Fragen beantwortet. Ohne die fehlenden Angaben bleibt die DSFA-Prüfung offen; der Abschluss wird als „mit offenen Fragen“ gekennzeichnet.',
    'v2.dsgvo.finalize.confirmLabel': 'Trotzdem abschließen',
    'v2.dsgvo.report.intro':
      'Ergebnis der DSGVO- und DSFA-Bewertung, berechnet aus Ihren Antworten. Abschnitte aufklappen für Details.',
    'v2.dsgvo.report.toAssessment': 'Zur Bewertung',
    'v2.dsgvo.action.exports': 'Exportieren',
    'v2.dsgvo.action.finalize': 'Bewertung abschließen',
    'v2.dsgvo.action.finalizeAgain': 'Erneut abschließen',
    'v2.dsgvo.report.emptyTitle': 'Noch keine Angaben',
    'v2.dsgvo.report.emptyText':
      'Der Bericht entsteht aus Ihren Antworten in der DSGVO-Bewertung: DSFA-Urteil, Prüfpunkte, Empfehlungen und Pflichtenstand erscheinen mit den ersten Antworten. Beginnen Sie mit dem Anwendungsbereich.',
    'v2.dsgvo.report.accAnswers':
      'Fragebogen: {n} Fragen, davon {applicable} zutreffend, mit Antwort und Kommentar',
    'v2.dsgvo.report.accVerdict': 'DSFA-Begründung, WP248 und Ampel',
    'v2.dsgvo.report.accCrosswalk': 'Doppelregulierung: EU-KI-VO und DSGVO',
    'v2.dsgvo.report.allExports': 'Alle Exporte & Berichte',
    'v2.dsgvo.answers.filterLabel': 'Fragebogen filtern',
    'v2.dsgvo.answers.filterAll': 'Alle ({n})',
    'v2.dsgvo.answers.filterVisible': 'Zutreffende ({n})',
    'v2.dsgvo.answers.filterOpen': 'Offene ({n})',
    'v2.dsgvo.filter.withComment': 'Mit Kommentar ({n})',
    'v2.dsgvo.answers.colNo': 'Nr.',
    'v2.dsgvo.answers.colQuestion': 'Frage',
    'v2.dsgvo.answers.colArticle': 'Artikel',
    'v2.dsgvo.answers.colAnswer': 'Antwort',
    'v2.dsgvo.answers.colComment': 'Kommentar',
    'v2.dsgvo.state.open': 'offen',
    'v2.dsgvo.answers.notApplicableNow': 'derzeit nicht anwendbar',
    'v2.dsgvo.tab.verdict': 'Urteil',
    'v2.dsgvo.tab.checkpoints': 'Prüfpunkte',
    'v2.dsgvo.tab.evidence': 'Nachweis',
    'v2.dsgvo.tab.crosswalk': 'Abgleich',
    'v2.dsgvo.tab.verdictTitle': 'DSFA-Urteil, WP248, Ampel',
    'v2.dsgvo.tab.checkpointsTitle': 'Prüfpunkte und Handlungsempfehlungen',
    'v2.dsgvo.tab.evidenceTitle':
      'Verzeichnis der Verarbeitungstätigkeiten (vorbefüllt) und Pflichtenstand',
    'v2.dsgvo.tab.crosswalkTitle': 'Doppelregulierung EU-KI-VO und DSGVO',
    'v2.dsgvo.tab.label': 'Ergebnis',
    'v2.dsgvo.tab.sideLabel': 'Live-Urteil',
    'v2.dsgvo.action.liveReport': 'Ergebnis & Bericht',
    'v2.dsgvo.action.more': 'Mehr',
    'v2.dsgvo.menu.label': 'Weitere Aktionen',
    'v2.dsgvo.menu.createBackupNow': 'Sicherungspunkt jetzt anlegen',
    'v2.dsgvo.backup.created': 'Sicherungspunkt angelegt.',
    'v2.dsgvo.menu.showBackups': 'Sicherungen anzeigen …',
    'v2.dsgvo.menu.newAssessment': 'Neue DSGVO-Bewertung starten …',
    'v2.dsgvo.menu.newAssessmentDone':
      'Neue DSGVO-Bewertung gestartet. Die bisherigen Antworten liegen im Sicherungspunkt „Vor dem Zurücksetzen“.',
    'v2.dsgvo.sidebar.label': 'Sektionen der DSGVO-Bewertung',
    'v2.dsgvo.sidebar.progress': 'Fortschritt',
    'v2.dsgvo.sidebar.applicable': '{answered} / {total} zutreffende Fragen',
    'v2.dsgvo.sidebar.sectionAnswered': '{answered} von {total} beantwortet',
    'v2.dsgvo.sidebar.flagsTitle.one': '{n} aktiver Prüfpunkt aus dieser Sektion',
    'v2.dsgvo.sidebar.flagsTitle.other': '{n} aktive Prüfpunkte aus dieser Sektion',
    'v2.dsgvo.sidebar.signals.one': '{n} Signal',
    'v2.dsgvo.sidebar.signals.other': '{n} Signale',
    'v2.dsgvo.sidebar.inProgress': 'in Bearbeitung',
    'v2.dsgvo.sidebar.mussList': 'Muss-Liste',
    'v2.dsgvo.sidebar.manual': 'manuell',
    'v2.dsgvo.section.ofTotal': '{section} von {total}',
    'v2.dsgvo.section.prev': '← Vorherige: {section}',
    'v2.dsgvo.section.next': 'Nächste: {section} →',
    'v2.dsgvo.filter.label': 'Fragen filtern',
    'v2.dsgvo.filter.all': 'Alle ({n})',
    'v2.dsgvo.filter.open': 'Offen ({n})',
    'v2.dsgvo.filter.withEffect': 'Mit Folge ({n})',
    'v2.dsgvo.filter.helpAll': 'Erläuterungen immer zeigen',
    'v2.dsgvo.filter.emptyOpen': 'Alle zutreffenden Fragen dieser Sektion sind beantwortet.',
    'v2.dsgvo.filter.emptyOther': 'Keine Fragen in dieser Auswahl.',
    'v2.dsgvo.filter.showAll': 'Alle zeigen',
    'v2.dsgvo.inactive.summary.one': '{n} Folgefrage ist derzeit nicht anwendbar.',
    'v2.dsgvo.inactive.summary.other': '{n} Folgefragen sind derzeit nicht anwendbar.',
    'v2.dsgvo.inactive.hint': 'Sie werden aktiv, sobald vorherige Antworten sie relevant machen.',
    'v2.dsgvo.sidebar.applicableHint':
      'Folgefragen zählen mit, sobald Antworten sie aktivieren. Die Gesamtzahl kann deshalb während der Bearbeitung steigen.',
    'v2.dsgvo.plaus.title': 'Plausibilitätshinweise',
    'v2.dsgvo.plaus.intro':
      'Diese Antworten passen nach dem Wortlaut der Fragen nicht zusammen. Bitte prüfen Sie die genannten Angaben. Die Hinweise ändern weder Antworten noch das Ergebnis der Schwellwertprüfung.',
    'v2.dsgvo.plaus.item': 'Antwort „{no}“ bei {base}, Antwort „{yes}“ bei {other}.',
    'v2.dsgvo.plaus.and': ' und ',
    'v2.dsgvo.plaus.rule.art9-biometric':
      'Die Frage nach besonderen Kategorien nennt biometrische Daten ausdrücklich.',
    'v2.dsgvo.plaus.rule.art9-genetic':
      'Die Frage nach besonderen Kategorien nennt genetische Daten ausdrücklich.',
    'v2.dsgvo.plaus.rule.art9-anonymisation':
      'Diese Position der Muss-Liste setzt Daten nach Art. 9 voraus.',
    'v2.dsgvo.plaus.rule.art9-10-sensors':
      'Diese Position der Muss-Liste setzt Daten nach Art. 9 oder Art. 10 voraus.',
    'v2.dsgvo.plaus.rule.art9-10-performance':
      'Diese Position der Muss-Liste setzt Daten nach Art. 9 oder Art. 10 voraus.',
    'v2.dsgvo.plaus.rule.vulnerable-employees':
      'Die Frage nach schutzbedürftigen Betroffenen nennt Beschäftigte ausdrücklich.',
    'v2.dsgvo.plaus.rule.vulnerable-wp248':
      'Beide Fragen betreffen Daten schutzbedürftiger Betroffener.',
    'v2.dsgvo.question.srLabel': 'Frage {no}:',
    'v2.dsgvo.question.answered': 'beantwortet',
    'v2.dsgvo.question.staleAnswer': 'Gespeicherte Antwort (zählt derzeit nicht):',
    'v2.dsgvo.question.hideHelp': 'Erläuterung ausblenden',
    'v2.dsgvo.question.showHelp': 'Erläuterung',
    'v2.dsgvo.question.resetToast': 'Antwort zurückgesetzt: {question}…',
    'v2.dsgvo.question.reset': 'Antwort zurücksetzen',
    'v2.dsgvo.question.multiCount': '{n} von {total} Elementen dokumentiert',
    'v2.dsgvo.whatIf.title': 'Was wäre wenn?',
    'v2.dsgvo.whatIf.buttonTitle': 'Folgen jeder Antwortmöglichkeit vergleichen',
    'v2.dsgvo.whatIf.text':
      'Folgen jeder Antwort im Vergleich zu „unbeantwortet“, berechnet mit der echten Bewertung. Ändert nichts.',
    'v2.dsgvo.whatIf.apply': 'übernehmen',
    'v2.dsgvo.state.current': 'aktuell',
    'v2.dsgvo.effect.label': 'Folge dieser Antwort',
    'v2.dsgvo.effect.short': 'Folge',
    'v2.dsgvo.effect.otherRole':
      'Pflicht des Verantwortlichen: zählt bei Ihrer Rolle nicht für Ampel, Prüfpunkte und Empfehlungen.',
    'v2.dsgvo.effect.none':
      'Keine unmittelbare Wirkung auf Prüfpunkte, Empfehlungen, DSFA oder Pflichten; zählt für Bearbeitungsstand und Exporte.',
    'v2.dsgvo.flag.checkpoint': 'Prüfpunkt',
    'v2.dsgvo.flag.internal': 'Nur für die Auswertung',
    'v2.dsgvo.effect.clears': 'hebt auf:',
    'v2.dsgvo.effect.recommendation': 'Empfehlung: {title}',
    'v2.dsgvo.effect.recommendationOff': 'entfällt: {title}',
    'v2.dsgvo.effect.criterionOn': 'WP248-Kriterium {n}',
    'v2.dsgvo.effect.criterionOff': 'ohne WP248-Kriterium {n}',
    'v2.dsgvo.effect.muss': 'Muss-Liste Nr. {no}',
    'v2.dsgvo.effect.wpScore': 'WP248-Wert {from} → {to}',
    'v2.dsgvo.effect.dpia': 'DSFA: {from} → {to}',
    'v2.dsgvo.effect.risk': 'Ampel: {from} → {to}',
    'v2.dsgvo.effect.role': 'Pflichtenkreis: {role}',
    'v2.dsgvo.effect.obligation': 'Pflichtbereich „{title}“: {state}',
    'v2.dsgvo.effect.unlocks.one': 'öffnet {n} Folgefrage',
    'v2.dsgvo.effect.unlocks.other': 'öffnet {n} Folgefragen',
    'v2.dsgvo.effect.locks.one': 'schließt {n} Frage',
    'v2.dsgvo.effect.locks.other': 'schließt {n} Fragen',
    'v2.dsgvo.dpiaShort.required': 'erforderlich',
    'v2.dsgvo.dpiaShort.presumedRequired': 'in der Regel erforderlich',
    'v2.dsgvo.dpiaShort.recommended': 'empfohlen',
    'v2.dsgvo.dpiaShort.reviewRequired': 'Prüfung offen',
    'v2.dsgvo.dpiaShort.notRequired': 'kein Pflichttatbestand',
    'v2.dsgvo.dpiaShort.notApplicable': 'nicht anwendbar',
    'v2.dsgvo.dpiaShort.notEvaluated': 'nicht bewertet',
    'v2.dsgvo.exports.actionFailed': 'Die Aktion konnte nicht ausgeführt werden.',
    'v2.dsgvo.exports.pdf.contents1': 'Deckblatt, Inhaltsverzeichnis',
    'v2.dsgvo.exports.pdf.contents2':
      'System, Ergebnis, DSFA mit Mindestinhalt nach Art. 35 Abs. 7 und Bezug zur Grundrechte-Folgenabschätzung, Verzeichnis der Verarbeitungstätigkeiten',
    'v2.dsgvo.exports.pdf.contents3':
      'Übersicht der Abschnitte, Antworten mit Kommentaren, Handlungsempfehlungen',
    'v2.dsgvo.exports.pdf.contents4':
      'Maßnahmen (mit Maßnahmen-Management), Prüfpunkte, Anhang A Dokumentinfo, Rechtliche Hinweise',
    'v2.dsgvo.exports.pdf.contents5':
      'Pflichtenstand nach Rolle, Doppelregulierung EU-KI-VO und DSGVO',
    'v2.dsgvo.exports.xlsx.contents1':
      'Blatt „DSGVO“: alle sichtbaren Fragen mit Antwort, Artikel, Kommentar',
    'v2.dsgvo.exports.xlsx.contents2':
      'Blatt „WP 248“: DSFA-Urteil und 9 Kriterien inkl. „Ja (abgeleitet)“',
    'v2.dsgvo.exports.xlsx.contents3':
      'Handlungsempfehlungen (wenn vorhanden), Maßnahmen-Register (mit Maßnahmen-Management), Dokumentinfo',
    'v2.dsgvo.exports.csv.contents1':
      'Zutreffende Fragen mit Abschnitt, Antwort, Artikel und Kommentar',
    'v2.dsgvo.exports.csv.contents2':
      'Handlungsempfehlungen, DSFA-Urteil und Maßnahmen',
    'v2.dsgvo.exports.csv.contents3': 'UTF-8 mit BOM, Trennzeichen Semikolon',
    'v2.dsgvo.exports.json.contents1':
      'Zeitpunkt, Projektangaben und Formatversion {version}',
    'v2.dsgvo.exports.json.contents2':
      'Alle Antworten mit Kommentaren und Pflichtenstand, ohne Sicherungspunkte',
    'v2.dsgvo.exports.json.contents3': 'Maßnahmen, soweit erfasst',
    'v2.dsgvo.exports.backup.contents1':
      'Bis zu {max} Sicherungspunkte; automatisch bei „Neue Bewertung“ und vor jedem Import, außerdem manuell',
    'v2.dsgvo.exports.backup.contents2':
      'Enthält Antworten, Kommentare, aktuellen Abschnitt, Pflichtenstand und Abschlussvermerk',
    'v2.dsgvo.backup.create': 'Sicherungspunkt anlegen',
    'v2.dsgvo.import.canceled': 'Import abgebrochen. Das offene Assessment bleibt unverändert.',
    'v2.dsgvo.import.replaceTitle': 'Assessment ersetzen',
    'v2.dsgvo.import.replaceSub':
      'Die DSGVO-Angaben dieses Assessments werden durch die Datei ersetzt.',
    'v2.dsgvo.import.applySub': 'Die Datei wird in das leere Assessment übernommen.',
    'v2.dsgvo.import.current': 'Aktuell',
    'v2.dsgvo.import.newAssessment': 'Neues Assessment',
    'v2.dsgvo.import.new': 'Neu',
    'v2.dsgvo.import.answersInFile': 'Antworten in Datei',
    'v2.dsgvo.import.backupNote':
      'Vor der Übernahme legt die Anwendung automatisch einen DSGVO-Sicherungspunkt „Vor Import“ an.',
    'v2.dsgvo.import.complianceCountOne':
      'Die Datei enthält {n} Eintrag im Pflichtenstand (Status und Nachweis).',
    'v2.dsgvo.import.complianceCount':
      'Die Datei enthält {n} Einträge im Pflichtenstand (Status und Nachweise).',
    'v2.dsgvo.import.complianceDiscarded':
      'Ohne Haken bleibt der Pflichtenstand aus der Datei weg.',
    'v2.dsgvo.import.complianceKeep': 'Pflichtenstand aus der Datei übernehmen',
    'v2.dsgvo.import.replace': 'Ersetzen',
    'v2.dsgvo.import.apply': 'Übernehmen',
    'v2.dsgvo.import.technicalDetails': 'Technische Details',
    'v2.dsgvo.backup.reasonPreImport': 'Vor Import',
    'v2.dsgvo.app.gdpr.backup.reason.reset': 'Vor dem Zurücksetzen',
    'v2.dsgvo.backup.dialogSub': 'Bis zu {max} DSGVO-Sicherungspunkte, gespeichert in diesem Assessment. Bei sehr großen Beständen entfallen die ältesten.',
    'v2.dsgvo.backup.entry': '{reason}, {n} Antworten{extras}',
    'v2.dsgvo.backup.withCompliance': ', mit Pflichtenstand',
    'v2.dsgvo.backup.withFinal': ', mit Abschlussvermerk',
    'v2.dsgvo.backup.close': 'Schließen',
    'v2.dsgvo.exports.jsonImport': 'JSON-Import',
    'v2.dsgvo.exports.crossModule':
      'Außerdem modulübergreifend unter „Exporte & Berichte“: {items}.',
    'v2.dsgvo.exports.crossDocx': 'Word-Bericht mit dem DSGVO-Teil',
    'v2.dsgvo.exports.crossEvidence': 'Nachweispaket mit dem DSGVO-PDF',
    'v2.dsgvo.exports.crossJson': 'Gesamtexport (JSON) aller Module',
    'v2.dsgvo.exports.and': 'und',
    'v2.dsgvo.question.goTo': 'Zur Frage: {question}',
    'v2.dsgvo.banner.fill':
      'Gewichteter Befüllungsgrad: {pct} %. Er zeigt, wie vollständig die Angaben sind, nicht ob die Verarbeitung rechtskonform ist.',
    'v2.dsgvo.verdict.answered': '{answered} / {total} zutreffende Fragen beantwortet',
    'v2.dsgvo.verdict.emptyText':
      'Das DSFA-Urteil, die Prüfpunkte und die Empfehlungen entstehen mit den ersten Antworten. Beginnen Sie mit dem Anwendungsbereich.',
    'v2.dsgvo.verdict.firstQuestion': 'Erste Frage beantworten',
    'v2.dsgvo.verdict.emptyReportTitle': 'Was die Bewertung ohne Angaben meldet',
    'v2.dsgvo.verdict.emptyReportText':
      'Ohne Angaben zu Trägerschaft und Jurisdiktion meldet die Bewertung bereits „Prüfung offen“.',
    'v2.dsgvo.ladder.title': 'Begründungsstufe des Urteils',
    'v2.dsgvo.ladder.stage': 'Stufe {stage}',
    'v2.dsgvo.ladder.derived':
      'Abgeleitete Kriterien zählen mit: Daten nach Art. 9 und Art. 10 als sensible Daten, außerdem schutzbedürftige Betroffene, großer Umfang und automatisierte Entscheidungen nach Art. 22 als die gleichnamigen Kriterien.',
    'v2.dsgvo.states.title': 'Mögliche Ergebnisse der DSFA-Vorprüfung (9)',
    'v2.dsgvo.final.withOpenTitle': 'Bewertung mit offenen Fragen abgeschlossen',
    'v2.dsgvo.final.openRest.one':
      'Eine zutreffende Frage ist noch offen und geht nicht in das Ergebnis ein.',
    'v2.dsgvo.final.openRest.other':
      '{n} zutreffende Fragen sind noch offen und gehen nicht in das Ergebnis ein.',
    'v2.dsgvo.final.openReview.one':
      'Eine zutreffende Frage ist noch offen. Ohne diese Angabe bleibt die DSFA-Prüfung offen.',
    'v2.dsgvo.final.openReview.other':
      '{n} zutreffende Fragen sind noch offen. Darunter sind Angaben, ohne die die DSFA-Prüfung offen bleibt.',
    'v2.dsgvo.final.edits.one': '({n} Antwort nach dem Abschluss geändert)',
    'v2.dsgvo.final.edits.other': '({n} Antworten nach dem Abschluss geändert)',
    'v2.dsgvo.wp.yes': 'Ja',
    'v2.dsgvo.wp.derived': 'Ja (abgeleitet)',
    'v2.dsgvo.wp.no': 'Nein',
    'v2.dsgvo.wp.na': 'Nicht anwendbar',
    'v2.dsgvo.wp.colCriterion': 'Kriterium',
    'v2.dsgvo.wp.colStatus': 'Stand',
    'v2.dsgvo.wp.colWeightTitle': 'Gewicht + Branchenzuschlag',
    'v2.dsgvo.wp.colWeight': 'Gewicht',
    'v2.dsgvo.wp.score': 'Gewichteter Wert',
    'v2.dsgvo.wp.thresholds':
      'Ab zwei Kriterien ist eine DSFA in der Regel erforderlich, unabhängig vom Wert. Bei weniger: empfohlen ab Wert {recommend}, dringend empfohlen ab Wert {threshold}. Diese Schwellenwerte setzt die Anwendung, sie sind keine gesetzlichen Werte.',
    'v2.dsgvo.wp.industry': 'Branche:',
    'v2.dsgvo.wp.industryMods': 'Zuschlag dieser Branche steht mit + in der Spalte „Gewicht“',
    'v2.dsgvo.wp.industryNoMods': 'kein Branchenzuschlag',
    'v2.dsgvo.wp.industryNone': 'nicht gewählt',
    'v2.dsgvo.norm.title': 'Rechtsquellen und Leitlinien nach Datum ({n})',
    'v2.dsgvo.norm.from': 'anwendbar ab {date}',
    'v2.dsgvo.norm.note':
      'Die {n} datierten Einträge sind eine Auswahl aus den {total} geprüften Quellen, die das Urteil unter „Rechtsstand“ zählt.',
    'v2.dsgvo.norm.entry.gdprApplicable': 'DSGVO gilt in vollem Umfang',
    'v2.dsgvo.norm.entry.wp248DpiaCriteria':
      'WP248 rev.01: DSFA-Kriterienkatalog (vom EDSA übernommen)',
    'v2.dsgvo.norm.entry.dskMussListe':
      'Muss-Liste der Datenschutzkonferenz (DSK) v1.1, nicht-öffentlicher Bereich',
    'v2.dsgvo.norm.entry.wp251AutomatedDecisions':
      'WP251 rev.01: automatisierte Entscheidungen und Profiling',
    'v2.dsgvo.norm.entry.edpbArt49Derogations': 'EDSA-Leitlinien 2/2018: Ausnahmen nach Art. 49',
    'v2.dsgvo.norm.entry.edpbConsent': 'EDSA-Leitlinien 05/2020 v1.1: Einwilligung',
    'v2.dsgvo.norm.entry.edpbControllerProcessor':
      'EDSA-Leitlinien 07/2020: Verantwortlicher und Auftragsverarbeiter',
    'v2.dsgvo.norm.entry.edpbTransferSupplementaryMeasures':
      'EDSA-Empfehlungen 01/2020 v2.0: ergänzende Maßnahmen bei Übermittlungen',
    'v2.dsgvo.norm.entry.edpbBreachNotification':
      'EDSA-Leitlinien 9/2022 v2.0: Meldung von Datenschutzverletzungen',
    'v2.dsgvo.norm.entry.edpbAiModels':
      'EDSA-Stellungnahme 28/2024: personenbezogene Daten in KI-Modellen',
    'v2.dsgvo.norm.entry.bdsgScoring37a': '§ 37a BDSG (Scoring) ersetzt § 31 BDSG',
    'v2.dsgvo.flags.emptySelection': 'Keine aktiven Punkte in dieser Auswahl.',
    'v2.dsgvo.flags.emptyNoAnswers': 'Noch keine Antworten, daher keine Prüfpunkte.',
    'v2.dsgvo.flags.liveTitle': 'Erscheint als Prüfpunkt im Bericht',
    'v2.dsgvo.flags.internalTitle':
      'Wirkt auf Ampel, Empfehlungen, DSFA und Export, ohne als Prüfpunkt im Bericht zu erscheinen',
    'v2.dsgvo.flags.ampelTitle': 'Wirkung auf die Risiko-Ampel',
    'v2.dsgvo.flags.ampel': 'Ampel {level}',
    'v2.dsgvo.flags.triggeredBy': 'ausgelöst durch',
    'v2.dsgvo.flags.derivedEngine': 'ergibt sich aus mehreren Antworten zusammen',
    'v2.dsgvo.flags.registerNote':
      'Offene Prüfpunkte ohne Maßnahme stehen auch im Maßnahmen-Register unter „Aus offenen Prüfpunkten“.',
    'v2.dsgvo.flags.catalogTitle': 'Prüfkatalog: alle {n} Signale mit Auslöser',
    'v2.dsgvo.flags.derived': 'aus mehreren Antworten',
    'v2.dsgvo.flags.raisedWhen': 'ausgelöst bei',
    'v2.dsgvo.rules.title': 'Regelwerk: alle {n} Empfehlungen',
    'v2.dsgvo.rules.applies': 'greift',
    'v2.dsgvo.rules.notApplies': 'greift nicht',
    'v2.dsgvo.role.determine': 'Rolle bestimmen',
    'v2.dsgvo.ropa.coverageTitle': 'Nur Status „belegt“ zählt (unverändert)',
    'v2.dsgvo.ropa.coverage': 'belegt {n} %',
    'v2.dsgvo.ropa.signalTitle': 'belegt oder teilweise belegt',
    'v2.dsgvo.ropa.signal': 'aus Antworten gestützt {n} %',
    'v2.dsgvo.ropa.zeroHint':
      'Warum 0 % belegt? Der Fragebogen erhebt keine Freitextangaben (Zwecke, Empfänger, Fristen, Kontaktdaten). Antworten machen eine Angabe höchstens „teilweise belegt“. Die Signalabdeckung zeigt, wie viel der Fragebogen bereits stützt.',
    'v2.dsgvo.ropa.from': 'aus',
    'v2.dsgvo.ropa.otherTitle': 'Pflichtangaben nach {regime}',
    'v2.dsgvo.ropa.regimeController': 'Art. 30 Abs. 1 (Verantwortlicher)',
    'v2.dsgvo.ropa.regimeProcessor': 'Art. 30 Abs. 2 (Auftragsverarbeiter)',
    'v2.dsgvo.ropa.otherRest': 'Übrige Angaben wie oben, mit Artikel des anderen Absatzes.',
    'v2.dsgvo.obl.coverageTitle': 'erfüllt mit Nachweis / anwendbare Anforderungen',
    'v2.dsgvo.obl.onlyOpen': 'Nur noch nicht erfüllte Anforderungen zeigen',
    'v2.dsgvo.obl.noEvidenceField': 'Prüfhinweis ohne eigenes Nachweisfeld',
    'v2.dsgvo.obl.lastChanged': 'zuletzt geändert {date}',
    'v2.dsgvo.obl.catalogTitle':
      'Pflichtenkatalog aller Rollen ({blocks} Pflichtbereiche, {reqs} Anforderungen)',
    'v2.dsgvo.obl.catalogHint': 'Zeigt, welche Pflichten eine andere Rolle mit sich brächte.',
    'v2.dsgvo.obl.yourRole': 'Ihre Rolle',
    'v2.dsgvo.obl.roleCount': '{role}: {n} von {total} Pflichten mit Nachweis erfüllt',
    'v2.dsgvo.obl.blockState': '{state}, {done} von {total} Pflichten mit Nachweis erfüllt',
    'v2.dsgvo.obl.blockStateNone': '{state}, alle Pflichten als nicht einschlägig markiert',
    'v2.dsgvo.obl.blockCount': '{done} von {total} Pflichten mit Nachweis erfüllt',
    'v2.dsgvo.obl.blockCountNone': 'alle Pflichten als nicht einschlägig markiert',
    'v2.dsgvo.obl.reviewNote': 'Prüfhinweis',
    'v2.dsgvo.crosswalk.na': 'nicht einschlägig',
    'v2.dsgvo.crosswalk.unchecked': 'nicht geprüft',
    'v2.dsgvo.crosswalk.aiUnchecked': 'Die EU-KI-VO-Seite wird nicht geprüft.',
    'v2.dsgvo.crosswalk.method':
      'Die EU-KI-VO-Seite folgt den Pflichten aus der EU-KI-VO-Einstufung, einschließlich der Transparenzpflichten nach Art. 50. Die DSGVO-Seite folgt dem Pflichtenstand Ihrer Rolle: „mit Nachweis erfüllt“ gilt erst, wenn alle zugehörigen Pflichten auf „erfüllt“ stehen und belegt sind.',
    'v2.dsgvo.crosswalk.notExported': 'Die Doppelregulierung steht auch im PDF-Bericht.',
    'v2.dsgvo.crosswalk.toClassification': 'Zur EU-KI-VO-Einstufung',
    'v2.dsgvo.finalize.hintNoAnswers': 'Noch keine Frage beantwortet',
    'v2.dsgvo.finalize.hintOpen': 'Noch {n} offene Fragen',
    'v2.dsgvo.finalize.hintOpenOne': 'Noch eine offene Frage',
    'v2.dsgvo.finalize.hintDone': 'Bereits abgeschlossen und seitdem unverändert',
    'v2.dsgvo.obl.zeroHint':
      'Der Pflichtenstand ist unabhängig vom Abschluss der Bewertung. Eine Pflicht zählt erst, wenn Sie sie auf „erfüllt“ setzen und einen Nachweis hinterlegen.',
    'v2.dsgvo.report.ropaCount': '{n} von {total} Angaben belegt',
    'v2.dsgvo.report.evidenceOpen': 'Nachweise offen: {n}',
    'v2.dsgvo.report.evidenceDone': 'alle Nachweise erfasst',
    'v2.dsgvo.final.doneOn': 'Stand vom {date}, seitdem unverändert.',
    'v2.dsgvo.report.roleOpen': 'Rolle noch offen',
    'v2.dsgvo.kpi.dpiaHint': 'Nationale Listen nach Art. 35 Abs. 4 und 5 zusätzlich prüfen.',
    'v2.dsgvo.kpi.dpia.required-35-3': 'Erforderlich (Art. 35 Abs. 3)',
    'v2.dsgvo.kpi.dpia.required-muss': 'Zwingend erforderlich (Muss-Liste)',
    'v2.dsgvo.kpi.dpia.presumed-required': 'In der Regel erforderlich',
    'v2.dsgvo.kpi.dpia.recommended': 'Empfohlen',
    'v2.dsgvo.kpi.dpia.review-dsk': 'Prüfung offen',
    'v2.dsgvo.kpi.dpia.review-art35': 'Prüfung offen',
    'v2.dsgvo.kpi.dpia.review-manual': 'Prüfung offen',
    'v2.dsgvo.kpi.dpia.not-required': 'Kein Pflichttatbestand',
    'v2.dsgvo.kpi.dpia.not-applicable': 'DSGVO nicht anwendbar',
    'v2.dsgvo.kpi.dpia.not-evaluated': 'Noch nicht bewertet',
    'v2.dsgvo.wp.short.C1': 'Scoring oder Profiling',
    'v2.dsgvo.wp.short.C2': 'Automatisierte Entscheidung',
    'v2.dsgvo.wp.short.C3': 'Systematische Überwachung',
    'v2.dsgvo.wp.short.C4': 'Sensible Daten',
    'v2.dsgvo.wp.short.C5': 'Großer Umfang',
    'v2.dsgvo.wp.short.C6': 'Abgleich von Datensätzen',
    'v2.dsgvo.wp.short.C7': 'Schutzbedürftige Betroffene',
    'v2.dsgvo.wp.short.C8': 'Neue Technologie',
    'v2.dsgvo.wp.short.C9': 'Hürde für Rechte oder Leistungen',
    'v2.dsgvo.app.gdpr.actionRecs': 'Handlungsempfehlungen',
    'v2.dsgvo.app.gdpr.assessment': 'DSGVO-Bewertung',
    'v2.dsgvo.app.gdpr.complianceFlags': 'Datenschutz-Prüfpunkte',
    'v2.dsgvo.app.gdpr.dpia': 'DSFA erforderlich?',
    'v2.dsgvo.app.gdpr.editComment': 'Kommentar bearbeiten',
    'v2.dsgvo.app.gdpr.exp.sectionTitle': 'Exporte',
    'v2.dsgvo.app.gdpr.highPrio': 'Hohe Priorität',
    'v2.dsgvo.app.gdpr.mediumPrio': 'Mittlere Priorität',
    'v2.dsgvo.app.gdpr.lowPrio': 'Niedrige Priorität',
    'v2.dsgvo.app.gdpr.liveReport': 'Ergebnis & Bericht',
    'v2.dsgvo.app.gdpr.notApplicable': 'Nicht anwendbar',
    'v2.dsgvo.app.gdpr.riskTrafficLight': 'Risiko-Ampel',
    'v2.dsgvo.app.gdpr.sectionProgress': 'Fortschritt je Abschnitt',
    'v2.dsgvo.app.gdpr.wp248Criteria': 'Risikokriterien der DSFA-Leitlinien (WP248)',
    'v2.dsgvo.app.gdpr.wp248Hint':
      'Risikokriterien für die DSFA-Relevanz, keine amtliche Punktzahl.',
    'v2.dsgvo.app.gdpr.assessmentProgressHint':
      'Anteil beantworteter zutreffender Fragen, keine Aussage zur Rechtskonformität.',
    'v2.dsgvo.app.gdpr.disclaimerTitle': 'Wichtiger rechtlicher Hinweis',
    'v2.dsgvo.app.gdpr.disclaimerSub':
      'Bitte lesen und bestätigen Sie den Hinweis, bevor Sie eine neue DSGVO-Bewertung starten.',
    'v2.dsgvo.app.gdpr.disclAcceptBtn': 'Hinweis gelesen, neue Bewertung starten',
    'v2.dsgvo.app.gdpr.muss.reviewTitle': 'Prüfstand Muss-Liste (Art. 35 Abs. 4)',
    'v2.dsgvo.app.gdpr.muss.reviewComplete':
      'Checkliste vollständig geprüft; Art. 35 Abs. 1 bleibt gesondert zu bewerten',
    'v2.dsgvo.app.gdpr.muss.manualReview':
      'Manuelle Prüfung der Liste der zuständigen Aufsichtsbehörde erforderlich',
    'v2.dsgvo.app.gdpr.dpiaHint':
      'Hinweis nach Art. 35 und WP248; nationale Positiv- und Negativlisten nach Art. 35 Abs. 4 und 5 zusätzlich prüfen.',
    'v2.dsgvo.app.gdpr.intro':
      'Strukturierte DSGVO-Bewertung nach VO (EU) 2016/679, einschließlich Vorprüfung, ob eine DSFA erforderlich sein kann. Jede Frage nennt ihren Artikel. Die Auswertung folgt festen Regeln und ist keine Rechtsberatung.',
    'v2.dsgvo.app.gdpr.noActionsYet':
      'Noch keine spezifischen Empfehlungen. Beantworten Sie weitere Fragen, um passende Handlungsempfehlungen zu erhalten.',
    'v2.dsgvo.app.gdpr.friaNote':
      'Hochrisiko-KI erkannt: Prüfen Sie zusätzlich eine Grundrechte-Folgenabschätzung (FRIA) nach Art. 27 EU-KI-VO. Soweit deren Elemente bereits durch diese DSFA abgedeckt sind, kann die FRIA nach Art. 27 Abs. 4 auf die einschlägigen Abschnitte der DSFA verweisen oder relevante Teile daraus übernehmen; eine Doppelerfassung ist nicht nötig.',
    'v2.dsgvo.app.gdpr.friaPendingNote':
      'Für dieses System ist eine DSFA erforderlich. Ob zusätzlich eine Grundrechte-Folgenabschätzung (FRIA) nach Art. 27 EU-KI-VO erforderlich ist, hängt von einer noch offenen Frage im EU-KI-VO-Check ab.',
    'v2.dsgvo.app.gdpr.crosswalk.title': 'Doppelregulierung: EU-KI-VO und DSGVO',
    'v2.dsgvo.app.gdpr.crosswalk.aiActSide': 'EU-KI-VO',
    'v2.dsgvo.app.gdpr.legalStatus.line':
      'Rechtsstand: {0} geprüfte Quellen, älteste Prüfung vom {1}',
    'v2.dsgvo.app.gdpr.crosswalk.disclaimer':
      'Übersicht für die Nachweisführung, keine Aussage zur Konformität mit einer der beiden Verordnungen.',
    'v2.dsgvo.app.gdpr.ropa.hint':
      'Aus den Antworten abgeleitete Vorbefüllung je Pflichtangabe des Verzeichnisses. „Belegt“ ist eine Angabe erst, wenn sie konkret erfasst ist; Ja/Nein- und Auswahlantworten belegen sie höchstens teilweise. Rechtsträger, Zwecke, Empfänger, Fristen und Kontaktdaten ergänzen Sie im geführten Verzeichnis. Dieser Stand ist unabhängig vom Abschluss der Bewertung.',
    'v2.dsgvo.app.gdpr.obl.hint':
      'Pflichten nach Ihrer Rolle: Die Anwendbarkeit ist je Pflicht zu bewerten. Eine Pflicht zählt als nachweisbar erfüllt, wenn sie auf „erfüllt“ steht und ein Nachweis hinterlegt ist; „in Arbeit“ genügt nicht.',
    'v2.dsgvo.app.gdpr.q.avv4':
      'Wurde eine Prüfung der Übermittlung (Transfer-Folgenabschätzung) nach den EDSA-Empfehlungen 01/2020 durchgeführt?',
    'v2.dsgvo.app.gdpr.q.avv5':
      'Wurden ergänzende Schutzmaßnahmen geprüft und gegebenenfalls umgesetzt?',
    'v2.dsgvo.app.gdpr.q.daten2':
      'Werden Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet?',
    'v2.dsgvo.app.gdpr.q.daten5':
      'Werden Trainings-, Eingabe- oder Ausgabedaten KI-spezifisch gesondert betrachtet (Speicherung von Eingaben, Einprägen von Trainingsdaten im Modell)?',
    'v2.dsgvo.app.gdpr.opt.art9_2f':
      '(f) Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen',
    'v2.dsgvo.app.gdpr.obl.block.specialCategories.title':
      'Besondere Datenkategorien und strafrechtliche Daten',
    'v2.dsgvo.app.gdpr.action.21d':
      'Strafdaten erfordern behördliche Aufsicht oder EU-/Mitgliedstaatenrecht mit geeigneten Garantien.',
    'v2.dsgvo.app.gdpr.action.38d':
      'Die Verarbeitung von Strafdaten erfordert eine konkrete Befugnisnorm (behördliche Aufsicht oder Unions-/Mitgliedstaatenrecht mit Garantien); diese ist zu benennen.',
    'v2.dsgvo.app.gdpr.qna.daten2b':
      'Nur relevant, wenn Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet werden.',
    'v2.dsgvo.app.gdpr.qna.daten2c':
      'Nur relevant, wenn Daten über strafrechtliche Verurteilungen oder Straftaten verarbeitet werden.',
    'v2.dsgvo.app.gdpr.qna.dsfa10':
      'Relevant, sobald ein DSFA-relevantes Risikosignal vorliegt (WP248-Kriterium, besondere Datenkategorien, Daten über Straftaten, schutzbedürftige Betroffene, Verarbeitung in großem Umfang oder automatisierte Entscheidung mit Rechtswirkung)',
    'v2.dsgvo.app.gdpr.art35.3b':
      'Umfangreiche Verarbeitung besonderer Kategorien von personenbezogenen Daten gemäß Art. 9 Abs. 1 oder von personenbezogenen Daten über strafrechtliche Verurteilungen und Straftaten gemäß Art. 10.',
    'v2.dsgvo.app.gdpr.obl.missingSummary': '{n} als erfüllt gemeldete Pflichten ohne Nachweis.',
    'v2.dsgvo.app.gdpr.obl.missingSummaryOne': '{n} als erfüllt gemeldete Pflicht ohne Nachweis.',
    'v2.dsgvo.app.gdpr.obl.fulfilledOf': 'nachweisbar erfüllt',
    'v2.dsgvo.app.gdpr.flag.art10BasisUnclear': 'Befugnisnorm für Art.-10-Daten unklar',
    'v2.dsgvo.app.gdpr.flag.art10NoBasis': 'Befugnisnorm für Art.-10-Daten fehlt',
    'v2.dsgvo.app.gdpr.flag.art22': 'Automatisierte Entscheidung (Art. 22)',
    'v2.dsgvo.app.gdpr.flag.art22NoException': 'Ausnahme nach Art. 22 Abs. 2 fehlt',
    'v2.dsgvo.app.gdpr.flag.art22SafeguardsMissing': 'Schutzmaßnahmen nach Art. 22 Abs. 3 fehlen',
    'v2.dsgvo.app.gdpr.flag.art22ScoreThirdParty':
      'Drittverwendung von Scores (Art. 22, EuGH C-634/21)',
    'v2.dsgvo.app.gdpr.flag.art22SpecialCategoryInvalid': 'Sonderprüfung nach Art. 22 Abs. 4',
    'v2.dsgvo.app.gdpr.flag.art36Consultation': 'Vorherige Konsultation nach Art. 36',
    'v2.dsgvo.app.gdpr.flag.art63BasisGap':
      'Art. 6 Abs. 3: Festlegung im Unions- oder Mitgliedstaatenrecht fehlt',
    'v2.dsgvo.app.gdpr.flag.art64CompatibilityGap': 'Art. 6 Abs. 4: Kompatibilitätstest fehlt',
    'v2.dsgvo.app.gdpr.flag.art6NoBasis': 'Keine Rechtsgrundlage nach Art. 6 identifiziert',
    'v2.dsgvo.app.gdpr.flag.art9CategoryUnclear': 'Kategorie nach Art. 9 unklar',
    'v2.dsgvo.app.gdpr.flag.art9NoException': 'Ausnahme nach Art. 9 Abs. 2 fehlt',
    'v2.dsgvo.app.gdpr.flag.art9Unvalidated': 'Ausnahme nach Art. 9 nicht belegt',
    'v2.dsgvo.app.gdpr.flag.avvMinimumClauses':
      'Mindestinhalte des Auftragsverarbeitungsvertrags fehlen',
    'v2.dsgvo.app.gdpr.flag.breachContentGap': 'Meldeinhalte bei Datenpannen fehlen',
    'v2.dsgvo.app.gdpr.flag.breachDataSubjectGap':
      'Benachrichtigung Betroffener nach Art. 34 fehlt',
    'v2.dsgvo.app.gdpr.flag.criminal': 'Strafrechtliche Daten (Art. 10)',
    'v2.dsgvo.app.gdpr.flag.dsfa': 'DSFA erforderlich (Art. 35)',
    'v2.dsgvo.app.gdpr.flag.dsfaContentMeasuresGap':
      'DSFA-Inhalt: Abhilfemaßnahmen und Garantien fehlen (Art. 35 Abs. 7 lit. d)',
    'v2.dsgvo.app.gdpr.flag.dsfaContentNecessityGap':
      'DSFA-Inhalt: Bewertung von Notwendigkeit und Verhältnismäßigkeit fehlt (Art. 35 Abs. 7 lit. b)',
    'v2.dsgvo.app.gdpr.flag.infoObligationsGap': 'Angaben nach Art. 13 und 14 fehlen',
    'v2.dsgvo.app.gdpr.flag.jointControllerGap': 'Vereinbarung nach Art. 26 fehlt',
    'v2.dsgvo.app.gdpr.flag.largeScale': 'Großer Umfang',
    'v2.dsgvo.app.gdpr.flag.largeScaleInconsistent':
      'Großer Umfang: widersprüchliche Angaben (bitte abgleichen)',
    'v2.dsgvo.app.gdpr.flag.liAssessmentGap':
      'EDSA 28/2024: Abwägung oder Anonymitätsbewertung unvollständig',
    'v2.dsgvo.app.gdpr.flag.privacyDefaultGap': 'Datenschutzfreundliche Voreinstellungen offen',
    'v2.dsgvo.app.gdpr.flag.processorRoleGap': 'Rolle als Auftragsverarbeiter unklar',
    'v2.dsgvo.app.gdpr.flag.publicAreaMonitoring': 'Öffentlich zugänglicher Bereich',
    'v2.dsgvo.app.gdpr.flag.retentionDeletionGap': 'Löschfristen fehlen',
    'v2.dsgvo.app.gdpr.flag.rights1920Gap': 'Lücke bei Art. 19 und 20',
    'v2.dsgvo.app.gdpr.flag.specialCat': 'Besondere Kategorien (Art. 9)',
    'v2.dsgvo.app.gdpr.flag.thirdCountry': 'Drittlandübermittlung',
    'v2.dsgvo.app.gdpr.flag.tom32Gap': 'Lücke bei der Belastbarkeit nach Art. 32',
    'v2.dsgvo.app.gdpr.flag.trainingLegalBasisGap':
      'Keine Rechtsgrundlage für die Trainingsphase identifiziert',
    'v2.dsgvo.app.gdpr.flag.transferArt49': 'Ausnahme nach Art. 49',
    'v2.dsgvo.app.gdpr.flag.vulnerable': 'Schutzbedürftige Betroffene',
    'v2.dsgvo.app.gdpr.action.2t': 'Ausnahme nach Art. 9 Abs. 2 sicherstellen',
    'v2.dsgvo.app.gdpr.action.4t': 'Auftragsverarbeitungsvertrag abschließen',
    'v2.dsgvo.app.gdpr.action.5t': 'Datenschutzbeauftragten einbinden',
    'v2.dsgvo.app.gdpr.action.6t': 'Schutzmaßnahmen nach Art. 22',
    'v2.dsgvo.app.gdpr.action.8t': 'Informationspflichten erfüllen',
    'v2.dsgvo.app.gdpr.action.10t': 'Datenschutz durch Technikgestaltung umsetzen',
    'v2.dsgvo.app.gdpr.action.15t': 'Eintrag im Verzeichnis von Verarbeitungstätigkeiten erstellen',
    'v2.dsgvo.app.gdpr.action.17t': 'Mindestinhalte des Auftragsverarbeitungsvertrags prüfen',
    'v2.dsgvo.app.gdpr.action.18t': 'Ausnahme nach Art. 49 dokumentieren',
    'v2.dsgvo.app.gdpr.action.20t': 'Ausnahme nach Art. 9 vertieft prüfen',
    'v2.dsgvo.app.gdpr.action.21t': 'Befugnisnorm für Art.-10-Daten nachweisen',
    'v2.dsgvo.app.gdpr.action.23t': 'Betroffenenrechte nach Art. 19 und 20 ergänzen',
    'v2.dsgvo.app.gdpr.action.24t': 'Belastbarkeit und Tests nach Art. 32 ergänzen',
    'v2.dsgvo.app.gdpr.action.25t': 'Meldeinhalte bei Datenpannen präzisieren',
    'v2.dsgvo.app.gdpr.action.26t': 'Benachrichtigung Betroffener nach Art. 34 sicherstellen',
    'v2.dsgvo.app.gdpr.action.28t': 'Vereinbarung nach Art. 26 abschließen',
    'v2.dsgvo.app.gdpr.action.29t': 'Sonderprüfung nach Art. 22 Abs. 4 durchführen',
    'v2.dsgvo.app.gdpr.action.30t': 'Datenschutzfreundliche Voreinstellungen nachschärfen',
    'v2.dsgvo.app.gdpr.action.31t': 'Vorherige Konsultation nach Art. 36 prüfen',
    'v2.dsgvo.app.gdpr.action.33t': 'Pflicht zur Benennung eines Datenschutzbeauftragten prüfen',
    'v2.dsgvo.app.gdpr.action.36t': 'Rechtsgrundlage nach Art. 6 bestimmen',
    'v2.dsgvo.app.gdpr.action.37t': 'Rechtsgrundlage nach Art. 6 Abs. 3 nachweisen',
    'v2.dsgvo.app.gdpr.action.38t': 'Befugnisnorm für Art.-10-Daten konkretisieren',
    'v2.dsgvo.app.gdpr.action.41t': 'Kompatibilitätstest nach Art. 6 Abs. 4 nachholen',
    'v2.dsgvo.app.gdpr.action.42t': 'Interessenabwägung nach EDSA 28/2024 vervollständigen',
    'v2.dsgvo.app.gdpr.action.44t': 'Prüfung der Muss-Liste nach Art. 35 Abs. 4 abschließen',
    'v2.dsgvo.nav.finalizedEvidenceOpen': 'Abgeschlossen, {n} Nachweise offen',
    'v2.dsgvo.nav.finalizedEvidenceOpenOne': 'Abgeschlossen, 1 Nachweis offen',
    'v2.dsgvo.cw.aiApplies': 'Pflicht greift',
    'v2.dsgvo.cw.aiOpen': 'Einstufung offen',
    'v2.dsgvo.cw.aiOpenWhy': 'Die EU-KI-VO-Einstufung ist noch nicht abgeschlossen.',
    'v2.dsgvo.cw.aiArt50Why':
      'Kein Hochrisiko-System: Für dieses System gelten die Transparenzpflichten nach Art. 50. Ihren Nachweis führen Sie im EU-KI-VO-Check unter „Ergebnis & Pflichten“.',
    'v2.dsgvo.cw.dsEvidenced': 'mit Nachweis erfüllt',
    'v2.dsgvo.cw.dsEvidenceOpen': '{n} von {total} Pflichten mit Nachweis',
    'v2.dsgvo.cw.dsAnswered': 'Frage beantwortet',
    'v2.dsgvo.cw.summary':
      'Beide Verordnungen betreffen {both} von {total} Bereichen, nur die DSGVO {gdprOnly}. Vollständig nachgewiesen: {evidenced}.',
    'v2.dsgvo.cw.summaryAiOpen':
      'Die EU-KI-VO-Einstufung ist noch offen. Welche der {total} Bereiche beide Verordnungen betreffen, zeigt sich nach der Einstufung.',
    'v2.dsgvo.dsfa.verdict.required': 'DSFA erforderlich',
    'v2.dsgvo.dsfa.verdict.presumed-required': 'DSFA in der Regel erforderlich',
    'v2.dsgvo.dsfa.verdict.recommended': 'DSFA empfohlen',
    'v2.dsgvo.dsfa.core.present': '{verdict}, liegt vor ({n}/{total} Mindestinhalte)',
    'v2.dsgvo.dsfa.core.partial': '{verdict}, unvollständig ({n}/{total} Mindestinhalte)',
    'v2.dsgvo.dsfa.core.open': '{verdict}, Mindestinhalte noch nicht angegeben',
    'v2.dsgvo.how.title': 'Wie das Urteil zustande kommt',
    'v2.dsgvo.menu.confirmFinal': 'Abschluss bestätigen (Datum aktualisieren)',
    'v2.dsgvo.app.gdpr.sec.tom': 'Technische und organisatorische Maßnahmen',
    'v2.dsgvo.app.gdpr.qna.rechtsgrund4':
      'Nur relevant bei berechtigten Interessen (Art. 6 Abs. 1 lit. f): Interessenabwägung erforderlich',
    'v2.dsgvo.app.gdpr.qna.avv1b':
      'Nur relevant, wenn ein Auftragsverarbeitungsvertrag nach Art. 28 Abs. 3 vorliegt',
    'v2.dsgvo.app.gdpr.qna.avv4':
      'Nur relevant bei Garantien nach Art. 46 wie Standardvertragsklauseln oder verbindlichen internen Datenschutzvorschriften',
    'v2.dsgvo.app.gdpr.qna.avv5':
      'Nur relevant, wenn Standardvertragsklauseln oder verbindliche interne Datenschutzvorschriften das Transferinstrument sind',
    'v2.dsgvo.app.gdpr.q.tom4':
      'Sind Verfahren zur regelmäßigen Wirksamkeitsprüfung der technischen und organisatorischen Maßnahmen etabliert?',
    'v2.dsgvo.app.gdpr.q.avv1':
      'Liegt für alle Auftragsverarbeiter ein Auftragsverarbeitungsvertrag nach Art. 28 Abs. 3 vor?',
    'v2.dsgvo.app.gdpr.q.avv1b':
      'Enthält der Auftragsverarbeitungsvertrag die Mindestinhalte nach Art. 28 Abs. 3 einschließlich Weisungen, Unterauftragsverarbeitern, technischer und organisatorischer Maßnahmen, Unterstützung, Rückgabe oder Löschung und Kontrollrechten?',
    'v2.dsgvo.app.gdpr.opt.transferSCC': 'Standardvertragsklauseln (Art. 46 Abs. 2 lit. c)',
    // DSGVO PDF in UI v2 builds: wording of the interface (thresholds, "Prüfpunkte", no "Schritt 6").
    'pdf.v2.gdpr.figWp248': 'WP248-Wert (gewichtet)',
    'pdf.v2.gdpr.figWp248Sub':
      'DSFA empfohlen ab {1}, dringend empfohlen ab {0}; keine gesetzlichen Werte',
    'pdf.v2.gdpr.scaleNote':
      'Bearbeitungsstand, Risikostufe und WP248-Wert sind drei verschiedene Skalen: Der Bearbeitungsstand misst nur, wie vollständig der Fragebogen beantwortet ist, die Risikostufe die inhaltliche Bewertung, der WP248-Wert die gewichteten Kriterien der DSFA-Leitlinien. Die Schwellen des WP248-Werts setzt diese Anwendung, sie sind keine gesetzlichen Werte.',
    'pdf.v2.gdpr.secFlags': 'Prüfpunkte',
    'pdf.v2.gdpr.flagsIntro':
      'Aus der Bewertung abgeleitete Prüfpunkte. Sie zeigen, welche Datenschutzthemen Aufmerksamkeit brauchen, und ersetzen keine rechtliche Würdigung.',
    'pdf.v2.gdpr.ledeNoData':
      'Für dieses Assessment liegen noch keine Antworten im DSGVO-Check vor. Ein Urteil entsteht erst mit den Antworten der Bewertung.',
    'pdf.v2.gdpr.noDataTitle': 'Noch kein Urteil',
    'v2.dsgvo.cw.consArt50':
      'Ein abgestimmter Transparenzhinweis kann die Transparenzpflichten nach Art. 50 EU-KI-VO und die Informations- und Auskunftspflichten nach Art. 13 bis 15 DSGVO gemeinsam unterstützen.',
    'v2.dsgvo.app.gdpr.crosswalk.intro':
      'Vier Bereiche werden von beiden Verordnungen erfasst, aber getrennt geregelt. Wo beide greifen, kann ein gemeinsamer Nachweis beide Seiten unterstützen.',
  },
  en: {
    'v2.dsgvo.ref.section': 'Section {n}',
    'v2.dsgvo.ref.question': '{section}, question {no}',
    'v2.dsgvo.ladder.applicability': 'Applicability (Art. 2, 3)',
    'v2.dsgvo.ladder.art35Examples': 'Listed cases under Art. 35(3)(a) to (c)',
    'v2.dsgvo.ladder.mussList': 'Must-list under Art. 35(4)',
    'v2.dsgvo.ladder.wpTwoCriteria': 'WP248: two or more criteria (rebuttable presumption)',
    'v2.dsgvo.ladder.wpThreshold':
      'Weighted WP248 score at or above the “strongly recommended” threshold',
    'v2.dsgvo.ladder.wpRecommend': 'Weighted WP248 score at or above the “recommended” threshold',
    'v2.dsgvo.ladder.singleC4': 'Single criterion C4 (Art. 9/10)',
    'v2.dsgvo.ladder.art9LargeScale': 'Art. 9 data on a large scale',
    'v2.dsgvo.ladder.art9Vulnerable': 'Art. 9 data and vulnerable data subjects',
    'v2.dsgvo.ladder.evaluationOpen': 'Statement on Art. 35(3)(a) open',
    'v2.dsgvo.ladder.mussOpen': 'Must-list review open or manual',
    'v2.dsgvo.ladder.noTrigger': 'No mandatory trigger (case-by-case decision)',
    'v2.dsgvo.crosswalk.aiNotIncluded':
      'The EU AI Act Check module is not active.',
    'v2.dsgvo.crosswalk.aiNotHighRisk':
      'According to the EU AI Act classification, no obligation applies in this area.',
    'v2.dsgvo.crosswalk.gdprNotApplicable':
      'The GDPR does not apply according to the scope answers.',
    'v2.dsgvo.crosswalk.noArt22':
      'No automated individual decision-making (Art. 22) according to the answers.',
    'v2.dsgvo.reset.backupNote':
      'Before resetting, the application automatically creates a backup point. You can find it under “Show backups”.',
    'v2.dsgvo.article.noEntry': 'No entry in the article register',
    'v2.dsgvo.article.close': 'Close article information',
    'v2.dsgvo.article.related': 'Other questions citing this article',
    'v2.dsgvo.route.assessmentTitle': 'GDPR Check: Assessment',
    'v2.dsgvo.route.reportTitle': 'GDPR Check: Result & report',
    'v2.dsgvo.nav.assessment': 'Assessment',
    'v2.dsgvo.nav.report': 'Result & report',
    'v2.dsgvo.nav.answered': '{answered}/{total} answered',
    'v2.dsgvo.nav.notStarted': 'Not started yet',
    'v2.dsgvo.nav.noInput': 'After the assessment',
    'v2.dsgvo.nav.changedSinceFinal': 'Changed since completion',
    'v2.dsgvo.nav.finalizedWithOpen': 'Completed with open questions',
    'v2.dsgvo.nav.finalized': 'Completed',
    'v2.dsgvo.nav.notFinalized': 'Not yet completed',
    'v2.dsgvo.checkpoints.sourceLabel': 'GDPR checkpoints',
    'v2.dsgvo.checkpoints.detailTriggered': 'GDPR checkpoint, triggered by {triggers}',
    'v2.dsgvo.checkpoints.detailVerdict': 'GDPR checkpoint, {verdict}',
    'v2.dsgvo.search.questionSub': 'GDPR, {section} {no}, {article}',
    'v2.dsgvo.search.kindQuestion': 'Question',
    'v2.dsgvo.search.flagSub': 'GDPR, {state}, {kind}',
    'v2.dsgvo.search.kindCheckpoint': 'Checkpoint',
    'v2.dsgvo.search.articleSub': 'GDPR article, first in {section} {no}',
    'v2.dsgvo.search.kindArticle': 'Article',
    'v2.dsgvo.flag.active': 'active',
    'v2.dsgvo.flag.inactive': 'inactive',
    'v2.dsgvo.flag.kindCheckpoint': 'checkpoint',
    'v2.dsgvo.flag.kindInternal': 'evaluation only',
    'v2.dsgvo.tile.progress': '{percent}% completed',
    'v2.dsgvo.verdict.none': 'No verdict yet',
    'v2.dsgvo.count.checkpoints.one': '{n} checkpoint',
    'v2.dsgvo.count.checkpoints.other': '{n} checkpoints',
    'v2.dsgvo.count.moreNotes.one': '{n} background signal',
    'v2.dsgvo.count.moreNotes.other': '{n} background signals',
    'v2.dsgvo.risk.provisionalHint': 'May still change with the open questions',
    'v2.dsgvo.risk.provisional': 'Provisional privacy risk: {level}',
    'v2.dsgvo.risk.tile': 'Privacy risk {level}',
    'v2.dsgvo.risk.label': 'Privacy risk: {level}',
    'v2.dsgvo.next.start.text': 'Start the GDPR assessment: first clarify the scope and your role.',
    'v2.dsgvo.next.start.label': 'Start assessment',
    'v2.dsgvo.next.notApplicable.text':
      'According to your answers, the GDPR does not apply. Document the reasoning.',
    'v2.dsgvo.next.notApplicable.label': 'Review applicability',
    'v2.dsgvo.next.manual.text':
      'DPIA review open: whether the body is public or private determines which list under Art. 35(4) applies.',
    'v2.dsgvo.next.country.text':
      'DPIA review open: the supervisory jurisdiction determines which list under Art. 35(4) applies.',
    'v2.dsgvo.next.country.label': 'State the supervisory jurisdiction',
    'v2.dsgvo.next.manual.label': 'Clarify public or private body',
    'v2.dsgvo.next.muss.textOne':
      'DPIA review open: review {n} item of the must-list of the German data protection authorities (DSK).',
    'v2.dsgvo.next.muss.text':
      'DPIA review open: review {n} items of the must-list of the German data protection authorities (DSK).',
    'v2.dsgvo.next.muss.label': 'Review must-list',
    'v2.dsgvo.next.evaluation.text':
      'DPIA review open: are decisions based on the evaluation (Art. 35(3)(a))?',
    'v2.dsgvo.next.evaluation.label': 'Answer question',
    'v2.dsgvo.progress.hint':
      'Questions that do not apply under the given conditions do not count as open.',
    'v2.dsgvo.next.high.text': '{title} (high priority).',
    'v2.dsgvo.next.high.label': 'View recommendations',
    'v2.dsgvo.next.open.text.one': '{n} open question in “{section}”.',
    'v2.dsgvo.next.open.text.other': '{n} open questions in “{section}”.',
    'v2.dsgvo.next.open.label': 'Continue assessment',
    'v2.dsgvo.next.obl.text':
      'Obligations {coverage}% fulfilled with evidence: add the missing evidence.',
    'v2.dsgvo.next.obl.label': 'Update obligations',
    'v2.dsgvo.next.finalize.text':
      'All questions answered: complete the assessment and export the report.',
    'v2.dsgvo.next.finalize.label': 'Go to result & report',
    'v2.dsgvo.next.done.text': 'Assessment completed. Export the report.',
    'v2.dsgvo.next.changed.text':
      'Changed since completion: check the result and complete the assessment again.',
    'v2.dsgvo.finalize.doneOpen.one': 'Assessment completed with one open question.',
    'v2.dsgvo.finalize.doneOpen.other': 'Assessment completed with {n} open questions.',
    'v2.dsgvo.finalize.done':
      'Assessment completed. The completion note appears in the verdict and in the report.',
    'v2.dsgvo.finalize.noAnswers':
      'No question answered yet: an assessment without answers cannot be completed.',
    'v2.dsgvo.finalize.confirmTitle': 'Complete the assessment with open questions?',
    'v2.dsgvo.finalize.confirmText':
      'You have answered {answered} of {total} applicable questions. Open questions are not included in the result; the completion is marked as “with open questions”.',
    'v2.dsgvo.finalize.confirmReview':
      'You have answered {answered} of {total} applicable questions. Without the missing answers the DPIA review stays open; the completion is marked as “with open questions”.',
    'v2.dsgvo.finalize.confirmLabel': 'Complete anyway',
    'v2.dsgvo.report.intro':
      'Result of the GDPR and DPIA assessment, calculated from your answers. Expand the sections for details.',
    'v2.dsgvo.report.toAssessment': 'Go to assessment',
    'v2.dsgvo.action.exports': 'Export',
    'v2.dsgvo.action.finalize': 'Complete assessment',
    'v2.dsgvo.action.finalizeAgain': 'Complete again',
    'v2.dsgvo.report.emptyTitle': 'No answers yet',
    'v2.dsgvo.report.emptyText':
      'The report is built from your answers in the GDPR assessment: the DPIA verdict, checkpoints, recommendations and obligations status appear with the first answers. Start with the scope.',
    'v2.dsgvo.report.accAnswers':
      'Questionnaire: {n} questions, {applicable} of them applicable, with answer and comment',
    'v2.dsgvo.report.accVerdict': 'DPIA reasoning, WP248 and traffic light',
    'v2.dsgvo.report.accCrosswalk': 'Dual regulation: EU AI Act and GDPR',
    'v2.dsgvo.report.allExports': 'All exports & reports',
    'v2.dsgvo.answers.filterLabel': 'Filter questionnaire',
    'v2.dsgvo.answers.filterAll': 'All ({n})',
    'v2.dsgvo.answers.filterVisible': 'Applicable ({n})',
    'v2.dsgvo.answers.filterOpen': 'Open ({n})',
    'v2.dsgvo.filter.withComment': 'With comment ({n})',
    'v2.dsgvo.answers.colNo': 'No.',
    'v2.dsgvo.answers.colQuestion': 'Question',
    'v2.dsgvo.answers.colArticle': 'Article',
    'v2.dsgvo.answers.colAnswer': 'Answer',
    'v2.dsgvo.answers.colComment': 'Comment',
    'v2.dsgvo.state.open': 'open',
    'v2.dsgvo.answers.notApplicableNow': 'currently not applicable',
    'v2.dsgvo.tab.verdict': 'Verdict',
    'v2.dsgvo.tab.checkpoints': 'Checkpoints',
    'v2.dsgvo.tab.evidence': 'Evidence',
    'v2.dsgvo.tab.crosswalk': 'Overlap',
    'v2.dsgvo.tab.verdictTitle': 'DPIA verdict, WP248, traffic light',
    'v2.dsgvo.tab.checkpointsTitle': 'Checkpoints and recommended actions',
    'v2.dsgvo.tab.evidenceTitle':
      'Record of processing activities (prefilled) and obligations status',
    'v2.dsgvo.tab.crosswalkTitle': 'Dual regulation under the EU AI Act and the GDPR',
    'v2.dsgvo.tab.label': 'Result',
    'v2.dsgvo.tab.sideLabel': 'Live verdict',
    'v2.dsgvo.action.liveReport': 'Result & report',
    'v2.dsgvo.action.more': 'More',
    'v2.dsgvo.menu.label': 'More actions',
    'v2.dsgvo.menu.createBackupNow': 'Create backup point now',
    'v2.dsgvo.backup.created': 'Backup point created.',
    'v2.dsgvo.menu.showBackups': 'Show backups …',
    'v2.dsgvo.menu.newAssessment': 'Start new GDPR assessment …',
    'v2.dsgvo.menu.newAssessmentDone':
      'New GDPR assessment started. The previous answers are kept in the backup point “Before the reset”.',
    'v2.dsgvo.sidebar.label': 'Sections of the GDPR assessment',
    'v2.dsgvo.sidebar.progress': 'Progress',
    'v2.dsgvo.sidebar.applicable': '{answered} / {total} applicable questions',
    'v2.dsgvo.sidebar.sectionAnswered': '{answered} of {total} answered',
    'v2.dsgvo.sidebar.flagsTitle.one': '{n} active checkpoint from this section',
    'v2.dsgvo.sidebar.flagsTitle.other': '{n} active checkpoints from this section',
    'v2.dsgvo.sidebar.signals.one': '{n} signal',
    'v2.dsgvo.sidebar.signals.other': '{n} signals',
    'v2.dsgvo.sidebar.inProgress': 'in progress',
    'v2.dsgvo.sidebar.mussList': 'Must-list',
    'v2.dsgvo.sidebar.manual': 'manual',
    'v2.dsgvo.section.ofTotal': '{section} of {total}',
    'v2.dsgvo.section.prev': '← Previous: {section}',
    'v2.dsgvo.section.next': 'Next: {section} →',
    'v2.dsgvo.filter.label': 'Filter questions',
    'v2.dsgvo.filter.all': 'All ({n})',
    'v2.dsgvo.filter.open': 'Open ({n})',
    'v2.dsgvo.filter.withEffect': 'With effect ({n})',
    'v2.dsgvo.filter.helpAll': 'Always show explanations',
    'v2.dsgvo.filter.emptyOpen': 'All applicable questions in this section are answered.',
    'v2.dsgvo.filter.emptyOther': 'No questions in this selection.',
    'v2.dsgvo.filter.showAll': 'Show all',
    'v2.dsgvo.inactive.summary.one': '{n} follow-up question is currently not applicable.',
    'v2.dsgvo.inactive.summary.other': '{n} follow-up questions are currently not applicable.',
    'v2.dsgvo.inactive.hint': 'They become active once previous answers make them relevant.',
    'v2.dsgvo.sidebar.applicableHint':
      'Follow-up questions count once answers activate them. The total can therefore rise while you work.',
    'v2.dsgvo.plaus.title': 'Plausibility notes',
    'v2.dsgvo.plaus.intro':
      'By the wording of the questions these answers do not fit together. Please review the answers named. The notes change neither answers nor the result of the threshold assessment.',
    'v2.dsgvo.plaus.item': 'Answer “{no}” for {base}, answer “{yes}” for {other}.',
    'v2.dsgvo.plaus.and': ' and ',
    'v2.dsgvo.plaus.rule.art9-biometric':
      'The question on special categories names biometric data explicitly.',
    'v2.dsgvo.plaus.rule.art9-genetic':
      'The question on special categories names genetic data explicitly.',
    'v2.dsgvo.plaus.rule.art9-anonymisation': 'This must-list item presupposes Article 9 data.',
    'v2.dsgvo.plaus.rule.art9-10-sensors':
      'This must-list item presupposes Article 9 or Article 10 data.',
    'v2.dsgvo.plaus.rule.art9-10-performance':
      'This must-list item presupposes Article 9 or Article 10 data.',
    'v2.dsgvo.plaus.rule.vulnerable-employees':
      'The question on vulnerable data subjects names employees explicitly.',
    'v2.dsgvo.plaus.rule.vulnerable-wp248':
      'Both questions concern data of vulnerable data subjects.',
    'v2.dsgvo.question.srLabel': 'Question {no}:',
    'v2.dsgvo.question.answered': 'answered',
    'v2.dsgvo.question.staleAnswer': 'Saved answer (currently not counted):',
    'v2.dsgvo.question.hideHelp': 'Hide explanation',
    'v2.dsgvo.question.showHelp': 'Explanation',
    'v2.dsgvo.question.resetToast': 'Answer reset: {question}…',
    'v2.dsgvo.question.reset': 'Reset answer',
    'v2.dsgvo.question.multiCount': '{n} of {total} elements documented',
    'v2.dsgvo.whatIf.title': 'What if?',
    'v2.dsgvo.whatIf.buttonTitle': 'Compare the effects of each answer option',
    'v2.dsgvo.whatIf.text':
      'Effects of each answer compared with “unanswered”, calculated with the real assessment. Changes nothing.',
    'v2.dsgvo.whatIf.apply': 'apply',
    'v2.dsgvo.state.current': 'current',
    'v2.dsgvo.effect.label': 'Effect of this answer',
    'v2.dsgvo.effect.short': 'Effect',
    'v2.dsgvo.effect.otherRole':
      'Duty of the controller: with your role it does not count for the traffic light, checkpoints and recommendations.',
    'v2.dsgvo.effect.none':
      'No direct effect on checkpoints, recommendations, DPIA or obligations; counts toward progress and exports.',
    'v2.dsgvo.flag.checkpoint': 'Checkpoint',
    'v2.dsgvo.flag.internal': 'Evaluation only',
    'v2.dsgvo.effect.clears': 'clears:',
    'v2.dsgvo.effect.recommendation': 'Recommendation: {title}',
    'v2.dsgvo.effect.recommendationOff': 'no longer applies: {title}',
    'v2.dsgvo.effect.criterionOn': 'WP248 criterion {n}',
    'v2.dsgvo.effect.criterionOff': 'without WP248 criterion {n}',
    'v2.dsgvo.effect.muss': 'Must-list no. {no}',
    'v2.dsgvo.effect.wpScore': 'WP248 score {from} → {to}',
    'v2.dsgvo.effect.dpia': 'DPIA: {from} → {to}',
    'v2.dsgvo.effect.risk': 'Traffic light: {from} → {to}',
    'v2.dsgvo.effect.role': 'Obligation scope: {role}',
    'v2.dsgvo.effect.obligation': 'Obligation area “{title}”: {state}',
    'v2.dsgvo.effect.unlocks.one': 'opens {n} follow-up question',
    'v2.dsgvo.effect.unlocks.other': 'opens {n} follow-up questions',
    'v2.dsgvo.effect.locks.one': 'closes {n} question',
    'v2.dsgvo.effect.locks.other': 'closes {n} questions',
    'v2.dsgvo.dpiaShort.required': 'required',
    'v2.dsgvo.dpiaShort.presumedRequired': 'presumed required',
    'v2.dsgvo.dpiaShort.recommended': 'recommended',
    'v2.dsgvo.dpiaShort.reviewRequired': 'review open',
    'v2.dsgvo.dpiaShort.notRequired': 'no mandatory trigger',
    'v2.dsgvo.dpiaShort.notApplicable': 'not applicable',
    'v2.dsgvo.dpiaShort.notEvaluated': 'not evaluated',
    'v2.dsgvo.exports.actionFailed': 'The action could not be completed.',
    'v2.dsgvo.exports.pdf.contents1': 'Cover page, table of contents',
    'v2.dsgvo.exports.pdf.contents2':
      'System, Result, DPIA (minimum content under Art. 35(7), link to the fundamental rights impact assessment), Record of processing activities',
    'v2.dsgvo.exports.pdf.contents3':
      'Section overview, Answers with comments, Recommended actions',
    'v2.dsgvo.exports.pdf.contents4':
      'Measures (with measure management), checkpoints, Annex A document information, legal notices',
    'v2.dsgvo.exports.pdf.contents5':
      'Obligations by role, dual regulation under the EU AI Act and the GDPR',
    'v2.dsgvo.exports.xlsx.contents1':
      'Sheet “GDPR”: all visible questions with answer, article, comment',
    'v2.dsgvo.exports.xlsx.contents2':
      'Sheet “WP 248”: DPIA verdict and 9 criteria including “Yes (derived)”',
    'v2.dsgvo.exports.xlsx.contents3':
      'Recommended actions (if any), Measures register (with measure management), document information',
    'v2.dsgvo.exports.csv.contents1':
      'Block 1: ID, section, question, answer, article, comment (visible questions only)',
    'v2.dsgvo.exports.csv.contents2':
      'Block 2: recommended actions, block 3: DPIA verdict, measures block',
    'v2.dsgvo.exports.csv.contents3': 'UTF-8 with BOM, semicolon as separator',
    'v2.dsgvo.exports.json.contents1':
      'Time, project details and format version {version}',
    'v2.dsgvo.exports.json.contents2':
      'All answers with comments and obligations status, without backup points',
    'v2.dsgvo.exports.json.contents3': 'Measures, where recorded',
    'v2.dsgvo.exports.backup.contents1':
      'Up to {max} backup points; created automatically on “New assessment” and before every import, and also manually',
    'v2.dsgvo.exports.backup.contents2':
      'Contains answers, comments, section, obligations status and completion note',
    'v2.dsgvo.backup.create': 'Create backup point',
    'v2.dsgvo.import.canceled': 'Import canceled. The open assessment remains unchanged.',
    'v2.dsgvo.import.replaceTitle': 'Replace assessment',
    'v2.dsgvo.import.replaceSub': 'The GDPR answers of this assessment are replaced by the file.',
    'v2.dsgvo.import.applySub': 'The file is loaded into the empty assessment.',
    'v2.dsgvo.import.current': 'Current',
    'v2.dsgvo.import.newAssessment': 'New assessment',
    'v2.dsgvo.import.new': 'New',
    'v2.dsgvo.import.answersInFile': 'Answers in file',
    'v2.dsgvo.import.backupNote':
      'Before loading the file, the application automatically creates a GDPR backup point “Before import”.',
    'v2.dsgvo.import.complianceCountOne':
      'The file contains {n} entry in the obligations status (status and evidence).',
    'v2.dsgvo.import.complianceCount':
      'The file contains {n} entries in the obligations status (status and evidence).',
    'v2.dsgvo.import.complianceDiscarded':
      'Without the check mark, the obligations status from the file is left out.',
    'v2.dsgvo.import.complianceKeep': 'Take over the obligations status from the file',
    'v2.dsgvo.import.replace': 'Replace',
    'v2.dsgvo.import.apply': 'Apply',
    'v2.dsgvo.import.technicalDetails': 'Technical details',
    'v2.dsgvo.backup.reasonPreImport': 'Before import',
    'v2.dsgvo.app.gdpr.backup.reason.reset': 'Before the reset',
    'v2.dsgvo.backup.dialogSub': 'Up to {max} GDPR backup points, stored in this assessment. With very large contents the oldest are dropped.',
    'v2.dsgvo.backup.entry': '{reason}, {n} answers{extras}',
    'v2.dsgvo.backup.withCompliance': ', with obligations status',
    'v2.dsgvo.backup.withFinal': ', with completion note',
    'v2.dsgvo.backup.close': 'Close',
    'v2.dsgvo.exports.jsonImport': 'JSON import',
    'v2.dsgvo.exports.crossModule':
      'Also available across modules under “Exports & reports”: {items}.',
    'v2.dsgvo.exports.crossDocx': 'Word report with the GDPR part',
    'v2.dsgvo.exports.crossEvidence': 'evidence package with the GDPR PDF',
    'v2.dsgvo.exports.crossJson': 'full export (JSON) of all modules',
    'v2.dsgvo.exports.and': 'and',
    'v2.dsgvo.question.goTo': 'Go to question: {question}',
    'v2.dsgvo.banner.fill':
      'Weighted completion level: {pct}%. It shows how complete the answers are, not whether the processing is lawful.',
    'v2.dsgvo.verdict.answered': '{answered} / {total} applicable questions answered',
    'v2.dsgvo.verdict.emptyText':
      'The DPIA verdict, the checkpoints and the recommendations appear with the first answers. Start with the scope.',
    'v2.dsgvo.verdict.firstQuestion': 'Answer the first question',
    'v2.dsgvo.verdict.emptyReportTitle': 'What the assessment reports without answers',
    'v2.dsgvo.verdict.emptyReportText':
      'Without answers on the type of body and the jurisdiction, the assessment already reports “review open”.',
    'v2.dsgvo.ladder.title': 'Reasoning stage of the verdict',
    'v2.dsgvo.ladder.stage': 'Stage {stage}',
    'v2.dsgvo.ladder.derived':
      'Derived criteria also count: Art. 9 and Art. 10 data as sensitive data, and vulnerable data subjects, large scale and automated decisions under Art. 22 as the criteria of the same name.',
    'v2.dsgvo.states.title': 'Possible results of the DPIA pre-check (9)',
    'v2.dsgvo.final.withOpenTitle': 'Assessment completed with open questions',
    'v2.dsgvo.final.openRest.one':
      'One applicable question is still open and is not included in the result.',
    'v2.dsgvo.final.openRest.other':
      '{n} applicable questions are still open and are not included in the result.',
    'v2.dsgvo.final.openReview.one':
      'One applicable question is still open. Without this answer the DPIA review stays open.',
    'v2.dsgvo.final.openReview.other':
      '{n} applicable questions are still open. Without some of these answers the DPIA review stays open.',
    'v2.dsgvo.final.edits.one': '({n} answer changed after completion)',
    'v2.dsgvo.final.edits.other': '({n} answers changed after completion)',
    'v2.dsgvo.wp.yes': 'Yes',
    'v2.dsgvo.wp.derived': 'Yes (derived)',
    'v2.dsgvo.wp.no': 'No',
    'v2.dsgvo.wp.na': 'Not applicable',
    'v2.dsgvo.wp.colCriterion': 'Criterion',
    'v2.dsgvo.wp.colStatus': 'Status',
    'v2.dsgvo.wp.colWeightTitle': 'Weight + industry surcharge',
    'v2.dsgvo.wp.colWeight': 'Weight',
    'v2.dsgvo.wp.score': 'Weighted score',
    'v2.dsgvo.wp.thresholds':
      'From two criteria a DPIA is usually required, regardless of the score. Below that: recommended from a score of {recommend}, strongly recommended from {threshold}. These thresholds are set by the application, not by law.',
    'v2.dsgvo.wp.industry': 'Industry:',
    'v2.dsgvo.wp.industryMods':
      'the surcharge for this industry is shown with + in the “Weight” column',
    'v2.dsgvo.wp.industryNoMods': 'no industry surcharge',
    'v2.dsgvo.wp.industryNone': 'not selected',
    'v2.dsgvo.norm.title': 'Legal sources and guidance by date ({n})',
    'v2.dsgvo.norm.from': 'applies from {date}',
    'v2.dsgvo.norm.note':
      'The {n} dated entries are a selection from the {total} checked sources that the verdict counts under “Legal status”.',
    'v2.dsgvo.norm.entry.gdprApplicable': 'GDPR fully applicable',
    'v2.dsgvo.norm.entry.wp248DpiaCriteria': 'WP248 rev.01: DPIA criteria (endorsed by the EDPB)',
    'v2.dsgvo.norm.entry.dskMussListe':
      'Must-list of the German data protection authorities (DSK) v1.1, private sector',
    'v2.dsgvo.norm.entry.wp251AutomatedDecisions':
      'WP251 rev.01: automated decision-making and profiling',
    'v2.dsgvo.norm.entry.edpbArt49Derogations': 'EDPB Guidelines 2/2018: Art. 49 derogations',
    'v2.dsgvo.norm.entry.edpbConsent': 'EDPB Guidelines 05/2020 v1.1: consent',
    'v2.dsgvo.norm.entry.edpbControllerProcessor':
      'EDPB Guidelines 07/2020: controller and processor',
    'v2.dsgvo.norm.entry.edpbTransferSupplementaryMeasures':
      'EDPB Recommendations 01/2020 v2.0: supplementary measures for transfers',
    'v2.dsgvo.norm.entry.edpbBreachNotification':
      'EDPB Guidelines 9/2022 v2.0: personal data breach notification',
    'v2.dsgvo.norm.entry.edpbAiModels': 'EDPB Opinion 28/2024: personal data in AI models',
    'v2.dsgvo.norm.entry.bdsgScoring37a': 'Section 37a BDSG (scoring) replaces Section 31 BDSG',
    'v2.dsgvo.flags.emptySelection': 'No active items in this selection.',
    'v2.dsgvo.flags.emptyNoAnswers': 'No answers yet, so no checkpoints.',
    'v2.dsgvo.flags.liveTitle': 'Appears as a checkpoint in the report',
    'v2.dsgvo.flags.internalTitle':
      'Affects the traffic light, recommendations, DPIA and export without appearing as a checkpoint in the report',
    'v2.dsgvo.flags.ampelTitle': 'Effect on the risk traffic light',
    'v2.dsgvo.flags.ampel': 'Traffic light {level}',
    'v2.dsgvo.flags.triggeredBy': 'triggered by',
    'v2.dsgvo.flags.derivedEngine': 'results from several answers together',
    'v2.dsgvo.flags.registerNote':
      'Open checkpoints without a measure also appear in the Measures register under “From open checkpoints”.',
    'v2.dsgvo.flags.catalogTitle': 'Check catalog: all {n} signals with trigger',
    'v2.dsgvo.flags.derived': 'from several answers',
    'v2.dsgvo.flags.raisedWhen': 'raised when',
    'v2.dsgvo.rules.title': 'Rule set: all {n} recommendations',
    'v2.dsgvo.rules.applies': 'applies',
    'v2.dsgvo.rules.notApplies': 'does not apply',
    'v2.dsgvo.role.determine': 'Determine role',
    'v2.dsgvo.ropa.coverageTitle': 'Only the status “documented” counts (unchanged)',
    'v2.dsgvo.ropa.coverage': 'documented {n}%',
    'v2.dsgvo.ropa.signalTitle': 'documented or partially documented',
    'v2.dsgvo.ropa.signal': 'supported by answers {n}%',
    'v2.dsgvo.ropa.zeroHint':
      'Why 0% documented? The questionnaire collects no free-text details (purposes, recipients, time limits, contact details). Answers make a detail at most “partially documented”. The signal coverage shows how much the questionnaire already supports.',
    'v2.dsgvo.ropa.from': 'from',
    'v2.dsgvo.ropa.otherTitle': 'Mandatory details under {regime}',
    'v2.dsgvo.ropa.regimeController': 'Art. 30(1) (controller)',
    'v2.dsgvo.ropa.regimeProcessor': 'Art. 30(2) (processor)',
    'v2.dsgvo.ropa.otherRest': 'Other details as above, with the article of the other paragraph.',
    'v2.dsgvo.obl.coverageTitle': 'fulfilled with evidence / applicable requirements',
    'v2.dsgvo.obl.onlyOpen': 'Show only requirements not yet fulfilled',
    'v2.dsgvo.obl.noEvidenceField': 'Review note without its own evidence field',
    'v2.dsgvo.obl.lastChanged': 'last changed {date}',
    'v2.dsgvo.obl.catalogTitle':
      'Obligations catalog for all roles ({blocks} obligation areas, {reqs} requirements)',
    'v2.dsgvo.obl.catalogHint': 'Shows which obligations a different role would entail.',
    'v2.dsgvo.obl.yourRole': 'Your role',
    'v2.dsgvo.obl.roleCount': '{role}: {n} of {total} obligations fulfilled with evidence',
    'v2.dsgvo.obl.blockState': '{state}, {done} of {total} obligations fulfilled with evidence',
    'v2.dsgvo.obl.blockStateNone': '{state}, all obligations marked as not applicable',
    'v2.dsgvo.obl.blockCount': '{done} of {total} obligations fulfilled with evidence',
    'v2.dsgvo.obl.blockCountNone': 'all obligations marked as not applicable',
    'v2.dsgvo.obl.reviewNote': 'review note',
    'v2.dsgvo.crosswalk.na': 'not applicable',
    'v2.dsgvo.crosswalk.unchecked': 'not checked',
    'v2.dsgvo.crosswalk.aiUnchecked': 'The EU AI Act side is not checked.',
    'v2.dsgvo.crosswalk.method':
      'The EU AI Act side follows the obligations of the EU AI Act classification, including the transparency obligations under Art. 50. The GDPR side follows the obligations status of your role: “fulfilled with evidence” applies only once all related obligations are set to “fulfilled” and evidenced.',
    'v2.dsgvo.crosswalk.notExported': 'Dual regulation is also included in the PDF report.',
    'v2.dsgvo.crosswalk.toClassification': 'Go to EU AI Act classification',
    'v2.dsgvo.finalize.hintNoAnswers': 'No question answered yet',
    'v2.dsgvo.finalize.hintOpen': '{n} questions still open',
    'v2.dsgvo.finalize.hintOpenOne': 'One question still open',
    'v2.dsgvo.finalize.hintDone': 'Already completed and unchanged since',
    'v2.dsgvo.obl.zeroHint':
      'The obligations status is independent of completing the assessment. An obligation counts only once you set it to “fulfilled” and add evidence.',
    'v2.dsgvo.report.ropaCount': '{n} of {total} details documented',
    'v2.dsgvo.report.evidenceOpen': 'Evidence open: {n}',
    'v2.dsgvo.report.evidenceDone': 'all evidence recorded',
    'v2.dsgvo.final.doneOn': 'As of {date}, unchanged since.',
    'v2.dsgvo.report.roleOpen': 'role not yet determined',
    'v2.dsgvo.kpi.dpiaHint': 'Also check the national lists under Art. 35(4) and (5).',
    'v2.dsgvo.kpi.dpia.required-35-3': 'Required (Art. 35(3))',
    'v2.dsgvo.kpi.dpia.required-muss': 'Mandatory (must-list)',
    'v2.dsgvo.kpi.dpia.presumed-required': 'Presumed required',
    'v2.dsgvo.kpi.dpia.recommended': 'Recommended',
    'v2.dsgvo.kpi.dpia.review-dsk': 'Review open',
    'v2.dsgvo.kpi.dpia.review-art35': 'Review open',
    'v2.dsgvo.kpi.dpia.review-manual': 'Review open',
    'v2.dsgvo.kpi.dpia.not-required': 'No mandatory trigger',
    'v2.dsgvo.kpi.dpia.not-applicable': 'GDPR does not apply',
    'v2.dsgvo.kpi.dpia.not-evaluated': 'Not yet evaluated',
    'v2.dsgvo.wp.short.C1': 'Scoring or profiling',
    'v2.dsgvo.wp.short.C2': 'Automated decision',
    'v2.dsgvo.wp.short.C3': 'Systematic monitoring',
    'v2.dsgvo.wp.short.C4': 'Sensitive data',
    'v2.dsgvo.wp.short.C5': 'Large scale',
    'v2.dsgvo.wp.short.C6': 'Matching of datasets',
    'v2.dsgvo.wp.short.C7': 'Vulnerable data subjects',
    'v2.dsgvo.wp.short.C8': 'New technology',
    'v2.dsgvo.wp.short.C9': 'Barrier to rights or services',
    'v2.dsgvo.app.gdpr.actionRecs': 'Recommended actions',
    'v2.dsgvo.app.gdpr.assessment': 'GDPR assessment',
    'v2.dsgvo.app.gdpr.complianceFlags': 'Privacy checkpoints',
    'v2.dsgvo.app.gdpr.dpia': 'DPIA required?',
    'v2.dsgvo.app.gdpr.editComment': 'Edit comment',
    'v2.dsgvo.app.gdpr.exp.sectionTitle': 'Exports',
    'v2.dsgvo.app.gdpr.highPrio': 'High priority',
    'v2.dsgvo.app.gdpr.mediumPrio': 'Medium priority',
    'v2.dsgvo.app.gdpr.lowPrio': 'Low priority',
    'v2.dsgvo.app.gdpr.liveReport': 'Result & report',
    'v2.dsgvo.app.gdpr.notApplicable': 'Not applicable',
    'v2.dsgvo.app.gdpr.riskTrafficLight': 'Risk traffic light',
    'v2.dsgvo.app.gdpr.sectionProgress': 'Progress by section',
    'v2.dsgvo.app.gdpr.wp248Criteria': 'Risk criteria of the DPIA guidelines (WP248)',
    'v2.dsgvo.app.gdpr.wp248Hint': 'Risk indicators for DPIA relevance, not an official score.',
    'v2.dsgvo.app.gdpr.assessmentProgressHint':
      'Share of answered applicable questions, not a statement on compliance.',
    'v2.dsgvo.app.gdpr.disclaimerTitle': 'Important legal notice',
    'v2.dsgvo.app.gdpr.disclaimerSub':
      'Please read and acknowledge the notice before starting a new GDPR assessment.',
    'v2.dsgvo.app.gdpr.disclAcceptBtn': 'Notice read, start new assessment',
    'v2.dsgvo.app.gdpr.muss.reviewTitle': 'Must-list review (Art. 35(4))',
    'v2.dsgvo.app.gdpr.muss.reviewComplete':
      'Checklist fully reviewed; Art. 35(1) still requires a separate assessment',
    'v2.dsgvo.app.gdpr.muss.manualReview':
      'Manual review of the competent supervisory authority’s list required',
    'v2.dsgvo.app.gdpr.dpiaHint':
      'Indication under Art. 35 and WP248; also check the national positive and negative lists under Art. 35(4) and (5).',
    'v2.dsgvo.app.gdpr.intro':
      'Structured GDPR assessment under Regulation (EU) 2016/679, including a preliminary check whether a DPIA may be required. Each question cites its article. The evaluation follows fixed rules and is not legal advice.',
    'v2.dsgvo.app.gdpr.noActionsYet':
      'No specific recommendations yet. Answer more questions to receive tailored recommended actions.',
    'v2.dsgvo.app.gdpr.friaNote':
      'High-risk AI detected: also consider a fundamental rights impact assessment (FRIA) under Art. 27 EU AI Act. Where its elements are already covered by this DPIA, the FRIA may cross-reference the relevant DPIA sections or include relevant parts of it under Art. 27(4); no duplicate capture is needed.',
    'v2.dsgvo.app.gdpr.friaPendingNote':
      'A DPIA is required for this system. Whether a fundamental rights impact assessment (FRIA) under Art. 27 EU AI Act is also required depends on a question still open in the EU AI Act Check.',
    'v2.dsgvo.app.gdpr.crosswalk.title': 'Dual regulation: EU AI Act and GDPR',
    'v2.dsgvo.app.gdpr.crosswalk.aiActSide': 'EU AI Act',
    'v2.dsgvo.app.gdpr.legalStatus.line': 'Legal status: {0} checked sources, oldest check on {1}',
    'v2.dsgvo.app.gdpr.crosswalk.disclaimer':
      'An overview for planning evidence, not a statement of conformity with either regulation.',
    'v2.dsgvo.app.gdpr.ropa.hint':
      'A prefill per mandatory detail of the record, derived from the answers. A detail counts as “documented” only once it is actually recorded; yes/no and selection answers document it at most partially. Add the legal entity, purposes, recipients, time limits and contact details in the maintained record. This status is independent of completing the assessment.',
    'v2.dsgvo.app.gdpr.obl.hint':
      'Obligations for your role: assess applicability for each obligation. An obligation counts as fulfilled with evidence once it is set to “fulfilled” and evidence is added; “in progress” is not enough.',
    'v2.dsgvo.app.gdpr.q.avv4':
      'Has a transfer impact assessment been carried out under EDPB Recommendations 01/2020?',
    'v2.dsgvo.app.gdpr.q.avv5':
      'Have supplementary measures been assessed and, where necessary, implemented?',
    'v2.dsgvo.app.gdpr.q.daten2':
      'Are data relating to criminal convictions or offenses processed?',
    'v2.dsgvo.app.gdpr.q.daten5':
      'Are training, input, or output data specifically considered from an AI perspective (retention of prompts, memorization of training data by the model)?',
    'v2.dsgvo.app.gdpr.opt.art9_2f': '(f) Establishment, exercise, or defense of legal claims',
    'v2.dsgvo.app.gdpr.obl.block.specialCategories.title':
      'Special categories and criminal offense data',
    'v2.dsgvo.app.gdpr.action.21d':
      'Criminal offense data require official authority or EU or Member State law with appropriate safeguards.',
    'v2.dsgvo.app.gdpr.action.38d':
      'Processing criminal offense data requires a specific legal authority (official supervision or Union or Member State law with safeguards); it must be named.',
    'v2.dsgvo.app.gdpr.qna.daten2b':
      'Only relevant if data relating to criminal convictions or offenses are processed.',
    'v2.dsgvo.app.gdpr.qna.daten2c':
      'Only relevant if data relating to criminal convictions or offenses are processed.',
    'v2.dsgvo.app.gdpr.qna.dsfa10':
      'Relevant whenever a DPIA-relevant risk signal is present (WP248 criterion, special-category data, criminal offense data, vulnerable data subjects, large-scale processing or an automated decision with legal effect)',
    'v2.dsgvo.app.gdpr.art35.3b':
      'Large-scale processing of special categories of data as referred to in Article 9(1), or of personal data relating to criminal convictions and offenses referred to in Article 10.',
    'v2.dsgvo.app.gdpr.obl.missingSummary':
      '{n} obligations reported as fulfilled without evidence.',
    'v2.dsgvo.app.gdpr.obl.missingSummaryOne':
      '{n} obligation reported as fulfilled without evidence.',
    'v2.dsgvo.app.gdpr.obl.fulfilledOf': 'fulfilled with evidence',
    'v2.dsgvo.app.gdpr.flag.art10BasisUnclear': 'Legal authority for Art. 10 data unclear',
    'v2.dsgvo.app.gdpr.flag.art10NoBasis': 'Legal authority for Art. 10 data missing',
    'v2.dsgvo.app.gdpr.flag.art22': 'Automated decision (Art. 22)',
    'v2.dsgvo.app.gdpr.flag.art22NoException': 'Exception under Art. 22(2) missing',
    'v2.dsgvo.app.gdpr.flag.art22SafeguardsMissing': 'Safeguards under Art. 22(3) missing',
    'v2.dsgvo.app.gdpr.flag.art22ScoreThirdParty':
      'Third-party reliance on scores (Art. 22, CJEU C-634/21)',
    'v2.dsgvo.app.gdpr.flag.art22SpecialCategoryInvalid': 'Special check under Art. 22(4)',
    'v2.dsgvo.app.gdpr.flag.art36Consultation': 'Prior consultation under Art. 36',
    'v2.dsgvo.app.gdpr.flag.art63BasisGap': 'Art. 6(3): basis in Union or Member State law missing',
    'v2.dsgvo.app.gdpr.flag.art64CompatibilityGap': 'Art. 6(4): compatibility test missing',
    'v2.dsgvo.app.gdpr.flag.art6NoBasis': 'No legal basis under Art. 6 identified',
    'v2.dsgvo.app.gdpr.flag.art9CategoryUnclear': 'Art. 9 category unclear',
    'v2.dsgvo.app.gdpr.flag.art9NoException': 'Exception under Art. 9(2) missing',
    'v2.dsgvo.app.gdpr.flag.art9Unvalidated': 'Art. 9 exception not substantiated',
    'v2.dsgvo.app.gdpr.flag.avvMinimumClauses':
      'Minimum content of the data processing agreement missing',
    'v2.dsgvo.app.gdpr.flag.breachContentGap': 'Breach notification content missing',
    'v2.dsgvo.app.gdpr.flag.breachDataSubjectGap':
      'Notification of data subjects under Art. 34 missing',
    'v2.dsgvo.app.gdpr.flag.criminal': 'Criminal offense data (Art. 10)',
    'v2.dsgvo.app.gdpr.flag.dsfa': 'DPIA required (Art. 35)',
    'v2.dsgvo.app.gdpr.flag.dsfaContentMeasuresGap':
      'DPIA content: mitigation measures and safeguards missing (Art. 35(7)(d))',
    'v2.dsgvo.app.gdpr.flag.dsfaContentNecessityGap':
      'DPIA content: necessity and proportionality assessment missing (Art. 35(7)(b))',
    'v2.dsgvo.app.gdpr.flag.infoObligationsGap': 'Details under Art. 13 and 14 missing',
    'v2.dsgvo.app.gdpr.flag.jointControllerGap': 'Arrangement under Art. 26 missing',
    'v2.dsgvo.app.gdpr.flag.largeScale': 'Large scale',
    'v2.dsgvo.app.gdpr.flag.largeScaleInconsistent':
      'Large scale: inconsistent answers (please reconcile)',
    'v2.dsgvo.app.gdpr.flag.liAssessmentGap':
      'EDPB 28/2024: balancing or anonymity assessment incomplete',
    'v2.dsgvo.app.gdpr.flag.privacyDefaultGap': 'Privacy by default open',
    'v2.dsgvo.app.gdpr.flag.processorRoleGap': 'Processor role unclear',
    'v2.dsgvo.app.gdpr.flag.publicAreaMonitoring': 'Monitoring of publicly accessible areas',
    'v2.dsgvo.app.gdpr.flag.retentionDeletionGap': 'Retention and deletion periods missing',
    'v2.dsgvo.app.gdpr.flag.rights1920Gap': 'Gap under Art. 19 and 20',
    'v2.dsgvo.app.gdpr.flag.specialCat': 'Special categories (Art. 9)',
    'v2.dsgvo.app.gdpr.flag.thirdCountry': 'Third-country transfer',
    'v2.dsgvo.app.gdpr.flag.tom32Gap': 'Resilience gap under Art. 32',
    'v2.dsgvo.app.gdpr.flag.trainingLegalBasisGap':
      'No legal basis identified for the training phase',
    'v2.dsgvo.app.gdpr.flag.transferArt49': 'Derogation under Art. 49',
    'v2.dsgvo.app.gdpr.flag.vulnerable': 'Vulnerable data subjects',
    'v2.dsgvo.app.gdpr.action.2t': 'Ensure an exception under Art. 9(2)',
    'v2.dsgvo.app.gdpr.action.4t': 'Conclude a data processing agreement',
    'v2.dsgvo.app.gdpr.action.5t': 'Involve the data protection officer',
    'v2.dsgvo.app.gdpr.action.6t': 'Safeguards under Art. 22',
    'v2.dsgvo.app.gdpr.action.8t': 'Fulfill information obligations',
    'v2.dsgvo.app.gdpr.action.10t': 'Implement privacy by design',
    'v2.dsgvo.app.gdpr.action.15t': 'Create an entry in the record of processing activities',
    'v2.dsgvo.app.gdpr.action.17t': 'Review the minimum content of the data processing agreement',
    'v2.dsgvo.app.gdpr.action.18t': 'Document the derogation under Art. 49',
    'v2.dsgvo.app.gdpr.action.20t': 'Validate the Art. 9 exception in depth',
    'v2.dsgvo.app.gdpr.action.21t': 'Evidence the legal authority for Art. 10 data',
    'v2.dsgvo.app.gdpr.action.23t': 'Add data subject rights under Art. 19 and 20',
    'v2.dsgvo.app.gdpr.action.24t': 'Add resilience and testing under Art. 32',
    'v2.dsgvo.app.gdpr.action.25t': 'Specify breach notification content',
    'v2.dsgvo.app.gdpr.action.26t': 'Ensure notification of data subjects under Art. 34',
    'v2.dsgvo.app.gdpr.action.28t': 'Conclude the arrangement under Art. 26',
    'v2.dsgvo.app.gdpr.action.29t': 'Perform the special check under Art. 22(4)',
    'v2.dsgvo.app.gdpr.action.30t': 'Tighten privacy by default',
    'v2.dsgvo.app.gdpr.action.31t': 'Assess prior consultation under Art. 36',
    'v2.dsgvo.app.gdpr.action.33t': 'Review the duty to appoint a data protection officer',
    'v2.dsgvo.app.gdpr.action.36t': 'Determine the legal basis under Art. 6',
    'v2.dsgvo.app.gdpr.action.37t': 'Evidence the legal basis under Art. 6(3)',
    'v2.dsgvo.app.gdpr.action.38t': 'Specify the legal authority for Art. 10 data',
    'v2.dsgvo.app.gdpr.action.41t': 'Complete the compatibility test under Art. 6(4)',
    'v2.dsgvo.app.gdpr.action.42t': 'Complete the balancing test under EDPB 28/2024',
    'v2.dsgvo.app.gdpr.action.44t': 'Complete the must-list review under Art. 35(4)',
    'v2.dsgvo.nav.finalizedEvidenceOpen': 'Completed, {n} evidence items open',
    'v2.dsgvo.nav.finalizedEvidenceOpenOne': 'Completed, 1 evidence item open',
    'v2.dsgvo.cw.aiApplies': 'obligation applies',
    'v2.dsgvo.cw.aiOpen': 'classification open',
    'v2.dsgvo.cw.aiOpenWhy': 'The EU AI Act classification is not yet complete.',
    'v2.dsgvo.cw.aiArt50Why':
      'Not a high-risk AI system: the transparency obligations under Art. 50 apply to this system. You document them in the EU AI Act Check under “Result & obligations”.',
    'v2.dsgvo.cw.dsEvidenced': 'fulfilled with evidence',
    'v2.dsgvo.cw.dsEvidenceOpen': '{n} of {total} obligations with evidence',
    'v2.dsgvo.cw.dsAnswered': 'question answered',
    'v2.dsgvo.cw.summary':
      'Both regulations concern {both} of {total} areas, only the GDPR {gdprOnly}. Fully evidenced: {evidenced}.',
    'v2.dsgvo.cw.summaryAiOpen':
      'The EU AI Act classification is still open. Which of the {total} areas concern both regulations becomes clear after the classification.',
    'v2.dsgvo.dsfa.verdict.required': 'DPIA required',
    'v2.dsgvo.dsfa.verdict.presumed-required': 'DPIA presumed required',
    'v2.dsgvo.dsfa.verdict.recommended': 'DPIA recommended',
    'v2.dsgvo.dsfa.core.present': '{verdict}, in place ({n}/{total} minimum contents)',
    'v2.dsgvo.dsfa.core.partial': '{verdict}, incomplete ({n}/{total} minimum contents)',
    'v2.dsgvo.dsfa.core.open': '{verdict}, minimum contents not yet stated',
    'v2.dsgvo.how.title': 'How the verdict comes about',
    'v2.dsgvo.menu.confirmFinal': 'Confirm completion (update date)',
    'v2.dsgvo.app.gdpr.sec.tom': 'Technical and organizational measures',
    'v2.dsgvo.app.gdpr.qna.rechtsgrund4':
      'Only relevant for legitimate interests (Art. 6(1)(f)): balancing test required',
    'v2.dsgvo.app.gdpr.qna.avv1b':
      'Only relevant when a data processing agreement under Art. 28(3) is in place',
    'v2.dsgvo.app.gdpr.qna.avv4':
      'Only relevant for Art. 46 safeguards such as standard contractual clauses or binding corporate rules',
    'v2.dsgvo.app.gdpr.qna.avv5':
      'Only relevant when standard contractual clauses or binding corporate rules are the transfer instrument',
    'v2.dsgvo.app.gdpr.q.tom4':
      'Are procedures for regular effectiveness reviews of the technical and organizational measures established?',
    'v2.dsgvo.app.gdpr.q.avv1':
      'Is a data processing agreement under Art. 28(3) in place for all processors?',
    'v2.dsgvo.app.gdpr.q.avv1b':
      'Does the data processing agreement contain the Art. 28(3) minimum clauses, including instructions, sub-processors, technical and organizational measures, assistance, return or deletion, and audit rights?',
    'v2.dsgvo.app.gdpr.opt.transferSCC': 'Standard contractual clauses (Art. 46(2)(c))',
    // DSGVO PDF in UI v2 builds: wording of the interface (thresholds, "checkpoints", no "step 6").
    'pdf.v2.gdpr.figWp248': 'WP248 score (weighted)',
    'pdf.v2.gdpr.figWp248Sub':
      'DPIA recommended from {1}, strongly recommended from {0}; not statutory values',
    'pdf.v2.gdpr.scaleNote':
      'Completion, risk level and WP248 score are three different scales: completion only measures how fully the questionnaire is answered, the risk level reflects the substantive assessment, and the WP248 score the weighted criteria of the DPIA guidelines. The thresholds of the WP248 score are set by this application, not by law.',
    'pdf.v2.gdpr.secFlags': 'Checkpoints',
    'pdf.v2.gdpr.flagsIntro':
      'Checkpoints derived from the assessment. They show which data protection topics need attention and do not replace a legal evaluation.',
    'pdf.v2.gdpr.ledeNoData':
      'No answers are available in the GDPR Check for this assessment yet. A verdict only results from the answers of the assessment.',
    'pdf.v2.gdpr.noDataTitle': 'No verdict yet',
    'v2.dsgvo.cw.consArt50':
      'A coordinated transparency notice can support both the transparency obligations under Art. 50 EU AI Act and the GDPR Art. 13 to 15 information and access duties.',
    'v2.dsgvo.app.gdpr.crosswalk.intro':
      'Four areas are covered by both regulations but regulated separately. Where both apply, one shared record of evidence can support both sides.',
  },
};
